import { POINTER, httpOf, nameOf, readServer, typedServer } from './config.js';
import { PROTOCOL } from './codec.js';

const FRESH = 60e3, REST = 60e3, SOON = 3000, HEALTH = 6000, FILE = 6000; // ms: bu kadar yeni yoklama yeniden sorulmaz; herkese açık dosyaya en çok bu arayla bakılır, sunucu susmuşsa ikincisiyle; ikisinin yanıtı bu kadar beklenir
const OWN = new Set(['public', 'built']); // bu kaynakların sunucuları oyunun sahibinindir

/**
 * Oyunun sunucusunu bulur (docs/ONLINE.md "Oyun sunucusunu nasıl bulur"). Kaynaklar sırayla: oyuncunun yazdığı, herkese açık dosya, derlenen, davetten öğrenilen; yoklamaya yanıt veren ilk adres kullanılır.
 * Kayıtta store.data.net kutusunda durur: { server: yazılan, public: dosyada son görülen, friend: davetten gelen }. Oyuncu istemeden (find, set, visit) buradan istek çıkmaz.
 *   move(adres, taşı): başka sunucuya geçiliyor; taşı: ikisi de sahibin, kimlik de denenebilir · engaged(): odada ya da bağlı · reach(kökenler): Android kabuğu yalnız bunlara izin verir
 */
export function createFinder({ store, bus, move, engaged, built = '', pointer = POINTER, reach = () => {}, fetch = (...a) => globalThis.fetch(...a), connected = () => globalThis.navigator?.onLine !== false, now = () => performance.now() }) {
  const { data } = store, box = () => data.net || {}, keep = (k, v) => { if ((box()[k] || '') === v) return; data.net ||= {}; if (v) data.net[k] = v; else delete data.net[k]; store.save(); };
  const typed = () => readServer(box().server), seen = () => readServer(box().public), friend = () => readServer(box().friend), sources = () => [[typed(), 'typed'], [seen(), 'public'], [built, 'built'], [friend(), 'invite']].filter(([a]) => a);
  let [address, from] = sources()[0] || ['', ''], state = 'idle', why = '', extra = {}, riders = 0, at = -1e9, running = null, turn = 0, asked = -1e9, filed = null; // turn: yazılan adres süren aramanın sonucunu boşa çıkarır

  const trying = []; // şu an yoklanan adresler
  const gate = () => reach([pointer && new URL(pointer).origin, ...[address, ...trying].filter(Boolean).map(httpOf)].filter((o, i, l) => o && l.indexOf(o) === i));
  const answer = () => ({ ...extra, ok: state === 'on', why, state, address, riders }), tell = () => bus.emit('net', { what: 'server' });
  function show(s, reason = '', more = {}) { state = s; why = reason; extra = more; tell(); return answer(); }

  /** -> { ok, text } ya da ağ hiç yanıt vermediyse null. */
  async function read(url, wait, options) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait); try { const r = await fetch(url, { signal: stop.signal, cache: 'no-store', credentials: 'omit', ...options }); return { ok: r.ok, text: r.type === 'opaque' ? '' : (await r.text()).slice(0, 4000) }; } catch { return null; } finally { clearTimeout(timer); }
  }
  /** Bu adreste bizim sunucumuz mu var? */
  async function check(a, curious = false) { trying.push(a); gate(); try { return await probe(a, curious); } finally { trying.splice(trying.indexOf(a), 1); } }
  async function probe(a, curious) {
    const base = httpOf(a), r = await read(base + '/health', HEALTH); let m = null; try { m = JSON.parse(r.text); } catch { /* başka bir site ya da yanıt yok */ }
    if (r?.ok && m?.ok === true && (m.game === 'junior-freeride' || m.game === undefined && 'rooms' in m)) return m.protocol === undefined || m.protocol === PROTOCOL ? { ok: true, riders: m.riders | 0 } : { ok: false, why: 'version', v: m.protocol };
    if (m?.error === 'day' && m.until) return { ok: false, why: 'day', until: m.until }; // bedava sunucunun günlük hakkı bitmiş
    if (!r && !connected()) return { ok: false, why: 'offline' }; return { ok: false, why: r || curious && await read(base + '/', 3000, { mode: 'no-cors' }) ? 'other' : curious ? 'silent' : 'net' }; // başka site oyuna izin vermediği için yanıtı okunamaz: orada olduğu izinsiz soruyla anlaşılır
  }
  /** Herkese açık dosya. -> { server: adres ya da '' } · { bad: true } dosya yok ya da bozuk · null: dosyaya ulaşılamadı */
  async function publicFile(rest) {
    if (!pointer) return null; if (now() - asked < rest) return filed; asked = now(); filed = null; gate(); const r = await read(pointer, FILE); if (!r) { asked = -1e9; return null; }
    try { const m = JSON.parse(r.text); if (r.ok && typeof m.server === 'string' && (!m.server.trim() || typedServer(m.server))) return filed = { server: typedServer(m.server) }; } catch { /* giriş isteyen bir ağın sayfası da olabilir */ } return filed = { bad: true };
  }

  function use(a, source, r) {
    if (a !== address) { const own = OWN.has(from) && OWN.has(source); address = a; from = source; at = now(); riders = r.riders; state = 'on'; gate(); move(a, own); } else from = source; at = now(); riders = r.riders; return show('on');
  }
  /** Dosyadaki adres bilinenden başka çıktı: sahibi taşınmış ya da kapatmış. Odadaki oyuncu yerinden edilmez, sonraki aramada geçer. */
  async function follow(p, mine) {
    if (!p || p.bad || p.server === seen() || turn !== mine) return false; if (!p.server) { keep('public', ''); if (from === 'public' && !engaged()) { running = null; await find(true); } return true; }
    const r = await check(p.server); if (!r.ok || turn !== mine) return false; keep('public', p.server); if (!engaged()) use(p.server, 'public', r); return true;
  }
  async function look(again) {
    const mine = turn, stale = () => turn !== mine; if (state !== 'on') show('busy');
    if (engaged() && address) { const r = await check(address); if (stale()) return answer(); if (r.ok) return use(address, from, r); return show('down', r.why === 'other' ? 'net' : r.why, r); }
    let bad = null; const attempt = async (a, source) => { const r = await check(a); if (stale()) return true; if (r.ok) { use(a, source, r); return true; } if (!bad || r.why === 'version') bad = { ...r, why: r.why === 'other' ? 'net' : r.why }; return false; };
    if (typed() && await attempt(typed(), 'typed')) return answer();
    const file = publicFile(again ? 0 : REST), known = seen(); if (known && await attempt(known, 'public')) { if (!stale()) file.then(p => follow(p, mine)); return answer(); }
    const p = await file; if (stale()) return answer(); if (p && !p.bad) { if (!p.server) keep('public', ''); else if (p.server !== known) { keep('public', p.server); if (await attempt(p.server, 'public')) return answer(); } }
    for (const [a, source] of [[built, 'built'], [friend(), 'invite']]) if (a && await attempt(a, source)) return answer();
    const [first] = sources(); if (first) return show('down', bad?.why || 'net', bad || {}); if (address) { address = from = ''; move('', false); } return show('none', p ? '' : connected() ? pointer ? 'net' : '' : 'offline');
  }
  /** Oyuncu birlikte sürmek istiyor: sunucu ayakta mı, nerede? Aynı anda bir kez koşar. */
  function find(again = false) { if (running) return running; if (!again && state === 'on' && now() - at < FRESH) return Promise.resolve(answer()); const p = running = look(again).finally(() => { if (running === p) running = null; }); return p; }
  const settle = () => { turn++; running = null; };
  /** Oyuncunun seçtiği adres. Yoklanırken başlayan aramalar bunun sonucunu bekler: yoksa davetle gelinen sunucudan herkese açık olana geri dönülürdü. */
  function choose(a, curious, done) {
    settle(); const mine = turn, p = running = check(a, curious).then(r => { if (turn !== mine) return { ok: false, why: '' }; if (running === p) running = null; if (r.ok) return done(r); if (state !== 'on' && state !== 'down') find(); return r; }); return p;
  }
  if (address) gate();

  return {
    get address() { return address; }, get name() { return nameOf(address); }, get from() { return from; }, get state() { return state; }, get why() { return why; }, get more() { return extra; }, get riders() { return riders; }, get typed() { return nameOf(typed()); }, find,
    /** Yazılan adres. Tutmazsa hiçbir şey değişmez. */
    set(text) { const a = typedServer(text); return a ? choose(a, true, r => { keep('server', a); return use(a, 'typed', r); }) : Promise.resolve({ ok: false, why: 'typo' }); },
    clear() { settle(); keep('server', ''); at = -1e9; if (state === 'on') state = 'idle'; return find(true); },
    /** Davetteki sunucu: ona geçilir, bilinenlerin sonuna yazılır. */
    visit: a => choose(a, true, r => { const known = sources().find(([x]) => x === a); if (!known) keep('friend', a); return use(a, known?.[1] || 'invite', r); }),
    /** Bilinen adres sustu: sahibi başka sunucuya geçmiş olabilir. Yazılan adreste sorulmaz, onu oyuncu seçti. Dönen: geçildi mi. */
    async lost() { if (from === 'typed' || !address || !connected()) return false; const mine = turn, was = address, p = await publicFile(SOON); if (!p?.server || p.server === was || turn !== mine) return false; const r = await check(p.server); if (!r.ok || turn !== mine) return false; keep('public', p.server); use(p.server, 'public', r); return true; },
  };
}
