// 추리 보드 방 (목표 이미지 11). 북쪽 벽의 보드, 책상과 녹음기, 알전구.
// 돌려주는 객체에 두 가지가 더 있다: setBoardProgress(0~1) 붉은 실, setCenterPhoto(bool) 가운데 빈자리의 사진.
import { createKit } from './s3-kit.js';

const WALL = -10.3, PX = 365.7;                         // 목표 이미지에서 북쪽 벽 1m = 365.7px
const X = (px) => 4.1 + (px - 125)/PX, Y = (py) => 2.322 - (py - 88)/PX;

// [종류, x, y, 기울기(도), 가로px, 세로px]  좌표는 목표 이미지의 픽셀
const PHOTOS = [
  [526, 230, -2], [608, 223, -2, 57, 41], [672, 259, -1], [561, 276, -3], [422, 273, -3], [470, 334, -4], [522, 336, 2], [515, 395, -3, 57, 41], [423, 387, -3], [408, 449, 4],
  [496, 449, -3], [555, 468, -2], [353, 489, -2], [456, 541, -3], [679, 529, -2], [751, 228, -3, 55, 42], [763, 279, -2], [881, 227, 3], [947, 244, 4], [854, 296, -2],
  [793, 355, 3], [856, 376, -3], [939, 358, 4, 57, 42], [994, 369, -3], [888, 423, 2], [811, 451, 3], [866, 463, -2, 57, 40], [850, 524, -5], [991, 510, -1], [391, 352, -4, 32, 54],
];
const NOTES = [
  ['white', 389, 251, -2, 46, 47], ['sticky', 355, 267, -3, 36, 33], ['cream', 467, 242, -3, 43, 53], ['sticky', 612, 299, 5, 37, 33], ['cream', 463, 383, -2, 43, 56], ['lined', 359, 415, -4, 43, 51],
  ['cream', 381, 525, -1, 40, 50], ['sticky', 414, 543, -2, 33, 31], ['white', 483, 521, -4, 47, 47], ['card', 542, 541, -2, 66, 44], ['cream', 601, 521, 1, 40, 54], ['scrap', 632, 476, 3, 40, 26],
  ['sticky', 906, 268, 2, 36, 33], ['cream', 999, 288, -2, 43, 51], ['white', 957, 301, -5, 33, 37], ['lined', 820, 391, -3, 33, 34], ['time', 934, 397, -2, 37, 33], ['card', 984, 452, 5, 67, 46],
  ['lined', 921, 474, 2, 40, 50], ['cream', 807, 546, 1, 43, 56], ['sticky', 880, 538, 6, 37, 36], ['white', 934, 551, 1, 43, 51],
];
const TAPES = [[374, 344, 6, 0x4d4b42, 374, 296], [641, 553, -10, 0x8b8471, 643, 530], [843, 282, -8, 0x9a927c, 835, 224], [756, 506, 5, 0x5b564b, 751, 484]];
const PINS = {
  A: [525, 208], B: [391, 231], C: [466, 221], D: [374, 296], E: [521, 313], F: [629, 339], G: [597, 319], H: [601, 368], I: [524, 383], J: [615, 406], K: [629, 424], L: [421, 329], M: [466, 357], N: [407, 428],
  O: [398, 507], P: [459, 524], Q: [543, 523], R: [349, 471], S: [652, 320], T: [746, 223], U: [710, 247], V: [835, 224], W: [763, 258], X: [721, 333], Y: [724, 363], Z: [739, 393], a: [738, 404], b: [717, 419],
  c: [694, 451], d: [946, 221], e: [991, 267], f: [794, 336], g: [937, 349], h: [917, 282], i: [987, 433], j: [908, 443], k: [794, 459], l: [751, 484], m: [808, 524], n: [857, 503], o: [934, 528], p: [643, 530], q: [511, 373],
};
// 바깥에서 가운데로 모여드는 순서. 진행도에 따라 앞에서부터 이어진다.
const STRINGS = 'BE CG DM RN LN AE DE OP ON Vh dY hg gi eZ io ij jo VT AU TW NQ OJ Eq NI ER2 NJ GF AF EF EF2 EH IH IJ QK Ql TE TS TX VX fg ga ag2 ja ao an kb bl cm cp lg lk'.split(' ');

export function createRoom(ctx) {
  const { THREE, materials, events, state } = ctx;
  const kit = createKit(ctx, { seed: 11 }), { rbox, lathe, cyl, ball, bend, curve, pipe, sheet, rnd, ran } = kit;
  const group = new THREE.Group(); group.name = 'room_board';
  const colliders = [], interactables = [], lights = [], hideSpots = [];
  const deg = Math.PI/180, sub = (name, parent = group) => { const g = new THREE.Group(); g.name = name; parent.add(g); return g; };

  /* ------------------------------------------------------------ 그림판 한 장에 사진과 종이를 모두 그린다 */
  const CELLS = 8, atlasSize = kit.low ? 1024 : ctx.quality === 'high' ? 2048 : 1536, cell = (k) => [k % CELLS, Math.floor(k/CELLS)];
  const uvOf = (k) => { const [i, j] = cell(k), e = 0.004; return [i/CELLS + e/8, 1 - (j + 1)/CELLS + e/8, (i + 1)/CELLS - e/8, 1 - j/CELLS - e/8]; };
  const KIND = { white: [34, 35, 36], cream: [37, 38, 39, 40], lined: [41, 42], card: [43, 44], sticky: [45, 47], time: [46], scrap: [48], tape: [49, 50], sheet: [51, 52], cover: [53], memo: [54], news: [55, 56], me: [57], mark: [58] };
  const atlas = kit.canvas(atlasSize, atlasSize, (g) => {
    const S = atlasSize/CELLS, tiny = document.createElement('canvas'), mid = document.createElement('canvas'); tiny.width = tiny.height = 20; mid.width = mid.height = 72;
    const t = tiny.getContext('2d'), md = mid.getContext('2d');
    const rgb = (c, a = 1) => `rgba(${c.map((x) => Math.max(0, x | 0)).join(',')},${a})`;
    const into = (k, fn) => { const [i, j] = cell(k); g.save(); g.translate(i*S, j*S); g.scale(S, S); g.beginPath(); g.rect(0, 0, 1, 1); g.clip(); fn(); g.restore(); };
    const blot = (n, col, a, r0, r1) => { for (let k = 0; k < n; k++) { const x = rnd(), y = rnd(), r = ran(r0, r1), q = g.createRadialGradient(x, y, r*0.1, x, y, r); q.addColorStop(0, rgb(col, a)); q.addColorStop(0.75, rgb(col, a*0.8)); q.addColorStop(0.9, rgb(col, a*1.3)); q.addColorStop(1, rgb(col, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r*2, r*2); } };
    const crease = (n, a = 0.10) => { for (let k = 0; k < n; k++) { let x = rnd(), y = rnd(), th = rnd()*6.28; g.lineWidth = 0.006; for (const [o, c] of [[0, `rgba(70,55,35,${a})`], [0.006, `rgba(255,250,235,${a})`]]) { g.strokeStyle = c; g.beginPath(); g.moveTo(x + o, y + o); let px = x, py = y, q = th; for (let i = 0; i < 5; i++) { q += (rnd() - 0.5)*0.9; px += Math.cos(q)*0.12; py += Math.sin(q)*0.12; g.lineTo(px + o, py + o); } g.stroke(); } } };
    const scrawl = (y0, y1, dy, x0 = 0.12, x1 = 0.88, col = 'rgba(48,42,38,.72)', w = 0.009) => { // 읽히지 않는 손글씨
      g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
      for (let y = y0; y < y1; y += dy) { let x = x0; const end = ran(x0 + (x1 - x0)*0.45, x1); while (x < end) { const word = ran(0.05, 0.15), e = Math.min(end, x + word); g.beginPath(); g.moveTo(x, y); for (; x < e; x += 0.012) g.lineTo(x, y + (rnd() - 0.5)*dy*0.62); g.stroke(); x += 0.028; } }
    };
    const paper = (c0, c1, st = 5) => { const q = g.createLinearGradient(0, 0, ran(0.3, 1), 1); q.addColorStop(0, rgb(c0)); q.addColorStop(1, rgb(c1)); g.fillStyle = q; g.fillRect(0, 0, 1, 1); blot(st, [120, 88, 48], 0.10, 0.10, 0.42); blot(8, [90, 66, 40], 0.10, 0.01, 0.05); const e = g.createLinearGradient(0, 0, 0, 1); e.addColorStop(0, 'rgba(90,66,36,.16)'); e.addColorStop(0.12, 'rgba(0,0,0,0)'); e.addColorStop(0.9, 'rgba(0,0,0,0)'); e.addColorStop(1, 'rgba(90,66,36,.22)'); g.fillStyle = e; g.fillRect(0, 0, 1, 1); };
    // 흐려서 알아볼 수 없는 사진. 작게 그려 키운다.
    const blurred = (kind) => {
      const pal = [[146, 116, 92], [104, 84, 68], [172, 152, 126], [84, 70, 58], [80, 71, 56], [178, 140, 108], [30, 25, 22], [204, 184, 156], [24, 20, 18]], any = () => pal[Math.floor(rnd()*pal.length)];
      const brown = (l) => [l*1.16, l*0.95, l*0.78]; t.fillStyle = rgb(brown(ran(38, 74))); t.fillRect(0, 0, 20, 20);
      const el = (x, y, rx, ry, c, a = 1) => { t.fillStyle = rgb(c, a); t.beginPath(); t.ellipse(x, y, rx, ry, (rnd() - 0.5)*0.9, 0, 7); t.fill(); };
      if (kind === 'light') { const q = t.createLinearGradient(0, 0, rnd()*20, 20); q.addColorStop(0, rgb([150, 134, 112])); q.addColorStop(1, rgb([62, 50, 42])); t.fillStyle = q; t.fillRect(0, 0, 20, 20); }
      for (let k = 0; k < 6; k++) { t.fillStyle = rgb(any(), ran(0.2, 0.5)); t.fillRect(rnd()*20 - 3, rnd()*20 - 3, ran(2, 11), ran(2, 14)); } // 문, 가구처럼 보이는 덩어리
      for (let k = 0; k < 9; k++) el(rnd()*20, rnd()*20, ran(1.6, 5.5), ran(2, 6.5), any(), ran(0.22, 0.62));
      if (kind === 'person') { // 얼굴이 화면을 채우는 흐린 인물. 긴 머리, 어깨, 옆으로 번진 흔들림
        const x = ran(8, 12), y = ran(7.5, 10), z = ran(0.85, 1.35), sk = rnd() < 0.5 ? [172, 144, 118] : [150, 122, 100], hr = rnd() < 0.5 ? [44, 35, 29] : [66, 52, 42]; if (rnd() < 0.6) { t.fillStyle = 'rgba(168,152,126,.55)'; t.fillRect(0, 0, 20, 20); }
        el(x, y + 11*z, 7.5*z, 6*z, brown(ran(30, 80)), 0.9); el(x, y + 1.5, 5.4*z, 7.6*z, hr, 0.62); el(x + 0.3, y + 7, 5.0*z, 6*z, hr, 0.5); el(x + ran(-0.6, 0.6), y + 1.0, 3.5*z, 5.0*z, sk, 0.82); el(x + ran(-1.5, 1.5), y - 4*z, 3.6*z, 1.8*z, hr, 0.5);
        t.fillStyle = rgb(hr, 0.26); t.fillRect(x - 2.2*z, y - 0.4, 4.4*z, 1.0); el(x, y + 2.8*z, 1.1, 0.6, [96, 62, 52], 0.4); if (rnd() < 0.4) el(x + ran(3, 6), y + ran(0, 6), 1.6, 5, any(), 0.6); }
      if (kind === 'me') { t.fillStyle = '#4b443b'; t.fillRect(0, 0, 20, 20); el(10, 18.5, 7, 5.5, [38, 36, 38]); el(10, 9, 3.4, 4.4, [30, 23, 20]); el(10, 9.9, 2.6, 3.5, [150, 112, 92]); el(10, 10.4, 1.9, 0.8, [92, 66, 56], 0.6); }
      md.imageSmoothingEnabled = true; md.imageSmoothingQuality = 'high'; md.drawImage(tiny, 0, 0, 72, 72); { const dx = ran(-7, 7), dy = ran(-5, 5); for (let i = 1; i <= 3; i++) { md.globalAlpha = 0.34; md.drawImage(tiny, dx*i/3 - 4, dy*i/3 - 4, 80, 80); } md.globalAlpha = 1; } g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    };
    const polaroid = (k, kind, wide) => into(k, () => {
      const v = ran(0, 14); g.fillStyle = rgb([206 - v, 199 - v, 182 - v*1.3]); g.fillRect(0, 0, 1, 1); blot(4, [120, 92, 56], 0.12, 0.08, 0.3); blurred(kind);
      const [x, y, w, h] = wide ? [0.045, 0.07, 0.91, 0.78] : [0.07, 0.06, 0.86, 0.73]; g.drawImage(mid, 1, 1, 70, 70, x, y, w, h);
      const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, 'rgba(255,240,215,.10)'); q.addColorStop(0.5, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.35)'); g.fillStyle = q; g.fillRect(x, y, w, h);
      g.strokeStyle = 'rgba(30,22,16,.6)'; g.lineWidth = 0.006; g.strokeRect(x, y, w, h);
      if (rnd() < 0.35) scrawl(0.88, 0.93, 0.06, 0.15, 0.6, 'rgba(60,46,40,.5)', 0.007);
    });
    for (let k = 0; k < 26; k++) polaroid(k, ['person', 'blob', 'light', 'blob', 'person', 'blob', 'blob'][k % 7], false);
    for (let k = 26; k < 34; k++) polaroid(k, ['person', 'blob', 'light', 'blob'][k % 4], true);
    polaroid(KIND.me[0], 'me', false);
    for (const k of KIND.white) into(k, () => { paper([186, 179, 162], [160, 150, 130], 3); crease(7, 0.13); if (k !== 34) scrawl(0.18, 0.8, 0.10, 0.12, 0.88, 'rgba(70,60,50,.20)'); });
    for (const k of KIND.cream) into(k, () => { paper([190, 178, 150], [168, 152, 120]); crease(4, 0.12); if (k % 2) scrawl(0.2, 0.7, 0.10, 0.14, 0.80, 'rgba(90,72,52,.13)', 0.007); });
    for (const k of KIND.lined) into(k, () => { paper([186, 170, 134], [166, 146, 108]); g.strokeStyle = 'rgba(96,84,74,.45)'; g.lineWidth = 0.006; for (let y = 0.2; y < 0.95; y += 0.075) { g.beginPath(); g.moveTo(0.04, y); g.lineTo(0.96, y + 0.004); g.stroke(); } scrawl(0.19, 0.6, 0.075, 0.08, 0.92, 'rgba(60,46,38,.30)', 0.007); });
    for (const k of KIND.card) into(k, () => { paper([200, 194, 178], [178, 170, 150], 2); g.strokeStyle = 'rgba(92,92,100,.55)'; g.lineWidth = 0.007; for (let y = 0.22; y < 0.96; y += 0.082) { g.beginPath(); g.moveTo(0, y); g.lineTo(1, y); g.stroke(); } g.strokeStyle = 'rgba(170,70,58,.6)'; g.beginPath(); g.moveTo(0.15, 0); g.lineTo(0.15, 1); g.stroke(); if (k === 44) scrawl(0.21, 0.7, 0.164, 0.18, 0.9, 'rgba(48,42,48,.7)', 0.008); });
    for (const k of [...KIND.sticky, 46]) into(k, () => { paper([206, 188, 116], [188, 166, 94], 2); const q = g.createLinearGradient(0, 0, 0, 0.3); q.addColorStop(0, 'rgba(120,92,30,.28)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, 1, 0.3); if (k === 46) { g.fillStyle = 'rgba(62,48,34,.5)'; g.font = '500 0.24px "Nanum Pen Script","Apple SD Gothic Neo","Noto Sans KR",sans-serif'; g.save(); g.translate(0.12, 0.62); g.rotate(-0.06); g.fillText('10:10', 0, 0); g.restore(); } if (k === 47) scrawl(0.35, 0.6, 0.16, 0.14, 0.7, 'rgba(90,70,44,.32)', 0.010); });
    into(KIND.scrap[0], () => { paper([180, 168, 142], [158, 144, 114]); crease(5, 0.16); });
    for (const k of KIND.tape) into(k, () => { // 카세트 앞면
      const lite = k === 50; g.fillStyle = lite ? '#79746a' : '#45433d'; g.fillRect(0, 0, 1, 1); g.fillStyle = lite ? '#9a907a' : '#857a62'; g.fillRect(0.06, 0.10, 0.88, 0.17); g.fillRect(0.06, 0.60, 0.88, 0.13); g.fillStyle = '#2a2824'; g.fillRect(0.06, 0.27, 0.88, 0.33);
      g.fillStyle = '#151412'; g.fillRect(0.36, 0.35, 0.28, 0.18); for (const x of [0.27, 0.73]) { g.fillStyle = '#bdb29a'; g.beginPath(); g.ellipse(x, 0.44, 0.072, 0.112, 0, 0, 7); g.fill(); g.fillStyle = '#141310'; g.beginPath(); g.ellipse(x, 0.44, 0.050, 0.078, 0, 0, 7); g.fill(); g.strokeStyle = '#bdb29a'; g.lineWidth = 0.012; for (let a = 0; a < 6.2; a += 1.047) { g.beginPath(); g.moveTo(x + Math.cos(a)*0.05, 0.44 + Math.sin(a)*0.078); g.lineTo(x + Math.cos(a)*0.03, 0.44 + Math.sin(a)*0.047); g.stroke(); } }
      scrawl(0.18, 0.21, 0.1, 0.12, 0.8, 'rgba(50,38,26,.7)', 0.011); g.fillStyle = 'rgba(20,18,14,.35)'; g.fillRect(0.2, 0.80, 0.6, 0.012); blot(6, [60, 42, 24], 0.22, 0.03, 0.2); });
    for (const k of KIND.sheet) into(k, () => { paper([208, 202, 186], [190, 182, 160], 3); crease(2, 0.08); scrawl(0.10, 0.92, 0.042, 0.10, 0.92, 'rgba(56,48,42,.36)', 0.005); });
    into(KIND.cover[0], () => { paper([182, 168, 138], [158, 140, 106], 4); g.fillStyle = '#3a3229'; g.fillRect(0, 0, 0.10, 1); blot(5, [80, 56, 30], 0.2, 0.05, 0.25); crease(4, 0.2); });
    into(KIND.memo[0], () => { paper([206, 198, 176], [188, 176, 146], 3); g.fillStyle = 'rgba(40,36,34,.88)'; g.font = '700 0.085px "Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif'; g.fillText('수사 메모', 0.10, 0.13); g.strokeStyle = 'rgba(40,36,34,.7)'; g.lineWidth = 0.005; g.strokeRect(0.08, 0.17, 0.84, 0.75); for (const y of [0.25, 0.33]) { g.beginPath(); g.moveTo(0.08, y); g.lineTo(0.92, y); g.stroke(); } g.beginPath(); g.moveTo(0.30, 0.17); g.lineTo(0.30, 0.33); g.stroke(); scrawl(0.215, 0.32, 0.08, 0.33, 0.88, 'rgba(44,40,40,.8)', 0.006); scrawl(0.40, 0.88, 0.055, 0.12, 0.89, 'rgba(44,40,40,.75)', 0.006); g.strokeStyle = 'rgba(158,44,34,.75)'; g.lineWidth = 0.011; g.save(); g.translate(0.75, 0.80); g.rotate(-0.25); g.strokeRect(-0.13, -0.055, 0.26, 0.11); g.fillStyle = 'rgba(158,44,34,.75)'; g.font = '700 0.07px "Apple SD Gothic Neo","Noto Sans KR",sans-serif'; g.fillText('비공개', -0.105, 0.028); g.restore(); });
    for (const k of KIND.news) into(k, () => { paper([168, 156, 128], [146, 130, 98], 7); g.fillStyle = 'rgba(46,40,34,.7)'; for (let c = 0; c < 4; c++) for (let y = 0.24; y < 0.96; y += 0.017) if (rnd() > 0.06) g.fillRect(0.05 + c*0.235, y, 0.20*(rnd() > 0.85 ? 0.6 : 1), 0.008); g.fillRect(0.05, 0.05, 0.7, 0.055); g.fillRect(0.05, 0.13, 0.5, 0.03); g.fillStyle = 'rgba(70,62,54,.85)'; g.fillRect(0.52, 0.32, 0.43, 0.26); crease(6, 0.16); });
    into(59, () => { g.fillStyle = '#bdb7a4'; g.fillRect(0, 0, 1, 1); for (let k = 0; k < 17; k++) { const y = 0.045 + k*0.055; g.fillStyle = '#2b2721'; g.fillRect(0.04, y, 0.92, 0.024); g.fillStyle = '#d8d2be'; g.fillRect(0.04, y + 0.026, 0.92, 0.008); } blot(5, [70, 54, 34], 0.16, 0.08, 0.3); });
    into(KIND.mark[0], () => { paper([172, 152, 112], [150, 128, 90], 4); }); // 사진이 있던 자리
  });
  const paperMat = kit.patch(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.9, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), { color: 'diffuseColor.rgb *= 0.86 + 0.22*k2.g; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.50, 0.34), smoothstep(0.55, 0.85, k1.r*0.5 + k3.b*0.5 + uAge*0.12)*0.5);', bump: false });
  const photoMat = kit.patch(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.42, side: THREE.DoubleSide, shadowSide: THREE.DoubleSide }), { color: 'diffuseColor.rgb *= 0.88 + 0.18*k2.g;', rough: 'roughnessFactor += 0.25*k3.r;', bump: false });
  kit.own.push(paperMat, photoMat);
  const pick = (kind) => KIND[kind][Math.floor(rnd()*KIND[kind].length)];

  /* ------------------------------------------------------------ 재질 */
  const wood = kit.wood(0x7a5d3c, { roughness: 0.44, streak: 0.46, extra: '{ float sc = texture2D(uKNoise, ku*vec2(3.1, 71.0)).g*0.62 + k3.r*0.38; diffuseColor.rgb *= 1.0 + 0.85*smoothstep(0.66, 0.78, sc); }', grime: 0.6, grimeColor: 0x7a5434, chip: { color: 0x8a6a46, amount: 0.16, edge: 0.22, rough: 0.85 } });
  const woodOld = kit.wood(0x63493a, { roughness: 0.6, streak: 0.7, grime: 0.4, chip: { color: 0x7d6344, amount: 0.18, edge: 0.18 } });
  const cream = kit.aged('plastic', { color: 0xe4e4e0, grime: 0.22, roughness: 0.95, chip: { color: 0x4a4034, amount: 0.05, edge: 0.18 } });
  const dark = kit.aged('plastic', { color: 0x1c1a18, roughness: 0.8, grime: 0.2 });
  const steel = kit.aged('metal', { grime: 0.4, roughness: 0.9 });
  const cardboard = kit.aged('paper', { color: 0xb08a5c, grime: 0.6, low: 0.4 });
  const pinMat = kit.aged(null, { color: 0x6e563f, roughness: 0.42, metalness: 0.4, grime: 0.6, grimeColor: 0x8a5a38 });
  const cable = kit.aged('rubber', { color: 0xffffff, grime: 0.1 });
  const thread = kit.patch(new THREE.MeshStandardMaterial({ color: 0x90241c, roughness: 0.85 }), { color: 'diffuseColor.rgb *= 0.80 + 0.34*(0.5 + 0.5*sin(vThreadU*2600.0 + vThreadV*900.0)); diffuseColor.rgb *= 0.80 + 0.3*k3.r;', head: 'varying float vThreadU, vThreadV;', vhead: 'varying float vThreadU, vThreadV;', vbody: 'vThreadU = uv.x; vThreadV = uv.y;', bump: false });
  kit.own.push(thread);

  /* ------------------------------------------------------------ 벽: 보드 자리는 코르크처럼 거칠고 누렇다 */
  const stained = /* glsl */`
    { vec2 bp = vec2(kp.x - 5.615, kp.y - 1.500); float ed = k2.g*0.45 + k3.r*0.33 + k4.b*0.22;
      float inside = 1.0 - smoothstep(-0.06, 0.05, max(abs(bp.x) - 0.86, abs(bp.y) - 0.43) + (ed - 0.5)*0.42);
      float mid = exp(-dot(bp*vec2(2.7, 1.9), bp*vec2(2.7, 1.9)));
      vec3 cork = diffuseColor.rgb*vec3(0.88, 0.735, 0.545)*(0.80 + 0.40*k4.r); vec2 gc = floor(ku*310.0), gd = floor(mat2(0.8, 0.6, -0.6, 0.8)*ku*170.0); float gz = fract(sin(dot(gc, vec2(12.9898, 78.233)))*43758.5453)*0.5 + fract(sin(dot(gd, vec2(39.346, 11.135)))*24634.6345)*0.5; cork *= mix(1.0, 0.54 + 0.94*gz, 1.0 - smoothstep(0.0025, 0.0060, fwidth(ku.x) + fwidth(ku.y))); cork = mix(cork, diffuseColor.rgb*vec3(0.98, 0.955, 0.90), clamp(mid*1.3 - 0.16 + (k2.b - 0.5)*0.8, 0.0, 1.0));
      cork *= 1.0 - 0.08*smoothstep(0.60, 0.74, k4.g*0.55 + k3.a*0.45)*(1.0 - 0.6*mid);
      diffuseColor.rgb = mix(diffuseColor.rgb, cork, inside*0.9); kH += inside*0.0010 + inside*k4.r*0.0008; vec2 up = (kp.xy - vec2(5.605, 2.10))*vec2(1.1, 2.0); diffuseColor.rgb *= 1.0 + 0.12*exp(-dot(up, up)); diffuseColor.rgb *= 1.0 - 0.10*mid; diffuseColor.rgb *= mix(vec3(1.0, 1.02, 1.07), vec3(0.94, 0.84, 0.70), smoothstep(0.45, 1.55, length(kp.xy - vec2(5.6, 1.75))));
      // 보드 자리에 겹쳐 붙은 묵은 종이의 찢긴 아랫단: 밝은 단면과 그 밑의 그늘
      float eb = kp.y - ${Y(546).toFixed(4)} - (k2.g - 0.5)*0.060 - (k3.r - 0.5)*0.022 - (k4.r - 0.5)*0.010, ew = (1.0 - smoothstep(0.80, 0.98, abs(bp.x + 0.02) + (k2.r - 0.5)*0.2))*(0.55 + 0.45*smoothstep(0.34, 0.50, k3.b*0.6 + k2.a*0.4));
      diffuseColor.rgb *= 1.0 + 0.34*ew*exp(-abs(eb - 0.005)/0.0045); diffuseColor.rgb *= 1.0 - 0.18*ew*smoothstep(0.0, 0.004, eb)*(1.0 - smoothstep(0.02, 0.09, eb)); if (eb < 0.0) diffuseColor.rgb *= 1.0 - 0.72*ew*exp(eb/0.016); }
    ${[[313, 84, 330, 1], [313, 560, 760, 0.9], [232, 150, 340, 0.55], [232, 470, 600, 0.35], [1093, 84, 480, 0.55], [1096, 540, 700, 0.9], [700, 186, 236, 0.4], [418, 80, 190, 0.35], [962, 110, 220, 0.35], [1183, 330, 760, 0.35]].map(([a, y0, y1, k]) => `{ float d = kp.x - ${X(a).toFixed(4)} + (texture2D(uKNoise, vec2(${(a*0.0137).toFixed(3)}, ku.y*1.3)).r - 0.5)*0.022 + (k4.g - 0.5)*0.004, on = smoothstep(${(Y(y1) - 0.02).toFixed(3)}, ${(Y(y1) + 0.05).toFixed(3)}, kp.y)*(1.0 - smoothstep(${(Y(y0) - 0.05).toFixed(3)}, ${(Y(y0) + 0.02).toFixed(3)}, kp.y))*${k.toFixed(2)}*(0.55 + 0.9*k3.r); // 벽지 이음매가 들뜬 선
      diffuseColor.rgb *= 1.0 - 0.62*on*(1.0 - smoothstep(0.0006, 0.0038, abs(d))); diffuseColor.rgb *= 1.0 + 0.24*on*exp(-abs(d - 0.0065)/0.004); diffuseColor.rgb *= 1.0 - 0.16*on*exp(-abs(d + 0.012)/0.010); }`).join('\n    ')}`;
  // 찢겨 속이 드러난 자리 [가로, 세로, 반폭, 반높이] (목표 이미지의 화소)
  const TEARS = [[288, 108, 40, 26], [303, 158, 13, 46], [378, 100, 42, 16], [352, 128, 16, 22], [878, 104, 48, 20], [900, 128, 14, 18], [284, 728, 46, 26], [300, 694, 14, 30], [166, 636, 34, 14], [1090, 590, 12, 54], [770, 86, 34, 7]];
  const torn = /* glsl */`{ float td = 9.0; ${TEARS.map(([a, c, r, h]) => `td = min(td, length((kp.xy - vec2(${X(a).toFixed(4)}, ${Y(c).toFixed(4)}))/vec2(${(r/PX).toFixed(4)}, ${(h/PX).toFixed(4)})));`).join(' ')}
      td += (k2.r - 0.5)*1.5 + (k3.g - 0.5)*0.6 + (k4.b - 0.5)*0.14; float hole = 1.0 - smoothstep(0.970, 1.020, td), rim = smoothstep(1.16, 1.03, td)*(1.0 - hole);
      diffuseColor.rgb *= 1.0 + 0.24*rim; vec3 under = diffuseColor.rgb*mix(vec3(0.86, 0.76, 0.60), vec3(1.14, 1.04, 0.86), smoothstep(0.42, 0.58, k2.a*0.6 + k3.r*0.4))*(0.78 + 0.44*k4.g);
      diffuseColor.rgb = mix(diffuseColor.rgb, under, hole); diffuseColor.rgb *= 1.0 - 0.42*smoothstep(0.88, 1.0, td)*hole; }`;
  const TINT = 0x9a9483;
  const wallN = kit.wallMaterial({ tint: TINT, torn: 0.42, mold: 0.45, flake: 0.45, flakeK: 0.62, extra: stained + torn }), wallE = kit.wallMaterial({ tint: 0x9f8c72, torn: 0.35, mold: 0.55, flake: 0.3, flakeK: 0.55 });
  const walls = kit.batch(), y = [0.07, 2.328], eps = 0.004;
  walls.add(wallN, kit.wallPanel({ axis: 'z', at: WALL + eps, n: 1, u: [4.1, 7.1], y }));
  walls.add(wallE, kit.wallPanel({ axis: 'z', at: -7.9 - eps, n: -1, u: [4.1, 7.1], y }));
  walls.add(wallE, kit.wallPanel({ axis: 'x', at: 7.1 - eps, n: -1, u: [-10.3, -7.9], y }));
  walls.add(wallE, kit.wallPanel({ axis: 'x', at: 4.1 + eps, n: 1, u: [-10.3, -7.9], y, holes: [[-9.56, 0, -8.64, 2.06]] }));
  { // 몰딩은 목표 이미지처럼 가늘다. 골격의 두꺼운 몰딩은 천장을 2.3 cm 내려 덮는다
    const T = 2.377, HP = Math.PI/2, prof = [[0, 2.322], [0.012, 2.322], [0.015, 2.328], [0.013, 2.332], [0.028, 2.340], [0.034, 2.352], [0.050, 2.358], [0.062, 2.362], [0.064, T]], n = -10.3, s = -7.9, w = 4.1, e = 7.1;
    const crown = kit.wood(0x776148, { roughness: 0.70, streak: 0.16, grime: 0.30, extra: '{ float cy = kp.y; for (int i = 0; i < 4; i++) { float ly = i == 0 ? 2.3300 : i == 1 ? 2.3410 : i == 2 ? 2.3535 : 2.3625; diffuseColor.rgb *= 1.0 - 0.42*exp(-abs(cy - ly)/0.0012); diffuseColor.rgb *= 1.0 + 0.22*exp(-abs(cy - ly - 0.0030)/0.0014); } }' });
    walls.add(crown, kit.mould(prof, w, e, n)); walls.add(crown, kit.mould(prof, n, s, 0), { p: [e, 0, 0], r: [0, -HP, 0] }); walls.add(crown, kit.mould(prof, -e, -w, 0), { p: [0, 0, s], r: [0, Math.PI, 0] }); walls.add(crown, kit.mould(prof, -s, -n, 0), { p: [w, 0, 0], r: [0, HP, 0] });
    const ceil = kit.wallMaterial({ tint: 0x9a917c, torn: 0, mold: 0.0, stain: 0.6, flake: 0.3, flakeK: 0.6, extra: 'diffuseColor.rgb *= 1.32; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.13, 0.095), smoothstep(0.60, 0.72, k2.r*0.5 + k3.g*0.3 + k4.b*0.2)*0.35);' });
    walls.add(ceil, sheet(e - w, s - n, { nx: 1, ny: 1 }), { p: [(e + w)/2, T, (s + n)/2], r: [HP, 0, 0] });
  }
  walls.build(group, { cast: false, name: 'board_walls' });
  { // 말려 일어난 벽지 (목표 이미지의 자리)
    const b = kit.batch(), strip = kit.aged(null, { color: 0xa79b80, roughness: 0.92, side: THREE.DoubleSide, grime: 0.7 });
    for (const [px, py, w, h, dir, turn] of [[314, 160, 0.034, 0.27, 1, 2.6], [905, 118, 0.070, 0.13, -1, 2.2], [345, 108, 0.060, 0.09, 1, 1.8], [1096, 200, 0.030, 0.32, 1, 2.0], [1093, 560, 0.034, 0.26, -1, 2.3], [309, 690, 0.034, 0.19, -1, 2.6]]) b.add(strip, kit.peel(w, h, { dir, curl: turn }), { p: [X(px), Y(py), WALL + 0.005] });
    b.build(group, { name: 'peels' });
  }

  /* ------------------------------------------------------------ 보드 */
  const LAMP = [5.605, 1.885, -9.45];
  const board = sub('board'), shades = kit.batch(); let layer = 0;
  const curl = (a, b, c, d) => (u, v) => { const s = (t) => t*t; return a*s(1 - u)*s(1 - v) + b*s(u)*s(1 - v) + c*s(1 - u)*s(v) + d*s(u)*s(v) + 0.002*Math.sin(u*3.1); }; // 네 귀퉁이가 들뜬 정도
  function paperAt(b, kind, px, py, rot, w, h, lift = 1, k = null) {
    const photo = kind === 'photo', mat = photo ? photoMat : paperMat, id = k ?? pick(kind), W = w/PX, H = h/PX, z = 0.007 + (layer++ % 9)*0.0009;
    const jag = kind === 'scrap' ? (u, v) => (u === 0 || u === 1 || v === 0 || v === 1 ? [ran(-0.006, 0.006), ran(-0.006, 0.006)] : [0, 0]) : null;
    const e = [ran(0.004, 0.013)*lift, ran(0.004, 0.013)*lift, ran(0.001, 0.004)*lift, ran(0.001, 0.004)*lift], co = Math.cos(rot*deg), si = Math.sin(rot*deg);
    b.add(mat, sheet(W, H, { nx: 5, ny: 5, shape: curl(...e), uvRect: uvOf(id), cut: jag }), { p: [X(px), Y(py), WALL + z], r: [0, 0, rot*deg], cast: false });
    const corner = [[-1, -1, 0], [1, -1, 1], [1, 1, 3], [-1, 1, 2]].map(([u, v, k]) => [X(px) + (u*W*co - v*H*si)/2, Y(py) + (u*W*si + v*H*co)/2, WALL + z + 0.008 + e[k]*2.6]);
    shades.add(kit.shadowMaterial(), kit.castQuad(corner, LAMP, WALL + z - 0.0008, { soft: 0.006 + 0.005*lift, alpha: 0.70 }));
  }
  const pinGeo = (() => { const g = lathe([[0.0004, 0], [0.0011, 0.004], [0.0011, 0.013], [0.0064, 0.0135], [0.0044, 0.016], [0.0044, 0.021], [0.0078, 0.0225], [0.0080, 0.0250], [0.0050, 0.0275], [0.0004, 0.0280]], { seg: 10 }); g.rotateX(Math.PI/2); return g; })();
  const pinShade = (px, py) => { const x = X(px), y = Y(py), dx = x - LAMP[0], dy = y - LAMP[1], l = Math.hypot(dx, dy) || 1, nx = -dy/l, ny = dx/l, q = (r, z, s) => [x + nx*r*s, y + ny*r*s, WALL + z]; shades.add(kit.shadowMaterial(), kit.castQuad([q(0.0016, 0.005, -1), q(0.0062, 0.031, -1), q(0.0062, 0.031, 1), q(0.0016, 0.005, 1)], LAMP, WALL + 0.004, { soft: 0.0030, alpha: 0.62, draw: WALL + 0.0172 })); };
  const pinAt = (b, px, py, tilt = 0.25) => (pinShade(px, py), b).add(pinMat, pinGeo, { p: [X(px), Y(py), WALL + 0.004], r: [ran(-tilt, tilt), ran(-tilt, tilt), 0], c: ran(0.6, 1.25) });
  {
    const b = kit.batch(); let wide = 26, tall = 0;
    PHOTOS.forEach(([px, py, rot, w = 42.5, h = 49]) => { const isWide = w > h; paperAt(b, 'photo', px, py, rot, w, h, 0.9, isWide ? 26 + (wide++ % 8) : tall++ % 26); if (rnd() < 0.75) pinAt(b, px + ran(-3, 3), py - h*0.44, 0.15); });
    NOTES.forEach(([kind, px, py, rot, w, h]) => { paperAt(b, kind, px, py, rot, w, h, kind === 'sticky' ? 1.5 : 1.2); if (kind !== 'sticky' && rnd() < 0.8) pinAt(b, px + ran(-4, 4), py - h*0.42, 0.2); });
    // 가운데 빈자리에 남은 테이프 조각, 뜯긴 종이, 빈 핀
    for (const [px, py, rot, w, h] of [[607, 378, 4, 8, 39], [704, 381, 17, 39, 12], [690, 437, 20, 28, 20], [716, 370, -78, 30, 9], [735, 349, 85, 34, 9], [698, 296, -6, 34, 9], [705, 480, 30, 22, 14], [646, 470, 10, 14, 24], [660, 330, 40, 12, 10], [715, 318, -4, 30, 8]]) paperAt(b, 'scrap', px, py, rot, w, h, 0.35);
    for (const [px, py] of [[703, 352], [667, 440], [698, 327], [676, 333]]) pinAt(b, px, py, 0.4);
    for (const [px, py] of Object.values(PINS)) pinAt(b, px, py, 0.18);
    // 카세트: 몸통, 앞면 그림, 아래쪽 도톰한 부분
    for (const [px, py, rot, col, hx, hy] of TAPES) {
      const w = 0.126, h = 0.082, lite = col > 0x800000;
      b.at({ p: [X(px), Y(py), WALL + 0.028], r: [0.10, 0, rot*deg] }, () => {
        b.add(cream, rbox(w, h, 0.013, { r: 0.003 }), { c: lite ? 0.62 : 0.26 });
        b.add(photoMat, sheet(w*0.95, h*0.93, { nx: 1, ny: 1, uvRect: uvOf(lite ? 50 : 49) }), { p: [0, 0, 0.0069] });
        b.add(cream, rbox(w*0.60, h*0.16, 0.004, { r: 0.0015, s: 1 }), { p: [0, -h*0.41, 0.0075], c: lite ? 0.66 : 0.28 });
        for (const x of [-0.029, 0.029]) b.add(cream, lathe([[0.0050, 0], [0.0074, 0], [0.0074, 0.0014], [0.0050, 0.0014], [0.0050, 0]], { seg: 14 }), { p: [x, h*0.055, 0.0066], r: [Math.PI/2, 0, 0], c: 1.05 });
        for (const [x, yy] of [[-0.055, 0.034], [0.055, 0.034], [-0.055, -0.034], [0.055, -0.034]]) b.add(steel, cyl(0.0018, 0.0014, 0.0012, { seg: 8 }), { p: [x, yy, 0.0066], r: [Math.PI/2, 0, 0] });
      });
      shades.add(kit.shadowMaterial(), kit.castQuad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [X(px) + u*w/2 - v*h/2*Math.sin(rot*deg), Y(py) + v*h/2 + u*w/2*Math.sin(rot*deg), WALL + (v < 0 ? 0.040 : 0.030)]), LAMP, WALL + 0.0175, { soft: 0.010, alpha: 0.75 }));
      for (const s of [-1, 1]) { const c = Math.cos(rot*deg), q = Math.sin(rot*deg), lx = s*0.030, ly = h*0.48; b.add(thread, pipe([[X(hx), Y(hy), WALL + 0.020], [X(px) + lx*c - ly*q, Y(py) + lx*q + ly*c, WALL + 0.030]], 0.0015, { rad: 5 })); }
    }
    b.build(board, { name: 'board_papers' }); shades.build(board, { cast: false, receive: false, name: 'board_shades' }).forEach((m) => { m.renderOrder = 1; });
  }

  /* 붉은 실: 실마다 두 핀을 잇고, 그리는 범위를 늘려 가며 이어지게 한다 */
  const strings = sub('board_strings', board); let stringMesh = null, stringShade = null;
  {
    const b = kit.batch(), dim = kit.batch(), end = { R2: PINS.G, F2: PINS.F, g2: PINS.g, q: PINS.q };
    for (const key of STRINGS) {
      const A = PINS[key[0]], B = end[key.slice(1)] || PINS[key[1]]; if (!A || !B) continue;
      const alt = key.length > 2 ? 1.6 : 0, z0 = WALL + ran(0.027, 0.031), z1 = WALL + ran(0.027, 0.031), sag = ran(0.001, 0.006), pts = [];
      for (let k = 0; k <= 8; k++) { const t = k/8; pts.push([X(A[0] + (B[0] - A[0])*t + alt), Y(A[1] + (B[1] - A[1])*t + alt) - sag*4*t*(1 - t), z0 + (z1 - z0)*t]); }
      b.add(thread, pipe(pts, 0.0027, { rad: 6, cap: false, flat: 0.8 }));
      const dx = pts[8][0] - pts[0][0], dy = pts[8][1] - pts[0][1], l = Math.hypot(dx, dy), nx = -dy/l*0.0024, ny = dx/l*0.0024;
      dim.add(kit.shadowMaterial(), kit.castQuad([[pts[0][0] - nx, pts[0][1] - ny, z0], [pts[8][0] - nx, pts[8][1] - ny, z1], [pts[8][0] + nx, pts[8][1] + ny, z1], [pts[0][0] + nx, pts[0][1] + ny, z0]], LAMP, WALL + 0.004, { soft: 0.0052, alpha: 0.46, draw: WALL + 0.0185 }));
    }
    [stringMesh] = b.build(strings, { name: 'red_strings', cast: false }); [stringShade] = dim.build(strings, { name: 'string_shades', cast: false, receive: false }); stringShade.renderOrder = 1;
  }
  { // 핀에 감긴 매듭
    const b = kit.batch(); for (const key of 'AEFJKNOQTVXYZabclgj') { const [px, py] = PINS[key]; for (let k = 0; k < 2; k++) b.add(thread, lathe([[0.0026, -0.0022], [0.0058, 0], [0.0026, 0.0022]], { seg: 9, crease: 2 }), { p: [X(px), Y(py), WALL + 0.024 + k*0.003], r: [Math.PI/2 + ran(-0.3, 0.3), ran(-0.3, 0.3), 0] }); } b.build(strings, { name: 'knots' });
  }
  const stringCount = stringMesh.geometry.index.count; let progress = 0.25, shown = 0.25, manual = false;
  const shadeCount = stringShade.geometry.index.count, shadeEach = shadeCount/STRINGS.length;
  const applyProgress = () => { const n = Math.floor(stringCount*shown/3)*3; stringMesh.visible = n > 0; stringMesh.geometry.setDrawRange(0, n); stringShade.geometry.setDrawRange(0, Math.floor(shown*STRINGS.length + 1e-3)*shadeEach); };

  const me = sub('center_photo', board); me.visible = false;
  { const b = kit.batch(); b.add(photoMat, sheet(0.128, 0.150, { nx: 4, ny: 4, shape: curl(0.012, 0.016, 0.002, 0.003), uvRect: uvOf(KIND.me[0]) }), { p: [X(676), Y(385), WALL + 0.013], r: [0, 0, 1.5*deg] }); b.add(pinMat, pinGeo, { p: [X(676), Y(362), WALL + 0.012] }); b.build(me, { name: 'center_photo' }); }

  /* ------------------------------------------------------------ 책상 (1.12 x 0.62, 높이 0.915) */
  const DX = 5.63, DZ = -9.985, DH = 0.915;
  {
    const b = kit.batch(), W = 1.12, D = 0.62;
    b.at({ p: [DX, 0, DZ] }, () => {
      b.add(wood, rbox(W, 0.034, D, { r: 0.013, s: 3, grain: 'x' }), { p: [0, DH - 0.017, 0] });
      const c = 0.72; // 상판 그늘에 있어 어둡다
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) b.add(wood, rbox(0.055, DH - 0.034, 0.055, { r: 0.005, grain: 'y' }), { p: [x*(W/2 - 0.055), (DH - 0.034)/2, z*(D/2 - 0.055)], c });
      b.add(wood, rbox(W - 0.14, 0.145, 0.020, { grain: 'x' }), { p: [0, DH - 0.108, -D/2 + 0.05], c }); for (const s of [-1, 1]) b.add(wood, rbox(0.020, 0.145, D - 0.14, { grain: 'z' }), { p: [s*(W/2 - 0.055), DH - 0.108, 0], c });
      b.add(wood, rbox(0.62, 0.095, 0.020, { grain: 'x' }), { p: [-0.18, DH - 0.082, D/2 - 0.052], c });
      b.add(wood, rbox(0.030, 0.36, 0.030, { grain: 'y' }), { p: [0.145, DH - 0.21, D/2 - 0.052], c });
      for (const [yy, h] of [[DH - 0.115, 0.145], [DH - 0.280, 0.165]]) { // 오른쪽 서랍 두 칸
        b.add(wood, rbox(0.318, h, 0.022, { r: 0.005, grain: 'x' }), { p: [0.33, yy, D/2 - 0.040], c: 0.85 }); b.add(woodOld, rbox(0.336, 0.008, 0.016, { s: 1 }), { p: [0.33, yy - h/2 - 0.004, D/2 - 0.052], c: 0.4 });
        b.add(steel, pipe(bend([[-0.045, 0, 0], [-0.045, -0.004, 0.026], [0.045, -0.004, 0.026], [0.045, 0, 0]], 0.016), 0.0042, { rad: 8 }), { p: [0.33, yy, D/2 - 0.029], c: 0.55 });
      }
      for (const s of [-1, 1]) b.add(wood, rbox(0.012, 0.34, D - 0.13, { grain: 'z', s: 1 }), { p: [0.33 + s*0.168, DH - 0.215, 0], c: 0.6 });
      b.add(wood, rbox(0.336, 0.012, D - 0.13, { grain: 'z', s: 1 }), { p: [0.33, DH - 0.372, 0], c: 0.6 });
      b.add(wood, rbox(W - 0.14, 0.024, 0.024, { grain: 'x', s: 1 }), { p: [0, 0.14, -D/2 + 0.055], c: 0.6 });
    });
    b.build(group, { name: 'desk' });
    colliders.push(kit.box3(DX - W/2, 0, WALL, DX + W/2, DH, DZ + D/2));
  }
  /* 책상 위 종이, 공책, 이어폰 줄, 흩어진 핀 */
  const top = DH + 0.0005;
  const flatSheet = (b, kind, x, z, rot, w, h, lift = 0.004, id = null) => b.add(paperMat, sheet(w, h, { nx: 4, ny: 4, shape: curl(lift*ran(0.5, 2), lift*ran(0.5, 2.5), lift*ran(0.2, 1), lift*ran(0.5, 3)), uvRect: uvOf(id ?? pick(kind)) }), { p: [x, top + 0.0012 + (layer++ % 5)*0.0009, z], r: [-Math.PI/2, 0, rot*deg], order: 'YXZ' });
  {
    const b = kit.batch();
    flatSheet(b, 'sheet', DX - 0.095, DZ - 0.115, 8, 0.15, 0.20); flatSheet(b, 'sheet', DX - 0.078, DZ - 0.105, -4, 0.15, 0.20);
    flatSheet(b, 'sheet', DX + 0.235, DZ - 0.120, -18, 0.15, 0.20); flatSheet(b, 'sheet', DX + 0.215, DZ - 0.105, -34, 0.15, 0.20); flatSheet(b, 'white', DX + 0.285, DZ + 0.075, 6, 0.14, 0.19);
    b.at({ p: [DX + 0.375, top, DZ + 0.060], r: [0, -0.17, 0], s: [0.95, 1.15, 1.36] }, () => { // 공책
      b.add(kit.mat({ color: 0x5d5240, roughness: 0.95 }), rbox(0.205, 0.016, 0.150, { r: 0.002, s: 1 }), { p: [0.002, 0.010, 0] }); const q = sheet(0.215, 0.158, { nx: 5, ny: 4, shape: (u, v) => 0.004*u*u*v + 0.0015*Math.sin(u*9), uvRect: uvOf(53) }); b.add(paperMat, q, { p: [0, 0.0200, 0], r: [-Math.PI/2, 0, 0] });
      b.add(dark, rbox(0.215, 0.003, 0.158, { r: 0.001, s: 1 }), { p: [0, 0.0015, 0], c: 6 }); b.add(cable, pipe(curve([[0.108, 0.006, 0.02], [0.116, 0.014, 0.012], [0.112, 0.023, 0.03], [0.120, 0.010, 0.05]], 12), 0.0013, { rad: 5 }), { c: 6 });
    });
    const Q = (x, z, h = 0.0022) => [DX + x, top + h, DZ + z];
    b.add(cable, pipe(curve([Q(-0.290, 0.215, 0.004), Q(-0.245, 0.255), Q(-0.16, 0.262), Q(-0.075, 0.222), Q(-0.035, 0.145), Q(-0.055, 0.06, 0.004), Q(-0.02, 0.02), Q(0.045, 0.055, 0.005), Q(0.035, 0.125), Q(-0.045, 0.14, 0.005), Q(-0.095, 0.095), Q(-0.06, 0.04, 0.006), Q(0.0, 0.03), Q(0.03, 0.09, 0.004), Q(0.045, 0.14), Q(0.11, 0.150)], 90), 0.0019, { rad: 6 }), { c: 1.6 });
    b.add(cable, pipe(curve([Q(-0.03, 0.05, 0.003), Q(-0.02, -0.03, 0.006), Q(0.06, -0.06), Q(0.13, -0.02, 0.003)], 24), 0.0016, { rad: 5 }), { c: 1.6 });
    b.add(dark, lathe([[0.0004, 0], [0.0045, 0.001], [0.005, 0.016], [0.0085, 0.022], [0.0125, 0.026], [0.0130, 0.034], [0.009, 0.041], [0.0004, 0.043]], { seg: 16 }), { p: Q(0.105, 0.150, 0.011), r: [0, 0.35, -Math.PI/2 - 0.12], c: 1.6 });
    b.add(cable, pipe(curve([Q(-0.40, 0.10, 0.02), Q(-0.43, 0.13, 0.008), Q(-0.47, 0.12), Q(-0.45, 0.17), Q(-0.41, 0.16, 0.004), Q(-0.44, 0.20)], 24), 0.0016, { rad: 5 }), { c: 1.4 }); // 끊어진 선
    for (let k = 0; k < 17; k++) { const x = ran(0.10, 0.50), z = ran(-0.22, 0.24); if (x > 0.25 && x < 0.50 && z > -0.04 && z < 0.15) continue; b.add(pinMat, pinGeo, { p: Q(x, z, 0.005), r: [ran(-0.25, 0.1), rnd()*6.3, 0], c: ran(0.6, 1.4) }); }
    b.add(steel, pipe(bend([[0, 0, 0], [0.030, 0, 0], [0.030, 0, 0.010], [0.012, 0, 0.012], [0.010, 0, 0.022], [-0.014, 0, 0.020], [-0.012, 0, 0.004]], 0.004), 0.0022, { rad: 5 }), { p: Q(0.055, -0.19, 0.003), r: [0, 0.3, 0], c: 0.8 });
    flatSheet(b, 'scrap', DX - 0.475, DZ + 0.02, 20, 0.045, 0.030, 0.006);
    b.build(group, { name: 'desk_things' });
  }

  /* 녹음기 */
  const recorder = sub('recorder'); recorder.position.set(DX - 0.308, top, DZ - 0.006); recorder.rotation.y = 0.50;
  const reels = []; let ledMat;
  {
    const b = kit.batch(), W = 0.225, D = 0.300, H = 0.062, shell = kit.aged('plastic', { color: 0xd2ccba, grime: 0.22, roughness: 0.75 }), keyTop = kit.aged('plastic', { color: 0x7a7362, roughness: 0.6, grime: 0.3 }), trim = kit.mat({ color: 0x9a968a, roughness: 0.34, metalness: 0.35 });
    b.add(dark, rbox(W - 0.004, 0.018, D - 0.004, { r: 0.005 }), { p: [0, 0.012, 0], c: 1.4 });
    b.add(dark, rbox(W, H - 0.030, D, { r: 0.006, s: 3 }), { p: [0, 0.018 + (H - 0.030)/2, 0], c: 2.0 }); b.add(shell, rbox(W, 0.016, D, { r: 0.007, s: 3 }), { p: [0, H - 0.008, 0], c: 1.05 });
    b.add(trim, rbox(W + 0.002, 0.009, 0.006, { r: 0.002 }), { p: [0, 0.041, D/2], c: 0.8 });
    const t = H; // 윗면
    b.add(photoMat, sheet(W - 0.020, 0.106, { nx: 1, ny: 1, uvRect: uvOf(59) }), { p: [0, t + 0.0012, -0.091], r: [-Math.PI/2, 0, 0], c: 1.0 }); // 가는 홈이 파인 스피커 덮개
    b.add(dark, rbox(W - 0.040, 0.006, 0.082, { r: 0.003 }), { p: [0, t + 0.0010, 0.012], c: 2.2 }); // 카세트 칸
    b.add(photoMat, sheet(0.108, 0.060, { nx: 1, ny: 1, uvRect: uvOf(50) }), { p: [0.004, t + 0.0060, 0.010], r: [-Math.PI/2, 0, 0], c: 1.15 });
    b.add(shell, rbox(W - 0.012, 0.003, 0.024, { r: 0.001, s: 1 }), { p: [0, t + 0.0012, 0.072], c: 1.0 }); b.add(dark, rbox(0.054, 0.002, 0.007, { s: 1, r: 0.0008 }), { p: [0.058, t + 0.0032, 0.068], c: 1 }); for (const x of [-0.078, -0.050]) b.add(dark, rbox(0.020, 0.002, 0.008, { s: 1, r: 0.0008 }), { p: [x, t + 0.0032, 0.070], c: 0.9 });
    b.add(dark, rbox(W - 0.014, 0.004, 0.038, { r: 0.0015, s: 1 }), { p: [0, t + 0.0006, 0.104], c: 0.8 }); for (let k = 0; k < 6; k++) b.add(k ? keyTop : kit.aged('plastic', { color: 0xc22a1c, grime: 0.3 }), rbox(0.0318, 0.014, 0.032, { r: 0.0025 }), { p: [-0.084 + k*0.0336, t - 0.0005, 0.104], r: [0.10, 0, 0], c: 1.15 });
    b.add(shell, rbox(W - 0.008, 0.012, 0.014, { r: 0.003 }), { p: [0, t - 0.004, 0.128], c: 0.85 });
    for (const x of [-0.092, 0.092]) b.add(steel, cyl(0.0032, 0.0028, 0.002, { seg: 10 }), { p: [x, t + 0.0005, -0.032] });
    b.add(cable, cyl(0.004, 0.0035, 0.012, { seg: 8 }), { p: [-W/2 + 0.002, 0.03, 0.10], r: [0, 0, Math.PI/2] });
    b.build(recorder, { name: 'recorder' }); recorder.scale.set(0.90, 1.05, 1.16);
    ledMat = kit.keep(new THREE.MeshStandardMaterial({ color: 0x2a0806, emissive: 0xff2a12, emissiveIntensity: 0, roughness: 0.3 }));
    const led = new THREE.Mesh(ball(0.0032, { seg: 10 }), ledMat); led.position.set(0.094, t + 0.0035, 0.078); recorder.add(led);
    for (const x of [-0.021, 0.029]) { const r = new THREE.Mesh(lathe([[0.0040, 0], [0.0076, 0], [0.0076, 0.0016], [0.0040, 0.0016]], { seg: 6, crease: 0.1 }), kit.mat({ color: 0xb5aa90, roughness: 0.6, flatShading: true })); r.position.set(x, t + 0.0062, 0.0135); r.receiveShadow = true; recorder.add(r); reels.push(r); }
    const glassMat = kit.keep(new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 0.12, transparent: true, opacity: 0.34, depthWrite: false })); const cover = new THREE.Mesh(rbox(0.128, 0.003, 0.066, { r: 0.0012, s: 1 }), glassMat); cover.position.set(0.004, t + 0.0092, 0.010); cover.renderOrder = 2; recorder.add(cover);
  }

  /* 수사 메모 (4회차) */
  const memo = sub('police_memo');
  { const b = kit.batch(); b.add(paperMat, sheet(0.165, 0.225, { nx: 5, ny: 6, shape: curl(0.004, 0.020, 0.003, 0.012), uvRect: uvOf(KIND.memo[0]) }), { p: [DX + 0.055, top + 0.0085, DZ + 0.105], r: [-Math.PI/2, 0, 0.12], order: 'YXZ', c: 1.12 }); b.add(steel, pipe(bend([[0, 0, 0], [0.034, 0, 0], [0.034, 0, 0.008], [0.004, 0, 0.008], [0.004, 0, 0.003], [0.028, 0, 0.003]], 0.003), 0.0010, { rad: 5 }), { p: [DX - 0.012, top + 0.0125, DZ - 0.002] }); b.build(memo, { name: 'police_memo' }); }

  /* ------------------------------------------------------------ 알전구 */
  const lampPivot = sub('lamp'); lampPivot.userData.live = true; lampPivot.position.set(5.605, 2.4, -9.45);
  const glassMat = kit.keep(new THREE.MeshStandardMaterial({ color: 0xffe6bd, emissive: 0xffc987, emissiveIntensity: 0.6, roughness: 0.15, transparent: true, opacity: 0.62, depthWrite: false }));
  kit.patch(glassMat, { color: '', emissive: 'float gl = clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance *= 0.45 + 5.0*pow(gl, 3.5) + 1.3*pow(1.0 - gl, 2.0); diffuseColor.a = mix(0.80, 0.34, pow(gl, 0.7));', bump: false });
  const halo = new THREE.Sprite(kit.keep(new THREE.SpriteMaterial({ map: kit.canvas(128, 128, (g) => { const q = g.createRadialGradient(64, 64, 2, 64, 64, 64); q.addColorStop(0, 'rgba(255,232,196,.95)'); q.addColorStop(0.12, 'rgba(255,220,176,.42)'); q.addColorStop(0.35, 'rgba(255,206,150,.12)'); q.addColorStop(1, 'rgba(255,200,140,0)'); g.fillStyle = q; g.fillRect(0, 0, 128, 128); }), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.55 })));
  const wireMat = kit.keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(26, 19, 10), fog: false }));
  const lamp = new THREE.PointLight(0xffe8d0, 2.2, 8, 2.0); lamp.castShadow = true; lamp.position.set(0, -0.505, -0.05); lampPivot.add(lamp); lights.push(lamp); halo.position.set(0, -0.507, 0); halo.scale.setScalar(0.62); halo.renderOrder = 6; lampPivot.add(halo);
  {
    const b = kit.batch(), HP2 = Math.PI/2;
    b.add(dark, lathe([[0.0004, -0.030], [0.020, -0.029], [0.044, -0.020], [0.056, -0.006], [0.058, 0]], { seg: 24 }), { c: 1.6 });
    const cord = kit.aged(null, { color: 0x4a3b2a, roughness: 0.9, grime: 0.3, emissive: 0x2a2015 }), socket = kit.aged(null, { color: 0x6b5a42, roughness: 0.55, metalness: 0.2, grime: 0.5, emissive: 0x3a2e1e });
    b.add(cord, pipe(curve([[0.001, -0.02, 0], [0.003, -0.12, 0], [-0.001, -0.22, 0.001], [0.001, -0.32, 0], [0, -0.398, 0]], 26), 0.0027, { rad: 7 })); // 전선과, 천장에서 늘어져 되감긴 고리
    b.add(cord, pipe(curve([[0.010, -0.03, 0.004], [0.015, -0.16, 0.005], [0.016, -0.240, 0.004], [0.006, -0.292, 0.004], [-0.006, -0.303, 0.004], [-0.019, -0.284, 0.004], [-0.017, -0.232, 0.003], [-0.009, -0.15, 0.002], [0.002, -0.03, 0.002]], 40), 0.0027, { rad: 7 })); b.add(cord, pipe(curve([[0.002, -0.300, 0.003], [0.007, -0.325, 0.004], [0.002, -0.350, 0.003]], 10), 0.0024, { rad: 6 }));
    b.add(cord, pipe(curve([[-0.001, -0.335, 0.002], [-0.006, -0.355, 0.004], [-0.015, -0.372, 0.004], [-0.020, -0.392, 0.003]], 14), 0.0009, { rad: 4 }), { c: 0.8 }); b.add(cord, pipe(curve([[0.002, -0.348, 0.002], [0.016, -0.342, 0.003], [0.034, -0.352, 0.002]], 10), 0.0005, { rad: 4 }), { c: 0.6 });
    b.add(socket, lathe([[0.0004, -0.462], [0.0150, -0.461], [0.0162, -0.455], [0.0156, -0.452], [0.0164, -0.449], [0.0158, -0.446], [0.0158, -0.424], [0.0152, -0.414], [0.0105, -0.407], [0.0060, -0.404], [0.0056, -0.394], [0.0004, -0.392]], { seg: 24 })); b.add(socket, lathe([[0.0150, -0.4655], [0.0168, -0.4640], [0.0168, -0.4610], [0.0150, -0.4595]], { seg: 24 }), { c: [2.4, 1.9, 1.2] });
    b.add(socket, cyl(0.0024, 0.0024, 0.013, { seg: 8 }), { p: [0.015, -0.432, 0.002], r: [0, 0, -HP2], c: 0.4 }); b.add(socket, ball(0.0046, { seg: 8 }), { p: [0.031, -0.431, 0.002], c: 0.4 });
    b.build(lampPivot, { name: 'lamp', receive: false });
    const glass = new THREE.Mesh(lathe([[0.0004, -0.5440], [0.0075, -0.5430], [0.0170, -0.5385], [0.0250, -0.5310], [0.0300, -0.5210], [0.0310, -0.5110], [0.0285, -0.4995], [0.0230, -0.4880], [0.0180, -0.4770], [0.0156, -0.4670], [0.0148, -0.4580]], { seg: 26, crease: 2 }), glassMat); glass.renderOrder = 4; lampPivot.add(glass);
    const w = []; for (let k = 0; k <= 24; k++) { const a = k/24*Math.PI*2.2 - 0.6; w.push([Math.cos(a)*0.0085, -0.504 + 0.0035*Math.sin(k*2.6), Math.sin(a)*0.0085]); }
    const wire = new THREE.Mesh(pipe(w, 0.0009, { rad: 5 }), wireMat); lampPivot.add(wire); const stem = new THREE.Mesh(lathe([[0.0060, -0.442], [0.0045, -0.467], [0.0022, -0.480], [0.0004, -0.482]].reverse(), { seg: 10 }), glassMat); lampPivot.add(stem);
    for (const s of [-1, 1]) lampPivot.add(new THREE.Mesh(pipe([[s*0.002, -0.477, 0], [s*0.0085, -0.504, 0]], 0.0005, { rad: 4 }), wireMat));
  }

  /* ------------------------------------------------------------ 동쪽 벽: 판자로 막은 창틀 */
  {
    const b = kit.batch(), x = 7.1, z0 = -9.93, z1 = -8.86, y0 = 1.02, y1 = 2.18, w = 0.095;
    const bar = (za, ya, zb, yb, t = 0.030, grain = 'y') => b.add(woodOld, rbox(t, yb - ya, zb - za, { r: 0.005, grain }), { p: [x - t/2, (ya + yb)/2, (za + zb)/2] });
    bar(z0, y0, z0 + w, y1); bar(z1 - w, y0, z1, y1); bar(z0, y1 - w, z1, y1, 0.034, 'z'); b.add(woodOld, rbox(0.085, 0.030, z1 - z0 + 0.08, { r: 0.006, grain: 'z' }), { p: [x - 0.0425, y0, (z0 + z1)/2] }); bar(z0 + 0.02, y0 - 0.075, z1 - 0.02, y0 - 0.015, 0.018, 'z');
    b.add(paperMat, sheet(z1 - z0 - 2*w, y1 - y0 - w, { nx: 6, ny: 6, shape: (u, v) => 0.004*Math.sin(u*7 + v*5), uvRect: uvOf(55) }), { p: [x - 0.008, (y0 + y1 - w)/2, (z0 + z1)/2], r: [0, -Math.PI/2, 0], c: 0.55 });
    for (const [yy, rot] of [[1.24, 0.05], [1.50, -0.07], [1.77, 0.03], [1.98, -0.02]]) { b.add(woodOld, rbox(0.018, 0.125, z1 - z0 - 0.02, { r: 0.003, grain: 'z' }), { p: [x - 0.030, yy, (z0 + z1)/2], r: [rot, 0, 0], c: ran(0.75, 1.15) }); for (const z of [z0 + 0.06, z1 - 0.06]) b.add(steel, cyl(0.004, 0.003, 0.003, { seg: 8 }), { p: [x - 0.039, yy + (z - (z0 + z1)/2)*-rot, z], r: [0, 0, Math.PI/2], c: 0.6 }); }
    b.build(group, { name: 'boarded_window' });
  }

  /* ------------------------------------------------------------ 남쪽 구석: 상자와 신문 더미 */
  {
    const b = kit.batch();
    const carton = (x, y0, z, w, h, d, rot, open = false) => b.at({ p: [x, y0, z], r: [0, rot, 0] }, () => {
      b.add(cardboard, rbox(w, h, d, { r: 0.004, s: 1 }), { p: [0, h/2, 0], c: ran(0.85, 1.05) }); b.add(paperMat, sheet(w*0.96, 0.05, { nx: 2, ny: 1, uvRect: uvOf(48) }), { p: [0, h + 0.0015, 0], r: [-Math.PI/2, 0, 0], c: 0.8 }); b.add(paperMat, sheet(0.05, h*0.35, { nx: 1, ny: 2, uvRect: uvOf(48) }), { p: [0, h*0.82, d/2 + 0.0015], c: 0.8 });
      if (open) for (const s of [-1, 1]) b.add(cardboard, rbox(w, 0.004, d*0.48, { r: 0.0015, s: 1 }), { p: [0, h + 0.045, s*(d/2 + 0.085)], r: [s*0.52, 0, 0], c: 0.9 });
    });
    carton(6.78, 0, -8.20, 0.46, 0.34, 0.40, 0.08); carton(6.75, 0.34, -8.22, 0.40, 0.28, 0.34, -0.14, true); carton(6.32, 0, -8.14, 0.34, 0.24, 0.30, -0.05);
    for (let k = 0; k < 9; k++) b.add(paperMat, rbox(0.30, 0.014, 0.22, { r: 0.004, s: 1 }), { p: [6.32 + ran(-0.012, 0.012), 0.247 + k*0.0145, -8.14 + ran(-0.012, 0.012)], r: [0, ran(-0.12, 0.12), 0], c: ran(0.55, 0.85) });
    b.add(paperMat, sheet(0.29, 0.21, { nx: 3, ny: 3, uvRect: uvOf(56), shape: curl(0.004, 0.02, 0.004, 0.012) }), { p: [6.32, 0.381, -8.14], r: [-Math.PI/2, 0, 0.08], order: 'YXZ' });
    b.add(cable, pipe(bend([[6.32, 0.243, -8.262], [6.32, 0.383, -8.262], [6.32, 0.386, -8.020], [6.32, 0.243, -8.018]], 0.01), 0.0014, { rad: 4 }), { c: 5 });
    for (const [x, z, r, k] of [[5.05, -9.42, 30, 'cream'], [6.35, -9.30, -50, 'white'], [6.62, -9.72, 12, 'lined'], [5.95, -8.62, 70, 'sheet'], [4.42, -9.95, -20, 'cream']]) b.add(paperMat, sheet(0.13, 0.16, { nx: 4, ny: 4, shape: curl(0.004, 0.03, 0.01, 0.004), uvRect: uvOf(pick(k)) }), { p: [x, 0.004, z], r: [-Math.PI/2, 0, r*deg], order: 'YXZ', c: 0.85 });
    b.build(group, { name: 'clutter' });
    colliders.push(kit.box3(6.52, 0, -8.42, 7.1, 0.66, -7.9), kit.box3(6.14, 0, -8.30, 6.52, 0.40, -7.9));
  }

  /* ------------------------------------------------------------ 회차별 변화 */
  const stages = {};
  const spill = (n, list) => { // 보드 밖으로 번져 나가는 종이. [벽, 벽을 따라간 좌표, y, 기울기, 종류]
    const g = sub(`loop_${n}`), b = kit.batch();
    for (const [side, u, yy, rot, kind] of list) {
      const photo = kind === 'photo', [w, h] = { photo: [0.116, 0.134], sticky: [0.10, 0.092], card: [0.18, 0.125] }[kind] || [0.125, 0.155];
      const place = { n: { p: [u, yy, WALL + 0.010], r: [0, 0, rot*deg] }, w: { p: [4.110, yy, u], r: [0, Math.PI/2, rot*deg] }, e: { p: [7.090, yy, u], r: [0, -Math.PI/2, rot*deg] }, s: { p: [u, yy, -7.910], r: [0, Math.PI, rot*deg] } }[side];
      b.at(place, () => { b.add(photo ? photoMat : paperMat, sheet(w, h, { shape: curl(ran(0.004, 0.026), ran(0.004, 0.026), 0.003, 0.003), uvRect: uvOf(photo ? Math.floor(rnd()*26) : pick(kind)) }), {}); b.add(pinMat, pinGeo, { p: [0, h*0.42, 0], r: [ran(-0.2, 0.2), ran(-0.2, 0.2), 0] }); });
    }
    b.build(g, { name: `spill_${n}` }); return (stages[n] = g);
  };
  const many = (side, n, u0, u1, y0, y1) => Array.from({ length: n }, () => [side, ran(u0, u1), ran(y0, y1), ran(-9, 9), ['photo', 'cream', 'photo', 'white', 'lined', 'sticky', 'photo', 'card'][Math.floor(rnd()*8)]]);
  spill(2, many('w', 5, -10.12, -9.78, 1.05, 1.85));
  spill(3, [...many('w', 6, -10.16, -9.74, 0.85, 2.05), ...many('e', 4, -8.70, -8.45, 1.0, 1.9), ...many('n', 6, 4.24, 4.52, 0.9, 2.1)]);
  spill(4, [...many('n', 9, 6.72, 6.98, 0.55, 2.15), ...many('s', 14, 4.95, 6.2, 0.95, 1.95), ...many('w', 5, -8.50, -8.05, 1.0, 1.9)]);
  spill(5, [...many('s', 30, 4.9, 6.9, 0.85, 2.2), ...many('w', 9, -10.18, -9.72, 0.45, 2.2), ...many('n', 26, 4.2, 7.0, 2.06, 2.24), ...many('e', 10, -8.78, -8.0, 0.75, 2.2), ...many('n', 10, 4.2, 4.95, 0.4, 0.95)]);
  { // 5회차: 실이 보드를 벗어나 방을 가로지른다 (모두 머리 위)
    const b = kit.batch(), c = [X(676), Y(385), WALL + 0.012];
    for (const [k, q] of [[4.12, 2.18, -8.2], [4.12, 2.05, -9.85], [7.08, 2.25, -8.05], [7.07, 2.12, -9.1], [5.1, 2.38, -7.95], [6.4, 2.38, -7.95], [4.9, 2.39, -9.0], [6.5, 2.39, -9.3], [5.7, 2.39, -8.4]].entries()) {
      const mid = [(c[0]*0.75 + q[0]*0.25), Math.max(2.02, (c[1] + q[1])/2 + 0.18), (c[2]*0.80 + q[2]*0.20)], up = [X(560 + k*28), 2.13 + (k % 3)*0.045, WALL + 0.02]; void mid;
      b.add(thread, pipe(curve([up, [up[0]*0.5 + q[0]*0.5, (up[1] + q[1])/2 - 0.02, up[2]*0.5 + q[2]*0.5], q], 14), 0.0021, { rad: 5 })); b.add(pinMat, pinGeo, { p: up, c: 0.9 });
    }
    b.build(stages[5], { name: 'loose_strings' });
  }
  // 5회차: 사진이 있던 자리의 자국
  { const b = kit.batch(); b.add(paperMat, sheet(0.128, 0.150, { nx: 1, ny: 1, uvRect: uvOf(KIND.mark[0]) }), { p: [X(676), Y(385), WALL + 0.0062], r: [0, 0, 1.5*deg], c: 1.15 }); for (const [dx, dy, r] of [[-0.058, 0.068, 45], [0.060, 0.070, -42], [-0.060, -0.070, -40], [0.058, -0.070, 48]]) b.add(paperMat, sheet(0.045, 0.014, { nx: 1, ny: 1, uvRect: uvOf(48) }), { p: [X(676) + dx, Y(385) + dy, WALL + 0.0076], r: [0, 0, r*deg], c: 1.1 }); b.build(stages[5], { name: 'empty_place' }); }

  /* ------------------------------------------------------------ 조사 대상 */
  interactables.push(
    { id: 'board', label: '추리 보드', object: board, type: 'board', radius: 1.6 },
    { id: 'testimony_tape_b', label: '녹음기 재생', object: recorder, type: 'tape', radius: 1.4, loops: [4] },
    { id: 'police_memo', label: '수사 메모', object: memo, type: 'clue', radius: 1.4, loops: [4] },
    { id: 'testimony_tape_true', label: '녹음기 재생', object: recorder, type: 'tape', radius: 1.4, loops: [5] },
  );
  let spin = 0;
  const stops = [events.on('interact', ({ id }) => { if (id === 'testimony_tape_b' || id === 'testimony_tape_true') spin = 24; })];

  let loop = 1, time = 0, gutter = 0, nextGutter = 6;
  const BASE = [null, 2.2, 2.15, 2.05, 1.95, 1.9];
  const api = {
    id: 'board', group, colliders, interactables, lights, hideSpots,
    setBoardProgress(p) { manual = true; progress = Math.max(0, Math.min(1, Number(p) || 0)); },
    get boardProgress() { return progress; },
    setCenterPhoto(on) { me.visible = !!on; lamp.shadow.needsUpdate = true; },
    setLoop(n) {
      loop = n; kit.age.value = Math.min(1, (n - 1)*0.24);
      for (const [k, g] of Object.entries(stages)) g.visible = n >= Number(k);
      memo.visible = n === 4; me.visible = false; ledMat.emissiveIntensity = n >= 4 ? 5 : 0; spin = 0;
      board.rotation.z = 0; board.position.set(0, 0, 0); if (n >= 4) { const a = (n - 3)*-0.9*deg; board.rotation.z = a; board.position.set(5.6 - Math.cos(a)*5.6 + Math.sin(a)*1.5, 1.5 - Math.sin(a)*5.6 - Math.cos(a)*1.5, 0); } // 보드가 조금씩 기운다
      if (!manual) progress = shown = [0, 0.22, 0.42, 0.62, 0.82, 1][n] ?? 1; applyProgress();
      lamp.color.set(n >= 5 ? 0xffc488 : 0xffe6c8); lamp.shadow.needsUpdate = true;
    },
    update(dt) {
      if (Math.abs(shown - progress) > 1e-4) { shown += Math.sign(progress - shown)*Math.min(Math.abs(progress - shown), dt*0.16); applyProgress(); if (group.visible) lamp.shadow.needsUpdate = true; }
      if (!group.visible) return;
      time += dt; const calm = !!state.settings?.reduceFlashing;
      // 전구: 3회차부터 접촉 불량, 5회차에는 혼자 흔들린다
      if (!calm && loop >= 3 && (nextGutter -= dt) <= 0) { gutter = 0.35 + rnd()*0.4; nextGutter = ran(5, 14)/(loop - 1); }
      gutter = Math.max(0, gutter - dt); const k = gutter > 0 ? 0.45 + 0.55*Math.abs(Math.sin(time*43)*Math.sin(time*17)) : 1 + 0.012*Math.sin(time*9.1);
      lamp.intensity = BASE[Math.min(5, loop)]*k; glassMat.emissiveIntensity = 0.6*k; halo.material.opacity = 0.46*k; wireMat.color.setRGB(26*k, 19*k, 10*k);
      if (loop >= 5) { lampPivot.rotation.z = Math.sin(time*1.7)*0.10; lampPivot.rotation.x = Math.sin(time*1.3)*0.05; } else if (lampPivot.rotation.z) lampPivot.rotation.set(0, 0, 0);
      if (spin > 0) { spin -= dt; reels.forEach((r) => { r.rotation.y -= dt*2.4; }); }
    },
    dispose() { stops.forEach((s) => s()); kit.dispose(group); },
  };
  return api;
}
