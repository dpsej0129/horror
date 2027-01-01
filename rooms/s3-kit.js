// 세션 3(주방, 욕실, 보드 방)이 함께 쓰는 모델링 도우미. 방 모듈이 아니다.
// - 모양: rbox(둥근 상자), lathe(회전체), pipe(굽은 관), sheet(종이/천), loft(단면 잇기)
// - Batch: 같은 재질끼리 한 덩어리로 합쳐 그리기 횟수를 줄인다
// - aged(): 공용 재질의 복제본에 때, 흘러내린 자국, 벗겨진 칠을 얹는다. kit.age(0~1)를 올리면 함께 낡는다
// 단위는 m, UV 1 = 1m.

export function createKit(ctx, { seed = 1, beyond = '' } = {}) {
  const { THREE, materials } = ctx;
  const V3 = THREE.Vector3;
  const low = ctx.quality === 'low', high = ctx.quality === 'high';
  const own = [];                                  // dispose 할 것
  const keep = (x) => { own.push(x); return x; };
  const age = { value: 0 }, clock = { value: 0 };  // 셰이더와 함께 쓰는 값
  const noise = { value: materials.noise };

  let s0 = (seed*2654435761) >>> 0;
  const rnd = () => { s0 = (s0 + 0x6D2B79F5) >>> 0; let t = s0; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0)/4294967296; };
  const ran = (a, b) => a + (b - a)*rnd();

  /* ---------------------------------------------------------------- 모양 */

  function geometry(p, n, uv, idx, edge) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    if (n) g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    if (edge) g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 1));
    g.setIndex(idx);
    if (!n) g.computeVertexNormals();
    return g;
  }

  // 모서리를 둥글린 상자. edge 속성은 모서리에서 1 이라 칠이 모서리부터 벗겨진다.
  // grain: 'x' | 'y' | 'z' 이면 그 축이 결 방향(u)이 된다. top/bottom 을 다르게 자르고 싶으면 taper 로 아래쪽 폭을 줄인다.
  function rbox(w, h, d, { r = 0.004, s = low ? 1 : 2, band = 0.035, grain = null, scale = 1 } = {}) {
    const half = [w/2, h/2, d/2]; r = Math.min(r, half[0], half[1], half[2]);
    const axis = half.map((H) => {
      const a = [];
      for (let k = s; k >= 0; k--) a.push([-H + r - r*Math.tan(k/s*Math.PI/4), k > 0 ? 1 : 0.8]);
      if (band < H - r - 0.002) a.push([-H + r + band, 0]);
      return [...a, ...a.map(([v, e]) => [-v, e]).reverse()];
    });
    const p = [], n = [], uv = [], ed = [], idx = [], ou = rnd()*3, ov = rnd()*3, v = new V3(), c = new V3();
    for (let f = 0; f < 6; f++) {
      const k = f >> 1, sg = f & 1 ? 1 : -1, a = (k + 1) % 3, b = (k + 2) % 3, A = axis[a], B = axis[b], base = p.length/3;
      // 면의 두 축 가운데 어느 쪽을 u 로 쓸지
      const letters = 'xyz'; let ua = a, ub = b;
      if (grain && letters[b] === grain) { ua = b; ub = a; } else if (!grain && b !== 1 && a === 1) { ua = b; ub = a; }
      for (const [bv, be] of B) for (const [av, ae] of A) {
        const q = [0, 0, 0]; q[k] = sg*half[k]; q[a] = av; q[b] = bv;
        v.set(...q); c.set(...q.map((t, j) => Math.max(-half[j] + r, Math.min(half[j] - r, t)))); v.sub(c).normalize();
        p.push(c.x + v.x*r, c.y + v.y*r, c.z + v.z*r); n.push(v.x, v.y, v.z);
        uv.push((q[ua] + ou)*scale, (q[ub] + ov)*scale); ed.push(Math.max(ae, be));
      }
      const W = A.length;
      for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < W - 1; i++) {
        const q = base + j*W + i;
        if (sg > 0) idx.push(q, q + 1, q + W + 1, q, q + W + 1, q + W); else idx.push(q, q + W + 1, q + 1, q, q + W, q + W + 1);
      }
    }
    return geometry(p, n, uv, idx, ed);
  }

  // 회전체. profile: [[반지름, 높이], ...] 바깥쪽을 보며 아래에서 위로. 꺾임이 크면 각지게, 작으면 매끈하게 이어진다.
  function lathe(profile, { seg = 28, crease = 0.6, squash = 1, wobble = 0 } = {}) {
    if (low) seg = Math.max(8, Math.round(seg*0.6));
    const p = [], n = [], uv = [], idx = [], N = [];
    for (let k = 0; k < profile.length - 1; k++) { const dr = profile[k + 1][0] - profile[k][0], dy = profile[k + 1][1] - profile[k][1], l = Math.hypot(dr, dy) || 1; N.push([dy/l, -dr/l]); }
    const mix = (a, b) => { if (!a || !b) return a || b; if (a[0]*b[0] + a[1]*b[1] < Math.cos(crease)) return null; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x/l, y/l]; };
    let arc = 0; const rmax = Math.max(...profile.map((q) => q[0]));
    for (let k = 0; k < profile.length - 1; k++) {
      const a = profile[k], b = profile[k + 1], na = mix(N[k - 1], N[k]) || N[k], nb = mix(N[k], N[k + 1]) || N[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), base = p.length/3;
      for (const [q, m, t] of [[a, na, arc], [b, nb, arc + l]]) for (let i = 0; i <= seg; i++) {
        const th = i/seg*Math.PI*2, co = Math.cos(th), si = Math.sin(th), w = 1 + wobble*Math.sin(th*3 + q[1]*40);
        p.push(q[0]*co*w, q[1], q[0]*si*squash*w); n.push(m[0]*co, m[1], m[0]*si); uv.push(th*rmax, t);
      }
      const W = seg + 1; for (let i = 0; i < seg; i++) idx.push(base + i, base + W + i, base + W + i + 1, base + i, base + W + i + 1, base + i + 1);
      arc += l;
    }
    return geometry(p, n, uv, idx);
  }
  const cyl = (r0, r1, h, o = {}) => lathe([[0.0004, 0], [r0, 0], [r1, h], [0.0004, h]], o);
  const ball = (r, o = {}) => lathe(Array.from({ length: 11 }, (_, k) => { const a = -Math.PI/2 + k/10*Math.PI; return [Math.max(0.0002, Math.cos(a)*r), Math.sin(a)*r*(o.sy ?? 1)]; }), { seg: 18, crease: 2, ...o });

  // 꺾인 점들을 bend 만큼 둥글려 관으로 만든다
  function bend(points, radius = 0.03, steps = 5) {
    const q = points.map((t) => (t.isVector3 ? t.clone() : new V3(...t))), out = [q[0]];
    for (let k = 1; k < q.length - 1; k++) {
      const a = q[k - 1], b = q[k], c = q[k + 1], la = a.distanceTo(b), lc = c.distanceTo(b), t = Math.min(radius, la*0.48, lc*0.48);
      const s1 = b.clone().lerp(a, t/la), s2 = b.clone().lerp(c, t/lc);
      for (let i = 0; i <= steps; i++) { const u = i/steps; out.push(s1.clone().multiplyScalar((1 - u)**2).addScaledVector(b, 2*u*(1 - u)).addScaledVector(s2, u*u)); }
    }
    out.push(q[q.length - 1]); return out;
  }
  const curve = (points, n = 24, tension = 0.5) => new THREE.CatmullRomCurve3(points.map((t) => (t.isVector3 ? t : new V3(...t))), false, 'catmullrom', tension).getPoints(low ? Math.ceil(n*0.6) : n);
  function pipe(path, r, { rad = 8, cap = true, flat = 1, up = null, rib = null } = {}) {
    if (low) rad = Math.max(4, Math.round(rad*0.6));
    const pts = path.map((t) => (t.isVector3 ? t : new V3(...t))), p = [], n = [], uv = [], idx = [];
    const T = pts.map((_, k) => pts[Math.min(k + 1, pts.length - 1)].clone().sub(pts[Math.max(k - 1, 0)]).normalize());
    let u = up ? new V3(...up) : new V3(0, 1, 0); if (Math.abs(u.dot(T[0])) > 0.95) u = new V3(1, 0, 0);
    let len = 0; const W = rad + 1, b = new V3();
    pts.forEach((c, k) => {
      if (k) len += c.distanceTo(pts[k - 1]);
      u.addScaledVector(T[k], -u.dot(T[k])).normalize(); b.crossVectors(T[k], u);
      const R = (typeof r === 'function' ? r(k/(pts.length - 1), len) : r)*(rib ? rib(len) : 1);
      for (let i = 0; i <= rad; i++) {
        const a = i/rad*Math.PI*2, x = Math.cos(a), y = Math.sin(a)*flat;
        p.push(c.x + (u.x*x + b.x*y)*R, c.y + (u.y*x + b.y*y)*R, c.z + (u.z*x + b.z*y)*R);
        const m = new V3(u.x*x*flat + b.x*Math.sin(a), u.y*x*flat + b.y*Math.sin(a), u.z*x*flat + b.z*Math.sin(a)).normalize(); n.push(m.x, m.y, m.z); uv.push(len, a*R);
      }
      if (k) for (let i = 0; i < rad; i++) { const q = (k - 1)*W + i; idx.push(q, q + W + 1, q + W, q, q + 1, q + W + 1); }
    });
    if (cap) for (const [k, sg] of [[0, -1], [pts.length - 1, 1]]) {
      const base = p.length/3, c = pts[k], t = T[k]; p.push(c.x, c.y, c.z); n.push(t.x*sg, t.y*sg, t.z*sg); uv.push(0, 0);
      for (let i = 0; i <= rad; i++) { const q = (k*W + i)*3; p.push(p[q], p[q + 1], p[q + 2]); n.push(t.x*sg, t.y*sg, t.z*sg); uv.push(0.01, 0.01); }
      for (let i = 0; i < rad; i++) sg > 0 ? idx.push(base, base + 1 + i, base + 2 + i) : idx.push(base, base + 2 + i, base + 1 + i);
    }
    return geometry(p, n, uv, idx);
  }

  // xy 평면의 얇은 판(앞면 +z). shape(u, v) 는 z 변위, uvRect 는 그림의 칸 [u0, v0, u1, v1]
  function sheet(w, h, { nx = 5, ny = 5, shape = null, uvRect = null, cut = null } = {}) {
    if (low) { nx = Math.min(nx, 3); ny = Math.min(ny, 3); }
    const p = [], uv = [], idx = [], W = nx + 1;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i/nx, v = j/ny, d = cut ? cut(u, v) : [0, 0];
      p.push((u - 0.5)*w + d[0], (v - 0.5)*h + d[1], shape ? shape(u, v) : 0);
      uvRect ? uv.push(uvRect[0] + (uvRect[2] - uvRect[0])*u, uvRect[1] + (uvRect[3] - uvRect[1])*v) : uv.push((u - 0.5)*w, (v - 0.5)*h);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j*W + i; idx.push(q, q + 1, q + W + 1, q, q + W + 1, q + W); }
    return geometry(p, null, uv, idx);
  }

  // 같은 개수의 점으로 된 고리들을 차례로 잇는다. 고리는 +x 에서 +z 쪽으로 돌고, 아래에서 위로 쌓으면 바깥면이 된다.
  function loft(rings, { closeStart = false, closeEnd = false } = {}) {
    const p = [], uv = [], idx = [], N = rings[0].length, W = N + 1; let arc = 0;
    rings.forEach((ring, k) => {
      if (k) arc += Math.hypot(ring[0][0] - rings[k - 1][0][0], ring[0][1] - rings[k - 1][0][1], ring[0][2] - rings[k - 1][0][2]);
      let run = 0;
      for (let i = 0; i <= N; i++) { const q = ring[i % N]; if (i) { const o = ring[i - 1]; run += Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]); } p.push(...q); uv.push(run, arc); }
      if (k) for (let i = 0; i < N; i++) { const q = (k - 1)*W + i; idx.push(q, q + W, q + W + 1, q, q + W + 1, q + 1); }
    });
    for (const [on, k, sg] of [[closeStart, 0, -1], [closeEnd, rings.length - 1, 1]]) {
      if (!on) continue; const c = rings[k].reduce((a, q) => [a[0] + q[0]/N, a[1] + q[1]/N, a[2] + q[2]/N], [0, 0, 0]), base = p.length/3; p.push(...c); uv.push(0, 0);
      for (let i = 0; i < N; i++) { const a = k*W + i; sg > 0 ? idx.push(base, a + 1, a) : idx.push(base, a, a + 1); }
    }
    const g = geometry(p, null, uv, idx), nn = g.attributes.normal; // 이어지는 줄의 법선을 맞춘다
    for (let k = 0; k < rings.length; k++) { const a = k*W, b = a + N, x = nn.getX(a) + nn.getX(b), y = nn.getY(a) + nn.getY(b), z = nn.getZ(a) + nn.getZ(b), l = Math.hypot(x, y, z) || 1; nn.setXYZ(a, x/l, y/l, z/l); nn.setXYZ(b, x/l, y/l, z/l); }
    return g;
  }
  // 앞뒤 둥글기가 다른 네모(초타원) 고리
  const oval = (a, b, y, { n = 2.6, back = n, cx = 0, cz = 0, seg = 56 } = {}) => Array.from({ length: seg }, (_, i) => {
    const t = i/seg*Math.PI*2, c = Math.cos(t), s = Math.sin(t), e = 2/(s < 0 ? back : n);
    return [cx + a*Math.sign(c)*Math.abs(c)**e, y, cz + b*Math.sign(s)*Math.abs(s)**e];
  });

  /* ---------------------------------------------------------------- 병합 */

  const tmpC = new THREE.Color();
  class Batch {
    constructor() { this.items = []; this.stack = [new THREE.Matrix4()]; }
    static matrix({ p = [0, 0, 0], r = [0, 0, 0], s = 1, order = 'XYZ' } = {}) {
      return new THREE.Matrix4().compose(new V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r, order)), Array.isArray(s) ? new V3(...s) : new V3(s, s, s));
    }
    // 이 안에서 넣는 것은 모두 place 기준 좌표가 된다
    at(place, fn) { this.stack.push(this.stack.at(-1).clone().multiply(Batch.matrix(place))); fn(this); this.stack.pop(); return this; }
    // c: 색(0xRRGGBB) 또는 밝기 배율
    add(material, geo, place = {}) {
      this.items.push({ material, geo, m: this.stack.at(-1).clone().multiply(Batch.matrix(place)), c: place.c ?? 1, cast: place.cast !== false });
      return this;
    }
    build(parent, { cast = true, receive = true, name = '' } = {}) {
      const map = new Map(), out = [];
      for (const it of this.items) { const k = `${it.material.uuid}|${it.cast}`; if (!map.has(k)) map.set(k, []); map.get(k).push(it); }
      for (const list of map.values()) {
        let nv = 0, ni = 0; for (const { geo } of list) { nv += geo.attributes.position.count; ni += geo.index ? geo.index.count : geo.attributes.position.count; }
        const P = new Float32Array(nv*3), N = new Float32Array(nv*3), U = new Float32Array(nv*2), C = new Float32Array(nv*3), E = new Float32Array(nv), I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
        let o = 0, q = 0; const v = new V3(), nm = new THREE.Matrix3();
        for (const { geo, m, c } of list) {
          const a = geo.attributes, cnt = a.position.count; nm.getNormalMatrix(m);
          if (typeof c === 'number' && c > 4) tmpC.set(c); else if (Array.isArray(c)) tmpC.setRGB(...c); else tmpC.setRGB(c, c, c);
          for (let k = 0; k < cnt; k++) {
            v.fromBufferAttribute(a.position, k).applyMatrix4(m).toArray(P, (o + k)*3); v.fromBufferAttribute(a.normal, k).applyMatrix3(nm).normalize().toArray(N, (o + k)*3);
            U[(o + k)*2] = a.uv.getX(k); U[(o + k)*2 + 1] = a.uv.getY(k); if (a.edge) E[o + k] = a.edge.getX(k);
            const vc = a.color; C[(o + k)*3] = tmpC.r*(vc ? vc.getX(k) : 1); C[(o + k)*3 + 1] = tmpC.g*(vc ? vc.getY(k) : 1); C[(o + k)*3 + 2] = tmpC.b*(vc ? vc.getZ(k) : 1);
          }
          const flip = m.determinant() < 0, src = geo.index ? geo.index.array : null, len = src ? src.length : cnt;
          for (let k = 0; k < len; k += 3) { const [x, y, z] = src ? [src[k], src[k + 1], src[k + 2]] : [k, k + 1, k + 2]; I[q++] = o + x; I[q++] = o + (flip ? z : y); I[q++] = o + (flip ? y : z); }
          o += cnt;
        }
        const g = new THREE.BufferGeometry();
        for (const [k, arr, sz] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2], ['color', C, 3], ['edge', E, 1]]) g.setAttribute(k, new THREE.BufferAttribute(arr, sz));
        g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere(); g.computeBoundingBox();
        const mesh = new THREE.Mesh(g, list[0].material); mesh.castShadow = cast && list[0].cast; mesh.receiveShadow = receive; mesh.name = name || list[0].material.name; parent.add(mesh); out.push(mesh);
      }
      for (const g of new Set(this.items.map((i) => i.geo))) g.dispose();
      this.items = []; return out;
    }
  }

  /* ---------------------------------------------------------------- 재질 */

  const vec = (c) => `vec3(${c.map((x) => Number(x).toFixed(4)).join(', ')})`, fl = (x) => Number(x).toFixed(4);
  const linear = (hex) => new THREE.Color(hex).toArray();
  const VERT = {
    head: '#include <common>\nattribute float edge; varying vec3 vKP; varying vec3 vKN; varying float vEdge;',
    body: '#include <begin_vertex>\nvKP = position; vKN = normal; vEdge = edge;',
  };
  const BUMP = /* glsl */`{ vec3 kx = dFdx(-vViewPosition), ky = dFdy(-vViewPosition), r1 = cross(ky, normal), r2 = cross(normal, kx); float dt = dot(kx, r1);
    vec3 gr = sign(dt)*(clamp(dFdx(kH), -0.004, 0.004)*r1 + clamp(dFdy(kH), -0.004, 0.004)*r2); normal = normalize(abs(dt)*normal - gr); }`;

  // 셰이더에 박힌 숫자를 uniform 으로 옮겨, 숫자만 다른 재질이 같은 셰이더를 함께 쓰게 한다. 컴파일할 셰이더가 줄어 로딩과 첫 진입이 빨라진다
  const LIFT = 96; // vec4 24개까지. 더 길면 어차피 하나뿐인 무늬이므로 그대로 둔다
  function lift(parts) {
    const values = [], out = parts.map((code) => code.replace(/(?<![\w.])\d+\.\d+(?![\w.])/g, (t) => { const i = values.push(Number(t)) - 1; return `kN[${i >> 2}].${'xyzw'[i & 3]}`; }));
    if (!values.length || values.length > LIFT || parts.some((c) => /\bconst\b/.test(c))) return { parts, count: 0 };
    while (values.length & 3) values.push(0); return { parts: out, count: values.length/4, uniform: { value: Array.from({ length: values.length/4 }, (_, i) => new THREE.Vector4(...values.slice(i*4, i*4 + 4))) } };
  }

  // 셰이더에 색(color), 거칠기(rough), 금속(metal), 법선(normal), 발광(emissive) 조각을 끼운다.
  // 색 조각에서 쓸 수 있는 값: kp(위치), kn(법선), ku(면 좌표 m), k1~k4(노이즈), uAge, uClock, kH(높이, m)
  function patch(material, { head = '', color = '', rough = '', metal = '', normal = '', emissive = '', bump = true, uniforms = {}, vhead = '', vbody = '' }) {
    const plain = lift([color, rough, metal, normal, emissive]); [color, rough, metal, normal, emissive] = plain.parts; if (plain.count) { head = `uniform vec4 kN[${plain.count}];\n${head}`; uniforms = { ...uniforms, kN: plain.uniform }; }
    const body = /* glsl */`
      vec3 kp = vKP, kn = normalize(vKN), ka = abs(kn); float kH = 0.0;
      vec2 ku = ka.y > 0.62 ? kp.xz : (ka.x > ka.z ? kp.zy : kp.xy);
      // 네 가지 크기의 노이즈. 방향을 틀어 같은 무늬가 격자로 되풀이돼 보이지 않게 한다
      vec4 k1 = texture2D(uKNoise, ku*0.53 + 0.17), k2 = texture2D(uKNoise, mat2(0.921, 0.391, -0.391, 0.921)*ku*1.93 + 0.41), k3 = texture2D(uKNoise, mat2(0.799, -0.602, 0.602, 0.799)*ku*5.31), k4 = texture2D(uKNoise, mat2(0.454, 0.891, -0.891, 0.454)*ku*14.7);
      ${color}`;
    material.vertexColors = true; material.userData.local = true; // 무늬가 물체 좌표(kp)를 따른다. 합칠 때 원래 좌표도 넘기라는 표시(core/merge.js)
    material.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uKNoise: noise, uAge: age, uClock: clock }, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', VERT.head + vhead).replace('#include <begin_vertex>', VERT.body + vbody);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vKP; varying vec3 vKN; varying float vEdge; uniform sampler2D uKNoise; uniform float uAge, uClock;\n${head}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\n${body}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
        .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${metal}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}\n${bump ? BUMP : ''}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`);
      // 벽 바깥에 놓인 그림자 없는 빛(골격의 창빛)은 벽이 막은 것으로 친다. beyond 는 빛의 월드 좌표 lw 에 대한 조건식
      const info = 'getPointLightInfo( pointLight, geometryPosition, directLight );';
      if (beyond) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(info, `${info} { vec3 lw = cameraPosition + pointLight.position*mat3(viewMatrix); if (${beyond}) directLight.color *= 0.0; }`));
    };
    const key = [beyond, head, color, rough, metal, normal, emissive, bump, vhead, vbody].join('~'); material.customProgramCacheKey = () => key;
    return material;
  }

  // name: ctx.materials 의 이름. null 이면 무늬 없는 새 재질.
  // grime 때, runs 흘러내린 자국, low 바닥 가까이의 때, chip 벗겨진 칠 { color, amount, edge, rough, metal, grow }
  function aged(name, { color, roughness, metalness, grime = 0.4, grimeColor = 0xb39a72, runs = 0, runColor = 0x9a7a4e, low: lowDirt = 0, chip = null, spots = 0, extra = '', rough = '', ...rest } = {}) {
    const m = name ? materials.variant(name, { ...rest }) : new THREE.MeshStandardMaterial({ roughness: 0.6, ...rest });
    if (!name) own.push(m);
    if (color !== undefined) Array.isArray(color) ? m.color.setRGB(m.color.r*color[0], m.color.g*color[1], m.color.b*color[2]) : m.color.multiply(new THREE.Color(color));
    if (roughness !== undefined) m.roughness = roughness; if (metalness !== undefined) m.metalness = metalness;
    let c = /* glsl */`
      float kG = k1.r*0.34 + k2.g*0.34 + k3.b*0.20 + k4.a*0.12, kChip = 0.0;
      float kGrime = clamp(smoothstep(0.40, 0.74, kG)*${fl(grime)}*(1.0 + uAge*0.9) + uAge*0.10, 0.0, 1.0);
      diffuseColor.rgb *= mix(vec3(1.0), ${vec(linear(grimeColor))}, kGrime);`;
    if (runs) c += /* glsl */`
      if (ka.y < 0.6) { float kr = texture2D(uKNoise, vec2(ku.x*2.9, ku.y*0.21)).r*0.58 + texture2D(uKNoise, vec2(ku.x*11.0, ku.y*0.55)).g*0.42;
        diffuseColor.rgb *= mix(vec3(1.0), ${vec(linear(runColor))}, smoothstep(0.50, 0.80, kr)*${fl(runs)}*(1.0 + uAge)); }`;
    if (lowDirt) c += `diffuseColor.rgb *= mix(vec3(1.0), vec3(0.34, 0.28, 0.20), (1.0 - smoothstep(0.0, 0.42, kp.y + (k2.r - 0.5)*0.30))*${fl(lowDirt)});`;
    if (spots) c += `diffuseColor.rgb *= 1.0 - ${fl(spots)}*smoothstep(0.64, 0.76, k2.a*0.25 + k3.g*0.4 + k4.r*0.35);`;
    if (chip) c += /* glsl */`
      { float ce = vEdge*${fl(chip.edge ?? 0.16)} + k2.a*0.42 + k3.r*0.36 + k4.g*0.22, cl = ${fl(1 - (chip.amount ?? 0.25))} - uAge*${fl(chip.grow ?? 0.10)};
        kChip = smoothstep(cl, cl + 0.014, ce); float lip = smoothstep(cl - 0.045, cl, ce)*(1.0 - kChip);
        diffuseColor.rgb *= 1.0 - 0.38*lip; diffuseColor.rgb = mix(diffuseColor.rgb, ${vec(linear(chip.color ?? 0x6b4a2c))}*(0.55 + 0.9*k3.a)*(0.75 + 0.5*k4.b), kChip); kH -= kChip*0.0007; }`;
    const R = `roughnessFactor = clamp(mix(roughnessFactor + kGrime*0.22, ${fl(chip?.rough ?? 0.9)}, kChip), 0.04, 1.0);${rough}`;
    return patch(m, { color: c + extra, rough: R, metal: `metalnessFactor = mix(metalnessFactor*(1.0 - 0.6*kGrime), ${fl(chip?.metal ?? 0)}, kChip);`, bump: !!chip || extra.includes('kH') });
  }

  // 낡은 아이보리 벽지: 물 얼룩, 흘러내린 자국, 이음매, 찢긴 자리. 골격 벽 바로 앞에 얇게 덧댄다.
  // tint 는 sRGB 색, torn 찢김, mold 곰팡이, stain 얼룩의 세기, extra 는 덧붙일 셰이더
  function wallMaterial({ tint = 0xa89c80, torn = 0.5, mold = 0.6, stain = 1, flake = 0, flakeLess = '0.0', flakeK = 1, extra = '', emissive = '' } = {}) {
    const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.93 }); own.push(m);
    return patch(m, {
      head: (emissive ? 'uniform float uGlow; ' : '') + (flake ? 'float kFl(vec2 p) { return texture2D(uKNoise, p*vec2(0.83, 0.47) + 0.37).g*0.52 + texture2D(uKNoise, mat2(0.966, 0.259, -0.259, 0.966)*p*vec2(2.9, 1.7) + 0.11).r*0.30 + texture2D(uKNoise, p*vec2(9.1, 6.7)).b*0.18; }' : ''),
      color: /* glsl */`
        vec4 wA = texture2D(uKNoise, ku*vec2(0.17, 0.15) + 0.23), wB = texture2D(uKNoise, ku*vec2(0.71, 0.47) + 0.61), k5 = texture2D(uKNoise, mat2(0.707, -0.707, 0.707, 0.707)*ku*39.0);
        float wTop = smoothstep(1.50, 2.40, ku.y + (wA.g - 0.5)*0.9), wLow = 1.0 - smoothstep(0.0, 0.75, ku.y + (wA.r - 0.5)*0.8);
        float mott = wB.a*0.30 + k2.b*0.28 + k3.g*0.24 + k4.r*0.18; diffuseColor.rgb *= 0.70 + 0.60*mott; diffuseColor.rgb *= 0.95 + 0.10*k5.g;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.80, 0.70, 0.52), smoothstep(0.46, 0.66, wA.b*0.5 + k2.g*0.3 + k3.r*0.2)*${fl(0.55*stain)});
        float wr = texture2D(uKNoise, vec2(ku.x*1.9, ku.y*0.13)).b*0.52 + texture2D(uKNoise, vec2(ku.x*8.0, ku.y*0.30)).r*0.48;
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.60, 0.48, 0.32), smoothstep(0.50, 0.80, wr)*(0.30 + 0.45*uAge)*${fl(stain)});
        float wS = wA.r*0.50 + wB.b*0.30 + k2.r*0.20, wE = 0.60 - uAge*0.05, wRim = 1.0 - smoothstep(0.0, 0.014, abs(wS - wE - 0.004));
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.54, 0.38), (smoothstep(wE, wE + 0.05, wS)*0.40 + wRim*0.30)*${fl(stain)});
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.44, 0.34), wTop*0.45 + wLow*0.45);
        float wm = (wTop*0.40 + wLow*0.52 + wB.g*0.36 + k3.b*0.22 + k4.r*0.20)*${fl(mold)} + uAge*0.10;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*0.18 + vec3(0.004, 0.0042, 0.003), smoothstep(0.62, 0.84, wm)*0.80);
        // 벽지 이음매, 세로로 갈라진 틈, 찢겨 들뜬 가장자리
        float sx = 0.265 - abs(fract(ku.x/0.53 + 0.31) - 0.5)*0.53, sg = texture2D(uKNoise, vec2(floor(ku.x/0.53 + 0.31)*0.37, ku.y*0.42)).a;
        float sf = fwidth(ku.x) + 0.4*fwidth(ku.y), seam = (1.0 - smoothstep(0.0005, 0.0024 + sf*1.2, sx + 0.0012*k4.b))*min(1.0, 0.0030/max(sf, 0.0030))*smoothstep(0.36, 0.60, sg); diffuseColor.rgb *= 1.0 - 0.60*seam;
        diffuseColor.rgb *= 1.0 + 0.10*exp(-abs(sx - 0.006)/0.004)*sg; kH += 0.0011*exp(-sx/0.010)*smoothstep(0.42, 0.72, sg);
        float tf = wB.r*0.44 + k2.b*0.27 + k3.r*0.18 + k4.b*0.11 + 0.10*exp(-sx/0.05)*sg + 0.05*wTop, tl = ${fl(0.830 - 0.12*torn)} - uAge*0.050;
        float tn = smoothstep(tl, tl + 0.006, tf), lip = smoothstep(tl - 0.022, tl - 0.003, tf)*(1.0 - tn);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*1.16 + 0.010, lip); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.215, 0.172, 0.118)*(0.50 + 0.8*k3.a)*(0.7 + 0.6*k4.g), tn*0.92);
        kH += lip*0.0012 - tn*0.0012 + (k4.g - 0.5)*0.0007 + (k3.b - 0.5)*0.0012 + (k5.r - 0.5)*0.00022;
        float kSpecks = smoothstep(0.73, 0.80, k4.a*0.45 + k3.b*0.30 + k2.r*0.25); diffuseColor.rgb *= 1.0 - 0.38*kSpecks;
        ${flake ? `for (int i = 0; i < 2; i++) { // 떨어져 나간 칠. 위쪽 가장자리에는 그늘, 아래쪽 단면에는 빛이 걸린다
          vec2 fo = vec2(float(i)*0.43, float(i)*0.29); float ft = ${fl(0.680 - 0.05*flake)} + (${flakeLess}) - uAge*0.035, f0 = kFl(ku + fo), f1 = kFl(ku + fo + vec2(-0.0022, 0.0050)), s0 = smoothstep(ft, ft + 0.006, f0), s1 = smoothstep(ft, ft + 0.006, f1);
          diffuseColor.rgb = mix(diffuseColor.rgb, i == 0 ? diffuseColor.rgb*vec3(1.10, 1.06, 0.98) + 0.008 : diffuseColor.rgb*vec3(0.88, 0.82, 0.70), s0*${fl(0.8*flakeK)});
          diffuseColor.rgb *= 1.0 - ${fl(0.46*flakeK)}*max(s0 - s1, 0.0); diffuseColor.rgb *= 1.0 + ${fl(0.20*flakeK)}*max(s1 - s0, 0.0); }` : ''}
        ${extra}`,
      rough: 'roughnessFactor = clamp(roughnessFactor + 0.06*(k3.g - 0.5), 0.0, 1.0);', emissive, uniforms: emissive ? { uGlow: glow } : {},
    });
  }

  /* 깨지고 때 낀 타일. uv 는 m 단위.
     size 한 변, a·b 타일 색 두 가지(선형 RGB), gap 줄눈 반폭, crack 금 간 타일 비율, gone 빠진 타일 비율, wet 물기, patches 떨어져 나간 자리 [u, y, 반폭, 반높이],
     jag 금의 들쭉날쭉함, cloud 얼룩진 정도, crack 은 GLSL 식도 된다, coarse 금 조각의 성김,
     bevel 면 위에서 빛이 오는 쪽(GLSL vec2), edge 그 세기. 주면 타일 모서리와 금의 한쪽은 밝고 반대쪽은 그늘진다 */
  function tile({ size = 0.15, a = [0.17, 0.33, 0.22], b = a, grout = [0.05, 0.048, 0.036], gap = 0.0016, crack = 0.3, gone = 0.004, wet = 0, roughness = 0.2, streak = 0.3, low: dirt = 0.5, patches = [], extra = '', extraRough = '', emissive = '', uniforms = {}, head = '', jag = 1, cloud = 1, bevel = '', edge: bevelK = 1, coarse = 1 } = {}) {
    const m = keep(new THREE.MeshStandardMaterial({ roughness })), P = patches.slice(0, 8), g = (k) => k.toFixed(5), v3 = (q) => `vec3(${q.map(g).join(', ')})`;
    return patch(m, {
      head: /* glsl */`varying vec2 vTU; ${head} ${P.length ? `uniform vec4 uPatch[${P.length}];` : ''}
        vec2 kHash2(vec2 p){ return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))))*43758.5453); }
        vec3 kCrack(vec2 p){ vec2 n = floor(p), f = fract(p), mr = vec2(0.0), cn = vec2(0.0); float md = 8.0;
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), r = g + kHash2(n + g) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; } }
          md = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)), r = g + kHash2(n + g) - f, q = r - mr; if (dot(q, q) > 1e-5) { q = normalize(q); float e = dot(0.5*(mr + r), q); if (e < md) { md = e; cn = q; } } } return vec3(md, cn); }`,
      vhead: 'varying vec2 vTU;', vbody: 'vTU = uv;', uniforms: { ...uniforms, ...(P.length ? { uPatch: { value: P.map((q) => new THREE.Vector4(...q)) } } : {}) },
      color: /* glsl */`
        vec2 tg = vTU/${g(size)} + 0.0005, tid = floor(tg), tf = fract(tg), td = min(tf, 1.0 - tf)*${g(size)}; float ed = min(td.x, td.y), fw = max(fwidth(vTU.x), fwidth(vTU.y));
        vec4 th = fract(sin(vec4(dot(tid, vec2(12.99, 78.23)), dot(tid, vec2(39.35, 11.14)), dot(tid, vec2(73.16, 52.24)), dot(tid, vec2(93.99, 67.35))))*43758.55);
        float gr = (1.0 - smoothstep(${g(gap*0.6)}, ${g(gap*1.4)} + fw*1.1, ed))*min(1.0, ${g(gap*2)}/max(fw, ${g(gap*2)}));
        vec3 body = mix(${v3(a)}, ${v3(b)}, th.x)*(1.0 + ${g(cloud)}*(0.15*k3.g + 0.11*k4.b - 0.14))*(0.88 + 0.22*th.y);
        float gloom = smoothstep(0.42, 0.68, k1.g*0.35 + k2.b*0.40 + k3.r*0.25), damp = 1.0 - smoothstep(0.0, 0.70, kp.y + (k2.r - 0.5)*0.7);
        body *= mix(vec3(1.0), vec3(0.52, 0.50, 0.38), gloom*${g(0.34*cloud)} + damp*${g(dirt)} + uAge*0.22);
        float tr = texture2D(uKNoise, vec2(ku.x*3.7, ku.y*0.22)).r*0.5 + texture2D(uKNoise, vec2(ku.x*13.0, ku.y*0.55)).g*0.5; body *= mix(vec3(1.0), vec3(0.36, 0.33, 0.22), smoothstep(0.52, 0.76, tr)*(${g(streak)} + uAge*0.4));
        body *= 1.0 - 0.42*exp(-ed/0.005)*(0.4 + k3.a); body *= 1.0 - 0.16*smoothstep(0.70, 0.82, k3.b*0.45 + k4.a*0.55);
        body *= 1.0 + 0.30*(1.0 - smoothstep(0.0, 0.0022 + fw, abs(ed - 0.0038)));
        float crk = 0.0, chips = 0.0, ckLit = 0.0, grShade = 1.0; ${bevel ? `vec2 bv = normalize(${bevel} + 1e-4);` : ''}
        if (th.z > 1.0 - ${typeof crack === 'string' ? crack : g(crack)} - uAge*0.25) { vec2 cp = tf*mix(${g(coarse)}, ${g(1.9*coarse)}, th.w) + th.xy*37.0 + (k4.rg - 0.5)*${g(0.22*jag)} + (k3.rg - 0.5)*${g(0.25*jag)}; vec3 ck = kCrack(cp); float cd = ck.x*${g(size)}/mix(${g(coarse)}, ${g(1.9*coarse)}, th.w), keepC = smoothstep(0.42, 0.58, texture2D(uKNoise, vTU*2.6 + th.yx).g + 0.10*th.w); crk = (1.0 - smoothstep(0.0001, 0.0006 + fw*0.6, cd))*keepC; chips = exp(-cd/0.006)*keepC; ${bevel ? `ckLit = dot(ck.yz, bv)*exp(-cd/0.0012)*keepC;` : ''} }
        float brk = step(1.0 - ${g(gone)} - uAge*${g(gone*4)}, th.y*0.5 + th.w*0.5 + 0.0), rag = (k3.r - 0.5)*0.9 + (k4.g - 0.5)*0.7;
        ${P.length ? `for (int i = 0; i < ${P.length}; i++) { // 깨져 나간 조각은 각이 지고, 줄눈을 넘지 않는다(반폭이 음수면 넘는다)
          vec4 up = uPatch[i]; vec2 pq = (ku - up.xy)/(abs(up.zw)*(1.0 + 0.30*uAge)); float pd2 = 0.0, fi = float(i);
          for (int j = 0; j < 7; j++) { float ja = float(j)*0.8976 + fract(sin(fi*7.1 + float(j)*3.3)*43.7)*0.55; pd2 = max(pd2, dot(pq, vec2(cos(ja), sin(ja)))/(0.72 + 0.42*fract(sin(fi*12.9 + float(j)*78.2)*437.5))); }
          vec2 ct = floor((vTU + up.xy - ku)/${g(size)} + 0.0005); float same = up.z < 0.0 ? 1.0 : 1.0 - step(0.5, abs(ct.x - tid.x) + abs(ct.y - tid.y)), pe2 = pd2 + rag*0.34; brk = max(brk, same*(1.0 - smoothstep(0.97, 1.0, pe2))); chips = max(chips, same*exp(-abs(pe2 - 1.03)/0.05)*0.7); }` : ''}
        vec3 cement = vec3(0.105, 0.098, 0.080)*(0.35 + 1.0*k4.r*k3.g*2.0);
        body = mix(body, body*1.40 + 0.016, chips*0.45); body *= 1.0 - 0.78*crk; ${bevel ? `body *= 1.0 + 0.55*ckLit; { vec2 eo = td.x < td.y ? vec2(sign(tf.x - 0.5), 0.0) : vec2(0.0, sign(tf.y - 0.5)); float be = dot(eo, bv), rimB = 1.0 - smoothstep(0.0, 0.0016 + fw, abs(ed - ${g(gap*1.4)} - 0.0012)); body *= 1.0 + rimB*(be > 0.0 ? ${g(0.95*bevelK)}*be : ${g(0.45*bevelK)}*be); grShade = 1.0 - ${g(0.50*bevelK)}*max(0.0, -be); }` : ''}
        diffuseColor.rgb = mix(mix(body, ${v3(grout)}*(0.5 + 1.0*k3.r)*grShade, gr), cement, brk);
        kH += ${bevel ? '-0.0003' : '-0.0012'}*gr - ${bevel ? '0.0001' : '0.0004'}*exp(-ed/0.004) + dot(tf - 0.5, th.zw - 0.5)*${g(size*0.012)} + (k3.g - 0.5)*0.0005 - 0.0001*crk - brk*(0.0022 - k4.r*0.0020);
        float wetK = ${g(wet)}*smoothstep(0.30, 0.56, k2.g*0.6 + k3.a*0.4);
        ${extra}`,
      rough: `roughnessFactor = clamp(roughnessFactor + gloom*0.14 + damp*0.10 + gr*0.5 + 0.16*k3.a - wetK*0.30, 0.055, 1.0); roughnessFactor = mix(roughnessFactor, 0.95, brk); ${extraRough}`, emissive,
    });
  }

  // 스테인리스와 크롬. 방의 환경광이 어두워 금속이 까맣게만 보이므로, 빛나는 등과 상판·벽·천장을 식으로 만든 가상의 주변으로 삼아 비춘다.
  // light 등의 월드 좌표, below·side·above 아래(상판), 옆(벽), 위(천장)의 밝기(선형 RGB), wall 남쪽(+z) 벽의 추가 밝기, brushed 결. 밝기는 glow 를 따라간다
  const glow = { value: 1 };
  function shiny(color, { light, below = [0.30, 0.26, 0.19], side = [0.14, 0.125, 0.095], above = [0.030, 0.028, 0.022], wall = [0.10, 0.085, 0.04], lampColor = [1, 0.92, 0.76], sharp = 220, brushed = 0, grime = 0.4, grimeColor = 0x6e604a, roughness = 0.32, ribs = 0, extra = '' }) {
    const m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.15 }); own.push(m); const c = vec;
    return patch(m, {
      head: `uniform float uGlow; float mG; ${ribs ? 'varying vec2 vTU;' : ''}`, vhead: ribs ? 'varying vec2 vTU;' : '', vbody: ribs ? 'vTU = uv;' : '', uniforms: { uGlow: glow },
      color: /* glsl */`mG = smoothstep(0.40, 0.72, k1.r*0.20 + k2.g*0.30 + k3.b*0.28 + k4.a*0.22)*${fl(grime)}*(1.0 + uAge); mG = clamp(mG, 0.0, 1.0); vec3 metal = diffuseColor.rgb; diffuseColor.rgb = mix(metal*0.22, ${vec(linear(grimeColor))}*0.55*vColor.rgb, mG);
        ${brushed ? `float br = texture2D(uKNoise, vec2(ku.x*0.7, ku.y*36.0)).r; metal *= ${fl(1 - brushed*0.5)} + ${fl(brushed)}*br;` : ''} ${ribs ? `float rb = smoothstep(-0.5, 0.8, sin(vTU.x*${fl(Math.PI*2/ribs)})); metal *= 0.12 + 1.35*rb; diffuseColor.rgb *= 0.25 + 0.95*rb;` : ''} ${extra}`,
      rough: 'roughnessFactor = clamp(roughnessFactor + mG*0.4, 0.05, 1.0);', bump: false,
      emissive: /* glsl */`{ vec3 rv = reflect(-normalize(vViewPosition), normal), rw = normalize((vec4(rv, 0.0)*viewMatrix).xyz), wp = cameraPosition - (vec4(vViewPosition, 0.0)*viewMatrix).xyz; rw = normalize(rw + (k4.rgb - 0.5)*0.05);
        vec3 en = mix(${c(below)}, ${c(side)}, smoothstep(-0.30, 0.04, rw.y)); en = mix(en, ${c(above)}, smoothstep(0.12, 0.60, rw.y)); en += ${c(wall)}*smoothstep(0.15, 0.80, rw.z)*(1.0 - smoothstep(0.20, 0.60, rw.y));
        { vec3 lt = normalize(${c(light)} - wp); en *= 0.32 + 1.15*smoothstep(-0.55, 0.75, dot(rw.xz, lt.xz + vec2(0.0001))); } en *= 0.62 + 0.80*smoothstep(0.30, 0.72, texture2D(uKNoise, rw.xz*0.42 + rw.y*0.23).r); float ld = max(dot(rw, normalize(${c(light)} - wp)), 0.0); en += ${c(lampColor)}*(pow(ld, ${fl(sharp)})*5.0 + pow(ld, 16.0)*0.22);
        totalEmissiveRadiance += en*metal*(1.0 - 0.8*mG)*uGlow; }`,
    });
  }

  // 결이 보이는 목재. 색은 sRGB. along: 결이 흐르는 축
  function wood(color, { along = 'x', streak = 0.9, ...opt } = {}) {
    const q = along === 'x' ? 'ku' : 'ku.yx';
    return aged(null, { color, roughness: 0.62, ...opt, extra: `{ vec2 gq = ${q}; gq.y += 0.012*k2.r; float gr = texture2D(uKNoise, gq*vec2(0.55, 7.0)).r*0.45 + texture2D(uKNoise, gq*vec2(1.3, 19.0)).g*0.33 + texture2D(uKNoise, gq*vec2(3.0, 47.0)).b*0.22; diffuseColor.rgb *= mix(1.0, smoothstep(0.18, 0.82, gr)*1.5 + 0.22, ${fl(streak)}*(1.0 - 0.7*kChip)); kH += gr*0.0004; }${opt.extra ?? ''}` });
  }
  // 단면 [벽에서 나온 거리, 높이] 을 x 방향으로 민 몰딩. 벽은 z = at, 방은 +z 쪽
  function mould(profile, x0, x1, at) {
    const p = [], uv = [], idx = []; let v = 0;
    for (let k = 0; k < profile.length - 1; k++) { const [a, b] = [profile[k], profile[k + 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]), i = p.length/3; p.push(x0, a[1], at + a[0], x1, a[1], at + a[0], x1, b[1], at + b[0], x0, b[1], at + b[0]); uv.push(v, x0, v, x1, v + l, x1, v + l, x0); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); v += l; }
    return geometry(p, null, uv, idx);
  }

  // 벽지가 말려 일어난 조각. 앞면(+z)이 방 안쪽을 보는 로컬 좌표. dir: 말리는 방향(1 오른쪽, -1 왼쪽)
  function peel(w, h, { curl: turn = 2.4, dir = 1, nx = 6, ny = 10, jag = 0.12 } = {}) {
    const p = [], uv = [], c = [], idx = [], W = nx + 1, ph = rnd()*9;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const a = i/nx, v = j/ny, k = Math.max(0.03, Math.sin(Math.PI*Math.min(1, v*1.12))**0.75*(0.72 + 0.28*Math.sin(v*13 + ph))), an = a*turn*k, R = w/turn/k;
      p.push(dir*(R*Math.sin(an) + jag*w*Math.sin(v*31 + ph)*a), (v - 0.5)*h + 0.012*a*Math.sin(v*17 + ph), 0.002 + R*(1 - Math.cos(an))*0.8); uv.push(a*w, v*h); const s = 0.62 + 0.5*a; c.push(s, s, s);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j*W + i; dir > 0 ? idx.push(q, q + 1, q + W + 1, q, q + W + 1, q + W) : idx.push(q, q + W + 1, q + 1, q, q + W, q + W + 1); }
    const g = geometry(p, null, uv, idx); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
  }

  /* 얇은 물체의 그림자. 엔진의 그림자는 3cm 보다 얇은 틈을 못 잡으므로 정해진 광원에서 비춘 자리를 어두운 판으로 깐다. */
  let shade = null;
  function shadowMaterial() {
    return (shade ??= keep(new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
      vertexShader: 'attribute vec3 color; varying float vA; void main(){ vA = color.r; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.0); }',
      fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.0, 0.0, 0.0, vA*vA*(3.0 - 2.0*vA)); }',
    })));
  }
  // corners: 물체의 네 귀퉁이(왼아래, 오른아래, 오른위, 왼위). z 가 plane 인 면에 light 가 만드는 그림자
  function castQuad(corners, light, plane, { soft = 0.007, alpha = 0.6, draw = plane } = {}) { // draw: 그림자를 실제로 그릴 z
    const q = corners.map(([x, y, z]) => { const t = (light[2] - plane)/(light[2] - z); return [light[0] + (x - light[0])*t, light[1] + (y - light[1])*t]; });
    const p = [], c = [], uv = [], idx = [], at = (u, v) => [0, 1].map((k) => (q[0][k]*(1 - u) + q[1][k]*u)*(1 - v) + (q[3][k]*(1 - u) + q[2][k]*u)*v);
    const W = Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), H = Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]), us = [-soft/W, soft/W, 1 - soft/W, 1 + soft/W], vs = [-soft/H, soft/H, 1 - soft/H, 1 + soft/H];
    for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const [x, y] = at(us[i], vs[j]), a = i > 0 && i < 3 && j > 0 && j < 3 ? alpha : 0; p.push(x, y, draw); c.push(a, a, a); uv.push(0, 0); }
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { const k = j*4 + i; (i === j ? [k, k + 1, k + 5, k, k + 5, k + 4] : [k, k + 1, k + 4, k + 1, k + 5, k + 4]).forEach((t) => idx.push(t)); }
    const g = geometry(p, new Array(p.length).fill(0).map((_, k) => (k % 3 === 2 ? 1 : 0)), uv, idx); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
  }
  // 바닥이나 상판에 놓인 물건 밑의 둥근 그늘
  function contact(rx, rz, alpha = 0.55, inner = 0.55, seg = 20) {
    const p = [0, 0, 0], c = [alpha, alpha, alpha], uv = [0, 0], idx = [], n = [0, 1, 0];
    for (const [k, a] of [[inner, alpha], [1, 0]]) for (let i = 0; i < seg; i++) { const t = i/seg*Math.PI*2; p.push(Math.cos(t)*rx*k, 0, Math.sin(t)*rz*k); c.push(a, a, a); uv.push(0, 0); n.push(0, 1, 0); }
    for (let i = 0; i < seg; i++) { const a = 1 + i, b = 1 + (i + 1) % seg; idx.push(0, b, a, a, b, b + seg, a, b + seg, a + seg); }
    const g = geometry(p, n, uv, idx); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
  }

  // 방 안쪽을 보는 얇은 벽판. axis 'x' 는 x 가 일정한 벽. holes: [[u0, y0, u1, y1], ...]
  function wallPanel({ axis, at, n, u: [u0, u1], y: [y0, y1], holes = [], step = 0.35, ao = {}, uv = null }) {
    const lines = (lo, hi, extra) => { const s = new Set([lo, hi, ...extra.filter((v) => v > lo && v < hi)]); for (const d of [0.05, 0.14, 0.30]) { if (lo + d < hi) s.add(lo + d); if (hi - d > lo) s.add(hi - d); } const k = Math.ceil((hi - lo)/step); for (let i = 1; i < k; i++) s.add(lo + (hi - lo)*i/k); const a = [...s].sort((p, q) => p - q); return a.filter((v, i) => !i || v - a[i - 1] > 1e-4); };
    const us = lines(u0, u1, holes.flatMap((h) => [h[0], h[2]])), ys = lines(y0, y1, holes.flatMap((h) => [h[1], h[3]]));
    const A = { lo: 0.40, hi: 0.40, bottom: 0.34, top: 0.34, ...ao }, shade = (u, y) => (1 - A.lo*Math.exp(-(u - u0)/0.17))*(1 - A.hi*Math.exp(-(u1 - u)/0.17))*(1 - A.bottom*Math.exp(-(y - y0)/0.15))*(1 - A.top*Math.exp(-(y1 - y)/0.16));
    const p = [], nn = [], t = [], c = [], idx = [], N = axis === 'x' ? [n, 0, 0] : [0, 0, n], flip = axis === 'x' ? -n : n;
    for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < us.length - 1; i++) {
      const cu = (us[i] + us[i + 1])/2, cy = (ys[j] + ys[j + 1])/2; if (holes.some((h) => cu > h[0] && cu < h[2] && cy > h[1] && cy < h[3])) continue;
      const base = p.length/3;
      for (const [u, y] of [[us[i], ys[j]], [us[i + 1], ys[j]], [us[i + 1], ys[j + 1]], [us[i], ys[j + 1]]]) { axis === 'x' ? p.push(at, y, u) : p.push(u, y, at); nn.push(...N); t.push(...(uv ? uv(u, y) : [u*flip, y])); const s = shade(u, y); c.push(s, s, s); }
      flip > 0 ? idx.push(base, base + 1, base + 2, base, base + 2, base + 3) : idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
    }
    const g = geometry(p, nn, t, idx); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g;
  }

  // 캔버스에 그려 텍스처로 쓴다
  function canvas(w, h, draw, { srgb = true, repeat = false, anisotropy = 4 } = {}) {
    const el = document.createElement('canvas'); el.width = w; el.height = h; draw(el.getContext('2d', { willReadFrequently: false }), w, h);
    const t = new THREE.CanvasTexture(el); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = low ? 1 : anisotropy; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; own.push(t); return t;
  }

  const box3 = (x0, y0, z0, x1, y1, z1) => new THREE.Box3(new V3(x0, y0, z0), new V3(x1, y1, z1));

  return {
    THREE, low, high, age, clock, rnd, ran, own, Batch, batch: () => new Batch(),
    rbox, lathe, cyl, ball, bend, curve, pipe, sheet, loft, oval, geometry, wallPanel,
    aged, patch, shiny, glow, wallMaterial, tile, wood, mould, peel, castQuad, contact, shadowMaterial, canvas, box3, linear, keep,
    mat(params) { const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...params }); own.push(m); return m; },
    dispose(group) { group.traverse((o) => o.geometry?.dispose()); own.forEach((o) => o.dispose()); },
  };
}
