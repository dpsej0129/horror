// 욕실 (목표 이미지 9). 거울에는 방이 비치지만 플레이어는 비치지 않는다. 5회차에만 어두운 실루엣이 선다.
import { createKit } from './s3-kit.js';

// 목표 이미지의 타일 격자에서 카메라와 벽의 자리를 거꾸로 셈해 맞춘 치수다. 타일 한 변 G, 안쪽의 낮은 반자 H.
// 남쪽은 방의 끝(-5.7)이 아니라 배관벽(S)이고, 동쪽 안은 한 번 더 튀어나온다(x > SX 에서 S2). 동쪽은 골격의 창을 덮는다.
const N = -7.7, S = -6.14, S2 = -6.497, SX = 5.020, W = 4.1, E = 6.24, END = -5.7, G = 0.1418, H = 1.990, HX = 4.46, OY = 0.0353;
const SINK = { x: 4.765, y: 0.685, w: 0.60, d: 0.50 };
const MIRROR = { x: 4.746, y: 1.237, w: 0.580, h: 0.722, z: N + 0.028 };
const TUBE = [4.730, 1.768, N + 0.080];

export function createRoom(ctx) {
  const { THREE, materials, events, state } = ctx;
  const kit = createKit(ctx, { seed: 9, beyond: 'lw.x > 6.3' }), { rbox, lathe, cyl, ball, bend, curve, pipe, sheet, loft, oval, rnd, ran } = kit;
  const group = new THREE.Group(); group.name = 'room_bath';
  const colliders = [], interactables = [], lights = [], hideSpots = [];
  const HP = Math.PI/2, sub = (name, parent = group) => { const g = new THREE.Group(); g.name = name; parent.add(g); return g; };

  /* ------------------------------------------------------------ 재질 */
  const A = [0.215, 0.305, 0.236], B = [0.172, 0.252, 0.192];
  const wallTile = (opt) => kit.tile({ extra: 'float dc = ka.z > 0.5 ? kp.x - 4.1 : kp.z + 7.7; diffuseColor.rgb *= 1.0 - 0.80*(1.0 - smoothstep(0.005, 0.013, dc)); diffuseColor.rgb *= 1.0 - (ka.z > 0.5 ? 0.34 : 0.06 + 0.24*smoothstep(0.45, 0.95, kp.y))*smoothstep(4.95, 5.35, kp.x) - 0.20*smoothstep(1.50, 1.85, kp.y)*(1.0 - smoothstep(4.95, 5.35, kp.x)); diffuseColor.rgb *= 1.0 - 0.80*smoothstep(1.15, 1.80, kp.y + (k2.b - 0.5)*0.12)*smoothstep(5.05, 5.55, kp.x); diffuseColor.rgb *= 1.0 + 0.34*(1.0 - smoothstep(4.15, 4.62, kp.x))*step(0.5, kn.z);', size: G, a: A, b: B, jag: 0.12, cloud: 0.35, grout: [0.135, 0.122, 0.095], gap: 0.0019, crack: 0.20, gone: 0.0, streak: 0.14, low: 0.45, roughness: 0.30, ...opt });
  const uLamp = { value: 1 };
  const LIT = 'vec2(4.75, 1.90) - kp.xy'; // 벽 위에서 형광등이 있는 쪽
  const tileN = wallTile({ bevel: LIT, coarse: 0.8, crack: '(kp.x < 4.56 ? 0.62 : 0.14)', patches: [[4.216, 1.364, 0.030, 0.036], [4.268, 0.896, 0.036, 0.050], [4.124, 0.712, 0.040, 0.034], [4.296, 0.462, 0.076, 0.066], [4.358, 1.660, 0.024, 0.030], [4.222, 1.520, 0.024, 0.024], [5.586, 0.688, 0.018, 0.022]] });
  const tileE = wallTile({ a: A.map((v) => v*0.96), b: B.map((v) => v*0.96), bevel: 'vec2(-7.62, 1.9) - kp.zy', grout: [0.070, 0.066, 0.048], edge: 0.6, crack: 0.12, roughness: 0.62, extraRough: 'roughnessFactor = max(roughnessFactor, 0.72);', head: 'uniform float uLamp;', uniforms: { uLamp },
    // 맞은편 형광등이 젖은 타일에 맺힌 작은 빛과, 긁힌 자국에 번진 잔빛
    emissive: `{ vec3 wn = normalize((vec4(normalize(mix(normal, nonPerturbedNormal, 0.55)), 0.0)*viewMatrix).xyz), vd = normalize(kp - cameraPosition), rw = reflect(vd, wn); vec3 ld = normalize(vec3(4.78, 1.80, -7.62) - kp); float g0 = max(dot(rw, ld), 0.0), web = 1.0 - smoothstep(0.0, 0.022, abs(k3.a*0.45 + k4.r*0.55 - 0.5));
      totalEmissiveRadiance += vec3(0.90, 1.0, 0.92)*(pow(g0, 2600.0)*1.4 + pow(g0, 300.0)*(0.04 + 0.45*web) + pow(g0, 70.0)*web*0.30*smoothstep(0.45, 0.62, k2.b*0.5 + k3.r*0.5) + pow(g0, 60.0)*0.020)*(1.0 - gr)*uLamp; }`, patches: [[-6.590, 1.290, 0.034, 0.022], [-6.560, 1.085, 0.030, 0.010]] }), tileW = wallTile({ bevel: 'vec2(-7.6, 1.9) - kp.zy', edge: 0.35, a: A.map((v) => v*1.42), b: B.map((v) => v*1.42), roughness: 0.34, crack: 0.10, patches: [[-7.300, 1.216, 0.026, 0.036], [-7.40, 0.42, 0.03, 0.03]] }), tileS = wallTile({ bevel: LIT, edge: 0.5, crack: 0.10, roughness: 0.46, patches: [[5.95, 0.62, 0.05, 0.04]] });
  const floorTile = kit.tile({ uniforms: { uLamp }, head: 'uniform float uLamp;', size: G/3, a: [0.265, 0.365, 0.285], b: [0.200, 0.285, 0.222], grout: [0.066, 0.064, 0.047], gap: 0.0016, crack: 0.05, gone: 0.0, wet: 1, streak: 0, low: 0, roughness: 0.30,
    extra: /* glsl */`
      float rim = min(min(kp.x - ${W.toFixed(2)}, ${E.toFixed(2)} - kp.x), min(kp.z - (${N.toFixed(2)}), (kp.x > ${SX.toFixed(3)} ? ${S2.toFixed(3)} : ${S.toFixed(3)}) - kp.z)); float soil = smoothstep(0.30, 0.0, rim + (k3.r - 0.5)*0.30 + (k2.g - 0.5)*0.20);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.050, 0.034, 0.018)*(0.4 + k4.g), soil*0.80); { vec2 us = (kp.xz - vec2(4.72, -7.50))/vec2(0.52, 0.50); diffuseColor.rgb *= 1.0 - 0.60*exp(-dot(us, us)*1.1); }
      float rd = length((kp.xz - vec2(5.47, -7.38))*vec2(0.8, 1.0)) + (k3.g - 0.5)*0.16 + (k4.r - 0.5)*0.07; float rust = 1.0 - smoothstep(0.09, 0.30 + uAge*0.25, rd); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.130, 0.062, 0.022)*(0.4 + k3.a), rust*0.60);
      float film = smoothstep(0.42, 0.52, k2.g*0.55 + k3.b*0.30 + k4.a*0.15 + 0.10*uAge); kH += film*((k3.r - 0.5)*0.0024 + (k4.g - 0.5)*0.0010) + film*0.0009*(1.0 - gr);`,
    extraRough: 'roughnessFactor = mix(roughnessFactor + 0.16, 0.075, film*(1.0 - soil*0.6));',
    // 물기에 번진 빛. 맞은편 벽에서 되비친 형광등 빛을 가상의 광원 하나로 대신한다
    emissive: `{ vec3 lp = (viewMatrix*vec4(8.31, 2.22, -7.73, 1.0)).xyz + vViewPosition; float g = pow(max(dot(reflect(-normalize(vViewPosition), normalize(mix(normal, nonPerturbedNormal, 0.72) + 0.030*(k3.rgb - 0.5))), normalize(lp)), 0.0), 230.0);
      float web = 1.0 - smoothstep(0.0, 0.017, abs(k3.a*0.82 + k4.r*0.18 - 0.5)), web2 = 1.0 - smoothstep(0.0, 0.018, abs(k3.b*0.62 + k4.b*0.38 - 0.52)), pool = smoothstep(0.42, 0.60, k2.g*0.45 + k3.g*0.55), tl = 0.25 + 1.1*fract(sin(dot(tid, vec2(41.3, 17.7)))*917.3), sm = 0.55 + 0.9*texture2D(uKNoise, ku*vec2(17.0, 5.0)).g;
      totalEmissiveRadiance += vec3(0.80, 0.95, 0.84)*(g*(0.05 + 0.80*pool*tl*sm*smoothstep(0.001, 0.008, ed) + 1.2*web*(0.35 + pool) + 0.9*web2*pool) + pow(g, 0.30)*max(web, web2*0.6)*0.22)*(1.0 - soil)*(1.0 - 0.9*gr)*0.46*uLamp; }` });
  const ceramic = kit.aged(null, { color: 0xc9c7bc, roughness: 0.16, grime: 0.30, grimeColor: 0xb4aa8e, spots: 0.18, extra: /* glsl */`
      { vec2 t0 = abs(kp.xz - vec2(-0.184, 0.086)) - vec2(0.064, 0.026), t1 = abs(kp.xz - vec2(0.212, 0.086)) - vec2(0.046, 0.026); float td0 = min(length(max(t0, 0.0)), length(max(t1, 0.0))) - 0.016, tray = (1.0 - smoothstep(-0.008, 0.008, td0))*step(-0.004, kp.y); // 꼭지 양옆의 오목한 비누 자리
        kH -= tray*0.0030; diffuseColor.rgb *= 1.0 - 0.08*tray; { float lipT = exp(-abs(td0)/0.007)*step(-0.004, kp.y); diffuseColor.rgb *= 1.0 + lipT*(td0 > 0.0 ? 0.0 : -0.16); } { vec2 fs = (kp.xz - vec2(0.012, 0.176))*vec2(1.0, 1.5); diffuseColor.rgb *= 1.0 - 0.50*exp(-dot(fs, fs)/0.0028)*smoothstep(0.004, -0.012, kp.y); } diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.17, 0.06), tray*smoothstep(0.52, 0.70, k3.g*0.5 + k4.b*0.5)*0.45*step(kp.x, 0.0)); }
      { float sk = smoothstep(-0.012, -0.030, kp.y)*step(0.5, 1.0 - kn.y*0.9); float outw = sk*smoothstep(0.10, -0.02, kn.y); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.96, 1.04, 0.86)*mix(1.02, 0.20, smoothstep(-0.03, -0.15, kp.y)), outw); }
      { vec2 sp = kp.xz - vec2(-0.018, 0.258); float ry = smoothstep(0.02, -0.12, kp.y); float dr = length(sp) + (k3.r - 0.5)*0.05; float st = (1.0 - smoothstep(0.02, 0.10, dr))*ry; st = max(st, smoothstep(0.50, 0.66, texture2D(uKNoise, vec2(kp.x*24.0, kp.y*1.6)).r*0.75 + k4.g*0.25)*(1.0 - smoothstep(-0.02, 0.0, kp.y))*(1.0 - smoothstep(0.24, 0.40, kp.z))*0.20*smoothstep(0.35, 0.65, k2.a + 0.1));
        st = max(st, (1.0 - smoothstep(0.0, 0.05, min(length(kp.xz - vec2(-0.056, 0.068)), length(kp.xz - vec2(0.076, 0.068))) - 0.018 + (k4.r - 0.5)*0.03))*0.8*step(-0.01, kp.y)); diffuseColor.rgb *= mix(vec3(1.0), vec3(0.52, 0.34, 0.17), clamp(st*(0.75 + uAge*0.5), 0.0, 1.0)); }` });
  const metalEnv = { light: [4.80, 1.80, N + 0.20], below: [0.085, 0.092, 0.075], side: [0.070, 0.088, 0.070], above: [0.26, 0.29, 0.25], wall: [0.05, 0.06, 0.048], lampColor: [0.95, 1, 0.9], sharp: 90 };
  const chrome = kit.shiny(0xb8bdb8, { ...metalEnv, grime: 0.50, grimeColor: 0x6e4a2c });
  const hoseMetal = kit.shiny(0xa79a86, { ...metalEnv, grime: 0.55, grimeColor: 0x6a4a30, sharp: 30, ribs: 0.0105 });
  const rusty = kit.aged(null, { color: 0x8a7f70, metalness: 0.35, roughness: 0.48, grime: 0.9, grimeColor: 0x7a4a28, chip: { color: 0x55301a, amount: 0.36, edge: 0.12, rough: 0.95 } });
  const white = kit.aged(null, { color: 0xbdb6a2, roughness: 0.42, grime: 0.5, grimeColor: 0x9c8a62, runs: 0.2, chip: { color: 0x5c5040, amount: 0.12, edge: 0.10 } });
  const acrylic = kit.aged(null, { color: 0xd2d1c4, roughness: 0.08, metalness: 0.15, grime: 0.6, grimeColor: 0x8a6c48 });
  const dark = kit.aged(null, { color: 0x1b1a17, roughness: 0.75, grime: 0.2 });
  const tub = kit.aged(null, { color: 0x76776d, roughness: 0.46, grime: 0.7, grimeColor: 0x7e6e50, spots: 0.2 });
  const foam = kit.aged(null, { color: 0xa3a890, roughness: 0.72, grime: 0.7, grimeColor: 0x6c5f42, spots: 0.3 });

  const foam2 = kit.aged(null, { color: 0xa3a890, roughness: 0.72, grime: 0.7, grimeColor: 0x6c5f42, spots: 0.3, side: THREE.DoubleSide });

  /* ------------------------------------------------------------ 벽, 바닥, 천장 */
  const y1 = 2.396, step = sub('step'), flat = sub('mirror_wall'); step.userData.live = true; // 거울에 비출 때 숨기므로 합치지 않는다
  {
    const b = kit.batch(), e = 0.006, uz = (u, y) => [u - N, y + OY], ux = (u, y) => [u - W, y + OY];
    b.add(tileN, kit.wallPanel({ axis: 'z', at: N + e, n: 1, u: [W, E], y: [0, y1], uv: ux }));
    b.add(tileE, kit.wallPanel({ axis: 'x', at: E, n: -1, u: [N, S2], y: [0, H], uv: (u, y) => [u - N + 0.0334, y + OY] }));
    b.add(tileW, kit.wallPanel({ axis: 'x', at: W + e, n: 1, u: [N, S], y: [0, y1], holes: [[-7.16, 0, -6.24, 2.06]], uv: uz }));
    b.add(tileS, kit.wallPanel({ axis: 'z', at: S, n: -1, u: [W, SX], y: [0, y1], uv: ux }));
    { const g = sheet(E - W, S - N, { nx: 1, ny: 1 }); b.add(floorTile, g, { p: [(E + W)/2, 0.004, (S + N)/2], r: [-HP, 0, 0] }); }
    const ceil = kit.patch(materials.variant('ceilingHall'), { color: 'diffuseColor.rgb *= vec3(0.40, 0.50, 0.46)*(0.92 + 0.16*k2.g); diffuseColor.rgb *= 1.0 - 0.22*smoothstep(0.48, 0.72, k1.r*0.4 + k2.b*0.35 + k3.g*0.25 + uAge*0.12);' });
    b.add(ceil, sheet(HX - W, S - N, { nx: 1, ny: 1 }), { p: [(HX + W)/2, y1, (S + N)/2], r: [HP, 0, 0] }); b.add(ceil, sheet(E - HX, S - N, { nx: 1, ny: 1 }), { p: [(E + HX)/2, H, (S + N)/2], r: [HP, 0, 0] }); b.add(ceil, sheet(S - N, y1 - H, { nx: 1, ny: 1 }), { p: [HX, (y1 + H)/2, (S + N)/2], r: [0, -HP, 0], c: 1.6 }); // 문 앞은 높고 안쪽은 낮은 반자
    const trim = kit.aged(null, { color: 0x3a3128, roughness: 0.6, grime: 0.6 }), prof = [[0, H - 0.030], [0.010, H - 0.029], [0.013, H - 0.020], [0.022, H - 0.010], [0.025, H]];
    b.add(trim, kit.mould(prof, HX, E, N + e)); b.add(trim, kit.mould(prof, N, S2, 0), { p: [E, 0, 0], r: [0, -HP, 0] }); b.add(trim, kit.mould(prof, -E, -SX, 0), { p: [0, 0, S2], r: [0, Math.PI, 0] });
    b.build(group, { cast: false, name: 'bath_walls' });
    // 튀어나온 배관 벽. 목표 이미지의 거울에는 문 옆으로 곧은 타일 벽이 비치므로, 거울을 그릴 때만 곧은 벽(flat)으로 바꾼다
    const t = kit.batch(), side = wallTile({ bevel: 'vec2(-7.6, 1.9) - kp.zy', a: A.map((v) => v*1.45), b: B.map((v) => v*1.45), crack: 0.06, roughness: 0.46 }); t.add(tileS, kit.wallPanel({ axis: 'z', at: S2, n: -1, u: [SX, E], y: [0, H], uv: ux })); t.add(side, kit.wallPanel({ axis: 'x', at: SX, n: -1, u: [S2, S], y: [0, H], uv: uz })); t.build(step, { cast: false, name: 'step_wall' });
    const f = kit.batch(); f.add(tileS, kit.wallPanel({ axis: 'z', at: S, n: -1, u: [SX, E], y: [0, y1], uv: ux })); f.add(tileE, kit.wallPanel({ axis: 'x', at: E, n: -1, u: [S2, S], y: [0, H], uv: (u, y) => [u - N + 0.0334, y + OY] })); f.build(flat, { cast: false, receive: false, name: 'flat_wall' }); flat.visible = false; colliders.push(kit.box3(W, 0, S, 6.3, 2.4, END), kit.box3(SX, 0, S2, 6.3, 2.4, S));
  }

  { // 골격의 문틀을 덮는 낡은 철제 문틀
    const b = kit.batch(), iron = kit.aged(null, { color: 0x87837a, roughness: 0.6, grime: 0.7, grimeColor: 0x6a5038, runs: 0.3, runColor: 0x5a3216, chip: { color: 0x4a2812, amount: 0.16, edge: 0.14, rough: 0.95 }, extra: 'float ru = smoothstep(0.62, 0.25, kp.y + (k3.r - 0.5)*0.7 + (k4.g - 0.5)*0.25); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.075, 0.032, 0.012)*(0.5 + k4.r), ru*smoothstep(0.40, 0.62, k3.g*0.5 + k4.b*0.5 + ru*0.12)*0.9);' });
    b.add(tileW, kit.wallPanel({ axis: 'x', at: W + 0.032, n: 1, u: [-7.262, -7.196], y: [0, 2.045], uv: (u, y) => [u - N, y + OY] })); b.add(tileW, kit.wallPanel({ axis: 'z', at: -7.262, n: -1, u: [W, W + 0.032], y: [0, 2.045], uv: (u, y) => [u - W, y + OY] }));
    b.add(iron, rbox(0.044, 2.150, 0.046, { r: 0.005 }), { p: [W + 0.020, 1.075, -7.175] }); b.add(iron, rbox(0.044, 2.150, 0.104, { r: 0.006 }), { p: [W + 0.020, 1.075, -6.204] }); b.add(iron, rbox(0.045, 0.104, 1.096, { r: 0.006 }), { p: [W + 0.020, 2.098, -6.70] });
    b.build(group, { name: 'door_frame', cast: false });
  }

  /* ------------------------------------------------------------ 배관실 문. 거울 속에 비치는 베이지색 문이다 */
  const duct = sub('duct');
  {
    const paint = kit.aged(null, { color: 0x8d897e, roughness: 0.55, grime: 0.30, grimeColor: 0x857a66, runs: 0.12, chip: { color: 0x4a3424, amount: 0.12, edge: 0.14 } }), knob = kit.aged(null, { color: 0x2a2723, metalness: 0.4, roughness: 0.35, grime: 0.4 });
    for (const [parent, x0, x1] of [[duct, 4.345, 4.895], [flat, 4.590, 5.152]]) { // 거울 속에서는 목표 이미지처럼 거울 한가운데 오도록 조금 동쪽에 선다
      const b = kit.batch(), h = 1.790, c = 0.060;
      b.add(paint, rbox(x1 - x0 - 0.006, h - 0.006, 0.030, { r: 0.004 }), { p: [(x0 + x1)/2, h/2, S + 0.004] });
      for (const x of [x0 - c/2, x1 + c/2]) b.add(paint, rbox(c, h + c, 0.040, { r: 0.005 }), { p: [x, (h + c)/2, S - 0.006], c: 0.62 }); b.add(paint, rbox(x1 - x0 + c*2, c, 0.041, { r: 0.005 }), { p: [(x0 + x1)/2, h + c/2, S - 0.006], c: 0.62 });
      b.at({ p: [x1 - 0.070, 0.81, S - 0.012] }, () => { b.add(knob, lathe([[0.0004, 0], [0.034, 0], [0.034, 0.004], [0.012, 0.010], [0.010, 0.026], [0.022, 0.034], [0.028, 0.046], [0.022, 0.058], [0.0004, 0.061]], { seg: 24 }), { r: [-HP, 0, 0] }); });
      b.build(parent, { name: 'duct_door', cast: parent === duct, receive: parent === duct });
    }
  }

  /* ------------------------------------------------------------ 세면대 */
  const sink = sub('sink'); sink.position.set(SINK.x, SINK.y, N + 0.007);
  {
    const b = kit.batch(), a = SINK.w/2, d = SINK.d, seg = kit.low ? 36 : 72;
    // 뒤는 곧고 앞은 둥근 테두리. k 는 안쪽으로 들인 거리
    const ring = (k, y, { z0 = 0, front = 3.4, back = 14, w = a, depth = d } = {}) => { const h = (depth - z0)/2; return oval(w - k, h - k, y, { n: front, back, cz: z0 + h, seg }); };
    // 바깥: 아래로 갈수록 뒤로 모인다
    const under = (t) => ring(0, 0, { w: a*(1 - 0.52*t**3.0), depth: d*(1 - 0.44*t**2.8), front: 3.4 - 0.9*t });
    const outer = [1, 0.9, 0.75, 0.55, 0.35, 0.15, 0].map((t) => under(t).map(([x, , z]) => [x, -0.042 - 0.128*t**0.85, z]));
    b.add(ceramic, loft([...outer, ring(-0.002, -0.034), ring(-0.002, -0.010), ring(0.003, -0.002), ring(0.010, 0.0010)], { closeStart: true }));
    // 위: 넓은 뒤 턱, 앞쪽 테두리, 그리고 우묵한 안
    const bowlR = (k, y, f = 3.0) => ring(k, y, { z0: 0.160, w: a - 0.036, depth: d - 0.030, front: f, back: 4.4 });
    const bowl = kit.batch(); bowl.add(ceramic, loft([ring(0.010, 0.0010), bowlR(0, 0.0012), bowlR(0.004, -0.0006), bowlR(0.012, -0.010), bowlR(0.020, -0.034, 2.9), ...[[0.032, -0.072, 0.309, 0], [0.050, -0.105, 0.299, -0.006], [0.082, -0.128, 0.283, -0.012], [0.112, -0.138, 0.268, -0.017]].map(([k, y, cz, cx], i) => oval(a - 0.036 - k, 0.155 - k, y, { n: 2.8 - i*0.2, cx, cz, seg })), oval(0.024, 0.024, -0.146, { n: 2, cx: -0.018, cz: 0.258, seg })]));
    bowl.build(sink, { name: 'sink_bowl', receive: false }); // 그릇 안쪽은 그림자 지도의 계단이 보여 꼭지 그늘을 재질에 그려 넣었다
    // 배수구, 넘침 구멍
    b.add(chrome, lathe([[0.016, -0.004], [0.020, 0.001], [0.029, 0.003], [0.032, 0]].reverse(), { seg: 28 }), { p: [-0.018, -0.1435, 0.258], s: 1.25, c: 0.38 }); b.add(dark, cyl(0.024, 0.024, 0.002, { seg: 20 }), { p: [-0.018, -0.1450, 0.258], c: 0.5 }); for (let k = 0; k < 2; k++) b.add(chrome, rbox(0.036, 0.003, 0.004, { r: 0.001, s: 1 }), { p: [-0.018, -0.1435, 0.258], r: [0, k*HP + 0.5, 0], c: 0.12 });
    b.add(dark, rbox(0.034, 0.010, 0.006, { r: 0.0045, s: 3 }), { p: [0.000, -0.040, 0.1900], r: [-0.30, 0, 0], s: 1.15, c: 0.6 });
    // 아래 배관과 받침
    b.add(rusty, pipe(bend([[0, -0.19, 0.16], [0, -0.30, 0.16], [0, -0.36, 0.12], [0, -0.29, 0.07], [0, -0.29, 0.0]], 0.035, 7), 0.017, { rad: 12 }), { c: 0.6 }); b.add(rusty, cyl(0.026, 0.026, 0.03, { seg: 16 }), { p: [0, -0.24, 0.16], c: 0.6 });
    for (const x of [-0.17, 0.17]) { b.add(rusty, pipe(bend([[x, -0.36, 0.012], [x, -0.36, 0.030], [x*0.9, -0.12, 0.075]], 0.03), 0.0075, { rad: 8 }), { c: 0.55 }); b.add(rusty, cyl(0.016, 0.018, 0.020, { seg: 12 }), { p: [x, -0.36, 0.0], r: [HP, 0, 0], c: 0.7 }); }
    // 수도꼭지: 몸통, 손잡이 둘, 토수구
    b.at({ p: [0.010, 0.001, 0.088], s: 1.22 }, () => {
      b.add(chrome, rbox(0.158, 0.022, 0.044, { r: 0.010, s: 4 }), { p: [0, 0.011, 0], c: 0.9 }); b.add(chrome, cyl(0.022, 0.018, 0.026, { seg: 20 }), { p: [0, 0.020, 0.002] });
      b.add(chrome, pipe(curve([[0, 0.026, 0], [0.002, 0.036, 0.024], [0.005, 0.035, 0.056], [0.007, 0.030, 0.080]], 14), (t) => 0.0175 - 0.0020*t, { rad: 14, flat: 1.20 })); b.add(chrome, cyl(0.0125, 0.0130, 0.016, { seg: 16 }), { p: [0.007, 0.013, 0.078] });
      b.add(chrome, pipe([[0, 0.045, -0.012], [0, 0.074, -0.014]], 0.0046, { rad: 7 }), { c: 0.8 }); b.add(chrome, ball(0.0076, { seg: 10 }), { p: [0, 0.078, -0.014], c: 0.8 });
      for (const s of [-1, 1]) b.at({ p: [s*0.060, 0.020, 0] }, () => {
        b.add(chrome, lathe([[0.022, 0], [0.020, 0.008], [0.012, 0.014], [0.011, 0.022]], { seg: 20 }), { c: 0.8 });
        for (let k = 0; k < 8; k++) { const t = k/8*Math.PI*2; b.add(acrylic, rbox(0.0145, 0.036, 0.012, { r: 0.004, s: 2, band: 0.004 }), { p: [Math.cos(t)*0.0165, 0.036, Math.sin(t)*0.0165], r: [0, -t, 0], c: 0.95 }); } b.add(acrylic, cyl(0.0185, 0.0170, 0.032, { seg: 16 }), { p: [0, 0.022, 0], c: 0.8 });
        b.add(chrome, cyl(0.0105, 0.0105, 0.004, { seg: 18 }), { p: [0, 0.0535, 0], c: 1.1 }); b.add(kit.aged(null, { color: s < 0 ? 0x9c2a22 : 0x7a7c78, roughness: 0.4, grime: 0.3 }), cyl(0.0062, 0.0062, 0.0014, { seg: 16 }), { p: [0, 0.0573, 0] });
      });
    });
    b.build(sink, { name: 'sink' }); colliders.push(kit.box3(SINK.x - 0.30, 0, N, SINK.x + 0.30, 0.76, N + 0.50));
  }

  /* ------------------------------------------------------------ 샤워기, 수건걸이 */
  {
    let b = kit.batch(); const Z = N + 0.006;
    b.add(rusty, rbox(0.044, 0.050, 0.030, { r: 0.007, s: 3 }), { p: [5.205, 1.272, Z + 0.015], c: 0.9 }); b.add(rusty, cyl(0.019, 0.022, 0.044, { seg: 16 }), { p: [5.205, 1.258, Z + 0.050], r: [0.20, 0, -0.10], c: 0.9 });
    const h0 = [5.203, 1.237, Z + 0.046], h1 = [5.234, 1.440, Z + 0.092], hd = [5.244, 1.496, Z + 0.114];
    b.add(chrome, pipe(curve([h0, [5.212, 1.330, Z + 0.064], h1, hd], 18), (t) => 0.0125 + 0.0040*Math.sin(Math.PI*t) + 0.003*t*t, { rad: 14 }), { c: [0.90, 0.86, 0.78] });
    b.at({ p: [hd[0] - 0.014, hd[1] - 0.004, hd[2] + 0.022], r: [-1.05, -0.62, 0], order: 'YXZ', s: [1.12, 1.12, 1.12] }, () => { b.add(chrome, lathe([[0.0385, -0.013], [0.040, -0.012], [0.0425, -0.006], [0.042, 0.004], [0.036, 0.018], [0.020, 0.028], [0.0004, 0.030]], { seg: 32 }), { c: 1.15 }); b.add(tub, lathe([[0.0004, -0.0105], [0.039, -0.0105]], { seg: 28 }), { c: 0.30 }); for (const r of [0.0145, 0.0255, 0.0355]) b.add(dark, lathe([[r, -0.0105], [r + 0.0016, -0.0112], [r + 0.0032, -0.0105]].reverse(), { seg: 28 }), { c: 0.8 }); for (const [r, n] of [[0.010, 6], [0.020, 12], [0.030, 18]]) for (let k = 0; k < n; k++) { const t = k/n*Math.PI*2; b.add(dark, ball(0.0014, { seg: 5 }), { p: [Math.cos(t)*r, -0.0108, Math.sin(t)*r] }); } });
    // 주름진 호스: 손잡이 아래에서 내려와 수도꼭지로 휘어 들어간다
    const hose = curve([[5.203, 1.232, Z + 0.045], [5.212, 1.14, Z + 0.036], [5.240, 0.92, Z + 0.024], [5.270, 0.68, Z + 0.022], [5.290, 0.50, Z + 0.030], [5.250, 0.430, Z + 0.048], [5.180, 0.480, Z + 0.062], [5.115, 0.660, Z + 0.070], [5.055, 0.722, Z + 0.070], [4.965, 0.722, Z + 0.068], [4.880, 0.712, Z + 0.066]], kit.low ? 150 : 520);
    b.add(hoseMetal, pipe(hose, 0.0112, { rad: 8, cap: false, rib: (l) => 1 + 0.20*Math.sin(l*Math.PI*2/0.0105) }), { c: 1.0 }); b.add(chrome, cyl(0.0125, 0.0115, 0.028, { seg: 14 }), { p: [5.203, 1.222, Z + 0.045], c: 0.8 }); b.add(chrome, cyl(0.0110, 0.0105, 0.024, { seg: 14 }), { p: [4.872, 0.711, Z + 0.066], r: [0, 0, -HP], c: 0.8 });
    b.build(group, { name: 'shower', cast: false }); b = kit.batch();
    for (const x of [5.430, 6.085]) { b.add(white, rbox(0.062, 0.076, 0.020, { r: 0.008, s: 3 }), { p: [x, 1.198, Z + 0.009] }); b.add(white, rbox(0.038, 0.044, 0.062, { r: 0.009, s: 3 }), { p: [x, 1.198, Z + 0.042] }); } b.add(white, pipe([[5.420, 1.198, Z + 0.056], [6.095, 1.198, Z + 0.056]], 0.0118, { rad: 14 }), { c: 0.92 });
    b.build(group, { name: 'fixtures' });
  }

  /* ------------------------------------------------------------ 대야, 배수구, 슬리퍼 */
  const basin = sub('basin'), slippers = [sub('slipper_l'), sub('slipper_r')];
  {
    let b = kit.batch(); b.add(tub, lathe([[0.0004, 0.004], [0.095, 0.004], [0.112, 0.002], [0.118, 0.010], [0.146, 0.094], [0.150, 0.112], [0.162, 0.113], [0.168, 0.117], [0.166, 0.124], [0.156, 0.127], [0.146, 0.122], [0.140, 0.100], [0.112, 0.016], [0.100, 0.010], [0.0004, 0.010]], { seg: 48, crease: 0.9 }), { c: [1.62, 1.50, 1.28] }); b.build(basin, { name: 'basin' });
    b = kit.batch(); const D = [5.457, -7.388], m = 0.078;
    b.at({ p: [D[0], 0.004, D[1]], r: [0, -0.17, 0] }, () => { b.add(dark, rbox(m*2, 0.002, m*2, { r: 0.0008, s: 1 }), { p: [0, 0.0012, 0], c: 0.12 }); for (const s of [-1, 1]) { b.add(rusty, rbox(0.013, 0.007, m*2 + 0.012, { r: 0.002 }), { p: [s*m, 0.0035, 0], c: 1.15 }); b.add(rusty, rbox(m*2, 0.007, 0.013, { r: 0.002 }), { p: [0, 0.0035, s*m], c: 1.15 }); } for (let k = -4; k <= 4; k++) b.add(chrome, rbox(0.0052, 0.006, m*2, { r: 0.0015, s: 1 }), { p: [k*0.0156, 0.0032, 0], c: 0.75 }); for (const z of [-0.04, 0, 0.04]) b.add(chrome, rbox(m*2, 0.0065, 0.006, { r: 0.0015, s: 1 }), { p: [0, 0.0034, z], c: 0.6 }); });
    b.build(group, { name: 'floor_drain' });
    // 구멍 뚫린 욕실 슬리퍼. 로컬 -z 가 발끝
    slippers.forEach((g, side) => {
      const q = kit.batch(), s = side ? 1 : -1, L = 0.128, outline = (k, y) => Array.from({ length: 40 }, (_, i) => { const th = i/40*Math.PI*2, c = Math.cos(th), sn = Math.sin(th), t = 0.5 - sn*0.5, w = (0.037 + 0.013*Math.sin(Math.PI*Math.min(1, t*0.9 + 0.12))) - k; return [Math.sign(c)*Math.abs(c)**0.72*w + s*0.006*Math.sin(t*Math.PI)*-1, y, sn*(L - k)]; });
      q.add(foam, loft([outline(0.005, 0.0), outline(0.0, 0.005), outline(0.0, 0.016), outline(0.003, 0.022), outline(0.007, 0.0225), outline(0.010, 0.0175)], { closeStart: true, closeEnd: true }), { c: 0.80 });
      // 발등 덮개: 앞쪽 절반을 덮는 아치
      const nx = 18, nz = 12, p = [], uv = [], idx = [], c = []; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const u = i/nx, v = j/nz, z = 0.012 - v*0.112, a = (1 - u)*Math.PI, t = 0.5 - z/(2*L), w = 0.0385 + 0.013*Math.sin(Math.PI*Math.min(1, t*0.9 + 0.12)) - 0.008*v**5, h = 0.060*(1 - 0.58*v**2.6); p.push(Math.cos(a)*w, 0.008 + Math.sin(a)**0.75*h, z); uv.push(u*0.13, v*0.11); c.push(1, 1, 1); }
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j*(nx + 1) + i; idx.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
      q.add(dark, cyl(0.035, 0.035, 0.002, { seg: 28 }), { p: [0, 0.0228, -0.018], s: [1, 1, 1.45], c: 0.30 });
      const cover = kit.geometry(p, null, uv, idx), P = cover.attributes.position, NN = cover.attributes.normal; q.add(foam2, cover, {}); q.add(foam, pipe(Array.from({ length: 19 }, (_, i) => [P.getX(i)*1.01, P.getY(i) + 0.0006, P.getZ(i)]), 0.0030, { rad: 7 }), { c: 1.08 });
      for (let j = 2; j < 10; j += 3) for (let i = 4 + (j % 2 ? 1 : 0); i <= 14; i += 3) { const k = j*(nx + 1) + i, n = new THREE.Vector3(NN.getX(k), NN.getY(k), NN.getZ(k)); const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n.y < 0 ? n.negate() : n)); q.add(dark, cyl(0.0042, 0.0042, 0.0012, { seg: 10 }), { p: [P.getX(k), P.getY(k) - 0.0002, P.getZ(k)], r: [e.x, e.y, e.z], c: 0.5 }); }
      q.build(g, { name: 'slipper' });
    });
  }

  /* ------------------------------------------------------------ 형광등 */
  const tubeMat = kit.keep(new THREE.MeshStandardMaterial({ color: 0xdfe5da, roughness: 0.4, emissive: 0xeaf6e6, emissiveIntensity: 2.6 })); tubeMat.userData.live = true;
  {
    const b = kit.batch(), white = kit.aged(null, { color: 0xc4cac0, roughness: 0.42, grime: 0.35, grimeColor: 0x8c8670, chip: { color: 0x5c5040, amount: 0.10, edge: 0.10 } }), [x, y, z] = TUBE, L = 0.70; b.add(white, rbox(L, 0.052, 0.046, { r: 0.006, s: 2 }), { p: [x, y + 0.016, N + 0.030], c: 0.9 });
    for (const s of [-1, 1]) { b.add(white, rbox(0.034, 0.060, 0.074, { r: 0.014, s: 4 }), { p: [x + s*(L/2 - 0.012), y, N + 0.056], c: 0.72 }); b.add(rusty, cyl(0.022, 0.022, 0.012, { seg: 18 }), { p: [x + s*(L/2 - 0.036) + 0.006, y, z], r: [0, 0, HP], c: 0.7 }); } b.build(group, { name: 'tube_base', cast: false });
    const m = new THREE.Mesh(cyl(0.0185, 0.0185, L - 0.07, { seg: 20 }), tubeMat); m.position.set(x + (L - 0.07)/2, y, z); m.rotation.z = HP; group.add(m);
  }
  const COLORS = [0, 0xe9f5ea, 0xeaf6de, 0xe4f4d2, 0xdcf0c4, 0xffd0a8], POWER = [0, 2.95, 2.85, 2.6, 2.35, 2.2];
  const lamp = new THREE.PointLight(COLORS[1], POWER[1], 7, 1.15); lamp.position.set(4.80, 1.800, N + 0.33); lamp.castShadow = true; group.add(lamp); lights.push(lamp);

  /* ------------------------------------------------------------ 거울 */
  // 김 서림(R), 물기 어린 윤곽(G), 손으로 닦인 자리(B)
  const mask = (hands, swept) => kit.canvas(kit.low ? 256 : 512, kit.low ? 306 : 612, (g, w, h) => {
    const k = w/512; g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
    const edge = (x0, y0, x1, y1, a) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, `rgba(255,0,0,${a})`); q.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); };
edge(0, 0, w*0.17, 0, 1); edge(w, 0, w*0.88, 0, 0.75); edge(0, 0, 0, h*0.15, 1); edge(0, h, 0, h*0.84, 1); for (const [x, y, r, v] of [[0.0, 0.0, 0.30, 0.7], [0.0, 1.0, 0.34, 0.7], [1.0, 0.0, 0.26, 0.5], [1.0, 1.0, 0.24, 0.6]]) { const q = g.createRadialGradient(x*w, y*h, 0, x*w, y*h, r*w); q.addColorStop(0, `rgba(255,0,0,${v})`); q.addColorStop(1, 'rgba(255,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
    for (let i = 0; i < 170; i++) { const y = ran(0.01, 0.20)*h*rnd(), x = ran(0.12, 0.88)*w; g.fillStyle = `rgba(0,${Math.round(ran(70, 230))},60,1)`; g.beginPath(); g.ellipse(x, y + 0.02*h, ran(0.5, 1.5)*k, ran(0.7, 2.0)*k, 0, 0, 7); g.fill(); } // 맺힌 물방울
    // 위에서 흘러내린 물줄기
    for (let i = 0; i < 17; i++) { const x = ran(0.10, 0.62)*w, l = ran(0.03, 0.17)*h; g.strokeStyle = `rgba(0,${Math.round(ran(40, 130))},120,1)`; g.lineWidth = ran(1, 2.6)*k; g.beginPath(); g.moveTo(x, ran(0, 0.10)*h); g.lineTo(x + ran(-3, 3)*k, h*0.08 + l); g.stroke(); }
    for (const [cx, cy, sc, rot, a] of hands) { // 물기로 찍힌 손: 마디마다 끊긴 하얀 테두리, 속은 닦여 맑고 손바닥 가운데만 뿌옇다
      g.save(); g.translate(cx*w, cy*h); g.rotate(rot); g.scale(sc*k, sc*k); g.lineCap = 'round'; g.lineJoin = 'round';
      const ink = (v, blue = 0) => `rgba(0,${Math.round(255*Math.min(1, v*a))},${Math.round(255*Math.min(1, blue*a))},1)`;
      const line = (pts, lw, v, gaps = 0.2) => { let q = ran(0.7, 1); for (let i = 1; i < pts.length; i++) { q = Math.max(0.42, Math.min(1, q + ran(-0.16, 0.18))); if (rnd() < gaps*0.25) continue; g.strokeStyle = ink(v*q); g.lineWidth = lw*(0.55 + q*0.8); g.beginPath(); g.moveTo(...pts[i - 1]); g.lineTo(...pts[i]); g.stroke(); } };
      const wipe = (pts) => { g.fillStyle = ink(0.07, 0.95); g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.closePath(); g.fill(); };
      const egg = (x, y, rx, ry, an) => Array.from({ length: 31 }, (_, i) => { const t = i/30*Math.PI*2, r = 1 + 0.05*Math.sin(t*3 + x), ex = Math.cos(t)*rx*r*(1 + 0.14*Math.sin(t)), ey = Math.sin(t)*ry*r; return [x + ex*Math.cos(an) - ey*Math.sin(an), y + ex*Math.sin(an) + ey*Math.cos(an)]; });
      for (const [tx, ty, jx, jy, bx, by, r] of [[-44, -120, -36, -78, -28, -50, 9.5], [-4, -142, -4, -96, -3, -60, 10], [35, -130, 31, -84, 25, -48, 9.5], [75, -88, 66, -50, 56, -18, 8]]) {
        const an = Math.atan2(jy - ty, jx - tx) - Math.PI/2, tip = egg(tx, ty + 4, r, 17, an); wipe(tip); line(tip, 1.7, 0.90, 0.10);
        const an2 = Math.atan2(by - jy, bx - jx) - Math.PI/2, low = egg((jx + bx)/2, (jy + by)/2 + 3, r*0.82, Math.hypot(bx - jx, by - jy)*0.56, an2); wipe(low); line(low, 1.4, 0.62, 0.35);
        for (let i = 0; i < 16; i++) { const x = jx + ran(-6, 6), y = jy + ran(-20, 2); g.strokeStyle = ink(ran(0.14, 0.62)); g.lineWidth = ran(1.4, 4.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + ran(-4, 4), y + ran(-8, 8)); g.stroke(); } // 마디에 뭉친 물기
      }
      const thumb = egg(-101, -38, 9.5, 17, -0.92); wipe(thumb); line(thumb, 1.6, 0.7, 0.2); line([[-92, -24], [-80, -12], [-70, -6], [-60, -1], [-52, 6]], 2.2, 0.8, 0.1); line([[-86, -34], [-72, -22], [-60, -14], [-46, -12]], 1.8, 0.6, 0.2);
      const palm = curve([[-40, -36, 0], [-22, -42, 0], [-4, -54, 0], [14, -44, 0], [32, -46, 0], [50, -26, 0], [53, 0, 0], [47, 30, 0], [36, 55, 0], [20, 52, 0], [8, 58, 0], [-12, 56, 0], [-34, 50, 0], [-50, 30, 0], [-58, 8, 0], [-50, -8, 0], [-40, -36, 0]], 90).map((q) => [q.x + ran(-0.8, 0.8), q.y + ran(-0.8, 0.8)]); wipe(palm); line(palm, 1.8, 0.88, 0.25);
      g.save(); g.beginPath(); palm.forEach((q, i) => (i ? g.lineTo(...q) : g.moveTo(...q))); g.clip();
      for (let i = 0; i < 70; i++) { const x = ran(-34, 26) , y = ran(-46, 16), l = ran(8, 26), an = 0.9 + ran(-0.35, 0.35); g.strokeStyle = ink(ran(0.10, 0.34)*Math.max(0, 1 - Math.hypot(x + 2, y + 14)/46)); g.lineWidth = ran(2, 6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an)*l, y + Math.sin(an)*l); g.stroke(); }
      for (const q of [[-46, 2, -14, 6, 2, 44], [-34, -22, 0, -18, 44, -30], [2, 10, 22, 6, 40, 24]]) { const n = 12; line(Array.from({ length: n }, (_, i) => { const t = i/(n - 1); return [q[0]*(1 - t)**2 + 2*q[2]*t*(1 - t) + q[4]*t*t, q[1]*(1 - t)**2 + 2*q[3]*t*(1 - t) + q[5]*t*t]; }), 1.7, 0.75, 0.3); } g.restore();
      for (let i = 0; i < 11; i++) { const x = ran(-46, 46), y0 = 44 + ran(-8, 12), l = ran(40, 190)*(1 - Math.abs(x)/80); const pts = Array.from({ length: 14 }, (_, j) => [x + Math.sin(j*0.7 + x)*1.4, y0 + l*j/13]); line(pts, 1.5, 0.62, 0.18); g.fillStyle = ink(0.85); g.beginPath(); g.ellipse(pts[13][0], pts[13][1], 1.5, 3.0, 0, 0, 7); g.fill(); }
      for (let i = 0; i < 5; i++) { const x = -96 + i*8, y0 = -14 + i*7; line(Array.from({ length: 8 }, (_, j) => [x, y0 + ran(3, 7)*j]), 1.3, 0.4, 0.3); }
      g.restore();
    }
    if (swept) { // 누가 소매로 훔친 자리. 여기로 얼굴 높이가 보인다
      g.globalCompositeOperation = 'source-over'; g.lineCap = 'round'; for (let i = 0; i < 26; i++) { const t = i/25, y = 0.085 + 0.175*t; g.strokeStyle = `rgba(0,0,${Math.round(ran(205, 255))},${(0.55 + 0.45*Math.sin(t*Math.PI)).toFixed(2)})`; g.lineWidth = ran(6, 15)*k; g.beginPath(); g.moveTo((0.30 + ran(-0.03, 0.05))*w, (y + 0.035)*h); g.quadraticCurveTo(0.50*w, (y - 0.030)*h, (0.72 + ran(-0.05, 0.04))*w, (y + 0.030)*h); g.stroke(); }
      g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 12; i++) { const x = ran(0.30, 0.72)*w, y = ran(0.24, 0.29)*h; g.strokeStyle = 'rgba(0,70,90,1)'; g.lineWidth = ran(1, 2)*k; g.beginPath(); g.moveTo(x, y); g.lineTo(x + ran(-2, 2)*k, y + ran(0.03, 0.14)*h); g.stroke(); }
    }
  }, { srgb: false });
  const MASKS = [mask([[0.613, 0.552, 1.0, 0.0, 1]]), mask([[0.613, 0.552, 1.0, 0.0, 1], [0.36, 0.62, 0.94, -0.35, 0.65]]), mask([[0.613, 0.552, 1.0, 0.0, 1], [0.24, 0.64, 0.90, -0.35, 0.6], [0.13, 0.36, 0.80, 0.4, 0.5], [0.89, 0.37, 0.74, 0.2, 0.42], [0.40, 0.84, 0.95, -0.1, 0.45], [0.86, 0.76, 0.78, 0.5, 0.42]], true)];
  const uMask = { value: MASKS[0] }, uRefl = { value: null }, uFog = { value: 0 }, uShow = { value: 1 };
  const size = kit.low ? [256, 304] : kit.high ? [512, 616] : [320, 384];
  const target = kit.keep(new THREE.WebGLRenderTarget(size[0], size[1], { type: THREE.HalfFloatType, samples: kit.low ? 0 : kit.high ? 4 : 2, depthBuffer: true })); uRefl.value = target.texture;
  const glass = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, envMapIntensity: 0.4 })), {
    head: 'varying vec2 vMU; uniform sampler2D uMask, uRefl; uniform float uFog, uShow; float mFog, mRot, mWet; vec3 mSee;', vhead: 'varying vec2 vMU;', vbody: 'vMU = uv;', uniforms: { uMask, uRefl, uFog, uShow }, bump: false,
    color: /* glsl */`
      vec3 mk = texture2D(uMask, vMU).rgb; float mn = k2.r*0.22 + k3.g*0.24 + k4.b*0.22 + texture2D(uKNoise, ku*41.0).r*0.16 + texture2D(uKNoise, ku.yx*97.0).g*0.16;
      float gn = texture2D(uKNoise, ku*61.0).g*0.5 + texture2D(uKNoise, ku.yx*143.0).b*0.5; mFog = smoothstep(0.12, 0.95, mk.r*1.10 + (mn - 0.5)*0.85*smoothstep(0.0, 0.35, mk.r) + (gn - 0.5)*0.55*smoothstep(0.02, 0.4, mk.r) + uFog*0.40); mFog = max(mFog, (0.02 + 0.55*uFog)*(0.6 + 0.8*k3.r)); mFog *= 1.0 - mk.b*0.92; mWet = mk.g;
      // 뒷면 은이 벗겨져 검게 죽은 자리
      float rx = smoothstep(0.40, 0.95, vMU.x)*smoothstep(0.62, 0.95, vMU.y), ry = smoothstep(0.70, 1.0, vMU.x)*smoothstep(0.42, 0.10, vMU.y); mRot = smoothstep(0.46, 0.66, max(rx, ry)*0.80 + (k2.g - 0.5)*0.9 + (k3.r - 0.5)*0.6 + uAge*0.12)*0.85; mRot = max(mRot, smoothstep(0.76, 0.84, k4.r*0.6 + k3.a*0.4)*0.6);
      { float soot = smoothstep(0.10, 0.34, mk.r + (k3.g - 0.5)*0.25)*(1.0 - smoothstep(0.40, 0.75, mk.r + (k4.g - 0.5)*0.3))*smoothstep(0.62, 0.84, vMU.y); soot = max(soot, exp(-dot((vMU - vec2(0.76, 0.21))*vec2(1.0, 1.5), (vMU - vec2(0.76, 0.21))*vec2(1.0, 1.5))/0.012)*(0.5 + k3.r)); soot = max(soot, exp(-dot(vMU - vec2(0.51, 0.265), vMU - vec2(0.51, 0.265))/0.0022)*(0.35 + k4.g)); mRot = max(mRot, clamp(soot, 0.0, 1.0)*0.80); mRot *= 1.0 - 0.95*smoothstep(0.5, 0.9, mk.b)*(1.0 - smoothstep(0.0, 0.1, mk.g))*step(0.70, vMU.y); } // 가장자리 안쪽의 그을린 테와 아래쪽 얼룩
      vec2 off = (k4.rg - 0.5)*0.004*mFog; mSee = texture2D(uRefl, vec2(1.0 - vMU.x, vMU.y) + off).rgb*vec3(0.60, 0.66, 0.63)*uShow;
      float lampFog = 1.0 + 2.4*smoothstep(0.80, 1.0, vMU.y)*exp(-pow((vMU.x - 0.45)/0.30, 2.0)); diffuseColor.rgb = vec3(0.118, 0.134, 0.130)*mFog*(0.48 + 0.62*smoothstep(0.30, 0.70, k2.r*0.30 + k3.g*0.35 + k4.b*0.35) + 1.0*(gn - 0.40))*lampFog*(1.0 - 0.8*mRot*(1.0 - mFog)) + vec3(0.305, 0.350, 0.328)*mWet + vec3(0.012);`,
    rough: 'roughnessFactor = max(0.12, mix(0.13, 0.95, smoothstep(0.0, 0.6, mFog)) - mWet*0.2);', emissive: 'totalEmissiveRadiance += mSee*(1.0 - mFog*0.90)*(1.0 - mRot*0.93)*(1.0 - 0.4*mWet);',
  });
  const mirror = sub('mirror'); mirror.userData.live = duct.userData.live = true; mirror.position.set(MIRROR.x, MIRROR.y, MIRROR.z);
  const plane = new THREE.Mesh(sheet(MIRROR.w, MIRROR.h, { nx: 1, ny: 1, uvRect: [0, 0, 1, 1] }), glass); plane.name = 'mirror_glass'; plane.receiveShadow = true; mirror.add(plane);
  {
    const b = kit.batch(), edge = kit.aged(null, { color: 0x4c5450, roughness: 0.35, metalness: 0.4, grime: 0.8, grimeColor: 0x5a4430 }); b.add(edge, rbox(MIRROR.w + 0.003, MIRROR.h + 0.003, 0.0055, { r: 0.001, s: 1 }), { p: [0, 0, -0.0034], c: 0.7 });
    for (const [x, y] of [[-0.21, 1], [0.24, 1], [-0.21, -1], [0.24, -1]]) b.add(rusty, rbox(0.042, 0.015, 0.012, { r: 0.003 }), { p: [x, y*(MIRROR.h/2 + 0.001), 0.0005], c: 0.6 }); b.build(mirror, { name: 'mirror_back' });
  }
  // 5회차의 실루엣. 거울 안에서만 켠다. 거울 위 끝이 눈높이라 머리까지 비치도록 눈높이보다 28cm 낮게 세운다
  const figure = sub('mirror_figure'); figure.visible = false;
  {
    const skin = kit.keep(new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 1, envMapIntensity: 0.1 })), R = (a, c, y, z = 0, x = 0) => oval(a, c, y, { n: 2.3, cx: x, cz: z, seg: 24 }), b = kit.batch(), v = kit.patch(skin, { bump: false });
    b.add(v, loft([R(0.13, 0.10, 0.78), R(0.17, 0.115, 0.92), R(0.150, 0.10, 1.06), R(0.165, 0.105, 1.20), R(0.200, 0.112, 1.34), R(0.205, 0.100, 1.41), R(0.150, 0.078, 1.465), R(0.066, 0.060, 1.500), R(0.054, 0.056, 1.545, 0.008), R(0.062, 0.074, 1.570, 0.014), R(0.074, 0.090, 1.620, 0.012), R(0.079, 0.098, 1.675, 0.006), R(0.076, 0.096, 1.725), R(0.056, 0.074, 1.765), R(0.018, 0.024, 1.782)], { closeStart: true, closeEnd: true }));
    for (const s of [-1, 1]) { b.add(v, pipe(curve([[s*0.185, 1.395, 0], [s*0.235, 1.30, -0.005], [s*0.250, 1.08, -0.01], [s*0.245, 0.86, 0.03], [s*0.240, 0.74, 0.045]], 16), (t) => 0.050 - 0.020*t, { rad: 12 })); b.add(v, pipe([[s*0.085, 0.84, 0], [s*0.095, 0.45, 0.01], [s*0.095, 0.05, -0.01]], (t) => 0.080 - 0.030*t, { rad: 12 })); b.add(v, rbox(0.09, 0.06, 0.24, { r: 0.02 }), { p: [s*0.095, 0.03, 0.04] }); }
    b.build(figure, { cast: false, receive: false, name: 'mirror_figure' });
  }

  let loop = 1;
  { // 거울 면을 창으로 보고, 거울 너머에서 방을 되비추는 시점으로 한 번 더 그린다. 해상도를 거울에만 쓰도록 절두체를 거울 크기에 맞춘다.
    const cam = new THREE.PerspectiveCamera(); cam.userData.room = 'bath'; cam.matrixAutoUpdate = false; cam.matrixWorldAutoUpdate = false;
    const eye = new THREE.Vector3(), pose = new THREE.Matrix4(), turn = new THREE.Matrix4().makeRotationY(Math.PI), at = new THREE.Vector3(), hidden = []; let busy = false, tick = 0, refs = null, fresh = false;
    plane.onBeforeRender = (renderer, scene, camera) => {
      if (busy || !camera.isPerspectiveCamera) return; tick++; if (kit.low && fresh && tick % 2) return;
      eye.setFromMatrixPosition(camera.matrixWorld); at.copy(eye); plane.worldToLocal(eye); if (eye.z < 0.02) return;
      refs ??= ['viewmodel', 'dust'].map((n) => scene.getObjectByName(n)).filter(Boolean); // 플레이어의 손과 눈앞의 먼지는 비치지 않는다
      const near = eye.z + 0.012, k = near/eye.z, w = MIRROR.w/2, h = MIRROR.h/2;
      cam.projectionMatrix.makePerspective((-w + eye.x)*k, (w + eye.x)*k, (h - eye.y)*k, (-h - eye.y)*k, near, near + 9); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      pose.makeTranslation(eye.x, eye.y, -eye.z).multiply(turn); cam.matrixWorld.multiplyMatrices(plane.matrixWorld, pose); cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); cam.layers.mask = camera.layers.mask;
      busy = true; hidden.length = 0; for (const o of [...refs, mirror, step, duct]) if (o.visible) { o.visible = false; hidden.push(o); } flat.visible = true;
      if (loop === 5) { figure.visible = true; figure.position.set(at.x, at.y - 1.88, at.z); figure.rotation.y = Math.atan2(MIRROR.x - at.x, MIRROR.z - at.z); figure.updateMatrixWorld(true); }
      const keepTarget = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, need = renderer.shadowMap.needsUpdate, clear = renderer.autoClear;
      renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false;
      try { renderer.setRenderTarget(target); renderer.autoClear = false; renderer.clear(); renderer.render(scene, cam); fresh = true; } finally {
        renderer.setRenderTarget(keepTarget); renderer.autoClear = clear; renderer.shadowMap.autoUpdate = auto; renderer.shadowMap.needsUpdate = need; figure.visible = flat.visible = false; for (const o of hidden) o.visible = true; busy = false;
      }
    };
  }

  /* ------------------------------------------------------------ 회차별 변화 */
  const stages = {};
  { // 3회차부터 벽을 타고 내려온 검은 물, 5회차에는 온 벽에
    const seep = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ color: 0x080705, roughness: 0.42, transparent: true, depthWrite: false })), { color: 'float sv = texture2D(uKNoise, vec2(ku.x*2.3, ku.y*0.10)).r*0.5 + texture2D(uKNoise, vec2(ku.x*9.0, ku.y*0.22)).g*0.5; float top = smoothstep(2.0 - uAge*2.0, 2.0, ku.y + (k3.r - 0.5)*0.3); diffuseColor.a = smoothstep(0.60 - uAge*0.13, 0.66 - uAge*0.10, sv + top*0.10)*top*0.86;', bump: false });
    const g = sub('loop_3'), b = kit.batch(); b.add(seep, kit.wallPanel({ axis: 'z', at: N + 0.0075, n: 1, u: [W, E], y: [0, H - 0.03] })); b.add(seep, kit.wallPanel({ axis: 'x', at: E - 0.0015, n: -1, u: [N, S2], y: [0, H - 0.03] })); b.add(seep, kit.wallPanel({ axis: 'z', at: S - 0.0015, n: -1, u: [W, SX], y: [0, 2.35], holes: [[4.280, 0, 4.960, 1.855]] })); b.add(seep, kit.wallPanel({ axis: 'z', at: S2 - 0.0015, n: -1, u: [SX, E], y: [0, H - 0.03] })); b.add(seep, kit.wallPanel({ axis: 'z', at: N + 0.0075, n: 1, u: [W, HX], y: [H - 0.03, 2.35] })); b.build(g, { cast: false, name: 'seep' }).forEach((m) => { m.renderOrder = 2; }); stages[3] = g;
  }
  // 슬리퍼 [x, z, 방향(도, 0 = 발끝이 북쪽)] 과 대야. 회차가 갈수록 슬리퍼가 거울 앞으로 다가선다
  const SLIP = { 1: [[5.156, -7.090, -36], [5.312, -7.012, -36]], 2: [[4.93, -6.93, 150], [5.07, -6.88, 158]], 3: [[4.98, -7.00, 30], [5.12, -7.03, 24]], 4: [[4.68, -6.97, 3], [4.81, -6.97, -3]], 5: [[4.690, -7.060, 2], [4.805, -7.060, -2]] };
  const TUB = { 1: [5.985, -7.405, 0], 2: [5.985, -7.405, 0.5], 3: [5.80, -7.42, 1], 4: [5.90, -6.72, 1.4], 5: [5.24, -7.42, 2] }, tubBox = kit.box3(0, 0, 0, 0, 0, 0); colliders.push(tubBox);

  let time = 0, blink = 0, next = 6, dead = 0;
  return {
    id: 'bath', group, colliders, interactables, lights, hideSpots,
    setLoop(n) {
      n = Math.max(1, Math.min(5, n)); loop = n; kit.age.value = (n - 1)*0.24; for (const [k, g] of Object.entries(stages)) g.visible = n >= Number(k);
      SLIP[n].forEach(([x, z, a], k) => { slippers[k].position.set(x, 0.004, z); slippers[k].rotation.y = a*Math.PI/180; slippers[k].scale.setScalar(1.22); });
      const [x, z, r] = TUB[n]; basin.position.set(x, 0.004, z); basin.rotation.y = r; basin.scale.setScalar(1.05); tubBox.min.set(x - 0.15, 0, z - 0.15); tubBox.max.set(x + 0.15, 0.13, z + 0.15);
      mirror.rotation.z = [0, -0.014, -0.022, -0.040, -0.062, -0.085][n]; sink.rotation.z = [0, 0, 0, 0.010, 0.020, 0.034][n]; uFog.value = [0, 0, 0.06, 0.16, 0.26, 0.10][n]; uMask.value = MASKS[n < 3 ? 0 : n < 5 ? 1 : 2];
      lamp.color.set(COLORS[n]); tubeMat.emissive.set(n >= 5 ? 0xffc79a : 0xeaf6e6); lamp.shadow.needsUpdate = true;
    },
    update(dt) {
      if (!group.visible) return; time += dt; const calm = !!state.settings?.reduceFlashing;
      // 수명이 다한 형광등: 잔떨림, 회차가 갈수록 잦은 깜빡임
      if (!calm && (next -= dt) <= 0) { blink = ran(0.15, 0.5) + loop*0.08; next = ran(7, 18)/(0.5 + loop*0.5); if (loop >= 4 && rnd() < 0.35) dead = ran(0.3, 0.9); }
      blink = Math.max(0, blink - dt); dead = Math.max(0, dead - dt);
      const k = calm ? 1 : dead > 0 ? 0.12 : blink > 0 ? (Math.sin(time*61)*Math.sin(time*23) > -0.1 ? 1 : 0.35) : 1 - 0.03*Math.abs(Math.sin(time*31)); lamp.intensity = POWER[loop]*k; uLamp.value = k*POWER[loop]/POWER[1]; tubeMat.emissiveIntensity = 2.6*k;
    },
    mirrorViews: [{ from: [MIRROR.x, 1.5, MIRROR.z + 0.9], to: [MIRROR.x, MIRROR.y, MIRROR.z] }], // 로딩 때 미리 그려 볼 자리(core/warm.js)
    soundPlaces: { drip_bath: { x: SINK.x, y: SINK.y, z: N + 0.2 } },
    dispose() { plane.onBeforeRender = () => {}; kit.dispose(group); },
  };
}
