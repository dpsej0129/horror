// 5회차의 길어진 거실. docs/target/02.png.
// 북쪽에는 다른 방이 붙어 있어 남쪽(z 0 -> 17)으로 늘린다. 폭은 6m 에서 4.15m 로 좁아진다.
// 북쪽 끝(z -5.5)의 복도 입구와 서쪽의 주방 입구는 원래 자리 그대로다.
import { random, noise, fbm, smooth } from './_s2-kit.js';

export const STRETCH = Object.freeze({
  x: [0, 4.15], z: [-5.5, 17],
  sofa: { x: 0.02, z: 11.83 }, table: { x: 1.57, z: 12.33 },
  spawn: { x: 2.07, z: 15.9, yaw: 0 },
});
const H = 2.4, [X0, X1] = STRETCH.x, [Z0, Z1] = STRETCH.z;
const ALCOVE = { z: [6.1, 9.4], x: -1.7 }, GAP = [2.6, 4.0], ARCH = [-1.35, -0.45], NICHE = [1.15, 2.0];
const WINDOWS = [[9.95, 12.25], [3.75, 6.05], [-2.5, -0.5]], WY = [0.05, 2.12];

// 천장과 바닥의 일렁임. 골격과 만나는 북쪽 끝에서는 0 이 된다
const sag = (x, z) => { const a = smooth(11.5, 5.5, z)*smooth(-5.4, -2.5, z); return a*(0.075 + 0.085*Math.sin(z*2.3 + 0.7*Math.sin(x*0.9 + 1)) + 0.05*Math.sin(z*4.9 + x*0.8 + 1.7)); };
const heave = (x, z) => { const a = smooth(10.8, 6.5, z)*smooth(-5.4, -3.5, z); return a*0.030*(Math.sin(z*1.9 + x*0.8) + 0.6*noise(x*1.4, z*1.4, 2)); };
const warpY = (x, y, z) => y - (y/H)*Math.max(-0.02, sag(x, z)) + (1 - y/H)*Math.max(0, heave(x, z));

export function createStretch(ctx, kit) {
  const { THREE, materials } = ctx, { Parts, rbox, tube, V, boxOf, phys } = kit;
  const group = new THREE.Group(); group.name = 'stretch';
  const colliders = [], lights = [];

  /* 재질: 안개 색이 남쪽은 푸른 잿빛, 북쪽 끝은 붉은색으로 바뀐다 */
  const fog = { uHazeNear: { value: new THREE.Vector4(0.0150, 0.0190, 0.0215, 0.045) }, uHazeFar: { value: new THREE.Vector4(0.034, 0.0046, 0.0042, 0.090) }, uHazeZ: { value: new THREE.Vector2(-1.0, 6.5) } };
  const decayed = (name, level, o = {}, params = {}) => { const m = materials.variant(name, { vertexColors: true, ...params }); m.name = `s2_${name}`; return kit.ruin(m, { level: { value: level }, fog, ...o }); };
  const M = {
    wall: decayed('wallpaper', 0.92, { cold: 0.65, fade: [0.170, 0.166, 0.156, 0.50], plaster: [0.150, 0.144, 0.126] }), ceil: decayed('ceiling', 0.92, { flat: true, cold: 0.9, fade: [0.92, 0.93, 0.90, 0.58], plaster: [0.40, 0.39, 0.355] }),
    floor: decayed('woodFloor', 0.30, { flat: true, plaster: [0.10, 0.075, 0.055] }, { color: 0xb9a99c }), trim: decayed('woodDark', 0.1, { cold: 0.2 }),
    frame: decayed('frameGrey', 0.25, { cold: 1.0, fade: [0.23, 0.25, 0.27, 0.45], plaster: [0.10, 0.10, 0.10] }, { color: 0xffffff }), flap: decayed('wallpaper', 0.75, { cold: 0.9, fade: [0.20, 0.205, 0.20, 0.4] }, { side: THREE.DoubleSide, color: 0xb0aca0 }),
  };

  const p = new Parts();
  const lines = (a, b, cuts, step) => { const s = new Set([a, b, ...cuts.filter((v) => v > a && v < b)]); for (const d of [0.06, 0.16, 0.34]) { s.add(a + d); s.add(b - d); } const n = Math.ceil((b - a)/step); for (let k = 1; k < n; k++) s.add(a + (b - a)*k/n); return [...s].sort((q, w) => q - w).filter((v, k, l) => k === 0 || v - l[k - 1] > 1e-3); };
  // 구멍 뚫린 면. map(u, v) -> [x, y, z]
  function surface(mat, us, vs, cut, map, uv, ao, n) {
    const P = [], U = [], C = [], I = [], W = us.length;
    vs.forEach((v) => us.forEach((u) => { P.push(...map(u, v)); U.push(...uv(u, v)); const c = ao(u, v); C.push(c, c, c); }));
    const e1 = V(), e2 = V(), q = (i) => V(P[i*3], P[i*3 + 1], P[i*3 + 2]), N = V(...n);
    for (let j = 0; j < vs.length - 1; j++) for (let i = 0; i < W - 1; i++) {
      if (cut((us[i] + us[i + 1])/2, (vs[j] + vs[j + 1])/2)) continue;
      const a = j*W + i, b = a + 1, c = a + W, d = c + 1, A = q(a); e1.copy(q(b)).sub(A); e2.copy(q(c)).sub(A);
      if (e1.cross(e2).dot(N) > 0) I.push(a, b, c, b, d, c); else I.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    let k = 0; p.add(mat, g, { c: () => C[(k++)*3] });
  }
  const edge = (u, a, b, y) => (1 - 0.40*Math.exp(-(u - a)/0.18))*(1 - 0.40*Math.exp(-(b - u)/0.18))*(1 - 0.42*Math.exp(-y/0.16))*(1 - 0.46*Math.exp(-(H - y)/0.17));
  function wall(axis, at, n, a, b, holes = []) {
    const cut = (u, y) => holes.some((h) => u > h[0] && u < h[1] && y > h[2] && y < h[3]);
    surface(M.wall, lines(a, b, holes.flatMap((h) => [h[0], h[1]]), 0.3), lines(0, H, holes.flatMap((h) => [h[2], h[3]]), 0.3), cut,
      (u, y) => (axis === 'x' ? [at, warpY(at, y, u), u] : [u, warpY(u, y, at), at]), (u, y) => [u*n + at*1.7, y], (u, y) => edge(u, a, b, y), axis === 'x' ? [n, 0, 0] : [0, 0, n]);
    // 몰딩은 구멍을 피해 벽을 따라간다
    const strip = (prof, skip) => {
      let s = a; for (const h of [...holes.filter(skip).sort((q, w) => q[0] - w[0]), [b, b]]) {
        if (h[0] - s > 0.02) { const us = lines(s, h[0], [], 0.3); for (let k = 0; k < prof.length - 1; k++) { const [o0, y0] = prof[k], [o1, y1] = prof[k + 1]; surface(M.trim, us, [0, 1], () => false, (u, t) => { const o = o0 + (o1 - o0)*t, y = y0 + (y1 - y0)*t; return axis === 'x' ? [at + n*o, warpY(at, y, u), u] : [u, warpY(u, y, at), at + n*o]; }, (u, t) => [u, (k + t)*0.02], () => 0.85, axis === 'x' ? [n*Math.abs(y1 - y0) + 1e-4*n, (o0 - o1)*Math.sign(y1 - y0 || 1), 0] : [0, (o0 - o1)*Math.sign(y1 - y0 || 1), n*Math.abs(y1 - y0) + 1e-4*n]); } }
        s = h[1];
      }
    };
    strip([[0, 0.085], [0.012, 0.083], [0.016, 0.074], [0.016, 0]], (h) => h[2] < 0.1);
    strip([[0.058, H], [0.054, H - 0.020], [0.030, H - 0.046], [0.014, H - 0.072], [0, H - 0.082]], (h) => h[3] > H - 0.05);
  }
  const full = (a, b) => [a, b, -1, H + 1];
  wall('x', X0, 1, Z0, Z1, [[...ARCH, -1, 2.05], [...NICHE, -1, 2.05], full(...ALCOVE.z)]);
  wall('x', X1, -1, Z0, Z1, WINDOWS.map((w) => [...w, ...WY]));
  wall('z', Z1, -1, X0, X1); wall('z', Z0, 1, X0, X1, [full(...GAP)]);
  wall('x', ALCOVE.x, 1, ...ALCOVE.z); wall('z', ALCOVE.z[0], 1, ALCOVE.x, X0); wall('z', ALCOVE.z[1], -1, ALCOVE.x, X0);
  for (const [a, b, c, d] of [[X0, X1, Z0, Z1], [ALCOVE.x, X0, ...ALCOVE.z]]) {
    const ao = (x, z) => { let v = 1; const main = a === X0; if (main) { v *= 1 - 0.42*Math.exp(-(x - X0)/0.2)*(z > ALCOVE.z[0] && z < ALCOVE.z[1] ? 0 : 1); v *= 1 - 0.42*Math.exp(-(X1 - x)/0.2)*(1 - 0.7*(WINDOWS.some((w) => z > w[0] && z < w[1]) ? 1 : 0)); } else v = 0.75 + 0.25*smooth(ALCOVE.x, ALCOVE.x + 0.4, x); return v; };
    for (const up of [1, 0]) surface(up ? M.floor : M.ceil, lines(a, b, [], up ? 0.27 : 0.22), lines(c, d, [], 0.2), () => false, (x, z) => [x, warpY(x, up ? 0 : H, z), z], (x, z) => (up ? [x, z] : [x + 0.4, z*0.9]), ao, [0, up ? 1 : -1, 0]);
  }

  /* 안쪽으로 갈수록 문틀이 겹쳐 보이는 좁은 구간 */
  const beams = [];
  for (const [z, a, b, top] of [[0.62, 0.42, 3.72, 2.10], [-2.95, 1.15, 4.0, 2.04]]) {
    const T = 0.14; wall('z', z, 1, X0, X1, [[a, b, -1, top]]); wall('z', z - T, -1, X0, X1, [[a, b, -1, top]]);
    for (const [x, y, w, h] of [[a - 0.035, top/2, 0.09, top], [b + 0.035, top/2, 0.09, top], [(a + b)/2, top + 0.035, b - a + 0.16, 0.09]]) p.add(M.trim, rbox(w, h, T + 0.05, 0.006), { p: [x, y, z - T/2], c: 0.9 });
    beams.push(boxOf(X0, 0, z - T, a, H, z), boxOf(b, 0, z - T, X1, H, z));
  }

  /* 창 */
  const night = kit.track(new THREE.ShaderMaterial({
    fog: false, uniforms: { uNoise: { value: materials.noise }, uTime: { value: 0 } },
    vertexShader: 'varying vec3 vP; void main(){ vP = (modelMatrix*vec4(position, 1.0)).xyz; gl_Position = projectionMatrix*viewMatrix*vec4(vP, 1.0); }',
    fragmentShader: /* glsl */`varying vec3 vP; uniform sampler2D uNoise; uniform float uTime;
      void main(){
        vec3 d = normalize(vP - cameraPosition); float el = d.y/max(length(d.xz), 1e-3), az = atan(d.z, abs(d.x));
        float n = texture2D(uNoise, vec2(az*0.45 + uTime*0.004, el*0.7)).r, m = texture2D(uNoise, vec2(az*1.4 - uTime*0.007, el*1.9)).g;
        vec3 c = mix(vec3(0.013, 0.024, 0.034), vec3(0.060, 0.086, 0.102), smoothstep(0.30, -0.20, el + (n - 0.5)*0.40));
        c *= 0.45 + 1.05*m; gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  const drip = kit.canvas(512, 256, (g, w, h) => { // 창 위에 매달린 물때와 넝마
    const r = random(9); g.clearRect(0, 0, w, h);
    for (let k = 0; k < 150; k++) { const x = r()*w, l = h*(0.06 + r()**3*0.80), t = 1 + r()*7, a = 0.10 + r()*0.38, gr = g.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, `rgba(150,168,176,${a})`); gr.addColorStop(1, 'rgba(120,140,150,0)'); g.fillStyle = gr; g.beginPath(); g.moveTo(x - t, 0); g.quadraticCurveTo(x - t*0.4 + r()*4, l*0.6, x + r()*3, l); g.quadraticCurveTo(x + t*0.5, l*0.5, x + t, 0); g.fill(); }
  });
  const dripMat = kit.track(new THREE.MeshBasicMaterial({ map: drip, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, color: 0xb4c8d2 }));
  const glass = materials.variant('glass', { opacity: 0.35 }), rail = phys({ color: 0x39434a, roughness: 0.7, emissive: 0x0a0e11 }), slab = phys({ color: 0x343d44, roughness: 0.35, emissive: 0x090c0e, envMapIntensity: 1.5 }); rail.name = 'rail'; slab.name = 'slab';
  const W = new Parts();
  for (const [a, b] of WINDOWS) {
    const [y0, y1] = WY, x = X1, mid = (a + b)/2, F = (x0, y, z0, x1, yb, z1, c = 1) => W.add(M.frame, rbox(Math.abs(x1 - x0), Math.abs(yb - y), Math.abs(z1 - z0), 0.004, { seg: 1 }), { p: [(x0 + x1)/2, (y + yb)/2, (z0 + z1)/2], c });
    for (const z of [a - 0.045, b + 0.045]) F(x - 0.028, 0, z - 0.05, x + 0.16, y1 + 0.09, z + 0.05, 0.95); F(x - 0.028, y1 - 0.01, a - 0.09, x + 0.16, y1 + 0.09, b + 0.09, 0.9); F(x - 0.05, 0, a, x + 0.16, y0 + 0.035, b, 1.05);
    for (const [z0, z1, d] of [[a, mid + 0.035, 0.085], [mid - 0.035, b, 0.035]]) { // 미닫이 두 짝
      const S = 0.050, X = x + d; F(X, y0 + 0.03, z0, X + 0.035, y1, z0 + S); F(X, y0 + 0.03, z1 - S, X + 0.035, y1, z1, 1.05); F(X, y1 - S, z0, X + 0.035, y1, z1, 0.85); F(X, y0 + 0.03, z0, X + 0.035, y0 + 0.03 + S*1.5, z1);
      const g = new THREE.PlaneGeometry(z1 - z0 - S*2, y1 - y0 - S*2.5); g.rotateY(-Math.PI/2); materials.boxUV(g); const m = new THREE.Mesh(g, glass); m.position.set(X + 0.018, (y0 + y1)/2 + 0.02, (z0 + z1)/2); m.renderOrder = 5; group.add(m);
    }
    // 베란다: 젖은 바닥, 난간, 밝은 기둥
    W.add(slab, rbox(1.36, 0.06, b - a + 2.2, 0.004), { p: [x + 0.86, -0.02, mid], c: (q, w, z) => 0.55 + 0.75*fbm(q*2.2, 1, z*3.1, 4) + 0.2 });
    for (const y of [0.16, 1.02]) W.add(rail, rbox(0.045, y > 1 ? 0.05 : 0.03, b - a + 2.2, 0.004), { p: [x + 1.42, y, mid] }); for (let z = a - 1.05; z < b + 1.05; z += 0.135) W.add(rail, rbox(0.018, 0.86, 0.018, 0.003, { seg: 1 }), { p: [x + 1.42, 0.59, z], c: 0.9 });
    W.add(slab, rbox(0.12, 2.3, 0.14, 0.01), { p: [x + 1.36, 1.15, a - 1.6], c: 0.5 });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(b - a + 9, 4.4), night); back.rotation.y = -Math.PI/2; back.position.set(x + 1.62, 1.3, mid); group.add(back);
    for (const [dx, s] of [[0.20, 1], [0.75, 1.25]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry((b - a)*1.25, 1.0*s), dripMat); m.rotation.y = -Math.PI/2; m.scale.x = s > 1 ? -1 : 1; m.position.set(x + dx, y1 - 0.5*s, mid); m.renderOrder = 3; group.add(m); }
  }
  /* 어두운 문 자리와 주방 입구 틀 */
  const black = kit.track(new THREE.MeshBasicMaterial({ color: 0x010101, fog: false })), hole = new THREE.Mesh(new THREE.PlaneGeometry(NICHE[1] - NICHE[0], 2.05), black); hole.rotation.y = Math.PI/2; hole.position.set(-0.10, 1.025, (NICHE[0] + NICHE[1])/2); group.add(hole);
  for (const [a, b] of [NICHE, ARCH]) { for (const z of [a - 0.045, b + 0.045]) W.add(M.trim, rbox(0.14, 2.14, 0.09, 0.006), { p: [-0.045, 1.07, z], c: 0.9 }); W.add(M.trim, rbox(0.14, 0.09, b - a + 0.18, 0.006), { p: [-0.045, 2.095, (a + b)/2], c: 0.9 }); }

  /* 들뜬 마루, 부스러기, 젖은 자리 */
  const r = random(505);
  for (let k = 0, made = 0; k < 900 && made < (kit.low ? 50 : 110); k++) {
    const col = Math.floor(r.range(1, 30)), z = Z0 + 1 + r()*(Z1 - Z0 - 2.2), L = r.range(0.35, 1.15), dense = smooth(1.5, 5, z)*smooth(10.5, 8, z), x = col*kit.PLANK;
    if (r() > 0.34 + 0.66*dense || (x < 2.2 && z > 10.4 && z < 13.2)) continue; made++;
    kit.plank(p, M.floor, col, z, L, { lift: r.range(0.015, 0.055)*(1 + 0.9*dense), end: r() < 0.6 ? 1 : -1, yaw: (r() - 0.5)*0.10*(1 + dense), y: Math.max(0, heave(x, z)), c: r.range(0.75, 1.15) });
  }
  // 목표 이미지에서 눈에 띄는 널 몇 장
  for (const [col, z, L, lift, end, yaw] of [[15, 13.35, 1.10, 0.050, 1, 0.01], [19, 12.35, 0.80, 0.075, 1, 0], [22, 12.0, 1.0, 0.085, 1, 0.05], [24, 11.2, 0.9, 0.095, 1, 0.07], [17, 10.6, 0.7, 0.11, -1, 0.02], [14, 11.9, 0.9, 0.06, -1, 0], [21, 13.9, 0.9, 0.07, 1, 0.03], [26, 13.2, 1.0, 0.09, 1, 0.06]]) kit.plank(p, M.floor, col, z, L, { lift, end, yaw });
  for (let k = 0; k < (kit.low ? 260 : 900); k++) {
    const side = r(), x = side < 0.35 ? r()**2*1.2 : side < 0.7 ? X1 - r()**2*1.4 : r()*X1, z = r.range(Z0 + 0.2, Z1 - 0.2), s = 0.003 + r()**5*0.045;
    p.add(r() < 0.7 ? 'plaster' : 'paper#a59d8a', new THREE.IcosahedronGeometry(s, 0), { p: [x, 0.002 + Math.max(0, heave(x, z)), z], r: [r()*6, r()*6, 0], s: [1.2, 0.22, 1], c: 0.45 + r()*0.65 });
  }
  const scrap = 'paper~'; for (let k = 0; k < 26; k++) { const x = r()*3.8 + 0.1, z = r.range(-4.5, 16); if (x < 2.1 && z > 10.5 && z < 13.1) continue; p.add(scrap, kit.sheet(0.12 + r()*0.16, 0.12 + r()*0.2, { curl: 0.05, seed: k }), { p: [x, 0.002 + Math.max(0, heave(x, z)), z], r: [0, r()*6, 0], c: 0.4 + r()*0.35 }); }
  const wet = kit.canvas(512, 512, (g, w) => {
    const t = g.createImageData(w, w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const u = x/w, v = y/w, e = Math.min(u, 1 - u, v, 1 - v), n = fbm(u*5, v*5, 3, 5) + 0.5 - 0.30*smooth(0.22, 0, e) + 0.12*u, a = smooth(0.52, 0.60, n), i = (y*w + x)*4; t.data[i] = t.data[i + 1] = t.data[i + 2] = 255*a; t.data[i + 3] = 255; } g.putImageData(t, 0, 0);
  });
  wet.colorSpace = THREE.NoColorSpace;
  const wetMat = kit.track(new THREE.MeshStandardMaterial({ color: 0x0b0806, roughness: 0.045, transparent: true, opacity: 0.74, alphaMap: wet, depthWrite: false, envMapIntensity: 3.2, polygonOffset: true, polygonOffsetFactor: -3 }));
  for (const [x, z, w, d, a] of [[3.05, 14.0, 2.1, 2.6, 0], [1.75, 14.0, 1.0, 1.3, 1], [3.3, 7.6, 1.6, 2.4, 2], [2.2, 4.0, 2.4, 3.0, 3]]) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI/2); const m = new THREE.Mesh(g, wetMat); m.position.set(x, 0.0035 + (z < 9 ? 0.012 : 0), z); if (a % 2) m.rotation.y = Math.PI; m.receiveShadow = true; m.renderOrder = 1; group.add(m); }

  // 창 아래 젖은 마루에 비친 창빛: 널을 따라 길게 번진 흐린 자국
  const streak = kit.canvas(256, 256, (g, w) => { const t = g.createImageData(w, w); for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const u = x/w, v = y/w, e = smooth(0, 0.35, Math.min(u, 1 - u))*smooth(0, 0.35, Math.min(v, 1 - v)), n = fbm(u*22, v*4.5, 9, 4) + 0.35*fbm(u*4, v*4, 5, 3), a = smooth(-0.12, 0.62, n)*e, i = (y*w + x)*4; t.data[i] = t.data[i + 1] = t.data[i + 2] = 255*a; t.data[i + 3] = 255; } g.putImageData(t, 0, 0); });
  streak.colorSpace = THREE.NoColorSpace;
  const sheen = kit.track(new THREE.MeshBasicMaterial({ color: 0x55707f, alphaMap: streak, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4 })); sheen.name = 'sheen';
  for (const [x, z, w, d, f] of [[3.05, 13.6, 2.2, 3.4, 0], [3.0, 11.2, 2.2, 3.4, 1], [2.9, 8.6, 2.2, 3.0, 0], [2.5, 5.0, 2.6, 3.2, 1]]) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI/2); const m = new THREE.Mesh(g, sheen); m.position.set(x, 0.006 + (z < 9.5 ? 0.014 : 0), z); if (f) m.rotation.y = Math.PI; m.renderOrder = 2; group.add(m); }

  /* 뜯겨 늘어진 벽지 */
  const flap = (axis, at, n, u, y, w, h, curl, seed) => p.add(M.flap, kit.flap(w, h, { curl, seed }), { p: axis === 'x' ? [at + n*0.002, warpY(at, y, u), u] : [u, warpY(u, y, at), at + n*0.002], r: [0, axis === 'x' ? n*Math.PI/2 : n > 0 ? 0 : Math.PI, 0], c: 0.9 });
  [[0, 1, 11.05, 2.32, 0.34, 0.62, 1.5], [0, 1, 10.45, 2.32, 0.26, 0.95, 1.1], [0, 1, 9.62, 2.32, 0.22, 0.45, 1.8], [0, 1, 12.9, 1.05, 0.20, 0.50, 1.6], [0, 1, 5.7, 2.30, 0.24, 0.50, 1.7], [0, 1, 3.4, 2.28, 0.26, 0.80, 1.4], [0, 1, 14.6, 2.32, 0.30, 0.7, 1.5],
    [X1, -1, 9.95, 2.32, 0.30, 0.42, 1.9], [X1, -1, 9.0, 2.30, 0.24, 0.55, 1.6], [X1, -1, 12.9, 2.32, 0.30, 0.55, 1.6], [X1, -1, 13.3, 2.32, 0.20, 0.85, 1.2], [X1, -1, 7.6, 2.28, 0.24, 0.40, 1.9], [X1, -1, 13.7, 0.75, 0.24, 0.55, 1.5], [X1, -1, 3.3, 2.26, 0.28, 0.70, 1.4], [X1, -1, 1.4, 2.26, 0.24, 0.6, 1.6], [X1, -1, 15.4, 2.32, 0.34, 0.9, 1.3]]
    .forEach(([at, n, u, y, w, h, c], k) => flap('x', at, n, u, y, w, h, c, k + 40));
  flap('z', ALCOVE.z[0], 1, -0.62, 2.30, 0.42, 1.0, 0.8, 71); flap('z', ALCOVE.z[0], 1, -1.25, 1.0, 0.24, 0.55, 1.4, 72); flap('z', Z1, -1, 1.2, 2.32, 0.3, 0.8, 1.4, 73); flap('z', Z1, -1, 3.1, 2.32, 0.28, 0.6, 1.6, 74); flap('z', Z0, 1, 1.4, 2.30, 0.30, 0.7, 1.5, 75);
  p.add('plastic', rbox(0.078, 0.122, 0.009, 0.003), { p: [-0.20, 1.15, ALCOVE.z[0] + 0.005], c: 0.8 }); // 알코브 벽의 스위치
  // 멀리 버려진 서랍장
  p.add('woodDark', rbox(0.42, 0.80, 0.62, 0.008), { p: [X1 - 0.22, 0.42, 2.9], r: [0, 0.04, 0.02], c: 0.9 }); for (const y of [0.24, 0.62]) { p.add('woodDark', rbox(0.02, 0.33, 0.54, 0.006), { p: [X1 - 0.44, y, 2.9], r: [0, 0.04, 0.02], c: 1.15 }); p.add('brass', new THREE.SphereGeometry(0.012, 8, 6), { p: [X1 - 0.458, y, 2.9], c: 0.7 }); }
  p.build(group); W.build(group);
  for (const o of group.children) if (o.isMesh && [M.floor, M.ceil].includes(o.material)) o.castShadow = false;
  for (const o of group.children) if (o.isMesh && [rail, slab].includes(o.material)) o.castShadow = false;

  /* 벽을 채운 시계. 앞쪽은 목표 이미지의 자리를 그대로 따른다 */
  const list = [], put = (axis, at, n, c) => { const y = Math.min(c.y, 2.18) - Math.max(0, sag(axis === 'x' ? at : c.u, axis === 'x' ? c.u : at))*c.y/H; list.push({ p: axis === 'x' ? [at + n*0.004, y, c.u] : [c.u, y, at + n*0.004], n: axis === 'x' ? [n, 0] : [0, n], r: c.r, tilt: c.tilt || 0 }); };
  for (const [z, y, q] of [[12.81, 1.950, 0.141], [12.29, 1.947, 0.130], [13.21, 1.631, 0.140], [12.57, 1.570, 0.133], [12.94, 1.297, 0.140], [11.84, 1.609, 0.124], [12.24, 1.311, 0.128], [11.36, 1.727, 0.122], [10.76, 1.953, 0.129], [10.18, 1.860, 0.123], [9.76, 1.682, 0.124], [10.95, 1.496, 0.125], [10.49, 1.497, 0.118], [11.27, 1.228, 0.119], [10.12, 1.159, 0.119]]) put('x', X0, 1, { u: z, y, r: q*1.13 });
  for (const [z, y, q] of [[12.91, 1.998, 0.165], [13.35, 1.762, 0.158], [12.60, 1.566, 0.155], [13.00, 1.366, 0.166], [12.77, 1.048, 0.158], [13.29, 1.023, 0.172]]) put('x', X1, -1, { u: z, y, r: q*1.10 });
  const fill = (axis, at, n, u, y, count, seed, o = {}) => kit.scatter({ u, y, count: kit.low ? Math.ceil(count*0.6) : count, seed, r: [0.115, 0.165], ...o }).forEach((c) => put(axis, at, n, c));
  fill('x', X0, 1, [13.7, 16.9], [0.6, 2.2], 16, 5); fill('x', X0, 1, [3.6, 6.0], [0.7, 2.15], 17, 6); fill('x', X0, 1, [2.15, 3.6], [0.7, 2.1], 10, 7); fill('x', X0, 1, [-0.3, 1.05], [0.7, 2.1], 9, 8); fill('x', X0, 1, [-5.4, -1.5], [0.6, 2.2], 26, 9);
  fill('x', X1, -1, [6.3, 9.8], [0.75, 2.15], 23, 10); fill('x', X1, -1, [-0.35, 3.5], [0.95, 2.12], 26, 11); fill('x', X1, -1, [-5.4, -2.65], [0.6, 2.2], 16, 12); fill('x', X1, -1, [13.7, 16.9], [0.5, 2.2], 15, 13);
  fill('z', Z1, -1, [0.1, 4.05], [0.5, 2.2], 24, 14);
  kit.clocks(list, group, { tone: [0.46, 0.80], cold: true });

  /* 안개 */
  const cards = [], c = random(77);
  for (let k = 0; k < (kit.low ? 12 : 30); k++) { const z = c.range(-4.5, 9.4), red = smooth(3.5, -2.5, z); cards.push({ p: [c.range(0.5, 3.7), 0.0, z], w: c.range(2.2, 3.8), h: c.range(0.45, 0.95) + 0.35*red, a: c.range(0.6, 1.1), v: c.range(0.02, 0.05), color: new THREE.Color().setRGB(1, 1 - 0.80*red, 1 - 0.82*red).multiplyScalar(1 - 0.45*red) }); }
  for (const [x, z, w, h, a] of [[3.6, 10.0, 1.3, 0.6, 1.3], [3.5, 9.4, 1.5, 0.95, 1.6], [3.7, 8.7, 1.6, 1.1, 1.5], [3.1, 8.9, 1.8, 0.7, 1.3], [2.4, 7.9, 2.4, 0.6, 1.2], [-0.4, 8.4, 1.8, 0.7, 1.0], [0.8, 7.2, 2.2, 0.6, 1.1]]) cards.push({ p: [x, 0, z], w, h, a, v: 0.04 });
  const mist = kit.mist(cards, { color: 0x5f727d, opacity: 0.30 }); group.add(mist);
  // 복도 입구를 메우는 붉은 기운
  const redGlow = kit.glow(0xff2414, 3.6, 0.10); redGlow.position.set(2.75, 1.25, -5.0); group.add(redGlow);

  /* 조명 */
  const add = (color, power, dist, decay, at, name, shadow = false) => { const l = new THREE.PointLight(color, power, dist, decay); l.position.set(...at); l.castShadow = shadow; l.name = name; group.add(l); lights.push(l); return l; };
  add(0xbed4e0, 39.0, 16, 1.5, [6.9, 1.98, 10.3], 'moon', true).shadow.radius = 5;
  add(0xa2c4d6, 5.5, 8, 1.6, [3.0, 1.5, 5.6], 'window2');
  add(0xbfd2dc, 3.6, 10, 1.2, [3.0, 1.55, 14.4], 'fill');
  const red = add(0xff2414, 3.4, 9.5, 1.5, [2.4, 1.6, -1.2], 'red');

  /* 충돌: 새 벽, 알코브, 남쪽 끝. 서쪽 벽의 z<0 부분과 북쪽 벽은 골격의 것을 쓴다 */
  const T = 0.2;
  colliders.push(...beams, boxOf(X0 - T, 0, 0, X0, H, ALCOVE.z[0]), boxOf(X0 - T, 0, ALCOVE.z[1], X0, H, Z1), boxOf(ALCOVE.x - T, 0, ALCOVE.z[0] - T, ALCOVE.x, H, ALCOVE.z[1] + T), boxOf(ALCOVE.x, 0, ALCOVE.z[0] - T, X0, H, ALCOVE.z[0]), boxOf(ALCOVE.x, 0, ALCOVE.z[1], X0, H, ALCOVE.z[1] + T),
    boxOf(X1, 0, Z0, X1 + T, H, Z1), boxOf(X0 - T, 0, Z1, X1 + T, H, Z1 + T), boxOf(X1 - 0.46, 0, 2.57, X1, 0.85, 3.23));

  let time = 0;
  return {
    group, colliders, lights,
    update(dt) { time += dt; night.uniforms.uTime.value = time; mist.userData.tick(dt); red.intensity = 3.4*(1 + 0.10*Math.sin(time*0.9) + 0.05*Math.sin(time*2.7)); },
    dispose() { group.traverse((o) => { if (!o.userData.shared) o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); group.removeFromParent(); },
  };
}
