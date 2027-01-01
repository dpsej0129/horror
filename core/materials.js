// 절차적 재질. 이미지 파일 없이 GPU 에서 한 번 구워 텍스처(색, 법선, 거칠기/금속)를 만든다.
// - UV 단위는 미터다. uv (1,1) = 1m x 1m.  상자 등에는 materials.boxUV(geometry) 를 쓰면 된다.
// - materials.fabric 처럼 이름으로 꺼내면 그때 굽는다(지연 생성). 목록은 materials.names, 설명은 notes/s1.md.
// - 공유 재질이므로 직접 색을 바꾸거나 dispose 하지 말고 materials.variant(이름, {...}) 로 복제해서 쓴다.
import * as THREE from 'three';

const HEIGHT_RANGE = 0.02; // 높이 -10mm ~ +10mm 를 16bit 로 저장

/* ------------------------------------------------------------------ GLSL 공용 함수 */

const LIB = /* glsl */`
precision highp float; precision highp int;
in vec2 vUv;
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oOrm;
uniform vec2 uSize;   // 타일 한 장의 실제 크기(m)
uniform int uSeed;

struct Surf { vec3 c; float h; float r; float m; float a; }; // 색(sRGB), 높이(m), 거칠기, 금속, 알파

uvec3 pcg3(uvec3 v){
  v = v*1664525u + 1013904223u;
  v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y;
  v ^= v >> 16u;
  v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y;
  return v;
}
vec3 h3(ivec2 p, int s){
  return vec3(pcg3(uvec3(uint(p.x + 32768), uint(p.y + 32768), uint(s + uSeed*131)))) * (1.0/4294967295.0);
}
float h1(ivec2 p, int s){ return h3(p, s).x; }
ivec2 wrapi(ivec2 p, ivec2 n){ return ((p % n) + n) % n; }

// 타일 경계가 이어지는 그래디언트 노이즈 (-1..1)
float gn(vec2 p, ivec2 n, int s){
  ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
  vec2 u = f*f*f*(f*(f*6.0 - 15.0) + 10.0);
  float v[4];
  for (int k = 0; k < 4; k++){
    ivec2 o = ivec2(k & 1, k >> 1);
    float a = h1(wrapi(i + o, n), s) * 6.2831853;
    v[k] = dot(vec2(cos(a), sin(a)), f - vec2(o));
  }
  return 1.45 * mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y);
}
float fbm(vec2 uv, ivec2 n, int oct, int s){
  float a = 0.5, v = 0.0; vec2 p = uv*vec2(n);
  for (int i = 0; i < oct; i++){ v += a*gn(p, n, s + i); p *= 2.0; n *= 2; a *= 0.5; }
  return v;
}
float fbm1(vec2 uv, ivec2 n, int oct, int s){ return clamp(0.5 + fbm(uv, n, oct, s), 0.0, 1.0); }
float ridge(vec2 uv, ivec2 n, int oct, int s){
  float a = 0.5, v = 0.0; vec2 p = uv*vec2(n);
  for (int i = 0; i < oct; i++){ v += a*(1.0 - abs(gn(p, n, s + i))); p *= 2.0; n *= 2; a *= 0.5; }
  return v;
}
// x: 가장 가까운 점까지 거리, y: 두 번째, z: 셀 난수
vec3 voro(vec2 uv, ivec2 n, int s){
  vec2 p = uv*vec2(n); ivec2 i = ivec2(floor(p)); vec2 f = fract(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
    ivec2 o = ivec2(x, y);
    vec3 r = h3(wrapi(i + o, n), s);
    float d = length(vec2(o) + r.xy - f);
    if (d < d1){ d2 = d1; d1 = d; id = r.z; } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2, id);
}
float sat(float x){ return clamp(x, 0.0, 1.0); }
float band(float x, float c, float w){ return 1.0 - smoothstep(0.0, w, abs(x - c)); }
float ell(vec2 p, vec2 c, vec2 r, float a){
  p -= c; float s = sin(a), k = cos(a); p = mat2(k, -s, s, k)*p;
  return (length(p/r) - 1.0)*min(r.x, r.y);
}
vec3 toLinear(vec3 c){ return mix(c/12.92, pow((c + 0.055)/1.055, vec3(2.4)), step(vec3(0.04045), c)); }

// 물 얼룩: 안쪽은 옅게, 가장자리는 진한 띠
float stain(vec2 uv, ivec2 n, int s, float level, out float rim){
  vec2 q = uv + 0.035*vec2(fbm(uv, n*3, 3, s + 11), fbm(uv, n*3, 3, s + 17));
  float v = fbm1(q, n, 4, s);
  float m = smoothstep(level, level + 0.15, v);
  rim = band(v, level + 0.045, 0.05)*fbm1(uv, n*2, 3, s + 23);
  return m;
}
`;

const MAIN = /* glsl */`
void main(){
  Surf s = Surf(vec3(0.5), 0.0, 0.8, 0.0, 1.0);
  surface(vUv, vUv*uSize, s);
  float h = clamp(s.h/${HEIGHT_RANGE.toFixed(3)} + 0.5, 0.0, 1.0)*65535.0;
  float hi = floor(h/256.0), lo = h - hi*256.0;
  vec3 c = toLinear(clamp(s.c, 0.0, 1.0));
#ifdef ALPHA
  oColor = vec4(c, clamp(s.a, 0.0, 1.0));
  oOrm = vec4(1.0, clamp(s.r, 0.03, 1.0), clamp(s.m, 0.0, 1.0), 1.0);
#else
  // 알파 채널에 높이를 나눠 담아 법선 맵을 만드는 데 쓴다 (불투명 재질은 알파를 읽지 않는다)
  oColor = vec4(c, hi/255.0);
  oOrm = vec4(1.0, clamp(s.r, 0.03, 1.0), clamp(s.m, 0.0, 1.0), floor(lo)/255.0);
#endif
}`;

const NORMAL_FRAG = /* glsl */`
precision highp float; precision highp int; precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform sampler2D tA; uniform sampler2D tB; uniform vec2 uSize; uniform float uStrength;
float hAt(ivec2 p, ivec2 n){
  p = ((p % n) + n) % n;
  float hi = texelFetch(tA, p, 0).a*255.0, lo = texelFetch(tB, p, 0).a*255.0;
  return ((floor(hi + 0.5)*256.0 + floor(lo + 0.5))/65535.0 - 0.5)*${HEIGHT_RANGE.toFixed(3)};
}
void main(){
  ivec2 n = textureSize(tA, 0); ivec2 p = ivec2(gl_FragCoord.xy);
  vec2 texel = uSize/vec2(n);
  float dx = (hAt(p + ivec2(1,0), n) - hAt(p - ivec2(1,0), n))/(2.0*texel.x);
  float dy = (hAt(p + ivec2(0,1), n) - hAt(p - ivec2(0,1), n))/(2.0*texel.y);
  vec2 g = vec2(dx, dy)*uStrength;
  g *= min(1.0, 1.6/max(length(g), 1e-4)); // 계단처럼 급한 경계가 까맣게 깨지지 않게 제한
  o = vec4(normalize(vec3(-g, 1.0))*0.5 + 0.5, 1.0);
}`;

const VERT = /* glsl */`
out vec2 vUv;
void main(){ vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv*2.0 - 1.0, 0.0, 1.0); }`;

/* ------------------------------------------------------------------ 재질별 표면 */

// 벽지 공통: 폭 53cm 롤 2장(1.06m), 높이 2.4m. PATTERN 이 무늬를 담당한다.
// 큰 얼룩과 찢김은 반복이 보이지 않게 shell.js 의 decay 가 월드 좌표로 덧입힌다.
const WALLPAPER = (pattern, opt) => /* glsl */`
${pattern}
void surface(vec2 uv, vec2 m, inout Surf s){
  float roll = floor(m.x/0.53); float sx = fract(m.x/0.53);
  float off = h1(ivec2(int(roll), 3), 5);
  vec2 warp = 0.0014*vec2(fbm(uv, ivec2(5, 9), 2, 60), fbm(uv, ivec2(5, 9), 2, 63));
  vec4 ink = pattern(m + warp, roll);

  float paper = fbm1(uv, ivec2(210, 480), 2, 1);
  float blot = fbm1(uv, ivec2(2, 4), 6, 10);
  float cloud = fbm1(uv, ivec2(6, 13), 5, 15);
  float streak = fbm1(uv, ivec2(30, 2), 4, 20);
  vec3 base = mix(${opt.base}, ${opt.base2}, 0.60*smoothstep(0.35, 0.75, blot));
  base *= 0.97 + 0.06*off;
  // 무늬는 군데군데 바래 있다
  float fade = smoothstep(0.22, 0.60, fbm1(uv, ivec2(4, 8), 5, 30));
  float wearInk = 0.72 + 0.28*smoothstep(0.30, 0.60, fbm1(uv, ivec2(120, 260), 3, 31));
  vec3 c = mix(base, base*ink.rgb, ink.a*mix(${opt.fadeMin}, 1.0, fade)*wearInk);
  c *= 0.94 + 0.12*paper;
  c *= 0.93 + 0.14*cloud;
  c *= mix(1.0, 0.84 + 0.30*streak, 0.12);
  float rim; float st = stain(uv, ivec2(2, 3), 50, 0.62, rim);
  c *= mix(vec3(1.0), vec3(0.86, 0.80, 0.69), st*0.35);
  c *= mix(vec3(1.0), vec3(0.78, 0.69, 0.55), rim*0.28);
  // 잔때: 점점이 앉은 얼룩과 먼지
  float spots = smoothstep(0.66, 0.86, fbm1(uv, ivec2(34, 78), 4, 80));
  c *= 1.0 - 0.10*spots*smoothstep(0.40, 0.70, blot);

  float h = 0.00005*paper + 0.0010*fbm(uv, ivec2(3, 3), 3, 90) + 0.00024*fbm(uv, ivec2(15, 22), 3, 95) + 0.00008*ink.a*fade;
  float r = 0.86 - 0.08*blot + 0.05*paper;

  // 이음매: 벽지가 만나는 줄. 구간에 따라 들뜨거나 벌어진다.
  float sd = min(sx, 1.0 - sx)*0.53;
  int seam = int(sx < 0.5 ? roll : mod(roll + 1.0, 2.0));
  float open = fbm1(vec2(float(seam)*0.5 + 0.013, uv.y), ivec2(2, 7), 4, 100);
  float curl = smoothstep(0.42, 0.72, open);
  h += 0.0011*curl*exp(-sd/0.008);
  c *= 1.0 - 0.42*(1.0 - smoothstep(0.0005, 0.0016, sd));
  c *= 1.0 - 0.12*curl*exp(-sd/0.010);
  // 들뜬 이음매가 벌어져 회벽이 드러난 틈
  float jag = fbm(uv, ivec2(12, 28), 5, 110);
  float gap = smoothstep(0.70, 0.88, open)*0.009 - sd + 0.006*jag;
  float t = smoothstep(0.0, 0.0012, gap), edge = band(gap, -0.001, 0.003)*(1.0 - t);
  vec3 plaster = vec3(0.500, 0.470, 0.405)*(0.72 + 0.5*fbm1(uv, ivec2(7, 16), 5, 130));
  c = mix(c, c*0.45 + vec3(0.36, 0.34, 0.29), edge*0.75);
  c = mix(c, plaster, t);
  h = mix(h, -0.0010, t) + 0.0008*edge;
  r = mix(r, 0.95, t);
  s.c = c; s.h = h; s.r = r;
}`;

// 거실: 어긋나게 놓인 옅은 네 잎 꽃. 가는 외곽선과 가운데 점
const PATTERN_LIVING = /* glsl */`
vec4 pattern(vec2 m, float roll){
  vec2 cell = vec2(0.53/5.0, 2.4/20.0);
  vec2 q = m/cell, f = fract(q) - 0.5, f2 = fract(q + 0.5) - 0.5;
  vec2 p = dot(f, f) < dot(f2, f2) ? f*cell : f2*cell;
  vec2 k = vec2(p.x + p.y, p.x - p.y)*0.7071; vec2 ak = abs(k);
  float r = length(p), a = atan(k.y, k.x);
  // 네 잎: 둥근 꽃잎 네 장의 합집합 외곽선
  float pet = min(length(ak - vec2(0.0112, 0.0)), length(ak - vec2(0.0, 0.0112))) - 0.0066;
  pet = min(pet, r - 0.0086);
  float line = 1.0 - smoothstep(0.0004, 0.0016, abs(pet));
  float inner = 1.0 - smoothstep(0.0003, 0.0014, abs(r - 0.0042));
  float dot_ = 1.0 - smoothstep(0.0008, 0.0020, r);
  float tip = 1.0 - smoothstep(0.0006, 0.0018, min(length(ak - vec2(0.0120, 0.0)), length(ak - vec2(0.0, 0.0120))));
  float fill = (1.0 - smoothstep(-0.001, 0.001, pet))*0.12;
  return vec4(vec3(0.74, 0.62, 0.46), max(max(line, inner*0.45), max(dot_*0.55, fill)));
}`;

// 복도: 넓은 다마스크 기둥과, 겹줄 사이에 작은 사슬 무늬가 든 좁은 띠가 번갈아 나온다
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
vec4 pattern(vec2 m, float roll){
  float W = 0.53/4.0, H = 2.4/16.0;
  float col = floor(m.x/W), x = (fract(m.x/W) - 0.5)*W;       // 0: 넓은 기둥의 가운데
  float y = fract(m.y/H + mod(col, 2.0)*0.5);
  float n = fbm1(m/vec2(1.06, 2.4), ivec2(150, 330), 2, 33);
  float d = damask(vec2(x/H*0.80, y));
  float a = 1.0 - smoothstep(-0.003, 0.006, d + (n - 0.5)*0.016);
  // 좁은 띠
  float bx = W*0.5 - abs(x);                                   // 띠 가운데에서의 거리
  float lines = max(band(bx, 0.0170, 0.0024), band(bx, 0.0130, 0.0013)*0.7);
  float cy = (fract(m.y/H*3.0) - 0.5)*H/3.0;
  float loz = abs(bx/0.0055) + abs(cy/0.0100) - 1.0;
  float chain = max(band(loz, 0.0, 0.22), 1.0 - smoothstep(0.0008, 0.0022, length(vec2(bx, cy))));
  chain = max(chain, 1.0 - smoothstep(0.0010, 0.0024, length(vec2(bx, abs(cy) - H/6.0*0.72))));
  float leaf = 1.0 - smoothstep(-0.0004, 0.0008, ell(vec2(bx, abs(cy)), vec2(0.0048, 0.0145), vec2(0.0015, 0.0048), 0.7));
  float inBand = step(bx, 0.0120);
  float k = max(max(a, lines*1.12), max(chain, leaf)*0.85*inBand);
  float halo = (1.0 - smoothstep(0.0, 0.040, d))*0.10*(1.0 - inBand);
  vec3 ochre = mix(vec3(0.76, 0.52, 0.28), vec3(0.74, 0.60, 0.36), smoothstep(0.03, 0.13, abs(x/H)));
  return vec4(ochre, max(k*0.86, max(halo, inBand*0.06)));
}`;

const WOOD_GRAIN = /* glsl */`
// g.x: 결 방향, g.y: 폭 방향 (0..1 타일)
float grain(vec2 uv, ivec2 n, int s, out float ring){
  float w = fbm(uv, ivec2(n.x, n.y/4 + 1), 3, s);
  ring = 0.5 + 0.5*sin((uv.y*float(n.y) + w*7.0)*6.2831853);
  float fine = fbm1(uv, ivec2(n.x*3, n.y*16), 3, s + 9);
  return mix(ring, fine, 0.62);
}`;

const DEFS = {
  wallpaper: {
    desc: '아이보리 벽지 (옅은 네 잎 꽃무늬, 들뜬 이음매)', size: [1.06, 2.4], res: 1, tall: 2, max: 1536,
    glsl: WALLPAPER(PATTERN_LIVING, { base: 'vec3(0.715, 0.690, 0.618)', base2: 'vec3(0.650, 0.612, 0.525)', fadeMin: '0.60' }),
  },
  wallpaperHall: {
    desc: '복도 벽지 (다마스크 기둥과 좁은 띠)', size: [1.06, 2.4], res: 1, tall: 2, max: 1536, seed: 4,
    glsl: WALLPAPER(PATTERN_HALL, { base: 'vec3(0.668, 0.628, 0.532)', base2: 'vec3(0.592, 0.542, 0.440)', fadeMin: '0.72' }),
  },
  woodFloor: {
    desc: '낡은 마루. 널 길이 방향은 v(기본 z축)', size: [2.4, 2.4], res: 1,
    glsl: WOOD_GRAIN + /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  const float N = 18.0;
  float cx = uv.x*N; float ci = floor(cx); float fx = fract(cx);
  // 줄마다 이음 위치가 다른 널 3장
  vec3 rc = h3(ivec2(int(ci), 0), 1);
  float j0 = rc.x, l1 = 0.24 + 0.16*rc.y, l2 = 0.62 + 0.14*rc.z;
  float y = fract(uv.y - j0);
  float pi = y < l1 ? 0.0 : (y < l2 ? 1.0 : 2.0);
  float a0 = pi < 0.5 ? 0.0 : (pi < 1.5 ? l1 : l2), a1 = pi < 0.5 ? l1 : (pi < 1.5 ? l2 : 1.0);
  float ey = min(y - a0, a1 - y)*2.4, ex = min(fx, 1.0 - fx)*(2.4/N);
  vec3 rp = h3(ivec2(int(ci), int(pi)), 2);
  vec3 rq = h3(ivec2(int(ci), int(pi)), 3);
  vec2 gv = vec2(uv.y + rp.x*7.0, uv.x + rp.y*3.0);
  float ring; float g = grain(gv, ivec2(3, 34), 10, ring);
  float pores = smoothstep(0.60, 0.80, fbm1(gv, ivec2(14, 260), 2, 20));
  vec3 c = mix(vec3(0.570, 0.425, 0.310), vec3(0.465, 0.335, 0.240), rp.z);
  c = mix(c, vec3(0.600, 0.455, 0.335), step(0.80, rq.x)*0.7);
  c *= 0.72 + 0.50*g;
  c *= 1.0 - 0.26*pores;
  c *= 0.84 + 0.32*rq.y;
  // 옹이
  vec2 kp = vec2(fx - 0.25 - 0.5*rq.z, (y - mix(a0, a1, 0.3 + 0.4*rq.x))*N*0.42);
  float knot = step(0.62, rp.x)*exp(-dot(kp, kp)*70.0);
  c *= 1.0 - 0.62*knot;
  // 칠이 닳은 자리와 때
  float wear = fbm1(uv, ivec2(4, 3), 5, 30);
  float worn = smoothstep(0.50, 0.70, wear + 0.10*(g - 0.5));
  c = mix(c, c*0.75 + vec3(0.165, 0.138, 0.108), worn*0.75);
  float grime = smoothstep(0.48, 0.78, fbm1(uv, ivec2(6, 5), 5, 40));
  c *= mix(vec3(1.0), vec3(0.62, 0.56, 0.50), grime*0.45);
  // 긁힘
  float scr = 0.0;
  for (int i = 0; i < 3; i++){
    vec2 su = i == 0 ? uv : (i == 1 ? uv.yx : vec2(uv.x + uv.y, uv.y));
    float w2 = fbm(su, ivec2(3, 5), 2, 50 + i);
    float ln = abs(fract(su.x*(i == 0 ? 11.0 : 7.0) + w2*0.9 + 0.31*float(i)) - 0.5);
    scr = max(scr, (1.0 - smoothstep(0.0, 0.0042, ln))*smoothstep(0.56, 0.72, fbm1(su, ivec2(5, 6), 3, 56 + i)));
  }
  c = mix(c, vec3(0.56, 0.47, 0.37), scr*0.75);
  // 떨어진 페인트 조각과 부스러기
  vec3 v = voro(uv + 0.012*vec2(fbm(uv, ivec2(70), 3, 62), fbm(uv, ivec2(70), 3, 64)), ivec2(70), 61);
  float chip = (1.0 - smoothstep(0.10, 0.20, v.x))*step(0.920, v.z)*smoothstep(0.38, 0.56, fbm1(uv, ivec2(5), 3, 66));
  c = mix(c, vec3(0.74, 0.68, 0.58)*(0.75 + 0.35*rq.y), chip*0.90);
  // 물기로 칠이 허옇게 뜬 자리
  float scuff = smoothstep(0.56, 0.68, fbm1(uv, ivec2(26, 13), 5, 90))*smoothstep(0.42, 0.60, fbm1(uv, ivec2(3), 3, 96));
  c = mix(c, vec3(0.60, 0.52, 0.42), scuff*0.50);
  vec3 v2 = voro(uv, ivec2(190), 67);
  float grit = (1.0 - smoothstep(0.10, 0.20, v2.x))*step(0.955, v2.z);
  c = mix(c, vec3(0.42, 0.38, 0.31), grit*0.75);
  // 널 사이 틈
  float e = min(ex, ey);
  float gapw = 0.0015 + 0.0015*rp.y;
  float gap = 1.0 - smoothstep(gapw*0.6, gapw*1.5, e);
  c *= 1.0 - 0.88*gap;
  c *= 1.0 - 0.22*exp(-e/0.0045);
  float nick = smoothstep(0.36, 0.56, fbm1(uv, ivec2(34, 28), 4, 75));
  float lipw = band(e, gapw*1.7 + 0.0010, 0.0030)*nick*(ey < ex ? 1.0 : 0.55);
  c = mix(c, vec3(0.640, 0.540, 0.420), lipw*0.80); // 닳아 나무가 드러난 모서리
  s.c = c;
  s.h = 0.00016*g - 0.00022*pores + 0.0005*(rq.z - 0.5) - 0.0024*gap - 0.0007*exp(-ex/0.0028) - 0.0001*scr
      + 0.0009*fbm(vec2(uv.x, uv.y), ivec2(18, 3), 2, 70) + 0.0007*chip + 0.0008*grit;
  s.r = mix(0.46, 0.80, worn) + 0.12*(1.0 - g) + 0.16*grime + 0.12*scr;
  s.r = mix(s.r, 0.92, max(gap, max(chip, grit)));
}`,
  },
  woodDark: {
    desc: '짙은 갈색 목재 (거실 몰딩, 창틀, 문틀). 결 방향은 u', size: [1.2, 1.2], res: 0.5,
    glsl: WOOD_GRAIN + /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float ring; float g = grain(uv, ivec2(2, 26), 10, ring);
  float pores = smoothstep(0.58, 0.80, fbm1(uv, ivec2(10, 220), 2, 20));
  vec3 c = mix(vec3(0.215, 0.125, 0.082), vec3(0.310, 0.190, 0.122), g);
  c *= 1.0 - 0.40*pores;
  float grime = fbm1(uv, ivec2(4, 5), 5, 30);
  c *= 0.62 + 0.62*grime;
  float worn = smoothstep(0.62, 0.74, fbm1(uv, ivec2(7, 16), 5, 40));
  c = mix(c, vec3(0.40, 0.29, 0.20)*(0.7 + 0.5*g), worn*0.55);
  float ln = abs(fract(uv.y*9.0 + fbm(uv, ivec2(4, 3), 2, 50)*0.8) - 0.5);
  float scr = (1.0 - smoothstep(0.0, 0.006, ln))*smoothstep(0.58, 0.70, fbm1(uv, ivec2(6), 3, 55));
  c = mix(c, vec3(0.42, 0.32, 0.23), scr*0.4);
  s.c = c; s.h = 0.00018*g - 0.00026*pores - 0.0002*worn - 0.0002*scr + 0.0004*fbm(uv, ivec2(3, 8), 3, 60);
  s.r = 0.50 + 0.18*(1.0 - g) + 0.22*worn + 0.14*(1.0 - grime);
}`,
  },
  ceiling: {
    desc: '얼룩진 회벽 천장', size: [3.2, 3.2], res: 1,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float blot = fbm1(uv, ivec2(3), 6, 1), fine = fbm1(uv, ivec2(48), 4, 10);
  vec3 c = mix(vec3(0.745, 0.722, 0.645), vec3(0.685, 0.648, 0.555), smoothstep(0.28, 0.74, blot));
  c *= 0.90 + 0.20*fine;
  c *= 0.96 + 0.08*fbm1(uv, ivec2(11, 14), 5, 14);
  float rim; float st = stain(uv, ivec2(2, 3), 20, 0.58, rim);
  c *= mix(vec3(1.0), vec3(0.78, 0.67, 0.53), st*0.45);
  c *= mix(vec3(1.0), vec3(0.68, 0.57, 0.44), rim*0.40);
  // 한 방향으로 결이 진 곰팡이와 들뜬 칠
  vec2 q = uv + 0.03*vec2(fbm(uv, ivec2(6), 3, 41), fbm(uv, ivec2(6), 3, 42));
  float zone = smoothstep(0.40, 0.66, fbm1(uv, ivec2(3), 4, 44));
  float mold = smoothstep(0.56, 0.74, fbm1(q, ivec2(8, 30), 5, 40))*zone;
  c *= mix(vec3(1.0), vec3(0.70, 0.65, 0.57), mold*0.16);
  float fl = fbm1(q, ivec2(10, 26), 6, 50) + 0.10*zone;
  float peel = smoothstep(0.935, 0.950, fl), lip = band(fl, 0.920, 0.026)*(1.0 - peel);
  c = mix(c, vec3(0.46, 0.405, 0.325)*(0.75 + 0.5*fine), peel*0.70);
  c = mix(c, c*1.18, lip*0.6);
  // 실금
  vec2 k = uv + 0.030*vec2(fbm(uv, ivec2(9), 5, 60), fbm(uv, ivec2(9), 5, 65));
  vec3 v = voro(k, ivec2(3), 70);
  float crack = (1.0 - smoothstep(0.0, 0.007, v.y - v.x))*smoothstep(0.54, 0.64, fbm1(uv, ivec2(4), 3, 75));
  c *= 1.0 - 0.45*crack;
  s.c = c;
  s.h = 0.0022*fbm(q, ivec2(9, 14), 4, 80) + 0.0009*fbm(uv, ivec2(26), 4, 83) + 0.0003*fine - 0.0008*peel + 0.0008*lip - 0.0012*crack;
  s.r = 0.93;
}`,
  },
  doorPaint: {
    desc: '칠 벗겨진 크림색 문. 칠 결 방향은 v', size: [1.0, 2.1], res: 1,
    glsl: WOOD_GRAIN + /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float ring; float g = grain(uv.yx, ivec2(3, 22), 10, ring);
  float brush = fbm1(uv, ivec2(150, 5), 3, 20);
  float blot = fbm1(uv, ivec2(3, 6), 5, 30);
  vec3 paint = mix(vec3(0.672, 0.638, 0.575), vec3(0.632, 0.592, 0.524), smoothstep(0.30, 0.78, blot));
  paint *= 0.90 + 0.16*brush;
  paint *= 0.95 + 0.09*fbm1(uv, ivec2(9, 5), 5, 33);
  float rim; float st = stain(uv, ivec2(3, 5), 35, 0.63, rim);
  paint *= mix(vec3(1.0), vec3(0.74, 0.62, 0.46), max(st*0.30, rim*0.30));
  float dust = smoothstep(0.45, 0.80, fbm1(uv, ivec2(12, 20), 5, 40));
  paint *= 1.0 - 0.08*dust;
  // 세로로 길게 갈라진 칠
  float cr = abs(fract(uv.x*26.0 + fbm(uv, ivec2(18, 5), 3, 45)*2.4) - 0.5);
  float crack = (1.0 - smoothstep(0.0, 0.055, cr))*smoothstep(0.52, 0.66, fbm1(uv, ivec2(10, 7), 4, 48));
  paint *= 1.0 - 0.45*crack;
  // 벗겨짐: 작은 조각 + 큰 덩어리, 아래쪽일수록 많다
  float low = 0.070*(1.0 - smoothstep(0.0, 0.26, uv.y));
  float f1 = fbm1(uv, ivec2(24, 14), 5, 50) + low;
  float f2 = fbm1(uv, ivec2(5, 7), 6, 60) + low*0.6;
  float f3 = fbm1(uv, ivec2(90, 60), 4, 64) + low + 0.10*smoothstep(0.5, 0.7, f2);
  float chip = max(smoothstep(0.985, 0.992, f1), smoothstep(0.955, 0.962, f2));
  float lip = max(band(f1, 0.970, 0.024), band(f2, 0.944, 0.014))*(1.0 - chip);
  float primer = max(smoothstep(0.945, 0.953, f1), smoothstep(0.920, 0.926, f2))*(1.0 - chip);
  vec3 wood = mix(vec3(0.245, 0.160, 0.105), vec3(0.360, 0.255, 0.175), g);
  vec3 c = mix(paint, vec3(0.505, 0.455, 0.375)*(0.85 + 0.2*brush), primer*0.8);
  c = mix(c, c*1.10, lip*0.5);
  c = mix(c, wood, chip);
  s.c = c;
  s.h = 0.00010*brush + 0.00035*fbm(uv, ivec2(12, 6), 4, 70) - 0.0007*chip + 0.0004*lip - 0.0005*crack*(1.0 - chip) + 0.0001*g*chip;
  s.r = mix(0.58 + 0.16*dust + 0.10*(1.0 - brush), 0.86, max(chip, primer*0.6));
}`,
  },
  trimPaint: {
    desc: '칠 벗겨진 크림색 몰딩/걸레받이. 길이 방향은 u', size: [1.6, 0.8], res: 0.5, seed: 2,
    glsl: WOOD_GRAIN + /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float ring; float g = grain(uv, ivec2(3, 20), 10, ring);
  float brush = fbm1(uv, ivec2(6, 90), 3, 20);
  float blot = fbm1(uv, ivec2(5, 3), 5, 30);
  vec3 paint = mix(vec3(0.660, 0.640, 0.590), vec3(0.550, 0.522, 0.470), smoothstep(0.30, 0.78, blot));
  paint *= 0.80 + 0.30*brush;
  float dust = smoothstep(0.42, 0.78, fbm1(uv, ivec2(18, 10), 5, 40));
  paint *= 1.0 - 0.13*dust;
  float f1 = fbm1(uv, ivec2(20, 16), 5, 50), f2 = fbm1(uv, ivec2(6, 5), 6, 60);
  float f3 = fbm1(uv, ivec2(70, 60), 4, 64) + 0.10*smoothstep(0.5, 0.7, f2);
  float chip = max(max(smoothstep(0.965, 0.973, f1), smoothstep(0.950, 0.958, f2)), smoothstep(0.975, 0.988, f3)*0.7);
  float lip = max(band(f1, 0.950, 0.022), band(f2, 0.939, 0.014))*(1.0 - chip);
  float fl = fbm1(uv, ivec2(44, 90), 5, 66) + 0.16*smoothstep(0.50, 0.75, f2);
  chip = max(chip, smoothstep(0.930, 0.960, fl)*0.7);
  vec3 wood = mix(vec3(0.215, 0.140, 0.092), vec3(0.330, 0.230, 0.155), g);
  vec3 c = mix(mix(paint, paint*1.12, lip*0.5), wood, chip);
  s.c = c;
  s.h = 0.0001*brush + 0.0003*fbm(uv, ivec2(8, 6), 4, 70) - 0.0007*chip + 0.0004*lip;
  s.r = mix(0.62 + 0.18*dust, 0.88, chip);
}`,
  },
  ironRust: {
    desc: '녹슨 철문 (청회색 칠 + 녹)', size: [1.0, 2.1], res: 0.5, normal: 1.1,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float blot = fbm1(uv, ivec2(3, 6), 5, 1), fine = fbm1(uv, ivec2(60, 120), 3, 8);
  vec3 paint = mix(vec3(0.255, 0.285, 0.305), vec3(0.185, 0.205, 0.215), blot)*(0.92 + 0.14*fine);
  paint *= 1.0 - 0.25*smoothstep(0.5, 0.8, fbm1(uv, ivec2(40, 3), 4, 14));
  float low = 0.13*(1.0 - smoothstep(0.0, 0.30, uv.y));
  float f = fbm1(uv, ivec2(5, 9), 6, 20) + low;
  float pit = fbm1(uv, ivec2(34, 70), 4, 30);
  float rust = smoothstep(0.645, 0.725, f + 0.10*(pit - 0.5));
  float lip = band(f, 0.662, 0.022)*(1.0 - rust);
  // 녹물이 아래로 흐른 자국
  float run = 0.0;
  for (int i = 1; i <= 6; i++){
    float d = float(i)*0.022;
    run += smoothstep(0.66, 0.74, fbm1(vec2(uv.x + 0.004*fbm(uv, ivec2(20, 8), 2, 44), uv.y + d), ivec2(5, 9), 4, 20) + low)*(1.0 - float(i)/7.0);
  }
  run = sat(run*0.30)*(0.55 + 0.45*fbm1(uv, ivec2(70, 4), 3, 40));
  vec3 rc = mix(vec3(0.190, 0.140, 0.102), vec3(0.100, 0.080, 0.066), pit);
  rc = mix(rc, vec3(0.270, 0.188, 0.130), smoothstep(0.60, 0.80, fbm1(uv, ivec2(18, 36), 4, 50))*0.7);
  vec3 c = mix(paint, paint*vec3(0.80, 0.52, 0.32), run*0.85);
  c = mix(c, c*1.15, lip*0.5);
  c = mix(c, rc, rust);
  float scr = (1.0 - smoothstep(0.0, 0.004, abs(fract(uv.y*7.0 + 1.2*uv.x + fbm(uv, ivec2(3), 2, 60)*0.7) - 0.5)))*smoothstep(0.58, 0.68, fbm1(uv, ivec2(4, 8), 3, 63));
  c = mix(c, vec3(0.42, 0.40, 0.36), scr*0.5*(1.0 - rust));
  s.c = c;
  s.h = 0.0003*fine + 0.0010*lip + rust*(0.0014*(pit - 0.5) - 0.0002) - 0.0002*scr;
  s.r = mix(0.50 + 0.14*blot, 0.92, max(rust, run*0.5)); s.m = 0.15*(1.0 - rust);
}`,
  },
  tile: {
    desc: '때 낀 흰 벽 타일 (10cm)', size: [1.2, 1.2], res: 0.5,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  const float N = 12.0;
  vec2 q = uv*N; vec2 f = fract(q); ivec2 id = ivec2(floor(q));
  vec3 r0 = h3(id, 1);
  float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))*0.1;
  float grout = 1.0 - smoothstep(0.0014, 0.0022, e);
  float blot = fbm1(uv, ivec2(3), 5, 10);
  vec3 c = vec3(0.660, 0.650, 0.590)*(0.90 + 0.14*r0.x);
  c = mix(c, vec3(0.555, 0.515, 0.400), smoothstep(0.42, 0.75, blot)*0.6);
  c *= 1.0 - 0.32*exp(-e/0.007)*smoothstep(0.35, 0.65, fbm1(uv, ivec2(8), 4, 16));
  float run = smoothstep(0.58, 0.80, fbm1(uv, ivec2(34, 2), 4, 18));
  c *= mix(vec3(1.0), vec3(0.68, 0.54, 0.36), run*0.55);
  float craze = 1.0 - smoothstep(0.0, 0.030, abs(voro(uv + 0.004*fbm(uv, ivec2(40), 2, 22), ivec2(70), 20).y - voro(uv + 0.004*fbm(uv, ivec2(40), 2, 22), ivec2(70), 20).x));
  c *= 1.0 - 0.10*craze;
  // 금 간 타일
  float ck = abs(dot(f - 0.5, normalize(r0.yz - 0.5)) + 0.10*fbm(uv, ivec2(30), 3, 25));
  float crack = step(0.86, r0.x)*(1.0 - smoothstep(0.004, 0.016, ck));
  c *= 1.0 - 0.7*crack;
  float missing = step(0.988, r0.y);
  vec3 gc = mix(vec3(0.340, 0.310, 0.250), vec3(0.110, 0.105, 0.085), smoothstep(0.35, 0.65, fbm1(uv, ivec2(6), 5, 30)));
  c = mix(c, gc, grout);
  c = mix(c, vec3(0.33, 0.30, 0.255)*(0.7 + 0.6*fbm1(uv, ivec2(50), 3, 33)), missing*(1.0 - grout));
  s.c = c;
  s.h = -0.0016*grout - 0.0008*exp(-e/0.0016) + 0.0006*(r0.z - 0.5) - 0.0010*crack - 0.0025*missing;
  s.r = mix(0.20 + 0.36*smoothstep(0.40, 0.75, blot) + 0.12*run, 0.94, max(grout, missing));
}`,
  },
  tileEntry: {
    desc: '현관 바닥 타일 (20cm, 때 낀 베이지)', size: [1.6, 1.6], res: 0.5, seed: 3,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  const float N = 8.0;
  vec2 q = uv*N; vec2 f = fract(q); ivec2 id = ivec2(floor(q));
  vec3 r0 = h3(id, 1);
  float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))*0.2;
  float grout = 1.0 - smoothstep(0.0020, 0.0032, e);
  float blot = fbm1(uv, ivec2(3), 6, 10), fine = fbm1(uv, ivec2(60), 4, 14);
  vec3 c = mix(vec3(0.610, 0.555, 0.445), vec3(0.510, 0.450, 0.345), r0.x)*(0.86 + 0.26*fine);
  c *= 1.0 - 0.28*smoothstep(0.45, 0.85, blot);
  float ck = abs(dot(f - 0.5, normalize(r0.yz - 0.5)) + 0.12*fbm(uv, ivec2(24), 3, 25));
  float crack = step(0.80, r0.x)*(1.0 - smoothstep(0.002, 0.009, ck));
  c *= 1.0 - 0.7*crack;
  c = mix(c, vec3(0.120, 0.108, 0.086), grout*0.9);
  s.c = c;
  s.h = -0.0018*grout - 0.0008*exp(-e/0.0022) + 0.0009*(r0.z - 0.5) - 0.0010*crack + 0.0002*fine;
  s.r = mix(0.42 + 0.34*blot, 0.95, grout);
}`,
  },
  tileYellow: {
    desc: '빛바랜 노란 벽 타일 (15cm). 주방 싱크대 벽', size: [1.2, 1.2], res: 0.5, seed: 11,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  const float N = 8.0;
  vec2 q = uv*N; vec2 f = fract(q); ivec2 id = ivec2(floor(q));
  vec3 r0 = h3(id, 1);
  float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))*0.15;
  float grout = 1.0 - smoothstep(0.0014, 0.0022, e);
  float blot = fbm1(uv, ivec2(3), 5, 10);
  vec3 c = vec3(0.700, 0.625, 0.385)*(0.90 + 0.14*r0.x);
  c = mix(c, vec3(0.600, 0.505, 0.285), smoothstep(0.42, 0.75, blot)*0.6);
  c *= 1.0 - 0.32*exp(-e/0.007)*smoothstep(0.35, 0.65, fbm1(uv, ivec2(8), 4, 16));
  float run = smoothstep(0.58, 0.80, fbm1(uv, ivec2(34, 2), 4, 18));
  c *= mix(vec3(1.0), vec3(0.68, 0.54, 0.36), run*0.55);
  float craze = 1.0 - smoothstep(0.0, 0.030, abs(voro(uv + 0.004*fbm(uv, ivec2(40), 2, 22), ivec2(70), 20).y - voro(uv + 0.004*fbm(uv, ivec2(40), 2, 22), ivec2(70), 20).x));
  c *= 1.0 - 0.10*craze;
  // 금 간 타일
  float ck = abs(dot(f - 0.5, normalize(r0.yz - 0.5)) + 0.10*fbm(uv, ivec2(30), 3, 25));
  float crack = step(0.86, r0.x)*(1.0 - smoothstep(0.004, 0.016, ck));
  c *= 1.0 - 0.7*crack;
  float missing = step(0.995, r0.y);
  vec3 gc = mix(vec3(0.360, 0.330, 0.250), vec3(0.150, 0.135, 0.095), smoothstep(0.35, 0.65, fbm1(uv, ivec2(6), 5, 30)));
  c = mix(c, gc, grout);
  c = mix(c, vec3(0.33, 0.30, 0.255)*(0.7 + 0.6*fbm1(uv, ivec2(50), 3, 33)), missing*(1.0 - grout));
  s.c = c;
  s.h = -0.0016*grout - 0.0008*exp(-e/0.0016) + 0.0006*(r0.z - 0.5) - 0.0010*crack - 0.0025*missing;
  s.r = mix(0.20 + 0.36*smoothstep(0.40, 0.75, blot) + 0.12*run, 0.94, max(grout, missing));
}`,
  },
  tileGreen: {
    desc: '금 간 초록 벽 타일 (20cm). 욕실 벽', size: [1.6, 1.6], res: 0.5, seed: 12,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  const float N = 8.0;
  vec2 q = uv*N; vec2 f = fract(q); ivec2 id = ivec2(floor(q));
  vec3 r0 = h3(id, 1);
  float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))*0.2;
  float grout = 1.0 - smoothstep(0.0014, 0.0022, e);
  float blot = fbm1(uv, ivec2(3), 5, 10);
  vec3 c = vec3(0.445, 0.540, 0.462)*(0.90 + 0.14*r0.x);
  c = mix(c, vec3(0.365, 0.430, 0.355), smoothstep(0.42, 0.75, blot)*0.6);
  c *= 1.0 - 0.32*exp(-e/0.007)*smoothstep(0.35, 0.65, fbm1(uv, ivec2(8), 4, 16));
  float run = smoothstep(0.58, 0.80, fbm1(uv, ivec2(34, 2), 4, 18));
  c *= mix(vec3(1.0), vec3(0.68, 0.54, 0.36), run*0.25);
  float craze = 1.0 - smoothstep(0.0, 0.030, abs(voro(uv + 0.004*fbm(uv, ivec2(40), 2, 22), ivec2(70), 20).y - voro(uv + 0.004*fbm(uv, ivec2(40), 2, 22), ivec2(70), 20).x));
  c *= 1.0 - 0.10*craze;
  // 금 간 타일
  float ck = abs(dot(f - 0.5, normalize(r0.yz - 0.5)) + 0.10*fbm(uv, ivec2(30), 3, 25));
  float crack = step(0.86, r0.x)*(1.0 - smoothstep(0.004, 0.016, ck));
  c *= 1.0 - 0.7*crack;
  float missing = step(0.985, r0.y);
  vec3 gc = mix(vec3(0.190, 0.200, 0.165), vec3(0.075, 0.080, 0.065), smoothstep(0.35, 0.65, fbm1(uv, ivec2(6), 5, 30)));
  c = mix(c, gc, grout);
  c = mix(c, vec3(0.27, 0.275, 0.25)*(0.7 + 0.6*fbm1(uv, ivec2(50), 3, 33)), missing*(1.0 - grout));
  s.c = c;
  s.h = -0.0016*grout - 0.0008*exp(-e/0.0016) + 0.0006*(r0.z - 0.5) - 0.0010*crack - 0.0025*missing;
  s.r = mix(0.20 + 0.36*smoothstep(0.40, 0.75, blot) + 0.12*run, 0.94, max(grout, missing));
}`,
  },
  tileGreenFloor: {
    desc: '작은 초록 바닥 타일 (5cm). 욕실 바닥', size: [0.8, 0.8], res: 0.5, seed: 13,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  const float N = 16.0;
  vec2 q = uv*N; vec2 f = fract(q); ivec2 id = ivec2(floor(q));
  vec3 r0 = h3(id, 1);
  float e = min(min(f.x, 1.0 - f.x), min(f.y, 1.0 - f.y))*0.05;
  float grout = 1.0 - smoothstep(0.0014, 0.0022, e);
  float blot = fbm1(uv, ivec2(3), 5, 10);
  vec3 c = vec3(0.330, 0.405, 0.345)*(0.90 + 0.14*r0.x);
  c = mix(c, vec3(0.240, 0.285, 0.240), smoothstep(0.42, 0.75, blot)*0.6);
  c *= 1.0 - 0.32*exp(-e/0.007)*smoothstep(0.35, 0.65, fbm1(uv, ivec2(8), 4, 16));
  float run = smoothstep(0.58, 0.80, fbm1(uv, ivec2(34, 2), 4, 18));
  c *= mix(vec3(1.0), vec3(0.68, 0.54, 0.36), run*0.0);
  float craze = 1.0 - smoothstep(0.0, 0.030, abs(voro(uv + 0.004*fbm(uv, ivec2(40), 2, 22), ivec2(70), 20).y - voro(uv + 0.004*fbm(uv, ivec2(40), 2, 22), ivec2(70), 20).x));
  c *= 1.0 - 0.10*craze;
  // 금 간 타일
  float ck = abs(dot(f - 0.5, normalize(r0.yz - 0.5)) + 0.10*fbm(uv, ivec2(30), 3, 25));
  float crack = step(0.86, r0.x)*(1.0 - smoothstep(0.004, 0.016, ck));
  c *= 1.0 - 0.7*crack;
  float missing = step(0.988, r0.y);
  vec3 gc = mix(vec3(0.150, 0.155, 0.125), vec3(0.055, 0.058, 0.046), smoothstep(0.35, 0.65, fbm1(uv, ivec2(6), 5, 30)));
  c = mix(c, gc, grout);
  c = mix(c, vec3(0.27, 0.275, 0.25)*(0.7 + 0.6*fbm1(uv, ivec2(50), 3, 33)), missing*(1.0 - grout));
  s.c = c;
  s.h = -0.0016*grout - 0.0008*exp(-e/0.0016) + 0.0006*(r0.z - 0.5) - 0.0010*crack - 0.0025*missing;
  s.r = mix(0.26 + 0.40*smoothstep(0.40, 0.75, blot) + 0.12*run, 0.94, max(grout, missing));
}`,
  },
  plaster: {
    desc: '회벽. 벽지 없는 벽, 창 안쪽 마감', size: [2.4, 2.4], res: 0.5, seed: 6,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float blot = fbm1(uv, ivec2(3), 6, 1), fine = fbm1(uv, ivec2(50), 4, 10);
  vec3 c = mix(vec3(0.540, 0.510, 0.440), vec3(0.420, 0.380, 0.305), smoothstep(0.3, 0.72, blot))*(0.84 + 0.30*fine);
  float run = smoothstep(0.56, 0.82, fbm1(uv, ivec2(26, 2), 4, 18));
  c *= mix(vec3(1.0), vec3(0.62, 0.52, 0.40), run*0.55);
  vec2 q = uv + 0.022*vec2(fbm(uv, ivec2(9), 4, 60), fbm(uv, ivec2(9), 4, 65));
  vec3 v = voro(q, ivec2(4), 70);
  float crack = (1.0 - smoothstep(0.0, 0.012, v.y - v.x))*smoothstep(0.46, 0.58, fbm1(uv, ivec2(3), 3, 75));
  float fl = fbm1(uv, ivec2(5), 6, 50); float peel = smoothstep(0.685, 0.692, fl);
  c = mix(c, vec3(0.375, 0.335, 0.285)*(0.7 + 0.6*fine), peel*0.8);
  c *= 1.0 - 0.6*crack;
  s.c = c; s.h = 0.0014*fbm(uv, ivec2(9), 5, 80) + 0.0004*fine - 0.0016*peel - 0.0016*crack; s.r = 0.94;
}`,
  },
  fabric: {
    desc: '낡은 천 (소파, 쿠션). 색은 variant 로 바꾼다', size: [0.4, 0.4], res: 0.5,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  vec2 n = vec2(200.0, 200.0); vec2 q = uv*n; vec2 f = fract(q) - 0.5; vec2 id = floor(q);
  float over = mod(id.x + id.y, 2.0);
  float wx = sqrt(max(0.0, 1.0 - 3.2*f.y*f.y)), wy = sqrt(max(0.0, 1.0 - 3.2*f.x*f.x));
  float w = over < 0.5 ? wx : wy;
  float thr = over < 0.5 ? h1(ivec2(int(id.y), 0), 1) : h1(ivec2(0, int(id.x)), 2);
  float blot = fbm1(uv, ivec2(2), 5, 10), fuzz = fbm1(uv, ivec2(50), 3, 14);
  vec3 c = vec3(0.510, 0.440, 0.345)*(0.62 + 0.42*w)*(0.88 + 0.22*thr);
  c *= 0.74 + 0.44*blot; c *= 0.92 + 0.16*fuzz;
  s.c = c; s.h = 0.00030*w + 0.0005*fbm(uv, ivec2(4), 3, 20) + 0.00012*fuzz; s.r = 0.96;
}`,
  },
  upholstery: {
    desc: '소파 겉감. fabric 과 결은 같고 큰 얼룩이 없다(얼룩은 꼭짓점 색으로 칠한다)', size: [0.4, 0.4], res: 0.5,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  vec2 n = vec2(200.0, 200.0); vec2 q = uv*n; vec2 f = fract(q) - 0.5; vec2 id = floor(q);
  float over = mod(id.x + id.y, 2.0);
  float wx = sqrt(max(0.0, 1.0 - 3.2*f.y*f.y)), wy = sqrt(max(0.0, 1.0 - 3.2*f.x*f.x));
  float w = over < 0.5 ? wx : wy;
  float thr = over < 0.5 ? h1(ivec2(int(id.y), 0), 1) : h1(ivec2(0, int(id.x)), 2);
  float fuzz = fbm1(uv, ivec2(50), 3, 14);
  vec3 c = vec3(0.485, 0.432, 0.350)*(0.66 + 0.38*w)*(0.90 + 0.18*thr);
  c *= 0.90 + 0.18*fuzz;
  s.c = c; s.h = 0.00030*w + 0.00010*fuzz; s.r = 0.96;
}`,
  },
  paper: {
    desc: '누렇게 바랜 종이 (메모, 신문, 상자)', size: [0.42, 0.42], res: 0.5,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float fib = fbm1(uv, ivec2(90, 60), 4, 1), blot = fbm1(uv, ivec2(2), 5, 8);
  vec3 c = mix(vec3(0.735, 0.690, 0.580), vec3(0.610, 0.530, 0.395), smoothstep(0.35, 0.75, blot))*(0.93 + 0.12*fib);
  float rim; float st = stain(uv, ivec2(3), 20, 0.62, rim);
  c *= mix(vec3(1.0), vec3(0.82, 0.71, 0.54), max(st*0.5, rim*0.5));
  vec3 v = voro(uv + 0.05*vec2(fbm(uv, ivec2(4), 2, 30), fbm(uv, ivec2(4), 2, 33)), ivec2(4), 35);
  float fold = 1.0 - smoothstep(0.0, 0.05, v.y - v.x);
  c *= 1.0 - 0.10*fold;
  s.c = c; s.h = 0.0004*(1.0 - fold)*fbm1(uv, ivec2(3), 3, 40) + 0.00004*fib + 0.0003*v.x; s.r = 0.92;
}`,
  },
  metal: {
    desc: '긁히고 녹이 앉은 회색 금속', size: [0.8, 0.8], res: 0.5,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float brush = fbm1(uv, ivec2(4, 200), 3, 1), blot = fbm1(uv, ivec2(4), 5, 8);
  float rust = smoothstep(0.62, 0.70, fbm1(uv, ivec2(7), 6, 20));
  vec3 c = vec3(0.500, 0.490, 0.465)*(0.80 + 0.28*brush);
  c *= 0.66 + 0.5*blot;
  c = mix(c, mix(vec3(0.330, 0.175, 0.090), vec3(0.175, 0.095, 0.060), fbm1(uv, ivec2(40), 3, 26)), rust);
  s.c = c; s.h = 0.00004*brush + 0.0006*rust*fbm1(uv, ivec2(60), 3, 30);
  s.r = mix(0.38 + 0.26*(1.0 - blot) + 0.10*brush, 0.92, rust); s.m = 0.95*(1.0 - rust);
}`,
  },
  brass: {
    desc: '변색된 황동 (손잡이, 액자 고리)', size: [0.3, 0.3], res: 0.25,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float blot = fbm1(uv, ivec2(4), 5, 1), fine = fbm1(uv, ivec2(40), 3, 8);
  vec3 c = mix(vec3(0.600, 0.445, 0.235), vec3(0.245, 0.170, 0.095), smoothstep(0.34, 0.66, blot))*(0.86 + 0.22*fine);
  s.c = c; s.h = 0.0001*fine; s.r = 0.34 + 0.34*smoothstep(0.35, 0.65, blot); s.m = 0.92 - 0.35*smoothstep(0.45, 0.7, blot);
}`,
  },
  plastic: {
    desc: '누렇게 변한 플라스틱 (스위치, 가전)', size: [0.4, 0.4], res: 0.25,
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float blot = fbm1(uv, ivec2(3), 5, 1), fine = fbm1(uv, ivec2(110), 2, 8);
  vec3 c = mix(vec3(0.640, 0.600, 0.505), vec3(0.520, 0.460, 0.350), blot)*(0.95 + 0.08*fine);
  float scr = (1.0 - smoothstep(0.0, 0.010, abs(fract(uv.y*6.0 + uv.x*2.0 + fbm(uv, ivec2(3), 2, 12)) - 0.5)))*smoothstep(0.55, 0.68, fbm1(uv, ivec2(5), 3, 15));
  c *= 1.0 - 0.22*scr; c *= 1.0 - 0.30*smoothstep(0.55, 0.85, fbm1(uv, ivec2(8), 5, 20));
  s.c = c; s.h = 0.00003*fine - 0.00006*scr; s.r = 0.46 + 0.16*blot + 0.15*scr;
}`,
  },
  glass: {
    desc: '더러운 유리창 (투명)', size: [1.2, 2.2], res: 0.5, alpha: true,
    params: { transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, envMapIntensity: 2.5 }, // 납작한 유리는 앞뒤를 따로 그릴 것이 없다
    glsl: /* glsl */`
void surface(vec2 uv, vec2 m, inout Surf s){
  float film = fbm1(uv, ivec2(3, 5), 6, 1);
  float run = smoothstep(0.52, 0.80, fbm1(uv, ivec2(60, 2), 4, 10))*(0.35 + 0.65*fbm1(uv, ivec2(8, 6), 4, 16));
  vec3 v = voro(uv, ivec2(60, 110), 20);
  float drop = (1.0 - smoothstep(0.12, 0.30, v.x))*step(0.72, v.z);
  float low = 1.0 - smoothstep(0.0, 0.25, uv.y);
  float d = 0.060 + 0.17*smoothstep(0.38, 0.80, film) + 0.17*run + 0.10*drop + 0.16*low*film;
  s.c = vec3(0.40, 0.41, 0.38)*(0.75 + 0.5*film); s.a = d; s.r = 0.10 + 0.55*sat(d*2.2);
}`,
  },
};

// 텍스처를 새로 굽지 않고 다른 재질을 물들여 만드는 이름들
const TINTS = {
  frameGrey: { desc: '회색 칠 창틀', base: 'trimPaint', color: [0.59, 0.635, 0.665], roughness: 0.80 },
  ceilingHall: { desc: '복도 천장 (잿빛)', base: 'ceiling', color: [0.98, 1.0, 1.0] },
  woodRed: { desc: '붉은 옻칠 목재 (거실 탁자)', base: 'woodDark', color: [1.75, 0.82, 0.62], roughness: 0.62 },
  woodLight: { desc: '밝은 목재 (서랍장, 책상)', base: 'woodDark', color: [2.0, 1.95, 1.75], roughness: 1.05 },
  wallpaperBlue: { desc: '푸르게 바랜 방 벽지', base: 'wallpaper', color: [0.80, 0.93, 1.02] },
  wallpaperGreen: { desc: '풀빛으로 바랜 방 벽지', base: 'wallpaper', color: [0.84, 0.96, 0.80] },
  wallpaperRose: { desc: '분홍빛으로 바랜 방 벽지', base: 'wallpaper', color: [1.06, 0.89, 0.86] },
  fabricDark: { desc: '어두운 천 (이불, 외투)', base: 'fabric', color: [0.34, 0.34, 0.38] },
  curtain: { desc: '때 묻은 커튼 천', base: 'fabric', color: [1.05, 1.08, 1.02], side: THREE.DoubleSide },
  metalDark: { desc: '검게 칠한 금속 (손전등, 배관)', base: 'metal', color: [0.16, 0.16, 0.165], roughness: 0.95 },
  rubber: { desc: '검은 고무, 전선 피복', base: 'plastic', color: [0.045, 0.045, 0.05], roughness: 1.25 },
};

/* ------------------------------------------------------------------ 굽기 */

export function createMaterials(renderer, { textureSize = 1024, anisotropy = 4 } = {}) {
  const gl = renderer.getContext();
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; scene.add(quad);
  const maxSize = Math.min(renderer.capabilities.maxTextureSize, 4096);
  let base = textureSize, aniso = anisotropy;

  const normalPass = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: NORMAL_FRAG,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: { tA: { value: null }, tB: { value: null }, uSize: { value: new THREE.Vector2() }, uStrength: { value: 1 } },
  });

  const copyPass = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tA: { value: null } },
    fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tA; void main(){ o = texture(tA, vUv); }',
  });

  const baked = new Map();     // 이름 -> { def, map, orm, normal }
  const materials = new Map(); // 이름 -> Material
  const variants = [];

  const sizeOf = (def) => {
    const px = Math.max(128, Math.min(maxSize, def.max || maxSize, base*(def.res || 1)));
    return Math.round(px);
  };

  function setupTexture(tex, def, colorSpace) {
    tex.colorSpace = colorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy());
    tex.repeat.set(1/def.size[0], 1/def.size[1]); // UV 1 = 1m
  }

  function draw(target, material) {
    const prev = renderer.getRenderTarget();
    const autoClear = renderer.autoClear, shadow = renderer.shadowMap.enabled;
    renderer.autoClear = false; renderer.shadowMap.enabled = false;
    quad.material = material;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(prev);
    renderer.autoClear = autoClear; renderer.shadowMap.enabled = shadow;
  }

  function bake(name) {
    const entry = baked.get(name);
    const { def, map, orm, normal } = entry;
    const px = sizeOf(def), py = Math.min(maxSize, px*(def.tall || 1)); // tall: 세로로 긴 텍스처
    if (map.width !== px || map.height !== py) { map.setSize(px, py); normal?.setSize(px, py); orm.setSize(px >> 1, py >> 1); }
    for (const t of [map, orm, normal]) if (t) t.texture.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy());
    // 색과 높이를 한 번에 그려 법선을 만든 뒤 색은 그대로, 거칠기는 절반 크기로 옮겨 담고 버린다. 거칠기는 천천히 변해 절반이어도 차이가 보이지 않는다
    const mrt = new THREE.WebGLRenderTarget(px, py, { count: 2, depthBuffer: false }); mrt.textures[0].colorSpace = THREE.SRGBColorSpace;
    const pass = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: LIB + def.glsl + MAIN,
      defines: def.alpha ? { ALPHA: 1 } : {},
      depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { uSize: { value: new THREE.Vector2(...def.size) }, uSeed: { value: def.seed || 0 } },
    });
    draw(mrt, pass);
    pass.dispose();
    if (normal) {
      normalPass.uniforms.tA.value = mrt.textures[0];
      normalPass.uniforms.tB.value = mrt.textures[1];
      normalPass.uniforms.uSize.value.set(...def.size);
      normalPass.uniforms.uStrength.value = def.normal || 1;
      draw(normal, normalPass);
    }
    copyPass.uniforms.tA.value = mrt.textures[0]; draw(map, copyPass);
    copyPass.uniforms.tA.value = mrt.textures[1]; draw(orm, copyPass);
    mrt.dispose();
  }

  function getTextures(name) {
    let entry = baked.get(name);
    if (entry) return entry;
    const def = DEFS[name], px = sizeOf(def), py = Math.min(maxSize, px*(def.tall || 1));
    const map = new THREE.WebGLRenderTarget(px, py, { depthBuffer: false }), orm = new THREE.WebGLRenderTarget(px >> 1, py >> 1, { depthBuffer: false });
    setupTexture(map.texture, def, THREE.SRGBColorSpace);
    setupTexture(orm.texture, def, THREE.NoColorSpace);
    let normal = null;
    if (!def.alpha) {
      normal = new THREE.WebGLRenderTarget(px, py, { depthBuffer: false });
      setupTexture(normal.texture, def, THREE.NoColorSpace);
    }
    entry = { def, map, orm, normal };
    baked.set(name, entry);
    bake(name);
    return entry;
  }

  function build(name) {
    const tint = TINTS[name];
    if (tint) {
      const { base: from, desc, color, ...rest } = tint;
      const m = get(from).clone();
      m.color.setRGB(...color);
      Object.assign(m, rest);
      return m;
    }
    const { def, normal, ...made } = getTextures(name), map = made.map.texture, orm = made.orm.texture;
    const metallic = /s\.m\s*=/.test(def.glsl);
    return new THREE.MeshStandardMaterial({
      map, roughnessMap: orm, roughness: 1,
      metalness: metallic ? 1 : 0, ...(metallic ? { metalnessMap: orm } : {}),
      ...(normal ? { normalMap: normal.texture } : {}),
      ...(def.params || {}),
    });
  }

  function get(name) {
    if (!materials.has(name)) {
      if (!DEFS[name] && !TINTS[name]) throw new Error(`materials: '${name}' 재질이 없습니다. 사용 가능: ${names.join(', ')}`);
      const m = build(name);
      m.name = name;
      materials.set(name, m);
    }
    return materials.get(name);
  }

  // 텍스처는 공유하고 색, 거칠기 등만 다른 복제 재질
  function variant(name, params = {}) {
    const m = get(name).clone();
    const { color, onBeforeCompile, cacheKey, ...rest } = params;
    if (color !== undefined) m.color.multiply(new THREE.Color(color));
    m.setValues(rest);
    if (onBeforeCompile) {
      m.onBeforeCompile = onBeforeCompile;
      m.customProgramCacheKey = () => cacheKey || onBeforeCompile.toString();
    }
    m.name = `${name}*`;
    variants.push(m);
    return m;
  }

  let noiseTexture = null;
  const names = [...Object.keys(DEFS), ...Object.keys(TINTS)];
  const api = {
    get noise() { return (noiseTexture ??= createNoiseTexture()); },
    names,
    describe: () => Object.fromEntries(names.map((n) => [n, (DEFS[n] || TINTS[n]).desc])),
    variant,
    boxUV,
    preload(list = names) { list.forEach(get); },
    // 품질 변경, WebGL 컨텍스트 복구 때 엔진이 부른다. 재질 객체는 그대로 유지된다.
    rebake(opts = {}) {
      base = opts.textureSize ?? base; aniso = opts.anisotropy ?? aniso;
      normalPass.needsUpdate = copyPass.needsUpdate = true;
      for (const name of baked.keys()) bake(name);
    },
    dispose() {
      for (const m of [...materials.values(), ...variants]) m.dispose();
      for (const { map, orm, normal } of baked.values()) { map.dispose(); orm.dispose(); normal?.dispose(); }
      normalPass.dispose(); copyPass.dispose(); tri.dispose(); noiseTexture?.dispose(); noiseTexture = null;
      materials.clear(); baked.clear();
    },
  };
  // materials.wallpaper 처럼 바로 꺼내 쓰는 접근자
  for (const n of names) Object.defineProperty(api, n, { enumerable: true, get: () => get(n) });
  if (!gl.getExtension('EXT_color_buffer_float')) gl.getExtension('EXT_color_buffer_half_float');
  return api;
}

// 이어 붙일 수 있는 128px 노이즈 4장(RGBA). 넓은 면의 반복 무늬를 깨는 데 쓴다.
function createNoiseTexture(n = 128) {
  const data = new Uint8Array(n*n*4);
  let seed = 7;
  const rnd = () => ((seed = (seed*1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const smooth = (t) => t*t*(3 - 2*t);
  for (let c = 0; c < 4; c++) {
    const sum = new Float32Array(n*n);
    let amp = 0.5;
    for (let cells = 4; cells <= 64; cells *= 2, amp *= 0.55) {
      const grid = Float32Array.from({ length: cells*cells }, rnd);
      const at = (x, y) => grid[(y % cells)*cells + (x % cells)];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const fx = x/n*cells, fy = y/n*cells, ix = fx | 0, iy = fy | 0;
        const u = smooth(fx - ix), v = smooth(fy - iy);
        const a = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy))*u;
        const b = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1))*u;
        sum[y*n + x] += (a + (b - a)*v)*amp;
      }
    }
    let lo = Infinity, hi = -Infinity;
    for (const v of sum) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < n*n; i++) data[i*4 + c] = Math.round((sum[i] - lo)/(hi - lo)*255);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// 상자/판 모양 지오메트리에 미터 단위 UV 를 입힌다.
// grain: 'u' 면 각 면의 긴 변을 u(목재 결 방향)로 맞춘다. offset 은 물건마다 무늬를 다르게 할 때.
export function boxUV(geometry, { scale = 1, offset = [0, 0], grain = null } = {}) {
  const g = geometry;
  if (!g.attributes.normal) g.computeVertexNormals();
  g.computeBoundingBox();
  const size = g.boundingBox.getSize(new THREE.Vector3());
  const p = g.attributes.position, n = g.attributes.normal;
  const uv = new Float32Array(p.count*2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v, su, sv;
    if (ax >= ay && ax >= az) { u = p.getZ(i); v = p.getY(i); su = size.z; sv = size.y; }
    else if (ay >= az) { u = p.getX(i); v = p.getZ(i); su = size.x; sv = size.z; }
    else { u = p.getX(i); v = p.getY(i); su = size.x; sv = size.y; }
    if (grain === 'u' && sv > su) [u, v] = [v, u];
    uv[i*2] = u*scale + offset[0]; uv[i*2 + 1] = v*scale + offset[1];
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
