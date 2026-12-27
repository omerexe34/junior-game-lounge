/**
 * Kova: her anahtar için saniyede rate hak dolar, en çok burst birikir. take 0 dönerse geçebilir, yoksa kaç saniye beklemesi gerektiğini söyler.
 * Yalnız bellekte durur: adresler hiçbir yere yazılmaz, dolan kova silinir.
 */
export function createLimiter(rate, burst, now = Date.now) {
  const m = new Map();
  return {
    take(k, n = 1) { const t = now(), b = m.get(k) || { n: burst, t }; b.n = Math.min(burst, b.n + Math.max(0, t - b.t) / 1000 * rate); b.t = t; m.set(k, b); if (b.n < n) return Math.ceil((n - b.n) / rate); b.n -= n; return 0; },
    /** Alınan hakkı geri verir: denemesi tutan bundan sayılmaz. */ back(k, n = 1) { const b = m.get(k); if (b) b.n = Math.min(burst, b.n + n); },
    sweep() { const t = now(); for (const [k, b] of m) if (b.n + (t - b.t) / 1000 * rate >= burst) m.delete(k); }, get size() { return m.size; },
  };
}

const LOCAL = /^(127\.|::1$|::ffff:127\.)/;
/**
 * İsteği yollayan adres. Önümüzdeki Caddy gerçek adresi X-Forwarded-For'un SONUNA yazar; başkasının yazdığına güvenilmez, bu yüzden başlık yalnız yerel bağlantıda okunur.
 */
export function addressOf(req) {
  let a = req.socket.remoteAddress || ''; if (LOCAL.test(a)) { const f = req.headers['x-forwarded-for']; if (f) a = String(f).split(',').at(-1).trim().slice(0, 45); } return network(a);
}
/** Adresin ait olduğu ev: IPv6'da bir eve bütün bir /64 verilir, hepsi tek adres sayılır. */
export function network(a) {
  a = a.replace(/^::ffff:(?=\d+\.)/i, ''); if (!a.includes(':')) return a; const [head, tail] = a.split('::'), h = head ? head.split(':') : [], t = tail ? tail.split(':') : [];
  if (tail !== undefined) while (h.length + t.length < 8) h.push('0'); return [...h, ...t].slice(0, 4).map(p => p.replace(/^0+(?=.)/, '').toLowerCase()).join(':') + '::';
}
