// 귀신 서연의 몸: 재질, 뼈대의 동작, 화면 합성. 기준은 목표 이미지 13(전신), 14(얼굴), 15(추격), 16(성불)이다.
// 형태는 parts.js, 발밑의 안개와 금빛 입자는 aura.js, 움직임의 판단은 ai.js, 연출은 scares.js 가 맡는다.
//   const body = createGhostBody({ detail: 0 | 1 | 2 });         // body.root 는 발밑이 원점이고 +z 를 바라본다
//   const veil = createGhostVeil(engine, body);                  // 화면에 흐릿하게 합성한다
//   body.setPeaceful(progress);                                  // 0: 귀신, 0.55 쯤: 목표 16, 1: 금빛 입자가 되어 사라짐
import * as THREE from 'three';
import { V, clamp, lerp, smooth, EYE_Y, EYE, HEAD, JOINTS, FACE_BOX, buildSkeleton, buildHead, buildTeeth, buildLashes, paintFace, buildHand, buildLeg, buildGown, buildSleeve, strandTexture, buildHair, buildScalp, buildFigure } from './parts.js';
import { createGhostAura } from './aura.js';
import { addLods, createLod } from './lod.js';

export const GHOST_LAYER = 20;   // 몸은 이 층에만 있어 본 화면에는 직접 그려지지 않는다
export const VEIL_LAYER = 21;    // 합성 면. 주 카메라에만 보인다(거울 등 다른 카메라에는 안 나온다)

/* ------------------------------------------------------------------ 재질 */

const NOISE = /* glsl */`
float gh(vec3 p){ p = fract(p*0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x*p.y*p.z*(p.x + p.y + p.z)); }
float gn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0 - 2.0*f);
  return mix(mix(mix(gh(i), gh(i + vec3(1,0,0)), f.x), mix(gh(i + vec3(0,1,0)), gh(i + vec3(1,1,0)), f.x), f.y), mix(mix(gh(i + vec3(0,0,1)), gh(i + vec3(1,0,1)), f.x), mix(gh(i + vec3(0,1,1)), gh(i + vec3(1,1,1)), f.x), f.y), f.z); }
float gf(vec3 p){ return gn(p)*0.55 + gn(p*2.03 + 7.1)*0.28 + gn(p*4.1 + 3.7)*0.17; }`;

// kind: 움직이는 방식. 'hair' 는 머리에 매달려 흔들리고, 'cloth' 는 밑단이 늦게 따라온다
function bodyMaterial(params, shared, { color, bump = '', kind = 'skin', own = {}, defines = '', glow = '' }) {
  const m = new THREE.MeshStandardMaterial(params), hair = kind === 'hair', cloth = kind === 'cloth', head = kind === 'head';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, own);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float sway; ${hair ? 'attribute vec3 calmPos, calmNor, off, calmOff; uniform vec2 uPixel;' : ''} ${cloth ? 'attribute float edge; varying float vEdge; uniform vec3 uLeg[6];' : ''} ${head ? 'varying float vJaw;' : ''}
      uniform vec3 uHair, uCloth; uniform float uClock, uStir, uPeace, uStride; varying vec3 vBind; varying vec3 vBindN;`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n ${hair ? 'objectNormal = normalize(mix(normal, calmNor, uPeace));' : ''} vBind = position; vBindN = normal; ${cloth ? 'vEdge = edge;' : ''}
        ${head ? '{ float j = 0.0; for (int i = 0; i < 4; i++) if (abs(skinIndex[i] - 5.0) < 0.5) j += skinWeight[i]; vJaw = j; }' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n ${params.name === 'lash' ? LID : ''} ${hair ? 'transformed = mix(position, calmPos, uPeace); { vec3 o = mix(off, calmOff, uPeace); float half1 = length(o), least = 0.5*max(0.1, uPixel.y)*uPixel.x*(position.z > 0.070 && position.y > 1.40 ? 0.28 : 1.0); if (half1 > 1e-7 && half1 < least) transformed += o*(least/half1 - 1.0); }' : ''}
        ${head ? `{ vec2 c = vec2(abs(position.x) - ${(0.0215*HEAD).toFixed(5)}, position.y - ${(EYE_Y - 0.0668*HEAD).toFixed(5)}); float w = exp(-dot(c, c)*9000.0)*smoothstep(0.045, 0.07, position.z)*uPeace; transformed += w*vec3(sign(position.x)*0.0010, 0.0022, -0.0006); ${LID} }` : ''}`)
      .replace('#include <skinning_vertex>', /* glsl */`#include <skinning_vertex>
        { float w = sway, t = uClock; vec3 b = position; ${hair ? /* glsl */`
          // 뿌리에서 멀수록 크게 휘고, 휘면서 끝이 들린다
          float wild = mix(1.0, 0.25, uPeace), th = length(uHair), a = min(th*w*(1.0 + 0.28*sin(b.x*43.0 + b.z*31.0)), 1.5), far = w*0.40; vec3 o = th > 1e-4 ? uHair/th*sin(a)*far : vec3(0.0); o.y += (1.0 - cos(a))*far;
          o += w*w*(0.004 + 0.024*uStir)*wild*vec3(sin(t*1.7 + b.y*9.0 + b.z*14.0) + 0.6*sin(t*4.3 + b.x*31.0 + b.y*17.0), 0.35*sin(t*2.3 + b.x*19.0), cos(t*1.5 + b.y*8.0 + b.x*17.0) + 0.6*sin(t*3.7 + b.z*29.0));
          o.z = b.z > 0.02 ? max(o.z, -0.012 - 0.10*smoothstep(0.10, 0.16, abs(b.x))) : min(o.z, 0.010); o *= mix(1.0, o.x*b.x < 0.0 ? 0.22 : 0.42, smoothstep(0.0, 0.045, b.z)); transformed += o;` : cloth ? /* glsl */`
          transformed += uCloth*w;
          // 내딛는 다리가 천을 밀어 둥근 주름을 만든다(다리가 치마를 뚫고 나오지 않는다)
          if (uv.x < 1.5 && b.y < 0.98) { vec2 n = normalize(vec2(b.x*0.8, b.z) + 1e-5), side = vec2(-n.y, n.x); float most = 0.0, tilt = 0.0;
            for (int i = 0; i < 2; i++) { vec3 H = uLeg[i*3], K = uLeg[i*3 + 1], A = uLeg[i*3 + 2]; float y = transformed.y; vec2 c = y > K.y ? mix(K.xz, H.xz, clamp((y - K.y)/max(0.02, H.y - K.y), 0.0, 1.0)) : mix(K.xz, A.xz, clamp((K.y - y)/max(0.02, K.y - A.y), 0.0, 1.0));
              vec2 d = transformed.xz - c; float al = dot(d, n), pe = dot(d, side), q = 1.0 - pe*pe/0.0420; if (q > 0.0) { float s = smoothstep(0.0, 0.80, q), t = max(0.0, 0.092 - al)*s; if (t > most) { most = t; tilt = max(0.0, 0.092 - al)*6.0*(q/0.8)*(1.0 - min(1.0, q/0.8))/0.8*(-2.0*pe/0.0420); } } }
            most *= smoothstep(0.86, 0.60, b.y); transformed.xz += n*most; vNormal = normalize(vNormal - normalMatrix*vec3(side.x, 0.0, side.y)*clamp(tilt, -1.2, 1.2)*smoothstep(0.86, 0.60, b.y)); }
          float ang = atan(b.x, b.z); transformed.y += w*w*length(uCloth)*0.35*(0.5 + 0.5*sin(ang*3.0 + t*1.1));
          float ripple = sin(ang*4.0 + t*2.1 - b.y*7.0) + 0.6*sin(ang*7.0 - t*3.3 + b.y*11.0); transformed += normalize(vec3(b.x, 0.0, b.z) + 1e-5)*w*ripple*(0.0025 + 0.010*uStir); transformed.x += w*(0.002 + 0.006*uStir)*sin(t*1.3 + b.y*5.0);` : ''} }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform vec3 uGlow, uKey; uniform float uClock, uFeet, uDim, uPeace, uFront, uJaw; varying vec3 vBind; varying vec3 vBindN; ${cloth ? 'varying float vEdge;' : ''} ${head ? 'varying float vJaw;' : ''} ${defines}\n${NOISE}`)
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${hair ? HAIR_LIGHT : ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n vec3 b = vBind; float crease = 1.0; ${color} vec3 ownColor = diffuseColor.rgb; diffuseColor.rgb *= uDim*(0.55 + 0.45*crease);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n ${bump}`)
      // 알파를 곱한 값으로 내보내 합성할 때 쓴다. 성불할 때는 발끝부터 옅어지며 금빛 알갱이가 된다
      .replace('#include <premultiplied_alpha_fragment>', /* glsl */`{ float hy = vBind.y + ${params.name === 'eye' ? EYE_Y.toFixed(3) : '0.0'}, a = mix(uFeet, 1.0, smoothstep(0.02, 0.45, hy)); vec3 gold = vec3(0.0);
          if (uFront > -0.2) { float k = hy + (gf(vBind*vec3(9.0, 6.0, 9.0)) - 0.5)*0.34 - uFront, solid = smoothstep(-0.16, 0.34, k); float hold = smoothstep(-1.25, -0.70, k); a *= mix(0.38*hold, mix(0.76, 1.0, smoothstep(0.15, 0.62, k)), solid); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.72, 0.40, 0.15)*(0.5 + 0.8*dot(gl_FragColor.rgb, vec3(0.4))), 0.75*(1.0 - solid));
            float cell = 210.0; vec3 q = vBind*cell, id = floor(q), f = fract(q) - 0.5; float h = gh(id), dot1 = smoothstep(0.42, 0.10, length(f - (vec3(gh(id + 3.1), gh(id + 5.7), gh(id + 9.2)) - 0.5)*0.4));
            float zone = smoothstep(0.42, 0.02, k)*smoothstep(-1.10, -0.30, k), tw = 0.55 + 0.45*sin(uClock*(2.0 + 5.0*h) + h*40.0); gold = vec3(1.0, 0.56, 0.19)*(dot1*step(0.62, h)*tw*0.80 + 0.020)*zone; a = max(a, dot1*step(0.62, h)*zone*0.60); }
          gl_FragColor = vec4(gl_FragColor.rgb*a + gold, a); }`)
      // 스스로 희미하게 빛난다. 앞쪽 위에서 비치는 듯이 음영을 남긴다
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        { float k = dot(normal, normalize(uKey)); float wrap = pow(clamp(k*0.62 + 0.38, 0.0, 1.0), 1.35);
          totalEmissiveRadiance += ownColor*uGlow*mix(0.08 + 0.92*wrap*wrap, 0.13 + 0.87*wrap*sqrt(wrap), uPeace)*crease*(1.0 + 2.4*(1.0 - uPeace)*smoothstep(0.62, 0.10, vBind.y)); ${glow} }`);
    // 손전등 바로 앞에서도 번들거리지 않게 누르고, 살아 있지 않은 동안에는 색을 덜어 낸다
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `${hair ? 'outgoingLight /= 1.0 + 16.0*max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)); float grain = mix(gn(vec3(0.0, vBind.y*6.0, vBind.z*250.0) + 5.0), gn(vec3(vBind.x*250.0, vBind.y*6.0, vBind.z*250.0) + 5.0), smoothstep(1.615, 1.54, vBind.y)); outgoingLight *= mix((0.04 + 2.4*pow(hs.r, 3.0)*hs.b)*(0.45 + 1.10*grain*grain), 1.20*(0.12 + 2.3*grain*grain), lod);' : `outgoingLight /= 1.0 + ${{ eye: 'mix(1.6, 1.2, uPeace)', teeth: '2.4' }[params.name] ?? 'mix(0.60, 0.25, uPeace)'}*max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b));`}
      outgoingLight = mix(vec3(dot(outgoingLight, vec3(0.30, 0.55, 0.15))), outgoingLight, mix(${hair || params.name === 'teeth' ? '0.35' : params.name === 'eye' ? '0.50' : '0.62'}, 1.0, uPeace))*mix(vec3(0.985, 1.0, 1.035), vec3(1.0), uPeace);\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `ghost:${params.name}:${import.meta.url}`; // 다른 판의 모델과 셰이더가 섞이지 않게 한다
  return m;
}
// 머리카락의 윤기는 면이 아니라 결을 따라 생긴다: 가닥의 방향과 빛의 각도로 셈한 두 줄기 빛띠
const LID = `{ vec2 e = vec2(abs(position.x) - ${EYE.x.toFixed(5)}, position.y - ${(EYE_Y + 0.0035).toFixed(5)}); float k = exp(-e.x*e.x*9000.0)*uPeace*step(0.045, position.z); transformed.y += k*(0.0020*smoothstep(-0.003, 0.0005, e.y)*smoothstep(0.016, 0.003, e.y) - 0.0007*smoothstep(-0.002, -0.006, e.y)*smoothstep(-0.018, -0.008, e.y)); }`;
const HAIR_LIGHT = /* glsl */`
  vec3 hairT = vec3(0.0, 1.0, 0.0); float hairShift = 0.0;
  void RE_Direct_Hair(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
    vec3 h = normalize(directLight.direction + geometryViewDir); float wrap = clamp(dot(geometryNormal, directLight.direction)*0.65 + 0.35, 0.0, 1.0);
    float a = dot(normalize(hairT + geometryNormal*(hairShift - 0.06)), h), b = dot(normalize(hairT + geometryNormal*(hairShift + 0.16)), h);
    reflectedLight.directSpecular += directLight.color*wrap*(pow(max(0.0, 1.0 - a*a), 34.0)*0.18*mix(vec3(0.86, 0.94, 1.0), vec3(1.0, 0.82, 0.60), uPeace) + pow(max(0.0, 1.0 - b*b), 8.0)*0.060*mix(vec3(0.95, 0.95, 1.0), vec3(1.0, 0.66, 0.42), uPeace));
    reflectedLight.directDiffuse += directLight.color*wrap*BRDF_Lambert(material.diffuseColor);
  }
  #undef RE_Direct
  #define RE_Direct RE_Direct_Hair`;
const BUMP = (h) => `{ float bh = ${h}; vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1);
  normal = normalize(abs(dt)*normal - sign(dt)*(dFdx(bh)*r1 + dFdy(bh)*r2)); }`;

function createMaterialsFor(shared, detail) {
  const size = [384, 640, 1024][detail], faces = [paintFace(size, false), paintFace(size, true)], hairMap = strandTexture(), H = HEAD.toFixed(3), ey = EYE_Y.toFixed(3);
  // 살갗: 얼굴은 그림 두 장(14, 16)을 정면에서 비추고 옆과 몸은 잡색으로 잇는다
  const flesh = /* glsl */`vec3 pale = vec3(0.470, 0.405, 0.385), warm = vec3(0.530, 0.360, 0.285); vec3 c = mix(pale, warm, uPeace); float mott = gf(b*44.0); c *= 0.84 + 0.30*mott; c *= 0.965 + 0.06*gn(b*640.0);
    c = mix(c, vec3(0.315, 0.285, 0.310), 0.30*smoothstep(0.45, 0.72, gf(b*19.0 + 4.0))*(1.0 - uPeace));`;
  const head = bodyMaterial({ name: 'head', color: 0xffffff, roughness: 0.46, metalness: 0 }, shared, { kind: 'head', own: { tFace: { value: faces[0] }, tCalm: { value: faces[1] } }, defines: 'uniform sampler2D tFace, tCalm;', color: /* glsl */`${flesh}
      vec2 f = vec2(b.x/${H}, (b.y - ${ey})/${H}); vec2 fuv = vec2(f.x/${FACE_BOX.x.toFixed(3)} + 0.5, (f.y - ${FACE_BOX.y0.toFixed(3)})/${FACE_BOX.h.toFixed(3)});
      float facing = smoothstep(0.10, 0.42, normalize(vBindN).z)*smoothstep(0.0, 0.03, b.z)*smoothstep(-0.118, -0.098, f.y)*smoothstep(0.073, 0.062, abs(f.x)); vec3 paint = mix(texture2D(tFace, fuv).rgb*1.10, texture2D(tCalm, fuv).rgb*vec3(0.71, 0.66, 0.65), uPeace); facing = max(facing, max(step(abs(f.x), 0.0150)*smoothstep(-0.052, -0.048, f.y)*step(f.y, -0.034)*step(0.074, b.z), step(abs(f.x), 0.0225)*step(-0.079, f.y)*step(f.y, -0.055)*step(0.070, b.z))); facing = max(facing, step(length((vec2(abs(f.x), f.y) - vec2(0.0318, 0.0))*vec2(1.0, 1.7)), 0.0165)*step(0.045, b.z)); c = mix(c, paint, facing);
      c *= 1.0 - (0.34 - 0.24*uPeace)*smoothstep(-0.085, -0.115, f.y)*smoothstep(-0.200, -0.125, f.y)*smoothstep(-0.02, 0.03, b.z);                                   // 턱 아래 그늘
      { float cr = 1.0 - smoothstep(0.0, 0.020, abs(gf(b*vec3(31.0, 15.0, 31.0) + 11.0) - 0.5)); c *= 1.0 - 0.20*cr*(1.0 - facing)*(1.0 - uPeace)*smoothstep(0.55, 0.45, gf(b*13.0)); }
      float line = -0.0655 - f.x*f.x*3.2, near = step(abs(f.x), 0.0205)*step(abs(f.y - line), 0.0030); if (uJaw > 0.03 && near > 0.5 && b.z > 0.070 && vJaw > 0.12 && vJaw < 0.88) discard;
      float inside = step(abs(f.x), 0.0215)*smoothstep(0.0785, 0.0750, b.z)*step(abs(f.y + 0.064), 0.016)*step(0.02, b.z); c = mix(c, vec3(0.055, 0.018, 0.018), inside); crease *= 1.0 - 0.80*inside;
      diffuseColor.rgb = c;`, bump: BUMP('0.00011*gn(vBind*1100.0) + 0.00016*gn(vBind*420.0) + 0.00009*gf(vBind*150.0)') });
  const skin = bodyMaterial({ name: 'skin', color: 0xffffff, roughness: 0.60, metalness: 0 }, shared, { color: /* glsl */`${flesh}
      float hand = step(0.55, b.y), low = 1.0 - hand; vec3 rosy = mix(vec3(0.395, 0.270, 0.270), vec3(0.700, 0.420, 0.340), uPeace);
      c = mix(c, rosy, hand*0.42*smoothstep(0.800, 0.715, b.y)); c = mix(c, rosy, low*0.45*smoothstep(0.075, 0.020, b.y));
      c = mix(c, vec3(0.150, 0.118, 0.105), (1.0 - uPeace)*low*(0.55*smoothstep(0.050, 0.0, b.y)*gf(b*52.0) + 0.42*smoothstep(0.42, 0.72, gf(b*vec3(26.0, 13.0, 26.0) + 2.0))*smoothstep(0.42, 0.10, b.y)));
      float vein = 1.0 - smoothstep(0.0, 0.040, abs(gf(b*vec3(40.0, 24.0, 40.0) + 11.0) - 0.5)); c = mix(c, c*vec3(0.80, 0.82, 0.92), vein*0.35*(1.0 - uPeace)); diffuseColor.rgb = c;`, bump: BUMP('0.00010*gn(vBind*700.0) + 0.00040*gf(vBind*110.0)') });
  // 오래된 무명 원피스: 누렇게 뜬 천, 번진 얼룩, 흙 묻은 밑단, 해진 끝. 성불할 때는 깨끗해진다
  const cloth = bodyMaterial({ name: 'cloth', color: 0xffffff, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }, shared, { kind: 'cloth', color: /* glsl */`
      // 해진 끝: 들쭉날쭉한 가장자리, 늘어진 실, 작은 구멍
      { float u = vUv.x*(vUv.x > 1.5 ? 0.6 : 1.0), rough = 1.0 - 0.93*uPeace, e = vEdge, tear = gn(vec3(u*46.0, 3.0, 1.0)), jag = (0.004 + 0.017*gn(vec3(u*150.0, 1.0, 2.0)) + 0.048*smoothstep(0.62, 0.95, tear))*(vUv.x > 1.5 ? 0.5 : 1.0), thread = step(0.66, gn(vec3(u*1500.0, vEdge*40.0, 5.0)))*step(jag*0.15, e);
        if (vEdge < 0.5) { if (e < jag*rough && thread*rough < 0.5 && (gl_FrontFacing || vUv.x < 1.5)) discard; float hole = gn(vec3(u*62.0, e*95.0, 9.0)); if (hole > 0.950 - 0.06*smoothstep(0.07, 0.02, e) && e < 0.08 && rough > 0.5) discard; } }
      vec3 clean = vec3(0.700, 0.590, 0.450), c = mix(vec3(0.452, 0.432, 0.362), clean, uPeace); float dirt = 1.0 - uPeace*0.94;
      float weave = 0.5 + 0.25*(sin(vUv.x*5200.0) + sin(vUv.y*5200.0)); { vec2 fw = fwidth(vUv); weave = mix(weave, 0.5, smoothstep(0.0002, 0.0007, max(fw.x, fw.y))); c *= 0.93 + 0.14*weave; c *= 1.0 + (0.10*gn(vec3(vUv.x*900.0, vUv.y*60.0, 1.0)) - 0.05)*smoothstep(0.0011, 0.0004, fw.x); }
      float cloud = gf(b*vec3(7.0, 7.0, 7.0) + 2.0), blot = gf(b*vec3(13.0, 14.0, 13.0) + 9.0), speck = gf(b*vec3(60.0, 46.0, 60.0));
      c = mix(c, c*vec3(1.17, 1.19, 1.24), smoothstep(0.42, 0.68, cloud)*dirt); c = mix(c, c*vec3(0.62, 0.55, 0.45), 0.72*smoothstep(0.44, 0.70, blot)*dirt); c *= mix(1.0, 0.80 + 0.40*speck, dirt);
      float tide = 1.0 - smoothstep(0.0, 0.030, abs(blot - 0.53)); c = mix(c, c*vec3(0.72, 0.64, 0.54), tide*0.26*dirt);
      float sleeve = step(1.5, vUv.x), soil = max(smoothstep(0.80, 0.24, b.y + (blot - 0.5)*0.50)*(1.0 - sleeve), smoothstep(0.17, 0.0, vEdge + (blot - 0.5)*0.12)*sleeve); c = mix(c, c*vec3(0.46, 0.41, 0.36), soil*mix(0.88, 0.42, sleeve)*dirt);
      float grime = smoothstep(0.56, 0.76, gf(b*vec3(24.0, 15.0, 24.0) + 21.0)); c = mix(c, vec3(0.118, 0.090, 0.062), grime*(0.10 + 0.50*soil)*dirt);
      float seam = exp(-pow(b.x*620.0, 2.0))*step(b.z, -0.05)*(1.0 - sleeve); seam = max(seam, exp(-pow((vEdge - 0.018)*620.0, 2.0))*0.6*uPeace); c *= 1.0 - 0.42*seam; crease *= 1.0 - 0.25*seam;
      if (sleeve < 0.5 && vEdge > 1.0) { float r = vEdge - 1.0; c *= 1.0 - 0.36*exp(-pow((r - 0.013)*520.0, 2.0)); c = mix(c, c*0.55, (1.0 - smoothstep(0.0, 0.004, r))); }
      if (!gl_FrontFacing) { c *= mix(0.42, 0.88, sleeve); crease *= mix(0.50, 0.85, sleeve); }
      c *= 1.0 - uPeace*(1.0 - sleeve)*0.30*smoothstep(0.42, 0.72, gn(vec3(b.x*30.0, b.y*1.3, b.z*30.0) + 3.0))*smoothstep(1.24, 0.92, b.y);
      diffuseColor.rgb = c;`, bump: BUMP('(1.0 - 0.20*uPeace)*(0.0046*(1.0 - abs(gn(vBind*vec3(15.0, 12.0, 15.0) + gn(vBind*7.0)*2.4)*2.0 - 1.0)) + 0.0019*(1.0 - abs(gn(vBind*vec3(40.0, 34.0, 40.0) + gn(vBind*19.0)*1.6)*2.0 - 1.0))) + 0.0002*gn(vBind*vec3(420.0, 320.0, 420.0))') });
  cloth.defines = { ...cloth.defines, USE_UV: '' };
  // 젖어 뭉친 검은 머리. 결을 따라 가는 빛줄기가 생긴다
  const hair = bodyMaterial({ name: 'hair', color: 0xffffff, roughness: 0.34, metalness: 0, side: THREE.DoubleSide, map: hairMap, alphaTest: 0.36, alphaToCoverage: true }, shared, { kind: 'hair', color: /* glsl */`vec4 hs = texture2D(map, vMapUv); float lod = smoothstep(0.004, 0.022, fwidth(vMapUv.x));
      diffuseColor.rgb = mix(vec3(0.0070, 0.0066, 0.0064), vec3(0.036, 0.033, 0.031), hs.r*hs.r)*mix(vec3(1.0), vec3(1.7, 1.25, 0.85), uPeace); diffuseColor.a = mix(hs.a, 1.0, lod); crease *= 0.50 + 0.50*hs.b;`, glow: 'totalEmissiveRadiance += uPeace*(0.25 + 0.75*hs.r)*(vec3(0.085, 0.066, 0.046) + vec3(1.250, 0.860, 0.480)*smoothstep(0.020, 0.095, vBind.x));',
    bump: /* glsl */`{ float g = texture2D(map, vMapUv).g*2.0 - 1.0; normal = normalize(normal + 0.85*g*normalize(dFdx(vMapUv.x)*dFdx(-vViewPosition) + dFdy(vMapUv.x)*dFdy(-vViewPosition) + 1e-7));
      vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 ux = dFdx(vMapUv), uy = dFdy(vMapUv); vec3 along = py*ux.x - px*uy.x; hairT = dot(along, along) > 1e-16 ? normalize(along) : vec3(0.0, 1.0, 0.0); if (hairT.y < 0.0) hairT = -hairT;
      hairShift = g*0.22 + (gn(vBind*vec3(120.0, 9.0, 120.0)) - 0.5)*0.42; }` });
  const scalp = bodyMaterial({ name: 'scalp', color: 0xffffff, roughness: 0.8 }, shared, { color: /* glsl */`
      // 머리선이 자른 듯 매끈하지 않게 결을 따라 들쭉날쭉 비운다
      { float hx = b.x/${H}, hy = (b.y - ${ey})/${H}, e = hy - 0.083 + pow(abs(hx)/0.066, 1.7)*0.086, root = gn(vec3(b.x*760.0, hy*46.0, 4.0)), broad = gn(vec3(b.x*170.0, 2.0, 7.0)); if (b.z/${H} > 0.020 && e < (0.002 + 0.020*root*root + 0.012*broad)*(1.0 - 0.45*uPeace) + 0.030*uPeace*smoothstep(0.022, 0.042, abs(hx))) discard; }
      diffuseColor.rgb = mix(vec3(0.0120, 0.0095, 0.0085), vec3(0.060, 0.039, 0.024), uPeace)*(0.6 + 0.8*gn(vec3(b.x*420.0, b.y*30.0, b.z*90.0)));` });
  const silhouette = bodyMaterial({ name: 'figure', color: 0xffffff, roughness: 0.8 }, shared, { color: 'diffuseColor.rgb = vec3(0.0120, 0.0095, 0.0085)*(0.6 + 0.8*gn(vec3(b.x*420.0, b.y*30.0, b.z*90.0)));' });
  const teeth = bodyMaterial({ name: 'teeth', color: 0xffffff, roughness: 0.4, side: THREE.DoubleSide }, shared, { color: 'diffuseColor.rgb = vec3(0.42, 0.37, 0.31)*(0.7 + 0.3*gn(b*500.0)); crease = 0.45;' });
  const lash = bodyMaterial({ name: 'lash', color: 0x0c0808, roughness: 0.9, side: THREE.DoubleSide }, shared, { color: '' });
  const eye = bodyMaterial({ name: 'eye', color: 0xffffff, roughness: 0.30, metalness: 0, envMapIntensity: 0.5 }, shared, { color: /* glsl */`
      float r = length(b.xy); vec3 w = mix(mix(vec3(0.330, 0.285, 0.275), vec3(0.62, 0.55, 0.50), uPeace), vec3(0.23, 0.10, 0.092), smoothstep(0.0066, 0.0118, r)*(0.35 + 0.65*gn(b*900.0))*(1.0 - 0.7*uPeace));
      float spoke = gn(vec3(atan(b.y, b.x)*11.0, r*420.0, 0.0)); vec3 iris = mix(mix(vec3(0.052, 0.045, 0.042), vec3(0.165, 0.145, 0.130), spoke), mix(vec3(0.045, 0.022, 0.012), vec3(0.150, 0.080, 0.045), spoke), uPeace); iris *= 1.0 - 0.6*smoothstep(0.0048, 0.0061, r); float f = step(0.0, b.z);
      vec3 c = mix(w, iris, f*smoothstep(0.0064, 0.0058, r)); c = mix(c, vec3(0.004), f*smoothstep(0.0028, 0.0023, r)); float glint = f*smoothstep(0.0011, 0.0004, length(b.xy - vec2(-0.0022, 0.0020))); c *= 1.0 - 0.62*smoothstep(0.0002, 0.0058, b.y); c *= mix(0.80, 1.0, uPeace); diffuseColor.rgb = mix(c, vec3(1.0), glint*mix(0.45, 0.85, uPeace)); crease *= 0.9;` });
  return { mats: { head, skin, cloth, hair, scalp, silhouette, teeth, lash, eye }, textures: [...faces, hairMap] };
}

/* ------------------------------------------------------------------ 몸 */

const PEACE = [0.02, 0.42], FADE = [0.30, 1.0], RISE = [-0.30, 3.45]; // 모습이 맑아지는 구간, 흩어지는 구간, 흩어지는 높이(발끝에서 머리 위까지)

export function createGhostBody({ detail = 1, layer = GHOST_LAYER } = {}) {
  const root = new THREE.Group(); root.name = 'ghost'; const inner = new THREE.Group(); root.add(inner);
  const { bones, skeleton } = buildSkeleton(); inner.add(bones.hips);
  const shared = { uHair: { value: V(0, 0, 0) }, uCloth: { value: V(0, 0, 0) }, uClock: { value: 0 }, uStir: { value: 0 }, uFeet: { value: 0.92 }, uDim: { value: 0.42 }, uGlow: { value: new THREE.Color(0, 0, 0) }, uKey: { value: V(-0.35, 0.55, 0.75) }, uPeace: { value: 0 }, uFront: { value: -1 }, uJaw: { value: 0 }, uStride: { value: 0 }, uPixel: { value: new THREE.Vector2(0.0008, 1) }, uLeg: { value: Array.from({ length: 6 }, () => V(0, -5, 0)) } };
  const { mats, textures } = createMaterialsFor(shared, detail), geos = [], meshes = [];
  const CELLS = { [mats.head.name]: [0.0045, 0.0095], [mats.scalp.name]: [0.010, 0.018], [mats.skin.name]: [0.005, 0.010], [mats.cloth.name]: [0.014, 0.026] }, lod = createLod(meshes);
  const add = (geo, mat, order = 0) => { geos.push(geo); const m = new THREE.SkinnedMesh(geo, mat); geos.push(...addLods(m, CELLS[mat.name])); m.bind(skeleton, new THREE.Matrix4()); m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.renderOrder = order; m.layers.set(layer); inner.add(m); meshes.push(m); return m; };
  inner.updateMatrixWorld(true); skeleton.calculateInverses();
  let figure = null, teeth = null, form = 'gown';
  const steps = [() => add(buildHead(detail), mats.head), () => { teeth = add(buildTeeth(), mats.teeth); add(buildLashes(detail), mats.lash); }, () => add(buildScalp(detail), mats.scalp), () => add(buildHair(detail), mats.hair, 1), () => add(buildGown(detail), mats.cloth),
    ...[1, -1].flatMap((s) => [() => add(buildHand(detail, s), mats.skin), () => add(buildLeg(detail, s), mats.skin), () => add(buildSleeve(detail, s), mats.cloth)]), () => { figure = add(buildFigure(detail), mats.silhouette); setForm(form); }];
  const setForm = (f) => { form = f; for (const o of meshes) o.visible = (o === figure) === (f === 'figure'); eyes.forEach((e) => { e.visible = f !== 'figure'; }); }; // 'gown': 가까이서 본 모습, 'figure': 멀리 선 윤곽
  const eyeGeo = new THREE.SphereGeometry(EYE.r, 28, 20); eyeGeo.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(eyeGeo.attributes.position.count), 1)); geos.push(eyeGeo);
  const eyes = [1, -1].map((s) => { const m = new THREE.Mesh(eyeGeo, mats.eye), [, hx, hy, hz] = JOINTS.head; m.position.set(s*EYE.x - hx, EYE_Y + EYE.y - hy, EYE.z - hz); bones.head.add(m); return m; });
  eyes.forEach((e) => e.layers.set(layer));

  // 만드는 데 시간이 걸리므로 한 부분씩 나눠 만든다. finish() 는 남은 것을 바로 끝낸다
  let done = () => {}, disposed = false; const ready = new Promise((r) => { done = r; });
  const next = () => { if (disposed || !steps.length) return false; steps.shift()(); if (!steps.length) done(); return steps.length > 0; };
  const tick = () => { if (next()) setTimeout(tick, 30); }; setTimeout(tick, 60);

  /* 동작. 값은 모두 부드럽게 따라간다. run: 목표 15 의 달려드는 자세, spread: 팔을 벌린 정도(1이면 목표 13) */
  const pose = { gait: 0, lean: 0, reach: 0, run: 0, spread: 0.35, headTilt: 0, headYaw: 0, headPitch: 0, jaw: 0, stir: 0, hunch: 0, crouch: 0 }, want = { ...pose, headTilt: 0.05, headPitch: 0.04 };
  let clock = 0, phase = 0, twitch = 0, twitchWait = 3, progress = 0, calm = 0, yaw0 = 0; const last = V(NaN, 0, 0), vel = V(0, 0, 0), q = new THREE.Quaternion(), tmp = V(0, 0, 0), base = new THREE.Color(0, 0, 0), dawn = new THREE.Color(0.66, 0.590, 0.560);
  // 용수철에 매달린 것처럼 늦게 따라오고 조금 지나쳤다가 돌아온다
  const spring = (value, stiff, damp) => { const v = V(0, 0, 0); return { value, step(goal, dt) { const n = Math.max(1, Math.ceil(dt/0.02)), h = dt/n; for (let k = 0; k < n; k++) { v.addScaledVector(goal, stiff*h).addScaledVector(value, -stiff*h).multiplyScalar(Math.exp(-damp*h)); value.addScaledVector(v, h); } }, stop() { v.set(0, 0, 0); value.set(0, 0, 0); } }; };
  const hairSpring = spring(shared.uHair.value, 52, 6.0), clothSpring = spring(shared.uCloth.value, 70, 8.5), goal = V(0, 0, 0);
  const toLocal = new THREE.Matrix4(), LEGS = ['legL', 'shinL', 'footL', 'legR', 'shinR', 'footR'];
  const rot = (n, x, y, z) => bones[n].rotation.set(x, y, z);
  const place = {
    // speed: 실제 이동 속도(m/s). 걸음의 폭을 맞춘다
    update(dt, speed = 0) {
      clock += dt; for (const k of Object.keys(pose)) pose[k] += (want[k] - pose[k])*(1 - Math.exp(-dt*(k === 'reach' || k === 'jaw' || k === 'run' ? 5 : 3.5)));
      root.updateMatrixWorld(); tmp.setFromMatrixPosition(root.matrixWorld); let turn = 0;
      if (last.x === last.x && dt > 0) { vel.subVectors(tmp, last).divideScalar(dt); if (vel.length() > 8) vel.set(0, 0, 0); turn = Math.atan2(Math.sin(root.rotation.y - yaw0), Math.cos(root.rotation.y - yaw0))/dt; if (Math.abs(turn) > 12) turn = 0; } last.copy(tmp); yaw0 = root.rotation.y;
      place.speed = speed; const wild = 1 - calm, L = pose.lean*wild, A = pose.reach*wild, U = pose.run*wild, C = pose.crouch*wild, Hn = pose.hunch*wild, D = pose.spread*wild, st = pose.stir*wild, tilt = pose.headTilt*wild, pitch = lerp(pose.headPitch, 0.0, calm), yw = pose.headYaw*wild;
      q.setFromRotationMatrix(root.matrixWorld).invert(); tmp.copy(vel).applyQuaternion(q);
      phase += speed*dt/lerp(0.44, 0.66, U)*Math.PI; const g = clamp(speed/1.1)*pose.gait, s = Math.sin(phase), c = Math.cos(phase), br = Math.sin(clock*1.15), sl = Math.sin(clock*0.37 + 1), drift = Math.sin(clock*0.61);
      // 머리카락과 치맛자락: 움직임의 반대쪽으로 쏠리고, 걸음마다 한 번씩 출렁인다
      goal.set(-tmp.x*0.30 + turn*0.05 + s*0.16*g - U*(0.50 + 0.14*Math.sin(clock*2.1))*clamp(speed), 0, -tmp.z*0.26 - U*0.15 + Math.abs(c)*0.10*g); goal.clampLength(0, 1.30); hairSpring.step(goal, dt);
      goal.set(-tmp.x*0.045 + turn*0.012 + s*0.030*g, 0, -tmp.z*0.040 - c*0.012*g); goal.clampLength(0, 0.13); clothSpring.step(goal, dt);
      shared.uClock.value = clock; shared.uStir.value = st; shared.uStride.value = phase; shared.uJaw.value = pose.jaw*wild; if (teeth) teeth.visible = form === 'gown' && pose.jaw*wild > 0.04;
      if ((twitchWait -= dt) < 0) { twitchWait = 2.5 + Math.random()*6; twitch = (Math.random() - 0.5)*0.22*(0.3 + st)*wild; } twitch *= Math.exp(-dt*3.2);
      bones.hips.position.copy(bones.hips.userData.rest); bones.hips.position.y += -Math.abs(s)*lerp(0.012, 0.040, U)*g - U*0.018*g - C*0.40; bones.hips.position.x += s*lerp(0.010, 0.026, U)*g; bones.hips.position.z -= C*0.10;
      rot('hips', L*0.35 + C*0.25, s*lerp(0.06, 0.16, U)*g + drift*0.012*wild, c*0.022*g + sl*0.010*wild); rot('spine', L*0.35 + Hn*0.18 + C*0.35, -s*lerp(0.05, 0.12, U)*g + U*0.06, -c*0.02*g - sl*0.008*wild - U*0.05);
      rot('chest', L*0.20 + Hn*0.22 + br*0.008 + C*0.30, -s*lerp(0.05, 0.12, U)*g - U*0.16, sl*0.006 - U*0.05); rot('neck', 0.02 - L*0.15 + Hn*0.16 + pitch*0.4 - C*0.2, yw*0.4, tilt*0.45);
      rot('head', 0.02 - L*0.42 + pitch*0.6 + br*0.006 - C*0.35, yw*0.6 + twitch*0.5 + drift*0.02*wild, tilt*0.55 + twitch + sl*0.015*wild); rot('jaw', pose.jaw*wild*0.30, 0, 0);
      for (const [S, k] of [['L', 1], ['R', -1]]) {
        // 왼팔은 뻗고 오른팔은 뒤로 벌려 휘젓는다(15). 두 팔을 함께 뻗을 때는 run 을 0 으로 둔다
        const w = k*s*g, back = k < 0 ? U : 0, r = A*(k > 0 ? 1 : 0.86*(1 - U)), sw = Math.sin(clock*0.9 + k)*0.012*wild, open = clamp(r*0.9 + back*0.35 + st*0.12);
        rot(`arm${S}`, -w*lerp(0.20, 0.16, U) - r*lerp(1.12, 1.52, U) + L*0.12 + sw + back*0.42, k*r*-0.10, k*(lerp(-0.20, 0.13, D) - calm*0.05 + r*lerp(-0.06, 0.10, U) + back*0.20 + sl*0.008)); rot(`fore${S}`, -0.07 - D*0.10 - Math.max(0, -w)*0.18 - r*0.40 - back*0.30, k*(-0.10 - r*0.45), k*(r*-0.05 - D*0.05 + back*0.10));
        rot(`hand${S}`, r*-0.95 + 0.02 - D*0.06 + back*0.22, k*(-0.12 - r*0.75 - D*0.10), k*(0.10 - 0.04*D - back*0.10));
        for (let n = 0; n < 4; n++) { const curl = lerp(0.12 + n*0.05, 0.27 + (n % 2)*0.10, open) + Math.sin(clock*0.7 + k*2 + n*0.8)*0.03*wild; rot(`f${n}${S}`, (n - 1.5)*lerp(0.02, 0.27, open), 0, -k*lerp(curl, curl*0.30, open)); rot(`g${n}${S}`, 0, 0, -k*lerp(curl*1.1, curl*2.0, open)); }
        rot(`th${S}`, lerp(0.05, -0.45, open), 0, k*lerp(-0.05, 0.25, open)); rot(`ti${S}`, lerp(0.05, 0.30, open), 0, -k*0.12);
        rot(`leg${S}`, w*(w > 0 ? lerp(0.36, -0.05, U) : lerp(0.36, 0.42, U)) - L*0.25 - C*1.35 - U*0.10*g, 0, k*lerp(0, 0.10, U)); rot(`shin${S}`, Math.max(0, -k*c*g)*lerp(0.55, 0.85, U) + Math.max(0, w)*0.72*U + U*0.10*g + C*1.5, 0, 0); rot(`foot${S}`, -w*lerp(0.14, 0.30, U) + Math.max(0, w)*0.10*U + 0.02 - C*0.15, 0, 0);
      }
      inner.updateMatrixWorld(true); toLocal.copy(inner.matrixWorld).invert(); LEGS.forEach((n, k) => shared.uLeg.value[k].setFromMatrixPosition(bones[n].matrixWorld).applyMatrix4(toLocal));
      eyes.forEach((e) => e.rotation.set(place.gaze.pitch, place.gaze.yaw, 0)); aura.update(dt);
    },
    gaze: { yaw: 0, pitch: 0 }, speed: 0, get phase() { return phase; }, set phase(v) { phase = v; }, get clock() { return clock; },
    set(o) { Object.assign(want, o); }, snap(o = {}) { Object.assign(want, o); Object.assign(pose, want); hairSpring.stop(); clothSpring.stop(); last.x = NaN; },
  };

  // 0: 귀신의 모습 → 0.55 쯤: 맑아진 모습으로 발끝부터 흩어짐(목표 16) → 1: 모두 금빛 입자가 되어 사라짐. 거꾸로 돌려도 된다
  function setPeaceful(value = 0) {
    progress = clamp(Number(value) || 0); calm = smooth(PEACE[0], PEACE[1], progress); const k = clamp((progress - FADE[0])/(FADE[1] - FADE[0]));
    shared.uPeace.value = calm; shared.uFront.value = k > 0 ? lerp(RISE[0], RISE[1], Math.pow(k, 1.8)) : -1; shared.uFeet.value = lerp(0.92, 1, calm); shared.uDim.value = lerp(0.42, 1.0, calm); light(); return progress;
  }
  const light = () => shared.uGlow.value.copy(base).lerp(dawn, calm);
  // 살갗과 옷 위의 점을 고른다. 입자가 그 자리에서 떠오른다. pick: [{ mesh, v }], out: Float32Array(3n)
  function surface(n, rnd) { const src = meshes.filter((m) => m !== figure && m.material !== mats.teeth && m.material !== mats.lash && m.material !== mats.scalp), size = src.map((m) => m.geometry.attributes.position.count*(m.material === mats.hair ? 0.10 : m.material === mats.skin ? 0.55 : 1)), sum = size.reduce((a, b) => a + b, 0), out = []; for (let k = 0; k < n; k++) { let t = rnd()*sum, i = 0; while (i < src.length - 1 && t > size[i]) t -= size[i++]; out.push({ mesh: src[i], v: Math.floor(rnd()*src[i].geometry.attributes.position.count) }); } return out; }
  function locate({ mesh, v }, out) { const a = calm > 0.5 && mesh.geometry.attributes.calmPos || mesh.geometry.attributes.position; return mesh.applyBoneTransform(v, out.fromBufferAttribute(a, v)); }

  const body = {
    root, inner, bones, shared, ready, lod, pose: place, setPeaceful, surface, locate, get peaceful() { return progress; }, get calm() { return calm; }, get current() { return pose; }, get built() { return !steps.length; }, finish() { while (next()); },
    headPosition(out) { return bones.head.localToWorld(out.set(0, 0.07, 0.05)); },
    get form() { return form; }, setForm(f) { if (f !== form) setForm(f); },
    setGlow(color, k = 1) { base.set(color).multiplyScalar(k); light(); },
    dispose() { disposed = true; aura.dispose(); geos.forEach((g) => g.dispose()); Object.values(mats).forEach((m) => m.dispose()); textures.forEach((t) => t.dispose()); skeleton.dispose(); root.removeFromParent(); },
  };
  const aura = createGhostAura(body, detail); body.aura = aura; return body;
}

/* ------------------------------------------------------------------ 합성: 몸을 따로 그린 뒤 흐리게 겹친다 */

const QUAD_VERT = 'out vec2 vUv; void main(){ vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(vUv*2.0 - 1.0, 0.0, 1.0); }';

export function createGhostVeil(engine, body) {
  const { renderer, scene, camera, events } = engine; void events;
  const LOOK = { high: [1152, 1408, 4], medium: [576, 832, 2], low: [352, 544, 0] };
  const params = { opacity: 0, soft: 1, shade: 0, glitch: 0, double: 0, halo: 0, gloom: 0, mist: 0 };              // 0~1 (soft 는 2까지)
  const cam = new THREE.PerspectiveCamera(); cam.matrixAutoUpdate = false; cam.layers.set(GHOST_LAYER);
  let level = null, main = null, half = [], W = 1, H = 1, time = 0;
  const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  const blurMat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending, uniforms: { tA: { value: null }, uDir: { value: new THREE.Vector2() }, uMax: { value: new THREE.Vector2() } }, vertexShader: 'precision highp float;' + QUAD_VERT,
    fragmentShader: 'precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tA; uniform vec2 uDir, uMax; void main(){ vec4 s = vec4(0.0); float w = 0.0; for (int i = -6; i <= 6; i++){ float k = exp(-float(i*i)*0.075); vec2 p = vUv*uMax + uDir*float(i)/6.0; s += texture(tA, clamp(p, vec2(0.0), uMax))*k; w += k; } o = s/w; }',
  });
  const blurScene = new THREE.Scene(), blurMesh = new THREE.Mesh(tri, blurMat); blurMesh.frustumCulled = false; blurScene.add(blurMesh); const blurCam = new THREE.Camera();
  const u = {
    tSharp: { value: null }, tDepth: { value: null }, tSoft: { value: null }, uRect: { value: new THREE.Vector4() }, uMax: { value: new THREE.Vector2() }, uDepth: { value: 0 }, uTime: { value: 0 }, uSoft: { value: 1 },
    uOpacity: { value: 0 }, uShade: { value: 0 }, uShadeColor: { value: new THREE.Color(0.0030, 0.0036, 0.0044) }, uGlitch: { value: 0 }, uDouble: { value: 0 }, uHalo: { value: new THREE.Color(0, 0, 0) }, uGloom: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, fog: false, uniforms: u, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'uniform vec4 uRect; out vec2 vUv; void main(){ vec2 c = position.xy; vUv = c; gl_Position = vec4(mix(uRect.xy, uRect.zw, c), 0.0, 1.0); }',
    fragmentShader: /* glsl */`precision highp float; in vec2 vUv; layout(location = 0) out vec4 o;
      uniform sampler2D tSharp, tDepth, tSoft; uniform vec2 uMax; uniform float uDepth, uTime, uSoft, uOpacity, uShade, uGlitch, uDouble, uGloom; uniform vec3 uShadeColor, uHalo;
      float h1(float n){ return fract(sin(n*127.1)*43758.5453); } float h2(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*45758.5453); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(h2(i), h2(i + vec2(1,0)), f.x), mix(h2(i + vec2(0,1)), h2(i + 1.0), f.x), f.y); }
      vec4 grab(vec2 p){ p = clamp(p, vec2(0.0), vec2(1.0)); return mix(texture(tSharp, p*uMax), texture(tSoft, p), clamp(uSoft, 0.0, 1.0)); }
      void main(){
        vec2 p = vUv;
        float row = floor(vUv.y*46.0), beat = floor(uTime*17.0); p.x += uGlitch*(h1(row + beat*7.0) - 0.5)*0.16*step(0.62, h1(row*3.0 + beat)); p.x += uGlitch*0.012*sin(vUv.y*60.0 + uTime*40.0);
        vec4 c = grab(p);
        if (uDouble > 0.001){ vec2 d = vec2(0.030 + 0.010*sin(uTime*7.0), 0.0)*uDouble; c = c*0.60 + grab(p + d)*0.22 + grab(p - d*1.35)*0.18; }
        // 사라질 때 연기처럼 위에서부터 성글어진다
        float n = vn(vec2(vUv.x*7.0, vUv.y*9.0 - uTime*0.55))*0.6 + vn(vec2(vUv.x*19.0, vUv.y*23.0 - uTime*1.1))*0.4, k = uOpacity*1.5 - 0.25;
        float a = uOpacity >= 0.999 ? 1.0 : smoothstep(n - 0.25, n + 0.25, k)*smoothstep(0.0, 0.35, uOpacity);
        c *= a; vec4 wide = texture(tSoft, vUv);
        c.rgb = mix(c.rgb, uShadeColor*c.a, uShade) + uHalo*wide.a*(1.0 - c.a)*a;
        // 귀신 뒤쪽으로 어둠이 고인다. 푸른 기운만 희미하게 남는다
        vec2 q = (vUv - vec2(0.5, 0.52))*vec2(2.0, 1.92); float dark = uGloom*a*pow(clamp(1.0 - dot(q, q), 0.0, 1.0), 1.4); c.rgb += vec3(0.0014, 0.0030, 0.0052)*dark*(1.0 - c.a); c.a += (1.0 - c.a)*dark;
        if (c.a < 0.003 && dot(c.rgb, vec3(1.0)) < 1e-4) discard;
        float d = texture(tDepth, vUv*uMax).r; gl_FragDepth = d >= 0.99999 ? uDepth : d; o = c;
      }`,
  });
  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(quad, material); mesh.name = 'ghostVeil'; mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.visible = false; mesh.layers.set(VEIL_LAYER); scene.add(mesh); camera.layers.enable(VEIL_LAYER);
  // 뒤쪽 벽의 그늘(AO)이 몸 위로 비치지 않도록 진하게 보이는 곳에만 깊이를 남긴다
  const solidMat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, transparent: true, colorWrite: false, depthWrite: true, fog: false, uniforms: u, vertexShader: material.vertexShader,
    fragmentShader: 'precision highp float; in vec2 vUv; layout(location = 0) out vec4 o; uniform sampler2D tSharp, tDepth; uniform vec2 uMax; void main(){ if (texture(tSharp, vUv*uMax).a < 0.25) discard; o = vec4(0.0); gl_FragDepth = texture(tDepth, vUv*uMax).r; }' });
  const solid = new THREE.Mesh(quad, solidMat); solid.name = 'ghostDepth'; solid.frustumCulled = false; solid.renderOrder = 5.5; solid.visible = false; solid.layers.set(VEIL_LAYER); scene.add(solid);
  scene.add(body.root); body.root.visible = false; const aura = body.aura; aura.group.traverse((o) => o.layers.set(VEIL_LAYER)); aura.group.visible = false; scene.add(aura.group);

  function free() { for (const t of [main, ...half]) { t?.depthTexture?.dispose(); t?.dispose(); } main = null; half = []; }
  function allocate() {
    free(); level = engine.quality; const [w, h, samples] = LOOK[level] || LOOK.medium; W = w; H = h;
    main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }); main.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    half = [0, 1].map(() => new THREE.WebGLRenderTarget(w >> 1, h >> 1, { type: THREE.HalfFloatType, depthBuffer: false }));
  }

  const p4 = new THREE.Vector4(), rect = new THREE.Vector4(), right = V(0, 0, 0), up = V(0, 0, 0), mid = V(0, 0, 0), clear = new THREE.Color(), crop = new THREE.Matrix4();
  const size = { w: 0.60, y0: -0.10, y1: 1.86 };
  // 화면에서 몸이 차지하는 네모
  function rectOf() {
    right.setFromMatrixColumn(camera.matrixWorld, 0); up.set(0, 1, 0); let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    body.root.updateMatrixWorld(); mid.setFromMatrixPosition(body.root.matrixWorld);
    const yaw = body.root.rotation.y, sn = Math.sin(yaw), cs = Math.cos(yaw), far = 0.48 + 0.42*body.current.reach;
    for (let n = 0; n < 8; n++) {
      const a = n & 1 ? size.w : -size.w, b = n & 2 ? far : -far, y = n & 4 ? size.y1 : size.y0; p4.set(mid.x + a*cs + b*sn, mid.y + y, mid.z - a*sn + b*cs, 1).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
      if (p4.w < 0.03) { x0 = y0 = -1; x1 = y1 = 1; continue; }
      x0 = Math.min(x0, p4.x/p4.w); x1 = Math.max(x1, p4.x/p4.w); y0 = Math.min(y0, p4.y/p4.w); y1 = Math.max(y1, p4.y/p4.w);
    }
    return rect.set(Math.max(-1, x0), Math.max(-1, y0), Math.min(1, x1), Math.min(1, y1));
  }

  // 매 프레임, 위치와 자세가 정해진 뒤에 부른다. 아무것도 보이지 않으면 비용이 없다
  function render(dt = 0) {
    time += dt; const on = params.opacity > 0.002 && body.built && camera.parent !== undefined;
    mesh.visible = solid.visible = false; aura.group.visible = on; if (!on) return false;
    aura.sync(params.opacity, params.mist);
    camera.updateMatrixWorld(); mid.setFromMatrixPosition(body.root.matrixWorld);
    const { x: x0, y: y0, z: x1, w: y1 } = rectOf(); if (x1 - x0 < 0.002 || y1 - y0 < 0.002) return false;
    p4.set(mid.x, 1.0, mid.z, 1).applyMatrix4(camera.matrixWorldInverse); if (p4.z > 0.9) return false; const dist = Math.max(0.15, -p4.z);
    if (level !== engine.quality || !main) allocate();
    const post = engine.postfx.target, pw = (post?.width || 1280)*(x1 - x0)*0.5, ph = (post?.height || 720)*(y1 - y0)*0.5, k = Math.min(level === 'high' ? 1.8 : 1.35, W/pw, H/ph), vw = clamp(Math.round(pw*k), 8, W), vh = clamp(Math.round(ph*k), 8, H);
    cam.matrixWorld.copy(camera.matrixWorld); cam.matrixWorldInverse.copy(camera.matrixWorldInverse); cam.near = camera.near; cam.far = camera.far;
    const sx = 2/(x1 - x0), sy = 2/(y1 - y0); crop.set(sx, 0, 0, -(x1 + x0)/(x1 - x0), 0, sy, 0, -(y1 + y0)/(y1 - y0), 0, 0, 1, 0, 0, 0, 0, 1);
    cam.projectionMatrix.multiplyMatrices(crop, camera.projectionMatrix); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    body.lod.pick(dist); for (const o of scene.children) if (o.isLight && !o.layers.isEnabled(GHOST_LAYER)) o.layers.enable(GHOST_LAYER);
    body.shared.uPixel.value.set(0.62/(camera.projectionMatrix.elements[5]*0.5*(post?.height || 720)*k), dist);

    const keep = { target: renderer.getRenderTarget(), bg: scene.background, auto: renderer.shadowMap.autoUpdate, alpha: renderer.getClearAlpha(), world: scene.matrixWorldAutoUpdate }; renderer.getClearColor(clear);
    scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0x000000, 0); body.root.visible = true;
    main.viewport.set(0, 0, vw, vh); main.scissor.set(0, 0, vw, vh); main.scissorTest = true;
    renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, cam);
    body.root.visible = false; scene.background = keep.bg;
    // 흐림: 실제 크기로 약 1.5cm 번지게 한다
    const perMeter = (post?.height || 720)*0.5*camera.projectionMatrix.elements[5]/dist*k, r = clamp(params.soft, 0, 2)*0.021*perMeter;
    u.uMax.value.set(vw/W, vh/H); blurMat.uniforms.uMax.value.copy(u.uMax.value);
    for (const t of half) { t.viewport.set(0, 0, W >> 1, H >> 1); }
    blurMat.uniforms.tA.value = main.texture; blurMat.uniforms.uDir.value.set(r/W, 0); renderer.setRenderTarget(half[0]); renderer.render(blurScene, blurCam);
    blurMat.uniforms.tA.value = half[0].texture; blurMat.uniforms.uDir.value.set(0, r/vh); blurMat.uniforms.uMax.value.set(1, 1); renderer.setRenderTarget(half[1]); renderer.render(blurScene, blurCam);
    renderer.setRenderTarget(keep.target); renderer.setClearColor(clear, keep.alpha); renderer.shadowMap.autoUpdate = keep.auto;

    p4.applyMatrix4(camera.projectionMatrix); u.uDepth.value = clamp(p4.z/p4.w*0.5 + 0.5, 0, 0.99998);
    u.tSharp.value = main.texture; u.tDepth.value = main.depthTexture; u.tSoft.value = half[1].texture; u.uRect.value.set(x0, y0, x1, y1); u.uTime.value = time;
    u.uSoft.value = params.soft; u.uOpacity.value = params.opacity; u.uShade.value = params.shade; u.uGlitch.value = params.glitch; u.uDouble.value = params.double; u.uHalo.value.setRGB(0.030, 0.040, 0.048).multiplyScalar(params.halo); u.uGloom.value = params.gloom;
    mesh.visible = true; solid.visible = params.opacity > 0.85 && params.glitch < 0.05; return true;
  }

  // 로딩 화면에서 눈앞에 세워 한 번 그려 본다. 처음 나타날 때 그림판을 잡고 도형을 올리느라 멈추지 않는다
  function warm() {
    const at = body.root.position.clone(), o = params.opacity, form = body.form; camera.updateMatrixWorld(); mid.set(0, 0, -1).transformDirection(camera.matrixWorld); mid.y = 0; mid.normalize();
    const to = mid.clone(); params.opacity = 0.5;
    try { for (const [f, d] of [['figure', 1.5], ['gown', 5], ['gown', 2.6], ['gown', 1.3]]) { body.setForm(f); body.root.position.set(camera.position.x + to.x*d, 0, camera.position.z + to.z*d); render(0); } } finally { body.setForm(form); body.root.position.copy(at); params.opacity = o; mesh.visible = solid.visible = aura.group.visible = false; }
  }

  return { params, render, warm, mesh, uniforms: u, dispose() { free(); quad.dispose(); tri.dispose(); material.dispose(); solidMat.dispose(); blurMat.dispose(); mesh.removeFromParent(); solid.removeFromParent(); body.root.removeFromParent(); } };
}
