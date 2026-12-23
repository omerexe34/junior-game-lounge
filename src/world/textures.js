import { clamp, lerp, rng, sat, smooth, TAU } from '../core/math.js';
/**
 * Kodla üretilen döşenebilir dokular (three'ye bağımlı değil, Node'da da denenebilir).
 * Her tarif piksel başına renk (sRGB 0..1), yükseklik (metre) ve pürüzlülük yazar.
 * Çıktı: albedo RGBA (A = normalize yükseklik ya da yaprak saydamlığı), normal RGBA (A = pürüzlülük).
 * v ekseni yukarıdır: satır 0 dokunun alt kenarı.
 */
const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const pal = (...h) => h.map(hex);

// ---------------------------------------------------------------- temel gürültü alanları
/** Kenarları birleşen değer gürültüsü toplamı. freq: bir döşemedeki en iri hücre sayısı. */
function noiseField(S, freq, oct, seed) {
  const out = new Float32Array(S * S); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++, freq *= 2, amp *= 0.52) {
    if (freq > S / 2) break;
    const R = rng(seed * 97 + o * 13 + 1), L = new Float32Array(freq * freq), K = freq / S; for (let i = 0; i < L.length; i++) L[i] = R();
    const ix = new Int32Array(S), fx = new Float32Array(S);
    for (let x = 0; x < S; x++) { const f = x * K; ix[x] = f | 0; const t = f - ix[x]; fx[x] = t * t * (3 - 2 * t); }
    for (let y = 0; y < S; y++) {
      const r0 = ix[y] * freq, r1 = ((ix[y] + 1) % freq) * freq, v = fx[y];
      for (let x = 0; x < S; x++) {
        const a = ix[x], b = a + 1 === freq ? 0 : a + 1, u = fx[x], p = L[r0 + a] + (L[r0 + b] - L[r0 + a]) * u, q = L[r1 + a] + (L[r1 + b] - L[r1 + a]) * u;
        out[y * S + x] += amp * (p + (q - p) * v);
      }
    }
    tot += amp;
  }
  for (let i = 0; i < out.length; i++) out[i] = clamp((out[i] / tot - 0.5) * 1.75 + 0.5, 0, 1);
  return out;
}
/** Hücresel (Worley) alan: d1, d2 en yakın iki merkeze uzaklık (hücre birimi), id hücre başına 0..1 rastgele. */
function cellField(S, nx, ny, seed, jitter = 0.8, stagger = 0) {
  const R = rng(seed), px = new Float32Array(nx * ny), py = new Float32Array(nx * ny), pid = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; px[k] = i + 0.5 + (R() - 0.5) * jitter + (j & 1) * stagger; py[k] = j + 0.5 + (R() - 0.5) * jitter; pid[k] = R(); }
  const d1 = new Float32Array(S * S), d2 = new Float32Array(S * S), id = new Float32Array(S * S), lx = new Float32Array(S * S), ly = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x * nx / S, v = y * ny / S, ci = u | 0, cj = v | 0; let a = 9, b = 9, ka = 0, ax = 0, ay = 0;
    for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) {
      const i = ci + p, j = cj + q, ii = i < 0 ? i + nx : i >= nx ? i - nx : i, jj = j < 0 ? j + ny : j >= ny ? j - ny : j, k = jj * nx + ii;
      const dx = px[k] - ii + i - u, dy = py[k] - jj + j - v, d = dx * dx + dy * dy;
      if (d < a) { b = a; a = d; ka = k; ax = dx; ay = dy; } else if (d < b) b = d;
    }
    const n = y * S + x; d1[n] = Math.sqrt(a); d2[n] = Math.sqrt(b); id[n] = pid[ka]; lx[n] = ax; ly[n] = ay;
  }
  return { d1, d2, id, lx, ly };
}
const cache = new Map();
/** Boy başına bir kez üretilen ortak gürültüler; tarifler bunları tam sayı çarpanlarla örnekleyip çeşitlendirir. */
function fields(S) {
  let f = cache.get(S);
  if (!f) {
    f = { a: noiseField(S, 4, 6, 3), b: noiseField(S, 5, 5, 8), m: noiseField(S, 16, 4, 5), f: noiseField(S, 64, 2, 7), w: new Float32Array(S * S) };
    const R = rng(99); for (let i = 0; i < f.w.length; i++) f.w[i] = R(); cache.set(S, f);
  }
  return f;
}
/** Üretim bitince ortak alanların belleğini bırakır. */
export const releaseFields = () => cache.clear();

// ---------------------------------------------------------------- tarifler
/**
 * Tarif: { m:[genişlik, yükseklik] metre, k: normal şiddeti, make(c) → (x, y, i) => void }
 * c: { S, F, at(alan,x,y), put(i, renk, parlaklık, yükseklik, pürüz) }
 */
const mix3 = (a, b, t, o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
const T0 = [0, 0, 0];
const pickC = (P, id) => P[Math.min(P.length - 1, (id * P.length) | 0)];
const RECIPES = {
  plaster: { m: [3, 3], k: 1, aux: true, make({ S, F, at, put, aux }) { // kılcal çatlaklar alfa kanalında durur; malzeme onları yalnız dünyanın seyrek köşelerinde gösterir
    const lo = hex('#e6dac4'), hi = hex('#faf4e8'), C = cellField(S, 4, 4, 21, 0.9), q = S / 512;
    return (x, y, i) => {
      const big = at(F.a, x, y), tr = at(F.m, x + y, y * 3), fine = F.f[i], wx = x + ((at(F.m, x, y) - 0.5) * 46 * q | 0), wy = y + ((at(F.m, x + 77, y + 31) - 0.5) * 46 * q | 0);
      const e = at(C.d2, wx, wy) - at(C.d1, wx, wy), mask = smooth(0.6, 0.8, at(F.b, x + 90, y + 11)), crack = (1 - smooth(0.004, 0.02, e)) * mask;
      aux[i] = crack * 255; put(i, mix3(hi, lo, smooth(0.42, 0.95, big) * 0.4 + (fine - 0.5) * 0.12, T0), 1 + (tr - 0.5) * 0.05, tr * 0.0035 + big * 0.005 + fine * 0.0007, 0.86 + tr * 0.1);
    };
  } },
  stoneWall: { m: [2.4, 2.4], k: 0.9, make({ S, F, at, put }) {
    // Sarımsak taşı: farklı yükseklikte sıralar, düzensiz boylu bloklar, açık derz
    const P = pal('#dcc194', '#d0ae82', '#e4cfa6', '#cfa88a', '#d8b48c', '#c4a47e', '#dabd9e'), mortar = hex('#c5b496'), R = rng(41), M = 2.4, rows = []; let y0 = 0;
    const hs = [0.31, 0.27, 0.34, 0.26, 0.32, 0.28, 0.33, 0.29];
    for (const h of hs) { const xs = [R.range(0, 0.3)]; for (;;) { const n = xs[xs.length - 1] + R.range(0.34, 0.66); if (n > xs[0] + M - 0.3) break; xs.push(n); } rows.push({ y0, y1: y0 + h, xs, id: xs.map(() => R()) }); y0 += h; }
    const q = S / 512, rowOf = new Uint8Array(S * 2); for (let y = 0; y < S * 2; y++) { const v = (y / S * M) % M; let r = rows.findIndex(o => v < o.y1); rowOf[y] = r < 0 ? 7 : r; }
    return (x, y, i) => {
      const u0 = x * M / S, v0 = y * M / S, v = clamp(v0 + (at(F.m, x, y) - 0.5) * 0.022, 0, M - 1e-3), row = rows[rowOf[(v / M * S) | 0]]; let u = u0 + (at(F.m, x + 60, y + 200) - 0.5) * 0.022; if (u < row.xs[0]) u += M;
      let k = row.xs.length - 1; while (k > 0 && u < row.xs[k]) k--; const xe = k === row.xs.length - 1 ? row.xs[0] + M : row.xs[k + 1];
      const dx = Math.min(u - row.xs[k], xe - u), dy = Math.min(v - row.y0, row.y1 - v), r = 0.03, ex = Math.max(r - dx, 0), ey = Math.max(r - dy, 0), e = r - Math.hypot(ex, ey) + Math.min(Math.max(Math.min(dx, dy) - r, 0), 0.03);
      const id = row.id[k], o = (id * 400) | 0, big = at(F.a, x * 2 + o, y * 2 + o), pit = smooth(0.66, 0.85, at(F.m, x * 2 + o, y * 2)) * 0.7, st = smooth(0.007, 0.016, e);
      if (st < 0.02) { put(i, mortar, 0.84 + F.f[i] * 0.16, F.f[i] * 0.002, 0.95); return; }
      const c = mix3(pickC(P, id), pickC(P, (id * 7.3) % 1), smooth(0.35, 0.8, big) * 0.6, T0);
      put(i, mix3(mortar, c, st, c), (0.9 + (big - 0.5) * 0.22 + (F.f[i] - 0.5) * 0.1 - pit * 0.2) * (0.8 + 0.2 * smooth(0.01, 0.045, e)), 0.012 * smooth(0.005, 0.035, e) + 0.007 * smooth(0.02, 0.06, e) + big * 0.006 * (0.5 + id) - pit * 0.004 + F.f[i] * 0.0012, 0.86 + F.f[i] * 0.1);
    };
  } },
  cobble: { m: [2, 2], k: 0.9, make({ S, F, at, put }) {
    // Arnavut kaldırımı: elle yontulmuş 9-15 cm'lik küçük parkeler, şaşırtmalı düzgün sıralar
    const P = pal('#aea491', '#8f897e', '#bcb09b', '#9d9181', '#847e76', '#a89d8d', '#978973', '#b5a88f'), gap = hex('#6c604d'), R = rng(17), M = 2, N = 17, rows = [], rowOf = new Uint8Array(S * 2), hs = Array.from({ length: N }, () => R.range(0.88, 1.12)), hk = M / hs.reduce((a, b) => a + b, 0); let y0 = 0;
    for (const h of hs) { const w = []; let t = 0; while (t < M - 0.06) { const q = R.range(0.095, 0.155); w.push(q); t += q; } const k = M / t, off = R() * 0.1, xs = [off]; for (const q of w) xs.push(xs[xs.length - 1] + q * k); const col = new Uint8Array(S * 2); for (let x = 0, c = 0; x < S * 2; x++) { const u = off + (x + 0.5) * M / (S * 2); while (c < w.length - 1 && u > xs[c + 1]) c++; col[x] = c; } rows.push({ y0, y1: y0 += h * hk, xs, off, col, id: w.map(() => R()), dip: w.map(() => R()) }); }
    for (let y = 0; y < S * 2; y++) { const v = (y + 0.5) * M / (S * 2), r = rows.findIndex(o => v < o.y1); rowOf[y] = r < 0 ? N - 1 : r; }
    return (x, y, i) => {
      const n1 = at(F.m, x, y) - 0.5, n2 = at(F.m, x + 50, y + 90) - 0.5, v = (y * M / S + n1 * 0.02 + Math.sin(x / S * TAU * 2) * 0.006 + M) % M, r = rows[rowOf[Math.min(S * 2 - 1, v / M * S * 2 | 0)]]; let u = (x * M / S + n2 * 0.02 - r.off + 2 * M) % M; const k = r.col[Math.min(S * 2 - 1, u / M * S * 2 | 0)]; u += r.off;
      const id = r.id[k], dx = Math.min(u - r.xs[k], r.xs[k + 1] - u), dy = Math.min(v - r.y0, r.y1 - v), q = 0.026, e = (dx < q && dy < q ? q - Math.hypot(q - dx, q - dy) : Math.min(dx, dy)) - r.dip[k] * 0.002, st = smooth(0.0025, 0.0095, e), dome = smooth(0, 0.042, e);
      const big = at(F.a, x + (id * 300 | 0), y), c = mix3(pickC(P, id), pickC(P, (id * 5.7) % 1), big * 0.5, T0); mix3(gap, c, st, c);
      put(i, c, (0.95 + (id - 0.5) * 0.2 + (F.f[i] - 0.5) * 0.12) * (0.78 + 0.22 * dome), 0.011 * Math.sqrt(sat(dome)) * (0.75 + r.dip[k] * 0.4) + F.f[i] * 0.001 + n1 * 0.002, lerp(0.97, 0.74, st) + F.f[i] * 0.1);
    };
  } },
  step: { m: [2.4, 1], k: 0.8, make({ S, F, at, put }) {
    /**
     * Merdiven taşı atlası; v ekseni bantlara bölünür (bkz. STEP): bir basamağın alnı ve üstü tek dokuda.
     * Alın: üstte aşınmış burun, altında gölge çizgisi, dipte kir. Basamak üstü: açık burun şeridi, kaydırmaz yivi, derzler, arkada birikmiş toz.
     */
    const M = 2.4, soil = hex('#7c6a50'), moss = hex('#7f8052'), SET = [
      { joints: [0.12, 0.98, 1.74], body: pal('#d8d0c0', '#cbc1ae', '#ded6c6'), nose: hex('#f3ecdf') }, // kireç taşı
      { joints: [0.3, 0.86, 1.5, 2.08], body: pal('#d2b988', '#c6a97a', '#dcc598', '#c9a882'), nose: hex('#efe0be') }, // Sarımsak taşı
      { joints: [0.2, 1.3], body: pal('#a9a08f', '#8f887c', '#bbb09c', '#9b8f7e'), nose: hex('#f1e8d6'), sett: true }]; // çakıl dolgu, mermer burun
    const G = cellField(S, 30, 60, 131, 0.6, 0.5);
    return (x, y, i) => {
      const v = y / S, band = v < 0.375 ? 0 : v < 0.75 ? 1 : 2, w = v - band * 0.375, riser = band < 2 && w < 0.125, B = SET[band], u = x * M / S, f = F.f[i], big = at(F.a, x, y), mid = at(F.m, x, y);
      let k = 0, dj = 9; for (let q = 0; q < B.joints.length; q++) { if (u > B.joints[q]) k = q + 1; dj = Math.min(dj, Math.abs(u - B.joints[q]), Math.abs(u - B.joints[q] - M), Math.abs(u - B.joints[q] + M)); } k %= B.joints.length;
      const joint = 1 - smooth(0.002, 0.007, dj + (mid - 0.5) * 0.003), chip = smooth(0.66, 0.86, at(F.m, x * 2, band * 97 + 13)), c = mix3(B.body[k % B.body.length], B.body[(k + 1) % B.body.length], big * 0.7, T0);
      if (riser) { // 0 dip .. 1 tepe (0.165 m)
        const h = w / 0.125, nose = smooth(0.66, 0.7, h), shade = smooth(0.7, 0.62, h) * smooth(0.36, 0.62, h), edge = smooth(0.965 - chip * 0.09, 1, h); mix3(c, B.nose, nose * 0.85, c); mix3(c, soil, smooth(0.28, 0, h) * 0.55, c);
        put(i, c, (0.95 + (f - 0.5) * 0.14 + (mid - 0.5) * 0.12) * (nose ? 0.96 : 0.66) * (1 - shade * 0.42) * (1 - joint * 0.4 * (1 - nose)) * (1 - edge * 0.12), nose * 0.012 + mid * 0.003 - joint * 0.004 - edge * 0.004, 0.86); return;
      }
      const t = band === 2 ? w / 0.25 : (w - 0.125) / 0.25, wear = smooth(0.35, 0.75, at(F.b, x, y)), nose = 1 - smooth(0.2, 0.225, t), groove = 1 - smooth(0.006, 0.016, Math.abs(t - 0.245)), back = smooth(0.72, 1, t + (mid - 0.5) * 0.16), lip = 1 - smooth(0, 0.03 + chip * 0.05, t); let hgt = mid * 0.002 + big * 0.002, lum = 0.97 + (f - 0.5) * 0.12 + (mid - 0.5) * 0.08;
      if (B.sett && !nose) { const e = G.d2[i] - G.d1[i], st = smooth(0.05, 0.22, e), id = G.id[i]; mix3(soil, pickC(B.body, id), st, c); lum *= 0.72 + 0.28 * smooth(0.05, 0.5, e); hgt += 0.006 * Math.sqrt(sat(e * 1.3)); }
      mix3(c, B.nose, nose * 0.8, c); mix3(c, hex2.white, nose * wear * 0.18, c); mix3(c, soil, back * 0.62, c); mix3(c, moss, back * smooth(0.55, 0.8, at(F.b, x + 91, y)) * 0.5, c);
      put(i, c, lum * (nose ? 1.12 : 0.9) * (1 - joint * 0.3) * (1 - groove * 0.4) * (1 - back * 0.5) * (1 - lip * chip * 0.3), hgt - joint * 0.005 - groove * 0.004 - lip * 0.005, (nose ? 0.62 : 0.8) + mid * 0.16);
    };
  } },
  asphalt: { m: [3, 3], k: 0.8, make({ S, F, at, put }) {
    const lo = hex('#4b4c4e'), hi = hex('#66666a'), G = cellField(S, Math.min(110, S >> 2), Math.min(110, S >> 2), 5, 0.95), C = cellField(S, 3, 3, 9, 0.9), q = S / 512;
    return (x, y, i) => {
      const big = at(F.a, x, y), g = 1 - smooth(0.2, 0.55, G.d1[i]), wx = x + ((at(F.m, x, y) - 0.5) * 60 * q | 0), wy = y + ((at(F.m, x + 77, y + 31) - 0.5) * 60 * q | 0), e = at(C.d2, wx, wy) - at(C.d1, wx, wy);
      const crack = (1 - smooth(0.004, 0.018, e)) * smooth(0.52, 0.7, at(F.b, x, y + 40)), c = mix3(lo, hi, smooth(0.3, 0.8, big) * 0.2 + g * 0.35 + 0.18, T0);
      if (G.id[i] > 0.9) mix3(c, hex2.pebble, g * 0.4, c);
      put(i, c, (0.95 + (F.w[i] - 0.5) * 0.12) * (1 - crack * 0.5), g * 0.0035 - crack * 0.006, 0.85 + (1 - g) * 0.12);
    };
  } },
  concrete: { m: [3, 3], k: 1, make({ S, F, at, put }) {
    const lo = hex('#a7a196'), hi = hex('#c6c1b5'), G = cellField(S, 44, 44, 15, 0.9), C = cellField(S, 3, 3, 33, 0.9), q = S / 512;
    return (x, y, i) => {
      const big = at(F.a, x, y), st = at(F.b, x * 2, y), pore = (1 - smooth(0.08, 0.17, G.d1[i])) * (G.id[i] > 0.76 ? 1 : 0), wx = x + ((at(F.m, x, y) - 0.5) * 50 * q | 0), wy = y + ((at(F.m, x + 77, y + 31) - 0.5) * 50 * q | 0);
      const crack = (1 - smooth(0.003, 0.013, at(C.d2, wx, wy) - at(C.d1, wx, wy))) * smooth(0.55, 0.75, at(F.b, x + 200, y + 40));
      put(i, mix3(hi, lo, smooth(0.35, 0.85, big) * 0.65 + (st - 0.5) * 0.3, T0), (1 + (F.f[i] - 0.5) * 0.07) * (1 - pore * 0.3) * (1 - crack * 0.4), big * 0.002 + F.f[i] * 0.0007 - pore * 0.003 - crack * 0.004, 0.8 + st * 0.16);
    };
  } },
  marble: { m: [2, 2], k: 1, make({ S, F, at, put }) {
    const base = hex('#e9e3d6'), warm = hex('#d9ccb6'), vein = hex('#a89d90'), q = S / 512;
    return (x, y, i) => {
      const wx = x + ((at(F.a, x, y) - 0.5) * 130 * q | 0), wy = y + ((at(F.b, x, y) - 0.5) * 130 * q | 0), r1 = 1 - Math.abs(at(F.a, wx, wy + x) * 2 - 1), r2 = 1 - Math.abs(at(F.b, wx * 2, wy * 2) * 2 - 1);
      const v = smooth(0.93, 1, r1) * 0.75 + smooth(0.95, 1, r2) * 0.3, big = at(F.b, x, y), wear = at(F.m, x, y);
      mix3(base, warm, smooth(0.35, 0.85, big) * 0.7, T0); put(i, mix3(T0, vein, v * 0.75, T0), 1 + (F.f[i] - 0.5) * 0.05, wear * 0.0018 + big * 0.002 - v * 0.0006, 0.4 + wear * 0.28);
    };
  } },
  roofTile: { m: [1.6, 1.6], k: 0.85, make({ S, F, at, put }) {
    // Alaturka kiremit: iç bükey yatak + dış bükey kapak, alt ucu alttakinin üstüne biner. v eğim yukarı.
    const P = pal('#c9622f', '#b8522b', '#d57f50', '#a94c2f', '#cf6d3e', '#bd6844', '#d98d60'), moss = hex('#a3996c'), soot = hex('#6e3a28'), NC = 8, NR = 4, R = rng(5), jit = new Float32Array(NC * 2), ids = new Float32Array(NC * 2 * NR);
    for (let i = 0; i < jit.length; i++) jit[i] = (R() - 0.5) * 0.09; for (let i = 0; i < ids.length; i++) ids[i] = R();
    return (x, y, i) => {
      const u = x / S * NC, c = u | 0, t = u - c, cap = t < 0.58, s = cap ? (t / 0.58) * 2 - 1 : ((t - 0.58) / 0.42) * 2 - 1, col = c * 2 + (cap ? 0 : 1);
      let v = y / S * NR + jit[col] + (cap ? 0.5 : 0) + s * s * (cap ? -0.05 : 0.04) + (at(F.m, x, y) - 0.5) * 0.02; v = (v + NR) % NR; const r = v | 0, fv = v - r, id = ids[r * NC * 2 + col];
      const arc = cap ? Math.sqrt(1 - s * s * 0.96) * 0.05 : s * s * 0.012, big = at(F.a, x + (id * 200 | 0), y), lip = smooth(0, 0.05, fv);
      const under = cap ? 1 : 0.62 + 0.3 * (1 - s * s), ao = under * (0.6 + 0.4 * smooth(0, 0.14, 1 - fv)) * (cap ? 0.8 + 0.2 * smooth(1, 0.55, Math.abs(s)) : 1);
      const k = mix3(pickC(P, id), pickC(P, (id * 9.1) % 1), big * 0.5, T0); mix3(k, moss, smooth(0.68, 0.9, at(F.b, x, y)) * 0.4 * (cap ? 1 : 0.5), k); mix3(k, soot, smooth(0.7, 1, at(F.a, x + 99, y + 200)) * 0.3, k);
      put(i, k, ao * (0.97 + (F.f[i] - 0.5) * 0.12) * (0.92 + lip * 0.08), arc + 0.02 * (1 - fv) * lip + F.f[i] * 0.001, 0.8 + big * 0.15);
    };
  } },
  wood: { m: [1.2, 1.2], k: 1, make({ S, F, at, put }) {
    // Dikey tahtalar, damar v boyunca
    const lo = hex('#5d3f29'), hi = hex('#93694a'), N = 8, R = rng(12), ids = Array.from({ length: N }, () => R()), K = cellField(S, 5, 3, 71, 0.9);
    return (x, y, i) => {
      const u = x / S * N, b = u | 0, t = u - b, id = ids[b], o = (id * 400) | 0, kn = K.id[i] > 0.72 ? 1 - smooth(0.05, 0.3, K.d1[i]) : 0, sx = (kn * 22 * S / 512) | 0;
      const g1 = at(F.a, x * 7 + o + sx, y + o), g2 = at(F.m, x * 6 + sx, y), e = Math.min(t, 1 - t), gap = 1 - smooth(0.012, 0.05, e);
      const g = sat(g1 * 0.7 + g2 * 0.4 - 0.05 + (id - 0.5) * 0.35 - kn * 0.5);
      put(i, mix3(lo, hi, g, T0), (0.94 + F.w[i] * 0.06) * (1 - gap * 0.6), g * 0.0016 - gap * 0.006, 0.72 + g * 0.18);
    };
  } },
  plank: { m: [2, 2], k: 1, make({ S, F, at, put }) {
    // Rampa kalası: 0.2 m tahtalar u boyunca uzanır, uçlarda vida
    const lo = hex('#80593a'), hi = hex('#c49a6a'), grey = hex('#a39684'), N = 10, R = rng(31), ids = Array.from({ length: N }, () => R()), end = Array.from({ length: N }, () => R()), K = cellField(S, 4, 7, 72, 0.9);
    return (x, y, i) => {
      const v = y / S * N, b = v | 0, t = v - b, e = Math.min(t, 1 - t), u = (x / S + end[b]) % 1, half = u < 0.5 ? 0 : 1, id = (ids[b] + half * 0.37) % 1, o = (id * 400) | 0, ue = Math.min(u, 1 - u, Math.abs(u - 0.5));
      const kn = K.id[i] > 0.7 ? 1 - smooth(0.04, 0.26, K.d1[i]) : 0, sy = (kn * 24 * S / 512) | 0, g1 = at(F.a, x + o, y * 6 + o + sy), g2 = at(F.m, x, y * 6 + sy), g = sat(g1 * 0.75 + g2 * 0.35 - 0.08 + (id - 0.5) * 0.4 - kn * 0.55);
      const gap = 1 - Math.min(smooth(0.018, 0.055, e), smooth(0.0008, 0.0035, ue)), sd = Math.hypot((ue - 0.022) * 2, (e - 0.25) * 0.2), screw = 1 - smooth(0.006, 0.009, sd);
      mix3(lo, hi, g, T0); mix3(T0, grey, smooth(0.45, 0.9, at(F.b, x, y)) * 0.4, T0); if (screw > 0) mix3(T0, hex2.steel, screw * 0.8, T0);
      put(i, T0, (0.94 + F.w[i] * 0.07) * (1 - gap * 0.68), g * 0.0018 - gap * 0.009 - screw * 0.001, 0.72 + g * 0.18 - screw * 0.3);
    };
  } },
  metal: { m: [1, 1], k: 1, make({ S, F, at, put }) {
    const lo = hex('#767c81'), hi = hex('#8f959a');
    return (x, y, i) => {
      const br = at(F.m, x, y * 8), sc = smooth(0.9, 0.99, at(F.f, x + y * 2, y * 3 - x)) * smooth(0.5, 0.75, at(F.b, x, y)), big = at(F.a, x, y);
      put(i, mix3(lo, hi, br * 0.5 + big * 0.15 + sc * 0.4, T0), 1, br * 0.0002 - sc * 0.0003 + big * 0.0006, 0.32 + br * 0.14 + big * 0.08);
    };
  } },
  dirt: { m: [3, 3], k: 0.9, make({ S, F, at, put }) {
    const lo = hex('#7d5836'), hi = hex('#b58a5c'), P = pal('#a8947a', '#8a7560', '#bca685'), C = cellField(S, 30, 30, 61, 0.95), D = cellField(S, 70, 70, 62, 0.95);
    return (x, y, i) => {
      const big = at(F.a, x, y), mid = at(F.m, x, y), id = C.id[i], r = 0.16 + (id - 0.8) * 1.1, st = id > 0.8 ? 1 - smooth(r * 0.75, r, C.d1[i]) : 0, cl = 1 - smooth(0.15, 0.5, D.d1[i]);
      mix3(lo, hi, sat(big * 0.22 + mid * 0.5 + (cl - 0.4) * 0.3 + 0.12), T0); if (st > 0) mix3(T0, pickC(P, (id * 23) % 1), st, T0);
      put(i, T0, 0.95 + (F.w[i] - 0.5) * 0.12 - (id > 0.8 && !st ? (1 - smooth(r, r + 0.14, C.d1[i])) * 0.25 : 0), mid * 0.01 + big * 0.004 + cl * 0.004 + st * 0.012 * Math.sqrt(sat(1 - (C.d1[i] / r) ** 2)), 0.96 - st * 0.12);
    };
  } },
  trail: { m: [3, 3], k: 0.9, make({ S, F, at, put }) {
    // Tekerlerin sıkıştırdığı parkur: pürüzsüz, v boyunca hafif izler, gömülü minik taşlar
    const lo = hex('#754a2c'), hi = hex('#a8764c'), P = pal('#a58e72', '#927a62'), C = cellField(S, 34, 34, 64, 0.95);
    return (x, y, i) => {
      const big = at(F.a, x, y), tr = at(F.a, x * 5, y), mid = at(F.m, x, y), id = C.id[i], r = 0.12 + (id - 0.88) * 1.4, st = id > 0.88 ? 1 - smooth(r * 0.7, r, C.d1[i]) : 0;
      mix3(lo, hi, sat(big * 0.18 + tr * 0.25 + mid * 0.4 + 0.08), T0); if (st > 0) mix3(T0, pickC(P, (id * 31) % 1), st * 0.8, T0);
      put(i, T0, 0.96 + (F.w[i] - 0.5) * 0.09, big * 0.005 + tr * 0.005 + mid * 0.005 + st * 0.004 + F.f[i] * 0.001, 0.88 - big * 0.08);
    };
  } },
  sand: { m: [4, 4], k: 0.9, make({ S, F, at, put }) {
    const lo = hex('#d2bb8c'), hi = hex('#f0e0b8'), C = cellField(S, 60, 60, 66, 0.9);
    return (x, y, i) => {
      const big = at(F.a, x, y), rip = Math.sin((y / S * 22 + x / S * 3 + (big - 0.5) * 3.2 + (at(F.b, x, y) - 0.5) * 2) * TAU) * 0.5 + 0.5, a = smooth(0.25, 0.7, at(F.b, x + 80, y)), sh = C.id[i] > 0.965 ? 1 - smooth(0.12, 0.2, C.d1[i]) : 0;
      mix3(lo, hi, sat(big * 0.6 + rip * 0.25 * a + 0.12), T0); if (sh > 0) mix3(T0, hex2.shell, sh * 0.7, T0); put(i, T0, 0.97 + (F.w[i] - 0.5) * 0.07, big * 0.02 + rip * 0.009 * a + sh * 0.004, 0.94);
    };
  } },
  rock: { m: [4, 4], k: 0.8, make({ S, F, at, put }) {
    // Kırık yüzeyler: her hücre rastgele eğimli bir düzlem
    const lo = hex('#7b7366'), hi = hex('#b8ae9d'), warm = hex('#b39a78'), lich = hex('#c9b26a'), q = S / 512, A = cellField(S, 7, 9, 81, 0.95), B = cellField(S, 19, 23, 82, 0.95), L = cellField(S, 30, 30, 83, 0.9);
    return (x, y, i) => {
      const wx = x + ((at(F.m, x, y) - 0.5) * 34 * q | 0), wy = y + ((at(F.m, x + 50, y + 90) - 0.5) * 34 * q | 0), n = ((wy & (S - 1)) * S) + (wx & (S - 1));
      const ia = A.id[n], ib = B.id[n], fa = A.lx[n] * Math.cos(ia * 40) + A.ly[n] * Math.sin(ia * 40), fb = B.lx[n] * Math.cos(ib * 40) + B.ly[n] * Math.sin(ib * 40), ea = A.d2[n] - A.d1[n], eb = B.d2[n] - B.d1[n];
      const big = at(F.a, x, y), cr = 1 - smooth(0.0, 0.07, ea), c2 = (1 - smooth(0, 0.07, eb)) * 0.5, li = L.id[i] > 0.86 ? (1 - smooth(0.18, 0.42, L.d1[i] + (at(F.m, x, y) - 0.5) * 0.5)) * smooth(0.45, 0.65, at(F.b, x, y)) : 0;
      mix3(lo, hi, sat(big * 0.55 + ia * 0.35 + (fb + 0.3) * 0.25 + fa * 0.2), T0); mix3(T0, warm, smooth(0.5, 0.9, at(F.b, x + 30, y + 60)) * 0.5, T0); mix3(T0, lich, li * 0.6, T0);
      put(i, T0, (1 + (F.f[i] - 0.5) * 0.16) * (1 - cr * 0.24) * (1 - c2 * 0.14), fa * 0.16 + fb * 0.045 + ia * 0.07 + big * 0.05 - cr * 0.018 - c2 * 0.012 + F.f[i] * 0.004, 0.88 + F.f[i] * 0.1);
    };
  } },
  gravel: { m: [1.5, 1.5], k: 0.85, make({ S, F, at, put }) {
    const P = pal('#beb29d', '#95897a', '#d0c4ae', '#a89680', '#85796b', '#b3a48c'), gap = hex('#7a6a54'), A = cellField(S, 24, 24, 91, 0.95), B = cellField(S, 52, 52, 92, 0.95);
    return (x, y, i) => {
      const ea = A.d2[i] - A.d1[i], big = A.id[i] > 0.4, e = big ? ea : B.d2[i] - B.d1[i], id = big ? A.id[i] : B.id[i], st = smooth(0.03, 0.2, e);
      const h = big ? 0.013 * Math.sqrt(sat(ea * 1.3)) : 0.006 * Math.sqrt(sat(e * 1.3)); mix3(gap, pickC(P, (id * 13) % 1), st, T0);
      put(i, T0, (0.96 + (F.f[i] - 0.5) * 0.14) * (0.7 + 0.3 * smooth(0, 0.45, e)), h + at(F.a, x, y) * 0.006, 0.9);
    };
  } },
  bark: { m: [1, 1], k: 0.7, make({ S, F, at, put }) {
    // Kızılçam kabuğu: dikey uzun plakalar, aralarında derin çatlak
    const lo = hex('#35281f'), hi = hex('#8b6e56'), red = hex('#9a6b4e'), A = cellField(S, 9, 3, 51, 0.9, 0.5), q = S / 512;
    return (x, y, i) => {
      const wx = x + ((at(F.a, x * 2, y) - 0.5) * 46 * q | 0) + ((at(F.m, x, y) - 0.5) * 12 * q | 0), wy = y + ((at(F.m, x, y >> 1) - 0.5) * 40 * q | 0), n = ((wy & (S - 1)) * S) + (wx & (S - 1)), e = A.d2[n] - A.d1[n], pl = smooth(0.02, 0.3, e);
      const g = at(F.a, x * 6, y), sc = at(F.m, x * 2, y), id = A.id[n]; mix3(hi, red, id, T0); mix3(lo, T0, sat(pl * 0.75 + (g - 0.5) * 0.5 + 0.12), T0);
      put(i, T0, 0.92 + (sc - 0.5) * 0.25 + (id - 0.5) * 0.15, pl * 0.014 + g * 0.006 + sc * 0.002 + id * 0.004, 0.95);
    };
  } },
  cinar: { m: [1.7, 2.1], k: 0.7, make({ S, F, at, put }) { // çınar: gri eski kabuk pul pul dökülür; altından önce bej, sonra krem taze kabuk çıkar
    const old = hex('#877d70'), worn = hex('#9d9382'), tan = hex('#b6a98d'), olive = hex('#a5a389'), pale = hex('#d2c8b0'), A = noiseField(S, 5, 4, 41), B = noiseField(S, 7, 3, 42);
    return (x, y, i) => {
      const f = F.f[i] - 0.5, m = at(F.m, x, y) - 0.5, a = A[i] + m * 0.07 - 0.53, b = B[i] + m * 0.06 - 0.47, big = at(F.b, x + 40, y + 90), top = a > 0, mid = !top && b > 0, d = top ? a : Math.min(-a, Math.abs(b)); // d: en yakın pul kenarına uzaklık
      const line = 1 - smooth(0.004, top ? 0.03 : 0.045, d), crack = top ? 1 - smooth(0, 0.05, Math.abs(at(F.m, x * 2, y + 60) - 0.5)) : 0;
      top ? mix3(old, worn, sat(big * 1.5 - 0.3 + f * 0.5), T0) : mid ? mix3(tan, olive, smooth(0.35, 0.7, big), T0) : mix3(pale, tan, smooth(0.45, 0.95, big) * 0.5, T0);
      put(i, T0, 1 + f * (top ? 0.16 : 0.06) + m * 0.08 - line * (top ? 0.05 : 0.2) - crack * 0.13, (top ? 0.008 + Math.min(d, 0.05) * 0.03 - crack * 0.002 : mid ? 0.0035 : 0) + f * 0.0008, 0.92);
    };
  } },
  fabric: { m: [0.3, 0.3], k: 0.35, make({ S, F, at, put }) {
    const N = 24; return (x, y, i) => { const a = Math.sin(x / S * N * TAU), b = Math.sin(y / S * N * TAU), o = ((x / S * N * 2 | 0) + (y / S * N * 2 | 0)) & 1, h = o ? Math.abs(a) : Math.abs(b), big = at(F.a, x, y); put(i, hex2.white, 0.93 + h * 0.05 + (big - 0.5) * 0.015, h * 0.0004, 0.9); };
  } },
  grass: { m: [3, 3], k: 0.55, make(c) { return grassRecipe(c); } },
};
const hex2 = { pebble: hex('#a5a19a'), steel: hex('#8b8d8f'), shell: hex('#fbf6ea'), white: [1, 1, 1] };

/** Kuru Ege otu: toprağın üstüne binlerce kısa sap çizilir, üstteki sap alttakini örter. */
function grassRecipe({ S, F, at, put }) {
  const P = pal('#b3a35c', '#c9b572', '#98a04c', '#76893c', '#a59c4e', '#849446', '#d2c284', '#647a35'), soil = hex('#7d6a3e'), under = hex('#6e7238'), R = rng(77), q = S / 512;
  const layer = new Float32Array(S * S), idx = new Uint8Array(S * S), shade = new Float32Array(S * S), M = S - 1, count = 11500;
  for (let n = 0; n < count; n++) {
    let x = R() * S, y = R() * S; const dense = at(F.a, x | 0, y | 0); if (R() > 0.35 + dense) continue;
    const a = R() * TAU, len = R.range(9, 26) * q, bend = R.range(-0.05, 0.05) / q, top = n / count, ci = (R() * P.length) | 0, w = R() < 0.35 ? 2 : 1; let dx = Math.cos(a), dy = Math.sin(a);
    for (let s = 0; s < len; s++) {
      const t = s / len, h = top * 0.7 + Math.sin(t * 2.4) * 0.3; x += dx; y += dy; const ndx = dx - dy * bend; dy += dx * bend; dx = ndx;
      for (let k = 0; k < (t > 0.7 ? 1 : w); k++) { const i = ((y | 0) & M) * S + (((x | 0) + k) & M); if (h > layer[i]) { layer[i] = h; idx[i] = ci + 1; shade[i] = 0.72 + t * 0.34; } }
    }
  }
  return (x, y, i) => {
    if (!idx[i]) { put(i, mix3(soil, under, smooth(0.35, 0.7, at(F.a, x, y)), T0), 0.72 + F.f[i] * 0.22, at(F.m, x, y) * 0.006, 0.97); return; }
    put(i, P[idx[i] - 1], shade[i] * (0.8 + layer[i] * 0.28), 0.008 + layer[i] * 0.02, 0.9);
  };
}

// ---------------------------------------------------------------- üretim
/** Dokuların hedef ortalama renkleri. */
const AVERAGE = { plaster: '#f4eee1', stoneWall: '#cbb594', cobble: '#a59b8a', asphalt: '#686764', concrete: '#bcb6aa', marble: '#e2dbcd', roofTile: '#b8603a', wood: '#7a5539', plank: '#a87e55', dirt: '#987859', trail: '#8d6a4b', sand: '#e0cda0', rock: '#9f9585', gravel: '#a89c88', bark: '#6d5340', cinar: '#aaa08b', grass: '#8b8750' };
/** Basamak dokusunun v bantları (kireç taşı, Sarımsak taşı, çakıl dolgulu): alın [dip, tepe], basamak üstü [ön, arka]. */
export const STEP = [{ riser: [0, 0.125], tread: [0.125, 0.375] }, { riser: [0.375, 0.5], tread: [0.5, 0.75] }, { riser: [0, 0.125], tread: [0.75, 1] }];
/** → { size, metres:[u,v], albedo, normal }. albedo.a normalize yükseklik taşır (arazi karışımı); `aux` tariflerinde özel maske. */
export function makeTexture(name, S) {
  const r = RECIPES[name], N = S * S, M = S - 1, col = new Uint8Array(N * 4), nrm = new Uint8Array(N * 4), H = new Float32Array(N), F = fields(S), aux = r.aux ? new Uint8Array(N) : null;
  const at = (f, x, y) => f[(y & M) * S + (x & M)];
  const put = (i, c, l, h, ro) => { const k = i * 4; l *= 255; let v = c[0] * l; col[k] = v > 255 ? 255 : v; v = c[1] * l; col[k + 1] = v > 255 ? 255 : v; v = c[2] * l; col[k + 2] = v > 255 ? 255 : v; H[i] = h; nrm[k + 3] = ro > 1 ? 255 : ro * 255; };
  const px = r.make({ S, F, at, put, aux }); for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) px(x, y, i);
  if (AVERAGE[name]) { // ortalama rengi hedefe oturt: köşe rengiyle çarpım öngörülebilir kalsın
    const t = hex(AVERAGE[name]); for (let k = 0; k < 3; k++) { let a = 0; for (let i = k; i < N * 4; i += 4) a += col[i]; const g = t[k] * 255 * N / a; for (let i = k; i < N * 4; i += 4) { const v = col[i] * g; col[i] = v > 255 ? 255 : v; } }
  }
  let lo = 1e9, hi = -1e9; for (let i = 0; i < N; i++) { if (H[i] < lo) lo = H[i]; if (H[i] > hi) hi = H[i]; }
  const sx = r.k * S / (2 * r.m[0]), sy = r.k * S / (2 * r.m[1]), inv = 255 / (hi - lo || 1);
  for (let y = 0, i = 0; y < S; y++) {
    const u = ((y + 1) & M) * S, d = ((y - 1) & M) * S;
    for (let x = 0; x < S; x++, i++) { const nx = (H[y * S + ((x - 1) & M)] - H[y * S + ((x + 1) & M)]) * sx, ny = (H[d + x] - H[u + x]) * sy, l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1), k = i * 4; nrm[k] = nx * l + 127.5; nrm[k + 1] = ny * l + 127.5; nrm[k + 2] = l + 127.5; col[k + 3] = aux ? aux[i] : (H[i] - lo) * inv; }
  }
  return { size: S, metres: r.m, albedo: col, normal: nrm };
}

/** Yaprak kartı: alt ortadan çıkan dallar üstünde yapraklar. Renk beyaza yakın gri tonlar; tonu köşe rengi verir. */
export function makeLeafCard(S) {
  const N = S * S, col = new Uint8Array(N * 4), nrm = new Uint8Array(N * 4), R = rng(404);
  for (let i = 0; i < N; i++) { col[i * 4] = 178; col[i * 4 + 1] = 192; col[i * 4 + 2] = 160; col[i * 4 + 3] = 0; nrm[i * 4] = nrm[i * 4 + 1] = 128; nrm[i * 4 + 2] = 255; nrm[i * 4 + 3] = 190; }
  const dot = (x, y, l, a, nx, ny, g) => { x |= 0; y |= 0; if (x < 1 || y < 1 || x >= S - 1 || y >= S - 1) return; const k = (y * S + x) * 4; col[k] = Math.min(255, l * (g ? 0.93 : 0.8)); col[k + 1] = Math.min(255, l * (g ? 1 : 0.72)); col[k + 2] = Math.min(255, l * (g ? 0.82 : 0.6)); col[k + 3] = Math.max(col[k + 3], a); nrm[k] = 128 + nx * 110; nrm[k + 1] = 128 + ny * 110; nrm[k + 2] = 220; };
  const leaf = (x, y, a, len, wid, l) => {
    const c = Math.cos(a), s = Math.sin(a), tilt = R.range(-0.5, 0.5);
    for (let t = 0; t < len; t += 0.5) { const f = t / len, w = wid * Math.sin(Math.PI * Math.pow(f, 0.8)) ; for (let q = -w; q <= w; q += 0.5) { const m = Math.abs(q) < 0.7 ? 1.12 : q > 0 ? 1 : 0.88; dot(x + c * t - s * q, y + s * t + c * q, l * m * (0.86 + f * 0.2), 255, -s * (q / wid) * 0.7 + c * tilt, c * (q / wid) * 0.7 + s * tilt, true); } }
  };
  // Dallar ortadan dışa yayılır; yapraklar dıştan içe değil arkadan öne çizilir, üsttekiler daha aydınlıktır.
  const u = S / 512, c0 = S * 0.5, list = [];
  for (let b = 0; b < 15; b++) {
    let a = b / 15 * TAU + R.range(-0.2, 0.2), x = c0, y = c0; const len = S * R.range(0.3, 0.43), curve = R.range(-1, 1) / len;
    for (let t = 0; t < len; t++) {
      x += Math.cos(a); y += Math.sin(a); a += curve; const w = 2.4 * u * (1 - t / len) + 0.5; for (let q = -w; q <= w; q += 0.7) dot(x - Math.sin(a) * q, y + Math.cos(a) * q, 120, 255, 0, 0, false);
      if (R() < 0.075 / u) list.push([x, y, a + (R() < 0.5 ? 1 : -1) * R.range(0.4, 1.3)]);
    }
    list.push([x, y, a]);
  }
  for (let n = 0; n < 130; n++) { const a = R() * TAU, r = Math.sqrt(R()) * S * 0.36; list.push([c0 + Math.cos(a) * r, c0 + Math.sin(a) * r, a + R.range(-0.9, 0.9)]); }
  for (let i = list.length - 1; i > 0; i--) { const j = R.int(0, i), t = list[i]; list[i] = list[j]; list[j] = t; }
  list.forEach(([x, y, a], i) => leaf(x, y, a, R.range(30, 52) * u, R.range(7.5, 12) * u, 150 + 85 * i / list.length + R.range(-14, 14)));
  return { size: S, albedo: col, normal: nrm };
}

/** Dünya ölçeğinde ton değişimi ve bulutlar için 4 kanallı yumuşak gürültü. */
export function makeMacro(S = 256) {
  const f = [noiseField(S, 4, 6, 201), noiseField(S, 9, 5, 202), noiseField(S, 3, 6, 203), noiseField(S, 32, 3, 204)], d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = f[k][i] * 255; return { size: S, data: d };
}
/** Dalga normalleri: tam sayı dalga vektörlü sinüslerin toplamı, kusursuz döşenir. B kanalı yükseklik (köpük için). */
export function makeWater(S = 256) {
  const R = rng(55), W = [], d = new Uint8Array(S * S * 4), H = new Float32Array(S * S);
  for (let i = 0; i < 26; i++) { const k = R.range(2, 13), a = R.range(-1.1, 1.1) + Math.PI / 2, kx = Math.round(Math.cos(a) * k), ky = Math.round(Math.sin(a) * k) || 1; W.push([kx, ky, R() * TAU, 1 / Math.pow(Math.hypot(kx, ky), 1.15)]); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let h = 0; for (const w of W) { const s = Math.sin((x * w[0] + y * w[1]) / S * TAU + w[2]); h += (1 - Math.sqrt(s * s + 0.05)) * w[3] * 0.4 + s * w[3] * 0.6; } H[y * S + x] = h; }
  let lo = 1e9, hi = -1e9; for (const h of H) { lo = Math.min(lo, h); hi = Math.max(hi, h); }
  const M = S - 1; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const nx = (H[y * S + ((x - 1) & M)] - H[y * S + ((x + 1) & M)]) * 9, ny = (H[((y - 1) & M) * S + x] - H[((y + 1) & M) * S + x]) * 9, l = 1 / Math.hypot(nx, ny, 1), k = (y * S + x) * 4; d[k] = 127.5 + nx * l * 127; d[k + 1] = 127.5 + ny * l * 127; d[k + 2] = (H[y * S + x] - lo) / (hi - lo) * 255; d[k + 3] = 255; }
  return { size: S, data: d };
}
export const TEXTURE_NAMES = Object.keys(RECIPES);
