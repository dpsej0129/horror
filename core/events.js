// 이벤트 버스. ctx.events 로 모든 모듈에 전달된다.
// 이벤트 이름과 payload 는 공통 규칙의 목록을 그대로 쓴다 (notes/s1.md "이벤트" 참고).

export const EVENTS = Object.freeze([
  'interact', 'clue:found', 'loop:start', 'loop:complete',
  'ghost:state', 'ghost:catch',
  'player:hide', 'player:unhide', 'player:noise',
  'ui:open', 'ui:close', 'door:toggle', 'sound:play', 'subtitle', 'ending:start',
]);

export function createEvents() {
  const map = new Map();
  const any = new Set();

  function on(type, fn) {
    if (typeof fn !== 'function') throw new TypeError(`events.on('${type}'): 함수가 필요합니다`);
    if (!map.has(type)) map.set(type, new Set());
    map.get(type).add(fn);
    return () => off(type, fn);
  }

  function once(type, fn) {
    const stop = on(type, (p) => { stop(); fn(p); });
    return stop;
  }

  function off(type, fn) {
    map.get(type)?.delete(fn);
  }

  // 한 리스너의 예외가 다른 모듈로 번지지 않게 따로 잡는다.
  function call(fn, a, b) {
    try { fn(a, b); } catch (err) { console.error('[events]', err); }
  }

  function emit(type, payload = {}) {
    if (!EVENTS.includes(type)) console.warn(`[events] 공통 규칙에 없는 이벤트: ${type}`);
    for (const fn of [...any]) call(fn, type, payload);
    const set = map.get(type);
    if (set) for (const fn of [...set]) call(fn, payload);
  }

  // 디버그용: 모든 이벤트를 (type, payload) 로 받는다.
  function onAny(fn) {
    any.add(fn);
    return () => any.delete(fn);
  }

  function clear() { map.clear(); any.clear(); }

  return { on, once, off, emit, onAny, clear };
}
