import { createLimiter, addressOf } from './limits.js';
import { PROTOCOL } from '../../src/net/codec.js';
import { deleted, deletePage, home, invite, privacy } from './pages.js';
import { Refusal, refuse } from './refusal.js';
import { readCourse } from './scores.js';

const BODY = 6000, SAVE = 400e3; // bayt: sıradan isteğin ve kaydın en büyük boyu
// Oyun uygulamanın içinden, başka kökenden sorar. Çerez kullanılmadığı için her kökene açık olması kimseye bir şey kazandırmaz: oturum başlıktaki belirteçtir.
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-max-age': '86400' };
const HTML = { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'", 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' };

function readBody(req, limit) {
  return new Promise((ok, no) => {
    const parts = []; let n = 0; if (+req.headers['content-length'] > limit) return no(new Refusal('big', 413));
    req.on('data', d => { n += d.length; if (n > limit) { req.pause(); no(new Refusal('big', 413)); } else parts.push(d); }).on('end', () => ok(Buffer.concat(parts).toString('utf8'))).on('error', no).on('aborted', () => no(new Refusal('bad')));
  });
}

/** HTTPS yanı: hesap, bulut kaydı, listeler (JSON) ve üç küçük sayfa. rooms: { mates(user id) odadakilerin id'leri, renamed(user), gone(user id), stats() }. */
export function createApi({ accounts: A, saves, scores, rooms, mail = '', version = 'dev', lag = () => 0, log = console }) {
  const guests = createLimiter(1 / 20, 30), strangers = createLimiter(1, 60), users = createLimiter(2, 60), writes = createLimiter(1 / 15, 8), limits = [guests, strangers, users, writes];
  const pass = (l, k) => { const wait = l.take(k); if (wait) refuse('slow', 429, { wait }); }, told = (u, r) => { rooms.renamed({ ...u, name: r.name }); return r; };
  const course = b => readCourse(b.course), mates = (c, b) => (b.of === 'room' ? rooms.mates(c.user.id) : null);

  /** user: oturum ister. c: { user, token, body, address } */
  const ROUTES = {
    'GET /health': { run: () => ({ ok: true, game: 'junior-freeride', protocol: PROTOCOL, version, up: Math.round(process.uptime()), ...rooms.stats(), lag: lag() }) }, // lag: son dakikanın en kötü yüzde birinde sunucunun geç kaldığı süre (ms)
    'POST /api/guest': { run: c => { pass(guests, c.address); return A.guest(); } },
    'POST /api/login': { run: async c => { const r = await A.login(c.body.name, c.body.password, c.address, c.user); if (c.user && c.user.pub !== r.id) rooms.gone(c.user.id, 'account'); return r; } }, // telefon yeni kimliğiyle yeniden bağlanır
    'POST /api/recover': { run: c => A.recover(c.body.name, c.body.code, c.body.password, c.address) },
    'GET /api/me': { user: true, run: c => ({ ...A.card(c.user), steps: c.user.steps, locked: c.user.renamed, save: saves.head(c.user.id) }) },
    'POST /api/name': { user: true, run: c => told(c.user, A.rename(c.user, c.body.name)) },
    'POST /api/register': { user: true, run: async c => told(c.user, await A.register(c.user, c.body.name, c.body.password)) },
    'POST /api/password': { user: true, run: async c => { await A.changePassword(c.user, c.body.old, c.body.password, c.token); } },
    'POST /api/logout': { user: true, run: c => { A.logout(c.token); rooms.gone(c.user.id, 'logout'); } },
    'POST /api/delete': { user: true, run: async c => { rooms.gone(await A.remove(c.user, c.body.password), 'deleted'); } },
    'POST /api/report': { user: true, run: c => { A.report(c.user, c.body.id, c.body.why); } },
    'GET /api/save': { user: true, run: c => saves.read(c.user.id) },
    'PUT /api/save': { user: true, size: SAVE, run: c => { pass(writes, c.user.id); return saves.write(c.user.id, c.body.base, c.body.save); } },
    'POST /api/ride': { user: true, run: c => ({ ride: scores.start(c.user.id, course(c.body)) }) },
    'POST /api/ride/end': { user: true, run: c => scores.finish(c.user.id, c.body.ride, c.body.ms, c.body.fine) },
    'POST /api/board': { user: true, run: c => scores.board(c.user.id, course(c.body), mates(c, c.body)) },
    'POST /api/steps': { user: true, run: c => scores.steps(c.user, c.body.total, c.body.time) },
    'POST /api/board/steps': { user: true, run: c => scores.stairs(c.user.id, mates(c, c.body)) },
  };
  const PAGES = {
    'GET /': () => home(rooms.stats()), 'GET /privacy': () => privacy(mail), 'GET /delete': () => deletePage(),
    async 'POST /delete'(req, address) {
      const f = new URLSearchParams(await readBody(req, BODY)); let why = null; try { const u = await A.login(f.get('name'), f.get('password'), address); const me = A.who(u.token); await A.remove({ ...me, pass: null }); rooms.gone(me.id, 'deleted'); } catch (e) { if (!(e instanceof Refusal)) throw e; why = e.message; } return deleted(why);
    },
  };

  /** Davet: /k/KOD. Kodun gerçekten bir oda olup olmadığı söylenmez: yoksa kodlar buradan denenirdi. */
  function invitation(req) {
    const m = /^\/k\/([a-z]{5})\/?(?:\?(yok)?|$)/i.exec(req.url || ''), host = String(req.headers.host || '').toLowerCase(); return m && /^[a-z0-9.-]+(:\d{1,5})?$/.test(host) ? invite(m[1].toUpperCase(), host, String(req.headers['user-agent'] || ''), !!m[2]) : null;
  }
  function send(req, res, status, head, text) {
    if (res.headersSent || res.destroyed) return; if (!req.complete) head.connection = 'close'; // gövdesi yarım bırakılan bağlantı yeniden kullanılmaz
    const b = Buffer.from(text); res.writeHead(status, { 'cache-control': 'no-store', 'content-length': b.length, ...head }); res.end(req.method === 'HEAD' ? undefined : b); if (!req.complete) res.once('finish', () => req.destroy());
  }
  async function answer(req, res) {
    const address = addressOf(req), path = (req.url || '').split('?')[0], name = (req.method === 'HEAD' ? 'GET' : req.method) + ' ' + path;
    if (Object.hasOwn(PAGES, name)) { pass(strangers, address); return send(req, res, 200, { ...HTML }, await PAGES[name](req, address)); }
    if (name.startsWith('GET /k/')) { pass(strangers, address); const text = invitation(req); return text ? send(req, res, 200, { ...HTML, vary: 'user-agent' }, text) : refuse('none', 404); }
    if (req.method === 'OPTIONS') return send(req, res, 204, { ...CORS }, ''); if (!Object.hasOwn(ROUTES, name)) refuse('none', 404);
    const route = ROUTES[name], token = /^Bearer ([\w-]{43})$/.exec(req.headers.authorization || '')?.[1], user = token ? A.who(token) : null; if (user) pass(users, user.id); else pass(strangers, address); if (route.user && !user) refuse('auth', 401);
    let body = {}; if (req.method !== 'GET') { const text = await readBody(req, route.size || BODY); if (text) try { body = JSON.parse(text); } catch { refuse('bad'); } if (!body || typeof body !== 'object') refuse('bad'); }
    const r = await route.run({ user: user && req.method !== 'GET' ? A.who(token) || refuse('auth', 401) : user, token, body, address }); send(req, res, 200, { ...CORS, 'content-type': 'application/json' }, typeof r === 'string' ? r : JSON.stringify(r ?? { ok: true })); // gövde inerken hesap silinmiş ya da çıkılmış olabilir: yeniden bakılır
  }
  return {
    handle: (req, res) => answer(req, res).catch(e => {
      const known = e instanceof Refusal; if (!known) log.error('istek', req.method, (req.url || '').split('?')[0].slice(0, 80), e.stack);
      send(req, res, known ? e.status : 500, { ...CORS, 'content-type': 'application/json' }, JSON.stringify({ error: known ? e.message : 'server', ...(known && e.more) }));
    }),
    sweep() { for (const l of limits) l.sweep(); },
  };
}
