// 미리보기 전용 임시 옷장과 침대. 실제 방은 세션 4가 만든다. 게임에는 등록되지 않는다.
// 옷장: 가운데 여닫이만 나무 살이고 양옆에 옷이 걸려 있다. 목표 이미지 10 의 시점을 시험하기 위한 것이다.
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a)/(b - a))); return t*t*(3 - 2*t); };

function wardrobe(ctx, { id, x, z, face }) { // x: 뒷벽, face: +1 이면 +x 를 본다
  const { THREE, materials } = ctx, g = new THREE.Group(), own = [], D = 0.62, W = 1.10, H = 2.08, OPEN = 0.292;
  g.position.set(x, 0, z); g.rotation.y = face > 0 ? Math.PI/2 : -Math.PI/2; // 안쪽 좌표: +z 가 앞, x 가 좌우
  const wood = materials.variant('woodDark', { color: 0xe8b98c, roughness: 0.66 });
  const box = (w, h, d, px, py, pz, m = wood, grain = 'u') => { const o = new THREE.Mesh(materials.boxUV(new THREE.BoxGeometry(w, h, d), { grain, offset: [px*3, py] }), m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); own.push(o.geometry); return o; };
  box(W, H, 0.02, 0, H/2, 0.012); box(0.025, H, D, -W/2 + 0.012, H/2, D/2); box(0.025, H, D, W/2 - 0.012, H/2, D/2); box(W, 0.03, D, 0, H - 0.015, D/2, wood, 'u'); box(W, 0.06, D, 0, 0.03, D/2, wood, 'u');
  const front = D - 0.012;
  for (const s of [-1, 1]) { const w = W/2 - OPEN; box(w, H - 0.06, 0.024, s*(OPEN + w/2), H/2, front); }
  for (const s of [-1, 1]) { // 문짝: 세로 살 다섯 개
    box(0.034, 1.92, 0.024, s*0.0175, 1.02, front); box(0.020, 1.92, 0.024, s*(OPEN - 0.011), 1.02, front);
    box(OPEN - 0.02, 0.06, 0.022, s*OPEN/2, 1.95, front, wood, 'u'); box(OPEN - 0.02, 0.10, 0.022, s*OPEN/2, 0.11, front, wood, 'u');
    for (let k = 0; k < 5; k++) box(0.0205, 1.80, 0.014, s*(0.0615 + k*0.0435), 1.03, front).rotation.y = s*0.10;
  }
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, W - 0.04, 14), materials.metalDark); rod.rotation.z = Math.PI/2; rod.position.set(0, 1.625, 0.30); g.add(rod); own.push(rod.geometry);

  // 걸린 옷. 앞뒤로 납작하고 어깨가 둥글며 아래로 처진 주름이 있다. quilt 는 패딩의 누빔
  const coat = (px, pz, { len, w, t, color, quilt = 0, seed, turn = 0 }) => {
    const nu = 72, nv = 90, body = (u, v) => {
      const a = u*Math.PI*2, c = Math.cos(a), s = Math.sin(a), sh = Math.pow(smooth(0, 0.13, v), 0.55), flare = 1 + 0.16*v;
      let hw = w*sh*flare, ht = t*(0.45 + 0.55*smooth(0, 0.18, v)); const f = 0.010*v*Math.sin(a*5 + seed + 1.3*Math.sin(v*4 + seed)) + 0.006*Math.sin(v*17 + 3*Math.sin(a + seed)) + (quilt ? 0.017*(Math.pow(Math.abs(Math.sin(v*Math.PI*quilt)), 0.55) - 0.6) : 0);
      hw += f; ht += f; return [Math.sign(s)*Math.pow(Math.abs(s), 0.8)*hw, -v*len + 0.045*(1 - sh), Math.sign(c)*Math.pow(Math.abs(c), 0.8)*ht];
    };
    const arm = (side) => (u, v) => { const a = u*Math.PI*2, r = 0.056*(1 - 0.22*v) + 0.005*Math.sin(v*23 + 2.4*Math.sin(a + seed)) + (quilt ? 0.011*(Math.pow(Math.abs(Math.sin(v*Math.PI*quilt*0.72)), 0.55) - 0.5) : 0), k = smooth(0, 0.10, v); return [side*(w*0.90 + 0.020 + 0.035*v) + Math.sin(a)*r*k, -0.045 - v*0.60, Math.cos(a)*r*1.1*k + 0.028*Math.sin(v*2.4)]; };
    const mat = materials.variant('fabric', { color, roughness: quilt ? 0.72 : 1.0 }), c = new THREE.Group(); c.position.set(px, 1.535, pz); c.rotation.y = Math.PI/2 + turn; g.add(c);
    for (const fn of [body, arm(1), arm(-1)]) {
      const pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = fn((i % nu)/nu, j/nv); pos.push(...p); uv.push(i/nu*0.9, p[1]); if (i < nu && j < nv) { const q = j*(nu + 1) + i; idx.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); } }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat); mat.side = THREE.DoubleSide; m.castShadow = m.receiveShadow = true; c.add(m); own.push(geo);
    }
    const hang = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-w*0.86, -0.030, 0], [-w*0.5, 0.012, 0], [0, 0.034, 0], [w*0.5, 0.012, 0], [w*0.86, -0.030, 0]].map((p) => new THREE.Vector3(...p))), 24, 0.0095, 8), materials.variant('woodLight', { color: 0xc9b9a0 })); c.add(hang); own.push(hang.geometry);
    const hook = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0.03, 0], [0, 0.055, 0], [0.012, 0.070, 0], [0.004, 0.088, 0], [-0.012, 0.080, 0]].map((p) => new THREE.Vector3(...p))), 20, 0.0016, 6), materials.metal); c.add(hook); own.push(hook.geometry);
  };
  coat(-0.340, 0.330, { len: 0.72, w: 0.185, t: 0.050, color: 0x5c6269, quilt: 7, seed: 1 }); coat(-0.415, 0.300, { len: 0.98, w: 0.20, t: 0.040, color: 0x5f584e, seed: 2.4, turn: 0.06 }); coat(-0.290, 0.150, { len: 0.90, w: 0.17, t: 0.034, color: 0x57534a, seed: 4.1, turn: -0.10 });
  coat(0.330, 0.340, { len: 0.80, w: 0.185, t: 0.046, color: 0x465158, seed: 3.3, turn: 0.05 }); coat(0.405, 0.290, { len: 0.95, w: 0.19, t: 0.038, color: 0x343d52, seed: 5.2 }); coat(0.285, 0.140, { len: 0.86, w: 0.17, t: 0.036, color: 0x6a614f, seed: 6.4, turn: 0.12 });

  g.updateMatrixWorld(true);
  const world = (a, b, c) => g.localToWorld(new THREE.Vector3(a, b, c)), view = new THREE.Vector3(face, 0, 0);
  const collider = new THREE.Box3().setFromPoints([world(-W/2, 0, 0), world(W/2, H, D)]);
  const grab = new THREE.Mesh(new THREE.BoxGeometry(OPEN*2, 1.7, 0.03), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); grab.position.set(0, 1.0, front); g.add(grab); own.push(grab.geometry, grab.material);
  return {
    group: g, collider, interactable: { id, label: '옷장에 숨기', object: grab, type: 'hide', radius: 1.3 },
    spot: { id, type: 'wardrobe', position: world(0, 1.45, 0.105), exitPosition: world(0, 0, D + 0.42), viewDirection: view.clone().setY(-0.14) }, dispose() { own.forEach((o) => o.dispose()); },
  };
}

function bed(ctx, { id, x, z, side }) { // 머리는 서쪽 벽, 길이는 x 방향. side: 열린 쪽(±z)
  const { THREE, materials } = ctx, g = new THREE.Group(), own = [], L = 1.95, W = 0.98, TOP = 0.36; g.position.set(x, 0, z);
  const box = (w, h, d, px, py, pz, m) => { const o = new THREE.Mesh(materials.boxUV(new THREE.BoxGeometry(w, h, d), { grain: 'u' }), m); o.position.set(px, py, pz); o.castShadow = o.receiveShadow = true; g.add(o); own.push(o.geometry); };
  box(L, 0.07, W, L/2, TOP, 0, materials.woodDark); for (const a of [0.05, L - 0.05]) for (const b of [-1, 1]) box(0.06, TOP, 0.06, a, TOP/2, b*(W/2 - 0.04), materials.woodDark); box(0.04, 0.85, W, 0.02, 0.425, 0, materials.woodDark);
  const cloth = (nx, nz, y, size, color, amp, drop) => {
    const geo = new THREE.PlaneGeometry(size[0], size[1], nx, nz); geo.rotateX(-Math.PI/2); const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) { const a = p.getX(k), b = p.getZ(k), e = smooth(size[1]/2 - 0.06, size[1]/2, Math.abs(b)); p.setY(k, amp*(Math.sin(a*9 + Math.sin(b*7)*2) + 0.6*Math.sin(b*14 + a*5) + 0.4*Math.sin(a*27 + b*19)) - e*drop); }
    geo.computeVertexNormals(); const uv = geo.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k)*size[0], uv.getY(k)*size[1]);
    const m = new THREE.Mesh(geo, materials.variant('fabric', { color })); m.material.side = THREE.DoubleSide; m.position.set(L/2 + 0.02, y, 0); m.castShadow = m.receiveShadow = true; g.add(m); own.push(geo); return m;
  };
  box(L - 0.06, 0.16, W - 0.05, L/2 + 0.01, TOP + 0.115, 0, materials.variant('fabric', { color: 0xaab0b4 })); cloth(60, 30, TOP + 0.205, [L - 0.10, W + 0.02], 0x9fa7ad, 0.006, 0.17); cloth(60, 40, TOP + 0.235, [L*0.62, W + 0.06], 0x6d6257, 0.013, 0.20).position.x = L*0.66;
  g.updateMatrixWorld(true);
  const grab = new THREE.Mesh(new THREE.BoxGeometry(L*0.8, 0.30, 0.1), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); grab.position.set(L/2, 0.20, side*W/2); g.add(grab); own.push(grab.geometry, grab.material);
  return {
    group: g, collider: new THREE.Box3(new THREE.Vector3(x, 0, z - W/2), new THREE.Vector3(x + L, TOP + 0.22, z + W/2)), interactable: { id, label: '침대 밑에 숨기', object: grab, type: 'hide', radius: 1.5 },
    spot: { id, type: 'bed', position: new THREE.Vector3(x + L*0.52, 0.19, z + side*0.16), exitPosition: new THREE.Vector3(x + L*0.52, 0, z + side*(W/2 + 0.36)), viewDirection: new THREE.Vector3(0.25, 0.05, side) }, dispose() { own.forEach((o) => o.dispose()); },
  };
}

const room = (id, parts, lamp) => (ctx) => {
  const { THREE } = ctx, group = new THREE.Group(), list = parts.map(([make, o]) => make(ctx, o)); list.forEach((p) => group.add(p.group));
  const lights = []; if (lamp?.moon) { // 창으로 든 달빛: 바닥에 창살 무늬를 더해 그리고, 그 자리에서 약하게 되비춘다
    const [x, z] = lamp.moon, m = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.25), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 u; float box(float a, float b, float x){ return smoothstep(a - 0.03, a + 0.03, x)*smoothstep(b + 0.03, b - 0.03, x); } void main(){ vec2 p = vec2(u.x + (u.y - 0.5)*0.16, u.y); float w = box(0.10, 0.90, p.x)*box(0.08, 0.92, p.y); w *= 1.0 - 0.9*box(0.47, 0.52, p.x); w *= 1.0 - 0.9*max(box(0.33, 0.37, p.y), box(0.63, 0.67, p.y)); float plank = 0.75 + 0.25*step(0.06, fract(u.y*11.0)); gl_FragColor = vec4(vec3(0.052, 0.040, 0.034)*w*plank, 1.0); }' }));
    m.rotation.x = -Math.PI/2; m.position.set(x, 0.006, z); group.add(m); const l = new THREE.PointLight(0xa8bfd6, 0.34, 6, 1.3); l.position.set(x - 0.4, 1.7, z + 0.9); group.add(l); lights.push(l); } else if (lamp) { const l = new THREE.PointLight(...lamp.light); l.position.set(...lamp.at); l.castShadow = true; lights.push(l); group.add(l); }
  return { id, group, colliders: list.map((p) => p.collider), interactables: list.map((p) => p.interactable), hideSpots: list.map((p) => p.spot), lights, setLoop() {}, update() {}, dispose() { list.forEach((p) => p.dispose()); } };
};

export const previewRooms = {
  jihun: room('jihun', [[wardrobe, { id: 'hide_jihun_wardrobe', x: -1.29, z: -9.03, face: 1 }], [bed, { id: 'hide_jihun_bed', x: -1.28, z: -6.22, side: -1 }]], { moon: [0.62, -9.02] }), // 창으로 드는 달빛
  seoyeon: room('seoyeon', [[wardrobe, { id: 'hide_seoyeon_wardrobe', x: 7.89, z: -11.10, face: -1 }]]),
  living: room('living', [], { light: [0xffbd84, 2.6, 9, 1.5], at: [0.42, 1.12, -4.55] }),
};
