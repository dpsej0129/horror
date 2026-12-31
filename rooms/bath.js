// 욕실 (목표 이미지 9). 거울에는 방이 비치지만 플레이어는 비치지 않는다. 5회차에만 어두운 실루엣이 선다.
import { createKit } from './s3-kit.js';

// 벽 네 면. 남쪽은 방의 끝(-5.7)이 아니라 배관벽이다. 목표 이미지의 좁은 깊이를 맞추려고 세웠다. 동쪽은 골격의 창을 덮는다.
const N = -7.7, S = -6.14, W = 4.1, E = 6.24, END = -5.7;
const SINK = { x: 4.81, y: 0.83, w: 0.63, d: 0.47 };
const MIRROR = { x: 4.82, y: 1.385, w: 0.64, h: 0.78, z: N + 0.022 };
const TUBE = [4.78, 1.975, N + 0.075];

export function createRoom(ctx) {
  const { THREE, materials, events, state } = ctx;
  const kit = createKit(ctx, { seed: 9, beyond: 'lw.x > 6.3' }), { rbox, lathe, cyl, ball, bend, curve, pipe, sheet, loft, oval, rnd, ran } = kit;
  const group = new THREE.Group(); group.name = 'room_bath';
  const colliders = [], interactables = [], lights = [], hideSpots = [];
  const HP = Math.PI/2, sub = (name, parent = group) => { const g = new THREE.Group(); g.name = name; parent.add(g); return g; };

  /* ------------------------------------------------------------ 재질 */
  const A = [0.215, 0.305, 0.236], B = [0.172, 0.252, 0.192];
  const wallTile = (opt) => kit.tile({ extra: 'diffuseColor.rgb *= 1.0 - 0.62*smoothstep(1.55, 2.35, kp.y + (k2.b - 0.5)*0.4)*smoothstep(4.9, 5.7, kp.x);', size: 0.12, a: A, b: B, crack: 0.20, gone: 0.0, streak: 0.22, low: 0.45, roughness: 0.17, ...opt });
  const tileN = wallTile({ crack: 0.55, patches: [[4.255, 1.495, 0.020, 0.034], [4.330, 1.010, 0.034, 0.036], [4.165, 0.830, 0.030, 0.032], [4.345, 0.605, 0.060, 0.045], [5.86, 0.79, 0.014, 0.020], [4.265, 1.640, 0.012, 0.016]] });
  const tileE = wallTile({ a: A.map((v) => v*0.80), b: B.map((v) => v*0.80), roughness: 0.11, patches: [[-6.30, 1.50, 0.026, 0.022], [-6.72, 1.23, 0.012, 0.016], [-7.30, 0.30, 0.014, 0.012]] }), tileW = wallTile({ a: A.map((v) => v*1.18), b: B.map((v) => v*1.18), patches: [[-7.52, 1.30, 0.020, 0.040], [-7.40, 0.42, 0.03, 0.03]] }), tileS = wallTile({ patches: [[5.95, 0.62, 0.05, 0.04]] });
  const uLamp = { value: 1 };
  const floorTile = kit.tile({ uniforms: { uLamp }, head: 'uniform float uLamp;', size: 0.05, a: [0.330, 0.440, 0.345], b: [0.255, 0.350, 0.275], grout: [0.066, 0.064, 0.047], gap: 0.0016, crack: 0.05, gone: 0.0, wet: 1, streak: 0, low: 0, roughness: 0.30,
    extra: /* glsl */`
      float rim = min(min(kp.x - ${W.toFixed(2)}, ${E.toFixed(2)} - kp.x), min(kp.z - (${N.toFixed(2)}), ${S.toFixed(2)} - kp.z)); float soil = smoothstep(0.30, 0.0, rim + (k3.r - 0.5)*0.30 + (k2.g - 0.5)*0.20);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.050, 0.034, 0.018)*(0.4 + k4.g), soil*0.80);
      float rd = length((kp.xz - vec2(5.58, -7.32))*vec2(0.8, 1.0)) + (k3.g - 0.5)*0.16 + (k4.r - 0.5)*0.07; float rust = 1.0 - smoothstep(0.09, 0.30 + uAge*0.25, rd); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.130, 0.062, 0.022)*(0.4 + k3.a), rust*0.72);
      float film = smoothstep(0.42, 0.52, k2.g*0.55 + k3.b*0.30 + k4.a*0.15 + 0.10*uAge); kH += film*((k3.r - 0.5)*0.0024 + (k4.g - 0.5)*0.0010) + film*0.0009*(1.0 - gr);`,
    extraRough: 'roughnessFactor = mix(roughnessFactor + 0.16, 0.075, film*(1.0 - soil*0.6));',
    // 물기에 번진 빛. 맞은편 벽에서 되비친 형광등 빛을 가상의 광원 하나로 대신한다
    emissive: `{ vec3 lp = (viewMatrix*vec4(8.3, 2.0, -7.02, 1.0)).xyz + vViewPosition; float g = pow(max(dot(reflect(-normalize(vViewPosition), normalize(mix(normal, nonPerturbedNormal, 0.72) + 0.030*(k3.rgb - 0.5))), normalize(lp)), 0.0), 210.0); float web = 1.0 - smoothstep(0.0, 0.045, abs(k3.a*0.6 + k4.r*0.4 - 0.5)); totalEmissiveRadiance += vec3(0.80, 0.95, 0.84)*(g*(0.16 + 0.60*film + 0.9*web) + pow(g, 0.30)*web*0.16)*(1.0 - soil)*(1.0 - 0.75*gr)*0.34*uLamp; }` });
  const ceramic = kit.aged(null, { color: 0xc9c7bc, roughness: 0.16, grime: 0.30, grimeColor: 0xb4aa8e, spots: 0.18, extra: /* glsl */`
      { vec2 sp = kp.xz - vec2(0.0, 0.245); float ry = smoothstep(0.02, -0.12, kp.y); float dr = length(sp) + (k3.r - 0.5)*0.05; float st = (1.0 - smoothstep(0.02, 0.10, dr))*ry; st = max(st, smoothstep(0.54, 0.70, texture2D(uKNoise, vec2(kp.x*6.0, kp.z*0.7)).r*0.6 + k4.g*0.4)*ry*smoothstep(0.14, 0.0, kp.z)*0.8);
        st = max(st, (1.0 - smoothstep(0.0, 0.05, min(length(kp.xz - vec2(-0.085, 0.062)), length(kp.xz - vec2(0.045, 0.062))) - 0.018 + (k4.r - 0.5)*0.03))*0.8*step(-0.01, kp.y)); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.52, 0.34, 0.17), clamp(st*(0.75 + uAge*0.5), 0.0, 1.0)); }` });
  const chrome = kit.aged(null, { color: 0x9da19c, metalness: 0.55, roughness: 0.22, grime: 0.8, grimeColor: 0x7c5a38, chip: { color: 0x5a341c, amount: 0.24, edge: 0.10, rough: 0.9 } });
  const rusty = kit.aged(null, { color: 0x8a7f70, metalness: 0.35, roughness: 0.48, grime: 0.9, grimeColor: 0x7a4a28, chip: { color: 0x55301a, amount: 0.36, edge: 0.12, rough: 0.95 } });
  const white = kit.aged(null, { color: 0xbdb6a2, roughness: 0.42, grime: 0.5, grimeColor: 0x9c8a62, runs: 0.2, chip: { color: 0x5c5040, amount: 0.12, edge: 0.10 } });
  const acrylic = kit.aged(null, { color: 0xa9aaa0, roughness: 0.08, metalness: 0.15, grime: 0.6, grimeColor: 0x8a6c48 });
  const dark = kit.aged(null, { color: 0x1b1a17, roughness: 0.75, grime: 0.2 });
  const tub = kit.aged(null, { color: 0x9b9c92, roughness: 0.46, grime: 0.7, grimeColor: 0x7e6e50, spots: 0.2 });
  const foam = kit.aged(null, { color: 0xa3a890, roughness: 0.72, grime: 0.7, grimeColor: 0x6c5f42, spots: 0.3 });

  const foam2 = kit.aged(null, { color: 0xa3a890, roughness: 0.72, grime: 0.7, grimeColor: 0x6c5f42, spots: 0.3, side: THREE.DoubleSide });

  /* ------------------------------------------------------------ 벽, 바닥, 천장 */
  const y1 = 2.396;
  {
    const b = kit.batch(), e = 0.006;
    b.add(tileN, kit.wallPanel({ axis: 'z', at: N + e, n: 1, u: [W, E], y: [0, y1], uv: (u, y) => [u - W, y] }));
    b.add(tileE, kit.wallPanel({ axis: 'x', at: E, n: -1, u: [N, S], y: [0, y1], uv: (u, y) => [u - N, y] }));
    b.add(tileW, kit.wallPanel({ axis: 'x', at: W + e, n: 1, u: [N, S], y: [0, y1], holes: [[-7.16, 0, -6.24, 2.06]], uv: (u, y) => [u - N, y] }));
    b.add(tileS, kit.wallPanel({ axis: 'z', at: S, n: -1, u: [W, E], y: [0, y1], uv: (u, y) => [u - W, y] }));
    { const g = sheet(E - W, S - N, { nx: 1, ny: 1 }); b.add(floorTile, g, { p: [(E + W)/2, 0.004, (S + N)/2], r: [-HP, 0, 0] }); }
    const ceil = kit.patch(materials.variant('ceilingHall'), { color: 'diffuseColor.rgb *= vec3(0.34, 0.33, 0.28)*(0.55 + 0.9*k2.g); diffuseColor.rgb *= 1.0 - 0.7*smoothstep(0.48, 0.66, k1.r*0.4 + k2.b*0.35 + k3.g*0.25 + uAge*0.12);' });
    b.add(ceil, sheet(E - W, S - N, { nx: 1, ny: 1 }), { p: [(E + W)/2, y1, (S + N)/2], r: [HP, 0, 0] });
    const trim = kit.aged(null, { color: 0x3a3128, roughness: 0.6, grime: 0.6 }), prof = [[0, 2.352], [0.014, 2.354], [0.018, 2.366], [0.030, 2.380], [0.034, 2.396]];
    b.add(trim, kit.mould(prof, W, E, N + e)); b.add(trim, kit.mould(prof, N, S, 0), { p: [E, 0, 0], r: [0, -HP, 0] }); b.add(trim, kit.mould(prof, -E, -W, 0), { p: [0, 0, S], r: [0, Math.PI, 0] }); b.add(trim, kit.mould(prof, -S, -N, 0), { p: [W + e, 0, 0], r: [0, HP, 0] });
    b.build(group, { cast: false, name: 'bath_walls' }); colliders.push(kit.box3(W, 0, S, 6.3, 2.4, END));
  }

  /* ------------------------------------------------------------ 배관실 문. 거울 속에 비치는 베이지색 문이다 */
  {
    const b = kit.batch(), paint = kit.aged(null, { color: 0x8d897e, roughness: 0.55, grime: 0.30, grimeColor: 0x857a66, runs: 0.12, chip: { color: 0x4a3424, amount: 0.12, edge: 0.14 } }), x0 = 4.985, x1 = 5.560, h = 1.98, c = 0.055;
    b.add(paint, rbox(x1 - x0 - 0.006, h - 0.006, 0.030, { r: 0.004 }), { p: [(x0 + x1)/2, h/2, S + 0.004] });
    for (const x of [x0 - c/2, x1 + c/2]) b.add(paint, rbox(c, h + c, 0.040, { r: 0.005 }), { p: [x, (h + c)/2, S - 0.006], c: 0.62 }); b.add(paint, rbox(x1 - x0 + c*2, c, 0.041, { r: 0.005 }), { p: [(x0 + x1)/2, h + c/2, S - 0.006], c: 0.62 });
    b.at({ p: [x1 - 0.055, 0.93, S - 0.012] }, () => { b.add(rusty, lathe([[0.0004, 0], [0.030, 0], [0.030, 0.004], [0.012, 0.010], [0.010, 0.026], [0.022, 0.034], [0.026, 0.046], [0.020, 0.058], [0.0004, 0.061]], { seg: 24 }), { r: [-HP, 0, 0] }); });
    b.build(group, { name: 'duct_door' });
  }

  /* ------------------------------------------------------------ 세면대 */
  const sink = sub('sink'); sink.position.set(SINK.x, SINK.y, N + 0.007);
  {
    const b = kit.batch(), a = SINK.w/2, d = SINK.d, seg = kit.low ? 36 : 72;
    // 뒤는 곧고 앞은 둥근 테두리. k 는 안쪽으로 들인 거리
    const ring = (k, y, { z0 = 0, front = 3.4, back = 14, w = a, depth = d } = {}) => { const h = (depth - z0)/2; return oval(w - k, h - k, y, { n: front, back, cz: z0 + h, seg }); };
    // 바깥: 아래로 갈수록 뒤로 모인다
    const under = (t) => ring(0, 0, { w: a*(1 - 0.52*t**3.0), depth: d*(1 - 0.44*t**2.8), front: 3.4 - 0.9*t });
    const outer = [1, 0.9, 0.75, 0.55, 0.35, 0.15, 0].map((t) => under(t).map(([x, , z]) => [x, -0.045 - 0.170*t**0.85, z]));
    b.add(ceramic, loft([...outer, ring(-0.002, -0.034), ring(-0.002, -0.010), ring(0.003, -0.002), ring(0.010, 0.0010)], { closeStart: true }));
    // 위: 넓은 뒤 턱, 앞쪽 테두리, 그리고 우묵한 안
    const bowlR = (k, y, f = 3.0) => ring(k, y, { z0: 0.105, w: a - 0.034, depth: d - 0.028, front: f, back: 3.2 });
    b.add(ceramic, loft([ring(0.010, 0.0010), bowlR(0, 0.0012), bowlR(0.004, -0.0006), bowlR(0.012, -0.010), bowlR(0.022, -0.040, 2.9), bowlR(0.036, -0.085, 2.7), bowlR(0.062, -0.120, 2.5), bowlR(0.105, -0.140, 2.3), oval(0.024, 0.024, -0.148, { n: 2, cz: 0.245, seg })]));
    // 배수구, 넘침 구멍
    b.add(chrome, lathe([[0.016, -0.004], [0.020, 0.001], [0.029, 0.003], [0.032, 0]].reverse(), { seg: 28 }), { p: [0, -0.1475, 0.245], c: 0.6 }); b.add(dark, cyl(0.019, 0.019, 0.002, { seg: 20 }), { p: [0, -0.150, 0.245], c: 0.5 }); for (let k = 0; k < 2; k++) b.add(chrome, rbox(0.036, 0.003, 0.004, { r: 0.001, s: 1 }), { p: [0, -0.1465, 0.245], r: [0, k*HP + 0.5, 0], c: 0.4 });
    b.add(dark, rbox(0.034, 0.010, 0.006, { r: 0.0045, s: 3 }), { p: [0.012, -0.040, 0.1345], r: [-0.30, 0, 0], c: 0.6 });
    // 아래 배관과 받침
    b.add(rusty, pipe(bend([[0, -0.19, 0.16], [0, -0.34, 0.16], [0, -0.40, 0.12], [0, -0.33, 0.07], [0, -0.33, 0.0]], 0.035, 7), 0.017, { rad: 12 }), { c: 0.6 }); b.add(rusty, cyl(0.026, 0.026, 0.03, { seg: 16 }), { p: [0, -0.24, 0.16], c: 0.6 });
    for (const x of [-0.17, 0.17]) { b.add(rusty, pipe(bend([[x, -0.42, 0.012], [x, -0.42, 0.030], [x*0.9, -0.12, 0.075]], 0.03), 0.0075, { rad: 8 }), { c: 0.55 }); b.add(rusty, cyl(0.016, 0.018, 0.020, { seg: 12 }), { p: [x, -0.42, 0.0], r: [HP, 0, 0], c: 0.7 }); }
    // 수도꼭지: 몸통, 손잡이 둘, 토수구
    b.at({ p: [-0.020, 0.001, 0.060] }, () => {
      b.add(chrome, rbox(0.158, 0.022, 0.044, { r: 0.010, s: 4 }), { p: [0, 0.011, 0], c: 0.9 }); b.add(chrome, cyl(0.022, 0.018, 0.026, { seg: 20 }), { p: [0, 0.020, 0.002] });
      b.add(chrome, pipe(curve([[0, 0.034, 0], [0, 0.044, 0.030], [0, 0.042, 0.075], [0, 0.034, 0.105]], 14), (t) => 0.0155 - 0.0030*t, { rad: 14, flat: 1.15 })); b.add(chrome, cyl(0.0115, 0.0120, 0.018, { seg: 16 }), { p: [0, 0.016, 0.103] });
      b.add(chrome, pipe([[0, 0.045, -0.012], [0, 0.074, -0.014]], 0.0032, { rad: 7 }), { c: 0.8 }); b.add(chrome, ball(0.0062, { seg: 10 }), { p: [0, 0.078, -0.014], c: 0.8 });
      for (const s of [-1, 1]) b.at({ p: [s*0.066, 0.020, 0] }, () => {
        b.add(chrome, lathe([[0.022, 0], [0.020, 0.008], [0.012, 0.014], [0.011, 0.022]], { seg: 20 }), { c: 0.8 });
        for (let k = 0; k < 8; k++) { const t = k/8*Math.PI*2; b.add(acrylic, rbox(0.0145, 0.036, 0.012, { r: 0.004, s: 2, band: 0.004 }), { p: [Math.cos(t)*0.0165, 0.036, Math.sin(t)*0.0165], r: [0, -t, 0], c: 0.95 }); } b.add(acrylic, cyl(0.0185, 0.0170, 0.032, { seg: 16 }), { p: [0, 0.022, 0], c: 0.8 });
        b.add(chrome, cyl(0.0105, 0.0105, 0.004, { seg: 18 }), { p: [0, 0.0535, 0], c: 1.1 }); b.add(kit.aged(null, { color: s < 0 ? 0x9c2a22 : 0x2f4a78, roughness: 0.4, grime: 0.3 }), cyl(0.0062, 0.0062, 0.0014, { seg: 16 }), { p: [0, 0.0573, 0] });
      });
    });
    b.build(sink, { name: 'sink' }); colliders.push(kit.box3(SINK.x - 0.31, 0, N, SINK.x + 0.31, 0.88, N + 0.47));
  }

  /* ------------------------------------------------------------ 샤워기, 수건걸이 */
  {
    const b = kit.batch(), Z = N + 0.006;
    b.add(rusty, rbox(0.044, 0.050, 0.030, { r: 0.007, s: 3 }), { p: [5.385, 1.440, Z + 0.015], c: 0.9 }); b.add(rusty, cyl(0.019, 0.022, 0.044, { seg: 16 }), { p: [5.385, 1.426, Z + 0.050], r: [0.20, 0, -0.10], c: 0.9 });
    const h0 = [5.383, 1.405, Z + 0.046], h1 = [5.402, 1.620, Z + 0.092], hd = [5.408, 1.678, Z + 0.114];
    b.add(rusty, pipe(curve([h0, [5.390, 1.500, Z + 0.064], h1, hd], 18), (t) => 0.0130 + 0.0045*Math.sin(Math.PI*t) + 0.005*t*t, { rad: 14 }), { c: 0.62 });
    b.at({ p: hd, r: [-1.05, -0.62, 0], order: 'YXZ', s: [1.18, 1.18, 1.18] }, () => { b.add(chrome, lathe([[0.0385, -0.013], [0.040, -0.012], [0.0425, -0.006], [0.042, 0.004], [0.036, 0.018], [0.020, 0.028], [0.0004, 0.030]], { seg: 32 }), { c: 0.55 }); b.add(tub, lathe([[0.0004, -0.0105], [0.039, -0.0105]], { seg: 28 }), { c: 0.42 }); for (const [r, n] of [[0.010, 6], [0.020, 12], [0.030, 18]]) for (let k = 0; k < n; k++) { const t = k/n*Math.PI*2; b.add(dark, ball(0.0014, { seg: 5 }), { p: [Math.cos(t)*r, -0.0108, Math.sin(t)*r] }); } });
    // 주름진 호스: 손잡이 아래에서 내려와 수도꼭지로 휘어 들어간다
    const hose = curve([[5.383, 1.400, Z + 0.045], [5.390, 1.31, Z + 0.036], [5.414, 1.05, Z + 0.024], [5.432, 0.80, Z + 0.022], [5.425, 0.64, Z + 0.030], [5.355, 0.590, Z + 0.048], [5.262, 0.665, Z + 0.062], [5.190, 0.815, Z + 0.068], [5.100, 0.862, Z + 0.064], [4.985, 0.858, Z + 0.060], [4.888, 0.851, Z + 0.058]], kit.low ? 150 : 520);
    b.add(rusty, pipe(hose, 0.0088, { rad: 8, cap: false, rib: (l) => 1 + 0.13*Math.sin(l*Math.PI*2/0.0074) }), { c: 0.85 }); b.add(chrome, cyl(0.0125, 0.0115, 0.028, { seg: 14 }), { p: [5.383, 1.390, Z + 0.045], c: 0.8 }); b.add(chrome, cyl(0.0110, 0.0105, 0.024, { seg: 14 }), { p: [4.876, 0.850, Z + 0.057], r: [0, 0, -HP], c: 0.8 });
    for (const x of [5.760, 6.170]) { b.add(white, rbox(0.052, 0.062, 0.018, { r: 0.007, s: 3 }), { p: [x, 1.395, Z + 0.009] }); b.add(white, rbox(0.030, 0.036, 0.060, { r: 0.008, s: 3 }), { p: [x, 1.395, Z + 0.042] }); } b.add(white, pipe([[5.750, 1.395, Z + 0.056], [6.180, 1.395, Z + 0.056]], 0.0092, { rad: 14 }), { c: 0.92 });
    b.build(group, { name: 'fixtures' });
  }

  /* ------------------------------------------------------------ 대야, 배수구, 슬리퍼 */
  const basin = sub('basin'), slippers = [sub('slipper_l'), sub('slipper_r')];
  {
    let b = kit.batch(); b.add(tub, lathe([[0.0004, 0.004], [0.095, 0.004], [0.112, 0.002], [0.118, 0.010], [0.146, 0.094], [0.150, 0.112], [0.162, 0.113], [0.168, 0.117], [0.166, 0.124], [0.156, 0.127], [0.146, 0.122], [0.140, 0.100], [0.112, 0.016], [0.100, 0.010], [0.0004, 0.010]], { seg: 48, crease: 0.9 })); b.build(basin, { name: 'basin' });
    b = kit.batch(); const D = [5.55, -7.33], m = 0.070;
    b.at({ p: [D[0], 0.004, D[1]], r: [0, 0.03, 0] }, () => { b.add(dark, rbox(m*2, 0.002, m*2, { r: 0.0008, s: 1 }), { p: [0, 0.0012, 0], c: 0.12 }); for (const s of [-1, 1]) { b.add(rusty, rbox(0.013, 0.007, m*2 + 0.012, { r: 0.002 }), { p: [s*m, 0.0035, 0], c: 1.15 }); b.add(rusty, rbox(m*2, 0.007, 0.013, { r: 0.002 }), { p: [0, 0.0035, s*m], c: 1.15 }); } for (let k = -4; k <= 4; k++) b.add(rusty, rbox(0.0062, 0.006, m*2, { r: 0.0015, s: 1 }), { p: [k*0.0140, 0.0032, 0], c: 1.0 }); b.add(rusty, rbox(m*2, 0.0065, 0.008, { r: 0.0015, s: 1 }), { p: [0, 0.0034, 0], c: 0.62 }); });
    b.build(group, { name: 'floor_drain' });
    // 구멍 뚫린 욕실 슬리퍼. 로컬 -z 가 발끝
    slippers.forEach((g, side) => {
      const q = kit.batch(), s = side ? 1 : -1, L = 0.128, outline = (k, y) => Array.from({ length: 40 }, (_, i) => { const th = i/40*Math.PI*2, c = Math.cos(th), sn = Math.sin(th), t = 0.5 - sn*0.5, w = (0.037 + 0.013*Math.sin(Math.PI*Math.min(1, t*0.9 + 0.12))) - k; return [Math.sign(c)*Math.abs(c)**0.72*w + s*0.006*Math.sin(t*Math.PI)*-1, y, sn*(L - k)]; });
      q.add(foam, loft([outline(0.005, 0.0), outline(0.0, 0.005), outline(0.0, 0.016), outline(0.003, 0.022), outline(0.007, 0.0225), outline(0.010, 0.0175)], { closeStart: true, closeEnd: true }), { c: 0.80 });
      // 발등 덮개: 앞쪽 절반을 덮는 아치
      const nx = 18, nz = 12, p = [], uv = [], idx = [], c = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i/nx, v = j/nz, z = 0.012 - v*0.112, a = (1 - u)*Math.PI, t = 0.5 - z/(2*L), w = 0.0385 + 0.013*Math.sin(Math.PI*Math.min(1, t*0.9 + 0.12)) - 0.018*v**4, h = 0.052*(1 - 0.55*v**2.2); p.push(Math.cos(a)*w, 0.008 + Math.sin(a)**0.75*h, z); uv.push(u*0.13, v*0.11); c.push(1, 1, 1); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j*(nx + 1) + i; idx.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
      q.add(dark, rbox(0.070, 0.002, 0.100, { r: 0.0008, s: 1 }), { p: [0, 0.0190, -0.046], c: 0.35 });
      const cover = kit.geometry(p, null, uv, idx), P = cover.attributes.position, NN = cover.attributes.normal; q.add(foam2, cover, {});
      for (let j = 2; j < 10; j += 3) for (let i = 4 + (j % 2 ? 1 : 0); i <= 14; i += 3) { const k = j*(nx + 1) + i, n = new THREE.Vector3(NN.getX(k), NN.getY(k), NN.getZ(k)); const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n.y < 0 ? n.negate() : n)); q.add(dark, cyl(0.0042, 0.0042, 0.0012, { seg: 10 }), { p: [P.getX(k), P.getY(k) - 0.0002, P.getZ(k)], r: [e.x, e.y, e.z], c: 0.5 }); }
      q.build(g, { name: 'slipper' });
    });
  }

  /* ------------------------------------------------------------ 형광등 */
  const tubeMat = kit.keep(new THREE.MeshStandardMaterial({ color: 0xdfe5da, roughness: 0.4, emissive: 0xeaf6e6, emissiveIntensity: 2.6 }));
  {
    const b = kit.batch(), [x, y, z] = TUBE, L = 0.68; b.add(white, rbox(L, 0.052, 0.046, { r: 0.006, s: 2 }), { p: [x, y + 0.016, N + 0.030], c: 0.9 });
    for (const s of [-1, 1]) { b.add(white, rbox(0.034, 0.060, 0.074, { r: 0.014, s: 4 }), { p: [x + s*(L/2 - 0.012), y, N + 0.056], c: 0.72 }); b.add(rusty, cyl(0.022, 0.022, 0.012, { seg: 18 }), { p: [x + s*(L/2 - 0.036) + 0.006, y, z], r: [0, 0, HP], c: 0.7 }); } b.build(group, { name: 'tube_base', cast: false });
    const m = new THREE.Mesh(cyl(0.0185, 0.0185, L - 0.07, { seg: 20 }), tubeMat); m.position.set(x + (L - 0.07)/2, y, z); m.rotation.z = HP; group.add(m);
  }
  const COLORS = [0, 0xeef8e4, 0xeaf6de, 0xe4f4d2, 0xdcf0c4, 0xffd0a8], POWER = [0, 2.95, 2.85, 2.6, 2.35, 2.2];
  const lamp = new THREE.PointLight(COLORS[1], POWER[1], 7, 1.15); lamp.position.set(4.62, 1.93, N + 0.36); lamp.castShadow = true; group.add(lamp); lights.push(lamp);

  /* ------------------------------------------------------------ 거울 */
  // 김 서림(R), 물기 어린 윤곽(G), 손으로 닦인 자리(B)
  const mask = (hands) => kit.canvas(kit.low ? 256 : 512, kit.low ? 306 : 612, (g, w, h) => {
    const k = w/512; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
    const edge = (x0, y0, x1, y1, a) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, `rgba(255,0,0,${a})`); q.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); };
    edge(0, 0, w*0.16, 0, 1); edge(w, 0, w*0.86, 0, 0.8); edge(0, 0, 0, h*0.24, 0.9); edge(0, h, 0, h*0.80, 1);
    // 위에서 흘러내린 물줄기
    for (let i = 0; i < 26; i++) { const x = ran(0.10, 0.75)*w, l = ran(0.03, 0.22)*h; g.strokeStyle = `rgba(0,${Math.round(ran(40, 130))},120,1)`; g.lineWidth = ran(1, 2.6)*k; g.beginPath(); g.moveTo(x, ran(0, 0.10)*h); g.lineTo(x + ran(-3, 3)*k, h*0.08 + l); g.stroke(); }
    for (const [cx, cy, sc, rot, a] of hands) {
      g.save(); g.translate(cx*w, cy*h); g.rotate(rot); g.scale(sc*k, sc*k); g.lineCap = 'round';
      const pads = []; // 손바닥, 손가락 마디 [x, y, rx, ry, 각도]
      for (const [fx, fy, ang, len] of [[-25, -10, -0.20, 84], [-8, -18, -0.05, 100], [11, -16, 0.08, 92], [28, -4, 0.24, 68]]) for (const [t, r, l] of [[0.30, 8.6, 0.24], [0.68, 8.0, 0.15], [0.96, 7.8, 0.15]]) pads.push([fx + Math.sin(ang)*len*t, fy - Math.cos(ang)*len*t, r, len*l, ang]);
      for (const [t, r, l] of [[0.30, 10, 22], [0.98, 9, 15]]) pads.push([-34 - 38*t, 24 - 30*t, r, l, -0.92]);
      const palm = () => { g.beginPath(); g.moveTo(-34, 4); g.bezierCurveTo(-20, -8, 22, -8, 36, 4); g.bezierCurveTo(42, 26, 34, 58, 18, 64); g.bezierCurveTo(2, 70, -20, 62, -30, 44); g.bezierCurveTo(-36, 32, -38, 16, -34, 4); };
      const ink = (path, r) => { path(); g.fillStyle = `rgba(0,${Math.round(26*a)},${Math.round(255*a)},1)`; g.fill(); for (const [lw, k2] of [[5, 0.22], [2, 0.75]]) { path(); g.lineWidth = lw; g.strokeStyle = `rgba(0,${Math.round(255*k2*a)},0,1)`; g.stroke(); } };
      ink(palm); for (const [x, y, rx, ry, an] of pads) ink(() => { g.beginPath(); g.ellipse(x, y, rx, ry, an, 0, 7); });
      g.strokeStyle = `rgba(0,${Math.round(110*a)},0,1)`; g.lineWidth = 1.6; for (const q of [[-30, 16, -4, 26, 6, 54], [-28, 6, 4, 14, 32, 12], [-10, 30, 10, 28, 34, 26]]) { g.beginPath(); g.moveTo(q[0], q[1]); g.quadraticCurveTo(q[2], q[3], q[4], q[5]); g.stroke(); }
      for (let i = 0; i < 9; i++) { const x = ran(-34, 34), l = ran(30, 150); g.strokeStyle = `rgba(0,${Math.round(ran(60, 170)*a)},${Math.round(160*a)},1)`; g.lineWidth = ran(1.4, 3.4); g.beginPath(); g.moveTo(x, ran(30, 60)); g.lineTo(x + ran(-3, 3), 60 + l); g.stroke(); }
      g.restore();
    }
  }, { srgb: false });
  const MASKS = [mask([[0.655, 0.50, 1.0, 0.03, 1]]), mask([[0.655, 0.50, 1.0, 0.03, 1], [0.36, 0.62, 0.94, -0.35, 0.8]]), mask([[0.655, 0.50, 1.0, 0.03, 1], [0.36, 0.62, 0.94, -0.35, 0.9], [0.30, 0.27, 1.0, 0.4, 0.8], [0.80, 0.24, 0.9, 0.2, 0.7], [0.56, 0.80, 1.05, -0.1, 0.8], [0.84, 0.72, 0.8, 0.5, 0.7]])];
  const uMask = { value: MASKS[0] }, uRefl = { value: null }, uFog = { value: 0 }, uShow = { value: 1 };
  const size = kit.low ? [256, 304] : kit.high ? [640, 768] : [416, 496];
  const target = kit.keep(new THREE.WebGLRenderTarget(size[0], size[1], { type: THREE.HalfFloatType, samples: kit.low ? 0 : 4, depthBuffer: true })); uRefl.value = target.texture;
  const glass = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, envMapIntensity: 0.4 })), {
    head: 'varying vec2 vMU; uniform sampler2D uMask, uRefl; uniform float uFog, uShow; float mFog, mRot, mWet; vec3 mSee;', vhead: 'varying vec2 vMU;', vbody: 'vMU = uv;', uniforms: { uMask, uRefl, uFog, uShow }, bump: false,
    color: /* glsl */`
      vec3 mk = texture2D(uMask, vMU).rgb; float mn = k2.r*0.22 + k3.g*0.24 + k4.b*0.22 + texture2D(uKNoise, ku*41.0).r*0.16 + texture2D(uKNoise, ku.yx*97.0).g*0.16;
      mFog = smoothstep(0.34, 0.92, mk.r*1.15 + (mn - 0.5)*1.5 + uFog*0.40); mFog = max(mFog, (0.02 + 0.55*uFog)*(0.6 + 0.8*k3.r)); mFog *= 1.0 - mk.b*0.92; mWet = mk.g;
      // 뒷면 은이 벗겨져 검게 죽은 자리
      float rx = smoothstep(0.40, 0.95, vMU.x)*smoothstep(0.62, 0.95, vMU.y), ry = smoothstep(0.70, 1.0, vMU.x)*smoothstep(0.42, 0.10, vMU.y); mRot = smoothstep(0.46, 0.66, max(rx, ry)*0.80 + (k2.g - 0.5)*0.9 + (k3.r - 0.5)*0.6 + uAge*0.12)*0.85; mRot = max(mRot, smoothstep(0.76, 0.84, k4.r*0.6 + k3.a*0.4)*0.6);
      vec2 off = (k4.rg - 0.5)*0.004*mFog; mSee = texture2D(uRefl, vec2(1.0 - vMU.x, vMU.y) + off).rgb*vec3(0.60, 0.66, 0.63)*uShow;
      diffuseColor.rgb = vec3(0.125, 0.135, 0.128)*mFog*(0.15 + 1.7*mn)*(1.0 - 0.8*mRot) + vec3(0.20, 0.23, 0.21)*mWet + vec3(0.012);`,
    rough: 'roughnessFactor = max(0.12, mix(0.13, 0.95, smoothstep(0.0, 0.6, mFog)) - mWet*0.2);', emissive: 'totalEmissiveRadiance += mSee*(1.0 - mFog*0.90)*(1.0 - mRot*0.93)*(1.0 - 0.4*mWet);',
  });
  const mirror = sub('mirror'); mirror.position.set(MIRROR.x, MIRROR.y, MIRROR.z);
  const plane = new THREE.Mesh(sheet(MIRROR.w, MIRROR.h, { nx: 1, ny: 1, uvRect: [0, 0, 1, 1] }), glass); plane.name = 'mirror_glass'; plane.receiveShadow = true; mirror.add(plane);
  {
    const b = kit.batch(), edge = kit.aged(null, { color: 0x4c5450, roughness: 0.35, metalness: 0.4, grime: 0.8, grimeColor: 0x5a4430 }); b.add(edge, rbox(MIRROR.w + 0.003, MIRROR.h + 0.003, 0.0055, { r: 0.001, s: 1 }), { p: [0, 0, -0.0034], c: 0.7 });
    for (const [x, y] of [[-0.21, 1], [0.24, 1], [-0.21, -1], [0.24, -1]]) b.add(rusty, rbox(0.042, 0.015, 0.012, { r: 0.003 }), { p: [x, y*(MIRROR.h/2 + 0.001), 0.0005], c: 0.6 }); b.build(mirror, { name: 'mirror_back' });
  }
  // 5회차의 실루엣. 거울 안에서만 켠다
  const figure = sub('mirror_figure'); figure.visible = false;
  {
    const skin = kit.keep(new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, envMapIntensity: 0.1 })), R = (a, c, y, z = 0, x = 0) => oval(a, c, y, { n: 2.3, cx: x, cz: z, seg: 24 }), b = kit.batch(), v = kit.patch(skin, { bump: false });
    b.add(v, loft([R(0.13, 0.10, 0.78), R(0.17, 0.115, 0.92), R(0.150, 0.10, 1.06), R(0.165, 0.105, 1.20), R(0.200, 0.112, 1.34), R(0.205, 0.100, 1.41), R(0.150, 0.078, 1.465), R(0.066, 0.060, 1.500), R(0.054, 0.056, 1.545, 0.008), R(0.062, 0.074, 1.570, 0.014), R(0.074, 0.090, 1.620, 0.012), R(0.079, 0.098, 1.675, 0.006), R(0.076, 0.096, 1.725), R(0.056, 0.074, 1.765), R(0.018, 0.024, 1.782)], { closeStart: true, closeEnd: true }));
    for (const s of [-1, 1]) { b.add(v, pipe(curve([[s*0.185, 1.395, 0], [s*0.235, 1.30, -0.005], [s*0.250, 1.08, -0.01], [s*0.245, 0.86, 0.03], [s*0.240, 0.74, 0.045]], 16), (t) => 0.050 - 0.020*t, { rad: 12 })); b.add(v, pipe([[s*0.085, 0.84, 0], [s*0.095, 0.45, 0.01], [s*0.095, 0.05, -0.01]], (t) => 0.080 - 0.030*t, { rad: 12 })); b.add(v, rbox(0.09, 0.06, 0.24, { r: 0.02 }), { p: [s*0.095, 0.03, 0.04] }); }
    b.build(figure, { cast: false, receive: false, name: 'mirror_figure' });
  }

  let loop = 1;
  { // 거울 면을 창으로 보고, 거울 너머에서 방을 되비추는 시점으로 한 번 더 그린다. 해상도를 거울에만 쓰도록 절두체를 거울 크기에 맞춘다.
    const cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = false; cam.matrixWorldAutoUpdate = false;
    const eye = new THREE.Vector3(), pose = new THREE.Matrix4(), turn = new THREE.Matrix4().makeRotationY(Math.PI), at = new THREE.Vector3(), hidden = []; let busy = false, tick = 0, refs = null, fresh = false;
    plane.onBeforeRender = (renderer, scene, camera) => {
      if (busy || !camera.isPerspectiveCamera) return; tick++; if (kit.low && fresh && tick % 2) return;
      eye.setFromMatrixPosition(camera.matrixWorld); at.copy(eye); plane.worldToLocal(eye); if (eye.z < 0.02) return;
      refs ??= ['viewmodel', 'dust'].map((n) => scene.getObjectByName(n)).filter(Boolean); // 플레이어의 손과 눈앞의 먼지는 비치지 않는다
      const near = eye.z + 0.012, k = near/eye.z, w = MIRROR.w/2, h = MIRROR.h/2;
      cam.projectionMatrix.makePerspective((-w + eye.x)*k, (w + eye.x)*k, (h - eye.y)*k, (-h - eye.y)*k, near, near + 9); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      pose.makeTranslation(eye.x, eye.y, -eye.z).multiply(turn); cam.matrixWorld.multiplyMatrices(plane.matrixWorld, pose); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.layers.mask = camera.layers.mask;
      busy = true; hidden.length = 0; for (const o of [...refs, mirror]) if (o.visible) { o.visible = false; hidden.push(o); }
      if (loop === 5) { figure.visible = true; figure.position.set(at.x, at.y - 1.60, at.z); figure.rotation.y = Math.atan2(MIRROR.x - at.x, MIRROR.z - at.z); }
      const keepTarget = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate, clear = renderer.autoClear;
      renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
      try { renderer.setRenderTarget(target); renderer.autoClear = false; renderer.clear(); renderer.render(scene, cam); fresh = true; } finally {
        renderer.setRenderTarget(keepTarget); renderer.autoClear = clear; renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = need; figure.visible = false; for (const o of hidden) o.visible = true; busy = false;
      }
    };
  }

  /* ------------------------------------------------------------ 회차별 변화 */
  const stages = {};
  { // 3회차부터 벽을 타고 내려온 검은 물, 5회차에는 온 벽에
    const seep = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ color: 0x080705, roughness: 0.10, transparent: true, depthWrite: false })), { color: 'float sv = texture2D(uKNoise, vec2(ku.x*2.3, ku.y*0.10)).r*0.5 + texture2D(uKNoise, vec2(ku.x*9.0, ku.y*0.22)).g*0.5; float top = smoothstep(2.4 - uAge*2.3, 2.4, ku.y + (k3.r - 0.5)*0.3); diffuseColor.a = smoothstep(0.60 - uAge*0.13, 0.66 - uAge*0.10, sv + top*0.10)*top*0.86;', bump: false });
    const g = sub('loop_3'), b = kit.batch(); b.add(seep, kit.wallPanel({ axis: 'z', at: N + 0.0075, n: 1, u: [W, E], y: [0, 2.35] })); b.add(seep, kit.wallPanel({ axis: 'x', at: E - 0.0015, n: -1, u: [N, S], y: [0, 2.35] })); b.add(seep, kit.wallPanel({ axis: 'z', at: S - 0.0015, n: -1, u: [W, E], y: [0, 2.35], holes: [[4.93, 0, 5.615, 2.035]] })); b.build(g, { cast: false, name: 'seep' }).forEach((m) => { m.renderOrder = 2; }); stages[3] = g;
  }
  // 슬리퍼 [x, z, 방향(도, 0 = 발끝이 북쪽)] 과 대야. 회차가 갈수록 슬리퍼가 거울 앞으로 다가선다
  const SLIP = { 1: [[5.250, -7.060, -30], [5.400, -6.960, -36]], 2: [[4.99, -6.95, 150], [5.13, -6.90, 158]], 3: [[5.02, -7.02, 30], [5.16, -7.05, 24]], 4: [[4.74, -6.97, 3], [4.87, -6.97, -3]], 5: [[4.755, -7.080, 2], [4.870, -7.080, -2]] };
  const TUB = { 1: [6.045, -7.40, 0], 2: [6.045, -7.40, 0.5], 3: [5.86, -7.42, 1], 4: [5.95, -6.50, 1.4], 5: [5.28, -7.42, 2] }, tubBox = kit.box3(0, 0, 0, 0, 0, 0); colliders.push(tubBox);

  let time = 0, blink = 0, next = 6, dead = 0;
  return {
    id: 'bath', group, colliders, interactables, lights, hideSpots,
    setLoop(n) {
      n = Math.max(1, Math.min(5, n)); loop = n; kit.age.value = (n - 1)*0.24; for (const [k, g] of Object.entries(stages)) g.visible = n >= Number(k);
      SLIP[n].forEach(([x, z, a], k) => { slippers[k].position.set(x, 0.004, z); slippers[k].rotation.y = a*Math.PI/180; slippers[k].scale.setScalar(1.08); });
      const [x, z, r] = TUB[n]; basin.position.set(x, 0.004, z); basin.rotation.y = r; basin.scale.setScalar(1.16); tubBox.min.set(x - 0.15, 0, z - 0.15); tubBox.max.set(x + 0.15, 0.13, z + 0.15);
      mirror.rotation.z = [0, -0.014, -0.022, -0.040, -0.062, -0.085][n]; sink.rotation.z = [0, 0, 0, 0.010, 0.020, 0.034][n]; uFog.value = [0, 0, 0.06, 0.16, 0.26, 0.10][n]; uMask.value = MASKS[n < 3 ? 0 : n < 5 ? 1 : 2];
      lamp.color.set(COLORS[n]); tubeMat.emissive.set(n >= 5 ? 0xffc79a : 0xeaf6e6); lamp.shadow.needsUpdate = true;
    },
    update(dt) {
      if (!group.visible) return; time += dt; const calm = !!state.settings?.reduceFlicker;
      // 수명이 다한 형광등: 잔떨림, 회차가 갈수록 잦은 깜빡임
      if (!calm && (next -= dt) <= 0) { blink = ran(0.15, 0.5) + loop*0.08; next = ran(7, 18)/(0.5 + loop*0.5); if (loop >= 4 && rnd() < 0.35) dead = ran(0.3, 0.9); }
      blink = Math.max(0, blink - dt); dead = Math.max(0, dead - dt);
      const k = calm ? 1 : dead > 0 ? 0.12 : blink > 0 ? (Math.sin(time*61)*Math.sin(time*23) > -0.1 ? 1 : 0.35) : 1 - 0.03*Math.abs(Math.sin(time*31)); lamp.intensity = POWER[loop]*k; uLamp.value = k*POWER[loop]/POWER[1]; tubeMat.emissiveIntensity = 2.6*k;
    },
    dispose() { plane.onBeforeRender = () => {}; kit.dispose(group); },
  };
}
