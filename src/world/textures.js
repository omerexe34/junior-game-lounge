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
 * c: { S, F, at(alan,x,y), at.n(x,y) → sıra, put(i, renk, parlaklık, yükseklik, pürüz) }
 */
const mix3 = (a, b, t, o) => { o[0] = a[0] + (b[0] - a[0]) * t; o[1] = a[1] + (b[1] - a[1]) * t; o[2] = a[2] + (b[2] - a[2]) * t; return o; };
const T0 = [0, 0, 0], T1 = [0, 0, 0];
const pickC = (P, id) => P[Math.min(P.length - 1, (id * P.length) | 0)];
/** Basamak dokusunun v bantları (metre, alttan üste): boyalı alın [dip, tepe], burun [ön kenar, oluk], taş basamak üstü ve çakıl dolgulu üst [ön, arka], taş alın [dip, tepe]. */
export const STEP = { boya: [0, 0.1625], burun: [0.1625, 0.2225], ust: [0.2225, 0.525], dolgu: [0.525, 0.8275], alin: [0.8275, 1] };
const RECIPES = {
  plaster: { m: [3, 3], k: 1, aux: true, make({ S, F, at, put, aux }) { // elle çekilmiş kireç sıva: mala izi ve ince kum. Kılcal çatlaklar alfa kanalında durur; malzeme onları yalnız dünyanın seyrek köşelerinde gösterir
    const lo = hex('#e3d8c6'), hi = hex('#faf5ea'), C = cellField(S, 4, 4, 21, 0.9), T = cellField(S, 7, 9, 22, 0.95), q = S / 512;
    return (x, y, i) => {
      const wx = x + ((at(F.m, x, y) - 0.5) * 46 * q | 0), wy = y + ((at(F.m, x + 77, y + 31) - 0.5) * 46 * q | 0), n = at.n(wx, wy), e = C.d2[n] - C.d1[n], mask = smooth(0.6, 0.8, at(F.b, x + 90, y + 11)), crack = (1 - smooth(0.004, 0.02, e)) * mask;
      const a = T.id[n] * TAU, trowel = Math.sin((T.lx[n] * Math.cos(a) + T.ly[n] * Math.sin(a)) * 9 + at(F.m, x, y) * 5) * 0.5 + 0.5, mid = at(F.b, x * 2, y * 2), fine = F.f[i];
      aux[i] = crack * 255; put(i, mix3(hi, lo, sat(0.12 + (mid - 0.5) * 0.45 + (trowel - 0.5) * 0.18 + (fine - 0.5) * 0.18), T0), 0.985 + (F.w[i] - 0.5) * 0.035, trowel * 0.0014 + T.id[n] * 0.001 + mid * 0.003 + fine * 0.0008, 0.9);
    };
  } },
  stoneWall: { m: [2.4, 2.4], k: 0.85, make({ S, F, at, put }) {
    // Yontma taş: sıraları eşit, boyları ayrı bloklar, ince ve içeri çekilmiş derz. Taştan taşa renk boz, sarı, pembe arasında kayar; yüzünde keski izi, iğne başı gözenek ve kir vardır, kenarı yer yer kopuktur
    const cool = hex('#bbb09d'), warm = hex('#cdb28d'), mortar = hex('#bdb19d'), R = rng(41), M = 2.4, rows = [], C = [0, 0, 0], q = S / 512; let y0 = 0;
    for (const h of [0.31, 0.27, 0.34, 0.26, 0.32, 0.28, 0.33, 0.29]) { const xs = [R.range(0, 0.3)]; for (;;) { const n = xs[xs.length - 1] + R.range(0.32, 0.68); if (n > xs[0] + M - 0.3) break; xs.push(n); } rows.push({ y0, y1: y0 + h, xs, b: xs.map(() => { const a = R() * Math.PI; return { hue: R(), tone: R.range(-1, 1), c: Math.cos(a) * 34, s: Math.sin(a) * 34, cut: R() ** 2, o: R.int(0, 400) }; }) }); y0 += h; }
    const rowOf = new Uint8Array(S * 2); for (let y = 0; y < S * 2; y++) { const v = (y / S * M) % M, r = rows.findIndex(o => v < o.y1); rowOf[y] = r < 0 ? 7 : r; }
    return (x, y, i) => {
      const n1 = at(F.m, x * 2, y * 2) - 0.5, n2 = at(F.m, x * 2 + 60, y * 2 + 200) - 0.5, v = clamp(y * M / S + n1 * 0.009, 0, M - 1e-3), row = rows[rowOf[(v / M * S) | 0]]; let u = x * M / S + n2 * 0.009; if (u < row.xs[0]) u += M;
      let k = row.xs.length - 1; while (k > 0 && u < row.xs[k]) k--; const xe = k === row.xs.length - 1 ? row.xs[0] + M : row.xs[k + 1], B = row.b[k], dx = Math.min(u - row.xs[k], xe - u), up = row.y1 - v, dn = v - row.y0, dy = Math.min(up, dn);
      const chip = smooth(0.6, 0.86, at(F.m, x * 3 + B.o, y * 3)) * 0.016, r = 0.014, e = (dx < r && dy < r ? r - Math.hypot(r - dx, r - dy) : Math.min(dx, dy)) - 0.0035 - chip, st = smooth(0, 0.007, e), w = F.w[i] - 0.5, f = F.f[i] - 0.5;
      if (st < 0.02) { put(i, mortar, (dn < up ? 0.66 : 0.82) + f * 0.14 + w * 0.06, 0.001 + F.f[i] * 0.002, 0.95); return; } // üst taşın gölgesi derzin üst yarısına düşer
      const big = at(F.a, x + B.o, y * 2 + B.o) - 0.5, mid = at(F.m, x + B.o, y + B.o) - 0.5, soot = smooth(0.52, 0.86, at(F.b, x + 31, y + 7)), run = at(F.a, x * 7 + B.o, y) - 0.5, p = u * B.c + v * B.s + mid * 1.6, cut = Math.abs(p - Math.floor(p) - 0.5) * 2, pore = F.w[i] > 0.955 - big * 0.06 ? 1 : 0;
      mix3(cool, warm, sat(B.hue * 0.72 + big * 0.5 + 0.13 - soot * 0.3), C); mix3(mortar, C, st, C); const rim = 1 - smooth(0, 0.028, e);
      put(i, C, (0.95 + B.tone * 0.085 + big * 0.13 + mid * 0.07 + run * 0.09 + f * 0.09 + w * 0.07 - soot * 0.09 - pore * 0.13 + (cut - 0.5) * 0.05 * B.cut) * (1 - rim * (dn < up ? 0.17 : 0.05)), 0.011 * smooth(0, 0.012, e) + 0.004 * smooth(0.006, 0.05, e) + mid * 0.004 + (cut - 0.5) * 0.0016 * (0.3 + B.cut) - pore * 0.0022 + f * 0.0016 + B.tone * 0.0012, 0.92);
    };
  } },
  cobble: { m: [2, 2], k: 0.62, make({ S, F, at, put }) {
    // Arnavut kaldırımı: 15-25 cm'lik yıpranmış taşlar, şaşırtmalı sıralar. Taştan taşa renk değişir ama parlaklık hemen hemen aynı kalır: zemin göze batmaz, sürücü öne çıkar
    const cool = hex('#aaa399'), warm = hex('#b3a48e'), gap = hex('#9d907c'), C = [0, 0, 0], R = rng(17), M = 2, N = 11, rows = [], rowOf = new Uint8Array(S * 2), hs = Array.from({ length: N }, () => R.range(0.9, 1.1)), hk = M / hs.reduce((a, b) => a + b, 0); let y0 = 0;
    for (const h of hs) { const w = []; let t = 0; while (t < M - 0.1) { const q = R.range(0.15, 0.25); w.push(q); t += q; } const k = M / t, off = R() * 0.1, xs = [off]; for (const q of w) xs.push(xs[xs.length - 1] + q * k); const col = new Uint8Array(S * 2); for (let x = 0, c = 0; x < S * 2; x++) { const u = off + (x + 0.5) * M / (S * 2); while (c < w.length - 1 && u > xs[c + 1]) c++; col[x] = c; } rows.push({ y0, y1: y0 += h * hk, xs, off, col, id: w.map(() => R()), dip: w.map(() => R()) }); }
    for (let y = 0; y < S * 2; y++) { const v = (y + 0.5) * M / (S * 2), r = rows.findIndex(o => v < o.y1); rowOf[y] = r < 0 ? N - 1 : r; }
    return (x, y, i) => {
      const n1 = at(F.m, x, y) - 0.5, n2 = at(F.m, x + 50, y + 90) - 0.5, v = (y * M / S + n1 * 0.016 + M) % M, r = rows[rowOf[Math.min(S * 2 - 1, v / M * S * 2 | 0)]]; let u = (x * M / S + n2 * 0.016 - r.off + 2 * M) % M; const k = r.col[Math.min(S * 2 - 1, u / M * S * 2 | 0)]; u += r.off;
      const id = r.id[k], dx = Math.min(u - r.xs[k], r.xs[k + 1] - u), dy = Math.min(v - r.y0, r.y1 - v), q = 0.026 + r.dip[k] * 0.026, e = (dx < q && dy < q ? q - Math.hypot(q - dx, q - dy) : Math.min(dx, dy)) - r.dip[k] * 0.003, st = smooth(0.001, 0.0105, e), dome = smooth(0, 0.055, e);
      const o = id * 400 | 0, big = at(F.a, x + o, y) - 0.5, cr = at(F.m, x * 3 + o, y * 3) - 0.5, w = F.w[i] - 0.5, pore = F.w[i] > 0.96 ? 1 : 0; mix3(cool, warm, sat((id * 5.7) % 1 + big * 0.4), C); mix3(gap, C, st, C);
      put(i, C, st < 0.5 ? 0.84 + cr * 0.2 + w * 0.16 : (0.98 + (id - 0.5) * 0.11 + big * 0.06 + cr * 0.13 + w * 0.09 - pore * 0.1) * (0.88 + 0.12 * dome), 0.011 * Math.sqrt(sat(dome)) * (0.75 + r.dip[k] * 0.4) + cr * 0.0016 + n1 * 0.002 - pore * 0.0012, 0.9);
    };
  } },
  step: { m: [2.4, 1], k: 0.8, make({ S, F, at, put }) {
    /**
     * Merdiven atlası; v ekseni bantlara bölünür (STEP): boyalı alın, basamak burnu, taş basamak üstü, çakıl dolgulu üst, taş alın. Renkler boz ve çok açıktır: rengi köşe verir
     * (town-dress.js), doku yalnız aşınmayı, tozu ve gölgeyi taşır; bu yüzden dokunun en bulanık hâli de açık kalır ve merdiven uzaktan kahverengi bir yamaca dönmez.
     * Zemin dokularının tersine karşıtlığı yüksektir ama yalnız enine: burun açık, basamağın arkası bir üst basamağın gölgesinde.
     */
    const M = 2.4, soil = hex('#b8a68b'), lime = hex('#efeae0'), warm = hex('#e6dccb'), chalk = hex('#f7f5f0'), stone = hex('#d9cfbd'), G = cellField(S, 26, 52, 131, 0.6, 0.5), C = [0, 0, 0], JOINT = { ust: [0.16, 0.98, 1.78], burun: [0.16, 0.98, 1.78], alin: [0.5, 1.24, 1.96] };
    const row = Array.from({ length: S }, (_, y) => { const v = (y + 0.5) / S, [name, [v0, v1]] = Object.entries(STEP).find(([, b]) => v < b[1]); return { name, t: (v - v0) / (v1 - v0), J: JOINT[name] || [] }; });
    return (x, y, i) => {
      const { name, t, J } = row[y], u = x * M / S, f = F.w[i] - 0.5, cr = at(F.m, x * 4 + 31, y * 4) - 0.5, big = at(F.a, x, y) - 0.5, mid = at(F.m, x, y) - 0.5; let dj = 9; for (let q = 0; q < J.length; q++) dj = Math.min(dj, Math.abs(u - J[q]), M - Math.abs(u - J[q]));
      const joint = 1 - smooth(0.002, 0.0085, dj + mid * 0.003), pore = F.w[i] > 0.97 ? 1 : 0, grain = 0.985 + f * 0.06 + mid * 0.05 + cr * 0.07 - pore * 0.05;
      if (name === 'boya') { // t: 0 dip .. 1 tepe. Fırçayla çekilmiş kireç boya: tepede burnun gölgesi, dipte sıçrayan toz, yer yer kalkmış pullar ve aşağı süzülmüş iz
        const run = at(F.a, x * 5 + 40, y >> 3) - 0.5, off = smooth(0.72, 0.84, at(F.m, x * 3 + 90, y * 3)) * smooth(0.6, 0.2, Math.abs(t - 0.4)), dust = smooth(0.3, 0, t + mid * 0.16), shade = smooth(0.84, 0.97, t);
        mix3(chalk, soil, dust * 0.5, C); mix3(C, stone, off * 0.55, C); put(i, C, grain * (1 + run * 0.06) * (1 - dust * 0.14) * (1 - off * 0.05) * (1 - shade * 0.42), mid * 0.0014 - off * 0.0016 + cr * 0.0008, 0.8); return;
      }
      if (name === 'burun') { // t: 0 ön kenar .. 1 arkadaki oluk. Tekerin ve ayağın parlattığı kenar
        const chip = smooth(0.6, 0.82, at(F.m, x * 2, 13)) * smooth(0.36, 0, t), slot = smooth(0.84, 0.92, t); mix3(chalk, warm, sat(0.2 + big * 0.5), C); mix3(C, soil, slot * 0.4 + chip * 0.3, C);
        put(i, C, grain * (1 - chip * 0.16) * (1 - slot * 0.34) * (1 - joint * 0.2), 0.004 * smooth(0, 0.2, t) - chip * 0.003 - slot * 0.004, 0.62); return;
      }
      if (name === 'alin') { // taş alın: blok derzleri, tepede burnun gölgesi, dipte toz
        const dust = smooth(0.36, 0, t + mid * 0.14), shade = smooth(0.8, 0.96, t); mix3(lime, warm, sat(0.45 + big * 0.9), C); mix3(C, soil, 0.12 + dust * 0.5, C);
        put(i, C, grain * 0.93 * (1 - dust * 0.16) * (1 - shade * 0.42) * (1 - joint * 0.24), mid * 0.002 - joint * 0.003, 0.86); return;
      }
      // basamak üstü. t: 0 burnun dibi .. 1 üst basamağın dibi; arkada gölge ve süpürülmemiş toz
      const ao = smooth(0.3, 1, t + mid * 0.08), foot = smooth(0.8, 1, t); let l = grain * (0.985 - 0.2 * ao - 0.24 * foot); mix3(lime, warm, sat(0.4 + big), C);
      if (name === 'dolgu') { const e = G.d2[i] - G.d1[i], st = smooth(0, 0.26, e); mix3(C, G.id[i] > 0.5 ? lime : stone, 0.55, C); mix3(C, soil, 0.34 * (1 - st), C); l *= 0.86 + 0.14 * st; } else l *= 1 - joint * 0.2;
      mix3(C, soil, ao * 0.34, C); put(i, C, l, mid * 0.002 + big * 0.002 - joint * 0.003, 0.8 + mid * 0.12);
    };
  } },
  glaze: { m: [1.3, 1.3], k: 0.5, make({ S, F, at, put }) {
    /**
     * Sırlı karo: sekiz sıra, her sırada ayrı bir desen; sıranın boyu basamak yüksekliğidir (0,1625 m), her alın tek bir sıradan okur (town-dress.js). Kobalt, beyaz ve hardal tek renk
     * ekseninde durur (tex-set.js packLayer). Desenler ortasından bakışımlıdır, karodan karoya yalnız sırın tonu ve kenarın kırığı değişir.
     */
    const N = 8, white = hex('#f6f3ea'), blue = hex('#1f55ad'), sky = hex('#7fabd9'), sun = hex('#e9ab35'), grout = hex('#b9ad99'), R = rng(61), tone = Array.from({ length: N * N }, () => R.range(-1, 1)), C = [0, 0, 0], e = 1.3 * N / S, PI = Math.PI;
    const ink = d => 1 - smooth(-e, e, d), on = (c, d) => mix3(C, c, ink(d), C), oval = (x, y, a, p, q) => { const c = Math.cos(a), s = Math.sin(a), u = (x * c + y * s) / p, v = (y * c - x * s) / q; return (Math.hypot(u, v) - 1) * Math.min(p, q); };
    const base = c => { C[0] = c[0]; C[1] = c[1]; C[2] = c[2]; };
    const D = [
      (x, y, r, a) => { base(white); on(sky, r - 0.36 - 0.05 * Math.cos(8 * a)); on(white, r - 0.31); on(blue, r - 0.2 - 0.085 * Math.cos(8 * a)); on(sun, r - 0.085); const k = Math.hypot(0.5 - Math.abs(x), 0.5 - Math.abs(y)); on(blue, k - 0.19); on(white, k - 0.13); on(sun, k - 0.07); }, // çiçek
      (x, y) => { base(blue); on(white, y - 0.2 * Math.sin(2 * PI * x) - 0.1); on(sky, y - 0.2 * Math.sin(2 * PI * x) + 0.02); on(blue, y - 0.2 * Math.sin(2 * PI * x) + 0.1); on(sun, Math.hypot(x + 0.25, y - 0.33) - 0.07); on(white, Math.hypot(x - 0.25, y + 0.36) - 0.05); }, // dalga
      (x, y, r) => { const X = Math.abs(x), Y = Math.abs(y), a = Math.max(X, Y), b = (X + Y) / Math.SQRT2; base(white); on(blue, 0.62 - (X + Y)); on(white, 0.76 - (X + Y)); on(sun, Math.min(a, b) - 0.29); on(white, Math.min(a, b) - 0.225); on(blue, Math.min(a, b) - 0.18); on(white, r - 0.075); }, // sekiz köşeli yıldız
      (x, y) => { base(white); on(blue, Math.abs(y + 0.16 * Math.sin(2 * PI * x)) - 0.024); for (const [p, q, s] of [[-0.25, 0.27, 1], [0.25, -0.27, -1]]) { on(sun, oval(x - p, y - q, 0.5 * s, 0.155, 0.1)); on(blue, oval(x + p * 0.42, y - q * 0.98, -0.7 * s, 0.12, 0.05)); on(sky, oval(x - p * 1.72, y - q * 0.92, 0.9 * s, 0.1, 0.045)); } on(blue, 0.465 - Math.abs(y)); }, // limon dalı
      (x, y, r) => { base(blue); const X = Math.abs(x), Y = Math.abs(y), q = Math.min(Math.hypot(X - 0.22, Y), Math.hypot(X, Y - 0.22)); on(white, q - 0.2); on(sky, q - 0.13); on(sun, r - 0.105); on(white, Math.hypot(0.5 - X, 0.5 - Y) - 0.13); on(blue, Math.hypot(0.5 - X, 0.5 - Y) - 0.07); }, // yonca
      (x, y) => { const d = Math.abs(x) + Math.abs(y); base(white); on(blue, 0.5 - d - 0.045 + 0); on(white, 0.5 - d + 0.045); on(sky, d - 0.36); on(white, d - 0.27); on(blue, d - 0.2); on(sun, d - 0.09); on(sun, 0.88 - d); }, // baklava
      (x, y, r, a) => { base(blue); const k = Math.abs(((a / (2 * PI) * 12) % 1 + 1) % 1 - 0.5) * 2; on(sun, r - 0.2 - 0.2 * k); on(white, r - 0.18); on(sun, r - 0.145); on(white, 0.62 - Math.hypot(x, y)); on(blue, 0.665 - Math.hypot(x, y)); }, // güneş
      (x, y) => { base(white); for (const [cx, cy] of [[0, 0.5], [-0.5, 0], [0.5, 0], [0, -0.5]]) { const r = Math.hypot(x - cx, y - cy); if (y < cy - 0.001 - 0 && r > 0.52) continue; on(white, r - 0.5); on(blue, r - 0.46); on(white, r - 0.36); on(sky, r - 0.27); on(white, r - 0.17); on(sun, r - 0.09); } }, // pul
    ];
    const Q = S / N, P = new Float32Array(Q * S * 3); for (let y = 0; y < S; y++) for (let x = 0; x < Q; x++) { const a = (x + 0.5) / Q - 0.5, b = (y % Q + 0.5) / Q - 0.5; D[y / Q | 0](a, b, Math.hypot(a, b), Math.atan2(b, a)); P.set(C, (y * Q + x) * 3); } // sıranın deseni bir kez çizilir, sekiz karosu onu paylaşır
    return (x, y, i) => {
      const c = x / Q | 0, r = y / Q | 0, k = r * N + c, p = (y * Q + x % Q) * 3, edge = 0.5 - Math.max(Math.abs((x % Q + 0.5) / Q - 0.5), Math.abs((y % Q + 0.5) / Q - 0.5)), g = 1 - smooth(0.006, 0.03, edge), chip = smooth(0.7, 0.8, at(F.m, x * 3 + k * 40, y * 3)) * smooth(0.1, 0.02, edge), w = Math.max(g * 0.9, chip * 0.8);
      for (let q = 0; q < 3; q++) C[q] = P[p + q] + (grout[q] - P[p + q]) * w;
      put(i, C, (0.985 + tone[k] * 0.022 + (at(F.b, x, y) - 0.5) * 0.06 + (F.w[i] - 0.5) * 0.02) * (1 - g * 0.12), (1 - g) * 0.0016 - chip * 0.001 + tone[k] * 0.0002, 0.3);
    };
  } },
  slab: { m: [2.4, 2.4], k: 0.7, make({ S, F, at, put }) {
    // Döşeme levhası: 40 cm'lik sıralar, boyları ayrı, ayak ve tekerle düzleşmiş açık taş. Rengi köşe verir; levhadan levhaya ton az oynar, derz ince ve tozludur
    const lo = hex('#e4dbca'), hi = hex('#f3eee3'), gap = hex('#b7aa95'), M = 2.4, NR = 6, H = M / NR, R = rng(73), rows = [];
    for (let j = 0; j < NR; j++) { const w = []; let t = 0; while (t < M - 0.25) { const q = R.range(0.42, 0.86); w.push(q); t += q; } const k = M / t, xs = [R() * 0.5]; for (const q of w) xs.push(xs[xs.length - 1] + q * k); rows.push({ xs, b: w.map(() => ({ hue: R(), tone: R.range(-1, 1), o: R.int(0, 400), slope: R.range(-1, 1) })) }); }
    return (x, y, i) => {
      const n1 = at(F.m, x, y) - 0.5, n2 = at(F.m, x + 60, y + 90) - 0.5, v = (y * M / S + n1 * 0.006 + M) % M, r = Math.min(NR - 1, v / H | 0), row = rows[r]; let u = (x * M / S + n2 * 0.006 - row.xs[0] + 2 * M) % M + row.xs[0], k = 0; while (k < row.b.length - 1 && u > row.xs[k + 1]) k++;
      const B = row.b[k], dx = Math.min(u - row.xs[k], row.xs[k + 1] - u), dy = Math.min(v - r * H, (r + 1) * H - v), q = 0.02, chip = smooth(0.66, 0.9, at(F.m, x * 3 + B.o, y * 3)) * 0.007, e = (dx < q && dy < q ? q - Math.hypot(q - dx, q - dy) : Math.min(dx, dy)) - chip, st = smooth(0.0015, 0.0075, e), rim = 1 - smooth(0.004, 0.035, e);
      const big = at(F.a, x + B.o, y) - 0.5, cr = at(F.m, x * 3 + 31, y * 3) - 0.5, comb = at(F.a, x + B.o, y * 9) - 0.5, f = F.w[i] - 0.5, pore = F.w[i] > 0.97 ? 1 : 0; mix3(hi, lo, sat(0.42 + (B.hue - 0.5) * 0.7 + big * 0.6), T0); mix3(gap, T0, st, T0);
      put(i, T0, st < 0.5 ? 0.86 + cr * 0.12 : (0.985 + B.tone * 0.024 + big * 0.045 + cr * 0.06 + comb * 0.03 + f * 0.05 - pore * 0.07) * (1 - rim * 0.05), 0.006 * st + cr * 0.0012 + comb * 0.0008 + B.slope * 0.0014 * (u - row.xs[k]) - pore * 0.0012, 0.74);
    };
  } },
  brick: { m: [1.92, 1.92], k: 0.7, make({ S, F, at, put }) {
    // Balıksırtı tuğla: 24 x 12 cm, yarısı enine yarısı boyuna. Boz ve açık üretilir, rengi köşe verir: kiremit, mavi badana ya da gri taş olur
    const lo = hex('#d8ccbd'), hi = hex('#eae0d3'), gap = hex('#bdb09e'), N = 16, R = rng(29), id = new Float32Array(N * N), tn = new Float32Array(N * N); for (let k = 0; k < N * N; k++) { id[k] = R(); tn[k] = R.range(-1, 1); }
    return (x, y, i) => {
      const n1 = at(F.m, x, y) - 0.5, n2 = at(F.m, x + 60, y + 90) - 0.5, u = ((x + 0.5) / S * N + n1 * 0.07 + N) % N, v = ((y + 0.5) / S * N + n2 * 0.07 + N) % N, c = u | 0, r = v | 0, m = ((c - r) % 4 + 4) % 4, flat = m < 2, fu = u - c, fv = v - r;
      const a = flat ? m + fu : fu, b = flat ? fv : (m === 3 ? 0 : 1) + fv, L = flat ? 2 : 1, W = flat ? 1 : 2, k = flat ? r * N + ((c - m + N) % N) : ((r - (m === 3 ? 0 : 1) + N) % N) * N + c; // tuğlanın başladığı göz
      const dx = Math.min(a, L - a), dy = Math.min(b, W - b), q = 0.14, chip = smooth(0.64, 0.86, at(F.m, x * 3 + (id[k] * 300 | 0), y * 3)) * 0.05, e = (dx < q && dy < q ? q - Math.hypot(q - dx, q - dy) : Math.min(dx, dy)) - chip, st = smooth(0.008, 0.062, e), big = at(F.a, x + (id[k] * 200 | 0), y) - 0.5, cr = at(F.m, x * 4 + 31, y * 4) - 0.5, f = F.w[i] - 0.5;
      mix3(hi, lo, sat(id[k] * 0.9 + big * 0.5), T0); mix3(gap, T0, st, T0); put(i, T0, st < 0.5 ? 0.88 + cr * 0.12 : 0.97 + tn[k] * 0.026 + big * 0.05 + cr * 0.09 + f * 0.05, 0.006 * st + cr * 0.0014 + tn[k] * 0.0006, 0.86);
    };
  } },
  tugla: { m: [1.6, 1.6], k: 0.7, make({ S, F, at, put }) {
    // Kızıl kil parke: 20 x 10 cm, şaşırtmalı sıra. u tuğlanın boyu. Derzler ince, koyu toprak, yer yer yosun; yüzü yılların ayağından açılmış, kenarı koyu
    const lo = hex('#8c665b'), hi = hex('#a98277'), gap = hex('#54463c'), moss = hex('#5a5a40'), NX = 8, NY = 16, R = rng(61), id = new Float32Array(NX * NY), tn = new Float32Array(NX * NY); for (let k = 0; k < NX * NY; k++) { id[k] = R(); tn[k] = R.range(-1, 1); }
    return (x, y, i) => {
      const n1 = at(F.m, x, y) - 0.5, n2 = at(F.m, x + 60, y + 90) - 0.5, v = ((y + 0.5) / S * NY + n2 * 0.09 + NY) % NY, r = v | 0, u = ((x + 0.5) / S * NX + (r & 1) * 0.5 + n1 * 0.05 + NX) % NX, c = u | 0, k = r * NX + c;
      const dx = Math.min(u - c, 1 - u + c) * 2, dy = Math.min(v - r, 1 - v + r), chip = smooth(0.62, 0.86, at(F.m, x * 3 + (id[k] * 300 | 0), y * 3)) * 0.07, e = Math.min(dx, dy) - chip, st = smooth(0.012, 0.062, e), big = at(F.a, x, y) - 0.5, cr = at(F.m, x * 4 + 31, y * 4) - 0.5, f = F.w[i] - 0.5, g = smooth(0.5, 0.75, at(F.a, x + 90, y + 40)) * 0.7;
      mix3(lo, hi, sat(id[k] * 0.75 + big * 0.7 + 0.12), T0); mix3(gap, moss, g, T1); mix3(T1, T0, st, T0); put(i, T0, st < 0.5 ? 0.92 + cr * 0.14 : 0.94 + tn[k] * 0.035 + smooth(0.08, 0.3, e) * 0.05 + big * 0.06 + cr * 0.1 + f * 0.06, 0.007 * st + cr * 0.0016 + tn[k] * 0.0008, 0.87);
    };
  } },
  fan: { m: [2.4, 2.4], k: 0.6, make({ S, F, at, put }) {
    // Yelpaze parke: 9 cm'lik küp taşlar iç içe yaylarda; yelpazeler balık pulu gibi yarım yarım kayar. En dıştaki yay sırası bir ton açıktır, desen o çizgiden okunur
    const lo = hex('#d2c7b7'), hi = hex('#e6ddd0'), gap = hex('#c0b4a3'), M = 2.4, W = 1.2, H = 0.6, Q = 0.1, PI = Math.PI;
    return (x, y, i) => {
      const n1 = at(F.m, x, y) - 0.5, n2 = at(F.m, x + 60, y + 90) - 0.5, X = x * M / S + n1 * 0.012, Y = y * M / S + n2 * 0.012; let row = Math.ceil((Y - W / 2) / H), cx = 0, cy = 0; // alttaki sıranın yelpazesi önde durur, üsttekinin yalnız açılmış ucu görünür
      for (; ; row++) { const o = (row & 1) * W / 2; cx = Math.round((X - o) / W) * W + o; cy = row * H; if (Math.hypot(X - cx, Y - cy) <= W / 2 || cy > Y + W) break; }
      const key = ((row % 4 + 4) % 4) * 4 + ((Math.round(cx / (W / 2)) % 4 + 4) % 4), dx = X - cx, dy = Y - cy, r = Math.hypot(dx, dy), ring = Math.min(5, r / Q | 0), n = Math.max(3, Math.round(2 * PI * (ring + 0.5) * 0.92)), a = (Math.atan2(dx, dy) / (2 * PI) + 0.5) * n, s = Math.floor(a) % n, h = Math.sin((key * 57.3 + ring * 13.7 + s * 7.9) * 12.9898) * 43758.5453, id = h - Math.floor(h), fr = r / Q - ring, fa = a - Math.floor(a);
      const arc = 2 * PI * (ring + 0.5) / n, e = Math.min(Math.min(fr, 1 - fr), Math.min(fa, 1 - fa) * arc) + (id - 0.5) * 0.03, st = smooth(0.02, 0.11, e), big = at(F.a, x + (id * 300 | 0), y) - 0.5, cr = at(F.m, x * 3 + (id * 300 | 0), y * 3) - 0.5, f = F.w[i] - 0.5, rim = ring === 5 ? 1 : 0;
      mix3(hi, lo, sat(id * 0.7 + big * 0.4 + 0.15 - rim * 0.5), T0); mix3(gap, T0, st, T0); put(i, T0, st < 0.5 ? 0.9 + cr * 0.12 : 0.955 + (id - 0.5) * 0.06 + rim * 0.035 + big * 0.05 + cr * 0.08 + f * 0.05, 0.008 * Math.sqrt(smooth(0.02, 0.5, e)) + cr * 0.0014, 0.88);
    };
  } },
  asphalt: { m: [3, 3], k: 0.8, make({ S, F, at, put }) { // eskimiş yol: bitümün üstünde yüzü aşınmış mıcır taneleri, seyrek kılcal çatlak
    const tar = hex('#4c4c4c'), grit = hex('#7f7c77'), G = cellField(S, Math.min(170, S >> 1), Math.min(170, S >> 1), 5, 0.95), C = cellField(S, 3, 3, 9, 0.9), q = S / 512;
    return (x, y, i) => {
      const g = 1 - smooth(0.25, 0.62, G.d1[i]), id = G.id[i], m1 = at(F.m, x, y) - 0.5, n = at.n(x + (m1 * 60 * q | 0), y + ((at(F.m, x + 77, y + 31) - 0.5) * 60 * q | 0)), crack = (1 - smooth(0.003, 0.014, C.d2[n] - C.d1[n])) * smooth(0.66, 0.8, at(F.b, x, y + 40)), cr = at(F.m, x * 4 + 31, y * 4) - 0.5;
      put(i, mix3(tar, grit, sat(0.4 + (at(F.a, x, y) - 0.5) * 0.25 + m1 * 0.25 + cr * 0.3 + g * (id - 0.35) * 0.8), T0), (0.98 + (F.w[i] - 0.5) * 0.12) * (1 - crack * 0.3), g * (0.4 + id) * 0.0028 + cr * 0.001 - crack * 0.004, 0.92);
    };
  } },
  concrete: { m: [3, 3], k: 1, make({ S, F, at, put }) { // dökme beton: kalıp izi, su lekesi, iğne başı boşluk
    const lo = hex('#a39d92'), hi = hex('#c3beb3'), C = cellField(S, 3, 3, 33, 0.9), q = S / 512;
    return (x, y, i) => {
      const st = at(F.b, x * 2, y), m1 = at(F.m, x, y) - 0.5, cr = at(F.m, x * 4 + 31, y * 4) - 0.5, pore = F.w[i] > 0.985 ? 1 : 0, n = at.n(x + (m1 * 50 * q | 0), y + ((at(F.m, x + 77, y + 31) - 0.5) * 50 * q | 0)), crack = (1 - smooth(0.002, 0.01, C.d2[n] - C.d1[n])) * smooth(0.62, 0.8, at(F.b, x + 200, y + 40)), board = at(F.a, x + 13, y * 9) - 0.5;
      put(i, mix3(hi, lo, sat(0.34 + (st - 0.5) * 0.5 + m1 * 0.4 + cr * 0.3), T0), (1 + (F.w[i] - 0.5) * 0.07 + board * 0.05) * (1 - pore * 0.2) * (1 - crack * 0.3), st * 0.002 + board * 0.0016 + cr * 0.001 - pore * 0.002 - crack * 0.003, 0.9);
    };
  } },
  marble: { m: [2, 2], k: 1, make({ S, F, at, put }) { // söve, denizlik, bordür taşı: donuk açık taş, belirsiz damar, gözeneğe oturmuş toz, taranmış yüz
    const base = hex('#e6e1d6'), warm = hex('#cfc2ac'), vein = hex('#b7ada0'), q = S / 512;
    return (x, y, i) => {
      const wx = x + ((at(F.a, x, y) - 0.5) * 150 * q | 0), wy = y + ((at(F.b, x, y) - 0.5) * 150 * q | 0), r1 = 1 - Math.abs(at(F.a, wx, wy + x) * 2 - 1), v = smooth(0.8, 1, r1) * smooth(0.45, 0.7, at(F.b, x + 60, y + 20)), mid = at(F.m, x, y) - 0.5, f = F.f[i] - 0.5, w = F.w[i] - 0.5;
      const dust = smooth(0.5, 0.95, at(F.b, x * 2 + 9, y * 2)), pore = F.w[i] > 0.965 ? 1 : 0, comb = at(F.a, x + 13, y * 9) - 0.5; mix3(base, warm, sat(dust * 0.3 + mid * 0.45 + 0.16), T0); mix3(T0, vein, v * 0.4, T0);
      put(i, T0, 0.985 + f * 0.05 + w * 0.045 + comb * 0.05 + mid * 0.04 - pore * 0.1, mid * 0.0024 + comb * 0.0014 + f * 0.0008 - pore * 0.0016, 0.7);
    };
  } },
  roofTile: { m: [1.6, 1.6], k: 0.85, make({ S, F, at, put }) {
    // Alaturka kiremit: iç bükey yatak + dış bükey kapak, alt ucu alttakinin üstüne biner. v eğim yukarı.
    const P = pal('#b4745a', '#a86b54', '#bf8d70', '#a0695a', '#b97f62', '#aa7f6d', '#c29a7e'), moss = hex('#94917a'), soot = hex('#6b4a3c'), NC = 8, NR = 4, R = rng(5), jit = new Float32Array(NC * 2), ids = new Float32Array(NC * 2 * NR);
    for (let i = 0; i < jit.length; i++) jit[i] = (R() - 0.5) * 0.09; for (let i = 0; i < ids.length; i++) ids[i] = R();
    return (x, y, i) => {
      const u = x / S * NC, c = u | 0, t = u - c, cap = t < 0.58, s = cap ? (t / 0.58) * 2 - 1 : ((t - 0.58) / 0.42) * 2 - 1, col = c * 2 + (cap ? 0 : 1);
      let v = y / S * NR + jit[col] + (cap ? 0.5 : 0) + s * s * (cap ? -0.05 : 0.04) + (at(F.m, x, y) - 0.5) * 0.02; v = (v + NR) % NR; const r = v | 0, fv = v - r, id = ids[r * NC * 2 + col];
      const arc = cap ? Math.sqrt(1 - s * s * 0.96) * 0.05 : s * s * 0.012, big = at(F.a, x + (id * 200 | 0), y), lip = smooth(0, 0.05, fv);
      const under = cap ? 1 : 0.74 + 0.22 * (1 - s * s), ao = under * (0.72 + 0.28 * smooth(0, 0.14, 1 - fv)) * (cap ? 0.84 + 0.16 * smooth(1, 0.55, Math.abs(s)) : 1);
      const k = mix3(pickC(P, id), pickC(P, (id * 9.1) % 1), big * 0.5, T0); mix3(k, moss, smooth(0.68, 0.9, at(F.b, x, y)) * 0.4 * (cap ? 1 : 0.5), k); mix3(k, soot, smooth(0.7, 1, at(F.a, x + 99, y + 200)) * 0.3, k);
      put(i, k, ao * (0.97 + (at(F.m, x * 4 + 31, y * 4) - 0.5) * 0.16 + (F.w[i] - 0.5) * 0.1) * (0.92 + lip * 0.08), arc + 0.02 * (1 - fv) * lip + F.f[i] * 0.001, 0.8 + big * 0.15);
    };
  } },
  wood: { m: [1.2, 1.2], k: 1, make({ S, F, at, put }) {
    // Dikey tahtalar, damar v boyunca: güneşte bozarmış yüz, koyu kış halkaları, ince lif
    const lo = hex('#634e3c'), hi = hex('#8f7359'), grey = hex('#8d8272'), N = 8, R = rng(12), ids = Array.from({ length: N }, () => R()), K = cellField(S, 5, 3, 71, 0.9);
    return (x, y, i) => {
      const u = x / S * N, b = u | 0, t = u - b, id = ids[b], o = (id * 400) | 0, e = Math.min(t, 1 - t), kn = K.id[i] > 0.76 ? 1 - smooth(0.04, 0.3, K.d1[i]) : 0, gap = 1 - smooth(0.012, 0.05, e), q = Math.abs(t - 0.5 + (at(F.b, b * 61 + 9, y) - 0.5) * 0.7) * (5 + id * 5) + at(F.m, x, y >> 1 << 1) * 0.35 + kn * 1.6;
      const ring = smooth(0.35, 1, q - Math.floor(q)), lif = (at(F.w, x, (y >> 4) + o) + at(F.w, x + 7, (y + 5 >> 3) + o)) / 2 - 0.5, big = at(F.a, x * 3 + o, y) - 0.5, w = F.w[i] - 0.5;
      mix3(lo, hi, sat(0.5 + big * 0.5 + (id - 0.5) * 0.5 - ring * 0.35 - kn * 0.4), T0); put(i, mix3(T0, grey, smooth(0.3, 0.8, at(F.b, x + o, y)) * 0.55, T0), (1 + lif * 0.2 + w * 0.06 - ring * 0.1) * (1 - gap * 0.55), lif * 0.0012 - ring * 0.0007 - gap * 0.006, 0.9);
    };
  } },
  plank: { m: [2, 2], k: 1, make({ S, F, at, put }) {
    // Rampa kalası: 0.2 m tahtalar u boyunca uzanır, uçlarda vida. Tekerin geçtiği, yağmur görmüş ağaç: bozarmış yüz, kış halkaları, ince lif
    const lo = hex('#83705b'), hi = hex('#a99174'), grey = hex('#a39a8b'), N = 10, R = rng(31), ids = Array.from({ length: N }, () => R()), end = Array.from({ length: N }, () => R()), K = cellField(S, 4, 7, 72, 0.9);
    return (x, y, i) => {
      const v = y / S * N, b = v | 0, t = v - b, e = Math.min(t, 1 - t), u = (x / S + end[b]) % 1, half = u < 0.5 ? 0 : 1, id = (ids[b] + half * 0.37) % 1, o = (id * 400) | 0, ue = Math.min(u, 1 - u, Math.abs(u - 0.5)), kn = K.id[i] > 0.76 ? 1 - smooth(0.04, 0.26, K.d1[i]) : 0, w = F.w[i] - 0.5;
      const q = Math.abs(t - 0.5 + (at(F.b, x, b * 61 + half * 30 + 9) - 0.5) * 0.7) * (5 + id * 5) + at(F.m, x >> 1 << 1, y) * 0.35 + kn * 1.6, ring = smooth(0.35, 1, q - Math.floor(q)), lif = (at(F.w, (x >> 4) + o, y) + at(F.w, (x + 5 >> 3) + o, y + 7)) / 2 - 0.5, big = at(F.a, x + o, y * 3) - 0.5;
      const gap = 1 - Math.min(smooth(0.018, 0.06, e), smooth(0.0008, 0.0035, ue)), screw = 1 - smooth(0.006, 0.009, Math.hypot((ue - 0.022) * 2, (e - 0.25) * 0.2));
      mix3(lo, hi, sat(0.5 + big * 0.4 + (id - 0.5) * 0.4 - ring * 0.3 - kn * 0.35), T0); mix3(T0, grey, smooth(0.25, 0.8, at(F.b, x + o, y)) * 0.6, T0); if (screw > 0) mix3(T0, hex2.steel, screw * 0.6, T0);
      put(i, T0, (1 + lif * 0.15 + w * 0.06 - ring * 0.07 + (id - 0.5) * 0.05) * (1 - gap * 0.36), lif * 0.0014 - ring * 0.0008 - gap * 0.009 - screw * 0.001, 0.9);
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
    // Orman yeri: gevşek toprak, üstünde dökülmüş çam iğnesi, kırık dal ve ufak taş. İğneler kızıl kahveden samana kayar, öbek öbek birikir
    const soil = hex('#7a6853'), pale = hex('#a18d72'), rust = hex('#8c6a4e'), straw = hex('#ac946c'), stone = hex('#a29a8c'), q = S / 512, P = pebbles(S, 17, 63, 0.7, 0.24), G = pebbles(S, 58, 67, 0.72, 0.36);
    const L = litter(S, 5600, 62, (n, R) => { const x = R() * S, y = R() * S, twig = R() > 0.9965; if (!twig && at(F.b, x, y) * 0.7 + R() * 0.6 < 0.62) return null; return { x, y, a: R() * TAU, bend: R.range(-0.012, 0.012) / q, len: (twig ? R.range(24, 52) : R.range(9, 22)) * q, w: twig ? 0.9 * q : 0.2, tone: twig ? -1 : R() }; });
    return (x, y, i) => {
      const big = at(F.a, x, y), mid = at(F.m, x, y), cr = at(F.m, x * 4 + 31, y * 4) - 0.5, w = F.w[i] - 0.5, t = L.tone[i], h = L.top[i], st = P.st[i], gr = G.st[i], C = mix3(soil, pale, sat(big * 0.3 + mid * 0.5 + cr * 0.5 + 0.08), T0);
      if (st > 0) { mix3(C, stone, st * 0.8, C); put(i, C, (0.84 + P.id[i] * 0.2 + cr * 0.12 + w * 0.1) * P.rim[i], 0.004 + P.h[i] * 0.014, 0.9); return; }
      if (h > 0) { t < 0 ? put(i, hex2.twig, 0.95 + L.run[i] * 0.2 + w * 0.16, 0.01 + mid * 0.008, 0.95) : put(i, mix3(rust, straw, t, C), 0.84 + h * 0.18 + w * 0.12, 0.002 + h * 0.004 + mid * 0.008, 0.95); return; }
      mix3(C, stone, gr * 0.45, C); put(i, C, (0.93 + cr * 0.2 + w * 0.12 + gr * (G.id[i] - 0.5) * 0.16) * P.rim[i] * G.rim[i], mid * 0.01 + big * 0.004 + cr * 0.005 + G.h[i] * 0.003, 0.96);
    };
  } },
  trail: { m: [4, 8], k: 1, make({ S, F, at, put }) {
    // Biçilmiş parkur. u hattın enidir (0: binilen çizgi, ±2 m), v boyu (8 m: iz uzun salınır; sürücü yere yatık baktığından boydaki seyreklik görünmez): ortası lastiklerin cilaladığı sıkı kil, üstünde üst üste binmiş diş izleri; kenara doğru savrulan toz, taş kırığı ve iğne
    const clay = hex('#a98f74'), pale = hex('#c9b294'), damp = hex('#86705a'), stone = hex('#b7ae9f'), rust = hex('#8f6f52'), q = S / 512, P = pebbles(S, 22, 64, 0.62, 0.26, 44), G = pebbles(S, 84, 65, 0.42, 0.36, 128), N = S / 4, side = x => { const u = x / N; return u > 2 ? u - 4 : u; };
    const L = litter(S, 1500, 66, (n, R) => { const u = R.range(-2, 2); if (R() > smooth(0.75, 1.9, Math.abs(u))) return null; return { x: (u * N + S) % S, y: R() * S, a: R() * TAU, bend: R.range(-0.012, 0.012) / q, len: R.range(9, 20) * q, w: 0.2, tone: R() }; });
    // Lastik izleri: [yer (m), salınım (m), boydaki tur, evre, derinlik]. Hepsi döşemenin boyunda kapanır
    const RUT = [[-0.04, 0.08, 1, 0.4, 0.9], [0.13, 0.1, 1, 2.6, 0.9], [-0.23, 0.11, 1, 4.4, 0.8], [0.34, 0.12, 1, 5.5, 0.7], [-0.45, 0.1, 2, 1.5, 0.55], [0.58, 0.11, 1, 0.9, 0.5], [-0.72, 0.13, 1, 3.2, 0.4], [0.98, 0.13, 1, 2.1, 0.24]], W = 0.044, row = RUT.map(() => new Float32Array(S));
    RUT.forEach(([c, a, k, f], i) => { for (let y = 0; y < S; y++) { const t = y / S * TAU; row[i][y] = c + a * Math.sin(t * k + f) + a * 0.35 * Math.sin(t * (k + 1) + f * 2.3); } });
    return (x, y, i) => {
      const u = side(x), r = Math.abs(u), big = at(F.a, x, y * 2) - 0.5, mid = at(F.m, x, y * 2) - 0.5, cr = at(F.m, x * 4 + 31, y * 8) - 0.5, w = F.w[i] - 0.5, loose = smooth(0.62, 1.35, r + mid * 0.7), C = mix3(clay, pale, sat(0.62 + big * 0.35 + mid * 0.3 - loose * 0.4), T0);
      mix3(C, damp, smooth(0.12, 0.42, at(F.b, x + 70, y * 2 + 20) - 0.5) * 0.28 * (1 - loose), C); let l = 1, h = big * 0.012 + mid * 0.004 + (cr * 0.007 + w * 0.0012) * (0.25 + loose);
      for (let k = 0; k < RUT.length; k++) { // iz: basılmış tabanda üç sıra takoz (yanlar iri, orta yarım adım kayık); kenarında belli belirsiz kabaran toprak
        const d = (u - row[k][y]) / W, e = Math.abs(d); if (e > 1.9) continue; const deep = RUT[k][4] * (0.3 + 1.1 * smooth(0.25, 0.75, at(F.b, k * 57 + 5, y * 2))), inn = 1 - smooth(0.85, 1.1, e), mid3 = e < 0.36, n = (y / S * 64 + (mid3 ? 0.5 : 0)) % 1, knob = smooth(0.08, 0.2, n) * (1 - smooth(0.58, 0.7, n)) * (mid3 ? smooth(0.36, 0.26, e) : smooth(0.4, 0.5, e));
        l *= 1 - inn * deep * (0.07 + 0.2 * knob); l *= 1 + (1 - inn) * smooth(1.9, 1.2, e) * deep * 0.035; h -= inn * deep * (0.004 + knob * 0.0075); h += (1 - inn) * smooth(1.9, 1.2, e) * deep * 0.002;
      }
      const st = P.st[i] * loose, gr = G.st[i] * sat(loose * 1.3 + 0.06); if (st > 0) mix3(C, stone, st * 0.75, C); else if (gr > 0) mix3(C, stone, gr * 0.5, C); else if (L.top[i] > 0) mix3(C, rust, 0.7, C);
      put(i, C, l * (1 + cr * (0.05 + 0.16 * loose) + w * (0.05 + 0.1 * loose) + st * (P.id[i] - 0.5) * 0.16 + gr * (G.id[i] - 0.5) * 0.2) * lerp(1, P.rim[i] * G.rim[i], loose), h + P.h[i] * st * 0.011 + G.h[i] * gr * 0.003, 0.92);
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
    // Kırık kaya: her hücre rastgele eğimli bir düzlem; kırık yüzler taneli, araları yer yer çatlak. Üstünde kireç rengi ve kuru yosun lekesi
    const lo = hex('#7d766b'), hi = hex('#b5ada0'), warm = hex('#ac9a80'), lich = hex('#a8a78d'), q = S / 512, A = cellField(S, 6, 9, 81, 0.95), B = cellField(S, 17, 25, 82, 0.95);
    return (x, y, i) => {
      const m1 = at(F.m, x, y) - 0.5, m2 = at(F.m, x + 50, y + 90) - 0.5, n = at.n(x + (m1 * 40 * q | 0), y + (m2 * 26 * q | 0)), ia = A.id[n], ib = B.id[n], fa = A.lx[n] * Math.cos(ia * 40) + A.ly[n] * Math.sin(ia * 40), fb = B.lx[n] * Math.cos(ib * 40) + B.ly[n] * Math.sin(ib * 40), ea = A.d2[n] - A.d1[n], eb = B.d2[n] - B.d1[n];
      const big = at(F.a, x, y), f = F.f[i] - 0.5, w = F.w[i] - 0.5, open = smooth(0.42, 0.72, at(F.b, x + 12, y + 70)), cr = (1 - smooth(0, 0.05, ea)) * (0.25 + 0.75 * open), c2 = (1 - smooth(0, 0.06, eb)) * open * 0.5, bed = at(F.a, x + 7, y * 6) - 0.5, li = smooth(0.6, 0.8, at(F.b, x * 2 + 5, y * 2) + f * 0.3) * smooth(0.4, 0.7, big);
      mix3(lo, hi, sat(big * 0.5 + ia * 0.3 + fb * 0.22 + fa * 0.2 + bed * 0.35 + 0.02), T0); mix3(T0, warm, smooth(0.45, 0.9, at(F.b, x + 30, y + 60)) * 0.55, T0); mix3(T0, lich, li * 0.5, T0);
      put(i, T0, (0.98 + f * 0.17 + w * 0.13 + m1 * 0.1) * (1 - cr * 0.2) * (1 - c2 * 0.14), fa * 0.15 + fb * 0.045 + ia * 0.07 + big * 0.05 + bed * 0.03 - cr * 0.02 - c2 * 0.01 + f * 0.007 + w * 0.0015, 0.92);
    };
  } },
  gravel: { m: [2, 2], k: 0.6, make({ S, F, at, put }) {
    // Sıkışmış mıcır: ince taneli yatak, içine oturmuş 2-3 cm'lik taneler ve seyrek 5-7 cm'lik çakıllar. Yer bozularak okunur ki taşlar yuvarlak pul gibi durmasın
    const P = pal('#b9ae99', '#aea390', '#c1b6a1', '#b2a691', '#aa9f8d', '#bcb19b'), bed = hex('#a99d87'), A = cellField(S, 20, 20, 91, 0.9), B = cellField(S, 50, 50, 92, 0.95), q = S / 512, M = S - 1;
    return (x, y, i) => {
      const a = at(F.m, x * 2, y * 2) - 0.5, b = at(F.m, x * 2 + 90, y * 2 + 40) - 0.5, n = ((y + b * 20 * q & M) * S) + (x + a * 20 * q & M), k = ((y + b * 8 * q & M) * S) + (x + a * 8 * q & M), big = at(F.a, x, y);
      const r = 0.2 + A.id[n] * 0.24, iri = A.id[n] > 0.5 && A.d1[n] < r, e = iri ? (r - A.d1[n]) / r : sat((B.d2[k] - B.d1[k]) * 1.5) * (B.id[k] > 0.3 ? 1 : 0.3), id = iri ? A.id[n] : B.id[k], st = smooth(0, iri ? 0.22 : 0.5, e);
      mix3(bed, pickC(P, (id * 13) % 1), st * (iri ? 1 : 0.7), T0);
      put(i, T0, (0.98 + (F.f[i] - 0.5) * 0.06 + (big - 0.5) * 0.07) * ((iri ? 0.9 : 0.93) + (iri ? 0.12 : 0.07) * smooth(0, 0.6, e)), (iri ? 0.013 : 0.004) * Math.sqrt(sat(e * 1.4)) + big * 0.006, 0.9);
    };
  } },
  bark: { m: [1, 1], k: 0.75, make({ S, F, at, put }) {
    // Kızılçam kabuğu: boyuna uzun, pul pul plakalar; yüzü boz, yarıkların içi kızıl kahve
    const deep = hex('#3b2d25'), rust = hex('#7f5a45'), grey = hex('#8a7a6b'), A = cellField(S, 8, 3, 51, 0.9, 0.5), B = cellField(S, 21, 8, 52, 0.9, 0.5), q = S / 512;
    return (x, y, i) => {
      const m1 = at(F.m, x, y) - 0.5, n = at.n(x + ((at(F.a, x * 2, y) - 0.5) * 50 * q + m1 * 16 * q | 0), y + (m1 * 44 * q | 0)), e = A.d2[n] - A.d1[n], pl = smooth(0.03, 0.24, e), flake = smooth(0, 0.16, B.d2[n] - B.d1[n]), g = at(F.a, x * 7, y) - 0.5, f = F.f[i] - 0.5, w = F.w[i] - 0.5, id = A.id[n], ib = B.id[n];
      mix3(rust, grey, sat(pl * 0.75 + (ib - 0.5) * 0.5 + g * 0.5 + 0.05), T0); mix3(deep, T0, sat(pl * 0.8 + 0.12 + g * 0.35), T0);
      put(i, T0, (0.95 + (id - 0.5) * 0.12 + (ib - 0.5) * 0.12 + f * 0.14 + w * 0.12) * (0.86 + flake * 0.14), pl * 0.015 + flake * 0.003 * pl + g * 0.005 + ib * 0.003 + f * 0.001, 0.95);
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
  grass: { m: [3, 3], k: 0.4, make(c) { return grassRecipe(c); } },
};
/** Üst üste dökülmüş ince saplar (ot, iğne, dal): son dökülen üstte kalır. one(sıra, R) → { x, y, a, len, bend, w, tone } ya da null. Dönen: top (0 boş, 1 en üst), tone, run (sap boyunca 0..1). */
function litter(S, count, seed, one) {
  const R = rng(seed), M = S - 1, top = new Float32Array(S * S), tone = new Float32Array(S * S), run = new Float32Array(S * S);
  for (let n = 0; n < count; n++) {
    const s = one(n, R); if (!s) continue; let { x, y, a } = s; const h = (n + 1) / count;
    for (let t = 0; t < s.len; t += 0.7) { const c = Math.cos(a), d = Math.sin(a), k = s.w * (1 - t / s.len * 0.7); x += c * 0.7; y += d * 0.7; a += s.bend * 0.7; for (let p = -k; p <= k; p += 0.7) { const i = ((y + c * p | 0) & M) * S + ((x - d * p | 0) & M); top[i] = h; tone[i] = s.tone; run[i] = t / s.len; } }
  }
  return { top, tone, run };
}
/** Yere gömülü köşeli taşlar. n, ny: döşemenin enindeki ve boyundaki sıra, min: taş olan hücrelerin alt sınırı (0..1), r: en iri yarıçap (hücre). Dönen: st kaplama, h kabarıklık, rim taşın dibindeki koyuluk, id. */
function pebbles(S, n, seed, min, r, ny = n) {
  const C = cellField(S, n, ny, seed, 0.9), st = new Float32Array(S * S), h = new Float32Array(S * S), rim = new Float32Array(S * S), id = new Float32Array(S * S);
  for (let i = 0; i < st.length; i++) {
    const v = C.id[i]; rim[i] = 1; if (v < min) continue; const k = r * (0.4 + 0.6 * ((v - min) / (1 - min)) ** 2); if (C.d1[i] > k * 1.8) continue; let d = C.d1[i] / k * 0.8, z = v * 977;
    for (let j = 0; j < 6; j++) { z = (z * 7.31 + 1.7) % 6.1; const a = j * 1.047 + z * 0.12; d = Math.max(d, (C.lx[i] * Math.cos(a) + C.ly[i] * Math.sin(a)) / (k * (0.62 + z * 0.06))); }
    st[i] = 1 - smooth(0.86, 1, d); h[i] = Math.min(1, sat(1 - d) * 2.4); rim[i] = 1 - 0.2 * smooth(1.4, 1, d) * (1 - st[i]); id[i] = (v * 77) % 1;
  }
  return { st, h, rim, id };
}
const hex2 = { twig: hex('#5f4d3d'), pebble: hex('#a5a19a'), steel: hex('#8b8d8f'), shell: hex('#fbf6ea'), white: [1, 1, 1] };

/**
 * Yaz sonu çayırı, tepeden: altta yatmış kuru sap ve toprak, üstünde ince yeşil ve saman rengi yapraklar. Yapraklar öbek öbek aynı yana yatar; tek tek yıldız ya da
 * diken görünmezler. Karşıtlık düşüktür: asıl otu üstündeki ağ (lite-grass.js) verir.
 */
function grassRecipe({ S, F, at, put }) {
  const soil = hex('#7d7253'), thatch = hex('#9c8f64'), green = hex('#7a7f49'), lime = hex('#8f915a'), straw = hex('#b0a274'), q = S / 512, C = [0, 0, 0];
  const L = litter(S, 23000, 77, (n, R) => { const x = R() * S, y = R() * S, dry = at(F.b, x, y) * 0.7 + R() * 0.7 - 0.42, low = n < 8000; return { x, y, a: at(F.a, x, y) * 5 + (R() + R() + R() - 1.5) * 2.4, bend: R.range(-0.018, 0.018) / q, len: (low ? R.range(12, 26) : R.range(6, 17)) * q, w: (low ? 0.2 : 0.36) * q, tone: low ? 0.8 + R() * 0.2 : sat(dry + (R() > 0.84 ? 0.4 : 0)) }; });
  return (x, y, i) => {
    const h = L.top[i], w = F.w[i] - 0.5, cr = at(F.m, x * 4 + 31, y * 4) - 0.5, t = L.tone[i]; if (!h) { put(i, mix3(soil, thatch, sat(0.3 + cr), C), 0.88 + cr * 0.12 + w * 0.1, 0, 0.97); return; }
    if (h < 0.35) mix3(soil, thatch, 0.35 + h * 1.6, C); else { mix3(green, lime, sat(t * 2), C); mix3(C, straw, sat(t * 2 - 1), C); }
    put(i, C, 0.86 + h * 0.08 + L.run[i] * 0.07 + w * 0.08 + cr * 0.05, h * 0.016 + L.run[i] * 0.003, 0.95);
  };
}

// ---------------------------------------------------------------- üretim
/** Dokuların hedef ortalama renkleri. */
const AVERAGE = { plaster: '#f1ebdf', stoneWall: '#c4b49b', cobble: '#a59d90', asphalt: '#686764', concrete: '#bcb6aa', marble: '#ddd6c9', slab: '#e2dacb', brick: '#dcd1c2', tugla: '#9a6f65', fan: '#d5cabb', roofTile: '#a9745c', wood: '#766149', plank: '#9d8a72', dirt: '#8b7359', trail: '#b39d83', sand: '#e3caa6', rock: '#9c9486', gravel: '#aea28e', bark: '#6b594b', cinar: '#aaa08b', grass: '#868355' };
/** → { size, metres:[u,v], albedo, normal }. albedo.a normalize yükseklik taşır (arazi karışımı); `aux` tariflerinde özel maske. */
export function makeTexture(name, S) {
  const r = RECIPES[name], N = S * S, M = S - 1, col = new Uint8Array(N * 4), nrm = new Uint8Array(N * 4), H = new Float32Array(N), F = fields(S), aux = r.aux ? new Uint8Array(N) : null;
  const at = (f, x, y) => f[(y & M) * S + (x & M)]; at.n = (x, y) => (y & M) * S + (x & M);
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

/** Boş noktalara karonun ortalama rengi yazılır: süzülünce yaprağın çevresinde siyah bir çizgi kalmasın. tw, th: karonun kenarı. */
function floodTiles(d, w, h, tw, th) {
  for (let v = 0; v < h; v += th) for (let u = 0; u < w; u += tw) { const M = [0, 0, 0]; let n = 0; const each = f => { for (let y = v; y < v + th; y++) for (let k = (y * w + u) * 4, e = k + tw * 4; k < e; k += 4) f(k); }; each(k => { if (d[k + 3] > 127) { n++; for (let j = 0; j < 3; j++) M[j] += d[k + j]; } }); each(k => { if (!d[k + 3]) for (let j = 0; j < 3; j++) d[k + j] = M[j] / Math.max(n, 1); }); }
}
/**
 * Kasaba bitkilerinin yaprak atlası, 2×2 karo (kit-plants.js TILE): 0 geniş yaprak (çınar, incir, limon, çalı), 1 dar yaprak (zeytin, zakkum), 2 ince sürgün (servi, lavanta), 3 begonvil çiçeği.
 * Yapraklar gerçek boydadır ve arkadan öne yığılır: dipte koyu kalan aralar tacın derinliğidir, üstte tek tek ışık alan ayalar görünür. Her yaprak altındakine ince bir gölge bırakır.
 */
export function makeLeafCard(S) {
  const N = S * S, Q = S / 2, col = new Uint8Array(N * 4), nrm = new Uint8Array(N * 4), R = rng(404), u = S / 512; let ox = 0, oy = 0;
  for (let i = 0; i < N; i++) { nrm[i * 4] = nrm[i * 4 + 1] = 128; nrm[i * 4 + 2] = 255; nrm[i * 4 + 3] = 190; }
  /** Yaprağın dipten uca yarı eni (0..1): en geniş yeri fat payında. */
  const form = fat => Float32Array.from({ length: 33 }, (_, i) => { const f = i / 32; return Math.pow(Math.sin(Math.PI * (f < fat ? f / fat * 0.5 : 0.5 + (f - fat) / (1 - fat) * 0.5)), 0.75) || 0; }), MID = form(0.45), TWIG = form(0.2), SPEAR = form(0.5);
  /** (x, y) dibinden a yönüne len boyunda, wid yarı enli yaprak. c: rengi, l: aydınlığı. */
  const leaf = (x, y, a, len, wid, c, l, shape = MID) => {
    const ca = Math.cos(a), sa = Math.sin(a), rim = 1.7 * u + 0.5, W = wid + rim, side = R.range(0.8, 0.94), lit = R() < 0.5 ? 1 : -1, tilt = R.range(-0.5, 0.5), y0 = Math.max(2, Math.min(y, y + sa * len) - W | 0), y1 = Math.min(Q - 3, Math.max(y, y + sa * len) + W | 0);
    for (let py = y0; py <= y1; py++) {
      const dy = py - y, span = (at, k, lo, hi) => (Math.abs(k) < 1e-3 ? (at < lo || at > hi ? null : [-1e4, 1e4]) : k > 0 ? [(lo - at) / k, (hi - at) / k] : [(hi - at) / k, (lo - at) / k]), A = span(dy * sa, ca, -1, len + 1), B = span(dy * ca, -sa, -W, W); if (!A || !B) continue; // satırın yaprağa değen aralığı
      for (let px = Math.max(2, Math.ceil(x + Math.max(A[0], B[0]))), x1 = Math.min(Q - 3, x + Math.min(A[1], B[1])); px <= x1; px++) {
        const dx = px - x, f = Math.max(0, Math.min(1, (dx * ca + dy * sa) / len)), q = dy * ca - dx * sa, d = wid * shape[f * 32 | 0] - Math.abs(q), k = ((oy + py) * S + ox + px) * 4;
        if (d < -0.5) { if (d > -rim && col[k + 3]) for (let j = 0; j < 3; j++) col[k + j] *= 0.8; continue; } // çevresine düşen gölge
        const m = Math.min(1, d + 0.5), e = l * (q * lit > 0 ? 1 : side) * (0.8 + f * 0.24) * (Math.abs(q) < 0.45 && wid > 2.2 ? 1.1 : 1), o = col[k + 3] ? 1 - m : 0; for (let j = 0; j < 3; j++) col[k + j] = Math.min(255, col[k + j] * o + c[j] * e * 255 * (1 - o)); col[k + 3] = Math.max(col[k + 3], m * 255);
        nrm[k] = 128 + (-sa * q / wid * 0.7 + ca * tilt) * 110; nrm[k + 1] = 128 + (ca * q / wid * 0.7 + sa * tilt) * 110; nrm[k + 2] = 220;
      }
    }
  };
  const WOOD = [0.9, 0.78, 0.62], tones = (...L) => L.map(h => { const c = hex(h), m = Math.max(...c); return c.map(v => v / m); }), G = tones('#d3e8b4', '#e2e9b2', '#c4e2b4', '#ece2a6', '#dbeac6'), O = tones('#e2e8cf', '#eceee0', '#d6e0c2', '#f4f4ee', '#ebe8c6'), Z = tones('#d2e8c0', '#e2e8bc', '#c0dfc0'), F = tones('#ffffff', '#fff4f4', '#f3f6ff'), sel = L => L[R() * L.length | 0];
  /** Kat kat: n sap, ortadan dışa; her sap boyunca put(x, y, yön, aydınlık) çağrılır. Alttaki katlar koyu ve geniş, üsttekiler açıktır. */
  const heap = (tile, layers, put) => { ox = (tile & 1) * Q; oy = (tile >> 1) * Q; for (const [n, r0, r1, step, lo, hi] of layers) for (let b = 0; b < n; b++) {
    const a0 = b / n * TAU + R.range(-0.4, 0.4), from = R() * r0 * Q, len = R.range(0.6, 1) * r1 * Q; let a = a0 + R.range(-0.5, 0.5), x = Q / 2 + Math.cos(a0) * from, y = Q / 2 + Math.sin(a0) * from; const bend = R.range(-1.2, 1.2) / len, P = [];
    for (let t = 0; t < len; t += step * u) { P.push([x, y, a]); x += Math.cos(a) * step * u; y += Math.sin(a) * step * u; a += bend * step * u; } if (lo > 0.4) leaf(P[0][0], P[0][1], a0, len * 0.9, 1.1 * u + 0.3, WOOD, lo * 0.7, TWIG); P.forEach(([px, py, pa], i) => put(px, py, pa, R.range(lo, hi), i)); } };
  // geniş: 5-7 cm'lik ayalar sapın iki yanında; en üstte tepe yaprakları
  heap(0, [[19, 0.14, 0.33, 5, 0.3, 0.42], [16, 0.2, 0.27, 7, 0.54, 0.72], [18, 0.26, 0.21, 8, 0.78, 1.1]], (x, y, a, l, i) => { for (const e of [1, -1]) leaf(x, y, a + e * R.range(0.5, 1.25), R.range(15, 24) * u, R.range(4.2, 6.6) * u, sel(G), l); });
  // dar: ince sapta karşılıklı mızrak yapraklar, arada gümüşi alt yüzler
  heap(1, [[20, 0.16, 0.33, 4.5, 0.34, 0.48], [18, 0.22, 0.28, 5, 0.58, 0.76], [19, 0.26, 0.23, 6, 0.8, 1.1]], (x, y, a, l) => { for (const e of [1, -1]) leaf(x, y, a + e * R.range(0.35, 0.85), R.range(14, 22) * u, R.range(1.7, 2.7) * u, sel(O), l, SPEAR); });
  // ince: hep yukarı büyüyen pullu sürgünler (kart da dik durur)
  ox = 0; oy = Q; for (const [n, lo, hi] of [[150, 0.28, 0.42], [130, 0.5, 0.68], [120, 0.74, 1.08]]) for (let i = 0; i < n; i++) { const r = Math.sqrt(R()), t = R() * TAU, x = Q * (0.5 + Math.cos(t) * r * 0.37), y = Q * (0.44 + Math.sin(t) * r * 0.36), a = Math.PI / 2 + (x / Q - 0.5) * 1.3 + R.range(-0.35, 0.35), l = R.range(lo, hi), c = sel(Z), L = R.range(20, 34) * u; leaf(x, y, a, L, 1.5 * u + 0.2, c, l); for (let k = 1; k < 6; k++) { const q = L * k / 6.5; for (const e of [1, -1]) leaf(x + Math.cos(a) * q, y + Math.sin(a) * q, a + e * R.range(0.4, 0.75), L * (0.36 - k * 0.035), 1.4 * u + 0.15, c, l * R.range(0.85, 1.08)); } }
  // çiçek: üçer kâğıtsı yaprak, dal boyunca salkım salkım; ortalarında krem nokta. Renk örnekten gelir, dip katlar koyudur
  heap(3, [[14, 0.16, 0.32, 10, 0.44, 0.56], [14, 0.2, 0.28, 11, 0.64, 0.8], [15, 0.26, 0.22, 12, 0.86, 1.06]], (x, y, a, l) => { for (const e of [1, -1]) { const q = a + e * R.range(0.3, 1.5), d = R.range(3, 9) * u, cx = x + Math.cos(q) * d, cy = y + Math.sin(q) * d, t = R() * TAU, c = sel(F); for (let k = 0; k < 3; k++) leaf(cx, cy, t + k * 2.09 + R.range(-0.25, 0.25), R.range(9, 12.5) * u, R.range(4, 5.4) * u, c, l * R.range(0.88, 1.06), SPEAR); if (l > 0.55) leaf(cx - 1.4 * u, cy, 0, 2.8 * u, 1.3 * u, [1, 0.96, 0.8], 1.15); } });
  floodTiles(col, S, S, Q, Q); return { size: S, albedo: col, normal: nrm };
}

/**
 * Yakın çayırın dört ot öbeği yan yana (lite-grass.js): 0 yeşil ot, 1 kuru yulaf, 2 papatya, 3 gelincik. Kökler alt kenardadır; bir öbek yarım metre kadardır, bir sap bir iki noktadır.
 * İlk ikisi zeminin rengiyle çarpılır (renksiz boyanır), çiçekliler kendi renginde durur.
 */
export function makeTufts(H = 128) {
  const Wd = H * 4, d = new Uint8Array(Wd * H * 4), R = rng(77), u = H / 128; let ox = 0;
  const dab = (x, y, a, c, l) => { if (x < 1 || x >= H - 1 || y < 0 || y >= H - 1 || a <= 0) return; const k = (y * Wd + ox + x) * 4, o = d[k + 3] ? 1 - a : 0; for (let j = 0; j < 3; j++) d[k + j] = Math.min(255, d[k + j] * o + c[j] * l * 255 * (1 - o)); d[k + 3] = Math.max(d[k + 3], a * 255); };
  /** Kökten (x) yukarı h boyunda sap; ucu lean kadar yana düşer. Dibi karanlıkta kalır. Ucunun yerini döner. */
  const blade = (x, h, lean, w, c, l) => { for (let y = R() * 7 * u | 0; y <= h; y++) { const f = y / h, m = x + lean * f * f, r = w * Math.pow(1 - f, 0.6) * 0.5 + 0.22; for (let p = Math.floor(m - r - 1); p <= m + r + 1; p++) dab(p, y | 0, Math.min(1, r + 0.5 - Math.abs(p - m)), c, l * (0.62 + 0.38 * Math.min(1, f * 2))); } return [x + lean, h]; };
  const spot = (x, y, rx, ry, c, l) => { for (let q = Math.floor(y - ry); q <= y + ry; q++) for (let p = Math.floor(x - rx); p <= x + rx; p++) { const e = Math.hypot((p - x) / rx, (q - y) / ry); dab(p, q, sat((1 - e) * 2.5), c, l * (1.05 - e * 0.25)); } };
  const GREEN = [[0.9, 1, 0.78], [0.97, 1, 0.8], [0.84, 0.98, 0.82], [1, 0.97, 0.76]], STRAW = [[1, 0.97, 0.88], [1, 0.95, 0.8], [0.97, 0.96, 0.92]], OWN = [[0.42, 0.5, 0.25], [0.5, 0.55, 0.29], [0.38, 0.47, 0.25], [0.6, 0.57, 0.35]], one = L => L[R() * L.length | 0];
  /** n sap: önce arkadaki koyular, sonra öndeki açıklar. */
  const grass = (n, C, h0, h1, spread) => { for (let i = 0; i < n; i++) { const t = i / n, a = R.range(-1, 1), h = H * R.range(h0, h1) * (1 - Math.abs(a) * 0.35); blade(H / 2 + a * H * 0.2, h, a * H * spread + R.range(-7, 7) * u, R.range(1.3, 2.4) * u, one(C), 0.52 + 0.45 * t + R.range(-0.08, 0.08)); } };
  grass(84, GREEN, 0.34, 0.92, 0.22);
  ox = H; grass(52, STRAW, 0.25, 0.62, 0.24); for (let i = 0; i < 15; i++) { const a = R.range(-1, 1), l = R.range(0.75, 1.05), c = one(STRAW), [x, y] = blade(H / 2 + a * H * 0.14, H * R.range(0.62, 0.9), a * H * 0.22 + R.range(-4, 4) * u, 1.2 * u, c, l * 0.92), s = Math.sign(a) || 1; for (let k = 0; k < 6; k++) spot(x + s * k * 1.5 * u, y - k * k * 0.32 * u + R.range(-1, 1), 1.25 * u, 2.7 * u, c, l * 1.08); } // yulafın sarkan başağı
  for (const red of [0, 1]) { ox = H * (2 + red); grass(58, OWN, 0.26, 0.62, 0.22); for (let i = 0; i < (red ? 7 : 11); i++) { const a = R.range(-1, 1), [x, y] = blade(H / 2 + a * H * 0.16, H * R.range(0.45, 0.88), a * H * 0.17 + R.range(-5, 5) * u, 1.1 * u, OWN[0], 1), q = R.range(0.85, 1.12);
    if (red) { spot(x, y, 5.2 * q * u, 3.9 * q * u, [0.78, 0.14, 0.08], 0.92); spot(x, y + 1.6 * u, 4.4 * q * u, 2.4 * q * u, [0.88, 0.2, 0.1], 1.02); spot(x, y, 1.4 * u, 1.1 * u, [0.12, 0.07, 0.07], 1); } else { spot(x, y, 3.7 * q * u, 2.5 * q * u, [0.93, 0.92, 0.86], 1); spot(x, y + 0.3, 1.5 * u, 1.1 * u, [0.9, 0.68, 0.16], 1); } } }
  floodTiles(d, Wd, H, H, H); return { w: Wd, h: H, data: d };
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
