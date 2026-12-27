import { FACTORY, ITEMS, NEED, SLOTS, byId, choices, deriveStats, frameOf, missing, needOf, plainOf, sameModel, stock, suits as suitable, whyNot, withBike, worn } from '../data/catalog.js';
import { gozOf } from '../game/aksiyon-goz.js';
import { BRAND } from '../data/markalar.js';
import { kitOf } from '../data/takim.js';
import { coins, num, t } from '../i18n/index.js';
import { lookOf, pictureOf, stockName } from '../models/bike-kit.js';
import { makeSpec } from '../models/bike-spec.js';
import { TUBE } from '../models/paint.js';
import { createSkillShelf } from './beceri.js';
import { h, text, cls, replay, reduced } from './dom.js';
import { ilerle, sayi } from './oge.js';
import { MUD } from '../models/mud-map.js';
import { thumb, warmThumbs } from './thumbs.js';

/** Takma sözü: pantolon takılmaz, giyilir. Yazmayanlar bisikletin parçasıdır. */
const PUT = t('Wear|clothes'), STRAP = t('Wear|helmet, goggles, guards'), WORE = t('Wearing');
const VERB = { bike: t('Ride this'), paint: t('Paint it'), paint2: t('Paint it'), jersey: PUT, pants: PUT, gloves: PUT, shoes: PUT, helmet: STRAP, goggles: STRAP, camera: STRAP, armor: STRAP, pads: STRAP, neck: STRAP, bag: STRAP, socks: PUT }, WORN = { bike: t('Riding|the bike you ride now'), jersey: WORE, pants: WORE, gloves: WORE, shoes: WORE, helmet: WORE, goggles: WORE, camera: WORE, armor: WORE, pads: WORE, neck: WORE, bag: WORE, socks: WORE };
/** Künyedeki sayılar: [ad, sürüş istatistiğinden değer]. Bisiklet beşini de gösterir, parça en çok değiştirdiği ikisini. */
const STAIRS = [t('Stairs'), s => s.susp + s.calm * 12], JUMPS = [t('Jumps'), s => s.jump], CLIMB = [t('Climbing'), s => s.accel], SPEED = [t('Speed'), s => s.speed], TRICKS = [t('Tricks'), s => (s.air + s.agility) / 2], GUARD = [t('Protection'), s => s.guard], GRIP = [t('Grip'), s => s.grip];
const RIDE = [STAIRS, JUMPS, CLIMB, SPEED, TRICKS], FEEL = [STAIRS, JUMPS, CLIMB, SPEED, [t('Tricks'), s => s.air], [t('Turning'), s => s.agility], [t('Braking'), s => s.brake], GRIP, GUARD];
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5 9.5 18 20 6.5"/></svg>';
/** Eksik yuvaya götüren iş. */
const CHOOSE = { fork: t('Choose a fork'), shock: t('Choose a shock'), rims: t('Choose wheels'), brakes: t('Choose brakes') };
const isPart = slot => slot in FACTORY && !/^paint/.test(slot), bikeOf = l => worn(l, 'bike');

/** Yuvada seçilebilecekler: bisiklete uyanlar, fabrikanınki başta, ötekiler ucuzdan pahalıya. Giysilerde takılmamış hâl (…_yok) listede yoktur. */
export const range = (slot, bike) => (FACTORY[slot] ? choices(bike, slot) : ITEMS.filter(i => i.slot === slot && !/_yok$/.test(i.id))).sort((a, b) => a.price - b.price);

/**
 * Sürüşü değiştiren sayılar: [ad, şimdiki, sonraki]. 100 iyi bir yarış bisikletidir, usta parça biraz üstüne çıkarır. Parçada rafın en çok oynattığı ikisi yazar; yalnız görünüşü değiştiren yuvanın sayısı yoktur.
 */
export function figures(slot, now, then) {
  const a = deriveStats(now), b = deriveStats(then), of = list => list.map(([name, f]) => [name, Math.round(f(a)), Math.round(f(b))]); if (slot === 'bike' || slot === 'parca') return of(RIDE); if (slot === 'surucu') return of([GUARD, GRIP]);
  const all = range(slot, bikeOf(then)).map(i => deriveStats({ ...then, [slot]: i.id })).concat(a, b), gap = f => { const v = all.map(f); return Math.max(...v) - Math.min(...v); };
  return of(FEEL.map(r => [r, gap(r[1])]).filter(q => q[1] > 1).sort((p, q) => q[1] - p[1]).slice(0, 2).map(q => q[0]));
}

const mm = v => Math.round(v * 1000);
/** Lastik dahil yarıçaptan (m) jant boyu. */
const inch = r => num(r < 0.318 ? 24 : r < 0.342 ? 26 : r < 0.3585 ? 27.5 : 29);
/** Bisikletin ölçüleri tek satırda: süspansiyon yolu, teker, kafa açısı. Arka teker küçükse ikisi de yazılır. */
export function specs({ geo: G }) {
  const front = inch(G.wheelR), rear = inch(G.wheelRr || G.wheelR), wheel = front === rear ? front : `${front}/${rear}`, angle = num(G.hta), travel = mm(G.travelF);
  return G.shock && G.travelR ? t('{travel} mm travel, {wheel} inch, {angle}°', { travel: `${travel}/${mm(G.travelR)}`, wheel, angle }) : t('{travel} mm fork, hardtail, {wheel} inch, {angle}°', { travel, wheel, angle });
}
/** Parçanın değişmeyen ölçüleri: [ad, sayı, birim]. Hepsi modelin kendi verisidir. */
const FACTS = {
  fork: (i, b) => [[t('Travel|suspension'), mm(b.geo.travelF), t('mm')], [t('Legs|fork tube'), mm(makeSpec(b, { fork: i }).stanchion * 2), t('mm')]], shock: (i, b) => [[t('Travel|suspension'), mm(b.geo.travelR), t('mm')]],
  camera: i => { const g = gozOf(i); return g ? [[t('View|lens'), g.aci, '°'], [t('Shake|camera'), Math.round(g.sars * 50), '%']] : []; }, // mercek ne kadar geniş, darbenin ne kadarı görüntüye geçer
  brakes: i => (i.rotor ? [[t('Disc'), mm(i.rotor), t('mm')]] : []), hub: i => (i.voice?.pts ? [[t('Clicks a turn'), i.voice.pts]] : []), rims: (i, b) => [[t('Wheel'), inch(b.geo.wheelR), t('inch')]],
};
/** Raf gözüne sığan ad: marka düşer (resimde ve künyede yazar), uzun adın ayırt eden sonu kalır. */
export function shortName(name, most = 17) {
  if (name.includes(', ')) return name.split(', ').pop(); let s = name.replace(BRAND, '').trim() || name; if (s.length > 15) s = s.replace(/ (Ultimate|Factory)(?= |$)/, '');
  const w = s.split(' '); while (w.length > 1 && w.join(' ').length > most) w.shift(); return w.join(' ');
}
const CLASS = { dh: t('downhill'), enduro: t('enduro'), trail: t('trail'), dirt: t('dirt jump') };
const WHY = { size: t('Too big for this frame'), hub: t('The hub here takes seven gears'), box: t('This bike shifts inside its frame'), one: t('This bike already has one gear'), old: t('Needs a newer frame') };
/** Bu bisiklete olmayan parçanın sözü: sınıfı tutmuyorsa takıldığı sınıflar, tutuyorsa engelin kendisi. Bindiğin bisikletin sınıfı asla 'olur' diye yazmaz. */
export const misfit = (i, bike) => WHY[whyNot(i, bike)] || t('Fits: {bikes}', { bikes: (i.fits || i.lend).map(c => CLASS[c]).join(', ') });

/** Boya kartının rengi: [renk, ikinci renk, yüzey]. bike: fabrika renginin sahibi. */
function shade(i, bike, frame) {
  const c = bike.colors; if (i.slot === 'paint') return [i.color || c.frame, null, i.metal ? 'metal' : i.flake ? 'sim' : i.matte || i.satin ? '' : 'cila']; if (i.slot === 'paint2') return [i.tonal ? frame : i.color || c.accent, null, i.tonal ? 'ton' : i.metal ? 'metal' : 'cila'];
  if (i.slot === 'fork') return [i.lowers, TUBE[i.tube]?.[0], 'cila']; if (i.slot === 'shock') return [i.spring || i.can, i.trim, 'cila']; if (i.slot === 'mech') return [i.color || i.cogs, i.trim, 'cila']; if (i.slot === 'chain') return [i.color, i.inner, 'metal']; if (i.slot === 'tires') return ['#26272a', i.wall, '']; return [i.color, i.look === 'yag' ? '#12a0b0' : i.slot === 'rims' && i.ink !== i.color ? i.nipple || i.ink || null : null, i.carbon ? 'karbon' : i.metal ? 'metal' : 'cila'];
}

/** Yanındaki parçayla aynı görünen ve aynı süren fabrika parçası: iki bisiklette de olan bir kez asılır. */
const twin = i => { const { tube, lowers, ink, spring, can, trim, color, shape, text } = lookOf(i); return [stockName(byId[i.from], i.slot), tube, lowers, ink, spring, can, trim, color, shape, text].join(); };

/**
 * Garaj ve dükkân tek yerdir: solda sehpadaki bisiklet ile sürücü (showroom.js), sağda beyaz raf. Beş gözü vardır: bisikletler, boya kartları, bisikletin üstündeki parçaların asılı durduğu duvar, sürücünün giysileri, sürücünün becerileri (beceri.js).
 * Parçaya rafından ya da bisikletin üstünden dokunulur; kamera oraya gider, o yuvanın parçaları panoya asılır. Seçilen hemen bisiklete takılıp görünür, satın alma ayrı düğmededir.
 * Toplama: yalnız kadrosu alınan bisiklet tezgâha (desk) gelir. O sırada binilen bisiklet değişmez, pano tezgâhtakinindir (L); eksik yuvalar duvarın başında durur. Sonuncusu takılınca bisiklet yere iner, binilen o olur.
 * Sokaktaki dükkândan girilince de burası açılır; yalnız tabeladaki ad ve ilk gösterilen parça değişir.
 */
export function createGarage(ctx) {
  const store = () => ctx.store, L = () => (desk ? store().dress(desk) : store().data.loadout), bare = s => ITEMS.find(i => i.slot === s && /_yok$/.test(i.id)), nameOf = id => (id === 'rims' && L().frame ? t('Wheels') : t(SLOTS.find(s => s.id === id).name));
  let desk = null, form = 'full', fresh = null; // desk: tezgâhta toplanan bisiklet; form: dükkânda bisikletin kendisi mi, yalnız kadrosu mu (frame) seçili; fresh: az önce biten bisiklet
  const WALLS = { parca: SLOTS.filter(s => s.group === 'parca'), ek: SLOTS.filter(s => s.group === 'ek'), surucu: SLOTS.filter(s => /koruma|kiyafet/.test(s.group)) }, wallOf = s => Object.keys(WALLS).find(w => WALLS[w].some(q => q.id === s)) || (s === 'paint2' ? 'paint' : s);
  let place = t('Garage'), slot = 'bike', sel = null, tried = {}, kit = null; // slot: açık yuva ya da duvarın adı; tried: boya sekmesinde denenen iki renk, biri seçilirken öbürü bisiklette kalır; kit: denenen tam takımın ürünleri (data/takim.js)
  const sign = h('span', null, place), money = ctx.btn('cuzdan', '', () => ctx.open('coins')), soap = ctx.btn('btn.bos', t('Wash|the muddy bike'), rinse), fill = ilerle(), wait = h('div.kurulum', { hidden: true }, h('b', null, t('Turning the lights on')), fill.el), stage = h('div.sahne', { 'aria-hidden': 'true' }, wait);
  const names = h('nav.raf.scroll', { role: 'tablist', 'aria-label': t('Garage') }), items = h('div.asili.scroll'), swatches = h('div.renkler.scroll', { role: 'listbox', 'aria-label': t('Colour') }), shelf = h('h3'), head = h('div.gozbas', null, shelf, swatches), coat = h('div.yuzler'), twins = h('div.segs.ikili'), acts = h('div.yap'), board = h('div.pano', null, names, head, coat, items, twins, acts);
  const el = h('section.screen.garaj', { role: 'dialog', 'aria-label': t('Garage') }, stage, h('header.ust', null, ctx.btn('geri', sign, () => { if (!up()) ctx.back(); }, { 'aria-label': t('Back'), 'data-sfx': 'close' }), soap, money), board);
  /** Çamur yarım saniyede akıp gider. */
  function rinse() { soap.hidden = true; const step = () => { MUD.multiplyScalar(0.88); if (MUD.x + MUD.y + MUD.z > 0.02) requestAnimationFrame(step); else MUD.set(0, 0, 0); }; step(); }
  const tabs = [['bike', t('Bike')], ['paint', t('Paint')], ['parca', t('Parts')], ['ek', t('Extras')], ['surucu', t('Rider')], ['beceri', t('Skills')]].map(([id, name]) => { const b = ctx.btn('rad', name, () => (slot === 'bike' && /^pa/.test(id) && store().needs(sel).length ? build(sel, id) : go(id)), { role: 'tab' }); /* rafta seçili yarım kadronun parçaları ve boyası tezgâhtadır, binilen bisikletinki değil */ b._s = id; return b; }); names.append(...tabs);

  // Künye: yüksek basamakta adı, alçağında en önemli tek söz ve açıklaması, altında sayılar. Yapılacak iş künyede değil, panonun dibinde: her ekrandaki gibi sağ başparmağın altında
  const title = h('h3'), lead = h('b'), more = h('p'), chart = h('div.rakamlar'), label = h('div.kunye', null, title, h('div.yani', null, lead, more), chart); el.append(label); const school = createSkillShelf(ctx, { items, acts, title, lead, more, chart }), skills = () => slot === 'beceri';

  /** Bisiklette denenen hâl. Satın alınmamış bisiklet fabrika donanımıyla, alınmış olan kendi kurulumuyla görünür. */
  const preview = () => (slot === 'bike' ? (store().mine(sel) ? store().dress(sel) : withBike(L(), sel, {}, form === 'frame')) : skills() ? store().data.loadout : WALLS[slot] ? L() : { ...L(), ...tried, ...(kit && Object.fromEntries(kit.map(k => [byId[k].slot, k]))), [slot]: sel });
  const mine = i => (i.slot === 'bike' ? store().mine(i.id) : store().has(i.id)), gaps = () => missing(L());
  /** Görüneni sahneye yollar. Eksik kadro tezgâhtadır; seçilip daha takılmamış parça yerinin yanında bekler. */
  function show(l = preview()) { ctx.act('bench', !skills() && (!!desk || missing(l).length > 0), desk && needOf(bike()).includes(slot) && !on(sel) ? slot : null); ctx.act('preview', l); }
  const bike = () => bikeOf(L()), on = id => (L().frame && FACTORY[byId[id].slot] ? L()[byId[id].slot] === id && !(id === FACTORY[byId[id].slot] && NEED.includes(byId[id].slot)) : worn(L(), byId[id].slot).id === id || L()[byId[id].slot] === id), smooth = () => (reduced() ? 'auto' : 'smooth');
  /** Panoda asılı modeller: aynı parçanın renkleri tek kancadadır. Bu bisiklete olmayan ama senin olan parçalar en sonda, soluk durur. */
  function models() {
    const list = slot === 'bike' ? range(slot).sort((a, b) => mine(b) - mine(a)) : isPart(slot) ? parts() : range(slot, bike()), out = []; for (const i of list) { const g = out.find(g => sameModel(g[0], i)); if (g && isPart(slot) && i.price && g[0].price) g.push(i); else out.push([i]); }
    if (isPart(slot)) for (const i of ITEMS) if (i.slot === slot && i.price > 0 && store().owned(i.id) && !list.includes(i) && stock(bike(), slot) !== i) out.push([i]); return out;
  }
  /** Yuvaya takılabilecekler: elindekiler önce (kendisininki, aldıkları, öteki bisikletlerinin fabrika parçaları), sonra dükkândakiler ucuzdan pahalıya. */
  function parts() {
    const b = bike(), frame = L().frame, plain = byId[plainOf(slot, b)], seen = new Map(), same = byId[`${FACTORY[slot]}.${b.id}`], own = !frame && same ? twin(same) : '';
    for (const i of store().spares(b.id, slot)) if (i.from && i.from !== b.id) { const k = twin(i), had = seen.get(k); if (k !== own && (!had || !on(had.id) && (on(i.id) || i.worth > had.worth))) seen.set(k, i); }
    const list = frame ? ITEMS.filter(i => i.slot === slot && suitable(i, b) && (i.price > 0 || i === plain && !NEED.includes(slot))) : choices(b, slot); for (const i of store().spares(b.id, slot)) if (!i.from && !list.includes(i) && stock(b, slot) !== i) list.push(i);
    const rank = i => (i === plain || i.id === FACTORY[slot] ? 0 : mine(i) ? 1 : 2); return list.concat(...seen.values()).sort((p, q) => rank(p) - rank(q) || p.price - q.price);
  }
  /** Modelin kancadaki rengi: takılı olan, yoksa seçili olan, yoksa senin olan. */
  const face = g => g.find(i => on(i.id)) || g.find(i => i.id === sel) || g.find(mine) || g[0], suits = i => !isPart(slot) || suitable(i, bike());
  const chosen = () => items.querySelector('[aria-selected=true]');
  /** Seçilen görünmüyorsa liste ona gider. Sıra başından hizalanır ve üstünde bir sıra daha kalır; dipteki pay son sırada da hizayı korur: hiçbir göz sekmenin altında kesik durmaz. */
  function seek(soft) {
    const c = chosen(); if (!c) return; const a = items.getBoundingClientRect(), b = c.getBoundingClientRect(), last = items.lastElementChild.getBoundingClientRect().bottom - a.top + items.scrollTop; items.style.paddingBottom = last > a.height ? a.height % b.height + 'px' : ''; const y = b.top - a.top + items.scrollTop; if (y >= items.scrollTop - 1 && b.bottom <= a.bottom + 1) return;
    items.scrollTo({ top: Math.max(0, y - (a.height >= b.height * 2 ? b.height : 0)), behavior: soft ? smooth() : 'auto' });
  }

  /** Sekme, kanca ya da dokunulan parça: s bir yuva ya da duvar. */
  function go(s, id) {
    const wall = wallOf(s); kit = null; if (wall !== 'paint') tried = {}; if (skills() && s !== 'beceri') school.leave(); if (s === 'bike') { id ||= desk; desk = null; } slot = s; sel = WALLS[s] || skills() ? null : id || tried[s] || L()[s]; if (sel && /_yok$/.test(sel)) sel = range(s, bike())[0].id; if (isPart(s) && !id && gaps().includes(s)) sel = store().bestOf(L().bike)[s] || parts()[0].id; text(sign, desk && !skills() ? t('Workbench') : place); ctx.act('focus', skills() ? school.scene : s); show(); render(); items.scrollTop = 0; seek();
    for (const b of tabs) { b.setAttribute('aria-selected', b._s === wall); if (b._s === wall) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  }
  /** Yuvadan duvara döner; duvardaysa false. */
  function up() { const w = wallOf(slot); if (desk && (w === slot || !WALLS[w])) { go('bike'); return true; } if (w === slot || !WALLS[w]) return false; const from = slot; go(w); if (!ctx.touch) [...items.children].find(c => c._id === from)?.focus(); return true; }
  function select(id) { sel = id; kit = null; if (/^paint/.test(slot)) tried[slot] = id; show(); if (slot === 'hub') ctx.act('spinHub', id); if (slot === 'bell') ctx.bus.emit('bell-try', { kind: byId[id].model }); render(); seek(true); }

  /** Yalnız kadrosu alınan bisiklet tezgâha gelir; eksiği olan yuva duvarın başındadır. */
  function build(id, wall = 'parca') { desk = id; fresh = null; go(wall); }
  /** Tezgâhtaki tamamlandıysa binilen o olur ve yere iner. */
  function done() { if (!desk || gaps().length) return false; const id = desk; if (!store().equip(id)) return false; desk = null; fresh = id; go('parca'); ctx.buzz(40); return true; }
  const listed = list => list.map(k => (k === 'rims' ? t('Wheels') : nameOf(k))).join(', ');

  const locked = i => !mine(i) && !store().open(i), price = i => { const c = store().cost(i.id); return h('span.fiyat' + (store().purse < c ? '.az' : ''), null, i.slot === 'bike' && c < i.price && h('s', null, num(i.price)), num(c)); };
  /** Gözün alt satırı: takılı, senin, kilitli ya da fiyatı. */
  const tag = (i, lock) => (on(i.id) ? h('span.takili', null, WORN[slot] || t('Fitted|part')) : lock ? h('span.senin', null, t('Level {n}', { n: i.level })) : mine(i) ? h('span.senin', null, i.slot === 'bike' && store().needs(i.id).length ? t('Frame') : t('Yours')) : price(i));
  function hang(g) {
    const i = face(g), lock = g.every(locked), fit = suits(i), picked = g.some(q => q.id === sel);
    const c = ctx.btn('urun' + (lock || !fit ? '.kilit' : '') + (i.slot === 'bike' && store().needs(i.id).length ? '.yarim' : ''), [thumb(pictureOf(i, bike())), h('span.ad', null, i.slot === 'bike' ? t(i.name) : shortName(fullName(i, true))), tag(i, lock)], () => select(i.id), { role: 'option', 'aria-selected': picked, 'aria-label': fullName(i), ondblclick: () => { if (mine(i) && fit && !store().needs(i.id).length) take(i); } });
    c._id = i.id; return c;
  }
  /** Duvardaki kanca: yuvada şimdi takılı olan. Boş kanca boş durur. */
  function peg({ id }) {
    const name = nameOf(id); if (gaps().includes(id)) { const c = ctx.btn('urun.kanca.bos', [h('span.thumb', null, '+'), h('span.ad', null, name), h('span.eksigi', null, t('Missing|part'))], () => go(id), { 'aria-label': `${name}: ${t('Missing|part')}` }); c._id = id; return c; }
    const i = worn(L(), id), none = /_yok$/.test(i.id), c = ctx.btn('urun.kanca', [none ? h('span.thumb.senin', null, t('None|worn')) : thumb(pictureOf(i, bike())), h('span.ad', null, name)], () => go(id), { 'aria-label': none ? name : `${name}: ${fullName(i)}` }); c._id = id; return c; }
  /** Boya gözü: üstte rengin kendisi, altta fiyatı; takılı olanın şeridi koyudur. plain: parçanın rengi, fiyatsız. */
  function card(i, plain) {
    const [a, b, coat] = shade(i, bike(), shade(byId[tried.paint || L().paint], bike())[0]), here = on(i.id);
    const c = ctx.btn('renk' + (locked(i) ? '.kilit' : ''), [h('i' + (coat && '.' + coat), { style: `background-color:${a}` }, b && h('i', { style: `background:${b}` })), here ? h('b.tik', { svg: TICK }) : !plain && h('b', null, tag(i, locked(i)))], () => select(i.id), { role: 'option', 'aria-selected': i.id === sel, 'aria-label': fullName(i) });
    c._id = i.id; return c;
  }
  const side = s => { const i = byId[s === slot ? sel : tried[s] || L()[s]], [a, , coat] = shade(i, bike(), shade(byId[(slot === 'paint' ? sel : tried.paint) || L().paint], bike())[0]); return ctx.btn('yuz', [h('i' + (coat && '.' + coat), { style: `background-color:${a}` }), h('span', null, s === 'paint' ? t('Frame') : nameOf(s))], () => go(s), { 'aria-pressed': s === slot }); };

  function render() {
    text(money, coins(store().purse)); if (skills()) { for (const c of ['duvar', 'boyalar', 'cok']) cls(items, c, false); head.hidden = coat.hidden = true; items.style.paddingBottom = ''; swatches.replaceChildren(); cls(title, 'uzun', false); cls(label, 'boylu', false); cls(acts, 'cift', false); school.draw(); return; } const wall = WALLS[slot], paint = /^paint/.test(slot), group = !wall && isPart(slot) && models().find(g => g.some(i => i.id === sel)); cls(items, 'duvar', wall); cls(items, 'boyalar', paint);
    head.hidden = wall || paint || slot === 'bike'; if (!head.hidden) text(shelf, nameOf(slot)); coat.hidden = !paint; coat.replaceChildren(...(paint ? [side('paint'), side('paint2')] : []));
    items.replaceChildren(...(wall ? wall.filter(s => !isPart(s.id) || choices(bike(), s.id).length > 1).sort((a, b) => (L().frame ? (NEED.indexOf(a.id) + 1 || 9) - (NEED.indexOf(b.id) + 1 || 9) : 0)).map(peg) : paint ? range(slot, bike()).map(i => card(i)) : models().map(hang)));
    cls(items, 'cok', wall && items.childElementCount > 9); if (wall) items.removeAttribute('role'); else items.setAttribute('role', 'listbox'); swatches.replaceChildren(...(group && group.length > 1 ? group.map(i => card(i, true)) : [])); describe();
    const c = swatches.querySelector('[aria-selected=true]'); if (c) swatches.scrollLeft = c.offsetLeft - (swatches.clientWidth - c.offsetWidth) / 2;
  }

  /** Parçanın tam adı: fabrikanınki bisikletin taşıdığı modeldir, rengi olan parçanın rengi de yazar (plain: yazmaz). */
  function fullName(i, plain) { if (i.from) return stockName(byId[i.from], i.slot) || t(i.name); if (i.id === FACTORY[i.slot]) { const s = stock(bike(), i.slot); return s !== i ? t(s.name) : (isPart(i.slot) && stockName(bike(), i.slot)) || t(i.name); } return t(i.name) + (i.tone && !plain ? `, ${t(i.tone)}` : ''); }

  /** Tam takım: hepsi birden sürücünün üstünde; alınacak olan, tutarı ve kaçının dolapta olduğu ödemeden önce yazar. */
  function describeKit() {
    const D = store().data, miss = kit.filter(id => !store().owned(id)), sum = store().rich ? 0 : miss.reduce((n, id) => n + store().cost(id), 0), level = Math.max(0, ...miss.filter(id => !store().open(byId[id])).map(id => byId[id].level)), all = !miss.length && kit.every(on), short = !level && store().purse < sum;
    text(title, t('Full kit')); cls(title, 'uzun', false); cls(label, 'boylu', false); text(lead, all ? t('Your whole kit') : t('{n} of {all} are yours', { n: kit.length - miss.length, all: kit.length })); text(more, t(byId[kit[0]].name)); lead.hidden = more.hidden = false;
    chart.replaceChildren(...figures('surucu', L(), preview()).map(([name, a, b]) => h('div', null, h('span', null, name), sayi(num(b), '', a !== b && (b > a ? '+' : '-') + num(Math.abs(b - a)))))); chart.hidden = false;
    const back = ctx.btn('btn', t('One item only'), () => { kit = null; ctx.act('preview', preview()); describe(); }), why = (level || short) && h('p.eksik', null, level ? t('Opens at level {n}', { n: level }) : t('You need {money} more', { money: coins(sum - D.money) }));
    const set = !all && !why && ctx.btn('ok', [h('b', null, miss.length ? t('Buy {n} items', { n: miss.length }) : t('Wear it all')), miss.length > 0 && h('span.fiyat', null, coins(sum))], () => { for (const id of miss) if (!store().buy(id).ok) { ctx.sfx('error'); replay(acts, 'shake'); render(); return; } if (miss.length) { ctx.sfx('buy'); ctx.buzz(25); } for (const id of kit) store().equip(id); ctx.act('preview', preview()); render(); }, { 'data-focus': true });
    acts.replaceChildren(...[why, back, short && ctx.btn('btn', t('Get coins'), () => ctx.open('coins')), set].filter(Boolean)); cls(acts, 'cift', !!set); seek();
  }

  /** Seçilenin künyesi: adı, en önemli tek söz, sayıları. Yapılacak bir şey yoksa düğmesi de yoktur. */
  function describe() {
    if (kit) return describeKit();
    const wall = WALLS[slot], i = wall ? bike() : byId[sel], D = store().data, own = mine(i), here = wall || on(i.id), off = here && !wall && bare(slot), fit = wall || suits(i), shop = slot === 'bike' && !own, item = shop && form === 'frame' && byId[frameOf(i.id)] || i, price = own || wall ? 0 : store().cost(item.id), chk = own || wall ? { ok: true } : store().canBuy(item.id), high = (i.level || 1) > D.level;
    const miss = wall ? gaps() : slot === 'bike' && own ? store().needs(i.id) : [], from = !wall && isPart(slot) && own && (i.from || store().origin(i.id)), plan = item !== i && store().bill(i.id), loose = item !== i || miss.length > 0; twins.hidden = !shop || !byId[frameOf(i.id)]; if (!twins.hidden) twins.replaceChildren(...[['full', t('Complete'), i.id], ['frame', t('Frame only'), frameOf(i.id)]].map(([k, name, id]) => ctx.btn('seg', [name, h('small', null, coins(store().cost(id)))], () => { form = k; show(); render(); if (!ctx.touch) twins.querySelector('[aria-pressed=true]')?.focus(); }, { 'aria-pressed': form === k })));
    const [name, tone = i.tone && t(i.tone)] = wall && slot === 'surucu' ? [t('Your gear')] : fullName(i, true).split(', '), big = (cls_, label, fn, ...rest) => ctx.btn(cls_, [h('b', null, label), ...rest], fn, { 'data-focus': true }), desc = i.desc && slot !== 'surucu' ? t(i.desc) : ''; text(title, name); cls(title, 'uzun', name.length > 17); cls(label, 'boylu', name.length > 23 || loose); cls(lead, 'eksigi', miss.length || plan.dear);
    // Kamera yalnız tam kaska takılır: açık kaskta raf bunu söyler ve tam kasklara götürür. Alınan kamera sahibinde bekler
    const open = slot === 'camera' && worn(L(), 'helmet').style !== 'full', full = open && (own ? big : ctx.btn)(own ? 'ok' : 'btn', t('Full face helmets'), () => go('helmet', (range('helmet', bike()).filter(q => q.style === 'full').sort((a, b) => store().owned(b.id) - store().owned(a.id))[0]).id));
    // Takılı kameranın neyi çektiği burada da değişir (Settings > Camera ile aynı ayar): ekranı mı, çenenin gördüğünü mü
    const chin = D.settings.kayit === 'kask', films = slot === 'camera' && !open && !!off && !!ctx.kask?.rec.type && ctx.btn('btn', chin ? t('Film what I see') : t('Film from the camera'), () => { store().setting('kayit', chin ? 'gor' : 'kask'); describe(); });
    const say = open ? t('Needs a full face helmet') : films ? (chin ? t('Films from the camera') : t('Films what you see')) : plan ? (!plan.lack.length ? t('You have every part it needs') : plan.dear ? t('With parts {money}, complete is cheaper', { money: coins(plan.total) }) : t('With parts from {money}', { money: coins(plan.total) })) : fresh && wall && fresh === i.id ? t('Your bike is ready') : miss.length && slot !== 'surucu' ? t('Missing: {parts}', { parts: listed(miss) }) : from && from !== bike().id ? t('From the {bike}', { bike: t(byId[from].name) }) : !fit ? misfit(i, bike()) : tone || '';
    text(lead, say || desc); const others = fit ? [] : ITEMS.filter(b => b.slot === 'bike' && store().mine(b.id) && suitable(i, b)).map(b => t(b.name)); text(more, plan ? [plan.lack.length && t('Missing: {parts}', { parts: listed(plan.lack) }), plan.have.length && t('You have: {parts}', { parts: listed(plan.have) })].filter(Boolean).join('. ') : i.slot === 'bike' && (slot === 'bike' || slot === 'parca') ? specs(i) : others.length ? t('Goes on your {bikes}', { bikes: others.join(', ') }) : say ? desc : ''); lead.hidden = !lead.textContent; more.hidden = !more.textContent;
    const facts = !wall && fit && FACTS[slot] ? FACTS[slot](worn(preview(), slot), bike()) : [];
    chart.replaceChildren(...(fit && !loose ? figures(slot, L(), preview()) : []).map(([name, a, b]) => h('div', null, h('span', null, name), sayi(num(b), '', a !== b && (b > a ? '+' : '-') + num(Math.abs(b - a))))), ...facts.map(([name, n, unit]) => h('div', null, h('span', null, name), sayi(typeof n === 'number' ? num(n) : n, unit)))); chart.hidden = !chart.childElementCount;
    const trying = ctx.trial?.id === i.id, ride = slot === 'bike' && !own && !(loose && chk.ok) && ctx.has('tryBike') && (chk.ok ? ctx.btn : big)(chk.ok ? 'btn' : 'ok', trying ? t('Back to the ride') : t('Try it'), () => ctx.ride(() => { if (!trying) ctx.act('tryBike', i.id); }));
    const why = !chk.ok && h('p.eksik', null, high ? t('Opens at level {n}', { n: i.level }) : t('You need {money} more', { money: coins(price - D.money) }));
    const next = desk && gaps().filter(k => k !== slot), able = miss.length && wall && Object.keys(store().bestOf(L().bike)), rest = own && slot === 'bike' && store().frame(i.id) && store().cost(i.id);
    const whole = rest > 0 && ctx.btn('btn', [t('Make it complete'), ' ', h('b', null, '+' + num(rest))], () => (store().purse < rest ? ctx.open('coins') : finish(i)));
    const step = wall && slot !== 'parca' ? null : wall ? (miss.length ? (able.some(k => miss.includes(k)) ? big('ok.tek', t('Fit my parts'), best) : big('ok.tek', CHOOSE[miss[0]], () => go(miss[0]))) : fresh === i.id ? big('ok', t('Ride'), () => ctx.ride()) : null) : desk && here && next?.length && isPart(slot) ? big('ok.tek', t('Next: {part}', { part: nameOf(next[0]) }), () => go(next[0])) : miss.length ? big('ok', t('Build it'), () => build(i.id)) : whole && here ? big('ok', t('Ride'), () => ctx.ride()) : null;
    const set = step || (off ? ctx.btn('btn', t('Take off'), () => take(off)) : !here && fit && chk.ok && ctx.btn(plan.dear ? 'btn' : 'ok', [h('b', null, own ? VERB[slot] || t('Fit|part') : t('Buy')), !own && h('span.fiyat', null, price < item.price && i.slot === 'bike' && h('s', null, num(item.price)), coins(price))], () => take(i), { 'data-focus': true }));
    const earn = why && !high && ctx.btn('btn', t('Get coins'), () => ctx.open('coins'));
    const mate = !wall && kitOf(i.id, L()), suit = mate && ctx.btn('btn', t('Full kit'), () => { kit = mate; ctx.act('preview', preview()); describe(); });
    acts.replaceChildren(...[why, earn, full, films, ride, whole, suit, set].filter(Boolean)); cls(acts, 'cift', (ride || whole || suit) && set); if (!wall) seek(); // düğme gelince liste kısalır, seçilen altında kalmasın
  }
  /** Satın alır; olmazsa sarsar. */
  function pay(id) { if (!store().buy(id).ok) { ctx.sfx('error'); replay(acts, 'shake'); return false; } ctx.sfx('buy'); ctx.buzz(25); return true; }
  /** Kadroyu komplesine çevirir: aradaki fark ödenir, alınmış parçalar üstünde kalır. */
  function finish(i) { if (pay(i.id)) { show(); render(); } }
  /** Boşluklara elindeki en iyi parçalar gider. */
  function best() { store().fitBest(L().bike); if (done()) return; show(); render(); }
  /** Tak; senin değilse önce satın al. Yalnız kadro alınınca tezgâha geçilir. */
  function take(i) {
    if (!mine(i)) { const frame = slot === 'bike' && form === 'frame' && byId[frameOf(i.id)]; if (!pay(frame ? frame.id : i.id)) return; if (frame) { build(i.id); return; } }
    store().equip(i.id, L().bike); delete tried[slot]; if (!/_yok$/.test(i.id)) sel = i.id; if (slot === 'rims' && desk) ctx.act('spinHub', L().hub); if (done()) return;
    const had = board.contains(document.activeElement); show(/_yok$/.test(i.id) ? L() : preview()); render(); if (had && !ctx.touch) chosen()?.focus();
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
    if (!board.offsetWidth) return; const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), side = board.offsetLeft > 0, right = side ? innerWidth - board.offsetLeft : 0, bottom = side ? 7.5 * rem : innerHeight - label.offsetTop;
    wait.style.right = right + 'px'; wait.style.bottom = innerHeight - label.offsetTop + 'px'; ctx.act('inset', { left: 0, top: 1.5 * rem, right, bottom });
  }
  ctx.bus.on('money', () => { if (!el.hidden) { text(money, coins(store().purse)); if (skills()) school.draw(); } });
  return {
    el, resize, sync() { resize(); ctx.act('focus', skills() ? school.scene : slot); show(); }, esc: up,
    /** from 'beceri': beceri rafı. 'shop': sokaktaki dükkândan girildi, cebe göre sıradaki koruma parçası gösterilir. */
    open(from) { warmThumbs(); soap.hidden = MUD.x + MUD.y + MUD.z < 0.08; if (from) place = from === 'shop' ? t('Shop') : t('Garage'); const n = from === 'shop' && ctx.missions?.nextBuy, it = byId[from] || n && n.ok && byId[n.id]; fresh = null; if (it) desk = null; if (desk && !store().frame(desk)) desk = null; go(from === 'beceri' ? from : it ? it.slot : slot, it?.id); resize(); },
    close() { tried = {}; kit = null; ctx.act('bench', false); ctx.act('preview', null); items.replaceChildren(); swatches.replaceChildren(); }, // resimler bellekte kalmasın
    /** Oda kuruluyor (0..1): sahnenin yerinde ne kadar kaldığı görünür, bitince kalkar. */
    wait(k) { fill.set(k); if (wait.hidden !== k >= 1) { wait.hidden = k >= 1; cls(stage, 'kapali', k < 1); } },
  };
}
