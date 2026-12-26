/**
 * Ağ sadeleştirici: kenar çökertme, köşe başına kare hata (Garland ve Heckbert). Çöken köşe öbürünün yerine taşınır, yeni köşe uydurulmaz: kemik ağırlığı, doku yeri ve malzeme olduğu gibi kalır.
 * Uzaktaki sürücünün ağını (far-model.js) oyunun kendi modelinden çıkarır; parçalar değişince elle yapılacak bir iş kalmaz.
 *
 * P: köşe konumları (düz dizi), I: üçgenler (Uint32Array, yerinde değişir), group: birleşmeyecek köşe öbekleri (kemik), tint: üçgenin rengi (sınırı korunur), heavy: köşenin önemi, targets: her düzeyde kalacak üçgen (azalan).
 * Üreteç (core/slice.js). Dönüş: düzey başına { left: kalan üçgenlerin sıraları, I: o andaki köşeleri }; köşeler düzeylerde ortaktır.
 */
const EDGE = 0.35, TINT = 0.12, FLIP = 0.15, SPAN = 2e-4; // açık kenarın ve renk sınırının ağırlığı; dönen yüzün sınırı (kosinüs); eşit hatada kısa kenar önce çöker

export function* simplify({ P, I, group, tint, heavy, targets }) {
  const nv = P.length / 3, nt = I.length / 3, Q = new Float64Array(nv * 10), at = Array.from({ length: nv }, () => []), stamp = new Uint16Array(nv), dead = new Uint8Array(nt); let left = 0;
  const plane = (v, a, b, c, d, w) => { const k = v * 10; Q[k] += w * a * a; Q[k + 1] += w * a * b; Q[k + 2] += w * a * c; Q[k + 3] += w * a * d; Q[k + 4] += w * b * b; Q[k + 5] += w * b * c; Q[k + 6] += w * b * d; Q[k + 7] += w * c * c; Q[k + 8] += w * c * d; Q[k + 9] += w * d * d; };
  const N = [0, 0, 0]; /** Üçgenin birim normali N'ye; dönen: iki katı alan. */
  function normal(a, b, c) { const x = P[a * 3], y = P[a * 3 + 1], z = P[a * 3 + 2], ux = P[b * 3] - x, uy = P[b * 3 + 1] - y, uz = P[b * 3 + 2] - z, vx = P[c * 3] - x, vy = P[c * 3 + 1] - y, vz = P[c * 3 + 2] - z; N[0] = uy * vz - uz * vy; N[1] = uz * vx - ux * vz; N[2] = ux * vy - uy * vx; const l = Math.hypot(N[0], N[1], N[2]); if (l > 0) { N[0] /= l; N[1] /= l; N[2] /= l; } return l; }

  const sides = new Map(); for (let t = 0; t < nt; t++) {
    const v = [I[t * 3], I[t * 3 + 1], I[t * 3 + 2]], area = normal(...v); if (v[0] === v[1] || v[1] === v[2] || v[0] === v[2]) { dead[t] = 1; continue; } left++;
    const [a, b, c] = N, d = -(a * P[v[0] * 3] + b * P[v[0] * 3 + 1] + c * P[v[0] * 3 + 2]); for (let k = 0; k < 3; k++) { at[v[k]].push(t); plane(v[k], a, b, c, d, area * heavy[v[k]]); const e = Math.min(v[k], v[(k + 1) % 3]) * nv + Math.max(v[k], v[(k + 1) % 3]), q = sides.get(e); if (q) q.push(t); else sides.set(e, [t]); } if (t % 800 === 799) yield;
  } yield;
  // Yığın: [hata, giden, kalan, ikisinin o anki damgası]. Bayatlayan kayıt çıkarılırken atılır
  let size = 0, cap = sides.size * 4, H = new Float64Array(cap), G = new Uint32Array(cap), K = new Uint32Array(cap), S = new Uint32Array(cap);
  const swap = (a, b) => { let q = H[a]; H[a] = H[b]; H[b] = q; for (const A of [G, K, S]) { q = A[a]; A[a] = A[b]; A[b] = q; } };
  function put(h, g, k) {
    if (size === cap) { cap *= 2; const more = A => { const n = new A.constructor(cap); n.set(A); return n; }; H = more(H); G = more(G); K = more(K); S = more(S); }
    let i = size++; H[i] = h; G[i] = g; K[i] = k; S[i] = stamp[g] * 65536 + stamp[k]; while (i) { const p = (i - 1) >> 1; if (H[p] <= H[i]) break; swap(p, i); i = p; }
  }
  function drop() { swap(0, --size); let i = 0; for (;;) { let c = i * 2 + 1; if (c >= size) return; if (c + 1 < size && H[c + 1] < H[c]) c++; if (H[i] <= H[c]) return; swap(i, c); i = c; } }
  /** a'nın çökertilip b'nin yerinde toplanmasının hatası. */
  function cost(a, b) { const x = P[b * 3], y = P[b * 3 + 1], z = P[b * 3 + 2], i = a * 10, j = b * 10, q = k => Q[i + k] + Q[j + k]; return Math.abs(q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9)); }
  function offer(a, b) { if (group[a] !== group[b]) return; const l = (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2, p = cost(a, b), q = cost(b, a), e = l * l * SPAN; if (p <= q) put(p + e, a, b); else put(q + e, b, a); }

  let n = 0; for (const [e, T] of sides) { // sınırlar: kenarın üstünden, yüzeye dik geçen düzlem
    const b = e % nv, a = (e - b) / nv, w = T.length === 1 ? EDGE : tint[T[0]] !== tint[T[1]] ? TINT : 0; if (w) { normal(I[T[0] * 3], I[T[0] * 3 + 1], I[T[0] * 3 + 2]); const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2], x = ey * N[2] - ez * N[1], y = ez * N[0] - ex * N[2], z = ex * N[1] - ey * N[0], l = Math.hypot(x, y, z); if (l > 0) { const d = -(x * P[a * 3] + y * P[a * 3 + 1] + z * P[a * 3 + 2]) / l; for (const v of [a, b]) plane(v, x / l, y / l, z / l, d, w * l * l * heavy[v]); } }
    if (++n % 1200 === 0) yield;
  } for (const e of sides.keys()) { const b = e % nv; offer((e - b) / nv, b); if (++n % 1200 === 0) yield; } sides.clear();

  const bad = (g, k) => { for (const t of at[g]) { if (dead[t]) continue; const o = t * 3, a = I[o], b = I[o + 1], c = I[o + 2]; if (a === k || b === k || c === k || !normal(a, b, c)) continue; const [x, y, z] = N; if (!normal(a === g ? k : a, b === g ? k : b, c === g ? k : c) || x * N[0] + y * N[1] + z * N[2] < FLIP) return true; } return false; };
  const levels = [], keep = () => { const out = []; for (let t = 0; t < nt; t++) if (!dead[t]) out.push(t); levels.push({ left: out, I: I.slice() }); }; let c = 0;
  for (const target of targets) { while (left > target && size) {
    const g = G[0], k = K[0], s = S[0]; drop(); if (s !== stamp[g] * 65536 + stamp[k] || !at[g] || !at[k]) continue; if (++c % 100 === 0) yield; if (bad(g, k)) continue;
    for (const t of at[g]) { if (dead[t]) continue; const o = t * 3; if (I[o] === k || I[o + 1] === k || I[o + 2] === k) { dead[t] = 1; left--; } else { for (let j = 0; j < 3; j++) if (I[o + j] === g) I[o + j] = k; at[k].push(t); } }
    for (let j = 0; j < 10; j++) Q[k * 10 + j] += Q[g * 10 + j]; at[g] = null; stamp[g]++; stamp[k]++; at[k] = at[k].filter(t => !dead[t]); const near = new Set(); for (const t of at[k]) for (let j = 0; j < 3; j++) near.add(I[t * 3 + j]); near.delete(k); for (const v of near) offer(k, v);
  } keep(); yield; }
  return levels;
}
