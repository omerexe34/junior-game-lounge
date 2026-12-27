import { mark, t } from '../i18n/index.js';
import { drawCall } from './calls-art.js';
import { h, quickTap } from './dom.js';

/** Hazır sözler: yalnız odadayken duraklat düğmesinin yanında bir düğme; basınca altı resim iner, biri seçilince söz arkadaşların ekranında başının üstünde çıkar. Seçilmezse birkaç saniyede kapanır. */
const CALLS = [mark('Nice!'), mark('Follow me'), mark('Race?'), mark('Wait'), mark('Again!'), mark('Sorry')]; // net/codec.js CALLS ile aynı, aynı sırada
const SHOW = 5000, REST = 1200; // ms
export function createCalls(ctx) {
  const art = (k, s) => { const c = h('canvas', { width: s * 3, height: s * 3, 'aria-hidden': 'true' }); drawCall(c.getContext('2d'), k, s * 1.5, s * 1.5, s * 2.55); return c; }; let to = 0, last = 0;
  const row = h('div.sozler', { hidden: true }, CALLS.map((c, k) => quickTap(h('button', { type: 'button', tabindex: -1, 'aria-label': t(c), onclick: () => say(k) }, art(k, 48), h('small', null, t(c)))))), show = on => { row.hidden = !on; clearTimeout(to); if (on) to = setTimeout(() => show(false), SHOW); };
  function say(k) { show(false); const now = performance.now(); if (now - last < REST) return; last = now; ctx.net?.call(k); ctx.sfx('click'); ctx.buzz(12); }
  const btn = quickTap(ctx.btn('mini-btn.cagir', art(0, 32), () => show(row.hidden), { 'aria-label': t('Quick calls'), tabindex: -1, hidden: true }));
  ctx.bus.on('net', e => { if (e.what === 'room' || e.what === 'riders') { const on = !!ctx.net?.room && ctx.net.riders.size > 0; btn.hidden = !on; if (!on) show(false); } if (e.what === 'call') ctx.toast({ text: `${e.rider.name}: ${t(CALLS[e.k])}` }); });
  return { btn, row };
}
