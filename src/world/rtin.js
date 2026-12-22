/** İkiye bölünen dik üçgenlerle uyarlanır ağ (n = 2^k hücre). cost(a, b, orta): kenar bölünmezse ortasında oluşan hata; 1'i aşan kenar bölünür. */
export function rtin(n, cost, emit) {
  const S = n + 1, err = new Float32Array(S * S);
  /** Alt üçgenlerin hatası yukarı taşınır; böylece komşular aynı yerde bölünür, çatlak olmaz. */
  const levels = []; for (let s = n; s >= 2; s >>= 1) levels.push(s);
  for (const s of levels.reverse()) { const q = s >> 1; // önce kenar ortaları, sonra kare ortaları (küçükten büyüğe)
    for (let j = 0; j <= n; j += q) for (let i = (j / q) % 2 ? 0 : q; i <= n; i += s) { // kenar ortası: köşegenin komşu kareleri
      let e = 0; const horiz = (j / q) % 2 === 0; e = horiz ? cost(i - q, j, i + q, j, i, j) : cost(i, j - q, i, j + q, i, j);
      if (q > 1) { const r = q >> 1; for (const [a, b] of horiz ? [[-r, -r], [r, -r], [-r, r], [r, r]] : [[-r, -r], [-r, r], [r, -r], [r, r]]) { const u = i + a, v = j + b; if (u >= 0 && v >= 0 && u <= n && v <= n) e = Math.max(e, err[v * S + u]); } }
      err[j * S + i] = Math.max(err[j * S + i], e);
    }
    for (let j = q; j < n; j += s) for (let i = q; i < n; i += s) { // kare ortası: karenin köşegeni ve dört kenar ortası
      const odd = ((i - q) / s + (j - q) / s) % 2, e = odd ? cost(i + q, j - q, i - q, j + q, i, j) : cost(i - q, j - q, i + q, j + q, i, j);
      err[j * S + i] = Math.max(e, err[j * S + i - q], err[j * S + i + q], err[(j - q) * S + i], err[(j + q) * S + i]);
    }
  }
  const cut = (ax, ay, bx, by, cx, cy) => { const mx = (ax + bx) >> 1, my = (ay + by) >> 1; if (Math.abs(ax - cx) + Math.abs(ay - cy) > 1 && err[my * S + mx] > 1) { cut(cx, cy, ax, ay, mx, my); cut(bx, by, cx, cy, mx, my); } else emit(ax, ay, bx, by, cx, cy); };
  cut(0, 0, n, n, n, 0); cut(n, n, 0, 0, 0, n);
}
