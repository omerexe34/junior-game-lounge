/**
 * Boya deseni atlası. Kanallar: R keskin kenarlı ikinci renk, G yazı, B yumuşak geçiş (ikinci renge solma).
 * Sol yarı bisikletin sol yanı, sağ yarı sağ yanı. Kadro ve çatal yandan izdüşümle boyanır; lastik yanağı ve jant yazısı açılmış şerittir.
 * Çizim metre cinsindendir: her yan, bisiklete o yandan bakıldığı gibi çizilir (sol yanda ön taraf solda kalır).
 */
import * as THREE from 'three';
import { onceTexture } from '../core/release.js';
import { finish } from '../core/slice.js';
import { inkUv, legUv, paintLeg } from './fork-art.js';
import { CAP, GLYPH, HEAVY, LOGO } from './logos.js';
import { MARK } from './marks.js';
import { extrasArt, stickerArt } from './ek-art.js';

export const W = 1024, H = 512, HW = W / 2;
// Satırlar (piksel): kadro, çatal bacağı, lastik yanağı, jant
const ROW = { frame: [0, 380], fork: [382, 60], wall: [444, 40], rim: [486, 24] };
/** Atlasta bunun altı (v) çatal bacağıdır: yarısı köşesinde yazar, yazısı öne bakan yüzde solmaz. */
export const STRIP = (1 - (ROW.fork[0] - 1) / H).toFixed(4);
const box = ([y, h]) => [2 / W, 1 - (y + h - 1) / H, 1 - 2 / W, 1 - (y + 1) / H];
export const ART = { wall: box(ROW.wall), rim: box(ROW.rim) };

/** Kadro ve çatal için köşe uv'si. o: ölçü seti, leg: baskının yattığı bacak yarıçapı. */
export function sideMap(o, leg = 0.0255) {
  const z1 = Math.max(o.head0[1], o.head1[1]) + 0.075, z0 = o.axleR[1] - 0.075, y0 = o.bb[0] - 0.085, s = Math.min((HW - 8) / (z1 - z0), (ROW.frame[1] - 4) / (o.head1[0] + 0.06 - y0)), fs = (HW - 8) / (o.a2c - 0.02), [fy, fh] = ROW.fork;
  return {
    s, z0, z1, y0, fs,
    frame: (x, y, z) => [(4 + (z1 - z) * s) / W, 1 - (ROW.frame[0] + ROW.frame[1] - 2 - (y - y0) * s) / H],
    leg: legUv(o, leg, [0, fy, HW, fh], W, H), legInk: inkUv([0, fy, HW, fh], W, H), blank: [1.5 / W, 1 - (fy + fh / 2) / H], // atlasın hep boş kalan kenarı
    /** Alt bacak: boyuna konum yatay, z dikey; iç yüzler yazısız satıra düşer. */
    fork: (x, y, z, nx) => { const dy = y - o.S0[0], dz = z - o.S0[1], a = dy * o.up[0] + dz * o.up[1], f = dy * o.fwd[0] + dz * o.fwd[1] - o.legZ, inner = Math.abs(x) < o.legX - 0.001; void nx; return [(x < 0 ? 0.5 : 0) + (4 + Math.max(0, Math.min(o.a2c - 0.02, o.a2c - 0.03 - a)) * fs) / W, 1 - (fy + (inner ? 1.5 : Math.max(2, Math.min(fh - 2, fh / 2 + f * fs * 0.9)))) / H]; },
  };
}

const PATHS = new Map(), P2 = d => { let p = PATHS.get(d); if (!p) PATHS.set(d, p = new Path2D(d)); return p; };

/** Boru ekseni: orta göbeğe göre [y, z] noktalarından (arkadan öne) geçen düzgün eğri; yay uzunluğuyla (m) okunur, uçlarda düz uzar. */
export class Axis {
  constructor(o, pts) {
    const P = pts.map(p => [o.bb[0] + p[0], o.bb[1] + p[1]]), Q = this.q = [], n = P.length, g = i => P[Math.max(0, Math.min(n - 1, i))], N = 8;
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < N + (i === n - 2); k++) { const t = k / N, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2), f = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3); Q.push([f(0), f(1), 0]); }
    for (let i = 1; i < Q.length; i++) Q[i][2] = Q[i - 1][2] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); this.len = Q[Q.length - 1][2];
  }
  /** s boyundaki noktanın n kadar yukarısı (eksene dik) -> [y, z]. */
  at(s, n = 0) { const Q = this.q; let i = 1; while (i < Q.length - 1 && Q[i][2] < s) i++; const a = Q[i - 1], b = Q[i], L = b[2] - a[2] || 1e-6, t = (s - a[2]) / L, ty = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L; return [a[0] + (b[0] - a[0]) * t + tz * n, a[1] + (b[1] - a[1]) * t - ty * n]; }
}
/** Harf yolunu mutlak komutlara açar; uzun düzlükler eğriye uysun diye bölünür. */
const SEGS = new Map();
function segments(d) {
  let r = SEGS.get(d); if (r) return r; r = []; let x = 0, y = 0, sx = 0, sy = 0; const to = (nx, ny) => { const n = Math.ceil(Math.hypot(nx - x, ny - y) / 40) || 1; for (let i = 1; i <= n; i++) r.push([1, x + (nx - x) * i / n, y + (ny - y) * i / n]); x = nx; y = ny; };
  for (const m of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const a = (m[2].match(/-?\d*\.?\d+/g) || []).map(Number), k = m[1];
    if (k === 'M') { x = sx = a[0]; y = sy = a[1]; r.push([0, x, y]); } else if (k === 'l') to(x + a[0], y + a[1]); else if (k === 'h') to(x + a[0], y); else if (k === 'v') to(x, y + a[0]);
    else if (k === 'q') { r.push([2, x + a[0], y + a[1], x + a[2], y + a[3]]); x += a[2]; y += a[3]; } else if (k === 'c') { r.push([3, x + a[0], y + a[1], x + a[2], y + a[3], x + a[4], y + a[5]]); x += a[4]; y += a[5]; } else if (k === 'z') { to(sx, sy); r.push([4]); }
  }
  SEGS.set(d, r); return r;
}

/** Tek yanın çizim yüzeyi. Koordinatlar metre; u: ekranda sağa, v: yukarı. */
class Side {
  constructor(g, o, M, left) { Object.assign(this, { g, o, M, left }); }
  /** (y, z) noktasını atlas pikseline çevirir. */
  px(y, z) { const { M, left } = this, u = (M.z1 - z) * M.s + 4; return [left ? u : HW + u, ROW.frame[0] + ROW.frame[1] - 2 - (y - M.y0) * M.s]; }
  poly(pts, ch = '#f00') { const g = this.g; g.fillStyle = ch; g.beginPath(); pts.forEach((p, i) => { const [x, y] = this.px(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); }
  line(pts, w, ch = '#f00') { const g = this.g; g.strokeStyle = ch; g.lineWidth = w * this.M.s; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.beginPath(); pts.forEach((p, i) => { const [x, y] = this.px(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  /** a'dan b'ye giden yumuşak geçiş (0 -> 1), bütün kadroda. */
  fade(a, b, ch = '0,0,255') { const g = this.g, [x0, y0] = this.px(...a), [x1, y1] = this.px(...b), k = g.createLinearGradient(x0, y0, x1, y1); for (let i = 0; i <= 8; i++) { const t = i / 8, v = t * t * (3 - 2 * t); k.addColorStop(t, `rgba(${ch},${v})`); } g.fillStyle = k; const x = this.left ? 0 : HW; g.fillRect(x, ROW.frame[0], HW, ROW.frame[1]); }
  /** Yumuşak geçiş yalnız verilen çokgenin içinde. */
  within(pts, fn) { const g = this.g; g.save(); g.beginPath(); pts.forEach((p, i) => { const [x, y] = this.px(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.clip(); fn(); g.restore(); }
  /** Boru boyunca s0..s1, eksenden n0..n1 uzaklıkta şerit. slant: üst kenarın öne kayması (n başına), taper: s1 ucunda kalan genişlik oranı. */
  ribbon(A, s0, s1, n0, n1, { slant = 0, taper = 1, ch } = {}) { const P = [], N = Math.max(1, Math.ceil(Math.abs(s1 - s0) / 0.03)), m = (n0 + n1) / 2; for (let i = 0; i <= N; i++) { const t = i / N, n = m + (n0 - m) * (1 + (taper - 1) * t); P.push(A.at(s0 + (s1 - s0) * t + slant * n, n)); } for (let i = N; i >= 0; i--) { const t = i / N, n = m + (n1 - m) * (1 + (taper - 1) * t); P.push(A.at(s0 + (s1 - s0) * t + slant * n, n)); } this.poly(P, ch); }
  /** Boyanın gölgesi: eksenden n uzakta, yarı genişliği w olan, kenarı ve iki ucu yumuşak koyu bant; k: ortadaki koyuluk (0..1). Her rengi kendi tonunda koyultur. Desenin en sonunda çizilir. */
  shade(A, s0, s1, n, w, k, end = 0.05) { const g = this.g, N = 9, ch = `rgba(0,0,0,${1 - (1 - k) ** (1 / N)})`; g.save(); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < N; i++) { const q = 1 - i / N, e = end * i / N; this.ribbon(A, s0 + e, s1 - e, n - w * q, n + w * q, { ch }); } g.restore(); }
  /** Eksenin (s, n) noktasına oturan küçük şekil; noktalar [ileri, yukarı] metre. */
  shape(A, s, n, pts, ch) { this.poly(pts.map(([u, v]) => A.at(s + u, n + v)), ch); }
  /** Şeklin içini boyadan temizler. */
  hole(A, s, n, pts) { const g = this.g; g.save(); g.globalCompositeOperation = 'source-over'; this.shape(A, s, n, pts, '#000'); g.restore(); }
  dot(A, s, n, r, ch = '#f00') { const g = this.g, [x, y] = this.px(...A.at(s, n)); g.fillStyle = ch; g.beginPath(); g.arc(x, y, r * this.M.s, 0, 7); g.fill(); }
  /** Boru eksenine oturup onunla kıvrılan yazı; her yanda soldan sağa okunur. at: yazı ortasının yeri (m, arkadan), h: büyük harf boyu, off: eksenden yukarı. */
  along(what, A, at, h, { off = 0, ch = '#0f0', stretch = 1, slant = 0, ink = 0 } = {}) { // ink: küçük atlasta ince harfin çevresine eklenen kalem (piksel), uzaktan da okunsun
    const g = this.g, k = h / CAP, run = compose(what, true), w = run.w * k * stretch, left = this.left, q = (x, y) => { const n = -y * k - h / 2 + off, u = x * k * stretch - y * k * slant - w / 2; return this.px(...A.at(left ? at - u : at + u, n)); };
    g.fillStyle = ch; for (const [d, dx] of run.list) { g.beginPath(); for (const c of segments(d)) { if (c[0] === 4) { g.closePath(); continue; } const p = q(c[1] + dx, c[2]); if (c[0] === 0) g.moveTo(...p); else if (c[0] === 1) g.lineTo(...p); else if (c[0] === 2) g.quadraticCurveTo(...p, ...q(c[3] + dx, c[4])); else g.bezierCurveTo(...p, ...q(c[3] + dx, c[4]), ...q(c[5] + dx, c[6])); } g.fill(); if (ink && g.getTransform().a < 2) { g.strokeStyle = ch; g.lineWidth = ink; g.stroke(); } }
  }
}
/** Yazı: marka ya da amblem adı (MARK, LOGO) ya da harf harf dizilen metin. -> { w, list: [[yol, x]] } */
function compose(what, heavy) {
  const l = MARK[what] || LOGO[what]; if (l) return { w: l[0], list: [[l[1], 0]] }; let x = 0; const list = []; for (const c of what.toUpperCase()) { if (c === ' ') { x += CAP * 0.42; continue; } const g = heavy && HEAVY[c] || GLYPH[c]; if (!g) continue; list.push([g[1], x]); x += g[0] + CAP * 0.04; } return { w: x, list };
}
function strip(g, what, x, y, w, h, { size = 0.62, stretch = 1, ch = '#0f0', heavy = false } = {}) { const r = compose(what, heavy), k = h * size / CAP, W0 = r.w * k * stretch, s = Math.min(1, w / W0); g.save(); g.translate(x + (w - W0 * s) / 2, y + h * (0.5 + size * 0.5)); g.scale(k * stretch * s, k); g.fillStyle = ch; for (const [d, dx] of r.list) { g.translate(dx, 0); g.fill(P2(d)); g.translate(-dx, 0); } g.restore(); }

/** Atlası yumuşatır: 1.2 piksellik geçiş, gölgelendiricide keskinleştirilince yakından da pürüzsüz kenar verir. */
function soften(g) { if ('filter' in g) { const c = document.createElement('canvas'); c.width = g.canvas.width; c.height = g.canvas.height; g.setTransform(1, 0, 0, 1, 0, 0); const k = c.getContext('2d', g.getContextAttributes?.()); k.drawImage(g.canvas, 0, 0); g.globalCompositeOperation = 'copy'; g.filter = 'blur(0.9px)'; g.drawImage(c, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'source-over'; c.width = 0; } }

/**
 * o: ölçü seti, art(side, o): kadro deseni, kit: { tire, rimText, forkText }
 * scale: çözünürlük çarpanı (vitrin 2, telefon 1). Canvas yoksa (testler) null döner.
 */
export const paintLivery = (...a) => finish(liverySteps(...a));
/** Aynısı, üreteç olarak (core/slice.js). */
export function* liverySteps(o, art, kit, scale = 1) {
  if (typeof document === 'undefined' || typeof Path2D === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = W * scale; c.height = H * scale; const g = c.getContext('2d', { willReadFrequently: scale < 0.5 }), /* uzak ağ bunu geri okur: ekran kartında çizilseydi okurken kare beklerdi */ M = sideMap(o); g.scale(scale, scale); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
  for (const left of [true, false]) { g.save(); g.beginPath(); g.rect(left ? 0 : HW, 0, HW, ROW.frame[1]); g.clip(); const q = new Side(g, o, M, left); art(q, o); if (kit.ek?.cikartma) stickerArt(q, o, kit.ek.cikartma); g.restore(); yield; }
  // Çatal: yazı iki yanda da bacak boyunca yukarıdan aşağıya okunur; atlasta aşağı = ileri olduğundan sağ yarı düşeyde aynalı
  const [fy, fh] = ROW.fork; if (o.fork.print) for (const left of [true, false]) paintLeg(g, left, [left ? 0 : HW, fy, HW, fh], o, kit.forkText); else for (const left of [true, false]) { g.save(); g.beginPath(); g.rect(left ? 0 : HW, fy, HW, fh); g.clip(); if (!left) { g.translate(0, 2 * fy + fh); g.scale(1, -1); } forkArt(g, left ? 0 : HW, fy, HW, fh, kit, M, o); g.restore(); }
  wallArt(g, kit.tire, kit.whole); if (kit.rimDecal) rimDecal(g, kit.rimText, kit.rimDecal); else rimArt(g, kit.rimText, kit.rimTag);
  g.globalCompositeOperation = 'source-over'; if (kit.ek) extrasArt(g, kit.ek, strip); yield; soften(g); yield;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; return onceTexture(t); // boya değişince yeni tuval açılır
}
/** Bacakta: keçenin altında amblem ile model (40), aşağıda bacağı dolduran marka, en altta küçük yol. Ad kelime kelime okunur: 'Rox 40 203', 'Rokko Welter 200'. */
function forkArt(g, x, y, w, h, kit, M, o) {
  const x0 = x + 4 + (o.a2c - 0.03 - kit.forkLen + 0.024) * M.fs, L = (kit.forkLen - 0.125) * M.fs, T = kit.forkText.split(' '), travel = T.length > 1 ? T.pop() : '', cy = y + h * 0.5, model = T.slice(1), num = /^\d/.test(model[0] || ''), top = model.map(t => [markOf(t), num ? 0.36 : 0.22, 0.2]);
  if (/^rox$/i.test(T[0])) top.unshift(['shard', num ? 0.36 : 0.24, 0.14]); line(g, top, x0, cy, L * 0.34, h); line(g, [[markOf(T[0]), 0.52, 0]], x0 + L * 0.42, cy, L * 0.46, h);
  strip(g, travel, x0 + L * 0.90, y, L * 0.10, h, { size: 0.15, stretch: 1.1 });
}
const markOf = t => (MARK[t.toLowerCase()] ? t.toLowerCase() : t);
/** Yan yana yazılar, ortaları cy'de: [ne, boy (şeridin yüksekliğine oran), ardındaki boşluk]. Sığmazsa hepsi birlikte küçülür. */
function line(g, run, x, cy, w, h) {
  const R = run.map(([t, k, gap]) => [compose(t, true), k * h, gap * h]), all = R.reduce((q, [r, k, e], i) => q + r.w * k / CAP + (i < R.length - 1 ? e : 0), 0), s = Math.min(1, w / all);
  for (const [r, k, e] of R) { const q = k * s / CAP; g.save(); g.translate(x, cy + k * s / 2); g.scale(q, q); g.fillStyle = '#0f0'; for (const [d, dx] of r.list) { g.translate(dx, 0); g.fill(P2(d)); g.translate(-dx, 0); } g.restore(); x += r.w * q + e * s; }
}
/** Yanak: marka sibobun hizasında (şeridin ortası) iri, modeli ve ölçüsü çeyrek tur ötede küçük. 'Maxima Spear · 29' */
function wallArt(g, text, whole) {
  const [name, size = ''] = text.split(' · '), T = name.split(' '), first = markOf(T[0]), known = first !== T[0], [y, h] = ROW.wall, put = (t, u, k, st) => strip(g, t, W * u - W * 0.12, y, W * 0.24, h, { size: k, stretch: st });
  if (whole === 'marka') { put(T[0], 0.25, 0.42, 1.05); put(T[0], 0.75, 0.42, 1.05); strip(g, T.slice(1).join(' '), W * 0.45, y, W * 0.10, h, { size: 0.26, stretch: 1.1, ch: '#f00' }); strip(g, size + ' x 2.4', W * 0.95, y, W * 0.05, h, { size: 0.16, stretch: 0.8, ch: '#f00' }); return; } // yalnız marka, iri ve beyaz
  if (whole === 'model') { g.save(); g.translate(W * 0.5, 2 * y + h); g.scale(-1, -1); const m = T.slice(1).join('').toLowerCase(); put(MARK[m] ? m : T.slice(1).join(' '), 0.25, 0.36, 1.0); g.fillStyle = '#0f0'; for (const i of [0, 1, 2]) g.fillRect(W * 0.328 + i, y + h * (0.36 + i * 0.12), W * (0.022 - i * 0.005), h * 0.055); g.restore(); const b = MARK[first + 'g'] ? first + 'g' : first; put(b, 0.742, 0.41, 1.12); g.fillStyle = '#f00'; g.fillRect(W * 0.804, y + h * 0.31, W * 0.022, h * 0.38); g.save(); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; for (const [a, l] of [[0.44, 0.016], [0.55, 0.012]]) g.fillRect(W * 0.807, y + h * a, W * l, h * 0.045); g.restore(); strip(g, size + ' x 2.4', W * 0.44, y, W * 0.12, h, { size: 0.16, stretch: 0.7 }); return; } // model sibopta (harflerin başı göbeğe bakar: altta dururken düz okunur), marka tam karşısında
  if (whole === 'karsi') { put(first, 0.25, 0.44, 0.84); g.save(); strip(g, T.slice(1).join(' '), W * 0.67, y, W * 0.12, h, { size: 0.32, stretch: 0.92 }); g.fillStyle = '#0f0'; for (const i of [0, 1, 2]) { g.beginPath(); g.arc(W * (0.802 + i * 0.0145), y + h * 0.5, h * 0.17, 0, 7); g.fill(); } g.restore(); return; } // marka sibopta, model tam karşısında, ardında üç küçük damga
  if (whole) { put(first, 0.25, 0.42, 0.86); strip(g, T.slice(1).join(' '), W * 0.60, y, W * 0.12, h, { size: 0.34, stretch: 0.80, ch: '#f00' }); strip(g, size ? size + ' x 2.5' : 'TUBELESS READY', W * 0.74, y, W * 0.12, h, { size: 0.17, stretch: 0.7, ch: '#f00' }); return; }
  put(known ? first : name, 0.5, 0.40, 1.12); if (known) put(T.slice(1).join(' '), 0.155, 0.24, 1.25); put(size ? size + ' x 2.5' : 'TUBELESS', 0.845, 0.22, 1.2);
}
/** Dükkân jantının çıkartması, yarım turda bir. kind: 'iri' derin yanağı dolduran harfler ve kesik çizgiler, 'cift' orta boy ad, ucunda ikinci renkte üç eğik çubuk ve uzun ince çizgi, 'ince' tek satır küçük künye. */
function rimDecal(g, text, kind) {
  const [y, h] = ROW.rim, cut = (x, w, a = 0.12, b = 0.88, q = h * 0.5) => { g.beginPath(); g.moveTo(x + q * (1 - a), y + h * a); g.lineTo(x + w + q * (1 - a), y + h * a); g.lineTo(x + w + q * (1 - b), y + h * b); g.lineTo(x + q * (1 - b), y + h * b); g.fill(); };
  if (kind === 'iri') { strip(g, text, W * 0.05, y, W * 0.46, h, { size: 0.76, stretch: 1.55 }); g.fillStyle = '#f00'; for (let i = 0; i < 9; i++) cut(W * (0.60 + i * 0.020), W * (0.013 - i * 0.0011)); strip(g, text, W * 0.84, y, W * 0.11, h, { size: 0.30, stretch: 1.2 }); return; }
  if (kind === 'cift') { strip(g, text, W * 0.12, y, W * 0.30, h, { size: 0.46, stretch: 1.35 }); g.fillStyle = '#f00'; for (let i = 0; i < 3; i++) cut(W * (0.445 + i * 0.018), W * 0.010, 0.2, 0.8); g.fillRect(W * 0.54, y + h * 0.44, W * 0.36, h * 0.12); return; }
  strip(g, text, W * 0.36, y, W * 0.28, h, { size: 0.36, stretch: 1.3 });
}
/** Jant yanağı: yarım turda bir, küçük. tag: sibobun dibindeki eloksal künyenin sözü; o zaman şeridin sol yarısı jantın adı, sağ yarısı künyedir (wheel.js label). */
function rimArt(g, text, tag) { const [y, h] = ROW.rim; if (tag) {
  strip(g, text, W * 0.01, y - h * 0.15, W * 0.48, h, { size: 0.60, stretch: 5.4 }); g.fillStyle = '#f00'; g.beginPath(); g.moveTo(W * 0.515, y + 1); g.lineTo(W * 0.965, y + 1); g.lineTo(W * 0.985, y + h - 1); g.lineTo(W * 0.535, y + h - 1); g.fill();
  g.save(); g.globalCompositeOperation = 'source-over'; strip(g, tag, W * 0.56, y - h * 0.10, W * 0.27, h, { size: 0.66, stretch: 3.8, ch: '#000' }); g.fillStyle = '#0f0'; g.fillRect(W * 0.87, y + 2, W * 0.09, h - 4); g.restore(); return; } const T = text.toLowerCase().replace(/ /g, ''), k = Object.keys(MARK).find(m => T.startsWith(m) && m.length > 3); if (k) { strip(g, k, W * 0.16, y, W * 0.20, h, { size: 0.40, stretch: 1.1 }); strip(g, T.slice(k.length).replace(/carbon/, ''), W * 0.66, y, W * 0.14, h, { size: 0.34, stretch: 1.2 }); } else strip(g, text, W * 0.14, y, W * 0.24, h, { size: 0.36, stretch: 1.2 }); }
