// 귀신, 숨기, 소리를 시험하는 미리보기. 옷장과 침대는 임시이고, 실제 방은 ?room=rooms/jihun.js 처럼 넣어 볼 수 있다.
import { createEngine } from '../core/engine.js';
import { QUALITY, QUALITY_LEVELS } from '../core/quality.js';
import { createSystem as audio } from '../audio/audio.js';
import { createSystem as hide } from '../player/hide.js';
import { createSystem as ghost } from '../ghost/ai.js';
import { createSystem as scares } from '../ghost/scares.js';
import { previewRooms } from './s6_rooms.js';
import { checkPaths, checkChase } from './s6_check.js';
import { createStudio } from './s6_studio.js';

const $ = (s) => document.querySelector(s), query = new URLSearchParams(location.search);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const STATES = [['hidden', '숨음'], ['wander', '배회'], ['suspect', '의심'], ['chase', '추격'], ['search', '수색'], ['vanish', '사라짐']], NAME = { ...Object.fromEntries(STATES), caught: '잡힘' };
const LINES = [['익명의 목격자', '그날 밤 열 시 십 분, 문이 열리는 소리를 들었습니다.'], ['나', '여기에… 누가 있었던 것 같은데.'], ['서연', '나는 거기 없었어.']];

async function main() {
  const engine = await createEngine({ container: $('#game'), storageKey: 'preview.s6', quality: query.get('quality') || undefined, onProgress: (v) => { $('#bar i').style.width = `${Math.round(v*90)}%`; } });
  window.engine = engine; const { events, state, player, shell } = engine;
  for (const f of Object.values(previewRooms)) engine.registerRoom(f);
  for (const url of query.getAll('room')) engine.registerRoom((await import(new URL(url, new URL('..', import.meta.url)).href)).createRoom);
  const studio = createStudio(engine); window.studio = studio; for (const s of [studio.system, audio, hide, ghost, scares]) engine.registerSystem(s);
  await engine.ghost.body.ready; $('#bar i').style.width = '100%';

  const button = (text, onclick, props = {}) => el('button', { type: 'button', textContent: text, onclick, ...props });
  const toggle = (text, key) => { const b = button(text, () => { state.setSetting(key, !state.settings[key]); paint(); }), paint = () => b.setAttribute('aria-pressed', String(!!state.settings[key])); paint(); return b; };
  const G = () => engine.ghost, spots = () => [...engine.rooms.values()].flatMap((r) => r.hideSpots), leave = () => { if (player.pose) player.leavePose(); };
  const loop = (n) => { target(null); engine.newGame({ loop: n }); };

  /* 귀신 상태. 플레이어에게서 보이지 않는 곳에 나타나고, 길을 따라온다 */
  $('#states').replaceChildren(...STATES.map(([id, name], k) => button(`${k + 1} ${name}`, () => setState(id), { id: `s-${id}` })), button('7 바로 앞에서 추격', () => front()));
  function setState(id) { target(null); if (!G().rule.hunt) engine.startLoop(3); G().setState(id); }
  function front() { target(null); if (!G().rule.hunt) engine.startLoop(3); const f = state.player.forward, p = state.player.position, i = G().nav.nearest(p.x + f.x*3.2, p.z + f.z*3.2); G().setState('chase', { at: { x: G().nav.X(i), z: G().nav.Z(i) } }); }
  $('#loops').replaceChildren(...[1, 2, 3, 4, 5].map((n) => button(`${n}회차`, () => loop(n), { id: `l-${n}` })));

  /* 목표 이미지와 같은 자리 */
  const over = $('#target'); function target(n, view = null) { if (!view) { studio.clear(); G().setPeaceful?.(0); } over.hidden = !n; if (n) over.src = `../docs/target/${n}.png`; $('#mix').disabled = !n; over.style.opacity = $('#mix').value; }
  const scenes = {
    '04': () => { loop(1); player.teleport(3.3, -5.0, 0); player.pitch = -0.02; engine.scares.startSight(); target('04'); },
    10: () => { loop(3); const s = spots().find((q) => q.type === 'wardrobe'); shell.setDoor('door_jihun', true); player.teleport(s.exitPosition.x, s.exitPosition.z, Math.atan2(-s.viewDirection.x, -s.viewDirection.z)); player.hide(s); setTimeout(() => G().stage({ position: { x: 2.22, z: -8.40 }, yaw: -Math.PI/2 - 0.12, fade: 1.2, soft: 0.75, gloom: 0.75 }), 900); target('10'); },
    13: () => { loop(3); studio.full(); target('13', true); }, 14: () => { loop(3); studio.face(); target('14', true); },
    // 추격하는 순간을 복도에서 멈춰 세워 본다. 한 걸음의 가장 큰 자세에서 멈춘다
    15: () => { loop(3); player.teleport(3.3, -9.9, 0); player.pitch = -0.20; const g = G(); let t = 0; g.stage({ position: { x: 3.3, z: -15.0 }, lookAt: { x: 3.3, z: -8 }, fade: 0.2, ...g.CHASE_LOOK }); studio.show({ eye: [3.3, 1.40, -9.9], look: [3.3, 0.86, -11.8], fov: 52, tick(dt) { t += dt; const z = Math.min(-11.92, -15 + t*2.4); g.stage({ position: { x: 3.32, z }, moving: 2.4, hold: z >= -11.92 }); if (z >= -11.92) g.body.pose.phase = Math.PI/2; } }); target('15', true); },
    16: () => { loop(5); player.teleport(3.3, -12.6, 0); player.toggleFlashlight(false); const g = G(); engine.rooms.get('entry')?.setEnding?.(true, { instant: true }); shell.setDoor('door_front', true, { instant: true }); g.showSeoyeon({ position: [3.3, 0, -15.1], lookAt: [3.3, 1.5, -12], fade: 0.5 }); g.setPeaceful(0.56); $('#peace').value = 0.56; studio.show({ eye: [3.3, 1.40, -9.6], look: [3.3, 0.90, -15.1], fov: 21 }); target('16', true); },
  };
  $('#scenes').replaceChildren(button('복도 끝의 형체 (04)', scenes['04']), button('옷장 안에서 (10)', scenes[10]), button('전신 (13)', scenes[13]), button('얼굴 (14)', scenes[14]), button('추격 (15)', scenes[15]), button('성불 (16)', scenes[16]), button('귀신 세워 보기', () => { target(null); leave(); G().dismiss({ fade: 0.01 }); const f = state.player.forward, p = state.player.position; G().stage({ position: { x: p.x + f.x*1.7, z: p.z + f.z*1.7 }, lookAt: p, fade: 0.4, soft: 0.2, follow: true }); }), button('치우기', () => { target(null); G().dismiss({ fade: 0.5 }); }));
  $('#peace').oninput = () => { if (!G().staged) scenes[16](); G().setPeaceful(Number($('#peace').value)); };
  $('#mix').oninput = () => { over.style.opacity = $('#mix').value; };

  /* 숨기 */
  const goHide = (type, inside) => { target(null); leave(); const p = state.player.position, s = spots().filter((q) => q.type === type).sort((a, b) => a.exitPosition.distanceTo(p) - b.exitPosition.distanceTo(p))[0]; if (!s) return; player.teleport(s.exitPosition.x, s.exitPosition.z, Math.atan2(s.viewDirection.x, s.viewDirection.z)); if (inside) player.hide(s); };
  $('#hide').replaceChildren(button('옷장 앞으로', () => goHide('wardrobe')), button('침대 앞으로', () => goHide('bed')), button('옷장에 숨기', () => goHide('wardrobe', true)), button('침대 밑에 숨기', () => goHide('bed', true)), button('나오기', leave));

  /* 설정 */
  const range = (label, key, min, max) => { const i = el('input', { type: 'range', min, max, step: 0.05, value: state.settings[key], oninput: () => state.setSetting(key, Number(i.value)) }); return el('label', {}, label, i); };
  const quality = el('select', { onchange: () => engine.setQuality(quality.value) }, el('option', { value: 'auto', textContent: '자동' }), ...QUALITY_LEVELS.map((q) => el('option', { value: q, textContent: QUALITY[q].label }))); quality.value = state.settings.quality;
  let paused = false; const pause = button('문서 읽는 중으로 두기', () => { paused = !paused; events.emit(paused ? 'ui:open' : 'ui:close'); pause.setAttribute('aria-pressed', String(paused)); });
  $('#settings').replaceChildren(el('div', { className: 'row' }, toggle('점멸 줄이기', 'reduceFlashing'), toggle('점프스케어 줄이기', 'reduceScares'), pause), range('음량', 'volume', 0, 1.5), range('밝기', 'brightness', 0.6, 1.6), el('label', {}, '품질', quality));

  /* 소리 */
  const list = el('select', { ariaLabel: '소리' }), fill = () => { const S = engine.audio.start() && engine.audio.synth; if (S && !list.childElementCount) list.append(...Object.keys(S.SOUNDS).map((id) => el('option', { value: id, textContent: id }))); return S; };
  const ahead = () => { const p = state.player.eye.clone(), f = state.player.forward; return p.add({ x: f.x*2, y: 0, z: f.z*2 }); };
  $('#sounds').replaceChildren(el('div', { className: 'row' }, list, button('재생', () => { if (fill()) engine.audio.play(list.value, ahead()); }), button('오른쪽 뒤에서', () => { if (fill()) { const f = state.player.forward, p = state.player.eye.clone(); engine.audio.play(list.value, p.add({ x: -f.z*2 - f.x*2, y: 0, z: f.x*2 - f.z*2 })); } })), el('div', { className: 'row' }, ...LINES.map(([who, text]) => button(who, () => { fill(); events.emit('subtitle', { speaker: who, text }); }))));
  addEventListener('pointerdown', () => setTimeout(fill, 50), { once: true });

  /* 자동 점검 */
  const result = $('#result'); let busy = false; const check = (name, job) => async () => { if (busy) return; busy = true; target(null); const line = el('li', { textContent: `${name}: 시작` }); result.prepend(line); try { const rows = await job((s) => { line.textContent = `${name}: ${s}`; }); line.replaceWith(...rows.map(([ok, text]) => el('li', { className: ok ? 'ok' : 'bad', textContent: `${ok ? '통과' : '확인 필요'}  ${text}` }))); } catch (e) { console.error(e); line.className = 'bad'; line.textContent = `${name}: 오류 ${e.message}`; } busy = false; };
  const checks = { paths: check('길', (say) => checkPaths(engine, say)), calm: check('추격', (say) => checkChase(engine, { mode: 'calm', games: Number(query.get('games')) || 12 }, say)), panic: check('추격', (say) => checkChase(engine, { mode: 'panic', games: Number(query.get('games')) || 12 }, say)) }; window.checks = checks;
  $('#checks').replaceChildren(button('길과 벽', checks.paths), button('피할 수 있는지', checks.calm), button('허둥대면 잡히는지', checks.panic));

  /* 지도와 상태 */
  const map = $('#map'), c = map.getContext('2d'), rooms = Object.values(engine.house.rooms), K = 11, X = (x) => (x + 3.9)*K, Z = (z) => (0.5 - z)*0 + (z + 16.7)*K; map.width = 12.4*K*2; map.height = 17.2*K*2; map.style.width = `${12.4*K}px`; map.style.height = `${17.2*K}px`; c.scale(2, 2);
  const css = getComputedStyle(document.documentElement), ink = css.getPropertyValue('--ink'), dim = css.getPropertyValue('--line'), hot = css.getPropertyValue('--hot'), arrow = (x, z, dx, dz, color) => { c.strokeStyle = c.fillStyle = color; c.lineWidth = 1.5; c.beginPath(); c.arc(X(x), Z(z), 3.2, 0, 7); c.fill(); c.beginPath(); c.moveTo(X(x), Z(z)); c.lineTo(X(x + dx*0.8), Z(z + dz*0.8)); c.stroke(); };
  function draw() {
    const g = G(), p = state.player; c.clearRect(0, 0, 400, 400); c.strokeStyle = dim; c.lineWidth = 1; for (const r of rooms) c.strokeRect(X(Math.min(...r.x)), Z(Math.min(...r.z)), Math.abs(r.x[1] - r.x[0])*K, Math.abs(r.z[1] - r.z[0])*K);
    c.strokeStyle = ink; c.lineWidth = 2; for (const d of shell.doors) { const s = d.segment; c.globalAlpha = d.angle > 0.05 ? 0.45 : 1; c.beginPath(); c.moveTo(X(s.ax), Z(s.az)); c.lineTo(X(s.bx), Z(s.bz)); c.stroke(); } c.globalAlpha = 1; c.fillStyle = dim; for (const s of spots()) c.fillRect(X(s.position.x) - 3, Z(s.position.z) - 3, 6, 6);
    if (g.route && g.speed > 0.05) { c.strokeStyle = hot; c.lineWidth = 1; c.beginPath(); g.route.forEach((i, k) => (k ? c.lineTo(X(g.nav.X(i)), Z(g.nav.Z(i))) : c.moveTo(X(g.nav.X(i)), Z(g.nav.Z(i))))); c.stroke(); }
    if (g.opacity > 0.02 || g.omen) { c.globalAlpha = Math.max(0.35, g.opacity); arrow(g.position.x, g.position.z, Math.sin(g.info.yaw), Math.cos(g.info.yaw), hot); c.globalAlpha = 1; } arrow(p.position.x, p.position.z, p.forward.x, p.forward.z, ink);
    const stage = engine.scares.caught ? '잡힘' : g.omen > 0 ? '예고' : g.staged ? '연출' : NAME[g.state];
    $('#now').textContent = `${state.loop}회차  ${stage}  거리 ${g.opacity > 0.02 ? g.distance.toFixed(1) : '-'} m  의심 ${Math.round(Math.min(1, g.suspicion)*100)}%${g.slowed ? '  막다른 곳이라 걸어옴' : ''}${g.trapped && g.state === 'chase' ? '  잡지 않음' : ''}  놀람 ${engine.scares.jumps}/2${p.hidden ? '  숨어 있음' : ''}`;
    for (const [id] of STATES) $(`#s-${id}`).setAttribute('aria-pressed', String(g.state === id && !g.staged)); for (let n = 1; n < 6; n++) $(`#l-${n}`).setAttribute('aria-pressed', String(state.loop === n));
  }
  setInterval(draw, 100);

  let sub = 0; events.on('subtitle', ({ speaker, text }) => { const s = $('#subtitle'); s.textContent = speaker ? `${speaker}: ${text}` : text; s.hidden = false; clearTimeout(sub); sub = setTimeout(() => { s.hidden = true; }, 5000); });
  const panel = $('#panel'), show = (v) => { panel.hidden = !v; $('#open').textContent = v ? '닫기' : '메뉴'; }; $('#open').onclick = () => show(panel.hidden); show(innerWidth > 760); $('#open').hidden = false;
  addEventListener('keydown', (e) => { if (e.target.matches?.('input, select') || e.repeat) return; const n = Number(e.key); if (n >= 1 && n <= 6) setState(STATES[n - 1][0]); else if (n === 7) front(); else if (e.key === 'h' || e.key === 'H' || e.key === 'ㅗ') show(panel.hidden); });
  $('#loading').hidden = true; engine.newGame({ loop: Number(query.get('loop')) || 3 }); engine.start(); window.scenes = scenes; window.ready = true;
}
main().catch((e) => { console.error(e); $('#loading').textContent = `실행하지 못했습니다: ${e.message}`; });
