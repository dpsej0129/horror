// 거실. 1회차는 docs/target/01.png, 5회차는 02.png.
// 벽, 바닥, 창은 core/shell.js 가 만든 것을 쓰고, 5회차에만 이 파일의 길어진 공간으로 바꾼다(남쪽 z 0 -> 17).
import { createKit, random, noise, fbm, smooth, clamp } from './_s2-kit.js';
import { drawPhoto } from './_s2-photo.js';
import { createStretch, STRETCH } from './_s2-stretch.js';

const SOFA = { x: 0.03, z: -2.9, length: 2.2, depth: 0.95, seat: 0.45 };
// 소파에 앉은 눈의 위치. 도현의 방문(x 2.6, z -12.6)은 복도 서쪽 벽면에 있어 여기서는 보이지 않는다.
const SEAT = { x: 0.62, y: 1.12, z: -3.05 };
const DOHYUN_DOOR = { x: 2.6, y: 1.2, z: -12.6 };

/* 회차별 상태 */
const LOOPS = {
  //    스탠드 밝기, 색, 갓 기울기  벽 손상   시계  들뜬 벽지  창빛   안개   사진 기울기
  1: { lamp: 1.00, warm: 0xffc68c, tilt: 0,    ruin: 0.00, clocks: 0,  flaps: 0,  cold: 0.0, mist: 0,    photo: 0.018, planks: 0 },
  2: { lamp: 0.72, warm: 0xffb478, tilt: 0.05, ruin: 0.22, clocks: 2,  flaps: 3,  cold: 0.5, mist: 0.10, photo: 0.075, planks: 0 },
  3: { lamp: 0.44, warm: 0xff9455, tilt: 0.16, ruin: 0.46, clocks: 8,  flaps: 8,  cold: 1.1, mist: 0.20, photo: 0.17,  planks: 7 },
  4: { lamp: 0.10, warm: 0xff7a48, tilt: 0.34, ruin: 0.72, clocks: 21, flaps: 16, cold: 2.0, mist: 0.42, photo: 'floor', planks: 18 },
  5: { lamp: 0,    warm: 0xff7a48, tilt: 0,    ruin: 1.00, clocks: 0,  flaps: 0,  cold: 0,   mist: 0,    photo: null,  planks: 0 },
};

export function createRoom(ctx) {
  const { THREE, materials, events, state } = ctx;
  const kit = createKit(ctx), { rbox, cushion, tube, lathe, post, extrude, sheet, crumple, Parts, phys, canvas, V, boxOf, tinted } = kit;
  const group = new THREE.Group(); group.name = 'living';
  const colliders = [], interactables = [], lights = [], hideSpots = [];
  const sub = (name, parent = group) => { const g = new THREE.Group(); g.name = name; parent.add(g); return g; };
  const dirt = (k = 0.35, f = 5, seed = 0) => (x, y, z) => 1 - k*0.5 + k*fbm(x*f + seed, y*f, z*f - seed, 3);

  /* ---------------------------------------------------------------- 소파 (벽 쪽이 x=0, 가운데가 z=0) */
  // 오래 앉아 닳은 겉감: 물체에 붙은 좌표로 큰 얼룩, 잔 얼룩, 가는 주름을 얹는다. 반복되는 무늬가 보이지 않는다
  const worn = (m) => {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uNoise = { value: materials.noise };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOwn; uniform sampler2D uNoise;').replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 q = vOwn; float a = texture2D(uNoise, vec2(q.z*0.33 + q.x*0.36, q.y*0.47 + q.x*0.20)).r, b = texture2D(uNoise, vec2(q.z*1.1 - q.y*0.6 + q.x*0.9, q.x*1.2 + q.y*1.3) + 0.37).g, c = texture2D(uNoise, vec2(q.z*3.7 + q.y*1.9, q.x*3.3 - q.y*3.1)).r;
          float w = texture2D(uNoise, vec2(q.z*0.85 + q.x*0.80, q.y*1.25 + q.x*0.3) + 0.61).g, fold = 1.0 - smoothstep(0.0, 0.075, abs(w - 0.5)), lift = smoothstep(0.02, 0.05, w - 0.5)*(1.0 - smoothstep(0.05, 0.11, w - 0.5));
          diffuseColor.rgb *= clamp(0.62 + 0.80*a, 0.55, 1.25)*clamp(0.70 + 0.62*b, 0.6, 1.25)*(0.86 + 0.28*c)*(1.0 - 0.11*fold)*(1.0 + 0.07*lift); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(0.70, 0.60, 0.47), smoothstep(0.50, 0.80, a*0.6 + b*0.4)*0.62); }`);
    };
    m.customProgramCacheKey = () => 's2-worn'; m.userData.local = true; return m;
  };
  const sofa = sub('sofa'), sofaBacks = [sub('backTwo', sofa), sub('backThree', sofa)], sofaTone = []; // 5회차에는 천의 누런 기를 뺀다
  {
    const p = new Parts(), L = SOFA.length/2, cloth = worn(tinted('upholstery', 2.12, 1.93, 1.68)), AW = 0.115;
    // 앞판과 뒤판
    p.add(cloth, rbox(0.78, 0.25, L*2 - 0.36, 0.02), { p: [0.51, 0.155, 0], c: (x, y) => 0.62 + 0.55*smooth(-0.13, 0.1, y) });
    p.add(cloth, tube([[0.905, 0.252, -L + 0.2], [0.907, 0.250, 0], [0.905, 0.252, L - 0.2]], 0.006), { c: 0.55 });
    p.add(cloth, rbox(0.15, 0.66, L*2 - 0.10, 0.05, { seg: 3 }), { p: [0.085, 0.39, 0], c: 0.8 });
    // 둥근 팔걸이: 단면을 x 방향으로 밀고 앞면에 판과 파이핑을 붙인다
    const prof = []; // [바깥쪽, 높이]
    prof.push([-0.098, 0.025], [-0.098, 0.16], [-0.096, 0.30], [-0.096, 0.42]);
    for (let k = 0; k <= 16; k++) { const a = Math.PI*0.94 - k/16*Math.PI*1.36; prof.push([0.022 + Math.cos(a)*0.122, 0.518 + Math.sin(a)*0.118]); }
    prof.push([0.098, 0.40], [0.100, 0.28], [0.106, 0.14], [0.116, 0.025]);
    for (const s of [-1, 1]) {
      const NX = kit.low ? 7 : 16, P = [], U = [], I = [], K = prof.length;
      for (let i = 0; i <= NX; i++) {
        const t = i/NX, x = 0.03 + t*0.895, e = smooth(0.94, 1, t)*0.012;
        prof.forEach(([o, y], k) => {
          const q = prof[Math.max(0, k - 1)], n = prof[Math.min(K - 1, k + 1)], l = Math.hypot(n[0] - q[0], n[1] - q[1]) || 1, nx = -(n[1] - q[1])/l, ny = (n[0] - q[0])/l;
          const d = 0.0055*fbm(x*8 + s*3, y*7, o*9, 3) + 0.004*(1 - Math.abs(noise(x*7, y*3 + s, 4)))**4 - e; // 주름
          P.push(x, y + ny*d - 0.010*Math.sin(Math.PI*t)*smooth(0.5, 0.62, y), s*(L - AW + (o + nx*d)));
          U.push(x, k*0.05 + s);
        });
      }
      for (let i = 0; i < NX; i++) for (let k = 0; k < K - 1; k++) { const a = i*K + k, b = a + K; if (s > 0) I.push(a, a + 1, b, b, a + 1, b + 1); else I.push(a, b, a + 1, b, b + 1, a + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
      p.add(cloth, kit.smoothNormals(g), { c: (x, y, z) => (0.62 + 0.42*smooth(0, 0.45, y))*(0.68 + 0.54*fbm(x*5, y*5, z*5, 4)) });
      const face = extrude(prof.map(([o, y]) => [o*0.95, y*0.988 + 0.004]), 0.035, { bevel: 0.007, seg: 2 });
      p.add(cloth, face, { p: [0.932, 0, s*(L - AW)], r: [0, s > 0 ? -Math.PI/2 : Math.PI/2, 0], s: [s > 0 ? 1 : 1, 1, 1], c: (x, y) => 0.60 + 0.40*smooth(0, 0.40, y) });
      const pipe = prof.map(([o, y]) => [0.941, y, s*(L - AW + o*0.985)]);
      p.add(cloth, tube(pipe, 0.0052, { seg: 60, radial: 5 }), { c: 0.52 });
      // 밑단이 벌어진 자락
      p.add(cloth, rbox(0.012, 0.20, 0.085, 0.004), { p: [0.948, 0.115, s*(L - 0.06)], r: [0, s*0.35, 0], c: 0.62 });
    }
    // 등받이 쿠션은 두 장. 5회차의 늘어난 소파에는 세 장이다
    const backs = [new Parts(), new Parts()];
    for (const [n, k, s, w] of [[0, 0, -1, 0.90], [0, 1, 1, 0.90], [1, 2, -1.333, 0.598], [1, 3, 0, 0.598], [1, 4, 1.333, 0.598]]) {
      const p = backs[n], hz = w/2, g = cushion(0.20, 0.50, w, { r: 0.055, n: [8, 14, 22], puff: [0.045, 0.02, 0.008], wrinkle: 0.010, seed: 11 + k*7, shape: (o, q) => { o.y -= 0.022*(1 - q.z*q.z)*smooth(0.2, 1, q.y); o.x += 0.02*q.y*q.y; } });
      p.add(cloth, g, { p: [0.275, 0.665 + (k % 2)*0.012, s*0.452], r: [0, 0, 0.17], c: (x, y, z) => (0.76 + 0.30*smooth(-0.25, 0.15, y))*(1 - 0.30*smooth(hz - 0.09, hz + 0.01, Math.abs(z)))*(0.66 + 0.58*fbm(x*4 + k, y*4, z*4, 4)) });
      const q = []; for (let i = 0; i <= 28; i++) { const a = i/28*Math.PI*2, c = Math.cos(a), t = Math.sin(a), m = (Math.abs(c)**7 + Math.abs(t)**7)**(-1/7); q.push([0.10, t*m*0.247, c*m*(hz - 0.003)]); }
      const pg = tube(q, 0.0045, { seg: 90, radial: 5 }); p.add(cloth, pg, { p: [0.275, 0.665 + (k % 2)*0.012, s*0.452], r: [0, 0, 0.17], c: 0.5 });
    }
    // 앉는 쿠션 두 장
    for (const [k, s] of [[0, -1], [1, 1]]) {
      const g = cushion(0.70, 0.165, 0.905, { r: 0.045, n: [16, 6, 20], puff: [0.018, 0.022, 0.006], wrinkle: 0.009, seed: 31 + k*5, sag: 0.026 });
      p.add(cloth, g, { p: [0.600, 0.352, s*0.455], c: (x, y, z) => (0.62 + 0.42*smooth(-0.09, 0.03, y))*(1 - 0.32*smooth(0.40, 0.46, Math.abs(z)))*(1 - 0.35*smooth(-0.12, -0.32, x))*(0.66 + 0.58*fbm(x*4, y*4 + k, z*4, 4)) });
      for (const e of [-1, 1]) p.add(cloth, tube([[0.953, 0.352 + e*0.066, s*0.455 - 0.43], [0.964, 0.350 + e*0.070, s*0.455 - 0.2], [0.966, 0.349 + e*0.071, s*0.455 + 0.2], [0.953, 0.352 + e*0.066, s*0.455 + 0.43]], 0.0045, { radial: 5 }), { c: 0.5 });
    }
    // 방석 두 개
    const cushionCloth = worn(tinted('upholstery', 2.08, 1.93, 1.70));
    const pillow = (seed) => cushion(0.45, 0.17, 0.45, { r: 0.02, n: [18, 6, 18], puff: [0, 0, 0], pinch: 0.09, wrinkle: 0.010, seed });
    const pc = (x, y, z) => (0.96 - 0.35*smooth(0.17, 0.225, Math.max(Math.abs(x), Math.abs(z))))*(0.84 + 0.36*fbm(x*6, y*6, z*6, 3));
    p.add(cushionCloth, pillow(3), { p: [0.53, 0.560, 0.70], r: [-0.62, -0.55, 0.0], order: 'YXZ', c: pc });
    p.add(cushionCloth, pillow(8), { p: [0.47, 0.590, -0.70], r: [0.92, 0.75, 0.0], order: 'YXZ', c: pc });
    p.build(sofa); sofaBacks.forEach((g, n) => backs[n].build(g)); for (const o of [sofa, ...sofaBacks].flatMap((g) => g.children).filter((o) => o.isMesh)) { sofaTone.push([o.material, o.material.color.clone()]); const u = o.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i)*2.4, u.getY(i)*2.4); } // 결을 가늘게

    // 담요: 소파 위에 떨어뜨려 주름을 만든다
    const seatY = 0.452, hit = (q) => {
      let on = false; const rest = 0.012;
      if (q.x > 0.24 && q.x < 0.975) { const edge = 0.045, dx = q.x - (0.975 - edge), top = seatY + rest - 0.022*Math.max(0, 1 - ((q.x - 0.6)/0.35)**2);
        const y = dx > 0 ? top - edge + Math.sqrt(Math.max(0, edge*edge - dx*dx)) : top; if (q.y < y && q.y > 0.20) { if (q.y > y - 0.10 || dx < 0) q.y = y; else q.x = 0.978; on = true; } }
      const bx = 0.395 - (q.y - 0.45)*0.17; if (q.x < bx && q.y > 0.3) { q.x = bx; on = true; }
      if (q.x > 0.24 && q.x < 0.972 && q.y < 0.40 && q.y > 0.02) { q.x = 0.972; on = true; }
      if (q.y < 0.012) { q.y = 0.012; on = true; }
      return on;
    };
    const r = random(5), cloth2 = kit.drape({
      w: 1.10, h: 1.62, nx: 44, ny: 60, collide: hit, steps: 260, friction: 0.7, stiff: 0.12,
      start: (u, v, q) => { // v: 등받이 쪽에서 바닥 쪽으로. 구겨 놓은 상태에서 시작한다
        const a = v < 0.62 ? v/0.62 : 1, w = 0.72*(0.70 + 0.30*Math.abs(Math.sin(v*5 + 0.6)));
        q.set(0.46 + 0.42*a + 0.05*Math.sin(u*9 + v*4) + (v > 0.62 ? (v - 0.62)*0.16 : 0), 0.60 + 0.10*Math.sin(u*13 + v*7)*Math.sin(v*11) + 0.03*r() - (v > 0.62 ? (v - 0.62)*0.62 : 0), 0.34 - 0.42*a - (u - 0.5)*w + 0.05*Math.sin(v*12));
      },
    });
    const throwMat = kit.track(materials.upholstery.clone()); throwMat.side = THREE.DoubleSide; throwMat.color.setRGB(1.55, 1.50, 1.38); throwMat.name = 'throw'; sofaTone.push([throwMat, throwMat.color.clone()]);
    const m = new THREE.Mesh(cloth2, throwMat); m.castShadow = m.receiveShadow = true; m.name = 'blanket'; sofa.add(m);
  }

  /* ---------------------------------------------------------------- 탁자 (가운데가 원점, 긴 쪽이 z) */
  const table = sub('table'), tableTone = [], tipped = sub('tippedMug', table), TW = 0.86, TL = 1.5, TH = 0.40;
  const clutter = { base: sub('cups', table), spill: sub('spill', table), broken: sub('broken', table) };
  {
    const p = new Parts(), wood = tinted('woodRed', 0.98, 0.98, 0.92), shade = (x, y, z) => 0.92 + 0.30*fbm(x*3, y*3, z*2.2, 3);
    p.add(wood, rbox(TW, 0.042, TL, 0.012, { seg: 3 }), { p: [0, TH - 0.021, 0], c: (x, y, z) => shade(x, y, z)*(1 + 0.35*smooth(0.40, 0.428, Math.abs(x)) + 0.25*smooth(0.72, 0.75, Math.abs(z))) });
    p.add(wood, rbox(TW - 0.03, 0.012, TL - 0.03, 0.004), { p: [0, TH - 0.048, 0], c: 0.55 });
    for (const s of [-1, 1]) {
      p.add(wood, rbox(0.022, 0.082, TL - 0.16, 0.004), { p: [s*(TW/2 - 0.052), TH - 0.093, 0], c: 0.72 });
      p.add(wood, rbox(TW - 0.16, 0.082, 0.022, 0.004), { p: [0, TH - 0.093, s*(TL/2 - 0.052)], c: 0.72 });
      // 새김무늬: 낮은 부조를 줄지어 붙인다
      for (let k = -9; k <= 9; k++) { const g = new THREE.TorusGeometry(0.014, 0.0035, 5, 10, Math.PI*1.4); p.add(wood, g, { p: [s*(TW/2 - 0.041), TH - 0.092, k*0.066], r: [0, Math.PI/2, k % 2 ? 0.8 : -2.3], c: 0.62 }); }
      for (let k = -4; k <= 4; k++) { const g = new THREE.TorusGeometry(0.014, 0.0035, 5, 10, Math.PI*1.4); p.add(wood, g, { p: [k*0.066, TH - 0.092, s*(TL/2 - 0.041)], r: [0, 0, k % 2 ? 0.8 : -2.3], c: 0.62 }); }
      for (const t of [-1, 1]) {
        const leg = post([[0.001, 0], [0.042, 0], [0.048, 0.010], [0.049, 0.055], [0.043, 0.068], [0.036, 0.088], [0.035, 0.108], [0.041, 0.138], [0.049, 0.168], [0.053, 0.192], [0.050, 0.205], [0.055, 0.212], [0.055, 0.345]], { sq: 9 });
        p.add(wood, leg, { p: [s*(TW/2 - 0.064), 0, t*(TL/2 - 0.064)], c: (x, y) => 0.55 + 0.30*smooth(0, 0.3, y) });
      }
    }
    p.build(table); for (const o of table.children) if (o.isMesh) tableTone.push([o.material, o.material.color.clone()]);
    // 닳고 얼룩진 윗면
    const wear = canvas(512, 896, (g, w, h) => {
      const r = random(19); g.clearRect(0, 0, w, h);
      kit.blots(g, w, h, r, 46, 'rgba(14,6,3,.34)', 80);
      for (let k = 0; k < 150; k++) { g.strokeStyle = `rgba(${170 + r()*50},${120 + r()*40},${88 + r()*30},${0.05 + r()*0.16})`; g.lineWidth = 0.6 + r()*1.1; const x = r()*w, y = r()*h, a = r()*7, l = 12 + r()*80; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a)*l*0.5 + r()*8, y + Math.sin(a)*l*0.5, x + Math.cos(a)*l, y + Math.sin(a)*l); g.stroke(); }
      for (const [x, y] of [[0.30, 0.30], [0.62, 0.14], [0.40, 0.72], [0.35, 0.33]]) { g.strokeStyle = 'rgba(20,9,5,.45)'; g.lineWidth = 5; g.beginPath(); g.arc(x*w, y*h, 25, r()*6, r()*6 + 5); g.stroke(); }
      // 칠이 떨어진 자리
      for (let k = 0; k < 260; k++) { const c = r.pick([[0.72, 0.86], [0.2, 0.2], [0.85, 0.5]]), x = (c[0] + (r() - 0.5)*0.30)*w, y = (c[1] + (r() - 0.5)*0.16)*h; g.fillStyle = `rgba(${186 + r()*30},${150 + r()*30},${120 + r()*20},${0.10 + r()*0.35})`; g.beginPath(); g.ellipse(x, y, 0.6 + r()*3.4, 0.5 + r()*1.4, r()*3, 0, 7); g.fill(); }
    });
    const wm = kit.track(new THREE.MeshStandardMaterial({ map: wear, transparent: true, depthWrite: false, roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -2 }));
    const wg = new THREE.PlaneGeometry(TW - 0.02, TL - 0.02); wg.rotateX(-Math.PI/2); const o = new THREE.Mesh(wg, wm); o.position.y = TH + 0.0006; o.receiveShadow = true; o.renderOrder = 1; table.add(o);
  }

  /* 탁자 위 물건 */
  const ceramic = phys({ color: 0xd8d4c8, roughness: 0.34, side: THREE.DoubleSide }), tea = phys({ color: 0x1c0d06, roughness: 0.12 }); ceramic.name = 'ceramic'; tea.name = 'tea';
  const mugParts = (p, at, yaw, { seed = 1, r = [0, 0, 0], y = 0 } = {}) => {
    const R = 0.041, h = 0.094, K = 1.24, o = V(...at), pose = new THREE.Matrix4().compose(o, new THREE.Quaternion().setFromEuler(new THREE.Euler(r[0], yaw, r[2], 'YXZ')), V(K, K, K));
    const body = lathe([[0.001, 0.003], [0.034, 0.003], [0.036, 0], [0.0385, 0.003], [R, 0.012], [R, 0.030], [R, 0.050], [R, 0.070], [R, 0.086], [R - 0.0012, h], [R - 0.0034, h - 0.001], [R - 0.0042, h - 0.012], [R - 0.0042, 0.050], [R - 0.0045, 0.014], [R - 0.012, 0.007], [0.001, 0.0065]], 36);
    const stain = (x, q, z) => { // 말라붙은 커피 자국
      const n = fbm(x*26 + seed*3, q*13, z*26, 3), drip = smooth(0.10, 0.34, noise(Math.atan2(z, x)*2.4 + seed*5, q*4)*0.6 + 0.3*n + 0.30*(1 - smooth(0, 0.045, q))), inside = Math.hypot(x, z) < R - 0.003 ? 0.55 : 1;
      const k = (0.86 + 0.22*n)*inside; return [k*(1 - 0.30*drip), k*(1 - 0.48*drip), k*(1 - 0.68*drip)];
    };
    p.add(ceramic, body, { m: pose, c: stain });
    p.add(ceramic, tube([[R - 0.002, 0.078, 0], [R + 0.016, 0.080, 0], [R + 0.029, 0.064, 0], [R + 0.029, 0.040, 0], [R + 0.016, 0.022, 0], [R - 0.002, 0.021, 0]], 0.0055, { seg: 26, radial: 8 }), { m: pose, s: [1, 1, 1.35], c: 0.86 });
    if (!r[0] && !r[2]) p.add(tea, new THREE.CircleGeometry(R - 0.0045, 24), { m: pose, p: [0, 0.028, 0], r: [-Math.PI/2, 0, 0], c: 0.7 });
  };
  const page = (seed, title) => canvas(320, 448, (g, w, h) => { // 글씨는 읽히지 않는 줄로만 그린다. 본문은 이야기 담당이 쓴다
    const r = random(seed); g.fillStyle = '#c9c3b0'; g.fillRect(0, 0, w, h); kit.blots(g, w, h, r, 14, 'rgba(120,96,56,.20)', 70);
    g.strokeStyle = 'rgba(30,28,26,.72)';
    const line = (y, x0, x1, t) => { g.lineWidth = t; g.beginPath(); let x = x0; while (x < x1) { const l = 4 + r()*13; g.moveTo(x, y + (r() - 0.5)*1.2); g.lineTo(Math.min(x1, x + l), y + (r() - 0.5)*1.2); x += l + 4; } g.stroke(); };
    if (title) line(64, 34, w - 60, 11);
    for (let y = title ? 112 : 40; y < h - 40; y += 15) if (r() > 0.12) line(y, 34, w - 40 - r()*90, 2.6);
    g.fillStyle = 'rgba(60,50,30,.10)'; g.fillRect(w/2 - 1, 0, 2, h);
  });
  const paperMat = (map) => { const m = kit.track(new THREE.MeshStandardMaterial({ map, roughness: 0.92, side: THREE.DoubleSide, vertexColors: true })); m.name = 'print'; return m; };
  const printA = paperMat(page(4, true)), printB = paperMat(page(9, false));
  const book = (p, at, yaw, w, h, t, cover, { open = 0 } = {}) => {
    const M = new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), V(1, 1, 1));
    p.add('paper#b8ab8d', rbox(w - 0.006, t - 0.004, h - 0.006, 0.001, { seg: 1 }), { m: M, p: [0.002, t/2, 0], c: 0.72 });
    for (const y of [0.001, t - 0.001]) p.add(cover, rbox(w, 0.0022, h, 0.001, { seg: 1 }), { m: M, p: [0, y, 0], r: [0, 0, y > 0.002 ? open : 0], c: (x, q, z) => 0.80 + 0.30*fbm(x*9, 1, z*9, 3) });
    p.add(cover, rbox(0.003, t, h, 0.001, { seg: 1 }), { m: M, p: [-w/2, t/2, 0], c: 0.7 });
  };
  const T = TH + 0.0008;
  {
    const p = new Parts();
    mugParts(p, [-0.10, T, 0.375], 3.75, { seed: 2 }); mugParts(p, [0.165, T, 0.345], 0.10, { seed: 5 }); mugParts(p, [-0.12, T, -0.23], 3.5, { seed: 9 });
    book(p, [-0.165, T, 0.145], 0.62, 0.15, 0.21, 0.010, 'paper#7f8f7c'); book(p, [-0.175, T + 0.0115, 0.150], 0.40, 0.14, 0.20, 0.013, 'paper#9c7d55');
    book(p, [0.045, T, -0.42], 0.95, 0.15, 0.20, 0.016, 'paper#a2824f', { open: 0.02 });
    p.add(printA, sheet(0.21, 0.29, { curl: 0.010, seed: 6 }), { p: [0.20, T, -0.06], r: [0, 0.22, 0] }); p.add(printB, sheet(0.21, 0.29, { curl: 0.004, seed: 2 }), { p: [0.205, T + 0.0005, -0.05], r: [0, 0.16, 0], c: 0.92 });
    p.add('metalDark#d0d0d8', new THREE.CylinderGeometry(0.0042, 0.0042, 0.128, 10), { p: [0.30, T + 0.0045, 0.165], r: [Math.PI/2, 0, 1.15], c: 1.5 }); p.add('metal', new THREE.CylinderGeometry(0.0043, 0.0010, 0.016, 10), { p: [0.30 + 0.0655, T + 0.0045, 0.165 - 0.029], r: [Math.PI/2, 0, 1.15 + Math.PI], c: 0.9 });
    // 이어폰 줄
    p.add('plastic', tube([[-0.02, T + 0.003, -0.16], [0.03, T + 0.003, -0.24], [0.09, T + 0.003, -0.25], [0.12, T + 0.005, -0.33], [0.17, T + 0.003, -0.30], [0.235, T + 0.004, -0.36], [0.27, T + 0.004, -0.43]], 0.0016, { radial: 5 }), { c: 0.9 });
    p.add('plastic', rbox(0.009, 0.007, 0.016, 0.003), { p: [-0.025, T + 0.004, -0.15], r: [0, 0.5, 0], c: 0.9 });
    p.build(clutter.base);

    // 넘어진 컵, 쏟아진 자국 (3회차부터)
    const q = new Parts();
    const mug = new Parts(); mugParts(mug, [0, 0.0515, 0], 1.0, { seed: 7, r: [Math.PI/2, 0, 0] }); mug.build(tipped); tipped.position.set(-0.02, T, 0.30);
    book(q, [-0.18, T, -0.05], 0.9, 0.15, 0.21, 0.012, 'paper#7b6c50'); q.add(printB, sheet(0.21, 0.29, { curl: 0.018, seed: 8 }), { p: [0.14, T, -0.30], r: [0, 1.1, 0], c: 0.8 });
    q.build(clutter.spill);
    // 깨진 조각 (4회차부터)
    const b = new Parts(), r = random(61);
    for (let k = 0; k < 13; k++) { const g = new THREE.CylinderGeometry(0.041, 0.041, 0.02 + r()*0.05, 7, 1, true, r()*6, 0.4 + r()*1.0); b.add(ceramic, g, { p: [-0.14 + r()*0.32, T + 0.008 + r()*0.012, -0.42 + (r() - 0.5)*0.22], r: [r()*6, r()*6, r()*6], c: 0.75 }); }
    for (let k = 0; k < 60; k++) b.add('plaster', new THREE.TetrahedronGeometry(0.003 + r()*0.008), { p: [-0.25 + r()*0.55, T + 0.003, -0.5 + r()*0.5], r: [r()*6, r()*6, 0], s: [1, 0.4, 1], c: 0.8 });
    b.build(clutter.broken);
    const spill = canvas(256, 256, (g, w) => {
      const s = random(33), blob = (x, y, k, a) => { g.fillStyle = `rgba(30,10,4,${a})`; g.beginPath(); for (let i = 0; i <= 40; i++) { const t = i/40*Math.PI*2, d = k*(0.62 + 0.55*fbm(Math.cos(t)*1.3 + x, Math.sin(t)*1.3 + y, 2, 3)); g.lineTo(x + Math.cos(t)*d*1.35, y + Math.sin(t)*d*0.8); } g.fill(); };
      blob(w*0.46, w*0.5, 74, 0.72); blob(w*0.72, w*0.58, 34, 0.66); for (let k = 0; k < 16; k++) blob(s()*w, w*(0.3 + s()*0.4), 2 + s()*6, 0.6);
    });
    const sm = kit.track(new THREE.MeshStandardMaterial({ map: spill, transparent: true, depthWrite: false, roughness: 0.08, envMapIntensity: 2.2, polygonOffset: true, polygonOffsetFactor: -4 }));
    const sg = new THREE.PlaneGeometry(0.34, 0.30); sg.rotateX(-Math.PI/2); const so = new THREE.Mesh(sg, sm); so.position.set(0.13, T + 0.0006, 0.20); so.rotation.y = 0.5; so.renderOrder = 2; clutter.spill.add(so);
  }

  /* 증언 녹음기: 작은 휴대용 카세트 녹음기 */
  const recorder = sub('recorder', table);
  const led = phys({ color: 0x300804, emissive: 0xff2a12, emissiveIntensity: 1.6, roughness: 0.3 });
  {
    const p = new Parts(), dark = phys({ color: 0x1d1c1c, roughness: 0.44 }), win = phys({ color: 0x0b0c0d, roughness: 0.10, envMapIntensity: 2.4 }), label = phys({ color: 0xa79a7c, roughness: 0.9 });
    p.add(dark, rbox(0.098, 0.032, 0.168, 0.006, { seg: 3 }), { p: [0, 0.016, 0] });
    p.add(win, rbox(0.070, 0.003, 0.062, 0.002), { p: [-0.004, 0.0325, 0.020] }); p.add(label, rbox(0.052, 0.002, 0.018, 0.001), { p: [-0.004, 0.0328, 0.006], c: 0.7 });
    for (const x of [-0.020, 0.012]) { const g = new THREE.TorusGeometry(0.0065, 0.0016, 6, 14); p.add(label, g, { p: [x, 0.0343, 0.027], r: [Math.PI/2, 0, 0], c: 0.55 }); }
    for (let k = 0; k < 5; k++) p.add(k === 0 ? phys({ color: 0x5a1712, roughness: 0.4 }) : 'plastic', rbox(0.013, 0.007, 0.018, 0.002), { p: [-0.032 + k*0.0155, 0.033, 0.070], c: k ? 0.55 : 1 });
    for (let i = 0; i < 7; i++) for (let j = 0; j < 5; j++) p.add(win, new THREE.CylinderGeometry(0.0016, 0.0016, 0.001, 6), { p: [-0.030 + i*0.0090, 0.0322, -0.066 + j*0.0085], c: 0.4 });
    p.add('metal', new THREE.CylinderGeometry(0.0016, 0.0016, 0.10, 6), { p: [0.044, 0.030, -0.040], r: [Math.PI/2, 0, 0] }); p.add(led, new THREE.SphereGeometry(0.0022, 8, 6), { p: [0.036, 0.0325, -0.020] });
    p.build(recorder); recorder.position.set(0.245, T, -0.52); recorder.rotation.y = -0.55;
  }

  /* ---------------------------------------------------------------- 옆 탁자와 스탠드 */
  const side = sub('sideTable'); side.position.set(0.275, 0, -4.50);
  const SH = 0.62;
  {
    const p = new Parts(), W = 0.46, D = 0.64, wood = 'woodDark#e8dcd0';
    p.add(wood, rbox(W + 0.03, 0.024, D + 0.03, 0.006), { p: [0, SH - 0.012, 0], c: (x, y, z) => 1.15 + 0.3*fbm(x*4, 0, z*4, 3) });
    for (const s of [-1, 1]) p.add(wood, rbox(W, SH - 0.05, 0.02, 0.003), { p: [0, (SH - 0.024)/2 + 0.012, s*(D/2 - 0.01)], c: (x, y) => 0.55 + 0.35*smooth(-0.3, 0.3, y) });
    p.add(wood, rbox(0.012, SH - 0.05, D - 0.03, 0.002), { p: [-W/2 + 0.006, (SH - 0.024)/2 + 0.012, 0], c: 0.4 });
    for (const y of [0.05, 0.36]) p.add(wood, rbox(W - 0.012, 0.018, D - 0.03, 0.003), { p: [0, y, 0], c: 0.5 });
    p.add(wood, rbox(0.016, 0.035, D - 0.03, 0.002), { p: [W/2 - 0.03, 0.025, 0], c: 0.4 });
    // 열린 서랍
    const dx = 0.115; p.add(wood, rbox(0.018, 0.175, D - 0.055, 0.004), { p: [W/2 + dx, 0.480, 0], c: 0.95 });
    for (const s of [-1, 1]) p.add(wood, rbox(0.38, 0.13, 0.010, 0.002), { p: [W/2 + dx - 0.195, 0.470, s*(D/2 - 0.040)], c: 0.6 });
    p.add(wood, rbox(0.38, 0.008, D - 0.085, 0.002), { p: [W/2 + dx - 0.195, 0.402, 0], c: 0.45 });
    p.add('brass', new THREE.SphereGeometry(0.013, 12, 9), { p: [W/2 + dx + 0.022, 0.480, 0], c: 0.9 });
    p.add('fabricDark', cushion(0.20, 0.10, 0.44, { r: 0.04, n: [10, 6, 14], wrinkle: 0.03, seed: 4 }), { p: [W/2 + dx - 0.115, 0.512, 0.01], c: 1.3 });
    p.add(printB, sheet(0.15, 0.2, { curl: 0.03 }), { p: [W/2 + dx - 0.10, 0.572, 0.13], r: [0.1, 0.5, -0.2], c: 0.8 });
    // 아래 칸의 종이 묶음
    for (let k = 0; k < 4; k++) book(p, [0.05, 0.062 + k*0.028, -0.09 + k*0.012], 0.1 + k*0.09, 0.21, 0.28, 0.026, ['paper#6c5a42', 'paper#8a8a7e', 'paper#5b4a3a', 'paper#a59a80'][k]);
    p.add('paper#d8d2c0', rbox(0.02, 0.16, 0.12, 0.002), { p: [0.16, 0.14, 0.18], r: [0, 0.1, 0.05] });
    // 위: 휴지 상자, 재떨이, 책
    p.add('paper#7e9574', rbox(0.115, 0.078, 0.225, 0.004), { p: [0.055, SH + 0.039, -0.185], r: [0, 0.10, 0], c: (x, y, z) => 0.95 + 0.4*fbm(x*30, y*30, z*30, 2) });
    p.add('paper#ffffff', crumple(0.040, { squash: 1.25, rough: 0.55, seed: 3 }), { p: [0.055, SH + 0.105, -0.185], c: 1.05 });
    book(p, [0.150, SH, 0.020], 1.45, 0.11, 0.16, 0.012, 'paper#514a44'); book(p, [0.150, SH + 0.013, 0.022], 1.30, 0.10, 0.15, 0.010, 'paper#7a4a3a');
    p.add('metalDark', rbox(0.072, 0.034, 0.05, 0.004), { p: [0.04, SH + 0.017, 0.250], r: [0, 0.5, 0], c: 2.2 }); p.add('brass', rbox(0.060, 0.004, 0.04, 0.002), { p: [0.04, SH + 0.036, 0.250], r: [0, 0.5, 0], c: 0.8 });
    p.build(side);
  }
  const lamp = sub('lamp', side); lamp.position.set(0.005, SH, 0.05);
  const pot = phys({ color: 0xc4ad8c, roughness: 0.52 }); pot.name = 'pot';
  const shadeTex = canvas(64, 128, (g, w, h) => { // 전구 높이가 가장 밝은 갓
    const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, '#8a6232'); r.addColorStop(0.35, '#e2b271'); r.addColorStop(0.68, '#ffe3ad'); r.addColorStop(1, '#c08c4c'); g.fillStyle = r; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) { g.fillStyle = 'rgba(70,38,10,.20)'; g.fillRect(x, 0, 1.3, h); }
  });
  const shadeMat = phys({ color: 0x8b7a5c, roughness: 0.9, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: shadeTex, emissiveIntensity: 1 }); shadeMat.name = 'shade'; shadeMat.userData.live = true;
  const shadeGroup = sub('shade', lamp); shadeGroup.position.y = 0.365;
  {
    const p = new Parts();
    const crackle = (x, y, z) => { const c = smooth(0.62, 0.92, 1 - Math.abs(noise(x*38, y*38, z*38))), b = 0.78 + 0.5*fbm(x*14, y*14, z*14, 3); return [b*(1 - 0.35*c), b*(1 - 0.42*c), b*(1 - 0.5*c)]; };
    p.add('woodDark', lathe([[0.001, 0], [0.062, 0], [0.066, 0.004], [0.064, 0.016], [0.052, 0.022], [0.001, 0.022]], 28), { c: 1.0 });
    p.add(pot, lathe([[0.040, 0.020], [0.043, 0.030], [0.040, 0.040], [0.052, 0.070], [0.068, 0.110], [0.075, 0.150], [0.072, 0.180], [0.058, 0.205], [0.040, 0.220], [0.034, 0.232], [0.040, 0.246], [0.042, 0.252], [0.030, 0.258], [0.001, 0.258]], 40), { c: crackle });
    p.add('brass', lathe([[0.010, 0.256], [0.016, 0.262], [0.010, 0.270], [0.008, 0.300], [0.013, 0.306], [0.013, 0.330], [0.001, 0.332]], 16));
    p.add('rubber', tube([[-0.05, 0.004, 0.04], [-0.13, 0.004, 0.10], [-0.205, -0.02, 0.14], [-0.215, -0.30, 0.15], [-0.22, -0.55, 0.20]], 0.003), { c: 1.4 });
    p.build(lamp);
    const q = new Parts(), seg = 72, H = 0.225, r0 = 0.158, r1 = 0.098, g = new THREE.CylinderGeometry(r1, r0, H, kit.low ? 36 : seg*2, 5, true), P = g.attributes.position; // 주름 잡힌 갓
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), k = 1 + 0.011*Math.sin(a*seg) + 0.006*noise(a*3, P.getY(i)*9); P.setX(i, x*k); P.setZ(i, z*k); }
    kit.smoothNormals(g); q.add(shadeMat, g, { p: [0, H/2, 0], c: (x, y, z) => 0.86 + 0.3*fbm(x*9, y*9, z*9, 3) });
    for (const [r, y] of [[r0, 0.001], [r1, H - 0.001]]) q.add('fabric#c0a880', new THREE.TorusGeometry(r, 0.0028, 6, 60), { p: [0, y, 0], r: [Math.PI/2, 0, 0], c: 0.75 });
    q.add('brass', new THREE.SphereGeometry(0.008, 10, 8), { p: [0, H + 0.010, 0] }); q.build(shadeGroup, { cast: false });
  }
  // 갓 위아래로 새는 빛. 가까운 갓의 그림자는 경계가 칼같아지므로, 벽과 천장에 이미 비친 빛을 부드러운 원뿔 모양으로 밝힌다
  const cone = kit.track(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    uniforms: { uAt: { value: V(0, 0, 0) }, uUp: { value: V(0, 1, 0) }, uK: { value: 0 } },
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec3 vW; uniform vec3 uAt, uUp; uniform float uK;
      void main(){ vec3 d = vW - uAt; float l = length(d), c = dot(d/l, uUp); float up = smoothstep(0.60, 0.93, c), down = smoothstep(0.46, 0.86, -c);
        float g = (vW.z < -5.48 ? 0.45 : 1.0)*(1.9*up/(0.62 + 0.70*l*l) + 1.7*down/(0.34 + 1.9*l*l))*uK; gl_FragColor = vec4(vec3(1.0, 0.90, 0.72)*g, 1.0); }` })); cone.name = 'lampCone';
  { const g = sub('lampCones'), quad = (geo, p, r = [0, 0, 0]) => { const m = new THREE.Mesh(geo, cone); m.position.set(...p); m.rotation.set(...r); m.renderOrder = 4; g.add(m); };
    quad(new THREE.PlaneGeometry(2.7, 2.3), [0.0065, 1.17, -4.15], [0, Math.PI/2, 0]); quad(new THREE.PlaneGeometry(2.58, 2.3), [1.30, 1.17, -5.493]); quad(new THREE.PlaneGeometry(2.6, 2.7), [1.31, 2.393, -4.14], [Math.PI/2, 0, 0]); }
  // 갓을 통과해 퍼지는 빛(그림자 있음)과, 앞쪽을 받쳐 주는 빛
  const beam = new THREE.PointLight(0xffb673, 0, 8.5, 1.7); beam.castShadow = true; beam.shadow.radius = 7; beam.position.set(0, 0.072, 0); beam.name = 'lampBeam'; shadeGroup.add(beam); lights.push(beam);
  const soft = new THREE.PointLight(0xffbe86, 0, 7, 1.5); soft.position.set(0.34, 0.86, 0.16); soft.name = 'lampSoft'; lamp.add(soft); lights.push(soft);
  // 방 안쪽에서 되돌아오는 약한 빛. 벽지와 소파 앞면이 묻히지 않게 한다
  const bounce = new THREE.PointLight(0xffe8cc, 0, 9, 1.1); bounce.position.set(4.3, 1.30, 0.9); bounce.name = 'bounce'; group.add(bounce); lights.push(bounce);
  const halo = kit.glow(0xffa552, 0.75, 0.10); halo.position.set(0, 0.48, 0); lamp.add(halo);

  /* ---------------------------------------------------------------- 벽: 시계, 사진, 스위치 */
  const wall = sub('westWall');
  const clock = kit.clock(0.182); clock.position.set(0.004, 1.87, -2.08); clock.rotation.set(0, Math.PI/2, 0); wall.add(clock);
  const photo = sub('photo', wall);
  {
    const PW = 1.13, PH = 0.70, tex = canvas(1024, 634, (g, w, h) => drawPhoto(kit, g, w, h));
    const p = new Parts(), F = 0.052, frame = 'woodDark#fff0e0', pic = kit.track(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, envMapIntensity: 0.5 }));
    const prof = [[0, 0], [0, 0.020], [0.006, 0.027], [0.018, 0.028], [0.026, 0.022], [0.038, 0.020], [0.046, 0.012], [F, 0.010], [F, 0]];
    for (const [len, a, ox, oy] of [[PW, 0, 0, PH/2], [PW, Math.PI, 0, -PH/2], [PH, Math.PI/2, -PW/2, 0], [PH, -Math.PI/2, PW/2, 0]]) { // 연귀로 맞춘 액자 테두리
      const P = [], I = [], U = [], K = prof.length;
      for (const e of [-1, 1]) prof.forEach(([o, d], k) => { P.push(e*(len/2 - o), -o, d); U.push(e*len/2, k*0.02); });
      for (let k = 0; k < K - 1; k++) I.push(k, k + 1, k + K, k + 1, k + K + 1, k + K);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
      p.add(frame, kit.smoothNormals(g, 0.7), { p: [ox, oy, 0], r: [0, 0, a], c: 1.15 });
    }
    p.add('rubber', tube([[-0.22, PH/2 - 0.02, 0.006], [0, PH/2 + 0.150, 0.010], [0.22, PH/2 - 0.02, 0.006]], 0.0018, { tension: 0.02, seg: 24, radial: 4 }), { c: 2 });
    p.add('brass', new THREE.SphereGeometry(0.007, 10, 8), { p: [0, PH/2 + 0.152, 0.010], c: 0.6 });
    p.build(photo);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(PW - F*1.7, PH - F*1.7), pic); m.position.z = 0.011; m.receiveShadow = true; photo.add(m);
    photo.position.set(0.004, 1.63, -3.26); photo.rotation.order = 'YXZ'; photo.rotation.y = Math.PI/2;
  }
  { // 전등 스위치, 북쪽 벽 콘센트
    const p = new Parts();
    p.add('plastic', rbox(0.078, 0.122, 0.009, 0.003), { p: [0.005, 1.155, -1.685], r: [0, Math.PI/2, 0], c: 0.85 }); p.add('plastic', rbox(0.013, 0.026, 0.012, 0.003), { p: [0.012, 1.158, -1.685], r: [0, Math.PI/2, 0.35], c: 0.45 });
    for (const y of [1.112, 1.198]) p.add('metal', new THREE.CylinderGeometry(0.003, 0.003, 0.002, 8), { p: [0.0105, y, -1.685], r: [0, 0, Math.PI/2], c: 0.7 });
    p.add('plastic', rbox(0.080, 0.080, 0.010, 0.003), { p: [4.26, 0.36, -5.495], c: 0.8 }); for (const x of [-0.013, 0.013]) p.add('rubber', new THREE.CylinderGeometry(0.0035, 0.0035, 0.003, 8), { p: [4.26 + x, 0.36, -5.489], r: [Math.PI/2, 0, 0] });
    p.add('rubber', rbox(0.030, 0.030, 0.034, 0.006), { p: [4.26, 0.36, -5.475], c: 1.2 }); p.add('rubber', tube([[4.26, 0.355, -5.46], [4.25, 0.24, -5.44], [4.28, 0.05, -5.42], [4.36, 0.006, -5.36], [4.5, 0.006, -5.40]], 0.0035), { c: 1.4 });
    p.build(wall);
  }

  /* ---------------------------------------------------------------- 텔레비전 */
  const tv = sub('tv');
  const screen = phys({ color: 0x0b0d0c, roughness: 0.09, envMapIntensity: 2.0, emissive: 0x8fb3c4, emissiveIntensity: 0 }); screen.name = 'screen'; screen.userData.live = true;
  const TV = { x: 4.98, z: -5.20 };
  {
    const p = new Parts(), wood = tinted('woodDark', 1.7, 1.55, 1.45), W = 1.24, D = 0.46, H = 0.50; // 받침장
    p.add(wood, rbox(W, 0.026, D, 0.005), { p: [0, H - 0.013, 0], c: 1.05 }); p.add(wood, rbox(W - 0.02, 0.022, D - 0.02, 0.003), { p: [0, 0.055, 0], c: 0.5 }); p.add(wood, rbox(W - 0.06, 0.045, D - 0.06, 0.003), { p: [0, 0.023, -0.01], c: 0.35 });
    for (const x of [-W/2 + 0.011, -W/2 + 0.32, W/2 - 0.32, W/2 - 0.011]) p.add(wood, rbox(0.020, H - 0.06, D - 0.01, 0.003), { p: [x, H/2 + 0.02, 0], c: 0.62 });
    p.add(wood, rbox(W - 0.03, H - 0.06, 0.01, 0.002), { p: [0, H/2 + 0.02, -D/2 + 0.01], c: 0.28 }); p.add(wood, rbox(W - 0.66, 0.018, D - 0.03, 0.002), { p: [0, 0.275, 0], c: 0.6 });
    for (const s of [-1, 1]) { p.add(wood, rbox(0.295, H - 0.10, 0.018, 0.004), { p: [s*(W/2 - 0.165), H/2 + 0.022, D/2 - 0.006], c: 0.9 }); p.add('brass', new THREE.SphereGeometry(0.009, 10, 8), { p: [s*(W/2 - 0.290), H/2 + 0.05, D/2 + 0.012], c: 0.7 }); }
    p.add('plastic#3a3a3c', rbox(0.40, 0.075, 0.27, 0.006), { p: [0.02, 0.325, 0.05], c: 0.9 }); p.add('plastic#17171a', rbox(0.20, 0.022, 0.004, 0.001), { p: [-0.03, 0.338, 0.187], c: 1 }); // 비디오
    book(p, [-0.10, 0.068, 0.06], 0.2, 0.20, 0.27, 0.030, 'paper#6a4038'); book(p, [-0.10, 0.099, 0.06], 0.32, 0.19, 0.26, 0.022, 'paper#77705c'); book(p, [0.14, 0.068, 0.05], -0.2, 0.17, 0.24, 0.045, 'paper#4a4f52');
    book(p, [-0.48, H, 0.03], 0.3, 0.13, 0.19, 0.020, 'paper#5c5144'); p.add('paper#8a5538', rbox(0.10, 0.085, 0.07, 0.004), { p: [0.52, H + 0.043, 0.06], r: [0, -0.4, 0], c: 0.8 }); p.add('plastic#8a8276', lathe([[0.001, 0], [0.032, 0], [0.036, 0.09], [0.034, 0.09], [0.030, 0.006], [0.001, 0.006]], 18), { p: [0.47, H, -0.06], c: 0.7 });
    // 브라운관 본체
    const body = tinted('plastic', 0.24, 0.22, 0.18), Tm = new THREE.Matrix4().compose(V(-0.02, H, 0.0), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.16, 0)), V(1, 1, 1)), tw = 0.66, th = 0.52;
    const add = (k, g, o = {}) => p.add(k, g, { ...o, m: Tm });
    add(body, extrude([[-tw/2, 0], [tw/2, 0], [tw/2, th], [-tw/2, th]], 0.075, { bevel: 0.010, holes: [[[-0.272, 0.095], [-0.272, 0.478], [0.272, 0.478], [0.272, 0.095]]] }), { p: [0, 0.008, 0.170], c: 0.95 });
    add(body, rbox(tw - 0.03, th - 0.02, 0.16, 0.02), { p: [0, th/2 + 0.008, 0.055], c: 0.72 });
    const back = new THREE.CylinderGeometry(0.34, 0.43, 0.22, 4, 1); back.rotateY(Math.PI/4); back.rotateX(-Math.PI/2); back.scale(1.05, 0.84, 1); materials.boxUV(back); add(body, kit.smoothNormals(back, 0.4), { p: [0, th/2 + 0.005, -0.12], c: 0.55 });
    const sg = new THREE.PlaneGeometry(0.556, 0.396, 20, 16), P = sg.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i)/0.278, y = P.getY(i)/0.198; P.setZ(i, 0.030*(1 - 0.5*x*x - 0.5*y*y)); } sg.computeVertexNormals();
    add(screen, sg, { p: [0, 0.2945, 0.165] });
    add('rubber', extrude([[-0.282, -0.202], [0.282, -0.202], [0.282, 0.202], [-0.282, 0.202]], 0.02, { bevel: 0.003, holes: [[[-0.262, -0.182], [-0.262, 0.182], [0.262, 0.182], [0.262, -0.182]]] }), { p: [0, 0.2945, 0.186], c: 0.9 });
    for (let k = 0; k < 6; k++) add('plastic#3c3a36', rbox(0.024, 0.010, 0.008, 0.002), { p: [0.05 + k*0.036, 0.052, 0.210] }); add('plastic#c8c0b0', rbox(0.05, 0.006, 0.002, 0.0008), { p: [-0.02, 0.080, 0.2085], c: 0.6 });
    add('plastic#4a4640', rbox(0.19, 0.036, 0.13, 0.005), { p: [0.10, th + 0.028, 0.06], c: 0.8 }); add('plastic#6a645a', rbox(0.045, 0.018, 0.15, 0.004), { p: [0.09, th + 0.055, 0.07], r: [0, 1.2, 0], c: 0.7 });
    p.build(tv); tv.position.set(TV.x, 0, TV.z);
  }
  // 꺼진 화면에 비친 스탠드 불빛
  const glint = sub('glint', tv); for (const [d, a] of [[0.022, 0.55], [0.12, 0.12]]) { const g = kit.glow(0xffb888, d, a); g.position.set(-0.14, 0.86, 0.235); glint.add(g); }
  const tvLight = new THREE.PointLight(0x9fc3d6, 0, 4.2, 1.8); tvLight.position.set(TV.x - 0.12, 0.85, TV.z + 0.62); group.add(tvLight); lights.push(tvLight);

  /* ---------------------------------------------------------------- 선풍기 */
  const fan = sub('fan');
  {
    const p = new Parts(), body = 'plastic#d8d6cc', R = 0.178, hub = 0.335;
    const base = new THREE.CylinderGeometry(0.128, 0.148, 0.034, 36, 1); base.scale(1.0, 1, 1.12); materials.boxUV(base); p.add(body, kit.smoothNormals(base, 0.8), { p: [0, 0.018, 0], c: 0.92 });
    p.add(body, rbox(0.145, 0.020, 0.105, 0.008), { p: [0.045, 0.042, 0], c: 0.85 }); for (let k = 0; k < 4; k++) p.add('plastic#9a958a', rbox(0.018, 0.014, 0.017, 0.003), { p: [0.092, 0.054, -0.032 + k*0.021], c: k === 1 ? 0.5 : 0.8 });
    p.add(body, lathe([[0.038, 0.03], [0.030, 0.07], [0.024, 0.13], [0.021, 0.22], [0.024, 0.28], [0.001, 0.285]], 20), { p: [-0.025, 0, 0], c: 0.88 });
    const motor = lathe([[0.001, 0], [0.048, 0.004], [0.062, 0.020], [0.064, 0.060], [0.054, 0.105], [0.030, 0.130], [0.001, 0.134]], 24); motor.rotateZ(Math.PI/2); p.add(body, motor, { p: [0.0, hub, 0], c: 0.80 });
    p.build(fan);
    const head = new Parts(), wire = phys({ color: 0x99958a, roughness: 0.5, metalness: 0.2 });
    for (const [d, s] of [[0.075, 1], [0.052, -1]]) {
      const n = kit.low ? 28 : 56; for (let k = 0; k < n; k++) { const a = k/n*Math.PI*2, pts = [0.030, 0.075, 0.12, 0.155, R - 0.004, R].map((r, i) => { const u = r/R, b = a + (1 - u)*0.42; return [s*d*(i === 5 ? 0.12 : Math.sqrt(1 - 0.90*u*u)), Math.sin(b)*r, Math.cos(b)*r]; }); head.add(wire, tube(pts, 0.0010, { seg: 9, radial: 3 }), { c: 0.95 }); }
      head.add(wire, new THREE.TorusGeometry(0.105, 0.0014, 4, 40), { p: [s*d*0.83, 0, 0], r: [0, Math.PI/2, 0] });
    }
    head.add(body, new THREE.TorusGeometry(R, 0.0055, 8, 56), { r: [0, Math.PI/2, 0], c: 0.9 }); const cap = lathe([[0.001, 0.010], [0.030, 0.006], [0.036, 0], [0.034, -0.004]], 24); cap.rotateZ(-Math.PI/2); head.add(body, cap, { p: [0.076, 0, 0], c: 0.85 });
    const blade = phys({ color: 0x4a5a66, roughness: 0.35, transparent: true, opacity: 0.82, side: THREE.DoubleSide, forceSinglePass: true }); blade.name = 'blade';
    for (let k = 0; k < 3; k++) { const s = new THREE.Shape(); s.moveTo(0.02, -0.022); s.bezierCurveTo(0.07, -0.085, 0.140, -0.080, 0.150, -0.020); s.bezierCurveTo(0.152, 0.030, 0.100, 0.055, 0.02, 0.020); const g = new THREE.ShapeGeometry(s, 12); const P = g.attributes.position; for (let i = 0; i < P.count; i++) P.setZ(i, P.getY(i)*0.42); g.computeVertexNormals(); g.rotateZ(k/3*Math.PI*2 + 0.4); g.rotateY(Math.PI/2); head.add(blade, g); }
    head.add(body, lathe([[0.001, 0.02], [0.026, 0.016], [0.028, -0.02]], 18).rotateZ(-Math.PI/2), { c: 0.6 });
    const h = sub('head', fan); head.build(h); h.position.set(0.075, hub, 0); h.rotation.z = 0.10; fan.userData.head = h;
  }

  /* ---------------------------------------------------------------- 커튼, 천장등, 바닥 물건 */
  const curtains = sub('curtains');
  for (const [z0, z1, seed] of [[-5.30, -4.86, 1], [-0.56, -0.20, 4]]) {
    const w = z1 - z0, H = 2.20, g = new THREE.PlaneGeometry(1, H, kit.low ? 40 : 90, 24), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const u = P.getX(i) + 0.5, y = P.getY(i), t = 0.5 - y/H, f = u*Math.PI*2*5.2 + seed + 0.5*noise(u*4, t*2.5, seed), gather = 0.80 + 0.20*t;
      P.setXYZ(i, 5.875 - 0.045*(0.75 + 0.35*t)*Math.sin(f) - 0.012*noise(u*20, t*6, seed) - 0.05*t*t, y + 1.12 + 0.012*Math.sin(f*0.5 + 1)*t, (z0 + z1)/2 + (u - 0.5)*w*gather + 0.012*Math.cos(f));
    }
    g.computeVertexNormals(); materials.boxUV(g); const C = new Float32Array(P.count*3); for (let i = 0; i < P.count; i++) C.fill((0.66 + 0.30*smooth(5.82, 5.92, P.getX(i) + 0.0) + 0.20*fbm(P.getZ(i)*6, P.getY(i)*2, seed, 3))*(0.7 + 0.3*smooth(0, 0.4, P.getY(i))), i*3, i*3 + 3); g.setAttribute('color', new THREE.BufferAttribute(C, 3));
    const m = new THREE.Mesh(g, tinted('curtain', 1.7, 1.72, 1.66)); m.castShadow = m.receiveShadow = true; curtains.add(m);
  }
  { const p = new Parts(); p.add('metalDark', new THREE.CylinderGeometry(0.011, 0.011, 5.2, 10), { p: [5.885, 2.245, -2.75], r: [Math.PI/2, 0, 0], c: 1.6 }); p.build(curtains); }
  const ceilingLamp = sub('ceilingLamp');
  {
    const p = new Parts(), acryl = phys({ color: 0xb4ac94, roughness: 0.35, envMapIntensity: 1.5 });
    p.add('metal#8a8a88', rbox(0.52, 0.030, 0.52, 0.006), { p: [0, -0.015, 0], c: 0.7 });
    const g = rbox(0.60, 0.075, 0.60, 0.022, { seg: 3 }); p.add(acryl, g, { p: [0.01, -0.070, 0], r: [0.035, 0, -0.06], c: (x, y, z) => (0.75 + 0.5*fbm(x*5, y*5, z*5, 4))*(1 - 0.45*smooth(0.24, 0.30, Math.max(Math.abs(x), Math.abs(z)))) });
    p.build(ceilingLamp); ceilingLamp.position.set(2.25, 2.4, -1.86); ceilingLamp.rotation.y = 0.0;
  }
  const floor = sub('floorItems');
  { const m = new THREE.Mesh(new THREE.PlaneGeometry(6, 5.5).rotateX(-Math.PI/2), kit.grime()); m.position.set(3, 0.0012, -2.75); m.receiveShadow = true; m.renderOrder = -1; floor.add(m); }
  const slippers = sub('slippers', floor);
  {
    const p = new Parts(), r = random(12), soleMat = phys({ color: 0xb8a88a, roughness: 0.85 }), strapMat = phys({ color: 0x8a857a, roughness: 0.8, side: THREE.DoubleSide });
    for (const [x, z, a, k] of [[2.70, -1.98, 1.92, 0], [2.86, -2.24, 1.10, 1]]) { // 슬리퍼
      const M = new THREE.Matrix4().compose(V(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), V(1, 1, 1));
      const s = new THREE.Shape(); s.moveTo(-0.036, 0.125); s.bezierCurveTo(-0.048, 0.03, -0.034, -0.05, -0.040, -0.09); s.bezierCurveTo(-0.044, -0.150, 0.046, -0.150, 0.042, -0.085); s.bezierCurveTo(0.040, -0.03, 0.060, 0.05, 0.046, 0.115); s.bezierCurveTo(0.036, 0.158, -0.026, 0.160, -0.036, 0.125);
      const sole = extrude(s, 0.022, { bevel: 0.005 }); sole.rotateX(-Math.PI/2); const SP = sole.attributes.position; for (let i = 0; i < SP.count; i++) SP.setY(i, SP.getY(i) + 0.011 + 0.05*Math.max(0, -SP.getZ(i) - 0.06)**1.5); kit.smoothNormals(sole, 0.9);
      p.add(soleMat, sole, { m: M, c: (X, Y, Z) => (Y > 0.018 ? 0.85 : 0.5)*(1 - 0.35*smooth(0.05, 0.0, Math.hypot(X, (Z - 0.08)*0.8))) });
      const st = new THREE.PlaneGeometry(1, 0.105, 16, 8), Q = st.attributes.position; for (let i = 0; i < Q.count; i++) { const u = Q.getX(i)*2, v = Q.getY(i); const b = 0.060 + 0.012*(v/0.115); Q.setXYZ(i, Math.sin(u*1.35)*b, 0.012 + Math.max(0, Math.cos(u*1.35))*0.060*(1 - 0.35*(v/0.115 + 0.5)) + 0.002*noise(u*4, v*50, k), -0.040 - v); } kit.smoothNormals(st);
      p.add(strapMat, st, { m: M, c: (x, y, z) => 0.8 + 0.4*fbm(x*40, y*40, z*12, 3) });
    }
    p.build(slippers);
    const q = new Parts(), cord = phys({ color: 0xa8a294, roughness: 0.55 }), rubberCord = phys({ color: 0x1c1c1d, roughness: 0.42 });
    // 멀티탭과 전선
    const strip = new THREE.Matrix4().compose(V(0.74, 0, -1.72), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.10, 0)), V(1, 1, 1));
    q.add(cord, rbox(0.21, 0.034, 0.058, 0.006), { m: strip, p: [0, 0.017, 0], c: 0.42 }); for (let k = 0; k < 3; k++) q.add(cord, new THREE.CylinderGeometry(0.018, 0.018, 0.003, 18), { m: strip, p: [-0.058 + k*0.058, 0.0345, 0], c: 0.18 });
    q.add(rubberCord, rbox(0.026, 0.030, 0.026, 0.005), { m: strip, p: [0, 0.046, 0] });
    q.add(cord, tube([[0.85, 0.014, -1.73], [0.98, 0.004, -1.74], [1.06, 0.004, -1.60], [0.98, 0.004, -1.44], [1.04, 0.004, -1.30], [1.24, 0.004, -1.32], [1.40, 0.004, -1.52], [1.42, 0.004, -1.72], [1.28, 0.004, -1.82], [1.14, 0.004, -1.76], [1.12, 0.004, -1.60]], 0.0032), { c: 0.6 });
    q.add(rubberCord, tube([[0.74, 0.055, -1.72], [0.70, 0.030, -1.62], [0.66, 0.004, -1.50], [0.80, 0.004, -1.40], [0.98, 0.004, -1.52], [0.99, 0.004, -1.66]], 0.0034));
    q.add('rubber', tube([[5.2, 0.005, -4.98], [5.18, 0.005, -4.5], [4.55, 0.005, -4.1], [4.30, 0.005, -3.7], [3.70, 0.005, -3.75], [3.12, 0.005, -3.50], [3.10, 0.005, -3.20], [3.42, 0.005, -2.95], [3.36, 0.005, -2.66], [3.30, 0.008, -2.50]], 0.0042, { radial: 6 }), { c: 1.6 }); // 뽑힌 플러그
    q.add('rubber', rbox(0.030, 0.026, 0.055, 0.007), { p: [3.27, 0.014, -2.46], r: [0, -0.62, 0], c: 1.4 }); for (const s of [-1, 1]) q.add('metal', new THREE.CylinderGeometry(0.0022, 0.0022, 0.020, 6), { p: [3.248 + s*0.005, 0.014, -2.428 + s*0.004], r: [Math.PI/2, 0, 0.62] });
    q.add('rubber', tube([[3.30, 0.005, -1.55], [3.14, 0.005, -1.95], [3.20, 0.02, -2.25], [3.10, 0.004, -2.42]], 0.0042), { c: 1.6 });
    // 신문 더미, 비닐봉지, 상자, 흩어진 종이
    for (let k = 0; k < 9; k++) q.add(k % 3 ? 'paper#a89c80' : 'paper#8a8274', rbox(0.27, 0.020, 0.36, 0.004), { p: [4.21 + r()*0.03, 0.011 + k*0.0195, -5.18 + r()*0.03], r: [0, r()*0.24 - 0.1, 0], c: 0.72 + r()*0.3 });
    const bag = kit.track(new THREE.MeshStandardMaterial({ color: 0x8f8f86, roughness: 0.38, vertexColors: true })); q.add(bag, crumple(0.15, { squash: 0.62, rough: 0.42, seed: 9, detail: 4 }), { p: [4.10, 0.075, -4.80], s: [1.25, 1, 0.9], c: 0.8 });
    q.add('fabric#a08a52', cushion(0.36, 0.13, 0.30, { r: 0.05, n: [12, 5, 12], wrinkle: 0.022, seed: 21 }), { p: [4.92, 0.075, -4.55], r: [0, 0.3, 0], c: 0.75 });
    for (const [x, z, a, m, s, c] of [[4.45, -4.75, 0.4, printB, 0.9, 0.8], [4.62, -4.52, 1.3, printA, 1.1, 0.6], [4.66, -4.50, 1.1, printB, 1.0, 0.8], [4.20, -4.42, 2.2, printB, 0.62, 0.9], [3.05, -4.95, 0.7, printB, 0.9, 0.8], [2.85, -5.10, 1.7, printA, 0.9, 0.7], [1.10, -2.16, 0.5, printB, 0.9, 0.12], [1.18, -2.30, 1.9, printA, 0.8, 0.10], [0.62, -5.05, 0.2, printB, 1, 0.6], [5.45, -3.4, 2.6, printB, 0.7, 0.7]]) q.add(m, sheet(0.21, 0.29, { curl: 0.028, seed: x*10 | 0 }), { p: [x, 0.001 + r()*0.002, z], r: [0, a, 0], s, c });
    // 부스러기
    for (let k = 0; k < 150; k++) { const x = r.range(0.4, 5.8), z = r.range(-5.35, -0.3); q.add(r() < 0.6 ? 'plaster' : 'paper#c8c0a8', new THREE.TetrahedronGeometry(0.003 + r()**3*0.016), { p: [x, 0.003, z], r: [r()*6, r()*6, 0], s: [1, 0.35, 1], c: 0.55 + r()*0.4 }); }
    q.build(floor);
  }

  /* ---------------------------------------------------------------- 1~4회차에 쌓이는 변화 */
  const uRuin = { value: 0 }, ruinWalls = sub('ruin');
  {
    const wm = kit.ruinOverlay(uRuin), fm = kit.ruinOverlay(uRuin, true), W = (...a) => { const m = new THREE.Mesh(kit.wallQuad(...a), wm); m.receiveShadow = true; m.renderOrder = 1; ruinWalls.add(m); };
    W('x', 0, 1, -5.5, -1.44, 0.075, 2.325); W('x', 0, 1, -0.36, 0, 0.075, 2.325); W('x', 0, 1, -1.44, -0.36, 2.15, 2.325);
    W('z', -5.5, 1, 0, 2.6, 0.075, 2.325); W('z', -5.5, 1, 4.0, 6, 0.075, 2.325); W('z', 0, -1, 0, 6, 0.075, 2.325); W('x', 6, -1, -5.5, -5.0, 0.075, 2.325); W('x', 6, -1, -0.5, 0, 0.075, 2.325);
    const c = new THREE.PlaneGeometry(6, 5.5); c.rotateX(Math.PI/2); c.translate(3, 2.3975, -2.75); const m = new THREE.Mesh(c, fm); m.receiveShadow = true; m.renderOrder = 1; ruinWalls.add(m);
  }
  const lateral = [ // [벽, u, 붙은 높이, 폭, 길이, 말림]
    ['w', -4.95, 2.30, 0.24, 0.66, 1.5], ['w', -1.62, 2.31, 0.22, 0.52, 1.8], ['n', 1.10, 2.31, 0.26, 0.80, 1.3], ['n', 5.05, 2.31, 0.22, 0.60, 1.7], ['w', -2.52, 2.31, 0.18, 0.40, 2.0], ['n', 2.20, 2.30, 0.24, 0.62, 1.6], ['n', 4.35, 2.30, 0.18, 0.46, 1.9], ['w', -4.10, 2.31, 0.16, 0.34, 2.1],
    ['w', -3.25, 2.31, 0.26, 0.92, 1.2], ['n', 0.35, 2.31, 0.22, 0.72, 1.5], ['n', 5.65, 2.31, 0.26, 0.90, 1.1], ['s', 1.2, 2.31, 0.26, 0.84, 1.4], ['s', 3.6, 2.31, 0.24, 0.6, 1.7], ['s', 4.9, 2.31, 0.26, 0.9, 1.3], ['w', -5.30, 1.75, 0.18, 0.55, 1.8], ['n', 1.72, 1.80, 0.20, 0.66, 1.7],
  ];
  const flaps = lateral.map(([w, u, y, W, H, curl], k) => {
    const m = new THREE.Mesh(kit.flap(W, H, { curl, seed: k + 1 }), wallBack()); m.castShadow = m.receiveShadow = true;
    m.position.set(w === 'w' ? 0.002 : u, y, w === 'w' ? u : w === 'n' ? -5.498 : -0.002); m.rotation.y = w === 'w' ? Math.PI/2 : w === 'n' ? 0 : Math.PI; ruinWalls.add(m); return m;
  });
  function wallBack() { return (wallBack.m ??= (() => { const m = kit.track(materials.wallpaper.clone()); m.side = THREE.DoubleSide; m.color.setRGB(0.62, 0.60, 0.53); return m; })()); }
  // 늘어나는 시계. 한 번에 만들어 두고 회차마다 보이는 개수를 바꾼다
  const more = kit.scatter({ u: [-5.42, -1.5], y: [0.98, 2.28], count: 14, r: [0.10, 0.165], seed: 21, avoid: [[-2.30, 1.65, -1.86, 2.09], [-4.95, 0, -4.05, 1.32], [-4.0, 0, -1.75, 1.05]] })
    .map((c) => ({ p: [0.004, c.y, c.u], n: [1, 0], r: c.r, tilt: c.tilt, at: Math.abs(c.u + 3) }));
  const north = kit.scatter({ u: [0.15, 2.5], y: [0.9, 2.25], count: 9, r: [0.10, 0.16], seed: 8 }).map((c) => ({ p: [c.u, c.y, -5.496], n: [0, 1], r: c.r, tilt: c.tilt }));
  const onPhoto = (c) => c.p[2] > -4.02 && c.p[2] < -2.50 && c.p[1] < 2.16; more.sort((a, b) => onPhoto(a) - onPhoto(b)); // 사진이 걸려 있는 동안은 그 위에 걸지 않는다
  const extra = [more[0], north[0], ...more.slice(1, 5), north[1], north[2], ...more.slice(5), ...north.slice(3)].filter(Boolean);
  const extraClocks = kit.clocks(extra, sub('extraClocks'));
  // 들뜬 마루 널
  const planks = sub('planks'), plankList = [];
  {
    const r = random(44);
    for (let k = 0; k < 18; k++) {
      let col, z; do { col = Math.floor(r.range(6, 43)); z = r.range(-5.0, -0.7); } while (col*kit.PLANK < 2.6 && z > -4.2);
      const g = sub('plank', planks), p = new Parts(); kit.plank(p, 'woodFloor', col, z, r.range(0.42, 0.95), { lift: r.range(0.04, 0.11), end: r() < 0.5 ? 1 : -1, yaw: r.range(-0.05, 0.05) }); p.build(g); plankList.push(g);
    }
  }
  // 창에서 드는 찬 빛과 옅은 안개
  const cold = new THREE.PointLight(0x9fbccb, 0, 6.5, 1.5); cold.position.set(5.2, 1.75, -2.4); group.add(cold); lights.push(cold);
  const haze = kit.mist([[2.6, -4.6, 2.2, 0.55], [4.4, -3.4, 2.4, 0.5], [3.4, -2.2, 2.0, 0.42], [1.2, -4.9, 1.8, 0.5], [4.9, -1.5, 2.2, 0.45], [3.3, -5.4, 1.8, 0.75]].map(([x, z, w, h]) => ({ p: [x, 0.01, z], w, h })), { opacity: 0 }); group.add(haze);

  /* ---------------------------------------------------------------- 5회차의 길어진 거실 */
  let stretch = null, engine = null, cut = null, current = 0;
  const attach = (e) => { engine = e; if (current === 5) openShell(true); };
  // 골격의 거실을 숨기고 남쪽 벽의 충돌을 뺀다. 충돌은 ctx 로 닿을 수 없어 엔진이 필요하다(notes/s2.md)
  function openShell(open) {
    const root = group.parent?.getObjectByName('shell_living');
    if (root) for (const o of root.children) o.visible = !open;
    engine ??= globalThis.engine?.shell ? globalThis.engine : null;
    if (!engine) return;
    const south = (b) => b.min.z > -0.01 && b.max.z < 0.4 && b.min.x > -0.01 && b.max.x < 6.01;
    if (open && !cut) cut = [engine.shell.colliders, engine.shell.solids].map((list) => { const taken = list.filter(south); taken.forEach((b) => list.splice(list.indexOf(b), 1)); return [list, taken]; });
    else if (!open && cut) { cut.forEach(([list, taken]) => list.push(...taken)); cut = null; }
  }

  /* ---------------------------------------------------------------- 충돌, 조사, 회차 */
  const solid = {
    room: [boxOf(0, 0, -4.86, 0.52, SH, -4.17), boxOf(TV.x - 0.64, 0, -5.5, TV.x + 0.64, 1.05, TV.z + 0.25), boxOf(4.05, 0, -5.4, 4.36, 0.2, -4.98)],
    fan: boxOf(0.20, 0, -1.67, 0.56, 0.72, -1.33),
  };
  const furniture = (x, z, tx, tz, half, turn) => { // 비스듬한 탁자는 길이 방향으로 셋으로 나눠 막는다
    const out = [boxOf(x, 0, z - half, x + 0.95, 0.70, z + half)], n = turn ? 3 : 1, c = Math.cos(turn), s = Math.sin(turn), hz = TL/2/n - 0.01, hx = TW/2 - 0.02, ex = c*hx + Math.abs(s)*hz, ez = Math.abs(s)*hx*0.5 + c*hz;
    for (let k = 0; k < n; k++) { const o = (k - (n - 1)/2)*TL/n; out.push(boxOf(tx + s*o - ex, 0, tz + c*o - ez, tx + s*o + ex, TH, tz + c*o + ez)); } return out;
  };

  const sitTarget = new THREE.Mesh(new THREE.BoxGeometry(0.60, 0.24, 1.0), kit.track(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }))); // 앉을 자리(보이지 않음)
  sitTarget.position.set(SEAT.x, 0.46, SEAT.z); group.add(sitTarget); sitTarget.name = 'seat';
  interactables.push(
    { id: 'clock_1010', label: '멈춘 시계', object: clock, type: 'clue', radius: 2.0, loops: [1] },
    { id: 'scratched_photo', label: '긁힌 사진', object: photo, type: 'clue', radius: 2.0, loops: [1] },
    { id: 'testimony_tape', label: '녹음기', object: recorder, type: 'tape', radius: 1.5, loops: [1] },
    { id: 'sofa_view', label: '소파에 앉기', object: sitTarget, type: 'sit', radius: 1.6, loops: [2],
      sit: { position: V(SEAT.x, SEAT.y, SEAT.z), viewDirection: V(0.62, 0, -0.785), exitPosition: V(1.24, 0, -4.05) } },
  );

  let L = LOOPS[1], time = 0, flick = 1, dip = 0, look = 0, seen = false;
  function setLoop(n) {
    n = clamp(Math.round(n) || 1, 1, 5); L = LOOPS[n]; const last = n === 5, was = current; current = n;
    // 가구 위치: 5회차에는 늘어난 쪽의 남쪽 끝으로 옮긴다
    const S = last ? STRETCH.sofa : SOFA, tx = last ? STRETCH.table.x : 2.10, tz = last ? STRETCH.table.z : -2.26;
    sofa.position.set(S.x, 0, S.z); sofa.scale.set(last ? 0.86 : 1, 1, last ? 1.10 : 1); sofaBacks.forEach((g, k) => { g.visible = (k === 1) === last; }); table.position.set(tx, 0, tz); table.scale.x = last ? 0.84 : 1; table.rotation.y = last ? 0 : n === 4 ? -0.36 : -0.30;
    for (const g of [side, wall, tv, fan, curtains, ceilingLamp, floor, ruinWalls]) g.visible = !last;
    for (const [m, c] of sofaTone) { m.color.copy(c); if (last) { const k = m.name === 'throw' ? 1.55 : 1.18; m.color.r *= 0.60*k; m.color.g *= 0.64*k; m.color.b *= 0.83*k; } }
    for (const [m, c] of tableTone) { m.color.copy(c); if (last) { m.color.r *= 0.84; m.color.g *= 1.02; m.color.b *= 1.06; } }
    photo.visible = L.photo !== null; const fallen = L.photo === 'floor'; // 4회차에는 떨어져 바닥에 있다
    if (fallen) { photo.position.set(1.52, 0.012, -4.72); photo.rotation.set(-Math.PI/2 + 0.02, 0.42, 0); } else { photo.position.set(0.004, 1.63, -3.26); photo.rotation.set(0, Math.PI/2, L.photo ?? 0); } slippers.visible = n < 4;
    clutter.base.visible = n < 3; clutter.spill.visible = tipped.visible = n >= 3; tipped.scale.setScalar(last ? 1.4 : 1); tipped.rotation.y = last ? -0.35 : 0; clutter.broken.visible = n >= 4; recorder.visible = n <= 2;
    // 선풍기는 3회차부터 쓰러져 있다
    fan.scale.setScalar(1.12); fan.position.set(n >= 3 ? 0.44 : 0.37, n >= 3 ? 0.10 : 0, n >= 3 ? -1.62 : -1.50); fan.rotation.set(0, n >= 3 ? 0.5 : 0.40, n >= 3 ? -1.45 : 0, 'YXZ');
    shadeGroup.rotation.set(L.tilt*0.6, 0, -L.tilt); shadeGroup.position.x = L.tilt*0.05;
    uRuin.value = L.ruin; flaps.forEach((f, k) => { f.visible = k < L.flaps; }); plankList.forEach((p, k) => { p.visible = !last && k < L.planks; });
    extraClocks.forEach((m) => { m.count = Math.min(L.clocks, extra.length); m.visible = m.count > 0; });
    haze.visible = L.mist > 0; haze.material.uniforms.uOpacity.value = L.mist*0.5; cold.intensity = L.cold; tvLight.intensity = n === 3 ? 0.9 : 0;
    bounce.visible = !last; beam.color.setHex(L.warm); soft.color.setHex(L.warm); halo.visible = L.lamp > 0;
    beam.shadow.needsUpdate = true;
    glint.visible = L.lamp > 0.4;
    if (last) { stretch ??= createStretch(ctx, kit); if (stretch.group.parent !== group) { group.add(stretch.group); } stretch.group.visible = true; } else if (stretch) stretch.group.visible = false;
    if (stretch) for (const l of stretch.lights) { l.visible = last; }
    openShell(last);
    // 충돌 상자는 엔진이 이 배열을 그대로 보고 있으므로 안에서 바꾼다
    colliders.length = 0; colliders.push(...furniture(S.x, S.z, tx, tz, last ? 1.21 : 1.10, table.rotation.y)); if (last) colliders.push(...stretch.colliders); else { colliders.push(...solid.room); if (n < 3) colliders.push(solid.fan); }
    const at = state.player.position; // 사라지는 공간이나 새 벽 속에 남지 않게 한다
    if (engine?.player && ((was === 5 && !last && at.z > -0.25) || (last && at.z > -5.5 && at.z < 0.3 && (at.x > STRETCH.x[1] - 0.3 || at.x > 0 && at.x < STRETCH.x[0] + 0.3)))) engine.player.teleport(3.4, -0.75, engine.player.yaw);
    if (!last) state.flags && (seen = state.hasClue?.('sofa_view') ?? false);
    look = 0; applyLamp(1);
  }

  function applyLamp(k) { const v = L.lamp*k; shadeGroup.updateWorldMatrix(true, false); cone.uniforms.uAt.value.setFromMatrixPosition(beam.matrixWorld); cone.uniforms.uUp.value.set(0, 1, 0).transformDirection(shadeGroup.matrixWorld); cone.uniforms.uK.value = v; beam.intensity = 1.45*v; soft.intensity = 1.35*v; bounce.intensity = 0.25 + 1.15*v; shadeMat.emissiveIntensity = 0.95*v; halo.material.opacity = 0.10*v; }

  function update(dt) {
    time += dt;
    // 5회차에 늘어난 곳은 공통 좌표 밖이라 엔진이 방 이름을 찾지 못한다. 거실로 알려 준다
    if (current === 5 && state.player.position.z > 0 && state.player.position.z < STRETCH.z[1] + 0.3) state.player.room = 'living';
    if (current === 2 && !seen) { // 앉아서 도현의 방 쪽을 잠시 보면 알아챈다
      const f = state.player.forward, e = state.player.eye;
      if (state.player.sitting && Math.hypot(e.x - SEAT.x, e.z - SEAT.z) < 0.4) {
        const dx = DOHYUN_DOOR.x - e.x, dz = DOHYUN_DOOR.z - e.z, l = Math.hypot(dx, dz)*Math.hypot(f.x, f.z) || 1;
        look = (f.x*dx + f.z*dz)/l > Math.cos(0.42) ? look + dt : Math.max(0, look - dt);
        if (look > 1.6) { seen = true; events.emit('clue:found', { id: 'sofa_view' }); }
      } else look = 0;
    }
    if (!group.visible) return;
    if (L.lamp > 0) {
      const calm = state.settings?.reduceFlashing; // 점멸 줄이기
      if (!calm && current > 1 && dip <= 0 && Math.random() < dt*(current === 2 ? 0.10 : 0.35)) dip = 0.12 + Math.random()*0.5;
      dip -= dt; const want = dip > 0 ? (Math.sin(time*61) > 0.2 ? 0.25 : 0.8) : 1 + 0.02*Math.sin(time*9.1)*Math.sin(time*2.3);
      flick += (want - flick)*Math.min(1, dt*(calm ? 3 : 26)); applyLamp(flick);
    }
    if (current === 3) { const v = 0.5 + 0.5*noise(time*11); screen.emissiveIntensity = 0.10 + 0.10*v; tvLight.intensity = 0.55 + 0.5*v; } else screen.emissiveIntensity = 0;
    if (haze.visible) haze.userData.tick(dt);
    if (current === 5) stretch?.update(dt);
  }

  setLoop(1);

  return {
    id: 'living', group, colliders, interactables, lights, hideSpots, setLoop, update,
    attach,               // 선택: attach(engine). 5회차에 남쪽 벽을 여는 데 쓴다
    spawns: { 5: STRETCH.spawn }, // 5회차를 시작하면 좋은 자리
    extraArea: { 5: { x: [STRETCH.x[0] - 1.7, STRETCH.x[1]], z: STRETCH.z } }, // 걷기 점검이 집 밖으로 보지 않게 (서쪽은 움푹 들어간 곳까지)
    soundPlaces: (n) => ({ clock: n === 5 ? { x: STRETCH.x[0] + 0.05, y: 1.75, z: 12.0 } : { x: 0.02, y: 1.87, z: -2.08 } }), // 소리 담당이 회차마다 읽는다
    dispose() { if (cut) openShell(false); stretch?.dispose(); kit.dispose(group); },
  };
}
