/** Küçük olay yayıncısı. bus.on(ad, fn) -> aboneliği kapatan fonksiyon. */
export function createBus() {
  const m = new Map();
  return {
    on(t, fn) { (m.get(t) || m.set(t, new Set()).get(t)).add(fn); return () => m.get(t).delete(fn); },
    emit(t, d) { const s = m.get(t); if (s) for (const fn of [...s]) { try { fn(d); } catch (e) { console.error('[bus]', t, e); } } },
  };
}
