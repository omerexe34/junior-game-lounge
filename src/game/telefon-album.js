/**
 * Çekimlerin albümü: fotoğraf ve videolar yalnız bu telefonda, sayfanın kendi deposunda (IndexedDB) durur. Kayıt: { id, kind: 'photo'|'video', type, w, h, ms, at, place, who, from ('kask': kask kamerası), size, thumb (küçük resim), kept (telefonun galerisine kondu mu), best ve fps (tam kalitede yeniden çizildi), out: { h, fps } tam kalitesi albüme sığmadı, yalnız telefonun galerisinde }.
 * Yer sınırlıdır: dolunca en eski KOPYALANMIŞ çekim (paylaşılmış ya da galeriye konmuş) kendiliğinden silinir; öylesi kalmadıysa yenisi alınmaz, oyuncuya söylenir. Kimsenin çekimi habersiz silinmez.
 */
export const LIMIT = 600e6, COUNT = 80;
const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

/** Tarayıcının deposu. Açılmazsa (gizli sekme) çekimler bu oturum boyunca bellekte durur. */
async function openDisk() {
  const q = indexedDB.open('jf-telefon', 1); q.onupgradeneeded = () => { q.result.createObjectStore('cekim', { keyPath: 'id' }); q.result.createObjectStore('dosya'); }; const db = await ask(q), over = (names, mode, f) => new Promise((ok, no) => { const x = db.transaction(names, mode); let r; x.oncomplete = () => ok(r?.result); x.onerror = x.onabort = () => no(x.error); r = f(x); });
  return {
    all: () => over(['cekim'], 'readonly', x => x.objectStore('cekim').getAll()), file: id => over(['dosya'], 'readonly', x => x.objectStore('dosya').get(id)), put: s => over(['cekim'], 'readwrite', x => x.objectStore('cekim').put(s)),
    add: (s, blob) => over(['cekim', 'dosya'], 'readwrite', x => { x.objectStore('dosya').put(blob, s.id); return x.objectStore('cekim').put(s); }), drop: id => over(['cekim', 'dosya'], 'readwrite', x => { x.objectStore('dosya').delete(id); return x.objectStore('cekim').delete(id); }),
  };
}
export function memory() { const S = new Map(), F = new Map(); return { all: async () => [...S.values()], file: async id => F.get(id), put: async s => { S.set(s.id, s); }, add: async (s, b) => { S.set(s.id, s); F.set(s.id, b); }, drop: async id => { S.delete(id); F.delete(id); } }; }

export function createAlbum({ disk = openDisk, limit = LIMIT, count = COUNT, estimate = () => navigator.storage?.estimate?.() } = {}) {
  let D = null, list = [], cap = limit, last = 0; const bytes = () => list.reduce((n, s) => n + s.size, 0);
  const ready = (async () => {
    try { D = await disk(); list = await D.all(); } catch (e) { console.warn('[albüm] bellekte', e?.message); D = memory(); cap = Math.min(cap, 60e6); }
    list.sort((a, b) => b.at - a.at || b.id - a.id); last = list[0]?.id || 0; try { const q = await estimate(); if (q?.quota) cap = Math.min(cap, Math.max(40e6, (q.quota - q.usage) * 0.25 + bytes())); } catch { /* tahmin yok */ }
  })();
  const A = {
    ready, /** Yeniden eskiye. */ get list() { return list; }, get room() { const used = bytes(); return { used, cap, n: list.length, full: used > cap * 0.97 || list.length >= count }; },
    /** Yeni çekime kalan bayt: kopyası olan eskiler silinebilir sayılır. */ get free() { let n = 0, own = 0; for (const s of list) if (s.kept) n += s.size; else own++; return own >= count ? 0 : Math.max(0, cap - bytes() + n); },
    file: async id => (await ready, D.file(id)),
    /** Yeni çekim. Yer açılamıyorsa null döner, hiçbir şey silinmez. */
    async add(shot, blob) {
      await ready; const s = { ...shot, id: last = Math.max(Date.now(), last + 1), at: Date.now(), size: blob.size, kept: false }; const old = []; let used = bytes() + blob.size, n = list.length + 1;
      for (let i = list.length - 1; i >= 0 && (used > cap || n > count); i--) if (list[i].kept) { old.push(list[i]); used -= list[i].size; n--; } if (used > cap || n > count) return null;
      try { for (const q of old) await A.remove(q.id); await D.add(s, blob); } catch (e) { console.warn('[albüm] yazılamadı', e?.message); return null; } list = [s, ...list]; return s;
    },
    /** Bu çekimin dosyası en çok ne kadar büyüyebilir (bayt)? */ space(id) { const s = list.find(q => q.id === id); return Math.max(0, cap - bytes() + (s?.size || 0)); },
    /** Çekimin kaydına bilgi ekler. */ async note(id, more) { const s = list.find(q => q.id === id); if (s) { Object.assign(s, more); await D.put(s); } },
    /** Dosyanın yerine aynı çekimin iyisi geçer (game/film-hazir.js). Yer yetmezse false, eskisi durur. */
    async swap(id, blob, more) { await ready; const s = list.find(q => q.id === id); if (!s || bytes() - s.size + blob.size > cap) return false; const n = { ...s, ...more, size: blob.size }; try { await D.add(n, blob); } catch (e) { console.warn('[albüm] yer değişmedi', e?.message); return false; } list = list.map(q => (q === s ? n : q)); return true; },
    async remove(id) { await ready; list = list.filter(s => s.id !== id); await D.drop(id); },
    /** Başka bir yerde de kopyası var. */
    async keep(id) { const s = list.find(q => q.id === id); if (s && !s.kept) { s.kept = true; await D.put(s); } },
  };
  return A;
}
