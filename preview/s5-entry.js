// 미리보기 전용 임시 현관. setEnding(true) 가 되면 목표 이미지 12 처럼 새벽빛이 든다.
// 실제 현관은 세션 2 의 rooms/entry.js 가 만든다.
const X0 = 2.3, X1 = 4.3, Z0 = -16.2, Z1 = -14.2, STEP = -15.45, H = 2.4;

export function createRoom(ctx) {
  const { THREE, materials: M, state } = ctx, group = new THREE.Group(), colliders = [], interactables = [], lights = [], own = [];
  const keep = (x) => { own.push(x); return x; }, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const add = (geo, mat, x, y, z, parent = group) => { const m = new THREE.Mesh(geo, typeof mat === 'string' ? M[mat] : mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d, mat, x, y, z, parent, opt) => add(M.boxUV(new THREE.BoxGeometry(w, h, d), opt), mat, x, y, z, parent);
  const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
  const rnd = ((s) => () => (s = (s*16807) % 2147483647)/2147483647)(90210);

  /* 마루와 문턱: 타일은 문 앞에만 남긴다 */
  box(2.0, 0.012, Z1 - STEP, 'woodFloor', 3.3, 0.006, (Z1 + STEP)/2, group, { grain: 'v' }); box(2.0, 0.035, 0.055, 'woodDark', 3.3, 0.0175, STEP);
  /* 신발장 */
  const red = keep(new THREE.MeshStandardMaterial({ map: M.woodRed.map, normalMap: M.woodRed.normalMap, roughness: 0.62, color: 0xc98a58 })), cab = new THREE.Group(); cab.position.set(X0 + 0.005, 0, -16.16); group.add(cab);
  const D = 0.42, W = 0.70, T = 1.02; box(D, T - 0.03, W, red, D/2, (T - 0.03)/2, W/2, cab, { grain: 'v' }); box(D + 0.035, 0.03, W + 0.03, red, D/2 + 0.012, T - 0.015, W/2, cab, { grain: 'u' });
  for (const k of [0, 1]) { const z = 0.03 + k*0.33 + 0.155; box(0.016, T - 0.17, 0.31, red, D + 0.008, 0.10 + (T - 0.17)/2, z, cab, { grain: 'v' }); box(0.008, T - 0.31, 0.20, 'woodRed', D + 0.017, 0.10 + (T - 0.17)/2, z, cab, { grain: 'v' }); for (const s of [-1, 1]) box(0.012, T - 0.17, 0.045, red, D + 0.02, 0.10 + (T - 0.17)/2, z + s*0.13, cab, { grain: 'v' }); const hd = add(new THREE.TorusGeometry(0.045, 0.006, 8, 20, Math.PI), 'metalDark', D + 0.026, 0.80, k ? z - 0.105 : z + 0.105, cab); hd.rotation.set(0, 0, -Math.PI/2); hd.scale.set(1, 1, 1); }
  colliders.push(new THREE.Box3(V(X0, 0, -16.16), V(X0 + D + 0.03, T, -16.16 + W)));
  add(new THREE.TorusGeometry(0.03, 0.004, 6, 16), 'metalDark', 0.22, T + 0.005, 0.34, cab).rotation.x = Math.PI/2;

  /* 신발 세 켤레 */
  const shoeMat = (c) => keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.95 })), sole = shoeMat(0xb0a386), inside = shoeMat(0x17110b), lace = shoeMat(0xb5a88c);
  function shoe(color) {
    const g = new THREE.Group(), seg = 44, ring = 22, pos = [], idx = [], L = 0.27; // 발끝이 +z
    const half = (t) => 0.034 + 0.018*Math.sin(Math.min(1, t*1.15)*Math.PI*0.92) + 0.006*(t > 0.5 ? 1 : 0), top = (t) => (t < 0.42 ? 0.088 - 0.012*Math.sin(t/0.42*Math.PI) : 0.080 - 0.042*((t - 0.42)/0.58)**0.8);
    for (let i = 0; i <= seg; i++) { const t = i/seg, end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2*t - 1), 7))), w = half(t)*end, h = 0.018 + (top(t) - 0.018)*Math.pow(Math.max(0, 1 - Math.pow(Math.max(0, (t - 0.80)/0.2), 2.2)), 0.5); for (let j = 0; j <= ring; j++) { const a = j/ring*Math.PI, c = Math.cos(a), s = Math.sin(a); pos.push(Math.sign(c)*Math.pow(Math.abs(c), 0.62)*w, 0.018 + Math.pow(s, 0.62)*(h - 0.018), (t - 0.5)*L); } }
    for (let i = 0; i < seg; i++) for (let j = 0; j < ring; j++) { const t = (i + 0.5)/seg, a = (j + 0.5)/ring; if (t > 0.09 && t < 0.42 && a > 0.24 && a < 0.76) continue; const k = i*(ring + 1) + j; idx.push(k, k + 1, k + ring + 1, k + 1, k + ring + 2, k + ring + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const mat = shoeMat(color); mat.side = THREE.DoubleSide; add(geo, mat, 0, 0, 0, g);
    const s = new THREE.Shape(); for (let i = 0; i <= 40; i++) { const t = i/40, w = (half(t) + 0.004)*Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2*t - 1), 7))); s[i ? 'lineTo' : 'moveTo'](w, (t - 0.5)*(L + 0.012)); } for (let i = 40; i >= 0; i--) { const t = i/40, w = (half(t) + 0.004)*Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(2*t - 1), 7))); s.lineTo(-w, (t - 0.5)*(L + 0.012)); }
    const so = add(new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 2 }), sole, 0, 0.026, 0, g); so.rotation.x = Math.PI/2; const inn = add(new THREE.CircleGeometry(0.034, 20), inside, 0, 0.040, -0.068, g); inn.rotation.x = -Math.PI/2; inn.scale.y = 1.6;
    for (let k = 0; k < 4; k++) { const b = add(new THREE.CapsuleGeometry(0.0032, 0.040 - k*0.003, 3, 8), lace, 0, 0.081 - k*0.0065, 0.002 + k*0.019, g); b.rotation.set(0, 0.18*(k % 2 ? 1 : -1), Math.PI/2); } return g;
  }
  const colors = [0xa3987c, 0xa89d82, 0x9a8f78]; let pick = null;
  [[3.02, 0.02], [3.34, -0.02], [3.68, 0.04]].forEach(([x, z], k) => { const pair = new THREE.Group(); for (const s of [-1, 1]) { const o = shoe(colors[k]); o.position.set(s*0.066, 0, s*0.010); o.rotation.y = s*(0.05 + rnd()*0.10) + (rnd() - 0.5)*0.12; pair.add(o); } pair.position.set(x, 0.002, -15.70 + z); pair.scale.setScalar(0.92); group.add(pair); if (k === 1) pick = pair; });
  interactables.push({ id: 'dusty_shoes', label: '신발 보기', object: pick, type: 'clue', radius: 2.0, loops: [3] });

  /* 문밖의 새벽 */
  const dawn = new THREE.Group(); dawn.visible = false; group.add(dawn);
  const sky = keep(new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, map: canvas(1024, 1024, (g, w, h) => {
    const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#c9bcb0'); s.addColorStop(0.30, '#dccab6'); s.addColorStop(0.52, '#f3d3a0'); s.addColorStop(0.70, '#fbd596'); s.addColorStop(0.80, '#f6c98c'); s.addColorStop(1, '#d9b58c'); g.fillStyle = s; g.fillRect(0, 0, w, h); g.filter = 'blur(9px)';
    for (let k = 0; k < 46; k++) { const y = h*(0.10 + rnd()*0.52), x = rnd()*w, L = 60 + rnd()*260; g.fillStyle = `rgba(${rnd() < 0.5 ? '196,158,142' : '255,232,196'},${0.10 + rnd()*0.22})`; g.beginPath(); g.ellipse(x, y, L, 5 + rnd()*13, -0.04 + rnd()*0.05, 0, 7); g.fill(); } g.filter = 'none';
    // 멀리 보이는 아파트와 나무
    const base = h*0.80; for (let k = 0; k < 34; k++) { const x = rnd()*w, bw = 24 + rnd()*50, bh = 26 + rnd()*96, c = 176 + rnd()*22; g.fillStyle = `rgb(${c},${c*0.80},${c*0.67})`; g.fillRect(x, base - bh, bw, bh + 200); g.fillStyle = 'rgba(120,92,80,.16)'; for (let y = base - bh + 6; y < base; y += 8) for (let q = x + 4; q < x + bw - 4; q += 7) g.fillRect(q, y, 3, 4); }
  }) }));
  const back = add(new THREE.PlaneGeometry(14, 14), sky, 3.6, 2.2, -27, dawn); back.castShadow = back.receiveShadow = false;
  const leaves = keep(new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, transparent: true, alphaTest: 0.35, map: canvas(512, 512, (g, w, h) => { for (let k = 0; k < 1500; k++) { const a = rnd()*6.283, r = Math.pow(rnd(), 0.62), x = w/2 + Math.cos(a)*r*w*0.36*(0.75 + 0.25*Math.sin(a*5)), y = h*0.52 + Math.sin(a)*r*h*0.42, u = rnd(); g.fillStyle = u < 0.4 ? '#6d5a30' : u < 0.8 ? '#8d7238' : '#c49a4c'; g.beginPath(); g.ellipse(x, y, 5 + rnd()*6, 3 + rnd()*3, rnd()*3.14, 0, 7); g.fill(); } }) }));
  for (const [x, y, z, s] of [[4.62, 1.15, -20.6, 1.7], [3.62, 0.86, -22.0, 1.5], [5.3, 1.0, -21.5, 1.9]]) { const t = add(new THREE.PlaneGeometry(s, s), leaves, x, y, z, dawn); t.castShadow = t.receiveShadow = false; }
  const conc = keep(new THREE.MeshStandardMaterial({ map: M.plaster.map, normalMap: M.plaster.normalMap, roughness: 0.95, color: 0xd9cfbe }));
  box(4.6, 0.04, 1.75, conc, 3.7, -0.022, -17.28, dawn); box(4.6, 0.80, 0.14, conc, 3.7, 0.40, -18.05, dawn); box(4.6, 0.10, 0.015, 'metalDark', 3.7, 0.05, -17.97, dawn); box(4.6, 0.04, 1.75, conc, 3.7, 2.33, -17.28, dawn);
  const steel = keep(new THREE.MeshStandardMaterial({ color: 0xa8a090, roughness: 0.5, metalness: 0.35 })); for (const [y, r] of [[1.02, 0.026], [0.90, 0.012]]) { const p = add(new THREE.CylinderGeometry(r, r, 4.6, 14), steel, 3.7, y, -18.05, dawn); p.rotation.z = Math.PI/2; } for (let k = 0; k < 5; k++) add(new THREE.CylinderGeometry(0.018, 0.018, 0.24, 12), steel, 1.98 + k*0.92, 0.91, -18.05, dawn);
  // 해: 문을 비스듬히 지나 왼쪽 벽과 마루에 닿는다
  const sun = new THREE.PointLight(0xffb56a, 0, 0, 0); sun.position.set(6.05, 3.02, -20.6); sun.castShadow = true; const glow = new THREE.PointLight(0xffd9ab, 0, 6, 1.4); glow.position.set(3.45, 1.35, -15.75); const inner = new THREE.PointLight(0xe8b682, 0, 7, 1.1); inner.position.set(3.4, 1.7, -14.0); lights.push(sun, glow, inner); group.add(sun, glow, inner);
  const night = new THREE.PointLight(0xffc48c, 0.55, 5, 1.8); night.position.set(3.3, 2.15, -15.0); lights.push(night); group.add(night);
  // 빛줄기
  const shaft = keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }', fragmentShader: 'varying vec2 u; void main(){ float a = smoothstep(0.0, 0.25, u.x)*smoothstep(1.0, 0.55, u.x)*smoothstep(0.0, 0.18, u.y)*smoothstep(1.0, 0.15, u.y); gl_FragColor = vec4(vec3(1.0, 0.72, 0.42)*a*0.085, 1.0); }' }));
  for (let k = 0; k < 5; k++) { const g = new THREE.BufferGeometry(), x = 2.95 + k*0.17, dir = V(X0 - 3.3, -1.05, 1.25).multiplyScalar(1.0), a = V(x, 2.0 - k*0.22, -16.25), b = a.clone().add(V(0.05, -0.34, 0)); g.setAttribute('position', new THREE.Float32BufferAttribute([...a.toArray(), ...b.toArray(), ...a.clone().add(dir).toArray(), ...b.clone().add(dir).toArray()], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 1, 3, 2]); const m = add(g, shaft, 0, 0, 0, dawn); m.castShadow = m.receiveShadow = false; }

  let on = false; const api = {
    id: 'entry', group, colliders, interactables, lights, hideSpots: [], setLoop() {},
    setEnding(v) { on = !!v; dawn.visible = on; night.intensity = on ? 0 : 0.55; sun.intensity = on ? 9.5 : 0; glow.intensity = on ? 0.55 : 0; inner.intensity = on ? 0.85 : 0; sun.shadow.needsUpdate = true; },
    update() { if (!on) return; const e = window.engine, l = e.shell.group.getObjectByName('landing'); if (l) l.visible = false; const d = e.shell.doorById.door_front; if (d.open && !d.moving && d.angle > 1 && !d.half) { d.half = true; } if (d.open && d.angle > 1.07) { d.place(1.07); if (!api.lit) { api.lit = true; e.invalidateShadows(); } } else api.lit = false; },
    dispose() { own.forEach((o) => o.dispose()); group.traverse((o) => o.geometry?.dispose()); },
  }; void state; void Z0; void H; return api;
}
