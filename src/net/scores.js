import { courseOf } from './codec.js';

/**
 * Listeler: tek başına inişleri de dünya listesine yazar, listeleri getirir. Yalnız bu sunucuda kimliği olan oyuncu için çalışır: hiç birlikte sürmemiş oyuncunun telefonundan istek çıkmaz.
 * Sunucu her başlangıca bir sonuç alır (docs/ONLINE.md /api/ride). Telefon çekmiyorsa sonuç sessizce kaybolur, oyundaki derece durur.
 *   src(id) hattın tanımı ya da null · room() odada mı: odadaki yarışın derecesini sunucu kendisi yazar
 */
const FRESH = 30e3, STEPS = 40, EVERY = 600e3; // ms: liste bu kadar yeniyken yeniden istenmez; basamak: bundan az arttıysa, ms: bu kadar geçmediyse toplam yollanmaz
export function createScores({ bus, store, account, server, src, now = () => performance.now() }) {
  const { api } = account, seen = new Map(); let ride = null, told = 0, toldAt = -1e9; const member = () => !!server() && !!account.me.token, stat = () => store.data.stats;
  function begin(id) { ride = null; const s = member() && src(id); if (s) { const course = courseOf(s); ride = { id, got: api('POST', '/api/ride', { course }) }; } }
  bus.on('mission', e => {
    if (e.state === 'start') { ride = null; return; } const r = ride; ride = null; if (e.state !== 'win' || !r || r.id !== e.id) return;
    r.got.then(q => { if (!q.ok) return; const fine = Math.round((e.fine || 0) * 1000); return api('POST', '/api/ride/end', { ride: q.ride, ms: Math.round(e.time * 1000), fine }).then(a => { if (a.ok && a.record) { seen.clear(); bus.emit('net', { what: 'rank', id: r.id, rank: a.rank }); } }); });
  });
  bus.on('result', () => { if (now() - toldAt > EVERY) steps(); }); bus.on('net', e => { if (e.what === 'sign' || e.what === 'server') { seen.clear(); told = 0; } if (e.what === 'race' && e.race?.phase === 'done') seen.clear(); });
  async function steps() { const total = Math.round(stat().stairs || 0); if (!member() || total - told < STEPS) return; toldAt = now(); const r = await api('POST', '/api/steps', { total, time: Math.round(stat().time) }); if (r.ok) told = total; }
  return {
    /** Süre işlemeye başladı (tek başına). */ begin,
    /** id: hattın kimliği ya da 'steps'; of: 'room' ya da ''. -> { ok, top: [{ id, name, v }], of, me: { v, rank } } */
    async board(id, of = '') {
      const k = id + of, old = seen.get(k); if (old && now() - old.at < FRESH) return old.r; if (!account.me.token) { const g = await account.guest(); if (!g.ok) return g; }
      if (id === 'steps') await steps(); const s = id !== 'steps' && src(id), r = await api('POST', id === 'steps' ? '/api/board/steps' : '/api/board', { ...(s && { course: courseOf(s) }), ...(of && { of }) }); if (r.ok) seen.set(k, { at: now(), r }); return r;
    },
  };
}
