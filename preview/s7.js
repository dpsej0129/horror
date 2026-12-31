// 세션 7 미리보기: 모든 방과 귀신을 합친 상태에서 목표 이미지 12장을 같은 시점으로 비교한다.
// 주소: ?view=01 (01~12), ?quality=low|medium|high, ?clean (도구 숨기기), ?manual (저절로 그리지 않음)
import { createEngine } from '../core/engine.js';
import { loadModules } from '../core/boot.js';
import { runWalkCheck } from '../core/walkcheck.js';

const $ = (s) => document.querySelector(s), query = new URLSearchParams(location.search), deg = Math.PI/180;

// 목표 이미지와 같은 카메라. 각 담당 세션이 이미지에서 되짚어 구한 값이다.
// at 카메라 위치, foot 플레이어가 서는 곳(방 판정과 조명 배분), door 열어 둘 문
export const VIEWS = {
  '01': { name: '거실', loop: 1, room: 'living', at: [2.27, 1.32, -0.02], foot: [2.27, -0.3], yaw: 0.175, pitch: -0.110, fov: 70 },
  '02': { name: '거실 (마지막)', loop: 5, room: 'living', at: [3.27, 1.20, 16.0], yaw: 0, pitch: -0.0447, fov: 48 },
  '03': { name: '현관', loop: 1, room: 'entry', at: [3.55, 1.60, -12.25], yaw: 0.14, pitch: -0.225, fov: 60 },
  '04': { name: '복도', loop: 1, room: 'hall', at: [3.3, 1.45, -4.85], yaw: 0, pitch: -0.085, fov: 60, flash: true, figure: true },
  '05': { name: '주방', loop: 1, room: 'kitchen', at: [-0.26, 1.40, -1.65], foot: [-0.6, -2.0], yaw: 106*deg, pitch: -15*deg, fov: 69 },
  '06': { name: '주인공의 방', loop: 1, room: 'jihun', at: [2.459, 1.22, -8.102], yaw: 1.691, pitch: -0.163, fov: 66 },
  '07': { name: '서연의 방', loop: 1, room: 'seoyeon', at: [3.77, 1.51, -11.6], yaw: -1.266, pitch: -0.177, fov: 52.2, door: 'door_seoyeon', eyeRoom: 'hall' },
  '08': { name: '도현의 방', loop: 1, room: 'dohyun', at: [3.561, 1.483, -12.768], yaw: 1.715, pitch: -0.254, fov: 56.68, flash: true, door: 'door_dohyun', eyeRoom: 'hall' },
  '09': { name: '욕실', loop: 1, room: 'bath', at: [4.265, 1.261, -6.63], foot: [4.5, -6.6], yaw: -41.74*deg, pitch: -13.23*deg, roll: 0.38*deg, fov: 80, door: 'door_bath' },
  '10': { name: '옷장 안', loop: 3, room: 'jihun', hide: 'hide_jihun_wardrobe', ghost: true },
  '11': { name: '추리 보드 방', loop: 1, room: 'board', at: [5.60, 1.53, -8.10], foot: [5.6, -8.8], yaw: 0, pitch: 0, fov: 50.4, progress: 1 },
  '12': { name: '엔딩의 현관', loop: 5, room: 'entry', at: [3.3, 0.80, -12.35], yaw: 0, pitch: -0.005, fov: 52, ending: true },
};

async function main() {
  const engine = await createEngine({ ...(query.get('bake') === '0' ? { bake: null } : {}), container: $('#game'), storageKey: 'preview.s7', quality: query.get('quality') || undefined, autosave: false, onProgress: (v) => { $('#load').textContent = `불러오는 중 ${Math.round(v*90)}%`; } });
  window.engine = engine; const { state, player, camera, shell, THREE } = engine;
  window.loaded = await loadModules(engine, { systems: ['player/hide.js', 'ghost/ai.js', 'ghost/scares.js'] });
  await engine.ghost?.body.ready;
  const room = (id) => engine.rooms.get(id);
  let view = null, raf = 0, ending = false;

  function show(key) {
    const v = VIEWS[key]; leave(); engine.stop(); if (ending) { room('entry').setEnding(false); ending = false; }
    for (const d of shell.doors) shell.setDoor(d.id, d.id === v.door);
    engine.newGame({ loop: v.loop }); if (v.door) shell.setDoor(v.door, true);
    if (engine.ghost) engine.ghost.enabled = false;
    if (v.ending) { room('entry').setEnding(true, { instant: true }); shell.setDoor('door_front', true); ending = true; }
    if (v.progress !== undefined) { room('board').setBoardProgress(v.progress); room('board').update(10); }
    player.toggleFlashlight(!!v.flash);
    if (v.hide) {
      const s = room(v.room).hideSpots.find((q) => q.id === v.hide), d = s.viewDirection;
      player.teleport(s.exitPosition.x, s.exitPosition.z, Math.atan2(-d.x, -d.z)); player.hide(s);
      if (v.ghost) engine.ghost.stage({ ...ghostSpot(s), fade: 0.4, soft: 0.75, gloom: 0.75 });
    } else { const f = v.foot || [v.at[0], v.at[2]]; player.teleport(f[0], f[1], v.yaw, v.pitch); }
    if (v.figure) { player.teleport(3.3, -5.0, 0); engine.scares.startSight(); }
    view = v; view.key = key; player.ui.root.hidden = true;
    for (let k = 0; k < (v.figure ? 60 : 24); k++) step(k < 4 ? 0.02 : 0.1);
    $('#target').src = `../docs/target/${key}.png`; mix(); paint();
    if (!query.has('manual')) { const loop = () => { raf = requestAnimationFrame(loop); step(1/60); engine.render(1/60); }; loop(); }
  }
  // 옷장에서 볼 때 귀신이 서는 자리: 옷장이 바라보는 쪽, 조금 오른쪽
  function ghostSpot(s) {
    const f = new THREE.Vector3().copy(s.viewDirection).setY(0).normalize(), side = new THREE.Vector3(-f.z, 0, f.x), p = s.position.clone().addScaledVector(f, 2.6).addScaledVector(side, 0.60);
    return { position: { x: p.x, z: p.z }, lookAt: s.position };
  }
  function step(dt) {
    const v = view; if (v.eyeRoom) state.player.room = v.eyeRoom; engine.step(dt);
    if (v.at) { state.player.room = v.eyeRoom || v.room; camera.fov = v.fov; camera.updateProjectionMatrix(); camera.position.set(...v.at); camera.rotation.set(v.pitch, v.yaw, v.roll || 0, 'YXZ'); camera.updateMatrixWorld(true); player.hand.visible = !!v.flash; if (engine.ghost) engine.ghost.veil.render(0); }
    player.ui.root.hidden = true;
  }
  function leave() { if (!view) return; view = null; cancelAnimationFrame(raf); if (player.pose) player.leavePose(); engine.ghost?.dismiss({ fade: 0.01 }); player.hand.visible = true; player.ui.root.hidden = false; camera.rotation.z = 0; $('#target').hidden = true; engine.resize(); }
  function walk() { leave(); if (engine.ghost) engine.ghost.enabled = true; player.toggleFlashlight(true); engine.start(); paint(); }
  const mix = () => { const t = $('#target'), k = Number($('#mix').value); t.hidden = !view || k === 0; t.style.opacity = k; };
  $('#mix').oninput = mix;

  const button = (box, text, fn, key) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = () => fn(b); if (key) b.dataset.key = key; $(box).append(b); return b; };
  const paint = () => { document.querySelectorAll('#views button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === view?.key))); document.querySelectorAll('#loops button').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.key) === state.loop))); };
  for (const [k, v] of Object.entries(VIEWS)) button('#views', `${k} ${v.name}`, () => show(k), k);
  for (const n of [1, 2, 3, 4, 5]) button('#loops', `${n}회차 걷기`, () => { leave(); engine.newGame({ loop: n }); walk(); }, String(n));
  button('#tools', '걷기로 돌아가기', walk);
  button('#tools', '걷기 점검', async (b) => { b.disabled = true; walk(); const rows = await runWalkCheck(engine); window.checkResult = rows; $('#note').textContent = rows.map((r) => `${r.ok ? '통과' : '실패'}  ${r.name}${r.detail ? ` (${r.detail})` : ''}`).join('\n'); b.disabled = false; });

  $('#load').hidden = true; $('#bar').hidden = query.has('clean');
  Object.assign(window, { showView: show, stepView: step, walk, VIEWS });
  if (query.get('view')) show(query.get('view')); else if (!query.has('manual')) { engine.newGame({ loop: 1 }); engine.start(); }
  window.ready = true;
}
main().catch((e) => { console.error(e); $('#load').textContent = `실행하지 못했습니다: ${e.message}`; window.ready = 'fail'; });
