import { mark, num, t } from '../i18n/index.js';
import { BALANCE, MARKS } from '../game/wheelie.js';
import { h, reduced, shower, styler, toggler, writer } from './dom.js';

const R = 46, OX = 8, OY = 54, STEP = 0.155, DEG = 180 / Math.PI, STAY = 1300; // kadran birimi (svg); ms: indikten sonra metrenin ekranda kaldığı süre
const at = (a, r) => `${(OX + Math.cos(a) * r).toFixed(1)} ${(OY - Math.sin(a) * r).toFixed(1)}`, line = (a, r0, r1) => `M${at(a, r0)}L${at(a, r1)}`, arc = (a, b, r) => `M${at(a, r)}A${r} ${r} 0 0 0 ${at(b, r)}`;
const TURN = Array.from({ length: 181 }, (_, i) => `rotate(${(-i / 2).toFixed(1)}deg)`);

/**
 * Tek tekerin denge işareti: bisikletin yanında birkaç boya çentiği ve onların iç yanında gezen bir ok. Ok bisikletin açısıdır, sarı yay denge bölgesi, kiremit çentik arkaya düşüş. Yalnız ön teker havadayken görünür;
 * üstünde gidilen yol yazar. s.wheelie: { W (game/wheelie.js; ön tekerin üstünde game/stoppie.js: ok o zaman arkanın kalkıklığıdır), x, y: bisikletin ekrandaki yeri (px), mile: tek teker yolunda yerdeki çizgilere göre metre, dışında null, won: orada geçilen madalya }.
 */
const MEDAL = ['', mark('Bronze'), mark('Silver'), mark('Gold')];
export function createBalance(ctx) {
  const dial = h('div.dkadran', { 'aria-hidden': 'true' }), hand = h('i.dibre', { svg: `<svg viewBox="0 0 64 64"><path d="M${OX + R - 7} ${OY}l-15-7.5 3.4 7.5-3.4 7.5z" fill="#fff" stroke="#14202b" stroke-width="2.6" stroke-linejoin="round"/></svg>` });
  const word = h('b'), setWord = writer(word), el = h('div.denge', { hidden: true }, h('div.dyer', null, dial, hand), word), show = shower(el), setIn = toggler(el, 'icinde'), setBack = toggler(el, 'arkada'), setSide = toggler(el, 'solda'), turn = styler(hand, 'transform', i => TURN[i]), setDone = toggler(el, 'bitti');
  const pop = k => { if (!reduced()) word.animate?.([{ transform: `scale(${k})` }, { transform: 'none' }], { duration: 220, easing: 'ease-out' }); };
  let half = 0, end = 0, n = -1, best = 0, told = 0, won = 0, wonTo = 0, shown = -1, px = -1, py = -1, left = true, nose = false;
  const say = m => t(nose ? 'Stoppie {m} m' : 'Wheelie {m} m', { m: num(m) });
  /** Çentikler ve bölge yayı: yardım düzeyi değişince yeniden boyanır. */
  function paint(W) {
    half = W.half; nose = !!W.mid; const mid = W.mid || BALANCE, a0 = mid - W.half, a1 = mid + W.half, back = mid + W.back, ink = (d, w, c) => `<path d="${d}" fill="none" stroke="#14202b" stroke-width="${w + 3.6}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
    let low = '', high = '', top = ''; for (let a = 0; a < back + 0.02; a += STEP) if (a < a0 - 0.05) low += line(a, R, R + 5); else if (a > a1 + 0.05) top += line(a, R, R + 6); // bölge yayının iki yanı seyrek çentik: önce beyaz, arkası kiremit
    high = arc(a0, a1, R + 4); dial.innerHTML = `<svg viewBox="0 0 64 64">${ink(low, 2.8, '#fff')}${ink(top + line(back, R - 1, R + 9), 3.4, '#e0603a')}${ink(high, 7.5, '#ffc629')}</svg>`;
  }
  return {
    el,
    update(s, now) {
      const q = s.wheelie, W = q?.W, on = !!W && (W.live ?? W.on) && s.mode === 'ride' && !s.lesson; if (on && (W.half !== half || !!W.mid !== nose)) paint(W);
      if (on && W.n !== n) { n = W.n; best = ctx.store.data.stats[nose ? 'stoppie' : 'wheelie'] || 0; told = won = wonTo = end = 0; }
      if (on) end = now + STAY; const seen = on || now < end && shown >= (nose ? 2 : 5); show(seen); if (!seen) { shown = -1; return; } setDone(!on);
      if (!on) { if (won || told) { won = told = 0; setWord(say(shown)); } return; } const x = Math.round(q.x), y = Math.round(q.y); if (x !== px || y !== py) { px = x; py = y; el.style.transform = `translate3d(${x}px,${y}px,0)`; }
      left = ctx.store.data.settings.hand !== 'sol' || x > innerWidth * (left ? 0.45 : 0.52); setSide(left); // disklerden uzak yanda durur, sol elde yalnız o yanda yer varsa: dar ekranda ne diske biner ne taşar
      turn(Math.max(0, Math.min(180, Math.round(W.a * DEG * 2)))); setIn(W.zone > 0.5); setBack(W.edge > 0.45);
      if (q.won !== won) { won = q.won; if (won) { wonTo = now + 1200; pop(1.6); } }
      const m = Math.floor(q.mile ?? W.m); if (m === shown) return; shown = m; if (!told && best >= (nose ? 5 : 10) && m > best) { told = now + 1100; pop(1.5); } else if (MARKS.includes(m)) pop(1.35);
      setWord(wonTo > now ? t(MEDAL[won]) : told > now ? t('New best') : say(m));
    },
  };
}
