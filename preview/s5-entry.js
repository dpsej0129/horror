// 미리보기 전용 임시 현관. setEnding(true) 가 되면 목표 이미지 12 처럼 새벽빛이 든다.
// 실제 현관은 세션 2 의 rooms/entry.js 가 만든다.
import { NOISE, SURFACES } from '../ui/surfaces.js';

// 새벽 현관에만 쓰는 나무 표면. 결은 v 방향이다.
const WOOD = {
  floor: `vec4 surface(vec2 p, float s){
    float k = p.x/0.118, i = floor(k), y = p.y + hash(vec2(i, 3.0))*1.4, j = floor(y/1.15), id = hash(vec2(i, j + 7.0)), fx = (fract(k) - 0.5)*0.118, fy = (fract(y/1.15) - 0.5)*1.15;
    vec2 q = vec2(p.x + id*7.0, p.y + id*13.0); float g = fbm(vec2(q.x*60.0, q.y*3.0)), g2 = fbm(vec2(q.x*170.0, q.y*7.0)), b = fbm(q*vec2(7.0, 2.6));
    vec3 c = mix(vec3(0.265, 0.205, 0.158), vec3(0.420, 0.335, 0.262), smoothstep(0.25, 0.75, b))*(0.82 + 0.36*id); c *= 0.80 + 0.40*g; c *= 0.86 + 0.28*g2;
    float wear = smoothstep(0.52, 0.72, fbm(p*vec2(6.0, 3.4) + 30.0)); c = mix(c, vec3(0.500, 0.385, 0.290)*(0.75 + 0.5*g2), wear*0.42);
    float sc = smoothstep(0.985, 1.0, ridge(p*vec2(9.0, 5.0) + 8.0))*smoothstep(0.5, 0.7, fbm(p*3.0 + 3.0)); c = mix(c, vec3(0.62, 0.50, 0.38), sc*0.55);
    float sp = noise(p*70.0)*0.6 + noise(p*160.0)*0.4; c *= 1.0 - 0.5*smoothstep(0.84, 0.90, sp);
    float gap = max(smoothstep(0.0555, 0.0585, abs(fx)), smoothstep(0.5710, 0.5745, abs(fy))); c *= 1.0 - 0.72*gap;
    return vec4(c, 0.5 + 0.16*(g - 0.5) + 0.12*(b - 0.5) - gap*0.4 - sc*0.08);
  }`,
  cabinet: `vec4 surface(vec2 p, float s){
    p += s*3.7; float g = fbm(vec2(p.x*46.0, p.y*2.2)), g2 = fbm(vec2(p.x*150.0, p.y*6.0)), b = fbm(p*vec2(6.0, 1.7));
    vec3 c = mix(vec3(0.440, 0.310, 0.205), vec3(0.640, 0.470, 0.325), smoothstep(0.25, 0.75, b)); c *= 0.78 + 0.44*g; c *= 0.88 + 0.24*g2; c *= 0.84 + 0.30*fbm(p*3.0 + 9.0);
    return vec4(c, 0.5 + 0.12*(g - 0.5) + 0.08*(g2 - 0.5));
  }`,
};
const X0 = 2.3, X1 = 4.3, Z0 = -16.2, Z1 = -14.2, STEP = -15.45, H = 2.4;

export function createRoom(ctx) {
  const { THREE, materials: M, state } = ctx, group = new THREE.Group(), colliders = [], interactables = [], lights = [], own = [];
  const D2R = THREE.MathUtils.degToRad, keep = (x) => { own.push(x); return x; }, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const add = (geo, mat, x, y, z, parent = group) => { const m = new THREE.Mesh(geo, typeof mat === 'string' ? M[mat] : mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, parent, opt) => add(M.boxUV(new THREE.BoxGeometry(w, h, d), opt), mat, x, y, z, parent);
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const rnd = ((s) => () => (s = (s*16807) % 2147483647)/2147483647)(90210);

  // GLSL 로 색과 노멀을 한 번 구워 캔버스 재질로 쓴다
  const oven = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true }), bakeScene = new THREE.Scene(), bakeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); bakeScene.add(quad); quad.frustumCulled = false; oven.outputColorSpace = THREE.LinearSRGBColorSpace;
  function bake(code, w, h, px, seed, bump, props) {
    const W = px, HH = Math.round(px*h/w); oven.setSize(W, HH, false);
    const run = (body) => { const m = new THREE.ShaderMaterial({ uniforms: { uSize: { value: new THREE.Vector2(w, h) }, uSeed: { value: seed }, uE: { value: w/W } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `${NOISE}\nvarying vec2 vUv; uniform vec2 uSize; uniform float uSeed, uE;\n${code}\nvoid main(){ vec2 p = vUv*uSize; ${body} }`, depthTest: false }); quad.material = m; oven.render(bakeScene, bakeCam); m.dispose(); const c = document.createElement('canvas'); c.width = W; c.height = HH; c.getContext('2d').drawImage(oven.domElement, 0, 0); const t = keep(new THREE.CanvasTexture(c)); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 8; return t; };
    const map = run('gl_FragColor = vec4(clamp(surface(p, uSeed).rgb, 0.0, 1.0), 1.0);'); map.colorSpace = THREE.SRGBColorSpace;
    const normalMap = run(`float a = surface(p, uSeed).a; gl_FragColor = vec4(normalize(vec3((a - surface(p + vec2(uE, 0.0), uSeed).a)*${(0.004*bump).toFixed(5)}/uE, (a - surface(p + vec2(0.0, uE), uSeed).a)*${(0.004*bump).toFixed(5)}/uE, 1.0))*0.5 + 0.5, 1.0);`);
    return keep(new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.92, ...props }));
  }
  const small = ctx.quality === 'low' ? 0.5 : 1, repeat = (m, w, h) => { for (const t of [m.map, m.normalMap]) t.repeat.set(1/w, 1/h); return m; };

  /* 마루와 문턱: 타일은 문 앞에만 남긴다 */
  const floorMat = bake(WOOD.floor, 2.0, Z1 - STEP, 1024*small, 0, 2.2, { roughness: 0.38, color: 0xb2b2a4 });
  { const f = add(new THREE.PlaneGeometry(2.0, Z1 - STEP), floorMat, 3.3, 0.012, (Z1 + STEP)/2); f.rotation.x = -Math.PI/2; f.castShadow = false; } box(2.0, 0.035, 0.055, 'woodDark', 3.3, 0.0175, STEP);
  /* 신발장 */
  const red = repeat(bake(WOOD.cabinet, 1.2, 1.2, 768*small, 1, 1.6, { roughness: 0.55 }), 1, 1), cab = new THREE.Group(); cab.position.set(X0 + 0.005, 0, -16.16); group.add(cab);
  red.shadowSide = THREE.FrontSide; const D = 0.42, W = 0.70, T = 1.02; box(D, T - 0.03, W, red, D/2, (T - 0.03)/2, W/2, cab, { grain: 'v' }); box(D + 0.035, 0.03, W + 0.03, red, D/2 + 0.012, T - 0.015, W/2, cab, { grain: 'u' });
  for (const k of [0, 1]) { const z = 0.03 + k*0.33 + 0.155; box(0.016, T - 0.17, 0.31, red, D + 0.008, 0.10 + (T - 0.17)/2, z, cab, { grain: 'v' }); box(0.008, T - 0.31, 0.20, red, D + 0.017, 0.10 + (T - 0.17)/2, z, cab, { grain: 'v' }); for (const s of [-1, 1]) box(0.012, T - 0.17, 0.045, red, D + 0.02, 0.10 + (T - 0.17)/2, z + s*0.13, cab, { grain: 'v' }); { const hz = k ? z - 0.125 : z + 0.125; add(new THREE.CapsuleGeometry(0.006, 0.11, 4, 10), 'metalDark', D + 0.056, 0.83, hz, cab); for (const q of [-1, 1]) add(new THREE.CylinderGeometry(0.005, 0.005, 0.03, 8), 'metalDark', D + 0.042, 0.83 + q*0.052, hz, cab).rotation.z = Math.PI/2; } }
  colliders.push(new THREE.Box3(V(X0, 0, -16.16), V(X0 + D + 0.03, T, -16.16 + W)));
  add(new THREE.TorusGeometry(0.03, 0.004, 6, 16), 'metalDark', 0.22, T + 0.005, 0.34, cab).rotation.x = Math.PI/2;

  /* 신발 세 켤레 */
  const shoeMat = (c) => keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 })), sole = shoeMat(0x8f8571), inside = shoeMat(0x17110b), hollow = keep(new THREE.MeshStandardMaterial({ color: 0x1c150e, roughness: 1, side: THREE.BackSide })), lace = shoeMat(0x8a806c);
  function shoe(color) {
    const g = new THREE.Group(), seg = 44, ring = 22, pos = [], idx = [], L = 0.27; // 발끝이 +z
    const half = (t) => 0.034 + 0.018*Math.sin(Math.min(1, t*1.15)*Math.PI*0.92) + 0.006*(t > 0.5 ? 1 : 0), top = (t) => (t < 0.42 ? 0.088 - 0.012*Math.sin(t/0.42*Math.PI) : 0.080 - 0.042*((t - 0.42)/0.58)**0.8);
    for (let i = 0; i <= seg; i++) { const t = i/seg, end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2*t - 1), 7))), w = half(t)*end, h = 0.018 + (top(t) - 0.018)*Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.80)/0.2), 2.2)), 0.5); for (let j = 0; j <= ring; j++) { const a = j/ring*Math.PI, c = Math.cos(a), s = Math.sin(a); pos.push(Math.sign(c)*Math.pow(Math.abs(c), 0.62)*w, 0.018 + Math.pow(s, 0.62)*(h - 0.018), (t - 0.5)*L); } }
    for (let i = 0; i < seg; i++) for (let j = 0; j < ring; j++) { const t = (i + 0.5)/seg, a = (j + 0.5)/ring; if (t > 0.09 && t < 0.47 && a > 0.17 && a < 0.83) continue; const k = i*(ring + 1) + j; idx.push(k, k + 1, k + ring + 1, k + 1, k + ring + 2, k + ring + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const mat = shoeMat(color); add(geo, mat, 0, 0, 0, g); const dark = add(geo, hollow, 0, 0, 0, g); dark.castShadow = false;
    const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const t = i/40, w = (half(t) + 0.004)*Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2*t - 1), 7))); s[i ? 'lineTo' : 'moveTo'](w, (t - 0.5)*(L + 0.012)); } for (let i = 40; i >= 0; i--) { const t = i/40, w = (half(t) + 0.004)*Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2*t - 1), 7))); s.lineTo(-w, (t - 0.5)*(L + 0.012)); }
    const so = add(new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }), sole, 0, 0.026, 0, g); so.rotation.x = Math.PI/2; const inn = add(new THREE.CircleGeometry(0.034, 20), inside, 0, 0.040, -0.068, g); inn.rotation.x = -Math.PI/2; inn.scale.y = 1.6;
    for (let k = 0; k < 4; k++) { const b = add(new THREE.CapsuleGeometry(0.0024, 0.036 - k*0.003, 3, 8), lace, 0, 0.081 - k*0.0065, 0.002 + k*0.019, g); b.rotation.set(0, 0.18*(k % 2 ? 1 : -1), Math.PI/2); } return g;
  }
  const colors = [0x7b7262, 0x827968, 0x756c5c]; let pick = null;
  [[3.02, 0.02], [3.34, -0.02], [3.68, 0.04]].forEach(([x, z], k) => { const pair = new THREE.Group(); for (const s of [-1, 1]) { const o = shoe(colors[k]); o.position.set(s*0.066, 0, s*0.010); o.rotation.y = s*(0.05 + rnd()*0.10) + (rnd() - 0.5)*0.12; pair.add(o); } pair.position.set(x, 0.002, -15.70 + z); pair.scale.set(0.98, 1.28, 0.98); group.add(pair); if (k === 1) pick = pair; });
  interactables.push({ id: 'dusty_shoes', label: '신발 보기', object: pick, type: 'clue', radius: 2.0, loops: [3] });

  /* 문밖의 새벽 */
  const dawn = new THREE.Group(); dawn.visible = false; group.add(dawn);
  const sky = keep(new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, color: new THREE.Color(1.42, 1.24, 1.02), map: canvas(1024, 1024, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#d6cbc4'); s.addColorStop(0.30, '#dccfc4'); s.addColorStop(0.50, '#efd3b4'); s.addColorStop(0.68, '#fbd9a2'); s.addColorStop(0.80, '#f7c890'); s.addColorStop(1, '#c49a72'); g.fillStyle = s; g.fillRect(0, 0, w, h); g.filter = 'blur(4px)';
    for (let k = 0; k < 150; k++) { const y = h*(0.38 + rnd()*0.36), x = rnd()*w, L = 16 + rnd()*74; g.fillStyle = `rgba(${rnd() < 0.55 ? '206,132,104' : '255,240,206'},${0.16 + rnd()*0.34})`; g.beginPath(); g.ellipse(x, y, L, 2 + rnd()*6, -0.04 + rnd()*0.05, 0, 7); g.fill(); } g.filter = 'none';
    // 멀리 보이는 아파트와 나무
    const base = h*0.80; for (let k = 0; k < 34; k++) { const x = rnd()*w, bw = 24 + rnd()*50, bh = 18 + rnd()*70, c = 186 + rnd()*22; g.fillStyle = `rgb(${c},${c*0.80},${c*0.68})`; g.fillRect(x, base - bh, bw, bh + 200); g.fillStyle = 'rgba(140,110,96,.12)'; for (let y = base - bh + 6; y < base; y += 8) for (let q = x + 4; q < x + bw - 4; q += 7) g.fillRect(q, y, 3, 4); }
  }) }));
  const back = add(new THREE.PlaneGeometry(8, 8), sky, 4.4, 3.3, -27, dawn); back.castShadow = back.receiveShadow = false;
  const leaves = keep(new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, transparent: true, alphaTest: 0.35, map: canvas(512, 512, (g, w, h) => { for (let k = 0; k < 1500; k++) { const a = rnd()*6.283, r = Math.pow(rnd(), 0.62), x = w/2 + Math.cos(a)*r*w*0.36*(0.75 + 0.25*Math.sin(a*5)), y = h*0.52 + Math.sin(a)*r*h*0.42, u = rnd(); g.fillStyle = u < 0.4 ? '#5f5230' : u < 0.8 ? '#7d6a3c' : '#a98a50'; g.beginPath(); g.ellipse(x, y, 5 + rnd()*6, 3 + rnd()*3, rnd()*3.14, 0, 7); g.fill(); } }) }));
  for (const [x, y, z, s] of [[4.62, 1.15, -20.6, 1.7], [3.62, 0.86, -22.0, 1.5], [5.3, 1.0, -21.5, 1.9]]) { const t = add(new THREE.PlaneGeometry(s, s), leaves, x, y, z, dawn); t.castShadow = t.receiveShadow = false; }
  const conc = bake(SURFACES.wall, 1.6, 1.6, 512*small, 21, 1.2, { roughness: 0.95, color: 0xe9e2d8 }); repeat(conc, 1, 1); conc.emissive.set(0xe2c6a2); conc.emissiveMap = conc.map; conc.emissiveIntensity = 0.44;
  box(4.6, 0.04, 1.75, conc, 3.7, -0.022, -17.28, dawn); box(4.6, 0.80, 0.14, conc, 3.7, 0.40, -18.05, dawn); box(4.6, 0.10, 0.015, 'metalDark', 3.7, 0.05, -17.97, dawn); box(4.6, 0.04, 1.75, conc, 3.7, 2.33, -17.28, dawn).castShadow = false;
  const shade = keep(new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); box(7, 2.2, 0.06, shade, 3.3, 2.78, -16.32, dawn); box(2.4, 3.4, 0.06, shade, 1.80, 1.6, -16.75, dawn); box(2.4, 3.4, 0.06, shade, 5.19, 1.6, -16.75, dawn);
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0xa8a090, roughness: 0.5, metalness: 0.35 })); for (const [y, r] of [[1.02, 0.026], [0.90, 0.012]]) { const p = add(new THREE.CylinderGeometry(r, r, 4.6, 14), steel, 3.7, y, -18.05, dawn); p.rotation.z = Math.PI/2; } for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 12), steel, 1.98 + k*0.92, 0.91, -18.05, dawn);
  // 무늬가 바랜 벽: 새벽에는 벽지 무늬가 거의 보이지 않는다
  const walls = [3, 8, 14].map((seed) => bake(SURFACES.wall, 2.0, 2.24, 896*small, seed, 1.7, { roughness: 0.74 })); for (const m of walls) { m.emissive.set(0xd8b88e); m.emissiveMap = m.map; m.emissiveIntensity = 0.045; }
  const wall = (mat, w, h, x, y, z, ry, u0 = 0, v0 = 0) => { const g = new THREE.PlaneGeometry(w, h), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i)*w + u0)/2.0, (u.getY(i)*h + v0)/2.24); const m = add(g, mat, x, y, z, dawn); m.rotation.y = ry; m.castShadow = false; return m; };
  wall(walls[0], 2.0, 2.24, X0 + 0.003, 1.20, -15.2, Math.PI/2); wall(walls[1], 2.0, 2.24, X1 - 0.003, 1.20, -15.2, -Math.PI/2); wall(walls[2], 0.51, 2.24, 2.555, 1.20, Z0 + 0.003, 0); wall(walls[2], 0.51, 2.24, 4.045, 1.20, Z0 + 0.003, 0, 1.49); wall(walls[2], 1.02, 0.20, 3.3, 2.235, Z0 + 0.003, 0, 0.51, 2.04);
  const stone = keep(new THREE.MeshStandardMaterial({ map: M.plaster.map, normalMap: M.plaster.normalMap, roughness: 0.8, color: 0xa89c8a })); box(0.024, 0.115, 0.74, stone, X1 - 0.012, 0.058, -15.83, dawn); box(0.50, 0.115, 0.024, stone, 4.05, 0.058, Z0 + 0.012, dawn); box(0.50, 0.115, 0.024, stone, 2.55, 0.058, Z0 + 0.012, dawn);
  const skirt = bake(WOOD.cabinet, 1.2, 0.6, 512*small, 5, 1.2, { roughness: 0.6, color: 0x8f8a80 }); for (const x of [X0 + 0.012, X1 - 0.012]) box(0.026, 0.085, Z1 - STEP, skirt, x, 0.055, (Z1 + STEP)/2, dawn);
  // 철문: 왼쪽 경첩, 바깥으로 63도 열려 있다
  const steelTex = canvas(512, 1024, (g, w, h) => {
    g.fillStyle = '#8d8a80'; g.fillRect(0, 0, w, h); for (let k = 0; k < 260; k++) { const x = rnd()*w, y = rnd()*h, R = 20 + rnd()*110, e = g.createRadialGradient(x, y, 0, x, y, R); e.addColorStop(0, `rgba(${rnd() < 0.5 ? '84,76,62' : '182,178,166'},.20)`); e.addColorStop(1, 'rgba(120,115,104,0)'); g.fillStyle = e; g.fillRect(x - R, y - R, R*2, R*2); }
    for (let k = 0; k < 260; k++) { const x = rnd()*w, y = rnd()*h, l = 8 + rnd()*60; g.strokeStyle = `rgba(${rnd() < 0.5 ? '70,58,44' : '196,192,180'},${0.12 + rnd()*0.3})`; g.lineWidth = 0.6 + rnd()*1.2; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rnd() - 0.5)*14, y + l); g.stroke(); }
    for (let k = 0; k < 150; k++) { const edge = rnd() < 0.6, x = edge ? (rnd() < 0.5 ? rnd()*16 : w - rnd()*16) : rnd()*w, y = edge ? rnd()*h : h - Math.pow(rnd(), 2)*170, R = 1.5 + rnd()*6; g.fillStyle = `rgba(${84 + rnd()*30},${48 + rnd()*16},26,${0.4 + rnd()*0.45})`; g.beginPath(); g.ellipse(x, y, R, R*(0.7 + rnd()), rnd()*3, 0, 7); g.fill(); }
  });
  const leafMat = keep(new THREE.MeshStandardMaterial({ map: steelTex, color: 0x969a9e, normalMap: M.frameGrey.normalMap, normalScale: new THREE.Vector2(0.25, 0.25), roughness: 0.62, metalness: 0.05, emissive: 0xffffff, emissiveMap: steelTex, emissiveIntensity: 0.035 })), hinge = new THREE.Group(); hinge.position.set(2.868, 0.012, -16.235); hinge.rotation.y = D2R(63); dawn.add(hinge);
  add(new THREE.BoxGeometry(0.875, 2.02, 0.042), leafMat, 0.4375, 1.01, 0, hinge);
  const hw = keep(new THREE.MeshStandardMaterial({ color: 0xa59f92, roughness: 0.38, metalness: 0.7, envMapIntensity: 3 })), hd = keep(new THREE.MeshStandardMaterial({ color: 0x4d4740, roughness: 0.5, metalness: 0.5 })), F = 0.021;
  const part = (geo, mat, x, y, z, rx = 0, rz = 0) => { const m = add(geo, mat, x, y, z, hinge); m.rotation.set(rx, 0, rz); return m; };
  part(new THREE.CylinderGeometry(0.030, 0.030, 0.016, 24), hw, 0.815, 0.955, F + 0.008, Math.PI/2); part(new THREE.SphereGeometry(0.029, 24, 18), hw, 0.815, 0.955, F + 0.050); part(new THREE.CylinderGeometry(0.010, 0.010, 0.05, 14), hw, 0.815, 0.955, F + 0.028, Math.PI/2);
  part(new THREE.BoxGeometry(0.085, 0.085, 0.026), hw, 0.805, 1.125, F + 0.013); part(new THREE.CylinderGeometry(0.017, 0.017, 0.012, 20), hd, 0.805, 1.125, F + 0.030, Math.PI/2); part(new THREE.CylinderGeometry(0.0065, 0.0065, 0.10, 12), hw, 0.79, 1.30, F + 0.028, 0, Math.PI/2); part(new THREE.BoxGeometry(0.022, 0.040, 0.030), hw, 0.83, 1.30, F + 0.015);
  part(new THREE.CylinderGeometry(0.010, 0.010, 0.008, 16), hd, 0.44, 1.50, F + 0.004, Math.PI/2); part(new THREE.BoxGeometry(0.020, 0.10, 0.016), hd, 0.80, 0.19, F + 0.008);
  part(new THREE.BoxGeometry(0.23, 0.058, 0.050), hd, 0.20, 1.93, F + 0.026); { const a = part(new THREE.BoxGeometry(0.24, 0.016, 0.010), hd, 0.30, 1.975, F + 0.11); a.rotation.y = -0.75; const b = part(new THREE.BoxGeometry(0.20, 0.016, 0.010), hd, 0.32, 1.985, F + 0.20); b.rotation.y = 0.55; }
  const jamb = keep(new THREE.MeshStandardMaterial({ map: M.frameGrey.map, normalMap: M.frameGrey.normalMap, roughness: 0.7, color: 0xa39c8e }));
  for (const x of [2.812, 3.788]) box(0.070, 2.09, 0.10, jamb, x, 1.045, -16.21, dawn, { grain: 'v' }); box(1.045, 0.060, 0.10, jamb, 3.3, 2.085, -16.21, dawn, { grain: 'u' }); box(0.90, 0.022, 0.24, jamb, 3.3, 0.011, -16.30, dawn);
  // 해: 문을 비스듬히 지나 왼쪽 벽과 마루에 닿는다.
  // 엔진의 점광원 그림자는 빛이 멀수록 가까운 물체의 그림자를 놓치므로 해를 문 가까이 두고, 처마 그늘은 보이지 않는 판으로 만든다
  const sun = new THREE.PointLight(0xffd2a2, 0, 34, 0); sun.position.set(4.88, 2.76, -18.9); sun.castShadow = true; const glow = new THREE.PointLight(0xffdcb2, 0, 5, 1.2); glow.position.set(3.55, 1.45, -16.75); const inner = new THREE.PointLight(0xe8c8a0, 0, 7, 0.55); inner.position.set(3.25, 1.35, -14.00); lights.push(sun, glow, inner); group.add(sun, glow, inner);
  const night = new THREE.PointLight(0xffc48c, 0.55, 5, 1.8); night.position.set(3.3, 2.15, -15.0); lights.push(night); group.add(night);
  // 빛줄기
  const shaft = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; void main(){ float a = smoothstep(0.0, 0.25, u.x)*smoothstep(1.0, 0.55, u.x)*smoothstep(0.0, 0.18, u.y)*smoothstep(1.0, 0.15, u.y); gl_FragColor = vec4(vec3(1.0, 0.72, 0.42)*a*0.050, 1.0); }' }));
  for (let k = 0; k < 5; k++) { const g = new THREE.BufferGeometry(), x = 2.95 + k*0.17, dir = V(X0 - 3.3, -1.05, 1.25).multiplyScalar(1.0), a = V(x, 2.0 - k*0.22, -16.25), b = a.clone().add(V(0.05, -0.34, 0)); g.setAttribute('position', new THREE.Float32BufferAttribute([...a.toArray(), ...b.toArray(), ...a.clone().add(dir).toArray(), ...b.clone().add(dir).toArray()], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 1, 3, 2]); const m = add(g, shaft, 0, 0, 0, dawn); m.castShadow = m.receiveShadow = false; }

  oven.dispose(); quad.geometry.dispose();
  let on = false; const api = {
    id: 'entry', group, colliders, interactables, lights, hideSpots: [], setLoop() {},
    setEnding(v) { on = !!v; dawn.visible = on; night.intensity = on ? 0 : 0.55; sun.intensity = on ? 18 : 0; glow.intensity = on ? 0.24 : 0; inner.intensity = on ? 2.3 : 0; sun.shadow.needsUpdate = true; },
    update() { // 골격의 층계참과 문짝은 감추고 위의 새벽 배경과 철문을 보인다
      const e = window.engine, d = e.shell.doorById.door_front; d.pivot.visible = !on; if (!on) return;
      const l = e.shell.group.getObjectByName('landing'); if (l) l.visible = false;
    },
    dispose() { own.forEach((o) => o.dispose()); group.traverse((o) => o.geometry?.dispose()); },
  }; void state; void Z0; void H; return api;
}
