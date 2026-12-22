import { h, icon, text, toggler, shower } from './dom.js';
import { SWIPES } from './fingers.js';

/** Düğme -> simge, ad. */
const FACES = {
  jump: ['jump', 'Zıpla'], brake: ['stop', 'Fren'], pedal: ['up', 'Pedal'], mount: ['bike', 'Bin'], trick: [null, 'Hareket'], left: ['left', ''],
    right: ['right', ''],
  tailwhip: ['tailwhip', 'Tailwhip'], barspin: ['barspin', 'Barspin'], superman: ['superman', 'Superman'], tabletop: ['tabletop', 'Tabletop'],
};
const TRICKY = new Set(['tailwhip', 'barspin', 'superman', 'tabletop']), STEPS = 10;

/**
 * Dokunmatik kumandanın görünüşü. Oyun ve ayarlardaki canlı önizleme aynı parçaları kullanır; dokunuşu ui/touch.js izler.
 *   place(L): padLayout sonucunu uygular · show(kip): 'ride' | 'air' | 'walk' | 'crash' · paint(F): parmak durumunu gösterir · charge(0..1)
 */
export function createPads() {
  const knob = h('i'), stick = h('div.stick', null, knob), el = h('div.pads', { 'aria-hidden': 'true' }, stick), pads = {};
  for (const id in FACES) {
    const [ic, name] = FACES[id], label = name ? h('span', null, name) : null;
    const face = h('div.face', null, ic && icon(ic), label, id === 'trick' && Object.entries(SWIPES).map(([dir, move]) => h('em.' + dir, null, icon(move))));
    const box = h('div.pad.' + id + (TRICKY.has(id) ? '.move' : ''), { hidden: true }, face); el.append(box);
    pads[id] = { box, face, label, show: shower(box), press: toggler(box, 'on'), at: '' };
  }
  const fill = h('u'), setFull = toggler(pads.jump.box, 'full'); pads.jump.face.prepend(fill);
  const setStick = shower(stick), setOn = toggler(stick, 'on'), dirs = Object.keys(SWIPES).map(d => [d, toggler(pads.trick.box, 'to-' + d)]);
  let L = null, mode = '', filled = 0, moved = false;

  function put(id, p) {
    const at = `${p.x} ${p.y} ${p.r}`, q = pads[id]; if (q.at === at) return; q.at = at;
    q.box.style.cssText = `left:${p.x - p.r}px;top:${p.y - p.r}px;--r:${p.r}px`;
  }
  function rest() { stick.style.transform = `translate(${L.stick.x}px,${L.stick.y}px)`; knob.style.transform = ''; moved = false; }
  function show(m, force) {
    if (!L || (m === mode && !force)) return; mode = m; const set = L.sets[m], arrows = m === 'walk' ? null : L.arrows;
    for (const p of set) put(p.id, p); if (arrows) for (const p of arrows) put(p.id, p);
    for (const id in pads) pads[id].show(set.some(p => p.id === id) || !!arrows?.some(p => p.id === id));
    setStick(!arrows); text(pads.jump.label, m === 'crash' ? 'Kalk' : 'Zıpla');
  }
  return {
    el, show,
    place(l) {
      L = l; stick.style.setProperty('--r', L.stick.r + 'px'); stick.style.setProperty('--k', L.stick.knob + 'px'); rest(); show(mode || 'ride', true);
    },
    paint(F) {
      const v = F.view; setOn(v.stick);
      if (v.stick) {
        stick.style.transform = `translate(${v.bx}px,${v.by}px)`; knob.style.transform = `translate(${v.kx}px,${v.ky}px)`; moved = true;
      } else if (moved) rest();
      for (const p of F.set) pads[p.id].press(F.held(p.id)); if (F.arrows) for (const p of F.arrows) pads[p.id].press(F.held(p.id));
      for (const [d, set] of dirs) set(v.swipe === d);
    },
    charge(c) { const k = Math.round(c * STEPS); if (k !== filled) { filled = k; fill.style.transform = `scaleY(${k / STEPS})`; setFull(k === STEPS); } },
  };
}
