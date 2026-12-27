import { TRICKS } from '../game/tricks.js';
import { t } from '../i18n/index.js';
import { h, icon, toggler, shower, mover } from './dom.js';
import { SWIPES } from './fingers.js';
import { ARROW } from './icons.js';

/** Düğme -> simge. Ana düğmede yazı yoktur: hep aynı yerde, hep aynı resim. Klasikte dört hareket yan yanadır: adları da yazar. */
const FACES = { jump: 'zipla', teker: 'teker', brake: 'stop', pedal: 'krank', mount: 'bike', left: 'sola', right: 'saga', tailwhip: 'tailwhip', barspin: 'barspin', superman: 'superman', tabletop: 'tabletop' };
const ADVICE = `<svg viewBox="-1 -1 26 26"><path d="${ARROW}" fill="currentColor" stroke="#14202b" stroke-width="1.8"/></svg>`; // tek tekerin öğüdü: ileri it, geri çek
/** Çubuğun halkası: dört yay ve dört ok; altlarındaki koyu eş açık zeminde de okutur. Dönen, itilen şey yuvarlaktır, basılan şey levha. */
const RING = `<svg viewBox="-52 -52 104 104"><g fill="none" stroke-dashoffset="-13.6"><circle class="alt" r="45.6"/><circle class="yay" r="45.6"/></g>${['sag', 'cekis', 'sol', 'ileri'].map((c, i) => `<path class="${c}" transform="rotate(${i * 90})" d="M52 0 40.5-10.5V10.5z"/>`).join('')}</svg>`;
const STEPS = 10, WHEEL = 72; // WHEEL px: yönlerin parmağa uzaklığı, başparmağın altında kalmasınlar

/**
 * Dokunmatik kumandanın görünüşü: logonun eğimiyle kesilmiş levhalar (sarı zıpla, kırmızı fren, gerisi koyu), parmağın altına gelen çubuk halkası (ileri pedal, geri fren) ve parmak havada basılıyken çıkan yön halkası.
 * Oyun ve ayarlardaki canlı önizleme aynı parçaları kullanır; dokunuşu ui/touch.js izler.
 *   place(L): padLayout sonucunu uygular · show(kip): 'ride' | 'air' | 'walk' | 'crash' · paint(F): parmak durumunu gösterir · charge(0..1) · poise(-1 | 0 | 1): tek tekerde çubuğun öğüdü, ileri it ya da geri çek
 */
export function createPads() {
  const knob = h('i', null, h('s.fren', null, icon('stop')), h('s.krank', null, icon('krank'))), stick = h('div.stick', null, h('b.halkasi', { svg: RING }), knob, h('b.ogut', { svg: ADVICE })), ways = h('div.ways', null, Object.entries(SWIPES).map(([dir, move]) => h('em.' + dir, null, icon(move))));
  const el = h('div.pads', { 'aria-hidden': 'true' }, stick), pads = {};
  for (const id in FACES) {
    const face = h('div.face', null, icon(FACES[id]), id === 'jump' && icon('takla'), TRICKS[id] && h('span', null, t(TRICKS[id].name))), box = h('div.pad.' + id + (TRICKS[id] ? '.move' : ''), { hidden: true }, face); el.append(box);
    pads[id] = { box, show: shower(box), press: toggler(box, 'on'), at: '' };
  }
  const fill = h('i'), setFull = toggler(pads.jump.box, 'full'); pads.jump.box.firstChild.prepend(h('u', null, fill)); // u levhanın içidir, dolan kat ondan taşmaz
  el.append(ways); // yönler en üstte: diskin yanına değen parmakta hiçbiri diskin altında kalmaz
  const showStick = shower(stick), setAir = toggler(el, 'hava'), setPlain = toggler(el, 'sade'), setTilt = toggler(el, 'egik'), setOn = toggler(stick, 'on'), setSlow = toggler(el, 'slow'), setGo = toggler(el, 'go'), setUp = toggler(el, 'kaldir'), setDown = toggler(el, 'indir'), setWays = toggler(ways, 'on'), setPick = toggler(el, 'secim'), dirs = Object.keys(SWIPES).map((d, i) => [d, toggler(ways.children[i], 'on')]);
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
      setWays(v.ways); setPick(v.ways); if (v.ways) { const m = (WHEEL + 27) * L.k; wheel(Math.min(L.w - m, Math.max(m, v.wx)), Math.min(L.h - m, Math.max(m, v.wy))); for (const [d, set] of dirs) set(v.swipe === d); }
    },
    poise(n) { setUp(n < 0); setDown(n > 0); },
    /** Düzenlemede seçili disk. */
    pick(id) { for (const k in pads) pads[k].box.classList.toggle('sec', k === id); stick.classList.toggle('sec', id === 'stick'); },
    charge(c) { const k = Math.round(c * STEPS); if (k !== filled) { filled = k; fill.style.transform = `scaleY(${k / STEPS})`; setFull(k === STEPS); } },
  };
}
