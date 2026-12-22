/**
 * Köşe kümeleyerek sadeleştirme: aynı küçük küpe düşen köşeler tek köşeye toplanır, ezilen üçgenler atılır.
 * Yalnız yeni bir dizin listesi üretir; köşe tamponu, kemikler ve kaplama aynı kalır.
 */
/** Sayı anahtarlı özet tablosu (açık adresleme). Map ile aynı işi görür; yükleme sırasında birkaç kat hızlıdır ve çöp bırakmaz. */
class Table {
  constructor(n) { let size = 64; while (size < n * 2) size *= 2; this.mask = size - 1; this.keys = new Float64Array(size); this.vals = new Int32Array(size); }
  /** Anahtarın gözü. vals[göz] sıfırsa anahtar yeni eklenmiştir; değeri çağıran yazar (sıfır olmayan). */
  slot(k) {
    const K = this.keys, V = this.vals, m = this.mask; let i = Math.imul(k | 0, 0x9E3779B1) ^ Math.imul((k / 4294967296) | 0, 0x85EBCA6B);
    i = (i ^ (i >>> 15)) & m; while (V[i] !== 0 && K[i] !== k) i = (i + 1) & m; K[i] = k; return i;
  }
}

/** pos: xyz dizisi, idx: üçgen dizinleri, cell: küp kenarı (m), key(v): farklı değerler birleşmez (kemik, renk, yön). Dönen: Uint32Array. */
export function clusterIndex(pos, idx, cell, key = null) {
  const n = idx.length, k = 1 / cell; if (!n) return new Uint32Array(0);
  let lo = Infinity, hi = 0; for (let i = 0; i < n; i++) { const v = idx[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
  const of = new Int32Array(hi - lo + 1).fill(-1), order = new Uint32Array(Math.min(n, hi - lo + 1)), sum = new Float64Array(order.length * 4), T = new Table(order.length); let N = 0, m = 0;
  for (let i = 0; i < n; i++) { // köşeleri kümelere dağıt
    const v = idx[i]; if (of[v - lo] >= 0) continue; const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2];
    const h = ((Math.floor(x * k) + 512) * 1024 + Math.floor(y * k) + 512) * 1024 + Math.floor(z * k) + 512, s = T.slot(key ? h * 0x400000 + key(v) : h); let c = T.vals[s] - 1; if (c < 0) { c = N++; T.vals[s] = N; }
    of[v - lo] = c; order[m++] = v; sum[c * 4] += x; sum[c * 4 + 1] += y; sum[c * 4 + 2] += z; sum[c * 4 + 3]++;
  }
  const best = new Uint32Array(N), bd = new Float64Array(N).fill(1e9); // kümeyi, ağırlık merkezine en yakın köşesi temsil eder
  for (let i = 0; i < m; i++) {
    const v = order[i], c = of[v - lo], q = sum[c * 4 + 3], a = pos[v * 3] - sum[c * 4] / q, b = pos[v * 3 + 1] - sum[c * 4 + 1] / q, e = pos[v * 3 + 2] - sum[c * 4 + 2] / q, d = a * a + b * b + e * e;
    if (d < bd[c]) { bd[c] = d; best[c] = v; }
  }
  const out = new Uint32Array(n), seen = new Table(n / 3); let w = 0;
  for (let i = 0; i < n; i += 3) { // ezilen ve yinelenen üçgenler atılır
    const a = of[idx[i] - lo], b = of[idx[i + 1] - lo], c = of[idx[i + 2] - lo]; if (a === b || b === c || a === c) continue;
    const l = Math.min(a, b, c), s = seen.slot((l * N + (a === l ? b : b === l ? c : a)) * N + (a === l ? c : b === l ? a : b)); if (seen.vals[s]) continue; seen.vals[s] = 1;
    out[w++] = best[a]; out[w++] = best[b]; out[w++] = best[c];
  }
  return out.slice(0, w);
}
/** Kemik (0-255), yön sekizlisi ve kaplama karesinden küme anahtarı; ince levhanın iki yüzü ve doku dikişinin iki yanı birleşmez. */
export function skinKey(g, facing = true) {
  const B = g.attributes.skinIndex, W = g.attributes.skinWeight, N = g.attributes.normal, T = facing && g.attributes.uv; // ağırlığı en büyük kemik
  return v => { let b = 0, w = -1; for (let k = 0; k < B.itemSize; k++) { const q = W.array[v * W.itemSize + k]; if (q > w) { w = q; b = B.array[v * B.itemSize + k]; } } const s = N.itemSize; return b * 8 + (facing ? (N.array[v * s] > 0) + (N.array[v * s + 1] > 0) * 2 + (N.array[v * s + 2] > 0) * 4 : 0) + (T ? ((Math.floor(T.getX(v) * 16) & 15) * 16 + (Math.floor(T.getY(v) * 16) & 15)) * 2048 : 0); };
}
/**
 * Kemikli ağa iki dizin aralığı kurar: ekranda çizilen (cell > 0 ise sadeleşmiş) ve gölge haritasına giden çok kaba sürüm.
 * Gölge haritasında bir doku noktası 3-7 cm olduğundan ayrıntı orada görünmez.
 */
export function compactMesh(mesh, { cell = 0, shadow = 0.022 } = {}) {
  const g = mesh.geometry, pos = g.attributes.position.array, all = g.index.array, main = cell ? clusterIndex(pos, all, cell, skinKey(g)) : all, dark = clusterIndex(pos, all, shadow, skinKey(g, false)), n = main.length, m = dark.length;
  const out = new all.constructor(n + m); out.set(main); out.set(dark, n); g.setIndex(new (g.index.constructor)(out, 1)); g.setDrawRange(0, n);
  mesh.onBeforeShadow = (r, o, cam, sc) => g.setDrawRange(n, sc.userData.uzak ? 0 : m); // uzak gölge haritası seyrek tazelenir: hareketli gövde orada iz bırakmasın
  mesh.onAfterShadow = () => g.setDrawRange(0, n); return mesh;
}
