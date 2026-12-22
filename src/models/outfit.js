import { CanvasTexture, DataTexture, DoubleSide, EquirectangularReflectionMapping, LinearSRGBColorSpace, MeshStandardMaterial, RGBAFormat, SRGBColorSpace, UnsignedByteType, LinearFilter, LinearMipmapLinearFilter } from 'three';
import { lerp, noise2, rng, smooth } from '../core/math.js';
import { rgb, mix3 } from './rider-mesh.js';

/** Sürücünün boyaları: kumaş atlası (forma + pantolon), kırışık normal haritası, sert parça atlası (kask dekali, karbon), yüz. */
const SIZE = 1024, hasDOM = typeof document !== 'undefined';
/** Kumaş atlasındaki bölgeler: [x, y, w, h] piksel (1024 tabanında). */
export const UV = { torso: [0, 0, 1024, 440], sleeveL: [0, 444, 508, 250], sleeveR: [516, 444, 508, 250], legL: [0, 700, 508, 250], legR: [516, 700, 508, 250], pelvis: [0, 954, 760, 66], knit: [770, 954, 150, 66] };
export const uvIn = (r, u, v, pad = 3) => [(r[0] + pad + u * (r[2] - 2 * pad)) / SIZE, 1 - (r[1] + r[3] - pad - v * (r[3] - 2 * pad)) / SIZE];
export const WHITE = [0.985, 0.015], KNIT = (u, v) => uvIn(UV.knit, u, v);
/** Sert parça atlası (1024x512): üstte kask eşdikdörtgeni, altta siperlik ve plakalar. */
export const HARD = { shell: [0, 0, 1024, 360], visor: [0, 364, 300, 144], plate: [304, 364, 260, 144], carbon: [568, 364, 200, 144] };
export const hardUV = (r, u, v) => [(r[0] + 3 + u * (r[2] - 6)) / 1024, 1 - (r[1] + r[3] - 3 - v * (r[3] - 6)) / 512];

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
let grainC = null;
function grain(g, x, y, w, h, a) {
  if (!grainC) { const [c, q] = canvas(128, 128), im = q.createImageData(128, 128), r = rng(5); for (let i = 0; i < 128 * 128; i++) { const tw = ((i % 128) + (i >> 7)) % 3 === 0 ? 26 : 0, k = r() * 110 + tw; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = k > 75 ? 255 : 0; im.data[i * 4 + 3] = Math.abs(k - 75) * 0.9; } q.putImageData(im, 0, 0); grainC = c; }
  g.save(); g.globalAlpha = a; g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = g.createPattern(grainC, 'repeat'); g.fillRect(x, y, w, h); g.restore();
}
const lum = hex => { const c = rgb(hex); return 0.3 * c[0] + 0.6 * c[1] + 0.1 * c[2]; };
const clip = (g, r) => { g.save(); g.beginPath(); g.rect(...r); g.clip(); };
function text(g, s, x, y, h, { fill, stroke = null, lw = 0, sx = 1, sy = 1, font = '900 italic', skew = 0, align = 'center' }) {
  g.save(); g.translate(x, y); g.transform(sx, 0, skew, sy, 0, 0); g.font = `${font} ${h}px "Arial Narrow", "Roboto Condensed", Impact, Arial, sans-serif`; g.textAlign = align; g.textBaseline = 'middle';
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = 'round'; g.strokeText(s, 0, 0); } g.fillStyle = fill; g.fillText(s, 0, 0); g.restore();
}
const poly = (g, pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const stitch = (g, x0, y0, x1, y1, col, a = 0.6) => { g.save(); g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = 1.6; g.setLineDash([5, 3]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.restore(); };

const TOP = 1.484, HEM = 0.875, ty = y => UV.torso[1] + UV.torso[3] * (1 - (y - HEM) / (TOP - HEM)); // gövde yüksekliği (m) -> piksel
const FX = 256, BX = 768; // ön ve sırt ortası

function paintJersey(g, item) {
  const NO = item.no || '34', mark = (d) => (Array.isArray(item.print) ? item.print : [item.print || d, 'BİSİKLET']), fit = (s, h, max) => Math.min(h, max / (s.length * 0.62)); // uzun yazı göğse sığsın
  const [a, b] = item.colors, T = UV.torso, dark = lum(a) < 0.2, ink = dark ? '#e9e2d0' : '#17181a';
  g.fillStyle = a; g.fillRect(0, 0, 1024, 698);
  const sleeves = [UV.sleeveL, UV.sleeveR], len = item.sleeve === 'long' ? 0.54 : 0.2;
  const bands = (r, list) => { for (const [f0, f1, c] of list) { g.fillStyle = c; g.fillRect(r[0] + f0 * r[2], r[1], (f1 - f0) * r[2], r[3]); } };
  if (item.pattern === 'plain') {
    g.fillStyle = b; g.fillRect(0, 0, 1024, 7); g.globalAlpha = 0.5; for (const r of sleeves) bands(r, [[0.9, 1, b]]); g.globalAlpha = 1;
    // yıkanmaktan solmuş baskı
    g.save(); g.globalAlpha = 0.42; g.strokeStyle = b; g.lineWidth = 5; g.beginPath(); g.ellipse(FX, ty(1.26), 62, 45, 0, 0, 7); g.stroke(); text(g, mark('EGE')[0], FX, ty(1.268), fit(mark('EGE')[0], 44, 112), { fill: b, sy: 0.72, font: '900' }); text(g, mark('EGE')[1], FX, ty(1.225), 17, { fill: b, sy: 0.8, font: '700' }); g.restore();
  } else if (item.pattern === 'stripe') {
    for (let y = HEM + 0.02; y < 1.42; y += 0.052) { g.fillStyle = b; g.fillRect(0, ty(y + 0.022), 1024, ty(y) - ty(y + 0.022)); }
    for (const r of sleeves) for (let s = 0.1; s < len; s += 0.052) bands(r, [[s / len, (s + 0.022) / len, b]]);
    g.fillStyle = b; g.fillRect(0, 0, 1024, 7); text(g, mark('KÖRFEZ')[0], FX + 62, ty(1.385), 15, { fill: b, sy: 0.75, font: '700' });
  } else if (item.pattern === 'fade') {
    let q = g.createLinearGradient(0, ty(1.42), 0, ty(0.96)); q.addColorStop(0, a); q.addColorStop(0.35, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(...T);
    for (const r of sleeves) { q = g.createLinearGradient(r[0] + r[2] * 0.25, 0, r[0] + r[2] * 0.95, 0); q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(...r); }
    clip(g, T); const rr = rng(3); for (let i = 0; i < 90; i++) { const x = rr() * 1024, y = ty(0.95 + rr() * 0.42), w = 12 + rr() * 90, h = 3 + rr() * 11; g.globalAlpha = 0.16 + rr() * 0.3; poly(g, [[x, y], [x + w, y - w * 0.32], [x + w + h, y - w * 0.32], [x + h, y + h * 0.3]], rr() < 0.55 ? b : '#f4fbf7'); } g.restore(); g.globalAlpha = 1;
    for (const r of sleeves) { clip(g, r); for (let i = 0; i < 26; i++) { const x = r[0] + (0.2 + rr() * 0.8) * r[2], y = r[1] + rr() * r[3], w = 20 + rr() * 60; g.globalAlpha = 0.18 + rr() * 0.25; poly(g, [[x, y], [x + w, y - 14], [x + w, y - 9], [x, y + 7]], rr() < 0.5 ? b : '#f4fbf7'); } g.restore(); g.globalAlpha = 1; }
    text(g, mark('JUNIOR')[0], FX, ty(1.285), fit(mark('JUNIOR')[0], 62, 240), { fill: '#fbf7ee', stroke: b, lw: 9, sy: 0.72 });
  } else if (item.pattern === 'block') {
    for (const cx of [FX, BX]) { poly(g, [[cx - 256, ty(1.24)], [cx + 256, ty(1.08)], [cx + 256, ty(0.8)], [cx - 256, ty(0.8)]], b); poly(g, [[cx - 256, ty(1.275)], [cx + 256, ty(1.115)], [cx + 256, ty(1.1)], [cx - 256, ty(1.26)]], '#f3eee2'); }
    g.fillStyle = b; g.fillRect(0, 0, 1024, 7); for (const r of sleeves) { bands(r, [[0.36, 1, b], [0.33, 0.36, '#f3eee2'], [0.86, 0.9, a]]); }
    text(g, mark('KOR')[0], FX, ty(1.33), fit(mark('KOR')[0], 66, 230), { fill: '#f3eee2', sy: 0.72 });
  } else if (item.pattern === 'logo') {
    for (const cx of [FX, BX]) for (const s of [-1, 1]) { poly(g, [[cx + s * 256, ty(1.4)], [cx + s * 150, ty(1.3)], [cx + s * 190, ty(0.86)], [cx + s * 256, ty(0.86)]], b); poly(g, [[cx + s * 142, ty(1.3)], [cx + s * 134, ty(1.3)], [cx + s * 172, ty(0.86)], [cx + s * 182, ty(0.86)]], b); }
    g.fillStyle = b; g.fillRect(0, 0, 1024, 7); for (const r of sleeves) bands(r, [[0.52, 0.56, b], [0.6, 1, b]]);
    text(g, mark('JUNIOR')[0], FX, ty(1.3), fit(mark('JUNIOR')[0], 66, 250), { fill: ink, sy: 0.72 }); g.fillStyle = '#d9532c'; g.fillRect(FX - 96, ty(1.247), 192, 7); text(g, 'FREERIDE', FX, ty(1.222), 21, { fill: ink, sy: 0.8, font: '700' });
  }
  if (item.pattern !== 'plain' && item.pattern !== 'stripe') { // sırt: isim + numara
    const under = item.pattern === 'fade' ? b : item.pattern === 'block' ? '#17181a' : a, f = item.pattern === 'logo' ? ink : '#fbf7ee';
    text(g, mark('JUNIOR')[0] === 'KOR' ? 'JUNIOR' : mark('JUNIOR')[0], BX, ty(1.352), 47, { fill: f, stroke: under, lw: 8, sy: 0.74, font: '900' }); text(g, NO, BX, ty(1.195), 206, { fill: f, stroke: under, lw: 14, sx: 0.98, sy: 0.72, font: '900' });
  }
  // dikişler ve hafif gölge
  const q = g.createLinearGradient(0, ty(1.0), 0, ty(HEM)); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(0,0,0,.16)'); g.fillStyle = q; g.fillRect(...T);
  stitch(g, 0, ty(0.895), 1024, ty(0.895), ink, 0.35); for (const x of [2, 512]) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x - 2, 0, 4, 440); }
  for (const r of sleeves) { stitch(g, r[0] + r[2] * 0.955, r[1], r[0] + r[2] * 0.955, r[1] + r[3], ink, 0.35); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(r[0], r[1] + r[3] * 0.22, r[2], 5); }
  grain(g, 0, 0, 1024, 698, 0.09);
}

function paintPants(g, item) {
  const [a, b] = item.colors, legs = [UV.legL, UV.legR], P = UV.pelvis; g.fillStyle = a; g.fillRect(0, 698, 1024, 326);
  // açı: 0 ön, .25 dış, .5 arka, .75 iç. band: açı aralığını (ön kenarı sararak) boyar
  const band = (r, s0, s1, f0, f1, c) => { g.fillStyle = c; const X = r[0] + s0 * r[2], w = (s1 - s0) * r[2], y = f => r[1] + r[3] * (1 - f); for (const k of [-1, 0, 1]) g.fillRect(X, y(f1 + k), w, (f1 - f0) * r[3]); };
  for (const r of legs) {
    clip(g, r);
    if (item.style === 'jean') {
      for (const [c, f, w, h, al] of [[0.3, 0, 130, 50, 0.5], [0.52, 0, 60, 46, 0.55], [0.35, 0.5, 120, 40, 0.25]]) for (const k of [0, 1]) { const x = r[0] + c * r[2], y = r[1] + r[3] * (1 - f - k); g.save(); g.translate(x, y); g.scale(w, h); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, `rgba(205,217,232,${al})`); q.addColorStop(1, 'rgba(205,217,232,0)'); g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); }
      band(r, 0, 1, 0.245, 0.262, b); stitch(g, r[0], r[1] + r[3] * 0.73, r[0] + r[2], r[1] + r[3] * 0.73, '#c98f4a', 0.75); band(r, 0, 1, 0.745, 0.76, b);
      band(r, 0.965, 1, 0, 1, b); stitch(g, r[0] + r[2] * 0.962, r[1], r[0] + r[2] * 0.962, r[1] + r[3], '#c98f4a', 0.8);
    } else if (item.style === 'short') { band(r, 0, 1, 0.245, 0.262, b); band(r, 0.93, 1, 0, 1, b); band(r, 0.42, 0.78, 0.16, 0.36, b); stitch(g, r[0] + r[2] * 0.42, r[1] + r[3] * 0.65, r[0] + r[2] * 0.78, r[1] + r[3] * 0.65, '#d8cfb4', 0.5); stitch(g, r[0] + r[2] * 0.92, r[1], r[0] + r[2] * 0.92, r[1] + r[3], '#d8cfb4', 0.5); }
    else {
      band(r, 0.1, 0.4, 0.17, 0.33, b); band(r, 0.4, 0.62, -0.1, 0.1, 'rgba(0,0,0,.28)'); for (let s = 0.42; s < 0.61; s += 0.025) band(r, s, s + 0.008, -0.1, 0.1, 'rgba(255,255,255,.10)');
      band(r, 0.7, 0.94, 0.14, 0.3, b); band(r, 0.955, 1, 0, 1, 'rgba(0,0,0,.4)'); band(r, 0.1, 0.66, 0.42, 0.44, 'rgba(0,0,0,.35)'); band(r, 0.1, 0.66, 0.6, 0.62, 'rgba(0,0,0,.35)');
      text(g, 'JUNIOR', r[0] + r[2] * 0.25, r[1] + r[3] * 0.75, 30, { fill: a, sy: r === UV.legR ? -1.05 : 1.05 }); text(g, '34', r[0] + r[2] * 0.82, r[1] + r[3] * 0.78, 34, { fill: a, sy: r === UV.legR ? -0.9 : 0.9 });
    }
    g.restore();
  }
  const cx = P[0] + P[2] * 0.75; // arka orta
  if (item.style === 'jean') { for (const s of [-1, 1]) { g.fillStyle = b; g.globalAlpha = 0.45; g.fillRect(cx + s * 74 - 40, P[1] + 22, 80, 44); g.globalAlpha = 1; stitch(g, cx + s * 74 - 38, P[1] + 25, cx + s * 74 + 38, P[1] + 25, '#c98f4a', 0.8); } } else { g.fillStyle = b; g.fillRect(cx - 120, P[1] + 8, 240, 14); }
  g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(P[0], P[1], P[2], 7); grain(g, 0, 698, 1024, 326, item.style === 'jean' ? 0.2 : 0.09);
}

/** lod=1 için köşe rengi: desenin kaba hali. */
export function simplePaint(jersey, pants) {
  const a = rgb(jersey.colors[0]), b = rgb(jersey.colors[1]), p = rgb(pants.colors[0]), pat = jersey.pattern;
  return {
    torso: (u, v) => (pat === 'fade' ? mix3(b, a, smooth(0.15, 0.7, v)) : pat === 'block' ? (v < 0.45 ? b : a) : pat === 'stripe' ? mix3(a, b, Math.round(v * 9) % 2 ? 0.75 : 0) : pat === 'logo' ? (Math.abs(((u * 2) % 1) - 0.5) > 0.36 ? b : a) : a),
    sleeve: (u, v) => (pat === 'fade' ? mix3(a, b, v) : pat === 'block' || pat === 'logo' ? (v > 0.45 ? b : a) : pat === 'stripe' ? mix3(a, b, Math.round(v * 8) % 2 ? 0.7 : 0) : a),
    pants: () => p,
  };
}

/** Forma + pantolon atlası. Aynı canvas donanım değiştikçe yeniden boyanır. */
/** Forma altı yeleğin köpük panelleri: kumaşa vuran kabartı izi. */
function paintVest(g) {
  const [x, y, w, h] = UV.torso, Y = m => y + h * (1 - (m - 0.875) / 0.609); g.save(); g.lineJoin = 'round';
  for (const u of [0.25, 0.75]) for (const s of [-1, 1]) for (let n = 0; n < 4; n++) {
    const x0 = x + w * (u + s * 0.012), x1 = x + w * (u + s * (n === 3 ? 0.085 : 0.105)), a = Y(1.115 + n * 0.068), b = Y(1.172 + n * 0.068), c = (x1 - x0) * 0.16, d = (a - b) * 0.22;
    const path = o => { g.beginPath(); g.moveTo(x0 + c, a + o); g.lineTo(x1 - c, a + o); g.lineTo(x1, a - d + o); g.lineTo(x1, b + d + o); g.lineTo(x1 - c, b + o); g.lineTo(x0 + c, b + o); g.lineTo(x0, b + d + o); g.lineTo(x0, a - d + o); g.closePath(); };
    path(0); g.fillStyle = 'rgba(255,255,255,.07)'; g.fill(); path(1.5); g.strokeStyle = 'rgba(0,0,0,.34)'; g.lineWidth = 3; g.stroke(); path(-1.5); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 1.5; g.stroke();
  }
  g.restore();
}
export class ClothAtlas {
  constructor() { this.key = ''; if (hasDOM) { [this.c, this.g] = canvas(SIZE, SIZE); this.tex = new CanvasTexture(this.c); this.tex.colorSpace = SRGBColorSpace; this.tex.anisotropy = 4; } else this.tex = null; }
  paint(jersey, pants, vest = false) {
    const k = vest + jersey.id + JSON.stringify(jersey.colors) + pants.id + JSON.stringify(pants.colors); if (k === this.key || !this.tex) return; this.key = k;
    paintJersey(this.g, jersey); if (vest) paintVest(this.g); paintPants(this.g, pants); this.g.fillStyle = '#fff'; this.g.fillRect(764, 950, 260, 74); this.tex.needsUpdate = true;
  }
  dispose() { this.tex?.dispose(); }
}

/** Kask, siperlik ve plaka dekalleri. */
export class HardAtlas {
  constructor() { this.key = ''; if (hasDOM) { [this.c, this.g] = canvas(1024, 512); this.tex = new CanvasTexture(this.c); this.tex.colorSpace = SRGBColorSpace; this.tex.anisotropy = 4; } else this.tex = null; }
  paint(helmet, armor) {
    const k = helmet.id + JSON.stringify(helmet.colors) + armor.id + JSON.stringify(armor.colors || ''); if (k === this.key || !this.tex) return; this.key = k; const g = this.g;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 1024, 512); const [a, b] = helmet.colors, S = HARD.shell, V = HARD.visor, white = lum(a) > 0.5 ? '#1c1e22' : '#fbf7ee';
    const X = d => (d + 180) / 360 * 1024, Y = t => S[1] + S[3] * (1 - (t + 60) / 150); // derece -> piksel
    g.fillStyle = a; g.fillRect(...S); g.fillRect(...V); if (helmet.carbon) { this._weave(S); this._weave(V); }
    this._weave(HARD.carbon, true);
    if (helmet.style === 'full') {
      clip(g, S);
      const M = helmet.motif, band = (s, c, f0, t0, t1, w, f1 = 180) => { const up = [], dn = []; for (let i = 0; i <= 40; i++) { const d = lerp(f0, f1, i / 40), t = lerp(t0, t1, i / 40) + w(d, i / 40, 0), h = w(d, i / 40, 1); up.push([X(s * d), Y(t + h)]); dn.unshift([X(s * d), Y(t)]); } poly(g, [...up, ...dn], c); };
      if (M === 'dalga') for (const s of [-1, 1]) { // üst üste iki dalga, köpük çizgisi
        const wv = (k, a0, h, p) => (d, t, e) => (e ? h : a0 * Math.sin(d * k + p)); band(s, b, 30, -62, -62, (d, t, e) => (e ? 34 + 7 * Math.sin(d * 0.085) : 0)); band(s, white, 30, -27, -27, wv(0.085, 7, 3, 0)); band(s, a, 30, -40, -40, wv(0.085, 6, 5, 1.1)); band(s, b, 58, 40, 56, wv(0.085, 5, 9, 2.4)); band(s, white, 64, 53, 68, wv(0.085, 5, 2.2, 2.4));
      } else if (M === 'simsek') for (const s of [-1, 1]) { // kırık çizgi: çeneden enseye
        const z = (h, o) => (d, t, e) => { const q = ((d + o) / 34) % 1; return e ? h : (q < 0.62 ? q / 0.62 : (1 - q) / 0.38) * 20 - 10; }; band(s, b, 28, -62, -62, (d, t, e) => { const q = (d / 34) % 1; return e ? 30 + (q < 0.62 ? q / 0.62 : (1 - q) / 0.38) * 20 : 0; }); band(s, white, 28, -20, -20, z(3, 0)); band(s, b, 60, 48, 60, z(8, 12)); band(s, white, 60, 60, 72, z(2, 12));
      } else if (M === 'yaris') { // tepeden enseye üçlü yarış şeridi, yanda ince kuşak
        for (const x of [0, 180, -180]) for (const [o, w, c] of [[0, 7, b], [-15, 3, '#d9532c'], [15, 3, '#d9532c']]) { const k = x ? 1 : 1; g.fillStyle = c; g.fillRect(X(x + (o - w) * k), 0, X(w * 2) - X(0), S[1] + S[3]); }
        for (const s of [-1, 1]) { band(s, b, 34, -58, -30, (d, t, e) => (e ? 20 - 9 * t : 0)); band(s, '#d9532c', 36, -34, -17, (d, t, e) => (e ? 3 : 0)); }
      }
      if (!M) for (const s of [-1, 1]) {
        const q = (pts, c) => poly(g, pts.map(([d, t]) => [X(s * d), Y(t)]), c);
        q([[34, -60], [52, -34], [96, -16], [180, -26], [180, -60]], b); q([[48, -31], [94, -12], [180, -21], [180, -25], [96, -16], [50, -35]], white); // alt kuşak
        q([[64, 38], [100, 46], [180, 62], [180, 44], [116, 34], [76, 30]], b); q([[62, 42], [98, 51], [180, 67], [180, 64], [100, 48], [64, 40]], white);
        q([[0, 40], [10, 40], [16, 90], [0, 90]], b); q([[12.5, 40], [15, 40], [22, 90], [19, 90]], white);
      }
      const name = helmet.id.startsWith('he_ff') ? 'SİPER' : 'ZİRVE'; for (const s of [-1, 1]) text(g, name, X(s * 116), Y(20), 36, { fill: white, sx: 0.74, sy: 0.95 });
      for (const x of [0, 1024]) text(g, '34', x, Y(-9), 50, { fill: white, sx: 0.8 }); g.restore();
    } else { clip(g, S); g.fillStyle = b; g.fillRect(0, Y(17), 1024, 200); for (const s of [-1, 1]) text(g, 'KABUK', X(s * 92), Y(27), 26, { fill: b }); g.restore(); }
    clip(g, V); poly(g, [[0, 364], [60, 364], [24, 508], [0, 508]], b); poly(g, [[300, 364], [240, 364], [276, 508], [300, 508]], b); poly(g, [[66, 364], [72, 364], [36, 508], [30, 508]], white); poly(g, [[234, 364], [228, 364], [264, 508], [270, 508]], white); text(g, 'JUNIOR', 150, 385, 26, { fill: white, sx: 1.05, sy: -0.95 }); g.restore();
    if (armor.colors) { const r = HARD.plate; g.fillStyle = armor.colors[0]; g.fillRect(...r); text(g, 'JUNIOR', r[0] + r[2] / 2, r[1] + 33, 27, { fill: armor.colors[1], sx: 0.8 }); text(g, '34', r[0] + r[2] / 2, r[1] + 82, 66, { fill: armor.colors[1], sx: 0.82 }); g.fillStyle = armor.colors[1]; g.fillRect(r[0], r[1], r[2], 14); }
    this.tex.needsUpdate = true;
  }
  _weave([x, y, w, h], plain) { // 2/2 dimi karbon
    const g = this.g, [p, q] = canvas(16, 16); q.fillStyle = plain ? '#b9babd' : '#141517'; q.fillRect(0, 0, 16, 16);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const warp = ((i + j) & 3) < 2, gr = warp ? q.createLinearGradient(0, j * 4, 0, j * 4 + 4) : q.createLinearGradient(i * 4, 0, i * 4 + 4, 0); gr.addColorStop(0, warp ? '#3a3d42' : '#191a1c'); gr.addColorStop(0.5, warp ? '#4a4e55' : '#24262a'); gr.addColorStop(1, warp ? '#303338' : '#141517'); q.fillStyle = gr; q.fillRect(i * 4, j * 4, 4, 4); }
    g.save(); g.fillStyle = g.createPattern(p, 'repeat'); g.fillRect(x, y, w, h); g.restore();
  }
  dispose() { this.tex?.dispose(); }
}

// ---------------------------------------------------------------- ortak (bir kez üretilen) dokular
let normalTex = null, faceTex = null, envTex = null;
/** Kumaş kırışığı normal haritası (512²), atlas düzeniyle aynı. */
export function clothNormals() {
  if (normalTex || !hasDOM) return normalTex; const n = 512, H = new Float32Array(n * n), g = (x, w) => Math.exp(-(x * x) / (w * w));
  const ridge = (x, y) => { const v = 1 - Math.abs(2 * noise2(x, y) - 1); return v * v * v; };
  const fill = (r, f) => { const [x0, y0, w, h] = r.map(v => v / 2); for (let y = Math.max(0, Math.floor(y0) - 2); y < y0 + h + 2 && y < n; y++) for (let x = Math.max(0, Math.floor(x0) - 2); x < x0 + w + 2 && x < n; x++) H[y * n + x] = f((x - x0) / w, 1 - (y - y0) / h); }; // 2 piksel taşar: bölge kenarında sahte kırışık olmasın
  const TA = Math.PI * 2, cyl = (u, k) => [Math.cos(u * TA) * k + 9, Math.sin(u * TA) * k + 9]; // dikişsiz halka
  fill(UV.torso, (u, v) => {
    const [cx, cy] = cyl(u, 1.5), side = Math.abs(Math.sin((u - 0.25) * TA)), fr = Math.abs(((u * 2) % 1) - 0.5) * 2;
    const diag = ridge(cx * 1.3 + v * 1.5, cy * 1.3 - v * 5 + fr * 3) * (0.35 + 0.5 * side), hor = ridge(cx * 0.9, cy * 0.9 + v * 15) * g(v - 0.28, 0.2);
    return (diag * 0.9 + hor * 1.1) * smooth(1, 0.86, v) + 0.35 * ridge(cx * 2.4, cy * 2.4 + v * 3) * g(v, 0.12) + 0.1 * (Math.abs(v - 0.035) < 0.006 ? -3 : 0);
  });
  for (const r of [UV.sleeveL, UV.sleeveR]) fill(r, (s, f) => { const [cx, cy] = cyl(f, 0.9), sw = s * 13 + Math.cos(f * TA) * 1.3; return ridge(sw, cx * 1.2 + cy) * (0.45 + 0.9 * g(s - 0.53, 0.16) + 0.7 * g(s - 0.95, 0.12)) + 0.5 * ridge(s * 5 + cx, cy * 2) + (Math.abs(s - 0.95) < 0.006 ? -0.4 : 0); });
  for (const r of [UV.legL, UV.legR]) fill(r, (s, f) => { const [cx, cy] = cyl(f, 1.1), sw = s * 14 + Math.cos(f * TA) * 1.6; return ridge(sw, cx + cy * 1.2) * (0.3 + 1.0 * g(s - 0.5, 0.11) * (0.5 - 0.4 * Math.cos(f * TA)) + 0.9 * g(s - 0.93, 0.12) + 0.6 * g(s - 0.06, 0.08)) + 0.45 * ridge(s * 4 + cx, cy * 1.7 + s * 2) + (Math.abs(f - 0.253) < 0.008 ? 0.25 : 0); });
  fill(UV.pelvis, (u, v) => 0.6 * ridge(u * 26, v * 2.2)); fill(UV.knit, (u) => 0.5 * Math.abs(Math.sin(u * TA * 9)));
  const D = new Uint8Array(n * n * 4), at = (x, y) => H[Math.min(n - 1, Math.max(0, y)) * n + Math.min(n - 1, Math.max(0, x))], K = 2.1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (at(x - 1, y) - at(x + 1, y)) * K, dy = (at(x, y + 1) - at(x, y - 1)) * K, l = 1 / Math.hypot(dx, dy, 1), o = ((n - 1 - y) * n + x) * 4; D[o] = 127.5 + dx * l * 127.5; D[o + 1] = 127.5 + dy * l * 127.5; D[o + 2] = 127.5 + l * 127.5; D[o + 3] = 255; }
  normalTex = new DataTexture(D, n, n, RGBAFormat, UnsignedByteType); normalTex.colorSpace = LinearSRGBColorSpace; normalTex.generateMipmaps = true; normalTex.magFilter = LinearFilter; normalTex.minFilter = LinearMipmapLinearFilter; normalTex.needsUpdate = true; return normalTex;
}
/** Yüz boyası 256²: u = .5 + x/.2, v = .5 + y/.28 (kafa merkezine göre, önden izdüşüm). Beyaz = ten rengi. */
export const faceUV = (x, y) => [0.5 + x / 0.2, 0.5 + y / 0.28];
export function faceTexture() {
  if (faceTex || !hasDOM) return faceTex; const [c, g] = canvas(256, 256), X = x => 128 + x / 0.2 * 256, Y = y => 128 - y / 0.28 * 256; g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256);
  const blob = (x, y, rx, ry, col, a) => { g.save(); g.translate(X(x), Y(y)); g.scale(rx / 0.2 * 256, ry / 0.28 * 256); const q = g.createRadialGradient(0, 0, 0, 0, 0, 1); q.addColorStop(0, col); q.addColorStop(1, 'rgba(255,255,255,0)'); g.globalAlpha = a; g.fillStyle = q; g.fillRect(-1, -1, 2, 2); g.restore(); };
  for (const s of [-1, 1]) {
    blob(s * 0.042, -0.034, 0.03, 0.026, 'rgba(238,130,104,1)', 0.38); blob(s * 0.031, -0.002, 0.024, 0.02, 'rgba(150,92,70,1)', 0.32);
    g.save(); g.fillStyle = 'rgba(46,28,20,.92)'; g.beginPath(); g.moveTo(X(s * 0.0135), Y(0.0225)); g.quadraticCurveTo(X(s * 0.032), Y(0.0345), X(s * 0.0525), Y(0.0185)); g.quadraticCurveTo(X(s * 0.033), Y(0.0245), X(s * 0.0135), Y(0.0145)); g.closePath(); g.fill(); g.restore();
  }
  blob(0, -0.034, 0.02, 0.014, 'rgba(226,120,96,1)', 0.35); blob(0, -0.088, 0.05, 0.034, 'rgba(120,104,100,1)', 0.3); blob(0, -0.052, 0.026, 0.008, 'rgba(120,104,100,1)', 0.25);
  // dudaklar
  g.fillStyle = 'rgba(232,160,140,.72)'; g.beginPath(); g.moveTo(X(-0.0235), Y(-0.0635)); g.quadraticCurveTo(X(-0.01), Y(-0.0545), X(0), Y(-0.0575)); g.quadraticCurveTo(X(0.01), Y(-0.0545), X(0.0235), Y(-0.0635)); g.quadraticCurveTo(X(0), Y(-0.081), X(-0.0235), Y(-0.0635)); g.fill();
  g.strokeStyle = 'rgba(96,40,34,.9)'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(X(-0.027), Y(-0.0595)); g.quadraticCurveTo(X(0), Y(-0.0725), X(0.027), Y(-0.0595)); g.stroke();
  for (const s of [-1, 1]) blob(s * 0.0075, -0.0385, 0.0045, 0.0035, 'rgba(90,45,35,1)', 0.7);
  faceTex = new CanvasTexture(c); faceTex.colorSpace = SRGBColorSpace; return faceTex;
}
/** Gözlük camı ve parlak kabuk için küçük Ege ufku (yansıma). */
export function horizon() {
  if (envTex || !hasDOM) return envTex; const [c, g] = canvas(256, 128), q = g.createLinearGradient(0, 0, 0, 128);
  for (const [t, k] of [[0, '#3f7fc4'], [0.3, '#8fbfe6'], [0.47, '#fbeccb'], [0.5, '#fff3d6'], [0.52, '#7d6a4c'], [0.7, '#55493a'], [1, '#2c2824']]) q.addColorStop(t, k); g.fillStyle = q; g.fillRect(0, 0, 256, 128);
  const r = rng(4); for (let i = 0; i < 26; i++) { const x = r() * 256, h = 3 + r() * 9; g.fillStyle = r() < 0.4 ? '#c8502b' : '#e8ddc6'; g.fillRect(x, 65 - h, 5 + r() * 10, h); }
  const s = g.createRadialGradient(178, 34, 1, 178, 34, 26); s.addColorStop(0, '#fff'); s.addColorStop(0.25, 'rgba(255,248,220,.95)'); s.addColorStop(1, 'rgba(255,240,200,0)'); g.fillStyle = s; g.fillRect(140, 0, 80, 70);
  envTex = new CanvasTexture(c); envTex.mapping = EquirectangularReflectionMapping; envTex.colorSpace = SRGBColorSpace; return envTex;
}

/** Bir sürücünün malzeme takımı. lod=1: tek, dokusuz malzeme. */
export function createMaterials(lod) {
  const M = (o) => new MeshStandardMaterial({ vertexColors: true, ...o });
  if (lod) { const all = M({ roughness: 0.85 }); return { all, list: [all], apply() {}, dispose() { all.dispose(); } }; }
  const cloth = new ClothAtlas(), hard = new HardAtlas();
  const m = {
    cloth: M({ roughness: 0.9, map: cloth.tex, normalMap: clothNormals() }), skin: M({ roughness: 0.62, map: faceTexture() }),
    hard: M({ roughness: 0.34, metalness: 0, map: hard.tex, envMap: horizon(), envMapIntensity: 0.45 }), soft: M({ roughness: 0.95 }),
    lens: new MeshStandardMaterial({ roughness: 0.08, metalness: 0.85, envMap: horizon(), envMapIntensity: 1, side: DoubleSide }),
  };
  m.cloth.normalScale?.set(0.9, 0.9);
  return {
    ...m, list: Object.values(m),
    apply(g) {
      cloth.paint(g.jersey, g.pants, g.armor.style === 'vest'); hard.paint(g.helmet, g.armor); const l = g.goggles.lens || '#888'; m.lens.color.set(l); const clear = g.goggles.id === 'go_seffaf';
      m.lens.transparent = clear; m.lens.opacity = clear ? 0.34 : 1; m.lens.metalness = clear ? 0.3 : 0.85; m.lens.depthWrite = !clear; m.hard.roughness = g.helmet.carbon ? 0.22 : 0.34; m.lens.needsUpdate = true;
    },
    dispose() { for (const k in m) m[k].dispose(); cloth.dispose(); hard.dispose(); },
  };
}
/** Bütün sürücülerin paylaştığı dokuları bırakır (yalnızca oyun kapanırken). */
export function disposeShared() { normalTex?.dispose(); faceTex?.dispose(); envTex?.dispose(); normalTex = faceTex = envTex = null; }
