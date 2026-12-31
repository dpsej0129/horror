// 현관. 평소에는 docs/target/03.png, 엔딩은 12.png.
// setEnding(true) 를 부르면 현관문이 열리고 새벽빛이 들어온다. 신발장은 두 상태 모두 03 의 키 큰 형태다.
import { createKit, random, noise, fbm, smooth, clamp, shared } from './_s2-kit.js';

const X = [2.3, 4.3], Z = [-16.2, -14.2], DOOR = [2.85, 3.75], OUT = -16.4;
const CAB = { x: 2.3, z0: -14.31, z1: -16.03, w: 0.36, h: 2.27 };
const SUN = { x: -0.35, y: -0.387, z: 1 }; // 햇빛이 나아가는 방향(z 1m 당)

const LOOPS = { // 벽 손상  시계  센서등: 세기, 켜지는 데 걸리는 시간, 깜빡임, 색
  1: { ruin: 0.50, clocks: 0,  lamp: 1.00, delay: 0.05, flicker: 0.00, color: 0xffe8c8 },
  2: { ruin: 0.56, clocks: 0,  lamp: 0.86, delay: 0.45, flicker: 0.10, color: 0xffe0b0 },
  3: { ruin: 0.64, clocks: 2,  lamp: 0.66, delay: 0.90, flicker: 0.35, color: 0xffcb88 },
  4: { ruin: 0.78, clocks: 6,  lamp: 0.36, delay: 1.40, flicker: 0.90, color: 0xffa060 },
  5: { ruin: 0.92, clocks: 16, lamp: 0.22, delay: 0.60, flicker: 0.60, color: 0xff4a30 },
};

export function createRoom(ctx) {
  const { THREE, materials, events, state } = ctx;
  const kit = createKit(ctx), { rbox, cushion, tube, lathe, extrude, Parts, phys, canvas, V, boxOf, tinted } = kit, common = shared(ctx);
  const group = new THREE.Group(); group.name = 'entry';
  const sub = (name, parent = group) => { const g = new THREE.Group(); g.name = name; parent.add(g); return g; };
  const colliders = [], lights = [], normal = sub('normal'), always = sub('always'), dawn = sub('dawn'); dawn.visible = false;

  /* ---------------------------------------------------------------- 신발장 */
  const cabinet = sub('shoeCabinet', always), sideTone = new THREE.Vector4(0.075, 0.043, 0.025, 0.55);
  {
    const p = new Parts(), still = { value: 0 }, brown = kit.ruin(tinted('woodLight', 0.80, 0.92, 0.52), { level: still, matte: true, fade: [0.104, 0.063, 0.024, 0.76] }), dark = kit.ruin(tinted('woodDark', 1.6, 1.45, 1.2), { level: still, matte: true, fade: sideTone }), cream = kit.ruin(tinted('doorPaint', 0.95, 0.93, 0.84), { level: still, matte: true }), L = CAB.z0 - CAB.z1, x1 = CAB.x + CAB.w;
    const zc = (CAB.z0 + CAB.z1)/2, W = CAB.w - 0.02, xc = CAB.x + W/2;
    for (const [z, c] of [[CAB.z0 - 0.011, 0.95], [CAB.z1 + 0.011, 0.6]]) p.add(dark, rbox(W, CAB.h, 0.022, 0.003), { p: [xc, CAB.h/2, z], c: (x, y) => c*(0.75 + 0.35*smooth(-1.1, 0.4, y)) });
    p.add(dark, rbox(W, 0.022, L, 0.003), { p: [xc, CAB.h - 0.011, zc], c: 0.8 }); p.add(dark, rbox(0.01, CAB.h, L - 0.03, 0.002), { p: [CAB.x + 0.012, CAB.h/2, zc], c: 0.45 });
    p.add(dark, rbox(W - 0.02, 0.075, L - 0.03, 0.003), { p: [xc - 0.01, 0.038, zc], c: 0.7 });
    const cut = [CAB.z0 - 0.014, CAB.z0 - 0.014 - (L - 0.028)/3, CAB.z0 - 0.014 - (L - 0.028)*2/3, CAB.z1 + 0.014], pair = (cut[0] + cut[2])/2, PL = cut[0] - cut[2];
    p.add(dark, rbox(W, CAB.h - 0.1, 0.02, 0.003), { p: [xc, CAB.h/2 + 0.04, cut[2]], c: 0.75 });
    for (const [y, t, c] of [[0.900, 0.024, 1.15], [1.300, 0.022, 0.8], [0.090, 0.02, 0.6]]) p.add(y === 0.9 ? brown : dark, rbox(W + 0.012, t, PL, 0.003), { p: [xc + 0.004, y, pair], c });
    // 문짝: 갈색과 크림색이 번갈아 있고, 끝은 위아래로 긴 문 하나
    const door = (m, a, b, y0, y1, c) => p.add(m, rbox(0.020, y1 - y0 - 0.006, a - b - 0.006, 0.004, { grain: 'y' }), { p: [x1 - 0.010, (y0 + y1)/2, (a + b)/2], c: (x, y, z) => c*(0.86 + 0.28*fbm(x + a*7, y*3, z*5, 3))*(1 - 0.30*smooth(0.05, 0.0, Math.min((a - b)/2 - Math.abs(z), (y1 - y0)/2 - Math.abs(y)))) });
    door(brown, cut[0], cut[1], 1.312, 2.246, 0.95); door(cream, cut[1], cut[2], 1.312, 2.246, 1.0); door(brown, cut[0], cut[1], 0.102, 0.886, 0.95); door(cream, cut[1], cut[2], 0.102, 0.886, 1.0); door(brown, cut[2], cut[3], 0.102, 2.246, 0.82);
    const pull = (z, y) => p.add('metalDark', tube([[x1, y - 0.055, z], [x1 + 0.026, y - 0.052, z], [x1 + 0.030, y, z], [x1 + 0.026, y + 0.052, z], [x1, y + 0.055, z]], 0.0052, { seg: 22, radial: 7 }), { c: 1.7 });
    pull(cut[1] + 0.045, 1.43); pull(cut[1] - 0.045, 1.43); pull(cut[1] + 0.045, 0.765); pull(cut[1] - 0.045, 0.765); pull(cut[2] - 0.05, 1.12);
    // 칠이 떨어진 자리는 합판 색이 드러난다
    const r = random(40);
    // 가운데 칸: 열쇠, 장갑, 손전등, 고지서
    const y = 0.913, N = (z) => [CAB.x + 0.20, y, z];
    p.add('fabricDark', cushion(0.11, 0.028, 0.20, { r: 0.010, n: [8, 3, 12], wrinkle: 0.010, seed: 3 }), { p: [CAB.x + 0.22, y + 0.014, pair - 0.08], r: [0, 0.5, 0], c: 1.5 }); p.add('fabricDark', cushion(0.10, 0.026, 0.19, { r: 0.010, n: [8, 3, 12], wrinkle: 0.010, seed: 8 }), { p: [CAB.x + 0.17, y + 0.036, pair - 0.13], r: [0, 1.2, 0.05], c: 1.2 });
    for (let k = 0; k < 4; k++) p.add('fabricDark', cushion(0.022, 0.020, 0.075, { r: 0.008, n: [3, 3, 5], wrinkle: 0.004, seed: k }), { p: [CAB.x + 0.245 + k*0.016, y + 0.012, pair - 0.20 + k*0.018], r: [0, 0.55 + k*0.13, 0], c: 1.4 });
    const ring = new THREE.TorusGeometry(0.013, 0.0014, 6, 18); p.add('metal', ring, { p: [CAB.x + 0.24, y + 0.003, pair + 0.21], r: [Math.PI/2, 0, 0] }); const yel = phys({ color: 0xb08a1c, roughness: 0.6 });
    for (let k = 0; k < 4; k++) { const a = 0.4 + k*0.75, z = pair + 0.21 + Math.cos(a)*0.034, x = CAB.x + 0.24 + Math.sin(a)*0.034; p.add(k === 1 ? yel : k % 2 ? 'brass' : 'metal', rbox(0.018, 0.0024, 0.020, 0.0008), { p: [x, y + 0.004, z], r: [0, a, 0] }); p.add(k % 2 ? 'brass' : 'metal', rbox(0.006, 0.002, 0.032, 0.0006), { p: [x + Math.sin(a)*0.024, y + 0.004, z + Math.cos(a)*0.024], r: [0, a, 0] }); }
    p.add(yel, rbox(0.030, 0.012, 0.050, 0.003), { p: [CAB.x + 0.27, y + 0.007, pair + 0.29], r: [0, 0.6, 0], c: 0.9 });
    for (let k = 0; k < 3; k++) p.add('paper', rbox(0.11, 0.0015, 0.21, 0.0005, { seg: 1 }), { p: [CAB.x + 0.16, y + 0.002 + k*0.002, pair + 0.06], r: [0, 0.3 + k*0.2, 0], c: 0.55 + k*0.1 });
    p.add('plastic#2c2c2e', new THREE.CylinderGeometry(0.014, 0.014, 0.13, 14), { p: [CAB.x + 0.26, y + 0.015, pair + 0.05], r: [Math.PI/2, 0, 1.0] });
    void r; void N; p.build(cabinet);
    // 칠이 떨어진 자국
    const peel = canvas(256, 512, (g, w, h) => { const q = random(8); g.clearRect(0, 0, w, h); for (let k = 0; k < 110; k++) { const ex = q() < 0.86, x = ex ? (q() < 0.5 ? q()**3*0.12 : 1 - q()**3*0.12) : q(), y = q()**0.6, s = 1.5 + q()**4*17; g.fillStyle = `rgba(${66 + q()*34},${50 + q()*26},${34 + q()*16},${0.4 + q()*0.5})`; g.beginPath(); for (let i = 0; i < 9; i++) { const a = i/9*Math.PI*2, d = s*(0.35 + q()*0.8); g.lineTo(x*w + Math.cos(a)*d*0.6, y*h + Math.sin(a)*d*1.5); } g.fill(); } });
    const pm = kit.track(new THREE.MeshStandardMaterial({ map: peel, transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
    for (const [y0, y1] of [[1.315, 2.243], [0.105, 0.883]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(cut[1] - cut[2] - 0.01, y1 - y0).rotateY(Math.PI/2), pm); m.position.set(x1 + 0.0008, (y0 + y1)/2, (cut[1] + cut[2])/2); m.receiveShadow = true; cabinet.add(m); }
  }

  /* ---------------------------------------------------------------- 문턱, 타일 걸레받이, 스위치 */
  const tile = tinted('tileEntry', 0.46, 0.50, 0.40), tileTone = tile.color.clone();
  {
    const p = new Parts(), wood = kit.ruin(tinted('woodDark', 1.6, 1.5, 1.3), { level: { value: 0 }, fade: [0.115, 0.070, 0.042, 0.5] }), h = 0.125, t = 0.022;
    p.add(wood, rbox(1.4, 0.040, 0.115, 0.008), { p: [3.3, 0.016, -14.215], c: (x, y, z) => 0.9 + 0.35*fbm(x*6, y*9, z*22, 3) });
    const run = (a, b, x, z, along) => p.add(tile, rbox(along ? t : b - a, h, along ? b - a : t, 0.003), { p: along ? [x, h/2, (a + b)/2] : [(a + b)/2, h/2, z], c: (q, y, w) => 0.82 + 0.3*fbm((q + w)*9, y*20, 2, 3) });
    run(Z[0], CAB.z1 - 0.005, X[0] + t/2, 0, true); run(CAB.z0 + 0.005, Z[1], X[0] + t/2, 0, true); run(Z[0], Z[1], X[1] - t/2, 0, true); run(X[0], DOOR[0] - 0.09, 0, Z[0] + t/2); run(DOOR[1] + 0.09, X[1], 0, Z[0] + t/2);
    p.add(tile, rbox(0.045, 0.030, CAB.z0 - CAB.z1 + 0.10, 0.004), { p: [CAB.x + CAB.w + 0.010, 0.015, (CAB.z0 + CAB.z1)/2], c: 0.75 }); // 신발장 앞 턱
    p.add('plastic', rbox(0.075, 0.12, 0.010, 0.003), { p: [4.05, 1.22, Z[0] + 0.005], c: 0.62 }); p.add('plastic', rbox(0.024, 0.040, 0.014, 0.003), { p: [4.05, 1.22, Z[0] + 0.009], c: 0.5 });
    p.build(always);
  }

  /* ---------------------------------------------------------------- 둥근 센서등 */
  const domeTex = canvas(256, 128, (g, w, h) => {
    const r = random(6), gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#fff3d2'); gr.addColorStop(0.5, '#ffe2a6'); gr.addColorStop(1, '#a87a3c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    kit.blots(g, w, h, r, 46, 'rgba(74,48,18,.34)', 16); for (let k = 0; k < 90; k++) { g.fillStyle = `rgba(48,30,12,${0.2 + r()*0.5})`; g.beginPath(); g.ellipse(r()*w, h*(1 - r()**2*0.7), 0.6 + r()*2.6, 0.5 + r()*1.6, r()*3, 0, 7); g.fill(); }
  });
  const domeMat = phys({ color: 0x8d8674, roughness: 0.35, emissive: 0xffffff, emissiveMap: domeTex, emissiveIntensity: 0 }); domeMat.name = 'dome';
  const lampAt = V(3.36, 2.27, -15.02);
  {
    const p = new Parts(); p.add('metal#c8c0b0', new THREE.LatheGeometry([[0.138, 0.088], [0.150, 0.090], [0.162, 0.100], [0.162, 0.130]].map((q) => new THREE.Vector2(...q)), 44), { c: 0.85 });
    p.add(domeMat, new THREE.LatheGeometry([[0.001, 0.008], [0.030, 0.009], [0.060, 0.016], [0.092, 0.031], [0.118, 0.054], [0.134, 0.078], [0.140, 0.096]].map((q) => new THREE.Vector2(...q)), 44), { c: 1 }); p.add('brass', lathe([[0.001, -0.004], [0.007, -0.001], [0.009, 0.006], [0.006, 0.012]], 14), { c: 0.6 });
    const g = sub('domeLamp', always); p.build(g, { cast: false }); g.position.copy(lampAt);
  }
  const lamp = new THREE.PointLight(0xffe8c8, 0, 4.4, 1.7); lamp.castShadow = true; lamp.shadow.radius = 5; lamp.position.set(lampAt.x, 1.72, lampAt.z); lamp.name = 'entryLamp'; group.add(lamp); lights.push(lamp);
  const halo = kit.glow(0xffc878, 0.9, 0.16); halo.position.set(lampAt.x, 2.28, lampAt.z); normal.add(halo);

  /* ---------------------------------------------------------------- 신발 세 켤레 */
  const shoeMat = phys({ color: 0xb3a990, roughness: 0.88, side: THREE.DoubleSide }), soleMat = phys({ color: 0xa79e8b, roughness: 0.8, side: THREE.DoubleSide }), laceMat = phys({ color: 0xb9b09a, roughness: 0.9 }); shoeMat.name = 'sneaker'; soleMat.name = 'sole'; laceMat.name = 'lace';
  function sneaker(p, M, side, { dust = 0, tone = 1 } = {}) { // 앞코가 +z, 길이 28cm
    const L = 0.285, lerp = (T, t) => { let k = 1; while (k < T.length - 1 && T[k][0] < t) k++; const [a, u] = T[k - 1], [b, v] = T[k], q = clamp((t - a)/(b - a), 0, 1), e = q*q*(3 - 2*q); return u + (v - u)*e; };
    const width = [[0, 0.017], [0.04, 0.029], [0.10, 0.034], [0.22, 0.035], [0.42, 0.034], [0.62, 0.045], [0.78, 0.047], [0.90, 0.039], [0.97, 0.024], [1, 0.010]], height = [[0, 0.066], [0.06, 0.080], [0.22, 0.062], [0.36, 0.070], [0.44, 0.086], [0.60, 0.070], [0.76, 0.052], [0.90, 0.043], [1, 0.022]];
    const cx = (t) => side*(0.010*Math.sin(t*Math.PI*0.9) - 0.006*t), rise = (t) => 0.012*smooth(0.76, 1, t) + 0.004*smooth(0.1, 0, t);
    const open = [[1, 0], [1.02, 0.35], [0.95, 0.72], [0.80, 1], [0.66, 0.96], [0.58, 0.45], [0, 0.34]], shut = [[1, 0], [1.03, 0.30], [0.96, 0.60], [0.78, 0.84], [0.50, 0.96], [0.24, 1.0], [0, 1.0]];
    const N = 30, P = [], C = [], I = [], K = 13; // 단면 13점을 뒤꿈치에서 앞코까지 잇는다
    for (let i = 0; i <= N; i++) { const t = i/N, w = lerp(width, t), h = lerp(height, t), m = smooth(0.40, 0.47, t);
      for (let k = 0; k < K; k++) { const j = k < 7 ? k : 12 - k, s = k < 7 ? 1 : -1, u = open[j][0]*(1 - m) + shut[j][0]*m, v = open[j][1]*(1 - m) + shut[j][1]*m; P.push(cx(t) + s*w*u, 0.026 + rise(t) + h*v, (t - 0.5)*L);
        const inside = (1 - m)*(j >= 5 ? 1 : j === 4 ? 0.4 : 0), panel = (t > 0.80 || (t > 0.44 && j >= 4) || (t < 0.14) ? 0.84 : 1)*(Math.abs(t - 0.30) < 0.025 || Math.abs(t - 0.37) < 0.018 ? 0.7 : 1); C.push(tone*(1 - 0.86*inside)*panel*(0.78 + 0.34*fbm(t*9 + side*3, k*0.7, 5, 3)) + dust*0.25*smooth(0.4, 1, v)*(1 - inside)); } }
    for (let i = 0; i < N; i++) for (let k = 0; k < K - 1; k++) { const a = i*K + k, b = a + K; I.push(a, a + 1, b, b, a + 1, b + 1); }
    for (const [i, f] of [[0, 1], [N, 0]]) for (let k = 0; k < (f ? 3 : 6); k++) { const a = i*K + k, b = i*K + 12 - k; if (k === 5) { if (f) I.push(a, b, a + 1); else I.push(a, a + 1, b); } else if (f) I.push(a, b, a + 1, a + 1, b, b - 1); else I.push(a, a + 1, b, a + 1, b - 1, b); } // 뒤꿈치와 앞코 막기
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); let q = 0; p.add(shoeMat, g, { m: M, c: () => C[q++] });
    const S = [], T = [], rows = [[1.05, 0], [1.14, 0.004], [1.15, 0.020], [1.08, 0.030], [0.95, 0.031]]; for (let i = 0; i <= N; i++) { const t = i/N, w = lerp(width, t) + 0.002, z = (t - 0.5)*(L + 0.014); for (const s of [1, -1]) for (const [e, y] of rows) S.push(cx(t) + s*w*e, y*(1.15 - 0.2*t) + rise(t)*(y > 0.002 ? 1 : 0.8), z); }
    for (let i = 0; i < N; i++) for (const o of [0, 5]) for (let k = 0; k < 4; k++) { const a = i*10 + o + k, b = a + 10; if (o) T.push(a, b, a + 1, b, b + 1, a + 1); else T.push(a, a + 1, b, b, a + 1, b + 1); }
    for (const [i, f] of [[0, 1], [N, -1]]) for (let k = 0; k < 4; k++) { const a = i*10 + k, b = i*10 + 5 + k; if (f < 0) T.push(a, a + 1, b, b, a + 1, b + 1); else T.push(a, b, a + 1, b, b + 1, a + 1); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(S, 3)); sg.setIndex(T); sg.computeVertexNormals(); p.add(soleMat, sg, { m: M, c: (x, y, z) => tone*(y < 0.008 ? 0.55 : 0.92)*(0.72 + 0.4*fbm(x*40, y*60, z*30, 3)) });
    for (let k = 0; k < 5; k++) { const t = 0.47 + k*0.062, w = lerp(width, t)*0.52, y = 0.026 + rise(t) + lerp(height, t), z = (t - 0.5)*L; p.add(laceMat, tube([[cx(t) - w, y - 0.008, z], [cx(t) - w*0.4, y + 0.0035, z + (k % 2 ? 0.004 : -0.004)], [cx(t) + w*0.4, y + 0.0035, z + (k % 2 ? -0.004 : 0.004)], [cx(t) + w, y - 0.008, z]], 0.0024, { seg: 12, radial: 5 }), { m: M, c: tone }); }
    p.add(laceMat, tube([[cx(0.45), 0.113, -0.006], [cx(0.45) + 0.018, 0.116, 0.002], [cx(0.45) + 0.026, 0.118, -0.018], [cx(0.45), 0.112, -0.006], [cx(0.45) - 0.020, 0.115, 0.004], [cx(0.45) - 0.028, 0.114, -0.016]], 0.0020, { seg: 26, radial: 5 }), { m: M, c: tone*0.95 });
    p.add(shoeMat, cushion(0.040, 0.010, 0.060, { r: 0.004, n: [6, 2, 6], wrinkle: 0.002, seed: 2 }), { m: M, p: [cx(0.43), 0.101, -0.019], r: [-0.22, 0, 0], c: tone*0.62 });
  }
  const pose = (x, z, a) => new THREE.Matrix4().compose(V(x, 0.002, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), V(1, 1, 1));
  // [x, z, 방향(0 = 앞코가 남쪽)] 평소 자리와 엔딩에서 가지런히 놓인 자리
  const pairs = [
    { name: 'shoesA', at: [[2.80, -14.93, 1.95], [2.83, -14.76, 1.80]], row: [[2.93, -14.60, Math.PI + 0.10], [3.05, -14.60, Math.PI - 0.12]], tone: 0.92 },
    { name: 'shoesB', at: [[2.93, -14.52, 2.75], [3.12, -14.53, 3.02]], row: [[3.24, -14.60, Math.PI + 0.06], [3.36, -14.60, Math.PI - 0.05]], tone: 0.86 },
    { name: 'shoesC', at: [[3.70, -14.50, 0.62], [3.80, -14.66, 0.72]], row: [[3.55, -14.60, Math.PI + 0.10], [3.68, -14.60, Math.PI - 0.14]], tone: 0.98, dust: 1 },
  ];
  const shoes = {};
  for (const s of pairs) for (const [mode, parent] of [['at', normal], ['row', dawn]]) { const g = sub(s.name, parent), p = new Parts(); s[mode].forEach(([x, z, a], k) => sneaker(p, pose(x, z, a), k ? -1 : 1, { tone: s.tone*(mode === 'row' ? 1.15 : 1), dust: mode === 'at' ? s.dust : 0 })); p.build(g); if (mode === 'at') shoes[s.name] = g; }
  { // 거미줄
    const web = canvas(256, 256, (g, w) => { const r = random(12); g.clearRect(0, 0, w, w); g.strokeStyle = 'rgba(214,208,192,.75)'; g.lineWidth = 1; const c = [w*0.42, w*0.46], arms = []; for (let k = 0; k < 13; k++) { const a = k/13*Math.PI*2 + r()*0.3, l = w*(0.34 + r()*0.2); arms.push([a, l]); g.beginPath(); g.moveTo(...c); g.lineTo(c[0] + Math.cos(a)*l, c[1] + Math.sin(a)*l); g.stroke(); } g.lineWidth = 0.7; for (let q = 1; q < 11; q++) { g.beginPath(); arms.concat([arms[0]]).forEach(([a, l], k) => { const d = l*q/11*(0.92 + r()*0.12), x = c[0] + Math.cos(a)*d, y = c[1] + Math.sin(a)*d; if (!k) g.moveTo(x, y); else g.lineTo(x, y); }); g.stroke(); } });
    const m = kit.track(new THREE.MeshStandardMaterial({ map: web, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 1, opacity: 0.62 })); m.name = 'web';
    for (const [x, y, z, rx, ry, s] of [[3.66, 0.085, -14.48, -1.15, 0.5, 0.26], [3.79, 0.095, -14.60, -1.35, -0.4, 0.27], [3.60, 0.05, -14.42, -0.7, 0.3, 0.19], [3.90, 0.07, -14.70, -0.9, 1.1, 0.24]]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(s, s), m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); o.renderOrder = 3; shoes.shoesC.add(o); }
  }
  { // 바닥 부스러기
    const p = new Parts(), r = random(33); for (let k = 0; k < 90; k++) p.add('plaster', new THREE.IcosahedronGeometry(0.002 + r()**4*0.016, 0), { p: [r.range(2.7, 4.25), 0.002, r.range(-16.1, -14.3)], r: [r()*6, r()*6, 0], s: [1.2, 0.25, 1], c: 0.4 + r()*0.5 }); p.build(normal, { cast: false });
  }

  /* 현관문의 칠. 청회색 철문에 긁힌 자국과 녹 */
  const doorTex = canvas(512, 1208, (g, w, h) => {
    const r = random(27); g.fillStyle = '#8f979c'; g.fillRect(0, 0, w, h); kit.blots(g, w, h, r, 70, 'rgba(60,66,68,.20)', 130); kit.blots(g, w, h, r, 50, 'rgba(176,180,176,.12)', 90);
    for (let k = 0; k < 70; k++) { const x = r()*w, y = r()*h, l = 30 + r()*190; const gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, `rgba(66,58,46,${0.10 + r()*0.22})`); gr.addColorStop(1, 'rgba(66,58,46,0)'); g.fillStyle = gr; g.fillRect(x, y, 1.5 + r()*6, l); }
    const chip = (x, y, s, rust) => { const pts = []; const n = 7 + (r()*6 | 0); for (let i = 0; i < n; i++) { const a = i/n*Math.PI*2, d = s*(0.3 + r()*0.9); pts.push([x + Math.cos(a)*d*1.25, y + Math.sin(a)*d*0.8]); } const fill = (c, o) => { g.fillStyle = c; g.beginPath(); pts.forEach(([a, b]) => g.lineTo(a + o, b + o)); g.fill(); }; fill('rgba(28,28,26,.55)', 1.2); const v = r(); fill(rust ? `rgb(${80 + v*26},${66 + v*18},${52 + v*12})` : `rgb(${132 + v*36},${130 + v*34},${118 + v*32})`, 0); };
    const spots = [[0.25, 0.05], [0.65, 0.20], [0.80, 0.28], [0.80, 0.56], [0.86, 0.62], [0.30, 0.42], [0.62, 0.77], [0.75, 0.78], [0.12, 0.88], [0.90, 0.95]];
    for (const [x, y] of spots) for (let k = 0; k < 16; k++) chip((x + (r() - 0.5)*0.22)*w, (y + (r() - 0.5)*0.06)*h, 1.5 + r()**3*17, r() < 0.45);
    for (let k = 0; k < 190; k++) { const e = r() < 0.5, x = e ? (r() < 0.5 ? r()**3*0.10 : 1 - r()**3*0.10) : r(), y = e ? r() : (r() < 0.4 ? r()**3*0.05 : 1 - r()**3*0.10); chip(x*w, y*h, 1 + r()**2*8, true); }
    for (let k = 0; k < 60; k++) { g.strokeStyle = `rgba(${190},${188},${176},${0.08 + r()*0.22})`; g.lineWidth = 0.6 + r(); const x = r()*w, y = r()*h, a = r()*3, l = 8 + r()*60; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a)*l, y + Math.sin(a)*l); g.stroke(); }
  });
  const steel = (color) => { const m = kit.track(new THREE.MeshStandardMaterial({ map: doorTex, color, roughness: 0.50, metalness: 0.15, envMapIntensity: 1.1 })); m.name = 'doorSteel'; return m; };

  /* ---------------------------------------------------------------- 문에 다는 자물쇠, 사슬, 손잡이 (문짝의 왼쪽 아래가 원점, 방 쪽이 +z) */
  function doorHardware(parent, { chain = true, width = 0.844 } = {}) {
    const p = new Parts(), br = phys({ color: 0x8d7a52, roughness: 0.42, metalness: 0.35, envMapIntensity: 1.4 }), st = phys({ color: 0x8f897c, roughness: 0.40, metalness: 0.4, envMapIntensity: 1.4 }), x = 0.02;
    const disc = (r, d, px, py, key = br, c = 0.9) => p.add(key, new THREE.CylinderGeometry(r, r*1.04, d, 24), { p: [px, py, d/2], r: [Math.PI/2, 0, 0], c });
    p.add(br, rbox(0.135, 0.028, 0.006, 0.002), { p: [x + 0.075, 1.375, 0.003], c: 0.7 }); p.add('rubber', rbox(0.095, 0.007, 0.002, 0.0008), { p: [x + 0.080, 1.376, 0.0065] }); for (const k of [0.018, 0.134]) disc(0.004, 0.008, x + k, 1.375, st, 0.7); // 우편 투입구 모양 판
    p.add(br, rbox(0.130, 0.088, 0.030, 0.005), { p: [x + 0.058, 1.205, 0.015], c: 0.62 }); disc(0.024, 0.044, x + 0.090, 1.205); disc(0.013, 0.052, x + 0.090, 1.205, st, 0.6); p.add(br, rbox(0.030, 0.070, 0.024, 0.003), { p: [x - 0.026, 1.205, 0.012], c: 0.5 }); // 보조 자물쇠
    p.add(st, rbox(0.155, 0.058, 0.006, 0.002), { p: [x + 0.085, 1.035, 0.003], c: 0.62 }); p.add(br, rbox(0.110, 0.012, 0.010, 0.002), { p: [x + 0.085, 1.035, 0.009], c: 0.8 }); disc(0.007, 0.018, x + 0.118, 1.035, br, 0.9);
    if (chain) for (let k = 0; k < 17; k++) { const g = new THREE.TorusGeometry(0.0080, 0.0021, 5, 12); g.scale(0.72, 1.28, 1); p.add(br, g, { p: [x + 0.118 + 0.004*Math.sin(k*0.6), 1.020 - k*0.0165, 0.016 + 0.002*(k % 2)], r: [0, k % 2 ? 0.35 : 1.75, 0.05*Math.sin(k)], c: 0.8 }); }
    disc(0.034, 0.008, x + 0.052, 0.880, br, 0.6); disc(0.011, 0.040, x + 0.052, 0.880, st, 0.6); p.add(br, lathe([[0.001, 0], [0.018, 0.001], [0.029, 0.010], [0.031, 0.022], [0.024, 0.034], [0.012, 0.040], [0.001, 0.041]], 26).rotateX(Math.PI/2), { p: [x + 0.052, 0.880, 0.034], c: 0.95 });
    disc(0.017, 0.007, width*0.50, 1.385, br, 0.95); disc(0.008, 0.009, width*0.50, 1.385, 'rubber', 0.4);
    p.build(parent); return parent;
  }
  const lock = doorHardware(new THREE.Group()); lock.name = 'frontLocks';
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.840, 2.004), steel(0xa9afaf)); m.position.set(0.422, 1.004, 0.0004); m.receiveShadow = true; lock.add(m); }
  let shellDoor = null; // 골격의 현관문: { pivot, leaf, handle, landing }
  function hookDoor() { // 골격 문짝에 자물쇠를 붙이고 골격 손잡이는 가린다
    if (shellDoor || !group.parent) return shellDoor; const leaf = group.parent.getObjectByName('door_front_leaf'); if (!leaf) return null;
    const pivot = leaf.parent; shellDoor = { pivot, leaf, others: pivot.children.filter((c) => c !== leaf), landing: group.parent.getObjectByName('landing') }; shellDoor.others.forEach((c) => { c.visible = false; });
    leaf.geometry.computeBoundingBox(); const b = leaf.geometry.boundingBox, keep = pivot.rotation.y; pivot.rotation.y = Math.PI; pivot.updateMatrixWorld(true); // 닫힌 자세(경첩이 동쪽)에서 방 쪽 면에 맞춘다
    const box = new THREE.Box3().setFromObject(leaf); lock.position.set(box.min.x, 0.010, box.max.z + 0.0012); lock.updateMatrixWorld(true); pivot.attach(lock); pivot.rotation.y = keep; void b; return shellDoor;
  }

  const trimMat = phys({ color: 0x3f484c, roughness: 0.6, metalness: 0.1 }); trimMat.name = 'frontTrim';
  const plug = kit.ruin(tinted('plaster', 0.62, 0.62, 0.62), { level: { value: 0.3 }, fade: [0.175, 0.155, 0.118, 0.6] }), plugTone = plug.color.clone();
  { // 골격의 넓은 문틀을 덮는다: 안쪽은 얇은 철판 틀, 바깥쪽은 벽과 같은 색
    const p = new Parts(), z = Z[0], top = 2.05, c = (a, q) => 0.72 + 0.5*fbm(a*20, q*4, 3, 4), add = (m, x0, x1, y0, y1, d) => p.add(m, rbox(x1 - x0, y1 - y0, d, 0.003), { p: [(x0 + x1)/2, (y0 + y1)/2, z + d/2], c });
    const [a0, b0] = DOOR; for (const [m, i, o, d] of [[trimMat, -0.006, 0.040, 0.036], [plug, 0.036, 0.100, 0.030]]) { add(m, a0 - o, a0 - i, 0, top + o, d); add(m, b0 + i, b0 + o, 0, top + o, d); add(m, a0 - i, b0 + i, top + i, top + o, d - 0.001); }
    p.build(always);
  }

  /* ---------------------------------------------------------------- 회차에 따라 상하는 벽, 시계 */
  const uRuin = { value: 0 }, ruin = sub('ruin', normal);
  {
    const wm = kit.ruinOverlay(uRuin), fm = kit.ruinOverlay(uRuin, true), add = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 1; ruin.add(o); };
    add(kit.wallQuad('x', X[0], 1, Z[0], Z[1], 0.13, 2.325), wm); add(kit.wallQuad('x', X[1], -1, Z[0], Z[1], 0.13, 2.325), wm); add(kit.wallQuad('z', Z[0], 1, X[0], DOOR[0] - 0.10, 0.13, 2.325), wm); add(kit.wallQuad('z', Z[0], 1, DOOR[1] + 0.10, X[1], 0.13, 2.325), wm); add(kit.wallQuad('z', Z[0], 1, DOOR[0] - 0.10, DOOR[1] + 0.10, 2.15, 2.325), wm);
    const c = new THREE.PlaneGeometry(2, 2); c.rotateX(Math.PI/2); c.translate(3.3, 2.3975, -15.2); add(c, fm);
  }
  { // 바랜 벽지: 무늬가 거의 남지 않게 누런 막을 얹는다
    const m = kit.track(new THREE.MeshStandardMaterial({ color: 0x6f6756, roughness: 0.95, transparent: true, opacity: 0.55, depthWrite: false })); m.name = 'fadedPaper';
    for (const g of [kit.wallQuad('x', X[0], 1, Z[0], Z[1], 0.10, 2.33, 0.0018), kit.wallQuad('x', X[1], -1, Z[0], Z[1], 0.10, 2.33, 0.0018), kit.wallQuad('z', Z[0], 1, X[0], DOOR[0] - 0.09, 0.10, 2.33, 0.0018), kit.wallQuad('z', Z[0], 1, DOOR[1] + 0.09, X[1], 0.10, 2.33, 0.0018), kit.wallQuad('z', Z[0], 1, DOOR[0] - 0.09, DOOR[1] + 0.09, 2.14, 2.33, 0.0018)]) { const o = new THREE.Mesh(g, m); o.receiveShadow = true; normal.add(o); }
    const c = new THREE.PlaneGeometry(2, 2); c.rotateX(Math.PI/2); c.translate(3.3, 2.3982, -15.2); const dim = kit.track(m.clone()); dim.color.setHex(0x2a2519); dim.opacity = 0.66; const o = new THREE.Mesh(c, dim); o.receiveShadow = true; normal.add(o);
  }
  { // 들뜬 벽지
    const m = kit.track(materials.wallpaperHall.clone()); m.side = THREE.DoubleSide; m.color.multiplyScalar(0.8); const p = new Parts();
    for (const [x, y, z, ry, w, h, c] of [[X[1] - 0.004, 2.22, -15.35, -Math.PI/2, 0.12, 0.62, 1.2], [X[1] - 0.004, 1.02, -15.05, -Math.PI/2, 0.09, 0.40, 1.5], [2.70, 1.22, Z[0] + 0.005, 0, 0.13, 0.36, 1.6], [2.72, 0.62, Z[0] + 0.005, 0, 0.12, 0.42, 1.4], [4.02, 0.72, Z[0] + 0.005, 0, 0.10, 0.34, 1.6]]) p.add(m, kit.flap(w, h, { curl: c, seed: y*10 | 0 }), { p: [x, y, z], r: [0, ry, 0], c: 0.9 }); p.build(normal);
  }
  const clockList = [...kit.scatter({ u: [-16.1, -14.3], y: [0.95, 2.25], count: 13, r: [0.10, 0.155], seed: 91 }).map((c) => ({ p: [X[1] - 0.004, c.y, c.u], n: [-1, 0], r: c.r, tilt: c.tilt })), { p: [4.06, 1.72, Z[0] + 0.004], n: [0, 1], r: 0.13 }, { p: [4.10, 0.78, Z[0] + 0.004], n: [0, 1], r: 0.12 }, { p: [4.02, 2.10, Z[0] + 0.004], n: [0, 1], r: 0.11 }];
  const clocks = kit.clocks(clockList, sub('clocks', normal));

  /* ---------------------------------------------------------------- 엔딩: 열린 문, 복도식 아파트의 바깥 복도, 새벽 */
  let built = false, leaf = null; const parts = {};
  const sun = new THREE.PointLight(0xffce8c, 0, 20, 0); sun.position.set(3.32 - SUN.x*7.2, 1.45 - SUN.y*7.2, Z[0] - 7.2); sun.castShadow = true; sun.shadow.radius = 3; sun.name = 'dawnSun'; group.add(sun); lights.push(sun);
  const skyFill = new THREE.PointLight(0xffdcb0, 0, 10, 1.1); skyFill.position.set(3.55, 1.45, -15.9); skyFill.name = 'dawnDoorway'; group.add(skyFill); lights.push(skyFill);
  const roomFill = new THREE.PointLight(0xffe4cc, 0, 9, 0.9); roomFill.position.set(3.45, 1.75, -12.9); roomFill.name = 'dawnRoom'; group.add(roomFill); lights.push(roomFill);
  function buildDawn() {
    if (built) return; built = true;
    /* 새벽빛을 받는 벽: 벽지가 바래 회벽처럼 보인다 */
    const p = new Parts(), wall = kit.ruin(tinted('plaster', 1.35, 1.20, 0.95), { level: { value: 0.52 }, matte: true, fade: [0.50, 0.44, 0.335, 0.58], plaster: [0.34, 0.285, 0.21] }), stain = canvas(1024, 1024, (g, W) => { // 물 자국, 갈라진 금, 일어난 칠
      const r = random(61); g.clearRect(0, 0, W, W);
      for (let k = 0; k < 90; k++) { const x = r()*W, y = r()*W*0.7, l = 80 + r()*420, t = 3 + r()*26, gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(104,74,38,0)'); gr.addColorStop(0.2, `rgba(104,74,38,${0.05 + r()*0.13})`); gr.addColorStop(1, 'rgba(104,74,38,0)'); g.fillStyle = gr; g.fillRect(x, y, t, l); }
      kit.blots(g, W, W, r, 46, 'rgba(96,66,32,.16)', 90); kit.blots(g, W, W, r, 60, 'rgba(70,48,24,.20)', 26);
      const chip = (x, y, s) => { const b = Array.from({ length: 9 }, () => { const q = r()*7, d = s*r()*0.9; return [x + Math.cos(q)*d*0.45, y + Math.sin(q)*d*1.3, s*(0.18 + r()*0.34), s*(0.22 + r()*0.5), r() - 0.5]; }), put = (o, c) => { g.fillStyle = c; g.beginPath(); b.forEach(([u, v, w, h, t]) => { g.moveTo(u + o + w, v + o); g.ellipse(u + o, v + o, w, h, t, 0, 7); }); g.fill('nonzero'); }; put(1.6, 'rgba(58,40,22,.42)'); put(-1, 'rgba(214,192,152,.40)'); put(0, 'rgba(164,138,100,1)'); };
      for (let k = 0; k < 44; k++) chip(r()*W, r()*W, 3 + r()**3*30);
      for (let k = 0; k < 16; k++) { let x = r()*W, y = r()*W; g.strokeStyle = `rgba(62,42,20,${0.25 + r()*0.35})`; g.lineWidth = 0.8 + r()*1.4; g.beginPath(); g.moveTo(x, y); for (let i = 0; i < 9; i++) { x += (r() - 0.5)*26; y += 14 + r()*30; g.lineTo(x, y); } g.stroke(); }
    }), stainMat = kit.track(new THREE.MeshStandardMaterial({ map: stain, transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2 })), wood = tinted('woodDark', 2.1, 1.35, 0.95), wash = (g) => p.add(wall, g, { c: (x, y, z) => (0.86 + 0.30*fbm(x*2 + z*2, y*2, 4, 4))*(0.80 + 0.20*smooth(0.1, 0.6, y)) });
    stain.wrapS = stain.wrapT = THREE.RepeatWrapping; stain.repeat.set(0.46, 0.46); stainMat.name = 'dawnStain'; wall.normalScale?.multiplyScalar(0.45);
    const Q = (axis, at, n, a, b, y0, y1) => { wash(kit.wallQuad(axis, at, n, a, b, y0, y1, 0.004)); p.add(stainMat, kit.wallQuad(axis, at, n, a, b, y0, y1, 0.0055)); };
    Q('x', X[0], 1, Z[0], Z[1], 0.12, 2.33); Q('x', X[1], -1, Z[0], Z[1], 0.12, 2.33); Q('z', Z[0], 1, X[0], DOOR[0] - 0.088, 0.12, 2.33); Q('z', Z[0], 1, DOOR[1] + 0.088, X[1], 0.12, 2.33); Q('z', Z[0], 1, DOOR[0] - 0.088, DOOR[1] + 0.088, 2.137, 2.33);
    Q('x', 2.6, 1, Z[1], -13.145, 0.09, 2.34); Q('x', 4.0, -1, Z[1], -12.145, 0.09, 2.34);
    for (const [x, n, a, b] of [[2.6, 1, -13.145, Z[1]], [4.0, -1, -12.145, Z[1]]]) p.add(wood, rbox(0.024, 0.125, b < a ? a - b : b - a, 0.004), { p: [x + n*0.012, 0.0625, (a + b)/2], c: 0.9 });
    const c = new THREE.PlaneGeometry(2, 2); c.rotateX(Math.PI/2); c.translate(3.3, 2.396, -15.2); p.add(wall, c, { c: 0.62 });
    p.build(dawn, { cast: false });
    /* 열리는 문짝: 경첩이 서쪽 */
    leaf = sub('dawnLeaf', dawn); leaf.position.set(DOOR[0] + 0.028, 0.012, OUT + 0.012);
    const paint = steel(0xa9afaf), d = new Parts(), w = 0.842, h = 1.995; parts.paint = paint; parts.paintTo = new THREE.Color(3.0, 2.42, 1.86); parts.paintFrom = paint.color.clone();
    d.add('metalDark', rbox(w, h, 0.040, 0.003), { p: [w/2, h/2, 0.020], c: 2.0 }); { const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.004, h - 0.004), paint); f.position.set(w/2, h/2, 0.0412); f.receiveShadow = true; leaf.add(f); }
    const closerMat = phys({ color: 0x8f8a80, roughness: 0.4, metalness: 0.3 }); d.add(closerMat, rbox(0.19, 0.058, 0.050, 0.006), { p: [0.27, h - 0.075, 0.067], c: 0.8 }); d.add(closerMat, rbox(0.26, 0.016, 0.007, 0.002), { p: [0.39, h - 0.030, 0.10], r: [0, -0.62, 0.05], c: 0.75 }); d.add(closerMat, rbox(0.24, 0.016, 0.007, 0.002), { p: [0.40, h - 0.018, 0.17], r: [0, 0.75, 0], c: 0.7 });
    d.add(closerMat, rbox(0.030, 0.090, 0.022, 0.003), { p: [w - 0.05, 0.25, 0.052], c: 0.7 }); d.build(leaf);
    const hw = new THREE.Group(); const H = doorHardware(hw, { chain: false, width: w }); H.scale.x = -1; H.position.set(w, 0, 0.0420); H.traverse((o) => { if (o.isMesh) o.material.side = THREE.DoubleSide; }); leaf.add(H);
    { // 문틀 안쪽: 빛을 받은 회색 철판. 골격 문틀의 안쪽 면(x 2.878 ~ 3.722)까지 덮는다
      const j = new Parts(), jm = phys({ color: 0x8c877b, roughness: 0.8, emissive: 0x1c1812 }), z0 = OUT - 0.012, z1 = Z[0] + 0.004, zc = (z0 + z1)/2, D2 = z1 - z0; jm.name = 'jamb';
      for (const x of [DOOR[0] + 0.0135, DOOR[1] - 0.0135]) j.add(jm, rbox(0.030, 2.05, D2, 0.002), { p: [x, 1.025, zc] }); j.add(jm, rbox(DOOR[1] - DOOR[0], 0.044, D2, 0.002), { p: [3.3, 2.032, zc] }); j.build(dawn, { cast: false });
      // 타일: 햇빛에 하얗게 뜨지 않도록 무광 막을 얹는다
      const tm2 = kit.ruin(phys({ color: 0x5a4c38, roughness: 0.95, transparent: true, opacity: 0.74, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { level: { value: 0.2 }, flat: true, matte: true }), g = new THREE.PlaneGeometry(X[1] - X[0] - 0.36, 1.93); g.rotateX(-Math.PI/2); tm2.name = 'tileMatte'; p.add(tm2, g, { p: [3.48, 0.0016, -15.235] }); p.build(dawn, { cast: false });
    }
    /* 바깥 복도 */
    const railMat = phys({ color: 0xcfc6b4, roughness: 0.35, metalness: 0.3 }), o = new Parts(), con = phys({ color: 0xa8a196, roughness: 0.88, emissive: 0x4a4236 }), walk = phys({ color: 0x5f5b54, roughness: 0.92 }), far = -18.75, slab = (w2, h2, d2, at, k = 1) => o.add(con, rbox(w2, h2, d2, 0.004, { seg: 1 }), { p: at, c: (x, y, z) => k*(0.80 + 0.34*fbm(x*1.7, y*3, z*2.3, 4)) });
    o.add(walk, rbox(9, 0.05, 2.5, 0.004, { seg: 1 }), { p: [3.6, -0.030, OUT - 1.25], c: (x, y, z) => 0.80 + 0.45*fbm(x*1.7, 3, z*2.3, 4) }); slab(9, 0.10, 1.9, [3.6, 2.36, OUT - 0.95], 0.85); slab(9, 0.94, 0.12, [3.6, 0.47, far], 1.12); o.add(phys({ color: 0x55524d, roughness: 0.8 }), rbox(9, 0.13, 0.014, 0.002), { p: [3.6, 0.065, far + 0.066], c: 0.8 });
    o.add(railMat, new THREE.CylinderGeometry(0.022, 0.022, 9, 14), { p: [3.6, 1.135, far], r: [0, 0, Math.PI/2], c: 1.1 }); for (let k = 0; k < 9; k++) o.add(railMat, new THREE.CylinderGeometry(0.013, 0.013, 0.20, 10), { p: [0.12 + k*0.98, 1.035, far], c: 1 });
    const out = sub('corridor', dawn); o.build(out, { cast: false });
    const sky = canvas(2048, 1280, (g, W, Hh) => { // 새벽 하늘: 지평선(위에서 0.70)이 가장 밝다
      const r = random(15), gr = g.createLinearGradient(0, 0, 0, Hh); for (const [t, c2] of [[0, '#8f8f98'], [0.30, '#b9aaa4'], [0.50, '#dcbd98'], [0.60, '#f3c687'], [0.67, '#ffcf7e'], [0.73, '#f6b968'], [1, '#b98852']]) gr.addColorStop(t, c2); g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
      for (let k = 0; k < 240; k++) { const y = Hh*(0.10 + r()*0.54), x = r()*W, l = 30 + r()*150, t = 2 + r()*9, warm = y > Hh*0.44, cg = g.createRadialGradient(0, 0, 0, 0, 0, 1), up = r() < 0.4; cg.addColorStop(0, up ? 'rgba(255,226,176,.40)' : warm ? 'rgba(204,122,84,.44)' : 'rgba(134,112,112,.40)'); cg.addColorStop(1, 'rgba(200,140,110,0)'); g.save(); g.translate(x, y); g.scale(l, t); g.fillStyle = cg; g.fillRect(-1, -1, 2, 2); g.restore(); }
      for (const [y0, c2, n, hh] of [[0.700, 'rgba(204,150,112,.75)', 90, 56], [0.712, 'rgba(158,114,92,.90)', 70, 40]]) for (let k = 0; k < n; k++) { const x = r()*W, w2 = 12 + r()*30, t = hh*(0.30 + r()); g.fillStyle = c2; g.fillRect(x, Hh*y0 - t, w2, Hh); g.fillStyle = 'rgba(255,214,150,.20)'; for (let i = 0; i < 12; i++) g.fillRect(x + 2 + (i % 4)*w2/4.4, Hh*y0 - t + 5 + Math.floor(i/4)*7, 2, 2); }
    });
    const sm = kit.track(new THREE.MeshBasicMaterial({ map: sky, fog: false })); sm.name = 'sky'; parts.sky = sm; const s = new THREE.Mesh(new THREE.PlaneGeometry(26, 16.2), sm); s.position.set(4.6, 4.4, -31); out.add(s);
    const tree = canvas(256, 256, (g, W) => { const r = random(3); g.clearRect(0, 0, W, W); g.strokeStyle = '#4a3a26'; g.lineWidth = 4; for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(W/2, W); g.quadraticCurveTo(W/2 + (r() - 0.5)*40, W*0.6, W*(0.2 + r()*0.6), W*(0.15 + r()*0.4)); g.stroke(); } for (let k = 0; k < 2600; k++) { const a = r()*7, d = Math.sqrt(r())*W*0.42*(0.72 + 0.28*Math.sin(a*5)), t = r(); g.fillStyle = `rgba(${96 + t*96},${88 + t*66},${36 + t*34},.9)`; g.beginPath(); g.ellipse(W/2 + Math.cos(a)*d, W*0.46 + Math.sin(a)*d*0.95, 1.5 + r()*3.2, 1 + r()*2, r()*3, 0, 7); g.fill(); } });
    const tm = kit.track(new THREE.MeshBasicMaterial({ map: tree, transparent: true, alphaTest: 0.2, fog: false, color: 0xd8c4a0 })); tm.name = 'tree'; for (const [x, y, z, k] of [[4.25, 1.32, -20.6, 1.25], [3.52, 1.02, -21.0, 0.95], [4.95, 1.25, -20.9, 1.5], [2.3, 1.1, -21.2, 1.4]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(k, k*1.1), tm); m.position.set(x, y, z); out.add(m); }
    /* 빛줄기와 떠다니는 먼지 */
    const shaft = kit.track(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { uK: { value: 0 }, uNoise: { value: materials.noise }, uTime: { value: 0 } },
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vU; uniform float uK, uTime; uniform sampler2D uNoise; void main(){ float n = texture2D(uNoise, vec2(vU.y*0.9 + uTime*0.002, 0.3)).r, m = texture2D(uNoise, vec2(vU.y*3.1, 0.7 - uTime*0.003)).g; float a = smoothstep(0.0, 0.10, vU.x)*pow(1.0 - vU.x, 1.5)*smoothstep(0.0, 0.12, vU.y)*smoothstep(1.0, 0.90, vU.y)*smoothstep(0.30, 0.72, n*0.6 + m*0.4); gl_FragColor = vec4(vec3(1.0, 0.76, 0.42)*a*uK, a); }' })); shaft.name = 'shaft'; parts.shaft = shaft;
    const len = 2.9; for (let k = 0; k < 6; k++) { const x = DOOR[0] + 0.12 + k*0.14, g = new THREE.BufferGeometry(), z = Z[0] + 0.02, y1 = 2.0, y0 = 0.35; g.setAttribute('position', new THREE.Float32BufferAttribute([x, y0, z, x + SUN.x*len, y0 + SUN.y*len, z + len, x, y1, z, x + SUN.x*len, y1 + SUN.y*len, z + len], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 2, 1, 3]); const m = new THREE.Mesh(g, shaft); m.renderOrder = 6; dawn.add(m); }
    const r = random(5), n = kit.low ? 50 : 110, P = new Float32Array(n*3); for (let k = 0; k < n; k++) P.set([r.range(2.65, 3.95), r.range(0.2, 2.2), r.range(-16.1, -12.6)], k*3);
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(P, 3)); const dot = canvas(32, 32, (g) => { const q = g.createRadialGradient(16, 16, 0, 16, 16, 16); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, 32, 32); });
    const dm = kit.track(new THREE.PointsMaterial({ size: 0.008, map: dot, color: 0xffdca0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 })); dm.name = 'motes'; parts.motes = dm; parts.dust = new THREE.Points(dg, dm); parts.dust.frustumCulled = false; dawn.add(parts.dust);
  }

  /* ---------------------------------------------------------------- 회차, 엔딩, 매 프레임 */
  const interactables = [{ id: 'dusty_shoes', label: '먼지 쌓인 신발', object: shoes.shoesC, type: 'clue', radius: 1.7, loops: [3] }];
  const cabinetBox = boxOf(CAB.x, 0, CAB.z1, CAB.x + CAB.w + 0.02, CAB.h, CAB.z0);
  let L = LOOPS[1], current = 1, on = 0, near = 0, hold = 0, time = 0, ending = false, open = 0, relock = false;
  const OPENED = THREE.MathUtils.degToRad(63);
  function applyColliders() {
    colliders.length = 0; colliders.push(cabinetBox);
    if (ending) for (let k = 1; k <= 5; k++) { const t = k*0.15, x = DOOR[0] + 0.03 + Math.cos(OPENED)*t, z = OUT - Math.sin(OPENED)*t; colliders.push(boxOf(x - 0.025, 0, z - 0.06, x + 0.025, 2, z + 0.06)); }
  }
  function setLoop(n) {
    current = clamp(Math.round(n) || 1, 1, 5); L = LOOPS[current]; if (ending) setEnding(false);
    uRuin.value = L.ruin; clocks.forEach((m) => { m.count = Math.min(L.clocks, clockList.length); m.visible = m.count > 0; }); lamp.color.setHex(L.color); halo.material.color.setHex(L.color); lamp.shadow.needsUpdate = true; on = near = hold = 0; hookDoor(); applyColliders();
  }
  // 새벽빛과 열린 현관문. instant 이면 움직임 없이 바로 끝 상태가 된다
  function setEnding(value = true, { instant = false } = {}) {
    value = !!value; if (value === ending) { if (value && instant) open = 1; return; }
    ending = common.ending = value; hookDoor();
    if (value) { buildDawn(); relock = !!state.locks.door_front; state.locks.door_front = false; open = instant ? 1 : 0; } else { state.locks.door_front = relock; open = 0; }
    dawn.visible = value; normal.visible = !value; sun.shadow.needsUpdate = true;
    if (shellDoor) { shellDoor.pivot.visible = !value; shellDoor.landing?.children.forEach((c) => { c.visible = !value; }); }
    group.parent?.getObjectByName('shell_entry')?.children.forEach((c) => { if (c.name.endsWith('|peel')) c.visible = !value; });
    events.emit('door:toggle', { id: 'door_front', open: value }); applyColliders(); drawDawn();
  }
  function drawDawn() {
    if (!ending) { trimMat.color.setHex(0x3f484c); plug.color.copy(plugTone); tile.color.copy(tileTone); sideTone.set(0.075, 0.043, 0.025, 0.55); sun.intensity = skyFill.intensity = roomFill.intensity = 0; return; }
    const e = open*open*(3 - 2*open), k = smooth(0.05, 1, open); leaf.rotation.y = OPENED*e;
    sun.intensity = 10.5*k; skyFill.intensity = 1.7*k; roomFill.intensity = 0.25 + 2.25*k; trimMat.color.setHex(0x3f484c).lerp(new THREE.Color(0x8c877b), k); plug.color.copy(plugTone).multiplyScalar(1 + 0.9*k); tile.color.copy(tileTone).multiplyScalar(1 + 2.2*k); sideTone.set(0.075 + 0.15*k, 0.043 + 0.08*k, 0.025 + 0.035*k, 0.55 + 0.2*k); parts.shaft.uniforms.uK.value = 0.075*k; parts.motes.opacity = 0.8*k; parts.sky.color.setScalar(0.45 + 0.27*k); parts.paint.color.lerpColors(parts.paintFrom, parts.paintTo, k);
  }
  function update(dt) {
    time += dt; hookDoor();
    if (ending) {
      if (open < 1) { open = Math.min(1, open + dt/5.5); drawDawn(); sun.shadow.needsUpdate = true; }
      lamp.intensity = 0; domeMat.emissiveIntensity = 0;
      if (group.visible && parts.dust) { parts.shaft.uniforms.uTime.value = time; const P = parts.dust.geometry.attributes.position; for (let k = 0; k < P.count; k++) { P.setY(k, P.getY(k) - dt*0.010*(1 + (k % 5)*0.3)); P.setX(k, P.getX(k) + dt*0.012*Math.sin(time*0.4 + k)); if (P.getY(k) < 0.05) P.setY(k, 2.2); } P.needsUpdate = true; }
      return;
    }
    // 센서등: 가까이 가면 켜지고, 떠나면 잠시 뒤 꺼진다
    const q = state.player.position, here = q.z < -11.7 && q.z > -17.7 && q.x > 2.2 && q.x < 4.4;
    if (here) { near += dt; hold = 6; } else { near = 0; hold = Math.max(0, hold - dt); }
    let want = (here && near > L.delay) || (hold > 0 && on > 0.3) ? 1 : 0; const calm = state.settings?.reduceFlicker;
    if (want && !calm) { if (near < L.delay + 0.5 && L.delay > 0.2) want = Math.sin(time*70) > 0 ? 1 : 0.15; else if (L.flicker && noise(time*3.1, current) > 1 - 0.9*L.flicker) want = Math.sin(time*58) > -0.2 ? 0.95 : 0.25; }
    on += (want - on)*Math.min(1, dt*(want > on ? 24 : 7)); if (on < 0.002) on = 0;
    const v = on*L.lamp; lamp.intensity = 3.5*v; domeMat.emissiveIntensity = 1.25*v; halo.material.opacity = 0.10*v; halo.visible = v > 0.01;
  }
  setLoop(1);

  return {
    id: 'entry', group, colliders, interactables, lights, hideSpots: [], setLoop, update, setEnding,
    get ending() { return ending; },
    dispose() {
      if (ending) setEnding(false); lock.removeFromParent(); shellDoor?.others.forEach((c) => { c.visible = true; });
      kit.dispose(group); kit.dispose(lock);
    },
  };
}
