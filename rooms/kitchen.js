// 주방 (목표 이미지 5). 입구(동쪽)에서 서쪽을 볼 때 왼쪽이 싱크대, 가운데 식탁, 정면 창, 오른쪽이 냉장고다.
import { createKit } from './s3-kit.js';

// 벽 네 면. 북쪽은 방의 끝(-4.2)이 아니라 다용도실 칸막이벽이다. 목표 이미지의 좁은 폭을 맞추려고 세웠다.
const S = -0.2, N = -2.58, W = -3.4 + 0.035, E = -0.2, END = -4.2; // 서쪽은 골격의 창틀을 덮도록 3.5cm 앞에 세운다
const H = 2.22;                                        // 목표 이미지의 낮은 반자. 골격의 천장(2.4) 아래에 덧댄다
const LIGHT = [-1.66, 2.05, -1.54];                    // 천장등의 광원 위치
const TABLE = { x0: -1.19, x1: -1.77, z0: -0.22, z1: -1.26, h: 0.74 };
// 회차별 의자 [x, z, 바라보는 방향(도: 0 = 남쪽(+z), 90 = 동쪽), 기울기]. 첫 회차는 셋 중 하나만 빠져나와 있다.
const CHAIRS = {
  1: [[-1.26, -0.485, -91], [-1.305, -0.930, -88], [-1.61, -1.335, 24]],
  2: [[-1.25, -0.50, -92], [-1.24, -0.97, -76], [-1.66, -1.56, 118]],
  3: [[-1.22, -0.49, -106], [-1.18, -0.97, -58], [-1.72, -1.58, 178]],
  4: [[-0.98, -0.47, 180], [-1.25, -0.98, -90], [-1.72, -1.56, 90]],
  5: [[-0.98, -0.46, 174], [-1.20, -0.98, -118], [-1.30, -2.10, 60, 180]],
};

export function createRoom(ctx) {
  const { THREE, materials, events, state } = ctx;
  const kit = createKit(ctx, { seed: 5, beyond: 'lw.x < -3.4 || (lw.x < -2.3 && lw.y < 1.0 && (kp.z < -2.45 || (kp.y < 0.05 && kp.x > -2.60 && (kp.x + 2.58)*0.89 - (kp.z + 2.39)*0.454 > 0.0)))' }), { rbox, lathe, cyl, ball, bend, curve, pipe, sheet, loft, oval, rnd, ran } = kit;
  const group = new THREE.Group(); group.name = 'room_kitchen';
  const colliders = [], interactables = [], lights = [], hideSpots = [];
  const deg = Math.PI/180, HP = Math.PI/2, sub = (name, parent = group) => { const g = new THREE.Group(); g.name = name; parent.add(g); return g; };

  /* ------------------------------------------------------------ 재질 */
  const cab = kit.aged(null, { envMapIntensity: 0.55, color: 0xb9b8a6, roughness: 0.46, grime: 0.34, grimeColor: 0xada382, runs: 0.20, runColor: 0x9a8a66, spots: 0.10, chip: { color: 0x6a4529, amount: 0.175, edge: 0.215, rough: 0.9, grow: 0.09 }, extra: /* glsl */`
    if (kp.y > 1.5) { if (kn.x > 0.5 && kp.x > -1.80) diffuseColor.rgb *= vec3(1.42, 1.28, 1.08); float cd = length(vec2(kp.z + 0.505, (kp.y - 1.530)*1.25)) + (k3.r - 0.5)*0.11 + (k4.g - 0.5)*0.05, cz = (1.0 - smoothstep(0.052, 0.055, cd))*smoothstep(-1.80, -1.74, kp.x); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.150, 0.078, 0.038)*(0.5 + k4.r), cz); diffuseColor.rgb *= 1.0 - 0.45*exp(-abs(cd - 0.057)/0.0035)*step(-1.76, kp.x);
      diffuseColor.rgb *= mix(vec3(0.62, 0.52, 0.36), vec3(1.0), smoothstep(-2.10, -2.00, kp.x)); }
    else { float dr = texture2D(uKNoise, vec2(ku.x*23.0, ku.y*0.45)).r*0.6 + k3.g*0.4; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.37, 0.21), smoothstep(0.48, 0.66, dr)*smoothstep(0.46, 0.88, kp.y)*0.75); }` });
  const enamel = kit.aged(null, { envMapIntensity: 0.55, color: 0xc6c5b4, roughness: 0.36, grime: 0.26, grimeColor: 0xb4ab8e, runs: 0.12, runColor: 0xa59a7c, spots: 0.08, chip: { color: 0x4d3a28, amount: 0.10, edge: 0.13, grow: 0.08 } });
  const steel = kit.aged(null, { color: 0x868375, metalness: 0.30, roughness: 0.36, envMapIntensity: 0.5, grime: 0.70, grimeColor: 0x7c6e56, spots: 0.25, extra: 'float br = texture2D(uKNoise, vec2(ku.x*0.7, ku.y*34.0)).r; diffuseColor.rgb *= 0.88 + 0.24*br;' });
  const metalEnv = { light: LIGHT, below: [0.135, 0.118, 0.084], side: [0.060, 0.053, 0.038], above: [0.022, 0.020, 0.015], wall: [0.040, 0.034, 0.016] };
  const tin = kit.shiny(0xc9c5ba, { ...metalEnv, brushed: 0.30, grime: 0.30, grimeColor: 0x5e5240 }), sinkSteel = kit.shiny(0xb2b2aa, { light: LIGHT, below: [0.030, 0.028, 0.022], side: [0.075, 0.066, 0.045], above: [0.026, 0.025, 0.020], wall: [0.030, 0.026, 0.012], brushed: 0.45, grime: 0.60, grimeColor: 0x54483a, sharp: 45 }), topSteel = kit.shiny(0xaeb1ae, { light: LIGHT, below: [0.045, 0.040, 0.029], side: [0.170, 0.150, 0.106], above: [0.108, 0.104, 0.084], wall: [0.070, 0.060, 0.030], brushed: 0.55, grime: 0.60, grimeColor: 0x5a4a38, sharp: 24 });
  const chrome = kit.shiny(0xbfc1bd, { ...metalEnv, grime: 0.45, grimeColor: 0x6a4e34 });
  const wire = kit.aged(null, { color: 0x84837a, metalness: 0.45, roughness: 0.42, grime: 0.9, grimeColor: 0x7a4c2a });
  const frame = kit.aged(null, { color: 0x65665a, metalness: 0.15, roughness: 0.48, grime: 0.6, chip: { color: 0x6a4228, amount: 0.20, edge: 0.2, rough: 0.85 } });
  const ply = kit.wood(0xb98f5e, { along: 'y', roughness: 0.42, envMapIntensity: 0.5, grime: 0.55, grimeColor: 0x9a6c40, streak: 0.42, chip: { color: 0x4a2e1a, amount: 0.14, edge: 0.14 } });
  const frameLight = kit.aged(null, { color: 0x88866c, metalness: 0.15, roughness: 0.46, grime: 0.5, chip: { color: 0x5a4430, amount: 0.12, edge: 0.2 } });
  const laminate = kit.aged(null, { color: 0xbcb6a2, roughness: 0.40, grime: 0.55, grimeColor: 0xa6946e, spots: 0.4, chip: { color: 0x6a5238, amount: 0.215, edge: 0.05, grow: 0.07 }, extra: 'float lp = smoothstep(0.655, 0.661, k2.r*0.42 + k3.g*0.38 + k4.b*0.20), lq = texture2D(uKNoise, ku*31.0).g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.215, 0.150, 0.090)*(0.7 + 0.6*k4.r), lp*0.62); diffuseColor.rgb *= 0.86 + 0.28*lq; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.60, 0.42), smoothstep(0.50, 0.66, k2.b*0.5 + k3.r*0.5)*0.32); diffuseColor.rgb *= 0.94 + 0.55*smoothstep(-0.05, 0.42, kp.z);' });
  const dark = kit.aged('plastic', { color: 0x201e1b, roughness: 0.8, grime: 0.2 });
  const plastic = kit.aged(null, { color: 0xc6bfa9, roughness: 0.42, grime: 0.4, grimeColor: 0xa89470, spots: 0.15 });
  const cable = kit.aged('rubber', { grime: 0.1 });
  const ceramic = kit.aged(null, { color: 0xb9b3a4, roughness: 0.22, grime: 0.35, spots: 0.2 });
  const mug = kit.aged(null, { color: 0xb5a890, roughness: 0.3, grime: 0.5, extra: 'float mb = smoothstep(0.560, 0.62, k3.r*0.35 + k4.g*0.40 + k2.b*0.25 + 0.08*(1.0 - smoothstep(0.75, 0.79, kp.y)) - 0.05); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.200, 0.075, 0.040)*(0.6 + 0.8*k4.r), mb*0.75);' });
  const liner = kit.aged(null, { color: 0x9fb0ac, roughness: 0.45, grime: 0.5, grimeColor: 0x9aa58c, runs: 0.3, emissive: 0xa4d4cc, emissiveIntensity: 0.38 });
  const rot = 'float rt = smoothstep(0.62 - uAge*0.42, 0.80 - uAge*0.40, k3.r*0.45 + k4.g*0.35 + k2.b*0.20)*step(0.05, uAge); diffuseColor.rgb = mix(diffuseColor.rgb*(1.0 - 0.55*uAge), vec3(0.060, 0.072, 0.050)*(0.5 + k4.a), rt);';
  const food = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ roughness: 0.55 })), { color: `diffuseColor.rgb *= 0.62 + 0.76*k4.r; ${rot}`, bump: false });
  const riceMat = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ roughness: 0.6 })), { color: `float rg = texture2D(uKNoise, ku*23.0).r*0.5 + texture2D(uKNoise, ku.yx*31.0 + 0.3).g*0.5; diffuseColor.rgb *= 0.70 + 0.50*smoothstep(0.30, 0.66, rg); kH += rg*0.0035; ${rot}` });
  const stew = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ color: 0x744a20, roughness: 0.16 })), { color: `float oil = smoothstep(0.5, 0.62, k4.b*0.6 + k3.g*0.4); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.215, 0.050), oil*0.6)*(0.6 + 0.8*k4.r); kH += k4.r*0.0016; ${rot}` });

  /* ------------------------------------------------------------ 벽지와 타일 */
  const wall = kit.wallMaterial({ tint: 0xb5b3a9, torn: 0.62, mold: 0.62, stain: 0.45, flake: 0.6, flakeK: 0.62, flakeLess: 'kn.z < -0.5 ? 0.070 : (kn.x > 0.5 ? -0.010 : 0.012)',
    // 남쪽 벽 위쪽의 우툴두툴한 칠에 등불이 번들거린다
    emissive: `if (kn.z < -0.5) { vec3 wn = normalize((vec4(normal, 0.0)*viewMatrix).xyz + (texture2D(uKNoise, mat2(0.809, 0.588, -0.588, 0.809)*ku*29.0).rgb - 0.5)*0.13 + (k4.gbr - 0.5)*0.20 + (k3.brg - 0.5)*0.14), rw = reflect(normalize(kp - cameraPosition), wn); float hl = pow(max(dot(rw, normalize(vec3(-1.80, 2.10, -1.22) - kp)), 0.0), 60.0); totalEmissiveRadiance += vec3(0.150, 0.156, 0.132)*hl*(0.45 + 0.75*smoothstep(0.38, 0.62, k3.g*0.6 + k4.b*0.4))*uGlow; }`, extra: /* glsl */`
    { // 위에서 흘러내린 누런 물자국과 그 사이의 밝은 줄, 창 쪽 벽은 그을어 어둡고 식탁 쪽은 말갛다
      float vs = texture2D(uKNoise, vec2(ku.x*1.30 + 0.2, ku.y*0.17)).g*0.55 + texture2D(uKNoise, vec2(ku.x*4.3, ku.y*0.36)).b*0.30 + k3.r*0.15; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.735, 0.48), smoothstep(0.50, 0.64, vs)*0.70); { float fs = texture2D(uKNoise, vec2(ku.x*13.0 + 0.4, ku.y*0.55)).r*0.6 + texture2D(uKNoise, vec2(ku.x*31.0, ku.y*1.3)).g*0.4; diffuseColor.rgb *= 0.88 + 0.24*fs; } diffuseColor.rgb *= vec3(1.0, 1.05, 1.08)*(1.0 + 0.08*(1.0 - smoothstep(0.34, 0.48, vs)));
      if (kn.x > 0.5) { // 창 쪽 벽: 누렇게 뜨고 겉 칠이 넓게 벗겨져 밝은 속이 드러난다
        diffuseColor.rgb *= mix(0.62, 0.23, smoothstep(1.05, 1.95, kp.y + (k2.g - 0.5)*0.5))*mix(vec3(1.10, 1.0, 0.92), vec3(1.42, 1.18, 0.84), smoothstep(0.9, 1.7, kp.y));
        float pf = texture2D(uKNoise, ku*vec2(1.05, 0.62) + 0.77).g*0.50 + k2.r*0.24 + k3.b*0.16 + k4.r*0.10, ps = smoothstep(0.535, 0.541, pf), pe = exp(-abs(pf - 0.538)/0.006); diffuseColor.rgb *= mix(vec3(0.93, 0.92, 0.90), vec3(1.24, 1.18, 1.08), ps); diffuseColor.rgb *= 1.0 - 0.30*pe*(1.0 - ps) + 0.10*pe*ps; }
      if (kn.z < -0.5) diffuseColor.rgb *= 1.0 - 0.50*smoothstep(0.42, 0.70, k4.r*0.25 + k3.g*0.35 + k2.b*0.40)*(1.0 - smoothstep(1.56, 1.78, kp.y + (k2.r - 0.5)*0.3))*smoothstep(-1.55, -1.15, kp.x);
      if (kn.z > 0.5) { diffuseColor.rgb *= 1.12 + 0.45*(1.0 - smoothstep(0.3, 1.3, kp.y)); diffuseColor.rgb *= 1.0 - 0.92*(1.0 - smoothstep(-2.72, -2.68, kp.x))*(1.0 - smoothstep(1.50, 1.56, kp.y)); }
    }` });
  // 노란 타일. 공용 tileYellow 는 세로 녹물 자국이 구워져 있어 목표 이미지의 말간 노란색이 나오지 않는다.
  const tile = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ roughness: 0.17 })), {
    color: /* glsl */`
      const vec2 TS = vec2(0.103, 0.117); vec2 tg = vUvT/TS + 0.0005, tid = floor(tg), tf = fract(tg), td = min(tf, 1.0 - tf)*TS; float ed = min(td.x, td.y), fw = max(fwidth(vUvT.x), fwidth(vUvT.y));
      vec4 th = fract(sin(vec4(dot(tid, vec2(12.99, 78.23)), dot(tid, vec2(39.35, 11.14)), dot(tid, vec2(73.16, 52.24)), dot(tid, vec2(93.99, 67.35))))*43758.55);
      float grout = (1.0 - smoothstep(0.0008, 0.0018 + fw*1.1, ed))*min(1.0, 0.0034/max(fw, 0.0034)), age2 = uAge*0.5;
      float damp = 1.0 - smoothstep(0.0, 0.60, kp.y + (k2.r - 0.5)*0.6), greasy = smoothstep(0.44, 0.66, k1.g*0.30 + k2.b*0.40 + k3.r*0.30);
      vec3 yel = mix(vec3(0.560, 0.520, 0.300), vec3(0.480, 0.448, 0.262), th.x)*(0.80 + 0.22*k3.g + 0.12*k4.b); yel = mix(yel, vec3(0.62, 0.575, 0.345), th.y*0.35); if (kn.x > 0.5) yel *= vec3(0.70, 0.63, 0.55);
      yel *= mix(vec3(1.0), vec3(0.62, 0.54, 0.34), greasy*0.26 + damp*0.40 + age2*0.5);
      float tr = texture2D(uKNoise, vec2(ku.x*4.2, ku.y*0.24)).r*0.5 + texture2D(uKNoise, vec2(ku.x*15.0, ku.y*0.6)).g*0.5; yel *= mix(vec3(1.0), vec3(0.42, 0.33, 0.19), smoothstep(0.56, 0.78, tr)*(0.22 + age2));
      yel *= 1.0 - 0.34*exp(-ed/0.0045)*(0.5 + k3.a); yel *= 1.0 - 0.14*smoothstep(0.70, 0.82, k3.b*0.45 + k4.a*0.55); yel *= 1.0 + 0.22*(1.0 - smoothstep(0.0, 0.0018 + fw, abs(ed - 0.0034)));
      float cr = step(0.955 - age2*0.5, th.z)*0.7*(1.0 - smoothstep(0.0, 0.008 + fw*4.0, abs(texture2D(uKNoise, vUvT*1.7 + th.xy).r - 0.5))); yel *= 1.0 - 0.7*cr; { float sm = smoothstep(0.50, 0.70, texture2D(uKNoise, vec2(ku.x*17.0, ku.y*5.0) + th.xy).r*0.45 + k4.a*0.30 + k3.b*0.25)*step(0.42, th.w); yel *= mix(vec3(1.0), vec3(0.50, 0.42, 0.28), sm*0.62*smoothstep(1.35, 0.70, kp.y)); }
      float gone = step(0.996 - age2*0.12, th.w)*step(0.05, uAge); vec3 mortar = vec3(0.085, 0.074, 0.050)*(0.5 + k4.r);
      diffuseColor.rgb = mix(mix(yel, vec3(0.110, 0.104, 0.070)*(0.6 + 0.8*k3.r), grout), mortar, gone*0.95);
      kH += -0.0011*grout - 0.0003*exp(-ed/0.004) - 0.004*gone + dot(tf - 0.5, th.zw - 0.5)*0.0016 + (k3.g - 0.5)*0.0005 - 0.0004*cr;`,
    rough: 'roughnessFactor = clamp(roughnessFactor + greasy*0.20 + damp*0.22 + grout*0.6 + gone*0.6 + 0.12*k3.a, 0.12, 1.0);', head: 'varying vec2 vUvT; uniform float uGlow; float kHs(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); } float kVn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(kHs(i), kHs(i + vec2(1.0, 0.0)), f.x), mix(kHs(i + vec2(0.0, 1.0)), kHs(i + 1.0), f.x), f.y); }', vhead: 'varying vec2 vUvT;', vbody: 'vUvT = uv;', uniforms: { uGlow: kit.glow },
    // 반들거리는 타일에 맺히는 희끄무레한 빛. 보는 자리에 따라 움직인다
    emissive: `if (kn.z < -0.5) { vec3 wn = normalize((vec4(normal, 0.0)*viewMatrix).xyz), rw = reflect(normalize(kp - cameraPosition), wn); float hl = pow(max(dot(rw, normalize(vec3(-2.175, 1.05, -1.50) - kp)), 0.0), 170.0); totalEmissiveRadiance += vec3(0.115, 0.148, 0.146)*hl*(1.0 - grout)*(0.30 + 1.25*smoothstep(0.36, 0.66, kVn(ku*210.0)*0.30 + kVn(ku*95.0 + 7.3)*0.30 + k4.b*0.22 + k3.r*0.18))*uGlow; }`,
  });
  const T = 1.529, TE = -0.935; // 타일 높이, 서쪽 벽 타일의 끝
  {
    const b = kit.batch(), e = 0.004, y1 = 2.328;
    b.add(tile, kit.wallPanel({ axis: 'z', at: S - 0.008, n: -1, u: [W, E], y: [0, T], uv: (u, y) => [u - W, y], ao: { top: 0, hi: 0.2 } }));
    b.add(tile, kit.wallPanel({ axis: 'x', at: W + 0.008, n: 1, u: [TE, S], y: [0, T], uv: (u, y) => [S - u, y], ao: { top: 0, lo: 0 } }));
    const cap = kit.aged(null, { color: 0x8f8158, roughness: 0.5, grime: 0.8 }); b.add(cap, rbox(E - W, 0.008, 0.010, { r: 0.003, s: 1 }), { p: [(E + W)/2, T, S - 0.005] }); b.add(cap, rbox(0.010, 0.008, S - TE, { r: 0.003, s: 1 }), { p: [W + 0.005, T, (S + TE)/2] }); b.add(cap, rbox(0.010, T, 0.006, { r: 0.002, s: 1 }), { p: [W + 0.005, T/2, TE] });
    b.add(wall, kit.wallPanel({ axis: 'z', at: S - e, n: -1, u: [W, E], y: [T, y1], ao: { bottom: 0 } }));
    b.add(wall, kit.wallPanel({ axis: 'x', at: W + e, n: 1, u: [N, S], y: [0, 2.4], holes: [[TE, 0, S, T]] }));
    b.add(wall, kit.wallPanel({ axis: 'z', at: N + e, n: 1, u: [W, E], y: [0.07, y1] }));
    b.add(wall, kit.wallPanel({ axis: 'x', at: E - e, n: -1, u: [N, S], y: [0.07, y1], holes: [[-1.36, 0, -0.44, 2.06]] }));
    // 칸막이벽의 몰딩은 골격의 단면을 따른다
    const crownWood = kit.wood(0x40352b, { along: 'y', roughness: 0.6, grime: 0.4, streak: 0.0 }), trim = kit.wood(0x5e3f2b, { along: 'y', roughness: 0.6, grime: 0.4, streak: 0.0 });
    const base = [[0.016, 0], [0.016, 0.066], [0.010, 0.076], [0, 0.078]], crown = [[0, H - 0.042], [0.010, H - 0.042], [0.013, H - 0.036], [0.020, H - 0.026], [0.028, H - 0.012], [0.032, H - 0.009], [0.034, H]];
    b.add(trim, kit.mould(base, W, E, N)); b.add(trim, kit.mould(base, -TE, -N, 0), { p: [W, 0, 0], r: [0, HP, 0], c: [0.42, 0.56, 0.72] });
    b.add(crownWood, kit.mould(crown, W, E, N)); b.add(crownWood, kit.mould(crown, -S, -N, 0), { p: [W, 0, 0], r: [0, HP, 0] }); b.add(crownWood, kit.mould(crown, -E, 1.70, 0), { p: [0, 0, S], r: [0, Math.PI, 0] }); b.add(crownWood, kit.mould(crown, N, S, 0), { p: [E, 0, 0], r: [0, -HP, 0] });
    // 널이 창 쪽으로 뻗은 마루
    const planks = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ roughness: 0.46 })), {
      color: /* glsl */`
        float pw = 0.071, pi = floor(kp.z/pw), pf = fract(kp.z/pw), ph = fract(sin(pi*127.1)*43758.55), pu = kp.x/(1.05 + 0.5*ph) + ph*7.3, pj = floor(pu), pd = min(pf, 1.0 - pf)*pw, pe = min(fract(pu), 1.0 - fract(pu))*1.2, hh = fract(sin(dot(vec2(pi, pj), vec2(12.99, 78.23)))*43758.55), fz = fwidth(kp.z);
        float grn = texture2D(uKNoise, vec2(kp.x*0.9 + hh*7.0, kp.z*17.0)).r*0.5 + texture2D(uKNoise, vec2(kp.x*2.3 + hh*3.0, kp.z*41.0)).g*0.3 + k4.b*0.2;
        vec3 wood = mix(0.52, 1.0, smoothstep(-2.7, -1.9, kp.x))*mix(vec3(0.136, 0.083, 0.048), vec3(0.236, 0.150, 0.088), hh*0.55 + grn*0.55)*(0.72 + 0.5*grn);
        float wearF = smoothstep(0.42, 0.64, k1.r*0.45 + k2.g*0.35 + k3.b*0.20), scuff = smoothstep(0.57, 0.66, texture2D(uKNoise, vec2(kp.x*3.1 + hh*5.0, kp.z*27.0)).g*0.40 + k3.a*0.30 + k4.r*0.30)*wearF;
        wood = mix(wood, vec3(0.44, 0.35, 0.24)*(0.6 + 0.8*k4.g), scuff*0.42); { float sc2 = smoothstep(0.52, 0.70, texture2D(uKNoise, vec2(kp.x*11.0, kp.z*57.0)).r*0.45 + k4.b*0.30 + k3.g*0.25)*smoothstep(0.44, 0.60, k2.a*0.6 + k3.r*0.4); wood = mix(wood, vec3(0.40, 0.31, 0.21), sc2*0.30); wood = mix(wood, vec3(0.120, 0.108, 0.082), 0.34*smoothstep(0.48, 0.66, k1.a*0.4 + k2.g*0.35 + k3.a*0.25)); } wood *= mix(0.78, 1.02, wearF)*(1.0 - 0.28*smoothstep(0.52, 0.72, k1.b*0.6 + k2.a*0.4 + uAge*0.12));
        float gap = (1.0 - smoothstep(0.0007, 0.0020 + fz, pd))*min(1.0, 0.004/max(fz, 0.004)), butt = 1.0 - smoothstep(0.0008, 0.0030 + fz, pe); diffuseColor.rgb = mix(wood*1.78, vec3(0.012, 0.007, 0.005), max(gap*(0.45 + 0.75*k3.g), butt)*0.40);
        { vec2 tb = smoothstep(vec2(-2.02, -1.52), vec2(-1.62, -1.08), kp.xz)*(1.0 - smoothstep(vec2(-1.05, 0.2), vec2(-0.72, 0.3), kp.xz)); diffuseColor.rgb *= 1.0 - 0.72*tb.x*tb.y; } // 식탁 밑은 어둡다
        kH += -0.0014*max(gap, butt) + 0.0003*grn - 0.0004*scuff + 0.0012*(hh - 0.5)*(pf - 0.5);`,
      rough: 'roughnessFactor = clamp(roughnessFactor + scuff*0.25 - 0.10*wearF + 0.14*k3.r - 0.05, 0.2, 1.0);' });
    { const g = sheet(E - W, S - N, { nx: 1, ny: 1 }), P = g.attributes.position, U = g.attributes.uv; for (let k = 0; k < P.count; k++) U.setXY(k, P.getY(k), P.getX(k)); b.add(planks, g, { p: [(E + W)/2, 0.003, (S + N)/2], r: [-HP, 0, 0] }); }
    // 등갓에 가려 어둑한 천장
    const ceil = kit.patch(materials.variant('ceiling'), { color: `float cr = length(kp.xz - vec2(${LIGHT[0].toFixed(3)}, ${LIGHT[2].toFixed(3)})); diffuseColor.rgb *= vec3(1.0, 0.97, 0.86)*mix(0.30, 1.25, smoothstep(0.10, 1.70, cr + (k2.r - 0.5)*0.12)); diffuseColor.rgb *= 1.0 - 0.35*smoothstep(0.50, 0.70, k1.g*0.5 + k2.b*0.3 + k3.r*0.2 + uAge*0.10);` });
    b.add(ceil, sheet(E - W, S - N, { nx: 1, ny: 1 }), { p: [(E + W)/2, H, (S + N)/2], r: [HP, 0, 0] });
    b.build(group, { cast: false, name: 'kitchen_walls' }); colliders.push(kit.box3(W, 0, END, E, 2.4, N));
    { // 짙은 나무 기둥(남쪽)과 다용도실 문틀(북쪽). 목표 이미지 양 끝에 걸리는 나무다
      const post = kit.wood(0x5c4433, { along: 'y', roughness: 0.50, streak: 0.45, grime: 0.5, grimeColor: 0x7a5a40, chip: { color: 0x8a684c, amount: 0.10, edge: 0.12, rough: 0.85 } }), w = kit.batch();
      w.add(post, rbox(0.180, H, 0.105, { r: 0.006, grain: 'y' }), { p: [-0.890, H/2, S - 0.052] }); for (let k = 0; k < 4; k++) w.add(post, rbox(0.146, H, 0.030, { r: 0.003, grain: 'y' }), { p: [-0.720 - 0.0 + k*0.148, H/2, S - 0.015], c: 0.8 + 0.07*(k % 3) }); colliders.push(kit.box3(-0.980, 0, S - 0.105, -0.793, 2.4, S));
      const x0 = -0.70, x1 = -1.595, c = 0.105, h = 2.06; for (const x of [x0 - c/2, x1 + c/2]) w.add(post, rbox(c, h + c, 0.075, { r: 0.006, grain: 'y' }), { p: [x, (h + c)/2, N + 0.036] }); w.add(post, rbox(x0 - x1, c, 0.076, { r: 0.006, grain: 'x' }), { p: [(x0 + x1)/2, h + c/2, N + 0.036] });
      const dx = (x0 + x1)/2, dw = x0 - x1 - 2*c; w.add(post, rbox(dw - 0.008, h - 0.01, 0.034, { r: 0.004, grain: 'y' }), { p: [dx, h/2, N + 0.020], c: 0.85 });
      for (const [ya, yb] of [[0.16, 0.86], [1.02, 1.90]]) for (const s2 of [-1, 1]) w.add(post, rbox(dw*0.36, yb - ya, 0.010, { r: 0.004, grain: 'y' }), { p: [dx + s2*dw*0.225, (ya + yb)/2, N + 0.040], c: 0.95 });
      w.add(chrome, lathe([[0.0004, 0], [0.026, 0], [0.026, 0.004], [0.010, 0.010], [0.010, 0.026], [0.022, 0.034], [0.025, 0.045], [0.019, 0.056], [0.0004, 0.058]], { seg: 22 }), { p: [x0 - c - 0.055, 0.95, N + 0.038], r: [HP, 0, 0], c: 0.7 });
      w.build(group, { name: 'posts' }); colliders.push(kit.box3(x1, 0, N, x0, 2.2, N + 0.075));
    }
    const strip = kit.aged(null, { color: 0xaca48c, roughness: 0.92, side: THREE.DoubleSide, grime: 0.7 }), q = kit.batch();
    for (const [z, y, w, h, dir, turn] of [[-2.03, 2.13, 0.12, 0.17, -1, 1.7], [-1.04, 0.90, 0.10, 0.22, 1, 2.0], [-0.86, 1.92, 0.07, 0.16, 1, 2.0]]) q.add(strip, kit.peel(w, h, { dir, curl: turn }), { p: [W + 0.006, y, z], r: [0, HP, 0] });
    for (const [x, y, w, h, dir] of [[-2.64, 1.86, 0.032, 0.26, 1], [-1.25, 2.12, 0.07, 0.20, -1]]) q.add(strip, kit.peel(w, h, { dir }), { p: [x, y, N + 0.006] });
    for (const [x, y, w, h, dir] of [[-1.50, 1.66, 0.045, 0.24, -1], [-0.55, 1.80, 0.07, 0.24, 1]]) q.add(strip, kit.peel(w, h, { dir }), { p: [x, y, S - 0.006], r: [0, Math.PI, 0] });
    q.build(group, { name: 'peels' });
  }

  /* 창: 골격의 창 앞에 회색 덧틀과 비에 젖은 검은 유리를 댄다 */
  {
    const b = kit.batch(), paint = kit.aged(null, { color: 0x716c59, roughness: 0.55, grime: 0.35, grimeColor: 0x8a8068, runs: 0.2, chip: { color: 0x3c352a, amount: 0.08, edge: 0.16 } });
    const pane = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ color: 0x0b0d0e, roughness: 1, envMapIntensity: 0.25 })), { bump: false, // 창 뒤의 빛이 요철에 걸려 반짝이지 않게 요철은 두지 않는다
      color: /* glsl */`float rn = texture2D(uKNoise, vec2(ku.x*6.1, ku.y*0.55)).r*0.45 + texture2D(uKNoise, vec2(ku.x*23.0, ku.y*2.1)).g*0.30 + k4.r*0.25, film = smoothstep(0.44, 0.72, rn);
        diffuseColor.rgb += vec3(0.012, 0.015, 0.014) + vec3(0.030, 0.034, 0.030)*film*smoothstep(0.9, 2.0, ku.y) + vec3(0.03, 0.028, 0.022)*(1.0 - smoothstep(1.15, 1.40, ku.y + k2.r*0.2));`,
      emissive: /* glsl */`if (kn.x > 0.5) { vec2 gq = (kp.zy - vec2(-1.500, 1.840))*vec2(1.0, 0.70); float gd = dot(gq, gq), gr = smoothstep(0.36, 0.62, texture2D(uKNoise, vec2(ku.x*29.0, ku.y*6.5)).g*0.6 + texture2D(uKNoise, vec2(ku.x*61.0, ku.y*17.0)).r*0.4);
          totalEmissiveRadiance += vec3(0.62, 0.66, 0.60)*(exp(-gd/0.0010)*0.40 + exp(-gd/0.0075)*0.12*(0.25 + 1.3*gr));
          vec2 dc = floor(kp.zy/0.031), dh = fract(sin(vec2(dot(dc, vec2(127.1, 311.7)), dot(dc, vec2(269.5, 183.3))))*43758.55); totalEmissiveRadiance += vec3(0.20, 0.24, 0.26)*step(0.955, dh.x)*(1.0 - smoothstep(0.0011, 0.0019, length(kp.zy - (dc + 0.3 + 0.4*dh.yx)*0.031))); }` });
    const z0 = -1.030, z1 = -1.815, y0 = 1.165, y1 = 1.925, c = 0.074, bar = (za, zb, ya, yb, x, d, mat = paint) => b.add(mat, rbox(d, yb - ya, Math.abs(za - zb), { r: 0.004 }), { p: [W + x, (ya + yb)/2, (za + zb)/2] });
    bar(z0 + c, z0 - 0.010, y0 - c, y1 + c, 0.018, 0.034); bar(z1 + 0.010, z1 - c, y0 - c, y1 + c, 0.018, 0.034); bar(z0 + c, z1 - c, y1 - 0.010, y1 + c, 0.019, 0.036); bar(z0 + c + 0.02, z1 - c - 0.02, y0 - 0.040, y0 + 0.012, 0.030, 0.070); bar(z0 + c, z1 - c, y0 - c, y0 - 0.035, 0.016, 0.032);
    // 안팎의 턱. 등불 쪽 모서리가 밝게 걸린다
    for (const [o, t, x, k] of [[c - 0.004, 0.012, 0.044, 1.25], [0.026, 0.010, 0.042, 1.15], [0.004, 0.014, 0.034, 0.55]]) { const add = (za, zb, ya, yb, q) => b.add(paint, rbox(0.012, yb - ya, Math.abs(za - zb), { r: 0.003 }), { p: [W + x, (ya + yb)/2, (za + zb)/2], c: q*k }); add(z0 + o + t/2, z0 + o - t/2, y0 - 0.034, y1 + o + t/2, 0.92); add(z1 - o + t/2, z1 - o - t/2, y0 - 0.034, y1 + o + t/2, 1.0); add(z0 + o, z1 - o, y1 + o - t/2, y1 + o + t/2, 1.08); }
    const mz = (z0 + z1)/2; for (const [a, d, x] of [[z0 - 0.008, mz - 0.022, 0.026], [mz + 0.022, z1 + 0.008, 0.012]]) { const s = 0.034; bar(a, a - s, y0 + 0.010, y1 - 0.008, x, 0.022); bar(d + s, d, y0 + 0.010, y1 - 0.008, x, 0.022); bar(a, d, y1 - 0.008 - s, y1 - 0.008, x, 0.022); bar(a, d, y0 + 0.010, y0 + 0.010 + s, x, 0.022); b.add(pane, sheet(a - d - s*2 + 0.01, y1 - y0 - 0.018 - s*2 + 0.01, { nx: 1, ny: 1 }), { p: [W + x + 0.002, (y0 + y1)/2 + 0.001, (a + d)/2], r: [0, HP, 0] }); }
    b.build(group, { cast: false, name: 'kitchen_window' });
  }

  /* ------------------------------------------------------------ 싱크대 */
  const CT = 0.865, FZ = S - 0.555;                    // 상판 높이, 문짝 앞면
  const X = { near: -1.745, sink: -2.540, draw: -2.945, end: W + 0.008 };
  const barHandle = (b, x, y, z, len, { vertical = true, c = 1 } = {}) => b.add(chrome, pipe(bend([[0, -len/2, 0], [0, -len/2, -0.026], [0, len/2, -0.026], [0, len/2, 0]], 0.012), 0.0068, { rad: 8 }), { p: [x, y, z], r: vertical ? [0, 0, 0] : [0, 0, HP], c: c*0.62 });
  {
    const b = kit.batch(), mid = (a, c) => (a + c)/2;
    // 몸통
    b.add(cab, rbox(0.018, CT - 0.10, 0.545, { r: 0.003 }), { p: [X.near - 0.009, (CT - 0.02)/2 + 0.04, S - 0.283], c: [0.64, 0.54, 0.40] });
    b.add(cab, rbox(X.near - X.draw, 0.57, 0.52, { r: 0.002, s: 1 }), { p: [mid(X.near, X.draw), 0.375, S - 0.272], c: 0.5 });
    b.add(dark, rbox(X.near - X.end, 0.085, 0.46, { r: 0.002, s: 1 }), { p: [mid(X.near, X.end), 0.0425, S - 0.24], c: 1.4 });
    b.add(cab, rbox(X.draw - X.end, 0.60, 0.52, { r: 0.002, s: 1 }), { p: [mid(X.draw, X.end), 0.385, S - 0.272], c: 0.5 });
    // 문짝: [x0, x1, y0, y1, 손잡이]
    const front = (x0, x1, y0, y1, h, c = 1) => { b.add(cab, rbox(x0 - x1 - 0.004, y1 - y0 - 0.004, 0.018, { r: 0.0035, band: 0.05 }), { p: [mid(x0, x1), mid(y0, y1), FZ + 0.009], c }); if (h) barHandle(b, h[0], h[1], FZ - 0.001, h[2], { vertical: !h[3] }); };
    const sm = mid(X.near, X.sink);
    front(X.near, sm, 0.10, CT - 0.035, [sm + 0.030, 0.66, 0.15]); front(sm, X.sink, 0.10, CT - 0.035, [sm - 0.030, 0.66, 0.15]);
    front(X.sink, X.draw, CT - 0.20, CT - 0.035, [mid(X.sink, X.draw), CT - 0.115, 0.09, 1]); front(X.sink, X.draw, CT - 0.40, CT - 0.205, [mid(X.sink, X.draw), CT - 0.30, 0.09, 1], 0.97); front(X.sink, X.draw, 0.10, CT - 0.405, [mid(X.sink, X.draw), 0.36, 0.09, 1], 0.93);
    const em = mid(X.draw, X.end); front(X.draw, em, 0.10, 0.665, [em + 0.026, 0.54, 0.12], 0.93); front(em, X.end, 0.10, 0.665, [em - 0.026, 0.54, 0.12], 0.9);
    // 스테인리스 상판: 개수대 구멍을 비운 네 조각
    const sx0 = -1.805, sx1 = -2.205, sz0 = S - 0.110, sz1 = S - 0.500, t = 0.024, y = CT - t/2, o = { r: 0.006, s: 2, grain: 'x' }, Zf = S - 0.578;
    b.add(topSteel, rbox(X.near + 0.010 - X.draw, t, S - sz0, o), { p: [mid(X.near + 0.010, X.draw), y, mid(S, sz0)] }); b.add(topSteel, rbox(X.near + 0.010 - X.draw, t, sz1 - Zf, o), { p: [mid(X.near + 0.010, X.draw), y, mid(sz1, Zf)] });
    b.add(topSteel, rbox(X.near + 0.010 - sx0, t, sz0 - sz1 + 0.012, o), { p: [mid(X.near + 0.010, sx0), y, mid(sz0, sz1)] }); b.add(topSteel, rbox(sx1 - X.draw, t, sz0 - sz1 + 0.012, o), { p: [mid(sx1, X.draw), y, mid(sz0, sz1)] });
    b.add(topSteel, rbox(X.near + 0.010 - X.draw, 0.045, 0.006, { r: 0.0025 }), { p: [mid(X.near + 0.010, X.draw), CT - 0.028, Zf + 0.002], c: 1.5 }); b.add(topSteel, rbox(0.006, 0.045, 0.578, { r: 0.0025 }), { p: [X.near + 0.010, CT - 0.028, mid(S, Zf)], c: 1.4 });
    b.add(chrome, rbox(X.near + 0.012 - X.draw, 0.005, 0.005, { r: 0.0022 }), { p: [mid(X.near + 0.012, X.draw), CT - 0.0015, Zf + 0.0005], c: 1.15 }); b.add(chrome, rbox(0.005, 0.005, 0.572, { r: 0.0022 }), { p: [X.near + 0.0115, CT - 0.0015, mid(S, Zf)], c: 1.15 });
    b.add(topSteel, rbox(X.near + 0.010 - X.draw, 0.105, 0.016, { r: 0.006 }), { p: [mid(X.near + 0.010, X.draw), CT + 0.048, S - 0.014], c: 0.8 });
    for (let k = 0; k < 7; k++) b.add(topSteel, rbox(0.006, 0.0025, 0.30, { r: 0.0012, s: 1 }), { p: [-2.30 - k*0.042, CT + 0.001, S - 0.32], c: 0.95 });
    // 개수대 안쪽
    const cx = mid(sx0, sx1), cz = mid(sz0, sz1), a = (sx0 - sx1)/2, d = (sz0 - sz1)/2, ring = (k, yy, n = 9) => oval(a*k, d*k, yy, { n, cx, cz, seg: kit.low ? 24 : 44 });
    b.add(sinkSteel, loft([ring(1.05, CT + 0.0005, 14), ring(1.0, CT + 0.0022, 12), ring(0.975, CT - 0.004), ring(0.965, CT - 0.05, 7), ring(0.95, CT - 0.100, 6), ring(0.90, CT - 0.122, 5), ring(0.75, CT - 0.130, 4), ring(0.13, CT - 0.136, 2)]), { c: 0.92 });
    b.add(chrome, lathe([[0.022, -0.004], [0.030, 0.001], [0.038, 0.003], [0.040, 0]].reverse(), { seg: 20 }), { p: [cx, CT - 0.134, cz], s: 1.35, c: 1.2 }); b.add(dark, cyl(0.026, 0.026, 0.002, { seg: 16 }), { p: [cx, CT - 0.138, cz], s: [1.35, 1, 1.35], c: 0.3 });
    for (let k = 0; k < 8; k++) b.add(chrome, rbox(0.0026, 0.002, 0.056, { r: 0.001, s: 1 }), { p: [cx, CT - 0.133, cz], r: [0, k*Math.PI/8, 0], c: 0.55 });
    // 수세미와 접시닦이 천
    b.add(food, rbox(0.085, 0.020, 0.055, { r: 0.008, s: 2 }), { p: [-2.10, CT + 0.010, S - 0.066], r: [0, 0.3, 0], c: 0x4c6b35 }); b.add(food, rbox(0.080, 0.006, 0.052, { r: 0.003 }), { p: [-2.10, CT + 0.021, S - 0.066], r: [0, 0.3, 0], c: 0x7d8a3a });
    for (const [x, z, r, c] of [[-2.62, S - 0.465, 0.3, 0x9a8a70], [-2.56, S - 0.505, -0.2, 0xa89c84]]) b.add(food, sheet(0.12, 0.08, { nx: 6, ny: 5, shape: (u, v) => 0.006 + 0.004*Math.sin(u*9 + v*4) + 0.003*Math.sin(v*11) }), { p: [x, CT + 0.004, z], r: [-HP, 0, r], order: 'YXZ', c });
    b.build(group, { name: 'counter' });
    colliders.push(kit.box3(W, 0, S - 0.60, X.near + 0.012, CT, S), kit.box3(W, 1.45, S - 0.36, -1.70, 2.4, S));
  }

  /* 벽 수도꼭지 */
  const spout = new THREE.Vector3(-2.010, 1.005, S - 0.265);
  {
    const b = kit.batch(), y = 1.075, x = -1.930;
    b.add(chrome, lathe([[0.0004, 0], [0.034, 0], [0.034, 0.004], [0.026, 0.016], [0.016, 0.022], [0.0004, 0.022]], { seg: 24 }), { p: [x, y, S - 0.008], r: [-HP, 0, 0] });
    b.add(chrome, pipe(bend([[x, y, S - 0.02], [x, y, S - 0.085], [x - 0.090, y, S - 0.105]], 0.02), 0.0170, { rad: 12 }));
    b.at({ p: [x - 0.090, y, S - 0.105], s: 1.25 }, () => {
      b.add(chrome, lathe([[0.0004, -0.040], [0.019, -0.038], [0.023, -0.030], [0.023, 0.022], [0.020, 0.030], [0.0215, 0.036], [0.0215, 0.052], [0.016, 0.062], [0.0004, 0.064]], { seg: 22 }));
      b.add(chrome, pipe(curve([[0, 0.056, 0], [0.010, 0.068, -0.020], [0.028, 0.080, -0.060], [0.040, 0.084, -0.100]], 14), (t) => 0.010 - 0.003*t, { rad: 9, flat: 1.5 }));
    });
    b.add(chrome, pipe(bend([[x - 0.090, y - 0.035, S - 0.105], [x - 0.090, y - 0.062, S - 0.112], [spout.x, spout.y + 0.040, spout.z + 0.010], [spout.x, spout.y, spout.z]], 0.022, 7), 0.0105, { rad: 11 })); b.add(chrome, cyl(0.0132, 0.0132, 0.018, { seg: 14 }), { p: [spout.x, spout.y - 0.002, spout.z] });
    b.build(group, { name: 'faucet' });
  }
  // 떨어지는 물방울. 5회차에는 거꾸로 올라간다.
  const dropMat = kit.keep(new THREE.MeshStandardMaterial({ color: 0xcfe2e4, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.82, envMapIntensity: 5, emissive: 0x8fb4ba, emissiveIntensity: 0.10 }));
  const dropGeo = kit.keep(lathe([[0.0002, -0.0052], [0.0028, -0.0040], [0.0040, -0.0014], [0.0036, 0.0016], [0.0020, 0.0052], [0.0002, 0.0100]], { seg: 10, crease: 2 }));
  const drops = Array.from({ length: 8 }, (_, k) => { const m = new THREE.Mesh(dropGeo, dropMat); m.visible = false; m.userData.t = -k*0.075; group.add(m); return m; });
  const basinY = CT - 0.131;

  /* ------------------------------------------------------------ 조리대 위: 건조대, 밥솥, 가스레인지 */
  {
    const b = kit.batch();
    // 철망 바구니
    b.at({ p: [-2.500, CT + 0.004, S - 0.215], r: [0, -0.10, 0], s: [1.42, 1.45, 1.12] }, () => {
      const w = 0.20, d = 0.27, h = 0.092, R = (kx, y) => [[-w/2*kx, y, -d/2*kx], [w/2*kx, y, -d/2*kx], [w/2*kx, y, d/2*kx], [-w/2*kx, y, d/2*kx], [-w/2*kx, y, -d/2*kx]];
      b.add(kit.aged(null, { color: 0x5c3026, roughness: 0.6, grime: 0.5 }), rbox(w*0.94, 0.012, d*0.94, { r: 0.005 }), { p: [0, 0.008, 0] });
      for (const [k, y, r] of [[1.06, h, 0.0030], [1.0, h*0.55, 0.0016], [0.94, 0.016, 0.0022]]) b.add(wire, pipe(bend(R(k, y), 0.022), r, { rad: 6 }));
      for (let i = 0; i <= 11; i++) for (const s of [-1, 1]) { const q = -d/2 + d*i/11; b.add(wire, pipe([[s*w/2*0.94, 0.016, q*0.94], [s*w/2*1.06, h, q*1.06]], 0.0017, { rad: 4, cap: false })); }
      for (let i = 0; i <= 8; i++) for (const s of [-1, 1]) { const q = -w/2 + w*i/8; b.add(wire, pipe([[q*0.94, 0.016, s*d/2*0.94], [q*1.06, h, s*d/2*1.06]], 0.0017, { rad: 4, cap: false })); }
      for (let i = 0; i <= 9; i++) b.add(wire, pipe([[-w/2*0.94, 0.017, -d/2 + d*i/9], [w/2*0.94, 0.017, -d/2 + d*i/9]], 0.0012, { rad: 4, cap: false }));
    });
    // 밥솥
    b.at({ p: [-2.850, CT, S - 0.185], r: [0, -0.95, 0], s: 1.18 }, () => {
      b.add(dark, cyl(0.110, 0.114, 0.014), { c: 1.5 });
      b.add(plastic, lathe([[0.0004, 0.012], [0.112, 0.012], [0.121, 0.022], [0.125, 0.060], [0.126, 0.138], [0.124, 0.146]], { seg: 36, crease: 1 }), { c: 1.18 });
      const maroon = kit.aged(null, { color: 0x5a2a20, roughness: 0.42, grime: 0.4 }); b.add(maroon, lathe([[0.124, 0.143], [0.1275, 0.146], [0.1275, 0.158], [0.123, 0.161]], { seg: 36 }));
      b.add(plastic, lathe([[0.123, 0.160], [0.126, 0.165], [0.123, 0.186], [0.108, 0.200], [0.070, 0.205], [0.0004, 0.206]], { seg: 36, crease: 1 }), { c: 1.22 });
      b.add(maroon, rbox(0.165, 0.020, 0.052, { r: 0.009, s: 3 }), { p: [0, 0.212, 0], c: 1.0 }); b.add(maroon, rbox(0.030, 0.014, 0.060, { r: 0.005 }), { p: [0.070, 0.204, 0], c: 0.8 }); b.add(maroon, rbox(0.030, 0.014, 0.060, { r: 0.005 }), { p: [-0.070, 0.204, 0], c: 0.8 });
      b.add(maroon, rbox(0.066, 0.100, 0.014, { r: 0.026, s: 5 }), { p: [0, 0.074, -0.1235], c: 1.0 }); b.add(plastic, rbox(0.050, 0.082, 0.008, { r: 0.020, s: 5 }), { p: [0, 0.074, -0.1290], c: 0.62 }); b.add(dark, rbox(0.030, 0.030, 0.006, { r: 0.004 }), { p: [0, 0.088, -0.1325], c: 1.6 }); b.add(kit.aged(null, { color: 0x9c2f1c, roughness: 0.4, grime: 0.3 }), cyl(0.008, 0.007, 0.007, { seg: 14 }), { p: [0, 0.054, -0.129], r: [-HP, 0, 0] });
    });
    b.add(cable, pipe(curve([[-2.93, CT + 0.03, S - 0.07], [-3.00, CT + 0.012, S - 0.04], [-3.04, CT + 0.10, S - 0.018], [-3.03, 1.16, S - 0.016]], 20), 0.0032, { rad: 6 }), { c: 1.5 }); b.add(plastic, rbox(0.070, 0.115, 0.012, { r: 0.004 }), { p: [-3.03, 1.19, S - 0.013], c: 0.85 });
    // 가스레인지
    const gx = (X.draw + X.end)/2 - 0.004, gw = X.draw - X.end - 0.016, gy = 0.690;
    b.add(steel, rbox(X.draw - X.end, 0.018, 0.545, { r: 0.004 }), { p: [(X.draw + X.end)/2, 0.679, S - 0.275], c: 0.6 });
    b.add(dark, rbox(gw, 0.120, 0.470, { r: 0.010, s: 3 }), { p: [gx, gy + 0.075, S - 0.272], c: 1.7 }); b.add(steel, rbox(gw + 0.004, 0.012, 0.475, { r: 0.005 }), { p: [gx, gy + 0.138, S - 0.272], c: 0.55 });
    b.add(steel, rbox(gw - 0.02, 0.075, 0.006, { r: 0.003 }), { p: [gx, gy + 0.080, S - 0.509], c: 0.38 });
    for (const x of [-0.13, 0, 0.13]) b.add(dark, lathe([[0.0004, 0], [0.024, 0], [0.024, 0.006], [0.017, 0.010], [0.015, 0.024], [0.0004, 0.026]], { seg: 18 }), { p: [gx + x, gy + 0.082, S - 0.512], r: [-HP, 0, 0], c: 1.4 });
    for (const z of [S - 0.165, S - 0.385]) b.at({ p: [gx, gy + 0.144, z] }, () => { b.add(dark, lathe([[0.075, 0], [0.080, 0.004], [0.070, 0.006], [0.050, 0.003]], { seg: 24 }), { c: 0.8 }); b.add(dark, lathe([[0.0004, 0.016], [0.030, 0.016], [0.034, 0.010], [0.034, 0.002]].reverse(), { seg: 20 }), { c: 1.2 }); for (let k = 0; k < 5; k++) { const a = k/5*Math.PI*2; b.add(dark, rbox(0.065, 0.007, 0.007, { r: 0.002, s: 1 }), { p: [Math.cos(a)*0.063, 0.022, Math.sin(a)*0.063], r: [0, -a, 0], c: 1.1 }); } b.add(dark, pipe(Array.from({ length: 25 }, (_, k) => [Math.cos(k/12*Math.PI)*0.088, 0.018, Math.sin(k/12*Math.PI)*0.088]), 0.0035, { rad: 5, cap: false }), { c: 1.0 }); });
    b.build(group, { name: 'on_counter' });
  }

  /* ------------------------------------------------------------ 윗장과 후드 */
  const uppers = sub('uppers'), doorsUp = [];
  {
    const b = kit.batch(), D = 0.335, y0 = T + 0.004, y1 = H - 0.004, t = 0.017, F = S - D, U = { a: -1.710, b: -2.035, c: -2.600, d: -2.950, e: W + 0.008 }, mid = (a, c) => (a + c)/2;
    const board = (x0, x1, ya, yb, za, zb, c = 1) => b.add(cab, rbox(Math.abs(x0 - x1), yb - ya, Math.abs(za - zb), { r: 0.0025 }), { p: [mid(x0, x1), mid(ya, yb), mid(za, zb)], c });
    board(U.a, U.a - t, y0, y1, S, F, [0.66, 0.58, 0.42]); for (const x of [U.b, U.c, U.d]) board(x + t/2, x - t/2, y0, y1, S, F + 0.004, 0.85); board(U.e + t, U.e, 1.835, y1, S, F, 0.8);
    board(U.a, U.d, y0, y0 + t, S, F, 0.85); board(U.a, U.e, y1 - t, y1, S, F, 0.8); board(U.d, U.e, 1.835, 1.835 + t, S, F, 0.8); board(U.a, U.e, 1.84, y1, S, S - 0.006, 0.5); board(U.a, U.d, y0, 1.84, S, S - 0.006, 0.62);
    const sh = 1.875; board(U.b, U.c, sh, sh + t, S, F, 0.85); // 열린 칸의 천장
    // 여닫이 문은 따로 움직일 수 있게 둔다
    const leaf = (x0, x1, ya, yb, hinge, handle, c = 1) => {
      const g = sub('upper_door', uppers), q = kit.batch(), w = Math.abs(x0 - x1) - 0.004, h = yb - ya - 0.004; g.position.set(hinge === 'top' ? mid(x0, x1) : hinge, hinge === 'top' ? yb : ya, F); const ox = mid(x0, x1) - g.position.x, oy = mid(ya, yb) - g.position.y;
      q.add(cab, rbox(w, h, 0.018, { r: 0.0035, band: 0.05 }), { p: [ox, oy, -0.009], c });
      if (handle[2] === 'h') q.add(chrome, rbox(0.075, 0.020, 0.018, { r: 0.008, s: 3 }), { p: [handle[0] - g.position.x, handle[1] - g.position.y, -0.024], c: 0.9 }); else barHandle(q, handle[0] - g.position.x, handle[1] - g.position.y, -0.017, 0.15);
      q.build(g, { name: 'upper_door' }); doorsUp.push(g); return g;
    };
    leaf(U.a, U.b, y0, y1, U.a, [U.b + 0.030, y0 + 0.125]); leaf(U.b, U.c, sh, y1, 'top', [mid(U.b, U.c), sh + 0.055, 'h'], 0.60); leaf(U.c, U.d, y0, y1, U.d, [U.c - 0.030, y0 + 0.125], 0.62); leaf(U.d, U.e, 1.838, y1, 'top', [mid(U.d, U.e), 1.888, 'h'], 0.42);
    // 열린 칸의 접시와 철망
    const sy = y0 + t;
    for (let k = 0; k < 5; k++) b.add(ceramic, lathe([[0.0004, 0.004], [0.050, 0.003], [0.062, 0.006], [0.098, 0.017], [0.102, 0.019], [0.099, 0.021], [0.062, 0.010], [0.0004, 0.008]], { seg: 24 }), { p: [U.b - 0.045 - k*0.026, sy + 0.104, S - 0.185], r: [0, 0.05, -HP + 0.13 + k*0.012], c: 0.92 - k*0.05 });
    b.at({ p: [U.b - 0.26, sy + 0.004, S - 0.20] }, () => { for (let k = 0; k <= 13; k++) b.add(wire, pipe(bend([[-0.19 + k*0.029, 0.058, -0.105], [-0.19 + k*0.029, 0.004, -0.085], [-0.19 + k*0.029, 0.004, 0.085], [-0.19 + k*0.029, 0.058, 0.105]], 0.02), 0.0014, { rad: 4 })); for (const [y, z] of [[0.058, 0.105], [0.058, -0.105], [0.004, 0.07], [0.004, -0.07]]) b.add(wire, pipe([[-0.20, y, z], [0.20, y, z]], 0.0024, { rad: 5 })); });
    for (let k = 0; k < 2; k++) b.add(ceramic, lathe([[0.0004, 0], [0.030, 0], [0.052, 0.022], [0.058, 0.042], [0.055, 0.042], [0.048, 0.024], [0.0004, 0.006]], { seg: 22 }), { p: [U.c + 0.115, sy + 0.012 + k*0.018, S - 0.19], c: 0.8 });
    // 후드
    const hx = mid(U.d, U.e), hw = U.d - U.e - 0.010, prof = [[0, 0], [0.42, 0], [0.42, 0.030], [0.33, 0.125], [0, 0.125]], hp = [], hi = [], hu = [];
    prof.forEach(([z, y], k) => { const [z2, y2] = prof[(k + 1) % prof.length], base = hp.length/3; for (const [a, zz, yy] of [[-1, z, y], [1, z, y], [1, z2, y2], [-1, z2, y2]]) { hp.push(hx + a*hw/2, 1.704 + yy, S - zz); hu.push(a*hw/2, zz + yy); } hi.push(base, base + 2, base + 1, base, base + 3, base + 2); });
    for (const s of [-1, 1]) { const base = hp.length/3; for (const [z, y] of prof) { hp.push(hx + s*hw/2, 1.704 + y, S - z); hu.push(z, y); } for (let k = 1; k < 4; k++) s > 0 ? hi.push(base, base + k, base + k + 1) : hi.push(base, base + k + 1, base + k); }
    const hood = kit.geometry(hp, null, hu, hi); b.add(enamel, hood, { c: 0.80 }); b.add(dark, rbox(hw - 0.05, 0.004, 0.30, { s: 1, r: 0.001 }), { p: [hx, 1.703, S - 0.19], c: 0.8 }); for (let k = 0; k < 3; k++) b.add(dark, rbox(0.018, 0.012, 0.006, { s: 1, r: 0.002 }), { p: [hx - 0.09 + k*0.028, 1.720, S - 0.421], c: 1 });
    // 매달린 철망 선반
    const rx0 = -2.07, rx1 = -2.70, ry = 1.290, rz = S - 0.165;
    for (const x of [rx0, rx1]) { b.add(wire, pipe(bend([[x, y0, S - 0.03], [x, ry, S - 0.03], [x, ry, rz], [x, y0, rz]], 0.010), 0.0026, { rad: 6 })); b.add(wire, pipe([[x, y0 - 0.055, S - 0.03], [x, y0 - 0.055, rz]], 0.0018, { rad: 5 })); }
    for (let k = 0; k <= 7; k++) b.add(wire, pipe([[rx0, ry, S - 0.03 - k*0.0193], [rx1, ry, S - 0.03 - k*0.0193]], k % 7 ? 0.0013 : 0.0026, { rad: 5 })); for (let k = 1; k < 8; k++) b.add(wire, pipe([[rx0 + (rx1 - rx0)*k/8, ry, S - 0.03], [rx0 + (rx1 - rx0)*k/8, ry, rz]], 0.0013, { rad: 4 }));
    b.add(steel, lathe([[0.0004, 0.060], [0.030, 0.058], [0.050, 0.040], [0.057, 0], [0.054, 0]].reverse(), { seg: 22 }), { p: [-2.25, ry + 0.003, S - 0.10], c: 0.8 });
    const plate = lathe([[0.0004, 0], [0.040, 0], [0.066, 0.012], [0.069, 0.014], [0.064, 0.015], [0.0004, 0.005]], { seg: 24 }); b.add(kit.aged(null, { color: 0x7c241c, roughness: 0.35, grime: 0.4 }), plate, { p: [-2.485, ry + 0.003, S - 0.098] }); b.add(ceramic, plate.clone(), { p: [-2.510, ry + 0.012, S - 0.100], c: 1.15 }); b.add(ceramic, plate.clone(), { p: [-2.500, ry + 0.022, S - 0.100], c: 1.15 });
    // 걸린 국자
    b.add(steel, pipe(curve([[-2.43, ry + 0.006, rz], [-2.432, ry - 0.02, rz - 0.004], [-2.430, ry - 0.09, rz - 0.002], [-2.434, ry - 0.14, rz]], 12), (t) => 0.0034 + 0.0012*t, { rad: 6, flat: 1.6 }), { c: 0.6 }); b.add(steel, ball(0.024, { sy: 1.2, squash: 0.45 }), { p: [-2.435, ry - 0.165, rz], c: 0.55 });
    b.build(uppers, { name: 'uppers' });
  }

  /* ------------------------------------------------------------ 식탁 */
  const table = sub('table'); table.position.set((TABLE.x0 + TABLE.x1)/2, 0, (TABLE.z0 + TABLE.z1)/2);
  const TW = TABLE.x0 - TABLE.x1, TL = TABLE.z0 - TABLE.z1, TH = TABLE.h;
  // 표적 이미지의 자리: s 는 남쪽 벽에서 북으로, t 는 동쪽 모서리에서 서로
  const at = (s, t, y = 0) => [TW/2 - t, TH + y, TL/2 - s];
  {
    const b = kit.batch(), slab = (w, l, y0, y1, r, mat, c) => { // 모서리가 둥근 판
      const ring = (k, y) => { const pts = [], a = w/2 - k, d = l/2 - k, rr = Math.max(0.004, r - k); for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, HP], [-1, -1, Math.PI], [1, -1, Math.PI*1.5]]) for (let i = 0; i <= 6; i++) { const th = a0 + i/6*HP; pts.push([sx*(a - rr) + Math.cos(th)*rr, y, sz*(d - rr) + Math.sin(th)*rr]); } return pts; };
      const g = loft([ring(0.004, y0), ring(0, y0 + 0.004), ring(0, y1 - 0.004), ring(0.0012, y1 - 0.0012), ring(0.004, y1)], { closeStart: true, closeEnd: true }), P = g.attributes.position, U = g.attributes.uv; for (let k = 0; k < P.count; k++) if (Math.abs(g.attributes.normal.getY(k)) > 0.6) U.setXY(k, P.getX(k), P.getZ(k)); b.add(mat, g, { c });
    };
    slab(TW, TL, TH - 0.036, TH, 0.055, laminate, 1); // 상판
    for (let k = 0; k < 4; k++) slab(TW + 0.006, TL + 0.006, TH - 0.0350 + k*0.0080, TH - 0.0350 + k*0.0080 + 0.0058, 0.058, frameLight, 0.55); // 골이 진 금속 테두리
    slab(TW - 0.10, TL - 0.10, TH - 0.090, TH - 0.034, 0.04, frameLight, 0.75);
    for (const [x, z] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) { const px = x*(TW/2 - 0.052), pz = z*(TL/2 - 0.055); b.add(frameLight, pipe([[px, TH - 0.03, pz], [px + x*0.010, 0.012, pz + z*0.010]], 0.0185, { rad: 14 })); b.add(dark, cyl(0.021, 0.020, 0.018, { seg: 14 }), { p: [px + x*0.010, 0, pz + z*0.010], c: 1.4 }); }
    b.build(table, { name: 'table' });
  }
  const bowl = (r, h) => lathe([[0.0004, 0], [r*0.60, 0], [r*0.63, 0.003], [r*0.84, h*0.16], [r*0.95, h*0.40], [r*0.99, h*0.70], [r, h], [r*0.970, h + 0.0014], [r*0.955, h*0.72], [r*0.90, h*0.42], [r*0.76, h*0.20], [0.0004, h*0.10]], { seg: 32, crease: 0.9 });
  const meal = sub('meal', table);
  {
    const b = kit.batch(), mark = (s, t, rx, rz = rx, a = 0.62, dx = 0.016, dz = 0.020) => { const p = at(s, t, 0.0012); b.add(kit.shadowMaterial(), kit.contact(rx, rz, a), { p: [p[0] + dx, p[1], p[2] + dz], cast: false }); }; // 그늘은 광원 반대쪽(남동)으로 조금 밀린다
    // 냄비와 받침, 비스듬히 걸친 뚜껑
    mark(0.545, 0.255, 0.165, 0.165); b.at({ p: at(0.545, 0.255), r: [0, 1.85, 0], s: [0.86, 0.80, 0.86] }, () => {
      b.add(kit.aged('woodLight', { color: [0.62, 0.40, 0.28], grime: 0.6 }), cyl(0.128, 0.130, 0.008, { seg: 30 }));
      b.at({ p: [0, 0.008, 0] }, () => {
        const r = 0.115, h = 0.098; b.add(tin, lathe([[0.0004, 0], [r*0.92, 0], [r*0.99, 0.006], [r, 0.018], [r, h - 0.006], [r + 0.005, h], [r + 0.002, h + 0.003], [r - 0.004, h - 0.002], [r - 0.006, 0.02], [0.0004, 0.012]], { seg: 40 }), { c: 1.18 });
        b.add(stew, lathe([[0.0004, 0.074], [0.05, 0.0735], [r - 0.006, 0.072]].reverse(), { seg: 32, crease: 2, wobble: 0 }));
        for (let k = 0; k < 20; k++) { const a = rnd()*6.28, q = Math.sqrt(rnd())*r*0.86, big = rnd() < 0.18; b.add(food, rbox(big ? 0.022 : ran(0.012, 0.030), big ? 0.012 : 0.006, big ? 0.018 : ran(0.006, 0.013), { r: 0.004, s: 1 }), { p: [Math.cos(a)*q, 0.073 + ran(0, 0.004), Math.sin(a)*q], r: [ran(-0.3, 0.3), rnd()*6, ran(-0.3, 0.3)], c: big ? 0xa8854e : [0x9c5a24, 0x8a4a1e, 0xb8742e, 0x967238][k % 4] }); }
        for (const s of [-1, 1]) { b.add(tin, rbox(0.020, 0.018, 0.036, { r: 0.004 }), { p: [s*(r + 0.008), h - 0.022, 0], c: 0.6 }); b.add(dark, pipe(bend([[s*(r + 0.010), h - 0.020, -0.034], [s*(r + 0.042), h - 0.012, -0.030], [s*(r + 0.042), h - 0.012, 0.030], [s*(r + 0.010), h - 0.020, 0.034]], 0.016), 0.0085, { rad: 9, flat: 1.25 }), { c: 1.1 }); }
      });
    });
    b.at({ p: at(0.405, 0.235, 0.064), r: [0.40, 0, -0.14], s: 0.90 }, () => { b.add(tin, lathe([[0.119, 0], [0.122, 0.003], [0.116, 0.010], [0.085, 0.024], [0.040, 0.032], [0.0004, 0.034]], { seg: 40, crease: 1 }), { c: 0.62 }); b.add(tin, lathe([[0.116, 0.0060], [0.1205, 0.0055], [0.1235, 0.0020], [0.1225, -0.0010], [0.118, -0.0010]].reverse(), { seg: 40 }), { c: 2.2 }); b.add(tin, lathe([[0.0004, 0.0315], [0.040, 0.030], [0.085, 0.022], [0.119, 0.001]].reverse().map(([r, y]) => [r, y]), { seg: 32 }), { s: [1, -1, 1], p: [0, 0.031, 0], c: 0.5 }); b.add(dark, lathe([[0.0004, 0.030], [0.010, 0.032], [0.009, 0.044], [0.020, 0.050], [0.021, 0.058], [0.014, 0.063], [0.0004, 0.064]], { seg: 20 }), { c: 1.2 }); });
    // 공기: 빈 그릇, 먹다 만 밥 두 그릇
    const rice = (p, r, top, eaten) => { b.add(riceMat, lathe([[r, top - 0.004], [r*0.80, top + 0.006], [r*0.45, top + 0.011], [0.0004, top + 0.012]], { seg: 22, crease: 2, wobble: 0.03 }), { p, c: 0xbdb8a9 }); const g = ball(0.0026, { seg: 6, sy: 0.6 }); for (let k = 0; k < (kit.low ? 30 : 110); k++) { const a = rnd()*6.28, q = Math.sqrt(rnd())*r*0.93; if (eaten && Math.cos(a - 2.4)*q > r*0.35) continue; b.add(food, g, { p: [p[0] + Math.cos(a)*q, p[1] + top + 0.012*(1 - (q/r)**2) - 0.0022 + ran(0, 0.0024), p[2] + Math.sin(a)*q], r: [ran(-0.35, 0.35), rnd()*3, 0], s: [1, 1, 1.9], cast: false, c: k % 3 ? 0xd9d4c6 : 0xaaa595 }); } };
    for (const [s, t, r, h, fill] of [[0.290, 0.095, 0.059, 0.056, 0], [0.730, 0.110, 0.062, 0.058, 1], [0.950, 0.345, 0.058, 0.056, 2]]) { mark(s, t, r*1.35, r*1.35, 0.7); b.add(tin, bowl(r, h), { p: at(s, t), c: 1.05 }); if (fill) rice(at(s, t), r*0.93, h*(fill === 1 ? 0.95 : 0.88), fill === 2); }
    // 반찬
    for (const [s, t, c] of [[0.780, 0.265, 0], [0.710, 0.350, 1]]) { mark(s, t, 0.072, 0.072, 0.6); b.add(ceramic, lathe([[0.0004, 0], [0.032, 0], [0.036, 0.004], [0.054, 0.020], [0.056, 0.022], [0.052, 0.0225], [0.034, 0.008], [0.0004, 0.006]], { seg: 28 }), { p: at(s, t), s: 1.12, c: 0.95 }); b.add(food, lathe([[0.043, 0.012], [0.034, 0.019], [0.018, 0.026], [0.0004, 0.029]], { seg: 20, crease: 2, wobble: 0.10 }), { p: at(s, t), c: c ? 0x8c5a2c : 0x966634 }); for (let k = 0; k < 46; k++) { const a = rnd()*6.28, q = Math.sqrt(rnd())*0.041, p = at(s, t, 0.012 + ran(0.75, 1.1)*0.019*(1 - (q/0.047)**2)); b.add(food, rbox(ran(0.007, 0.015), ran(0.003, 0.007), ran(0.005, 0.010), { r: 0.0025, s: 1 }), { p: [p[0] + Math.cos(a)*q, p[1], p[2] + Math.sin(a)*q], r: [rnd(), rnd()*6, rnd()], c: (c ? [0xb06a34, 0x9c5a2a, 0xbc7c44] : [0xc2863a, 0xa88040, 0xb06c30, 0xc89848])[k % (c ? 3 : 4)] }); } }
    // 빈 접시, 컵, 수저
    mark(0.920, 0.125, 0.072, 0.072, 0.6); b.add(tin, lathe([[0.0004, 0.002], [0.046, 0], [0.057, 0.008], [0.061, 0.009], [0.058, 0.011], [0.047, 0.004], [0.0004, 0.004]], { seg: 30 }), { p: at(0.920, 0.125), c: 1.05 }); for (let k = 0; k < (kit.low ? 20 : 70); k++) { const a = rnd()*6.28, q = Math.sqrt(rnd())*0.045, p = at(0.920, 0.125, 0.0042); b.add(food, rbox(ran(0.003, 0.011), 0.0020, ran(0.002, 0.007), { r: 0.0008, s: 1 }), { p: [p[0] + Math.cos(a)*q, p[1], p[2] + Math.sin(a)*q], r: [0, rnd()*6, 0], c: [0x6e5a3a, 0x8c7a54, 0x4c3a26, 0x9a8a66][k % 4], cast: false }); }
    mark(0.860, 0.505, 0.055, 0.055, 0.7); b.at({ p: at(0.860, 0.505), r: [0, 2.35, 0], s: [1, 1.12, 1] }, () => { b.add(mug, lathe([[0.0004, 0], [0.036, 0], [0.039, 0.004], [0.040, 0.088], [0.0385, 0.090], [0.036, 0.088], [0.035, 0.010], [0.0004, 0.008]], { seg: 28 }), { c: 1.30 }); b.add(mug, pipe(curve([[0.038, 0.072, 0], [0.058, 0.074, 0], [0.066, 0.050, 0], [0.056, 0.026, 0], [0.037, 0.022, 0]], 16), 0.0052, { rad: 8, flat: 1.4 }), { c: 1.25 }); b.add(stew, lathe([[0.0355, 0.040], [0.0004, 0.040]], { seg: 20 }), { c: 0.35 }); });
    const spoon = (p, r) => b.at({ p, r, s: 0.80 }, () => { b.add(tin, pipe(curve([[0, 0.0035, 0.10], [0, 0.0030, 0.02], [0, 0.0045, -0.055], [0, 0.006, -0.066]], 12), (t) => 0.0030 - 0.0006*Math.sin(t*3.1), { rad: 7, flat: 1.7 }), { c: 1.7 }); b.add(tin, lathe([[0.0004, -0.0030], [0.012, 0], [0.0185, 0.0055], [0.0175, 0.0060], [0.0115, 0.0015], [0.0004, -0.0015]], { seg: 20, squash: 1.35 }), { p: [0, 0.004, -0.088], c: 1.5 }); });
    spoon(at(0.392, 0.082), [0, 1.50, 0]); spoon(at(0.930, 0.385, 0), [0, 0.05, 0]);
    for (const d of [0, 0.013]) b.add(kit.aged(null, { color: 0xb08a55, roughness: 0.5, grime: 0.35 }), pipe([[-0.095, 0.0035, 0], [0.095, 0.0035, 0]], (t) => 0.0019 + 0.0013*t, { rad: 6 }), { p: at(0.806 + d, 0.115), r: [0, 0.05 + d*4, 0] });
    for (const [s, t, w] of [[0.16, 0.30, 0.10], [0.60, 0.10, 0.05], [1.00, 0.20, 0.04]]) { const p = at(s, t, 0.0008); b.add(kit.shadowMaterial(), kit.contact(w, w*0.55, 0.30, 0.7), { p, r: [0, rnd()*3, 0], cast: false }); } // 국물 자국
    b.build(meal, { name: 'meal' }).forEach((m) => { if (m.material.isShaderMaterial) { m.castShadow = m.receiveShadow = false; m.renderOrder = 1; } });
  }

  /* ------------------------------------------------------------ 의자 3개 */
  const chairs = [0, 1, 2].map((k) => {
    const g = sub(`chair_${k}`); g.scale.setScalar(0.9); const b = kit.batch(), sh = 0.445;
    const plate = (w0, w1, d, r, t, bow) => { // 앞뒤 폭이 다른 합판. 가장자리로 갈수록 휜다
      const s = new THREE.Shape(), q = [[-w0/2, d/2], [w0/2, d/2], [w1/2, -d/2], [-w1/2, -d/2]]; q.forEach(([x, y], i) => { const [px, py] = q[(i + 3) % 4], [nx, ny] = q[(i + 1) % 4], l0 = Math.hypot(px - x, py - y), l1 = Math.hypot(nx - x, ny - y), a = [x + (px - x)*r/l0, y + (py - y)*r/l0], c = [x + (nx - x)*r/l1, y + (ny - y)*r/l1]; i ? s.lineTo(...a) : s.moveTo(...a); s.quadraticCurveTo(x, y, ...c); }); s.closePath();
      const e = new THREE.ExtrudeGeometry(s, { depth: t - 0.006, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2, curveSegments: 6, steps: 1 });
      // 휘어지도록 폭 방향으로 잘게 나눈다
      const src = e.attributes.position, out = [], cut = (tri, axis, lines) => { let list = [tri]; for (const c of lines) { const next = []; for (const T3 of list) { const pos = T3.filter((p) => p[axis] > c + 1e-6), neg = T3.filter((p) => p[axis] < c - 1e-6); if (!pos.length || !neg.length) { next.push(T3); continue; } const side = [[], []]; for (let i = 0; i < 3; i++) { const p = T3[i], n = T3[(i + 1) % 3], ps = p[axis] >= c, ns = n[axis] >= c; side[ps ? 0 : 1].push(p); if (ps !== ns) { const u = (c - p[axis])/(n[axis] - p[axis]), m = p.map((v, j) => v + (n[j] - v)*u); side[0].push(m); side[1].push(m); } } for (const poly of side) for (let i = 1; i < poly.length - 1; i++) next.push([poly[0], poly[i], poly[i + 1]]); } list = next; } return list; };
      const lines = [-0.13, -0.08, -0.03, 0.03, 0.08, 0.13], P3 = (i) => [src.getX(i), src.getY(i), src.getZ(i)], idx = e.index ? e.index.array : Array.from({ length: src.count }, (_, i) => i);
      for (let i = 0; i < idx.length; i += 3) out.push(...cut([P3(idx[i]), P3(idx[i + 1]), P3(idx[i + 2])], 0, lines)); e.dispose();
      const p = [], n = [], uv = [], ix = [], ed = [], A = new THREE.Vector3(), B = new THREE.Vector3(); let v = 0;
      for (const t3 of out) { const f = t3.map(([x, y, z]) => [x, y, z + bow*x*x]); A.set(f[1][0] - f[0][0], f[1][1] - f[0][1], f[1][2] - f[0][2]); B.set(f[2][0] - f[0][0], f[2][1] - f[0][1], f[2][2] - f[0][2]); A.cross(B); if (A.lengthSq() < 1e-16) continue; A.normalize(); const face = Math.abs(A.z) > 0.8; f.forEach((q3) => { p.push(...q3); if (face) { const sx = -2*bow*q3[0]*Math.sign(A.z), l = Math.hypot(sx, 1); n.push(sx/l, 0, Math.sign(A.z)/l); } else n.push(A.x, A.y, A.z); uv.push(q3[0] + k*0.31, q3[1] + q3[2]); ed.push(face ? 0 : 1); ix.push(v++); }); }
      return kit.geometry(p, n, uv, ix, ed);
    };
    // 로컬: 앉는 사람이 +z 를 본다. 등받이는 -z
    b.add(ply, plate(0.385, 0.350, 0.375, 0.075, 0.013, -0.10), { p: [0, sh + 0.013, 0.010], r: [HP, 0, 0], c: k < 2 ? [0.56, 0.49, 0.42] : [0.94, 1.00, 1.12] }); b.add(ply, plate(0.372, 0.402, 0.215, 0.045, 0.012, 0.42), { p: [0, 0.752, -0.216], r: [-0.17, 0, 0], c: k < 2 ? [0.50, 0.38, 0.28] : [0.95, 0.88, 0.80] });
    for (const s of [-1, 1]) {
      b.add(frame, pipe(bend([[s*0.205, 0.012, 0.215], [s*0.176, sh - 0.012, 0.165], [s*0.170, sh - 0.012, -0.150], [s*0.172, 0.60, -0.205], [s*0.176, 0.845, -0.252], [0, 0.852, -0.252]], 0.055, 7), 0.0112, { rad: 10, cap: true }));
      b.add(frame, pipe(bend([[s*0.198, 0.012, -0.235], [s*0.168, sh - 0.030, -0.075], [0, sh - 0.030, -0.075]], 0.045, 6), 0.0108, { rad: 10 }));
      for (const [x, z] of [[s*0.206, 0.217], [s*0.199, -0.237]]) b.add(dark, cyl(0.0145, 0.0135, 0.020, { seg: 12 }), { p: [x, 0, z], c: 1.2 });
      for (const [y, z, r] of [[sh + 0.0135, 0.125, 0], [sh + 0.0135, -0.115, 0]]) b.add(steel, ball(0.0062, { sy: 0.4, seg: 10 }), { p: [s*0.130, y, z], r: [r, 0, 0], c: 0.6 });
      for (const y of [0.700, 0.790]) b.add(steel, ball(0.0060, { sy: 0.4, seg: 10 }), { p: [s*0.150, y, -0.186 - (y - 0.745)*0.17], r: [HP, 0, 0], c: 0.6 });
    }
    b.add(frame, pipe([[-0.196, 0.165, 0.196], [0.196, 0.165, 0.196]], 0.0085, { rad: 8 })); b.add(frame, pipe([[-0.188, 0.165, -0.182], [0.188, 0.165, -0.182]], 0.0085, { rad: 8 }));
    b.build(g, { name: `chair_${k}` }); return g;
  });
  // 식탁과 안쪽 의자 둘은 한 덩어리로, 빠져나온 의자는 따로 막는다
  const tableBox = kit.box3(TABLE.x1, 0, TABLE.z1, -1.10, TH, S), looseBox = kit.box3(0, 0, 0, 0, 0, 0), sideBox = kit.box3(0, -9, 0, 0, -9, 0); colliders.push(tableBox, looseBox, sideBox);

  /* ------------------------------------------------------------ 냉장고 */
  const F = { x0: -3.18, x1: -2.580, z0: -2.395, z1: -1.750, h: 1.62, split: 1.130 }, FW = F.z1 - F.z0;
  const fridge = sub('fridge'), lower = sub('fridge_door', fridge);
  const noteColors = [0xd2d0d2, 0xc0cdb8, 0xcfbfbb, 0xb0c8cb, 0xd0cca8, 0xd2b6b6], postits = [];
  const noteMat = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ roughness: 0.92, side: THREE.DoubleSide })), { color: 'diffuseColor.rgb *= 0.78 + 0.34*k3.g; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.52, 0.36), smoothstep(0.5, 0.8, k2.r*0.6 + k4.b*0.4)*(0.35 + 0.6*uAge));', bump: false });
  const curl = (a, b) => (u, v) => a*(1 - v)*(1 - v)*(1 - u) + b*(1 - v)*(1 - v)*u + 0.0012;
  // 문 앞면(+x)에 붙는 쪽지. dz: 문의 남쪽(손잡이 쪽) 끝에서, y: 바닥에서
  const stick = (b, sb, x, z, y, c, size = 0.080, rotz = ran(-0.1, 0.1)) => { b.add(noteMat, sheet(size, size, { nx: 4, ny: 4, shape: curl(ran(0.004, 0.014), ran(0.004, 0.014)) }), { p: [x + 0.0012, y, z], r: [0, HP, rotz], c, cast: false }); sb.add(kit.shadowMaterial(), kit.castQuad([[-size/2, -size/2 - 0.009, 0], [size/2 + 0.004, -size/2 - 0.011, 0], [size/2 + 0.004, size/2, 0], [-size/2, size/2, 0]], [0, 0, 100], 0, { soft: 0.006, alpha: 0.5 }), { p: [x + 0.0006, y, z], r: [0, HP, rotz], cast: false }); };
  {
    const b = kit.batch(), sb = kit.batch(), D = F.x1 - F.x0, cx = (F.x0 + F.x1)/2, cz = (F.z0 + F.z1)/2, t = 0.045;
    // 겉: 옆판, 뒤판, 윗판, 바닥. 냉장실은 비어 있다
    for (const [z, c] of [[F.z1 - t/2, 1], [F.z0 + t/2, 0.9]]) b.add(enamel, rbox(D, F.h - 0.05, t, { r: 0.006, band: 0.05 }), { p: [cx, 0.05 + (F.h - 0.05)/2, z], c });
    b.add(enamel, rbox(D, 0.05, FW - 0.002, { r: 0.006 }), { p: [cx, F.h - 0.025, cz] }); b.add(enamel, rbox(0.03, F.h - 0.06, FW - 0.01, { r: 0.004 }), { p: [F.x0 + 0.015, F.h/2, cz], c: 0.7 }); b.add(enamel, rbox(D, 0.055, FW - 0.002, { r: 0.004 }), { p: [cx, 0.078, cz], c: 0.8 }); b.add(enamel, rbox(D, F.h - F.split - 0.05, FW - 0.02, { r: 0.004, s: 1 }), { p: [cx, (F.h + F.split)/2, cz], c: 0.8 });
    b.add(dark, rbox(D - 0.04, 0.05, FW - 0.05, { r: 0.004, s: 1 }), { p: [cx - 0.01, 0.028, cz], c: 1 });
    // 안: 라이너, 선반, 남은 음식
    const y0 = 0.108, y1 = F.split - 0.012, zi0 = F.z0 + t, zi1 = F.z1 - t, xb = F.x0 + 0.07;
    b.add(liner, kit.wallPanel({ axis: 'x', at: xb, n: 1, u: [zi0, zi1], y: [y0, y1], ao: { lo: 0.2, hi: 0.2, top: 0, bottom: 0.3 } })); b.add(liner, kit.wallPanel({ axis: 'z', at: zi0 + 0.0005, n: 1, u: [xb, F.x1], y: [y0, y1], ao: { lo: 0.2, hi: 0, top: 0, bottom: 0.3 } })); b.add(liner, kit.wallPanel({ axis: 'z', at: zi1 - 0.0005, n: -1, u: [xb, F.x1], y: [y0, y1], ao: { lo: 0.2, hi: 0, top: 0, bottom: 0.3 } }));
    b.add(liner, sheet(F.x1 - xb, zi1 - zi0), { p: [(xb + F.x1)/2, y0 + 0.0005, (zi0 + zi1)/2], r: [-HP, 0, 0] }); b.add(liner, sheet(F.x1 - xb, zi1 - zi0), { p: [(xb + F.x1)/2, y1, (zi0 + zi1)/2], r: [HP, 0, 0] });
    for (const y of [0.90, 0.655, 0.385]) { for (let k = 0; k <= 15; k++) b.add(liner, pipe([[xb + 0.01, y, zi0 + 0.02 + (zi1 - zi0 - 0.04)*k/15], [F.x1 - 0.05, y, zi0 + 0.02 + (zi1 - zi0 - 0.04)*k/15]], 0.0020, { rad: 4, cap: false }), { c: 0.75 }); for (const x of [xb + 0.02, F.x1 - 0.05]) b.add(liner, pipe([[x, y, zi0], [x, y, zi1]], 0.0036, { rad: 6 }), { c: 0.8 }); b.add(liner, rbox(0.010, 0.026, zi1 - zi0, { r: 0.003 }), { p: [F.x1 - 0.045, y + 0.004, (zi0 + zi1)/2] }); }
    b.add(liner, rbox(0.36, 0.17, zi1 - zi0 - 0.03, { r: 0.012 }), { p: [F.x1 - 0.25, y0 + 0.10, (zi0 + zi1)/2], c: 0.36 }); // 야채칸
    const box = (x, y, z, w, h, d, c, m = plastic) => b.add(m, rbox(w, h, d, { r: 0.008 }), { p: [x, y + h/2, z], r: [0, ran(-0.2, 0.2), 0], c });
    box(-2.78, 0.903, -1.95, 0.16, 0.075, 0.13, 0xc88a70); box(-2.82, 0.903, -2.19, 0.18, 0.11, 0.15, 0xd8e4de); box(-2.76, 0.658, -2.17, 0.17, 0.08, 0.17, 0xf0eedc); box(-2.84, 0.388, -1.98, 0.20, 0.09, 0.17, 0xccd8d2);
    b.add(ceramic, bowl(0.085, 0.055), { p: [-2.74, 0.658, -1.95], c: 0.85 }); b.add(food, lathe([[0.075, 0.046], [0.05, 0.064], [0.0004, 0.074]], { seg: 20, crease: 2, wobble: 0.06 }), { p: [-2.74, 0.658, -1.95], c: 0xc9c4ae }); for (let k = 0; k < 9; k++) b.add(food, rbox(0.03, 0.018, 0.026, { r: 0.007 }), { p: [-2.74 + ran(-0.04, 0.04), 0.725 + ran(0, 0.012), -1.95 + ran(-0.045, 0.045)], r: [rnd(), rnd()*6, rnd()], c: [0xbfb9a2, 0x7d8a5a, 0xaaa184][k % 3] });
    b.add(kit.aged(null, { color: 0x3d4a35, roughness: 0.18, grime: 0.3 }), lathe([[0.0004, 0], [0.036, 0], [0.038, 0.01], [0.038, 0.15], [0.015, 0.20], [0.014, 0.235], [0.0004, 0.236]], { seg: 20 }), { p: [-2.71, 0.388, -2.22] });
    // 냉동실 문
    b.add(enamel, rbox(0.062, F.h - F.split - 0.006, FW, { r: 0.012, s: 3, band: 0.06 }), { p: [F.x1 + 0.033, (F.h + F.split)/2, cz], c: 0.82 });
    const fx = F.x1 + 0.0645;
    b.add(enamel, rbox(0.030, 0.40, 0.030, { r: 0.007, s: 2 }), { p: [fx + 0.018, F.split + 0.225, F.z1 - 0.048], c: 1.06 }); b.add(dark, rbox(0.004, 0.40, 0.010, { r: 0.001, s: 1 }), { p: [fx + 0.001, F.split + 0.225, F.z1 - 0.064], c: 6 });
    b.add(steel, rbox(0.004, 0.026, 0.078, { r: 0.0018 }), { p: [fx + 0.0015, F.h - 0.075, F.z0 + 0.105], c: 1.3 });
    [[0.195, 0.180, 0], [0.400, 0.210, 1], [0.525, 0.275, 2], [0.287, 0.270, 3], [0.182, 0.310, 4], [0.435, 0.395, 5]].forEach(([dz, dy, c]) => stick(b, sb, fx, F.z1 - dz, F.h - dy, noteColors[c]));
    // 뒤로 빠진 전선과 콘센트
    b.add(cable, pipe(curve([[F.x0 + 0.05, 0.10, F.z0 - 0.005], [-2.62, 0.02, F.z0 - 0.012], [-2.44, 0.03, N + 0.045], [-2.38, 0.14, N + 0.05], [-2.37, 0.21, N + 0.030]], 28), 0.0042, { rad: 6 }), { c: 14 }); b.add(plastic, rbox(0.075, 0.120, 0.012, { r: 0.004 }), { p: [-2.37, 0.25, N + 0.011], c: 0.9 }); b.add(plastic, rbox(0.032, 0.030, 0.026, { r: 0.006 }), { p: [-2.37, 0.228, N + 0.026], c: 0.8 });
    b.build(fridge, { name: 'fridge' }); sb.build(fridge, { name: 'fridge_shades', cast: false, receive: false }).forEach((m) => { m.renderOrder = 1; });
  }
  { // 열린 냉장실 문. 경첩은 북쪽
    const b = kit.batch(), sb = kit.batch(), h = F.split - 0.085, y = 0.080 + h/2; lower.position.set(F.x1 + 0.004, 0, F.z0 + 0.004);
    b.add(enamel, rbox(0.058, h, FW, { r: 0.013, s: 3, band: 0.06 }), { p: [0.031, y, FW/2], c: [0.74, 0.69, 0.55] });
    b.add(liner, rbox(0.012, h - 0.05, FW - 0.05, { r: 0.004 }), { p: [-0.002, y, FW/2], c: 0.95 }); for (const yy of [0.86, 0.60, 0.30]) { b.add(liner, rbox(0.085, 0.010, FW - 0.10, { r: 0.003 }), { p: [-0.045, yy, FW/2] }); b.add(liner, rbox(0.008, 0.055, FW - 0.10, { r: 0.003 }), { p: [-0.086, yy + 0.028, FW/2], c: 0.9 }); }
    for (let k = 0; k < 6; k++) b.add(ceramic, ball(0.021, { sy: 1.25, seg: 14 }), { p: [-0.045, 0.890, 0.12 + k*0.052], c: 0xc79d7c }); b.add(plastic, rbox(0.055, 0.12, 0.055, { r: 0.010 }), { p: [-0.045, 0.927, FW - 0.11], c: 0xc4a4a0 }); b.add(kit.aged(null, { color: 0x8c2f20, roughness: 0.3, grime: 0.4 }), lathe([[0.0004, 0], [0.030, 0], [0.031, 0.10], [0.014, 0.14], [0.013, 0.165], [0.0004, 0.166]], { seg: 18 }), { p: [-0.045, 0.606, 0.52] }); b.add(plastic, rbox(0.06, 0.15, 0.075, { r: 0.006 }), { p: [-0.045, 0.682, 0.22], c: 0xaab0a4 }); b.add(plastic, rbox(0.06, 0.17, 0.09, { r: 0.012 }), { p: [-0.045, 0.392, 0.50], c: 0xb9b4a0 });
    const fx = 0.0605; b.add(chrome, pipe(bend([[fx - 0.004, 1.080, FW - 0.052], [fx + 0.030, 1.065, FW - 0.052], [fx + 0.036, 0.90, FW - 0.050], [fx + 0.030, 0.700, FW - 0.050], [fx - 0.004, 0.675, FW - 0.050]], 0.03, 6), 0.0072, { rad: 9, flat: 1.5 }), { c: 0.85 });
    [[0.250, 0.200, 1], [0.460, 0.120, 5], [0.400, 0.290, 3], [0.285, 0.375, 2], [0.400, 0.425, 4]].forEach(([dz, dy, c]) => stick(b, sb, fx, FW - dz, F.split - 0.01 - dy, noteColors[c], 0.080, ran(-0.12, 0.12)));
    sb.add(kit.shadowMaterial(), kit.castQuad([[-0.09, -(FW + 0.01), 0], [0.085, -(FW + 0.005), 0], [0.085, 0.02, 0], [-0.09, 0.02, 0]], [0, 0, 100], 0, { soft: 0.045, alpha: 0.74 }), { p: [0, 0.0068, 0], r: [-HP, 0, 0], cast: false }); // 문 밑 그늘
    b.build(lower, { name: 'fridge_door' }); sb.build(lower, { name: 'fridge_door_shades', cast: false, receive: false }).forEach((m) => { m.renderOrder = 1; });
  }
  colliders.push(kit.box3(F.x0, 0, F.z0, F.x1 + 0.07, F.h, F.z1)); const doorBox = kit.box3(0, 0, 0, 0, 0, 0); colliders.push(doorBox);
  const openFridge = (a) => { lower.rotation.y = a*deg; const c = Math.cos(a*deg), s = Math.sin(a*deg); doorBox.min.set(F.x1, 0, F.z0); doorBox.max.set(F.x1 + 0.07 + s*FW, F.split, F.z0 + Math.max(0.10, c*FW + 0.02)); };

  /* 야간 근무 메모 (2회차 단서) */
  const memo = sub('night_shift_memo', fridge);
  {
    const tex = kit.canvas(256, 340, (g, w, h) => {
      const q = g.createLinearGradient(0, 0, w, h); q.addColorStop(0, '#d8cfb6'); q.addColorStop(1, '#b9ab88'); g.fillStyle = q; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(90,100,120,.35)'; g.lineWidth = 1.4; for (let y = 46; y < h - 10; y += 34) { g.beginPath(); g.moveTo(10, y); g.lineTo(w - 10, y); g.stroke(); }
      g.fillStyle = 'rgba(38,34,44,.9)'; g.font = '600 40px "Nanum Pen Script","Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif'; g.save(); g.translate(24, 92); g.rotate(-0.035); g.fillText('서연', 0, 0); g.fillText('오늘', 0, 68); g.fillText('야간 근무', 0, 136); g.fillRect(0, 148, 172, 3); g.restore(); g.fillStyle = 'rgba(120,84,44,.16)'; g.beginPath(); g.arc(190, 286, 44, 0, 7); g.arc(190, 286, 37, 0, 7, true); g.fill();
    });
    const mat = kit.keep(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, side: THREE.DoubleSide })), m = new THREE.Mesh(sheet(0.118, 0.157, { nx: 5, ny: 6, shape: curl(0.018, 0.010), uvRect: [0, 0, 1, 1] }), mat); m.receiveShadow = true; m.position.set(F.x1 + 0.072, 1.370, F.z1 - 0.330); m.rotation.set(0, HP, 0.035, 'YXZ'); memo.add(m);
    const magnet = new THREE.Mesh(cyl(0.013, 0.011, 0.007, { seg: 20 }), kit.mat({ color: 0x8c1f18, roughness: 0.35 })); magnet.position.set(F.x1 + 0.074, 1.435, F.z1 - 0.330); magnet.rotation.z = -HP; memo.add(magnet);
  }

  /* ------------------------------------------------------------ 천장등, 빛 */
  const shadeMat = kit.keep(new THREE.MeshStandardMaterial({ color: 0xb9ac8c, roughness: 0.5, emissive: 0xffe6c0, emissiveIntensity: 0.8 })); shadeMat.userData.live = true;
  { // 위가 막힌 법랑 갓. 천장으로 가는 빛을 가려 목표 이미지처럼 천장이 어둡다
    const b = kit.batch(), [lx, ly, lz] = LIGHT; b.add(enamel, lathe([[0.010, 0.115], [0.030, 0.112], [0.060, 0.098], [0.150, 0.062], [0.186, 0.052], [0.190, 0.046], [0.184, 0.046], [0.150, 0.056], [0.010, 0.080]], { seg: 32 }), { p: [lx, ly, lz], c: 0.16 }); b.add(dark, cyl(0.045, 0.052, 0.030, { seg: 20 }), { p: [lx, H - 0.030, lz] }); b.add(dark, cyl(0.012, 0.012, 0.08, { seg: 10 }), { p: [lx, ly + 0.105, lz] }); b.build(group, { name: 'lamp_shade', cast: false });
    const m = new THREE.Mesh(ball(0.052, { seg: 20 }), shadeMat); m.position.set(lx, ly + 0.010, lz); group.add(m);
  }
  const POWER = [0, 2.6, 2.7, 2.5, 2.2, 2.0];
  const lamp = new THREE.PointLight(0xfff0d4, POWER[1], 9, 1.85); lamp.position.set(...LIGHT); lamp.castShadow = true; group.add(lamp); lights.push(lamp);
  const cold = new THREE.PointLight(0xd2efe8, 0.60, 2.0, 1.7); cold.position.set(F.x1 - 0.06, 0.82, F.z1 - 0.20); cold.name = 'fridge'; group.add(cold); lights.push(cold);

  /* ------------------------------------------------------------ 회차별 변화 */
  const stages = {};
  { // 3회차부터: 싱크대 앞에 고인 물, 넘친 개수대
    const wet = kit.patch(kit.keep(new THREE.MeshStandardMaterial({ color: 0x0c0a08, roughness: 0.05, transparent: true, depthWrite: false })), { color: 'vec2 wq = kp.xz - vec2(-2.20, -1.12); float wd = length(wq*vec2(1.0, 1.35)) + (k2.r - 0.5)*0.50 + (k3.g - 0.5)*0.16; diffuseColor.a = (1.0 - smoothstep(0.30 + uAge*0.14, 0.34 + uAge*0.14, wd))*0.72;', bump: false });
    const g = sub('loop_3'), b = kit.batch(); b.add(wet, sheet(1.7, 1.3, { nx: 1, ny: 1 }), { p: [-2.20, 0.0045, -1.12], r: [-HP, 0, 0], cast: false });
    b.add(kit.keep(new THREE.MeshStandardMaterial({ color: 0x1a1610, roughness: 0.04, vertexColors: true })), loft([oval(0.195, 0.188, CT - 0.045, { n: 7, cx: -2.005, cz: S - 0.305 }), oval(0.02, 0.02, CT - 0.0449, { n: 2, cx: -2.005, cz: S - 0.305 })], { closeEnd: true })); b.build(g, { cast: false, name: 'water' }); g.children.forEach((m) => { m.renderOrder = 2; }); stages[3] = g;
  }
  const flock = (n, list) => { const g = sub(`notes_${n}`), b = kit.batch(), sb = kit.batch(); for (const [side, u, y] of list) { const c = noteColors[Math.floor(rnd()*6)], a = ran(-0.25, 0.25), p = side === 'n' ? [u, y, N + 0.006] : side === 's' ? [u, y, S - 0.012] : side === 'f' ? [u, y, F.z1 + 0.002] : [W + 0.006, y, u]; b.add(noteMat, sheet(0.070, 0.070, { nx: 4, ny: 4, shape: curl(ran(0.006, 0.022), ran(0.006, 0.022)) }), { p, r: [0, side === 'n' || side === 'f' ? 0 : side === 's' ? Math.PI : HP, a], order: 'YXZ', c, cast: false }); sb.add(kit.shadowMaterial(), kit.castQuad([[-0.036, -0.048, 0], [0.040, -0.048, 0], [0.036, 0.034, 0], [-0.034, 0.034, 0]], [0, 0, 100], 0, { soft: 0.007, alpha: 0.5 }), { p: [p[0], p[1], p[2]], r: [0, side === 'n' || side === 'f' ? 0 : side === 's' ? Math.PI : HP, a], order: 'YXZ' }); } b.build(g, { name: 'notes' }); sb.build(g, { cast: false, receive: false, name: 'note_shades' }).forEach((m) => { m.renderOrder = 1; }); return g; };
  const scatter = (side, n, u0, u1, y0, y1) => Array.from({ length: n }, () => [side, ran(u0, u1), ran(y0, y1)]);
  stages[2] = flock(2, scatter('f', 3, -2.95, -2.55, 0.9, 1.5)); stages[4] = flock(4, [...scatter('n', 14, -2.3, -1.2, 0.7, 1.9), ...scatter('f', 5, -3.0, -2.52, 0.5, 1.6)]); stages[5] = flock(5, [...scatter('n', 60, -3.2, -0.4, 0.25, 2.2), ...scatter('w', 10, -2.6, -2.0, 0.3, 2.2), ...scatter('s', 10, -1.6, -0.4, 1.55, 2.2)]);

  interactables.push({ id: 'night_shift_memo', label: '냉장고 메모', object: memo, type: 'clue', radius: 1.5, loops: [2] });

  let loop = 1, time = 0, blink = 0, next = 4, nextDrop = 0; const splash = new THREE.Vector3();
  function placeChairs(n) {
    CHAIRS[n].forEach(([x, z, yaw, roll = 0], k) => { const g = chairs[k]; g.position.set(x, roll ? H - 0.002 : 0, z); g.rotation.set(0, yaw*deg, roll*deg, 'YXZ'); });
    const [x, z, , roll] = CHAIRS[n][2]; if (roll) { looseBox.min.set(0, -9, 0); looseBox.max.set(0, -9, 0); } else { looseBox.min.set(x - 0.23, 0, z - 0.24); looseBox.max.set(x + 0.23, 0.86, z + 0.24); }
    if (n >= 4) { sideBox.min.set(-1.18, 0, -0.68); sideBox.max.set(-0.79, 0.80, -0.27); } else { sideBox.min.set(0, -9, 0); sideBox.max.set(0, -9, 0); }
  }
  return {
    id: 'kitchen', group, colliders, interactables, lights, hideSpots,
    setLoop(n) {
      n = Math.max(1, Math.min(5, n)); loop = n; kit.age.value = (n - 1)*0.24; placeChairs(n);
      for (const [k, g] of Object.entries(stages)) g.visible = n >= Number(k); memo.visible = n === 2;
      openFridge([0, 33, 30, 46, 18, 74][n]); lower.updateMatrixWorld();
      const [a, b, c, d] = doorsUp; a.rotation.y = -[0, 0, 0, 16, 34, 30][n]*deg; c.rotation.y = [0, 0, 0, 0, 14, 32][n]*deg; b.rotation.x = [0, 0, 0, 0, 0, 48][n]*deg; d.rotation.x = [0, 0, 0, 0, 0, 20][n]*deg;
      // 가구가 조금씩 어긋난다
      uppers.rotation.z = [0, 0, 0, 0, 0.012, 0.030][n]; uppers.position.set(0, [0, 0, 0, 0, 0.022, 0.052][n], 0); table.rotation.set([0, 0, 0, 0.008, 0.012, 0.026][n], [0, 0, 0, 0.02, 0.03, 0.05][n], 0);
      cold.color.set([0, 0xd2efe8, 0xbfeaf2, 0xb4ecd8, 0xa8e8b8, 0x9ce8a0][n]); lamp.color.set([0, 0xfff0d4, 0xffeccc, 0xffe6c0, 0xf4e4bc, 0xffcc98][n]); lamp.shadow.needsUpdate = true;
    },
    update(dt) {
      if (!group.visible) return; time += dt; const calm = !!state.settings?.reduceFlashing;
      if (!calm && loop >= 2 && (next -= dt) <= 0) { blink = ran(0.2, 0.7); next = ran(5, 15)/(loop - 0.5); } blink = Math.max(0, blink - dt);
      const k = blink > 0 ? 0.35 + 0.65*Math.abs(Math.sin(time*39)*Math.sin(time*13)) : 1; lamp.intensity = POWER[loop]*k; kit.glow.value = k*POWER[loop]/POWER[1]; shadeMat.emissiveIntensity = 0.8*k;
      const hum = calm ? 1 : loop >= 4 ? 0.75 + 0.25*Math.sin(time*2.1) : 1 + 0.03*Math.sin(time*50); cold.intensity = 0.62*hum;
      // 물방울: 맺혔다가 떨어진다
      const down = loop < 5, floor = loop >= 3 ? CT - 0.044 : basinY, top = spout.y - 0.006, H = top - floor, period = loop === 1 || loop === 2 ? 0.62 : 0.9;
      for (const m of drops) {
        m.userData.t += dt; const t = m.userData.t, k2 = drops.indexOf(m), fall = Math.sqrt(2*H/9.8);
        if (t < 0) { m.visible = false; continue; } let y;
        if (down) { if (t < 0.16) { y = top; m.scale.setScalar(0.4 + 0.6*t/0.16); } else { y = top - 4.9*(t - 0.16)**2; m.scale.set(0.8, 1 + (t - 0.16)*4, 0.8); } } else { y = floor + H*Math.min(1, t/1.4)**1.5; m.scale.set(0.9, 1.1, 0.9); }
        m.visible = true; m.position.set(spout.x + (k2 % 2 ? 0.0008 : -0.0006), y, spout.z);
        if (down ? t > 0.16 + fall : t > 1.4) { if (k2 === 0 && time > nextDrop) { events.emit('sound:play', { id: 'water_drop', position: splash.set(spout.x, floor, spout.z).clone() }); nextDrop = time + 0.4; } m.userData.t = -(period - 0.11*0) + (down ? 0.16 : 0); m.visible = false; }
      }
    },
    soundPlaces: { fridge: { x: (F.x0 + F.x1)/2, y: 0.4, z: (F.z0 + F.z1)/2 }, drip_kitchen: { x: spout.x, y: spout.y, z: spout.z } },
    dispose() { kit.dispose(group); },
  };
}
