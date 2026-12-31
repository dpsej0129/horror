// 반전 점검. 5회차 전에 화면에 나올 수 있는 글을 모두 모아, 플레이어가 증언자라는 사실이 드러나는 표현을 찾는다.
// 미리보기의 "반전 점검" 단추와 자동 시험이 함께 쓴다.
import { CLUES, LINKS, CONCLUSIONS, MEMORIES, ROOM_NAMES, CLUE_IDS, judge, judgeOrder } from '../story/clues.js';
import { LOOPS, GOALS, CAUGHT, TAPES, SOFA_LINES, SOFA_LOOK, NOTICE, CONTROLS } from '../story/dialogue.js';

const strings = (v, path, out) => { if (typeof v === 'string') { if (/[가-힣]/.test(v)) out.push([path, v]); } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) strings(x, `${path}.${k}`, out); return out; };

export function textsBefore5() {
  const out = [];
  strings(ROOM_NAMES, '방 이름', out); strings({ GOALS: { board: GOALS.board, timeline: GOALS.timeline }, CAUGHT, SOFA_LINES, SOFA_LOOK, NOTICE, CONTROLS }, '공통', out);
  for (const id of CLUE_IDS) if (CLUES[id].loop < 5) strings(CLUES[id], `단서.${id}`, out);
  for (const l of LINKS) if (l.loop < 5) strings({ result: l.result, why: l.why, hint: l.hint }, `연결.${l.id}`, out);
  for (let n = 1; n < 5; n++) { strings(CONCLUSIONS[n], `결론.${n}`, out); strings(LOOPS[n], `회차.${n}`, out); }
  strings(MEMORIES, '기억', out); strings({ a: TAPES.a, b: TAPES.b }, '녹음', out);
  // 틀린 연결과 틀린 순서에서 나올 수 있는 모든 안내
  for (let loop = 1; loop < 5; loop++) for (const a of CLUE_IDS) for (const b of CLUE_IDS) if (a < b && CLUES[a].loop <= loop && CLUES[b].loop <= loop) for (const misses of [0, 1, 4]) strings({ m: judge(a, b, { loop, misses }) }, `판정.${loop}`, out);
  const ids = MEMORIES.map((m) => m.id), perm = (r, p = []) => (r.length ? r.flatMap((x) => perm(r.filter((y) => y !== x), [...p, x])) : [p]);
  for (const o of perm(ids)) strings(judgeOrder(o), '순서', out);
  const seen = new Set(); return out.filter(([, t]) => !seen.has(t) && seen.add(t));
}

const RULES = [
  ['세 번째 사람의 이름', /지훈/],
  ['화자가 나로 표시됨', /^나$/],
  ['증언을 내가 했다는 표현', /(^|[^가-힣])(내|나의|제) ?(목소리|증언|거짓말|녹음|진술)/],
  ['내가 한 일이라는 표현', /(내가|나는|제가|저는) ?(그랬|죽|해쳤|해친|숨겼|숨긴|증언|거짓말|신고|말한 적)/],
  ['범인이나 증언자가 나라는 표현', /(범인|증언자|목격자|증언한 사람)[은는이가] ?(나|저|내)([^가-힣]|였|다|야|$)/],
  ['내 방이라는 표현', /(^|[^가-힣])(내|나의|제) ?방/],
  ['죽음의 방법이나 계획', /(목을|뛰어내|손목|약을 (먹|삼)|유서|죽는 방법|죽을 (거|생각)|찔|흉기)/],
];
export function runSpoilerCheck() {
  const texts = textsBefore5(), bad = [];
  for (const [where, text] of texts) for (const [rule, re] of RULES) if (re.test(text)) bad.push({ where, text, rule });
  // 편지는 전체 회차에서 죽음의 방법과 계획을 쓰지 않는다
  return { count: texts.length, bad, texts };
}
