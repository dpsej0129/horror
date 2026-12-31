// 세션 2 미리보기: 거실, 복도, 현관을 1~5회차와 엔딩 상태로 바꿔 보고, 목표 이미지와 같은 시점에서 비교한다.
import { createEngine } from '../core/engine.js';
import { runWalkCheck } from '../core/walkcheck.js';
import { createRoom as living } from '../rooms/living.js';
import { createRoom as hall } from '../rooms/hall.js';
import { createRoom as entry } from '../rooms/entry.js';

const $ = (s) => document.querySelector(s), query = new URLSearchParams(location.search), note = $('#note');

// 목표 이미지와 같은 시점. 이미지 속 가구와 벽 모서리의 자리를 역산해 맞췄다
export const VIEWS = {
  '01': { loop: 1, room: 'living', at: [2.27, 1.32, -0.02], yaw: 0.175, pitch: -0.110, fov: 70, img: '01.png', name: '01 거실' },
  '01a': { loop: 1, room: 'living', at: [3.004, 1.156, 0.284], yaw: 0.444, pitch: -0.052, fov: 49.6, img: '01.png', name: '01 소파 쪽' },
  '02': { loop: 5, room: 'living', at: [2.07, 1.20, 16.0], yaw: 0, pitch: -0.0447, fov: 48, img: '02.png', name: '02 마지막' },
  '03': { loop: 1, room: 'entry', at: [3.55, 1.60, -12.25], yaw: 0.14, pitch: -0.225, fov: 60, img: '03.png', name: '03 현관' },
  '04': { loop: 1, room: 'hall', at: [3.3, 1.45, -4.85], yaw: 0, pitch: -0.085, fov: 60, img: '04.png', name: '04 복도', flash: true },
  '12': { loop: 5, room: 'entry', at: [3.3, 0.80, -12.35], yaw: 0, pitch: -0.005, fov: 52, img: '12.png', name: '12 엔딩', ending: true },
};

async function main() {
  const engine = await createEngine({ container: $('#game'), storageKey: 'preview.s2', quality: query.get('quality') || undefined, autosave: false });
  window.engine = engine;
  const { events, state, player, scene, camera } = engine;
  const rooms = { living: engine.registerRoom(living), hall: engine.registerRoom(hall), entry: engine.registerRoom(entry) };
  rooms.living.attach(engine); // 통합에서는 엔진이나 이야기 담당이 불러 준다
  engine.newGame({ loop: 1 });

  let ending = false, view = null, viewTime = 0, raf = 0;
  const say = (t) => { note.textContent = t; };
  const press = (box, key) => box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.key === String(key))));
  const button = (box, key, text, fn) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.key = key; b.textContent = text; b.onclick = () => fn(b); box.append(b); return b; };

  /* 회차와 엔딩 */
  function setLoop(n, { move = true, instant = false } = {}) {
    if (ending) { rooms.entry.setEnding(false); ending = false; }
    engine.startLoop(n === 'ending' ? 5 : n);
    if (n === 'ending') { rooms.entry.setEnding(true, { instant }); ending = true; }
    if (move) {
      leaveView();
      const s = n === 'ending' ? { x: 3.3, z: -13.2, yaw: 0 } : rooms.living.spawns[n] || engine.house.spawn;
      player.toggleFlashlight(n !== 'ending'); player.teleport(s.x, s.z, s.yaw); state.player.room = n === 'ending' ? 'hall' : 'living';
    }
    press($('#loops'), n);
  }
  /* 목표 시점: 게임 화면을 멈추고 카메라만 옮긴다 */
  function applyView(dt) {
    const v = view; engine.step(dt);
    state.player.room = v.room; camera.fov = v.fov; camera.updateProjectionMatrix(); camera.position.set(...v.at); camera.rotation.set(v.pitch, v.yaw, 0, 'YXZ'); camera.updateMatrixWorld(true);
    if (!v.flash) player.hand.visible = false;
  }
  function showView(key) {
    const v = VIEWS[key]; engine.stop(); cancelAnimationFrame(raf);
    setLoop(v.ending ? 'ending' : v.loop, { move: false, instant: true });
    view = v; viewTime = 0; player.frozen = true; player.toggleFlashlight(!!v.flash);
    player.teleport(v.at[0], v.room === 'living' && v.loop < 5 ? Math.min(v.at[2], -0.3) : v.at[2], v.yaw, v.pitch); state.player.room = v.room;
    const img = $('#target'); img.src = `../docs/target/${v.img}`; img.hidden = !compare; press($('#views'), key);
    const loop = () => { raf = requestAnimationFrame(loop); applyView(1/60); viewTime += 1/60; engine.render(1/60); };
    if (!query.has('manual')) loop();
  }
  function leaveView() {
    if (!view) return; view = null; cancelAnimationFrame(raf); player.frozen = false; player.hand.visible = true; $('#target').hidden = true; press($('#views'), null); engine.resize(); engine.start();
  }
  let compare = true, bright = false;
  const base = { env: scene.environmentIntensity, fog: scene.fog.density };

  for (const n of [1, 2, 3, 4, 5]) button($('#loops'), n, `${n}회차`, () => setLoop(n));
  button($('#loops'), 'ending', '엔딩', () => setLoop('ending'));
  for (const [k, v] of Object.entries(VIEWS)) button($('#views'), k, v.name, () => showView(k));
  button($('#views'), null, '걷기로 돌아가기', () => leaveView());
  button($('#tools'), 'compare', '목표 이미지 겹쳐 보기', (b) => { compare = !compare; $('#target').hidden = !compare || !view; b.setAttribute('aria-pressed', String(compare)); }).setAttribute('aria-pressed', 'true');
  button($('#tools'), 'bright', '밝게 보기', (b) => { bright = !bright; scene.environmentIntensity = bright ? 2.4 : base.env; scene.fog.density = bright ? 0 : base.fog; b.setAttribute('aria-pressed', String(bright)); });
  button($('#tools'), 'debug', '충돌 상자', (b) => { const on = b.getAttribute('aria-pressed') !== 'true'; engine.setDebug(on); b.setAttribute('aria-pressed', String(on)); });
  button($('#tools'), 'sight', '소파 시야 점검', () => { const r = checkSofa(); say(`소파에서 도현의 방문: ${r.visible ? '보임' : '보이지 않음'} (문 위 ${r.points}곳을 앉은 자리 ${r.seats}곳에서 확인)`); });
  button($('#tools'), 'walk', '걷기 점검', async (b) => { b.disabled = true; leaveView(); const rows = await runWalkCheck(engine); say(rows.map((r) => `${r.ok ? '통과' : '실패'}  ${r.name}${r.detail ? ` (${r.detail})` : ''}`).join('\n')); b.disabled = false; window.checkResult = rows; });

  // 소파 어디에 앉아도 도현의 방문(문짝, 문틀, 연 상태)이 벽에 가려지는지 광선으로 확인한다
  function checkSofa() {
    const V = (x, y, z) => new engine.THREE.Vector3(x, y, z); let visible = false, points = 0, seats = 0;
    for (const sz of [-3.7, -3.4, -3.05, -2.7, -2.4, -2.1]) for (const sx of [0.45, 0.62, 0.9]) for (const sy of [1.0, 1.12, 1.3]) { seats++;
      for (const x of [2.56, 2.60, 2.627]) for (let k = 0; k <= 10; k++) for (const y of [0.1, 1.0, 1.9, 2.1]) { if (seats === 1) points++; if (engine.lineOfSight(V(sx, sy, sz), V(x, y, -13.14 + k*0.108), 'door_dohyun')) visible = true; } }
    return { visible, points, seats };
  }

  events.on('clue:found', ({ id }) => say(`단서: ${id}`)); events.on('subtitle', ({ text }) => say(text));
  $('#load').hidden = true; $('#bar').hidden = query.has('clean');
  Object.assign(window, { rooms, showView, leaveView, setLoop, applyView, checkSofa, VIEWS });
  const n = Number(query.get('loop')); setLoop(n >= 1 && n <= 5 ? n : 1);
  if (query.get('view')) showView(query.get('view')); else engine.start();
  window.ready = true;
}
main().catch((err) => { console.error(err); $('#load').textContent = `실행하지 못했습니다: ${err.message}`; window.ready = 'fail'; });
