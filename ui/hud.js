// 게임 중에 항상 떠 있는 것: 회차와 목표, 찾은 단서 표시, 자막, 단서 알림, 모바일의 보드/멈춤 버튼.
import { kit } from './kit.js';
import { LOOPS, readTime, ME } from '../story/dialogue.js';
import { CLUES, cluesOf, ROOM_NAMES } from '../story/clues.js';

const CSS = `
.s5-hud{position:absolute;inset:0;transition:opacity .4s}
.s5-hud[hidden]{display:none}
.s5-goal{position:absolute;left:calc(26px + env(safe-area-inset-left));top:calc(22px + env(safe-area-inset-top));max-width:min(340px,46vw);opacity:.62;transition:opacity .6s;text-shadow:0 1px 6px #000,0 0 2px #000}
.s5-goal.fresh{opacity:1}
.s5-goal b{display:block;font:600 13px/1.4 var(--serif);letter-spacing:.02em;color:var(--lamp)}
.s5-goal p{font-size:15px;line-height:1.5}
.s5-pins{display:flex;gap:7px;margin-top:8px}
.s5-pins i{width:9px;height:9px;border-radius:50%;border:1px solid rgba(217,205,176,.7);background:rgba(10,8,5,.5)}
.s5-pins i.on{background:var(--thread);border-color:#d8644c;box-shadow:0 0 0 2px rgba(176,50,37,.22)}
.s5-key{position:absolute;right:calc(26px + env(safe-area-inset-right));top:calc(22px + env(safe-area-inset-top));font-size:13px;opacity:.5;text-shadow:0 1px 5px #000;transition:opacity .6s}
.s5-key.fresh{opacity:1;color:var(--lamp)}
.s5-key kbd{margin:0 6px 0 0}
.s5.touch .s5-key{display:none}
.s5-tools{display:none;position:absolute;right:calc(20px + env(safe-area-inset-right));top:calc(16px + env(safe-area-inset-top));gap:10px}
.s5.touch .s5-tools{display:flex}
.s5-tools button{pointer-events:auto;min-width:60px;height:46px;padding:0 14px;border:1px solid rgba(217,205,176,.36);border-radius:23px;background:rgba(16,13,8,.5);font-size:14px;text-align:center;touch-action:manipulation}
.s5-tools button.fresh{border-color:var(--lamp);background:rgba(120,92,48,.55);color:#fff4d8}
.s5-toast{position:absolute;right:calc(26px + env(safe-area-inset-right));top:calc(76px + env(safe-area-inset-top));max-width:min(320px,60vw);padding:10px 16px 11px 18px;background:rgba(20,16,10,.84);border-left:3px solid var(--thread);opacity:0;transform:translateX(14px);transition:opacity .3s,transform .3s}
.s5-toast.on{opacity:1;transform:none}
.s5-toast small{display:block;font-size:12px;color:var(--dust)}
.s5-sub{position:absolute;z-index:60;left:50%;bottom:calc(9% + env(safe-area-inset-bottom));transform:translateX(-50%);width:min(860px,86vw);text-align:center;font-size:calc(19px*var(--sub,1));line-height:1.55;text-shadow:0 0 3px #000,0 1px 4px #000,0 2px 12px #000;opacity:0;transition:opacity .22s}
.s5-sub.on{opacity:1}
.in-doc .s5-sub{bottom:calc(148px + env(safe-area-inset-bottom))}
.s5-sub span{display:inline-block;padding:3px 14px 5px;background:rgba(8,6,4,.46);box-decoration-break:clone;-webkit-box-decoration-break:clone;border-radius:2px}
.s5-sub b{font-weight:600;color:var(--lamp);margin-right:.7em}
.s5-sub.me b{color:#f0a48e}
.s5-turn{position:absolute;left:50%;top:14px;transform:translateX(-50%);padding:8px 16px;background:rgba(20,16,10,.85);font-size:13px;border-radius:2px;display:none}
@media (orientation:portrait){.s5.touch .s5-turn{display:block}}
@media (max-height:480px){.s5-goal{top:14px}.s5-goal p{font-size:13px}.s5-sub{font-size:calc(16px*var(--sub,1));bottom:7%}.in-doc .s5-sub{bottom:104px}.s5-key{top:14px}}
`;

export function createSystem(ctx, engine) {
  const K = kit(ctx, engine), { events, state, el } = K; K.css('hud', CSS);
  const root = el('div', 's5-hud'); root.hidden = true;
  const goal = el('div', 's5-goal'), name = el('b'), text = el('p'), pins = el('div', 's5-pins', null, { role: 'img' }); goal.append(name, text, pins);
  const key = el('div', 's5-key'); key.append(el('kbd', '', 'Tab'), '추리 보드');
  const tools = el('div', 's5-tools'), boardBtn = K.button('보드', () => K.parts.story?.openBoard(), ''), pauseBtn = K.button('멈춤', () => K.parts.menu?.pause(), ''); tools.append(boardBtn, pauseBtn);
  const toast = el('div', 's5-toast', null, { role: 'status' });
  root.append(goal, key, tools, el('div', 's5-turn', '가로로 돌리면 더 넓게 보입니다'));
  const sub = el('div', 's5-sub', null, { 'aria-live': 'polite' });
  K.root.append(root, toast, sub);

  /* 자막. 다른 담당이 보낸 subtitle 도 모두 여기로 온다. */
  let left = 0, queue = [], doneAll = null, gap = 0, toasts = [], toastLeft = 0, freshLeft = 0;
  function show({ speaker, text: line }) {
    sub.textContent = ''; const box = el('span'); if (speaker) box.append(el('b', '', speaker)); box.append(line ?? ''); sub.append(box);
    sub.classList.toggle('me', speaker === ME); sub.classList.add('on'); left = readTime(line || '');
  }
  const stops = [
    events.on('subtitle', (p) => { if (p?.text) show(p); }),
    events.on('clue:found', ({ id }) => { if (CLUES[id]) { toasts.push(id); refresh(true); } }),
    events.on('loop:start', () => { clear(); refresh(true); }),
  ];
  function clear() { const d = doneAll; queue = []; doneAll = null; d?.(false); left = 0; gap = 0; sub.classList.remove('on'); }

  // 여러 줄을 차례로 보낸다. 끝나면 true, 다른 자막에 밀려 끊기면 false 로 끝나는 Promise.
  function say(lines, { delay = 0 } = {}) {
    doneAll?.(false); queue = [...lines]; gap = delay; left = Math.min(left, 0.01);
    return new Promise((r) => { doneAll = r; if (!queue.length) { doneAll = null; r(true); } });
  }
  function skip() { left = 0; gap = 0; }

  function refresh(fresh = false) {
    const s = K.parts.story, goalNow = s?.goal(); sub.style.setProperty('--sub', state.settings.subtitleSize);
    K.root.style.setProperty('--sub', state.settings.subtitleSize);
    root.hidden = !goalNow || K.layers.length > 0; if (!goalNow) return;
    const L = LOOPS[state.loop], ids = cluesOf(state.loop), n = ids.filter((id) => state.hasClue(id)).length;
    name.textContent = goalNow.title ?? `${L.name}, ${L.theme}`; text.textContent = goalNow.text;
    pins.hidden = !goalNow.pins; pins.replaceChildren(...ids.map((id) => el('i', state.hasClue(id) ? 'on' : ''))); pins.setAttribute('aria-label', `단서 ${ids.length}개 중 ${n}개`);
    key.hidden = tools.firstChild.hidden = !goalNow.board; key.classList.toggle('fresh', !!goalNow.ready); boardBtn.classList.toggle('fresh', !!goalNow.ready);
    if (fresh) { goal.classList.add('fresh'); freshLeft = 7; }
  }

  function update(dt) {
    dt *= K.speed;
    if (K.parts.menu?.isOpen) return; // 메뉴가 열려 있으면 자막도 멈춘다
    if (freshLeft > 0 && (freshLeft -= dt) <= 0) goal.classList.remove('fresh');
    if (left > 0 && (left -= dt) <= 0) { sub.classList.remove('on'); gap = Math.max(gap, 0.28); }
    if (left <= 0) {
      if (gap > 0) gap -= dt;
      else if (queue.length) { const line = queue.shift(); if (line.sound) K.sound(line.sound); line.before?.(); events.emit('subtitle', { speaker: line.speaker, text: line.text }); }
      else if (doneAll) { const d = doneAll; doneAll = null; d(true); }
    }
    if (toastLeft > 0) { if ((toastLeft -= dt) <= 0) { toast.classList.remove('on'); toastLeft = -0.35; } }
    else if (toastLeft < 0) toastLeft = Math.min(0, toastLeft + dt);
    else if (toasts.length) { const c = CLUES[toasts.shift()]; toast.replaceChildren(el('small', '', '단서를 찾았다'), c.title); toast.classList.add('on'); toastLeft = 3.4; }
  }

  const api = { say, clear, skip, refresh, get busy() { return left > 0 || queue.length > 0; }, hint: (ids) => [...new Set(ids.map((id) => ROOM_NAMES[CLUES[id].room]))] };
  K.parts.hud = api; refresh();
  return { update, dispose() { stops.forEach((s) => s()); root.remove(); toast.remove(); sub.remove(); delete K.parts.hud; K.release(); } };
}
