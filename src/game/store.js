import { ITEMS, SLOTS, byId, withBike, DEFAULT_LOADOUT } from '../data/catalog.js';

/**
 * Kalıcı oyuncu kaydı: para, seviye, dolap, istatistik, ayarlar.
 * `store.data` nesnesinin kimliği hiç değişmez (reset dahil); başka modüller referansını saklayabilir.
 */
export const SAVE_KEY = 'junior-freeride', SAVE_VERSION = 2, START_MONEY = 500, MAX_LEVEL = 50;
const AUTOSAVE_MS = 5000;

/** Bir seviyeye ulaşmak için gereken TOPLAM deneyim: 2→500, 3→1500, 5→5000, 7→10500, 10→22500. */
export const xpForLevel = l => 250 * l * (l - 1);
export const levelForXp = xp => Math.min(MAX_LEVEL, Math.max(1, Math.floor((1 + Math.sqrt(1 + 4 * Math.max(0, xp) / 250)) / 2 + 1e-9)));
/** Seviye çubuğu 0..1 */
export const levelProgress = d => d.level >= MAX_LEVEL ? 1 : (d.xp - xpForLevel(d.level)) / (xpForLevel(d.level + 1) - xpForLevel(d.level));
/** 12345 -> "12.345 ₺" */
const nokta = n => Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export const lira = n => nokta(n) + ' ₺';

const FREE = ITEMS.filter(i => !i.price).map(i => i.id);
/** İstatistikler. dist ve crashes değerlerini main.js işler, gerisini missions.js. dist m, time/air s, topSpeed km/sa, drop ve stairs m; kalanlar adet/puan. */
const STATS = { dist: 0, stairs: 0, time: 0, air: 0, drop: 0, topSpeed: 0, combo: 0, combos: 0, tricks: 0, perfect: 0, crashes: 0, transfers: 0, chain: 0, raceWins: 0, zoneWins: 0, deliveries: 0, simitSold: 0, earned: 0, spent: 0 };
/**
 * assist: sürüş yardımı. controls: dokunmatik düzen ('basit' kendiliğinden pedallar). steerBy: 'cubuk' | 'tus' (sol/sağ düğmesi). hand: zıpla düğmesinin eli.
 * padScale / padAlpha: düğme boyu ve saydamlığı. buzz: titreşim. fps: kare hızı sınırı. autoLevel / autoKey: ölçülen görüntü kademesi ve ölçüldüğü ekran kartı.
 */
const SETTINGS = { quality: 'auto', sound: 0.8, music: 0.5, sens: 1, invert: false, cam: 0, hour: 17, assist: 'kolay', controls: 'basit', steerBy: 'cubuk', hand: 'sag', padScale: 1, padAlpha: 0.85, buzz: true, fps: 'auto', olcum: true, autoLevel: '', autoKey: '' };
const LIMITS = { sound: [0, 1], music: [0, 1], sens: [0.1, 5], hour: [0, 24], cam: [0, 3], padScale: [0.75, 1.5], padAlpha: [0.25, 1] };
const CHOICES = { quality: ['auto', 'low', 'mid', 'high'], assist: ['kolay', 'normal', 'pro'], controls: ['basit', 'klasik'], steerBy: ['cubuk', 'tus'], hand: ['sag', 'sol'], fps: ['auto', '30', '60', 'max'], autoLevel: ['', 'low', 'mid', 'high'] };

const isObj = o => !!o && typeof o === 'object' && !Array.isArray(o);
const num = (v, d = 0, a = 0, b = 1e12) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d);
const nums = o => { const r = {}; if (isObj(o)) for (const k of Object.keys(o)) if (Number.isFinite(o[k])) r[k] = o[k]; return r; };
const fresh = () => ({ v: SAVE_VERSION, money: START_MONEY, xp: 0, level: 1, owned: [...FREE], loadout: { ...DEFAULT_LOADOUT }, done: {}, best: {}, found: [], ghosts: {}, stats: { ...STATS }, settings: { ...SETTINGS } });

/** Eski sürüm kaydını bir sonrakine taşıyan adımlar: MIGRATE[n] n -> n+1. Alınmış hiçbir şey, para ve madalya eksilmez. */
const MIGRATE = {
  /**
   * 3.0. Öğretici kalktı. "Tepeden Limana" artık denizde bitiyor: eski yoldan kalan derece ve hayalet yeni yolla yarışamaz, madalyası kalır.
   * Başlangıç kıyafeti yenilendi: eskiden tek bedava seçenek bere ve kottu; o yuvaya hiç para harcamamış oyuncu yenisini giyer, seçerek giyenin üstü değişmez.
   */
  1(raw) {
    const without = (o, k) => { if (!isObj(o)) return o; const r = { ...o }; delete r[k]; return r; }, L = 'tepedenLimana', done = without(raw.done, 'tutorial'), t = isObj(raw.best) && raw.best[L];
    if (t > 0 && isObj(done) && !done['md:' + L]) { const m = 3 - [42, 58, 100].filter(s => t > s).length; if (m) done['md:' + L] = m; } // ilk sürüm madalyayı yazmıyor, dereceden çıkarıyordu: o yolun kolaydaki süreleri
    const loadout = isObj(raw.loadout) ? { ...raw.loadout } : raw.loadout, bought = slot => Array.isArray(raw.owned) && raw.owned.some(id => Object.hasOwn(byId, id) && byId[id].slot === slot && byId[id].price > 0);
    if (isObj(loadout)) { if (loadout.helmet === 'he_bere' && !bought('helmet')) loadout.helmet = 'he_mahalle'; if (loadout.pants === 'pt_kot' && !bought('pants')) loadout.pants = 'pt_junior'; }
    return { ...raw, loadout, done, best: without(raw.best, L), ghosts: without(raw.ghosts, L) };
  },
};

/** Ne gelirse gelsin geçerli bir kayıt döndürür; tanınmayan ve bozuk alanlar varsayılana düşer. */
export function repairSave(raw) {
  const d = fresh(); if (!isObj(raw)) return d;
  for (let v = num(raw.v, SAVE_VERSION, 0); v < SAVE_VERSION; v++) raw = MIGRATE[v]?.(raw) || raw;
  d.money = Math.round(num(raw.money, START_MONEY)); d.xp = Math.round(num(raw.xp)); d.level = levelForXp(d.xp);
  if (Array.isArray(raw.owned)) d.owned = [...new Set([...FREE, ...raw.owned.filter(id => typeof id === 'string' && Object.hasOwn(byId, id))])];
  if (isObj(raw.loadout)) for (const { id: slot } of SLOTS) { const id = raw.loadout[slot]; if (d.owned.includes(id) && byId[id].slot === slot) d.loadout[slot] = id; }
  // Fabrika donanımından önceki kayıt: alınmış bisikletlerin parçaları bir kez verilir, binilende daha iyiyse takılır
  const kits = d.owned.flatMap(id => byId[id].kit || []).filter(id => !d.owned.includes(id)); if (kits.length) { const l = withBike(d.loadout, d.loadout.bike); d.owned = [...new Set([...d.owned, ...kits])]; for (const s of ['brakes', 'tires']) if (kits.includes(l[s])) d.loadout[s] = l[s]; }
  d.done = nums(raw.done); d.best = nums(raw.best);
  if (Array.isArray(raw.found)) d.found = [...new Set(raw.found.filter(i => Number.isInteger(i) && i >= 0))];
  if (isObj(raw.ghosts)) for (const k of Object.keys(raw.ghosts)) { const g = raw.ghosts[k]; if (isObj(g) && Array.isArray(g.o) && typeof g.d === 'string') d.ghosts[k] = g; }
  const s = nums(raw.stats); for (const k of Object.keys(s)) d.stats[k] = Math.max(0, s[k]);
  if (isObj(raw.settings)) for (const [k, v] of Object.entries(raw.settings)) {
    if (!['string', 'number', 'boolean'].includes(typeof v) || (typeof v === 'number' && !Number.isFinite(v)) || (CHOICES[k] && !CHOICES[k].includes(v))) continue;
    d.settings[k] = LIMITS[k] ? num(v, d.settings[k], ...LIMITS[k]) : v;
  }
  d.settings.cam = Math.round(d.settings.cam);
  return d;
}

/** Tarayıcı depolaması; gizli modda ya da node'da null döner. */
function browserStorage() { try { const s = globalThis.window?.localStorage, k = SAVE_KEY + '.dene'; s.setItem(k, '1'); s.removeItem(k); return s; } catch { return null; } }

export function createStore(bus, { storage = browserStorage(), autosave = AUTOSAVE_MS } = {}) {
  let timer = 0;
  const data = load();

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

  const owned = id => data.owned.includes(id);
  /** Alınabilir mi? {ok, code, reason} */
  function canBuy(id) {
    const it = Object.hasOwn(byId, id) ? byId[id] : null;
    if (!it) return { ok: false, code: 'unknown', reason: 'Böyle bir ürün yok' };
    if (owned(id)) return { ok: false, code: 'owned', reason: 'Bu zaten senin' };
    if ((it.level || 1) > data.level) return { ok: false, code: 'level', reason: `${it.level}. seviyede açılır` };
    if (it.price > data.money) return { ok: false, code: 'money', reason: `${lira(it.price - data.money)} eksik` };
    return { ok: true, code: 'ok', reason: '' };
  }
  /** Bisiklet fabrika donanımıyla gelir; takılı olandan iyi parçaları hemen takılır (withBike). */
  function buy(id) {
    const r = canBuy(id); if (!r.ok) return r;
    const it = byId[id]; data.owned.push(id); data.stats.spent += it.price; if (it.kit) { const l = withBike(data.loadout, id); for (const p of it.kit) { if (!owned(p)) data.owned.push(p); if (l[byId[p].slot] === p) equip(p); } } money(-it.price, it.name); touch(); bus.emit('buy', { id }); return r;
  }
  /** Hediye: bedelsiz dolaba girer; o yuvada hâlâ başlangıç parçası varsa hemen takılır. Zaten varsa false. */
  function gift(id) {
    const it = Object.hasOwn(byId, id) ? byId[id] : null; if (!it || owned(id)) return false;
    data.owned.push(id); touch(); bus.emit('gift', { id }); if (!byId[data.loadout[it.slot]]?.price) equip(id); return true;
  }
  function equip(id) {
    if (!owned(id)) return false; const slot = byId[id].slot; if (data.loadout[slot] === id) return true;
    data.loadout[slot] = id; touch(); bus.emit('equip', { id, slot }); return true;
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
  function setting(k, v) { if (v === undefined) return data.settings[k]; data.settings[k] = LIMITS[k] ? num(v, SETTINGS[k], ...LIMITS[k]) : v; touch(); bus.emit('setting', { key: k, value: data.settings[k] }); return data.settings[k]; }
  /** İstatistik işle. mode 'add' toplar, 'max' rekoru saklar. */
  function stat(k, v, mode = 'add') { const o = data.stats[k] || 0; if (!Number.isFinite(v)) return o; const n = mode === 'max' ? Math.max(o, v) : o + v; if (n !== o) { data.stats[k] = n; touch(); } return n; }
  /** İlerlemenin yerine next geçer, ayarlar kalır. */
  function swap(next) {
    const { settings, loadout } = data; Object.assign(data, next, { settings }); save(); bus.emit('reset', {});
    for (const slot in data.loadout) if (data.loadout[slot] !== loadout[slot]) bus.emit('equip', { id: data.loadout[slot], slot }); // modeller eski donanımda kalmasın
  }
  const reset = () => swap(fresh()), /** Başka aygıttan taşınan kaydı alır (savecode.js). */ adopt = raw => swap(repairSave(raw));

  // Sayfa kapanırken ya da arka plana geçerken bekleyen kaydı kaçırma
  const w = globalThis.window, flush = () => { if (timer) save(); };
  w?.addEventListener?.('pagehide', flush);
  globalThis.document?.addEventListener?.('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

  return { data, buy, canBuy, gift, equip, owned, money, xp, setting, stat, save, touch, reset, adopt, xpK: () => levelProgress(data), get persistent() { return !!storage; } };
}

const fmt = (v, d = 0) => v.toFixed(d).replace('.', ',');
/** Duraklatma/garaj ekranı için hazır istatistik satırları: [{label, value}] */
export function statRows(d) {
  const s = d.stats, h = Math.floor(s.time / 3600), m = Math.floor(s.time / 60) % 60;
  return [
    ['Sürüş süresi', h ? `${h} sa ${m} dk` : `${m} dk`], ['Toplam yol', `${fmt(s.dist / 1000, 1)} km`], ['En yüksek hız', `${fmt(s.topSpeed)} km/sa`],
    ['En uzun hava süresi', `${fmt(s.air, 2)} sn`], ['En yüksek düşüş', `${fmt(s.drop, 1)} m`], ['En iyi kombo', nokta(s.combo)], ['Transfer', fmt(s.transfers)],
    ['En uzun transfer zinciri', fmt(s.chain)], ['Kusursuz iniş', fmt(s.perfect)], ['Teslimat', fmt(s.deliveries)], ['Yere kapaklanma', fmt(s.crashes)], ['Toplam kazanç', lira(s.earned)],
  ].map(([label, value]) => ({ label, value }));
}
