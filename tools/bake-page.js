// 라이트맵 굽기. tools/bake.html 이 부른다. 게임을 실시간 조명으로 띄워 형상과 조명을 뽑고, 작업자들이 광선 추적으로 굽는다.
import * as THREE from 'three';
import { createEngine } from '../core/engine.js';
import { loadModules } from '../core/boot.js';
import { GAMMA, NEAR } from '../core/lightbake.js';
import { STRETCH } from '../rooms/_s2-stretch.js';

/* ------------------------------------------------------------------ 설정 */

const Q = new URLSearchParams(location.search), DRAFT = Q.has('draft');
const TEXEL = 0.036, CELL = [0.125, 0.12, 0.125];                    // 벽 그림의 칸(m), 3차원 그림의 칸(m)
const N = DRAFT ? { main: 8, fill: 4, wall: 32, ball: 48, bounces: 2 } : { main: 32, fill: 12, wall: 160, ball: 192, bounces: 2 };
const REACH = 1.0;                                                    // 주변광 가림을 보는 거리(m)
const MAIN = {                                                        // 방마다 하나인 주광원 (엔진의 LightPool 이 붙인 이름)
  1: { living: 'living:lampBeam', kitchen: 'kitchen:#0', hall: 'hall:dohyunSlitLight', jihun: 'jihun:jihun_lamp', dohyun: 'dohyun:dohyun_dim', bath: 'bath:#0', board: 'board:#0', seoyeon: 'seoyeon:seoyeon_moon', entry: 'entry:entryLamp', hallEnd: 'entry:entryLamp' },
  5: { living: 'living:moon', kitchen: 'kitchen:#0', hall: 'hall:hallRed', jihun: 'jihun:jihun_lamp', dohyun: 'dohyun:dohyun_dim', bath: 'bath:#0', board: 'board:#0', seoyeon: 'seoyeon:seoyeon_moon', entry: 'entry:entryLamp', hallEnd: 'entry:entryLamp' },
};
const END = -13.0;                                                    // 현관 센서등이 닿는 복도 끝(hallEnd)은 따로 다룬다. 켜지고 꺼질 때 복도도 함께 밝아지게
const LIVE = /chink|patch|dawn|fridge/;                               // 굽지 않는 조명: 숨었을 때와 엔딩에만 켜지는 것, 얇은 문짝 너머로 번지면 안 되는 냉장고 속 등
const RADIUS = { lampBeam: 0.06, moon: 0.10, seoyeon_moon: 0.018, entryLamp: 0.07 }; // 주광원의 크기. 클수록 그림자가 부드럽다
// 예전 엔진이 방마다 다르게 주던 주변광의 비율 [벽과 천장, 바닥, 가구]
const AMBIENT = { hall: [0.32, 0.32, 0.32], hallEnd: [0.32, 0.32, 0.32], entry: [0.32, 0.32, 0.32], dohyun: [0.42, 0.28, 0.28], seoyeon: [0.72, 0.60, 0.60] };
// 목표 이미지에 맞춘 값
const GAIN = { hall: [1.35, 1.10], hallEnd: [1.05, 0.95], entry: [0.85, 0.85], jihun: [0.82, 0.80], kitchen: [0.90, 0.90], bath: [0.78, 0.78] }; // 구운 빛(B)의 방별 배율 [1~4회차, 5회차]
const BOUNCE = { hall: 0.7, hallEnd: 0.25, entry: 0.2 };              // 되튄 빛의 몫. 없으면 예전 화면의 평균에 맞춘 값
const SOFT = { seoyeon: 0.30, living: 1.30 };                         // 가구가 받는 되튄 빛은 이만큼만. 창을 등진 옷장이 붉게 뜨지 않게
const CLOSET = 1.2;                                                   // 옷장 속에 남기는 주변광
const DIM = [[[6.18, 0, -11.2], [6.50, 2.4, -10.5], 0.45]];           // 어둡게 둘 자리 [낮은 쪽, 높은 쪽, 배율]: 서연 방 옷장의 옆면
const LOOSE = /^living:red$/;                                         // 벽에 가리지 않는 조명. 5회차 통로 끝의 붉은 빛은 거실까지 번져야 한다
const CLOSETS = [[[-0.71, 1.1, -9.28], [0.55, 1.1, 0.285]], [[7.05, 1.1, -10.79], [0.50, 1.1, 0.285]]]; // 옷장 속. 문은 움직이므로 굽지 않는 대신 어둡게 둔다
const LUM = [0.2126, 0.7152, 0.0722], lum = (a, o = 0) => a[o]*LUM[0] + a[o + 1]*LUM[1] + a[o + 2]*LUM[2];
const NORMAL = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];

const log = document.querySelector('#log'), say = (t) => { log.textContent += `${t}\n`; console.log(t); fetch('/__bake/log', { method: 'POST', body: t }).catch(() => {}); };
const clock = () => `${((performance.now() - t0)/1000).toFixed(1)}초`, t0 = performance.now();

/* ------------------------------------------------------------------ 작업자 */

class Crew {
  constructor(n) { this.free = []; this.queue = []; this.wait = new Map(); this.id = 0; this.all = Array.from({ length: n }, () => { const w = new Worker(new URL('./bake-worker.js', import.meta.url)); w.onmessage = ({ data }) => { const { yes, no, one } = this.wait.get(data.id); this.wait.delete(data.id); if (!one) { this.free.push(w); this.next(); } if (data.error) no(new Error(data.error)); else yes(data.r); }; w.onerror = (e) => say(`작업자 오류: ${e.message}`); this.free.push(w); return w; }); }
  post(w, kind, args, one) { return new Promise((yes, no) => { const id = ++this.id; this.wait.set(id, { yes, no, one }); w.postMessage({ id, kind, args }); }); }
  each(kind, args) { return Promise.all(this.all.map((w) => this.post(w, kind, args, true))); } // 모두에게 같은 자료를
  run(kind, args) { return new Promise((yes, no) => { this.queue.push([kind, args, yes, no]); this.next(); }); }
  next() { while (this.free.length && this.queue.length) { const w = this.free.pop(), [kind, args, yes, no] = this.queue.shift(); this.post(w, kind, args).then(yes, no); } }
  // 점 목록을 조각내 나눠 맡긴다. cut(a, b) 는 그 조각의 인자, put(결과, a) 는 받아 적기
  async split(kind, count, size, cut, put) { const list = []; for (let a = 0; a < count; a += size) { const b = Math.min(count, a + size); list.push(this.run(kind, cut(a, b)).then((r) => put(r, a, b))); } await Promise.all(list); }
}

/* ------------------------------------------------------------------ 형상 뽑기 */

// 재질의 평균 색. 무늬가 있으면 텍스처를 작게 줄여 읽는다
function averages(renderer) {
  const done = new Map(), rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.FloatType, depthBuffer: false }), scene = new THREE.Scene(), cam = new THREE.Camera(), px = new Float32Array(4);
  const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, uniforms: { t: { value: null }, m: { value: new THREE.Matrix3() } }, vertexShader: 'in vec3 position; void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'precision highp float; uniform sampler2D t; out vec4 o; void main(){ vec4 s = vec4(0.0); for (int i = 0; i < 256; i++) s += textureLod(t, vec2(float(i % 16) + 0.5, float(i/16) + 0.5)/16.0, 3.0); o = s/256.0; }' });
  scene.add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), mat)); scene.children[0].frustumCulled = false;
  return (m) => {
    if (done.has(m)) return done.get(m); let c = m.color ? m.color.toArray() : [0.5, 0.5, 0.5];
    if (!m.isMeshStandardMaterial) c = [0, 0, 0]; // 창밖의 밤, 불빛 판
    else if (m.map) { mat.uniforms.t.value = m.map; renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px); renderer.setRenderTarget(null); c = c.map((v, k) => v*px[k]); }
    c = c.map((v) => Math.min(0.75, Math.max(0, v))*(1 - 0.6*(m.metalness ?? 0))); done.set(m, c); return c;
  };
}

// 지금 회차의 모든 물체. 방이 보이는지는 따지지 않고, 그 안에서 숨긴 것만 뺀다
function snapshot(engine) {
  const out = new Map(), inst = new THREE.Matrix4(), tops = [engine.shell.group, ...engine.shell.group.children, ...[...engine.rooms.values()].map((r) => r.group)];
  const skip = new Set(); for (const r of engine.rooms.values()) for (const t of r.interactables) if (['clue', 'tape'].includes(t.type)) skip.add(t.object); // 집어 드는 물건
  const walk = (o, own, extra) => {
    if (!o.visible && !tops.includes(o) || skip.has(o) || o.name.startsWith('merged_')) return; // 합친 사본(core/merge.js)은 빼고 원본만 읽는다
    const deep = extra || o.name === 'stretch';
    if (o.isMesh && o.geometry?.attributes.position && !Array.isArray(o.material)) {
      const m = o.material, cast = o.castShadow && !(m.transparent && m.colorWrite), solid = !m.transparent && m.colorWrite && m.visible !== false;
      if (cast || solid) { const list = o.isInstancedMesh ? Array.from({ length: o.count }, (_, k) => k) : [-1]; for (const k of list) { const w = o.matrixWorld.clone(); if (k >= 0) { o.getMatrixAt(k, inst); w.multiply(inst); } out.set(`${o.uuid}/${k}`, { mesh: o, matrix: w, geo: o.geometry, version: o.geometry.attributes.position.version, cast, solid, extra: deep }); } }
    }
    for (const c of o.children) walk(c, own, deep);
  };
  engine.scene.updateMatrixWorld(true); for (const t of [engine.shell.group, ...[...engine.rooms.values()].map((r) => r.group)]) walk(t, t, false);
  return out;
}
const corner = new THREE.Vector3(), corner2 = new THREE.Vector3();
function same(a, b, limit) { // 같은 자리에 있는가
  if (!a || !b || a.geo !== b.geo || a.version !== b.version) return false; if (!a.geo.boundingBox) a.geo.computeBoundingBox(); const { min, max } = a.geo.boundingBox;
  for (let k = 0; k < 8; k++) { corner.set(k & 1 ? max.x : min.x, k & 2 ? max.y : min.y, k & 4 ? max.z : min.z); corner2.copy(corner).applyMatrix4(b.matrix); if (corner.applyMatrix4(a.matrix).distanceTo(corner2) > limit) return false; } return true;
}

function triangles(list, average) {
  let n = 0; for (const { geo } of list) n += (geo.index ? geo.index.count : geo.attributes.position.count)/3; const P = new Float32Array(n*9), flag = new Uint8Array(n), albedo = new Float32Array(n*3), v = new THREE.Vector3(); let o = 0;
  for (const { mesh, geo, matrix, cast, solid } of list) {
    const p = geo.attributes.position, c = mesh.material.vertexColors ? geo.attributes.color : null, ix = geo.index?.array, cnt = ix ? ix.length : p.count, base = average(mesh.material), W = new Float32Array(p.count*3), flip = matrix.determinant() < 0; for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(matrix).toArray(W, i*3);
    for (let i = 0; i < cnt; i += 3, o++) { const t = [0, flip ? 2 : 1, flip ? 1 : 2].map((k) => (ix ? ix[i + k] : i + k)); for (let k = 0; k < 3; k++) { P[o*9 + k*3] = W[t[k]*3]; P[o*9 + k*3 + 1] = W[t[k]*3 + 1]; P[o*9 + k*3 + 2] = W[t[k]*3 + 2]; albedo[o*3 + k] = base[k]*(c ? (c.array[t[0]*c.itemSize + k] + c.array[t[1]*c.itemSize + k] + c.array[t[2]*c.itemSize + k])/3*(c.normalized ? 1/255 : 1) : 1); } flag[o] = (cast ? 1 : 0) | (solid ? 2 : 0); }
  }
  return { P, flag, albedo };
}

/* ------------------------------------------------------------------ 펼치기 */

function layout(engine, key) {
  const rooms = {}, areas = { ...engine.house.rooms }, pad = 0.12, items = []; areas.hall = { x: areas.hall.x, z: [END, areas.hall.z[1]] }; areas.hallEnd = { x: areas.hall.x, z: [engine.house.rooms.hall.z[0], END] }; const ids = Object.keys(areas);
  for (const id of ids) {
    const r = areas[id], wide = key === 5 && id === 'living', x = wide ? [0, STRETCH.x[1]] : r.x, z = wide ? STRETCH.z : r.z, inner = wide ? [STRETCH.x[0] - 1.7, STRETCH.x[1]] : x;
    rooms[id] = { lo: [x[0], 0, z[0]], hi: [x[1], 2.4, z[1]], planes: wide ? [STRETCH.x[0], STRETCH.x[1], z[0], z[1]] : [x[0], x[1], z[0], z[1]], near: NEAR, inner, rects: Array.from({ length: 6 }, () => [0, 0, 0, 0]) };
    for (let f = 0; f < 6; f++) { if (wide && f === 1 || id.startsWith('hall') && f > 3) continue; const u = f < 2 ? [inner[0] - pad, inner[1] + pad] : f < 4 ? [z[0] - 0.06, z[1] + 0.06] : [inner[0] - 0.06, inner[1] + 0.06], v = f < 2 ? [z[0] - pad, z[1] + pad] : [-0.04, 2.44], w = Math.ceil((u[1] - u[0])/TEXEL), h = Math.ceil((v[1] - v[0])/TEXEL); items.push({ id, f, u: u[0], v: v[0], w, h }); } // 늘어난 거실의 천장은 울퉁불퉁해서 3차원 그림을 쓴다
  }
  // 바닥처럼 세로로 긴 것은 여러 단으로 쌓지 않고, 높이 순서로 줄을 세운다
  const W = 1024, gap = 2; items.sort((a, b) => b.h - a.h || b.w - a.w); const shelves = []; let H = 0;
  for (const t of items) { let s = shelves.find((q) => q.x + t.w + gap <= W && t.h <= q.h && t.h > q.h*0.55); if (!s) { s = { x: 0, y: H, h: t.h }; H += t.h + gap; shelves.push(s); } t.x = s.x; t.y = s.y; s.x += t.w + gap; }
  H = Math.ceil(H/4)*4; for (const t of items) rooms[t.id].rects[t.f] = [(t.x - t.u/TEXEL)/W, (t.y - t.v/TEXEL)/H, 1/(TEXEL*W), 1/(TEXEL*H)];
  const zEnd = key === 5 ? STRETCH.z[1] + 0.2 : 0.1, origin = [-3.5, 0, -16.5], size = [Math.ceil((7.95 - origin[0])/CELL[0]), 20, Math.ceil((zEnd - origin[2])/CELL[2])];
  for (const id of ids) { const r = rooms[id], lim = (k, a, b) => { const first = Math.ceil((a + 0.01 - origin[k])/CELL[k] - 0.5), last = Math.floor((b - 0.01 - origin[k])/CELL[k] - 0.5); return [origin[k] + (first + 0.5)*CELL[k], origin[k] + (last + 0.5)*CELL[k], first, last]; }, x = lim(0, ...r.inner), z = lim(2, r.lo[2], r.hi[2]); r.clampLo = [x[0], CELL[1]/2, z[0]]; r.clampHi = [x[1], 2.4 - CELL[1]/2, z[1]]; r.span = [x[2], x[3], z[2], z[3]]; }
  return { ids, rooms, items, atlas: [W, H], grid: { origin, size, cell: CELL } };
}

/* ------------------------------------------------------------------ 굽기 */

async function bakeSet(key, engine, crew, shots, nominal, average) {
  const say2 = (t) => say(`[${key}회차] ${clock()} ${t}`), plan = layout(engine, key), { ids, rooms, items, atlas, grid } = plan, [W, H] = atlas, ref = shots[key];
  // 회차마다 달라지는 물체는 뺀다. 5회차에는 그 회차에만 있는 늘어난 거실의 벽과 창을 더한다
  const still = [...ref.still.entries()].filter(([id, a]) => (key === 5 && a.extra) || [1, 2, 3, 4].every((n) => same(shots[n].still.get(id), key === 5 ? shots[n].still.get(id) : a, 0.08)) && (key !== 5 || same(shots[1].still.get(id), a, 0.08)) || key === 5 && /^shell/.test(a.mesh.parent?.name ?? '')).map((e) => e[1]);
  const tri = triangles(still, average); say2(`고정된 물체 ${still.length}개(움직이거나 회차마다 달라지는 ${ref.still.size - still.length}개는 뺌), 삼각형 ${tri.flag.length.toLocaleString()}개, 벽 그림 ${W}×${H}, 3차원 그림 ${grid.size.join('×')}`);
  // 조명: 이 자료를 쓰는 모든 회차에서 켜지는 것
  const loops = key === 5 ? [5] : [1, 2, 3, 4], lights = []; for (const n of loops) for (const [k, l] of Object.entries(nominal[n])) if (!lights.some((q) => q.key === k) && l.intensity > 1e-3) { const [room, name] = k.split(':'), box = rooms[room], main = MAIN[key][room] === k; lights.push({ ...l, key: k, name, main, room: ids.indexOf(room), roomId: room, radius: main ? RADIUS[name] ?? 0.045 : 0.22, near: main ? 0.08 : 0.24, loose: LOOSE.test(k), outside: !/_glow$/.test(name) && !main && (l.pos[0] < box.inner[0] || l.pos[0] > box.inner[1] || l.pos[2] < box.lo[2] || l.pos[2] > box.hi[2]) }); }
  const K = lights.length, mainOf = ids.map((id) => lights.findIndex((l) => l.key === MAIN[key][id])), meta = ids.map((id, i) => ({ main: mainOf[i], lo: rooms[id].lo, hi: rooms[id].hi, planes: rooms[id].planes, near: rooms[id].near, rects: rooms[id].rects }));
  await crew.each('scene', { ...tri, lights, rooms: meta, atlas, grid, env: 0.19, reach: REACH }); say2(`준비 끝, 조명 ${K}개`);

  /* 1. 직접광 */
  const count = items.reduce((s, t) => s + t.w*t.h, 0), pts = new Float32Array(count*5), where = new Int32Array(count); { let o = 0; for (const t of items) { const r = rooms[t.id], i = ids.indexOf(t.id), p = r.planes; for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++, o++) { const u = t.u + (x + 0.5)*TEXEL, v = t.v + (y + 0.5)*TEXEL; pts.set(t.f < 2 ? [u, t.f ? 2.4 : 0, v] : t.f < 4 ? [p[t.f - 2], v, u] : [u, v, p[t.f - 2]], o*5); pts[o*5 + 3] = t.f; pts[o*5 + 4] = i; where[o] = (t.y + y)*W + t.x + x; } } }
  const at = new Float32Array(count*3), valid = new Uint8Array(count), V = new Float32Array(count), M = new Float32Array(count*K);
  await crew.split('surface', count, 3000, (a, b) => ({ points: pts.slice(a*5, b*5), nMain: N.main, nFill: N.fill }), (r, a) => { at.set(r.at, a*3); valid.set(r.valid, a); V.set(r.V, a); M.set(r.M, a*K); }); say2(`벽 직접광 (${count.toLocaleString()}칸)`);
  const vox = []; ids.forEach((id, i) => { const [x0, x1, z0, z1] = rooms[id].span; for (let z = z0; z <= z1; z++) for (let y = 0; y < grid.size[1]; y++) for (let x = x0; x <= x1; x++) vox.push(x, y, z, i); });
  const vn = vox.length/4, vp = new Float32Array(vn*4), vi = new Int32Array(vn); for (let i = 0; i < vn; i++) { const [x, y, z, r] = vox.slice(i*4, i*4 + 4); vp.set([grid.origin[0] + (x + 0.5)*CELL[0], (y + 0.5)*CELL[1], grid.origin[2] + (z + 0.5)*CELL[2], r], i*4); vi[i] = (z*grid.size[1] + y)*grid.size[0] + x; }
  const vValid = new Uint8Array(vn), vV = new Float32Array(vn), vM = new Float32Array(vn*K);
  await crew.split('voxel', vn, 1500, (a, b) => ({ points: vp.slice(a*4, b*4), nMain: N.main, nFill: N.fill }), (r, a) => { vValid.set(r.valid, a); vV.set(r.V, a); vM.set(r.M, a*K); }); say2(`3차원 직접광 (${vn.toLocaleString()}칸)`);

  /* 2. 간접광: 앞 단계의 밝기를 되비춘다 */
  const lamp = (l, n = key) => nominal[n][l.key], roomAt = (i) => pts[i*5 + 4], amb = (r, f) => (AMBIENT[ids[r]] ?? [1, 1, 1])[f];
  const fill = new Float32Array(count*3), main = new Float32Array(count*3); // 구운 B 의 직접광과, 실시간 계산이 맡을 주광원
  const spread = (M, i, k, l, out, o, s = 1) => { const q = lamp(l), v = M[i*K + k]*q.intensity*s; if (v) { out[o] += v*q.color[0]; out[o + 1] += v*q.color[1]; out[o + 2] += v*q.color[2]; } };
  for (let i = 0; i < count; i++) if (valid[i]) lights.forEach((l, k) => { if (lamp(l)) spread(M, i, k, l, mainOf[roomAt(i)] === k ? main : fill, i*3); });
  const vFill = new Float32Array(vn*3), vFillD = new Float32Array(vn*3), vMain = new Float32Array(vn*3), vMainD = new Float32Array(vn*3); // π·R0 과 방향(밝기)
  const c3 = [0, 0, 0]; for (let i = 0; i < vn; i++) if (vValid[i]) lights.forEach((l, k) => { if (!lamp(l) || !vM[i*K + k]) return; const own = mainOf[vp[i*4 + 3]] === k, A = own ? vMain : vFill, D = own ? vMainD : vFillD; c3.fill(0); spread(vM, i, k, l, c3, 0, 0.25); const e = lum(c3); const dx = l.pos[0] - vp[i*4], dy = l.pos[1] - vp[i*4 + 1], dz = l.pos[2] - vp[i*4 + 2], d = Math.hypot(dx, dy, dz) || 1; for (let q = 0; q < 3; q++) A[i*3 + q] += c3[q]; D[i*3] += e*dx/d; D[i*3 + 1] += e*dy/d; D[i*3 + 2] += e*dz/d; });
  let bounce = new Float32Array(count*3), env = new Float32Array(count*3), open = new Float32Array(count*3), vBounce = new Float32Array(vn*3), vBounceD = new Float32Array(vn*3), vEnv = new Float32Array(vn*3), vEnvD = new Float32Array(vn*3);
  const wi = []; for (let i = 0; i < count; i++) if (valid[i]) wi.push(i); const wj = []; for (let i = 0; i < vn; i++) if (vValid[i]) wj.push(i);
  const cells = grid.size[0]*grid.size[1]*grid.size[2];
  for (let pass = 0; pass <= N.bounces; pass++) { // 0 은 주변광 가림만 구하는 준비 단계
    const wallE = new Float32Array(W*H*3), volE = new Float32Array(cells*3), volD = new Float32Array(cells*3);
    if (pass) {
      for (const i of wi) for (let q = 0; q < 3; q++) wallE[where[i]*3 + q] = main[i*3 + q] + fill[i*3 + q] + bounce[i*3 + q] + env[i*3 + q]*amb(roomAt(i), pts[i*5 + 3] === 0 ? 1 : 0);
      for (const i of wj) { const k = amb(vp[i*4 + 3], 2), e = [0, 0, 0]; for (let q = 0; q < 3; q++) volE[vi[i]*3 + q] = e[q] = vMain[i*3 + q] + vFill[i*3 + q] + vBounce[i*3 + q] + vEnv[i*3 + q]*k; const L = lum(e) || 1; for (let q = 0; q < 3; q++) volD[vi[i]*3 + q] = (vMainD[i*3 + q] + vFillD[i*3 + q] + vBounceD[i*3 + q] + vEnvD[i*3 + q]*k)/L; }
    }
    await crew.each('light', { wallE, volE, volD }); const last = pass === N.bounces, nw = last ? N.wall : Math.ceil(N.wall/4), nb = last ? N.ball : Math.ceil(N.ball/4);
    const nextB = new Float32Array(count*3), nextV = new Float32Array(vn*3), nextD = new Float32Array(vn*3);
    const pick = (list, src, s, a, b) => { const o = new Float32Array((b - a)*s); for (let i = a; i < b; i++) for (let q = 0; q < s; q++) o[(i - a)*s + q] = src[list[i]*s + q]; return o; }, drop = (list, a, src, dst) => { for (let i = 0; i < src.length/3; i++) for (let q = 0; q < 3; q++) dst[list[a + i]*3 + q] = src[i*3 + q]; };
    await Promise.all([
      crew.split('gather', wi.length, 2000, (a, b) => { const m = new Uint8Array((b - a)*2); for (let i = a; i < b; i++) m[(i - a)*2] = pts[wi[i]*5 + 3]; return { at: pick(wi, at, 3, a, b), meta: m, n: nw, salt: pass*911 + a }; }, (r, a) => { drop(wi, a, r.bounce, nextB); drop(wi, a, r.env, env); drop(wi, a, r.open, open); }),
      crew.split('gatherBall', wj.length, 1500, (a, b) => { const p = new Float32Array((b - a)*3); for (let i = a; i < b; i++) p.set(vp.subarray(wj[i]*4, wj[i]*4 + 3), (i - a)*3); return { points: p, n: nb, salt: pass*733 + a }; }, (r, a) => { drop(wj, a, r.bounce, nextV); drop(wj, a, r.dir, nextD); drop(wj, a, r.env, vEnv); drop(wj, a, r.envDir, vEnvD); }),
    ]);
    if (pass) { bounce = nextB; vBounce = nextV; vBounceD = nextD; }
    say2(pass ? `간접광 ${pass}/${N.bounces}` : '주변광 가림');
  }

  /* 3. 되튄 빛의 세기를 예전 화면의 평균 밝기에 맞춘다. 예전에는 보조 조명이 되튄 빛을 흉내내고 있었으므로, 그대로 더하면 두 번 밝아진다 */
  const stat = ids.map(() => ({ n: 0, old: 0, open: [0, 0, 0], env: [0, 0, 0], fill: [0, 0, 0], bounce: [0, 0, 0], unit: new Float64Array(K) }));
  for (const i of wi) {
    const s = stat[roomAt(i)], a = amb(roomAt(i), pts[i*5 + 3] === 0 ? 1 : 0), n = NORMAL[pts[i*5 + 3]], id = ids[roomAt(i)]; s.n++; s.old += lum(open, i*3)*a; for (let q = 0; q < 3; q++) { s.open[q] += open[i*3 + q]; s.env[q] += env[i*3 + q]*a; s.fill[q] += fill[i*3 + q]; s.bounce[q] += bounce[i*3 + q]; }
    lights.forEach((l, k) => { s.unit[k] += M[i*K + k]; if (k === mainOf[roomAt(i)] || l.roomId !== id && !(id === 'hallEnd' && l.roomId === 'hall') || !lamp(l)) return; const dx = l.pos[0] - at[i*3], dy = l.pos[1] - at[i*3 + 1], dz = l.pos[2] - at[i*3 + 2], d = Math.hypot(dx, dy, dz), c = (dx*n[0] + dy*n[1] + dz*n[2])/d; if (c <= 0 || d >= l.distance) return; let f = 1/Math.max(d**l.decay, 0.01); f *= (1 - (d/l.distance)**4)**2; const q = lamp(l); s.old += f*c*q.intensity*lum(q.color); });
  }
  const scale = stat.map((s, i) => { const k = BOUNCE[ids[i]] ?? Math.min(1, Math.max(0.35, (s.old - lum(s.env) - lum(s.fill))/Math.max(lum(s.bounce), 1e-9))); say2(`  ${ids[i]}: 예전 평균 ${(s.old/s.n).toFixed(3)} → 주변광 ${(lum(s.env)/s.n).toFixed(3)} + 보조 ${(lum(s.fill)/s.n).toFixed(3)} + 되튄 빛 ${(lum(s.bounce)/s.n).toFixed(3)} × ${k.toFixed(2)}`); return k; });
  { const bad = stat.map((s, i) => [ids[i], lum(s.bounce)/s.n]).filter(([, v]) => !(v < 3)); if (bad.length) throw new Error(`되튄 빛이 너무 셉니다(${bad.map(([id, v]) => `${id} ${v.toFixed(1)}`).join(', ')}). 겹친 도형이 섞였는지 확인하세요. 저장하지 않았습니다`); } // 정상은 1 보다 작다
  for (const i of wi) for (let q = 0; q < 3; q++) bounce[i*3 + q] *= scale[roomAt(i)]; for (const i of wj) { const r = vp[i*4 + 3], k = scale[r]*(SOFT[ids[r]] ?? 1); for (let q = 0; q < 3; q++) { vBounce[i*3 + q] *= k; vBounceD[i*3 + q] *= k; } }
  stat.forEach((s, r) => { for (let q = 0; q < 3; q++) s.bounce[q] *= scale[r]; });

  /* 4. 회차별 색과, 조명마다 B 에서 차지하는 몫 (깜빡일 때 함께 줄어드는 양) */
  const table = {};
  for (const n of loops) { table[n] = {}; ids.forEach((id, r) => {
    const s = stat[r], power = (m, only = null) => { const o = [0, 0, 0]; lights.forEach((l, k) => { const q = lamp(l, m); if (q && (only === null || k === only)) for (let c = 0; c < 3; c++) o[c] += s.unit[k]*q.intensity*q.color[c]; }); return o; };
    const refPower = power(key), kappa = [0, 1, 2].map((c) => s.bounce[c]/Math.max(1e-9, refPower[c] + s.env[c])), at0 = [0, 1, 2].map((c) => s.env[c] + s.fill[c] + s.bounce[c]);
    const total = [0, 1, 2].map((c) => s.env[c]*(1 + kappa[c])), mine = {}; lights.forEach((l, k) => { const p = power(n, k), own = mainOf[r] === k, w = [0, 1, 2].map((c) => p[c]*((own ? 0 : 1) + kappa[c])); for (let c = 0; c < 3; c++) total[c] += w[c]; if (lum(w) > 0) mine[l.key] = [lamp(l, n).intensity, w]; });
    const L = lum(total); let rest = 1; for (const k in mine) { const share = lum(mine[k][1])/L; if (share < 0.004 && !k.startsWith(`${id}:`)) { delete mine[k]; continue; } mine[k][1] = +share.toFixed(4); mine[k][0] = +mine[k][0].toFixed(4); rest -= share; }
    for (const l of lights) if (l.room === r && !mine[l.key] && lamp(l, n)) mine[l.key] = [+lamp(l, n).intensity.toFixed(4), 0];
    table[n][id] = { tint: total.map((v, c) => v/Math.max(at0[c], 1e-9)*(GAIN[id]?.[key === 5 ? 1 : 0] ?? 1)), env: +Math.max(0, rest).toFixed(4), lights: mine };
  }); }

  /* 5. 그림으로 담는다: 빈 칸을 이웃으로 메우고, 방마다 밝기를 맞춰 8비트로 */
  const B = new Float32Array(W*H*3), Vm = new Float32Array(W*H), mask = new Uint8Array(W*H), owner = new Int16Array(W*H).fill(-1);
  for (const t of items) for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) owner[(t.y + y)*W + t.x + x] = ids.indexOf(t.id)*6 + t.f;
  for (const i of wi) { const a = amb(roomAt(i), pts[i*5 + 3] === 0 ? 1 : 0), o = where[i]; for (let q = 0; q < 3; q++) B[o*3 + q] = env[i*3 + q]*a + fill[i*3 + q] + bounce[i*3 + q]; mask[o] = V[i] < 0 ? 2 : 1; Vm[o] = Math.max(0, V[i]); }
  soften(B, mask, owner, W, H); grow2(B, Vm, mask, W, H, 40);
  const [nx, ny, nz] = grid.size, vb = new Float32Array(cells*3), vv = new Float32Array(cells), vd = new Float32Array(cells*3), vm = new Uint8Array(cells);
  for (const i of wj) { const a = amb(vp[i*4 + 3], 2), o = vi[i], e = [0, 0, 0]; for (let q = 0; q < 3; q++) vb[o*3 + q] = e[q] = vEnv[i*3 + q]*a + vFill[i*3 + q] + vBounce[i*3 + q]; const L = lum(e) || 1; for (let q = 0; q < 3; q++) vd[o*3 + q] = (vEnvD[i*3 + q]*a + vFillD[i*3 + q] + vBounceD[i*3 + q])/L; vv[o] = vV[i]; vm[o] = 1; for (const [a, b, k] of DIM) if (a.every((v, q) => vp[i*4 + q] >= v && vp[i*4 + q] <= b[q])) for (let q = 0; q < 3; q++) vb[o*3 + q] *= k;
    if (CLOSETS.some(([c, h]) => c.every((v, q) => Math.abs(vp[i*4 + q] - v) < h[q]))) { const s = stat[vp[i*4 + 3]]; vv[o] = 0; for (let q = 0; q < 3; q++) { vb[o*3 + q] = s.open[q]/s.n*CLOSET; vd[o*3 + q] = 0; } } }
  const roomCell = new Int16Array(cells).fill(-1); for (let i = 0; i < vn; i++) roomCell[vi[i]] = vp[i*4 + 3]; grow3(vb, vv, vd, vm, roomCell, grid.size);
  // 방마다 가장 밝은 값
  const range = ids.map((id, r) => { const a = []; for (const i of wi) if (roomAt(i) === r) a.push(Math.max(B[where[i]*3], B[where[i]*3 + 1], B[where[i]*3 + 2])); for (const i of wj) if (vp[i*4 + 3] === r) a.push(Math.max(vb[vi[i]*3], vb[vi[i]*3 + 1], vb[vi[i]*3 + 2])); a.sort((x, y) => x - y); return Math.max(1e-4, a[Math.floor(a.length*0.9995)]); });
  ids.forEach((id, r) => { for (const n of loops) table[n][id].tint = table[n][id].tint.map((v) => +(v*range[r]).toFixed(5)); });
  const code = (v, r) => Math.round(255*Math.min(1, Math.max(0, v/r))**(1/GAMMA)), wallB = new ImageData(W, H), wallV = new ImageData(W, H);
  for (let o = 0; o < W*H; o++) { const r = owner[o] >= 0 ? range[Math.floor(owner[o]/6)] : near(o, owner, W, range); for (let q = 0; q < 3; q++) { wallB.data[o*4 + q] = code(B[o*3 + q], r); wallV.data[o*4 + q] = Math.round(255*Vm[o]); } wallB.data[o*4 + 3] = wallV.data[o*4 + 3] = 255; }
  const cols = 5, tw = nx*cols, th = nz*Math.ceil(ny/cols), im = [0, 1, 2].map(() => new ImageData(tw, th));
  for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { const o = (z*ny + y)*nx + x, p = ((Math.floor(y/cols)*nz + z)*tw + (y % cols)*nx + x)*4, r = range[Math.max(0, roomCell[o])]; for (let q = 0; q < 3; q++) { im[0].data[p + q] = code(vb[o*3 + q], r); im[1].data[p + q] = Math.round(255*vv[o]); im[2].data[p + q] = Math.round(127.5 + 127.5*Math.min(1, Math.max(-1, vd[o*3 + q]))); } for (const m of im) m.data[p + 3] = 255; }
  const out = { wall: { B: await webp(wallB, 0.90), V: await webp(wallV, 0.88) }, vol: { ...grid, cols, B: await webp(im[0], 0.92), V: await webp(im[1], 0.90), D: await webp(im[2], 0.92) }, rooms: {}, loops: table };
  for (const id of ids) { const r = rooms[id], f = (a) => a.map((v) => +v.toFixed(6)); out.rooms[id] = { main: MAIN[key][id], home: id === 'hallEnd' ? 'hall' : id, lo: f(r.lo), hi: f(r.hi), planes: f(r.planes), near: r.near, clampLo: f(r.clampLo), clampHi: f(r.clampHi), rects: r.rects.map(f) }; }
  say2(`그림 크기(KB): 벽 ${kb(out.wall.B)} + ${kb(out.wall.V)}, 3차원 ${kb(out.vol.B)} + ${kb(out.vol.V)} + ${kb(out.vol.D)}`);
  return out;
}
const kb = (s) => (s.length*0.75/1024).toFixed(0);
async function webp(image, q) { const c = document.createElement('canvas'); c.width = image.width; c.height = image.height; c.getContext('2d').putImageData(image, 0, 0); const blob = await new Promise((r) => c.toBlob(r, 'image/webp', q)); if (blob.type !== 'image/webp') throw new Error('이 브라우저는 WebP 를 만들지 못합니다. 크롬이나 엣지로 열어 주세요'); const a = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode(...a.subarray(i, i + 8192)); return btoa(s); }
const near = (o, owner, W, range) => { for (let d = 1; d < 6; d++) for (const s of [-d, d, -d*W, d*W]) if (owner[o + s] >= 0) return range[Math.floor(owner[o + s]/6)]; return range[0]; };

// 광선 수가 적어 생기는 얼룩을 같은 면 안에서만 가볍게 고른다
function soften(B, mask, owner, W, H) {
  for (let pass = 0; pass < 2; pass++) { const src = B.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y*W + x; if (!mask[o]) continue; let w = 0, r = 0, g = 0, b = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const p = o + j*W + i; if (x + i < 0 || x + i >= W || !mask[p] || owner[p] !== owner[o]) continue; const k = (i ? 1 : 2)*(j ? 1 : 2); w += k; r += src[p*3]*k; g += src[p*3 + 1]*k; b += src[p*3 + 2]*k; } B[o*3] = r/w; B[o*3 + 1] = g/w; B[o*3 + 2] = b/w; } }
}
function grow2(B, V, mask, W, H, steps) { // mask 1 모두 있음, 2 는 V 가 없음(면이 빛을 등짐)
  let edge = mask; for (let s = 0; s < steps; s++) { const next = edge.slice(); let any = false; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = y*W + x; if (edge[o]) continue; let n = 0, r = 0, g = 0, b = 0, v = 0; for (const [i, j] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { if (x + i < 0 || x + i >= W || y + j < 0 || y + j >= H) continue; const p = (y + j)*W + x + i; if (!edge[p]) continue; n++; r += B[p*3]; g += B[p*3 + 1]; b += B[p*3 + 2]; v += V[p]; } if (n) { any = true; next[o] = 1; B[o*3] = r/n; B[o*3 + 1] = g/n; B[o*3 + 2] = b/n; V[o] = v/n; } } edge = next; if (!any) break; }
}
function grow3(B, V, D, mask, room, [nx, ny, nz]) { // 물건 속의 칸은 같은 방의 이웃으로 채운다
  let edge = mask; for (let s = 0; s < 14; s++) { const next = edge.slice(); let any = false; for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { const o = (z*ny + y)*nx + x; if (edge[o] || room[o] < 0 && s < 10) continue; let n = 0; const a = [0, 0, 0], d = [0, 0, 0]; let v = 0; for (const [i, j, k] of [[-1, 0, 0], [1, 0, 0], [0, -1, 0], [0, 1, 0], [0, 0, -1], [0, 0, 1]]) { const X = x + i, Y = y + j, Z = z + k; if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue; const p = (Z*ny + Y)*nx + X; if (!edge[p] || room[o] >= 0 && room[p] !== room[o]) continue; n++; v += V[p]; for (let q = 0; q < 3; q++) { a[q] += B[p*3 + q]; d[q] += D[p*3 + q]; } } if (n) { any = true; next[o] = 1; V[o] = v/n; for (let q = 0; q < 3; q++) { B[o*3 + q] = a[q]/n; D[o*3 + q] = d[q]/n; } } } edge = next; if (!any && s > 10) break; }
}

/* ------------------------------------------------------------------ 시작 */

async function main() {
  const engine = await createEngine({ container: document.querySelector('#game'), quality: 'medium', bake: null, autosave: false, storageKey: 'bake.tmp' });
  await loadModules(engine, { systems: [] }); engine.state.setSetting('reduceFlashing', true); say(`${clock()} 게임을 불러왔습니다`);
  const shots = {}, nominal = {}, renderer = engine.renderer, average = averages(renderer);
  for (const n of [1, 2, 3, 4, 5]) {
    engine.newGame({ loop: n }); nominal[n] = {};
    for (const [id, r] of Object.entries(engine.house.rooms)) { // 방마다 들어가 조명이 자리 잡게 한다
      const x = (r.x[0] + r.x[1])/2, z = (r.z[0] + r.z[1])/2; engine.player.teleport(x, z, 0); for (let i = 0; i < 90; i++) { engine.step(1/30); engine.player.teleport(x, z, 0); } engine.render(1/30);
      for (const s of engine.lightSources) if (s.room === id && !LIVE.test(s.key)) { const l = s.light; let on = l.visible; l.updateWorldMatrix(true, false); for (let p = l.parent; p && on; p = p.parent) on = p.visible; if (on && l.isPointLight) nominal[n][s.key] = { color: l.color.toArray(), intensity: l.intensity, distance: l.distance, decay: l.decay, pos: new THREE.Vector3().setFromMatrixPosition(l.matrixWorld).toArray() }; }
    }
    const a = snapshot(engine); for (let i = 0; i < 40; i++) engine.step(1/30); const b = snapshot(engine); shots[n] = { still: new Map([...a].filter(([k, v]) => same(v, b.get(k), 0.002))) }; // 혼자 움직이는 것은 뺀다
    say(`${clock()} ${n}회차: 물체 ${a.size}개, 조명 ${Object.keys(nominal[n]).length}개`);
  }
  const only = Q.get('sets')?.split(',').map(Number) ?? [1, 5], crew = new Crew(Math.max(1, Math.min(16, Number(Q.get('workers')) || navigator.hardwareConcurrency || 4))), sets = {};
  if (Q.has('debug')) window.dbg = { shots, nominal, engine, THREE, same };
  for (const key of only) sets[key] = await bakeSet(key, engine, crew, shots, nominal, average);
  const data = { rooms: [...Object.keys(engine.house.rooms), 'hallEnd'], sets }, body = `// 자동으로 만든 파일. 고치지 말고 node tools/bake.mjs 로 다시 굽는다.\nexport const BAKE = ${JSON.stringify(data)};\n`;
  const res = await fetch('/__bake/save', { method: 'POST', body }); say(`${clock()} ${await res.text()}`); window.done = true;
}
main().catch((err) => { say(`실패: ${err.stack}`); window.done = 'fail'; fetch('/__bake/fail', { method: 'POST' }).catch(() => {}); });
