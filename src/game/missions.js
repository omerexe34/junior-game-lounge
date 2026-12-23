import { GIFTS, TUTORIAL, SHOPPING, milestones } from './missions-data.js';
import { createRidePurse } from './missions-ride.js';
import { EASE, MEDALS, RACE_PAY, SIMIT_PAY, ZONE_PAY, chainPay, comboFatigue, comboPay, comboXp, levelGift, raceMedal, raceScale, simitPay, transferBase, transferPay, transferXp, zoneMedal } from './missions-econ.js';
import { raceRun, zoneRun, deliveryRun, transferRun, behindGate } from './missions-modes.js';
import { createGhostView } from './missions-ghost.js';
import { createAim, runUp } from './missions-aim.js';
import { stairRun } from './assist-lines.js';
import { createMarkers } from './markers.js';
import { byId } from '../data/catalog.js';
import { lira } from './store.js';

const RUNS = { race: raceRun, zone: zoneRun, delivery: deliveryRun, transfer: transferRun };
const CHAIN_TIME = 25, off = () => {};
const PATIENCE = { here: 45, there: 120 }, SEEN = 1.2, TAKE = { t: 6, far: 34, late: 25 }; // öğretici: yerinde / uzakta yapılan adım bu kadar bekler (sn); yapılmış adım da bu kadar görünür; bu kadar sonra ve uzaktaysa "Beni oraya götür" çıkar
const ARRIVED = 6; // bir yere yeni gelen (başlangıç, servis) oradaki kapının düğmesini bu kadar saniye görmez
const HOLD = 0.7; // istem, koşulu bozulunca bu kadar saniye daha basılabilir kalır
const BORED = { near: 14, age: 170, rest: 300, lift: 170 }; // öneri: yanında ya da yolunda bu kadar oyalanınca (sn) sırasını savar; lift: servisle çıkmanın bedeli (m)
const VISIT = { shop: 2.2, delivery: 3, race: 4.5, zone: 5.5 }; // hedefin önünden geçerken yardımın indiği hız (m/s)
const NO_MARKERS = { gates: off, target: off, transferDone: off, simitGone: off, burst: off, update: off }, NO_GHOST = { load: off, hide: off, update: off };

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** (x,y,z) noktası yaw'lı kutunun içinde mi? pad: yatay pay, dy: dikey pay (m). */
export function inBox(b, p, pad = 0.9, dy = 1.2) {
  const c = Math.cos(b.yaw || 0), s = Math.sin(b.yaw || 0), x = p.x - b.x, z = p.z - b.z;
  return Math.abs(p.y - b.y) <= dy && Math.abs(x * c - z * s) <= b.w / 2 + pad && Math.abs(x * s + z * c) <= b.d / 2 + pad;
}

/**
 * Görevler, ödüller, öğretici ve dünya içi işaretler. scene verilmezse görselsiz çalışır (testler).
 * Sözleşmedeki API'ye ek: startPoint(id), runUp(id), setTouch(bool), setShuttle(durak), skipTutorial(), nextGoal, tutorial, milestones(), markers.
 * Oyuncuyu taşıyamaz, ister: bus 'goto' ({ stop: durak kimliği } ya da { x, y, z, yaw }).
 */
export function createMissions({ scene = null, world, ground, store, bus, quality = null, touch = globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false }) {
  const D = store.data, W = { transfers: world.transfers || [], races: (world.races || []).filter(r => r.points?.length > 1), zones: world.scoreZones || [], deliveries: world.deliveries || [], simit: world.simit || [], places: world.places || {}, stops: world.shuttleStops || [] };
  const baker = W.places.simitci || W.places.cafe || W.deliveries[0] || null;
  const markers = scene ? createMarkers({ scene, ground, quality, ...W, simitci: W.deliveries.length > 1 ? baker : null }) : NO_MARKERS, ghost = scene ? createGhostView(scene, ground) : NO_GHOST;
  // Simidin gerçek yüksekliği (işaretler yere yakın olanları kaldırır)
  const simit = markers.simit || W.simit.map(s => ({ x: s.x, y: s.y - ground.height(s.x, s.z, s.y + 0.5) < 0.7 ? s.y + 0.95 : s.y, z: s.z }));

  // Madalya eşikleri yardım düzeyine göre yumuşar. Arayüz de aynı nesneleri okur: gösterilen hedef gerçek hedeftir.
  const base = new Map(); for (const r of W.races) base.set(r, r.times0 ||= { ...r.times }); for (const z of W.zones) base.set(z, z.target0 ||= { ...z.target });
  function ease() {
    const E = EASE[D.settings.assist] || EASE.pro; for (const r of W.races) { r.times = {}; for (const m of MEDALS) if (m) r.times[m] = base.get(r)[m] * E.race[m]; }
    for (const z of W.zones) { z.target = {}; for (const m of MEDALS) if (m) z.target[m] = Math.round(base.get(z)[m] * E.zone[m] / 50) * 50; }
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
  const live = { best: { get() { return D.best[this.id] ?? null; }, enumerable: true }, count: { get() { return D.done[this.key] || 0; }, enumerable: true }, medal: { get() { return medalOf[this.kind]?.(this) || 0; }, enumerable: true }, done: { get() { return this.kind === 'race' || this.kind === 'zone' ? this.medal > 0 : this.count > 0; }, enumerable: true } };
  const def = o => add(Object.defineProperties(o, live));
  for (const r of W.races) def({ id: r.id, kind: 'race', name: r.name, desc: r.desc, x: r.points[0].x, y: r.points[0].y, z: r.points[0].z, reward: Math.round(RACE_PAY.money[3] * raceScale(r)), at: behindGate(r.points[0], ground), src: r });
  for (const z of W.zones) def({ id: z.id, kind: 'zone', name: z.name, desc: z.desc || '60 saniyede bu alanda en çok puanı topla.', x: z.x, y: z.y, z: z.z, reward: ZONE_PAY.money[3], at: { x: z.x, y: z.y, z: z.z, yaw: z.yaw || 0 }, src: z });
  if (W.deliveries.length > 1 && baker) def({ id: 'teslimat', kind: 'delivery', name: 'Simit teslimatı', desc: 'Simitçiden al, soğumadan ve düşürmeden kapıya bırak.', x: baker.x, y: baker.y, z: baker.z, reward: 0, at: { x: baker.x, y: baker.y, z: baker.z, yaw: baker.yaw || 0 }, points: W.deliveries.filter(d => Math.hypot(d.x - baker.x, d.z - baker.z) > 5), src: baker });
  for (const t of W.transfers) def({ id: t.id, kind: 'transfer', name: t.name, desc: t.desc, difficulty: t.difficulty || 1, x: t.from.x, y: t.from.y, z: t.from.z, reward: transferBase(t), at: null, src: t });

  /* ---- Ortak durum ---- */
  const came = { x: 0, z: 0, set: false }, last = { x: 0, y: 0, z: 0, set: false }, C = { dist: 0, turn: 0, stairs: 0, hops: 0, tricks: 0, transfers: 0 }, tally = { transfers: 0, raceMedals: 0, raceGold: 0, zoneMedals: 0, simit: 0 };
  let run = null, player = null, time = 0, traveled = false, revived = false, slowT = 0, blipT = 0, blipDirty = true, isTouch = !!touch, goal = null, goalT = 0, stepT = 0, seenT = 0, shopSeen = null, fresh = 0;
  const chain = { ids: [], t: 0 }, banked = [], goals = milestones({ transfers: W.transfers.length, races: W.races.length, zones: W.zones.length, simit: simit.length });
  const say = (text, sub, kind = 'info') => bus.emit('toast', { text, sub: sub || undefined, kind });
  const pay = (money, xp, why) => { if (money) store.money(money, why); if (xp) store.xp(xp); };
  const purse = createRidePurse(pay);

  function count() {
    tally.transfers = tally.raceMedals = tally.raceGold = tally.zoneMedals = 0; tally.simit = D.found.length;
    for (const it of list) { if (it.kind === 'transfer') tally.transfers += +it.done; else if (it.kind === 'race') { const m = it.medal; tally.raceMedals += +(m > 0); tally.raceGold += +(m === 3); } else if (it.kind === 'zone') tally.zoneMedals += +it.done; }
  }
  function syncWorld() { // kayıttan işaretlere
    D.found = D.found.filter(i => i < simit.length); W.transfers.forEach((t, i) => markers.transferDone(i, !!D.done[t.id])); simit.forEach((_, i) => markers.simitGone(i, D.found.includes(i))); C.transfers = W.transfers.some(t => D.done[t.id]) ? 1 : 0; count(); goal = null; blipDirty = true;
  }

  /* ---- Görev yaşam döngüsü ---- */
  const ctx = { store, bus, markers, ghost, ground, say, finish, fail, close };
  function close() { run = null; markers.gates(null); ghost.hide(); blipDirty = true; goalT = 0; }
  function start(id) {
    const it = items.get(id); if (!it) return null; if (run) { if (run.free) close(); else abort(); }
    if (it.kind === 'delivery' && !it.points.length) return null;
    run = RUNS[it.kind](ctx, it); blipDirty = true; if (!run.free) bus.emit('mission', { state: 'start', id, name: it.name, kind: it.kind }); return run;
  }
  function finish({ money = 0, xp = 0, medal = null, ...rest }) {
    const it = run.item; D.done[it.key] = it.count + 1; close(); pay(money, xp, it.name); const P = player?.pos; if (P) markers.burst(P.x, P.y + 1.8, P.z);
    bus.emit('mission', { state: 'win', id: it.id, name: it.name, kind: it.kind, medal: medal || null, time: null, reward: money, ...rest }); if (rest.sub) say(it.name, rest.sub, 'good'); store.touch(); check();
  }
  function fail(reason) { const it = run.item; close(); rested.set(it.id, time + BORED.rest / 2); bus.emit('mission', { state: 'fail', id: it.id, name: it.name, kind: it.kind, reason, medal: null, time: null, reward: 0 }); say(it.name, reason, 'bad'); store.touch(); }
  /** Oyuncu kendisi bıraktı: ceza da ödül de yok. */
  function abort(why = '') { if (!run) return; const it = run.item, quiet = run.free; close(); if (!quiet) { bus.emit('mission', { state: 'cancel', id: it.id, name: it.name, kind: it.kind }); say('Görev bırakıldı', why || it.name); } }
  /** Başlangıcına hiç uğramadan ya da uğrayıp başka yere giden oyuncu vazgeçmiş sayılır: yanlışlıkla alınan görev peşinden sürüklemez. */
  function drift(p) {
    if (!run || run.free || run.phase !== 'goto' || !run.at) return; const d = flat(run.at, p.pos); run.near = Math.min(run.near ?? 1e9, d);
    if (d > run.near + (run.near < 15 ? 45 : 130)) { rested.set(run.item.id, time + BORED.rest / 2); abort('Başlangıcından uzaklaştın'); }
  }

  /* ---- Transfer ---- */
  function onLand(e) {
    if (e.quality === 'crash' || (player && player.mode === 'walk')) return;
    store.stat('air', e.airTime || 0, 'max'); if (e.airTime > 0.3) store.stat('drop', Math.max(0, e.drop || 0), 'max'); if (e.quality === 'perfect') store.stat('perfect', 1); store.stat('tricks', e.tricks?.length || 0);
    if (e.airTime > 0.25 && hopped) C.hops = 1; hopped = false; purse.land(time, e); if (!e.from || !(e.airTime > 0.22)) return;
    let hit = null; for (const t of W.transfers) if ((inBox(t.from, e.from) && inBox(t.to, e.pos, 0.9, 1.4) || D.settings.assist === 'kolay' && nearly(t, e)) && (!hit || transferBase(t) > transferBase(hit))) hit = t;
    if (hit) award(hit);
  }
  /** Kolayda boşluğu gerçekten geçen sayılır: kutunun biraz dışına inmek ya da dudaktan bir adım önce zıplamak ödülü yakmaz (early: merdivenden kırılan kalkışta basamaklardan uçmak da sayılır, o kadar m daha geriden). */
  function nearly(t, e) {
    if (!inBox(t.from, e.from, 2.2 + (t.early || 0), 1.6) || !inBox(t.to, e.pos, 2, 2.4)) return false;
    const dx = e.pos.x - e.from.x, dz = e.pos.z - e.from.z, l = Math.hypot(dx, dz); return l > 0.6 * flat(t.from, t.to) && dx * Math.sin(t.from.yaw) + dz * Math.cos(t.from.yaw) > 0.88 * l;
  }
  function award(t) {
    const n = D.done[t.id] || 0, diff = t.difficulty || 1, first = n === 0, reward = transferPay(transferBase(t), n);
    D.done[t.id] = n + 1; store.stat('transfers', 1); C.transfers = 1; markers.transferDone(W.transfers.indexOf(t), true);
    if (time > chain.t) chain.ids.length = 0; let bonus = 0; // zincir: aynı transfer sayılmaz, zinciri de uzatmaz
    if (!chain.ids.includes(t.id)) { chain.ids.push(t.id); chain.t = time + CHAIN_TIME; bonus = chainPay(diff, chain.ids.length); store.stat('chain', chain.ids.length, 'max'); }
    pay(reward, transferXp(diff, n), t.name);
    bus.emit('transfer', { id: t.id, name: t.name, reward, first, difficulty: diff, chain: chain.ids.length, bonus, points: first ? 200 + 100 * diff : 60 * diff });
    if (bonus) { pay(bonus, 0, 'Transfer zinciri'); say(`${chain.ids.length} transfer art arda`, `+${lira(bonus)} zincir bonusu`, 'good'); }
    run?.on?.('transfer', t); goalT = 0; blipDirty = true; check();
  }

  /* ---- Olaylar ---- */
  let hopped = false; bus.on('jump', e => { hopped = !e?.auto; }); // yardımın kendi zıplaması öğreticiyi geçirmez
  bus.on('land', onLand);
  bus.on('trick', e => { if (e?.id && !/^(stairs|manual|air|drop|perfect|tr_)/.test(e.id)) C.tricks = 1; });
  bus.on('combo', e => {
    if (e.state === 'bank' && e.total > 0) {
      const p = player?.pos; let n = 0; for (let i = banked.length; i--;) { const b = banked[i]; if (time - b.t > 240) banked.splice(i, 1); else if (p && Math.hypot(b.x - p.x, b.z - p.z) < 25) n++; }
      if (p) banked.push({ x: p.x, z: p.z, t: time }); const f = comboFatigue(n); store.stat('combo', e.total, 'max'); store.stat('combos', 1); pay(comboPay(e.total, f), comboXp(e.total, f), 'Kombo');
    }
    run?.on?.('combo', e);
  });
  bus.on('crash', e => { chain.ids.length = 0; run?.on?.('crash', e); });
  bus.on('respawn', e => { if (e?.travel) traveled = true; else revived = true; run?.on?.('respawn', e); });
  bus.on('buy', () => check()); bus.on('equip', () => { slowT = 0; }); bus.on('setting', e => { if (e?.key === 'assist') { ease(); blipDirty = true; } });
  bus.on('level', e => { const g = levelGift(e.level); store.money(g, `Seviye ${e.level} sponsor zarfı`); goalT = 0; });
  bus.on('ui-open', e => { if (e?.screen === 'shop') { shopSeen = nextBuy()?.id; } });
  bus.on('reset', () => { if (run) close(); for (const k in C) C[k] = 0; chain.ids.length = 0; banked.length = 0; shopSeen = null; stepT = 0; rested.clear(); purse.reset(); ease(); syncWorld(); });

  /* ---- Altın simit ---- */
  function collect(p) {
    const q = p.pos; if (p.mode === 'crash') return;
    for (let i = 0; i < simit.length; i++) {
      const s = simit[i], dy = s.y - q.y; if (dy < -1.1 || dy > 2.4 || taken[i]) continue;
      // hızlı geçişte kareler arasında kaçmasın: son konumdan bu yana çizilen doğru parçasına uzaklık
      const ax = last.set ? last.x : q.x, az = last.set ? last.z : q.z, dx = q.x - ax, dz = q.z - az, l2 = dx * dx + dz * dz, k = l2 > 1e-6 && l2 < 9 ? Math.min(1, Math.max(0, ((s.x - ax) * dx + (s.z - az) * dz) / l2)) : 1, ex = ax + dx * k - s.x, ez = az + dz * k - s.z;
      if (ex * ex + ez * ez > 1.44) continue;
      taken[i] = 1; D.found.push(i); const n = D.found.length, m = simitPay(n, simit.length); markers.simitGone(i); markers.burst(s.x, s.y, s.z, 'simit'); bus.emit('simit', { found: n, total: simit.length });
      pay(m, SIMIT_PAY.xp, 'Altın simit'); say(`Altın simit ${n}/${simit.length}`, `+${lira(m)}`, 'good'); blipDirty = true; check();
    }
  }
  const taken = new Uint8Array(simit.length), retake = () => { taken.fill(0); for (const i of D.found) taken[i] = 1; }; bus.on('reset', retake);

  /* ---- Kilometre taşları ---- */
  function check() {
    count(); for (const m of goals) if (!D.done[m.id] && m.value(D, tally) >= m.goal) { D.done[m.id] = 1; pay(m.money, m.xp, m.name); bus.emit('milestone', { id: m.id, name: m.name, desc: m.desc, reward: m.money }); say(m.name, `${m.won} +${lira(m.money)}`, 'good'); }
  }

  /* ---- Öğretici ---- */
  const step = () => TUTORIAL[D.done.tutorial || 0] || null;
  function advance(earned) {
    const s = step(); if (!s) return; D.done.tutorial = (D.done.tutorial || 0) + 1; stepT = seenT = 0; blipDirty = true; if (earned) pay(s.reward, 20, s.title);
    if (!step()) { goalT = 0; if (earned) say('Kasaba senin', 'Merdivenler, damlar, dağ: nereden istersen', 'good'); else say('Sonra denersin', isTouch ? 'Hızlı git düğmesinde Transfer var' : 'Transferler haritada: M', 'info'); } store.touch();
  }
  function skipTutorial() { D.done.tutorial = TUTORIAL.length; stepT = seenT = 0; goalT = 0; blipDirty = true; store.touch(); }
  /** Geçilen adımların hediyeleri. Eski kayıtlar ve öğreticiyi atlayanlar da alır; yerdeyken verilir. */
  function gifts() {
    const n = D.done.tutorial || 0; for (let i = 0; i < n && i < TUTORIAL.length; i++) {
      const slot = TUTORIAL[i].gift; if (!slot || D.done['hediye_' + slot]) continue; D.done['hediye_' + slot] = 1; const it = GIFTS[slot];
      if (it && !D.owned.some(id => byId[id].slot === slot && byId[id].price >= it.price) && store.gift(it.id)) return say(`${it.name} hediye`, 'Ustadan sana', 'good');
    }
  }
  const hop = { y: 0, up: false, stair: false };
  /** Bu karede merdivenden inilen yükseklik (m): basamaklara değerek ya da üstlerinden uçarak. Hızlı gelen bisiklet kısa merdivenin üstünden uçar, o da inmiştir. */
  function stairDrop(dt, p, moved) {
    let d = 0; if (p.mode !== 'ride' || moved > 3) hop.up = hop.stair = false; else if (p.airborne) { hop.up = true; hop.stair ||= !!(p.overStairs || p.onStairs); return 0; }
    else if (hop.up) d = hop.stair || p.onStairs ? Math.max(0, hop.y - p.pos.y) : 0; else if (p.onStairs && p.vel.y < 0) d = -p.vel.y * dt;
    hop.up = hop.stair = false; hop.y = p.pos.y; return d;
  }
  function teach(dt, p, moved) {
    if (p.mode === 'ride' && !p.airborne) { if (moved < 3) C.dist += moved; if (Math.abs(p.steer || 0) > 0.3 && p.speed > 1.5) C.turn += dt; } const fell = stairDrop(dt, p, moved); if (fell > 0) { C.stairs += fell; store.stat('stairs', fell); }
    const s = step(); if (!s) return; seenT += dt; aim.tick(dt); if (s.p(C) >= 1) { if (seenT > SEEN) advance(true); return; }
    if (!run && p.speed > 1 && (stepT += dt) > (s.at ? PATIENCE.there : PATIENCE.here)) advance(false); // takılan ya da ilgilenmeyen oyuncuyu bekletme
  }
  const aim = createAim({ transfers: W.transfers, ground }), spotOf = s => (s?.at ? aim.at(s.at, player?.pos || spawn) : null), take = { text: 'Beni oraya götür', run() { const a = aim.approach(); if (a) bus.emit('goto', a); } };
  const spawn = world.spawn || { x: 0, y: 0, z: 0 };

  /* ---- Sıradaki hedef ---- */
  const rested = new Map(); let goalAge = 0, goalNear = 0;
  /** İlgilenilmeyen ya da bir türlü becerilemeyen öneri bir süre dinlenir, yerine başkası gelir. */
  function bore(dt, p) {
    if (!goal || goal.kind === 'shop') { goalAge = goalNear = 0; return; } goalAge += dt; if (flat(goal, p.pos) < 16) goalNear += dt;
    if (goalNear > BORED.near || goalAge > BORED.age) { rested.set(goal.id, time + BORED.rest); goal = null; goalT = goalAge = goalNear = 0; }
  }
  /** Kumbara: koruma takımı, sonra büyük bisikletler. {id, name, ok, note} ya da null */
  function nextBuy() {
    const s = SHOPPING.find(q => !q.has(D)); if (!s) return null; const it = byId[s.id], c = store.canBuy(it.id);
    return { id: it.id, name: it.name, ok: c.ok, note: c.ok ? `${it.name} artık cebine göre` : c.code === 'money' || it.price > D.money ? `${it.name} için ${lira(it.price - D.money)} kaldı` : `${it.name} ${it.level}. seviyede açılır` };
  }
  function pickGoal(p) {
    const P = p.pos, G = { sub: '', x: null, y: null, z: null, id: null, kind: null }; let best = 1e9;
    const way = (o, it) => Math.hypot(it.x - o.x, it.z - o.z) + 2.5 * Math.max(0, it.y - o.y);
    function offer(it, cost, sub) {
      if ((rested.get(it.id) || 0) > time) return; let d = way(P, it); if (it.y - P.y > 18) for (const q of W.stops) d = Math.min(d, BORED.lift + way(q, it)); cost += d; // yokuşu servis çıkar
      if (cost < best) { best = cost; G.sub = sub; G.x = it.x; G.y = it.y; G.z = it.z; G.id = it.id; G.kind = it.kind; }
    }
    const n = nextBuy(); if (n?.ok && n.id !== shopSeen && W.places.shop) { G.sub = n.note; const s = W.places.shop; G.x = s.x; G.y = s.y; G.z = s.z; G.id = 'shop'; G.kind = 'shop'; return G; }
    const skill = 1 + D.level * 0.5;
    for (const it of list) {
      if (it.kind === 'transfer' && !it.done) offer(it, Math.max(0, it.difficulty - skill) * 250, `Transfer: ${it.name}, ${lira(it.reward)}`);
      else if (it.kind === 'race') { const m = it.medal; if (m < 3) offer(it, 60 + m * 220, m ? `${it.name}: ${['', 'gümüş', 'altın'][m]} seni bekliyor` : `Yarış: ${it.name}`); }
      else if (it.kind === 'zone') { const m = it.medal; if (m < 3) offer(it, 60 + m * 220, m ? `${it.name}: ${['', 'gümüş', 'altın'][m]} seni bekliyor` : `Puan bölgesi: ${it.name}`); }
      else if (it.kind === 'delivery') offer(it, 420, 'Simitçi teslimat için birini arıyor');
    }
    return G.id ? G : null;
  }

  /* ---- Etkileşimler: nesneler bir kez kurulur, prompt() yalnız seçer ---- */
  const open = screen => () => bus.emit('ui-open', { screen }), spotsNear = [], spot = (o, r, text, fn, rank = 0, work = false) => { if (o) spotsNear.push({ x: o.x, y: o.y, z: o.z, r, rank, work, stop: null, door: false, out: { text, run: fn } }); };
  const liftOut = { text: '', run() { if (lift) bus.emit('goto', { stop: lift.id }); } }, ride = open('stops'); let lift = null;
  spot(W.places.shop, 5, 'Dükkâna gir', open('shop')); spot(W.places.garage, 5, 'Garaja gir', open('garage'));
  for (const s of W.stops) { spot(s, 7, 'Servise bin', ride); spotsNear.at(-1).stop = s; } if (W.places.shuttle && !W.stops.some(s => flat(s, W.places.shuttle) < 8)) spot(W.places.shuttle, 5, 'Servise bin', ride); for (const s of spotsNear) s.door = s.out.text !== 'Dükkâna gir'; // yeni gelene gösterilmeyen kapılar
  for (const it of list) {
    if (it.kind === 'delivery') spot(it, 5, 'Simit teslimatı al', () => start(it.id), 0, true);
    if (it.kind === 'race') { spot(it, 7, `${it.name}: yarışa gir`, () => start(it.id), 1, true); spotsNear.at(-1).race = it.id; spotsNear.at(-1).again = { text: 'Baştan başla', run: () => { if (run) close(); start(it.id); } }; }
    if (it.kind === 'zone') spot(it, Math.min(9, it.src.r), `${it.name}: 60 saniye başlat`, () => start(it.id), 2, true);
  }
  function atHand(p) {
    if ((p.airborne ?? !p.grounded) || Math.abs(p.speed) > 9) return null; const busy = run && !run.free, P = p.pos, learning = step(); let b = null, bd = 1e9;
    if (learning?.at && !run && seenT > TAKE.t && learning.p(C) < 1) { const at = spotOf(learning); if (at && (seenT > TAKE.late || flat(at, P) > TAKE.far)) return take; }
    for (const s of spotsNear) {
      if (s.work && learning || s.door && fresh > 0 && flat(s, came) < s.r + 2) continue; // öğreticideyken yalnız dükkân, garaj, servis
      if (busy && !(s.race === run.item.id && run.phase === 'run' && run.time > 4)) continue; const d = Math.hypot(P.x - s.x, P.z - s.z); if (d > s.r || Math.abs(P.y - s.y) > 3) continue;
      const k = d + s.rank * 4; if (k < bd) { bd = k; b = s; }
    }
    return b && (busy ? b.again : b.stop && lift && lift !== b.stop ? liftOut : b.out);
  }

  /** Son istem, oyuncu havalansa ya da yanından geçse de bir an daha durur: parmak düğmeye yetişsin. */
  const H = { s: null, t: 0, run: null, x: 0, z: 0 };
  function prompt(p) {
    if (!p || p.mode === 'crash') return H.s = null; const s = atHand(p), P = p.pos;
    if (s) { H.s = s; H.t = time; H.run = run; H.x = P.x; H.z = P.z; return s; }
    return H.s && H.run === run && time - H.t < HOLD && Math.hypot(P.x - H.x, P.z - H.z) < 12 ? H.s : H.s = null;
  }

  /* ---- Gösterge ---- */
  const words = s => { const t = !isTouch ? s.text : D.settings.controls === 'klasik' && s.padText || s.touchText; return isTouch && D.settings.hand === 'sol' ? t.replace('ol başparmağınla', 'ağ başparmağınla') : t; };
  const O = { title: '', sub: '', step: '', time: null, progress: null, x: null, y: null, z: null, kind: '' };
  function hud() {
    if (run) { O.kind = run.item.kind; run.hud(O); return O; }
    const s = step(); O.time = O.progress = null;
    if (s) { const at = spotOf(s); O.kind = 'tutorial'; O.step = `${(D.done.tutorial || 0) + 1}/${TUTORIAL.length}`; O.title = s.title; O.sub = words(s); O.progress = Math.min(1, s.p(C)); O.x = at ? at.x : null; O.y = at ? at.y : null; O.z = at ? at.z : null; return O; }
    if (!goal) return null; O.kind = 'goal'; O.step = ''; const shop = goal.kind === 'shop'; O.title = shop ? 'Dükkâna uğra' : goal.sub; O.sub = shop ? goal.sub : note || 'Sıradaki hedef'; O.x = goal.x; O.y = goal.y; O.z = goal.z; return O;
  }
  let B = [], note = '';
  function buildBlips() {
    B = []; const put = (o, type, label, done = false) => o && B.push({ x: o.x, z: o.z, type, label, done });
    if (run && !run.free) return; // görevdeyken harita sade: yalnız hedef (objective) görünür
    for (const it of list) if (it.kind === 'transfer') { if (!it.done) put(it, 'transfer', it.name); } else put(it, { race: 'race', zone: 'score', delivery: 'cafe' }[it.kind], it.name, it.medal === 3);
    put(W.places.shop, 'shop', 'Dükkân'); put(W.places.garage, 'garage', 'Garaj'); for (const s of W.stops) put(s, 'shuttle', s.name);
    const p = player?.pos; if (p) simit.forEach((s, i) => { if (!taken[i] && Math.hypot(s.x - p.x, s.z - p.z) < 45) put(s, 'simit', 'Altın simit'); });
  }
  function blips() { if (blipDirty) { blipDirty = false; blipT = 1; buildBlips(); } return B; }

  function update(dt, p) {
    player = p; time += dt; const P = p.pos, moved = last.set ? Math.hypot(P.x - last.x, P.y - last.y, P.z - last.z) : 0, jump = moved > 3 && (traveled || moved > 60 && !revived) ? moved : 0; traveled = revived = false; // düşüp uzun bir atlayışın gerisine dönmek ışınlanma değildir
    if (jump || !last.set && !came.set) { came.x = P.x; came.z = P.z; came.set = true; fresh = ARRIVED; } else if (fresh > 0) fresh -= dt;
    if (jump) last.set = false; store.stat('time', dt); if (p.mode === 'ride' && !p.airborne) store.stat('topSpeed', Math.abs(p.speed) * 3.6, 'max');
    collect(p); teach(dt, p, moved); purse.update(time, p, jump > 0 || moved > 12); run?.update(dt, p, jump); drift(p);
    if ((slowT -= dt) <= 0) { slowT = 1; check(); if (p.mode === 'ride' && !p.airborne) gifts(); } if ((blipT -= dt) <= 0) blipDirty = true;
    if (!run && !step()) bore(dt, p);
    if (!run && !step() && (goalT -= dt) <= 0) { goalT = 6; note = nextBuy()?.note || ''; const g = pickGoal(p); if (!(goal && g && g.kind !== 'shop' && g.id !== goal.id && goal.kind !== 'shop' && still(goal))) { if (goal?.id !== g?.id) goalAge = goalNear = 0; goal = g; } }
    markers.update(dt, time, p, run ? run.item : step() ? spotOf(step()) : goal, !!run); last.x = P.x; last.y = P.y; last.z = P.z; last.set = true;
  }
  /** Öneri yapılana ya da çok uzaklaşılana kadar değişmesin. */
  const still = g => { const it = items.get(g.id); return it && !(it.kind === 'transfer' && it.done) && it.kind !== 'delivery' && !(it.medal === 3) && player && Math.hypot(g.x - player.pos.x, g.z - player.pos.z) < 160; };

  /** Yardımın uyacağı en yüksek hız (m/s): geri sayımda durur, varılan kapıda ve dükkânda yavaşlar. Sınır yoksa 99. */
  function pace(p) {
    if (run) return run.pace ? run.pace(p) : 99; const g = goal; if (step() || !g || g.x == null || !VISIT[g.kind]) return 99;
    const d = Math.hypot(g.x - p.pos.x, g.z - p.pos.z); return d < 13 && Math.abs(g.y - p.pos.y) < 3 ? Math.max(VISIT[g.kind], (d - 2) * 0.9) : 99;
  }
  const act = { id: '', kind: '', name: '', phase: '', run: null };
  syncWorld(); retake();
  return {
    list, update, start, abort, hud, blips, prompt, pace, leash: () => run?.leash || null, astray: () => run?.astray || null, route: () => run?.route || null, skipTutorial, markers,
    get active() { if (!run) return null; act.id = run.item.id; act.kind = run.item.kind; act.name = run.item.name; act.phase = run.phase; act.run = run; return act; },
    get tutorial() { const s = step(); return s ? { i: D.done.tutorial || 0, n: TUTORIAL.length, ...s, text: words(s) } : null; },
    get nextGoal() { return goal; },
    get nextBuy() { return nextBuy(); },
    startPoint: id => items.get(id)?.at || null,
    /** Transferin gerisinde hız alınacak yer. */
    runUp(id) { const t = items.get(id)?.src; return t?.from ? stairRun(world, ground, t.id) || runUp(ground, t.from) : null; },
    /** Yol gösterme oyuncuyu servise götürüyorsa ineceği durak: "Servise bin" haritayı açmadan oraya çıkarır. */
    setShuttle(s) { if (s !== lift) { lift = s; if (s) liftOut.text = 'Servise bin: ' + s.name; } },
    setTouch(v) { isTouch = !!v; },
    /** Kilometre taşları ekranı için: [{id,name,desc,k:0..1,done,reward}] */
    milestones() { count(); return goals.map(m => ({ id: m.id, name: m.name, desc: m.desc, reward: m.money, done: !!D.done[m.id], k: D.done[m.id] ? 1 : Math.min(1, m.value(D, tally) / m.goal) })); },
  };
}
