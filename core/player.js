// 1인칭 플레이어: 이동, 충돌, 시점, 손전등, 숨기/앉기, 키보드/마우스/터치 입력.
import * as THREE from 'three';
import { mergeRigid } from './merge.js';

export const PLAYER = Object.freeze({
  radius: 0.23, height: 1.68, crouchHeight: 1.05, eye: 1.6, crouchEye: 0.92,
  walk: 1.65, run: 3.1, crouch: 0.85, step: 0.12, // step 보다 낮은 물건은 밟고 지나간다
});

/* ------------------------------------------------------------------ 충돌 (귀신 등 다른 모듈도 쓸 수 있다) */

// position 을 상자/선분 밖으로 밀어낸다. boxLists: Box3 배열들의 배열, segments: {ax,az,bx,bz,r} 배열
export function resolveCircle(position, radius, boxLists, segments = [], { y0 = PLAYER.step, y1 = PLAYER.height } = {}) {
  let hit = false;
  for (let pass = 0; pass < 5; pass++) {
    let moved = false;
    for (const s of segments) {
      const dx = s.bx - s.ax, dz = s.bz - s.az, len = dx*dx + dz*dz || 1;
      const t = Math.min(1, Math.max(0, ((position.x - s.ax)*dx + (position.z - s.az)*dz)/len));
      const nx = position.x - s.ax - dx*t, nz = position.z - s.az - dz*t, d = Math.hypot(nx, nz), min = radius + s.r;
      if (d < min - 1e-6) {
        if (d > 1e-6) { position.x += nx/d*(min - d); position.z += nz/d*(min - d); } else position.z += min;
        moved = true;
      }
    }
    // 벽은 문짝보다 나중에 풀어서, 문에 밀려도 벽을 넘지 않게 한다
    for (const list of boxLists) for (const b of list) {
      if (b.max.y <= y0 || b.min.y >= y1) continue;
      if (position.x <= b.min.x - radius || position.x >= b.max.x + radius || position.z <= b.min.z - radius || position.z >= b.max.z + radius) continue;
      const cx = Math.min(Math.max(position.x, b.min.x), b.max.x), cz = Math.min(Math.max(position.z, b.min.z), b.max.z);
      const nx = position.x - cx, nz = position.z - cz, d = Math.hypot(nx, nz);
      if (d >= radius - 1e-6) continue;
      if (d > 1e-6) { position.x += nx/d*(radius - d); position.z += nz/d*(radius - d); } else {
        // 중심이 상자 안: 가장 가까운 면으로 꺼낸다
        const px = [b.min.x - radius - position.x, b.max.x + radius - position.x], pz = [b.min.z - radius - position.z, b.max.z + radius - position.z];
        const mx = Math.abs(px[0]) < Math.abs(px[1]) ? px[0] : px[1], mz = Math.abs(pz[0]) < Math.abs(pz[1]) ? pz[0] : pz[1];
        if (Math.abs(mx) < Math.abs(mz)) position.x += mx; else position.z += mz;
      }
      moved = true;
    }
    if (!moved) break;
    hit = true;
  }
  return hit;
}

// 광선이 처음 만나는 상자까지의 거리. 없으면 Infinity
export function raycastBoxes(origin, dir, maxDist, boxLists) {
  const ox = origin.x, oy = origin.y, oz = origin.z, ix = 1/(dir.x || 1e-9), iy = 1/(dir.y || 1e-9), iz = 1/(dir.z || 1e-9); let best = Infinity;
  for (const list of boxLists) for (const b of list) {
    let t0 = 0, t1 = best < maxDist ? best : maxDist, a = (b.min.x - ox)*ix, c = (b.max.x - ox)*ix; // 매 프레임 수백 번 부르므로 새 배열을 만들지 않는다
    if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue;
    a = (b.min.z - oz)*iz; c = (b.max.z - oz)*iz; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue;
    a = (b.min.y - oy)*iy; c = (b.max.y - oy)*iy; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) continue;
    if (t0 < best) best = t0;
  }
  return best;
}

export function raycastSegments(origin, dir, maxDist, segments, top = 2.05) {
  let best = Infinity;
  for (const s of segments) {
    const ex = s.bx - s.ax, ez = s.bz - s.az, den = dir.x*ez - dir.z*ex;
    if (Math.abs(den) < 1e-9) continue;
    const wx = s.ax - origin.x, wz = s.az - origin.z, t = (wx*ez - wz*ex)/den, u = (wx*dir.z - wz*dir.x)/den;
    if (t >= 0 && t < maxDist && t < best && u >= 0 && u <= 1 && origin.y + dir.y*t < top) best = t;
  }
  return best;
}

/* ------------------------------------------------------------------ 손전등과 손 */

function cookieTexture(n = 128) {
  // 가운데 밝은 점, 희미한 고리, 넓은 번짐
  const data = new Uint16Array(n*n*4), half = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x + 0.5)/n*2 - 1, v = (y + 0.5)/n*2 - 1, r = Math.hypot(u, v), a = Math.atan2(v, u);
    let i = 0.36*Math.exp(-r*r*8.0) + 0.54*Math.exp(-r*r*1.9);
    i += 0.045*Math.exp(-((r - 0.50)**2)*160) + 0.03*Math.exp(-((r - 0.70)**2)*260);
    i *= 1 + 0.035*Math.sin(a*3 + 1.3)*r; i *= 1 - THREE.MathUtils.smoothstep(r, 0.72, 0.99);
    const k = (y*n + x)*4; data[k] = half(i); data[k + 1] = half(i*0.985); data[k + 2] = half(i*(0.95 - 0.10*r)); data[k + 3] = half(1);
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

function buildHand(materials) {
  const root = new THREE.Group(); root.name = 'viewmodel';
  const own = [];
  const mat = (o) => { const m = new THREE.MeshStandardMaterial(o); own.push(m); return m; };
  const body = mat({ color: 0x1b1b1c, roughness: 0.42, metalness: 0.35, emissive: 0x0b0b0b, emissiveIntensity: 0.5 });
  const rim = mat({ color: 0x343436, roughness: 0.32, metalness: 0.5, emissive: 0x141414, emissiveIntensity: 0.5 });
  const skin = mat({ color: 0x7d5a48, roughness: 0.72, emissive: 0x2a140c, emissiveIntensity: 0.32 }); // 손은 몸 쪽에서 되돌아온 빛을 조금 받는다
  const sleeve = materials.variant('fabricDark', { color: 0x9a9aa2 });
  const add = (g, m, p = [0, 0, 0], r = [0, 0, 0], s = 1) => {
    const o = new THREE.Mesh(g, m); o.position.set(...p); o.rotation.set(...r); if (Array.isArray(s)) o.scale.set(...s); else o.scale.setScalar(s);
    o.frustumCulled = false; root.add(o); return o;
  };
  const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
  // 손전등: 축은 -z(앞). 회전체는 y축이므로 눕힌다.
  const torch = new THREE.Group(); root.add(torch);
  const tadd = (g, m, y = 0) => { const o = new THREE.Mesh(g, m); o.rotation.x = -Math.PI/2; o.position.z = -y; o.frustumCulled = false; torch.add(o); return o; };
  tadd(lathe([[0, -0.125], [0.0165, -0.125], [0.0185, -0.120], [0.0185, -0.104], [0.0170, -0.100], [0.0170, 0.030], [0.0190, 0.036], [0.0200, 0.045], [0.0285, 0.062], [0.0325, 0.072], [0.0335, 0.078], [0.0335, 0.086], [0.0318, 0.088], [0.0318, 0.094], [0.0335, 0.096], [0.0335, 0.110], [0.0320, 0.113], [0.0290, 0.113]]), body);
  tadd(lathe([[0.0290, 0.113], [0.0285, 0.111], [0.0270, 0.104], [0.012, 0.086], [0.004, 0.080]]), rim);
  for (let k = 0; k < 9; k++) tadd(new THREE.TorusGeometry(0.0171, 0.0010, 6, 28), body, -0.092 + k*0.0125).rotation.set(0, 0, 0);
  for (let k = 0; k < 14; k++) { // 머리 테두리의 홈
    const a = k/14*Math.PI*2, o = new THREE.Mesh(new THREE.BoxGeometry(0.0045, 0.0022, 0.013), rim);
    o.position.set(Math.cos(a)*0.0335, Math.sin(a)*0.0335, -0.103); o.rotation.z = a + Math.PI/2; o.frustumCulled = false; torch.add(o);
  }
  add(new THREE.BoxGeometry(0.010, 0.005, 0.020), rim, [0, 0.0185, -0.006]);
  // 렌즈 앞에 번지는 빛
  const gd = new Uint8Array(64*64*4); for (let k = 0; k < 4096; k++) { const r = Math.min(1, Math.hypot((k % 64) - 31.5, (k >> 6) - 31.5)/31.5); gd.set([255, 244, 226, 255*(0.75*(1 - r)**3 + 0.25*Math.exp(-r*r*40))*(1 - r)], k*4); }
  const gt = new THREE.DataTexture(gd, 64, 64); gt.needsUpdate = true; gt.magFilter = THREE.LinearFilter;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: gt, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0.5 }));
  glow.position.set(0, 0, -0.150); glow.scale.setScalar(0.34); glow.renderOrder = 7; root.add(glow); own.push(glow.material, gt);
  // 손: 아래에서 감싸 쥔 오른손
  const GRIP = -0.030; // 손 전체를 머리 쪽으로 옮기는 거리
  const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 12);
  add(new THREE.SphereGeometry(0.036, 20, 14), skin, [0.017, -0.018, 0.050 + GRIP], [0.1, 0.2, -0.3], [0.86, 0.80, 1.42]);
  for (let k = 0; k < 4; k++) { // 손가락: 몸통을 감는 고리 + 끝마디
    const z = 0.012 + k*0.0205, R = 0.0262 - k*0.0006;
    add(new THREE.TorusGeometry(R, 0.0092 - k*0.0005, 8, 18, Math.PI*1.12), skin, [0, -0.001, z + GRIP], [0, 0, Math.PI*0.93], [1, 1, 1.06]);
    const a = Math.PI*0.93; add(new THREE.SphereGeometry(0.0090 - k*0.0005, 12, 10), skin, [Math.cos(a)*R, Math.sin(a)*R - 0.001, z + GRIP]);
  }
  add(cap(0.0098, 0.040), skin, [0.0125, 0.0235, 0.012 + GRIP], [Math.PI/2 - 0.16, 0, 0.26]);
  add(cap(0.0118, 0.030), skin, [0.0235, 0.0130, 0.048 + GRIP], [Math.PI/2 + 0.42, 0, 0.18]);
  add(new THREE.SphereGeometry(0.0068, 10, 8), mat({ color: 0x9a7565, roughness: 0.45 }), [0.0095, 0.0305, -0.012 + GRIP], [0.2, 0, 0], [0.8, 0.45, 1.15]);
  add(new THREE.CylinderGeometry(0.0255, 0.030, 0.10, 18), skin, [0.030, -0.036, 0.125 + GRIP], [Math.PI/2 - 0.30, 0, -0.22]);
  add(new THREE.CylinderGeometry(0.041, 0.056, 0.26, 20, 1, true), sleeve, [0.056, -0.088, 0.275 + GRIP], [Math.PI/2 - 0.30, 0, -0.22]);
  add(new THREE.TorusGeometry(0.041, 0.0055, 8, 22), sleeve, [0.0375, -0.049, 0.153 + GRIP], [-0.30, -0.22, 0]);
  root.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = false; o.renderOrder = 8; } });
  own.push(...mergeRigid(root).map((o) => o.material)); // 조각 40여 개를 재질별로 합친다
  return { root, glow, dispose() { root.traverse((o) => o.geometry?.dispose()); own.forEach((m) => m.dispose()); root.removeFromParent(); } };
}

/* ------------------------------------------------------------------ 화면 조작 UI (조준점, 안내, 터치 버튼) */

const CSS = `
.hz-ui{position:absolute;inset:0;pointer-events:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font-family:"Apple SD Gothic Neo","Pretendard","Noto Sans KR","Malgun Gothic",sans-serif;color:#d9d2c0;z-index:2}
.hz-ui[hidden]{display:none}
.hz-dot{position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px;border-radius:50%;background:rgba(226,218,198,.42);transition:transform .16s,background .16s}
.hz-mark{position:absolute;left:0;top:0;width:7px;height:7px;margin:-3.5px;border-radius:50%;background:rgba(240,228,196,.75);box-shadow:0 0 6px rgba(0,0,0,.8);opacity:0;transition:opacity .2s}
.hz-mark.on{opacity:.8}
.hz-ui.has-target .hz-dot{transform:scale(1.9);background:rgba(240,228,196,.9)}
.hz-prompt{position:absolute;left:50%;top:calc(50% + 30px);transform:translateX(-50%);display:flex;align-items:center;gap:9px;font-size:15px;letter-spacing:.02em;text-shadow:0 1px 5px #000,0 0 2px #000;opacity:0;transition:opacity .14s;white-space:nowrap}
.hz-ui.has-target .hz-prompt{opacity:1}
.hz-prompt kbd{font:600 12px/1 inherit;font-family:inherit;padding:5px 7px;border:1px solid rgba(217,210,192,.55);border-radius:3px;background:rgba(10,9,7,.55)}
.hz-pad{display:none}
.hz-ui.touch .hz-pad{display:block}.hz-ui.touch .hz-prompt kbd{display:none}
.hz-stick,.hz-btn{position:absolute;border-radius:50%;box-sizing:border-box;border:1px solid rgba(217,210,192,.30);background:rgba(16,14,11,.30)}
.hz-stick{width:124px;height:124px;left:calc(26px + env(safe-area-inset-left));bottom:calc(26px + env(safe-area-inset-bottom));transition:opacity .2s;opacity:.65}
.hz-stick.on{opacity:1}.hz-stick.run{border-color:rgba(214,120,78,.8)}
.hz-knob{position:absolute;left:50%;top:50%;width:50px;height:50px;margin:-25px;border-radius:50%;background:rgba(217,210,192,.24);border:1px solid rgba(217,210,192,.45)}
.hz-btn{width:62px;height:62px;padding:0;display:flex;align-items:center;justify-content:center;font:500 13px/1.1 inherit;font-family:inherit;color:#d9d2c0;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent}
.hz-btn.on{background:rgba(217,210,192,.22);border-color:rgba(217,210,192,.65)}
.hz-btn[data-a=use]{width:82px;height:82px;font-size:15px;right:calc(24px + env(safe-area-inset-right));bottom:calc(96px + env(safe-area-inset-bottom));opacity:.35;transition:opacity .15s}
.hz-ui.has-target .hz-btn[data-a=use]{opacity:1;border-color:rgba(240,228,196,.85);background:rgba(120,100,62,.35)}
.hz-btn[data-a=light]{right:calc(118px + env(safe-area-inset-right));bottom:calc(44px + env(safe-area-inset-bottom))}
.hz-btn[data-a=crouch]{right:calc(34px + env(safe-area-inset-right));bottom:calc(22px + env(safe-area-inset-bottom))}`;

function buildUI(container) {
  const style = document.createElement('style'); style.textContent = CSS; container.append(style);
  const ui = document.createElement('div'); ui.className = 'hz-ui';
  ui.innerHTML = `<div class="hz-marks"></div><div class="hz-dot"></div><div class="hz-prompt" aria-live="polite"><kbd>E</kbd><span></span></div>
    <div class="hz-pad"><div class="hz-stick"><div class="hz-knob"></div></div>
    <button class="hz-btn" data-a="use" type="button">조사</button><button class="hz-btn" data-a="light" type="button">손전등</button><button class="hz-btn" data-a="crouch" type="button">앉기</button></div>`;
  container.append(ui);
  const label = ui.querySelector('.hz-prompt span');
  return {
    root: ui, stick: ui.querySelector('.hz-stick'), knob: ui.querySelector('.hz-knob'),
    btn: (a) => ui.querySelector(`[data-a=${a}]`),
    // 가까운 조사 대상 위의 작은 점. points: 화면 비율 좌표 [{x, y}]
    setMarks(points) {
      const box = ui.querySelector('.hz-marks');
      while (box.childElementCount < points.length) { const m = document.createElement('div'); m.className = 'hz-mark'; box.append(m); }
      [...box.children].forEach((m, k) => { const p = points[k]; m.classList.toggle('on', !!p); if (p) { m.style.left = `${p.x*100}%`; m.style.top = `${p.y*100}%`; } });
    },
    setPrompt(text) { ui.classList.toggle('has-target', !!text); if (text && label.textContent !== text) label.textContent = text; },
    dispose() { ui.remove(); style.remove(); },
  };
}

/* ------------------------------------------------------------------ 본체 */

export function createPlayer(ctx, { scene, camera, container, world, floorOf }) {
  const { events, state } = ctx;
  const P = state.player, pos = P.position, vel = new THREE.Vector2();
  const ui = buildUI(container);
  const keys = new Set(), virtual = { x: 0, z: 0, run: false, crouch: false };
  const isTouch = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;
  ui.root.classList.toggle('touch', isTouch);

  let yaw = 0, pitch = 0, eye = PLAYER.eye, bob = 0, bobAmp = 0, stride = 0, crouchToggle = false, frozen = false, pose = null, onInteract = () => {};
  let lookX = 0, lookY = 0, swayX = 0, swayY = 0, lean = 0, clock = 0, flicker = 1, adapt = 1;
  const stick = { id: null, x: 0, y: 0, ox: 0, oy: 0 }, look = { id: null, x: 0, y: 0 };

  /* 손전등: 빔(그림자 있음) + 바닥/벽에 튄 빛을 흉내 내는 약한 점광원 */
  const beam = new THREE.SpotLight(0xfff4e6, 0, 18, 0.77, 1, 1.40);
  beam.castShadow = true; beam.map = cookieTexture(); beam.shadow.camera.near = 0.06; beam.shadow.camera.far = 17;
  beam.shadow.bias = -0.0009; beam.shadow.normalBias = 0.012; beam.shadow.radius = 2.2; beam.shadow.mapSize.set(1024, 1024);
  const bounce = new THREE.PointLight(0xf2d6ae, 0, 4.2, 1.7);
  scene.add(beam, beam.target, bounce);
  const FLASH = { intensity: 12.4, bounce: 0.95 };
  const hand = buildHand(ctx.materials), HAND_SCALE = 0.30; // 카메라에 바짝 붙여 작게 그리면 벽에 파묻히지 않는다
  hand.root.scale.setScalar(HAND_SCALE); camera.add(hand.root); scene.add(camera);
  const aim = new THREE.Vector3(0, 0, -1), aimYaw = { v: 0 }, aimPitch = { v: 0 };
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), q1 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ');

  const blocked = () => frozen || state.uiOpen;

  /* 입력 */
  const off = [];
  const listen = (t, type, fn, o) => { t.addEventListener(type, fn, o); off.push(() => t.removeEventListener(type, fn, o)); };
  const typing = (e) => /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');
  listen(window, 'keydown', (e) => {
    if (typing(e) || e.metaKey || e.ctrlKey && e.code !== 'ControlLeft') return;
    if (/^(Arrow|Space)/.test(e.code) && !state.uiOpen) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (blocked()) return;
    if (e.code === 'KeyE') onInteract();
    else if (e.code === 'KeyF') toggleFlashlight();
    else if (e.code === 'KeyC') crouchToggle = !crouchToggle;
  });
  listen(window, 'keyup', (e) => keys.delete(e.code));
  listen(window, 'blur', () => { keys.clear(); releaseTouch(); });

  const canvas = container.querySelector('canvas');
  let dragging = null, lockFailed = false;
  const locked = () => document.pointerLockElement === canvas;
  let failedAt = -1e9; const failLook = () => { lockFailed = true; failedAt = performance.now(); };
  function requestLook() {
    // Esc 직후 1초 남짓은 브라우저가 잠금을 거부한다. 한 번 거부됐다고 포기하지 않고, 잠시 뒤 다시 누르면 또 시도한다
    if (isTouch || locked() || !canvas.requestPointerLock || lockFailed && performance.now() - failedAt < 1500) return;
    // iframe 등에서 거부되면 드래그로 둘러보는 방식으로 대신한다
    try { canvas.requestPointerLock()?.catch?.((err) => { if (err?.name !== 'InvalidStateError' && err?.name !== 'AbortError') failLook(); }); } catch { failLook(); }
  }
  const turn = (dx, dy, k) => {
    if (blocked()) return;
    lookX -= dx*k*state.settings.sensitivity; lookY -= dy*k*state.settings.sensitivity*(state.settings.invertY ? -1 : 1);
  };
  listen(document, 'mousemove', (e) => { if (locked()) turn(e.movementX, e.movementY, 0.0021); });
  listen(document, 'pointerlockerror', failLook);
  listen(document, 'pointerlockchange', () => { if (locked()) { lockFailed = false; dragging = null; } });

  function releaseTouch() {
    stick.id = look.id = null; stick.x = stick.y = 0; ui.stick.classList.remove('on', 'run'); ui.knob.style.transform = '';
    ui.stick.style.left = ui.stick.style.top = ui.stick.style.bottom = '';
  }
  listen(canvas, 'pointerdown', (e) => {
    if (e.pointerType === 'touch') {
      e.preventDefault();
      ui.root.classList.add('touch');
      const r = container.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (x < r.width*0.45 && y > r.height*0.25 && stick.id === null) {
        // 손가락을 댄 자리에 스틱이 생긴다
        stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
        Object.assign(ui.stick.style, { left: `${x - 62}px`, top: `${y - 62}px`, bottom: 'auto' }); ui.stick.classList.add('on');
      } else if (look.id === null) { look.id = e.pointerId; look.x = e.clientX; look.y = e.clientY; }
      try { canvas.setPointerCapture(e.pointerId); } catch { /* 이미 끝난 터치 */ }
      return;
    }
    if (e.button !== 0 || state.uiOpen) return;
    if (locked()) { if (!blocked()) onInteract(); return; }
    requestLook();
    dragging = { x: e.clientX, y: e.clientY, moved: 0 };
  });
  listen(window, 'pointermove', (e) => {
    if (e.pointerId === stick.id) {
      let dx = (e.clientX - stick.ox)/52, dy = (e.clientY - stick.oy)/52; const l = Math.hypot(dx, dy);
      if (l > 1) { dx /= l; dy /= l; }
      stick.x = dx; stick.y = dy; ui.knob.style.transform = `translate(${dx*46}px,${dy*46}px)`; ui.stick.classList.toggle('run', l > 1.15); stick.run = l > 1.15;
    } else if (e.pointerId === look.id) {
      turn(e.clientX - look.x, e.clientY - look.y, 0.0052); look.x = e.clientX; look.y = e.clientY;
    } else if (dragging && !locked() && e.pointerType === 'mouse') {
      const dx = e.clientX - dragging.x, dy = e.clientY - dragging.y; dragging.x = e.clientX; dragging.y = e.clientY; dragging.moved += Math.abs(dx) + Math.abs(dy);
      if (lockFailed) turn(-dx, -dy, 0.0040);
    }
  });
  const end = (e) => {
    if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; stick.run = false; ui.stick.classList.remove('on', 'run'); ui.knob.style.transform = ''; ui.stick.style.left = ui.stick.style.top = ui.stick.style.bottom = ''; }
    if (e.pointerId === look.id) look.id = null;
    if (e.pointerType === 'mouse') { if (dragging && lockFailed && dragging.moved < 4 && !blocked()) onInteract(); dragging = null; }
  };
  listen(window, 'pointerup', end); listen(window, 'pointercancel', end);
  listen(canvas, 'contextmenu', (e) => e.preventDefault());
  listen(canvas, 'touchstart', (e) => e.preventDefault(), { passive: false });
  for (const [a, fn] of [['use', () => onInteract()], ['light', () => toggleFlashlight()], ['crouch', () => { crouchToggle = !crouchToggle; }]]) {
    listen(ui.btn(a), 'pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (!blocked()) fn(); });
  }

  function toggleFlashlight(on = !P.flashlight) {
    if (P.flashlight === on) return;
    P.flashlight = on; events.emit('sound:play', { id: on ? 'flashlight_on' : 'flashlight_off', position: P.eye.clone() });
  }

  /* 숨기/앉기: 카메라를 정해진 자세로 옮긴다 */
  function enterPose(kind, { id, type, position, exitPosition, viewDirection }, limit) {
    if (pose) return false;
    const d = v1.copy(viewDirection || { x: 0, y: 0, z: -1 }).normalize();
    pose = {
      kind, id, limit, t: 0, leaving: false, from: camera.position.clone(), eye: new THREE.Vector3().copy(position), yaw0: Math.atan2(-d.x, -d.z), pitch0: Math.asin(THREE.MathUtils.clamp(d.y, -1, 1)),
      exit: new THREE.Vector3().copy(exitPosition || pos), back: null, light: P.flashlight,
    };
    // 바닥 좌표(y=0)만 준 경우에는 자세에 맞는 눈높이를 쓴다
    if (pose.eye.y < 0.1) pose.eye.y = kind === 'sit' ? 1.12 : type === 'bed' ? 0.22 : 1.45;
    vel.set(0, 0);
    // 짧은 쪽으로 돌아 시선을 맞춘다
    yaw = pose.yaw0 + THREE.MathUtils.euclideanModulo(yaw - pose.yaw0 + Math.PI, Math.PI*2) - Math.PI;
    if (kind === 'hide') { P.hidden = true; P.hideSpot = id; P.flashlight = false; events.emit('player:hide', { id }); }
    else P.sitting = true;
    return true;
  }
  function leavePose() {
    if (!pose || pose.leaving) return false;
    pose.leaving = true; pose.t = 0; pose.from = camera.position.clone();
    pos.set(pose.exit.x, 0, pose.exit.z); resolveCircle(pos, PLAYER.radius, world.boxes(), world.segments());
    if (pose.kind === 'hide') { P.hidden = false; P.hideSpot = null; P.flashlight = pose.light; events.emit('player:unhide', {}); }
    else P.sitting = false;
    return true;
  }

  function teleport(x, z, newYaw = yaw, newPitch = 0) {
    if (pose) { P.hidden = P.sitting = false; P.hideSpot = null; pose = null; }
    pos.set(x, 0, z); vel.set(0, 0); yaw = newYaw; pitch = newPitch; aimYaw.v = yaw; aimPitch.v = pitch;
    resolveCircle(pos, PLAYER.radius, world.boxes(), world.segments()); sync(0);
  }

  function axis() {
    let x = virtual.x + stick.x, z = virtual.z + stick.y;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1; if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) z += 1; if (keys.has('KeyW') || keys.has('ArrowUp')) z -= 1;
    const l = Math.hypot(x, z); return l > 1 ? [x/l, z/l] : [x, z];
  }

  function canStand() {
    const probe = v2.copy(pos); return !world.boxes().some((list) => list.some((b) => b.min.y < PLAYER.height && b.min.y >= PLAYER.crouchHeight - 0.02 && probe.x > b.min.x - PLAYER.radius*0.8 && probe.x < b.max.x + PLAYER.radius*0.8 && probe.z > b.min.z - PLAYER.radius*0.8 && probe.z < b.max.z + PLAYER.radius*0.8));
  }

  function update(dt) {
    clock += dt;
    if (!blocked()) {
      yaw += lookX; pitch = THREE.MathUtils.clamp(pitch + lookY, -1.42, 1.42);
      swayX = THREE.MathUtils.clamp(swayX + lookX*0.35, -0.10, 0.10); swayY = THREE.MathUtils.clamp(swayY + lookY*0.35, -0.08, 0.08);
    }
    lookX = lookY = 0; swayX *= Math.exp(-dt*9); swayY *= Math.exp(-dt*9);

    const [ix, iz] = blocked() || pose ? [0, 0] : axis();
    const wantCrouch = !pose && (crouchToggle || virtual.crouch || keys.has('ControlLeft'));
    if (wantCrouch) P.crouching = true; else if (P.crouching && (pose || canStand())) P.crouching = false;
    const run = !P.crouching && iz < 0.3 && (virtual.run || stick.run || keys.has('ShiftLeft') || keys.has('ShiftRight'));
    const speed = P.crouching ? PLAYER.crouch : run ? PLAYER.run : PLAYER.walk;
    const s = Math.sin(yaw), c = Math.cos(yaw);
    const tx = (ix*c + iz*s)*speed, tz = (-ix*s + iz*c)*speed, k = 1 - Math.exp(-dt*(ix || iz ? 9 : 13));
    vel.x += (tx - vel.x)*k; vel.y += (tz - vel.y)*k;

    if (pose) updatePose(dt); else {
      // 한 번에 반지름의 절반 이상 움직이지 않게 나눠서, 얇은 벽도 통과하지 못하게 한다
      const dist = vel.length()*dt, n = Math.max(1, Math.ceil(dist/(PLAYER.radius*0.45))), ox = pos.x, oz = pos.z;
      const top = P.crouching ? PLAYER.crouchHeight : PLAYER.height;
      for (let i = 0; i < n; i++) { pos.x += vel.x*dt/n; pos.z += vel.y*dt/n; resolveCircle(pos, PLAYER.radius, world.boxes(), world.segments(), { y1: top }); }
      const moved = Math.hypot(pos.x - ox, pos.z - oz), real = dt > 0 ? moved/dt : 0;
      P.moving = real > 0.12; P.running = run && real > PLAYER.walk;
      if (dt > 0 && real < vel.length()*0.6) vel.multiplyScalar(0.8); // 벽에 막히면 속도를 줄인다
      footsteps(moved, real, dt);
    }
    sync(dt);
  }

  function footsteps(moved, real, dt) {
    const len = P.running ? 1.02 : P.crouching ? 0.56 : 0.74;
    stride += moved; bobAmp += ((P.moving ? Math.min(1.25, real/PLAYER.walk) : 0) - bobAmp)*Math.min(1, dt*8); bob += moved/len*Math.PI;
    if (stride < len) return;
    stride = 0;
    const position = pos.clone();
    events.emit('sound:play', { id: `step_${floorOf(P.room)}${P.running ? '_run' : P.crouching ? '_soft' : ''}`, position });
    events.emit('player:noise', { position, level: P.running ? 0.9 : P.crouching ? 0.12 : 0.38 });
  }

  function updatePose(dt) {
    P.moving = P.running = false; pose.t = Math.min(1, pose.t + dt/0.75);
    if (pose.leaving && pose.t >= 1) { pose = null; return; }
    if (!pose.leaving) { // 좁은 곳에서는 시야가 제한된다
      const [ly, lp] = pose.limit, ease = Math.min(1, dt*7);
      const dy = yaw - pose.yaw0; if (Math.abs(dy) > ly) yaw += (Math.sign(dy)*ly - dy)*ease;
      const dp = pitch - pose.pitch0; if (Math.abs(dp) > lp) pitch += (Math.sign(dp)*lp - dp)*ease;
    }
  }

  function sync(dt) {
    const target = P.crouching ? PLAYER.crouchEye : PLAYER.eye;
    eye += (target - eye)*(dt ? 1 - Math.exp(-dt*10) : 1);
    const amp = state.settings.headBob ? bobAmp : 0;
    const by = Math.abs(Math.sin(bob))*0.030*amp - 0.012*amp, bx = Math.sin(bob)*0.012*amp, breathe = Math.sin(clock*1.35)*0.0035;
    lean += ((-vel.x*Math.cos(yaw) + vel.y*Math.sin(yaw))*0.004 - lean)*Math.min(1, dt*6);
    camera.rotation.order = 'YXZ';
    camera.rotation.set(pitch + breathe*0.35, yaw, lean + Math.sin(bob)*0.0022*amp);
    camera.position.set(pos.x + bx*Math.cos(yaw), eye + by + breathe, pos.z - bx*Math.sin(yaw));
    if (pose) {
      const t = pose.t*pose.t*(3 - 2*pose.t);
      if (pose.leaving) camera.position.lerpVectors(pose.from, v1.copy(camera.position), t);
      else camera.position.lerpVectors(pose.from, v1.copy(pose.eye).setY(pose.eye.y + breathe), t);
    }
    camera.updateMatrixWorld(true);
    P.yaw = yaw; P.pitch = pitch; P.eye.copy(camera.position); camera.getWorldDirection(P.forward);
    updateLight(dt);
  }

  function updateLight(dt) {
    const k = dt ? 1 - Math.exp(-dt*13) : 1;
    aimYaw.v += (yaw - aimYaw.v)*k; aimPitch.v += (pitch - aimPitch.v)*k;
    const amp = state.settings.headBob ? bobAmp : 0;
    // 카메라 기준 손 위치 (화면 오른쪽 아래). 세로 화면에서는 안쪽으로 당긴다
    const halfW = Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*camera.aspect;
    const hx = Math.min(0.205, halfW*0.32), hy = -0.225 - (P.flashlight ? 0 : 0.05), hz = -0.36;
    const mx = swayX*0.5 + Math.sin(bob)*0.006*amp, my = -swayY*0.4 - Math.abs(Math.cos(bob))*0.007*amp + Math.sin(clock*1.35)*0.0016;
    hand.root.visible = !pose || pose.leaving; hand.glow.visible = P.flashlight; hand.glow.material.opacity = 0.16*flicker;
    hand.root.position.set(hx + mx, hy + my, hz).multiplyScalar(HAND_SCALE);
    hand.root.rotation.set(0.34 - swayY*0.6, 0.62 + swayX*0.8, -0.16);
    // 순간적인 접촉 불량
    if (Math.random() < dt*0.05) flicker = 0.35; flicker += (1 - flicker)*Math.min(1, dt*14);
    const on = P.flashlight ? flicker : 0;
    beam.intensity = FLASH.intensity*on; beam.userData.haze = on; beam.shadow.autoUpdate = on > 0.001; // 꺼진 손전등의 그림자는 그리지 않는다
    e1.set(aimPitch.v, aimYaw.v, 0); q1.setFromEuler(e1); aim.set(0, -0.075, -1).normalize().applyQuaternion(q1); // 손에 들고 있어 살짝 아래를 비춘다
    v1.set(hx*0.75 + mx, hy*0.75 + my, -0.20).applyMatrix4(camera.matrixWorld);
    // 벽에 바짝 붙으면 광원이 벽에 닿아 빛 경계가 깨지므로 몸쪽으로 당긴다
    const reach = v2.copy(v1).sub(camera.position).length(); v2.multiplyScalar(1/reach);
    const room = Math.min(raycastBoxes(camera.position, v2, 1, world.boxes()), raycastSegments(camera.position, v2, 1, world.segments()));
    v1.copy(camera.position).addScaledVector(v2, reach*THREE.MathUtils.clamp((room - 0.24)/0.40, 0, 1));
    beam.position.copy(v1); beam.target.position.copy(camera.position).addScaledVector(aim, 5.2);
    beam.updateMatrixWorld(); beam.target.updateMatrixWorld();
    // 빛이 닿은 곳 앞에 약한 점광원
    let d = Math.min(raycastBoxes(camera.position, aim, 6, world.boxes()), raycastSegments(camera.position, aim, 6, world.segments()));
    if (aim.y < -0.01) d = Math.min(d, -camera.position.y/aim.y); if (aim.y > 0.01) d = Math.min(d, (2.4 - camera.position.y)/aim.y);
    d = Math.min(d, 6);
    // 벽에 가까이 서면 눈이 적응한 것처럼 빛을 줄여 하얗게 타지 않게 한다
    const want = THREE.MathUtils.clamp(Math.pow(d/5.0, 0.95), 0.10, 1.18); adapt += (want - adapt)*(dt ? 1 - Math.exp(-dt*6) : 1); beam.intensity *= adapt;
    v2.copy(camera.position).addScaledVector(aim, Math.max(0.25, d - 0.45));
    bounce.position.lerp(v2, dt ? 1 - Math.exp(-dt*10) : 1); bounce.intensity = FLASH.bounce*on*THREE.MathUtils.clamp(2.2/(0.7 + d), 0.35, 1.6)*adapt;
  }

  return {
    position: pos, beam, bounce, ui, virtual, hand: hand.root, flash: FLASH,
    get eyeHeight() { return eye; },
    get yaw() { return yaw; }, set yaw(v) { yaw = v; }, get pitch() { return pitch; }, set pitch(v) { pitch = v; },
    get frozen() { return frozen; }, set frozen(v) { frozen = !!v; keys.clear(); releaseTouch(); },
    get pose() { return pose && !pose.leaving ? pose.kind : null; },
    get busy() { return !!pose && (pose.leaving || pose.t < 1); },
    get touch() { return isTouch; },
    onInteract(fn) { onInteract = fn; },
    hide: (spot) => enterPose('hide', spot, spot.type === 'bed' ? [0.75, 0.25] : [0.55, 0.40]),
    sit: (spot) => enterPose('sit', spot, [1.5, 0.75]),
    leavePose, teleport, toggleFlashlight, requestLook, update,
    releaseInput() { keys.clear(); releaseTouch(); lookX = lookY = 0; if (locked()) document.exitPointerLock(); },
    dispose() {
      off.forEach((f) => f()); hand.dispose(); ui.dispose(); beam.map.dispose(); beam.shadow.dispose();
      scene.remove(beam, beam.target, bounce); if (locked()) document.exitPointerLock();
    },
  };
}
