// 집의 골격: 벽, 바닥, 천장, 몰딩, 창틀, 문, 복도 천장 설비. 가구와 소품은 없다.
// HOUSE 가 유일한 치수 원본이다. 좌표는 공통 규칙의 월드 좌표(m)를 그대로 쓴다.
import * as THREE from 'three';

const DOOR = Object.freeze({ width: 0.9, height: 2.05 });

export const HOUSE = Object.freeze({
  height: 2.4,
  // x: [서, 동], z: [북, 남]
  rooms: {
    living:  { x: [0, 6],       z: [-5.5, 0],      wall: 'wallpaper',      floor: 'woodFloor', ceiling: 'ceiling',     trim: 'dark' },
    kitchen: { x: [-3.4, -0.2], z: [-4.2, -0.2],   wall: 'wallpaper',      floor: 'woodFloor', ceiling: 'ceiling',     trim: 'dark' },
    hall:    { x: [2.6, 4.0],   z: [-14.2, -5.5],  wall: 'wallpaperHall',  floor: 'woodFloor', ceiling: 'ceilingHall', trim: 'paint' },
    jihun:   { x: [-1.3, 2.5],  z: [-9.6, -5.7],   wall: 'wallpaper',  floor: 'woodFloor', ceiling: 'ceiling',     trim: 'dark' },
    dohyun:  { x: [-1.3, 2.5],  z: [-13.7, -9.8],  wall: 'wallpaper', floor: 'woodFloor', ceiling: 'ceiling',     trim: 'dark' },
    bath:    { x: [4.1, 6.3],   z: [-7.7, -5.7],   wall: 'tileGreen',      floor: 'tileGreenFloor', ceiling: 'ceilingHall', trim: 'none' },
    board:   { x: [4.1, 7.1],   z: [-10.3, -7.9],  wall: 'wallpaper',      floor: 'woodFloor', ceiling: 'ceiling',     trim: 'dark' },
    seoyeon: { x: [4.1, 7.9],   z: [-14.0, -10.5], wall: 'wallpaper',  floor: 'woodFloor', ceiling: 'ceiling',     trim: 'dark' },
    entry:   { x: [2.3, 4.3],   z: [-16.2, -14.2], wall: 'wallpaperHall',  floor: 'tileEntry', ceiling: 'ceilingHall', trim: 'dark' },
  },
  // kind: door(문짝 있음) | arch(문틀만) | open(벽 자체가 없음)
  // axis 'x' 는 x 가 일정한 벽. at 은 rooms 순서대로 각 방 쪽 벽면 위치.
  openings: [
    { id: 'arch_kitchen', kind: 'arch', rooms: ['living', 'kitchen'], axis: 'x', at: [0, -0.2],       center: -0.9,  ...DOOR },
    { id: 'living_hall',  kind: 'open', rooms: ['living', 'hall'],    axis: 'z', at: [-5.5, -5.5],    center: 3.3,   width: 1.4, height: 2.4 },
    { id: 'hall_entry',   kind: 'open', rooms: ['hall', 'entry'],     axis: 'z', at: [-14.2, -14.2],  center: 3.3,   width: 1.4, height: 2.4 },
    { id: 'door_jihun',   kind: 'door', rooms: ['hall', 'jihun'],     axis: 'x', at: [2.6, 2.5],      center: -8.6,  ...DOOR },
    { id: 'door_dohyun',  kind: 'door', rooms: ['hall', 'dohyun'],    axis: 'x', at: [2.6, 2.5],      center: -12.6, ...DOOR },
    { id: 'door_bath',    kind: 'door', rooms: ['hall', 'bath'],      axis: 'x', at: [4.0, 4.1],      center: -6.7,  ...DOOR },
    { id: 'door_board',   kind: 'door', rooms: ['hall', 'board'],     axis: 'x', at: [4.0, 4.1],      center: -9.1,  ...DOOR },
    { id: 'door_seoyeon', kind: 'door', rooms: ['hall', 'seoyeon'],   axis: 'x', at: [4.0, 4.1],      center: -11.6, ...DOOR },
    { id: 'door_front',   kind: 'door', rooms: ['entry', 'outside'],  axis: 'z', at: [-16.2, -16.4],  center: 3.3,   ...DOOR, iron: true },
  ],
  // 창 위치는 공통 규칙에 없어 이 파일에서 정했다. side 는 방 기준 방위, center 는 그 벽을 따라간 월드 좌표.
  windows: [
    { id: 'win_living',  room: 'living',  side: 'east', center: -2.75,  width: 4.3, sill: 0.08, height: 2.06, panes: 4, balcony: true },
    { id: 'win_kitchen', room: 'kitchen', side: 'west', center: -2.2,   width: 1.3, sill: 1.10, height: 0.85, panes: 2 },
    { id: 'win_jihun',   room: 'jihun',   side: 'west', center: -7.65,  width: 1.5, sill: 0.85, height: 1.15, panes: 2 },
    { id: 'win_dohyun',  room: 'dohyun',  side: 'west', center: -11.75, width: 1.5, sill: 0.85, height: 1.15, panes: 2 },
    { id: 'win_seoyeon', room: 'seoyeon', side: 'east', center: -12.25, width: 1.5, sill: 0.85, height: 1.15, panes: 2 },
    { id: 'win_bath',    room: 'bath',    side: 'east', center: -6.7,   width: 0.6, sill: 1.55, height: 0.45, panes: 1 },
  ],
  spawn: { x: 3.4, z: -0.75, yaw: 0.45 }, // yaw 0 = 북쪽(-z), 양수 = 서쪽으로 돌아봄
});

const H = HOUSE.height;
const CASING = 0.09;      // 문틀 장식 폭
const JAMB = 0.025;       // 문틀 안쪽 판 두께
const LEAF_T = 0.04;
const OPEN_ANGLE = THREE.MathUtils.degToRad(92);

/* ------------------------------------------------------------------ 좌표 도우미 */

export function roomAt(x, z, margin = 0) {
  for (const [id, r] of Object.entries(HOUSE.rooms)) {
    if (x >= r.x[0] - margin && x <= r.x[1] + margin && z >= r.z[0] - margin && z <= r.z[1] + margin) return id;
  }
  return null;
}

// 방의 네 벽. u 는 벽을 따라가는 월드 좌표, n 은 방 안쪽을 보는 법선.
function sidesOf(r) {
  return [
    { side: 'west',  axis: 'x', at: r.x[0], u: r.z, n: [1, 0] },
    { side: 'east',  axis: 'x', at: r.x[1], u: r.z, n: [-1, 0] },
    { side: 'north', axis: 'z', at: r.z[0], u: r.x, n: [0, 1] },
    { side: 'south', axis: 'z', at: r.z[1], u: r.x, n: [0, -1] },
  ];
}

function holesOf(roomId, s) {
  const holes = [];
  for (const o of HOUSE.openings) {
    const k = o.rooms.indexOf(roomId);
    if (k < 0 || o.axis !== s.axis || Math.abs(o.at[k] - s.at) > 1e-6) continue;
    holes.push({ u0: o.center - o.width/2, u1: o.center + o.width/2, y0: 0, y1: o.height, opening: o });
  }
  for (const w of HOUSE.windows) {
    if (w.room !== roomId || w.side !== s.side) continue;
    holes.push({ u0: w.center - w.width/2, u1: w.center + w.width/2, y0: w.sill, y1: w.sill + w.height, window: w });
  }
  return holes.sort((a, b) => a.u0 - b.u0);
}

// [lo, hi] 에서 구간들을 뺀 나머지
function subtract(lo, hi, cuts) {
  const out = []; let p = lo;
  for (const [a, b] of [...cuts].sort((m, n) => m[0] - n[0])) {
    if (a > p + 1e-4) out.push([p, Math.min(a, hi)]);
    p = Math.max(p, b);
  }
  if (p < hi - 1e-4) out.push([p, hi]);
  return out;
}

/* ------------------------------------------------------------------ 지오메트리 조립기 */

class Builder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  get empty() { return this.i.length === 0; }
  v(p, n, uv, c = 1) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.uv.push(uv[0], uv[1]);
    if (typeof c === 'number') this.c.push(c, c, c); else this.c.push(c[0], c[1], c[2]);
    return this.p.length/3 - 1;
  }
  // 법선 방향과 감김 순서를 맞춰 삼각형 추가
  tri(a, b, c) {
    const P = this.p, N = this.n;
    const ax = P[b*3] - P[a*3], ay = P[b*3 + 1] - P[a*3 + 1], az = P[b*3 + 2] - P[a*3 + 2];
    const bx = P[c*3] - P[a*3], by = P[c*3 + 1] - P[a*3 + 1], bz = P[c*3 + 2] - P[a*3 + 2];
    const d = (ay*bz - az*by)*N[a*3] + (az*bx - ax*bz)*N[a*3 + 1] + (ax*by - ay*bx)*N[a*3 + 2];
    if (d >= 0) this.i.push(a, b, c); else this.i.push(a, c, b);
  }
  quad(pts, n, uvs, c = 1) {
    const id = pts.map((p, k) => this.v(p, n, uvs[k], Array.isArray(c) ? c[k] : c));
    this.tri(id[0], id[1], id[2]); this.tri(id[0], id[2], id[3]);
  }
  // 축 정렬 상자. skip: 안 보이는 면 ('+x' 등), UV 는 긴 변이 u
  box(x0, y0, z0, x1, y1, z1, { skip = '', c = 1, off = 0 } = {}) {
    const face = (key, n, pts, w, h) => {
      if (skip.includes(key)) return;
      const long = w >= h;
      const uv = [[0, 0], [w, 0], [w, h], [0, h]].map(([a, b]) => (long ? [a + off, b + off*0.37] : [b + off, a + off*0.37]));
      this.quad(pts, n, uv, c);
    };
    const dx = x1 - x0, dy = y1 - y0, dz = z1 - z0;
    face('+x', [1, 0, 0], [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], dz, dy);
    face('-x', [-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], dz, dy);
    face('+y', [0, 1, 0], [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], dx, dz);
    face('-y', [0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], dx, dz);
    face('+z', [0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], dx, dy);
    face('-z', [0, 0, -1], [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], dx, dy);
  }
  // 2차원 경로(pts)를 따라 단면(profile)을 밀어 만든 몰딩. 모서리는 연귀로 맞춘다.
  // normals[k]: k번째 변의 평면 안 바깥 방향, profile: [offset, elevation], map(p, q, e) -> 월드 좌표
  sweep(pts, normals, profile, ref, map, { off = 0, shade = null } = {}) {
    const m = pts.map((_, k) => {
      const a = normals[k - 1], b = normals[k];
      if (!a) return b; if (!b) return a;
      const d = 1 + a[0]*b[0] + a[1]*b[1];
      return [(a[0] + b[0])/d, (a[1] + b[1])/d];
    });
    const at = (k, o, e) => map(pts[k][0] + m[k][0]*o, pts[k][1] + m[k][1]*o, e);
    const dir = (nk, no, ne) => {
      const O = map(0, 0, 0), A = map(nk[0]*no, nk[1]*no, ne);
      const v = [A[0] - O[0], A[1] - O[1], A[2] - O[2]], l = Math.hypot(...v) || 1;
      return v.map((x) => x/l);
    };
    let run = off;
    for (let k = 0; k < pts.length - 1; k++) {
      const len = Math.hypot(pts[k + 1][0] - pts[k][0], pts[k + 1][1] - pts[k][1]);
      let arc = 0;
      for (let j = 0; j < profile.length - 1; j++) {
        const [o0, e0] = profile[j], [o1, e1] = profile[j + 1];
        const l = Math.hypot(o1 - o0, e1 - e0);
        let no = (e1 - e0)/l, ne = -(o1 - o0)/l;
        if (no*((o0 + o1)/2 - ref[0]) + ne*((e0 + e1)/2 - ref[1]) < 0) { no = -no; ne = -ne; }
        const c0 = shade ? shade(o0, e0, j) : 1, c1 = shade ? shade(o1, e1, j + 1) : 1;
        this.quad([at(k, o0, e0), at(k + 1, o0, e0), at(k + 1, o1, e1), at(k, o1, e1)], dir(normals[k], no, ne),
          [[run, arc], [run + len, arc], [run + len, arc + l], [run, arc + l]], [c0, c0, c1, c1]);
        arc += l;
      }
      run += len;
    }
    // 양 끝 마감면
    for (const [k, nk, s] of [[0, normals[0], -1], [pts.length - 1, normals[pts.length - 2], 1]]) {
      const a = pts[k === 0 ? 0 : k - 1], b = pts[k === 0 ? 1 : k];
      const O = map(0, 0, 0), T = map((b[0] - a[0])*s, (b[1] - a[1])*s, 0);
      const l = Math.hypot(T[0] - O[0], T[1] - O[1], T[2] - O[2]) || 1;
      const n = [(T[0] - O[0])/l, (T[1] - O[1])/l, (T[2] - O[2])/l];
      const c = this.v(at(k, ref[0], ref[1]), n, [0, 0]);
      const ids = profile.map(([o, e]) => this.v(at(k, o, e), n, [o, e]));
      for (let j = 0; j < ids.length - 1; j++) this.tri(c, ids[j], ids[j + 1]);
      void nk;
    }
  }
  // 다른 BufferGeometry 를 변환해 합친다
  add(geometry, matrix, { c = 1, uv = null } = {}) {
    const g = geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    const p = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(matrix);
    const base = this.p.length/3;
    for (let k = 0; k < P.count; k++) {
      p.fromBufferAttribute(P, k); n.fromBufferAttribute(N, k);
      const t = uv ? uv(p, n) : [U.getX(k), U.getY(k)];
      p.applyMatrix4(matrix); n.applyMatrix3(nm).normalize();
      this.v(p.toArray(), n.toArray(), t, c);
    }
    const idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, k) => k);
    const flip = matrix.determinant() < 0;
    for (let k = 0; k < idx.length; k += 3) {
      if (flip) this.i.push(base + idx[k], base + idx[k + 2], base + idx[k + 1]);
      else this.i.push(base + idx[k], base + idx[k + 1], base + idx[k + 2]);
    }
    g.dispose();
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.i);
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// 재질별 Builder 묶음
class Batch {
  constructor() { this.map = new Map(); }
  get(key) { if (!this.map.has(key)) this.map.set(key, new Builder()); return this.map.get(key); }
  meshes(material, { cast = false, receive = true } = {}) {
    const out = [];
    for (const [key, b] of this.map) {
      if (b.empty) continue;
      const m = new THREE.Mesh(b.build(), material(key));
      m.name = key; m.castShadow = cast; m.receiveShadow = receive;
      m.matrixAutoUpdate = false;
      out.push(m);
    }
    return out;
  }
}

/* ------------------------------------------------------------------ 벽 전체에 걸친 때 */

// 벽 재질에 월드 좌표 기준의 습기, 곰팡이, 큰 얼룩을 덧입힌다. 타일 반복이 눈에 띄지 않게 하는 역할도 한다.
function decay(noise, kind, amount, torn = 0) {
  return (shader) => {
    shader.uniforms.uNoise = { value: noise };
    shader.uniforms.uMold = { value: amount }; shader.uniforms.uTorn = { value: torn };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShellPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvShellPos = (modelMatrix*vec4(transformed, 1.0)).xyz;');
    const wall = /* glsl */`
      vec2 wc = vec2(vShellPos.x + vShellPos.z*1.0, vShellPos.y);
      vec4 nA = texture2D(uNoise, wc*vec2(0.19, 0.21) + 0.13);
      vec4 nB = texture2D(uNoise, wc*vec2(0.83, 0.60));
      vec4 nC = texture2D(uNoise, wc*vec2(3.70, 1.90));
      float low = 1.0 - smoothstep(0.0, 0.85, vShellPos.y + (nA.r - 0.5)*0.9);
      float high = smoothstep(1.75, 2.42, vShellPos.y + (nA.g - 0.5)*0.8);
      diffuseColor.rgb *= 0.90 + 0.20*nA.b;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.62, 0.54), low*0.45);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.60, 0.51), high*0.45);
      vec4 nD = texture2D(uNoise, wc*vec2(9.0, 4.5));
      // 곰팡이: 옅게 번진 자리 위에 검은 점이 모여 앉는다
      vec4 nF = texture2D(uNoise, wc*vec2(17.0, 15.0));
      float ml = low*0.62 + nB.g*0.34 + nC.b*0.20, mh = high*0.46 + nB.r*0.40 + nC.g*0.20;
      float haze_ = smoothstep(0.52, 0.92, ml) + 0.6*smoothstep(0.74, 1.05, mh);
      float grain_ = nD.r*0.55 + nF.g*0.45;
      float mold = smoothstep(0.88, 1.06, ml + grain_*0.42) + 0.8*smoothstep(1.02, 1.20, mh + grain_*0.40);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.50, 0.42), clamp(haze_*uMold, 0.0, 1.0)*0.75);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*0.18 + vec3(0.006, 0.0058, 0.0046), clamp(mold*uMold, 0.0, 0.92));
      if (uTorn > 0.0) { // 벽지가 뜯겨 회벽이 드러난 자리와 말려 올라간 종이 가장자리
        vec4 nE = texture2D(uNoise, wc*vec2(0.47, 0.31) + 0.57);
        float f = nE.g*0.52 + nC.r*0.27 + nD.b*0.15 + nF.r*0.06, lv = 0.700;
        float torn = smoothstep(lv, lv + 0.006, f)*uTorn, lip = smoothstep(lv - 0.016, lv - 0.002, f)*(1.0 - torn)*uTorn;
        vec3 pl = vec3(0.350, 0.318, 0.255)*(0.62 + 0.62*nD.a)*(0.75 + 0.5*nC.a);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*0.7 + vec3(0.12, 0.112, 0.092), lip*0.7);
        diffuseColor.rgb = mix(diffuseColor.rgb, pl, torn*0.92);
      }`;
    const flat_ = /* glsl */`
      vec4 nA = texture2D(uNoise, vShellPos.xz*0.17 + 0.31);
      vec4 nB = texture2D(uNoise, vShellPos.xz*0.61);
      diffuseColor.rgb *= 0.88 + 0.24*nA.g;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.59, 0.50), smoothstep(0.58, 0.88, nB.r)*uMold);`;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShellPos;\nuniform sampler2D uNoise;\nuniform float uMold;\nuniform float uTorn;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n{${kind === 'wall' ? wall : flat_}\n}`);
  };
}

/* ------------------------------------------------------------------ 몰딩 단면 [벽에서 나온 거리, 높이] */

const PROFILE = {
  baseDark: [[0, 0.075], [0.010, 0.075], [0.014, 0.068], [0.014, 0]],
  basePaint: [[0, 0.150], [0.006, 0.150], [0.010, 0.142], [0.011, 0.128], [0.017, 0.122], [0.018, 0]],
  crownDark: [[0, H - 0.078], [0.010, H - 0.078], [0.014, H - 0.066], [0.024, H - 0.052], [0.044, H - 0.026], [0.054, H - 0.018], [0.058, H]],
  crownPaint: [[0, H - 0.070], [0.008, H - 0.070], [0.012, H - 0.058], [0.030, H - 0.030], [0.046, H - 0.014], [0.050, H]],
  // [문 구멍에서 바깥으로, 벽에서 나온 두께]
  casing: [[0, 0], [0, 0.014], [0.006, 0.018], [0.022, 0.018], [0.028, 0.014], [0.062, 0.016], [0.068, 0.024], [CASING - 0.004, 0.026], [CASING, 0.022], [CASING, 0]],
};

/* ------------------------------------------------------------------ 문짝 */

function panelFace(b, w, h, z, nz, off) {
  const st = 0.115, ys = [0, 0.205, 0.790, 0.955, h - 0.125, h];
  const uv = (x, y) => [x + off, y];
  const rect = (x0, y0, x1, y1) => b.quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, nz], [uv(x0, y0), uv(x1, y0), uv(x1, y1), uv(x0, y1)]);
  rect(0, 0, st, h); rect(w - st, 0, w, h);
  for (const [a, c] of [[0, 1], [2, 3], [4, 5]]) rect(st, ys[a], w - st, ys[c]);
  // 판 테두리: 안으로 들어갔다 다시 올라오는 홈. 홈은 정점색으로 때를 입힌다.
  const rings = [[0, 0, 0.72], [0.007, 0.004, 0.95], [0.016, 0.001, 0.70], [0.024, -0.010, 0.30], [0.032, -0.010, 0.34], [0.060, -0.004, 0.92], [0.064, -0.003, 1.0]];
  for (const [a, c] of [[1, 2], [3, 4]]) {
    const x0 = st, x1 = w - st, y0 = ys[a], y1 = ys[c];
    const P = ([i, d]) => [[x0 + i, y0 + i, z + d*nz], [x1 - i, y0 + i, z + d*nz], [x1 - i, y1 - i, z + d*nz], [x0 + i, y1 - i, z + d*nz]];
    for (let r = 0; r < rings.length - 1; r++) {
      const A = P(rings[r]), B = P(rings[r + 1]), di = rings[r + 1][0] - rings[r][0], dd = rings[r + 1][1] - rings[r][1];
      const l = Math.hypot(di, dd), sx = -dd/l, sz = di/l;
      const ns = [[0, sx, sz*nz], [-sx, 0, sz*nz], [0, -sx, sz*nz], [sx, 0, sz*nz]];
      for (let k = 0; k < 4; k++) {
        const q = (k + 1) % 4, pts = [A[k], A[q], B[q], B[k]];
        b.quad(pts, ns[k], pts.map((p) => uv(p[0], p[1])), [rings[r][2], rings[r][2], rings[r + 1][2], rings[r + 1][2]]);
      }
    }
    const last = P(rings.at(-1));
    b.quad(last, [0, 0, nz], last.map((p) => uv(p[0], p[1])));
  }
}

function leafGeometry(w, h, sign, off) {
  // 로컬 축: +x 는 경첩에서 손잡이 쪽, z 0 은 방 쪽 면, sign*LEAF_T 는 복도 쪽 면
  const b = new Builder(), z1 = sign*LEAF_T;
  panelFace(b, w, h, 0, -sign, off + 0.37);
  panelFace(b, w, h, z1, sign, off);
  const lo = Math.min(0, z1), hi = Math.max(0, z1);
  const edge = (pts, n) => b.quad(pts, n, pts.map((p) => [p[2] + p[0]*0.2 + off, p[1]]), 0.75);
  edge([[0, 0, lo], [0, 0, hi], [0, h, hi], [0, h, lo]], [-1, 0, 0]);
  edge([[w, 0, lo], [w, 0, hi], [w, h, hi], [w, h, lo]], [1, 0, 0]);
  edge([[0, h, lo], [w, h, lo], [w, h, hi], [0, h, hi]], [0, 1, 0]);
  edge([[0, 0, lo], [w, 0, lo], [w, 0, hi], [0, 0, hi]], [0, -1, 0]);
  return b.build();
}

function hardware(w, sign, peephole) {
  const b = new Builder(), M = new THREE.Matrix4(), R = new THREE.Matrix4();
  const metalUV = (p) => [p.x + p.z, p.y];
  const kx = w - 0.062, ky = 0.985;
  for (const side of [0, 1]) {
    const z = side ? sign*LEAF_T : 0, nz = side ? sign : -sign;
    // 길쭉한 받침판
    const plate = new THREE.Shape(); const pw = 0.021, ph = 0.088;
    plate.moveTo(-pw, -ph); plate.lineTo(pw, -ph); plate.lineTo(pw, ph - 0.012); plate.quadraticCurveTo(pw, ph, 0, ph + 0.008); plate.quadraticCurveTo(-pw, ph, -pw, ph - 0.012); plate.closePath();
    const pg = new THREE.ExtrudeGeometry(plate, { depth: 0.002, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 1, curveSegments: 5 });
    M.makeTranslation(kx, ky, z); R.makeRotationY(nz > 0 ? 0 : Math.PI);
    b.add(pg, M.clone().multiply(R), { uv: metalUV, c: 0.8 });
    // 둥근 손잡이
    const pts = [[0, 0.060], [0.010, 0.0595], [0.019, 0.056], [0.0245, 0.049], [0.0255, 0.042], [0.022, 0.035], [0.013, 0.030], [0.0085, 0.025], [0.008, 0.010], [0.014, 0.006], [0.017, 0.002]]
      .map(([x, y]) => new THREE.Vector2(x, y)).reverse();
    const knob = new THREE.LatheGeometry(pts, 18);
    R.makeRotationX(nz > 0 ? Math.PI/2 : -Math.PI/2);
    M.makeTranslation(kx, ky + 0.018, z);
    b.add(knob, M.clone().multiply(R), { uv: metalUV });
    // 열쇠 구멍
    const hole = new THREE.CircleGeometry(0.0045, 10);
    M.makeTranslation(kx, ky - 0.045, z + nz*0.0042); R.makeRotationY(nz > 0 ? 0 : Math.PI);
    b.add(hole, M.clone().multiply(R), { uv: metalUV, c: 0.02 });
  }
  if (peephole) {
    const c = new THREE.CylinderGeometry(0.0085, 0.0095, 0.006, 14);
    R.makeRotationX(Math.PI/2); M.makeTranslation(w/2, 1.47, sign*(LEAF_T + 0.001));
    b.add(c, M.clone().multiply(R), { uv: metalUV, c: 0.18 });
  }
  for (const y of [0.24, 1.02, 1.80]) {
    const c = new THREE.CylinderGeometry(0.0065, 0.0065, 0.085, 8);
    M.makeTranslation(-0.003, y, -sign*0.004);
    b.add(c, M, { uv: metalUV, c: 0.55 });
  }
  return b.build();
}

function ironLeaf(w, h, sign) {
  const b = new Builder(), t = 0.045, z1 = sign*t;
  const lo = Math.min(0, z1), hi = Math.max(0, z1);
  const face = (x0, y0, x1, y1, z, nz, c = 1) => b.quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, nz], [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], c);
  for (const [z, nz] of [[0, -sign], [z1, sign]]) {
    face(0, 0, w, h, z, nz);
    // 눌러 찍은 두 칸의 테두리와 아래쪽 우유 투입구
    const rib = (x0, y0, x1, y1, r = 0.012, d = 0.005) => {
      const pr = [[-r, 0], [-r*0.4, d], [r*0.4, d], [r, 0]];
      const pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], ns = [[0, -1], [1, 0], [0, 1], [-1, 0]];
      for (let k = 0; k < 4; k++) b.sweep([pts[k], pts[k + 1]], [ns[k]], pr, [0, -0.01], (p, q, e) => [p, q, z + nz*e], { shade: (o, e) => (e > 0 ? 1.12 : 0.45) });
    };
    rib(0.09, 1.16, w - 0.09, h - 0.12); rib(0.09, 0.46, w - 0.09, 0.90); rib(0.10, 0.12, 0.38, 0.32, 0.009, 0.008);
  }
  const edge = (pts, n) => b.quad(pts, n, pts.map((p) => [p[2] + p[0], p[1]]), 0.7);
  edge([[0, 0, lo], [0, 0, hi], [0, h, hi], [0, h, lo]], [-1, 0, 0]); edge([[w, 0, lo], [w, 0, hi], [w, h, hi], [w, h, lo]], [1, 0, 0]);
  edge([[0, h, lo], [w, h, lo], [w, h, hi], [0, h, hi]], [0, 1, 0]); edge([[0, 0, lo], [w, 0, lo], [w, 0, hi], [0, 0, hi]], [0, -1, 0]);
  return b.build();
}

function ironHardware(w, sign) {
  const b = new Builder(), M = new THREE.Matrix4(), R = new THREE.Matrix4(), t = 0.045;
  const uv = (p) => [p.x + p.z, p.y];
  const kx = w - 0.075;
  for (const side of [0, 1]) {
    const z = side ? sign*t : 0, nz = side ? sign : -sign;
    b.box(kx - 0.024, 0.90, Math.min(z, z + nz*0.010), kx + 0.024, 1.13, Math.max(z, z + nz*0.010));
    b.box(kx - 0.115, 1.030, Math.min(z + nz*0.045, z + nz*0.062), kx + 0.012, 1.050, Math.max(z + nz*0.045, z + nz*0.062));
    R.makeRotationX(Math.PI/2); M.makeTranslation(kx, 1.04, z + nz*0.03);
    b.add(new THREE.CylinderGeometry(0.010, 0.012, 0.055, 12), M.clone().multiply(R), { uv });
    M.makeTranslation(kx, 1.27, z + nz*0.010);
    b.add(new THREE.CylinderGeometry(0.024, 0.027, 0.022, 18), M.clone().multiply(R), { uv, c: 0.8 });
    M.makeTranslation(w/2, 1.50, z + nz*0.002);
    b.add(new THREE.CylinderGeometry(0.011, 0.013, 0.008, 14), M.clone().multiply(R), { uv, c: 0.3 });
  }
  return b.build();
}

/* ------------------------------------------------------------------ 본체 */

export function createShell(ctx, { surfaces = {}, hallFixtures = true, detail = 2 } = {}) {
  const { materials, events, state } = ctx;
  const group = new THREE.Group(); group.name = 'shell';
  const rooms = {};
  for (const [id, r] of Object.entries(HOUSE.rooms)) rooms[id] = { ...r, ...(surfaces[id] || {}) };
  const colliders = [], solids = [], disposables = [], lights = [], interactables = [], doors = [];
  const roomGroups = {}, openingGroups = {};

  /* 재질: 공용 재질을 복제해 정점색과 때를 얹는다 (원본은 건드리지 않는다) */
  const matCache = new Map();
  function shellMat(key) {
    if (matCache.has(key)) return matCache.get(key);
    const [name, kind = 'plain', amount = '1'] = key.split('|');
    const params = { vertexColors: true };
    if (kind !== 'plain') {
      params.onBeforeCompile = decay(materials.noise, kind, Number(amount), name.startsWith('wallpaper') ? 1 : 0);
      params.cacheKey = `shell-${kind}`;
    }
    const m = materials.variant(name, params);
    matCache.set(key, m);
    return m;
  }

  /* 벽/바닥/천장 */
  function gridLines(lo, hi, extra, step, near = [0.05, 0.13, 0.28, 0.55]) {
    const s = new Set([lo, hi, ...extra.filter((v) => v > lo && v < hi)]);
    for (const d of near) { if (lo + d < hi) s.add(lo + d); if (hi - d > lo) s.add(hi - d); }
    const n = Math.ceil((hi - lo)/step);
    for (let k = 1; k < n; k++) s.add(lo + (hi - lo)*k/n);
    const sorted = [...s].sort((a, b) => a - b);
    return sorted.filter((v, k) => k === 0 || v - sorted[k - 1] > 1e-4);
  }

  function buildWall(batch, id, r, s, index) {
    const holes = holesOf(id, s), [lo, hi] = s.u;
    const mold = { hall: 1.0, entry: 1.0, living: 0.35, kitchen: 0.8, bath: 0.9, board: 0.7 }[id] ?? 0.55;
    const b = batch.get(`${r.wall}|wall|${mold}`);
    const us = gridLines(lo, hi, holes.flatMap((h) => [h.u0, h.u1]), 0.7);
    const ys = gridLines(0, H, holes.flatMap((h) => [h.y0, h.y1]), 0.5, [0.04, 0.12, 0.3]);
    const cut = (u, y) => holes.some((h) => u > h.u0 && u < h.u1 && y > h.y0 && y < h.y1);
    // 모서리가 열린 쪽(옆이 뚫린 벽)은 어둡게 하지 않는다
    const openLo = holes.some((h) => h.u0 <= lo + 1e-3), openHi = holes.some((h) => h.u1 >= hi - 1e-3);
    const ao = (u, y) => {
      let a = 1;
      if (!openLo) a *= 1 - 0.42*Math.exp(-(u - lo)/0.16);
      if (!openHi) a *= 1 - 0.42*Math.exp(-(hi - u)/0.16);
      a *= 1 - 0.40*Math.exp(-y/0.14);
      a *= 1 - 0.46*Math.exp(-(H - y)/0.15);
      return a;
    };
    const pos = (u, y) => (s.axis === 'x' ? [s.at, y, u] : [u, y, s.at]);
    const n = [s.n[0], 0, s.n[1]], flip = s.n[0] + s.n[1] > 0 ? 1 : -1, off = index*0.53*1.37 + (id.length*0.31);
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
      const u0 = us[i], u1 = us[i + 1], y0 = ys[j], y1 = ys[j + 1];
      if (cut((u0 + u1)/2, (y0 + y1)/2)) continue;
      b.quad([pos(u0, y0), pos(u1, y0), pos(u1, y1), pos(u0, y1)], n,
        [[u0*flip + off, y0], [u1*flip + off, y0], [u1*flip + off, y1], [u0*flip + off, y1]],
        [ao(u0, y0), ao(u1, y0), ao(u1, y1), ao(u0, y1)]);
    }
    return holes;
  }

  function buildFlat(batch, id, r, y) {
    const up = y === 0, key = up ? `${r.floor}|flat|0.55` : `${r.ceiling}|flat|0.8`;
    const b = batch.get(key);
    const xs = gridLines(r.x[0], r.x[1], [], 0.8), zs = gridLines(r.z[0], r.z[1], [], 0.8);
    const segs = [];
    for (const s of sidesOf(r)) {
      const gaps = holesOf(id, s).filter((h) => h.opening && (up || h.opening.kind === 'open')).map((h) => [h.u0, h.u1]);
      for (const [a, c] of subtract(s.u[0], s.u[1], gaps)) segs.push({ s, a, c });
    }
    const ao = (x, z) => {
      let v = 1;
      for (const { s, a, c } of segs) {
        const u = s.axis === 'x' ? z : x, d = Math.abs((s.axis === 'x' ? x : z) - s.at);
        const du = Math.max(a - u, u - c, 0);
        v *= 1 - (up ? 0.44 : 0.40)*Math.exp(-Math.hypot(d, du)/0.20);
      }
      return v;
    };
    const o = id.length*0.77 + r.x[0];
    for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < zs.length - 1; j++) {
      const c = [[xs[i], zs[j]], [xs[i + 1], zs[j]], [xs[i + 1], zs[j + 1]], [xs[i], zs[j + 1]]];
      b.quad(c.map(([x, z]) => [x, y, z]), [0, up ? 1 : -1, 0], c.map(([x, z]) => (up ? [x, z] : [x + o, z + o*0.6])), c.map(([x, z]) => ao(x, z)));
    }
  }

  /* 방 둘레 몰딩: 문 구멍에서 끊고 모서리에서 연귀로 잇는다 */
  function buildTrims(batch, id, r) {
    if (r.trim === 'none') return;
    const dark = r.trim === 'dark', mat = dark ? 'woodDark' : 'trimPaint';
    const [w, e] = r.x, [nz, sz] = r.z;
    const by = Object.fromEntries(sidesOf(r).map((s) => [s.side, s]));
    // 남서 -> 남동 -> 북동 -> 북서 순서로 한 바퀴
    const loop = [
      { s: by.south, a: [w, sz], b: [e, sz] }, { s: by.east, a: [e, sz], b: [e, nz] },
      { s: by.north, a: [e, nz], b: [w, nz] }, { s: by.west, a: [w, nz], b: [w, sz] },
    ];
    for (const [profile, isBase] of [[dark ? PROFILE.baseDark : PROFILE.basePaint, true], [dark ? PROFILE.crownDark : PROFILE.crownPaint, false]]) {
      const runs = [];
      for (const L of loop) {
        const k = L.s.axis === 'x' ? 1 : 0, dir = Math.sign(L.b[k] - L.a[k]);
        const cuts = holesOf(id, L.s).filter((h) => (isBase ? h.y0 < 0.1 : h.y1 > H - 0.05)).map((h) => {
          const pad = (h.opening && h.opening.kind !== 'open') || h.window ? CASING : 0;
          return [h.u0 - pad, h.u1 + pad];
        });
        const parts = subtract(L.s.u[0], L.s.u[1], cuts).map(([a, b]) => (dir > 0 ? [a, b] : [b, a]));
        parts.sort((m, n) => (m[0] - n[0])*dir);
        for (const [a, b] of parts) {
          const P = (u) => (k ? [L.a[0], u] : [u, L.a[1]]);
          const prev = runs.at(-1), A = P(a);
          if (prev && Math.hypot(prev.pts.at(-1)[0] - A[0], prev.pts.at(-1)[1] - A[1]) < 1e-4) { prev.pts.push(P(b)); prev.ns.push(L.s.n); }
          else runs.push({ pts: [A, P(b)], ns: [L.s.n] });
        }
      }
      // 처음과 끝이 만나면 하나로
      const f = runs[0], l = runs.at(-1);
      if (runs.length > 1 && Math.hypot(f.pts[0][0] - l.pts.at(-1)[0], f.pts[0][1] - l.pts.at(-1)[1]) < 1e-4) {
        l.pts.push(...f.pts.slice(1)); l.ns.push(...f.ns); runs.shift();
      }
      const ref = isBase ? [0, 0] : [0, H], b = batch.get(mat);
      const shade = isBase ? (o, y) => (y < 0.01 ? 0.42 : y > 0.12 ? 0.78 : 0.92) : (o, y) => (o < 0.005 ? 0.6 : 0.88);
      runs.forEach((run, q) => b.sweep(run.pts, run.ns, profile, ref, (x, z, y) => [x, y, z], { off: q*0.7 + id.length, shade }));
    }
  }

  /* 문틀 장식: 벽면 위 U자 경로 */
  function buildCasing(b, axis, at, nSign, u0, u1, y0, y1, closed, off) {
    const map = (u, y, d) => (axis === 'x' ? [at + nSign*d, y, u] : [u, y, at + nSign*d]);
    const pts = closed ? [[u0, y0], [u0, y1], [u1, y1], [u1, y0], [u0, y0]] : [[u0, 0], [u0, y1], [u1, y1], [u1, 0]];
    const ns = closed ? [[-1, 0], [0, 1], [1, 0], [0, -1]] : [[-1, 0], [0, 1], [1, 0]];
    const shade = (o, d) => (d < 0.001 ? 0.45 : o > 0.02 && o < 0.066 ? 0.80 : 1);
    if (!closed) b.sweep(pts, ns, PROFILE.casing, [CASING/2, 0], map, { off, shade });
    else { // 네 모서리 모두 연귀가 되도록 변마다 이웃을 붙여 계산
      const ring = pts.slice(0, 4);
      for (let k = 0; k < 4; k++) {
        const A = ring[k], B = ring[(k + 1) % 4], n = ns[k], p = ns[(k + 3) % 4], q = ns[(k + 1) % 4];
        const ma = [n[0] + p[0], n[1] + p[1]], mb = [n[0] + q[0], n[1] + q[1]];
        let arc = 0;
        for (let j = 0; j < PROFILE.casing.length - 1; j++) {
          const [o0, e0] = PROFILE.casing[j], [o1, e1] = PROFILE.casing[j + 1], l = Math.hypot(o1 - o0, e1 - e0);
          let no = (e1 - e0)/l, ne = -(o1 - o0)/l;
          if (no*((o0 + o1)/2 - CASING/2) + ne*((e0 + e1)/2) < 0) { no = -no; ne = -ne; }
          const P = (Q, m, o, e) => map(Q[0] + m[0]*o, Q[1] + m[1]*o, e);
          const w0 = map(0, 0, 0), w1 = map(n[0]*no, n[1]*no, ne), L = Math.hypot(B[0] - A[0], B[1] - A[1]);
          b.quad([P(A, ma, o0, e0), P(B, mb, o0, e0), P(B, mb, o1, e1), P(A, ma, o1, e1)], [w1[0] - w0[0], w1[1] - w0[1], w1[2] - w0[2]],
            [[off + k, arc], [off + k + L, arc], [off + k + L, arc + l], [off + k, arc + l]], [shade(o0, e0), shade(o0, e0), shade(o1, e1), shade(o1, e1)]);
          arc += l;
        }
      }
    }
  }

  /* 창: 안쪽 마감, 틀, 미닫이 창짝, 유리, 바깥 풍경 */
  const night = new THREE.ShaderMaterial({
    fog: false,
    uniforms: { uNoise: { value: materials.noise }, uTime: { value: 0 }, uLevel: { value: 1 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position, 1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.0); }',
    fragmentShader: /* glsl */`
      varying vec3 vP; uniform sampler2D uNoise; uniform float uTime, uLevel;
      void main(){
        // 눈높이에서 본 방향으로 그려 유리 너머가 멀리 있는 것처럼 보이게 한다
        vec3 d = normalize(vP - cameraPosition);
        float az = atan(d.z, abs(d.x)), el = d.y/max(length(d.xz), 1e-3);
        vec4 n = texture2D(uNoise, vec2(az*0.55 + uTime*0.0015, el*0.8));
        float haze = exp(-abs(el - 0.03)*4.2);
        vec3 c = mix(vec3(0.036, 0.046, 0.050), vec3(0.120, 0.150, 0.152), haze)*(0.55 + 0.9*n.r);
        // 안개 속 건너편 건물 실루엣과 드문 불빛
        float cell = floor(az*6.0); float top = 0.10 + 0.26*texture2D(uNoise, vec2(cell*0.137, 0.31)).g;
        float b = smoothstep(top + 0.03, top - 0.03, el);
        c = mix(c, c*0.40, b*0.75);
        vec2 w = vec2(fract(az*36.0), fract(el*22.0)); vec2 wi = vec2(floor(az*36.0), floor(el*22.0));
        float on = step(0.80, texture2D(uNoise, wi*vec2(0.173, 0.291)).b);
        float pane = smoothstep(0.12, 0.42, w.x)*smoothstep(0.88, 0.58, w.x)*smoothstep(0.18, 0.45, w.y)*smoothstep(0.85, 0.55, w.y);
        c += vec3(0.050, 0.034, 0.016)*on*pane*b*step(0.0, el);
        gl_FragColor = vec4(c*uLevel, 1.0);
      }`,
  });

  function buildWindow(batch, glassBatch, outside, id, r, s, w) {
    const u0 = w.center - w.width/2, u1 = w.center + w.width/2, y0 = w.sill, y1 = w.sill + w.height, T = 0.2;
    const sg = -(s.axis === 'x' ? s.n[0] : s.n[1]); // 바깥 방향
    const P = (u, y, d) => (s.axis === 'x' ? [s.at + sg*d, y, u] : [u, y, s.at + sg*d]);
    const frame = 'frameGrey';
    const box = (b, ua, ya, da, ub, yb, db, o) => {
      const A = P(ua, ya, da), B = P(ub, yb, db);
      b.box(Math.min(A[0], B[0]), Math.min(A[1], B[1]), Math.min(A[2], B[2]), Math.max(A[0], B[0]), Math.max(A[1], B[1]), Math.max(A[2], B[2]), o);
    };
    const f = batch.get(frame);
    if (r.trim !== 'none') buildCasing(batch.get(r.trim === 'dark' ? 'woodDark' : 'trimPaint'), s.axis, s.at, -sg, u0, u1, y0, y1, w.sill > 0.3, w.center);
    const fw = w.width > 2 ? 0.075 : 0.05;
    // 바깥틀 (벽 두께 전체를 감싼다)
    box(f, u0, y0, 0, u0 + fw, y1, T, { off: 0.1 }); box(f, u1 - fw, y0, 0, u1, y1, T, { off: 0.4 });
    box(f, u0, y1 - fw, 0, u1, y1, T, { off: 0.7 }); box(f, u0, y0, -0.012, u1, y0 + fw*0.8, T, { off: 1.1 });
    if (w.sill > 0.3) box(f, u0 - CASING, y0 - 0.03, -0.055, u1 + CASING, y0 + 0.002, 0.02, { off: 1.7 });
    // 미닫이 창짝: 두 줄 레일에 번갈아
    const iw = w.width - fw*2, pw = iw/w.panes, sw = w.width > 2 ? 0.058 : 0.04, g = glassBatch.get('glass');
    for (let k = 0; k < w.panes; k++) {
      const d = k % 2 ? 0.125 : 0.075, a = u0 + fw + pw*k - (k ? 0.02 : 0), c = u0 + fw + pw*(k + 1) + (k < w.panes - 1 ? 0.02 : 0);
      const ya = y0 + fw*0.8, yb = y1 - fw, z0 = d - 0.018, z1 = d + 0.018;
      box(f, a, ya, z0, a + sw, yb, z1, { off: k*0.31 }); box(f, c - sw, ya, z0, c, yb, z1, { off: k*0.47 });
      box(f, a, yb - sw, z0, c, yb, z1, { off: k*0.59 }); box(f, a, ya, z0, c, ya + sw*1.5, z1, { off: k*0.71 });
      const q = [[a + sw, ya + sw*1.5], [c - sw, ya + sw*1.5], [c - sw, yb - sw], [a + sw, yb - sw]];
      g.quad(q.map(([u, y]) => P(u, y, d)), s.axis === 'x' ? [-sg, 0, 0] : [0, 0, -sg], q.map(([u, y]) => [u + k*0.4, y]));
    }
    // 바깥
    const B = outside.get('night');
    const far = w.balcony ? 1.55 : 0.8, m = w.balcony ? 5.3 : 1.0; // 비스듬히 봐도 끝이 보이지 않게
    const q = [[u0 - m, -0.6], [u1 + m, -0.6], [u1 + m, 3.4], [u0 - m, 3.4]];
    B.quad(q.map(([u, y]) => P(u, y, far)), s.axis === 'x' ? [-sg, 0, 0] : [0, 0, -sg], q);
    if (w.balcony) {
      const rail = outside.get('metalDark'), slab = outside.get('plaster');
      box(slab, u0 - 0.6, -0.12, T, u1 + 0.6, -0.02, 1.30, { c: 0.35 });
      for (const y of [0.12, 0.62, 1.08]) box(rail, u0 - 0.6, y, 1.20, u1 + 0.6, y + (y > 1 ? 0.045 : 0.025), 1.24);
      for (let u = u0 - 0.55; u < u1 + 0.6; u += 0.115) box(rail, u, 0.12, 1.21, u + 0.014, 1.08, 1.225);
    }
    // 창에서 스며드는 푸른 밤빛
    const L = new THREE.PointLight(0x9fc4d8, 1, 1, 2);
    const p = P(w.center, y0 + w.height*0.70, 0.75); L.position.set(...p); // 창 바깥에 두어 창틀 안쪽 면과 방바닥에 닿게 한다
    L.intensity = 1.60*Math.sqrt(w.width*w.height); L.distance = 2.2 + w.width*0.35; L.name = `${w.id}_glow`;
    lights.push(L); roomGroups[id].add(L);
  }

  /* 충돌/그림자용 벽 덩어리 */
  function buildSolids(id, r) {
    for (const s of sidesOf(r)) {
      const inner = HOUSE.openings.some((o) => o.kind === 'door' && !o.iron && o.axis === s.axis && Math.abs(o.at[o.rooms.indexOf(id)] - s.at) < 1e-6);
      const t = inner ? 0.1 : 0.2, sg = -(s.axis === 'x' ? s.n[0] : s.n[1]);
      const add = (a, b, y0, y1, walk) => {
        const [m0, m1] = sg > 0 ? [s.at, s.at + t] : [s.at - t, s.at];
        const box = s.axis === 'x' ? new THREE.Box3(new THREE.Vector3(m0, y0, a), new THREE.Vector3(m1, y1, b))
          : new THREE.Box3(new THREE.Vector3(a, y0, m0), new THREE.Vector3(b, y1, m1));
        solids.push(box); if (walk) colliders.push(box);
      };
      const holes = holesOf(id, s), pass = holes.filter((h) => h.opening), wins = holes.filter((h) => h.window);
      for (const [a, b] of subtract(s.u[0], s.u[1], holes.map((h) => [h.u0, h.u1]))) add(a, b, 0, H, true);
      for (const h of pass) if (h.y1 < H - 0.01) add(h.u0, h.u1, h.y1, H, true);
      for (const h of wins) {
        if (h.y0 > 0.01) add(h.u0, h.u1, 0, h.y0, false);
        if (h.y1 < H - 0.01) add(h.u0, h.u1, h.y1, H, false);
        // 창은 빛은 통과하지만 사람은 못 지나간다
        const k = sg > 0 ? [s.at, s.at + t] : [s.at - t, s.at];
        colliders.push(s.axis === 'x' ? new THREE.Box3(new THREE.Vector3(k[0], 0, h.u0), new THREE.Vector3(k[1], H, h.u1))
          : new THREE.Box3(new THREE.Vector3(h.u0, 0, k[0]), new THREE.Vector3(h.u1, H, k[1])));
      }
    }
  }

  /* 벽지가 말려 일어난 조각 */
  function buildPeels(batch) {
    const list = [
      // 방, 벽, 위치 u, 아래 y, 위 y, 폭, 말림, 방향
      ['living', 'west', -1.62, 1.28, 1.72, 0.050, 0.030, 1], ['living', 'west', -4.72, 0.95, 1.30, 0.040, 0.026, -1],
      ['living', 'west', -5.05, 1.70, 2.28, 0.070, 0.045, 1], ['living', 'north', 4.62, 0.60, 1.55, 0.045, 0.022, 1],
      ['living', 'north', 5.30, 1.55, 2.25, 0.060, 0.035, -1], ['living', 'north', 1.35, 1.35, 2.20, 0.055, 0.034, 1],
      ['hall', 'west', -6.42, 1.30, 2.20, 0.060, 0.034, 1], ['hall', 'west', -7.35, 0.22, 0.85, 0.050, 0.028, -1],
      ['hall', 'west', -10.35, 1.05, 1.90, 0.060, 0.036, 1], ['hall', 'west', -11.30, 1.60, 2.28, 0.080, 0.048, -1],
      ['hall', 'east', -7.90, 1.20, 2.10, 0.060, 0.034, 1], ['hall', 'east', -10.30, 0.30, 1.05, 0.050, 0.030, -1],
      ['hall', 'east', -13.10, 1.50, 2.25, 0.070, 0.044, 1],
    ];
    for (const [id, side, u, yb, y1, wide, curl, dir] of list) {
      const y0 = y1 - (y1 - yb)*0.45, w = wide*0.62; // 길면 막대처럼 보인다
      const r = rooms[id], s = sidesOf(r).find((k) => k.side === side), b = batch[id].get(`${r.wall}|peel`);
      const P = (du, y, d) => (s.axis === 'x' ? [s.at + s.n[0]*d, y, u + du*dir] : [u + du*dir, y, s.at + s.n[1]*d]);
      const NX = 5, NY = 9;
      const pt = (i, j) => {
        const a = i/NX, v = j/NY, k = Math.sin(v*Math.PI)**0.7*(0.75 + 0.25*Math.sin(v*17 + u*9));
        const ang = a*k*2.1; // 폭 방향으로 말리는 각도
        const x = a < 1e-6 ? 0 : (k > 0.02 ? w*Math.sin(ang)/(k*2.1) : w*a), d = k > 0.02 ? w*(1 - Math.cos(ang))/(k*2.1) : 0;
        return P(x, y0 + (y1 - y0)*v, 0.0015 + d*(curl/0.034));
      };
      for (let i = 0; i < NX; i++) for (let j = 0; j < NY; j++) {
        const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
        const e1 = q[1].map((v, k) => v - q[0][k]), e2 = q[3].map((v, k) => v - q[0][k]);
        let n = [e1[1]*e2[2] - e1[2]*e2[1], e1[2]*e2[0] - e1[0]*e2[2], e1[0]*e2[1] - e1[1]*e2[0]];
        const l = Math.hypot(...n) || 1, sgn = Math.sign(n[0]*s.n[0] + n[2]*s.n[1]) || 1; n = n.map((v) => v/l*sgn);
        const c = (a) => 0.50 + 0.42*a/NX;
        b.quad(q, n, q.map((p) => [(s.axis === 'x' ? p[2] : p[0])*1.0, p[1]]), [c(i), c(i + 1), c(i + 1), c(i)]);
      }
    }
  }

  /* 복도 천장 배관, 전선, 꺼진 알전구 */
  function buildFixtures() {
    const batch = new Batch(), M = new THREE.Matrix4(), R = new THREE.Matrix4();
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const tube = (key, pts, rad, seg, c) => batch.get(key).add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.15), seg, rad, 8), M.identity(), { c, uv: (p) => [p.z, p.x + p.y] });
    tube('metalDark', [V(3.66, 2.352, -5.62), V(3.655, 2.350, -7.8), V(3.665, 2.346, -10.0), V(3.655, 2.351, -12.2), V(3.66, 2.350, -14.1)], 0.021, 40, 1.6);
    tube('metalDark', [V(3.735, 2.357, -5.62), V(3.735, 2.354, -8.4), V(3.728, 2.350, -9.0), V(3.735, 2.356, -11.5), V(3.735, 2.355, -14.1)], 0.015, 40, 1.3);
    for (const z of [-6.35, -7.95, -9.55, -11.15, -12.75, -13.85]) {
      const b = batch.get('metalDark');
      b.box(3.625, 2.318, z - 0.011, 3.765, 2.324, z + 0.011, { c: 1.8 }); b.box(3.625, 2.32, z - 0.011, 3.631, H, z + 0.011, { c: 1.8 }); b.box(3.759, 2.32, z - 0.011, 3.765, H, z + 0.011, { c: 1.8 });
    }
    const cable = []; for (let k = 0; k <= 26; k++) cable.push(V(2.672 + 0.006*Math.sin(k*1.7), 2.318 - 0.016*Math.abs(Math.sin(k*0.9)), -5.6 - k*0.325));
    tube('rubber', cable, 0.0045, 80, 1.5);
    for (const [k, z] of [-6.95, -9.75, -12.55].entries()) {
      const x = 3.3, rose = new THREE.LatheGeometry([[0.001, -0.026], [0.020, -0.025], [0.040, -0.018], [0.052, -0.006], [0.054, 0]].map((p) => new THREE.Vector2(...p)), 20);
      batch.get('metalDark').add(rose, M.makeTranslation(x, H, z), { c: 1.6, uv: (p) => [p.x, p.z] });
      const dx = 0.006*(k - 1), y1 = H - 0.175;
      tube('rubber', [V(x, H - 0.02, z), V(x + dx + 0.004, H - 0.09, z + 0.003), V(x + dx, y1, z)], 0.0035, 10, 1.4);
      batch.get('metalDark').add(new THREE.CylinderGeometry(0.012, 0.0145, 0.034, 14), M.makeTranslation(x + dx, y1 - 0.016, z), { c: 1.2 });
      const bulb = new THREE.LatheGeometry([[0.0005, -0.100], [0.012, -0.0975], [0.022, -0.090], [0.0285, -0.077], [0.030, -0.066], [0.027, -0.052], [0.019, -0.036], [0.0135, -0.022], [0.013, 0]].map((p) => new THREE.Vector2(...p)), 20);
      bulb.scale(1.25, 1.12, 1.25); batch.get('bulb').add(bulb, M.makeTranslation(x + dx, y1 - 0.026, z));
      batch.get('metalDark').add(new THREE.CylinderGeometry(0.0022, 0.004, 0.035, 6), M.multiply(R.makeTranslation(0, -0.03, 0)), { c: 2 });
    }
    const bulbMat = new THREE.MeshStandardMaterial({ color: 0x8a867a, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.55, envMapIntensity: 2.0 });
    disposables.push(bulbMat);
    const g = new THREE.Group(); g.name = 'hallFixtures';
    for (const m of batch.meshes((k) => (k === 'bulb' ? bulbMat : shellMat(k)), { cast: true })) g.add(m);
    return g;
  }

  /* 조립 */
  const batches = {}, glassB = {}, outB = {};
  let wallIndex = 0;
  for (const [id, r] of Object.entries(rooms)) {
    roomGroups[id] = new THREE.Group(); roomGroups[id].name = `shell_${id}`; group.add(roomGroups[id]);
    batches[id] = new Batch(); glassB[id] = new Batch(); outB[id] = new Batch();
    buildFlat(batches[id], id, r, 0); buildFlat(batches[id], id, r, H);
    for (const s of sidesOf(r)) {
      const holes = buildWall(batches[id], id, r, s, wallIndex++);
      for (const h of holes) if (h.window) buildWindow(batches[id], glassB[id], outB[id], id, r, s, h.window);
    }
    buildTrims(batches[id], id, r);
    buildSolids(id, r);
  }
  if (detail > 0) buildPeels(batches);
  const peelMats = new Map();
  const pick = (key) => {
    if (key === 'night') return night;
    if (!key.endsWith('|peel')) return shellMat(key);
    if (!peelMats.has(key)) peelMats.set(key, materials.variant(key.split('|')[0], { vertexColors: true, side: THREE.DoubleSide }));
    return peelMats.get(key);
  };
  for (const id of Object.keys(rooms)) {
    for (const m of batches[id].meshes(pick)) { if (m.name.endsWith('|peel')) m.castShadow = true; roomGroups[id].add(m); }
    for (const m of outB[id].meshes(pick, { receive: false })) roomGroups[id].add(m);
    for (const m of glassB[id].meshes(pick, { receive: false })) { m.renderOrder = 5; roomGroups[id].add(m); }
  }
  const fixtures = hallFixtures ? buildFixtures() : null;
  if (fixtures) roomGroups.hall.add(fixtures);

  /* 벽 덩어리는 화면에 그리지 않고 그림자만 만든다 */
  const proxyB = new Builder();
  for (const b of solids) proxyB.box(b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z);
  const proxyMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const proxy = new THREE.Mesh(proxyB.build(), proxyMat);
  proxy.name = 'shadowWalls'; proxy.castShadow = true; proxy.renderOrder = -10; proxy.frustumCulled = false; group.add(proxy);
  disposables.push(proxyMat, night);

  /* 문과 통로 */
  for (const o of HOUSE.openings) {
    const g = new THREE.Group(); g.name = o.id; group.add(g); openingGroups[o.id] = g;
    if (o.kind === 'open') continue;
    const batch = new Batch(), key = o.iron ? 'ironRust' : o.kind === 'arch' ? 'woodDark' : 'trimPaint', b = batch.get(key);
    const u0 = o.center - o.width/2, u1 = o.center + o.width/2, y1 = o.height, [a0, a1] = o.at, lo = Math.min(a0, a1), hi = Math.max(a0, a1);
    const B = (ua, ya, da, ub, yb, db, opt) => (o.axis === 'x' ? b.box(da, ya, ua, db, yb, ub, opt) : b.box(ua, ya, da, ub, yb, db, opt));
    // 안쪽 판
    B(u0, 0, lo, u0 + JAMB, y1, hi, { off: 0.2, c: 0.82 }); B(u1 - JAMB, 0, lo, u1, y1, hi, { off: 0.9, c: 0.82 });
    B(u0, y1 - JAMB, lo, u1, y1, hi, { off: 1.4, c: 0.72 });
    const s0 = Math.sign(a0 - a1);
    buildCasing(b, o.axis, a0, s0, u0, u1, 0, y1, false, o.center);
    if (o.rooms[1] !== 'outside') buildCasing(b, o.axis, a1, -s0, u0, u1, 0, y1, false, o.center + 0.5);
    // 문턱
    const sill = batch.get(o.iron ? 'metal' : 'woodDark'), sy = o.kind === 'arch' ? 0.004 : 0.012;
    const S = (ua, da, ub, db) => (o.axis === 'x' ? sill.box(da, -0.002, ua, db, sy, ub, { c: 0.75 }) : sill.box(ua, -0.002, da, ub, sy, db, { c: 0.75 }));
    S(u0 + JAMB, lo - 0.004, u1 - JAMB, hi + 0.004);

    if (o.kind === 'door') {
      const w = o.width - JAMB*2 - 0.006, h = y1 - JAMB - 0.016;
      // 경첩은 남쪽(x축 벽) 또는 동쪽(z축 벽), 복도 반대쪽으로 열린다
      const face = o.iron ? a1 : a1, dirIn = Math.sign(a1 - a0);
      const closed = o.axis === 'x' ? [0, -1] : [-1, 0], openDir = o.axis === 'x' ? [dirIn, 0] : [0, dirIn];
      const hinge = o.axis === 'x' ? [face, u1 - JAMB - 0.003] : [u1 - JAMB - 0.003, face];
      const phi0 = Math.atan2(-closed[1], closed[0]);
      // 로컬 +z 의 월드 방향이 복도 쪽이면 +, 아니면 -
      const zx = Math.sin(phi0), zz = Math.cos(phi0), sign = Math.sign(-(zx*openDir[0] + zz*openDir[1]));
      const cross = closed[0]*openDir[1] - closed[1]*openDir[0]; // 여는 회전 방향
      const pivot = new THREE.Group(); pivot.position.set(hinge[0], 0.010, hinge[1]); pivot.rotation.y = phi0; g.add(pivot);
      const leaf = new THREE.Mesh(o.iron ? ironLeaf(w, h, sign) : leafGeometry(w, h, sign, doors.length*0.617 + 0.05), shellMat(o.iron ? 'ironRust' : 'doorPaint'));
      leaf.castShadow = leaf.receiveShadow = true; leaf.name = `${o.id}_leaf`; pivot.add(leaf);
      const hw = new THREE.Mesh(o.iron ? ironHardware(w, sign) : hardware(w, sign, true), shellMat(o.iron ? 'metal' : 'brass'));
      hw.castShadow = hw.receiveShadow = true; pivot.add(hw);
      // 문받이: 닫힌 문짝 뒤(복도 쪽)를 막아 빛이 새지 않게 한다
      const t = o.iron ? 0.045 : LEAF_T, sd = face - dirIn*(t + 0.002), se = sd - dirIn*0.018;
      const da = Math.min(sd, se), db = Math.max(sd, se), st = JAMB + 0.013;
      B(u0 + JAMB, 0, da, u0 + st, y1 - JAMB, db, { c: 0.7 }); B(u1 - st, 0, da, u1 - JAMB, y1 - JAMB, db, { c: 0.7 });
      B(u0 + JAMB, y1 - st, da, u1 - JAMB, y1 - JAMB, db, { c: 0.7 });
      doors.push(makeDoor(o, { pivot, leaf, w, h, t, hinge, closed, openDir, phi0, cross, sign }));
    }
    for (const m of batch.meshes(shellMat)) g.add(m);
  }

  // 현관문 밖 계단참: 열렸을 때만 보인다
  const landing = new THREE.Group(); landing.name = 'landing'; landing.visible = false; group.add(landing);
  {
    const batch = new Batch(), b = batch.get('plaster'), x0 = 2.5, x1 = 4.1, z0 = -17.6, z1 = -16.4;
    b.quad([[x0, 0, z0], [x1, 0, z0], [x1, 0, z1], [x0, 0, z1]], [0, 1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0.35);
    b.quad([[x0, H, z0], [x1, H, z0], [x1, H, z1], [x0, H, z1]], [0, -1, 0], [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], 0.35);
    b.quad([[x0, 0, z0], [x1, 0, z0], [x1, H, z0], [x0, H, z0]], [0, 0, 1], [[x0, 0], [x1, 0], [x1, H], [x0, H]], 0.4);
    for (const [x, n] of [[x0, 1], [x1, -1]]) b.quad([[x, 0, z0], [x, 0, z1], [x, H, z1], [x, H, z0]], [n, 0, 0], [[z0, 0], [z1, 0], [z1, H], [z0, H]], 0.4);
    for (const m of batch.meshes(shellMat)) landing.add(m);
    const box = (a, c, d, e) => colliders.push(new THREE.Box3(new THREE.Vector3(a, 0, d), new THREE.Vector3(c, H, e)));
    box(x0 - 0.2, x0, z0, z1); box(x1, x1 + 0.2, z0, z1); box(x0, x1, z0 - 0.2, z0);
  }

  function makeDoor(o, d) {
    const center = new THREE.Vector3(o.axis === 'x' ? (o.at[0] + o.at[1])/2 : o.center, 1.0, o.axis === 'x' ? o.center : (o.at[0] + o.at[1])/2);
    const door = {
      id: o.id, rooms: o.rooms, center, ...d,
      open: false, angle: 0, speed: 0, rattle: 0, moving: false,
      get locked() { return !!state.locks[o.id]; },
      // 충돌용 선분(문짝 중심선)과 반두께
      segment: { ax: 0, az: 0, bx: 0, bz: 0, r: d.t/2 },
    };
    door.place = (angle) => {
      const c = Math.cos(angle), s = Math.sin(angle);
      const dx = d.closed[0]*c + d.openDir[0]*s, dz = d.closed[1]*c + d.openDir[1]*s;
      const phi = Math.atan2(-dz, dx), ox = Math.sin(phi)*d.sign*d.t/2, oz = Math.cos(phi)*d.sign*d.t/2;
      const seg = door.segment;
      seg.ax = d.hinge[0] + ox; seg.az = d.hinge[1] + oz; seg.bx = seg.ax + dx*d.w; seg.bz = seg.az + dz*d.w;
      d.pivot.rotation.y = phi;
    };
    door.place(0);
    interactables.push({
      id: o.id, type: 'door', object: d.leaf, radius: 1.7, loops: null,
      get label() { return door.open ? '문 닫기' : '문 열기'; },
    });
    return door;
  }

  const doorById = Object.fromEntries(doors.map((d) => [d.id, d]));
  const sound = (id, door) => events.emit('sound:play', { id, position: door.center.clone() });

  const stops = [
    // 플레이어가 문을 조사했을 때: 잠겼으면 흔들리고, 아니면 door:toggle 을 보낸다
    events.on('interact', ({ id }) => {
      const door = doorById[id]; if (!door) return;
      if (door.locked && !door.open) {
        door.rattle = 0.45; sound('door_locked', door);
        events.emit('subtitle', { speaker: '', text: '잠겨 있다.' });
        return;
      }
      events.emit('door:toggle', { id, open: !door.open });
    }),
    // 누가 보냈든 door:toggle 하나로 문이 움직인다 (귀신, 연출 포함)
    events.on('door:toggle', ({ id, open }) => {
      const door = doorById[id]; if (!door || door.open === !!open) return;
      door.open = !!open; sound(open ? 'door_open' : 'door_close', door);
    }),
  ];

  const seg2 = (p, s) => { // 점과 선분 사이 거리
    const dx = s.bx - s.ax, dz = s.bz - s.az, t = Math.min(1, Math.max(0, ((p.x - s.ax)*dx + (p.z - s.az)*dz)/(dx*dx + dz*dz)));
    return Math.hypot(p.x - s.ax - dx*t, p.z - s.az - dz*t);
  };

  let time = 0;
  // blockers: [{ position, radius }] 문이 사람을 뚫고 지나가지 않게 한다. 움직인 문이 있으면 true.
  function update(dt, blockers = []) {
    time += dt; night.uniforms.uTime.value = time;
    let changed = false;
    for (const door of doors) {
      const goal = door.open ? OPEN_ANGLE : 0, diff = goal - door.angle;
      door.moving = Math.abs(diff) > 1e-4;
      if (door.moving) {
        const want = Math.sign(diff)*Math.min(2.3, 0.35 + Math.abs(diff)*3.2);
        door.speed += (want - door.speed)*Math.min(1, dt*9);
        const next = Math.abs(door.speed*dt) >= Math.abs(diff) ? goal : door.angle + door.speed*dt;
        const before = blockers.map((b) => seg2(b.position, door.segment));
        door.place(next);
        const hit = blockers.some((b, k) => { const d = seg2(b.position, door.segment); return d < b.radius + door.segment.r && d < before[k]; });
        if (hit) { door.place(door.angle); door.speed = 0; } else { door.angle = next; changed = true; }
        if (Math.abs(goal - door.angle) < 1e-4) { door.speed = 0; if (!door.open) sound('door_latch', door); }
      }
      if (door.rattle > 0) {
        door.rattle = Math.max(0, door.rattle - dt);
        if (door.angle === 0) { door.place(0.010*Math.abs(Math.sin(door.rattle*46))*Math.min(1, door.rattle*4)); changed = true; }
      }
    }
    landing.visible = doorById.door_front.angle > 0.001;
    return changed;
  }

  // 저장 불러오기 등에서 즉시 맞출 때
  function setDoor(id, open) {
    const door = doorById[id]; if (!door) return;
    door.open = !!open; door.angle = open ? OPEN_ANGLE : 0; door.speed = 0; door.place(door.angle);
    state.doors[id] = !!open;
  }

  // from 방에서 열린 문을 통해 이어진 방들
  function connectedRooms(from) {
    const seen = new Set([from]), queue = [from];
    while (queue.length) {
      const r = queue.shift();
      for (const o of HOUSE.openings) {
        if (!o.rooms.includes(r) || (o.kind === 'door' && doorById[o.id].angle < 0.002)) continue;
        const to = o.rooms[0] === r ? o.rooms[1] : o.rooms[0];
        if (rooms[to] && !seen.has(to)) { seen.add(to); queue.push(to); }
      }
    }
    return seen;
  }

  function setVisibleRooms(set) {
    for (const id of Object.keys(roomGroups)) roomGroups[id].visible = set.has(id);
    for (const o of HOUSE.openings) openingGroups[o.id].visible = o.rooms.some((r) => set.has(r));
  }

  group.traverse((o) => { if (!o.matrixAutoUpdate) o.updateMatrix(); });

  return {
    id: 'shell', group, colliders, solids, interactables, lights, hideSpots: [], doors, doorById, fixtures, rooms, roomGroups,
    setLoop() {}, update, setDoor, connectedRooms, setVisibleRooms,
    dispose() {
      stops.forEach((s) => s());
      group.traverse((o) => o.geometry?.dispose());
      disposables.forEach((d) => d.dispose());
      group.removeFromParent();
    },
  };
}
