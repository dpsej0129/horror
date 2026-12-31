// 낡은 벽과 천장의 그림. 색과 요철(bump)을 같은 붓질로 함께 그려 벽지가 들뜨고 뜯긴 두께가 빛에 드러나게 한다.
// 5회차 거실(_s2-stretch.js)과 엔딩의 현관(entry.js)이 쓴다. 가로로는 이어 붙일 수 있다.
import { random, noise } from './_s2-kit.js';

const css = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const shade = (c, k) => c.map((v) => Math.min(255, v*k));

// size: 화소, span: 그 그림이 덮는 크기(m). tone: { base, light, dark, plaster, mold, drip } 각각 [r, g, b]
export function paintDecay(kit, { size, span, seed = 1, tone, grain = 1, mottle = 0.22, curl = 1, depth = 1, crease = 1, rough = 1, slit = 0, layers = 0, seams = 0, pattern = 0, stains = 40, drips = 0, molds = [], tears = [], chips = 0, wrinkles = 0, cracks = 0, moldTop = 0, moldLow = 0 }) {
  const { THREE } = kit, q = kit.low ? 0.5 : 1, [W, H] = size, s = W/span[0], r = random(seed);
  const make = () => { const c = document.createElement('canvas'); c.width = W*q; c.height = H*q; const g = c.getContext('2d'); g.scale(q, q); g.lineCap = g.lineJoin = 'round'; return g; };
  const c = make(), b = make();
  // 가로 끝에 걸친 그림은 반대쪽에도 그린다
  const wrap = (x, reach, fn) => { for (const d of [0, W, -W]) if (x + d + reach > 0 && x + d - reach < W) { for (const g of [c, b]) { g.save(); g.translate(d, 0); } fn(); for (const g of [c, b]) g.restore(); } };
  const soft = (g, x, y, rx, ry, color, a) => { g.save(); g.translate(x, y); g.scale(rx, ry); const k = g.createRadialGradient(0, 0, 0, 0, 0, 1); k.addColorStop(0, css(color, a)); k.addColorStop(0.55, css(color, a*0.45)); k.addColorStop(1, css(color, 0)); g.fillStyle = k; g.fillRect(-1, -1, 2, 2); g.restore(); };

  c.fillStyle = css(tone.base); c.fillRect(0, 0, W, H); b.fillStyle = 'rgb(128,128,128)'; b.fillRect(0, 0, W, H);

  /* 바랜 마름모 무늬 */
  if (pattern) { const d = 0.115*s; c.lineWidth = 0.010*s; for (let y = 0, j = 0; y < H + d; y += d*0.62, j++) for (let x = (j % 2)*d/2; x < W + d; x += d) { const a = pattern*Math.max(0, 0.6 + noise(x/s*1.3 + seed, y/s*1.3)*0.9); if (a < 0.01) continue; c.strokeStyle = css(shade(tone.base, 0.72), a); c.beginPath(); c.moveTo(x, y - d*0.21); c.lineTo(x + d*0.27, y); c.lineTo(x, y + d*0.21); c.lineTo(x - d*0.27, y); c.closePath(); c.stroke(); } }
  /* 넓은 얼룩 */
  for (let k = 0; k < stains; k++) { const x = r()*W, y = r()*H, w = (0.10 + r()*0.42)*s, h = w*(0.7 + r()*1.3), t = r() < 0.35 ? tone.light : tone.dark, a = 0.08 + r()*0.20; wrap(x, w, () => soft(c, x, y, w, h, t, a)); }
  /* 흘러내린 물 자국: 가는 줄이 모여 있다 */
  for (let k = 0; k < drips; k++) {
    const x0 = r()*W, y0 = r()**2*H*0.45, n = 2 + r()*7 | 0;
    for (let i = 0; i < n; i++) { const x = x0 + (r() - 0.5)*0.10*s, y = y0 + r()*0.05*H, l = H*(0.10 + r()**1.6*0.62), w = (0.0012 + r()**3*0.010)*s, a = 0.10 + r()*0.30, j = r()*9; wrap(x, 0.05*s, () => { const N = 9; let px = x; for (let m = 0; m < N; m++) { const t = m/N, nx = x + noise(j, t*4)*0.012*s; c.strokeStyle = css(tone.drip, a*(1 - t)**1.2); c.lineWidth = w*(1 - 0.5*t); c.beginPath(); c.moveTo(px, y + l*t); c.lineTo(nx, y + l*(t + 1/N)); c.stroke(); px = nx; } }); }
  }
  /* 벽지 이음매 */
  if (seams) for (let x = seams*0.31*s; x < W; x += seams*s) {
    for (let y = 0; y < H; y += 0.05*s) { const a = 0.5 + noise(x, y/s*3.1)*0.9, dx = noise(x + 3, y/s*2)*0.004*s; if (a < 0.15) continue; if (slit && a > 0.62) { c.fillStyle = css(shade(tone.mold, 0.5), slit*Math.min(1, (a - 0.62)*5)); c.fillRect(x + dx, y - 1, 0.0034*s, 0.052*s + 2); } c.lineWidth = Math.max(0.8, 0.0030*s*a); c.strokeStyle = css(tone.mold, 0.42*Math.min(1, a)); c.beginPath(); c.moveTo(x + dx, y); c.lineTo(x + dx, y + 0.052*s); c.stroke(); c.lineWidth = 0.0035*s; c.strokeStyle = css(tone.light, 0.30*Math.min(1, a)); c.beginPath(); c.moveTo(x + dx - 0.004*s, y); c.lineTo(x + dx - 0.004*s, y + 0.052*s); c.stroke(); b.lineWidth = 0.006*s; b.strokeStyle = `rgba(40,40,40,${0.6*Math.min(1, a)})`; b.beginPath(); b.moveTo(x + dx, y); b.lineTo(x + dx, y + 0.052*s); b.stroke(); }
  }
  /* 잔주름과 들뜬 자리 */
  for (let k = 0; k < wrinkles; k++) {
    const x = r()*W, y = r()*H, l = (0.02 + r()**2*0.11)*crease*s, a = Math.PI/2 + (r() - 0.5)*(r() < 0.25 ? 2.8 : 0.7), w = (0.0015 + r()*0.0035)*Math.sqrt(crease)*s, bend = (r() - 0.5)*l*(0.10 + 0.12/crease), ca = Math.cos(a), sa = Math.sin(a), line = (g, o) => { g.beginPath(); g.moveTo(x - ca*l/2 + o, y - sa*l/2 + o); g.quadraticCurveTo(x - sa*bend + o, y + ca*bend + o, x + ca*l/2 + o, y + sa*l/2 + o); g.stroke(); };
    wrap(x, l, () => { c.lineWidth = w; c.strokeStyle = css(tone.mold, 0.10 + 0.16*(k % 3)); line(c, w*0.7); c.strokeStyle = css(tone.light, 0.24); line(c, -w*0.4); b.lineWidth = w*2.6; b.strokeStyle = 'rgba(196,196,196,.55)'; line(b, 0); b.lineWidth = w; b.strokeStyle = 'rgba(56,56,56,.55)'; line(b, w*1.5); });
  }
  /* 갈라진 금 */
  for (let k = 0; k < cracks; k++) { let x = r()*W, y = r()*H, a = r()*6.28; const pts = [[x, y]], n = 8 + r()*16 | 0; for (let i = 0; i < n; i++) { a += (r() - 0.5)*1.1; x += Math.cos(a)*0.03*s; y += Math.sin(a)*0.03*s; pts.push([x, y]); } wrap(pts[0][0], 0.5*s, () => { for (const [g, st, w] of [[c, css(tone.mold, 0.50), 0.0022*s], [b, 'rgba(20,20,20,.8)', 0.004*s]]) { g.strokeStyle = st; g.lineWidth = w; g.beginPath(); pts.forEach(([u, v]) => g.lineTo(u, v)); g.stroke(); } }); }

  /* 뜯긴 자리: 안쪽은 회벽, 위와 왼쪽은 그늘, 아래쪽 가장자리는 말려 올라온 벽지 */
  function tear(x, y, rx, ry, id, thin = false) { // thin: 색이 거의 같은 얇은 층이 겹쳐 벗겨진 자리
    // 모서리가 둥근 사각형을 잡음으로 밀어 종이가 찢긴 윤곽을 만든다
    const N = Math.round(Math.min(220, 50 + Math.max(rx, ry)*1.6)), out = [], edge = [], m = Math.min(rx, ry), f = 1/m;
    for (let i = 0; i < N; i++) {
      const a = i/N*Math.PI*2, ca = Math.cos(a), sa = Math.sin(a), e = (Math.abs(ca)**3 + Math.abs(sa)**3)**(-1/3), u = ca*e*rx, v = sa*e*ry; let du = 0, dv = 0;
      for (const [k, w] of [[0.55, 0.62*rough], [1.7, 0.30*rough], [5.2, 0.13*rough], [14, 0.055]]) { du += w*noise(u*f*k + id, v*f*k, k); dv += w*noise(u*f*k + id, v*f*k, k + 9)*1.25; }
      out.push([x + u*(1 - 0.25*Math.max(0, sa)) + du*m, y + v + dv*m]); edge.push([ca, sa]);
    }
    const big = Math.max(rx, ry), T = Math.min(0.022*s, 0.15*big + 0.002*s)*(thin ? 0.22 : 1), path = (g, list, dx = 0, dy = 0) => { g.beginPath(); list.forEach(([u, v]) => g.lineTo(u + dx, v + dy)); g.closePath(); };
    // 말린 벽지: 아래와 옆에서 두꺼워진다
    const lip = out.map(([u, v], i) => { const [ca, sa] = edge[i], t = Math.max(0, 0.35 + 0.65*sa)*(0.35 + 0.9*Math.max(0, noise(i*0.19 + id, 5)))*T; return [u + ca*t, v + sa*t*1.4]; });
    wrap(x, big*2, () => {
      c.fillStyle = css(tone.mold, 0.34); path(c, lip, T*0.22, T*0.42); c.fill(); c.fillStyle = css(shade(tone.light, 1.06), 0.92*curl); path(c, lip); c.fill();
      c.fillStyle = thin ? css(shade(noise(id*3.7, id) > 0 ? tone.light : tone.dark, 1), 0.10 + 0.22*Math.abs(noise(id*2.3, id + 4))) : css(shade(tone.plaster, 0.80 + 0.5*Math.abs(noise(id*3.7, id)))); path(c, out); c.fill();
      b.fillStyle = thin ? 'rgb(150,150,150)' : 'rgb(214,214,214)'; path(b, lip); b.fill(); b.fillStyle = thin ? 'rgb(118,118,118)' : 'rgb(84,84,84)'; path(b, out); b.fill();
      for (const g of [c, b]) { g.save(); path(g, out); g.clip(); }
      const n = 10 + big/s*90 | 0, p = random(id*977 | 0); for (let i = 0; i < (thin ? 0 : n); i++) { const u = x + (p() - 0.5)*rx*2.6, v = y + (p() - 0.5)*ry*2.6, w = (0.006 + p()*0.05)*s; soft(c, u, v, w, w*(0.7 + p()), p() < 0.5 ? shade(tone.plaster, 1 - 0.45*depth) : shade(tone.plaster, 1.35), 0.32); soft(b, u, v, w*0.6, w*0.6, p() < 0.5 ? [30, 30, 30] : [150, 150, 150], 0.4); }
      for (const [w, a] of [[T*1.6, 0.16], [T*0.9, 0.26], [T*0.4, 0.42]]) { c.lineWidth = w; c.strokeStyle = css(tone.mold, a*depth*(thin ? 0.8 : 1)); path(c, out, w*0.42, w*0.52); c.stroke(); }
      for (const g of [c, b]) g.restore();
    });
  }
  for (let k = 0; k < layers; k++) { const t = (0.05 + r()**1.6*0.24)*s; tear(r()*W, r()*H, t*(0.4 + r()*0.6), t*(0.8 + r()*1.1), r()*99, true); }
  for (const [u, v, w, h] of tears) tear(u*s, H - v*s, w*s/2, h*s/2, u*7 + v*3);
  for (let k = 0; k < chips; k++) { const t = (0.004 + r()**4*0.042)*s; tear(r()*W, r()*H, t*(0.5 + r()*0.5), t*(0.9 + r()*1.4), r()*99); }

  /* 곰팡이: 작은 점이 뭉친 것 */
  const cluster = (x, y, w, h, n, a) => wrap(x, w*2.4, () => {
    // 잡음이 높은 곳에만 찍어 얼룩의 윤곽이 들쭉날쭉해진다
    const p = random((x*13 + y*7) | 0), g = () => (p() + p() + p() - 1.5)/1.5, f = 9/s, at = (u, v) => noise(u*f + x, v*f*0.62, 3) + 0.6*noise(u*f*3.1, v*f*2.2 + y, 5);
    for (let i = 0; i < n/7; i++) { const u = x + g()*w*1.4, v = y + g()*h*1.4, k = at(u, v); if (k < -0.05) continue; const t = (0.02 + p()*0.05)*s; soft(c, u, v, t, t*1.5, tone.mold, a*0.34*Math.min(1, k*3 + 0.3)); }
    for (let i = 0; i < n*3; i++) { const u = x + g()*w*1.6, v = y + g()*h*1.6, k = at(u, v); if (k < 0.02*p()) continue; const t = (0.0008 + p()**5*0.0065)*s; c.fillStyle = css(tone.mold, a*(0.25 + p()*0.6)); c.beginPath(); c.ellipse(u, v, t, t*(0.8 + p()*1.4), p()*0.8, 0, 7); c.fill(); }
  });
  for (const [u, v, w, h, a = 0.8] of molds) cluster(u*s, H - v*s, w*s/2, h*s/2, 200 + w*h*3600 | 0, a);
  for (let k = 0; k < moldTop; k++) cluster(r()*W, r()**1.7*0.42*H, (0.05 + r()*0.16)*s, (0.04 + r()*0.22)*s, 160, 0.35 + r()*0.45);
  for (let k = 0; k < moldLow; k++) cluster(r()*W, H*(1 - r()**1.7*0.30), (0.05 + r()*0.16)*s, (0.04 + r()*0.16)*s, 160, 0.35 + r()*0.45);

  /* 잔 결 */
  if (grain) {
    const sheet = (px, k) => { const t = document.createElement('canvas'), n = t.width = Math.ceil(W/px), m = t.height = Math.ceil(H/px), g = t.getContext('2d'), im = g.createImageData(n, m), d = new Uint32Array(im.data.buffer), p = random(k); for (let i = 0; i < d.length; i++) { const v = p()*255 | 0; d[i] = 0xff000000 | v << 16 | v << 8 | v; } g.putImageData(im, 0, 0); return t; };
    [[b, 0.0085, 0.32, 'source-over'], [b, 0.0036, 0.22, 'source-over'], [c, 0.0034, 0.17, 'soft-light'], [c, 0.045, mottle/grain, 'soft-light']].forEach(([g, px, a, mode], k) => { g.save(); g.globalAlpha = a*grain; g.globalCompositeOperation = mode; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(sheet(px*s, k + seed), 0, 0, W, H); g.restore(); });
  }
  const tex = (g, srgb) => { const t = kit.track(new THREE.CanvasTexture(g.canvas)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = kit.low ? 2 : 8; return t; };
  return { map: tex(c, true), bump: tex(b, false) };
}
