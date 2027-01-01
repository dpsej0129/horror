// 멀리 있는 귀신을 성기게 그린다. 꼭짓점은 그대로 함께 쓰고 삼각형 목록만 새로 만든다.
// 촘촘한 모델은 눈앞에서 보는 장면(놀라게 하기, 붙잡힘)에 맞춘 것이라, 떨어져 있으면 화소보다 작은 삼각형이 대부분이다.
import * as THREE from 'three';

export const LOD_AT = Object.freeze([1.6, 3.6]); // 이보다 멀면 한 단계씩 성겨진다(m)
const SLOP = 0.12;

// 한 칸(m)에 든 꼭짓점을 하나로 모은다. 열린 가장자리(옷깃, 밑단, 목 아래)는 오그라들면 틈이 보이므로 가장자리 꼭짓점을 남긴다
function rim(I, n) {
  const open = new Uint8Array(n), seen = new Map(); // 삼각형 하나만 쓰는 변
  for (let t = 0; t < I.length; t += 3) for (let k = 0; k < 3; k++) { const a = I[t + k], b = I[t + (k + 1)%3], q = Math.min(a, b)*n + Math.max(a, b); seen.set(q, (seen.get(q) || 0) + 1); }
  for (const [q, m] of seen) if (m === 1) { open[Math.floor(q/n)] = 1; open[q%n] = 1; }
  return open;
}
function cluster(geo, cell, open) {
  const P = geo.attributes.position.array, I = geo.index.array, n = P.length/3, map = new Map(), of = new Uint32Array(n), sum = [], pick = [], best = [];
  for (let v = 0; v < n; v++) { // 가장자리는 절반 칸으로 모아 둘레가 각지지 않게 한다
    const h = open[v] ? cell/2 : cell, k = (Math.floor(P[v*3]/h) + 512) + (Math.floor(P[v*3 + 1]/h) + 512)*1024 + (Math.floor(P[v*3 + 2]/h) + 512)*1048576 + open[v]*2**31; let c = map.get(k); if (c === undefined) { map.set(k, c = pick.length); pick.push(v); best.push(Infinity); sum.push(0, 0, 0, 0); }
    of[v] = c; sum[c*4] += P[v*3]; sum[c*4 + 1] += P[v*3 + 1]; sum[c*4 + 2] += P[v*3 + 2]; sum[c*4 + 3]++;
  }
  for (let v = 0; v < n; v++) { const c = of[v], m = sum[c*4 + 3], d = (P[v*3] - sum[c*4]/m)**2 + (P[v*3 + 1] - sum[c*4 + 1]/m)**2 + (P[v*3 + 2] - sum[c*4 + 2]/m)**2; if (d < best[c]) { best[c] = d; pick[c] = v; } }
  const out = []; for (let t = 0; t < I.length; t += 3) { const a = of[I[t]], b = of[I[t + 1]], c = of[I[t + 2]]; if (a !== b && b !== c && c !== a) out.push(pick[a], pick[b], pick[c]); }
  return out;
}
const shared = (geo, idx) => { const g = new THREE.BufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(idx); g.boundingSphere = geo.boundingSphere; return g; };

// mesh.userData.lod = [원래, 조금 성김, 많이 성김]. cells: 두 단계의 칸 크기(m). 머리카락은 만들 때 정한 목록(userData.coarse)을 쓴다
export function addLods(mesh, cells) {
  const geo = mesh.geometry, open = !geo.userData.coarse && cells && rim(geo.index.array, geo.attributes.position.count), lists = geo.userData.coarse ?? (cells && cells.map((c) => cluster(geo, c, open))); delete geo.userData.coarse; if (!lists) return [];
  const made = lists.map((l) => shared(geo, l)); mesh.userData.lod = [geo, ...made]; return made;
}
export function createLod(meshes) {
  let at = 0;
  const set = (k) => { if (k === at) return; at = k; for (const m of meshes) if (m.userData.lod) m.geometry = m.userData.lod[k]; };
  return { get level() { return at; }, set, pick(dist) { let k = 0; for (let i = 0; i < LOD_AT.length; i++) if (dist > LOD_AT[i] + (at > i ? -SLOP : SLOP)) k = i + 1; set(k); } };
}
