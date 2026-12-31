// 추리 보드. 단서 두 개를 실로 이어 결론을 만든다. 3D 장면은 board3d.js, 판정은 story/clues.js.
// 카드마다 투명한 단추를 겹쳐 두어서 마우스, 터치, 키보드로 똑같이 고를 수 있다.
import { kit } from './kit.js';
import { getStage } from './stage.js';
import { createBoardScene } from './board3d.js';
import { CLUES, CONCLUSIONS, LINKS, judge, linksOf, cluesUpTo } from '../story/clues.js';
import { LOOPS } from '../story/dialogue.js';

const CSS = `
.s5-board{background:#0d0905}
.s5-board .view{position:absolute;inset:0;touch-action:none}
.s5-board .veil{position:absolute;inset:0;pointer-events:none;background:radial-gradient(78% 86% at 50% 45%,transparent 46%,rgba(4,3,1,.60) 100%)}
.s5-board .cards{position:absolute;inset:0;pointer-events:none}
.s5-board .card{position:absolute;pointer-events:auto;touch-action:none;transform:translate(-50%,-50%);min-width:40px;min-height:40px;cursor:pointer;border-radius:3px}
.s5-board .card span{position:absolute;left:50%;top:calc(100% - 3px);transform:translateX(-50%);padding:2px 7px 3px;font-size:12px;line-height:1.35;white-space:nowrap;background:rgba(14,10,6,.80);color:var(--linen);border-radius:2px;pointer-events:none;transition:background .15s,color .15s}
.s5-board .card.new span{color:var(--lamp)}
.s5-board .card:hover span,.s5-board .card:focus-visible span{background:rgba(74,55,30,.95);z-index:3}
.s5-board .card:hover,.s5-board .card.on,.s5-board .card:focus-visible{z-index:4}
.s5-board .card.on span{background:var(--thread);color:#fff2e4}
.s5-board .card.lit::before,.s5-board .slot.lit::before{content:"";position:absolute;inset:-5px;border:2px solid var(--lamp);border-radius:4px;animation:s5lit 1.6s ease-in-out infinite}
@keyframes s5lit{50%{opacity:.25}}
.s5.calm .s5-board .card.lit::before,.s5.calm .s5-board .slot.lit::before{animation:none}
.s5-board .slot{position:absolute;pointer-events:auto;transform:translate(-50%,-50%);border:1px dashed rgba(36,24,12,.62);border-radius:3px}
.s5-board .slot[hidden]{display:none}
.s5-board .head{position:absolute;left:calc(26px + env(safe-area-inset-left));top:calc(18px + env(safe-area-inset-top));text-shadow:0 1px 6px #000;pointer-events:none}
.s5-board .head b{display:block;font:600 14px/1.4 var(--serif);color:var(--lamp)}
.s5-board .head p{font-size:14px;opacity:.85}
.s5-board .out{position:absolute;right:calc(22px + env(safe-area-inset-right));top:calc(18px + env(safe-area-inset-top))}
.s5-board .say{position:absolute;left:0;right:0;bottom:0;min-height:128px;padding:34px calc(28px + env(safe-area-inset-right)) calc(20px + env(safe-area-inset-bottom)) calc(28px + env(safe-area-inset-left));display:flex;gap:26px;align-items:flex-end;justify-content:space-between;background:linear-gradient(transparent,rgba(7,5,3,.86) 34%,rgba(7,5,3,.95))}
.s5-board .say .txt{max-width:760px}
.s5-board .say h2{font:600 21px/1.4 var(--serif);color:var(--lamp);margin-bottom:3px}
.s5-board .say p{font-size:16px;line-height:1.6}
.s5-board .say p.hint{color:#d9b774;margin-top:3px}
.s5-board .say p.hint::before{content:"힌트";font-size:12px;padding:2px 7px;margin-right:9px;border:1px solid rgba(217,183,116,.5);border-radius:2px}
.s5-board .say.ok h2{color:#f3e3b6}.s5-board .say.no h2{color:#e59a86}
.s5-board .acts{display:flex;gap:10px;flex:none}
.s5-board .final{position:absolute;inset:0;z-index:6;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;padding:24px;text-align:center;background:radial-gradient(70% 70% at 50% 50%,rgba(7,5,3,.88),rgba(7,5,3,.70));opacity:0;pointer-events:none;transition:opacity .7s}
.s5-board .final.on{opacity:1;pointer-events:auto}
.s5-board .final h2{font:700 clamp(25px,3.6vw,42px)/1.35 var(--serif);color:var(--linen)}
.s5-board .final p{font-size:17px;color:var(--dust);margin-bottom:16px;min-height:1.6em}
.s5-board .wait{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:var(--dust);background:#0d0905;transition:opacity .4s}
.s5-board .wait.off{opacity:0;pointer-events:none}
.s5-board .plain{position:absolute;left:0;right:0;top:80px;bottom:150px;overflow:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px;padding:10px 28px;align-content:start}
.s5-board .plain .card{position:static;transform:none;padding:12px;border:1px solid rgba(217,205,176,.3);min-height:64px}.s5-board .plain .card span{position:static;transform:none;background:none;font-size:15px;white-space:normal}
@media (max-height:520px){.s5-board .card span{font-size:10px;padding:1px 5px 2px}.s5-board .say{min-height:78px;padding-top:20px;padding-bottom:10px;gap:14px}.s5-board .say h2{font-size:16px;margin:0}.s5-board .say p{font-size:13px;line-height:1.45}.s5-board .acts .btn{padding:8px 14px;font-size:14px}.s5-board .head p{display:none}}
@media (max-width:640px){.s5-board .say{flex-direction:column;align-items:stretch;gap:10px}.s5-board .acts .btn{flex:1}.s5-board .card span{font-size:10px}}
`;

export function createSystem(ctx, engine) {
  const K = kit(ctx, engine), { state, el } = K; K.css('board', CSS);
  let L = null, scene = null, unmount = null, sel = null, misses = 0, dragging = null, busy = false, stage3d = null, mode = 'link', placed = false;
  const ui = {}, cards = new Map(), marks = new Map(), // marks: 지금 3D 에 걸린 실
     S = () => K.parts.story;

  function build() {
    L = K.layer('s5-board', { id: 'board', label: '추리 보드', esc: () => close(), tab: 'close', onKey });
    ui.view = el('div', 'view'); ui.cards = el('div', 'cards'); ui.head = el('div', 'head'); ui.name = el('b'); ui.count = el('p'); ui.head.append(ui.name, ui.count);
    ui.out = el('div', 'out'); ui.out.append(K.button('보드에서 물러나기', () => close(), 'btn', 'Tab'));
    ui.say = el('div', 'say'); ui.txt = el('div', 'txt', null, { 'aria-live': 'polite' }); ui.acts = el('div', 'acts'); ui.say.append(ui.txt, ui.acts);
    ui.final = el('div', 'final'); ui.wait = el('div', 'wait', '보드에 불을 켜는 중…');
    ui.slot = K.button('', () => putPhoto(), 'slot'); ui.slot.setAttribute('aria-label', '보드 가운데의 빈자리'); ui.slot.hidden = true;
    ui.cards.append(ui.slot); L.node.append(ui.view, el('div', 'veil'), ui.cards, ui.head, ui.say, ui.out, ui.final, ui.wait);
    ui.view.addEventListener('wheel', (e) => { e.preventDefault(); if (mode !== 'done') scene?.setZoom(scene.zoom + e.deltaY*0.0012); }, { passive: false });
    ui.view.addEventListener('pointerdown', () => select(null));
  }

  async function open() {
    if (L?.isOpen || !S()) return; if (!L) build();
    sel = null; busy = true; ui.final.classList.remove('on'); ui.final.replaceChildren(); L.open(); K.root.classList.toggle('calm', !!state.settings.reduceFlashing); K.sound('board_open');
    if (!stage3d) stage3d = getStage(K);
    if (stage3d.ok && !scene) { ui.wait.classList.remove('off'); await K.wait(0.05); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); try { scene = createBoardScene(K, stage3d); stage3d.restored = () => { rebuild(); }; } catch (err) { console.error('[board] 3D 장면을 만들지 못했습니다', err); scene = null; } }
    ui.wait.classList.add('off'); ui.cards.classList.toggle('plain', !scene); if (!L.isOpen) return;
    if (scene) { layout(); scene.setZoom(1, true); unmount = stage3d.mount(ui.view, scene); scene.setZoom(0); }
    sync(true); busy = false; intro(); ui.cards.querySelector('.card')?.focus({ preventScroll: true });
  }
  function rebuild() { const was = L.isOpen; unmount?.(); unmount = null; scene?.dispose(); scene = null; marks.clear(); if (was) { L.close({ look: false }); open(); } }
  function close({ look = true } = {}) {
    if (!L?.isOpen) return; select(null); scene?.setDrag(null); dragging = null; L.close({ look }); const u = unmount; unmount = null; setTimeout(() => u?.(), 280); K.sound('board_close');
  }

  // 화면에서 보드가 차지할 자리. 아래 글칸과 겹치지 않게 한다.
  function layout() { const w = L.node.clientWidth, h = L.node.clientHeight, foot = Math.max(ui.say.offsetHeight*0.80, h*0.12), top = Math.min(46, h*0.07); scene.setFocus({ x: 0.015, y: top/h, w: 0.97, h: Math.max(0.4, (h - foot - top)/h) }); void w; }

  function sync(first = false) {
    const loop = state.loop, found = cluesUpTo(loop).filter((id) => state.hasClue(id)), solved = S().links;
    ui.name.textContent = `${LOOPS[loop].name}, ${LOOPS[loop].theme}`; const need = linksOf(loop); ui.count.textContent = `이번 밤의 연결 ${need.length}개 중 ${need.filter((l) => solved.includes(l.id)).length}개`;
    for (const [id, b] of cards) if (!found.includes(id)) { b.remove(); cards.delete(id); }
    for (const id of found) if (!cards.has(id)) cards.set(id, makeCard(id));
    for (const [id, b] of cards) b.classList.toggle('new', CLUES[id].loop === loop);
    if (scene) {
      scene.setFound(found); scene.setProgress(S().progress());
      // 2회차에 소파의 거짓말이 드러나면 서연을 가리키던 실은 끊어진다
      for (const l of LINKS) {
        const cut = l.id === 'l1_seoyeon' && solved.includes('l2_sofa'), key = !solved.includes(l.id) ? null : cut ? 'cut' : 'on', was = marks.get(l.id) ?? null;
        if (key === was) continue; if (!key) { scene.removeLink(l.id); marks.delete(l.id); continue; }
        scene.addLink(l.id, ...l.pair, !first && !cut, cut); marks.set(l.id, key);
      }
      if (S().photoDone) scene.placeSelf(false); else scene.clearSelf();
    }
    place();
  }
  function makeCard(id) {
    const c = CLUES[id], b = el('button', 'card', null, { type: 'button', 'aria-label': `${c.title}. ${c.summary}` }); b.append(el('span', '', c.short)); ui.cards.append(b);
    let from = null, moved = false;
    b.addEventListener('pointerdown', (e) => { if (mode !== 'link' || busy) return; from = { x: e.clientX, y: e.clientY }; moved = false; b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', (e) => { // 끌어서 다른 단서까지 잇기
      if (!from || !scene) return; if (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 8) return;
      if (!moved) { moved = true; if (sel && sel !== id) select(null); if (!sel) select(id); dragging = id; }
      const r = ui.view.getBoundingClientRect(); scene.setDrag(id, (e.clientX - r.left)/r.width*2 - 1, 1 - (e.clientY - r.top)/r.height*2);
      const over = under(e.clientX, e.clientY, id); for (const [k, n] of cards) n.classList.toggle('on', k === id || k === over);
    });
    const up = (e) => { if (!from) return; from = null; if (!moved) return; scene?.setDrag(null); dragging = null; const to = e.type === 'pointerup' ? under(e.clientX, e.clientY, id) : null; for (const [k, n] of cards) n.classList.toggle('on', k === sel); if (to) pick(to); };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
    b.addEventListener('click', () => { if (moved) { moved = false; return; } pick(id); });
    return b;
  }
  function under(x, y, except) { let best = null, d = 1e9; for (const [k, n] of cards) { if (k === except) continue; const r = n.getBoundingClientRect(); if (x < r.left - 8 || x > r.right + 8 || y < r.top - 8 || y > r.bottom + 18) continue; const q = Math.hypot(x - (r.left + r.right)/2, y - (r.top + r.bottom)/2); if (q < d) { d = q; best = k; } } return best; }

  // 3D 카드의 위치에 단추를 겹친다
  function place() {
    if (!scene || !L.isOpen) return; const put = (n, id) => { const p = scene.project(id); n.style.left = `${p.x*100}%`; n.style.top = `${p.y*100}%`; n.style.width = `${p.w*100}%`; n.style.height = `${p.h*100}%`; };
    for (const [id, n] of cards) put(n, id); put(ui.slot, 'center');
  }

  function message(kind, title, lines = [], hint = null, acts = []) { ui.say.className = `say ${kind}`; ui.txt.replaceChildren(...(title ? [el('h2', '', title)] : []), ...lines.map((t) => el('p', '', t)), ...(hint ? [el('p', 'hint', hint)] : [])); ui.acts.replaceChildren(...acts); }
  function spotlight(ids) { for (const [id, n] of cards) n.classList.toggle('lit', ids.includes(id)); }

  function intro() {
    const s = S(), rest = s.missing(); misses = 0; spotlight([]); ui.slot.hidden = true; mode = 'link'; ui.slot.classList.remove('lit');
    if (s.linksDone()) { afterLinks(); return; }
    if (rest.length) message('', '두 단서를 골라 실로 잇는다', [`아직 찾지 못한 단서가 ${rest.length}개 있다. 살펴볼 곳: ${s.missingRooms().join(', ')}.`]);
    else message('', '두 단서를 골라 실로 잇는다', ['단서는 모두 모였다. 서로를 설명해 주는 두 개를 찾아 보자.']);
  }

  function select(id) {
    if (sel) { scene?.lift(sel, 0); cards.get(sel)?.classList.remove('on'); }
    sel = id; if (!id) return; scene?.lift(id, 1); cards.get(id)?.classList.add('on'); const c = CLUES[id];
    message('', c.title, [c.summary, '이어 볼 다른 단서를 고른다.'], null, [K.button('다시 보기', () => { K.parts.document?.open(id, { then: () => {} }); }, 'btn')]);
  }

  async function pick(id) {
    if (busy || mode !== 'link') return; K.sound('pin');
    if (!sel) { select(id); return; } if (sel === id) { select(null); intro0(); return; }
    const a = sel, s = S(), r = judge(a, id, { loop: state.loop, solved: s.links, misses, found: state.clues }); select(null); spotlight([]);
    if (r.ok) {
      misses = 0; busy = true; scene?.lift(a, 0.5); scene?.lift(id, 0.5); K.sound('thread'); s.solveLink(r.link.id); sync(); message('ok', r.link.result, [r.message]); await K.wait(0.9); scene?.lift(a, 0); scene?.lift(id, 0);
      if (r.link.id === 'l2_sofa') K.sound('thread_snap'); busy = false; if (s.linksDone()) { busy = true; await K.wait(1.9); busy = false; if (L.isOpen) afterLinks(); }
    } else { if (!r.again) { misses++; scene?.dropString(a, id); K.sound('thread_fall'); } message('no', r.again ? '이미 이어 둔 단서' : '이어지지 않는다', [r.message], r.hint); spotlight(r.spotlight); }
  }
  function intro0() { const m = misses; intro(); misses = m; }

  // 연결이 끝난 뒤: 4회차는 기억 순서, 5회차는 빈자리, 나머지는 바로 결론
  function afterLinks() {
    const s = S();
    if (s.solved()) { conclude(); return; }
    mode = 'extra';
    if (s.missing().length) { mode = 'link'; message('ok', '실은 모두 이어졌다', [`아직 보지 못한 것이 남아 있다. 살펴볼 곳: ${s.missingRooms().join(', ')}.`]); return; }
    if (state.loop === 4) {
      message('ok', '그날 밤의 장면이 떠오른다', ['흩어진 장면 네 개를 시간 순서로 놓아 보자.'], null, [K.button('장면을 늘어놓는다', () => K.parts.timeline?.open(() => { if (S().orderDone) conclude(); }), 'btn main')]);
    } else if (state.loop === 5) {
      ui.slot.hidden = false; ui.slot.classList.add('lit'); place(); message('ok', '보드 한가운데가 비어 있다', ['거울 속에서 본 얼굴의 사진을 그 자리에 놓는다.'], null, [K.button('내 사진을 놓는다', () => putPhoto(), 'btn main')]);
    }
    ui.acts.querySelector('button')?.focus({ preventScroll: true });
  }
  async function putPhoto() {
    if (mode !== 'extra' || state.loop !== 5 || busy) return; busy = true; ui.slot.hidden = true; K.sound('pin'); scene?.placeSelf(true); message('ok', '끊어져 있던 실이 모두 한곳으로 모인다', []); S().placePhoto(); await K.wait(3.0); busy = false; if (L.isOpen) conclude();
  }

  function conclude() {
    mode = 'done'; const c = CONCLUSIONS[state.loop]; spotlight([]); message('', null, []);
    const go = K.button(state.loop === 5 ? '현관으로 간다' : '불이 꺼진다', () => { go.disabled = true; S().completeLoop(); }, 'btn main'); ui.final.replaceChildren(el('h2', '', c.title), el('p', '', c.note), go); ui.final.classList.add('on'); scene?.setZoom(0.55); K.sound('conclusion'); go.focus({ preventScroll: true });
  }

  function onKey(e) { // 화살표로 가까운 카드로 옮긴다
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.code]; if (!d) return false;
    if (mode !== 'link') return true; const list = [...cards.values()], now = list.includes(document.activeElement) ? document.activeElement : null; if (!now) { list[0]?.focus(); return true; }
    const at = (n) => { const r = n.getBoundingClientRect(); return [(r.left + r.right)/2, (r.top + r.bottom)/2]; }, [x, y] = at(now); let best = null, score = 1e9;
    for (const n of list) { if (n === now) continue; const [a, b] = at(n), f = (a - x)*d[0] + (b - y)*d[1], s = Math.abs((a - x)*d[1]) + Math.abs((b - y)*d[0]); if (f > 6 && f + s*2.2 < score) { score = f + s*2.2; best = n; } } best?.focus(); return true;
  }

  build();
  const ro = new ResizeObserver(() => { if (scene && L.isOpen) { layout(); place(); } }); ro.observe(L.node); ro.observe(ui.say);
  K.parts.board = { open, close, get isOpen() { return !!L?.isOpen; }, get scene() { return scene; }, pick, conclude };
  return {
    update() { if (!L.isOpen || !scene) return; if (scene.moving) { place(); placed = false; } else if (!placed) { place(); placed = true; } },
    dispose() { ro.disconnect(); close({ look: false }); L.remove(); scene?.dispose(); getStage(K).dispose(); delete K.parts.board; K.release(); } };
}
