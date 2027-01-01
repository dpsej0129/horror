// 주인공의 방 (목표 이미지 06). 게임 안에서는 "잠긴 기억의 방" 으로만 부른다.
// 남쪽 벽에 침대, 서쪽 창 앞에 천을 덮은 거울, 북서쪽 구석에 옷장, 북쪽 벽에 책상.
import { createKit, Cloth, SOLID, noise3, util } from './bedkit.js';
import { createMirror } from './jihun-mirror.js';

export const TITLE = '잠긴 기억의 방';

export function createRoom(ctx) {
  const { THREE, materials, events, state } = ctx;
  const kit = createKit(ctx, 6), { rnd, detail, rbox, tone, rgb, box, owned, zone } = kit;
  const group = new THREE.Group(); group.name = 'room_jihun';
  const colliders = [], interactables = [], lights = [], hideSpots = [];
  const only = []; // 회차에 따라 보이는 묶음: [그룹, 회차 배열]
  const put = (b, name, loops) => { const o = b.build({ name }); group.add(o); if (loops) only.push([o, loops]); return o; };

  kit.material('wood', 'woodDark', { ...kit.timber(0x7b5530), roughness: 0.72, grime: { stain: 0.42, wear: 0.08 } });
  kit.material('deskTop', 'woodDark', { ...kit.timber(0x8e6238), roughness: 0.46, grime: { stain: 0.40, wear: 0.22 } });
  kit.material('drape', 'fabric', { ...kit.linen, side: THREE.DoubleSide, grime: { stain: 0.35, scale: 4.0 } });

  /* ------------------------------------------------ 침대. 벽에서 조금 틀어져 있다. 안쪽 좌표는 머리맡 가운데가 원점, 발치가 +x */
  const BED = { at: [-1.185, 0, -6.405], yaw: 0.10, L: 2.26, W: 1.15, rail: 0.44, top: 0.60 };
  const bc = Math.cos(BED.yaw), bs = Math.sin(BED.yaw), onBed = (x, y, z) => [BED.at[0] + x*bc + z*bs, y, BED.at[2] - x*bs + z*bc];
  const inBed = (min, max, r) => SOLID.turned(BED.at, BED.yaw, SOLID.box(min, max, r));
  {
    const all = kit.batch(), b = all.inside({ at: BED.at, rot: [0, BED.yaw, 0] }), { L, W } = BED, P = 0.068, h = W/2;
    for (const s of [-1, 1]) {
      const z = s*(h - P/2);
      b.add(rbox(P, 0.455, P, 0.005), 'wood', { at: [L - P/2, 0.2275, z] }); b.add(rbox(P*0.92, 0.835, P, 0.005), 'wood', { at: [P*0.46, 0.4175, z] });
      b.add(rbox(L - P*2 + 0.01, 0.185, 0.030, 0.004), 'wood', { at: [L/2, BED.rail - 0.098, z - s*0.004] });
      for (const y of [0.30, 0.385]) b.add(kit.lathe([[0, 0.004], [0.007, 0.003], [0.008, 0]], 10), 'black', { at: [L + 0.0005, y, z], rot: [0, 0, -Math.PI/2] });
    }
    b.add(rbox(0.030, 0.185, W - P*2 + 0.01, 0.004), 'wood', { at: [L - P/2 + 0.006, BED.rail - 0.098, 0] });
    // 머리맡 판: 위아래 가로대와 세로 살
    b.add(rbox(0.034, 0.075, W - P*2 + 0.01, 0.005), 'wood', { at: [0.032, 0.782, 0] }); b.add(rbox(0.030, 0.060, W - P*2 + 0.01, 0.004), 'wood', { at: [0.032, 0.47, 0] });
    for (let k = 0; k < 11; k++) b.add(rbox(0.016, 0.27, 0.036, 0.003), 'wood', { at: [0.032, 0.62, -h + P + (W - P*2)*(k + 0.5)/11] });
    for (let k = 0; k < 9; k++) b.add(rbox(0.075, 0.016, W - 0.10, 0.002), 'woodDeep', { at: [0.16 + k*(L - 0.32)/8, 0.328, 0] });
    // 매트리스: 헐렁한 홑청의 주름과 땟자국
    const loose = kit.crumple(5, { yaw: 1.15, f: 2.0, shade: 0.80 });
    const wr = (p, o) => 0.007*noise3(p[0]*2.4, p[2]*2.7, 3) + 0.046*loose.field(p[0], o[1] > 0.5 ? 0 : p[1]*1.4, p[2]) - 0.012;
    const mat = kit.softBox(L - 0.13, 0.235, W - 0.10, 0.060, detail > 1 ? 0.016 : detail ? 0.022 : 0.06, wr); { const p = mat.attributes.position, c = new Float32Array(p.count*3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = loose.shade(x, y > 0.09 ? 0 : y*1.4, z)*(1 - 0.30*util.smooth(0.0, 0.5, noise3(x*2.6, z*2.6 + y, 14))); c[i*3] = k; c[i*3 + 1] = k*(0.94 + 0.06*k); c[i*3 + 2] = k*(0.86 + 0.14*k); } mat.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    b.add(mat, 'sheet', { at: [L/2 + 0.005, BED.top - 0.1175, 0], color: 0x9b8f7d });
    b.add(kit.pillow(0.70, 0.46, 0.20, 4), 'sheet', { at: [0.30, BED.top + 0.012, 0.03], rot: [0, 0.10, -0.26], color: 0x8d8272 });
    put(all, 'bed');
    // 밑은 비어 있지만 걸어 들어갈 수는 없다. hideSpot 은 숨는 곳 점검에서 자기 몸통을 빼기 위한 표시
    for (let k = 0; k < 4; k++) { const A = onBed(L*k/4, 0, 0), B = onBed(L*(k + 1)/4, 0, 0); colliders.push(owned('hide_jihun_bed', [A[0], 0, B[2] - h], [B[0], 0.75, A[2] + h])); }
  }
  const bedSolids = [
    inBed([0.07, BED.top - 0.24, -BED.W/2 + 0.04], [BED.L - 0.05, BED.top + 0.012, BED.W/2 - 0.04], 0.06), SOLID.floor(0.004),
    inBed([0, 0.24, -BED.W/2 - 0.004], [BED.L + 0.004, BED.rail, BED.W/2], 0.01), SOLID.wall('z', -5.705, -1),
    SOLID.ball(onBed(0.32, BED.top + 0.04, 0.04), 0.2, [0.9, 0.36, 1.5]),
  ];
  // 체크무늬 담요: 발치 쪽으로 밀려 있고 한 자락이 옆으로 흘러내린다
  const plaid = kit.canvasTexture(512, 512, (g, W) => {
    g.fillStyle = '#69645c'; g.fillRect(0, 0, W, W); const u = W/16;
    const line = (at, w, c) => { g.fillStyle = c; g.fillRect(at*u, 0, w*u, W); g.fillRect(0, at*u, W, w*u); };
    line(0, 5.2, 'rgba(30,28,27,.46)'); line(8, 4.4, 'rgba(34,30,28,.40)'); line(5.9, 0.50, 'rgba(184,176,160,.42)'); line(6.9, 0.30, 'rgba(172,148,118,.28)'); line(2.45, 0.28, 'rgba(166,122,94,.24)'); line(13.4, 0.45, 'rgba(182,174,158,.36)'); line(14.4, 0.26, 'rgba(172,148,118,.24)'); line(10.0, 0.24, 'rgba(164,122,96,.22)');
    g.globalAlpha = 0.10; for (let y = 0; y < W; y += 2) { g.fillStyle = y % 4 ? '#000' : '#fff'; g.fillRect(0, y, W, 1); g.fillRect(y, 0, 1, W); } g.globalAlpha = 1;
  }, { repeat: true });
  kit.material('plaid', 'fabric', { map: plaid, color: rgb(1.25, 1.18, 1.10), side: THREE.DoubleSide, grime: { stain: 0.5 } });
  plaid.repeat.set(1/0.42, 1/0.42);
  {
    const yaw = BED.yaw + 0.40, c = Math.cos(yaw), s = Math.sin(yaw), nu = kit.cells(48), nv = kit.cells(42), mid = onBed(1.60, 0, 0.00);
    const under = kit.folds({ at: [mid[0], BED.top - 0.005, mid[2] + 0.06], rx: 0.95, rz: 0.70, h: 0.150, yaw: -0.55, seedNo: 5, f: 2.1 });
    const cloth = new Cloth({ nu, nv, w: 1.36, h: 1.40, solids: [...bedSolids, SOLID.terrain((x, z) => { const lz = (x - BED.at[0])*bs + (z - BED.at[2])*bc; return Math.abs(lz) < BED.W/2 - 0.08 ? under(x, z) : -1; })], friction: 0.7, bend: 0.10, gap: 0.020, place: (u, v) => {
      // u: 침대 길이 방향, v: 폭 방향(바깥쪽이 v=0)
      const x = (u - 0.5)*1.36*0.76, z = (v - 0.5)*1.40*0.76;
      return [mid[0] + x*c + z*s + 0.05*noise3(u*4, v*4, 2), 0.84 + 0.10*noise3(u*7, v*3.4, 6) + 0.04*noise3(u*13, v*9, 1), mid[2] - x*s + z*c + 0.05*noise3(u*5, v*5, 9)];
    } });
    cloth.run(detail ? 110 : 60, 6);
    const b = kit.batch(); b.add(kit.clothGeometry(cloth, { k: detail > 1 ? 4 : detail ? 3 : 2, ...kit.crumple(23, { amp: 0.058, yaw: 0.7, f: 1.2, shade: 0.50 }) }), 'plaid');
    b.add(kit.heap({ w: 0.50, h: 0.42, at: onBed(0.66, BED.top + 0.005, -0.12), yaw: 0.6, squeeze: 0.60, lift: 0.05, mound: 0.07, solids: bedSolids, n: 20, seedNo: 12, amp: 0.028 }), 'cloth', { color: 0xa09076 });
    put(b, 'blanket');
  }

  /* ------------------------------------------------ 커튼 */
  const curtainZ = [[-7.075, 1.00], [-8.150, 1.03]];
  {
    const b = kit.batch(), cl = { at: [-1.178, 2.285, 0] };
    b.add(kit.cyl(0.013, 0.013, 2.34, 12), 'woodDeep', { at: [-1.180, 2.300, -7.655], rot: [Math.PI/2, 0, 0], color: 0xb09a80 });
    for (const z of [-6.475, -8.835]) b.add(kit.lathe([[0, -0.035], [0.016, -0.030], [0.022, -0.016], [0.018, 0], [0.013, 0.010], [0.013, 0.02]], 14), 'woodDeep', { at: [-1.180, 2.300, z], rot: [z > -7 ? -Math.PI/2 : Math.PI/2, 0, 0], color: 0xb09a80 });
    for (const z of [-6.56, -8.75]) b.add(rbox(0.10, 0.018, 0.016, 0.003), 'woodDeep', { at: [-1.235, 2.290, z] });
    curtainZ.forEach(([z, w], k) => b.add(kit.curtain({ w, h: 1.65, folds: 10, depth: 0.030, seedNo: 11 + k*8, bottom: 0.03, deep: 0.60, dirt: 1.25 }), 'drape', { at: [cl.at[0], cl.at[1], z], color: k ? 0x8f8371 : 0x978a76 }));
    put(b, 'curtain');
  }

  /* ------------------------------------------------ 옷장 */
  const WR = { x: -0.71, z: -9.590, w: 1.10, d: 0.615, h: 1.98 };
  const b0 = kit.batch(), wd = kit.wardrobe(b0.inside({ at: [WR.x, 0, WR.z] }), { w: WR.w, h: WR.h, d: WR.d, wood: 'woodRed', color: rgb(0.92, 0.80, 0.62), visible: [1], rodZ: 0.430, rodDrop: 0.215 });
  {
    const o = b0.inside({ at: [WR.x, 0, WR.z] }), y = wd.inside.rod, z = wd.inside.z;
    [[0.462, 0x77726a, 'coat', 1.00], [0.418, 0x8a867a, 'coat', 0.92], [0.372, 0x5c5a57, 'puffer', 0.72], [-0.372, 0x6c6e66, 'coat', 0.70], [-0.418, 0x565a72, 'coat', 0.88], [-0.462, 0x8a8268, 'coat', 0.94]]
      .forEach(([x, color, kind, l], k) => kit.hanging(o, { at: [x, y - 0.013, z], color, kind, l, w: 0.31, t: kind === 'puffer' ? 0.088 : 0.056, seedNo: k*7 + 2, yaw: -Math.sign(x)*(Math.abs(x) < 0.38 ? 0.10 : 0.04) + rnd.in(-0.04, 0.04) }));
    // 옷장 위의 상자들
    o.add(rbox(0.44, 0.155, 0.36, 0.004), 'matte', { at: [-0.12, WR.h + 0.079, 0.33], color: 0x4b5147 }); o.add(rbox(0.455, 0.030, 0.375, 0.004), 'matte', { at: [-0.12, WR.h + 0.150, 0.33], color: 0x565c50 });
    o.add(rbox(0.36, 0.10, 0.30, 0.004), 'paper', { at: [0.31, WR.h + 0.052, 0.30], rot: [0, 0.12, 0], color: 0x6d6350 });
    const g = put(b0, 'wardrobe'); void g;
    for (const d of wd.doors) { d.pivot.position.x += WR.x; d.pivot.position.z += WR.z; group.add(d.pivot); }
    colliders.push(owned('hide_jihun_wardrobe', [WR.x - WR.w/2, 0, WR.z], [WR.x + WR.w/2, WR.h, WR.z + WR.d]));
  }
  const motion = kit.doorMotion(wd.doors, [0.72, 0.02]);
  const wardrobeFront = WR.z + WR.d;

  /* ------------------------------------------------ 책상 */
  const DK = { x: 0.885, z: -9.12, w: 1.07, d: 0.82, h: 0.735 }; // x 0.35..1.42, 앞은 z -8.71
  const lampHead = [0.64, 1.105, -9.05], lampAim = [0.30, -0.86, 0.42];
  {
    const b = kit.batch(), o = b.inside({ at: [DK.x, 0, DK.z] }), Y = DK.h;
    kit.desk(o, { w: DK.w, d: DK.d, h: DK.h, drawer: 1, unit: 0.40, top: 'deskTop', body: 'wood', drawers: 3 });
    // 스탠드. 갓이 만드는 그림자는 방을 반으로 가르므로 그림자는 끈다
    const lampParts = kit.batch(); kit.deskLamp(lampParts, { foot: [0.485, Y, -9.23], elbow: [0.545, 1.0, -9.30], head: lampHead, aim: lampAim, color: 0x45423a, r: 0.088 });
    group.add(lampParts.build({ name: 'lamp', cast: false }));
    // 서류 뭉치
    const pile = [0.555, -8.87]; let y = Y;
    for (let k = 0; k < 11; k++) {
      if (k === 4 || k === 8) { b.add(rbox(0.225, 0.006, 0.305, 0.001), 'paper', { at: [pile[0], y + 0.003, pile[1]], rot: [0, rnd.in(-0.25, 0.25), 0], color: k === 8 ? 0x8f7850 : 0x74684f }); y += 0.0062; continue; }
      const turn = rnd.in(-0.28, 0.28), hh = rnd.in(0.003, 0.0085); b.add(rbox(0.21, hh, 0.293, 0.001), 'paper', { at: [pile[0] + rnd.in(-0.012, 0.012), y + hh/2, pile[1] + rnd.in(-0.012, 0.012)], rot: [0, turn, 0], color: [0xa9a498, 0x928d81, 0xb4afa2][k % 3] }); y += hh + 0.0004;
      b.add(kit.sheet(0.21, 0.297, { kind: k % 3, curl: 0.006 }), 'page', { at: [pile[0] + rnd.in(-0.02, 0.02), y - 0.001, pile[1] + rnd.in(-0.015, 0.015)], rot: [0, turn + rnd.in(-0.15, 0.15), 0], color: 0xd0ccc0 }); y += 0.0022;
    }
    b.add(rbox(0.235, 0.0022, 0.315, 0.0008), 'paper', { at: [pile[0] + 0.005, y + 0.004, pile[1]], rot: [0, 0.22, 0.015], color: 0x8f7648 });
    kit.penCup(b, { at: [0.445, Y, -9.125] }, { n: 7 });
    // 펼친 스프링 노트: 책상 앞에 앉은 사람을 향한다
    const nb = b.inside({ at: [0.885, Y + 0.002, -8.905], rot: [0, 0.34, 0] });
    nb.add(kit.sheet(0.225, 0.31, { kind: 0, curl: 0.004 }), 'page', { at: [0.13, 0, 0.03], rot: [0, 0.10, 0], color: 0xccc4b0 });
    for (const s of [-1, 1]) {
      nb.add(rbox(0.186, s > 0 ? 0.010 : 0.007, 0.255, 0.001), 'paper', { at: [s*0.098, 0.006, 0], color: 0xc6bfab });
      nb.add(kit.facing(kit.surface(8, 4, (u, v) => { const x = (s > 0 ? u : 1 - u)*0.186; return [s*(0.005 + x), 0.0118 + 0.010*Math.exp(-x*22) + (s < 0 ? 0.004*(1 - u)*(1 - u) : 0), (v - 0.5)*0.253]; }, { uv: (u, v) => [((s > 0 ? 0 : 2) + 0.02 + u*0.96)/3, (s > 0 ? 0.99 : 0.49) - v*0.48] }), 0, 1, 0), 'page', { color: 0xd8d0bb });
    }
    if (detail) for (let k = 0; k < 24; k++) nb.add(new THREE.TorusGeometry(0.0062, 0.0008, 5, 12), 'metal', { at: [0, 0.011, -0.119 + k*0.01035] });
    kit.pen(b, { at: [1.055, Y + 0.012, -8.845], rot: [0, 0.40, 0] }, 0x50524f, 0.145, 0.0042); kit.pen(b, { at: [1.10, Y, -8.795], rot: [0, 0.06, 0] }, 0x1c2234, 0.15, 0.0046); kit.pen(b, { at: [0.70, Y, -8.79], rot: [0, 0.1, 0] }, 0x272220, 0.15, 0.0034);
    // 구겨진 종이
    for (const [x, z, r] of [[0.625, -9.065, 0.037], [0.695, -9.135, 0.036], [1.125, -8.945, 0.041], [1.325, -8.905, 0.043]]) b.add(kit.paperBall(r), 'page', { at: [x, Y, z], rot: [0, rnd()*6, 0] });
    // 녹음기
    const rec = b.inside({ at: [1.270, Y, -8.800], rot: [0, 0.42, 0], scale: [1.18, 1.1, 1.18] });
    rec.add(kit.softBox(0.118, 0.033, 0.086, 0.010, 0.02), 'shiny', { at: [0, 0.0165, 0], color: 0x7c6847 }); rec.add(rbox(0.066, 0.004, 0.046, 0.0015), 'shiny', { at: [0.012, 0.0338, -0.010], color: 0x96835f }); rec.add(rbox(0.050, 0.002, 0.026, 0.001), 'shiny', { at: [0.012, 0.0366, -0.010], color: 0x16130e });
    for (let k = 0; k < 9; k++) rec.add(rbox(0.0022, 0.0016, 0.060, 0.0005), 'matte', { at: [-0.052 + k*0.0036, 0.0336, 0], color: 0x15130f }); for (let k = 0; k < 5; k++) rec.add(rbox(0.009, 0.005, 0.010, 0.0012), 'shiny', { at: [-0.006 + k*0.0125, 0.0345, 0.032], color: k === 3 ? 0x6b1a12 : 0x2c2921 });
    kit.mug(b, { at: [1.215, Y, -9.015], rot: [0, -2.4, 0] }, 0x9d917a);
    // 책: 누운 더미, 기대 선 줄, 앞의 두 권
    kit.bookPile(b, 5, { at: [0.79, Y, -9.25], rot: [0, 0.12, 0] }, { colors: [0x6b5a42, 0x5c4a35, 0x7a6b50, 0x4a4336, 0x7e6c4c] });
    kit.bookShelf(b, [[0.014, 0.245, 0.165, 0x55503f, 0.24], [0.030, 0.255, 0.175, 0x857a63], [0.028, 0.250, 0.17, 0x6f6853], [0.024, 0.238, 0.165, 0x8b816a], [0.026, 0.232, 0.17, 0x766c56], [0.020, 0.215, 0.165, 0x54261d], [0.030, 0.220, 0.17, 0x47201a], [0.028, 0.196, 0.16, 0x6b4d2a]], { at: [0.935, Y, -9.24] });
    b.add(kit.extrude((() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0.13, 0); s.lineTo(0.13, 0.09); s.absarc(0.065, 0.09, 0.065, 0, Math.PI); s.closePath(); return s; })(), 0.0015, 0.0005, 12), 'black', { at: [1.185, Y, -9.17], rot: [0, Math.PI/2 - 0.1, 0], color: 0x9a9a9a });
    kit.bookPile(b, 2, { at: [1.335, Y, -9.14], rot: [0, 0.25, 0] }, { w: 0.15, d: 0.21, colors: [0x2f4a44, 0x3f5148] });
    b.add(kit.sheet(0.10, 0.075, { curl: 0.002 }), 'matte', { at: [1.085, Y, -9.13], rot: [0, 0.4, 0], color: 0x8f8a7a }); kit.pen(b, { at: [1.06, Y + 0.004, -9.15], rot: [0, -0.5, 0] }, 0x8e2319, 0.12, 0.0036);
    // 책상 위 전선
    const c = []; for (let k = 0; k <= 46; k++) { const t = k/46, a = t*15; c.push([0.86 + 0.105*Math.cos(a)*(0.62 + 0.38*Math.sin(t*9)) + t*0.10 - 0.05, Y + 0.004 + 0.004*(k % 3), -9.12 + 0.062*Math.sin(a) + 0.02*Math.cos(t*7)]); }
    b.add(kit.tube([[0.50, Y + 0.012, -9.24], [0.66, Y + 0.004, -9.22], ...c], 0.0024, { seg: 220, sides: 5 }), 'rubber', { color: 0xc8a070 }); b.add(rbox(0.030, 0.020, 0.018, 0.005), 'rubber', { at: [0.975, Y + 0.011, -9.135], rot: [0, 0.8, 0] });
    put(b, 'desk');
    colliders.push(box([DK.x - DK.w/2, 0, -9.6], [DK.x + DK.w/2, DK.h, DK.z + DK.d/2]));
  }

  /* ------------------------------------------------ 바닥에 널린 것들 */
  {
    const b = kit.batch();
    kit.outlet(b, { at: [-1.299, 0.27, -7.20], rot: [0, Math.PI/2, 0] });
    kit.powerStrip(b, { at: [-0.18, 0, -7.43], rot: [0, 1.85, 0] });
    b.add(kit.tube([[-0.36, 0.018, -7.40], [-0.42, 0.006, -7.37], [-0.10, 0.004, -7.27], [0.03, 0.004, -7.36], [-0.02, 0.004, -7.53], [-0.20, 0.004, -7.56], [-0.42, 0.004, -7.42], [-0.62, 0.004, -7.22], [-1.0, 0.004, -7.18], [-1.24, 0.03, -7.19], [-1.285, 0.20, -7.20]], 0.0034, { seg: 90 }), 'rubber', { color: rgb(26, 24, 20) });
    b.add(kit.tube([[-0.13, 0.055, -7.46], [-0.09, 0.03, -7.60], [-0.16, 0.004, -7.80], [-0.36, 0.004, -7.80], [-0.50, 0.004, -7.60], [-0.86, 0.004, -7.38], [-1.18, 0.06, -7.26], [-1.283, 0.24, -7.205]], 0.0032, { seg: 70 }), 'rubber', { color: rgb(1.6, 1.5, 1.4) });
    b.add(kit.tube([[-0.88, 0.004, -7.34], [-0.72, 0.05, -7.52], [-0.60, 0.005, -7.42], [-0.76, 0.005, -7.30], [-0.92, 0.006, -7.46]], 0.0030, { seg: 40 }), 'rubber', { color: rgb(18, 16, 13) });
    b.add(rbox(0.17, 0.045, 0.12, 0.006), 'shiny', { at: [-0.74, 0.023, -7.36], rot: [0, 0.3, 0], color: 0x3b3a34 });
    for (const [x, z, r, k] of [[-0.70, -7.42, 0.5, 1], [-0.80, -7.32, -0.4, 0]]) b.add(kit.sheet(0.17, 0.22, { kind: k, curl: 0.02 }), 'page', { at: [x, 0.05, z], rot: [0, r, 0] });
    // 침대 밑에서 반쯤 나온 청록색 상자
    b.add(rbox(0.25, 0.062, 0.17, 0.006), 'matte', { at: [-0.50, 0.031, -7.155], rot: [0, 0.35, 0], color: 0x34504a }); b.add(rbox(0.258, 0.022, 0.178, 0.006), 'matte', { at: [-0.50, 0.070, -7.155], rot: [0.05, 0.35, 0.03], color: 0x3f5d55 });
    // 종이
    for (const [x, z, r, k, f] of [[-0.24, -8.04, 0.7, 5, 0], [-0.22, -8.40, -0.5, 1, 0.10], [-0.10, -8.30, 1.0, 0, 0.16], [0.06, -8.14, 0.5, 4, 0.05], [0.70, -8.635, -0.30, 1, 0], [1.02, -6.90, 0.5, 0, 0]]) b.add(kit.sheet(0.21, 0.29, { kind: k, curl: 0.016, fold: f }), 'page', { at: [x, 0.003, z], rot: [0, r, 0] });
    b.add(kit.paperBall(0.038), 'page', { at: [1.03, 0, -8.49] }); b.add(kit.paperBall(0.036), 'page', { at: [-0.78, 0, -8.60] });
    // 쓰러진 가방과 그 밑의 옷
    b.add(kit.heap({ w: 0.62, h: 0.52, at: [0.36, 0.015, -8.40], yaw: 0.9, squeeze: 0.42, mound: 0.13, n: 28, seedNo: 31, amp: 0.040 }), 'cloth', { color: 0x56606e });
    b.add(kit.heap({ w: 0.40, h: 0.34, at: [0.02, 0.01, -8.33], yaw: 0.2, squeeze: 0.58, mound: 0.06, n: 18, seedNo: 44, amp: 0.030 }), 'cloth', { color: 0x4d555f });
    kit.backpack(b, { color: 0x645c4b, h: 0.40, w: 0.31, d: 0.17, slump: 0.45 }, { at: [0.115, 0.055, -8.36], rot: [-1.28, -0.5, 0.05] });
    // 종이 봉투 쓰레기통
    const bag = b.inside({ at: [-0.66, 0, -8.345], rot: [0, 0.22, 0] });
    bag.add(kit.loft([[0.085, 0.115, 0.002], [0.095, 0.125, 0.06], [0.098, 0.128, 0.15], [0.102, 0.135, 0.22], [0.098, 0.130, 0.262]].map(([a, c, y]) => ({ c: [0, y, 0], a: [a, 0, 0], b: [0, 0, c], n: 3.2 })), 28, { sub: 4, bump: (u, v) => 0.05*noise3(u*9, v*5, 3) + 0.05*(util.ridge3(u*14, v*7, 6) - 0.6) }), 'cloth', { color: 0x625b4e });
    bag.add(kit.heap({ w: 0.30, h: 0.30, at: [0, 0.20, 0], squeeze: 0.55, lift: 0.08, n: 12, seedNo: 9, solids: [SOLID.floor(0.20), SOLID.wall('x', -0.08, 1), SOLID.wall('x', 0.08, -1), SOLID.wall('z', -0.10, 1), SOLID.wall('z', 0.10, -1)] }), 'cloth', { color: 0x565044 });
    // 옷이 걸쳐진 플라스틱 상자
    const X = [1.17, 1.73], Z = [-6.50, -6.08], cx = (X[0] + X[1])/2, cz = (Z[0] + Z[1])/2;
    b.add(kit.softBox(0.54, 0.235, 0.40, 0.030, 0.05), 'shiny', { at: [cx, 0.1175, cz], color: 0x83847d }); b.add(rbox(0.575, 0.030, 0.435, 0.010), 'shiny', { at: [cx, 0.246, cz], color: 0x9a9b93 }); b.add(rbox(0.50, 0.012, 0.36, 0.006), 'shiny', { at: [cx, 0.262, cz], color: 0x90918a });
    const lid = [SOLID.box([X[0] - 0.01, 0, Z[0] - 0.01], [X[1] + 0.01, 0.268, Z[1] + 0.01], 0.015), SOLID.floor(0.004), SOLID.wall('z', -5.705, -1)];
    b.add(kit.heap({ w: 0.86, h: 0.62, at: [cx + 0.02, 0.285, cz - 0.05], yaw: 0.5, squeeze: 0.66, lift: 0.08, mound: 0.07, n: 24, seedNo: 52, solids: lid, amp: 0.032 }), 'cloth', { color: 0x6a6257 });
    colliders.push(box([X[0], 0, Z[0]], [X[1], 0.28, Z[1]]));
    // 침대 발치의 옷가지
    b.add(kit.heap({ w: 0.86, h: 0.68, at: [1.32, 0.015, -6.78], yaw: 0.5, squeeze: 0.55, mound: 0.10, n: 26, seedNo: 61, amp: 0.034 }), 'cloth', { color: 0x434c59 });
    b.add(kit.heap({ w: 0.50, h: 0.44, at: [1.30, 0.015, -7.13], yaw: -0.3, squeeze: 0.55, mound: 0.09, n: 22, seedNo: 73, amp: 0.034 }), 'cloth', { color: 0x9d9789 });
    put(b, 'clutter');
  }

  /* ------------------------------------------------ 회차별 소품 */
  {
    const b2 = kit.batch(), b3 = kit.batch(), b4 = kit.batch(), b5 = kit.batch();
    for (let k = 0; k < 9; k++) b2.add(kit.paperBall(rnd.in(0.030, 0.042)), 'page', { at: [rnd.in(0.35, 1.5), 0, rnd.in(-8.55, -7.35)], rot: [0, rnd()*6, 0] });
    for (let k = 0; k < 5; k++) b2.add(kit.sheet(0.21, 0.29, { kind: [2, 5, 2, 4, 5][k], curl: 0.02 }), 'page', { at: [rnd.in(0.0, 1.5), 0.004, rnd.in(-8.3, -7.4)], rot: [0, rnd()*6, 0] });
    put(b2, 'loop2', [2, 3, 4, 5]);
    // 3회차부터 책상 앞 벽을 덮은 쪽지. 모두 같은 시각만 적혀 있다
    kit.ownMaterial('note', { map: noteTexture(), roughness: 0.95, side: THREE.DoubleSide }, { stain: 0.4 });
    const notes = [[3, 16], [4, 26], [5, 46]].map(([, n], q) => { const b = q === 0 ? b3 : q === 1 ? b4 : b5;
      for (let k = 0; k < n; k++) { const x = rnd.in(0.10, 2.05), y = rnd.in(1.12, 2.02), w = rnd.in(0.085, 0.16), i = Math.floor(rnd()*4); b.add(kit.facing(kit.surface(3, 3, (u, v) => [(u - 0.5)*w, (0.5 - v)*w*1.25, 0.004 + 0.016*v*v*rnd.in(0.4, 1) + q*0.002], { uv: (u, v) => [((i % 2) + u)/2, 1 - (Math.floor(i/2) + v)/2] }), 0, 0, 1), 'note', { at: [x, y, -9.598], rot: [0, 0, rnd.in(-0.16, 0.16)] }); } return b; });
    put(notes[0], 'loop3', [3, 4, 5]);
    // 4회차: 옷장에서 쏟아져 나온 옷과 감춰 둔 트로피
    notes[1].add(kit.heap({ w: 0.90, h: 0.60, at: [-1.0, 0.02, -8.70], yaw: 0.1, squeeze: 0.58, lift: 0.16, n: 24, seedNo: 81, solids: [SOLID.floor(0.004), SOLID.wall('z', -8.965, 1), SOLID.wall('x', -1.29, 1)] }), 'cloth', { color: 0x4b4a45 });
    put(notes[1], 'loop4', [4, 5]);
    for (let k = 0; k < 12; k++) notes[2].add(kit.sheet(0.21, 0.29, { kind: [0, 2, 5][k % 3], curl: 0.03 }), 'page', { at: [rnd.in(-0.9, 1.5), 0.005 + k*0.0004, rnd.in(-8.6, -7.3)], rot: [0, rnd()*6, 0] });
    put(notes[2], 'loop5', [5]);
  }
  function noteTexture() {
    return kit.canvasTexture(512, 640, (g, W, H) => {
      const r = rnd; const w = W/2, h = H/2;
      for (let k = 0; k < 4; k++) {
        g.save(); g.translate((k % 2)*w, Math.floor(k/2)*h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.fillStyle = ['#c9bfa4', '#c4bca8', '#cabf9c', '#bfb7a5'][k]; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(90,70,40,.16)'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6);
        g.strokeStyle = 'rgba(24,20,18,.82)'; g.lineCap = 'round'; const n = [1, 5, 3, 8][k], s = [92, 40, 62, 26][k];
        const digit = { 1: [[0.5, 0], [0.5, 1]], 0: null };
        for (let q = 0; q < n; q++) { // 삐뚤삐뚤한 10:10
          let x = 18 + r.in(0, 14) + (k === 3 ? (q % 2)*w*0.46 : 0); const y = (k === 3 ? Math.floor(q/2) : q)*(h - 40)/(k === 3 ? 4 : n) + 26 + r.in(-4, 4); g.lineWidth = s*0.085 + r()*1.5;
          for (const c of '10:10') { g.beginPath(); if (c === ':') { g.arc(x + s*0.08, y + s*0.34, 1.6, 0, 7); g.arc(x + s*0.08, y + s*0.72, 1.6, 0, 7); g.stroke(); x += s*0.28; continue; } if (c === '1') { g.moveTo(x + s*0.12 + r()*3, y + r()*3); g.lineTo(x + s*0.10 + r()*4, y + s); x += s*0.34; } else { g.ellipse(x + s*0.24, y + s*0.5, s*0.20, s*0.48, r.in(-0.12, 0.12), r(), 6.6 + r()); x += s*0.60; } g.stroke(); } void digit;
        }
        g.restore();
      }
    });
  }

  // 감춰 둔 트로피 (4회차)
  const trophy = new THREE.Group(); group.add(trophy);
  {
    const b = kit.batch(), y = wd.inside.y, at = [WR.x - 0.325, y + 0.002, WR.z + 0.30];
    kit.trophy(b, 'star', { at, rot: [0.05, 0.35, -0.16] });
    const base = [SOLID.floor(y + 0.001), SOLID.box([at[0] - 0.045, y, at[2] - 0.045], [at[0] + 0.045, y + 0.10, at[2] + 0.045], 0.01), SOLID.wall('x', WR.x - WR.w/2 + 0.035, 1), SOLID.wall('z', WR.z + 0.02, 1), SOLID.wall('z', wardrobeFront - 0.045, -1)];
    b.add(kit.heap({ w: 0.46, h: 0.40, at: [at[0] - 0.02, y + 0.02, at[2] + 0.03], squeeze: 0.62, lift: 0.10, n: 18, seedNo: 91, solids: base }), 'cloth', { color: 0x7b7060 });
    trophy.add(b.build({ name: 'hidden_trophy' })); only.push([trophy, [4]]);
    interactables.push({ id: 'hidden_trophy', label: '천에 싸인 물건', type: 'clue', radius: 1.6, loops: [4], object: trophy.add(zone([at[0] - 0.12, y, at[2] - 0.12], [at[0] + 0.12, y + 0.34, at[2] + 0.12])).children.at(-1) });
  }

  /* ------------------------------------------------ 거울 */
  const mirror = createMirror(ctx, kit, { at: [-0.60, 0, -7.865], group });
  interactables.push({ id: 'mirror_uncovered', label: '거울', type: 'clue', radius: 2.2, loops: [5], object: mirror.zone, get enabled() { return mirror.open; } });
  colliders.push(box([-0.76, 0, -8.09], [-0.44, 1.45, -7.64]));

  /* ------------------------------------------------ 숨는 곳 */
  const spot = (id, type, position, exitPosition, viewDirection) => hideSpots.push({ id, type, position: new THREE.Vector3(...position), exitPosition: new THREE.Vector3(...exitPosition), viewDirection: new THREE.Vector3(...viewDirection).normalize() });
  spot('hide_jihun_wardrobe', 'wardrobe', [WR.x, 1.45, WR.z + 0.075], [-0.28, 0, -8.60], [0.10, -0.10, 1]);
  spot('hide_jihun_bed', 'bed', onBed(1.12, 0.175, -0.24), [0.20, 0, -7.58], [0.62, 0.02, -1]);
  const hideZone = (min, max) => { const m = zone(min, max); group.add(m); return m; };
  interactables.push(
    { id: 'hide_jihun_wardrobe', label: '옷장에 숨기', type: 'hide', radius: 1.4, object: hideZone([WR.x - WR.w/2, 0.45, wardrobeFront - 0.05], [WR.x + WR.w/2, 2.0, wardrobeFront + 0.03]) },
    { id: 'hide_jihun_bed', label: '침대 밑에 숨기', type: 'hide', radius: 1.7, object: hideZone([-0.75, 0.02, -7.20], [0.85, 0.34, -7.02]) },
  );

  /* ------------------------------------------------ 벽과 바닥의 낡은 자국 */
  const wear = kit.wallWear({ level: 0.85, relief: 0.75, chip: 0.45, streak: 1.9, layers: 1.35, film: 0.88, tint: [0.415, 0.345, 0.262], walls: [
    ['z', -5.7, -1, -1.3, 2.5], ['x', -1.3, 1, -9.6, -5.7, [[-8.49, -6.81, 0.76, 2.09]]], ['z', -9.6, 1, -1.3, 2.5], ['x', 2.5, -1, -9.6, -5.7, [[-9.14, -8.06, 0, 2.14]]],
  ] });
  const top = kit.wallWear({ ceiling: [-1.3, 2.5, -9.6, -5.7], level: 0.6, streak: 0.15, film: 0.62, filmTint: [0.060, 0.039, 0.021], tint: [0.11, 0.080, 0.050] });
  const floor = kit.floorWear({ x: [-1.3, 2.5], z: [-9.6, -5.7], dust: 0.35, scuff: 0.9 });
  group.add(kit.floorBoards({ x: [-1.3, 2.5], z: [-9.6, -5.7], hex: 0x62452a, rough: 0.25, vary: 0.055 }), kit.wornWood({ x: [-1.3, 2.5], z: [-9.6, -5.7], light: 0x9a7650, scratches: 80, patches: [[0.25, -8.05, 0.26, 0.10, 0.6], [0.80, -7.70, 0.30, 0.09, 0.5], [1.55, -8.05, 0.35, 0.12, 0.6], [0.40, -7.45, 0.18, 0.07, 0.3]] }), wear.mesh, top.mesh, floor.mesh);

  /* ------------------------------------------------ 빛: 책상 스탠드 하나 */
  const bulbMat = kit.keep(new THREE.MeshBasicMaterial({ color: 0xffffff })), bulb = new THREE.Mesh(kit.lathe(kit.BULB, 20), bulbMat);
  bulb.position.set(...lampHead); bulb.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(...lampAim).normalize()); group.add(bulb);
  const lamp = new THREE.PointLight(0xffe2c0, 2.6, 7.5, 1.2); lamp.castShadow = true; lamp.position.set(0.78, 1.06, -8.76); lamp.name = 'jihun_lamp';
  const fill = new THREE.PointLight(0xffe8d0, 0.55, 4.6, 1.0); fill.position.set(1.05, 1.02, -7.55); fill.name = 'jihun_fill'; // 벽과 천에서 되돌아온 빛
  const gap = new THREE.PointLight(0xffe6cc, 0, 4.6, 1.0); gap.position.set(-1.95, 1.27, -7.81); gap.name = 'jihun_gap'; gap.userData.sheen = 5; // 창 쪽에서 마루에 비치는 번들거림
  const chink = new THREE.PointLight(0xb9c8d4, 0, 0.95, 1.5); chink.position.set(WR.x + 0.06, 1.70, WR.z + WR.d - 0.10); chink.name = 'jihun_chink'; // 숨어 있을 때 살 틈으로 들어온 빛이 옷에 닿는다
  const pool = new THREE.PointLight(0xffead0, 0, 1.0, 1.4); pool.position.set(0.80, 1.05, -8.93); pool.name = 'jihun_pool'; // 갓 아래 책상에 고인 빛
  lights.push(lamp, fill, gap, pool, chink); group.add(lamp, fill, gap, pool, chink);
  const halo = haloSprite(); halo.position.copy(bulb.position).addScaledVector(new THREE.Vector3(...lampAim).normalize(), 0.03); group.add(halo);
  function haloSprite() {
    const t = kit.canvasTexture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,214,150,1)'); r.addColorStop(0.25, 'rgba(255,190,120,.32)'); r.addColorStop(1, 'rgba(255,170,90,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    const s = new THREE.Sprite(kit.keep(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.5 }))); s.scale.setScalar(0.34); s.renderOrder = 6; return s;
  }
  // 녹음기의 빨간 불
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 10, 8), kit.keep(new THREE.MeshBasicMaterial({ color: 0xff2414 }))); led.position.set(1.270 + 0.018, DK.h + 0.0432, -8.800 - 0.008); group.add(led);

  /* ------------------------------------------------ 회차와 움직임 */
  // [스탠드 세기, 색, 깜빡임, 되돌아온 빛, 벽 자국, 곰팡이, 옷장 문(왼쪽, 오른쪽), 커튼 틈의 빛]
  const STAGE = {
    1: [1.00, 0xffe2c0, 0.00, 1.00, 1.00, 0.00, [0.72, 0.02], 0.5],
    2: [0.92, 0xffddb8, 0.25, 0.90, 1.20, 0.12, [0.34, 0.02], 0.5],
    3: [0.80, 0xf8d8b0, 0.45, 0.85, 1.50, 0.35, [0.05, 0.05], 0.5],
    4: [0.72, 0xffcf9e, 0.70, 0.80, 1.80, 0.55, [1.55, 0.62], 0.5],
    5: [0.46, 0xe0d0bc, 0.90, 0.70, 2.35, 0.90, [1.10, 0.90], 0.75],
  };
  let loop = 1, stage = STAGE[1], time = 0, flick = 1, nextFlick = 4, burst = 0;
  const stops = [
    events.on('player:hide', ({ id }) => { under = id === 'hide_jihun_bed'; hidden = id === 'hide_jihun_wardrobe'; if (hidden) motion.enter(); }),
    events.on('player:unhide', () => { under = false; if (hidden) { hidden = false; motion.leave(); } }),
  ];
  let hidden = false, under = false, casts = true, solo = 1, inside = 1;

  function setLoop(n) {
    loop = Math.min(5, Math.max(1, n)); stage = STAGE[loop];
    for (const [o, loops] of only) o.visible = loops.includes(loop);
    wear.uniforms.uLevel.value = stage[4]*0.40; wear.uniforms.uMold.value = stage[5]; wear.uniforms.uStreak.value = 0.42 + 0.16*loop; floor.uniforms.uDustF.value = 0.30 + 0.12*loop;
    lamp.color.set(stage[1]); gap.intensity = stage[7]; gap.color.set(loop === 5 ? 0x9fc0d4 : 0xffe6cc);
    motion.idle = stage[6]; if (!hidden) motion.snap();
    mirror.setLoop(loop);
    lamp.shadow.needsUpdate = true;
  }

  function update(dt) {
    time += dt;
    if (!group.visible) return;
    // 접촉이 나쁜 스탠드. 점멸 줄이기를 켜면 밝기만 천천히 바뀐다
    const calm = !!state.settings.reduceFlashing;
    if ((nextFlick -= dt) <= 0) { nextFlick = 3 + Math.random()*9/(0.4 + stage[2]); burst = stage[2] > 0 ? 0.25 + Math.random()*0.5*stage[2] : 0; }
    let goal = 1; if (burst > 0) { burst -= dt; goal = calm ? 0.8 : Math.random() < 0.5 ? 0.25 : 0.95; }
    flick += (goal - flick)*Math.min(1, dt*(calm ? 3 : 30));
    const v = stage[0]*flick*(1 + 0.012*Math.sin(time*7.3) + 0.010*Math.sin(time*17.1));
    // 벽을 넘는 빛 막기: 그림자 자리를 못 얻었거나 플레이어가 방 밖에 있으면 줄인다
    casts = kit.shadowed(lamp, casts); solo += ((casts ? 1 : 0.3) - solo)*Math.min(1, dt*8); inside += ((state.player.room === 'jihun' || fill.userData.baked ? 1 : 0.5) - inside)*Math.min(1, dt*3);
    lamp.intensity = LAMP*v*solo; pool.intensity = POOL*v; fill.intensity = FILL*stage[3]*inside*(0.25 + 0.75*flick)*(hidden ? 0.5 : 1); halo.material.opacity = 0.34*v; bulbMat.color.setRGB(9.0*v, 5.6*v, 2.7*v);
    led.visible = loop < 4 || (time % 1.1) < 0.62;
    gap.intensity += (stage[7]*(under ? 0.3 : 1) - gap.intensity)*Math.min(1, dt*3); // 침대 밑에서는 마루가 눈앞이라 번들거림을 줄인다
    chink.intensity += ((hidden ? 0.055*Math.max(v, 0.6) : 0) - chink.intensity)*Math.min(1, dt*2.5);
    if (motion.update(dt)) lamp.shadow.needsUpdate = true;
    if (mirror.update(dt)) lamp.shadow.needsUpdate = true;
  }
  const LAMP = 0.88, FILL = 1.25, POOL = 0.60;

  return {
    id: 'jihun', title: TITLE, group, colliders, interactables, lights, hideSpots, setLoop, update, mirror, soon: mirror.soon, get mirrorViews() { return mirror.soon().length ? [mirror.view] : []; }, // 로딩 때 미리 그려 볼 것(core/warm.js)
    dispose() { stops.forEach((s) => s()); mirror.dispose(); kit.dispose(group); },
  };
}
