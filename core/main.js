// 게임 시작점. index.html 과 dist/index.html 이 함께 쓴다.
// ui/menu.js 가 createSystem 을 내보내면 시작 화면은 그쪽이 맡고, 없으면 아래의 간단한 화면을 쓴다.
import { createEngine } from './engine.js';
import { loadModules, loopFromURL } from './boot.js';
import { createPerfPanel, perfWanted } from './perf.js';

// modules: { '경로': 모듈 }. 한 파일로 묶은 판(tools/bundle.mjs)이 넘긴다. 없으면 파일을 찾아 불러온다.
export async function main({ modules = null } = {}) {
  const start = document.querySelector('#start'), status = document.querySelector('#status');
  const progress = (from, to) => (v) => { status.textContent = `불러오는 중 ${Math.round(from + (to - from)*v)}%`; };
  try {
    const old = new URLSearchParams(location.search).get('bake') === '0'; // ?bake=0 은 굽기 전 조명으로 비교할 때 쓴다
    const engine = await createEngine({ ...(old ? { bake: null } : {}), container: document.querySelector('#game'), measure: perfWanted(), onProgress: progress(0, 30) });
    window.engine = engine;
    const loaded = await loadModules(engine, { modules, onProgress: progress(30, 65) }), loop = loopFromURL();
    window.loaded = loaded; await engine.warm(progress(65, 100)); // 방에 처음 들어가거나 귀신이 나타날 때 멈추지 않게 모두 준비한다
    if (perfWanted()) engine.usePerf(createPerfPanel(engine, { memory: engine.memory, loadMs: performance.now() })); // 주소에 ?perf=1
    engine.start();
    if (loaded.systems.includes('ui/menu.js')) start.hidden = true;
    else {
      engine.events.emit('ui:open'); status.hidden = true;
      const button = (text, run) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.onclick = () => { start.hidden = true; engine.events.emit('ui:close'); run(); engine.player.requestLook(); }; start.append(b); };
      if (!loop && engine.hasSave()) button('이어하기', () => engine.loadGame());
      button(loop ? `${loop}회차부터 시작` : '시작', () => engine.newGame({ loop: loop ?? 1 }));
    }
    window.ready = true;
  } catch (err) { console.error(err); status.textContent = `실행하지 못했습니다: ${err.message}`; window.ready = 'fail'; }
}
