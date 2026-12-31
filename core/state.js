// 게임 상태와 저장. ctx.state 로 전달된다.
// 저장되는 것: loop, clues, doors, locks, flags, 플레이어 위치.  설정(settings)은 따로 저장한다.
import { Vector3 } from 'three';

const SAVE_VERSION = 1;

function createStorage() {
  // 사생활 보호 모드나 iframe 에서 localStorage 가 막혀도 게임은 계속 돌아야 한다.
  const memory = new Map();
  let backend = null;
  try {
    const k = '__horror_test__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    backend = window.localStorage;
  } catch { backend = null; }
  return {
    persistent: !!backend,
    get(k) { try { return backend ? backend.getItem(k) : (memory.get(k) ?? null); } catch { return null; } },
    set(k, v) { try { if (backend) backend.setItem(k, v); else memory.set(k, v); return true; } catch { return false; } },
    remove(k) { try { if (backend) backend.removeItem(k); else memory.delete(k); } catch { /* 무시 */ } },
  };
}

function readJSON(storage, key) {
  const raw = storage.get(key);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export const DEFAULT_SETTINGS = Object.freeze({
  quality: 'auto',      // 'auto' | 'low' | 'medium' | 'high'
  sensitivity: 1,       // 시점 감도 배율
  invertY: false,
  headBob: true,
  fov: 66,              // 세로 화각(도)
  brightness: 1,        // 0.6 ~ 1.6
  volume: 1,            // 소리 담당 모듈이 읽는다
  subtitleSize: 1,      // 자막 크기 배율
  reduceFlashing: typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches, // 점멸 줄이기
  reduceScares: false,  // 점프스케어 줄이기
});

export function createState(events, { storageKey = 'horror' } = {}) {
  const storage = createStorage();
  const saveKey = `${storageKey}.save`;
  const settingsKey = `${storageKey}.settings`;
  const fresh = () => ({ loop: 1, clues: [], doors: {}, locks: { door_front: true }, flags: {} });

  const state = {
    ...fresh(),
    settings: { ...DEFAULT_SETTINGS, ...(readJSON(storage, settingsKey) || {}) },
    // 매 프레임 엔진이 갱신하는 값. 읽기만 한다. 저장하지 않는다(위치만 따로 저장).
    player: {
      position: new Vector3(), eye: new Vector3(), forward: new Vector3(0, 0, -1),
      yaw: 0, pitch: 0, room: 'living',
      moving: false, running: false, crouching: false,
      hidden: false, hideSpot: null, sitting: false, flashlight: true,
    },
    uiOpen: false,
    persistent: storage.persistent,

    hasClue: (id) => state.clues.includes(id),

    snapshot() {
      const { position, yaw } = state.player;
      return JSON.parse(JSON.stringify({
        v: SAVE_VERSION, at: Date.now(),
        loop: state.loop, clues: state.clues, doors: state.doors, locks: state.locks, flags: state.flags,
        player: { x: position.x, z: position.z, yaw },
      }));
    },
    save() { return storage.set(saveKey, JSON.stringify(state.snapshot())); },
    hasSave() { return readJSON(storage, saveKey)?.v === SAVE_VERSION; },
    // 저장된 값을 state 에 채우고 돌려준다. 문/플레이어 반영은 engine.loadGame() 이 한다.
    load() {
      const data = readJSON(storage, saveKey);
      if (!data || data.v !== SAVE_VERSION) return null;
      const base = fresh();
      state.loop = Number.isInteger(data.loop) && data.loop > 0 ? data.loop : 1;
      state.clues = Array.isArray(data.clues) ? data.clues.filter((c) => typeof c === 'string') : [];
      state.doors = { ...(data.doors || {}) };
      state.locks = { ...base.locks, ...(data.locks || {}) };
      state.flags = { ...(data.flags || {}) };
      return data;
    },
    clearSave() { storage.remove(saveKey); },
    reset() { Object.assign(state, fresh()); },

    setSetting(key, value) {
      state.settings[key] = value;
      storage.set(settingsKey, JSON.stringify(state.settings));
    },
  };

  const stops = [
    events.on('clue:found', ({ id }) => { if (id && !state.clues.includes(id)) state.clues.push(id); }),
    events.on('loop:start', ({ n }) => { if (Number.isInteger(n)) state.loop = n; }),
    events.on('door:toggle', ({ id, open }) => { if (id) state.doors[id] = !!open; }),
  ];
  state.dispose = () => stops.forEach((s) => s());
  return state;
}
