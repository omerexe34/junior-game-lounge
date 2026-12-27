import { TRICKS } from '../game/tricks.js';
import { t } from '../i18n/index.js';
import { h, text, toggler } from './dom.js';

/** Oyun kolunun tuşları: [düğme sırası, çizimdeki işareti, yerde, havada]. Çubuklar 'L' ve 'R'. Bağlar core/input.js'tedir. */
const SOL = [[6, 'LT', t('Brake')], [4, 'LB', t('Lift the front wheel')], ['L', 'L', t('Steer'), t('Flip and spin')], [12, '▲', t('Plant a flag')], [13, '▼', t('Back to my flag')], [14, '◀', t('Get up, back on track')], [15, '▶', t('Challenges')], [8, '▣', t('Map')]];
const SAG = [[7, 'RT', t('Pedal')], [5, 'RB', t('Crouch, pump'), t('Four more tricks')], [0, 'A', t('Hop'), t('Trick')], [2, 'X', '', t(TRICKS.tailwhip.name)], [1, 'B', t('Get off, get on'), t(TRICKS.barspin.name)], [3, 'Y', t('Go in, pick up'), t(TRICKS.superman.name)], ['R', 'R', t('Look around')], [9, '≡', t('Pause')]];
/** Kol: gövde, iki çubuk, yön tuşları, dört renkli düğme, omuzlar. data-b: düğme sırası. */
const DRAWING = `<svg viewBox="0 0 300 200" aria-hidden="true"><g fill="#14202b"><path data-b="6" d="M58 34 66 10 92 6l10 20z"/><path data-b="7" d="M242 34l-8-24-26-4-10 20z"/><path data-b="4" d="M50 46l8-9 52-8v9z"/><path data-b="5" d="M250 46l-8-9-52-8v9z"/></g>
<path fill="#14202b" d="M62 49 112 43 122 48h56l10-5 50 6 18 15 24 104-14 22-24 2-46-44h-72l-46 44-24-2-14-22L44 64z"/>
<g fill="#fff"><circle data-b="L" cx="84" cy="80" r="18"/><circle data-b="R" cx="186" cy="118" r="18"/></g><g fill="#14202b"><circle cx="84" cy="80" r="9"/><circle cx="186" cy="118" r="9"/></g>
<g fill="#fff"><path d="M106 112h16v16h-16z"/><path data-b="12" d="M107 99h14v14l-7 6-7-6z"/><path data-b="13" d="M107 141h14v-14l-7-6-7 6z"/><path data-b="14" d="M93 113h14l6 7-6 7H93z"/><path data-b="15" d="M135 113h-14l-6 7 6 7h14z"/><path data-b="8" d="M126 71h14l-2 10h-14z"/><path data-b="9" d="M162 71h14l-2 10h-14z"/>
<circle data-b="3" cx="218" cy="61" r="12"/><circle data-b="0" cx="218" cy="99" r="12"/><circle data-b="2" cx="199" cy="80" r="12"/><circle data-b="1" cx="237" cy="80" r="12"/></g>
<g fill="#14202b" font-family="'Sofia Dar', sans-serif" font-size="17" text-anchor="middle"><text x="217" y="67">Y</text><text x="217" y="105">A</text><text x="198" y="86">X</text><text x="236" y="86">B</text></g><g fill="#fff" font-family="'Sofia Dar', sans-serif" font-size="15" text-anchor="middle"><text x="80" y="26">LT</text><text x="220" y="26">RT</text></g></svg>`;

/** Oyun kolu sayfası: hangi düğme ne yapar. Kol bağlıyken basılan düğme hem çizimde hem listede sarı yanar, menüde gezdirmez; geri için B basılı tutulur. */
export function createGamepadPage(ctx) {
  const drawing = h('div.kolresim', { svg: DRAWING }), say = h('b'), sub = h('p'), lit = new Map(), light = {}; let raf = 0, since = 0;
  const list = rows => h('dl', null, rows.map(([b, key, ground, air]) => { const row = h('div', null, h('dt', null, h('kbd', null, key)), h('dd', null, ground, air && h('span', null, ground ? ' / ' + air : air))); lit.set(b, row); return row; }));
  const el = h('div.kol.scroll', null, list(SOL), h('div.kolorta', null, drawing, say, sub), list(SAG));
  for (const [b, row] of lit) { const part = drawing.querySelector(`[data-b="${b}"]`), a = toggler(row, 'yanar'), c = on => part?.classList.toggle('yanar', on); let was = false; light[b] = on => { if (on !== was) { was = on; a(on); c(on); } }; }
  function look() {
    raf = requestAnimationFrame(look); let gp = null; for (const g of navigator.getGamepads?.() || []) if (g?.connected) { gp = g; break; }
    text(say, gp ? t('Gamepad connected') : t('No gamepad yet')); text(sub, gp ? t('Press a button to see what it does. Hold B to go back') : t('Pair it in the Bluetooth settings of your phone, then press any button'));
    for (const b in light) light[b](!!gp && (b === 'L' ? Math.hypot(gp.axes[0] || 0, gp.axes[1] || 0) > 0.4 : b === 'R' ? Math.hypot(gp.axes[2] || 0, gp.axes[3] || 0) > 0.4 : !!gp.buttons[b]?.pressed));
    if (!gp?.buttons[1]?.pressed) since = 0; else if (!since) since = performance.now(); else if (performance.now() - since > 700) { since = 0; ctx.back(); }
  }
  return { el, open() { cancelAnimationFrame(raf); since = 0; if (ctx.input) ctx.input.trying = true; look(); }, close() { cancelAnimationFrame(raf); if (ctx.input) ctx.input.trying = false; } };
}
