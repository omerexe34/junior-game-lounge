import { FACTORY, ITEMS, SLOTS, byId, choices, deriveStats, partClass, sameModel, stock, withBike, worn } from '../data/catalog.js';
import { coins, num, t } from '../i18n/index.js';
import { pictureOf, stockName } from '../models/bike-kit.js';
import { TUBE } from '../models/paint.js';
import { createSkillShelf } from './beceri.js';
import { h, text, cls, replay, reduced } from './dom.js';
import { MUD } from '../models/mud-map.js';
import { thumb, warmThumbs } from './thumbs.js';

/** Takma sözü: pantolon takılmaz, giyilir. Yazmayanlar bisikletin parçasıdır. */
const PUT = t('Wear|clothes'), STRAP = t('Wear|helmet, goggles, guards'), WORE = t('Wearing');
const VERB = { bike: t('Ride this'), paint: t('Paint it'), paint2: t('Paint it'), jersey: PUT, pants: PUT, gloves: PUT, shoes: PUT, helmet: STRAP, goggles: STRAP, camera: STRAP, armor: STRAP, pads: STRAP }, WORN = { bike: t('Riding|the bike you ride now'), jersey: WORE, pants: WORE, gloves: WORE, shoes: WORE, helmet: WORE, goggles: WORE, camera: WORE, armor: WORE, pads: WORE };
/** Künyedeki çubuklar: [ad, sürüş istatistiğinden değer]. Bisiklet beşini de gösterir, parça en çok değiştirdiği ikisini. */
const STAIRS = [t('Stairs'), s => s.susp + s.calm * 12], JUMPS = [t('Jumps'), s => s.jump], CLIMB = [t('Climbing'), s => s.accel], SPEED = [t('Speed'), s => s.speed], TRICKS = [t('Tricks'), s => (s.air + s.agility) / 2], GUARD = [t('Protection'), s => s.guard], GRIP = [t('Grip'), s => s.grip];
const RIDE = [STAIRS, JUMPS, CLIMB, SPEED, TRICKS], FEEL = [STAIRS, JUMPS, CLIMB, SPEED, [t('Tricks'), s => s.air], [t('Turning'), s => s.agility], [t('Braking'), s => s.brake], GRIP, GUARD];
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5"/></svg>';
const isPart = slot => slot in FACTORY && !/^paint/.test(slot), bikeOf = l => worn(l, 'bike');

/** Yuvada seçilebilecekler: bisiklete uyanlar, fabrikanınki başta, ötekiler ucuzdan pahalıya. Giysilerde takılmamış hâl (…_yok) listede yoktur. */
export const range = (slot, bike) => (FACTORY[slot] ? choices(bike, slot) : ITEMS.filter(i => i.slot === slot && !/_yok$/.test(i.id))).sort((a, b) => a.price - b.price);

/**
 * Çubuklar: [ad, şimdiki, sonraki], ikisi de 0..1. Bisikletin ölçeği bütün oyundur. Parçanınki kendi rafıdır: en azı üçte bir, en iyisi tam dolu; fark böyle görünür olur.
 * Yalnız görünüşü değiştiren yuvanın çubuğu yoktur.
 */
export function bars(slot, now, then) {
  const a = deriveStats(now), b = deriveStats(then), of = (list, k) => list.map(([name, f]) => [name, k(f(a)), k(f(b))]); if (slot === 'bike' || slot === 'parca') return of(RIDE, v => Math.min(1, v / 105)); if (slot === 'surucu') return of([GUARD, GRIP], v => Math.min(1, v / 100));
  const all = range(slot, bikeOf(then)).map(i => deriveStats({ ...then, [slot]: i.id })).concat(a, b), rows = FEEL.map(([name, f]) => { const v = all.map(f), lo = Math.min(...v), hi = Math.max(...v); return { name, lo, gap: hi - lo, f }; }).filter(r => r.gap > 1).sort((p, q) => q.gap - p.gap).slice(0, 2);
  return rows.map(({ name, lo, gap, f }) => [name, ...[a, b].map(s => 0.33 + 0.67 * (f(s) - lo) / gap)]);
}

const mm = v => Math.round(v * 1000);
/** Lastik dahil yarıçaptan (m) jant boyu. */
const inch = r => num(r < 0.318 ? 24 : r < 0.342 ? 26 : r < 0.3585 ? 27.5 : 29);
/** Bisikletin ölçüleri tek satırda: süspansiyon yolu, teker, kafa açısı. Arka teker küçükse ikisi de yazılır. */
export function specs({ geo: G }) {
  const front = inch(G.wheelR), rear = inch(G.wheelRr || G.wheelR), wheel = front === rear ? front : `${front}/${rear}`, angle = num(G.hta), travel = mm(G.travelF);
  return G.shock && G.travelR ? t('{travel} mm travel, {wheel} inch, {angle}°', { travel: `${travel}/${mm(G.travelR)}`, wheel, angle }) : t('{travel} mm fork, hardtail, {wheel} inch, {angle}°', { travel, wheel, angle });
}
const CLASS = { dh: t('downhill'), enduro: t('enduro'), trail: t('trail'), dirt: t('dirt jump') };

/** Boya kartının rengi: [renk, ikinci renk, yüzey]. bike: fabrika renginin sahibi. */
function shade(i, bike, frame) {
  const c = bike.colors; if (i.slot === 'paint') return [i.color || c.frame, null, i.metal ? 'metal' : i.flake ? 'sim' : i.matte || i.satin ? '' : 'cila']; if (i.slot === 'paint2') return [i.tonal ? frame : i.color || c.accent, null, i.tonal ? 'ton' : i.metal ? 'metal' : 'cila'];
  if (i.slot === 'fork') return [i.lowers, TUBE[i.tube]?.[0], 'cila']; if (i.slot === 'shock') return [i.spring || i.can, i.trim, 'cila']; if (i.slot === 'tires') return ['#26272a', i.wall, '']; return [i.color, null, i.carbon ? 'karbon' : i.metal ? 'metal' : 'cila'];
}

/**
 * Garaj ve dükkân tek yerdir: solda sehpadaki bisiklet ile sürücü (showroom.js), sağda delikli pano. Beş gözü vardır: bisikletler, boya kartları, bisikletin üstündeki parçaların asılı durduğu duvar, sürücünün giysileri, sürücünün becerileri (beceri.js).
 * Parçaya kancasından ya da bisikletin üstünden dokunulur; kamera oraya gider, o yuvanın parçaları panoya asılır. Seçilen hemen bisiklete takılıp görünür, satın alma ayrı düğmededir.
 * Sokaktaki dükkândan girilince de burası açılır; yalnız tabeladaki ad ve ilk gösterilen parça değişir.
 */
export function createGarage(ctx) {
  const store = () => ctx.store, L = () => store().data.loadout, bare = s => ITEMS.find(i => i.slot === s && /_yok$/.test(i.id)), nameOf = id => t(SLOTS.find(s => s.id === id).name);
  const WALLS = { parca: SLOTS.filter(s => s.group === 'parca'), surucu: SLOTS.filter(s => /koruma|kiyafet/.test(s.group)) }, wallOf = s => (WALLS.parca.some(q => q.id === s) ? 'parca' : WALLS.surucu.some(q => q.id === s) ? 'surucu' : s === 'paint2' ? 'paint' : s);
  let place = t('Garage'), slot = 'bike', sel = null, tried = {}; // slot: açık yuva ya da duvarın adı; tried: boya sekmesinde denenen iki renk, biri seçilirken öbürü bisiklette kalır
  const sign = h('span', null, place), money = ctx.btn('cuzdan', '', () => ctx.open('coins')), soap = ctx.btn('cuzdan', t('Wash|the muddy bike'), rinse), fill = h('i'), wait = h('div.kurulum', { hidden: true }, h('b', null, t('Turning the lights on')), h('span', null, fill)), stage = h('div.sahne', { 'aria-hidden': 'true' }, wait);
  const names = h('nav.raf.scroll', { role: 'tablist', 'aria-label': t('Garage') }), items = h('div.asili.scroll'), swatches = h('div.renkler', { role: 'listbox', 'aria-label': t('Colour') }), acts = h('div.yap'), board = h('div.pano', null, names, items, swatches, acts), label = h('div.kunye');
  const el = h('section.screen.garaj', { role: 'dialog', 'aria-label': t('Garage') }, stage, h('header.ust', null, ctx.btn('geri', sign, () => { if (!up()) ctx.back(); }, { 'aria-label': t('Back'), 'data-sfx': 'close' }), soap, money), board, label);
  /** Çamur yarım saniyede akıp gider. */
  function rinse() { soap.hidden = true; const step = () => { MUD.multiplyScalar(0.88); if (MUD.x + MUD.y + MUD.z > 0.02) requestAnimationFrame(step); else MUD.set(0, 0, 0); }; step(); }
  const tabs = [['bike', t('Bike')], ['paint', t('Paint')], ['parca', t('Parts')], ['surucu', t('Rider')], ['beceri', t('Skills')]].map(([id, name]) => { const b = ctx.btn('rad', name, () => go(id), { role: 'tab' }); b._s = id; return b; }); names.append(...tabs);

  // Künye bir kez kurulur: çubuklar yeni parçada yerinden kayarak değişsin
  const title = h('h3'), desc = h('p'), note = h('p.olcu'), rows = RIDE.map(() => { const q = { name: h('span'), now: h('i'), gap: h('i.pay') }; q.el = h('div', null, q.name, h('b', null, q.now, q.gap)); return q; }), chart = h('div.cubuklar', null, rows.map(r => r.el));
  const shelf = createSkillShelf(ctx, { items, acts, title, desc, note, chart, bar: rows[0] }), skills = () => slot === 'beceri'; label.append(title, desc, note, chart); // yapılacak iş künyede değil, panonun dibinde: her ekrandaki gibi sağ başparmağın altında

  /** Bisiklette denenen hâl. Satın alınmamış bisiklet fabrika donanımıyla, alınmış olan kendi kurulumuyla görünür. */
  const preview = () => (slot === 'bike' ? (sel === L().bike ? L() : withBike(L(), sel, store().data.builds[sel])) : WALLS[slot] || skills() ? L() : { ...L(), ...tried, [slot]: sel });
  const bike = () => bikeOf(L()), on = id => (worn(L(), byId[id].slot).id === id) || L()[byId[id].slot] === id, smooth = () => (reduced() ? 'auto' : 'smooth');
  /** Panoda asılı modeller: aynı parçanın renkleri tek kancadadır. Bu bisiklete olmayan ama senin olan parçalar en sonda, soluk durur. */
  function models() {
    const list = slot === 'bike' ? range(slot).sort((a, b) => store().owned(b.id) - store().owned(a.id)) : range(slot, bike()), out = []; for (const i of list) { const g = out.find(g => sameModel(g[0], i)); if (g && isPart(slot)) g.push(i); else out.push([i]); }
    if (isPart(slot)) for (const i of ITEMS) if (i.slot === slot && i.price > 0 && store().owned(i.id) && !list.includes(i) && stock(bike(), slot) !== i) out.push([i]); return out;
  }
  /** Modelin kancadaki rengi: takılı olan, yoksa seçili olan, yoksa senin olan. */
  const face = g => g.find(i => on(i.id)) || g.find(i => i.id === sel) || g.find(i => store().owned(i.id)) || g[0], suits = i => !isPart(slot) || i.id === FACTORY[slot] || choices(bike(), slot).includes(i);
  const chosen = () => items.querySelector('[aria-selected=true]');

  /** Sekme, kanca ya da dokunulan parça: s bir yuva ya da duvar. */
  function go(s, id) {
    const wall = wallOf(s); if (wall !== 'paint') tried = {}; if (skills() && s !== 'beceri') shelf.leave(); slot = s; sel = WALLS[s] || skills() ? null : id || tried[s] || L()[s]; if (sel && /_yok$/.test(sel)) sel = range(s, bike())[0].id; text(sign, WALLS[s] || wall === s || wall === 'paint' ? place : nameOf(s)); ctx.act('focus', skills() ? 'surucu' : s); ctx.act('preview', preview()); render(); items.scrollTop = 0; chosen()?.scrollIntoView({ block: 'nearest' });
    for (const b of tabs) { b.setAttribute('aria-selected', b._s === wall); if (b._s === wall) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  /** Yuvadan duvara döner; duvardaysa false. */
  function up() { const w = wallOf(slot); if (w === slot || !WALLS[w]) return false; const from = slot; go(w); if (!ctx.touch) [...items.children].find(c => c._id === from)?.focus(); return true; }
  function select(id) { sel = id; if (/^paint/.test(slot)) tried[slot] = id; ctx.act('preview', preview()); if (slot === 'hub') ctx.act('spinHub', id); render(); chosen()?.scrollIntoView({ block: 'nearest', behavior: smooth() }); }

  const tag = (i, lock) => (lock ? h('span.fiyat', null, t('Level {n}', { n: i.level })) : store().owned(i.id) ? h('span.senin', null, t('Yours')) : h('span.fiyat' + (store().purse < store().cost(i.id) ? '.az' : ''), null, i.slot === 'bike' && store().cost(i.id) < i.price && h('s', null, num(i.price)), coins(store().cost(i.id)))), locked = i => !store().owned(i.id) && !store().open(i);
  function hang(g) {
    const i = face(g), lock = g.every(locked), fit = suits(i), picked = g.some(q => q.id === sel);
    const c = ctx.btn('urun' + (lock || !fit ? '.kilit' : ''), [thumb(pictureOf(i, bike())), on(i.id) ? h('span.takili', null, WORN[slot] || t('Fitted|part')) : tag(i, lock)], () => select(i.id), { role: 'option', 'aria-selected': picked, 'aria-label': fullName(i), ondblclick: () => { if (store().owned(i.id) && fit) take(i); } });
    c._id = i.id; return c;
  }
  /** Duvardaki kanca: yuvada şimdi takılı olan. Boş kanca boş durur. */
  function peg({ id, name }) { const i = worn(L(), id), none = /_yok$/.test(i.id), c = ctx.btn('urun.kanca', [none ? h('span.thumb') : thumb(pictureOf(i, bike())), h('span.ad', null, t(name))], () => go(id), { 'aria-label': none ? t(name) : `${t(name)}: ${fullName(i)}` }); c._id = id; return c; }
  /** Boya kartı: üstte renk, altta beyaz şeritte fiyatı; takılı olanın şeridi emayedir. */
  function card(i) {
    const [a, b, coat] = shade(i, bike(), shade(byId[tried.paint || L().paint], bike())[0]), own = store().owned(i.id), here = on(i.id);
    const c = ctx.btn('renk' + (locked(i) ? '.kilit' : ''), [h('i' + (coat && '.' + coat), { style: `background-color:${a}` }, b && h('i', { style: `background:${b}` })), h('b' + (here ? '.tik' : ''), null, here ? h('i', { svg: TICK }) : own ? '' : num(store().cost(i.id)))], () => select(i.id), { role: 'option', 'aria-selected': i.id === sel, 'aria-label': fullName(i) });
    c._id = i.id; return c;
  }
  const side = s => { const i = byId[s === slot ? sel : tried[s] || L()[s]], [a, , coat] = shade(i, bike(), shade(byId[(slot === 'paint' ? sel : tried.paint) || L().paint], bike())[0]); return ctx.btn('yuz', [h('i' + (coat && '.' + coat), { style: `background-color:${a}` }), h('span', null, s === 'paint' ? t('Frame') : nameOf(s))], () => go(s), { 'aria-pressed': s === slot }); };

  function render() {
    text(money, coins(store().purse)); if (skills()) { cls(items, 'duvar', false); cls(items, 'boyalar', false); cls(items, 'cok', false); swatches.replaceChildren(); shelf.draw(); return; } const wall = WALLS[slot], paint = /^paint/.test(slot), group = !wall && isPart(slot) && models().find(g => g.some(i => i.id === sel)); cls(items, 'duvar', wall); cls(items, 'boyalar', paint);
    items.replaceChildren(...(wall ? wall.filter(s => !isPart(s.id) || choices(bike(), s.id).length > 1).map(peg) : paint ? [h('div.iki', null, side('paint'), side('paint2')), ...range(slot, bike()).map(card)] : models().map(hang)));
    cls(items, 'cok', wall && items.childElementCount > 9); if (wall) items.removeAttribute('role'); else items.setAttribute('role', 'listbox'); swatches.replaceChildren(...(group && group.length > 1 ? group.map(card) : [])); describe();
  }

  /** Parçanın tam adı: fabrikanınki bisikletin taşıdığı modeldir, rengi olan parçanın rengi de yazar. */
  function fullName(i) { if (i.id === FACTORY[i.slot]) { const s = stock(bike(), i.slot); return s !== i ? t(s.name) : (isPart(i.slot) && stockName(bike(), i.slot)) || t(i.name); } return t(i.name) + (i.tone ? `, ${t(i.tone)}` : ''); }

  /** Seçilenin künyesi: adı, ne işe yaradığı, sürüşte neyi değiştirdiği. Yapılacak bir şey yoksa düğmesi de yoktur. */
  function describe() {
    const wall = WALLS[slot], i = wall ? bike() : byId[sel], D = store().data, own = store().owned(i.id), here = wall || on(i.id), off = here && !wall && bare(slot), fit = wall || suits(i), price = own || wall ? 0 : store().cost(i.id), chk = own || wall ? { ok: true } : store().canBuy(i.id);
    text(title, wall && slot === 'surucu' ? t('Your gear') : fullName(i)); text(desc, slot === 'surucu' ? t('Tap the rider or a hook') : wall ? t('Tap the bike or a hook') : i.desc ? t(i.desc) : ''); desc.hidden = !desc.textContent; text(note, !fit ? t('Fits: {bikes}', { bikes: i.fits.map(c => CLASS[c]).join(', ') }) : i.geo && slot === 'bike' ? specs(i) : ''); note.hidden = !note.textContent;
    const list = fit ? bars(slot, L(), preview()) : []; chart.hidden = !list.length; for (const [n, r] of rows.entries()) { const q = list[n]; r.el.hidden = !q; if (!q) continue; const [name, a, b] = q; text(r.name, name); r.now.style.transform = `scaleX(${Math.min(a, b).toFixed(3)})`; r.gap.style.transform = `translateX(${(Math.min(a, b) * 100).toFixed(1)}%) scaleX(${Math.abs(b - a).toFixed(3)})`; cls(r.gap, 'az', b < a); }
    // Kamera yalnız tam kaska takılır: açık kaskta raf bunu söyler ve tam kasklara götürür. Alınan kamera sahibinde bekler
    const open = slot === 'camera' && worn(L(), 'helmet').style !== 'full', full = open && ctx.btn('btn' + (own ? '.yellow' : ''), t('Full face helmets'), () => go('helmet', (range('helmet', bike()).filter(q => q.style === 'full').sort((a, b) => store().owned(b.id) - store().owned(a.id))[0]).id)); if (open) { text(note, t('Needs a full face helmet')); note.hidden = false; }
    // Takılı kameranın neyi çektiği burada da değişir (Settings > Camera ile aynı ayar): ekranı mı, çenenin gördüğünü mü
    const chin = D.settings.kayit === 'kask', films = slot === 'camera' && !open && !!off && !!ctx.kask?.rec.type && ctx.btn('btn', chin ? t('Film what I see') : t('Film from the chin'), () => { store().setting('kayit', chin ? 'gor' : 'kask'); describe(); }); if (films) { text(note, chin ? t('Films from the chin') : t('Films what you see')); note.hidden = false; }
    const trying = ctx.trial?.id === i.id, ride = slot === 'bike' && !own && ctx.has('tryBike') && ctx.btn('btn' + (chk.ok ? '' : '.yellow'), trying ? t('Back to the ride') : t('Try it'), () => ctx.ride(() => { if (!trying) ctx.act('tryBike', i.id); }));
    const why = !chk.ok && h('p.eksik', null, (i.level || 1) > D.level ? t('Opens at level {n}', { n: i.level }) : t('You need {money} more', { money: coins(price - D.money) }));
    const set = off ? ctx.btn('btn', t('Take off'), () => take(off)) : !here && fit && chk.ok && ctx.btn('btn.yellow', own ? VERB[slot] || t('Fit|part') : t('Buy, {money}', { money: coins(price) }), () => take(i), { 'data-focus': true });
    const more = why && !((i.level || 1) > D.level) && ctx.btn('btn', t('Get coins'), () => ctx.open('coins'));
    acts.replaceChildren(...[why, more, full, films, ride, set].filter(Boolean)); if (!wall) chosen()?.scrollIntoView({ block: 'nearest' }); // düğme gelince liste kısalır, seçilen altında kalmasın
  }
  /** Tak; senin değilse önce satın al. */
  function take(i) {
    if (!store().owned(i.id)) { if (!store().buy(i.id).ok) { ctx.sfx('error'); replay(acts, 'shake'); return; } ctx.sfx('buy'); ctx.buzz(25); }
    store().equip(i.id); delete tried[slot]; if (!/_yok$/.test(i.id)) sel = i.id; const had = board.contains(document.activeElement); ctx.act('preview', /_yok$/.test(i.id) ? L() : preview()); render(); if (had && !ctx.touch) chosen()?.focus();
  }

  // Sahne: tek parmak çevirir, iki parmak ya da teker yakınlaştırır, kısa dokunuş o parçayı açar
  let tap = null; const still = 9;
  stage.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; try { stage.setPointerCapture(e.pointerId); } catch { /* parmak çoktan kalkmış */ } ctx.act('look', 'down', e.pointerId, e.clientX, e.clientY); tap = tap ? null : [e.clientX, e.clientY, performance.now()]; });
  stage.addEventListener('pointermove', e => { if (tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > still) tap = null; ctx.act('look', 'move', e.pointerId, e.clientX, e.clientY); });
  for (const ev of ['pointerup', 'pointercancel']) stage.addEventListener(ev, e => { ctx.act('look', 'up', e.pointerId); if (ev === 'pointerup' && tap && performance.now() - tap[2] < 400) touch(e.clientX, e.clientY); tap = null; });
  /** Denenen bisiklet senin değilken parçası da açılmaz: pano hep bindiğin bisikletindir. */
  function touch(x, y) { const s = (slot !== 'bike' || sel === L().bike) && ctx.act('pick', x, y); if (slot === 'hub' && (!s || /hub|rims|tires|rotor/.test(s))) { ctx.act('spinHub', sel); return; } /* tekere dokunan onu yeniden döndürür */ if (!s || s === slot || (s === 'paint' && slot === 'paint2')) return; ctx.sfx('click'); go(s); }
  stage.addEventListener('wheel', e => { e.preventDefault(); ctx.act('zoom', -Math.sign(e.deltaY) * Math.min(1.5, Math.abs(e.deltaY) / 100)); }, { passive: false });

  /** Panonun ve künyenin kapattığı kenarları sahneye bildir; bisiklet boş kalan alanın ortasında durur. Künye büyüyüp küçülünce bisiklet oynamasın diye payı sabittir. */
  function resize() {
    if (!board.offsetWidth) return; const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), side = board.offsetLeft > 0, right = side ? innerWidth - board.offsetLeft : 0, bottom = side ? 7 * rem : innerHeight - label.offsetTop;
    wait.style.right = right + 'px'; wait.style.bottom = bottom + 'px'; ctx.act('inset', { left: 0, top: 1.5 * rem, right, bottom });
  }
  ctx.bus.on('money', () => { if (!el.hidden) { text(money, coins(store().purse)); if (skills()) shelf.draw(); } });
  return {
    el, resize, sync() { resize(); ctx.act('focus', skills() ? 'surucu' : slot); ctx.act('preview', preview()); }, esc: up,
    /** from 'beceri': beceri rafı. 'shop': sokaktaki dükkândan girildi, cebe göre sıradaki koruma parçası gösterilir. */
    open(from) { warmThumbs(); soap.hidden = MUD.x + MUD.y + MUD.z < 0.08; if (from) place = from === 'shop' ? t('Shop') : t('Garage'); const n = from === 'shop' && ctx.missions?.nextBuy, it = byId[from] || n && n.ok && byId[n.id]; go(from === 'beceri' ? from : it ? it.slot : slot, it?.id); resize(); },
    close() { tried = {}; ctx.act('preview', null); items.replaceChildren(); swatches.replaceChildren(); }, // resimler bellekte kalmasın
    /** Oda kuruluyor (0..1): sahnenin yerinde ne kadar kaldığı görünür, bitince kalkar. */
    wait(k) { fill.style.transform = `scaleX(${k})`; if (wait.hidden !== k >= 1) { wait.hidden = k >= 1; cls(stage, 'kapali', k < 1); } },
  };
}
