// 5회차의 길어진 거실. docs/target/02.png.
// 북쪽에는 다른 방이 붙어 있어 남쪽(z 0 -> 17)으로 늘린다. 폭은 6m 에서 4.15m 로 좁아진다.
// 북쪽 끝(z -5.5)의 복도 입구와 서쪽의 주방 입구는 원래 자리 그대로다.
// 폭의 중심을 복도 중심(x 3.3)에 맞춰, 거실 끝에서 복도까지 한 줄로 이어져 보인다. 주방 쪽은 짧은 통로로 잇는다.
import { random, noise, fbm, smooth } from './_s2-kit.js';
import { paintDecay } from './_s2-decay.js';

// 이 파일의 x 는 모두 새 거실의 서쪽 벽이 0 인 좌표다. 월드 x = x + SHIFT. 마루 널(13.3cm)의 배수라 복도 마루와 줄이 맞는다
const SHIFT = 1.2;

export const STRETCH = Object.freeze({
  x: [SHIFT, SHIFT + 4.15], z: [-5.5, 17],
  sofa: { x: SHIFT + 0.02, z: 11.83 }, table: { x: SHIFT + 1.57, z: 12.33 },
  spawn: { x: SHIFT + 2.07, z: 15.9, yaw: 0 },
});
const H = 2.4, X0 = 0, X1 = 4.15, [Z0, Z1] = STRETCH.z;
const ALCOVE = { z: [6.1, 9.4], x: -1.7 }, GAP = [2.6 - SHIFT, 4.0 - SHIFT], ARCH = [-1.35, -0.45], NICHE = [1.25, 2.45];
const WINDOWS = [[9.95, 12.25], [3.75, 6.05], [-2.5, -0.5]], WY = [0.05, 2.12];

// 천장과 바닥의 일렁임. 골격과 만나는 북쪽 끝에서는 0 이 된다
const sag = (x, z) => { const a = smooth(11.5, 5.5, z)*smooth(-5.4, -2.5, z)*smooth(X0, X0 + 0.9, x)*smooth(X1, X1 - 0.9, x); return a*(0.080 + 0.100*Math.sin(z*2.3 + 0.7*Math.sin(x*0.9 + 1)) + 0.05*Math.sin(z*4.9 + x*0.8 + 1.7)); };
const heave = (x, z) => { const a = smooth(10.8, 6.5, z)*smooth(-5.4, -3.5, z); return a*0.030*(Math.sin(z*1.9 + x*0.8) + 0.6*noise(x*1.4, z*1.4, 2)); };
const warpY = (x, y, z) => y - (y/H)*Math.max(-0.02, sag(x, z)) + (1 - y/H)*Math.max(0, heave(x, z));

const RED = 8.5; // 안쪽에서 번져 나오는 붉은 빛의 세기

export function createStretch(ctx, kit) {
  const { THREE, materials } = ctx, { Parts, rbox, tube, V, boxOf, phys } = kit;
  const group = new THREE.Group(); group.name = 'stretch'; group.position.x = SHIFT;
  const colliders = [], lights = [];

  /* 재질: 안개 색이 남쪽은 푸른 잿빛, 북쪽 끝은 붉은색으로 바뀐다 */
  const fog = { uHazeNear: { value: new THREE.Vector4(0.0150, 0.0190, 0.0215, 0.045) }, uHazeFar: { value: new THREE.Vector4(0.036, 0.0072, 0.0074, 0.050) }, uHazeZ: { value: new THREE.Vector2(-5.0, -1.6) } };
  const decayed = (name, level, o = {}, params = {}) => { const m = materials.variant(name, { vertexColors: true, ...params }); m.name = `s2_${name}`; return kit.ruin(m, { level: { value: level }, fog, ...o }); };
  /* 벽지와 천장은 직접 그린다. 뜯긴 자리는 목표 이미지에서 눈에 띄는 곳에 맞췄다(가로 4.8m 마다 되풀이) */
  const paper = paintDecay(kit, { size: [2048, 1024], span: [4.8, 2.4], seed: 502, pattern: 0.55, mottle: 0.10, curl: 0.62, rough: 1.25, crease: 0.7, stains: 64, layers: 40, slit: 0.7, drips: 46, seams: 0.53, wrinkles: 700, cracks: 26, chips: 110, moldTop: 44, moldLow: 52,
    tone: { base: [127, 121, 115], light: [158, 152, 146], dark: [86, 76, 58], plaster: [88, 81, 70], mold: [16, 17, 14], drip: [42, 40, 31] },
    tears: [[2.46, 2.16, 0.26, 0.66], [2.08, 2.18, 0.20, 0.40], [0.30, 2.15, 0.32, 0.62], [3.02, 0.98, 0.28, 0.42], [4.15, 2.22, 0.24, 0.50], [3.85, 0.42, 0.22, 0.44], [3.42, 0.24, 0.22, 0.28], [1.30, 0.62, 0.24, 0.50]],
    molds: [[3.42, 2.12, 0.30, 0.50, 0.85], [2.75, 2.02, 0.20, 0.50, 0.8], [4.32, 0.85, 0.14, 0.60, 0.9], [3.95, 0.30, 0.5, 0.3, 0.8], [0.9, 2.2, 0.5, 0.3, 0.7]] });
  const rc = random(1010), flakes = [], spores = []; // 천장: 겹겹이 떨어진 칠과 번진 곰팡이
  for (let k = 0; k < 34; k++) flakes.push([rc()*4.2, rc()*8.4, 0.10 + rc()**2*0.75, 0.08 + rc()**2*0.34]); for (let k = 0; k < 20; k++) spores.push([rc()*4.2, rc()*8.4, 0.5 + rc()*1.1, 0.2 + rc()*0.5, 0.14 + rc()*0.26]);
  const plaster = paintDecay(kit, { size: [1024, 2048], span: [4.2, 8.4], seed: 77, grain: 0.9, curl: 0.35, rough: 1.7, mottle: 0.20, depth: 0.7, layers: 90, stains: 260, wrinkles: 160, cracks: 60, chips: 90,
    tone: { base: [154, 153, 153], light: [184, 184, 186], dark: [88, 82, 70], plaster: [124, 119, 108], mold: [30, 30, 25], drip: [60, 58, 46] },
    tears: [[1.9, 4.25, 0.85, 0.36], [0.9, 5.3, 0.50, 0.30], [3.3, 3.7, 0.36, 0.55], [2.4, 1.2, 1.0, 0.36], [1.0, 7.4, 0.7, 0.45], [3.1, 6.2, 0.5, 0.3], ...flakes],
    molds: [[2.4, 3.5, 1.1, 0.55, 0.62], [3.0, 2.6, 0.6, 0.45, 0.42], [1.1, 2.1, 0.9, 0.4, 0.40], [0.7, 6.3, 0.7, 0.4, 0.45], [2.2, 0.4, 1.0, 0.3, 0.4], ...spores] });
  const painted = (t, name, level, bump, o = {}, params = {}) => { const m = kit.track(new THREE.MeshStandardMaterial({ map: t.map, bumpMap: t.bump, bumpScale: bump, vertexColors: true, roughness: 0.93, ...params })); m.name = name; return kit.ruin(m, { level: { value: level }, fog, plaster: [0.10, 0.098, 0.086], ...o }); };
  const tint = (r, g, b) => new THREE.Color(r, g, b);
  const M = {
    wall: painted(paper, 's2_wall', 0.10, 1.6, {}, { color: tint(1.40, 1.38, 1.42) }), ceil: painted(plaster, 's2_ceiling', 0.10, 0.9, { flat: true }, { roughness: 0.78, color: tint(1.54, 1.56, 1.60) }),
    floor: decayed('woodFloor', 0.30, { flat: true, cold: 0.30, plaster: [0.10, 0.075, 0.055] }, { color: tint(0.80, 0.60, 0.47) }), trim: decayed('woodDark', 0.1, { cold: 0.2 }, { color: tint(1.5, 1.4, 1.3) }),
    frame: decayed('frameGrey', 0.20, { cold: 1.0, fade: [0.37, 0.43, 0.475, 0.55], plaster: [0.10, 0.10, 0.10] }, { color: 0xffffff }), flap: painted(paper, 's2_flap', 0, 1.6, {}, { side: THREE.DoubleSide, color: tint(1.36, 1.33, 1.36) }),
  };
  /* 젖은 마루: 시선을 반사시켜 창에 닿으면 밤하늘 빛을 더한다. 웅덩이는 거울처럼, 젖은 널은 흐리게 비친다 */
  {
    const base = M.floor.onBeforeCompile, key = M.floor.customProgramCacheKey();
    M.floor.onBeforeCompile = (sh) => {
      base(sh); sh.uniforms.uWin = { value: WINDOWS.map((w) => new THREE.Vector4(w[0], w[1], WY[0], WY[1])) }; sh.uniforms.uWall = { value: new THREE.Vector2(X0 + SHIFT, X1 + SHIFT + 0.10) };
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uWin[3]; uniform vec2 uWall;')
        .replace('#include <opaque_fragment>', /* glsl */`{
          vec3 P = vRuinPos, wN = inverseTransformDirection(normal, viewMatrix), E = normalize(P - cameraPosition);
          vec4 a = texture2D(uNoise, P.xz*vec2(0.27, 0.21) + 0.13), b = texture2D(uNoise, P.xz*vec2(1.10, 0.62) + 0.4), c = texture2D(uNoise, P.xz*vec2(4.1, 2.3));
          float id = floor(P.x/${(2.4/18).toFixed(6)}), seam = abs(fract(P.x/${(2.4/18).toFixed(6)}) - 0.5);
          vec2 h = fract(sin(vec2(id*12.99, id*78.23 + 3.0))*43758.5) - 0.5;
          float edge = smoothstep(uWall.x + 0.6, uWall.y - 0.3, P.x), f = a.r*0.50 + b.g*0.34 + c.b*0.16 + 0.17*edge;
          float damp = smoothstep(0.46, 0.74, f), pool = smoothstep(0.69, 0.79, f)*(1.0 - smoothstep(0.47, 0.495, seam));
          vec3 N = normalize(mix(normalize(wN + vec3(h.x*0.055, 0.0, h.y*0.055)), vec3(0.0, 1.0, 0.0), pool)), R = reflect(E, N);
          float t = (uWall.y - P.x)/max(R.x, 1e-3), blur = mix(0.14 + 0.26*t, 0.09, pool), g = 0.0; vec3 Q = P + R*t;
          for (int i = 0; i < 3; i++) { vec4 w = uWin[i]; float mid = (w.x + w.y)*0.5, k = smoothstep(w.x - blur, w.x + blur, Q.z)*(1.0 - smoothstep(w.y - blur, w.y + blur, Q.z))*smoothstep(w.z - blur, w.z + blur, Q.y)*(1.0 - smoothstep(w.w - blur, w.w + blur, Q.y)); g += k*(1.0 - 0.75*(1.0 - smoothstep(0.03, 0.05 + blur, abs(Q.z - mid)))*(1.0 - min(blur*2.2, 1.0))); }
          float fres = 0.05 + 0.95*pow(1.0 - clamp(dot(-E, N), 0.0, 1.0), 4.0); g *= step(0.0, R.x);
          vec3 sky = mix(vec3(0.150, 0.200, 0.235), vec3(0.060, 0.085, 0.108), smoothstep(0.5, 2.0, Q.y));
          outgoingLight *= mix(1.0, 0.80, damp)*mix(1.0, 0.62, pool);
          { // 창으로 비껴 든 달빛 자리: 바닥에서 북동쪽 하늘로 되짚어 창에 닿는 곳
            vec3 L = vec3(1.0, 0.60, -0.62); float u = uWall.y - P.x, lit = 0.0; vec3 S = P + L*u; float soft = 0.05 + 0.09*u;
            for (int i = 0; i < 3; i++) { vec4 w = uWin[i]; float mid = (w.x + w.y)*0.5; lit += smoothstep(w.x - soft, w.x + soft, S.z)*(1.0 - smoothstep(w.y - soft, w.y + soft, S.z))*smoothstep(w.z - soft, w.z + soft, S.y)*(1.0 - smoothstep(w.w - soft*2.0, w.w + soft*2.0, S.y))*(1.0 - 0.7*(1.0 - smoothstep(0.02, 0.05 + soft, abs(S.z - mid)))); }
            outgoingLight += diffuseColor.rgb*vec3(0.14, 0.24, 0.33)*lit*(0.7 + 0.6*b.r); }
          outgoingLight += sky*g*fres*(mix(0.55, 2.1, damp)*(0.55 + 0.9*c.g)*(1.0 - pool) + 1.2*pool);
        }
        #include <opaque_fragment>`);
    };
    M.floor.customProgramCacheKey = () => `${key}-wet`;
  }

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
      (u, y) => (axis === 'x' ? [at, warpY(at, y, u), u] : [u, warpY(u, y, at), at]), (u, y) => [(u*n + at*1.7)/4.8, y/H], (u, y) => edge(u, a, b, y), axis === 'x' ? [n, 0, 0] : [0, 0, n]);
    // 몰딩은 구멍을 피해 벽을 따라간다
    const strip = (prof, skip) => {
      let s = a; for (const h of [...holes.filter(skip).sort((q, w) => q[0] - w[0]), [b, b]]) {
        if (h[0] - s > 0.02) { const us = lines(s, h[0], [], 0.3); for (let k = 0; k < prof.length - 1; k++) { const [o0, y0] = prof[k], [o1, y1] = prof[k + 1]; surface(M.trim, us, [0, 1], () => false, (u, t) => { const o = o0 + (o1 - o0)*t, y = y0 + (y1 - y0)*t; return axis === 'x' ? [at + n*o, warpY(at, y, u), u] : [u, warpY(u, y, at), at + n*o]; }, (u, t) => [u, (k + t)*0.02], () => 0.85, axis === 'x' ? [n*Math.abs(y1 - y0) + 1e-4*n, (o0 - o1)*Math.sign(y1 - y0 || 1), 0] : [0, (o0 - o1)*Math.sign(y1 - y0 || 1), n*Math.abs(y1 - y0) + 1e-4*n]); } }
        s = h[1];
      }
    };
    strip([[0, 0.085], [0.012, 0.083], [0.016, 0.074], [0.016, 0]], (h) => h[2] < 0.1);
    strip([[0.044, H], [0.041, H - 0.015], [0.024, H - 0.034], [0.012, H - 0.052], [0, H - 0.060]], (h) => h[3] > H - 0.05);
  }
  const full = (a, b) => [a, b, -1, H + 1];
  wall('x', X0, 1, Z0, Z1, [[...ARCH, -1, 2.05], [...NICHE, -1, 2.05], full(...ALCOVE.z)]);
  wall('x', X1, -1, Z0, Z1, WINDOWS.map((w) => [...w, ...WY]));
  wall('z', Z1, -1, X0, X1);
  // 북쪽 끝은 복도 폭까지 비스듬히 좁아져 복도가 더 길어 보인다
  const TAPER = [-3.09, 0.74, 3.41], taper = (side, z) => { const t = (TAPER[0] - z)/(TAPER[0] - Z0); return side ? TAPER[2] + (GAP[1] - TAPER[2])*t : TAPER[1] + (GAP[0] - TAPER[1])*t; };
  for (const side of [0, 1]) {
    const n = side ? -1 : 1, us = lines(Z0, TAPER[0], [], 0.3); surface(M.wall, us, lines(0, H, [], 0.3), () => false, (z, y) => [taper(side, z), warpY(X0, y, z), z], (z, y) => [z*n/4.8 + 0.37, y/H], (z, y) => edge(z, Z0, TAPER[0], y), [n, 0, 0]);
    for (const prof of [[[0, 0.085], [0.016, 0.076], [0.016, 0]], [[0.044, H], [0.024, H - 0.034], [0, H - 0.060]]]) for (let k = 0; k < 2; k++) surface(M.trim, us, [0, 1], () => false, (z, t) => [taper(side, z) + n*(prof[k][0] + (prof[k + 1][0] - prof[k][0])*t), prof[k][1] + (prof[k + 1][1] - prof[k][1])*t, z], (z, t) => [z, (k + t)*0.02], () => 0.85, [n, prof[k][1] > 1 ? -0.4 : 0.4, 0]);
  }
  wall('x', ALCOVE.x, 1, ...ALCOVE.z); wall('z', ALCOVE.z[0], 1, ALCOVE.x, X0); wall('z', ALCOVE.z[1], -1, ALCOVE.x, X0);
  wall('z', ARCH[0], 1, -SHIFT, X0); wall('z', ARCH[1], -1, -SHIFT, X0); // 주방 입구까지의 통로
  for (const [a, b, c, d] of [[X0, X1, Z0, Z1], [ALCOVE.x, X0, ...ALCOVE.z], [-SHIFT, X0, ...ARCH]]) {
    const ao = (x, z) => { let v = 1; const main = a === X0; if (main) { v *= 1 - 0.42*Math.exp(-(x - X0)/0.2)*(z > ALCOVE.z[0] && z < ALCOVE.z[1] ? 0 : 1); v *= 1 - 0.42*Math.exp(-(X1 - x)/0.2)*(1 - 0.7*(WINDOWS.some((w) => z > w[0] && z < w[1]) ? 1 : 0)); } else v = 0.75 + 0.25*smooth(ALCOVE.x, ALCOVE.x + 0.4, x); return v; };
    for (const up of [1, 0]) surface(up ? M.floor : M.ceil, lines(a, b, [], up ? 0.27 : 0.22), lines(c, d, [], 0.2), () => false, (x, z) => [x, warpY(x, up ? 0 : H, z), z], (x, z) => (up ? [x, z] : [x/4.2, z/8.4]), up ? ao : (x, z) => ao(x, z)*(1 - 0.72*smooth(0.05, 0.20, sag(x, z))**1.5), [0, up ? 1 : -1, 0]);
  }

  /* 안쪽으로 갈수록 문틀이 겹쳐 보이는 좁은 구간 */
  const beams = [];
  for (const [z, a, b, top] of [[0.62, 0.36, 3.79, 2.22], [-2.95, 0.74, 3.41, 2.20]]) {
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
        vec3 c = mix(vec3(0.026, 0.042, 0.055), vec3(0.165, 0.215, 0.243), 1.0 - smoothstep(-0.22, 0.30, el + (n - 0.5)*0.34));
        c *= 0.45 + 1.05*m; gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  const drip = kit.canvas(1024, 384, (g, w, h) => { // 창 위에서 늘어진 거미줄과 넝마. 오른쪽 위가 가장 무겁다
    const r = random(9); g.clearRect(0, 0, w, h); g.lineCap = 'round';
    for (let k = 0; k < 26; k++) {
      const x0 = w*(k < 12 ? 0.97 - r()**1.6*0.42 : r()), heavy = k < 12 ? 1 : 0.4, n = 6 + r()*14*heavy | 0, reach = h*(0.16 + r()*0.80*heavy);
      for (let i = 0; i < n; i++) { let x = x0 + (r() - 0.5)*46, y = 0; const l = reach*(0.3 + r()*0.8), N = 8, a = 0.22 + r()*0.45, t = 0.9 + r()**3*11; for (let m = 0; m < N; m++) { const nx = x + (r() - 0.5)*7, ny = y + l/N; g.strokeStyle = `rgba(${150 + r()*40},${168 + r()*36},${182 + r()*30},${a*(1 - m/N*0.75)})`; g.lineWidth = t*(1 - m/N*0.85) + 0.4; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny; } }
      if (heavy === 1) for (let i = 0; i < 5; i++) { const a = x0 + (r() - 0.5)*90, b2 = a + (r() - 0.5)*160; g.strokeStyle = 'rgba(170,186,196,.20)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(a, 0); g.quadraticCurveTo((a + b2)/2, reach*(0.5 + r()*0.7), b2, 0); g.stroke(); }
    }
  });
  const dripMat = kit.track(new THREE.MeshBasicMaterial({ map: drip, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, fog: false, color: 0xb4c8d2 }));
  const glass = materials.variant('glass', { opacity: 0.35 }), rail = phys({ color: 0x2f3940, roughness: 0.8, emissive: 0x0b1013 }), slabMap = kit.canvas(512, 1024, (g, w, h) => { // 젖은 콘크리트: 널빤지처럼 길게 고인 물과 부스러기
    const r = random(31); g.fillStyle = '#5b666d'; g.fillRect(0, 0, w, h); kit.blots(g, w, h, r, 80, 'rgba(20,26,30,.40)', 70); kit.blots(g, w, h, r, 60, 'rgba(178,196,206,.26)', 46);
    for (let k = 0; k < 240; k++) { const x = r()*w, y = r()*h, l = 12 + r()*90, t = 1 + r()*5; g.fillStyle = r() < 0.55 ? `rgba(16,20,24,${0.2 + r()*0.4})` : `rgba(196,212,220,${0.12 + r()*0.3})`; g.beginPath(); g.ellipse(x, y, l, t, (r() - 0.5)*0.25, 0, 7); g.fill(); }
    for (let k = 0; k < 400; k++) { g.fillStyle = `rgba(${160 + r()*60},${170 + r()*60},${176 + r()*60},${0.2 + r()*0.5})`; g.fillRect(r()*w, r()*h, 1 + r()*5, 1 + r()*3); }
  }), slab = phys({ map: slabMap, emissiveMap: slabMap, emissive: 0x3a4248, roughness: 0.55 }), stone = kit.ruin(materials.variant('plaster', { vertexColors: true, color: 0x9aa6ad, emissive: 0x242d33 }), { level: { value: 0.5 }, cold: 1 }); rail.name = 'rail'; slab.name = 'slab'; stone.name = 'stone';
  const W = new Parts();
  for (const [a, b] of WINDOWS) {
    const [y0, y1] = WY, x = X1, mid = (a + b)/2, F = (x0, y, z0, x1, yb, z1, c = 1) => W.add(M.frame, rbox(Math.abs(x1 - x0), Math.abs(yb - y), Math.abs(z1 - z0), 0.004, { seg: 1 }), { p: [(x0 + x1)/2, (y + yb)/2, (z0 + z1)/2], c });
    for (const z of [a - 0.045, b + 0.045]) F(x - 0.028, 0, z - 0.05, x + 0.16, y1 + 0.09, z + 0.05, 0.95); F(x - 0.028, y1 - 0.01, a - 0.09, x + 0.16, y1 + 0.09, b + 0.09, 0.9); F(x - 0.05, 0, a, x + 0.16, y0 + 0.035, b, 1.05);
    for (const [z0, z1, d] of [[a, mid + 0.035, 0.085], [mid - 0.035, b, 0.035]]) { // 미닫이 두 짝
      const S = 0.050, X = x + d; F(X, y0 + 0.03, z0, X + 0.035, y1, z0 + S); F(X, y0 + 0.03, z1 - S, X + 0.035, y1, z1, 1.05); F(X, y1 - S, z0, X + 0.035, y1, z1, 0.85); F(X, y0 + 0.03, z0, X + 0.035, y0 + 0.03 + S*1.5, z1);
      const g = new THREE.PlaneGeometry(z1 - z0 - S*2, y1 - y0 - S*2.5); g.rotateY(-Math.PI/2); materials.boxUV(g); const m = new THREE.Mesh(g, glass); m.position.set(X + 0.018, (y0 + y1)/2 + 0.02, (z0 + z1)/2); m.renderOrder = 5; group.add(m);
    }
    // 베란다: 젖은 콘크리트 바닥, 낮은 벽과 난간, 밝은 기둥
    const X = x + 0.16, zr = a - 1.7; W.add(slab, new THREE.PlaneGeometry(1.4, b - a + 7).rotateX(-Math.PI/2), { p: [X + 0.70, -0.02, mid - 2.2], c: 1 });
    const far = Math.min(5.0, zr + 7.85); // 난간벽이 보드방(z -7.9 부터) 안까지 들어가지 않게 한다
    W.add(stone, rbox(0.12, 0.95, far, 0.008), { p: [x + 1.46, 0.455, zr - far/2], c: (q, w, z) => 0.62 + 0.55*fbm(z*2.1, w*3, 2, 4) }); W.add(stone, rbox(0.17, 0.05, far, 0.008), { p: [x + 1.46, 0.955, zr - far/2], c: 1.15 });
    W.add(stone, rbox(0.12, 0.20, b - zr + 2.4, 0.008), { p: [x + 1.46, 0.08, (b + 2.4 + zr)/2], c: 0.75 }); for (const y of [0.27, 0.98]) W.add(rail, rbox(0.040, y > 0.9 ? 0.045 : 0.026, b - zr + 2.4, 0.004), { p: [x + 1.46, y, (b + 2.4 + zr)/2], c: y > 0.9 ? 1.3 : 1 }); for (let z = zr + 0.07; z < b + 2.4; z += 0.135) W.add(rail, rbox(0.017, 0.74, 0.017, 0.003, { seg: 1 }), { p: [x + 1.46, 0.62, z], c: 0.9 });
    for (const [px, pz, t] of [[x + 0.85, a - 1.55, 0.17], [x + 0.85, a - 0.42, 0.13]]) W.add(stone, rbox(t, 2.5, t, 0.01), { p: [px, 1.23, pz], c: (q, w, z) => 0.85 + 0.75*fbm(z*9 + q*7, w*2.4, 5, 4) });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(b - a + 12, 4.4), night); back.rotation.y = -Math.PI/2; back.position.set(x + 1.75, 1.3, mid - 2); group.add(back);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(b - a + 0.5, 1.15), dripMat); m.rotation.y = -Math.PI/2; m.position.set(x + 0.17, y1 - 0.52, mid); m.renderOrder = 3; group.add(m);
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
  // 웅덩이 둘레와 널 틈에 모인 하얀 회벽 가루
  for (const [cx, cz, w, n] of [[3.16, 13.30, 0.34, 90], [2.95, 13.65, 0.22, 40], [3.30, 12.25, 0.24, 46], [3.72, 10.7, 0.22, 34], [2.22, 12.95, 0.20, 40], [3.6, 13.6, 0.3, 26], [2.7, 11.0, 0.3, 24], [1.9, 9.0, 0.6, 34]]) for (let k = 0; k < (kit.low ? n/2 : n); k++) { const g = () => (r() + r() - 1), x = cx + g()*w, z = cz + g()*w*1.3, t = 0.0018 + r()**6*0.022; p.add('plaster', new THREE.IcosahedronGeometry(t, 0), { p: [x, 0.002 + Math.max(0, heave(x, z)), z], r: [r()*6, r()*6, 0], s: [1.2, 0.35, 1], c: 0.8 + r()*0.8 }); }

  /* 뜯겨 늘어진 벽지 */
  const flap = (axis, at, n, u, y, w, h, curl, seed) => p.add(M.flap, kit.flap(w, h, { curl, seed }), { p: axis === 'x' ? [at + n*0.002, warpY(at, y, u), u] : [u, warpY(u, y, at), at + n*0.002], r: [0, axis === 'x' ? n*Math.PI/2 : n > 0 ? 0 : Math.PI, 0], c: 0.9 });
  [[0, 1, 11.72, 2.33, 0.30, 0.52, 1.7], [0, 1, 11.36, 2.33, 0.20, 0.34, 1.9], [0, 1, 9.62, 2.32, 0.22, 0.40, 1.8], [0, 1, 12.02, 1.10, 0.10, 0.24, 1.8], [0, 1, 5.7, 2.30, 0.24, 0.50, 1.7], [0, 1, 3.4, 2.28, 0.26, 0.80, 1.4], [0, 1, 14.6, 2.32, 0.30, 0.7, 1.5],
    [X1, -1, 9.95, 2.32, 0.30, 0.42, 1.9], [X1, -1, 9.0, 2.30, 0.24, 0.55, 1.6], [X1, -1, 12.42, 2.33, 0.18, 0.30, 1.9], [X1, -1, 7.6, 2.28, 0.24, 0.40, 1.9], [X1, -1, 13.7, 0.75, 0.24, 0.55, 1.5], [X1, -1, 3.3, 2.26, 0.28, 0.70, 1.4], [X1, -1, 1.4, 2.26, 0.24, 0.6, 1.6], [X1, -1, 15.4, 2.32, 0.34, 0.9, 1.3]]
    .forEach(([at, n, u, y, w, h, c], k) => flap('x', at, n, u, y, w, h, c, k + 40));
  flap('z', ALCOVE.z[0], 1, -0.62, 2.30, 0.42, 1.0, 0.8, 71); flap('z', ALCOVE.z[0], 1, -1.25, 1.0, 0.24, 0.55, 1.4, 72); flap('z', Z1, -1, 1.2, 2.32, 0.3, 0.8, 1.4, 73); flap('z', Z1, -1, 3.1, 2.32, 0.28, 0.6, 1.6, 74);
  p.add('plastic', rbox(0.078, 0.122, 0.009, 0.003), { p: [-0.20, 1.15, ALCOVE.z[0] + 0.005], c: 0.8 }); // 알코브 벽의 스위치
  // 멀리 버려진 서랍장
  p.add('woodDark', rbox(0.42, 0.80, 0.62, 0.008), { p: [X1 - 0.22, 0.42, 2.9], r: [0, 0.04, 0.02], c: 0.9 }); for (const y of [0.24, 0.62]) { p.add('woodDark', rbox(0.02, 0.33, 0.54, 0.006), { p: [X1 - 0.44, y, 2.9], r: [0, 0.04, 0.02], c: 1.15 }); p.add('brass', new THREE.SphereGeometry(0.012, 8, 6), { p: [X1 - 0.458, y, 2.9], c: 0.7 }); }
  p.build(group); W.build(group);
  for (const o of group.children) if (o.isMesh && [M.floor, M.ceil].includes(o.material)) o.castShadow = false;
  for (const o of group.children) if (o.isMesh && [rail, slab, stone].includes(o.material)) o.castShadow = false;

  /* 벽을 채운 시계. 앞쪽은 목표 이미지의 자리를 그대로 따른다 */
  const list = [], put = (axis, at, n, c) => { const y = Math.min(c.y, 2.18) - Math.max(0, sag(axis === 'x' ? at : c.u, axis === 'x' ? c.u : at))*c.y/H; list.push({ p: axis === 'x' ? [at + n*0.004, y, c.u] : [c.u, y, at + n*0.004], n: axis === 'x' ? [n, 0] : [0, n], r: c.r, tilt: c.tilt || 0 }); };
  for (const [z, y, q] of [[12.81, 1.950, 0.141], [12.29, 1.947, 0.130], [13.21, 1.631, 0.140], [12.57, 1.570, 0.133], [12.94, 1.297, 0.140], [11.84, 1.609, 0.124], [12.24, 1.311, 0.128], [11.36, 1.727, 0.122], [10.76, 1.953, 0.129], [10.18, 1.860, 0.123], [9.76, 1.682, 0.124], [10.95, 1.496, 0.125], [10.49, 1.497, 0.118], [11.27, 1.228, 0.119], [10.12, 1.159, 0.119]]) put('x', X0, 1, { u: z, y, r: q*1.13 });
  for (const [z, y, q] of [[12.91, 1.998, 0.165], [13.35, 1.762, 0.158], [12.60, 1.566, 0.155], [13.00, 1.366, 0.166], [12.77, 1.048, 0.158], [13.29, 1.023, 0.172]]) put('x', X1, -1, { u: z, y, r: q*1.10 });
  const fill = (axis, at, n, u, y, count, seed, o = {}) => kit.scatter({ u, y, count: kit.low ? Math.ceil(count*0.6) : count, seed, r: [0.115, 0.165], ...o }).forEach((c) => put(axis, at, n, c));
  fill('x', X0, 1, [13.7, 16.9], [0.6, 2.2], 16, 5); fill('x', X0, 1, [3.6, 6.0], [0.7, 2.15], 17, 6); fill('x', X0, 1, [2.15, 3.6], [0.7, 2.1], 10, 7); fill('x', X0, 1, [-0.3, 1.05], [0.7, 2.1], 9, 8); fill('x', X0, 1, [-2.85, -1.5], [0.6, 2.1], 9, 9);
  fill('x', X1, -1, [6.3, 9.8], [0.75, 2.15], 23, 10); fill('x', X1, -1, [-0.35, 3.5], [0.95, 2.12], 26, 11); fill('x', X1, -1, [13.7, 16.9], [0.5, 2.2], 15, 13);
  fill('z', Z1, -1, [0.1, 4.05], [0.5, 2.2], 24, 14);
  for (const side of [0, 1]) for (const c of kit.scatter({ u: [Z0 + 0.1, TAPER[0] - 0.1], y: [0.7, 2.1], count: kit.low ? 7 : 11, seed: 60 + side, r: [0.11, 0.15] })) { const n = side ? -1 : 1, a = Math.atan2((GAP[0] - TAPER[1]), TAPER[0] - Z0); list.push({ p: [taper(side, c.u) + n*0.006, c.y, c.u], n: [n*Math.cos(a), Math.sin(a)], r: c.r, tilt: c.tilt }); }
  kit.clocks(list, group, { tone: [0.72, 0.98], cold: true, depth: 1.25 });

  /* 안개 */
  const cards = [], c = random(77);
  for (let k = 0; k < (kit.low ? 12 : 30); k++) { const z = c.range(-4.5, 9.4), red = smooth(2.4, -3.2, z); cards.push({ p: [c.range(0.5, 3.7), 0.0, z], w: c.range(2.2, 3.8), h: c.range(0.45, 0.95) + 0.35*red, a: c.range(0.6, 1.1), v: c.range(0.02, 0.05), color: new THREE.Color().setRGB(1, 1 - 0.80*red, 1 - 0.82*red).multiplyScalar(1 - 0.45*red) }); }
  for (const [x, z, w, h, a] of [[3.6, 10.0, 1.3, 0.6, 1.3], [3.5, 9.4, 1.5, 0.95, 1.6], [3.7, 8.7, 1.6, 1.1, 1.5], [3.1, 8.9, 1.8, 0.7, 1.3], [2.4, 7.9, 2.4, 0.6, 1.2], [-0.4, 8.4, 1.8, 0.7, 1.0], [0.8, 7.2, 2.2, 0.6, 1.1]]) cards.push({ p: [x, 0, z], w, h, a, v: 0.04 });
  for (const q of cards) q.p[0] += SHIFT; // 안개는 월드 좌표를 그대로 쓴다
  const mist = kit.mist(cards, { color: 0x647882, opacity: 0.29 }); group.add(mist);
  // 복도 입구를 메우는 붉은 기운
  const redGlow = kit.glow(0xff3020, 3.0, 0.075); redGlow.position.set(2.1, 1.35, -5.2); group.add(redGlow);
  const deepGlow = kit.glow(0xff2a20, 3.0, 0.16); deepGlow.position.set(2.1, 1.2, -9.5); deepGlow.userData.spill = ['hall', 'entry']; group.add(deepGlow); // 문 너머까지 붉은 안개가 차 있다

  /* 조명 */
  const add = (color, power, dist, decay, at, name, shadow = false) => { const l = new THREE.PointLight(color, power, dist, decay); l.position.set(...at); l.castShadow = shadow; l.name = name; group.add(l); lights.push(l); return l; };
  add(0xbed4e0, 36.0, 16, 1.5, [6.9, 1.98, 10.3], 'moon', true).shadow.radius = 5;
  add(0xa2c4d6, 5.5, 8, 1.6, [3.0, 1.5, 5.6], 'window2').userData.sheen = 15; // 젖은 마루에 비치는 푸른 빛. red 와 가까운 쪽이 자리를 얻는다
  add(0xbfd2dc, 3.6, 10, 1.2, [3.0, 1.55, 14.4], 'fill');
  const red = add(0xff2a1a, RED, 9.5, 1.35, [2.35, 1.95, -2.9], 'red'); red.userData.sheen = 16; // 젖은 마루에 비치는 붉은 빛

  /* 충돌: 새 벽, 알코브, 통로, 남쪽 끝. 북쪽 벽은 골격의 것을 쓴다 */
  const T = 0.2;
  colliders.push(...beams, boxOf(X0 - T, 0, Z0, X0, H, ARCH[0]), boxOf(X0 - T, 0, ARCH[1], X0, H, ALCOVE.z[0]), boxOf(X0 - T, 0, ALCOVE.z[1], X0, H, Z1), // 서쪽 벽
    boxOf(-SHIFT, 0, ARCH[0] - T, X0, H, ARCH[0]), boxOf(-SHIFT, 0, ARCH[1], X0, H, ARCH[1] + T), // 주방 통로
    boxOf(ALCOVE.x - T, 0, ALCOVE.z[0] - T, ALCOVE.x, H, ALCOVE.z[1] + T), boxOf(ALCOVE.x, 0, ALCOVE.z[0] - T, X0, H, ALCOVE.z[0]), boxOf(ALCOVE.x, 0, ALCOVE.z[1], X0, H, ALCOVE.z[1] + T),
    boxOf(X1, 0, Z0, X1 + T, H, Z1), boxOf(X0 - T, 0, Z1, X1 + T, H, Z1 + T), boxOf(X1 - 0.46, 0, 2.57, X1, 0.85, 3.23));
  for (let k = 0; k < 4; k++) { const d = (TAPER[0] - Z0)/4, a = Z0 + d*k, b = a + d, m = (a + b)/2; colliders.push(boxOf(X0, 0, a, taper(0, m), H, b), boxOf(taper(1, m), 0, a, X1, H, b)); }
  for (const c of colliders) { c.min.x += SHIFT; c.max.x += SHIFT; }

  let time = 0;
  return {
    group, colliders, lights,
    update(dt) { time += dt; night.uniforms.uTime.value = time; mist.userData.tick(dt); red.intensity = RED*(1 + 0.10*Math.sin(time*0.9) + 0.05*Math.sin(time*2.7)); },
    dispose() { group.traverse((o) => { if (!o.userData.shared) o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); group.removeFromParent(); },
  };
}
