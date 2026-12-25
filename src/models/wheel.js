/**
 * Teker: lastik (karkas, diş dizilimi, yanak yazısı), jant, teller. Hepsi göbek merkezli, eksen x; +x sol.
 * Lastik dişleri tek bir dilim olarak tanımlanır ve çevre boyunca tekrarlanır. Ölçüler gerçek: 30 mm iç genişlikte jant, 2.3-2.5 inç lastik.
 * Düzey 0-1 pahlı bloklar; 2-3 (telefon, uzak) dişler aynı dizilimden çıkan kabartma dokusudur, 2'de kalın lastiğin omuz dişleri yine ağdır.
 */
import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { finish } from '../core/slice.js';
import { Soup } from './builder.js';
const TAU = Math.PI * 2, SQ = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/**
 * Diş dilimleri. Her satır: [yanal konum (0 orta .. 1 omuz), boyuna konum (0..1 dilim), yarı genişlik, yarı boy, eğiklik, yükseklik, tür].
 * tür: 0 sırt, 1 ara, 2 omuz. Satırın aynadaki eşi yarım dilim kaydırılarak eklenir.
 */
const TREADS = {
  // Yarış: ortada kanallı ikili bloklar, ara dişler, omuzda destekli büyük tutamaklar
  dh: { pitch: 0.0345, depth: 0.0058, rows: [[0.135, 0.25, 0.098, 0.30, 0.10, 0.92, 0], [0.155, 0.75, 0.082, 0.24, -0.06, 0.92, 0], [0.455, 0.42, 0.085, 0.27, 0.22, 0.9, 1], [0.815, 0.22, 0.125, 0.25, 0.05, 1.0, 2], [0.80, 0.72, 0.105, 0.23, -0.05, 1.0, 2]] },
  // Her zemin: daha sık, daha alçak
  dirt: { pitch: 0.0300, depth: 0.0044, rows: [[0.12, 0.28, 0.092, 0.29, 0.12, 0.92, 0], [0.30, 0.78, 0.075, 0.24, 0.25, 0.9, 1], [0.545, 0.38, 0.078, 0.25, 0.10, 0.9, 1], [0.82, 0.30, 0.115, 0.27, 0.04, 1.0, 2], [0.81, 0.80, 0.095, 0.17, -0.04, 1.0, 2]] },
  // Şehir: küçük elmas dişler
  street: { pitch: 0.0250, depth: 0.0027, rows: [[0.0, 0.25, 0.10, 0.27, 0, 0.9, 0], [0.24, 0.72, 0.085, 0.27, 0.3, 0.9, 1], [0.46, 0.25, 0.08, 0.27, 0.3, 0.9, 1], [0.70, 0.72, 0.085, 0.27, 0.15, 1, 2], [0.90, 0.25, 0.075, 0.29, 0.05, 1, 2]] },
  // Kaldırım: ince, sık, neredeyse kaygan
  slick: { pitch: 0.0230, depth: 0.0016, rows: [[0.10, 0.25, 0.085, 0.36, 0.5, 0.9, 0], [0.32, 0.72, 0.085, 0.36, 0.5, 0.9, 1], [0.56, 0.25, 0.085, 0.36, 0.4, 0.9, 1], [0.82, 0.72, 0.10, 0.36, 0.2, 1, 2]] },
};
const MAPS = new Map(), TW = 64, TH = 192;
/** Sırt dokusu: x bir dilim (tekrar eder), y yanal (0.02..0.98). RG yüzey eğimi, B yükseklik, A o satırın çevre boyunca ortalaması (hızlı dönen lastikte dişler buna karışır). */
export function treadMap(knob) {
  const id = treadOf(knob); let t = MAPS.get(id); if (t) return t; const R = [], h = new Float32Array(TW * TH), d = new Uint8Array(TW * TH * 4), ss = (a, b, x) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
  for (const r of TREADS[id].rows) { R.push(r); if (r[0]) R.push([-r[0], r[1] + 0.5, r[2], r[3], -r[4]]); }
  for (let j = 0; j < TH; j++) { const y = ((j + 0.5) / TH - 0.5) / 0.48 * 1.08; for (let i = 0; i < TW; i++) { const x = (i + 0.5) / TW; let m = 0; for (const [q, f, bw, bh, sk] of R) { const u = (y - q) / bw; if (Math.abs(u) > 1.4) continue; let v = x - f - u * sk * 0.5; v = (v - Math.round(v)) / bh; m = Math.max(m, ss(1.12, 0.86, Math.abs(u)) * ss(1.10, 0.86, Math.abs(v))); } h[j * TW + i] = m; } }
  for (let j = 0; j < TH; j++) { let avg = 0; for (let i = 0; i < TW; i++) avg += h[j * TW + i] / TW; for (let i = 0; i < TW; i++) { const k = (j * TW + i) * 4, a = h[j * TW + (i + 1) % TW] - h[j * TW + (i + TW - 1) % TW], b = h[Math.min(TH - 1, j + 1) * TW + i] - h[Math.max(0, j - 1) * TW + i], e = v => Math.max(0, Math.min(255, Math.round(127.5 - v * 230))); d[k] = e(a); d[k + 1] = e(b); d[k + 2] = h[j * TW + i] * 255; d[k + 3] = avg * 255; } }
  t = new DataTexture(d, TW, TH); t.wrapS = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; MAPS.set(id, t); return t;
}
/** Uzak düzeylerde sırtın u'su tur başına dilim sayısıdır; gölgelendirici bununla çarpar. */
export const SLICES = 128;
const slices = (R, kind, level) => Math.round(TAU * R / (kind.pitch * (level > 1 ? 1.3 : 1)));
export const treadOf = knob => (knob > 0.85 ? 'dh' : knob > 0.5 ? 'dirt' : knob > 0.28 ? 'street' : 'slick');
export const TIRE_H = 0.0585; // jant oturma yüzünden sırta
const HALF = knob => 0.0268 + 0.0040 * Math.min(1, knob + 0.15);

/** Karkas kesiti: t = 0 sırt ortası, ±1 topuk. -> [yarıçap, x, normal r, normal x]. */
function casing(R, b) {
  const a = TIRE_H * 0.46, rc = R - a;
  return t => {
    const s = Math.sign(t) || 1, th = Math.abs(t) * 2.62, c = Math.cos(th), n = Math.sin(th), rr = c < 0 ? TIRE_H * 0.60 : a, pinch = c < 0 ? 1 - 0.50 * (-c) ** 1.5 : 1; // alt yarı janta doğru daralır
    const nr = c / rr, nx = n / b, l = Math.hypot(nr, nx) || 1; return [rc + c * rr, n * b * pinch * s, nr / l, nx / l * s];
  };
}

/** R: dış yarıçap. hub: { fl, fr: flanş x'leri, rl, rr: tel deliği yarıçapları }. seed: TAU/8'in katı olmalı (göbekteki delikler tellere denk gelsin). art: { wall, rim } atlastaki yazı kutuları [u0,v0,u1,v1]. ids: malzeme adı -> numara. bold: düşük ayarın vitrini, teller kalın. */
export const buildWheel = (R, opt) => finish(wheelSteps(R, opt));
/** Aynısı, üreteç olarak: diş dizilimi uzun sürer, arada durabilir. */
export function* wheelSteps(R, { tire, hub, art = {}, level, ids, seed = 0, bold = false }) {
  const s = new Soup(), kind = TREADS[treadOf(tire.knob)], half = HALF(tire.knob), rim = R - TIRE_H, set = (m, ao = 1) => { s.mat = ids[m]; s.ao = ao; }, L = (...v) => v[level], blocks = level < 2 || (level === 2 && kind.depth > 0.004);
  tyre(s, set, { R, kind, half, blocks, seed, wall: level < 3 ? art.wall : null, N: L(112, 72, 48, 36), nB: L(7, 5, 3, 3), nW: L(7, 5, 3, 2), level }); yield;
  if (blocks) yield* knobs(s, set, { R, kind, half, seed, level });
  rimSpokes(s, set, { rim, hub, seed, art: level < 3 ? art.rim : null, level, L, bold }); return s;
}

function tyre(s, set, { R, kind, half, blocks, seed, wall, N, nB, nW, level }) {
  const C = casing(R - (blocks ? (level > 1 ? 0.0030 : kind.depth) : 0), half), back = i => { const [r, x, nr, nx] = C(i / nB * 0.44); return [x, r, nx, nr]; }, p = [], n = slices(R, kind, level) / SLICES;
  set('tread'); for (let i = -nB; i <= nB; i++) p.push([...back(i), level > 1 ? 1 : 0.5]); s.lathe(p, N, { a0: level > 1 ? seed : 0, uv: level > 1 ? (k, a) => [a * n, 0.5 + 0.48 * (k / nB - 1)] : null });
  set('wall');
  for (const e of [1, -1]) {
    const p = []; for (let i = 0; i <= nW; i++) { const [r, x, nr, nx] = C(e * (0.44 + 0.56 * i / nW)); p.push([x, r, nx, nr, (blocks && !i ? 0.7 : 1) - 0.45 * (i / nW) ** 3]); }
    const uv = wall && ((k, a) => { const h = (e > 0 ? a : 1 - a) * 2; return [wall[0] + (wall[2] - wall[0]) * (h >= 2 ? 1 : h % 1), Math.max(wall[1], Math.min(wall[3], wall[1] + (wall[3] - wall[1]) * (1 - (k / nW - 0.12) / 0.62)))]; });
    // yazı çevrede iki kez geçer; dikişte uv geri sarmasın diye iki yarım torna
    if (uv) for (const h of [0, 1]) half2(s, p, N / 2, seed + h * Math.PI, (k, a) => { const v = uv(k, 0)[1], u = e > 0 ? a : 1 - a; return [wall[0] + (wall[2] - wall[0]) * u, v]; }); else s.lathe(p, N, { a0: seed });
  }
}
/** Yarım turluk torna (doku dikişsiz kapansın diye). */
function half2(s, prof, seg, a0, uv) {
  const rows = []; for (let k = 0; k <= seg; k++) { const f = k / seg, a = a0 + f * Math.PI, c = Math.cos(a), d = Math.sin(a); rows.push(prof.map((q, i) => { const t = uv(i, f); return s.v(q[0], d * q[1], c * q[1], q[2], d * q[3], c * q[3], q[4] ?? 1, t[0], t[1]); })); }
  for (let k = 0; k < seg; k++) for (let i = 0; i + 1 < prof.length; i++) s.face(rows[k][i], rows[k + 1][i], rows[k + 1][i + 1], rows[k][i + 1]);
}

function* knobs(s, set, { R, kind, half, seed, level }) {
  const far = level === 2, count = slices(R, kind, level), st = TAU / count, w = half * 1.06, P = [];
  for (const r of kind.rows) { if (far && r[6] < 2) continue; P.push(r); if (r[0]) P.push([-r[0], r[1] + 0.5, r[2], r[3], -r[4], r[5], r[6]]); }
  const pt = (q, a, lift) => { // sırt eğrisi üstünde: lift 0 taban, 1 tepe
    const m = Math.abs(q), nq = q * 0.95, base = kind.depth * (1 + 0.25 * m) / Math.hypot(1, nq), r = R - 0.0165 * m ** 2.15 - (1 - lift) * base; return [q * w - (1 - lift) * base * nq, Math.sin(a) * r, Math.cos(a) * r];
  };
  const unit = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }; set('tread');
  const slice = i => { for (const [q, f, bw, bh, sk, hi, type] of P) {
    const a0 = (i + f) * st + seed, c = Math.cos(a0), d = Math.sin(a0), up = unit([q * 1.05, d, c]), at = (k, z, lift) => pt(q + SQ[k][0] * bw * z, a0 + (SQ[k][1] * bh * z + SQ[k][0] * sk * 0.5) * st, lift), bevel = level === 0 || (level === 1 && type === 2);
    const V = (p, n, ao) => s.v(p[0], p[1], p[2], n[0], n[1], n[2], ao), z0 = bevel ? 0.84 : 0.95, top = [0, 1, 2, 3].map(k => V(at(k, z0, hi + (bevel ? 0.02 : 0)), up, 1)); s.quad(...top);
    for (let e = 0; e < 4; e++) {
      const g = (e + 1) % 4; if (far && SQ[e][0] + SQ[g][0] && (SQ[e][0] > 0) !== (q > 0)) continue; // telefonda omuz dişinin içe bakan yüzü görünmez
      const nx = (SQ[e][0] + SQ[g][0]) * 0.5, nt = (SQ[e][1] + SQ[g][1]) * 0.5, m = unit([nx + up[0] * 0.2, nt * c + up[1] * 0.2, -nt * d + up[2] * 0.2]);
      if (bevel) { const b = unit([m[0] * 0.7 + up[0] * 0.7, m[1] * 0.7 + up[1] * 0.7, m[2] * 0.7 + up[2] * 0.7]), l0 = V(at(e, 1, hi - 0.13), b, 0.95), l1 = V(at(g, 1, hi - 0.13), b, 0.95); s.face(V(at(e, z0, hi + 0.02), b, 1), V(at(g, z0, hi + 0.02), b, 1), l1, l0); s.face(V(at(e, 1, hi - 0.13), m, 0.9), V(at(g, 1, hi - 0.13), m, 0.9), V(at(g, 1.1, -0.08), m, 0.4), V(at(e, 1.1, -0.08), m, 0.4)); }
      else s.face(V(at(e, z0, hi), m, 0.9), V(at(g, z0, hi), m, 0.9), V(at(g, 1.08, -0.05), m, 0.4), V(at(e, 1.08, -0.05), m, 0.4));
    }
    if (level === 0 && fineSipe(kind, type)) { set('tread', 0.3); const T = SQ.map(([u, v]) => pt(q + u * bw * (type === 2 ? 0.10 : 0.72), a0 + (v * bh * (type === 2 ? 0.72 : 0.09) + u * sk * 0.5 * (type === 2 ? 0.1 : 0.72)) * st, hi + 0.05)); s.quad(...T.map(p => V(p, up, 1))); set('tread'); } // bıçak yarığı
  } };
  for (let i = 0; i < count; i++) { slice(i); if (i % 14 === 13) yield; }
}
const fineSipe = (kind, type) => kind.depth > 0.004 && type !== 1;

function rimSpokes(s, set, { rim, hub, seed, art, level, L, bold }) {
  const w = 0.0172, D = rim - 0.0205, seg = L(96, 60, 40, 24), prof = e => (level < 2
    ? [[e * (w - 0.0030), rim + 0.0052, -e * 0.6, 0.8, 0.5], [e * (w - 0.0004), rim + 0.0056, e * 0.5, 0.86, 0.8], [e * w, rim + 0.0044, e * 0.97, 0.2, 0.9], [e * w, rim - 0.0042, e * 0.98, -0.18, 1], [e * (w - 0.0030), rim - 0.0110, e * 0.90, -0.43, 1], [e * 0.0085, D + 0.0014, e * 0.62, -0.78, 1], [e * 0.0052, D, e * 0.22, -0.975, 1], [0, D - 0.0002, 0, -1, 1]]
    : [[e * (w - 0.002), rim + 0.0054, e * 0.2, 0.98, 0.7], [e * w, rim + 0.002, e, 0, 0.95], [e * (w - 0.0016), rim - 0.0085, e * 0.93, -0.36, 1], [0, D, e * 0.1, -0.99, 1]]);
  set('rim'); for (const e of [1, -1]) { const p = prof(e); if (art) for (const h of [0, 1]) half2(s, p, seg / 2, seed - 0.8 * e + h * Math.PI, (k, a) => [art[0] + (art[2] - art[0]) * (e > 0 ? a : 1 - a), art[1] + (art[3] - art[1]) * Math.max(0, Math.min(1, (p[k][1] - (rim - 0.0118)) / 0.0105))]); else s.lathe(p, seg, { a0: seed }); }
  const rod = (r0, r1, a, r, q, n, caps) => { const p = k => [0, Math.sin(a) * k, Math.cos(a) * k]; s.rod(p(r0), p(r1), r, q, n, { caps }); };
  if (level < 2) { const a = seed + TAU * 1.5 / 32; set('steel'); rod(D - 0.034, D + 0.001, a, 0.0028, 0.0028, 8, false); set('anoC'); rod(D - 0.040, D - 0.026, a, 0.0036, 0.0040, 8, true); rod(D - 0.002, D + 0.0005, a, 0.0052, 0.0052, 8, true); } // sibop
  // 32 tel, üç çaprazlı: başlar flanş deliğinde, nipel jant yatağında.
  // Düşük ayarda gerçek incelikteki tel pikselden dar kalır, kopuk noktalara döner: orada daha az, daha kalın tel. [sayı, göbekte ve jantta yarıçap]
  const few = level === 3 ? [16, 0.0034, 0.0046] : bold ? [20, 0.0036, 0.0046] : null, n = few ? few[0] : 32, lace = 6 * TAU / 32, // üç çapraz: göbek deliği jant deliğinden 67.5° ileride/geride; delikler flanşta çift (sol) ve tek (sağ) birimlere düşer
     sides = L(6, 4, 3, 3), rad = few ? few[2] : L(0.00092, 0.00095, 0.0011), root = few ? few[1] : rad, at = (r, t, x) => [x, Math.sin(t) * r, Math.cos(t) * r];
  for (let i = 0; i < n; i++) {
    const e = i % 2 ? -1 : 1, lead = (i >> 1) % 2 ? 1 : -1, a = i / n * TAU + seed, ha = a + lead * lace, fx = e > 0 ? hub.fl : hub.fr, fr = e > 0 ? hub.rl : hub.rr, A = at(fr, ha, fx + lead * 0.0021), B = at(D + 0.0002, a, e * 0.0028), d = B.map((v, k) => v - A[k]), len = Math.hypot(...d), to = q => B.map((v, k) => v - d[k] / len * q);
    set('spoke'); s.rod(A, to(few ? -0.002 : 0.012), root, rad, sides); if (level === 0) { s.rod(at(fr, ha, fx - lead * 0.0021), A, 0.00115, 0.00115, 6, { caps: true }); s.rod(A, A.map((v, k) => v + d[k] / len * 0.014), 0.00115, 0.00098, 6); }
    if (!few) { set('nipple'); s.rod(to(0.0135), B, 0.00165, 0.0019, level < 2 ? 6 : 3, { caps: level === 0 }); }
  }
}
