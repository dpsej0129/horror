// 세션 5 미리보기. 실제 엔진 위에서 이야기와 화면을 1회차부터 엔딩까지 진행한다.
// 아직 없는 방은 s5-rooms.js 의 임시 물건으로 대신한다. rooms/ 에 파일이 생기면 그것을 쓴다.
import { createEngine } from '../core/engine.js';
import { loadModules, ROOM_FILES } from '../core/boot.js';
import { standInRooms, addSeoyeon } from './s5-rooms.js';
import { CLUES, cluesOf, linksOf } from '../story/clues.js';
import { MEMORIES } from '../story/clues.js';
import { runSpoilerCheck } from './s5-check.js';
import { kit } from '../ui/kit.js';

const $ = (s) => document.querySelector(s), el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const SYSTEMS = ['story/loops.js', 'story/ending.js', 'ui/document.js', 'ui/board.js', 'ui/timeline.js', 'ui/hud.js', 'ui/menu.js'], query = new URLSearchParams(location.search);

async function main() {
  const engine = await createEngine({ container: $('#game'), storageKey: 'horror.s5', quality: query.get('quality') || undefined, onProgress: (v) => { $('#status').textContent = `불러오는 중 ${Math.round(v*100)}%`; } });
  window.engine = engine; const { events, state, player } = engine;
  const have = query.has('stand') ? [] : (await loadModules(engine, { rooms: ROOM_FILES, systems: [] })).rooms.map((p) => p.slice(6, -3));
  for (const [id, make] of Object.entries(standInRooms)) if (!have.includes(id)) engine.registerRoom(make);
  window.loaded = await loadModules(engine, { rooms: [], systems: SYSTEMS });
  const K = kit(engine.ctx, engine); window.K = K; K.parts.ending.actors ??= addSeoyeon(engine); // 귀신 담당의 모델이 생기기 전까지 쓰는 임시 형체

  /* 도구 */
  const log = el('ul', { id: 'log' }), clues = el('div', { className: 'row' }), loops = el('div', { className: 'row' }), stages = el('div', { className: 'row' }), result = el('ul');
  const button = (text, onclick, cls = '') => el('button', { type: 'button', textContent: text, className: cls, onclick: (e) => { onclick(e); e.currentTarget.blur(); } });
  const section = (title, ...kids) => el('section', {}, el('h2', { textContent: title }), ...kids);
  const inGame = () => { if (K.parts.menu.isOpen) K.layers.slice().reverse().forEach((l) => l.close({ look: false })); K.fade(0, 0.05); };
  const go = (n) => { inGame(); K.layers.slice().reverse().forEach((l) => l.close({ look: false })); K.parts.story.reset(); K.parts.ending.reset(); engine.newGame({ loop: n }); };
  const closeTop = () => { for (const p of ['document', 'timeline', 'board']) if (K.parts[p].isOpen) K.parts[p].close({ look: false }); };
  // 단서는 조사했을 때와 같은 순서로 이벤트를 보낸다
  const take = (id, open) => { closeTop(); if (open) { events.emit('interact', { id }); if (!['tape', 'view'].includes(CLUES[id].kind) && !state.hasClue(id)) events.emit('clue:found', { id }); } else if (!state.hasClue(id)) events.emit('clue:found', { id }); };
  const solve = () => { closeTop(); cluesOf(state.loop).forEach((id) => take(id, false)); linksOf(state.loop).forEach((l) => K.parts.story.solveLink(l.id)); if (state.loop === 4) K.parts.story.solveOrder(); if (state.loop === 5) K.parts.story.placePhoto(); K.parts.story.completeLoop(); };
  const ending = (stage) => { go(5); solveAllBefore(); state.flags.story_ending = stage; events.emit('ending:start', {}); };
  const solveAllBefore = () => { cluesOf(5).forEach((id) => take(id, false)); linksOf(5).forEach((l) => K.parts.story.solveLink(l.id)); K.parts.story.placePhoto(); };
  // 목표 이미지 12 와 같은 자리에서 멈춰 보기. 아무 키나 누르면 돌아온다.
  const shot12 = ({ x = 3.3, y = 0.80, z = -13.66, fov = 67.7 } = {}) => {
    player.toggleFlashlight(false); for (let k = 0; k < 30; k++) engine.step(0.05); engine.stop(); player.hand.visible = false; K.root.style.visibility = 'hidden'; player.ui.root.style.visibility = 'hidden';
    const c = engine.camera, keep = { fov: c.fov }; c.position.set(x, y, z); c.rotation.set(0, 0, 0); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); engine.render(0.016);
    addEventListener('keydown', () => { K.root.style.visibility = player.ui.root.style.visibility = ''; c.fov = keep.fov; c.updateProjectionMatrix(); engine.start(); }, { once: true });
  };
  const view12 = () => { ending('exit'); const wait = setInterval(() => { if (engine.shell.doorById.door_front.angle > 1) { clearInterval(wait); shot12(); } }, 200); };
  Object.assign(window, { take, solve, go, ending, MEMORIES, runSpoilerCheck, shot12, view12 });

  function refresh() {
    loops.replaceChildren(...[1, 2, 3, 4, 5].map((n) => { const b = button(`${n}회차`, () => go(n)); b.setAttribute('aria-pressed', String(K.parts.story.playing && state.loop === n && !state.flags.story_ending)); return b; }));
    clues.replaceChildren(...cluesOf(state.loop).map((id) => button(CLUES[id].short, () => take(id, true), state.hasClue(id) ? 'have' : '')), button('모두 얻기', () => cluesOf(state.loop).forEach((id) => take(id, false))));
  }
  const fast = button('빨리 넘기기', () => { K.speed = K.speed === 1 ? 6 : 1; fast.setAttribute('aria-pressed', String(K.speed > 1)); }); fast.setAttribute('aria-pressed', 'false');
  stages.append(button('증언 바로잡기', () => ending('testimony')), button('사과', () => ending('apology')), button('열린 현관', () => ending('exit')), button('목표 12와 같은 시점', view12));
  $('#tools').append(
    section('회차 시작', loops), section('이번 회차의 단서 얻기', clues),
    section('진행', el('div', { className: 'row' }, button('추리 보드', () => { closeTop(); K.parts.story.openBoard(); }), button('이번 회차 자동으로 풀기', solve), button('귀신에게 잡힘', () => { closeTop(); events.emit('ghost:catch', {}); }), fast)),
    section('엔딩', stages),
    section('점검', el('div', { className: 'row' }, button('반전 점검', () => { const r = runSpoilerCheck(); result.replaceChildren(el('li', { textContent: `5회차 전에 나오는 글 ${r.count}개를 확인했다. 걸린 문장 ${r.bad.length}개.` }), ...r.bad.map((b) => el('li', { className: 'bad', textContent: `${b.rule}: ${b.text} (${b.where})` }))); })), result),
    section('이벤트 기록', log));
  events.onAny((type, d) => {
    if (type === 'player:noise') return; const t = Object.entries(d || {}).map(([k, v]) => `${k}=${v?.isVector3 ? `${v.x.toFixed(1)},${v.z.toFixed(1)}` : v}`).join(' ');
    log.prepend(el('li', { textContent: `${type} ${t}` })); while (log.childElementCount > 40) log.lastChild.remove(); queueMicrotask(refresh);
  });
  // 도구를 누를 때 게임이 마우스를 다시 잡지 않게 한다
  for (const t of ['pointerdown', 'mousedown', 'click', 'touchstart', 'wheel']) $('#dev').addEventListener(t, (e) => e.stopPropagation());
  if (innerWidth < 900 || query.has('hide')) $('#dev').open = false;
  refresh(); engine.start(); $('#status').hidden = true; window.ready = true;
  void player;
}
main().catch((err) => { console.error(err); $('#status').textContent = `실행하지 못했습니다: ${err.message}`; window.ready = 'fail'; });
