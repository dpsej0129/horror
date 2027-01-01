// 서연의 방 (목표 이미지 07). 오래 비어 있던 방. 창으로 들어오는 푸른 달빛만으로 본다.
// 북쪽 벽에 침대, 동쪽 창 아래 책상, 남쪽 벽에 옷장. 벽에는 떼지 않은 빈 종이들.
import { createKit, Cloth, SOLID, noise3, util } from './bedkit.js';

export const TITLE = '서연의 방';

export function createRoom(ctx) {
  const { THREE, events } = ctx;
  const kit = createKit(ctx, 7), { rnd, detail, rbox, box, owned, zone } = kit;
  const group = new THREE.Group(); group.name = 'room_seoyeon';
  const colliders = [], interactables = [], lights = [], hideSpots = [], only = [];
  const put = (b, name, loops) => { const o = b.build({ name }); group.add(o); if (loops) only.push([o, loops]); return o; };

  const DUST = 0.42;
  kit.material('wood', 'woodDark', { ...kit.timber(0x5e5138), roughness: 0.85, grime: { stain: 0.45, dust: DUST, wear: 0.06 } });
  kit.material('deskTop', 'woodDark', { ...kit.timber(0x7a6853), roughness: 0.80, grime: { stain: 0.40, dust: 0.45, wear: 0.05 } });
  kit.material('woodRed', 'woodDark', { ...kit.timber(0x553d28), roughness: 0.55, grime: { stain: 0.45, dust: 0.3, wear: 0.05 } });
  kit.material('white', 'fabric', { map: null, normalMap: null, roughnessMap: null, color: kit.rgb(1, 1, 1), roughness: 0.6, grime: { stain: 0.45, dust: 0.2 } });
  kit.material('quilt', 'fabric', { ...kit.linen, side: THREE.DoubleSide, grime: { stain: 0.62, dust: 0.22, scale: 1.4 } });
  kit.material('sheer', 'fabric', { ...kit.linen, side: THREE.DoubleSide, grime: { stain: 0.9, scale: 2.6 }, emissive: 0x9fb6cc, emissiveIntensity: 0.035 });
  kit.material('paper', 'paper', { color: kit.dye('paper', 0xffffff), side: THREE.DoubleSide, grime: { stain: 0.35, dust: 0.25 } });

  /* ------------------------------------------------ 침대. 머리맡이 동쪽 창 옆. 안쪽 좌표는 머리맡 가운데가 원점, 발치가 -x */
  const BED = { x1: 7.86, x0: 5.80, z0: -13.93, z1: -12.95, rail: 0.36, top: 0.53 };
  {
    const b = kit.batch(), { x0, x1, z0, z1 } = BED, P = 0.06, L = x1 - x0, W = z1 - z0, cx = (x0 + x1)/2, cz = (z0 + z1)/2;
    for (const z of [z0 + P/2, z1 - P/2]) {
      b.add(rbox(P, 0.40, P, 0.005), 'wood', { at: [x0 + P/2, 0.20, z] }); b.add(rbox(P, 0.90, P, 0.005), 'wood', { at: [x1 - P/2, 0.45, z] });
      b.add(rbox(L - P*2 + 0.01, 0.13, 0.028, 0.004), 'wood', { at: [cx, BED.rail - 0.075, z] });
    }
    b.add(rbox(0.028, 0.13, W - P*2 + 0.01, 0.004), 'wood', { at: [x0 + P/2, BED.rail - 0.075, cz] });
    b.add(rbox(0.022, 0.42, W - P*2 + 0.01, 0.003), 'wood', { at: [x1 - 0.032, 0.63, cz] }); b.add(rbox(0.036, 0.060, W - P*2 + 0.01, 0.005), 'wood', { at: [x1 - 0.032, 0.86, cz] }); b.add(rbox(0.030, 0.045, W - P*2 + 0.01, 0.004), 'wood', { at: [x1 - 0.034, 0.45, cz] });
    for (let k = 0; k < 8; k++) b.add(rbox(0.07, 0.016, W - 0.08, 0.002), 'woodDeep', { at: [x0 + 0.16 + k*(L - 0.32)/7, 0.27, cz] });
    const wr = (p, o) => 0.006*noise3(p[0]*2.4, p[2]*2.7, 3) + (o[1] > 0.5 ? 0.010*util.ridge3(p[0]*3 + p[2]*4, p[2]*2.2 - p[0], 8) : 0.012*(util.ridge3((p[0] + p[2])*9, p[1]*2.2, 5) - 0.5));
    b.add(kit.softBox(L - 0.10, 0.21, W - 0.06, 0.05, detail ? 0.034 : 0.07, wr), 'sheet', { at: [cx - 0.01, BED.top - 0.105, cz], color: 0x8f8c84 });
    b.add(kit.pillow(0.66, 0.44, 0.17, 21), 'sheet', { at: [x1 - 0.32, BED.top + 0.002, cz - 0.04], rot: [0, -0.10, 0.14], color: 0x9d9a90 });
    put(b, 'bed'); colliders.push(box([x0, 0, z0], [x1, 0.72, z1]));
  }
  { // 누빈 이불: 칸마다 도톰하고 바느질 선은 들어간다
    const { x0, x1, z0, z1, top } = BED, W = 1.26, L = 1.70, nu = kit.cells(46), nv = kit.cells(42), folds = kit.folds({ at: [6.6, top + 0.004, -13.42], rx: 1.0, rz: 0.62, h: 0.030, yaw: 0.4, seedNo: 3, f: 1.4 });
    const solids = [SOLID.box([x0 + 0.02, top - 0.21, z0 + 0.03], [x1, top + 0.012, z1 - 0.03], 0.06), SOLID.box([x0, 0.20, z0], [x1, BED.rail, z1 + 0.004], 0.01), SOLID.floor(0.03), SOLID.wall('z', -13.985, 1), SOLID.terrain((x, z) => (z > z0 + 0.06 && z < z1 - 0.09 && x > x0 + 0.08 ? folds(x, z) : -1))];
    const cloth = new Cloth({ nu, nv, w: L, h: W, solids, friction: 0.7, bend: 0.45, gap: 0.016, place: (u, v) => { // u: 발치 -> 머리맡, v: 벽 -> 방 안쪽
      const x = 5.65 + u*L*0.985, z = z0 + 0.02 + v*W*0.985; return [x + 0.02*noise3(v*4, u*3, 2), top + 0.10 + 0.035*noise3(u*5, v*4, 6), z];
    } });
    cloth.run(detail ? 90 : 56, 6);
    // 칸은 평평하게 부풀고, 바느질 선 둘레에는 당겨진 잔주름이 잡힌다
    const CU = 8, CV = 4.2, cell = (t, n) => Math.abs((((t*n) % 1) + 1) % 1 - 0.5)*2, puff = (u, v) => {
      const a = 1 - cell(u, CU), c = 1 - cell(v, CV), e = Math.min(1, 40*Math.min(u, 1 - u, v, 1 - v)), f = (t) => (1 - (1 - Math.min(1, t))**(detail ? 4 : 2.2)), h = Math.min(f(a*1.15), f(c*1.15)), near = Math.exp(-Math.min(a, c)/0.32)*util.smooth(0, 0.10, Math.min(a, c));
      const t = a < c ? v*CV : u*CU, w = util.ridge3(t*5.5, Math.floor(u*CU)*3.1 + Math.floor(v*CV)*7.7, Math.min(a, c)*1.4) - 0.5;
      return e*(0.0125*h**0.6 + 0.0105*near*w + 0.006*noise3(u*19, v*17, 5)*h + 0.010*(util.ridge3(u*9 + v*5, v*8 - u*4, 12) - 0.5)*h); };
    const seam = (u, v) => { const a = 1 - cell(u, CU), c = 1 - cell(v, CV); return detail ? 0.50 + 0.50*util.smooth(0.01, 0.05, Math.min(a, c)) : 0.40 + 0.60*util.smooth(0.04, 0.26, Math.min(a, c)); }; // 낮은 품질은 꼭짓점이 성겨서 선을 넓게 잡는다
    const b = kit.batch(); b.add(kit.clothGeometry(cloth, { k: detail > 1 ? 5 : 4, puff, color: seam }), 'quilt', { color: 0x8e8f8c });
    // 머리맡에서 접어 젖힌 자락
    const fold = new Cloth({ nu: kit.cells(16), nv, w: 0.42, h: W*0.93, solids: [...solids.slice(0, 4), SOLID.terrain((x, z) => (z > z0 + 0.05 && z < z1 - 0.07 && x > x0 ? top + 0.052 : -1))], friction: 0.8, bend: 0.30, gap: 0.016, place: (u, v) => [6.94 + u*0.40 + 0.05*v, top + 0.13 + 0.03*noise3(u*3, v*5, 4), z0 + 0.04 + v*W*0.91] });
    fold.run(detail ? 70 : 44, 6); b.add(kit.clothGeometry(fold, { k: 3, puff: (u, v) => 0.018*Math.min(1, 12*Math.min(u, 1 - u))**0.5 + 0.010*(util.ridge3(v*13, u*3, 6) - 0.5) }), 'quilt', { color: 0x8d8e8c });
    put(b, 'quilt');
  }

  /* ------------------------------------------------ 창가: 비치는 커튼 */
  {
    const b = kit.batch(), X = 7.80;
    b.add(kit.cyl(0.013, 0.013, 1.76, 12), 'woodDeep', { at: [X, 2.18, -12.25], rot: [Math.PI/2, 0, 0], color: 0x8a7866 });
    for (const s of [-1, 1]) { b.add(kit.lathe([[0, -0.03], [0.015, -0.026], [0.020, -0.014], [0.016, 0], [0.012, 0.012]], 14), 'woodDeep', { at: [X, 2.18, -12.25 + s*0.89], rot: [s*-Math.PI/2, 0, 0], color: 0x8a7866 }); b.add(rbox(0.09, 0.016, 0.014, 0.003), 'woodDeep', { at: [X + 0.045, 2.17, -12.25 + s*0.84] }); }
    for (const [z, w, f, sd] of [[-12.86, 0.50, 8, 3], [-11.65, 0.50, 8, 14]]) b.add(kit.curtain({ w, h: 1.36, folds: f, depth: 0.026, seedNo: sd, spread: 1.03, deep: 0.55 }), 'sheer', { at: [X, 2.186, z], rot: [0, Math.PI, 0], color: 0xb3a68f });
    // 창틀 위아래에 덧댄 널과 창턱
    b.add(rbox(0.030, 0.105, 1.66, 0.004), 'wood', { at: [7.878, 2.050, -12.25] }); b.add(rbox(0.085, 0.030, 1.62, 0.005), 'white', { at: [7.856, 0.838, -12.25], color: 0x9b9c98 }); b.add(rbox(0.022, 0.060, 1.58, 0.004), 'white', { at: [7.884, 0.795, -12.25], color: 0x8a8b86 });
    put(b, 'curtain');
  }

  { // 안쪽에 덧댄 알루미늄 미닫이창과 밤하늘이 비치는 유리
    const b = kit.batch(), X = 7.893, [y0, y1] = [0.855, 1.995], [z0, z1] = [-12.995, -11.505], F = 0.036, m = (z0 + z1)/2;
    kit.ownMaterial('alu', { color: 0x9aa6ae, roughness: 0.55 }, { stain: 0.45 });
    for (const y of [y0 + F/2, y1 - F/2]) b.add(rbox(0.030, F, z1 - z0, 0.003), 'alu', { at: [X, y, (z0 + z1)/2] }); for (const z of [z0 + F/2, z1 - F/2]) b.add(rbox(0.030, y1 - y0, F, 0.003), 'alu', { at: [X, (y0 + y1)/2, z] });
    for (const [a, c, dx] of [[z0 + F - 0.012, m + 0.022, 0.006], [m - 0.022, z1 - F + 0.012, -0.012]]) { const q = 0.042; for (const z of [a + q/2, c - q/2]) b.add(rbox(0.018, y1 - y0 - F*2 + 0.024, q, 0.003), 'alu', { at: [X + dx, (y0 + y1)/2, z] }); for (const y of [y0 + F - 0.012 + q/2, y1 - F + 0.012 - q/2]) b.add(rbox(0.0172, q, c - a - 0.004, 0.003), 'alu', { at: [X + dx, y, (a + c)/2] }); }
    b.add(rbox(0.012, 0.05, 0.016, 0.003), 'metal', { at: [X - 0.022, 1.36, m] });
    put(b, 'sash');
    const night = kit.canvasTexture(256, 256, (g, W) => {
      const r = g.createLinearGradient(0, 0, 0, W); r.addColorStop(0, '#5f7890'); r.addColorStop(0.35, '#33485b'); r.addColorStop(0.75, '#18242f'); r.addColorStop(1, '#0d141b'); g.fillStyle = r; g.fillRect(0, 0, W, W);
      const e = g.createRadialGradient(W*0.86, W*0.04, 0, W*0.86, W*0.04, W*0.75); e.addColorStop(0, 'rgba(196,222,244,.85)'); e.addColorStop(0.3, 'rgba(130,165,196,.35)'); e.addColorStop(1, 'rgba(90,120,150,0)'); g.fillStyle = e; g.fillRect(0, 0, W, W);
      for (let k = 0; k < 700; k++) { g.fillStyle = `rgba(${k % 3 ? '170,190,205' : '8,12,16'},${rnd.in(0.02, 0.13)})`; const x = rnd()*W, y = W*(1 - rnd()**1.7), s = rnd.in(0.4, 2.2); g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
      for (let k = 0; k < 40; k++) { const x = rnd()*W, y = rnd()*W*0.7, l = rnd.in(10, 70); g.strokeStyle = `rgba(165,190,210,${rnd.in(0.03, 0.09)})`; g.lineWidth = rnd.in(0.6, 1.8); g.beginPath(); g.moveTo(x, y); g.lineTo(x + rnd.in(-1, 1), y + l); g.stroke(); }
    });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(z1 - z0, y1 - y0), kit.keep(new THREE.MeshBasicMaterial({ map: night, color: 0xcfcfcf, fog: false }))); pane.position.set(X + 0.013, (y0 + y1)/2, (z0 + z1)/2); pane.rotation.y = -Math.PI/2; pane.name = 'night'; group.add(pane);
  }

  /* ------------------------------------------------ 책상과 의자 */
  const DK = { x: 7.565, z: -12.11, w: 1.32, d: 0.60, h: 0.74 }; // 앞은 -x. 폭은 z 방향
  const onDesk = (x, z, y = 0) => [x, DK.h + y, z];
  {
    const b = kit.batch(), o = b.inside({ at: [DK.x, 0, DK.z], rot: [0, -Math.PI/2, 0] }), Y = DK.h; // 안쪽 좌표: +x 는 남쪽(+z), 앞(+z)은 서쪽(-x)
    kit.desk(o, { w: DK.w, d: DK.d, h: DK.h, drawer: 1, drawers: 2, unit: 0.42, top: 'deskTop', body: 'wood', handle: 'wood', backH: 0.66 });
    // 유리병에 꽂힌 마른 꽃
    const v = b.inside({ at: onDesk(7.70, -12.49), scale: 1.32 });
    kit.ownMaterial('jar', { color: 0x9fb0b4, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
    v.add(kit.lathe([[0, 0], [0.034, 0], [0.040, 0.006], [0.041, 0.085], [0.034, 0.104], [0.031, 0.112], [0.034, 0.118], [0.032, 0.120], [0.029, 0.112], [0.032, 0.102], [0.038, 0.084], [0.037, 0.010], [0, 0.007]], 26), 'jar');
    for (let k = 0; k < (detail ? 15 : 9); k++) {
      const a = rnd()*6.283, l = rnd.in(0.19, 0.30), sp = rnd.in(0.03, 0.115), top = [Math.cos(a)*sp, l, Math.sin(a)*sp], mid = [Math.cos(a)*sp*0.30, l*0.58, Math.sin(a)*sp*0.30];
      v.add(kit.tube([[Math.cos(a + 2)*0.018, 0.012, Math.sin(a + 2)*0.018], [Math.cos(a)*0.006, 0.115, Math.sin(a)*0.006], mid, top], 0.0013, { seg: 12, sides: 5 }), 'matte', { color: 0x6d6350 });
      const g = new THREE.IcosahedronGeometry(1, detail ? 2 : 1), p = g.attributes.position, s = rnd()*50; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = 0.0155*(0.72 + 0.62*util.ridge3(x*2.2 + s, y*2.2, z*2.2)); p.setXYZ(i, x*r, y*r*0.85, z*r); }
      v.add(kit.weld(g), 'matte', { at: top, color: rnd.pick([0xa79a83, 0xb6aa92, 0x8f8169, 0xc0b59e]) });
      if (k % 3 === 0) v.add(kit.strap([mid, [mid[0]*1.6 + 0.012, mid[1] + 0.012, mid[2]*1.6], [mid[0]*2.2 + 0.02, mid[1] + 0.004, mid[2]*2.2]], 0.012, [0, 1, 0]), 'matte', { color: 0x5b5341 });
    }
    // 종이와 묶어 둔 봉투
    const stack = (x, z, n, w, d, r) => { let y = Y; for (let k = 0; k < n; k++) { const h = rnd.in(0.0025, 0.006); b.add(rbox(w, h, d, 0.0008), 'paper', { at: [x + rnd.in(-0.006, 0.006), y + h/2, z + rnd.in(-0.006, 0.006)], rot: [0, r + rnd.in(-0.12, 0.12), 0], color: rnd.pick([0xb8b19f, 0xa9a290, 0xc2bba9]) }); y += h + 0.0004; } return y; };
    stack(7.72, -12.27, 5, 0.115, 0.17, 0.1); stack(7.70, -11.93, 9, 0.135, 0.20, -0.08);
    for (const [x, z, r, k] of [[7.42, -12.36, 0.3, 0], [7.50, -12.18, -0.4, 1], [7.58, -12.05, 0.8, 0], [7.47, -11.88, 0.2, 1], [7.60, -11.80, -0.7, 0], [7.36, -12.52, 1.3, 0]]) b.add(kit.sheet(0.15, 0.21, { kind: k, curl: 0.008 }), 'page', { at: onDesk(x, z, 0.001), rot: [0, r, 0] });
    kit.deskLamp(b, { foot: onDesk(7.74, -11.60), elbow: [7.79, Y + 0.31, -11.60], head: [7.63, Y + 0.315, -11.72], aim: [-0.62, -0.72, -0.28], color: 0x9a968a, inner: 0xb0ada2, r: 0.090, neck: true });
    b.add(kit.tube([onDesk(7.80, -11.58, 0.01), [7.875, Y - 0.02, -11.44], [7.87, 0.45, -11.38], [7.875, 0.32, -11.36]], 0.0028, { seg: 40 }), 'rubber', { color: 0xffffff });
    put(b, 'desk'); colliders.push(box([DK.x - DK.d/2, 0, DK.z - DK.w/2], [7.9, DK.h, DK.z + DK.w/2]));
  }
  { // 의자와 등받이에 걸린 야구 점퍼 (4회차부터 점퍼가 없다). 안쪽 좌표: 앉는 쪽이 +x
    const b = kit.batch(), place = { at: [7.02, 0, -12.26], rot: [0, -0.49, 0] }, c = b.inside(place), W = 0.36, D = 0.42, S = 0.445;
    for (const s of [-1, 1]) { c.add(rbox(0.032, S, 0.032, 0.004), 'wood', { at: [D/2 - 0.02, S/2, s*(W/2 - 0.02)] }); c.add(rbox(0.030, 0.84, 0.034, 0.005), 'wood', { at: [-D/2 - 0.004, 0.42, s*(W/2 - 0.02)], rot: [0, 0, 0.045] }); c.add(rbox(D - 0.05, 0.022, 0.016, 0.003), 'wood', { at: [0, 0.19, s*(W/2 - 0.02)] }); c.add(rbox(D - 0.05, 0.045, 0.018, 0.003), 'wood', { at: [0, S - 0.035, s*(W/2 - 0.02)] }); }
    c.add(rbox(0.018, 0.045, W - 0.05, 0.003), 'wood', { at: [D/2 - 0.02, S - 0.035, 0] }); c.add(rbox(D + 0.02, 0.022, W + 0.03, 0.006), 'deskTop', { at: [0.005, S + 0.006, 0] });
    for (const y of [0.56, 0.68, 0.80]) c.add(rbox(0.016, y > 0.78 ? 0.07 : 0.045, W - 0.05, 0.004), 'wood', { at: [-D/2 - (y - 0.42)*0.045 - 0.004, y, 0], rot: [0, 0, 0.045] });
    put(b, 'chair');
    const j = kit.batch(), o = j.inside(place); jacket(o); put(j, 'jacket', [1, 2, 3]);
    colliders.push(box([6.76, 0, -12.52], [7.28, 0.88, -12.00]));
  }
  function jacket(o) {
    const BODY = kit.tone(0x62656c), SLV = kit.tone(0x9a978f), RIB = kit.tone(0x565a60), seg = detail ? 44 : 20, X = -0.232, ring = (y, dx, rx, rz, n = 1.35, dz = 0) => ({ c: [X + dx, y, dz], a: [rx, 0, 0], b: [0, 0, rz], n });
    const crease = (s, k = 1) => (u, v, a) => k*(0.30*(util.ridge3(Math.cos(a)*1.6 + s, v*3.4, Math.sin(a)*2.0) - 0.55) + 0.16*(util.ridge3(Math.cos(a)*3.1 + s, v*8.0, Math.sin(a)*3.4) - 0.5) + 0.06*noise3(Math.cos(a)*2.5, v*3, s));
    o.add(kit.loft([ring(0.895, 0.004, 0.030, 0.110, 1.1), ring(0.878, 0.002, 0.046, 0.158, 1.2), ring(0.835, 0, 0.056, 0.188), ring(0.74, -0.004, 0.060, 0.186, 1.35, 0.004), ring(0.60, 0.000, 0.066, 0.182, 1.35, 0.008), ring(0.46, 0.004, 0.070, 0.186, 1.35, 0.004), ring(0.365, 0.006, 0.066, 0.184), ring(0.335, 0.006, 0.055, 0.172)], seg, { sub: 7, bump: crease(3) }), 'cloth', { color: BODY });
    o.add(kit.loft([ring(0.342, 0.006, 0.056, 0.172), ring(0.312, 0.006, 0.060, 0.176), ring(0.282, 0.006, 0.053, 0.168)], detail ? 110 : 26, { sub: 2, bump: (u, v, a) => 0.045*Math.sin(u*6.283*34) + 0.05*Math.sin(a*3) }), 'cloth', { color: RIB });
    for (const y of [0.297, 0.326]) o.add(kit.loft([ring(y - 0.004, 0.006, 0.0615, 0.1775), ring(y + 0.004, 0.006, 0.0615, 0.1775)], seg, { sub: 1, bump: (u, v, a) => 0.05*Math.sin(a*3) }), 'cloth', { color: 0xb4b0a4 });
    // 깃은 등받이 위로 접혀 넘어간다
    o.add(kit.loft([ring(0.872, 0.012, 0.050, 0.092, 1.2), ring(0.900, 0.014, 0.046, 0.086, 1.2), ring(0.922, 0.024, 0.034, 0.074, 1.2)], detail ? 80 : 20, { sub: 2, bump: (u) => 0.05*Math.sin(u*6.283*24) }), 'cloth', { color: RIB });
    for (const s of [-1, 1]) {
      const R = (y, dx, z, r, k = 1) => ({ c: [X + dx, y, s*z], a: [r, 0, 0], b: [0, 0, r*0.88*k] }), lean = s > 0 ? 0.016 : -0.010;
      o.add(kit.loft([R(0.858, -0.004, 0.140, 0.040), R(0.820, -0.008, 0.180, 0.054), R(0.72, -0.012 - lean, 0.202, 0.055), R(0.60, -0.016 - lean*2, 0.206, 0.052), R(0.48, -0.014 - lean, 0.200, 0.050), R(0.365, -0.006, 0.196, 0.044), R(0.300, -0.002, 0.196, 0.041)], seg - 14, { sub: 7, bump: (u, v, a) => 0.30*(util.ridge3(Math.cos(a)*1.2, v*5.2, s*3 + 5) - 0.5) + 0.10*(util.ridge3(Math.cos(a)*2.6, v*12, s*3 + 9) - 0.5) }), 'cloth', { color: SLV });
      o.add(kit.loft([R(0.304, -0.002, 0.196, 0.037), R(0.270, -0.002, 0.196, 0.038), R(0.240, -0.001, 0.196, 0.034)], detail ? 60 : 16, { sub: 2, bump: (u) => 0.06*Math.sin(u*6.283*18) }), 'cloth', { color: RIB });
      for (const y of [0.258, 0.284]) o.add(kit.loft([R(y - 0.003, -0.002, 0.196, 0.0392), R(y + 0.003, -0.002, 0.196, 0.0392)], 18, { sub: 1 }), 'cloth', { color: 0xb4b0a4 });
    }
  }

  /* ------------------------------------------------ 옷장 */
  const WR = { x: 7.05, z: -10.51, w: 1.20, d: 0.555, h: 1.92 };
  const b0 = kit.batch(), wp = { at: [WR.x, 0, WR.z], rot: [0, Math.PI, 0] }, wo = b0.inside(wp), wd = kit.wardrobe(wo, { w: WR.w, h: WR.h, d: WR.d, wood: 'woodRed', color: new THREE.Color().setRGB(1.45, 1.06, 0.90), side: 3.4, brass: false, visible: [1] });
  {
    const y = wd.inside.rod - 0.013, z = wd.inside.z;
    [[-0.505, 0x55555a, 'coat', 0.95], [-0.438, 0x3a3e46, 'puffer', 0.80], [-0.372, 0x66625b, 'coat', 0.86], [0.372, 0x424a4e, 'coat', 0.92], [0.438, 0x4c4a56, 'coat', 0.78], [0.505, 0x6a6556, 'coat', 0.90]].forEach(([x, color, kind, l], k) => kit.hanging(wo, { at: [x, y, z], color, kind, l, w: 0.40, t: kind === 'puffer' ? 0.095 : 0.072, seedNo: k*5 + 40, yaw: rnd.in(-0.05, 0.05) }));
    put(b0, 'wardrobe');
    const holder = new THREE.Group(); holder.position.set(...wp.at); holder.rotation.y = Math.PI; wd.doors.forEach((d) => holder.add(d.pivot)); group.add(holder);
    colliders.push(owned('hide_seoyeon_wardrobe', [WR.x - WR.w/2, 0, WR.z - WR.d], [WR.x + WR.w/2, WR.h, WR.z]));
  }
  const motion = kit.doorMotion(wd.doors, [0.015, 0.03]), front = WR.z - WR.d;

  /* ------------------------------------------------ 벽의 빈 종이와 테이프 */
  {
    const b = kit.batch(), N = -13.994;
    kit.ownMaterial('blank', { roughness: 0.94, side: THREE.DoubleSide }, { stain: 0.55, scale: 2.2 });
    kit.ownMaterial('tape', { color: 0xffffff, transparent: true, opacity: 0.86, roughness: 0.55, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false });
    const sheet = (o, w, h, bend = 0.012, stainK = 0) => {
      o.add(kit.facing(kit.surface(6, 6, (u, v) => [(u - 0.5)*w, (0.5 - v)*h, 0.004 + bend*(v*v*0.8 + 0.4*Math.abs(u - 0.5)*v) + 0.002*noise3(u*3, v*3, w*50)], { color: (u, v) => 1 - stainK*util.smooth(0.55, 0.1, Math.hypot(u - 0.68, v - 0.42)) - 0.08*v }), 0, 0, 1), 'blank', { color: 0xe2e0d6 });
      for (const [x, y] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) if (rnd() < (y > 0 ? 1 : 0.7)) o.add(kit.facing(kit.surface(2, 2, (u, v) => [(u - 0.5)*0.072, (v - 0.5)*0.023, 0.0125 + (y < 0 ? bend*1.05 : 0)]), 0, 0, 1), 'tape', { at: [x*(w/2 - 0.004), y*(h/2 - 0.004), 0], rot: [0, 0, -x*y*0.75 + rnd.in(-0.2, 0.2)], color: 0xc4b27c });
    };
    for (const [x, y, w, h, st] of [[6.20, 1.58, 0.30, 0.39, 0], [6.56, 1.81, 0.19, 0.25, 0], [6.87, 1.77, 0.17, 0.15, 0.1], [6.69, 1.41, 0.42, 0.32, 0.35], [7.18, 1.55, 0.25, 0.20, 0], [7.17, 1.17, 0.24, 0.28, 0.15], [6.88, 1.06, 0.13, 0.20, 0.2], [6.29, 1.15, 0.17, 0.25, 0], [6.03, 1.20, 0.18, 0.22, 0.12], [5.88, 1.50, 0.16, 0.22, 0.1]]) sheet(b.inside({ at: [x, y, N + 0.004], rot: [0, 0, rnd.in(-0.035, 0.035)] }), w, h, rnd.in(0.004, 0.022), st);
    sheet(b.inside({ at: [7.894, 1.49, -13.46], rot: [0, -Math.PI/2, 0.02] }), 0.31, 0.32, 0.008, 0.1);
    put(b, 'papers', [1, 2, 3]);
    // 4회차부터: 종이는 거의 떨어지고 테이프만 남는다
    const b4 = kit.batch(); sheet(b4.inside({ at: [6.69, 1.41, N], rot: [0, 0, 0.16] }), 0.42, 0.32, 0.05, 0.35); sheet(b4.inside({ at: [7.17, 1.12, N], rot: [0, 0, -0.35] }), 0.24, 0.28, 0.07, 0.15); sheet(b4.inside({ at: [6.03, 1.20, N], rot: [0, 0, 0.05] }), 0.18, 0.22, 0.02, 0.12);
    for (const [x, y] of [[6.05, 1.77], [6.35, 1.77], [6.47, 1.93], [6.65, 1.93], [6.79, 1.84], [6.95, 1.84], [7.06, 1.65], [7.30, 1.65], [6.21, 1.27], [6.37, 1.27], [5.80, 1.61], [5.96, 1.61]]) b4.add(kit.facing(kit.surface(1, 1, (u, v) => [(u - 0.5)*0.056, (v - 0.5)*0.020, 0.004]), 0, 0, 1), 'tape', { at: [x, y, N], rot: [0, 0, rnd.in(-0.9, 0.9)], color: 0xb9a873 });
    for (const [x, z, r, w, h] of [[6.35, -12.72, 0.4, 0.30, 0.39], [6.02, -12.60, -0.9, 0.19, 0.25], [6.62, -12.48, 1.4, 0.25, 0.20], [5.62, -12.75, 0.2, 0.17, 0.25], [6.12, -12.12, 2.1, 0.17, 0.15], [5.50, -12.30, 0.9, 0.31, 0.32]]) b4.add(kit.sheet(w, h, { kind: 0, curl: 0.03 }), 'page', { at: [x, 0.004, z], rot: [0, r, 0] });
    put(b4, 'papers4', [4, 5]);
  }

  /* ------------------------------------------------ 바닥: 배낭, 흩어진 종이 */
  {
    const b = kit.batch();
    kit.backpack(b, { color: 0x7f7c74, h: 0.44, w: 0.31, d: 0.18, slump: 0.18 }, { at: [6.93, 0, -11.52], rot: [0, -1.75, 0] });
for (const [x, z, r, k, w, h, c] of [[5.70, -13.72, 0.5, 4, 0.21, 0.29, 0.02], [6.76, -11.33, -0.55, 4, 0.21, 0.29, 0.02], [6.71, -11.26, 0.2, 0, 0.20, 0.27, 0.01], [6.66, -12.58, 0.9, 0, 0.11, 0.08, 0.02], [6.74, -11.90, 0.3, 0, 0.10, 0.07, 0.03], [7.40, -11.36, 0.8, 1, 0.21, 0.29, 0.01], [7.42, -12.84, 0.7, 0, 0.12, 0.10, 0.01]]) b.add(kit.sheet(w, h, { kind: k, curl: c }), 'page', { at: [x, 0.004, z], rot: [0, r, 0], color: 0xc9c6bc });
    kit.outlet(b, { at: [7.899, 0.30, -11.36], rot: [0, -Math.PI/2, 0] });
    put(b, 'floor');
    colliders.push(box([6.80, 0, -11.68], [7.08, 0.42, -11.36]));
  }

  /* ------------------------------------------------ 단서 (3회차) */
  {
    const b = kit.batch(), A = onDesk(7.44, -11.96), B = onDesk(7.44, -12.40);
    // 근무 기록표: 펼쳐진 서류철
    const f = b.inside({ at: A, rot: [0, -Math.PI/2 + 0.16, 0] }); f.add(rbox(0.235, 0.004, 0.32, 0.001), 'paper', { at: [0, 0.004, 0], color: 0x5c6a6c }); f.add(kit.sheet(0.21, 0.297, { kind: 3, curl: 0.003 }), 'page', { at: [0, 0.007, 0.004] }); f.add(rbox(0.060, 0.007, 0.012, 0.002), 'metal', { at: [0, 0.012, -0.140] });
    // 부치지 못한 편지: 봉투 위에 펼친 편지지
    const e = b.inside({ at: B, rot: [0, -Math.PI/2 - 0.22, 0] }); e.add(rbox(0.21, 0.003, 0.115, 0.0008), 'paper', { at: [0.07, 0.003, 0.085], rot: [0, 0.3, 0], color: 0xb4a98c }); e.add(kit.sheet(0.165, 0.225, { kind: 4, curl: 0.006, fold: 0.10 }), 'page', { at: [0, 0.007, 0] });
    put(b, 'clues', [3]);
    const z1 = zone([A[0] - 0.16, A[1] - 0.01, A[2] - 0.13], [A[0] + 0.16, A[1] + 0.05, A[2] + 0.13]), z2 = zone([B[0] - 0.13, B[1] - 0.01, B[2] - 0.12], [B[0] + 0.13, B[1] + 0.05, B[2] + 0.12]); group.add(z1, z2);
    interactables.push({ id: 'work_record', label: '근무 기록표', type: 'clue', radius: 1.5, loops: [3], object: z1 }, { id: 'unsent_letter', label: '부치지 못한 편지', type: 'clue', radius: 1.5, loops: [3], object: z2 });
  }

  /* ------------------------------------------------ 숨는 곳 */
  hideSpots.push({ id: 'hide_seoyeon_wardrobe', type: 'wardrobe', position: new THREE.Vector3(WR.x, 1.52, WR.z - 0.10), exitPosition: new THREE.Vector3(6.50, 0, -11.62), viewDirection: new THREE.Vector3(-0.28, -0.12, -1).normalize() });
  const hz = zone([WR.x - WR.w/2, 0.45, front - 0.03], [WR.x + WR.w/2, 1.85, front + 0.05]); group.add(hz);
  interactables.push({ id: 'hide_seoyeon_wardrobe', label: '옷장에 숨기', type: 'hide', radius: 1.4, object: hz });

  /* ------------------------------------------------ 낡은 자국, 거미줄 */
  const wear = kit.wallWear({ level: 0.85, streak: 0.8, film: 0.88, relief: 1.5, chip: 0.85, filmTint: [0.44, 0.405, 0.325], walls: [
    ['z', -14.0, 1, 4.1, 7.9], ['x', 7.9, -1, -14.0, -10.5, [[-13.09, -11.41, 0.76, 2.09]]], ['z', -10.5, -1, 4.1, 7.9], ['x', 4.1, 1, -14.0, -10.5, [[-12.14, -11.06, 0, 2.14]]],
  ] });
  const top = kit.wallWear({ ceiling: [4.1, 7.9, -14.0, -10.5], level: 0.6, streak: 0.15, film: 0.55, filmTint: [0.30, 0.30, 0.28], tint: [0.34, 0.33, 0.30] });
  const floor = kit.floorWear({ x: [4.1, 7.9], z: [-14.0, -10.5], dust: 0.22, scuff: 0.9, edge: 0.75, shades: [[7.35, -12.25, 0.62, 0.80, 0.85], [7.45, -11.05, 0.95, 0.75, 0.62], [6.75, -13.45, 1.10, 0.55, 0.60]] });
  group.add(kit.floorBoards({ x: [4.1, 7.9], z: [-14.0, -10.5], hex: 0x614529, rough: 0.24, vary: 0.05 }), kit.wornWood({ x: [4.1, 7.9], z: [-14.0, -10.5], light: 0x8a7a66, scratches: 70, patches: [[6.05, -11.95, 0.30, 0.16, 0.8], [6.45, -11.45, 0.26, 0.10, 0.5], [6.60, -11.30, 0.20, 0.10, 0.4], [5.30, -12.30, 0.30, 0.10, 0.5]] }), wear.mesh, top.mesh, floor.mesh);
  const webs = [
    [[7.88, 2.30, -13.97], [7.88, 2.12, -13.20], [7.18, 2.20, -13.97]], [[7.88, 2.24, -13.97], [7.88, 1.50, -13.90], [7.45, 2.10, -13.97]], [[7.89, 2.36, -10.55], [7.89, 2.05, -11.25], [7.20, 2.33, -10.56]], [[7.89, 2.30, -10.60], [7.66, 2.06, -10.95], [7.89, 1.80, -11.0]],
    [[5.72, 0.10, -13.95], [5.76, 0.72, -13.93], [6.25, 0.62, -13.96]], [[5.78, 0.02, -12.92], [5.86, 0.34, -12.93], [6.28, 0.02, -12.84]], [[7.84, 0.88, -13.90], [7.86, 0.60, -13.95], [7.55, 0.66, -13.96]],
  ];
  for (const [o, a, c] of webs) group.add(kit.cobweb(o, a.map((v, k) => v - o[k]), c.map((v, k) => v - o[k]), { opacity: 2.4 }));

  /* ------------------------------------------------ 빛: 달빛 하나 */
  const MOON = new THREE.Vector3(9.90, 3.02, -11.12), WIN = { x: 7.9, y: [0.86, 2.00], z: [-13.00, -11.50] };
  const moon = new THREE.PointLight(0xb0cbe8, 1, 14, 0.6); moon.position.copy(MOON); moon.castShadow = true; moon.name = 'seoyeon_moon';
  const sky = new THREE.PointLight(0xa6bfd8, 1, 4.8, 1.0); sky.position.set(6.6, 1.88, -12.3); sky.name = 'seoyeon_sky';
  const win = new THREE.PointLight(0x9cc0e6, 1, 4.8, 1.1); win.position.set(7.55, 1.42, -12.25); win.name = 'seoyeon_window'; win.userData.sheen = 5; // 유리창 전체에서 들어오는 하늘빛. 마루에 비친다
  const chink = new THREE.PointLight(0xa9c4e2, 0, 0.75, 1.6); chink.position.set(WR.x, 1.50, WR.z - WR.d + 0.19); chink.name = 'seoyeon_chink'; // 숨어 있을 때 살 틈으로 들어온 빛이 옷에 닿는다
  // 달빛이 그림자 자리를 못 얻을 때(복도에 다른 그림자 조명이 있을 때) 대신 켜는 집중광. 침대와 바닥에만 떨어져 벽을 넘지 않는다
  const patch = new THREE.SpotLight(0xb0cbe8, 0, 6, 0.40, 0.75, 0.6); patch.position.set(7.86, 1.95, -12.25); patch.target.position.set(5.95, 0.35, -12.95); patch.name = 'seoyeon_patch';
  lights.push(moon, sky, win, chink, patch); group.add(patch.target); group.add(moon, sky, win, chink, patch, kit.blinds(shutter()));

  // 달과 창 사이에 창 모양 구멍을 낸 판. 점광원의 그림자는 거리의 제곱으로 새므로(엔진의 bias) 벽이 아니라 빛 가까이에서 막는다
  function shutter() {
    const X = 8.62, k = (MOON.x - X)/(MOON.x - WIN.x), f = (v, c) => c + (v - c)*k, y = WIN.y.map((v) => f(v, MOON.y)), z = WIN.z.map((v) => f(v, MOON.z)), A = X - 0.01, B = X + 0.01;
    return [[[A, -3, -19], [B, y[0], -5]], [[A, y[1], -19], [B, 6, -5]], [[A, y[0], -19], [B, y[1], z[0]]], [[A, y[0], z[1]], [B, y[1], -5]]];
  }

  // 빛줄기: 창을 지나 방으로 뻗는 부피. 공기 속 먼지에 비친 빛을 흉내낸다
  const beamU = { uK: { value: 1 }, uT: { value: 0 }, uNoise: { value: ctx.materials.noise }, uColor: { value: new THREE.Color(0.30, 0.47, 0.70) } };
  const beamMat = kit.keep(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: beamU, vertexColors: false,
    vertexShader: 'attribute float aT; varying float vT; varying vec3 vW; varying vec2 vU; void main(){ vT = aT; vU = uv; vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `uniform float uK, uT; uniform sampler2D uNoise; uniform vec3 uColor; varying float vT; varying vec3 vW; varying vec2 vU;
      void main(){ float n = texture2D(uNoise, vU*vec2(1.7, 0.06) + vec2(0.0, uT*0.004)).r, m = texture2D(uNoise, vec2(vU.x*4.5, vU.y*0.10) + 0.4).g, d = texture2D(uNoise, vW.xy*0.7 + vec2(uT*0.006, -uT*0.004)).b;
        float edge = smoothstep(0.0, 0.10, vU.x)*smoothstep(1.0, 0.90, vU.x), a = edge*(0.35 + 0.95*smoothstep(0.35, 0.70, n*0.6 + m*0.4))*(0.65 + 0.7*d)*smoothstep(0.02, 0.20, vT)*pow(1.0 - vT, 1.2);
        float near = smoothstep(0.15, 0.9, distance(vW, cameraPosition)); gl_FragColor = vec4(uColor*a*uK*near, 1.0); }`,
  }));
  {
    const P = [], U = [], T = [], I = [], x = 7.93, zs = [-12.92, -11.60], ys = [0.90, 1.98], len = 2.75, sheets = detail > 1 ? 16 : detail ? 11 : 6;
    const far = (z, y) => { const d = new THREE.Vector3(x, y, z).sub(MOON).normalize(), t = Math.min(len/Math.abs(d.x), y > 0.02 ? (y - 0.02)/Math.max(1e-3, -d.y) : 0, d.z < 0 ? (z + 13.98)/Math.max(1e-3, -d.z) : 9); return [x + d.x*t, y + d.y*t, z + d.z*t]; };
    const quad = (p, q) => { const n = 8, k = P.length/3, A = far(...p), B = far(...q); for (let i = 0; i <= n; i++) { const t = i/n; P.push(x + (A[0] - x)*t, p[1] + (A[1] - p[1])*t, p[0] + (A[2] - p[0])*t, x + (B[0] - x)*t, q[1] + (B[1] - q[1])*t, q[0] + (B[2] - q[0])*t); U.push(0, t, 1, t); T.push(t, t); if (i < n) { const a = k + i*2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } };
    for (let k = 0; k < sheets; k++) { const z = zs[0] + (zs[1] - zs[0])*(k + 0.5)/sheets; quad([z, ys[0]], [z, ys[1]]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aT', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I);
    const m = new THREE.Mesh(g, beamMat); m.name = 'moonbeam'; m.renderOrder = 5; m.frustumCulled = false; group.add(m); beamU.uK.value = 1;
    beamU.each = 1/sheets;
  }

  /* ------------------------------------------------ 회차와 움직임 */
  // [달빛, 되돌아온 빛, 빛줄기, 색, 벽 자국, 곰팡이, 옷장 문]
  const STAGE = {
    1: [1.00, 1.00, 1.00, 0xb0cbe8, 0.70, 0.00, [0.015, 0.03]], 2: [0.90, 0.92, 0.95, 0xb0cbe8, 0.85, 0.10, [0.015, 0.16]], 3: [1.05, 1.00, 1.15, 0xb4cce6, 0.95, 0.25, [0.03, 0.03]],
    4: [0.80, 0.80, 0.90, 0x93bdf0, 1.25, 0.50, [0.95, 0.28]], 5: [1.35, 0.60, 1.70, 0x8ab8f4, 1.60, 0.85, [0.55, 1.30]],
  };
  const M0 = 24, S0 = 1.32, B0 = 0.095, W0 = 1.05, PATCH = 9.0;
  let stage = STAGE[1], hidden = false, time = 0, casts = true, solo = 1;
  const stops = [events.on('player:hide', ({ id }) => { hidden = id === 'hide_seoyeon_wardrobe'; if (hidden) motion.enter(); }), events.on('player:unhide', () => { if (hidden) { hidden = false; motion.leave(); } })];
  function setLoop(n) {
    const l = Math.min(5, Math.max(1, n)); stage = STAGE[l];
    for (const [o, loops] of only) o.visible = loops.includes(l);
    moon.intensity = Math.max(0.02, M0*stage[0]*solo); moon.color.set(stage[3]); sky.intensity = S0*stage[1]; win.intensity = W0*stage[0]; win.color.set(stage[3]);
    wear.uniforms.uLevel.value = stage[4]; wear.uniforms.uMold.value = stage[5];
    motion.idle = stage[6]; if (!hidden) motion.snap(); moon.shadow.needsUpdate = true;
  }
  function update(dt) {
    if (!group.visible) return; time += dt; beamU.uT.value = time;
    // 구름이 지나가듯 아주 느리게 밝기가 변한다
    const c = 0.90 + 0.10*Math.sin(time*0.11) + 0.05*Math.sin(time*0.27 + 1); casts = kit.shadowed(moon, casts); solo += ((casts ? 1 : 0) - solo)*Math.min(1, dt*8);
    moon.intensity = Math.max(0.02, M0*stage[0]*c*solo); patch.intensity = PATCH*stage[0]*c*(1 - solo); patch.color.copy(moon.color); beamU.uK.value = B0*stage[2]*c*(beamU.each*8);
    chink.intensity += ((hidden ? 0.045*stage[1] : 0) - chink.intensity)*Math.min(1, dt*2.5);
    if (motion.update(dt)) moon.shadow.needsUpdate = true;
  }
  kit.ambient(group, 0.60); // 달빛이 닿지 않는 구석은 어둡게
  return { id: 'seoyeon', title: TITLE, group, colliders, interactables, lights, hideSpots, setLoop, update, dispose() { stops.forEach((s) => s()); kit.dispose(group); } };
}
