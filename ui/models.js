// 추리 보드와 돌려 보기 화면에 쓰는 물건들. 단위는 미터, 전부 코드로 만든다.
// 방에 놓이는 실제 물건은 방 담당이 따로 만든다. 여기 것은 화면(UI) 안에서만 쓴다.
import { canvas2d, paint, rng } from './stage.js';

export const FONT = '"Nanum Myeongjo","NanumMyeongjo","AppleMyungjo","Batang",serif';
export const HAND = '"Nanum Pen Script","나눔손글씨 펜","Gaegu","NanumMyeongjo","AppleMyungjo","Batang",cursive';
const kits = new WeakMap();

export function getModels(stage) {
  if (kits.has(stage)) return kits.get(stage);
  const m = createModels(stage); kits.set(stage, m); return m;
}

function createModels(stage) {
  const { THREE } = stage, V = (x, y, z) => new THREE.Vector3(x, y, z), D = THREE.MathUtils.degToRad;
  const cache = new Map(), once = (k, f) => { if (!cache.has(k)) { const v = f(); if (v?.isMaterial) v.userData.shared = true; cache.set(k, v); } return cache.get(k); };
  // 돌려 보기가 끝난 물건을 정리한다. 나눠 쓰는 재질은 남긴다.
  function free(root) { root.traverse((o) => { o.geometry?.dispose(); const m = o.material; if (m && !m.userData.shared) { m.map?.dispose(); m.emissiveMap?.dispose(); m.dispose(); } }); }

  /* 도우미 */
  // 면의 방향에 맞춰 미터 단위 UV 를 붙인다
  function uvm(geo, turn = false) {
    const g = geo.index ? geo.toNonIndexed() : geo; const p = g.attributes.position, uv = new Float32Array(p.count*2), a = V(), b = V(), c = V(), n = V();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); n.copy(b).sub(a).cross(c.clone().sub(a));
      const x = Math.abs(n.x), y = Math.abs(n.y), z = Math.abs(n.z);
      [a, b, c].forEach((v, k) => { let s, t; if (x >= y && x >= z) { s = v.z; t = v.y; } else if (y >= z) { s = v.x; t = v.z; } else { s = v.x; t = v.y; } uv[(i + k)*2] = turn ? t : s; uv[(i + k)*2 + 1] = turn ? s : t; });
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
  }
  function rounded(w, h, d, r = 0.004, seg = 3) {
    const s = new THREE.Shape(), x = w/2 - r, y = h/2 - r, b = Math.min(r*0.6, d*0.3);
    s.absarc(x, y, r - b, 0, Math.PI/2); s.absarc(-x, y, r - b, Math.PI/2, Math.PI); s.absarc(-x, -y, r - b, Math.PI, Math.PI*1.5); s.absarc(x, -y, r - b, Math.PI*1.5, Math.PI*2);
    const g = new THREE.ExtrudeGeometry(s, { depth: d - b*2, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: seg, curveSegments: 6 }); g.translate(0, 0, -d/2 + b);
    return uvm(g);
  }
  const lathe = (pts, seg = 48) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  const tube = (pts, r, seg = 24, rad = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rad);
  const std = (o) => new THREE.MeshStandardMaterial(o);
  function mesh(geo, mat, at = [0, 0, 0], rot = [0, 0, 0], parent = null) { const m = new THREE.Mesh(geo, mat); m.position.set(...at); m.rotation.set(...rot); m.castShadow = m.receiveShadow = true; parent?.add(m); return m; }
  const group = (...kids) => { const g = new THREE.Group(); if (kids.length) g.add(...kids); return g; };
  function sheet(w, h, map, { bend = 0, props = {}, nx = 8, ny = 8 } = {}) { // 살짝 휜 종이 한 장. 뒷면은 따로 붙인다
    const g = new THREE.PlaneGeometry(w, h, nx, ny), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, bend*((p.getX(i)/w*2)**2)*0.6 + bend*((0.5 - p.getY(i)/h)**2)*0.4);
    g.computeVertexNormals(); return mesh(g, std({ map, roughness: 0.86, ...props }));
  }
  const tex = (w, h, draw) => { const [c, g] = canvas2d(w, h); draw(g, w, h); return stage.texture(c); };

  /* 공용 재질 */
  const M = {
    wood: () => once('wood', () => stage.material('trim', { size: [0.6, 0.6], px: 512, bump: 0.7 }, { roughness: 0.55 })),
    desk: () => once('desk', () => stage.material('desk', { size: [1.24, 0.62], px: 1024, bump: 0.8 }, { roughness: 0.5 })),
    plastic: (color, rough = 0.5) => once(`p${color}${rough}`, () => stage.material('plastic', { size: [0.3, 0.3], px: 512, bump: 0.25 }, { color, roughness: rough })),
    metal: (color, rough = 0.34) => once(`m${color}${rough}`, () => stage.material('metal', { size: [0.3, 0.3], px: 512, bump: 0.12 }, { color, roughness: rough, metalness: 0.92, envMap: env(), envMapIntensity: 1.1 })),
    fabric: (color) => once(`f${color}`, () => stage.material('fabric', { size: [0.2, 0.2], px: 512, bump: 0.4 }, { color, roughness: 0.96 })),
    flat: (color, rough = 0.6, props = {}) => once(`c${color}${rough}${JSON.stringify(props)}`, () => std({ color, roughness: rough, ...props })),
  };

  // 금속과 유리에 비칠 어두운 방: 위쪽 전구와 옆에서 드는 희미한 빛
  function env() {
    return once('env', () => {
      const s = new THREE.Scene(), g = new THREE.SphereGeometry(5, 32, 20);
      const m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
        fragmentShader: `varying vec3 v; void main(){ vec3 d = normalize(v); vec3 c = mix(vec3(0.030, 0.020, 0.012), vec3(0.16, 0.115, 0.070), smoothstep(-0.4, 0.9, d.y));
          c += vec3(9.0, 6.6, 3.9)*smoothstep(0.955, 0.985, dot(d, normalize(vec3(-0.25, 0.85, 0.5)))); c += vec3(0.75, 0.55, 0.35)*smoothstep(0.75, 0.95, dot(d, normalize(vec3(0.9, 0.2, 0.55)))); c += vec3(0.20, 0.22, 0.24)*smoothstep(0.8, 0.97, dot(d, normalize(vec3(-0.9, 0.1, 0.4)))); gl_FragColor = vec4(c, 1.0); }` });
      s.add(new THREE.Mesh(g, m)); const p = new THREE.PMREMGenerator(stage.renderer), t = p.fromScene(s, 0.015, 0.1, 20); p.dispose(); g.dispose(); m.dispose(); return t.texture;
    });
  }

  /* ---------------------------------------------------------------- 사람이 찍힌 사진 */
  // 사람을 작게 그려 크게 늘린다. 얼굴은 알아볼 수 없을 만큼만 흐리다.
  const PEOPLE = {
    seoyeon: { hair: '#17100b', long: true, skin: '#c79c7c', cloth: '#a99c86' },
    dohyun: { hair: '#1c140e', long: false, skin: '#bd8f6c', cloth: '#4a5a63' },
    third: { hair: '#120d09', long: false, fringe: true, skin: '#c09574', cloth: '#5c4436' },
  };
  function person(g, who, x, y, s, light = 1) { // (x, y) 얼굴 중심, s 얼굴 반지름
    const P = PEOPLE[who], shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map((v) => Math.round(v*k*light)).join(',')})`; };
    const E = (cx, cy, rx, ry, col) => { g.fillStyle = col; g.beginPath(); g.ellipse(x + cx*s, y + cy*s, rx*s, ry*s, 0, 0, 7); g.fill(); };
    if (P.long) { E(0, 0.55, 1.32, 1.9, shade(P.hair, 1)); }
    g.fillStyle = shade(P.cloth, 0.8); g.beginPath(); g.moveTo(x - 2.35*s, y + 5*s); g.quadraticCurveTo(x - 2.2*s, y + 1.75*s, x - 0.6*s, y + 1.45*s); g.lineTo(x + 0.6*s, y + 1.45*s); g.quadraticCurveTo(x + 2.2*s, y + 1.75*s, x + 2.35*s, y + 5*s); g.fill();
    g.fillStyle = shade(P.skin, 0.62); g.fillRect(x - 0.36*s, y + 0.7*s, 0.72*s, 1.0*s);
    E(0, -0.12, 1.08, 1.22, shade(P.hair, 1)); E(0, 0.14, 0.80, 1.02, shade(P.skin, 0.92)); E(0.16, 0.0, 0.5, 0.62, shade(P.skin, 1.12));
    E(-0.30, 0.05, 0.17, 0.09, 'rgba(24,14,8,.72)'); E(0.30, 0.05, 0.17, 0.09, 'rgba(24,14,8,.72)'); E(0, 0.62, 0.24, 0.07, 'rgba(96,40,30,.62)'); E(0.03, 0.32, 0.10, 0.10, 'rgba(110,66,44,.30)');
    g.fillStyle = shade(P.hair, 1); g.beginPath(); g.ellipse(x, y - 0.55*s, 0.98*s, 0.62*s, 0, Math.PI, 0); g.fill(); if (P.fringe) { for (const [a, b, c, d] of [[-0.62, -0.36, 0.30, 0.42], [-0.30, -0.50, 0.34, 0.34], [0.06, -0.56, 0.32, 0.27], [0.40, -0.50, 0.32, 0.33], [0.68, -0.34, 0.26, 0.42]]) E(a, b, c, d, shade(P.hair, 1)); }
  }
  const soften = (g, w, h, k) => { const [c, q] = canvas2d(Math.max(4, Math.round(w/k)), Math.max(4, Math.round(h/k))); q.imageSmoothingQuality = 'high'; q.drawImage(g.canvas, 0, 0, c.width, c.height); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, w, h); };

  // 셋이 찍은 사진. 오른쪽 얼굴만 긁혀 있다.
  function groupPhoto(g, w, h, { scratch = true, blur = 7 } = {}) {
    const b = g.createLinearGradient(0, 0, w, h); b.addColorStop(0, '#6b5a40'); b.addColorStop(0.5, '#8f7a57'); b.addColorStop(1, '#4b3d2a'); g.fillStyle = b; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c7b487'; g.fillRect(w*0.06, h*0.05, w*0.26, h*0.42); g.fillStyle = '#5d4c34'; g.fillRect(w*0.185, h*0.05, w*0.012, h*0.42); g.fillStyle = '#3a2d1d'; g.fillRect(w*0.72, h*0.10, w*0.20, h*0.9);
    const s = h*0.125; person(g, 'dohyun', w*0.27, h*0.40, s*1.04); person(g, 'third', w*0.735, h*0.415, s); person(g, 'seoyeon', w*0.50, h*0.47, s*0.95);
    soften(g, w, h, blur);
    if (scratch) {
      const r = rng(77); g.lineCap = 'round';
      for (let k = 0; k < 46; k++) { const a = -0.9 + r()*0.7 + (k % 3 ? 0 : 1.5), l = s*(0.6 + r()*1.25), cx = w*0.735 + (r() - 0.5)*s*1.3, cy = h*0.415 + (r() - 0.5)*s*1.8; g.strokeStyle = r() < 0.72 ? `rgba(232,218,186,${0.55 + r()*0.4})` : 'rgba(40,24,12,.6)'; g.lineWidth = w*(0.0016 + r()*0.0052); g.beginPath(); g.moveTo(cx - Math.cos(a)*l, cy - Math.sin(a)*l); g.lineTo(cx + Math.cos(a)*l*(0.6 + r()*0.4), cy + Math.sin(a)*l); g.stroke(); }
    }
    const t = g.createRadialGradient(w/2, h/2, h*0.3, w/2, h/2, h*0.95); t.addColorStop(0, 'rgba(60,36,14,.10)'); t.addColorStop(1, 'rgba(24,13,5,.66)'); g.fillStyle = t; g.fillRect(0, 0, w, h);
  }

  // 오래된 사진처럼 색을 뺀다
  const fade = (g, w, h, k) => { g.save(); g.globalCompositeOperation = 'saturation'; g.fillStyle = `rgba(128,128,128,${k})`; g.fillRect(0, 0, w, h); g.restore(); };

  // 보드에 붙은 이름 모를 사진들
  function strangePhoto(g, x, y, w, h, seed) {
    const r = rng(seed + 5), [c, q] = canvas2d(96, Math.round(96*h/w)), W = c.width, H = c.height, kind = seed % 5, warm = 0.95 + r()*0.75;
    q.fillStyle = `rgb(${Math.round(44*warm)},${Math.round(33*warm)},${Math.round(25*warm)})`; q.fillRect(0, 0, W, H);
    for (let k = 0; k < 9; k++) { const cx = r()*W, cy = r()*H, R = W*(0.12 + r()*0.4), gr = q.createRadialGradient(cx, cy, 0, cx, cy, R), l = r() < 0.5 ? [172, 146, 122] : [12, 9, 8]; gr.addColorStop(0, `rgba(${l},${0.16 + r()*0.46})`); gr.addColorStop(1, `rgba(${l},0)`); q.fillStyle = gr; q.fillRect(0, 0, W, H); }
    if (kind === 0 || kind === 3) person(q, ['seoyeon', 'dohyun', 'third'][seed % 3], W*(0.40 + r()*0.2), H*(0.42 + r()*0.1), H*0.19, 0.60 + r()*0.25);
    else if (kind === 1) { person(q, 'dohyun', W*0.34, H*0.5, H*0.13, 0.75); person(q, 'seoyeon', W*0.66, H*0.53, H*0.125, 0.8); }
    else if (kind === 2) { q.fillStyle = 'rgba(12,8,6,.85)'; q.fillRect(W*0.36, H*0.16, W*0.3, H*0.84); q.fillStyle = 'rgba(206,168,116,.55)'; q.fillRect(W*0.12, H*0.12, W*0.13, H*0.5); }
    else { q.fillStyle = 'rgba(196,166,122,.5)'; q.fillRect(W*0.2, H*0.55, W*0.6, H*0.07); q.fillStyle = 'rgba(14,9,6,.7)'; q.beginPath(); q.ellipse(W*0.5, H*0.42, W*0.16, H*0.26, 0, 0, 7); q.fill(); }
    for (let k = 0; k < 7; k++) { const cx = r()*W, l = r() < 0.55 ? [190, 170, 148] : [10, 8, 7], ww = W*(0.05 + r()*0.18), gr = q.createLinearGradient(cx - ww, 0, cx + ww, 0), a = 0.16 + r()*0.34; gr.addColorStop(0, `rgba(${l},0)`); gr.addColorStop(0.5, `rgba(${l},${a})`); gr.addColorStop(1, `rgba(${l},0)`); q.save(); q.translate(0, H/2); q.rotate((r() - 0.5)*0.5); q.fillStyle = gr; q.fillRect(-W, -H, W*3, H*2); q.restore(); }
    soften(q, W, H, 7 + (seed % 3)); soften(q, W, H, 3); fade(q, W, H, 0.34); q.globalCompositeOperation = 'multiply'; q.fillStyle = 'rgb(236,206,178)'; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'soft-light'; q.fillStyle = 'rgba(0,0,0,.12)'; q.fillRect(0, 0, W, H); q.globalCompositeOperation = 'source-over'; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, w, h);
     const v = g.createLinearGradient(x, y, x + w, y + h); v.addColorStop(0, 'rgba(255,238,206,.12)'); v.addColorStop(0.35, 'rgba(255,238,206,0)'); g.fillStyle = v; g.fillRect(x, y, w, h); g.restore();
  }

  /* 폴라로이드와 메모 한 장을 (x, y, w, h) 칸에 그린다 */
  function drawCard(g, x, y, w, h, type, seed, inner) {
    const r = rng(seed + 11); g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, w, h); g.clip();
    if (type === 'polaroid' || type === 'wide') {
      paint(g, w, h, seed, { base: '#b9b09d', stain: '#74624a', wear: 1.1 });
      const m = w*(type === 'wide' ? 0.055 : 0.075), foot = h*(type === 'wide' ? 0.12 : 0.215), iw = w - m*2, ih = h - m*1.1 - foot;
      if (inner) { g.save(); g.beginPath(); g.rect(m, m*1.1, iw, ih); g.clip(); inner(g, m, m*1.1, iw, ih); g.restore(); } else strangePhoto(g, m, m*1.1, iw, ih, seed);
      g.strokeStyle = 'rgba(40,28,14,.55)'; g.lineWidth = Math.max(1, w*0.006); g.strokeRect(m, m*1.1, iw, ih);
    } else if (type === 'sticky') { paint(g, w, h, seed, { base: '#b8a66e', stain: '#7a683f', wear: 0.6 }); const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, 'rgba(70,46,10,.26)'); s.addColorStop(0.2, 'rgba(70,46,10,0)'); g.fillStyle = s; g.fillRect(0, 0, w, h); inner?.(g, 0, 0, w, h);
    } else if (type === 'index') {
      paint(g, w, h, seed, { base: '#c6bcaa', stain: '#8b7b60', wear: 0.5 }); g.strokeStyle = 'rgba(92,84,86,.42)'; g.lineWidth = Math.max(1, h*0.007); for (let k = 2; k < 12; k++) { g.beginPath(); g.moveTo(0, h*k/12); g.lineTo(w, h*k/12); g.stroke(); }
      g.strokeStyle = 'rgba(150,60,46,.55)'; g.beginPath(); g.moveTo(w*0.14, 0); g.lineTo(w*0.14, h); g.stroke(); inner?.(g, 0, 0, w, h);
    } else {
      paint(g, w, h, seed, { base: type === 'grey' ? '#ada594' : '#b6aa8e', stain: type === 'grey' ? '#7a6f5a' : '#7a623c', wear: 1.2 });
      if (inner) inner(g, 0, 0, w, h); else if (seed % 3 === 0) { g.strokeStyle = 'rgba(58,42,22,.34)'; g.lineWidth = Math.max(1, h*0.006); for (let k = 0; k < 9; k++) { const yy = h*(0.2 + k*0.075); g.beginPath(); g.moveTo(w*0.13, yy); for (let t = 0.13; t < 0.86 - (k === 8 ? 0.3 : 0); t += 0.02) g.lineTo(w*t, yy + (r() - 0.5)*h*0.014); g.stroke(); } }
    }
    g.restore();
  }

  /* ---------------------------------------------------------------- 물건 */
  function cassetteFace(label, dark = false) {
    return tex(640, 410, (g, w, h) => {
      paint(g, w, h, label.length + 3, { base: dark ? '#4b4336' : '#8d8064', stain: '#2c2112', wear: 1 });
      g.fillStyle = '#16120d'; g.fillRect(w*0.045, h*0.075, w*0.91, h*0.70);
      g.save(); g.beginPath(); g.rect(w*0.06, h*0.095, w*0.88, h*0.66); g.clip(); g.translate(w*0.06, h*0.095); paint(g, w*0.88, h*0.66, 21, { base: '#cbb88f', stain: '#7a5a2c', wear: 1 }); g.restore();
      g.fillStyle = '#221b13'; g.fillRect(w*0.06, h*0.295, w*0.88, h*0.31); g.fillStyle = '#8c4a30'; g.fillRect(w*0.06, h*0.275, w*0.88, h*0.018);
      g.fillStyle = 'rgba(28,20,12,.86)'; g.font = `${Math.round(h*0.115)}px ${HAND}`; g.textBaseline = 'middle'; g.fillText(label, w*0.10, h*0.185);
      for (const x of [0.335, 0.665]) { g.fillStyle = '#b9ab8c'; g.beginPath(); g.arc(w*x, h*0.45, h*0.098, 0, 7); g.fill(); g.fillStyle = '#0d0a07'; g.beginPath(); g.arc(w*x, h*0.45, h*0.066, 0, 7); g.fill(); g.fillStyle = '#b9ab8c'; for (let k = 0; k < 6; k++) { const a = k/6*Math.PI*2 + x; g.fillRect(w*x + Math.cos(a)*h*0.055 - 4, h*0.45 + Math.sin(a)*h*0.055 - 4, 8, 8); } }
      g.fillStyle = '#0a0806'; g.fillRect(w*0.425, h*0.375, w*0.15, h*0.15); g.fillStyle = 'rgba(94,62,38,.9)'; g.fillRect(w*0.425, h*0.375, w*0.055, h*0.15);
      g.fillStyle = 'rgba(22,16,10,.55)'; g.beginPath(); g.moveTo(w*0.20, h); g.lineTo(w*0.235, h*0.80); g.lineTo(w*0.765, h*0.80); g.lineTo(w*0.80, h); g.fill();
      g.fillStyle = '#0c0906'; for (const [x, y] of [[0.3, 0.91], [0.42, 0.93], [0.58, 0.93], [0.7, 0.91], [0.03, 0.05], [0.97, 0.05], [0.03, 0.95], [0.97, 0.95]]) { g.beginPath(); g.arc(w*x, h*y, h*0.021, 0, 7); g.fill(); }
    });
  }
  function cassette(label = '증언', dark = false) {
    const w = 0.1, h = 0.064, body = mesh(rounded(w, h, 0.012, 0.003), M.plastic(dark ? '#4a4132' : '#8a7c60', 0.55));
    const face = mesh(new THREE.PlaneGeometry(w*0.97, h*0.96), once(`cf${label}${dark}`, () => std({ map: cassetteFace(label, dark), roughness: 0.6 })), [0, 0, 0.00625]); face.castShadow = false;
    const back = face.clone(); back.position.z = -0.00625; back.rotation.y = Math.PI; return group(body, face, back);
  }

  // 탁상용 녹음기. 목표 이미지의 책상 왼쪽에 있는 것
  function recorder() {
    const g = group(), W = 0.25, L = 0.30, H = 0.043, shell = M.plastic('#a19782', 0.55), black = M.plastic('#1b1712', 0.45);
    const top = mesh(rounded(W, L, H, 0.012), shell, [0, H/2 + 0.012, 0], [-Math.PI/2, 0, 0], g); top.name = 'body';
    mesh(rounded(W*0.98, L*0.99, 0.014, 0.008), black, [0, 0.007, 0], [-Math.PI/2, 0, 0], g);
    mesh(rounded(W*1.01, 0.012, 0.006, 0.002), M.metal('#6f6758', 0.4), [0, 0.026, L/2 + 0.001], [0, 0, 0], g);
    const y = H + 0.012;
    const grill = tex(512, 256, (q, w, h) => { paint(q, w, h, 9, { base: '#9c8f72', stain: '#54411f', wear: 1 }); for (let k = 0; k < 22; k++) { const yy = h*(0.05 + k*0.0425); q.fillStyle = '#0f0c08'; q.fillRect(w*0.03, yy, w*0.94, h*0.021); q.fillStyle = 'rgba(255,244,210,.25)'; q.fillRect(w*0.03, yy + h*0.021, w*0.94, 1.5); } });
    const G = mesh(new THREE.PlaneGeometry(W*0.90, L*0.42), std({ map: grill, roughness: 0.6 }), [0, y + 0.0008, -L*0.255], [-Math.PI/2, 0, 0], g); G.castShadow = false;
    // 카세트가 보이는 창
    mesh(rounded(W*0.90, L*0.235, 0.006, 0.004), black, [0, y + 0.001, L*0.10], [-Math.PI/2, 0, 0], g);
    const tape = cassette('증언', true); tape.rotation.x = -Math.PI/2; tape.position.set(-W*0.06, y + 0.0002, L*0.10); tape.scale.set(1.18, 0.86, 0.9); g.add(tape);
    const glass = mesh(new THREE.PlaneGeometry(W*0.62, L*0.18), std({ color: 0x1c1712, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.38, envMap: env(), envMapIntensity: 1.4 }), [-W*0.06, y + 0.0092, L*0.10], [-Math.PI/2, 0, 0], g); glass.castShadow = false;
    const reels = [-1, 1].map((s) => { const r = group(); for (let k = 0; k < 3; k++) mesh(new THREE.BoxGeometry(0.013, 0.0014, 0.0022), M.flat('#d8caa4', 0.6), [0, 0, 0], [0, k*Math.PI/3, 0], r); r.position.set(-W*0.06 + s*0.0195, y + 0.0078, L*0.097); g.add(r); return r; });
    // 버튼 여섯 개, 첫 번째만 붉은색
    const keys = []; for (let k = 0; k < 6; k++) { const b = mesh(rounded(W*0.128, 0.040, 0.020, 0.003), k ? M.plastic('#3a352c', 0.5) : M.plastic('#98261d', 0.5), [-W*0.36 + k*W*0.136, y + 0.0010, L*0.395], [-Math.PI/2 + 0.12, 0, 0], g); b.userData.y = b.position.y; keys.push(b); }
    const mark = tex(256, 32, (q, w, h) => { q.fillStyle = '#9c8f72'; q.fillRect(0, 0, w, h); q.fillStyle = '#2a2116'; q.font = `600 15px ${FONT}`; ['녹음', '재생', '되감기', '감기', '멈춤', '꺼내기'].forEach((t, k) => q.fillText(t, 8 + k*42, 21)); });
    const K = mesh(new THREE.PlaneGeometry(W*0.78, 0.012), std({ map: mark, roughness: 0.7 }), [-W*0.04, y + 0.0009, L*0.262], [-Math.PI/2, 0, 0], g); K.castShadow = false;
    for (let k = 0; k < 2; k++) mesh(new THREE.CylinderGeometry(0.0055, 0.006, 0.006, 20), M.metal('#8f8877', 0.35), [W*0.36, y + 0.003, L*(0.06 + k*0.08)], [0, 0, 0], g);
    g.userData = { reels, keys, play(on) { keys[1].position.y = keys[1].userData.y - (on ? 0.006 : 0); }, spin(dt) { reels.forEach((r) => { r.rotation.y -= dt*2.6; }); } };
    return g;
  }

  function clock() {
    const g = group(), R = 0.155, brown = M.wood();
    mesh(lathe([[R*0.90, 0.030], [R*0.96, 0.036], [R*1.03, 0.032], [R*1.09, 0.020], [R*1.10, 0.004], [R*1.08, -0.012], [R*1.0, -0.018], [0, -0.018]], 72), M.flat('#3a2213', 0.42), [0, 0, 0], [Math.PI/2, 0, 0], g);
    const face = tex(1024, 1024, (q, w, h) => {
      paint(q, w, h, 13, { base: '#cfc09a', stain: '#7a5a2a', wear: 1.6 }); q.translate(w/2, h/2); q.fillStyle = q.strokeStyle = '#1d150c';
      q.lineWidth = 5; q.beginPath(); q.arc(0, 0, w*0.455, 0, 7); q.stroke();
      for (let k = 0; k < 60; k++) { q.save(); q.rotate(k*Math.PI/30); q.fillRect(-(k % 5 ? 1.5 : 5), -w*0.445, k % 5 ? 3 : 10, k % 5 ? 14 : 34); q.restore(); }
      q.font = `700 94px ${FONT}`; q.textAlign = 'center'; q.textBaseline = 'middle'; for (let k = 1; k <= 12; k++) { const a = k*Math.PI/6; q.fillText(String(k), Math.sin(a)*w*0.348, -Math.cos(a)*w*0.348 + 6); }
      const v = q.createRadialGradient(0, 0, w*0.25, 0, 0, w*0.5); v.addColorStop(0, 'rgba(70,40,10,0)'); v.addColorStop(1, 'rgba(50,28,8,.42)'); q.fillStyle = v; q.fillRect(-w/2, -h/2, w, h);
    });
    const F = mesh(new THREE.CircleGeometry(R*0.94, 64), std({ map: face, roughness: 0.75 }), [0, 0, 0.012], [0, 0, 0], g); F.castShadow = false;
    const ink = M.flat('#15100a', 0.45), hand = (len, w, turn, z, mat = ink) => { const s = new THREE.Shape(); s.moveTo(-w, -len*0.18); s.lineTo(-w*1.5, len*0.6); s.lineTo(0, len); s.lineTo(w*1.5, len*0.6); s.lineTo(w, -len*0.18); const m = mesh(new THREE.ExtrudeGeometry(s, { depth: 0.0016, bevelEnabled: false }), mat, [0, 0, z], [0, 0, -turn*Math.PI*2], g); return m; };
    hand(R*0.50, 0.0042, (10 + 10/60)/12, 0.017); hand(R*0.76, 0.0030, 10/60, 0.0195); const sec = hand(R*0.80, 0.0010, 38/60, 0.022, M.flat('#8e2a1c', 0.5));
    mesh(new THREE.SphereGeometry(0.006, 20, 14), M.metal('#8a7a55', 0.4), [0, 0, 0.0235], [0, 0, 0], g).scale.z = 0.5;
    const glass = mesh(new THREE.SphereGeometry(R*2.4, 48, 24, 0, Math.PI*2, 0, 0.395), std({ color: 0xffffff, roughness: 0.08, transparent: true, opacity: 0.07, envMap: env(), envMapIntensity: 2.2 }), [0, 0, 0.034 - R*2.4], [Math.PI/2, 0, 0], g); glass.castShadow = glass.receiveShadow = false;
    // 뒷면: 건전지 상자와 이름 스티커
    const back = tex(1024, 1024, (q, w, h) => {
      paint(q, w, h, 31, { base: '#3a3128', stain: '#120d08', wear: 1 }); q.translate(w/2, h/2);
      q.fillStyle = '#1a1510'; q.fillRect(-150, -250, 300, 210); q.strokeStyle = '#4c4236'; q.lineWidth = 6; q.strokeRect(-150, -250, 300, 210);
      const tag = (x, y, a, t) => { q.save(); q.translate(x, y); q.rotate(a); q.fillStyle = '#d2c39c'; q.fillRect(-120, -46, 240, 92); q.strokeStyle = '#a2432e'; q.lineWidth = 5; q.strokeRect(-112, -38, 224, 76); q.fillStyle = '#1d140c'; q.font = `64px ${HAND}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, 0, 4); q.restore(); };
      tag(-215, 90, -0.06, '도현'); tag(70, 110, 0.05, '서연');
      q.save(); q.translate(-40, 260); q.rotate(-0.09); q.fillStyle = 'rgba(196,180,140,.28)'; q.fillRect(-120, -46, 240, 92); const r = rng(8); q.fillStyle = '#cdbd95'; for (let k = 0; k < 16; k++) { q.beginPath(); q.moveTo(-120 + r()*60, -46 + r()*92); q.lineTo(-120 + r()*90, -46 + r()*92); q.lineTo(-120 + r()*50, -46 + r()*92); q.fill(); } q.restore();
    });
    const B = mesh(new THREE.CircleGeometry(R*1.0, 64), std({ map: back, roughness: 0.7 }), [0, 0, -0.0185], [0, Math.PI, 0], g); B.castShadow = false;
    mesh(rounded(0.092, 0.064, 0.014, 0.004), M.plastic('#2a251e', 0.5), [0, R*0.29, -0.0235], [0, 0, 0], g); void brown;
    g.userData = { frame(dt, t) { sec.rotation.z = -(38/60)*Math.PI*2 + (Math.sin(t*9) > 0.55 ? 0.035*Math.abs(Math.sin(t*37)) : 0); } };
    return g;
  }

  function photo() {
    const g = group(), w = 0.20, h = 0.142;
    const f = tex(1024, 727, (q, W, H) => { paint(q, W, H, 3, { base: '#ddd0b2', stain: '#87683a', wear: 0.7 }); const [c, p] = canvas2d(W - 72, H - 72); groupPhoto(p, c.width, c.height); q.drawImage(c, 36, 36); });
    const b = tex(1024, 727, (q, W, H) => {
      paint(q, W, H, 4, { base: '#c9b991', stain: '#7d5a2b', wear: 1.5 }); q.fillStyle = 'rgba(44,34,52,.84)'; q.font = `92px ${HAND}`; q.fillText('이사 온 날', W*0.12, H*0.33); q.fillText('도현, 서연, 그리고', W*0.12, H*0.54);
      const r = rng(5); for (let k = 0; k < 60; k++) { q.strokeStyle = r() < 0.6 ? 'rgba(214,198,158,.9)' : 'rgba(52,38,30,.5)'; q.lineWidth = 2 + r()*7; const x = W*(0.13 + r()*0.24), y = H*(0.66 + r()*0.13); q.beginPath(); q.moveTo(x, y); q.lineTo(x + 40 + r()*70, y + (r() - 0.5)*60); q.stroke(); }
    });
    g.add(sheet(w, h, f, { bend: 0.010 })); const B = sheet(w, h, b, { bend: -0.010 }); B.rotation.y = Math.PI; B.position.z = -0.0006; g.add(B); return g;
  }

  function trophy({ size = 1, name = '최우수상\n도현', tone = '#b08a3c', plate = true } = {}) {
    const g = group(), gold = M.metal(tone, 0.32);
    mesh(rounded(0.082, 0.082, 0.050, 0.004), M.flat('#3a2416', 0.34, { metalness: 0.05 }), [0, 0.025, 0], [-Math.PI/2, 0, 0], g); mesh(rounded(0.066, 0.066, 0.014, 0.003), M.wood(), [0, 0.057, 0], [-Math.PI/2, 0, 0], g);
    mesh(lathe([[0, 0.063], [0.026, 0.063], [0.027, 0.067], [0.017, 0.073], [0.0075, 0.083], [0.0060, 0.100], [0.0105, 0.107], [0.0110, 0.111], [0.0060, 0.118], [0.0085, 0.126], [0.024, 0.138], [0.036, 0.158], [0.0425, 0.186], [0.0440, 0.214], [0.0465, 0.222], [0.0465, 0.225], [0.0435, 0.225], [0.0415, 0.214], [0.039, 0.186], [0.031, 0.160], [0, 0.146]], 64), gold, [0, 0, 0], [0, 0, 0], g);
    for (const s of [-1, 1]) mesh(tube([V(s*0.0415, 0.206, 0), V(s*0.060, 0.212, 0), V(s*0.071, 0.196, 0), V(s*0.064, 0.170, 0), V(s*0.046, 0.158, 0), V(s*0.034, 0.156, 0)], 0.0036, 40, 10), gold, [0, 0, 0], [0, 0, 0], g);
    const star = new THREE.Shape(); for (let k = 0; k < 10; k++) { const a = k*Math.PI/5 + Math.PI/2, r = k % 2 ? 0.0062 : 0.0140; star[k ? 'lineTo' : 'moveTo'](Math.cos(a)*r, Math.sin(a)*r); }
    mesh(new THREE.ExtrudeGeometry(star, { depth: 0.002, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 2 }), gold, [0, 0.196, 0.0440], [-0.10, 0, 0], g);
    if (plate) {
      const t = tex(512, 288, (q, W, H) => { paint(q, W, H, 7, { base: '#a58a4a', stain: '#4a3510', wear: 1.2 }); q.strokeStyle = 'rgba(40,26,8,.7)'; q.lineWidth = 6; q.strokeRect(16, 16, W - 32, H - 32); q.fillStyle = '#1f1507'; q.textAlign = 'center'; q.textBaseline = 'middle'; const l = name.split('\n'); l.forEach((s, k) => { q.font = `700 ${k ? 84 : 70}px ${FONT}`; q.fillText(s, W/2, H*(l.length > 1 ? 0.31 + k*0.38 : 0.5)); }); });
      mesh(new THREE.PlaneGeometry(0.060, 0.0338), std({ map: t, roughness: 0.42, metalness: 0.45, envMap: env() }), [0, 0.025, 0.0414], [0, 0, 0], g).castShadow = false;
    }
    const felt = mesh(new THREE.PlaneGeometry(0.074, 0.074), M.fabric('#28402f'), [0, -0.0004, 0], [Math.PI/2, 0, 0], g); felt.castShadow = false; g.scale.setScalar(size); return g;
  }

  function shelf() {
    const g = group(), W = 0.62, dep = 0.17;
    mesh(rounded(W, dep, 0.022, 0.003), M.wood(), [0, -0.011, 0], [-Math.PI/2, 0, 0], g); mesh(rounded(W, 0.36, 0.014, 0.003), M.wood(), [0, 0.13, -dep/2 - 0.005], [0, 0, 0], g);
    const dust = tex(1024, 280, (q, w, h) => {
      const d = q.createImageData(w, h), r = rng(3); for (let i = 0; i < d.data.length; i += 4) { const k = 150 + r()*50; d.data[i] = k; d.data[i + 1] = k*0.93; d.data[i + 2] = k*0.80; d.data[i + 3] = 96 + r()*70; } q.putImageData(d, 0, 0);
      const px = (m) => m/W*w, cx = w*0.5, cy = h*0.52, s = px(0.084); q.globalCompositeOperation = 'destination-out'; q.fillStyle = 'rgba(0,0,0,.97)'; q.fillRect(cx - s/2, cy - s/2, s, s);
      q.fillStyle = 'rgba(0,0,0,.45)'; q.beginPath(); q.moveTo(cx - s*0.42, cy + s/2); q.lineTo(cx + s*0.40, cy + s/2); q.lineTo(cx + s*0.55, h); q.lineTo(cx - s*0.30, h); q.fill(); // 앞으로 끌어낸 자국
    });
    const Dm = mesh(new THREE.PlaneGeometry(W*0.985, dep*0.97), std({ map: dust, transparent: true, roughness: 1 }), [0, 0.0006, 0], [-Math.PI/2, 0, 0], g); Dm.castShadow = false;
    for (const [x, s, t, n] of [[-0.225, 0.92, '#8d8574', '우수상'], [-0.115, 1.0, '#a8843a', '최우수상'], [0.118, 0.86, '#9a6b3c', '장려상'], [0.222, 0.98, '#a8843a', '최우수상']]) { const T = trophy({ size: s, tone: t, name: n }); T.position.set(x, 0, 0.004); T.rotation.y = x*0.7; g.add(T); }
    g.position.y = -0.06; return group(g);
  }

  function frame() {
    const g = group(), w = 0.26, h = 0.34, b = 0.026, wood = M.wood();
    for (const [x, y, l, r] of [[0, h/2 - b/2, w, 0], [0, -h/2 + b/2, w, 0], [-w/2 + b/2, 0, h, 1], [w/2 - b/2, 0, h, 1]]) mesh(rounded(l, b, 0.022, 0.005), wood, [x, y, 0], [0, 0, r*Math.PI/2], g);
    const paperT = tex(720, 980, (q, W, H) => {
      paint(q, W, H, 15, { base: '#d6c8a4', stain: '#8d6a34', wear: 1 }); q.strokeStyle = 'rgba(126,88,30,.75)'; q.lineWidth = 9; q.strokeRect(54, 54, W - 108, H - 108); q.lineWidth = 2; q.strokeRect(74, 74, W - 148, H - 148);
      q.fillStyle = '#22180c'; q.textAlign = 'center'; q.font = `700 104px ${FONT}`; q.fillText('상  장', W/2, 262); q.font = `700 52px ${FONT}`; q.fillText('최우수상', W/2, 392); q.fillText('도  현', W/2, 476); q.font = `34px ${FONT}`; ['위 사람은 뛰어난 작품으로', '많은 이의 모범이 되었으므로', '이 상장을 드립니다.'].forEach((t, k) => q.fillText(t, W/2, 592 + k*56));
      q.fillStyle = 'rgba(160,44,30,.72)'; q.fillRect(W/2 + 116, 786, 78, 78); q.fillStyle = '#d6c8a4'; q.font = `700 30px ${FONT}`; q.fillText('심사', W/2 + 155, 836);
    });
    mesh(new THREE.PlaneGeometry(w - b*1.6, h - b*1.6), std({ map: paperT, roughness: 0.85 }), [0, 0, -0.002], [0, 0, 0], g);
    const crack = tex(720, 980, (q, W, H) => { // 한 점에서 퍼진 금과 떨어져 나간 조각
      const r = rng(41), cx = W*0.62, cy = H*0.36, rays = []; q.fillStyle = 'rgba(210,220,214,.05)'; q.fillRect(0, 0, W, H); q.lineCap = 'round';
      for (let k = 0; k < 15; k++) { let a = k/15*6.283 + r()*0.3, x = cx, y = cy; const pts = [[x, y]]; for (let j = 0; j < 9; j++) { a += (r() - 0.5)*0.34; const l = 30 + r()*85; x += Math.cos(a)*l; y += Math.sin(a)*l; pts.push([x, y]); } rays.push(pts); for (const [c, lw, o] of [['rgba(20,16,10,.55)', 3, 2], ['rgba(244,248,240,.85)', 1.8, 0]]) { q.strokeStyle = c; q.lineWidth = lw; q.beginPath(); pts.forEach(([X, Y], i) => q[i ? 'lineTo' : 'moveTo'](X + o, Y + o)); q.stroke(); } }
      q.strokeStyle = 'rgba(240,246,238,.62)'; q.lineWidth = 1.5; for (const j of [1, 2, 4]) { q.beginPath(); rays.forEach((p, i) => { const [X, Y] = p[j]; q[i ? 'lineTo' : 'moveTo'](X, Y); }); q.closePath(); q.stroke(); }
      q.globalCompositeOperation = 'destination-out'; for (const i of [2, 7, 11]) { const a = rays[i], c = rays[(i + 1) % rays.length]; q.beginPath(); q.moveTo(...a[1]); q.lineTo(...a[4]); q.lineTo(...c[4]); q.lineTo(...c[1]); q.fill(); }
    });
    const gl = mesh(new THREE.PlaneGeometry(w - b*1.6, h - b*1.6), std({ map: crack, transparent: true, roughness: 0.12, envMap: env(), envMapIntensity: 0.8 }), [0, 0, 0.005], [0, 0, 0], g); gl.castShadow = false;
    const back = tex(720, 980, (q, W, H) => { paint(q, W, H, 18, { base: '#8a6c44', stain: '#3b2510', wear: 1.6 }); q.fillStyle = 'rgba(38,32,30,.82)'; q.font = `80px ${HAND}`; q.fillText('세 번째 최우수상!', W*0.13, H*0.40); q.fillText('이번에도 셋이', W*0.13, H*0.50); q.fillText('같이 축하하기.', W*0.13, H*0.60); });
    mesh(new THREE.PlaneGeometry(w - b, h - b), std({ map: back, roughness: 0.95 }), [0, 0, -0.0112], [0, Math.PI, 0], g); g.rotation.z = 0.05; return group(g);
  }

  /* 운동화: 단면을 앞뒤로 이어 붙인 갑피 + 밑창. dir 1 오른발, -1 왼발 */
  function shoe(dir = 1, color = '#b7aa90', dusty = true) {
    const g = group(), L = 0.265, N = 34, S = 12, lerp = THREE.MathUtils.lerp, ss = THREE.MathUtils.smoothstep;
    const half = (t) => 0.0465*Math.pow(Math.sin(Math.PI*Math.min(1, 0.045 + t*0.965)), 0.36)*(t < 0.45 ? 0.80 + 0.06*Math.sin(t*6) : lerp(0.85, 1.02, ss(t, 0.45, 0.72))); // 뒤꿈치 0 → 발끝 1
    const mid = (t) => dir*0.010*Math.sin((t - 0.25)*2.6), z = (t) => (t - 0.5)*L;
    const height = (t) => t < 0.42 ? 0.078 + 0.012*ss(0.12 - t, 0, 0.12) - 0.012*Math.sin(t/0.42*Math.PI) : lerp(0.081, 0.040, ss(t, 0.42, 0.82))*(t > 0.90 ? Math.sqrt(Math.max(0, 1 - ((t - 0.90)/0.108)**2)) : 1);
    const opening = (t) => t < 0.03 ? 0.0 + t/0.03*0.020 : t < 0.50 ? lerp(0.027, 0.0235, t/0.5)*Math.min(1, 0.72 + t*4) : lerp(0.0235, 0, ss(t, 0.50, 0.60));
    const build = (inner) => { // 양쪽 옆면을 밑창에서 위까지 쌓는다
      const pos = [], idx = [], uv = [];
      for (const side of [-1, 1]) for (let i = 0; i <= N; i++) { const t = i/N, w = half(t) - (inner ? 0.0035 : 0), h = height(t), o = Math.min(opening(t), w*0.98); for (let j = 0; j <= S; j++) { const a = j/S*Math.PI/2, n = 0.62; const x = o + (w - o)*Math.pow(Math.cos(a), n), y = h*Math.pow(Math.sin(a), 0.80) + (inner ? 0.001 : 0); const bulge = Math.sin(a*2)*0.002; pos.push(mid(t) + side*(x + bulge), 0.020 + y, z(t)); uv.push(t*L, j/S*0.1 + (side > 0 ? 0.5 : 0)); } }
      const row = S + 1; for (let s = 0; s < 2; s++) for (let i = 0; i < N; i++) for (let j = 0; j < S; j++) { const a = s*(N + 1)*row + i*row + j, b = a + row; if ((s === 1) !== inner) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setIndex(idx); G.computeVertexNormals(); return G;
    };
    const cloth = M.fabric(color), dark = M.flat('#17120d', 0.95), rubber = M.plastic(dusty ? '#b3a689' : '#cfc4ab', 0.8);
    mesh(build(false), cloth, [0, 0, 0], [0, 0, 0], g); mesh(build(true), dark, [0, 0, 0], [0, 0, 0], g).castShadow = false;
    // 밑창
    const out = new THREE.Shape(), pts = []; for (let i = 0; i <= 40; i++) { const t = i/40; pts.push([mid(t) + half(t) + 0.0035, z(t)*1.018]); } for (let i = 40; i >= 0; i--) { const t = i/40; pts.push([mid(t) - half(t) - 0.0035, z(t)*1.018]); }
    pts.forEach(([x, y], k) => out[k ? 'lineTo' : 'moveTo'](x, -y)); out.closePath();
    const sole = new THREE.ExtrudeGeometry(out, { depth: 0.020, bevelEnabled: true, bevelSize: 0.0016, bevelThickness: 0.002, bevelSegments: 2 }); mesh(uvm(sole), rubber, [0, 0.002, 0], [-Math.PI/2, 0, 0], g);
    const tread = tex(256, 640, (q, w, h) => { paint(q, w, h, 6, { base: '#51442f', stain: '#1e150a', wear: 1.4 }); q.strokeStyle = 'rgba(16,11,6,.8)'; q.lineWidth = 6; for (let y = 10; y < h; y += 22) { q.beginPath(); for (let x = 0; x <= w; x += 16) q.lineTo(x, y + (x/16 % 2 ? 9 : 0)); q.stroke(); } const e = q.createRadialGradient(w/2, h*0.10, 8, w/2, h*0.10, h*0.17); e.addColorStop(0, 'rgba(190,172,132,.95)'); e.addColorStop(1, 'rgba(190,172,132,0)'); q.fillStyle = e; q.fillRect(0, 0, w, h*0.4); });
    const TG = new THREE.ShapeGeometry(out), tp = TG.attributes.position, tu = TG.attributes.uv; for (let i = 0; i < tp.count; i++) tu.setXY(i, tp.getX(i)/0.12 + 0.5, 0.5 + tp.getY(i)/0.28); mesh(TG, std({ map: tread, roughness: 0.95, side: THREE.BackSide }), [0, -0.0003, 0], [-Math.PI/2, 0, 0], g).castShadow = false;
    // 앞코 고무, 혀, 신발끈
    const tg = new THREE.PlaneGeometry(0.044, 0.115, 6, 14), tgp = tg.attributes.position; for (let i = 0; i < tgp.count; i++) { const u = tgp.getX(i)/0.022, v = tgp.getY(i)/0.115 + 0.5, t = lerp(0.60, 0.27, v); tgp.setXYZ(i, mid(t) + u*0.020*(0.8 + v*0.3), 0.020 + height(t)*(0.985) + v*v*0.030 + 0.0015 - u*u*0.004, z(t)); } tg.computeVertexNormals(); mesh(tg, once(`tg${color}`, () => { const m = M.fabric(color).clone(); m.side = THREE.DoubleSide; return m; }), [0, 0, 0], [0, 0, 0], g);
    const lace = M.fabric('#cfc3a6'); for (let k = 0; k < 6; k++) { const t = 0.325 + k*0.050, y = 0.020 + height(t) + 0.0035, w = Math.max(0.012, opening(t) + 0.0045), t2 = t + 0.028, y2 = 0.020 + height(t2) + 0.0028; for (const s of [-1, 1]) mesh(tube([V(mid(t) - s*w, y - 0.004, z(t)), V(mid(t), y + 0.003 + s*0.0008, z((t + t2)/2)), V(mid(t2) + s*w*0.96, y2 - 0.004, z(t2))], 0.0021, 10, 6), lace, [0, 0, 0], [0, 0, 0], g); }
    for (const s of [-1, 1]) { mesh(tube([V(mid(0.33), 0.107, z(0.34)), V(mid(0.33) + s*0.018, 0.117, z(0.345)), V(mid(0.33) + s*0.032, 0.100, z(0.37)), V(mid(0.33) + s*0.014, 0.103, z(0.355))], 0.0019, 22, 6), lace, [0, 0, 0], [0, 0, 0], g); mesh(tube([V(mid(0.33), 0.107, z(0.34)), V(mid(0.33) + s*0.030, 0.092, z(0.41)), V(mid(0.33) + s*0.048, 0.060, z(0.45))], 0.0019, 14, 6), lace, [0, 0, 0], [0, 0, 0], g); }
    return g;
  }
  function shoes(color, dusty) { const a = shoe(-1, color, dusty), b = shoe(1, color, dusty); a.position.set(-0.066, 0, 0); b.position.set(0.066, 0, 0.012); b.rotation.y = -0.05; a.rotation.y = 0.04; return group(a, b); }

  // 거울: 어두운 방 안에 서 있는 한 사람. 사진 속 세 번째 사람과 같은 모습이다.
  function mirror({ who = true } = {}) {
    const g = group(), w = 0.34, h = 0.52, b = 0.030;
    for (const [x, y, l, r] of [[0, h/2, w + b, 0], [0, -h/2, w + b, 0], [-w/2, 0, h + b, 1], [w/2, 0, h + b, 1]]) mesh(rounded(l, b, 0.026, 0.006), M.wood(), [x, y, 0], [0, 0, r*Math.PI/2], g);
    const t = tex(720, 1100, (q, W, H) => {
      const v = q.createLinearGradient(0, 0, W, H); v.addColorStop(0, '#231c14'); v.addColorStop(0.5, '#4a3b28'); v.addColorStop(1, '#0e0b07'); q.fillStyle = v; q.fillRect(0, 0, W, H); q.fillStyle = '#0b0805'; q.fillRect(W*0.62, H*0.10, W*0.30, H*0.90); q.fillStyle = 'rgba(214,170,104,.5)'; q.fillRect(W*0.04, H*0.12, W*0.10, H*0.30);
      if (who) person(q, 'third', W*0.49, H*0.40, H*0.118, 0.66); soften(q, W, H, 13);
      if (who) { const l = q.createLinearGradient(0, 0, W, 0); l.addColorStop(0, 'rgba(236,190,120,.16)'); l.addColorStop(0.5, 'rgba(0,0,0,0)'); l.addColorStop(1, 'rgba(0,0,0,.50)'); q.fillStyle = l; q.fillRect(0, 0, W, H); }
      const r = rng(19); for (let k = 0; k < 420; k++) { const e = r() < 0.7, x = e ? (r() < 0.5 ? r()**3*W*0.24 : W - r()**3*W*0.24) : r()*W, y = e ? r()*H : (r() < 0.5 ? r()**3*H*0.2 : H - r()**3*H*0.2); q.fillStyle = `rgba(${r() < 0.5 ? '20,14,8' : '120,98,64'},${0.1 + r()*0.4})`; q.beginPath(); q.arc(x, y, 1 + r()*7, 0, 7); q.fill(); }
      for (let k = 0; k < 16; k++) { q.strokeStyle = `rgba(226,214,184,${0.03 + r()*0.06})`; q.lineWidth = 1 + r()*2; const x = r()*W; q.beginPath(); q.moveTo(x, 0); q.lineTo(x + (r() - 0.5)*60, H); q.stroke(); }
    });
    mesh(new THREE.PlaneGeometry(w, h), std({ map: t, roughness: 0.16, metalness: 0.15, envMap: env(), envMapIntensity: 0.55, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.16 }), [0, 0, 0.004], [0, 0, 0], g).castShadow = false;
    const back = tex(512, 768, (q, W, H) => { paint(q, W, H, 23, { base: '#6d5434', stain: '#2c1b0b', wear: 1.6 }); q.save(); q.translate(W*0.5, H*0.42); q.rotate(-0.05); q.fillStyle = '#d2c39c'; q.fillRect(-120, -48, 240, 96); q.strokeStyle = '#a2432e'; q.lineWidth = 5; q.strokeRect(-112, -40, 224, 80); q.fillStyle = '#1d140c'; q.font = `68px ${HAND}`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText('지훈', 0, 4); q.restore(); });
    mesh(new THREE.PlaneGeometry(w + b*0.5, h + b*0.5), std({ map: back, roughness: 0.95 }), [0, 0, -0.0135], [0, Math.PI, 0], g); g.scale.setScalar(0.72); return group(g);
  }

  return {
    M, free, uvm, rounded, lathe, tube, std, mesh, group, sheet, tex, env, V, D,
    person, soften, groupPhoto, strangePhoto, drawCard,
    fade, cassette, recorder, clock, photo, trophy, shelf, frame, shoe, shoes, mirror,
  };
}
