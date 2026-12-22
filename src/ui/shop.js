import { SLOTS, ITEMS, byId, deriveStats } from '../data/catalog.js';
import { h, icon, text, cls, tl, num, reduced } from './dom.js';
import { thumbSVG } from './thumbs.js';

const GROUPS = [['bisiklet', 'Bisiklet', 'bike'], ['koruma', 'Koruma', 'helmet'], ['kiyafet', 'Kıyafet', 'jersey']];
const STATS = { speed: 'Hız', accel: 'Kalkış', jump: 'Zıplama', air: 'Hava', susp: 'Süspansiyon', agility: 'Çeviklik', brake: 'Fren', grip: 'Tutuş', guard: 'Koruma' };
/** Her bölmede yalnız o parçanın değiştirdiği çubuklar gösterilir; geri kalanı süs. */
const SHOWN = { bike: ['speed', 'accel', 'jump', 'air', 'susp', 'agility'], brakes: ['brake'], tires: ['grip', 'speed'], helmet: ['guard'], armor: ['guard'], pads: ['guard'], shoes: ['grip'] };

/** Dükkân (bütün mallar) ve garaj (senin olanlar). Arkada showroom görünür, sahne actions ile sürülür. */
export function createShop(ctx, name) {
  const garage = name === 'garage'; let slot = 'bike', sel = null, all = !garage;
  const money = h('b.cash'), L = () => ctx.store.data.loadout, lv = () => ctx.store.data.level;
  const groups = GROUPS.map(([id, t, ic]) => ctx.btn('tab', [icon(ic), h('span', null, t)], () => setSlot(SLOTS.find(s => s.group === id).id), { role: 'tab', 'data-g': id }));
  const slots = h('div.slots.scroll', { role: 'tablist', 'aria-label': 'Parça' }), cards = h('div.cards.scroll', { role: 'listbox', 'aria-label': 'Ürünler' });
  const info = h('div.sinfo'), stage = h('div.stage', { 'aria-hidden': 'true' }, h('span.draghint', null, icon('rotate'), 'Çevirmek için sürükle'));
  const panel = h('div.board.shopboard', null,
    h('header.head', null, ctx.btn('round', icon('back'), () => ctx.back(), { 'aria-label': 'Geri', title: 'Geri (Esc)' }), h('h2', null, garage ? 'Garaj' : 'Dükkân'), money),
    h('div.tabs', { role: 'tablist', 'aria-label': 'Bölüm' }, groups), slots, cards, info);
  const el = h('section.screen.shop', { role: 'dialog', 'aria-label': garage ? 'Garaj' : 'Dükkân' }, stage, panel);

  const list = () => ITEMS.filter(i => i.slot === slot && (all || ctx.store.owned(i.id)));
  const preview = () => { const l = { ...L() }; if (sel) l[slot] = sel; return l; };
  function setSlot(s) { slot = s; sel = L()[s]; ctx.act('focus', s); ctx.act('preview', preview()); render(); cards.scrollTop = cards.scrollLeft = 0; cards.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  function select(id) { sel = id; ctx.act('preview', preview()); for (const c of cards.children) { const on = c._id === id; c.setAttribute('aria-selected', on); if (on) c.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); } renderInfo(); }
  const locked = i => (i.level || 1) > lv();

  function render() {
    const g = SLOTS.find(s => s.id === slot).group; text(money, tl(ctx.store.data.money));
    groups.forEach(b => b.setAttribute('aria-selected', b.dataset.g === g));
    slots.replaceChildren(...SLOTS.filter(s => s.group === g).map(s => ctx.btn('slot', [icon(s.id), h('span', null, s.name)], () => setSlot(s.id), { role: 'tab', 'aria-selected': s.id === slot })));
    const more = garage && ctx.btn('card.more', [icon(all ? 'minus' : 'plus'), h('span.cname', null, all ? 'Yalnız benimkiler' : 'Dükkândakileri de göster')], () => { all = !all; render(); });
    cards.replaceChildren(...list().map(card), ...(more ? [more] : [])); renderInfo();
  }
  function card(i) {
    const own = ctx.store.owned(i.id), on = L()[slot] === i.id, lock = !own && locked(i);
    const tag = on ? h('span.tag.on', null, 'Takılı') : own ? h('span.tag.own', null, 'Senin') : lock ? h('span.tag.lock', null, icon('lock'), 'Seviye ' + i.level) : h('span.tag.price' + (i.price > ctx.store.data.money ? '.poor' : ''), null, tl(i.price));
    const c = ctx.btn('card' + (lock ? '.locked' : ''), [h('span.thumb', { svg: thumbSVG(i.id) }), h('span.cname', null, i.name), tag], () => select(i.id), { role: 'option', 'aria-selected': i.id === sel, ondblclick: () => { if (ctx.store.owned(i.id)) main(i); } }); c._id = i.id; return c;
  }
  function main(i) {
    if (L()[slot] === i.id) return;
    if (!ctx.store.owned(i.id)) { const r = ctx.store.buy(i.id); if (!r.ok) { ctx.sfx('error'); text(info._why, r.reason || 'Alınamadı'); info._why.classList.remove('shake'); void info._why.offsetWidth; info._why.classList.add('shake'); return; } ctx.sfx('buy'); }
    ctx.store.equip(i.id); ctx.act('preview', preview()); const had = info.contains(document.activeElement); render(); if (had && !ctx.touch) cards.querySelector('[aria-selected=true]')?.focus();
  }
  function renderInfo() {
    const i = byId[sel] || byId[L()[slot]], own = ctx.store.owned(i.id), on = L()[slot] === i.id, chk = own ? { ok: true } : ctx.store.canBuy?.(i.id) || { ok: !locked(i) && i.price <= ctx.store.data.money };
    const why = h('p.why', { role: 'status' }, chk.ok ? '' : chk.reason || (locked(i) ? `${i.level}. seviyede açılır` : `${tl(i.price - ctx.store.data.money)} eksik`)); info._why = why;
    const a = deriveStats(L()), b = deriveStats(preview()), keys = SHOWN[slot] || [];
    const bars = keys.length ? h('div.bars', null, keys.map(k => { const x = Math.min(100, a[k]), y = Math.min(100, b[k]), d = Math.round(y - x); return h('div.stat', null, h('span', null, STATS[k]), h('span.track', null, h('i', { style: `width:${Math.min(x, y)}%` }), d ? h('i.' + (d > 0 ? 'up' : 'down'), { style: `left:${Math.min(x, y)}%;width:${Math.abs(y - x)}%` }) : null), h('b' + (d > 0 ? '.up' : d < 0 ? '.down' : ''), null, d ? (d > 0 ? '+' : '−') + Math.abs(d) : num(y))); })) : h('p.cosmetic', null, 'Görünüş meselesi; sürüşü değiştirmez.');
    const go = on ? ctx.btn('btn.big', [icon('check'), slot === 'bike' ? 'Bindiğin bu' : 'Takılı'], () => {}, { disabled: true }) : own ? ctx.btn('btn.yellow.big', slot === 'bike' ? 'Buna bin' : 'Tak', () => main(i)) : ctx.btn('btn.big' + (chk.ok ? '.yellow' : '.poor'), 'Satın al  ' + tl(i.price), () => main(i), { 'aria-disabled': !chk.ok, 'data-sfx': chk.ok ? 'click' : 'error' });
    cls(info, 'many', keys.length > 3); info.replaceChildren(h('div.what', null, h('h3', null, i.name), i.type && h('span.type', null, i.type), h('p', null, i.desc || '')), bars, h('div.buy', null, why, go));
  }

  // Kartlar yatay şeritken fare tekeri de kaydırsın
  cards.addEventListener('wheel', e => { if (cards.scrollWidth > cards.clientWidth + 2 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); cards.scrollLeft += e.deltaY; } }, { passive: false });

  // Sahneyi çevir: tek parmak sürükler, iki parmak ya da teker yakınlaştırır
  const ptr = new Map(); let pinch = 0;
  stage.addEventListener('pointerdown', e => { stage.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; cls(stage, 'used', true); });
  stage.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (ptr.size === 1) { ctx.act('drag', dx, dy); return; }
    const [a, b] = [...ptr.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) ctx.act('zoom', (l - pinch) / 40); pinch = l;
  });
  const up = e => { ptr.delete(e.pointerId); pinch = 0; }; stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); ctx.act('zoom', -Math.sign(e.deltaY) * Math.min(1.5, Math.abs(e.deltaY) / 100)); }, { passive: false });

  /** Panelin kapattığı kenarları sahneye bildir; bisiklet boş kalan alana ortalanır. */
  function resize() { const W = innerWidth, H = innerHeight, x = panel.offsetLeft, y = panel.offsetTop; if (!panel.offsetWidth) return; const wide = panel.offsetHeight > H * 0.8; ctx.act('inset', { left: 0, top: 0, right: wide ? W - x : 0, bottom: wide ? 0 : H - y }); }
  ctx.bus.on('money', () => { if (!el.hidden) text(money, tl(ctx.store.data.money)); });
  const sync = () => { resize(); ctx.act('focus', slot); ctx.act('preview', preview()); };
  return { el, resize, sync, /** Dükkân, cebe göre sıradaki koruma parçasını göstererek açılır. */
    open() { const n = !garage && ctx.missions?.nextBuy, it = n && n.ok && byId[n.id]; resize(); setSlot(it ? it.slot : slot); if (it) select(it.id); }, close() { ctx.act('preview', null); } };
}
