/**
 * Izgarada en kısa yol (A*), çöp üretmeden: maliyetler ve yığın düz dizilerde durur.
 *   const find = createGridPath(W, D); find(bas, hedef, cell, hy) -> [hücre, ...] ya da null
 * cell(i): hücre yürünebilir mi (hy[i] kotunu da yazar); hy: hücre kotları. Komşular arası kot farkı en çok 0.62 m/m.
 */
const DX = Int8Array.of(1, -1, 0, 0, 1, 1, -1, -1), DZ = Int8Array.of(0, 0, 1, -1, 1, -1, 1, -1), LEN = Float64Array.from(DX, (x, i) => Math.hypot(x, DZ[i]));

export function createGridPath(W, D) {
  const cost = new Float64Array(W * D), from = new Int32Array(W * D), seen = new Uint16Array(W * D); let key = new Float64Array(1024), item = new Int32Array(1024), size = 0, turn = 0;
  const swap = (a, b) => { const k = key[a], i = item[a]; key[a] = key[b]; item[a] = item[b]; key[b] = k; item[b] = i; };
  function push(k, i) {
    if (size === key.length) { const a = new Float64Array(size * 2), b = new Int32Array(size * 2); a.set(key); b.set(item); key = a; item = b; }
    let n = size++; key[n] = k; item[n] = i; while (n) { const p = (n - 1) >> 1; if (key[p] <= key[n]) break; swap(p, n); n = p; }
  }
  function drop() { // tepedekini atar
    size--; if (!size) return; key[0] = key[size]; item[0] = item[size];
    for (let i = 0; ;) { let m = i, l = 2 * i + 1; if (l < size && key[l] < key[m]) m = l; if (++l < size && key[l] < key[m]) m = l; if (m === i) return; swap(i, m); i = m; }
  }
  return (start, goal, cell, hy) => {
    if (++turn > 65535) { seen.fill(0); turn = 1; } size = 0; const gx = goal % W, gz = Math.floor(goal / W); seen[start] = turn; cost[start] = 0; from[start] = -1; push(0, start);
    while (size) {
      const k = key[0], i = item[0], ix = i % W, iz = (i - ix) / W, ci = cost[i]; drop();
      if (i === goal) { const out = []; for (let p = i; p >= 0; p = from[p]) out.push(p); return out.reverse(); }
      if (k > ci + Math.sqrt((ix - gx) ** 2 + (iz - gz) ** 2) + 1e-3) continue;
      for (let q = 0; q < 8; q++) {
        const x = ix + DX[q], z = iz + DZ[q]; if (x < 0 || x >= W || z < 0 || z >= D) continue; const j = z * W + x; if (!cell(j)) continue; const rise = Math.abs(hy[j] - hy[i]); if (rise > 0.62 * LEN[q]) continue;
        if (q > 3 && !(cell(i + DX[q]) && cell(i + DZ[q] * W))) continue; const n = ci + LEN[q] + rise;
        if (seen[j] !== turn || n < cost[j]) { seen[j] = turn; cost[j] = n; from[j] = i; push(n + Math.sqrt((x - gx) ** 2 + (z - gz) ** 2), j); }
      }
    }
    return null;
  };
}
