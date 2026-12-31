# 엔진과 집의 골격 (base.zip)

집 전체의 벽, 바닥, 천장, 몰딩, 창, 문과 게임 엔진이다. 가구와 소품은 없다.
다른 담당은 이 폴더를 그대로 두고 `rooms/` 에 자기 파일만 추가한다. **`core/` 는 고치지 않는다.** 바꿔야 할 것이 있으면 자기 NOTES.md 에 적는다.

## 1. 실행

| 하고 싶은 일 | 방법 |
|---|---|
| 바로 보기 | `preview.html` 을 브라우저로 연다. 서버와 인터넷이 필요 없다 |
| 내 방을 만들며 보기 | `node tools/serve.mjs` 실행 후 `http://localhost:5173/dev.html?room=rooms/living.js` |
| 여러 방을 같이 보기 | `?room=rooms/living.js&room=rooms/kitchen.js` |
| 품질 고정, 이벤트 기록 | `?quality=low` (또는 medium, high), `&log` |
| 내 방이 들어간 단독 HTML 만들기 | `preview/rooms.js` 에 추가 → `npm install` → `node tools/bundle.mjs` |

미리보기 메뉴에 방 바로 가기, 밝게 보기, 충돌 상자 보기, 이벤트 기록, **걷기 점검**이 있다.
걷기 점검은 실제 이동 입력으로 모든 방을 드나든다. **가구를 넣은 뒤 꼭 다시 눌러서** 문 앞이 막히지 않았는지 확인한다.
`preview/`, `dev.html`, `preview.html` 은 확인용이고 게임 본편의 화면이 아니다.

## 2. 파일

| 파일 | 내용 |
|---|---|
| `core/engine.js` | 렌더러, 루프, 방 등록, 조명 배분, 보이는 방 계산, 조사, 저장 |
| `core/player.js` | 이동, 충돌, 손전등, 숨기/앉기 자세, 키보드/마우스/터치 |
| `core/events.js`, `core/state.js` | 이벤트 버스, 게임 상태와 저장 |
| `core/materials.js` | 공용 재질. 이미지 파일 없이 실행할 때 만든다 |
| `core/shell.js` | 집의 치수(`HOUSE`), 벽, 창, 문 |
| `core/postfx.js`, `core/quality.js` | 후처리, 품질 단계 |
| `rooms/_empty.js` | 빈 방 모듈 예제. 복사해서 시작한다 |
| `vendor/` | three.js 0.188.0 (MIT) |

## 3. 방 모듈

```js
export function createRoom(ctx) {
  const { THREE, materials, events, state, quality } = ctx;   // three 를 따로 import 하지 않는다
  return { id: 'living', group, colliders, interactables, lights, hideSpots, setLoop(n) {}, update(dt) {}, dispose() {} };
}
engine.registerRoom(createRoom);   // 부르는 즉시 화면에 나온다
```

- `id` 는 living, kitchen, hall, jihun, dohyun, bath, board, seoyeon, entry 중 하나다. **같은 id 를 다시 등록하면 앞의 것이 교체된다.** 방 하나에 모듈 하나만 둔다.
- 지금 있는 방에서 **열린 문**으로 이어진 방만 그린다. 안 보이는 방의 `group.visible` 은 엔진이 끈다. 물체를 숨길 때는 `group` 이 아니라 안쪽 물체의 `visible` 을 쓴다.
- `update` 는 안 보이는 방에서도 불린다. 무거운 일은 `group.visible` 을 확인하고 한다.
- 모듈이 오류를 내면 콘솔에 한 번 알리고 게임은 계속된다.
- 방이 아닌 기능(귀신, 소리, UI, 이야기)은 `engine.registerSystem((ctx, engine) => ({ update(dt), setLoop(n), dispose() }))`.

### 충돌
- `colliders` 는 월드 좌표 `THREE.Box3` 배열이다. 배열에 넣고 빼면 바로 반영된다.
- 플레이어는 반지름 0.23, 키 1.68(앉으면 1.05)인 원기둥이다. 바닥에서 0.12 아래에만 있는 상자는 밟고 지나가고, 상자 바닥이 머리보다 높으면 통과한다.
- 문 앞과 통로는 0.6 이상 비운다. 통로가 0.46 이하면 지나갈 수 없다.

### 조사 (`interactables`)
화면 중앙에 잡힌 물체를 E, 클릭, 조사 버튼으로 누르면 `interact{id}` 가 나간다. 그 뒤는 `type` 마다 다르다.

| type | 엔진이 하는 일 |
|---|---|
| `clue` | `clue:found{id}` 를 처음 한 번 보낸다. 모듈에서 따로 보내지 않는다 |
| `tape`, `board` | `interact` 만 보낸다. 다 듣거나 맞춘 뒤 **담당이 `clue:found` 를 보낸다** |
| `hide` | 같은 id 의 `hideSpots` 로 들어간다(없으면 가장 가까운 곳). `player:hide`, `player:unhide` 는 엔진이 보낸다 |
| `sit` | `sit: { position, viewDirection, exitPosition }` 을 interactable 에 넣으면 앉는다. 없으면 `interact` 만 나간다 |
| `door` | 집의 문이 이미 쓴다. 방 모듈에서 문을 만들지 않는다 |

- `loops` 는 보이는 회차 배열(`[1]`, `[2, 3]`). 없거나 비면 항상 잡힌다. `enabled: false` 로 잠시 끌 수 있다. `label` 은 짧은 한국어.
- `radius` 는 눈에서 물체 상자까지 거리(m). 기본 1.5. 벽이나 닫힌 문 너머의 물체는 잡히지 않는다. **가구는 가리는 것으로 치지 않는다.**
- `hideSpots.position` 과 `sit.position` 은 **눈의 위치**다. y 가 0 이면 옷장 1.45, 침대 밑 0.22, 앉기 1.12 로 채운다. `exitPosition` 은 바닥 위치.

### 조명
- `PointLight` 와 `SpotLight` 만 쓴다. `group` 에 넣거나 `lights` 에 넣으면 된다. 다른 종류는 꺼진다.
- 동시에 켜지는 개수는 품질마다 고정이고 가까운 것부터 켜진다. 값(색, 세기, 위치)은 매 프레임 그대로 따라간다.

| 품질 | 그림자 있는 점광원 | 점광원 | 그림자 있는 스포트 | 스포트 |
|---|---|---|---|---|
| low | 1 | 2 | 0 | 0 |
| medium | 1 | 4 | 0 | 1 |
| high | 2 | 5 | 1 | 1 |

- 창에서 드는 빛 6개도 위의 점광원 자리를 나눠 쓴다. **방마다 점광원 1~2개, 그림자는 1개**를 권한다. low 에서는 스포트가 켜지지 않으니 중요한 빛은 점광원으로 만든다.
- 그림자는 한 번 그려 두고 다시 쓴다. 문, 회차, 조명 위치가 바뀌면 저절로 갱신된다. 가구가 움직이면 `light.shadow.needsUpdate = true`.
- 거실 스탠드 참고값: `PointLight(0xffb469, 3, 6, 2)`.

## 4. 재질

`ctx.materials.이름` 으로 꺼낸다. 처음 꺼낼 때 만들어진다.

| 이름 | 용도 |
|---|---|
| `wallpaper` | 거실, 주방 벽지. 마름모 꽃무늬 |
| `wallpaperHall` | 복도, 현관 벽지. 세로 줄과 다마스크 |
| `wallpaperBlue`, `wallpaperGreen`, `wallpaperRose` | 지훈, 도현, 서연 방 벽지 |
| `woodFloor` | 마루. 널 방향은 v |
| `woodDark` | 짙은 목재. 거실 몰딩, 창틀, 문틀. 결은 u |
| `woodRed`, `woodLight` | 붉은 옻칠 목재(거실 탁자), 밝은 목재(책상, 서랍장) |
| `ceiling`, `ceilingHall` | 얼룩진 천장, 잿빛 천장 |
| `trimPaint` | 칠 벗겨진 크림색 몰딩. 길이 방향은 u |
| `doorPaint` | 칠 벗겨진 문. 칠 결은 v |
| `ironRust` | 녹슨 철문 |
| `tile`, `tileFloor` | 벽 타일 10cm, 바닥 타일 20cm |
| `plaster` | 회벽. 보드 방 벽 |
| `fabric`, `fabricDark`, `curtain` | 낡은 천, 어두운 천, 커튼(양면) |
| `paper` | 바랜 종이 |
| `metal`, `metalDark`, `brass` | 긁힌 금속, 검은 금속, 변색된 황동 |
| `plastic`, `rubber` | 누런 플라스틱, 검은 고무와 전선 |
| `glass` | 더러운 유리(투명) |

```js
const geo = materials.boxUV(new THREE.BoxGeometry(1.2, 0.05, 0.6), { grain: 'u' }); // UV 1 = 1m
const sofa = materials.variant('fabric', { color: 0xb8a98a, roughness: 0.95 });      // 무늬는 같고 색만 다르게
```

- **UV 단위는 미터다.** `BoxGeometry` 의 기본 UV 는 0~1 이라 무늬가 늘어난다. 상자는 `materials.boxUV` 를 거친다. 옵션: `scale`, `offset: [u, v]`, `grain: 'u' | 'v'`(결을 긴 쪽에 맞춤).
- 공용 재질의 값을 직접 바꾸거나 `dispose` 하지 않는다. `variant` 로 복제한다. 복제본은 엔진이 정리한다.
- 추가 재질은 자기 파일 안에서 `MeshStandardMaterial` 로 만들고 자기 `dispose` 에서 지운다.

## 5. 이벤트

이름은 공통 규칙 그대로다. `events.on(이름, 함수)` 는 해제 함수를 돌려준다. `once`, `off`, `onAny` 도 있다.

| 이벤트 | 엔진이 보내나 | 엔진이 듣고 하는 일 |
|---|---|---|
| `interact` | 예 | 문이면 열고 닫는다. 잠겼으면 덜컹거리고 "잠겨 있다." 자막 |
| `clue:found` | `clue` 만 | `state.clues` 에 추가, 저장 |
| `loop:start` | 새 게임, 이어하기, `engine.startLoop(n)` | `state.loop` 변경, 모든 모듈의 `setLoop(n)`, 저장 |
| `player:hide`, `player:unhide` | 예 | |
| `player:noise` | 발걸음마다. level 은 앉기 0.12, 걷기 0.38, 달리기 0.9 | |
| `ui:open`, `ui:close` | 아니오 | 이동과 조사 정지, 조준점과 터치 버튼 숨김. **짝을 맞춰 보낸다**(겹치면 횟수를 센다) |
| `door:toggle` | 예 | **누가 보내든** 그 문이 움직인다. 귀신도 이것으로 문을 연다 |
| `sound:play` | 예(아래) | |
| `subtitle` | 잠긴 문 | |
| `loop:complete`, `ghost:state`, `ghost:catch`, `ending:start` | 아니오 | 하지 않는다. 담당과 통합에서 처리한다 |

엔진이 보내는 소리 id: `step_wood`, `step_tile`(뒤에 `_run`, `_soft`), `flashlight_on`, `flashlight_off`, `door_open`, `door_close`, `door_latch`, `door_locked`. **소리 자체는 없다.** 소리 담당이 만든다.
회차가 바뀌어도 문과 플레이어 위치는 그대로다. 되돌리려면 `engine.shell.setDoor(id, false)`, `engine.player.teleport(x, z, yaw)`.

## 6. 상태와 저장

```js
state.loop          // 1~
state.clues         // ['clock_1010', ...]   state.hasClue(id)
state.doors         // { door_jihun: true }  열린 문
state.locks         // { door_front: true }  잠긴 문. state.locks.door_front = false 로 푼다
state.flags         // 자유롭게 쓰는 칸. 저장된다. 이름 앞에 담당을 붙인다 (예: ghost_seen)
state.player        // 읽기 전용: position(발), eye, forward, yaw, pitch, room, moving, running, crouching, hidden, hideSpot, sitting, flashlight
state.settings      // quality, sensitivity, invertY, headBob, fov, brightness, volume → state.setSetting(이름, 값)
```

회차 시작, 단서 발견, 문 여닫기, 화면을 닫을 때 자동 저장한다. 저장소가 막힌 환경에서는 메모리에만 남고 `state.persistent` 가 false 다.

## 7. 엔진 API (통합, 귀신, UI 담당)

```js
const engine = await createEngine({ container, quality, surfaces, hallFixtures, autosave, storageKey, onProgress });
engine.start();  engine.newGame();  engine.hasSave() && engine.loadGame();
```

- `startLoop(n)`, `saveGame()`, `setQuality('auto' | 'low' | 'medium' | 'high')`, `registerRoom`, `unregisterRoom`, `registerSystem`
- `lineOfSight(from, to)` 벽과 닫힌 문에 막히는지. `roomAt(x, z)`. `house` 치수표. `shell.doorById[id]` 의 `open`, `angle`, `center`, `segment`
- `player.frozen = true` 조작 정지. `player.teleport(x, z, yaw)`, `player.hide(spot)`, `player.leavePose()`, `player.toggleFlashlight(켜기)`
- `colliders` 움직이는 물체용 Box3 배열. `core/player.js` 의 `resolveCircle(위치, 반지름, engine.world.boxes(), engine.world.segments())` 를 쓰면 귀신도 같은 벽과 문에 막힌다
- `postfx.params`: exposure, vignette, grain, aberration, saturation, contrast, bloom, ao, haze, fade(0~1 암전), tint
- `surfaces: { board: { wall: 'wallpaper' } }` 처럼 방의 벽, 바닥, 천장 재질을 바꿀 수 있다

## 8. 집의 치수

방과 문 중심은 공통 좌표 그대로이고 `core/shell.js` 의 `HOUSE` 에 있다. 문 구멍은 0.9 x 2.05.

**문이 열리면 차지하는 곳.** 여기에 가구를 두지 않는다. 문은 남쪽 경첩으로 방 안쪽에 92도 열려 남쪽에 선다.

| 문 | 비워 둘 바닥 (x, z) |
|---|---|
| `door_jihun` | 1.6~2.5, -9.1~-8.1 |
| `door_dohyun` | 1.6~2.5, -13.1~-12.1 |
| `door_bath` | 4.1~5.0, -7.2~-6.2 |
| `door_board` | 4.1~5.0, -9.6~-8.6 |
| `door_seoyeon` | 4.1~5.0, -12.1~-11.1 |
| `door_front` | 바깥으로 열림. 처음에는 잠김. 밖에는 어두운 층계참만 있다 |
| 주방 입구 | 문짝 없음. x -0.8~0.6, z -1.4~-0.4 를 비운다 |

문은 플레이어에 닿으면 멈췄다가 비키면 마저 움직인다.

## 9. 공통 규칙에 없어서 정한 것

- **창 위치.** 커튼이나 가구를 맞출 때 쓴다. 보드 방, 복도, 현관에는 창이 없다.

| 방 | 벽 | 중심 z | 폭 | 아래 높이 | 창 높이 |
|---|---|---|---|---|---|
| 거실 | 동 | -2.75 | 4.3 | 0.08 | 2.06 (4짝, 베란다) |
| 주방 | 서 | -2.2 | 1.3 | 1.10 | 0.85 |
| 지훈 | 서 | -7.65 | 1.5 | 0.85 | 1.15 |
| 도현 | 서 | -11.75 | 1.5 | 0.85 | 1.15 |
| 서연 | 동 | -12.25 | 1.5 | 0.85 | 1.15 |
| 욕실 | 동 | -6.7 | 0.6 | 1.55 | 0.45 |

- 문 id: `door_jihun`, `door_dohyun`, `door_bath`, `door_board`, `door_seoyeon`, `door_front`.
- 복도 천장의 배관, 전선, 꺼진 전구 3개, 들뜬 벽지 조각은 목표 이미지 4의 벽면 일부로 보고 골격에 넣었다. 복도 담당이 직접 만들면 `createEngine({ hallFixtures: false })` 로 뺀다(벽지 조각은 남는다).
- 시작 위치 (3.4, -0.75). 거실 안쪽을 본다. 손전등은 켜진 채로 시작한다.
- 앞서 "각 방이 자기 벽과 문을 만든다"고 제안했던 것은 취소다. 벽, 창, 문은 모두 골격에 있다.
- 공통 규칙이 말한 "앞의 제작 프롬프트"는 이 세션에서 볼 수 없었다. 그 내용과 다른 곳이 있을 수 있다.

## 10. 목표 이미지와 비교

이미지 1(거실), 이미지 4(복도)와 같은 시점에서 캡처해 7번 비교했고, 매번 큰 차이를 고쳤다. 벽 밝기와 색, 천장 얼룩, 문 칠 벗겨짐, 마루 색, 안개, 손전등 세기를 맞췄다.
거실 비교에는 임시 스탠드와 상자 가구를 썼고 결과물에는 넣지 않았다.

남은 차이:
- **비율.** 이미지 속 복도는 폭이 3m 이상으로 보이는데 공통 좌표는 1.4m 다. 이미지 속 거실은 공통 좌표(6 x 5.5m)보다 좁아 보인다. 좌표를 지켰으므로 구도가 똑같을 수 없다.
- **전체 밝기는 요청에 따라 목표 이미지보다 일부러 어둡게 했다.** 7번 비교해 맞춘 뒤 환경광, 창빛, 손전등을 낮췄다. 방 조명을 넣을 때 이 어둠을 기준으로 하고, 어둡다고 환경광을 더하지 않는다.
- 거실의 최종 밝기는 거실 담당의 스탠드와 가구에 달려 있다.
- 복도 끝의 푸른 빛과 사람 그림자는 귀신, 연출 담당의 몫이라 넣지 않았다.

## 11. 확인한 것

소프트웨어 렌더링(SwiftShader) 크로미움에서 실제로 돌려 확인했다.

- 실제 이동 입력으로 9개 방 모두 드나들기. 문 5개는 닫혔을 때 막힘, 조준, 열림, 통과, 방 안에서 닫기, 다시 열기.
- 현관문: 잠김 반응과 자막, 잠금 해제 뒤 통과.
- 무작위로 달리고 문을 여닫는 시험. 벽을 넘거나 파묻힌 적 없음.
- 키보드, 마우스, 마우스 고정과 Esc. 아이폰 크기 에뮬레이션에서 터치 스틱, 동시 시점 조작, 버튼, 가로와 세로 화면.
- 숨기, 앉기, 단서, 테이프, 회차 조건, 벽 너머 조사 차단, UI 열림 중 정지, 방 등록과 해제, 모듈 오류 격리.
- 저장과 이어하기, 품질 전환(low, medium), 그래픽 컨텍스트가 끊긴 뒤 복구.
- low, medium, high 화면 출력.

## 12. 확인하지 못한 것

- **실제 휴대폰과 실제 그래픽카드에서 돌려 보지 못했다.** 프레임 속도, 발열, 첫 실행 시간은 모른다. 프레임이 밀리면 해상도를 자동으로 낮추지만 그 동작도 실제 기기에서 보지 못했다.
- 아이폰은 자동으로 medium 이 되게 했으나 실제 Safari 로 확인하지 못했다. 느리면 설정에서 low 로 낮춘다.
- high 는 첫 화면까지 가장 오래 걸린다. 소프트웨어 렌더링에서 1분이 넘었다. 실제 그래픽카드의 시간은 모른다.
- Safari, Firefox 에서 열어 보지 못했다. 크로미움만 확인했다.
- 가구와 조명이 모두 들어간 상태의 성능은 확인할 수 없었다.
- 게임패드는 지원하지 않는다.
