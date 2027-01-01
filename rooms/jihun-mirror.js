// 천을 덮은 전신 거울. 5회차에 가까이 가면 천이 흘러내리고, 처음으로 플레이어의 모습이 비친다.
// 비친 모습은 따로 만든 사람 모형을 거울을 그릴 때에만 켜서 보여 준다.
import { Cloth, SOLID, noise3, util } from './bedkit.js';

export function createMirror(ctx, kit, { at, group }) {
  const { THREE, events, state } = ctx, { rbox, detail, tone } = kit, { smooth } = util;
  const [X, , Z] = at, HW = 0.232, Y0 = 0.075, Y1 = 1.455; // 바깥 반폭, 아래, 위
  const root = new THREE.Group(); root.name = 'covered_mirror'; group.add(root);

  /* 틀과 받침 */
  {
    const b = kit.batch(), arch = (hw, y0, y1) => { const s = new THREE.Shape(); s.moveTo(-hw, y0); s.lineTo(hw, y0); s.lineTo(hw, y1 - hw); s.absarc(0, y1 - hw, hw, 0, Math.PI); s.lineTo(-hw, y0); return s; };
    const f = arch(HW, Y0, Y1); f.holes.push(new THREE.Path(arch(HW - 0.034, Y0 + 0.040, Y1 - 0.034).getPoints(16)));
    b.add(kit.extrude(f, 0.024, 0.003, 20), 'woodRed', { at: [X - 0.012, 0, Z], rot: [0, Math.PI/2, 0], color: 0xb0b0b0 });
    b.add(kit.extrude(arch(HW - 0.02, Y0 + 0.02, Y1 - 0.02), 0.004, 0, 16), 'woodDeep', { at: [X - 0.016, 0, Z], rot: [0, Math.PI/2, 0] });
    for (const s of [-1, 1]) {
      const z = Z + s*(HW + 0.016); b.add(rbox(0.024, 0.86, 0.022, 0.004), 'woodRed', { at: [X, 0.45, z], color: 0xa8a8a8 });
      b.add(kit.extrude((() => { const p = new THREE.Shape(); p.moveTo(-0.185, 0); p.lineTo(-0.15, 0); p.quadraticCurveTo(0, 0.045, 0.15, 0); p.lineTo(0.185, 0); p.quadraticCurveTo(0.17, 0.022, 0.13, 0.034); p.quadraticCurveTo(0, 0.080, -0.13, 0.034); p.quadraticCurveTo(-0.17, 0.022, -0.185, 0); return p; })(), 0.020, 0.002, 8), 'woodRed', { at: [X, 0, z - 0.010], color: 0xa0a0a0 });
      b.add(kit.lathe([[0, 0.018], [0.010, 0.016], [0.013, 0.008], [0.008, 0]], 12), 'brass', { at: [X, 0.80, z + s*0.011], rot: [s*Math.PI/2, 0, 0] });
    }
    b.add(rbox(0.018, 0.020, HW*2 + 0.02, 0.003), 'woodRed', { at: [X, 0.055, Z], color: 0x999999 });
    root.add(b.build({ name: 'mirror_frame' }));
  }
  const glassGeo = (() => { const hw = HW - 0.032, y0 = Y0 + 0.038, y1 = Y1 - 0.032, s = new THREE.Shape(); s.moveTo(-hw, y0); s.lineTo(hw, y0); s.lineTo(hw, y1 - hw); s.absarc(0, y1 - hw, hw, 0, Math.PI); return new THREE.ShapeGeometry(s, 24); })();
  const place = (m) => { m.position.set(X + 0.004, 0, Z); m.rotation.y = Math.PI/2; root.add(m); return m; };
  // 덮여 있는 동안 아래로 조금 보이는 유리
  const dull = place(new THREE.Mesh(glassGeo, kit.keep(new THREE.MeshStandardMaterial({ color: 0x3a3836, roughness: 0.24, metalness: 0.85, envMapIntensity: 1.4 })))); dull.name = 'mirror_dull';

  /* ---------------- 거울에 비친 화면 */
  const size = ctx.quality === 'high' ? 1024 : ctx.quality === 'medium' ? 640 : 320;
  let target = null;
  const texM = new THREE.Matrix4(), mirrorMat = kit.keep(new THREE.ShaderMaterial({
    fog: false, uniforms: { tMirror: { value: null }, uM: { value: texM }, uNoise: { value: ctx.materials.noise }, uFade: { value: 0 } },
    vertexShader: 'uniform mat4 uM; varying vec4 vP; varying vec2 vL; void main(){ vP = uM*vec4(position, 1.0); vL = position.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tMirror, uNoise; uniform float uFade; varying vec4 vP; varying vec2 vL;
      void main(){
        vec4 n = texture2D(uNoise, vL*1.3), m = texture2D(uNoise, vL*7.0);
        vec2 uv = vP.xy/vP.w + (m.rg - 0.5)*0.0016;
        vec3 c = texture2D(tMirror, uv).rgb*vec3(0.90, 0.93, 0.90);
        float edge = smoothstep(0.155, 0.205, abs(vL.x) + 0.03*n.r) + (1.0 - smoothstep(0.10, 0.20, vL.y - 0.05*n.g));
        float spot_ = smoothstep(0.60, 0.74, n.b*0.6 + m.r*0.4)*clamp(edge + 0.12, 0.0, 1.0); // 가장자리부터 벗겨진 은막
        c = mix(c*(0.80 + 0.2*n.a) + vec3(0.0022, 0.0020, 0.0016)*n.r, vec3(0.010, 0.009, 0.007), clamp(spot_*0.85, 0.0, 1.0));
        gl_FragColor = vec4(c*uFade, 1.0);
      }`,
  }));
  const glass = place(new THREE.Mesh(glassGeo, mirrorMat)); glass.name = 'mirror_glass'; glass.visible = false;

  const vcam = Object.assign(new THREE.PerspectiveCamera(), { userData: { room: 'jihun' } }), plane = new THREE.Plane(), v4 = new THREE.Vector4(), q4 = new THREE.Vector4();
  const nrm = new THREE.Vector3(), pos = new THREE.Vector3(), cpos = new THREE.Vector3(), view = new THREE.Vector3(), look = new THREE.Vector3(), tgt = new THREE.Vector3(), rotM = new THREE.Matrix4();
  let person = null, busy = false;
  glass.onBeforeRender = (renderer, scene, camera) => {
    if (busy || camera === vcam) return;
    pos.setFromMatrixPosition(glass.matrixWorld); cpos.setFromMatrixPosition(camera.matrixWorld); rotM.extractRotation(glass.matrixWorld);
    nrm.set(0, 0, 1).applyMatrix4(rotM); view.subVectors(pos, cpos); if (view.dot(nrm) > 0) return;
    view.reflect(nrm).negate().add(pos); rotM.extractRotation(camera.matrixWorld);
    look.set(0, 0, -1).applyMatrix4(rotM).add(cpos); tgt.subVectors(pos, look).reflect(nrm).negate().add(pos);
    vcam.position.copy(view); vcam.up.set(0, 1, 0).applyMatrix4(rotM).reflect(nrm); vcam.lookAt(tgt); vcam.far = 14; vcam.near = camera.near; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(camera.projectionMatrix);
    texM.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse).multiply(glass.matrixWorld);
    // 거울 뒤에 있는 것은 잘라 낸다
    plane.setFromNormalAndCoplanarPoint(nrm, pos).applyMatrix4(vcam.matrixWorldInverse); v4.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = vcam.projectionMatrix.elements; q4.set((Math.sign(v4.x) + e[8])/e[0], (Math.sign(v4.y) + e[9])/e[5], -1, (1 + e[10])/e[14]); v4.multiplyScalar(2/v4.dot(q4)); e[2] = v4.x; e[6] = v4.y; e[10] = v4.z + 1 - 0.003; e[14] = v4.w;

    target ??= kit.keep(new THREE.WebGLRenderTarget(size, Math.round(size*0.75), { type: THREE.HalfFloatType, samples: ctx.quality === 'low' ? 0 : 2 }));
    mirrorMat.uniforms.tMirror.value = target.texture;
    const hide = [camera.getObjectByName('viewmodel'), scene.getObjectByName('dust'), glass].filter(Boolean).map((o) => [o, o.visible]);
    busy = true; hide.forEach(([o]) => { o.visible = false; });
    posePerson(); person.root.visible = !state.player.hidden;
    const prev = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, clear = renderer.autoClear;
    renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(target); renderer.state.buffers.depth.setMask(true); renderer.clear(); renderer.render(scene, vcam);
    renderer.shadowMap.autoUpdate = auto; renderer.autoClear = clear; renderer.setRenderTarget(prev);
    person.root.visible = false; hide.forEach(([o, v]) => { o.visible = v; }); busy = false;
  };
  function posePerson() {
    const P = state.player; person.root.position.set(P.position.x, P.crouching ? -0.42 : 0, P.position.z); person.root.rotation.y = P.yaw + Math.PI; // 모형은 +z 를 본다
    person.head.rotation.x = -util.clamp(P.pitch, -0.5, 0.5)*0.7; person.up.visible = !!P.flashlight; person.down.visible = !P.flashlight; person.glow.visible = !!P.flashlight; person.root.updateMatrixWorld(true);
  }

  /* ---------------- 거울을 덮은 천 */
  const over = SOLID.arch([X, Z], HW + 0.032, 0.0, Y1 + 0.014, 0.050), floor = SOLID.floor(0.002); over.friction = 0.35; floor.friction = 0.85;
  const RA = HW + 0.036, crown = (z) => RA - Math.sqrt(Math.max(0.004, RA*RA - Math.min(z*z, RA*RA*0.9))) + Math.max(0, Math.abs(z) - RA*0.95)*0.4; // 둥근 꼭대기를 따라 놓는다
  const nu = kit.cells(42), nv = kit.cells(48), W = 1.20, H = 1.54, front = 0.560, SK = 0.16;
  const cloth = new Cloth({ nu, nv, w: W, h: H, solids: [over, floor, SOLID.wall('x', -1.10, 1)], friction: 0.5, bend: 0.06, damping: 0.98, gap: 0.006, place: (u, v) => {
    // 살짝 비스듬히 걸쳐서 한쪽 귀퉁이가 더 내려온다
    const z = (u - 0.5)*W, s = (front - v)*H + z*SK, x = Math.sign(s)*Math.min(Math.abs(s), 0.03 + 0.20*Math.abs(s)), drop = Math.max(0, Math.abs(s) - Math.abs(x)*0.8);
    return [X + x + (0.034*Math.sin(u*31 + 1.5*noise3(u*3, v, 5)) + 0.02*noise3(u*5, v*5, 2))*Math.min(1, Math.abs(s)*3), Y1 + 0.022 - drop*0.96 - crown(z), Z + z*(1 - 0.16*Math.min(1, Math.abs(s)*2.2)) - (front - v)*H*SK*0.7 + 0.02*noise3(u*3, v*4, 8)];
  } });
  { // 덮여 있는 동안에는 꼭대기를 붙들어 둔다
    const pins = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const z = (i/nu - 0.5)*W, s = (front - j/nv)*H + z*SK; if (Math.abs(s) < 0.03 && Math.abs(z) < 0.12) pins.push(j*(nu + 1) + i); }
    pins.forEach((k) => { cloth.pin[k] = 1; }); cloth.run(detail ? 170 : 100, 7);
  }
  const draped = cloth.p.slice(), held = cloth.pin.slice();
  const geo = kit.clothGeometry(cloth, { k: 3 }), sheet = new THREE.Mesh(kit.batch().add(geo, 'cover', { color: 0x9a9080 }) && geo, kit.material('cover', 'fabric', { ...kit.linen, side: THREE.DoubleSide, grime: { stain: 0.85, scale: 1.7 } }));
  sheet.castShadow = sheet.receiveShadow = true; sheet.frustumCulled = false; sheet.name = 'mirror_cloth'; root.add(sheet);

  const zone = kit.zone([X - 0.05, 0.45, Z - 0.24], [X + 0.06, 1.45, Z + 0.24]); root.add(zone);
  let loop = 1, phase = 'covered', t = 0, stare = 0, open = false; // covered -> falling -> fallen
  function reset() { cloth.p.set(draped); cloth.q.set(draped); cloth.wind = null; over.friction = 0.35; cloth.pin.set(held); geo.userData.sync(); phase = 'covered'; open = false; t = stare = 0; glass.visible = false; dull.visible = true; mirrorMat.uniforms.uFade.value = 0; }
  function release() {
    person ??= buildPerson(kit, group); over.friction = 0; cloth.pin.fill(0); phase = 'falling'; t = 0;
    // 앞쪽이 더 무거워 미끄러지기 시작한다. 살짝 앞으로 끌어 준다
    cloth.wind = (x, y) => [t < 0.9 ? 5.5 : y > 0.25 ? 1.2 : 0, t < 0.7 && x > X ? -3.0 : 0, y > 0.3 ? 0.5 : 0];
    glass.visible = true; dull.visible = false;
  }
  function settle(steps) { for (let i = 0; i < steps; i++) { t += 1/60; cloth.step(1/60, 5); } geo.userData.sync(); phase = 'fallen'; open = true; mirrorMat.uniforms.uFade.value = 1; }

  return {
    zone, root, view: { from: [X + 1.1, 1.35, Z], to: [X, 0.9, Z] }, soon: () => (loop === 5 ? [glass] : []), get open() { return open; }, get phase() { return phase; }, release,
    setLoop(n) {
      const was = loop; loop = n;
      if (n !== 5) { if (phase !== 'covered' || was === 5) reset(); return; }
      if (phase !== 'covered') return;
      person ??= buildPerson(kit, group); // 천이 미끄러지는 순간 멈추지 않게 미리 만든다
      if (state.hasClue('mirror_uncovered') || state.flags.jihun_mirror) { release(); settle(200); } // 이미 벗겨진 뒤에 이어하기
    },
    // 그림자를 다시 그려야 하면 true
    update(dt) {
      if (phase === 'covered') {
        if (loop !== 5) return false;
        const P = state.player, dx = X - P.position.x, dz = Z - P.position.z, d = Math.hypot(dx, dz);
        const seen = P.room === 'jihun' && !P.hidden && d < 2.5 && (P.forward.x*dx + P.forward.z*dz)/(d*Math.hypot(P.forward.x, P.forward.z) || 1) > 0.80;
        stare = seen ? stare + dt : Math.max(0, stare - dt*0.5);
        if (stare > 0.9) { release(); events.emit('sound:play', { id: 'cloth_fall', position: new THREE.Vector3(X, 1.0, Z) }); }
        return false;
      }
      if (phase === 'falling') {
        t += dt; cloth.step(1/60, 5); if (dt > 0.025) cloth.step(1/60, 5); geo.userData.sync();
        mirrorMat.uniforms.uFade.value = smooth(0.0, 0.5, t);
        if (t > 1.5 && !open) { open = true; state.flags.jihun_mirror = true; }
        if (t > 4.5) phase = 'fallen';
        return true;
      }
      return false;
    },
    dispose() { person?.dispose(); },
  };
}

/* ------------------------------------------------------------------ 거울에 비치는 사람. 원점은 발밑, 앞은 +z */
function buildPerson(kit, group) {
  const { THREE, detail, tone } = kit, { smooth, clamp, ridge3 } = util;
  const root = new THREE.Group(); root.name = 'reflection'; root.visible = false; group.add(root);
  const SKIN = tone(0xa9836d), HOOD = tone(0x34373a), JEAN = tone(0x23272e), HAIR = tone(0x100d0c);
  const ring = (x, y, z, rx, rz, n = 1.15) => ({ c: [x, y, z], a: [rx, 0, 0], b: [0, 0, rz], n });
  const fold = (s, k = 0.10, f = 5) => (u, v, a) => k*(ridge3(Math.cos(a)*1.3 + s, v*f, Math.sin(a)*1.3) - 0.55) + 0.03*noise3(Math.cos(a)*3, v*9, s);
  const seg = detail ? 26 : 14, b = kit.batch();

  // 몸통과 다리
  b.add(kit.loft([ring(0, 0.845, 0, 0.176, 0.118), ring(0, 0.90, 0, 0.180, 0.122), ring(0, 1.02, 0.004, 0.166, 0.112), ring(0, 1.18, 0.008, 0.186, 0.122), ring(0, 1.31, 0.002, 0.205, 0.116, 1.3), ring(0, 1.385, -0.006, 0.178, 0.094, 1.2), ring(0, 1.435, -0.008, 0.100, 0.074), ring(0, 1.470, -0.004, 0.064, 0.062)], seg, { sub: 5, bump: fold(2, 0.09, 6) }), 'cloth', { color: HOOD });
  b.add(kit.loft([ring(0, 0.835, 0, 0.178, 0.120), ring(0, 0.875, 0, 0.184, 0.126)], seg, { sub: 2 }), 'cloth', { color: HOOD.clone().multiplyScalar(0.7) });
  b.add(kit.loft([ring(0, 1.415, -0.030, 0.108, 0.090), ring(0, 1.452, -0.050, 0.122, 0.092), ring(0, 1.500, -0.062, 0.104, 0.070), ring(0, 1.525, -0.060, 0.066, 0.040)], seg, { sub: 4, bump: fold(7, 0.12, 3) }), 'cloth', { color: HOOD.clone().multiplyScalar(0.85) });
  for (const s of [-1, 1]) {
    b.add(kit.loft([ring(s*0.088, 0.90, 0, 0.094, 0.112), ring(s*0.092, 0.74, 0.004, 0.086, 0.094), ring(s*0.094, 0.50, 0.010, 0.062, 0.068), ring(s*0.096, 0.30, -0.002, 0.060, 0.066), ring(s*0.098, 0.09, -0.006, 0.058, 0.064), ring(s*0.098, 0.045, 0.000, 0.062, 0.070)], seg, { sub: 5, bump: fold(s*4 + 9, 0.12, 7) }), 'cloth', { color: JEAN });
    b.add(kit.softBox(0.088, 0.070, 0.262, 0.032, 0.02), 'matte', { at: [s*0.100, 0.036, 0.045], rot: [0, s*0.10, 0], color: 0x3a3733 });
    b.add(kit.tube([[s*0.030, 1.42, 0.060], [s*0.036, 1.34, 0.112], [s*0.034, 1.24, 0.128]], 0.0028, { seg: 12, sides: 5 }), 'cloth', { color: 0x8a867a });
  }
  b.add(kit.loft([ring(0, 1.44, -0.004, 0.050, 0.052), ring(0, 1.50, 0.004, 0.049, 0.050), ring(0, 1.56, 0.012, 0.052, 0.054)], 16, { sub: 2 }), 'skin', { color: SKIN.clone().multiplyScalar(0.8) });
  kit.ownMaterial('skin', { roughness: 0.62 });

  // 팔: 늘어뜨린 것과 손전등을 든 것
  const arm = (bb, s, pts, hand) => {
    const v = pts.map((p) => new THREE.Vector3(...p)), rings = v.map((p, i) => { const d = (v[Math.min(i + 1, v.length - 1)]).clone().sub(v[Math.max(i - 1, 0)]).normalize(), a = new THREE.Vector3(1, 0, 0).cross(d); if (a.lengthSq() < 0.05) a.set(0, 0, 1); a.normalize(); const c = d.clone().cross(a), r = [0.066, 0.062, 0.050, 0.047, 0.042][i]; return { c: p.toArray(), a: a.multiplyScalar(r).toArray(), b: c.multiplyScalar(r).toArray() }; });
    bb.add(kit.loft(rings, seg - 6, { sub: 5, bump: fold(s*3 + 1, 0.16, 6) }), 'cloth', { color: HOOD });
    const w = v.at(-1), d = w.clone().sub(v.at(-2)).normalize(), h = w.clone().addScaledVector(d, 0.045);
    bb.add(kit.softBox(0.030, 0.095, 0.075, 0.014, 0.012), 'skin', { at: h.toArray(), rot: hand, color: SKIN });
    for (let k = 0; k < 4; k++) bb.add(new THREE.CapsuleGeometry(0.0085, 0.052, 4, 8), 'skin', { at: h.clone().addScaledVector(d, 0.068 - Math.abs(k - 1.3)*0.006).add(new THREE.Vector3(0, 0, (k - 1.5)*0.0175)).toArray(), rot: [0, 0, s*0.12], color: SKIN });
  };
  arm(b, 1, [[0.180, 1.365, -0.004], [0.232, 1.255, -0.006], [0.258, 1.100, 0.000], [0.262, 0.980, 0.022], [0.258, 0.855, 0.050]], [0, 0, 0]);
  const armUp = kit.batch(), armDown = kit.batch();
  arm(armDown, -1, [[-0.180, 1.365, -0.004], [-0.232, 1.255, -0.006], [-0.258, 1.100, 0.000], [-0.262, 0.980, 0.022], [-0.258, 0.855, 0.050]], [0, 0, 0]);
  arm(armUp, -1, [[-0.180, 1.365, -0.004], [-0.238, 1.250, -0.004], [-0.256, 1.115, 0.030], [-0.225, 1.110, 0.150], [-0.170, 1.150, 0.270]], [Math.PI/2, 0, 0]);
  armUp.add(kit.lathe([[0, -0.125], [0.017, -0.124], [0.018, 0.03], [0.030, 0.07], [0.034, 0.112], [0.029, 0.112], [0, 0.085]], 18), 'shiny', { at: [-0.150, 1.178, 0.345], rot: [Math.PI/2 - 0.05, 0, 0], color: 0x141414 });

  /* 머리 */
  const head = new THREE.Group(); head.position.set(0, 1.545, 0.012);
  const hb = kit.batch(), G = (x, c, w) => Math.exp(-(((x - c)/w)**2));
  const shape = (x, y, z) => { // 단위 방향 -> 머리 표면
    const f = Math.max(0, z), jaw = smooth(0.05, -0.95, y);
    let r = [0.0745*(1 - 0.34*jaw), y > 0 ? 0.108 : 0.124, z > 0 ? 0.094*(1 - 0.10*jaw) : 0.100*(1 - 0.22*jaw)];
    let p = [x*r[0], y*r[1], z*r[2]];
    p[2] += f*(0.0225*G(x, 0, 0.13)*G(y, -0.17, 0.13) + 0.010*G(x, 0, 0.10)*G(y, 0.03, 0.16) + 0.0055*G(y, 0.27, 0.12)*G(x, 0, 0.62) - 0.0125*(G(x, 0.37, 0.15) + G(x, -0.37, 0.15))*G(y, 0.07, 0.11)
      + 0.0060*G(x, 0, 0.24)*G(y, -0.44, 0.055) + 0.0055*G(x, 0, 0.22)*G(y, -0.56, 0.055) - 0.0060*G(x, 0, 0.30)*G(y, -0.50, 0.028) + 0.0090*G(x, 0, 0.30)*G(y, -0.86, 0.14));
    return p;
  };
  const face = new THREE.IcosahedronGeometry(1, detail ? 22 : 12), fp = face.attributes.position, fc = new Float32Array(fp.count*3);
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), y = fp.getY(i), z = fp.getZ(i), p = shape(x, y, z), f = z > 0 ? 1 : 0; fp.setXYZ(i, ...p);
    const eye = f*(G(x, 0.37, 0.20) + G(x, -0.37, 0.20))*G(y, 0.04, 0.15), lip = f*G(x, 0, 0.21)*G(y, -0.50, 0.095), brow = f*(G(x, 0.38, 0.19) + G(x, -0.38, 0.19))*G(y, 0.235, 0.038), stub = f*0.18*smooth(-0.35, -0.75, y);
    const k = (1 - 0.48*eye)*(1 - 0.72*brow)*(1 - stub)*(0.94 + 0.08*noise3(x*9, y*9, z*9)); fc.set([SKIN.r*k*(1 + 0.02*lip), SKIN.g*k*(1 - 0.36*lip), SKIN.b*k*(1 - 0.30*lip)], i*3);
  }
  face.setAttribute('color', new THREE.BufferAttribute(fc, 3)); hb.add(kit.weld(face), 'skin');
  for (const s of [-1, 1]) {
    const e = shape(s*0.365, 0.062, 0.93); hb.add(new THREE.SphereGeometry(0.0125, 16, 12), 'shiny', { at: [e[0], e[1], e[2] - 0.0085], color: 0x8f8a84 }); hb.add(new THREE.SphereGeometry(0.0062, 12, 10), 'shiny', { at: [e[0]*0.995, e[1], e[2] - 0.0012], scale: [1, 1, 0.45], color: 0x0c0705 });
    for (const [o, k] of [[0.0072, 1], [-0.0062, 0.75]]) hb.add(new THREE.CapsuleGeometry(0.0034, 0.020, 4, 8), 'skin', { at: [e[0], e[1] + o, e[2] + 0.0018*k], rot: [0, s*0.35, Math.PI/2 + s*0.06], color: SKIN.clone().multiplyScalar(0.60*k) });
    hb.add(new THREE.SphereGeometry(0.030, 12, 10), 'skin', { at: [s*0.0745, -0.004, -0.008], rot: [0.12, s*0.35, 0], scale: [0.32, 1.0, 0.62], color: SKIN.clone().multiplyScalar(0.82) });
  }
  const hair = new THREE.IcosahedronGeometry(1, detail ? 20 : 10), hp = hair.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i), p = shape(x, y, Math.min(z, 0.75)), line = z > 0.1 ? smooth(0.40, 0.56, y + 0.10*noise3(x*6, 2, 4)) : smooth(-0.42 + 0.35*Math.max(0, z), -0.28, y);
    const g = 0.004 + 0.019*smooth(-0.4, 0.7, y) + 0.008*ridge3(x*8 + y*2, z*3, y*2) + 0.003*ridge3(x*22, z*7, y*4), k = 1 + (line*g - (1 - line)*0.012)/0.095; hp.setXYZ(i, p[0]*k, p[1]*k, p[2]*k);
  }
  hb.add(kit.weld(hair), 'hair', { color: HAIR }); kit.ownMaterial('hair', { roughness: 0.52, side: THREE.DoubleSide });
  const R = kit.rnd; for (let i = 0; i < (detail ? 64 : 26); i++) { // 이마로 흘러내린 앞머리와 귀 옆 머리
    const side = i % 4 === 0, a = side ? (i % 8 ? 1 : -1)*R.in(0.95, 1.5) : R.in(-0.95, 0.95), l = side ? R.in(0.42, 0.65) : R.in(0.16, 0.46), top = shape(Math.sin(a)*0.55, 0.80, Math.cos(a)*0.55), mid = shape(Math.sin(a*1.04)*0.86, 0.48, Math.cos(a)*0.86), lo = shape(Math.sin(a*1.02 + R.in(-0.08, 0.08))*0.96, 0.48 - l, Math.cos(a)*0.96), o = R.in(1.06, 1.14);
    hb.add(kit.strap([top.map((v) => v*1.18), mid.map((v, k) => v*(k === 1 ? 1.05 : o + 0.05)), lo.map((v, k) => v*(k === 1 ? 1 : o))], R.in(0.006, 0.012), [Math.sin(a), 0.25, Math.cos(a)]), 'hair', { color: HAIR });
  }
  head.add(hb.build({ name: 'reflection_head', cast: false }));
  const up = armUp.build({ name: 'reflection_up', cast: false }), down = armDown.build({ name: 'reflection_down', cast: false });
  root.add(b.build({ name: 'reflection_body', cast: false }), head, up, down);
  // 거울 속 손전등의 빛점
  const t = kit.canvasTexture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,250,240,1)'); r.addColorStop(0.2, 'rgba(255,240,220,.5)'); r.addColorStop(1, 'rgba(255,230,200,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  const glow = new THREE.Sprite(kit.keep(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.8 }))); glow.position.set(-0.146, 1.184, 0.465); glow.scale.setScalar(0.30); root.add(glow); void clamp;
  return { root, head, up, down, glow, dispose() { root.removeFromParent(); } };
}
