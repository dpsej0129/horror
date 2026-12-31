// 온 집이 함께 쓰는 오래된 종이 벽지. materials.js 가 불러 쓴다.
//
// 텍스처(모두 GPU 에서 굽는다. 이미지 파일은 없다)
//   wallpaper, wallpaperHall, wallpaperBead : 폭 53cm 롤 두 장(1.06m) x 2.4m. 인쇄 무늬와 눌림(엠보싱)
//     색(map), [무늬 양, 거칠기, -, -](orm), [법선 xyz, AO](normal)
//   wallpaperFiber : 24cm. 종이 섬유와 고운 눌림. [법선 xy, 섬유 밝기, AO]. 30cm 앞에서 보이는 결이다
//   wallpaperAge   : 롤 16장(8.48m) x 2.4m. 벽 한 면의 낡은 흔적. 천장이 위, 바닥이 아래다
//     [뜯김, 물 자국, 곰팡이, 바램] 과 [뜯김의 기울기 xy, 들뜸의 기울기 xy]
// 셰이더는 이 값들로 색, 법선, 거칠기, AO 를 한꺼번에 정한다. 얼룩과 찢김이 색에만 남지 않는다.
// 무늬는 uv(m), 낡은 흔적은 벽마다 다른 자리를 읽는 aAge(m) 좌표를 쓴다. 둘 다 실제 치수라 벽 크기가 달라도 늘어나지 않는다.
import * as THREE from 'three';

export const ROLL = 0.53;       // 벽지 한 롤의 폭(m)
const AGE = [ROLL*16, 2.4];     // 낡은 흔적 한 장의 크기(m)
const FIBER = 0.24;             // 섬유 결 한 장의 크기(m)
const GT = 16, GH = 0.8;        // 기울기를 8bit 로 담을 때의 폭
const H = 2.4;

/* ------------------------------------------------------------------ 굽는 셰이더 */

// 인쇄 무늬가 있는 종이. PATTERN 은 잉크의 양(0~1)만 정하고, 잉크 색은 INK 하나로 통일해 셰이더가 다시 지울 수 있다.
const PAPER = (pattern, { base, base2, ink }) => /* glsl */`
${pattern}
vec3 toDisplay(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, 1e-5), vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c)); }
void surface(vec2 uv, vec2 m, inout Surf s){
  float roll = floor(m.x/${ROLL});
  vec2 warp = 0.0016*vec2(fbm(uv, ivec2(5, 9), 2, 60), fbm(uv, ivec2(5, 9), 2, 63)) + 0.0005*vec2(fbm(uv, ivec2(110, 250), 2, 66), fbm(uv, ivec2(110, 250), 2, 69));
  float fine = fbm1(uv, ivec2(106, 240), 3, 1), mott = fbm1(uv, ivec2(14, 32), 4, 15), grit = fbm1(uv, ivec2(260, 590), 2, 31), patchy = fbm1(uv, ivec2(34, 76), 3, 35);
  // 롤러로 찍은 잉크: 고르게 묻지 않아 알갱이가 빠지고, 줄마다 진하기가 다르다
  float ink = pattern(m + warp, roll)*(0.45 + 0.55*smoothstep(0.30, 0.56, grit*0.55 + patchy*0.45))*(0.82 + 0.36*patchy);
  ink = sat(ink);
  vec3 base = mix(${base}, ${base2}, smoothstep(0.30, 0.75, mott))*(0.965 + 0.07*fine);
  s.c = toDisplay(toLinear(base)*mix(vec3(1.0), ${ink}, ink));
  // 눌림: 세로로 긴 잔주름 같은 결. 잉크가 앉은 자리는 조금 더 눌려 있다
  float crepe = ridge(uv + 0.0007*vec2(fbm(uv, ivec2(60, 90), 2, 84), 0.0), ivec2(190, 150), 2, 90);
  s.h = 0.00016*crepe - 0.00009*ink + 0.00030*fbm(uv, ivec2(15, 26), 3, 95);
  s.r = 0.93 + 0.05*fine - 0.06*ink; s.x = ink;
}`;

// 거실과 방: 어긋나게 놓인 네 잎 꽃. 꽃잎마다 끊긴 짧은 획이다
const PATTERN_LIVING = /* glsl */`
float pattern(vec2 m, float roll){
  vec2 cell = vec2(${ROLL}/5.0, 2.4/20.0), q = m/cell, f = fract(q) - 0.5, f2 = fract(q + 0.5) - 0.5;
  bool a0 = dot(f, f) < dot(f2, f2); vec2 p = a0 ? f*cell : f2*cell; ivec2 id = ivec2(floor(a0 ? q : q + 0.5))*2 + (a0 ? 0 : 1);
  vec3 rnd = h3(wrapi(id, ivec2(20, 40)), 41); float r = length(p), a = atan(p.y, p.x);
  float petal = 0.0128 + 0.0040*abs(cos(2.0*a)) - 0.0012*cos(8.0*a);               // 마름모꼴에 가까운 네 잎
  float line = 1.0 - smoothstep(0.0011, 0.0034, abs(r - petal));
  line *= 0.45 + 0.55*smoothstep(0.15, 0.45, abs(sin(4.0*a + rnd.x*0.5)));          // 획이 끊긴 자리
  float inner = (1.0 - smoothstep(0.0004, 0.0020, abs(r - 0.0058 - 0.0012*cos(4.0*a))))*0.55;
  float dot_ = (1.0 - smoothstep(0.0006, 0.0022, r))*0.7, fill = (1.0 - smoothstep(petal - 0.002, petal, r))*0.15;
  float tip = 1.0 - smoothstep(0.0006, 0.0024, length(vec2(abs(abs(p.x) - abs(p.y)) < 1e-6 ? 0.0 : 0.0, 0.0) + vec2(max(abs(p.x), abs(p.y)) - 0.0212, min(abs(p.x), abs(p.y))))); // 네 끝의 점
  return max(max(line, inner), max(max(dot_, fill), tip*0.6))*(0.72 + 0.28*rnd.y);
}`;

// 복도와 현관: 넓은 다마스크 기둥과, 겹줄 사이에 작은 사슬 무늬가 든 좁은 띠가 번갈아 나온다
const PATTERN_HALL = /* glsl */`
float arcs(vec2 p, vec2 c, float r, float w, vec2 cut, float lim){ // cut 방향이 lim 보다 안쪽인 곳은 지운다
  vec2 d = p - c; float ring = abs(length(d) - r) - w;
  return max(ring, lim - dot(normalize(d + 1e-5), cut));
}
float scroll(vec2 p, vec2 c, float r, vec2 cut){ // 끝이 말린 덩굴
  return min(arcs(p, c, r, 0.0085, cut, -0.45), length(p - c - cut*r*0.12) - r*0.34);
}
float damask(vec2 p){ // x: 기둥 중심에서, 두 축 모두 무늬 높이가 1
  p.x = abs(p.x);
  float d = abs(ell(p, vec2(0.0, 0.42), vec2(0.088, 0.135), 0.0)) - 0.0085;                 // 가운데 메달
  d = min(d, ell(p, vec2(0.0, 0.455), vec2(0.024, 0.062), 0.0));                             // 메달 속 꽃심
  d = min(d, ell(p, vec2(0.038, 0.425), vec2(0.013, 0.050), 0.45));
  d = min(d, ell(p, vec2(0.0, 0.352), vec2(0.016, 0.030), 0.0));
  d = min(d, ell(p, vec2(0.118, 0.425), vec2(0.014, 0.050), -0.35));                          // 메달 옆 잎
  d = min(d, ell(p, vec2(0.224, 0.560), vec2(0.012, 0.042), 0.70));
  d = min(d, ell(p, vec2(0.214, 0.300), vec2(0.012, 0.042), -0.70));
  d = min(d, ell(p, vec2(0.172, 0.660), vec2(0.011, 0.038), -0.45));
  d = min(d, ell(p, vec2(0.110, 0.655), vec2(0.012, 0.040), 0.50));
  d = min(d, ell(p, vec2(0.182, 0.200), vec2(0.011, 0.038), 0.45));
  d = min(d, ell(p, vec2(0.105, 0.170), vec2(0.012, 0.040), -0.55));
  d = min(d, ell(p, vec2(0.0, 0.625), vec2(0.020, 0.062), 0.0));                             // 위 깃
  d = min(d, ell(p, vec2(0.046, 0.603), vec2(0.015, 0.052), 0.55));
  d = min(d, ell(p, vec2(0.088, 0.568), vec2(0.013, 0.042), 1.0));
  d = min(d, scroll(p, vec2(0.150, 0.500), 0.046, normalize(vec2(0.5, 0.86))));              // 옆 덩굴
  d = min(d, scroll(p, vec2(0.140, 0.350), 0.052, normalize(vec2(0.8, -0.6))));
  d = min(d, ell(p, vec2(0.196, 0.428), vec2(0.012, 0.040), 0.25));
  d = min(d, ell(p, vec2(0.0, 0.243), vec2(0.018, 0.048), 0.0));                             // 아래 깃
  d = min(d, ell(p, vec2(0.050, 0.255), vec2(0.014, 0.050), -0.80));
  d = min(d, ell(p, vec2(0.0, 0.900), vec2(0.026, 0.078), 0.0));                             // 사이의 백합
  d = min(d, ell(p, vec2(0.060, 0.905), vec2(0.018, 0.070), 0.60));
  d = min(d, ell(p, vec2(0.052, 0.812), vec2(0.015, 0.056), -0.70));
  d = min(d, ell(p, vec2(0.0, 0.790), vec2(0.014, 0.046), 0.0));
  d = min(d, scroll(p, vec2(0.136, 0.880), 0.044, normalize(vec2(0.2, -0.98))));
  d = min(d, scroll(p, vec2(0.118, 0.750), 0.036, normalize(vec2(-0.3, 0.95))));
  d = min(d, max(p.x - 0.0050, abs(p.y - 0.715) - 0.035));                       // 잇는 줄기
  d = min(d, max(p.x - 0.0050, abs(abs(p.y - 0.115) - 0.040) - 0.022));
  return d;
}
float pattern(vec2 m, float roll){
  float W = ${ROLL}/4.0, H = 2.4/16.0;
  float col = floor(m.x/W), x = (fract(m.x/W) - 0.5)*W;        // 0: 넓은 기둥의 가운데
  float y = fract(m.y/H + mod(col, 2.0)*0.5);
  float d = damask(vec2(x/H*0.80, y)), a = 1.0 - smoothstep(-0.005, 0.009, d);
  a *= 0.70 + 0.30*smoothstep(0.02, 0.10, abs(x/H));            // 메달 속은 조금 옅다
  float bx = W*0.5 - abs(x);                                    // 좁은 띠 가운데에서의 거리
  float lines = max(band(bx, 0.0170, 0.0026), band(bx, 0.0130, 0.0015)*0.7);
  float cy = (fract(m.y/H*3.0) - 0.5)*H/3.0, loz = abs(bx/0.0055) + abs(cy/0.0100) - 1.0;
  float chain = max(band(loz, 0.0, 0.22), 1.0 - smoothstep(0.0008, 0.0022, length(vec2(bx, cy))));
  chain = max(chain, 1.0 - smoothstep(0.0010, 0.0024, length(vec2(bx, abs(cy) - H/6.0*0.72))));
  float leaf = 1.0 - smoothstep(-0.0004, 0.0008, ell(vec2(bx, abs(cy)), vec2(0.0048, 0.0145), vec2(0.0015, 0.0048), 0.7));
  float inBand = step(bx, 0.0120), halo = (1.0 - smoothstep(0.0, 0.050, d))*0.12*(1.0 - inBand);
  return max(max(max(a, lines), max(chain, leaf)*0.85*inBand)*0.95, max(halo, inBand*0.15));
}`;

// 도현의 방: 가는 세로줄과 그 사이에 줄지어 선 작은 꽃
const PATTERN_BEAD = /* glsl */`
float pattern(vec2 m, float roll){
  float W = ${ROLL}/8.0, H = 2.4/28.0, col = floor(m.x/W), x = (fract(m.x/W) - 0.5)*W, cy = (fract(m.y/H + mod(col, 2.0)*0.5) - 0.5)*H;
  vec2 p = vec2(x, cy); float r = length(p), a = atan(p.y, p.x);
  float flower = 1.0 - smoothstep(-0.0012, 0.0012, r - 0.0052 - 0.0034*cos(4.0*a));
  float core = 1.0 - smoothstep(0.0006, 0.0018, r), ring = 1.0 - smoothstep(0.0004, 0.0018, abs(r - 0.0125 - 0.0020*cos(4.0*a)));
  float stem = (1.0 - smoothstep(0.0004, 0.0014, abs(x)))*smoothstep(0.013, 0.016, abs(cy));
  vec2 lp = vec2(abs(x), abs(cy)); float leaf = 1.0 - smoothstep(-0.0008, 0.0008, ell(lp, vec2(0.0058, 0.0260), vec2(0.0018, 0.0052), 0.7));
  float line = max(band(W*0.5 - abs(x), 0.0, 0.0016), band(W*0.5 - abs(x), 0.0058, 0.0012)*0.5);
  return max(max(flower*0.62 + core*0.3, ring*0.5), max(max(stem*0.55, leaf*0.7), line*0.60));
}`;

// 종이 섬유와 고운 눌림. 색은 밝기 하나만 쓴다
const FIBERS = /* glsl */`
float strands(vec2 uv, ivec2 n, int s){ // 구부러진 가는 섬유
  vec2 q = uv + 0.030*vec2(fbm(uv, ivec2(5), 2, s + 50), fbm(uv, ivec2(5), 2, s + 60));
  return smoothstep(0.86, 0.985, 1.0 - abs(gn(q*vec2(n), n, s)))*smoothstep(0.35, 0.65, fbm1(uv, ivec2(9), 2, s + 70));
}
void surface(vec2 uv, vec2 m, inout Surf s){
  float f = max(strands(uv, ivec2(20, 70), 1), max(strands(uv, ivec2(74, 18), 2), max(strands(uv, ivec2(46, 40), 3), strands(uv, ivec2(34, 90), 4)*0.8)));
  vec2 w = uv + 0.0016*vec2(fbm(uv, ivec2(18), 2, 20), fbm(uv, ivec2(18), 2, 24));
  float press = 0.5 + 0.5*sin(w.x*6.2831853*150.0), cross_ = 0.5 + 0.5*sin(w.y*6.2831853*112.0);        // 1.6mm x 2.1mm 천 결 눌림
  float weave = press*cross_*(0.35 + 0.95*fbm1(uv, ivec2(14), 3, 30)), pulp = fbm1(uv, ivec2(90), 3, 36), clump = fbm1(uv, ivec2(22), 3, 40);
  float dark = strands(uv + 0.37, ivec2(60, 30), 5);
  s.c = vec3(sat(0.50 + 0.60*(pulp - 0.5) + 0.07*(clump - 0.5) + 0.26*f - 0.20*dark + 0.16*(weave - 0.4)));
  s.h = 0.000065*weave + 0.000040*f + 0.000050*pulp + 0.00008*clump;
}`;

// 벽 한 면의 낡은 흔적. y 0 은 바닥, 2.4 는 천장
const AGEING = /* glsl */`
vec2 fields(vec2 uv, vec2 m, out vec4 A){
  vec2 q = uv + vec2(0.0045, 0.016)*vec2(fbm(uv, ivec2(48, 14), 3, 11), fbm(uv, ivec2(48, 14), 3, 17));
  // 뜯김: 세로로 길게, 이음매와 천장·바닥 가까이에서 먼저
  float sd = abs(fract(m.x/${ROLL} + 0.5) - 0.5)*${ROLL}, seam = exp(-sd/0.045)*fbm1(vec2(floor(m.x/${ROLL} + 0.5)/16.0 + 0.011, uv.y), ivec2(16, 6), 3, 23);
  float t = fbm1(q, ivec2(17, 4), 5, 5)*0.80 + ridge(q, ivec2(44, 9), 3, 29)*0.16;
  t += 0.21*seam + 0.15*smoothstep(1.60, 2.40, m.y) + 0.10*smoothstep(0.55, 0.0, m.y) - 0.03;
  // 물 자국: 천장에서 구름처럼 번진 것과 줄지어 흘러내린 것. 같은 값의 줄이 마른 테두리가 된다
  float depth = 2.4 - m.y, cloud = fbm1(q, ivec2(15, 5), 4, 41), wob = fbm(uv, ivec2(150, 9), 2, 47);
  float sway = uv.x + 0.0026*fbm(uv, ivec2(34, 7), 3, 51), run1 = fbm1(vec2(sway, 0.2), ivec2(58, 1), 4, 53), reach = fbm1(vec2(uv.x, 0.6), ivec2(13, 1), 3, 59);
  float w1 = cloud*0.95 + 0.34 - depth*0.62, w2 = 0.02 + 1.22*run1 + 0.60*(reach - 0.5) - depth*(0.22 + 0.30*fbm1(vec2(uv.x, 0.3), ivec2(40, 1), 2, 67)) + 0.10*(cloud - 0.5);
  float pool = fbm1(q + 0.31, ivec2(20, 6), 4, 71) - 0.16;                       // 벽 가운데의 묵은 얼룩
  float w = max(max(w1, w2), pool) + 0.05*wob;
  // 곰팡이: 바닥에서 들쭉날쭉 타고 오르고, 구석진 자리에 무리 지어 앉는다
  float climb = 0.07 + 0.62*pow(fbm1(vec2(uv.x, 0.1), ivec2(24, 1), 4, 83), 1.7) + 0.22*pow(fbm1(vec2(uv.x, 0.7), ivec2(120, 1), 3, 89), 2.0);
  float mo = 1.0 - m.y/max(climb, 0.02)*0.5, colony = fbm1(q + 0.17, ivec2(26, 8), 5, 97)*1.02 - 0.12 + 0.10*smoothstep(1.9, 2.4, m.y);
  mo = max(mo, colony) + 0.40*fbm(uv, ivec2(210, 26), 2, 101) + 0.20*fbm(uv, ivec2(420, 120), 1, 104);
  float fadeF = fbm1(q, ivec2(21, 7), 5, 107);
  A = vec4(t, w*0.62, mo*0.72, fadeF);
  // 들뜸: 풀이 떨어져 완만하게 운 자리, 가는 주름, 젖었던 곳의 잔물결, 작은 공기 방울
  float crease = smoothstep(0.952, 1.0, 1.0 - abs(gn((uv + vec2(0.012, 0.02)*vec2(fbm(uv, ivec2(20, 7), 2, 113), 0.0))*vec2(18, 9), ivec2(18, 9), 109)))*smoothstep(0.50, 0.70, fbm1(uv, ivec2(12, 5), 2, 119));
  vec3 vo = voro(uv + vec2(0.003, 0.010)*fbm(uv, ivec2(60, 18), 2, 121), ivec2(64, 18), 127); float bub = smoothstep(0.42, 0.05, vo.x)*step(0.80, vo.z);
  float hh = 0.0072*fbm(uv, ivec2(18, 6), 3, 131) + 0.0006*crease + 0.0010*bub + 0.0010*smoothstep(0.55, 0.80, w)*fbm(uv, ivec2(230, 14), 2, 137);
  return vec2(t, hh);
}`;

/* ------------------------------------------------------------------ 재질 정의 (materials.js 의 DEFS 에 합친다) */

// 잉크가 앉은 자리에 곱하는 색(선형)
const INK = { wallpaper: [0.62, 0.395, 0.19], wallpaperHall: [0.47, 0.250, 0.075], wallpaperBead: [0.52, 0.38, 0.22] };
const vec = (a) => `vec3(${a.map((v) => v.toFixed(4)).join(', ')})`;
const print = (name, pattern, base, base2) => PAPER(pattern, { base: vec(base), base2: vec(base2), ink: vec(INK[name]) });

export const WALLPAPER_DEFS = {
  wallpaper: { desc: '바랜 꽃무늬 벽지 (거실, 방). 이음매 53cm', size: [ROLL*2, H], res: 1, tall: 2, max: 1536, normal: 1, print: true, glsl: print('wallpaper', PATTERN_LIVING, [0.735, 0.722, 0.650], [0.690, 0.672, 0.590]) },
  wallpaperHall: { desc: '줄무늬 다마스크 벽지 (복도, 현관). 이음매 53cm', size: [ROLL*2, H], res: 1, tall: 2, max: 1536, normal: 1, seed: 4, print: true, glsl: print('wallpaperHall', PATTERN_HALL, [0.725, 0.700, 0.605], [0.675, 0.645, 0.540]) },
  wallpaperBead: { desc: '가는 줄과 작은 꽃 벽지 (도현의 방). 이음매 53cm', size: [ROLL*2, H], res: 1, tall: 2, max: 1536, normal: 1, seed: 7, print: true, glsl: print('wallpaperBead', PATTERN_BEAD, [0.745, 0.728, 0.665], [0.700, 0.680, 0.605]) },
};
export const WALLPAPER_LAYERS = {
  wallpaperFiber: { size: [FIBER, FIBER], res: 0.75, min: 512, max: 1024, aniso: 4, normal: 1, glsl: FIBERS },
  wallpaperAge: { size: AGE, res: 1.5, tall: 0.5, min: 1024, max: 3072, aniso: 2, normal: 1, age: true, glsl: AGEING },
};

// 굽기 두 번째 단계: 섬유는 [기울기, 밝기, AO] 한 장으로, 낡은 흔적은 값과 기울기 두 장으로 정리한다.
export const FIBER_FRAG = /* glsl */`
  o = vec4(normalize(vec3(-g, 1.0)).xy*0.5 + 0.5, pow(texelFetch(tA, p, 0).r, 1.0/2.2), ao);`;
export const AGE_MAIN = /* glsl */`
void main(){
  vec4 A; vec2 r = fields(vUv, vUv*uSize, A);
  vec2 t = floor(clamp(r.x*0.8, 0.0, 1.0)*65535.0 + 0.5)*vec2(1.0/256.0, 1.0), k = floor(clamp(r.y/0.02 + 0.5, 0.0, 1.0)*65535.0 + 0.5)*vec2(1.0/256.0, 1.0);
  oColor = clamp(A, 0.0, 1.0);
  oOrm = vec4(floor(t.x), mod(t.y, 256.0), floor(k.x), mod(k.y, 256.0))/255.0;
}`;
export const AGE_FRAG = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
layout(location = 0) out vec4 o0; layout(location = 1) out vec4 o1;
uniform sampler2D tA, tB; uniform vec2 uSize;
vec2 at(ivec2 p, ivec2 n){ vec4 v = floor(texelFetch(tB, ((p % n) + n) % n, 0)*255.0 + 0.5); return vec2((v.x*256.0 + v.y)/65535.0/0.8, ((v.z*256.0 + v.w)/65535.0 - 0.5)*0.02); }
void main(){
  ivec2 n = textureSize(tA, 0), p = ivec2(gl_FragCoord.xy); vec2 px = uSize/vec2(n); int y0 = max(p.y - 1, 0), y1 = min(p.y + 1, n.y - 1);
  vec2 gx = (at(p + ivec2(1, 0), n) - at(p - ivec2(1, 0), n))/(2.0*px.x), gy = (at(ivec2(p.x, y1), n) - at(ivec2(p.x, y0), n))/(float(y1 - y0)*px.y);
  o0 = texelFetch(tA, p, 0);
  o1 = clamp(vec4(gx.x/${GT.toFixed(1)}, gy.x/${GT.toFixed(1)}, gx.y/${GH.toFixed(1)}, gy.y/${GH.toFixed(1)}) + 0.5, 0.0, 1.0);
}`;

/* ------------------------------------------------------------------ 벽에 그리는 셰이더 */

const PARS = /* glsl */`
varying vec2 vWu, vWa; varying vec4 vRip, vRipK; varying float vHand;
uniform sampler2D uAgeA, uAgeB, uFiber, uWNoise;
uniform vec4 uWear;    // x 뜯김, y 물 자국, z 곰팡이, w 때
uniform vec4 uSheet;   // x 남은 무늬, y 이음매 벌어짐, z 요철, w 속지만 남는 비율
uniform float uSkin;   // 인쇄된 겉지만 얇게 벗겨진 자리의 양
uniform float uRuin;   // 회차에 따라 0~1. 큰 찢김이 언제 벌어지는지 정한다
uniform vec3 uInk, uPlaster, uBack, uStain, uTone;
vec3 wNg; vec2 wG; float wAO, wRough, wSheen; // wNg: 요철을 넣기 전의 벽 방향. 색을 정하면서 구한 기울기, 그늘, 거칠기, 물 자국의 윤기
#define wsat(x) clamp(x, 0.0, 1.0)`;

const COLOR = /* glsl */`{
  vec2 wu = vWu, wa = vWa; float px = max(max(fwidth(wu.x), fwidth(wu.y)), 1e-5), aa = px*0.7;
  const vec2 AS = vec2(${(1/AGE[0]).toFixed(6)}, ${(1/AGE[1]).toFixed(6)}); vec2 a1 = wa*AS; vec4 A, B;
#ifndef WALL_LONG
  A = texture2D(uAgeA, a1); B = texture2D(uAgeB, a1) - 0.5;
#else
  { // 흔적 한 장(8.48m)보다 긴 벽: 같은 얼룩이 다시 나오지 않게, 크기가 다르고 좌우가 뒤집힌 자리와 번갈아 쓴다. 섞이는 곳에서만 둘 다 읽는다
    float k = smoothstep(0.42, 0.58, texture2D(uWNoise, vec2(wa.x*0.061, 0.37)).r); vec2 a2 = vec2(3.71 - wa.x*0.83, wa.y)*AS, gx = dFdx(a1), gy = dFdy(a1); const vec2 F = vec2(-0.83, 1.0);
    if (k < 0.999) { A = textureGrad(uAgeA, a1, gx, gy); B = textureGrad(uAgeB, a1, gx, gy) - 0.5; }
    if (k > 0.001) { vec4 A2 = textureGrad(uAgeA, a2, gx*F, gy*F), B2 = textureGrad(uAgeB, a2, gx*F, gy*F) - 0.5; B2.xz *= -0.83; if (k < 0.999) { A = mix(A, A2, k); B = mix(B, B2, k); } else { A = A2; B = B2; } }
  }
#endif
  B.xz *= sign(dFdx(wa.x)*dFdx(wu.x) + dFdy(wa.x)*dFdy(wu.x));                             // 좌우를 뒤집어 읽는 벽은 기울기도 뒤집는다
  vec4 n1 = texture2D(uWNoise, wa*vec2(5.3, 4.1)), n2 = texture2D(uWNoise, wa*vec2(0.93, 0.71) + 0.37), fb = texture2D(uFiber, wu*${(1/FIBER).toFixed(5)}), st = texture2D(uWNoise, vec2(wa.x*3.9 + 0.2, wa.y*0.21 + 0.2)); // st: 세로로 길게 쓸린 결
  vec4 orm = texture2D(roughnessMap, vRoughnessMapUv), nm = texture2D(normalMap, vNormalMapUv);
  vec2 fg = (fb.xy - 0.5)*2.0, gT = B.xy*${GT.toFixed(1)}, gH = B.zw*${GH.toFixed(1)};
  vec2 gPaper = -(nm.xy*2.0 - 1.0)/max(nm.z*2.0 - 1.0, 0.3)*vec2(1.0) - fg;
  float ink = orm.r;

  /* 종이: 바랜 무늬와 누렇게 뜬 색 */
  float cloud = (A.a - 0.5)*1.7 + (n2.b - 0.5)*0.6;
  float keep = wsat(uSheet.x + cloud*min(uSheet.x*0.9, 0.50));
  vec3 c = diffuseColor.rgb/mix(vec3(1.0), uInk, ink)*mix(vec3(1.0), uInk, ink*keep);
  c *= 0.74 + 0.52*fb.z;                                                                  // 섬유
  c *= mix(uTone, vec3(1.06, 1.05, 1.03), smoothstep(-0.75, 0.60, cloud*0.90 + (st.g - 0.5)*0.30 + (n2.r - 0.5)*0.22)); // 멀리서 보이는 고르지 않은 바랜 자리
  c *= 0.90 + 0.20*st.r;                 // 세로로 쓸린 결
  float nick = smoothstep(0.755, 0.80, n1.a*0.55 + n2.r*0.15 + n1.r*0.15 + fb.z*0.15)*smoothstep(0.52, 0.66, n2.g); c *= 1.0 - 0.55*nick*wsat(uWear.w); // 자잘한 흠집
  float fox = smoothstep(0.66, 0.80, n1.a*0.55 + n2.g*0.45); c *= mix(vec3(1.0), vec3(0.66, 0.50, 0.31), fox*0.11*wsat(uWear.w*1.6));
  wRough = orm.g; wSheen = 0.0; wAO = nm.a*mix(1.0, fb.a, 0.8); float flat_ = 1.0;

#ifndef WALL_FLAP
  /* 겉지만 얇게 벗겨진 자리: 색은 조금만 다르고, 얇은 턱이 가장자리에 그늘과 빛을 만든다 */
  float skin = 0.0; vec2 gSkin = vec2(0.0);
  if (uSkin > 0.0) {
    vec4 n3 = texture2D(uWNoise, wa*vec2(1.90, 0.66) + vec2(0.21, 0.55)); float sf = A.a*0.20 + A.r*0.18 + n3.g*0.36 + n3.r*0.12 + n1.r*0.12 + n1.a*0.02 + (fb.z - 0.5)*0.008; vec2 du = dFdx(wu), dv = dFdy(wu); float dx = dFdx(sf), dy = dFdy(sf), det = du.x*dv.y - du.y*dv.x;
    vec2 gs = vec2(dx*dv.y - dy*du.y, dy*du.x - dx*dv.x)/(abs(det) < 1e-12 ? 1e-12 : det); float gl = max(length(gs), 0.55), ds = (sf - mix(0.68, 0.45, uSkin))/gl; vec2 sd_ = gs/gl;
    skin = smoothstep(-aa, aa, ds); float rimS = exp(-abs(ds)/(0.0006 + px*0.50))*min(1.0, 0.0026/px)*smoothstep(0.42, 0.72, n1.b*0.7 + n2.a*0.5), topS = wsat(0.30 - 0.80*sd_.y + 0.35*sd_.x), under = exp(-max(ds, 0.0)/0.0035)*skin*wsat(0.55 - 0.65*sd_.y)*min(1.0, 0.006/px);
    float bare = 0.35 + 0.65*smoothstep(0.35, 0.60, n2.a); // 자리마다 벗겨진 깊이가 다르다
    c = mix(c, diffuseColor.rgb*mix(vec3(1.0), uInk, ink*keep*0.35)*vec3(0.98, 0.93, 0.84)*(0.70 + 0.45*fb.z)*mix(1.02, 0.84, bare), skin*0.55); c *= 1.0 - (0.62*topS - 0.10*(1.0 - topS))*rimS - 0.24*under; wAO *= 1.0 - 0.25*under - 0.2*rimS*topS;
    gSkin = sd_*rimS*0.42; flat_ = 1.0 - 0.35*skin;
  }
#endif

  /* 물 자국: 안은 누렇고 마른 테두리가 짙다. 풀이 굳어 살짝 매끈하다 */
  float wv = A.g + (n1.g - 0.5)*0.035 + (n1.b - 0.5)*0.015, wt = mix(0.86, 0.34, uWear.y), wet = smoothstep(wt, wt + 0.030, wv);
  float rim = exp(-abs(wv - wt - 0.010)/0.007)*(0.35 + 0.9*n2.a) + 0.65*exp(-abs(wv - wt - 0.075)/0.009)*n2.r + 0.45*exp(-abs(wv - wt - 0.150)/0.010)*n2.g;
  c *= mix(vec3(1.0), uStain, wet*(0.30 + 0.55*smoothstep(wt, wt + 0.25, wv))); c *= mix(vec3(1.0), uStain*uStain*0.86, wsat(rim)*0.72);
  wRough = mix(wRough, 0.70, wet*0.75); wRough = mix(wRough, 0.95, wsat(rim)*0.6); wSheen = wet*(1.0 - 0.6*wsat(rim));

  /* 때: 바닥과 천장 가까이의 먼지, 세로로 번진 줄, 손이 자주 닿은 자리 */
  float lowD = exp(-wa.y/0.30), topD = exp(-(2.4 - wa.y)/0.22), streak = st.b;
  c *= mix(vec3(1.0), vec3(0.50, 0.43, 0.32), wsat((lowD*0.85 + topD*0.60)*(0.45 + n2.r*0.9)*uWear.w));
  c *= mix(vec3(1.0), vec3(0.62, 0.56, 0.45), smoothstep(0.52, 0.80, streak + cloud*0.12)*uWear.w*0.62);
#ifndef WALL_FLAP
  float hand = wsat(vHand*(0.35 + 1.1*smoothstep(0.30, 0.66, n1.r*0.45 + n2.a*0.55)));
  c *= mix(vec3(1.0), vec3(0.50, 0.415, 0.295), hand*0.80); wRough = mix(wRough, 0.76, hand*0.7); flat_ *= 1.0 - 0.6*hand; wSheen = max(wSheen, hand*0.3);
#endif

  /* 곰팡이: 옅게 번진 자리 위에 검푸른 점이 모인다. 보풀이 일어 빛을 먹는다 */
  float mv = A.b + (n1.r - 0.5)*0.16 + (n1.b - 0.5)*0.10, mt = mix(1.02, 0.42, uWear.z);
  float haze_ = smoothstep(mt - 0.20, mt + 0.06, mv), mold = smoothstep(mt - 0.01, mt + 0.13, mv + (fb.z - 0.5)*0.10);
  c *= mix(vec3(1.0), vec3(0.52, 0.55, 0.43), haze_*0.80); c = mix(c, vec3(0.0170, 0.0195, 0.0135)*(0.5 + n1.a), mold*0.86);
  wRough = mix(wRough, 1.0, haze_); wSheen *= 1.0 - haze_; wAO *= 1.0 - 0.35*mold;

  wG = gPaper*flat_*uSheet.z*(1.0 + mold*0.9) + gH*uSheet.z*(1.0 + 0.8*wet);

#ifdef WALL_FLAP
  if (!gl_FrontFacing) { // 말려 올라간 종이의 뒷면: 인쇄가 없는 누런 속지와 풀 자국
    c = uBack*(0.50 + 0.42*fb.z)*(0.58 + 0.50*n2.g)*(0.72 + 0.40*n1.r)*mix(vec3(1.0), vec3(0.66, 0.53, 0.36), smoothstep(0.34, 0.66, n1.g*0.5 + n2.b*0.5)*0.75); wRough = 0.97; wSheen = 0.0; wG = -fg*1.6;
  }
#else
  /* 뜯긴 곳까지의 거리 d(m). 0 보다 크면 벽지가 없다 */
  float jag = (n2.a - 0.5)*0.022 + (n1.r - 0.5)*0.022 + (n1.b - 0.5)*0.010 + (fb.z - 0.5)*0.005, gLen = max(length(gT), 0.8);
  float d = clamp((A.r - mix(1.02, 0.545, uWear.x))/gLen, -0.08, 0.30) + jag; vec2 td = gT/gLen; float lift = 0.25 + 1.0*n2.b;
  if (vRip.z > 0.0 && uRuin >= vRipK.z - 0.001 && vRipK.y > 1.5) { // 조각 없이 뜯겨 나간 자리
    vec2 e = vRip.xy/vRip.zw; float le = max(length(e), 1e-3), dr = (1.0 - le)*min(vRip.z, vRip.w)*1.4 + (n2.r - 0.5)*vRip.z*1.5 + (n1.g - 0.5)*vRip.z*0.7 + jag; if (dr > d) { d = dr; td = -e/le; lift = 0.8; }
  } else if (vRip.z > 0.0 && uRuin >= vRipK.z - 0.001 && abs(vRipK.y) < 0.5) { // 이음매를 따라 세로로 벌어진 자리. 가운데가 넓고 위아래로 좁아진다
    float sg = sign(vRipK.y), xl = vRip.x*sg + vRip.z, t = vRip.y/vRip.w, full = 2.0*vRip.z*pow(max(1.0 - t*t, 0.0), 0.6)*(0.72 + 0.5*n1.r) - 0.002, dr = min(full - xl, xl + 0.0015);
    if (dr > d) { d = dr; td = vec2(full - xl < xl ? -sg : sg, 0.0); lift = 0.9; }
  } else if (vRip.z > 0.0 && uRuin >= vRipK.z - 0.001) { // 3D 종이 조각이 떨어져 나온 큰 찢김
    float h = clamp(0.5 - vRipK.y*vRip.y/(2.0*vRip.w), 0.0, 1.0);                          // 0 은 종이가 아직 붙어 있는 쪽
    float sg = sign(vRip.x); vec4 r1 = textureLod(uWNoise, vec2(vRip.y*0.83 + sg*0.31 + vRip.z*7.0, sg*0.23 + vRip.w), 0.0), r2 = textureLod(uWNoise, vec2(vRip.x*1.7 + vRip.w*3.0, 0.61), 0.0);
    float ex = vRip.z*mix(vRipK.x, 1.0, h)*(0.62 + 0.76*r1.r) - abs(vRip.x) + jag*1.2, ey = vRip.w - abs(vRip.y) - (h > 0.5 ? vRip.w*0.42*r2.g : 0.0) + jag*step(0.15, h)*1.2, dr = min(ex, ey);
    if (dr > d) { d = dr; td = ex < ey ? vec2(-sign(vRip.x), 0.0) : vec2(0.0, -sign(vRip.y)); lift = 0.9; }
  }
  /* 이음매: 53cm 마다. 구간에 따라 들뜨고 벌어진다 */
  float sid = floor(wu.x/${ROLL} + 0.5), sy = wa.y + floor(wa.x/${AGE[0].toFixed(3)})*0.7;
  vec4 s1 = textureLod(uWNoise, vec2(sid*0.3719 + 0.11, sy*0.47), 0.0), s2 = textureLod(uWNoise, vec2(sid*0.2113 + 0.53, sy*2.3), 0.0);
  float sd = wu.x - sid*${ROLL} + (s1.a - 0.5)*0.004 + (s2.g - 0.5)*0.0022, asd = abs(sd), side = fract(sin(sid*12.99)*43758.5) > 0.5 ? 1.0 : -1.0;
  float open_ = smoothstep(0.66 - 0.30*uSheet.y, 0.92 - 0.34*uSheet.y, s1.g*0.80 + s2.r*0.26)*step(0.001, uSheet.y);
  float gap = open_*open_*(0.0008 + 0.0060*s2.b)*uSheet.y - 0.0006, near_ = sign(sd)*side > 0.0 ? 1.0 : 0.35;
  gap *= min(1.0, 0.0030/px); if (gap - asd > d) { d = gap - asd; td = vec2(-sign(sd), 0.0); lift = 0.5 + open_; }
  float curl = open_*exp(-max(asd - gap, 0.0)/0.011)*near_;
  float far_ = min(1.0, 0.0017/px), line = (1.0 - smoothstep(0.0, 0.0010 + px*1.5, asd))*far_, lap = sd*side; // lap > 0 쪽 종이가 위로 겹쳐 있다
  float worn = smoothstep(0.30, 0.62, s2.r*0.55 + s1.r*0.45), edge = exp(-abs(lap - 0.0014)/(0.0008 + px*0.5))*far_*worn, under_ = exp(-max(-lap, 0.0)/0.0035)*step(lap, 0.0)*min(1.0, 0.005/px);
  c *= 1.0 - (0.30 + 0.62*worn)*line; c *= 1.0 + 0.10*edge*(0.3 + s2.b) - (0.12 + 0.20*open_)*under_; wAO *= 1.0 - 0.4*line - 0.25*under_;
  wG.x += -side*exp(-abs(lap - 0.0008)/0.0012)*0.30*min(1.0, 0.003/px);
  c *= 1.0 + 0.16*curl*near_ - 0.30*open_*exp(-max(asd - gap, 0.0)/0.007)*(1.0 - near_);

  float torn = smoothstep(-aa*1.3, aa*1.3, d), wide = 0.0015 + 0.020*n1.g*n1.g + 0.10*smoothstep(0.62 - 0.45*uSheet.w, 0.74 - 0.45*uSheet.w, n2.g*0.55 + n1.a*0.25 + A.a*0.20);
  float deep = smoothstep(-aa, aa, d - wide)*torn, inner = torn - deep;
  float lip = exp(min(d, 0.0)/0.0075)*(1.0 - torn)*lift*min(1.0, 0.012/px), fray = smoothstep(0.30, 0.70, n1.a*0.6 + n2.b*0.4 + td.y*0.25), rimE = (1.0 - smoothstep(0.0004, 0.0008 + 0.0070*fray*n1.b + px*0.5, d))*step(-0.0012, d)*fray*min(1.0, 0.004/px);
  /* 드러난 속지와 회벽 */
  vec3 back = uBack*(0.66 + 0.62*fb.z)*(0.84 + 0.32*n1.g), wallC = uPlaster*(0.66 + 0.40*n1.a + 0.30*(n2.r - 0.3))*(0.80 + 0.40*fb.z);
  wallC = mix(wallC, uBack*0.85, smoothstep(0.62, 0.70, n1.g*0.6 + n1.r*0.4)*0.55);                       // 풀에 붙어 남은 종이
  wallC *= 1.0 - 0.45*(1.0 - smoothstep(0.004, 0.020, abs(n1.b - 0.47)))*step(0.55, n2.g);                 // 회벽의 실금
  float over = wsat(0.35 - 0.75*td.y), shade = 1.0 - 0.72*over*exp(-max(d, 0.0)/0.0060)*torn - 0.45*over*exp(-max(d - wide, 0.0)/0.0035)*deep; // 그늘은 종이가 덮은 위쪽에 짙다
  vec3 under = mix(back, wallC, deep/max(torn, 1e-3)); under *= mix(vec3(1.0), uStain, wet*0.5); under = mix(under, vec3(0.018, 0.020, 0.015), mold*0.7);
  c = mix(c*(1.0 + 0.10*lip), under*mix(1.0, shade, 0.7), torn); c = mix(c, uBack*1.10, rimE*0.62*step(-0.02, d));
  wAO *= mix(1.0, shade, torn); wRough = mix(wRough, 0.98, torn); wSheen *= 1.0 - torn;
  wG = mix(wG, -fg*2.2 + gH*0.5 + (n1.rg - 0.5)*0.35*deep, torn);
  wG += gSkin*(1.0 - torn); wG += td*lip*0.42 - td*exp(-max(d, 0.0)/0.003)*torn*0.25*min(1.0, 0.006/px);
  wG.x += -sign(sd)*curl*0.36*min(1.0, 0.02/px);
#endif
  diffuseColor.rgb = c;
}`;

const ATTR = 'attribute vec2 aAge; attribute vec4 aRip; attribute vec4 aRipK;\nvarying vec2 vWu, vWa; varying vec4 vRip, vRipK; varying float vHand;';

// 셰이더에 벽지를 끼워 넣는다. extra 는 방마다 필요한 색 보정(GLSL, c 대신 diffuseColor 를 쓴다)
function inject(shader, uniforms, extra, head) {
  Object.assign(shader.uniforms, uniforms);
  shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${ATTR}\nvarying vec3 vWp;`)
    .replace('#include <uv_vertex>', '#include <uv_vertex>\nvWu = uv; vWa = aAge; vRip = aRip; vRipK = aRipK; vHand = aRipK.w;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvWp = (modelMatrix*vec4(transformed, 1.0)).xyz;');
  shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\n${PARS}\nvarying vec3 vWp;\n${head}`)
    .replace('#include <color_fragment>', `${COLOR}\n${extra}\n#include <color_fragment>`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(wRough, 0.05, 1.0);')
    .replace('#include <normal_fragment_maps>', /* glsl */`{
      wNg = normal; mat3 wT = getTangentFrame(-vViewPosition, normal, vWu);
#ifdef DOUBLE_SIDED
      wT[0] *= faceDirection; wT[1] *= faceDirection;
#endif
      wG *= min(1.0, 1.1/max(length(wG), 1e-4)); normal = normalize(wT*vec3(-wG, 1.0)); }`)
    // 벽이 등지고 있는 빛이 이음매나 턱의 요철에만 새어 드는 것을 막는다
    .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * directLight.color * smoothstep(-0.02, 0.05, dot(wNg, directLight.direction));'))
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularF90 = mix(0.10, 0.75, wSheen); material.specularColor *= mix(0.55, 1.25, wSheen);')
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= wAO; reflectedLight.directDiffuse *= mix(1.0, wAO, 0.65);');
}

/* ------------------------------------------------------------------ 방마다 다른 낡은 정도 */

// 값은 [처음, 가장 나빠졌을 때]. 회차가 정하는 ruin(0~1)으로 사이를 잇는다.
const LOOK = {
  pattern: 'wallpaper', paper: [1, 1, 1], tone: [0.86, 0.84, 0.78], keep: [0.62, 0.40], tear: [0.10, 0.62], water: [0.42, 0.72], mold: [0.18, 0.78], dirt: [0.55, 0.95], seam: [0.55, 1.0],
  relief: 1.45, inner: 0.30, skin: [0.30, 0.55], long: false, plaster: [0.300, 0.265, 0.200], back: [0.560, 0.530, 0.440], stain: [0.72, 0.58, 0.36],
};
// rips, hands 는 골격이 바르는 벽에만 쓴다. 벽(wall: 방 안에서 본 방위)과 월드 좌표로 자리를 정한다. 자리는 목표 이미지에서 눈에 띄는 곳이다
// 복도 북쪽 끝은 등이 닿지 않아 때가 짙고, 현관 등이 비치는 마지막 0.5m만 다시 밝다(목표 이미지 03 의 양옆, 08 의 문 밖)
const ease = (a, b, z) => { const k = Math.min(1, Math.max(0, (z - a)/(b - a))); return k*k*(3 - 2*k); };
const hallEnd = (z) => { const d = ease(-12.75, -13.2, z)*(1 - 0.92*ease(-13.5, -14.1, z)); return [1 - 0.60*d, 1 - 0.61*d, 1 - 0.64*d]; };
export const WALL_LOOKS = {
  living: {
    paper: [0.98, 1.02, 1.16], keep: [1.15, 0.62], tear: [0.04, 0.62], water: [0.36, 0.74], mold: [0.05, 0.80], dirt: [0.62, 1.0], seam: [0.72, 1.0],
    tints: { north: [0.88, 0.77, 0.64] },
    hands: [{ wall: 'west', u: -1.685, y: 1.16, w: 0.22, h: 0.26, k: 1 }],
    plaster: [0.43, 0.40, 0.32],
    rips: [
      { wall: 'west', u: -1.72, y: 1.47, w: 0.13, h: 0.21, hinge: 2 }, { wall: 'west', u: -2.42, y: 1.02, w: 0.05, h: 0.46, hinge: 0, side: 1 }, { wall: 'west', u: -4.30, y: 1.02, w: 0.05, h: 0.30, hinge: 0, side: -1 }, { wall: 'west', u: -4.92, y: 2.02, w: 0.13, h: 0.46, hinge: 2 },
      { wall: 'north', u: 5.71, y: 0.92, w: 0.045, h: 0.62, hinge: 0, side: 1 }, { wall: 'north', u: 4.42, y: 2.16, w: 0.15, h: 0.34, hinge: -1, from: 0.2 },
      { wall: 'west', u: -5.26, y: 2.06, w: 0.24, h: 0.52, hinge: -1, taper: 0.85, from: 0.2 }, { wall: 'west', u: -1.58, y: 2.10, w: 0.17, h: 0.38, hinge: -1, from: 0.2 }, { wall: 'north', u: 1.00, y: 1.57, w: 0.26, h: 0.62, hinge: -1, taper: 0.8, from: 0.2 },
      { wall: 'west', u: -2.55, y: 2.12, w: 0.2, h: 0.40, hinge: 1, from: 0.4 }, { wall: 'north', u: 2.24, y: 0.62, w: 0.22, h: 0.56, hinge: 1, from: 0.4 }, { wall: 'west', u: -4.25, y: 1.54, w: 0.28, h: 0.36, hinge: -1, from: 0.4 }, { wall: 'north', u: 5.55, y: 1.90, w: 0.24, h: 0.66, hinge: -1, from: 0.4 }, { wall: 'south', u: 3.60, y: 2.02, w: 0.26, h: 0.62, hinge: -1, from: 0.4 },
      { wall: 'west', u: -3.30, y: 1.25, w: 0.34, h: 0.62, hinge: -1, taper: 0.9, from: 0.7 }, { wall: 'north', u: 0.42, y: 1.65, w: 0.26, h: 0.70, hinge: 1, from: 0.7 }, { wall: 'north', u: 1.92, y: 1.45, w: 0.06, h: 0.80, hinge: 0, side: -1, from: 0.7 }, { wall: 'west', u: -5.25, y: 1.30, w: 0.22, h: 0.60, hinge: 1, from: 0.7 }, { wall: 'south', u: 1.20, y: 1.92, w: 0.28, h: 0.78, hinge: -1, from: 0.7 }, { wall: 'south', u: 4.90, y: 1.40, w: 0.24, h: 0.62, hinge: 1, from: 0.7 },
    ],
  },
  hall: {
    long: true, tints: { west: hallEnd, east: hallEnd }, fine: ['west', 'east'], pattern: 'wallpaperHall', paper: [1.05, 1.06, 1.14], tone: [0.84, 0.83, 0.79], keep: [1.25, 0.80], tear: [0.06, 0.58], water: [0.30, 0.66], mold: [0.50, 0.88], dirt: [0.62, 1.0], seam: [0.35, 0.95], plaster: [0.285, 0.280, 0.245],
    rips: [
      { wall: 'west', u: -7.92, y: 0.40, w: 0.26, h: 0.52, hinge: 2 }, { wall: 'east', u: -7.36, y: 0.46, w: 0.20, h: 0.62, hinge: 2 }, { wall: 'west', u: -9.24, y: 1.90, w: 0.10, h: 0.44, hinge: 2 }, { wall: 'east', u: -5.98, y: 2.04, w: 0.16, h: 0.30, hinge: 1 }, { wall: 'west', u: -11.92, y: 0.36, w: 0.22, h: 0.46, hinge: 2 }, { wall: 'east', u: -10.40, y: 0.42, w: 0.28, h: 0.50, hinge: 2 }, { wall: 'east', u: -12.62, y: 2.04, w: 0.22, h: 0.46, hinge: 2 }, { wall: 'east', u: -12.42, y: 0.78, w: 0.20, h: 0.42, hinge: 1 },
      { wall: 'west', u: -6.25, y: 1.84, w: 0.24, h: 0.52, hinge: -1, from: 0.48 }, { wall: 'east', u: -8.30, y: 1.22, w: 0.24, h: 0.58, hinge: -1, from: 0.48 }, { wall: 'west', u: -10.55, y: 1.10, w: 0.06, h: 0.70, hinge: 0, side: 1, from: 0.48 },
      { wall: 'west', u: -7.55, y: 1.20, w: 0.24, h: 0.56, hinge: 2, from: 0.7 }, { wall: 'east', u: -10.32, y: 1.98, w: 0.3, h: 0.56, hinge: 2, from: 0.7 }, { wall: 'west', u: -11.35, y: 1.55, w: 0.28, h: 0.66, hinge: -1, from: 0.7 }, { wall: 'east', u: -7.86, y: 0.78, w: 0.24, h: 0.60, hinge: 1, from: 0.7 },
    ],
  },
  entry: {
    skin: [0.50, 0.62], pattern: 'wallpaperHall', paper: [0.59, 0.54, 0.465], keep: [0.24, 0.12], tear: [0.24, 0.62], water: [0.44, 0.74], mold: [0.20, 0.80], dirt: [0.72, 1.0], seam: [0.75, 1.0],
    rips: [{ wall: 'north', u: 2.735, y: 1.12, w: 0.17, h: 0.66, hinge: 2 }, { wall: 'north', u: 2.72, y: 0.50, w: 0.19, h: 0.56, hinge: 2 }, { wall: 'north', u: 3.98, y: 0.60, w: 0.20, h: 0.50, hinge: 2 }, { wall: 'east', u: -16.08, y: 1.90, w: 0.06, h: 0.73, hinge: 0, side: 1 }, { wall: 'east', u: -15.18, y: 0.52, w: 0.15, h: 0.60, hinge: 2 }, { wall: 'east', u: -15.82, y: 0.90, w: 0.24, h: 0.58, hinge: 2 }, { wall: 'east', u: -14.65, y: 1.22, w: 0.24, h: 0.60, hinge: -1, from: 0.7 }],
  },
  jihun: { skin: [0.55, 0.66], paper: [0.86, 0.755, 0.66], keep: [0.34, 0.20], tear: [0.24, 0.58], water: [0.40, 0.72], mold: [0.0, 0.82], dirt: [0.72, 1.0], seam: [0.62, 1.0], rips: [{ wall: 'north', u: 1.55, y: 2.02, w: 0.20, h: 0.42, hinge: -1 }, { wall: 'east', u: -7.25, y: 1.55, w: 0.18, h: 0.44, hinge: 1 }, { wall: 'south', u: 0.35, y: 1.98, w: 0.26, h: 0.60, hinge: -1, from: 0.45 }, { wall: 'west', u: -6.35, y: 1.95, w: 0.24, h: 0.60, hinge: -1, from: 0.7 }] },
  seoyeon: {
    skin: [0.50, 0.62], paper: [0.90, 0.905, 0.95], tone: [0.84, 0.84, 0.85], keep: [0.16, 0.08], tear: [0.20, 0.56], water: [0.34, 0.68], mold: [0.0, 0.80], dirt: [0.70, 1.0], seam: [0.95, 1.0], plaster: [0.42, 0.43, 0.42], back: [0.60, 0.61, 0.60], stain: [0.76, 0.66, 0.48],
    rips: [
      { wall: 'north', u: 4.78, y: 2.02, w: 0.11, h: 0.24, hinge: 2 }, { wall: 'north', u: 7.02, y: 1.98, w: 0.045, h: 0.56, hinge: 0, side: 1 }, { wall: 'north', u: 4.86, y: 1.02, w: 0.17, h: 0.12, hinge: 2 }, { wall: 'north', u: 5.24, y: 0.80, w: 0.05, h: 0.62, hinge: 0, side: -1 }, { wall: 'north', u: 6.34, y: 0.62, w: 0.18, h: 0.20, hinge: 1 }, { wall: 'east', u: -13.52, y: 1.98, w: 0.20, h: 0.34, hinge: 2 }, { wall: 'east', u: -11.05, y: 1.90, w: 0.05, h: 0.44, hinge: 0, side: 1 },
      { wall: 'north', u: 5.95, y: 2.08, w: 0.26, h: 0.50, hinge: -1, from: 0.45 }, { wall: 'east', u: -13.70, y: 1.05, w: 0.22, h: 0.56, hinge: 1, from: 0.45 }, { wall: 'north', u: 7.35, y: 1.30, w: 0.26, h: 0.66, hinge: 1, from: 0.7 }, { wall: 'south', u: 6.40, y: 1.98, w: 0.30, h: 0.70, hinge: -1, from: 0.7 },
    ],
  },
  kitchen: {
    paper: [0.90, 0.895, 0.90], tone: [0.86, 0.835, 0.78], skin: [0.56, 0.68], keep: [0.10, 0.05], tear: [0.30, 0.60], water: [0.50, 0.76], mold: [0.10, 0.80], dirt: [0.72, 1.0], seam: [0.60, 1.0],
  },
  board: {
    skin: [0.50, 0.62], paper: [0.77, 0.69, 0.615], tone: [0.84, 0.82, 0.77], keep: [0.08, 0.04], tear: [0.14, 0.50], water: [0.40, 0.70], mold: [0.06, 0.72], dirt: [0.70, 1.0], seam: [0.70, 1.0],
    // 보드 둘레의 묵은 때: 가운데는 등 빛에 바래 말갛고 둘레는 누렇다
    tints: { north: (u, y) => { const a = (u - 5.615)/1.05, b = (y - 1.50)/0.62, d = Math.hypot(a, b), k = Math.exp(-(((d - 0.85)/0.42)**2)); return [1 - 0.10*k, 1 - 0.20*k, 1 - 0.34*k]; } }, fine: ['north'],
    rips: [{ wall: 'north', u: 4.55, y: 2.18, w: 0.24, h: 0.16, hinge: 2 }, { wall: 'north', u: 4.59, y: 1.98, w: 0.05, h: 0.40, hinge: 0, side: -1 }, { wall: 'north', u: 4.79, y: 2.21, w: 0.23, h: 0.11, hinge: 2 }, { wall: 'north', u: 6.19, y: 2.17, w: 0.22, h: 0.14, hinge: 2 }, { wall: 'north', u: 4.53, y: 0.59, w: 0.25, h: 0.19, hinge: 2 }, { wall: 'north', u: 4.21, y: 0.82, w: 0.19, h: 0.10, hinge: 2 }, { wall: 'north', u: 6.74, y: 0.95, w: 0.07, h: 0.33, hinge: 0, side: 1 }, { wall: 'north', u: 6.76, y: 1.92, w: 0.07, h: 0.33, hinge: 0, side: 1 }, { wall: 'north', u: 4.61, y: 1.03, w: 0.07, h: 0.33, hinge: 0, side: 1 }, { wall: 'east', u: -8.16, y: 1.90, w: 0.22, h: 0.50, hinge: -1, from: 0.45 }, { wall: 'south', u: 5.4, y: 1.95, w: 0.26, h: 0.60, hinge: -1, from: 0.7 }],
  },
  dohyun: { pattern: 'wallpaperBead', paper: [1.0, 0.98, 1.0], keep: [1.30, 0.75], tear: [0.05, 0.55], water: [0.34, 0.70], mold: [0.0, 0.80], dirt: [0.62, 1.0], seam: [0.45, 1.0], plaster: [0.46, 0.44, 0.38], back: [0.66, 0.63, 0.55] },
  // 엔딩의 현관(목표 이미지 12): 무늬가 다 바래 새벽빛에 누런 회벽처럼 보인다
  dawn: { skin: [0.42, 0.42], paper: [0.95, 0.835, 0.765], tone: [0.93, 0.90, 0.86], keep: [0.0, 0.0], tear: [0.48, 0.48], water: [0.22, 0.22], mold: [0.0, 0.0], dirt: [0.22, 0.22], seam: [0.80, 0.80], relief: 1.15, inner: 1.0, plaster: [0.46, 0.37, 0.27], back: [0.52, 0.42, 0.32], stain: [0.78, 0.64, 0.46] },
  // 5회차의 늘어난 거실(목표 이미지 02): 푸른 잿빛, 천장 밑으로 크게 늘어진 종이와 검은 곰팡이
  stretch: { long: true, paper: [0.72, 0.735, 0.83], tone: [0.76, 0.77, 0.80], keep: [0.62, 0.62], tear: [0.50, 0.50], water: [0.60, 0.60], mold: [0.72, 0.72], dirt: [1.0, 1.0], seam: [0.90, 0.90], plaster: [0.20, 0.185, 0.165], back: [0.33, 0.32, 0.305] },
};

/* ------------------------------------------------------------------ 벽면과 종이 조각 */

let wallCount = 0;
// 벽지 벽 여러 장을 한 메시로 모은다. 좌표는 모두 m.
export class WallSheet {
  constructor() { this.curls = []; this.p = []; this.n = []; this.uv = []; this.c = []; this.a = []; this.r = []; this.k = []; this.i = []; }
  get empty() { return !this.i.length; }
  // axis 'x' 는 x 가 일정한 벽. at 벽 위치, n 방 안쪽(+1/-1), u 벽을 따라가는 범위, y 높이 범위, holes [[u0, u1, y0, y1]]
  // rips: 큰 찢김 { u, y(가운데), w, h, hinge, taper, from }. hinge 는 종이가 아직 붙어 있는 쪽: 1 위(말려 올라감), -1 아래(앞으로 넘어와 늘어짐), 0 옆(가까운 이음매에서 세로로 말림), 2 없음(뜯겨 나감)
  //   from 은 이 찢김이 나타나는 회차 값(ruin), sheet: false 면 종이 조각을 만들지 않는다
  // hands: 손때 { u, y, w, h, k }
  // off: 무늬 시작점, seed: 낡은 흔적의 자리, map(u, y): 휜 벽의 실제 위치, normal/run: 비스듬한 벽의 법선과 길이 비율, ao(u, y): 구석의 그늘, tint: 벽마다 다른 색조 [r, g, b] 또는 (u, y) => [r, g, b]
  wall({ axis, at, n, u, y = [0, H], holes = [], rips = [], hands = [], off = 0, seed = wallCount++, map = null, ao = () => 1, tint = null, normal = null, run = 1, step = 0.6, stepY = 0.5 }) {
    const [lo, hi] = u, flip = axis === 'x' ? -n : n, age = Math.round(seed*37 + 3)*ROLL, mir = seed & 1 ? -1 : 1; // 이음매 자리는 맞춘 채 벽마다 멀리 떨어진 곳을 읽고, 이웃한 벽은 좌우를 뒤집는다
    // 방 안에서 볼 때 u 가 오른쪽으로 늘어나게 해 글자나 무늬가 뒤집히지 않는다
    const M = 0.05;
    rips = rips.map((r) => { // 이음매에 붙은 조각은 가장 가까운 이음매로 옮긴다
      const q = { hinge: 1, taper: r.hinge === -1 ? 0.88 : 0.6, from: 0, side: 1, sheet: r.hinge !== 2, ...r }; if (q.hinge === 0) { const s = Math.round((q.u*flip + off)/ROLL)*ROLL - off; q.u = (s - q.side*q.w/2)*flip; q.taper = 1; } return q; });
    const us = grid(lo, hi, [...holes.flatMap((h) => [h[0], h[1]]), ...rips.flatMap((r) => [r.u - r.w/2 - M, r.u + r.w/2 + M]), ...hands.flatMap((h) => [-1, -0.6, -0.3, 0, 0.3, 0.6, 1].map((t) => h.u + t*h.w))], step, [0.05, 0.13, 0.28, 0.55]);
    const ys = grid(y[0], y[1], [...holes.flatMap((h) => [h[2], h[3]]), ...rips.flatMap((r) => [r.y - r.h/2 - M, r.y + r.h/2 + M]), ...hands.flatMap((h) => [-1, -0.6, -0.3, 0, 0.3, 0.6, 1].map((t) => h.y + t*h.h))], stepY, [0.04, 0.12, 0.30]);
    const pos = map || ((a, b) => (axis === 'x' ? [at, b, a] : [a, b, at])), nor = normal || (axis === 'x' ? [n, 0, 0] : [0, 0, n]), T = typeof tint === 'function' ? tint : () => tint || [1, 1, 1];
    const hand = (a, b) => { let v = 0; for (const h of hands) { const d = Math.hypot((a - h.u)/h.w, (b - h.y)/h.h); if (d < 1) v = Math.max(v, h.k*(1 - d*d)**2); } return v; };
    for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < ys.length - 1; j++) {
      const u0 = us[i], u1 = us[i + 1], y0 = ys[j], y1 = ys[j + 1], um = (u0 + u1)/2, ym = (y0 + y1)/2;
      if (holes.some((h) => um > h[0] && um < h[1] && ym > h[2] && ym < h[3])) continue;
      const rip = rips.find((r) => Math.abs(um - r.u) < r.w/2 + M && Math.abs(ym - r.y) < r.h/2 + M), k = this.p.length/3;
      for (const [a, b] of [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]) {
        const P = pos(a, b), v = ao(a, b), t = T(a, b), U = a*flip*run + off;
        this.p.push(...P); this.n.push(...nor); this.uv.push(U, P[1]); this.c.push(v*t[0], v*t[1], v*t[2]); this.a.push(mir*U + age, P[1]);
        if (rip) this.r.push((a - rip.u)*flip, b - rip.y, rip.w/2, rip.h/2); else this.r.push(0, 0, 0, 0);
        this.k.push(rip?.taper ?? 0.5, rip ? rip.hinge || 0.25*rip.side : 1, rip?.from ?? 0, hand(a, b));
      }
      if (flip > 0) this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); else this.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
    rips.forEach((r, k) => { if (r.sheet) this.curls.push({ from: r.from, place: { axis, at: axis === 'x' ? pos(r.u, r.y)[0] : pos(r.u, r.y)[2], n, u: r.u, y: pos(r.u, r.y)[1] }, shape: { ...r, u: r.u*flip*run, off, age, mir, seed: r.seed ?? seed*7 + k + 1 } }); });
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), set = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    set('position', this.p, 3); set('normal', this.n, 3); set('uv', this.uv, 2); set('color', this.c, 3); set('aAge', this.a, 2); set('aRip', this.r, 4); set('aRipK', this.k, 4);
    g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  // 벽 한 장과, 같은 때 나타나는 종이 조각끼리 묶은 메시들. look 은 createWallpaper().look(방)
  meshes(look, { name = 'paper', coarse = false, front = false, material = {} } = {}) { // front: 골격의 벽 바로 앞을 덮는 벽. 먼저 그려 뒤의 벽을 칠하지 않게 한다
    const out = [], add = (g, m, tag) => { const o = new THREE.Mesh(g, m); o.name = `${name}|${tag}`; o.receiveShadow = true; o.matrixAutoUpdate = false; o.matrixWorldNeedsUpdate = true; out.push(o); return o; };
    if (!this.empty) add(this.build(), look.material(material), 'wall').renderOrder = front ? -1 : 0;
    const groups = new Map(); for (const c of this.curls) { if (!groups.has(c.from)) groups.set(c.from, []); groups.get(c.from).push(c); }
    for (const [from, list] of groups) { const g = mergeSheets(list.map((c) => onWall(paperCurl({ ...c.shape, ...(coarse ? { nx: 5, ny: 13 } : {}) }), c.place))); look.curl(add(g, look.material({ ...material, kind: 'curl' }), 'peel'), from).castShadow = true; }
    return out;
  }
}
// 벽 구석과 바닥, 천장 가까이의 그늘
export const cornerShade = (lo, hi, { left = 0.40, right = 0.40, bottom = 0.38, top = 0.44, y0 = 0, y1 = H } = {}) => (u, y) =>
  (1 - left*Math.exp(-Math.max(u - lo, 0)/0.17))*(1 - right*Math.exp(-Math.max(hi - u, 0)/0.17))*(1 - bottom*Math.exp(-Math.max(y - y0, 0)/0.15))*(1 - top*Math.exp(-Math.max(y1 - y, 0)/0.16));
function grid(lo, hi, extra, step, near) {
  const s = [lo, hi, ...extra.filter((v) => v > lo && v < hi)];
  for (const d of near) { if (lo + d < hi) s.push(lo + d); if (hi - d > lo) s.push(hi - d); }
  for (let k = 1, n = Math.ceil((hi - lo)/step); k < n; k++) s.push(lo + (hi - lo)*k/n);
  s.sort((a, b) => a - b); return s.filter((v, k) => k === 0 || v - s[k - 1] > 1e-4);
}

/* 말려 올라간 종이 조각. 벽을 마주 볼 때 x 오른쪽, y 위, z 앞이고 원점은 찢긴 자리의 가운데다 */
// hinge: 1 위에 붙어 돌돌 말려 올라감, -1 아래에 붙어 앞으로 넘어와 늘어짐, 0 옆(이음매)에 붙어 세로로 말림
export function paperCurl({ u = 0, y = 1, w = 0.2, h = 0.3, hinge = 1, taper = 0.5, turn = null, length = 0.92, side = 1, seed = 1, off = 0, age = 0, mir = 1, nx = 8, ny = 22 }) {
  const P = [], U = [], C = [], A = [], I = [], hash = (k) => { const v = Math.sin(k*127.1 + seed*311.7)*43758.5453; return v - Math.floor(v); };
  const wave = (t, f, s) => { const x = t*f + s*7.3, i = Math.floor(x), r = x - i, e = r*r*(3 - 2*r); return hash(i + s*31) + (hash(i + 1 + s*31) - hash(i + s*31))*e; };
  const lean = (hash(3) - 0.5)*0.30, cone = hash(5) < 0.5 ? 1 : -1, T = turn ?? (hinge > 0 ? 6.4 : hinge < 0 ? 3.0 : 3.4), cols = hinge ? nx : Math.max(5, nx - 1), rows = ny;
  const paths = Array.from({ length: cols + 1 }, (_, i) => { // 세로 줄마다 말린 길을 따로 적분한다
    const t = i/cols, x0 = t*2 - 1, L = h*length*(hinge < 0 ? 0.50 + 0.28*hash(7) + 0.12*wave(t, 4, 1) + 0.14*cone*(t - 0.5) : 0.80 + 0.24*wave(t, 5, 1)), n = 64, out = [[0, 0, 0]]; let a = 0, b = 0;
    if (hinge) for (let k = 1; k <= n; k++) {
      const s = (k - 0.5)/n, f = hinge > 0 ? T*(0.80 + 0.20*wave(t, 2.2, 2) + 0.42*(cone > 0 ? t : 1 - t))*(0.10*s + 0.90*s**2.6) : Math.min(T, 0.12 + 7.5*s**0.9)*(1 - 0.05*wave(t, 3, 3)) + 0.9*Math.max(0, s - 0.72)*(wave(t, 2, 4) - 0.2)*3;
      a += (hinge > 0 ? -Math.cos(f) : Math.cos(f))*L/n; b += Math.sin(f)*L/n; out.push([a, b, s]);
    }
    return { x0, L, out, n };
  });
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const v = j/rows, t = i/cols;
    let x, yy, z, ou, oy, shade;
    if (hinge) {
      const q = paths[i], e = Math.min(q.n, v*q.n), k = Math.min(q.n - 1, Math.floor(e)), r = e - k, a = q.out[k][0] + (q.out[k + 1][0] - q.out[k][0])*r, b = q.out[k][1] + (q.out[k + 1][1] - q.out[k][1])*r;
      const left = q.x0 < 0, narrow = 1 - (0.42 + 0.44*hash(left ? 11 : 12))*v**(0.7 + 1.1*hash(left ? 13 : 14)); // 두 가장자리가 따로 좁아진다
      const hw = w/2*(hinge < 0 ? narrow*(1 + 0.34*(wave(v, 7, left ? 5 : 6) - 0.5)*Math.abs(q.x0)) : (taper + (1 - taper)*v*length)*(1 + 0.10*(wave(v, 9, i ? 5 : 6) - 0.5)*Math.abs(q.x0)));
      x = q.x0*hw + lean*w*v + 0.018*(wave(v, 2.5, 8) - 0.5)*v; yy = hinge*h/2 + a; z = 0.0016 + b*(1 + 0.5*(t - 0.5)*cone) + 0.010*(wave(t, 2.6, 9) - 0.3)*v + (hinge < 0 ? (0.020*q.x0*q.x0 + 0.022*v*v)*v : 0); ou = q.x0*hw; oy = hinge*h/2 - hinge*v*q.L; shade = 0.72 + 0.28*Math.min(1, v*3);
    } else { // 이음매에서 옆으로 말린 좁은 띠. 위아래 끝은 벽에 붙어 있다
      const lens = Math.max(0.03, 1 - (2*v - 1)**2)**0.6, k = lens*(0.72 + 0.40*wave(v, 5, 2)), f = T*k + 1e-3, s = w*lens*(0.86 + 0.28*wave(v, 7, 3))*t, R = w*lens/f;
      x = side*(R*Math.sin(f*s/(w*lens)) - w/2); z = 0.0012 + R*(1 - Math.cos(f*s/(w*lens))); yy = (v - 0.5)*h; ou = side*(s - w/2); oy = yy; shade = 0.66 + 0.34*t;
    }
    P.push(x, yy, z); U.push(u + off + ou, y + oy); A.push(mir*(u + off + ou) + age, y + oy); C.push(shade, shade, shade);
    if (j < rows && i < cols) { const k = j*(cols + 1) + i, a = k, b = k + 1, c = k + cols + 1, d = c + 1; if ((hinge > 0 || !hinge && side < 0)) I.push(a, c, b, b, c, d); else I.push(a, b, c, b, d, c); }
  }
  const g = new THREE.BufferGeometry(), n = P.length/3; g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('aAge', new THREE.Float32BufferAttribute(A, 2));
  g.setAttribute('aRip', new THREE.Float32BufferAttribute(new Float32Array(n*4), 4)); g.setAttribute('aRipK', new THREE.Float32BufferAttribute(new Float32Array(n*4), 4)); g.setIndex(I); g.computeVertexNormals(); return g;
}
// 벽에 붙일 때의 변환. axis, at, n 은 WallSheet.wall 과 같다
export function onWall(g, { axis, at, n, u, y, lift = 0 }) {
  const m = new THREE.Matrix4().makeRotationY(axis === 'x' ? n*Math.PI/2 : n > 0 ? 0 : Math.PI);
  m.setPosition(...(axis === 'x' ? [at + n*lift, y, u] : [u, y, at + n*lift])); return g.applyMatrix4(m);
}
export function mergeSheets(list) {
  const out = new THREE.BufferGeometry(), I = []; let base = 0;
  for (const g of list) { for (const v of g.index.array) I.push(v + base); base += g.attributes.position.count; }
  for (const [name, a] of Object.entries(list[0].attributes)) { const d = new Float32Array(base*a.itemSize); let o = 0; for (const g of list) { d.set(g.attributes[name].array, o); o += g.attributes[name].array.length; } out.setAttribute(name, new THREE.BufferAttribute(d, a.itemSize)); }
  out.setIndex(I); for (const g of list) g.dispose(); out.computeBoundingSphere(); return out;
}

/* ------------------------------------------------------------------ 재질과 회차 */

export function createWallpaper({ variant, fiber, age, noise }) {
  const looks = new Map(), V3 = (a) => new THREE.Vector3(...a), mix = (r, k) => r[0] + (r[1] - r[0])*k;
  // 방 하나의 벽지. set(ruin) 으로 회차에 맞춰 나빠진다. 같은 방의 벽과 종이 조각이 값을 함께 쓴다
  function look(id) {
    if (looks.has(id)) return looks.get(id);
    const L = { ...LOOK, ...(WALL_LOOKS[id] || {}) }, U = {
      uAgeA: { value: age()[0] }, uAgeB: { value: age()[1] }, uFiber: { value: fiber() }, uWNoise: { value: noise() }, uWear: { value: new THREE.Vector4() }, uSheet: { value: new THREE.Vector4(0, 0, L.relief, L.inner) }, uRuin: { value: 0 }, uSkin: { value: 0 },
      uInk: { value: V3(INK[L.pattern]) }, uPlaster: { value: V3(L.plaster) }, uBack: { value: V3(L.back) }, uStain: { value: V3(L.stain) }, uTone: { value: V3(L.tone) },
    };
    const mats = new Map(), curls = [], o = {
      id, look: L, uniforms: U, ruin: 0, shown: true,
      // over: { mold, water, tear, dirt, keep, seam } 중 따로 정하고 싶은 값(0~1 로 처음과 끝 사이)
      set(ruin, over = {}) {
        o.ruin = ruin; const at = (k) => mix(L[k], over[k] ?? ruin); U.uRuin.value = ruin;
        U.uWear.value.set(at('tear'), at('water'), at('mold'), at('dirt')); U.uSheet.value.x = at('keep'); U.uSheet.value.y = at('seam'); U.uSkin.value = at('skin');
        return o.show(o.shown);
      },
      // 종이 조각을 모두 숨기거나(골격의 벽을 감출 때) 회차에 맞춰 다시 보인다
      show(on) { o.shown = on; for (const c of curls) c.visible = on && o.ruin >= c.userData.from - 0.001; return o; },
      curl(mesh, from = 0) { mesh.userData.from = from; mesh.visible = o.shown && o.ruin >= from - 0.001; curls.push(mesh); return mesh; },
      drop(mesh) { const k = curls.indexOf(mesh); if (k >= 0) curls.splice(k, 1); },
      // kind: 'wall' | 'curl'. extra 는 색 단계 뒤에 붙는 GLSL 이고 key 가 다르면 다른 재질이다
      material({ kind = 'wall', key = '', extra = '', head = '', uniforms = {}, patch = null, ...params } = {}) {
        const name = `${kind}|${key}`; if (mats.has(name)) return mats.get(name);
        const defines = {}; if (kind === 'curl') defines.WALL_FLAP = 1; if (L.long) defines.WALL_LONG = 1;
        const m = variant(L.pattern, { vertexColors: true, cacheKey: `paper-${kind}-${key}-${!!L.long}`, onBeforeCompile: (s) => { inject(s, { ...U, ...uniforms }, extra, head); patch?.(s); }, ...(kind === 'curl' ? { side: THREE.DoubleSide } : {}), ...params });
        m.defines = { ...m.defines, ...defines }; m.color.setRGB(...L.paper); m.name = `paper_${id}_${kind}`; mats.set(name, m); return m;
      },
      materials: mats,
    };
    looks.set(id, o); return o.set(0);
  }
  return { look, looks, WallSheet, cornerShade, paperCurl, onWall, mergeSheets };
}
