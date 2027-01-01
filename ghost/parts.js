// 서연의 몸을 이루는 형태. 목표 이미지 13(전신)과 14(얼굴)의 비율을 그대로 옮겼다. 모두 코드로 만든다.
//   얼굴·손·다리는 곡면 함수를 메시로 바꾸고, 옷은 단면을 이어 만들고, 머리카락은 가닥을 하나씩 늘어뜨린다.
//   머리카락에는 젖은 모습과 가지런한 모습(목표 16)이 함께 들어 있어 셰이더에서 섞는다.
import * as THREE from 'three';

export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a)*t;
export const smooth = (a, b, x) => { const t = clamp((x - a)/(b - a)); return t*t*(3 - 2*t); };
export function random(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0)/4294967296; }; }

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

// 격자의 눈금. fine: [시작, 끝, 간격] 구간만 촘촘하게 나눈다
function axis(lo, hi, h, fine = null) {
  const out = [lo]; let x = lo; while (x < hi) { let s = h; if (fine) { const d = Math.max(fine[0] - x, x - fine[1], 0); s = Math.min(h, fine[2] + d*0.30); } x += s; out.push(x); } return out;
}

// 곡면 함수를 삼각형으로 바꾼다(surface nets). 표면에서 먼 덩어리는 건너뛴다. xs, ys, zs 는 눈금
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
function polygonize(f, xs, ys, zs, eps = 0.0009) {
  const nx = xs.length, ny = ys.length, nz = zs.length, B = 6, val = new Float32Array(nx*ny*nz).fill(NaN), at = (i, j, k) => (k*ny + j)*nx + i;
  const sample = (i, j, k) => { const q = at(i, j, k), v = val[q]; if (v === v) return v; return (val[q] = f(xs[i], ys[j], zs[k])); }, id = new Map(), pos = [], idx = [], cells = [];
  for (let bk = 0; bk < nz - 1; bk += B) for (let bj = 0; bj < ny - 1; bj += B) for (let bi = 0; bi < nx - 1; bi += B) {
    const ei = Math.min(bi + B, nx - 1), ej = Math.min(bj + B, ny - 1), ek = Math.min(bk + B, nz - 1), hx = (xs[ei] - xs[bi])/2, hy = (ys[ej] - ys[bj])/2, hz = (zs[ek] - zs[bk])/2;
    if (Math.abs(f(xs[bi] + hx, ys[bj] + hy, zs[bk] + hz)) > Math.hypot(hx, hy, hz)*1.35) continue;
    for (let k = bk; k < ek; k++) for (let j = bj; j < ej; j++) for (let i = bi; i < ei; i++) {
      let mask = 0; const c = []; for (let n = 0; n < 8; n++) { const v = sample(i + (n & 1), j + ((n >> 1) & 1), k + (n >> 2)); c.push(v); if (v < 0) mask |= 1 << n; }
      if (mask === 0 || mask === 255) continue; let x = 0, y = 0, z = 0, m = 0;
      for (const [a, b] of EDGES) { if ((c[a] < 0) === (c[b] < 0)) continue; const t = c[a]/(c[a] - c[b]); x += lerp(a & 1, b & 1, t); y += lerp((a >> 1) & 1, (b >> 1) & 1, t); z += lerp(a >> 2, b >> 2, t); m++; }
      id.set(at(i, j, k), pos.length/3); pos.push(lerp(xs[i], xs[i + 1], x/m), lerp(ys[j], ys[j + 1], y/m), lerp(zs[k], zs[k + 1], z/m)); cells.push([i, j, k, c[0] < 0, c[1] < 0, c[2] < 0, c[4] < 0]);
    }
  }
  const quad = (a, b, c, d, flip) => { if (a === undefined || b === undefined || c === undefined || d === undefined) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (const [i, j, k, s0, sx, sy, sz] of cells) {
    if (s0 !== sx && j && k) quad(id.get(at(i, j - 1, k - 1)), id.get(at(i, j, k - 1)), id.get(at(i, j, k)), id.get(at(i, j - 1, k)), !s0);
    if (s0 !== sy && i && k) quad(id.get(at(i - 1, j, k - 1)), id.get(at(i - 1, j, k)), id.get(at(i, j, k)), id.get(at(i, j, k - 1)), !s0);
    if (s0 !== sz && i && j) quad(id.get(at(i - 1, j - 1, k)), id.get(at(i, j - 1, k)), id.get(at(i, j, k)), id.get(at(i - 1, j, k)), !s0);
  }
  const nor = new Float32Array(pos.length); for (let n = 0; n < pos.length; n += 3) { const x = pos[n], y = pos[n + 1], z = pos[n + 2], a = f(x + eps, y, z) - f(x - eps, y, z), b = f(x, y + eps, z) - f(x, y - eps, z), c = f(x, y, z + eps) - f(x, y, z - eps), l = Math.hypot(a, b, c) || 1; nor[n] = a/l; nor[n + 1] = b/l; nor[n + 2] = c/l; }
  return { pos: new Float32Array(pos), nor, idx };
}

/* ------------------------------------------------------------------ 뼈대 */

// 몸 좌표: 키 1.64, +z 가 앞, +x 가 몸의 왼쪽(마주 보면 오른쪽)
export const EYE_Y = 1.515, HEAD = 1.04;       // HEAD: 얼굴을 재는 단위의 배율
export const EYE = { x: 0.0310*HEAD, y: -0.0005*HEAD, z: 0.0625*HEAD, r: 0.0126*HEAD };
const HAND = { x: 0.292, y: 0.822, z: 0.006, tilt: -0.24 };
// 손가락: 손목이 원점, 손가락은 아래, 손바닥은 몸 쪽(-x), 엄지는 앞(+z). [마디 네 점]
const FINGERS = [[0.0240, 0.0680, 0.12], [0.0080, 0.0750, 0.03], [-0.0080, 0.0700, -0.05], [-0.0235, 0.0545, -0.15]].map(([z, len, fan], n) => {
  const p = [[0.001, -0.0780 + Math.abs(n - 1.2)*0.0030, z]]; let a = 0.12 + n*0.05;
  for (const k of [0.46, 0.31, 0.23]) { const q = p[p.length - 1], l = len*k; p.push([q[0] - Math.sin(a)*l, q[1] - Math.cos(a)*l, q[2] + fan*l]); a += 0.20; } return p;
});
const THUMB = [[-0.0040, -0.0180, 0.0230], [-0.0110, -0.0480, 0.0430], [-0.0160, -0.0760, 0.0500]];
const handPoint = ([x, y, z]) => { const c = Math.cos(HAND.tilt), s = Math.sin(HAND.tilt); return [x*c + y*s + HAND.x, -x*s + y*c + HAND.y, z + HAND.z]; };

const JOINTS = {
  hips: [null, 0, 0.90, -0.01], spine: ['hips', 0, 1.06, -0.015], chest: ['spine', 0, 1.20, -0.02], neck: ['chest', 0, 1.360, -0.026], head: ['neck', 0, 1.445, -0.014], jaw: ['head', 0, 1.485, 0.005],
};
for (const [S, k] of [['L', 1], ['R', -1]]) {
  const arm = `arm${S}`, fore = `fore${S}`, hand = `hand${S}`;
  JOINTS[arm] = ['chest', k*0.146, 1.323, -0.018]; JOINTS[fore] = [arm, k*0.222, 1.070, -0.022]; JOINTS[hand] = [fore, k*HAND.x, HAND.y, HAND.z];
  FINGERS.forEach((p, n) => { const a = handPoint(p[0]), b = handPoint(p[1]); JOINTS[`f${n}${S}`] = [hand, k*a[0], a[1], a[2]]; JOINTS[`g${n}${S}`] = [`f${n}${S}`, k*b[0], b[1], b[2]]; });
  const a = handPoint(THUMB[0]), b = handPoint(THUMB[1]); JOINTS[`th${S}`] = [hand, k*a[0], a[1], a[2]]; JOINTS[`ti${S}`] = [`th${S}`, k*b[0], b[1], b[2]];
  JOINTS[`leg${S}`] = ['hips', k*0.086, 0.86, -0.01]; JOINTS[`shin${S}`] = [`leg${S}`, k*0.094, 0.465, 0.002]; JOINTS[`foot${S}`] = [`shin${S}`, k*0.102, 0.080, -0.022];
}
export { JOINTS };
const NAMES = Object.keys(JOINTS), BONE = Object.fromEntries(NAMES.map((n, k) => [n, k]));

export function buildSkeleton() {
  const bones = {}, list = [];
  for (const n of NAMES) { const [parent, x, y, z] = JOINTS[n], b = new THREE.Bone(); b.name = n; const p = parent ? JOINTS[parent] : [0, 0, 0, 0]; b.position.set(x - p[1], y - p[2], z - p[3]); if (parent) bones[parent].add(b); bones[n] = b; list.push(b); b.userData.rest = b.position.clone(); }
  return { bones, skeleton: new THREE.Skeleton(list) };
}

// weigh: [[뼈, 비중], ...] 을 4개까지 줄여 채운다. sway: 0(몸에 붙음)~1(끝자락)
function skinned(geo, count, weigh, sway) {
  const P = geo.attributes.position.array, si = new Uint16Array(count*4), sw = new Float32Array(count*4), s = new Float32Array(count);
  for (let v = 0; v < count; v++) {
    const x = P[v*3], y = P[v*3 + 1], z = P[v*3 + 2], w = weigh(x, y, z, v).filter((e) => e[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const sum = w.reduce((a, b) => a + b[1], 0) || 1; w.forEach(([b, k], n) => { si[v*4 + n] = BONE[b]; sw[v*4 + n] = k/sum; }); s[v] = sway ? sway(x, y, z, v) : 0;
  }
  geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); geo.setAttribute('sway', new THREE.BufferAttribute(s, 1)); return geo;
}
const f32 = (a) => (a instanceof Float32Array ? a : new Float32Array(a));
function geometry({ pos, nor, uv, idx }) {
  const g = new THREE.BufferGeometry(), n = pos.length/3; g.setAttribute('position', new THREE.BufferAttribute(f32(pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(f32(nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv ? f32(uv) : new Float32Array(n*2), 2)); g.setIndex(idx); return g;
}
const mirror = (m) => { for (let v = 0; v < m.pos.length; v += 3) { m.pos[v] *= -1; m.nor[v] *= -1; } for (let k = 0; k < m.idx.length; k += 3) [m.idx[k + 1], m.idx[k + 2]] = [m.idx[k + 2], m.idx[k + 1]]; };

/* ------------------------------------------------------------------ 얼굴과 목 */

// 입술선의 높이. 입꼬리가 조금 처진다. x, 결과 모두 얼굴 단위
export const mouthLine = (x) => -0.0655 - x*x*3.2;
// 눈꺼풀이 열린 모양. 음수면 안쪽. ex, ey 는 눈 가운데에서 잰 값
function almond(ex, ey) { const e = ey + 0.0003 + ex*0.020; return Math.max(Math.hypot(ex - 0.0008, e + 0.0174) - 0.0197, Math.hypot(ex - 0.0008, e - 0.0147) - 0.0189); }

function headField(X, Y, Z) {
  const x = X/HEAD, y = (Y - EYE_Y)/HEAD, z = Z/HEAD, ax = Math.sqrt(x*x + 1.4e-5); // ax: 가운데에 골이 지지 않게 둥글린 |x|
  // 두개골, 달걀형 얼굴, 부드러운 턱과 볼
  let d = ell(x, y, z, 0, 0.036, -0.014, 0.0715, 0.0810, 0.0900);
  d = smin(d, ell(x, y, z, 0, -0.0230, 0.0190, 0.0560, 0.0850, 0.0580), 0.030);
  d = smin(d, ell(x, y, z, 0, -0.0690, 0.0290, 0.0385, 0.0345, 0.0440), 0.032);
  d = smin(d, ell(ax, y, z, 0.0040, -0.0930, 0.0590, 0.0110, 0.0105, 0.0150), 0.026);
  d = smin(d, ell(ax, y, z, 0.0350, -0.0300, 0.0440, 0.0200, 0.0240, 0.0225), 0.030);
  d = smin(d, ell(ax, y, z, 0.0375, -0.0440, 0.0080, 0.0140, 0.0280, 0.0280), 0.034);
  // 눈두덩: 눈구멍은 얕게, 눈썹뼈는 낮게
  d = smin(d, cap(ax, y, z, 0.0120, 0.0190, 0.0735, 0.0420, 0.0155, 0.0610, 0.0055, 0.0050), 0.022);
  d = smax(d, -ell(ax, y, z, 0.0300, 0.0010, 0.0905, 0.0190, 0.0105, 0.0160), 0.015);
  const ex = ax - EYE.x/HEAD, ey = y - EYE.y/HEAD, ez = EYE.z/HEAD, er = EYE.r/HEAD, open = almond(ex, ey);
  let lid = sph(ax, y, z, EYE.x/HEAD, EYE.y/HEAD, ez, er + 0.0013); lid = smax(lid, -open, 0.0008);
  d = smin(d, lid, 0.0050);
  d = smin(d, cap(ax, y, z, 0.0190, 0.0082, 0.0735, 0.0430, 0.0066, 0.0635, 0.0014, 0.0012), 0.0055);              // 쌍꺼풀 위의 살
  d = smin(d, cap(ax, y, z, 0.0210, -0.0082, 0.0725, 0.0390, -0.0082, 0.0690, 0.0010, 0.0010), 0.0050);           // 눈 밑의 도톰한 살
  d = smax(d, -Math.max(open, sph(ax, y, z, EYE.x/HEAD, EYE.y/HEAD, ez + 0.0060, 0.0150)), 0.0009);
  d = smax(d, -cap(ax, y, z, 0.0170, -0.0140, 0.0820, 0.0360, -0.0190, 0.0775, 0.0030, 0.0020), 0.0120);          // 눈물 고랑
  // 코: 낮고 둥근 콧등
  d = smin(d, cap(x, y, z, 0, 0.0070, 0.0725, 0, -0.0300, 0.0885, 0.0040, 0.0056), 0.0135);
  d = smin(d, sph(x, y, z, 0, -0.0364, 0.0903, 0.0070), 0.0095);
  d = smin(d, ell(ax, y, z, 0.0088, -0.0392, 0.0815, 0.0052, 0.0050, 0.0080), 0.0060);
  d = smin(d, cap(x, y, z, 0, -0.0410, 0.0925, 0, -0.0465, 0.0840, 0.0026, 0.0024), 0.0040);
  // 입: 도톰하고 다문 입술
  d = smin(d, ell(x, y, z, 0, -0.0620, 0.0580, 0.0270, 0.0200, 0.0240), 0.0200);
  d = smax(d, -cap(x, y, z, 0, -0.0485, 0.0900, 0, -0.0560, 0.0915, 0.0022), 0.0050);
  const droop = ax*ax*3.2, bow = 0.0013*Math.exp(-ax*ax*70000);
  d = smin(d, ell(ax, y + droop + bow, z, 0.0060, -0.0614, 0.0772, 0.0142, 0.0045, 0.0088), 0.0036);
  d = smin(d, ell(x, y + droop*0.7, z, 0, -0.0705, 0.0762, 0.0165, 0.0056, 0.0092), 0.0044);
  d = smax(d, -ell(x, y + droop, z, 0, -0.0655, 0.0850, 0.0205, 0.0006, 0.0200), 0.0014);
  d = smax(d, -ell(x, y, z, 0, -0.0640, 0.0500, 0.0200, 0.0130, 0.0265), 0.0030);                                 // 입 안
  d = smax(d, -cap(ax, y, z, 0.0000, -0.0835, 0.0890, 0.0110, -0.0830, 0.0830, 0.0040), 0.0100);                  // 아랫입술 밑
  // 귀
  d = smin(d, smax(ell(ax, y, z, 0.0725, -0.0130, -0.0080, 0.0070, 0.0280, 0.0165), -ell(ax, y, z, 0.0800, -0.0120, -0.0050, 0.0070, 0.0170, 0.0090), 0.004), 0.008);
  // 목, 쇄골, 윗가슴
  d = smin(d, cap(x, y, z, 0, -0.080, -0.020, 0, -0.205, -0.032, 0.0375, 0.0420), 0.028);
  d = smin(d, cap(ax, y, z, 0.0480, -0.062, -0.022, 0.0100, -0.200, 0.010, 0.0075, 0.0060), 0.016);
  d = smin(d, cap(ax, y, z, 0.0250, -0.1230, -0.0320, 0.0950, -0.1790, -0.0270, 0.0240, 0.0180), 0.030);
  d = smax(d, -sph(x, y, z, 0, -0.2060, 0.0330, 0.0130), 0.018);
  d = smin(d, ell(x, y, z, 0, -0.300, -0.032, 0.134, 0.112, 0.062), 0.050);
  d = smin(d, cap(ax, y, z, 0.0150, -0.2100, 0.0140, 0.1200, -0.1950, -0.0180, 0.0062, 0.0080), 0.013);
  return Math.max(d, -0.262 - y)*HEAD;
}

export function buildHead(detail) {
  const h = [0.0066, 0.0054, 0.0046][detail], hf = [0.0024, 0.0016, 0.0012][detail], e = EYE_Y;
  const m = polygonize(headField, axis(-0.165, 0.165, h, [-0.050, 0.050, hf]), axis(e - 0.276, e + 0.128, h, [e - 0.092, e + 0.022, hf]), axis(-0.122, 0.116, h, [0.056, 0.110, hf]), 0.0006);
  return skinned(geometry(m), m.pos.length/3, (x, y, z) => {
    const r = (y - e)/HEAD, X = x/HEAD, Z = z/HEAD, front = smooth(-0.010, 0.045, Z), up = smooth(1.335, 1.435, y - Math.max(0, z)*0.55), line = mouthLine(X);
    const jaw = front*smooth(0.0014, -0.0014, r - line)*smooth(-0.155, -0.100, r)*smooth(0.066, 0.034, Math.abs(X)), low = smooth(1.265, 1.355, y);
    return [['jaw', up*jaw], ['head', up*(1 - jaw)], ['neck', (1 - up)*low], ['chest', (1 - up)*(1 - low)]];
  });
}

// 윗니. 입이 벌어질 때만 보인다
export function buildTeeth() {
  const pos = [], nor = [], idx = [], n = 10, r = 0.0225;
  for (let k = 0; k <= n*4; k++) {
    const a = (k/(n*4) - 0.5)*1.9, f = Math.abs((k % 4)/4 - 0.5)*2, inset = 0.0006*f*f, c = Math.cos(a), s = Math.sin(a), x = s*(r - inset)*0.92, z = 0.0535 + c*(r - inset);
    for (const [y, o] of [[-0.0575, -0.0018], [-0.0620, 0], [-0.0664 + 0.0004*f*f + 0.0010*Math.abs(a), -0.0006]]) { pos.push((x + s*o)*HEAD, y*HEAD + EYE_Y, (z + c*o)*HEAD); nor.push(s, 0, c); }
    if (k < n*4) for (const j of [0, 1]) { const q = k*3 + j; idx.push(q, q + 1, q + 3, q + 3, q + 1, q + 4); }
  }
  return skinned(geometry({ pos, nor, idx }), pos.length/3, () => [['head', 1]]);
}

// 속눈썹. 눈꺼풀의 가장자리를 따라 심는다
export function buildLashes(detail) {
  const R = random(303), pos = [], nor = [], idx = [], N = [14, 26, 40][detail], rr = EYE.r/HEAD + 0.0016, cx = EYE.x/HEAD, cy = EYE.y/HEAD, cz = EYE.z/HEAD;
  const rim = (ex, up) => { const X = ex - 0.0008, e = up ? Math.sqrt(Math.max(0, 0.0197*0.0197 - X*X)) - 0.0174 : 0.0147 - Math.sqrt(Math.max(0, 0.0189*0.0189 - X*X)); return e - 0.0003 - ex*0.020; };
  for (const side of [1, -1]) for (const up of [true, false]) for (let k = 0; k < (up ? N : N*0.6); k++) {
    const t = (k + R()*0.7)/(up ? N : N*0.6), ex = lerp(-0.0098, 0.0118, t), ey = rim(ex, up), z = Math.sqrt(Math.max(0, rr*rr - ex*ex - ey*ey)), len = (up ? 0.0046 + 0.0026*t : 0.0024)*(0.7 + R()*0.5), w = up ? 0.00034 : 0.00020, out = ex*26 + (R() - 0.5)*0.25;
    const p0 = V(cx + ex, cy + ey, cz + z), dir = V(out*0.9, up ? 0.10 + R()*0.15 : -0.75, 0.95).normalize(), p1 = p0.clone().addScaledVector(dir, len*0.55), p2 = p1.clone().addScaledVector(dir.clone().add(V(0, up ? 0.75 : -0.1, -0.2)).normalize(), len*0.45), q = pos.length/3;
    for (const [p, ww] of [[p0, w], [p1, w*0.8], [p2, 0]]) for (const s of [-1, 1]) { pos.push(side*(p.x + s*ww)*HEAD, p.y*HEAD + EYE_Y, p.z*HEAD); nor.push(0, 0.3, 0.95); }
    idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3, q + 2, q + 3, q + 4);
  }
  return skinned(geometry({ pos, nor, idx }), pos.length/3, () => [['head', 1]]);
}

/* 얼굴의 색. 얼굴 단위(mm)로 그린 그림 두 장: 창백하게 지친 얼굴(14)과 편안해진 얼굴(16) */
export const FACE_BOX = { x: 0.150, y0: -0.125, h: 0.230 };
export function paintFace(size, calm) {
  const cv = document.createElement('canvas'), W = cv.width = size, H = cv.height = Math.round(size*FACE_BOX.h/FACE_BOX.x), c = cv.getContext('2d'), k = W/150, R = random(calm ? 12 : 11);
  c.setTransform(k, 0, 0, -k, W/2, H - 125*k); c.lineCap = c.lineJoin = 'round';
  const smudge = (x, y, rx, ry, rgb, a, rot = 0) => { c.save(); c.translate(x, y); c.rotate(rot); c.scale(rx, ry); const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); for (const [t, q] of [[0, 1], [0.35, 0.80], [0.65, 0.32], [1, 0]]) g.addColorStop(t, `rgba(${rgb},${a*q})`); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); };
  const line = (pts, w, rgb, a) => { c.beginPath(); c.moveTo(...pts[0]); if (pts.length === 2) c.lineTo(...pts[1]); else { for (let n = 1; n < pts.length - 1; n++) { const e = n === pts.length - 2 ? pts[n + 1] : [(pts[n][0] + pts[n + 1][0])/2, (pts[n][1] + pts[n + 1][1])/2]; c.quadraticCurveTo(...pts[n], ...e); } } c.lineWidth = w; c.strokeStyle = `rgba(${rgb},${a})`; c.stroke(); };
  const both = (fn) => { fn(1); fn(-1); };
  c.fillStyle = calm ? '#e0bfab' : '#b9aca7'; c.fillRect(-76, -126, 152, 232);

  // 살갗의 얼룩과 붉은 기
  for (let n = 0; n < 260; n++) { const x = (R() - 0.5)*140, y = -120 + R()*220, r = 3 + R()*11; smudge(x, y, r, r*(0.6 + R()*0.6), calm ? (R() < 0.5 ? '232,172,150' : '238,212,192') : ['142,128,136', '205,194,188', '128,124,136', '176,148,144'][R()*4 | 0], calm ? 0.05 : 0.085, R()*3); }
  both((s) => {
    if (calm) { smudge(s*34, -27, 19, 14, '222,128,108', 0.26); smudge(s*31, 5, 17, 9, '190,130,112', 0.22); smudge(s*30, -9, 16, 6, '196,140,124', 0.20); return; }
    smudge(s*31, 0, 29, 21, '70,52,54', 0.52); smudge(s*31, -1, 24, 16, '62,36,38', 0.55); smudge(s*22, -8, 16, 12, '66,38,40', 0.55, s*0.3); smudge(s*42, -4, 13, 10, '74,42,44', 0.42); smudge(s*30, 7, 19, 6.5, '66,42,46', 0.46); smudge(s*27, -17, 19, 9, '88,64,68', 0.42); smudge(s*30, -13, 18, 7, '92,60,70', 0.34); smudge(s*17, 4, 7, 12, '96,70,76', 0.30);
    smudge(s*46, -40, 16, 32, '92,80,86', 0.50); smudge(s*30, -26, 14, 10, '176,140,138', 0.26); smudge(s*50, 30, 17, 34, '92,82,90', 0.50);
  });
  const shade = calm ? '190,132,112' : '104,84,88', sa = calm ? 0.34 : 1;
  both((s) => { smudge(s*9, -12, 4.5, 17, shade, 0.26*sa); smudge(s*14.5, -40, 3.2, 6.5, shade, 0.44*sa); smudge(s*18, -52, 4, 10, shade, 0.17*sa, s*0.5); smudge(s*22, -67, 4.5, 4.5, shade, 0.34*sa); });
  smudge(0, -80.5, 13, 3.8, shade, 0.46*sa); smudge(0, -47.5, 9, 3, shade, 0.50*sa); smudge(0, -30, 4.2, 15, calm ? '246,222,204' : '222,212,206', 0.34); smudge(0, -90, 10, 7, calm ? '236,196,178' : '204,194,190', 0.24); smudge(0, -36.5, 4.4, 3.8, calm ? '248,214,198' : '222,206,202', 0.40);
  both((s) => smudge(s*5.7, -43.6, 3.9, 2.1, calm ? '96,44,38' : '40,22,24', 0.95, s*0.25));

  // 입술
  const lips = (up) => { c.beginPath(); c.moveTo(-21.5, -66.6); if (up) { c.bezierCurveTo(-15, -63.0, -9, -58.6, -4.2, -58.2); c.quadraticCurveTo(-1.6, -58.6, 0, -59.8); c.quadraticCurveTo(1.6, -58.6, 4.2, -58.2); c.bezierCurveTo(9, -58.6, 15, -63.0, 21.5, -66.6); } else { c.bezierCurveTo(-14, -72.4, -8, -75.0, 0, -75.0); c.bezierCurveTo(8, -75.0, 14, -72.4, 21.5, -66.6); } c.quadraticCurveTo(9, -65.4, 0, -66.0); c.quadraticCurveTo(-9, -65.4, -21.5, -66.6); c.closePath(); };
  for (const up of [true, false]) { c.save(); lips(up); c.shadowColor = `rgba(${calm ? '186,92,84' : '132,104,105'},0.8)`; c.shadowBlur = k*1.1; c.fillStyle = `rgba(${calm ? (up ? '190,130,116' : '208,148,132') : (up ? '108,84,86' : '130,104,106')},${calm ? 0.80 : 0.66})`; c.fill(); c.restore(); c.save(); lips(up); c.clip(); for (let n = 0; n < 46; n++) { const x = (R() - 0.5)*42; line([[x, up ? -56 : -66], [x*1.05 + (R() - 0.5)*1.4, up ? -66 : -77]], 0.14 + R()*0.22, R() < 0.55 ? (calm ? '172,100,90' : '78,46,50') : (calm ? '232,160,148' : '186,160,158'), 0.20 + R()*0.18); } if (!up) smudge(1, -70.2, 11, 2.2, calm ? '250,196,184' : '198,170,168', 0.42); c.restore(); }
  line([[-21.5, -66.8], [-9, -65.4], [0, -66.2], [9, -65.4], [21.5, -66.8]], 0.95, calm ? '126,62,54' : '44,22,26', calm ? 0.62 : 0.88);

  // 눈가: 붉게 지친 테두리, 쌍꺼풀, 눈 밑의 주름
  const rimPts = (up, off) => { const p = []; for (let n = 0; n <= 12; n++) { const X = lerp(-11.9, 12.6, n/12), e = up ? Math.sqrt(Math.max(0, 19.7*19.7 - X*X)) - 17.4 : 14.7 - Math.sqrt(Math.max(0, 18.9*18.9 - X*X)); p.push([31.8 + X*(1 + off*0.018), e - 0.8 + off*(up ? 1 : -1) - X*0.02]); } return p; };
  both((s) => {
    const m = (p) => p.map(([x, y]) => [x*s, y]);
    if (!calm) { line(m(rimPts(false, 0.7)), 2.0, '104,44,46', 0.42); line(m(rimPts(true, 0.8)), 1.8, '84,38,42', 0.46); smudge(s*20, -1.6, 3, 2.4, '122,56,56', 0.55); }
    c.beginPath(); m([...rimPts(true, 0.6), ...rimPts(false, 0.6).reverse()]).forEach((q, k) => (k ? c.lineTo(...q) : c.moveTo(...q))); c.closePath(); c.fillStyle = calm ? 'rgba(126,70,60,0.9)' : 'rgba(66,34,34,0.92)'; c.fill();
    line(m(rimPts(false, 0.2)), 0.7, calm ? '150,86,76' : '92,42,44', 0.60); line(m(rimPts(true, 0.25)), 1.15, '24,15,15', calm ? 0.80 : 0.86); line(m(rimPts(true, 3.4)), 0.75, calm ? '140,86,74' : '70,40,44', 0.55);
    if (!calm) for (const [o, w, a] of [[4.6, 1.6, 0.16], [5.4, 0.8, 0.20], [7.6, 1.2, 0.10]]) line(m(rimPts(false, o)).slice(0, 10), w, '84,46,54', a);
  });

  // 눈썹: 거의 곧고, 안쪽 끝이 살짝 들려 슬퍼 보인다
  both((s) => {
    const at = (t) => [lerp(12.5, 51, t), 17.2 + 5.2*Math.sin(Math.PI*Math.pow(t, 0.85)*0.92) - 4.6*t + (calm ? 0 : 1.6*(1 - t)*(1 - t))], thick = (t) => 3.1*Math.pow(1 - t, 0.55)*smooth(-0.10, 0.12, t) + 0.35;
    for (let n = 0; n <= 14; n++) { const [x, y] = at(n/14); smudge(s*x, y, 5.2, 1.5 + thick(n/14)*1.05, '52,42,40', calm ? 0.20 : 0.26); }
    for (let n = 0; n < 380; n++) { const t = Math.pow(R(), 0.92), [x, y] = at(t), o = (R()*2 - 1)*thick(t), a = lerp(0.42, -0.24, smooth(0, 0.40, t)) - o*0.16 + (R() - 0.5)*0.25, l = lerp(4.2, 6.2, R())*(1 - t*0.35); line([[s*(x - Math.cos(a)*l*0.4), y + o - Math.sin(a)*l*0.4], [s*x, y + o], [s*(x + Math.cos(a - 0.22)*l*0.6), y + o + Math.sin(a - 0.22)*l*0.6]], 0.16 + R()*0.18, calm ? '52,36,30' : '40,32,32', 0.34 + R()*0.32); }
  });

  // 오래된 도자기처럼 가늘게 간 금. 상처로 보이지 않게 벌어진 틈이나 붉은 기는 넣지 않는다
  if (!calm) {
    const crack = (x, y, a, len, w) => { const p = [[x, y]]; let l = 0; while (l < len) { const s = 1.6 + R()*2.6; a += (R() - 0.5)*1.05; x += Math.cos(a)*s; y += Math.sin(a)*s; p.push([x, y]); l += s; if (len > 9 && R() < 0.24) crack(x, y, a + (R() < 0.5 ? 1 : -1)*(0.6 + R()*0.6), len*0.36, w*0.7); } for (let n = 0; n < p.length - 1; n++) { const q = w*(1 - 0.7*n/p.length); line([[p[n][0] + 0.18, p[n][1] + 0.18], [p[n + 1][0] + 0.18, p[n + 1][1] + 0.18]], q*0.8, '226,216,210', 0.20); line([p[n], p[n + 1]], q*1.2, '66,50,54', 0.62); } };
    for (const [x, y, a, l, w] of [[9, 72, -1.7, 30, 0.36], [-14, 66, -1.4, 34, 0.34], [-3, 40, 2.6, 16, 0.26], [26, 50, -0.6, 16, 0.24], [-5, -8, 3.5, 24, 0.28], [-35, -22, -1.7, 26, 0.32], [-44, -30, -0.5, 14, 0.24], [40, -24, -1.9, 34, 0.32], [28, -30, -0.4, 16, 0.22], [-12, -80, -2.4, 14, 0.26], [27, -72, -2.2, 18, 0.28], [-28, -62, 0.8, 14, 0.24], [44, 8, 1.2, 14, 0.2]]) crack(x, y, a, l, w);
  }
  for (let n = 0; n < 2600; n++) { const x = (R() - 0.5)*120, y = -98 + R()*170; c.fillStyle = `rgba(${R() < 0.6 ? (calm ? '180,120,100' : '92,78,80') : '240,230,224'},${0.05 + R()*0.10})`; c.beginPath(); c.arc(x, y, 0.10 + R()*0.18, 0, 7); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}

/* ------------------------------------------------------------------ 손과 다리 */

function handField(x, y, z) {
  let d = ell(x, y, z, 0.001, -0.044, 0, 0.0125, 0.0430, 0.0330);
  d = smin(d, cap(x, y, z, -0.001, 0.060, -0.002, 0.000, -0.010, 0, 0.0210, 0.0180), 0.022);
  d = smin(d, ell(x, y, z, -0.0060, -0.0330, 0.0180, 0.0105, 0.0245, 0.0135), 0.012);
  let f = 1; const R = [0.0074, 0.0064, 0.0056, 0.0045];
  for (const p of FINGERS) {
    d = smin(d, cap(x, y, z, 0.004, -0.020, p[0][2]*0.45, p[0][0] + 0.0032, p[0][1] + 0.003, p[0][2], 0.0038, 0.0058), 0.010);
    let one = 1; for (let k = 0; k < 3; k++) { one = smin(one, cap(x, y, z, ...p[k], ...p[k + 1], R[k], R[k + 1]), 0.0022); one = smin(one, sph(x, y, z, p[k][0] + 0.0010, p[k][1], p[k][2], R[k] + 0.0005), 0.003); }
    f = Math.min(f, one);
  }
  d = smin(d, f, 0.0065); let t = cap(x, y, z, ...THUMB[0], ...THUMB[1], 0.0105, 0.0084); t = smin(t, cap(x, y, z, ...THUMB[1], ...THUMB[2], 0.0080, 0.0056), 0.003);
  return Math.max(smin(d, t, 0.012), y - 0.055);
}
const toLine = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((p[0] - a[0])*dx + (p[1] - a[1])*dy + (p[2] - a[2])*dz)/(dx*dx + dy*dy + dz*dz)); return [Math.hypot(p[0] - a[0] - dx*t, p[1] - a[1] - dy*t, p[2] - a[2] - dz*t), t]; };
export function buildHand(detail, side) {
  const h = [0.0046, 0.0032, 0.0024][detail], m = polygonize(handField, axis(-0.050, 0.034, h), axis(-0.168, 0.062, h), axis(-0.052, 0.064, h), 0.0010), n = m.pos.length/3, S = side > 0 ? 'L' : 'R', c = Math.cos(HAND.tilt), s = Math.sin(HAND.tilt), local = m.pos.slice();
  for (let v = 0; v < n; v++) for (const [a, o] of [[m.pos, 1], [m.nor, 0]]) { const x = a[v*3], y = a[v*3 + 1], z = a[v*3 + 2]; a[v*3] = x*c + y*s + o*HAND.x; a[v*3 + 1] = -x*s + y*c + o*HAND.y; a[v*3 + 2] = z + o*HAND.z; }
  if (side < 0) mirror(m);
  return skinned(geometry(m), n, (_x, _y, _z, v) => {
    const p = [local[v*3], local[v*3 + 1], local[v*3 + 2]], palm = smooth(0.014, -0.010, p[1]), w = []; let best = null, near = 1;
    FINGERS.forEach((q, k) => { for (let j = 0; j < 3; j++) { const [dd] = toLine(p, q[j], q[j + 1]); if (dd < near) { near = dd; best = [k, q]; } } });
    const [t0] = toLine(p, THUMB[0], THUMB[1]), [t1] = toLine(p, THUMB[1], THUMB[2]), th = Math.min(t0 - 0.002, t1);
    if (th < near && p[2] > 0.016) { const f = smooth(-0.014, -0.034, p[1])*smooth(0.014, 0.009, th), g = smooth(-0.044, -0.054, p[1]); w.push([`th${S}`, palm*f*(1 - g)], [`ti${S}`, palm*f*g], [`hand${S}`, palm*(1 - f)]); }
    else { const [k, q] = best, f = smooth(q[0][1] + 0.008, q[0][1] - 0.010, p[1]), g = smooth(q[1][1] + 0.006, q[1][1] - 0.006, p[1]); w.push([`f${k}${S}`, palm*f*(1 - g)], [`g${k}${S}`, palm*f*g], [`hand${S}`, palm*(1 - f)]); }
    w.push([`fore${S}`, 1 - palm]); return w;
  });
}

function legField(X, y, Z) { // 왼쪽 다리. 발끝이 조금 밖을 본다
  const cx = 0.102, k = smooth(0.14, 0.05, y), a = 0.20*k, dx = X - cx, dz = Z + 0.022, x = cx + dx*Math.cos(a) - dz*Math.sin(a), z = -0.022 + dx*Math.sin(a) + dz*Math.cos(a), u = x - cx;
  let d = cap(X, y, Z, 0.093, 0.520, 0.000, 0.095, 0.330, -0.014, 0.047, 0.0455); d = smin(d, cap(X, y, Z, 0.095, 0.330, -0.014, 0.102, 0.090, -0.020, 0.0430, 0.0262), 0.03);
  d = smin(d, sph(u, y, z, 0, 0.032, -0.042, 0.0280), 0.028); d = smin(d, cap(u, y, z, 0, 0.056, -0.012, 0.004, 0.022, 0.092, 0.0275, 0.0150), 0.030);
  d = smin(d, ell(u, y, z, 0.004, 0.018, 0.092, 0.0370, 0.0155, 0.0320), 0.014); d = smax(d, -ell(u, y, z, -0.034, 0.000, 0.030, 0.0180, 0.0140, 0.0400), 0.014);
  for (let n = 0; n < 5; n++) { const tx = -0.0245 + n*0.0142 - (n ? 0 : 0.0015), tz = 0.134 - n*n*0.0022 + (n ? 0 : 0.002), r = n ? 0.0066 - n*0.0003 : 0.0098; let t = cap(u, y, z, tx*0.92, 0.0165, tz - 0.030, tx, 0.0108 + (n ? 0 : 0.0015), tz, r*0.95, r); t = smin(t, ell(u, y, z, tx, r, tz + 0.004, r*1.08, r*0.95, r*1.25), 0.003); d = smin(d, t, 0.0045); }
  for (const s of [-1, 1]) d = smin(d, sph(u, y, z, s*0.0225, 0.078, -0.022, 0.0070), 0.016); return Math.max(d, y - 0.54, -y);
}
export function buildLeg(detail, side) {
  const h = [0.0090, 0.0068, 0.0056][detail], hf = [0.0055, 0.0038, 0.0029][detail], m = polygonize(legField, axis(0.032, 0.190, h, [0.060, 0.170, hf]), axis(-0.004, 0.546, h, [-0.004, 0.070, hf]), axis(-0.084, 0.160, h, [0.060, 0.160, hf]), 0.0012), n = m.pos.length/3, S = side > 0 ? 'L' : 'R'; if (side < 0) mirror(m);
  return skinned(geometry(m), n, (x, y) => { const f = smooth(0.105, 0.060, y), k = smooth(0.500, 0.430, y); return [[`foot${S}`, f], [`shin${S}`, (1 - f)*k], [`leg${S}`, (1 - f)*(1 - k)]]; });
}

/* ------------------------------------------------------------------ 옷 */

// 목둘레에서 밑단까지: [높이, 반너비, 반깊이, 앞뒤 중심]. 허리선 없이 아래로 퍼진다
const GOWN = [
  [1.366, 0.0760, 0.0590, -0.026], [1.362, 0.0870, 0.0630, -0.026], [1.352, 0.1070, 0.0690, -0.025], [1.331, 0.1370, 0.0760, -0.023], [1.286, 0.1540, 0.0860, -0.019], [1.236, 0.1530, 0.0980, -0.012], [1.190, 0.1490, 0.1120, -0.005], [1.140, 0.1470, 0.1160, -0.002],
  [1.070, 0.1490, 0.1140, -0.002], [0.990, 0.1560, 0.1190, -0.003], [0.900, 0.1660, 0.1280, -0.004], [0.790, 0.1780, 0.1370, -0.003], [0.660, 0.1900, 0.1450, -0.001], [0.530, 0.2010, 0.1520, 0.000], [0.390, 0.2130, 0.1580, 0.001], [0.280, 0.2230, 0.1620, 0.002], [0.208, 0.2290, 0.1650, 0.003],
];
function catmull(rows, t) {
  const n = rows.length - 1, i = Math.min(n - 1, Math.floor(t)), f = t - i, a = rows[Math.max(0, i - 1)], b = rows[i], c = rows[i + 1], d = rows[Math.min(n, i + 2)];
  return a.map((_, k) => 0.5*(2*b[k] + (c[k] - a[k])*f + (2*a[k] - 5*b[k] + 4*c[k] - d[k])*f*f + (3*b[k] - a[k] - 3*c[k] + d[k])*f*f*f));
}
// 구김의 높이: 얇은 무명이 말라붙어 생긴 꺾인 자국. 세 방향의 골을 섞는다
const HASH = (() => { const R = random(4242); return Float32Array.from({ length: 4096 }, () => R()); })();
function vnoise(x, y) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u*u*(3 - 2*u), b = v*v*(3 - 2*v), h = (p, q) => HASH[((p*73 + q*151) % 4096 + 4096) % 4096]; return lerp(lerp(h(i, j), h(i + 1, j), a), lerp(h(i, j + 1), h(i + 1, j + 1), a), b); }
const ridge = (x, y) => { const n = vnoise(x, y)*2 - 1; return 1 - Math.sqrt(n*n + 0.05); };

export function buildGown(detail) {
  const R = random(77), nu = [96, 150, 210][detail], nv = [70, 110, 160][detail], TAU = Math.PI*2, ph = Array.from({ length: 16 }, () => R()*TAU), rows = GOWN.length - 1;
  const NECK = 5;
  const point = (u, v, plain) => {
    const a = u*TAU + Math.PI, t = v*rows; let [y, w, dpt, cz] = catmull(GOWN, t); const s = Math.sin(a), c = Math.cos(a), drop = smooth(4, rows - 2, t), e = lerp(1, lerp(0.84, 1.0, smooth(3, 8, t)), smooth(0, 3, t)), sx = Math.sign(s)*Math.pow(Math.abs(s), e), cc = Math.sign(c)*Math.pow(Math.abs(c), e);
    // 넓고 느슨한 세로 주름. 아래로 갈수록 깊어진다
    const warp = 0.6*Math.sin(a*2 + ph[0] + drop*1.3) + 0.35*Math.sin(a*3 + ph[1] - drop), f1 = Math.sin(a*6 + warp*1.6 + ph[2]), f2 = Math.sin(a*11 + warp*2.2 + ph[3] + drop*1.4), f3 = Math.sin(a*3 + ph[4] + drop*0.8);
    let off = drop*(f1*0.0165*(0.60 + 0.5*f3) + f2*0.0055) + drop*drop*0.0070*f3;
    // 가슴에서 겨드랑이로 당긴 주름, 구김
    const body = smooth(1.5, 4, t); off += body*(1 - smooth(6, 10, t))*0.0032*Math.sin(t*2.1 + Math.abs(s)*5 + ph[5])*smooth(0.2, 0.9, Math.abs(s));
    const U = u*7, edgeFade = smooth(0, 0.04, u)*smooth(1, 0.96, u), n1 = ridge(U*0.8 + 0.9*vnoise(U*0.7, y*4), y*4.2 + 3), n2 = ridge(U*1.7 + y*4.5, y*7 - U*0.9), n3 = ridge(U*2.4 - y*9, y*13 + 9); off += edgeFade*body*(0.0050*(n1 - 0.55) + 0.0034*(n2 - 0.55) + 0.0018*(n3 - 0.55));
    y += (1 - smooth(0, 4.2, t))*0.004*Math.max(0, -c);
    const sag = drop*drop*drop; y += sag*(0.008*Math.sin(a*3 + ph[6]) + 0.005*Math.sin(a*5 + ph[7]));
    const p = [sx*w + s*off, y, cz + cc*dpt + c*off], f = plain ? 0 : smooth(0.0, 0.55, c); if (f > 0 && t < NECK) {
      const q = t/NECK, bow = 4*q*(1 - q)*(1 - q), [x1, y1, z1] = point(u, NECK/rows, true), B = point(u, (NECK + 0.05)/rows, true), hk = q*q*q - q*q, x0 = 0.088*s, y0 = 1.366 - 0.088*Math.pow(Math.max(0, c), 1.15), z0 = -0.026 + 0.082*Math.pow(Math.max(0, c), 0.8);
      const n = [lerp(x0, x1, q) + s*bow*0.012 + hk*((B[0] - x1)*20*NECK - x1 + x0), lerp(y0, y1, q) + bow*0.004 + hk*((B[1] - y1)*20*NECK - y1 + y0), lerp(z0, z1, q) + bow*0.007 + hk*((B[2] - z1)*20*NECK - z1 + z0)]; for (let k = 0; k < 3; k++) p[k] = lerp(p[k], n[k], f);
    }
    return p;
  };
  const pos = [], nor = [], uv = [], idx = [], edge = [], e = 0.0010;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i/nu, v = Math.min(1 - 1e-6, Math.pow(j/nv, 0.95)), p = point(u % 1, v), A = point((u + e) % 1, v), Q = point((u - e + 1) % 1, v), C = point(u % 1, Math.min(1 - 1e-6, v + e)), D = point(u % 1, Math.max(0, v - e));
    const ax = A[0] - Q[0], ay = A[1] - Q[1], az = A[2] - Q[2], bx = C[0] - D[0], by = C[1] - D[1], bz = C[2] - D[2]; let nx = by*az - bz*ay, ny = bz*ax - bx*az, nz = bx*ay - by*ax; const l = Math.hypot(nx, ny, nz) || 1;
    pos.push(...p); nor.push(nx/l, ny/l, nz/l); uv.push(u*1.3, p[1]); edge.push(v > 0.5 ? (1 - v)*rows*0.0720 : 1 + v*rows*0.012);
    if (i < nu && j < nv) { const q = j*(nu + 1) + i; idx.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); }
  }
  const g = geometry({ pos, nor, uv, idx }); g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(edge), 1));
  g.userData.coarse = [[2, 2], [3, 4]].map(([cu, cv]) => { // 떨어져서 볼 때: 칸을 건너뛰되 목둘레와 밑단의 줄은 남긴다
    const rowsAt = [0, 1, 2, 4, 6]; while (rowsAt[rowsAt.length - 1] < nv - 3) rowsAt.push(Math.min(nv - 2, rowsAt[rowsAt.length - 1] + cv)); rowsAt.push(nv); const out = [];
    for (let r = 1; r < rowsAt.length; r++) for (let i = 0; i < nu; i += cu) { const a = rowsAt[r - 1]*(nu + 1) + i, b = rowsAt[r]*(nu + 1) + i; out.push(a, b, a + cu, a + cu, b, b + cu); } return out;
  });
  return skinned(g, pos.length/3, (x, y) => {
    const w = [['neck', smooth(1.340, 1.370, y)*0.4], ['chest', smooth(1.12, 1.19, y)], ['spine', smooth(0.98, 1.06, y)*(1 - smooth(1.12, 1.19, y))]], arm = smooth(0.112, 0.152, Math.abs(x))*smooth(1.215, 1.28, y)*0.45; if (arm > 0) w.push([x > 0 ? 'armL' : 'armR', arm]);
    const low = 1 - smooth(0.98, 1.06, y); if (low <= 0) return w; // 치마는 두 다리를 부드럽게 따라간다
    const leg = low*smooth(0.92, 0.60, y)*0.66, L = smooth(-0.21, 0.21, x), sh = smooth(0.56, 0.36, y)*0.50; w.push(['hips', low - leg], ['legL', leg*L*(1 - sh)], ['legR', leg*(1 - L)*(1 - sh)], ['shinL', leg*L*sh], ['shinR', leg*(1 - L)*sh]); return w;
  }, (x, y) => Math.pow(smooth(1.02, 0.18, y), 1.35));
}

export function buildSleeve(detail, side) {
  const R = random(side > 0 ? 5 : 9), nu = [28, 40, 54][detail], nv = [44, 72, 104][detail], TAU = Math.PI*2, S = side > 0 ? 'L' : 'R', [, sx, sy, sz] = JOINTS.armL, [, ex, ey, ez] = JOINTS.foreL, [, wx, wy, wz] = JOINTS.handL, ph = Array.from({ length: 10 }, () => R()*TAU), at = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], E = [ex, ey, ez], W = [wx, wy, wz], A = [sx, sy, sz];
  const path = [[sx - 0.044, sy - 0.004, sz], [sx - 0.004, sy - 0.026, sz], at(A, E, 0.34), at(A, E, 0.68), [ex, ey, ez - 0.002], at(E, W, 0.32), at(E, W, 0.64), at(E, W, 0.92)], rad = [[0.0430], [0.0480], [0.0480], [0.0465], [0.0450], [0.0445], [0.0460], [0.0500]], n = path.length - 1;
  const point = (u, v) => {
    const t = v*n, a = u*TAU, c = catmull(path, t), c2 = catmull(path, Math.min(n - 1e-4, t + 0.02)), c1 = catmull(path, Math.max(0, t - 0.02)), d = V(c2[0] - c1[0], c2[1] - c1[1], c2[2] - c1[2]).normalize(), x = V(0, 0, 1).addScaledVector(d, -d.z).normalize(), y = V().crossVectors(d, x), body = smooth(0.8, 2, t)*lerp(1, 0.25, smooth(4.6, 6.4, t)); let [r] = catmull(rad, t);
    // 팔꿈치 안쪽에 접힌 주름, 소매를 따라 비스듬히 도는 구김
    r += 0.0024*Math.sin(t*7.0 + 2.6*Math.sin(a + ph[1]) + ph[2])*Math.exp(-Math.pow((t - 4.0)*1.1, 2))*smooth(-0.4, 0.8, Math.cos(a)) + body*0.0022*Math.sin(t*1.3 + a*2 + ph[3])*Math.sin(a*2 + ph[4]);
    const U = u*3 + 20*side, q = t*0.50, ef = smooth(0, 0.10, u)*smooth(1, 0.90, u); r += body*ef*(0.0066*(ridge(U + q*3.4, q*2.2) - 0.55) + 0.0038*(ridge(U*1.6 - q*4.0, q*4 + 5) - 0.55)); r += 0.0070*Math.max(0, Math.sin(a + 0.5))*smooth(4.5, 7, t);
    return [c[0] + (x.x*Math.cos(a) + y.x*Math.sin(a))*r, c[1] + (x.y*Math.cos(a) + y.y*Math.sin(a))*r, c[2] + (x.z*Math.cos(a) + y.z*Math.sin(a))*r];
  };
  const pos = [], nor = [], uv = [], idx = [], along = [], edge = [], e = 0.002;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i/nu, v = Math.min(j/nv, 1 - 1e-6), p = point(u, v), a = point(u + e, v), b = point(u - e, v), c = point(u, Math.min(1 - 1e-6, v + e)), d = point(u, Math.max(0, v - e)), ax = a[0] - b[0], ay = a[1] - b[1], az = a[2] - b[2], bx = c[0] - d[0], by = c[1] - d[1], bz = c[2] - d[2], nx = by*az - bz*ay, ny = bz*ax - bx*az, nz = bx*ay - by*ax, l = Math.hypot(nx, ny, nz) || 1;
    pos.push(p[0]*side, p[1], p[2]); nor.push(-nx/l*side, -ny/l, -nz/l); uv.push(u*0.30 + 3 + side, v*0.50 + 5); along.push(v*n); edge.push((1 - v)*0.48);
    if (i < nu && j < nv) { const q = j*(nu + 1) + i, tri = [q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2]; if (side > 0) idx.push(tri[0], tri[2], tri[1], tri[3], tri[5], tri[4]); else idx.push(...tri); }
  }
  const g = geometry({ pos, nor, uv, idx }); g.setAttribute('edge', new THREE.BufferAttribute(new Float32Array(edge), 1));
  return skinned(g, pos.length/3, (x, y, z, v) => { const t = along[v], f = smooth(3.2, 4.8, t), h = smooth(6.6, 7.4, t)*0.04, c = (1 - smooth(0.1, 1.6, t))*0.75; return [['chest', c], [`arm${S}`, (1 - c)*(1 - f)], [`fore${S}`, (1 - c)*f*(1 - h)], [`hand${S}`, h]]; }, (x, y, z, v) => 0.16*smooth(3, 7, along[v]));
}

/* ------------------------------------------------------------------ 머리카락 */

export function strandTexture() {
  // R: 결의 밝기, G: 좌우 결 기울기, B: 두께, A: 가닥 사이의 틈. 세로(v=1)가 끝이다
  const w = 512, h = 256, R = random(21), data = new Uint8Array(w*h*4), field = new Float32Array(w*h), tone = new Float32Array(w*h);
  for (let n = 0; n < 470; n++) {
    const x0 = R()*w, wob = (R() - 0.5)*26, f = 1 + R()*2, p = R()*6.28, end = 0.72 + 0.40*Math.pow(R(), 0.6), thick = 0.7 + R()*R()*2.4, shade = 0.10 + 0.90*Math.pow(R(), 2.4);
    for (let y = 0; y < h; y++) { const v = y/h; if (v > end) break; const x = x0 + wob*Math.sin(v*f*3 + p)*v, th = thick*(1 - smooth(end - 0.3, end, v)*0.85); for (let k = -4; k <= 4; k++) { const i = ((Math.round(x + k) % w) + w) % w, d = Math.exp(-Math.pow((Math.round(x + k) - x)/th, 2)), q = y*w + i; if (d > field[q]) { field[q] = d; tone[q] = shade; } } }
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y*w + x, bx = (x % 128)/128, edge = smooth(0, 0.16, bx)*smooth(1, 0.84, bx), g = field[y*w + (x + 1) % w] - field[y*w + (x + w - 1) % w]; data[q*4] = 255*clamp(tone[q]*(0.45 + 0.55*field[q])); data[q*4 + 1] = 127.5 + 127*clamp(-g*0.9, -1, 1); data[q*4 + 2] = 255*field[q]; data[q*4 + 3] = 255*clamp(field[q]*1.5*lerp(edge, 1, 0.10*(1 - y/h)) + (1 - smooth(0.05, 0.35, y/h))*0.5*edge);
  }
  const t = new THREE.DataTexture(data, w, h); t.wrapS = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

const SKULL = { c: [0, 0.036*HEAD + EYE_Y, -0.014*HEAD], r: [0.0700*HEAD, 0.0780*HEAD, 0.0900*HEAD] };
// 머리카락이 얹히는 어깨와 등(옷의 겉면과 거의 같다)
function torso(x, y, z) { const ax = Math.abs(x); let d = ell(x, y, z, 0, 1.165, -0.006, 0.150, 0.205, 0.116); d = smin(d, cap(ax, y, z, 0.040, 1.318, -0.024, 0.140, 1.292, -0.020, 0.046, 0.050), 0.05); return smin(d, cap(x, y, z, 0, 1.30, -0.030, 0, 1.43, -0.020, 0.045, 0.040), 0.03); }

export function buildHair(detail) {
  const R = random(1010), SEG = [11, 16, 26][detail], A = { pos: [], nor: [], calm: [], calmN: [], uv: [], idx: [], far: [], off: [], offC: [] }, coarse = [[], []]; // coarse: 떨어져서 볼 때의 삼각형 목록
  const [CX, CY, CZ] = SKULL.c, [RX, RY, RZ] = SKULL.r, tmp = V(0, 0, 0), R2 = random(77); let loose = 1; // loose: 가닥마다 이마를 덮는 정도가 달라 머리선이 가지런하지 않다
  // 두개골, 어깨, 얼굴 밖으로 밀어낸다
  const push = (p, gap, face = 1) => {
    const q = Math.hypot((p.x - CX)/(RX + gap), (p.y - CY)/(RY + gap), (p.z - CZ)/(RZ + gap)); if (q < 1) { const s = 1/(q || 1); p.set(CX + (p.x - CX)*s, CY + (p.y - CY)*s, CZ + (p.z - CZ)*s); }
    if (p.y < 1.46) { const d = torso(p.x, p.y, p.z), g = gap*0.7 + 0.011; if (d < g) { const e = 0.002; tmp.set(torso(p.x + e, p.y, p.z) - d, (torso(p.x, p.y + e, p.z) - d)*0.4, torso(p.x, p.y, p.z + e) - d).normalize(); p.addScaledVector(tmp, g - d); } }
    const y = (p.y - EYE_Y)/HEAD, front = smooth(0.000, 0.030, p.z)*face; // 얼굴은 비우고 가장자리만 덮는다
    if (front > 0 && y < 0.080 && y > -0.30) { const lim = (y > 0 ? 0.0560*(1 - Math.pow(y/0.080, 1.7)) : lerp(0.0560, 0.045, smooth(-0.02, -0.12, y)))*HEAD*smooth(-0.30, -0.20, y)*loose; if (Math.abs(p.x) < lim) p.x = lerp(p.x, (p.x < 0 ? -1 : 1)*lim, front*0.9); if (face && p.z > 0.022) p.z = lerp(p.z, 0.022, 0.72*smooth(0.078, -0.005, y)*smooth(-0.20, -0.10, y)); }
    return p;
  };
  // 한 가닥의 길. root: 두피 위의 방향, side: 넘어가는 쪽, fwd: 어깨 앞으로 내려오는지
  function path(root, side, { length, gap, fwd, top, hang, wave, calm }) {
    const p = V(CX + root.x*RX, CY + root.y*RY, CZ + root.z*RZ); push(p, gap*0.5); const back = smooth(0.25, -0.60, root.z), dir = V(side*lerp(1, 0.25, back), -0.12 - 0.5*(1 - root.y), fwd ? lerp(0.10, -0.2, back) : lerp(-0.55, -0.35, back)).normalize(), pts = [p.clone()], N = 46, step = length/N;
    for (let k = 1; k <= N; k++) {
      const f = k/N, nx = (p.x - CX)/(RX*RX), ny = (p.y - CY)/(RY*RY), nz = (p.z - CZ)/(RZ*RZ), q = Math.hypot((p.x - CX)/RX, (p.y - CY)/RY, (p.z - CZ)/RZ), on = q < 1.28 && p.y > CY - RY*0.55;
      dir.y -= step*(on ? 9 : 30); if (on) { tmp.set(nx, ny, nz).normalize(); const o = dir.dot(tmp); dir.addScaledVector(tmp, -o + (top ? 0.03 : -0.02)); }
      else { if (p.y < EYE_Y - 0.05) { if (fwd) { dir.x += (Math.sign(p.x || side)*hang - p.x)*1.6; dir.z += p.y > 1.30 ? 0.10 : 0.02; } else { dir.x += (Math.sign(p.x || side)*hang - p.x)*0.9; dir.z -= p.y > 1.38 ? 0.12 : -0.14; } } }
      dir.normalize(); p.addScaledVector(dir, step); const w = (calm ? 0.0005 : 0.0015)*f, bend = (calm ? 0.0030 : 0.0062)*smooth(0.20, 0.50, f)*Math.cos(k*step/wave[3] + wave[0]*3); p.x += bend*wave[2]; p.z += bend*(1 - wave[2]*wave[2])*0.7*Math.sign(p.z + 0.01); p.x += Math.sin(f*wave[1] + wave[0])*w; p.z += Math.cos(f*wave[1]*0.8 + wave[0]*1.7)*w; push(p, gap); pts.push(p.clone());
    }
    return pts;
  }
  const sample = (pts, f) => { const t = clamp(f)*(pts.length - 1), i = Math.min(pts.length - 2, Math.floor(t)); return pts[i].clone().lerp(pts[i + 1], t - i); };
  // 가닥 하나를 띠로 만든다. 폭 방향으로 cols 칸
  function ribbon(line, { width, cols, taper, lift = 0.2, roll = 0 }, P, N, O) {
    for (let k = 0; k <= SEG; k++) {
      const f = k/SEG, q = line[k], t = V().subVectors(line[Math.min(SEG, k + 1)], line[Math.max(0, k - 1)]).normalize(), y = q.y - CY, o = y > -0.08 ? V((q.x - CX)/RX, y/RY, (q.z - CZ)/RZ) : V(q.x, 0, q.z + 0.03); o.addScaledVector(t, -o.dot(t)).normalize(); const b = V().crossVectors(t, o).normalize(); if (roll) { const c = Math.cos(roll), s = Math.sin(roll), o2 = o.clone().multiplyScalar(c).addScaledVector(b, s); b.multiplyScalar(c).addScaledVector(o, -s); o.copy(o2); } const w = width*lerp(0.7, 1, smooth(0, 0.15, f))*lerp(1, taper, smooth(0.35, 1, f));
      for (let c = 0; c <= cols; c++) { const m = c/cols - 0.5, u = (cols > 1 ? (0.25 - m*m)*4*lift*w : 0); P.push(q.x + b.x*m*w + o.x*u, q.y + b.y*m*w + o.y*u, q.z + b.z*m*w + o.z*u); const nn = o.clone().addScaledVector(b, m*1.2).normalize(); N.push(nn.x, nn.y, nn.z); O.push(b.x*m*w, b.y*m*w, b.z*m*w); }
    }
  }
  function strand(wet, calm, o, dist0 = 0) {
    const base = A.pos.length/3, u0 = Math.floor(R()*4)*0.25; ribbon(wet, o, A.pos, A.nor, A.off); ribbon(calm, { ...o, taper: Math.max(o.taper, 0.20), roll: (o.roll || 0)*0.45 }, A.calm, A.calmN, A.offC); let len = dist0;
    for (let k = 0; k <= SEG; k++) { if (k) len += wet[k].distanceTo(wet[k - 1]); for (let c = 0; c <= o.cols; c++) { A.uv.push(o.fine ? u0 + 0.12 + 0.01*c : u0 + (c/o.cols)*0.25, o.fine ? (k/SEG)*0.3 : k/SEG); A.far.push(len); } if (k < SEG) for (let c = 0; c < o.cols; c++) { const a = base + k*(o.cols + 1) + c, n = o.cols + 1; A.idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1); } }
    coarse.forEach((out, l) => { const n = o.cols + 1, step = l + 2, w = l ? o.cols : 1; for (let k = 0; k < SEG; k += step) { const d = (Math.min(SEG, k + step) - k)*n; for (let c = 0; c < o.cols; c += w) { const a = base + k*n + c; out.push(a, a + d, a + w, a + w, a + d, a + d + w); } } });
  }
  const on = (a, x) => { const c = Math.sqrt(Math.max(0, 1 - x*x)); return V(x, Math.sin(a)*c, Math.cos(a)*c); }; // a: 이마(0.6)에서 정수리(1.6)를 지나 목덜미(3.6)까지

  // 젖은 머리는 뭉치마다 끝이 한데 모이고, 가지런한 머리는 끝까지 고르게 퍼진다
  const clumps = [110, 160, 210][detail], cards = [4, 5, 6][detail], fines = [2, 4, 6][detail];
  for (let n = 0; n < clumps; n++) {
    const side = n & 1 ? 1 : -1, kind = n % 8, top = kind < 5; let root;
    if (top) root = on(lerp(0.50, 2.55, Math.pow((n/clumps*1.7 + R()*0.3) % 1, 0.95)), side*(0.015 + R()*0.09)); else { const a = lerp(1.55, 3.75, R()); root = on(a, side*lerp(a > 2.3 ? 0.05 : 0.45, 0.93, R())); }
    const front = root.z > 0.05, fwd = front ? R() < 0.86 : root.z > -0.35 && R() < 0.22, gap = 0.003 + R()*(top ? 0.010 : 0.004), len = (fwd ? 0.42 + R()*0.10 : 0.47 + R()*0.13) - (top ? 0 : 0.09), wave = [R()*6.28, 7 + R()*7, R()*2 - 1, 0.0125 + R()*0.0070], hang = fwd ? 0.060 + R()*0.085 : 0.02 + R()*0.13;
    const g = path(root, side*(top ? 1 : 0.35), { length: len, gap, fwd, top, hang, wave, calm: false });
    const stay = side < 0 && fwd, c = path(root, side*(top ? 1 : 0.35), { length: len*(stay ? 1.0 : 1.02), gap: 0.004 + (gap - 0.004)*0.6, fwd: stay, top, hang: stay ? 0.060 + (hang - 0.062)*0.7 : 0.03 + R()*0.075, wave, calm: true });
    for (let j = 0; j < cards + fines; j++) {
      const fine = j >= cards, s = (R()*2 - 1), o = R()*2 - 1, short = fine ? 0.72 + R()*0.40 : 0.56 + Math.pow(R(), 0.6)*0.50, w1 = R()*6.28, w2 = 14 + R()*16, free = 1 - (fine ? 0.46 : 0.22)*Math.pow(R2(), fine ? 1.3 : 2.2), wa = (fine ? 0.0070 : 0.0045)*(0.4 + R()), wet = [], calm = [];
      for (let k = 0; k <= SEG; k++) {
        const f = Math.pow(k/SEG, 1.12)*short, p = sample(g, f), q = sample(g, Math.min(1, f + 0.03)), t = q.sub(p).normalize(), ou = V(p.x, 0.0001, p.z + 0.03).normalize(), b = V().crossVectors(t, ou).normalize(), sp = lerp(0.014, 0.0030 + (fine ? 0.007 : 0), smooth(0.15, 0.95, f)); p.addScaledVector(b, s*sp + Math.sin(f*w2 + w1)*wa*f).addScaledVector(ou, o*sp*0.45 + Math.cos(f*w2*0.8 + w1)*wa*0.6*f); const fy = (p.y - EYE_Y)/HEAD, brow = smooth(0.000, 0.030, p.z)*smooth(-0.07, 0.025, fy)*smooth(0.098, 0.066, fy); p.x *= 1 - (1 - free)*brow; loose = free*0.98; push(p, gap + (fine ? 0.003 : j*0.0012)); loose = 1;
        if (p.z > -0.005 && fy > -0.150 && fy < 0.105) for (let it = 0; it < 5; it++) { const d = headField(p.x, p.y, p.z), up = 0.0022 + (fine ? 0.0008 : 0); if (d >= up) break; const l = Math.hypot(p.x, p.z + 0.02) || 1, m = (up - d)*1.15/l; p.x += p.x*m; p.z += (p.z + 0.02)*m; } // 살갗에 묻히지 않게 들어 올린다
        wet.push(p);
        const p2 = sample(c, f), q2 = sample(c, Math.min(1, f + 0.03)), t2 = q2.sub(p2).normalize(), o2 = V(p2.x, 0.0001, p2.z + 0.03).normalize(), b2 = V().crossVectors(t2, o2).normalize(); p2.addScaledVector(b2, s*0.013).addScaledVector(o2, o*0.004); if (!stay) p2.z = lerp(p2.z, Math.min(p2.z, -0.052), smooth(1.48, 1.39, p2.y)); calm.push(push(p2, 0.004 + (gap - 0.004)*0.6));
      }
      for (const l of [wet, calm]) for (let it = 0; it < 2; it++) { const c = l.map((p) => p.clone()); for (let k = 1; k < SEG; k++) l[k].copy(c[k]).multiplyScalar(0.5).addScaledVector(c[k - 1], 0.25).addScaledVector(c[k + 1], 0.25); }
      strand(wet, calm, fine ? { width: 0.0009 + R()*0.0010, cols: 1, taper: 0.25, fine: true } : { width: 0.0055 + R()*0.0095, cols: 2, taper: 0.07, lift: 0.30, roll: (R() - 0.5)*1.5 });
    }
  }
  for (let n = 0; n < [20, 60, 120][detail]; n++) {
    const side = R() < 0.5 ? 1 : -1, root = on(lerp(0.9, 3.0, R()), side*(0.05 + R()*0.7)), g = path(root, side, { length: 0.34 + R()*0.24, gap: 0.016 + R()*0.012, fwd: R() < 0.4, top: true, hang: 0.10 + R()*0.08, wave: [R()*6.28, 10 + R()*9, R()*2 - 1, 0.010 + R()*0.006], calm: false }), wet = [], calm = [], w1 = R()*6.28, w2 = 8 + R()*10;
    for (let k = 0; k <= SEG; k++) { const f = k/SEG, p = sample(g, f); p.x += side*0.012*f + Math.sin(f*w2 + w1)*0.009*f; p.z += Math.cos(f*w2 + w1)*0.006*f; wet.push(p); const q = sample(g, f); q.x *= 0.86; q.z = lerp(q.z, Math.min(q.z, -0.055), smooth(1.48, 1.39, q.y)); calm.push(push(q, 0.006)); }
    strand(wet, calm, { width: 0.0006 + R()*0.0005, cols: 1, taper: 0.3, fine: true });
  }
  // 얼굴 앞으로 흘러내린 가는 가닥: 목표 14 에서 잰 자리(mm). 가지런해지면 옆머리 속으로 들어간다
  const CROSS = [[[4, 77], [-9, 60], [-19, 38], [-21, 6], [-26, -26], [-28, -58], [-22, -88]], [[2, 77], [-22, 60], [-36, 32], [-45, 2], [-51, -27], [-52, -60]], [[7, 76], [19, 55], [30, 30], [36, 8], [41, -3], [44, -34], [40, -70]], [[9, 76], [30, 60], [48, 28], [54, -8], [58, -48], [56, -84]], [[0, 77], [-30, 56], [-48, 28], [-53, -8], [-55, -50], [-50, -90]], [[5, 76], [15, 62], [23, 40], [30, 16], [38, -6]]];
  const NF = [2, 4, 6][detail]; for (const c of CROSS) for (let j = 0; j < NF; j++) {
    const s = j < 2 ? (R() - 0.5)*3 : (R() - 0.5)*(j < 4 ? 9 : 20), wv = R()*6.28, len = 0.72 + R()*0.28 - (j > 3 ? R()*0.35 : 0), side = Math.sign(c[3][0]), pts = c.map(([x, y], i) => [x + s*(0.4 + 0.25*i)*(i ? 1 : 0.4) + (R() - 0.5)*1.4, y]), wet = [], r0 = on(0.72, side*(0.05 + R()*0.08)), g = path(r0, side, { length: 0.40, gap: 0.010, fwd: side < 0, top: true, hang: 0.075, wave: [R()*6, 8, 0, 0.012], calm: true }), calm = [];
    for (let k = 0; k <= SEG; k++) {
      let [x, y] = catmull(pts, (k/SEG)*len*(pts.length - 1)*0.9999); x += Math.sin(k*0.55 + wv)*0.9*(k/SEG); let z = 0.13; for (let it = 0; it < 26; it++) { const d = headField(x*HEAD/1000, y*HEAD/1000 + EYE_Y, z); if (d < 0.0024 || z < 0.0) break; z -= Math.max(0.0008, (d - 0.0020)*0.8); }
      const p = V(x*HEAD/1000, y*HEAD/1000 + EYE_Y, Math.max(z, -0.01)); wet.push(push(p, 0.004, 0)); calm.push(push(sample(g, k/SEG), 0.008));
    }
    strand(wet, calm, { width: j < NF*0.25 ? 0.0013 : 0.0005 + R()*0.0004, cols: 1, taper: 0.35, fine: true }, 0.02);
  }
  const g = geometry({ pos: A.pos, nor: A.nor, uv: A.uv, idx: A.idx }); g.userData.coarse = coarse; g.setAttribute('calmPos', new THREE.BufferAttribute(new Float32Array(A.calm), 3)); g.setAttribute('calmNor', new THREE.BufferAttribute(new Float32Array(A.calmN), 3)); g.setAttribute('off', new THREE.BufferAttribute(new Float32Array(A.off), 3)); g.setAttribute('calmOff', new THREE.BufferAttribute(new Float32Array(A.offC), 3));
  return skinned(g, A.pos.length/3, (x, y) => { const h = smooth(1.325, 1.435, y), n = (1 - h)*smooth(1.27, 1.38, y)*0.5; return [['head', h + (1 - h - n)*0.10], ['neck', n], ['chest', (1 - h - n)*0.90]]; }, (x, y, z, v) => Math.pow(clamp((A.far[v] - 0.09)/0.42), 1.4));
}

export function buildScalp(detail) { // 가닥 사이로 두피가 비치지 않게 받치는 어두운 면
  const f = (X, Y, Z) => { const x = X/HEAD, y = (Y - EYE_Y)/HEAD, z = Z/HEAD; let d = ell(x, y, z, 0, 0.036, -0.014, 0.0750, 0.0840, 0.0940); const line = 0.083 - Math.pow(Math.abs(x)/0.066, 1.7)*0.086; d = smax(d, Math.min(z - 0.028, line - y), 0.006); d = smin(d, cap(x, y, z, 0, -0.040, -0.044, 0, -0.140, -0.040, 0.046, 0.030), 0.03); return smax(d, -(y + 0.145), 0.01)*HEAD; };
  const h = [0.0075, 0.0055, 0.0045][detail], m = polygonize(f, axis(-0.092, 0.092, h), axis(EYE_Y - 0.170, EYE_Y + 0.134, h), axis(-0.126, 0.096, h), 0.002); return skinned(geometry(m), m.pos.length/3, (x, y) => { const k = smooth(1.34, 1.43, y); return [['head', k], ['neck', 1 - k]]; });
}

/* ------------------------------------------------------------------ 멀리 선 형체 */

// 복도 끝에 어둡게만 보이는 윤곽(목표 이미지 04). 누구인지 알 수 없도록 옷과 머리 모양을 단순하게 둔다
export function buildFigure(detail) {
  const J = JOINTS, bone = (x, y, z, a, b, ra, rb) => cap(x, y, z, J[a][1], J[a][2], J[a][3], J[b][1], J[b][2], J[b][3], ra, rb), f = (x0, y, z) => {
    const x = Math.abs(x0); let d = smin(ell(x, y, z, 0, 1.553, -0.008, 0.074, 0.098, 0.090), ell(x, y, z, 0, 1.492, 0.016, 0.052, 0.062, 0.060), 0.03); d = smin(d, sph(x, y, z, 0.073, 1.520, -0.014, 0.016), 0.012);
    d = smin(d, cap(x, y, z, 0, 1.36, -0.022, 0, 1.47, -0.012, 0.056, 0.050), 0.03); let t = cap(x, y, z, 0.03, 1.338, -0.018, 0.142, 1.302, -0.016, 0.062, 0.050);
    t = smin(t, ell(x, y, z, 0, 1.20, -0.014, 0.158, 0.190, 0.108), 0.05); t = smin(t, ell(x, y, z, 0, 0.98, -0.010, 0.150, 0.170, 0.100), 0.06); t = smax(t, 0.868 - y, 0.012); d = smin(d, t, 0.035);
    d = smin(d, bone(x, y, z, 'armL', 'foreL', 0.052, 0.044), 0.022); d = smin(d, bone(x, y, z, 'foreL', 'handL', 0.043, 0.036), 0.012); d = smin(d, cap(x, y, z, J.handL[1] + 0.002, 0.828, 0.012, J.handL[1] + 0.016, 0.742, 0.022, 0.030, 0.020), 0.012);
    let l = cap(x, y, z, 0.074, 0.885, -0.008, 0.088, 0.47, 0.002, 0.079, 0.060); l = smin(l, cap(x, y, z, 0.088, 0.47, 0.002, 0.092, 0.075, -0.012, 0.058, 0.052), 0.02); l = smin(l, ell(x, y, z, 0.096, 0.036, 0.036, 0.044, 0.038, 0.118), 0.02); return smin(d, l, 0.018);
  };
  const h = [0.020, 0.016, 0.013][detail], m = polygonize(f, axis(-0.38, 0.38, h), axis(-0.02, 1.68, h), axis(-0.15, 0.19, h), 0.004), parts = [['hips', 'spine'], ['spine', 'chest'], ['chest', 'neck'], ['neck', 'head'], ...['L', 'R'].flatMap((s) => [[`arm${s}`, `fore${s}`], [`fore${s}`, `hand${s}`], [`hand${s}`, `g1${s}`], [`leg${s}`, `shin${s}`], [`shin${s}`, `foot${s}`]])];
  return skinned(geometry(m), m.pos.length/3, (x, y, z) => { if (y > 1.44) return [['head', 1]]; if (y < 0.075) return [[x > 0 ? 'footL' : 'footR', 1]]; return parts.map(([a, b]) => { const p = J[a], q = J[b], [d] = toLine([x, y, z], p.slice(1), q.slice(1)), arm = a.startsWith('arm') || a.startsWith('fore'); return [a, Math.exp(-d/(arm ? 0.024 : 0.030))]; }); });
}
