import assert from 'node:assert/strict'; import test from 'node:test'; import { WebSocket } from 'ws';
import { createApp } from '../server/src/app.js';
import { peek } from '../server/bulut/src/deneme.js';
import { createClock } from '../src/net/clock.js';
import { DOTS, PONG, PROTOCOL, SIZE, STATE, VOICES, eachState, readState, writeState } from '../src/net/codec.js';

/**
 * Sınamaların ortak yardımcısı: gerçek sunucuyu rastgele bir kapıda açar, telefon yerine geçen küçük bir istemci verir.
 * İki ev aynı sınamalardan geçer: SUNUCU=bulut ile sunucu Cloudflare'in motorunda (workerd, server/bulut) koşar. Orada sunucunun içi ayrı süreçtir: s.app'e her bakış await ister.
 */
export const BULUT = process.env.SUNUCU === 'bulut';
export const PASS = 'mavi bisiklet 48', COURSE = { id: 'deneme', gold: 6, pts: [[0, 0], [0, -20], [0, -40], [0, -60]] };
export const sleep = ms => new Promise(r => setTimeout(r, ms));
/** Olana kadar bekler: makine doluyken de geçsin, boşken hızlı bitsin. */
export async function until(f, what = 'beklenen olmadı', ms = 6000) { const end = performance.now() + ms; for (;;) { const v = await f(); if (v) return v; if (performance.now() > end) assert.fail(typeof what === 'function' ? what() : what); await sleep(5); } }

/** Kendi sunucusuyla koşan sınama. Düşse de sunucu kapanır: yoksa dosya sonsuza dek beklerdi. Yolda beklenmeyen hata çıktıysa sınama düşer. */
export const online = (name, run, options) => test(name, async () => { const s = await start(options); try { await run(s); } finally { await s.stop(); } assert.deepEqual(s.errors, []); });

/* İki ev: { app, port, people() bağlı ya da yeri tutulan sürücüler, stop() } */
async function local(errors, { port, ...options }) {
  const app = createApp({ logN: 10, log: { error: (...a) => errors.push(a.join(' ')) }, ...options }); return { app, port: await app.listen(port), people: async () => [...app.rooms.people.values()].map(peek), stop: () => app.close() };
}
async function cloud(errors, { port, file, ...options }) {
  const s = await (await import('../server/bulut/yerel.mjs')).open({ port, dir: file && file + '.bulut', test: { logN: 10, flood: [120, 600], crowd: 1e9, same: 0, city: 300, cityPack: 1, joins: [[1 / 20, 30], [1 / 60, 20]], ...options } }), path = p => new Proxy(() => {}, { get: (_, k) => (k === 'then' ? undefined : path([...p, k])), apply: (_, of, args) => s.call(p.join('.'), ...args) });
  return { app: path([]), port: s.port, people: () => s.call('people'), restart: s.restart, async stop() { errors.push(...await s.call('errors')); await s.stop(); } };
}

export async function start(options = {}) {
  const errors = [], home = await (BULUT ? cloud : local)(errors, options), { app, port } = home, open = new Set();
  /** -> { status, ...yanıt } */
  async function api(method, path, body, token, headers = {}) { const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { ...(token && { authorization: 'Bearer ' + token }), ...(body !== undefined && { 'content-type': 'application/json' }), ...headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }), text = await r.text(); return { status: r.status, headers: r.headers, ...(r.headers.get('content-type')?.includes('json') ? JSON.parse(text) : { text }) }; }

  /** Bir telefon; can: hello iletisinde bildiğini söyledikleri ({ sky, city }), boşsa eski oyundur; awake: oyun gibi arada saati sorar, yoksa bulut 12 saniye susanı kopmuş sayar. got: gelen yazılı iletiler, seats: yer -> son durum. */
  async function phone({ user = null, map = 'm1', wear = { bike: 'dere' }, back = false, hello = true, ip = '', can = {}, awake = false } = {}) {
    user ||= await app.accounts.guest(); const ws = new WebSocket(`ws://127.0.0.1:${port}/ride`, ip ? { headers: { 'x-forwarded-for': ip } } : undefined), clock = createClock(), got = [], seats = new Map(); let from = 0; open.add(ws);
    const p = {
      user, ws, got, seats, clock, packets: 0, bytes: 0, closed: null, send: m => ws.send(typeof m === 'string' ? m : JSON.stringify(m)), raw: b => ws.send(b),
      /** Sıradaki t iletisini bekler; öncekileri geçer. where: aranan. */
      async next(t, where = () => true) { let i = from; await until(() => { while (i < got.length) if (got[i].t === t && where(got[i])) return true; else i++; return false; }, `${t} iletisi gelmedi: ${JSON.stringify(got.slice(-4)).slice(0, 300)}`); from = i + 1; return got[i]; },
      room: null, async quick(m = {}) { p.send({ t: 'quick', ...m }); return p.room = await p.next('room'); }, async create(m = {}) { p.send({ t: 'create', ...m }); return p.room = await p.next('room'); }, async join(code, m = {}) { p.send({ t: 'join', code, ...m }); return p.room = await p.next('room'); },
      /** Durum yollar. */
      pose(s = {}) { const b = new Uint8Array(SIZE + 1); b[0] = STATE; writeState({ t: clock.now(), x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, lean: 0, steer: 0, crouch: 0, manual: 0, mode: 'ride', ...s }, b, 1); ws.send(b); },
      async sync() { for (let i = 0; i < 4; i++) { ws.send(clock.ping()); await sleep(10); } await until(() => clock.ready); }, drop() { ws.terminate(); },
    };
    ws.on('message', (d, binary) => {
      p.bytes += d.length; if (!binary) return got.push(JSON.parse(d.toString())); if (d[0] === PONG) return clock.pong(new Uint8Array(d)); if (d[0] === DOTS) return p.dots = new Uint8Array(d); if (p.heard && d[0] === VOICES) return p.heard.push(new Uint8Array(d)); p.packets++; const at = eachState(d, (seat, o) => seats.set(seat, { ...readState(d, o, clock.now()), got: performance.now() })); if (at < 0) errors.push('bozuk STATES'); p.at = at;
    }); ws.on('close', (code, why) => { p.closed = [code, why.toString()]; open.delete(ws); }); ws.on('error', () => {}); await until(() => ws.readyState === 1 || p.closed, 'bağlanamadı'); if (awake) { const ask = setInterval(() => { if (ws.readyState === 1) ws.send(clock.ping()); }, 4000); ws.on('close', () => clearInterval(ask)); }
    if (hello) { p.send({ t: 'hello', v: PROTOCOL, map, token: user.token, wear, back, ...can }); p.me = await p.next('hello'); } return p;
  }
  return { ...home, api, phone, errors, async stop() { for (const ws of open) ws.terminate(); await home.stop(); } };
}
