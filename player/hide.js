// 옷장과 침대 밑에 숨었을 때의 시점과 느낌. 들어가고 나오는 카메라 이동은 엔진이 방 모듈의 hideSpots 로 처리하고,
// 여기서는 밖을 바라보게 고개를 맞추고, 어둠에 눈이 익는 것과 문틈으로 드는 희미한 빛, 숨소리를 더한다.
import * as THREE from 'three';
import { screenFx } from '../ghost/scares.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (t) => t*t*(3 - 2*t);

export function createSystem(ctx, engine) {
  const { events, state } = ctx, { player } = engine, P = state.player, fx = screenFx(engine);
  // 문살 가장자리와 옷에 닿는 차가운 빛, 안쪽을 겨우 알아볼 만한 빛
  const group = new THREE.Group(), rim = new THREE.PointLight(0xccd6da, 0, 7, 1.8), inner = new THREE.PointLight(0xd2cfc6, 0, 6, 1.6); group.add(rim, inner);
  engine.registerRoom({ id: 'hide_fx', virtual: true, group, lights: [rim, inner] }); // 조명을 켜기 위한 이름뿐인 방
  let spot = null, t = 0, inside = 0, clock = 0, breath = 0, outT = 1, tint = new THREE.Vector3(1, 1, 1);
  const spots = () => [...engine.rooms.values()].flatMap((r) => r.hideSpots), sound = (id, p) => events.emit('sound:play', { id, position: p.clone() });

  const stops = [
    events.on('player:hide', ({ id }) => {
      spot = spots().find((s) => s.id === id) || null; t = 0; if (!spot) return; sound(spot.type === 'bed' ? 'bed_in' : 'wardrobe_in', spot.position);
      const f = new THREE.Vector3().copy(spot.viewDirection).setY(0).normalize(), side = new THREE.Vector3(-f.z, 0, f.x), bed = spot.type === 'bed';
      rim.position.copy(spot.position).addScaledVector(f, bed ? 0.9 : 1.05).addScaledVector(side, bed ? 0.4 : 0.10); rim.position.y = bed ? 0.7 : 1.95; inner.position.copy(spot.position).addScaledVector(f, bed ? -0.02 : 0.33); inner.position.y += bed ? -0.05 : 0.20; // 옷의 앞면이 아니라 문살 쪽 가장자리를 스치게
    }),
    events.on('player:unhide', () => { if (spot) sound(spot.type === 'bed' ? 'bed_out' : 'wardrobe_out', spot.position); spot = null; outT = 0; }),
  ];

  function update(dt) {
    if (state.uiOpen) { fx.set('hide', fx.last || null); return; }
    clock += dt; const hidden = P.hidden && spot; t += dt; outT += dt; inside += ((hidden ? 1 : 0) - inside)*(1 - Math.exp(-dt*(hidden ? 1.6 : 5)));
    if (hidden && t < 0.95) { // 들어가는 동안 문틈을 바라보게 고개를 맞춘다
      const d = spot.viewDirection, l = Math.hypot(d.x, d.y, d.z) || 1, yaw = Math.atan2(-d.x, -d.z), pitch = Math.asin(clamp(d.y/l, -1, 1)), k = 1 - Math.exp(-dt*7);
      player.yaw += Math.atan2(Math.sin(yaw - player.yaw), Math.cos(yaw - player.yaw))*k; player.pitch += (pitch - player.pitch)*k;
    }
    const g = engine.ghost, near = g && g.opacity > 0.2 ? clamp(1 - (g.distance - 0.8)/4.5) : 0, bed = spot?.type === 'bed';
    if (hidden) { breath -= dt; if (breath <= 0) { breath = near > 0.35 ? 1.9 : 3.4; sound(near > 0.35 ? 'breath_held' : 'breath', P.eye); } } else breath = 1.2;
    // 문살을 지나는 순간은 어둡게 가린다
    const pass = hidden ? Math.sin(Math.PI*ease(clamp(t/0.75)))*0.92 : outT < 0.75 ? Math.sin(Math.PI*ease(clamp(outT/0.75)))*0.80 : 0;
    rim.intensity = (bed ? 0.13 : 0.95)*inside; inner.intensity = (bed ? 0.030 : 0.165)*inside*(1 + 0.05*Math.sin(clock*1.3));
    engine.setWiden(!bed && inside > 0.004 ? 9*inside : 0); // 코앞의 문살과 양옆의 옷이 함께 보이게 넓게 본다
    if (inside > 0.01 || pass > 0) {
      tint.set(1 - 0.155*inside, 1, 1 + 0.150*inside);
      const v = { tint, saturation: -0.12*inside, exposure: 1 - (bed ? -0.12 : 0.14)*inside, vignette: 0.10*inside + 0.20*near*inside, fade: pass }; fx.last = v; fx.set('hide', v);
    } else { fx.last = null; fx.set('hide', null); }
  }
  return { id: 'hide', update, setLoop() { spot = null; inside = 0; outT = 1; fx.last = null; fx.set('hide', null); rim.intensity = inner.intensity = 0; engine.setWiden(0); }, dispose() { stops.forEach((s) => s()); fx.set('hide', null); engine.unregisterRoom('hide_fx'); } };
}
