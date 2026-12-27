import { TRICKS } from '../game/tricks.js';
import { t } from '../i18n/index.js';
import { h, icon, toggler, shower, mover } from './dom.js';
import { SWIPES } from './fingers.js';
import { FREN, HAREKET, HOP, SUPERMAN, TAILWHIP, TEKER } from './icons.js';

/** Düğme -> simge. Ana diskte yazı yoktur: hep aynı yerde, hep aynı resim. */
const DRAWN = { jump: HOP, teker: TEKER, brake: FREN, superman: SUPERMAN, tailwhip: TAILWHIP }, FACES = { jump: 0, teker: 0, brake: 0, pedal: 'up', mount: 'bike', left: 'left', right: 'right', tailwhip: 'tailwhip', barspin: 'barspin', superman: 'superman', tabletop: 'tabletop' };
const ADVICE = '<svg viewBox="0 0 56 52"><path d="M28 4L52 30H38V48H18V30H4Z" fill="currentColor" stroke="#14202b" stroke-width="4"/></svg>'; // tek tekerin öğüdü: ileri it, geri çek
const STEPS = 10, WHEEL = 72; // WHEEL px: yönlerin parmağa uzaklığı, başparmağın altında kalmasınlar

/**
 * Dokunmatik kumandanın görünüşü: koyu, beyaz halkalı diskler, parmağın altına gelen çubuk halkası (ileri pedal, geri fren) ve parmak havada basılıyken çıkan yön halkası.
 * Oyun ve ayarlardaki canlı önizleme aynı parçaları kullanır; dokunuşu ui/touch.js izler.
 *   place(L): padLayout sonucunu uygular · show(kip): 'ride' | 'air' | 'walk' | 'crash' · paint(F): parmak durumunu gösterir · charge(0..1) · poise(-1 | 0 | 1): tek tekerde çubuğun öğüdü, ileri it ya da geri çek
 */
export function createPads() {
  const knob = h('i', null, h('s.fren', null, icon('stop')), h('s.krank', null, icon('krank'))), stick = h('div.stick', null, h('em.ileri'), h('em.cekis'), knob, h('b.ogut', { svg: ADVICE })), ways = h('div.ways', null, Object.entries(SWIPES).map(([dir, move]) => h('em.' + dir, null, icon(move))));
  const el = h('div.pads', { 'aria-hidden': 'true' }, stick), pads = {};
  for (const id in FACES) {
    // Klasikte dört hareket düğmesi yan yanadır: adsız ayırt edilmez
    const face = h('div.face', null, id === 'jump' && h('b.hhareket', { svg: HAREKET }), FACES[id] ? icon(FACES[id]) : null, DRAWN[id] && h('b', { svg: DRAWN[id] }), TRICKS[id] && h('span', null, t(TRICKS[id].name))), box = h('div.pad.' + id + (TRICKS[id] ? '.move' : ''), { hidden: true }, face); el.append(box);
    pads[id] = { box, show: shower(box), press: toggler(box, 'on'), at: '' };
  }
  const fill = h('u'), setFull = toggler(pads.jump.box, 'full'); pads.jump.box.firstChild.prepend(fill); el.append(ways); // yönler en üstte: diskin yanına değen parmakta hiçbiri diskin altında kalmaz
  const showStick = shower(stick), setAir = toggler(el, 'hava'), setPlain = toggler(el, 'sade'), setTilt = toggler(el, 'egik'), setOn = toggler(stick, 'on'), setSlow = toggler(el, 'slow'), setGo = toggler(el, 'go'), setUp = toggler(el, 'kaldir'), setDown = toggler(el, 'indir'), setWays = toggler(ways, 'on'), dirs = Object.entries({ up: 'to-up', down: 'to-down', left: 'to-left', right: 'to-right' }).map(([d, c]) => [d, toggler(ways, c)]);
  const ring = mover(stick), thumb = mover(knob), wheel = mover(ways); let L = null, mode = '', filled = 0;

  function put(id, p) {
    const at = `${p.x} ${p.y} ${p.r}`, q = pads[id]; if (q.at === at) return; q.at = at;
    q.box.style.cssText = `left:${p.x - p.r}px;top:${p.y - p.r}px;--r:${p.r}px`;
  }
  function show(m, force) {
    if (!L || (m === mode && !force)) return; mode = m; setAir(m === 'air'); const set = L.sets[m], arrows = m === 'walk' ? null : L.arrows;
    for (const p of set) put(p.id, p); if (arrows) for (const p of arrows) put(p.id, p);
    for (const id in pads) pads[id].show(set.some(p => p.id === id) || !!arrows?.some(p => p.id === id)); showStick(!arrows);
  }
  return {
    el, show,
    place(l) {
      L = l; setPlain(l.halves); setTilt(l.tilt); stick.style.setProperty('--r', L.stick.r + 'px'); stick.style.setProperty('--k', L.stick.knob + 'px'); ways.style.setProperty('--w', Math.round(WHEEL * L.k) + 'px');
      ring(L.stick.x, L.stick.y); thumb(0, 0); show(mode || 'ride', true);
    },
    paint(F) {
      const v = F.view; setOn(v.stick); setSlow(v.slow); setGo(!!v.go); if (v.stick) { ring(v.bx, v.by); thumb(v.kx, v.ky); } else if (L) { ring(L.stick.x, L.stick.y); thumb(0, 0); } // parmak kalkınca halka yerine döner
      for (const p of F.set) pads[p.id].press(F.held(p.id)); if (F.arrows) for (const p of F.arrows) pads[p.id].press(F.held(p.id));
      setWays(v.ways); if (v.ways) { const m = (WHEEL + 22) * L.k; wheel(Math.min(L.w - m, Math.max(m, v.wx)), Math.min(L.h - m, Math.max(m, v.wy))); for (const [d, set] of dirs) set(v.swipe === d); }
    },
    poise(n) { setUp(n < 0); setDown(n > 0); },
    /** Düzenlemede seçili disk. */
    pick(id) { for (const k in pads) pads[k].box.classList.toggle('sec', k === id); stick.classList.toggle('sec', id === 'stick'); },
    charge(c) { const k = Math.round(c * STEPS); if (k !== filled) { filled = k; fill.style.transform = `scaleY(${k / STEPS})`; setFull(k === STEPS); } },
  };
}
