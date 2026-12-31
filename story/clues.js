// 단서 15개의 본문, 추리 보드의 연결, 틀렸을 때의 안내, 거짓 증언 바로잡기의 정답표.
// 화면 코드는 ui/* 에 있고, 이 파일에는 글과 판정만 둔다.
//
// 반전 보호: 5회차 전에 보이는 글(loop 1~4)에는 세 번째 동거인의 이름과
// 증언자가 누구인지 알 수 있는 문장을 쓰지 않는다. preview/s5.html 의 "반전 점검" 이 전부 훑는다.

export const ROOM_NAMES = Object.freeze({
  living: '거실', kitchen: '주방', hall: '복도', jihun: '잠긴 기억의 방', dohyun: '도현의 방',
  bath: '욕실', board: '보드 방', seoyeon: '서연의 방', entry: '현관',
});

// kind: object(돌려 보는 물건) | paper(문서) | tape(녹음) | view(그 자리에서 확인)
// text: 자막과 화면 아래에 나오는 글, back: 뒤집었을 때 보이는 글, sheet: 문서의 본문
export const CLUES = Object.freeze({
  /* ---------------------------------------------------------------- 1회차 */
  clock_1010: {
    loop: 1, room: 'living', kind: 'object', model: 'clock',
    title: '10시 10분에 멈춘 시계', short: '멈춘 시계',
    summary: '거실 시계는 밤 10시 10분을 넘지 못한다.',
    text: ['초침이 제자리에서 떨고 있다.', '건전지는 새것인데 바늘은 10시 10분을 넘지 못한다.'],
    back: ['뒷면에 이름 스티커가 붙어 있다. ‘도현’, ‘서연’.', '한 장은 뜯겨 나가고 끈적한 자국만 남았다.'],
  },
  scratched_photo: {
    loop: 1, room: 'living', kind: 'object', model: 'photo',
    title: '긁힌 사진', short: '긁힌 사진',
    summary: '셋이 찍은 사진. 오른쪽 사람의 얼굴만 긁혀 있다.',
    text: ['세 사람이 어깨를 붙이고 서 있다.', '오른쪽 사람의 얼굴만 날카로운 것으로 긁혀 있다.'],
    back: ['“이사 온 날. 도현, 서연, 그리고”', '마지막 이름은 지워져서 읽을 수 없다.'],
  },
  testimony_tape: {
    loop: 1, room: 'living', kind: 'tape', tape: 'a',
    title: '익명의 증언 녹음', short: '익명의 증언',
    summary: '“10시 10분, 거실 소파에서 서연이 도현의 방에서 나오는 것을 봤다.”',
    text: ['이름 없는 카세트테이프. 앞면에 ‘증언’이라고만 적혀 있다.'],
    after: ['목소리가 변조되어 있다. 누구인지 알 수 없다.'],
  },

  /* ---------------------------------------------------------------- 2회차 */
  empty_trophy_spot: {
    loop: 2, room: 'dohyun', kind: 'object', model: 'shelf',
    title: '빈 트로피 자리', short: '빈 트로피 자리',
    summary: '도현의 선반에서 트로피 하나가 사라졌다.',
    text: ['트로피가 줄지어 선 선반에 한 자리가 비어 있다.', '먼지 위에 네모난 자국이 또렷하다. 치운 지 오래되지 않았다.'],
    back: ['받침 자국은 손바닥만 하다.', '다른 트로피에는 모두 먼지가 앉아 있다.'],
  },
  broken_frame: {
    loop: 2, room: 'dohyun', kind: 'object', model: 'frame',
    title: '깨진 액자', short: '깨진 액자',
    summary: '도현의 상장 액자가 깨져 있다. 다툰 흔적이다.',
    text: ['최우수상 상장이 든 액자다. 유리에 금이 가 있다.', '벽의 못은 그대로다. 저절로 떨어진 것이 아니다.'],
    back: ['뒤판에 연필로 쓴 글씨가 있다.', '“세 번째 최우수상! 이번에도 셋이 같이 축하하기.”'],
  },
  night_shift_memo: {
    loop: 2, room: 'kitchen', kind: 'paper', paper: 'sticky',
    title: '냉장고에 붙은 메모', short: '야간 근무 메모',
    summary: '“서연 오늘 야간 근무.” 그날 밤 서연은 일하러 갔다.',
    sheet: { hand: true, heading: '서연 오늘 야간 근무', lines: ['밤 9시 ~ 아침 6시', '국 끓여 놨어. 데워 먹어.', '도현이 상 받은 날이니까', '둘이 싸우지 말고!'], sign: '서연' },
    text: ['그날 붙여 둔 메모다.', '밤 9시부터면, 10시 10분에는 이미 집에 없었어야 한다.'],
  },
  sofa_view: {
    loop: 2, room: 'living', kind: 'view',
    title: '소파에서 본 복도', short: '소파에서 본 복도',
    summary: '거실 소파에 앉으면 도현의 방문이 보이지 않는다.',
    text: ['소파에 앉으면 복도 입구만 보인다.', '도현의 방문은 벽에 가려 보이지 않는다.'],
  },

  /* ---------------------------------------------------------------- 3회차 */
  work_record: {
    loop: 3, room: 'seoyeon', kind: 'paper', paper: 'record',
    title: '22:10 근무 기록', short: '근무 기록',
    summary: '22시 10분, 서연은 편의점 계산대에 있었다.',
    sheet: {
      heading: '근무 기록표', sub: '새벽길 편의점 · 야간',
      rows: [['20:52', '출근', '서연'], ['21:34', '계산대 판매', '서연'], ['22:10', '계산대 판매', '서연', true], ['22:12', '영수증 다시 출력', '서연'], ['23:05', '물건 들어옴 확인', '서연'], ['06:03', '퇴근', '서연']],
      note: '조사하는 쪽에 두 번 보냄. 답 없음. — 점장',
    },
    text: ['22시 10분. 서연의 이름으로 물건을 계산한 기록이 있다.', '아무도 이 종이를 확인하지 않았다.'],
  },
  unsent_letter: {
    loop: 3, room: 'seoyeon', kind: 'paper', paper: 'letter',
    title: '부치지 못한 편지', short: '부치지 못한 편지',
    summary: '서연은 끝까지 아니라고 말하고 있었다.',
    sheet: {
      hand: true, heading: '너에게.',
      lines: [
        '전화기를 몇 번이나 들었다가 내려놨어. 그래서 편지로 써.', '',
        '사람들은 내가 그날 밤 집에 있었대. 누가 봤대.',
        '나는 계산대 앞에 서 있었는데. 그 시간에 다녀간 손님이 뭘 사 갔는지도 다 말할 수 있는데.',
        '아니라고 열 번 말하면 열 번 다 고개만 끄덕이고, 아무도 받아 적지 않아.', '',
        '도현이 방 앞을 지날 때 아직도 노크를 할 뻔해.',
        '상 받은 날이면 제일 먼저 우리한테 뛰어나와서 보여 줬잖아.',
        '보고 싶다. 셋이 거실 바닥에 앉아서 라면 먹던 밤도.', '',
        '너는 알지? 내가 그럴 사람이 아니라는 거.',
        '다른 사람은 몰라도 너는 알 거라고 생각하면 조금 괜찮아져.',
        '그러니까 한마디만 해 줘. 그날 서연이는 집에 없었다고.', '',
        '대답 기다릴게.',
      ],
      sign: '서연',
    },
    text: ['봉투의 받는 사람 이름은 물에 번져 읽을 수 없다.', '우표는 붙어 있는데 끝내 보내지 못했다.'],
  },
  dusty_shoes: {
    loop: 3, room: 'entry', kind: 'object', model: 'shoes',
    title: '먼지 쌓인 서연의 신발', short: '서연의 신발',
    summary: '신발의 주인은 오래전부터 돌아오지 않았다.',
    text: ['서연의 운동화에 먼지가 고르게 내려앉아 있다.', '신발의 주인은 오래전부터 돌아오지 않았다.'],
    back: ['밑창 뒤꿈치만 닳아 있다.', '오래 서서 일한 사람의 신발이다.'],
  },

  /* ---------------------------------------------------------------- 4회차 */
  testimony_tape_b: {
    loop: 4, room: 'board', kind: 'tape', tape: 'b',
    title: '증언의 뒷부분', short: '증언 뒷부분',
    summary: '“트로피가 하나 없어졌다.” 증언자는 묻지 않은 것을 말했다.',
    text: ['같은 테이프의 뒷면이다. 아직 끝까지 듣지 않았다.'],
    after: ['묻지도 않은 트로피 이야기를 꺼냈다.', '조사관은 처음 듣는 이야기인 것 같았다.'],
  },
  police_memo: {
    loop: 4, room: 'board', kind: 'paper', paper: 'memo',
    title: '수사 메모', short: '수사 메모',
    summary: '트로피가 없어진 사실은 누구에게도 공개된 적이 없다.',
    sheet: {
      heading: '수사 메모', sub: '밖으로 내보내지 말 것',
      bullets: [
        '도현의 방 선반에서 트로피 1점이 없어짐. 찾지 못함.',
        ['위 사실은 언론과 참고인 누구에게도 공개한 적 없음.'],
        '현관 잠금장치 이상 없음. 밖에서 들어온 흔적 없음.',
        '서연은 22시 10분에 일하는 중이었다고 말함. 확인 필요.',
        '증언한 사람의 이름은 본인 요청에 따라 적지 않음.',
      ],
    },
    text: ['‘확인 필요’ 옆 칸은 끝까지 비어 있다.', '트로피가 없어진 것을 바깥에서는 알 수 없었다.'],
  },
  hidden_trophy: {
    loop: 4, room: 'jihun', kind: 'object', model: 'trophy',
    title: '옷장에 숨겨진 트로피', short: '숨겨진 트로피',
    summary: '사라진 트로피가 잠긴 기억의 방 옷장에 있었다.',
    text: ['겨울옷에 싸인 채 옷장 깊숙이 들어 있었다.', '받침에 ‘최우수상 도현’이라고 새겨져 있다.'],
    back: ['받침 크기가 선반에 남은 자국과 같다.', '누군가 일부러 여기에 숨겼다.'],
  },

  /* ---------------------------------------------------------------- 5회차 */
  testimony_tape_true: {
    loop: 5, room: 'board', kind: 'tape', tape: 'true',
    title: '변조가 풀린 증언', short: '진짜 목소리',
    summary: '익명의 목격자는 나였다.',
    text: ['같은 테이프다. 이번에는 잡음이 거의 없다.'],
    after: ['…내 목소리다.', '처음부터 내 목소리였다.'],
  },
  mirror_uncovered: {
    loop: 5, room: 'jihun', kind: 'object', model: 'mirror',
    title: '천이 떨어진 거울', short: '거울 속의 얼굴',
    summary: '사진에서 긁혀 있던 얼굴이 거울 속에 있다.',
    text: ['거울을 덮고 있던 천이 바닥에 떨어져 있다.', '사진에서 긁혀 있던 얼굴이 나를 보고 있다. 지훈. 내 이름이다.'],
    back: ['거울 뒤에 사진에서 뜯어낸 이름 스티커가 붙어 있다. ‘지훈’.'],
  },
});

export const CLUE_IDS = Object.freeze(Object.keys(CLUES));
export const cluesOf = (loop) => CLUE_IDS.filter((id) => CLUES[id].loop === loop);
export const cluesUpTo = (loop) => CLUE_IDS.filter((id) => CLUES[id].loop <= loop);

/* ------------------------------------------------------------------ 추리 보드의 연결 */

export const LINKS = Object.freeze([
  { id: 'l1_time', loop: 1, pair: ['clock_1010', 'testimony_tape'], result: '10시 10분, 도현의 방에서 일이 벌어졌다.', why: '시계가 멈춘 시각과 증언 속 시각이 같다.', hint: '증언에서 말한 시각과 같은 것을 가리키는 물건이 있다.' },
  { id: 'l1_seoyeon', loop: 1, pair: ['scratched_photo', 'testimony_tape'], result: '도현의 방에서 나온 사람은 서연이다?', why: '이 집에 살던 사람은 셋. 증언은 그중 서연을 가리킨다.', hint: '증언에 나온 이름을 다른 단서에서 찾아 보자.' },

  { id: 'l2_sofa', loop: 2, pair: ['sofa_view', 'testimony_tape'], result: '소파에서는 도현의 방문을 볼 수 없다.', why: '증언자는 소파에서 봤다고 했지만, 그 자리에서는 방문이 벽에 가린다.', hint: '증언자가 앉아 있었다는 자리에서 직접 본 것과 증언을 견주어 보자.' },
  { id: 'l2_shift', loop: 2, pair: ['night_shift_memo', 'testimony_tape'], alt: [['night_shift_memo', 'clock_1010']], result: '10시 10분이면 서연은 이미 일하러 간 뒤다.', why: '메모에 적힌 근무 시간은 밤 9시부터다.', hint: '메모에 적힌 시간과 증언 속 시각이 어긋난다.' },
  { id: 'l2_trophy', loop: 2, pair: ['empty_trophy_spot', 'broken_frame'], result: '도현의 방에서 다툼이 있었고, 트로피 하나가 사라졌다.', why: '깨진 액자와 빈자리는 같은 선반에 있다.', hint: '도현의 방에서 찾은 두 가지를 나란히 놓아 보자.' },

  { id: 'l3_alibi', loop: 3, pair: ['work_record', 'testimony_tape'], alt: [['work_record', 'clock_1010'], ['work_record', 'night_shift_memo']], result: '10시 10분, 서연은 일터에 있었다. 증언은 거짓이다.', why: '계산대 기록의 시각이 증언 속 시각과 정확히 겹친다.', hint: '근무 기록의 22시 10분과 겹치는 시각을 찾아 보자.' },
  { id: 'l3_letter', loop: 3, pair: ['unsent_letter', 'dusty_shoes'], result: '서연은 끝까지 아니라고 했다. 그리고 이 집에 돌아오지 않았다.', why: '보내지 못한 편지와 먼지 쌓인 신발은 같은 날에 멈춰 있다.', hint: '서연이 남기고 간 두 가지를 이어 보자.' },

  { id: 'l4_secret', loop: 4, pair: ['testimony_tape_b', 'police_memo'], alt: [['testimony_tape_b', 'empty_trophy_spot']], result: '증언자는 공개되지 않은 사실을 알고 있었다.', why: '트로피가 없어진 것은 그 방에 들어간 사람만 알 수 있다.', hint: '증언자가 무심코 꺼낸 말이 세상에 알려진 적 있는지 확인해 보자.' },
  { id: 'l4_hidden', loop: 4, pair: ['hidden_trophy', 'empty_trophy_spot'], result: '사라진 트로피는 이 집 밖으로 나간 적이 없다.', why: '받침 크기가 선반의 자국과 같다. 누군가 집 안에 숨겼다.', hint: '옷장에서 나온 물건이 원래 있던 자리를 떠올려 보자.' },

  { id: 'l5_voice', loop: 5, pair: ['testimony_tape_true', 'mirror_uncovered'], result: '목소리의 주인과 거울 속 사람은 같다. 나, 지훈이다.', why: '변조가 풀린 목소리도, 긁혀 있던 얼굴도 내 것이다.', hint: '이번에 새로 드러난 목소리와 얼굴을 이어 보자.' },
]);

export const linksOf = (loop) => LINKS.filter((l) => l.loop === loop);

// 회차가 끝날 때 보드에 크게 나오는 결론
export const CONCLUSIONS = Object.freeze({
  1: { title: '서연이 범인처럼 보인다.', note: '증언이 사실이라면.' },
  2: { title: '목격 증언은 불가능하다.', note: '그 자리에서는 아무것도 볼 수 없었다.' },
  3: { title: '서연은 집에 없었다. 증언은 거짓이다.', note: '누군가 서연에게 죄를 뒤집어씌웠다.' },
  4: { title: '증언자는 그 방에 있던 사람이다.', note: '보드 가운데는 아직 비어 있다.' },
  5: { title: '빈자리의 주인은 나였다.', note: '' },
});

const key = (a, b) => [a, b].sort().join('+');

// 그럴듯하지만 틀린 연결에는 이유를 따로 적어 둔다
const NEAR = Object.freeze({
  [key('clock_1010', 'scratched_photo')]: '시계와 사진은 같은 거실에 있지만, 그날 밤 일을 말해 주는 것은 증언이다.',
  [key('empty_trophy_spot', 'testimony_tape')]: '이 녹음에는 트로피 이야기가 나오지 않는다.',
  [key('broken_frame', 'testimony_tape')]: '증언자는 다투는 소리를 들었다고 하지 않았다. 이상하지만, 아직은 이어지지 않는다.',
  [key('broken_frame', 'scratched_photo')]: '둘 다 망가져 있지만 같은 때에 망가졌다는 증거가 없다.',
  [key('sofa_view', 'clock_1010')]: '소파에서 시계는 잘 보인다. 문제는 시각이 아니라 방문이다.',
  [key('sofa_view', 'night_shift_memo')]: '둘 다 증언을 흔들지만 서로를 설명하지는 않는다. 증언과 하나씩 견주어 보자.',
  [key('unsent_letter', 'work_record')]: '편지의 말과 기록이 맞는다. 하지만 먼저 기록이 증언을 뒤집는지 확인해야 한다.',
  [key('unsent_letter', 'testimony_tape')]: '편지는 증언이 틀렸다고 말한다. 말과 말이 부딪칠 때는 기록이 필요하다.',
  [key('dusty_shoes', 'work_record')]: '신발은 그날 이후를, 기록은 그날 밤을 말한다. 시간이 다르다.',
  [key('dusty_shoes', 'testimony_tape')]: '신발의 먼지는 그날보다 훨씬 뒤에 쌓인 것이다.',
  [key('hidden_trophy', 'testimony_tape_b')]: '증언자가 말한 트로피가 맞는 것 같다. 먼저 이 트로피가 어디서 왔는지 확인하자.',
  [key('hidden_trophy', 'police_memo')]: '경찰이 찾지 못한 트로피다. 원래 자리와 맞춰 보면 확실해진다.',
  [key('hidden_trophy', 'broken_frame')]: '액자 옆에 있던 것은 맞다. 받침 자국이 남은 자리를 보자.',
  [key('police_memo', 'testimony_tape')]: '앞부분에는 트로피 이야기가 없다. 뒷부분을 떠올려 보자.',
  [key('police_memo', 'empty_trophy_spot')]: '메모는 빈자리를 알고 있다. 그런데 이 사실을 밖에서 말한 사람이 있다.',
  [key('testimony_tape_true', 'testimony_tape')]: '같은 녹음이다. 목소리의 주인을 보여 줄 다른 단서가 필요하다.',
  [key('testimony_tape_true', 'scratched_photo')]: '긁힌 얼굴이 누구인지 이제는 다른 곳에서 볼 수 있다.',
  [key('mirror_uncovered', 'scratched_photo')]: '긁힌 얼굴이 누구인지는 알았다. 이제 그 사람이 무슨 말을 했는지와 이어 보자.',
});

/* 두 단서를 이었을 때의 판정. 틀려도 잃는 것은 없고, 실패가 쌓일수록 힌트가 자세해진다.
 * 돌려주는 값: { ok, link?, message, hint?, again?, spotlight: [빛낼 단서] } */
export function judge(a, b, { loop, solved = [], misses = 0, found = CLUE_IDS } = {}) {
  if (a === b) return { ok: false, message: '서로 다른 단서 두 개를 이어 보자.', spotlight: [] };
  const want = key(a, b);
  const match = LINKS.find((l) => l.loop <= loop && [l.pair, ...(l.alt || [])].some((p) => key(...p) === want));
  if (match && solved.includes(match.id)) return { ok: false, again: true, link: match, message: `이미 이어 둔 단서다. ${match.result}`, spotlight: [] };
  if (match) return { ok: true, link: match, message: match.why, spotlight: [] };

  const next = linksOf(loop).filter((l) => !solved.includes(l.id));
  const ready = next.find((l) => l.pair.every((id) => found.includes(id))) || next[0];
  const A = CLUES[a], B = CLUES[b];
  let message = NEAR[want];
  if (!message && A.loop < loop && B.loop < loop) message = '이미 살펴본 단서끼리다. 이번에 새로 찾은 단서를 함께 써 보자.';
  if (!message) message = `${josa(A.short, '과', '와')} ${josa(B.short, '은', '는')} 이어도 새로 알 수 있는 것이 없다.`;
  const n = misses + 1;
  return {
    ok: false, message,
    hint: ready && n >= 2 ? ready.hint : null,
    spotlight: !ready ? [] : n >= 5 ? [...ready.pair] : n >= 3 ? [ready.pair[0]] : [],
  };
}

// 받침에 따라 조사를 고른다: josa('사진', '과', '와') → '사진과'
export function josa(word, withFinal, without) {
  const c = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (c >= 0 && c < 11172 && c % 28 ? withFinal : without);
}

/* ------------------------------------------------------------------ 4회차: 기억 장면 순서 */

export const MEMORIES = Object.freeze([
  { id: 'award', title: '노을이 드는 방', text: '도현이 새 트로피를 선반에 올린다. 열린 문틈으로 누군가 보고 있다.' },
  { id: 'memo', title: '해가 진 주방', text: '서연이 냉장고에 메모를 붙이고 불을 끈다. 현관문이 닫힌다.' },
  { id: 'stop', title: '멈춘 시계', text: '10시 10분. 도현의 방 불이 꺼지고, 집 안의 시계가 모두 멈춘다.' },
  { id: 'hide', title: '닫히는 옷장', text: '누군가 겨울옷으로 싼 것을 옷장 깊이 밀어 넣는다. 그리고 전화기를 든다.' },
]);
export const MEMORY_START = Object.freeze(['stop', 'award', 'hide', 'memo']); // 처음 놓인 순서

const ORDER = MEMORIES.map((m) => m.id);
const ORDER_HINTS = [
  ['award', 'memo', '메모에 ‘도현이 상 받은 날’이라고 적혀 있다. 메모보다 상이 먼저다.'],
  ['memo', 'stop', '10시 10분에 서연은 이미 일하고 있었다. 집을 나선 것이 먼저다.'],
  ['stop', 'hide', '옷장에 숨긴 것은 그 방에서 사라진 트로피다. 시계가 멈춘 뒤의 일이다.'],
  ['award', 'stop', '도현이 트로피를 올려놓을 때 창밖에는 아직 노을이 있었다.'],
  ['memo', 'hide', '서연이 집에 있는 동안에는 숨길 것이 없었다.'],
  ['award', 'hide', '트로피를 받아야 숨길 수도 있다.'],
];
export function judgeOrder(order) {
  if (order.every((id, k) => id === ORDER[k])) return { ok: true, message: '저녁부터 밤까지, 한 사람이 모든 장면을 보고 있었다.' };
  const bad = ORDER_HINTS.find(([a, b]) => order.indexOf(a) > order.indexOf(b));
  return { ok: false, message: bad[2], swap: [bad[0], bad[1]], right: order.filter((id, k) => id === ORDER[k]).length };
}

/* ------------------------------------------------------------------ 결말: 거짓 증언 바로잡기 */

// 세 항목. answer 를 고른 뒤 그 근거(proof)를 단서에서 고른다.
export const TESTIMONY = Object.freeze([
  {
    id: 'who', label: '누가', original: '서연이',
    options: [
      { id: 'seoyeon', text: '서연이', reply: '서연은 그 시각에 집에 없었다. 근무 기록이 남아 있다.' },
      { id: 'me', text: '내가', ok: true },
      { id: 'stranger', text: '모르는 사람이', reply: '밖에서 들어온 흔적은 없었다. 더 이상 다른 사람을 만들어 낼 수 없다.' },
    ],
    ask: '그 사람이 나라는 것을 무엇이 말해 주는가?',
    proof: ['testimony_tape_true', 'mirror_uncovered'],
    offer: ['mirror_uncovered', 'dusty_shoes', 'testimony_tape_true', 'hidden_trophy'],
    wrong: { dusty_shoes: '이 신발의 주인은 그날 집에 없던 사람이다.', hidden_trophy: '트로피는 숨긴 사람의 얼굴까지 보여 주지는 않는다. 목소리와 얼굴을 떠올리자.' },
  },
  {
    id: 'when', label: '언제', original: '서연이 집에 있던 밤 10시 10분에',
    options: [
      { id: 'home', text: '서연이 집에 있던 밤 10시 10분에', reply: '메모대로라면 서연은 밤 9시부터 집에 없었다.' },
      { id: 'dawn', text: '모두 잠든 새벽에', reply: '시계는 10시 10분에 멈췄다. 시각까지 바꿀 수는 없다.' },
      { id: 'work', text: '서연이 일하던 밤 10시 10분에', ok: true },
    ],
    ask: '그 시각 서연이 있던 곳을 무엇이 말해 주는가?',
    proof: ['work_record'],
    offer: ['clock_1010', 'work_record', 'night_shift_memo', 'sofa_view'],
    wrong: { clock_1010: '시계는 시각만 말해 준다. 서연이 어디 있었는지 보여 줄 기록이 필요하다.', night_shift_memo: '메모는 일하러 간다는 약속이다. 실제로 그 시각에 있었다는 기록이 필요하다.', sofa_view: '소파에서 본 것은 거짓말을 밝혀 줄 뿐, 서연이 있던 곳은 알려 주지 않는다.' },
  },
  {
    id: 'what', label: '무엇을', original: '도현의 방에서 나오는 것을 봤다',
    options: [
      { id: 'saw', text: '도현의 방에서 나오는 것을 봤다', reply: '소파에서는 방문이 보이지 않는다. 본 적이 없는 일이다.' },
      { id: 'nothing', text: '소파에 앉아 아무것도 하지 않았다', reply: '아무것도 하지 않은 사람은 트로피를 숨기지 않는다.' },
      { id: 'did', text: '도현을 해치고, 서연이 했다고 말했다', ok: true },
    ],
    ask: '그 방에 있었다는 것을 무엇이 말해 주는가?',
    proof: ['hidden_trophy', 'testimony_tape_b'],
    offer: ['sofa_view', 'hidden_trophy', 'unsent_letter', 'testimony_tape_b'],
    wrong: { sofa_view: '이것은 보지 못했다는 증거다. 그 방에 있었다는 증거를 고르자.', unsent_letter: '편지는 서연의 말이다. 이번에는 내가 한 일을 보여 줘야 한다.' },
  },
]);

export const CORRECTED = Object.freeze([
  '밤 10시 10분, 서연은 일터에 있었습니다.',
  '도현을 해친 사람은 저입니다.',
  '서연을 봤다는 말은 거짓말이었습니다.',
]);
