// 귀신의 판단과 이동: 숨음 → 배회 → 의심 → 추격 → 수색 → 사라짐.
// 길은 집과 방 모듈의 충돌 상자로 만든 격자에서 찾으므로 가구가 바뀌어도 따로 고칠 것이 없다.
// 다른 모듈은 engine.ghost 로 쓴다 (notes/s6.md 참고).
import * as THREE from 'three';
import { createGhostBody, createGhostVeil } from './model.js';
import { resolveCircle, raycastBoxes } from '../core/player.js';

export const STATES = Object.freeze(['hidden', 'wander', 'suspect', 'chase', 'search', 'vanish']);

// 회차별 성격. 플레이어는 걷기 1.65, 달리기 3.1 m/s 이므로 달리면 항상 벌어진다
export const LOOPS = Object.freeze({
  1: { hunt: false },
  2: { hunt: true, grace: 42, rest: [34, 52], stay: 48, wander: 0.72, suspect: 0.95, chase: 2.10, sight: 6.0, hear: 6.5, search: 9, windup: 1.5, door: 0.95 },
  3: { hunt: true, grace: 32, rest: [28, 44], stay: 58, wander: 0.80, suspect: 1.10, chase: 2.32, sight: 6.8, hear: 7.5, search: 11, windup: 1.3, door: 0.80 },
  4: { hunt: true, grace: 24, rest: [22, 36], stay: 70, wander: 0.90, suspect: 1.25, chase: 2.55, sight: 7.6, hear: 8.5, search: 13, windup: 1.1, door: 0.65 },
  5: { hunt: false },
});

// 목표 이미지 15 의 달려드는 모습. 추격할 때와 연출할 때 같이 쓴다
export const CHASE_LOOK = Object.freeze({ soft: 0.05, halo: 0.05, gloom: 0.26, double: 0, mist: 1.35, glow: 0xd8d0c0, glowK: 0.30, pose: { gait: 1, lean: 0.42, reach: 1, run: 1, jaw: 0.24, stir: 1, hunch: 0.35, headTilt: -0.34, headYaw: 0, headPitch: -0.27, spread: 0.6 } });

const RADIUS = 0.22, CELL = 0.1, CATCH = 0.74, PACE = 2.9; // PACE: 달리기 3.1 에서 모퉁이를 도는 만큼 뺀 속도
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const rand = (a, b) => a + Math.random()*(b - a);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* ------------------------------------------------------------------ 길 찾기 격자 */

export function createNav(engine) {
  const rooms = Object.values(engine.house.rooms), doors = engine.shell.doors.filter((d) => d.id !== 'door_front');
  const x0 = Math.min(...rooms.map((r) => r.x[0])) - 0.3, x1 = Math.max(...rooms.map((r) => r.x[1])) + 0.3, z0 = Math.min(...rooms.map((r) => r.z[0])) - 0.3, z1 = Math.max(...rooms.map((r) => r.z[1])) + 0.3;
  const W = Math.ceil((x1 - x0)/CELL), H = Math.ceil((z1 - z0)/CELL), N = W*H;
  const inside = new Uint8Array(N), wall = new Uint8Array(N), open = new Uint8Array(N), doorAt = new Int8Array(N).fill(-1), clear = new Float32Array(N);
  const X = (i) => x0 + (i % W + 0.5)*CELL, Z = (i) => z0 + ((i/W | 0) + 0.5)*CELL, idx = (x, z) => { const a = Math.floor((x - x0)/CELL), b = Math.floor((z - z0)/CELL); return a < 0 || b < 0 || a >= W || b >= H ? -1 : b*W + a; };
  // 방 안쪽과 통로
  const spans = engine.house.openings.filter((o) => o.id !== 'door_front').map((o) => { const lo = Math.min(...o.at) - 0.12, hi = Math.max(...o.at) + 0.12, a = o.center - o.width/2, b = o.center + o.width/2; return { door: doors.findIndex((d) => d.id === o.id), box: o.axis === 'x' ? [lo, hi, a, b] : [a, b, lo, hi] }; });
  for (let i = 0; i < N; i++) {
    const x = X(i), z = Z(i); if (engine.roomAt(x, z)) inside[i] = 1;
    for (const s of spans) if (x > s.box[0] && x < s.box[1] && z > s.box[2] && z < s.box[3]) { inside[i] = 1; if (s.door >= 0) doorAt[i] = s.door; }
  }

  let key = '', keyDoors = '', built = 0;
  function signature() { let n = 0, s = 0; for (const list of engine.world.boxes()) for (const b of list) { n++; s += b.min.x*3.1 + b.min.z*7.3 + b.max.x*1.7 + b.max.z*2.9 + b.max.y; } return `${n}:${s.toFixed(3)}`; }
  function mark(target, list) {
    for (const b of list) {
      if (b.max.y <= 0.12 || b.min.y >= 1.55) continue;
      const a0 = Math.max(0, Math.floor((b.min.x - RADIUS - x0)/CELL)), a1 = Math.min(W - 1, Math.floor((b.max.x + RADIUS - x0)/CELL)), c0 = Math.max(0, Math.floor((b.min.z - RADIUS - z0)/CELL)), c1 = Math.min(H - 1, Math.floor((b.max.z + RADIUS - z0)/CELL));
      for (let c = c0; c <= c1; c++) for (let a = a0; a <= a1; a++) { const i = c*W + a, dx = X(i) - clamp(X(i), b.min.x, b.max.x), dz = Z(i) - clamp(Z(i), b.min.z, b.max.z); if (dx*dx + dz*dz < RADIUS*RADIUS) target[i] = 1; }
    }
  }
  // 가구에 둘러싸여 복도에서 걸어갈 수 없는 빈자리를 지운다. 남겨 두면 그곳을 목적지로 골라 영영 닿지 못한다
  const seen = new Uint8Array(N), stack = new Int32Array(N);
  function dropIslands() {
    let seed = -1, best = 9; for (let i = 0; i < N; i++) if (open[i]) { const d = Math.hypot(X(i) - 3.3, Z(i) + 9.9); if (d < best) { best = d; seed = i; } } if (seed < 0) return;
    seen.fill(0); seen[seed] = 1; stack[0] = seed; let n = 1; while (n) { const i = stack[--n]; for (const k of [i - 1, i + 1, i - W, i + W]) if (k >= 0 && k < N && open[k] && !seen[k]) { seen[k] = 1; stack[n++] = k; } }
    for (let i = 0; i < N; i++) if (!seen[i]) open[i] = 0;
  }
  // 충돌 상자나 문이 바뀌었을 때만 다시 만든다
  function refresh() {
    const k = signature(), kd = doors.map((d) => `${d.angle.toFixed(1)}${d.locked && !d.open ? 'L' : ''}`).join();
    if (k === key && kd === keyDoors) return false;
    if (k !== key) { built++; wall.fill(0); for (const list of engine.world.boxes()) mark(wall, list); }
    key = k; keyDoors = kd;
    for (let i = 0; i < N; i++) { open[i] = inside[i] && !wall[i] ? 1 : 0; if (open[i] && doorAt[i] >= 0) { const d = doors[doorAt[i]]; if (d.locked && !d.open && d.angle < 0.05) open[i] = 0; } }
    for (const d of doors) { // 열린 문짝
      if (d.angle < 0.05) continue; const s = d.segment, r = RADIUS*0.86 + s.r;
      for (let i = idx(Math.min(s.ax, s.bx) - 0.4, Math.min(s.az, s.bz) - 0.4), e = 0; e < 200; e++) { const a = e % 14, c = e/14 | 0, n = i + c*W + a; if (i < 0 || n >= N) continue; const x = X(n), z = Z(n), dx = s.bx - s.ax, dz = s.bz - s.az, t = clamp(((x - s.ax)*dx + (z - s.az)*dz)/(dx*dx + dz*dz)); if (Math.hypot(x - s.ax - dx*t, z - s.az - dz*t) < r) open[n] = 0; }
    }
    dropIslands();
    // 벽까지의 여유. 넓은 곳으로 다니게 한다
    for (let i = 0; i < N; i++) clear[i] = open[i] ? 9 : 0;
    for (let i = W + 1; i < N; i++) if (open[i]) clear[i] = Math.min(clear[i], clear[i - 1] + 1, clear[i - W] + 1, clear[i - W - 1] + 1.4, clear[i - W + 1] + 1.4);
    for (let i = N - W - 2; i >= 0; i--) if (open[i]) clear[i] = Math.min(clear[i], clear[i + 1] + 1, clear[i + W] + 1, clear[i + W + 1] + 1.4, clear[i + W - 1] + 1.4);
    return true;
  }

  // 가장 가까운 빈 칸
  function nearest(x, z, max = 9) {
    const c = idx(clamp(x, x0 + 0.01, x1 - 0.01), clamp(z, z0 + 0.01, z1 - 0.01)); if (open[c]) return c;
    let best = -1, bd = Infinity; const cx = c % W, cz = c/W | 0;
    for (let b = -max; b <= max; b++) for (let a = -max; a <= max; a++) { const px = cx + a, pz = cz + b; if (px < 0 || pz < 0 || px >= W || pz >= H) continue; const i = pz*W + px, d = a*a + b*b; if (open[i] && d < bd) { bd = d; best = i; } }
    return best;
  }

  const g = new Float32Array(N), from = new Int32Array(N), heapI = new Int32Array(N*4), heapF = new Float32Array(N*4); let hn = 0;
  const pushH = (i, f) => { if (hn >= heapI.length) return; let k = hn++; while (k) { const p = (k - 1) >> 1; if (heapF[p] <= f) break; heapF[k] = heapF[p]; heapI[k] = heapI[p]; k = p; } heapF[k] = f; heapI[k] = i; };
  const popH = () => { const top = heapI[0], f = heapF[--hn], i = heapI[hn]; let k = 0; for (;;) { let c = k*2 + 1; if (c >= hn) break; if (c + 1 < hn && heapF[c + 1] < heapF[c]) c++; if (heapF[c] >= f) break; heapF[k] = heapF[c]; heapI[k] = heapI[c]; k = c; } heapF[k] = f; heapI[k] = i; return top; };
  const STEP = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  // 다익스트라/A*. goal 이 없으면 모든 칸까지의 거리(m)를 g 에 채운다
  function flood(start, goal = -1, { avoid = null, doorCost = 1.5, comfort = 1, race = null } = {}) { // race: 귀신보다 먼저 닿는 칸만 지나간다
    g.fill(Infinity); hn = 0; if (start < 0) return false; g[start] = 0; from[start] = -1;
    const gx = goal >= 0 ? X(goal) : 0, gz = goal >= 0 ? Z(goal) : 0, hx = (i) => (goal >= 0 ? Math.hypot(X(i) - gx, Z(i) - gz) : 0); pushH(start, hx(start));
    while (hn) {
      const f = heapF[0], i = popH(); if (i === goal) return true; if (f > g[i] + hx(i) + 1e-3) continue;
      const cx = i % W, cz = i/W | 0;
      for (const [a, b, l] of STEP) {
        const px = cx + a, pz = cz + b; if (px < 0 || pz < 0 || px >= W || pz >= H) continue; const n = pz*W + px; if (!open[n]) continue;
        if (a && b && (!open[cz*W + px] || !open[pz*W + cx])) continue; // 모서리를 가로지르지 않는다
        if (avoid && Math.hypot(X(n) - avoid.x, Z(n) - avoid.z) < avoid.r) continue;
        let c = l*CELL*(1 + comfort*Math.max(0, 3.5 - clear[n])*0.22); if (doorAt[n] >= 0 && doorAt[i] < 0 && doors[doorAt[n]].angle < 0.9) c += doorCost;
        if (race && (g[i] + c)/PACE + 0.2 > (race.field[n] - CATCH)/race.speed) continue;
        if (g[i] + c < g[n] - 1e-5) { g[n] = g[i] + c; from[n] = i; pushH(n, g[n] + hx(n)); }
      }
    }
    return goal < 0;
  }
  function path(a, b, opt) {
    const s = nearest(a.x, a.z), e = nearest(b.x, b.z); if (s < 0 || e < 0) return null; if (!flood(s, e, opt)) return null;
    const out = []; for (let i = e; i >= 0; i = from[i]) out.push(i); return out.reverse();
  }
  const distance = (a, b) => { const s = nearest(a.x, a.z), e = nearest(b.x, b.z); return s >= 0 && e >= 0 && flood(s, e) ? g[e] : Infinity; };
  function field(a, opt) { if (!flood(nearest(a.x, a.z), -1, opt)) return null; return Float32Array.from(g); }
  // 두 점 사이를 곧장 걸을 수 있는지
  function straight(x, z, tx, tz) { const d = Math.hypot(tx - x, tz - z), n = Math.ceil(d/0.04); for (let k = 0; k <= n; k++) { const t = n ? k/n : 0, i = idx(x + (tx - x)*t, z + (tz - z)*t); if (i < 0 || !open[i]) return false; } return true; }

  refresh();
  return { W, H, N, CELL, x0, z0, X, Z, idx, open, inside, doorAt, clear, doors, refresh, get built() { return built; }, nearest, path, distance, field, straight, isOpen: (x, z) => { const i = idx(x, z); return i >= 0 && !!open[i]; } };
}

/* ------------------------------------------------------------------ 본체 */

export function createSystem(ctx, engine) {
  const { events, state } = ctx, { player, shell } = engine, P = state.player;
  const body = createGhostBody({ detail: { low: 0, medium: 1, high: 2 }[engine.quality] ?? 1 }), veil = createGhostVeil(engine, body), nav = createNav(engine);
  const pos = new THREE.Vector3(3.3, 0, -13), eye = new THREE.Vector3(), v = new THREE.Vector3(), headAt = new THREE.Vector3();
  const now = { state: 'hidden', t: 0, yaw: 0, wantYaw: 0, speed: 0, opacity: 0, wantOpacity: 0, fade: 1.2, suspicion: 0, omen: 0, rest: 30, stay: 0, seenAgo: 99, uiAgo: 9, clock: 0 };
  let rule = LOOPS[1], loop = 1, route = null, routeK = 0, goal = null, repath = 0, sync = 0, doorWait = null, lastSeen = new THREE.Vector3(), heard = null, plan = null, chaseInfo = null, enabled = true, staged = null, waypoint = null, witnessed = null, holdFor = 0, visited = [], quietAfter = 0, stuck = 0, badDoor = {};

  // 방마다 들를 자리. 가구를 피해 가장 넓은 칸을 고른다
  let waypoints = [];
  function findWaypoints() {
    waypoints = [];
    for (const [id, r] of Object.entries(engine.house.rooms)) {
      const w = r.x[1] - r.x[0], d = r.z[1] - r.z[0], spots = id === 'hall' ? [[0.5, 0.12], [0.5, 0.5], [0.5, 0.9]] : id === 'living' ? [[0.25, 0.3], [0.75, 0.3], [0.6, 0.75]] : [[0.5, 0.5]];
      for (const [a, b] of spots) {
        const cx = r.x[0] + w*a, cz = r.z[0] + d*b; let best = null, score = -Infinity;
        for (const part of [0.22, 0.48]) if (!best) for (let z = cz - d*part; z <= cz + d*part; z += 0.1) for (let x = cx - w*part; x <= cx + w*part; x += 0.1) { const i = nav.idx(x, z); if (i < 0 || !nav.open[i]) continue; const s = Math.min(6, nav.clear[i]) - Math.hypot(x - cx, z - cz)*1.5; if (s > score) { score = s; best = { room: id, x, z }; } }
        if (best) waypoints.push(best);
      }
    }
  }
  findWaypoints();

  const emitSound = (id, p = pos, extra = {}) => events.emit('sound:play', { id, position: new THREE.Vector3(p.x, extra.y ?? 1.2, p.z), ...extra });
  const playerAt = () => P.position, flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const tall = [], leaves = [], tallOnly = [tall]; // 시선을 가리는 키 큰 가구, 길을 막는 문짝
  function lineClear(a, b) {
    if (!engine.lineOfSight(a, b)) return false;
    tall.length = 0; for (const r of engine.rooms.values()) for (const c of r.colliders) if (c.max.y > 1.35 && c.min.y < 1.2) tall.push(c);
    v.copy(b).sub(a); const d = v.length(); if (d < 0.05) return true; v.divideScalar(d); return raycastBoxes(a, v, d - 0.35, tallOnly) >= d - 0.35;
  }

  function setState(next, info = {}) {
    if (!STATES.includes(next)) return; const prev = now.state; now.state = next; now.t = 0; sightWait = 0; plan = null; holdFor = 0; doorWait = null; stuck = 0;
    if (next === 'hidden') { now.wantOpacity = 0; now.suspicion = 0; now.rest = info.rest ?? (rule.hunt ? rand(...rule.rest) : 1e9); now.omen = 0; route = null; witnessed = null; }
    if (next === 'wander') { now.wantOpacity = 1; now.fade = 2.2; if (prev === 'hidden') now.stay = rule.stay || 40; waypoint = null; route = null; }
    if (next === 'suspect') { now.wantOpacity = 1; goal = info.goal ? { x: info.goal.x, z: info.goal.z } : { x: lastSeen.x, z: lastSeen.z }; route = null; emitSound('ghost_notice'); }
    if (next === 'chase') { now.wantOpacity = 1; now.fade = 0.5; chaseInfo = { windup: info.windup ?? Math.max(rule.windup ?? 1.3, flat(pos, playerAt()) < 3 ? 1.7 : 0), escape: -99, checked: 0, mercy: 0, near: 0, slow: false }; lastSeen.copy(playerAt()); route = null; emitSound('ghost_scream'); }
    if (next === 'search') { now.wantOpacity = 1; plan = { step: 'go', until: rule.search ?? 10, spot: null }; goal = { x: lastSeen.x, z: lastSeen.z }; route = null; }
    if (next === 'vanish') { now.wantOpacity = 0; now.fade = info.fade ?? 1.6; now.rest = info.rest ?? null; emitSound('ghost_vanish'); }
    if (prev !== next) events.emit('ghost:state', { state: next });
  }

  /* 나타날 자리: 플레이어에게 보이지 않고 충분히 먼 곳 */
  function pickSpawn() {
    const f = nav.field(playerAt()); if (!f) return null; let best = null, score = -Infinity;
    for (const w of waypoints) {
      const i = nav.nearest(w.x, w.z), d = i >= 0 ? f[i] : Infinity; if (!Number.isFinite(d) || d < 6 || w.room === P.room) continue;
      if (lineClear(P.eye, eye.set(w.x, 1.4, w.z))) continue;
      const s = -Math.abs(d - 8.5) + Math.random()*4; if (s > score) { score = s; best = w; }
    }
    return best;
  }

  function nextWaypoint() {
    const f = nav.field(pos); if (!f) return null; const fp = nav.field(playerAt()); let best = null, score = -Infinity;
    for (const w of waypoints) {
      const i = nav.nearest(w.x, w.z); if (i < 0 || !Number.isFinite(f[i]) || f[i] < 1.2) continue; const near = fp ? fp[i] : 9;
      // 플레이어 근처를 맴돌되 매번 똑바로 찾아오지는 않는다
      const s = -Math.abs(near - 4.5)*0.45 - f[i]*0.14 - (visited.includes(w) ? 3.5 : 0) + Math.random()*4.5; if (s > score) { score = s; best = w; }
    }
    if (best) { visited.push(best); if (visited.length > 3) visited.shift(); } return best;
  }

  /* 이동. 길을 따라가다 닫힌 문을 만나면 멈춰 서서 연다. 도착하면 true */
  let aim = 0, aimWait = 0, aimed = null, direct = false; // 길에서 지금 향하는 칸
  function travel(target, speed, dt, { stop = 0.15 } = {}) {
    const left = flat(pos, target); if (left <= stop) { now.speed = 0; return true; }
    if (!route || (repath -= dt) <= 0) {
      repath = 0.3; const p = nav.path(pos, target, { doorCost: 1.5 }); if (!p) { route = null; now.speed = 0; stuck += 0.3; return false; } route = p; routeK = 0;
    }
    while (routeK < route.length - 1 && Math.hypot(nav.X(route[routeK]) - pos.x, nav.Z(route[routeK]) - pos.z) < 0.12) routeK++;
    // 앞의 문
    let along = 0; for (let k = routeK; k < route.length && along < 1.3; k++) {
      along += CELL*1.1; const n = nav.doorAt[route[k]]; if (n < 0) continue; const d = nav.doors[n]; if (d.open && d.angle > 1.25) break;
      const inward = (pos.x - d.center.x)*d.openDir[0] + (pos.z - d.center.z)*d.openDir[1] > 0, gap = Math.hypot(pos.x - d.center.x, pos.z - d.center.z);
      if (gap > (inward ? 1.12 : 0.62)) break;
      now.speed = 0; now.wantYaw = Math.atan2(d.center.x - pos.x, d.center.z - pos.z);
      if (!doorWait || doorWait.id !== d.id) { doorWait = { id: d.id, t: 0, sent: false }; if (!d.open) emitSound('ghost_knob', d.center); }
      doorWait.t += dt; if (!d.open && !doorWait.sent && doorWait.t > (rule.door ?? 0.8)) { doorWait.sent = true; events.emit('door:toggle', { id: d.id, open: true }); }
      if (doorWait.t > 4.5) { badDoor[d.id] = now.clock; doorWait = null; stuck += 9; } // 플레이어가 문을 막고 있다
      return false;
    }
    doorWait = null;
    // 곧장 갈 수 있는 가장 먼 칸을 향한다
    if (aimed !== route || (aimWait -= dt) <= 0) {
      aimed = route; aimWait = 1/8; aim = routeK; for (let k = Math.min(route.length - 1, routeK + 28); k > routeK; k -= 2) if (nav.straight(pos.x, pos.z, nav.X(route[k]), nav.Z(route[k]))) { aim = k; break; }
      direct = aim >= route.length - 1 && nav.straight(pos.x, pos.z, target.x, target.z);
    } else if (aim < routeK) aim = routeK;
    const last = direct && aim >= route.length - 1, tx = last ? target.x : nav.X(route[aim]), tz = last ? target.z : nav.Z(route[aim]), d = Math.hypot(tx - pos.x, tz - pos.z) || 1;
    now.wantYaw = Math.atan2(tx - pos.x, tz - pos.z); const turn = Math.abs(wrap(now.wantYaw - now.yaw)), want = speed*clamp(1.35 - turn*0.75, 0.15, 1); now.speed += (want - now.speed)*(1 - Math.exp(-dt*6));
    const step = Math.min(d, now.speed*dt), ox = pos.x, oz = pos.z; pos.x += (tx - pos.x)/d*step; pos.z += (tz - pos.z)/d*step;
    leaves.length = 0; for (const q of shell.doors) if (q.angle > 0.05 || q.id === 'door_front' || (q.locked && !q.open)) leaves.push(q.segment); resolveCircle(pos, RADIUS*0.8, engine.world.boxes(), leaves);
    const real = Math.hypot(pos.x - ox, pos.z - oz); if (step > 0.002 && real < step*0.25) { stuck += dt; repath = Math.min(repath, 0.1); } else stuck = Math.max(0, stuck - dt); if (aim >= route.length - 1 && d <= step + 0.02) { now.speed *= 0.6; return left < 0.45; }
    return false;
  }

  /* 감각. 시야와 갈 방향은 매 프레임이 아니라 1초에 여덟 번만 다시 계산하고, 그 사이에는 지난 값을 쓴다 */
  const THINK = 1/8; let sight = 0, sightWait = 0;
  const canHunt = () => rule.hunt && enabled && !staged && !state.uiOpen && !player.frozen;
  function sees() { if (P.hidden) { sightWait = 0; return 0; } if (sightWait <= 0) { sightWait = THINK; sight = look(); } return sight; }
  function look() {
    const d = flat(pos, playerAt()); eye.set(pos.x, 1.5, pos.z);
    const alert = now.state === 'chase' || now.state === 'suspect', range = (rule.sight ?? 6)*(P.flashlight ? 1.15 : 0.9)*(P.crouching ? 0.62 : 1)*(now.state === 'chase' ? 1.7 : 1); if (d > range) return 0;
    const a = Math.abs(wrap(Math.atan2(P.position.x - pos.x, P.position.z - pos.z) - now.yaw)); if (a > (alert ? 1.55 : 1.02) && d > 0.95) return 0;
    if (!lineClear(eye, P.eye)) return 0; return clamp(1 - d/range, 0.12, 1);
  }
  function hear(p, reach) {
    if (!canHunt() || now.state === 'hidden' || now.state === 'vanish' || now.opacity < 0.3) return;
    const d = flat(pos, p), through = engine.lineOfSight(eye.set(pos.x, 1.4, pos.z), v.set(p.x, 1.2, p.z).clone()) ? 1 : 1.55; if (d*through > reach) return;
    heard = { x: p.x, z: p.z }; const k = 1 - d*through/reach; if (now.state === 'chase') { if (now.seenAgo < 4) lastSeen.set(p.x, 0, p.z); return; }
    now.suspicion = Math.min(now.state === 'suspect' ? 0.95 : 0.85, now.suspicion + 0.10 + k*0.30); if (now.state === 'suspect' && now.t > 0.8) { goal = { ...heard }; repath = 0; } if (now.state === 'search' && plan) { goal = { ...heard }; plan.step = 'go'; repath = 0; }
  }

  // 귀신이 speed 로 쫓을 때 플레이어가 달려서 벗어날 수 있는지. 가는 길의 모든 칸에 귀신보다 먼저 닿아야 하고,
  // 닿았을 때 숨는 모습을 들키지 않을 만큼(숨을 곳) 또는 한숨 돌릴 만큼(복도·거실) 떨어져 있어야 한다
  function canEscape(speed = rule.chase ?? 2.3, slow = false) {
    const field = nav.field(pos, { doorCost: 1.5 + (rule.door ?? 0.8)*speed, comfort: 0 }), mine = field && nav.field(playerAt(), { race: { field, speed }, doorCost: 2.2, comfort: 0 }); if (!mine) return false;
    const gap = (x, z) => { const i = nav.nearest(x, z); return i >= 0 && Number.isFinite(mine[i]) && Number.isFinite(field[i]) ? field[i] - (mine[i]/PACE + 0.2)*speed : -1; };
    for (const r of engine.rooms.values()) for (const s of r.hideSpots) if (gap(s.exitPosition.x, s.exitPosition.z) > 4.4) return true;
    for (const w of waypoints) if (!slow && (w.room === 'hall' || w.room === 'living') && gap(w.x, w.z) > 5) return true; // 걸어올 때는 숨을 곳까지 빠져나갈 길만 친다
    return false;
  }

  function doCatch(how) {
    chaseInfo = null; now.speed = 0; enabledCatch = false; const info = { how, position: pos.clone() };
    now.state = 'caught'; // scares.js 가 연출하고, 끝나면 loop:start 로 되돌아간다
    api.caught = info; events.emit('ghost:catch', info);
  }
  let enabledCatch = true;

  function faceTo(p) { now.wantYaw = Math.atan2(p.x - pos.x, p.z - pos.z); }

  /* 상태마다 할 일 */
  const act = {
    hidden(dt) {
      if (!canHunt() || now.uiAgo < 2) return;
      if ((now.rest -= dt) > 0) { now.omen = 0; return; }
      if (!now.omen) { const s = pickSpawn(); if (!s) { now.rest = 4; return; } pos.set(s.x, 0, s.z); now.yaw = now.wantYaw = Math.random()*6.28; now.omen = 0.001; emitSound('omen'); } // 예고: 불빛, 낮은 소리, 발소리
      now.omen += dt/5; if ((now.omen*5) % 0.95 < dt) emitSound('ghost_step', pos, { y: 0.05 });
      if (now.omen >= 1) { const f = nav.distance(pos, playerAt()); if (f < 4.5 || lineClear(P.eye, eye.set(pos.x, 1.4, pos.z))) { now.omen = 0; now.rest = 3; return; } now.omen = 0; setState('wander'); }
    },
    wander(dt) {
      now.stay -= dt; const s = sees(); if (s) { now.suspicion += dt*(0.35 + s*1.6)*(lit() ? 1.5 : 1); lastSeen.copy(playerAt()); } else now.suspicion = Math.max(0, now.suspicion - dt*0.09);
      if (now.suspicion > 0.35 && now.opacity > 0.7) { setState('suspect', { goal: s ? playerAt() : heard }); return; }
      if (now.stay <= 0 && !s) { setState('vanish'); return; }
      if (holdFor > 0) { holdFor -= dt; now.speed = 0; if (plan?.look === undefined) plan = { look: now.yaw }; now.wantYaw = plan.look + Math.sin(now.t*0.8)*0.9; return; }
      if (!waypoint) { waypoint = nextWaypoint(); route = null; if (!waypoint) { setState('vanish'); return; } }
      if (travel(waypoint, rule.wander, dt, { stop: 0.25 }) || stuck > 2) { waypoint = null; stuck = 0; plan = null; holdFor = rand(1.6, 3.6); }
    },
    suspect(dt) {
      const s = sees(); if (s) { now.suspicion += dt*(0.45 + s*1.9)*(lit() ? 1.4 : 1); lastSeen.copy(playerAt()); goal = { x: lastSeen.x, z: lastSeen.z }; } else now.suspicion = Math.max(0.12, now.suspicion - dt*0.05);
      if (s && now.suspicion >= 1 && now.uiAgo > 1.5) { setState('chase'); return; }
      if (now.t < 0.9) { faceTo(goal); now.speed = 0; return; } // 멈춰 서서 고개를 돌린다
      if (!plan) { if (travel(goal, rule.suspect, dt, { stop: 0.7 }) || stuck > 2.5 || now.t > 14) { plan = { until: now.t + 3, look: now.yaw }; stuck = 0; } return; }
      now.speed = 0; now.wantYaw = s ? now.wantYaw : plan.look + Math.sin((now.t - plan.until)*1.6)*1.1; if (now.t > plan.until) { now.suspicion = 0.1; setState('wander'); }
    },
    chase(dt) {
      const c = chaseInfo, target = playerAt(), d = flat(pos, target), s = sees(); if (s) { now.seenAgo = 0; lastSeen.copy(target); }
      if (witnessed) { chaseHide(dt); return; }
      if (P.hidden) { setState('search'); return; }
      if (now.seenAgo < 0.9) lastSeen.copy(target); // 모퉁이를 돌아도 잠깐은 방향을 안다
      if (c.windup <= 0 && (c.checked -= dt) <= 0) { c.checked = 0.3; c.slow = !canEscape(rule.chase); if (!c.slow || canEscape(rule.suspect, true)) c.escape = now.clock; } // 막다른 곳에서는 옆으로 빠져나갈 수 있게 걸어온다
      const trapped = now.clock - c.escape > (c.escape < 0 ? 0 : 2.6);
      if (c.windup > 0) { c.windup -= dt; now.speed = 0; faceTo(target); return; }
      if (trapped && s && d < 2.6) { // 달아날 길이 없으면 다가오지 않고 바라보다 사라진다
        now.speed = 0; faceTo(target); c.mercy += dt; if (c.mercy > 2.2) setState('vanish', { fade: 1.1, rest: rand(45, 60) }); return;
      }
      if (now.seenAgo > 0.9 && flat(pos, lastSeen) < (trapped ? 1.7 : 0.5)) { setState('search'); return; }
      if (now.seenAgo > 7 || stuck > 5) { setState('search'); return; }
      if (now.t > 34) { setState('vanish'); return; } // 끝없이 쫓지 않는다
      travel(lastSeen, c.slow ? rule.suspect : rule.chase, dt, { stop: trapped ? 1.6 : 0.3 });
      if (!trapped && d < CATCH && enabledCatch && !P.sitting && now.uiAgo > 1.2 && engine.lineOfSight(eye.set(pos.x, 1.4, pos.z), P.eye)) { c.near += dt; if (c.near > 0.16) doCatch('chase'); } else c.near = Math.max(0, c.near - dt*2);
    },
    search(dt) {
      const s = sees(); if (s && now.uiAgo > 1.5 && now.t > 0.4) { now.suspicion += dt*(0.8 + s*2.4); lastSeen.copy(playerAt()); faceTo(lastSeen); if (now.suspicion > 1) { setState('chase'); return; } } else now.suspicion = Math.max(0.3, now.suspicion - dt*0.05);
      plan.until -= dt;
      if (plan.step === 'go') { if (travel(goal, rule.suspect*1.15, dt, { stop: 0.3 }) || stuck > 2.5) { stuck = 0; plan.step = 'look'; plan.t = 0; plan.look = now.yaw; } }
      else if (plan.step === 'look') {
        now.speed = 0; plan.t += dt; now.wantYaw = plan.look + Math.sin(plan.t*1.5)*1.25;
        if (plan.t > 2.4) { // 숨은 곳 앞까지 다가가 보지만 열지는 않는다
          const r = engine.roomAt(pos.x, pos.z), near = [...engine.rooms.values()].flatMap((q) => q.hideSpots).filter((h) => engine.roomAt(h.exitPosition.x, h.exitPosition.z) === r && !plan.done?.includes(h.id)).sort((a, b) => (b.id === P.hideSpot) - (a.id === P.hideSpot))[0];
          if (near && plan.until > 0) { (plan.done ||= []).push(near.id); const f = near.viewDirection, l = Math.hypot(f.x, f.z) || 1; plan.at = near; goal = { x: near.exitPosition.x + f.x/l*0.62, z: near.exitPosition.z + f.z/l*0.62 }; plan.step = 'visit'; route = null; }
          else plan.step = 'leave';
        }
      } else if (plan.step === 'visit') { if (travel(goal, rule.wander, dt, { stop: 0.2 }) || stuck > 2) { stuck = 0; plan.step = 'stare'; plan.t = 0; } }
      else if (plan.step === 'stare') { now.speed = 0; plan.t += dt; faceTo(plan.at.position); if (plan.t > 1.1 && !plan.said) { plan.said = true; emitSound('ghost_breath'); } if (plan.t > 3.6) plan.step = plan.until > 0 && !plan.once ? (plan.once = true, plan.look = now.yaw, plan.t = 0, 'look') : 'leave'; }
      else { if (!waypoint) { waypoint = nextWaypoint(); route = null; plan.leave = 0; } plan.leave += dt; if (!waypoint || travel(waypoint, rule.wander*1.1, dt, { stop: 0.3 }) || plan.leave > 5 || stuck > 2) { waypoint = null; setState('vanish'); } }
    },
    vanish(dt) { now.speed *= Math.exp(-dt*3); if (now.opacity <= 0.002 && now.t > 0.3) { const rest = now.rest; setState('hidden', rest === null ? {} : { rest }); } },
    caught() { now.speed = 0; },
  };

  // 숨는 모습을 바로 앞에서 봤다: 그 앞까지 가서 찾아낸다
  function chaseHide(dt) {
    const s = witnessed; if (!P.hidden) { witnessed = null; return; }
    if (chaseInfo.windup > 0) { chaseInfo.windup -= dt; faceTo(s.exitPosition); now.speed = 0; return; }
    if (travel(s.exitPosition, rule.chase*0.62, dt, { stop: 0.22 }) || stuck > 3) { now.speed = 0; faceTo(s.position); s.wait = (s.wait || 0) + dt; if (s.wait > 1.0 && enabledCatch && !player.busy) { const q = witnessed; witnessed = null; doCatch(q.type === 'bed' ? 'bed' : 'wardrobe'); } }
  }

  const lit = () => { if (!P.flashlight) return false; v.set(pos.x, 1.2, pos.z).sub(P.eye).normalize(); return v.dot(P.forward) > 0.975; };

  const stops = [
    events.on('player:noise', ({ position, level }) => hear(position, (rule.hear ?? 6)*(level ?? 0.4)/0.9)),
    events.on('door:toggle', ({ id }) => { const d = shell.doorById[id]; if (d && !doorWait && flat(playerAt(), d.center) < 2) hear(d.center, (rule.hear ?? 6)*0.75); }),
    events.on('player:hide', ({ id }) => {
      if (now.state !== 'chase' && now.state !== 'suspect' && now.state !== 'search') return; const d = flat(pos, playerAt()), spot = [...engine.rooms.values()].flatMap((r) => r.hideSpots).find((s) => s.id === id);
      eye.set(pos.x, 1.5, pos.z); if (!spot || now.state === 'suspect' && now.suspicion < 0.7) return; const look = Math.abs(wrap(Math.atan2(P.position.x - pos.x, P.position.z - pos.z) - now.yaw)) < 1.3;
      if (d < 4.2 && look && lineClear(eye, v.copy(P.position).setY(1.3).clone())) { if (now.state !== 'chase') { witnessed = null; setState('chase', { windup: 0.8 }); } witnessed = { ...spot, wait: 0 }; } else { lastSeen.copy(spot.exitPosition); setState('search'); }
    }),
    events.on('ui:close', () => { now.uiAgo = 0; }),
    events.on('ending:start', () => { if (!staged) { api.setState('hidden'); now.opacity = 0; } now.rest = 1e9; }), // 결말에서는 이야기 쪽이 부를 때만 나온다
    events.on('clue:found', () => { if (now.state === 'hidden' && rule.hunt && now.rest > 18) now.rest -= 8; }), // 단서를 찾을수록 가까이 온다
  ];

  function reset(n) {
    loop = n; rule = LOOPS[n] || LOOPS[4]; staged = null; body.setPeaceful(0); witnessed = null; chaseInfo = null; visited = []; enabledCatch = true; api.caught = null; badDoor = {}; const was = now.state; now.state = 'hidden'; setState('hidden', { rest: rule.hunt ? rule.grace : 1e9 }); if (was !== 'hidden') events.emit('ghost:state', { state: 'hidden' });
    now.opacity = 0; now.seenAgo = 99; nav.refresh(); findWaypoints();
  }

  function applyLook(dt) {
    body.setForm(staged?.form || 'gown');
    const st = now.state, near = flat(pos, playerAt()), s = staged, c = chaseInfo, wind = c && c.windup > 0;
    if (s) { body.pose.set({ gait: 1, lean: 0, reach: 0, run: 0, spread: 0.35, jaw: 0, stir: 0.2, hunch: 0.1, headTilt: 0.06, headPitch: 0.08, headYaw: 0, crouch: 0, ...s.pose }); Object.assign(veil.params, { soft: s.soft ?? 1, shade: s.shade ?? 0, halo: s.halo ?? 0.4, gloom: s.gloom ?? 0.55, double: s.double ?? 0, glitch: s.glitch ?? 0, mist: s.mist ?? 0.4 }); body.setGlow(s.glow ?? 0xc2c6c2, s.glowK ?? 0.21); return; }
    const run = st === 'chase' && !wind && now.speed > rule.suspect + 0.2, hold = st === 'chase' && !wind && now.speed < 0.2;
    // 플레이어 쪽으로 고개를 돌린다
    const seen = st !== 'wander' && (now.seenAgo < 1.5 || st === 'search'), dy = seen ? clamp(wrap(Math.atan2(P.position.x - pos.x, P.position.z - pos.z) - now.yaw), -0.9, 0.9) : Math.sin(now.clock*0.45)*0.35;
    body.pose.set({ gait: 1, lean: run ? 0.42 : st === 'suspect' ? 0.10 : 0.04, reach: run ? clamp(1.35 - near*0.12, 0.45, 1) : st === 'chase' && !wind ? clamp(1.1 - near*0.30, 0.1, 0.8) : wind ? 0.10 : 0, run: run ? 1 : 0, spread: run ? 0.6 : 0.35, jaw: wind ? 0.60 : run ? CHASE_LOOK.pose.jaw : hold ? 0.30 : 0.06, stir: st === 'chase' ? 1 : 0.25, hunch: st === 'search' ? 0.55 : run ? 0.35 : 0.14, headTilt: run ? CHASE_LOOK.pose.headTilt : wind || hold ? -0.30 : st === 'suspect' ? 0.26 : 0.07, headYaw: dy, headPitch: st === 'search' ? 0.18 : wind ? -0.10 : run ? CHASE_LOOK.pose.headPitch : 0.10, crouch: 0 });
    // 쫓아올 때는 흐릿한 형체가 아니라 목표 15처럼 또렷한 모습이다
    const clear = st === 'chase';
    Object.assign(veil.params, { soft: clear ? clamp(CHASE_LOOK.soft + (near - 3)*0.06, 0.08, 0.5) : clamp(0.35 + near*0.28, 0.35, 1.1), shade: 0, halo: clear ? 0.25 : 0.35, gloom: clear ? 0.38 : 0.55, double: clear ? (wind ? 0.35 : 0) : st === 'vanish' ? 0.8 : 0.16, mist: clear ? CHASE_LOOK.mist : 0.5, glitch: st === 'vanish' ? (state.settings.reduceFlashing ? 0 : 0.55) : wind && !state.settings.reduceFlashing ? 0.30 : 0 }); body.setGlow(clear ? CHASE_LOOK.glow : 0xc2c6c2, clear ? CHASE_LOOK.glowK : 0.18);
  }

  const api = {
    STATES, LOOPS, nav, body, veil, position: pos, caught: null, info: now,
    get state() { return now.state; }, get loop() { return loop; }, get rule() { return rule; }, get omen() { return now.omen; }, get opacity() { return now.opacity; }, get speed() { return now.speed; }, get suspicion() { return now.suspicion; }, get staged() { return staged; }, get route() { return route; }, get waypoints() { return waypoints; },
    get trapped() { return !!chaseInfo && chaseInfo.windup <= 0 && now.clock - chaseInfo.escape > 2.6; }, get witnessed() { return witnessed; }, get slowed() { return !!chaseInfo?.slow; },
    get distance() { return flat(pos, playerAt()); },
    // 귀신이 스스로 움직이는 것을 켜고 끈다(이야기 연출 중에는 끈다)
    get enabled() { return enabled; }, set enabled(on) { enabled = !!on; if (!on && !staged && now.state !== 'hidden') setState('vanish'); },
    // 잡힌 뒤 현재 회차를 다시 시작하는 일을 다른 모듈이 맡으려면 false 로 둔다
    restartOnCatch: true,
    setState(next, info = {}) { // 시험용. 숨어 있을 때는 플레이어에게서 떨어진 곳에 세운다
      if (staged) api.dismiss({ fade: 0.01 }); if (next === 'caught') return;
      if (next !== 'hidden' && next !== 'vanish' && now.opacity < 0.1) { const s = info.at || pickSpawn() || waypoints.find((w) => w.room !== P.room); pos.set(s.x, 0, s.z); now.yaw = now.wantYaw = Math.atan2(P.position.x - pos.x, P.position.z - pos.z); now.opacity = Math.max(now.opacity, 0.02); now.stay = 60; }
      if (next === 'chase' || next === 'search' || next === 'suspect') lastSeen.copy(playerAt()); now.seenAgo = 0; setState(next, info);
    },
    // 정해진 자리에 세운다. 이 동안 스스로 움직이거나 쫓지 않는다. 다시 부르면 값만 바뀐다
    //   { form: 'gown' | 'figure', position, yaw | lookAt, fade, opacity, soft, shade, halo, glitch, double, glow, glowK, pose, walkTo, speed }
    stage(o) {
      const first = !staged; staged = { opacity: 1, fade: 1, ...(staged || {}), ...o }; if (o.position) { pos.set(o.position.x, o.position.y ?? 0, o.position.z); route = null; }
      if (o.lookAt) now.wantYaw = Math.atan2(o.lookAt.x - pos.x, o.lookAt.z - pos.z); if (o.yaw !== undefined) now.wantYaw = o.yaw; if (o.position) now.yaw = now.wantYaw;
      now.wantOpacity = staged.opacity; now.fade = staged.fade; if (first) { now.speed = 0; now.state = 'hidden'; now.omen = 0; chaseInfo = null; witnessed = null; body.pose.snap(staged.pose || {}); } if (o.fade === 0) now.opacity = staged.opacity; return api;
    },
    dismiss({ fade = 1, rest } = {}) { if (!staged) return; staged = { ...staged, fade, leaving: true, rest }; now.wantOpacity = 0; now.fade = Math.max(0.01, fade); if (fade <= 0.01) now.opacity = 0; },
    // 결말에서 서연을 세운다. 위치는 [x, y, z] 나 Vector3. 문서나 대화 화면이 열려 있어도 나타난다
    showSeoyeon({ position, lookAt, fade = 2.4 }) { const at = (p) => (Array.isArray(p) ? { x: p[0], y: p[1], z: p[2] } : p); return api.stage({ form: 'gown', actor: true, always: true, position: at(position), lookAt: lookAt ? at(lookAt) : playerAt(), fade, opacity: 1, soft: 0.10, shade: 0, halo: 0.15, gloom: 0, glitch: 0, double: 0, pose: { headTilt: 0.05, headPitch: 0.02, stir: 0.4 } }); },
    hideSeoyeon({ fade = 2 } = {}) { if (staged?.actor) api.dismiss({ fade, rest: 1e9 }); },
    // 성불: 0 → 1 로 천천히 올리면 맑은 모습으로 바뀌며 금빛 입자가 되어 사라진다. showSeoyeon 으로 세운 뒤 부른다
    setPeaceful(progress) { const p = body.setPeaceful(progress); if (p >= 1 && staged) api.dismiss({ fade: 0.01, rest: 1e9 }); return p; }, get peaceful() { return body.peaceful; }, CHASE_LOOK,
    canEscape, pickSpawn, sees, lineClear,
    dispose() { stops.forEach((f) => f()); veil.dispose(); body.dispose(); if (engine.ghost === api) engine.ghost = null; },
  };
  engine.ghost = api;

  let walked = 0;
  function update(dt) {
    if ((sync -= dt) <= 0) { sync = 0.25; const before = nav.built; if (nav.refresh()) { route = null; if (!waypoints.length || nav.built !== before) findWaypoints(); } }
    const paused = (state.uiOpen && !staged?.always) || (player.frozen && !staged && now.state !== 'caught');
    if (!paused) {
      sightWait -= dt; now.clock += dt; now.t += dt; now.seenAgo += dt; now.uiAgo += dt;
      if (staged) { if (staged.walkTo && !staged.leaving) { if (travel(staged.walkTo, staged.speed ?? 0.7, dt)) staged.walkTo = null; } else if (staged.follow) faceTo(playerAt()); if (staged.leaving && now.opacity <= 0.002) { const rest = staged.rest; staged = null; body.setPeaceful(0); now.state = 'hidden'; now.rest = rest ?? (rule.hunt ? Math.max(now.rest < 1e8 ? now.rest : 0, rand(...rule.rest)*0.6) : 1e9); } } else act[now.state]?.(dt);
      const step = dt/Math.max(0.01, now.fade); now.opacity = now.opacity < now.wantOpacity ? Math.min(now.wantOpacity, now.opacity + step) : Math.max(now.wantOpacity, now.opacity - step);
      now.yaw = wrap(now.yaw + clamp(wrap(now.wantYaw - now.yaw), -1, 1)*(1 - Math.exp(-dt*(now.state === 'chase' ? 9 : 4))));
      if (now.speed > 0.15 && now.opacity > 0.2) { walked += now.speed*dt; if (walked > (now.state === 'chase' ? 0.62 : 0.46)) { walked = 0; emitSound(now.state === 'chase' ? 'ghost_step_run' : 'ghost_step', pos, { y: 0.05 }); } }
    }
    if (now.opacity > 0.002) {
      body.root.position.copy(pos); body.root.rotation.y = now.yaw; applyLook(dt); veil.params.opacity = now.opacity; if (!paused) body.pose.update(staged?.hold ? 0 : dt, staged?.moving ?? now.speed);
    } else veil.params.opacity = 0;
    veil.render(dt);
  }

  return { id: 'ghost', update, setLoop: reset, async warm() { await body.ready; veil.warm(); }, dispose: api.dispose };
}
