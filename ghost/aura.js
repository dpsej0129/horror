// 서연을 둘러싼 것: 발밑에 감기는 안개(목표 13, 15)와 성불할 때의 금빛 입자(목표 16).
// 몸은 따로 그려 합성하지만 이것들은 본 화면에 바로 그린다. createGhostBody 가 만들어 body.aura 로 둔다.
import * as THREE from 'three';
import { clamp, smooth, random } from './parts.js';

const SPARK_VERT = /* glsl */`
  attribute vec4 seed; attribute float kind; uniform float uFront, uTime, uPeace, uSpread, uScale, uAlpha; varying float vA; varying vec3 vC;
  void main(){
    vec3 p = position; float a = 0.0, size = 0.0036, t = uTime;
    if (kind < 0.5) { // 몸에서 떨어져 나오는 알갱이: 먼저 제자리에서 빛나다가 맴돌며 떠오른다
      float d = uFront - p.y - (seed.x - 0.5)*0.30, on = smoothstep(-0.24, 0.06, d), age = max(0.0, d - 0.50 - 0.45*seed.y), an = age*(1.0 + 1.6*seed.z)*(seed.w > 0.35 ? 1.0 : -0.5), c = cos(an), s = sin(an), r = 1.0 + age*(0.4 + 1.3*seed.w);
      p.xz = mat2(c, s, -s, c)*p.xz*r; p.y += age*(0.18 + 0.55*seed.z) + 0.02*age*sin(t*1.7 + seed.x*40.0); p += 0.010*min(1.0, age*6.0 + 0.12)*vec3(sin(t*1.1 + seed.y*50.0), sin(t*0.9 + seed.z*50.0), cos(t*1.3 + seed.x*50.0));
      a = on*(1.0 - smoothstep(0.35, 1.25, age))*(0.62 + 0.50*step(0.55, seed.w)); size *= 0.58 + 0.90*seed.z*seed.z + 1.8*step(0.985, seed.x);
    } else if (kind < 1.5) { // 몸을 감아 도는 띠
      float s = fract(seed.x + t*(0.022 + 0.012*seed.w)), th = -1.25 + s*6.7 + 0.10*sin(t*0.4), r = 0.385 + 0.025*sin(s*9.0) + (seed.y - 0.5)*(0.018 + 0.13*pow(seed.w, 5.0)), w = smoothstep(0.0, 0.10, s)*smoothstep(1.0, 0.86, s)*(0.40 + 0.60*max(cos(th), smoothstep(0.62, 0.86, s)));
      p = vec3(sin(th)*r, 0.36 + s*0.90 + (seed.z - 0.5)*(0.022 + 0.14*pow(seed.w, 5.0)), cos(th)*r*0.85); p.y += 0.012*sin(t*1.4 + seed.y*30.0);
      a = uSpread*w*(0.35 + 0.65*seed.z); size *= 0.40 + 0.95*pow(seed.w, 3.0) + 1.5*step(0.985, seed.y);
    } else { // 멀리 흩어진 불티
      float y = fract(seed.y + t*0.018*(0.5 + seed.z)); p = vec3((seed.x - 0.5)*2.5, y*2.0, (seed.w - 0.5)*1.3); p.x += 0.06*sin(t*0.5 + seed.z*40.0); a = uSpread*smoothstep(0.0, 0.1, y)*smoothstep(1.0, 0.8, y)*0.8*exp(-1.2*abs(p.x)); size *= 0.55 + 0.9*seed.z*seed.z;
    }
    float tw = 0.60 + 0.40*sin(t*(1.5 + 4.0*seed.z) + seed.x*80.0); vec4 v = modelViewMatrix*vec4(p, 1.0); v.z += 0.030; gl_Position = projectionMatrix*v;
    float px = size*uScale/max(0.1, -v.z); vA = a*tw*uAlpha*min(1.0, px*0.75 + 0.10); gl_PointSize = a < 0.003 ? 0.0 : clamp(px*4.2, 2.0, 60.0); vC = mix(vec3(1.0, 0.42, 0.10), vec3(1.0, 0.66, 0.27), seed.w);
  }`;
const SPARK_FRAG = /* glsl */`varying float vA; varying vec3 vC; void main(){ float d = length(gl_PointCoord - 0.5)*2.0; if (d > 1.0 || vA < 0.002) discard; float core = smoothstep(0.34, 0.08, d), glow = pow(1.0 - d, 2.6)*0.32; gl_FragColor = vec4((vC*(core*1.05 + glow) + vec3(0.18, 0.20, 0.12)*core*core)*vA, (core + glow*0.6)*vA); }`;

const MIST_VERT = /* glsl */`
  attribute vec4 seed; uniform float uTime; uniform vec3 uDrift; varying vec2 vUv; varying vec3 vS; varying float vY, vK;
  void main(){ vUv = position.xy; vS = seed.xyz; float th = seed.x*6.2832 + uTime*(0.10 + 0.16*seed.y), r = 0.22 + 0.34*seed.y, size = 0.15 + 0.17*seed.z, life = fract(seed.w + uTime*0.05); vK = smoothstep(0.0, 0.3, life)*smoothstep(1.0, 0.6, life);
    vec3 c = vec3(sin(th)*r, 0.03 + 0.13*seed.z*life + 0.03*seed.w, cos(th)*r) + uDrift*(0.3 + life); vec4 v = modelViewMatrix*vec4(c, 1.0); v.xy += position.xy*size*vec2(1.25, 0.75); v.z += 0.05; vY = c.y + position.y*size*0.75; gl_Position = projectionMatrix*v; }`;
const MIST_FRAG = /* glsl */`uniform float uTime, uMist; uniform vec3 uTint; varying vec2 vUv; varying vec3 vS; varying float vY, vK;
  float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*45758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0 - 2.0*f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + 1.0), f.x), f.y); }
  void main(){ float d = length(vUv); if (d > 1.0) discard; vec2 q = vUv*1.9 + vS.xy*37.0; q += vec2(n(q*1.3 + uTime*0.12), n(q*1.3 + 9.0 - uTime*0.10))*1.7; float f = n(q)*0.55 + n(q*2.3 + 3.0)*0.30 + n(q*5.1)*0.15, wisp = smoothstep(0.42, 0.74, f)*(1.0 - d*d)*(1.0 - d*d);
    float a = wisp*vK*uMist*smoothstep(0.0, 0.10, vY); gl_FragColor = vec4(uTint*a, a*0.55); }`;

export function createGhostAura(body, detail) {
  const group = new THREE.Group(); group.name = 'ghostAura'; const rnd = random(1618), nBody = [2000, 6500, 14000][detail], nBand = [600, 1800, 3600][detail], nFar = [50, 110, 170][detail], N = nBody + nBand + nFar;
  const pos = new Float32Array(N*3), seed = new Float32Array(N*4).map(() => rnd()), kind = new Float32Array(N).map((_, k) => (k < nBody ? 0 : k < nBody + nBand ? 1 : 2));
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); sg.setAttribute('seed', new THREE.BufferAttribute(seed, 4)); sg.setAttribute('kind', new THREE.BufferAttribute(kind, 1));
  const su = { uFront: { value: -1 }, uTime: { value: 0 }, uPeace: { value: 0 }, uSpread: { value: 0 }, uScale: { value: 500 }, uAlpha: { value: 1 } }, blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const sparks = new THREE.Points(sg, new THREE.ShaderMaterial({ ...blend, uniforms: su, vertexShader: SPARK_VERT, fragmentShader: SPARK_FRAG })); sparks.name = 'ghostSparks'; sparks.frustumCulled = false; sparks.renderOrder = 7; sparks.visible = false; group.add(sparks);
  sparks.onBeforeRender = (r, _s, cam) => { const t = r.getRenderTarget(), h = t ? t.height : r.domElement.height; su.uScale.value = h*0.5*cam.projectionMatrix.elements[5]; };

  const mg = new THREE.InstancedBufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); mg.setIndex([0, 1, 2, 0, 2, 3]); mg.instanceCount = [7, 12, 18][detail]; mg.setAttribute('seed', new THREE.InstancedBufferAttribute(new Float32Array(mg.instanceCount*4).map(() => rnd()), 4));
  const mu = { uTime: { value: 0 }, uMist: { value: 0 }, uTint: { value: new THREE.Color(0.060, 0.064, 0.066) }, uDrift: { value: new THREE.Vector3() } }, mist = new THREE.Mesh(mg, new THREE.ShaderMaterial({ ...blend, side: THREE.DoubleSide, uniforms: mu, vertexShader: MIST_VERT, fragmentShader: MIST_FRAG })); mist.name = 'ghostMist'; mist.frustumCulled = false; mist.renderOrder = 6; mist.visible = false; group.add(mist);

  let picks = null, cursor = 0; const tmp = new THREE.Vector3();
  // 몸의 자세가 바뀌므로 입자가 붙은 자리를 조금씩 돌아가며 다시 잰다
  function follow(all) { if (!picks) { picks = body.surface(nBody, rnd); all = true; } const n = all ? nBody : Math.ceil(nBody/24); for (let k = 0; k < n; k++) { const i = cursor = (cursor + 1) % nBody; body.locate(picks[i], tmp); pos[i*3] = tmp.x; pos[i*3 + 1] = tmp.y; pos[i*3 + 2] = tmp.z; } sg.attributes.position.needsUpdate = true; }
  let was = false;
  return {
    group, sparks, mist,
    update(dt) {
      su.uTime.value += dt; mu.uTime.value += dt; const p = body.peaceful, on = p > 0.2 && p < 1 && body.built; mu.uDrift.value.copy(body.shared.uCloth.value).multiplyScalar(1.6);
      if (on) { body.inner.updateMatrixWorld(true); follow(!was); su.uFront.value = body.shared.uFront.value; su.uPeace.value = body.calm; su.uSpread.value = smooth(0.24, 0.50, p)*(1 - smooth(0.86, 0.99, p)); } was = on; sparks.visible = on;
    },
    // 몸의 자리로 옮긴다. 합성할 때마다 부른다
    sync(opacity = 1, amount = 0) { body.root.updateMatrixWorld(); group.position.setFromMatrixPosition(body.root.matrixWorld); group.quaternion.copy(body.root.quaternion); su.uAlpha.value = clamp(opacity*1.2); mu.uMist.value = amount*opacity*(1 - body.calm); mist.visible = mu.uMist.value > 0.01 && body.form !== 'figure'; },
    dispose() { sg.dispose(); mg.dispose(); sparks.material.dispose(); mist.material.dispose(); group.removeFromParent(); },
  };
}
