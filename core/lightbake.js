// 구운 조명(라이트맵)을 셰이더에 잇는다. 자료는 tools/bake.mjs 가 만든 core/bake-data.js 에서 온다.
//
// 빛을 둘로 나눠 굽는다.
//   V : 방마다 하나인 주광원이 그 자리에 닿는 정도(0~1). 밝기, 색, 거리, 벽지의 요철은 셰이더가 실시간 값으로 계산한다
//   B : 나머지 모두. 보조 조명, 구석이 가려진 주변광, 벽과 가구에서 되튄 빛
// 주광원은 약한 몫(REAL)만 실시간 그림자 조명으로 켜고, 켠 만큼 구운 몫에서 뺀다. 그래서 두 배로 밝아지지 않는다.
// 바닥, 벽, 천장은 펼친 그림(라이트맵)을, 가구와 움직이는 것은 집 전체를 덮는 3차원 그림을 위치로 찾아 읽는다.
import * as THREE from 'three';

const REAL = 0.42;              // 실시간으로 켜는 주광원의 몫
const REAL_IN = { seoyeon: 0.55 }; // 창살 그림자가 침대에 또렷하게 지는 방
const GAMMA = 2.6;              // 그림에 담을 때의 감마. 어두운 쪽을 촘촘하게 담는다
const ROOMS = 10;               // 셰이더 배열의 길이: 방 아홉과, 현관 불이 닿는 복도 끝
const NEAR = 0.032;             // 벽면에서 이만큼 안에 있는 면은 벽의 라이트맵을 쓴다
const BLEND = 0.35;             // 복도를 둘로 나눠 구운 경계에서 이만큼씩 양쪽을 섞는다(m)
const WIDE = 0.09;              // 문이 선 벽 두께는 복도로 본다(m). 방으로 보면 닫힌 문의 틈이 방 빛으로 반짝인다
const FADE = 0.35;              // 주광원 자리가 바뀔 때 실시간 몫을 옮기는 시간(초)
export { GAMMA, NEAR };

/* ------------------------------------------------------------------ 셰이더 */

const U = {
  uHbWall: { value: null }, uHbVol: { value: null }, uHbDir: { value: null },
  uHb: { value: new Float32Array(ROOMS*5*4) }, uHbMore: { value: new Float32Array(2*4) }, uHbGrid: { value: new Float32Array(2*4) },
  uHbBox: { value: new Float32Array(ROOMS*3*4) }, uHbRect: { value: new Float32Array(ROOMS*6*4) },
};
let installed = false;
// 방 하나를 둘로 나눠 구운 곳(복도와, 현관 불이 닿는 복도 끝). 벽 하나가 두 쪽에 걸치므로 픽셀마다 고른다
const split = (rooms, set) => { const id = rooms.find((k) => set.rooms[k].home && set.rooms[k].home !== k); const w = set.rooms[set.rooms[id]?.home], h = set.rooms[id], n = (v) => v.toFixed(3); return { half: rooms.indexOf(id), whole: rooms.indexOf(h?.home), z: n(h?.hi[2] ?? -99), x0: n(w ? w.lo[0] - WIDE : 1e3), x1: n(w ? w.hi[0] + WIDE : 1e3), z0: n(h?.lo[2] ?? 1e3), z1: n(w?.hi[2] ?? 1e3) }; };

const VERT_PARS = ({ half, whole }) => /* glsl */`
#if defined( STANDARD ) && ! defined( HOME_OFF )
  flat varying int vHbRoom; flat varying int vHbFace; flat varying vec4 vHbRect; flat varying vec2 vHbHalf; varying float vHbOn;
  uniform vec4 uHbBox[ ${ROOMS*3} ]; uniform vec4 uHbRect[ ${ROOMS*6} ];
  void homeSurface( const in vec3 p, const in vec3 n ) {
    vec2 q = p.xz + n.xz*0.05; float best = 1e9; int r = 0;
    for ( int i = 0; i < ${ROOMS}; i ++ ) { vec2 d = max( uHbBox[ i*3 ].xz - q, q - uHbBox[ i*3 + 1 ].xz ); float m = max( d.x, d.y ); if ( m < best ) { best = m; r = i; } }
    vHbRoom = r; vec4 w = uHbBox[ r*3 + 2 ]; vec3 a = abs( n ); int f = -1; float off = 1.0;
    if ( a.y > 0.93 ) { f = n.y > 0.0 ? 0 : 1; off = n.y > 0.0 ? p.y : ${(2.4).toFixed(1)} - p.y; }
    else if ( a.x > 0.93 ) { f = n.x > 0.0 ? 2 : 3; off = n.x > 0.0 ? p.x - w.x : w.y - p.x; }
    else if ( a.z > 0.93 ) { f = n.z > 0.0 ? 4 : 5; off = n.z > 0.0 ? p.z - w.z : w.w - p.z; }
    vec4 t = f < 0 ? vec4( 0.0 ) : uHbRect[ r*6 + f ];
    vHbHalf = r == ${whole} && f >= 0 ? uHbRect[ ${half*6} + f ].xy - t.xy : vec2( 0.0 );
    vHbFace = f; vHbRect = t; vHbOn = t.z > 0.0 && off > -0.03 && off < uHbBox[ r*3 ].w ? 1.0 : 0.0;
  }
#endif
`;
const VERT = /* glsl */`
#if defined( STANDARD ) && ! defined( HOME_OFF )
  homeSurface( cameraPosition + mvPosition.xyz*mat3( viewMatrix ), normalize( transformedNormal*mat3( viewMatrix ) ) );
#endif
`;
const FRAG_PARS = ({ half, whole, z, x0, x1, z0, z1 }) => /* glsl */`
#ifndef HOME_OFF
#define HOME_BAKED
flat varying int vHbRoom; flat varying int vHbFace; flat varying vec4 vHbRect; flat varying vec2 vHbHalf; varying float vHbOn;
uniform sampler2D uHbWall; uniform highp sampler3D uHbVol; uniform mediump sampler3D uHbDir;
uniform vec4 uHb[ ${ROOMS*5} ]; uniform vec4 uHbMore[ 2 ]; uniform vec4 uHbGrid[ 2 ];
vec3 homeAt() { return cameraPosition - vViewPosition*mat3( viewMatrix ); }
// 이 픽셀의 방. 문틀처럼 벽 두께에 걸친 면은 삼각형 하나가 두 방에 닿으므로 픽셀의 자리로 다시 고른다
int homeRoom( const in vec3 p ) { bool here = vHbRoom == ${whole} || vHbOn < 0.999 && p.x > ${x0} && p.x < ${x1} && p.z > ${z0} && p.z < ${z1}; return here ? ( p.z < ${z} ? ${half} : ${whole} ) : vHbRoom; }
// 점광원 하나의 확산광. lamp: 자리와 닿는 거리
float homeLamp( const in vec4 lamp, const in float decay, const in vec3 p, const in vec3 n ) {
  vec3 v = lamp.xyz - p; float dist = max( length( v ), 1e-3 ), fall = 1.0/max( pow( dist, decay ), 0.01 );
  if ( lamp.w > 0.0 ) { float c = dist/lamp.w; c *= c; fall *= pow2( saturate( 1.0 - c*c ) ); }
  return fall*max( dot( n, v ), 0.0 )/dist;
}
// 구운 빛. n 은 요철까지 들어간 월드 법선
vec3 homeRead( const in int room, const in vec3 at, const in vec3 p, const in vec3 n ) {
  int k = room*5; vec4 bs = uHb[ k ], mc = uHb[ k + 1 ], mp = uHb[ k + 2 ], lo = uHb[ k + 3 ], hi = uHb[ k + 4 ];
  vec4 L;
  if ( vHbOn > 0.999 ) L = textureLod( uHbWall, vHbRect.xy + ( vHbFace < 2 ? at.xz : vHbFace < 4 ? at.zy : at.xy )*vHbRect.zw + ( room == ${half} ? vHbHalf : vec2( 0.0 ) ), 0.0 ); // 자리는 픽셀마다 구한다: 두 방에 걸친 삼각형에서 좌표가 섞이지 않게
  else {
    vec3 s = ( clamp( at + n*uHbGrid[ 1 ].w, lo.xyz, hi.xyz ) - uHbGrid[ 0 ].xyz )*uHbGrid[ 1 ].xyz;
    L = textureLod( uHbVol, s, 0.0 ); vec3 d = textureLod( uHbDir, s, 0.0 ).xyz*2.0 - 1.0;
    // 방향이 있는 간접광을 법선에 맞게 편다 (Geomerics 의 비선형 L1)
    float m = min( length( d ), 0.98 ), q = max( 0.5 + 0.5*dot( n, d )/max( m, 1e-3 ), 1e-3 ), e = 1.0 + 2.0*m, a = ( 1.0 - m )/( 1.0 + m );
    L.rgb *= a + ( 1.0 - a )*( e + 1.0 )*pow( q, e );
  }
  return L.rgb*bs.rgb + mc.rgb*( L.a*homeLamp( mp, mc.w, p, n ) );
}
vec3 homeLight( const in vec3 n ) {
  vec3 p = homeAt(); int room = homeRoom( p ); vec3 sum = homeRead( room, p, p, n );
  if ( room == ${half} || room == ${whole} ) { // 복도를 둘로 나눠 구운 경계는 양쪽을 섞어 이음새가 보이지 않게 한다
    float e = p.z - ( ${z} ), w = 0.5 - 0.5*abs( e )/${BLEND.toFixed(2)};
    if ( w > 0.0 ) sum = mix( sum, homeRead( room == ${half} ? ${whole} : ${half}, vec3( p.xy, ${z} - sign( e )*0.02 ), p, n ), w );
  }
  if ( uHbMore[ 0 ].w > 0.0 ) sum += uHbMore[ 0 ].rgb*homeLamp( uHbMore[ 1 ], uHbMore[ 0 ].w, p, n ); // 실시간 자리를 못 얻은 동적 조명 하나
  return sum;
}
// 실시간 점광원이 이 방의 바탕색에 주는 몫. 이미 구운 빛은 빼고 번들거림만 남긴다. 그림자 없는 첫 자리는 손전등이 되튄 빛(core/player.js 의 bounce)이라 늘 온전하다
float homeShare( const in int slot ) { int k = homeRoom( homeAt() )*5; return slot < NUM_POINT_LIGHT_SHADOWS ? ( slot == 0 ? uHb[ k + 3 ].w : uHb[ k + 4 ].w ) : slot == NUM_POINT_LIGHT_SHADOWS ? 1.0 : uHbGrid[ 0 ].w; }
#endif
`;

// 재질을 만들기 전에 한 번 부른다. 모든 MeshStandardMaterial 이 구운 빛을 읽게 된다.
// 셰이더 조각은 THREE 전체가 함께 쓰므로, 집이 아닌 장면(ui/stage.js 의 물건, 보드 화면)의 재질은 defines.HOME_OFF 로 뺀다
function install(at0) {
  if (installed) return; installed = true;
  const C = THREE.ShaderChunk, swap = (key, from, to) => { if (!C[key].includes(from)) throw new Error(`lightbake: ${key} 에서 고칠 자리를 찾지 못했습니다`); C[key] = C[key].replace(from, to); };
  C.shadowmap_pars_vertex = `${VERT_PARS(at0)}\n${C.shadowmap_pars_vertex}`;
  C.shadowmap_vertex = `${C.shadowmap_vertex}\n${VERT}`;
  const ambient = /return PI \* envMapColor\.rgb \* envMapIntensity[^;]*;/.exec(C.envmap_physical_pars_fragment)?.[0] ?? '!';
  swap('envmap_physical_pars_fragment', ambient, `\n#ifdef HOME_BAKED\nreturn homeLight( worldNormal );\n#else\n${ambient}\n#endif\n`);
  C.envmap_physical_pars_fragment = `${FRAG_PARS(at0)}\n${C.envmap_physical_pars_fragment}`;
  // 점광원 고리 안의 RE_Direct 뒤에서 확산광만 몫만큼 남긴다
  const at = C.lights_fragment_begin.indexOf('getPointLightInfo('), call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', j = C.lights_fragment_begin.indexOf(call, at);
  if (at < 0 || j < 0) throw new Error('lightbake: lights_fragment_begin 에서 고칠 자리를 찾지 못했습니다');
  C.lights_fragment_begin = `${C.lights_fragment_begin.slice(0, j)}#ifdef HOME_BAKED
		{ vec3 hbBefore = reflectedLight.directDiffuse; ${call} reflectedLight.directDiffuse = mix( hbBefore, reflectedLight.directDiffuse, homeShare( UNROLLED_LOOP_INDEX ) ); }
		#else
		${call}
		#endif${C.lights_fragment_begin.slice(j + call.length)}`;
  for (const name of ['standard', 'physical']) Object.assign(THREE.ShaderLib[name].uniforms, U);
}

/* ------------------------------------------------------------------ 자료 풀기 */

const bytes = (b64) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); return a; };
const picture = async (b64) => createImageBitmap(new Blob([bytes(b64)], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });

// 회차에 맞는 자료를 GPU 안에서 풀어 담는 그릇. 두 자료 가운데 큰 쪽에 맞춰 한 번만 만든다
function target(renderer, sets) {
  const most = (f) => Math.max(...sets.map(f)), opt = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
  const W = most((s) => s.wB.width), H = most((s) => s.wB.height), N = [0, 1, 2].map((k) => most((s) => s.size[k])), wall = new THREE.WebGLRenderTarget(W, H, opt), vol = new THREE.WebGL3DRenderTarget(...N, opt), dir = new THREE.WebGL3DRenderTarget(...N, opt);
  // three 는 재질을 만들 때 유니폼을 복사하는데, 렌더 타깃의 텍스처는 복사하지 못한다. 하나를 모든 재질이 함께 쓰게 한다
  for (const t of [wall, vol, dir]) { renderer.initRenderTarget(t); t.texture.isRenderTargetTexture = false; t.texture.clone = () => t.texture; }
  const mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { a: { value: null }, b: { value: null }, uTile: { value: new THREE.Vector4() }, uGamma: { value: 1 } },
    vertexShader: 'in vec3 position; void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'precision highp float; uniform sampler2D a, b; uniform vec4 uTile; uniform float uGamma; out vec4 o; void main(){ ivec2 c = ivec2(gl_FragCoord.xy), t = ivec2(uTile.xy); if (t.x > 0) { int n = int(uTile.w); c = ivec2((c.y % n)*t.x + c.x, (c.y/n)*t.y + int(uTile.z)); } o = vec4(pow(texelFetch(a, c, 0).rgb, vec3(uGamma)), texelFetch(b, c, 0).r); }' });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), mat), scene = new THREE.Scene(), cam = new THREE.Camera(); mesh.frustumCulled = false; scene.add(mesh);
  const U1 = mat.uniforms, source = (im) => { const t = new THREE.Texture(im); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true; return t; };
  return {
    wall, vol, dir, size: [W, H, ...N],
    load({ wB, wV, vB, vV, vD, size: [nx, ny, nz], cols }) {
      const was = renderer.getRenderTarget(), tex = [wB, wV, vB, vV, vD].map(source), draw = (rt, w, h, layer) => { rt.viewport.set(0, 0, w, h); renderer.setRenderTarget(rt, layer); renderer.render(scene, cam); };
      U1.uTile.value.set(0, 0, 0, 0); U1.uGamma.value = GAMMA; U1.a.value = tex[0]; U1.b.value = tex[1]; draw(wall, wB.width, wB.height);
      // y 층을 바둑판으로 늘어놓은 그림을 3차원으로 되돌린다. uTile: 한 칸의 너비와 높이, 지금 그릴 z 겹, 한 줄의 칸 수
      const strip = (rt, a, b, gamma) => { U1.a.value = a; U1.b.value = b; U1.uGamma.value = gamma; for (let z = 0; z < nz; z++) { U1.uTile.value.set(nx, nz, z, cols); draw(rt, nx, ny, z); } };
      strip(vol, tex[2], tex[3], GAMMA); strip(dir, tex[4], tex[4], 1);
      renderer.setRenderTarget(was); tex.forEach((t) => t.dispose()); U1.a.value = U1.b.value = null;
    },
    dispose() { for (const t of [wall, vol, dir]) t.dispose(); mat.dispose(); mesh.geometry.dispose(); },
  };
}

const unpack = async (set) => { const [wB, wV, vB, vV, vD] = await Promise.all([set.wall.B, set.wall.V, set.vol.B, set.vol.V, set.vol.D].map(picture)); return { wB, wV, vB, vV, vD, size: set.vol.size, cols: set.vol.cols }; };

/* ------------------------------------------------------------------ 실행 */

// 자료가 없으면 null. 그때는 예전처럼 실시간 조명만 쓴다
export async function createBakedLight(renderer, data) {
  if (!data?.sets?.[1]) return null;
  const made = new Map(), served = new Map(); let T;
  try { for (const n in data.sets) made.set(Number(n), await unpack(data.sets[n])); T = target(renderer, [...made.values()]); } catch (err) { console.warn('[lightbake] 구운 자료를 풀지 못해 실시간 조명만 씁니다', err); return null; }
  install(split(data.rooms, data.sets[1])); U.uHbWall.value = T.wall.texture; U.uHbVol.value = T.vol.texture; U.uHbDir.value = T.dir.texture;
  let key = 0, set = null, loop = 1; const index = new Map(data.rooms.map((id, i) => [id, i])), missing = new Set();

  function use(n) {
    loop = n; const k = n === 5 && data.sets[5] ? 5 : 1; if (k === key) return; key = k; set = data.sets[k]; const t = made.get(k), G = U.uHbGrid.value, { origin, cell } = set.vol, [W, H, ...N] = T.size, fw = t.wB.width/W, fh = t.wB.height/H; T.load(t);
    G.set(origin, 0); G.set([1/(N[0]*cell[0]), 1/(N[1]*cell[1]), 1/(N[2]*cell[2]), cell[0]*0.6], 4);
    data.rooms.forEach((id, i) => { const r = set.rooms[id], cut = data.rooms.map((k) => set.rooms[k]).find((q, j) => j !== i && q.home === id), away = r.home && r.home !== id ? 1e5 : 0; const wide = cut ? WIDE : 0; U.uHbBox.value.set([r.lo[0] + away - wide, 0, cut ? cut.lo[2] : r.lo[2], r.near ?? NEAR, r.hi[0] + away + wide, 0, r.hi[2], 0, ...r.planes], i*12); U.uHbRect.value.set(r.rects.flatMap(([a, b, c, d]) => [a*fw, b*fh, c*fw, d*fh]), i*24); U.uHb.value.set(r.clampLo, i*20 + 12); U.uHb.value.set(r.clampHi, i*20 + 16); });
    served.clear();
  }
  use(1);

  return {
    use, restore() { key = 0; use(loop); }, get set() { return set; }, get loop() { return loop; },
    /** 이 조명을 어떻게 다룰지: 'main' 실시간 자리도 쓰는 주광원, 'baked' 이미 구움, null 굽지 않음 */
    kind(source) { const r = set.rooms[source.room]; if (!r) return null; return r.main === source.key ? 'main' : set.loops[loop]?.[source.room]?.lights[source.key] ? 'baked' : null; },
    served: (source) => served.get(source.key) ?? 0,
    serve(source, v) { served.set(source.key, v); }, FADE,
    // 조명의 지금 세기로 구운 빛의 배율을 정한다. 깜빡임, 정전, 회차별 색이 모두 여기로 들어온다
    update(byKey, slots, linked) {
      const A = U.uHb.value;
      data.rooms.forEach((id, i) => {
        const r = set.rooms[id], L = set.loops[loop]?.[id], o = i*20; if (!L) { if (!missing.has(id)) { missing.add(id); console.warn(`[lightbake] ${id}: 구운 자료가 없습니다`); } return; }
        let k = L.env; for (const name in L.lights) { const [I0, w] = L.lights[name], s = byKey.get(name); if (s && I0 > 0) k += w*(s.light.visible ? s.light.intensity : 0)/I0; else if (!s) k += w; }
        A[o] = L.tint[0]*k; A[o + 1] = L.tint[1]*k; A[o + 2] = L.tint[2]*k;
        const m = byKey.get(r.main), l = m?.light, part = REAL_IN[m?.room] ?? REAL, real = 1 - part*(served.get(r.main) ?? 0);
        if (l) { const v = (l.visible ? l.intensity : 0)*real; A[o + 4] = l.color.r*v; A[o + 5] = l.color.g*v; A[o + 6] = l.color.b*v; A[o + 7] = l.decay; A[o + 8] = m.pos.x; A[o + 9] = m.pos.y; A[o + 10] = m.pos.z; A[o + 11] = l.distance; } else A[o + 4] = A[o + 5] = A[o + 6] = 0;
        // 실시간 그림자 조명의 확산광 몫: 자기 방은 REAL, 문 없이 이어진 방은 이미 구웠으니 0, 문 너머는 온전히
        for (let j = 0; j < 2; j++) { const s = slots.shadow[j]; A[o + 15 + j*4] = !s || !s.baked ? 1 : s.key === r.main ? part : linked(s.room, r.home) ? 0 : 1; }
      });
      U.uHbGrid.value[3] = slots.point?.baked ? 0 : 1;
      // 실시간 자리는 하나뿐인데 동적 조명이 더 있을 때(옷장 속, 엔딩의 새벽빛) 확산광만 셰이더에서 더한다. 없으면 계산도 하지 않는다
      const M = U.uHbMore.value, x = slots.extra; if (x) { const { color: c, intensity: v, decay, distance } = x.light; M.set([c.r*v, c.g*v, c.b*v, Math.max(decay, 1e-3), x.pos.x, x.pos.y, x.pos.z, distance]); } else M[3] = 0;
    },
    dispose() { T.dispose(); made.forEach((t) => [t.wB, t.wV, t.vB, t.vV, t.vD].forEach((b) => b.close())); },
  };
}
