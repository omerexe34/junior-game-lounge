/**
 * Köşe kümeleyerek sadeleştirme: aynı küçük küpe düşen köşeler tek köşeye toplanır, ezilen üçgenler atılır.
 * Yalnız yeni bir dizin listesi üretir; köşe tamponu, kemikler ve kaplama aynı kalır.
 */
/** pos: xyz dizisi, idx: üçgen dizinleri, cell: küp kenarı (m), key(v): farklı değerler birleşmez (kemik, renk, yön). */
export function clusterIndex(pos, idx, cell, key = null) {
  const id = new Map(), cl = new Map(), sum = [], best = [], bd = [], k = 1 / cell;
  for (let i = 0; i < idx.length; i++) {
    const v = idx[i]; if (cl.has(v)) continue; const x = pos[v * 3], y = pos[v * 3 + 1], z = pos[v * 3 + 2], h = ((Math.floor(x * k) + 512) * 1024 + Math.floor(y * k) + 512) * 1024 + Math.floor(z * k) + 512, h2 = key ? h * 0x400000 + key(v) : h;
    let c = id.get(h2); if (c === undefined) { id.set(h2, c = best.length); best.push(-1); bd.push(1e9); sum.push(0, 0, 0, 0); } cl.set(v, c); sum[c * 4] += x; sum[c * 4 + 1] += y; sum[c * 4 + 2] += z; sum[c * 4 + 3]++;
  }
  for (const [v, c] of cl) { const n = sum[c * 4 + 3], d = (pos[v * 3] - sum[c * 4] / n) ** 2 + (pos[v * 3 + 1] - sum[c * 4 + 1] / n) ** 2 + (pos[v * 3 + 2] - sum[c * 4 + 2] / n) ** 2; if (d < bd[c]) { bd[c] = d; best[c] = v; } }
  const out = [], seen = new Set(), N = best.length;
  for (let i = 0; i < idx.length; i += 3) {
    const a = cl.get(idx[i]), b = cl.get(idx[i + 1]), c = cl.get(idx[i + 2]); if (a === b || b === c || a === c) continue;
    const lo = Math.min(a, b, c), r = a === lo ? b * N + c : b === lo ? c * N + a : a * N + b, s = lo + '_' + r; if (seen.has(s)) continue; seen.add(s); out.push(best[a], best[b], best[c]);
  }
  return out;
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
