/**
 * Boya deseni atlası. Kanallar: R keskin kenarlı ikinci renk, G yazı, B yumuşak geçiş (ikinci renge solma).
 * Sol yarı bisikletin sol yanı, sağ yarı sağ yanı. Kadro ve çatal yandan izdüşümle boyanır; lastik yanağı ve jant yazısı açılmış şerittir.
 * Çizim metre cinsindendir: her yan, bisiklete o yandan bakıldığı gibi çizilir (sol yanda ön taraf solda kalır).
 */
import * as THREE from 'three';
import { CAP, GLYPH, LOGO } from './logos.js';

export const W = 1024, H = 512, HW = W / 2;
// Satırlar (piksel): kadro, çatal bacağı, lastik yanağı, jant
const ROW = { frame: [0, 380], fork: [382, 60], wall: [444, 40], rim: [486, 24] };
const box = ([y, h]) => [2 / W, 1 - (y + h - 1) / H, 1 - 2 / W, 1 - (y + 1) / H];
export const ART = { wall: box(ROW.wall), rim: box(ROW.rim) };

/** Kadro ve çatal için köşe uv'si. o: ölçü seti. */
export function sideMap(o) {
  const z1 = Math.max(o.head0[1], o.head1[1]) + 0.075, z0 = o.axleR[1] - 0.075, y0 = o.bb[0] - 0.085, s = Math.min((HW - 8) / (z1 - z0), (ROW.frame[1] - 4) / (o.head1[0] + 0.06 - y0)), fs = (HW - 8) / (o.a2c - 0.02), [fy, fh] = ROW.fork;
  return {
    s, z0, z1, y0, fs,
    frame: (x, y, z) => [(4 + (z1 - z) * s) / W, 1 - (ROW.frame[0] + ROW.frame[1] - 2 - (y - y0) * s) / H],
    /** Alt bacak: boyuna konum yatay, z dikey; iç yüzler yazısız satıra düşer. */
    fork: (x, y, z, nx) => { const dy = y - o.S0[0], dz = z - o.S0[1], a = dy * o.up[0] + dz * o.up[1], f = dy * o.fwd[0] + dz * o.fwd[1] - o.legZ, inner = x * nx < 0; return [(4 + Math.max(0, Math.min(o.a2c - 0.02, o.a2c - 0.03 - a)) * fs) / W, 1 - (fy + (inner ? 1.5 : Math.max(2, Math.min(fh - 2, fh / 2 + f * fs * 0.9)))) / H]; },
  };
}

const PATHS = new Map(), P2 = d => { let p = PATHS.get(d); if (!p) PATHS.set(d, p = new Path2D(d)); return p; };

/** Tek yanın çizim yüzeyi. Koordinatlar metre; u: ekranda sağa, v: yukarı. */
class Side {
  constructor(g, o, M, left) { Object.assign(this, { g, o, M, left }); }
  /** (y, z) noktasını atlas pikseline çevirir. */
  px(y, z) { const { M, left } = this, u = (M.z1 - z) * M.s + 4; return [left ? u : HW + u, ROW.frame[0] + ROW.frame[1] - 2 - (y - M.y0) * M.s]; }
  poly(pts, ch = '#f00') { const g = this.g; g.fillStyle = ch; g.beginPath(); pts.forEach((p, i) => { const [x, y] = this.px(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); }
  line(pts, w, ch = '#f00') { const g = this.g; g.strokeStyle = ch; g.lineWidth = w * this.M.s; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.beginPath(); pts.forEach((p, i) => { const [x, y] = this.px(p[0], p[1]); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
  /** a'dan b'ye giden yumuşak geçiş (0 -> 1), bütün kadroda. */
  fade(a, b, ch = '0,0,255') { const g = this.g, [x0, y0] = this.px(...a), [x1, y1] = this.px(...b), k = g.createLinearGradient(x0, y0, x1, y1); for (let i = 0; i <= 8; i++) { const t = i / 8, v = t * t * (3 - 2 * t); k.addColorStop(t, `rgba(${ch},${v})`); } g.fillStyle = k; const x = this.left ? 0 : HW; g.fillRect(x, ROW.frame[0], HW, ROW.frame[1]); }
  /**
   * p -> q boru ekseni üstünde, p'den at (0..1) uzaklığında ortalanmış yazı; her yanda soldan sağa okunur. h: büyük harf boyu (m), off: eksenden yukarı kaydırma.
   */
  text(what, p, q, h, { at = 0.5, off = 0, ch = '#0f0', stretch = 1, slant = 0 } = {}) {
    const g = this.g, A = this.px(...p), B = this.px(...q), front = A[0] < B[0]; let a = front ? A : B, b = front ? B : A; const flip = !this.left; if (flip) { const t = a; a = b; b = t; } // sağ yarı aynalı çizilir
    const t = this.left === front ? at : 1 - at, L = Math.hypot(b[0] - a[0], b[1] - a[1]), k = h * this.M.s / CAP, run = compose(what), w = run.w * k * stretch, x0 = L * t - w / 2;
    g.save(); g.translate(a[0], a[1]); g.transform((b[0] - a[0]) / L, (b[1] - a[1]) / L, flip ? (b[1] - a[1]) / L : -(b[1] - a[1]) / L, flip ? -(b[0] - a[0]) / L : (b[0] - a[0]) / L, 0, 0); g.translate(x0, (0.5 * h - off) * this.M.s); g.transform(1, 0, -slant, 1, 0, 0); g.scale(k * stretch, k); g.fillStyle = ch; for (const [d, x] of run.list) { g.translate(x, 0); g.fill(P2(d)); g.translate(-x, 0); } g.restore();
  }
}
/** Yazı: LOGO anahtarı ya da harf harf dizilen metin. -> { w, list: [[yol, x]] } */
function compose(what) {
  const l = LOGO[what]; if (l) return { w: l[0], list: [[l[1], 0]] }; let x = 0; const list = []; for (const c of what.toLocaleUpperCase('tr')) { if (c === ' ') { x += CAP * 0.42; continue; } const g = GLYPH[c]; if (!g) continue; list.push([g[1], x]); x += g[0] + CAP * 0.04; } return { w: x, list };
}
function strip(g, what, x, y, w, h, { size = 0.62, stretch = 1, ch = '#0f0' } = {}) { const r = compose(what), k = h * size / CAP, W0 = r.w * k * stretch, s = Math.min(1, w / W0); g.save(); g.translate(x + (w - W0 * s) / 2, y + h * (0.5 + size * 0.5)); g.scale(k * stretch * s, k); g.fillStyle = ch; for (const [d, dx] of r.list) { g.translate(dx, 0); g.fill(P2(d)); g.translate(-dx, 0); } g.restore(); }

/** Atlası yumuşatır: 1.2 piksellik geçiş, gölgelendiricide keskinleştirilince yakından da pürüzsüz kenar verir. */
function soften(g) { if ('filter' in g) { const c = document.createElement('canvas'); c.width = W; c.height = H; const k = c.getContext('2d'); k.drawImage(g.canvas, 0, 0); g.globalCompositeOperation = 'copy'; g.filter = 'blur(0.9px)'; g.drawImage(c, 0, 0); g.filter = 'none'; g.globalCompositeOperation = 'source-over'; } }

/**
 * o: ölçü seti, art(side, o): kadro deseni, kit: { tire, rimText, forkText }
 * Canvas yoksa (testler) null döner.
 */
export function paintLivery(o, art, kit) {
  if (typeof document === 'undefined' || typeof Path2D === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), M = sideMap(o); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter';
  for (const left of [true, false]) { g.save(); g.beginPath(); g.rect(left ? 0 : HW, 0, HW, ROW.frame[1]); g.clip(); art(new Side(g, o, M, left), o); g.restore(); }
  // Çatal: yazı iki yanda da bacak boyunca yukarıdan aşağıya okunur; atlasta aşağı = ileri olduğundan sağ yarı düşeyde aynalı
  const [fy, fh] = ROW.fork; for (const left of [true, false]) { g.save(); g.beginPath(); g.rect(left ? 0 : HW, fy, HW, fh); g.clip(); if (!left) { g.translate(0, 2 * fy + fh); g.scale(1, -1); } forkArt(g, left ? 0 : HW, fy, HW, fh, kit, M); g.restore(); }
  strip(g, kit.tire, 8, ROW.wall[0], W - 16, ROW.wall[1], { size: 0.5, stretch: 1.5 }); strip(g, kit.rimText, 60, ROW.rim[0], W * 0.42, ROW.rim[1], { size: 0.62, stretch: 1.7 });
  g.globalCompositeOperation = 'source-over'; soften(g);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.minFilter = THREE.LinearMipmapLinearFilter; return t;
}
function forkArt(g, x, y, w, h, kit, M) { const L = kit.forkLen * M.fs; strip(g, kit.forkText, x + L * 0.10, y, L * 0.62, h, { size: 0.40, stretch: 1.15 }); }
