// 단서를 가까이 보는 화면. 물건은 돌려 보고, 문서는 확대해서 읽고, 녹음은 끝까지 듣는다.
import { kit } from './kit.js';
import { getStage, canvas2d, paint } from './stage.js';
import { getModels } from './models.js';
import { CLUES, ROOM_NAMES } from '../story/clues.js';
import { TAPES, ME, OFFICER, WITNESS } from '../story/dialogue.js';

const CSS = `
.s5-doc{background:radial-gradient(120% 90% at 50% 36%,rgba(44,33,20,.94),rgba(11,8,5,.985) 72%)}
.s5-doc .view{position:absolute;inset:0;cursor:grab}.s5-doc .view.drag{cursor:grabbing}.s5-doc .view[hidden]{display:none}
.s5-doc .veil{position:absolute;inset:0;pointer-events:none;background:radial-gradient(75% 80% at 50% 42%,transparent 40%,rgba(5,4,2,.72))}
.s5-doc .foot{position:absolute;left:0;right:0;bottom:0;padding:56px calc(30px + env(safe-area-inset-right)) calc(24px + env(safe-area-inset-bottom)) calc(30px + env(safe-area-inset-left));display:flex;gap:28px;align-items:flex-end;justify-content:space-between;background:linear-gradient(transparent,rgba(8,6,4,.88) 46%)}
.s5-doc .foot .txt{max-width:640px;min-width:0}
.s5-doc h2{font:600 23px/1.35 var(--serif);color:var(--lamp);margin-bottom:6px}
.s5-doc h2 small{font:400 13px/1 var(--sans);color:var(--dust);margin-left:12px}
.s5-doc .foot p{font-size:16px;line-height:1.7}
.s5-doc .foot p.back{color:#ead9ac;animation:s5in .5s both}
.s5-doc .foot p.tip{color:var(--dust);font-size:14px}
@keyframes s5in{from{opacity:0;transform:translateY(6px)}}
.s5-doc .acts{display:flex;gap:10px;flex:none}
.s5-doc .paper{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%) rotate(var(--tilt,-.6deg));max-height:min(74%,calc(88% - 140px));overflow:auto;overscroll-behavior:contain;color:#231a10;background-size:100% 100%;box-shadow:0 2px 3px rgba(0,0,0,.5),0 26px 60px rgba(0,0,0,.62);user-select:text;-webkit-user-select:text;scrollbar-width:thin;scrollbar-color:#8a744a transparent}
.s5-doc .paper[hidden]{display:none}
.s5-doc .paper .in{position:relative}
.s5-doc .letter{width:min(600px,90%);padding:40px 48px 44px;font:26px/1.62 var(--hand)}
.s5-doc .letter .in p{min-height:.7em}
.s5-doc .letter .sign{text-align:right;margin-top:.6em}
.s5-doc .sticky{width:min(400px,80%);padding:44px 40px 48px;font:33px/1.55 var(--hand);--tilt:-2deg}
.s5-doc .sticky h3{font-size:1.24em;line-height:1.3;margin-bottom:.4em;text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:6px}
.s5-doc .sticky .sign{text-align:right}
.s5-doc .record,.s5-doc .memo{width:min(560px,90%);padding:36px 42px 40px;font:17px/1.7 var(--serif)}
.s5-doc .record h3,.s5-doc .memo h3{font-size:25px;font-weight:700;line-height:1.3}
.s5-doc .sub{font-size:14px;opacity:.75;margin-bottom:16px}
.s5-doc table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
.s5-doc td{padding:7px 8px;border-bottom:1px solid rgba(60,44,20,.32)}
.s5-doc tr.hit td{font-weight:700;background:linear-gradient(transparent 24%,rgba(168,44,30,.24) 24%,rgba(168,44,30,.24) 80%,transparent 80%)}
.s5-doc .note{margin-top:18px;font:24px/1.4 var(--hand);color:#7c2218}
.s5-doc .memo{--tilt:.7deg}.s5-doc .memo li{padding:8px 0 8px 20px;position:relative;border-bottom:1px dashed rgba(60,44,20,.28)}
.s5-doc .memo li::before{content:"";position:absolute;left:2px;top:19px;width:7px;height:7px;background:#3b2a16}
.s5-doc .memo em{font-style:normal;font-weight:700;text-decoration:underline;text-decoration-color:#a52d1f;text-decoration-thickness:2px;text-underline-offset:5px}
.s5-doc .script{position:absolute;right:calc(30px + env(safe-area-inset-right));top:calc(28px + env(safe-area-inset-top));bottom:178px;width:min(380px,38%);overflow:auto;padding:4px 14px 4px 0;font-size:15px;line-height:1.65;scrollbar-width:thin;scrollbar-color:#6b5a3a transparent}
.s5-doc .script[hidden]{display:none}
.s5-doc .script li{padding:7px 0;opacity:.62;animation:s5in .3s both}.s5-doc .script li.now{opacity:1}
.s5-doc .script b{display:block;font-weight:600;font-size:13px;color:var(--dust)}.s5-doc .script li.w b{color:var(--lamp)}.s5-doc .script li.me b{color:#f0a48e}
@media (max-height:520px){.s5-doc .foot{padding-top:30px;padding-bottom:12px}.s5-doc h2{font-size:18px;margin-bottom:2px}.s5-doc .foot p{font-size:14px;line-height:1.5}.s5-doc .paper{top:39%;max-height:70%}.s5-doc .letter{font-size:21px;padding:22px 28px;width:min(640px,86%)}.s5-doc .sticky{font-size:24px;padding:20px 28px}.s5-doc .record,.s5-doc .memo{font-size:14px;padding:18px 26px}.s5-doc td{padding:3px 8px}.s5-doc .script{bottom:112px;font-size:13px}.s5-doc .memo li{padding:4px 0 4px 18px}.s5-doc .memo li::before{top:12px}}
@media (max-width:640px){.s5-doc .foot{flex-direction:column;align-items:stretch;gap:12px}.s5-doc .acts .btn{flex:1}.s5-doc .script{width:auto;left:24px;top:50%;bottom:230px}}
`;

// 물건마다 처음 보는 각도와 뒤집은 각도. [위아래, 좌우]
const POSE = {
  clock: { dist: 0.62, a: [0.04, -0.28], b: [0.02, Math.PI - 0.22], flip: '뒤집기' },
  photo: { dist: 0.40, a: [0.10, -0.22], b: [0.06, Math.PI + 0.14], flip: '뒤집기' },
  shelf: { dist: 0.80, a: [0.34, 0.22], b: [0.72, 0.0], close: 0.40, flip: '가까이 보기', lift: -0.03 },
  frame: { dist: 0.72, a: [0.06, 0.30], b: [0.04, Math.PI + 0.22], flip: '뒤집기' },
  trophy: { dist: 0.56, a: [0.16, -0.42], b: [-1.02, 0.25], flip: '받침 보기', lift: -0.112 },
  shoes: { dist: 0.62, a: [0.52, 0.62], b: [-1.18, 0.12], flip: '밑창 보기', lift: -0.05 },
  mirror: { dist: 0.70, a: [0.03, -0.24], b: [0.02, Math.PI + 0.2], flip: '뒤집기' },
};

export function createSystem(ctx, engine) {
  const K = kit(ctx, engine), { events, state, el } = K; K.css('doc', CSS);
  let L = null, id = null, clue = null, unmount = null, viewer = null, heard = false, playing = false, onDone = null, backSeen = false;
  const ui = {};

  function build() {
    L = K.layer('s5-doc', { id: 'document', label: '단서 보기', esc: () => close(), onKey });
    ui.view = el('div', 'view'); ui.veil = el('div', 'veil'); ui.paper = el('div', 'paper', null, { tabindex: '0' }); ui.script = el('ul', 'script', null, { 'aria-label': '녹음 내용' });
    ui.foot = el('div', 'foot'); ui.txt = el('div', 'txt', null, { 'aria-live': 'polite' }); ui.acts = el('div', 'acts'); ui.foot.append(ui.txt, ui.acts);
    L.node.append(ui.view, ui.veil, ui.paper, ui.script, ui.foot);
  }

  function open(which, { then } = {}) {
    if (!CLUES[which] || L?.isOpen) return; if (!L) build();
    id = which; clue = CLUES[id]; onDone = then || null; backSeen = false; playing = false; heard = state.hasClue(id);
    ui.paper.hidden = ui.script.hidden = ui.view.hidden = ui.veil.hidden = true; L.node.setAttribute('aria-label', clue.title);
    caption(clue.text); ui.acts.replaceChildren();
    L.open(); K.root.classList.add('in-doc');
    if (clue.kind === 'paper') showPaper(); else if (clue.kind === 'tape') showTape(); else if (clue.kind === 'object') showObject();
    ui.acts.append(K.button(clue.kind === 'tape' ? '녹음기에서 물러나기' : '내려놓기', () => close(), 'btn', 'E'));
    (ui.acts.querySelector('.main') || ui.acts.lastChild).focus({ preventScroll: true });
    // 방 모듈이 어떤 type 으로 만들었든 단서가 빠지지 않게 한다. 녹음은 끝까지 들어야 한다.
    if (clue.kind !== 'tape' && !state.hasClue(id) && clue.loop <= state.loop && !then) events.emit('clue:found', { id });
  }

  function close() {
    if (!L?.isOpen) return; if (playing) stopTape(); const done = onDone; onDone = null;
    L.close({ look: !done }); K.root.classList.remove('in-doc'); const u = unmount, v = viewer; unmount = viewer = null; setTimeout(() => { u?.(); v?.dispose(); }, 280); K.sound('paper_down'); done?.();
  }

  function caption(lines, extra = null) {
    const h = el('h2', '', clue.title); h.append(el('small', '', ROOM_NAMES[clue.room])); ui.txt.replaceChildren(h, ...lines.map((t) => el('p', '', t)), ...(extra || []));
  }

  /* 문서 */
  function showPaper() {
    const s = clue.sheet, p = ui.paper, box = el('div', 'in'); p.className = `paper ${clue.paper}`; p.hidden = false; p.replaceChildren(box); p.scrollTop = 0;
    requestAnimationFrame(() => { if (!p.hidden && p.scrollHeight > p.clientHeight + 24 && !ui.txt.querySelector('.tip')) ui.txt.append(el('p', 'tip', K.touch ? '종이를 밀어 끝까지 읽는다.' : '휠이나 위아래 화살표로 끝까지 읽는다.')); });
    const look = { sticky: ['#cfb566', '#87682a'], record: ['#d8ceb8', '#8b7852'], letter: ['#d6c7a2', '#87683a'], memo: ['#cbbfa4', '#7d6a48'] }[clue.paper];
    const [c, g] = canvas2d(600, clue.paper === 'letter' ? 860 : 620); paint(g, c.width, c.height, id.length*3, { base: look[0], stain: look[1], wear: 1.1 }); p.style.backgroundImage = `url(${c.toDataURL('image/jpeg', 0.86)})`;
    box.append(el('h3', '', s.heading)); if (s.sub) box.append(el('p', 'sub', s.sub));
    s.lines?.forEach((t) => box.append(el('p', '', t)));
    if (s.rows) { const t = el('table'); s.rows.forEach(([a, b, c2, hit]) => { const r = el('tr', hit ? 'hit' : ''); r.append(el('td', '', a), el('td', '', b), el('td', '', c2)); t.append(r); }); box.append(t); }
    if (s.bullets) { const u = el('ul'); s.bullets.forEach((t) => { const li = el('li'); li.append(Array.isArray(t) ? el('em', '', t[0]) : t); u.append(li); }); box.append(u); }
    if (s.note) box.append(el('p', 'note', s.note)); if (s.sign) box.append(el('p', 'sign', s.sign)); K.sound('paper_up');
  }

  /* 3D 보기 */
  function createViewer(make, pose) {
    const stage = getStage(K); if (!stage.ok) return null; const { THREE } = stage, T = getModels(stage);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.02, 20), pivot = new THREE.Group(), object = make(T); scene.background = new THREE.Color(0x0d0905); scene.environment = T.env(); scene.environmentIntensity = 0.55;
    object.position.y += pose.lift || 0; pivot.add(object); scene.add(pivot);
    const lamp = new THREE.PointLight(0xffd9ac, 1.25, 0, 2); lamp.position.set(-0.34, 0.60, 0.62); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.0015; lamp.shadow.normalBias = 0.003; lamp.shadow.radius = 4; lamp.shadow.camera.near = 0.05; lamp.shadow.camera.far = 4;
    const side = new THREE.PointLight(0xffc48a, 0.32, 0, 2); side.position.set(0.8, 0.15, 0.6); const rim = new THREE.PointLight(0x9fb3bd, 0.38, 0, 2); rim.position.set(0.5, 0.5, -0.8); scene.add(lamp, side, rim);
    if (pose.floor) { const f = T.mesh(new THREE.PlaneGeometry(2.4, 1.6), T.M.desk(), [0, -0.0015, 0], [-Math.PI/2, 0, 0], scene); f.castShadow = false; const u = f.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i)*2, u.getY(i)*2.4); }
    const cur = [...pose.a], goal = [...pose.a]; let dist = pose.dist, want = pose.dist, flipped = false, aspect = 1, off = pose.off || 0;
    const limit = (v, a, b) => Math.min(b, Math.max(a, v));
    return {
      scene, camera, opaque: true, object, get flipped() { return flipped; },
      turn(dx, dy) { goal[1] += dx; goal[0] = limit(goal[0] + dy, pose.tight ? 0.15 : -1.45, pose.tight ? 0.9 : 1.45); if (pose.tight) goal[1] = limit(goal[1], -0.7, 0.7); },
      zoom(k) { want = limit(want*k, pose.dist*0.45, pose.dist*1.4); },
      flip() { flipped = !flipped; const t = flipped ? pose.b : pose.a, turns = Math.round((cur[1] - t[1])/(Math.PI*2)); goal[0] = t[0]; goal[1] = t[1] + turns*Math.PI*2; want = flipped && pose.close ? pose.close : pose.dist; },
      resize(w, h) { aspect = w/h; camera.aspect = aspect; camera.updateProjectionMatrix(); },
      frame(dt, t) {
        const k = 1 - Math.exp(-dt*9), moved = Math.abs(goal[0] - cur[0]) + Math.abs(goal[1] - cur[1]) + Math.abs(want - dist);
        cur[0] += (goal[0] - cur[0])*k; cur[1] += (goal[1] - cur[1])*k; dist += (want - dist)*k; const fit = Math.max(1, 1.15/aspect), d = dist*fit*1.16;
        if (pose.tight) { camera.position.set(Math.sin(cur[1])*Math.cos(cur[0])*d, Math.sin(cur[0])*d + 0.03, Math.cos(cur[1])*Math.cos(cur[0])*d); camera.lookAt(0, 0.02, 0); } else { pivot.rotation.set(cur[0], cur[1], 0, 'XYZ'); camera.position.set(0, 0, d); camera.rotation.set(0, 0, 0); }
        // 아래의 글에 가리지 않게 화면 중심을 조금 올린다
        const w = 1000*aspect; camera.setViewOffset(w, 1000, off*w, 95, w, 1000);
        const live = object.userData.frame?.(dt, t) || !!object.children[0]?.userData.frame; if (moved > 0.0004 && !pose.tight) stage.invalidate(true);
        // 뒷면이 보였는지: 처음 각도와 뒤집은 각도 중 어느 쪽에 가까운가
        const ang = (p) => { const dy = Math.atan2(Math.sin(cur[1] - p[1]), Math.cos(cur[1] - p[1])); return Math.hypot(cur[0] - p[0], dy); }; if (!backSeen && !pose.tight && (pose.close ? flipped || dist < pose.close*1.25 : ang(pose.b) < 0.95)) showBack();
        return moved > 0.0004 || live || !!this.live;
      },
      dispose() { T.free(scene); lamp.shadow.dispose(); },
    };
  }
  function mount(v) { viewer = v; if (!v) return; ui.view.hidden = ui.veil.hidden = false; unmount = getStage(K).mount(ui.view, v); }

  function showBack() { if (backSeen || !clue.back) return; backSeen = true; ui.txt.querySelector('.tip')?.remove(); clue.back.forEach((t) => ui.txt.append(el('p', 'back', t))); }
  function showObject() {
    const pose = POSE[clue.model]; mount(createViewer((T) => T[clue.model](...(clue.model === 'shoes' ? ['#a89c84', true] : [])), pose)); K.sound('object_up');
    if (!viewer) { showBack(); return; }
    ui.txt.append(el('p', 'tip', K.touch ? '손가락으로 끌면 돌려 볼 수 있다.' : '끌면 돌려 볼 수 있다.'));
    ui.acts.append(K.button(pose.flip, () => { viewer?.flip(); }, 'btn', 'R'));
  }

  /* 녹음 */
  function showTape() {
    const v = createViewer((T) => T.recorder(), { dist: 0.62, a: [0.62, 0.32], b: [0.62, 0.32], tight: true, floor: true, off: 0.10 }); mount(v); ui.script.hidden = false; ui.script.replaceChildren();
    ui.play = K.button('', toggleTape, 'btn main'); ui.next = K.button('다음 줄', () => K.parts.hud?.skip(), 'btn', 'Space'); ui.acts.append(ui.play, ui.next); label();
    if (heard) { TAPES[clue.tape].forEach((l) => addLine(l)); caption(clue.after); [...ui.script.children].forEach((n) => n.classList.remove('now')); }
  }
  function label() { ui.play.textContent = playing ? '멈추기' : heard ? '다시 듣기' : '듣기'; ui.next.disabled = !playing; }
  function addLine(line) {
    ui.script.querySelector('.now')?.classList.remove('now'); const li = el('li', `now ${line.speaker === ME ? 'me' : line.speaker === OFFICER ? '' : 'w'}`); li.append(el('b', '', line.speaker), line.text); ui.script.append(li); ui.script.scrollTop = 1e5;
  }
  async function toggleTape() {
    if (playing) { stopTape(); return; }
    playing = true; label(); ui.script.replaceChildren(); caption(clue.text); const recorder = viewer?.object; recorder?.userData.play(true); if (viewer) { viewer.live = true; recorder.userData.frame = (dt) => { recorder.userData.spin(dt); return true; }; } K.sound('tape_play'); const mine = id;
    const lines = TAPES[clue.tape].map((l) => ({ ...l, sound: l.speaker === OFFICER ? 'voice_officer' : l.clear ? 'voice_clear' : l.clearing ? 'voice_clearing' : 'voice_distorted', before: () => addLine(l) }));
    const ok = await K.parts.hud?.say(lines, { delay: 0.7 }); if (!ok || id !== mine || !playing) return;
    halt(); const first = !heard; heard = true; label(); ui.script.querySelector('.now')?.classList.remove('now'); caption([], clue.after.map((t) => el('p', 'back', t)));
    if (first && !state.hasClue(id)) events.emit('clue:found', { id });
  }
  function halt() { playing = false; const r = viewer?.object; if (r) { r.userData.play(false); r.userData.frame = null; viewer.live = false; } K.sound('tape_stop'); }
  function stopTape() { halt(); K.parts.hud?.clear(); label(); if (!heard) caption(clue.text, [el('p', 'tip', '끝까지 들어야 단서로 쓸 수 있다.')]); }

  /* 입력 */
  function onKey(e) {
    if (e.code === 'KeyE') { if (!e.repeat) close(); return true; }
    if (e.code === 'Space' && clue.kind === 'tape') { if (e.repeat) return true; if (playing) K.parts.hud?.skip(); else toggleTape(); return true; }
    if (viewer && clue.kind === 'object') { if (e.code === 'KeyR') { if (!e.repeat) viewer.flip(); return true; } const t = { ArrowLeft: [-0.22, 0], ArrowRight: [0.22, 0], ArrowUp: [0, -0.18], ArrowDown: [0, 0.18] }[e.code]; if (t) { viewer.turn(...t); return true; } }
    if (clue.kind === 'paper' && /^Arrow(Up|Down)$/.test(e.code)) { ui.paper.scrollBy({ top: e.code === 'ArrowDown' ? 70 : -70 }); return true; }
    return false;
  }
  build();
  let grab = null; ui.view.addEventListener('pointerdown', (e) => { grab = { x: e.clientX, y: e.clientY, id: e.pointerId }; ui.view.setPointerCapture(e.pointerId); ui.view.classList.add('drag'); });
  ui.view.addEventListener('pointermove', (e) => { if (!grab || e.pointerId !== grab.id) return; viewer?.turn((e.clientX - grab.x)*0.0085, (e.clientY - grab.y)*0.0070); grab.x = e.clientX; grab.y = e.clientY; });
  for (const t of ['pointerup', 'pointercancel']) ui.view.addEventListener(t, () => { grab = null; ui.view.classList.remove('drag'); });
  ui.view.addEventListener('wheel', (e) => { e.preventDefault(); viewer?.zoom(Math.exp(e.deltaY*0.0012)); }, { passive: false });

  K.parts.document = { open, close, get isOpen() { return !!L?.isOpen; } }; void WITNESS;
  return { dispose() { close(); L.remove(); delete K.parts.document; K.release(); } };
}
