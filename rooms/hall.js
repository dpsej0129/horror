// 복도. 1회차는 docs/target/04.png, 5회차는 02.png 의 붉은 안쪽.
// 벽, 문, 전구, 배관은 core/shell.js 의 것을 쓴다. 복도 끝의 형체는 귀신 담당이 놓는다.
import { createKit, random, fbm, smooth, clamp, shared } from './_s2-kit.js';

const X = [2.6, 4.0], Z = [-14.2, -5.5], CASE = 0.55; // CASE: 문틀 장식까지의 반폭
const WEST = [-8.6, -12.6], EAST = [-6.7, -9.1, -11.6], DOHYUN = -12.6;

const LOOPS = { //  벽 손상  시계  들뜬 널  안개   문틈 빛  붉은 빛
  1: { ruin: 0.42, clocks: 0,  planks: 0,  mist: 0.05, slit: 1.0, red: 0 },
  2: { ruin: 0.50, clocks: 1,  planks: 0,  mist: 0.10, slit: 1.0, red: 0 },
  3: { ruin: 0.60, clocks: 5,  planks: 5,  mist: 0.24, slit: 1.3, red: 0 },
  4: { ruin: 0.78, clocks: 15, planks: 12, mist: 0.40, slit: 1.6, red: 0.5 },
  5: { ruin: 0.95, clocks: 99, planks: 24, mist: 0.60, slit: 0,   red: 1.0 },
};

export function createRoom(ctx) {
  const { THREE, materials, events, state } = ctx;
  const kit = createKit(ctx), { Parts, V, sheet } = kit, common = shared(ctx);
  const group = new THREE.Group(); group.name = 'hall';
  const sub = (name, parent = group) => { const g = new THREE.Group(); g.name = name; parent.add(g); return g; };
  const lights = [];

  /* 문 사이의 벽 구간 */
  const spans = (doors) => { const cuts = doors.slice().sort((a, b) => b - a), out = []; let z = Z[1]; for (const d of cuts) { out.push([z, d + CASE]); z = d - CASE; } out.push([z, Z[0]]); return out.map(([a, b]) => [b, a]).filter(([a, b]) => b - a > 0.05); };
  const west = spans(WEST), east = spans(EAST);

  /* 벽과 천장에 번지는 곰팡이와 뜯긴 자리 */
  const uRuin = { value: 0 }, ruin = sub('ruin');
  {
    const wm = kit.ruinOverlay(uRuin), fm = kit.ruinOverlay(uRuin, true);
    const add = (g, m) => { const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 1; ruin.add(o); };
    for (const [a, b] of west) add(kit.wallQuad('x', X[0], 1, a, b, 0.115, 2.34), wm);
    for (const [a, b] of east) add(kit.wallQuad('x', X[1], -1, a, b, 0.115, 2.34), wm);
    for (const d of WEST) add(kit.wallQuad('x', X[0], 1, d - CASE, d + CASE, 2.16, 2.34), wm);
    for (const d of EAST) add(kit.wallQuad('x', X[1], -1, d - CASE, d + CASE, 2.16, 2.34), wm);
    const c = new THREE.PlaneGeometry(X[1] - X[0], Z[1] - Z[0]); c.rotateX(Math.PI/2); c.translate((X[0] + X[1])/2, 2.3975, (Z[0] + Z[1])/2); add(c, fm);
  }

  /* 바랜 벽지: 무늬가 희미해지도록 누런 막을 얹는다. 현관 쪽으로 갈수록 더 바랬다 */
  {
    const old = (opacity) => { const m = kit.track(new THREE.MeshStandardMaterial({ color: 0x857a5e, roughness: 0.95, transparent: true, opacity, depthWrite: false })); m.name = 'fadedPaper'; m.userData.decal = true; return m; }, near = old(0.34), far = old(0.60), fade = sub('faded');
    for (const [list, x, n] of [[west, X[0], 1], [east, X[1], -1]]) { const add = (a, b, y0, y1) => { const o = new THREE.Mesh(kit.wallQuad('x', x, n, a, b, y0, y1, 0.0018), b < -12 ? far : near); o.receiveShadow = true; fade.add(o); }; for (const [a, b] of list) add(a, b, 0.10, 2.35); for (const d of n > 0 ? WEST : EAST) add(d - CASE, d + CASE, 2.145, 2.35); }
  }

  /* 바닥: 묵은 때, 떨어진 칠 조각, 종이 */
  const floor = sub('floorItems');
  {
    const g = new THREE.PlaneGeometry(X[1] - X[0], Z[1] - Z[0]); g.rotateX(-Math.PI/2); const m = new THREE.Mesh(g, kit.grime({ color: 0x1f0f08, opacity: 0.20 })); m.position.set((X[0] + X[1])/2, 0.0012, (Z[0] + Z[1])/2); m.receiveShadow = true; m.renderOrder = -1; floor.add(m);
    const p = new Parts(), r = random(71), chip = kit.phys({ color: 0x9a9280, roughness: 0.9 });
    for (let k = 0; k < (kit.low ? 130 : 300); k++) {
      const side = r(), x = side < 0.38 ? X[0] + r()**2*0.5 : side < 0.76 ? X[1] - r()**2*0.5 : r.range(X[0], X[1]), z = r.range(Z[0] + 0.1, Z[1] - 0.05), s = 0.0025 + r()**4*0.018;
      p.add(r() < 0.8 ? chip : 'plaster', new THREE.IcosahedronGeometry(s, 0), { p: [x, 0.002, z], r: [r()*6, r()*6, 0], s: [1.3, 0.2, 1], c: 0.45 + r()*0.6 });
    }
    for (const [x, z, a] of [[2.86, -7.5, 0.4], [3.76, -10.25, 1.8], [2.95, -10.9, 2.7]]) p.add('paper~', sheet(0.15, 0.21, { curl: 0.03, seed: z*3 | 0 }), { p: [x, 0.002, z], r: [0, a, 0], c: 0.42 });
    p.build(floor, { cast: false });
  }

  /* 도현의 방 문틈으로 새는 푸른 빛. 문이 열리면 사라진다 */
  const slit = sub('dohyunSlit');
  const slitMat = kit.track(new THREE.MeshBasicMaterial({ color: 0x9cc4dc, fog: false })); slitMat.name = 'slit';
  const floorTex = kit.canvas(128, 256, (g, w, h) => { // 문 밑에서 복도를 가로질러 뻗는 빛
    g.clearRect(0, 0, w, h);
    for (let x = 0; x < w; x++) { const t = x/w, half = h*(0.035 + 0.16*t), a = (1 - t)**1.3; const gr = g.createLinearGradient(0, h*0.5 - half, 0, h*0.5 + half); gr.addColorStop(0, 'rgba(150,196,224,0)'); gr.addColorStop(0.5, `rgba(176,212,234,${0.95*a})`); gr.addColorStop(1, 'rgba(150,196,224,0)'); g.fillStyle = gr; g.fillRect(x, 0, 1, h); }
  });
  const glowMat = kit.track(new THREE.MeshBasicMaterial({ map: floorTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  {
    const z = DOHYUN + 0.418, m = new THREE.Mesh(new THREE.PlaneGeometry(0.012, 2.0), slitMat); m.position.set(2.578, 1.01, z); m.rotation.y = Math.PI*0.36; slit.add(m); // 문짝과 문틀 사이의 세로 빛
    const u = new THREE.Mesh(new THREE.PlaneGeometry(0.80, 0.007).rotateY(Math.PI/2), slitMat); u.position.set(2.566, 0.017, DOHYUN); slit.add(u);
    const g = new THREE.PlaneGeometry(1.36, 0.95); g.rotateX(-Math.PI/2); const f = new THREE.Mesh(g, glowMat); f.position.set(2.62 + 0.68, 0.0042, DOHYUN + 0.36); f.renderOrder = 2; slit.add(f);
  }
  const blue = new THREE.PointLight(0x8fbcd8, 0, 3.6, 1.6); blue.position.set(2.82, 0.28, DOHYUN + 0.42); blue.name = 'dohyunSlitLight'; group.add(blue); lights.push(blue);
  const red = new THREE.PointLight(0xff2412, 0, 9, 1.4); red.position.set(3.3, 1.75, -9.6); red.name = 'hallRed'; group.add(red); lights.push(red);

  /* 늘어나는 시계: 문 사이 벽의 눈높이 위아래 */
  const list = [];
  const put = (ranges, x, n, seed) => ranges.forEach(([a, b], k) => { if (b - a < 0.5) return; kit.scatter({ u: [a + 0.04, b - 0.04], y: [1.02, 2.24], count: Math.round((b - a)*4.2), r: [0.10, 0.155], seed: seed + k }).forEach((c, i) => list.push({ p: [x + n*0.004, c.y, c.u], n: [n, 0], r: c.r, tilt: c.tilt, at: i + k*0.37 + (n > 0 ? 0 : 0.2) })); });
  put(west, X[0], 1, 301); put(east, X[1], -1, 401); list.sort((a, b) => a.at - b.at);
  const clocks = kit.clocks(list, sub('clocks'));

  /* 들뜬 마루 널 */
  const planks = [], plankGroup = sub('planks');
  { const r = random(83); for (let k = 0; k < 24; k++) { const g = sub('plank', plankGroup), p = new Parts(); kit.plank(p, 'woodFloor', Math.floor(r.range(20, 29)), r.range(-13.6, -6.0), r.range(0.4, 0.95), { lift: r.range(0.025, 0.075), end: r() < 0.6 ? 1 : -1, yaw: r.range(-0.05, 0.05) }); p.build(g); planks.push(g); } }

  /* 끝에 고인 안개 */
  const r = random(19), cards = [];
  for (let k = 0; k < 14; k++) cards.push({ p: [r.range(2.9, 3.7), 0, r.range(-13.9, -9.6)], w: r.range(1.2, 1.5), h: r.range(0.45, 1.5), a: r.range(0.6, 1.1), v: r.range(0.02, 0.05) });
  const mist = kit.mist(cards, { color: 0x5d6d76, opacity: 0.1 }); group.add(mist);

  let L = LOOPS[1], current = 1, time = 0, ending = false;
  const ajar = () => !state.doors?.door_dohyun; // 문이 닫혀 있을 때만 틈으로 빛이 샌다
  function apply() {
    const e = ending;
    uRuin.value = e ? 0.05 : L.ruin; clocks.forEach((m) => { m.count = e ? 0 : Math.min(L.clocks, list.length); m.visible = m.count > 0; });
    planks.forEach((g, k) => { g.visible = !e && k < L.planks; }); mist.visible = !e; mist.material.uniforms.uOpacity.value = L.mist;
    mist.material.uniforms.uColor?.value.setHex(current === 5 ? 0x4a2622 : 0x5d6d76);
  }
  common.onEnding = () => { ending = common.ending; apply(); }; // 현관이 엔딩으로 바뀔 때
  function setLoop(n) { current = clamp(Math.round(n) || 1, 1, 5); L = LOOPS[current]; apply(); }
  function update(dt) {
    time += dt;
    const on = !ending && L.slit > 0 && ajar(), k = L.slit*(current < 3 || state.settings?.reduceFlashing ? 1 : 0.85 + 0.15*Math.sin(time*2.1)*Math.sin(time*0.7));
    slit.visible = on; blue.intensity = on ? 1.15*k : 0; glowMat.opacity = Math.min(1, 0.42*k); red.intensity = ending ? 0 : 2.6*L.red*(1 + 0.08*Math.sin(time*0.8));
    if (group.visible && mist.visible) mist.userData.tick(dt);
  }
  setLoop(1);

  return { id: 'hall', group, colliders: [], interactables: [], lights, hideSpots: [], setLoop, update, dispose() { kit.dispose(group); } };
}
