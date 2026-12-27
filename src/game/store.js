import { FACTORY, ITEMS, NEED, SLOTS, byId, deriveStats, frameOf, factoryId, cheapest, missing, needOf, plainOf, poolOf, sameModel, suits as fits, stock, tidy, withBike, DEFAULT_LOADOUT, kamerali } from '../data/catalog.js';
import { GIFTS, PACKS, ROOMS, STARTER, TASK_PAY, dayOf, dealPrice, saleAt, tasksOf } from '../data/market.js';
import { TOP, priceAt, skillById, skillsOf } from '../data/skills.js';
import { SESLI } from '../audio/dost.js';
import { LANGS, coins, dist, num as fmt, t } from '../i18n/index.js';

/**
 * Kalıcı oyuncu kaydı: para, seviye, dolap, istatistik, ayarlar.
 * loadout: şu an takılı olan her şey. builds[bisiklet]: o bisiklete takılmış, fabrikanınkinden farklı parçalar; binilen bisikletinkiler loadout'ta da durur, equip ikisini birlikte yazar.
 * Yalnız kadrosu alınan bisiklet owned'da 'kadro.<bisiklet>' diye durur (data/kadro.js). Eksik kadro toplanırken builds'te bekler, binilen bisiklet hiç eksik olmaz.
 * `store.data` nesnesinin kimliği hiç değişmez (reset dahil); başka modüller referansını saklayabilir.
 */
export const SAVE_KEY = 'junior-freeride', SAVE_VERSION = 6, START_MONEY = 5, MAX_LEVEL = 50;
const AUTOSAVE_MS = 5000;

/** Bir seviyeye ulaşmak için gereken TOPLAM deneyim: 2→500, 3→1500, 5→5000, 7→10500, 10→22500. */
export const xpForLevel = l => 250 * l * (l - 1);
export const levelForXp = xp => Math.min(MAX_LEVEL, Math.max(1, Math.floor((1 + Math.sqrt(1 + 4 * Math.max(0, xp) / 250)) / 2 + 1e-9)));
/** Seviye çubuğu 0..1 */
export const levelProgress = d => d.level >= MAX_LEVEL ? 1 : (d.xp - xpForLevel(d.level)) / (xpForLevel(d.level + 1) - xpForLevel(d.level));

const FREE = ITEMS.filter(i => !i.price).map(i => i.id);
/** İstatistikler. dist ve crashes değerlerini main.js işler, gerisini missions.js. dist m, time/air s, topSpeed km/sa, drop ve stairs m; kalanlar adet/puan. */
const STATS = { dist: 0, stairs: 0, time: 0, air: 0, drop: 0, topSpeed: 0, combo: 0, combos: 0, tricks: 0, perfect: 0, crashes: 0, transfers: 0, stairRun: 0, wheelie: 0, stoppie: 0, stoppie180: 0, raceWins: 0, zoneWins: 0, deliveries: 0, simitSold: 0, earned: 0, spent: 0 };
/**
 * assist: sürüş yardımı. controls: dokunmatik düzen. pedal: 'elle' (çubuğu ileri it) | 'oto' (bisiklet kendi pedallar). steerBy: 'cubuk' | 'tus' (sol/sağ düğmesi) | 'egim' (telefonu eğ). steerPower: yönün sertliği. own: kendi düzeni (ui/padlayout.js readOwn). hand: zıpla düğmesinin eli.
 * padScale / padAlpha: düğme boyu ve saydamlığı. buzz: titreşim. fps: kare hızı sınırı. autoLevel / autoKey: ölçülen görüntü kademesi ve ölçüldüğü ekran kartı.
 * dost: çeken arkadaş ne zaman konuşur; dostdil: hangi dilde (boşsa oyununki); friend: sesi (audio/dost.js).
 * weather: 'auto' (arada sağanak) | 'sunny' | 'rain'. mud: bisiklet ve giysi çamurlanır.
 * rivals: yarıştaki beş rakip; ilk kurulumda kapalıdır (oyuncunun isteği), eski kayıt olduğu gibi kalır.
 * lang: oyuncunun seçtiği dil; boşsa telefonunki. bol: sınırsız para ('acik' | 'kapali'); boşsa oyuncu seçmemiştir, createStore'un bol seçeneği karar verir.
 */
const SETTINGS = { quality: 'auto', sound: 0.8, music: 0.5, hub: 1, voices: 1, friend: 0.8, dost: 'acik', dostdil: '', talk: '', sens: 1, invert: false, cam: 0, uzak: 1, bas: 50, kayit: 'gor', kayitsayi: false, anlar: 'kapali', hour: 17, assist: 'kolay', controls: 'basit', pedal: 'elle', steerBy: 'cubuk', hand: 'sag', padScale: 1, padAlpha: 0.85, own: '', steerPower: 1, buzz: true, fps: 'auto', olcum: true, rivals: false, kirik: true, autoLevel: '', autoKey: '', lang: '', bol: '', weather: 'auto', mud: true };
const LIMITS = { sound: [0, 1], music: [0, 1], hub: [0, 1.5], voices: [0, 1], friend: [0, 1], sens: [0.1, 5], hour: [0, 24], cam: [0, 4], uzak: [0.4, 3.5], bas: [0, 100], padScale: [0.75, 1.5], padAlpha: [0.25, 1], steerPower: [0.6, 1.5] };
const CHOICES = { dost: ['acik', 'ders', 'kapali'], dostdil: ['', ...SESLI], kayit: ['gor', 'kask'], anlar: ['kapali', 'acik'], quality: ['auto', 'low', 'mid', 'high'], assist: ['kolay', 'normal', 'pro'], controls: ['basit', 'klasik'], pedal: ['elle', 'oto'], steerBy: ['cubuk', 'tus', 'egim'], hand: ['sag', 'sol'], fps: ['auto', '30', '60', 'max'], autoLevel: ['', 'low', 'mid', 'high'], lang: ['', ...LANGS.map(l => l.code)], bol: ['', 'acik', 'kapali'], talk: ['', 'on', 'off'], weather: ['auto', 'sunny', 'rain'] };

const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v, d = 0, a = 0, b = 1e12) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const nums = o => { const r = {}; if (isObj(o)) for (const k of Object.keys(o)) if (Number.isFinite(o[k])) r[k] = o[k]; return r; };
const fresh = () => ({ v: SAVE_VERSION, money: START_MONEY, xp: 0, level: 1, owned: [...FREE], loadout: { ...DEFAULT_LOADOUT }, builds: {}, done: {}, best: {}, found: [], ghosts: {}, stats: { ...STATS }, settings: { ...SETTINGS }, market: marketOf(), ...skillsOf() });
/** Coin dükkânının oyuncudaki hâli. step: alınacak hediyenin sırası, got: hediyenin en son alındığı gün, day: görevlerin günü, base: o günün başındaki sayılar, paid: alınan görevler, bought: satın alma sayısı, starter: başlangıç paketi alındı, seen: işlenmiş satın alma fişleri. */
function marketOf(m) { const o = isObj(m) ? m : {}, L = (a, f) => (Array.isArray(a) ? a.filter(f) : []); return { step: num(o.step) % GIFTS.length | 0, got: num(o.got), day: num(o.day), base: nums(o.base), paid: L(o.paid, i => i === 0 || i === 1 || i === 2), bought: num(o.bought), starter: o.starter === true, seen: L(o.seen, s => typeof s === 'string').slice(-1000) }; }

const known = id => (typeof id === 'string' && Object.hasOwn(byId, id) ? byId[id] : null);
/** Bisikletin kurulumunda kalabilecek parçalar: eldeki (pool), ona uyan; komple bisiklette fabrikadan gelmeyen, kadroda sadesinden başka olan. */
function buildOf(raw, bike, pool, bare) { const r = {}; if (isObj(raw)) for (const slot in FACTORY) { const it = known(raw[slot]); if (it?.slot === slot && pool.has(it.id) && fits(it, bike) && (it.price > 0 || pool.lent.has(it.id)) && it.from !== bike.id && (bare ? it.id !== plainOf(slot, bike) : it !== stock(bike, slot))) r[slot] = it.id; } return r; }
/** Donanımın tek sayıya inmiş gücü: en iyi parçayı seçmek için. */
const score = l => { const s = deriveStats(l); return s.speed + s.accel + s.jump + s.air + s.susp + s.agility + s.calm * 12 + (s.brake + s.grip) / 2; };
/** Takılabilecek her parça; lent: komple bisikletlerin fabrikasından gelenler. */
function pooled(owned) { const p = poolOf(owned); p.lent = new Set(); for (const id of p) if (!FREE.includes(id) && !owned.includes(id)) p.lent.add(id); for (const id of poolOf(owned.filter(i => byId[i]?.slot === 'bike'))) if (byId[id].slot !== 'bike') p.lent.add(id); return p; }
/** Baştan yapılan şehirde yolu değişen hatlar -> eski yolda kolay düzeyin altın, gümüş ve bronz süresi (sn). */
const OLD_LINES = { tepedenLimana: [43, 59.4, 102], gecitler: [44, 61.6, 105], batiHatti: [56, 78.4, 133.5] };

/** Dördüncü sürümden önceki paranın bugünkü karşılığı: yüzde biri, yukarı yuvarlanır. Sayı olmayana dokunmaz. */
export const newCoins = v => (typeof v === 'number' && Number.isFinite(v) ? Math.ceil(v / 100) : v);

/** Maçka 3-1-3'ten 3-2-3'e geçti: eski tekli (macka2) artık macka2b'dir, ortadaki ikili ilk ödülünü yeniden verir. Zemin de değişti: eski yolun derecesi ve hayaleti silinir, madalyası kalır. */
function yeniMacka(raw) {
  const less = (o, k) => { if (!isObj(o) || !(k in o)) return o; const r = { ...o }; delete r[k]; return r; }, d = isObj(raw.done) ? { ...less(raw.done, 'macka2') } : raw.done, n = isObj(raw.done) && +raw.done.macka2; if (n > 0) d.macka2b = (+d.macka2b || 0) + n;
  return { ...raw, done: d, best: less(raw.best, 'macka'), ghosts: less(raw.ghosts, 'macka') };
}

/** Eski sürüm kaydını bir sonrakine taşıyan adımlar: MIGRATE[n] n -> n+1. Alınmış hiçbir şey, para ve madalya eksilmez. Hangi adımların işleneceğine yalnız kaydın içindeki sürüm karar verir: telefondaki, yedekteki, kayıt kodundaki ve buluttaki kopya aynı yoldan geçer, hiçbiri iki kez çevrilmez. */
const MIGRATE = {
  /**
   * 3.0. Öğretici kalktı. "Tepeden Limana" artık denizde bitiyor: eski yoldan kalan derece ve hayalet yeni yolla yarışamaz, madalyası kalır.
   * Başlangıç kıyafeti yenilendi: eskiden tek bedava seçenek bere ve kottu; o yuvaya hiç para harcamamış oyuncu yenisini giyer, seçerek giyenin üstü değişmez.
   */
  1(raw) {
    const without = (o, k) => { if (!isObj(o)) return o; const r = { ...o }; delete r[k]; return r; }, L = 'tepedenLimana', done = without(raw.done, 'tutorial'), t = isObj(raw.best) && raw.best[L];
    if (t > 0 && isObj(done) && !done['md:' + L]) { const m = 3 - [42, 58, 100].filter(s => t > s).length; if (m) done['md:' + L] = m; } // ilk sürüm madalyayı yazmıyor, dereceden çıkarıyordu: o yolun kolaydaki süreleri
    const loadout = isObj(raw.loadout) ? { ...raw.loadout } : raw.loadout, bought = slot => Array.isArray(raw.owned) && raw.owned.some(id => Object.hasOwn(byId, id) && byId[id].slot === slot && byId[id].price > 0);
    if (isObj(loadout)) { if (loadout.helmet === 'he_bere' && !bought('helmet')) loadout.helmet = DEFAULT_LOADOUT.helmet; if (loadout.pants === 'pt_kot' && !bought('pants')) loadout.pants = 'pt_junior'; }
    return { ...raw, loadout, done, best: without(raw.best, L), ghosts: without(raw.ghosts, L) };
  },
  /**
   * 3.0. Her bisiklet kendi parçalarını saklar. O güne dek boya, jant, fren ve lastik hangi bisiklete binilirse ona takılırdı: sahip olunan her bisiklette kalırlar (fren ve lastik
   * fabrikanınkinden kötü değilse), görünen hiçbir şey değişmez. Şehir baştan yapıldı: eski yolların derecesi ve hayaleti yenileriyle yarışamaz, madalyaları kalır.
   */
  2(raw) {
    const l = isObj(raw.loadout) ? raw.loadout : {}, builds = {}, done = isObj(raw.done) ? { ...raw.done } : raw.done, best = isObj(raw.best) ? { ...raw.best } : raw.best, ghosts = isObj(raw.ghosts) ? { ...raw.ghosts } : raw.ghosts;
    for (const id of [...FREE, ...(Array.isArray(raw.owned) ? raw.owned : [])]) { const bike = known(id); if (bike?.slot !== 'bike') continue; const b = builds[id] = { paint: l.paint, rims: l.rims }; for (const s of ['brakes', 'tires']) if (id === l.bike || known(l[s])?.price >= stock(bike, s).price) b[s] = l[s]; }
    for (const [id, times] of Object.entries(OLD_LINES)) { const t = isObj(best) && best[id], medal = t > 0 ? 3 - times.filter(s => t > s).length : 0; if (medal && isObj(done) && !done['md:' + id]) done['md:' + id] = medal; for (const o of [best, ghosts]) if (isObj(o)) delete o[id]; }
    return { ...raw, builds, done, best, ghosts };
  },
  /** Para birimi değişti: 1 Coin 1 dolar oldu, eski yüz Coin yeni bir Coin eder. Teslimatın rekoru ve bulut kaydının özetindeki ilk sayı da paradır; net.sent sunucudaki ham sayıyla karşılaştırılır, olduğu gibi kalır (net/cloud.js). */
  3(raw) {
    const at = (o, k) => (isObj(o) && k in o ? { ...o, [k]: newCoins(o[k]) } : o), { net } = raw;
    return { ...raw, money: newCoins(raw.money), stats: at(at(raw.stats, 'earned'), 'spent'), best: at(raw.best, 'teslimat'), ...(isObj(net) && { net: Array.isArray(net.then) ? { ...net, then: [newCoins(net.then[0]), ...net.then.slice(1)] } : net }) };
  },
  4: yeniMacka,
  /** Kendi bisikletini toplama: bedava lastik ve fren artık gerçekten takılabilen parçalardır. Eskiden yazılmış olanı fabrika parçası demekti, öyle kalır. */
  5(raw) {
    const clean = o => (isObj(o) ? Object.fromEntries(Object.entries(o).filter(([k, id]) => !FACTORY[k] || known(id)?.price > 0)) : o); return { ...raw, loadout: clean(raw.loadout), ...(isObj(raw.builds) && { builds: Object.fromEntries(Object.entries(raw.builds).map(([k, b]) => [k, clean(b)])) }) };
  },
};

/** Ne gelirse gelsin geçerli bir kayıt döndürür; tanınmayan ve bozuk alanlar varsayılana düşer. */
export function repairSave(raw) {
  const d = fresh(); if (!isObj(raw)) return d; d.settings.rivals = true; /* bu ayardan önceki kayıtlarda rakipler hep vardı */
  for (let v = num(raw.v, SAVE_VERSION, 0); v < SAVE_VERSION; v++) raw = MIGRATE[v]?.(raw) || raw;
  d.money = Math.round(num(raw.money, START_MONEY)); d.xp = Math.round(num(raw.xp)); d.level = levelForXp(d.xp);
  if (Array.isArray(raw.owned)) d.owned = [...new Set([...FREE, ...raw.owned.filter(id => typeof id === 'string' && Object.hasOwn(byId, id))])];
  d.owned = d.owned.filter(id => byId[id].slot !== 'frame' ? !byId[id].from : !d.owned.includes(byId[id].bike)); // fabrika parçası dolaba yazılmaz; komplesi olanın kadrosu ayrıca durmaz
  if (isObj(raw.loadout)) for (const { id: slot } of SLOTS) { const id = raw.loadout[slot]; if (!FACTORY[slot] && d.owned.includes(id) && byId[id].slot === slot) d.loadout[slot] = id; }
  const builds = isObj(raw.builds) ? raw.builds : { [d.loadout.bike]: raw.loadout }, pool = pooled(d.owned); for (const own of d.owned) { const it = byId[own], id = it.bike || own; if (it.slot !== 'bike' && it.slot !== 'frame') continue; const b = buildOf(builds[id], byId[id], pool, !!it.bike); if (Object.keys(b).length) d.builds[id] = b; }
  const wish = isObj(raw.loadout) && known(raw.loadout.bike), frame = wish && d.owned.includes(frameOf(wish.id)), bike = frame && !missing(withBike(d.loadout, wish.id, d.builds[wish.id], true)).length ? wish.id : d.loadout.bike; d.loadout = withBike(d.loadout, bike, d.builds[bike], bike === wish?.id && frame);
  d.done = nums(raw.done); d.best = nums(raw.best);
  if (Array.isArray(raw.found)) d.found = [...new Set(raw.found.filter(i => Number.isInteger(i) && i >= 0))];
  if (isObj(raw.ghosts)) for (const k of Object.keys(raw.ghosts)) { const g = raw.ghosts[k]; if (isObj(g) && Array.isArray(g.o) && typeof g.d === 'string') d.ghosts[k] = g; }
  const s = nums(raw.stats); for (const k of Object.keys(s)) d.stats[k] = Math.max(0, s[k]);
  if (isObj(raw.settings)) for (const [k, v] of Object.entries(raw.settings)) {
    if (!['string', 'number', 'boolean'].includes(typeof v) || (typeof v === 'number' && !Number.isFinite(v)) || (CHOICES[k] && !CHOICES[k].includes(v))) continue;
    d.settings[k] = LIMITS[k] ? num(v, d.settings[k], ...LIMITS[k]) : v;
  }
  d.settings.cam = Math.round(d.settings.cam); if (d.settings.cam === 4 && !kamerali(d.loadout)) d.settings.cam = 0; /* Aksiyon görünümü takılı kamera ister (camera.js ACTION) */ d.market = marketOf(raw.market); Object.assign(d, skillsOf(raw)); if (isObj(raw.net)) d.net = raw.net; // birlikte sürüş kimliği (net/account.js)
  return d;
}

/** Tarayıcı depolaması; gizli modda ya da node'da null döner. */
function browserStorage() { try { const s = globalThis.window?.localStorage, k = SAVE_KEY + '.dene'; s.setItem(k, '1'); s.removeItem(k); return s; } catch { return null; } }

/**
 * bol: oyuncu daha seçmediyse sınırsız para açık gelir ve öyle yazılır (sonraki sürüm seçeneği kaldırsa da bu telefonda açık kalır).
 * magaza: mağazada satılan sürüm. Sınırsız para yoktur, denemeden açık gelen kayıtta da kapanır ve açılmaz; o sırada alınanlar dolapta kalır.
 */
export function createStore(bus, { storage = browserStorage(), autosave = AUTOSAVE_MS, bol = false, magaza = false, now = Date.now } = {}) {
  let timer = 0;
  const data = load(); if (magaza) data.settings.bol = 'kapali'; else if (bol && !data.settings.bol) data.settings.bol = 'acik';

  function load() {
    let text = null; try { text = storage?.getItem(SAVE_KEY) ?? null; } catch { /* erişim yok: bellekte çalış */ }
    if (text === null) return fresh();
    try { return repairSave(JSON.parse(text)); }
    catch { try { storage.setItem(SAVE_KEY + '.bozuk', text); } catch { /* yedek alınamadı */ } return fresh(); }
  }
  function save() {
    clearTimeout(timer); timer = 0;
    try { if (!storage) return false; storage.setItem(SAVE_KEY, JSON.stringify(data)); return true; }
    catch { // kota doldu: en büyük parça olan hayaletleri bırak, ilerlemeyi kurtar
      try { storage.setItem(SAVE_KEY, JSON.stringify({ ...data, ghosts: {} })); return true; } catch { return false; }
    }
  }
  /** Seyreltilmiş kayıt: art arda gelen değişiklikler tek yazmada toplanır. */
  const touch = () => { if (!timer) { timer = setTimeout(save, autosave); timer.unref?.(); } };

  const owned = id => data.owned.includes(id); let pool = null, count = 0, list = null; /** Takılabilecek her parça; dolap değişince yeniden toplanır. */
  const hand = () => { if (list !== data.owned || count !== data.owned.length) { list = data.owned; count = list.length; pool = pooled(list); } return pool; };
  /** Eldeki parça: alınmış ya da komple bir bisikletinin fabrikasından. */ const has = id => hand().has(id), /** Bu bisikletin yalnız kadrosu mu var? */ frame = id => owned(frameOf(id)), /** Kadrosu da olsa onun. */ mine = id => owned(id) || frame(id);
  /** Bisikletin üstündekilerle donanım; id verilmezse binilen. */ const dress = (id = data.loadout.bike) => (id === data.loadout.bike ? data.loadout : withBike(data.loadout, id, data.builds[id], frame(id))), /** Binmek için eksik yuvalar. */ needs = id => (frame(id) ? missing(dress(id)) : []);
  /** Sınırsız para: alışveriş kasadan bir şey eksiltmez, seviye kilidi de yoktur. Sürerken kazanılan yine birikir; kapatınca o para görünür, alınanlar dolapta kalır. */
  const rich = () => data.settings.bol === 'acik', /** Seviyesi yetiyor mu? */ open = it => rich() || (it.level || 1) <= data.level;
  /** Bugünkü fiyatı. Satın alınmış bir parçanın başka rengi dörtte birine gelir: aynı çatala iki kez tam para verilmez. Rengi daha pahalıysa aradaki fark da ödenir, ucuzunu alıp pahalısına dörtte birle geçilmez. */
  function cost(id) { const it = byId[id], had = FACTORY[it.slot] ? Math.max(0, ...data.owned.map(o => (sameModel(byId[o], it) ? byId[o].price : 0))) : 0; return had ? tidy(Math.max(it.price / 4, it.price - had)) : it.slot === 'bike' ? deal(it.price, id) - (frame(id) ? deal(byId[frameOf(id)].price, id) : 0) : it.slot === 'frame' ? deal(it.price, it.bike) : it.price; }
  /** Bisikletin o günkü fiyatı. Kadrosu olan, komplesine aradaki farkı verir; fark da kadro da aynı indirimi görür: parça parça almak hiçbir gün tek seferden ucuza gelmez. */
  const deal = (price, bike) => dealPrice(price, saleAt(now())?.off(bike));
  /** Alınabilir mi? { ok, code: 'ok' | 'unknown' | 'owned' | 'level' | 'money' } */
  function canBuy(id) {
    const it = Object.hasOwn(byId, id) ? byId[id] : null;
    const code = !it ? 'unknown' : (it.slot === 'frame' ? mine(it.bike) : it.slot === 'bike' ? owned(id) : owned(id) || it.from) ? 'owned' : !open(it) ? 'level' : !rich() && cost(id) > data.money ? 'money' : 'ok'; return { ok: code === 'ok', code };
  }
  function buy(id) { const r = canBuy(id); if (!r.ok) return r; const price = rich() ? 0 : cost(id); own(id); data.stats.spent += price; money(-price, byId[id].name); touch(); bus.emit('buy', { id }); return r; }
  /** Dolaba girer. Komplesi gelen kadronun yerini alır: her yuvada iyi olan kalır, fabrika parçasından zayıf olan (telli fren) iner; alınmış parça dolapta durur, eşitse üstünde kalır. */
  function own(id) {
    data.owned.push(id); const { slot } = byId[id], f = data.owned.indexOf(frameOf(id)); if (slot !== 'bike' || f < 0) return; data.owned.splice(f, 1); count = -1;
    const b = buildOf(data.builds[id], byId[id], hand()); for (const k in b) { const gap = score(withBike(data.loadout, id, b)) - score(withBike(data.loadout, id, { ...b, [k]: FACTORY[k] })); if (owned(b[k]) && byId[b[k]].price ? gap < -1e-6 : gap <= 1e-6) delete b[k]; } if (Object.keys(b).length) data.builds[id] = b; else delete data.builds[id]; if (data.loadout.bike === id) { delete data.loadout.frame; Object.assign(data.loadout, withBike(data.loadout, id, b)); bus.emit('equip', { id, slot: 'bike' }); }
  }
  /** Hediye: bedelsiz dolaba girer; o yuvada hâlâ başlangıç parçası varsa hemen takılır. Zaten varsa false. */
  function gift(id) {
    const it = Object.hasOwn(byId, id) ? byId[id] : null; if (!it || owned(id)) return false;
    own(id); touch(); bus.emit('gift', { id }); if (!byId[data.loadout[it.slot]]?.price) equip(id); return true;
  }
  /**
   * Bisiklet kendi kurulumuyla gelir; parça binilen bisiklete, verilirse on bisikletine takılır ve onda kalır. Uymayan parça takılmaz; fabrikadan gelenin aynısı fabrika parçasıdır.
   * Eksik kadroya binilmez. Tezgâhtaki kadroya takılan parça yalnız onun kurulumuna yazılır, 'fit' olayını yayar.
   */
  function equip(id, on) {
    const it = known(id); if (!it || it.slot === 'frame' || (it.slot === 'bike' ? !mine(id) || needs(id).length : !has(id) && id !== FACTORY[it.slot])) return false; const { slot } = it, l = data.loadout, bid = on || l.bike, bike = byId[bid], bare = frame(bid);
    if (FACTORY[slot]) { if (!mine(bid) || !fits(it, bike) && !(it.lend && !bare) || bare && id === FACTORY[slot] && NEED.includes(slot)) return false; if (bare && !it.price && id !== FACTORY[slot] && id !== plainOf(slot, bike) && !hand().lent.has(id)) return false; if (id === FACTORY[slot] ? bare : bare ? id === plainOf(slot, bike) : it === stock(bike, slot) || it.from === bid || !fits(it, bike) || FREE.includes(id) && !hand().lent.has(id)) id = bare ? plainOf(slot, bike) : FACTORY[slot]; }
    const now = FACTORY[slot] ? dress(bid) : l; if (now[slot] === id) return true;
    if (slot === 'bike') { delete l.frame; Object.assign(l, dressed(id)); } else if (bid === l.bike) l[slot] = id;
    if (FACTORY[slot]) { const b = data.builds[bid] = { ...data.builds[bid], [slot]: id }; if (id === (bare ? plainOf(slot, bike) : FACTORY[slot])) delete b[slot]; if (!Object.keys(b).length) delete data.builds[bid]; }
    touch(); bus.emit(FACTORY[slot] && bid !== l.bike ? 'fit' : 'equip', { id, slot }); return true;
  }
  const dressed = id => withBike(data.loadout, id, data.builds[id], frame(id));
  /** Yuvaya elden takılabilecekler. */
  const spares = (bid, slot) => [...hand()].map(i => byId[i]).filter(i => i.slot === slot && fits(i, byId[bid]) && i.id !== FACTORY[slot] && (i.price > 0 || hand().lent.has(i.id)));
  /** Eldeki en iyi parçalar: { yuva: sürüşü en çok iyileştiren }. Üstündekinden iyisi olmayan yuva yazılmaz. */
  function bestOf(bid = data.loadout.bike) {
    const l = { ...dress(bid) }, r = {}; for (const slot in FACTORY) { if (/^paint/.test(slot)) continue; let top = score(l); for (const i of spares(bid, slot)) { const v = score({ ...l, [slot]: i.id }); if (v > top + 1e-6) { top = v; r[slot] = i.id; } } if (r[slot]) l[slot] = r[slot]; } return r;
  }
  /** Yalnız kadrosu alınırsa: { have: yuvaları elindekilerle dolan, lack: alınacak olan, total: kadro ve eksiklerin en ucuzu, dear: komplesi bundan pahalı değil }. */
  function bill(bid) {
    const have = [], lack = [], b = byId[bid]; let total = cost(frameOf(bid)); for (const slot of needOf(b)) if (spares(bid, slot).length) have.push(slot); else { lack.push(slot); total += cheapest(b, slot).price; } return { have, lack, total, dear: total >= cost(bid) };
  }
  /** Onları takar, takılanların yuvalarını döndürür. */
  const fitBest = bid => { const r = bestOf(bid); return Object.keys(r).filter(slot => equip(r[slot], bid)); };
  /** Alınmamış parça hangi bisikletinden geliyor? */
  const origin = id => (owned(id) && byId[id].price > 0 ? null : data.owned.find(o => byId[o].slot === 'bike' && factoryId(byId[o], byId[id].slot) === id) || null);
  /* Beceriler (data/skills.js) */
  /** Sıradaki basamak: { level: şimdiki, top, need, at: o yolda yapılan, done: 0..1, cost, ok: parası yetiyor }. */
  function lesson(id) {
    const level = data.skills[id], top = level >= TOP; if (top) return { level, top, need: 0, at: 0, done: 1, cost: 0, ok: false };
    const need = skillById[id].need[level], at = data.practice[id], cost = priceAt(level, at / need); return { level, top, need, at, done: at / need, cost, ok: rich() || cost <= data.money };
  }
  const rise = id => { data.skills[id]++; data.practice[id] = 0; touch(); bus.emit('skill', { id, level: data.skills[id] }); };
  /** Sıradaki basamağı satın alır; olduysa true. Üstünde çalışılmış pay fiyattan düşmüştür. */
  function learn(id) { const q = lesson(id); if (q.top || !q.ok) return false; const price = rich() ? 0 : q.cost; data.stats.spent += price; money(-price, 'skill'); rise(id); return true; }
  /** Sürerken yapılan n birim. Çubuk dolduysa basamak bedava gelir ve true döner; artan sonrakine geçer. */
  function practise(id, n) {
    const q = lesson(id); if (q.top || !(n > 0)) return false; const at = q.at + n; if (at < q.need) { data.practice[id] = at; touch(); return false; }
    rise(id); if (data.skills[id] < TOP) data.practice[id] = Math.min(at - q.need, skillById[id].need[data.skills[id]] * 0.5); return true;
  }
  /* Coin dükkânı (data/market.js) */
  const M = () => data.market;
  /** Bugünün hediyesi: { step, money, ready }. Kaçırılan gün sırayı bozmaz; saati geri alınmış telefonda yeniden verilmez. */
  const daily = () => ({ step: M().step, money: GIFTS[M().step], ready: dayOf(now()) > M().got });
  function takeDaily() { const g = daily(); if (!g.ready) return 0; const m = M(); m.got = dayOf(now()); m.step = (m.step + 1) % GIFTS.length; money(g.money, 'daily'); save(); return g.money; }
  /** Günün üç görevi: [{ name, n, at: yapılan, done, paid }]. Yeni günde sayılar o andan başlar. */
  function tasks() {
    const m = M(), day = dayOf(now()); if (day > m.day) { Object.assign(m, { day, base: {}, paid: [] }); for (const q of tasksOf(day)) m.base[q.stat] = data.stats[q.stat] || 0; touch(); }
    return tasksOf(m.day).map((q, i) => { const at = Math.min(q.n, Math.max(0, Math.floor((data.stats[q.stat] || 0) - (m.base[q.stat] || 0)))); return { name: q.name, n: q.n, at, done: at >= q.n, paid: m.paid.includes(i), money: TASK_PAY }; });
  }
  function takeTask(i) { const q = tasks()[i]; if (!q?.done || q.paid) return 0; M().paid.push(i); money(q.money, 'daily'); save(); return q.money; }
  /** Alınmayı bekleyen hediye ve görev sayısı. */
  const waiting = () => +daily().ready + tasks().filter(q => q.done && !q.paid).length;
  const starter = () => !M().starter && data.stats.time >= STARTER.after && !mine(STARTER.items[0]); // kadrosunu alana sunulmaz: ödediği kadro boşa gitmesin
  /** Mağazanın onayladığı satın alma. receipt: mağazanın fişi; aynı fiş bir kez işlenir. İlk Coin paketi iki kat gelir. Verilen Coin'i döndürür, tanınmayan ya da işlenmiş fişte 0. Oda geçişinin (ROOMS) yalnız fişi yazılır: Coin değildir, ilk paketin iki katını da harcamaz; geçişi sunucu verir. */
  function grant(id, receipt) {
    const p = PACKS.find(q => q.id === id) || (id === STARTER.id && STARTER), m = M(); if (receipt && !m.seen.includes(receipt) && ROOMS.some(q => q.id === id)) { m.seen.push(receipt); save(); return 0; } if (!p || !receipt || m.seen.includes(receipt)) return 0; const pack = p !== STARTER, n = p.coins * (pack && !m.bought ? 2 : 1); m.seen.push(receipt);
    if (pack) m.bought++; else { m.starter = true; for (const it of p.items) gift(it); } money(n, 'shop'); save(); return n;
  }
  /** quiet: olay yayılmaz; sürerken kazanılan kesede birikir, toplamı sonra bir kez duyurulur (missions-purse.js). */
  function money(n, why = '', quiet = false) {
    n = Math.round(num(n, 0, -1e12)); n = Math.max(n, -data.money); if (!n) return data.money;
    data.money += n; if (n > 0) data.stats.earned += n; touch(); if (!quiet) bus.emit('money', { amount: n, total: data.money, why }); return data.money;
  }
  function xp(n, quiet = false) {
    n = Math.round(num(n)); if (!n) return data.level; data.xp += n; touch(); const l = levelForXp(data.xp);
    while (data.level < l) { data.level++; if (!quiet) bus.emit('level', { level: data.level }); } return data.level;
  }
  function setting(k, v) { if (v === undefined || (magaza && k === 'bol')) return data.settings[k]; data.settings[k] = LIMITS[k] ? num(v, SETTINGS[k], ...LIMITS[k]) : v; touch(); bus.emit('setting', { key: k, value: data.settings[k] }); return data.settings[k]; }
  /** İstatistik işle. mode 'add' toplar, 'max' rekoru saklar. */
  function stat(k, v, mode = 'add') { const o = data.stats[k] || 0; if (!Number.isFinite(v)) return o; const n = mode === 'max' ? Math.max(o, v) : o + v; if (n !== o) { data.stats[k] = n; touch(); } return n; }
  /** İlerlemenin yerine next geçer; ayarlar ve birlikte sürüş kimliği telefonda kalır (kayıt kodu kimseyi başka sunucuya götüremesin). */
  function swap(next) {
    const { settings, loadout, net } = data; Object.assign(data, next, { settings, net }); save(); bus.emit('reset', {});
    for (const { id: slot } of SLOTS) if (data.loadout[slot] !== loadout[slot]) bus.emit('equip', { id: data.loadout[slot], slot }); // modeller eski donanımda kalmasın
  }
  const reset = () => swap(fresh()), /** Başka aygıttan taşınan kaydı alır (savecode.js). */ adopt = raw => swap(repairSave(raw));

  // Sayfa kapanırken ya da arka plana geçerken bekleyen kaydı kaçırma
  const w = globalThis.window, flush = () => { if (timer) save(); };
  w?.addEventListener?.('pagehide', flush);
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

  return { data, magaza, has, frame, mine, dress, needs, spares, origin, bill, bestOf, fitBest, lesson, learn, practise, buy, canBuy, cost, sale: () => saleAt(now()), daily, takeDaily, tasks, takeTask, waiting, starter, grant, gift, equip, owned, money, xp, setting, stat, save, touch, reset, adopt, open, xpK: () => levelProgress(data), get rich() { return rich(); }, /** Ekranda yazan para. */ get purse() { return rich() ? Infinity : data.money; }, get persistent() { return !!storage; } };
}

/** Duraklatma/garaj ekranı için hazır istatistik satırları: [{label, value}] */
export function statRows(d) {
  const s = d.stats, h = Math.floor(s.time / 3600), m = Math.floor(s.time / 60) % 60;
  return [
    [t('Time on the bike'), h ? t('{h} h {m} min', { h, m }) : t('{m} min', { m })], [t('Distance'), t('{n} km', { n: fmt(s.dist / 1000, 1) })], [t('Top speed'), t('{n} km/h', { n: fmt(s.topSpeed, 0) })],
    [t('Longest air'), t('{n} s', { n: fmt(s.air, 2) })], [t('Biggest drop'), t('{n} m', { n: fmt(s.drop, 1) })], [t('Longest wheelie'), t('{n} m', { n: fmt(s.wheelie, 0) })], [t('Longest stoppie'), t('{n} m', { n: fmt(s.stoppie, 0) })], [t('Best combo'), fmt(s.combo, 0)], [t('Transfers'), fmt(s.transfers)],
    [t('Stair to stair in a row'), fmt(s.stairRun)], [t('Perfect landings'), fmt(s.perfect)], [t('Deliveries'), fmt(s.deliveries)], [t('Crashes'), fmt(s.crashes)], [t('Coins earned'), coins(s.earned)],
  ].map(([label, value]) => ({ label, value }));
}
