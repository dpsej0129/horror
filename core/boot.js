// 저장소의 모듈을 찾아 엔진에 등록한다. 아직 없는 파일은 건너뛰므로 일부만 있어도 실행된다.
export const ROOM_FILES = ['living', 'hall', 'entry', 'kitchen', 'bath', 'board', 'jihun', 'dohyun', 'seoyeon'].map((id) => `rooms/${id}.js`);
// createSystem(ctx, engine) 을 내보내는 파일만 등록된다. 나머지는 다른 모듈이 import 해서 쓰는 파일로 본다.
export const SYSTEM_FILES = [
  'audio/audio.js', 'player/hide.js', 'ghost/ai.js', 'ghost/scares.js',
  'story/loops.js', 'story/ending.js', 'ui/document.js', 'ui/board.js', 'ui/timeline.js', 'ui/hud.js', 'ui/menu.js',
];
const ROOT = new URL('..', import.meta.url);

async function load(path, modules) {
  if (modules) return modules[path] ?? null; // 한 파일로 묶은 판
  const url = new URL(path, ROOT).href;
  try { if (!(await fetch(url, { method: 'HEAD', cache: 'no-store' })).ok) return null; } catch { return null; }
  try { return await import(url); } catch (err) { console.error(`[boot] ${path}`, err); return null; } // 하나가 깨져도 나머지는 실행한다
}

// 결과: { rooms: [등록된 파일], systems: [...], missing: [...] }
export async function loadModules(engine, { rooms = ROOM_FILES, systems = SYSTEM_FILES, modules = null, onProgress = () => {} } = {}) {
  const found = await Promise.all([...rooms, ...systems].map(async (path) => [path, await load(path, modules)]));
  const result = { rooms: [], systems: [], missing: [] };
  let done = 0;
  for (const [path, mod] of found) {
    onProgress(done++/found.length); await new Promise((r) => setTimeout(r)); // 방 하나를 만들 때마다 화면을 고칠 틈을 준다
    try {
      if (!mod) result.missing.push(path);
      else if (rooms.includes(path)) { engine.registerRoom(mod.createRoom); result.rooms.push(path); }
      else if (typeof mod.createSystem === 'function') { engine.registerSystem(mod.createSystem); result.systems.push(path); }
    } catch (err) { console.error(`[boot] ${path}`, err); result.missing.push(path); }
  }
  return result;
}

// 주소의 ?loop=3
export function loopFromURL() {
  const n = Number(new URLSearchParams(location.search).get('loop'));
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}
