// 미리보기 화면. 엔진과 등록된 방을 단독으로 실행해 확인한다. 게임 본편의 메뉴가 아니다.
import { createEngine } from '../core/engine.js';
import { QUALITY, QUALITY_LEVELS } from '../core/quality.js';
import { createRoom as emptyRoom } from '../rooms/_empty.js';
import { runWalkCheck } from '../core/walkcheck.js';
import { loopFromURL } from '../core/boot.js';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const NAMES = { living: '거실', kitchen: '주방', hall: '복도', jihun: '지훈 방', dohyun: '도현 방', bath: '욕실', board: '보드 방', seoyeon: '서연 방', entry: '현관' };

const query = new URLSearchParams(location.search);
const menu = $('#menu'), bar = $('#bar i'), status = $('#status'), logBox = $('#log'), subtitle = $('#subtitle');

async function main() {
  const engine = await createEngine({
    container: $('#game'), storageKey: 'horror.preview', quality: query.get('quality') || undefined,
    onProgress: (v) => { bar.style.width = `${Math.round(v*100)}%`; },
  });
  window.engine = engine; // 콘솔에서 만져 볼 수 있게
  const { events, state, player } = engine;

  const factories = [emptyRoom];
  for (const url of query.getAll('room')) factories.push((await import(new URL(url, new URL('..', import.meta.url)).href)).createRoom);
  for (const f of factories) engine.registerRoom(f);

  /* 이벤트 기록과 자막 확인 */
  let logOn = query.has('log'), subTimer = 0; logBox.hidden = !logOn;
  events.onAny((type, data) => {
    if (type === 'subtitle') { subtitle.textContent = data.speaker ? `${data.speaker}: ${data.text}` : data.text; subtitle.hidden = false; clearTimeout(subTimer); subTimer = setTimeout(() => { subtitle.hidden = true; }, 2600); }
    if (!logOn) return;
    const text = Object.entries(data || {}).map(([k, v]) => `${k}=${v?.isVector3 ? `${v.x.toFixed(1)},${v.z.toFixed(1)}` : typeof v === 'number' ? +v.toFixed(2) : v}`).join(' ');
    logBox.prepend(el('div', { textContent: `${type}  ${text}` })); while (logBox.childElementCount > 14) logBox.lastChild.remove();
  });

  /* 메뉴 */
  let open = true, started = false;
  events.emit('ui:open');
  const show = (v) => {
    if (open === v) return; open = v; menu.hidden = !v; $('#open').hidden = v;
    events.emit(v ? 'ui:open' : 'ui:close'); if (v) refresh(); else player.requestLook();
  };
  const begin = (fn) => { fn(); started = true; show(false); };
  const button = (text, onclick, cls = '') => el('button', { type: 'button', textContent: text, onclick, className: cls });
  const toggle = (text, get, set) => { const b = button(text, () => { set(!get()); paint(); }); const paint = () => b.setAttribute('aria-pressed', String(get())); paint(); return b; };

  let bright = false, debug = false;
  const base = { env: engine.scene.environmentIntensity, fog: engine.scene.fog.density };
  const setBright = (v) => { bright = v; engine.scene.environmentIntensity = v ? 2.4 : base.env; engine.scene.fog.density = v ? 0 : base.fog; };

  function refresh() {
    const s = state.settings;
    const range = (label, key, min, max, step) => { const i = el('input', { type: 'range', min, max, step, value: s[key], oninput: () => { state.setSetting(key, Number(i.value)); engine.resize(); } }); return el('label', {}, label, i); };
    const select = el('select', { onchange: () => { status.textContent = '재질을 다시 만드는 중'; setTimeout(() => { engine.setQuality(select.value); status.textContent = `현재 품질: ${QUALITY[engine.quality].label}`; }, 30); } },
      el('option', { value: 'auto', textContent: '자동' }), ...QUALITY_LEVELS.map((q) => el('option', { value: q, textContent: QUALITY[q].label })));
    select.value = s.quality;
    $('#main').replaceChildren(
      ...(started ? [button('계속하기', () => show(false), 'primary')] : []),
      button('처음부터', () => begin(() => engine.newGame({ loop: loopFromURL() ?? 1 })), started || engine.hasSave() ? '' : 'primary'),
      ...(!started && engine.hasSave() ? [button('이어하기', () => begin(() => engine.loadGame()), 'primary')] : []));
    $('#settings').replaceChildren(el('label', {}, '품질', select), range('밝기', 'brightness', 0.6, 1.6, 0.05), range('시점 감도', 'sensitivity', 0.3, 2.5, 0.05), range('화각', 'fov', 55, 80, 1),
      toggle('걸을 때 흔들림', () => state.settings.headBob, (v) => state.setSetting('headBob', v)));
    $('#rooms').replaceChildren(...Object.entries(engine.house.rooms).map(([id, r]) => button(NAMES[id] || id, () => {
      if (!started) { engine.newGame(); started = true; }
      player.teleport((r.x[0] + r.x[1])/2, (r.z[0] + r.z[1])/2, id === 'hall' ? 0 : player.yaw); show(false);
    })));
    $('#tools').replaceChildren(toggle('밝게 보기', () => bright, setBright), toggle('충돌 상자 보기', () => debug, (v) => { debug = v; engine.setDebug(v); }), toggle('이벤트 기록', () => logOn, (v) => { logOn = v; logBox.hidden = !v; }),
      button('걷기 점검', async (e) => {
        const b = e.currentTarget; b.disabled = true; const out = $('#result'); out.replaceChildren();
        events.emit('ui:close'); // 점검하는 동안에는 입력을 풀어 둔다
        const rows = await runWalkCheck(engine, { onLine: (r) => out.append(el('li', { className: r.ok ? 'ok' : 'bad', textContent: `${r.ok ? '통과' : '실패'}  ${r.name}${r.detail ? ` (${r.detail})` : ''}` })) });
        events.emit('ui:open'); b.disabled = false; window.checkResult = rows;
      }));
  }
  refresh();
  status.textContent = `현재 품질: ${QUALITY[engine.quality].label}`;
  $('#loading').hidden = true; $('#body').hidden = false;
  $('#open').onclick = () => show(true);
  let had = false;
  document.addEventListener('pointerlockchange', () => { const locked = !!document.pointerLockElement; if (had && !locked && !open) show(true); had = locked; });
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && started && !document.pointerLockElement) show(!open); });
  engine.start(); window.ready = true;
}

main().catch((err) => {
  console.error(err);
  $('#loading').hidden = true; status.textContent = `실행하지 못했습니다: ${err.message}`; window.ready = 'fail';
});
