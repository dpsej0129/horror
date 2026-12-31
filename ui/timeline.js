// 4회차: 기억 장면 네 장을 시간 순서로 줄에 거는 화면. 틀리면 이유를 알려 주고 그대로 다시 할 수 있다.
import { kit } from './kit.js';
import { getStage, canvas2d } from './stage.js';
import { getModels, HAND } from './models.js';
import { MEMORIES, MEMORY_START, judgeOrder } from '../story/clues.js';

const CSS = `
.s5-time{background:radial-gradient(100% 80% at 50% 12%,#4a3a26,#1b130b 58%,#0c0805)}
.s5-time .top{position:absolute;left:0;right:0;top:calc(20px + env(safe-area-inset-top));text-align:center;padding:0 90px}
.s5-time h2{font:600 24px/1.4 var(--serif);color:var(--lamp)}
.s5-time .top p{color:#b5a788}
.s5-time svg{position:absolute;left:0;right:0;top:22%;width:100%;height:60px;overflow:visible}
.s5-time ol{position:absolute;left:0;right:0;top:calc(22% + 22px);display:flex;justify-content:center;gap:clamp(10px,2.4vw,34px);padding:0 24px;margin:0;list-style:none}
.s5-time li{width:min(236px,21vw);flex:none;transform-origin:50% 0;transform:rotate(var(--r));transition:transform .25s;position:relative;touch-action:none}
.s5-time li.held{z-index:5;transition:none;filter:drop-shadow(0 24px 18px rgba(0,0,0,.6))}
.s5-time .pic{display:block;width:100%;background:#cfc4ab;padding:7% 7% 5%;box-shadow:0 2px 2px rgba(0,0,0,.45),0 16px 30px rgba(0,0,0,.55);cursor:grab;color:#2b2014}
.s5-time .pic canvas{width:100%;display:block;pointer-events:none}
.s5-time .pic b{display:block;font:clamp(17px,1.75vw,25px)/1.2 var(--hand);text-align:center;padding-top:7%}
.s5-time .pic[aria-pressed=true]{outline:3px solid var(--thread);outline-offset:3px}
.s5-time .pin{position:absolute;left:50%;top:-9px;width:16px;height:16px;margin-left:-8px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#d56a52,#7a1f14 70%);box-shadow:0 3px 5px rgba(0,0,0,.6);z-index:2}
.s5-time li p{margin-top:12px;font-size:14px;line-height:1.55;color:#cfc3a6;text-align:center}
.s5-time .bot{position:absolute;left:0;right:0;bottom:0;padding:20px 28px calc(22px + env(safe-area-inset-bottom));display:flex;justify-content:space-between;align-items:center;gap:24px;background:linear-gradient(transparent,rgba(7,5,3,.9) 40%)}
.s5-time .bot p{max-width:640px;font-size:16px}.s5-time .bot p.no{color:#e8a592}.s5-time .bot p.ok{color:#f3e3b6}
.s5-time .acts{display:flex;gap:10px;flex:none}
@media (max-height:520px){.s5-time .top{top:8px}.s5-time h2{font-size:17px}.s5-time .top p{display:none}.s5-time svg{top:13%}.s5-time ol{top:calc(13% + 22px)}.s5-time li{width:min(150px,19vw)}.s5-time li p{font-size:11px;margin-top:5px;line-height:1.4}.s5-time .bot{padding:8px 20px 10px}.s5-time .bot p{font-size:13px}}
@media (max-width:640px) and (min-height:521px){.s5-time ol{flex-wrap:wrap;gap:22px 16px;top:20%}.s5-time svg{display:none}.s5-time li{width:40vw}.s5-time .bot{flex-direction:column;align-items:stretch}}
`;

export function createSystem(ctx, engine) {
  const K = kit(ctx, engine), { el } = K; K.css('time', CSS);
  let L = null, order = [...MEMORY_START], held = null, then = null, list, line, tries = 0, done = false; const items = new Map();

  function build() {
    L = K.layer('s5-time', { id: 'timeline', label: '기억 장면 순서', esc: () => close(), onKey });
    const top = el('div', 'top'); top.append(el('h2', '', '무엇이 먼저였을까'), el('p', '', '장면을 끌어서 옮기거나, 두 장을 차례로 골라 자리를 바꾼다. 왼쪽이 먼저다.'));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 1000 60'); svg.setAttribute('preserveAspectRatio', 'none'); svg.innerHTML = '<path d="M-10 8 Q250 34 500 24 T1010 10" fill="none" stroke="#000" stroke-opacity=".45" stroke-width="5" vector-effect="non-scaling-stroke" transform="translate(0 5)"/><path d="M-10 8 Q250 34 500 24 T1010 10" fill="none" stroke="#a52d20" stroke-width="3.5" vector-effect="non-scaling-stroke"/>';
    list = el('ol'); const bot = el('div', 'bot'); line = el('p', '', '', { 'aria-live': 'polite' }); const acts = el('div', 'acts'); acts.append(K.button('돌아가기', () => close(), 'btn'), K.button('이 순서가 맞다', check, 'btn main')); bot.append(line, acts);
    L.node.append(top, svg, list, bot);
    const pics = picture();
    MEMORIES.forEach((m, k) => {
      const li = el('li'); li.style.setProperty('--r', `${[-1.6, 1.2, -0.7, 1.8][k]}deg`); const b = el('button', 'pic', null, { type: 'button', 'aria-pressed': 'false' }); b.append(pics[m.id], el('b', '', m.title)); li.append(el('i', 'pin'), b, el('p', '', m.text)); items.set(m.id, { li, b }); drag(m.id, li, b);
    });
  }

  function arrange() { list.append(...order.map((id) => items.get(id).li)); order.forEach((id, k) => items.get(id).b.setAttribute('aria-label', `${k + 1}번째, ${MEMORIES.find((m) => m.id === id).title}`)); }
  function swap(a, b) { const i = order.indexOf(a), j = order.indexOf(b); if (i < 0 || j < 0 || i === j) return; const before = order.map((id) => items.get(id).li.getBoundingClientRect().left); [order[i], order[j]] = [order[j], order[i]]; const old = [a, b].map((id) => before[id === a ? i : j]); arrange(); K.sound('paper_up'); [a, b].forEach((id, k) => { const li = items.get(id).li; if (li.classList.contains('held')) return; const dx = old[k] - li.getBoundingClientRect().left; li.animate?.([{ transform: `translateX(${dx}px) rotate(var(--r))` }, { transform: 'rotate(var(--r))' }], { duration: 260, easing: 'ease-out' }); }); }
  function press(id) { if (done) return; if (!held) { held = id; items.get(id).b.setAttribute('aria-pressed', 'true'); return; } const a = held; held = null; items.forEach((n) => n.b.setAttribute('aria-pressed', 'false')); if (a !== id) { swap(a, id); items.get(a).b.focus({ preventScroll: true }); say(''); } }
  function drag(id, li, b) {
    let from = null, moved = false;
    b.addEventListener('pointerdown', (e) => { if (done) return; from = { x: e.clientX, y: e.clientY }; moved = false; b.setPointerCapture(e.pointerId); });
    b.addEventListener('pointermove', (e) => { if (!from) return; const dx = e.clientX - from.x, dy = e.clientY - from.y; if (!moved && Math.hypot(dx, dy) < 8) return; moved = true; li.classList.add('held'); li.style.transform = `translate(${dx}px,${dy*0.35}px) rotate(0deg)`; });
    const up = (e) => { if (!from) return; from = null; if (!moved) return; li.classList.remove('held'); li.style.transform = ''; if (e.type !== 'pointerup') return; const to = order.find((o) => { if (o === id) return false; const r = items.get(o).li.getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top - 30 && e.clientY < r.bottom; }); if (to) { swap(id, to); say(''); } };
    b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('click', () => { if (moved) { moved = false; return; } press(id); });
  }
  function say(text, cls = '') { line.className = cls; line.textContent = text; }

  async function check() {
    if (done) return; const r = judgeOrder(order); tries++;
    if (!r.ok) { K.sound('thread_fall'); say(`${r.message}${tries > 2 ? ` 지금 제자리에 있는 장면은 ${r.right}장이다.` : ''}`, 'no'); return; }
    done = true; K.sound('conclusion'); say(r.message, 'ok'); K.parts.story?.solveOrder(); await K.wait(2.6); const f = then; then = null; close(); f?.();
  }
  function onKey(e) { const id = order.find((o) => items.get(o).b === document.activeElement), d = { ArrowLeft: -1, ArrowRight: 1 }[e.code]; if (!d) return false; const k = id ? order.indexOf(id) : -1; items.get(order[Math.min(3, Math.max(0, k + d))]).b.focus(); return true; }

  function open(fn) { if (L?.isOpen) return; if (!L) build(); then = fn; done = false; tries = 0; order = [...MEMORY_START]; held = null; arrange(); say(''); L.open(items.get(order[0]).b); }
  function close() { L?.close({ look: false }); }

  /* 장면 사진: 단순한 방을 세우고 빛을 준 뒤 흐릿하게 찍는다. 사람은 뒷모습과 그림자뿐이다. */
  function picture() {
    const stage = getStage(K), out = {}, W = 480, H = 440;
    if (!stage.ok) { for (const m of MEMORIES) { const [c, g] = canvas2d(W, H); g.fillStyle = { award: '#8a5a2c', memo: '#3d4c5a', stop: '#15120e', hide: '#2b1d12' }[m.id]; g.fillRect(0, 0, W, H); out[m.id] = c; } return out; }
    const { THREE } = stage, T = getModels(stage), wall = stage.material('wall', { size: [2.4, 2.4], px: 1024, bump: 1.4, seed: 3 }, { roughness: 0.95 });
    const room = (bg) => { const s = new THREE.Scene(); s.background = new THREE.Color(bg); s.environment = T.env(); s.environmentIntensity = 0.12; return s; }, dark = T.M.flat('#0b0806', 0.95), box = (s, w, h, d, mat, x, y, z, ry = 0) => T.mesh(new THREE.BoxGeometry(w, h, d), mat, [x, y, z], [0, ry, 0], s);
    const lamp = (s, color, power, x, y, z, shadow = true) => { const l = new THREE.PointLight(color, power, 0, 2); l.position.set(x, y, z); l.castShadow = shadow; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; l.shadow.radius = 4; s.add(l); return l; };
    const figure = (s, x, z, h, mat = dark, long = false) => { const g = T.group(); T.mesh(T.lathe([[0, 0], [0.13, 0], [0.15, 0.30], [0.14, 0.62], [0.19, 0.95], [0.20, 1.25], [0.15, 1.38], [0.055, 1.43], [0.05, 1.48], [0, 1.48]], 28), mat, [0, 0, 0], [0, 0, 0], g).scale.z = 0.6; T.mesh(new THREE.SphereGeometry(0.105, 24, 18), mat, [0, 1.58, 0], [0, 0, 0], g).scale.set(0.92, 1.15, 1); if (long) T.mesh(T.lathe([[0, 0], [0.12, 0.02], [0.13, 0.22], [0.10, 0.38], [0, 0.42]], 20), mat, [0, 1.27, 0.03], [0, 0, 0], g); g.position.set(x, 0, z); g.scale.setScalar(h/1.7); s.add(g); return g; };
    const cam = (x, y, z, tx, ty, tz, fov = 40) => { const c = new THREE.PerspectiveCamera(fov, 1, 0.02, 20); c.position.set(x, y, z); c.lookAt(tx, ty, tz); return c; }, shoot = (id, s, c, o) => { out[id] = grade(stage.snapshot(s, c, W, H, o)); };
    const grade = (c) => { const g = c.getContext('2d'), v = g.createRadialGradient(W/2, H/2, H*0.25, W/2, H/2, H*0.78); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(10,6,2,.72)'); g.fillStyle = v; g.fillRect(0, 0, W, H); return c; };
    { // 노을이 드는 방: 문틈으로 본 선반과 도현의 뒷모습
      const s = room(0x120a05); T.mesh(new THREE.PlaneGeometry(3.4, 2.6), wall, [0, 1.3, -1.0], [0, 0, 0], s); const sh = T.shelf(); sh.scale.setScalar(1.5); sh.position.set(0.10, 1.36, -0.84); s.add(sh); const t = T.trophy(); t.scale.setScalar(1.5); t.position.set(0.10, 1.29, -0.80); s.add(t);
      figure(s, -0.36, -0.42, 1.72, T.M.flat('#33291f', 0.95)); const arm = T.mesh(T.tube([T.V(-0.22, 1.24, -0.45), T.V(-0.07, 1.20, -0.58), T.V(0.07, 1.34, -0.72)], 0.038, 16, 10), T.M.flat('#33291f', 0.95), [0, 0, 0], [0, 0, 0], s); void arm;
      box(s, 0.9, 2.6, 0.05, dark, -1.02, 1.3, 0.55); box(s, 0.9, 2.6, 0.05, dark, 0.92, 1.3, 0.55); lamp(s, 0xff8a3a, 5.2, 1.5, 1.75, 0.1); lamp(s, 0xffb070, 0.5, -0.6, 2.2, 0.2, false); shoot('award', s, cam(-0.02, 1.42, 1.55, 0.02, 1.36, -0.6, 42), { blur: 2.6, exposure: 1.25 });
    }
    { // 해가 진 주방: 냉장고의 메모와 나가는 사람
      const s = room(0x0a0e13); T.mesh(new THREE.PlaneGeometry(3.4, 2.6), wall, [0, 1.3, -1.0], [0, 0, 0], s); T.mesh(new THREE.PlaneGeometry(4, 3), T.M.desk(), [0, 0, 0], [-Math.PI/2, 0, 0], s); const fr = T.M.plastic('#a9a48f', 0.55); T.mesh(T.rounded(0.64, 0.62, 0.6, 0.03), fr, [-0.42, 1.36, -0.66], [0, 0.12, 0], s); T.mesh(T.rounded(0.64, 1.02, 0.6, 0.03), fr, [-0.42, 0.52, -0.66], [0, 0.12, 0], s); T.mesh(T.rounded(0.03, 0.30, 0.03, 0.008), T.M.metal('#8d8878'), [-0.13, 1.30, -0.36], [0, 0.12, 0], s);
      const memo = T.tex(256, 256, (g, w, h) => { g.fillStyle = '#d9b850'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a2014'; g.font = `62px ${HAND}`; g.fillText('서연 오늘', 26, 96); g.fillText('야간 근무', 26, 168); }); T.mesh(new THREE.PlaneGeometry(0.17, 0.17), T.std({ map: memo, roughness: 0.9 }), [-0.44, 1.44, -0.345], [0, 0.12, -0.05], s);
      box(s, 0.72, 2.1, 0.04, dark, 0.78, 1.05, -0.97); figure(s, 0.72, -0.86, 1.62, T.M.flat('#2c3034', 0.95), true); lamp(s, 0x86a8c8, 3.2, 1.2, 2.0, 0.9); lamp(s, 0xffc27a, 0.9, 0.75, 1.9, -0.7, false); lamp(s, 0xffd9a0, 0.35, -0.5, 1.7, 0.3, false); shoot('memo', s, cam(0.05, 1.42, 1.35, 0.08, 1.16, -0.8, 48), { blur: 2.6, exposure: 1.25 });
    }
    { // 멈춘 시계: 문 아래 새어 나오던 빛이 꺼진 복도
      const s = room(0x040404); T.mesh(new THREE.PlaneGeometry(3.4, 2.6), wall, [0, 1.3, -1.0], [0, 0, 0], s); const c = T.clock(); c.scale.setScalar(1.35); c.position.set(-0.22, 1.62, -0.97); s.add(c); box(s, 0.80, 2.06, 0.05, T.M.flat('#4b4334', 0.8), 0.72, 1.03, -0.97); box(s, 0.09, 2.14, 0.08, T.M.wood(), 0.27, 1.05, -0.96); box(s, 0.86, 0.035, 0.03, new THREE.MeshBasicMaterial({ color: 0x5a3417 }), 0.72, 0.03, -0.93); lamp(s, 0xffd2a0, 0.62, -0.62, 2.05, -0.35); lamp(s, 0x7d93a6, 0.30, 0.9, 1.6, 0.4, false); shoot('stop', s, cam(0.08, 1.42, 0.72, 0.10, 1.38, -1, 48), { blur: 2.4, exposure: 1.2 });
    }
    { // 닫히는 옷장: 나무 살 사이로 보이는 겨울옷과 트로피, 앞에는 전화기
      const s = room(0x050302); T.mesh(new THREE.PlaneGeometry(3, 2.6), wall, [0, 1.3, -1.2], [0, 0, 0], s); const coat = T.M.fabric('#4b4640'); for (let k = 0; k < 6; k++) { const m = T.mesh(T.lathe([[0, 0], [0.15, 0], [0.13, 0.4], [0.12, 0.7], [0.03, 0.86], [0, 0.9]], 18), k % 2 ? coat : T.M.fabric('#6a5a48'), [-0.62 + k*0.25, 0.98, -0.92], [0, 0, 0], s); m.scale.z = 0.5; }
      const t = T.trophy({ plate: false }); t.scale.setScalar(1.7); t.position.set(0.10, 0.72, -0.72); t.rotation.z = 0.35; s.add(t); const wrap = T.mesh(new THREE.SphereGeometry(0.21, 24, 16), T.M.fabric('#7a6a56'), [0.12, 0.76, -0.80], [0, 0, 0], s); wrap.scale.set(1.35, 0.75, 0.7); T.mesh(T.rounded(1.6, 0.05, 0.6, 0.004), T.M.wood(), [0, 0.66, -0.8], [0, 0, 0], s);
      for (let k = 0; k < 11; k++) { const x = -0.78 + k*0.145 + (k > 4 ? 0.13 : 0); if (x > 0.02 && x < 0.16) continue; box(s, 0.052, 1.7, 0.035, T.M.wood(), x, 1.25, -0.42); } box(s, 1.9, 0.09, 0.05, T.M.wood(), 0, 0.42, -0.42); lamp(s, 0xffb878, 1.5, -0.15, 1.55, 0.35); lamp(s, 0x93a9b8, 0.35, 0.9, 1.2, 0.2, false); shoot('hide', s, cam(0.05, 1.12, 0.75, 0.06, 1.0, -0.8, 50), { blur: 2.6, exposure: 1.3 });
    }
    wall.dispose(); return out;
  }

  K.parts.timeline = { open, close, get isOpen() { return !!L?.isOpen; }, get order() { return [...order]; }, setOrder(o) { order = [...o]; arrange(); }, check };
  return { dispose() { close(); L?.remove(); delete K.parts.timeline; K.release(); } };
}
