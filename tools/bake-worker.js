// 광선 추적 작업자. tools/bake-page.js 가 여러 개를 띄운다. three.js 를 쓰지 않는다.
let S = null; // 장면: 삼각형, BVH, 조명, 방

/* ------------------------------------------------------------------ BVH */

function build(P) {
  const n = P.length/9, idx = new Uint32Array(n), C = new Float32Array(n*3), B = new Float32Array(n*6);
  for (let i = 0; i < n; i++) { idx[i] = i; for (let a = 0; a < 3; a++) { const x = P[i*9 + a], y = P[i*9 + 3 + a], z = P[i*9 + 6 + a], lo = Math.min(x, y, z), hi = Math.max(x, y, z); B[i*6 + a] = lo; B[i*6 + 3 + a] = hi; C[i*3 + a] = (lo + hi)/2; } }
  const box = new Float32Array(n*2*6 + 12), meta = new Uint32Array(n*2*2 + 4); let used = 1; const BINS = 16; // meta: [왼쪽 자식 또는 시작, 개수(0 이면 가지)]
  const todo = [[0, 0, n]], bb = new Float32Array(BINS*6), cnt = new Uint32Array(BINS), area = (o, b) => { const x = b[o + 3] - b[o], y = b[o + 4] - b[o + 1], z = b[o + 5] - b[o + 2]; return x < 0 ? 0 : x*y + y*z + z*x; };
  while (todo.length) {
    const [node, a, b] = todo.pop(), o = node*6; let cl = [1e9, 1e9, 1e9], ch = [-1e9, -1e9, -1e9];
    for (let k = 0; k < 3; k++) { box[o + k] = 1e9; box[o + 3 + k] = -1e9; }
    for (let i = a; i < b; i++) { const t = idx[i]; for (let k = 0; k < 3; k++) { if (B[t*6 + k] < box[o + k]) box[o + k] = B[t*6 + k]; if (B[t*6 + 3 + k] > box[o + 3 + k]) box[o + 3 + k] = B[t*6 + 3 + k]; const c = C[t*3 + k]; if (c < cl[k]) cl[k] = c; if (c > ch[k]) ch[k] = c; } }
    const m = b - a; let best = m*area(o, box), ba = -1, bs = 0; // 나누지 않을 때의 비용
    if (m > 4) for (let ax = 0; ax < 3; ax++) {
      const w = ch[ax] - cl[ax]; if (w < 1e-6) continue; const s = BINS*0.9999/w; cnt.fill(0); for (let k = 0; k < BINS; k++) { bb.fill(1e9, k*6, k*6 + 3); bb.fill(-1e9, k*6 + 3, k*6 + 6); }
      for (let i = a; i < b; i++) { const t = idx[i], q = Math.floor((C[t*3 + ax] - cl[ax])*s); cnt[q]++; for (let k = 0; k < 3; k++) { if (B[t*6 + k] < bb[q*6 + k]) bb[q*6 + k] = B[t*6 + k]; if (B[t*6 + 3 + k] > bb[q*6 + 3 + k]) bb[q*6 + 3 + k] = B[t*6 + 3 + k]; } }
      const R = new Float32Array(BINS), acc = new Float32Array([1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); let c = 0; const grow = (q) => { for (let k = 0; k < 3; k++) { acc[k] = Math.min(acc[k], bb[q*6 + k]); acc[3 + k] = Math.max(acc[3 + k], bb[q*6 + 3 + k]); } };
      for (let q = BINS - 1; q > 0; q--) { grow(q); c += cnt[q]; R[q] = c*area(0, acc); }
      acc.set([1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); c = 0;
      for (let q = 0; q < BINS - 1; q++) { grow(q); c += cnt[q]; if (!c || c === m) continue; const cost = c*area(0, acc) + R[q + 1] + area(o, box)*0.7; if (cost < best) { best = cost; ba = ax; bs = q; } }
    }
    if (ba < 0 && m > 12) { ba = [0, 1, 2].sort((x, y) => (ch[y] - cl[y]) - (ch[x] - cl[x]))[0]; bs = -1; }
    if (ba < 0) { meta[node*2] = a; meta[node*2 + 1] = m; continue; }
    let mid = a; if (bs >= 0) { const s = BINS*0.9999/(ch[ba] - cl[ba]); for (let i = a; i < b; i++) if (Math.floor((C[idx[i]*3 + ba] - cl[ba])*s) <= bs) { const t = idx[i]; idx[i] = idx[mid]; idx[mid++] = t; } }
    if (mid === a || mid === b) mid = (a + b) >> 1;
    const L = used; used += 2; meta[node*2] = L; meta[node*2 + 1] = 0; todo.push([L, a, mid], [L + 1, mid, b]);
  }
  return { idx, box: box.slice(0, used*6), meta: meta.slice(0, used*2) };
}

const stack = new Int32Array(128); let hitT = 0, hitI = -1, hitBack = false;
// any: 막혔는지만 본다. mask: 걸러 볼 삼각형 표시(1 그림자를 드리움, 2 눈에 보이는 불투명)
function trace(ox, oy, oz, dx, dy, dz, tmax, mask, any) {
  const { box, meta, tri, flag } = S, ix = 1/dx, iy = 1/dy, iz = 1/dz; let sp = 0, node = 0; hitT = tmax; hitI = -1;
  for (;;) {
    const cnt = meta[node*2 + 1];
    if (cnt) {
      const a = meta[node*2];
      for (let i = a; i < a + cnt; i++) {
        if (!(flag[i] & mask)) continue; const o = i*9, e1x = tri[o + 3], e1y = tri[o + 4], e1z = tri[o + 5], e2x = tri[o + 6], e2y = tri[o + 7], e2z = tri[o + 8];
        const px = dy*e2z - dz*e2y, py = dz*e2x - dx*e2z, pz = dx*e2y - dy*e2x, det = e1x*px + e1y*py + e1z*pz; if (det > -1e-12 && det < 1e-12) continue;
        const inv = 1/det, tx = ox - tri[o], ty = oy - tri[o + 1], tz = oz - tri[o + 2], u = (tx*px + ty*py + tz*pz)*inv; if (u < 0 || u > 1) continue;
        const qx = ty*e1z - tz*e1y, qy = tz*e1x - tx*e1z, qz = tx*e1y - ty*e1x, v = (dx*qx + dy*qy + dz*qz)*inv; if (v < 0 || u + v > 1) continue;
        const t = (e2x*qx + e2y*qy + e2z*qz)*inv; if (t > 1e-5 && t < hitT) { if (any) return true; hitT = t; hitI = i; hitBack = det < 0; }
      }
    } else {
      const L = meta[node*2], q = L*6; let t1, t2, lo, hi;
      t1 = (box[q] - ox)*ix; t2 = (box[q + 3] - ox)*ix; lo = Math.min(t1, t2); hi = Math.max(t1, t2); t1 = (box[q + 1] - oy)*iy; t2 = (box[q + 4] - oy)*iy; lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2)); t1 = (box[q + 2] - oz)*iz; t2 = (box[q + 5] - oz)*iz; lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2));
      const inL = hi >= Math.max(lo, 0) && lo < hitT, nL = lo;
      t1 = (box[q + 6] - ox)*ix; t2 = (box[q + 9] - ox)*ix; lo = Math.min(t1, t2); hi = Math.max(t1, t2); t1 = (box[q + 7] - oy)*iy; t2 = (box[q + 10] - oy)*iy; lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2)); t1 = (box[q + 8] - oz)*iz; t2 = (box[q + 11] - oz)*iz; lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2));
      const inR = hi >= Math.max(lo, 0) && lo < hitT;
      if (inL && inR) { if (nL < lo) { stack[sp++] = L + 1; node = L; } else { stack[sp++] = L; node = L + 1; } continue; }
      if (inL) { node = L; continue; } if (inR) { node = L + 1; continue; }
    }
    if (!sp) return hitI >= 0; node = stack[--sp];
  }
}

/* ------------------------------------------------------------------ 도구 */

let seed = 1; const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0)/4294967296; };
const radical = (i) => { i = (i << 16 | i >>> 16) >>> 0; i = ((i & 0x55555555) << 1 | (i & 0xAAAAAAAA) >>> 1) >>> 0; i = ((i & 0x33333333) << 2 | (i & 0xCCCCCCCC) >>> 2) >>> 0; i = ((i & 0x0F0F0F0F) << 4 | (i & 0xF0F0F0F0) >>> 4) >>> 0; i = ((i & 0x00FF00FF) << 8 | (i & 0xFF00FF00) >>> 8) >>> 0; return (i >>> 0)*2.3283064365386963e-10; };
const falloff = (l, d) => { let f = 1/Math.max(d**l.decay, 0.01); if (l.distance > 0) { const c = Math.min(1, (d/l.distance)**4); f *= (1 - c)*(1 - c); } return f; };
const roomOf = (x, z) => { let best = 1e9, r = 0; for (let i = 0; i < S.rooms.length; i++) { const q = S.rooms[i], m = Math.max(q.lo[0] - x, x - q.hi[0], q.lo[2] - z, z - q.hi[2]); if (m < best) { best = m; r = i; } } return r; };
// 엔진의 반사용 환경(core/engine.js 의 bakeEnvironment)과 같은 하늘
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a)/(b - a))); return t*t*(3 - 2*t); };
const norm3 = (v) => { const l = Math.hypot(...v); return v.map((x) => x/l); }, SKY1 = norm3([1, 0.15, 0.1]), SKY2 = norm3([-0.8, 0.25, -0.7]);
function sky(x, y, z, out) {
  const k = smooth(-0.5, 0.7, y), a = smooth(0.80, 0.97, x*SKY1[0] + y*SKY1[1] + z*SKY1[2]), b = smooth(0.95, 0.99, x*SKY2[0] + y*SKY2[1] + z*SKY2[2]);
  out[0] = (0.42 + 0.15*k + 0.9*a + 2.2*b)*S.env; out[1] = (0.36 + 0.185*k + 1.25*a + 1.45*b)*S.env; out[2] = (0.29 + 0.20*k + 1.35*a + 0.75*b)*S.env;
}
const reach = (d) => { const t = Math.min(1, d/S.reach); return Math.sqrt(t)*(0.35 + 0.65*t); }; // 가까운 곳이 막혀 있을수록 주변광이 적다

// 점에서 조명이 보이는 정도(0~1)
function visible(l, x, y, z, n, k0) {
  if (l.loose) { const q = S.rooms[l.room]; if (x > q.lo[0] - 0.05 && x < q.hi[0] + 0.05 && z > q.lo[2] - 0.05 && z < q.hi[2] + 0.05) return 1; } // 자기 방에서만 물건에 가리지 않는다
  let ok = 0; const r = l.radius, own = l.outside ? S.rooms[l.room] : null;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5)/n, v = (radical(i) + k0) % 1, cy = 1 - 2*u, s = Math.sqrt(1 - cy*cy), f = v*6.2831853; let dx = l.pos[0] + r*s*Math.cos(f) - x, dy = l.pos[1] + r*cy - y, dz = l.pos[2] + r*s*Math.sin(f) - z; const d = Math.hypot(dx, dy, dz) || 1e-6; dx /= d; dy /= d; dz /= d;
    let t = d - l.near;
    if (own) { // 벽 바깥에 놓인 보조 조명(되튄 빛을 흉내낸 것)은 방 안의 물건만 가린다
      if (x < own.lo[0] - 0.05 || x > own.hi[0] + 0.05 || z < own.lo[2] - 0.05 || z > own.hi[2] + 0.05) return 0;
      if (dx) t = Math.min(t, ((dx > 0 ? own.hi[0] : own.lo[0]) - x)/dx - 0.02); if (dz) t = Math.min(t, ((dz > 0 ? own.hi[2] : own.lo[2]) - z)/dz - 0.02); if (dy) t = Math.min(t, ((dy > 0 ? 2.4 : 0) - y)/dy - 0.02);
    }
    if (t <= 0 || !trace(x, y, z, dx, dy, dz, t, 1, true)) ok++;
  }
  return ok/n;
}

// 앞 단계에서 구한 전체 밝기를 읽는다: 벽이면 펼친 그림, 아니면 3차원 그림
const E = new Float32Array(3);
function lookup(x, y, z, nx, ny, nz) {
  const r = roomOf(x + nx*0.05, z + nz*0.05), R = S.rooms[r], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); let f = -1, off = 1, a = 0, b = 0;
  if (ay > 0.93) { f = ny > 0 ? 0 : 1; off = ny > 0 ? y : 2.4 - y; a = x; b = z; } else if (ax > 0.93) { f = nx > 0 ? 2 : 3; off = nx > 0 ? x - R.planes[0] : R.planes[1] - x; a = z; b = y; } else if (az > 0.93) { f = nz > 0 ? 4 : 5; off = nz > 0 ? z - R.planes[2] : R.planes[3] - z; a = x; b = y; }
  const q = f < 0 ? null : R.rects[f];
  if (q && q[2] > 0 && off > -0.03 && off < R.near) { const W = S.atlas[0], H = S.atlas[1], i = Math.min(W - 1, Math.max(0, Math.floor((q[0] + a*q[2])*W))), j = Math.min(H - 1, Math.max(0, Math.floor((q[1] + b*q[3])*H))), o = (j*W + i)*3; E[0] = S.wallE[o]; E[1] = S.wallE[o + 1]; E[2] = S.wallE[o + 2]; return; }
  const { origin, size, cell } = S.grid, i = cl((x + nx*0.075 - origin[0])/cell[0], size[0]), j = cl((y + ny*0.075 - origin[1])/cell[1], size[1]), k = cl((z + nz*0.075 - origin[2])/cell[2], size[2]), o = ((k*size[1] + j)*size[0] + i);
  const dx = S.volD[o*3], dy = S.volD[o*3 + 1], dz = S.volD[o*3 + 2], m = Math.min(0.98, Math.hypot(dx, dy, dz)), g = Math.max(1e-3, 0.5 + 0.5*(nx*dx + ny*dy + nz*dz)/Math.max(m, 1e-3)), e = 1 + 2*m, h = (1 - m)/(1 + m), c = h + (1 - h)*(e + 1)*g**e;
  E[0] = S.volE[o*3]*c; E[1] = S.volE[o*3 + 1]*c; E[2] = S.volE[o*3 + 2]*c;
}
const cl = (v, n) => Math.min(n - 1, Math.max(0, Math.floor(v)));

/* ------------------------------------------------------------------ 일 */

const job = {
  scene({ P, flag, albedo, ...rest }) {
    const t0 = performance.now(), b = build(P), n = P.length/9, tri = new Float32Array(n*9), F = new Uint8Array(n), A = new Float32Array(n*3), N = new Float32Array(n*3);
    for (let i = 0; i < n; i++) { const s = b.idx[i], o = i*9, q = s*9; for (let k = 0; k < 3; k++) { tri[o + k] = P[q + k]; tri[o + 3 + k] = P[q + 3 + k] - P[q + k]; tri[o + 6 + k] = P[q + 6 + k] - P[q + k]; A[i*3 + k] = albedo[s*3 + k]; } F[i] = flag[s]; const x = tri[o + 4]*tri[o + 8] - tri[o + 5]*tri[o + 7], y = tri[o + 5]*tri[o + 6] - tri[o + 3]*tri[o + 8], z = tri[o + 3]*tri[o + 7] - tri[o + 4]*tri[o + 6], l = Math.hypot(x, y, z) || 1; N[i*3] = x/l; N[i*3 + 1] = y/l; N[i*3 + 2] = z/l; }
    S = { ...rest, box: b.box, meta: b.meta, tri, flag: F, albedo: A, normal: N }; return { ms: Math.round(performance.now() - t0) };
  },
  light({ wallE, volE, volD }) { Object.assign(S, { wallE, volE, volD }); return {}; },

  // 펼친 그림의 점: 실제로 보이는 면을 찾고, 조명마다 닿는 정도를 구한다. points: [x, y, z, 면, 방]
  surface({ points, nMain, nFill }) {
    const n = points.length/5, K = S.lights.length, at = new Float32Array(n*3), valid = new Uint8Array(n), V = new Float32Array(n), M = new Float32Array(n*K);
    for (let i = 0; i < n; i++) {
      const f = points[i*5 + 3], r = points[i*5 + 4], [nx, ny, nz] = NORMAL[f]; let x = points[i*5], y = points[i*5 + 1], z = points[i*5 + 2]; seed = i*7919 + f*31 + r*131 + 17;
      const h = S.rooms[r].near + 0.004; // 벽 앞의 얇은 판(타일, 덧댄 마루)이 있으면 그 겉면에서 시작한다
      let out = h; if (trace(x + nx*h, y + ny*h, z + nz*h, -nx, -ny, -nz, h + 0.05, 2, false)) { if (hitBack) { continue; } out = h - hitT; } else out = 0;
      x += nx*(out + 0.004); y += ny*(out + 0.004); z += nz*(out + 0.004); at[i*3] = x; at[i*3 + 1] = y; at[i*3 + 2] = z;
      let back = 0; for (let k = 0; k < 12; k++) { const u = (k + 0.5)/12, v = radical(k)*6.2831853, s = Math.sqrt(u), c = Math.sqrt(1 - u), [dx, dy, dz] = around(nx, ny, nz, s*Math.cos(v), s*Math.sin(v), c); if (trace(x, y, z, dx, dy, dz, 30, 2, false) && hitBack && hitT < 1.5) back++; }
      if (back > 3) continue; valid[i] = 1;
      for (let k = 0; k < K; k++) {
        const l = S.lights[k], dx = l.pos[0] - x, dy = l.pos[1] - y, dz = l.pos[2] - z, d = Math.hypot(dx, dy, dz), c = (dx*nx + dy*ny + dz*nz)/d, main = S.rooms[r].main === k; if (l.distance > 0 && d >= l.distance && !main) continue; if (!main && c <= 0) continue;
        const v = c <= -0.02 && main ? -1 : visible(l, x, y, z, main ? nMain : nFill, rnd()); if (main) V[i] = v; if (v > 0 && c > 0) M[i*K + k] = v*falloff(l, d)*c;
      }
    }
    return { at, valid, V, M };
  },
  // 펼친 그림의 간접광: 반구로 광선을 쏴 주변광 가림과 되튄 빛을 모은다
  gather({ at, meta, n: N, salt }) {
    const n = at.length/3, out = new Float32Array(n*3), env = new Float32Array(n*3), open = new Float32Array(n*3), c = new Float32Array(3);
    for (let i = 0; i < n; i++) {
      const f = meta[i*2], [nx, ny, nz] = NORMAL[f], x = at[i*3], y = at[i*3 + 1], z = at[i*3 + 2]; seed = i*6007 + salt; const r0 = rnd(), r1 = rnd();
      for (let k = 0; k < N; k++) {
        const u = ((k + 0.5)/N + r0) % 1, v = ((radical(k) + r1) % 1)*6.2831853, s = Math.sqrt(u), [dx, dy, dz] = around(nx, ny, nz, s*Math.cos(v), s*Math.sin(v), Math.sqrt(1 - u)); sky(dx, dy, dz, c); let o = 1;
        if (trace(x, y, z, dx, dy, dz, 30, 2, false)) { o = reach(hitT); if (!hitBack) { const t = hitI, d = hitT; lookup(x + dx*d, y + dy*d, z + dz*d, S.normal[t*3], S.normal[t*3 + 1], S.normal[t*3 + 2]); for (let q = 0; q < 3; q++) out[i*3 + q] += E[q]*S.albedo[t*3 + q]; } }
        for (let q = 0; q < 3; q++) { env[i*3 + q] += c[q]*o; open[i*3 + q] += c[q]; }
      }
      for (let q = 0; q < 3; q++) { out[i*3 + q] /= N; env[i*3 + q] *= Math.PI/N; open[i*3 + q] *= Math.PI/N; }
    }
    return { bounce: out, env, open };
  },
  // 3차원 그림의 칸: 주광원이 닿는 정도와 보조 조명(방향 포함), 물건 속인지
  voxel({ points, nMain, nFill }) {
    const n = points.length/4, K = S.lights.length, valid = new Uint8Array(n), V = new Float32Array(n), M = new Float32Array(n*K);
    for (let i = 0; i < n; i++) {
      const x = points[i*4], y = points[i*4 + 1], z = points[i*4 + 2], r = points[i*4 + 3]; seed = i*7907 + 5; let back = 0;
      for (let k = 0; k < 20; k++) { const [dx, dy, dz] = ball((k + 0.5)/20, radical(k)); if (trace(x, y, z, dx, dy, dz, 30, 2, false) && hitBack) back++; }
      if (back > 5) continue; valid[i] = 1;
      for (let k = 0; k < K; k++) { const l = S.lights[k], main = S.rooms[r].main === k, d = Math.hypot(l.pos[0] - x, l.pos[1] - y, l.pos[2] - z); if (l.distance > 0 && d >= l.distance && !main) continue; const v = visible(l, x, y, z, main ? nMain : nFill, rnd()); if (main) V[i] = v; M[i*K + k] = v*falloff(l, d); }
    }
    return { valid, V, M };
  },
  gatherBall({ points, n: N, salt }) {
    const n = points.length/3, out = new Float32Array(n*3), dir = new Float32Array(n*3), env = new Float32Array(n*3), envDir = new Float32Array(n*3), c = new Float32Array(3);
    for (let i = 0; i < n; i++) {
      const x = points[i*3], y = points[i*3 + 1], z = points[i*3 + 2]; seed = i*5987 + salt; const r0 = rnd(), r1 = rnd();
      for (let k = 0; k < N; k++) {
        const [dx, dy, dz] = ball(((k + 0.5)/N + r0) % 1, (radical(k) + r1) % 1); sky(dx, dy, dz, c); let o = 1;
        if (trace(x, y, z, dx, dy, dz, 30, 2, false)) { o = reach(hitT); if (!hitBack) { const t = hitI, d = hitT; lookup(x + dx*d, y + dy*d, z + dz*d, S.normal[t*3], S.normal[t*3 + 1], S.normal[t*3 + 2]); let l = 0; for (let q = 0; q < 3; q++) { const e = E[q]*S.albedo[t*3 + q]; out[i*3 + q] += e; l += e*LUM[q]; } dir[i*3] += dx*l; dir[i*3 + 1] += dy*l; dir[i*3 + 2] += dz*l; } }
        let l = 0; for (let q = 0; q < 3; q++) { env[i*3 + q] += c[q]*o; l += c[q]*o*LUM[q]; } envDir[i*3] += dx*l; envDir[i*3 + 1] += dy*l; envDir[i*3 + 2] += dz*l;
      }
      for (let q = 0; q < 3; q++) { out[i*3 + q] /= N; dir[i*3 + q] /= N; env[i*3 + q] *= Math.PI/N; envDir[i*3 + q] *= Math.PI/N; } // 모두 π·평균 밝기 단위
    }
    return { bounce: out, dir, env, envDir };
  },
};
const LUM = [0.2126, 0.7152, 0.0722], NORMAL = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]];
function around(nx, ny, nz, a, b, c) { const s = nz >= 0 ? 1 : -1, p = -1/(s + nz), q = nx*ny*p; return [a*(1 + s*nx*nx*p) + b*q + c*nx, a*s*q + b*(s + ny*ny*p) + c*ny, -a*s*nx - b*ny + c*nz]; }
function ball(u, v) { const c = 1 - 2*u, s = Math.sqrt(Math.max(0, 1 - c*c)), f = v*6.2831853; return [s*Math.cos(f), c, s*Math.sin(f)]; }

self.onmessage = ({ data: { id, kind, args } }) => {
  try { const r = job[kind](args), move = Object.values(r).filter((v) => ArrayBuffer.isView(v)).map((v) => v.buffer); self.postMessage({ id, r }, move); } catch (err) { self.postMessage({ id, error: `${kind}: ${err.stack}` }); }
};
