// 현관. 평소에는 docs/target/03.png, 엔딩은 12.png.
// setEnding(true) 를 부르면 현관문이 열리고 새벽빛이 들어온다. 신발장은 두 상태 모두 03 의 키 큰 형태다.
import { createKit, random, noise, fbm, smooth, clamp, shared } from './_s2-kit.js';
import { paintDecay } from './_s2-decay.js';

const X = [2.3, 4.3], Z = [-16.2, -14.2], DOOR = [2.85, 3.75], OUT = -16.4;
const CAB = { x: 2.3, z0: -14.31, z1: -16.03, w: 0.36, h: 2.27 };
const SUN = { x: -0.41, y: -0.34, z: 1 }, SUN_AT = [6.3, 4.17, -23.4]; // 햇빛이 나아가는 방향(z 1m 당)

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
  const colliders = [], lights = [], normal = sub('normal'), always = sub('always'), dawn = sub('dawn'); dawn.visible = false; dawn.userData.live = true; dawn.userData.spill = ['hall']; // 문짝이 열리고 빛이 차오른다. 복도 벽의 새벽 벽지도 여기에 있다

  /* ---------------------------------------------------------------- 신발장 */
  const cabinet = sub('shoeCabinet', always), sideTone = new THREE.Vector4(0.075, 0.043, 0.025, 0.55);
  {
    const p = new Parts(), still = { value: 0 }, brown = kit.ruin(tinted('woodLight', 0.92, 1.04, 0.72), { level: still, matte: true, fade: [0.150, 0.088, 0.036, 0.34] }), dark = kit.ruin(tinted('woodDark', 1.6, 1.45, 1.2), { level: still, matte: true, fade: sideTone }), cream = phys({ color: 0xb3a98c, roughness: 0.74 }), L = CAB.z0 - CAB.z1, x1 = CAB.x + CAB.w;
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
    const peel = canvas(256, 512, (g, w, h) => { const q = random(8); g.clearRect(0, 0, w, h); for (let k = 0; k < 260; k++) { const x = q()*w, y = q()*h, l = 20 + q()*150, gr = g.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, 'rgba(92,72,44,0)'); gr.addColorStop(0.4, `rgba(${88 + q()*40},${70 + q()*30},${44 + q()*18},${0.05 + q()*0.16})`); gr.addColorStop(1, 'rgba(92,72,44,0)'); g.fillStyle = gr; g.fillRect(x, y, 0.8 + q()*2.6, l); } for (let k = 0; k < 90; k++) { const ex = q() < 0.93, x = ex ? (q() < 0.5 ? q()**3*0.10 : 1 - q()**3*0.10) : q(), y = q()**0.55, s = 1.2 + q()**4*(y > 0.8 ? 26 : 12); g.fillStyle = `rgba(${96 + q()*40},${70 + q()*28},${42 + q()*18},${0.45 + q()*0.45})`; g.beginPath(); for (let i = 0; i < 9; i++) { const a = i/9*Math.PI*2, d = s*(0.35 + q()*0.8); g.lineTo(x*w + Math.cos(a)*d*0.6, y*h + Math.sin(a)*d*1.5); } g.fill(); } });
    const pm = kit.track(new THREE.MeshStandardMaterial({ map: peel, transparent: true, depthWrite: false, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -2 }));
    for (const [y0, y1] of [[1.315, 2.243], [0.105, 0.883]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(cut[1] - cut[2] - 0.01, y1 - y0).rotateY(Math.PI/2), pm); m.position.set(x1 + 0.0008, (y0 + y1)/2, (cut[1] + cut[2])/2); m.receiveShadow = true; cabinet.add(m); }
  }

  /* ---------------------------------------------------------------- 문턱, 타일 걸레받이, 스위치 */
  const tile = tinted('tileEntry', 0.46, 0.50, 0.40), tileTone = tile.color.clone(); tile.userData.live = true;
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
  const domeMat = phys({ color: 0x8d8674, roughness: 0.35, emissive: 0xffffff, emissiveMap: domeTex, emissiveIntensity: 0 }); domeMat.name = 'dome'; domeMat.userData.live = true;
  const lampAt = V(3.36, 2.27, -15.02);
  {
    const p = new Parts(); p.add('metal#c8c0b0', new THREE.LatheGeometry([[0.138, 0.088], [0.150, 0.090], [0.162, 0.100], [0.162, 0.130]].map((q) => new THREE.Vector2(...q)), 44), { c: 0.85 });
    p.add(domeMat, new THREE.LatheGeometry([[0.001, 0.008], [0.030, 0.009], [0.060, 0.016], [0.092, 0.031], [0.118, 0.054], [0.134, 0.078], [0.140, 0.096]].map((q) => new THREE.Vector2(...q)), 44), { c: 1 }); p.add('brass', lathe([[0.001, -0.004], [0.007, -0.001], [0.009, 0.006], [0.006, 0.012]], 14), { c: 0.6 });
    const g = sub('domeLamp', always); p.build(g, { cast: false }); g.position.copy(lampAt);
  }
  const lamp = new THREE.PointLight(0xffe8c8, 0, 2.28, 1.1); lamp.castShadow = true; lamp.shadow.radius = 5; lamp.position.set(lampAt.x, 1.58, lampAt.z); lamp.name = 'entryLamp'; group.add(lamp); lights.push(lamp);
  const halo = kit.glow(0xffc878, 0.9, 0.16); halo.position.set(lampAt.x, 2.28, lampAt.z); normal.add(halo);

  /* ---------------------------------------------------------------- 신발 세 켤레 */
  const shoeMat = phys({ color: 0xb3a990, roughness: 0.88, side: THREE.DoubleSide }), soleMat = phys({ color: 0xa79e8b, roughness: 0.8, side: THREE.DoubleSide }), laceMat = phys({ color: 0xb9b09a, roughness: 0.9 }); shoeMat.name = 'sneaker'; soleMat.name = 'sole'; laceMat.name = 'lace';
  // 밑창 둘레 고리에서 발목 구멍 고리까지 이어 붙인 낮은 운동화. 구멍 테두리를 안쪽으로 말아 신발 속까지 내려간다
  function sneaker(p, M, side, { dust = 0, tone = 1, warm = [1, 1, 1] } = {}) { // 앞코가 +z, 길이 28cm
    const L = 0.285, N = 44, up = 0.022, tau = Math.PI*2, tint = (v) => warm.map((w) => w*v), lerp = (T, t) => { let k = 1; while (k < T.length - 1 && T[k][0] < t) k++; const [a, u] = T[k - 1], [b, v] = T[k], q = clamp((t - a)/(b - a), 0, 1), e = q*q*(3 - 2*q); return u + (v - u)*e; };
    const wide = [[0, 0.034], [0.18, 0.034], [0.42, 0.034], [0.68, 0.047], [0.86, 0.044], [1, 0.036]], rim = [[0, 0.079], [0.10, 0.076], [0.42, 0.058], [0.66, 0.062], [0.90, 0.082], [1, 0.087]];
    const cx = (t) => side*(0.010*Math.sin(t*Math.PI*0.9) - 0.006*t), rise = (t) => 0.010*smooth(0.78, 1, t), sg = (a, e) => Math.sign(Math.sin(a))*Math.abs(Math.sin(a))**e;
    const foot = (a, k = 0) => { const t = (1 - Math.cos(a))/2, w = lerp(wide, t) + k; return [cx(t) + w*sg(a, 0.62), up + rise(t), (t - 0.5)*(L + 2*k)]; }; // 밑창 위 둘레
    const hole = (a, k = 0) => { const u = (1 - Math.cos(a))/2, t = 0.045 + u*0.435; return [cx(t) + (0.0265 - 0.007*u*u - k)*sg(a, 0.85), lerp(rim, u), (t - 0.5)*L + k*Math.cos(a)]; }; // 발목 구멍 둘레
    const upper = (a, v) => { const f = foot(a), h = hole(a), u = (1 - Math.cos(a))/2, toe = smooth(0.50, 1, u), out = 0.004*(1 - toe) + 0.002*toe, y1 = f[1] + (0.022 + 0.012*toe), n = [Math.sin(a), -Math.cos(a)]; // 앞코는 불룩 솟았다가 발등을 타고 오른다
      const A = [f[0] + n[0]*out, y1, f[2] + n[1]*out], B = [h[0] + (f[0] - h[0])*(0.25 + 0.30*toe), h[1] - 0.020 - 0.010*toe, h[2] + (f[2] - h[2])*(0.10 + 0.52*toe)], q = 1 - v, b = [q*q*q, 3*q*q*v, 3*q*v*v, v*v*v]; return [0, 1, 2].map((i) => f[i]*b[0] + A[i]*b[1] + B[i]*b[2] + h[i]*b[3]); };
    const rows = [0, 0.08, 0.2, 0.34, 0.48, 0.62, 0.75, 0.86, 0.94, 1], P = [], C = [], I = [];
    const seam = (d, w) => 1 - 0.34*Math.exp(-((d/w)**2)); // 박음질 선
    for (const v of rows) for (let i = 0; i < N; i++) { const a = i/N*tau, u = (1 - Math.cos(a))/2, q = upper(a, v), t = q[2]/L + 0.5; P.push(...q);
      const tab = u < 0.06 ? 0.86 : 1, cap = t > 0.80 ? 0.90 : 1, tongue = smooth(0.93, 0.97, u)*smooth(0.45, 0.7, v)*0.22; C.push(tint(tone*tab*cap*(1 - tongue)*seam(t - 0.80, 0.012)*seam(u - 0.07, 0.02)*seam(v - 0.88, 0.05)*(u < 0.9 ? seam(t - 0.40 - 0.18*v, 0.012) : 1)*(0.80 + 0.12*v + 0.30*fbm(t*9 + side*3, v*4 + u*2, 5, 3) - 0.14*smooth(0.16, 0, v)) + dust*0.22*smooth(0.35, 0.9, v))); }
    for (const [k, y, c] of [[0.0022, 0.0032, 1.02], [0.0058, 0.0030, 0.62], [0.0085, -0.004, 0.24], [0.0085, -0.018, 0.10], [0.0060, -0.034, 0.06]]) for (let i = 0; i < N; i++) { const a = i/N*tau, h = hole(a, k); P.push(h[0], Math.max(0.030, h[1] + y), h[2]); C.push(tint(tone*c)); }
    const R = rows.length + 5; for (let j = 0; j < R - 1; j++) for (let i = 0; i < N; i++) { const a = j*N + i, b = j*N + (i + 1)%N; I.push(a, b, a + N, b, b + N, a + N); }
    { const o = P.length/3; P.push(cx(0.25), 0.029, (0.25 - 0.5)*L); C.push(tint(tone*0.05)); for (let i = 0; i < N; i++) I.push((R - 1)*N + i, (R - 1)*N + (i + 1)%N, o); }
    const skin = (mat, P, C, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); let q = 0; p.add(mat, g, { m: M, c: () => C[q++] }); };
    skin(shoeMat, P, C, I);
    { const S = [], D = [], T = [], sole = [[-0.002, 0], [0.0030, 0.004], [0.0042, 0.012], [0.0040, 0.019], [0.0022, 0.0245], [-0.0030, 0.0250]]; for (const [k, y] of sole) for (let i = 0; i < N; i++) { const a = i/N*tau, f = foot(a, k); S.push(f[0], y + (f[1] - up), f[2]); D.push(tint(tone*(y < 0.004 ? 0.45 : y > 0.022 ? 0.70 : 0.92)*(0.74 + 0.36*fbm(f[0]*50, y*70, f[2]*30, 3)))); }
      for (let j = 0; j < sole.length - 1; j++) for (let i = 0; i < N; i++) { const a = j*N + i, b = j*N + (i + 1)%N; T.push(a, b, a + N, b, b + N, a + N); } skin(soleMat, S, D, T); }
    for (let k = 0; k < 5; k++) { const v = 0.90 - k*0.085, d = 0.50 + k*0.03, at = (a, y) => { const q = upper(a, v); return [q[0], q[1] + y, q[2] + (k % 2 ? 1 : -1)*Math.sin((a - Math.PI)/d)*0.003]; }; p.add(laceMat, tube([at(Math.PI - d, -0.0015), at(Math.PI - d*0.5, 0.0022), at(Math.PI, 0.0030), at(Math.PI + d*0.5, 0.0022), at(Math.PI + d, -0.0015)], 0.0021, { seg: 12, radial: 5 }), { m: M, c: tint(tone*0.95) }); }
    { const [x, y, z] = upper(Math.PI, 0.90), b = (dx, dy, dz) => [x + dx, y + dy, z + dz]; p.add(laceMat, tube([b(0, 0.004, 0), b(0.016, 0.005, 0.009), b(0.023, -0.002, -0.002), b(0, 0.005, 0), b(-0.018, 0.005, 0.010), b(-0.024, -0.003, 0)], 0.0019, { seg: 26, radial: 5 }), { m: M, c: tint(tone*0.92) }); }
  }
  const pose = (x, z, a, s = [1, 1, 1]) => new THREE.Matrix4().compose(V(x, 0.002, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), V(...s));
  // [x, z, 방향(0 = 앞코가 남쪽)] 평소 자리와 엔딩에서 가지런히 놓인 자리
  const pairs = [
    { name: 'shoesA', at: [[2.80, -14.93, 1.95], [2.83, -14.76, 1.80]], row: [[2.98, -14.82, Math.PI + 0.10], [3.095, -14.82, Math.PI - 0.16]], tone: 0.92 },
    { name: 'shoesB', at: [[2.93, -14.52, 2.75], [3.12, -14.53, 3.02]], row: [[3.27, -14.82, Math.PI + 0.12], [3.378, -14.82, Math.PI - 0.05]], tone: 0.86 },
    { name: 'shoesC', at: [[3.70, -14.50, 0.62], [3.80, -14.66, 0.72]], row: [[3.55, -14.82, Math.PI + 0.10], [3.68, -14.82, Math.PI - 0.14]], tone: 0.98, dust: 1 },
  ];
  const shoes = {};
  for (const s of pairs) for (const [mode, parent] of [['at', normal], ['row', dawn]]) { const g = sub(s.name, parent), p = new Parts(); s[mode].forEach(([x, z, a], k) => sneaker(p, pose(x, z, a, mode === 'row' ? [1.24, 1.18, 0.98] : [1.24, 1.26, 1.06]), k ? -1 : 1, { tone: s.tone*(mode === 'row' ? 0.90 : 1), warm: mode === 'row' ? [1.08, 0.96, 0.80] : [1, 1, 1], dust: mode === 'at' ? s.dust : 0 })); p.build(g); if (mode === 'at') shoes[s.name] = g; }
  { // 거미줄
    const web = canvas(256, 256, (g, w) => { const r = random(12); g.clearRect(0, 0, w, w); g.strokeStyle = 'rgba(214,208,192,.75)'; g.lineWidth = 1; const c = [w*0.42, w*0.46], arms = []; for (let k = 0; k < 13; k++) { const a = k/13*Math.PI*2 + r()*0.3, l = w*(0.34 + r()*0.2); arms.push([a, l]); g.beginPath(); g.moveTo(...c); g.lineTo(c[0] + Math.cos(a)*l, c[1] + Math.sin(a)*l); g.stroke(); } g.lineWidth = 0.7; for (let q = 1; q < 11; q++) { g.beginPath(); arms.concat([arms[0]]).forEach(([a, l], k) => { const d = l*q/11*(0.92 + r()*0.12), x = c[0] + Math.cos(a)*d, y = c[1] + Math.sin(a)*d; if (!k) g.moveTo(x, y); else g.lineTo(x, y); }); g.stroke(); } });
    const m = kit.track(new THREE.MeshStandardMaterial({ map: web, transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 1, opacity: 0.62, forceSinglePass: true })); m.name = 'web';
    for (const [x, y, z, rx, ry, s] of [[3.66, 0.085, -14.48, -1.15, 0.5, 0.26], [3.79, 0.095, -14.60, -1.35, -0.4, 0.27], [3.60, 0.05, -14.42, -0.7, 0.3, 0.19], [3.90, 0.07, -14.70, -0.9, 1.1, 0.24]]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(s, s), m); o.position.set(x, y, z); o.rotation.set(rx, ry, 0, 'YXZ'); o.renderOrder = 3; shoes.shoesC.add(o); }
  }
  { // 타일에 앉은 때
    const g = new THREE.PlaneGeometry(X[1] - X[0], Z[1] - Z[0]); g.rotateX(-Math.PI/2); const m = new THREE.Mesh(g, kit.grime({ color: 0x1c140b, opacity: 0.34 })); m.position.set((X[0] + X[1])/2, 0.0016, (Z[0] + Z[1])/2); m.receiveShadow = true; m.renderOrder = -1; normal.add(m);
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
  const steel = (color) => { const m = kit.track(new THREE.MeshStandardMaterial({ map: doorTex, color, roughness: 0.62, metalness: 0.10 })); m.name = 'doorSteel'; return m; };

  /* ---------------------------------------------------------------- 문에 다는 자물쇠, 사슬, 손잡이 (문짝의 왼쪽 아래가 원점, 방 쪽이 +z) */
  function doorHardware(parent, { chain = true, width = 0.844 } = {}) {
    const p = new Parts(), br = phys({ color: 0xa08a58, roughness: 0.40, metalness: 0.25 }), st = phys({ color: 0xa8a294, roughness: 0.38, metalness: 0.25 }), x = 0.02;
    const disc = (r, d, px, py, key = br, c = 0.9) => q.add(key, new THREE.CylinderGeometry(r, r*1.04, d, 24), { p: [px, py, d/2], r: [Math.PI/2, 0, 0], c }); let grow = null; const q = { add(key, g, o) { return p.add(key, g, { ...o, m: grow }); } }, swell = (y, s) => { grow = new THREE.Matrix4().makeTranslation(x + 0.012, y, 0).multiply(new THREE.Matrix4().makeScale(s, s, 1.5)).multiply(new THREE.Matrix4().makeTranslation(-x - 0.012, -y, 0)); };
    swell(1.375, 1.22); q.add(br, rbox(0.135, 0.028, 0.006, 0.002), { p: [x + 0.075, 1.375, 0.003], c: 0.7 }); q.add('rubber', rbox(0.095, 0.007, 0.002, 0.0008), { p: [x + 0.080, 1.376, 0.0065] }); for (const k of [0.018, 0.134]) disc(0.004, 0.008, x + k, 1.375, st, 0.7); // 우편 투입구 모양 판
    swell(1.205, 1.34); q.add(br, rbox(0.130, 0.088, 0.030, 0.005), { p: [x + 0.058, 1.205, 0.015], c: 0.62 }); disc(0.024, 0.044, x + 0.090, 1.205); disc(0.013, 0.052, x + 0.090, 1.205, st, 0.6); q.add(br, rbox(0.030, 0.070, 0.024, 0.003), { p: [x - 0.026, 1.205, 0.012], c: 0.5 }); // 보조 자물쇠
    swell(1.035, 1.26); q.add(st, rbox(0.155, 0.058, 0.006, 0.002), { p: [x + 0.085, 1.035, 0.003], c: 0.62 }); q.add(br, rbox(0.110, 0.012, 0.010, 0.002), { p: [x + 0.085, 1.035, 0.009], c: 0.8 }); disc(0.007, 0.018, x + 0.118, 1.035, br, 0.9);
    if (chain) for (let k = 0; k < 17; k++) { const g = new THREE.TorusGeometry(0.0080, 0.0021, 5, 12); g.scale(0.72, 1.28, 1); q.add(br, g, { p: [x + 0.118 + 0.004*Math.sin(k*0.6), 1.020 - k*0.0165, 0.016 + 0.002*(k % 2)], r: [0, k % 2 ? 0.35 : 1.75, 0.05*Math.sin(k)], c: 0.8 }); }
    swell(0.880, 1.38); disc(0.034, 0.008, x + 0.052, 0.880, br, 0.6); disc(0.011, 0.040, x + 0.052, 0.880, st, 0.6); q.add(br, lathe([[0.001, 0], [0.018, 0.001], [0.029, 0.010], [0.031, 0.022], [0.024, 0.034], [0.012, 0.040], [0.001, 0.041]], 26).rotateX(Math.PI/2), { p: [x + 0.052, 0.880, 0.034], c: 0.95 });
    grow = null; disc(0.017, 0.007, width*0.50, 1.385, br, 0.95); disc(0.008, 0.009, width*0.50, 1.385, 'rubber', 0.4);
    p.build(parent); return parent;
  }
  const lock = doorHardware(new THREE.Group()); lock.name = 'frontLocks';
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.840, 2.004), steel(0x8f9a9f)); m.position.set(0.422, 1.004, 0.0004); m.receiveShadow = true; lock.add(m); }
  let shellDoor = null; // 골격의 현관문: { pivot, leaf, handle, landing }
  function hookDoor() { // 골격 문짝에 자물쇠를 붙이고 골격 손잡이는 가린다
    if (shellDoor || !group.parent) return shellDoor; const leaf = group.parent.getObjectByName('door_front_leaf'); if (!leaf) return null;
    const pivot = leaf.parent; shellDoor = { pivot, leaf, others: pivot.children.filter((c) => c !== leaf), landing: group.parent.getObjectByName('landing') }; shellDoor.others.forEach((c) => { c.visible = false; });
    leaf.geometry.computeBoundingBox(); const b = leaf.geometry.boundingBox, keep = pivot.rotation.y; pivot.rotation.y = Math.PI; pivot.updateMatrixWorld(true); // 닫힌 자세(경첩이 동쪽)에서 방 쪽 면에 맞춘다
    const box = new THREE.Box3().setFromObject(leaf); lock.position.set(box.min.x, 0.010, box.max.z + 0.0012); lock.updateMatrixWorld(true); pivot.attach(lock); pivot.rotation.y = keep; void b; return shellDoor;
  }

  const trimMat = phys({ color: 0x3f484c, roughness: 0.6, metalness: 0.1 }); trimMat.name = 'frontTrim'; trimMat.userData.live = true;
  const plug = kit.ruin(tinted('plaster', 0.62, 0.62, 0.62), { level: { value: 0.3 }, fade: [0.175, 0.155, 0.118, 0.6] });
  { // 골격의 넓은 문틀을 덮는다: 안쪽은 얇은 철판 틀, 바깥쪽은 벽과 같은 색
    const p = new Parts(), z = Z[0], top = 2.05, c = (a, q) => 0.72 + 0.5*fbm(a*20, q*4, 3, 4), add = (m, x0, x1, y0, y1, d) => p.add(m, rbox(x1 - x0, y1 - y0, d, 0.003), { p: [(x0 + x1)/2, (y0 + y1)/2, z + d/2], c });
    const [a0, b0] = DOOR; for (const [m, i, o, d] of [[trimMat, -0.006, 0.040, 0.036], [plug, 0.036, 0.100, 0.030]]) { add(m, a0 - o, a0 - i, 0, top + o, d); add(m, b0 + i, b0 + o, 0, top + o, d); add(m, a0 - i, b0 + i, top + i, top + o, d - 0.001); }
    p.build(normal);
  }

  /* ---------------------------------------------------------------- 회차에 따라 상하는 벽, 시계 */
  const uRuin = { value: 0 }, ruin = sub('ruin', normal);
  {
    const wm = kit.ruinOverlay(uRuin), fm = kit.ruinOverlay(uRuin, true), add = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 1; ruin.add(o); };
    add(kit.wallQuad('x', X[0], 1, Z[0], Z[1], 0.13, 2.325), wm); add(kit.wallQuad('x', X[1], -1, Z[0], Z[1], 0.13, 2.325), wm); add(kit.wallQuad('z', Z[0], 1, X[0], DOOR[0] - 0.10, 0.13, 2.325), wm); add(kit.wallQuad('z', Z[0], 1, DOOR[1] + 0.10, X[1], 0.13, 2.325), wm); add(kit.wallQuad('z', Z[0], 1, DOOR[0] - 0.10, DOOR[1] + 0.10, 2.15, 2.325), wm);
    const c = new THREE.PlaneGeometry(2, 2); c.rotateX(Math.PI/2); c.translate(3.3, 2.3975, -15.2); add(c, fm);
  }
  { // 바랜 벽지: 무늬가 거의 남지 않게 누런 막을 얹는다
    const m = kit.track(new THREE.MeshStandardMaterial({ color: 0x6f6756, roughness: 0.95, transparent: true, opacity: 0.55, depthWrite: false })); m.name = 'fadedPaper'; m.userData.decal = true;
    for (const g of [kit.wallQuad('x', X[0], 1, Z[0], Z[1], 0.10, 2.33, 0.0018), kit.wallQuad('x', X[1], -1, Z[0], Z[1], 0.10, 2.33, 0.0018), kit.wallQuad('z', Z[0], 1, X[0], DOOR[0] - 0.09, 0.10, 2.33, 0.0018), kit.wallQuad('z', Z[0], 1, DOOR[1] + 0.09, X[1], 0.10, 2.33, 0.0018), kit.wallQuad('z', Z[0], 1, DOOR[0] - 0.09, DOOR[1] + 0.09, 2.14, 2.33, 0.0018)]) { const o = new THREE.Mesh(g, m); o.receiveShadow = true; normal.add(o); }
    const c = new THREE.PlaneGeometry(2, 2); c.rotateX(Math.PI/2); c.translate(3.3, 2.3982, -15.2); const dim = kit.track(m.clone()); dim.color.setHex(0x2a2519); dim.opacity = 0.66; const o = new THREE.Mesh(c, dim); o.receiveShadow = true; normal.add(o);
  }
  { // 벽지가 뜯겨 회벽이 드러난 자리. 가장자리의 흰 종이와 그늘까지 한 장에 그린다
    const torn = (seed) => canvas(256, 512, (g, w, h) => {
      const r = random(seed), N = 90, out = []; g.clearRect(0, 0, w, h);
      for (let i = 0; i < N; i++) { const a = i/N*Math.PI*2, u = Math.cos(a), v = Math.sin(a), k = 0.60 + 0.34*noise(u*1.6 + seed, v*1.6, 1) + 0.16*noise(u*5 + seed, v*5, 2) + 0.07*noise(u*17, v*17 + seed, 3); out.push([w/2 + u*w*0.44*k*1.15, h/2 + v*h*0.44*k*1.15]); }
      const path = (dx, dy, m = 1) => { g.beginPath(); out.forEach(([x, y]) => g.lineTo(w/2 + (x - w/2)*m + dx, h/2 + (y - h/2)*m + dy)); g.closePath(); };
      g.filter = 'blur(5px)'; g.fillStyle = 'rgba(24,18,10,.55)'; path(3, 7, 1.03); g.fill(); g.filter = 'none'; g.fillStyle = '#b9ae92'; path(1, 5, 1.03); g.fill(); g.fillStyle = '#8b7f69'; path(0, 0); g.fill(); g.save(); path(0, 0); g.clip();
      kit.blots(g, w, h, r, 34, 'rgba(58,46,32,.34)', 46); kit.blots(g, w, h, r, 26, 'rgba(176,164,138,.30)', 34); g.strokeStyle = 'rgba(28,20,12,.62)'; g.lineWidth = 7; path(-1, -1); g.filter = 'blur(3px)'; g.stroke(); g.restore();
    });
    for (const [x, y, z, ry, w, h, seed, roll] of [[2.755, 1.12, Z[0] + 0.0052, 0, 0.17, 0.66, 3, 0.1], [2.745, 0.50, Z[0] + 0.0052, 0, 0.19, 0.60, 11, -0.1], [3.97, 0.60, Z[0] + 0.0052, 0, 0.20, 0.50, 19, 0.2], [X[1] - 0.0052, 1.86, -15.38, -Math.PI/2, 0.10, 0.92, 27, 0.05], [X[1] - 0.0052, 0.52, -15.18, -Math.PI/2, 0.13, 0.60, 35, -0.16], [X[1] - 0.0052, 1.10, -15.72, -Math.PI/2, 0.22, 0.62, 41, 0.1]]) {
      const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), kit.track(new THREE.MeshStandardMaterial({ map: torn(seed), transparent: true, depthWrite: false, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }))); o.material.name = 'torn'; o.position.set(x, y, z); o.rotation.set(0, ry, roll, 'YXZ'); o.receiveShadow = true; o.renderOrder = 2; normal.add(o);
    }
  }
  const clockList = [...kit.scatter({ u: [-16.1, -14.3], y: [0.95, 2.25], count: 13, r: [0.10, 0.155], seed: 91 }).map((c) => ({ p: [X[1] - 0.004, c.y, c.u], n: [-1, 0], r: c.r, tilt: c.tilt })), { p: [4.06, 1.72, Z[0] + 0.004], n: [0, 1], r: 0.13 }, { p: [4.10, 0.78, Z[0] + 0.004], n: [0, 1], r: 0.12 }, { p: [4.02, 2.10, Z[0] + 0.004], n: [0, 1], r: 0.11 }];
  const clocks = kit.clocks(clockList, sub('clocks', normal));

  /* ---------------------------------------------------------------- 엔딩: 열린 문, 복도식 아파트의 바깥 복도, 새벽 */
  let built = false, leaf = null; const parts = {};
  const sun = new THREE.PointLight(0xffd6a0, 0, 20, 0); sun.position.set(...SUN_AT); sun.castShadow = true; sun.shadow.radius = 3; sun.name = 'dawnSun'; group.add(sun); lights.push(sun);
  const skyFill = new THREE.PointLight(0xffdcb0, 0, 10, 1.1); skyFill.position.set(3.55, 1.45, -15.9); skyFill.name = 'dawnDoorway'; skyFill.userData.sheen = 10; // 문 쪽에서 비스듬히 들어와 벽에 번들거린다
  group.add(skyFill); lights.push(skyFill);
  const roomFill = new THREE.PointLight(0xffe4cc, 0, 9, 0.9); roomFill.position.set(3.45, 1.75, -12.9); roomFill.name = 'dawnRoom'; group.add(roomFill); lights.push(roomFill);
  function buildDawn() {
    if (built) return; built = true;
    /* 새벽빛을 받는 벽: 벽지가 바래 회벽처럼 보인다 */
    const p = new Parts(), paper = paintDecay(kit, { size: [2048, 1024], span: [4.8, 2.4], seed: 1201, grain: 0.8, mottle: 0.12, depth: 0.40, curl: 0.55, rough: 1.7, crease: 0.42, stains: 110, layers: 130, slit: 0.85, drips: 22, seams: 0.93, wrinkles: 1300, chips: 60, moldLow: 9,
      tone: { base: [178, 162, 138], light: [198, 183, 158], dark: [136, 111, 80], plaster: [178, 161, 135], mold: [66, 48, 30], drip: [118, 92, 60] },
      // 이음매(0.29, 1.22, 2.15, 3.08, 4.01m)를 따라 길게 일어난 벽지와, 그 사이의 넓게 벗겨진 자리
      tears: [[0.31, 0.62, 0.05, 0.30], [0.28, 1.62, 0.03, 0.26], [1.25, 0.86, 0.05, 0.26], [1.20, 1.95, 0.03, 0.34], [2.18, 0.50, 0.07, 0.30], [2.13, 1.48, 0.03, 0.30], [3.11, 1.86, 0.05, 0.26], [3.06, 0.92, 0.03, 0.30], [4.04, 0.66, 0.06, 0.32], [3.99, 1.72, 0.03, 0.24],
        [0.78, 1.78, 0.18, 0.16], [1.72, 0.40, 0.12, 0.14], [2.62, 1.95, 0.20, 0.13], [3.52, 1.22, 0.11, 0.15], [4.46, 1.16, 0.10, 0.14], [1.66, 1.42, 0.09, 0.11]] });
    for (const t of [paper.map, paper.bump]) t.repeat.set(1/4.8, 1/2.4);
    const old = (name, o = {}) => { const m = kit.track(new THREE.MeshStandardMaterial({ map: paper.map, bumpMap: paper.bump, bumpScale: 0.55, vertexColors: true, roughness: 0.66, ...o })); m.name = name; return kit.ruin(m, { level: { value: -1 } }); };
    const wall = old('dawnWall'), wood = kit.ruin(tinted('woodDark', 1.38, 1.46, 1.16), { level: { value: -1 }, matte: true }), Q = (axis, at, n, a, b, y0, y1, lift = 0.004) => { // 양쪽 벽의 얼룩이 거울처럼 같아지지 않게 한쪽은 그림을 밀어 쓴다
       const g = kit.wallQuad(axis, at, n, a, b, y0, y1, lift); if (n < 0) { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setX(i, U.getX(i) + 1.87); } return p.add(wall, g, { c: (x, y, z) => (0.90 + 0.20*fbm(x*2 + z*2, y*2, 4, 4))*(0.80 + 0.20*smooth(0.1, 0.6, y)) }); };
    const FZ = Z[0] + 0.050, HEAD = 2.050; // 문 둘레의 벽을 5cm 앞으로 내어 얇은 문틀만 남긴다
    Q('x', X[0], 1, Z[0], Z[1], 0.12, 2.33); Q('x', X[1], -1, Z[0], Z[1], 0.12, 2.33); Q('z', FZ, 1, X[0], DOOR[0], 0.10, 2.33); Q('z', FZ, 1, DOOR[1], X[1], 0.10, 2.33); Q('z', FZ, 1, DOOR[0], DOOR[1], HEAD, 2.33);
    Q('x', DOOR[0], 1, Z[0] - 0.01, FZ + 0.004, 0.10, HEAD, 0); Q('x', DOOR[1], -1, Z[0] - 0.01, FZ + 0.004, 0.10, HEAD, 0); { const g = new THREE.PlaneGeometry(DOOR[1] - DOOR[0], 0.064); g.rotateX(Math.PI/2); g.translate(3.3, HEAD, Z[0] + 0.022); p.add(wall, g, { c: 0.7 }); }
    p.add(wall, rbox(0.070, 0.115, 0.010, 0.003), { p: [4.02, 1.10, FZ + 0.006], c: 0.86 }); // 벽과 같은 색으로 칠해진 스위치
    Q('x', 2.6, 1, Z[1], -13.145, 0.09, 2.34); Q('x', 4.0, -1, Z[1], -12.145, 0.09, 2.34);
    for (const [x, n, a, b] of [[2.6, 1, Z[1], -13.145], [4.0, -1, Z[1], -12.145]]) p.add(wood, rbox(0.044, 0.152, b - a, 0.005), { p: [x + n*0.022, 0.076, (a + b)/2], c: (q, y) => 0.62 + 0.35*smooth(-0.06, 0.06, y) });
    p.add(wood, rbox(1.40, 0.020, 0.135, 0.006), { p: [3.3, 0.031, -14.215], c: (x, y, z) => 0.70 + 0.30*fbm(x*6, y*9, z*22, 3) }); // 문턱
    { // 타일 걸레받이: 잿빛 타일을 한 줄로 두른다
      const t = kit.ruin(phys({ color: 0x8a7c68, roughness: 0.8 }), { level: { value: 0.25 }, matte: true }), H2 = 0.132, W2 = 0.196; t.name = 'dawnTile';
      const cap = (w, d, x, z) => p.add(t, new THREE.PlaneGeometry(w, d).rotateX(-Math.PI/2), { p: [x, H2, z], c: 0.72 }); cap(DOOR[0] - X[0], 0.02, (X[0] + DOOR[0])/2, FZ); cap(X[1] - DOOR[1], 0.02, (X[1] + DOOR[1])/2, FZ); cap(0.03, Z[1] - Z[0], X[1] - 0.013, (Z[0] + Z[1])/2);
      const row = (a, b, put) => { for (let u = a; u < b - 0.01; u += W2 + 0.004) { const w = Math.min(W2, b - u), k = 0.80 + 0.35*Math.abs(noise(u*7, a)); put(u + w/2, w, k); } };
      row(X[0] + CAB.w, DOOR[0], (u, w, k) => p.add(t, kit.wallQuad('z', FZ, 1, u - w/2, u + w/2, 0, H2, 0.010), { c: k })); row(DOOR[1], X[1], (u, w, k) => p.add(t, kit.wallQuad('z', FZ, 1, u - w/2, u + w/2, 0, H2, 0.010), { c: k })); row(Z[0] + 0.05, Z[1], (u, w, k) => p.add(t, kit.wallQuad('x', X[1], -1, u - w/2, u + w/2, 0, H2, 0.026), { c: k }));
      p.add(t, rbox(0.052, 0.034, CAB.z0 - CAB.z1 + 0.10, 0.004), { p: [CAB.x + CAB.w + 0.011, 0.017, (CAB.z0 + CAB.z1)/2], c: 0.7 });
    }
    const c = new THREE.PlaneGeometry(2, 2); c.rotateX(Math.PI/2); c.translate(3.3, 2.396, -15.2); p.add(wall, c, { c: 0.40 });
    p.build(dawn, { cast: false });
    { // 햇빛의 윤곽을 만드는, 보이지 않는 가림판. 엔진의 점광원 그림자는 멀수록 오차가 커서(8m 에서 2m) 벽이 바로 뒤 바닥을 가리지 못한다.
      // 문 구멍을 해 쪽으로 1.4m 당겨 투영한 자리에 둔다
      const z = -17.6, t = (z - SUN_AT[2])/(Z[0] - SUN_AT[2]), px = (x) => SUN_AT[0] + (x - SUN_AT[0])*t, m = kit.track(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      for (const [x0, x1, y0, y1] of [[-1, px(DOOR[0]), 0, 6], [px(DOOR[1]) + 0.08, 9, 0, 6], [px(DOOR[0]), px(DOOR[1]) + 0.08, 2.314, 6]]) { const o = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.04), m); o.position.set((x0 + x1)/2, (y0 + y1)/2, z); o.castShadow = true; o.name = 'dawnMask'; dawn.add(o); }
    }
    /* 열리는 문짝: 경첩이 서쪽 */
    leaf = sub('dawnLeaf', dawn); leaf.position.set(DOOR[0] + 0.028, 0.012, OUT + 0.012);
    const leafTex = canvas(512, 1208, (g, w, h) => { // 매끈한 잿빛 철문. 녹은 가장자리와 아래쪽에만 있다
      const r = random(127), lg = g.createLinearGradient(0, 0, 0, h); lg.addColorStop(0, '#94918c'); lg.addColorStop(0.5, '#a09f9d'); lg.addColorStop(1, '#8c8680'); g.fillStyle = lg; g.fillRect(0, 0, w, h); kit.blots(g, w, h, r, 40, 'rgba(70,66,60,.05)', 120); kit.blots(g, w, h, r, 40, 'rgba(196,196,194,.06)', 100);
      for (let k = 0; k < 90; k++) { const x = r()*w, y = r()*h*0.8, l = 40 + r()*260, q = g.createLinearGradient(0, y, 0, y + l); q.addColorStop(0, `rgba(92,72,48,${0.08 + r()*0.24})`); q.addColorStop(1, 'rgba(96,78,56,0)'); g.fillStyle = q; g.fillRect(x, y, 1 + r()*5, l); }
      const chip = (x, y, t, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 9; i++) { const a = i/9*Math.PI*2, d = t*(0.35 + r()*0.8); g.lineTo(x + Math.cos(a)*d, y + Math.sin(a)*d*1.25); } g.fill(); };
      for (let k = 0; k < 520; k++) { const e = r(), side = r()**2.6, x = e < 0.42 ? w*(1 - side*0.10) : e < 0.58 ? w*side*0.08 : r()*w, y = e < 0.58 ? h*(0.05 + r()*0.95) : h*(1 - side*0.09); chip(x, y, 0.8 + r()**3*5.5, `rgba(${88 + r()*50},${58 + r()*26},${34 + r()*16},${0.35 + r()*0.5})`); }
      for (let k = 0; k < 46; k++) { const x = r()*w, y = r()*h, t = 1 + r()**3*5; chip(x + 0.8, y + 1, t, 'rgba(44,38,30,.55)'); chip(x, y, t*0.9, r() < 0.5 ? 'rgba(122,104,82,.9)' : 'rgba(178,174,166,.8)'); }
      for (let k = 0; k < 90; k++) { g.strokeStyle = r() < 0.5 ? `rgba(206,204,198,${0.10 + r()*0.25})` : `rgba(64,58,48,${0.10 + r()*0.25})`; g.lineWidth = 0.6 + r(); const x = r()*w, y = r()*h, a = r()*3, l = 6 + r()*50; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a)*l, y + Math.sin(a)*l); g.stroke(); }
    }), paint = kit.track(new THREE.MeshStandardMaterial({ map: leafTex, color: 0xa9afaf, roughness: 0.85, metalness: 0, envMapIntensity: 0.45 })), d = new Parts(), w = 0.842, h = 1.995; paint.name = 'dawnSteel'; parts.paint = paint; parts.paintTo = new THREE.Color(1.80, 1.82, 1.90); parts.paintFrom = paint.color.clone();
    d.add(phys({ color: 0x77736b, roughness: 0.6, emissive: 0x15120d }), rbox(w, h, 0.040, 0.003), { p: [w/2, h/2, 0.020] }); { const f = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.004, h - 0.004), paint); f.position.set(w/2, h/2, 0.0412); f.receiveShadow = true; leaf.add(f); }
    const closerMat = phys({ color: 0x8f8a80, roughness: 0.4, metalness: 0.3 }); d.add(closerMat, rbox(0.19, 0.058, 0.050, 0.006), { p: [0.27, h - 0.075, 0.067], c: 0.8 });
    { // 문 안쪽 철물: 빗장, 네모난 보조 자물쇠, 둥근 손잡이, 말굽 받침
      const hw = phys({ color: 0xd6d0c2, roughness: 0.38, metalness: 0.25, emissive: 0x24201a }), F = 0.0412, disc = (r, t, x, y, z = F, c = 1) => d.add(hw, new THREE.CylinderGeometry(r, r*1.05, t, 26), { p: [x, y, z + t/2], r: [Math.PI/2, 0, 0], c });
      disc(0.016, 0.008, w*0.52, 1.415); disc(0.008, 0.010, w*0.52, 1.415, F, 0.15); for (const y of [1.345, 1.268]) { d.add(hw, rbox(0.034, 0.030, 0.016, 0.004), { p: [w - 0.032, y, F + 0.008], c: 0.8 }); disc(0.008, 0.020, w - 0.032, y, F, 0.9); }
      for (const y of [1.317, 1.297]) d.add(hw, new THREE.CylinderGeometry(0.0062, 0.0062, 0.140, 12), { p: [w - 0.090, y, F + 0.017], r: [0, 0, Math.PI/2] }); d.add(hw, rbox(0.016, 0.044, 0.024, 0.004), { p: [w - 0.034, 1.307, F + 0.012], c: 0.9 }); disc(0.010, 0.026, w - 0.158, 1.307);
      d.add(hw, rbox(0.120, 0.094, 0.034, 0.008), { p: [w - 0.066, 1.105, F + 0.017], c: 0.82 }); disc(0.030, 0.014, w - 0.070, 1.105, F + 0.030); disc(0.012, 0.024, w - 0.070, 1.105, F + 0.030, 0.6);
      disc(0.042, 0.010, w - 0.070, 0.905, F, 0.75); d.add(hw, lathe([[0.001, 0], [0.018, 0.001], [0.020, 0.018], [0.034, 0.030], [0.041, 0.046], [0.038, 0.062], [0.022, 0.072], [0.001, 0.074]], 30).rotateX(Math.PI/2), { p: [w - 0.070, 0.905, F + 0.008], c: 1.05 });
      d.add(hw, rbox(0.036, 0.040, 0.022, 0.004), { p: [w - 0.060, 0.205, F + 0.011], c: 0.55 }); d.add(hw, rbox(0.014, 0.110, 0.012, 0.004), { p: [w - 0.052, 0.140, F + 0.022], r: [0.10, 0, -0.16], c: 0.55 }); d.add(hw, rbox(0.034, 0.022, 0.022, 0.004), { p: [w - 0.060, 0.086, F + 0.020], c: 0.4 });
      for (const y of [0.24, 1.72]) d.add(closerMat, new THREE.CylinderGeometry(0.011, 0.011, 0.13, 12), { p: [-0.004, y, F - 0.002], c: 0.35 }); d.build(leaf);
    }
    { // 도어클로저의 꺾인 팔. 문이 움직이는 동안에도 문틀과 이어져 있도록 매번 다시 맞춘다
      const bar = () => { const m = new THREE.Mesh(rbox(0.018, 0.008, 1, 0.002), closerMat); m.geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count*3).fill(0.55), 3)); m.name = 'closerArm'; dawn.add(m); return m; }, a = bar(), b = bar(), A = V(), E = V(), F = V(DOOR[0] + 0.21, 1.992, Z[0] - 0.012), put = (m, p0, p1) => { m.position.copy(p0).lerp(p1, 0.5); m.scale.z = p0.distanceTo(p1); m.lookAt(p1); };
      parts.arm = () => { leaf.updateMatrixWorld(); A.set(0.29, h - 0.040, 0.080).applyMatrix4(leaf.matrix); const dx = A.x - F.x, dz = A.z - F.z, l = Math.hypot(dx, dz), l1 = 0.27, l2 = 0.34, u = clamp((l*l + l2*l2 - l1*l1)/(2*l), -l2, l2), q = Math.sqrt(Math.max(0, l2*l2 - u*u)); E.set(F.x + dx/l*u - dz/l*q, (A.y + F.y)/2 + 0.004, F.z + dz/l*u + dx/l*q); put(a, A, E); put(b, E, F); };
    }
    { // 문틀 안쪽: 빛을 받은 회색 철판. 골격 문틀의 안쪽 면(x 2.878 ~ 3.722)까지 덮는다
      const j = new Parts(), jm = kit.ruin(phys({ color: 0x685d4f, roughness: 0.85, emissive: 0x17130e }), { level: { value: 0 }, matte: true }), z0 = OUT - 0.012, z1 = Z[0] + 0.004, zc = (z0 + z1)/2, D2 = z1 - z0; jm.name = 'jamb';
      for (const x of [DOOR[0] + 0.0135, DOOR[1] - 0.0135]) j.add(jm, rbox(0.030, 2.05, D2, 0.002), { p: [x, 1.025, zc] }); j.add(jm, rbox(DOOR[1] - DOOR[0], 0.044, D2, 0.002), { p: [3.3, 2.032, zc] }); for (const [x, y, w2, h2] of [[DOOR[0] + 0.021, 1.02, 0.042, 2.04], [DOOR[1] - 0.021, 1.02, 0.042, 2.04], [3.3, 2.024, DOOR[1] - DOOR[0], 0.052]]) j.add(jm, rbox(w2, h2, 0.018, 0.003), { p: [x, y, Z[0] + 0.010], c: 0.85 }); j.add(jm, rbox(DOOR[1] - DOOR[0], 0.012, D2 + 0.05, 0.003), { p: [3.3, 0.018, zc + 0.02], c: 0.52 }); for (const x of [DOOR[0] + 0.001, DOOR[1] - 0.001]) j.add(jm, rbox(0.006, 2.05, 0.008, 0.002), { p: [x, 1.025, FZ + 0.001], c: 1.9 }); j.add(jm, rbox(DOOR[1] - DOOR[0], 0.006, 0.008, 0.002), { p: [3.3, HEAD, FZ + 0.001], c: 1.6 }); j.build(dawn, { cast: false });
      // 타일: 햇빛에 하얗게 뜨지 않도록 무광 막을 얹는다
      const grid = canvas(1024, 1024, (g, W) => { // 20cm 타일 열 칸. 골격 타일의 줄눈(월드 좌표 0.2m 배수)과 겹친다
        const r = random(83), u = W/10; g.clearRect(0, 0, W, W); for (let a = 0; a < 10; a++) for (let b = 0; b < 10; b++) { const t = r(); g.fillStyle = `rgba(${86 + t*20 | 0},${70 + t*17 | 0},${51 + t*13 | 0},${0.72 + r()*0.10})`; g.fillRect(a*u, b*u, u, u); }
        kit.blots(g, W, W, r, 60, 'rgba(40,32,22,.20)', 70); kit.blots(g, W, W, r, 150, 'rgba(34,26,18,.30)', 9); g.fillStyle = 'rgba(34,27,19,.92)'; for (let k = 0; k <= 10; k++) { g.fillRect(k*u - 1.8, 0, 3.6, W); g.fillRect(0, k*u - 1.8, W, 3.6); }
      }); grid.wrapS = grid.wrapT = THREE.RepeatWrapping; grid.anisotropy = 8;
      const tm2 = kit.ruin(phys({ color: 0xffffff, map: grid, roughness: 0.92, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), { level: { value: 0.2 }, flat: true, matte: true }), g = new THREE.PlaneGeometry(X[1] - X[0] - 0.36, 1.93); g.rotateX(-Math.PI/2); g.translate(3.48, 0.0016, -15.235); tm2.name = 'tileMatte';
      { const P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) U.setXY(i, P.getX(i)/2, P.getZ(i)/2); } p.add(tm2, g);
      { // 신발 밑의 어둠과, 문을 등지고 길게 눕는 그림자
        const soft = canvas(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(0,0,0,1)'); q.addColorStop(0.45, 'rgba(0,0,0,.82)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }), sh = kit.track(new THREE.MeshBasicMaterial({ map: soft, color: 0x0c0805, transparent: true, opacity: 0.78, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); sh.name = 'shoeShade';
        for (const s of pairs) for (const [x, z, a] of s.row) { p.add(sh, new THREE.PlaneGeometry(0.17, 0.36).rotateX(-Math.PI/2), { p: [x, 0.0026, z], r: [0, a, 0] }); if (x < 3.5) p.add(sh, new THREE.PlaneGeometry(0.13, 0.30).rotateX(-Math.PI/2), { p: [x - 0.075, 0.0030, z + 0.09], r: [0, Math.atan2(SUN.x, SUN.z), 0] }); }
      }
      p.build(dawn, { cast: false });
    }
    { // 마루에 길게 비친 문 밖의 빛. 닳은 자리에서만 비친다
      const tex = canvas(512, 512, (g, W) => {
        const r = random(71), gr = g.createLinearGradient(0, 0, 0, W); gr.addColorStop(0, 'rgba(236,222,206,.85)'); gr.addColorStop(0.55, 'rgba(236,222,206,.45)'); gr.addColorStop(1, 'rgba(236,222,206,0)'); g.clearRect(0, 0, W, W); g.fillStyle = gr; g.fillRect(0, 0, W, W); g.globalCompositeOperation = 'destination-out';
        const sd = g.createLinearGradient(0, 0, W, 0); for (const [t, a] of [[0, 1], [0.24, 0.1], [0.76, 0.1], [1, 1]]) sd.addColorStop(t, `rgba(0,0,0,${a})`); g.fillStyle = sd; g.fillRect(0, 0, W, W);
        for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(0,0,0,${r()*0.45})`; g.fillRect(k*W/9, 0, W/9, W); g.fillStyle = 'rgba(0,0,0,.95)'; g.fillRect(k*W/9 - 1.5, 0, 4, W); }
        kit.blots(g, W, W, r, 90, 'rgba(0,0,0,.55)', 46); kit.blots(g, W, W, r, 160, 'rgba(0,0,0,.6)', 11);
      }), m = kit.track(new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0, polygonOffset: true, polygonOffsetFactor: -3 })); m.name = 'floorSheen'; parts.sheen = m;
      const o = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.5).rotateX(-Math.PI/2), m); o.position.set(3.33, 0.0035, -13.52); dawn.add(o);
    }
    /* 바깥 복도 */
    const railMat = phys({ color: 0xe2dacb, roughness: 0.4, metalness: 0.2, emissive: 0x4a4338 }), o = new Parts(), far = -18.75, TOP = 0.80;
    const con = old('dawnParapet', { color: new THREE.Color(0.80, 0.86, 0.96), emissive: 0xa09a94, emissiveMap: paper.map }), ceil = phys({ color: 0xb9b0a4, roughness: 0.9, emissive: 0x8a8074 }), walk = kit.ruin(phys({ color: 0x5f5e63, roughness: 0.75, emissive: 0x16161a }), { level: { value: 0.45 }, flat: true, matte: true, plaster: [0.20, 0.20, 0.21] }), stone = (x, y, z) => 0.80 + 0.34*fbm(x*1.7, y*3, z*2.3, 4); walk.name = 'dawnWalk';
    o.add(walk, new THREE.PlaneGeometry(9, 2.5, 60, 16).rotateX(-Math.PI/2), { p: [3.6, -0.005, OUT - 1.25], c: (x, y, z) => 0.42 + 0.80*fbm(x*2.3, 3, z*3.1, 4) }); o.add(ceil, rbox(9, 0.10, 1.9, 0.004, { seg: 1 }), { p: [3.6, 2.36, OUT - 0.95], c: stone });
    { const g = new THREE.PlaneGeometry(9, TOP); g.translate(3.6, TOP/2, far + 0.06); o.add(con, materials.boxUV(g) ?? g, { c: 1 }); o.add(ceil, rbox(9, 0.03, 0.15, 0.004, { seg: 1 }), { p: [3.6, TOP, far], c: 1.05 }); } o.add(phys({ color: 0x6b675f, roughness: 0.8, emissive: 0x4a463f }), rbox(9, 0.11, 0.014, 0.002), { p: [3.6, 0.055, far + 0.068], c: 0.8 });
    o.add(railMat, new THREE.CylinderGeometry(0.024, 0.024, 9, 14), { p: [3.6, 0.985, far], r: [0, 0, Math.PI/2] }); for (let k = -3; k < 6; k++) o.add(railMat, new THREE.CylinderGeometry(0.018, 0.018, 0.18, 12), { p: [3.71 + k*0.98, 0.89, far], c: 0.95 });
    const out = sub('corridor', dawn); o.build(out, { cast: false });
    const sky = canvas(2048, 1280, (g, W, Hh) => { // 새벽 하늘: 지평선(위에서 0.70)이 가장 밝다. 위는 옅은 보랏빛
      const r = random(15), gr = g.createLinearGradient(0, 0, 0, Hh); for (const [t, c2] of [[0, '#a4a2b6'], [0.34, '#cdb9bd'], [0.48, '#e9c0ac'], [0.57, '#f8c498'], [0.65, '#ffc484'], [0.71, '#ffb870'], [1, '#c2885c']]) gr.addColorStop(t, c2); g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
      const puff = (x, y, l, t, c, a) => { g.save(); g.translate(x, y); g.scale(l, t); const cg = g.createRadialGradient(0, 0, 0, 0, 0, 1); cg.addColorStop(0, `rgba(${c},${a})`); cg.addColorStop(0.6, `rgba(${c},${a*0.5})`); cg.addColorStop(1, `rgba(${c},0)`); g.fillStyle = cg; g.fillRect(-1, -1, 2, 2); g.restore(); };
      for (let k = 0; k < 90; k++) { const x = r()*W, y = Hh*(0.22 + r()*0.42), L = 40 + r()*120, warm = smooth(0.40, 0.62, y/Hh), n = 10 + r()*16; for (let i = 0; i < n; i++) puff(x + (r() - 0.5)*L*2, y + (r() - 0.5)*L*0.16, 10 + r()*L*0.45, 3 + r()*L*0.09, i % 3 ? `${206 + warm*20 | 0},${166 - warm*2 | 0},${166 - warm*46 | 0}` : '255,236,208', 0.16 + r()*0.16); }
      for (const [y0, c2, n, hh] of [[0.700, '204,164,142', 90, 66], [0.708, '172,138,122', 70, 48]]) for (let k = 0; k < n; k++) { const x = r()*W, w2 = 12 + r()*34, t = hh*(0.25 + r()); g.fillStyle = `rgba(${c2},.80)`; g.fillRect(x, Hh*y0 - t, w2, Hh); g.fillStyle = 'rgba(255,232,196,.22)'; for (let i = 0; i < 16; i++) g.fillRect(x + 2 + (i % 4)*w2/4.4, Hh*y0 - t + 5 + Math.floor(i/4)*7, 2, 2.5); }
      const mist = g.createLinearGradient(0, Hh*0.64, 0, Hh*0.74); mist.addColorStop(0, 'rgba(255,224,170,0)'); mist.addColorStop(1, 'rgba(255,220,164,.55)'); g.fillStyle = mist; g.fillRect(0, Hh*0.64, W, Hh);
    });
    const sm = kit.track(new THREE.MeshBasicMaterial({ map: sky, fog: false })); sm.name = 'sky'; parts.sky = sm; const s = new THREE.Mesh(new THREE.PlaneGeometry(26, 16.2), sm); s.position.set(4.6, 4.4, -31); out.add(s);
    const tree = canvas(256, 256, (g, W) => { const r = random(3); g.clearRect(0, 0, W, W); g.strokeStyle = '#4a3a26'; g.lineWidth = 4; for (let k = 0; k < 9; k++) { g.beginPath(); g.moveTo(W/2, W); g.quadraticCurveTo(W/2 + (r() - 0.5)*40, W*0.6, W*(0.2 + r()*0.6), W*(0.15 + r()*0.4)); g.stroke(); } for (let k = 0; k < 2600; k++) { const a = r()*7, d = Math.sqrt(r())*W*0.42*(0.72 + 0.28*Math.sin(a*5)), t = r(); g.fillStyle = `rgba(${98 + t*88},${98 + t*70},${50 + t*44},.9)`; g.beginPath(); g.ellipse(W/2 + Math.cos(a)*d, W*0.46 + Math.sin(a)*d*0.95, 1.5 + r()*3.2, 1 + r()*2, r()*3, 0, 7); g.fill(); } });
    const tm = kit.track(new THREE.MeshBasicMaterial({ map: tree, transparent: true, alphaTest: 0.2, fog: false, color: 0xd8c4a0 })); tm.name = 'tree'; for (const [x, y, z, k] of [[4.22, 0.98, -20.6, 1.10], [3.50, 0.78, -21.0, 0.95], [5.05, 1.05, -20.9, 1.4], [2.3, 0.95, -21.2, 1.4]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(k, k*1.1), tm); m.position.set(x, y, z); out.add(m); }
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
  const OPENED = THREE.MathUtils.degToRad(63), trimLit = new THREE.Color(0x8c877b);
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
    ending = common.ending = value; common.onEnding?.(); hookDoor();
    if (value) { buildDawn(); relock = !!state.locks.door_front; state.locks.door_front = false; open = instant ? 1 : 0; } else { state.locks.door_front = relock; open = 0; }
    dawn.visible = value; normal.visible = !value; sun.shadow.needsUpdate = true;
    if (shellDoor) { shellDoor.pivot.visible = !value; shellDoor.landing?.children.forEach((c) => { c.visible = !value; }); }
    group.parent?.getObjectByName('shell_entry')?.children.forEach((c) => { if (c.name.endsWith('|peel')) c.visible = !value; });
    events.emit('door:toggle', { id: 'door_front', open: value }); applyColliders(); drawDawn();
  }
  function drawDawn() {
    if (!ending) { trimMat.color.setHex(0x3f484c); tile.color.copy(tileTone); sideTone.set(0.075, 0.043, 0.025, 0.55); sun.intensity = skyFill.intensity = roomFill.intensity = 0; return; }
    const e = open*open*(3 - 2*open), k = smooth(0.05, 1, open); leaf.rotation.y = OPENED*e; leaf.updateMatrix(); parts.arm();
    sun.intensity = 16.5*k; skyFill.intensity = 1.35*k; roomFill.intensity = 0.25 + 1.65*k; trimMat.color.setHex(0x3f484c).lerp(trimLit, k); tile.color.copy(tileTone).multiplyScalar(1 + 2.2*k); sideTone.set(0.075 + 0.15*k, 0.043 + 0.08*k, 0.025 + 0.035*k, 0.55 + 0.2*k); parts.shaft.uniforms.uK.value = 0.075*k; parts.motes.opacity = 0.8*k; parts.sheen.opacity = 0.20*k; parts.sky.color.setScalar(0.45 + 0.47*k); parts.paint.color.lerpColors(parts.paintFrom, parts.paintTo, k);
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
    const q = state.player.position, here = (q.z < -13.4 || q.z < -11.7 && state.player.forward.z < -0.55) && q.z > -17.7 && q.x > 2.2 && q.x < 4.4; // 복도에서는 현관 쪽을 보고 다가갈 때만
    if (here) { near += dt; hold = 6; } else { near = 0; hold = Math.max(0, hold - dt); }
    let want = (here && near > L.delay) || (hold > 0 && on > 0.3) ? 1 : 0; const calm = state.settings?.reduceFlashing;
    if (want && !calm) { if (near < L.delay + 0.5 && L.delay > 0.2) want = Math.sin(time*70) > 0 ? 1 : 0.15; else if (L.flicker && noise(time*3.1, current) > 1 - 0.9*L.flicker) want = Math.sin(time*58) > -0.2 ? 0.95 : 0.25; }
    on += (want - on)*Math.min(1, dt*(want > on ? 24 : 7)); if (on < 0.002) on = 0;
    const v = on*L.lamp; lamp.intensity = 4.9*v; domeMat.emissiveIntensity = 1.25*v; halo.material.opacity = 0.10*v; halo.visible = v > 0.01;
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
