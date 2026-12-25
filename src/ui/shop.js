import { SLOTS, ITEMS, byId, deriveStats, withBike } from '../data/catalog.js';
import { h, icon, text, cls, tl, num, replay, reduced } from './dom.js';
import { thumb, warmThumbs } from './thumbs.js';

const GROUPS = [['bisiklet', 'Bisiklet', 'bike'], ['koruma', 'Koruma', 'helmet'], ['kiyafet', 'Kıyafet', 'jersey']];
const STATS = {
  speed: 'Hız', accel: 'Kalkış', jump: 'Zıplama', air: 'Hava', susp: 'Süspansiyon', agility: 'Çeviklik', brake: 'Fren', grip: 'Tutuş', guard: 'Koruma',
};
/** Her bölmede yalnız o parçanın değiştirdiği çubuklar gösterilir; geri kalanı süs. */
const SHOWN = {
  bike: ['speed', 'accel', 'jump', 'air', 'susp', 'agility'],
  brakes: ['brake'], tires: ['grip', 'speed'], helmet: ['guard'], armor: ['guard'], pads: ['guard'], shoes: ['grip'],
};
/** Bisiklet sınıfları, kolaydan serte. Katalogdaki tür adından bulunur; ilk uyan geçerlidir. */
const CLASSES = [
  ['dh', 'Downhill', /downhill|\bdh\b/i], ['fr', 'Freeride', /freeride|\bfr\b/i], ['en', 'Enduro', /enduro|all.?mountain/i],
  ['ss', 'Sokak, park', /slope|dirt|sokak 24|bmx/i], ['ht', 'Hardtail', /./],
];
const ORDER = ['ht', 'ss', 'en', 'fr', 'dh'];
export const bikeClass = b => CLASSES.find(c => c[2].test(b.type || '')) || CLASSES[4];

const comma = v => String(v).replace('.', ','), mm = v => Math.round(v * 1000) + ' mm';
/** Lastik dahil yarıçaptan (m) jant boyu. */
const inch = r => (r < 0.318 ? '24' : r < 0.342 ? '26' : r < 0.3585 ? '27,5' : '29');
/** Bisikletin gerçek ölçüleri ve fabrika donanımı: [ad, değer]. Arka teker küçükse (wheelRr) ikisi de yazılır: 29/27,5". */
export function specs({ geo: G, kit = [] }) {
  const front = inch(G.wheelR), rear = inch(G.wheelRr || G.wheelR), wheels = front === rear ? front : front + '/' + rear;
  return [
    ['Ön', mm(G.travelF)], ['Arka', G.shock && G.travelR ? mm(G.travelR) : 'Yok'], ['Teker', wheels + '"'], ['Kafa açısı', comma(G.hta) + '°'],
    ...(kit.length ? [['Fren', byId[kit[0]].kisa], ['Lastik', byId[kit[1]].kisa]] : [['Maşa', G.fork === 'dual' ? 'Çift taç' : 'Tek taç']]),
  ];
}

/** Dükkân (bütün mallar) ve garaj (senin olanlar). Arkada showroom görünür, sahne actions ile sürülür. */
export function createShop(ctx, name) {
  const garage = name === 'garage', title = garage ? 'Garaj' : 'Dükkân'; let slot = 'bike', sel = null, all = !garage;
  const money = h('b.cash'), store = () => ctx.store, L = () => store().data.loadout, locked = i => (i.level || 1) > store().data.level;
  const groups = GROUPS.map(([id, t, ic]) => ctx.btn('gtab', [icon(ic), h('span', null, t)], () => setSlot(SLOTS.find(s => s.group === id).id),
    { role: 'tab', 'data-g': id, 'aria-label': t }));
  const slots = h('div.slots.scroll', { role: 'tablist', 'aria-label': 'Parça' });
  const cards = h('div.cards.scroll', { role: 'listbox', 'aria-label': 'Ürünler' });
  const fill = h('i'), wait = h('div.opening', { hidden: true }, h('b', null, title + ' açılıyor'), h('span.track', null, fill)); // oda karelere yayılarak kurulurken (ui/room.js)
  const info = h('div.sinfo'), buy = h('div.buy'), stage = h('div.stage', { 'aria-hidden': 'true' },
    h('span.draghint', null, icon('rotate'), 'Çevirmek için sürükle'), wait);
  const back = ctx.btn('round', icon('back'), () => ctx.back(), { 'aria-label': 'Geri', title: 'Geri (Esc)' });
  const head = h('header.shophead', null, back, h('h2', null, title), money, h('div.gtabs', { role: 'tablist', 'aria-label': 'Bölüm' }, groups));
  const panel = h('div.board.shopboard', null, head, slots, cards, info, buy);
  const el = h('section.screen.shop', { role: 'dialog', 'aria-label': title }, stage, panel);
  const short = matchMedia('(max-height: 480px)'); // yatay telefon: satın alma düğmeleri bisikletin altına iner, kartlara yer açılır

  const preview = () => (slot === 'bike' && sel && !store().owned(sel) ? withBike(L(), sel) : { ...L(), ...(sel && { [slot]: sel }) }); // satın alınmamış bisiklet fabrika donanımıyla görünür
  const chosen = () => cards.querySelector('[aria-selected=true]');
  /** Seçili kartı görünür kılar; yalnız kart şeridi kayar. */
  function reveal(smooth) { chosen()?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: smooth && !reduced() ? 'smooth' : 'auto' }); }
  function setSlot(s) {
    slot = s; sel = L()[s]; ctx.act('focus', s); ctx.act('preview', preview()); render(); cards.scrollTop = cards.scrollLeft = 0; reveal();
  }
  function select(id) {
    sel = id; ctx.act('preview', preview()); for (const c of cards.children) if (c._id) c.setAttribute('aria-selected', c._id === id);
    reveal(true); renderInfo();
  }

  // --- Kartlar ---
  function list() {
    const l = ITEMS.filter(i => i.slot === slot && (all || store().owned(i.id))); if (slot !== 'bike') return l.map(card);
    const by = c => l.filter(b => bikeClass(b)[0] === c).sort((a, b) => a.price - b.price); // sınıf sınıf, ucuzdan pahalıya
    return ORDER.flatMap(c => { const q = by(c); return q.length ? [h('h3.class.c-' + c, null, h('span', null, bikeClass(q[0])[1])), ...q.map(card)] : []; });
  }
  function card(i) {
    const own = store().owned(i.id), on = L()[slot] === i.id, lock = !own && locked(i), poor = i.price > store().data.money;
    const tag = on ? h('span.tag.on', null, 'Takılı') : own ? h('span.tag.own', null, 'Senin')
      : lock ? h('span.tag.lock', null, icon('lock'), 'Seviye ' + i.level) : h('span.tag.price' + (poor ? '.poor' : ''), null, tl(i.price));
    const c = ctx.btn('card' + (lock ? '.locked' : ''), [thumb(i.id), h('span.cname', null, i.name), tag], () => select(i.id),
      { role: 'option', 'aria-selected': i.id === sel, ondblclick: () => { if (store().owned(i.id)) take(i); } });
    c._id = i.id; return c;
  }
  function render() {
    const g = SLOTS.find(s => s.id === slot).group; text(money, tl(store().data.money));
    groups.forEach(b => b.setAttribute('aria-selected', b.dataset.g === g));
    slots.replaceChildren(...SLOTS.filter(s => s.group === g).map(s =>
      ctx.btn('slot', [icon(s.id), h('span', null, s.name)], () => setSlot(s.id), { role: 'tab', 'aria-selected': s.id === slot })));
    const more = garage && ctx.btn('card.addall', [icon(all ? 'minus' : 'plus'),
      h('span.cname', null, all ? 'Yalnız benimkiler' : 'Dükkândakileri de göster')], () => { all = !all; render(); reveal(); });
    cards.classList.toggle('wide', slot === 'bike' || slot === 'paint'); cards.replaceChildren(...list(), ...(more ? [more] : [])); renderInfo(); // enine resimli kartlar daha geniş
  }

  // --- Seçilen ürün ---
  function bar(k, a, b) {
    const x = Math.min(100, a[k]), y = Math.min(100, b[k]), d = Math.round(y - x), way = d > 0 ? '.up' : d < 0 ? '.down' : '';
    const base = h('i', { style: `width:${Math.min(x, y)}%` }), gain = d ? h('i' + way, { style: `left:${Math.min(x, y)}%;width:${Math.abs(y - x)}%` }) : null;
    return h('div.stat', null, h('span', null, STATS[k]), h('span.track', null, base, gain),
      h('b' + way, null, d ? (d > 0 ? '+' : '−') + Math.abs(d) : num(y)));
  }
  function renderInfo() {
    const i = byId[sel] || byId[L()[slot]], own = store().owned(i.id), on = L()[slot] === i.id, bike = slot === 'bike',
      chk = own ? { ok: true } : store().canBuy(i.id), keys = SHOWN[slot] || [];
    const a = deriveStats(L()), b = deriveStats(preview()), trying = ctx.trial?.id === i.id;
    info.replaceChildren(h('div.what', null, h('h3', null, i.name), i.type && h('span.type', null, i.type), i.desc && h('p', null, i.desc)),
      bike ? h('dl.specs', null, specs(i).map(([k, v]) => h('div', null, h('dt', null, k), h('dd', null, v)))) : '',
      keys.length ? h('div.bars', null, keys.map(k => bar(k, a, b))) : h('p.cosmetic', null, 'Görünüş meselesi; sürüşü değiştirmez.'));
    const why = h('p.why', { role: 'status' }, chk.ok ? '' : chk.reason
      || (locked(i) ? `${i.level}. seviyede açılır` : `${tl(i.price - store().data.money)} eksik`));
    const ride = bike && !own && ctx.has('tryBike') && ctx.btn('btn.big.try', [icon('play'), trying ? 'Sürmeye dön' : 'Dene'],
      () => ctx.ride(() => { if (!trying) ctx.act('tryBike', i.id); }));
    const go = on ? ctx.btn('btn.big', [icon('check'), bike ? 'Bindiğin bu' : 'Takılı'], () => {}, { disabled: true })
      : own ? ctx.btn('btn.yellow.big', bike ? 'Buna bin' : 'Tak', () => take(i))
        : ctx.btn('btn.big' + (chk.ok ? '.yellow' : '.poor'), [h('span', null, 'Satın al'), h('b', null, tl(i.price))], () => take(i),
          { 'aria-disabled': !chk.ok, 'data-sfx': chk.ok ? 'click' : 'error' });
    cls(el, 'many', keys.length > 3); buy.replaceChildren(why, ...[ride, go].filter(Boolean));
  }
  /** Tak; senin değilse önce satın al. */
  function take(i) {
    if (L()[slot] === i.id) return;
    if (!store().owned(i.id)) {
      const r = store().buy(i.id), why = buy.querySelector('.why');
      if (!r.ok) { ctx.sfx('error'); text(why, r.reason || 'Alınamadı'); replay(why, 'shake'); return; }
      ctx.sfx('buy');
    }
    store().equip(i.id); ctx.act('preview', preview()); const had = panel.contains(document.activeElement); render(); reveal();
    if (had && !ctx.touch) chosen()?.focus();
  }

  // Kartlar yatay şeritken fare tekeri de kaydırsın
  cards.addEventListener('wheel', e => {
    if (cards.scrollWidth > cards.clientWidth + 2 && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); cards.scrollLeft += e.deltaY; }
  }, { passive: false });

  // Sahneyi çevir: tek parmak sürükler, iki parmak ya da teker yakınlaştırır
  const ptr = new Map(); let pinch = 0;
  stage.addEventListener('pointerdown', e => {
    stage.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; cls(stage, 'used', true);
  });
  stage.addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY;
    if (ptr.size === 1) { ctx.act('drag', dx, dy); return; }
    const [a, b] = [...ptr.values()], l = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) ctx.act('zoom', (l - pinch) / 40);
    pinch = l;
  });
  const up = e => { ptr.delete(e.pointerId); pinch = 0; }; stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
  stage.addEventListener('wheel', e => {
    e.preventDefault(); ctx.act('zoom', -Math.sign(e.deltaY) * Math.min(1.5, Math.abs(e.deltaY) / 100));
  }, { passive: false });

  /** Panelin ve düğmelerin kapattığı kenarları sahneye bildir; bisiklet boş kalan alana ortalanır. */
  function resize() {
    (short.matches ? el : panel).append(buy); if (!panel.offsetWidth) return;
    const W = innerWidth, H = innerHeight, wide = panel.offsetHeight > H * 0.8, right = wide ? W - panel.offsetLeft : 0, bottom = !wide ? H - panel.offsetTop : short.matches ? 58 : 0;
    wait.style.right = right + 'px'; wait.style.bottom = bottom + 'px'; ctx.act('inset', { left: 0, top: 0, right, bottom }); reveal();
  }
  ctx.bus.on('money', () => { if (!el.hidden) text(money, tl(store().data.money)); });
  return {
    el, resize, sync() { resize(); ctx.act('focus', slot); ctx.act('preview', preview()); },
    /** Dükkân, cebe göre sıradaki koruma parçasını göstererek açılır. */
    open() { warmThumbs(); const n = !garage && ctx.missions?.nextBuy, it = n && n.ok && byId[n.id]; setSlot(it ? it.slot : slot); if (it) select(it.id); resize(); },
    close() { ctx.act('preview', null); cards.replaceChildren(); }, // kart resimleri bellekte kalmasın
    /** Oda kuruluyor (0..1): sahnenin yerinde ne kadar kaldığı yazar, bitince kalkar. */
    wait(k) { fill.style.width = k * 100 + '%'; if (wait.hidden !== k >= 1) { wait.hidden = k >= 1; cls(stage, 'closed', k < 1); } },
  };
}
