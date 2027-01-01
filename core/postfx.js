// 후처리: HDR 장면 -> 주변광 차폐(AO) + 손전등 빛줄기 -> 블룸 -> 톤매핑/색보정/비네트/필름 그레인.
// 화면 연출이 필요하면 engine.postfx.params 값을 바꾼다 (fade, vignette, aberration, grain, tint ...).
import * as THREE from 'three';

const VERT = /* glsl */`
out vec2 vUv;
void main(){ vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv*2.0 - 1.0, 0.0, 1.0); }`;
const HEAD = 'precision highp float; precision highp int; precision highp sampler2D;\nin vec2 vUv; out vec4 o;\n';

// R: AO, G: 빛줄기, B: 선형 깊이
const AO_FRAG = HEAD + /* glsl */`
uniform sampler2D tDepth; uniform vec2 uTan, uNF, uTexel; uniform float uFrame;
uniform vec3 uFlashPos, uFlashDir; uniform vec2 uFlashCos; uniform float uFlash;
float lin(float d){ return uNF.x*uNF.y/(uNF.y - d*(uNF.y - uNF.x)); }
float zAt(vec2 uv){ return lin(textureLod(tDepth, uv, 0.0).r); }
vec3 vp(vec2 uv, float z){ return vec3((uv*2.0 - 1.0)*uTan*z, -z); }
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  // 절반 해상도로 그리므로 깊이는 화소 한가운데에서 읽는다. 사이를 읽으면 비스듬한 벽에 줄무늬가 생긴다
  vec2 uv = (floor(vUv/uTexel) + 0.5)*uTexel; float z = zAt(uv); vec3 p = vp(uv, z);
  float ao = 1.0;
#if AO_SAMPLES > 0
  if (z > 0.42 && z < 18.0){ // 손에 든 물건과 먼 곳은 건너뛴다
    vec2 dx = vec2(uTexel.x, 0.0), dy = vec2(0.0, uTexel.y);
    vec3 r = vp(uv + dx, zAt(uv + dx)) - p, l = p - vp(uv - dx, zAt(uv - dx));
    vec3 u = vp(uv + dy, zAt(uv + dy)) - p, d = p - vp(uv - dy, zAt(uv - dy));
    vec3 ddx = abs(r.z) < abs(l.z) ? r : l, ddy = abs(u.z) < abs(d.z) ? u : d;
    vec3 n = normalize(cross(ddx, ddy));
    float phi = ign(gl_FragCoord.xy + uFrame*5.588238)*6.2831853, sum = 0.0;
    float R = 0.34; vec2 rad = min(R/(z*uTan)*0.5, vec2(0.22));
    for (int i = 0; i < AO_SAMPLES; i++){
      float t = (float(i) + 0.5)/float(AO_SAMPLES), a = float(i)*2.3999632 + phi;
      vec2 q = uv + vec2(cos(a), sin(a))*rad*(t*t*0.9 + 0.05);
      vec3 v = vp(q, zAt(q)) - p; float vv = dot(v, v);
      sum += max(dot(v, n) - 0.004*z - 0.003, 0.0)/(vv + 0.010)*smoothstep(R*R*2.2, R*R*0.4, vv);
    }
    ao = max(0.0, 1.0 - sum*0.32*2.0/float(AO_SAMPLES)*1.9*0.55);
    ao = mix(ao, 1.0, smoothstep(12.0, 18.0, z));
  }
#endif
  float haze = 0.0;
#if HAZE_STEPS > 0
  if (uFlash > 0.0){
    vec3 rd = vec3((vUv*2.0 - 1.0)*uTan, -1.0); float rl = length(rd); rd /= rl;
    float far = min(z*rl, 7.0), jitter = ign(gl_FragCoord.xy + uFrame*3.11 + 17.0), prev = 0.0;
    for (int i = 0; i < HAZE_STEPS; i++){
      float t = (float(i) + jitter)/float(HAZE_STEPS); t = far*t*t;
      vec3 L = rd*t - uFlashPos; float dl = length(L);
      float c = dot(L, uFlashDir)/max(dl, 1e-3);
      float cone = smoothstep(uFlashCos.x, uFlashCos.y, c);
      haze += cone/(0.05 + dl*dl*0.9)*(t - prev); prev = t;
    }
    haze *= uFlash;
  }
#endif
  o = vec4(ao, haze, z, 1.0);
}`;

const BLUR_FRAG = HEAD + /* glsl */`
uniform sampler2D tA; uniform vec2 uDir;
void main(){
  vec3 c = textureLod(tA, vUv, 0.0).rgb; vec2 s = c.rg; float w = 1.0;
  for (int i = -3; i <= 3; i++){
    if (i == 0) continue;
    vec3 t = textureLod(tA, vUv + uDir*float(i), 0.0).rgb;
    float k = exp(-float(i*i)*0.13)*exp(-abs(t.b - c.b)*18.0/max(c.b, 0.5));
    s += t.rg*k; w += k;
  }
  o = vec4(s/w, c.b, 1.0);
}`;

const DOWN_FRAG = HEAD + /* glsl */`
uniform sampler2D tA; uniform vec2 uTexel; uniform float uFirst;
vec3 s(vec2 d){ return min(textureLod(tA, vUv + d*uTexel, 0.0).rgb, vec3(40.0)); }
float w(vec3 c){ return uFirst > 0.5 ? 1.0/(1.0 + max(c.r, max(c.g, c.b))) : 1.0; }
void main(){
  vec3 e = s(vec2(0)), a = s(vec2(-1,-1)), b = s(vec2(1,-1)), c = s(vec2(-1,1)), d = s(vec2(1,1));
  float we = w(e)*2.0, wa = w(a), wb = w(b), wc = w(c), wd = w(d);
  o = vec4((e*we + a*wa + b*wb + c*wc + d*wd)/(we + wa + wb + wc + wd), 1.0);
}`;

const UP_FRAG = HEAD + /* glsl */`
uniform sampler2D tA, tB; uniform vec2 uTexel; uniform float uMix;
void main(){
  vec3 c = vec3(0.0);
  c += textureLod(tA, vUv + uTexel*vec2(-1,-1), 0.0).rgb + textureLod(tA, vUv + uTexel*vec2(1,-1), 0.0).rgb;
  c += textureLod(tA, vUv + uTexel*vec2(-1,1), 0.0).rgb + textureLod(tA, vUv + uTexel*vec2(1,1), 0.0).rgb;
  c += 2.0*(textureLod(tA, vUv + uTexel*vec2(0,1), 0.0).rgb + textureLod(tA, vUv - uTexel*vec2(0,1), 0.0).rgb);
  c += 2.0*(textureLod(tA, vUv + uTexel*vec2(1,0), 0.0).rgb + textureLod(tA, vUv - uTexel*vec2(1,0), 0.0).rgb);
  c += 4.0*textureLod(tA, vUv, 0.0).rgb;
  o = vec4(mix(textureLod(tB, vUv, 0.0).rgb, c/16.0, uMix), 1.0);
}`;

const FINAL_FRAG = HEAD + /* glsl */`
uniform sampler2D tScene, tAO, tBloom; uniform vec2 uRes; uniform float uTime;
uniform float uExposure, uVignette, uGrain, uAberration, uSaturation, uContrast, uFade, uBloom, uAO, uHaze, uBrightness;
uniform vec3 uTint, uHazeColor;
float hash(uvec2 p, uint t){ uint h = p.x*1597334673u ^ p.y*3812015801u ^ t*2798796415u; h = (h ^ (h >> 15))*2246822519u; h ^= h >> 13; h *= 3266489917u; h ^= h >> 16; return float(h)/4294967295.0; }
vec3 film(vec3 x){ return clamp((x*(2.51*x + 0.03))/(x*(2.43*x + 0.59) + 0.14), 0.0, 1.0); }
vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(max(c, vec3(1e-6)), vec3(1.0/2.4)) - 0.055, step(vec3(0.0031308), c)); }
void main(){
  vec2 d = vUv - 0.5; float r2 = dot(d, d);
  vec2 ab = d*r2*uAberration;
  vec3 c = vec3(textureLod(tScene, vUv + ab, 0.0).r, textureLod(tScene, vUv, 0.0).g, textureLod(tScene, vUv - ab, 0.0).b);
#ifdef USE_AO
  vec2 ah = textureLod(tAO, vUv, 0.0).rg;
  c *= mix(vec3(1.0), pow(vec3(max(ah.r, 0.0)), vec3(0.97, 1.0, 1.03)), uAO);
  c += ah.g*uHaze*uHazeColor;
#endif
  c = mix(c, textureLod(tBloom, vUv, 0.0).rgb, uBloom);
  c *= uExposure*uBrightness;
  vec2 v = d*vec2(min(uRes.x/uRes.y, 1.9)/1.5, 1.0);
  c *= mix(1.0, smoothstep(0.98, 0.12, length(v)*1.12), uVignette);
  c = film(c);
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSaturation);
  c = toSRGB(c);
  // 어두운 곳은 살짝 푸르스름하게, 밝은 곳은 누렇게
  float ls = dot(c, vec3(0.299, 0.587, 0.114));
  c *= mix(vec3(0.96, 1.005, 0.985), vec3(1.020, 1.0, 0.965), smoothstep(0.02, 0.42, ls));
  c = mix(c, c*c*(3.0 - 2.0*c), uContrast);
  c = c*uTint + vec3(0.009, 0.0095, 0.0080)*(1.0 - ls);
  float g = hash(uvec2(gl_FragCoord.xy), uint(uTime*24.0)) + hash(uvec2(gl_FragCoord.xy) + 911u, uint(uTime*24.0) + 7u) - 1.0;
  c += g*uGrain*(0.35 + 0.65*smoothstep(0.0, 0.25, ls))*(1.0 - 0.6*ls);
  o = vec4(clamp(c, 0.0, 1.0)*(1.0 - uFade), 1.0);
}`;

export function createPostFX(renderer) {
  const scene = new THREE.Scene(), cam = new THREE.Camera();
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const quad = new THREE.Mesh(tri); quad.frustumCulled = false; scene.add(quad);

  const pass = (fragmentShader, uniforms, defines = {}) => new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, defines, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])),
  });
  const V2 = () => new THREE.Vector2(), V3 = (...a) => new THREE.Vector3(...a);
  const ao = pass(AO_FRAG, { tDepth: null, uTan: V2(), uNF: V2(), uTexel: V2(), uFrame: 0, uFlashPos: V3(), uFlashDir: V3(), uFlashCos: V2(), uFlash: 0 }, { AO_SAMPLES: 0, HAZE_STEPS: 0 });
  const blur = pass(BLUR_FRAG, { tA: null, uDir: V2() });
  const down = pass(DOWN_FRAG, { tA: null, uTexel: V2(), uFirst: 0 });
  const up = pass(UP_FRAG, { tA: null, tB: null, uTexel: V2(), uMix: 0.6 });
  const final = pass(FINAL_FRAG, {
    tScene: null, tAO: null, tBloom: null, uRes: V2(), uTime: 0, uExposure: 1, uVignette: 1, uGrain: 0, uAberration: 0, uSaturation: 1,
    uContrast: 0, uFade: 0, uBloom: 0, uAO: 1, uHaze: 0, uBrightness: 1, uTint: V3(1, 1, 1), uHazeColor: V3(1, 1, 1),
  });

  const params = {
    exposure: 1.0, vignette: 0.72, grain: 0.030, aberration: 0.010, saturation: 0.80, contrast: 0.20,
    bloom: 0.085, ao: 1.0, haze: 0.0095, fade: 0, brightness: 1, tint: V3(1, 1, 1),
  };

  let target = null, aoA = null, aoB = null, mips = [], q = null, W = 1, HH = 1, scale = 1, frame = 0;
  const flashPos = V3(), flashDir = V3(), m3 = new THREE.Matrix3();

  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, ...o });

  function free() {
    for (const t of [target, aoA, aoB, ...mips]) { t?.depthTexture?.dispose(); t?.dispose(); }
    target = aoA = aoB = null; mips = [];
  }

  function allocate() {
    free();
    const w = Math.max(2, Math.round(W*scale)), h = Math.max(2, Math.round(HH*scale));
    target = rt(w, h, { depthBuffer: true, samples: q.msaa });
    target.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    if (q.ao || q.haze) { aoA = rt(w/2, h/2); aoB = rt(w/2, h/2); }
    let mw = w/2, mh = h/2;
    for (let i = 0; i < q.bloomLevels; i++) { mips.push(rt(mw, mh)); mw /= 2; mh /= 2; }
    // 올라가며 섞을 때 쓸 두 번째 묶음
    mips.ups = mips.slice(0, -1).map((t) => rt(t.width, t.height));
    mips.push(...mips.ups);
    final.defines = aoA ? { USE_AO: 1 } : {}; final.needsUpdate = true;
  }

  function draw(material, to) {
    quad.material = material;
    renderer.setRenderTarget(to);
    renderer.render(scene, cam);
  }

  function setQuality(quality) {
    q = quality;
    ao.defines.AO_SAMPLES = q.ao; ao.defines.HAZE_STEPS = q.haze; ao.needsUpdate = true;
    if (W > 1) allocate();
  }
  // w, h: 화면 픽셀, s: 내부 해상도 배율
  function setSize(w, h, s = 1) {
    if (w === W && h === HH && s === scale && target) return;
    W = w; HH = h; scale = s; if (q) allocate();
  }

  // flash: THREE.SpotLight (빛줄기용). 없으면 생략
  function render(world, camera, { flash = null, dt = 0 } = {}) {
    frame = (frame + 1) % 64; final.uniforms.uTime.value += dt;
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(world, camera);

    const fine = aoA && api.enabled && !api.lite;
    if (fine) {
      const u = ao.uniforms, t = Math.tan(THREE.MathUtils.degToRad(camera.fov/2));
      u.tDepth.value = target.depthTexture; u.uTan.value.set(t*camera.aspect, t); u.uNF.value.set(camera.near, camera.far);
      u.uTexel.value.set(1/target.width, 1/target.height); u.uFrame.value = frame;
      const on = flash && flash.intensity > 0.01 && q.haze > 0;
      u.uFlash.value = on ? 1 : 0;
      if (on) {
        flashPos.setFromMatrixPosition(flash.matrixWorld);
        flashDir.setFromMatrixPosition(flash.target.matrixWorld).sub(flashPos).normalize();
        u.uFlashPos.value.copy(flashPos.applyMatrix4(camera.matrixWorldInverse));
        u.uFlashDir.value.copy(flashDir.applyMatrix3(m3.setFromMatrix4(camera.matrixWorldInverse)));
        u.uFlashCos.value.set(Math.cos(flash.angle*0.92), Math.cos(flash.angle*0.25));
        final.uniforms.uHazeColor.value.set(flash.color.r, flash.color.g, flash.color.b).multiplyScalar(flash.userData.haze ?? 1);
      }
      draw(ao, aoA);
      blur.uniforms.tA.value = aoA.texture; blur.uniforms.uDir.value.set(1/aoA.width, 0); draw(blur, aoB);
      blur.uniforms.tA.value = aoB.texture; blur.uniforms.uDir.value.set(0, 1/aoA.height); draw(blur, aoA);
      final.uniforms.tAO.value = aoA.texture; final.uniforms.uHaze.value = on ? params.haze : 0;
    }

    const n = api.enabled ? q.bloomLevels : 0; let src = target;
    for (let i = 0; i < n; i++) {
      down.uniforms.tA.value = src.texture; down.uniforms.uTexel.value.set(1/src.width, 1/src.height); down.uniforms.uFirst.value = i === 0 ? 1 : 0;
      draw(down, mips[i]); src = mips[i];
    }
    for (let i = n - 2; i >= 0; i--) {
      up.uniforms.tA.value = src.texture; up.uniforms.tB.value = mips[i].texture; up.uniforms.uTexel.value.set(1/src.width, 1/src.height);
      draw(up, mips.ups[i]); src = mips.ups[i];
    }

    const f = final.uniforms;
    f.tScene.value = target.texture; f.tBloom.value = src.texture; f.uRes.value.set(W, HH);
    f.uExposure.value = params.exposure; f.uVignette.value = params.vignette; f.uGrain.value = params.grain; f.uAberration.value = params.aberration;
    f.uSaturation.value = params.saturation; f.uContrast.value = params.contrast; f.uFade.value = params.fade; f.uBloom.value = api.enabled ? params.bloom : 0;
    f.uAO.value = fine ? params.ao : 0; if (!fine) f.uHaze.value = 0; f.uBrightness.value = params.brightness; f.uTint.value.copy(params.tint);
    draw(final, null);
  }

  const api = {
    lite: false, // 자동 조절의 마지막 단계: 화면 공간 음영과 빛줄기를 쉰다. 셰이더는 그대로라 바꿀 때 멈추지 않는다
    enabled: true, // 끄면 톤 보정만 남긴다(병목을 찾을 때)
    params, render, setSize, setQuality,
    get target() { return target; },
    dispose() { free(); for (const m of [ao, blur, down, up, final]) m.dispose(); tri.dispose(); },
  };
  return api;
}
