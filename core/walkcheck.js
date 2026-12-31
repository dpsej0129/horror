// 걷기 점검: 실제 이동 입력으로 모든 방을 드나들며 문, 통로, 충돌을 확인한다.
// 가구를 넣은 뒤 다시 돌리면 문 앞이 막혔는지 바로 알 수 있다. 화면은 그리지 않아 몇 초면 끝난다.
export async function runWalkCheck(engine, { onLine = () => {} } = {}) {
  const { player: p, shell, house, events, state } = engine;
  const wasRunning = engine.running; engine.stop();
  const keep = { x: p.position.x, z: p.position.z, yaw: p.yaw, doors: { ...state.doors }, locks: { ...state.locks } };
  shell.doors.forEach((d) => shell.setDoor(d.id, false));
  const results = [];
  const step = () => engine.step(1/60), wait = (n) => { for (let i = 0; i < n; i++) step(); };
  const halt = () => { p.virtual.x = p.virtual.z = 0; };
  const go = (x, z, max = 480) => {
    for (let i = 0; i < max; i++) {
      const dx = x - p.position.x, dz = z - p.position.z, d = Math.hypot(dx, dz);
      if (d < 0.12) { halt(); return true; }
      p.yaw = Math.atan2(-dx, -dz); p.pitch = 0; p.virtual.z = -Math.min(1, d*4 + 0.2); step();
    }
    halt(); return false;
  };
  const face = (x, y, z) => {
    const c = p.position; p.yaw = Math.atan2(-(x - c.x), -(z - c.z)); p.pitch = Math.atan2(y - p.eyeHeight, Math.hypot(x - c.x, z - c.z)); wait(24);
  };
  const line = (name, ok, detail = '') => { const r = { name, ok, detail }; results.push(r); onLine(r); };
  const pause = () => new Promise((r) => setTimeout(r));

  p.teleport(house.spawn.x, house.spawn.z, house.spawn.yaw); wait(5);
  line('거실에서 주방으로', go(1, -0.9) && go(-0.95, -0.9) && state.player.room === 'kitchen');
  line('주방에서 거실로', go(1, -0.9) && state.player.room === 'living');
  line('거실에서 복도로', go(3.3, -4.9) && go(3.3, -6) && state.player.room === 'hall');
  await pause();
  for (const d of shell.doors) {
    if (d.id === 'door_front') continue;
    const room = d.rooms[1], s = Math.sign(d.openDir[0]), z = d.center.z, bad = [];
    const need = (ok, text) => { if (!ok) bad.push(text); };
    state.locks[d.id] = false;
    need(go(3.3, z), '문 앞까지 못 감'); face(d.center.x, 1.2, z);
    need(engine.target?.id === d.id, `조사 대상이 문이 아님(${engine.target?.id ?? '없음'})`);
    go(d.center.x + s*0.8, z, 120); need(state.player.room === 'hall', '닫힌 문을 통과함'); go(3.3, z);
    face(d.center.x, 1.2, z); events.emit('interact', { id: d.id }); wait(120); need(d.angle > 1.55, '문이 끝까지 안 열림');
    need(engine.visibleRooms.has(room), '열린 방이 안 보임');
    need(go(d.center.x + s*0.75, z) && state.player.room === room, '방으로 못 들어감');
    need(go(3.3, z) && state.player.room === 'hall', '복도로 못 나옴');
    events.emit('interact', { id: d.id }); wait(140); need(d.angle === 0, '문이 안 닫힘');
    line(`${room} 문`, !bad.length, bad.join(', '));
    await pause();
  }
  const front = shell.doorById.door_front; state.locks.door_front = true;
  const near = go(3.3, -15.2); events.emit('interact', { id: 'door_front' }); wait(60);
  line('현관문 잠김', near && !front.open && front.angle === 0);

  // 벽에 비벼 보기: 모든 방의 둘레로 밀어붙여도 밖으로 나가지 않아야 한다
  const extras = [...engine.rooms.values()].flatMap((r) => (r.extraArea?.[state.loop] ? [r.extraArea[state.loop]] : [])); // 5회차에 늘어난 거실처럼 공통 좌표에 없는 자리
  const inExtra = (q) => extras.some((a) => q.x > a.x[0] - 0.05 && q.x < a.x[1] + 0.05 && q.z > a.z[0] - 0.05 && q.z < a.z[1] + 0.05);
  let out = 0;
  for (const r of Object.values(house.rooms)) {
    for (let k = 0; k < 16; k++) {
      p.teleport((r.x[0] + r.x[1])/2, (r.z[0] + r.z[1])/2, k/16*Math.PI*2); p.virtual.z = -1; p.virtual.run = true; wait(70);
      if (!engine.roomAt(p.position.x, p.position.z, 0.05) && !inExtra(p.position)) out++;
    }
    halt(); p.virtual.run = false; await pause();
  }
  line('벽 통과 없음', out === 0, out ? `${out}번 벗어남` : '');

  Object.assign(state.locks, keep.locks); for (const k of Object.keys(state.locks)) if (!(k in keep.locks)) delete state.locks[k];
  shell.doors.forEach((d) => shell.setDoor(d.id, !!keep.doors[d.id])); p.teleport(keep.x, keep.z, keep.yaw); wait(1);
  if (wasRunning) engine.start();
  return results;
}
