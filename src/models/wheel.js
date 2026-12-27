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
 * tür: 0 sırt, 1 ara, 2 omuz. Satırın aynadaki eşi shift dilim kaydırılarak eklenir. Bir dilimde iki sıra vardır (0.25 ve 0.75) ve aralarındaki
 * oluklar lastiği boydan boya geçer: diş dibi yandan da görünür, tekerin çevresi tırtıklı durur.
 */
const TREADS = {
  // Yarış: aralıklı ikili sırt blokları, tek ara diş, iri kare omuz dişleri
  spear: { pitch: 0.0430, depth: 0.0092, shift: 0.5, rows: [[0.150, 0.25, 0.112, 0.146, 0.10, 0.95, 0], [0.190, 0.75, 0.094, 0.132, -0.08, 0.95, 0], [0.490, 0.73, 0.084, 0.126, 0.16, 0.92, 1], [0.855, 0.25, 0.140, 0.158, 0.02, 1.0, 2], [0.815, 0.75, 0.124, 0.134, -0.02, 1.0, 2]] },
  // Yarış, iniş lastiği: spear'ın derin ve seyrek hâli; omuzda iri diş ile alçak diş sırayla gelir, yandan testere gibi görünür
  mizrak: { pitch: 0.0450, depth: 0.0096, shift: 0.5, rows: [[0.150, 0.25, 0.116, 0.150, 0.10, 0.95, 0], [0.190, 0.75, 0.096, 0.135, -0.08, 0.95, 0], [0.480, 0.50, 0.090, 0.120, 0.16, 0.92, 1], [0.860, 0.25, 0.140, 0.158, 0.05, 1.0, 2], [0.790, 0.75, 0.125, 0.128, -0.05, 0.96, 2]] },
  // Fotoğraftaki freeride lastiği: mizrak'ın dişleri, omuzda daha uzun ve yüksek bloklar
  shan: { pitch: 0.0450, depth: 0.0112, shift: 0.5, rows: [[0.150, 0.25, 0.116, 0.150, 0.10, 0.88, 0], [0.190, 0.75, 0.096, 0.135, -0.08, 0.88, 0], [0.480, 0.50, 0.090, 0.120, 0.16, 0.90, 1], [0.865, 0.25, 0.165, 0.158, 0.03, 1.0, 2], [0.815, 0.75, 0.150, 0.140, -0.03, 1.0, 2]] },
  // Yarış, yumuşak zemin: seyrek ve uzun dişler
  molly: { pitch: 0.0460, depth: 0.0100, shift: 0.5, rows: [[0.165, 0.25, 0.118, 0.128, 0.14, 0.95, 0], [0.205, 0.75, 0.090, 0.150, -0.14, 0.95, 0], [0.520, 0.27, 0.086, 0.125, 0.10, 0.92, 1], [0.850, 0.26, 0.130, 0.160, 0, 1.0, 2], [0.830, 0.76, 0.130, 0.140, 0, 1.0, 2]] },
  // Patika: ortada geniş kürek dişler, sık ve düzgün omuz
  lackey: { pitch: 0.0420, depth: 0.0090, shift: 0, rows: [[0.132, 0.25, 0.110, 0.130, 0, 0.95, 0], [0.262, 0.75, 0.090, 0.122, 0.12, 0.95, 0], [0.525, 0.50, 0.082, 0.114, 0.14, 0.92, 1], [0.845, 0.25, 0.130, 0.146, 0, 1.0, 2], [0.845, 0.75, 0.130, 0.146, 0, 1.0, 2]] },
  // Patika, hızlı: yarıklı küçük bloklar
  krypta: { pitch: 0.0420, depth: 0.0090, shift: 0.5, rows: [[0.140, 0.25, 0.100, 0.140, -0.06, 0.95, 0], [0.290, 0.75, 0.084, 0.126, 0.10, 0.95, 0], [0.545, 0.28, 0.076, 0.126, 0.10, 0.92, 1], [0.855, 0.25, 0.134, 0.134, 0, 1.0, 2], [0.810, 0.75, 0.112, 0.146, 0, 1.0, 2]] },
  // Kuru ve taşlı yol: aralıklı iri dişler, ortada kaçık ikili, omuzda tek ve çift; dişlerin tepesi yoldan ağarmış, karkas siyahtır
  hawker: { pitch: 0.0400, depth: 0.0072, shift: 0.5, worn: true, rows: [[0.150, 0.25, 0.104, 0.122, 0.18, 0.95, 0], [0.245, 0.75, 0.096, 0.126, -0.18, 0.95, 0], [0.530, 0.50, 0.094, 0.126, 0.16, 0.92, 1], [0.850, 0.26, 0.118, 0.134, 0, 1.0, 2], [0.830, 0.76, 0.112, 0.112, 0, 1.0, 2]] },
  // Yumuşak ve bozuk zemin: çok seyrek, çok yüksek bloklar; omuzda iri diş ile kısa diş arasında karkas görünür
  hellcat: { pitch: 0.0580, depth: 0.0100, shift: 0.5, worn: true, rows: [[0.150, 0.25, 0.120, 0.128, 0.10, 0.95, 0], [0.200, 0.75, 0.104, 0.120, -0.10, 0.95, 0], [0.500, 0.50, 0.098, 0.112, 0.16, 0.92, 1], [0.865, 0.25, 0.140, 0.140, 0.04, 1.0, 2], [0.800, 0.75, 0.130, 0.122, -0.04, 0.97, 2]] },
  // Her yol: küçük kare dişler, alçak
  street: { pitch: 0.0280, depth: 0.0033, shift: 0.5, rows: [[0, 0.25, 0.080, 0.150, 0, 0.95, 0], [0.200, 0.75, 0.074, 0.150, 0, 0.95, 0], [0.395, 0.25, 0.070, 0.145, 0, 0.93, 1], [0.590, 0.75, 0.070, 0.145, 0, 0.93, 1], [0.870, 0.25, 0.092, 0.165, 0, 1, 2], [0.845, 0.75, 0.085, 0.145, 0, 1, 2]] },
  // Beton, toprak rampa: ortada yivsiz bir şerit, iki yanında sık ince ok dişleri; neredeyse kaygan
  slick: { pitch: 0.0225, depth: 0.0019, shift: 0, rows: [[0, 0.5, 0.150, 0.52, 0, 0.95, 0], [0.268, 0.75, 0.078, 0.165, 0.15, 0.95, 1], [0.444, 0.25, 0.078, 0.165, 0.15, 0.95, 1], [0.625, 0.75, 0.078, 0.165, 0.15, 0.95, 1], [0.860, 0.25, 0.120, 0.170, 0.06, 1, 2], [0.860, 0.75, 0.120, 0.170, 0.06, 1, 2]] },
};
const MAPS = new Map(), TW = 64, TH = 192;
/** Diş türü: lastiğin `tread` alanındaki ad ya da kavrama sayısına (knob) uyan tür. */
export const treadOf = k => (TREADS[k] ? k : k > 0.85 ? 'spear' : k > 0.5 ? 'lackey' : k > 0.28 ? 'street' : 'slick');
/** Satırlar aynadaki eşleriyle. */
const rowsOf = kind => kind.rows.flatMap(r => (r[0] ? [r, [-r[0], r[1] + kind.shift, r[2], r[3], -r[4], r[5], r[6]]] : [r]));
/** Sırt dokusu: x bir dilim (tekrar eder), y yanal (0.02..0.98). RG yüzey eğimi, B yükseklik, A o satırın çevre boyunca ortalaması (hızlı dönen lastikte dişler buna karışır). */
export function treadMap(knob) {
  const id = treadOf(knob); let t = MAPS.get(id); if (t) return t; const R = rowsOf(TREADS[id]), deep = Math.min(1, 0.25 + 0.75 * TREADS[id].depth / 0.0085), // alçak dişin arası kararmaz: kaygan lastik uzaktan düz durur
    h = new Float32Array(TW * TH), d = new Uint8Array(TW * TH * 4), ss = (a, b, x) => { const q = Math.max(0, Math.min(1, (x - a) / (b - a))); return q * q * (3 - 2 * q); };
  for (let j = 0; j < TH; j++) { const y = ((j + 0.5) / TH - 0.5) / 0.48 * 1.08; for (let i = 0; i < TW; i++) { const x = (i + 0.5) / TW; let m = 0; for (const [q, f, bw, bh, sk] of R) { const u = (y - q) / bw; if (Math.abs(u) > 1.4) continue; let v = x - f - u * sk * 0.5; v = (v - Math.round(v)) / bh; m = Math.max(m, ss(1.12, 0.86, Math.abs(u)) * ss(1.10, 0.86, Math.abs(v))); } h[j * TW + i] = 1 - (1 - m) * deep; } }
  for (let j = 0; j < TH; j++) { let avg = 0; for (let i = 0; i < TW; i++) avg += h[j * TW + i] / TW; for (let i = 0; i < TW; i++) { const k = (j * TW + i) * 4, a = h[j * TW + (i + 1) % TW] - h[j * TW + (i + TW - 1) % TW], b = h[Math.min(TH - 1, j + 1) * TW + i] - h[Math.max(0, j - 1) * TW + i], e = v => Math.max(0, Math.min(255, Math.round(127.5 - v * 230))); d[k] = e(a); d[k + 1] = e(b); d[k + 2] = h[j * TW + i] * 255; d[k + 3] = avg * 255; } }
  t = new DataTexture(d, TW, TH); t.wrapS = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; MAPS.set(id, t); return t;
}
/** Uzak düzeylerde sırt dokusunun boyası: diş dibi ve tepesi rengin kaç katıdır (lite-model.js, model-material.js). */
export const WEAR = [0.10, 1.12];
/** Uzak düzeylerde sırtın u'su tur başına dilim sayısıdır; gölgelendirici bununla çarpar. */
export const SLICES = 128;
const slices = (R, kind, level) => Math.round(TAU * R / (level > 1 ? Math.max(kind.pitch, Math.min(0.063, kind.pitch * 1.4)) : kind.pitch)); // telefonda dişler iri: uzaktan da seçilsin
export const TIRE_H = 0.0585; // jant oturma yüzünden sırta
const HALF = kind => 0.0268 + 0.0040 * Math.min(1, kind.depth / 0.0056);

/** Karkas kesiti: t = 0 sırt ortası, ±1 topuk. -> [yarıçap, x, normal r, normal x]. */
function casing(R, b) {
  const a = TIRE_H * 0.46, rc = R - a;
  return t => {
    const s = Math.sign(t) || 1, th = Math.abs(t) * 2.62, c = Math.cos(th), n = Math.sin(th), rr = c < 0 ? TIRE_H * 0.60 : a, pinch = c < 0 ? 1 - 0.40 * (-c) ** 1.5 : 1; // alt yarı janta doğru daralır, jant dudağının içine oturur
    const nr = c / rr, nx = n / b, l = Math.hypot(nr, nx) || 1; return [rc + c * rr, n * b * pinch * s, nr / l, nx / l * s];
  };
}

/** Sibopun tellere göre yeri: yanak yazısının ortası oraya gelir (tekerciler öyle takar). */
const VALVE = TAU * 1.5 / 32;
/** R: dış yarıçap. hub: { fl, fr: flanş x'leri, rl, rr: tel deliği yarıçapları }. seed: TAU/8'in katı olmalı (göbekteki delikler tellere denk gelsin). art: { wall, rim } atlastaki yazı kutuları [u0,v0,u1,v1]. ids: malzeme adı -> numara. bold: düşük ayarın vitrini, teller kalın. */
export const buildWheel = (R, opt) => finish(wheelSteps(R, opt));
/** Telin yarıçapı (m), 2. düzeyde. Ekranda pikselden dar kaldığı yerde lite-model.js onu kalınlaştırır. */
export const SPOKE = 0.0011;
/** Aynısı, üreteç olarak: diş dizilimi uzun sürer, arada durabilir. tire: { knob, tread? }. */
export function* wheelSteps(R, { tire, hub, art = {}, level, ids, seed = 0, bold = false, tag = false, tagLen = 0.017, label = false, deep = 0, decal = false }) {
  const s = new Soup(), kind = TREADS[treadOf(tire.tread || tire.knob)], half = HALF(kind), rim = R - TIRE_H, set = (m, ao = 1) => { s.mat = ids[m]; s.ao = ao; }, L = (...v) => v[level], blocks = level < 2 || (level === 2 && kind.depth > 0.003);
  tyre(s, set, { R, kind, half, blocks, seed, wall: level < 3 ? art.wall : null, N: L(112, 72, 48, 36), nB: L(7, 5, 3, 3), nW: L(8, 6, 3, 2), level }); yield;
  if (blocks) yield* knobs(s, set, { R, kind, half, seed, level });
  rimSpokes(s, set, { rim, hub, seed, art: level < 3 ? art.rim : null, level, L, bold, tag, tagLen, label: label && level < 3 && art.rim, deep, decal }); return s;
}

function tyre(s, set, { R, kind, half, blocks, seed, wall, N, nB, nW, level }) {
  const C = casing(R - (blocks ? (level > 1 ? kind.depth * 0.62 : kind.depth) : 0), half), back = i => { const [r, x, nr, nx] = C(i / nB * 0.44); return [x, r, nx, nr]; }, p = [], n = slices(R, kind, level) / SLICES, turn = VALVE - Math.PI / 2, a0 = seed + (wall ? turn : 0), count = n * SLICES, lag = wall ? ((turn / TAU * count) % 1 + 1) % 1 / SLICES : 0; // sırt yanakla aynı açıdan başlar: köşeleri buluşur, arada delik kalmaz
  set(level < 2 ? 'rubber' : 'tread'); for (let i = -nB; i <= nB; i++) p.push([...back(i), level > 1 ? 1 : 0.5]); s.lathe(p, N, { a0, uv: level > 1 ? (k, a) => [a * n + lag, 0.5 + 0.48 * (k / nB - 1)] : null });
  set('wall');
  for (const e of [1, -1]) {
    // Yanak: omuz dişlerinin dibinden topuğa. Yakında jantın bir parmak üstünde ince koruma çıkıntısı
    const p = []; for (let i = 0; i <= nW; i++) { const f = i / nW, [r, x, nr, nx] = C(e * (0.44 + 0.56 * f)), lip = level < 2 && i === nW - 3 + level ? 0.0012 : 0; p.push([x + e * lip, r, nx, nr, (blocks && !i ? 0.32 : 0.55 + 0.45 * Math.min(1, f / 0.7)) - 0.6 * f ** 6]); } // omuz dişlerinin altı loş, topuğun üstünde dar bir aydınlık şerit
    const v = k => wall[1] + (wall[3] - wall[1]) * Math.max(0, Math.min(1, 1 - (k / nW - 0.12) / 0.62));
    // yazı çevrede bir kez geçer: marka sibobun hizasında, model tam karşısında; dikişte uv geri sarmasın diye iki yarım torna
    if (wall) for (const h of [0, 1]) half2(s, p, N / 2, seed + VALVE + (h - 0.5) * Math.PI, (k, a) => [wall[0] + (wall[2] - wall[0]) * (h + (e > 0 ? a : 1 - a)) / 2, v(k)]); else s.lathe(p, N, { a0: seed });
  }
}
/** Yarım turluk torna (doku dikişsiz kapansın diye). */
function half2(s, prof, seg, a0, uv, span = Math.PI) {
  const rows = []; for (let k = 0; k <= seg; k++) { const f = k / seg, a = a0 + f * span, c = Math.cos(a), d = Math.sin(a); rows.push(prof.map((q, i) => { const t = uv(i, f); return s.v(q[0], d * q[1], c * q[1], q[2], d * q[3], c * q[3], q[4] ?? 1, t[0], t[1]); })); }
  for (let k = 0; k < seg; k++) for (let i = 0; i + 1 < prof.length; i++) s.face(rows[k][i], rows[k + 1][i], rows[k + 1][i + 1], rows[k][i + 1]);
}

/** Dişler. Uzakta (düzey 2) dilim başına iki omuz dişi ve sırtı boydan boya geçen iki alçak kalıp kalır: üstlerinde kabartma dokusu, çevrede gerçek tırtık. */
function* knobs(s, set, { R, kind, half, seed, level }) {
  const far = level === 2, count = slices(R, kind, level), st = TAU / count, w = half * 1.06, deep = kind.depth, unit = v => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const P = far ? [...[0.25, 0.75].map(f => [0, f, 0.42, 0.170, 0, 1, 0]), ...rowsOf(kind).filter(r => r[6] === 2)] : rowsOf(kind);
  const pt = (q, a, lift) => { // sırt eğrisi üstünde: lift 0 taban, 1 tepe
    const m = Math.abs(q), nq = q * 0.95, base = deep * (1 + 0.25 * m) / Math.hypot(1, nq), r = R - 0.0165 * m ** 2.15 - (1 - lift) * base; return [q * w - (1 - lift) * base * nq, Math.sin(a) * r, Math.cos(a) * r];
  }, root = (q, a, lift) => { const p = pt(q, a, 1), r = Math.hypot(p[1], p[2]), k = 1 - (1 - lift) * deep * 1.35 / r; return [p[0] - Math.sign(q) * (1 - lift) * deep * 0.44, p[1] * k, p[2] * k]; }; // omuz dişinin dış yüzü: karkastan taşar, neredeyse dik iner
  set('tread');
  const slice = i => { for (const [q, f, bw, bh, sk, hi, type] of P) {
    const a0 = (i + f) * st + seed, c = Math.cos(a0), d = Math.sin(a0), up = unit([q * 1.05, d, c]), side = type === 2 ? Math.sign(q) : 0, bevel = level === 0 || (level === 1 && type === 2 && deep > 0.004), z0 = bevel ? (kind.worn ? 0.86 : 0.85) : kind.worn ? 0.82 : 0.96;
    const at = (k, z, lift) => { const [u, v] = SQ[k], a = a0 + (v * bh * z + u * sk * 0.5) * st; return (u === side ? root : pt)(q + u * bw * z, a, far && side && u !== side ? Math.min(lift, 0.10) : lift); }; // telefonda omuz dişi içe doğru karkasa iner: iç yüzü çizilmez, arası da görünmez
    const V = (p, n, ao, u = 0, t = 0) => s.v(p[0], p[1], p[2], n[0], n[1], n[2], ao, u, t), skin = far && ((k, z) => [((i + f + SQ[k][1] * bh * z) / SLICES), 0.5 + 0.48 * (q + SQ[k][0] * bw * z) / 1.08]), map = (k, z) => (skin ? skin(k, z) : [0, 0]);
    if (!far) set('tread'); s.quad(...[0, 1, 2, 3].map(k => V(at(k, z0, hi + (bevel ? 0.02 : 0)), far && !side ? unit([SQ[k][0] * bw * 0.95, d, c]) : up, 1, ...map(k, z0))));
    if (!far) set('rubber'); // yalnız dişin tepesi aşınıp açılmıştır
    for (let e = 0; e < 4; e++) {
      const g = (e + 1) % 4, nx = (SQ[e][0] + SQ[g][0]) * 0.5, nt = (SQ[e][1] + SQ[g][1]) * 0.5; if (far && nx && nx !== side) continue; // telefonda kalıbın yan, omuz dişinin iç yüzü görünmez
      const m = unit([nx + up[0] * 0.2, nt * c + up[1] * 0.2, -nt * d + up[2] * 0.2]), low = far ? (side ? 0.08 : 0.28) : -0.08;
      if (bevel) { const b = unit([m[0] * 0.7 + up[0] * 0.7, m[1] * 0.7 + up[1] * 0.7, m[2] * 0.7 + up[2] * 0.7]); s.face(V(at(e, z0, hi + 0.02), b, 1), V(at(g, z0, hi + 0.02), b, 1), V(at(g, 1, hi - 0.12), b, 0.95), V(at(e, 1, hi - 0.12), b, 0.95)); s.face(V(at(e, 1, hi - 0.12), m, 0.85), V(at(g, 1, hi - 0.12), m, 0.85), V(at(g, 1.08, low), m, 0.28), V(at(e, 1.08, low), m, 0.28)); }
      else { const dis = far && side && nx === side, A = dis ? 1 : 0.85, B = dis ? 0.45 : 0.28, U = dis ? map(e, z0) : [0, 0], W = dis ? map(g, z0) : [0, 0]; s.face(V(at(e, z0, hi), m, A, ...U), V(at(g, z0, hi), m, A, ...W), V(at(g, 1.06, low), m, B, ...W), V(at(e, 1.06, low), m, B, ...U)); } // omuz dişinin dış yüzü yandan bakınca yanaktan ayrılır
    }
    if (level === 0 && deep > 0.004) { // bıçak yarığı: omuzda boyuna, ötekilerde enine
      set('tread', 0.22); const T = SQ.map(([u, v]) => (side ? pt(q + (u * 0.09 - side * 0.12) * bw, a0 + v * bh * 0.70 * st, hi + 0.045) : pt(q + u * bw * 0.72, a0 + (v * bh * 0.07 + u * sk * 0.36) * st, hi + 0.045))); s.quad(...T.map(p => V(p, up, 1))); set('tread');
    }
  } };
  for (let i = 0; i < count; i++) { slice(i); if (i % 14 === 13) yield; }
}

function rimSpokes(s, set, { rim, hub, seed, art, level, L, bold, tag, tagLen, label, deep, decal }) {
  const w = 0.0172, D = rim - 0.0205 - deep, seg = L(96, 60, 40, 24), prof = e => (level < 2
    ? [[e * (w - 0.0030), rim + 0.0052, -e * 0.6, 0.8, 0.25], [e * (w - 0.0004), rim + 0.0056, e * 0.5, 0.86, 0.8], [e * w, rim + 0.0044, e * 0.97, 0.2, 0.9], [e * w, rim - 0.0042, e * 0.98, -0.18, 1], [e * (w - 0.0030), rim - 0.0110 - deep * 0.55, e * (0.90 + deep * 5), -0.43 + deep * 14, 1], [e * 0.0085, D + 0.0014, e * 0.62, -0.78, 1], [e * 0.0052, D, e * 0.22, -0.975, 1], [0, D - 0.0002, 0, -1, 1]]
    : [[e * (w - 0.0060), rim + 0.0054, e * 0.2, 0.98, 0.2], [e * w, rim + 0.002, e, 0, 1], [e * (w - 0.0016), rim - 0.0085 - deep * 0.55, e * 0.93, -0.36, 0.85], ...(deep ? [[e * 0.0085, D + 0.002, e * 0.7, -0.7, 1]] : []), [0, D, e * 0.1, -0.99, 0.7]]);
  set('rim'); if (decal && art) for (const e of [1, -1]) { // dükkân jantı: yazı derin yanağın bütün boyuna yayılır, yarım turda bir okunur (livery.js rimDecal)
    const p = prof(e), low = rim - 0.0118 - deep * 0.72, all = 0.0105 + deep * 0.72; for (const h of [0, 1]) half2(s, p, seg / 2, seed - 0.8 * e + h * Math.PI, (k, a) => [art[0] + (art[2] - art[0]) * (e > 0 ? a : 1 - a), art[1] + (art[3] - art[1]) * Math.max(0, Math.min(1, (p[k][1] - low) / all))]);
  } else for (const e of [1, -1]) { const p = prof(e); if (art && !label) for (const h of [0, 1]) half2(s, p, seg / 2, seed - 0.8 * e + h * Math.PI, (k, a) => [art[0] + (art[2] - art[0]) * (h + (e > 0 ? a : 1 - a)) / 2, art[1] + (art[3] - art[1]) * Math.max(0, Math.min(1, (p[k][1] - (rim - 0.0118)) / 0.0105))]); else s.lathe(p, seg, { a0: seed }); }
  if (label) for (const e of [1, -1]) for (const [at, half, u0, u1] of [[0, tagLen / rim, 0.5, 1], [Math.PI, 0.155, 0, 0.5]]) { // baskılı iki yama: sibopta künye, tam karşısında jantın adı; ikisinin de başı göbeğe bakar
    const p = prof(e).slice(...(level < 2 ? [2, 6] : [1, 4])).map(([x, r, nx, nr]) => [x + e * (level < 2 ? 0.0004 : 0.0013), r - (level < 2 ? 0.0002 : 0.0009), nx, nr, 1]), y0 = p.at(-1)[1], y1 = p[0][1];
    half2(s, p, L(12, 8, 6), seed + VALVE + at - half, (k, a) => { const u = e > 0 ? a : 1 - a, v = (p[k][1] - y0) / (y1 - y0), U = art[0] + (art[2] - art[0]) * (u0 + (u1 - u0) * (1 - u)); return [U, art[1] + (art[3] - art[1]) * (1 - v)]; }, 2 * half);
  } else if (tag && level < 3) { set('tag'); const da = tagLen / rim; for (const e of [1, -1]) half2(s, prof(e).slice(...(level < 2 ? [2, 6] : [1, 4])).map(([x, r, nx, nr]) => [x + e * (level < 2 ? 0.0005 : 0.0016), r - (level < 2 ? 0.0002 : 0.0011), nx, nr, 1]), L(8, 6, 4), seed + VALVE - da, () => [0, 0], 2 * da); } // sibobun dibindeki renkli künye
  const rod = (r0, r1, a, r, q, n, caps) => { const p = k => [0, Math.sin(a) * k, Math.cos(a) * k]; s.rod(p(r0), p(r1), r, q, n, { caps }); };
  if (level < 2) { const a = seed + VALVE; set('steel'); rod(D - 0.034, D + 0.001, a, 0.0028, 0.0028, 8, false); set('anoC'); rod(D - 0.040, D - 0.026, a, 0.0036, 0.0040, 8, true); rod(D - 0.002, D + 0.0005, a, 0.0052, 0.0052, 8, true); } // sibop
  // 32 tel, üç çaprazlı: başlar flanş deliğinde, nipel jant yatağında.
  // Düşük ayarda gerçek incelikteki tel pikselden dar kalır, kopuk noktalara döner: orada daha az, daha kalın tel. [sayı, göbekte ve jantta yarıçap]
  const few = level === 3 ? [16, 0.0034, 0.0046] : bold ? [20, 0.0036, 0.0046] : null, n = few ? few[0] : 32, lace = 6 * TAU / 32, // üç çapraz: göbek deliği jant deliğinden 67.5° ileride/geride; delikler flanşta çift (sol) ve tek (sağ) birimlere düşer
     sides = L(6, 4, 3, 3), rad = few ? few[2] : L(0.00092, 0.00095, SPOKE), root = few ? few[1] : rad, at = (r, t, x) => [x, Math.sin(t) * r, Math.cos(t) * r];
  for (let i = 0; i < n; i++) {
    const e = i % 2 ? -1 : 1, lead = (i >> 1) % 2 ? 1 : -1, a = i / n * TAU + seed, ha = a + lead * lace, fx = e > 0 ? hub.fl : hub.fr, fr = e > 0 ? hub.rl : hub.rr, A = at(fr, ha, fx + lead * 0.0021), B = at(D + (level < 2 ? 0.0002 : 0.0019), a, e * 0.0028), d = B.map((v, k) => v - A[k]), len = Math.hypot(...d), to = q => B.map((v, k) => v - d[k] / len * q);
    set('spoke'); s.rod(A, to(few ? -0.002 : 0.012), root, rad, sides); if (level === 0) { s.rod(at(fr, ha, fx - lead * 0.0021), A, 0.00115, 0.00115, 6, { caps: true }); s.rod(A, A.map((v, k) => v + d[k] / len * 0.014), 0.00115, 0.00098, 6); }
    if (!few) { set('nipple'); s.rod(to(0.0135), B, 0.00165, 0.0019, level < 2 ? 6 : 3, { caps: level === 0 }); }
  }
}
