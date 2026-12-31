// 자막, 녹음, 회차 도입부, 목표 문구, 사과 장면, 엔딩 크레딧의 글.
// 줄 형식: { speaker, text, sound? }  speaker 가 '' 이면 혼잣말(이름표 없음).
// 혼잣말에 이름을 붙이지 않는 이유: 5회차 전에는 플레이어가 누구인지 드러나면 안 된다.

export const WITNESS = '익명의 목격자';
export const OFFICER = '조사관';
export const SEOYEON = '서연';
export const ME = '나'; // 5회차에서만 쓴다

const think = (text) => ({ speaker: '', text });
const say = (speaker, text) => ({ speaker, text });

// 자막을 읽을 시간(초). 자막 길이와 녹음 진행이 같은 값을 쓴다.
export const readTime = (text) => Math.min(6.5, 1.35 + text.replace(/\s/g, '').length*0.105);

export const LOOPS = Object.freeze({
  1: {
    name: '첫 번째 밤', theme: '의심', goal: '거실을 살펴본다',
    intro: [think('…거실이다. 불은 켜져 있는데 아무도 없다.'), think('시계가 멈춰 있다. 여기서 무슨 일이 있었는지 알아야 한다.')],
    after: [think('단서는 다 모인 것 같다. 보드 방으로 가서 이어 보자.')],
    outro: [think('서연이… 정말 그랬을까.')],
  },
  2: {
    name: '두 번째 밤', theme: '어긋남', goal: '도현의 방과 주방을 살펴보고, 소파에 앉아 본다',
    intro: [think('다시 거실이다. 분명 보드 앞에 서 있었는데.'), think('복도에서 테이프 뜯기는 소리가 났다. 도현의 방이다.')],
    after: [think('증언과 맞지 않는 것이 너무 많다. 보드에서 확인하자.')],
    outro: [think('볼 수 없는 것을 봤다고 했다.')],
  },
  3: {
    name: '세 번째 밤', theme: '누명', goal: '그날 밤 서연이 어디에 있었는지 찾는다',
    intro: [think('또 10시 10분이다. 집이 조금씩 틀어지고 있다.'), think('서연이 그날 밤 어디에 있었는지 확인해야 한다.')],
    after: [think('서연의 말은 처음부터 끝까지 같았다. 보드로 가자.')],
    outro: [think('그런데 왜 아무도 서연의 말을 듣지 않았을까.')],
  },
  4: {
    name: '네 번째 밤', theme: '증언자', goal: '증언의 뒷부분을 듣고, 사라진 트로피를 찾는다',
    intro: [think('녹음에 아직 듣지 않은 뒷부분이 남아 있다.'), think('잠긴 기억의 방에서 옷장 문이 삐걱거린다.')],
    after: [think('이제 증언한 사람을 찾을 수 있다. 보드로 가자.')],
    outro: [think('보드 한가운데, 누구의 자리일까.')],
  },
  5: {
    name: '마지막 밤', theme: '진실', goal: '목소리의 주인을 찾는다',
    intro: [think('거실이 이렇게 길었나. 벽마다 시계가 걸려 있다.'), think('녹음기에서 누군가 말하고 있다. 이번에는 목소리가 또렷하다.')],
    after: [think('빈자리에 놓을 사진이 생겼다.')],
    outro: [],
  },
});

export const GOALS = Object.freeze({
  board: '추리 보드에서 단서를 잇는다',
  timeline: '기억 장면을 시간 순서로 놓는다',
  photo: '보드의 빈자리를 채운다',
  testimony: '거짓 증언을 바로잡는다',
  exit: '밖으로 나간다',
});

// 잡혀서 같은 회차를 다시 시작할 때
export const CAUGHT = Object.freeze([
  [think('…다시 거실이다. 찾아낸 것들은 아직 손에 남아 있다.')],
  [think('차가운 손이 닿았다고 생각한 순간, 다시 여기였다.')],
  [think('도망쳐도 같은 자리로 돌아온다. 숨을 곳을 먼저 봐 두자.')],
]);

/* ------------------------------------------------------------------ 녹음 */

export const TAPES = Object.freeze({
  a: [
    say(OFFICER, '이름은 적지 않겠습니다. 본 것만 말해 주세요.'),
    say(WITNESS, '그날 밤 저는 거실 소파에 앉아 있었습니다.'),
    say(WITNESS, '10시 10분이었습니다. 시계를 봐서 기억합니다.'),
    say(WITNESS, '서연이 도현의 방에서 나오는 것을 봤습니다.'),
    say(OFFICER, '얼굴을 보셨습니까?'),
    say(WITNESS, '…네. 서연이었습니다.'),
  ],
  b: [
    say(OFFICER, '더 기억나는 것이 있습니까?'),
    say(WITNESS, '방 안이 어두웠고… 선반이 비어 보였습니다.'),
    say(WITNESS, '트로피가 하나 없어졌으니까요.'),
    say(OFFICER, '트로피라고 하셨습니까?'),
    say(WITNESS, '…아닙니다. 잘못 말했습니다.'),
    say(WITNESS, '오늘은 여기까지만 하겠습니다.'),
  ],
  true: [
    say(OFFICER, '이름은 적지 않겠습니다. 본 것만 말해 주세요.'),
    say(WITNESS, '그날 밤 저는 거실 소파에 앉아 있었습니다.'),
    { ...say(WITNESS, '10시 10분이었습니다. 시계를 봐서…'), clearing: true },
    { ...say(ME, '…시계를 봐서 기억합니다.'), clear: true },
    { ...say(ME, '서연이 도현의 방에서 나오는 것을 봤습니다.'), clear: true },
    say(OFFICER, '서연 씨와는 어떤 사이입니까?'),
    { ...say(ME, '…제일 친한 친구입니다.'), clear: true },
  ],
});

export const SOFA_LINES = Object.freeze([
  think('증언자가 앉아 있었다는 자리다.'),
  think('복도 입구는 보인다. 하지만 도현의 방문은 벽에 가려 보이지 않는다.'),
  think('여기서는 누가 나와도 볼 수 없다.'),
]);
export const SOFA_LOOK = think('복도 쪽을 보자.');

/* ------------------------------------------------------------------ 결말 */

export const ENDING = Object.freeze({
  arrive: [say(ME, '현관이다. 문은 아직 잠겨 있다.'), say(ME, '나가기 전에 바로잡아야 할 말이 있다.')],
  corrected: [say(ME, '이게 그날 했어야 하는 말이다.')],
  appear: [say(ME, '…서연아.')],
  silence: [ // 변명을 고르면 서연은 대답하지 않는다. 차례로 돌려 쓴다.
    { quiet: '서연은 아무 말도 하지 않는다.', nudge: '그건 나에 대한 이야기다. 서연에게 할 말이 아니다.' },
    { quiet: '서연이 고개를 돌린다.', nudge: '이유를 대는 동안에는 사과가 되지 않는다.' },
    { quiet: '복도가 조용해진다.', nudge: '내가 한 일을 그대로 말하자.' },
  ],
  rounds: [
    {
      line: '왜 왔어.',
      choices: [
        { text: '무서워서 그랬어. 어쩔 수 없었어.', excuse: true },
        { text: '내가 거짓말했어. 그날 그 방에 있던 건 나야.' },
        { text: '나도 그동안 힘들었어.', excuse: true },
      ],
      reply: ['알아. 처음부터 알고 있었어.'],
    },
    {
      line: '나는 계속 아니라고 했어. 아무도 듣지 않았어.',
      choices: [
        { text: '다들 그렇게 쉽게 믿을 줄은 몰랐어.', excuse: true },
        { text: '도현이가 나를 무시했어. 너도 봤잖아.', excuse: true },
        { text: '네 말을 막은 건 내 거짓말이야. 네 편지에 대답하지 않은 것도 나야.' },
      ],
      reply: ['…한마디면 됐는데.', '그 한마디를 매일 기다렸어.'],
    },
    {
      line: '이제 와서 뭘 바라는데.',
      choices: [
        { text: '용서해 달라고 하지 않을게. 전부 사실대로 말할게. 미안해, 서연아.' },
        { text: '용서해 줘. 우리 제일 친한 친구였잖아.', excuse: true },
        { text: '이제 그만 나를 놔줘.', excuse: true },
      ],
      reply: ['용서한다는 말은 안 할 거야.', '그래도 내가 아니었다는 건, 이제 남겠네.', '문은 열려 있어. 네 발로 나가서 네 입으로 말해.'],
    },
  ],
  leave: [say(ME, '서연이 있던 자리에 아침 공기가 들어온다.')],
  exitHint: [say(ME, '걸어서 나가야 한다.')],
  epilogue: ['그날 아침, 진술서 한 장이 바로잡혔다.', '서연은 그 시각, 그 자리에 없었다.', '오래 멈춰 있던 시계가 10시 11분을 가리킨다.'],
});

export const CREDITS = Object.freeze([
  { head: '나온 사람', lines: ['서연', '도현', '지훈'] },
  { head: '만든 방법', lines: ['모든 공간과 물건, 소리는 코드로 만들었습니다', 'Three.js · Web Audio'] },
  { head: '알림', lines: ['이 이야기는 지어낸 것입니다', '힘든 마음이 든다면 혼자 견디지 마세요', '자살예방 상담전화 109 (24시간)'] },
]);

/* ------------------------------------------------------------------ 메뉴 */

export const NOTICE = Object.freeze({
  title: '시작하기 전에',
  lines: ['이 게임에는 자살과 살인에 관한 이야기, 갑작스러운 공포 연출이 포함되어 있습니다.', '죽음의 순간이나 방법은 보여 주지 않습니다.'],
  help: '힘든 마음이 든다면 자살예방 상담전화 109로 연락할 수 있습니다. 24시간 열려 있습니다.',
});

export const CONTROLS = Object.freeze({
  pc: [['W A S D', '이동'], ['마우스', '둘러보기'], ['Shift', '달리기'], ['C', '앉기'], ['E', '조사 · 숨기'], ['F', '손전등'], ['Tab', '추리 보드'], ['Esc', '일시정지']],
  touch: [['왼쪽 화면', '끌어서 이동'], ['오른쪽 화면', '끌어서 둘러보기'], ['조사', '물건 조사 · 숨기'], ['손전등', '켜기 · 끄기'], ['보드', '추리 보드'], ['멈춤', '일시정지']],
});
