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

// 오래된 회벽 위의 벽지. 바탕은 고르고, 세로로 번진 때와 가는 결이 전체를 덮는다. 찢긴 곳은 이음매 둘레에만 둔다.
const WALL = /* glsl */`
vec4 wall(vec2 p, float seed, float ruin){
  p += seed*7.31;
  vec2 w = p + 0.10*(vec2(fbm(p*2.1 + 3.0), fbm(p*2.1 + 9.0)) - 0.5) + 0.016*(vec2(fbm(p*18.0), fbm(p*18.0 + 5.0)) - 0.5);
  float big = fbm(p*0.9 + 11.0), mid = fbm(w*vec2(4.6, 3.4) + 2.0), fib = fbm(vec2(p.x*34.0, p.y*85.0)), fine = fbm(p*70.0), grain = noise(p*430.0), g2 = noise(p*210.0 + 3.0);
  vec3 c = mix(vec3(0.600, 0.553, 0.468), vec3(0.690, 0.645, 0.555), smoothstep(0.28, 0.70, big));
  float h = 0.5;
  // 배어든 때: 넓고 부드럽게, 위에서 흘러내린 세로 자국
  c *= mix(0.86, 1.03, smoothstep(0.25, 0.70, fbm(p*vec2(2.4, 1.5) + 31.0)));
  c *= mix(0.965, 1.01, smoothstep(0.26, 0.62, fbm(vec2(p.x*9.0, p.y*0.8) + 5.0)));
  c *= mix(0.96, 1.02, fbm(vec2(p.x*42.0, p.y*2.3) + 15.0));
  float rust = smoothstep(0.50, 0.74, fbm(w*1.9 + 21.0)); c = mix(c, c*vec3(0.985, 0.925, 0.835), rust*0.8);
  c *= 0.86 + 0.28*mid; c *= 0.93 + 0.14*fib; c *= 0.93 + 0.14*fine; c *= 0.95 + 0.10*grain;
  h += (mid - 0.5)*0.10 + (fib - 0.5)*0.075 + (fine - 0.5)*0.10 + (grain - 0.5)*0.040 + (g2 - 0.5)*0.050;
  // 얇게 벗겨진 겉지: 색 차이는 작고 경계는 군데군데만 보인다
  float t = fbm(w*vec2(2.3, 1.6) + 91.0) + 0.03*(fbm(p*26.0) - 0.5), A = smoothstep(0.585, 0.600, t), show = smoothstep(0.52, 0.70, fbm(p*3.4 + 80.0));
  c = mix(c, c*vec3(0.905, 0.885, 0.850), A*(0.25 + 0.6*show)); h -= A*0.030*show; c *= 1.0 - 0.13*band(t, 0.594, 0.005)*show;
  // 번진 갈색 얼룩
  float m0 = fbm(p*vec2(6.5, 5.0) + 66.0), m1 = smoothstep(0.55, 0.80, m0)*smoothstep(0.46, 0.66, fbm(p*1.6 + 12.0)); c = mix(c, c*vec3(0.70, 0.62, 0.50), m1*0.55);
  // 이음매: 0.53m 마다 세로로 들뜬 선. 군데군데 벌어진다.
  float k = p.x/0.53 + 0.37, cell = floor(k), sx = (fract(k) - 0.5 + 0.020*(noise(vec2(cell*9.0, p.y*4.0)) - 0.5) + 0.007*(noise(vec2(cell, p.y*30.0)) - 0.5))*0.53;
  float open = smoothstep(0.50, 0.86, noise(vec2(cell*3.7 + 1.0, p.y*1.7 + seed)));
  c *= 1.0 - 0.34*exp(-pow(sx/0.0013, 2.0))*(0.18 + open); h -= 0.11*exp(-pow(sx/0.0022, 2.0))*(0.25 + open); h += 0.13*exp(-pow((sx - 0.009)/0.007, 2.0))*(0.15 + open); c *= 1.0 + 0.07*exp(-pow((sx - 0.007)/0.005, 2.0))*open;
  // 이음매에서 뜯겨 나간 자리: 안쪽은 누런 회벽, 찢긴 가장자리가 들려 있다
  float near = exp(-pow(sx/0.095, 2.0))*open, tr = fbm(w*vec2(6.0, 2.6) + 55.0) + near*0.16*(0.7 + ruin) + 0.13*(fbm(p*20.0) - 0.5) + 0.035*(noise(p*150.0) - 0.5), cut = 0.745, gone = smoothstep(cut, cut + 0.008, tr);
  c = mix(c, vec3(0.610, 0.545, 0.440)*(0.80 + 0.36*fbm(p*24.0))*(0.90 + 0.2*grain), gone*0.62); c *= 1.0 - 0.22*band(tr, cut + 0.008, 0.006); c *= 1.0 + 0.10*band(tr, cut - 0.007, 0.006); h = mix(h, 0.36 + 0.16*fbm(p*30.0), gone) + 0.05*band(tr, cut - 0.008, 0.012);
  // 가는 금
  float cr = ridge(w*5.0 + 13.0), m2 = smoothstep(0.60, 0.74, fbm(p*2.7 + 47.0)), line = smoothstep(0.990, 1.0, cr)*m2; c *= 1.0 - 0.26*line; h -= 0.10*line;
  // 못 자국: 아주 드물게
  float sp = noise(p*62.0 + 7.0)*0.62 + noise(p*141.0 + 2.0)*0.38, dot_ = smoothstep(0.900, 0.950, sp + 0.03*smoothstep(0.5, 0.7, fbm(p*3.1 + 40.0))); c *= 1.0 - 0.45*dot_; h -= dot_*0.12;
  float moss = smoothstep(0.56, 0.76, fbm(p*vec2(3.5, 2.2) + 120.0))*smoothstep(0.42, 0.72, fbm(p*60.0)); c = mix(c, c*vec3(0.52, 0.49, 0.40), moss*0.32*ruin);
  return vec4(c, h);
}`;

export const SURFACES = {
  wall: `${WALL}\nvec4 surface(vec2 p, float s){ return wall(p, s, 0.6); }`,
  ceiling: `${WALL}\nvec4 surface(vec2 p, float s){ vec4 c = wall(p*0.9 + 34.6, s, -0.5); float g = fbm(p*3.0 + 8.0); return vec4(mix(c.rgb, vec3(dot(c.rgb, vec3(0.33))), 0.25)*(0.62 + 0.5*g), c.a); }`,

  // 사진을 붙인 바탕: 벽 위에 겹쳐 바른 누런 종이. 벽보다 조금 어둡고 결이 거칠다.
  board: `${WALL}
  vec4 surface(vec2 p, float s){
    float a = fbm(p*2.2 + 4.0), g = noise(p*330.0), g2 = noise(p*150.0 + 9.0), m = fbm(p*12.0), f = fbm(vec2(p.x*30.0, p.y*70.0) + 3.0);
    vec3 c = mix(vec3(0.560, 0.480, 0.368), vec3(0.670, 0.597, 0.480), smoothstep(0.28, 0.70, a));
    c *= 0.90 + 0.13*g + 0.09*(g2 - 0.5); c *= 0.84 + 0.32*m; c *= 0.90 + 0.20*f;
    float h = 0.45 + 0.09*(g - 0.5) + 0.10*(g2 - 0.5) + 0.10*(m - 0.5) + 0.10*(f - 0.5);
    // 흘러내린 갈색 자국
    float run = smoothstep(0.56, 0.76, fbm(vec2(p.x*15.0, p.y*1.9) + 71.0))*smoothstep(0.42, 0.64, fbm(p*3.0 + 17.0)); c = mix(c, c*vec3(0.74, 0.60, 0.45), run*0.62);
    // 뜯어낸 종이 자국: 가운데로 갈수록 많다
    vec2 q = p + 0.05*vec2(fbm(p*6.0), fbm(p*6.0 + 4.0)); float mid = exp(-pow(length((p - vec2(0.743, 0.42))/vec2(0.30, 0.50)), 2.0));
    c = mix(c, vec3(0.700, 0.632, 0.520)*(0.88 + 0.24*fbm(p*36.0)), mid*0.36);
    float t = fbm(q*vec2(7.5, 6.0) + 30.0) + 0.12*(fbm(p*34.0) - 0.5) + mid*0.075, o = smoothstep(0.662, 0.676, t);
    c = mix(c, vec3(0.735, 0.680, 0.578)*(0.88 + 0.24*fbm(p*40.0)), o*0.20); h = mix(h, 0.50 + 0.06*fbm(p*50.0), o); c *= 1.0 - 0.07*band(t, 0.658, 0.010);
    float t3 = fbm(q*vec2(10.0, 8.0) + 77.0) + mid*0.08, o3 = smoothstep(0.705, 0.725, t3); c = mix(c, vec3(0.520, 0.415, 0.300)*(0.85 + 0.3*g2), o3*0.40); // 풀 자국
    float sp = noise(p*76.0 + 3.0)*0.6 + noise(p*160.0 + 12.0)*0.4; c *= 1.0 - 0.45*smoothstep(0.895, 0.945, sp + mid*0.012);
    return vec4(c, h);
  }`,

  // 책상 윗면: 붉은 갈색 옻칠이 닳은 나무. 결은 x 방향
  desk: `
  vec4 surface(vec2 p, float s){
    p += s*3.7; float v = floor(p.y/0.168 + 0.3), f = fract(p.y/0.168 + 0.3);
    vec2 q = vec2(p.x*0.9 + v*4.3, p.y*15.0 + v*9.0); float w = fbm(vec2(p.x*1.7, p.y*5.0) + v), g = fbm(q + vec2(0.0, w*3.2)), g2 = fbm(vec2(p.x*9.0, p.y*210.0)), a = fbm(p*vec2(3.0, 5.0) + 8.0);
    vec3 c = mix(vec3(0.285, 0.200, 0.146), vec3(0.478, 0.350, 0.258), smoothstep(0.22, 0.78, g)*0.75 + 0.25*a); c *= 0.84 + 0.30*g2; c *= 0.93 + 0.14*hash(vec2(v, 2.0));
    float h = 0.5 + 0.08*(g - 0.5) + 0.10*(g2 - 0.5);
    float worn = smoothstep(0.50, 0.74, a + 0.10*(fbm(p*30.0) - 0.5)); c = mix(c, vec3(0.530, 0.430, 0.325)*(0.80 + 0.4*g2), worn*0.70);
    float line = 1.0 - smoothstep(0.0, 0.009, min(f, 1.0 - f)); c *= 1.0 - 0.45*line; h -= 0.20*line;
    vec2 r = p*mat2(0.94, 0.34, -0.34, 0.94); float sc = smoothstep(0.978, 1.0, ridge(vec2(r.x*5.0, r.y*70.0)))*smoothstep(0.52, 0.66, fbm(p*5.0 + 3.0)); c = mix(c, vec3(0.660, 0.540, 0.410), sc*0.75); h -= sc*0.10;
    vec2 r2 = p*mat2(0.80, -0.60, 0.60, 0.80); float s2 = smoothstep(0.980, 1.0, ridge(vec2(r2.x*4.0 + 9.0, r2.y*90.0)))*smoothstep(0.55, 0.68, fbm(p*4.0 + 23.0)); c = mix(c, vec3(0.620, 0.500, 0.370), s2*0.7);
    c *= 1.0 - 0.30*smoothstep(0.55, 0.78, fbm(p*7.0 + 60.0)); c *= 0.82 + 0.36*fbm(p*vec2(38.0, 60.0) + 4.0); float nick = smoothstep(0.80, 0.90, noise(p*90.0)*0.6 + noise(p*190.0)*0.4); c = mix(c, vec3(0.600, 0.470, 0.330), nick*0.6);
    return vec4(c, h);
  }`,

  // 짙은 나무 몰딩과 책상 옆면
  trim: `
  vec4 surface(vec2 p, float s){
    float g = fbm(vec2(p.x*2.2, p.y*46.0) + s*5.0), g2 = fbm(vec2(p.x*9.0, p.y*240.0));
    vec3 c = mix(vec3(0.150, 0.112, 0.082), vec3(0.285, 0.216, 0.158), smoothstep(0.26, 0.74, g))*(0.78 + 0.4*g2);
    float chip = smoothstep(0.66, 0.70, fbm(p*vec2(9.0, 24.0) + 7.0)); c = mix(c, vec3(0.36, 0.27, 0.19), chip*0.30);
    return vec4(c, 0.5 + 0.14*(g - 0.5) + 0.14*(g2 - 0.5) - chip*0.08);
  }`,

  plastic: `
  vec4 surface(vec2 p, float s){
    float g = fbm(p*24.0 + s), k = noise(p*900.0); vec3 c = vec3(0.92)*(0.84 + 0.20*g)*(0.975 + 0.05*k);
    float sc = smoothstep(0.975, 1.0, ridge(vec2(p.x*60.0 + p.y*30.0, p.y*400.0)))*smoothstep(0.5, 0.7, fbm(p*30.0)); c *= 1.0 - sc*0.25; c *= 1.0 - 0.32*smoothstep(0.58, 0.80, fbm(p*18.0 + 9.0));
    return vec4(c, 0.5 + 0.05*(k - 0.5) + 0.05*(g - 0.5) - sc*0.1);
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
