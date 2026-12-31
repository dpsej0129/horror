// 귀신의 몸: 얼굴·손·발(곡면 함수를 메시로 변환), 주름 잡힌 긴 옷, 긴 머리카락, 뼈대와 동작.
// 외부 파일 없이 전부 코드로 만든다. 움직임의 판단은 ai.js, 연출은 scares.js 가 맡는다.
//   const body = createGhostBody({ detail: 0 | 1 | 2 });   // body.root 는 발밑이 원점이고 +z 를 바라본다
//   const veil = createGhostVeil(engine, body);                  // 화면에 흐릿하게 합성한다
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a)*t;
const smooth = (a, b, x) => { const t = clamp((x - a)/(b - a)); return t*t*(3 - 2*t); };

export const GHOST_LAYER = 20;   // 몸은 이 층에만 있어 본 화면에는 직접 그려지지 않는다
export const VEIL_LAYER = 21;    // 합성 면. 주 카메라에만 보인다(거울 등 다른 카메라에는 안 나온다)

function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

/* ------------------------------------------------------------------ 곡면 함수(SDF) 도구 */

function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0)/k; return Math.min(a, b) - h*h*k*0.25; }
function smax(a, b, k) { return -smin(-a, -b, k); }
function sph(x, y, z, cx, cy, cz, r) { return Math.hypot(x - cx, y - cy, z - cz) - r; }
function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
  const px = (x - cx)/rx, py = (y - cy)/ry, pz = (z - cz)/rz, k0 = Math.hypot(px, py, pz);
  const k1 = Math.hypot(px/rx, py/ry, pz/rz); return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0*(k0 - 1)/k1;
}
function cap(x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax)*dx + (y - ay)*dy + (z - az)*dz)/(dx*dx + dy*dy + dz*dz));
  return Math.hypot(x - ax - dx*t, y - ay - dy*t, z - az - dz*t) - lerp(ra, rb, t);
}

// 곡면 함수를 삼각형으로 바꾼다(surface nets). 표면에서 먼 덩어리는 건너뛴다.
function polygonize(f, lo, hi, h) {
  const nx = Math.ceil((hi[0] - lo[0])/h) + 1, ny = Math.ceil((hi[1] - lo[1])/h) + 1, nz = Math.ceil((hi[2] - lo[2])/h) + 1, B = 6;
  const val = new Float32Array(nx*ny*nz).fill(NaN), at = (i, j, k) => (k*ny + j)*nx + i;
  const sample = (i, j, k) => { const q = at(i, j, k), v = val[q]; if (v === v) return v; return (val[q] = f(lo[0] + i*h, lo[1] + j*h, lo[2] + k*h)); };
  const reach = B*h*0.5*Math.sqrt(3)*1.35, id = new Map(), pos = [], idx = [], cells = [];
  for (let bk = 0; bk < nz - 1; bk += B) for (let bj = 0; bj < ny - 1; bj += B) for (let bi = 0; bi < nx - 1; bi += B) {
    if (Math.abs(f(lo[0] + (bi + B/2)*h, lo[1] + (bj + B/2)*h, lo[2] + (bk + B/2)*h)) > reach) continue;
    for (let k = bk; k < Math.min(bk + B, nz - 1); k++) for (let j = bj; j < Math.min(bj + B, ny - 1); j++) for (let i = bi; i < Math.min(bi + B, nx - 1); i++) {
      let mask = 0; const c = [];
      for (let n = 0; n < 8; n++) { const v = sample(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2)); c.push(v); if (v < 0) mask |= 1 << n; }
      if (mask === 0 || mask === 255) continue;
      let x = 0, y = 0, z = 0, m = 0;
      for (const [a, b] of EDGES) {
        if ((c[a] < 0) === (c[b] < 0)) continue;
        const t = c[a]/(c[a] - c[b]); x += lerp(a & 1, b & 1, t); y += lerp((a >> 1) & 1, (b >> 1) & 1, t); z += lerp(a >> 2, b >> 2, t); m++;
      }
      id.set(at(i, j, k), pos.length/3); pos.push(lo[0] + (i + x/m)*h, lo[1] + (j + y/m)*h, lo[2] + (k + z/m)*h); cells.push([i, j, k, c[0] < 0, c[1] < 0, c[2] < 0, c[4] < 0]);
    }
  }
  const quad = (a, b, c, d, flip) => { if (a === undefined || b === undefined || c === undefined || d === undefined) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (const [i, j, k, s0, sx, sy, sz] of cells) {
    if (s0 !== sx && j && k) quad(id.get(at(i, j - 1, k - 1)), id.get(at(i, j, k - 1)), id.get(at(i, j, k)), id.get(at(i, j - 1, k)), !s0);
    if (s0 !== sy && i && k) quad(id.get(at(i - 1, j, k - 1)), id.get(at(i - 1, j, k)), id.get(at(i, j, k)), id.get(at(i, j, k - 1)), !s0);
    if (s0 !== sz && i && j) quad(id.get(at(i - 1, j - 1, k)), id.get(at(i, j - 1, k)), id.get(at(i, j, k)), id.get(at(i - 1, j, k)), !s0);
  }
  const nor = new Float32Array(pos.length), e = h*0.45;
  for (let n = 0; n < pos.length; n += 3) {
    const [x, y, z] = [pos[n], pos[n + 1], pos[n + 2]];
    const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1;
    nor[n] = a/l; nor[n + 1] = b/l; nor[n + 2] = c/l;
  }
  return { pos: new Float32Array(pos), nor, idx };
}
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

/* ------------------------------------------------------------------ 뼈대 */

// 몸 좌표: 키 1.64, +z 가 앞, +x 가 몸의 왼쪽
const EYE_Y = 1.525;
const JOINTS = {
  hips: [null, 0, 0.90, -0.01], spine: ['hips', 0, 1.06, -0.015], chest: ['spine', 0, 1.22, -0.02], neck: ['chest', 0, 1.375, -0.022], head: ['neck', 0, 1.455, -0.012], jaw: ['head', 0, 1.495, 0.005],
  armL: ['chest', 0.146, 1.330, -0.015], foreL: ['armL', 0.200, 1.075, -0.022], handL: ['foreL', 0.232, 0.838, 0.012], fingL: ['handL', 0.238, 0.754, 0.016], tipL: ['fingL', 0.236, 0.716, 0.018],
  armR: ['chest', -0.146, 1.330, -0.015], foreR: ['armR', -0.200, 1.075, -0.022], handR: ['foreR', -0.232, 0.838, 0.012], fingR: ['handR', -0.238, 0.754, 0.016], tipR: ['fingR', -0.236, 0.716, 0.018],
  legL: ['hips', 0.082, 0.86, -0.01], shinL: ['legL', 0.080, 0.465, 0.002], footL: ['shinL', 0.080, 0.080, -0.022],
  legR: ['hips', -0.082, 0.86, -0.01], shinR: ['legR', -0.080, 0.465, 0.002], footR: ['shinR', -0.080, 0.080, -0.022],
};
const NAMES = Object.keys(JOINTS), BONE = Object.fromEntries(NAMES.map((n, k) => [n, k]));

function buildSkeleton() {
  const bones = {}, list = [];
  for (const n of NAMES) {
    const [parent, x, y, z] = JOINTS[n], b = new THREE.Bone(); b.name = n; const p = parent ? JOINTS[parent] : [0, 0, 0, 0];
    b.position.set(x - p[1], y - p[2], z - p[3]); if (parent) bones[parent].add(b); bones[n] = b; list.push(b); b.userData.rest = b.position.clone();
  }
  return { bones, skeleton: new THREE.Skeleton(list) };
}

// weights: [[뼈, 비중], ...] 을 4개까지 줄여 채운다
function skinned(geo, count, weigh, sway) {
  const P = geo.attributes.position.array, si = new Uint16Array(count*4), sw = new Float32Array(count*4), s = new Float32Array(count);
  for (let v = 0; v < count; v++) {
    const x = P[v*3], y = P[v*3 + 1], z = P[v*3 + 2], w = weigh(x, y, z, v).filter((e) => e[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = w.reduce((a, b) => a + b[1], 0) || 1; w.forEach(([b, k], n) => { si[v*4 + n] = BONE[b]; sw[v*4 + n] = k/sum; });
    s[v] = sway ? sway(x, y, z, v) : 0;
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setAttribute('sway', new THREE.BufferAttribute(s, 1));
  return geo;
}

function geometry({ pos, nor, uv, idx }) {
  const g = new THREE.BufferGeometry(), n = pos.length/3;
  g.setAttribute('position', new THREE.BufferAttribute(pos instanceof Float32Array ? pos : new Float32Array(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor instanceof Float32Array ? nor : new Float32Array(nor), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv ? new Float32Array(uv) : new Float32Array(n*2), 2)); g.setIndex(idx);
  return g;
}

/* ------------------------------------------------------------------ 얼굴과 목 */

const EYE = { x: 0.0300, y: -0.002, z: 0.0635, r: 0.0126 };

function headField(x, y0, z) {
  const y = y0 - EYE_Y, ax = Math.abs(x);
  // 두개골, 갸름한 얼굴, 턱
  let d = ell(x, y, z, 0, 0.034, -0.014, 0.0715, 0.080, 0.091);
  d = smin(d, ell(ax, y, z, 0.005, -0.018, 0.027, 0.0520, 0.074, 0.0570), 0.034);
  d = smin(d, ell(ax, y, z, 0.004, -0.070, 0.042, 0.0215, 0.026, 0.0350), 0.040);
  d = smin(d, cap(ax, y, z, 0.0470, -0.042, 0.004, 0.0060, -0.0895, 0.057, 0.0085, 0.0062), 0.034);                // 턱선
  d = smin(d, ell(x, y, z, 0, -0.0935, 0.0650, 0.0085, 0.0085, 0.0100), 0.020);                                    // 턱 끝
  d = smin(d, ell(ax, y, z, 0.0370, -0.0300, 0.0540, 0.0150, 0.0140, 0.0140), 0.034);                             // 광대
  d = smax(d, -ell(ax, y, z, 0.0600, -0.0660, 0.0580, 0.0125, 0.0220, 0.0170), 0.040);                            // 볼의 패임
  // 이마 뼈(안쪽이 들린 슬픈 모양), 눈구멍
  d = smin(d, cap(ax, y, z, 0.0100, 0.0185, 0.0785, 0.0400, 0.0145, 0.0630, 0.0060, 0.0056), 0.022);
  d = smax(d, -ell(ax, y, z, EYE.x, 0.0000, 0.0850, 0.0185, 0.0118, 0.0148), 0.015);
  // 눈꺼풀: 눈알보다 조금 큰 껍질에 아몬드 모양의 틈을 낸다. 위 꺼풀이 무겁게 내려왔다
  let lid = sph(ax, y, z, EYE.x, EYE.y, EYE.z, EYE.r + 0.0016);
  const ex = ax - EYE.x, ey = y - EYE.y, slant = -ex*0.07;
  const almond = Math.max(Math.hypot(ex, ey - slant + 0.0140) - 0.0178, Math.hypot(ex, ey - slant - 0.0170) - 0.0212);
  lid = smax(lid, -almond, 0.0010);
  d = smin(d, lid, 0.0060);
  d = smin(d, cap(ax, y, z, 0.0180, 0.0072, 0.0755, 0.0420, 0.0060, 0.0660, 0.0012, 0.0012), 0.0050);               // 쌍꺼풀 위의 도톰한 살
  d = smax(d, -Math.max(almond, sph(ax, y, z, EYE.x, EYE.y, EYE.z + 0.006, 0.0150)), 0.0010);
  // 코
  d = smin(d, cap(x, y, z, 0, 0.0080, 0.0770, 0, -0.0325, 0.0935, 0.0032, 0.0042), 0.0135);
  d = smin(d, sph(x, y, z, 0, -0.0362, 0.0930, 0.0054), 0.0085);
  d = smin(d, ell(ax, y, z, 0.0074, -0.0388, 0.0850, 0.0040, 0.0042, 0.0062), 0.0065);
  d = smax(d, -ell(ax, y, z, 0.0044, -0.0436, 0.0880, 0.0021, 0.0026, 0.0038), 0.0024);
  // 인중과 입: 살짝 벌어진 입술
  d = smax(d, -cap(x, y, z, 0, -0.0475, 0.0905, 0, -0.0540, 0.0905, 0.0018), 0.0050);
  const droop = ax*ax*2.6, bow = 0.0016*Math.exp(-ax*ax*60000); // 입꼬리가 조금 처진다
  d = smin(d, ell(ax, y + droop + bow, z, 0.0050, -0.0604, 0.0806, 0.0118, 0.0056, 0.0102), 0.0048);
  d = smin(d, ell(x, y + droop, z, 0, -0.0704, 0.0796, 0.0112, 0.0064, 0.0106), 0.0055);
  d = smax(d, -ell(x, y + droop, z, 0, -0.0656, 0.0760, 0.0158, 0.0011 + 0.0007*Math.exp(-ax*ax*12000), 0.0300), 0.0018);
  d = smax(d, -ell(x, y, z, 0, -0.0640, 0.0480, 0.0190, 0.0130, 0.0230), 0.0030);                                 // 입 안
  // 귀
  d = smin(d, smax(ell(ax, y, z, 0.0715, -0.0140, -0.0060, 0.0065, 0.0270, 0.0160), -ell(ax, y, z, 0.0795, -0.0130, -0.0030, 0.0070, 0.0160, 0.0085), 0.004), 0.008);
  // 목, 쇄골, 윗가슴
  d = smin(d, cap(x, y, z, 0, -0.080, -0.018, 0, -0.205, -0.030, 0.0365, 0.0425), 0.028);
  d = smin(d, cap(ax, y, z, 0.0470, -0.060, -0.020, 0.0100, -0.206, 0.012, 0.0075, 0.0062), 0.015);
  d = smax(d, -sph(x, y, z, 0, -0.2140, 0.0360, 0.0140), 0.018);
  d = smin(d, ell(x, y, z, 0, -0.300, -0.030, 0.145, 0.108, 0.068), 0.050);
  d = smin(d, cap(ax, y, z, 0.0150, -0.2170, 0.0160, 0.1250, -0.1950, -0.0150, 0.0065, 0.0085), 0.013);
  return Math.max(d, -0.255 - y);
}

function buildHead(detail) {
  const h = [0.0044, 0.0032, 0.0025][detail], m = polygonize(headField, [-0.165, EYE_Y - 0.262, -0.122], [0.165, EYE_Y + 0.122, 0.116], h);
  const g = geometry(m);
  return skinned(g, m.pos.length/3, (x, y, z) => {
    const r = y - EYE_Y, front = smooth(-0.010, 0.045, z), up = smooth(1.355, 1.450, y - Math.max(0, z)*0.55);
    const line = -0.0656 - x*x*2.6, jaw = front*smooth(0.0016, -0.0016, r - line)*smooth(-0.155, -0.098, r)*smooth(0.062, 0.030, Math.abs(x));
    const low = smooth(1.285, 1.375, y);
    return [['jaw', up*jaw], ['head', up*(1 - jaw)], ['neck', (1 - up)*low], ['chest', (1 - up)*(1 - low)]];
  });
}

/* ------------------------------------------------------------------ 손과 발 */

// 몸의 왼쪽(+x) 손. 손목이 원점, 손가락은 아래, 손바닥은 몸 쪽(-x), 엄지는 앞(+z)
const FINGERS = [[0.0250, 0.0700, 0.10], [0.0085, 0.0780, 0.02], [-0.0085, 0.0720, -0.05], [-0.0245, 0.0560, -0.14]].map(([z, len, fan], n) => {
  const p = [[0.001, -0.0800 + Math.abs(n - 1.2)*0.0030, z]]; let a = 0.16 + n*0.05;
  for (const k of [0.46, 0.31, 0.23]) { const q = p[p.length - 1], l = len*k; p.push([q[0] - Math.sin(a)*l, q[1] - Math.cos(a)*l, q[2] + fan*l]); a += 0.26; }
  return p;
});
function handField(x, y, z) {
  let d = ell(x, y, z, 0.001, -0.046, 0, 0.0135, 0.0440, 0.0350);
  d = smin(d, cap(x, y, z, -0.001, 0.055, -0.002, 0.000, -0.010, 0, 0.0215, 0.0190), 0.022);
  d = smin(d, ell(x, y, z, -0.0060, -0.0340, 0.0190, 0.0110, 0.0250, 0.0140), 0.012);
  let f = 1; const R = [0.0077, 0.0067, 0.0060, 0.0050];
  for (const p of FINGERS) {
    d = smin(d, cap(x, y, z, 0.004, -0.020, p[0][2]*0.45, p[0][0] + 0.0035, p[0][1] + 0.003, p[0][2], 0.0040, 0.0062), 0.010);  // 손등의 힘줄과 관절
    let one = 1; for (let k = 0; k < 3; k++) { one = smin(one, cap(x, y, z, ...p[k], ...p[k + 1], R[k], R[k + 1]), 0.0022); one = smin(one, sph(x, y, z, p[k][0] + 0.0012, p[k][1], p[k][2], R[k] + 0.0007), 0.003); }
    f = Math.min(f, one);
  }
  d = smin(d, f, 0.0075);
  let t = cap(x, y, z, -0.0040, -0.0180, 0.0240, -0.0120, -0.0520, 0.0460, 0.0110, 0.0088);
  t = smin(t, cap(x, y, z, -0.0120, -0.0520, 0.0460, -0.0185, -0.0860, 0.0500, 0.0084, 0.0062), 0.003);
  return Math.max(smin(d, t, 0.012), y - 0.045);
}

function buildHand(detail, side) {
  const [, wx, wy, wz] = JOINTS.handL, m = polygonize(handField, [-0.052, -0.172, -0.048], [0.034, 0.054, 0.066], [0.0046, 0.0032, 0.0024][detail]);
  const n = m.pos.length/3, tilt = -0.15, c = Math.cos(tilt), s = Math.sin(tilt); // 팔의 방향에 맞춰 조금 기울인다
  for (let v = 0; v < n; v++) for (const [a, o] of [[m.pos, 1], [m.nor, 0]]) {
    const x = a[v*3], y = a[v*3 + 1], z = a[v*3 + 2]; a[v*3] = (x*c + y*s + o*wx)*side; a[v*3 + 1] = -x*s + y*c + o*wy; a[v*3 + 2] = z + o*wz;
  }
  if (side < 0) for (let k = 0; k < m.idx.length; k += 3) [m.idx[k + 1], m.idx[k + 2]] = [m.idx[k + 2], m.idx[k + 1]];
  const S = side > 0 ? 'L' : 'R';
  return skinned(geometry(m), n, (x, y, z) => {
    const r = y - wy, palm = smooth(0.012, -0.012, r), thumb = smooth(0.030, 0.040, z - wz)*smooth(-0.045, -0.060, r)*0.5, f = Math.max(thumb, smooth(-0.072, -0.092, r)*smooth(0.045, 0.036, z - wz)), t = smooth(-0.112, -0.130, r)*smooth(0.045, 0.036, z - wz);
    return [[`fore${S}`, 1 - palm], [`hand${S}`, palm*(1 - f)], [`fing${S}`, f*(1 - t)], [`tip${S}`, f*t]];
  });
}

function legField(x, y, z) { // 왼쪽 다리. 발목 x 는 0.08
  const u = x - 0.080;
  let d = cap(x, y, z, 0.080, 0.500, 0.000, 0.080, 0.300, -0.012, 0.050, 0.050);
  d = smin(d, cap(x, y, z, 0.080, 0.300, -0.012, 0.080, 0.085, -0.020, 0.047, 0.0290), 0.03);
  d = smin(d, sph(u, y, z, 0, 0.034, -0.040, 0.030), 0.03);
  d = smin(d, cap(u, y, z, 0.002, 0.052, -0.010, 0.006, 0.020, 0.100, 0.030, 0.0165), 0.03);
  d = smin(d, ell(u, y, z, 0.006, 0.018, 0.092, 0.040, 0.016, 0.034), 0.016);
  for (let k = 0; k < 5; k++) d = smin(d, ell(u, y, z, -0.024 + k*0.0145, 0.012, 0.134 - k*k*0.0021, k ? 0.0065 : 0.0100, 0.0085, 0.0125), 0.006);
  for (const s of [-1, 1]) d = smin(d, sph(u, y, z, s*0.026, 0.082, -0.020, 0.0085), 0.014);
  return Math.max(d, y - 0.52);
}
function buildLeg(detail, side) {
  const m = polygonize(legField, [0.016, -0.004, -0.082], [0.144, 0.526, 0.158], [0.0085, 0.0060, 0.0046][detail]), n = m.pos.length/3, S = side > 0 ? 'L' : 'R';
  if (side < 0) { for (let v = 0; v < n; v++) { m.pos[v*3] *= -1; m.nor[v*3] *= -1; } for (let k = 0; k < m.idx.length; k += 3) [m.idx[k + 1], m.idx[k + 2]] = [m.idx[k + 2], m.idx[k + 1]]; }
  return skinned(geometry(m), n, (x, y) => { const f = smooth(0.105, 0.060, y), k = smooth(0.500, 0.430, y); return [[`foot${S}`, f], [`shin${S}`, (1 - f)*k], [`leg${S}`, (1 - f)*(1 - k)]]; });
}

/* ------------------------------------------------------------------ 옷 */

// [높이, 반너비, 반깊이, 앞뒤 중심]. 목둘레에서 밑단까지
const GOWN = [
  [1.392, 0.060, 0.053, -0.018], [1.384, 0.078, 0.061, -0.019], [1.364, 0.109, 0.068, -0.021], [1.340, 0.140, 0.074, -0.021], [1.300, 0.155, 0.084, -0.018], [1.250, 0.151, 0.096, -0.012],
  [1.195, 0.140, 0.108, -0.003], [1.145, 0.130, 0.106, 0.000], [1.100, 0.121, 0.094, -0.002], [1.085, 0.123, 0.095, -0.003], [1.000, 0.137, 0.106, -0.006], [0.880, 0.156, 0.124, -0.010], [0.720, 0.168, 0.139, -0.010],
  [0.540, 0.176, 0.151, -0.008], [0.380, 0.184, 0.161, -0.006], [0.230, 0.191, 0.170, -0.004],
];
const SEAM = 8.5; // 가슴 밑 솔기의 위치(GOWN 순번)

function catmull(rows, t) {
  const n = rows.length - 1, i = Math.min(n - 1, Math.floor(t)), f = t - i, p = [rows[Math.max(0, i - 1)], rows[i], rows[i + 1], rows[Math.min(n, i + 2)]];
  return p[0].map((_, k) => { const [a, b, c, d] = p.map((r) => r[k]); return 0.5*(2*b + (c - a)*f + (2*a - 5*b + 4*c - d)*f*f + (3*b - a - 3*c + d)*f*f*f); });
}

function buildGown(detail) {
  const R = random(77), nu = [120, 170, 230][detail], nv = [64, 96, 130][detail], TAU = Math.PI*2;
  const ph = Array.from({ length: 16 }, () => R()*TAU);
  const rows = GOWN.length - 1;
  // 부드럽게 솟은 주름과 조금 더 좁은 골
  const pleat = (a) => { const s = Math.sin(a); return s + 0.28*Math.cos(a*2) - 0.10; };
  const point = (u, v) => {
    const a = u*TAU, t = v*rows; let [y, w, dpt, cz] = catmull(GOWN, t);
    const s = Math.sin(a), c = Math.cos(a), skirt = smooth(SEAM, SEAM + 1.4, t), drop = clamp((t - SEAM)/(rows - SEAM));
    // 단면: 어깨는 모서리가 있는 타원, 치마는 원에 가깝다
    const e = lerp(0.86, 1.0, smooth(5, 9, t)), sx = Math.sign(s)*Math.pow(Math.abs(s), e), cz2 = Math.sign(c)*Math.pow(Math.abs(c), e);
    let r = 1, off = 0;
    // 치마 주름: 아래로 갈수록 합쳐지며 커진다. 두 겹의 주름을 어긋나게 섞는다
    const warp = 0.55*Math.sin(a*2 + ph[0] + drop*1.6) + 0.42*Math.sin(a*3 + ph[1] - drop*1.2) + 0.22*Math.sin(a*5 + ph[2] + drop*2.6);
    const big = pleat(a*9 + warp*2.0 + 0.4), mid = pleat(a*17 + warp*2.6 + ph[3] + 0.9*Math.sin(drop*3 + a*2)), slow = Math.sin(a*4 + ph[4] + drop*1.1)*Math.sin(a*3 + ph[5] - drop*2.0);
    const uneven = clamp(0.62 + 0.75*slow, 0.12, 1.3);
    off += skirt*(big*lerp(0.0022, 0.0125, Math.pow(drop, 0.8))*uneven + mid*lerp(0.0030, 0.0030, drop)*(1.15 - 0.6*uneven) + 0.0050*slow*drop);
    off += skirt*0.0034*Math.sin(t*3.1 + 2.4*Math.sin(a*2 + ph[6]) + ph[7])*Math.sin(a*3 + ph[8])*smooth(0.05, 0.4, drop);          // 천이 꺾인 자리
    off += 0.0022*Math.sin(a*46 + warp*6 + ph[6])*Math.exp(-Math.pow((t - SEAM - 0.55)*1.25, 2))*1.4;                            // 솔기 바로 아래의 잔주름
    off -= 0.0042*Math.exp(-Math.pow((t - SEAM)*3.4, 2));                                                                    // 솔기가 눌린 자리
    // 윗몸판: 목둘레에 잡힌 주름, 가슴의 당김
    const bodice = smooth(0.2, 1.2, t)*(1 - smooth(5.5, SEAM - 0.3, t)), front = smooth(0.15, 0.85, c);
    off += bodice*(0.0026*Math.sin(a*52 + 2.0*Math.sin(a*3 + ph[7]))*(0.35 + 0.65*front)*Math.exp(-Math.max(0, t - 2)*0.42) + 0.0042*Math.sin(t*2.6 + s*5.2 + ph[8])*Math.sin(a*3 + ph[9]));
    off += (1 - smooth(6, SEAM, t))*smooth(4, 6, t)*0.0040*Math.sin(a*17 + ph[10] + Math.sin(a*4));
    // 목둘레는 앞이 파이고 뒤가 높다
    y += (1 - smooth(0, 3.2, t))*(-0.020*Math.pow(Math.max(0, c), 3)*1.6 + 0.010*Math.max(0, -c));
    y += 0.0025*Math.sin(a*26 + ph[11])*Math.exp(-t*3);
    // 앞뒤로 조금 비틀리고, 밑단은 고르지 않다
    const sag = skirt*drop*drop; y += sag*(0.014*Math.sin(a*3 + ph[12]) + 0.008*Math.sin(a*7 + ph[13]) - big*0.006);
    r += skirt*0.030*Math.sin(a*2 + ph[14] + drop*1.8)*drop;
    return [(sx*w*r + s*off), y, cz + cz2*dpt*r + c*off];
  };
  const pos = [], nor = [], uv = [], idx = [], e = 0.0012;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i/nu, v = Math.min(1 - 1e-6, Math.pow(j/nv, 0.92)), p = point(u % 1, v), pu = point((u + e) % 1, v), pv = point(u % 1, Math.min(1 - 1e-6, v + e)), pw = point(u % 1, Math.max(0, v - e)), pq = point((u - e + 1) % 1, v);
    const ax = pu[0] - pq[0], ay = pu[1] - pq[1], az = pu[2] - pq[2], bx = pv[0] - pw[0], by = pv[1] - pw[1], bz = pv[2] - pw[2];
    let nx = by*az - bz*ay, ny = bz*ax - bx*az, nz = bx*ay - by*ax; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    pos.push(...p); nor.push(nx, ny, nz); uv.push(u*1.4, p[1]);
    if (i < nu && j < nv) { const q = j*(nu + 1) + i; idx.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); }
  }
  const g = geometry({ pos, nor, uv, idx });
  return skinned(g, pos.length/3, (x, y, z) => {
    const w = [['neck', smooth(1.372, 1.400, y)*0.5], ['chest', smooth(1.13, 1.20, y)], ['spine', smooth(0.98, 1.06, y)*(1 - smooth(1.13, 1.20, y))]];
    const arm = smooth(0.112, 0.158, Math.abs(x))*smooth(1.235, 1.30, y)*0.45; if (arm > 0) w.push([x > 0 ? 'armL' : 'armR', arm]);
    const low = 1 - smooth(0.98, 1.06, y); if (low <= 0) return w;
    // 치마는 두 다리를 부드럽게 따라간다
    const leg = low*smooth(0.90, 0.55, y)*0.62, L = smooth(-0.11, 0.11, x), sh = smooth(0.52, 0.28, y)*0.55;
    w.push(['hips', low - leg], ['legL', leg*L*(1 - sh)], ['legR', leg*(1 - L)*(1 - sh)], ['shinL', leg*L*sh], ['shinR', leg*(1 - L)*sh]);
    return w;
  }, (x, y) => Math.pow(smooth(1.02, 0.20, y), 1.4)*0.8);
}

function buildSleeve(detail, side) {
  const R = random(side > 0 ? 5 : 9), nu = [32, 48, 60][detail], nv = [44, 72, 96][detail], TAU = Math.PI*2, S = side > 0 ? 'L' : 'R';
  const [, sx, sy, sz] = JOINTS.armL, [, ex, ey, ez] = JOINTS.foreL, [, wx, wy, wz] = JOINTS.handL, ph = Array.from({ length: 10 }, () => R()*TAU);
  const path = [[sx - 0.052, sy + 0.012, sz], [sx - 0.012, sy - 0.016, sz], [lerp(sx, ex, 0.30), lerp(sy, ey, 0.30), sz - 0.002], [lerp(sx, ex, 0.66), lerp(sy, ey, 0.66), lerp(sz, ez, 0.66)], [ex, ey, ez - 0.003], [lerp(ex, wx, 0.36), lerp(ey, wy, 0.36), lerp(ez, wz, 0.36)], [lerp(ex, wx, 0.72), lerp(ey, wy, 0.72), lerp(ez, wz, 0.72)], [lerp(ex, wx, 0.92), lerp(ey, wy, 0.92), lerp(ez, wz, 0.92)], [wx - 0.001, wy - 0.004, wz], [wx + 0.004, wy - 0.026, wz + 0.002]];
  const rad = [[0.042], [0.0535], [0.0525], [0.0500], [0.0480], [0.0485], [0.0480], [0.0410], [0.0245], [0.0300]], n = path.length - 1;
  const point = (u, v) => {
    const t = v*n, a = u*TAU, c = catmull(path, t), [r0] = catmull(rad, t), c2 = catmull(path, Math.min(n - 1e-4, t + 0.02)), c1 = catmull(path, Math.max(0, t - 0.02));
    const d = V(c2[0] - c1[0], c2[1] - c1[1], c2[2] - c1[2]).normalize(), x = V(0, 0, 1).addScaledVector(d, -d.z).normalize(), y = V().crossVectors(d, x);
    // 가로로 처진 주름, 세로 잔주름, 소매 끝의 모임
    const twist = a + 0.5*Math.sin(t*1.1 + ph[0]), hang = Math.max(0, Math.sin(a + 0.6));
    let r = r0;
    r += 0.0052*Math.sin(t*5.6 + 1.7*Math.sin(twist + ph[1]) + ph[2])*smooth(1.2, 2.6, t)*(1 - smooth(7.1, 7.9, t))*(0.45 + 0.55*Math.sin(a*1 + ph[3] + t));
    r += 0.0030*Math.sin(t*11.0 + 2.6*Math.sin(twist*2 + ph[4]) + ph[5])*Math.exp(-Math.pow((t - 4.1)*0.9, 2));
    r += 0.0042*Math.sin(twist*5 + ph[6] + t*0.7)*(0.3 + 0.7*smooth(3, 7, t))*(1 - smooth(7.6, 8, t)) + 0.0036*Math.sin(a*11 + ph[7])*Math.exp(-Math.pow((t - 1.1)*1.3, 2));
    r += 0.0030*Math.sin(a*14 + ph[8])*Math.exp(-Math.pow((t - 7.4)*1.6, 2)) + 0.0042*Math.sin(a*9 + ph[9])*smooth(8.1, 9, t);
    r += 0.0110*hang*smooth(5, 6.9, t)*(1 - smooth(7.2, 7.9, t));                                                                  // 소매 끝 위로 처진 천
    return [c[0] + (x.x*Math.cos(a) + y.x*Math.sin(a))*r, c[1] + (x.y*Math.cos(a) + y.y*Math.sin(a))*r, c[2] + (x.z*Math.cos(a) + y.z*Math.sin(a))*r];
  };
  const pos = [], nor = [], uv = [], idx = [], along = [], e = 0.002;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i/nu, v = Math.min(j/nv, 1 - 1e-6), p = point(u, v), A = point(u + e, v), B = point(u - e, v), C = point(u, Math.min(1 - 1e-6, v + e)), D = point(u, Math.max(0, v - e));
    const ax = A[0] - B[0], ay = A[1] - B[1], az = A[2] - B[2], bx = C[0] - D[0], by = C[1] - D[1], bz = C[2] - D[2];
    let nx = by*az - bz*ay, ny = bz*ax - bx*az, nz = bx*ay - by*ax; const l = Math.hypot(nx, ny, nz) || 1;
    pos.push(p[0]*side, p[1], p[2]); nor.push(-nx/l*side, -ny/l, -nz/l); uv.push(u*0.4 + 3, v*0.62); along.push(v*n);
    if (i < nu && j < nv) { const q = j*(nu + 1) + i, tri = [q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2]; if (side > 0) idx.push(tri[0], tri[2], tri[1], tri[3], tri[5], tri[4]); else idx.push(...tri); }
  }
  return skinned(geometry({ pos, nor, uv, idx }), pos.length/3, (x, y, z, v) => {
    const t = along[v], f = smooth(3.2, 4.8, t), h = smooth(8.0, 9.0, t)*0.7, c = (1 - smooth(0.2, 1.7, t))*0.75;
    return [['chest', c], [`arm${S}`, (1 - c)*(1 - f)], [`fore${S}`, (1 - c)*f*(1 - h)], [`hand${S}`, h]];
  }, (x, y, z, v) => 0.10*smooth(4, 7, along[v]));
}

/* ------------------------------------------------------------------ 머리카락 */

function strandTexture() {
  // R: 결의 밝기, G: 좌우 결 기울기, A: 가닥 사이의 틈. 세로(v=1)가 끝이다
  const w = 128, h = 256, R = random(21), data = new Uint8Array(w*h*4), field = new Float32Array(w*h), tone = new Float32Array(w*h);
  for (let n = 0; n < 150; n++) {
    const x0 = R()*w, wob = (R() - 0.5)*9, f = 1 + R()*2, p = R()*6.28, end = 0.62 + 0.38*Math.pow(R(), 0.6), thick = 0.7 + R()*1.9, shade = 0.35 + R()*0.65;
    for (let y = 0; y < h; y++) {
      const v = y/h; if (v > end) break; const x = x0 + wob*Math.sin(v*f*3 + p)*v, th = thick*(1 - smooth(end - 0.25, end, v)*0.8);
      for (let k = -4; k <= 4; k++) { const i = ((Math.round(x + k) % w) + w) % w, d = Math.exp(-Math.pow((Math.round(x + k) - x)/th, 2)); const q = y*w + i; if (d > field[q]) { field[q] = d; tone[q] = shade; } }
    }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y*w + x, edge = smooth(0, 0.14, x/w)*smooth(1, 0.86, x/w), g = field[y*w + (x + 1) % w] - field[y*w + (x + w - 1) % w];
    data[q*4] = 255*clamp(tone[q]*(0.5 + 0.5*field[q])); data[q*4 + 1] = 127.5 + 127*clamp(-g*0.9, -1, 1); data[q*4 + 2] = 255*field[q];
    data[q*4 + 3] = 255*clamp(field[q]*1.5*lerp(edge, 1, 0.15*(1 - y/h)) + (1 - smooth(0.05, 0.30, y/h))*0.45*edge);
  }
  const t = new THREE.DataTexture(data, w, h); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

function buildHair(detail) {
  const R = random(1010), pos = [], nor = [], uv = [], idx = [], rootDist = [], front = [], SEG = [9, 13, 17][detail];
  // 두개골과 어깨 밖으로 밀어낸다
  const push = (p, gap) => {
    for (let k = 0; k < 2; k++) {
      const y = p.y - EYE_Y, q = V(p.x/(0.0735 + gap), (y - 0.034)/(0.080 + gap), (p.z + 0.014)/(0.092 + gap)), l = q.length();
      if (l < 1) { p.x /= l || 1; p.y = EYE_Y + 0.034 + (y - 0.034)/(l || 1); p.z = -0.014 + (p.z + 0.014)/(l || 1); }
      const s = V(p.x/(0.168 + gap), (p.y - 1.235)/(0.128 + gap), (p.z + 0.008)/(0.112 + gap)), m = s.length();
      if (m < 1) { const g = 1/m; p.x *= lerp(1, g, 0.5); p.y = 1.235 + (p.y - 1.235)*lerp(1, g, 0.5); p.z = -0.008 + (p.z + 0.008)*g; }
      const nk = Math.hypot(p.x, p.z + 0.02), nr = 0.058 + gap*0.6; if (p.y < EYE_Y - 0.06 && p.y > 1.33 && nk < nr) { p.x *= nr/nk; p.z = -0.02 + (p.z + 0.02)*nr/nk; }
      // 얼굴 앞은 비운다
      const face = smooth(0.000, 0.030, p.z)*smooth(-0.30, -0.13, y)*smooth(0.075, 0.015, y), lim = lerp(0.047, 0.063, smooth(-0.10, -0.02, y))*face; if (face > 0 && Math.abs(p.x) < lim) p.x += ((p.x < 0 ? -1 : 1)*lim - p.x)*0.45;
    }
    return p;
  };
  // 두개골 표면의 바깥 방향. 표면에서 멀면 null
  const skull = (p, gap) => { const n = V(p.x/(0.0735 + gap), (p.y - EYE_Y - 0.034)/(0.080 + gap), (p.z + 0.014)/(0.092 + gap)); if (n.length() > 1.10) return null; return n.set(n.x/0.0735, n.y/0.080, n.z/0.092).normalize(); };
  // root: 뿌리의 방향(단위 구 위의 점), side: 넘어가는 쪽
  function lock(root, side, { width, length, gap, stray = 0, over = 0, forward = false }) {
    let p = V(root.x*0.0735, EYE_Y + 0.034 + root.y*0.080, -0.014 + root.z*0.092); push(p, gap*0.6);
    const back = smooth(0.25, -0.55, root.z), dir = V(side*lerp(1, 0.22, back), -0.15 - 0.4*(1 - root.y), forward ? 0.12 : lerp(-0.45, -0.25, back)).normalize();
    const hang = 0.060 + Math.pow(R(), 1.3)*0.085, ragged = 0.80 + R()*0.42; length *= ragged;
    const base = pos.length/3, wave = R()*6.28, wf = 5 + R()*6, wa = 0.0016 + R()*0.0030 + stray*0.005, u0 = Math.floor(R()*4)*0.25 + R()*0.1;
    const pts = [p.clone()];
    for (let k = 1; k <= SEG; k++) {
      const f = k/SEG, step = length*(f*f*0.5 + f*0.5 - ((k - 1)/SEG)**2*0.5 - (k - 1)/SEG*0.5), n = skull(p, gap); // 뿌리 쪽을 촘촘히
      dir.y -= step*(n ? 11 : 26); dir.normalize(); if (n) { const o = dir.dot(n); if (o > -0.2) dir.addScaledVector(n, -o - 0.08); }
      if (p.y < EYE_Y - 0.05 && back < 0.6) dir.x += (Math.sign(p.x)*hang - p.x)*2.2; // 앞머리는 뺨 옆으로 떨어져 가슴 앞에 놓인다
      if (p.y < EYE_Y - 0.10 && p.y > 1.24) dir.z += forward ? 0.02 : -0.08;
      p = p.clone().addScaledVector(dir.normalize(), step); p.x += Math.sin(f*wf + wave)*wa*f; p.z += Math.cos(f*wf*0.8 + wave)*wa*f;
      if (over && f > 0.12 && f < 0.6) { p.x -= side*over; push(p, 0.009); } else push(p, gap + (stray ? 0.005 : 0));
      pts.push(p);
    }
    for (let k = 0; k <= SEG; k++) {
      const f = k/SEG, q = pts[k], t = V().subVectors(pts[Math.min(SEG, k + 1)], pts[Math.max(0, k - 1)]).normalize();
      const y = q.y - EYE_Y, o = y > -0.05 ? V(q.x/0.0055, (y - 0.034)/0.0064, (q.z + 0.014)/0.0085) : V(q.x, 0, q.z + 0.03); o.addScaledVector(t, -o.dot(t)).normalize();
      const b = V().crossVectors(t, o).normalize(), w = width*lerp(0.75, 1, smooth(0, 0.2, f))*lerp(1, 0.45, smooth(0.55, 1, f));
      // 묶음이 둥글게 말리도록 가운데를 띄운다
      for (const [m, lift] of [[-0.5, 0], [0, 0.20], [0.5, 0]]) {
        pos.push(q.x + b.x*m*w + o.x*lift*w, q.y + b.y*m*w + o.y*lift*w, q.z + b.z*m*w + o.z*lift*w);
        const nn = o.clone().addScaledVector(b, m*1.1).normalize(); nor.push(nn.x, nn.y, nn.z); uv.push(u0 + (m + 0.5)*(stray ? 0.03 : 0.25), f); rootDist.push(f*length); front.push(q.z);
      }
      if (k < SEG) for (const m of [0, 1]) { const a = base + k*3 + m; idx.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); }
    }
  }
  const N = [150, 220, 300][detail], on = (a, x) => { const c = Math.sqrt(Math.max(0, 1 - x*x)); return V(x, Math.sin(a)*c, Math.cos(a)*c); };
  for (let n = 0; n < N; n++) {
    const layer = n % 3, side = n & 1 ? 1 : -1, top = R() < 0.62; let root;
    if (top) root = on(lerp(0.62, 2.5, Math.pow(R(), 0.85)), side*(0.02 + R()*0.07));                              // 가르마를 따라 이마에서 뒤통수까지
    else { const a = lerp(1.45, 3.7, Math.pow(R(), 0.8)); root = on(a, side*lerp(a > 2.2 ? 0 : 0.35, 0.95, R())); }
    const near = root.z > 0.15; lock(root, side*(top ? 1 : 0.30), { width: (0.020 + R()*0.014)*(near ? 0.75 : 1), length: (0.44 + R()*0.17 - (top ? 0 : 0.07))*(near ? 0.74 : 1), gap: 0.0035 + (top ? layer*0.0040 : 0) + R()*0.002, forward: near && R() < 0.62 });
  }
  for (let n = 0; n < 34; n++) { const x = (n % 17)/8 - 1; lock(on(n < 17 ? 2.75 : 3.25, clamp(x*0.8 + (R() - 0.5)*0.1, -0.9, 0.9)), Math.sign(x || 1), { width: 0.034, length: 0.38 + R()*0.14, gap: 0.003 + R()*0.004 }); } // 목덜미
  for (let n = 0; n < N*0.16; n++) { const side = R() < 0.5 ? 1 : -1; lock(on(lerp(0.65, 2.8, R()), side*R()*0.5), side, { width: 0.0014, length: 0.36 + R()*0.24, gap: 0.011 + R()*0.009, stray: 1, forward: R() < 0.4 }); }
  for (const [a, x, w, o] of [[0.66, 0.05, 0.0040, 0.0030], [0.72, 0.10, 0.0050, 0.0022], [0.64, -0.04, 0.0030, 0.0042], [0.70, -0.09, 0.0065, 0.0018], [0.67, -0.06, 0.0022, 0.0052], [0.69, 0.07, 0.0018, 0.0046]]) lock(on(a, x), Math.sign(x), { width: w, length: 0.42, gap: 0.009, stray: 0.4, over: o, forward: true });
  const g = geometry({ pos, nor, uv, idx });
  return skinned(g, pos.length/3, (x, y, z) => { const h = smooth(1.345, 1.455, y), n = (1 - h)*smooth(1.29, 1.40, y)*0.5; return [['head', h + (1 - h - n)*0.10], ['neck', n], ['chest', (1 - h - n)*0.90]]; },
    (x, y, z, v) => Math.pow(clamp(rootDist[v]/0.55), 1.6)*0.55);
}

function buildScalp(detail) { // 가닥 사이로 두피가 비치지 않게 받치는 어두운 면
  const f = (x, y0, z) => {
    const y = y0 - EYE_Y; let d = ell(x, y, z, 0, 0.034, -0.014, 0.0765, 0.0835, 0.0955);
    const line = 0.078 - Math.pow(Math.abs(x)/0.070, 2)*0.085; d = smax(d, -Math.max(-(z - 0.030 - (y > line ? 1 : 0)*0.2), -(line - y)), 0.006);
    d = smin(d, cap(x, y, z, 0, -0.040, -0.040, 0, -0.150, -0.036, 0.046, 0.030), 0.03); return smax(d, -(y + 0.15), 0.01);
  };
  const m = polygonize(f, [-0.09, EYE_Y - 0.165, -0.125], [0.09, EYE_Y + 0.130, 0.095], [0.0075, 0.0055, 0.0045][detail]);
  return skinned(geometry(m), m.pos.length/3, (x, y) => { const h = smooth(1.36, 1.45, y); return [['head', h], ['neck', 1 - h]]; });
}

/* ------------------------------------------------------------------ 멀리 선 형체 */

// 복도 끝에 어둡게만 보이는 윤곽(목표 이미지 04). 누구인지 알 수 없도록 옷과 머리 모양을 단순하게 둔다
function buildFigure(detail) {
  const J = JOINTS, bone = (x, y, z, a, b, ra, rb) => cap(x, y, z, J[a][1], J[a][2], J[a][3], J[b][1], J[b][2], J[b][3], ra, rb);
  const f = (x0, y, z) => {
    const x = Math.abs(x0); let d = smin(ell(x, y, z, 0, 1.553, -0.008, 0.074, 0.098, 0.090), ell(x, y, z, 0, 1.492, 0.016, 0.052, 0.062, 0.060), 0.03); d = smin(d, sph(x, y, z, 0.073, 1.520, -0.014, 0.016), 0.012);
    d = smin(d, cap(x, y, z, 0, 1.36, -0.022, 0, 1.47, -0.012, 0.056, 0.050), 0.03); let t = cap(x, y, z, 0.03, 1.338, -0.018, 0.142, 1.302, -0.016, 0.062, 0.050);
    t = smin(t, ell(x, y, z, 0, 1.20, -0.014, 0.158, 0.190, 0.108), 0.05); t = smin(t, ell(x, y, z, 0, 0.98, -0.010, 0.150, 0.170, 0.100), 0.06); t = smax(t, 0.868 - y, 0.012); d = smin(d, t, 0.035);
    d = smin(d, bone(x, y, z, 'armL', 'foreL', 0.052, 0.044), 0.022); d = smin(d, bone(x, y, z, 'foreL', 'handL', 0.043, 0.036), 0.012); d = smin(d, cap(x, y, z, 0.233, 0.820, 0.012, 0.236, 0.735, 0.022, 0.030, 0.020), 0.012);
    let l = cap(x, y, z, 0.074, 0.885, -0.008, 0.088, 0.47, 0.002, 0.079, 0.060); l = smin(l, cap(x, y, z, 0.088, 0.47, 0.002, 0.092, 0.075, -0.012, 0.058, 0.052), 0.02); l = smin(l, ell(x, y, z, 0.096, 0.036, 0.036, 0.044, 0.038, 0.118), 0.02); return smin(d, l, 0.018);
  };
  const m = polygonize(f, [-0.32, -0.02, -0.15], [0.32, 1.68, 0.19], [0.020, 0.016, 0.013][detail]);
  const parts = [['hips', 'spine'], ['spine', 'chest'], ['chest', 'neck'], ['neck', 'head'], ...['L', 'R'].flatMap((s) => [[`arm${s}`, `fore${s}`], [`fore${s}`, `hand${s}`], [`hand${s}`, `fing${s}`], [`leg${s}`, `shin${s}`], [`shin${s}`, `foot${s}`]])];
  return skinned(geometry(m), m.pos.length/3, (x, y, z) => {
    if (y > 1.44) return [['head', 1]]; if (y < 0.075) return [[x > 0 ? 'footL' : 'footR', 1]];
    return parts.map(([a, b]) => { const p = J[a], q = J[b], dx = q[1] - p[1], dy = q[2] - p[2], dz = q[3] - p[3], t = clamp(((x - p[1])*dx + (y - p[2])*dy + (z - p[3])*dz)/(dx*dx + dy*dy + dz*dz)), arm = a.startsWith('arm') || a.startsWith('fore'); return [a, Math.exp(-Math.hypot(x - p[1] - dx*t, y - p[2] - dy*t, z - p[3] - dz*t)/(arm ? 0.024 : 0.030))]; });
  });
}

/* ------------------------------------------------------------------ 재질 */

const NOISE = /* glsl */`
float gh(vec3 p){ p = fract(p*0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
float gn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0 - 2.0*f);
  return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y), mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float gf(vec3 p){ return gn(p)*0.55 + gn(p*2.03 + 7.1)*0.28 + gn(p*4.1 + 3.7)*0.17; }`;

function bodyMaterial(params, shared, color, bump = '') {
  const m = new THREE.MeshStandardMaterial(params);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float sway; uniform vec3 uLag; uniform float uClock, uStir; varying vec3 vBind; varying vec3 vBindN;`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vBind = position; vBindN = normal;')
      .replace('#include <skinning_vertex>', /* glsl */`#include <skinning_vertex>
        { float w = sway, t = uClock; vec3 b = position;
          transformed += uLag*w;
          transformed += w*(0.006 + 0.020*uStir)*vec3(sin(t*1.3 + b.y*7.0 + b.z*5.0) + 0.5*sin(t*2.9 + b.x*13.0), 0.25*sin(t*1.9 + b.x*9.0), cos(t*1.1 + b.y*6.0 + b.x*6.0) + 0.5*sin(t*2.3 + b.z*11.0)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uGlow, uKey; uniform float uClock, uFeet, uDim; varying vec3 vBind; varying vec3 vBindN;\n${NOISE}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 b = vBind; float crease = 1.0; ${color} vec3 ownColor = diffuseColor.rgb; diffuseColor.rgb *= uDim*(0.55 + 0.45*crease);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n ${bump}`)
      // 발끝으로 갈수록 사라진다. 알파를 곱한 값으로 내보내 합성할 때 쓴다
      .replace('#include <premultiplied_alpha_fragment>', '{ float a = mix(uFeet, 1.0, smoothstep(0.02, 0.60, vBind.y + (vBind.y > 1.0 ? 1.0 : 0.0))); gl_FragColor = vec4(gl_FragColor.rgb*a, a); }')
      // 스스로 희미하게 빛난다. 앞쪽 위에서 비치는 듯이 음영을 남긴다
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        { float k = dot(normal, normalize(uKey)); float wrap = pow(clamp(k*0.62 + 0.38, 0.0, 1.0), 1.35);
          totalEmissiveRadiance += ownColor*uGlow*(0.08 + 0.92*wrap*wrap)*crease; }`);
  };
  m.customProgramCacheKey = () => `ghost:${params.name}`;
  return m;
}
const BUMP = (h) => `{ float bh = ${h}; vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1);
  normal = normalize(abs(dt)*normal - sign(dt)*(dFdx(bh)*r1 + dFdy(bh)*r2)); }`;

function createMaterialsFor(shared, hairMap) {
  const ey = EYE_Y.toFixed(3);
  // 핏기 없는 살갗: 눈가의 그늘, 마른 입술, 비쳐 보이는 핏줄, 눈썹
  const skin = bodyMaterial({ name: 'skin', color: 0xffffff, roughness: 0.62, metalness: 0 }, shared, /* glsl */`
    float hy = b.y - ${ey}, hx = abs(b.x), isHead = smoothstep(1.24, 1.30, b.y);
    vec3 c = vec3(0.560, 0.505, 0.462);
    float blotch = gf(b*46.0), fine = gn(b*620.0);
    c *= 0.86 + 0.26*blotch; c *= 0.96 + 0.07*fine;
    c = mix(c, vec3(0.40, 0.43, 0.46), 0.30*smoothstep(0.42, 0.72, gf(b*21.0 + 4.0)));
    vec2 e = vec2(hx - ${EYE.x.toFixed(4)}, hy + 0.004);
    float socket = exp(-dot(e*vec2(1.0, 1.25), e*vec2(1.0, 1.25))*2700.0)*isHead*step(0.0, b.z);
    c = mix(c, vec3(0.155, 0.110, 0.118), 0.80*socket);
    float bag = exp(-pow((length((e + vec2(0.0, 0.004))*vec2(1.0, 1.35)) - 0.0205)*230.0, 2.0))*step(e.y, 0.001)*isHead*step(0.03, b.z);
    c *= 1.0 - 0.28*bag;
    float rim = exp(-pow((length(e*vec2(0.72, 1.6) + vec2(0.0, -0.003)) - 0.0098)*620.0, 2.0))*isHead*step(0.05, b.z); c = mix(c, vec3(0.20, 0.095, 0.090), 0.62*rim);
    float dr = hx*hx*2.6, lip = exp(-pow((hy + 0.0652 + dr)*132.0, 4.0))*smoothstep(0.0180, 0.0125, hx)*step(0.055, b.z)*isHead;
    c = mix(c, vec3(0.245, 0.135, 0.138)*(0.82 + 0.36*gn(vec3(b.x*900.0, b.y*90.0, 0.0))), 0.74*lip);
    float gap = exp(-pow((hy + 0.0656 + dr)*1000.0, 2.0))*smoothstep(0.0170, 0.0120, hx)*step(0.055, b.z)*isHead; c *= 1.0 - 0.90*gap;
    float inside = isHead*smoothstep(0.0185, 0.0165, hx)*smoothstep(0.0800, 0.0765, b.z)*(1.0 - smoothstep(0.0, 0.002, abs(hy + 0.0656 + dr) - mix(0.030, 0.0125, smoothstep(0.060, 0.068, b.z)))); c = mix(c, vec3(0.020, 0.008, 0.008), inside); crease *= 1.0 - 0.95*inside;
    float brow = exp(-pow((hy - 0.0205 + 0.16*(hx - 0.012) + 2.2*(hx - 0.022)*(hx - 0.022))*300.0, 2.0))*smoothstep(0.011, 0.018, hx)*smoothstep(0.052, 0.036, hx)*step(0.045, b.z)*isHead;
    c = mix(c, vec3(0.055, 0.042, 0.038), brow*(0.42 + 0.40*gn(vec3(b.x*1500.0 + b.y*900.0, b.y*260.0, 1.0))));
    float vein = 1.0 - smoothstep(0.0, 0.055, abs(gf(b*vec3(34.0, 22.0, 34.0) + 11.0) - 0.5)); c = mix(c, vec3(0.30, 0.34, 0.42), vein*0.22*(1.0 - socket));
    float nailish = (1.0 - isHead)*smoothstep(0.760, 0.690, b.y)*step(0.55, b.y); c = mix(c, vec3(0.38, 0.32, 0.34), 0.40*nailish);
    c = mix(c, c*vec3(0.55, 0.52, 0.52), (1.0 - isHead)*smoothstep(0.10, 0.0, b.y)*gn(b*60.0));
    crease *= 1.0 - 0.28*socket; diffuseColor.rgb = c;`, BUMP('0.00010*gn(vBind*700.0) + 0.00035*gf(vBind*120.0)'));
  // 오래된 무명 잠옷: 올, 얼룩, 젖은 듯 어두운 밑단
  const cloth = bodyMaterial({ name: 'cloth', color: 0xffffff, roughness: 0.94, metalness: 0, side: THREE.DoubleSide }, shared, /* glsl */`
    vec3 c = vec3(0.600, 0.585, 0.525);
    float weave = 0.5 + 0.25*(sin(vUv.x*4200.0) + sin(vUv.y*4200.0)); weave = mix(weave, 0.5, smoothstep(0.0004, 0.0016, fwidth(vUv.y)));
    c *= 0.93 + 0.14*weave; c *= 0.80 + 0.36*gf(b*vec3(17.0, 8.0, 17.0));
    float stain = smoothstep(0.50, 0.74, gf(b*vec3(9.0, 6.0, 9.0) + 5.0)); c = mix(c, vec3(0.40, 0.35, 0.265), stain*0.42);
    float damp = smoothstep(0.62, 0.18, b.y + 0.16*gf(b*vec3(14.0, 4.0, 14.0))); c = mix(c, vec3(0.225, 0.215, 0.195), damp*0.72);
    float seam = exp(-pow((b.y - 1.092)*210.0, 2.0))*step(abs(b.x), 0.150); c *= 1.0 - 0.34*seam;
    float placket = exp(-pow((abs(b.x) - 0.0125)*900.0, 2.0))*step(0.05, b.z)*smoothstep(1.105, 1.112, b.y); c *= 1.0 - 0.30*placket;
    float btn = length(vec2(b.x, mod(b.y - 1.128, 0.046) - 0.023)); float on = step(0.05, b.z)*step(1.128, b.y)*step(b.y, 1.358); c = mix(c, vec3(0.66, 0.63, 0.55), on*smoothstep(0.0056, 0.0050, btn)); c *= 1.0 - 0.55*on*exp(-pow((btn - 0.0062)*900.0, 2.0));
    if (!gl_FrontFacing) { c *= 0.30; crease *= 0.35; }
    diffuseColor.rgb = c*0.56;`, BUMP('0.0022*gf(vBind*vec3(42.0, 22.0, 42.0)) + 0.0004*gn(vBind*vec3(150.0, 95.0, 150.0))'));
  cloth.defines = { ...cloth.defines, USE_UV: '' };
  const strand = (s) => `vec4 hs = texture2D(map, vMapUv); ${s}`;
  const hair = bodyMaterial({ name: 'hair', color: 0xffffff, roughness: 0.46, metalness: 0, side: THREE.DoubleSide, map: hairMap, alphaTest: 0.40 }, shared,
    strand('diffuseColor.rgb = mix(vec3(0.0050, 0.0038, 0.0032), vec3(0.036, 0.026, 0.021), hs.r*hs.r); diffuseColor.a = hs.a; crease *= 0.55 + 0.45*hs.b;'), /* glsl */`{ float g = texture2D(map, vMapUv).g*2.0 - 1.0; normal = normalize(normal + 0.75*g*normalize(dFdx(vMapUv.x)*dFdx(-vViewPosition) + dFdy(vMapUv.x)*dFdy(-vViewPosition) + 1e-7)); }`);
  const scalp = bodyMaterial({ name: 'scalp', color: 0xffffff, roughness: 0.8 }, shared, 'diffuseColor.rgb = vec3(0.0170, 0.0130, 0.0110)*(0.6 + 0.8*gn(vec3(b.x*420.0, b.y*30.0, b.z*90.0)));');
  const eye = bodyMaterial({ name: 'eye', color: 0xffffff, roughness: 0.10, metalness: 0, envMapIntensity: 2.2 }, shared, /* glsl */`
    float r = length(b.xy); vec3 w = mix(vec3(0.215, 0.205, 0.195), vec3(0.15, 0.070, 0.062), smoothstep(0.0066, 0.0118, r)*(0.4 + 0.6*gn(b*900.0)));
    vec3 iris = mix(vec3(0.030, 0.022, 0.018), vec3(0.075, 0.060, 0.052), gn(vec3(atan(b.y, b.x)*9.0, r*500.0, 0.0))); float f = step(0.0, b.z);
    vec3 c = mix(w, iris, f*smoothstep(0.0072, 0.0065, r)); c = mix(c, vec3(0.002), f*smoothstep(0.0033, 0.0028, r)); c *= 1.0 - 0.55*smoothstep(-0.001, 0.0065, b.y); diffuseColor.rgb = c; crease *= 0.75;`);
  return { skin, cloth, hair, scalp, eye };
}

/* ------------------------------------------------------------------ 몸 */

export function createGhostBody({ detail = 1, layer = GHOST_LAYER } = {}) {
  const root = new THREE.Group(); root.name = 'ghost'; const inner = new THREE.Group(); root.add(inner); // inner: 숨쉬기, 기울기
  const { bones, skeleton } = buildSkeleton(); inner.add(bones.hips);
  const shared = { uLag: { value: V(0, 0, 0) }, uClock: { value: 0 }, uStir: { value: 0 }, uFeet: { value: 0.22 }, uDim: { value: 0.42 }, uGlow: { value: new THREE.Color(0, 0, 0) }, uKey: { value: V(-0.35, 0.55, 0.75) } };
  const hairMap = strandTexture(), mats = createMaterialsFor(shared, hairMap), geos = [];
  const add = (geo, mat, order = 0) => { geos.push(geo); const m = new THREE.SkinnedMesh(geo, mat); m.bind(skeleton, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.renderOrder = order; m.layers.set(layer); inner.add(m); return m; };
  inner.updateMatrixWorld(true); skeleton.calculateInverses();
  const steps = [() => add(buildHead(detail), mats.skin), () => add(buildScalp(detail), mats.scalp), () => add(buildHair(detail), mats.hair, 1), () => add(buildGown(detail), mats.cloth),
    ...[1, -1].flatMap((s) => [() => add(buildHand(detail, s), mats.skin), () => add(buildLeg(detail, s), mats.skin), () => add(buildSleeve(detail, s), mats.cloth)]), () => { figure = add(buildFigure(detail), mats.scalp); setForm(form); }];
  let figure = null, form = 'gown'; const setForm = (f) => { form = f; for (const o of inner.children) if (o.isMesh) o.visible = (o === figure) === (f === 'figure'); eyes.forEach((e) => { e.visible = f !== 'figure'; }); }; // 'gown': 가까이서 본 모습, 'figure': 멀리 선 윤곽
  const eyeGeo = new THREE.SphereGeometry(EYE.r, 28, 20); eyeGeo.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(eyeGeo.attributes.position.count), 1)); geos.push(eyeGeo);
  const eyes = [1, -1].map((s) => { const m = new THREE.Mesh(eyeGeo, mats.eye), [, hx, hy, hz] = JOINTS.head; m.position.set(s*EYE.x - hx, EYE_Y + EYE.y - hy, EYE.z - hz); bones.head.add(m); return m; });
  eyes.forEach((e) => e.layers.set(layer));

  // 만드는 데 시간이 걸리므로 한 부분씩 나눠 만든다. finish() 는 남은 것을 바로 끝낸다
  let done = () => {}, disposed = false; const ready = new Promise((r) => { done = r; });
  const next = () => { if (disposed || !steps.length) return false; steps.shift()(); if (!steps.length) done(); return steps.length > 0; };
  const tick = () => { if (next()) setTimeout(tick, 30); }; setTimeout(tick, 60);

  /* 동작. 값은 모두 부드럽게 따라간다 */
  const pose = { gait: 0, lean: 0, reach: 0, headTilt: 0, headYaw: 0, headPitch: 0, jaw: 0, stir: 0, hunch: 0, crouch: 0 }, want = { ...pose, headTilt: 0.05, headPitch: 0.08 };
  let clock = 0, phase = 0, twitch = 0, twitchWait = 3; const lag = V(0, 0, 0), last = V(NaN, 0, 0), vel = V(0, 0, 0), q = new THREE.Quaternion(), tmp = V(0, 0, 0), look = { x: 0, y: 0 };
  const rot = (n, x, y, z) => bones[n].rotation.set(x, y, z);
  const place = {
    // speed: 실제 이동 속도(m/s). 걸음의 폭을 맞춘다
    update(dt, speed = 0) {
      clock += dt; for (const k of Object.keys(pose)) pose[k] += (want[k] - pose[k])*(1 - Math.exp(-dt*(k === 'reach' || k === 'jaw' ? 5 : 3.5)));
      root.updateMatrixWorld(); tmp.setFromMatrixPosition(root.matrixWorld);
      if (last.x === last.x && dt > 0) { vel.subVectors(tmp, last).divideScalar(dt); if (vel.length() > 8) vel.set(0, 0, 0); } last.copy(tmp);
      q.setFromRotationMatrix(root.matrixWorld).invert(); tmp.copy(vel).multiplyScalar(-0.045).applyQuaternion(q); lag.lerp(tmp, 1 - Math.exp(-dt*4.5)); shared.uLag.value.copy(lag); shared.uLag.value.y = Math.min(0.05, lag.length()*0.25);
      shared.uClock.value = clock; shared.uStir.value = pose.stir;
      phase += speed*dt/0.44*Math.PI; const g = clamp(speed/1.1)*pose.gait, s = Math.sin(phase), c = Math.cos(phase), br = Math.sin(clock*1.15), sl = Math.sin(clock*0.37 + 1), drift = Math.sin(clock*0.61);
      if ((twitchWait -= dt) < 0) { twitchWait = 2.5 + Math.random()*6; twitch = (Math.random() - 0.5)*0.22*(0.3 + pose.stir); } twitch *= Math.exp(-dt*3.2);
      const L = pose.lean, H = pose.hunch, A = pose.reach, C = pose.crouch;
      bones.hips.position.copy(bones.hips.userData.rest); bones.hips.position.y += -Math.abs(s)*0.012*g - C*0.40; bones.hips.position.x += s*0.010*g; bones.hips.position.z -= C*0.10;
      rot('hips', L*0.35 + C*0.25, s*0.06*g + drift*0.012, c*0.022*g + sl*0.010); rot('spine', L*0.35 + H*0.18 + C*0.35, -s*0.05*g, -c*0.02*g - sl*0.008);
      rot('chest', L*0.20 + H*0.22 + br*0.008 + C*0.30, -s*0.05*g, sl*0.006); rot('neck', 0.04 - L*0.15 + H*0.20 + pose.headPitch*0.4 - C*0.2, pose.headYaw*0.4, pose.headTilt*0.4);
      rot('head', 0.05 - L*0.30 + pose.headPitch*0.6 + br*0.006 - C*0.35, pose.headYaw*0.6 + twitch*0.5 + drift*0.02, pose.headTilt*0.6 + twitch + sl*0.015); rot('jaw', pose.jaw*0.34, 0, 0);
      for (const [S, k] of [['L', 1], ['R', -1]]) {
        const w = k*s*g, r = A*(k > 0 ? 1 : 0.86), sw = Math.sin(clock*0.9 + k)*0.012;
        rot(`arm${S}`, -w*0.20 - r*1.18 + L*0.12 + sw, k*r*-0.16, k*(-0.035 - r*0.02 + sl*0.008)); rot(`fore${S}`, -0.10 - Math.max(0, -w)*0.18 - r*0.36, k*-0.05, k*r*-0.05);
        rot(`hand${S}`, r*0.42 + 0.02, k*(0.15 + r*0.9), k*(-0.02)); rot(`fing${S}`, 0, 0, k*(-0.10 + r*0.10 + Math.sin(clock*0.7 + k*2)*0.04)); rot(`tip${S}`, 0, 0, k*(-0.22 - r*0.20));
        rot(`leg${S}`, w*0.36 - L*0.25 - C*1.35, 0, 0); rot(`shin${S}`, Math.max(0, -k*c*g)*0.55 + C*1.5, 0, 0); rot(`foot${S}`, -w*0.14 + 0.02 - C*0.15, 0, 0);
      }
      look.x += (0 - look.x)*Math.min(1, dt*2); eyes.forEach((e) => e.rotation.set(place.gaze.pitch, place.gaze.yaw, 0));
    },
    gaze: { yaw: 0, pitch: 0 },
    set(o) { Object.assign(want, o); }, snap(o = {}) { Object.assign(want, o); Object.assign(pose, want); lag.set(0, 0, 0); last.x = NaN; },
  };
  return {
    root, inner, bones, shared, ready, pose: place, get current() { return pose; }, get built() { return !steps.length; }, finish() { while (next()); },
    headPosition(out) { return bones.head.localToWorld(out.set(0, 0.07, 0.05)); },
    get form() { return form; }, setForm(f) { if (f !== form) setForm(f); },
    setGlow(color, k = 1) { shared.uGlow.value.set(color).multiplyScalar(k); },
    dispose() { disposed = true; geos.forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose()); hairMap.dispose(); skeleton.dispose(); root.removeFromParent(); },
  };
}

/* ------------------------------------------------------------------ 합성: 몸을 따로 그린 뒤 흐리게 겹친다 */

const QUAD_VERT = 'out vec2 vUv; void main(){ vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv*2.0 - 1.0, 0.0, 1.0); }';

export function createGhostVeil(engine, body) {
  const { renderer, scene, camera, events } = engine; void events;
  const LOOK = { high: [640, 1152, 4], medium: [448, 832, 2], low: [288, 544, 0] };
  const params = { opacity: 0, soft: 1, shade: 0, glitch: 0, double: 0, halo: 0, gloom: 0 };                       // 0~1 (soft 는 2까지)
  const cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = false; cam.layers.set(GHOST_LAYER);
  let level = null, main = null, half = [], W = 1, H = 1, time = 0;
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const blurMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tA: { value: null }, uDir: { value: new THREE.Vector2() }, uMax: { value: new THREE.Vector2() } }, vertexShader: 'precision highp float;' + QUAD_VERT,
    fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tA; uniform vec2 uDir, uMax; void main(){ vec4 s = vec4(0.0); float w = 0.0; for (int i = -6; i <= 6; i++){ float k = exp(-float(i*i)*0.075); vec2 p = vUv*uMax + uDir*float(i)/6.0; s += texture(tA, clamp(p, vec2(0.0), uMax))*k; w += k; } o = s/w; }',
  });
  const blurScene = new THREE.Scene(), blurMesh = new THREE.Mesh(tri, blurMat); blurMesh.frustumCulled = false; blurScene.add(blurMesh); const blurCam = new THREE.Camera();
  const u = {
    tSharp: { value: null }, tDepth: { value: null }, tSoft: { value: null }, uRect: { value: new THREE.Vector4() }, uMax: { value: new THREE.Vector2() }, uDepth: { value: 0 }, uTime: { value: 0 }, uSoft: { value: 1 },
    uOpacity: { value: 0 }, uShade: { value: 0 }, uShadeColor: { value: new THREE.Color(0.0030, 0.0036, 0.0044) }, uGlitch: { value: 0 }, uDouble: { value: 0 }, uHalo: { value: new THREE.Color(0, 0, 0) }, uGloom: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, fog: false, uniforms: u, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'uniform vec4 uRect; out vec2 vUv; void main(){ vec2 c = position.xy; vUv = c; gl_Position = vec4(mix(uRect.xy, uRect.zw, c), 0.0, 1.0); }',
    fragmentShader: /* glsl */`precision highp float; in vec2 vUv; layout(location = 0) out vec4 o;
      uniform sampler2D tSharp, tDepth, tSoft; uniform vec2 uMax; uniform float uDepth, uTime, uSoft, uOpacity, uShade, uGlitch, uDouble, uGloom; uniform vec3 uShadeColor, uHalo;
      float h1(float n){ return fract(sin(n*127.1)*43758.5453); } float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*45758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + 1.0), f.x), f.y); }
      vec4 grab(vec2 p){ p = clamp(p, vec2(0.0), vec2(1.0)); return mix(texture(tSharp, p*uMax), texture(tSoft, p), clamp(uSoft, 0.0, 1.0)); }
      void main(){
        vec2 p = vUv;
        float row = floor(vUv.y*46.0), beat = floor(uTime*17.0); p.x += uGlitch*(h1(row + beat*7.0) - 0.5)*0.16*step(0.62, h1(row*3.0 + beat)); p.x += uGlitch*0.012*sin(vUv.y*60.0 + uTime*40.0);
        vec4 c = grab(p);
        if (uDouble > 0.001){ vec2 d = vec2(0.030 + 0.010*sin(uTime*7.0), 0.0)*uDouble; c = c*0.60 + grab(p + d)*0.22 + grab(p - d*1.35)*0.18; }
        // 사라질 때 연기처럼 위에서부터 성글어진다
        float n = vn(vec2(vUv.x*7.0, vUv.y*9.0 - uTime*0.55))*0.6 + vn(vec2(vUv.x*19.0, vUv.y*23.0 - uTime*1.1))*0.4, k = uOpacity*1.5 - 0.25;
        float a = uOpacity >= 0.999 ? 1.0 : smoothstep(n - 0.25, n + 0.25, k)*smoothstep(0.0, 0.35, uOpacity);
        c *= a; vec4 wide = texture(tSoft, vUv);
        c.rgb = mix(c.rgb, uShadeColor*c.a, uShade) + uHalo*wide.a*(1.0 - c.a)*a;
        // 귀신 뒤쪽으로 어둠이 고인다. 푸른 기운만 희미하게 남는다
        vec2 q = (vUv - vec2(0.5, 0.52))*vec2(2.0, 1.92); float dark = uGloom*a*pow(clamp(1.0 - dot(q, q), 0.0, 1.0), 1.4); c.rgb += vec3(0.0011, 0.0021, 0.0034)*dark*(1.0 - c.a); c.a += (1.0 - c.a)*dark;
        if (c.a < 0.003 && dot(c.rgb, vec3(1.0)) < 1e-4) discard;
        float d = texture(tDepth, vUv*uMax).r; gl_FragDepth = d >= 0.99999 ? uDepth : d; o = c;
      }`,
  });
  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(quad, material); mesh.name = 'ghostVeil'; mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; mesh.layers.set(VEIL_LAYER); scene.add(mesh); camera.layers.enable(VEIL_LAYER);
  scene.add(body.root); body.root.visible = false;

  function free() { for (const t of [main, ...half]) { t?.depthTexture?.dispose(); t?.dispose(); } main = null; half = []; }
  function allocate() {
    free(); level = engine.quality; const [w, h, samples] = LOOK[level] || LOOK.medium; W = w; H = h;
    main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }); main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    half = [0, 1].map(() => new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  }

  const p4 = new THREE.Vector4(), right = V(0, 0, 0), up = V(0, 0, 0), mid = V(0, 0, 0), clear = new THREE.Color(), crop = new THREE.Matrix4();
  const size = { w: 0.74, y0: -0.16, y1: 1.98 };
  // 화면에서 몸이 차지하는 네모
  function rectOf() {
    right.setFromMatrixColumn(camera.matrixWorld, 0); up.set(0, 1, 0); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    body.root.updateMatrixWorld(); mid.setFromMatrixPosition(body.root.matrixWorld);
    for (const s of [-1, 1]) for (const y of [size.y0, size.y1]) for (const f of [-1, 1]) {
      p4.set(mid.x + right.x*s*size.w - right.z*f*size.w, mid.y + y, mid.z + right.z*s*size.w + right.x*f*size.w, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
      if (p4.w < 0.03) { x0 = y0 = -1; x1 = y1 = 1; continue; }
      x0 = Math.min(x0, p4.x/p4.w); x1 = Math.max(x1, p4.x/p4.w); y0 = Math.min(y0, p4.y/p4.w); y1 = Math.max(y1, p4.y/p4.w);
    }
    return [Math.max(-1, x0), Math.max(-1, y0), Math.min(1, x1), Math.min(1, y1)];
  }

  // 매 프레임, 위치와 자세가 정해진 뒤에 부른다. 아무것도 보이지 않으면 비용이 없다
  function render(dt = 0) {
    time += dt; const on = params.opacity > 0.002 && body.built && camera.parent !== undefined;
    mesh.visible = false; if (!on) return false;
    camera.updateMatrixWorld(); mid.setFromMatrixPosition(body.root.matrixWorld);
    const [x0, y0, x1, y1] = rectOf(); if (x1 - x0 < 0.002 || y1 - y0 < 0.002) return false;
    p4.set(mid.x, 1.0, mid.z, 1).applyMatrix4(camera.matrixWorldInverse); if (p4.z > 0.9) return false; const dist = Math.max(0.15, -p4.z);
    if (level !== engine.quality || !main) allocate();
    const post = engine.postfx.target, pw = (post?.width || 1280)*(x1 - x0)*0.5, ph = (post?.height || 720)*(y1 - y0)*0.5, k = Math.min(1.35, W/pw, H/ph), vw = clamp(Math.round(pw*k), 8, W), vh = clamp(Math.round(ph*k), 8, H);
    cam.matrixWorld.copy(camera.matrixWorld); cam.matrixWorldInverse.copy(camera.matrixWorldInverse); cam.near = camera.near; cam.far = camera.far;
    const sx = 2/(x1 - x0), sy = 2/(y1 - y0); crop.set(sx, 0, 0, -(x1 + x0)/(x1 - x0), 0, sy, 0, -(y1 + y0)/(y1 - y0), 0, 0, 1, 0, 0, 0, 0, 1);
    cam.projectionMatrix.multiplyMatrices(crop, camera.projectionMatrix); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    for (const o of scene.children) if (o.isLight && !o.layers.isEnabled(GHOST_LAYER)) o.layers.enable(GHOST_LAYER);

    const keep = { target: renderer.getRenderTarget(), bg: scene.background, auto: renderer.shadowMap.autoUpdate, alpha: renderer.getClearAlpha(), world: scene.matrixWorldAutoUpdate }; renderer.getClearColor(clear);
    scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0); body.root.visible = true;
    main.viewport.set(0, 0, vw, vh); main.scissor.set(0, 0, vw, vh); main.scissorTest = true;
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, cam);
    body.root.visible = false; scene.background = keep.bg;
    // 흐림: 실제 크기로 약 1.5cm 번지게 한다
    const perMeter = (post?.height || 720)*0.5*camera.projectionMatrix.elements[5]/dist*k, r = clamp(params.soft, 0, 2)*0.021*perMeter;
    u.uMax.value.set(vw/W, vh/H); blurMat.uniforms.uMax.value.copy(u.uMax.value);
    for (const t of half) { t.viewport.set(0, 0, W >> 1, H >> 1); }
    blurMat.uniforms.tA.value = main.texture; blurMat.uniforms.uDir.value.set(r/W, 0); renderer.setRenderTarget(half[0]); renderer.render(blurScene, blurCam);
    blurMat.uniforms.tA.value = half[0].texture; blurMat.uniforms.uDir.value.set(0, r/vh); blurMat.uniforms.uMax.value.set(1, 1); renderer.setRenderTarget(half[1]); renderer.render(blurScene, blurCam);
    renderer.setRenderTarget(keep.target); renderer.setClearColor(clear, keep.alpha); renderer.shadowMap.autoUpdate = keep.auto;

    p4.applyMatrix4(camera.projectionMatrix); u.uDepth.value = clamp(p4.z/p4.w*0.5 + 0.5, 0, 0.99998);
    u.tSharp.value = main.texture; u.tDepth.value = main.depthTexture; u.tSoft.value = half[1].texture; u.uRect.value.set(x0, y0, x1, y1); u.uTime.value = time;
    u.uSoft.value = params.soft; u.uOpacity.value = params.opacity; u.uShade.value = params.shade; u.uGlitch.value = params.glitch; u.uDouble.value = params.double; u.uHalo.value.setRGB(0.030, 0.040, 0.048).multiplyScalar(params.halo); u.uGloom.value = params.gloom;
    mesh.visible = true; return true;
  }

  return { params, render, mesh, uniforms: u, dispose() { free(); quad.dispose(); tri.dispose(); material.dispose(); blurMat.dispose(); mesh.removeFromParent(); body.root.removeFromParent(); } };
}
