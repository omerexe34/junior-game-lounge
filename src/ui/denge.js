import { num, t } from '../i18n/index.js';
import { BALANCE } from '../game/wheelie.js';
import { h, reduced, shower, styler, toggler, writer } from './dom.js';

const R = 40, OX = 12, OY = 52, DEG = 180 / Math.PI, STAY = 1300; // kadran birimi (svg); ms: indikten sonra metrenin ekranda kaldığı süre
const at = (a, r) => `${(OX + Math.cos(a) * r).toFixed(1)} ${(OY - Math.sin(a) * r).toFixed(1)}`, line = (a, r0, r1) => `M${at(a, r0)}L${at(a, r1)}`, arc = (a, b, r) => `M${at(a, r)}A${r} ${r} 0 0 0 ${at(b, r)}`;
const TURN = Array.from({ length: 181 }, (_, i) => `rotate(${(-i / 2).toFixed(1)}deg)`);

/**
 * Tek tekerin denge işareti: bisikletin yanında birkaç boya çentiği ve bir ibre. İbre bisikletin açısıdır, sarı yay denge bölgesi, kiremit çentik arkaya düşüş. Yalnız ön teker havadayken görünür;
 * altında gidilen yol yazar. s.wheelie: { W (game/wheelie.js), x, y: bisikletin ekrandaki yeri (px), side: işaretin duracağı yan }.
 */
export function createBalance(ctx) {
  const dial = h('div.dkadran', { 'aria-hidden': 'true' }), hand = h('i.dibre', { svg: `<svg viewBox="0 0 64 64"><path d="M${OX} ${OY - 4.2} ${OX + R - 5} ${OY - 1.6}v3.2L${OX} ${OY + 4.2}a4.2 4.2 0 0 1 0-8.4z" fill="#fff" stroke="#14202b" stroke-width="2.4" stroke-linejoin="round"/></svg>` });
  const word = h('b'), setWord = writer(word), el = h('div.denge', { hidden: true }, h('div.dyer', null, dial, hand), word), show = shower(el), setIn = toggler(el, 'icinde'), setBack = toggler(el, 'arkada'), setSide = toggler(el, 'solda'), turn = styler(hand, 'transform', i => TURN[i]), setDone = toggler(el, 'bitti');
  let half = 0, end = 0, n = -1, best = 0, told = 0, shown = -1, px = -1, py = -1;
  /** Çentikler ve bölge yayı: yardım düzeyi değişince yeniden boyanır. */
  function paint(W) {
    half = W.half; const a0 = BALANCE - W.half, a1 = BALANCE + W.half, back = BALANCE + W.back, marks = [0, 0.27, a1 + 0.13].map(a => line(a, R - 3, R + 4)).join(''), ink = (d, w, c) => `<path d="${d}" fill="none" stroke="#14202b" stroke-width="${w + 3.6}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
    dial.innerHTML = `<svg viewBox="0 0 64 64">${ink(marks, 2.6, '#fff')}${ink(arc(a0, a1, R + 1), 7, '#ffc629')}${ink(line(back, R - 5, R + 6), 4, '#c8502b')}</svg>`;
  }
  return {
    el,
    update(s, now) {
      const q = s.wheelie, W = q?.W, on = !!W && W.on && s.mode === 'ride' && !s.lesson; if (on && W.half !== half) paint(W);
      if (on && W.n !== n) { n = W.n; best = ctx.store.data.stats.wheelie || 0; told = 0; end = 0; }
      if (on) end = now + STAY; const seen = on || now < end && shown >= 5; show(seen); if (!seen) { shown = -1; return; } setDone(!on);
      if (!on) return; const x = Math.round(q.x), y = Math.round(q.y); if (x !== px || y !== py) { px = x; py = y; el.style.transform = `translate3d(${x}px,${y}px,0)`; } setSide(q.side < 0);
      turn(Math.max(0, Math.min(180, Math.round(W.a * DEG * 2)))); setIn(W.zone > 0.5); setBack(W.edge > 0.45);
      const m = Math.floor(W.m); if (m === shown) return; shown = m; if (!told && best >= 10 && m > best) { told = now + 1100; if (!reduced()) word.animate?.([{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 220, easing: 'ease-out' }); }
      setWord(told > now ? t('New best') : t('Wheelie {m} m', { m: num(m) }));
    },
  };
}
