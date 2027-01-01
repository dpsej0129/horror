// 회차 진행. 단서를 모으고 보드를 완성하면 불이 꺼지고 다음 회차가 시작된다.
// 진행 상황은 전부 state.flags 의 story_ 칸에 있어서 저장과 이어하기가 그대로 된다.
import { kit } from '../ui/kit.js';
import { CLUES, cluesOf, cluesUpTo, linksOf, LINKS, ROOM_NAMES } from './clues.js';
import { LOOPS, GOALS, CAUGHT, SOFA_LINES, SOFA_LOOK } from './dialogue.js';

const LAST = 5;

export function createSystem(ctx, engine) {
  const K = kit(ctx, engine), { events, state } = K;
  let playing = false, moving = false, caught = 0, lastStart = 0, sofa = null, run = 0;
  const flags = () => { const f = state.flags; f.story_links ??= []; return f; };

  const story = {
    get playing() { return playing; }, get moving() { return moving; },
    get links() { return flags().story_links; },
    get orderDone() { return !!flags().story_order; },
    get photoDone() { return !!flags().story_photo; },
    missing: () => cluesOf(state.loop).filter((id) => !state.hasClue(id)),
    linksDone: () => linksOf(state.loop).every((l) => flags().story_links.includes(l.id)),
    // 이번 회차의 추리가 모두 끝났는지
    solved: () => story.linksDone() && (state.loop !== 4 || story.orderDone) && (state.loop !== LAST || story.photoDone),
    // 전체 진행도 0~1. 보드의 붉은 실이 이만큼 늘어난다.
    progress: () => { const f = flags(), n = LINKS.length + 2; return Math.min(1, (f.story_links.length + (f.story_order ? 1 : 0) + (f.story_photo ? 1 : 0))/n); },

    // 화면 왼쪽 위의 목표
    goal() {
      if (state.flags.story_ending) return K.parts.ending?.goal() ?? null;
      if (!playing || moving) return null;
      const L = LOOPS[state.loop], rest = story.missing();
      if (rest.length) return { text: L.goal, pins: true, board: true };
      const text = !story.linksDone() ? GOALS.board : state.loop === 4 && !story.orderDone ? GOALS.timeline : state.loop === LAST && !story.photoDone ? GOALS.photo : GOALS.board;
      return { text, pins: true, board: true, ready: true };
    },

    openBoard() { if (playing && !moving && !state.flags.story_ending && !K.layers.length) K.parts.board?.open(); },

    solveLink(id) { const f = flags(); if (!f.story_links.includes(id)) f.story_links.push(id); changed(); },
    solveOrder() { flags().story_order = true; changed(); },
    placePhoto() { flags().story_photo = true; changed(); },

    // 보드에서 결론까지 본 뒤 부른다
    async completeLoop() {
      if (moving || !story.solved()) return; moving = true; const n = state.loop, mine = ++run;
      K.parts.hud?.clear(); K.parts.board?.close({ look: false }); events.emit('loop:complete', { n });
      if (n >= LAST) { state.flags.story_ending = 'testimony'; moving = false; K.progressChanged(); events.emit('ending:start', {}); return; }
      await K.parts.hud?.say(LOOPS[n].outro, { delay: 0.5 }); if (mine !== run) return;
      await blackout(); if (mine !== run) return;
      await start(n + 1); if (mine !== run) return;
      moving = false; K.parts.hud?.refresh(true);
    },
  };

  function changed() { pushProgress(); K.progressChanged(); K.parts.hud?.refresh(true); }
  // 보드 방의 실제 보드(세션 3)에도 진행도를 알린다
  function pushProgress() { const b = engine?.rooms?.get?.('board'); try { b?.setBoardProgress?.(story.progress()); } catch (err) { console.warn('[story] setBoardProgress', err); } }

  // 전구가 몇 번 깜빡이다 꺼진다. 점멸 줄이기를 켜면 천천히 어두워지기만 한다.
  async function blackout() {
    K.sound('light_flicker');
    if (!state.settings.reduceFlashing) for (const [a, t] of [[0.55, 0.09], [0.1, 0.16], [0.8, 0.07], [0.15, 0.28]]) await K.fade(a, t);
    K.sound('power_out'); await K.fade(1, state.settings.reduceFlashing ? 1.4 : 0.16); await K.wait(1.5);
  }
  async function start(n) { // 거실로 되돌린 뒤 회차를 연다. 화면은 이미 어둡다.
    events.emit('loop:start', { n }); toLiving(); await Promise.all([K.wait(0.9), engine?.warming]); await K.fade(0, 1.6); // 새 회차의 준비가 끝난 뒤에 밝힌다
  }
  function toLiving() {
    engine?.shell?.doors?.forEach((d) => { if (d.id !== 'door_front') engine.shell.setDoor(d.id, false); });
    engine?.toSpawn?.(state.loop); engine?.player?.toggleFlashlight?.(true);
  }

  /* 이벤트 */
  const stops = [
    events.on('loop:start', ({ n }) => {
      const loop = Number.isInteger(n) ? n : state.loop, again = playing && lastLoop === loop && lastStart > 0; lastLoop = loop; lastStart = performance.now(); playing = true; sofa = null;
      // 중간 회차부터 시작해도(?loop=3) 지난 회차의 단서와 연결은 갖춘 상태로 만든다
      const f = flags(); for (const id of cluesUpTo(loop - 1)) if (!state.clues.includes(id)) state.clues.push(id);
      for (const l of LINKS) if (l.loop < loop && !f.story_links.includes(l.id)) f.story_links.push(l.id);
      if (loop > 4) f.story_order = true;
      pushProgress();
      if (f.story_ending) { run++; moving = false; events.emit('ending:start', {}); return; }
      try { engine?.rooms?.get?.('entry')?.setEnding?.(false); } catch { /* 아직 없는 기능 */ }
      if (!again) K.parts.hud?.say(LOOPS[loop].intro, { delay: moving ? 1.6 : 0.9 });
      K.parts.hud?.refresh(true);
    }),
    events.on('clue:found', ({ id }) => {
      if (!CLUES[id] || state.flags.story_ending) return;
      if (!story.missing().length && CLUES[id].loop === state.loop) pendingAfter = true;
    }),
    events.on('interact', ({ id }) => {
      if (!playing || moving || state.flags.story_ending) return;
      if (id === 'board') { queueMicrotask(story.openBoard); return; }
      if (id === 'sofa_view') { lookFromSofa(); return; }
      if (CLUES[id]) queueMicrotask(() => K.parts.document?.open(id));
    }),
    // 잡히면 같은 회차의 처음으로. 단서와 추리는 그대로 남는다.
    // 귀신 담당이 먼저 loop:start 를 보내면 여기서는 한 번 더 보내지 않는다.
    events.on('ghost:catch', async () => {
      if (!playing || moving || state.flags.story_ending) return; moving = true; const mine = ++run, n = state.loop, before = lastStart; K.parts.hud?.clear();
      K.layers.slice().reverse().forEach((l) => l.close({ look: false }));
      await K.wait(0.7); await K.fade(1, 0.35); await K.wait(1.1); if (mine !== run) return;
      if (lastStart === before) { events.emit('loop:start', { n }); toLiving(); }
      await K.fade(0, 1.4); if (mine !== run) return; moving = false;
      K.parts.hud?.refresh(true); K.parts.hud?.say(CAUGHT[caught++ % CAUGHT.length]);
    }),
  ];
  let lastLoop = 0, pendingAfter = false;

  /* 소파에 앉아 직접 확인하는 단서.
   * 방 담당이 sit 으로 만들었으면 앉아서 복도 쪽(동쪽, 북쪽)을 볼 때까지 기다리고, 아니면 바로 확인한다. */
  function lookFromSofa() { if (sofa || state.hasClue('sofa_view') && !cluesOf(state.loop).includes('sofa_view')) return; sofa = { t: 0, look: 0, told: false, asked: false }; }
  function updateSofa(dt) {
    if (!sofa) return; sofa.t += dt; const p = state.player;
    if (sofa.told) return;
    if (sofa.t > 0.8 && sofa.sat === undefined) sofa.sat = !!p?.sitting;
    if (sofa.sat && !p.sitting) { sofa = null; return; }
    const f = p?.forward, toHall = !sofa.sat || !f || (f.x > 0.25 && f.z < 0.15);
    if (sofa.t > 1.2 && toHall) sofa.look += dt;
    if (sofa.sat && !toHall && sofa.t > 3.5 && !sofa.asked) { sofa.asked = true; K.parts.hud?.say([SOFA_LOOK]); }
    if (sofa.look > 0.7 || sofa.t > 14) {
      sofa.told = true; const first = !state.hasClue('sofa_view');
      K.parts.hud?.say(SOFA_LINES).then(() => { sofa = null; }); if (first) events.emit('clue:found', { id: 'sofa_view' });
    }
  }

  function update(dt) {
    dt *= K.speed; if (!playing) return; updateSofa(dt);
    // 마지막 단서의 화면을 닫고 자막이 비면 보드로 가라고 알려 준다
    if (pendingAfter && !K.layers.length && !K.parts.hud?.busy && !sofa && !moving) { pendingAfter = false; if (!story.missing().length && !story.solved()) K.parts.hud?.say(LOOPS[state.loop].after); }
  }

  story.reset = () => { run++; playing = false; moving = false; sofa = null; pendingAfter = false; lastLoop = 0; caught = 0; K.fade(0, 0.01); K.parts.hud?.clear(); K.parts.hud?.refresh(); };
  // 보드에서 알려 줄, 아직 찾지 못한 단서가 있는 곳
  story.missingRooms = () => [...new Set(story.missing().map((id) => id === 'sofa_view' ? '거실 소파' : ROOM_NAMES[CLUES[id].room]))];
  K.parts.story = story;
  return { update, dispose() { run++; stops.forEach((s) => s()); delete K.parts.story; K.release(); } };
}
