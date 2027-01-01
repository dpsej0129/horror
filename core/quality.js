// 품질 단계와 기기별 자동 조절.
// ctx.quality 는 'low' | 'medium' | 'high' 문자열이다. 세부 값은 QUALITY[ctx.quality] 로 읽는다.
// pool: 동시에 켜는 실시간 방 조명의 수. bakedPool: 구운 조명(core/lightbake.js)을 쓸 때의 수

export const QUALITY = Object.freeze({
  low: Object.freeze({
    label: '낮음', maxPixels: 720 * 1280, doorShadowEvery: 3, minScale: 0.6, textureSize: 512, anisotropy: 2,
    msaa: 0, ao: 0, haze: 0, bloomLevels: 3,
    flashShadow: 512, pointShadowSize: 256,
    pool: Object.freeze({ pointShadow: 1, point: 2, spotShadow: 0, spot: 0 }), bakedPool: Object.freeze({ pointShadow: 1, point: 1, spotShadow: 0, spot: 0 }),
    dust: 90, detail: 0,
  }),
  medium: Object.freeze({
    label: '보통', maxPixels: 1080 * 1920, doorShadowEvery: 2, minScale: 0.6, textureSize: 1024, anisotropy: 4,
    msaa: 2, ao: 8, haze: 6, bloomLevels: 4,
    flashShadow: 1024, pointShadowSize: 512,
    pool: Object.freeze({ pointShadow: 1, point: 4, spotShadow: 0, spot: 1 }), bakedPool: Object.freeze({ pointShadow: 1, point: 1, spotShadow: 0, spot: 0 }),
    dust: 220, detail: 1,
  }),
  high: Object.freeze({
    label: '높음', maxPixels: 1440 * 2560, doorShadowEvery: 1, minScale: 0.7, textureSize: 2048, anisotropy: 12,
    msaa: 4, ao: 14, haze: 12, bloomLevels: 5,
    flashShadow: 2048, pointShadowSize: 1024,
    pool: Object.freeze({ pointShadow: 2, point: 5, spotShadow: 1, spot: 1 }), bakedPool: Object.freeze({ pointShadow: 2, point: 1, spotShadow: 0, spot: 0 }),
    dust: 420, detail: 2,
  }),
});

export const QUALITY_LEVELS = Object.freeze(['low', 'medium', 'high']);

export function detectQuality(renderer) {
  const nav = typeof navigator === 'undefined' ? {} : navigator;
  const touch = isTouch();
  const memory = nav.deviceMemory || 8;
  const cores = nav.hardwareConcurrency || 4;
  let gpu = '';
  try {
    const gl = renderer.getContext();
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
  } catch { /* 확인할 수 없으면 아래 기준만 쓴다 */ }
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low';
  if (touch) { // 아이폰은 코어 수를 줄여 알려 주므로 GPU 이름으로 구분한다
    if (/apple/i.test(gpu)) return cores <= 2 ? 'low' : 'medium';
    return memory <= 3 || cores <= 4 ? 'low' : 'medium';
  }
  if (/intel(?!.*arc)|mali|adreno|powervr/i.test(gpu)) return 'medium';
  return memory <= 4 ? 'medium' : 'high';
}

export function resolveQuality(level, renderer) {
  return QUALITY[level] ? level : detectQuality(renderer);
}

// 손가락으로 쓰는 기기(휴대폰, 태블릿). 터치가 되는 노트북은 넣지 않는다
export function isTouch() { return typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 1 && !!globalThis.matchMedia?.('(pointer: coarse)').matches; }

// 기기에 따라 정해 두는 것. 모바일은 30fps 를 목표로 화소를 덜 그리고, 그림자는 손전등 하나만 만든다
export const DEVICE = Object.freeze({
  desktop: Object.freeze({ fps: 60, maxDpr: 2, pointShadow: Infinity }),
  mobile: Object.freeze({ fps: 30, maxDpr: 1.5, pointShadow: 0 }),
});

// 프레임이 밀리면 단계를 하나씩 내린다: 먼저 해상도, 그래도 모자라면 그림자(shadow), 마지막으로 후처리(post).
//
// 화면은 수직동기에 맞춰 나오므로 목표대로 나올 때는 여유가 얼마나 있는지 알 수 없다. 그래서 한동안 안정되면 한 단계 올려 보고,
// 밀리면 바로 되돌린 뒤 다음에 올려 볼 때까지 기다리는 시간을 두 배로 늘린다. 되풀이해 출렁이지 않는다.
// 끝까지 낮췄는데도 빨라지지 않으면 그리는 양 탓이 아니므로(절전으로 30Hz 에 묶인 화면, CPU 가 막힌 기기) 원래 화질로 되돌리고 한동안 그대로 둔다.
const STEP = 0.1, WINDOW = 0.8, FIRST_TRY = 12, LAST_TRY = 300, PROBE = 4, LATE = 1.08;
export function createGovernor({ fps = 60 } = {}) {
  const frames = new Float32Array(120), sorted = new Float32Array(120); // 창 하나의 프레임 시간. 매 프레임 새로 만들지 않는다
  let min = 0.6, level = 0, cuts = 4, n = 0, filled = 0, slow = 0, rest = 2, calm = 0, patience = FIRST_TRY, probing = 0, time = 1/60, lag = 0, first = 0, settled = 60;
  const last = () => cuts + 2, scaleAt = (k) => Math.max(min, 1 - STEP*Math.min(k, cuts));
  function move(to) { to = Math.max(0, Math.min(last(), to)); const moved = to !== level; level = to; n = filled = slow = calm = 0; rest = 0.5; return moved; }
  return {
    enabled: true,
    get fps() { return fps; },
    get level() { return level; }, get scale() { return scaleAt(level); },
    get tier() { return Math.max(0, level - cuts); }, get shadow() { return level <= cuts; }, get post() { return level <= cuts + 1; },
    get frameTime() { return time; }, get patience() { return patience; },
    reset(minScale = min) { min = minScale; cuts = Math.round((1 - min)/STEP); level = 0; n = filled = slow = calm = probing = 0; rest = 2; patience = FIRST_TRY; settled = 60; },
    // 로딩, 회차 전환, 문서 읽기처럼 프레임 시간이 뜻을 갖지 않는 동안 부른다
    hold(seconds = 1) { rest = Math.max(rest, seconds); n = filled = slow = 0; },
    // 프레임마다 부른다. true 면 단계가 바뀌었다는 뜻
    update(dt) {
      if (dt > 0.5 && ++lag < 4) return false; if (dt <= 0.5) lag = 0; // 한 번 멈춘 프레임은 잊는다. 거듭되면 정말 느린 것이다
      if (!this.enabled) return false; if (rest > 0) { rest -= dt; return false; }
      frames[n++] = dt; filled += dt; if (filled < WINDOW && n < frames.length || n < 4) return false;
      // 가장 느린 1/8 은 빼고 평균을 낸다. 문을 열 때처럼 잠깐 튄 것으로 화질을 내리지 않는다
      sorted.set(frames); const list = sorted.subarray(0, n).sort(), keep = Math.max(3, n - (n >> 3)); time = 0; for (let k = 0; k < keep; k++) time += list[k]; time /= keep;
      const span = filled, late = time*fps; n = filled = 0;
      if (late > LATE) {
        calm = 0; if (probing > 0) { probing = 0; patience = Math.min(LAST_TRY, patience*2); return move(level + 1); } // 올려 본 것이 무리였다
        if (++slow < 2 && late < 1.6) return false;
        if (level === last()) { if (time < first*0.93) return false; const moved = move(0); rest = settled; settled = Math.min(1800, settled*4); return moved; }
        if (!level) first = time; return move(level + (late > 1.9 ? 2 : 1));
      }
      slow = 0; if (probing > 0 && (probing -= span) <= 0) probing = 0; // 올린 단계로도 버틴다
      calm += span; if (!level || calm < patience) return false;
      probing = PROBE; return move(level - 1);
    },
  };
}
