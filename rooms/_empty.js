// 빈 방 모듈 예제. 이 파일을 복사해서 rooms/<방 id>.js 로 만들고 채우면 된다.
// 벽, 바닥, 천장, 문, 창은 core/shell.js 가 이미 만든다. 여기에는 가구, 소품, 조명만 넣는다.
export function createRoom(ctx) {
  const { THREE, materials, events, state, quality } = ctx;

  const group = new THREE.Group();   // 모든 물체는 월드 좌표로 배치
  const colliders = [];              // THREE.Box3[]
  const interactables = [];          // { id, label, object, type, radius, loops }
  const lights = [];                 // THREE.PointLight | THREE.SpotLight
  const hideSpots = [];              // { id, type, position, exitPosition, viewDirection }

  /* 예: 탁자 하나
  const top = new THREE.Mesh(materials.boxUV(new THREE.BoxGeometry(1.2, 0.05, 0.6), { grain: 'u' }), materials.woodRed);
  top.position.set(2.0, 0.40, -3.0); top.castShadow = top.receiveShadow = true;
  group.add(top);
  colliders.push(new THREE.Box3().setFromObject(top).expandByPoint(new THREE.Vector3(2.0, 0, -3.0)));
  interactables.push({ id: 'clock_1010', label: '시계 보기', object: top, type: 'clue', radius: 1.5, loops: [1] });
  const lamp = new THREE.PointLight(0xffb469, 3, 6, 2); lamp.position.set(0.4, 1.1, -4.5); lamp.castShadow = true;
  lights.push(lamp); group.add(lamp);
  */

  const stops = [
    // events.on('interact', ({ id }) => { ... }),
  ];

  return {
    id: 'living',                    // 공통 좌표의 방 이름
    group, colliders, interactables, lights, hideSpots,
    setLoop(n) { void n; },          // 회차가 바뀔 때마다 불린다 (등록 직후에도 한 번)
    update(dt) { void dt; },         // 매 프레임
    dispose() {
      stops.forEach((stop) => stop());
      group.traverse((o) => o.geometry?.dispose()); // 공용 재질(ctx.materials)은 dispose 하지 않는다
    },
  };
}
