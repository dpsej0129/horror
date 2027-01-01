// 침실 세 개(jihun, dohyun, seoyeon)가 함께 쓰는 도구: 도형, 천 시뮬레이션, 재질, 가구와 소품.
// 방 모듈만 import 한다. 세션 4 담당.
//   const kit = createKit(ctx, 6);
//   const b = kit.batch(); b.add(kit.rbox(1, 0.05, 0.6), 'wood', { at: [0, 0.7, 0] }); group.add(b.build());

/* ------------------------------------------------------------------ 난수와 노이즈 */

export function randomOf(seed) {
  let s = (seed*2654435761) >>> 0 || 1;
  const f = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s/4294967296; };
  f(); f(); f();
  f.in = (a, b) => a + (b - a)*f();
  f.pick = (list) => list[Math.floor(f()*list.length) % list.length];
  return f;
}

const fract = (x) => x - Math.floor(x);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a)/(b - a)); return t*t*(3 - 2*t); };
const lerp = (a, b, t) => a + (b - a)*t;
function hash3(x, y, z) {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647 ^ 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0)/4294967296;
}
// 부드러운 값 노이즈 (-1..1)
export function noise3(x, y, z = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  let fx = x - ix, fy = y - iy, fz = z - iz;
  fx = fx*fx*(3 - 2*fx); fy = fy*fy*(3 - 2*fy); fz = fz*fz*(3 - 2*fz);
  const L = (dy, dz) => lerp(hash3(ix, iy + dy, iz + dz), hash3(ix + 1, iy + dy, iz + dz), fx);
  return lerp(lerp(L(0, 0), L(1, 0), fy), lerp(L(0, 1), L(1, 1), fy), fz)*2 - 1;
}
export function fbm3(x, y, z = 0, oct = 3) {
  let a = 0.5, v = 0;
  for (let i = 0; i < oct; i++) { v += a*noise3(x, y, z); x = x*2.03 + 17.1; y = y*2.03 + 5.7; z = z*2.03 + 9.2; a *= 0.5; }
  return v;
}
const ridge3 = (x, y, z = 0) => 1 - Math.abs(noise3(x, y, z)); // 주름의 능선

/* ------------------------------------------------------------------ 천 시뮬레이션
 * 위치 기반(PBD) 격자. 방을 만들 때 몇십 분의 1초만 돌려 자연스러운 주름을 얻고,
 * 거울 천처럼 움직여야 하는 것은 그대로 이어서 돌린다. */

export class Cloth {
  // place(u, v) -> [x, y, z] 처음 위치. solids: 아래 SOLID 함수들의 배열
  constructor({ nu, nv, w, h, place, solids = [], bend = 0.12, friction = 0.6, damping = 0.985, gap = 0.006, stretch = 1 }) {
    Object.assign(this, { nu, nv, w, h, solids, friction, damping, gap });
    const N = (nu + 1)*(nv + 1), P = this.p = new Float32Array(N*3); this.count = N;
    for (let j = 0, k = 0; j <= nv; j++) for (let i = 0; i <= nu; i++, k += 3) { const q = place(i/nu, j/nv); P[k] = q[0]; P[k + 1] = q[1]; P[k + 2] = q[2]; }
    this.q = P.slice(); this.pin = new Uint8Array(N); this.wind = null; this.g = 9.8;
    const du = w/nu*stretch, dv = h/nv*stretch, dd = Math.hypot(du, dv), A = [], B = [], R = [], S = [];
    const link = (a, b, r, s) => { A.push(a*3); B.push(b*3); R.push(r); S.push(s); };
    const id = (i, j) => j*(nu + 1) + i;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      if (i < nu) link(id(i, j), id(i + 1, j), du, 1); if (j < nv) link(id(i, j), id(i, j + 1), dv, 1);
      if (i < nu && j < nv) { link(id(i, j), id(i + 1, j + 1), dd, 0.55); link(id(i + 1, j), id(i, j + 1), dd, 0.55); }
      if (i < nu - 1) link(id(i, j), id(i + 2, j), du*2, bend); if (j < nv - 1) link(id(i, j), id(i, j + 2), dv*2, bend);
    }
    this.a = Uint32Array.from(A); this.b = Uint32Array.from(B); this.r = Float32Array.from(R); this.s = Float32Array.from(S);
  }
  step(dt = 1/60, iters = 5) {
    const { p, q, pin, a, b, r, s, damping } = this, g = this.g*dt*dt, wind = this.wind;
    for (let i = 0, k = 0; i < this.count; i++, k += 3) {
      if (pin[i]) { q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2]; continue; }
      let vx = (p[k] - q[k])*damping, vy = (p[k + 1] - q[k + 1])*damping, vz = (p[k + 2] - q[k + 2])*damping;
      const v = Math.hypot(vx, vy, vz), top = 0.05; if (v > top) { vx *= top/v; vy *= top/v; vz *= top/v; }
      q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2];
      p[k] += vx; p[k + 1] += vy - g; p[k + 2] += vz;
      if (wind) { const f = wind(p[k], p[k + 1], p[k + 2], i); p[k] += f[0]*dt*dt; p[k + 1] += f[1]*dt*dt; p[k + 2] += f[2]*dt*dt; }
    }
    for (let it = 0; it < iters; it++) {
      for (let c = 0; c < a.length; c++) {
        const i = a[c], j = b[c], dx = p[j] - p[i], dy = p[j + 1] - p[i + 1], dz = p[j + 2] - p[i + 2];
        const l = Math.sqrt(dx*dx + dy*dy + dz*dz) || 1e-6; let k = (l - r[c])/l*s[c]*0.5;
        if (s[c] < 0.5 && l > r[c]) continue; // 굽힘은 접히는 것만 막는다
        const pi = pin[i/3], pj = pin[j/3]; if (pi && pj) continue; if (pi || pj) k *= 2;
        if (!pi) { p[i] += dx*k; p[i + 1] += dy*k; p[i + 2] += dz*k; }
        if (!pj) { p[j] -= dx*k; p[j + 1] -= dy*k; p[j + 2] -= dz*k; }
      }
      if (it % 2 || it === iters - 1) this.collide();
    }
  }
  collide() {
    const { p, q, pin, friction, gap } = this, n = HIT;
    for (let i = 0, k = 0; i < this.count; i++, k += 3) {
      if (pin[i]) continue;
      for (const solid of this.solids) {
        const d = solid(p[k], p[k + 1], p[k + 2], n) - gap; if (d >= 0) continue;
        p[k] -= n[0]*d; p[k + 1] -= n[1]*d; p[k + 2] -= n[2]*d;
        // 접촉면을 따라 미끄러지는 속도를 줄인다
        const vx = p[k] - q[k], vy = p[k + 1] - q[k + 1], vz = p[k + 2] - q[k + 2], vn = vx*n[0] + vy*n[1] + vz*n[2], f = solid.friction ?? friction;
        q[k] += (vx - vn*n[0])*f; q[k + 1] += (vy - vn*n[1])*f; q[k + 2] += (vz - vn*n[2])*f;
      }
    }
  }
  run(steps, iters = 5, dt = 1/60) { for (let i = 0; i < steps; i++) this.step(dt, iters); return this; }
}
const HIT = [0, 1, 0];

// 계산이 무거운 높이 함수를 격자에 한 번만 구해 두고 그 사이를 이어 읽는다
function gridded(f, cx, cz, r, cell = 0.0125) {
  const N = Math.ceil(r*2/cell) + 2, g = new Float32Array(N*N).fill(NaN), x0 = cx - r, z0 = cz - r;
  const at = (i, j) => { const k = j*N + i, v = g[k]; return v === v ? v : (g[k] = f(x0 + i*cell, z0 + j*cell)); };
  return (x, z) => { const u = (x - x0)/cell, v = (z - z0)/cell, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= N - 1 || j >= N - 1) return f(x, z); const a = u - i, b = v - j; return (at(i, j)*(1 - a) + at(i + 1, j)*a)*(1 - b) + (at(i, j + 1)*(1 - a) + at(i + 1, j + 1)*a)*b; };
}

// 이미 놓인 천을 높이 지도로 바꾼다. 그 위에 다른 천을 겹칠 때 SOLID.terrain 에 넣는다
export function heightOf(cloth, base = () => -1, cell = 0.02) {
  const { p, nu, nv } = cloth; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let k = 0; k < p.length; k += 3) { x0 = Math.min(x0, p[k]); x1 = Math.max(x1, p[k]); z0 = Math.min(z0, p[k + 2]); z1 = Math.max(z1, p[k + 2]); }
  const W = Math.ceil((x1 - x0)/cell) + 3, H = Math.ceil((z1 - z0)/cell) + 3; let g = new Float32Array(W*H).fill(-1);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = (j*(nu + 1) + i)*3, b = a + 3, c = a + (nu + 1)*3, d = c + 3;
    for (let q = 0; q < 16; q++) { const u = (q % 4)/3, v = (q >> 2)/3, f = (k) => (p[a + k]*(1 - u) + p[b + k]*u)*(1 - v) + (p[c + k]*(1 - u) + p[d + k]*u)*v, m = Math.round((f(2) - z0)/cell + 1)*W + Math.round((f(0) - x0)/cell + 1); g[m] = Math.max(g[m], f(1)); } }
  const t = g.slice(); for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const m = j*W + i; if (g[m] < 0) continue; let s = 0, n = 0; for (const o of [0, 1, -1, W, -W]) if (g[m + o] >= 0) { s += g[m + o]; n++; } t[m] = Math.max(g[m] - 0.006, s/n); } g = t;
  return (x, z) => { const u = (x - x0)/cell + 1, v = (z - z0)/cell + 1, i = Math.floor(u), j = Math.floor(v), b = base(x, z); if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return b;
    const m = j*W + i, a = u - i, c = v - j, q = (g[m]*(1 - a) + g[m + 1]*a)*(1 - c) + (g[m + W]*(1 - a) + g[m + W + 1]*a)*c; return Math.max(b, q); };
}

// 부딪히는 물체. (x, y, z, n) -> 표면까지 거리, n 에 법선을 쓴다
export const SOLID = {
  floor: (h = 0) => (x, y, z, n) => { n[0] = 0; n[1] = 1; n[2] = 0; return y - h; },
  wall: (axis, at, sign) => (x, y, z, n) => { n[0] = axis === 'x' ? sign : 0; n[1] = 0; n[2] = axis === 'z' ? sign : 0; return ((axis === 'x' ? x : z) - at)*sign; },
  // 모서리가 둥근 상자. min/max 는 월드 좌표
  box: (min, max, r = 0.03) => {
    const c = min.map((v, k) => (v + max[k])/2), h = max.map((v, k) => (v - min[k])/2 - r);
    return (x, y, z, n) => {
      const px = x - c[0], py = y - c[1], pz = z - c[2], qx = Math.abs(px) - h[0], qy = Math.abs(py) - h[1], qz = Math.abs(pz) - h[2];
      const mx = Math.max(qx, 0), my = Math.max(qy, 0), mz = Math.max(qz, 0), l = Math.sqrt(mx*mx + my*my + mz*mz);
      if (l > 1e-6) { n[0] = mx/l*Math.sign(px); n[1] = my/l*Math.sign(py); n[2] = mz/l*Math.sign(pz); return l - r; }
      n[0] = n[1] = n[2] = 0; // 안쪽: 가장 가까운 면으로
      if (qx > qy && qx > qz) { n[0] = Math.sign(px); return qx - r; } if (qy > qz) { n[1] = Math.sign(py); return qy - r; } n[2] = Math.sign(pz); return qz - r;
    };
  },
  // 물체의 좌표계(축 a, b)에서 정한 다른 물체. 기울어진 거울, 의자 등받이에 쓴다
  turned: (at, yaw, solid) => {
    const c = Math.cos(yaw), s = Math.sin(yaw), m = [0, 0, 0];
    return (x, y, z, n) => {
      const dx = x - at[0], dz = z - at[2], d = solid(dx*c - dz*s, y - at[1], dx*s + dz*c, m);
      n[0] = m[0]*c + m[2]*s; n[1] = m[1]; n[2] = -m[0]*s + m[2]*c; return d;
    };
  },
  ball: (c, r, sq = [1, 1, 1]) => (x, y, z, n) => { // 눌린 공(근사)
    const dx = (x - c[0])/sq[0], dy = (y - c[1])/sq[1], dz = (z - c[2])/sq[2], l = Math.sqrt(dx*dx + dy*dy + dz*dz) || 1e-6;
    const gx = dx/sq[0], gy = dy/sq[1], gz = dz/sq[2], g = Math.sqrt(gx*gx + gy*gy + gz*gz) || 1e-6;
    n[0] = gx/g; n[1] = gy/g; n[2] = gz/g; return (l - r)*Math.min(sq[0], sq[1], sq[2]);
  },
  // 울퉁불퉁한 바닥. h(x, z) 는 높이. 천 밑에 깔아 주름과 부피를 만든다
  terrain: (h, e = 0.012) => (x, y, z, n) => {
    const y0 = h(x, z); if (y - y0 > 0.08) return y - y0;
    const gx = (h(x + e, z) - h(x - e, z))/(2*e), gz = (h(x, z + e) - h(x, z - e))/(2*e), l = Math.hypot(gx, 1, gz);
    n[0] = -gx/l; n[1] = 1/l; n[2] = -gz/l; return (y - y0)/l;
  },
  // 위가 둥근 판(전신 거울). 판은 yz 평면, 두께는 x
  arch: (c, hw, y0, y1, ht) => (x, y, z, n) => {
    const px = x - c[0], pz = z - c[1], yc = y1 - hw; let d2, ny = 0, nz = 0;
    if (y > yc) { const l = Math.hypot(pz, y - yc) || 1e-6; d2 = l - hw; ny = (y - yc)/l; nz = pz/l; }
    else { const a = Math.abs(pz) - hw, b = y0 - y; if (a > b) { d2 = a; nz = Math.sign(pz); } else { d2 = b; ny = -1; } }
    const e = Math.abs(px) - ht;
    if (d2 > 0 && e > 0) { const l = Math.hypot(d2, e); n[0] = e/l*Math.sign(px); n[1] = ny*d2/l; n[2] = nz*d2/l; return l; }
    if (e > d2) { n[0] = Math.sign(px); n[1] = n[2] = 0; return e; } n[0] = 0; n[1] = ny; n[2] = nz; return d2;
  },
};

/* ------------------------------------------------------------------ 재질에 얹는 때와 먼지 */

// uGrime: 얼룩 세기, uDust: 윗면에 앉은 먼지, uWear: 모서리와 윗면의 벗겨짐
function grime(noise, { stain = 0.5, dust = 0, wear = 0, scale = 1 } = {}) {
  return (shader) => {
    Object.assign(shader.uniforms, { uNoise: { value: noise }, uG: { value: { x: stain, y: dust, z: wear, w: scale } } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGPos; varying vec3 vGNor;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvGPos = (modelMatrix*vec4(transformed, 1.0)).xyz; vGNor = mat3(modelMatrix)*objectNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGPos; varying vec3 vGNor; uniform sampler2D uNoise; uniform vec4 uG;')
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      {
        vec3 gp = vGPos*uG.w; vec2 ga = mix(vec2(gp.x + gp.z, gp.y + (gp.x - gp.z)*0.12), vec2(gp.x - gp.z*0.2, gp.z + gp.x*0.2), step(0.72, abs(normalize(vGNor).y)));
        vec4 g1 = texture2D(uNoise, ga*0.9), g2 = texture2D(uNoise, ga*3.7 + 0.31), g3 = texture2D(uNoise, ga*13.0 + 0.77);
        float st = smoothstep(0.42, 0.78, g1.r*0.62 + g2.g*0.38), fine = g3.b*0.6 + g2.a*0.4;
        diffuseColor.rgb *= 1.0 - uG.x*(0.46*st + 0.26*(1.0 - fine));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(1.0, 0.90, 0.74), st*uG.x*0.55);
        float up = clamp(normalize(vGNor).y, 0.0, 1.0);
        float wr = smoothstep(0.60, 0.72, g2.r*0.55 + g3.r*0.45)*uG.z*(0.35 + 0.65*up);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.7 + vec3(0.030, 0.025, 0.018), wr);
        float du = uG.y*up*up*(0.45 + 0.55*g2.b)*(0.7 + 0.3*g3.g);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.235, 0.225, 0.205), clamp(du, 0.0, 0.92));
      }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.97, clamp(uG.y*clamp(normalize(vGNor).y, 0.0, 1.0), 0.0, 1.0)*0.85);`);
  };
}

/* ------------------------------------------------------------------ 키트 */

// 씨앗이 고정된 그림(나뭇결, 직물, 종이, 거미줄)은 세 방이 같은 것을 쓴다
const COMMON = new WeakMap();

export function createKit(ctx, seed = 1) {
  const { THREE, materials } = ctx;
  const rnd = randomOf(seed), own = [], detail = ctx.quality === 'low' ? 0 : ctx.quality === 'high' ? 2 : 1;
  if (!COMMON.has(ctx.materials)) COMMON.set(ctx.materials, {});
  const common = COMMON.get(ctx.materials);
  const V3 = (...a) => new THREE.Vector3(...a);
  const keep = (o) => { own.push(o); return o; };
  const rgb = (r, g, b) => new THREE.Color().setRGB(r, g, b); // 선형 배수
  const tone = (hex) => new THREE.Color(hex);
  // 바탕 무늬의 평균색(선형). dye(바탕, 색) 은 완성된 재질의 평균이 그 색이 되게 하는 배수를 준다
  const MEAN = { woodDark: [0.051, 0.021, 0.011], woodFloor: [0.190, 0.104, 0.058], fabric: [0.195, 0.141, 0.087], paper: [0.402, 0.323, 0.202], plastic: [0.266, 0.220, 0.138], brass: [0.162, 0.084, 0.025], metal: [0.136, 0.122, 0.107] };
  const dye = (base, hex, k = 1.2) => { const c = tone(hex), m = MEAN[base]; return rgb(c.r/m[0]*k, c.g/m[1]*k, c.b/m[2]*k); };

  /* ---------------- 재질 */
  const mats = {};
  // 이름으로 등록. 모든 재질은 정점색을 쓰므로 하나의 재질로 여러 색의 물건을 만든다
  const fine = new Map(); // 재질마다 무늬를 줄이는 배수
  function material(name, base, { grime: g, fine: f, ...params } = {}) {
    fine.set(name, f ?? (base === 'fabric' ? 2.6 : 1));
    const p = { vertexColors: true, ...params };
    if (g !== false) { p.onBeforeCompile = grime(materials.noise, g); p.cacheKey = 'bedkit-grime'; }
    return (mats[name] = materials.variant(base, p));
  }
  function ownMaterial(name, params, g) {
    const m = keep(new THREE.MeshStandardMaterial({ vertexColors: true, ...params })); m.name = name;
    if (g) { m.onBeforeCompile = grime(materials.noise, g); m.customProgramCacheKey = () => 'bedkit-grime'; }
    return (mats[name] = m);
  }
  // 가구용 나뭇결. woodDark 의 얼룩은 밝게 늘리면 위장 무늬처럼 보여서 결만 따로 그린다(결은 u 방향)
  function grainMap() {
    return (common.grain ??= canvasTexture(512, 512, (g, W) => {
      const r = randomOf(77), img = g.createImageData(W, W), d = img.data;
      const col = new Float32Array(W); for (const [n, a] of [[6, 0.05], [22, 0.07], [70, 0.08], [190, 0.07]]) { const k = Array.from({ length: n }, () => r() - 0.5); for (let y = 0; y < W; y++) { const t = y/W*n, i = Math.floor(t), f = t - i, q = f*f*(3 - 2*f); col[y] += a*2*lerp(k[i % n], k[(i + 1) % n], q); } }
      for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
        const a = x/W*6.2832, wob = 7*Math.sin(a + y*0.013) + 4*Math.sin(a*2 + 1.3 + y*0.031), yy = (y + wob + W) % W, i = Math.floor(yy), c = lerp(col[i], col[(i + 1) % W], yy - i);
        const v = clamp(0.80 + c + 0.045*Math.sin(a*3 + y*0.09) + (r() - 0.5)*0.05), o = (y*W + x)*4; d[o] = v*255; d[o + 1] = (v*0.985 - 0.010)*255; d[o + 2] = (v*0.960 - 0.025)*255; d[o + 3] = 255;
      }
      g.putImageData(img, 0, 0); g.lineCap = 'round';
      for (let k = 0; k < 900; k++) { const x = r()*W, y = r()*W, l = r.in(6, 46); g.strokeStyle = `rgba(20,10,4,${r.in(0.05, 0.22)})`; g.lineWidth = r.in(0.5, 1.2); g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y + r.in(-1, 1)); g.stroke(); }
      for (let k = 0; k < 26; k++) { const x = r()*W, y = r()*W, a = r()*6.28, l = r.in(8, 60); g.strokeStyle = `rgba(255,232,196,${r.in(0.06, 0.22)})`; g.lineWidth = r.in(0.5, 1.1); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a)*l*0.5 + r.in(-6, 6), y + Math.sin(a)*l*0.5, x + Math.cos(a)*l, y + Math.sin(a)*l); g.stroke(); }
    }, { repeat: true }));
  }
  const timber = (hex, k = 1.75) => { const c = tone(hex); return { map: grainMap(), color: rgb(c.r*k, c.g*k, c.b*k*1.05) }; };
  // 옷감. fabric 의 바탕색에는 큰 얼룩이 있어 결과 요철만 쓰고 색은 고르게 깐다
  const linen = {
    get map() {
      return (common.weave ??= canvasTexture(256, 256, (g, W) => {
        const r = randomOf(31), img = g.createImageData(W, W), d = img.data, a = Array.from({ length: W }, () => r.in(-0.05, 0.05)), b = Array.from({ length: W }, () => r.in(-0.05, 0.05));
        for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const v = 0.88 + ((x + y) % 2 ? 0.05 : -0.05) + a[x] + b[y] + r.in(-0.03, 0.03), o = (y*W + x)*4; d[o] = d[o + 1] = d[o + 2] = clamp(v)*255; d[o + 3] = 255; }
        g.putImageData(img, 0, 0);
      }, { repeat: true, times: 5 }));
    },
    get color() { return rgb(1.5, 1.5, 1.5); },
  };
  // 가까이서 보는 외투의 모직: 사선으로 짠 올과 섞인 색실, 보풀
  const tweed = () => (common.tweed ??= canvasTexture(256, 256, (g, W) => {
    const r = randomOf(57), img = g.createImageData(W, W), d = img.data;
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const zig = (Math.floor(x/32) % 2 ? x : -x), twill = ((zig + y) % 8 + 8) % 8 < 4 ? 0.10 : -0.10, fleck = r() < 0.05 ? r.in(0.10, 0.34) : 0, v = 0.56 + twill + r.in(-0.13, 0.13) + fleck, o = (y*W + x)*4;
      d[o] = clamp(v*1.02)*255; d[o + 1] = clamp(v)*255; d[o + 2] = clamp(v*0.96)*255; d[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }, { repeat: true, times: 6 }));
  const D = THREE.DoubleSide;
  // 기본 묶음. 방에서 material() 로 다시 정하면 그 값이 우선한다
  const BASE = {
    wood: () => material('wood', 'woodDark', { ...timber(0x80602f), roughness: 0.80, grime: { stain: 0.45, wear: 0.10 } }),
    woodRed: () => material('woodRed', 'woodDark', { ...timber(0x613f22), roughness: 0.62, grime: { stain: 0.50, wear: 0.07 } }),
    woodDeep: () => material('woodDeep', 'woodDark', { ...timber(0x3b281c), roughness: 0.95, grime: { stain: 0.45, wear: 0.08 } }),
    ply: () => material('ply', 'woodDark', { ...timber(0xa87c50), roughness: 0.70, grime: { stain: 0.35, wear: 0 } }),
    sheet: () => material('sheet', 'fabric', { ...linen, side: D, normalScale: new THREE.Vector2(0.35, 0.35), grime: { stain: 0.30 } }),
    cloth: () => material('cloth', 'fabric', { ...linen, side: D, grime: { stain: 0.45 } }),
    wool: () => ownMaterial('wool', { map: tweed(), bumpMap: tweed(), bumpScale: 1.3, color: rgb(2.7, 2.7, 2.7), roughness: 0.96, side: D }, { stain: 0.35 }),
    nylon: () => ownMaterial('nylon', { map: linen.map, bumpMap: tweed(), bumpScale: 0.25, color: rgb(1.15, 1.17, 1.20), roughness: 0.68, side: D }, { stain: 0.35 }),
    metal: () => material('metal', 'metal', { roughness: 0.9, grime: { stain: 0.4 } }),
    black: () => material('black', 'metalDark', { grime: { stain: 0.3 } }),
    brass: () => material('brass', 'brass', { color: dye('brass', 0xa08250), envMapIntensity: 1.6, grime: { stain: 0.35 } }),
    plastic: () => material('plastic', 'plastic', { color: dye('plastic', 0xffffff), grime: { stain: 0.4 } }),
    paper: () => material('paper', 'paper', { color: dye('paper', 0xffffff), side: D, grime: { stain: 0.3 } }),
    rubber: () => material('rubber', 'rubber', { side: D, grime: false }),
    page: () => ownMaterial('page', { map: pageTexture(), roughness: 0.93, side: D }, { stain: 0.34 }),
    shiny: () => ownMaterial('shiny', { roughness: 0.38, side: D }, { stain: 0.25 }),
    matte: () => ownMaterial('matte', { roughness: 0.94, side: D }, { stain: 0.35 }),
  };
  const mat = (name) => mats[name] || (BASE[name] ? BASE[name]() : (mats[name] = materials[name]));

  /* ---------------- 도형 */

  function finish(g, uvScale = null) {
    if (uvScale) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i)*uvScale[0], u.getY(i)*uvScale[1]); }
    return g;
  }

  // 양면 재질이라도 앞면이 빛을 보게 해야 그림자가 자기 몸에 지지 않는다. 평균 법선이 (x, y, z) 쪽을 보게 뒤집는다
  function facing(g, x, y, z) {
    const n = g.attributes.normal, i = g.index.array; let d = 0; for (let k = 0; k < n.count; k++) d += n.getX(k)*x + n.getY(k)*y + n.getZ(k)*z;
    if (d < 0) { for (let k = 0; k < i.length; k += 3) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; } g.computeVertexNormals(); }
    return g;
  }

  // 모서리를 살짝 깎은 상자. 원점은 가운데. 결은 긴 변을 따라간다
  function rbox(w, h, d, r = 0.004, { off = rnd.in(0, 3), grain = true } = {}) {
    r = Math.min(r, w*0.49, h*0.49, d*0.49);
    const H = [w/2, h/2, d/2], P = [], N = [], U = [], I = [], id = {};
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const p = [0, 0, 0], n = [0, 0, 0], A = (ax + 1) % 3, B = (ax + 2) % 3;
      p[ax] = s*H[ax]; p[A] = a*(H[A] - r); p[B] = b*(H[B] - r); n[ax] = s;
      const key = [0, 0, 0]; key[ax] = s; key[A] = a; key[B] = b; id[`${ax}|${key}`] = P.length/3;
      let su = A, sv = B; if (grain ? H[B] > H[A] : false) [su, sv] = [B, A];
      P.push(...p); N.push(...n); U.push(p[su] + off + ax*0.31, p[sv] + off*0.37 + s*0.17);
    }
    const tri = (i, j, k, nx, ny, nz) => {
      const e = [P[j*3] - P[i*3], P[j*3 + 1] - P[i*3 + 1], P[j*3 + 2] - P[i*3 + 2]], f = [P[k*3] - P[i*3], P[k*3 + 1] - P[i*3 + 1], P[k*3 + 2] - P[i*3 + 2]];
      const c = (e[1]*f[2] - e[2]*f[1])*nx + (e[2]*f[0] - e[0]*f[2])*ny + (e[0]*f[1] - e[1]*f[0])*nz;
      if (c >= 0) I.push(i, j, k); else I.push(i, k, j);
    };
    const K = (ax, v) => id[`${ax}|${v}`];
    for (let ax = 0; ax < 3; ax++) for (const s of [-1, 1]) {
      const A = (ax + 1) % 3, B = (ax + 2) % 3, v = (a, b) => { const k = [0, 0, 0]; k[ax] = s; k[A] = a; k[B] = b; return K(ax, k); }, n = [0, 0, 0]; n[ax] = s;
      tri(v(-1, -1), v(1, -1), v(1, 1), ...n); tri(v(-1, -1), v(1, 1), v(-1, 1), ...n);
    }
    for (let ax = 0; ax < 3; ax++) { // ax 를 따라가는 모서리
      const A = (ax + 1) % 3, B = (ax + 2) % 3;
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        const v = (f, s) => { const k = [0, 0, 0]; k[ax] = s; k[A] = a; k[B] = b; return K(f, k); }, n = [0, 0, 0]; n[A] = a; n[B] = b;
        tri(v(A, -1), v(A, 1), v(B, 1), ...n); tri(v(A, -1), v(B, 1), v(B, -1), ...n);
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(K(0, [x, y, z]), K(1, [x, y, z]), K(2, [x, y, z]), x, y, z);
    return geometry(P, N, U, I);
  }

  function geometry(P, N, U, I, C) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); if (N) g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (C) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(I); if (!N) g.computeVertexNormals();
    return g;
  }

  // 격자면. f(u, v) -> [x, y, z]. closeU 면 u 방향 이음매의 법선을 잇는다
  function surface(nu, nv, f, { uv = null, closeU = false, color = null } = {}) {
    const P = [], U = [], I = [], C = color ? [] : null, row = nu + 1;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i/nu, v = j/nv, p = f(u, v); P.push(p[0], p[1], p[2]);
      const t = uv ? uv(u, v, p) : [u, v]; U.push(t[0], t[1]);
      if (C) { const c = color(u, v, p); if (typeof c === 'number') C.push(c, c, c); else C.push(c.r ?? c[0], c.g ?? c[1], c.b ?? c[2]); }
      if (i < nu && j < nv) { const a = j*row + i; I.push(a, a + 1, a + row + 1, a, a + row + 1, a + row); }
    }
    const g = geometry(P, null, U, I, C);
    if (closeU) {
      const n = g.attributes.normal;
      for (let j = 0; j <= nv; j++) { const a = j*row, b = a + nu, x = n.getX(a) + n.getX(b), y = n.getY(a) + n.getY(b), z = n.getZ(a) + n.getZ(b), l = Math.hypot(x, y, z) || 1; n.setXYZ(a, x/l, y/l, z/l); n.setXYZ(b, x/l, y/l, z/l); }
    }
    return g;
  }

  // 위치가 같은 점들의 법선을 합친다
  function weld(g) {
    g.computeVertexNormals(); const p = g.attributes.position, n = g.attributes.normal, m = new Map();
    for (let i = 0; i < p.count; i++) {
      const k = `${Math.round(p.getX(i)*2e4)},${Math.round(p.getY(i)*2e4)},${Math.round(p.getZ(i)*2e4)}`, e = m.get(k) || [0, 0, 0, []];
      e[0] += n.getX(i); e[1] += n.getY(i); e[2] += n.getZ(i); e[3].push(i); m.set(k, e);
    }
    for (const e of m.values()) { const l = Math.hypot(e[0], e[1], e[2]) || 1; for (const i of e[3]) n.setXYZ(i, e[0]/l, e[1]/l, e[2]/l); }
    return g;
  }

  // 폭신한 상자(매트리스, 가방 몸통). bump(p, n) 만큼 밖으로 부풀린다
  function softBox(w, h, d, r, step = 0.05, bump = null) {
    const g = new THREE.BoxGeometry(w, h, d, Math.max(2, Math.round(w/step)), Math.max(2, Math.round(h/step)), Math.max(2, Math.round(d/step)));
    const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, H = [w/2 - r, h/2 - r, d/2 - r];
    for (let i = 0; i < p.count; i++) {
      // 모서리 쪽 격자를 둥근 부분에 골고루 나눠 준다
      const q = [p.getX(i), p.getY(i), p.getZ(i)], fn = [n.getX(i), n.getY(i), n.getZ(i)];
      const c = q.map((v, k) => clamp(v, -H[k], H[k])), e = q.map((v, k) => v - c[k]); let l = Math.hypot(...e);
      if (l < 1e-6) { e[0] = fn[0]; e[1] = fn[1]; e[2] = fn[2]; l = 1; }
      const o = e.map((v) => v/l), b = r + (bump ? bump(q, o) : 0);
      p.setXYZ(i, c[0] + o[0]*b, c[1] + o[1]*b, c[2] + o[2]*b);
      const ax = Math.abs(fn[0]) > 0.5 ? [2, 1] : Math.abs(fn[1]) > 0.5 ? [0, 2] : [0, 1]; u.setXY(i, q[ax[0]], q[ax[1]]);
    }
    return weld(g);
  }

  // 회전체. pts: [[반지름, 높이], ...]
  function lathe(pts, seg = 20) {
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-4), y)), detail ? seg : Math.ceil(seg*0.6));
    const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, u.getX(i)*0.4, p.getY(i));
    return g;
  }
  const cyl = (r0, r1, h, seg = 14, open = false) => finish(new THREE.CylinderGeometry(r1, r0, h, detail ? seg : Math.ceil(seg*0.7), 1, open), [0.2, h]);
  function tube(pts, r, { seg = pts.length*6, sides = 7, tension = 0.5, closed = false } = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V3(...p))), closed, 'catmullrom', tension);
    return finish(new THREE.TubeGeometry(c, detail ? seg : Math.ceil(seg*0.6), r, detail ? sides : 5, closed), [c.getLength(), r*6]);
  }
  function extrude(shape, depth, bevel = 0.002, curve = 10) {
    return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: detail ? curve : 5 });
  }
  // 단면을 이어 붙인 통(소매, 옷, 다리). rings: [{ c: [x,y,z], a: [축], b: [축], n: 지수 }]
  function loft(rings, nu = 20, { sub = 4, bump = null, cap = false, color = null } = {}) {
    const n = rings.length - 1, nv = n*sub;
    const cr = (a, b, c, d, t) => 0.5*(2*b + (c - a)*t + (2*a - 5*b + 4*c - d)*t*t + (3*b - a - 3*c + d)*t*t*t);
    const at = (v) => {
      const x = Math.min(v*n, n - 1e-6), k = Math.floor(x), t = x - k, R = (i) => rings[clamp(i, 0, n)], o = {};
      for (const key of ['c', 'a', 'b']) o[key] = [0, 1, 2].map((q) => cr(R(k - 1)[key][q], R(k)[key][q], R(k + 1)[key][q], R(k + 2)[key][q], t));
      o.n = lerp(R(k).n ?? 1, R(k + 1).n ?? 1, t); return o;
    };
    const cache = []; for (let j = 0; j <= nv; j++) cache.push(at(j/nv));
    let run = 0; const vlen = cache.map((o, j) => (j ? (run += Math.hypot(...o.c.map((v, q) => v - cache[j - 1].c[q]))) : 0));
    const g = surface(nu, nv, (u, v) => {
      const o = cache[Math.round(v*nv)], an = u*Math.PI*2, e = 1/o.n, cs = Math.cos(an), sn = Math.sin(an);
      const x = Math.sign(cs)*Math.abs(cs)**e, y = Math.sign(sn)*Math.abs(sn)**e, k = 1 + (bump ? bump(u, v, an) : 0);
      return [0, 1, 2].map((q) => o.c[q] + (o.a[q]*x + o.b[q]*y)*k);
    }, { closeU: true, uv: (u, v) => [u*0.8, vlen[Math.round(v*nv)]], color });
    if (!cap) return g;
    const caps = [g]; // 양 끝을 막는다
    for (const [j, s] of [[0, 1], [nv, -1]]) {
      const p = g.attributes.position, P = [...cache[j].c], U = [0, 0], I = [];
      for (let i = 0; i <= nu; i++) { const k = j*(nu + 1) + i; P.push(p.getX(k), p.getY(k), p.getZ(k)); U.push(i/nu, 0.05); if (i < nu) I.push(0, s > 0 ? i + 2 : i + 1, s > 0 ? i + 1 : i + 2); }
      caps.push(geometry(P, null, U, I));
    }
    return merge(caps);
  }

  function merge(list) {
    let nv = 0, ni = 0; const any = list.some((g) => g.attributes.color);
    for (const g of list) { nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const P = new Float32Array(nv*3), N = new Float32Array(nv*3), U = new Float32Array(nv*2), C = any ? new Float32Array(nv*3).fill(1) : null, I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let v = 0, k = 0;
    for (const g of list) {
      P.set(g.attributes.position.array, v*3); N.set(g.attributes.normal.array, v*3); U.set(g.attributes.uv.array, v*2); if (C && g.attributes.color) C.set(g.attributes.color.array, v*3);
      if (g.index) for (let i = 0; i < g.index.count; i++) I[k++] = g.index.array[i] + v; else for (let i = 0; i < g.attributes.position.count; i++) I[k++] = i + v;
      v += g.attributes.position.count; g.dispose();
    }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(P, 3)); o.setAttribute('normal', new THREE.BufferAttribute(N, 3)); o.setAttribute('uv', new THREE.BufferAttribute(U, 2));
    if (C) o.setAttribute('color', new THREE.BufferAttribute(C, 3)); o.setIndex(new THREE.BufferAttribute(I, 1));
    return o;
  }

  /* ---------------- 묶음: 재질마다 하나의 메시로 합친다 */
  const M4 = THREE.Matrix4, E = new THREE.Euler(), Q = new THREE.Quaternion(), WHITE = new THREE.Color(1, 1, 1);
  function matrix({ at = [0, 0, 0], rot = [0, 0, 0], scale = 1, order = 'YXZ' } = {}) {
    E.set(rot[0], rot[1], rot[2], order); Q.setFromEuler(E);
    return new M4().compose(V3(...at), Q.clone(), typeof scale === 'number' ? V3(scale, scale, scale) : V3(...scale));
  }
  class Batch {
    constructor(parent = null) { this.lists = parent ? parent.lists : new Map(); this.stack = parent ? [...parent.stack] : []; }
    // 안쪽 좌표계로 옮긴 묶음. 가구를 원점에서 만들고 방에 놓을 때 쓴다
    inside(place) { const b = new Batch(this); b.stack.push(place.isMatrix4 ? place : matrix(place)); return b; }
    add(g, name, { color = null, shade = null, ...place } = {}) {
      if (Array.isArray(g)) { g.forEach((x) => this.add(x, name, { color, shade, ...place })); return this; }
      const m = matrix(place); for (let i = this.stack.length - 1; i >= 0; i--) m.premultiply(this.stack[i]);
      const p = g.attributes.position, has = g.attributes.color, c = color ? (color.isColor ? color : tone(color)) : WHITE;
      if (!has) g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count*3).fill(1), 3));
      const col = g.attributes.color;
      if (color || shade) for (let i = 0; i < p.count; i++) { const k = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1; col.setXYZ(i, col.getX(i)*c.r*k, col.getY(i)*c.g*k, col.getZ(i)*c.b*k); }
      g.applyMatrix4(m); if (m.determinant() < 0 && g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
      if (!this.lists.has(name)) this.lists.set(name, []); this.lists.get(name).push(g);
      return this;
    }
    build({ cast = true, receive = true, name = 'batch' } = {}) {
      const o = new THREE.Group(); o.name = name;
      for (const [key, list] of this.lists) {
        const mt = mat(key), m = new THREE.Mesh(merge(list), mt), fk = fine.get(key) ?? 1; if (fk !== 1) { const u = m.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i)*fk, u.getY(i)*fk); } m.castShadow = cast; m.receiveShadow = receive; m.name = `${name}_${key}`; o.add(m);
      }
      this.lists.clear();
      return o;
    }
  }
  const batch = () => new Batch();

  /* ---------------- 천 */

  // 시뮬레이션 격자를 부드럽게 늘려 도형으로. k: 배율, puff(u, v) 만큼 법선 방향으로 부풀린다
  function clothGeometry(cloth, { k = 2, puff = null, color = null, uv = [1, 1], shade = null } = {}) {
    if (!detail) k = Math.max(1, k - 1);
    const { nu, nv, w, h } = cloth, NU = nu*k, NV = nv*k, row = NU + 1;
    const g = surface(NU, NV, () => [0, 0, 0], { uv: (u, v) => [u*w*uv[0], v*h*uv[1]], color: color ? (u, v) => color(u, v) : null });
    const cr = (t) => [-0.5*t + t*t - 0.5*t*t*t, 1 - 2.5*t*t + 1.5*t*t*t, 0.5*t + 2*t*t - 1.5*t*t*t, -0.5*t*t + 0.5*t*t*t];
    const W = []; for (let i = 0; i < k; i++) W.push(cr(i/k));
    const P = g.attributes.position, tmp = new Float32Array((nv + 1)*(NU + 1)*3), a = P.array;
    g.userData.sync = (flat = false) => {
      const p = cloth.p, R = nu + 1;
      for (let j = 0; j <= nv; j++) for (let i = 0; i <= NU; i++) {
        const c = Math.min(Math.floor(i/k), nu - 1), w4 = i === NU ? [0, 0, 1, 0] : W[i - c*k], o = (j*row + i)*3;
        for (let q = 0; q < 3; q++) { let s = 0; for (let m = 0; m < 4; m++) s += w4[m]*p[(j*R + clamp(c + m - 1, 0, nu))*3 + q]; tmp[o + q] = s; }
      }
      for (let j = 0; j <= NV; j++) { const c = Math.min(Math.floor(j/k), nv - 1), w4 = j === NV ? [0, 0, 1, 0] : W[j - c*k];
        for (let i = 0; i <= NU; i++) { const o = (j*row + i)*3; for (let q = 0; q < 3; q++) { let s = 0; for (let m = 0; m < 4; m++) s += w4[m]*tmp[(clamp(c + m - 1, 0, nv)*row + i)*3 + q]; a[o + q] = s; } } }
      g.computeVertexNormals();
      if (puff && !flat) { const n = g.attributes.normal; for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) { const o = j*row + i, f = puff(i/NU, j/NV, a[o*3], a[o*3 + 1], a[o*3 + 2]); a[o*3] += n.getX(o)*f; a[o*3 + 1] += n.getY(o)*f; a[o*3 + 2] += n.getZ(o)*f; } g.computeVertexNormals(); }
      P.needsUpdate = g.attributes.normal.needsUpdate = true;
    };
    g.userData.sync(true); facing(g, 0, 1, 0);
    if (shade) { const c = new Float32Array(P.count*3); for (let i = 0; i < P.count; i++) c[i*3] = c[i*3 + 1] = c[i*3 + 2] = shade(a[i*3], a[i*3 + 1], a[i*3 + 2]); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    if (puff) g.userData.sync(); return g;
  }
  // 천에 얹는 잔주름. 방 좌표로 정해서, 겹쳐 놓은 천들이 같은 모양으로 물결쳐 서로 뚫지 않는다. f 는 주름 간격
  function crumple(seedNo, { amp = 0.018, yaw = 0.5, f = 1, shade = 0.42 } = {}) {
    const c = Math.cos(yaw), s = Math.sin(yaw), field = (x, y, z) => {
      const q = z + y, a = (x*c + q*s)*f, b = (q*c - x*s)*f, wa = 0.55*noise3(a*2.1, b*2.1, seedNo), wb = 0.55*noise3(a*2.1, b*2.1, seedNo + 4);
      const r1 = ridge3(a*5.2 + wa*2.6, b*1.7 + wb, seedNo + 7), r2 = ridge3(a*3.1 - b*4.4 + wb*2.2, b*2.2 + a + wa, seedNo + 15), r3 = ridge3(a*13 + wa*5, b*6 + wb*3, seedNo + 23), m = clamp(0.62 + 0.9*noise3(a*1.5, b*1.5, seedNo + 31), 0.12, 1.15);
      return m*(0.62*Math.max(0, r1 - 0.45)**1.5*2.4 + 0.50*Math.max(0, r2 - 0.5)**1.5*2.6) + 0.10*r3; };
    return { field, puff: (u, v, x, y, z) => amp*field(x, y, z), shade: (x, y, z) => 1 - shade*(1 - clamp(field(x, y, z)*1.9, 0, 1)) };
  }
  const cells = (n) => Math.max(6, Math.round(n*(detail ? 1 : 0.62)));

  // 천 밑에 깔리는 가상의 주름. 가운데가 높고 가장자리는 바닥에 닿는다
  const folds = ({ at, rx, rz, h, yaw = 0, seedNo = 0, f = 1 }) => {
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return gridded((x, z) => {
      const dx = x - at[0], dz = z - at[2], a = (dx*c - dz*s)/rx, b = (dx*s + dz*c)/rz, r = Math.sqrt(a*a + b*b) + 0.22*noise3(a*1.6, b*1.6, seedNo); if (r >= 1) return at[1];
      const u = a*1.5*f + 0.9*noise3(a*1.4, b*1.4, seedNo + 5), w = b*1.5*f + 0.9*noise3(a*1.4, b*1.4, seedNo + 9), cr = 1 - Math.abs(noise3(u*1.5, w*0.75, seedNo + 2))*2.1, m = 1 - Math.abs(noise3(u*0.8, w*1.8, seedNo + 13))*2.1;
      return at[1] + h*smooth(1, 0.45, r)*(0.30 + 0.55*Math.max(0, cr)**1.4 + 0.35*Math.max(0, m)**1.4);
    }, at[0], at[2], Math.hypot(rx, rz)*1.35);
  };

  // 바닥이나 가구 위에 아무렇게나 떨어진 옷/천. squeeze 가 작을수록 뭉치고 mound 가 클수록 높다
  function heap({ w, h, at, yaw = 0, squeeze = 0.6, lift = 0.10, mound = 0.075, solids = [SOLID.floor(0.004)], seedNo = rnd.in(0, 90), n = 22, steps = 80, k = 3, friction = 0.8, bend = 0.10, amp = 0.020 }) {
    const c = Math.cos(yaw), s = Math.sin(yaw), nu = cells(n*Math.sqrt(w/h)), nv = cells(n*Math.sqrt(h/w));
    const under = mound > 0 ? [SOLID.terrain(folds({ at: [at[0], at[1] - 0.02, at[2]], rx: w*squeeze*0.58, rz: h*squeeze*0.58, h: mound*1.35, yaw, seedNo, f: 1.45 }))] : [];
    const cloth = new Cloth({ nu, nv, w, h, solids: [...solids, ...under], friction, bend, gap: 0.006, place: (u, v) => {
      const x = (u - 0.5)*w*squeeze + 0.12*w*noise3(u*3.1, v*3.1, seedNo), z = (v - 0.5)*h*squeeze + 0.12*h*noise3(u*3.1, v*3.1, seedNo + 7);
      return [at[0] + x*c + z*s, at[1] + mound + 0.03 + lift*(0.5 + 0.5*noise3(u*5.2, v*5.2, seedNo + 3)) + 0.04*noise3(u*11, v*11, seedNo + 5), at[2] - x*s + z*c];
    } });
    cloth.run(detail ? steps : Math.round(steps*0.6), 5);
    return clothGeometry(cloth, { k, ...crumple(seedNo, { amp, yaw: yaw + 0.8, f: 1.7, shade: 0.42 }) });
  }

  // 주름 잡힌 커튼. 원점은 위 가운데, 폭은 z, 앞은 +x
  function curtain({ w, h, folds, depth = 0.045, seedNo = 0, pinch = true, bottom = 0.02, spread = 1, deep = 0.42, dirt = 1 }) {
    const nu = Math.round(folds*(detail ? 12 : 7)), nv = detail ? 34 : 18;
    return facing(surface(nu, nv, (u, v) => {
      const drop = v*h, wob = 0.32*noise3(u*folds*0.8, v*1.3, seedNo) + 0.14*noise3(u*folds*1.7, v*3.0, seedNo + 4), ph = (u*folds + wob*smooth(0.02, 0.35, v))*Math.PI*2;
      const top = pinch ? smooth(0, 0.07, v) : 1, amp = depth*(0.40 + 0.60*top)*(0.75 + 0.45*noise3(u*folds*0.5, 0.3, seedNo + 9))*(1 - 0.18*v);
      const sharp = Math.sin(ph), x = amp*(sharp + 0.22*Math.sin(ph*2 + 0.6)) + 0.012*noise3(u*5, v*4, seedNo + 2)*v;
      const z = (u - 0.5)*w*lerp(1, spread, v) + 0.012*Math.cos(ph)*top + 0.018*noise3(u*3, v*2.2, seedNo + 6)*v;
      return [x, -drop - bottom*Math.sin(u*9 + seedNo)*v*0.5 - (pinch ? 0.012*(1 - top)*(0.5 + 0.5*sharp) : 0), z];
    }, { uv: (u, v) => [u*w*1.7, v*h], color: (u, v) => { const s = Math.sin((u*folds + 0.32*noise3(u*folds*0.8, v*1.3, seedNo)*smooth(0.02, 0.35, v))*Math.PI*2); const blot = smooth(0.05, 0.55, noise3(u*w*3.2 + seedNo, v*h*1.3, 5)*0.7 + noise3(u*w*11, v*h*2.4 + seedNo, 8)*0.5), run = smooth(0.15, 0.7, noise3(u*w*17, v*0.9, seedNo + 11)); return (deep + (1 - deep)*smooth(-1, 0.4, s))*(1 - 0.34*blot*dirt)*(1 - 0.22*run*dirt); } }), 1, 0, 0);
  }

  // 베개. 원점은 바닥 가운데, 길이는 z
  function pillow(w, d, t, seedNo = 0) {
    const n = detail ? 22 : 14, side = (up) => surface(n, n, (u, v) => {
      const x = u*2 - 1, y = v*2 - 1, e = (1 - Math.abs(x)**3.2)**0.55*(1 - Math.abs(y)**3.2)**0.55, pull = 1 - 0.055*(1 - Math.abs(x*y))*(Math.abs(x)**6 + Math.abs(y)**6);
      const wr = 0.020*ridge3(x*2.2 + y*3.5, y*1.4 - x, seedNo)*e + 0.010*ridge3(x*5.2 - y*3.1, y*3.4 + x, seedNo + 8)*e + 0.016*noise3(x*1.4, y*1.6, seedNo + 3)*e;
      return [x*d/2*pull*0.99, up ? 0.35*t + e*t*0.62*(1 - 0.25*Math.exp(-(x*x + y*y)*3)) + wr : 0.35*t - e*t*0.33, y*w/2*pull];
    }, { uv: (u, v) => [u*d, v*w] });
    const flip = (g) => { const q = g.index.array; for (let k = 0; k < q.length; k += 3) { const z = q[k + 1]; q[k + 1] = q[k + 2]; q[k + 2] = z; } g.computeVertexNormals(); return g; };
    let a = side(true), b = flip(side(false)); const n0 = a.attributes.normal;
    if (n0.getY(n0.count >> 1) < 0) { a = flip(a); b = flip(b); } // 윗면이 위를 보게
    return merge([a, b]);
  }

  /* ---------------- 그림: 종이와 글 */

  function canvasTexture(w, h, draw, { srgb = true, repeat = false, times = 1 } = {}) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = keep(new THREE.CanvasTexture(c)); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = detail ? 4 : 2; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(times);
    return t;
  }

  // 종이 여섯 장이 한 그림에 들어 있다: 0 백지, 1 인쇄물, 2 손글씨, 3 표, 4 편지, 5 줄 노트
  function pageTexture() {
    const r = randomOf(77);
    return (common.pages ??= canvasTexture(detail ? 1152 : 576, detail ? 1024 : 512, (g, W, H) => {
      const cw = W/3, ch = H/2, S = cw/384;
      const ink = (a) => `rgba(38,34,30,${a})`;
      const scribble = (x, y, w, size, a) => { // 읽을 수 없는 손글씨 한 줄
        g.strokeStyle = ink(a); g.lineWidth = 1.5*S; g.lineCap = 'round'; g.beginPath(); let p = x;
        while (p < x + w) { const l = r.in(0.5, 1.4)*size; if (r() < 0.16) { p += size*1.1; continue; } g.moveTo(p, y - r.in(0, 0.8)*size); for (let k = 0; k < 3; k++) g.quadraticCurveTo(p + r()*l, y - r()*size, p + (k + 1)*l/3, y - r.in(-0.15, 0.85)*size); p += l + size*0.28; }
        g.stroke();
      };
      for (let k = 0; k < 6; k++) {
        const x0 = (k % 3)*cw, y0 = Math.floor(k/3)*ch; g.save(); g.beginPath(); g.rect(x0, y0, cw, ch); g.clip(); g.translate(x0, y0);
        g.fillStyle = ['#cfc8b6', '#d2ccbd', '#cdc3aa', '#d0cbbd', '#d3cab2', '#cfcaba'][k]; g.fillRect(0, 0, cw, ch);
        for (let q = 0; q < 14; q++) { const x = r()*cw, y = r()*ch, R = r.in(20, 130)*S, gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, `rgba(120,92,48,${r.in(0.02, 0.10)})`); gr.addColorStop(1, 'rgba(120,92,48,0)'); g.fillStyle = gr; g.fillRect(0, 0, cw, ch); }
        g.fillStyle = 'rgba(90,70,40,.10)'; g.fillRect(0, 0, cw, 5*S); g.fillRect(0, ch - 5*S, cw, 5*S); g.fillRect(0, 0, 4*S, ch); g.fillRect(cw - 4*S, 0, 4*S, ch);
        const m = 40*S;
        if (k === 1) for (let y = m*1.6; y < ch - m; y += 13*S) { if (r() < 0.12) continue; let x = m; const e = cw - m - (r() < 0.2 ? r()*cw*0.5 : 0); g.fillStyle = ink(0.55); while (x < e) { const l = r.in(5, 24)*S; g.fillRect(x, y, Math.min(l, e - x), 4.2*S); x += l + 4*S; } }
        if (k === 2) for (let y = m*1.4; y < ch - m; y += 27*S) if (r() > 0.1) scribble(m*0.8, y, cw - m*1.8 - r()*cw*0.3, 11*S, 0.72);
        if (k === 3) { // 근무 기록표. 내용은 story/clues.js 의 work_record 와 같다
          const sans = '"Apple SD Gothic Neo", "Noto Sans KR", "Malgun Gothic", "Noto Sans CJK KR", sans-serif', rows = [['시각', '내용', '이름'], ['20:52', '출근', '서연'], ['21:34', '계산대 판매', '서연'], ['22:10', '계산대 판매', '서연'], ['22:12', '영수증 다시 출력', '서연'], ['23:05', '물건 들어옴 확인', '서연'], ['06:03', '퇴근', '서연']];
          g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = ink(0.88); g.font = `600 ${Math.round(cw*0.075)}px ${sans}`; g.fillText('근무 기록표', cw/2, ch*0.085); g.fillStyle = ink(0.6); g.font = `${Math.round(cw*0.036)}px ${sans}`; g.fillText('새벽길 편의점 · 야간', cw/2, ch*0.140);
          const T = ch*0.185, n = 10, rh = (ch*0.80 - T)/n, cx = [cw*0.07, cw*0.29, cw*0.72, cw*0.93]; g.strokeStyle = ink(0.55); g.lineWidth = 1.3*S; g.beginPath();
          for (let y = 0; y <= n; y++) { g.moveTo(cx[0], T + y*rh); g.lineTo(cx[3], T + y*rh); } for (const x of cx) { g.moveTo(x, T); g.lineTo(x, T + n*rh); } g.stroke();
          rows.forEach((row, y) => row.forEach((t, x) => { const hot = row[0] === '22:10'; g.fillStyle = ink(y === 0 ? 0.55 : hot ? 0.98 : 0.72); g.font = `${hot ? 700 : 400} ${Math.round(cw*(y === 0 ? 0.036 : 0.044))}px ${sans}`; g.fillText(t, (cx[x] + cx[x + 1])/2, T + (y + 0.53)*rh); })); g.textAlign = 'start';
          g.strokeStyle = 'rgba(150,36,26,.75)'; g.lineWidth = 2.4*S; g.beginPath(); g.ellipse((cx[0] + cx[1])/2, T + 3.5*rh, cw*0.105, rh*0.56, -0.05, 0, 7); g.stroke(); // 22:10
          for (let y = 0; y < 2; y++) scribble(cx[0], ch*(0.865 + y*0.045), cw*(0.62 - y*0.2), rh*0.36, 0.6);
        }
        if (k === 4) { for (let y = m*2; y < ch*0.66; y += 24*S) scribble(m, y, cw - m*2 - (r() < 0.3 ? r()*cw*0.3 : 0), 10*S, 0.66); for (let q = 0; q < 5; q++) { const x = r.in(m, cw - m), y = r.in(m*2, ch*0.6), R = r.in(8, 20)*S, gr = g.createRadialGradient(x, y, R*0.4, x, y, R); gr.addColorStop(0, 'rgba(60,54,48,.16)'); gr.addColorStop(0.9, 'rgba(60,54,48,.26)'); gr.addColorStop(1, 'rgba(60,54,48,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); } }
        if (k === 5) { g.strokeStyle = 'rgba(70,90,120,.32)'; g.lineWidth = S; g.beginPath(); for (let y = m; y < ch - m*0.4; y += 17*S) { g.moveTo(m*0.5, y); g.lineTo(cw - m*0.5, y); } g.stroke(); for (let y = m; y < ch*0.55; y += 17*S) if (r() > 0.15) scribble(m*0.7, y - 2*S, (cw - m*1.4)*r.in(0.5, 0.95), 8*S, 0.62); }
        g.restore();
      }
    }));
  }

  // 종이 한 장. 원점은 가운데, 바닥에 놓인 상태(y=0). kind: 위의 그림 번호
  function sheet(w = 0.21, d = 0.297, { kind = 0, curl = 0.012, fold = 0, seedNo = rnd.in(0, 99) } = {}) {
    const n = detail ? 7 : 4, cx = kind % 3, cy = 1 - Math.floor(kind/3), e = 0.004;
    return facing(surface(n, n, (u, v) => {
      const x = (u - 0.5)*w, z = (v - 0.5)*d, r = Math.abs(u - 0.5)*2, s = Math.abs(v - 0.5)*2;
      let y = 0.0012 + curl*(0.5 + 0.5*noise3(u*1.8, v*1.8, seedNo))*(0.25 + r*r*0.5 + s*s*0.6);
      if (fold) y += fold*Math.abs(v - 0.5)*d*0.6;
      return [x, y, z];
    }, { uv: (u, v) => [(cx + lerp(e, 1 - e, u))/3, (cy + lerp(1 - e, e, v))/2] }), 0, 1, 0);
  }

  // 구겨진 종이 뭉치. 원점은 바닥에 닿는 점
  function paperBall(r = 0.035) {
    let g = new THREE.IcosahedronGeometry(r, detail ? 6 : 3); const p = g.attributes.position, planes = []; const s = rnd.in(0, 99);
    for (let k = 0; k < 26; k++) { const z = rnd()*2 - 1, a = rnd()*6.283, q = Math.sqrt(1 - z*z); planes.push([Math.cos(a)*q, Math.sin(a)*q, z, rnd.in(0.74, 0.98)]); }
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i)/r, p.getY(i)/r, p.getZ(i)/r]; let k = 1.05; for (const [a, b, c, h] of planes) { const d = v[0]*a + v[1]*b + v[2]*c; if (d > 0.05) k = Math.min(k, h/d); }
      k -= 0.22*Math.max(0, ridge3(v[0]*2.6 + s, v[1]*2.6, v[2]*2.6) - 0.62)/0.38; k -= 0.10*Math.max(0, ridge3(v[0]*5 + s, v[1]*5, v[2]*5) - 0.6)/0.4;
      p.setXYZ(i, v[0]*r*k, v[1]*r*k + r*0.80, v[2]*r*k);
    }
    g.computeVertexNormals(); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, 0.02 + 0.28*u.getX(i), 0.55 + 0.4*u.getY(i));
    const c = new Float32Array(p.count*3); for (let i = 0; i < p.count; i++) { const l = Math.hypot(p.getX(i), p.getY(i) - r*0.8, p.getZ(i))/r; c.fill(0.45 + 0.55*smooth(0.62, 0.95, l), i*3, i*3 + 3); }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  }

  /* ---------------- 소품 */

  // 책. 원점은 바닥 가운데. 눕힌 상태: w 폭(책등 쪽이 -x), t 두께, d 높이
  function book(b, w, t, d, color, place) {
    const o = b.inside(place), c = tone(color), k = 0.0022;
    o.add(rbox(w, k, d, 0.0008), 'matte', { at: [0, k/2, 0], color: c }); o.add(rbox(w, k, d, 0.0008), 'matte', { at: [0, t - k/2, 0], color: c });
    o.add(rbox(k*1.4, t, d, 0.0008), 'matte', { at: [-w/2 + k*0.7, t/2, 0], color: c.clone().multiplyScalar(0.8) });
    o.add(rbox(w - 0.008, t - k*2, d - 0.008, 0.0005), 'paper', { at: [-0.001, t/2, 0], color: 0xb9ac8e });
    if (t > 0.018) o.add(rbox(k*1.5, t*0.55, d*0.34, 0.0003), 'matte', { at: [-w/2 + k*0.55, t/2, d*rnd.in(-0.2, 0.2)], color: c.clone().lerp(tone(0x94866a), 0.30) });
  }
  const BOOKS = [0x4a4336, 0x5c4a35, 0x38423f, 0x5b2a23, 0x6b5a42, 0x2e3a48, 0x7a6b50, 0x44281f, 0x3d4a3a, 0x857a63];
  function bookPile(b, n, place, { w = 0.17, d = 0.235, colors = BOOKS } = {}) {
    const o = b.inside(place); let y = 0;
    for (let i = 0; i < n; i++) { const t = rnd.in(0.016, 0.038), s = rnd.in(0.82, 1.06); book(o, w*s, t, d*s, rnd.pick(colors), { at: [rnd.in(-0.012, 0.012), y, rnd.in(-0.012, 0.012)], rot: [0, rnd.in(-0.22, 0.22), 0] }); y += t; }
    return y;
  }
  // 세워 꽂은 책. 책등이 +z 를 본다. x 로 늘어선다. list: [두께, 높이, 폭, 색, 기울기]
  function stand(b, place, tilt) { // 눕힌 책을 세우는 좌표계: 책등이 +z
    const m = new M4().makeRotationZ(-tilt).multiply(new M4().makeBasis(V3(0, 0, -1), V3(-1, 0, 0), V3(0, 1, 0)));
    return b.inside(matrix(place)).inside(m);
  }
  function bookShelf(b, list, place) {
    const o = b.inside(place); let x = 0;
    for (const [t, h, w, color, tilt = 0] of list) { const s = stand(o, { at: [x + t, h/2 + Math.abs(tilt)*t*0.5, 0] }, tilt); book(s, w, t, h, color, {}); x += t + 0.002; }
    return x;
  }

  function mug(b, place, color = 0xb3a88f) {
    const o = b.inside(place);
    o.add(lathe([[0, 0.002], [0.034, 0.001], [0.038, 0.006], [0.0405, 0.05], [0.0415, 0.092], [0.0405, 0.0945], [0.0385, 0.092], [0.0370, 0.05], [0.034, 0.012], [0, 0.010]], 26), 'shiny', { color });
    o.add(lathe([[0, 0.052], [0.0370, 0.052]], 20), 'shiny', { color: 0x1c120b });
    o.add(tube([[0.038, 0.078, 0], [0.058, 0.080, 0], [0.069, 0.058, 0], [0.060, 0.030, 0], [0.037, 0.024, 0]], 0.0052, { seg: 22, sides: 8 }), 'shiny', { color, scale: [1, 1, 1.35] });
  }
  function pen(b, place, color = 0x23262e, l = 0.14, r = 0.0038) {
    const o = b.inside(place); o.add(cyl(r, r, l*0.86, 8), 'shiny', { color, rot: [0, 0, Math.PI/2], at: [0, r, 0] }); o.add(cyl(r, 0.0008, l*0.10, 8), 'metal', { rot: [0, 0, -Math.PI/2], at: [l*0.48, r, 0] });
  }
  function penCup(b, place, { r = 0.034, h = 0.092, n = 7, color = 0x6d6048 } = {}) {
    const o = b.inside(place); o.add(lathe([[0, 0.002], [r*0.96, 0.001], [r, 0.004], [r, h], [r*0.94, h], [r*0.92, 0.006], [0, 0.006]], 22), 'metal', { color });
    for (let i = 0; i < n; i++) { const a = rnd()*6.28, t = rnd.in(0.10, 0.26), l = rnd.in(0.135, 0.175), m = o.inside({ at: [Math.cos(a)*r*0.35, 0.008, Math.sin(a)*r*0.35], rot: [Math.sin(a)*t, 0, -Math.cos(a)*t], order: 'XYZ' }); m.add(cyl(0.0036, 0.0036, l, 7), 'shiny', { at: [0, l/2, 0], color: rnd.pick([0x7d2f22, 0x2e4052, 0x9a7b3a, 0x2b2b2b, 0x3c5a49, 0xa58a60]) }); m.add(cyl(0.0036, 0.0006, 0.014, 7), 'ply', { at: [0, l + 0.007, 0] }); }
  }

  // 관절 스탠드. foot/elbow/head: 안쪽 좌표. aim: 갓이 향하는 방향. 전구 위치를 돌려준다
  function deskLamp(b, { foot = [0, 0, 0], elbow, head, aim, color = 0x3b3a36, r = 0.078, inner = 0x9b9484, neck = false }) {
    const f = V3(...foot), e = V3(...elbow), h = V3(...head), d = V3(...aim).normalize();
    b.add(lathe([[0, 0], [0.082, 0], [0.086, 0.004], [0.084, 0.016], [0.074, 0.024], [0.016, 0.028], [0.013, 0.05], [0, 0.052]], 30), 'shiny', { at: foot, color });
    const back = h.clone().addScaledVector(d, -0.105);
    if (neck) b.add(tube([f.clone().add(V3(0, 0.03, 0)), e.clone().lerp(f, 0.45), e, back.clone().lerp(e, 0.4).add(V3(0, 0.03, 0)), back], 0.0062, { seg: 40, sides: 8 }), 'shiny', { color });
    else {
      const side = d.clone().cross(V3(0, 1, 0)).normalize(), top = f.clone().add(V3(0, 0.045, 0));
      for (const s of [-1, 1]) { // 나란한 두 가닥
        const o = side.clone().multiplyScalar(0.011*s);
        b.add(tube([top.clone().add(o), e.clone().add(o)], 0.0042, { seg: 2 }), 'shiny', { color }); b.add(tube([e.clone().add(o), back.clone().add(o)], 0.0042, { seg: 2 }), 'shiny', { color });
      }
      const spring = []; for (let k = 0; k <= 60; k++) { const t = k/60, a = k*1.35; spring.push(top.clone().lerp(e, 0.12 + t*0.42).add(V3(Math.cos(a)*0.0055, 0, Math.sin(a)*0.0055))); }
      if (detail) b.add(tube(spring, 0.0011, { seg: 180, sides: 4 }), 'metal');
      for (const p of [top, e, back]) b.add(cyl(0.010, 0.010, 0.036, 12), 'metal', { at: p.toArray(), rot: [Math.PI/2, Math.atan2(side.x, side.z), 0], order: 'YXZ' });
    }
    // 갓: 안쪽은 밝은 칠
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, -1, 0), d), m = new M4().compose(h, q, V3(1, 1, 1)), s = b.inside(m), y0 = -0.030;
    const out = [[0, 0.112], [0.020, 0.112], [0.024, 0.106], [0.026, 0.072], [0.040, 0.060], [r*0.80, 0.022], [r, y0], [r + 0.003, y0 - 0.004]], inn = [[r + 0.003, y0 - 0.004], [r - 0.002, y0], [r*0.77, 0.020], [0.036, 0.056], [0.0, 0.060]];
    s.add(lathe(out, 32), 'shiny', { color }); s.add(lathe(inn, 32), 'shiny', { color: inner });
    if (!neck) for (let k = 0; k < 10; k++) { const a = k/10*6.283; s.add(rbox(0.004, 0.022, 0.0016, 0.0005), 'matte', { at: [Math.cos(a)*0.0262, 0.088, Math.sin(a)*0.0262], rot: [0, -a + Math.PI/2, 0], color: 0x050505 }); }
    return { bulb: h.clone(), aim: d, radius: r, frame: m };
  }
  const BULB = [[0, -0.030], [0.012, -0.0285], [0.0215, -0.020], [0.0255, -0.006], [0.0235, 0.008], [0.015, 0.024], [0.012, 0.034]];

  // 서랍장 딸린 책상. 원점은 바닥, x 폭 w(가운데 0), z 깊이 d, 앞은 +z. 서랍은 drawer 쪽(-1/1)
  function desk(b, { w, d, h = 0.74, drawer = 1, drawers = 3, unit = 0.36, top = 'wood', body = 'wood', leg = 0.055, back = true, color = null, apron = 0.10, panel = false, handle = 'brass', unitBody = body, unitColor = color, backH = 0.34 }) {
    const T = 0.030, ux = drawer*(w/2 - unit/2 - 0.012), y1 = h - T;
    b.add(rbox(w, T, d, 0.005), top, { at: [0, h - T/2, 0], color });
    // 서랍 몸통
    b.add(rbox(unit, y1 - 0.09, d - 0.07, 0.003), unitBody, { at: [ux, 0.09 + (y1 - 0.09)/2, -0.014], color: unitColor });
    for (const s of [-1, 1]) for (const z of [-1, 1]) b.add(rbox(0.045, 0.10, 0.045, 0.003), unitBody, { at: [ux + s*(unit/2 - 0.024), 0.05, z*(d/2 - 0.052)], color: unitColor });
    const H = y1 - 0.09 - 0.02, dh = H/drawers;
    for (let k = 0; k < drawers; k++) {
      const y = y1 - 0.012 - dh*(k + 0.5), z = d/2 - 0.048;
      b.add(rbox(unit - 0.018, dh - 0.008, 0.018, 0.0035), unitBody, { at: [ux, y, z + 0.009], color: unitColor });
      if (handle === 'brass') { b.add(tube([[-0.036, 0, 0], [-0.033, 0.002, 0.016], [0, -0.006, 0.022], [0.033, 0.002, 0.016], [0.036, 0, 0]], 0.0036, { seg: 18, sides: 6 }), 'brass', { at: [ux, y, z + 0.018], scale: [1, 1.6, 1] }); for (const s of [-1, 1]) b.add(cyl(0.008, 0.008, 0.004, 10), 'brass', { at: [ux + s*0.036, y, z + 0.020], rot: [Math.PI/2, 0, 0] }); }
      else if (handle === 'steel') { b.add(rbox(0.11, 0.012, 0.007, 0.003), 'steel', { at: [ux, y, z + 0.036], color: 0x77756f }); for (const s of [-1, 1]) b.add(rbox(0.010, 0.010, 0.020, 0.002), 'steel', { at: [ux + s*0.045, y, z + 0.026], color: 0x77756f }); }
      else b.add(rbox(0.10, 0.018, 0.014, 0.004), unitBody, { at: [ux, y, z + 0.024], color: unitColor });
    }
    // 반대쪽 다리와 앞판
    const lx = -drawer*(w/2 - leg/2 - 0.02), open = w - unit - 0.03, ox = -drawer*(unit/2);
    if (panel) b.add(rbox(0.024, y1, d - 0.05, 0.003), body, { at: [lx, y1/2, 0], color });
    else for (const z of [-1, 1]) b.add(rbox(leg, y1, leg, 0.004), body, { at: [lx, y1/2, z*(d/2 - leg/2 - 0.02)], color });
    if (!panel) b.add(rbox(0.024, 0.045, d - 0.13, 0.003), body, { at: [lx, 0.16, 0], color });
    b.add(rbox(open, apron, 0.02, 0.003), body, { at: [ox, y1 - apron/2, d/2 - 0.045], color });
    if (handle === 'brass') b.add(new THREE.SphereGeometry(0.011, 12, 8), 'brass', { at: [ox, y1 - apron/2, d/2 - 0.024] });
    if (back) b.add(rbox(open, backH, 0.014, 0.002), body, { at: [ox, y1 - backH/2, -d/2 + 0.04], color });
  }

  // 살이 달린 옷장. 원점은 바닥 뒤 가운데, 폭 x, 앞은 +z.
  // 문은 따로 움직이는 두 개의 그룹으로 돌려준다: doors[k].set(각도 0~1)
  function wardrobe(b, { w = 1.1, h = 2.12, d = 0.60, wood = 'woodRed', color = null, slat = 8, brass = true, visible = [-1, 1], rodZ = d*0.50, rodDrop = 0.13, side = 0 }) {
    const T = 0.024, base = 0.285, y1 = h - 0.085, st = 0.065, W = w - 0.03;
    // 옆판: 틀 + 안으로 들어간 판
    const front = color; if (side) color = (front ?? rgb(1, 1, 1)).clone().multiplyScalar(side); // 빛을 등진 옆면이 새까맣게 묻히지 않게 한다
    for (const s of [-1, 1]) {
      const x = s*(W/2 - T/2);
      b.add(rbox(T*0.45, y1 - 0.02, d - 0.02, 0.002), wood, { at: [x - s*T*0.2, y1/2, d/2], color, shade: () => 0.92 });
      if (!visible.includes(s)) continue;
      const ox = s*(W/2 - T*0.35), rail = (y, hh) => b.add(rbox(T, hh, d - st*2 + 0.004, 0.004), wood, { at: [ox, y, d/2], color });
      for (const z of [st/2, d - st/2]) b.add(rbox(T, y1, st, 0.004), wood, { at: [ox, y1/2, z], color });
      rail(y1 - 0.045, 0.09); rail(0.93, 0.075); rail(0.06, 0.12);
      for (const [ya, yb] of [[0.12, 0.8925], [0.9675, y1 - 0.09]]) { // 판 테두리의 가는 몰딩
        for (const z of [st + 0.006, d - st - 0.006]) b.add(rbox(0.010, yb - ya, 0.012, 0.003), wood, { at: [ox - s*0.001, (ya + yb)/2, z], color, shade: () => 0.62 });
        for (const y of [ya + 0.006, yb - 0.006]) b.add(rbox(0.010, 0.012, d - st*2, 0.003), wood, { at: [ox - s*0.001, y, d/2], color, shade: () => 0.62 });
      }
    }
    color = front;
    b.add(rbox(W - T, y1 - 0.06, 0.010, 0.001), wood, { at: [0, y1/2 + 0.03, 0.008], color, shade: () => 0.75 });
    for (const y of [base, y1 - 0.012]) b.add(rbox(W - T, 0.022, d - 0.03, 0.002), wood, { at: [0, y, d/2], color, shade: () => 0.8 });
    // 윗장식
    for (const [o, y, hh] of [[0.012, y1 + 0.012, 0.024], [0.026, y1 + 0.036, 0.026], [0.044, y1 + 0.066, 0.036]]) b.add(rbox(w + o, hh, d + o/2, 0.007), wood, { at: [0, y, d/2 + o/4], color });
    // 받침과 서랍 두 개
    b.add(rbox(W, 0.075, 0.022, 0.004), wood, { at: [0, 0.0375, d - 0.016], color }); b.add(rbox(W, 0.022, 0.026, 0.003), wood, { at: [0, base - 0.004, d - 0.013], color });
    for (const s of [-1, 1]) {
      const cx = s*W/4, dw = W/2 - 0.022; b.add(rbox(dw, base - 0.10, 0.020, 0.005), wood, { at: [cx, 0.083 + (base - 0.10)/2, d - 0.006], color });
      b.add(rbox(dw - 0.07, base - 0.165, 0.010, 0.005), wood, { at: [cx, 0.083 + (base - 0.10)/2, d + 0.006], color });
      pull(b, [cx, 0.083 + (base - 0.10)/2, d + 0.011], true);
    }
    function pull(bb, at, flat) {
      const m = brass ? 'brass' : 'black', o = bb.inside({ at, rot: [0, 0, flat ? 0 : Math.PI/2] });
      o.add(tube([[-0.040, 0, 0], [-0.036, -0.004, 0.018], [0, -0.010, 0.026], [0.036, -0.004, 0.018], [0.040, 0, 0]], 0.0042, { seg: 18, sides: 7 }), m);
      for (const s of [-1, 1]) o.add(lathe([[0, 0.006], [0.006, 0.005], [0.011, 0.001], [0.012, 0]], 12), m, { at: [s*0.040, 0, 0], rot: [Math.PI/2, 0, 0] });
    }
    // 옷걸이 봉
    b.add(cyl(0.013, 0.013, W - T*2, 12), 'metal', { at: [0, y1 - rodDrop, rodZ], rot: [0, 0, Math.PI/2], color: 0x8a8880 });
    // 문: 로컬 원점은 경첩, 문짝은 +x*s 방향
    const dw = W/2 - 0.004, y0 = base + 0.012, dh = y1 - 0.012 - y0, t = 0.024, mid = 0.93 - y0, doors = [];
    for (const s of [-1, 1]) {
      const g = batch(), P = (x, y, z) => [-s*x, y, z], S = 0.044;
      for (const x of [S/2, dw - S/2]) g.add(rbox(S, dh, t, 0.004), wood, { at: P(x, dh/2, 0), color });
      const rail = (y, hh) => g.add(rbox(dw - S*2 + 0.002, hh, t*0.92, 0.004), wood, { at: P(dw/2, y, 0), color });
      rail(0.045, 0.09); rail(mid, 0.075); rail(dh - 0.040, 0.08);
      // 아래 칸은 도드라진 판, 위 칸은 세로 살 (안에서 밖이 보인다)
      const py0 = 0.09, py1 = mid - 0.0375, iw = dw - S*2; g.add(rbox(iw, py1 - py0, 0.010, 0.002), wood, { at: P(dw/2, (py0 + py1)/2, -0.002), color }); g.add(rbox(iw - 0.07, py1 - py0 - 0.07, 0.020, 0.008), wood, { at: P(dw/2, (py0 + py1)/2, 0), color });
      const sy0 = mid + 0.036, sy1 = dh - 0.078, sw = iw/(slat*2 + 1)*0.86;
      for (let k = 0; k < slat; k++) g.add(rbox(sw, sy1 - sy0, t*0.72, 0.003), wood, { at: P(S + iw*(k + 1)/(slat + 1), (sy0 + sy1)/2, 0), color });
      // 살 위쪽의 활 모양 머리
      const hd = new THREE.Shape(), ax0 = S - 0.002, ax1 = dw - S + 0.002, hh = 0.105; hd.moveTo(ax0, sy1 + 0.01); hd.lineTo(ax1, sy1 + 0.01); hd.lineTo(ax1, sy1 - hh);
      for (let q = 0; q <= 14; q++) { const u = q/14, x = ax1 + (ax0 - ax1)*u, k2 = smooth(0.10, 0.42, u)*(1 - smooth(0.58, 0.90, u)); hd.lineTo(x, sy1 - hh + k2*0.070); } hd.closePath();
      g.add(extrude(hd, 0.014, 0.003, 4), wood, { at: [0, 0, -0.007], scale: [-s, 1, 1], color });
      pull(g, P(dw - 0.030, mid + 0.13, t/2 + 0.001), false);
      for (const y of [0.16, mid + 0.04, dh - 0.15]) { g.add(cyl(0.0052, 0.0052, 0.075, 8), brass ? 'brass' : 'black', { at: P(-0.001, y, t/2) }); g.add(rbox(0.020, 0.075, 0.003, 0.001), brass ? 'brass' : 'black', { at: P(0.012, y, t/2 + 0.001) }); }
      const leaf = g.build({ name: 'wardrobe_door' }); leaf.traverse((o) => { const c = o.geometry?.attributes.color, n = o.geometry?.attributes.normal; if (c) for (let i = 0; i < c.count; i++) if (n.getZ(i) < -0.6) c.setXYZ(i, c.getX(i)*1.15, c.getY(i)*1.08, c.getZ(i)*1.05); }); // 옷장 안에서 문살의 갈색이 보이게
      const pivot = new THREE.Group(); pivot.position.set(s*(W/2 - 0.002), y0, d + t/2 - 0.004); pivot.add(leaf);
      doors.push({ side: s, pivot, angle: 0, want: 0, place(a) { this.angle = a; pivot.rotation.y = s*a; } }); // 양쪽 모두 밖(+z)으로 열린다
    }
    return { doors, inside: { y: base + 0.011, w: W - T*2 - 0.02, d: d - 0.04, rod: y1 - rodDrop, z: rodZ }, door: { width: dw, height: dh, y: y0 } };
  }

  // 옷걸이에 걸린 옷. 원점은 봉의 중심, 옷의 폭은 z, 두께는 x
  function hanging(b, { at, color, l = 0.95, w = 0.44, t = 0.11, kind = 'coat', yaw = 0, seedNo = rnd.in(0, 99), mat: m = kind === 'puffer' ? 'nylon' : 'wool', sleeveColor = null }) {
    const o = b.inside({ at, rot: [0, yaw, 0] }), hw = w/2, c = tone(color);
    // 옷걸이
    o.add(tube([[0, -0.012, 0], [0.012, 0.004, 0], [0.004, 0.020, 0], [-0.012, 0.012, 0], [-0.010, -0.014, 0], [0, -0.032, 0], [0, -0.058, 0]], 0.0016, { seg: 30, sides: 5 }), 'metal');
    o.add(tube([[0, -0.125, -hw*0.90], [0, -0.092, -hw*0.62], [0, -0.058, 0], [0, -0.092, hw*0.62], [0, -0.125, hw*0.90]], 0.0085, { seg: 28, sides: 8 }), 'ply', { scale: [1.5, 1, 1] });
    const quilt = kind === 'puffer', ribs = quilt ? 14 : 0, seam = (v, L) => Math.abs(Math.sin(v*L*ribs*Math.PI));
    const bump = (u, v, a) => 0.14*noise3(Math.cos(a)*2.2, v*3.4, seedNo) + (quilt ? 0.10 : 0.34)*ridge3(Math.sin(a)*4.2 + seedNo, v*1.7, seedNo) - (quilt ? 0.05 : 0.15) + (quilt ? 0.24*seam(v, l)**0.5 - 0.15 + 0.16*ridge3(Math.cos(a)*5 + seedNo, v*l*22, seedNo + 2) - 0.07 : 0);
    const crease = (u, v) => clamp(0.92 + 1.5*bump(u, v, u*Math.PI*2), 0.30, 1.35)*(quilt ? 0.30 + 0.70*smooth(0.05, 0.55, seam(v, l)) : 1); // 골과 누빔선에 고인 그늘
    const R = (y, rz, rx, dz = 0) => ({ c: [0.01*noise3(y*3, seedNo), y, dz], a: [rx, 0, 0], b: [0, 0, rz], n: 1.25 });
    const body = [R(-0.070, hw*0.20, t*0.26), R(-0.098, hw*0.55, t*0.36), R(-0.140, hw*0.92, t*0.44), R(-0.23, hw*0.97, t*0.50), R(-0.42, hw*0.90, t*0.52), R(-0.66, hw*0.92, t*0.55), R(-l, hw*1.0, t*0.58)];
    o.add(loft(body, detail ? 34 : 18, { sub: quilt ? (detail ? 18 : 12) : 8, bump: (u, v, a) => bump(u, v, a)*smooth(0, 0.12, v), color: (u, v) => (0.86 + 0.16*noise3(u*7, v*5, seedNo))*crease(u, v) }), m, { color: c });
    // 옷깃
    o.add(loft([{ c: [0, -0.045, 0], a: [t*0.40, 0, 0], b: [0, 0, 0.070] }, { c: [0, -0.075, 0], a: [t*0.44, 0, 0], b: [0, 0, 0.088] }, { c: [0, -0.115, 0], a: [t*0.42, 0, 0], b: [0, 0, 0.098] }], 18, { sub: 3 }), m, { color: c.clone().multiplyScalar(0.8) });
    for (const s of [-1, 1]) { // 소매는 옆선을 따라 늘어진다
      const z = s*(hw*0.93), sl = Math.min(l*0.70, 0.62), rr = t*0.44, ring = (y, dz, k, dx) => ({ c: [dx, y, z + s*dz], a: [rr*k, 0, 0], b: [0, 0, rr*k*0.86] }), side = rnd.in(-0.02, 0.02);
      o.add(loft([ring(-0.130, -0.030, 0.75, 0), ring(-0.19, 0.006, 1.02, side*0.4), ring(-0.34, 0.016, 0.95, side), ring(-0.13 - sl*0.75, 0.006, 0.86, side*1.4), ring(-0.13 - sl, -0.004, 0.76, side*1.2)], detail ? 18 : 10, { sub: 6, bump: (u, v, a) => 0.16*ridge3(Math.cos(a)*1.4, v*5.5, seedNo + s*3) - 0.10 + (quilt ? 0.22*Math.abs(Math.sin(v*sl*ribs*Math.PI))**0.5 - 0.13 : 0), color: (u, v, p) => clamp(0.88 + 0.5*(ridge3(Math.cos(u*6.283)*1.4, v*5.5, seedNo + s*3) - 0.5), 0.45, 1.2)*(quilt ? 0.35 + 0.65*smooth(0.05, 0.5, Math.abs(Math.sin(v*sl*ribs*Math.PI))) : 1) }), m, { color: sleeveColor ? tone(sleeveColor) : c });
      if (quilt) o.add(loft([ring(-0.13 - sl, -0.004, 0.66, side*1.2), ring(-0.17 - sl, -0.006, 0.60, side*1.2)], 14, { sub: 2 }), m, { color: c.clone().multiplyScalar(0.7) });
    }
  }

  // 배낭. 원점은 바닥 가운데, 앞은 +z
  function backpack(b, { color = 0x5d594c, h = 0.42, w = 0.30, d = 0.17, slump = 0 }, place) {
    const o = b.inside(place), c = tone(color), s = rnd.in(0, 50), dark = c.clone().multiplyScalar(0.55);
    const wrinkle = (p) => 0.012*noise3(p[0]*9, p[1]*7, p[2]*9 + s) + 0.007*(ridge3(p[0]*13 + s, p[1]*16, p[2]*8) - 0.5);
    const round = (g, H, tip) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = clamp(p.getY(i)/H + 0.5), k = 1 - tip*smooth(0.45, 1, y)*0.9; p.setX(i, p.getX(i)*k); p.setZ(i, p.getZ(i)*(1 - 0.35*smooth(0.55, 1, y)) - slump*y*y*0.12); p.setY(i, p.getY(i)*(1 - slump*0.35)); } return weld(g); };
    const step = detail ? 0.022 : 0.045;
    o.add(round(softBox(w, h, d, 0.062, step, wrinkle), h, 0.30), 'cloth', { at: [0, h*(1 - slump*0.35)/2, 0], color: c });
    o.add(round(softBox(w*0.80, h*0.42, 0.075, 0.032, step, wrinkle), h*0.42, 0.10), 'cloth', { at: [0, h*0.25, d/2 + 0.012], color: c.clone().multiplyScalar(0.92) });
    o.add(tube([[-w*0.40, h*0.20, d/2 + 0.022], [-w*0.37, h*0.43, d/2 + 0.030], [0, h*0.465, d/2 + 0.044], [w*0.37, h*0.43, d/2 + 0.030], [w*0.40, h*0.20, d/2 + 0.022]], 0.0042, { seg: 30, sides: 5 }), 'cloth', { color: dark });
    o.add(tube([[-w*0.50, h*0.40, 0.03], [-w*0.42, h*0.80, 0.052 - slump*0.03], [0, h*(0.985 - slump*0.32), 0.040 - slump*0.09], [w*0.42, h*0.80, 0.052 - slump*0.03], [w*0.50, h*0.40, 0.03]], 0.0045, { seg: 34, sides: 5 }), 'cloth', { color: dark });
    o.add(tube([[-0.030, h*(0.95 - slump*0.32), -0.03 - slump*0.1], [-0.026, h*(1.05 - slump*0.32), -0.03 - slump*0.1], [0.026, h*(1.05 - slump*0.32), -0.03 - slump*0.1], [0.030, h*(0.95 - slump*0.32), -0.03 - slump*0.1]], 0.0065, { seg: 16, sides: 6 }), 'cloth', { color: dark });
    for (const q of [-1, 1]) o.add(strap([[q*w*0.30, h*0.86, -d*0.36], [q*w*0.52, h*0.62, -d*0.62], [q*w*0.62, h*0.22, -d*0.50], [q*w*0.60, 0.012, -d*0.10], [q*w*0.72, 0.008, d*0.36]], 0.032), 'cloth', { color: dark });
  }
  // 납작한 끈
  function strap(pts, w, up = [0, 1, 0]) {
    const c = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p))), n = detail ? 26 : 14, U = V3(...up), a = V3(), t = V3(), s = V3(), l = c.getLength();
    return surface(n, 1, (u, v) => { c.getPoint(u, a); c.getTangent(u, t); s.crossVectors(t, U); if (s.lengthSq() < 1e-5) s.set(1, 0, 0); s.normalize().multiplyScalar((v - 0.5)*w); return [a.x + s.x, a.y + s.y, a.z + s.z]; }, { uv: (u, v) => [u*l, v*w] });
  }

  // 트로피. 원점은 바닥. kind: cup | column | medal | star(사라진 것)
  function trophy(b, kind, place, { h = 0.28, metal = 'brass', color = 0xffffff, base = 0x17110d, k = 1, tag = 0xe8e0c8, foot = 0.20 } = {}) {
    const o = b.inside(place), c = tone(color), plate = (y, z, w = 0.036, hh = 0.017) => o.add(rbox(w, hh, 0.002, 0.0006), metal, { at: [0, y, z], color: tag });
    if (kind === 'cup') {
      const bh = h*foot, bw = h*0.17*k, H = h - bh, w = H*k;
      o.add(rbox(bw*2.1, bh*0.30, bw*2.1, 0.003), 'shiny', { at: [0, bh*0.15, 0], color: base }); o.add(rbox(bw*1.8, bh*0.72, bw*1.8, 0.003), 'shiny', { at: [0, bh*0.62, 0], color: base }); plate(bh*0.60, bw*0.9 + 0.0012, bw*1.15, bh*0.42);
      o.add(lathe([[0, 0], [0.150, 0], [0.155, 0.015], [0.115, 0.045], [0.050, 0.090], [0.034, 0.150], [0.040, 0.190], [0.062, 0.215], [0.062, 0.235], [0.036, 0.262], [0.046, 0.310], [0.130, 0.385], [0.196, 0.490], [0.222, 0.630], [0.228, 0.800], [0.236, 0.940], [0.252, 0.985], [0.250, 1.0], [0.236, 0.990], [0.216, 0.800], [0.200, 0.560], [0.090, 0.400], [0, 0.380]].map(([r, y]) => [r*w, bh + y*H]), 30), metal, { color: c });
      for (const s of [-1, 1]) o.add(tube([[0.205, 0.56], [0.270, 0.55], [0.335, 0.66], [0.385, 0.83], [0.370, 0.985], [0.300, 1.02], [0.262, 0.945], [0.236, 0.90]].map(([r, y]) => [s*r*w, bh + y*H, 0]), 0.0032 + h*0.006, { seg: 34, sides: 7 }), metal, { color: c });
      return o;
    }
    const wreath = (y, r) => { // 월계수 고리와 가운데 별
      o.add(new THREE.TorusGeometry(r*0.80, r*0.075, 7, 30), metal, { at: [0, y, 0], color: c }); o.add(cyl(r*0.76, r*0.76, 0.004, 28), metal, { at: [0, y, 0], rot: [Math.PI/2, 0, 0], color: c.clone().multiplyScalar(0.62) });
      for (let q = 0; q < 26; q++) { const a = q/26*6.283; o.add(new THREE.SphereGeometry(r*0.125, 7, 5), metal, { at: [Math.cos(a)*r*0.93, y + Math.sin(a)*r*0.93, 0], rot: [0, 0, a + 0.7], scale: [1.35, 0.55, 0.45], color: c }); }
      const s = new THREE.Shape(); for (let q = 0; q < 10; q++) { const a = Math.PI/2 + q*Math.PI/5, R = (q % 2 ? 0.24 : 0.58)*r; s[q ? 'lineTo' : 'moveTo'](Math.cos(a)*R, Math.sin(a)*R); } o.add(extrude(s, 0.004, 0.0015), metal, { at: [0, y, 0.001], color: c }); };
    if (kind === 'column') {
      const bw = h*0.115; o.add(rbox(bw*2, h*0.075, bw*2, 0.003), 'shiny', { at: [0, h*0.0375, 0], color: 0xa9a294 }); o.add(rbox(bw*1.5, h*0.06, bw*1.5, 0.002), metal, { at: [0, h*0.105, 0], color: c });
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.add(cyl(h*0.018, h*0.018, h*0.46, 10), metal, { at: [x*bw*0.42, h*0.365, z*bw*0.42], color: c });
      o.add(rbox(bw*1.5, h*0.05, bw*1.5, 0.002), metal, { at: [0, h*0.62, 0], color: c }); wreath(h*0.835, h*0.150); plate(h*0.037, bw + 0.001, bw*1.2, h*0.045); return o;
    }
    if (kind === 'medal') { o.add(rbox(h*0.34, h*0.34, h*0.26, 0.002), 'shiny', { at: [0, h*0.17, 0], color: base }); o.add(cyl(h*0.03, h*0.03, h*0.26, 8), metal, { at: [0, h*0.46, 0], color: c }); wreath(h*0.76, h*0.23); return o; }
    // star: 묵직한 돌 받침과 큰 원판
    o.add(rbox(0.098, 0.050, 0.078, 0.004), 'shiny', { at: [0, 0.025, 0], color: 0x1b1816 }); o.add(rbox(0.076, 0.030, 0.058, 0.003), 'shiny', { at: [0, 0.065, 0], color: 0x2a2521 }); plate(0.026, 0.040, 0.060, 0.022);
    o.add(lathe([[0, 0.078], [0.026, 0.080], [0.020, 0.095], [0.012, 0.115], [0.016, 0.128], [0.010, 0.140], [0, 0.142]], 18), metal, { color: c }); wreath(0.212, 0.076); return o;
  }

  // 콘센트와 멀티탭
  function outlet(b, place) {
    const o = b.inside(place); o.add(rbox(0.072, 0.118, 0.008, 0.004), 'plastic', { at: [0, 0, 0.004], color: 0xc9c2b0 });
    for (const y of [-0.027, 0.027]) { o.add(lathe([[0, 0.0], [0.0185, 0.0], [0.0195, 0.004], [0.021, 0.004]], 18), 'plastic', { at: [0, y, 0.005], rot: [Math.PI/2, 0, 0], color: 0xa79f8c }); for (const x of [-0.0095, 0.0095]) o.add(cyl(0.0024, 0.0024, 0.002, 8), 'matte', { at: [x, y, 0.0068], rot: [Math.PI/2, 0, 0], color: 0x080808 }); }
  }
  function powerStrip(b, place) {
    const o = b.inside(place); o.add(rbox(0.30, 0.036, 0.058, 0.006), 'plastic', { at: [0, 0.018, 0], color: 0xd2ccba });
    for (let k = 0; k < 4; k++) { const x = -0.055 + k*0.055; o.add(lathe([[0, 0.0], [0.0185, 0.0], [0.0198, 0.003]], 18), 'plastic', { at: [x, 0.0352, 0], color: 0x8d8675 }); for (const z of [-0.0085, 0.0085]) o.add(cyl(0.0024, 0.0024, 0.002, 6), 'matte', { at: [x, 0.0362, z], color: 0x060606 }); }
    o.add(rbox(0.026, 0.008, 0.018, 0.002), 'shiny', { at: [-0.118, 0.038, 0], color: 0x9c1a10 });
    for (const x of [0.055, 0.11]) o.add(rbox(0.030, 0.034, 0.026, 0.006), 'shiny', { at: [x, 0.052, 0], color: 0x111111 });
  }

  // 거미줄: 모서리에 걸린 가는 실. 원점에서 a, b 방향으로 벌어진 삼각형
  function webTexture() {
    return (common.web ??= canvasTexture(detail > 1 ? 1024 : 512, detail > 1 ? 1024 : 512, (g, W) => {
      const r = randomOf(31); g.clearRect(0, 0, W, W); g.lineCap = 'round';
      const n = 11, ray = []; for (let i = 0; i <= n; i++) ray.push([(i + (i && i < n ? r.in(-0.32, 0.32) : 0))/n*Math.PI/2, r.in(0.72, 1.0)*W]);
      const P = (i, k) => [Math.cos(ray[i][0])*ray[i][1]*k, Math.sin(ray[i][0])*ray[i][1]*k], line = (a, w) => { g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = w*W/1024; };
      for (let i = 0; i <= n; i++) { line(r.in(0.35, 0.8), r.in(0.9, 1.8)); g.beginPath(); g.moveTo(0, 0); const [x, y] = P(i, 1); g.quadraticCurveTo(x*0.5 + r.in(-9, 9), y*0.5 + r.in(-9, 9), x, y); g.stroke(); }
      for (let k = 0.10; k < 0.96; k += r.in(0.030, 0.075)) for (let i = 0; i < n; i++) { if (r() < 0.20 + k*0.25) continue; const [a, b] = P(i, k + r.in(-0.012, 0.012)), [c, d] = P(i + 1, k + r.in(-0.012, 0.012)); line(r.in(0.18, 0.55), r.in(0.7, 1.3)); g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c)/2*0.955, (b + d)/2*0.955, c, d); g.stroke(); }
      for (let k = 0; k < 46; k++) { const i = Math.floor(r()*n), q = r.in(0.2, 1), [a, b] = P(i, q); line(r.in(0.10, 0.35), r.in(0.6, 1.2)); g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo(a + r.in(-80, 80), b + r.in(-80, 80), a + r.in(-150, 150), b + r.in(-150, 150)); g.stroke(); }
      for (let k = 0; k < 90; k++) { const i = Math.floor(r()*n), [a, b] = P(i, r()); g.fillStyle = `rgba(255,255,255,${r.in(0.1, 0.5)})`; g.beginPath(); g.arc(a + r.in(-8, 8), b + r.in(-8, 8), r.in(0.6, 2.4)*W/1024, 0, 7); g.fill(); }
    }, { srgb: false }));
  }
  function cobweb(o, a, b, { sag = 0.10, opacity = 1.0, color = 0xc6cdd2 } = {}) {
    mats.web ??= keep(new THREE.MeshStandardMaterial({ color: 0xffffff, alphaMap: null, map: webTexture(), transparent: true, depthWrite: false, side: D, roughness: 1, vertexColors: true, forceSinglePass: true, userData: { decal: true } }));
    const A = V3(...a), B = V3(...b), N = A.clone().cross(B).normalize(), n = 10;
    const g = surface(n, n, (u, v) => { const s = sag*u*v*(2.2 - u - v), y = -sag*0.9*(u*v)*1.6; return [o[0] + A.x*u + B.x*v + N.x*s, o[1] + A.y*u + B.y*v + N.y*s + y, o[2] + A.z*u + B.z*v + N.z*s]; }, { uv: (u, v) => [u, 1 - v] });
    const m = new THREE.Mesh(g, mats.web); const c = tone(color).multiplyScalar(opacity*1.6), k = new Float32Array(g.attributes.position.count*3); for (let i = 0; i < k.length; i += 3) { k[i] = c.r; k[i + 1] = c.g; k[i + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(k, 3));
    m.renderOrder = 4; m.name = 'cobweb'; return m;
  }

  /* ---------------- 벽과 바닥에 덧입히는 낡은 자국 (골격의 벽은 건드리지 않는다) */

  // 벽: 뜯긴 벽지와 회벽, 흘러내린 물 자국. level 로 회차마다 심해진다
  function wallWear({ walls, level = 1, streak = 1, tint = [0.42, 0.385, 0.315], film = 0, filmTint = [0.42, 0.352, 0.272], ceiling = null, relief = 1, chip = 0, layers = 1 }) {
    const u = { uNoise: { value: materials.noise }, uLevel: { value: level }, uStreak: { value: streak }, uSeed: { value: seed*0.137 }, uTone: { value: V3(...tint) }, uFilm: { value: film }, uFlat: { value: ceiling ? 1 : 0 }, uFilmTone: { value: V3(...filmTint) }, uMold: { value: 0 }, uLayers: { value: layers }, uRelief: { value: relief }, uChip: { value: chip } };
    const m = keep(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.95 }));
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        varying vec3 vW; uniform sampler2D uNoise; uniform float uLevel, uStreak, uSeed, uMold, uFilm, uFlat, uRelief, uChip, uLayers; uniform vec3 uTone, uFilmTone;
        float peelField(vec2 p){
          float a = texture2D(uNoise, p*vec2(0.33, 0.21) + uSeed).r, b = texture2D(uNoise, p*vec2(1.10, 0.62) + uSeed*2.0).g, c = texture2D(uNoise, p*vec2(3.9, 2.6)).b, d = texture2D(uNoise, p*vec2(12.0, 9.0)).r;
          return a*0.50 + b*0.27 + c*0.15 + d*0.08;
        }`).replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        {
          vec2 p = uFlat > 0.5 ? vW.xz : vec2(vW.x + vW.z, vW.y);
          float lv = 0.735 - 0.085*uLevel, f = peelField(p), up = peelField(p + vec2(-0.006, 0.010)), w = fwidth(f)*0.8 + 0.0015;
          float torn = smoothstep(lv - w, lv + w, f), tornUp = smoothstep(lv - w, lv + w, up);
          float shadow = torn*(1.0 - tornUp), lip = (1.0 - torn)*smoothstep(lv - 0.020, lv - 0.004, f); // 들뜬 가장자리와 그 그늘
          vec4 n1 = texture2D(uNoise, p*vec2(2.3, 1.9)), n2 = texture2D(uNoise, p*vec2(9.0, 8.0)), n3 = texture2D(uNoise, p*vec2(31.0, 23.0)), big = texture2D(uNoise, p*0.23 + 0.11 + uSeed);
          vec4 s1 = texture2D(uNoise, vec2(p.x*2.6 + uSeed, p.y*0.10)), s2 = texture2D(uNoise, vec2(p.x*9.0, p.y*0.20 + 0.4)), s3 = texture2D(uNoise, vec2(p.x*24.0 + n2.r*0.03, p.y*0.55));
          vec3 plaster = uTone*(0.80 + 0.26*n1.r)*(0.84 + 0.20*n2.g + 0.14*n3.r);
          // 겹겹이 뜯긴 벽지: 한 겹은 어둡고 한 겹은 밝다
          float rag = (n2.b - 0.5)*0.22 + (n3.g - 0.5)*0.13, l1 = texture2D(uNoise, p*vec2(0.95, 0.42) + 0.37 + uSeed).b + (n1.g - 0.5)*0.34 + rag, l2 = texture2D(uNoise, p*vec2(1.25, 0.50) + 0.71 + uSeed).a + (n1.b - 0.5)*0.34 + rag, ew = fwidth(l1) + 0.004;
          float dk = smoothstep(0.70 - ew, 0.70 + ew, l1), lt = smoothstep(0.71 - ew, 0.71 + ew, l2)*(1.0 - dk), rim = smoothstep(0.045, 0.0, abs(l1 - 0.695))*0.5 + smoothstep(0.035, 0.0, abs(l2 - 0.705))*0.4;
          float run = (smoothstep(0.54, 0.80, s1.g*0.55 + s2.r*0.45)*0.75 + smoothstep(0.60, 0.74, s3.g*0.5 + s2.b*0.5)*0.55)*smoothstep(0.25, 0.75, big.b)*uStreak*(0.45 + 0.55*smoothstep(0.1, 1.9, vW.y));
          float blot = smoothstep(0.55, 0.80, big.r*0.6 + n1.a*0.4)*uStreak*0.35;
          float mold = smoothstep(0.58, 0.76, n1.g*0.33 + n2.r*0.30 + n3.a*0.20 + (n3.r - 0.5)*0.16 + big.g*0.27 + 0.16*(1.0 - smoothstep(0.0, 0.9, vW.y)))*uMold;
          vec3 base = uFilmTone*(0.86 + 0.20*n1.r)*(0.88 + 0.14*n2.b + 0.12*n3.b)*mix(0.82 + 0.36*big.g, 0.98, uChip*0.65)*(1.0 - uLayers*(0.11*dk - 0.08*lt))*(1.0 - 0.22*rim*n3.a*2.0*sqrt(uLayers));
          float layer = max(dk, lt)*0.30*uStreak, film = clamp(uFilm + layer, 0.0, 0.92), rb = clamp(max(run*0.50, blot*0.45), 0.0, 1.0);
          float al = rb + film*(1.0 - rb); vec3 c = mix(base, vec3(0.115, 0.085, 0.050), rb/max(al, 0.001));
          c = mix(c, vec3(0.012, 0.012, 0.010), step(0.001, mold)*mold); al = max(al, mold*0.88);
          if (uChip > 0.0) { // 잔 들뜸과 세로로 갈라진 금: 어두운 틈과 그 옆의 밝은 모서리
            vec2 cp = p*vec2(2.7, 0.95) + 0.23 + uSeed; float cn = (n2.r - 0.5)*0.30 + (n3.b - 0.5)*0.24, ca = texture2D(uNoise, cp).r + cn, cb = texture2D(uNoise, cp + vec2(0.014, -0.006)).r + cn, cw = fwidth(ca) + 0.010;
            float where = smoothstep(0.50, 0.70, big.r*0.65 + n1.b*0.35), hole = smoothstep(0.735 - cw, 0.735 + cw, ca)*where, edge = smoothstep(0.735 - cw, 0.735 + cw, cb)*where*(1.0 - hole);
            float crack = smoothstep(0.016, 0.0, abs(texture2D(uNoise, p*vec2(2.4, 0.40) + 0.61).g - 0.5 + (n3.r - 0.5)*0.06 + (n2.a - 0.5)*0.05))*smoothstep(0.50, 0.64, n1.r*0.45 + big.b*0.55);
            c *= 1.0 - uChip*(0.30*hole + 0.55*crack); c = mix(c, c*1.28 + 0.012, uChip*edge*0.75); c *= 1.0 + uChip*(n3.g - 0.5)*0.34;
          }
          c = mix(c, c*1.35 + 0.02, lip*0.8*uRelief);
          c = mix(c, mix(plaster, vec3(0.09, 0.075, 0.055), shadow*0.55*uRelief), torn); al = mix(al, 0.93, torn);
          diffuseColor = vec4(c, al);
        }`);
    };
    m.customProgramCacheKey = () => 'bedkit-wallwear';
    // walls: [축, 위치, 안쪽 방향, u0, u1, 구멍들([u0, u1, y0, y1])]
    const P = [], N = [], U = [], I = [];
    if (ceiling) { const [x0, x1, z0, z1] = ceiling; P.push(x0, 2.3984, z0, x1, 2.3984, z0, x1, 2.3984, z1, x0, 2.3984, z1); for (let k = 0; k < 4; k++) { N.push(0, -1, 0); U.push(0, 0); } I.push(0, 1, 2, 0, 2, 3); }
    for (const [axis, at, s, u0, u1, holes = []] of walls || []) {
      const us = [u0, u1, ...holes.flatMap((h) => [h[0], h[1]])].sort((a, b) => a - b), ys = [0, 2.4, ...holes.flatMap((h) => [h[2], h[3]])].sort((a, b) => a - b), q = at + s*0.0016;
      for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
        const [a, b, c, d] = [us[i], us[i + 1], ys[j], ys[j + 1]]; if (b - a < 1e-4 || d - c < 1e-4 || holes.some((h) => (a + b)/2 > h[0] && (a + b)/2 < h[1] && (c + d)/2 > h[2] && (c + d)/2 < h[3])) continue;
        const k = P.length/3; for (const [x, y] of [[a, c], [b, c], [b, d], [a, d]]) { P.push(...(axis === 'x' ? [q, y, x] : [x, y, q])); N.push(...(axis === 'x' ? [s, 0, 0] : [0, 0, s])); U.push(x, y); }
        const ccw = axis === 'x' ? s < 0 : s > 0; I.push(...(ccw ? [k, k + 1, k + 2, k, k + 2, k + 3] : [k, k + 2, k + 1, k, k + 3, k + 2]));
      }
    }
    const mesh = new THREE.Mesh(geometry(P, N, U, I), m); mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.name = 'wallWear';
    return { mesh, uniforms: u };
  }

  // 방 마루. 껍데기의 바닥 바로 위에 얇게 깐다. along: 널이 뻗는 축
  function floorBoards({ x, z, along = 'x', hex = 0x4a3020, rough = 0.46, width = 0.085, vary = 0 }) {
    const ROWS = 12, tile = ROWS*width, S = detail > 1 ? 2048 : detail ? 1024 : 512, bump = [], r = randomOf(seed*13 + 5);
    const map = canvasTexture(S, S, (g, W) => { // 가로가 널 방향. 한 장이 2 tile x 1 tile
      const h = W/ROWS, k = W/1024;
      for (let q = 0; q < ROWS; q++) {
        const cuts = [r.in(0.05, 0.30), r.in(0.42, 0.60), r.in(0.72, 0.92)], y = q*h;
        for (let c = 0; c < 3; c++) for (const wrap of [0, 1]) {
          const x0 = (cuts[c] - (wrap && c === 2 ? 1 : 0))*W, x1 = (c === 2 ? cuts[0] + (wrap ? 0 : 1) : cuts[c + 1])*W; if (wrap && c < 2) continue;
          const sd = Math.floor((q*3 + c)*911 + 7), t = randomOf(sd), v = t.in(0.72 - vary, 0.94), w = t.in(-0.02 - vary*0.3, 0.03);
          g.save(); g.beginPath(); g.rect(x0, y, x1 - x0, h); g.clip(); g.fillStyle = `rgb(${v*255},${(v - 0.012 + w*0.4)*255},${(v - 0.030 + w)*255})`; g.fillRect(x0, y, x1 - x0, h);
          for (let i = 0; i < 34; i++) { const yy = y + t()*h, a = t.in(0.02, 0.085), off = t.in(-5, 5)*k; g.strokeStyle = t() < 0.72 ? `rgba(22,10,4,${a})` : `rgba(255,226,190,${a*0.55})`; g.lineWidth = t.in(0.6, 2.6)*k; g.beginPath(); g.moveTo(x0, yy); g.bezierCurveTo(x0 + (x1 - x0)*0.3, yy + off, x0 + (x1 - x0)*0.6, yy - off, x1, yy + off*0.5); g.stroke(); }
          if (t() < 0.30) { const cx = lerp(x0, x1, t.in(0.2, 0.8)), cy = y + h*t.in(0.3, 0.7), gr = g.createRadialGradient(cx, cy, 0, cx, cy, 11*k); gr.addColorStop(0, 'rgba(18,8,3,.75)'); gr.addColorStop(0.45, 'rgba(24,11,4,.42)'); gr.addColorStop(1, 'rgba(24,11,4,0)'); g.fillStyle = gr; g.save(); g.translate(cx, cy); g.scale(2.0, 0.8); g.translate(-cx, -cy); g.fillRect(cx - 12*k, cy - 12*k, 24*k, 24*k); g.restore(); }
          g.restore(); bump.push([x1, y, h]);
        }
        g.fillStyle = 'rgba(8,4,2,.92)'; g.fillRect(0, y, W, 1.5*k); g.fillStyle = 'rgba(12,6,3,.30)'; g.fillRect(0, y + 1.5*k, W, 2.2*k); g.fillStyle = 'rgba(255,220,180,.10)'; g.fillRect(0, y + h - 2.6*k, W, 1.4*k);
      }
      g.fillStyle = 'rgba(8,4,2,.80)'; for (const [x1, y, h2] of bump) g.fillRect((x1 % W + W) % W, y, 1.6*k, h2);
      for (let i = 0; i < 90; i++) { const X = r()*W, Y = r()*W, a = r.in(-0.5, 0.5) + (r() < 0.3 ? 1.5 : 0), l = r.in(8, 90)*k; g.strokeStyle = `rgba(255,228,196,${r.in(0.05, 0.22)})`; g.lineWidth = r.in(0.5, 1.3)*k; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a)*l, Y + Math.sin(a)*l); g.stroke(); }
    }, { repeat: true });
    const P = [], N = [], U = [], C = [], I = [], nx = 8, nz = 8;
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const X = lerp(x[0], x[1], i/nx), Z = lerp(z[0], z[1], j/nz), e = Math.min(X - x[0], x[1] - X), f = Math.min(Z - z[0], z[1] - Z), k = (1 - 0.40*Math.exp(-e/0.2))*(1 - 0.40*Math.exp(-f/0.2)); P.push(X, 0.0011, Z); N.push(0, 1, 0); const [p, q] = along === 'x' ? [X, Z] : [Z, X]; U.push(p/(tile*2), q/tile); C.push(k, k, k); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j*(nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = geometry(P, N, U, I); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    const c = tone(hex), m = ownMaterial('floorBoards', { map, bumpMap: map, bumpScale: 0.22, color: rgb(c.r*1.35, c.g*1.35, c.b*1.35), roughness: rough }, { stain: 0.55, wear: 0.10, scale: 0.8 }), mesh = new THREE.Mesh(g, m);
    m.map.anisotropy = 8; mesh.receiveShadow = true; mesh.name = 'floorBoards'; return mesh;
  }

  // 마루 칠이 벗겨져 속살이 드러난 자국. patches: [x, z, 널 방향 반지름, 폭 방향 반지름, 세기]
  function wornWood({ x, z, along = 'x', width = 0.085, patches, light = 0xa07a54, scratches = 60 }) {
    const W = x[1] - x[0], H = z[1] - z[0], S = detail > 1 ? 2048 : 1024, r = randomOf(seed*17 + 3), c = tone(light), css = (a, k = 1) => { const q = c.clone().multiplyScalar(k).convertLinearToSRGB(); return `rgba(${q.r*255},${q.g*255},${q.b*255},${a})`; };
    const map = canvasTexture(S, S, (g, w) => {
      const px = (X, Z) => [(X - x[0])/W*w, (Z - z[0])/H*w], sx = w/W, sz = w/H, L = along === 'x';
      const chip = (X, Z, l, t, a) => { const [u, v] = px(X, Z), n = 7, P = []; for (let k = 0; k <= n; k++) P.push([(k/n - 0.5)*l, -t*0.5*Math.sin(Math.PI*k/n)*r.in(0.4, 1.3)]); for (let k = n; k >= 0; k--) P.push([(k/n - 0.5)*l, t*0.5*Math.sin(Math.PI*k/n)*r.in(0.4, 1.3)]); g.fillStyle = css(a, r.in(0.75, 1.1)); g.beginPath(); P.forEach(([p, q], k) => { const A = L ? u + p*sx : u + q*sx, B = L ? v + q*sz : v + p*sz; if (k) g.lineTo(A, B); else g.moveTo(A, B); }); g.fill(); };
      for (const [X, Z, a, b, k] of patches) for (let i = 0; i < 420*k; i++) { const u = r.in(-1, 1), v = r.in(-1, 1), d = Math.hypot(u, v); if (d > 1) continue; const f = (1 - d)**0.7, q = noise3(u*3 + X*5, v*4 + Z*5, seed) + 0.75*f; if (q < 0.28) continue; const [A, B] = L ? [X + u*a, Z + v*b] : [X + v*b, Z + u*a]; chip(A, B, r.in(0.012, 0.075)*(0.5 + f), r.in(0.0015, 0.009)*(0.5 + f), r.in(0.25, 0.75)); }
      for (let i = 0; i < scratches; i++) { const [u, v] = px(lerp(x[0], x[1], r()), lerp(z[0], z[1], r())), a = r()*6.28, l = r.in(0.015, 0.16); g.strokeStyle = css(r.in(0.12, 0.5), 1.15); g.lineWidth = r.in(0.0006, 0.0020)*sx; g.beginPath(); g.moveTo(u, v); g.quadraticCurveTo(u + Math.cos(a)*l*0.5*sx + r.in(-6, 6), v + Math.sin(a)*l*0.5*sz + r.in(-6, 6), u + Math.cos(a)*l*sx, v + Math.sin(a)*l*sz); g.stroke(); }
      for (let i = 0; i < 260; i++) { const [u, v] = px(lerp(x[0], x[1], r()), lerp(z[0], z[1], r())); g.fillStyle = r() < 0.5 ? css(r.in(0.3, 0.8), 1.5) : `rgba(20,12,7,${r.in(0.3, 0.8)})`; const q = r.in(0.0008, 0.0030)*sx; g.beginPath(); g.ellipse(u, v, q, q*r.in(0.5, 1), r()*3, 0, 7); g.fill(); }
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.85)'; const rows = Math.ceil((L ? H : W)/width); for (let i = 0; i <= rows; i++) { const q = (Math.ceil((L ? z[0] : x[0])/width) + i)*width; if (L) g.fillRect(0, (q - z[0])*sz - 1, w, 2); else g.fillRect((q - x[0])*sx - 1, 0, 2, w); }
    });
    const m = keep(new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, roughness: 0.92 })), g = new THREE.PlaneGeometry(W, H); g.rotateX(-Math.PI/2); g.translate((x[0] + x[1])/2, 0.0015, (z[0] + z[1])/2); map.anisotropy = 8;
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 1; o.name = 'wornWood'; return o;
  }

  // 창밖에 둔 빛이 벽 모서리나 천장 위로 새지 않게 막는 가림판. 화면에는 그리지 않고 그림자만 만든다
  function blinds(boxes) {
    const m = keep(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })), g = merge(boxes.map(([a, b]) => { const q = new THREE.BoxGeometry(b[0] - a[0], b[1] - a[1], b[2] - a[2]); q.translate((a[0] + b[0])/2, (a[1] + b[1])/2, (a[2] + b[2])/2); q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count*3).fill(1), 3)); return q; }));
    const o = new THREE.Mesh(g, m); o.castShadow = true; o.name = 'blinds'; return o;
  }

  // 바닥: 먼지와 긁힌 자국
  function floorWear({ x, z, dust = 0.5, scuff = 1, edge = 0, shades = [] }) { // edge: 벽 쪽에 쌓인 먼지, shades: 빛이 닿지 않는 구석 [x, z, 반지름 x, 반지름 z, 세기]
    const u = { uEdge: { value: edge }, uArea: { value: new THREE.Vector4(x[0], x[1], z[0], z[1]) }, uShade: { value: Array.from({ length: 4 }, (_, k) => new THREE.Vector4(...(shades[k] || [0, 0, 1, 1]).slice(0, 4))) }, uShadeK: { value: Array.from({ length: 4 }, (_, k) => (shades[k] ? shades[k][4] : 0)) }, uNoise: { value: materials.noise }, uDustF: { value: dust }, uScuff: { value: scuff }, uSeed: { value: seed*0.211 } };
    const m = keep(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.96 }));
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; uniform sampler2D uNoise; uniform float uDustF, uScuff, uSeed, uEdge, uShadeK[4]; uniform vec4 uArea, uShade[4];').replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        {
          vec2 p = vW.xz + uSeed; vec4 a = texture2D(uNoise, p*0.41), b = texture2D(uNoise, p*1.9), c = texture2D(uNoise, p*8.3), d = texture2D(uNoise, vec2(p.x*2.2 + p.y*5.6, p.y*0.7 - p.x*0.5)), e = texture2D(uNoise, p*27.0);
          float film = smoothstep(0.30, 0.85, a.r*0.6 + b.g*0.4)*0.30*uDustF;
          float patch_ = smoothstep(0.58, 0.72, a.g*0.42 + b.r*0.33 + c.b*0.25)*(0.35 + 0.65*c.r)*0.75;
          float line_ = smoothstep(0.71, 0.76, d.r*0.6 + c.g*0.4)*0.55, crumb = smoothstep(0.80, 0.86, e.r*0.62 + c.a*0.38)*0.8;
          float al = max(film, max(max(patch_*min(1.0, uDustF*1.4), line_)*0.55, crumb*0.7)*uScuff);
          float wall = min(min(vW.x - uArea.x, uArea.y - vW.x), min(vW.z - uArea.z, uArea.w - vW.z)), drift = smoothstep(0.75, 0.0, wall + (a.b - 0.5)*0.7 + (b.a - 0.5)*0.35), ragged = smoothstep(0.42, 0.62, b.g*0.42 + c.r*0.34 + e.b*0.24);
          al = max(al, uEdge*max(drift*(0.18 + 0.62*ragged), smoothstep(0.60, 0.68, a.a*0.5 + b.b*0.3 + c.a*0.2)*ragged*0.55));
          float dim = 0.0; for (int k = 0; k < 4; k++) { vec2 q = (vW.xz - uShade[k].xy)/uShade[k].zw; dim = max(dim, uShadeK[k]*smoothstep(1.0, 0.30, length(q) + (b.r - 0.5)*0.12)); }
          vec3 dustC = mix(vec3(0.150, 0.135, 0.115), vec3(0.290, 0.270, 0.235), c.r)*(0.8 + 0.4*e.g); al = clamp(al, 0.0, 0.9);
          float over = dim + al*(1.0 - dim); diffuseColor = vec4(dustC*al*(1.0 - dim)/max(over, 0.001), over);
        }`);
    };
    m.customProgramCacheKey = () => 'bedkit-floorwear';
    const g = new THREE.PlaneGeometry(x[1] - x[0], z[1] - z[0]); g.rotateX(-Math.PI/2); g.translate((x[0] + x[1])/2, 0.0018, (z[0] + z[1])/2);
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 1; mesh.name = 'floorWear';
    return { mesh, uniforms: u };
  }

  /* ---------------- 조사와 충돌 */
  const ghostMat = keep(new THREE.MeshBasicMaterial({ visible: false }));
  // 그려지지 않는 조사 범위
  function zone(min, max) { const m = new THREE.Mesh(new THREE.BoxGeometry(max[0] - min[0], max[1] - min[1], max[2] - min[2]), ghostMat); m.position.set((min[0] + max[0])/2, (min[1] + max[1])/2, (min[2] + max[2])/2); m.name = 'zone'; return m; }
  const box = (min, max) => new THREE.Box3(V3(...min), V3(...max));
  // 숨는 가구의 충돌 상자. 어느 숨는 곳의 몸통인지 적어 둔다
  const owned = (id, min, max) => Object.assign(box(min, max), { hideSpot: id });

  // 엔진의 환경광은 닫힌 방의 그림자까지 고르게 밝힌다. 이 묶음의 재질만 환경광을 k 배로 줄인다. 금속의 비침은 남긴다. 처음 그리기 전에 한 번 부른다
  // 구운 조명을 쓸 때는 바탕색의 환경광이 이미 구워져 있으므로(tools/bake-page.js 의 AMBIENT) 비침만 줄인다
  function ambient(root, k) {
    const seen = new Set(), dimmed = { value: k };
    root.traverse((o) => { for (const m of o.isMesh ? [o.material].flat() : []) {
      if (!m.isMeshStandardMaterial || seen.has(m)) continue; seen.add(m);
      const before = m.onBeforeCompile, key = m.customProgramCacheKey();
      m.onBeforeCompile = (sh, r) => { before.call(m, sh, r); sh.uniforms.uAmbientK = dimmed; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uAmbientK;').replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectDiffuse ) && !defined( HOME_BAKED )\nirradiance *= uAmbientK;\n#endif\n#if defined( RE_IndirectSpecular )\nradiance *= mix(uAmbientK, 1.0, metalnessFactor);\n#endif'); };
      m.customProgramCacheKey = () => `${key}|ambient`;
    } });
    return dimmed;
  }

  // 엔진은 그림자 조명의 개수를 정해 두고 가까운 것부터 자리를 준다. 자리를 못 얻은 조명은 그림자 없이 켜져 벽을 뚫고 옆방까지 비춘다.
  // 그림자 자리를 얻었으면 true, 그림자 없는 자리에 놓였으면 false, 아직 어느 자리도 아니면 앞의 판단을 그대로 돌려준다
  const lightAt = new THREE.Vector3();
  function shadowed(light, before = true) {
    if (light.userData.baked) return true; // 구운 조명은 벽을 넘지 않는다(core/lightbake.js)
    light.getWorldPosition(lightAt); let root = light; while (root.parent) root = root.parent;
    for (const o of root.children) if (o !== light && o.isPointLight && o.intensity > 0 && o.position.distanceToSquared(lightAt) < 1e-6) return o.castShadow;
    return before;
  }

  /* ---------------- 옷장 문 움직임: 숨을 때 닫히고 나오면 원래대로 */
  function doorMotion(doors, idle) {
    let phase = 'idle', t = 0; doors.forEach((d, k) => d.place(idle[k]));
    return {
      set idle(v) { idle = v; }, get moving() { return doors.some((d) => Math.abs(d.angle - d.want) > 1e-3); },
      snap() { doors.forEach((d, k) => { d.want = idle[k]; d.place(idle[k]); }); },
      enter() { phase = 'enter'; t = 0; }, leave() { phase = 'leave'; t = 0; },
      update(dt) {
        t += dt; let changed = false;
        doors.forEach((d, k) => {
          d.want = phase === 'enter' ? (t < 0.42 ? 1.35 : 0) : phase === 'leave' && t < 1.3 ? 1.45 : idle[k];
          const diff = d.want - d.angle; if (Math.abs(diff) < 1e-3) return;
          const v = phase === 'idle' ? 2.2 : 5.5; d.place(Math.abs(diff) < 0.004 ? d.want : d.angle + clamp(diff*Math.min(1, dt*v*1.6), -dt*v, dt*v)); changed = true;
        });
        if (phase === 'leave' && t > 1.3 && !changed) phase = 'idle';
        return changed;
      },
    };
  }

  return {
    THREE, rnd, detail, V3, rgb, tone, dye, timber, linen, mat, material, ownMaterial, keep, own, mats,
    facing, rbox, softBox, surface, weld, lathe, cyl, tube, extrude, loft, merge, geometry, batch, matrix, clothGeometry, crumple, cells, folds, heap, curtain, pillow, strap,
    canvasTexture, pageTexture, sheet, paperBall, book, bookPile, bookShelf, BOOKS, mug, pen, penCup, deskLamp, BULB, desk, wardrobe, hanging, backpack, trophy, outlet, powerStrip,
    cobweb, wallWear, blinds, floorBoards, wornWood, floorWear, zone, box, owned, shadowed, ambient, doorMotion,
    dispose(group) { group.traverse((o) => o.geometry?.dispose()); own.forEach((o) => o.dispose()); },
  };
}

export const util = { clamp, smooth, lerp, fract, ridge3 };
