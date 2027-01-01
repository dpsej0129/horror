// 세션 5 화면들이 함께 쓰는 바탕: 색과 글꼴, 창(layer) 열고 닫기, 키 입력, 암전, 기다리기.
// 모듈마다 따로 등록되므로(core/boot.js) 같은 ctx 를 받은 모듈끼리는 이 파일의 kit 하나를 나눠 쓴다.
const kits = new WeakMap();

const CSS = `
.s5{--ink:#14100a;--soot:#0b0906;--bark:#2a2015;--dust:#8f8268;--linen:#d9cdb0;--lamp:#efdcae;--thread:#b03225;--sticky:#cdb266;
--sans:"Apple SD Gothic Neo","Pretendard","Noto Sans KR","NanumGothic","Malgun Gothic",sans-serif;
--serif:"Nanum Myeongjo","NanumMyeongjo","AppleMyungjo","Noto Serif KR","Batang",serif;
--hand:"Nanum Pen Script","나눔손글씨 펜","Gaegu","Nanum Myeongjo","NanumMyeongjo","AppleMyungjo","Batang",cursive;
position:absolute;inset:0;z-index:10;pointer-events:none;overflow:hidden;font:15px/1.6 var(--sans);color:var(--linen);word-break:keep-all;-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
.s5 *{box-sizing:border-box}
.s5 h1,.s5 h2,.s5 h3,.s5 p,.s5 ul{margin:0;padding:0;font-weight:inherit;list-style:none}
.s5-layer{position:absolute;inset:0;pointer-events:auto;opacity:0;transition:opacity .28s ease;outline:none}
.s5-layer.on{opacity:1}.s5-layer[hidden]{display:none}
.s5 button{font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;text-align:inherit}
.s5 button:disabled{cursor:default;opacity:.4}
.s5 :focus-visible{outline:2px solid var(--lamp);outline-offset:3px}
.s5 .btn{min-height:44px;padding:9px 20px;border:1px solid rgba(217,205,176,.38);border-radius:2px;background:rgba(20,16,10,.72);color:var(--linen);text-align:center;transition:background .15s,border-color .15s}
.s5 .btn:hover:not(:disabled){background:rgba(74,57,35,.72);border-color:rgba(239,220,174,.7)}
.s5 .btn.main{background:var(--linen);border-color:var(--linen);color:#1b140b}
.s5 .btn.main:hover:not(:disabled){background:var(--lamp);border-color:var(--lamp)}
.s5 kbd{font:600 11px/1 var(--sans);display:inline-block;padding:4px 6px;margin-left:8px;border:1px solid currentColor;border-radius:2px;opacity:.6}
.s5.touch kbd{display:none}
.s5-fade{position:absolute;inset:0;z-index:90;background:#000;opacity:0;pointer-events:none;transition:opacity .8s linear}
.s5-fade.on{pointer-events:auto}
@media (prefers-reduced-motion:reduce){.s5-layer{transition-duration:.01s}}
`;

const EXTRA_SETTINGS = () => ({
  subtitleSize: 1,                                   // 0.85 ~ 1.5
  reduceFlashing: matchMedia('(prefers-reduced-motion: reduce)').matches, // 점멸 줄이기 (귀신, 조명 담당도 읽는다)
  reduceScares: false,                               // 점프스케어 줄이기 (귀신 담당이 읽는다)
});

export function kit(ctx, engine) {
  const known = kits.get(ctx.events);
  if (known) { known.engine ??= engine; known.users++; return known; }

  const { events, state } = ctx;
  const container = engine?.container || engine?.renderer?.domElement?.parentElement || document.body;
  const root = document.createElement('div'); root.className = 's5';
  container.append(root);
  const styles = new Map();
  const touch = !!engine?.player?.touch || (matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0);
  root.classList.toggle('touch', touch);
  for (const [k, v] of Object.entries(EXTRA_SETTINGS())) if (state.settings[k] === undefined) state.settings[k] = v;

  const fadeEl = document.createElement('div'); fadeEl.className = 's5-fade'; root.append(fadeEl);
  const layers = [], timers = new Set();
  let lookLostAt = 0, lookTimer = 0, disposed = false;

  const K = {
    ctx, engine, events, state, root, touch, layers,
    users: 1,
    parts: {},   // story, ending, document, board, timeline, hud, menu 가 자기 자신을 넣는다
    speed: 1,    // 미리보기에서 빨리 넘길 때만 바꾼다

    css(id, text) { if (styles.has(id)) return; const s = document.createElement('style'); s.textContent = text; root.append(s); styles.set(id, s); },

    // el('p', 'cls', '글', { 'aria-live': 'polite' }, [자식])
    el(tag, cls = '', text = null, attrs = null, kids = null) {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text !== null) n.textContent = text;
      if (attrs) for (const [k, v] of Object.entries(attrs)) { if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v); }
      if (kids) n.append(...kids);
      return n;
    },
    button(text, onClick, cls = 'btn', key = null) {
      const b = K.el('button', cls, text, { type: 'button' });
      if (key) b.append(K.el('kbd', '', key));
      b.addEventListener('click', (e) => { e.stopPropagation(); onClick(e); });
      return b;
    },

    wait: (sec) => new Promise((done) => { const t = setTimeout(() => { timers.delete(t); if (!disposed) done(); }, sec*1000/K.speed); timers.add(t); }),

    // 화면 전체를 한 색으로 덮거나(1) 걷는다(0)
    // 화면이 검은 동안 기다린다: 적어도 sec 초, 그리고 엔진이 새 회차를 다 준비할 때까지. 그동안 플레이어와 귀신은 멈춰 있다
    async hold(sec) {
      const player = K.engine?.player, was = player?.frozen; if (player) player.frozen = true;
      try { await Promise.all([K.wait(sec), K.engine?.warming]); } finally { if (player && !was) player.frozen = false; }
    },
    async fade(to, sec = 0.8, color = '#000') {
      sec /= K.speed;
      if (to > 0) fadeEl.style.background = color;
      fadeEl.style.transitionDuration = `${sec}s`; fadeEl.classList.toggle('on', to > 0);
      void fadeEl.offsetWidth; fadeEl.style.opacity = to;
      await new Promise((r) => { const t = setTimeout(() => { timers.delete(t); if (!disposed) r(); }, sec*1000 + 30); timers.add(t); });
    },
    get dark() { return fadeEl.classList.contains('on'); },

    sound(id, position = state.player?.eye) { events.emit('sound:play', { id, position: position?.clone ? position.clone() : position }); },
    progressChanged() { engine?.saveGame?.(); },

    /* 창. 열 때 ui:open, 닫을 때 ui:close 를 한 번씩 짝지어 보낸다.
     * hooks: { label, live: 뒤의 3D 화면을 평소처럼 그릴지(엔딩의 대화), esc: 닫힘 여부 또는 함수, tab: 'close' | 'trap', onKey(e) → true 면 처리한 것, onClose() } */
    layer(cls, hooks = {}) {
      const node = K.el('section', `s5-layer ${cls}`, null, { role: 'dialog', 'aria-modal': 'true', 'aria-label': hooks.label || '', tabindex: '-1', hidden: true });
      root.append(node);
      let open = false, before = null, hideTimer = 0;
      const L = {
        node, hooks,
        get isOpen() { return open; },
        open(focus) {
          if (open) return; open = true; clearTimeout(hideTimer);
          before = document.activeElement;
          layers.at(-1)?.node.setAttribute('inert', '');
          layers.push(L); node.style.zIndex = 10 + layers.length; node.hidden = false; node.removeAttribute('inert');
          void node.offsetWidth; node.classList.add('on');
          events.emit('ui:open', { id: hooks.id, live: !!hooks.live });
          (focus || node.querySelector('[data-focus]') || node).focus({ preventScroll: true });
          K.parts.hud?.refresh();
        },
        // look: 닫은 뒤 마우스 시점을 되찾을지. 사용자가 직접 닫았을 때만 true
        close({ look = true } = {}) {
          if (!open) return; open = false;
          layers.splice(layers.indexOf(L), 1); layers.at(-1)?.node.removeAttribute('inert');
          node.classList.remove('on'); node.setAttribute('inert', '');
          hideTimer = setTimeout(() => { node.hidden = true; }, 300);
          if (before?.isConnected && root.contains(before)) before.focus?.({ preventScroll: true }); else if (node.contains(document.activeElement)) document.activeElement.blur();
          events.emit('ui:close', { id: hooks.id, live: !!hooks.live });
          hooks.onClose?.();
          K.parts.hud?.refresh();
          if (look && !layers.length) K.resumeLook();
        },
        remove() { L.close({ look: false }); clearTimeout(hideTimer); node.remove(); },
      };
      return L;
    },

    // Esc 로 마우스 고정이 풀린 직후에는 브라우저가 다시 고정하는 것을 막는다. 잠깐 기다렸다 요청한다.
    resumeLook() {
      clearTimeout(lookTimer);
      const left = 1450 - (performance.now() - lookLostAt);
      const ask = () => { if (!layers.length && !disposed) engine?.player?.requestLook?.(); };
      if (lookLostAt && left > 0) lookTimer = setTimeout(ask, left); else ask();
    },

    release() {
      if (--K.users > 0 || disposed) return;
      disposed = true; kits.delete(events);
      timers.forEach(clearTimeout); clearTimeout(lookTimer);
      window.removeEventListener('keydown', onKey, true); document.removeEventListener('pointerlockchange', onLock);
      root.remove();
    },
  };

  K.css('base', CSS);

  /* 키 입력. 엔진보다 먼저 받아서, 창을 닫은 E 키가 바로 다시 조사로 이어지지 않게 한다. */
  function trap(node, back) {
    const list = [...node.querySelectorAll('button:not(:disabled),input,select,[tabindex="0"]')].filter((n) => n.offsetParent !== null);
    if (!list.length) return;
    const k = list.indexOf(document.activeElement);
    list[(k + (back ? -1 : 1) + list.length*2) % list.length]?.focus();
  }
  function onKey(e) {
    if (e.metaKey || e.altKey || (e.ctrlKey && e.code !== 'ControlLeft')) return;
    const top = layers.at(-1);
    const eat = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if (top) {
      const input = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || '');
      if (e.code === 'Escape') { eat(); if (e.repeat) return; const { esc } = top.hooks; if (typeof esc === 'function') esc(); else if (esc !== false) top.close(); return; }
      if (e.code === 'Tab') { eat(); if (top.hooks.tab === 'close') { if (!e.repeat) (typeof top.hooks.esc === 'function' ? top.hooks.esc() : top.close()); } else trap(top.node, e.shiftKey); return; }
      if (!input && top.hooks.onKey?.(e)) { eat(); return; }
      if (/^(Key|Arrow)/.test(e.code) && !input) e.stopImmediatePropagation(); // 뒤의 게임으로 새지 않게
      return;
    }
    if (K.dark) { if (e.code === 'Tab' || e.code === 'Escape') eat(); return; }
    if (e.code === 'Tab') { eat(); if (!e.repeat) K.parts.story?.openBoard(); }
    else if (e.code === 'Escape' && !e.repeat) { eat(); K.parts.menu?.pause(); }
  }
  // 마우스가 고정된 상태의 Esc 는 keydown 이 오지 않고 고정만 풀린다
  let wasLocked = false;
  function onLock() {
    const locked = !!document.pointerLockElement;
    if (wasLocked && !locked && !layers.length && !K.dark && document.hasFocus()) { lookLostAt = performance.now(); K.parts.menu?.pause(); }
    wasLocked = locked;
  }
  window.addEventListener('keydown', onKey, true);
  document.addEventListener('pointerlockchange', onLock);

  kits.set(events, K);
  return K;
}

/* 제목 화면과 엔딩에 쓰는 시계. minutes 는 자정부터의 분. set() 으로 바늘을 옮긴다. */
export function clockFace(minutes = 610) {
  const ns = 'http://www.w3.org/2000/svg', node = (tag, attrs, parent) => { const n = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); parent?.append(n); return n; };
  const svg = node('svg', { viewBox: '-100 -100 200 200', 'aria-hidden': 'true', class: 's5-clock' }); node('circle', { r: 96, fill: 'none', stroke: 'currentColor', 'stroke-width': 2.5 }, svg);
  for (let k = 0; k < 60; k++) { const big = k % 5 === 0; node('line', { x1: 0, y1: -88, x2: 0, y2: big ? -76 : -84, stroke: 'currentColor', 'stroke-width': big ? 3 : 1.2, transform: `rotate(${k*6})` }, svg); }
  const hand = (len, w, back = 12) => node('path', { d: `M${-w/2} ${back}L${-w/2*0.7} ${-len}L${w/2*0.7} ${-len}L${w/2} ${back}Z`, fill: 'currentColor' }, svg);
  const hour = hand(46, 7), minute = hand(70, 5), second = node('path', { d: 'M0 18L0 -76', stroke: '#b03225', 'stroke-width': 1.8, class: 'sec' }, svg); node('circle', { r: 5, fill: 'currentColor' }, svg);
  svg.set = (min) => { hour.setAttribute('transform', `rotate(${min/2})`); minute.setAttribute('transform', `rotate(${min*6})`); }; svg.set(minutes); void second;
  return svg;
}
