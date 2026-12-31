// 미리보기의 자동 점검. 화면을 그리지 않고 게임을 빠르게 돌려 귀신의 길과 추격을 시험한다.
const DT = 1/60, wait = () => new Promise((r) => setTimeout(r)), hyp = Math.hypot;

// 화면 없이 게임을 돌린다. fn 이 false 를 돌려주면 멈춘다. 40ms 마다 브라우저에 차례를 넘긴다
async function run(engine, seconds, fn) { let mark = performance.now(); for (let t = 0; t < seconds; t += DT) { if (fn && fn(t) === false) return t; engine.step(DT); if (performance.now() - mark > 40) { await wait(); mark = performance.now(); } } return seconds; }
async function quiet(engine, job) {
  const { veil } = engine.ghost, draw = veil.render, volume = engine.state.settings.volume; engine.stop(); veil.render = () => {}; engine.state.settings.volume = 0;
  try { return await job(); } finally { veil.render = draw; engine.state.settings.volume = volume; Object.assign(engine.player.virtual, { x: 0, z: 0, run: false }); engine.ghost.restartOnCatch = true; engine.player.frozen = false; engine.newGame({ loop: 3 }); engine.start(); }
}

/* 모든 방을 돌며 벽과 문짝을 뚫지 않는지 본다 */
export const checkPaths = (engine, say = () => {}) => quiet(engine, async () => {
  const G = engine.ghost, { shell } = engine, r = { legs: 0, failed: [], wall: 9, leaf: 9, closed: 0, still: 0 }; engine.newGame({ loop: 4 }); engine.player.teleport(0.8, -0.8, 0);
  const toLeaf = (x, z, s) => { const a = s.bx - s.ax, b = s.bz - s.az, t = Math.max(0, Math.min(1, ((x - s.ax)*a + (z - s.az)*b)/(a*a + b*b))); return hyp(x - s.ax - a*t, z - s.az - b*t) - s.r; };
  for (const closed of [true, false]) for (const w of [...G.waypoints].sort(() => Math.random() - 0.5)) {
    if (closed) shell.doors.forEach((d) => shell.setDoor(d.id, false)); await run(engine, 0.1); const from = r.legs ? {} : { position: { x: 3.3, z: -9 } }; G.stage({ ...from, fade: 0.01, walkTo: { x: w.x, z: w.z }, speed: 2.55 }); r.legs++; say(`${r.legs} / ${G.waypoints.length*2}`);
    let still = 0, x = G.position.x, z = G.position.z, ok = false;
    await run(engine, 40, () => {
      const p = G.position; still = hyp(p.x - x, p.z - z) < 0.002 ? still + DT : 0; r.still = Math.max(r.still, still); x = p.x; z = p.z;
      for (const list of engine.world.boxes()) for (const b of list) if (b.max.y > 0.12 && b.min.y < 1.55) r.wall = Math.min(r.wall, hyp(Math.max(b.min.x - p.x, 0, p.x - b.max.x), Math.max(b.min.z - p.z, 0, p.z - b.max.z)));
      for (const d of shell.doors) { if (d.id === 'door_front') continue; const q = toLeaf(p.x, p.z, d.segment); r.leaf = Math.min(r.leaf, q); if (d.angle < 0.05 && q < 0) r.closed++; } if (!G.staged?.walkTo) { ok = true; return false; }
    });
    if (!ok) r.failed.push(w.room);
  }
  G.dismiss({ fade: 0.01 });
  return [[!r.failed.length, `길 ${r.legs}개 중 ${r.legs - r.failed.length}개 완주${r.failed.length ? ` (실패: ${r.failed.join(', ')})` : ''}`], [r.wall > 0.10, `몸의 중심과 벽·가구 사이 최소 ${r.wall.toFixed(2)} m`], [r.leaf > 0.05 && !r.closed, `몸의 중심과 문짝 사이 최소 ${r.leaf.toFixed(2)} m, 닫힌 문을 지나간 적 ${r.closed ? '있음' : '없음'}`], [r.still < 3, `한자리에 가장 오래 멈춘 시간 ${r.still.toFixed(1)} 초 (문 여는 시간 포함)`]];
});

/* 봇이 플레이어 대신 돌아다니다 쫓긴다. calm: 침착하게 도망친다, panic: 늦게 알아채고 아무 데나 뛴다 */
export const checkChase = (engine, { mode = 'calm', games = 12 } = {}, say = () => {}) => quiet(engine, async () => {
  const G = engine.ghost, { nav } = G, { player, shell } = engine, P = engine.state.player, spots = () => [...engine.rooms.values()].flatMap((r) => r.hideSpots), n = { chases: 0, caught: 0, hidden: 0 }; let caught = false; const off = engine.events.on('ghost:catch', () => { caught = true; });
  const flee = () => { // 침착한 봇: 귀신보다 먼저 닿는 길로 숨을 곳이나 먼 곳에 간다
    let best = null, top = -1e9; for (const speed of [G.rule.chase, G.rule.suspect]) {
      if (best?.good) break; const field = nav.field(G.position, { doorCost: 1.5 + G.rule.door*speed, comfort: 0 }), race = { field, speed }, mine = field && nav.field(P.position, { race, doorCost: 2.2, comfort: 0 }); if (!mine) continue;
      const gap = (p) => { const i = nav.nearest(p.x, p.z); return i >= 0 && Number.isFinite(mine[i]) && Number.isFinite(field[i]) ? field[i] - (mine[i]/2.9 + 0.2)*speed : -1; }, put = (score, o) => { if (score > top) { top = score; best = { ...o, race }; } };
      for (const hide of spots()) { const g = gap(hide.exitPosition); if (g > 4.4) put(20 + g, { good: true, x: hide.exitPosition.x, z: hide.exitPosition.z, hide }); }
      for (const w of G.waypoints) { const g = gap(w), wide = w.room === 'hall' || w.room === 'living', good = speed === G.rule.chase && wide && g > 5; if (g >= 0) put((good ? 10 : 0) + g + (wide ? 1 : -3), { good, x: w.x, z: w.z }); }
    } return best;
  };
  const scatter = () => { const far = (w) => hyp(w.x - G.position.x, w.z - G.position.z) - 0.6*hyp(w.x - P.position.x, w.z - P.position.z) + Math.random()*3; return [...G.waypoints].map((w) => ({ ...w, far: far(w) })).sort((a, b) => b.far - a.far)[0]; };
  for (let k = 0; k < games; k++) {
    say(`${k + 1} / ${games}판, 추격 ${n.chases}번`); await run(engine, 8, () => !!engine.scares?.caught); engine.newGame({ loop: 2 + k % 3 }); G.restartOnCatch = false; caught = false; G.info.rest = 0.5; shell.doors.forEach((d) => shell.setDoor(d.id, d.id !== 'door_front' && Math.random() < 0.4)); let last = '', react = 0, goal = null, think = 0, stay = 0, hold = 0;
    await run(engine, 90, () => {
      if (caught) { n.caught++; return false; } const chase = G.state === 'chase', v = player.virtual; v.z = 0; v.run = chase; if (G.state !== last) { last = G.state; goal = null; react = 0; if (chase) n.chases++; } react += DT;
      if (P.hidden) { if ((stay += DT) > 14 && G.state !== 'search' && !chase) { player.leavePose(); stay = 0; } return true; } if (chase && react < (mode === 'calm' ? 0.6 : 1.4)) return true;
      if (chase && mode === 'calm') { if ((think -= DT) <= 0) { think = 0.35; const next = flee(); if (next) goal = { ...next, route: null }; } } else if (!goal || (goal.t = (goal.t ?? 14) - DT) < 0) goal = chase ? scatter() : { ...G.waypoints[Math.random()*G.waypoints.length | 0] }; if (!goal) return true;
      if (hyp(goal.x - P.position.x, goal.z - P.position.z) < 0.42) { if (goal.hide && (G.distance > 4.3 || !G.sees())) { n.hidden++; stay = 0; player.hide(goal.hide); return true; } if (!goal.hide && (!chase || mode !== 'calm') && (hold += DT) > (chase ? 1.2 : 0)) { goal = null; hold = 0; } return true; }
      if (!goal.route || (goal.again = (goal.again ?? 0) - DT) <= 0) { goal.again = 0.3; goal.at = 0; goal.route = nav.path(P.position, goal, goal.race ? { race: goal.race, comfort: 0, doorCost: 2.2 } : {}); } const { route } = goal; if (!route) return true;
      while (goal.at < route.length - 1 && hyp(nav.X(route[goal.at]) - P.position.x, nav.Z(route[goal.at]) - P.position.z) < 0.22) goal.at++;
      for (const d of nav.doors) if (!d.open && hyp(d.center.x - P.position.x, d.center.z - P.position.z) < 1 && route.some((i) => nav.doors[nav.doorAt[i]] === d)) engine.events.emit('door:toggle', { id: d.id, open: true });
      player.yaw = Math.atan2(P.position.x - nav.X(route[goal.at]), P.position.z - nav.Z(route[goal.at])); v.z = -1; return true;
    });
  }
  off(); const text = `${games}판에서 추격 ${n.chases}번, 숨기 ${n.hidden}번, 잡힘 ${n.caught}번`; return [[mode === 'calm' ? n.caught === 0 && n.chases > 0 : n.chases > 0, `${mode === 'calm' ? '침착한 봇' : '허둥대는 봇'}: ${text}`]];
});
