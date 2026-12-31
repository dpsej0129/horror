// 세션 3 미리보기: 주방, 욕실, 보드 방을 걸어 다니며 1~5회차를 바꿔 본다. 게임 본편의 메뉴가 아니다.
import { createEngine } from '../core/engine.js';
import { QUALITY, QUALITY_LEVELS } from '../core/quality.js';
import { runWalkCheck } from '../core/walkcheck.js';
import { createRoom as kitchen } from '../rooms/kitchen.js';
import { createRoom as bath } from '../rooms/bath.js';
import { createRoom as board } from '../rooms/board.js';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const deg = Math.PI/180;
const query = new URLSearchParams(location.search);
const menu = $('#menu'), status = $('#status'), logBox = $('#log'), subtitle = $('#subtitle'), hint = $('#hint');

// 방에 들어서는 자리. 화면에 방이 다 들어오는 쪽을 본다
const STARTS = [
  { id: 'kitchen', name: '주방', at: [-0.55, -0.95, 78] },
  { id: 'bath', name: '욕실', at: [4.55, -6.72, -30], door: 'door_bath' },
  { id: 'board', name: '보드 방', at: [5.0, -8.75, -25], door: 'door_board' },
];
// 목표 이미지를 찍은 것과 같은 자리. 비교할 때 쓴 값 그대로다
const VIEWS = [
  { name: '05 주방', pos: [-0.26, 1.40, -1.65], foot: [-0.6, -2.0], yaw: 106, pitch: -15, roll: 0, fov: 69 },
  { name: '09 욕실', pos: [4.28, 1.32, -6.74], foot: [4.5, -6.8], yaw: -48, pitch: -11, roll: 0.4, fov: 90, door: 'door_bath' },
  { name: '11 보드 방', pos: [5.60, 1.53, -8.10], foot: [5.6, -8.8], yaw: 0, pitch: 0, roll: 0, fov: 50.4, progress: 1 },
];
// 이야기 모듈(세션 5)이 아직 없어서 미리보기에서만 대신하는 자막
const LINES = { night_shift_memo: '냉장고 메모를 읽는다', police_memo: '수사 메모를 읽는다', testimony_tape_b: '테이프 B를 재생한다', testimony_tape_true: '마지막 테이프를 재생한다', board: '추리 화면은 세션 5에서 연다' };

async function main() {
  const engine = await createEngine({
    container: $('#game'), storageKey: 'preview.s3', quality: query.get('quality') || undefined,
    onProgress: (v) => { $('#bar i').style.width = `${Math.round(v*100)}%`; },
  });
  window.engine = engine; // 콘솔에서 만져 볼 수 있게
  const { events, state, player } = engine;
  for (const f of [kitchen, bath, board]) engine.registerRoom(f);
  const boardRoom = () => engine.rooms.get('board');

  let logOn = query.has('log'), subTimer = 0; logBox.hidden = !logOn;
  const say = (text) => { subtitle.textContent = text; subtitle.hidden = false; clearTimeout(subTimer); subTimer = setTimeout(() => { subtitle.hidden = true; }, 2600); };
  events.onAny((type, data) => {
    if (!logOn || (type === 'sound:play' && /step/.test(data?.id))) return;
    const text = Object.entries(data || {}).map(([k, v]) => `${k}=${v?.isVector3 ? `${v.x.toFixed(1)},${v.z.toFixed(1)}` : typeof v === 'number' ? +v.toFixed(2) : v}`).join(' ');
    logBox.prepend(el('div', { textContent: `${type}  ${text}` })); while (logBox.childElementCount > 14) logBox.lastChild.remove();
  });
  events.on('interact', ({ id }) => {
    if (LINES[id]) say(LINES[id]);
    // 테이프는 다 들은 뒤 세션 5가 clue:found 를 보낸다. 여기서는 바로 보낸다
    if (id.startsWith('testimony_tape') && !state.hasClue(id)) events.emit('clue:found', { id });
  });

  /* 메뉴 */
  let open = true, started = false, view = null, viewRaf = 0;
  events.emit('ui:open');
  const button = (text, onclick, cls = '') => el('button', { type: 'button', textContent: text, onclick, className: cls });
  const toggle = (text, get, set) => { const b = button(text, () => { set(!get()); paint(); }); const paint = () => b.setAttribute('aria-pressed', String(get())); paint(); return b; };
  const show = (v) => {
    if (open === v) return; open = v; menu.hidden = !v; $('#open').hidden = $('#dock').hidden = v; hint.hidden = v || !view;
    events.emit(v ? 'ui:open' : 'ui:close'); if (v) refresh(); else if (!view) player.requestLook();
  };
  const ensure = () => { if (!started) { engine.newGame({ loop: Math.min(5, Math.max(1, Number(query.get('loop')) || 1)) }); started = true; } };

  /* 목표 이미지와 같은 시점: 걷기를 멈추고 카메라만 옮긴다 */
  const leaveView = () => {
    if (!view) return; cancelAnimationFrame(viewRaf); view = null; hint.hidden = true;
    const vm = engine.scene.getObjectByName('viewmodel'); if (vm) vm.visible = true;
    engine.camera.rotation.z = 0; engine.resize(); player.toggleFlashlight(true); player.ui.root.hidden = state.uiOpen; engine.start();
  };
  const enterView = (v) => {
    ensure(); leaveView(); view = v; engine.stop();
    for (const d of engine.shell.doors) engine.shell.setDoor(d.id, d.id === v.door);
    player.teleport(v.foot[0], v.foot[1], v.yaw*deg); player.toggleFlashlight(false);
    if (v.progress !== undefined) { boardRoom().setBoardProgress(v.progress); boardRoom().update(10); }
    let last = performance.now();
    const loop = (now) => {
      viewRaf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last)/1000); last = now;
      engine.step(dt); const c = engine.camera; c.fov = v.fov; c.updateProjectionMatrix();
      c.position.set(...v.pos); c.rotation.set(v.pitch*deg, v.yaw*deg, v.roll*deg, 'YXZ'); c.updateMatrixWorld(true);
      const vm = engine.scene.getObjectByName('viewmodel'); if (vm) vm.visible = false; player.ui.root.hidden = true; // 손과 조사 안내를 치운다
      engine.render(dt);
    };
    viewRaf = requestAnimationFrame(loop); show(false); hint.hidden = false; hint.textContent = `${v.name} 비교 시점. 걸으려면 메뉴에서 방을 고른다`;
  };

  const go = (s) => {
    leaveView(); ensure(); if (s.door) engine.shell.setDoor(s.door, true);
    player.teleport(s.at[0], s.at[1], s.at[2]*deg); show(false);
  };
  const setLoop = (n) => { ensure(); engine.startLoop(n); paintLoops(); };
  const loopButtons = () => [1, 2, 3, 4, 5].map((n) => { const b = button(`${n}회차`, () => setLoop(n)); b.dataset.loop = n; return b; });
  const paintLoops = () => document.querySelectorAll('[data-loop]').forEach((b) => b.setAttribute('aria-pressed', String(started && Number(b.dataset.loop) === state.loop)));

  let bright = false, debug = false, center = false;
  const base = { env: engine.scene.environmentIntensity, fog: engine.scene.fog.density };
  const setBright = (v) => { bright = v; engine.scene.environmentIntensity = v ? 2.4 : base.env; engine.scene.fog.density = v ? 0 : base.fog; };

  function refresh() {
    const s = state.settings;
    const range = (label, key, min, max, step) => { const i = el('input', { type: 'range', min, max, step, value: s[key], oninput: () => { state.setSetting(key, Number(i.value)); engine.resize(); } }); return el('label', {}, label, i); };
    const select = el('select', { onchange: () => { status.textContent = '재질을 다시 만드는 중'; setTimeout(() => { engine.setQuality(select.value); status.textContent = `현재 품질: ${QUALITY[engine.quality].label}`; }, 30); } },
      el('option', { value: 'auto', textContent: '자동' }), ...QUALITY_LEVELS.map((q) => el('option', { value: q, textContent: QUALITY[q].label })));
    select.value = s.quality;
    $('#main').replaceChildren(...(started ? [button('계속하기', () => { leaveView(); show(false); }, 'primary')] : []), button(started ? '1회차부터 다시' : '주방에서 시작', () => { leaveView(); engine.newGame(); started = true; go(STARTS[0]); }, started ? '' : 'primary'));
    $('#settings').replaceChildren(el('label', {}, '품질', select), range('밝기', 'brightness', 0.6, 1.6, 0.05), range('시점 감도', 'sensitivity', 0.3, 2.5, 0.05), range('화각', 'fov', 55, 80, 1));
    $('#rooms').replaceChildren(...STARTS.map((r) => button(r.name, () => go(r))));
    $('#loops').replaceChildren(...loopButtons());
    const bar = el('input', { type: 'range', min: 0, max: 1, step: 0.01, value: boardRoom().boardProgress, oninput: () => boardRoom().setBoardProgress(Number(bar.value)) });
    $('#board').replaceChildren(el('label', {}, '붉은 실', bar), toggle('가운데 사진 보기', () => center, (v) => { center = v; boardRoom().setCenterPhoto(v); }));
    $('#views').replaceChildren(...VIEWS.map((v) => button(v.name, () => enterView(v))));
    $('#tools').replaceChildren(toggle('밝게 보기', () => bright, setBright), toggle('충돌 상자 보기', () => debug, (v) => { debug = v; engine.setDebug(v); }), toggle('이벤트 기록', () => logOn, (v) => { logOn = v; logBox.hidden = !v; }),
      button('걷기 점검', async (e) => {
        const b = e.currentTarget; b.disabled = true; const out = $('#result'); out.replaceChildren(); leaveView(); ensure();
        events.emit('ui:close'); // 점검하는 동안에는 입력을 풀어 둔다
        const rows = await runWalkCheck(engine, { onLine: (r) => out.append(el('li', { className: r.ok ? 'ok' : 'bad', textContent: `${r.ok ? '통과' : '실패'}  ${r.name}${r.detail ? ` (${r.detail})` : ''}` })) });
        events.emit('ui:open'); b.disabled = false; window.checkResult = rows;
      }));
    paintLoops();
  }
  events.on('loop:start', () => setTimeout(() => { center = false; paintLoops(); }));
  $('#dock').replaceChildren(el('span', { textContent: '회차' }), ...[1, 2, 3, 4, 5].map((n) => { const b = button(String(n), () => setLoop(n)); b.dataset.loop = n; b.setAttribute('aria-label', `${n}회차`); return b; }));
  refresh();
  status.textContent = `현재 품질: ${QUALITY[engine.quality].label}`;
  $('#loading').hidden = true; $('#body').hidden = false;
  $('#open').onclick = () => show(true);
  let had = false;
  document.addEventListener('pointerlockchange', () => { const locked = !!document.pointerLockElement; if (had && !locked && !open) show(true); had = locked; });
  addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && started && !document.pointerLockElement) show(!open);
    const n = /^Digit([1-5])$/.exec(e.code); if (n && started) setLoop(Number(n[1])); // 걷는 중에도 숫자 키로 회차를 바꾼다
  });
  engine.start(); window.ready = true;
}

main().catch((err) => {
  console.error(err);
  $('#loading').hidden = true; status.textContent = `실행하지 못했습니다: ${err.message}`; window.ready = 'fail';
});
