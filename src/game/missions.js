import { GIFTS, SHOPPING, milestones, nextBike } from './missions-data.js';
import { createRidePurse } from './missions-ride.js';
import { createPurse } from './missions-purse.js';
import { createLineBook } from './missions-lines.js';
import { EASE, LINE_PAY, MEDALS, SIMIT_PAY, ZONE_PAY, comboFatigue, raceMedal, simitPay, transferAgain, transferBase, transferXp, zoneMedal } from './missions-econ.js';
import { raceRun, zoneRun, deliveryRun, transferRun, behindGate } from './missions-modes.js';
import { createGhostView } from './missions-ghost.js';
import { runUp } from './missions-aim.js';
import { createLane, LEAD, mileRun, MILE_AIM, onLine } from './mile.js';
import { createRivals } from './rivals.js';
import { stairRun } from './assist-lines.js';
import { createMarkers } from './markers.js';
import { createStairChain } from './zincir.js';
import { byId } from '../data/catalog.js';
import { wrap } from '../core/math.js';
import { mark, t } from '../i18n/index.js';

const RUNS = { race: raceRun, zone: zoneRun, delivery: deliveryRun, transfer: transferRun, mile: mileRun };
const NOSE = 0.8; // m: merdiveni bütün aşan uçuşta ön teker en az son basamağa basmalı
const off = () => {};
const GENTLE = 3; // ilk bu kadar inişte kapı kaçırmanın cezası da uyarısı da yok
const AHEAD = { near: 40, far: 250, up: 1, turn: 1.2, low: 6, slow: 3 }; // öneri: uzaklık aralığı (m), en çok bu kadar yukarıda, bu açının (rad) dışındaki geride sayılır; low: bu kotun altında aşağısı kalmamıştır; slow: yukarı çıkma bundan yavaşken önerilir (m/s)
const STILL = 1.2; // bu kadar saniye duran oyuncunun kesesi sayılır
const ARRIVED = 6; // bir yere yeni gelen (başlangıç, servis) oradaki kapının düğmesini bu kadar saniye görmez
const RETRY = 9; // sn: tek teker yolunda inen oyuncu bu kadar süre tek dokunuşla çizginin gerisine döner
const HOLD = 0.7; // istem, koşulu bozulunca bu kadar saniye daha basılabilir kalır
const BORED = { near: 14, age: 170, rest: 300 }; // öneri: yanında ya da yolunda bu kadar oyalanınca (sn) sırasını savar
const VISIT = { shop: 2.2, delivery: 3, race: 4.5, zone: 5.5 }; // hedefin önünden geçerken yardımın indiği hız (m/s)
const NO_MARKERS = { gates: off, target: off, transferDone: off, simitGone: off, burst: off, update: off }, NO_GHOST = { load: off, hide: off, update: off };

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** (x,y,z) noktası yaw'lı kutunun içinde mi? pad: yatay pay, dy: dikey pay (m). Basamaklara inilen kutunun zemini lo ile hi arasındadır. */
export function inBox(b, p, pad = 0.9, dy = 1.2) {
  const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), x = p.x - b.x, z = p.z - b.z;
  return p.y >= (b.lo ?? b.y) - dy && p.y <= (b.hi ?? b.y) + dy && Math.abs(x * c - z * s) <= b.w / 2 + pad && Math.abs(x * s + z * c) <= b.d / 2 + pad;
}

/**
 * Görevler, hatlar, ödüller ve dünya içi işaretler. scene verilmezse görselsiz çalışır (testler).
 * Döngü: fly(hat) -> bitiş -> result() -> sonuç kartı -> fly(sıradaki). Kazanç sürerken sessizce birikir (missions-purse.js): biten koşunun
 * kartında ya da oyuncu durunca (settle) bir kez söylenir. Kartın anını main seçer (due), finaldeki uçuş bölünmesin diye.
 * Oyuncuyu taşıyamaz, ister: bus 'goto' ({ stop: durak kimliği } ya da { x, y, z, yaw }).
 */
export function createMissions({ scene = null, world, ground, store, bus, quality = null }) {
  const D = store.data, W = { transfers: world.transfers || [], races: (world.races || []).filter(r => r.points?.length > 1), zones: world.scoreZones || [], miles: (world.miles || []).map(m => ({ ...m, lane: createLane(m) })), deliveries: world.deliveries || [], simit: world.simit || [], places: world.places || {}, stops: world.shuttleStops || [] };
  const baker = W.places.simitci || W.places.cafe || W.deliveries[0] || null;
  const markers = scene ? createMarkers({ scene, ground, quality, ...W, bezler: world.bezler || [], simitci: W.deliveries.length > 1 ? baker : null }) : NO_MARKERS, ghost = scene ? createGhostView(scene, ground) : NO_GHOST;
  // Altın dişlinin (verideki ve kayıttaki adı simit) gerçek yüksekliği: işaretler yere yakın olanları kaldırır
  const simit = markers.simit || W.simit.map(s => ({ x: s.x, y: s.y - ground.height(s.x, s.z, s.y + 0.5) < 0.7 ? s.y + 0.95 : s.y, z: s.z }));

  // Madalya eşikleri yardım düzeyine göre yumuşar. Arayüz de aynı nesneleri okur: gösterilen hedef gerçek hedeftir.
  const base = new Map(); for (const r of W.races) base.set(r, r.times0 ||= { ...r.times }); for (const z of W.zones) base.set(z, z.target0 ||= { ...z.target });
  function ease() {
    const E = EASE[D.settings.assist] || EASE.pro; for (const r of W.races) { r.times = {}; for (const m of MEDALS) if (m) r.times[m] = Math.round(base.get(r)[m] * E.race[m]); } // tam saniye: çizelgede okunur
    for (const z of W.zones) { z.target = {}; for (const m of MEDALS) if (m) z.target[m] = Math.round(base.get(z)[m] * E.zone[m] / 50) * 50; }
    for (const m of W.miles) { m.target = MILE_AIM[D.settings.assist] || MILE_AIM.pro; markers.mile?.(m.id, D.best[m.id] || 0); }
  }
  ease();

  /* ---- Görev listesi ---- */
  const list = [], items = new Map();
  // Aynı kimlik iki türde geçebilir (ör. "saatli" hem transfer hem bölge). Arayüz done[transfer] ve best[yarış/bölge] okur;
  // sayaçlar bu yüzden ayrı anahtarda, çakışan transferin görev kimliği de ön ekli tutulur.
  function add(it) { it.type = it.kind; it.key = it.kind === 'transfer' ? it.id : 'n:' + it.id; if (items.has(it.id)) it.id = it.kind + ':' + it.id; list.push(it); items.set(it.id, it); return it; }
  // Madalya: en iyi dereceden, ama bir kez alınmışsa yardım düzeyi değişince geri alınmaz ('md:' kaydı)
  const kept = it => D.done['md:' + it.id] || 0;
  const medalOf = {
    race: it => Math.max(kept(it), D.best[it.id] == null ? 0 : raceMedal(it.src.times, D.best[it.id])),
    zone: it => Math.max(kept(it), D.best[it.id] == null ? 0 : zoneMedal(it.src.target, D.best[it.id])),
  };
  medalOf.mile = medalOf.zone;
  const live = { best: { get() { return D.best[this.id] ?? null; }, enumerable: true }, count: { get() { return D.done[this.key] || 0; }, enumerable: true }, medal: { get() { return medalOf[this.kind]?.(this) || 0; }, enumerable: true }, done: { get() { return this.kind === 'race' || this.kind === 'zone' || this.kind === 'mile' ? this.medal > 0 : this.count > 0; }, enumerable: true } };
  const def = o => add(Object.defineProperties(o, live));
  for (const r of W.races) def({ id: r.id, kind: 'race', name: r.name, desc: r.desc, x: r.points[0].x, y: r.points[0].y, z: r.points[0].z, reward: LINE_PAY.first, at: behindGate(r.points[0], ground), src: r });
  for (const z of W.zones) def({ id: z.id, kind: 'zone', name: z.name, desc: '', x: z.x, y: z.y, z: z.z, reward: ZONE_PAY.money[3], at: { x: z.x, y: z.y, z: z.z, yaw: z.yaw || 0 }, src: z });
  for (const m of W.miles) { const q = m.lane.at(0), b = m.lane.at(-LEAD); def({ id: m.id, kind: 'mile', name: m.name, desc: '', x: q.x, y: q.y, z: q.z, reward: ZONE_PAY.money[3], at: b, src: m, lane: m.lane }); }
  if (W.deliveries.length > 1 && baker) def({ id: 'teslimat', kind: 'delivery', name: mark('Parcel delivery'), desc: mark('Pick up the parcels and take them to the doors in time'), x: baker.x, y: baker.y, z: baker.z, reward: 0, at: { x: baker.x, y: baker.y, z: baker.z, yaw: baker.yaw || 0 }, points: W.deliveries.filter(d => Math.hypot(d.x - baker.x, d.z - baker.z) > 5), src: baker });
  for (const t of W.transfers) def({ id: t.id, kind: 'transfer', name: t.name, desc: t.desc, difficulty: t.difficulty || 1, x: t.from.x, y: t.from.y, z: t.from.z, reward: transferBase(t), at: null, src: t });

  const lines = createLineBook({ list, ground, data: D });

  /* ---- Ortak durum ---- */
  const came = { x: 0, z: 0, set: false }, last = { x: 0, y: 0, z: 0, set: false }, tally = { transfers: 0, raceMedals: 0, raceGold: 0, zoneMedals: 0, mileMedals: 0, simit: 0 };
  let run = null, player = null, time = 0, traveled = false, revived = false, slowT = 0, blipT = 0, blipDirty = true, goal = null, goalT = 0, shopSeen = null, fresh = 0, due = null, restT = 0, openCombo = 0, counted = 0; // counted: süren kombonun kesede sayılmış puanı
  const banked = [], goals = milestones({ transfers: W.transfers.length, races: W.races.length, zones: W.zones.length, miles: W.miles.length, simit: simit.length });
  const say = (text, sub, kind = 'info') => bus.emit('toast', { text, sub: sub || undefined, kind });
  const purse = createPurse({ store, bus }), pay = purse.add, ride = createRidePurse(pay), chain = createStairChain({ store, bus, pay: (money, n) => pay(money, 0, mark('Stair to stair'), n, true) }); // en uzun zincirin boyu yazılır

  function count() {
    tally.transfers = tally.raceMedals = tally.raceGold = tally.zoneMedals = tally.mileMedals = 0; tally.simit = D.found.length;
    for (const it of list) { if (it.kind === 'transfer') tally.transfers += +it.done; else if (it.kind === 'race') { const m = it.medal; tally.raceMedals += +(m > 0); tally.raceGold += +(m === 3); } else if (it.kind === 'zone') tally.zoneMedals += +it.done; else if (it.kind === 'mile') tally.mileMedals += +it.done; }
  }
  function syncWorld() { // kayıttan işaretlere
    D.found = D.found.filter(i => i < simit.length); W.transfers.forEach((t, i) => markers.transferDone(i, !!D.done[t.id])); simit.forEach((_, i) => markers.simitGone(i, D.found.includes(i))); for (const m of W.miles) markers.mile?.(m.id, D.best[m.id] || 0); count(); goal = null; blipDirty = true;
  }

  /* ---- Görev yaşam döngüsü ---- */
  const rivals = createRivals({ ground, store, bus, count: quality?.level === 'low' ? 3 : 5 }), alone = { on: false, racing: false, place: 0, of: 0, begin: off, update: off, gap: () => null, end: () => null }; // alone: ilk iniş sessizdir, oyuncu tek başına iner
  const ctx = { store, bus, markers, ghost, rivals, ground, lines, gentle: false, say, finish, fail, close, leave, begin, medal };
  function close() { run = null; if (ctx.rivals.friends) ctx.rivals.end(); if (rivals.on && rivals.phase !== 'after') rivals.end(); markers.gates(null); ghost.hide(); blipDirty = true; goalT = 0; }
  /** flying: hat tepesinden, yuvarlanırken başlar (fly); sürmekte olan görev o zaman sessizce kapanır, yukarı çıkmak zaten bilerek yapılır. */
  /** field: yanındakiler rakipler değilse kim (race-room.js). */
  function start(id, flying = false, field = null) {
    const it = items.get(id); if (!it) return null; if (run) { if (run.free || flying || field) close(); else abort(); }
    if (it.kind === 'delivery' && !it.points.length) return null;
    ctx.gentle = lines.total() < GENTLE; ctx.rivals = field || (lines.total() ? rivals : alone); run = RUNS[it.kind](ctx, it, flying); blipDirty = true; if (!run.free) bus.emit('mission', { state: 'start', id, name: it.name, kind: it.kind, friends: !!field }); return run;
  }
  /** Tek teker yolu: kart da kayıp da yok, yalnız metre söylenir; çizginin gerisine dönmek bir dokunuştur. */
  function leave(text, sub, kind) { const it = run.item; close(); if (!text) return; say(text, sub, kind); retry.it = it; retry.t = time + RETRY; retry.out.text = t('Start again'); check(); }
  function begin() { retry.it = null; bus.emit('mile', { phase: 'start', id: run.item.id }); }
  function medal(k) { bus.emit('mile', { phase: 'medal', id: run.item.id, k }); }
  const retry = { it: null, t: 0, back: '', out: { text: '', run() { const a = retry.it?.at; if (!a) return; retry.back = retry.it.id; retry.it = null; bus.emit('goto', { x: a.x, y: a.y, z: a.z, yaw: a.yaw }); } } };
  function finish({ money = 0, xp = 0, parts, medal = null, ...rest }) {
    const it = run.item; D.done[it.key] = it.count + 1; if (it.kind === 'race') lines.rode(it.id); close(); for (const [label, m] of parts) pay(m, 0, label); pay(0, xp, ''); const P = player?.pos; if (P) markers.burst(P.x, P.y + 1.8, P.z);
    due = { kind: it.kind, id: it.id, name: it.name, medal, fail: '', wet: (player?.wet || 0) > 0.4, ...rest }; bus.emit('mission', { state: 'win', id: it.id, name: it.name, kind: it.kind, medal, time: null, reward: money, ...rest }); store.touch(); check();
  }
  /** card: koşu kendi süresiyle bitti, sonuç kartı yine açılır; yarıda bırakılan ya da bozulan koşu yalnız bildirilir. */
  function fail(reason, card = false, rest = {}) {
    const it = run.item; close(); rested.set(it.id, time + BORED.rest / 2); if (card) due = { kind: it.kind, id: it.id, name: it.name, medal: null, fail: reason, ...rest };
    bus.emit('mission', { state: 'fail', id: it.id, name: it.name, kind: it.kind, reason, medal: null, time: null, reward: 0 }); if (!card) say(t(it.name), reason, 'bad'); store.touch();
  }
  /** Oyuncu kendisi bıraktı: ceza da ödül de yok. */
  function abort(why = '') { if (!run) return; const it = run.item, quiet = run.free; close(); if (!quiet) { bus.emit('mission', { state: 'cancel', id: it.id, name: it.name, kind: it.kind }); say(t('You gave up'), why || t(it.name)); } }
  /** Başlangıcına hiç uğramadan ya da uğrayıp başka yere giden oyuncu vazgeçmiş sayılır: yanlışlıkla alınan görev peşinden sürüklemez. */
  function drift(p) {
    if (!run || run.free || run.phase !== 'goto' || !run.at) return; const d = flat(run.at, p.pos); run.near = Math.min(run.near ?? 1e9, d);
    if (d > run.near + (run.near < 15 ? 45 : 130)) { rested.set(run.item.id, time + BORED.rest / 2); abort(t('You rode away from the start')); }
  }

  /* ---- Kesenin sayılması ---- */
  /** Kumbaranın bisikleti: { bike, name, price, left: kalan para, k: 0..1, level: açılacağı seviye ya da 0 }; hepsi alındıysa null. */
  function piggy() { const b = !store.rich && nextBike(D); return b && { bike: b.id, name: b.name, price: store.cost(b.id), left: Math.max(0, store.cost(b.id) - D.money), k: Math.min(1, D.money / store.cost(b.id)), level: b.level > D.level ? b.level : 0 }; }
  /**
   * Biten koşunun sonucu, sonuç kartı için: { kind, id, name, medal, fail, time | score, before, points, money, parts: [{ label, money }] (çoktan aza), best, aim, gift, next, up, wet: ıslak yolda bitti }.
   * aim: alınmamış bir üst madalya { medal, at: süresi ya da puanı }. gift: hediye parça, yeni seviye ya da kilometre taşı (yalnız biri). next: kumbara. up: sıradaki hat.
   * Para sayılırken tell(sonuç) çağrılır. quiet: kart açılmayacak (başlığa dönülüyor), sesi de çıkmaz.
   */
  function result(quiet = false) {
    if (!due) return null; const r = due, it = items.get(r.id), top = MEDALS[it.medal + 1], goal = it.src.times || it.src.target; due = null; countOpen(); r.bag = purse.close();
    r.points = r.score ?? r.bag.combo; r.money = r.bag.money; r.parts = r.bag.parts.sort((a, b) => b.money - a.money); r.best = D.best[r.id] ?? null; r.aim = goal && top ? { medal: top, at: goal[top] } : null; r.gift = present(r); const l = lines.next(); r.up = l && { id: l.id, name: l.name, drop: l.drop };
    r.next = piggy(); r.wheelie = Math.floor(longest); longest = 0; if (!quiet) bus.emit('result', r); return r;
  }
  /** Sırası gelmiş, verilmemiş ilk hediye: uygulama kart açılmadan kapandıysa sonraki kartta gelir. */
  function present(r) {
    const n = lines.total(), it = r.kind === 'race' && !r.fail ? GIFTS.find((g, i) => g && i <= n && !D.done['hediye_' + g.slot]) : null, { level, mark: stone } = r.bag;
    if (it) { D.done['hediye_' + it.slot] = 1; if (!D.owned.some(id => byId[id].slot === it.slot && byId[id].price >= it.price) && store.gift(it.id)) return { kind: 'item', id: it.id, name: it.name }; }
    return level ? { kind: 'level', level } : stone ? { kind: 'mark', name: stone.name } : null;
  }
  /** Süren kombo da sayılır (final atlayışının hareketi karta yetişsin); sonradan yazılınca yalnız artanı ödenir. */
  function countOpen() { chain.bank(); if (openCombo > counted) { purse.combo(openCombo, 1, counted); counted = openCombo; } }
  /** Koşu dışında biriken: oyuncu durunca ya da bir ekran açılınca bir kez söylenir. */
  function settle() { chain.bank(); if (due || run && !run.free) return; countOpen(); if (!purse.waiting) return; const bag = purse.close(); purse.tell(bag); if (bag.mark) say(t('Goal reached'), t(bag.mark.name), 'good'); }

  /* ---- Transfer ---- */
  function onLand(e) {
    if (e.quality === 'crash' || (player && player.mode === 'walk')) return;
    store.stat('air', e.airTime || 0, 'max'); if (e.airTime > 0.3) store.stat('drop', Math.max(0, e.drop || 0), 'max'); if (e.quality === 'perfect') store.stat('perfect', 1); store.stat('tricks', e.tricks?.length || 0);
    if (!run || run.free) ride.land(time, e); if (!e.from || !(e.airTime > 0.22)) return;
    let hit = null; for (const t of W.transfers) if ((inBox(t.from, e.from) && inBox(t.to, e.pos, t.feat ? NOSE : 0.9, 1.4) || D.settings.assist === 'kolay' && nearly(t, e)) && !(t.el && player && !(player.lift.own && player.lift.t < e.airTime + 0.35)) && (!hit || transferBase(t) > transferBase(hit))) hit = t;
    const link = chain.land(e); if (hit) award(hit, link); // merdivene inen transferin sesi ve sözü zincirindir
  }
  /** Kolayda boşluğu gerçekten geçen sayılır: kutunun biraz dışına inmek ya da dudaktan bir adım önce zıplamak ödülü yakmaz (early: merdivenden kırılan kalkışta basamaklardan uçmak da sayılır, o kadar m daha geriden). */
  function nearly(t, e) {
    if (t.el || !inBox(t.from, e.from, 2.2 + (t.early || 0), 1.6) || !inBox(t.to, e.pos, 2, 2.4)) return false;
    const dx = e.pos.x - e.from.x, dz = e.pos.z - e.from.z, l = Math.hypot(dx, dz); return l > 0.6 * flat(t.from, t.to) && dx * Math.sin(t.from.yaw) + dz * Math.cos(t.from.yaw) > 0.88 * l;
  }
  function award(t, link) {
    const n = D.done[t.id] || 0, diff = t.difficulty || 1, first = n === 0, reward = first ? transferBase(t) : 0; // tekrarın ödülü bir Coin etmez: sürüşün kavanozunda birikir
    D.done[t.id] = n + 1; store.stat('transfers', 1); markers.transferDone(W.transfers.indexOf(t), true);
    if (!first) ride.small(transferAgain(diff, n)); pay(reward, transferXp(diff, n), mark('Transfer'), 1);
    bus.emit('transfer', { id: t.id, name: t.name, reward, first, difficulty: diff, link, size: t.size || 0, points: (first ? 200 + 100 * diff : 60 * diff) * (t.feat ? 2 : 1) }); if (first && t.feat && t.size > 2 && !W.transfers.some(q => q !== t && q.feat && D.done[q.id])) bus.emit('milestone', { id: 'uclu', name: mark('First triple') });
    run?.on?.('transfer', t); goalT = 0; blipDirty = true; check();
  }

  /* ---- Olaylar ---- */
  bus.on('land', onLand);
  /** En uzun tek teker. Kart yalnız bu koşuda kırılan rekoru söyler; ilk on metre rekor sayılmaz. */
  bus.on('stoppie', e => { if (e.phase !== 'end' || e.how === 'crash') return; if (e.m >= 1) store.stat('stoppie', Math.floor(e.m), 'max'); if (e.turn >= 150) store.stat('stoppie180', 1); });
  let longest = 0; bus.on('wheelie', e => { if (e.phase !== 'end' || e.how === 'crash' || !(e.m > 1)) return; const was = D.stats.wheelie || 0; if (e.m > was && e.m >= 10) longest = e.m; store.stat('wheelie', Math.floor(e.m), 'max'); });
  bus.on('combo', e => {
    openCombo = e.state === 'add' ? Math.round(e.total * e.mult) : 0;
    if (e.state === 'bank' && e.total > 0) {
      const p = player?.pos; let n = 0; for (let i = banked.length; i--;) { const b = banked[i]; if (time - b.t > 240) banked.splice(i, 1); else if (p && Math.hypot(b.x - p.x, b.z - p.z) < 25) n++; }
      if (p) banked.push({ x: p.x, z: p.z, t: time }); const f = comboFatigue(n); store.stat('combo', e.total, 'max'); store.stat('combos', 1); purse.combo(e.total, f, counted); purse.comboXp(e.total, f);
    }
    if (e.state !== 'add') counted = 0;
    run?.on?.('combo', e);
  });
  bus.on('jump', e => run?.on?.('jump', e));
  bus.on('crash', e => { chain.end(player?.rules?.keep || 0); run?.on?.('crash', e); });
  bus.on('respawn', e => { if (retry.back && e?.travel) { const id = retry.back; retry.back = ''; run?.on?.('respawn', e); if (!run || run.free) start(id); } chain.drop(); if (e?.travel) traveled = true; else revived = true; run?.on?.('respawn', e); });
  bus.on('buy', () => check()); bus.on('equip', () => { slowT = 0; }); bus.on('setting', e => { if (e?.key === 'assist') { ease(); blipDirty = true; } });
  bus.on('level', () => purse.sync());
  bus.on('ui-open', e => { if (e?.screen === 'shop') { shopSeen = nextBuy()?.id; } });
  bus.on('reset', () => { if (run) close(); due = null; openCombo = counted = 0; chain.drop(0); banked.length = 0; shopSeen = null; rested.clear(); ride.reset(); purse.reset(); lines.forget(); ease(); syncWorld(); });

  /* ---- Altın dişliler ---- */
  function collect(p) {
    const q = p.pos; if (p.mode === 'crash') return;
    for (let i = 0; i < simit.length; i++) {
      const s = simit[i], dy = s.y - q.y; if (dy < -1.1 || dy > 2.4 || taken[i]) continue;
      // hızlı geçişte kareler arasında kaçmasın: son konumdan bu yana çizilen doğru parçasına uzaklık
      const ax = last.set ? last.x : q.x, az = last.set ? last.z : q.z, dx = q.x - ax, dz = q.z - az, l2 = dx * dx + dz * dz, k = l2 > 1e-6 && l2 < 9 ? Math.min(1, Math.max(0, ((s.x - ax) * dx + (s.z - az) * dz) / l2)) : 1, ex = ax + dx * k - s.x, ez = az + dz * k - s.z;
      if (ex * ex + ez * ez > 1.44) continue;
      taken[i] = 1; D.found.push(i); const n = D.found.length, m = simitPay(n, simit.length); markers.simitGone(i); markers.burst(s.x, s.y, s.z, 'gold'); bus.emit('simit', { found: n, total: simit.length });
      pay(m, SIMIT_PAY.xp, mark('Gold cog'), 1); blipDirty = true; check();
    }
  }
  const taken = new Uint8Array(simit.length), retake = () => { taken.fill(0); for (const i of D.found) taken[i] = 1; }; bus.on('reset', retake);

  /* ---- Kilometre taşları ---- */
  function check() {
    count(); for (const m of goals) if (!D.done[m.id] && m.value(D, tally) >= m.goal) { D.done[m.id] = 1; purse.milestone(m); }
  }

  /* ---- Merdiven sayacı ---- */
  const hop = { y: 0, up: false, stair: false };
  /** Bu karede merdivenden inilen yükseklik (m): basamaklara değerek ya da üstlerinden uçarak. Hızlı gelen bisiklet kısa merdivenin üstünden uçar, o da inmiştir. */
  function stairDrop(dt, p, moved) {
    let d = 0; if (p.mode !== 'ride' || moved > 3) hop.up = hop.stair = false; else if (p.airborne) { hop.up = true; hop.stair ||= !!(p.overStairs || p.onStairs); return 0; }
    else if (hop.up) d = hop.stair || p.onStairs ? Math.max(0, hop.y - p.pos.y) : 0; else if (p.onStairs && p.vel.y < 0) d = -p.vel.y * dt;
    hop.up = hop.stair = false; hop.y = p.pos.y; return d;
  }

  /* ---- Sıradaki hedef ---- */
  const rested = new Map(); let goalAge = 0, goalNear = 0;
  /** İlgilenilmeyen ya da bir türlü becerilemeyen öneri bir süre dinlenir, yerine başkası gelir. */
  function bore(dt, p) {
    if (!goal || goal.kind === 'shop') { goalAge = goalNear = 0; return; } goalAge += dt; if (flat(goal, p.pos) < 16) goalNear += dt;
    if (goalNear > BORED.near || goalAge > BORED.age) { rested.set(goal.id, time + BORED.rest); goal = null; goalT = goalAge = goalNear = 0; }
  }
  /** Kumbara: koruma takımı, sonra büyük bisikletler. {id, ok} ya da null; para sınırsızsa biriktirilecek bir şey yoktur. */
  function nextBuy() {
    const s = !store.rich && SHOPPING.find(q => !q.has(D)); return s ? { id: s.id, ok: store.canBuy(s.id).ok } : null;
  }
  /** Oyuncunun önündeki, aşağıdaki ya da düzündeki en uygun iş. Yukarıdaki hiçbir şey önerilmez: yokuşu yukarı çıkış (lift) çözer. */
  function pickGoal(p) {
    const P = p.pos, G = { title: '', x: null, y: null, z: null, id: null, kind: null }; let best = 1e9;
    function offer(it, cost, title) {
      if ((rested.get(it.id) || 0) > time || it.y > P.y + AHEAD.up) return; const dx = it.x - P.x, dz = it.z - P.z, d = Math.hypot(dx, dz); if (d < AHEAD.near || d > AHEAD.far) return;
      cost += d + 90 * Math.max(0, Math.abs(wrap(Math.atan2(dx, dz) - p.yaw)) - AHEAD.turn);
      if (cost < best) { best = cost; G.title = title; G.x = it.x; G.y = it.y; G.z = it.z; G.id = it.id; G.kind = it.kind; }
    }
    const n = nextBuy(), s = W.places.shop; if (n?.ok && n.id !== shopSeen && s && s.y < P.y + AHEAD.up) { G.title = t('Drop by the shop'); G.x = s.x; G.y = s.y; G.z = s.z; G.id = 'shop'; G.kind = 'shop'; return G; }
    const skill = 1 + D.level * 0.5;
    for (const it of list) {
      if (it.kind === 'transfer' && !it.done) offer(it, Math.max(0, it.difficulty - skill) * 250, t('Transfer: {name}', { name: t(it.name) }));
      else if (it.kind === 'race') { const m = it.medal; if (m < 3) offer(it, 60 + m * 220, t('Race: {name}', { name: t(it.name) })); }
      else if (it.kind === 'zone') { const m = it.medal; if (m < 3) offer(it, 60 + m * 220, t('Trick jam: {name}', { name: t(it.name) })); }
      else if (it.kind === 'mile') { const m = it.medal; if (m < 3) offer(it, 90 + m * 220, t('Wheelie: {name}', { name: t(it.name) })); }
      else if (it.kind === 'delivery') offer(it, 420, t(it.name));
    }
    return G.id ? G : null;
  }

  /* ---- Etkileşimler: nesneler bir kez kurulur, prompt() yalnız seçer ---- */
  const open = screen => () => bus.emit('ui-open', { screen }), spotsNear = [], board = t('Take the shuttle'), spot = (o, r, text, fn, rank = 0, door = false) => { if (o) spotsNear.push({ x: o.x, y: o.y, z: o.z, r, rank, stop: null, door, out: { text, run: fn } }); }; // door: yeni gelene gösterilmeyen kapı
  const busOut = { text: '', run() { if (shuttle) bus.emit('goto', { stop: shuttle.id }); } }, stops = open('stops'); let shuttle = null;
  spot(W.places.shop, 5, t('Go into the shop'), open('shop')); spot(W.places.garage, 5, t('Go into the garage'), open('garage'), 0, true);
  for (const s of W.stops) { spot(s, 7, board, stops, 0, true); spotsNear.at(-1).stop = s; } if (W.places.shuttle && !W.stops.some(s => flat(s, W.places.shuttle) < 8)) spot(W.places.shuttle, 5, board, stops, 0, true);
  for (const it of list) {
    if (it.kind === 'delivery') spot(it, 5, t('Pick up the parcels'), () => start(it.id));
    if (it.kind === 'race') { spot(it, 7, t('Race: {name}', { name: t(it.name) }), () => start(it.id), 1); spotsNear.at(-1).race = it.id; spotsNear.at(-1).again = { text: t('Start again'), run: () => { if (run) close(); start(it.id); } }; }
    if (it.kind === 'zone') spot(it, Math.min(9, it.src.r), t('Trick jam: {name}', { name: t(it.name) }), () => start(it.id), 2);
  }
  function atHand(p) {
    if ((p.airborne ?? !p.grounded) || Math.abs(p.speed) > 9) return null; const busy = run && !run.free, P = p.pos; if (retry.it) { if (time < retry.t && !busy && Math.hypot(P.x - retry.it.x, P.z - retry.it.z) > 8) return retry.out; if (time >= retry.t) retry.it = null; } let b = null, bd = 1e9;
    for (const s of spotsNear) {
      if (s.door && fresh > 0 && flat(s, came) < s.r + 2) continue;
      if (busy && !(s.race === run.item.id && run.phase === 'run' && run.time > 4 && !ctx.rivals.friends)) continue; const d = Math.hypot(P.x - s.x, P.z - s.z); if (d > s.r || Math.abs(P.y - s.y) > 3) continue;
      const k = d + s.rank * 4; if (k < bd) { bd = k; b = s; }
    }
    return b && (busy ? b.again : b.stop && shuttle && shuttle !== b.stop ? busOut : b.out);
  }

  /** Son istem, oyuncu havalansa ya da yanından geçse de bir an daha durur: parmak düğmeye yetişsin. */
  const H = { s: null, t: 0, run: null, x: 0, z: 0 };
  function prompt(p) {
    if (!p || p.mode === 'crash') return H.s = null; const s = atHand(p), P = p.pos;
    if (s) { H.s = s; H.t = time; H.run = run; H.x = P.x; H.z = P.z; return s; }
    return H.s && H.run === run && time - H.t < HOLD && Math.hypot(P.x - H.x, P.z - H.z) < 12 ? H.s : H.s = null;
  }

  /* ---- Gösterge ---- */
  const ICON = { race: 'race', zone: 'score', mile: 'mile', delivery: 'cafe', transfer: 'transfer', shop: 'shop' };
  const O = { ic: '', dist: 0, place: 0, of: 0, title: '', time: null, progress: null, x: null, y: null, z: null, kind: '' }, UP = { id: '', name: '', drop: 0 };
  function hud() {
    if (run) { O.kind = run.item.kind; O.place = 0; run.hud(O); } else if (goal) { O.time = O.progress = null; O.place = 0; O.kind = 'goal'; O.title = goal.title; O.x = goal.x; O.y = goal.y; O.z = goal.z; } else return null;
    O.ic = ICON[run ? run.item.kind : goal.kind]; O.dist = O.x == null || !player ? 0 : Math.round(Math.hypot(O.x - player.pos.x, O.z - player.pos.z)); return O;
  }
  /** Aşağıda iş kalmadıysa yukarı çıkma önerisi: sıradaki hat. Yalnız yavaşken; inen oyuncuyu bölmez. Saniyede iki kez seçilir. */
  let up = null, upT = 0; const lift = () => (up && !run && !due && player && player.mode !== 'crash' && Math.abs(player.speed) < AHEAD.slow ? up : null);
  function pickLift() { const l = goal && player.pos.y > AHEAD.low ? null : lines.next(); if (l) { UP.id = l.id; UP.name = l.name; UP.drop = l.drop; } up = l ? UP : null; }
  let B = [];
  function buildBlips() {
    B = []; const put = (o, type, done = false) => o && B.push({ x: o.x, z: o.z, type, done });
    if (run && !run.free) return; // görevdeyken harita sade: yalnız hedef (objective) görünür
    for (const it of list) if (it.kind === 'transfer') { if (!it.done) put(it, 'transfer'); } else put(it, { race: 'race', zone: 'score', mile: 'mile', delivery: 'cafe' }[it.kind], it.medal === 3);
    put(W.places.shop, 'shop'); put(W.places.garage, 'garage'); for (const s of W.stops) put(s, 'shuttle');
  }
  function blips() { if (blipDirty) { blipDirty = false; blipT = 1; buildBlips(); } return B; }

  function update(dt, p) {
    player = p; time += dt; const P = p.pos, moved = last.set ? Math.hypot(P.x - last.x, P.y - last.y, P.z - last.z) : 0, jump = moved > 3 && (traveled || moved > 60 && !revived) ? moved : 0; traveled = revived = false; // düşüp uzun bir atlayışın gerisine dönmek ışınlanma değildir
    if (jump || !last.set && !came.set) { came.x = P.x; came.z = P.z; came.set = true; fresh = ARRIVED; } else if (fresh > 0) fresh -= dt;
    if (jump) last.set = false; store.stat('time', dt); if (p.mode === 'ride' && !p.airborne) store.stat('topSpeed', Math.abs(p.speed) * 3.6, 'max');
    chain.update(dt, p); collect(p); const fell = stairDrop(dt, p, moved); if (fell > 0) store.stat('stairs', fell); if (!run || run.free) ride.update(time, p, jump > 0 || moved > 12); if (!run || run.free && run.phase !== 'run') for (const m of W.miles) if (run?.item.src !== m && onLine(m.lane, p)) { start(m.id); break; } run?.update(dt, p, jump); rivals.update(dt, p, run); if (run && ctx.rivals.friends) ctx.rivals.update(dt, p, run); drift(p);
    if ((slowT -= dt) <= 0) { slowT = 1; check(); } if ((blipT -= dt) <= 0) blipDirty = true;
    if (Math.abs(p.speed) > 1.5) { restT = 0; purse.moved(); } else if (p.mode === 'crash' || p.airborne) restT = 0; else if ((restT += dt) > STILL) settle();
    if (due || goal && goal.y > P.y + AHEAD.up + 1) { goal = null; goalT = 0; } else if (!run) bore(dt, p); // finalde yeni iş gösterilmez; altına inilen iş geri çağırmaz
    if (!run && !due && (goalT -= dt) <= 0) { goalT = 6; const g = pickGoal(p); if (!(goal && g && g.kind !== 'shop' && g.id !== goal.id && goal.kind !== 'shop' && still(goal))) { if (goal?.id !== g?.id) goalAge = goalNear = 0; goal = g; } }
    if ((upT -= dt) <= 0) { upT = 0.5; pickLift(); } markers.update(dt, time, p, run ? run.item : goal, !!run); last.x = P.x; last.y = P.y; last.z = P.z; last.set = true;
  }
  /** Öneri yapılana ya da çok uzaklaşılana kadar değişmesin. */
  const still = g => { const it = items.get(g.id); return it && !(it.kind === 'transfer' && it.done) && it.kind !== 'delivery' && !(it.medal === 3) && player && Math.hypot(g.x - player.pos.x, g.z - player.pos.z) < 160; };

  /** Yardımın uyacağı en yüksek hız (m/s): geri sayımda durur, varılan kapıda ve dükkânda yavaşlar. Sınır yoksa 99. */
  function pace(p) {
    if (run) return run.pace ? run.pace(p) : 99; const g = goal; if (!g || g.x == null || !VISIT[g.kind]) return 99;
    const d = Math.hypot(g.x - p.pos.x, g.z - p.pos.z); return d < 13 && Math.abs(g.y - p.pos.y) < 3 ? Math.max(VISIT[g.kind], (d - 2) * 0.9) : 99;
  }
  const act = { id: '', kind: '', name: '', phase: '', run: null };
  syncWorld(); retake();
  return {
    list, rivals, update, /** Oyuncunun en az bir inişi var: rakipler artık çıkabilir. */ get seasoned() { return lines.total() > 0; }, beat: chain.beat, get chain() { return chain.n; }, start, abort, hud, blips, prompt, pace, leash: () => run?.leash || null, astray: () => run?.astray || null, route: () => run?.route || null, markers,
    /** Hattı tepesinden başlatır. Sürücü önce rollPoint(id) noktasına yuvarlanırken konur. */
    fly: id => (lines.get(id) ? start(id, true) : null), rollPoint: id => lines.roll(id), /** Odadaki yarış: sürücü başlangıç yerine konduktan sonra. link: missions-modes.js raceRun. */ together: (id, link) => (lines.get(id) ? start(id, false, link) : null), nextLine: () => lines.next(), lines: lines.all, rides: lines.rides,
    /** Sayfa yenilenirse (ui/donus.js) süren görev ve kese; load yeni sayfada, sürücü yerine konduktan sonra çağrılır. */
    keep: () => ({ id: run?.item.id || '', s: run?.keep?.(), purse: purse.keep() }),
    load(q) { purse.load(q.purse); if (q.id && start(q.id) && q.s) run.load?.(q.s); traveled = false; last.set = false; },
    result, settle, tell: r => purse.tell(r.bag), get due() { return due; }, get earned() { return purse.earned; }, get lift() { return lift(); },
    /** Saat ya da rakipler sayıyor mu: ilk, sessiz inişler sayılmaz (dağılan bisiklette zamanın ağırlaşması buna bakar). */
    get clocked() { return !!run && !run.free && run.phase !== 'goto' && (run.item.kind !== 'race' || ctx.rivals !== alone); },
    get active() { if (!run) return null; act.id = run.item.id; act.kind = run.item.kind; act.name = run.item.name; act.phase = run.phase; act.run = run; return act; },
    get nextGoal() { return goal; },
    get nextBuy() { return nextBuy(); }, get piggy() { return piggy(); },
    startPoint: id => items.get(id)?.at || null,
    /** Transferin gerisinde hız alınacak yer. */
    runUp(id) { const t = items.get(id)?.src; return t?.from ? stairRun(world, ground, t.id) || runUp(ground, t.from) : null; },
    /** Yol gösterme oyuncuyu servise götürüyorsa ineceği durak: servisin düğmesi haritayı açmadan oraya çıkarır. */
    setShuttle(s) { if (s !== shuttle) { shuttle = s; if (s) busOut.text = t('Shuttle to {place}', { place: t(s.name) }); } },
    /** Kilometre taşları ekranı için: [{id,name,k:0..1,done,reward}] */
    milestones() { count(); return goals.map(m => ({ id: m.id, name: m.name, reward: m.money, done: !!D.done[m.id], k: D.done[m.id] ? 1 : Math.min(1, m.value(D, tally) / m.goal) })); },
  };
}
