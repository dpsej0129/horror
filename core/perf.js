// 주소에 ?perf=1 을 붙이면 나오는 성능 계기판. 붙이지 않으면 아무것도 하지 않는다.
//   수치: fps, 프레임 시간, CPU 와 GPU 시간, 드로우콜, 삼각형, 텍스처와 도형 메모리, 로딩 시간, 파일 크기
//   끄기 단추: 그림자, 조명, 후처리, 소품을 하나씩 꺼 보고 무엇이 느린지 찾는다
//   방마다 재기: 아홉 방을 1회차와 5회차에서, 그리고 추격 장면을 차례로 재서 표로 보여 준다. 저장된 진행은 건드리지 않는다
export const perfWanted = () => typeof location !== 'undefined' && new URLSearchParams(location.search).get('perf') === '1';

/* ------------------------------------------------------------------ 메모리 */

// WebGL 은 쓰고 있는 메모리를 알려 주지 않으므로, 텍스처와 버퍼를 만드는 호출을 세어 더한다. 렌더러를 만들기 전에 불러야 한다
export function createMemoryMeter(gl) {
  const M = { textures: 0, textureBytes: 0, bufferBytes: 0 }, bytes = new Map(), bound = new Map(); let unit = 0;
  const SIZE = { [gl.RGBA8]: 4, [gl.SRGB8_ALPHA8]: 4, [gl.RGBA16F]: 8, [gl.RGBA32F]: 16, [gl.R8]: 1, [gl.RG8]: 2, [gl.R16F]: 2, [gl.RG16F]: 4, [gl.R32F]: 4, [gl.R11F_G11F_B10F]: 4, [gl.RGB10_A2]: 4, [gl.DEPTH_COMPONENT16]: 2, [gl.DEPTH_COMPONENT24]: 4, [gl.DEPTH_COMPONENT32F]: 4, [gl.DEPTH24_STENCIL8]: 4 };
  const add = (field, key, n) => { M[field] += n - (bytes.get(key) || 0); if (n) bytes.set(key, n); else bytes.delete(key); };
  const wrap = (name, before) => { const real = gl[name]; gl[name] = function (...a) { before(...a); return real.apply(gl, a); }; };
  const face = (t) => (t >= gl.TEXTURE_CUBE_MAP_POSITIVE_X && t <= gl.TEXTURE_CUBE_MAP_NEGATIVE_Z ? gl.TEXTURE_CUBE_MAP : t), tex = (target, n) => { const t = bound.get(`${face(target)}:${unit}`); if (t) { if (!bytes.has(t)) M.textures++; add('textureBytes', t, n); } };
  const chain = (levels, w, h, d = 1, shrink = false) => { let s = 0; for (let i = 0; i < levels; i++) s += Math.max(1, w >> i)*Math.max(1, h >> i)*(shrink ? Math.max(1, d >> i) : d); return s; };
  wrap('activeTexture', (u) => { unit = u; }); wrap('bindTexture', (target, t) => bound.set(`${target}:${unit}`, t));
  wrap('texStorage2D', (t, levels, format, w, h) => tex(t, chain(levels, w, h)*(SIZE[format] || 4)*(t === gl.TEXTURE_CUBE_MAP ? 6 : 1)));
  wrap('texStorage3D', (t, levels, format, w, h, d) => tex(t, chain(levels, w, h, d, t === gl.TEXTURE_3D)*(SIZE[format] || 4)));
  wrap('texImage2D', (t, level, format, w, h, ...rest) => { if (level === 0 && rest.length >= 3) tex(t, w*h*(SIZE[format] || 4)*(face(t) === gl.TEXTURE_CUBE_MAP ? 6 : 1)); });
  wrap('deleteTexture', (t) => { if (bytes.has(t)) { M.textures--; add('textureBytes', t, 0); } });
  let box = null; wrap('bindRenderbuffer', (_, r) => { box = r; });
  wrap('renderbufferStorage', (_, format, w, h) => box && add('textureBytes', box, w*h*(SIZE[format] || 4)));
  wrap('renderbufferStorageMultisample', (_, n, format, w, h) => box && add('textureBytes', box, w*h*(SIZE[format] || 4)*Math.max(1, n)));
  wrap('deleteRenderbuffer', (r) => { if (bytes.has(r)) add('textureBytes', r, 0); });
  wrap('bindBuffer', (t, b) => bound.set(t, b)); wrap('bufferData', (t, data) => { const b = bound.get(t); if (b) add('bufferBytes', b, typeof data === 'number' ? data : data?.byteLength || 0); });
  wrap('deleteBuffer', (b) => { if (bytes.has(b)) add('bufferBytes', b, 0); });
  return M;
}

/* ------------------------------------------------------------------ GPU 시간 */

// 지원하는 기기에서만 잰다(크롬 계열 PC 대부분). 없으면 null
function gpuTimer(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); if (!ext) return null;
  const free = [], wait = []; let open = null, ms = null;
  return {
    get ms() { return ms; },
    begin() { if (open || wait.length > 5) return; open = free.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, open); },
    end() {
      if (open) { gl.endQuery(ext.TIME_ELAPSED_EXT); wait.push(open); open = null; }
      const broken = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (wait.length && gl.getQueryParameter(wait[0], gl.QUERY_RESULT_AVAILABLE)) { const q = wait.shift(); if (!broken) { const v = gl.getQueryParameter(q, gl.QUERY_RESULT)/1e6; ms = ms === null ? v : ms + (v - ms)*0.1; } free.push(q); }
    },
  };
}

/* ------------------------------------------------------------------ 계기판 */

const CSS = `
.perf{position:fixed;left:max(8px,env(safe-area-inset-left));top:max(8px,env(safe-area-inset-top));z-index:90;max-width:min(92vw,560px);max-height:92vh;overflow:auto;padding:8px 10px;background:rgba(0,0,0,.74);color:#d8e6d0;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;border-radius:4px;pointer-events:none;white-space:pre}
.perf button{pointer-events:auto;font:inherit;color:inherit;background:#26302a;border:1px solid #4a5a4e;border-radius:3px;padding:3px 8px;margin:6px 4px 0 0;cursor:pointer}.perf button.off{background:#5a2a22}.perf table{border-collapse:collapse;margin-top:6px}.perf td,.perf th{padding:1px 8px 1px 0;text-align:right;font-weight:400}.perf td:first-child,.perf th:first-child{text-align:left}`;
const NAME = { living: '거실', hall: '복도', entry: '현관', kitchen: '주방', bath: '욕실', board: '보드 방', jihun: '주인공의 방', dohyun: '도현의 방', seoyeon: '서연의 방' };
const SPOTS = { living: [5.2, -1.0, 0.95], hall: [3.3, -5.9, 0.12], entry: [3.3, -14.4, 0.1], kitchen: [-0.8, -0.8, 0.75], bath: [4.5, -6.2, -1.1], board: [4.5, -8.3, -0.8], jihun: [2.1, -9.2, 0.75], dohyun: [2.0, -12.9, 0.9], seoyeon: [4.6, -10.9, -0.75] };
const mb = (b) => `${(b/1048576).toFixed(1)}MB`, int = (n) => Math.round(n).toLocaleString('ko-KR');

export function createPerfPanel(engine, { memory = null, loadMs = 0 } = {}) {
  const { renderer, state } = engine, timer = gpuTimer(renderer.getContext()), style = document.createElement('style'), root = document.createElement('div'), text = document.createElement('div'), bar = document.createElement('div'), result = document.createElement('div');
  style.textContent = CSS; root.className = 'perf'; root.append(text, bar, result); document.head.append(style); document.body.append(root);
  const sizes = ['navigation', 'resource'].flatMap((k) => performance.getEntriesByType?.(k) ?? []).filter((e) => e.name.startsWith(location.origin)), file = sizes.reduce((n, e) => n + (e.decodedBodySize || 0), 0) || new Blob([document.documentElement.outerHTML]).size; // 이 게임의 파일만(three.js 는 빼고)
  let frames = [], shown = 0, cpu = [0, 0], calls = 0, triangles = 0, running = false;

  const off = {}; // 꺼 둔 것
  function toggle(key, label) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = `${label} 켬`;
    b.onclick = () => { off[key] = !off[key]; engine.setTest(key, !off[key]); b.classList.toggle('off', off[key]); b.textContent = `${label} ${off[key] ? '끔' : '켬'}`; b.blur(); };
    bar.append(b);
  }
  toggle('shadow', '그림자'); toggle('light', '조명'); toggle('post', '후처리'); toggle('props', '소품');
  const all = document.createElement('button'); all.type = 'button'; all.textContent = '방마다 재기'; all.onclick = () => { all.blur(); measureAll().catch((e) => { result.textContent = `재지 못했습니다: ${e.message}`; running = false; }); }; bar.append(all);

  const stats = (list) => { const s = [...list].sort((a, b) => a - b), avg = s.reduce((a, b) => a + b, 0)/Math.max(1, s.length); return { avg, worst: s[Math.floor(s.length*0.99)] ?? 0, fps: avg ? 1000/avg : 0 }; };

  // 엔진이 프레임마다 부른다
  function frame({ real, stepMs, renderMs }) {
    const info = renderer.info.render; calls = info.calls; triangles = info.triangles; frames.push(real*1000); if (frames.length > 240) frames.shift();
    cpu[0] += (stepMs - cpu[0])*0.08; cpu[1] += (renderMs - cpu[1])*0.08;
    const now = performance.now(); if (now - shown < 300) return; shown = now;
    const s = stats(frames.slice(-60)), size = engine.resolution;
    text.textContent = [
      `${s.fps.toFixed(0)} fps   ${s.avg.toFixed(1)}ms (느린 순간 ${s.worst.toFixed(1)}ms)`,
      `CPU ${(cpu[0] + cpu[1]).toFixed(1)}ms (게임 ${cpu[0].toFixed(1)} 그리기 ${cpu[1].toFixed(1)})   GPU ${timer ? (timer.ms === null ? '재는 중' : `${timer.ms.toFixed(1)}ms`) : '이 브라우저에서는 못 잼'}`,
      `드로우콜 ${int(calls)}   삼각형 ${int(triangles)}   셰이더 ${renderer.info.programs?.length ?? 0}`,
      `텍스처 ${memory ? `${mb(memory.textureBytes)} (${memory.textures}장)` : `${renderer.info.memory.textures}장`}   도형 ${memory ? mb(memory.bufferBytes) : renderer.info.memory.geometries}`,
      `화면 ${size.width}×${size.height} (${Math.round(size.scale*100)}%)   품질 ${engine.quality}, 목표 ${size.target}fps${size.tier ? `, 자동으로 ${['', '그림자', '그림자와 후처리'][size.tier]} 낮춤` : ''}`,
      `로딩 ${(loadMs/1000).toFixed(1)}초   파일 ${(file/1024).toFixed(0)}KB`,
      `${NAME[state.player.room] || state.player.room}   ${state.loop}회차   귀신 ${engine.ghost?.state ?? '없음'}`,
    ].join('\n');
  }

  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  async function sample(ms = 2500) { await wait(900); frames = []; await wait(ms); const s = stats(frames); return { ...s, calls, triangles, cpu: cpu[0] + cpu[1], gpu: timer?.ms ?? null, scale: engine.resolution.scale }; }

  // 진행 중인 게임을 건드리지 않게 저장 내용을 따로 두었다가 돌려놓고, 끝나면 페이지를 새로 열게 한다
  async function measureAll() {
    if (running) return; running = true; const keep = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); keep[k] = localStorage.getItem(k); }
    const restore = () => { localStorage.clear(); for (const k in keep) localStorage.setItem(k, keep[k]); }; addEventListener('pagehide', restore, { once: true });
    const rows = [], ghost = engine.ghost, { player, shell } = engine, show = (note) => { result.innerHTML = `<table><tr><th>${note}</th><th>fps</th><th>ms</th><th>느린 순간</th><th>CPU</th><th>GPU</th><th>콜</th><th>삼각형</th><th>해상도</th></tr>${rows.map(([n, r]) => `<tr><td>${n}</td><td>${r.fps.toFixed(0)}</td><td>${r.avg.toFixed(1)}</td><td>${r.worst.toFixed(1)}</td><td>${r.cpu.toFixed(1)}</td><td>${r.gpu === null ? '-' : r.gpu.toFixed(1)}</td><td>${int(r.calls)}</td><td>${int(r.triangles)}</td><td>${Math.round(r.scale*100)}%</td></tr>`).join('')}</table>`; };
    document.querySelectorAll('.s5-layer.on').forEach((n) => { n.style.display = 'none'; }); state.uiOpen = false;
    for (const loop of [1, 5]) {
      engine.newGame({ loop }); if (ghost) ghost.enabled = false; player.toggleFlashlight(true);
      for (const id in SPOTS) { show(`재는 중: ${loop}회차 ${NAME[id]}`); if (loop === 5 && id === 'living') engine.toSpawn(5); else player.teleport(...SPOTS[id]); for (const d of shell.doors) if (d.id !== 'door_front') shell.setDoor(d.id, d.id === `door_${id}`); rows.push([`${loop}회차 ${NAME[id]}`, await sample()]); }
    }
    if (ghost) { show('재는 중: 추격'); engine.newGame({ loop: 3 }); ghost.enabled = true; ghost.restartOnCatch = false; player.teleport(3.3, -1.2, 0); ghost.setState('chase', { at: { x: 3.3, z: -9.0 } }); rows.push(['3회차 추격', await sample(2000)]); ghost.enabled = false; }
    restore(); show('결과'); const again = document.createElement('button'); again.type = 'button'; again.textContent = '게임 다시 열기'; again.onclick = () => location.reload(); result.append(again); window.perfResult = rows; running = false;
  }

  return { frame, begin: () => timer?.begin(), end: () => timer?.end(), measureAll, root, dispose() { root.remove(); style.remove(); } };
}
