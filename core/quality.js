// 품질 단계와 자동 해상도 조절.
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
  const touch = (nav.maxTouchPoints || 0) > 1 && matchMedia?.('(pointer: coarse)').matches;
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

// 프레임이 밀리면 내부 렌더 해상도를 낮추고, 여유가 생기면 천천히 되돌린다.
export function createResolutionScaler({ targetFps = 50 } = {}) {
  let scale = 1, min = 0.6, avg = 1 / 60, wait = 2;
  return {
    enabled: true,
    get scale() { return scale; },
    get frameTime() { return avg; },
    reset(minScale) { min = minScale; scale = 1; avg = 1 / 60; wait = 2; },
    // 반환값이 true 면 해상도가 바뀌었다는 뜻
    update(dt) {
      if (dt > 0.25) return false; // 탭 전환 등으로 멈춘 프레임은 무시
      avg += (dt - avg) * 0.06;
      wait -= dt;
      if (!this.enabled || wait > 0) return false;
      const budget = 1 / targetFps;
      if (avg > budget * 1.12 && scale > min) {
        scale = Math.max(min, scale - 0.1); wait = 1.2; return true;
      }
      if (avg < budget * 0.88 && scale < 1) {
        scale = Math.min(1, scale + 0.05); wait = 5; return true;
      }
      return false;
    },
  };
}
