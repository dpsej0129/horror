// 게임의 모든 소리. 파일 없이 Web Audio 로 그때그때 만든다.
//   createSynth(ac)          소리 하나하나와 방의 울림. AudioContext 만 있으면 되므로 따로 시험할 수 있다
//   createSystem(ctx, engine) 게임과 잇는 부분: 방별 환경음, 심장박동, 귀신, 자막의 웅얼거림
// 다른 모듈은 events.emit('sound:play', { id, position }) 만 쓰면 된다. id 목록은 notes/s6.md
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a)*t, rand = (a, b) => a + Math.random()*(b - a), pick = (a) => a[Math.random()*a.length | 0];

/* ------------------------------------------------------------------ 재료 */

function makeNoise(ac, seconds, kind) {
  const n = Math.floor(ac.sampleRate*seconds), buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0, last = 0;
  for (let i = 0; i < n; i++) {
    const w = Math.random()*2 - 1;
    if (kind === 'pink') { b0 = 0.99765*b0 + w*0.0990460; b1 = 0.96300*b1 + w*0.2965164; b2 = 0.57000*b2 + w*1.0526913; d[i] = (b0 + b1 + b2 + w*0.1848)*0.18; }
    else if (kind === 'brown') { last = (last + 0.02*w)/1.02; d[i] = last*3.2; } else d[i] = w;
  }
  const f = Math.floor(ac.sampleRate*0.05); for (let i = 0; i < f; i++) { const k = i/f; d[i] = d[i]*k + d[n - f + i]*(1 - k); } // 이어 붙인 자리가 튀지 않게
  return buf;
}

// 마른 나무나 녹슨 경첩의 삐걱임: 걸렸다 미끄러지는 짧은 충격이 여러 울림을 때린다
function makeCreak(ac, { dur, rate, res, jitter = 0.25, seed = Math.random() }) {
  const sr = ac.sampleRate, n = Math.floor(sr*dur), buf = ac.createBuffer(1, n, sr), d = buf.getChannelData(0), s = res.map(([f, q, g]) => { const r = Math.exp(-Math.PI*f/q/sr); return { a: 2*r*Math.cos(2*Math.PI*f/sr), b: -r*r, g: g*(1 - r), y1: 0, y2: 0 }; }); let phase = 0, amp = 0;
  for (let i = 0; i < n; i++) {
    const t = i/n, k = t*(rate.length - 1), j = Math.min(rate.length - 2, Math.floor(k)), r = lerp(rate[j], rate[j + 1], k - j)*(1 + 0.12*Math.sin(t*31 + seed*9)); phase += r/sr; let x = 0;
    if (phase >= 1) { phase -= 1 + (Math.random() - 0.5)*jitter; amp = 0.55 + Math.random()*0.45; x = amp; } x += (Math.random() - 0.5)*0.012*amp;
    let y = 0; for (const q of s) { const v = x*q.g*40 + q.a*q.y1 + q.b*q.y2; q.y2 = q.y1; q.y1 = v; y += v; } d[i] = y*Math.sin(Math.PI*Math.min(1, t*7)/2)*Math.min(1, (1 - t)*6);
  }
  let peak = 1e-6; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(d[i])); for (let i = 0; i < n; i++) d[i] *= 0.8/peak; return buf;
}

// 방의 울림. 앞쪽의 몇 번은 벽에 부딪힌 소리, 뒤는 점점 어두워지는 꼬리
function makeReverb(ac, { dur, bright, early, density = 1 }) {
  const sr = ac.sampleRate, n = Math.floor(sr*dur), buf = ac.createBuffer(2, n, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i/n, w = (Math.random()*2 - 1)*(Math.random() < density ? 1 : 0), k = bright*Math.pow(1 - t, 1.6) + 0.04; lp += (w - lp)*k; d[i] = lp*Math.pow(1 - t, 2.6)*Math.min(1, i/(sr*0.006))*0.55; }
    for (const [ms, g] of early) { const i = Math.floor(sr*(ms*(1 + c*0.13))/1000); for (let k = 0; k < 24 && i + k < n; k++) d[i + k] += (Math.random()*2 - 1)*g*(1 - k/24); }
  }
  return buf;
}

/* ------------------------------------------------------------------ 합성기 */

export function createSynth(ac, { spatial = 'HRTF', reverbs = true } = {}) {
  const at = () => ac.currentTime, gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, filter = (type, f, q = 0.7, to) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
  // 전체 → 소리가 한꺼번에 커져도 귀를 때리지 않게 누른다
  const limiter = ac.createDynamicsCompressor(); limiter.threshold.value = -13; limiter.knee.value = 10; limiter.ratio.value = 9; limiter.attack.value = 0.003; limiter.release.value = 0.22; limiter.connect(ac.destination);
  const master = gain(1, limiter), veil = filter('lowpass', Math.min(19000, ac.sampleRate*0.45), 0.4, master), world = gain(1, veil), voice = gain(1, master), ui = gain(1, master), send = gain(1);
  const rooms = {}; if (reverbs) for (const [id, o] of Object.entries({
    room: { dur: 0.55, bright: 0.40, early: [[7, 0.30], [13, 0.22], [21, 0.13]] }, hall: { dur: 1.9, bright: 0.30, early: [[9, 0.22], [27, 0.20], [46, 0.15], [71, 0.10]] }, tile: { dur: 1.25, bright: 0.85, early: [[5, 0.42], [9, 0.36], [14, 0.30], [19, 0.22]] },
  })) { const c = ac.createConvolver(); c.buffer = makeReverb(ac, o); const on = gain(id === 'room' ? 1 : 0); send.connect(on); on.connect(c); c.connect(world); rooms[id] = on; }

  const noises = {}, noiseOf = (k) => (noises[k] ||= makeNoise(ac, k === 'white' ? 2 : 5, k)), creaks = {};
  const CREAK = {
    door: { dur: 1.15, rate: [46, 92, 70, 118, 52], res: [[410, 14, 1], [930, 20, 0.8], [1720, 24, 0.5], [2900, 22, 0.25]] }, wood: { dur: 0.55, rate: [38, 74, 30], res: [[260, 9, 1], [610, 12, 0.7], [1240, 14, 0.35]] },
    house: { dur: 1.5, rate: [14, 34, 22, 9], res: [[170, 10, 1], [390, 14, 0.8], [820, 16, 0.3]] }, metal: { dur: 0.9, rate: [60, 150, 96], res: [[720, 40, 1], [1630, 60, 0.8], [3150, 70, 0.6]] },
  };
  const creakOf = (k) => { const l = (creaks[k] ||= []); if (l.length < 3) l.push(makeCreak(ac, CREAK[k])); return pick(l); };

  /* 소리 하나를 만드는 붓. out 에 물려 있고, 가장 늦게 끝나는 때를 기억한다 */
  function brush(out, t0) {
    let end = 0; const done = (x) => { end = Math.max(end, x); };
    const shape = (g, t, d, a, peak, curve) => { g.setValueAtTime(0, t); g.linearRampToValueAtTime(peak, t + a); if (curve === 'hold') { g.setValueAtTime(peak, t + Math.max(a, d*0.65)); g.linearRampToValueAtTime(0, t + d); } else { g.setTargetAtTime(0, t + a, Math.max(0.004, (d - a)/4.5)); g.linearRampToValueAtTime(0, t + d + 0.02); } };
    return {
      get end() { return end; }, t0,
      tone({ t = 0, d = 0.2, f = 100, to, g = 0.3, a = 0.004, type = 'sine', vib, curve, detune = 0, via }) {
        const o = ac.createOscillator(), v = gain(0, via || out), s = t0 + t; o.type = type; o.detune.value = detune; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), s + d); shape(v.gain, s, d, a, g, curve); o.connect(v);
        if (vib) { const l = ac.createOscillator(), k = gain(vib[1]*f, o.frequency); l.frequency.value = vib[0]; l.connect(k); l.start(s); l.stop(s + d + 0.05); } o.start(s); o.stop(s + d + 0.05); done(t + d + 0.05); return o;
      },
      noise({ t = 0, d = 0.2, g = 0.3, a = 0.003, kind = 'white', type = 'bandpass', f = 1000, to, q = 0.8, curve, rate = 1, via }) {
        const b = ac.createBufferSource(), k = filter(type, f, q), v = gain(0, via || out), s = t0 + t; b.buffer = noiseOf(kind); b.loop = true; b.playbackRate.value = rate; k.frequency.setValueAtTime(f, s); if (to) k.frequency.exponentialRampToValueAtTime(to, s + d); shape(v.gain, s, d, a, g, curve); b.connect(k); k.connect(v); b.start(s, Math.random()*1.5); b.stop(s + d + 0.05); done(t + d + 0.05);
      },
      creak(kind, { t = 0, g = 0.3, rate = 1, low = 5200 } = {}) { const b = ac.createBufferSource(), v = gain(g, out), k = filter('lowpass', low, 0.5, v); b.buffer = creakOf(kind); b.playbackRate.value = rate; b.connect(k); b.start(t0 + t); done(t + b.buffer.duration/rate + 0.05); },
      // 사람의 목소리 같은 울림. path: [[시간, 모음], ...]
      throat({ t = 0, d = 1, f = 200, to, g = 0.3, a = 0.05, path = [[0, 'a']], breath = 0.3, vib = [5.5, 0.03], type = 'sawtooth', curve }) {
        const s = t0 + t, sum = gain(1); for (let k = 0; k < 3; k++) { const b = filter('bandpass', VOWEL[path[0][1]][k], [6, 9, 11][k]), v = gain([1, 0.62, 0.30][k], out); sum.connect(b); b.connect(v); for (const [p, w] of path) b.frequency.setTargetAtTime(VOWEL[w][k], s + p, 0.06); }
        this.tone({ t, d, f, to, g: g*1.6, a, type, vib, curve, via: sum }); this.tone({ t, d, f: f*1.007, to: to && to*0.994, g, a, type, vib: [vib[0]*1.13, vib[1]], curve, via: sum }); if (breath) this.noise({ t, d, g: g*breath*3, a, type: 'highpass', f: 500, q: 0.3, curve, via: sum });
      },
    };
  }

  /* 소리의 목록. p 는 붓, r 은 크기나 빠르기에 섞는 난수, o 는 부른 쪽의 값 */
  const step = (p, { hard, thump, k, wet = 0, creak = 0 }) => { const r = rand(0.85, 1.15); p.tone({ d: 0.10, f: thump*r, to: thump*0.55, g: 0.42*k, a: 0.003 }); p.noise({ d: 0.055, g: 0.22*k, type: 'lowpass', f: hard*r, q: 0.5 }); p.noise({ t: 0.045 + Math.random()*0.02, d: 0.05, g: 0.10*k, f: hard*1.3*r, q: 0.7 }); if (wet) p.noise({ t: 0.02, d: 0.13, g: wet*k, f: 900*r, to: 480, q: 1.2, a: 0.02 }); if (Math.random() < creak) p.creak('wood', { t: 0.02, g: 0.10*k, rate: rand(0.8, 1.25), low: 2400 }); };
  const click = (p, t, g, f = 2600) => { p.noise({ t, d: 0.018, g, f, q: 2.2, a: 0.0008 }); p.tone({ t, d: 0.03, f: f*0.42, to: f*0.3, g: g*0.35, a: 0.001, type: 'triangle' }); };
  const cloth = (p, t, d, g) => { for (let k = 0; k < 4; k++) p.noise({ t: t + d*k*0.24*rand(0.8, 1.2), d: d*rand(0.22, 0.4), g: g*rand(0.5, 1), f: rand(1600, 3600), to: rand(900, 2200), q: 0.6, a: 0.05, kind: 'pink' }); };
  const SOUNDS = {
    step_wood: (p) => step(p, { hard: 820, thump: 92, k: 0.75, creak: 0.10 }), step_wood_run: (p) => step(p, { hard: 1150, thump: 98, k: 1.25, creak: 0.16 }), step_wood_soft: (p) => step(p, { hard: 480, thump: 76, k: 0.30, creak: 0.14 }),
    step_tile: (p) => step(p, { hard: 2100, thump: 120, k: 0.62 }), step_tile_run: (p) => step(p, { hard: 2600, thump: 128, k: 1.05 }), step_tile_soft: (p) => step(p, { hard: 1300, thump: 105, k: 0.26 }),
    flashlight_on: (p) => { click(p, 0, 0.30, 3100); click(p, 0.028, 0.14, 2300); }, flashlight_off: (p) => { click(p, 0, 0.22, 2500); },
    door_open: (p) => { click(p, 0, 0.24, 1500); click(p, 0.07, 0.16, 1100); p.creak('door', { t: 0.12, g: 0.30, rate: rand(0.82, 1.08), low: 4200 }); p.noise({ t: 0.12, d: 0.7, g: 0.05, kind: 'pink', type: 'lowpass', f: 420, a: 0.2 }); },
    door_close: (p) => { p.creak('door', { g: 0.16, rate: rand(1.35, 1.6), low: 3000 }); p.tone({ t: 0.62, d: 0.22, f: 88, to: 46, g: 0.75, a: 0.003 }); p.noise({ t: 0.62, d: 0.12, g: 0.34, type: 'lowpass', f: 900 }); click(p, 0.68, 0.20, 1400); },
    door_latch: (p) => { click(p, 0, 0.18, 1700); click(p, 0.05, 0.10, 1200); }, door_locked: (p) => { for (const t of [0, 0.09, 0.27, 0.35]) { click(p, t, rand(0.18, 0.28), rand(1100, 1600)); p.tone({ t, d: 0.06, f: 150, to: 90, g: 0.18 }); } },
    wardrobe_in: (p) => { p.creak('wood', { g: 0.26, rate: 0.75 }); cloth(p, 0.15, 0.7, 0.20); p.tone({ t: 0.86, d: 0.14, f: 105, to: 60, g: 0.34 }); p.noise({ t: 0.86, d: 0.06, g: 0.14, type: 'lowpass', f: 1100 }); }, wardrobe_out: (p) => { p.tone({ d: 0.10, f: 120, to: 70, g: 0.22 }); p.creak('wood', { g: 0.28, rate: 0.9 }); cloth(p, 0.1, 0.5, 0.18); },
    bed_in: (p) => { cloth(p, 0, 0.9, 0.24); p.creak('wood', { t: 0.2, g: 0.12, rate: 0.65, low: 1800 }); p.noise({ t: 0.35, d: 0.45, g: 0.10, f: 700, q: 0.6, a: 0.12, kind: 'pink' }); }, bed_out: (p) => { cloth(p, 0, 0.7, 0.24); p.noise({ d: 0.4, g: 0.10, f: 800, q: 0.6, a: 0.1, kind: 'pink' }); },
    breath: (p) => { p.noise({ d: 0.95, g: 0.055, f: 1500, to: 2100, q: 0.9, a: 0.45, kind: 'pink' }); p.noise({ t: 1.25, d: 1.25, g: 0.070, f: 1050, to: 620, q: 0.8, a: 0.30, kind: 'pink' }); },
    breath_held: (p) => { p.noise({ d: 0.30, g: 0.085, f: 1900, to: 2500, q: 1.1, a: 0.12, kind: 'pink' }); p.noise({ t: 0.95, d: 0.42, g: 0.050, f: 1200, to: 800, q: 1, a: 0.10, kind: 'pink' }); p.throat({ t: 0.97, d: 0.20, f: 150, to: 128, g: 0.010, path: [[0, 'w']], breath: 0.6 }); },
    heart: (p, o) => { const k = o.level ?? 1; p.tone({ d: 0.16, f: 62, to: 36, g: 0.85*k, a: 0.012 }); p.tone({ d: 0.07, f: 150, to: 82, g: 0.20*k, a: 0.008, type: 'triangle' }); p.tone({ t: o.gap ?? 0.24, d: 0.18, f: 50, to: 32, g: 0.58*k, a: 0.014 }); },
    drip: (p, o) => { const f = rand(900, 1500)*(o.pitch ?? 1); p.tone({ d: 0.055, f, to: f*1.9, g: 0.20, a: 0.002 }); p.tone({ t: 0.035, d: 0.09, f: f*0.62, to: f*0.9, g: 0.07, a: 0.004 }); p.noise({ d: 0.014, g: 0.07, f: 4200, q: 1 }); },
    clock_tick: (p, o) => { const f = o.tock ? 1650 : 2150; click(p, 0, 0.17, f); p.tone({ d: 0.05, f: f*0.5, g: 0.05, type: 'triangle', a: 0.001 }); p.noise({ d: 0.05, g: 0.03, f: 520, q: 3 }); },
    clock_strike: (p) => { for (const [m, g, d] of [[1, 0.30, 3.6], [2.01, 0.17, 2.6], [2.98, 0.12, 2.0], [4.23, 0.07, 1.3], [5.41, 0.04, 0.9]]) p.tone({ d, f: 196*m, g, a: 0.003 }); p.noise({ d: 0.03, g: 0.15, f: 1800, q: 1 }); },
    house_creak: (p) => p.creak('house', { g: 0.30, rate: rand(0.6, 1.1), low: 1500 }), house_thump: (p) => { p.tone({ d: 0.35, f: 58, to: 34, g: 0.55, a: 0.008 }); p.noise({ d: 0.18, g: 0.14, type: 'lowpass', f: 260, kind: 'brown' }); },
    pipe: (p) => { const n = 2 + (Math.random()*3 | 0); for (let k = 0; k < n; k++) { const t = k*rand(0.16, 0.34), f = rand(300, 370); for (const [m, g] of [[1, 0.14], [2.76, 0.07], [5.4, 0.03]]) p.tone({ t, d: 0.5/m + 0.1, f: f*m, g, a: 0.001 }); p.noise({ t, d: 0.02, g: 0.06, f: 1500, q: 1 }); } },
    paper: (p) => { for (let k = 0; k < 5; k++) p.noise({ t: k*0.05*rand(0.6, 1.4), d: rand(0.05, 0.14), g: rand(0.05, 0.13), f: rand(2600, 5200), q: 0.7, a: 0.012 }); }, paper_put: (p) => { p.noise({ d: 0.12, g: 0.10, f: 2400, to: 1200, q: 0.6, a: 0.01 }); p.tone({ t: 0.05, d: 0.05, f: 160, to: 110, g: 0.08 }); },
    tape_on: (p) => { click(p, 0, 0.34, 1500); p.tone({ d: 0.07, f: 190, to: 95, g: 0.30 }); p.tone({ t: 0.12, d: 0.55, f: 42, to: 118, g: 0.05, type: 'sawtooth', a: 0.05, curve: 'hold' }); }, tape_off: (p) => { click(p, 0, 0.36, 1250); p.tone({ d: 0.08, f: 170, to: 85, g: 0.32 }); }, tape_rewind: (p) => { p.tone({ d: 1.3, f: 240, to: 620, g: 0.04, type: 'sawtooth', a: 0.1, curve: 'hold' }); p.noise({ d: 1.3, g: 0.05, f: 2600, to: 4600, q: 2, a: 0.1, curve: 'hold' }); click(p, 1.32, 0.3, 1400); },
    drawer: (p) => { p.noise({ d: 0.42, g: 0.14, f: 620, to: 900, q: 0.7, a: 0.08, kind: 'pink' }); p.creak('wood', { g: 0.12, rate: 1.2 }); p.tone({ t: 0.42, d: 0.10, f: 120, to: 75, g: 0.30 }); }, cloth: (p) => cloth(p, 0, 0.6, 0.24), glass: (p) => { for (const m of [1, 1.51, 2.42, 3.77]) p.tone({ d: 0.7/m, f: 2350*m*rand(0.98, 1.02), g: 0.07/m, a: 0.001 }); }, knock: (p) => { for (const t of [0, 0.24, 0.47]) { p.tone({ t, d: 0.12, f: 165, to: 105, g: 0.42 }); p.noise({ t, d: 0.03, g: 0.15, type: 'lowpass', f: 1300 }); } },
    ui_move: (p) => click(p, 0, 0.05, 1900), ui_ok: (p) => { click(p, 0, 0.09, 1300); p.tone({ d: 0.20, f: 294, g: 0.05, type: 'triangle' }); }, ui_bad: (p) => { p.tone({ d: 0.26, f: 110, to: 92, g: 0.13, type: 'triangle' }); click(p, 0, 0.08, 700); }, ui_connect: (p) => { p.noise({ d: 0.09, g: 0.09, f: 3200, q: 0.8 }); p.tone({ t: 0.05, d: 0.35, f: 220, g: 0.06, type: 'triangle' }); p.tone({ t: 0.05, d: 0.35, f: 330, g: 0.03, type: 'triangle' }); },
    clue: (p) => { for (const [f, t, g] of [[146.8, 0, 0.10], [220, 0.05, 0.07], [311.1, 0.16, 0.045]]) p.tone({ t, d: 2.2, f, g, a: 0.12, type: 'triangle' }); },
    // 귀신. o.soft 는 "점프스케어 줄이기"
    omen: (p) => { p.tone({ d: 5.2, f: 41, to: 36, g: 0.42, a: 2.4, curve: 'hold' }); p.tone({ d: 5.2, f: 43.6, to: 37, g: 0.30, a: 2.6, curve: 'hold' }); p.noise({ d: 5, g: 0.16, type: 'lowpass', f: 90, to: 210, kind: 'brown', a: 2.6, curve: 'hold' }); p.tone({ d: 5.2, f: 123, to: 110, g: 0.12, a: 2.6, type: 'triangle', vib: [0.7, 0.02], curve: 'hold' }); p.tone({ t: 1.4, d: 3.6, f: 523, to: 494, g: 0.010, a: 1.8, vib: [4.3, 0.004], curve: 'hold' }); p.tone({ t: 1.4, d: 3.6, f: 554, to: 527, g: 0.009, a: 1.8, vib: [3.7, 0.004], curve: 'hold' }); },
    ghost_step: (p) => { p.tone({ d: 0.13, f: 78, to: 46, g: 0.40, a: 0.008 }); p.noise({ d: 0.09, g: 0.20, f: 640, to: 380, q: 0.8, a: 0.008, kind: 'pink' }); p.noise({ t: 0.06, d: 0.15, g: 0.06, f: 1500, to: 900, q: 1.4, a: 0.03 }); if (Math.random() < 0.25) p.creak('wood', { g: 0.14, rate: 0.75, low: 1700 }); }, ghost_step_run: (p) => { p.tone({ d: 0.11, f: 96, to: 52, g: 0.62, a: 0.004 }); p.noise({ d: 0.07, g: 0.36, f: 900, to: 480, q: 0.8, a: 0.004, kind: 'pink' }); },
    ghost_knob: (p) => { for (const t of [0, 0.16, 0.22, 0.52]) click(p, t, rand(0.14, 0.24), rand(900, 1500)); p.creak('metal', { t: 0.1, g: 0.07, rate: 0.6, low: 2600 }); }, ghost_breath: (p) => { p.noise({ d: 1.1, g: 0.16, f: 700, to: 1700, q: 2.2, a: 0.7, kind: 'pink' }); p.noise({ t: 1.3, d: 1.3, g: 0.13, f: 1300, to: 420, q: 1.8, a: 0.15, kind: 'pink' }); p.creak('house', { t: 1.3, g: 0.05, rate: 2.2, low: 900 }); },
    ghost_notice: (p) => { p.noise({ d: 0.75, g: 0.26, f: 800, to: 2600, q: 2.4, a: 0.55, kind: 'pink' }); p.throat({ t: 0.10, d: 0.70, f: 240, to: 330, g: 0.035, a: 0.5, path: [[0, 'w'], [0.4, 'i']], breath: 0.9 }); p.tone({ t: 0.55, d: 1.6, f: 55, to: 38, g: 0.40, a: 0.04 }); },
    ghost_scream: (p, o) => { const k = o.soft ? 0.25 : 1; p.throat({ d: 1.35, f: 430, to: o.soft ? 300 : 610, g: 0.20*k, a: 0.10, path: [[0, 'i'], [0.18, 'a'], [0.9, 'e']], breath: 0.8, vib: [7.5, 0.05], curve: 'hold' }); if (!o.soft) p.throat({ t: 0.03, d: 1.25, f: 304, to: 402, g: 0.13, a: 0.12, path: [[0, 'e'], [0.3, 'a']], breath: 0.7, vib: [9.1, 0.07], curve: 'hold' }); p.noise({ d: 1.2, g: 0.10*k, f: 3100, to: 1500, q: 0.8, a: 0.10 }); p.tone({ d: 1.5, f: 70, to: 33, g: 0.5*k, a: 0.02 }); },
    ghost_vanish: (p) => { p.noise({ d: 1.0, g: 0.20, f: 420, to: 3800, q: 1.3, a: 0.80, kind: 'pink' }); p.noise({ t: 0.95, d: 1.1, g: 0.09, f: 2600, to: 300, q: 1, a: 0.02, kind: 'pink' }); p.tone({ t: 0.9, d: 1.2, f: 64, to: 30, g: 0.36, a: 0.02 }); }, ghost_whisper: (p) => { for (let k = 0; k < 7; k++) { const t = k*0.15 + Math.random()*0.05, v = pick(['i', 'E', 'o', 'e', 'u']); p.noise({ t, d: rand(0.10, 0.20), g: 0.15, f: VOWEL[v][1], q: 4, a: 0.03 }); p.noise({ t, d: 0.12, g: 0.09, f: VOWEL[v][0], q: 4, a: 0.03 }); } },
    ghost_sob: (p) => { const n = 2 + (Math.random()*3 | 0), f = rand(255, 300); for (let k = 0; k < n; k++) p.throat({ t: k*rand(0.26, 0.34), d: rand(0.16, 0.26), f: f*(1 - k*0.05), to: f*0.80, g: 0.045, a: 0.04, path: [[0, 'w'], [0.08, 'e']], breath: 1.1, vib: [6, 0.03] }); p.noise({ t: n*0.31 + 0.2, d: 0.8, g: 0.09, f: 1100, to: 2300, q: 1.6, a: 0.45, kind: 'pink' }); },
    sting: (p, o) => { const k = o.soft ? 0.18 : 1; p.tone({ d: 0.9, f: 92, to: 28, g: 0.95*k, a: 0.003 }); p.noise({ d: 0.35, g: 0.42*k, type: 'lowpass', f: 1700, a: 0.002 }); for (const f of [622, 659, 698, 740, 1319, 1397]) p.tone({ d: 1.5, f, to: f*1.035, g: 0.050*k, a: 0.012, type: 'sawtooth', vib: [6 + Math.random()*4, 0.012] }); p.noise({ d: 0.9, g: 0.12*k, f: 4200, to: 1400, q: 0.7, a: 0.004 }); },
    caught_dark: (p) => { p.tone({ d: 3.2, f: 46, to: 27, g: 0.70, a: 0.02 }); p.noise({ d: 2.6, g: 0.12, type: 'lowpass', f: 300, to: 70, kind: 'brown', a: 0.01 }); p.tone({ t: 0.1, d: 2.8, f: 3480, g: 0.010, a: 0.3 }); },
    // 추리 보드와 문서
    pin: (p) => { p.tone({ d: 0.06, f: 310, to: 170, g: 0.24, a: 0.001 }); p.noise({ d: 0.03, g: 0.20, f: 1900, q: 0.9, a: 0.001 }); }, thread: (p) => { p.noise({ d: 0.34, g: 0.10, f: 2400, to: 4300, q: 1.6, a: 0.16 }); for (const [f, g] of [[196, 0.15], [392.6, 0.07], [589, 0.035]]) p.tone({ t: 0.30, d: 1.1, f, g, a: 0.002, type: 'triangle' }); },
    thread_fall: (p) => { p.tone({ d: 0.18, f: 230, to: 120, g: 0.12, type: 'triangle' }); p.noise({ t: 0.12, d: 0.10, g: 0.08, f: 1500, to: 700, q: 0.7, a: 0.01 }); p.noise({ t: 0.27, d: 0.07, g: 0.05, f: 1200, q: 0.7, a: 0.01 }); }, thread_snap: (p) => { p.noise({ d: 0.03, g: 0.42, f: 3400, q: 0.7, a: 0.0006 }); p.tone({ d: 0.55, f: 340, to: 88, g: 0.22, a: 0.001, type: 'triangle', vib: [27, 0.05] }); p.tone({ t: 0.05, d: 2.2, f: 62, to: 44, g: 0.40, a: 0.05 }); },
    conclusion: (p) => { for (const [f, t, g] of [[73.4, 0, 0.26], [146.8, 0.02, 0.15], [220, 0.10, 0.10], [293.7, 0.22, 0.07], [349.2, 0.40, 0.055]]) p.tone({ t, d: 3.4, f, g, a: 0.05, type: 'triangle' }); p.noise({ d: 0.05, g: 0.12, f: 900, q: 1 }); },
    board_open: (p) => { p.noise({ d: 0.35, g: 0.12, f: 700, to: 1300, q: 0.7, a: 0.12, kind: 'pink' }); p.tone({ t: 0.26, d: 0.12, f: 128, to: 84, g: 0.26 }); }, board_close: (p) => { p.noise({ d: 0.26, g: 0.10, f: 1200, to: 600, q: 0.7, a: 0.05, kind: 'pink' }); p.tone({ t: 0.18, d: 0.10, f: 112, to: 76, g: 0.22 }); }, object_up: (p) => { cloth(p, 0, 0.26, 0.14); p.tone({ t: 0.02, d: 0.06, f: 240, to: 170, g: 0.10 }); },
    pen: (p) => { for (let k = 0; k < 7; k++) p.noise({ t: k*0.11*rand(0.85, 1.15), d: rand(0.05, 0.10), g: rand(0.08, 0.16), f: rand(2900, 4600), to: rand(2100, 3600), q: 1.8, a: 0.018 }); }, ui_start: (p) => { p.tone({ d: 2.6, f: 55, to: 49, g: 0.36, a: 0.9 }); p.tone({ d: 2.4, f: 82.4, to: 77, g: 0.18, a: 0.8, type: 'triangle' }); p.noise({ d: 1.8, g: 0.08, type: 'lowpass', f: 300, to: 900, kind: 'pink', a: 1.1 }); },
    cloth_fall: (p) => { cloth(p, 0, 0.75, 0.30); p.noise({ t: 0.62, d: 0.22, g: 0.22, type: 'lowpass', f: 480, a: 0.02, kind: 'pink' }); p.tone({ t: 0.64, d: 0.12, f: 84, to: 52, g: 0.22, a: 0.01 }); },
    // 불이 꺼지는 순간과 결말
    light_flicker: (p, o) => { for (const [t, d] of o.soft ? [[0, 0.5]] : [[0, 0.09], [0.16, 0.16], [0.40, 0.07], [0.52, 0.30]]) { p.tone({ t, d, f: 120, g: 0.09, a: 0.004, type: 'sawtooth', curve: 'hold' }); p.noise({ t, d, g: 0.07, f: 5200, q: 1.2, a: 0.003, curve: 'hold' }); click(p, t, 0.12, 3300); } },
    power_out: (p) => { p.tone({ d: 0.22, f: 74, to: 38, g: 0.75, a: 0.002 }); click(p, 0, 0.42, 900); p.tone({ t: 0.02, d: 1.7, f: 118, to: 31, g: 0.16, a: 0.01, type: 'sawtooth' }); p.noise({ t: 0.02, d: 1.4, g: 0.12, type: 'lowpass', f: 700, to: 90, kind: 'pink', a: 0.02 }); },
    seoyeon_appear: (p) => { p.noise({ d: 2.6, g: 0.10, f: 500, to: 1500, q: 0.9, a: 1.4, kind: 'pink' }); for (const [f, t] of [[220, 0.2], [261.6, 0.7], [329.6, 1.2]]) p.tone({ t, d: 4, f, g: 0.045, a: 1.3, vib: [4, 0.003], curve: 'hold' }); }, silence: (p) => { p.tone({ d: 2.6, f: 98, to: 92.5, g: 0.16, a: 0.9, curve: 'hold' }); p.tone({ d: 2.6, f: 103.8, to: 98, g: 0.08, a: 1.1, curve: 'hold' }); },
    dawn: (p) => { p.creak('door', { g: 0.18, rate: 0.7, low: 3000 }); p.noise({ t: 0.4, d: 8, g: 0.13, f: 420, to: 900, q: 0.4, a: 3, kind: 'pink', curve: 'hold' }); for (const [f, g] of [[146.8, 0.09], [220, 0.07], [293.7, 0.05], [370, 0.040]]) p.tone({ t: 0.8, d: 8, f, g, a: 3.2, type: 'triangle', curve: 'hold' }); for (let k = 0; k < 9; k++) { const t = 2.6 + k*0.55 + rand(0, 0.4), f = rand(2500, 3600); p.tone({ t, d: 0.09, f, to: f*1.22, g: 0.016, a: 0.02 }); p.tone({ t: t + 0.12, d: 0.11, f: f*1.15, to: f*0.9, g: 0.013, a: 0.02 }); } },
    ending_music: (p) => { // 느린 건반. 단조로 시작해 장조로 끝난다. 약 80초
      const note = (t, m, g, d = 4.2) => { const f = 440*Math.pow(2, (m - 69)/12); p.tone({ t, d, f, g, a: 0.012, type: 'triangle' }); p.tone({ t, d: d*0.6, f: f*2.001, g: g*0.28, a: 0.006 }); p.tone({ t, d: 0.3, f: f*4.01, g: g*0.10, a: 0.002 }); };
      const bars = [[50, 57, 65, 69], [46, 53, 62, 65], [41, 57, 60, 65], [48, 55, 60, 64], [50, 57, 62, 65], [46, 53, 62, 70], [43, 55, 58, 62], [45, 57, 61, 64], [50, 57, 66, 69], [47, 54, 62, 66], [43, 55, 59, 62], [45, 57, 61, 64], [50, 57, 62, 66]], tune = [77, 74, 72, 76, 74, 77, 70, 73, 78, 74, 71, 73, 74], L = 6;
      bars.forEach((b, k) => { const t = k*L + 0.2; note(t, b[0], 0.13, 6); note(t + 1.5, b[1], 0.075); note(t + 2.25, b[2], 0.070); note(t + 3, b[3], 0.075); note(t + 4.5, b[2], 0.055); note(t + (k % 2 ? 3.75 : 0), tune[k], 0.080, 5); if (k % 3 === 1) note(t + 5.25, tune[k] - 2, 0.045); for (const m of [b[0] + 12, b[2]]) p.tone({ t, d: L + 1.2, f: 440*Math.pow(2, (m - 69)/12), g: 0.022, a: 2.2, curve: 'hold' }); });
    },
  };
  for (const [name, id] of Object.entries({ water_drop: 'drip', paper_up: 'paper', paper_down: 'paper_put', tape_play: 'tape_on', tape_stop: 'tape_off', ui_click: 'ui_ok' })) SOUNDS[name] = SOUNDS[id]; // 다른 담당이 쓰는 이름
  const WET = { pin: 0.05, board_open: 0.1, board_close: 0.1, object_up: 0.05, pen: 0.05, thread: 0.15, conclusion: 0.5, ending_music: 0.7, dawn: 0.6, seoyeon_appear: 0.8, silence: 0.5, paper_up: 0.1, paper_down: 0.1, tape_play: 0.1, tape_stop: 0.1, ui_click: 0, ui_start: 0.4, water_drop: 0.7, step_tile: 0.5, step_wood: 0.25, heart: 0, breath: 0.02, breath_held: 0.02, omen: 0.15, ui_move: 0, ui_ok: 0, ui_bad: 0, ui_connect: 0, clue: 0.3, paper: 0.1, ghost_scream: 0.75, sting: 0.6, caught_dark: 0.4, ghost_vanish: 0.7, ghost_sob: 0.8, ghost_step: 0.6, drip: 0.7, house_creak: 0.8, house_thump: 0.8, pipe: 0.7 };
  // 소리끼리의 크기 맞춤. 오프라인으로 렌더링해 잰 값으로 정했다
  const LOUD = { flashlight_on: 2.6, flashlight_off: 2.8, door_latch: 3, clock_tick: 4.2, ui_move: 3.5, ui_ok: 1.6, breath: 1.7, breath_held: 1.7, ghost_whisper: 3.4, ghost_breath: 2.6, ghost_sob: 2.2, ghost_knob: 2, paper: 2.6, paper_put: 1.8, cloth: 2.6, bed_in: 2, bed_out: 2.6, wardrobe_out: 1.3, paper_up: 1.3, paper_down: 0.9, ui_click: 1.6, tape_play: 0.7, tape_stop: 0.7, thread: 0.6, thread_snap: 0.75, conclusion: 0.6, board_open: 0.5, board_close: 0.5, ui_start: 0.5, silence: 0.6, power_out: 0.8, ending_music: 0.8, tape_rewind: 1.6, glass: 1.6, step_tile_soft: 1.3, omen: 0.55, house_thump: 0.7, door_close: 0.85 };
  const PAGE = new Set(['clue', 'pin', 'thread', 'thread_fall', 'thread_snap', 'conclusion', 'board_open', 'board_close', 'object_up', 'pen', 'paper', 'paper_put', 'paper_up', 'paper_down', 'tape_on', 'tape_off', 'tape_play', 'tape_stop', 'tape_rewind', 'light_flicker', 'power_out', 'silence', 'dawn', 'seoyeon_appear', 'ending_music']); // 화면을 열어 둔 동안에도 또렷하게 들리는 소리
  const FLAT = new Set([...PAGE].filter((id) => !/^(paper|paper_put|tape_on|tape_off|tape_rewind|dawn|seoyeon_appear)$/.test(id)).concat(['heart', 'breath', 'breath_held', 'omen', 'caught_dark', 'clue', 'ui_move', 'ui_ok', 'ui_bad', 'ui_connect', 'ui_start', 'ui_click'])); // 자리가 없는 소리
  const wetOf = (id) => WET[id] ?? WET[id.replace(/_(run|soft)$/, '')] ?? 0.35;

  const idle = []; // 다 쓴 방향 노드. 만들기 무거운 것이라 다음 소리가 다시 쓴다
  function panner(pos, { ref = 1.1, roll = 1.25 } = {}) {
    const n = idle.pop() || ac.createPanner(); n.panningModel = spatial; n.distanceModel = 'inverse'; n.refDistance = ref; n.rolloffFactor = roll; n.maxDistance = 40; move(n, pos); return n;
  }
  function move(n, p, smooth = 0) { if (n.positionX) { const t = at(); for (const [k, v] of [['positionX', p.x], ['positionY', p.y], ['positionZ', p.z]]) if (smooth) n[k].setTargetAtTime(v, t, smooth); else n[k].value = v; } else n.setPosition(p.x, p.y, p.z); }

  let alive = 0;
  function play(id, { position = null, volume = 1, muffle = 0, when = 0, ...o } = {}) {
    const make = SOUNDS[id]; if (!make || alive > 44) return null;
    const t0 = at() + 0.005 + when, out = gain(volume*(LOUD[id] || 1)*(1 - 0.45*muffle)), low = muffle > 0.01 ? filter('lowpass', lerp(9000, 520, Math.sqrt(muffle)), 0.5) : null, tail = low || out; if (low) out.connect(low);
    const flat = !position || FLAT.has(id), pan = flat ? null : panner(position), bus = id.startsWith('ui_') || PAGE.has(id) ? ui : world; if (pan) { tail.connect(pan); pan.connect(bus); } else tail.connect(bus);
    const wet = wetOf(id); let w = null; if (wet) { w = gain(wet*(pan ? clamp(1.5/(1 + (o.distance ?? 1)*0.35), 0.25, 1.2) : 1), send); tail.connect(w); }
    const p = brush(out, t0); make(p, o); alive++;
    // 끝나면 이어 둔 것을 푼다
    const clock = ac.createConstantSource(), mute = gain(0, master); clock.connect(mute); clock.start(t0); clock.stop(t0 + p.end + 0.05); clock.onended = () => { alive--; for (const n of [out, low, pan, w, clock, mute]) n?.disconnect(); if (pan && idle.length < 24) idle.push(pan); };
    return { end: p.end, stop(fade = 0.1) { const t = at(); out.gain.cancelScheduledValues(t); out.gain.setTargetAtTime(0, t, fade/3); } };
  }

  /* 계속 이어지는 소리. 처음에는 0 이고 level(값) 로 키운다 */
  function bed(build, { position = null, wet = 0, ref = 1.1, roll = 1.4 } = {}) {
    const out = gain(0), low = filter('lowpass', Math.min(16000, ac.sampleRate*0.45), 0.5); out.connect(low); const pan = position ? panner(position, { ref, roll }) : null; if (pan) { low.connect(pan); pan.connect(world); } else low.connect(world); const w = wet ? gain(wet, send) : null; if (w) low.connect(w); const src = build(out); let last = 0;
    return { out, pan, get value() { return last; }, level(v, t = 0.4) { if (Math.abs(v - last) < 0.0005) return; last = v; out.gain.setTargetAtTime(v, at(), t); }, muffle(m, t = 0.15) { low.frequency.setTargetAtTime(lerp(Math.min(16000, ac.sampleRate*0.45), 420, Math.sqrt(clamp(m))), at(), t); }, moveTo(p) { if (pan) move(pan, p, 0.05); }, ...src, dispose() { src.stop?.forEach((s) => { try { s.stop(); } catch { /* 이미 멈춤 */ } }); for (const n of [out, low, pan, w]) n?.disconnect(); } };
  }
  const loopNoise = (to, kind, type, f, q, g) => { const b = ac.createBufferSource(), k = filter(type, f, q), v = gain(g, to); b.buffer = noiseOf(kind); b.loop = true; b.connect(k); k.connect(v); b.start(0, Math.random()*4); return { src: b, filter: k, gain: v }; };
  const osc = (to, type, f, g) => { const o = ac.createOscillator(), v = gain(g, to); o.type = type; o.frequency.value = f; o.connect(v); o.start(); return { src: o, gain: v, freq: o.frequency }; };
  const lfo = (param, f, depth) => { const o = ac.createOscillator(), v = gain(depth, param); o.frequency.value = f; o.connect(v); o.start(); return o; };
  const BEDS = {
    tone: (o) => { const a = loopNoise(o, 'brown', 'lowpass', 130, 0.5, 0.9), b = loopNoise(o, 'pink', 'bandpass', 420, 0.4, 0.10); return { stop: [a.src, b.src, lfo(a.gain.gain, 0.07, 0.25)] }; },
    wind: (o) => { const a = loopNoise(o, 'pink', 'bandpass', 330, 3.2, 0.9), b = loopNoise(o, 'pink', 'bandpass', 760, 7, 0.30); return { stop: [a.src, b.src, lfo(a.filter.frequency, 0.061, 130), lfo(b.filter.frequency, 0.043, 240), lfo(a.gain.gain, 0.097, 0.42), lfo(b.gain.gain, 0.071, 0.22)] }; },
    fridge: (o) => { const a = osc(o, 'sine', 59.6, 0.30), b = osc(o, 'triangle', 119.4, 0.12), c = osc(o, 'sawtooth', 59.6, 0.014), d = loopNoise(o, 'brown', 'lowpass', 340, 0.6, 0.20); return { stop: [a.src, b.src, c.src, d.src, lfo(b.gain.gain, 0.9, 0.03)] }; },
    lamp: (o) => { const a = osc(o, 'sawtooth', 120, 0.020), h = filter('bandpass', 1900, 1.2, o), b = osc(h, 'sawtooth', 120, 0.10); return { stop: [a.src, b.src, lfo(b.gain.gain, 0.37, 0.04)] }; },
    dread: (o) => { const a = osc(o, 'sine', 38.5, 0.50), b = osc(o, 'sine', 41.1, 0.40), c = loopNoise(o, 'brown', 'lowpass', 160, 0.8, 0.45), k = filter('bandpass', 610, 5, o), d = osc(k, 'sawtooth', 155.6, 0.10), e = osc(k, 'sawtooth', 164.8, 0.08); return { stop: [a.src, b.src, c.src, d.src, e.src, lfo(k.frequency, 0.11, 170), lfo(d.freq, 0.31, 1.6)] }; },
    chase: (o) => { const k = filter('lowpass', 1500, 0.9, o), s = [466.2, 493.9, 523.3, 554.4, 932].map((f) => osc(k, 'sawtooth', f, 0.050)), v = s.map((q, n) => lfo(q.freq, 5.1 + n*0.7, 7)), t = gain(0.6, o), n = loopNoise(t, 'brown', 'lowpass', 110, 0.8, 1), sw = lfo(t.gain, 2.3, 0.55); return { stop: [...s.map((q) => q.src), ...v, n.src, sw, lfo(k.frequency, 0.23, 600)] }; },
    presence: (o) => { const a = loopNoise(o, 'pink', 'bandpass', 900, 3.5, 0.5), b = loopNoise(o, 'pink', 'bandpass', 2300, 5, 0.28), c = osc(o, 'sine', 73, 0.20); return { stop: [a.src, b.src, c.src, lfo(a.gain.gain, 0.43, 0.45), lfo(b.gain.gain, 1.7, 0.22), lfo(a.filter.frequency, 0.6, 320)] }; },
    hiss: (o) => { const a = loopNoise(o, 'white', 'bandpass', 5200, 0.4, 0.10), b = osc(o, 'sine', 50, 0.05), c = loopNoise(o, 'pink', 'bandpass', 1400, 0.5, 0.06); return { stop: [a.src, b.src, c.src, lfo(a.gain.gain, 1.9, 0.018)] }; },
  };

  /* 자막의 웅얼거림. 글자의 모음과 자음을 따라 울림만 바꾸고 높은 소리를 깎아, 말투는 들리지만 뜻은 들리지 않는다 */
  let talk = null;
  function hush(fade = 0.08) { if (!talk) return; const q = talk, t = at(); talk = null; q.out.gain.cancelScheduledValues(t); q.out.gain.setTargetAtTime(0, t, fade/3); q.src.forEach((s) => { try { s.stop(t + fade + 0.1); } catch { /* 이미 끝남 */ } }); }
  function mumble(text, v, { duration = 0 } = {}) {
    hush(); const units = syllables(text); if (!units.length) return 0; const total = units.reduce((a, u) => a + u.len, 0), pace = duration ? clamp((duration*0.92)/total, 0.07, 0.26) : v.pace, t0 = at() + 0.06;
    const out = gain(v.gain, voice), end = filter('lowpass', v.bright, 0.7, out), body = gain(1); let tail = body; const src = [];
    if (v.mod) { const ring = gain(1 - v.mod, end), m = osc(ring.gain, 'sine', v.ring, v.mod); src.push(m.src); const shaper = ac.createWaveShaper(); shaper.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i/128 - 1)*2.6)); shaper.connect(ring); tail.connect(shaper); } else tail.connect(end); tail = end;
    const wet = gain(v.wet, send); out.connect(wet);
    const glottis = ac.createOscillator(), air = ac.createBufferSource(), g = gain(0), h = gain(0), form = [0, 1, 2].map((k) => { const b = filter('bandpass', 500, [5, 8, 9][k]), a = gain([1, 0.55, 0.22][k], body); b.connect(a); g.connect(b); h.connect(b); return b; }); void tail;
    glottis.type = 'sawtooth'; air.buffer = noiseOf('pink'); air.loop = true; glottis.connect(g); air.connect(h); const spit = gain(0), spitF = filter('bandpass', 2600, 0.8, spit); air.connect(spitF); spit.connect(end);
    let t = t0, i = 0; const f = v.pitch; glottis.frequency.setValueAtTime(f, t0); g.gain.setValueAtTime(0, t0); h.gain.setValueAtTime(0, t0); spit.gain.setValueAtTime(0, t0);
    for (const u of units) {
      const d = u.len*pace*rand(0.88, 1.12); if (u.rest) { g.gain.setTargetAtTime(0, t, 0.03); h.gain.setTargetAtTime(0, t, 0.05); t += d; i = 0; continue; }
      const on = t + (u.burst ? Math.min(0.045, d*0.35) : 0), fall = 1 + 0.10*Math.exp(-i*0.35) - 0.012*i, lift = u.last === '?' ? 1.22 : u.last ? 0.86 : 1; i++;
      if (u.burst) { spit.gain.setTargetAtTime(0.16*v.air, t, 0.006); spit.gain.setTargetAtTime(0, on, 0.012); g.gain.setTargetAtTime(0.02, t, 0.010); }
      glottis.frequency.setTargetAtTime(f*clamp(fall, 0.84, 1.2)*lift*rand(1 - v.wander, 1 + v.wander), on, 0.05); const w = VOWEL[u.vowel]; form.forEach((b, k) => b.frequency.setTargetAtTime(w[k]*v.size, on, 0.022));
      g.gain.setTargetAtTime(0.34*rand(0.8, 1.1), on, 0.016); h.gain.setTargetAtTime(0.5*v.air, on, 0.02); g.gain.setTargetAtTime(u.nasal ? 0.16 : 0.09, t + d*0.72, 0.025); t += d;
    }
    g.gain.setTargetAtTime(0, t, 0.05); h.gain.setTargetAtTime(0, t, 0.08); glottis.start(t0); air.start(t0); src.push(glottis, air); src.forEach((s) => s.stop(t + 0.6)); const me = talk = { out, src }; glottis.onended = () => { for (const n of [out, wet, end, body]) n.disconnect(); if (talk === me) talk = null; }; return t - t0;
  }

  return {
    ac, master, world, voice, ui, veil, limiter, rooms, SOUNDS, BEDS, play, bed: (id, o) => bed(BEDS[id], o), mumble, hush, get alive() { return alive; },
    space(id) { for (const [k, g] of Object.entries(rooms)) g.gain.setTargetAtTime(k === id ? 1 : 0, at(), 0.25); },
    listen(p, f) {
      const l = ac.listener; if (l.positionX) { const t = at(); for (const [k, v] of [['positionX', p.x], ['positionY', p.y], ['positionZ', p.z], ['forwardX', f.x], ['forwardY', f.y], ['forwardZ', f.z], ['upX', 0], ['upY', 1], ['upZ', 0]]) l[k].setTargetAtTime(v, t, 0.02); } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
    },
  };
}

/* ------------------------------------------------------------------ 말투 */

const VOWEL = { a: [780, 1220, 2550], E: [520, 1780, 2520], e: [600, 960, 2600], o: [420, 760, 2500], u: [340, 720, 2400], w: [350, 1320, 2380], i: [290, 2150, 2900] };
const JUNG = ['a', 'E', 'a', 'E', 'e', 'E', 'e', 'E', 'o', 'a', 'E', 'E', 'o', 'u', 'e', 'E', 'i', 'u', 'w', 'w', 'i'], BURST = new Set([9, 10, 12, 13, 14, 15, 16, 17, 18]), NASAL = new Set([1, 4, 16, 21]); // ㄱ 받침부터 센 번호: ㄴ 4, ㅁ 16, ㅇ 21
export function syllables(text) {
  const out = []; for (const ch of String(text).replace(/\([^)]*\)|\[[^\]]*\]/g, ' ')) {
    const c = ch.charCodeAt(0) - 0xac00; if (c >= 0 && c < 11172) { const cho = Math.floor(c/588), jung = Math.floor((c % 588)/28), jong = c % 28; out.push({ len: 1 + (jong ? 0.18 : 0), vowel: JUNG[jung], burst: BURST.has(cho), nasal: NASAL.has(jong) }); }
    else if (/[a-z0-9]/i.test(ch)) out.push({ len: 0.9, vowel: pick(['a', 'E', 'o', 'i']), burst: Math.random() < 0.4, nasal: false });
    else if (/[.!?…,~\n]/.test(ch)) { const p = out[out.length - 1]; if (p && !p.rest) p.last = ch; if (p) out.push({ rest: true, len: ch === ',' ? 1.6 : ch === '…' ? 3.2 : 2.6 }); } else if (ch === ' ' && out.length && !out[out.length - 1].rest) out.push({ rest: true, len: 0.35 });
  }
  while (out.length && out[out.length - 1].rest) out.pop(); return out.slice(0, 140);
}
// 이름마다 다른 목소리. 목격자의 목소리는 기계로 바꾼 것처럼 들리게 해서 누구인지 짐작할 수 없게 한다
export const VOICES = {
  '익명의 목격자': { pitch: 82, size: 0.86, bright: 1500, air: 0.5, wander: 0.02, pace: 0.150, gain: 0.62, wet: 0.05, mod: 0.55, ring: 43 }, 나: { pitch: 124, size: 1, bright: 1700, air: 0.8, wander: 0.045, pace: 0.128, gain: 0.44, wet: 0.10 }, 서연: { pitch: 212, size: 1.14, bright: 2100, air: 1.6, wander: 0.05, pace: 0.150, gain: 0.40, wet: 0.55 }, 조사관: { pitch: 104, size: 0.95, bright: 1650, air: 0.5, wander: 0.03, pace: 0.118, gain: 0.44, wet: 0.08 }, 도현: { pitch: 116, size: 1.02, bright: 1800, air: 0.6, wander: 0.06, pace: 0.120, gain: 0.42, wet: 0.30 },
};
// 문서 담당이 테이프의 대사마다 보내는 이름. 변조가 걷히면 '나'의 목소리가 된다
const TAPE = { voice_officer: VOICES.조사관, voice_distorted: VOICES['익명의 목격자'], voice_clearing: { ...VOICES['익명의 목격자'], pitch: 101, size: 0.93, mod: 0.25, wander: 0.04 }, voice_clear: { ...VOICES.나, bright: 1500, wet: 0.05 }, voice_seoyeon: VOICES.서연 };
const OTHER = { pitch: 138, size: 1.02, bright: 1600, air: 0.7, wander: 0.04, pace: 0.130, gain: 0.42, wet: 0.12 };
export const voiceOf = (speaker = '') => { const s = String(speaker).trim(); if (!s) return null; if (VOICES[s]) return VOICES[s]; const k = Object.keys(VOICES).find((n) => n.length > 1 && s.includes(n)); if (k) return VOICES[k]; if (/목격자|증언|테이프|녹음/.test(s)) return VOICES['익명의 목격자']; return OTHER; };

/* ------------------------------------------------------------------ 게임과 잇기 */

// 방마다 [울림, 바탕, 바람, 전등]
const ROOMS = { living: ['room', 0.17, 0.035, 0], kitchen: ['room', 0.15, 0.02, 0], hall: ['hall', 0.20, 0.10, 0], entry: ['hall', 0.18, 0.13, 0], jihun: ['room', 0.13, 0.05, 0], dohyun: ['room', 0.16, 0.05, 0], seoyeon: ['room', 0.13, 0.06, 0], bath: ['tile', 0.13, 0.015, 0], board: ['room', 0.18, 0, 0.55] };
// 소리가 나는 자리의 기본값. 방 담당이 engine.audio.place(이름, 좌표) 로 실제 물건에 맞출 수 있다
const PLACES = { clock: [3.0, 1.75, -5.4], fridge: [-3.05, 0.9, -3.7], drip_kitchen: [-3.05, 0.95, -2.0], drip_bath: [5.9, 0.85, -7.3] };

export function createSystem(ctx, engine) {
  const { events, state } = ctx, P = state.player, eye = new THREE.Vector3(), v = new THREE.Vector3(), places = Object.fromEntries(Object.entries(PLACES).map(([k, p]) => [k, new THREE.Vector3(...p)]));
  let ac = null, S = null, beds = null, failed = false, fear = 0, beat = 1, sync = 0, clock = 0, tick = 1, tock = false, drips = { drip_kitchen: 2, drip_bath: 1 }, house = 12, sob = 4, loop = 1, muffled = {}, quietUntil = 0, uiWas = false, waiting = [], say = null, hushAt = -9, hiss = null, music = null, real = {};
  const doc = typeof document === 'undefined' ? null : document;

  function start() { // 브라우저는 처음 누른 뒤에만 소리를 허락한다
    if (failed) return false; if (S) { if (ac.state !== 'running' && !doc?.hidden) ac.resume().catch(() => {}); return true; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) { failed = true; return false; }
    try { ac = new AC({ latencyHint: 'interactive' }); const low = engine.quality === 'low'; S = createSynth(ac, { spatial: low ? 'equalpower' : 'HRTF', reverbs: true }); S.master.gain.value = 0; } catch (err) { console.warn('[audio] 소리를 켤 수 없습니다', err); failed = true; return false; }
    beds = { tone: S.bed('tone'), wind: S.bed('wind'), dread: S.bed('dread'), chase: S.bed('chase'), lamp: S.bed('lamp'), fridge: S.bed('fridge', { position: places.fridge, wet: 0.1, ref: 0.9, roll: 1.8 }), presence: S.bed('presence', { position: new THREE.Vector3(3.3, 1.3, -13), wet: 0.35, ref: 0.8, roll: 1.7 }) };
    ac.resume?.().catch(() => {}); for (const w of waiting) handle(w); waiting = []; return true;
  }
  const wake = () => start(), gestures = ['pointerdown', 'keydown', 'touchend']; gestures.forEach((g) => globalThis.addEventListener?.(g, wake, { passive: true, capture: true })); const onHide = () => { if (!S) return; if (doc.hidden) ac.suspend().catch(() => {}); else ac.resume().catch(() => {}); }; doc?.addEventListener('visibilitychange', onHide);

  // 벽과 닫힌 문 너머의 소리는 작고 먹먹하게
  function blocked(p) { eye.copy(P.eye); const d = eye.distanceTo(p); if (d < 0.6) return 0; if (engine.lineOfSight(eye, v.copy(p))) return 0; const same = engine.roomAt(p.x, p.z) === P.room; return same ? 0.25 : 0.72; }
  function handle(e) {
    const { id, position, volume = 1, ...o } = e, now = ac.currentTime; if (TAPE[id]) { say = { voice: TAPE[id], at: now, alone: id === 'voice_seoyeon' }; return; } if (id === 'silence') hushAt = now;
    if (id === 'tape_play') { hiss?.(); hiss = api.loop('hiss', { level: 0.10 }); } if (id === 'tape_stop') endTape(); if (id === 'ending_music' || id === 'ui_start') music?.stop(1.5);
    if (id === 'water_drop' && position) { const k = position.x < 0 ? 'drip_kitchen' : 'drip_bath'; places[k].copy(position); real[k] = true; } // 방에 진짜 물방울이 있으면 위치와 박자를 그쪽에 맡긴다
    if (!S.SOUNDS[id]) return; let muffle = 0, distance = 1; if (position) { distance = P.eye.distanceTo(position); if (distance > 26) return; muffle = id.startsWith('step_') ? 0 : blocked(position); } const made = S.play(id, { position, volume, muffle, distance, soft: !!state.settings.reduceScares, ...o });
    if (id === 'ending_music') music = made;
  }
  const endTape = () => { hiss?.(); hiss = null; };
  const near = (id, k = 1) => { const p = places[id]; return P.eye.distanceTo(p) < 11 ? S.play(id.startsWith('drip') ? 'drip' : id, { position: p, volume: k, muffle: muffled[id] || 0, distance: P.eye.distanceTo(p) }) : null; };

  const stops = [
    events.on('sound:play', (e) => { if (!e?.id) return; if (S) handle(e); else if (waiting.length < 3 && /tape|door|flash/.test(e.id)) waiting = [e]; }),
    events.on('subtitle', ({ speaker, text, duration } = {}) => { if (!S) return; const w = (text && say?.voice) || voiceOf(speaker); say = null; if (!text || !w) { S.hush(); return; } S.mumble(text, w, { duration }); }),
    events.on('clue:found', () => S && handle({ id: 'clue' })), events.on('ending:start', () => { quietUntil = clock + 1e9; }), events.on('ui:close', endTape),
  ];

  function frame(dt) {
    clock += dt; const set = state.settings, g = engine.ghost, open = state.uiOpen, [space, tone, wind, lamp] = ROOMS[P.room] || ROOMS.hall, active = g && g.opacity > 0.15, now = ac.currentTime;
    S.master.gain.setTargetAtTime(Math.pow(clamp(set.volume ?? 1, 0, 1.5), 1.6)*0.95, now, 0.08); S.listen(P.eye, P.forward); S.space(space);
    if (open !== uiWas) { uiWas = open; S.world.gain.setTargetAtTime(open ? 0.38 : 1, now, 0.15); } S.veil.frequency.setTargetAtTime(open ? 900 : P.hidden ? 2300 : 19000, now, 0.18);
    if ((sync -= dt) <= 0) { sync = 0.22; for (const k of Object.keys(places)) muffled[k] = blocked(places[k]); beds.fridge.muffle(muffled.fridge); if (active) beds.presence.muffle(blocked(v.copy(g.position).setY(1.3).clone())); }
    if (say && now - say.at > 0.08) { const alone = say.alone; say = null; if (alone && now - hushAt > 1.2) S.mumble('그날 밤을 아직 기억해. 나는', VOICES.서연); else if (alone) S.play('breath', { volume: 0.5 }); } // 자막 없이 이름만 온 서연의 말
    // 바탕
    const calm = clock < quietUntil ? 0.5 : 1; beds.tone.level(0.6*tone*calm*(1 + 0.06*loop), 0.6); beds.wind.level(wind*calm*(0.7 + 0.12*loop), 0.8); beds.lamp.level(lamp*0.16, 0.3); beds.fridge.level(P.eye.distanceTo(places.fridge) < 9 ? 0.34*(1 - 0.5*muffled.fridge) : 0, 0.4); if (open) return;
    // 두려움: 귀신의 거리와 상태. 심장박동과 낮은 울림이 따라간다
    let want = 0; if (g) { const d = clamp(1 - (g.distance - 1.2)/8); want = Math.max(g.omen*0.35, active ? ({ chase: 0.62 + 0.38*d, search: 0.35 + 0.45*d, suspect: 0.35 + 0.3*d, wander: 0.10 + 0.45*d*d })[g.state] ?? 0.25*d : 0); if (engine.scares?.caught) want = 0; if (loop === 5) want *= 0.35; }
    fear += (want - fear)*(1 - Math.exp(-dt*(want > fear ? 1.8 : 0.35))); beds.dread.level(0.30*Math.pow(fear, 1.4), 0.5); const chasing = active && g.state === 'chase' && loop !== 5 && !engine.scares?.caught; beds.chase.level(chasing ? (set.reduceScares ? 0.10 : 0.26)*(0.55 + 0.45*fear) : 0, chasing ? 0.35 : 0.9);
    if (active) beds.presence.moveTo(v.copy(g.position).setY(1.3)); beds.presence.level(active && g.state !== 'vanish' ? 0.20*g.opacity : 0, 0.3);
    if (fear > 0.16) { if ((beat -= dt) <= 0) { const bpm = lerp(66, 142, fear); beat = 60/bpm; S.play('heart', { level: clamp((fear - 0.12)*1.05, 0, 0.85)*(P.hidden ? 1.15 : 1), gap: Math.min(0.26, beat*0.36) }); } } else beat = Math.min(beat, 0.3);
    // 멈춘 시계: 초침이 제자리에서 떨기만 한다. 마지막 회차에는 여러 개가 어긋나서 울린다
    if ((tick -= dt) <= 0) { tick += 1; if (tick < 0) tick = 1; tock = !tock; if (P.eye.distanceTo(places.clock) < 11) { const at = { position: places.clock, muffle: muffled.clock || 0, distance: P.eye.distanceTo(places.clock) }; S.play('clock_tick', { ...at, volume: 0.55, tock }); if (loop > 1) S.play('clock_tick', { ...at, volume: 0.22, tock: true, when: 0.11 }); if (loop === 5 && P.room === 'living') for (let k = 0; k < 4; k++) S.play('clock_tick', { position: v.set(rand(0.4, 5.6), rand(1.2, 2.1), rand(-5, -0.4)).clone(), volume: 0.30, tock: k % 2 > 0, when: rand(0.05, 0.9) }); } }
    for (const k of ['drip_kitchen', 'drip_bath']) if (!real[k] && (drips[k] -= dt) <= 0) { drips[k] = k === 'drip_bath' ? rand(1.3, 2.6) : rand(2.4, 5.5); if (near(k, k === 'drip_bath' ? 0.75 : 0.6) && Math.random() < 0.25) S.play('drip', { position: places[k], volume: 0.3, when: 0.22, pitch: 1.3, muffle: muffled[k] || 0 }); }
    if ((house -= dt) <= 0) { house = rand(9, 26)/(1 + 0.12*loop); const a = Math.random()*6.28, r = rand(3.5, 7); S.play(P.room === 'hall' ? pick(['pipe', 'house_creak', 'house_thump']) : pick(['house_creak', 'house_creak', 'house_thump', 'pipe']), { position: v.set(P.eye.x + Math.sin(a)*r, 2.6, P.eye.z + Math.cos(a)*r).clone(), volume: rand(0.25, 0.55), muffle: 0.6, distance: r }); }
    if (loop === 5 && active && (sob -= dt) <= 0) { sob = rand(3.5, 7); S.play('ghost_sob', { position: v.copy(g.position).setY(1.4).clone(), volume: 1.1, distance: g.distance, muffle: blocked(v.clone()) }); }
  }

  const api = {
    start, get context() { return ac; }, get synth() { return S; }, get ready() { return !!S && ac.state === 'running'; }, get fear() { return fear; }, places,
    play: (id, position, options = {}) => events.emit('sound:play', { id, position, ...options }),
    place(name, p) { if (places[name]) { places[name].copy(p); if (name === 'fridge') beds?.fridge.moveTo(places.fridge); } }, // 시계, 냉장고, 물방울의 실제 자리
    // 이어지는 소리(테이프의 잡음 등). 돌려준 함수를 부르면 멈춘다: const stop = engine.audio.loop('hiss', { level: 0.3 })
    loop(id, { position = null, level = 0.3 } = {}) { if (!start() || !S.BEDS[id]) return () => {}; const b = S.bed(id, { position, wet: 0.05 }); b.level(level, 0.15); return () => { b.level(0, 0.1); setTimeout(() => b.dispose(), 600); }; },
    dispose() { stops.forEach((f) => f()); gestures.forEach((n) => globalThis.removeEventListener?.(n, wake, { capture: true })); doc?.removeEventListener('visibilitychange', onHide); if (beds) Object.values(beds).forEach((b) => b.dispose()); ac?.close?.().catch(() => {}); S = ac = null; if (engine.audio === api) engine.audio = null; },
  };
  engine.audio = api;
  // 방 모듈의 soundPlaces 에 적힌 실제 물건의 자리로 맞춘다. 회차마다 달라지면 함수로 적는다
  const placeAll = (n) => { for (const r of engine.rooms.values()) for (const [k, p] of Object.entries((typeof r.soundPlaces === 'function' ? r.soundPlaces(n) : r.soundPlaces) ?? {})) api.place(k, p); };
  if (globalThis.navigator?.userActivation?.hasBeenActive) start();
  return { id: 'audio', update(dt) { if (S && ac.state === 'running') frame(dt); }, setLoop(n) { loop = n; placeAll(n); fear = 0; house = 12; quietUntil = 0; if (S) { S.hush(); endTape(); music?.stop(1); music = null; } }, dispose: api.dispose };
}
