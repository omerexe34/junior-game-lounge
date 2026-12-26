import { TRICKS } from '../game/tricks.js';
import { t } from '../i18n/index.js';
import { h, text, toggler } from './dom.js';

/** Oyun kolunun tuşları: [düğme sırası, çizimdeki işareti, yerde, havada]. Çubuklar 'L' ve 'R'. Bağlar core/input.js'tedir. */
const SOL = [[6, 'LT', t('Brake')], [4, 'LB', t('Lift the front wheel')], ['L', 'L', t('Steer'), t('Flip and spin')], [12, '▲', t('Plant a flag')], [13, '▼', t('Back to my flag')], [14, '◀', t('Get up, back on track')], [15, '▶', t('Challenges')], [8, '▣', t('Map')]];
const SAG = [[7, 'RT', t('Pedal')], [5, 'RB', t('Crouch, pump'), t('Three more tricks')], [0, 'A', t('Hop'), t('Trick')], [2, 'X', '', t(TRICKS.tailwhip.name)], [1, 'B', t('Get off, get on'), t(TRICKS.barspin.name)], [3, 'Y', t('Go in, pick up'), t(TRICKS.superman.name)], ['R', 'R', t('Look around')], [9, '≡', t('Pause')]];
/** Kol: gövde, iki çubuk, yön tuşları, dört renkli düğme, omuzlar. data-b: düğme sırası. */
const DRAWING = `<svg viewBox="0 0 300 200" aria-hidden="true"><g stroke="#14202b" stroke-width="3" stroke-linejoin="round">
<g fill="#efe7d3"><path data-b="6" d="M58 34C58 14 72 6 92 8l12 20z"/><path data-b="7" d="M242 34c0-20-14-28-34-26l-12 20z"/><path data-b="4" d="M52 46c8-12 34-18 62-15v11z"/><path data-b="5" d="M248 46c-8-12-34-18-62-15v11z"/></g>
<path fill="#1747a6" d="M70 42c22-6 38 2 52 2h56c14 0 30-8 52-2 28 8 42 62 48 104 4 28-8 42-24 40-20-2-28-26-44-42H90c-16 16-24 40-44 42-16 2-28-12-24-40 6-42 20-96 48-104z"/><path fill="none" stroke="#fff" stroke-width="2" d="M72 48c20-5 36 2 50 2h56c14 0 30-7 50-2 24 7 38 58 44 100 3 22-6 34-18 32-18-2-26-26-42-42H88c-16 16-24 40-42 42-12 2-21-10-18-32 6-42 20-93 44-100z"/>
<g fill="#14202b"><circle data-b="L" cx="84" cy="78" r="19"/><circle data-b="R" cx="186" cy="116" r="19"/></g><g fill="#55616c" stroke="none"><circle cx="84" cy="78" r="11"/><circle cx="186" cy="116" r="11"/></g>
<g fill="#fbf7ee" stroke-width="2"><path data-b="12" d="M107 98h14v14l-7 6-7-6z"/><path data-b="13" d="M107 138h14v-14l-7-6-7 6z"/><path data-b="14" d="M94 111h14l6 7-6 7H94z"/><path data-b="15" d="M134 111h-14l-6 7 6 7h14z"/><rect data-b="8" x="124" y="70" width="15" height="10" rx="3"/><rect data-b="9" x="161" y="70" width="15" height="10" rx="3"/></g>
<g><circle data-b="3" cx="218" cy="60" r="12" fill="#ffc629"/><circle data-b="0" cx="218" cy="98" r="12" fill="#5c9a3c"/><circle data-b="2" cx="199" cy="79" r="12" fill="#6fa8dc"/><circle data-b="1" cx="237" cy="79" r="12" fill="#c8502b"/></g></g>
<g fill="#14202b" font-family="'Sofia Dar', sans-serif" font-size="14" text-anchor="middle"><text x="218" y="65">Y</text><text x="218" y="103">A</text><text x="199" y="84">X</text><text x="237" y="84">B</text><text x="82" y="27" font-size="12">LT</text><text x="218" y="27" font-size="12">RT</text></g></svg>`;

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
