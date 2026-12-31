// 거실 벽의 가족사진. 세 사람의 얼굴은 모두 흐릿하고 오른쪽 사람만 긁혀 있다. 그림 파일 없이 캔버스에 그린다.
import { random } from './_s2-kit.js';

export function drawPhoto(kit, g, w, h) {
  const r = random(23), X = (v) => v*w, Y = (v) => v*h;
  const layer = (soft, fn) => { const c = document.createElement('canvas'); c.width = Math.max(1, w/soft | 0); c.height = Math.max(1, h/soft | 0); const k = c.getContext('2d'); k.scale(1/soft, 1/soft); k.lineCap = k.lineJoin = 'round'; fn(k); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h); };
  const ell = (k, x, y, a, b, c, rot = 0) => { k.fillStyle = c; k.beginPath(); k.ellipse(X(x), Y(y), X(a), Y(b), rot, 0, 7); k.fill(); };
  const path = (pts) => { const q = new Path2D(), P = pts.map(([x, y]) => [X(x), Y(y)]); q.moveTo((P[0][0] + P[1][0])/2, (P[0][1] + P[1][1])/2); for (let i = 1; i <= P.length; i++) { const u = P[i % P.length], v = P[(i + 1) % P.length]; q.quadraticCurveTo(u[0], u[1], (u[0] + v[0])/2, (u[1] + v[1])/2); } q.closePath(); return q; };
  // 옷 한 벌: 양옆이 어둡고 아래로 갈수록 가라앉으며 주름이 진다
  const cloth = (k, pts, base, { folds = 26, dark = 0.42, light = 0.12 } = {}) => {
    const q = path(pts), xs = pts.map((v) => v[0]), ys = pts.map((v) => v[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    k.save(); k.clip(q); k.fillStyle = base; k.fillRect(0, 0, w, h);
    let gr = k.createLinearGradient(X(x0), 0, X(x1), 0); gr.addColorStop(0, `rgba(0,0,0,${dark})`); gr.addColorStop(0.35, `rgba(255,244,220,${light})`); gr.addColorStop(0.7, 'rgba(0,0,0,.04)'); gr.addColorStop(1, `rgba(0,0,0,${dark + 0.1})`); k.fillStyle = gr; k.fillRect(0, 0, w, h);
    gr = k.createLinearGradient(0, Y(y0), 0, Y(y1)); gr.addColorStop(0, 'rgba(255,240,215,.10)'); gr.addColorStop(1, 'rgba(0,0,0,.34)'); k.fillStyle = gr; k.fillRect(0, 0, w, h);
    for (let i = 0; i < folds; i++) { const x = X(x0 + r()*(x1 - x0)), y = Y(y0 + 0.05 + r()*(y1 - y0)), l = h*(0.06 + r()*0.18), a = 1.2 + r()*0.8, up = i % 3 === 0; k.strokeStyle = up ? `rgba(255,240,220,${0.04 + r()*0.07})` : `rgba(0,0,0,${0.07 + r()*0.15})`; k.lineWidth = 3 + r()*8; k.shadowColor = k.strokeStyle; k.shadowBlur = 9; k.beginPath(); k.moveTo(x, y); k.quadraticCurveTo(x + Math.cos(a)*l*0.5 + (r() - 0.5)*30, y + Math.sin(a)*l*0.5, x + Math.cos(a)*l, y + Math.sin(a)*l); k.stroke(); }
    k.restore();
  };
  layer(4, (k) => { // 공원의 흐린 오후
    const s = k.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#a9a49c'); s.addColorStop(0.40, '#b3aa9c'); s.addColorStop(0.47, '#7d8468'); s.addColorStop(0.56, '#667048'); s.addColorStop(1, '#3f4a2c'); k.fillStyle = s; k.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { k.fillStyle = '#8d8d86'; k.fillRect(X(0.60 + i*0.045), Y(0.34 - r()*0.06), X(0.034), Y(0.13)); }
    for (let i = 0; i < 420; i++) { const t = r(); ell(k, 0.80 + r()*0.22, 0.42 + r()*0.20, 0.006 + r()*0.012, 0.008 + r()*0.016, `rgba(${56 + t*62},${72 + t*70},${32 + t*34},.6)`); }
    for (let i = 0; i < 1500; i++) { const u = r(), v = r(), t = r()**1.6, x = u*0.56 + (r() - 0.5)*0.05, y = v*(0.44 - 0.30*u) + (r() - 0.5)*0.05; ell(k, x, y, 0.004 + r()*0.010, 0.006 + r()*0.012, `rgba(${22 + t*84},${32 + t*92},${14 + t*44},.66)`, r()*3); }
    for (let i = 0; i < 120; i++) { const u = r(); ell(k, u*0.56 + 0.02, r()*(0.42 - 0.30*u), 0.004 + r()*0.006, 0.006 + r()*0.008, 'rgba(176,178,158,.40)'); }
    k.strokeStyle = 'rgba(198,190,176,.62)'; k.lineWidth = 5; for (const y of [0.40, 0.46, 0.52]) { k.beginPath(); k.moveTo(0, Y(y)); k.lineTo(w, Y(y + 0.02)); k.stroke(); } for (let i = 0; i < 9; i++) { k.beginPath(); k.moveTo(X(0.03 + i*0.12), Y(0.36)); k.lineTo(X(0.03 + i*0.12), Y(0.57)); k.stroke(); }
    for (let i = 0; i < 400; i++) { k.strokeStyle = `rgba(${70 + r()*60},${86 + r()*56},${40 + r()*26},.35)`; k.lineWidth = 2; const x = r()*w, y = Y(0.56 + r()*0.44); k.beginPath(); k.moveTo(x, y); k.lineTo(x + 3, y - 14); k.stroke(); }
  });
  layer(2.2, (k) => { // 몸
    cloth(k, [[0.66, 1.1], [0.672, 0.72], [0.70, 0.60], [0.79, 0.545], [0.89, 0.555], [0.955, 0.63], [0.985, 0.85], [0.985, 1.1]], '#1f1f23', { dark: 0.35, folds: 30, light: 0.05 }); // 오른쪽: 어두운 셔츠
    cloth(k, [[0.925, 0.86], [0.985, 0.85], [0.99, 1.1], [0.93, 1.1]], '#9a765f', { folds: 0, dark: 0.3 });
    cloth(k, [[0.10, 0.80], [0.11, 0.66], [0.18, 0.565], [0.29, 0.50], [0.42, 0.51], [0.50, 0.585], [0.515, 0.80], [0.50, 1.1], [0.16, 1.1]], '#42546a', { folds: 60 }); // 왼쪽: 데님 셔츠
    cloth(k, [[0.245, 1.1], [0.262, 0.72], [0.300, 0.535], [0.405, 0.535], [0.440, 0.70], [0.452, 1.1]], '#a3a19d', { folds: 34, dark: 0.36 });
    cloth(k, [[0.115, 0.88], [0.175, 0.87], [0.20, 1.1], [0.14, 1.1]], '#a47d64', { folds: 0, dark: 0.3 });
    ell(k, 0.350, 0.50, 0.038, 0.075, '#93705b'); ell(k, 0.815, 0.545, 0.036, 0.070, '#8a6852');
    ell(k, 0.578, 0.70, 0.072, 0.185, '#1d1714'); // 가운데 사람의 긴 머리(뒤)
    cloth(k, [[0.475, 1.1], [0.482, 0.88], [0.515, 0.775], [0.60, 0.745], [0.672, 0.80], [0.692, 0.93], [0.70, 1.1]], '#9d9995', { folds: 32, dark: 0.38 });
    ell(k, 0.585, 0.745, 0.028, 0.055, '#a17c66');
    k.strokeStyle = 'rgba(12,12,14,.6)'; k.lineWidth = 4; k.beginPath(); k.moveTo(X(0.838), Y(0.60)); k.quadraticCurveTo(X(0.846), Y(0.8), X(0.842), h); k.stroke();
  });
  const face = (k, x, y, a, b, tilt) => { // 이목구비는 그늘로만 남긴다
    k.save(); k.translate(X(x), Y(y)); k.rotate(tilt); const A = X(a), B = Y(b), gr = k.createRadialGradient(-A*0.25, -B*0.15, A*0.1, 0, 0, B*1.05); gr.addColorStop(0, '#d2a78b'); gr.addColorStop(0.6, '#b98f76'); gr.addColorStop(1, '#7d5b4a');
    k.fillStyle = gr; k.beginPath(); k.ellipse(0, 0, A, B, 0, 0, 7); k.fill(); const e = (u, v, p, q, c) => { k.fillStyle = c; k.beginPath(); k.ellipse(A*u, B*v, A*p, B*q, 0, 0, 7); k.fill(); };
    for (const s of [-1, 1]) { e(s*0.42, -0.12, 0.27, 0.10, 'rgba(58,36,28,.62)'); e(s*0.42, -0.30, 0.30, 0.05, 'rgba(40,26,20,.60)'); e(s*0.52, 0.22, 0.20, 0.16, 'rgba(222,166,138,.35)'); }
    e(0.05, 0.16, 0.16, 0.12, 'rgba(110,70,54,.50)'); e(0, 0.47, 0.42, 0.10, 'rgba(120,58,50,.62)'); e(0, 0.45, 0.30, 0.035, 'rgba(232,212,196,.45)'); e(0, 0.82, 0.55, 0.20, 'rgba(92,60,46,.40)'); k.restore();
  };
  layer(9, (k) => { face(k, 0.350, 0.350, 0.059, 0.125, -0.05); face(k, 0.576, 0.590, 0.050, 0.108, 0.10); face(k, 0.808, 0.400, 0.057, 0.120, 0.03); });
  layer(2.6, (k) => { // 머리카락
    const hair = (x, y, a, b, n, len, c) => { for (let i = 0; i < n; i++) { const t = r()*Math.PI, u = Math.cos(t), v = Math.sin(t); k.strokeStyle = `rgba(${c + v*20},${c - 4 + v*15},${c - 7 + v*12},.85)`; k.lineWidth = 2 + r()*4; k.beginPath(); k.moveTo(X(x + u*a*0.25), Y(y - v*b*0.75)); k.quadraticCurveTo(X(x + u*a*1.02), Y(y - v*b*1.02), X(x + u*a*(0.98 + r()*0.12)), Y(y + (r() - 0.35)*len)); k.stroke(); } };
    ell(k, 0.350, 0.255, 0.060, 0.070, '#17120f'); hair(0.350, 0.270, 0.064, 0.090, 90, 0.10, 20); for (let i = 0; i < 26; i++) { k.strokeStyle = 'rgba(22,17,14,.8)'; k.lineWidth = 6; const x = 0.300 + r()*0.10; k.beginPath(); k.moveTo(X(x), Y(0.22)); k.quadraticCurveTo(X(x + 0.012), Y(0.26), X(x + 0.004 + r()*0.01), Y(0.275 + r()*0.035)); k.stroke(); }
    ell(k, 0.578, 0.485, 0.050, 0.045, '#1b1512'); for (const s of [-1, 1]) for (let i = 0; i < 110; i++) { const t = r(); k.strokeStyle = `rgba(${20 + t*22},${16 + t*17},${13 + t*13},.85)`; k.lineWidth = 2 + r()*4; k.beginPath(); k.moveTo(X(0.578 + s*0.006), Y(0.452 + t*0.02)); k.bezierCurveTo(X(0.578 + s*(0.040 + t*0.012)), Y(0.47), X(0.578 + s*(0.044 + t*0.018)), Y(0.62), X(0.578 + s*(0.036 + t*0.036 + r()*0.008)), Y(0.78 + r()*0.10)); k.stroke(); }
    ell(k, 0.808, 0.300, 0.060, 0.070, '#141110'); hair(0.808, 0.315, 0.063, 0.088, 90, 0.10, 18); for (let i = 0; i < 24; i++) { k.strokeStyle = 'rgba(18,15,14,.8)'; k.lineWidth = 6; const x = 0.760 + r()*0.10; k.beginPath(); k.moveTo(X(x), Y(0.27)); k.quadraticCurveTo(X(x - 0.01), Y(0.31), X(x - 0.004), Y(0.325 + r()*0.035)); k.stroke(); }
  });
  // 초점을 조금 흐리고 입자를 얹는다
  { const c = document.createElement('canvas'); c.width = w/2.6 | 0; c.height = h/2.6 | 0; const k = c.getContext('2d'); k.imageSmoothingQuality = 'high'; k.drawImage(g.canvas, 0, 0, c.width, c.height); g.globalAlpha = 0.8; g.drawImage(c, 0, 0, w, h); g.globalAlpha = 1; }
  for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,.05)' : 'rgba(255,246,226,.05)'; g.fillRect(r()*w, r()*h, 2, 2); }
  // 바랜 색과 얼룩
  g.fillStyle = 'rgba(120,92,52,.13)'; g.fillRect(0, 0, w, h); kit.blots(g, w, h, r, 24, 'rgba(40,30,14,.12)', 120);
  const v = g.createRadialGradient(w/2, h/2, h*0.35, w/2, h/2, w*0.64); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.40)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  // 오른쪽 얼굴을 여러 번 그어 지운 자국
  const cx = 0.808*w, cy = 0.385*h; g.lineCap = 'round';
  for (let i = 0; i < 54; i++) {
    const a = i < 40 ? r.pick([0.78, -0.80, 1.10, -1.12, 0.62, -0.62, 0.95]) + (r() - 0.5)*0.30 : r()*3.14, l = h*(0.13 + r()*0.25)*(i < 16 ? 1.25 : 0.80), ox = cx + (r() - 0.5)*h*0.13, oy = cy + (r() - 0.5)*h*0.16;
    const x0 = ox - Math.cos(a)*l, y0 = oy - Math.sin(a)*l, x1 = ox + Math.cos(a)*l, y1 = oy + Math.sin(a)*l, bx = ox + (r() - 0.5)*22, by = oy + (r() - 0.5)*22;
    const stroke = (c, t, d) => { g.strokeStyle = c; g.lineWidth = t; g.beginPath(); g.moveTo(x0 + d, y0 + d); g.quadraticCurveTo(bx + d, by + d, x1 + d, y1 + d); g.stroke(); };
    if (i % 5 === 0) stroke('rgba(204,192,170,.55)', 1.6, 2.0); stroke(`rgba(10,8,7,${0.74 + r()*0.26})`, 1.6 + r()*2.8, 0);
  }
}
