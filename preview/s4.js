// 세션 4 미리보기: 침실 세 개를 걸어 다니며 1~5회차를 바꿔 본다. 게임 본편의 메뉴가 아니다.
// 주소: ?loop=3 시작 회차, ?quality=low|medium|high, ?room=rooms/hall.js 다른 방도 함께 넣기(여러 번 가능), ?log
import { createEngine } from '../core/engine.js';
import { QUALITY, QUALITY_LEVELS } from '../core/quality.js';
import { resolveCircle } from '../core/player.js';
import { runWalkCheck } from '../core/walkcheck.js';
import { loopFromURL } from '../core/boot.js';

const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const ROOMS = { jihun: '잠긴 기억의 방', dohyun: '도현의 방', seoyeon: '서연의 방' };
const START = { jihun: [2.05, -8.25, 1.75], dohyun: [3.35, -12.6, 1.62], seoyeon: [3.35, -11.6, -1.57] }; // x, z, 방향
// 목표 이미지에서 되짚어 구한 카메라: 위치, 방향, 기울기, 화각
export const VIEWS = {
  jihun: { image: '06', eye: [2.459, 1.22, -8.102], yaw: 1.691, pitch: -0.163, fov: 66, flash: false },
  seoyeon: { image: '07', eye: [3.77, 1.51, -11.6], yaw: -1.266, pitch: -0.177, fov: 52.2, flash: false },
  dohyun: { image: '08', eye: [3.561, 1.483, -12.768], yaw: 1.715, pitch: -0.254, fov: 56.68, flash: true },
};
const query = new URLSearchParams(location.search);

/* 숨는 곳 점검: 나오는 자리가 막히지 않았는지, 눈이 벽 속에 있지 않은지, 시선 앞이 트여 있는지 */
function checkHideSpots(engine) {
  const { THREE, shell } = engine, rows = [], p = new THREE.Vector3(), ray = new THREE.Ray(), hit = new THREE.Vector3(), caster = new THREE.Raycaster();
  for (const room of engine.rooms.values()) for (const s of room.hideSpots) {
    const bad = [], q = p.copy(s.exitPosition).setY(0).clone(); resolveCircle(q, 0.23, engine.world.boxes(), engine.world.segments());
    if (q.distanceTo(p) > 0.002) bad.push(`나오는 자리가 ${(q.distanceTo(p)*100).toFixed(0)}cm 겹침`);
    if (engine.roomAt(s.exitPosition.x, s.exitPosition.z) !== room.id || engine.roomAt(s.position.x, s.position.z) !== room.id) bad.push('방 밖에 있음');
    if (shell.solids.some((b) => b.distanceToPoint(s.position) < 0.05)) bad.push('눈이 벽에 붙음');
    ray.set(s.position, s.viewDirection.clone().normalize()); let near = Infinity;
    for (const b of [...shell.solids, ...room.colliders.filter((c) => c.hideSpot !== s.id && !c.containsPoint(s.position))]) if (ray.intersectBox(b, hit)) near = Math.min(near, hit.distanceTo(s.position));
    if (near < 0.9) bad.push(`시선 앞 ${near.toFixed(2)}m 에 벽이나 가구`);
    // 눈 둘레 7cm 안에 실제 물체의 면이 있는지 여러 방향으로 확인한다
    room.group.updateMatrixWorld(true); const solids = []; room.group.traverseVisible((o) => { if (o.isMesh && o.name !== 'zone' && !/dust|beam|Wear/.test(o.name)) solids.push(o); });
    let touch = Infinity; for (let k = 0; k < 26; k++) { const y = 1 - (k + 0.5)/13, r = Math.sqrt(1 - y*y), a = k*2.39996; caster.set(s.position, ray.direction.clone().set(Math.cos(a)*r, y, Math.sin(a)*r)); caster.near = 0; caster.far = 0.07; const h = caster.intersectObjects(solids, false)[0]; if (h) touch = Math.min(touch, h.distance); }
    if (touch < Infinity) bad.push(`눈앞 ${(touch*100).toFixed(1)}cm 에 물체`);
    rows.push({ name: s.id, ok: !bad.length, detail: bad.join(', ') || `앞이 ${near.toFixed(1)}m 트임` });
  }
  return rows;
}

async function main() {
  const engine = await createEngine({ container: $('#game'), storageKey: 'preview.s4', quality: query.get('quality') || undefined, onProgress: (v) => { $('#progress i').style.width = `${Math.round(v*85)}%`; } });
  window.engine = engine;
  const { events, state, player } = engine;
  const files = [...Object.keys(ROOMS).map((id) => `rooms/${id}.js`), ...query.getAll('room')];
  $('#status').textContent = '가구를 놓는 중';
  for (const [k, file] of files.entries()) {
    try { const m = await import(new URL(file, new URL('..', import.meta.url)).href); const t = performance.now(); engine.registerRoom(m.createRoom); console.log(`[t] ${file} ${(performance.now() - t).toFixed(0)}ms`); } catch (err) { console.error(`[s4] ${file}`, err); }
    $('#progress i').style.width = `${85 + 15*(k + 1)/files.length}%`; await new Promise((r) => setTimeout(r));
  }

  /* 이벤트 기록과 자막 */
  const logBox = $('#log'), subtitle = $('#subtitle'); let logOn = query.has('log'), subTimer = 0; logBox.hidden = !logOn;
  events.onAny((type, data) => {
    if (type === 'subtitle') { subtitle.textContent = data.speaker ? `${data.speaker}: ${data.text}` : data.text; subtitle.hidden = false; clearTimeout(subTimer); subTimer = setTimeout(() => { subtitle.hidden = true; }, 2600); }
    if (!logOn || type === 'player:noise' || (type === 'sound:play' && /^step/.test(data.id))) return;
    logBox.append(el('div', { textContent: `${type}  ${Object.entries(data || {}).map(([k, v]) => `${k}=${v?.isVector3 ? `${v.x.toFixed(1)},${v.z.toFixed(1)}` : v}`).join(' ')}` })); while (logBox.childElementCount > 12) logBox.firstChild.remove();
  });

  /* 화면 */
  const menu = $('#menu'), bar = $('#bar'); let open = true, started = false;
  events.emit('ui:open');
  // look: 닫으면서 마우스를 화면에 잠근다. 목표 시점에서는 잠그지 않아 위쪽 버튼을 누를 수 있다
  const show = (v, look = true) => { if (open === v) return; open = v; menu.hidden = !v; bar.hidden = v; events.emit(v ? 'ui:open' : 'ui:close'); if (v) refresh(); else if (look) player.requestLook(); paintBar(); };
  const button = (text, onclick, props = {}) => el('button', { type: 'button', textContent: text, onclick, ...props });
  const begin = () => { if (started) return; engine.newGame({ loop: loopFromURL() ?? 1 }); started = true; };
  const setLoop = (n) => { begin(); engine.startLoop(n); paintBar(); };
  const goRoom = (id) => { begin(); restoreView(); const [x, z, yaw] = START[id]; engine.shell.setDoor(`door_${id}`, true); player.leavePose(); player.teleport(x, z, yaw); show(false); paintBar(); };
  let fixed = null; // 목표 시점으로 고정한 상태
  function restoreView() { if (!fixed) return; fixed = null; player.frozen = false; state.setSetting('fov', 66); engine.resize(); player.hand.visible = true; }
  function goView(id) {
    begin(); restoreView(); const v = VIEWS[id]; if (id !== 'jihun') engine.shell.setDoor(`door_${id}`, true);
    state.setSetting('fov', v.fov); engine.resize(); player.toggleFlashlight(v.flash); player.teleport(v.eye[0], v.eye[2], v.yaw, v.pitch); fixed = v; show(false, false); player.frozen = true;
  }
  // 고정한 동안에는 매 프레임 카메라를 목표 자리에 둔다
  engine.registerSystem(() => ({ update() { if (!fixed || open) return; const c = engine.camera; c.position.set(...fixed.eye); c.rotation.set(fixed.pitch, fixed.yaw, 0); c.updateMatrixWorld(true); } }));

  const loopButtons = (after) => [1, 2, 3, 4, 5].map((n) => { const b = button(`${n}회차`, () => { setLoop(n); after?.(); }); b.setAttribute('aria-pressed', String(started && state.loop === n)); return b; });
  function paintBar() {
    bar.replaceChildren(
      el('div', { className: 'row' }, ...loopButtons()),
      el('div', { className: 'row' }, ...Object.entries(ROOMS).map(([id, name]) => button(name, () => goRoom(id)))),
      button(fixed ? '시점 풀기' : '메뉴', () => { if (fixed) { restoreView(); paintBar(); } else show(true); }));
  }
  const paint = (rows) => $('#result').replaceChildren(...rows.map((r) => el('li', { className: r.ok ? 'ok' : 'bad', textContent: `${r.ok ? '통과' : '실패'}  ${r.name}${r.detail ? ` (${r.detail})` : ''}` })));
  let debug = false, bright = false; const base = engine.scene.environmentIntensity;
  const toggle = (text, get, set) => { const b = button(text, () => { set(!get()); b.setAttribute('aria-pressed', String(get())); }); b.setAttribute('aria-pressed', String(get())); return b; };
  function refresh() {
    $('#start').replaceChildren(button(started ? '계속하기' : '시작', () => { if (started) show(false); else goRoom('jihun'); }, { className: 'primary' }));
    $('#loops').replaceChildren(...loopButtons(refresh)); $('#rooms').replaceChildren(...Object.entries(ROOMS).map(([id, name]) => button(name, () => goRoom(id))));
    $('#views').replaceChildren(...Object.entries(VIEWS).map(([id, v]) => button(`${v.image}번 ${ROOMS[id]}`, () => goView(id))));
    $('#hides').replaceChildren(...[...engine.rooms.values()].flatMap((r) => r.hideSpots.map((s) => button(`${ROOMS[r.id]} ${s.type === 'bed' ? '침대 밑' : '옷장'}`, () => { goRoom(r.id); player.teleport(s.exitPosition.x, s.exitPosition.z, 0); player.hide(s); }))));
    const quality = el('select', { ariaLabel: '품질', onchange: () => { $('#status').textContent = '재질을 다시 만드는 중'; setTimeout(() => { engine.setQuality(quality.value); $('#status').textContent = `현재 품질: ${QUALITY[engine.quality].label}`; }, 30); } }, el('option', { value: 'auto', textContent: '품질 자동' }), ...QUALITY_LEVELS.map((q) => el('option', { value: q, textContent: `품질 ${QUALITY[q].label}` })));
    quality.value = state.settings.quality;
    $('#tools').replaceChildren(quality, toggle('밝게 보기', () => bright, (v) => { bright = v; engine.scene.environmentIntensity = v ? 1.6 : base; }), toggle('충돌 상자 보기', () => debug, (v) => { debug = v; engine.setDebug(v); }), toggle('이벤트 기록', () => logOn, (v) => { logOn = v; logBox.hidden = !v; }),
      button('단서 되돌리기', () => { state.clues.length = 0; delete state.flags.jihun_mirror; setLoop(state.loop); }), button('숨는 곳 점검', () => paint(window.hideResult = checkHideSpots(engine))),
      button('걷기 점검', async (e) => { const b = e.currentTarget, rows = []; b.disabled = true; const n = state.loop; engine.startLoop(2); events.emit('ui:close'); await runWalkCheck(engine, { onLine: (r) => { rows.push(r); paint(rows); } }); events.emit('ui:open'); engine.startLoop(n); b.disabled = false; window.walkResult = rows; }));
  }
  window.checkHideSpots = () => checkHideSpots(engine);
  refresh(); $('#status').textContent = `현재 품질: ${QUALITY[engine.quality].label}`; $('#progress').hidden = true; $('#body').hidden = false;
  let had = false;
  document.addEventListener('pointerlockchange', () => { const locked = !!document.pointerLockElement; if (had && !locked && !open) show(true); had = locked; });
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && started && !document.pointerLockElement) show(!open); const n = /^Digit([1-5])$/.exec(e.code); if (n && started && !open) setLoop(Number(n[1])); });
  engine.start(); window.ready = true;
}

main().catch((err) => { console.error(err); $('#progress').hidden = true; $('#status').textContent = `실행하지 못했습니다: ${err.message}`; window.ready = 'fail'; });
