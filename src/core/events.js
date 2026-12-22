/** Küçük olay yayıncısı. bus.on(ad, fn) -> aboneliği kapatan fonksiyon. Abone listesi değişince kopyalanır; yayın sırasında çöp üretmez. */
export function createBus() {
  const m = new Map();
  return {
    on(t, fn) { const s = m.get(t) || []; if (!s.includes(fn)) m.set(t, [...s, fn]); return () => m.set(t, (m.get(t) || []).filter(f => f !== fn)); },
    emit(t, d) { const s = m.get(t); if (s) for (let i = 0; i < s.length; i++) { try { s[i](d); } catch (e) { console.error('[bus]', t, e); } } },
  };
}
