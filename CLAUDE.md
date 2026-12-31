# 「열 시 십 분」 공통 규칙

Three.js 1인칭 공포 추리 게임. 7개 세션이 나눠서 개발한다.
작업 전에 반드시 읽을 것: 이 파일 → `docs/design.md`(전체 설계) → `docs/prompts/`의 담당 프롬프트 → `docs/target/`의 담당 목표 이미지.
내용이 충돌하면 이 파일이 우선이다. 담당 부분만 만든다.

## 1. 목표 이미지

`docs/target/`의 이미지는 단순 참고가 아니라 완성 화면이 도달해야 할 **목표 이미지**다.

| 파일 | 내용 |
|---|---|
| 01.png | 거실 (기본) |
| 02.png | 거실 (마지막 반복) |
| 03.png | 현관 |
| 04.png | 복도 |
| 05.png | 주방 |
| 06.png | 주인공의 방 |
| 07.png | 서연의 방 |
| 08.png | 도현의 방 (사건 현장) |
| 09.png | 욕실 |
| 10.png | 옷장 안에서 본 시점 |
| 11.png | 추리 보드 방 |
| 12.png | 엔딩의 현관 |

- 담당 이미지를 직접 열어 보고 배치, 비율, 재질, 색감, 조명을 맞춰 3D로 모델링한다. 이미지를 평면에 붙이지 않는다.
- **목표 이미지와 비슷해질 때까지 계속 고친다.** 횟수를 채웠다고 끝내지 않는다. 최소 3번은 반복하고, 눈에 띄는 차이가 남아 있으면 더 한다. 한 번은 다음 순서로 한다.
  1. 목표 이미지와 같은 카메라 위치에서 캡처한다.
  2. 두 그림을 나란히 놓고 전체를 본 뒤, 벽·바닥·가구·빛을 확대해서 다시 본다. 같은 자리의 평균색도 비교한다.
  3. 배치, 비율, 재질, 색감, 조명으로 나눠 다른 점을 적는다.
  4. 가장 크게 달라 보이는 것부터 고치고 1로 돌아간다.
- 다섯 항목 모두 나란히 놓았을 때 눈에 띄는 차이가 없어야 끝난 것이다.
- 집 치수나 다른 담당의 몫이라 맞출 수 없는 차이만 남길 수 있다. 무엇이 왜 남았는지 메모에 적는다.
- 오른쪽 아래 별 모양 워터마크는 무시한다.

## 2. 좌표

단위 m, +x 동쪽, -z 북쪽, y 위쪽. 바닥 y=0, 천장 y=2.4, 눈높이 1.6.

| 방 id | x | z |
|---|---|---|
| living | 0 ~ 6 | 0 ~ -5.5 |
| kitchen | -3.4 ~ -0.2 | -0.2 ~ -4.2 |
| hall | 2.6 ~ 4.0 | -5.5 ~ -14.2 |
| jihun | -1.3 ~ 2.5 | -5.7 ~ -9.6 |
| dohyun | -1.3 ~ 2.5 | -9.8 ~ -13.7 |
| bath | 4.1 ~ 6.3 | -5.7 ~ -7.7 |
| board | 4.1 ~ 7.1 | -7.9 ~ -10.3 |
| seoyeon | 4.1 ~ 7.9 | -10.5 ~ -14.0 |
| entry | 2.3 ~ 4.3 | -14.2 ~ -16.2 |

- 문 중심: 주방 입구(x 0, z -0.9), jihun(z -8.6), dohyun(z -12.6), bath(z -6.7), board(z -9.1), seoyeon(z -11.6), 현관문(x 3.3, z -16.2)
- 거실과 복도, 복도와 현관 사이는 문 없이 열려 있다.
- 소파는 거실 서쪽 벽, z -1.8 ~ -4.0.

## 3. 파일 담당

| 세션 | 브랜치 | 담당 파일 |
|---|---|---|
| 1 기반 | s1-base | index.html, core/* |
| 2 공용 공간 | s2-common | rooms/living.js, rooms/hall.js, rooms/entry.js |
| 3 주방·욕실·보드방 | s3-utility | rooms/kitchen.js, rooms/bath.js, rooms/board.js |
| 4 침실 | s4-bedrooms | rooms/jihun.js, rooms/dohyun.js, rooms/seoyeon.js |
| 5 이야기·UI | s5-story | story/*, ui/* |
| 6 귀신·소리 | s6-ghost | ghost/*, player/hide.js, audio/audio.js |
| 7 통합 | s7-integration | 전체, dist/index.html |

## 4. 방 모듈 형식 (ES 모듈)

```js
export function createRoom(ctx) {
  return { id, group, colliders, interactables, lights, hideSpots, setLoop(n), update(dt), dispose() };
}
```

- `ctx = { THREE, materials, events, state, quality }`
- 모든 위치는 위의 월드 좌표를 쓴다.
- `colliders`: THREE.Box3 배열
- `interactables`: `{ id, label, object, type, radius, loops }`. type은 `clue | door | hide | sit | board | tape`
- `hideSpots`: `{ id, type, position, exitPosition, viewDirection }`. type은 `wardrobe | bed`

## 5. 이벤트

`ctx.events.emit(name, data)` / `ctx.events.on(name, fn)`

- 조사·진행: `interact{id}`, `clue:found{id}`, `loop:start{n}`, `loop:complete{n}`, `ending:start`
- 귀신·플레이어: `ghost:state{state}`, `ghost:catch`, `player:hide{id}`, `player:unhide`, `player:noise{position, level}`
- 화면·소리: `ui:open`, `ui:close`, `subtitle{speaker, text}`, `door:toggle{id, open}`, `sound:play{id, position}`

## 6. 단서 ID

| 회차 | ID (담당 방) |
|---|---|
| 1 | clock_1010, scratched_photo, testimony_tape (living) |
| 2 | empty_trophy_spot, broken_frame (dohyun), night_shift_memo (kitchen), sofa_view (living) |
| 3 | work_record, unsent_letter (seoyeon), dusty_shoes (entry) |
| 4 | testimony_tape_b, police_memo (board), hidden_trophy (jihun) |
| 5 | testimony_tape_true (board), mirror_uncovered (jihun) |

물체는 방 담당이 만들고, 본문과 자막은 세션 5가 쓴다.

## 7. 코드 규칙

- 다른 담당의 파일, ID, 이벤트 이름을 바꾸지 않는다. 변경이 필요하면 메모에 적는다.
- 재질은 `ctx.materials`를 우선 쓰고, 추가 재질은 자기 파일 안에만 만든다.
- 아직 없는 기능은 미리보기 안에서만 임시로 대신한다.
- Three.js는 버전을 고정해 cdn.jsdelivr.net에서 불러온다. 외부 모델, 이미지, 소리 파일은 쓰지 않는다.
- 확인하지 못한 것은 확인했다고 하지 않는다.

## 8. GitHub 규칙

- 시작할 때 최신 `main`을 받고 담당 브랜치를 만든다. `main`에 직접 push하지 않는다.
- 담당 파일만 수정한다. 통합 세션만 예외다.
- 미리보기는 `preview/s번호.html`, 메모는 `notes/s번호.md`로 저장한다. 메모에는 사용법, 변경 요청, 확인하지 못한 점을 적는다.
- 기능 하나가 끝날 때마다 커밋하고 push한다.
- 끝나면 `main`으로 PR을 만든다. 직접 병합하지 않는다. 세션 7만 사용자가 요청하면 병합한다.
