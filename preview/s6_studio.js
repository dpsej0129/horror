// 목표 이미지 13~16 과 같은 구도로 보는 자리. 13, 14 는 집 밖에 둔 회색 배경, 15 는 복도, 16 은 현관에서 본다. 게임에는 쓰이지 않는다.
import * as THREE from 'three';
import { createGhostBody } from '../ghost/model.js';

const FAR = 48; // 집에서 멀리 떨어진 곳
export function createStudio(engine) {
  const { scene, camera, state, player } = engine, rig = new THREE.Group(); rig.position.set(FAR, 0, FAR); rig.visible = false; let shot = null, bodies = null, lights = null, keep = null, detail = { low: 0, medium: 1, high: 2 }[engine.quality] ?? 1;
  const at = new THREE.Vector3();
  // 플레이어 다음, 귀신 앞에서 카메라를 옮긴다. 귀신은 옮긴 카메라에 맞춰 합성된다
  const system = () => ({ id: 'studio', update(dt) {
    if (!shot) return; const s = shot; s.tick?.(dt); camera.position.set(...s.eye); camera.up.set(0, 1, 0); camera.lookAt(at.set(...s.look)); if (keep.fov === null) keep.fov = camera.fov; camera.fov = s.fov; camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    if (s.studio) { const e = at.set(...s.eye).distanceTo(rig.position); for (const b of bodies) if (b.root.visible) { b.pose.update(dt, 0); b.shared.uPixel.value.set(0.62/(camera.projectionMatrix.elements[5]*0.5*(engine.postfx.target?.height || 720)), e); } }
  } });
  let make = createGhostBody; // 고친 모델을 새로 고침 없이 갈아 끼울 때 use(createGhostBody) 를 부른다
  function build() {
    if (bodies) return; const back = new THREE.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0, fog: false, vertexColors: true });
    const pts = []; for (let k = 0; k <= 20; k++) { const a = k/20*Math.PI/2; pts.push([-3 - Math.sin(a)*2.0, 2.0 - Math.cos(a)*2.0]); } const line = [[6, 0], ...pts, [-5, 8]], pos = [], idx = [], tone = []; line.forEach(([z, y], k) => { pos.push(-14, y, z, 14, y, z); const c = y < 0.02 ? 2.1 : y < 1 ? 1.5 : 1; tone.push(c, c, c, c, c, c); if (k) idx.push(k*2 - 2, k*2 - 1, k*2, k*2, k*2 - 1, k*2 + 1); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); g.setIndex(idx); g.computeVertexNormals(); const wall = new THREE.Mesh(g, back); rig.add(wall); rig.userData.wall = wall;
    bodies = [0, 1, 2].map((k) => { const b = make({ detail, layer: 0 }); b.finish(); b.shared.uDim.value = 1; b.shared.uFeet.value = 1; b.setGlow(0xffffff, 0.02); b.root.position.set((k - 1)*1.0, 0, 0); b.root.rotation.y = [0, -Math.PI/2, Math.PI][k]; rig.add(b.root, b.aura.group); return b; });
    const L = (color, k, x, y, z) => { const l = new THREE.DirectionalLight(color, k); l.position.set(x, y, z); l.target.position.set(0, 0.9, 0); rig.add(l, l.target); return l; };
    lights = [L(0xfafaff, 0, -2.2, 3.6, 3.4), L(0xdce4f4, 0, 3.2, 1.8, 2.4), L(0xe4eaf6, 0, 0.5, 3.0, -4)]; const K = lights[0]; K.castShadow = true; K.shadow.mapSize.set(2048, 2048); Object.assign(K.shadow.camera, { left: -2.4, right: 2.4, top: 2.2, bottom: -2.2, near: 0.5, far: 12 }); K.shadow.bias = -0.0016; K.shadow.normalBias = 0.012; K.shadow.radius = 5; wall.receiveShadow = true; for (const b of bodies) b.root.traverse((m) => { if (m.isMesh) { m.castShadow = m.visible; m.receiveShadow = true; } }); scene.add(rig);
  }
  const show = (s) => { if (!keep) keep = { fov: null, light: state.player.flashlight, aberration: engine.postfx.params.aberration }; engine.postfx.params.aberration = s.studio ? 0 : keep.aberration; shot = s; rig.visible = !!s.studio; };
  const studio = (o) => { build(); player.toggleFlashlight(false); rig.userData.wall.material.color.setRGB(...o.wall); lights.forEach((l, k) => { l.intensity = o.lights[k]; l.position.set(...o.from[k]); }); bodies.forEach((b, k) => { b.root.visible = b.aura.group.visible = k < o.count; b.root.position.x = o.count === 1 ? 0 : (k - 1)*0.955; b.pose.snap({ spread: 1, headTilt: 0, headPitch: 0.02, stir: 0.05, gait: 0, ...o.pose }); b.aura.mist.visible = !!o.mist; b.aura.sync(1, o.mist || 0); b.aura.mist.material.uniforms.uTint.value.setScalar(0.17); }); };
  return {
    use(create) { make = create; bodies?.forEach((b) => b.dispose()); lights?.forEach((l) => l.dispose()); bodies = lights = null; rig.clear(); }, system, rig, get bodies() { return bodies; }, get shot() { return shot; }, show,
    clear() { if (!shot) return; shot = null; rig.visible = false; lights?.forEach((l) => { l.intensity = 0; }); if (keep.fov) { camera.fov = keep.fov; camera.updateProjectionMatrix(); } engine.postfx.params.aberration = keep.aberration; if (keep.light) player.toggleFlashlight(true); keep = null; },
    full() { studio({ count: 3, wall: [0.062, 0.064, 0.068], mist: 1.0, lights: [3.0, 0.75, 1.5], from: [[-1.2, 4.0, 3.7], [3.0, 1.6, 3.0], [0.4, 2.6, -4]] }); show({ studio: true, eye: [FAR, 0.95, FAR + 6.2], look: [FAR, 0.842, FAR], fov: 16.6 }); },
    face() { studio({ count: 1, wall: [0.006, 0.010, 0.016], lights: [2.0, 0.35, 0.9], from: [[-1.9, 2.9, 2.6], [3.4, 1.4, 1.6], [2.6, 2.4, -2.6]], pose: { spread: 0.4, headPitch: 0 } }); show({ studio: true, eye: [FAR, 1.500, FAR + 0.74], look: [FAR, 1.468, FAR], fov: 22.0 }); },
  };
}
