import { SLOTS, ITEMS, byId, deriveStats, withBike } from '../data/catalog.js';
import { coins, num, t } from '../i18n/index.js';
import { h, text, cls, replay, reduced } from './dom.js';
import { thumb, warmThumbs } from './thumbs.js';

/** Takma sözü: pantolon takılmaz, giyilir. Yazmayanlar bisikletin parçasıdır. */
const PUT = t('Wear|clothes'), STRAP = t('Wear|helmet, goggles, guards'), WORE = t('Wearing');
const VERB = { bike: t('Ride this'), paint: t('Paint it'), jersey: PUT, pants: PUT, gloves: PUT, shoes: PUT, helmet: STRAP, goggles: STRAP, armor: STRAP, pads: STRAP }, WORN = { bike: t('Riding|the bike you ride now'), paint: t('On now|paint'), jersey: WORE, pants: WORE, gloves: WORE, shoes: WORE, helmet: WORE, goggles: WORE, armor: WORE, pads: WORE };
/** Bölmenin sürüşte neyi değiştirdiği: [ad, kuşanılandan değer]. Yazmayan bölme yalnız görünüştür. */
const DIFF = {
  bike: [[t('Stairs'), s => s.susp], [t('Jumps'), s => s.jump], [t('Climbing'), s => s.accel], [t('Speed'), s => s.speed], [t('Tricks'), s => (s.air + s.agility) / 2]],
  brakes: [[t('Braking'), s => s.brake]], tires: [[t('Grip'), s => s.grip * 1.33], [t('Speed'), s => s.speed * 3]], shoes: [[t('Grip'), s => s.grip * 2]],
  helmet: [[t('Protection'), s => s.guard]], armor: [[t('Protection'), s => s.guard]], pads: [[t('Protection'), s => s.guard]],
};
/** Seçilenle şimdikinin farkı, büyükten küçüğe en çok dört: [ad, -3..3]. Rakam yerine bir, iki ya da üç ok. */
export function compare(slot, now, then) {
  const a = deriveStats(now), b = deriveStats(then);
  return (DIFF[slot] || []).map(([name, f]) => [name, f(b) - f(a)]).filter(d => Math.abs(d[1]) >= 5).sort((p, q) => Math.abs(q[1]) - Math.abs(p[1])).slice(0, 4)
    .map(([name, d]) => [name, Math.sign(d) * (Math.abs(d) < 18 ? 1 : Math.abs(d) < 40 ? 2 : 3)]);
}

const mm = v => Math.round(v * 1000);
/** Lastik dahil yarıçaptan (m) jant boyu. */
const inch = r => num(r < 0.318 ? 24 : r < 0.342 ? 26 : r < 0.3585 ? 27.5 : 29);
/** Bisikletin ölçüleri tek satırda: süspansiyon yolu, teker, kafa açısı. Arka teker küçükse ikisi de yazılır. */
export function specs({ geo: G }) {
  const front = inch(G.wheelR), rear = inch(G.wheelRr || G.wheelR), wheel = front === rear ? front : `${front}/${rear}`, angle = num(G.hta), travel = mm(G.travelF);
  return G.shock && G.travelR ? t('{travel} mm travel, {wheel} inch wheels, {angle}°', { travel: `${travel}/${mm(G.travelR)}`, wheel, angle }) : t('{travel} mm fork, hardtail, {wheel} inch wheels, {angle}°', { travel, wheel, angle });
}
const arrows = n => `<svg viewBox="0 0 ${Math.abs(n) * 11} 10" style="width:${Math.abs(n) * 0.68}rem" aria-hidden="true">${[...Array(Math.abs(n)).keys()].map(i => `<path d="${n > 0 ? `M${i * 11 + 0.5} 9.5l4.5-9 4.5 9z` : `M${i * 11 + 0.5} .5l4.5 9 4.5-9z`}"/>`).join('')}</svg>`;

/**
 * Garaj ve dükkân tek yerdir: solda bisiklet ile sürücü (showroom.js), sağda delikli pano. Önce senin olanlar asılıdır, ötekilerin ipinde fiyatı vardır.
 * Sokaktaki dükkândan girilince de burası açılır; yalnız tabeladaki ad ve ilk gösterilen parça değişir.
 */
export function createGarage(ctx) {
  const store = () => ctx.store, L = () => store().data.loadout, bare = s => ITEMS.find(i => i.slot === s && /_yok$/.test(i.id)); let slot = 'bike', sel = null;
  const sign = h('span', null, t('Garage')), money = h('b.cuzdan'), fill = h('i'), wait = h('div.kurulum', { hidden: true }, h('b', null, t('Turning the lights on')), h('span', null, fill)), stage = h('div.sahne', { 'aria-hidden': 'true' }, wait);
  const names = h('nav.raf.scroll', { role: 'tablist', 'aria-label': t('Part') }), items = h('div.asili.scroll', { role: 'listbox', 'aria-label': t('Items') }), board = h('div.pano', null, names, items), label = h('div.kunye');
  const el = h('section.screen.garaj', { role: 'dialog', 'aria-label': t('Garage') }, stage, h('header.ust', null, ctx.btn('geri', sign, () => ctx.back(), { 'aria-label': t('Back'), 'data-sfx': 'close' }), money), board, label);
  const tabs = SLOTS.map(s => { const b = ctx.btn('rad', t(s.name), () => setSlot(s.id), { role: 'tab' }); b._s = s.id; return b; }); names.append(...tabs);

  const preview = () => (slot === 'bike' && sel && !store().owned(sel) ? withBike(L(), sel) : { ...L(), ...(sel && { [slot]: sel }) }); // satın alınmamış bisiklet fabrika donanımıyla görünür
  const list = () => ITEMS.filter(i => i.slot === slot && !/_yok$/.test(i.id)).sort((a, b) => store().owned(b.id) - store().owned(a.id) || a.price - b.price);
  const chosen = () => items.querySelector('[aria-selected=true]'), smooth = () => (reduced() ? 'auto' : 'smooth');
  function setSlot(s, id) {
    slot = s; const l = list(); sel = id || (l.some(i => i.id === L()[s]) ? L()[s] : l[0].id); ctx.act('focus', s); ctx.act('preview', preview()); render(); items.scrollTop = 0; chosen()?.scrollIntoView({ block: 'nearest' });
    for (const b of tabs) b.setAttribute('aria-selected', b._s === s); const b = tabs.find(q => q._s === s); names.scrollTo({ left: b.offsetLeft - (names.clientWidth - b.offsetWidth) / 2, behavior: el.hidden ? 'auto' : smooth() });
  }
  function select(id) { sel = id; ctx.act('preview', preview()); for (const c of items.children) c.setAttribute('aria-selected', c._id === id); chosen()?.scrollIntoView({ block: 'nearest', behavior: smooth() }); describe(); }

  function hang(i) {
    const own = store().owned(i.id), on = L()[slot] === i.id, lock = !own && (i.level || 1) > store().data.level;
    const c = ctx.btn('urun' + (lock ? '.kilit' : ''), [thumb(i.id), on ? h('span.takili', null, WORN[slot] || t('Fitted|part')) : own ? null : h('span.fiyat', null, lock ? t('Level {n}', { n: i.level }) : coins(i.price))], () => select(i.id), { role: 'option', 'aria-selected': i.id === sel, 'aria-label': t(i.name), ondblclick: () => { if (store().owned(i.id)) take(i); } });
    c._id = i.id; return c;
  }
  function render() { text(money, coins(store().data.money)); items.replaceChildren(...list().map(hang)); describe(); }

  /** Seçilenin künyesi: adı, ne işe yaradığı, şimdikinden farkı, ölçüleri. Yapılacak bir şey yoksa düğmesi de yoktur. */
  function describe() {
    const i = byId[sel], own = store().owned(i.id), on = L()[slot] === i.id, off = on && bare(slot), chk = own ? { ok: true } : store().canBuy(i.id), D = store().data, diff = on ? [] : compare(slot, L(), preview());
    const trying = ctx.trial?.id === i.id, ride = slot === 'bike' && !own && ctx.has('tryBike') && ctx.btn('btn' + (chk.ok ? '' : '.yellow'), trying ? t('Back to the ride') : t('Try it'), () => ctx.ride(() => { if (!trying) ctx.act('tryBike', i.id); }));
    const why = !chk.ok && h('p.eksik', null, (i.level || 1) > D.level ? t('Opens at level {n}', { n: i.level }) : t('You need {money} more', { money: coins(i.price - D.money) }));
    const go = off ? ctx.btn('btn', t('Take off'), () => take(off)) : !on && chk.ok && ctx.btn('btn.yellow', own ? VERB[slot] || t('Fit|part') : t('Buy, {money}', { money: coins(i.price) }), () => take(i), { 'data-focus': true });
    label.replaceChildren(h('div', null, h('h3', null, t(i.name)), i.desc && h('p', null, t(i.desc)),
      diff.length ? h('p.fark', null, diff.map(([n, d]) => h('span' + (d < 0 ? '.az' : ''), { 'aria-label': d < 0 ? t('{name}: worse', { name: n }) : t('{name}: better', { name: n }) }, h('i', { svg: arrows(d) }), n))) : null, i.geo ? h('p.olcu', null, specs(i)) : null), h('div.yap', null, ...[why, ride, go].filter(Boolean)));
  }
  /** Tak; senin değilse önce satın al. */
  function take(i) {
    if (!store().owned(i.id)) { if (!store().buy(i.id).ok) { ctx.sfx('error'); replay(label, 'shake'); return; } ctx.sfx('buy'); ctx.buzz(25); }
    store().equip(i.id); const bareNow = /_yok$/.test(i.id); ctx.act('preview', bareNow ? L() : preview()); const had = label.contains(document.activeElement); render(); if (had && !ctx.touch) chosen()?.focus();
  }

  // Sahneyi çevir: tek parmak sürükler, iki parmak ya da teker yakınlaştırır
  const ptr = new Map(); let pinch = 0;
  stage.addEventListener('pointerdown', e => { stage.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
  stage.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; if (ptr.size === 1) { ctx.act('drag', dx, dy); return; }
    const [a, b] = [...ptr.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) ctx.act('zoom', (l - pinch) / 40); pinch = l;
  });
  const up = e => { ptr.delete(e.pointerId); pinch = 0; }; stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => { e.preventDefault(); ctx.act('zoom', -Math.sign(e.deltaY) * Math.min(1.5, Math.abs(e.deltaY) / 100)); }, { passive: false });
  names.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); names.scrollLeft += e.deltaY; } }, { passive: false }); // farenin tekeri adları da kaydırsın

  /** Panonun ve künyenin kapattığı kenarları sahneye bildir; bisiklet boş kalan alanın ortasında durur. Künye büyüyüp küçülünce bisiklet oynamasın diye payı sabittir. */
  function resize() {
    if (!board.offsetWidth) return; const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), side = board.offsetLeft > 0, right = side ? innerWidth - board.offsetLeft : 0, bottom = side ? 9.25 * rem : innerHeight - label.offsetTop;
    wait.style.right = right + 'px'; wait.style.bottom = bottom + 'px'; ctx.act('inset', { left: 0, top: 1.5 * rem, right, bottom });
  }
  ctx.bus.on('money', () => { if (!el.hidden) text(money, coins(store().data.money)); });
  return {
    el, resize, sync() { resize(); ctx.act('focus', slot); ctx.act('preview', preview()); },
    /** from 'shop': sokaktaki dükkândan girildi, cebe göre sıradaki koruma parçası gösterilir. */
    open(from) { warmThumbs(); if (from) text(sign, from === 'shop' ? t('Shop') : t('Garage')); const n = from === 'shop' && ctx.missions?.nextBuy, it = n && n.ok && byId[n.id]; setSlot(it ? it.slot : slot, it?.id); resize(); },
    close() { ctx.act('preview', null); items.replaceChildren(); }, // resimler bellekte kalmasın
    /** Oda kuruluyor (0..1): sahnenin yerinde ne kadar kaldığı görünür, bitince kalkar. */
    wait(k) { fill.style.transform = `scaleX(${k})`; if (wait.hidden !== k >= 1) { wait.hidden = k >= 1; cls(stage, 'kapali', k < 1); } },
  };
}
