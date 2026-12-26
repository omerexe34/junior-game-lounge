// Duvar resimlerinin el takımı: düz renkli biçimler, kâğıt kesimi gölge, oyma baskı taraması, fırça izi. Tarayıcının 2B tuvaliyle çizer.
// Her resim 1000 birim boyundadır (eni oranına göre). Duvarda bir teksel yaklaşık 4 birimdir: 10 birimden ince çizgi görünmez.
import { rng } from '../../src/core/math.js';

export const TAU = Math.PI * 2;
/** Şenliğin boya kutusu: bütün resimler bu renklerden çıkar, hepsi aynı elin işi görünsün. */
export const R = {
  murekkep: '#16233f', gece: '#1d3163', lacivert: '#1f3f86', kobalt: '#2a62c9', gok: '#57b8d9', buz: '#a8dbe6', turkuaz: '#17a79b', petrol: '#0f6f74', nane: '#a9dcc6', cam: '#12594f', yaprak: '#4f9a4b', filiz: '#a5c34a',
  krem: '#fbf0d9', kum: '#efcf9a', gunes: '#ffc42e', turuncu: '#f98a26', kiremit: '#c4502c', mercan: '#ef5440', kirmizi: '#b92845', pembe: '#f59bb0', seftali: '#fbb28a', mor: '#5a2a5e', erik: '#8c3463',
};
export const kar = (a, b, t) => { const p = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), [x, y] = [p(a), p(b)]; return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

/** Noktalardan geçen yumuşak eğri, Bézier parçaları olarak. Nokta: [x, y, …] ya da köşe için [x, y, …].k = 1 (kose()). */
export const kose = (x, y, ...o) => Object.assign([x, y, ...o], { k: 1 });
const birim = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
function parcalar(p, kapali) {
  const n = p.length, out = [], al = i => (kapali ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
  const yon = (i, cik) => { const a = al(i - 1), b = al(i), c = al(i + 1); return b.k || (!kapali && (i === 0 || i === n - 1)) ? (cik ? birim(c[0] - b[0], c[1] - b[1]) : birim(b[0] - a[0], b[1] - a[1])) : birim(c[0] - a[0], c[1] - a[1]); };
  for (let i = 0; i < (kapali ? n : n - 1); i++) { const a = al(i), b = al(i + 1), l = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.36, s = yon(i, 1), t = yon(i + 1, 0); out.push([a, [a[0] + s[0] * l, a[1] + s[1] * l], [b[0] - t[0] * l, b[1] - t[1] * l], b]); }
  return out;
}
/** Eğri üstünde sık örnekler: [x, y, w, tx, ty]. w: noktaların üçüncü sayısı, arada yumuşak geçer. */
export function ornek(p, kapali = false, n = 14) {
  const out = []; for (const [a, b, c, d] of parcalar(p, kapali)) for (let i = 0; i < n; i++) { const t = i / n, u = 1 - t, e = t * t * (3 - 2 * t); out.push([u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1], (a[2] ?? 0) + ((d[2] ?? 0) - (a[2] ?? 0)) * e]); }
  if (!kapali) { const s = p[p.length - 1]; out.push([s[0], s[1], s[2] ?? 0]); }
  const m = out.length; for (let i = 0; i < m; i++) { const a = out[kapali ? (i + m - 1) % m : Math.max(0, i - 1)], b = out[kapali ? (i + 1) % m : Math.min(m - 1, i + 1)], [x, y] = birim(b[0] - a[0], b[1] - a[1]); out[i][3] = x; out[i][4] = y; }
  return out;
}

export class Tuval {
  /** env: { createCanvas, Path2D, DOMMatrix }. w, h birim; k: birim başına piksel. */
  constructor(env, w, h, k, tohum = 1) { this.env = env; this.w = w; this.h = h; this.k = k; this.c = env.createCanvas(Math.round(w * k), Math.round(h * k)); this.g = this.c.getContext('2d'); this.g.scale(k, k); this.r = rng(tohum); }
  // --- biçimler (Path2D) ---
  yol(p, kapali = true) { const q = new this.env.Path2D(), s = parcalar(p, kapali); q.moveTo(s[0][0][0], s[0][0][1]); for (const [, b, c, d] of s) q.bezierCurveTo(b[0], b[1], c[0], c[1], d[0], d[1]); if (kapali) q.closePath(); return q; }
  cokgen(...ps) { const q = new this.env.Path2D(); for (const p of ps) { p.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); q.closePath(); } return q; }
  daire(x, y, a, b = a, d = 0) { const q = new this.env.Path2D(); q.ellipse(x, y, a, b, d, 0, TAU); return q; }
  kutu(x, y, w, h, r = 0) { const q = new this.env.Path2D(); if (r) q.roundRect(x, y, w, h, r); else q.rect(x, y, w, h); return q; }
  /** Kalınlığı değişen şerit: [x, y, kalınlık] noktaları. Uçları kendi inceliğiyle biter, yuvarlak istenirse uc: 1. */
  serit(p, uc = 0, n = 14) { const s = ornek(p, false, n), a = [], b = []; for (const [x, y, w, tx, ty] of s) { a.push([x - ty * w / 2, y + tx * w / 2]); b.push([x + ty * w / 2, y - tx * w / 2]); } const q = this.cokgen([...a, ...b.reverse()]); if (uc) for (const e of [s[0], s[s.length - 1]]) { q.moveTo(e[0] + e[2] / 2, e[1]); q.arc(e[0], e[1], e[2] / 2, 0, TAU); } return q; }
  halka(x, y, r0, r1) { const q = new this.env.Path2D(); q.arc(x, y, r1, 0, TAU); q.moveTo(x + r0, y); q.arc(x, y, r0, 0, TAU, true); return q; }
  dilim(x, y, r0, r1, a0, a1) { const q = new this.env.Path2D(); q.arc(x, y, r1, a0, a1); q.arc(x, y, r0, a1, a0, true); q.closePath(); return q; }
  birles(...ps) { const q = new this.env.Path2D(); for (const p of ps) q.addPath(p); return q; }
  tasi(p, { x = 0, y = 0, s = 1, sx = s, sy = s, a = 0 }) { const q = new this.env.Path2D(); q.addPath(p, new this.env.DOMMatrix().translate(x, y).rotate(a * 180 / Math.PI).scale(sx, sy)); return q; }
  // --- boyama ---
  dol(p, renk, alfa = 1) { const g = this.g; g.globalAlpha = alfa; g.fillStyle = renk; g.fill(p); g.globalAlpha = 1; return p; }
  ciz(p, renk, kal, alfa = 1) { const g = this.g; g.globalAlpha = alfa; g.strokeStyle = renk; g.lineWidth = kal; g.lineJoin = g.lineCap = 'round'; g.stroke(p); g.globalAlpha = 1; return p; }
  /** Yalnız biçimin içinde çizer. */
  icinde(p, f) { const g = this.g; g.save(); g.clip(p); f(this); g.restore(); return this; }
  /** Işıktan uzak kenarda hilal: biçimden, (dx, dy) kadar kaymış kendisi çıkarılır. Işık her resimde sol üsttendir. */
  golge(p, renk, dx = -14, dy = -14, alfa = 1) { this.icinde(p, () => { const q = new this.env.Path2D(); q.rect(-1e4, -1e4, 3e4, 3e4); q.addPath(p, new this.env.DOMMatrix().translate(dx, dy)); const g = this.g; g.globalAlpha = alfa; g.fillStyle = renk; g.fill(q, 'evenodd'); g.globalAlpha = 1; }); return p; }
  /** Oyma baskı çizgileri: gölgenin sınırından ışığa doğru incelerek biten tarama. */
  tara(p, renk, { dx = -26, dy = -26, aci = -0.9, ara = 26, n = 5, adim = 0.42, dolu = 0.62 } = {}) {
    for (let i = 0; i < n; i++) { const f = 1 + i * adim, d = dolu * (1 - i / n) ** 0.8; this.icinde(p, () => this.icinde(this.cizgiler(aci, ara, d, 11), () => this.golge(p, renk, dx * f, dy * f))); } return p;
  }
  /** Bütün tuvali kaplayan koşut çizgiler, tek biçim olarak. */
  cizgiler(aci, ara, dolu = 0.5, tohum = 5) { const q = new this.env.Path2D(), L = Math.hypot(this.w, this.h) + 200, c = Math.cos(aci), s = Math.sin(aci), z = rng(tohum), X = this.w / 2, Y = this.h / 2; for (let d = -L / 2; d < L / 2; d += ara) { const o = d + (z() - 0.5) * ara * 0.18, w = ara * dolu / 2, a = [[-L, o - w], [L, o - w], [L, o + w], [-L, o + w]].map(([u, v]) => [X + u * c - v * s, Y + u * s + v * c]); a.forEach(([x, y], i) => (i ? q.lineTo(x, y) : q.moveTo(x, y))); q.closePath(); } return q; }
  /** Yol boyunca ince çizgi demeti (kaş, saç, su): p noktalarının yana kaydırılmış kopyaları. */
  demet(p, n, ara, renk, kal, alfa = 1) { for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * ara, s = ornek(p); this.dol(this.serit(s.filter((_, j) => j % 7 === 0 || j === s.length - 1).map(([x, y, , tx, ty], j, a) => [x - ty * o, y + tx * o, kal * Math.sin(Math.PI * (0.06 + 0.88 * j / (a.length - 1)))])), renk, alfa); } }
  noktalar(p, renk, ara, r, { sasirt = 0.5, kay = 0, alfa = 1 } = {}) { this.icinde(p, () => { const q = new this.env.Path2D(); let i = 0; for (let y = kay; y < this.h + ara; y += ara * 0.87, i++) for (let x = (i % 2) * ara * sasirt; x < this.w + ara; x += ara) { q.moveTo(x + r, y); q.arc(x, y, r, 0, TAU); } this.dol(q, renk, alfa); }); return p; }
  /** Fırça darbeleri: biçimin içinde yakın tonda uzun izler. renkler: seçilecek tonlar. */
  firca(p, renkler, { n = 60, aci = -0.12, uz = [120, 340], kal = [10, 34], alfa = 0.5, alan = [0, 0, this.w, this.h] } = {}) {
    const z = this.r; this.icinde(p, () => { for (let i = 0; i < n; i++) { const x = alan[0] + z() * (alan[2] - alan[0]), y = alan[1] + z() * (alan[3] - alan[1]), a = aci + (z() - 0.5) * 0.24, L = uz[0] + z() * (uz[1] - uz[0]), w = kal[0] + z() * (kal[1] - kal[0]), c = Math.cos(a) * L / 2, s = Math.sin(a) * L / 2, b = (z() - 0.5) * L * 0.08; this.dol(this.serit([[x - c, y - s, w * 0.35], [x - c * 0.5 - s * 0.05, y - s * 0.5 + b, w], [x + c * 0.4, y + s * 0.4 + b, w * 0.9], [x + c, y + s, w * 0.12]], 0, 6), renkler[Math.floor(z() * renkler.length)], alfa * (0.5 + z() * 0.5)); } }); return p;
  }
  sicrat(x, y, r, renk, n = 30, buyuk = 7) { const z = this.r, q = new this.env.Path2D(); for (let i = 0; i < n; i++) { const a = z() * TAU, d = r * Math.sqrt(z()), s = buyuk * (0.35 + 0.65 * z() ** 2); q.moveTo(x + Math.cos(a) * d + s, y + Math.sin(a) * d); q.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, s, 0, TAU); } return this.dol(q, renk); }
  // --- şenliğin ortak süsleri ---
  /** İç içe renk halkaları: göğün ışığı güneşten dışa doğru koyulaşır. halkalar: [yarıçap, renk] dıştan içe. */
  gokhalka(x, y, halkalar, tohum = 3) { const z = rng(tohum); for (const [r, renk] of halkalar) { const f = [z() * 6, z() * 6], p = []; for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, q = r * (1 + 0.012 * Math.sin(a * 5 + f[0]) + 0.008 * Math.sin(a * 9 + f[1])); p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } this.dol(this.yol(p), renk); } }
  /** Dalga kuşağı: üst kenarı kabaran su, tepesi köpük çizgili. Dönen yol kırpmak için. */
  dalga(y, gen, boy, faz, renk, { alt = this.h + 40, kopuk = null, kal = 14, golge = null, x0 = -40, x1 = this.w + 40, sivri = 0.6 } = {}) {
    const f = x => { const t = (x / boy + faz) % 1, u = t < 0 ? t + 1 : t; return y - gen * (sivri * Math.abs(Math.sin(u * Math.PI)) ** 0.8 + (1 - sivri) * (0.5 - 0.5 * Math.cos(u * TAU))); }, ust = []; for (let x = x0; x <= x1; x += boy / 16) ust.push([x, f(x)]);
    const p = this.cokgen([...ust, [x1, alt], [x0, alt]]); this.dol(p, renk); if (golge) this.icinde(p, () => { const q = this.cokgen([...ust.map(([x, v]) => [x, v + kal * 2.6]), [x1, alt], [x0, alt]]); void q; this.dol(this.cokgen([...ust.map(([x, v]) => [x, v + gen * 0.62 + 22 + 10 * Math.sin(x / 37)]), [x1, alt], [x0, alt]]), golge); });
    if (kopuk) this.dol(this.serit(ust.filter((_, i) => i % 2 === 0).map(([x, v], i) => [x, v, kal * (0.75 + 0.35 * Math.sin(i * 1.7))]), 0, 3), kopuk); return p;
  }
  /** Bisiklet tekeri: lastik, jant, teller, göbek. */
  teker(x, y, r, { lastik = R.murekkep, jant = R.krem, tel = R.krem, ic = null, a = 0, n = 14, b = r, gobek = R.turuncu, d = 0 } = {}) {
    const g = this.g; g.save(); g.translate(x, y); g.rotate(d); g.scale(b / r, 1); if (ic) this.dol(this.daire(0, 0, r * 0.8), ic); this.dol(this.halka(0, 0, r * 0.8, r), lastik); this.dol(this.halka(0, 0, r * 0.7, r * 0.79), jant);
    for (let i = 0; i < n; i++) { const u = a + i / n * TAU, v = u + (i % 2 ? 0.3 : -0.3); this.dol(this.serit([[Math.cos(v) * r * 0.12, Math.sin(v) * r * 0.12, r * 0.032], [Math.cos(u) * r * 0.72, Math.sin(u) * r * 0.72, r * 0.032]], 0, 2), tel); }
    this.dol(this.daire(0, 0, r * 0.15), lastik); this.dol(this.daire(0, 0, r * 0.085), gobek); g.restore();
  }
  /** Kırlangıç: gövde, iki kanat, çatal kuyruk. s: kanat açıklığının yarısı, a: gidiş yönü, k: kanat açısı (-1 aşağı … 1 yukarı). */
  kirlangic(x, y, s, a = 0, { ust = R.murekkep, alt = R.krem, gerdan = R.mercan, k = 0.6, ayna = 1 } = {}) {
    const g = this.g; g.save(); g.translate(x, y); g.rotate(a); g.scale(s / 100, s / 100 * ayna);
    const uzak = this.yol([kose(20, -4), [8, -30 - 22 * k], [-22, -74 - 20 * k], kose(-62, -104 - 12 * k), [-30, -52 - 14 * k], [-12, -16], kose(-6, 0)]), kuyruk = this.yol([kose(-30, -8), [-62, -14], kose(-116, -30), [-80, -2], [-66, 2], [-82, 8], kose(-112, 30), [-60, 16], kose(-28, 10)]), govde = this.yol([kose(62, -2), [48, -14], [18, -17], [-20, -12], kose(-46, 0), [-16, 15], [20, 15], [46, 8]]), kanat = this.yol([kose(26, -2), [22, 26 + 10 * k], [-6, 66 + 16 * k], kose(-50, 112 + 8 * k), [-34, 58 + 10 * k], [-22, 24], kose(-14, 4)]);
    this.dol(uzak, kar(ust, R.kobalt, 0.35)); this.dol(kuyruk, ust); this.dol(govde, ust); this.icinde(govde, () => this.dol(this.yol([kose(70, 0), [30, 2], [-10, 5], kose(-50, 4), kose(-40, 30), kose(60, 30)]), alt)); this.dol(this.daire(44, 3, 11, 8), gerdan); this.dol(kanat, ust); this.dol(this.serit([[14, 14, 3], [-4, 48, 7], [-34, 92, 2]], 0, 6), kar(ust, R.gok, 0.45)); this.dol(this.daire(48, -6, 2.6), alt); g.restore();
  }
  /** Yaprak: yarısı koyu, damarı açık. (x, y) sapın dibi, uz boyu, a yönü, en eni. */
  yaprak(x, y, uz, a, en, renk, koyu, damar, egim = 0.12) {
    const g = this.g; g.save(); g.translate(x, y); g.rotate(a); const e = uz * egim, p = this.yol([kose(0, 0), [uz * 0.28, -en / 2 + e * 0.6], [uz * 0.66, -en * 0.4 + e], kose(uz, e * 0.6), [uz * 0.66, en * 0.42 + e], [uz * 0.28, en / 2 + e * 0.6]]), orta = [[0, 0, en * 0.1], [uz * 0.45, e, en * 0.07], [uz * 0.97, e * 0.6, en * 0.02]];
    this.dol(p, renk); this.icinde(p, () => { this.dol(this.cokgen([...ornek(orta).map(s => [s[0], s[1]]), [uz, en * 2], [0, en * 2]]), koyu); for (let i = 1; i < 6; i++) { const t = i / 6.4, X = uz * t, Y = e * Math.sin(Math.min(1, t * 2) * Math.PI / 2) * (t > 0.5 ? 1 - (t - 0.5) * 0.6 : 1); for (const s of [-1, 1]) this.dol(this.serit([[X, Y, en * 0.05], [X + uz * 0.1, Y + s * en * 0.26, en * 0.045], [X + uz * 0.17, Y + s * en * 0.6, en * 0.01]], 0, 5), damar, 0.75); } }); this.dol(this.serit(orta, 0, 8), damar); g.restore(); return p;
  }
  /** Küp ev: ışıklı yüz, gölgeli yan, küçük çatı, birkaç pencere. (x, y) sol üst köşe. */
  ev(x, y, w, h, duvar, cati, pencere = R.gece, egri = 1) {
    this.dol(this.kutu(x, y, w, h), duvar); this.dol(this.kutu(x + w * 0.66, y, w * 0.34 + 1, h), kar(duvar, R.erik, 0.36)); const t = w * 0.36 * egri;
    if (egri) { this.dol(this.cokgen([[x - w * 0.09, y + w * 0.04], [x + w * 0.4, y - t], [x + w * 1.09, y + w * 0.04]]), cati); this.dol(this.cokgen([[x + w * 0.4, y - t], [x + w * 1.09, y + w * 0.04], [x + w * 0.64, y + w * 0.04]]), kar(cati, R.mor, 0.42)); } else this.dol(this.kutu(x - w * 0.05, y - w * 0.08, w * 1.1, w * 0.13), cati);
    for (let v = w * 0.24; v < h - w * 0.22; v += w * 0.46) for (const u of [0.13, 0.4]) this.dol(this.kutu(x + w * u, y + v, w * 0.155, w * 0.24, w * 0.03), pencere);
  }
  /** Köpük: yol boyunca kabarcık kabarcık. p: [x, y, yarıçap]; alt renk aşağı kaymış ikinci kattır. */
  kopuk(p, renk, alt, { sik = 0.9, kay = [6, 16], tohum = 4 } = {}) { const z = rng(tohum), s = ornek(p), q = new this.env.Path2D(); let yol = 0, o = s[0]; const at = ([x, y, w]) => { const r = w * (0.72 + z() * 0.5), a = z() * TAU, d = w * 0.22; q.moveTo(x + Math.cos(a) * d + r, y + Math.sin(a) * d); q.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r, 0, TAU); }; at(o); for (const e of s) { yol += Math.hypot(e[0] - o[0], e[1] - o[1]); o = e; if (yol > e[2] * sik) { yol = 0; at(e); } } if (alt) this.dol(this.tasi(q, { x: kay[0], y: kay[1] }), alt); return this.dol(q, renk); }
  /** Kalıptan sürücü (kalip.js): önce koyu dış çizgi, sonra renkler. boy: kalıbın birim eni; renk: { aile: [gölge, ışık] }. */
  surucu(K, x, y, en, { ayna = false, a = 0, renk = {}, kontur = 9, dis = R.murekkep, govde = null } = {}) {
    const g = this.g, s = en / K.w, C = { ...SURUCU, ...renk }, P = ps => this.cokgen(...ps); g.save(); g.translate(x, y); g.rotate(a); g.scale(ayna ? -s : s, s); g.translate(-K.w / 2, -K.h / 2);
    const sil = P(K.sil); if (kontur) { g.strokeStyle = dis; g.lineWidth = kontur / s * 2; g.lineJoin = 'round'; g.stroke(sil); } g.fillStyle = dis; g.fill(sil, 'evenodd'); if (!govde) for (const [n, t, ps] of K.kat) { const c = C[n][Math.min(t, C[n].length - 1)]; if (c) { g.fillStyle = c; g.fill(P(ps), 'evenodd'); } } g.restore();
  }
}
/** Sürücünün boyası: [gölge, ışık] (mürekkep için [zemin, zemin, parıltı]). */
export const SURUCU = { ink: [R.murekkep, R.murekkep, '#33497a'], frame: [R.petrol, '#1fb5a8'], accent: [R.kiremit, R.turuncu], jersey: ['#e58f16', R.gunes], blue: [R.lacivert, R.kobalt], cream: ['#d8bd92', R.krem], skin: ['#a65a39', '#dd935f'], sole: ['#8a5a2c', '#c98f4c'] };

/** Resmin kendi boya dokusu: kenarlar elin titremesiyle oynar, geniş renkler fırça yönünde dalgalanır, seyrek nokta ve çizik. Tuvalin pikselleri üstünde çalışır. */
export function bitir(T, { aci = -0.1, titre = 1, doku = 1, tohum = 9 } = {}) {
  const { c, g, k } = T, W = c.width, H = c.height, im = g.getImageData(0, 0, W, H), S = im.data, out = new Uint8ClampedArray(S.length), z = rng(tohum), N = 256, G = new Float32Array(N * N); for (let i = 0; i < G.length; i++) G[i] = z() * 2 - 1;
  const n2 = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (p, r) => G[((r & 255) << 8) | (p & 255)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  const ca = Math.cos(aci), sa = Math.sin(aci);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const X = x / k, Y = y / k, u = X * ca + Y * sa, v = -X * sa + Y * ca;
    // kenar: geniş salınım + fırça kılının bıraktığı kısa tırtık
    const wx = (n2(X / 46, Y / 46) * 3.2 + n2(u / 26 + 40, v / 5) * 1.7) * titre * k, wy = (n2(X / 46 + 90, Y / 46) * 3.2 + n2(u / 26 + 9, v / 5 + 70) * 1.1) * titre * k;
    const fx = Math.max(0, Math.min(W - 1.001, x + wx)), fy = Math.max(0, Math.min(H - 1.001, y + wy)), i0 = fx | 0, j0 = fy | 0, a = fx - i0, b = fy - j0, o = (y * W + x) * 4, p = (j0 * W + i0) * 4, q = i0 + 1 < W ? 4 : 0, r = j0 + 1 < H ? W * 4 : 0;
    const w0 = (1 - a) * (1 - b) * S[p + 3], w1 = a * (1 - b) * S[p + q + 3], w2 = (1 - a) * b * S[p + r + 3], w3 = a * b * S[p + q + r + 3], A = w0 + w1 + w2 + w3; if (A < 0.5) continue;
    // ton: uzun fırça izi, geniş bulut, ince grenli yüzey
    const iz = n2(u / 210, v / 8) * 0.55 + n2(u / 90 + 31, v / 3.6 + 17) * 0.35, bulut = n2(X / 170 + 5, Y / 130 + 8), gren = G[((y * 7 + 13) & 255) * 256 + ((x * 3) & 255)] * 0.3, m = 1 + (iz * 0.055 + bulut * 0.035 + gren * 0.03) * doku, e = (iz * 5 + bulut * 6) * doku;
    for (let ch = 0; ch < 3; ch++) out[o + ch] = ((w0 * S[p + ch] + w1 * S[p + q + ch] + w2 * S[p + r + ch] + w3 * S[p + q + r + ch]) / A) * m + (ch === 0 ? e : ch === 2 ? -e : 0) * 0.35;
    out[o + 3] = A;
  }
  im.data.set(out); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.putImageData(im, 0, 0); g.restore(); return T;
}
