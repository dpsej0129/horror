// 엔진: 렌더러, 게임 루프, 방 모듈 등록, 조명 배분, 보이는 방 계산, 조사, 저장을 묶는다.
//   const engine = await createEngine({ container });
//   engine.registerRoom(createRoom);   // 등록하면 바로 화면에 나온다
//   engine.start(); engine.newGame();
import * as THREE from 'three';
import { createEvents } from './events.js';
import { createState } from './state.js';
import { QUALITY, DEVICE, isTouch, resolveQuality, createGovernor } from './quality.js';
import { createMaterials } from './materials.js';
import { createShell, HOUSE, roomAt } from './shell.js';
import { createPlayer, raycastBoxes, raycastSegments } from './player.js';
import { createPostFX } from './postfx.js';
import { createBakedLight } from './lightbake.js';
import { BAKE } from './bake-data.js';
import { createRoomView, hasRoom, bitOf, maskOf, ROOM_IDS } from './view.js';
import { createMerger } from './merge.js';
import { createMemoryMeter } from './perf.js';
import { createWarmer } from './warm.js';

const HALL_AMBIENT = 0.32; // 창이 없는 복도와 현관이 받는 주변광의 비율
const SOURCE_LAYER = 31; // 방 모듈의 조명은 직접 그리지 않고 아래 LightPool 이 대신 켠다
const FLOOR_SOUND = { woodFloor: 'wood', tileEntry: 'tile', tileGreenFloor: 'tile', tileGreen: 'tile', tile: 'tile' };

/* ------------------------------------------------------------------ 조명 배분
 * 화면에 켜진 조명 개수가 바뀌면 모든 셰이더를 다시 컴파일하느라 멈칫한다.
 * 그래서 개수가 고정된 조명을 미리 켜 두고, 지금 필요한 방 조명의 값을 매 프레임 복사한다. */
// three 의 점광원 그림자는 오차(bias)가 거리의 제곱으로 커져, 3m 만 떨어져도 가구 밑의 그늘이 사라진다.
// 오차를 m 단위로 바꿔 가까운 빛과 먼 빛에서 똑같이 닿은 자리까지 그림자가 지게 한다.
{
  const C = THREE.ShaderChunk, from = 'float lightDistance = length( lightToPosition );';
  if (C.shadowmap_pars_fragment.includes(from)) C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace(from, 'float lightDistance = length( lightToPosition ); lightDistance = max( shadowCameraNear, lightDistance*( 1.0 + shadowBias ) + shadowBias );');
  // 위에서 이미 쓴 shadowBias 를 깊이에 또 더하지 않는다
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace('float depthA = shadowCameraFar / depthRange + shadowBias;', 'float depthA = shadowCameraFar / depthRange;');
}
// 창이 없는 복도와 현관은 주변광을 거의 받지 않는다. 방 문 앞에서 어두운 복도와 방 안이 함께 보일 때도 각각 맞게 어두워야 해서
// 장면 전체 값이 아니라 그려지는 점의 위치로 정한다.
{
  const C = THREE.ShaderChunk, key = 'envmap_physical_pars_fragment', S = C[key], [w, e] = [2.56, 4.04];
  if (S.split('* envMapIntensity;').length >= 3) C[key] = S.replace('#ifdef USE_ENVMAP', `#ifdef USE_ENVMAP
    float homeAmbient() {
      vec3 w = cameraPosition - vViewPosition*mat3( viewMatrix );
      float hall = step( ${w.toFixed(2)}, w.x )*step( w.x, ${e.toFixed(2)} )*smoothstep( -5.2, -6.6, w.z )*step( -14.2, w.z ), entry = step( 2.2, w.x )*step( w.x, 4.4 )*step( w.z, -14.2 )*step( -16.7, w.z );
      vec3 c = abs( w - vec3( -0.71, 1.1, -9.28 ) ), d = abs( w - vec3( 7.05, 1.1, -10.79 ) ); // 옷장 속(지훈, 서연)
      float closet = max( step( c.x, 0.55 )*step( c.z, 0.285 ), step( d.x, 0.62 )*step( d.z, 0.285 ) );
      return mix( 1.0, ${HALL_AMBIENT.toFixed(2)}, max( max( hall, entry ), closet ) );
    }`).replaceAll('* envMapIntensity;', '* envMapIntensity*homeAmbient();');
}

class LightPool {
  // baked: 구운 조명(core/lightbake.js). 있으면 방마다 주광원 하나만 약하게 실시간으로 켠다
  constructor(scene, baked = null) { this.scene = scene; this.baked = baked; this.slots = []; this.sources = []; this.byKey = new Map(); this.unnamed = new Map(); this.dirty = true; this.every = 1; this.big = []; this.small = []; this.report = { shadow: [], told: [] }; }

  configure(pool, shadowSize) {
    for (const s of this.slots) { if (s.source) { this.baked?.serve(s.source, 0); s.source.slot = null; } this.scene.remove(s.light, ...(s.light.target ? [s.light.target] : [])); s.light.dispose(); }
    this.slots = [];
    const make = (kind, shadow, n) => {
      for (let i = 0; i < n; i++) {
        const light = kind === 'spot' ? new THREE.SpotLight(0xffffff, 0, 0.01) : new THREE.PointLight(0xffffff, 0, 0.01);
        light.position.y = -50; light.castShadow = shadow;
        if (shadow) {
          light.shadow.autoUpdate = false; light.shadow.needsUpdate = false; light.shadow.mapSize.set(shadowSize, shadowSize);
          light.shadow.camera.near = 0.06; light.shadow.bias = kind === 'spot' ? -0.0008 : -0.010; light.shadow.normalBias = 0.015; light.shadow.radius = 2.5;
        }
        this.scene.add(light); if (light.target) this.scene.add(light.target);
        this.slots.push({ kind, shadow, light, source: null, last: new THREE.Vector4(), fade: 0, age: 99 });
      }
    };
    make('point', true, pool.pointShadow); make('point', false, pool.point); make('spot', true, pool.spotShadow); make('spot', false, pool.spot);
    this.dirty = true;
  }

  /** 작은 빛이 화면에 닿는지 볼 카메라 */
  look(camera) { (this.sight ??= new THREE.Frustum()).setFromProjectionMatrix(VIEW.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
  sees(s) { return !this.sight || this.sight.intersectsSphere(BALL.set(s.pos, s.light.distance || 12)); }
  near(s, eye) { return s.pos.distanceTo(eye) < (s.light.distance || 12) + 1; }

  add(light, room) {
    if (!light.isPointLight && !light.isSpotLight) { console.warn(`[engine] ${room}: PointLight/SpotLight 만 지원합니다 (${light.type} 은 꺼짐)`); light.visible = false; return; }
    if (this.sources.some((s) => s.light === light)) return;
    light.layers.set(SOURCE_LAYER);
    // userData.shadowOnly: 그림자 자리를 얻지 못하면 벽을 뚫고 새므로 아예 켜지 않는다
    // key: 구운 자료에서 이 조명을 찾는 이름. 이름이 없는 조명은 방에 등록된 차례로 부른다
    let name = light.name; if (!name) { const n = this.unnamed.get(room) ?? 0; name = `#${n}`; this.unnamed.set(room, n + 1); }
    const source = { light, room, key: `${room}:${name}`, slot: null, pos: new THREE.Vector3(), score: 0, shadow: light.castShadow };
    this.sources.push(source); this.byKey.set(source.key, source);
  }
  remove(light) {
    const k = this.sources.findIndex((s) => s.light === light);
    if (k >= 0) { const [s] = this.sources.splice(k, 1); if (s.slot) s.slot.source = null; this.byKey.delete(s.key); }
  }

  update(eye, room, visible, dt = 0) {
    if (this.baked) { this.updateBaked(eye, room, visible, dt); return; }
    const active = [];
    for (const s of this.sources) {
      let on = s.light.visible && s.light.intensity > 0.001 && (!HOUSE.rooms[s.room] || visible.has(s.room));
      for (let p = s.light.parent; on && p; p = p.parent) on = p.visible;
      if (!on) { if (s.slot) { s.slot.source = null; s.slot = null; } continue; }
      s.light.updateWorldMatrix(true, false); s.pos.setFromMatrixPosition(s.light.matrixWorld);
      const reach = s.light.distance || 12;
      s.score = s.pos.distanceTo(eye) - reach*0.6 - (s.room === room ? 3 : 0) - (s.slot ? 0.8 : 0) - Math.min(3, s.light.intensity*0.3);
      active.push(s);
    }
    active.sort((a, b) => a.score - b.score);
    const take = (kind, shadow, list) => {
      const slots = this.slots.filter((s) => s.kind === kind && s.shadow === shadow), chosen = list.slice(0, slots.length);
      for (const s of slots) if (s.source && !chosen.includes(s.source)) { s.source.slot = null; s.source = null; }
      for (const c of chosen) {
        if (c.slot && slots.includes(c.slot)) continue;
        if (c.slot) c.slot.source = null;
        const free = slots.find((s) => !s.source); free.source = c; c.slot = free; free.last.set(NaN, 0, 0, 0);
      }
      return list.slice(slots.length);
    };
    for (const kind of ['point', 'spot']) {
      const mine = active.filter((s) => (kind === 'spot' ? s.light.isSpotLight : s.light.isPointLight));
      const spill = take(kind, true, mine.filter((s) => s.light.castShadow));
      const rest = [...mine.filter((s) => !s.light.castShadow), ...spill.filter((s) => { if (s.light.userData.shadowOnly && s.slot) { s.slot.source = null; s.slot = null; } return !s.light.userData.shadowOnly; })].sort((a, b) => a.score - b.score);
      for (const s of take(kind, false, rest)) if (s.slot) { s.slot.source = null; s.slot = null; }
    }
    for (const slot of this.slots) {
      const L = slot.light, s = slot.source;
      if (!s) { L.intensity = 0; continue; }
      const o = s.light;
      L.color.copy(o.color); L.intensity = o.intensity; L.distance = o.distance; L.decay = o.decay; L.position.copy(s.pos);
      if (slot.kind === 'spot') { L.angle = o.angle; L.penumbra = o.penumbra; o.target.updateWorldMatrix(true, false); L.target.position.setFromMatrixPosition(o.target.matrixWorld); L.target.updateMatrixWorld(); }
      if (slot.shadow) {
        const l = slot.last, t = slot.kind === 'spot' ? L.target.position.x + L.target.position.y*7 + L.target.position.z*13 + L.angle : L.distance;
        if (this.dirty || o.shadow.needsUpdate || !(Math.abs(l.x - s.pos.x) + Math.abs(l.y - s.pos.y) + Math.abs(l.z - s.pos.z) < 0.002) || Math.abs(l.w - t) > 1e-4) { L.shadow.needsUpdate = true; o.shadow.needsUpdate = false; l.set(s.pos.x, s.pos.y, s.pos.z, t); }
      }
    }
    this.dirty = false;
  }

  // 구운 조명을 쓸 때. 그림자 자리에는 주광원(과 새벽빛처럼 굽지 않은 그림자 조명)을, 그림자 없는 자리에는 굽지 않은 작은 빛을 놓는다.
  // 굽지 않은 빛이 없으면 가장 가까운 보조 조명이 그 자리를 쓰되, 바탕색은 이미 구웠으므로 번들거림만 남는다
  updateBaked(eye, room, visible, dt) {
    const B = this.baked, big = this.big, small = this.small, snap = !dt || !(this.eye?.distanceToSquared(eye) < 1), casting = this.slots.some((s) => s.shadow); (this.eye ??= new THREE.Vector3()).copy(eye); big.length = small.length = 0; // 순간이동했으면 서서히 넘기지 않는다
    for (const s of this.sources) {
      s.light.updateWorldMatrix(true, false); s.pos.setFromMatrixPosition(s.light.matrixWorld); s.on = false;
      if (!s.light.visible || !(s.light.intensity > 0.001) || HOUSE.rooms[s.room] && !visible.has(s.room)) continue;
      let on = true; for (let p = s.light.parent; on && p; p = p.parent) on = p.visible;
      if (!on) continue;
      s.on = true; s.kind = B.kind(s); s.light.userData.baked = !!s.kind; if ((s.kind === 'baked' || s.kind && !casting) && s.room !== room && !(s.light.userData.sheen && this.near(s, eye) && this.sees(s))) continue; // 번들거림은 지금 있는 방의 것만. 문 너머로 보이는 마루의 비침(sheen)은 예외이고, 셰이더가 그 방의 면에만 그린다
      s.score = s.pos.distanceTo(eye) - (s.light.distance || 12)*0.6 - (s.room === room ? 3 : 0) - (s.slot ? 0.8 : 0) - Math.min(3, s.light.intensity*0.3);
      if (s.light.isSpotLight) continue; // 구운 조명과 함께 쓰는 집중광 자리는 없다
      // 그림자 자리가 없으면(모바일) 주광원도 번들거림만 맡는다. 확산광과 벽의 그림자는 구운 가림 값이 모두 낸다
      if (casting && (s.kind === 'main' || !s.kind && s.light.castShadow)) { if (s.kind) s.score -= s.room === room ? 3 : openLinked(s.room, room) ? 0 : 4.5; big.push(s); } // 열린 문 너머의 빛은 구운 자료에 없으므로 먼저, 그다음은 지금 있는 방의 주광원
      else {
        // 굽지 않은 작은 빛은 가까이 있을 때만 자리를 먼저 얻는다. 멀면 확산광만 셰이더에서 더하고(R.extra), 자리는 지금 있는 방의 번들거림에 남긴다. 화면에 닿지 않으면 뺀다
        if (!s.kind) { if (this.near(s, eye)) s.score -= 100 + 8*Math.min(3, s.light.intensity); else if (!this.sees(s)) continue; }
        s.score -= s.light.userData.sheen ?? 0; small.push(s); // sheen: 번들거림이 중요한 조명
      }
    }
    this.seat(big, true, snap, dt); this.seat(small, false, snap, dt);
    for (const slot of this.slots) {
      const L = slot.light, s = slot.source; slot.age++;
      if (!s) { L.intensity = 0; continue; }
      const o = s.light; if (slot.shadow) B.serve(s, slot.fade); // 그림자 없는 자리는 확산광을 대신하지 않는다
      L.color.copy(o.color); L.intensity = o.intensity*slot.fade; L.distance = o.distance; L.decay = o.decay; L.position.copy(s.pos);
      if (!slot.shadow) continue;
      const l = slot.last, moved = !(Math.abs(l.x - s.pos.x) + Math.abs(l.y - s.pos.y) + Math.abs(l.z - s.pos.z) < 0.005) || Math.abs(l.w - L.distance) > 1e-4;
      // 멈춰 있는 조명의 그림자는 문이나 물체가 움직일 때만 다시 그린다. 스스로 흔들리는 조명은 품질에 맞춰 건너뛴다
      if (this.dirty || o.shadow.needsUpdate || Number.isNaN(l.x) || moved && slot.age >= this.every) { L.shadow.needsUpdate = true; o.shadow.needsUpdate = false; slot.age = 0; l.set(s.pos.x, s.pos.y, s.pos.z, L.distance); }
    }
    this.dirty = false;
    // 구운 조명에 지금 자리를 차지한 조명을 알린다. 매 프레임 부르므로 같은 객체를 고쳐 쓴다
    const R = this.report; let n = 0; R.shadow.length = 0; R.point = R.extra = undefined;
    for (const slot of this.slots) {
      if (slot.kind !== 'point') continue; const s = slot.source, told = s && Object.assign(R.told[n] ??= {}, { key: s.key, room: s.room, baked: !!s.kind }); n++;
      if (slot.shadow) R.shadow.push(told); else R.point ??= told;
    }
    for (const s of small) { const part = s.slot ? s.slot.fade : 0; if (!s.kind && part < 1 && s.light.intensity > 0.1) { R.extra = s; R.left = 1 - part; break; } } // 자리를 넘기는 동안에는 모자란 만큼만 더한다
    B.update(this.byKey, R, openLinked);
  }

  // 점수가 좋은 조명부터 자리에 앉힌다. 자리를 내주는 조명은 서서히 꺼진다
  seat(list, shadow, snap, dt) {
    const B = this.baked; list.sort(byScore); let room = 0; for (const s of this.slots) if (s.shadow === shadow) room++;
    const chosen = (s) => { const k = list.indexOf(s); return k >= 0 && k < room; };
    for (const s of this.slots) if (s.shadow === shadow && s.source && !chosen(s.source)) { s.fade = snap ? 0 : s.fade - dt/B.FADE; if (s.fade <= 0 || !s.source.on) { B.serve(s.source, 0); s.source.slot = null; s.source = null; s.fade = 0; } }
    for (let k = 0; k < list.length && k < room; k++) {
      const c = list[k];
      if (!c.slot) { let free = null; for (const s of this.slots) if (s.shadow === shadow && !s.source) { free = s; break; } if (!free) continue; free.source = c; c.slot = free; free.fade = 0; free.last.set(NaN, 0, 0, 0); }
      c.slot.fade = snap ? 1 : Math.min(1, c.slot.fade + dt/B.FADE);
    }
  }
}
const byScore = (a, b) => a.score - b.score, BALL = new THREE.Sphere(), VIEW = new THREE.Matrix4();

// 문짝 없이 이어진 방들. 구울 때 서로의 빛이 함께 들어간다
const OPEN_ROOMS = new Set(HOUSE.openings.filter((o) => o.kind !== 'door').flatMap((o) => o.rooms));
const openLinked = (a, b) => a === b || OPEN_ROOMS.has(a) && OPEN_ROOMS.has(b);

/* ------------------------------------------------------------------ 떠다니는 먼지 */

function createDust(player) {
  const geo = new THREE.BufferGeometry();
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: {
      uTime: { value: 0 }, uEye: { value: new THREE.Vector3() }, uScale: { value: 1 }, uFlash: { value: 0 },
      uPos: { value: new THREE.Vector3() }, uDir: { value: new THREE.Vector3() }, uCos: { value: new THREE.Vector2() },
    },
    vertexShader: /* glsl */`
      attribute vec4 seed; uniform float uTime, uScale, uFlash; uniform vec3 uEye, uPos, uDir; uniform vec2 uCos; varying float vA;
      void main(){
        vec3 box = vec3(5.0, 2.3, 5.0);
        vec3 p = seed.xyz*box + vec3(sin(uTime*0.11 + seed.w*40.0)*0.35 + uTime*0.012, -uTime*0.011*(0.4 + seed.w), cos(uTime*0.09 + seed.w*70.0)*0.35);
        p.xz = mod(p.xz - uEye.xz + 2.5, 5.0) - 2.5 + uEye.xz; p.y = mod(p.y, box.y) + 0.04;
        vec4 mv = viewMatrix*vec4(p, 1.0); gl_Position = projectionMatrix*mv;
        vec3 L = p - uPos; float d = length(L), c = dot(L/d, uDir);
        float lit = uFlash*smoothstep(uCos.x, uCos.y, c)/(0.6 + d*d*0.55);
        vA = (0.010 + lit*0.75)*smoothstep(0.35, 0.8, -mv.z)*(0.35 + 0.65*fract(seed.w*13.0))*smoothstep(5.0, 2.5, -mv.z);
        gl_PointSize = min(uScale*(0.0022 + 0.0030*fract(seed.w*31.0))/max(-mv.z, 0.2), uScale*0.010);
      }`,
    fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.08, r)*vA; gl_FragColor = vec4(vec3(1.0, 0.92, 0.78)*a, a); }',
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = 9; points.name = 'dust';
  return {
    points,
    setCount(n) {
      const a = new Float32Array(n*4); for (let i = 0; i < a.length; i++) a[i] = Math.random();
      geo.setAttribute('seed', new THREE.BufferAttribute(a, 4)); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n*3), 3));
    },
    update(time, camera, pixels) {
      const u = mat.uniforms, b = player.beam;
      u.uTime.value = time; u.uEye.value.copy(camera.position); u.uScale.value = pixels/Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      u.uPos.value.copy(b.position); u.uDir.value.copy(b.target.position).sub(b.position).normalize(); u.uCos.value.set(Math.cos(b.angle*0.9), Math.cos(b.angle*0.3)); u.uFlash.value = b.userData.haze || 0;
    },
    dispose() { geo.dispose(); mat.dispose(); points.removeFromParent(); },
  };
}

/* ------------------------------------------------------------------ 은은한 반사용 환경광 */

function bakeEnvironment(renderer) {
  const s = new THREE.Scene();
  const m = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
    fragmentShader: /* glsl */`varying vec3 v; void main(){ vec3 d = normalize(v);
      vec3 c = mix(vec3(0.42, 0.36, 0.29), vec3(0.57, 0.545, 0.49), smoothstep(-0.5, 0.7, d.y));
      c += vec3(0.9, 1.25, 1.35)*smoothstep(0.80, 0.97, dot(d, normalize(vec3(1.0, 0.15, 0.1))));
      c += vec3(2.2, 1.45, 0.75)*smoothstep(0.95, 0.99, dot(d, normalize(vec3(-0.8, 0.25, -0.7))));
      gl_FragColor = vec4(c, 1.0); }`,
  });
  const g = new THREE.SphereGeometry(5, 24, 16); s.add(new THREE.Mesh(g, m));
  const pmrem = new THREE.PMREMGenerator(renderer), target = pmrem.fromScene(s, 0.02, 0.1, 20);
  pmrem.dispose(); g.dispose(); m.dispose();
  return target;
}

/* ------------------------------------------------------------------ 엔진 */

export async function createEngine({
  container = document.body, quality: wanted, surfaces = {}, hallFixtures = true, autosave = true, storageKey, bake = BAKE, measure = false, onProgress = () => {},
} = {}) {
  if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', touchAction: 'none', outline: 'none' });
  container.append(canvas);
  const options = { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: 'high-performance' }, context = measure ? canvas.getContext('webgl2', options) : null, memory = context && createMemoryMeter(context);
  const renderer = new THREE.WebGLRenderer({ canvas, ...options, ...(context && { context }) });
  renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false; renderer.setClearColor(0x000000, 1);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.info.autoReset = false;

  const events = createEvents(), state = createState(events, { storageKey });
  const baked = await createBakedLight(renderer, bake); // 재질을 만들기 전에 셰이더를 고쳐야 한다
  let level = resolveQuality(wanted || state.settings.quality, renderer), Q = QUALITY[level];
  const materials = createMaterials(renderer, { textureSize: Q.textureSize, anisotropy: Q.anisotropy });
  materials.boxUV = materials.boxUV.bind(null);

  // 방 모듈이 받는 ctx. 공통 규칙의 다섯 항목 그대로다.
  const ctx = Object.freeze({ THREE, materials, events, state, get quality() { return level; } });

  // 재질을 하나씩 굽는 동안 화면이 멈추지 않게 틈을 준다
  const used = new Set(['doorPaint', 'trimPaint', 'woodDark', 'ironRust', 'brass', 'metal', 'metalDark', 'rubber', 'plaster', 'glass', 'fabricDark', 'frameGrey']);
  for (const [id, r] of Object.entries(HOUSE.rooms)) { const o = { ...r, ...surfaces[id] }; [o.wall, o.floor, o.ceiling].forEach((n) => used.add(n)); }
  let done = 0;
  const pause = () => new Promise((r) => setTimeout(r));
  for (const name of used) { materials.preload([name]); onProgress(++done/(used.size + 2)); await pause(); }

  const scene = new THREE.Scene(); scene.matrixWorldAutoUpdate = false;
  scene.background = new THREE.Color(0x020202);
  scene.fog = new THREE.FogExp2(0x070a0c, 0.088);
  let env = bakeEnvironment(renderer);
  scene.environment = env.texture; scene.environmentIntensity = 0.19;
  const camera = new THREE.PerspectiveCamera(66, 1, 0.02, 60);

  const shell = createShell(ctx, { surfaces, hallFixtures, detail: Q.detail });
  scene.add(shell.group);
  const pool = new LightPool(scene, baked);
  shell.lights.forEach((l) => pool.add(l, l.name.replace(/^win_|_glow$/g, '')));

  const rooms = new Map(), systems = new Set(), extraBoxes = [];
  const boxLists = [shell.colliders, extraBoxes], segments = shell.doors.map((d) => d.segment);
  const world = { boxes: () => boxLists, segments: () => segments };
  const player = createPlayer(ctx, { scene, camera, container, world, floorOf: (r) => FLOOR_SOUND[shell.rooms[r]?.floor] || 'wood' });
  const dust = createDust(player); scene.add(dust.points);
  const postfx = createPostFX(renderer);
  const device = isTouch() ? DEVICE.mobile : DEVICE.desktop, governor = createGovernor({ fps: device.fps });
  const merger = createMerger({ onRebuild: () => { pool.dirty = true; } }); let unmerged = true; // 합칠 것이 남았는지
  for (const id of ROOM_IDS) merger.add(`shell_${id}`, shell.roomGroups[id], []);
  merger.add('shell_frames', shell.frames); merger.shadowOnly(shell.proxy);
  onProgress(++done/(used.size + 2)); await pause();

  let running = false, raf = 0, last = 0, time = 0, target = null, visible = new Set(), uiDepth = 0, still = 0, waited = 0, started = false, width = 0, height = 0, contextLost = false;
  const stops = [], test = { shadow: true, light: true, post: true, props: true }; let perf = null;

  /* 크기와 품질 */
  let widen = 0; // 옷장처럼 좁은 곳에서 더하는 화각(도)
  function setWiden(v) { if (Math.abs(v - widen) < 0.02 && v !== 0 || v === widen) return; widen = v; applySize(); }
  function applySize(force = false) {
    const w = Math.max(1, container.clientWidth), h = Math.max(1, container.clientHeight);
    let dpr = Math.min(window.devicePixelRatio || 1, device.maxDpr);
    dpr = Math.min(dpr, Math.sqrt(Q.maxPixels/(w*h)));
    const pw = Math.round(w*dpr), ph = Math.round(h*dpr);
    if (force || pw !== width || ph !== height) { width = pw; height = ph; renderer.setPixelRatio(1); renderer.setSize(pw, ph, false); }
    camera.aspect = w/h;
    // 세로 화면에서는 세로 화각을 넓혀 가로 시야를 확보한다
    const minH = THREE.MathUtils.degToRad(58), f = THREE.MathUtils.degToRad(state.settings.fov + widen);
    camera.fov = THREE.MathUtils.radToDeg(Math.min(THREE.MathUtils.degToRad(92), Math.max(f, 2*Math.atan(Math.tan(minH/2)/camera.aspect))));
    camera.updateProjectionMatrix();
    postfx.setSize(pw, ph, governor.scale);
  }

  // 자동 조절이 정한 단계를 적용한다. 셰이더를 다시 만들지 않는 것만 바꾼다: 해상도, 그림자맵의 크기와 갱신 간격, 화면 공간 음영과 빛줄기
  let lowShadow = false, odd = false;
  function applyLevel() {
    postfx.lite = !governor.post; postfx.setSize(width, height, governor.scale); if (lowShadow !== governor.shadow) return;
    lowShadow = !governor.shadow; const cut = lowShadow ? 2 : 1, resize = (l, size) => { if (l.shadow.mapSize.x === size) return; l.shadow.mapSize.set(size, size); l.shadow.map?.dispose(); l.shadow.map = null; l.shadow.needsUpdate = true; };
    for (const s of pool.slots) if (s.shadow) resize(s.light, Q.pointShadowSize/cut); resize(player.beam, Q.flashShadow/cut);
    pool.every = Q.doorShadowEvery*cut; player.beam.shadow.autoUpdate = !lowShadow; pool.dirty = true;
  }

  function applyQuality(first) {
    Q = QUALITY[level];
    if (!first) materials.rebake({ textureSize: Q.textureSize, anisotropy: Q.anisotropy });
    const lamps = baked ? { ...Q.bakedPool, pointShadow: Math.min(Q.bakedPool.pointShadow, dawn ? 1 : device.pointShadow) } : Q.pool; // 굽지 않은 판에서는 그림자가 없으면 빛이 벽을 넘으므로 그대로 둔다
    pool.configure(lamps, Q.pointShadowSize); pool.every = Q.doorShadowEvery;
    if (player.beam.shadow.mapSize.x !== Q.flashShadow) { player.beam.shadow.mapSize.set(Q.flashShadow, Q.flashShadow); player.beam.shadow.map?.dispose(); player.beam.shadow.map = null; }
    player.beam.shadow.autoUpdate = true; lowShadow = false; dust.setCount(Q.dust);
    governor.reset(Q.minScale); postfx.lite = false; postfx.setQuality(Q); applySize(true);
  }

  // 현관문은 엔딩에서만 열린다. 현관과 복도의 물건이 바뀌므로 다시 합친다.
  // 새벽빛은 굽지 않아 그림자가 없으면 벽을 넘는다. 그림자 조명이 손전등 하나뿐인 기기에서는 그 자리를 새벽빛에 내준다
  let dawn = false;
  function setDawn(on) {
    unmerged = true; if (on === dawn) return; dawn = on; if (!baked || device.pointShadow > 0) return;
    player.beam.castShadow = !on; pool.configure({ ...Q.bakedPool, pointShadow: on ? 1 : 0 }, Q.pointShadowSize/(lowShadow ? 2 : 1)); pool.eye = null;
  }

  // 'auto' | 'low' | 'medium' | 'high'. 설정으로 저장된다.
  function setQuality(q) {
    state.setSetting('quality', q);
    const next = resolveQuality(q, renderer);
    if (next === level) return level;
    level = next; applyQuality(false); if (warmed) warm();
    return level;
  }

  /* 방 모듈 등록 */
  function registerRoom(factory) {
    const room = typeof factory === 'function' ? factory(ctx) : factory;
    if (!room || !room.id || !room.group) throw new Error('registerRoom: createRoom(ctx) 는 { id, group, ... } 를 돌려줘야 합니다');
    if (rooms.has(room.id)) unregisterRoom(room.id);
    room.colliders ??= []; room.interactables ??= []; room.lights ??= []; room.hideSpots ??= [];
    if (!HOUSE.rooms[room.id] && !room.virtual) console.warn(`[engine] '${room.id}' 는 공통 좌표에 없는 방 이름이라 항상 표시됩니다`);
    room.colliders.forEach((c, i) => { if (!c?.isBox3) console.warn(`[engine] ${room.id}: colliders[${i}] 가 THREE.Box3 가 아닙니다`); });
    room.interactables.forEach((t) => { if (!t.id || !t.object) console.warn(`[engine] ${room.id}: interactable 에 id 와 object 가 필요합니다`, t); });
    scene.add(room.group); if (HOUSE.rooms[room.id]) { homes.push({ id: room.id, group: room.group, bit: bitOf(room.id) }); codes.set(room.group, bitOf(room.id)); }
    rooms.set(room.id, room); boxLists.push(room.colliders); guard(room, 'attach', engine); if (HOUSE.rooms[room.id]) { merger.add(room.id, room.group, room.interactables); unmerged = true; }
    guard(room, 'setLoop', state.loop); adoptLights(room);
    refreshVisibility(true);
    return room;
  }

  function unregisterRoom(id) {
    const room = rooms.get(id); if (!room) return;
    const lights = new Set(room.lights); room.group.traverse((o) => { if (o.isLight) lights.add(o); });
    lights.forEach((l) => pool.remove(l));
    boxLists.splice(boxLists.indexOf(room.colliders), 1);
    const h = homes.findIndex((x) => x.id === id); if (h >= 0) homes.splice(h, 1); returnSpills(id); merger.remove(id); scene.remove(room.group); guard(room, 'dispose'); rooms.delete(id); refreshVisibility(true);
  }

  // 방이 아닌 기능(귀신, 소리, UI, 이야기). factory(ctx, engine) => { update(dt)?, setLoop(n)?, dispose()? }
  function registerSystem(factory) {
    const system = typeof factory === 'function' ? factory(ctx, engine) : factory;
    if (system) { systems.add(system); guard(system, 'setLoop', state.loop); }
    return system;
  }

  // 방의 조명을 조명 자리에 등록한다. 회차가 바뀌며 새로 생기는 조명(5회차의 늘어난 거실)도 빠지지 않게 회차마다 부른다.
  // 등록되지 않은 조명은 그림자를 매 프레임 다시 그리고 셰이더를 모두 다시 만들게 한다.
  function adoptLights(room) {
    const found = new Set(room.lights); room.group.traverse((o) => { if (o.isLight) found.add(o); });
    for (const l of found) { if (!l.parent) room.group.add(l); pool.add(l, room.id); }
  }

  // 모듈 하나가 오류를 내도 게임이 멈추지 않게 한다. 같은 오류는 한 번만 알린다.
  const reported = new Set();
  function guard(mod, fn, ...args) {
    if (typeof mod[fn] !== 'function') return;
    try { mod[fn](...args); } catch (err) {
      const key = `${mod.id || 'system'}.${fn}:${err?.message}`;
      if (!reported.has(key)) { reported.add(key); console.error(`[engine] ${mod.id || 'system'}.${fn}()`, err); }
    }
  }

  /* 보이는 방: 지금 있는 방에서 열린 문으로 이어진 곳만 그린다 */
  // visible(이어진 방)은 조명, 그림자, 방의 움직임, 조사에 쓰고, 그릴 때는 그 가운데 화면에 들어오는 방만 켠다(core/view.js)
  const view = createRoomView(shell); const spills = []; let linked = 0, shown = 0, lastRoom = null, swung = 0;
  function refreshVisibility(force = false) {
    const next = view.connected(state.player.room); if (!force && lastRoom === state.player.room && next === linked) return;
    lastRoom = state.player.room; linked = next; visible = new Set(ROOM_IDS.filter((id) => hasRoom(next, id))); show(linked); pool.dirty = true;
  }
  const drawn = (id) => hasRoom(shown, id), homes = []; // 집 안의 방(가상의 방은 뺀다)과 그 비트
  function show(mask) { shown = mask; shell.showRooms(drawn); for (const h of homes) h.group.visible = test.props && (mask & h.bit) !== 0;
    for (const e of spills) e.holder.visible = test.props && (mask & e.seen) !== 0 && inUse(e);
  }
  // 옆방까지 걸쳐 있는 물체(문밖으로 늘어진 테이프, 복도에 찬 붉은 안개)는 userData.spill = ['hall'] 로 표시한다.
  // 제 방이 화면에 없어도 걸친 방이 보이면 그려야 하므로 방의 묶음에서 떼어 따로 켜고 끈다
  function inUse(e) { for (let p = e.parent; p && p !== e.root; p = p.parent) if (!p.visible) return false; return true; }
  function collectSpills(room) {
    const found = []; room.group.traverse((o) => { if (o.userData.spill) found.push(o); });
    for (const o of found) { const holder = new THREE.Group(); holder.name = `spill_${room.id}`; codes.set(holder, bitOf(room.id)); o.parent.updateWorldMatrix(true, false); holder.matrixAutoUpdate = false; holder.matrix.copy(o.parent.matrixWorld); spills.push({ object: o, parent: o.parent, root: room.group, room: room.id, seen: maskOf([room.id, ...o.userData.spill]), holder }); holder.add(o); scene.add(holder); }
  }
  function returnSpills(id) { for (let i = spills.length - 1; i >= 0; i--) if (spills[i].room === id) { const [e] = spills.splice(i, 1); e.parent.add(e.object); e.holder.removeFromParent(); } }
  // 장면을 그릴 때마다(본 화면, 거울, 귀신) 그 카메라에 보이는 방만 켜고, 그리고 나면 되돌린다
  // 불투명한 물체를 그리는 순서: 문짝과 지금 있는 방의 낱개 물건 → 합친 가구 → 벽과 바닥 → 옆방. 같은 묶음에서는 가까운 것부터.
  // three.js 는 재질 순서로 그려서, 가구에 가릴 벽과 벽에 가릴 옆방까지 빛을 다 계산한 뒤 덮어쓴다
  const WALL = 1 << 20, JOINED = 1 << 21, codes = new WeakMap(), places = new WeakMap(), HOME = maskOf(ROOM_IDS); let here = 0;
  const placeOf = (o) => { let c = places.get(o); if (c === undefined) { c = 0; for (let p = o; p && !c; p = p.parent) c = codes.get(p) || 0; if (o.name.startsWith('merged_')) c |= JOINED; places.set(o, c); } return c; };
  const turn = (x) => { const c = placeOf(x.object); return ((c & HOME) && !(c & here) ? 1000 : 0) + (c & WALL ? 100 : 0) + (c & JOINED ? 10 : 0) + x.z; };
  for (const id of ROOM_IDS) { codes.set(shell.roomGroups[id], bitOf(id) | WALL); }
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || turn(a) - turn(b) || a.id - b.id);

  const stack = [];
  scene.onBeforeRender = (_r, _s, cam) => {
    stack.push(shown); const from = cam === camera ? state.player.room : cam.userData.room; here = bitOf(from);
    show(cam.layers.isEnabled(0) ? from ? linked & view.look(cam, from) : linked : 0);
  };
  scene.onAfterRender = () => show(stack.pop() ?? linked);
  // 그림자는 화면 밖의 물체도 드리우므로 이어진 방을 모두 켜고, 그림자용 덩어리로 그린다
  const castShadows = renderer.shadowMap.render;
  renderer.shadowMap.render = (lights, s, cam) => {
    if (!lights.length || renderer.shadowMap.autoUpdate === false && renderer.shadowMap.needsUpdate === false) return;
    const was = shown; show(linked); merger.casting(true); castShadows.call(renderer.shadowMap, lights, s, cam); merger.casting(false); show(was);
  };

  /* 조사 */
  const box = new THREE.Box3(), center = new THREE.Vector3(), near = new THREE.Vector3(), ray = new THREE.Ray(), dir = new THREE.Vector3();
  function inLoop(t) { return !t.loops || (Array.isArray(t.loops) ? t.loops.length === 0 || t.loops.includes(state.loop) : t.loops === state.loop); }

  const walls = [shell.solids], segs = [], nearDoor = (t) => shell.doorById[t.id].rooms.some((r) => visible.has(r)), always = () => true;
  function lineOfSight(from, to, ignoreDoor = null) {
    dir.copy(to).sub(from); const d = dir.length(); if (d < 1e-4) return true; dir.divideScalar(d);
    if (raycastBoxes(from, dir, d - 0.14, walls) < d - 0.14) return false;
    segs.length = 0; for (const x of shell.doors) if (x.id !== ignoreDoor) segs.push(x.segment);
    return raycastSegments(from, dir, d - 0.08, segs) === Infinity;
  }

  function findTarget() {
    if (player.pose || player.busy || state.uiOpen || player.frozen) return null;
    const eye = camera.position; ray.set(eye, state.player.forward);
    let best = null, bestScore = Infinity; const tolerance = player.touch ? 11 : 6;
    const scan = (list, want) => {
      for (const t of list) {
        if (!want(t) || !t.object || !inLoop(t) || t.enabled === false) continue;
        let shown = true; for (let p = t.object; shown && p; p = p.parent) shown = p.visible;
        if (!shown) continue;
        t.object.updateWorldMatrix(true, false); box.setFromObject(t.object); if (box.isEmpty()) continue;
        const r = t.radius ?? 1.5; if (box.distanceToPoint(eye) > r) continue;
        box.getCenter(center);
        const hit = ray.intersectBox(box, near); let angle = 0;
        if (!hit) { // 조금 빗나가도 잡아준다
          ray.at(Math.max(0.05, near.copy(center).sub(eye).dot(ray.direction)), near); box.clampPoint(near, near);
          angle = THREE.MathUtils.radToDeg(dir.copy(near).sub(eye).angleTo(ray.direction)); if (angle > tolerance) continue;
        }
        const d = near.distanceTo(eye), size = box.getSize(dir).length();
        const score = angle*0.5 + d*0.6 + size*0.45;
        if (score < bestScore && (lineOfSight(eye, near, t.id) || lineOfSight(eye, center, t.id))) { best = t; bestScore = score; }
      }
    };
    scan(shell.interactables, nearDoor);
    for (const [id, room] of rooms) if (!HOUSE.rooms[id] || visible.has(id)) scan(room.interactables, always);
    return best;
  }

  // 가까운 물건(문 제외)에 작은 점을 띄운다. 가려진 것은 표시하지 않는다.
  let markList = [], markWait = 0;
  function updateMarks(dt) {
    if (player.pose || state.uiOpen || player.frozen) { markList = []; player.ui.setMarks([]); return; }
    if ((markWait -= dt) <= 0) {
      markWait = 0.15; markList = [];
      for (const [id, room] of rooms) if (!HOUSE.rooms[id] || visible.has(id)) for (const t of room.interactables) {
        if (!t.object || !inLoop(t) || t.enabled === false || markList.length >= 8) continue;
        let shown = true; for (let p = t.object; shown && p; p = p.parent) shown = p.visible;
        if (!shown) continue;
        t.object.updateWorldMatrix(true, false); box.setFromObject(t.object);
        if (box.isEmpty() || box.distanceToPoint(camera.position) > (t.radius ?? 1.5) + 0.6) continue;
        const c = box.getCenter(new THREE.Vector3()); if (lineOfSight(camera.position, c)) markList.push(c);
      }
    }
    player.ui.setMarks(markList.map((c) => { near.copy(c).project(camera); return { x: near.x*0.5 + 0.5, y: 0.5 - near.y*0.5, z: near.z }; }).filter((p) => p.z < 1 && Math.abs(p.x - 0.5) < 0.5 && Math.abs(p.y - 0.5) < 0.5));
  }

  const behaviors = { hide: true, sit: true }; // false 로 두면 interact 만 보내고 자세는 담당 모듈이 처리한다
  function interact(t = target) {
    if (player.pose) { player.leavePose(); return; }
    if (!t || player.busy) return;
    events.emit('interact', { id: t.id });
    if (t.type === 'clue' && !state.hasClue(t.id)) events.emit('clue:found', { id: t.id });
    else if (t.type === 'hide' && behaviors.hide) {
      t.object.getWorldPosition(center);
      const spots = [...rooms.values()].flatMap((r) => r.hideSpots);
      const spot = spots.find((s) => s.id === t.id) || spots.sort((a, b) => a.position.distanceTo(center) - b.position.distanceTo(center))[0];
      if (spot) player.hide(spot);
    } else if (t.type === 'sit' && behaviors.sit && (t.sit || t.object.userData.sit)) player.sit({ id: t.id, ...(t.sit || t.object.userData.sit) });
  }
  player.onInteract(() => interact());

  /* 저장 */
  let saveTimer = 0;
  const queueSave = () => { if (autosave && started) saveTimer = 0.6; };
  const saveNow = () => { if (autosave && started) state.save(); saveTimer = 0; };
  // 회차를 시작하는 자리. 방 모듈이 spawns[회차] 로 정할 수 있다 (5회차의 길어진 거실)
  function spawnOf(n = state.loop) { for (const r of rooms.values()) if (r.spawns?.[n]) return r.spawns[n]; return HOUSE.spawn; }
  function toSpawn(n) { const s = spawnOf(n); player.teleport(s.x, s.z, s.yaw); state.player.room = 'living'; refreshVisibility(true); }
  function newGame({ loop = 1 } = {}) {
    state.clearSave(); state.reset(); shell.doors.forEach((d) => shell.setDoor(d.id, false));
    toSpawn(1); player.toggleFlashlight(true);
    started = true; afterMove(); events.emit('loop:start', { n: loop }); toSpawn(loop); // 회차가 벽을 바꾼 다음에 옮긴다
  }
  function loadGame() {
    const data = state.load(); if (!data) return false;
    const open = { ...state.doors }; shell.doors.forEach((d) => shell.setDoor(d.id, !!open[d.id]));
    const p = data.player || HOUSE.spawn, ok = Number.isFinite(p.x) && Number.isFinite(p.z) && roomAt(p.x, p.z);
    if (ok) player.teleport(p.x, p.z, p.yaw || 0); else toSpawn(1);
    started = true; afterMove(); events.emit('loop:start', { n: state.loop }); if (!ok) toSpawn(state.loop);
    return true;
  }
  function afterMove() { state.player.room = roomAt(state.player.position.x, state.player.position.z, 0.12) || state.player.room; refreshVisibility(true); }

  stops.push(
    events.on('loop:start', ({ n }) => { baked?.use(n ?? state.loop); for (const m of [...rooms.values(), ...systems]) guard(m, 'setLoop', n ?? state.loop); rooms.forEach(adoptLights); pool.dirty = unmerged = true; pool.eye = null; queueSave(); if (warmed) warm(); }),
    events.on('clue:found', queueSave), events.on('door:toggle', queueSave),
    events.on('door:toggle', ({ id, open }) => { if (id === 'door_front') setDawn(!!open); }),
    events.on('ui:open', (e) => { if (!e?.live) still++; uiDepth++; state.uiOpen = true; player.releaseInput(); player.ui.root.hidden = true; }),
    events.on('ui:close', (e) => { if (!e?.live) still = Math.max(0, still - 1); uiDepth = Math.max(0, uiDepth - 1); state.uiOpen = uiDepth > 0; player.ui.root.hidden = state.uiOpen; }),
  );
  const listen = (t, type, fn) => { t.addEventListener(type, fn); stops.push(() => t.removeEventListener(type, fn)); };
  listen(window, 'pagehide', saveNow);
  listen(document, 'visibilitychange', () => { if (document.hidden) saveNow(); else last = 0; });
  listen(canvas, 'webglcontextlost', (e) => { e.preventDefault(); contextLost = true; });
  listen(canvas, 'webglcontextrestored', () => {
    // GPU 에서 구운 것들은 모두 사라졌으므로 다시 굽는다
    contextLost = false; materials.rebake(); baked?.restore(); env.dispose(); env = bakeEnvironment(renderer); scene.environment = env.texture; applyQuality(true);
  });
  const ro = new ResizeObserver(() => applySize()); ro.observe(container);

  /* 루프 */
  const blockers = [{ position: player.position, radius: 0.23 }];
  function step(dt) {
    time += dt;
    player.update(dt);
    const here = roomAt(player.position.x, player.position.z); if (here) state.player.room = here;
    blockers[0].radius = player.pose ? 0 : 0.23;
    // 문이 움직이는 동안 점 조명 그림자(여섯 면)를 매 프레임 다시 그리지 않고 품질에 맞춰 건너뛴다. 멈춘 순간에는 꼭 한 번 그린다
    const swinging = shell.update(dt, blockers); if (swinging) swung++;
    if (swung && (!swinging || swung >= Q.doorShadowEvery)) { pool.dirty = true; swung = 0; }
    for (const r of rooms.values()) guard(r, 'update', dt);
    for (const s of systems) guard(s, 'update', dt);
    refreshVisibility();
    target = findTarget(); updateMarks(dt);
    player.ui.setPrompt(player.pose && !player.busy && !state.uiOpen ? (player.pose === 'hide' ? '나오기' : '일어나기') : target ? target.label : null);
    if (saveTimer > 0 && (saveTimer -= dt) <= 0) saveNow();
  }

  // 합친 물체가 움직이지 않았는지 한 프레임에 방 하나씩 돌아가며 살핀다
  let watching = 0;
  function watchMerged() {
    const list = merger.ids, id = list[watching = (watching + 1)%list.length], moved = merger.check(id);
    if (moved) console.warn(`[engine] ${id}: 합친 물체가 움직여 따로 그립니다 (userData.live 를 붙이세요): ${moved.slice(0, 6).join(', ')}`);
  }

  function settle() { if (!unmerged) return; unmerged = false; for (const [id, room] of rooms) if (HOUSE.rooms[id]) collectSpills(room); merger.rebuild(); show(linked); }

  // 모든 방과 귀신의 셰이더, 텍스처, 도형을 미리 올려 둔다. 로딩이 끝날 때와 회차·품질이 바뀔 때 부르고, 화면을 밝히기 전에 engine.warming 을 기다린다
  const everywhere = maskOf(ROOM_IDS), warmAll = createWarmer(renderer, scene, {
    target: () => postfx.target, isRoom: (o) => { for (const [id, r] of rooms) if (r.group === o) return !!HOUSE.rooms[id]; return false; }, mirrors: () => [...rooms.values()].flatMap((r) => r.mirrorViews ?? []), soon: () => [...rooms.values()].flatMap((r) => r.soon?.() ?? []),
    whole(draw) { const was = linked; linked = everywhere; show(linked); merger.casting(true); for (const l of [...pool.slots.map((s) => s.light), player.beam]) if (l.castShadow) l.shadow.needsUpdate = true; try { draw(); } finally { merger.casting(false); linked = was; show(linked); pool.dirty = true; } },
  });
  let warming = null, warmed = false;
  function warm(onProgress) {
    const job = (async () => {
      settle(); scene.updateMatrixWorld(); pool.update(camera.position, state.player.room, visible);
      for (const s of systems) if (s.warm) await Promise.resolve(s.warm()).catch((err) => console.error(`[engine] ${s.id || 'system'}.warm()`, err));
      await warmAll(camera, onProgress); warmed = true;
    })().catch((err) => console.warn('[engine] 미리 준비하지 못했습니다', err)).finally(() => { if (warming === job) warming = null; });
    return (warming = job);
  }

  function render(dt = 0) {
    if (contextLost) return;
    settle();
    // 집 안의 행렬은 여기서 한 번만 계산한다. 거울과 귀신을 그릴 때 다시 하지 않는다
    scene.updateMatrixWorld(); watchMerged();
    pool.look(camera); pool.update(camera.position, state.player.room, visible, dt); for (const slot of pool.slots) slot.light.updateMatrixWorld();
    dust.update(time, camera, height*0.5*governor.scale);
    if (lowShadow && (odd = !odd)) player.beam.shadow.needsUpdate = true; // 그림자를 낮춘 단계에서는 손전등 그림자를 두 프레임에 한 번 그린다
    postfx.params.brightness = state.settings.brightness;
    if (!perf) renderer.info.reset();
    postfx.render(scene, camera, { flash: player.beam, dt });
  }

  // 병목을 찾을 때 하나씩 꺼 본다(?perf=1): shadow, light, post, props
  function setTest(key, on) {
    test[key] = on; const lamps = [...pool.slots.map((s) => s.light), player.beam, player.bounce].filter(Boolean);
    if (key === 'shadow') for (const l of lamps) { l.userData.casts ??= l.castShadow; l.castShadow = on && l.userData.casts; }
    if (key === 'light') for (const l of lamps) l.visible = on;
    if (key === 'post') postfx.enabled = on;
    pool.dirty = true;
  }

  const BEHIND_UI = 1/12;
  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    const real = last ? (now - last)/1000 : 1/60; last = now;
    const dt = Math.min(real, 0.05);
    // 메뉴나 문서가 떠 있으면 게임은 그대로 진행하되 뒤의 3D 화면은 초당 열두 번만 그린다. 화면을 다 덮는 창은 ui/stage.js 가 아예 멈춘다
    if (still && state.uiOpen) { governor.hold(0.6); if ((waited += real) < BEHIND_UI) { step(dt); return; } waited = 0; }
    if (!perf) { step(dt); render(dt); } else { renderer.info.reset(); perf.begin(); const t0 = performance.now(); step(dt); const t1 = performance.now(); render(dt); const t2 = performance.now(); perf.end(); perf.frame({ real, stepMs: t1 - t0, renderMs: t2 - t1 }); }
    if (warming || state.uiOpen) governor.hold(0.6); else if (governor.update(real)) applyLevel();
  }

  /* 확인용: 충돌 상자, 조사 대상, 숨는 자리 표시 */
  let debugGroup = null;
  function setDebug(on) {
    if (debugGroup) { debugGroup.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); scene.remove(debugGroup); debugGroup = null; }
    if (!on) return;
    debugGroup = new THREE.Group(); scene.add(debugGroup);
    const add = (b, c) => { const h = new THREE.Box3Helper(b, c); h.material.depthTest = false; h.material.fog = false; debugGroup.add(h); };
    shell.colliders.forEach((b) => add(b, 0x3a5a4a));
    for (const r of rooms.values()) {
      r.colliders.forEach((b) => add(b, 0x40c070)); r.interactables.forEach((t) => t.object && add(new THREE.Box3().setFromObject(t.object), 0xe0b040));
      r.hideSpots.forEach((s) => { add(new THREE.Box3().setFromCenterAndSize(s.position, new THREE.Vector3(0.12, 0.12, 0.12)), 0x60a0ff); debugGroup.add(new THREE.ArrowHelper(new THREE.Vector3().copy(s.viewDirection).normalize(), s.position, 0.5, 0x60a0ff)); });
    }
  }

  const engine = {
    ctx, THREE, scene, camera, renderer, events, state, materials, shell, player, postfx, rooms, governor, applyLevel, world, house: HOUSE, baked, get lightSources() { return pool.sources; },
    get quality() { return level; }, get target() { return target; }, get visibleRooms() { return visible; }, get running() { return running; },
    registerRoom, unregisterRoom, registerSystem, setQuality, interact, lineOfSight, roomAt,
    startLoop: (n) => events.emit('loop:start', { n }), spawnOf, toSpawn,
    newGame, loadGame, saveGame: () => state.save(), hasSave: () => state.hasSave(),
    // 방에 속하지 않는 충돌 상자(귀신이 막는 길 등)
    colliders: extraBoxes,
    // 움직이는 물체가 방 조명에 그림자를 드리워야 할 때 그 프레임마다 부른다
    invalidateShadows() { pool.dirty = true; },
    get resolution() { return { width: Math.round(width*governor.scale), height: Math.round(height*governor.scale), scale: governor.scale, tier: governor.tier, target: device.fps }; },
    memory, setTest, usePerf(panel) { perf = panel; }, merger, view, warm, get warming() { return warming; },
    behaviors, setDebug, step, render, setWiden, resize: () => applySize(true),
    start() { if (running) return; running = true; last = 0; raf = requestAnimationFrame(frame); },
    stop() { running = false; cancelAnimationFrame(raf); player.releaseInput(); },
    dispose() {
      engine.stop(); saveNow(); ro.disconnect(); stops.forEach((s) => s()); setDebug(false);
      for (const id of [...rooms.keys()]) unregisterRoom(id);
      systems.forEach((s) => guard(s, 'dispose')); systems.clear();
      pool.configure({ pointShadow: 0, point: 0, spotShadow: 0, spot: 0 }, 1);
      baked?.dispose(); merger.dispose(); player.dispose(); dust.dispose(); shell.dispose(); postfx.dispose(); env.dispose(); materials.dispose(); state.dispose(); events.clear(); renderer.dispose(); canvas.remove();
    },
  };

  applyQuality(true);
  player.teleport(HOUSE.spawn.x, HOUSE.spawn.z, HOUSE.spawn.yaw); afterMove();
  onProgress(1);
  return engine;
}
