// 보이는 방 계산. 카메라에서 통로와 열린 문을 차례로 들여다보며, 문틀 사이로 실제로 보이는 방만 고른다.
//   connected: 문이 조금이라도 열려 이어진 방 전부. 조명, 그림자, 방의 움직임, 조사는 이 기준을 그대로 쓴다
//   look:      그 가운데 지금 화면에 들어오는 방. 그리는 물체만 이 기준으로 줄인다
// 방의 묶음은 번호마다 한 비트를 쓰는 정수(mask)로 다룬다. 매 프레임 새 객체를 만들지 않는다.
import * as THREE from 'three';
import { HOUSE } from './shell.js';

export const ROOM_IDS = Object.freeze(Object.keys(HOUSE.rooms));
const BIT = Object.fromEntries(ROOM_IDS.map((id, i) => [id, 1 << i])), AJAR = 0.002, SLACK = 0.02, NEAR = 0.12, BESIDE = 0.35;
export const bitOf = (id) => BIT[id] || 0;
export const maskOf = (ids) => { let m = 0; for (const id of ids) m |= BIT[id] || 0; return m; };
export const hasRoom = (mask, id) => (mask & (BIT[id] || 0)) !== 0;

export function createRoomView(shell) {
  // 통로마다 여덟 꼭짓점(벽 두께의 양쪽 면)
  const gates = HOUSE.openings.filter((o) => BIT[o.rooms[0]] && BIT[o.rooms[1]]).map((o) => {
    const u = [o.center - o.width/2, o.center + o.width/2], d = [Math.min(...o.at), Math.max(...o.at)], p = [];
    for (const a of u) for (const y of [0, o.height]) for (const b of d) p.push(...(o.axis === 'x' ? [b, y, a] : [a, y, b]));
    return { a: BIT[o.rooms[0]], b: BIT[o.rooms[1]], door: o.kind === 'door' ? shell.doorById[o.id] : null, points: new Float64Array(p), box: o.axis === 'x' ? [...d, ...u, o.height] : [...u, ...d, o.height], rect: new Float64Array(4), seen: false };
  });
  const open = (g) => !g.door || g.door.angle >= AJAR || g.door.rattle > 0;
  const m = new THREE.Matrix4(); let found = 0;

  function project(e, g, ex, ey, ez) {
    const r = g.rect, q = g.box; // 문틀 안이나 바로 앞에 서 있으면 너머가 모두 보이는 것으로 친다
    if (ex > q[0] - BESIDE && ex < q[1] + BESIDE && ez > q[2] - BESIDE && ez < q[3] + BESIDE && ey < q[4] + BESIDE) { r[0] = r[1] = -1; r[2] = r[3] = 1; g.seen = true; return; }
    r[0] = r[1] = 9; r[2] = r[3] = -9; let front = 0;
    for (let i = 0, p = g.points; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2], w = e[3]*x + e[7]*y + e[11]*z + e[15]; if (w < NEAR) continue; front++;
      const X = (e[0]*x + e[4]*y + e[8]*z + e[12])/w, Y = (e[1]*x + e[5]*y + e[9]*z + e[13])/w;
      if (X < r[0]) r[0] = X; if (Y < r[1]) r[1] = Y; if (X > r[2]) r[2] = X; if (Y > r[3]) r[3] = Y;
    }
    if (front && front < 8) { r[0] = r[1] = -1; r[2] = r[3] = 1; } // 꼭짓점이 카메라 뒤에 걸치면 사각형을 믿을 수 없다
    g.seen = front > 0;
  }
  function walk(at, path, x0, y0, x1, y1) {
    found |= at;
    for (const g of gates) {
      const to = g.a === at ? g.b : g.b === at ? g.a : 0; if (!to || (path & to) || !g.seen || !open(g)) continue;
      const r = g.rect, a = Math.max(x0, r[0] - SLACK), b = Math.max(y0, r[1] - SLACK), c = Math.min(x1, r[2] + SLACK), d = Math.min(y1, r[3] + SLACK);
      if (a < c && b < d) walk(to, path | to, a, b, c, d);
    }
  }
  return {
    // camera 의 행렬은 이미 계산되어 있어야 한다. from: 카메라가 있는(거울이면 거울이 걸린) 방
    look(camera, from) {
      const at = BIT[from]; if (!at) return -1; m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); found = 0;
      const w = camera.matrixWorld.elements; for (const g of gates) project(m.elements, g, w[12], w[13], w[14]);
      walk(at, at, -1, -1, 1, 1); return found;
    },
    connected(from) {
      let seen = BIT[from] || 0, before; do { before = seen; for (const g of gates) if (open(g)) { if (seen & g.a) seen |= g.b; if (seen & g.b) seen |= g.a; } } while (seen !== before); return seen;
    },
  };
}
