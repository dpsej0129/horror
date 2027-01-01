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
const ROOMS = 10;               // 방 아홉과, 현관 불이 닿는 복도 끝
const COLS = 14;                // 방 하나의 값: 0 배율, 1~2 주광원, 3~4 방의 범위, 5~7 벽의 자리, 8~13 면마다 라이트맵의 자리
const CELL = 0.025, EDGE = 1;   // 어느 자리가 어느 방인지 담은 평면도의 칸과 바깥 여유(m)
const NEAR = 0.032;             // 벽면에서 이만큼 안에 있는 면은 벽의 라이트맵을 쓴다
const BLEND = 0.35;             // 복도를 둘로 나눠 구운 경계에서 이만큼씩 양쪽을 섞는다(m)
const WIDE = 0.09;              // 문이 선 벽 두께는 복도로 본다(m). 방으로 보면 닫힌 문의 틈이 방 빛으로 반짝인다
const FADE = 0.35;              // 주광원 자리가 바뀔 때 실시간 몫을 옮기는 시간(초)
export { GAMMA, NEAR };

/* ------------------------------------------------------------------ 셰이더 */

// 방의 값과 평면도는 작은 텍스처로 넘긴다. 유니폼 배열을 계산한 번호로 찾아 읽으면 셰이더 컴파일이 크게 느려진다
const table = (data, w, h, format, type) => { const t = new THREE.DataTexture(data, w, h, format, type); t.clone = () => t; t.needsUpdate = true; return t; }; // 모든 재질이 하나를 함께 쓴다
const values = new Float32Array(ROOMS*COLS*4);
const U = {
  uHbWall: { value: null }, uHbVol: { value: null }, uHbDir: { value: null }, uHbMap: { value: null }, uHbMapAt: { value: new THREE.Vector2() }, uHbRoom: { value: table(values, COLS, ROOMS, THREE.RGBAFormat, THREE.FloatType) },
  uHbMore: { value: new Float32Array(2*4) }, uHbGrid: { value: new Float32Array(2*4) },
};
let installed = false;
// 방 하나를 둘로 나눠 구운 곳(복도와, 현관 불이 닿는 복도 끝). 벽 하나가 두 쪽에 걸치므로 픽셀마다 고른다
const split = (rooms, set) => { const id = rooms.find((k) => set.rooms[k].home && set.rooms[k].home !== k); const w = set.rooms[set.rooms[id]?.home], h = set.rooms[id], n = (v) => v.toFixed(3); return { half: rooms.indexOf(id), whole: rooms.indexOf(h?.home), z: n(h?.hi[2] ?? -99), x0: n(w ? w.lo[0] - WIDE : 1e3), x1: n(w ? w.hi[0] + WIDE : 1e3), z0: n(h?.lo[2] ?? 1e3), z1: n(w?.hi[2] ?? 1e3) }; };

// 방의 값을 정점에서 골라 넘긴다. 넘길 자리가 모자란 기기(thin)는 번호만 넘기고 픽셀에서 읽는다
const FLAT = { vHbA: 0, vHbB: 1, vHbC: 2, vHbLo: 3, vHbHi: 4 }, room = (col, row = 'vHbId.x') => `texelFetch( uHbRoom, ivec2( ${col}, ${row} ), 0 )`;
const VARYING = (thin) => `flat varying ivec2 vHbId; varying float vHbOn; uniform highp sampler2D uHbRoom;\n${thin ? '' : `flat varying vec4 ${Object.keys(FLAT).join(', ')};`}`;
const VERT_PARS = ({ thin }) => /* glsl */`
#if defined( STANDARD ) && ! defined( HOME_OFF )
  ${VARYING(thin)}
  uniform sampler2D uHbMap; uniform vec2 uHbMapAt;
  void homeSurface( const in vec3 p, const in vec3 n ) {
    ivec2 size = textureSize( uHbMap, 0 ); vec2 q = ( p.xz + n.xz*0.05 - uHbMapAt )*${(1/CELL).toFixed(1)};
    int r = int( texelFetch( uHbMap, clamp( ivec2( floor( q ) ), ivec2( 0 ), size - 1 ), 0 ).r*255.0 + 0.5 );
    vec4 w = ${room(7, 'r')}; vec3 a = abs( n ); int f = 0; float off = 1.0;
    if ( a.y > 0.93 ) { f = n.y > 0.0 ? 0 : 1; off = n.y > 0.0 ? p.y : ${(2.4).toFixed(1)} - p.y; }
    else if ( a.x > 0.93 ) { f = n.x > 0.0 ? 2 : 3; off = n.x > 0.0 ? p.x - w.x : w.y - p.x; }
    else if ( a.z > 0.93 ) { f = n.z > 0.0 ? 4 : 5; off = n.z > 0.0 ? p.z - w.z : w.w - p.z; }
    vHbId = ivec2( r, f ); vHbOn = off > -0.03 && off < ${room(5, 'r')}.w && ${room('8 + f', 'r')}.z > 0.0 ? 1.0 : 0.0;
    ${thin ? '' : Object.entries(FLAT).map(([k, col]) => `${k} = ${room(col, 'r')};`).join(' ')}
  }
#endif
`;
const VERT = /* glsl */`
#if defined( STANDARD ) && ! defined( HOME_OFF )
  homeSurface( cameraPosition + mvPosition.xyz*mat3( viewMatrix ), normalize( transformedNormal*mat3( viewMatrix ) ) );
#endif
`;
const FRAG_PARS = ({ half, whole, z, x0, x1, z0, z1, thin }) => /* glsl */`
#ifndef HOME_OFF
#define HOME_BAKED
${VARYING(thin)}
uniform sampler2D uHbWall; uniform highp sampler3D uHbVol; uniform mediump sampler3D uHbDir;
uniform vec4 uHbMore[ 2 ]; uniform vec4 uHbGrid[ 2 ];
// 픽셀마다 한 번만 구해 두고 함께 쓴다: 월드 자리, 구운 빛을 읽을 자리, 방의 값(배율, 주광원의 색과 자리, 방의 범위), 실시간 점광원의 몫
vec3 hbP, hbAt, hbShare; vec4 hbA, hbB, hbC, hbLo, hbHi; int hbRow; float hbMix;
void homeRoom( const in int row ) { hbRow = row; hbA = ${room(0, 'row')}; hbB = ${room(1, 'row')}; hbC = ${room(2, 'row')}; hbLo = ${room(3, 'row')}; hbHi = ${room(4, 'row')}; }
void homeBegin() {
  hbP = hbAt = cameraPosition - vViewPosition*mat3( viewMatrix ); hbMix = 0.0;
  // 문틀처럼 벽 두께에 걸친 면은 삼각형 하나가 두 방에 닿으므로 픽셀의 자리로 다시 고른다
  if ( vHbId.x == ${whole} || vHbOn < 0.999 && hbP.x > ${x0} && hbP.x < ${x1} && hbP.z > ${z0} && hbP.z < ${z1} ) {
    // 복도는 둘로 나눠 구웠다. 경계의 앞뒤 ${BLEND}m 에서는 두 쪽을 다 읽어 이음새가 보이지 않게 섞는다. hbMix: 뒤쪽 절반의 몫
    float e = saturate( 0.5 - ( hbP.z - ( ${z} ) )*${(0.5/BLEND).toFixed(4)} ); bool far = e >= 1.0; if ( ! far ) hbMix = e;
    homeRoom( far ? ${half} : ${whole} ); hbAt.z = far ? hbP.z : max( hbP.z, ${z} + 0.02 );
  } else { ${thin ? 'homeRoom( vHbId.x );' : `hbRow = vHbId.x; ${Object.keys(FLAT).map((k) => `${k.replace('vH', 'h')} = ${k};`).join(' ')}`} }
  hbShare = vec3( hbA.w, hbLo.w, uHbGrid[ 0 ].w );
  if ( hbMix > 0.0 ) hbShare.xy = mix( hbShare.xy, vec2( ${room(0, half)}.w, ${room(3, half)}.w ), hbMix );
}
// 점광원 하나의 확산광. lamp: 자리와 닿는 거리
float homeLamp( const in vec4 lamp, const in float decay, const in vec3 n ) {
  vec3 v = lamp.xyz - hbP; float face = dot( n, v ); if ( face <= 0.0 ) return 0.0;
  float dist = max( length( v ), 1e-3 ), fall = 1.0/max( pow( dist, decay ), 0.01 );
  if ( lamp.w > 0.0 ) { float c = dist/lamp.w; c *= c; fall *= pow2( saturate( 1.0 - c*c ) ); }
  return fall*face/dist;
}
// 구운 빛. n 은 요철까지 들어간 월드 법선
vec3 homeLight( const in vec3 n ) {
  vec3 sum = vec3( 0.0 ); float part = 1.0 - hbMix;
  for ( int i = 0; i < 2; i ++ ) {
    vec4 L;
    if ( vHbOn > 0.999 ) { vec4 t = ${room('8 + vHbId.y', 'hbRow')}; L = textureLod( uHbWall, t.xy + ( vHbId.y < 2 ? hbAt.xz : vHbId.y < 4 ? hbAt.zy : hbAt.xy )*t.zw, 0.0 ); } // 자리는 픽셀마다 구한다: 두 방에 걸친 삼각형에서 좌표가 섞이지 않게
    else {
      vec3 s = ( clamp( hbAt + n*uHbGrid[ 1 ].w, hbLo.xyz, hbHi.xyz ) - uHbGrid[ 0 ].xyz )*uHbGrid[ 1 ].xyz;
      L = textureLod( uHbVol, s, 0.0 ); vec3 d = textureLod( uHbDir, s, 0.0 ).xyz*2.0 - 1.0;
      // 방향이 있는 간접광을 법선에 맞게 편다 (Geomerics 의 비선형 L1)
      float m = min( length( d ), 0.98 ), q = max( 0.5 + 0.5*dot( n, d )/max( m, 1e-3 ), 1e-3 ), e = 1.0 + 2.0*m, a = ( 1.0 - m )/( 1.0 + m );
      L.rgb *= a + ( 1.0 - a )*( e + 1.0 )*pow( q, e );
    }
    sum += part*( L.rgb*hbA.rgb + hbB.rgb*( L.a*homeLamp( hbC, hbB.w, n ) ) );
    if ( hbMix <= 0.0 || i == 1 ) break;
    homeRoom( ${half} ); hbAt.z = min( hbP.z, ${z} - 0.02 ); part = hbMix; // 복도의 경계: 뒤쪽 절반을 한 번 더 읽는다
  }
  if ( uHbMore[ 0 ].w > 0.0 ) sum += uHbMore[ 0 ].rgb*homeLamp( uHbMore[ 1 ], uHbMore[ 0 ].w, n ); // 실시간 자리를 못 얻은 동적 조명 하나
  return sum;
}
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
  // 바탕색의 환경광은 homeLight 가 대신하고, 비침에 쓰는 자리(core/engine.js 의 homeAmbient)는 구해 둔 값을 쓴다
  const where = 'vec3 w = cameraPosition - vViewPosition*mat3( viewMatrix );'; if (C.envmap_physical_pars_fragment.includes(where)) swap('envmap_physical_pars_fragment', where, `\n#ifdef HOME_BAKED\nvec3 w = hbP;\n#else\n${where}\n#endif\n`);
  // 조명 고리: 빛이 닿지 않거나 등진 픽셀은 그림자와 반사를 계산하지 않고, 점광원의 확산광은 몫만큼만 남긴다.
  // 그림자 없는 첫 자리는 손전등이 되튄 빛(core/player.js 의 bounce)이라 늘 온전하다
  const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', cull = '\n#if defined( HOME_BAKED ) && ! defined( PHYSICAL )\ndirectLight.visible = directLight.visible && dot( geometryNormal, directLight.direction ) > 0.0;\n#endif\n';
  const lit = (code) => `\n#ifdef HOME_BAKED\nif ( directLight.visible ) { ${code} }\n#else\n${call}\n#endif\n`, share = 'UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ? ( UNROLLED_LOOP_INDEX == 0 ? hbShare.x : hbShare.y ) : UNROLLED_LOOP_INDEX == NUM_POINT_LIGHT_SHADOWS ? 1.0 : hbShare.z';
  const near = '\n#ifdef HOME_BAKED\ndirectLight.visible = directLight.visible && ( UNROLLED_LOOP_INDEX <= NUM_POINT_LIGHT_SHADOWS || hbHi.w > 0.5 );\n#endif\n'; // 마지막 자리는 정해진 방에서만
  const body = (from, to, info, code, more = '') => { const c = C.lights_fragment_begin, i = c.indexOf(from), j = to ? c.indexOf(to, i) : c.length, part = c.slice(i, j); if (i < 0 || j < 0 || !part.includes(info) || !part.includes(call)) throw new Error('lightbake: lights_fragment_begin 에서 고칠 자리를 찾지 못했습니다'); C.lights_fragment_begin = c.slice(0, i) + part.replace(info, info + more + cull).replace(call, lit(code)) + c.slice(j); };
  body('#if ( NUM_POINT_LIGHTS > 0 )', '#if ( NUM_SPOT_LIGHTS > 0 )', 'getPointLightInfo( pointLight, geometryPosition, directLight );', `vec3 hbBefore = reflectedLight.directDiffuse; ${call} reflectedLight.directDiffuse = mix( hbBefore, reflectedLight.directDiffuse, ${share} );`, near);
  body('#if ( NUM_SPOT_LIGHTS > 0 )', '#if ( NUM_SUN_LIGHTS > 0 )', 'getSpotLightInfo( spotLight, geometryPosition, directLight );', call);
  // 면을 모서리 끝에서 비스듬히 보면 요철 계산이 0 벡터를 정규화해 법선이 깨질 수 있다. 그대로 두면 구운 빛이 무한대가 되어 하얀 점이 반짝인다
  if (!C.normal_fragment_begin.includes('vec3 nonPerturbedNormal')) throw new Error('lightbake: 법선 조각에서 원래 법선을 찾지 못했습니다');
  C.lights_fragment_begin = `#ifdef HOME_BAKED\nif ( ! ( dot( normal, normal ) > 0.25 ) ) normal = nonPerturbedNormal;\nhomeBegin();\n#endif\n${C.lights_fragment_begin}`;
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
  const gl = renderer.getContext(); install({ ...split(data.rooms, data.sets[1]), thin: gl.getParameter(gl.MAX_VARYING_VECTORS) < 20 }); U.uHbWall.value = T.wall.texture; U.uHbVol.value = T.vol.texture; U.uHbDir.value = T.dir.texture;
  let key = 0, set = null, loop = 1; const index = new Map(data.rooms.map((id, i) => [id, i])), missing = new Set(), last = new Float32Array(values.length);

  function use(n) {
    loop = n; const k = n === 5 && data.sets[5] ? 5 : 1; if (k === key) return; key = k; set = data.sets[k]; const t = made.get(k), G = U.uHbGrid.value, { origin, cell } = set.vol, [W, H, ...N] = T.size, fw = t.wB.width/W, fh = t.wB.height/H; T.load(t);
    G.set(origin, 0); G.set([1/(N[0]*cell[0]), 1/(N[1]*cell[1]), 1/(N[2]*cell[2]), cell[0]*0.6], 4);
    const box = []; data.rooms.forEach((id, i) => { const r = set.rooms[id], cut = data.rooms.map((k) => set.rooms[k]).find((q, j) => j !== i && q.home === id), away = r.home && r.home !== id ? 1e5 : 0; const wide = cut ? WIDE : 0; const o = i*COLS*4; box.push([r.lo[0] + away - wide, cut ? cut.lo[2] : r.lo[2], r.hi[0] + away + wide, r.hi[2]]); values.set(r.clampLo, o + 12); values.set(r.clampHi, o + 16); values.set([0, 0, 0, r.near ?? NEAR, 0, 0, 0, 0, ...r.planes], o + 20); values.set(r.rects.flatMap(([a, b, c, d]) => [a*fw, b*fh, c*fw, d*fh]), o + 32); });
    if (!U.uHbMap.value) plan(box);
    served.clear(); U.uHbRoom.value.needsUpdate = true;
  }
  // 평면도: 칸마다 가장 가까운 방의 번호. 집의 치수는 회차가 바뀌어도 같으므로 한 번만 만든다.
  // 방의 모서리에 놓인 꼭짓점이 칸의 경계에 걸리지 않게 칸의 중심을 CELL 의 배수에 맞춘다
  function plan(box) {
    const near = box.filter((b) => b[0] < 1e4), lo = [0, 1].map((k) => Math.min(...near.map((b) => b[k])) - EDGE).map((v) => (Math.floor(v/CELL) - 0.5)*CELL), size = [0, 1].map((k) => Math.ceil((Math.max(...near.map((b) => b[k + 2])) + EDGE - lo[k])/CELL)), map = new Uint8Array(size[0]*size[1]);
    for (let y = 0; y < size[1]; y++) for (let x = 0; x < size[0]; x++) { const X = lo[0] + (x + 0.5)*CELL, Z = lo[1] + (y + 0.5)*CELL; let best = 1e9; for (let i = 0; i < box.length; i++) { const b = box[i], m = Math.max(b[0] - X, X - b[2], b[1] - Z, Z - b[3]); if (m < best) { best = m; map[y*size[0] + x] = i; if (m < 0) break; } } }
    U.uHbMap.value = table(map, ...size, THREE.RedFormat, THREE.UnsignedByteType); U.uHbMap.value.unpackAlignment = 1; U.uHbMapAt.value.fromArray(lo);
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
      const A = values; last.set(values);
      data.rooms.forEach((id, i) => {
        const r = set.rooms[id], L = set.loops[loop]?.[id], o = i*COLS*4; if (!L) { if (!missing.has(id)) { missing.add(id); console.warn(`[lightbake] ${id}: 구운 자료가 없습니다`); } return; }
        let k = L.env; for (const name in L.lights) { const [I0, w] = L.lights[name], s = byKey.get(name); if (s && I0 > 0) k += w*(s.light.visible ? s.light.intensity : 0)/I0; else if (!s) k += w; }
        A[o] = L.tint[0]*k; A[o + 1] = L.tint[1]*k; A[o + 2] = L.tint[2]*k;
        const m = byKey.get(r.main), l = m?.light, part = REAL_IN[m?.room] ?? REAL, real = 1 - part*(served.get(r.main) ?? 0);
        if (l) { const v = (l.visible ? l.intensity : 0)*real; A[o + 4] = l.color.r*v; A[o + 5] = l.color.g*v; A[o + 6] = l.color.b*v; A[o + 7] = l.decay; A[o + 8] = m.pos.x; A[o + 9] = m.pos.y; A[o + 10] = m.pos.z; A[o + 11] = l.distance; } else A[o + 4] = A[o + 5] = A[o + 6] = 0;
        // 실시간 그림자 조명의 확산광 몫: 자기 방은 REAL, 문 없이 이어진 방은 이미 구웠으니 0, 문 너머는 온전히
        for (let j = 0; j < 2; j++) { const s = slots.shadow[j]; A[o + (j ? 15 : 3)] = !s || !s.baked ? 1 : s.key === r.main ? part : linked(s.room, r.home) ? 0 : 1; }
        A[o + 19] = !slots.point?.baked || linked(slots.point.room, r.home) ? 1 : 0; // 그림자 없는 자리의 번들거림은 그 조명이 있는 방의 면에만 그린다. 벽을 넘지 않는다
      });
      if (values.some((v, i) => v !== last[i])) U.uHbRoom.value.needsUpdate = true;
      U.uHbGrid.value[3] = slots.point?.baked ? 0 : 1;
      // 실시간 자리는 하나뿐인데 동적 조명이 더 있을 때(옷장 속, 엔딩의 새벽빛) 확산광만 셰이더에서 더한다. 없으면 계산도 하지 않는다
      const M = U.uHbMore.value, x = slots.extra; if (x) { const { color: c, intensity: v, decay, distance } = x.light; const k = v*slots.left; M[0] = c.r*k; M[1] = c.g*k; M[2] = c.b*k; M[3] = Math.max(decay, 1e-3); M[4] = x.pos.x; M[5] = x.pos.y; M[6] = x.pos.z; M[7] = distance; } else M[3] = 0;
    },
    dispose() { T.dispose(); made.forEach((t) => [t.wB, t.wV, t.vB, t.vV, t.vD].forEach((b) => b.close())); U.uHbRoom.value.dispose(); U.uHbMap.value?.dispose(); },
  };
}
