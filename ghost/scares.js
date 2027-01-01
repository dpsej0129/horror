// 연출: 나타나기 전의 예고(불빛), 복도 끝의 형체, 갑작스러운 등장, 잡혔을 때의 장면.
// 설정 state.settings.reduceFlashing(점멸 줄이기), reduceScares(점프스케어 줄이기)를 매번 읽는다.
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), rand = (a, b) => a + Math.random()*(b - a), ease = (t) => t*t*(3 - 2*t);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const MAX_JUMPS = 2; // 회차마다

/* ------------------------------------------------------------------ 화면 효과를 한데 모아 더한다 */

// 다른 모듈이 postfx.params 를 바꾸면 그 값을 새 기준으로 삼는다. 여러 곳에서 써도 값이 쌓이지 않는다.
const FX = new WeakMap();
export function screenFx(engine) {
  if (FX.has(engine)) return FX.get(engine);
  const p = engine.postfx.params, keys = ['vignette', 'aberration', 'grain', 'saturation', 'exposure', 'fade', 'contrast'], base = {}, wrote = {}, layers = new Map(), tint = new THREE.Vector3(1, 1, 1), tintBase = p.tint.clone(), tintWrote = p.tint.clone();
  for (const k of keys) base[k] = wrote[k] = p[k];
  const api = {
    // values: vignette/aberration/grain/saturation/contrast 는 더하고, exposure 는 곱하고, fade 는 큰 쪽을, tint 는 곱한다
    set(name, values) { if (values) layers.set(name, values); else layers.delete(name); },
    apply() {
      for (const k of keys) if (p[k] !== wrote[k]) base[k] = p[k]; if (!p.tint.equals(tintWrote)) tintBase.copy(p.tint);
      const v = { ...base }; tint.copy(tintBase);
      for (const l of layers.values()) for (const [k, x] of Object.entries(l)) { if (k === 'tint') tint.multiply(x); else if (k === 'exposure') v.exposure *= x; else if (k === 'fade') v.fade = Math.max(v.fade, x); else v[k] += x; }
      v.saturation = clamp(v.saturation, 0, 1.5); v.vignette = clamp(v.vignette, 0, 1.35); for (const k of keys) p[k] = wrote[k] = v[k]; p.tint.copy(tint); tintWrote.copy(tint);
    },
    dispose() { for (const k of keys) p[k] = base[k]; p.tint.copy(tintBase); FX.delete(engine); },
  };
  FX.set(engine, api); return api;
}

/* ------------------------------------------------------------------ 불빛 */

function createFlicker(ctx, engine) {
  const { state } = ctx, flash = engine.player.flash, flashBase = { intensity: flash.intensity, bounce: flash.bounce }, book = new Map(), sets = new WeakMap();
  let dimTo = 1, dimmed = 1, level = 0, dark = 0, value = 1, target = 1, wait = 0, soft = 0, clock = 0;
  return {
    get value() { return value; },
    set(k) { level = Math.max(level, k); },          // 매 프레임 부른다. 0~1
    dim(k) { dimTo = Math.min(dimTo, k); },           // 손전등만 약해진다. 매 프레임 부른다
    cut(seconds) { dark = Math.max(dark, state.settings.reduceFlashing ? 0 : seconds); if (state.settings.reduceFlashing) soft = Math.max(soft, seconds + 0.6); }, // 잠깐 꺼짐
    update(dt) {
      clock += dt; const calm = state.settings.reduceFlashing;
      if (calm) { // 깜빡이지 않고 천천히 어두워졌다 밝아진다
        soft = Math.max(0, soft - dt); const goal = soft > 0 ? 0.35 : 1 - level*(0.28 + 0.14*Math.sin(clock*1.1)); value += (goal - value)*(1 - Math.exp(-dt*2.2)); dark = 0;
      } else {
        if ((wait -= dt) <= 0) { // 1초에 세 번을 넘지 않게 간격을 둔다
          if (target < 0.95 || level < 0.02) { target = 1; wait = rand(0.26, 0.9)/(0.5 + level); } else { target = 1 - level*rand(0.45, 0.95); wait = rand(0.05, 0.13); }
        }
        const goal = dark > 0 ? 0.02 : target*(1 - level*0.12); value += (goal - value)*(1 - Math.exp(-dt*(goal < value ? 45 : 18))); dark = Math.max(0, dark - dt);
      }
      level = 0; if (value > 0.995) value = 1;
      for (const r of engine.rooms.values()) { if (r.id.endsWith('_fx')) continue; let set = sets.get(r); if (set?.count !== r.lights.length) { set = Object.assign(new Set(r.lights), { count: r.lights.length }); sets.set(r, set); } for (const l of set) { const b = book.get(l); if (!b) { if (value < 1) book.set(l, { base: l.intensity, wrote: l.intensity }); else continue; } const q = book.get(l); if (l.intensity !== q.wrote) q.base = l.intensity; l.intensity = q.wrote = q.base*value; if (value === 1) book.delete(l); } }
      dimmed += (dimTo - dimmed)*(1 - Math.exp(-dt*(dimTo < dimmed ? 26 : 3))); dimTo = 1; const f = (dark > 0 || soft > 0 ? value : 0.35 + 0.65*value)*dimmed; flash.intensity = flashBase.intensity*f; flash.bounce = flashBase.bounce*f;
    },
    dispose() { Object.assign(flash, flashBase); for (const [l, q] of book) if (l.intensity === q.wrote) l.intensity = q.base; },
  };
}

/* ------------------------------------------------------------------ 복도 끝: 빛이 새는 문과 안개 */

const FAR = Object.freeze({ x: 3.08, z: -15.1 }); // 1회차의 형체가 서는 자리. 복도 남쪽에서 보면 열린 문짝 바로 옆에 겹쳐 보인다
function createHallScene(ctx, engine) {
  const { materials } = ctx, group = new THREE.Group(), own = []; group.name = 'ghostHall'; group.visible = false;
  const level = { value: 0 }, clock = { value: 0 };
  const glow = (frag, extra = {}) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uLevel: level, uTime: clock }, vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vW; uniform float uLevel, uTime; float h(vec3 p){ p = fract(p*0.3183099 + 0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
      float n(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0 - 2.0*f); return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y), mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){ ${frag} }`, ...extra }); own.push(m); return m; };
  const add = (geo, mat, order = 3) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; group.add(m); own.push(geo); return m; };
  const door = engine.shell.doorById.door_dohyun, x = 2.6, z = door.center.z, w = 0.78;
  // 문 구멍을 채운 차가운 빛. 복도 남쪽에서는 가느다란 세로줄로 보인다
  const slit = add(new THREE.PlaneGeometry(w, 2.0), glow('gl_FragColor = vec4(vec3(0.42, 0.66, 0.90)*(0.70 + 0.30*vUv.y)*(0.06 + 0.94*smoothstep(0.03, 0.26, vUv.x))*uLevel, 1.0);', { blending: THREE.NormalBlending })); slit.rotation.y = Math.PI/2; slit.position.set(x + 0.006, 1.0, z + 0.05);
  const cold = (m) => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.color?.multiply(new THREE.Color(0.50, 0.60, 0.62)); own.push(c); return c; }; // 등 뒤의 찬빛만 받은 색
  // 복도 쪽으로 열린 문짝. 북쪽 문설주에 달려 있다
  const leaf = new THREE.Group(); leaf.position.set(x + 0.01, 0.01, z - w/2); leaf.rotation.y = -Math.PI/2 + 0.50; group.add(leaf);
  const panel = new THREE.Mesh(door.leaf.geometry, cold(door.leaf.material)); panel.castShadow = false; panel.receiveShadow = true; leaf.add(panel);
  // 바닥에 비친 빛줄기
  const floor = add(new THREE.PlaneGeometry(1.4, 1.9), glow(`float a = vW.x - ${x.toFixed(2)}, b = vW.z - (${(z + w/2).toFixed(3)}); float spread = 0.02 + a*0.16; float e = smoothstep(spread + 0.04, spread - 0.03, b)*smoothstep(-0.42 - a*0.05, -0.10, b);
      float plank = 0.72 + 0.5*n(vec3(vW.x*3.0, vW.z*22.0, 0.0)); gl_FragColor = vec4(vec3(0.40, 0.52, 0.68)*e*plank*(0.20 + 0.80*exp(-a*1.5))*0.15*uLevel, 1.0);`)); floor.rotation.x = -Math.PI/2; floor.position.set(3.3, 0.012, z);
  // 안개. 여러 겹의 면을 겹쳐 깊이를 준다
  const mist = []; for (let k = 0; k < 6; k++) {
    const m = add(new THREE.PlaneGeometry(1.42, 2.4), glow(`vec2 q = vUv - vec2(0.5, 0.42); float f = n(vec3(vW.x*1.6 + uTime*0.05, vW.y*1.5 - uTime*0.03, ${(k*3.7).toFixed(1)} + uTime*0.04))*0.65 + n(vec3(vW.x*4.0 - uTime*0.07, vW.y*3.4, ${(k*5.1).toFixed(1)}))*0.35;
      float side = exp(-vUv.x*1.6)*1.1 + 0.35, low = exp(-vUv.y*3.2)*0.9, body = smoothstep(0.02, 0.30, vUv.y + 0.15)*smoothstep(1.0, 0.62, vUv.y); float hole = 1.0 - 0.72*exp(-dot((vUv - vec2(0.62, 0.52))*vec2(3.0, 3.6), (vUv - vec2(0.62, 0.52))*vec2(3.0, 3.6)));
      gl_FragColor = vec4(vec3(0.62, 0.74, 0.88)*(f*f*1.8)*(side*body*hole + low)*${(0.0060 + 0.0008*k).toFixed(4)}*uLevel, 1.0);`), 2); m.position.set(3.3, 1.2, z - 0.55 - k*0.42); mist.push(m);
  }
  const front = add(new THREE.PlaneGeometry(1.42, 1.0), glow('float f = n(vec3(vW.x*2.2 + uTime*0.10, vW.y*3.0, uTime*0.07)); gl_FragColor = vec4(vec3(0.55, 0.66, 0.80)*f*f*exp(-vUv.y*3.5)*0.016*uLevel, 1.0);'), 6); front.position.set(3.3, 0.5, z + 0.9);
  const light = new THREE.PointLight(0x9cc0ee, 0, 5.5, 1.7); light.position.set(3.12, 1.45, z + 0.62); group.add(light);
  void materials; let want = 0, fade = 1;
  return {
    group, light, show(k, seconds = 1.2) { want = k; fade = seconds; }, get level() { return level.value; }, get door() { return door; },
    update(dt) { clock.value += dt; const s = dt/Math.max(0.01, fade); level.value = level.value < want ? Math.min(want, level.value + s) : Math.max(want, level.value - s); group.visible = level.value > 0.002; light.intensity = 0.34*level.value; panel.visible = level.value > 0.25; },
    dispose() { own.forEach((o) => o.dispose()); },
  };
}

/* ------------------------------------------------------------------ 본체 */

export function createSystem(ctx, engine) {
  const { events, state } = ctx, { player, shell, camera } = engine, P = state.player, fx = screenFx(engine), flicker = createFlicker(ctx, engine), hall = createHallScene(ctx, engine);
  // 조명은 방에 속해야 켜지므로 이름만 있는 방으로 등록한다. 엔진이 "공통 좌표에 없는 방 이름"이라고 한 번 알리는 것은 정상이다
  engine.registerRoom({ id: 'ghost_fx', virtual: true, group: hall.group, lights: [hall.light] });
  let loop = 1, clock = 0, jumps = 0, lastJump = -99, sight = null, sightings = 0, sightWait = 20, caught = null, pop = null, turn = null, uiAgo = 9, shake = 0, freed = true;
  const calmScare = () => !!state.settings.reduceScares, sound = (id, p, extra) => events.emit('sound:play', { id, position: p ? new THREE.Vector3(p.x, p.y ?? 1.3, p.z) : null, ...extra });
  const ghost = () => engine.ghost, busy = () => state.uiOpen || player.frozen || uiAgo < 1.5;
  const jumpAllowed = () => !busy() && !calmScare() && jumps < MAX_JUMPS && !P.hidden;

  /* 1회차: 복도 끝에 서 있기만 한다. 5회차: 늘어난 복도 끝에서 바라보다 멀어진다 */
  const hallEnd = () => { // 복도 가운데에서 북쪽으로 막힌 곳까지
    const from = new THREE.Vector3(3.3, 1.2, -6), dir = new THREE.Vector3(0, 0, -1); let far = 9.2; for (const list of engine.world.boxes()) for (const b of list) if (b.min.x < 3.3 && b.max.x > 3.3 && b.max.y > 0.5 && b.min.y < 1.2 && b.max.z < from.z) far = Math.min(far, from.z - b.max.z); void dir; return -6 - far;
  };
  function lookingAt(x, z, deg) { return Math.abs(wrap(Math.atan2(-(x - P.position.x), -(z - P.position.z)) - P.yaw)) < deg*Math.PI/180; }
  function trySight(dt) {
    const g = ghost(); if (!g || !g.body.built || g.staged || busy() || P.hidden) return; if ((sightWait -= dt) > 0 || sightings >= (loop === 1 ? 2 : 4)) return;
    const spot = loop === 1 ? FAR : { x: 3.3, z: Math.max(hallEnd() + 0.9, -13.6) }, d = Math.hypot(P.position.x - spot.x, P.position.z - spot.z);
    if (d < (loop === 1 ? 8.4 : 6.2) || d > 13.5 || !lookingAt(spot.x, spot.z, 26) || !engine.lineOfSight(P.eye, new THREE.Vector3(spot.x, 1.4, spot.z))) return;
    if (loop === 1 && hall.door.angle > 0.01) return; startSight(spot);
  }
  function startSight(spot = loop === 5 ? { x: 3.3, z: -13.4 } : FAR) {
    const g = ghost(); if (!g) return; sightings++; sight = { t: 0, spot, step: 'omen', watched: 0 }; sound('omen', { x: spot.x, z: spot.z });
  }
  function updateSight(dt) {
    const g = ghost(), s = sight; if (state.uiOpen) return; s.t += dt; const d = Math.hypot(P.position.x - s.spot.x, P.position.z - s.spot.z);
    if (s.step === 'omen') { // 불빛과 발소리로 먼저 알린다
      flicker.set(0.55); s.foot = (s.foot || 0) - dt; if (s.foot < 0) { s.foot = 0.95; sound('ghost_step', { x: s.spot.x, y: 0.05, z: s.spot.z }); }
      if (s.t > 2.8) { s.step = 'show'; s.t = 0; const far = loop === 1; if (far) hall.show(1, 1.4); g.stage({ form: far ? 'figure' : 'gown', position: s.spot, lookAt: P.position, opacity: 1, fade: 1.6, soft: far ? 0.9 : 0.7, shade: far ? 0.985 : 0.12, halo: far ? 0 : 0.6, gloom: far ? 0 : 0.6, pose: { headTilt: far ? 0.02 : 0.10 } }); events.emit('ghost:state', { state: 'wander' }); }
    } else if (s.step === 'show') {
      if (lookingAt(s.spot.x, s.spot.z, 30)) s.watched += dt; const near = loop === 1 ? 7.1 : 4.6;
      if (loop !== 1 && s.watched > 2.2 && !s.walk) { s.walk = true; g.stage({ yaw: Math.PI, pose: { headTilt: 0.02 } }); } // 돌아선다
      if (d < near || s.watched > (loop === 1 ? 6.5 : 5.5) || s.t > 26) { s.step = 'gone'; s.t = 0; flicker.cut(0.32); hall.show(0, d < near ? 0.25 : 1.1); g.dismiss({ fade: d < near ? 0.30 : 1.2 }); sound('ghost_vanish', s.spot); events.emit('ghost:state', { state: 'vanish' }); if (loop === 1) sound('door_close', { x: 2.6, z: -12.6 }); }
    } else if (s.t > 1.4) { sight = null; sightWait = rand(38, 60); events.emit('ghost:state', { state: 'hidden' }); }
  }
  const endSight = () => { if (!sight) return; sight = null; hall.show(0, 0.01); ghost()?.dismiss({ fade: 0.01 }); };

  /* 2~4회차: 문을 열었을 때 바로 안쪽에 서 있다가 사라진다 */
  function onDoor({ id, open }) {
    const g = ghost(), d = shell.doorById[id]; if (!open || !d || id === 'door_front' || loop < 2 || loop > 4 || !g || g.state !== 'hidden' || g.staged || g.omen > 0 || clock < 50 || clock - lastJump < 60) return;
    if (Math.hypot(P.position.x - d.center.x, P.position.z - d.center.z) > 1.9 || !jumpAllowed() || Math.random() > 0.30) return;
    const inside = (P.position.x - d.center.x)*d.openDir[0] + (P.position.z - d.center.z)*d.openDir[1] > 0; if (inside) return;
    const at = g.nav.nearest(d.center.x + d.openDir[0]*1.55, d.center.z - 0.10), spot = { x: g.nav.X(at), z: g.nav.Z(at) }; if (Math.hypot(spot.x - d.center.x, spot.z - d.center.z) > 2.3) return; popAt(spot, { door: d });
  }
  function popAt(spot, { door = null } = {}) { pop = { t: 0, spot, door, on: false }; }
  function updatePop(dt) {
    const g = ghost(), p = pop; if (state.uiOpen) { pop = null; g.dismiss({ fade: 0.01 }); return; } p.t += dt; flicker.set(0.5);
    if (!p.on) { if (p.door && p.door.angle < 0.75) { if (p.t > 2.5) pop = null; return; } if (!jumpAllowed()) { pop = null; return; } p.on = true; p.t = 0; jumps++; lastJump = clock; shake = 0.5; g.stage({ position: p.spot, lookAt: P.position, opacity: 1, fade: 0.05, soft: 0.45, shade: 0, halo: 0.6, glowK: 0.16, double: 0.5, pose: { jaw: 0.8, headTilt: 0.30, lean: 0.25, reach: 0.25, stir: 1 } }); g.body.pose.snap({ jaw: 0.8, headTilt: 0.30, lean: 0.25, reach: 0.25 }); sound('sting', p.spot); return; }
    if (p.t > 0.55 && !p.off) { p.off = true; flicker.cut(0.45); g.dismiss({ fade: 0.12, rest: rand(25, 40) }); sound('ghost_vanish', p.spot); } if (p.t > 1.2) pop = null;
  }

  /* 단서를 본 뒤 등 뒤의 발소리. 돌아보면 잠깐 서 있다 */
  function onClue() { const g = ghost(); if (loop >= 2 && loop <= 4 && g?.state === 'hidden' && !turn && Math.random() < 0.40) turn = { t: -1.8, yaw: null, n: 0 }; }
  function updateTurn(dt) {
    const g = ghost(), q = turn; if (busy()) return; q.t += dt; if (g.state !== 'hidden' || g.staged && !q.on || g.omen > 0 || q.t > 16) { turn = null; return; } if (q.t < 0) return;
    if (q.yaw === null) { q.yaw = P.yaw; q.back = { x: P.position.x + Math.sin(P.yaw)*2.4, z: P.position.z + Math.cos(P.yaw)*2.4 }; }
    if (!q.on) { if (q.t > q.n*0.8 && q.n < 4) { q.n++; sound('ghost_step', { x: q.back.x, y: 0.05, z: q.back.z }); } if (Math.abs(wrap(P.yaw - q.yaw)) > 1.5) { const i = g.nav.nearest(P.position.x - Math.sin(P.yaw)*2.9, P.position.z - Math.cos(P.yaw)*2.9, 5); if (i < 0) { turn = null; return; } const s = { x: g.nav.X(i), z: g.nav.Z(i) }; if (Math.hypot(s.x - P.position.x, s.z - P.position.z) < 1.9 || !g.lineClear(P.eye, new THREE.Vector3(s.x, 1.4, s.z)) || calmScare()) { turn = null; return; } q.on = true; q.t = 0; g.stage({ position: s, lookAt: P.position, opacity: 0.85, fade: 0.10, soft: 1, shade: 0, halo: 0.5,  double: 0.4, pose: { headTilt: 0.3 } }); sound('ghost_breath', s); } }
    else if (q.t > 0.75) { g.dismiss({ fade: 0.55 }); turn = null; }
  }

  /* 잡혔을 때. 죽음을 보여 주지 않고 어둠으로 끊은 뒤 현재 회차의 처음으로 돌아간다 */
  function onCatch({ how = 'chase' } = {}) {
    const g = ghost(); if (caught || !g) return; endSight(); pop = turn = null; const loud = !calmScare() && jumps < MAX_JUMPS && how !== 'bed'; if (loud) { jumps++; lastJump = clock; }
    caught = { t: 0, how, loud, step: 'grab', eye: camera.position.clone(), fov: camera.fov }; player.frozen = true; freed = false;
    const f = P.forward.clone().setY(0).normalize(), to = how === 'chase' ? Math.atan2(-(g.position.x - P.position.x), -(g.position.z - P.position.z)) : Math.atan2(-f.x, -f.z); caught.yaw = P.yaw + wrap(to - P.yaw); caught.yaw0 = P.yaw; caught.pitch0 = P.pitch;
    if (loud) { sound('sting', g.position); sound('ghost_scream', g.position); shake = 1; } else sound('ghost_whisper', g.position);
  }
  function placeFace(gap, drop = 0) { // 얼굴을 눈앞에 둔다
    const g = ghost(), y = caught.yaw, sx = -Math.sin(y), sz = -Math.cos(y), lean = 0.21; g.stage({ position: { x: camera.position.x + sx*(gap + lean), y: camera.position.y - 1.475 + drop, z: camera.position.z + sz*(gap + lean) }, yaw: y, opacity: 1, fade: 0.04, soft: 0.06, shade: 0, halo: 0.2, gloom: 0.85, glow: 0xb4c0c6, glowK: 0.24, double: 0, glitch: !state.settings.reduceFlashing && caught.t < 0.16 ? 0.25 : 0, pose: { jaw: 0.42, headTilt: 0.24, headPitch: -0.16, lean: 0.42, reach: 0.95, stir: 1, hunch: 0.2 } });
  }
  function updateCatch(dt) {
    const c = caught, g = ghost(); c.t += dt;
    if (c.step === 'grab') {
      const k = ease(clamp(c.t/0.16)); flicker.dim(c.loud ? 0.035 : 0.25); if (c.how === 'chase') { player.yaw = c.yaw0 + (c.yaw - c.yaw0)*k; player.pitch = c.pitch0*(1 - k); }
      if (c.loud) { if (c.t > 0.05) { placeFace(0.66 - 0.30*ease(clamp((c.t - 0.05)/0.55)), -0.02*Math.sin(c.t*30)*Math.exp(-c.t*4)); if (!c.snap) { c.snap = true; g.body.pose.snap({ jaw: 0.1, lean: 0.42, reach: 0.7, headTilt: 0.10, headPitch: -0.16 }); } } fx.set('catch', { aberration: 0.05*k, vignette: 0.35*k, fade: clamp((c.t - 0.86)/0.10) }); if (c.t > 1.0) next('dark'); }
      else { fx.set('catch', { vignette: 0.6*clamp(c.t/0.6), saturation: -0.5*clamp(c.t/0.8), fade: ease(clamp((c.t - 0.25)/1.1)) }); if (c.t > 1.45) next('dark'); }
    } else if (c.step === 'dark') {
      fx.set('catch', { fade: 1 }); if (!c.gone) { c.gone = true; g.dismiss({ fade: 0.01 }); sound('caught_dark'); }
      if (c.reopened) next('back'); else if (c.t > 1.5) { if (g.restartOnCatch) { shell.doors.forEach((d) => shell.setDoor(d.id, false)); player.toggleFlashlight(true); const n = state.loop; engine.toSpawn(n); const keep = { jumps, lastJump, sightings }; caught = null; events.emit('loop:start', { n }); ({ jumps, lastJump, sightings } = keep); caught = c; } next('back'); }
    } else { fx.set('catch', { fade: 1 - ease(clamp(c.t/1.4)) }); if (c.t > 0.5 && !freed) { freed = true; player.frozen = false; } if (c.t > 1.4) { fx.set('catch', null); caught = null; } }
    function next(step) { c.step = step; c.t = 0; }
  }

  /* 심장이 뛰는 듯한 화면, 귀신이 가까울 때의 불빛 */
  function mood(dt) {
    const g = ghost(); if (!g) return; const active = g.opacity > 0.25 && !g.staged, near = clamp(1 - (g.distance - 1)/6), st = g.state;
    if (g.omen > 0) flicker.set(0.30 + 0.45*g.omen); if (active) flicker.set(st === 'chase' ? 0.30 + 0.45*near : st === 'vanish' ? 0.55 : 0.45*near*near);
    const k = active ? near*(st === 'chase' ? 1 : st === 'search' || st === 'suspect' ? 0.65 : 0.35) : 0; mood.k = (mood.k || 0) + (k - (mood.k || 0))*(1 - Math.exp(-dt*2.5)); const m = mood.k;
    if (m > 0.01) fx.set('near', { vignette: 0.30*m, saturation: -0.28*m, grain: 0.022*m, aberration: 0.010*m }); else fx.set('near', null);
    if (shake > 0.01) { shake *= Math.exp(-dt*5); camera.rotation.z += Math.sin(clock*47)*0.012*shake; camera.rotation.x += Math.sin(clock*53 + 1)*0.009*shake; camera.updateMatrixWorld(true); }
  }

  const stops = [events.on('door:toggle', onDoor), events.on('clue:found', onClue), events.on('ghost:catch', onCatch), events.on('ui:close', () => { uiAgo = 0; }),
    events.on('ghost:state', ({ state: s }) => { if (s === 'vanish' && !sight) flicker.cut(0.22); }), events.on('ending:start', () => { endSight(); pop = turn = null; sightWait = 1e9; })];

  engine.scares = {
    fx, flicker, hall, startSight, popAt, get jumps() { return jumps; }, set jumps(v) { jumps = v; }, get caught() { return caught; }, get sight() { return sight; }, holdHall: (k) => hall.show(k, 0.01),
  };
  return {
    id: 'scares',
    update(dt) {
      clock += dt; if (!state.uiOpen) uiAgo += dt; const g = ghost();
      if (g) { if (caught) updateCatch(dt); else if (pop) updatePop(dt); else if (sight) updateSight(dt); else { if (loop === 1 || loop === 5) trySight(dt); if (turn) updateTurn(dt); } }
      mood(dt); hall.update(dt); flicker.update(dt); fx.apply();
    },
    setLoop(n) { if (caught) caught.reopened = true; // 이야기 담당이 먼저 회차를 다시 열면 여기서는 한 번 더 열지 않는다
      loop = n; clock = 0; if (!caught) { jumps = 0; lastJump = -99; } sightings = 0; sightWait = n === 1 ? 14 : 10; pop = turn = null; if (sight) { sight = null; } hall.show(0, 0.01); },
    dispose() { stops.forEach((f) => f()); if (caught && !freed) player.frozen = false; flicker.dispose(); fx.dispose(); hall.dispose(); engine.unregisterRoom('ghost_fx'); engine.scares = null; },
  };
}
