import { createLimiter } from './limits.js';
import { PROTOCOL } from '../../src/net/codec.js';
import { deleted, deletePage, home, invite, privacy } from './pages.js';
import { Refusal, refuse } from './refusal.js';
import { readCourse } from './scores.js';

const BODY = 6000, SAVE = 400e3; // bayt: sıradan isteğin ve kaydın en büyük boyu
// Oyun uygulamanın içinden, başka kökenden sorar. Çerez kullanılmadığı için her kökene açık olması kimseye bir şey kazandırmaz: oturum başlıktaki belirteçtir.
export const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET, POST, PUT', 'access-control-max-age': '86400' };
const JSONS = { ...CORS, 'content-type': 'application/json' }, say = (status, head, text) => ({ status, head: { 'cache-control': 'no-store', ...head }, text });
const HTML = { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'", 'referrer-policy': 'no-referrer', 'x-content-type-options': 'nosniff' };

/** Bir IPv6 kiralayan binlerce ev adresi (/64) alır: misafirler daha geniş kümeyle (/48) de sayılır. */
const block = a => (a.includes(':') ? a.split(':').slice(0, 3).join(':') : a);
/** İsteğin sorduğu ad; sayfaya yazılacağı için biçimi denetlenir. */
const hostOf = req => { const h = req.head('host').toLowerCase(); return /^[a-z0-9.-]+(:\d{1,5})?$/.test(h) ? h : ''; };

/**
 * HTTPS yanı: hesap, bulut kaydı, listeler (JSON) ve küçük sayfalar. İstek ve yanıt düz değerdir, taşıyanı bilmez (node.js, bulut/src/isci.js):
 * handle({ method, url (yol ve soru), address, head(ad) başlık ya da '', body(en çok bayt) -> yazı }) -> { status, head, text }.
 * rooms: { mates(user id) odadakilerin id'leri, renamed(user), gone(user id), stats() }. up: kaç saniyedir açık.
 */
export function createApi({ accounts: A, saves, scores, purchases, rooms, mail = '', copies = 14, version = 'dev', up = () => 0, lag = () => 0, log = console, day = null, joins: [visits, births] = [[1 / 20, 30], [1 / 60, 20]], doors = [1, 60] }) {
  const guests = createLimiter(...visits), blocks = createLimiter(visits[0] * 4, visits[1] * 4), accountsOf = createLimiter(...births), strangers = createLimiter(...doors), users = createLimiter(2, 60), writes = createLimiter(1 / 15, 8), limits = [guests, blocks, accountsOf, strangers, users, writes];
  const pass = (l, k) => { const wait = l.take(k); if (wait) refuse('slow', 429, { wait }); }, told = (u, r) => { rooms.renamed({ ...u, name: r.name }); return r; };
  /** Bu telefon başka bir hesaba girdi (giriş, kurtarma kodu; Google ve Apple ile giriş de buradan geçmeli): misafirken aldığı makbuz accounts.js absorb ile taşınmıştır, açık odası yeni hesabını bekler; telefon yeni kimliğiyle yeniden bağlanır. */
  const moved = (c, r) => { if (c.user && c.user.pub !== r.id) { rooms.inherit(c.user.id, A.who(r.token).id); rooms.gone(c.user.id, 'account'); } return r; };
  const course = b => readCourse(b.course), mates = (c, b) => (b.of === 'room' ? rooms.mates(c.user.id) : null);

  /** user: oturum ister. c: { user, token, body, address } */
  const ROUTES = {
    'GET /health': { run: () => ({ ok: true, ...(day && { used: Math.round(day.used() * 100) }), game: 'junior-freeride', protocol: PROTOCOL, version, up: up(), ...rooms.stats(), sells: purchases.sells, lag: lag() }) }, // used: günün bedava hakkının yüzde kaçı harcandı, lag: son dakikanın en kötü yüzde birinde sunucunun geç kaldığı süre (ms); sells: oda geçişi hangi mağazalardan alınabilir
    'POST /api/guest': { run: c => { const full = day?.newcomer(); if (full) refuse('day', 503, full); pass(guests, c.address); pass(blocks, block(c.address)); return A.guest(); } },
    'POST /api/login': { run: async c => moved(c, await A.login(c.body.name, c.body.password, c.address, c.user)) },
    'POST /api/recover': { run: async c => moved(c, await A.recover(c.body.name, c.body.code, c.body.password, c.address, c.user)) },
    'GET /api/me': { user: true, run: c => ({ ...A.card(c.user), steps: c.user.steps, locked: c.user.renamed, save: saves.head(c.user.id) }) },
    'POST /api/name': { user: true, run: c => told(c.user, A.rename(c.user, c.body.name)) },
    'POST /api/register': { user: true, run: async c => { pass(accountsOf, c.address); return told(c.user, await A.register(c.user, c.body.name, c.body.password)); } },
    'POST /api/password': { user: true, run: async c => { await A.changePassword(c.user, c.body.old, c.body.password, c.token); } },
    'POST /api/logout': { user: true, run: c => { A.logout(c.token); rooms.gone(c.user.id, 'logout'); } },
    'POST /api/delete': { user: true, run: async c => { rooms.gone(await A.remove(c.user, c.body.password), 'deleted'); } },
    'POST /api/report': { user: true, run: c => { A.report(c.user, c.body.id, c.body.why); } },
    'GET /api/save': { user: true, run: c => saves.read(c.user.id) },
    'PUT /api/save': { user: true, size: SAVE, run: c => { if (!c.user.pass) refuse('guest', 409); pass(writes, c.user.id); return saves.write(c.user.id, c.body.base, c.body.save); } },
    'POST /api/purchase': { user: true, size: 20e3, run: c => purchases.add(c.user, c.body.id, c.body.token, c.body.store) },
    'GET /api/purchases': { user: true, run: c => purchases.list(c.user.id) },
    'POST /api/ride': { user: true, run: c => ({ ride: scores.start(c.user.id, course(c.body)) }) },
    'POST /api/ride/end': { user: true, run: c => scores.finish(c.user.id, c.body.ride, c.body.ms, c.body.fine) },
    'POST /api/board': { user: true, run: c => scores.board(c.user.id, course(c.body), mates(c, c.body)) },
    'POST /api/steps': { user: true, run: c => scores.steps(c.user, c.body.total, c.body.time) },
    'POST /api/board/steps': { user: true, run: c => scores.stairs(c.user.id, mates(c, c.body)) },
    'POST /api/wheelie': { user: true, run: c => scores.wheelie(c.user, c.body.m, c.body.time) },
    'POST /api/board/wheelie': { user: true, run: c => scores.wheelies(c.user.id, mates(c, c.body)) },
  };
  const PAGES = {
    'GET /': req => home({ ...rooms.stats(), used: day && Math.round(day.used() * 100) }, { host: hostOf(req), agent: req.head('user-agent'), tongue: req.head('accept-language'), missing: /\?yok$/.test(req.url) }), 'GET /privacy': () => privacy(mail, copies), 'GET /delete': () => deletePage(),
    async 'POST /delete'(req, address) {
      const f = new URLSearchParams(await req.body(BODY)); let why = null; try { const u = await A.login(f.get('name'), f.get('password'), address); const me = A.who(u.token); await A.remove({ ...me, pass: null }); rooms.gone(me.id, 'deleted'); } catch (e) { if (!(e instanceof Refusal)) throw e; why = e.message; } return deleted(why);
    },
  };

  /** Davet: /k/KOD. Kodun gerçekten bir oda olup olmadığı söylenmez: yoksa kodlar buradan denenirdi. */
  function invitation(req) {
    const m = /^\/k\/([a-z]{5})\/?(?:\?(yok)?|$)/i.exec(req.url), host = hostOf(req); return m && host ? invite(m[1].toUpperCase(), host, req.head('user-agent'), !!m[2]) : null;
  }
  async function answer(req) {
    const { address } = req, name = (req.method === 'HEAD' ? 'GET' : req.method) + ' ' + req.url.split('?')[0];
    if (Object.hasOwn(PAGES, name)) { pass(strangers, address); return say(200, HTML, await PAGES[name](req, address)); }
    if (name.startsWith('GET /k/')) { pass(strangers, address); const text = invitation(req); return text ? say(200, { ...HTML, vary: 'user-agent' }, text) : refuse('none', 404); }
    if (req.method === 'OPTIONS') return say(204, CORS, ''); if (!Object.hasOwn(ROUTES, name)) refuse('none', 404);
    const route = ROUTES[name], token = /^Bearer ([\w-]{43})$/.exec(req.head('authorization'))?.[1], user = token ? A.who(token) : null; if (user) pass(users, user.id); else pass(strangers, address); if (route.user && !user) refuse('auth', 401);
    let body = {}; if (req.method !== 'GET') { const text = await req.body(route.size || BODY); if (text) try { body = JSON.parse(text); } catch { refuse('bad'); } if (!body || typeof body !== 'object') refuse('bad'); }
    const r = await route.run({ user: user && req.method !== 'GET' ? A.who(token) || refuse('auth', 401) : user, token, body, address }); return say(200, JSONS, typeof r === 'string' ? r : JSON.stringify(r ?? { ok: true })); // gövde inerken hesap silinmiş ya da çıkılmış olabilir: yeniden bakılır
  }
  return {
    handle: req => answer(req).catch(e => {
      const known = e instanceof Refusal; if (!known) log.error('istek', req.method, req.url.split('?')[0].slice(0, 80), e.stack);
      return say(known ? e.status : 500, JSONS, JSON.stringify({ error: known ? e.message : 'server', ...(known && e.more) }));
    }),
    sweep() { for (const l of limits) l.sweep(); },
  };
}
