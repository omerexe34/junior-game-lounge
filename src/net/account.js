import { createApi } from './api.js';
import { httpOf } from './config.js';

/**
 * Oyuncunun sunucudaki kimliği: önce misafir, isterse adı ve parolası olan hesap. Kayıtta store.data.net kutusunda durur (belirteç hiçbir ayarda, günlükte ve kayıt kodunda geçmez):
 *   { at: belirtecin ait olduğu sunucu, token, id, name, guest, hide: [gizlenen oyuncular], rev, mark, then, sent: bulut kaydının izi (cloud.js), server: deneme adresi }
 * Bütün işlevler sunucunun yanıtını verir: { ok, error, … }; hata atmaz.
 */
export function createAccount({ store, bus, server, fetch }) {
  const { data } = store, box = () => (data.net ||= {}), api = createApi({ base: httpOf(server), token: () => data.net?.token || '', fetch }); let asking = null; if (data.net && !Array.isArray(data.net.hide)) delete data.net.hide;
  if (server && data.net?.token && data.net.at !== server) forget(); // başka sunucunun belirteci buraya yollanmaz
  const tell = () => { store.save(); bus.emit('net', { what: 'me' }); };
  function forget() { const { hide, server } = box(); data.net = { ...(hide && { hide }), ...(server && { server }) }; store.save(); }
  /** Sunucu belirteci tanımıyor (parola başka telefonda değişti). Misafirden geriye bir şey kalmaz; hesabın adı ve bulut izi durur: aynı adla girince soru sorulmadan sürer. */
  function expire() { if (data.net?.guest !== false) forget(); else delete data.net.token; tell(); }
  /** Yeni oturum: belirteç ve kart. Başka birinin kartıysa eski eşlemenin izi silinir. */
  function sign(r) { const n = box(); if (n.id !== r.id) { delete n.rev; delete n.mark; delete n.sent; } Object.assign(n, { at: server, token: r.token || n.token, id: r.id, name: r.name, guest: r.guest }); tell(); bus.emit('net', { what: 'sign' }); }
  const post = (path, body = {}) => api('POST', path, body);

  return {
    api, forget, expire, /** out: hesabı var ama oturumu kapanmış, yeniden girmeli. */ get me() { const n = data.net || {}; return { id: n.id || '', name: n.name || '', guest: n.guest !== false, token: n.token || '', out: n.guest === false && !n.token }; },
    /** Misafir kimliği: ilk birlikte sürüşte, bir kez. */
    guest() { return asking ||= api('POST', '/api/guest', {}, { as: '' }).then(r => { asking = null; if (r.ok) sign(r); return r; }); },
    /** Sunucudan gelen kart (adını sunucu da değiştirebilir). */
    card(c) { const n = box(); if (!c || n.id && c.id !== n.id || n.name === c.name && n.guest === c.guest) return; Object.assign(n, { id: c.id, name: c.name, guest: c.guest }); tell(); },
    async rename(name) { const r = await post('/api/name', { name }); if (r.ok) this.card(r); return r; },
    async register(name, password) { const r = await post('/api/register', { name, password }); if (r.ok) sign(r); return r; },
    async login(name, password) { const r = await post('/api/login', { name, password }); if (r.ok) sign(r); return r; },
    async recover(name, code, password) { const r = await post('/api/recover', { name, code, password }); if (r.ok) sign(r); return r; },
    password: (old, password) => post('/api/password', { old, password }),
    /** Bu telefonda oturumu kapatır; hesap ve kaydı sunucuda, oyun telefonda kalır. */
    async logout() { const r = await post('/api/logout'); forget(); tell(); return r; },
    async remove(password) { const r = await post('/api/delete', password ? { password } : {}); if (r.ok) { forget(); tell(); } return r; },
    report: (id, why) => post('/api/report', { id, why }),
    hides: id => !!data.net?.hide?.includes(id), hide(id, on) { const n = box(), l = (n.hide || []).filter(x => x !== id); if (on) l.push(id); n.hide = l.slice(-200); store.touch(); },
  };
}
