// 추리 보드의 3D 장면. 배치와 비율은 docs/target/11.png 을 따랐다.
// 뒷벽은 폭 3m, 높이 2.4m 로 보드 방의 실제 치수와 같다. 벽면이 z = 0, 카메라는 +z 쪽에 있다.
import { getModels, HAND, FONT } from './models.js';
import { rng, canvas2d, paint } from './stage.js';

const S = 366, X = (px) => (px - 672)/S, Y = (py) => 2.4 - (py - 65)/S; // 목표 이미지의 화소 → 벽의 미터

// [x, y, 폭, 높이, 기울기(도), 종류]  목표 이미지에서 옮긴 자리
const DECOR = [
  [388, 250, 45, 48, -3, 'grey'], [423, 273, 42, 48, 2, 'polaroid'], [354, 267, 35, 32, 4, 'sticky'], [467, 243, 43, 53, 2, 'paper'], [526, 230, 43, 50, 2, 'polaroid'], [607, 223, 55, 40, 2, 'wide'],
  [395, 357, 32, 46, 2, 'grey'], [470, 333, 43, 48, 4, 'polaroid'], [522, 335, 43, 52, -1, 'polaroid'], [423, 387, 32, 47, 2, 'polaroid'], [463, 382, 43, 58, 3, 'paper'],
  [359, 414, 43, 50, 3, 'paper'], [408, 448, 42, 48, -4, 'polaroid'], [496, 450, 43, 47, 2, 'polaroid'], [632, 475, 40, 25, 2, 'paper'], [353, 488, 43, 48, 1, 'polaroid'],
  [382, 525, 40, 48, 2, 'paper'], [483, 520, 47, 47, 3, 'grey'], [414, 542, 33, 32, 3, 'sticky'], [455, 542, 43, 50, 1, 'polaroid'], [602, 520, 38, 57, 1, 'paper'], [679, 528, 43, 50, 2, 'polaroid'],
  [763, 279, 43, 50, 2, 'polaroid'], [854, 297, 40, 47, 2, 'polaroid'], [882, 227, 43, 50, -3, 'polaroid'], [947, 243, 43, 51, -4, 'polaroid'], [907, 267, 35, 33, 2, 'sticky'], [996, 287, 45, 50, 2, 'paper'], [958, 301, 35, 37, -4, 'grey'],
  [820, 392, 33, 33, 2, 'grey'], [939, 358, 57, 42, -4, 'wide'], [993, 369, 43, 50, 3, 'polaroid'], [933, 397, 37, 33, -2, 'sticky'], [889, 423, 42, 51, 3, 'polaroid'], [866, 463, 57, 38, 2, 'wide'], [985, 452, 65, 43, -4, 'index'],
  [992, 510, 43, 48, -2, 'polaroid'], [851, 524, 42, 52, 7, 'polaroid'], [880, 537, 37, 35, -7, 'sticky'], [934, 548, 42, 53, 2, 'grey'],
];
const TAPE_DECOR = [[376, 343, -5, [372, 294]]];

// 단서가 놓이는 자리. 모두 모이면 목표 이미지의 배치가 완성된다.
const SPOTS = {
  clock_1010: [561, 277, 46, 52, 3, 'polaroid'], scratched_photo: [752, 228, 57, 45, 3, 'wide'], testimony_tape: [841, 282, 0, 0, 9, 'tape', [836, 224]],
  empty_trophy_spot: [793, 356, 46, 52, 3, 'polaroid'], broken_frame: [857, 376, 46, 52, 4, 'polaroid'], night_shift_memo: [613, 300, 42, 40, -5, 'sticky'], sofa_view: [514, 396, 61, 44, 2, 'wide'],
  work_record: [542, 541, 67, 46, 2, 'index'], unsent_letter: [808, 548, 45, 58, 1, 'paper'], dusty_shoes: [555, 468, 46, 53, 1, 'polaroid'],
  testimony_tape_b: [755, 505, 0, 0, -8, 'tape', [750, 484]], police_memo: [920, 474, 43, 53, 1, 'paper'], hidden_trophy: [811, 451, 46, 52, -4, 'polaroid'],
  testimony_tape_true: [640, 552, 0, 0, 8, 'tape', [645, 526]], mirror_uncovered: [671, 258, 46, 53, 2, 'polaroid'],
};
const CENTER = [672, 388, 74, 86, -1.5];

// 압정 자리와 붉은 실. 실은 progress 에 따라 앞에서부터 늘어난다.
const PIN = { A: [522, 208], B: [391, 230], C: [466, 221], D: [372, 294], E: [521, 314], F: [627, 340], G: [600, 367], H: [612, 408], I: [628, 425], J: [526, 383], K: [406, 428], L: [398, 507], M: [543, 521], N: [418, 329], O: [465, 358], P: [362, 466], Q: [455, 524], a: [711, 246], b: [747, 222], c: [836, 224], d: [652, 322], e: [721, 333], f: [726, 362], g: [739, 393], h: [738, 404], i: [717, 421], j: [694, 453], k: [765, 258], l: [946, 222], m: [990, 267], n: [794, 335], o: [936, 349], p: [987, 433], q: [910, 445], r: [934, 526], s: [750, 484], t: [809, 523], u: [645, 526], v: [918, 283], x: [858, 503], y: [512, 373] };
const THREADS = 'AF CF bd be DE EK_ cf_ fl gm ho no iq_ AE Aa EF EG Eb Bw_ DO NK KJ JG JH KH LH KL KP KM LQ MI Ms bc bk ce op ov hq qp qr hr hx ix is so js ju st BE Ey DN'.split(' ').filter((s) => !s.includes('_')).map((s) => [s[0], s[1]]);
const EDGE = ['F', 'G', 'H', 'I', 'd', 'e', 'f', 'g', 'h', 'i', 'j']; // 빈자리를 둘러싼 압정

export function createBoardScene(K, stage) {
  const { THREE } = stage, T = getModels(stage), { V, D } = T;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(54.6, 16/9, 0.05, 20);
  const owned = [], own = (o) => (owned.push(o), o);
  const add = (geo, mat, at, rot, parent = scene) => T.mesh(geo, mat, at, rot, parent);

  /* ---------------------------------------------------------------- 방 */
  const wallMat = stage.material('wall', { size: [3, 2.4], px: 2048, bump: 1.5, seed: 0 }, { roughness: 0.94 });
  const sideMat = stage.material('wall', { size: [2.4, 2.4], px: 1024, bump: 1.4, seed: 3 }, { roughness: 0.94 });
  const ceilMat = stage.material('ceiling', { size: [3, 2.4], px: 1024, bump: 1.2, seed: 1 }, { roughness: 0.96 });
  const trimMat = own(T.M.wood().clone()); trimMat.roughness = 0.82; trimMat.color.setRGB(1.55, 1.42, 1.26);
  // 벽은 표면을 0~1 로 구웠으므로 그대로 붙인다(반복 없음)
  const plane = (w, h) => new THREE.PlaneGeometry(w, h);
  add(plane(3, 2.4), wallMat, [0, 1.2, 0]).castShadow = false;
  const leftMat = own(sideMat.clone()); leftMat.color.setScalar(0.72);
  add(plane(2.4, 2.4), leftMat, [-1.5, 1.2, 1.2], [0, Math.PI/2, 0]).castShadow = false;
  const rightMat = own(sideMat.clone()); rightMat.color.setScalar(0.98); add(plane(2.4, 2.4), rightMat, [1.5, 1.2, 1.2], [0, -Math.PI/2, 0]).castShadow = false;
  ceilMat.color.setScalar(0.80); add(plane(3, 2.4), ceilMat, [0, 2.373, 1.2], [Math.PI/2, 0, 0]).castShadow = false;
  // 들뜬 벽지: 벗겨진 자리에 어두운 회벽이 보이고, 찢긴 조각이 말려 그림자를 만든다. 좌표는 목표 이미지의 화소다.
  const bare = own(wallMat.clone()); bare.color.setRGB(0.66, 0.63, 0.60); const flapMat = own(wallMat.clone()); flapMat.color.setRGB(1.10, 1.08, 1.04); flapMat.side = THREE.DoubleSide; const flapDim = own(flapMat.clone()); flapDim.color.setRGB(0.86, 0.84, 0.80);
  const torn = (pts, mat, lift, seed) => {
    const r = rng(seed), out = []; pts.forEach(([x, y], k) => { const [u, v] = pts[(k + 1) % pts.length], n = Math.max(1, Math.round(Math.hypot(u - x, v - y)/5)); for (let i = 0; i < n; i++) { const j = i ? 2.2 : 0; out.push(new THREE.Vector2(X(x + (u - x)*i/n + (r() - 0.5)*j), Y(y + (v - y)*i/n + (r() - 0.5)*j))); } });
    const g = new THREE.ShapeGeometry(new THREE.Shape(out)), p = g.attributes.position, uv = g.attributes.uv; let top = -9, low = 9; for (let i = 0; i < p.count; i++) { top = Math.max(top, p.getY(i)); low = Math.min(low, p.getY(i)); }
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), d = (top - y)/(top - low); uv.setXY(i, (x + 1.5)/3, y/2.4); p.setZ(i, lift ? 0.003 + lift*Math.pow(d, 1.4)*(0.75 + 0.5*r()) : 0.0012); } g.computeVertexNormals();
    const m = add(g, mat, [0, 0, 0]); m.castShadow = !!lift; return m;
  };
  torn([[826, 88], [950, 88], [928, 100], [912, 110], [906, 132], [900, 154], [894, 128], [880, 112], [856, 104], [838, 96]], bare, 0, 1); torn([[830, 90], [862, 97], [884, 103], [902, 108], [905, 126], [901, 156], [893, 132], [876, 119], [850, 113], [838, 104]], flapMat, 0.034, 2); torn([[908, 106], [926, 92], [952, 88], [944, 101], [924, 113]], flapMat, 0.016, 3);
  torn([[311, 90], [346, 88], [388, 97], [356, 106], [337, 124], [326, 158], [320, 214], [312, 206]], bare, 0, 4); torn([[340, 90], [386, 97], [366, 108], [349, 101]], flapMat, 0.014, 5); torn([[314, 112], [324, 118], [325, 160], [320, 212], [311, 209], [313, 160]], flapMat, 0.022, 6);
  torn([[1091, 520], [1098, 524], [1098, 560], [1103, 640], [1076, 642], [1088, 610]], bare, 0, 7); torn([[1088, 540], [1097, 560], [1100, 612], [1094, 640], [1074, 645], [1086, 604]], flapDim, 0.020, 8); torn([[312, 640], [320, 655], [322, 712], [300, 716], [280, 708], [306, 690]], flapDim, 0.018, 9);
  // 천장 몰딩: 단면을 따라 길게 뽑는다
  const profile = new THREE.Shape(); [[0, 0], [0.008, 0], [0.008, 0.009], [0.013, 0.011], [0.013, 0.020], [0.018, 0.022], [0.018, 0.032], [0.026, 0.038], [0.026, 0.043], [0.033, 0.048], [0.034, 0.058], [0, 0.058]].forEach(([x, y], k) => profile[k ? 'lineTo' : 'moveTo'](x, y));
  const crown = (len) => { const g = new THREE.ExtrudeGeometry(profile, { depth: len, bevelEnabled: false }); g.translate(0, 0, -len/2); const q = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, q.getZ(i), q.getY(i) + q.getX(i)*0.7); return g; };
  const CH = 2.373, cb = add(crown(3), trimMat, [0, CH - 0.064, 0]); cb.rotation.y = -Math.PI/2;
  add(crown(2.4), trimMat, [-1.5, CH - 0.064, 1.2]); const cr = add(crown(2.4), trimMat, [1.5, CH - 0.064, 1.2]); cr.rotation.y = Math.PI;
  // 오른쪽 벽의 문틀
  const darkTrim = own(trimMat.clone()); darkTrim.color.setRGB(1.15, 1.08, 1.0); add(T.uvm(T.rounded(0.070, 1.25, 0.034, 0.006), true), darkTrim, [1.490, 1.60, 0.375], [0, Math.PI/2, 0]); add(T.rounded(0.9, 0.070, 0.034, 0.006), darkTrim, [1.490, 2.190, 0.78], [0, Math.PI/2, 0]); add(T.rounded(0.96, 0.030, 0.075, 0.006), darkTrim, [1.470, 0.965, 0.80], [0, Math.PI/2, 0]);

  /* 사진을 붙인 바탕: 가장자리가 찢긴 두꺼운 종이 */
  const x0 = X(398), x1 = X(987), y0 = Y(545), y1 = Y(236), bw = x1 - x0, bh = y1 - y0;
  {
    const r = rng(12), edge = [], jag = (k) => (r() - 0.5)*k;
    const run = (ax, ay, bx, by, n, k) => { for (let i = 0; i < n; i++) { const t = i/n; edge.push([ax + (bx - ax)*t + jag(k), ay + (by - ay)*t + jag(k)]); } };
    run(0, 0, bw*0.52, 0.006, 26, 0.009); run(bw*0.52, 0.006, bw, -0.016, 30, 0.012); run(bw, -0.016, bw - 0.002, bh, 30, 0.004); run(bw - 0.002, bh, bw*0.55, bh - 0.004, 16, 0.003); run(bw*0.55, bh - 0.004, 0, bh, 24, 0.010); run(0, bh, 0, 0, 24, 0.012);
    const s = new THREE.Shape(); edge.forEach(([x, y], k) => s[k ? 'lineTo' : 'moveTo'](x, y));
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, g.attributes.position.getX(i)/bw, g.attributes.position.getY(i)/bh);
    const mat = stage.material('board', { size: [bw, bh], px: 2048, bump: 0.9, seed: 0 }, { roughness: 0.93 }); add(g, mat, [x0, y0, 0.001]);
    // 아래쪽에 들떠서 말린 띠
    for (const [a, b, lift] of [[0.50, 0.80, 0.030], [0.78, 1.0, 0.022]]) { const w = bw*(b - a), pg = new THREE.PlaneGeometry(w, 0.034, 28, 5), p = pg.attributes.position, u = pg.attributes.uv; for (let i = 0; i < p.count; i++) { const v = 0.5 - p.getY(i)/0.034, t = p.getX(i)/w + 0.5; p.setZ(i, 0.007 + v*v*lift*Math.sin(Math.PI*Math.min(1, t*1.1 + 0.05))); p.setY(i, p.getY(i) + jag(v > 0.7 ? 0.007 : 0.0005)); u.setXY(i, a + t*(b - a), 0.03 + (1 - v)*0.04); } pg.computeVertexNormals(); const m = add(pg, mat.clone(), [x0 + bw*(a + b)/2, y0 + 0.004, 0.0]); m.material.side = THREE.DoubleSide; }
  }

  /* ---------------------------------------------------------------- 종이 한 장의 모양 */
  // 위쪽 가운데가 압정에 눌려 있고 아래와 모서리가 벽에서 뜬다
  function cardGeometry(w, h, seed, lift = 1) {
    const r = rng(seed + 31), g = new THREE.PlaneGeometry(w, h, 6, 7), p = g.attributes.position, a = (0.006 + r()*0.012)*lift, l = r()*0.010*lift, rr = r()*0.010*lift;
    for (let i = 0; i < p.count; i++) { const u = p.getX(i)/w*2, v = Math.min(1, Math.max(0, 0.5 - p.getY(i)/h)); p.setZ(i, a*v**1.5 + (u < 0 ? l : rr)*u*u*v*v + Math.abs(u)**3*0.0018); }
    g.computeVertexNormals(); return g;
  }
  function merge(list) { // [{ geo, matrix, cell:[u0, v0, du, dv] }]
    const P = [], N = [], U = [], n3 = new THREE.Matrix3(), v = V();
    for (const { geo, matrix, cell } of list) { const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; n3.getNormalMatrix(matrix); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(matrix); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(n3).normalize(); N.push(v.x, v.y, v.z); U.push(cell ? cell[0] + u.getX(i)*cell[2] : u.getX(i), cell ? cell[1] + u.getY(i)*cell[3] : u.getY(i)); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g;
  }
  const at = (x, y, z, rot = 0) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), rot), V(1, 1, 1));

  /* 장식 사진과 메모: 그림 하나(atlas)에 모아 한 번에 그린다 */
  const cards = [], fastened = []; // fastened: 압정 자리
  {
    const cell = stage.low ? 160 : 256, cols = 8, rows = 6, [atlas, g] = canvas2d(cols*cell, rows*cell);
    DECOR.forEach(([px, py, pw, ph, deg, type], k) => {
      const c = k % cols, r = Math.floor(k/cols), a = pw/ph, w = a > 1 ? cell : Math.round(cell*a), h = a > 1 ? Math.round(cell/a) : cell;
      T.drawCard(g, c*cell, r*cell, w, h, type, k + 1);
      const z = 0.0085 + (k % 9)*0.0011; cards.push({ geo: cardGeometry(pw/S, ph/S, k), matrix: at(X(px), Y(py), z, -D(deg)), cell: [c/cols, 1 - (r*cell + h)/(rows*cell), w/(cols*cell), h/(rows*cell)] });
      if (k % 2 === 0) fastened.push([X(px) + (k % 3 - 1)*0.004, Y(py) + ph/S*0.43, z]);
    });
    const m = add(merge(cards), T.std({ map: own(stage.texture(atlas)), roughness: 0.74 }), [0, 0, 0]); m.material.shadowSide = THREE.DoubleSide;
  }
  // 벽에 남은 테이프 조각과 찢긴 종이, 못 자국 (가운데 빈자리)
  {
    const strip = T.tex(64, 128, (g, w, h) => paint(g, w, h, 40, { base: '#cbbd9c', stain: '#8f7447', wear: 0.4 }));
    for (const [px, py, w, h, deg] of [[607, 377, 9, 38, 3], [704, 382, 40, 10, -14], [713, 520, 16, 24, 28], [586, 498, 26, 9, 32]]) { const m = add(cardGeometry(w/S, h/S, px, 0.35), T.std({ map: strip, roughness: 0.7 }), [X(px), Y(py), 0.0085], [0, 0, -D(deg)]); m.material.shadowSide = THREE.DoubleSide; }
    const holes = T.tex(256, 256, (g, w, h) => { const r = rng(9); g.clearRect(0, 0, w, h); for (let k = 0; k < 13; k++) { const x = r()*w, y = r()*h, R = 0.8 + r()*1.7; const e = g.createRadialGradient(x, y, 0, x, y, R*3); e.addColorStop(0, 'rgba(20,12,6,.95)'); e.addColorStop(0.35, 'rgba(30,18,8,.7)'); e.addColorStop(1, 'rgba(60,40,20,0)'); g.fillStyle = e; g.fillRect(x - R*3, y - R*3, R*6, R*6); } });
    const m = add(plane(0.22, 0.36), T.std({ map: holes, transparent: true, roughness: 1 }), [X(686), Y(385), 0.0078]); m.castShadow = false;
  }
  for (const [px, py, deg, pin] of TAPE_DECOR) hangTape('기록', px, py, deg, pin, scene);

  function hangTape(label, px, py, deg, pin, parent) {
    const g = T.group(), c = T.cassette(label); c.scale.setScalar(1.26); c.position.set(X(px), Y(py), 0.020); c.rotation.set(-0.16, 0.05, -D(deg)); g.add(c);
    const a = V(X(pin[0]), Y(pin[1]), 0.022), top = [-1, 1].map((s) => V(s*0.026, 0.030, 0.007).applyEuler(c.rotation).multiplyScalar(1.26).add(c.position));
    top.forEach((t) => g.add(T.mesh(T.tube([a, a.clone().lerp(t, 0.5).add(V(0, 0, 0.003)), t], 0.0021, 10, 6), threadMat())));
    parent.add(g); return g;
  }

  /* ---------------------------------------------------------------- 압정과 실 */
  function threadMat() { return thread.mat ??= T.std({ map: T.tex(32, 32, (g, w, h) => { g.fillStyle = '#84302a'; g.fillRect(0, 0, w, h); for (let k = -2; k < 6; k++) { g.strokeStyle = k % 2 ? 'rgba(88,20,14,.30)' : 'rgba(176,84,72,.30)'; g.lineWidth = 7; g.beginPath(); g.moveTo(k*10 - 8, h + 4); g.lineTo(k*10 + 26, -4); g.stroke(); } }), color: 0xffffff, roughness: 0.82 }); }
  function thread(a, b, { radius = 0.0029, sag = 0, seg = 14 } = {}) {
    const len = a.distanceTo(b), mid = a.clone().lerp(b, 0.5); mid.y -= len*0.012 + sag; mid.z += 0.002;
    const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid.multiplyScalar(2).sub(a.clone().add(b).multiplyScalar(0.5)), b), seg, radius, 6), uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i)*len/0.011); return g;
  }
  threadMat().map.wrapS = threadMat().map.wrapT = THREE.RepeatWrapping;
  const pinAt = (k, z = 0.024) => V(X(PIN[k][0]), Y(PIN[k][1]), z);
  const pins = [...Object.values(PIN).map(([px, py]) => [X(px), Y(py), 0.006]), ...fastened, [X(666), Y(442), 0.004], [X(702), Y(356), 0.004], [X(680), Y(438), 0.004]];
  {
    const head = T.lathe([[0, 0.0235], [0.0036, 0.0232], [0.0056, 0.0215], [0.0064, 0.0190], [0.0058, 0.0165], [0.0036, 0.0148], [0.0032, 0.0105], [0.0052, 0.0092], [0.0050, 0.0080], [0.0009, 0.0074], [0.0009, 0]], 16); head.rotateX(Math.PI/2);
    const im = new THREE.InstancedMesh(head, T.std({ color: 0xffffff, roughness: 0.42, metalness: 0.15 }), pins.length), r = rng(3), m = new THREE.Matrix4(), c = new THREE.Color();
    pins.forEach(([x, y, z], k) => { m.compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler((r() - 0.5)*0.5 - 0.15, (r() - 0.5)*0.5, 0)), V(0.9, 0.9, 0.9)); im.setMatrixAt(k, m); im.setColorAt(k, c.set(['#8f6a4a', '#70503a', '#84583e', '#5e4430'][k % 4])); }); im.castShadow = true; im.frustumCulled = false; scene.add(im);
  }
  // 장식 실: 하나의 물체로 합치고, 앞에서부터 필요한 만큼만 그린다
  const threads = new THREE.Mesh(new THREE.BufferGeometry(), threadMat()); threads.castShadow = threads.receiveShadow = true; threads.frustumCulled = false; scene.add(threads);
  const threadEnds = [];
  { let count = 0; const list = THREADS.map(([a, b], k) => ({ geo: thread(pinAt(a, 0.0235 + (k % 4)*0.0011), pinAt(b, 0.0235 + (k % 3)*0.0012)), matrix: new THREE.Matrix4() })); threads.geometry = merge(list); for (const { geo } of list) { count += geo.index.count; threadEnds.push(count); } }

  /* ---------------------------------------------------------------- 단서 카드 */
  const studio = createStudio();
  const clues = new Map();
  for (const [id, [px, py, pw, ph, deg, type, pin]] of Object.entries(SPOTS)) {
    const g = T.group(); g.visible = false; scene.add(g); let hook, size;
    if (type === 'tape') { g.add(hangTape({ testimony_tape: '증언', testimony_tape_b: '증언 (뒤)', testimony_tape_true: '증언' }[id], px, py, deg, pin, g)); hook = V(X(pin[0]), Y(pin[1]), 0.026); size = [0.132, 0.086]; }
    else {
      const w = pw/S, h = ph/S, W = 420, H = Math.round(W*ph/pw), z = 0.0195;
      const map = own(T.tex(W, H, (q) => T.drawCard(q, 0, 0, W, H, type, id.length*7 + pw, (c, x, y, iw, ih) => drawClue(id, c, x, y, iw, ih))));
      const m = T.mesh(cardGeometry(w, h, id.length*3, 0.8), T.std({ map, roughness: 0.74 }), [X(px), Y(py), z], [0, 0, -D(deg)], g); m.material.shadowSide = THREE.DoubleSide;
      hook = V(X(px), Y(py) + h*0.43, z + 0.012); size = [w, h]; const pm = T.mesh(new THREE.SphereGeometry(0.0062, 16, 12), T.M.flat('#7a1f14', 0.35), [hook.x, hook.y, z + 0.008], [0, 0, 0], g); pm.scale.z = 0.8;
    }
    clues.set(id, { id, group: g, hook, size, center: V(X(px), Y(py), 0.02), lift: 0, want: 0 });
  }
  // 가운데에 놓을 내 사진
  const self = T.group(); self.visible = false; scene.add(self);
  {
    const [px, py, pw, ph, deg] = CENTER, w = pw/S, h = ph/S;
    const map = own(T.tex(520, Math.round(520*ph/pw), (q, W, H) => T.drawCard(q, 0, 0, W, H, 'polaroid', 91, (c, x, y, iw, ih) => { const [b, k] = canvas2d(iw, ih); const v = k.createLinearGradient(0, 0, iw, ih); v.addColorStop(0, '#5b4a33'); v.addColorStop(1, '#17110b'); k.fillStyle = v; k.fillRect(0, 0, iw, ih); T.person(k, 'third', iw*0.5, ih*0.43, ih*0.205, 0.95); T.soften(k, iw, ih, 5); c.drawImage(b, x, y); })));
    const m = T.mesh(cardGeometry(w, h, 5, 0.7), T.std({ map, roughness: 0.72 }), [X(px), Y(py), 0.016], [0, 0, -D(deg)], self); m.material.shadowSide = THREE.DoubleSide; T.mesh(new THREE.SphereGeometry(0.0068, 16, 12), T.M.flat('#7a1f14', 0.35), [X(px), Y(py) + h*0.44, 0.024], [0, 0, 0], self);
  }
  const heart = V(X(CENTER[0]), Y(CENTER[1]) + CENTER[3]/S*0.44, 0.030);

  // 물건을 찍은 사진: 돌려 보기에 쓰는 것과 같은 모형을 작은 촬영대에서 찍는다
  function createStudio() {
    const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 0.05, 10), lamp = new THREE.PointLight(0xffc98c, 1.5, 0, 2); lamp.castShadow = true; lamp.shadow.mapSize.set(512, 512); lamp.shadow.bias = -0.002; lamp.position.set(-0.35, 0.55, 0.65); s.add(lamp, new THREE.HemisphereLight(0x9a8a70, 0x20160c, 0.35));
    const back = T.mesh(plane(3, 3), sideMat, [0, 0, -0.22], [0, 0, 0], s); back.castShadow = false;
    return (name, dist, rot = [0, 0, 0], y = 0, w = 384, h = 384, opt = {}) => { const o = T[name](...(opt.args || [])); o.rotation.set(...rot); o.position.y = y; s.add(o); if (opt.floor !== undefined) { const f = T.mesh(plane(3, 3), T.M.desk(), [0, opt.floor, 0], [-Math.PI/2, 0, 0], s); f.name = 'floor'; } cam.position.set(...(opt.from || [0, 0.04, 1])).normalize().multiplyScalar(dist); cam.lookAt(0, opt.look || 0, 0); const c = stage.snapshot(s, cam, w, h, { blur: 2.4, exposure: opt.exposure || 1.05 }); T.fade(c.getContext('2d'), w, h, 0.52); s.remove(o); const f = s.getObjectByName('floor'); if (f) s.remove(f); return c; };
  }
  function drawClue(id, g, x, y, w, h) {
    const shot = (c) => { g.drawImage(c, x, y, w, h); const v = g.createRadialGradient(x + w/2, y + h/2, h*0.2, x + w/2, y + h/2, h*0.8); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(14,8,3,.62)'); g.fillStyle = v; g.fillRect(x, y, w, h); }, r = w/h;
    const px = 360, py = Math.round(px/r), hand = (t, X0, Y0, s, a = 0) => { g.save(); g.translate(x + w*X0, y + h*Y0); g.rotate(a); g.font = `${Math.round(h*s)}px ${HAND}`; g.fillStyle = 'rgba(34,24,20,.88)'; g.fillText(t, 0, 0); g.restore(); };
    if (id === 'clock_1010') shot(studio('clock', 0.72, [0, -0.12, 0], 0, px, py));
    else if (id === 'scratched_photo') { const [c, q] = canvas2d(Math.round(w), Math.round(h)); T.groupPhoto(q, c.width, c.height, { blur: 3 }); T.fade(q, c.width, c.height, 0.45); g.drawImage(c, x, y, w, h); }
    else if (id === 'empty_trophy_spot') shot(studio('shelf', 0.78, [0.16, 0.05, 0], -0.02, px, py, { from: [0, 0.25, 1] }));
    else if (id === 'broken_frame') shot(studio('frame', 0.80, [0, 0.16, 0.02], 0, px, py));
    else if (id === 'hidden_trophy') shot(studio('trophy', 0.62, [0, 0.35, 0], -0.115, px, py, { from: [0.1, 0.16, 1], floor: -0.116 }));
    else if (id === 'dusty_shoes') shot(studio('shoes', 0.70, [0, 0.5, 0], -0.06, px, py, { args: ['#a89c84', true], from: [0.2, 0.75, 1], floor: -0.06 }));
    else if (id === 'mirror_uncovered') shot(studio('mirror', 0.78, [0, 0.10, 0], 0, px, py, { exposure: 1.5 }));
    else if (id === 'sofa_view') { // 소파에서 본 복도 입구: 방문은 보이지 않는다
      const [c, q] = canvas2d(320, Math.round(320/r)), W = c.width, H = c.height, v = q.createLinearGradient(0, 0, W, 0); v.addColorStop(0, '#6d5a3e'); v.addColorStop(0.5, '#8a7350'); v.addColorStop(1, '#4a3b28'); q.fillStyle = v; q.fillRect(0, 0, W, H); q.fillStyle = '#2f1c10'; q.fillRect(0, H*0.84, W, H*0.16);
      q.fillStyle = '#0d0906'; q.fillRect(W*0.42, H*0.14, W*0.24, H*0.74); q.fillStyle = '#4c3e2b'; q.beginPath(); q.moveTo(W*0.66, H*0.14); q.lineTo(W*0.58, H*0.24); q.lineTo(W*0.58, H*0.80); q.lineTo(W*0.66, H*0.88); q.fill(); q.fillStyle = '#24160d'; q.fillRect(W*0.395, H*0.10, W*0.026, H*0.78); q.fillRect(W*0.66, H*0.10, W*0.026, H*0.78); q.fillStyle = '#3b2c1d'; q.fillRect(0, H*0.66, W*0.30, H*0.34); T.soften(q, W, H, 3.2); T.fade(q, W, H, 0.4); shot(c);
    } else if (id === 'night_shift_memo') { hand('서연 오늘', 0.10, 0.36, 0.21, -0.03); hand('야간 근무', 0.10, 0.60, 0.21, -0.03); hand('9시~6시', 0.12, 0.82, 0.15, -0.03); }
    else if (id === 'work_record') { g.fillStyle = 'rgba(34,26,18,.86)'; g.font = `700 ${Math.round(h*0.115)}px ${FONT}`; g.fillText('근무 기록표', x + w*0.18, y + h*0.15); g.font = `${Math.round(h*0.092)}px ${FONT}`; ['20:52  출근', '21:34  판매', '22:10  판매  서연', '23:05  확인', '06:03  퇴근'].forEach((t, k) => g.fillText(t, x + w*0.18, y + h*(0.325 + k*0.166))); g.strokeStyle = 'rgba(168,40,26,.9)'; g.lineWidth = h*0.014; g.beginPath(); g.ellipse(x + w*0.40, y + h*0.625, w*0.28, h*0.088, -0.03, 0, 7); g.stroke(); }
    else if (id === 'unsent_letter') { hand('너에게.', 0.12, 0.13, 0.085); const l = rng(6); g.strokeStyle = 'rgba(40,30,26,.62)'; g.lineWidth = h*0.0052; for (let k = 0; k < 13; k++) { const Y0 = y + h*(0.21 + k*0.049); if (k === 5 || k === 9) continue; g.beginPath(); for (let t = 0.12; t < 0.72 + l()*0.18; t += 0.012) g.lineTo(x + w*t, Y0 + (l() - 0.5)*h*0.016); g.stroke(); } hand('서연', 0.66, 0.93, 0.085); }
    else if (id === 'police_memo') { g.fillStyle = 'rgba(34,26,18,.86)'; g.font = `700 ${Math.round(h*0.085)}px ${FONT}`; g.fillText('수사 메모', x + w*0.14, y + h*0.18); const l = rng(16); g.strokeStyle = 'rgba(40,30,20,.6)'; g.lineWidth = h*0.007; for (let k = 0; k < 9; k++) { const Y0 = y + h*(0.29 + k*0.066); g.beginPath(); g.moveTo(x + w*0.14, Y0); g.lineTo(x + w*(0.62 + l()*0.24), Y0); g.stroke(); } g.strokeStyle = 'rgba(168,40,26,.9)'; g.lineWidth = h*0.010; g.beginPath(); g.moveTo(x + w*0.13, y + h*0.445); g.lineTo(x + w*0.88, y + h*0.440); g.stroke(); }
  }

  /* ---------------------------------------------------------------- 전구 */
  const lampPos = V(0.008, 1.986, 0.53), hang = T.group(); hang.position.set(lampPos.x, 2.4, lampPos.z); hang.scale.setScalar(1.07); scene.add(hang);
  const light = new THREE.PointLight(0xffead6, 1, 0, 2); light.castShadow = true; light.shadow.mapSize.setScalar(stage.low ? 1024 : 2048); light.shadow.camera.near = 0.08; light.shadow.camera.far = 4; light.shadow.bias = -0.0012; light.shadow.normalBias = 0.004; light.shadow.radius = 7; light.shadow.intensity = 0.80;
  light.position.set(0, (lampPos.y - 2.4)/1.07 - 0.045, 0); hang.add(light);
  const black = T.M.flat('#120d08', 0.5), unlit = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, map: T.tex(128, 4, (g, w, h) => { const e = g.createLinearGradient(0, 0, w, 0); [[0, '#3b3124'], [0.10, '#2c241a'], [0.22, '#120e09'], [0.78, '#120e09'], [0.90, '#4a3e2d'], [1, '#3b3124']].forEach(([k, c]) => e.addColorStop(k, c)); g.fillStyle = e; g.fillRect(0, 0, w, h); }) });
  {
    const off = (lampPos.y - 2.4)/1.07; // 전구 중심. 소켓과 전선은 빛 바로 옆이라 조명을 받지 않는 검은 재질로 둔다.
    const B = (geo, mat, at, rot) => { const m = T.mesh(geo, mat, at, rot, hang); m.castShadow = m.receiveShadow = false; return m; };
    B(T.tube([V(0, 0.02, 0), V(0.001, -0.10, 0.002), V(0, -0.22, 0), V(0, off + 0.13, 0)], 0.0036, 40, 8), unlit);
    B(T.tube([V(-0.004, 0.02, 0), V(-0.007, -0.070, 0.002), V(-0.024, -0.130, 0.003), V(-0.024, -0.157, 0.003), V(-0.008, -0.166, 0.004), V(0.008, -0.148, 0.003), V(0.019, -0.112, 0.002), V(0.014, -0.070, 0), V(0.006, 0.02, 0)], 0.0036, 80, 8), unlit);
    const frayed = new THREE.MeshBasicMaterial({ color: 0x6b5232 }); B(T.tube([V(0, -0.186, 0.004), V(-0.006, -0.206, 0.005), V(-0.021, -0.240, 0.004)], 0.0012, 12, 5), frayed); B(T.tube([V(0.001, -0.166, 0.004), V(0.005, -0.186, 0.005), V(0.011, -0.200, 0.004)], 0.0020, 12, 5), unlit);
    B(T.lathe([[0, 0.142], [0.0050, 0.142], [0.0075, 0.131], [0.0165, 0.126], [0.0205, 0.118], [0.0212, 0.108], [0.0205, 0.1065], [0.0200, 0.080], [0.0205, 0.0780], [0.0205, 0.0665], [0.0165, 0.0650], [0, 0.065]], 32), unlit, [0, off, 0]);
    B(T.lathe([[0.0206, 0.0815], [0.0219, 0.0800], [0.0219, 0.0780], [0.0206, 0.0765]], 32), new THREE.MeshBasicMaterial({ color: 0xb39a6a, side: THREE.DoubleSide }), [0, off, 0]); B(T.lathe([[0.0213, 0.1085], [0.0216, 0.1078], [0.0213, 0.107]], 32), new THREE.MeshBasicMaterial({ color: 0x5a4a30, side: THREE.DoubleSide }), [0, off, 0]);
    B(new THREE.CylinderGeometry(0.0022, 0.0022, 0.016, 10), unlit, [0.027, off + 0.099, 0], [0, 0, Math.PI/2]); B(new THREE.SphereGeometry(0.0048, 14, 10), unlit, [0.0375, off + 0.0995, 0]);
    // 유리: 가운데는 밝고 테두리는 옅게 비친다
    const glass = new THREE.Mesh(T.lathe([[0, -0.0385], [0.010, -0.0378], [0.0210, -0.0335], [0.0300, -0.0250], [0.0352, -0.0130], [0.0365, -0.0010], [0.0345, 0.0120], [0.0290, 0.0255], [0.0230, 0.0380], [0.0195, 0.0500], [0.0185, 0.0660]], 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { uK: { value: 1 } },
      vertexShader: 'varying vec3 n, e; varying float y; void main(){ vec4 m = modelViewMatrix*vec4(position, 1.0); n = normalize(normalMatrix*normal); e = normalize(-m.xyz); y = position.y; gl_Position = projectionMatrix*m; }',
      fragmentShader: `uniform float uK; varying vec3 n, e; varying float y; void main(){ float f = clamp(abs(dot(n, e)), 0.0, 1.0), core = exp(-pow((y + 0.004)/0.030, 2.0)); float rim = 1.0 - smoothstep(0.10, 0.42, f); core *= f*f; vec3 c = mix(vec3(0.93, 0.85, 0.69), vec3(1.0, 0.985, 0.94), max(core, rim*0.75)); float a = max(mix(0.62, 1.0, core), rim*0.92); gl_FragColor = vec4(c*uK, a*mix(0.75, 1.0, smoothstep(0.062, 0.020, y))); }` })); glass.position.y = off; hang.add(glass);
    const hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.8, 2.3) }), wire = new THREE.Mesh(T.tube([V(-0.002, off + 0.036, 0), V(-0.011, off - 0.008, 0), V(-0.006, off - 0.002, 0.003), V(0, off - 0.010, -0.002), V(0.006, off - 0.002, 0.003), V(0.011, off - 0.008, 0), V(0.002, off + 0.036, 0)], 0.0009, 60, 6), hot); hang.add(wire); const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.0030, 0.0045, 0.028, 12), hot); stem.position.y = off + 0.050; hang.add(stem);
    hang.userData = { glass, wire };
    // 전구 둘레의 번짐
    const glowTex = own(stage.texture((() => { const [c, g] = canvas2d(256, 256), e = g.createRadialGradient(128, 128, 0, 128, 128, 128); e.addColorStop(0, 'rgba(255,232,190,1)'); e.addColorStop(0.10, 'rgba(255,214,150,.62)'); e.addColorStop(0.28, 'rgba(255,186,110,.20)'); e.addColorStop(0.6, 'rgba(255,160,80,.05)'); e.addColorStop(1, 'rgba(255,150,70,0)'); g.fillStyle = e; g.fillRect(0, 0, 256, 256); return c; })()));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.34 })); glow.scale.setScalar(0.66); glow.position.y = off; hang.add(glow); hang.userData.glow = glow;
  }
  const fill = new THREE.HemisphereLight(0xc2b59c, 0x66543e, 0.40); scene.add(fill); const front = new THREE.PointLight(0xcaa884, 0.62, 0, 2); front.position.set(0.1, 0.62, 1.75); scene.add(front);

  /* ---------------------------------------------------------------- 책상 */
  const desk = T.group(); scene.add(desk);
  const DY = 0.932;
  {
    const top = new THREE.Shape(); [[-0.575, 0], [0.575, 0], [0.575, -0.50], [-0.575, -0.50]].forEach(([x, y], k) => top[k ? 'lineTo' : 'moveTo'](x, y));
    const g = new THREE.ExtrudeGeometry(top, { depth: 0.026, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelSegments: 3 }), slab = T.mesh(T.uvm(g), T.M.desk(), [0, DY - 0.031, 0.045], [-Math.PI/2, 0, 0], desk); slab.name = 'top';
    { const p = slab.geometry.attributes.position, u = slab.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i)/1.24 + 0.5, Math.abs(p.getY(i))/0.62 + (p.getZ(i) < 0.02 ? 0.03 : 0)); }
    const w = T.M.wood(); T.mesh(T.rounded(1.06, 0.115, 0.022, 0.003), w, [0, DY - 0.092, 0.50], [0, 0, 0], desk); T.mesh(T.rounded(0.40, 0.088, 0.016, 0.004), w, [0.315, DY - 0.094, 0.512], [0, 0, 0], desk);
    T.mesh(T.tube([V(-0.045, 0, 0), V(-0.040, -0.004, 0.014), V(0, -0.010, 0.020), V(0.040, -0.004, 0.014), V(0.045, 0, 0)], 0.0042, 24, 8), T.M.metal('#4d4030', 0.5), [0.315, DY - 0.090, 0.520], [0, 0, 0], desk);
    for (const x of [-0.515, 0.515]) for (const z of [0.075, 0.485]) T.mesh(T.rounded(0.055, 0.86, 0.055, 0.004), w, [x, DY - 0.46, z], [0, 0, 0], desk); for (const x of [-0.53, 0.53]) T.mesh(T.rounded(0.40, 0.115, 0.020, 0.003), w, [x, DY - 0.092, 0.28], [0, Math.PI/2, 0], desk);
    const rec = T.recorder(); rec.position.set(-0.272, DY, 0.262); rec.rotation.y = 0.34; rec.scale.setScalar(1.10); desk.add(rec); desk.userData.recorder = rec;
    const note = (k, lines) => T.tex(360, 480, (q, W, H) => { paint(q, W, H, 50 + k, { base: '#bfb59e', stain: '#7c6746', wear: 1 }); const r = rng(k + 60); q.strokeStyle = 'rgba(46,36,26,.55)'; q.lineWidth = 3; for (let i = 0; i < lines; i++) { q.beginPath(); for (let t = 0.1; t < 0.76 + r()*0.16; t += 0.014) q.lineTo(W*t, H*(0.10 + i*0.043) + (r() - 0.5)*6); q.stroke(); } });
    const papers = [[-0.052, 0.185, 0.16, 0], [-0.030, 0.200, 0.03, 1], [0.215, 0.180, -0.30, 2], [0.250, 0.190, -0.10, 3], [0.315, 0.300, -0.20, 4]]; papers.forEach(([x, z, a, k]) => { const m = T.mesh(cardGeometry(0.150, 0.198, k + 2, 0.22), T.std({ map: note(k, 15 + k), roughness: 0.9 }), [x, DY + 0.0014 + k*0.0010, z], [-Math.PI/2, 0, a], desk); m.material.shadowSide = THREE.DoubleSide; m.scale.setScalar(0.92); });
    // 공책
    const book = T.group(); for (const [y, h, c] of [[0.0035, 0.004, '#b6a57f'], [0.012, 0.013, '#cbbd9b'], [0.0205, 0.004, '#bdae88']]) T.mesh(T.rounded(0.165, 0.205, h, 0.003), T.M.plastic(c, 0.85), [0, y, 0], [-Math.PI/2, 0, 0], book); const cover = T.tex(330, 410, (q, W, H) => { paint(q, W, H, 71, { base: '#c0b190', stain: '#76562a', wear: 0.9 }); q.fillStyle = 'rgba(36,26,18,.9)'; q.fillRect(0, 0, W*0.09, H); }); T.mesh(plane(0.163, 0.203), T.std({ map: cover, roughness: 0.85 }), [0, 0.0228, 0], [-Math.PI/2, 0, 0], book).castShadow = false; T.mesh(T.tube([V(0.078, 0.024, 0.03), V(0.092, 0.021, 0.024), V(0.096, 0.012, 0.034), V(0.084, 0.006, 0.05)], 0.0016, 16, 6), black, [0, 0, 0], [0, 0, 0], book); book.position.set(0.368, DY + 0.004, 0.292); book.rotation.y = -0.13; desk.add(book);
    // 엉킨 전선과 이어폰
    T.mesh(T.tube([V(-0.18, DY + 0.006, 0.415), V(-0.10, DY + 0.004, 0.425), V(0.00, DY + 0.004, 0.36), V(0.045, DY + 0.005, 0.285), V(-0.01, DY + 0.007, 0.262), V(-0.055, DY + 0.005, 0.315), V(0.00, DY + 0.009, 0.345), V(0.055, DY + 0.008, 0.30), V(0.02, DY + 0.010, 0.235), V(-0.02, DY + 0.006, 0.225), V(0.0, DY + 0.005, 0.185), V(0.09, DY + 0.005, 0.205)], 0.0021, 160, 7), black, [0, 0, 0], [0, 0, 0], desk);
    T.mesh(T.tube([V(0.045, DY + 0.006, 0.30), V(0.085, DY + 0.005, 0.34), V(0.125, DY + 0.006, 0.325)], 0.0021, 24, 7), black, [0, 0, 0], [0, 0, 0], desk); T.mesh(T.lathe([[0, -0.018], [0.0035, -0.018], [0.0050, 0], [0.0095, 0.006], [0.0098, 0.014], [0.0060, 0.018], [0, 0.018]], 20), T.M.metal('#6b655a', 0.4), [0.142, DY + 0.010, 0.318], [0, 0, -Math.PI/2 + 0.2], desk);
    T.mesh(T.tube([V(-0.385, DY + 0.018, 0.30), V(-0.43, DY + 0.006, 0.325), V(-0.455, DY + 0.004, 0.36), V(-0.41, DY + 0.004, 0.385), V(-0.36, DY + 0.004, 0.395)], 0.0022, 40, 7), black, [0, 0, 0], [0, 0, 0], desk);
    const r = rng(29), tack = T.lathe([[0, 0.008], [0.0045, 0.0078], [0.0055, 0.006], [0.0030, 0.004], [0.0028, 0.001], [0.0008, 0], [0.0004, -0.007]], 12), tacks = new THREE.InstancedMesh(tack, T.std({ color: 0xffffff, roughness: 0.4, metalness: 0.3 }), 26), m = new THREE.Matrix4(), c = new THREE.Color(); for (let k = 0; k < 26; k++) { const near = k < 20; m.compose(V(near ? 0.17 + r()*0.33 : -0.50 + r()*0.12, DY + 0.0045, near ? 0.10 + r()*0.30 : 0.24 + r()*0.18), new THREE.Quaternion().setFromEuler(new THREE.Euler(1.2 + r()*0.5, r()*6, r())), V(1.35, 1.35, 1.35)); tacks.setMatrixAt(k, m); tacks.setColorAt(k, c.set(['#8d7350', '#6b4a30', '#7d5236', '#6d5b40'][k % 4])); } tacks.castShadow = true; desk.add(tacks);
    const scrap = T.tex(80, 60, (q, W, H) => paint(q, W, H, 81, { base: '#b9a47a', stain: '#6f5228', wear: 1 })); for (const [x, z, a] of [[-0.445, 0.265, 0.3], [0.07, 0.10, 0.9]]) T.mesh(cardGeometry(0.045, 0.028, 4, 0.5), T.std({ map: scrap, roughness: 0.9 }), [x, DY + 0.002, z], [-Math.PI/2, 0, a], desk);
  }

  /* 떠다니는 먼지 */
  const DUST = 70, dustGeo = new THREE.BufferGeometry(), dustPos = new Float32Array(DUST*3), dustRnd = rng(100), dustSeed = [];
  for (let k = 0; k < DUST; k++) { dustPos.set([(dustRnd() - 0.5)*2.2, 0.7 + dustRnd()*1.6, 0.15 + dustRnd()*1.35], k*3); dustSeed.push(dustRnd()*6.3); }
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustTex = own(stage.texture((() => { const [c, g] = canvas2d(32, 32), e = g.createRadialGradient(16, 16, 0, 16, 16, 16); e.addColorStop(0, 'rgba(255,240,210,1)'); e.addColorStop(0.5, 'rgba(255,230,190,.5)'); e.addColorStop(1, 'rgba(255,220,170,0)'); g.fillStyle = e; g.fillRect(0, 0, 32, 32); return c; })()));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({ map: dustTex, size: 0.0085, transparent: true, opacity: 0.30, depthWrite: false, blending: THREE.AdditiveBlending })); dust.frustumCulled = false; scene.add(dust);

  /* ---------------------------------------------------------------- 상태 */
  const links = new Map(), LAMP = 1.74;
  let zoom = 1, zoomWant = 1, drag = null, flick = 0, focusRect = { x: 0, y: 0, w: 1, h: 1 }, aspect = 16/9, falling = [], converge = null;

  function setProgress(p) { // 0~1: 장식 실의 개수
    const n = Math.round(THREADS.length*Math.min(1, 0.22 + p*0.78)); threads.geometry.setDrawRange(0, n ? threadEnds[n - 1] : 0); stage.invalidate(true);
  }
  function setFound(ids) { let changed = false; for (const [id, c] of clues) { const on = ids.includes(id); if (c.group.visible !== on) { c.group.visible = on; changed = true; } } if (changed) stage.invalidate(true); }
  function removeLink(id) { const l = links.get(id); if (l) { scene.remove(l.mesh); l.mesh.geometry.dispose(); links.delete(id); stage.invalidate(true); } }
  function addLink(id, a, b, animate = false, cut = false) {
    removeLink(id); const A = clues.get(a).hook, B = clues.get(b).hook; let geo;
    if (cut) { // 끊어진 실: 양쪽 압정에 짧게 늘어져 있다
      const end = (p, s) => { const l = 0.085; return T.tube([p, p.clone().add(V(s*0.010, -l*0.35, 0.004)), p.clone().add(V(s*0.004, -l*0.7, 0.006)), p.clone().add(V(s*0.016, -l, 0.004))], 0.0027, 14, 6); };
      geo = merge([{ geo: end(A, 1), matrix: new THREE.Matrix4() }, { geo: end(B, -1), matrix: new THREE.Matrix4() }]);
    } else { geo = thread(A, B, { radius: 0.0036, seg: 28 }); }
    const mesh = T.mesh(geo, bright(), [0, 0, 0], [0, 0, 0], scene); links.set(id, { mesh, t: animate ? 0 : 1, total: geo.index?.count || 0 }); if (animate) geo.setDrawRange(0, 0); stage.invalidate(true);
  }
  const bright = () => bright.mat ??= (() => { const m = threadMat().clone(); m.color.set(0xffffff); m.emissive.set(0x5c0f08); m.emissiveIntensity = 0.55; return m; })();
  function dropString(a, b) { // 틀린 연결: 잠깐 걸렸다가 떨어진다
    const m = T.mesh(thread(clues.get(a).hook, clues.get(b).hook, { radius: 0.0032 }), bright(), [0, 0, 0], [0, 0, 0], scene); falling.push({ m, t: -0.35 }); stage.invalidate(true);
  }
  function setDrag(id, x, y) { // 화면 좌표(-1~1)로 끄는 실
    if (drag) { scene.remove(drag); drag.geometry.dispose(); drag = null; }
    if (id) { const to = onWall(x, y); if (to) drag = T.mesh(thread(clues.get(id).hook, to, { radius: 0.0032 }), bright(), [0, 0, 0], [0, 0, 0], scene); if (drag) drag.castShadow = false; }
    stage.invalidate();
  }
  const ray = new THREE.Raycaster(), wallPlane = new THREE.Plane(V(0, 0, 1), -0.03), hit = V();
  function onWall(x, y) { ray.setFromCamera(new THREE.Vector2(x, y), camera); return ray.ray.intersectPlane(wallPlane, hit)?.clone(); }

  function placeSelf(animate) {
    self.visible = true; self.position.z = animate ? 0.12 : 0;
    if (converge) { scene.remove(converge); converge.geometry.dispose(); }
    converge = T.mesh(merge(EDGE.map((k) => ({ geo: thread(pinAt(k, 0.027), heart, { radius: 0.0030 }), matrix: new THREE.Matrix4() }))), bright(), [0, 0, 0], [0, 0, 0], scene); converge.userData.t = animate ? 0 : 1; converge.geometry.setDrawRange(0, animate ? 0 : Infinity); stage.invalidate(true);
  }
  function clearSelf() { self.visible = false; if (converge) { scene.remove(converge); converge.geometry.dispose(); converge = null; } stage.invalidate(true); }

  // 넓게 볼 때(1)는 목표 이미지의 시점, 가까이 볼 때(0)는 보드가 화면을 채운다
  function placeCamera() {
    const f = Math.tan(D(54.6)/2), wide = { x: 0, y: 1.62, z: 2.0, pitch: -D(2.2) };
    const need = { w: 2.02, h: 1.12 }, r = focusRect; // 화면에서 보드를 보여 줄 빈 칸(0~1)
    const dist = Math.max(need.h/(2*f*r.h), need.w/(2*f*aspect*r.w)), cx = 0.005, cy = 1.525;
    const close = { x: cx - (r.x + r.w/2 - 0.5)*2*f*aspect*dist, y: cy + (r.y + r.h/2 - 0.5)*2*f*dist, z: Math.min(dist, 2.35), pitch: 0 };
    const t = zoom*zoom*(3 - 2*zoom), m = (a, b) => a + (b - a)*t, far = Math.max(1, (16/9)/aspect*0.92);
    camera.fov = 54.6; camera.aspect = aspect; camera.position.set(m(close.x, wide.x), m(close.y, wide.y), m(close.z, wide.z*Math.min(far, 1.15))); camera.rotation.set(m(close.pitch, wide.pitch), 0, 0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  }

  let bulbK = 1, sway = 0;
  function frame(dt, t) {
    let draw = !stage.low, shadow = false;
    if (Math.abs(zoomWant - zoom) > 1e-4) { zoom += (zoomWant - zoom)*Math.min(1, dt*3.2); if (Math.abs(zoomWant - zoom) < 0.002) zoom = zoomWant; placeCamera(); draw = true; }
    for (const l of links.values()) if (l.t < 1) { l.t = Math.min(1, l.t + dt/0.55); l.mesh.geometry.setDrawRange(0, Math.floor(l.total*l.t/3)*3); draw = shadow = true; }
    for (const c of clues.values()) if (Math.abs(c.want - c.lift) > 0.0005) { c.lift += (c.want - c.lift)*Math.min(1, dt*11); c.group.position.z = c.lift*0.030; draw = shadow = true; }
    if (self.position.z > 0) { self.position.z = Math.max(0, self.position.z - dt*0.20); draw = shadow = true; }
    else if (converge && converge.userData.t < 1) { converge.userData.t = Math.min(1, converge.userData.t + dt/1.4); const n = converge.geometry.attributes.position.count, per = n/EDGE.length; converge.geometry.setDrawRange(0, Math.floor(Math.floor(converge.userData.t*EDGE.length)*per)); draw = shadow = true; }
    falling = falling.filter((f) => { f.t += dt; if (f.t > 0) { f.m.position.y = -f.t*f.t*3.2; f.m.rotation.z = f.t*0.4; } draw = shadow = true; if (f.t > 0.7) { scene.remove(f.m); f.m.geometry.dispose(); return false; } return true; });
    // 전구의 불안정한 빛. 점멸 줄이기를 켜면 고정한다.
    if (!K.state.settings.reduceFlashing) { flick -= dt; if (flick < 0) { bulbK = 0.90 + Math.random()*0.12; flick = Math.random() < 0.08 ? 0.05 : 0.15 + Math.random()*0.9; } } else bulbK = 1;
    const want = LAMP*bulbK; light.intensity += (want - light.intensity)*Math.min(1, dt*16);
    const k = light.intensity/LAMP; hang.userData.glow.material.opacity = 0.34*k; hang.userData.glass.material.uniforms.uK.value = k;
    if (!stage.low) { sway += dt; const a = dustGeo.attributes.position; for (let i = 0; i < DUST; i++) { a.array[i*3] += Math.sin(sway*0.25 + dustSeed[i])*dt*0.006; a.array[i*3 + 1] -= dt*0.004*(1 + Math.sin(dustSeed[i])*0.6); if (a.array[i*3 + 1] < 0.7) a.array[i*3 + 1] = 2.3; } a.needsUpdate = true; }
    if (shadow) stage.invalidate(true); void t;
    return draw;
  }

  light.intensity = LAMP; placeCamera(); setProgress(0);
  return {
    scene, camera, opaque: true, frame,
    resize(w, h) { aspect = w/h; placeCamera(); },
    setFocus(rect) { focusRect = rect; placeCamera(); stage.invalidate(); },
    setZoom(v, now = false) { zoomWant = Math.min(1, Math.max(0, v)); if (now) { zoom = zoomWant; placeCamera(); } stage.invalidate(); }, get zoom() { return zoomWant; }, get moving() { return Math.abs(zoom - zoomWant) > 1e-3; },
    setFound, setProgress, addLink, removeLink, clearLinks() { [...links.keys()].forEach(removeLink); }, dropString, setDrag, placeSelf, clearSelf,
    lift(id, on) { const c = clues.get(id); if (c) c.want = on; },
    // 단서와 가운데 자리의 화면 위치(0~1)
    project(id) { const c = id === 'center' ? { center: V(X(CENTER[0]), Y(CENTER[1]), 0.02), size: [CENTER[2]/S, CENTER[3]/S] } : clues.get(id), p = c.center.clone().project(camera), q = c.center.clone().add(V(c.size[0], c.size[1], 0)).project(camera); return { x: p.x*0.5 + 0.5, y: 0.5 - p.y*0.5, w: Math.abs(q.x - p.x)*0.5, h: Math.abs(q.y - p.y)*0.5 }; },
    dispose() { owned.forEach((o) => o.dispose()); scene.traverse((o) => { o.geometry?.dispose(); }); },
  };
}
export const CLUE_SPOTS = Object.keys(SPOTS);
