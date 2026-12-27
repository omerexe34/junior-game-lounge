import { clamp } from '../core/math.js';
import { t } from '../i18n/index.js';
import { h, icon } from './dom.js';
import { createPads } from './pads.js';
import { SIZE, freeSpot, padLayout, readOwn } from './padlayout.js';
import { padOptions, readSafe } from './touch.js';

const GRAB = 26; // px: diskin bu kadar dışına değen parmak da onu tutar

/**
 * "Düğmeleri taşı": gerçek ekranda, oyunun üstünde. Disk sürüklenir, iki parmakla ya da kaydırıcıyla büyür; başka diske, çentiğe, üst şeride binemez.
 * Yerler ekranın kesri olarak `own` ayarında durur (padlayout.js readOwn), her düzenin (basit, klasik) kendi yerleri vardır.
 */
export function createArrange(ctx) {
  const pads = createPads(), layer = h('div.dlayer'), all = () => ctx.store.data.settings; let L = null, own = {}, mode = 'ride', id = 'jump', held = null, second = null;
  const size = h('input', { type: 'range', min: SIZE[0], max: SIZE[1], step: 0.05, 'aria-label': t('Button size') }), segs = [['ride', t('Riding')], ['air', t('In the air')]].map(([m, name]) => ctx.btn('seg', name, () => { mode = m; if (!discs().some(p => p.id === id)) id = 'jump'; draw(); }));
  const say = h('div.dsoz', null, t('Drag a button, spread two fingers to resize it'));
  const el = h('section.screen.duzen', { role: 'dialog', 'aria-label': t('Move the buttons') }, layer, pads.el, say, h('div.dust.koyu', null,
    ctx.btn('geri', h('span', null, t('Done')), () => ctx.back(), { 'data-sfx': 'close' }), h('div.segs', { role: 'group' }, segs), h('label.dboy', null, h('i'), size, h('i')), ctx.btn('btn', t('Reset|buttons'), () => { delete own[kind()]; save(); draw(); })));
  const kind = () => (all().controls === 'klasik' ? 'klasik' : 'basit'), discs = () => [...L.sets[mode], ...(L.arrows || [L.stick])], mine = () => own[kind()] || {};
  const save = () => ctx.store.setting('own', Object.keys(own).length ? JSON.stringify(own) : '');
  function draw() {
    L = padLayout({ w: innerWidth, h: innerHeight, safe: readSafe(ctx.host), ...padOptions(all()), own }); el.style.setProperty('--pa', Math.max(0.6, all().padAlpha)); pads.place(L); pads.show(mode, true); pads.pick(id);
    size.value = mine()[id]?.[2] ?? 1; size.style.setProperty('--p', (size.value - SIZE[0]) / (SIZE[1] - SIZE[0]) * 100 + '%'); segs.forEach((b, i) => b.setAttribute('aria-pressed', (i ? 'air' : 'ride') === mode));
  }
  /** Diski (x, y)'ye en yakın boş yere koyar. s: boyu. */
  function put(x, y, s) {
    const p = discs().find(q => q.id === id); if (!p) return; const was = mine()[id]?.[2] ?? 1, r = Math.max(24, p.r / was * s), [cx, cy] = freeSpot({ x, y, r }, discs().filter(q => q !== p), L.box, 11), W = L.w - L.safe.l - L.safe.r, H = L.h - L.safe.t - L.safe.b;
    (own[kind()] ||= {})[id] = [p.side ? (L.w - L.safe.r - cx) / W : (cx - L.safe.l) / W, (L.h - L.safe.b - cy) / H, s].map(v => +v.toFixed(4)); draw();
  }
  const at = () => discs().find(q => q.id === id), span = () => Math.hypot(held.x - second.x, held.y - second.y);
  layer.addEventListener('pointerdown', e => {
    e.preventDefault(); try { layer.setPointerCapture(e.pointerId); } catch { /* parmak çoktan kalkmış */ }
    if (held) { if (!second) { second = { id: e.pointerId, x: e.clientX, y: e.clientY, s: mine()[id]?.[2] ?? 1 }; second.d = Math.max(20, span()); } return; }
    let best = null, bd = GRAB; for (const p of discs()) { const d = Math.hypot(e.clientX - p.x, e.clientY - p.y) - p.r; if (d < bd) { bd = d; best = p; } } if (!best) return;
    say.hidden = true; id = best.id; held = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: best.x - e.clientX, dy: best.y - e.clientY }; ctx.buzz(8); draw();
  });
  layer.addEventListener('pointermove', e => {
    if (second?.id === e.pointerId) { second.x = e.clientX; second.y = e.clientY; } else if (held?.id === e.pointerId) { held.x = e.clientX; held.y = e.clientY; } else return;
    if (second) { const p = at(); put(p.x, p.y, clamp(second.s * span() / second.d, ...SIZE)); } else put(held.x + held.dx, held.y + held.dy, mine()[id]?.[2] ?? 1);
  });
  for (const ev of ['pointerup', 'pointercancel']) layer.addEventListener(ev, e => { if (e.pointerId !== held?.id && e.pointerId !== second?.id) return; if (held.id === e.pointerId || second) held = second = null; save(); });
  size.addEventListener('input', () => { const p = at(); put(p.x, p.y, +size.value); }); size.addEventListener('change', save);
  return { el, open() { own = readOwn(all().own); mode = 'ride'; id = 'jump'; held = second = null; say.hidden = false; draw(); }, resize() { draw(); } };
}
