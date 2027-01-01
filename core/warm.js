// 처음 보는 순간 멈추지 않게 하는 준비. 로딩 화면과 회차가 바뀌는 검은 화면에서 부른다.
// 1) 모든 방의 셰이더를 만들고 2) 텍스처를 올리고 3) 집 전체를 위에서 아주 작게 한 번 그려 도형까지 올린 뒤
// 4) 지난 회차에만 쓰던 것을 내린다.
import * as THREE from 'three';

const pause = () => new Promise((r) => setTimeout(r));

export function createWarmer(renderer, scene, { target, whole, isRoom = () => false, mirrors = () => [], soon = () => [] }) {
  const above = new THREE.PerspectiveCamera(82, 1, 0.1, 60); above.position.set(2.2, 15, -8.2); above.rotation.x = -Math.PI/2; above.updateMatrixWorld();
  const front = new THREE.PerspectiveCamera(60, 1, 0.1, 20); // 거울 앞. 거울은 앞에서 볼 때만 비친 모습을 그린다
  // 합쳐져 숨은 원본(layers 0)과 방 안에 숨겨 둔 물체(대부분 다른 회차의 것)는 뺀다. 다음 회차의 것은 그 회차를 여는 검은 화면에서 준비한다
  const drawables = () => { const out = []; (function walk(o, home) { if (home && !o.visible) return; if ((o.isMesh || o.isPoints || o.isLine || o.isSprite) && o.layers.mask && o.material) out.push(o); for (const c of o.children) walk(c, home || isRoom(o)); })(scene, false); return out; };
  const listOf = (o) => (Array.isArray(o.material) ? o.material : [o.material]);

  function texturesOf(objects) {
    const found = new Set(), seen = new Set(), take = (v) => { if (Array.isArray(v)) v.forEach(take); else if (v?.isTexture && !v.isRenderTargetTexture && v.version > 0 && v.image) found.add(v); };
    for (const o of objects) for (const m of listOf(o)) { if (seen.has(m)) continue; seen.add(m); Object.values(m).forEach(take); for (const u of Object.values(renderer.properties.get(m).uniforms ?? {})) take(u?.value); }
    return found;
  }

  // 지금은 숨어 있지만 이번 회차에 나타날 것(soon)을 잠깐 켜 놓고 한다
  function shown(fn) { const list = soon().filter((o) => !o.visible); list.forEach((o) => { o.visible = true; }); try { return fn(); } finally { list.forEach((o) => { o.visible = false; }); } }

  // 지난 회차에는 썼지만 이번 회차에는 쓰지 않는 도형, 그림, 재질을 GPU 에서 내린다. 원본은 남아 있어 다시 쓰이면 저절로 올라간다
  let used = new Set();
  function release(objects) {
    const now = new Set(texturesOf(objects)); for (const o of objects) { now.add(o.geometry); for (const m of listOf(o)) now.add(m); }
    let freed = 0; for (const x of used) if (x && !now.has(x)) { x.dispose?.(); freed++; } used = now; return freed;
  }

  // 그리라고 시킨 것이 GPU 에서 정말 끝날 때까지 기다린다. 기다리지 않으면 밀린 일이 첫 화면을 멈춘다
  async function finished() {
    const gl = renderer.getContext(), sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); const t0 = performance.now();
    while (sync && !gl.isContextLost() && gl.getSyncParameter(sync, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - t0 < 60000) await new Promise((r) => setTimeout(r, 8));
    gl.deleteSync(sync);
  }

  return async function warm(camera, onProgress = () => {}) {
    const objects = shown(drawables), before = renderer.getRenderTarget(); let compiled;
    try { renderer.setRenderTarget(target()); compiled = renderer.compileAsync({ traverse: (fn) => objects.forEach(fn), traverseVisible() {} }, camera, scene); } finally { renderer.setRenderTarget(before); }
    await compiled; onProgress(0.6);
    let n = 0, t0 = performance.now(); const textures = texturesOf(objects);
    for (const t of textures) { renderer.initTexture(t); n++; if (performance.now() - t0 > 24) { onProgress(0.6 + 0.3*n/textures.size); await pause(); t0 = performance.now(); } }
    above.layers.mask = front.layers.mask = camera.layers.mask;
    const T = target(), keep = T.viewport.clone(), cut = T.scissor.clone(), test = T.scissorTest, now = renderer.getRenderTarget();
    T.viewport.set(0, 0, 64, 64); T.scissor.set(0, 0, 64, 64); T.scissorTest = true;
    const culled = objects.filter((o) => o.frustumCulled); culled.forEach((o) => { o.frustumCulled = false; }); // 그림자 조명의 시야 밖이라도 그려 본다
    try { shown(() => whole(() => {
      renderer.setRenderTarget(T); renderer.clear(); renderer.render(scene, above);
      for (const { from, to } of mirrors()) { front.position.set(...from); front.lookAt(...to); front.updateMatrixWorld(); renderer.clear(); renderer.render(scene, front); }
    })); } finally { culled.forEach((o) => { o.frustumCulled = true; }); T.viewport.copy(keep); T.scissor.copy(cut); T.scissorTest = test; renderer.setRenderTarget(now); }
    release(objects); await finished(); onProgress(1);
  };
}
