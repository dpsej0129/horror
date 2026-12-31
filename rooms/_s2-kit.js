// 세션 2(거실, 복도, 현관)가 함께 쓰는 도구: 둥근 상자, 쿠션, 천, 시계, 벽 손상, 안개.
// 방 모듈처럼 three 를 직접 불러오지 않고 ctx.THREE 를 쓴다. 방마다 createKit(ctx) 로 하나씩 만들고 dispose() 한다.

/* ------------------------------------------------------------------ 난수와 잡음 */

export function random(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; };
  next.range = (lo, hi) => lo + (hi - lo)*next();
  next.pick = (list) => list[Math.floor(next()*list.length)];
  return next;
}

const hash3 = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0)/4294967295; };
const fade = (t) => t*t*(3 - 2*t);
const mix = (a, b, t) => a + (b - a)*t;
export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
export const smooth = (a, b, v) => fade(clamp((v - a)/(b - a)));

export function noise(x, y = 0, z = 0) { // -1..1
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = fade(x - i), v = fade(y - j), w = fade(z - k);
  const at = (a, b, c) => hash3(i + a, j + b, k + c);
  const p = (c) => mix(mix(at(0, 0, c), at(1, 0, c), u), mix(at(0, 1, c), at(1, 1, c), u), v);
  return mix(p(0), p(1), w)*2 - 1;
}
export function fbm(x, y = 0, z = 0, oct = 4) {
  let a = 0.5, s = 0; for (let o = 0; o < oct; o++) { s += a*noise(x, y, z); x = x*2 + 5.2; y = y*2 + 1.3; z = z*2 + 8.1; a *= 0.5; } return s;
}

/* ------------------------------------------------------------------ 벽 손상 (회차가 갈수록 심해진다) */

// 월드 좌표의 잡음으로 곰팡이, 뜯긴 벽지, 물 얼룩을 만든다. 벽(wall)과 천장/바닥(flat)의 좌표만 다르다.
const RUIN = /* glsl */`
uniform sampler2D uNoise; uniform float uRuin; varying vec3 vRuinPos;
vec2 ruinUV(vec3 p){
#ifdef RUIN_FLAT
  return p.xz;
#else
  return vec2(p.x + p.z*1.0, p.y);
#endif
}
// x: 뜯김, y: 뜯긴 가장자리, z: 곰팡이, w: 넓은 얼룩
vec4 ruin(vec3 p, float level){
  vec2 q = ruinUV(p);
  vec4 a = texture2D(uNoise, q*vec2(0.23, 0.27) + 0.41), b = texture2D(uNoise, q*vec2(0.71, 0.62) + 0.17);
  vec4 c = texture2D(uNoise, q*vec2(2.9, 2.1) + 0.7), d = texture2D(uNoise, q*vec2(8.0, 6.3));
#ifdef RUIN_FLAT
  float low = 0.30, high = 0.30;
#else
  float low = 1.0 - smoothstep(0.0, 1.15, p.y + (a.g - 0.5)*0.9), high = smoothstep(1.35, 2.4, p.y + (a.b - 0.5)*0.9);
#endif
  float f = a.r*0.40 + b.g*0.30 + c.b*0.20 + d.r*0.10 + 0.05*max(low, high);
  float lv = mix(0.93, 0.560, level);
  float torn = smoothstep(lv, lv + 0.007, f), lip = smoothstep(lv - 0.020, lv - 0.002, f)*(1.0 - torn);
  float m = b.r*0.34 + c.g*0.27 + d.b*0.17 + 0.30*low + 0.20*high;
  float mold = smoothstep(mix(1.02, 0.52, level), mix(1.18, 0.86, level), m);
  float wash = smoothstep(0.35, 0.75, a.b*0.6 + b.b*0.4 + 0.18*max(low, high))*level;
  return vec4(torn, lip, mold, wash);
}`;

// 재질에 손상을 입힌다. 공용 재질의 복제본에만 쓴다.
function applyRuin(THREE, material, { noiseMap, level, flat = false, plaster = [0.33, 0.315, 0.27], cold = 0, fade = [0, 0, 0, 0], overlay = false, fog = null, matte = false }) {
  const uniforms = { uNoise: { value: noiseMap }, uRuin: level, uCold: { value: cold }, uPlaster: { value: new THREE.Vector3(...plaster) }, uFade: { value: fade.isVector4 ? fade : new THREE.Vector4(...fade) } };
  if (fog) Object.assign(uniforms, fog);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    const head = `${flat ? '#define RUIN_FLAT\n' : ''}${RUIN}\nuniform float uCold; uniform vec3 uPlaster; uniform vec4 uFade;${fog ? '\nuniform vec4 uHazeNear, uHazeFar; uniform vec2 uHazeZ;' : ''}`;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRuinPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRuinPos = (modelMatrix*vec4(transformed, 1.0)).xyz;');
    let f = shader.fragmentShader.replace('#include <common>', `#include <common>\n${head}`);
    f = f.replace('#include <color_fragment>', overlay ? /* glsl */`#include <color_fragment>
      vec4 rn = ruin(vRuinPos, uRuin)*step(-0.5, uRuin); // level 이 -1 이면 손상도 물 자국도 없다
      vec4 rd = texture2D(uNoise, ruinUV(vRuinPos)*vec2(9.0, 7.0));
      vec3 bare = uPlaster*(0.62 + 0.66*rd.a)*(0.70 + 0.5*rd.g);
      float aT = rn.x*0.96, aL = rn.y*0.55, aM = rn.z*0.90, aW = rn.w*0.42;
      vec3 rc = vec3(0.085, 0.078, 0.060); float ra = aW;
      rc = mix(rc, vec3(0.40, 0.385, 0.33), aL); ra = max(ra, aL);
      rc = mix(rc, bare, aT); ra = max(ra, aT);
      rc = mix(rc, vec3(0.017, 0.017, 0.0135), aM); ra = max(ra, aM);
      diffuseColor.rgb = rc; diffuseColor.a = ra;` : /* glsl */`#include <color_fragment>
      vec4 rn = ruin(vRuinPos, uRuin)*step(-0.5, uRuin); // level 이 -1 이면 손상도 물 자국도 없다
      vec4 rd = texture2D(uNoise, ruinUV(vRuinPos)*vec2(9.0, 7.0));
      float rl = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
      diffuseColor.rgb = mix(diffuseColor.rgb, rl*vec3(0.95, 1.0, 1.035), uCold);
      diffuseColor.rgb = mix(diffuseColor.rgb, uFade.rgb, uFade.a);
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.47, 0.48, 0.42), rn.w*0.85);
      diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*0.6 + vec3(0.16, 0.16, 0.145), rn.y*0.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, uPlaster*(0.62 + 0.66*rd.a)*(0.70 + 0.5*rd.g), rn.x*0.95);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.017, 0.017, 0.0145), rn.z*0.88);`);
    if (fog) f = f.replace('#include <fog_fragment>', /* glsl */`
      float hz = smoothstep(uHazeZ.x, uHazeZ.y, vRuinPos.z);
      vec4 hc = mix(uHazeFar, uHazeNear, hz);
      float hd = length(vRuinPos - cameraPosition);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, hc.rgb, 1.0 - exp(-hd*hd*hc.a*hc.a));`);
    if (matte) f = f.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.06; material.roughness = max(material.roughness, 0.85);'); // 비스듬한 빛이 번들거리지 않게
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `s2-ruin-${flat}-${overlay}-${!!fog}-${matte}`;
  return material;
}

/* ------------------------------------------------------------------ 도구 상자 */

// 세 방이 함께 보는 값(엔딩 여부). ctx 마다 하나씩 둔다
const SHARED = new WeakMap();
export const shared = (ctx) => { if (!SHARED.has(ctx.state)) SHARED.set(ctx.state, { ending: false }); return SHARED.get(ctx.state); };

// 벽시계의 모양과 재질은 거실, 복도, 현관이 같은 것을 쓴다
const CLOCKS = new WeakMap();

export function createKit(ctx) {
  const { THREE, materials } = ctx;
  const low = ctx.quality === 'low';
  const own = new Set(), track = (x) => { own.add(x); return x; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  /* 지오메트리 */
  // 같은 자리의 점을 묶어 법선을 다시 구한다. angle(라디안)보다 많이 꺾인 면은 묶지 않는다.
  function smoothNormals(g, angle = Math.PI) {
    const P = g.attributes.position, idx = g.index ? g.index.array : Array.from({ length: P.count }, (_, k) => k);
    const face = [], map = new Map(), key = (i) => `${Math.round(P.getX(i)*2e4)},${Math.round(P.getY(i)*2e4)},${Math.round(P.getZ(i)*2e4)}`;
    const a = V(), b = V(), c = V();
    const keys = []; for (let i = 0; i < P.count; i++) keys.push(key(i));
    for (let f = 0; f < idx.length; f += 3) {
      a.fromBufferAttribute(P, idx[f]); b.fromBufferAttribute(P, idx[f + 1]).sub(a); c.fromBufferAttribute(P, idx[f + 2]).sub(a);
      const n = V().crossVectors(b, c); face.push(n);
      for (let k = 0; k < 3; k++) { const s = keys[idx[f + k]]; if (!map.has(s)) map.set(s, []); map.get(s).push(n); }
    }
    const N = new Float32Array(P.count*3), cos = Math.cos(angle), sum = V(), u = V(), w = V();
    for (let f = 0; f < idx.length; f += 3) {
      const n = face[f/3]; u.copy(n).normalize();
      for (let k = 0; k < 3; k++) {
        const i = idx[f + k]; sum.set(0, 0, 0);
        for (const m of map.get(keys[i])) if (angle >= Math.PI || w.copy(m).normalize().dot(u) > cos) sum.add(m);
        sum.normalize(); N[i*3] = sum.x; N[i*3 + 1] = sum.y; N[i*3 + 2] = sum.z;
      }
    }
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    return g;
  }

  // 모서리가 둥근 상자. UV 는 미터 단위
  function rbox(w, h, d, r = 0.01, { seg = 2, grain = 'u', offset = null, scale = 1 } = {}) {
    r = Math.min(r, w/2 - 1e-4, h/2 - 1e-4, d/2 - 1e-4);
    const n = low ? 1 : seg, k = n*2 + 1, g = new THREE.BoxGeometry(1, 1, 1, k, k, k), P = g.attributes.position, N = g.attributes.normal;
    const b = V(w/2 - r, h/2 - r, d/2 - r), p = V(), q = V();
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); q.set(Math.sign(p.x), Math.sign(p.y), Math.sign(p.z)).multiply(b);
      // 가운데 칸은 평평하게, 바깥 칸만 둥글게
      const e = (v) => { const t = Math.abs(v)*2*k - 1; return Math.sign(v)*Math.max(0, t)/(k - 1); }; // 0..1
      const c = V(e(p.x), e(p.y), e(p.z)), m = Math.max(Math.abs(c.x), Math.abs(c.y), Math.abs(c.z)); void m;
      const t = V(Math.tan(c.x*Math.PI/4), Math.tan(c.y*Math.PI/4), Math.tan(c.z*Math.PI/4)).normalize();
      P.setXYZ(i, q.x + t.x*r, q.y + t.y*r, q.z + t.z*r); N.setXYZ(i, t.x, t.y, t.z);
    }
    return materials.boxUV(g, { grain, scale, offset: offset || [w*3.1 + d, h*2.3 + d*1.7] });
  }

  // 속이 찬 쿠션. puff: 면이 부푸는 정도, wrinkle: 주름 깊이, sag: 가운데가 꺼진 정도
  function cushion(w, h, d, { r = 0.05, n = [14, 8, 14], puff = [0.02, 0.03, 0.02], wrinkle = 0.006, seed = 1, sag = 0, pinch = 0, shape = null } = {}) {
    if (low) n = n.map((v) => Math.ceil(v*0.6));
    const g = new THREE.BoxGeometry(2, 2, 2, ...n), P = g.attributes.position, N = g.attributes.normal, p = V(), c = V(), o = V();
    const flatUV = new Float32Array(P.count*2);
    const H = [w/2, h/2, d/2];
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i);
      const ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i));
      const uv = ax > 0.5 ? [p.z*H[2], p.y*H[1]] : ay > 0.5 ? [p.x*H[0], p.z*H[2]] : [p.x*H[0], p.y*H[1]];
      flatUV[i*2] = uv[0] + seed*0.37; flatUV[i*2 + 1] = uv[1] + seed*0.21;
      const x = p.x, y = p.y, z = p.z;
      o.set(x*H[0], y*H[1], z*H[2]); // 둥근 모서리
      c.set(clamp(o.x, -H[0] + r, H[0] - r), clamp(o.y, -H[1] + r, H[1] - r), clamp(o.z, -H[2] + r, H[2] - r)); o.sub(c);
      const l = o.length(); if (l > r) o.multiplyScalar(r/l); o.add(c);
      const fx = 1 - x*x, fy = 1 - y*y, fz = 1 - z*z;
      if (pinch) { // 모서리가 뾰족한 방석: 네 귀퉁이만 남고 변은 안으로 들어간다
        o.x *= 1 - pinch*fz*Math.abs(x); o.z *= 1 - pinch*fx*Math.abs(z); o.y *= Math.sqrt(Math.max(0, fx*fz))*0.96 + 0.04;
      }
      o.x += Math.sign(x)*puff[0]*fy*fz*Math.abs(x)**3; o.y += Math.sign(y)*puff[1]*fx*fz*Math.abs(y)**3; o.z += Math.sign(z)*puff[2]*fx*fy*Math.abs(z)**3;
      if (y > 0) o.y -= sag*fx*fx*fz*fz;
      if (shape) shape(o, p);
      const e = Math.max(ax > 0.5 ? 1 - Math.min(fy, fz) : 0, 0);
      const f = fbm(o.x*7 + seed, o.y*7, o.z*7 + seed*2, 3), s = 1 - Math.abs(noise(o.x*9 + seed*3 + f*1.5, o.y*4, o.z*9 - seed));
      const dn = wrinkle*(f*1.6 + (s**4)*0.9*(0.4 + e));
      c.copy(o).normalize(); o.addScaledVector(c, dn);
      P.setXYZ(i, o.x, o.y, o.z);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(flatUV, 2));
    return smoothNormals(g);
  }

  const tube = (pts, r, { seg = 0, radial = 6, closed = false, tension = 0.5 } = {}) => {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V(...p))), closed, 'catmullrom', tension);
    return new THREE.TubeGeometry(c, seg || pts.length*(low ? 4 : 8), r, low ? 4 : radial, closed);
  };
  const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), low ? Math.ceil(seg*0.6) : seg);

  // 네모난 단면의 다리. pts: [반폭, 높이], sq 가 클수록 각지다
  function post(pts, { sq = 7, seg = 24 } = {}) {
    const P = [], U = [], I = [];
    let v = 0;
    pts.forEach(([r, y], j) => {
      if (j) v += Math.hypot(r - pts[j - 1][0], y - pts[j - 1][1]);
      for (let k = 0; k <= seg; k++) {
        const a = k/seg*Math.PI*2 + Math.PI/4, c = Math.cos(a), s = Math.sin(a), q = (Math.abs(c)**sq + Math.abs(s)**sq)**(-1/sq);
        P.push(c*q*r, y, s*q*r); U.push(v, k/seg*r*8);
      }
    });
    for (let j = 0; j < pts.length - 1; j++) for (let k = 0; k < seg; k++) { const a = j*(seg + 1) + k, b = a + seg + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
    return smoothNormals(g, 0.9);
  }

  // 단면(점 목록)을 밀어낸다. bevel 로 모서리를 죽인다
  function extrude(pts, depth, { bevel = 0.004, seg = 2, holes = [] } = {}) {
    const shape = pts.getPoints ? pts : new THREE.Shape(pts.map((p) => new THREE.Vector2(...p)));
    for (const h of holes) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(...p))));
    const g = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel*2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelOffset: -bevel, bevelThickness: bevel, bevelSegments: low ? 1 : seg, curveSegments: low ? 6 : 12 });
    g.translate(0, 0, -depth/2 + bevel);
    return materials.boxUV(g);
  }

  // 종이 한 장. curl: 모서리가 들리는 높이
  function sheet(w, h, { curl = 0.004, seed = 1, n = 8 } = {}) {
    const g = new THREE.PlaneGeometry(w, h, n, n); g.rotateX(-Math.PI/2); const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i)/w*2, z = P.getZ(i)/h*2, e = Math.max(0, x*x*z*z - 0.15);
      P.setY(i, 0.0012 + curl*(e*(0.6 + 0.8*hash3(seed, x > 0 ? 1 : 0, z > 0 ? 1 : 0)) + 0.35*(noise(x*1.6 + seed, z*1.6) + 1)*0.5));
    }
    g.computeVertexNormals(); return g;
  }

  // 구겨진 덩어리(비닐봉지, 휴지)
  function crumple(r, { squash = 0.7, rough = 0.3, seed = 1, detail = 3 } = {}) {
    const g = new THREE.IcosahedronGeometry(r, low ? 2 : detail), P = g.attributes.position, p = V();
    for (let i = 0; i < P.count; i++) {
      p.fromBufferAttribute(P, i); const k = 5/r*0.35, n1 = noise(p.x*k + seed, p.y*k, p.z*k), n2 = 1 - Math.abs(noise(p.x*k*2 + seed, p.y*k*2, p.z*k*2));
      p.multiplyScalar(1 + rough*(n1*0.8 + (n2 - 0.6)*0.7)); p.y *= squash; if (p.y < -r*squash*0.75) p.y = -r*squash*0.75;
      P.setXYZ(i, p.x, p.y, p.z);
    }
    materials.boxUV(g); return smoothNormals(g, 0.7);
  }

  // 천을 떨어뜨려 주름을 만든다(만들 때 한 번만 계산). collide(p) 가 물체 밖으로 밀어낸다
  function drape({ w, h, nx, ny, start, collide, steps = 220, friction = 0.55, stiff = 0.25 }) {
    if (low) { nx = Math.ceil(nx*0.6); ny = Math.ceil(ny*0.6); }
    const W = nx + 1, n = W*(ny + 1), P = Array.from({ length: n }, () => V()), Q = [], L = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const p = P[j*W + i]; start(i/nx, j/ny, p); Q.push(p.clone()); }
    const dx = w/nx, dy = h/ny, link = (a, b, l, k) => L.push([a, b, l, k]);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const a = j*W + i;
      if (i < nx) link(a, a + 1, dx, 1); if (j < ny) link(a, a + W, dy, 1);
      if (i < nx && j < ny) { link(a, a + W + 1, Math.hypot(dx, dy), 0.5); link(a + 1, a + W, Math.hypot(dx, dy), 0.5); }
      if (i < nx - 1) link(a, a + 2, dx*2, stiff*0.4); if (j < ny - 1) link(a, a + W*2, dy*2, stiff*0.4);
    }
    const t = V(), d = V();
    for (let s = 0; s < steps; s++) {
      for (let k = 0; k < n; k++) { t.copy(P[k]); d.copy(P[k]).sub(Q[k]).multiplyScalar(0.96); P[k].add(d); P[k].y -= 0.0011; Q[k].copy(t); }
      for (let it = 0; it < 6; it++) for (const [a, b, l, k] of L) {
        d.copy(P[b]).sub(P[a]); const m = d.length() || 1e-6; if (k < 0.3 && m > l) continue; // 굽힘 저항은 밀기만 한다
        d.multiplyScalar((m - l)/m*0.5*k); P[a].add(d); P[b].sub(d);
      }
      for (let k = 0; k < n; k++) { t.copy(P[k]); if (collide(P[k])) { d.copy(P[k]).sub(Q[k]); Q[k].addScaledVector(d, friction); } }
    }
    const g = new THREE.PlaneGeometry(w, h, nx, ny), A = g.attributes.position;
    for (let k = 0; k < n; k++) A.setXYZ(k, P[k].x, P[k].y, P[k].z);
    const U = g.attributes.uv; for (let k = 0; k < n; k++) U.setXY(k, U.getX(k)*w, U.getY(k)*h);
    g.computeVertexNormals(); return g;
  }

  /* 재질별로 모아 한 번에 그린다 */
  const matCache = new Map();
  function mat(key) { // 'woodRed' 또는 'fabric#a09880' (색을 곱한다), 뒤에 '2' 를 붙이면 양면
    if (typeof key !== 'string') return key;
    if (!matCache.has(key)) {
      const [, name, color, two] = key.match(/^(\w+?)(?:#([0-9a-f]{6}))?(~)?$/);
      matCache.set(key, materials.variant(name, { vertexColors: true, ...(color ? { color: `#${color}` } : {}), ...(two ? { side: THREE.DoubleSide } : {}) }));
    }
    return matCache.get(key);
  }
  const phys = (o) => track(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));

  class Parts {
    constructor() { this.map = new Map(); }
    // c: 밝기(숫자), [r,g,b], 또는 (x, y, z, nx, ny, nz) => 밝기. 좌표는 옮기기 전 기준
    add(key, g, { p = [0, 0, 0], r = [0, 0, 0], s = 1, c = 1, order = 'XYZ', m = null } = {}) {
      const M = new THREE.Matrix4().compose(V(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, order)), Array.isArray(s) ? V(...s) : V(s, s, s));
      if (m) M.premultiply(m);
      if (!g.attributes.normal) g.computeVertexNormals();
      const P = g.attributes.position, N = g.attributes.normal, C = new Float32Array(P.count*3);
      for (let i = 0; i < P.count; i++) {
        const v = typeof c === 'function' ? c(P.getX(i), P.getY(i), P.getZ(i), N.getX(i), N.getY(i), N.getZ(i)) : c;
        if (typeof v === 'number') C.fill(v, i*3, i*3 + 3); else C.set(v, i*3);
      }
      g.applyMatrix4(M); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
      if (!this.map.has(key)) this.map.set(key, []); this.map.get(key).push(g);
      return this;
    }
    build(parent = new THREE.Group(), { cast = true, receive = true } = {}) {
      for (const [key, list] of this.map) {
        const mesh = new THREE.Mesh(merge(list), mat(key)); mesh.castShadow = cast && !mesh.material.transparent; mesh.receiveShadow = receive;
        mesh.name = typeof key === 'string' ? key : key.name || ''; parent.add(mesh);
      }
      this.map.clear(); return parent;
    }
  }
  function merge(list) {
    let n = 0, m = 0; for (const g of list) { n += g.attributes.position.count; m += g.index ? g.index.count : g.attributes.position.count; }
    const out = new THREE.BufferGeometry(), A = { position: 3, normal: 3, uv: 2, color: 3 }, I = new Uint32Array(m);
    for (const [k, s] of Object.entries(A)) {
      const a = new Float32Array(n*s); let o = 0;
      for (const g of list) { const b = g.attributes[k]; if (b) a.set(b.array.subarray(0, b.count*s), o); else if (k === 'color') a.fill(1, o, o + g.attributes.position.count*3); o += g.attributes.position.count*s; }
      out.setAttribute(k, new THREE.BufferAttribute(a, s));
    }
    let v = 0, o = 0;
    for (const g of list) { const c = g.attributes.position.count; if (g.index) for (let k = 0; k < g.index.count; k++) I[o++] = g.index.getX(k) + v; else for (let k = 0; k < c; k++) I[o++] = k + v; v += c; g.dispose(); }
    out.setIndex(new THREE.BufferAttribute(I, 1)); out.computeBoundingSphere(); out.computeBoundingBox();
    return out;
  }

  /* 캔버스 그림 */
  function canvas(w, h, draw, { mip = true } = {}) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h);
    const t = track(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = low ? 2 : 8; if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
    return t;
  }
  // 점점이 번진 얼룩
  function blots(g, w, h, r, count, color, size) {
    for (let k = 0; k < count; k++) {
      const x = r()*w, y = r()*h, s = size*(0.3 + r()*1.4), gr = g.createRadialGradient(x, y, 0, x, y, s);
      gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - s, y - s, s*2, s*2);
    }
  }

  /* 10시 10분에 멈춘 벽시계. 지름 1, 앞면이 +z, 뒷면이 z=0 */
  if (!CLOCKS.has(ctx.materials)) CLOCKS.set(ctx.materials, {});
  const clockKit = CLOCKS.get(ctx.materials);
  // 멀리 걸린 시계의 유리면이 비스듬한 빛에 하얗게 뜨지 않게 한다
  const dullFace = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = 0.10;'); }; m.customProgramCacheKey = () => 's2-dull'; };
  function clockParts(lite = false) {
    if (clockKit[lite]) return clockKit[lite];
    const face = clockKit.dial ??= canvas(512, 512, (g, w) => {
      const r = random(77), c = w/2;
      g.fillStyle = '#cbc6b6'; g.fillRect(0, 0, w, w);
      const gr = g.createRadialGradient(c, c, w*0.12, c, c, w*0.5); gr.addColorStop(0, 'rgba(255,252,236,.30)'); gr.addColorStop(0.7, 'rgba(120,104,70,.12)'); gr.addColorStop(1, 'rgba(60,48,30,.34)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
      blots(g, w, w, r, 26, 'rgba(112,84,44,.16)', 70); blots(g, w, w, r, 60, 'rgba(60,46,26,.16)', 14);
      g.strokeStyle = g.fillStyle = '#1b1917'; g.lineCap = 'butt';
      for (let k = 0; k < 60; k++) {
        const a = k/60*Math.PI*2, r1 = w*0.462, r0 = r1 - w*(k % 5 ? 0.018 : 0.032); g.lineWidth = k % 5 ? 2.2 : 5;
        g.beginPath(); g.moveTo(c + Math.sin(a)*r0, c - Math.cos(a)*r0); g.lineTo(c + Math.sin(a)*r1, c - Math.cos(a)*r1); g.stroke();
      }
      g.font = `bold ${w*0.128}px "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let k = 1; k <= 12; k++) { const a = k/12*Math.PI*2, d = w*0.360; g.lineWidth = w*0.003; g.strokeText(String(k), c + Math.sin(a)*d, c - Math.cos(a)*d + w*0.006); g.fillText(String(k), c + Math.sin(a)*d, c - Math.cos(a)*d + w*0.006); }
      g.globalAlpha = 0.6; g.font = `${w*0.026}px Georgia, serif`; g.fillText('QUARTZ', c, c + w*0.15); g.globalAlpha = 1;
    });
    const rim = [[0.30, 0], [0.470, 0], [0.494, 0.020], [0.500, 0.060], [0.497, 0.105], [0.486, 0.128], [0.468, 0.136], [0.450, 0.130], [0.440, 0.110], [0.436, 0.078]];
    const p = new Parts();
    const N = lite ? 24 : 48, ring = lathe(lite ? [rim[1], rim[3], rim[5], rim[6], rim[9]] : rim, N); ring.rotateX(Math.PI/2);
    const M = { rim: phys({ color: 0x3a2c1f, roughness: 0.42, metalness: 0.1, envMapIntensity: 1.6 }), face: phys({ map: face, roughness: 0.55, ...(lite ? { roughness: 0.95, envMapIntensity: 0.4 } : {}) }), hand: phys({ color: 0x0c0b0a, roughness: 0.6 }) };
    if (lite) dullFace(M.face); M.rim.name = 'clockRim'; M.face.name = 'clockFace'; M.hand.name = 'clockHand';
    p.add(M.rim, ring, { c: (x, y, z) => { const d = Math.hypot(x, y); return z < 0.05 ? 0.55 : d > 0.488 ? 0.95 : d > 0.462 ? 1.25 : 0.45; } });
    if (!lite) p.add(M.rim, new THREE.TorusGeometry(0.446, 0.005, 6, 48), { p: [0, 0, 0.122], c: 3.2 });
    const disc = new THREE.CircleGeometry(0.445, N); p.add(M.face, disc, { p: [0, 0, 0.078], c: (x, y) => 1 - (lite ? 0.22 : 0.45)*smooth(0.37, 0.445, Math.hypot(x, y)) });
    const hand = (len, wid, tail, a, z) => { const s = new THREE.Shape([[-wid*0.7, -tail], [wid*0.7, -tail], [wid, 0], [wid*0.45, len], [-wid*0.45, len], [-wid, 0]].map((q) => new THREE.Vector2(...q))); p.add(M.hand, new THREE.ShapeGeometry(s), { p: [0, 0, z], r: [0, 0, -a] }); };
    const T = Math.PI*2; hand(0.232, 0.0205, 0.05, (10 + 10/60)/12*T, 0.092); hand(0.335, 0.0155, 0.06, 10/60*T, 0.098); hand(0.340, 0.0026, 0.09, Math.PI, 0.103); // 10시 10분 30초
    if (!lite) { const cap = lathe([[0, 0.112], [0.012, 0.110], [0.016, 0.100], [0.016, 0.088]], 14); cap.rotateX(Math.PI/2); p.add(M.hand, cap); }
    const geos = new Map(); for (const [k, list] of p.map) geos.set(k, track(merge(list)));
    return (clockKit[lite] = { geos, M });
  }
  // 하나짜리 시계(조사 대상용)
  function clock(radius) {
    const g = new THREE.Group(); g.name = 'clock';
    for (const [m, geo] of clockParts().geos) { const o = new THREE.Mesh(geo, m); o.castShadow = m.name === 'clockRim'; o.receiveShadow = true; o.userData.shared = true; g.add(o); }
    const glass = new THREE.Mesh(track(new THREE.SphereGeometry(1.2, 32, 6, 0, Math.PI*2, 0, 0.38).rotateX(Math.PI/2).translate(0, 0, -1.0)), materials.variant('glass', { envMapIntensity: 1.6, side: THREE.FrontSide, opacity: 0.45 }));
    glass.renderOrder = 4; g.add(glass); g.scale.setScalar(radius*2);
    return g;
  }
  // 여러 개짜리. list: [{ p: [x,y,z], n: [x,z](벽 법선), r: 반지름, tilt }]
  function clocks(list, parent, { tone: range = [0.62, 1.0], cold = false, depth = 1 } = {}) {
    const out = [], o = new THREE.Object3D(), rnd = random(list.length*7 + 3), color = new THREE.Color();
    const tone = list.map(() => { const v = rnd.range(...range); return cold ? [v, v*rnd.range(0.97, 1.0), v*rnd.range(1.06, 1.16)] : [v, v*rnd.range(0.95, 1.0), v*rnd.range(0.86, 0.98)]; });
    for (const [m, geo] of clockParts(true).geos) {
      const im = new THREE.InstancedMesh(geo, m, list.length); im.castShadow = m.name === 'clockRim'; im.receiveShadow = true; im.userData.shared = true; im.name = `clocks_${m.name}`;
      list.forEach((c, k) => { o.position.set(...c.p); o.rotation.set(0, Math.atan2(c.n[0], c.n[1]), c.tilt || 0, 'YXZ'); o.scale.set(c.r*2, c.r*2, c.r*2*depth); o.updateMatrix(); im.setMatrixAt(k, o.matrix); im.setColorAt(k, m.name === 'clockFace' ? color.setRGB(...tone[k]) : color.setRGB(1, 1, 1)); });
      im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); parent.add(im); out.push(im);
    }
    { // 벽에 번진 그늘
      clockKit.shade ??= { g: track(new THREE.PlaneGeometry(1.75, 1.75)), m: track(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.62, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, map: null, alphaMap: Object.assign(canvas(128, 128, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); const k = g.createRadialGradient(64, 64, 30, 64, 64, 64); k.addColorStop(0, '#fff'); k.addColorStop(0.32, '#777'); k.addColorStop(1, '#000'); g.fillStyle = k; g.fillRect(0, 0, 128, 128); }), { colorSpace: THREE.NoColorSpace }) })) };
      const im = new THREE.InstancedMesh(clockKit.shade.g, clockKit.shade.m, list.length); im.userData.shared = true; im.name = 'clocks_shade'; im.renderOrder = 2;
      list.forEach((c, k) => { o.position.set(c.p[0] + c.n[0]*0.003, c.p[1] - c.r*0.16, c.p[2] + c.n[1]*0.003); o.rotation.set(0, Math.atan2(c.n[0], c.n[1]), 0, 'YXZ'); o.scale.setScalar(c.r*1.55); o.updateMatrix(); im.setMatrixAt(k, o.matrix); }); im.computeBoundingSphere(); parent.add(im); out.push(im);
    }
    return out;
  }
  // 벽의 한 구간에 겹치지 않게 시계를 흩어 놓는다. avoid: [[u0, y0, u1, y1]]
  function scatter({ u, y, count, r = [0.11, 0.17], seed = 1, avoid = [], gap = 1.12 }) {
    const rnd = random(seed), out = [];
    for (let t = 0; t < count*60 && out.length < count; t++) {
      const c = { u: rnd.range(u[0] + r[1], u[1] - r[1]), y: rnd.range(y[0] + r[1], y[1] - r[1]), r: rnd.range(...r), tilt: rnd.range(-0.07, 0.07) };
      if (out.some((q) => Math.hypot(q.u - c.u, q.y - c.y) < (q.r + c.r)*gap)) continue;
      if (avoid.some(([a, b, d, e]) => c.u > a - c.r && c.u < d + c.r && c.y > b - c.r && c.y < e + c.r)) continue;
      out.push(c);
    }
    return out;
  }

  /* 벽 위에 덧씌우는 손상 */
  function ruinOverlay(level, flat = false) {
    const m = track(new THREE.MeshStandardMaterial({ roughness: 0.95, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.name = 'ruin'; return applyRuin(THREE, m, { noiseMap: materials.noise, level, flat, overlay: true });
  }
  // 벽면의 사각형. axis 'x': x=at 인 벽, u 는 z.  n: 방 안쪽 방향(+1/-1)
  function wallQuad(axis, at, n, u0, u1, y0, y1, lift = 0.0025) {
    const g = new THREE.PlaneGeometry(u1 - u0, y1 - y0, Math.max(1, Math.round((u1 - u0)/0.6)), 4), a = at + n*lift;
    if (axis === 'x') { g.rotateY(n > 0 ? Math.PI/2 : -Math.PI/2); g.translate(a, (y0 + y1)/2, (u0 + u1)/2); } else { if (n < 0) g.rotateY(Math.PI); g.translate((u0 + u1)/2, (y0 + y1)/2, a); }
    return materials.boxUV(g) ?? g;
  }

  // 벽에서 말려 떨어진 벽지 조각. 위쪽이 붙어 있고 아래로 늘어진다(side -1), 또는 옆으로 말린다
  function flap(w, h, { curl = 1.7, seed = 1, n = [6, 12] } = {}) {
    const g = new THREE.PlaneGeometry(w, h, ...n), P = g.attributes.position, r = random(seed*131 + 5), jag = r()*9, tw = r.range(-0.5, 0.5);
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i)/w, t = Math.max(0, 0.5 - P.getY(i)/h); // t: 위 0 -> 아래 1
      const ang = curl*t**1.5*(1 + tw*x), R = h/Math.max(curl, 0.2);
      const y = -Math.sin(Math.min(ang, 2.6))*R*0.86 - 0.02*t*h, z = (1 - Math.cos(ang))*R*0.62;
      const taper = 1 - 0.55*t*t - 0.16*noise(t*5 + jag, x*2)*t;
      P.setXYZ(i, x*w*taper + 0.10*w*noise(t*3 + jag, 3), y, z + 0.004 + 0.012*noise(x*4 + jag, t*4)*t);
    }
    const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i)*w + jag, U.getY(i)*h);
    g.computeVertexNormals(); return g;
  }

  // 공용 재질을 밝히거나 물들인 복제본
  const tinted = (name, r, g, b, o = {}) => { const m = materials.variant(name, { vertexColors: true, ...o }); m.color.setRGB(m.color.r*r, m.color.g*g, m.color.b*b); return m; };

  // 마루 위의 묵은 때. 널마다 다른 밝기를 눌러 어둡고 붉은 한 톤으로 가라앉힌다
  function grime({ color = 0x1d0f09, opacity = 0.46 } = {}) {
    const m = track(new THREE.MeshStandardMaterial({ color, transparent: true, opacity, depthWrite: false, roughness: 0.62, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); m.name = 'grime';
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNoise = { value: materials.noise };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGr = (modelMatrix*vec4(position, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGr; uniform sampler2D uNoise;').replace('#include <color_fragment>', `#include <color_fragment>
        { float a = texture2D(uNoise, vGr*0.31).r, b = texture2D(uNoise, vGr*1.7 + 0.3).g, seam = abs(fract(vGr.x/${(2.4/18).toFixed(6)}) - 0.5);
          diffuseColor.a *= clamp(0.78 + 0.75*(a - 0.5) + 0.35*(b - 0.5), 0.0, 1.0)*(1.0 - 0.55*smoothstep(0.46, 0.495, seam)); }`);
    };
    m.customProgramCacheKey = () => 's2-grime';
    return m;
  }

  // 들뜬 마루 널. 골격 마루(한 줄 13.3cm)와 무늬가 이어지도록 월드 좌표로 UV 를 준다. x0 은 줄의 왼쪽 끝
  const PLANK = 2.4/18;
  function plank(parts, key, col, z, L, { lift = 0.05, end = 1, yaw = 0, y = 0, c = 0.95 } = {}) {
    const w = PLANK - 0.004, x0 = col*PLANK, n = 10, g = new THREE.BoxGeometry(w, 0.013, L, 1, 1, n), P = g.attributes.position, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const px = P.getX(i), pz = P.getZ(i), t = 0.5 + end*pz/L, k = lift*Math.max(0, t - 0.12)**1.7;
      U.setXY(i, x0 + PLANK/2 + px, z + pz + P.getY(i)); P.setY(i, P.getY(i) + 0.0075 + k); P.setZ(i, pz - end*lift*lift*t*0.5/L);
    }
    parts.add(key, smoothNormals(g, 0.5), { p: [x0 + PLANK/2, y, z], r: [0, yaw, 0], c });
    const hole = new THREE.PlaneGeometry(PLANK - 0.004, L*0.985); hole.rotateX(-Math.PI/2); parts.add('woodDark', hole, { p: [x0 + PLANK/2, y + 0.0011, z], c: 0.30 });
  }

  /* 바닥에 깔린 안개. 카메라를 향하는 얇은 판 여러 장 */
  function mist(cards, { color = 0x8fa3ad, opacity = 0.2 } = {}) {
    const n = cards.length, base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); g.setIndex(base.index);
    const A = new Float32Array(n*4), B = new Float32Array(n*4), C = new Float32Array(n*3), k = new THREE.Color();
    cards.forEach((c, i) => { A.set([...c.p, i*1.37 % 7], i*4); B.set([c.w, c.h, c.a ?? 1, c.v ?? 0.03], i*4); k.set(c.color ?? 0xffffff); C.set([k.r, k.g, k.b], i*3); });
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aSize', new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(C, 3));
    g.instanceCount = n;
    const m = track(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      uniforms: { uNoise: { value: materials.noise }, uTime: { value: 0 }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: opacity } },
      vertexShader: /* glsl */`
        attribute vec4 aPos, aSize; attribute vec3 aTint; varying vec2 vUv; varying vec4 vK; varying vec3 vT;
        void main(){
          vec3 d = cameraPosition - aPos.xyz; d.y = 0.0; d = normalize(d); vec3 r = vec3(d.z, 0.0, -d.x);
          vec3 p = aPos.xyz + r*position.x*aSize.x + vec3(0.0, (position.y + 0.5)*aSize.y, 0.0);
          vUv = uv; vK = vec4(aPos.w, aSize.zw, length(cameraPosition - aPos.xyz)); vT = aTint;
          gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uNoise; uniform float uTime, uOpacity; uniform vec3 uColor; varying vec2 vUv; varying vec4 vK; varying vec3 vT;
        void main(){
          float t = uTime*vK.z;
          vec2 q = vUv*vec2(0.55, 0.42) + vec2(vK.x*0.31 + t*0.35, vK.x*0.17 - t*0.06);
          vec4 a = texture2D(uNoise, q), b = texture2D(uNoise, q*2.3 + vec2(-t*0.22, t*0.10) + a.rg*0.16), c = texture2D(uNoise, q*5.1 + b.gb*0.12);
          float n = a.r*0.5 + b.g*0.32 + c.b*0.18;
          float edge = smoothstep(0.0, 0.32, vUv.x)*smoothstep(1.0, 0.68, vUv.x)*smoothstep(0.0, 0.10, vUv.y)*(1.0 - smoothstep(0.12, 1.0, vUv.y));
          float al = smoothstep(0.34, 0.86, n + 0.18*(1.0 - vUv.y))*edge*vK.y*uOpacity*smoothstep(0.7, 2.6, vK.w);
          gl_FragColor = vec4(uColor*vT*(0.65 + 0.7*b.r), al);
        }`,
    }));
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.name = 'mist';
    mesh.userData.tick = (dt) => { m.uniforms.uTime.value += dt; };
    base.dispose(); return mesh;
  }

  // 빛 번짐(전등갓, 불빛 둘레)
  let glowTex = null;
  function glow(color, size, opacity = 0.5) {
    glowTex ??= canvas(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.45)'); r.addColorStop(0.5, 'rgba(255,255,255,.10)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
    const s = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })));
    s.scale.setScalar(size); s.renderOrder = 7; return s;
  }

  const boxOf = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(V(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), V(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)));

  return {
    THREE, low, V, track, own, rbox, cushion, tube, lathe, post, extrude, sheet, crumple, drape, smoothNormals, merge, Parts, mat, phys, canvas, blots,
    clock, clocks, scatter, ruinOverlay, wallQuad, flap, plank, PLANK, tinted, grime, mist, glow, boxOf,
    ruin: (material, o) => applyRuin(THREE, material, { noiseMap: materials.noise, ...o }),
    // group 안의 지오메트리와 이 도구가 만든 재질, 텍스처를 지운다. 공용 재질은 엔진이 정리한다
    dispose(group) { group.traverse((o) => { if (!o.userData.shared) o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); }); own.forEach((x) => x.dispose()); own.clear(); },
  };
}
