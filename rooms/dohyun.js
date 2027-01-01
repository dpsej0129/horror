// 도현의 방 (목표 이미지 08). 사건 현장. 켜진 불이 없어 손전등으로 비춰 본다.
// 서쪽 벽에 트로피 선반, 남서쪽 구석에 침대, 북쪽 벽에 책상. 1회차에는 문이 테이프로 막혀 있다.
import { createKit, Cloth, SOLID, heightOf, noise3, util } from './bedkit.js';

export const TITLE = '도현의 방';

export function createRoom(ctx) {
  const { THREE, events } = ctx;
  const kit = createKit(ctx, 8), { rnd, detail, rbox, rgb, box, zone } = kit;
  const group = new THREE.Group(); group.name = 'room_dohyun';
  const colliders = [], interactables = [], lights = [], hideSpots = [], only = [];
  const put = (b, name, loops) => { const o = b.build({ name }); group.add(o); if (loops) only.push([o, loops]); return o; };

  kit.material('wood', 'woodDark', { ...kit.timber(0x7b5638), roughness: 0.70, grime: { stain: 0.45, dust: 0.12, wear: 0.08 } });
  kit.material('deskTop', 'woodDark', { ...kit.timber(0x5a4534), roughness: 0.62, grime: { stain: 0.45, dust: 0.20, wear: 0.15 } });
  kit.material('brass', 'brass', { color: kit.dye('brass', 0xb4a68c), envMapIntensity: 2.6, metalness: 0.72, roughness: 0.80, grime: { stain: 0.55, dust: 0.25 } });

  kit.ownMaterial('steel', { roughness: 0.46, metalness: 0.35, envMapIntensity: 1.6 }, { stain: 0.35 }); kit.ownMaterial('painted', { roughness: 0.72 }, { stain: 0.55 });

  /* ------------------------------------------------ 서쪽 가벽: 낡은 줄무늬 벽지. 목표 이미지에는 이 벽에 창이 없다 */
  const WALL = -1.236;
  {
    const paper = kit.canvasTexture(512, 1024, (g, W, H) => {
      g.fillStyle = '#e2ded3'; g.fillRect(0, 0, W, H); const n = 8, w = W/n;
      for (let k = 0; k < n; k++) { // 가는 세로줄 사이에 작은 꽃무늬
        const x = k*w; g.fillStyle = 'rgba(160,146,112,.07)'; g.fillRect(x, 0, w*0.50, H); g.fillStyle = 'rgba(140,124,92,.10)'; for (const q of [0, 0.50]) g.fillRect(x + w*q - 0.8, 0, 1.6, H); g.fillStyle = 'rgba(236,230,214,.12)'; g.fillRect(x + w*0.72, 0, 1.4, H);
        for (let y = 0; y < H; y += 64) { const cy = y + (k % 2 ? 32 : 0) + 16, cx = x + w*0.25; g.fillStyle = 'rgba(168,134,92,.30)'; for (let q = 0; q < 6; q++) { const a = q*1.047; g.beginPath(); g.ellipse(cx + Math.cos(a)*4.6, cy + Math.sin(a)*6.0, 2.5, 3.5, a, 0, 7); g.fill(); } g.beginPath(); g.arc(cx, cy, 2.0, 0, 7); g.fill(); g.fillStyle = 'rgba(150,122,82,.20)'; g.fillRect(cx - 0.8, cy + 9, 1.6, 15); g.beginPath(); g.ellipse(cx + 5, cy + 18, 4.2, 1.8, -0.7, 0, 7); g.ellipse(cx - 5, cy + 21, 4.2, 1.8, 0.7, 0, 7); g.fill(); }
      }
      for (let k = 0; k < 900; k++) { g.fillStyle = `rgba(${k % 2 ? '80,62,36' : '240,232,208'},${rnd.in(0.01, 0.06)})`; g.fillRect(rnd()*W, rnd()*H, rnd.in(1, 5), rnd.in(4, 40)); }
    }, { repeat: true });
    kit.ownMaterial('stripe', { map: paper, color: rgb(1.80, 1.84, 1.96), roughness: 0.93 }, { stain: 0.42, scale: 0.8 });
    const b = kit.batch(), z0 = -13.7, z1 = -9.8, W = z1 - z0, n = 26;
    b.add(kit.facing(kit.surface(n, 14, (u, v) => { const z = z0 + W*u, y = 2.4*(1 - v); return [WALL + 0.0035*noise3(z*1.1, y*1.0, 4), y, z]; }, { uv: (u, v) => [u*W/0.86, (1 - v)*2.4/1.72], color: (u, v) => { const e = Math.min(u, 1 - u)*W, y = 2.4*(1 - v); return (1 - 0.40*Math.exp(-e/0.16))*(1 - 0.38*Math.exp(-y/0.14))*(1 - 0.52*Math.exp(-(2.4 - y)/0.34)); } }), 1, 0, 0), 'stripe');
    // 걸레받이와 천장 몰딩을 새 벽 앞으로 옮긴다
    b.add(rbox(0.016, 0.095, W, 0.003), 'wood', { at: [WALL + 0.008, 0.0475, (z0 + z1)/2] }); b.add(rbox(0.024, 0.012, W, 0.003), 'wood', { at: [WALL + 0.012, 0.098, (z0 + z1)/2] });
    for (const [t, h, y] of [[0.050, 0.022, 2.389], [0.036, 0.022, 2.368], [0.020, 0.026, 2.345]]) b.add(rbox(t, h, W, 0.004), 'woodDeep', { at: [WALL + t/2, y, (z0 + z1)/2] });
    // 들떠서 늘어진 벽지 조각과 오래된 테이프 자국
    kit.ownMaterial('flap', { roughness: 0.95, side: THREE.DoubleSide }, { stain: 0.5 }); kit.ownMaterial('old', { color: 0xffffff, transparent: true, opacity: 0.70, roughness: 0.6, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });
    // 천장 가까이에서 세모꼴로 벗겨진 벽지. 양쪽 가장자리가 희게 말려 있다
    const peel = (flip) => kit.canvasTexture(256, 256, (g, W, H) => {
      g.clearRect(0, 0, W, H); if (flip) { g.translate(W, 0); g.scale(-1, 1); }
      g.beginPath(); g.moveTo(26, 0); g.lineTo(214, 0); g.quadraticCurveTo(170, 96, 128, 214); g.quadraticCurveTo(70, 110, 26, 0); g.fillStyle = '#9a917b'; g.fill(); g.save(); g.clip();
      for (let k = 0; k < 40; k++) { const x = (k*73 % 256), y = (k*131 % 230), r = 14 + k*17 % 40, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, k % 2 ? 'rgba(84,72,52,.26)' : 'rgba(190,180,154,.26)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r*2, r*2); }
      g.filter = 'blur(6px)'; g.strokeStyle = 'rgba(40,32,20,.5)'; g.lineWidth = 16; g.beginPath(); g.moveTo(26, 0); g.quadraticCurveTo(70, 110, 128, 214); g.stroke(); g.restore(); g.filter = 'none';
      const curl = (p, c0, c1) => { g.beginPath(); g.moveTo(...p[0]); g.quadraticCurveTo(...p[1], ...p[2]); g.quadraticCurveTo(...p[3], ...p[0]); const q = g.createLinearGradient(p[0][0], 0, p[2][0], 0); q.addColorStop(0, c0); q.addColorStop(1, c1); g.fillStyle = q; g.shadowColor = 'rgba(14,10,6,.8)'; g.shadowBlur = 9; g.shadowOffsetY = 5; g.fill(); g.shadowColor = 'transparent'; };
      curl([[14, 0], [58, 118], [130, 226], [104, 92]], '#c9c4b6', '#efece4'); curl([[202, 62], [156, 118], [126, 226], [232, 150]], '#f2efe8', '#bdb7a8');
    });
    const tint1 = (q) => q.setAttribute('color', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count*3).fill(1), 3)); // 재질이 정점색을 곱한다
    for (const [y, z, w, h, f] of [[2.145, -10.93, 0.30, 0.34, 0], [2.19, -13.12, 0.34, 0.34, 1]]) { const m = new THREE.Mesh(tint1(new THREE.PlaneGeometry(w, h).rotateY(Math.PI/2)), kit.ownMaterial(`peelTop${f}`, { map: peel(f), color: rgb(1.7, 1.72, 1.78), transparent: true, depthWrite: false, roughness: 0.95 })); m.name = 'peel_top'; m.position.set(WALL + 0.0066, y, z); m.receiveShadow = true; group.add(m); }
    for (const [y, z, w, h, r] of [[1.80, -10.90, 0.44, 0.032, 0], [1.60, -10.93, 0.034, 0.24, 0], [1.47, -10.28, 0.15, 0.034, 0.7], [1.60, -13.17, 0.17, 0.042, 0], [2.00, -13.25, 0.20, 0.034, 0.75], [1.52, -11.13, 0.036, 0.13, 0]]) b.add(new THREE.PlaneGeometry(w, h).rotateY(Math.PI/2), 'old', { at: [WALL + 0.0056, y, z], rot: [r, 0, 0], color: 0xa58a55 });
    // 걸레받이 위로 뜯겨 드러난 회벽
    b.add(kit.facing(kit.surface(40, 8, (u, v) => { const z = -12.35 + 1.05*u, top = 0.10 + 0.17*util.smooth(0, 0.14, u)*util.smooth(1, 0.80, u)*(0.55 + 0.9*util.ridge3(z*7, 1, 3)); return [WALL + 0.0048, lerp(0.10, top, 1 - v), z]; }), 1, 0, 0), 'flap', { color: 0xc6c0b1 });
    for (const [z, y, w, h] of [[-12.10, 0.22, 0.10, 0.09], [-11.66, 0.26, 0.13, 0.10], [-11.88, 0.20, 0.07, 0.07]]) b.add(kit.facing(kit.surface(5, 5, (u, v) => [WALL + 0.006 + 0.045*(1 - v)**2*(1 - v)*Math.sin(u*2 + 0.6), y - h/2 + h*(1 - v)*(0.6 + 0.4*Math.sin(u*3.1)), z + (u - 0.5)*w]), 1, 0, 0), 'flap', { color: 0xc4b99d });
    const g = put(b, 'west_wall'); void g; colliders.push(box([-1.3, 0, z0], [WALL, 2.4, z1]));
  }

  /* ------------------------------------------------ 트로피 선반 */
  const SH = { y: 1.222, z0: -12.86, z1: -11.27, d: 0.165 }, SX = WALL + 0.078, EMPTY = -12.09;
  {
    const b = kit.batch(), W = SH.z1 - SH.z0, zc = (SH.z0 + SH.z1)/2;
    b.add(rbox(SH.d, 0.022, W, 0.003), 'painted', { at: [WALL + SH.d/2, SH.y - 0.011, zc], color: 0xa39d90 });
    for (const z of [-11.49, -12.72]) { b.add(rbox(0.012, 0.16, 0.026, 0.002), 'painted', { at: [WALL + 0.006, SH.y - 0.10, z], color: 0x8f8a7e }); b.add(rbox(0.012, 0.165, 0.020, 0.002), 'painted', { at: [WALL + 0.066, SH.y - 0.078, z], rot: [0, 0, -0.82], color: 0x8f8a7e }); b.add(rbox(0.13, 0.012, 0.024, 0.002), 'painted', { at: [WALL + 0.068, SH.y - 0.028, z], color: 0x8f8a7e }); }
    const T = (z, kind, h, o = {}) => kit.trophy(b, kind, { at: [SX + (o.x || 0), SH.y + 0.0005, z], rot: [0, Math.PI/2 + (o.r || 0), 0] }, { h, ...o });
    const A = { base: 0x4c4638, tag: 0xb9b5a8, foot: 0.25 }, C = { base: 0x5a3a26, tag: 0xb5aea0, foot: 0.25 };
    T(-11.465, 'cup', 0.300, { ...A, k: 0.95, color: 0xb9b6a6, r: 0.1 }); T(-11.635, 'cup', 0.225, { ...A, k: 1.08, color: 0xa7a08e, foot: 0.30 }); T(-11.835, 'cup', 0.325, { ...A, k: 0.98, color: 0xaaa698, r: -0.1, base: 0x54382c }); T(-11.742, 'medal', 0.158, { x: 0.035, color: 0xd0b56c, base: 0x4c4638 });
    T(-12.290, 'cup', 0.265, { ...C, k: 0.76, color: 0xb08d6c }); T(-12.398, 'column', 0.385, { color: 0xc2ad86, tag: 0xc8c2b4 }); T(-12.505, 'cup', 0.235, { ...C, k: 0.92, color: 0xa88c74, r: 0.15 }); T(-12.690, 'cup', 0.340, { ...C, k: 0.95, color: 0xc08a58, r: -0.05 });
    // 리본에 걸린 메달
    kit.ownMaterial('ribbon', { roughness: 0.85, side: THREE.DoubleSide }, { stain: 0.4 });
    for (const [z, c1, c2, l] of [[-11.625, 0xa9793a, 0xd8cdb4, 0.205], [-11.785, 0x6b3550, 0xcfc6b8, 0.225], [-12.305, 0x3f4d86, 0xcdc6bb, 0.215], [-12.515, 0xb5863f, 0x5d3f6d, 0.220]]) {
      const X = WALL + SH.d + 0.004, y0 = SH.y - 0.004, y1 = y0 - l;
      for (const s of [-1, 1]) for (const [q, c] of [[-0.0076, c1], [0, c2], [0.0076, c1]]) { const top = z + s*0.037 + q, bot = z + s*0.006 + q*0.55; b.add(kit.facing(kit.surface(2, 6, (u, v) => { const zz = top + (bot - top)*v + (u - 0.5)*0.0077; return v < 0.12 ? [X - 0.05*(1 - v/0.12), SH.y + 0.0015, zz] : [X + 0.004 + 0.0015*s, y0 + (y1 - y0)*(v - 0.12)/0.88, zz]; }), 1, 0, 0), 'ribbon', { color: c }); }
      b.add(new THREE.TorusGeometry(0.006, 0.0012, 6, 14), 'brass', { at: [X + 0.004, y1 - 0.003, z], rot: [0, Math.PI/2, 0] });
      const gold = z > -12 ? 0x8f7a54 : 0xe6cc8a; b.add(kit.cyl(0.0285, 0.0285, 0.004, 30), 'brass', { at: [X + 0.005, y1 - 0.034, z], rot: [0, 0, Math.PI/2], color: gold }); b.add(new THREE.TorusGeometry(0.0270, 0.0022, 7, 30), 'brass', { at: [X + 0.0068, y1 - 0.034, z], rot: [0, Math.PI/2, 0], color: gold });
      b.add(new THREE.SphereGeometry(0.0125, 12, 8), 'brass', { at: [X + 0.0065, y1 - 0.033, z], scale: [0.28, 1.15, 0.8], color: gold });
    }
    put(b, 'shelf'); colliders.push(box([-1.3, SH.y - 0.10, SH.z0], [SX + SH.d/2, SH.y + 0.34, SH.z1]));
    // 사라진 트로피의 자리: 벽에 남은 밝은 그림자와 선반 먼지의 네모 자국
    const mark = kit.keep(new THREE.MeshStandardMaterial({ map: markTexture(), transparent: true, depthWrite: false, roughness: 0.95 })), m = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.33), mark); m.position.set(WALL + 0.0062, SH.y + 0.165, EMPTY); m.rotation.y = Math.PI/2; m.receiveShadow = true; m.name = 'empty_mark'; group.add(m);
    const dust = kit.keep(new THREE.MeshStandardMaterial({ map: dustTexture(), transparent: true, depthWrite: false, roughness: 1 })), d = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.01, SH.d - 0.006), dust); d.rotation.set(-Math.PI/2, 0, Math.PI/2, 'YXZ'); d.rotation.y = 0; d.position.set(WALL + SH.d/2, SH.y + 0.0012, zc); d.receiveShadow = true; d.name = 'shelf_dust'; group.add(d);
  }
  // 원판과 기둥이 햇빛을 가려 그 부분만 덜 바랬다
  function markTexture() {
    return kit.canvasTexture(256, 338, (g, W, H) => {
      const cx = W/2, cy = H*0.40, R = W*0.33; g.filter = 'blur(4px)';
      const r = g.createRadialGradient(cx, cy, 0, cx, cy, R*1.18); r.addColorStop(0, 'rgba(84,76,62,.40)'); r.addColorStop(0.62, 'rgba(74,66,53,.50)'); r.addColorStop(0.84, 'rgba(52,45,35,.74)'); r.addColorStop(0.92, 'rgba(56,48,38,.42)'); r.addColorStop(1, 'rgba(70,60,46,0)');
      g.fillStyle = r; g.fillRect(0, 0, W, H*0.86); g.fillStyle = 'rgba(66,58,46,.46)'; g.fillRect(cx - R*0.20, cy + R, R*0.40, H*0.17); g.fillStyle = 'rgba(60,52,41,.56)'; g.fillRect(cx - R*0.60, H*0.84, R*1.20, H*0.16);
      g.filter = 'none'; g.globalCompositeOperation = 'destination-out'; for (let k = 0; k < 420; k++) { g.fillStyle = `rgba(0,0,0,${rnd.in(0.03, 0.16)})`; g.fillRect(rnd()*W, rnd()*H, rnd.in(1, 5), rnd.in(1, 9)); }
    });
  }
  function dustTexture() {
    const W = SH.z1 - SH.z0; // u: z 방향, v: 벽 -> 앞
    return kit.canvasTexture(1024, 108, (g, w, h) => {
      g.fillStyle = 'rgba(158,150,134,.80)'; g.fillRect(0, 0, w, h); for (let k = 0; k < 3600; k++) { g.fillStyle = `rgba(${k % 2 ? '96,88,74' : '196,188,170'},${rnd.in(0.05, 0.30)})`; g.fillRect(rnd()*w, rnd()*h, rnd.in(0.6, 2.6), rnd.in(0.6, 2.6)); }
      const px = (z) => (z - SH.z0)/W*w; g.globalCompositeOperation = 'destination-out'; g.fillStyle = 'rgba(0,0,0,.94)'; const s = 0.100/W*w; g.fillRect(px(EMPTY) - s/2, h*0.5 - s*0.40, s, s*0.80); // 받침이 놓였던 자리만 먼지가 없다
      g.fillStyle = 'rgba(0,0,0,.45)'; for (let k = 0; k < 4; k++) { g.beginPath(); g.ellipse(px(EMPTY) + 15 + k*7, h*0.86 - k*3, 3.2, 7.5, 0.2, 0, 7); g.fill(); } // 손끝이 스친 자국
    });
  }

  /* ------------------------------------------------ 침대 */
  const BED = { x0: WALL + 0.01, x1: 0.74, z0: -11.15, z1: -9.99, rail: 0.36, top: 0.52 };
  {
    const b = kit.batch(), { x0, x1, z0, z1 } = BED, P = 0.06, L = x1 - x0, W = z1 - z0, cx = (x0 + x1)/2, cz = (z0 + z1)/2;
    for (const z of [z0 + P/2, z1 - P/2]) { b.add(rbox(P, 0.42, P, 0.005), 'wood', { at: [x1 - P/2, 0.21, z] }); b.add(rbox(P, 0.93, P, 0.005), 'wood', { at: [x0 + P/2, 0.465, z] }); b.add(rbox(L - P*2 + 0.01, 0.16, 0.030, 0.004), 'wood', { at: [cx, BED.rail - 0.09, z] }); }
    for (let k = 0; k < 3; k++) b.add(rbox(0.50, 0.105, 0.012, 0.003), 'wood', { at: [x0 + 0.42 + k*0.56, BED.rail - 0.09, z0 - 0.004] });
    b.add(rbox(0.030, 0.16, W - P*2 + 0.01, 0.004), 'wood', { at: [x1 - P/2, BED.rail - 0.09, cz] }); b.add(rbox(0.024, 0.46, W - P*2 + 0.01, 0.003), 'wood', { at: [x0 + 0.034, 0.65, cz] }); b.add(rbox(0.040, 0.055, W - P*2 + 0.01, 0.005), 'wood', { at: [x0 + 0.034, 0.89, cz] });
    for (let k = 0; k < 8; k++) b.add(rbox(0.07, 0.016, W - 0.08, 0.002), 'woodDeep', { at: [x0 + 0.16 + k*(L - 0.32)/7, 0.27, cz] });
    const wr = (p, o) => 0.007*noise3(p[0]*2.4, p[2]*2.7, 3) + (o[1] > 0.5 ? 0.026*Math.max(0, util.ridge3(p[0]*4 + p[2]*2.2, p[2]*2.0 - p[0], 8) - 0.45) - 0.006 : 0.030*(util.ridge3((p[0] + p[2])*11 + p[1]*5, p[1]*2.4, 5) - 0.5));
    b.add(kit.softBox(L - 0.11, 0.21, W - 0.05, 0.05, detail ? 0.034 : 0.07, wr), 'sheet', { at: [cx + 0.005, BED.top - 0.105, cz], color: 0xa7a194 });
    b.add(kit.pillow(0.68, 0.45, 0.18, 33), 'sheet', { at: [x0 + 0.33, BED.top + 0.006, cz + 0.02], rot: [0, 0.22, -0.16], color: 0xb1aa97 });
    const lay = (o) => { const { w, h, c, yaw, sd, mound = 0.08, sq = 0.86, n = 34, lift = 0, under = null, out = 0.006, f = 2.0 } = o, C = Math.cos(yaw), S = Math.sin(yaw), hill = kit.folds({ at: [c[0], BED.top, c[1]], rx: w*0.5, rz: h*0.45, h: mound, yaw: yaw + 0.5, seedNo: sd, f });
      const on = (x, z) => z > z0 + 0.07 && x < x1 - 0.06, ground = [SOLID.box([x0 + 0.06, BED.top - 0.2, z0 + 0.03 - out*0.5], [x1 - 0.03, BED.top + 0.006, z1 - 0.03], 0.05), SOLID.box([x0, 0.20, z0 - out], [x1 + 0.004 + out*0.5, BED.rail, z1], 0.01), SOLID.floor(0.004), SOLID.wall('z', -9.81, -1), SOLID.terrain((x, z) => (on(x, z) ? Math.max(hill(x, z), under ? under(x, z) : -1) : -1))];
      const q = new Cloth({ nu: kit.cells(n*Math.sqrt(w/h)), nv: kit.cells(n*Math.sqrt(h/w)), w, h, solids: ground, friction: 0.72, bend: o.bend || 0.10, gap: o.gap || 0.010, place: (u, v) => { const x = (u - 0.5)*w*sq, z = (v - 0.5)*h*sq; return [c[0] + x*C + z*S + 0.05*noise3(u*4, v*4, sd), BED.top + 0.20 + lift + 0.05*noise3(u*8, v*6, sd + 4), c[1] - x*S + z*C + 0.05*noise3(u*4, v*4, sd + 8)]; } });
      q.run(detail ? 90 : 54, 6); return q; };
    // 구겨진 이불 홑청, 그 위에 뭉친 천, 문 쪽으로 흘러내린 담요를 차례로 겹친다
    const s1 = lay({ w: 0.98, h: 1.20, c: [0.06, -10.80], yaw: 0.16, sd: 3, mound: 0.085, sq: 0.80, f: 2.6 }), h1 = heightOf(s1);
    const s2 = lay({ w: 0.92, h: 0.80, c: [-0.20, -10.62], yaw: 0.55, sd: 21, mound: 0.15, sq: 0.62, f: 2.4, under: h1, lift: 0.06, gap: 0.016 }), h2 = heightOf(s2, h1);
    const s3 = lay({ w: 1.12, h: 1.40, c: [0.34, -10.76], yaw: -0.10, sd: 11, mound: 0.080, sq: 0.84, f: 2.2, under: h2, lift: 0.10, out: 0.020, gap: 0.022 });
    const K = detail > 1 ? 5 : detail ? 4 : 3, cr = kit.crumple(11, { amp: 0.040, yaw: 0.95, f: 1.15, shade: 0.45 }); b.add(kit.clothGeometry(s1, { k: K, ...cr }), 'sheet', { color: 0xc0b9a8 }); b.add(kit.clothGeometry(s2, { k: K, ...cr }), 'sheet', { color: 0xb2ab9d }); b.add(kit.clothGeometry(s3, { k: K, ...cr }), 'cloth', { color: 0x9b8d82 });
    put(b, 'bed'); colliders.push(box([x0, 0, z0], [x1, 0.70, z1]));
  }

  /* ------------------------------------------------ 책상 */
  const DK = { x: -0.02, z: -13.325, w: 1.70, d: 0.72, h: 0.755 };
  {
    const b = kit.batch(), o = b.inside({ at: [DK.x, 0, DK.z] }), Y = DK.h;
    kit.desk(o, { w: DK.w, d: DK.d, h: DK.h, drawer: 1, drawers: 3, unit: 0.44, top: 'deskTop', body: 'wood', handle: 'steel', unitBody: 'white', unitColor: 0xa7a194 });
    kit.material('white', 'fabric', { map: null, normalMap: null, roughnessMap: null, color: kit.rgb(1, 1, 1), roughness: 0.6, grime: { stain: 0.38 } });
    kit.deskLamp(b, { foot: [-0.66, Y, -13.52], elbow: [-0.62, Y + 0.25, -13.60], head: [-0.76, Y + 0.375, -13.42], aim: [0.34, -0.74, 0.42], color: 0x74736c, inner: 0xb9b5a8, r: 0.098 });
    const page = (x, z, r, k, w = 0.21, h = 0.297, c = 0.012) => b.add(kit.sheet(w, h, { kind: k, curl: c }), 'page', { at: [x, Y + 0.001 + rnd()*0.003, z], rot: [0, r, 0] });
page(-0.38, -13.16, 1.2, 1); page(-0.20, -13.24, 1.9, 5); page(-0.06, -13.12, 1.5, 0); page(-0.42, -13.32, 0.6, 1); page(0.10, -13.22, 2.0, 1); page(0.02, -13.34, 1.0, 5);
    // 펼친 책 두 권
    for (const [x, z, r, k] of [[-0.62, -13.16, 1.35, 1], [0.40, -13.14, 1.80, 5]]) { const q = b.inside({ at: [x, Y, z], rot: [0, r, 0] }); for (const s of [-1, 1]) { q.add(rbox(0.150, 0.012, 0.215, 0.002), 'paper', { at: [s*0.078, 0.007, 0], color: 0xb5ad98 }); q.add(kit.facing(kit.surface(8, 3, (u, v) => { const t = (s > 0 ? u : 1 - u)*0.148; return [s*(0.004 + t), 0.0145 + 0.012*Math.exp(-(((t - 0.030)/0.028)**2)), (v - 0.5)*0.212]; }, { uv: (u, v) => [((k % 3) + 0.02 + u*0.96)/3, (k < 3 ? 0.99 : 0.49) - v*0.48] }), 0, 1, 0), 'page'); } }
    kit.bookShelf(b, [[0.030, 0.225, 0.155, 0x3f5a66], [0.022, 0.205, 0.145, 0x6d2f26], [0.026, 0.215, 0.15, 0x6f6a58], [0.018, 0.195, 0.14, 0x2f3b30]], { at: [-0.40, Y, -13.53] });
    kit.bookPile(b, 4, { at: [0.52, Y, -13.44], rot: [0, 1.75, 0] }, { w: 0.145, d: 0.205, colors: [0x2d3a3c, 0x8a7f63, 0x4a2a24, 0x5b6152] }); kit.bookPile(b, 2, { at: [0.10, Y, -13.50], rot: [0, 1.4, 0] }, { w: 0.14, d: 0.20, colors: [0x343230, 0x7c7461] });
    kit.mug(b, { at: [-0.12, Y, -13.44], rot: [0, 1.1, 0] }, 0x5d5a55); kit.pen(b, { at: [0.04, Y, -13.02], rot: [0, 1.1, 0] }, 0x1c1f28); kit.pen(b, { at: [0.62, Y, -13.10], rot: [0, 0.4, 0] }, 0x7a7466);
    // 벽의 코르크 판
    const N = -13.697, p = b.inside({ at: [0.02, 1.33, N] }), PW = 1.10, PH = 0.64; p.add(rbox(PW, PH, 0.012, 0.002), 'matte', { at: [0, 0, 0.008], color: 0x6f5639 });
    for (const s of [-1, 1]) { p.add(rbox(PW + 0.03, 0.028, 0.020, 0.003), 'wood', { at: [0, s*PH/2, 0.012] }); p.add(rbox(0.028, PH + 0.02, 0.020, 0.003), 'wood', { at: [s*PW/2, 0, 0.012] }); }
    for (const [x, y, w, h, k, r] of [[-0.40, 0.12, 0.15, 0.21, 1, 0.04], [-0.22, 0.16, 0.13, 0.17, 5, -0.05], [-0.35, -0.16, 0.18, 0.12, 0, 0.08], [-0.06, 0.08, 0.17, 0.24, 1, 0.02], [0.14, 0.17, 0.12, 0.15, 0, -0.07], [0.12, -0.12, 0.16, 0.20, 5, 0.05], [0.32, 0.06, 0.17, 0.23, 1, -0.03], [0.44, -0.17, 0.12, 0.13, 0, 0.1], [-0.13, -0.19, 0.12, 0.15, 4, -0.06]]) { p.add(kit.facing(kit.sheet(w, h, { kind: k, curl: 0.010 }), 0, 1, 0), 'page', { at: [x, y, 0.016], rot: [Math.PI/2, 0, r], order: 'ZXY' }); p.add(new THREE.SphereGeometry(0.0055, 8, 6), 'shiny', { at: [x, y + h*0.42, 0.030], color: [0x8a1f18, 0x23407a, 0xa98a2a][k % 3] }); }
    put(b, 'desk'); colliders.push(box([DK.x - DK.w/2, 0, -13.7], [DK.x + DK.w/2, DK.h, DK.z + DK.d/2]));
    // 책상 밑 가방
    const bag = kit.batch(); kit.backpack(bag, { color: 0x5b5a4e, h: 0.40, w: 0.32, d: 0.19, slump: 0.55 }, { at: [-0.74, 0, -12.80], rot: [-0.24, 1.35, 0] }); put(bag, 'bag');
    colliders.push(box([-0.92, 0, -12.96], [-0.55, 0.36, -12.62]));
  }

  /* ------------------------------------------------ 쓰러진 학교 의자 */
  {
    // 의자 좌표: x 폭, y 높이, z 앞(+). 옆으로 누워 등받이가 남쪽, 등 뒤가 문 쪽을 본다
    const b = kit.batch(), lay = new THREE.Matrix4().makeTranslation(-0.42, 0.205, -12.77).multiply(new THREE.Matrix4().makeRotationY(0.43)).multiply(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0))), c = b.inside(lay), H = 0.42, R = 0.0105;
    const bend = (w, h, t, k) => kit.surface(12, 8, (u, v) => { const x = (u - 0.5)*w, r = Math.abs(v - 0.5)*2, e = 1 - 0.10*r**4; return [x*e, (v - 0.5)*h, k*(1 - (2*u - 1)**2)*0.022 + t]; });
    const board = (w, h, m) => { const s = new THREE.Shape(), r = 0.045; s.moveTo(-w/2 + r, -h/2); s.lineTo(w/2 - r, -h/2); s.quadraticCurveTo(w/2, -h/2, w/2, -h/2 + r); s.lineTo(w/2, h/2 - r); s.quadraticCurveTo(w/2, h/2, w/2 - r, h/2); s.lineTo(-w/2 + r, h/2); s.quadraticCurveTo(-w/2, h/2, -w/2, h/2 - r); s.lineTo(-w/2, -h/2 + r); s.quadraticCurveTo(-w/2, -h/2, -w/2 + r, -h/2); return kit.extrude(s, 0.013, 0.002, 6); }; void bend;
    // 앉는 판과 등판
    const PLY = rgb(1.55, 1.62, 1.70);
    c.add(board(0.39, 0.38), 'ply', { at: [0, H, 0.0], rot: [Math.PI/2, 0, 0], color: PLY }); c.add(board(0.40, 0.19), 'ply', { at: [0, H + 0.33, -0.215], rot: [-0.13, 0, 0], color: PLY });
    for (const s of [-1, 1]) { // 굽은 쇠파이프 다리 두 벌
      const x = s*0.175; c.add(kit.tube([[x, 0.012, 0.215], [x, 0.22, 0.190], [x, H - 0.045, 0.165], [x, H - 0.018, 0.120], [x, H - 0.018, -0.10], [x, H + 0.03, -0.185], [x, H + 0.22, -0.205], [x, H + 0.40, -0.232]], R, { seg: 60, sides: 10 }), 'steel', { color: 0x8b8a86 });
      c.add(kit.tube([[x, H - 0.02, -0.06], [x, 0.25, -0.155], [x, 0.012, -0.235]], R, { seg: 24, sides: 10 }), 'steel', { color: 0x8b8a86 }); for (const z of [0.216, -0.236]) c.add(kit.cyl(0.0145, 0.0145, 0.028, 12), 'rubber', { at: [x, 0.012, z], color: 0xffffff });
      for (const y of [H + 0.28, H + 0.38]) c.add(new THREE.SphereGeometry(0.006, 8, 6), 'metal', { at: [s*0.15, y, -0.204 - (y - H - 0.28)*0.13] });
    }
    for (const [y, z] of [[H - 0.022, 0.13], [H - 0.022, -0.11], [0.15, -0.195]]) c.add(kit.tube([[-0.175, y, z], [0.175, y, z]], R*0.85, { seg: 2, sides: 8 }), 'steel', { color: 0x8b8a86 });
    put(b, 'chair'); colliders.push(box([-0.66, 0, -12.92], [0.20, 0.40, -12.06]));
  }

  /* ------------------------------------------------ 바닥: 깨진 액자, 흩어진 종이 */
  const FR = [[1.42, -11.66], [1.13, -12.09], [1.49, -12.33], [1.78, -11.89]]; // 바닥에 떨어진 액자의 네 귀퉁이
  {
    const b = kit.batch(), cx = 1.455, cz = -11.995, yaw = Math.atan2(-(FR[2][1] - FR[1][1]), FR[2][0] - FR[1][0]), o = b.inside({ at: [cx, 0.004, cz], rot: [0, yaw, 0] }), W = 0.44, D = 0.53, F = 0.030;
    // 틀: 한 변은 부러져 어긋났다
    const side = (w, d, at, rot = [0, 0, 0]) => { o.add(rbox(w, 0.020, d, 0.004), 'ply', { at, rot, color: 0xc9b096 }); o.add(rbox(w > d ? w : d*0 + w*0.45, 0.006, d > w ? d : w*0 + d*0.45, 0.002), 'ply', { at: [at[0]*0.965, at[1] + 0.012, at[2]*0.965], rot, color: 0xe0c8ac }); };
    side(F, D, [-W/2 + F/2, 0.011, 0]); side(W, F, [0, 0.011, D/2 - F/2]); side(F, D, [W/2 - F/2, 0.011, 0]); side(W*0.50, F, [-W*0.25, 0.013, -D/2 + F/2], [0, 0.05, 0.02]); side(W*0.46, F, [W*0.26, 0.026, -D/2 + F/2 - 0.02], [0, -0.13, -0.05]);
    // 대지: 사진과 함께 뜯겨서 가장자리만 남았다. 뒤판이 없어 마루가 그대로 보인다
    const strip = (x, z, w, d, seedNo, side) => o.add(kit.facing(kit.surface(w > d ? 18 : 4, d > w ? 18 : 4, (u, v) => { const t = w > d ? u : v, e = 0.012*util.ridge3(t*7, seedNo, 2), k = side[0] ? (side[0] > 0 ? u : 1 - u) : (side[1] > 0 ? v : 1 - v); return [x + (u - 0.5)*w + side[0]*e*k, 0.0062 + 0.0014*noise3(u*4, v*4, seedNo), z + (v - 0.5)*d + side[1]*e*k]; }), 0, 1, 0), 'paper', { color: 0xaaa392 });
    const IW = W/2 - F, ID = D/2 - F; strip(-IW + 0.022, 0, 0.044, ID*2, 3, [1, 0]); strip(0, ID - 0.020, IW*2, 0.040, 5, [0, -1]); strip(IW - 0.022, ID*0.55, 0.044, ID*0.86, 7, [-1, 0]); strip(IW*0.50, -ID + 0.021, IW*0.80, 0.042, 9, [0, 1]); strip(IW - 0.022, -ID*0.66, 0.044, ID*0.55, 11, [-1, 0]); strip(-IW*0.62, -ID + 0.020, IW*0.55, 0.040, 13, [0, 1]);
    // 유리 조각
    kit.ownMaterial('shard', { color: 0x9fb0b2, roughness: 0.08, metalness: 0.0, transparent: true, opacity: 0.15, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false, envMapIntensity: 3.0 }); kit.ownMaterial('edge', { color: 0xb4c4c4, roughness: 0.25, side: THREE.DoubleSide });
    const shard = (bb, x, y, z, r, tilt) => { const n = 3 + Math.floor(rnd()*3), a0 = rnd()*6.28, P = []; for (let k = 0; k < n; k++) { const a = a0 + (k + rnd.in(-0.3, 0.3))/n*6.283, q = r*rnd.in(0.45, 1.15); P.push([Math.cos(a)*q, Math.sin(a)*q]); }
      const pos = [], idx = []; for (const h of [0, 0.0019]) for (const [px, pz] of P) pos.push(px, h, pz); for (let k = 1; k < n - 1; k++) { idx.push(0, k + 1, k); idx.push(n, n + k, n + k + 1); } const top = kit.geometry(pos, null, null, idx); top.computeVertexNormals(); const e = []; const ei = []; for (let k = 0; k < n; k++) { const A = P[k], B = P[(k + 1) % n], q = e.length/3; e.push(A[0], 0, A[1], B[0], 0, B[1], B[0], 0.0019, B[1], A[0], 0.0019, A[1]); ei.push(q, q + 1, q + 2, q, q + 2, q + 3); } const edge = kit.geometry(e, null, null, ei); edge.computeVertexNormals();
      const pl = { at: [x, y, z], rot: [tilt*rnd.in(-1, 1), rnd()*6, tilt*rnd.in(-1, 1)] }; bb.add(top, 'shard', pl); bb.add(edge, 'edge', pl); };
    for (const [x, z, r] of [[-0.12, 0.19, 0.085], [-0.11, 0.08, 0.070], [-0.13, -0.04, 0.060], [-0.12, -0.17, 0.075], [0.10, -0.17, 0.095], [0.13, -0.08, 0.070], [0.02, -0.20, 0.050], [0.02, 0.17, 0.060], [-0.02, 0.06, 0.045], [0.05, 0.08, 0.050], [0.11, 0.18, 0.055], [-0.04, -0.08, 0.030]]) shard(o, x, 0.009 + rnd()*0.008, z, r, 0.09);
    for (const [x, z, r] of [[1.82, -11.86, 0.034], [1.84, -11.93, 0.045], [1.79, -11.99, 0.030], [1.86, -12.13, 0.042], [1.74, -12.05, 0.024], [1.67, -12.36, 0.022], [1.44, -12.37, 0.032], [1.24, -12.21, 0.014], [1.13, -12.24, 0.012], [1.92, -11.84, 0.020], [1.70, -11.94, 0.018], [1.80, -12.07, 0.020], [1.55, -12.32, 0.028], [1.36, -12.33, 0.016]]) shard(b, x, 0.004, z, r, 0.10);
    for (let k = 0; k < 30; k++) { const a = rnd()*6.283, d = rnd.in(0.30, 0.72); shard(b, cx + 0.10 + Math.cos(a)*d*0.9, 0.003, cz - 0.05 + Math.sin(a)*d, rnd.in(0.003, 0.010), 0.10); }
    const g = b.build({ name: 'broken_frame' }); g.traverse((m) => { if (/shard/.test(m.name)) { m.castShadow = false; m.renderOrder = 3; } }); group.add(g);
  }
  {
    const b = kit.batch(); for (const [x, z, r, k, f] of [[-0.80, -11.62, 0.9, 1, 0.03], [-0.92, -11.70, 0.3, 0, 0.02], [0.80, -12.89, 0.35, 1, 0.05], [0.70, -12.86, 0.1, 0, 0]]) b.add(kit.sheet(0.21, 0.29, { kind: k, curl: 0.02, fold: f }), 'page', { at: [x, 0.004, z], rot: [0, r, 0] });
    put(b, 'papers');
    // 감식 표지. 수사가 끝난 뒤로 여겨지는 3회차부터는 치워지고 자국만 남는다
    kit.ownMaterial('marker', { color: 0xffffff, roughness: 0.62, side: THREE.DoubleSide }, { stain: 0.22 });
    const m = kit.batch(); for (const [x, z, r, s] of [[-0.28, -11.51, 1.35, 1], [0.41, -11.48, 0.62, 1], [0.22, -12.49, 1.45, 1], [1.05, -13.12, 1.25, 1], [1.78, -12.22, 1.25, 1.05]]) { const o = m.inside({ at: [x, 0.002, z], rot: [0, r, 0] }), w = 0.082*s, h = 0.115*s; for (const q of [-1, 1]) o.add(rbox(w, h, 0.0022, 0.0008), 'marker', { at: [0, h*0.475, q*0.020*s], rot: [q*-0.36, 0, 0], color: 0xc4ae1c }); o.add(rbox(w, 0.004, 0.006, 0.001), 'marker', { at: [0, h*0.945, 0], color: 0xcdb824 }); }
    put(m, 'markers', [1, 2]);
  }

  /* ------------------------------------------------ 문을 막은 테이프. 1회차에는 들어갈 수 없다 */
  const tape = new THREE.Group(); tape.name = 'police_tape'; group.add(tape);
  {
    kit.ownMaterial('tapeY', { color: 0xffffff, roughness: 0.62, side: THREE.DoubleSide }, { stain: 0.20, scale: 1.4 });
    const X = 2.622, zA = -12.130, zB = -13.070, b = kit.batch(), YELLOW = 0x7d7403;
    const strip = (bb, y0, y1, x, w, sag, tw, a = zA, c = zB) => bb.add(kit.facing(kit.surface(detail ? 48 : 20, 4, (u, v) => { const t = u, q = (v - 0.5)*w, k = tw*Math.sin(t*3.0 + y0*5) + 0.05*noise3(t*7, y0*3, 2), wr = 0.0035*util.ridge3(t*9 + v*2.0, v*1.5, y0*7); return [x + Math.sin(k)*q + wr + 0.004*Math.sin(t*6.28 + y0), y0 + (y1 - y0)*t - sag*4*t*(1 - t) - Math.cos(k)*q, a + (c - a)*t]; }), 1, 0, 0), 'tapeY', { color: YELLOW });
    strip(b, 1.510, 1.575, X, 0.050, 0.010, 0.22); strip(b, 1.365, 1.175, X + 0.006, 0.048, 0.006, 0.30); strip(b, 0.950, 1.075, X + 0.002, 0.048, 0.008, 0.25);
    { const o = b.build({ name: 'tape' }); o.userData.spill = ['hall']; tape.add(o); } // 문 바깥쪽에 붙어 있어 복도에서도 보인다
    only.push([tape, [1]]);
    // 2회차부터: 뜯겨서 문틀에 매달린 조각
    const t2 = kit.batch(), hang = (z, y, l, s, sd) => t2.add(kit.facing(kit.surface(4, detail ? 26 : 12, (u, v) => { const q = (u - 0.5)*0.048, k = 0.9*noise3(v*2.4, sd, 1) + v*0.9*s; return [X + 0.004 + Math.sin(k)*q + 0.020*v*Math.sin(v*5 + sd), y - v*l + (u - 0.5)*0.03*v, z + s*0.045*(1 - v)**2 + Math.cos(k)*q + 0.02*noise3(v*3, sd, 5)]; }), 1, 0, 0), 'tapeY', { color: YELLOW });
    hang(zA, 1.535, 0.62, -1, 2); hang(zB, 1.60, 0.40, 1, 6); hang(zB, 1.10, 0.52, 1, 11); t2.add(kit.heap({ w: 0.05, h: 0.85, at: [2.86, 0.012, -13.02], yaw: 0.9, squeeze: 0.7, mound: 0.02, n: 10, seedNo: 8 }), 'tapeY', { color: YELLOW });
    put(t2, 'tape_torn', [2, 3, 4, 5]).userData.spill = ['hall'];
  }
  const block = box([2.50, 0, -13.05], [2.66, 0.45, -12.15]); // 무릎 높이까지만: 더 높으면 엔진이 눈앞의 벽으로 보고 손전등을 줄인다

  /* ------------------------------------------------ 단서 (2회차) */
  {
    const a = zone([WALL, SH.y - 0.02, EMPTY - 0.13], [WALL + 0.20, SH.y + 0.34, EMPTY + 0.13]), f = zone([1.16, 0, -12.30], [1.76, 0.06, -11.68]); group.add(a, f);
    interactables.push({ id: 'empty_trophy_spot', label: '비어 있는 자리', type: 'clue', radius: 2.0, loops: [2], object: a }, { id: 'broken_frame', label: '깨진 액자', type: 'clue', radius: 1.9, loops: [2], object: f });
  }

  /* ------------------------------------------------ 낡은 자국 */
  const wear = kit.wallWear({ level: 0.7, streak: 1.1, film: 0.80, filmTint: [0.38, 0.335, 0.25], walls: [['z', -9.8, -1, WALL, 2.5], ['z', -13.7, 1, WALL, 2.5, [[-0.56, 0.60, 0.99, 1.67]]], ['x', 2.5, -1, -13.7, -9.8, [[-13.14, -12.06, 0, 2.14]]]] });
  const west = kit.wallWear({ level: 0.5, streak: 1.0, film: 0.0, walls: [['x', WALL + 0.0035, 1, -13.7, -9.8]] });
  const top = kit.wallWear({ ceiling: [-1.3, 2.5, -13.7, -9.8], level: 0.8, streak: 0.15, film: 0.45, filmTint: [0.31, 0.27, 0.20], tint: [0.34, 0.30, 0.23] });
  const floor = kit.floorWear({ x: [WALL, 2.5], z: [-13.7, -9.8], dust: 0.10, scuff: 0.55 });
  group.add(kit.floorBoards({ x: [WALL, 2.5], z: [-13.7, -9.8], along: 'z', hex: 0x835230, rough: 0.50, width: 0.095, vary: 0.24 }), kit.wornWood({ x: [WALL, 2.5], z: [-13.7, -9.8], along: 'z', width: 0.095, scratches: 90, patches: [[1.84, -12.72, 0.40, 0.13, 1.6], [0.86, -12.22, 0.30, 0.09, 0.9], [-0.05, -12.86, 0.16, 0.10, 0.5], [1.45, -12.66, 0.14, 0.07, 0.35], [0.55, -11.70, 0.22, 0.08, 0.4], [2.15, -12.20, 0.35, 0.14, 0.8], [1.50, -10.60, 0.30, 0.10, 0.5]] }), wear.mesh, west.mesh, top.mesh, floor.mesh);

  /* ------------------------------------------------ 빛. 켜진 불은 없다. 문틈으로 번진 아주 약한 잿빛뿐이라 손전등이 필요하다 */
  const dim = new THREE.PointLight(0x9aa39c, 0.10, 5, 1.0); dim.position.set(1.3, 1.9, -12.2); dim.name = 'dohyun_dim'; lights.push(dim); group.add(dim);

  /* ------------------------------------------------ 회차 */
  const MOLD = { 1: 0, 2: 0.05, 3: 0.25, 4: 0.5, 5: 0.85 };
  function setLoop(n) {
    const l = Math.min(5, Math.max(1, n));
    for (const [o, loops] of only) o.visible = loops.includes(l);
    const at = colliders.indexOf(block); if (l === 1 && at < 0) colliders.push(block); else if (l !== 1 && at >= 0) colliders.splice(at, 1);
    for (const w of [wear, west]) w.uniforms.uMold.value = MOLD[l]; wear.uniforms.uLevel.value = 0.7 + 0.16*(l - 1); west.uniforms.uLevel.value = 0.5 + 0.18*(l - 1); floor.uniforms.uDustF.value = 0.10 + 0.20*(l - 1);
    dim.intensity = l === 5 ? 0.05 : 0.10;
  }
  kit.ambient(group, 0.28); // 손전등이 닿지 않는 곳은 어둡게
  return { id: 'dohyun', title: TITLE, group, colliders, interactables, lights, hideSpots, setLoop, update() {}, dispose() { kit.dispose(group); } };
}
const { lerp } = util;
