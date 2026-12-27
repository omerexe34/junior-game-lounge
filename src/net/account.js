import { createApi } from './api.js';
import { httpOf } from './config.js';
import { ROOM_FREE } from '../data/market.js';

/**
 * Oyuncunun sunucudaki kimliği: önce misafir, isterse adı ve parolası olan hesap. Kayıtta store.data.net kutusunda durur (belirteç hiçbir ayarda, günlükte ve kayıt kodunda geçmez):
 *   { at: belirtecin ait olduğu sunucu, token, id, name, guest, hide: [gizlenen oyuncular], quiet: [sesi kısılanlar], rev, mark, then, sent: bulut kaydının izi (cloud.js),
 *     pass: oda geçişinin sunucudan son görülen hâli { free, size, until (sn, 0: bitişi yok), list: [{ size, until }] işleyen ve arkasında bekleyenler },
 *     friends: kodlu odada birlikte sürdükleri, en yenisi başta (açık şehirde birbirlerini uzaktan da görürler), was: { başka sunucu: oradaki kimlik }, server, public, friend: sunucunun adresi (server.js) }
 * Bütün işlevler sunucunun yanıtını verir: { ok, error, … }; hata atmaz.
 */
const CARD = ['at', 'token', 'id', 'name', 'guest', 'rev', 'mark', 'then', 'sent', 'pass'], WAS = 4; // bir sunucudaki kimlik; en çok bu kadar eski sunucununki saklanır
export function createAccount({ store, bus, server, fetch, silent = () => {} }) {
  const { data } = store, box = () => (data.net ||= {}), ask = createApi({ base: () => httpOf(server()), token: () => data.net?.token || '', fetch }); let asking = null, mute = 0; if (data.net && !Array.isArray(data.net.hide)) delete data.net.hide; if (data.net && !Array.isArray(data.net.quiet)) delete data.net.quiet;
  /** Sunucu üç kez üst üste susarsa haber verir: taşınmış olabilir. */
  const api = async (...a) => { if (!server()) return { ok: false, error: 'closed' }; const r = await ask(...a); mute = r.error === 'net' ? mute + 1 : 0; if (mute >= 3) { mute = 0; silent(); } return r; };
  /** Kullanılan sunucu değişti: her sunucunun kimliği ayrı durur, başka sunucunun belirteci buraya yollanmaz. carry: ikisi de aynı sahibin, veritabanı yedekten taşınmış olabilir; kimlik orada da denenir. */
  function move(carry = false) {
    const n = data.net, to = server(); if (!n?.at || !to || n.at === to) return false; const card = Object.fromEntries(CARD.filter(k => n[k] !== undefined).map(k => [k, n[k]])), was = Object.entries(n.was || {}).filter(([k]) => k !== n.at && k !== to), old = n.was?.[to];
    n.was = Object.fromEntries([...was, [n.at, card]].slice(-WAS)); if (carry && !old && n.token) n.at = to; else { for (const k of CARD) delete n[k]; if (old?.at === to) Object.assign(n, old); } tell(); return true;
  }
  const tell = () => { store.save(); bus.emit('net', { what: 'me' }); };
  function forget() { for (const k of CARD) delete box()[k]; store.save(); }
  /** Sunucu belirteci tanımıyor (parola başka telefonda değişti). Misafirden geriye bir şey kalmaz; hesabın adı ve bulut izi durur: aynı adla girince soru sorulmadan sürer. */
  function expire() { if (data.net?.guest !== false) forget(); else delete data.net.token; tell(); }
  /** Yeni oturum: belirteç ve kart. Başka birinin kartıysa eski eşlemenin izi silinir. */
  function sign(r) { const n = box(); if (n.id !== r.id) { delete n.rev; delete n.mark; delete n.sent; delete n.pass; } Object.assign(n, { at: server(), token: r.token || n.token, id: r.id, name: r.name, guest: r.guest }); tell(); bus.emit('net', { what: 'sign' }); }
  /** Sunucunun söylediği oda geçişi. Oyun kendisi hesaplamaz: büyüklük de süre de sunucununkidir. Olay: 'net' { what: 'pass' }. */
  function passed(p) { if (!p || !(p.size > 0) || !Array.isArray(p.list)) return; const n = box(), next = { skew: p.now > 0 ? Math.round((p.now - Date.now() / 1000) / 300) * 300 : 0 /* saati yanlış telefonda da geçiş zamanında bitsin */, free: +p.free || ROOM_FREE, size: p.size, until: +p.until || 0, list: p.list.filter(q => q?.size > 0 && q.until > 0).map(q => ({ size: q.size, until: q.until })) }; if (JSON.stringify(next) === JSON.stringify(n.pass)) return; n.pass = next; store.save(); bus.emit('net', { what: 'pass' }); }
  const heard = r => { if (r.ok) passed(r.pass); return r; };
  const post = (path, body = {}) => api('POST', path, body); if (server()) move();

  return {
    api, forget, expire, move, /** out: hesabı var ama oturumu kapanmış, yeniden girmeli. */ get me() { const n = data.net || {}; return { id: n.id || '', name: n.name || '', guest: n.guest !== false, token: n.token || '', out: n.guest === false && !n.token }; },
    /** Misafir kimliği: ilk birlikte sürüşte, bir kez. */
    guest() { return asking ||= api('POST', '/api/guest', {}, { as: '' }).then(r => { asking = null; if (r.ok) sign(r); return r; }); },
    /** Sunucudan gelen kart (adını sunucu da değiştirebilir). */
    card(c) { const n = box(); if (!c || n.id && c.id !== n.id || n.name === c.name && n.guest === c.guest) return; Object.assign(n, { id: c.id, name: c.name, guest: c.guest }); tell(); },
    async rename(name) { const r = await post('/api/name', { name }); if (r.ok) this.card(r); return r; },
    /** Kimliği yoksa önce misafir olur: sunucu değiştiyse eski hesap orada yoktur, oyuncu yenisini açabilmeli. */
    async register(name, password) { if (!data.net?.token) { const g = await this.guest(); if (!g.ok) return g; } const r = await post('/api/register', { name, password }); if (r.ok) sign(r); return r; },
    async login(name, password) { const r = await post('/api/login', { name, password }); if (r.ok) sign(r); return r; },
    async recover(name, code, password) { const r = await post('/api/recover', { name, code, password }); if (r.ok) sign(r); return r; },
    password: (old, password) => post('/api/password', { old, password }),
    /** Bu telefonda oturumu kapatır; hesap ve kaydı sunucuda, oyun telefonda kalır. */
    async logout() { const r = await post('/api/logout'); forget(); tell(); return r; },
    async remove(password) { const r = await post('/api/delete', password ? { password } : {}); if (r.ok) { forget(); tell(); } return r; },
    /** Mağazada ödenen: sunucu doğrulayıp hesaba yazar. store: 'apple' makbuz App Store'unsa. purchases: hesaptaki bütün alımlar, { list: [{ id, receipt }], pass, sells: sunucunun doğrulayabildiği mağazalar }. İkisi de geçişi (pass) yeniler. */
    purchase: (id, token, store) => post('/api/purchase', { id, token, ...(store && { store }) }).then(heard), purchases: () => api('GET', '/api/purchases').then(heard),
    passed, /** Açacağım arkadaş odası kaç kişilik: { free: geçişsiz, size: şimdi, until: biteceği an (sn, 0: geçiş yok), list, now: sunucunun saati (sn) }. Bitmiş geçiş burada da düşer; asıl karar sunucunundur. */
    get pass() { const p = data.net?.pass, now = Date.now() / 1000 + (p?.skew || 0), list = (p?.list || []).filter(q => q.until > now), free = p?.free || ROOM_FREE; return { free, size: Math.max(free, list[0]?.size || 0), until: list[0]?.size >= free ? list[0].until : 0, list, now }; },
    report: (id, why) => post('/api/report', { id, why }),
    /** Kodlu bir odada birlikte sürülenler. */
    get friends() { const L = data.net?.friends; return Array.isArray(L) ? L.filter(id => typeof id === 'string').slice(0, 32) : []; },
    befriend(id) { const L = this.friends; if (!id || L.includes(id)) return; box().friends = [id, ...L].slice(0, 32); store.touch(); },
    hides: id => !!data.net?.hide?.includes(id), hide(id, on) { const n = box(), l = (n.hide || []).filter(x => x !== id); if (on) l.push(id); n.hide = l.slice(-200); store.touch(); },
    /** Sesi kısılan sürücü: görünür, duyulmaz. */
    mutes: id => !!data.net?.quiet?.includes(id), mute(id, on) { const n = box(), l = (n.quiet || []).filter(x => x !== id); if (on) l.push(id); n.quiet = l.slice(-200); store.touch(); },
  };
}
