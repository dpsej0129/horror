// 미리보기 전용 임시 방. 단서 위치를 작은 받침과 물건으로 표시하고, 현관은 목표 이미지 12 에 맞춰 만든다.
// 방 담당(세션 2, 3, 4)의 파일이 생기면 쓰이지 않는다.
import { createRoom as entry } from './s5-entry.js';

const V = (T, x, y, z) => new T.Vector3(x, y, z);
function room(id, build) {
  return (ctx) => {
    const { THREE, materials: M, events, state } = ctx, group = new THREE.Group(), colliders = [], interactables = [], lights = [], items = [], stops = [];
    const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(M.boxUV(new THREE.BoxGeometry(w, h, d)), M[mat]); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; group.add(m); return m; };
    const solid = (m) => { m.updateWorldMatrix(true, false); const b = new THREE.Box3().setFromObject(m); b.min.y = 0; colliders.push(b); return m; };
    const api = {
      THREE, M, group, box, solid, lights, interactables, state, events,
      lamp(x, y, z, color = 0xffbd84, power = 2.2, shadow = true) { const l = new THREE.PointLight(color, power, 8, 1.6); l.position.set(x, y, z); l.castShadow = shadow; lights.push(l); group.add(l); return l; },
      // 받침 위의 단서
      clue(cid, label, x, z, { type = 'clue', loops, mat = 'paper', size = [0.16, 0.12, 0.10], h = 0.62 } = {}) {
        const stand = solid(box(0.36, h, 0.36, 'woodRed', x, h/2, z)); const o = box(...size, mat, x, h + size[1]/2, z); interactables.push({ id: cid, label, object: o, type, radius: 1.7, loops }); items.push({ parts: [stand, o], loops, box: colliders.at(-1) }); return o;
      },
    };
    build(api);
    return { id, group, colliders, interactables, lights, hideSpots: [],
      setLoop(n) { for (const t of items) { const on = !t.loops || t.loops.includes(n); t.parts.forEach((p) => { p.visible = on; }); const k = colliders.indexOf(t.box); if (on && k < 0) colliders.push(t.box); else if (!on && k >= 0) colliders.splice(k, 1); } },
      update() {}, dispose() { stops.forEach((s) => s()); group.traverse((o) => o.geometry?.dispose()); } };
  };
}

export const standInRooms = {
  living: room('living', (r) => {
    r.lamp(0.45, 1.15, -4.55); r.solid(r.box(0.5, 0.42, 0.5, 'woodRed', 0.4, 0.21, -4.55)); r.box(0.06, 0.6, 0.06, 'brass', 0.4, 0.72, -4.55);
    const sofa = r.solid(r.box(0.85, 0.42, 2.1, 'fabric', 0.45, 0.21, -2.9)); r.box(0.22, 0.45, 2.1, 'fabric', 0.13, 0.62, -2.9);
    r.interactables.push({ id: 'sofa_view', label: '소파에 앉기', object: sofa, type: 'sit', radius: 1.7, loops: [2], sit: { position: V(r.THREE, 0.62, 1.12, -2.9), viewDirection: V(r.THREE, 1, -0.05, 0.12), exitPosition: V(r.THREE, 1.35, 0, -2.9) } });
    r.clue('clock_1010', '시계 보기', 2.0, -4.9, { loops: [1], mat: 'metalDark', size: [0.24, 0.24, 0.05] }); r.clue('scratched_photo', '사진 보기', 5.2, -4.7, { loops: [1] }); r.clue('testimony_tape', '녹음기 듣기', 2.2, -2.4, { type: 'tape', loops: [1], mat: 'plastic', size: [0.26, 0.08, 0.18] });
  }),
  hall: room('hall', (r) => { r.lamp(3.3, 2.1, -9.6, 0xbfae86, 0.9); }),
  kitchen: room('kitchen', (r) => { r.lamp(-1.8, 1.9, -2.2, 0xffd59a, 1.8); r.clue('night_shift_memo', '메모 보기', -1.8, -3.2, { loops: [2], size: [0.12, 0.12, 0.01] }); }),
  dohyun: room('dohyun', (r) => { r.lamp(-0.2, 1.8, -11.4, 0xc9b088, 1.4); r.clue('empty_trophy_spot', '선반 보기', -0.6, -12.9, { loops: [2], mat: 'woodDark', size: [0.34, 0.06, 0.2] }); r.clue('broken_frame', '액자 보기', 0.6, -10.6, { loops: [2], mat: 'woodLight', size: [0.26, 0.2, 0.03] }); }),
  seoyeon: room('seoyeon', (r) => { r.lamp(6.4, 1.7, -12.4, 0xd8b488, 1.4); r.clue('work_record', '기록표 보기', 6.8, -13.2, { loops: [3], size: [0.21, 0.01, 0.29] }); r.clue('unsent_letter', '편지 보기', 5.8, -11.0, { loops: [3], size: [0.22, 0.01, 0.12] }); }),
  jihun: room('jihun', (r) => { r.lamp(0.4, 1.7, -7.6, 0xb7a88c, 1.3); r.clue('hidden_trophy', '옷 사이 살펴보기', -0.6, -9.0, { loops: [4], mat: 'brass', size: [0.1, 0.24, 0.1] }); r.clue('mirror_uncovered', '거울 보기', 0.9, -6.1, { loops: [5], mat: 'metal', size: [0.3, 0.4, 0.03] }); }),
  board: room('board', (r) => {
    r.lamp(5.6, 1.9, -9.3, 0xffd9a6, 1.8); r.clue('testimony_tape_b', '테이프 뒷면 듣기', 6.6, -8.4, { type: 'tape', loops: [4], mat: 'plastic', size: [0.26, 0.08, 0.18] }); r.clue('testimony_tape_true', '녹음기 듣기', 6.6, -8.4, { type: 'tape', loops: [5], mat: 'plastic', size: [0.26, 0.08, 0.18] }); r.clue('police_memo', '메모 보기', 6.6, -9.4, { loops: [4], size: [0.2, 0.01, 0.28] });
    const b = r.box(1.7, 1.0, 0.03, 'woodLight', 5.6, 1.35, -10.27); for (let k = 0; k < 14; k++) r.box(0.13, 0.15, 0.01, 'paper', 4.95 + (k % 7)*0.22, 1.12 + Math.floor(k/7)*0.42, -10.25); r.interactables.push({ id: 'board', label: '추리 보드 보기', object: b, type: 'board', radius: 2.2 });
  }),
  bath: room('bath', (r) => { r.lamp(5.2, 1.9, -6.7, 0xcfe0c0, 1.0); }),
  entry,
};

// 사과 장면에 세울 임시 형체. 실제 모습은 귀신 담당(ghost/model.js)이 만든다.
export function addSeoyeon(engine) {
  const { THREE } = engine; let g = null;
  return {
    showSeoyeon({ position, lookAt }) {
      this.hideSeoyeon(); g = new THREE.Group(); const lathe = (pts, color) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 32), new THREE.MeshStandardMaterial({ color, roughness: 0.95, side: THREE.DoubleSide }));
      const dress = lathe([[0.30, 0.06], [0.27, 0.35], [0.20, 0.80], [0.155, 1.02], [0.17, 1.22], [0.165, 1.33], [0.06, 1.40], [0.045, 1.47]], 0x9a9484); dress.scale.z = 0.66; const head = new THREE.Mesh(new THREE.SphereGeometry(0.098, 28, 20), new THREE.MeshStandardMaterial({ color: 0x8f8375, roughness: 0.9 })); head.position.y = 1.54; head.scale.set(0.90, 1.2, 0.98);
      const hair = lathe([[0.115, 1.02], [0.128, 1.25], [0.122, 1.46], [0.112, 1.60], [0.07, 1.675], [0, 1.69]], 0x0c0a09); hair.scale.z = 0.95; hair.position.z = -0.028; g.add(dress, head, hair); for (const s of [-1, 1]) { const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.034, 0.52, 6, 12), dress.material); arm.position.set(s*0.20, 1.02, 0.02); arm.rotation.z = s*0.10; g.add(arm); }
      g.position.set(...position); g.rotation.y = Math.atan2(lookAt[0] - position[0], lookAt[2] - position[2]); g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); const l = new THREE.PointLight(0xcfd6d8, 1.1, 5, 1.8); void l; engine.scene.add(g); engine.invalidateShadows();
    },
    hideSeoyeon() { if (!g) return; engine.scene.remove(g); g.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); g = null; engine.invalidateShadows(); },
  };
}
