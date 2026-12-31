// 추리 보드 화면의 표면을 만드는 GLSL. surface(p, seed): p 는 미터, 결과는 rgb(sRGB 값) + 높이(0~1).
// 기준은 docs/target/11.png 의 벽, 보드 바탕, 책상이다.

export const NOISE = /* glsl */`
precision highp float;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y)*q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0.0, a = 0.5; mat2 m = mat2(0.8, 0.6, -0.6, 0.8); for (int i = 0; i < 6; i++) { s += a*noise(p); p = m*p*2.03 + 17.1; a *= 0.5; } return s/0.984; }
float ridge(vec2 p){ return 1.0 - abs(noise(p)*2.0 - 1.0); }
float band(float x, float c, float w){ return exp(-pow((x - c)/w, 2.0)); }
float box(vec2 p, vec2 a, vec2 b){ vec2 d = max(a - p, p - b); return max(d.x, d.y); }
`;

// 오래된 벽지. 매끈한 바탕에 옅은 얼룩, 겹겹이 뜯긴 층, 세로 이음매, 드문드문한 금과 못 자국.
const WALL = /* glsl */`
vec4 wall(vec2 p, float seed, float ruin){
  p += seed*7.31;
  vec2 w = p + 0.09*(vec2(fbm(p*2.3 + 3.0), fbm(p*2.3 + 9.0)) - 0.5) + 0.012*(vec2(fbm(p*16.0), fbm(p*16.0 + 5.0)) - 0.5);
  float big = fbm(p*0.95 + 11.0), mid = fbm(w*4.2 + 2.0), fine = fbm(p*46.0), grain = noise(p*520.0), g2 = noise(p*250.0 + 3.0);
  vec3 c = mix(vec3(0.605, 0.560, 0.470), vec3(0.725, 0.682, 0.590), smoothstep(0.30, 0.68, big));
  float h = 0.5;
  // 배어든 때: 넓고 부드럽게, 위쪽에서 흘러내린 세로 자국
  c *= mix(0.83, 1.03, smoothstep(0.28, 0.66, fbm(p*vec2(2.6, 1.7) + 31.0)));
  c *= mix(0.91, 1.0, smoothstep(0.32, 0.58, fbm(vec2(p.x*8.0, p.y*0.7) + 5.0)));
  float olive = smoothstep(0.46, 0.66, fbm(p*1.5 + 61.0)); c = mix(c, c*vec3(0.95, 0.965, 0.91), olive);
  float rust = smoothstep(0.54, 0.70, fbm(w*1.8 + 21.0)); c = mix(c, c*vec3(0.97, 0.91, 0.82), rust*0.8);
  c *= 0.90 + 0.20*mid; c *= 0.945 + 0.11*fine; c *= 0.955 + 0.09*grain;
  h += (mid - 0.5)*0.10 + (fine - 0.5)*0.115 + (grain - 0.5)*0.030 + (g2 - 0.5)*0.045;
  // 겹쳐 뜯긴 층 두 겹. 가장자리는 곳곳에서만 또렷하다.
  float show = smoothstep(0.50, 0.66, fbm(p*2.9 + 80.0));
  float t = fbm(w*vec2(2.1, 1.5) + 91.0), A = smoothstep(0.560, 0.566, t); c = mix(c, c*vec3(0.86, 0.84, 0.80), A*0.55); h -= A*0.045;
  c *= 1.0 - 0.30*band(t, 0.563, 0.0028)*show; h += 0.05*band(t, 0.556, 0.005)*show;
  float t2 = fbm(w*vec2(2.7, 2.2) + 143.0), B = smoothstep(0.605, 0.610, t2); c = mix(c, c*vec3(1.08, 1.07, 1.05), B*0.7); h += B*0.035;
  c *= 1.0 - 0.26*band(t2, 0.606, 0.0026)*show;
  // 이음매: 0.53m 마다 세로로 들뜬 선. 군데군데 벌어진다.
  float k = p.x/0.53 + 0.37, cell = floor(k), sx = (fract(k) - 0.5 + 0.016*(noise(vec2(cell*9.0, p.y*4.0)) - 0.5) + 0.006*(noise(vec2(cell, p.y*30.0)) - 0.5))*0.53;
  float open = smoothstep(0.45, 0.80, noise(vec2(cell*3.7 + 1.0, p.y*1.9 + seed)));
  c *= 1.0 - 0.60*exp(-pow(sx/0.0014, 2.0))*(0.22 + open); h -= 0.16*exp(-pow(sx/0.0020, 2.0))*(0.3 + open); h += 0.12*exp(-pow((sx - 0.007)/0.006, 2.0))*(0.25 + open); c *= 1.0 + 0.10*exp(-pow((sx - 0.006)/0.004, 2.0))*open;
  // 이음매에서 뜯겨 나간 자리: 안쪽은 누런 회벽
  float near = exp(-pow(sx/0.115, 2.0))*(0.25 + 0.75*open), tr = fbm(w*vec2(5.0, 3.0) + 55.0) + near*0.125*(0.7 + ruin) + 0.05*(fbm(p*24.0) - 0.5), cut = 0.735;
  float gone = smoothstep(cut, cut + 0.004, tr);
  c = mix(c, vec3(0.625, 0.555, 0.430)*(0.80 + 0.30*fbm(p*20.0))*(0.90 + 0.2*grain), gone*0.8); c *= 1.0 - 0.55*band(tr, cut + 0.004, 0.0045); c *= 1.0 + 0.16*band(tr, cut - 0.006, 0.006); h = mix(h, 0.34 + 0.16*fbm(p*30.0), gone) + 0.10*band(tr, cut - 0.005, 0.007);
  // 짧은 금
  float cr = ridge(w*6.5 + 13.0), m2 = smoothstep(0.56, 0.68, fbm(p*3.3 + 47.0)), line = smoothstep(0.985, 1.0, cr)*m2; c *= 1.0 - 0.38*line; h -= 0.12*line;
  // 못 자국과 검은 점: 드물게
  float sp = noise(p*58.0 + 7.0)*0.6 + noise(p*131.0 + 2.0)*0.4, where = smoothstep(0.50, 0.70, fbm(p*3.1 + 40.0)); float dot_ = smoothstep(0.895, 0.940, sp + where*0.045); c *= 1.0 - 0.62*dot_; h -= dot_*0.15;
  float moss = smoothstep(0.58, 0.74, fbm(p*vec2(3.5, 2.2) + 120.0))*smoothstep(0.40, 0.70, fbm(p*60.0)); c = mix(c, c*vec3(0.46, 0.45, 0.36), moss*0.30*ruin);
  return vec4(c, h);
}`;

export const SURFACES = {
  wall: `${WALL}\nvec4 surface(vec2 p, float s){ return wall(p, s, 0.6); }`,
  ceiling: `${WALL}\nvec4 surface(vec2 p, float s){ vec4 c = wall(p*0.9 + 31.0, s, 0.2); float g = fbm(p*3.0 + 8.0); return vec4(mix(c.rgb, vec3(dot(c.rgb, vec3(0.33))), 0.25)*(0.62 + 0.5*g), c.a); }`,

  // 사진을 붙인 바탕: 벽 위에 겹쳐 바른 누런 종이와 코르크
  board: `${WALL}
  vec4 surface(vec2 p, float s){
    float a = fbm(p*2.4 + 4.0), g = noise(p*260.0), g2 = noise(p*120.0 + 9.0), m = fbm(p*11.0);
    vec3 c = mix(vec3(0.505, 0.425, 0.315), vec3(0.655, 0.575, 0.450), smoothstep(0.30, 0.68, a));
    c *= 0.78 + 0.28*g + 0.20*(g2 - 0.5); c *= 0.80 + 0.42*m;
    float h = 0.45 + 0.13*(g - 0.5) + 0.16*(g2 - 0.5) + 0.12*(m - 0.5);
    // 뜯어낸 종이 자국: 가운데로 갈수록 많다
    vec2 q = p + 0.05*vec2(fbm(p*6.0), fbm(p*6.0 + 4.0)); float mid = exp(-pow(length((p - vec2(0.743, 0.42))/vec2(0.30, 0.50)), 2.0));
    float t = fbm(q*vec2(6.5, 5.0) + 30.0) + 0.10*(fbm(p*30.0) - 0.5) + mid*0.36, o = smoothstep(0.600, 0.606, t);
    vec3 pale = mix(vec3(0.715, 0.655, 0.545), vec3(0.775, 0.720, 0.610), fbm(p*9.0 + 2.0))*(0.90 + 0.18*fbm(p*40.0));
    c = mix(c, pale, o*0.72); h = mix(h, 0.53 + 0.06*fbm(p*50.0), o); c *= 1.0 - 0.20*band(t, 0.603, 0.004);
    float t3 = fbm(q*vec2(9.0, 7.0) + 77.0) + mid*0.13, o3 = smoothstep(0.690, 0.695, t3); // 붉은 갈색 풀 자국
    c = mix(c, vec3(0.54, 0.42, 0.29)*(0.85 + 0.3*g2), o3*0.45); c *= 1.0 - 0.22*band(t3, 0.692, 0.004);
    float sp = noise(p*70.0 + 3.0)*0.6 + noise(p*150.0 + 12.0)*0.4; c *= 1.0 - 0.65*smoothstep(0.875, 0.92, sp + mid*0.02);
    return vec4(c, h);
  }`,

  // 책상 윗면: 붉은 갈색 옻칠이 닳은 나무. 결은 x 방향
  desk: `
  vec4 surface(vec2 p, float s){
    p += s*3.7; float v = floor(p.y/0.168 + 0.3), f = fract(p.y/0.168 + 0.3);
    vec2 q = vec2(p.x*0.9 + v*4.3, p.y*15.0 + v*9.0); float w = fbm(vec2(p.x*1.7, p.y*5.0) + v), g = fbm(q + vec2(0.0, w*3.2)), g2 = fbm(vec2(p.x*9.0, p.y*210.0)), a = fbm(p*vec2(3.0, 5.0) + 8.0);
    vec3 c = mix(vec3(0.262, 0.160, 0.102), vec3(0.420, 0.278, 0.182), smoothstep(0.22, 0.78, g)*0.75 + 0.25*a); c *= 0.84 + 0.30*g2; c *= 0.93 + 0.14*hash(vec2(v, 2.0));
    float h = 0.5 + 0.08*(g - 0.5) + 0.10*(g2 - 0.5);
    float worn = smoothstep(0.50, 0.74, a + 0.10*(fbm(p*30.0) - 0.5)); c = mix(c, vec3(0.500, 0.385, 0.275)*(0.80 + 0.4*g2), worn*0.60);
    float line = 1.0 - smoothstep(0.0, 0.009, min(f, 1.0 - f)); c *= 1.0 - 0.45*line; h -= 0.20*line;
    vec2 r = p*mat2(0.94, 0.34, -0.34, 0.94); float sc = smoothstep(0.978, 1.0, ridge(vec2(r.x*5.0, r.y*70.0)))*smoothstep(0.52, 0.66, fbm(p*5.0 + 3.0)); c = mix(c, vec3(0.600, 0.480, 0.350), sc*0.55); h -= sc*0.10;
    vec2 r2 = p*mat2(0.80, -0.60, 0.60, 0.80); float s2 = smoothstep(0.980, 1.0, ridge(vec2(r2.x*4.0 + 9.0, r2.y*90.0)))*smoothstep(0.55, 0.68, fbm(p*4.0 + 23.0)); c = mix(c, vec3(0.560, 0.440, 0.315), s2*0.5);
    c *= 1.0 - 0.28*smoothstep(0.60, 0.80, fbm(p*7.0 + 60.0));
    return vec4(c, h);
  }`,

  // 짙은 나무 몰딩과 책상 옆면
  trim: `
  vec4 surface(vec2 p, float s){
    float g = fbm(vec2(p.x*2.2, p.y*46.0) + s*5.0), g2 = fbm(vec2(p.x*9.0, p.y*240.0));
    vec3 c = mix(vec3(0.185, 0.120, 0.080), vec3(0.345, 0.235, 0.155), smoothstep(0.26, 0.74, g))*(0.78 + 0.4*g2);
    float chip = smoothstep(0.66, 0.70, fbm(p*vec2(9.0, 24.0) + 7.0)); c = mix(c, vec3(0.42, 0.29, 0.18), chip*0.35);
    return vec4(c, 0.5 + 0.14*(g - 0.5) + 0.14*(g2 - 0.5) - chip*0.08);
  }`,

  plastic: `
  vec4 surface(vec2 p, float s){
    float g = fbm(p*24.0 + s), k = noise(p*900.0); vec3 c = vec3(0.92)*(0.84 + 0.20*g)*(0.975 + 0.05*k);
    float sc = smoothstep(0.975, 1.0, ridge(vec2(p.x*60.0 + p.y*30.0, p.y*400.0)))*smoothstep(0.5, 0.7, fbm(p*30.0)); c *= 1.0 - sc*0.25; c *= 1.0 - 0.32*smoothstep(0.58, 0.80, fbm(p*18.0 + 9.0));
    return vec4(c, 0.5 + 0.2*(k - 0.5) - sc*0.1);
  }`,

  metal: `
  vec4 surface(vec2 p, float s){
    float g = fbm(p*30.0 + s), l = noise(vec2(p.x*40.0, p.y*1400.0)); vec3 c = vec3(0.86)*(0.78 + 0.3*g)*(0.9 + 0.2*l);
    c = mix(c, vec3(0.38, 0.24, 0.13), smoothstep(0.62, 0.78, fbm(p*42.0 + 5.0))*0.6); return vec4(c, 0.5 + 0.08*(l - 0.5));
  }`,

  fabric: `
  vec4 surface(vec2 p, float s){
    float a = sin(p.x*2600.0)*0.5 + 0.5, b = sin(p.y*2600.0)*0.5 + 0.5, g = fbm(p*20.0 + s), d = fbm(p*vec2(8.0, 8.0) + 40.0);
    vec3 c = vec3(0.92)*(0.74 + 0.36*g)*(0.90 + 0.10*a*b); c = mix(c, vec3(0.55, 0.49, 0.39), smoothstep(0.42, 0.70, d)*0.55);
    return vec4(c, 0.5 + 0.12*(a*b - 0.5) + 0.2*(g - 0.5));
  }`,
};
