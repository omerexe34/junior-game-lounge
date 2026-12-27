/* global __VERSION__, __DENEME__ */
import { DurableObject } from 'cloudflare:workers';
import { createCore } from '../../src/core.js';
import { CORS } from '../../src/http.js';
import { createLimiter, network } from '../../src/limits.js';
import { Refusal } from '../../src/refusal.js';
import { createOwner } from '../../src/sahip.js';
import { STEPS } from '../../src/schema.js';
import { counts, page, pour } from '../../src/tasi.js';
import { backdoor } from './deneme.js';
import { openDepo, spent } from './depo.js';
import { createDay } from './gun.js';

const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev', TRY = typeof __DENEME__ === 'boolean' && __DENEME__; // TRY: yalnız sınamaların paketinde doğrudur; yüklenen sunucuda arka kapı kapalıdır
const COST = 14; // parola özeti: 16 MB bellek. Kiralık sunucudaki 16 burada 64 MB isterdi, nesnenin bütün belleği 128 MB'tır
const HOME = { flood: [14, 300], crowd: 24, same: 8, joins: [[1 / 300, 20], [1 / 600, 10]] }; // herkese açık bedava ev dardır (core.js): telefon saniyede en çok 6,2 ileti yollar, 14'ten çoğu robottur. Bir okulun, bir yurdun internetinden 24 kişi birden sürebilir
const CITY = 64, CITY_PACK = 3; // açık şehrin yeri: oyun bunu sunucudan okur (kiralık sunucuda JF_CITY, 300). Burada dolu bir şehir günün hakkını iki saatte bitirir; şehirde yabancılar bir vuruş daha geriden görünür, gelen ileti üçte bire iner
const PACK = 2; // telefonun bir iletiye koyduğu durum: gelen iletiler günlük haktan düşer (ölçüm ve tablo docs/ONLINE.md "Bulut")

/** Cloudflare'in soketi, play.js'in beklediği düz hâle. Yollanamadan bekleyeni bilinmez, yoklaması yoktur. */
function lineOver(ws, play, day, address) {
  let open = true, line = null; const shut = () => { if (!open) return; open = false; line.close(); }, close = (code, why) => { try { ws.close(code, why); } catch { /* kapanmış */ } };
  line = play.serve({ get open() { return open; }, piled: 0, ping: null, send(d) { if (open) try { ws.send(d); } catch { shut(); } }, close(code, why) { close(code, why); shut(); }, kill() { close(1011, ''); shut(); } }, address);
  ws.addEventListener('message', e => { day.message(address); if (open) line.message(typeof e.data === 'string' ? e.data : new Uint8Array(e.data)); }); ws.addEventListener('close', shut); ws.addEventListener('error', shut);
}

/**
 * Bütün sunucu: tek nesne, tek veritabanı. Kuralları core.js'tedir. Bağlı kimse yokken Cloudflare nesneyi bellekten atar; hesaplar, kayıtlar, dereceler ve süren inişler depoda durur,
 * odalar durmaz: dönen telefonlar odayı kodundan yeniden kurar (join again).
 */
export class Sunucu extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); const born = Date.now(), test = TRY ? JSON.parse(env.DENEME || '{}') : null; this.errors = []; this.timers = [];
    const db = openDepo(ctx.storage); this.day = createDay(db, test?.times); // sınamada times ile gün hızlı biter
    this.core = createCore({ ...HOME, db, day: this.day, swept: { get at() { return (db.note('swept') || 0) * 1000; }, set at(t) { db.note('swept', Math.round(t / 1000)); } }, now: () => Date.now() - born, up: () => Math.round((Date.now() - born) / 1000), version: VERSION, mail: env.MAIL || '', play: env.PLAY_KEY ? { key: env.PLAY_KEY } : null, apple: { test: env.APPLE_TEST === '1' }, room: +env.ROOM_TEST, max: 400, logN: COST, pack: PACK, city: CITY, cityPack: CITY_PACK, copies: 30, ...test, ...(TRY && { log: { error: (...a) => { this.errors.push(a.join(' ')); } } }) });
  }
  /** Yoklama saatleri yalnız bağlı biri varken döner: boş sunucu uyur. */
  pulse() {
    if (this.timers.length) return; const { core } = this, { play } = core; let k = 0;
    this.timers = [setInterval(() => { core.check(); if (++k % 120 === 0) core.minute(); if (!play.size) { this.day.save(); this.timers.forEach(clearInterval); this.timers = []; } }, 500)];
  }
  /**
   * Sahibin işleri (yolla.mjs --yedek, --yukle, --yonet); anahtarına kapı bakar. Yükleme parça parça gelir, hepsi varınca tek hamlede yerine geçer: yarıda kalan hiçbir şeyi değiştirmez.
   * Parçalar satır satır değil topluca durur: günün yazma hakkı satırla sayılır.
   */
  async owner({ job, table, after, n, rows, parts, command, args = [] }) {
    const { core } = this, { db } = core; if (job === 'read') return { step: STEPS.length, ...page(db, table, after) }; if (job === 'count') return counts(db);
    if (job === 'put') { db.run('CREATE TABLE IF NOT EXISTS yukleme (n INTEGER PRIMARY KEY, body TEXT NOT NULL)'); if (!n) db.run('DELETE FROM yukleme'); db.run('INSERT OR REPLACE INTO yukleme VALUES (?, ?)', n, JSON.stringify({ table, rows })); return {}; }
    if (job === 'pour') {
      if (db.get('SELECT COUNT(*) AS n FROM yukleme').n !== parts) throw new Error('Parçalar eksik'); const read = function* () { for (let i = 0; i < parts; i++) yield JSON.parse(db.get('SELECT body FROM yukleme WHERE n = ?', i).body); };
      const now = pour(db, read()); db.run('DROP TABLE yukleme'); core.close('restart'); return now; // bağlı telefonlar yeni verideki kimlikleriyle yeniden bağlanır
    }
    if (job === 'command') { const jobs = createOwner(core); if (!Object.hasOwn(jobs, command)) throw new Error(`Böyle bir komut yok: ${command} (olanlar: ${Object.keys(jobs).join(', ')})`); const text = await jobs[command](...args); core.minute(); return { text }; } throw new Error('Böyle bir iş yok');
  }
  async fetch(req) {
    const { core } = this, { pathname, search } = new URL(req.url), address = network(req.headers.get('cf-connecting-ip') || (TRY && req.headers.get('x-forwarded-for')) || ''); if (TRY && pathname === '/deneme') return backdoor(this, await req.json());
    const shut = this.day.arrive(address, +req.headers.get('x-kapi') || 1); // kapı yazar, dışarıdan gelenin üstüne
    if (pathname === '/yonet') try { return Response.json(await this.owner(JSON.parse(await bodyOf(req, 4e6)))); } catch (e) { return Response.json({ error: e.message, ...e.more }, { status: e.status || 400 }); }
    if (shut) return turned(req, 'day', shut); if (pathname === '/ride') {
      if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response(null, { status: 426 }); if (!core.play.admit(address)) return new Response(null, { status: 429 });
      const [client, server] = Object.values(new WebSocketPair()); server.binaryType = 'arraybuffer'; server.accept(); lineOver(server, core.play, this.day, address); this.pulse(); await this.day.request(address, () => {}); return new Response(null, { status: 101, webSocket: client });
    }
    const { status, head, text } = await this.day.request(address, () => core.api.handle({ method: req.method, url: pathname + search, address, head: k => req.headers.get(k) || '', body: limit => bodyOf(req, limit) })); return status === 204 ? new Response(null, { status, headers: head }) : new Response(req.method === 'HEAD' ? null : text, { status, headers: head });
  }
}
async function bodyOf(req, limit) {
  if (+req.headers.get('content-length') > limit) throw new Refusal('big', 413); if (!req.body) return ''; const parts = [], reader = req.body.getReader(); let n = 0, clock = 0;
  const late = new Promise((_, no) => { clock = setTimeout(() => no(new Refusal('bad')), 20000); }); // hiç bayt yollamayan da beklenmez
  try { for (;;) { const { done, value } = await Promise.race([reader.read(), late]); if (done) break; n += value.length; if (n > limit) throw new Refusal('big', 413); parts.push(value); } } catch (e) { reader.cancel().catch(() => {}); throw e instanceof Refusal ? e : new Refusal('bad'); } finally { clearTimeout(clock); } // yarıda kopan telefon sunucunun hatası değildir
  return new TextDecoder().decode(await new Blob(parts).arrayBuffer());
}

/** Nesneye ulaşılamadı. Günün bedava hakkı bittiyse "day", yoksa birkaç saniye sonra yeniden denenir: nesne taşınıyor ya da yenileniyordur. */
function refusal(req, e) {
  const day = spent(e); if (!day) console.error('nesne', e?.stack || e); return turned(req, day ? 'day' : 'restart', day?.more);
}
function turned(req, why, more) {
  if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response(JSON.stringify({ ok: false, error: why === 'day' ? 'day' : 'busy', ...more }), { status: 503, headers: { ...CORS, 'content-type': 'application/json', 'cache-control': 'no-store' } });
  const [client, server] = Object.values(new WebSocketPair()); server.accept(); server.send(JSON.stringify({ t: 'bye', why, ...more })); server.close(4000, why); return new Response(null, { status: 101, webSocket: client }); // geri çevrilen WebSocket'in nedenini tarayıcı söylemez; açılıp kapatılırsa oyun okur
}

/** Sahibin anahtarı 32 rastgele bayttır; Cloudflare'de yalnız özeti durur (gizli değişken YONET). Kapıda bakılır: yanlış anahtar nesneyi uyandırmaz. */
async function owns(req, env) { const key = req.headers.get('x-anahtar') || ''; return !!env.YONET && key.length > 40 && new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))).toHex() === env.YONET; }

const KNOWN = /^\/(?:$|ride$|health$|privacy$|delete$|yonet$|k\/|api\/)/, knocks = createLimiter(5, 150); // kapıda adres başına saniyede istek; geçemeyen nesnenin hakkından düşmez
let knocked = 0; // bu kapının nesneye daha bildirmediği istekler
export default {
  /** Kapı: her istek tek nesneye gider. eeur: Doğu Avrupa, Türkiye'ye en yakın yer. */
  async fetch(req, env) {
    knocked++; const { pathname } = new URL(req.url); if (!KNOWN.test(pathname) && !(TRY && pathname === '/deneme')) return new Response('{"error":"none"}', { status: 404, headers: { 'content-type': 'application/json' } }); if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS }); // açık arayan robotlar ve tarayıcının ön sorusu nesneyi uyandırmaz
    const owner = pathname === '/yonet'; if (owner && !(req.method === 'POST' && await owns(req, env))) return Response.json({ error: 'key' }, { status: 403 });
    if (!owner && (!TRY || env.DENEME.includes('"door"') && pathname !== '/deneme')) { const wait = knocks.take(network(req.headers.get('cf-connecting-ip') || '')); if (knocks.size > 4000) knocks.sweep(); if (wait) return new Response(JSON.stringify({ error: 'slow', wait }), { status: 429, headers: { ...CORS, 'content-type': 'application/json' } }); }
    try { if (TRY && env.DENEME.includes('"full":true') && !req.url.endsWith('/deneme')) throw new Error('Exceeded allowed duration in Durable Objects free tier.'); const on = new Request(req); on.headers.set('x-kapi', knocked); knocked = 0; return await env.SUNUCU.get(env.SUNUCU.idFromName('sunucu'), { locationHint: 'eeur' }).fetch(on); } catch (e) { return refusal(req, e); }
  },
};
