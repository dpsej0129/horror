// 움직이지 않는 물체를 방마다 재질별로 한 덩어리로 합쳐 드로우콜을 줄인다.
//   그리기: 무늬와 셰이더가 같은 물체를 도형 하나로 합친다. 색, 거칠기, 금속만 다르면 그 값을 정점에 담아 함께 합친다.
//           원본은 장면에 그대로 있고 그리지만 않으므로 방 모듈은 달라질 것이 없다
//   그림자: 그림자에는 재질이 필요 없으므로 방의 모든 물체를 2.4m 칸으로 나눈 덩어리 몇 개로 합치고, 그림자를 그릴 때만 켠다.
//           4mm 안의 점은 하나로 모아 촘촘한 천과 작은 물건의 삼각형을 줄인다
// 합치지 않는 것: 조사하는 물체, 움직이는 물체와 빛나는 정도가 바뀌는 재질(userData.live), 벽에 붙은 자국이 아닌 투명한 것, 여러 개를 한꺼번에 그리는 것.
// 회차가 바뀌면 물체의 자리가 달라지므로 달라진 방만 다시 합친다. 합친 물체가 그 사이에 움직이거나 사라지면 알아채고 그 물체만 도로 꺼낸다.
import * as THREE from 'three';

const CELL = 2.4, GRID = 0.004, untouched = THREE.Object3D.prototype.onBeforeRender, v = new THREE.Vector3(), nm = new THREE.Matrix3(), ONE = new THREE.Color(1, 1, 1);
const same = (a, b) => { for (let i = 0; i < 16; i++) if (Math.abs(a[i] - b[i]) > 1e-5) return false; return true; };
// 그림자에 그릴 면. three 의 WebGLShadowMap 과 같은 규칙
const shadowSide = (m) => m.shadowSide ?? (m.side === THREE.DoubleSide ? THREE.DoubleSide : m.side === THREE.BackSide ? THREE.FrontSide : THREE.BackSide);
const plainShadow = (m) => !(m.alphaTest > 0) && !m.alphaMap && !m.displacementMap;
const decal = (m) => m.transparent && !m.depthWrite && (m.polygonOffset || m.userData.decal) && m.blending === THREE.NormalBlending; // 벽과 바닥에 붙은 자국
const LIVE = ['roughness', 'metalness', 'opacity', 'emissiveIntensity', 'envMapIntensity', 'version'], liveOf = (m) => [m.color.r, m.color.g, m.color.b, ...LIVE.map((k) => m[k])];

/* ------------------------------------------------------------------ 재질 견주기 */

// 정점에 담을 값(색, 거칠기, 금속)을 뺀 나머지가 모두 같으면 같은 이름이 나온다
const ids = new WeakMap(); let serial = 0; const idOf = (o) => { if (!ids.has(o)) ids.set(o, ++serial); return ids.get(o); };
const SKIP = new Set(['uuid', 'name', 'version', 'color', 'roughness', 'metalness', 'vertexColors', 'userData', '_listeners', 'onBeforeCompile', 'customProgramCacheKey', 'id']);
function word(x) {
  if (x === null || x === undefined || typeof x !== 'object') return String(x);
  if (x.isTexture) return `t${idOf(x)}`; if (x.isColor) return `${x.r},${x.g},${x.b}`; if (x.toArray) return x.toArray().join(); if (Array.isArray(x)) return x.map(word).join();
  return x.constructor === Object ? JSON.stringify(x) : `o${idOf(x)}`;
}
const signs = new WeakMap(), uniforms = new WeakMap();
// 함께 묶인 두 재질이 따로 가진 숫자 값들. 나중에 갈라지면 더는 함께 그릴 수 없다
function pairsOf(a, b) { const A = a !== b && uniforms.get(a), B = uniforms.get(b), out = []; if (A && B) for (const k in A) if (A[k] !== B[k] && typeof A[k].value === 'number') out.push(A[k], B[k]); return out; }
function signOf(m) {
  const now = liveOf(m).join(), had = signs.get(m); if (had?.now === now) return had.sign;
  const out = [m.type, m.customProgramCacheKey()]; for (const k of Object.keys(m)) if (!SKIP.has(k)) out.push(`${k}:${word(m[k])}`);
  // 셰이더를 고친 재질은 넘기는 값까지 같아야 한다
  if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) { const probe = { uniforms: {}, vertexShader: '', fragmentShader: '' }; m.onBeforeCompile(probe, null); for (const k in probe.uniforms) out.push(`${k}=${word(probe.uniforms[k].value)}`); uniforms.set(m, probe.uniforms); }
  const sign = out.join('|'); signs.set(m, { now, sign }); return sign;
}

// 색, 거칠기, 금속을 정점에서 읽는 복제본. 물체의 좌표로 무늬를 만드는 재질(userData.local)에는 원래 좌표도 넘긴다
function mergedMaterial(src) {
  const m = src.clone(), local = !!src.userData.local; m.name = src.name; m.color.copy(ONE); m.roughness = 1; m.metalness = 1; m.vertexColors = true;
  m.onBeforeCompile = (sh, r) => {
    src.onBeforeCompile.call(src, sh, r);
    if (local) sh.vertexShader = sh.vertexShader.replaceAll('= position;', '= ownPos;').replaceAll('= normal;', '= ownNor;');
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 surf; varying vec2 vSurf;${local ? ' attribute vec3 ownPos, ownNor;' : ''}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vSurf;').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor *= vSurf.x;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= vSurf.y;');
  };
  const key = `merged|${local ? 'own' : ''}|${src.customProgramCacheKey()}`; m.customProgramCacheKey = () => key; return m;
}

/* ------------------------------------------------------------------ 도형 합치기 */

const pack = (x) => Math.round(Math.max(-1, Math.min(1, x))*32767), unit = (x) => Math.round(Math.max(0, Math.min(1, x))*65535);
// list 의 도형을 base 좌표계에서 하나로 합친다. 정점 하나에 위치 12 + 법선 8 + uv 8 + 색 8 + 표면 4 바이트
function join(list, { paint = true, base = null } = {}) {
  let nv = 0, ni = 0, tint = 1; const names = {}, M = new THREE.Matrix4(), local = paint && list.some((o) => o.material.userData.local);
  for (const o of list) {
    const g = o.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; if (!paint) continue;
    for (const k in g.attributes) if (k !== 'position' && k !== 'normal' && k !== 'color') names[k] = Math.max(names[k] || 0, g.attributes[k].itemSize);
    const c = o.material.color, a = o.material.vertexColors && g.attributes.color; let top = 1; if (a) for (let i = 0; i < a.count; i++) top = Math.max(top, a.getX(i), a.getY(i), a.getZ(i)); tint = Math.max(tint, top*Math.max(c.r, c.g, c.b));
  }
  const geo = new THREE.BufferGeometry(), P = new Float32Array(nv*3), index = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), bright = tint > 1.0001; let first = 0, at = 0;
  const N = paint && new Int16Array(nv*4), C = paint && (bright ? new Float32Array(nv*4) : new Uint16Array(nv*4)), S = paint && new Uint8Array(nv*4), OP = local && new Float32Array(nv*3), ON = local && new Int16Array(nv*4), more = {}; for (const k in names) more[k] = new Float32Array(nv*names[k]);
  const put = bright ? (x) => x : unit;
  for (const o of list) {
    const g = o.geometry, A = g.attributes, n = A.position.count, m = o.material; if (base) M.multiplyMatrices(base, o.matrixWorld); else M.copy(o.matrixWorld); const flip = M.determinant() < 0; nm.getNormalMatrix(M);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(A.position, i); if (OP) OP.set([v.x, v.y, v.z], (first + i)*3); v.applyMatrix4(M); const q = (first + i)*3; P[q] = v.x; P[q + 1] = v.y; P[q + 2] = v.z; }
    if (paint) {
      const a = m.vertexColors ? A.color : null, { r, g: gr, b } = m.color, R = Math.round(Math.min(1, m.roughness)*255), T = Math.round(Math.min(1, m.metalness)*255);
      for (let i = 0; i < n; i++) {
        const q = (first + i)*4; v.fromBufferAttribute(A.normal, i); if (ON) { ON[q] = pack(v.x); ON[q + 1] = pack(v.y); ON[q + 2] = pack(v.z); } v.applyMatrix3(nm).normalize(); N[q] = pack(v.x); N[q + 1] = pack(v.y); N[q + 2] = pack(v.z);
        C[q] = put(a ? a.getX(i)*r : r); C[q + 1] = put(a ? a.getY(i)*gr : gr); C[q + 2] = put(a ? a.getZ(i)*b : b); C[q + 3] = put(a && a.itemSize === 4 ? a.getW(i) : 1); S[q] = R; S[q + 1] = T;
      }
      for (const k in names) { const src = A[k], s = names[k], dst = more[k]; if (!src) continue; if (src.itemSize === s && !src.normalized && !src.isInterleavedBufferAttribute) dst.set(src.array.length === n*s ? src.array : src.array.subarray(0, n*s), first*s); else for (let i = 0; i < n; i++) for (let c = 0; c < Math.min(s, src.itemSize); c++) dst[(first + i)*s + c] = src.getComponent(i, c); }
    }
    const src = g.index?.array, len = src ? g.index.count : n;
    for (let i = 0; i < len; i += 3) { const a = src ? src[i] : i, b = src ? src[i + 1] : i + 1, c = src ? src[i + 2] : i + 2; index[at++] = first + a; index[at++] = first + (flip ? c : b); index[at++] = first + (flip ? b : c); }
    first += n;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setIndex(new THREE.BufferAttribute(index, 1));
  if (paint) {
    geo.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); geo.setAttribute('color', new THREE.BufferAttribute(C, 4, !bright)); geo.setAttribute('surf', new THREE.BufferAttribute(S, 4, true));
    if (local) { geo.setAttribute('ownPos', new THREE.BufferAttribute(OP, 3)); geo.setAttribute('ownNor', new THREE.BufferAttribute(ON, 4, true)); } for (const k in names) geo.setAttribute(k, new THREE.BufferAttribute(more[k], names[k]));
  }
  return geo;
}

// 그림자용: GRID 안에 모인 점을 하나로 합치고, 납작해진 삼각형과 겹친 삼각형을 버린다
function weld(geo) {
  const p = geo.attributes.position.array, I = geo.index.array, seen = new Map(), to = new Uint32Array(p.length/3), at = [], out = [], had = new Set(); let n = 0;
  for (let i = 0; i < to.length; i++) {
    const x = Math.round(p[i*3]/GRID) + 32768, y = Math.round(p[i*3 + 1]/GRID) + 32768, z = Math.round(p[i*3 + 2]/GRID) + 32768, k = (x*65536 + y)*65536 + z; let j = seen.get(k);
    if (j === undefined) { seen.set(k, j = n++); at.push(p[i*3], p[i*3 + 1], p[i*3 + 2]); } to[i] = j;
  }
  for (let i = 0; i < I.length; i += 3) {
    const a = to[I[i]], b = to[I[i + 1]], c = to[I[i + 2]]; if (a === b || b === c || a === c) continue;
    const m = Math.min(a, b, c), [q, r, s] = a === m ? [a, b, c] : b === m ? [b, c, a] : [c, a, b]; if (n < 2e5) { const k = (q*n + r)*n + s; if (had.has(k)) continue; had.add(k); } out.push(a, b, c);
  }
  return [new THREE.BufferAttribute(new Float32Array(at), 3), out];
}

function able(o) {
  const g = o.geometry, m = o.material;
  return o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !g.isInstancedBufferGeometry && g.attributes.position && g.attributes.normal && !g.attributes.tangent && !Object.keys(g.morphAttributes).length && g.drawRange.count === Infinity && g.drawRange.start === 0
    && !Array.isArray(m) && m.isMeshStandardMaterial && m.visible && !m.userData.live && m.colorWrite && !m.wireframe && !m.flatShading && (m.transparent ? decal(m) : m.depthWrite) && o.onBeforeRender === untouched && o.layers.mask === 1;
}
// 같은 재질끼리 묶는다. 투명한 자국은 그리는 차례가 섞이지 않도록 나온 순서를 지킨다
function bucketsOf(list, split = () => '') {
  const out = new Map(); for (const o of list) { const k = `${signOf(o.material)}|${o.receiveShadow}|${o.renderOrder}|${split(o)}`; if (!out.has(k)) out.set(k, []); out.get(k).push(o); } return out;
}

// 손전등처럼 통째로 움직이는 물체: 안의 조각들을 재질별로 합치고 원본은 버린다
export function mergeRigid(root) {
  root.updateWorldMatrix(true, true); const list = []; root.traverseVisible((o) => { if (o.isMesh && able(o)) list.push(o); });
  const base = root.matrixWorld.clone().invert(), made = [];
  for (const b of bucketsOf(list).values()) {
    const first = b[0], mesh = new THREE.Mesh(join(b, { base }), mergedMaterial(first.material)); mesh.geometry.computeBoundingSphere(); mesh.name = `merged_${first.material.name || 'rigid'}`; mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; mesh.renderOrder = first.renderOrder; mesh.frustumCulled = first.frustumCulled; made.push(mesh);
  }
  for (const o of list) { o.removeFromParent(); o.geometry.dispose(); } if (made.length) root.add(...made); return made;
}

export function createMerger({ onRebuild = () => {} } = {}) {
  const rooms = new Map(), casters = [], painted = new Map(), owned = {}, names = []; let returned = 0;
  const casterMaterial = (side) => (owned[side] ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, shadowSide: side }));

  function gather(room) {
    const list = []; room.group.updateWorldMatrix(true, true);
    (function walk(o) {
      if (o === room.out || !o.visible && o !== room.group || o.userData.live || room.skip.has(o)) return; // 방 자체는 지금 안 보여도 합친다
      if (o.isMesh && !room.back.has(o) && (o.userData.merged || able(o))) list.push(o);
      for (const c of o.children) walk(c);
    })(room.group);
    return list;
  }

  // 그림자 덩어리: 위치만 담은 도형 하나를 칸으로 나눠 그린다. 점 조명은 여섯 방향을 따로 그리므로 칸마다 걸러진다
  function buildCasters(room, side, list) {
    const [P, I] = weld(join(list, { paint: false })), bins = new Map();
    for (let i = 0; i < I.length; i += 3) {
      const x = (P.getX(I[i]) + P.getX(I[i + 1]) + P.getX(I[i + 2]))/3, z = (P.getZ(I[i]) + P.getZ(I[i + 1]) + P.getZ(I[i + 2]))/3, k = Math.round(x/CELL)*1000 + Math.round(z/CELL);
      let b = bins.get(k); if (!b) bins.set(k, b = []); b.push(I[i], I[i + 1], I[i + 2]);
    }
    for (const tris of bins.values()) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setIndex(new THREE.BufferAttribute(P.count > 65535 ? new Uint32Array(tris) : new Uint16Array(tris), 1));
      const box = new THREE.Box3(); for (const i of tris) box.expandByPoint(v.fromBufferAttribute(P, i)); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, casterMaterial(side)); m.name = `casters_${room.id}`; m.castShadow = true; m.receiveShadow = false; m.visible = false; m.matrixAutoUpdate = false; room.out.add(m); casters.push(m); room.casters.push(m);
    }
  }

  function clear(room) {
    for (const s of room.sources) { s.o.layers.mask = 1; s.o.userData.merged = false; }
    for (const m of room.casters) casters.splice(casters.indexOf(m), 1);
    for (const m of room.out.children) m.geometry.dispose(); room.out.clear(); room.sources = []; room.casters = [];
  }
  function materialFor(src) {
    const k = signOf(src) + (src.userData.local ? '|own' : ''); let p = painted.get(k); if (!p) painted.set(k, p = mergedMaterial(src)); return p;
  }

  const whole = (s) => s.o.geometry === s.geo && s.o.material === s.material && s.geo.attributes.position.version === s.version && same(s.o.matrixWorld.elements, s.world) && steady(s);
  const steady = (s) => { const m = s.material, a = s.live; if (m.color.r !== a[0] || m.color.g !== a[1] || m.color.b !== a[2]) return false; for (let i = 0; i < LIVE.length; i++) if (m[LIVE[i]] !== a[i + 3]) return false; const p = s.pairs; for (let i = 0; i < p.length; i += 2) if (p[i].value !== p[i + 1].value) return false; return true; };
  // 합친 물체가 여전히 그 자리에 그대로 보이는지
  function intact(s, root) { if (!whole(s)) return false; for (let p = s.o; p && p !== root; p = p.parent) if (!p.visible) return false; return true; }

  function build(room, list = gather(room)) {
    clear(room); const cast = new Map();
    // 투명한 자국은 하나뿐이면 합칠 것이 없다
    const buckets = [...bucketsOf(list, (o) => (o.castShadow && !plainShadow(o.material) ? 'self' : ''))].filter(([, b]) => b.length > 1 || !b[0].material.transparent);
    buckets.forEach(([, bucket], k) => {
      const first = bucket[0], m = first.material, mesh = new THREE.Mesh(join(bucket), materialFor(m)); mesh.geometry.computeBoundingSphere(); mesh.name = `merged_${m.name || m.type}`; mesh.receiveShadow = first.receiveShadow; mesh.castShadow = first.castShadow && !plainShadow(m); mesh.matrixAutoUpdate = false;
      mesh.renderOrder = m.transparent ? first.renderOrder - 0.5 + k*0.001 : first.renderOrder; room.out.add(mesh);
      for (const o of bucket) {
        if (o.castShadow && plainShadow(m)) { const s = shadowSide(m); if (!cast.has(s)) cast.set(s, []); cast.get(s).push(o); }
        room.sources.push({ o, world: Float32Array.from(o.matrixWorld.elements), geo: o.geometry, version: o.geometry.attributes.position.version, material: o.material, live: liveOf(o.material), pairs: pairsOf(o.material, m) });
      }
    });
    for (const [side, bucket] of cast) buildCasters(room, side, bucket);
    for (const s of room.sources) { s.o.layers.mask = 0; s.o.userData.merged = true; } room.list = list;
  }
  function sweep() { // 더 쓰지 않는 재질을 버린다
    const used = new Set(); for (const r of rooms.values()) for (const m of r.out.children) used.add(m.material);
    for (const [k, m] of painted) if (!used.has(m)) { m.dispose(); painted.delete(k); }
  }

  return {
    rooms, ids: names, get stats() { const s = { sources: 0, draws: 0, casters: casters.length, materials: painted.size, returned }; for (const r of rooms.values()) { s.sources += r.sources.length; s.draws += r.out.children.length - r.casters.length; } return s; },
    add(id, group, interactables = []) {
      const room = { id, group, skip: new Set(), back: new Set(), out: new THREE.Group(), sources: [], casters: [], list: [] }; room.out.name = `merged_${id}`; room.out.matrixAutoUpdate = false;
      for (const t of interactables) if (t.object && t.object !== group) room.skip.add(t.object);
      group.add(room.out); rooms.set(id, room); names.push(id); return room;
    },
    remove(id) { const r = rooms.get(id); if (!r) return; clear(r); r.out.removeFromParent(); rooms.delete(id); names.splice(names.indexOf(id), 1); },
    // 회차가 바뀐 뒤: 달라진 방만 다시 합친다
    rebuild() { for (const r of rooms.values()) { const list = gather(r); if (!(list.length === r.list.length && list.every((o, i) => o === r.list[i]) && r.sources.every(whole))) build(r, list); } sweep(); onRebuild(); },
    // 합친 뒤에 움직인 물체가 있으면 그것만 빼고 다시 합치고 이름을 돌려준다
    check(id) {
      const r = rooms.get(id); if (!r || !r.sources.length) return null; let moved = null; for (const s of r.sources) if (!intact(s, r.group)) (moved ??= []).push(s); if (!moved) return null;
      for (const s of moved) r.back.add(s.o); returned += moved.length; build(r); sweep(); onRebuild(); return moved.map((s) => s.o.name || s.o.parent?.name || s.material.name);
    },
    // 그림자를 그리는 동안에만 덩어리를 켠다
    casting(on) { for (const m of casters) m.visible = on; },
    // 그림자만 드리우는 물체(벽 속, 블라인드)를 맡긴다. 본 화면에서는 그릴 것이 없다
    shadowOnly(o) { o.visible = false; casters.push(o); },
    dispose() { for (const id of [...rooms.keys()]) this.remove(id); for (const m of painted.values()) m.dispose(); painted.clear(); for (const k in owned) owned[k].dispose(); },
  };
}
