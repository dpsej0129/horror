// 결말. 거짓 증언을 바로잡고, 서연에게 사과하고, 열린 현관문으로 걸어 나간다.
// 단계는 state.flags.story_ending 에 저장된다: testimony → apology → exit → done
import { kit, clockFace } from '../ui/kit.js';
import { CLUES, TESTIMONY, CORRECTED } from './clues.js';
import { ENDING, CREDITS, GOALS, SEOYEON, WITNESS, ME, readTime } from './dialogue.js';

const STAND = { x: 3.3, z: -12.95, yaw: 0 };     // 복도 끝에서 현관을 바라보는 자리
const GHOST = [3.3, 0, -15.1], DOOR = 'door_front', OUT_Z = -16.62;

const CSS = `
.s5-state{background:radial-gradient(90% 80% at 50% 40%,rgba(20,15,9,.80),rgba(6,5,3,.95));display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto}
.s5-state .form{width:min(780px,100%);margin:auto;color:#231a10;background:#d7ccb3;box-shadow:0 2px 3px rgba(0,0,0,.5),0 30px 70px rgba(0,0,0,.6);padding:36px 44px 34px;position:relative}
.s5-state h2{font:700 27px/1.3 var(--serif);margin-bottom:2px}
.s5-state .by{font:14px/1.5 var(--serif);color:#5d4c34;padding-bottom:16px;border-bottom:2px solid #6a583c}
.s5-state .lines{padding:8px 0 4px}
.s5-state .part{display:grid;grid-template-columns:62px 1fr auto;gap:14px;align-items:center;width:100%;min-height:60px;padding:9px 10px;border-bottom:1px solid rgba(60,44,20,.28);text-align:left;font:19px/1.45 var(--serif)}
.s5-state .part i{font:600 14px/1 var(--sans);font-style:normal;color:#6a583c}
.s5-state .part small{font:13px/1 var(--sans);color:#8a2a1c}
.s5-state button.part:hover:not(:disabled),.s5-state .part.now{background:rgba(176,50,37,.09)}
.s5-state .part:disabled{opacity:1}
.s5-state .part s{text-decoration-color:#a52d1f;text-decoration-thickness:2px;opacity:.55;display:block;font-size:.84em}
.s5-state .part em{font:26px/1.3 var(--hand);color:#7c2218}
.s5-state .ask{min-height:176px;padding-top:18px}
.s5-state .ask p.q{font:600 17px/1.5 var(--serif);margin-bottom:10px}
.s5-state .ask .opts{display:flex;flex-direction:column;gap:8px}
.s5-state .ask .opts.two{display:grid;grid-template-columns:1fr 1fr}
.s5-state .opt{min-height:46px;padding:9px 16px;border:1px solid #7f6c4c;background:rgba(255,250,236,.42);font-size:16px;line-height:1.45;border-radius:2px}
.s5-state .opt:hover:not(:disabled){background:rgba(255,250,236,.95)}
.s5-state .opt:disabled{opacity:.42;text-decoration:line-through}
.s5-state .ask p.no{color:#8a2a1c;margin-top:10px;line-height:1.5}
.s5-state .ask p.done{font:27px/1.5 var(--hand);color:#231a10}
.s5-state .ask .btn{margin-top:14px;background:#2a2015;color:#efe3c8;border-color:#2a2015}
.s5-state .ask .btn:hover:not(:disabled){background:#4a3823}
.s5-state :focus-visible{outline-color:#8a2a1c}
.s5-talk .box{position:absolute;left:50%;bottom:0;transform:translateX(-50%);width:min(820px,100%);padding:40px 28px calc(24px + env(safe-area-inset-bottom));text-align:center}
.s5-talk::before{content:"";position:absolute;left:0;right:0;bottom:0;height:62%;background:linear-gradient(transparent,rgba(5,4,3,.90) 55%)}
.s5-talk .who{font-size:14px;font-weight:600;color:var(--lamp)}
.s5-talk .line{font:600 clamp(20px,2.5vw,29px)/1.5 var(--serif);min-height:1.5em;transition:opacity .35s}
.s5-talk .nudge{color:#b5a788;min-height:1.7em;margin-bottom:14px}
.s5-talk .opts{display:flex;flex-direction:column;gap:9px;transition:opacity .35s}
.s5-talk .opts.off{opacity:0;pointer-events:none}
.s5-talk .opts .btn{font-size:17px}
.s5-talk .opts .btn:disabled{opacity:.34}
.s5-end{background:linear-gradient(#e7c48d,#f3e2c1 46%,#f7ecd6);color:#2b2014;z-index:95!important;overflow:hidden}
.s5-end .s5-clock{position:absolute;left:50%;top:15%;width:min(20vh,150px);transform:translateX(-50%);color:#4a3a22}
.s5-end .s5-clock .sec{animation:none}
.s5-end .ep{position:absolute;left:24px;right:24px;top:52%;text-align:center;font:600 clamp(19px,2.4vw,28px)/1.6 var(--serif);opacity:0;transition:opacity .9s}
.s5-end .ep.on{opacity:1}
.s5-end .roll{pointer-events:none;position:absolute;left:0;right:0;top:0;text-align:center;padding:0 24px}
.s5-end .roll h1{font:700 clamp(38px,5vw,62px)/1.2 var(--serif);margin-bottom:70px}
.s5-end .roll h2{font:600 15px/1.4 var(--sans);color:#7b6238;margin:0 0 10px}
.s5-end .roll p{font:19px/1.75 var(--serif)}.s5-end .roll section{margin-bottom:64px}
.s5-end .btn{z-index:2;position:absolute;right:calc(24px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom));background:rgba(255,248,232,.5);color:#2b2014;border-color:rgba(60,44,20,.45)}
.s5-end .btn:hover:not(:disabled){background:#fff8e6;border-color:#2b2014}.s5-end :focus-visible{outline-color:#8a2a1c}
@media (max-height:620px){.s5-talk .opts{gap:6px}.s5-talk .opts .btn{min-height:44px;padding-top:5px;padding-bottom:5px;font-size:15px}.s5-talk .line{font-size:20px}.s5-talk .nudge{margin-bottom:4px}}
@media (max-height:520px){.s5-state{padding:8px;align-items:flex-start}.s5-state .form{padding:12px 22px 12px}.s5-state h2{font-size:19px}.s5-state .by{padding-bottom:5px;font-size:12px}.s5-state .part{min-height:44px;padding:4px 8px;font-size:15px}.s5-state .part em{font-size:20px}.s5-state .ask{min-height:120px;padding-top:9px}.s5-state .opt{font-size:14px;min-height:44px;padding:6px 12px}.s5-state .ask p.done{font-size:21px;line-height:1.35}.s5-talk .box{padding-bottom:12px}.s5-talk .opts{gap:6px}.s5-talk .opts .btn{font-size:14px;padding:6px 14px}.s5-talk .nudge{font-size:13px;margin-bottom:6px}}
@media (max-width:640px){.s5-state .form{padding:22px 20px}.s5-state .part{grid-template-columns:44px 1fr;font-size:17px}.s5-state .part small{grid-column:2}.s5-state .ask .opts.two{grid-template-columns:1fr}}
`;

export function createSystem(ctx, engine) {
  const K = kit(ctx, engine), { events, state, el } = K; K.css('ending', CSS);
  const flag = () => state.flags.story_ending, setFlag = (v) => { state.flags.story_ending = v; K.progressChanged(); K.parts.hud?.refresh(true); };
  let run = 0, form = null, talk = null, end = null, walking = false, clock = null, raf = 0;
  const alive = (n) => n === run, ghost = () => ending.actors ?? engine?.ghost ?? null;

  const ending = {
    // 서연을 화면에 세우는 쪽이 채운다(귀신 담당 또는 통합). { showSeoyeon({ position, lookAt }), hideSeoyeon() }
    // 비워 두면 engine.ghost 를 쓴다
    actors: null,
    goal: () => (flag() === 'exit' ? { text: GOALS.exit, title: ' ' } : flag() === 'testimony' && !form?.isOpen ? { text: GOALS.testimony, title: ' ' } : null),
    reset() { run++; walking = false; if (peace && engine?.player) engine.player.frozen = false; peace = null; cancelAnimationFrame(raf); [form, talk, end].forEach((l) => l?.close({ look: false })); hide(); dawn(false); },
    get stage() { return flag() || null; },
  };
  const hide = () => { try { ghost()?.hideSeoyeon?.(); } catch (err) { console.warn('[ending]', err); } };
  const dawn = (on) => { try { engine?.rooms?.get?.('entry')?.setEnding?.(on); } catch (err) { console.warn('[ending] setEnding', err); } };

  async function begin() {
    const n = ++run; walking = false; K.parts.hud?.clear(); if (flag() === 'done' || !['testimony', 'apology', 'exit'].includes(flag())) state.flags.story_ending = 'testimony';
    await K.fade(1, K.dark ? 0.01 : 1.1); if (!alive(n)) return;
    dawn(true); await engine?.warm?.(); if (!alive(n)) return; // 새벽빛과 열린 현관을 화면이 검은 동안 준비한다
    engine?.shell?.doors?.forEach((d) => engine.shell.setDoor(d.id, false)); engine?.player?.leavePose?.(); engine?.player?.teleport?.(STAND.x, STAND.z, STAND.yaw); dawn(false); K.parts.hud?.refresh(true);
    await K.wait(0.6); if (!alive(n)) return;
    if (flag() === 'exit') { openDoor(); await K.fade(0, 1.8); walking = true; K.resumeLook(); K.parts.hud?.say(ENDING.exitHint); return; }
    await K.fade(0, 1.8); if (!alive(n)) return;
    if (flag() === 'testimony') { await K.parts.hud?.say(ENDING.arrive, { delay: 0.3 }); if (!alive(n)) return; await testimony(); if (!alive(n)) return; setFlag('apology'); await K.parts.hud?.say(ENDING.corrected, { delay: 0.4 }); if (!alive(n)) return; }
    await apology(n); if (!alive(n)) return;
    setFlag('exit'); await farewell(n); if (!alive(n)) return; walking = true; K.resumeLook(); await K.parts.hud?.say(ENDING.leave, { delay: 0.6 }); if (alive(n) && walking) K.parts.hud?.say(ENDING.exitHint, { delay: 5 });
  }
  function openDoor() { state.locks[DOOR] = false; engine?.player?.toggleFlashlight?.(false); dawn(true); events.emit('door:toggle', { id: DOOR, open: true }); K.sound('dawn'); K.parts.hud?.refresh(true); }

  // 문이 열리고 새벽빛이 들어오는 동안 서연이 맑은 모습으로 돌아와 빛 속으로 흩어진다. 화면은 끊지 않는다.
  let peace = null;
  async function farewell(n) {
    const g = ghost(), player = engine?.player; if (player) player.frozen = true; openDoor(); await K.wait(2.2); if (!alive(n)) return;
    if (g?.setPeaceful) await new Promise((done) => { peace = { t: 0, n, g, done }; }); else { hide(); await K.wait(3); } // 귀신 모듈이 없으면 문만 열린다
    if (player && alive(n)) player.frozen = false;
  }
  const PEACE = [[0, 0], [3.2, 0.42], [5.0, 0.56], [6.6, 0.60], [10.5, 1]]; // 초, 정도. 목표 16 의 모습에서 잠시 머문다
  function updatePeace(dt) {
    if (!peace) return; const p = peace; if (!alive(p.n)) { peace = null; p.done(); return; }
    if (K.parts.menu?.isOpen) return; p.t += dt*K.speed; const k = PEACE.findIndex(([t]) => t >= p.t);
    if (k < 0) { p.g.setPeaceful(1); hide(); peace = null; p.done(); return; }
    const [t0, v0] = PEACE[Math.max(0, k - 1)], [t1, v1] = PEACE[k], u = t1 > t0 ? (p.t - t0)/(t1 - t0) : 0; p.g.setPeaceful(v0 + (v1 - v0)*u);
  }

  /* 1. 거짓 증언 세 항목 바로잡기. 순서는 자유롭고, 틀리면 이유를 알려 준 뒤 그대로 다시 고른다. */
  function testimony() {
    form ??= K.layer('s5-state', { id: 'testimony', live: true, label: '진술서 바로잡기', esc: () => K.parts.menu?.pause() });
    return new Promise((done) => {
      const sheet = el('div', 'form'), lines = el('div', 'lines'), ask = el('div', 'ask', null, { 'aria-live': 'polite' }), fixed = new Set(), rows = {}; sheet.append(el('h2', '', '진술서'), el('p', 'by', `진술인: ${WITNESS}`), lines, ask); form.node.replaceChildren(sheet);
      TESTIMONY.forEach((t) => { const b = K.button('', () => choose(t), 'part'); b.append(el('i', '', t.label), el('span', '', t.original), el('small', '', '고친다')); rows[t.id] = b; lines.append(b); });
      const mark = (id) => Object.entries(rows).forEach(([k, b]) => b.classList.toggle('now', k === id)), buttons = (cls, list) => { const o = el('div', `opts ${cls}`); o.append(...list); return o; };
      const intro = () => { mark(null); ask.replaceChildren(el('p', 'q', fixed.size ? '남은 줄을 고른다.' : '사실이 아닌 줄을 골라 바로잡는다.')); };
      function choose(t) {
        mark(t.id); const no = el('p', 'no'); ask.replaceChildren(el('p', 'q', `${t.label}, 사실대로 쓰면?`), buttons('', t.options.map((o) => K.button(o.text, (e) => { if (o.ok) { K.sound('pin'); prove(t, o); } else { e.currentTarget.disabled = true; K.sound('thread_fall'); no.textContent = o.reply; ask.querySelector('.opt:not(:disabled)')?.focus(); } }, 'opt'))), no); ask.querySelector('.opt').focus({ preventScroll: true });
      }
      function prove(t, o) {
        const no = el('p', 'no'); ask.replaceChildren(el('p', 'q', t.ask), buttons('two', t.offer.map((id) => K.button(CLUES[id].title, (e) => { if (t.proof.includes(id)) { fix(t, o); } else { e.currentTarget.disabled = true; K.sound('thread_fall'); no.textContent = t.wrong[id]; ask.querySelector('.opt:not(:disabled)')?.focus(); } }, 'opt'))), no); ask.querySelector('.opt').focus({ preventScroll: true });
      }
      function fix(t, o) {
        fixed.add(t.id); K.sound('pen'); const b = rows[t.id], s = el('span'); s.append(el('s', '', t.original), el('em', '', o.text)); b.replaceChildren(el('i', '', t.label), s); b.disabled = true;
        if (fixed.size < TESTIMONY.length) { intro(); lines.querySelector('.part:not(:disabled)')?.focus({ preventScroll: true }); return; }
        mark(null); sheet.querySelector('.by').textContent = `진술인: ${ME}`; const go = K.button('이대로 남긴다', () => { K.sound('conclusion'); form.close({ look: false }); done(); }, 'btn main'); ask.replaceChildren(...CORRECTED.map((x) => el('p', 'done', x)), go); go.focus({ preventScroll: true });
      }
      intro(); form.open(lines.querySelector('.part'));
    });
  }

  /* 2. 사과. 변명을 고르면 서연은 침묵하고, 그 말은 지워진 채 다시 고른다. */
  async function apology(n) {
    try { ghost()?.showSeoyeon?.({ position: GHOST, lookAt: [STAND.x, 1.5, STAND.z] }); } catch (err) { console.warn('[ending]', err); }
    engine?.player?.teleport?.(STAND.x, STAND.z, STAND.yaw, -0.20); K.sound('seoyeon_appear'); // 대사가 얼굴을 가리지 않게 시선을 조금 내린다
    await K.parts.hud?.say(ENDING.appear, { delay: 0.8 }); if (!alive(n)) return;
    talk ??= K.layer('s5-talk', { id: 'apology', live: true, label: '서연과의 대화', esc: () => K.parts.menu?.pause() }); let quiet = 0;
    const box = el('div', 'box'), line = el('p', 'line', '', { 'aria-live': 'polite' }), nudge = el('p', 'nudge', '', { 'aria-live': 'polite' }), opts = el('div', 'opts off'), who = el('p', 'who', SEOYEON); box.append(who, line, nudge, opts); talk.node.replaceChildren(box); talk.open();
    const speak = async (text, name = SEOYEON) => { line.style.opacity = 0; await K.wait(0.35); who.textContent = name; line.textContent = text; line.style.opacity = 1; if (name === SEOYEON) K.sound('voice_seoyeon'); };
    // 메뉴를 열어 둔 동안에는 대사를 넘기지 않는다
    const read = async (text) => { for (let t = 0; t < readTime(text); t += 0.25) { await K.wait(0.25); while (alive(n) && K.parts.menu?.isOpen) await K.wait(0.25); } };
    for (const r of ENDING.rounds) {
      await speak(r.line); await K.wait(0.9); if (!alive(n)) return;
      const answer = await new Promise((pick) => {
        opts.replaceChildren(...r.choices.map((c) => K.button(c.text, async (e) => {
          if (!c.excuse) { pick(c); return; }
          const b = e.currentTarget; b.disabled = true; const s = ENDING.silence[quiet++ % ENDING.silence.length]; opts.classList.add('off'); K.sound('silence'); await speak('…', SEOYEON); nudge.textContent = s.quiet; await K.wait(2.1); if (!alive(n)) return; nudge.textContent = s.nudge; await K.wait(0.5); opts.classList.remove('off'); opts.querySelector('.btn:not(:disabled)')?.focus({ preventScroll: true });
        }, 'btn'))); opts.classList.remove('off'); opts.querySelector('.btn')?.focus({ preventScroll: true });
      });
      if (!alive(n)) return; nudge.textContent = ''; opts.classList.add('off'); await speak(answer.text, ME); await read(answer.text); if (!alive(n)) return;
      for (const t of r.reply) { await speak(t); await read(t); if (!alive(n)) return; }
    }
    talk.close({ look: false });
  }

  /* 3. 걸어 나간 뒤: 새벽빛, 맺는 글, 만든 이야기 */
  async function finish() {
    const n = ++run; walking = false; state.flags.story_ending = 'done'; K.sound('ending_music'); K.parts.hud?.clear(); if (engine?.player) engine.player.frozen = true;
    await K.fade(1, 2.2, '#f0d6a4'); if (!alive(n)) return;
    end ??= K.layer('s5-end', { id: 'credits', live: true, label: '엔딩', esc: () => skip() }); const ep = el('p', 'ep', '', { 'aria-live': 'polite' }), btn = K.button('건너뛰기', () => skip(), 'btn'); clock = clockFace(610); end.node.replaceChildren(clock, ep, btn); end.open(btn); K.fade(0, 0.05);
    for (const [k, t] of ENDING.epilogue.entries()) { ep.textContent = t; ep.classList.add('on'); if (k === ENDING.epilogue.length - 1) tick(n); await K.wait(readTime(t) + 1.2); if (!alive(n)) return; ep.classList.remove('on'); await K.wait(1.0); if (!alive(n)) return; }
    roll(n, btn);
  }
  function tick(n) { const t0 = performance.now(), go = (now) => { if (!alive(n)) return; const k = Math.min(1, (now - t0)/1400*K.speed); clock.set(610 + k*k*(3 - 2*k)); if (k < 1) raf = requestAnimationFrame(go); else K.sound('clock_tick'); }; raf = requestAnimationFrame(go); }
  function roll(n, btn) {
    clock.remove(); const r = el('div', 'roll'); r.append(el('h1', '', '열 시 십 분')); for (const s of CREDITS) { const b = el('section'); b.append(el('h2', '', s.head), ...s.lines.map((t) => el('p', '', t))); r.append(b); } end.node.append(r); btn.textContent = '처음 화면으로';
    const h = end.node.clientHeight, still = matchMedia('(prefers-reduced-motion: reduce)').matches, last = Math.min(h*0.10, h - r.offsetHeight - 84); let y = still ? last : h, t = performance.now();
    const go = (now) => { if (!alive(n)) return; y = Math.max(last, y - Math.min(60, now - t)/1000*46*K.speed); t = now; r.style.transform = `translateY(${y}px)`; if (y > last) raf = requestAnimationFrame(go); }; raf = requestAnimationFrame(go);
  }
  let rolled = false;
  function skip() { if (!end?.isOpen) return; if (!end.node.querySelector('.roll')) { const n = ++run; cancelAnimationFrame(raf); end.node.querySelector('.ep')?.remove(); roll(n, end.node.querySelector('.btn')); return; } leave(); }
  function leave() { // 이야기는 끝났으므로 저장을 비우고 처음 화면으로
    if (rolled) return; rolled = true; ending.reset(); state.clearSave?.(); state.reset?.(); engine?.shell?.doors?.forEach((d) => engine.shell.setDoor(d.id, false)); const s = engine?.house?.spawn; if (s) engine.player.teleport(s.x, s.z, s.yaw); if (engine?.player) engine.player.frozen = false; K.parts.story?.reset(); K.parts.menu?.showTitle(); rolled = false;
  }

  const stop = events.on('ending:start', begin);
  K.parts.ending = ending;
  return {
    update(dt) { updatePeace(dt); if (!walking || flag() !== 'exit') return; if (state.player.position.z < OUT_Z) finish(); },
    dispose() { stop(); ending.reset(); [form, talk, end].forEach((l) => l?.remove()); delete K.parts.ending; K.release(); },
  };
}
