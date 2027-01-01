// 추리 보드, 물건 돌려 보기, 기억 장면이 함께 쓰는 작은 3D 무대.
// 게임 본체와 다른 WebGL 캔버스 하나를 필요할 때 만들어 돌려 쓴다. 외부 이미지는 쓰지 않는다.
import { NOISE, SURFACES } from './surfaces.js';

const stages = new WeakMap();

// 결과는 무대 하나. WebGL 을 쓸 수 없으면 ok 가 false 이고, 화면들은 글과 버튼만으로 진행된다.
export function getStage(K) {
  if (stages.has(K)) return stages.get(K);
  const s = createStage(K); stages.set(K, s); return s;
}

function createStage(K) {
  const { THREE } = K.ctx;
  const canvas = document.createElement('canvas');
  Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', touchAction: 'none' });
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x050402, 1);
  } catch (err) { console.warn('[ui] 3D 화면을 만들지 못해 글로만 보여 줍니다', err); }

  const low = () => K.ctx.quality === 'low';
  const baked = new Map(), stack = [];
  let raf = 0, last = 0, time = 0, dirty = true, worldPaused = false, width = 0, height = 0;

  /* 표면 굽기: surfaces.js 의 GLSL 로 색(+높이)과 노멀 맵을 만든다 */
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), bakeScene = new THREE.Scene();
  quad.frustumCulled = false; bakeScene.add(quad);
  function pass(target, fragmentShader, uniforms) {
    const m = new THREE.ShaderMaterial({ uniforms, fragmentShader, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', depthTest: false, depthWrite: false });
    quad.material = m; const before = renderer.getRenderTarget();
    renderer.setRenderTarget(target); renderer.render(bakeScene, flat); renderer.setRenderTarget(before); m.dispose();
  }
  function surface(name, { size = [1, 1], px = 512, bump = 1, seed = 0 } = {}) {
    const key = `${name}|${size}|${px}|${bump}|${seed}`; if (baked.has(key)) return baked.get(key);
    const scale = low() ? 0.5 : 1, w = Math.round(px*scale), h = Math.round(px*scale*size[1]/size[0]);
    const opt = (type) => ({ type, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, depthBuffer: false });
    const color = new THREE.WebGLRenderTarget(w, h, opt(THREE.HalfFloatType)), normal = new THREE.WebGLRenderTarget(w, h, opt(THREE.UnsignedByteType));
    pass(color, `${NOISE}\nvarying vec2 vUv; uniform vec2 uSize; uniform float uSeed;\n${SURFACES[name]}\nvoid main(){ vec4 s = surface(vUv*uSize, uSeed); gl_FragColor = vec4(pow(clamp(s.rgb, 0.0, 1.0), vec3(2.2)), s.a); }`, { uSize: { value: new THREE.Vector2(...size) }, uSeed: { value: seed } });
    pass(normal, `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uTexel, uSlope;
      void main(){ float l = texture2D(tMap, vUv - vec2(uTexel.x, 0.0)).a, r = texture2D(tMap, vUv + vec2(uTexel.x, 0.0)).a, d = texture2D(tMap, vUv - vec2(0.0, uTexel.y)).a, u = texture2D(tMap, vUv + vec2(0.0, uTexel.y)).a;
        gl_FragColor = vec4(normalize(vec3((l - r)*uSlope.x, (d - u)*uSlope.y, 1.0))*0.5 + 0.5, 1.0); }`,
    { tMap: { value: color.texture }, uTexel: { value: new THREE.Vector2(1/w, 1/h) }, uSlope: { value: new THREE.Vector2(w/size[0], h/size[1]).multiplyScalar(0.004*bump) } });
    const out = { map: color.texture, normalMap: normal.texture, targets: [color, normal] };
    baked.set(key, out); return out;
  }
  const material = (name, opt = {}, props = {}) => { const { map, normalMap } = surface(name, opt); return new THREE.MeshStandardMaterial({ map, normalMap, roughness: 0.9, ...props }); };

  // 여기서 그리는 물건은 집 안에 있지 않다. 집의 구운 빛(core/lightbake.js)이 섞이지 않게 재질마다 표시한다
  const apart = (m) => { if (m.isMeshStandardMaterial && !('HOME_OFF' in m.defines)) { m.defines = { ...m.defines, HOME_OFF: '' }; m.needsUpdate = true; } };
  const draw = (scene, camera) => { scene.traverse(({ material: m }) => { if (Array.isArray(m)) m.forEach(apart); else if (m) apart(m); }); renderer.render(scene, camera); };

  /* 화면에 붙이기. view = { scene, camera, resize(w, h), frame(dt, time) → 다시 그릴지, opaque } */
  function fit(force) {
    const top = stack.at(-1); if (!top || !renderer) return;
    const w = Math.max(1, top.el.clientWidth), h = Math.max(1, top.el.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((low() ? 0.9e6 : 2.4e6)/(w*h))), pw = Math.round(w*dpr), ph = Math.round(h*dpr);
    if (force || pw !== width || ph !== height) { width = pw; height = ph; renderer.setPixelRatio(1); renderer.setSize(pw, ph, false); top.view.resize?.(w, h, dpr); dirty = true; }
  }
  // 화면을 다 덮는 동안에는 뒤의 게임 화면을 그리지 않는다. 진행(step)만 이어 간다.
  function pauseWorld(on) {
    const e = K.engine; if (!e?.stop || !e.step) return;
    if (on && !worldPaused && e.running) { worldPaused = true; e.stop(); } else if (!on && worldPaused) { worldPaused = false; e.start(); }
  }
  function loop(now) {
    raf = requestAnimationFrame(loop); if (document.hidden) { last = 0; return; }
    const dt = Math.min(0.05, last ? (now - last)/1000 : 1/60); last = now; time += dt;
    if (worldPaused) K.engine.step(dt);
    const top = stack.at(-1); if (!top) return;
    fit();
    if (top.view.frame?.(dt, time)) dirty = true;
    if (dirty && renderer) { dirty = false; draw(top.view.scene, top.view.camera); }
  }
  const ro = new ResizeObserver(() => { dirty = true; });

  const stage = {
    THREE, canvas, get ok() { return !!renderer && !renderer.getContext().isContextLost(); }, get low() { return low(); },
    renderer, surface, material,
    mount(el, view) {
      const m = { el, view }; stack.push(m); el.prepend(canvas); ro.observe(el);
      pauseWorld(stack.some((s) => s.view.opaque));
      fit(true); if (renderer) renderer.shadowMap.needsUpdate = true;
      if (!raf) { last = 0; raf = requestAnimationFrame(loop); }
      return () => {
        const k = stack.indexOf(m); if (k < 0) return; stack.splice(k, 1); ro.unobserve(el);
        const top = stack.at(-1);
        if (top) { top.el.prepend(canvas); fit(true); if (renderer) renderer.shadowMap.needsUpdate = true; } else { cancelAnimationFrame(raf); raf = 0; }
        pauseWorld(stack.some((s) => s.view.opaque));
      };
    },
    invalidate(shadows = false) { dirty = true; if (shadows && renderer) renderer.shadowMap.needsUpdate = true; },

    // 장면을 작게 찍어 사진 재질로 쓴다. blur 만큼 흐리게 만든다.
    snapshot(scene, camera, w, h, { blur = 0, exposure = 1 } = {}) {
      const out = document.createElement('canvas'); out.width = w; out.height = h; const g = out.getContext('2d');
      if (!renderer) { g.fillStyle = '#2a2015'; g.fillRect(0, 0, w, h); return out; }
      camera.aspect = w/h; camera.updateProjectionMatrix();
      const e = renderer.toneMappingExposure; renderer.toneMappingExposure = exposure;
      renderer.setPixelRatio(1); renderer.setSize(w, h, false); renderer.shadowMap.needsUpdate = true; draw(scene, camera);
      if (blur > 1) { const s = document.createElement('canvas'); s.width = Math.max(2, Math.round(w/blur)); s.height = Math.max(2, Math.round(h/blur)); const q = s.getContext('2d'); q.imageSmoothingQuality = 'high'; q.drawImage(renderer.domElement, 0, 0, s.width, s.height); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, w, h); } else g.drawImage(renderer.domElement, 0, 0, w, h);
      renderer.toneMappingExposure = e; width = height = 0; fit(true); renderer.shadowMap.needsUpdate = true;
      return out;
    },
    texture(source) { const t = new THREE.CanvasTexture(source); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; },
    dispose() {
      cancelAnimationFrame(raf); raf = 0; stack.length = 0; pauseWorld(false); ro.disconnect();
      baked.forEach((b) => b.targets.forEach((t) => t.dispose())); baked.clear(); quad.geometry.dispose(); renderer?.dispose(); canvas.remove(); stages.delete(K);
    },
  };
  // 그래픽 연결이 끊겼다 돌아오면 구운 표면을 다시 만들어야 한다. 열려 있던 화면은 각자 다시 짓는다.
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); stage.lost?.(); });
  canvas.addEventListener('webglcontextrestored', () => { baked.clear(); stage.restored?.(); dirty = true; });
  return stage;
}

/* ------------------------------------------------------------------ 캔버스로 그리는 종이와 사진 */

export function rng(seed) { let s = seed*2654435761 >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s/4294967296; }; }

export function canvas2d(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }

// 구겨지고 얼룩진 종이 바탕
export function paint(g, w, h, seed, { base = '#cbb88e', stain = '#7a5a2c', wear = 1 } = {}) {
  const r = rng(seed); g.fillStyle = base; g.fillRect(0, 0, w, h);
  // 얼룩: 크기가 다른 작은 그림 세 장을 크게 늘려 겹친다
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; const c = parseInt(stain.slice(1), 16);
  for (const [cells, amount] of [[4, 62], [11, 40], [46, 26]]) {
    const [n, q] = canvas2d(cells, Math.max(3, Math.round(cells*h/w))), d = q.createImageData(n.width, n.height);
    for (let i = 0; i < d.data.length; i += 4) { d.data[i] = c >> 16; d.data[i + 1] = c >> 8 & 255; d.data[i + 2] = c & 255; d.data[i + 3] = r()*amount*wear; }
    q.putImageData(d, 0, 0); g.drawImage(n, -w*0.1, -h*0.1, w*1.2, h*1.2);
  }
  for (let k = 0; k < 5*wear; k++) { // 접힌 자국
    const x = r()*w, y = r()*h, a = r()*6.3, l = (0.2 + r()*0.6)*w; g.lineWidth = Math.max(1, w*0.004);
    g.strokeStyle = 'rgba(60,42,18,.16)'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a)*l, y + Math.sin(a)*l); g.stroke();
    g.strokeStyle = 'rgba(255,246,220,.16)'; g.beginPath(); g.moveTo(x + 1.5, y + 1.5); g.lineTo(x + Math.cos(a)*l + 1.5, y + Math.sin(a)*l + 1.5); g.stroke();
  }
  for (let k = 0; k < w*0.5; k++) { g.fillStyle = r() < 0.5 ? 'rgba(66,44,18,.13)' : 'rgba(255,244,214,.10)'; g.fillRect(r()*w, r()*h, 1 + r()*2, 1 + r()*2); }
  const e = g.createLinearGradient(0, 0, 0, h); e.addColorStop(0, 'rgba(60,38,14,.22)'); e.addColorStop(0.07, 'rgba(60,38,14,0)'); e.addColorStop(0.9, 'rgba(60,38,14,0)'); e.addColorStop(1, 'rgba(60,38,14,.30)'); g.fillStyle = e; g.fillRect(0, 0, w, h);
}
