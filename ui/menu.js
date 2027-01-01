// 시작 안내, 처음 화면, 설정, 일시정지, 조작 안내.
import { kit, clockFace } from './kit.js';
import { NOTICE, CONTROLS, LOOPS } from '../story/dialogue.js';

const CSS = `
.s5-menu{background:linear-gradient(90deg,rgba(8,6,4,.95) 0,rgba(8,6,4,.86) 36%,rgba(8,6,4,.30) 78%,rgba(8,6,4,.45));overflow:auto;overscroll-behavior:contain}
.s5-menu .col{min-height:100%;width:min(470px,100%);padding:calc(40px + env(safe-area-inset-top)) 24px calc(36px + env(safe-area-inset-bottom)) calc(clamp(24px,7vw,104px) + env(safe-area-inset-left));display:flex;flex-direction:column;justify-content:center;gap:6px}
.s5-menu h1{font:700 clamp(44px,6.4vw,78px)/1.12 var(--serif);letter-spacing:-.01em;color:var(--linen);margin-bottom:26px;white-space:nowrap}
.s5-menu[inert] .col,.s5-menu[inert] .s5-clock{visibility:hidden}
.s5-menu h2{font:600 28px/1.4 var(--serif);color:var(--lamp);margin-bottom:14px}
.s5-menu .item{display:block;width:100%;min-height:50px;padding:10px 2px;font-size:19px;border-bottom:1px solid rgba(217,205,176,.16);transition:color .15s,padding .15s}
.s5-menu .item:hover,.s5-menu .item:focus-visible{color:var(--lamp);padding-left:12px}
.s5-menu .item small{font-size:13px;color:#a4977b;margin-left:12px}
.s5-menu .note{margin-top:18px;font-size:13px;color:#a4977b}
.s5-clock{color:var(--linen)}
.s5-title .s5-clock{position:absolute;right:clamp(20px,9vw,150px);top:50%;width:min(44vh,34vw);transform:translateY(-50%);opacity:.34;pointer-events:none}
.s5-clock .sec{transform:rotate(191deg);animation:s5stuck 1s steps(1) infinite}
.s5.calm .s5-clock .sec{animation:none}
@keyframes s5stuck{0%{transform:rotate(191deg)}8%{transform:rotate(193.4deg)}16%{transform:rotate(191.4deg)}24%{transform:rotate(191deg)}}
.s5-notice{background:#0b0906}
.s5-notice .col{width:min(680px,100%);margin:0 auto;padding-left:24px;gap:14px}
.s5-notice p{font-size:18px;line-height:1.75;text-wrap:balance}.s5-notice p.help{font-size:15px;color:#b3a688;padding-top:14px;border-top:1px solid rgba(217,205,176,.18)}
.s5-notice .btn{align-self:flex-start;margin-top:12px;min-width:150px}
.s5-menu .set{display:grid;grid-template-columns:1fr minmax(150px,210px);gap:6px 18px;align-items:center}
.s5-menu .set label{padding:9px 0}
.s5-menu .set label small{display:block;font-size:12.5px;line-height:1.45;color:#a4977b}
.s5-menu input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:32px;background:transparent;cursor:pointer;margin:0}
.s5-menu input[type=range]::-webkit-slider-runnable-track{height:3px;background:rgba(217,205,176,.4)}
.s5-menu input[type=range]::-moz-range-track{height:3px;background:rgba(217,205,176,.4)}
.s5-menu input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:26px;margin-top:-12px;background:var(--linen);border:0;border-radius:1px}
.s5-menu input[type=range]::-moz-range-thumb{width:12px;height:26px;background:var(--linen);border:0;border-radius:1px}
.s5-menu select{font:inherit;color:var(--linen);background:#1b150d;border:1px solid rgba(217,205,176,.34);border-radius:2px;min-height:40px;width:100%;padding:0 8px}
.s5-menu .sw{justify-self:end;width:58px;height:32px;border:1px solid rgba(217,205,176,.45);border-radius:16px;position:relative;transition:background .15s}
.s5-menu .sw::after{content:"";position:absolute;left:4px;top:4px;width:22px;height:22px;border-radius:50%;background:#a4977b;transition:left .15s,background .15s}
.s5-menu .sw[aria-checked=true]{background:rgba(176,50,37,.75);border-color:#d8745c}.s5-menu .sw[aria-checked=true]::after{left:30px;background:#fff0dc}
.s5-menu .sample{margin:10px 0 4px;padding:10px 0;font-size:calc(19px*var(--sub,1));line-height:1.5}
.s5-menu .sample b{font-weight:600;color:var(--lamp);margin-right:.7em}
.s5-menu dl{display:grid;grid-template-columns:auto 1fr;gap:10px 26px;margin:0 0 20px}.s5-menu dt{color:var(--lamp);font-weight:600}.s5-menu dd{margin:0}
.s5-menu .back{margin-top:18px;align-self:flex-start}
.s5-menu .col.wide{width:min(560px,100%)}
@media (max-height:520px){.s5-menu .col{padding-top:16px;padding-bottom:16px;gap:0}.s5-menu h1{font-size:38px;margin-bottom:8px}.s5-menu h2{font-size:21px;margin-bottom:6px}.s5-menu .item{min-height:44px;font-size:16px;padding:7px 2px}.s5-notice .col{gap:8px}.s5-notice p{font-size:15px;line-height:1.55}.s5-notice p.help{font-size:13px;padding-top:8px}.s5-menu dl{gap:4px 22px;margin-bottom:8px;font-size:14px}.s5-menu .note{margin-top:8px}}
@media (max-width:640px){.s5-title .s5-clock{top:22%;right:24px;width:38vw}}
`;

function urlLoop() { const n = Number(new URLSearchParams(location.search).get('loop')); return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null; }

export function createSystem(ctx, engine) {
  const K = kit(ctx, engine), { state, el } = K; K.css('menu', CSS);
  const calm = () => K.root.classList.toggle('calm', !!state.settings.reduceFlashing); calm();
  const page = (cls, id, label, esc) => { const L = K.layer(`s5-menu ${cls}`, { id, label, esc, onKey: arrows }), col = el('div', 'col'); L.node.append(col); L.col = col; return L; };
  const item = (text, fn, note) => { const b = K.button(text, fn, 'item'); if (note) b.append(el('small', '', note)); return b; };
  function arrows(e) { // 위아래 화살표로 항목을 옮긴다
    if (e.code !== 'ArrowUp' && e.code !== 'ArrowDown') return false; const list = [...K.layers.at(-1).node.querySelectorAll('button,select,input')].filter((n) => n.offsetParent && !n.disabled), k = list.indexOf(document.activeElement); list[(k + (e.code === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus(); return true;
  }

  const notice = page('s5-notice', 'notice', NOTICE.title, () => {}), title = page('s5-title', 'title', '열 시 십 분', () => {}), paused = page('s5-pause', 'pause', '일시정지', () => paused.close()), options = page('s5-options', 'settings', '설정', () => options.close({ look: false })), help = page('s5-help', 'help', '조작 안내', () => help.close({ look: false })), ask = page('s5-ask', 'ask', '확인', () => ask.close({ look: false }));
  options.col.classList.add('wide');

  notice.col.append(el('h2', '', NOTICE.title), ...NOTICE.lines.map((t) => el('p', '', t)), el('p', 'help', NOTICE.help), K.button('확인했습니다', () => { K.sound('ui_click'); showTitle(); notice.close({ look: false }); }, 'btn main'));
  title.node.append(clockFace());

  function showTitle() {
    const loop = urlLoop(), saved = !loop && engine?.hasSave?.(), c = title.col; c.replaceChildren(el('h1', '', '열 시 십 분'));
    if (loop) c.append(item(`${loop}회차부터 시작`, () => begin(loop), LOOPS[loop].theme)); else if (saved) c.append(item('이어하기', resume), item('처음부터', () => confirm('저장된 진행을 지우고 처음부터 시작할까?', '지우고 시작한다', () => begin(1)))); else c.append(item('시작', () => begin(1)));
    c.append(item('설정', openOptions), item('조작 안내', openHelp));
    if (state.persistent === false) c.append(el('p', 'note', '이 브라우저에서는 저장할 수 없어, 창을 닫으면 진행이 사라집니다.'));
    title.open(c.querySelector('.item'));
  }
  async function leaveTitle(run) { K.sound('ui_start'); await K.fade(1, 0.7); K.parts.story?.reset(); K.parts.ending?.reset(); ask.close({ look: false }); title.close({ look: false }); run(); K.resumeLook(); await Promise.all([K.wait(0.5), engine?.warming]); if (!state.flags.story_ending) await K.fade(0, 1.6); }
  const begin = (loop) => leaveTitle(() => engine.newGame({ loop })), resume = () => leaveTitle(() => { if (!engine.loadGame()) engine.newGame({ loop: 1 }); });
  function confirm(text, yes, fn) { ask.col.replaceChildren(el('h2', '', text), item(yes, fn), item('돌아간다', () => ask.close({ look: false }))); ask.open(ask.col.querySelectorAll('.item')[1]); }

  /* 일시정지 */
  paused.col.append(el('h2', '', '일시정지'), item('계속하기', () => paused.close()), item('설정', openOptions), item('조작 안내', openHelp), item('처음 화면으로', toTitle, '진행은 저장됩니다'));
  function pause() { if (paused.isOpen || title.isOpen || notice.isOpen || !K.parts.story?.playing) return; paused.open(paused.col.querySelector('.item')); }
  function toTitle() { engine?.saveGame?.(); K.parts.story?.reset(); K.parts.ending?.reset(); K.layers.slice().reverse().forEach((l) => l.close({ look: false })); showTitle(); }

  /* 설정 */
  function openOptions() {
    const s = state.settings, grid = el('div', 'set'), c = options.col; let n = 0;
    const row = (text, note, control) => { const id = `s5-set-${n++}`, l = el('label', '', text, { for: id }); if (note) l.append(el('small', '', note)); control.id = id; grid.append(l, control); };
    const range = (text, key, min, max, step, after) => { const i = el('input', '', null, { type: 'range', min, max, step }); i.value = s[key]; i.oninput = () => { state.setSetting(key, Number(i.value)); after?.(); }; row(text, null, i); };
    const toggle = (text, note, key, after) => { const b = el('button', 'sw', null, { type: 'button', role: 'switch', 'aria-checked': String(!!s[key]), 'aria-label': text }); b.onclick = () => { state.setSetting(key, !s[key]); b.setAttribute('aria-checked', String(s[key])); after?.(); }; row(text, note, b); };
    const sample = el('p', 'sample'); sample.append(el('b', '', '자막'), '이 크기로 보입니다.'); const size = () => { K.root.style.setProperty('--sub', s.subtitleSize); K.parts.hud?.refresh(); }; size();
    range('시점 감도', 'sensitivity', 0.3, 2.5, 0.05); range('음량', 'volume', 0, 1, 0.05); range('밝기', 'brightness', 0.6, 1.6, 0.05); range('자막 크기', 'subtitleSize', 0.85, 1.5, 0.05, size);
    toggle('점멸 줄이기', '깜빡이는 빛 대신 천천히 어두워집니다', 'reduceFlashing', calm); toggle('점프스케어 줄이기', '갑자기 튀어나오는 연출과 큰 소리를 줄입니다', 'reduceScares');
    toggle('걸을 때 흔들림', null, 'headBob'); toggle('위아래 시점 반전', null, 'invertY');
    const q = el('select'); for (const [v, t] of [['auto', '자동'], ['high', '높음'], ['medium', '중간'], ['low', '낮음']]) q.append(el('option', '', t, { value: v })); q.value = s.quality; q.onchange = () => { q.disabled = true; setTimeout(() => { engine?.setQuality?.(q.value); q.disabled = false; q.focus(); }, 40); }; row('화면 품질', '바꾸면 잠시 멈출 수 있습니다', q);
    c.replaceChildren(el('h2', '', '설정'), grid, sample, K.button('돌아가기', () => options.close({ look: false }), 'btn back')); options.open(grid.querySelector('input'));
  }

  /* 조작 안내 */
  function openHelp() { const list = el('dl'); for (const [k, v] of K.touch ? CONTROLS.touch : CONTROLS.pc) list.append(el('dt', '', k), el('dd', '', v)); help.col.replaceChildren(el('h2', '', '조작 안내'), list, el('p', 'note', '귀신이 가까우면 옷장이나 침대 밑에 숨는다. 잡혀도 찾은 단서는 그대로 남는다.'), K.button('돌아가기', () => help.close({ look: false }), 'btn back')); help.open(help.col.querySelector('.back')); }

  // 다른 앱으로 넘어가면 멈춘다
  const onHide = () => { if (document.hidden && !K.layers.length && !K.dark) pause(); }; document.addEventListener('visibilitychange', onHide);
  K.parts.menu = { pause, showTitle, get isOpen() { return [notice, title, paused, options, help, ask].some((l) => l.isOpen); }, get titleOpen() { return title.isOpen || notice.isOpen; }, begin, resume };
  notice.open(notice.col.querySelector('.btn'));
  return { dispose() { document.removeEventListener('visibilitychange', onHide); [ask, help, options, paused, title, notice].forEach((l) => l.remove()); delete K.parts.menu; K.release(); } };
}
