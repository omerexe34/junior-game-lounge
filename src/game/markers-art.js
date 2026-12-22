import * as THREE from 'three';
import { rng } from '../core/math.js';

/** İşaretlerin boyalı bez ve tebeşir dokuları. Hücreler [u0,v0,u1,v1] (v aşağıdan yukarı). */
export const INK = { lime: '#fbf7ee', tile: '#c8502b', sun: '#ffc629', blue: '#1747a6', sea: '#12a0a8', pink: '#c72a78', night: '#14202b' };
/** Zorluk 1-5: parkur tabelalarındaki sıra (yeşil, mavi, kırmızı, siyah), en tepede begonvil. */
export const GRADE = ['#4f8f3a', '#4f8f3a', '#1f66c4', '#c9352b', '#14202b', '#c72a78'];
const hasDom = () => typeof document !== 'undefined' && !!document.createElement;
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const FONT = '"Arial Black", "Helvetica Neue", Impact, system-ui, sans-serif';

/** Elle boyanmış yazı: hafif kayık ikinci kat ve harf harf oynama. */
function paintText(g, text, cx, cy, size, maxW, color, r) {
  g.font = `900 ${size}px ${FONT}`; const w = g.measureText(text).width, k = Math.min(1, maxW / w); let x = cx - w * k / 2;
  g.textBaseline = 'middle'; g.fillStyle = color; g.strokeStyle = color; g.lineWidth = 1.6; g.lineJoin = 'round';
  for (const ch of text) { const cw = g.measureText(ch).width * k; g.save(); g.translate(x + cw / 2, cy + r.range(-1.2, 1.2)); g.rotate(r.range(-0.018, 0.018)); g.scale(k, 1); g.textAlign = 'center'; g.fillText(ch, 0, 0); g.strokeText(ch, 0, 0); g.restore(); x += cw; }
}
/** Bez dokusu: çapraz iplik, hafif leke, dikişli kenar. */
function weave(g, x, y, w, h, r, hem = 'rgba(0,0,0,.28)') {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.globalAlpha = 0.03; g.fillStyle = '#000'; for (let i = 0; i < w; i += 2) g.fillRect(x + i, y, 1, h); for (let j = 0; j < h; j += 2) g.fillRect(x, y + j, w, 1);
  for (let k = 0; k < w * h / 900; k++) { g.globalAlpha = r.range(0.02, 0.07); g.fillStyle = r.chance(0.5) ? '#fff' : '#3a2a1a'; g.beginPath(); g.ellipse(x + r() * w, y + r() * h, r.range(4, 26), r.range(2, 9), r() * 3, 0, 7); g.fill(); }
  g.globalAlpha = 1; g.strokeStyle = hem; g.lineWidth = 1.5; g.setLineDash([5, 3]); g.strokeRect(x + 4, y + 4, w - 8, h - 8); g.restore();
}

/**
 * Bez atlası (1024²): banners = [{key, text, style}] -> cells[key]; style: 'race' | 'zone' | 'finish' | 'next' | 'gate' | 'simit'.
 * Dikey yelken bayrak hücreleri: grade1..5, star, simitflag, target. `white`: köşe rengiyle boyanan düz yer (direkler).
 */
export function clothAtlas(banners) {
  const S = 1024, cells = {}, rows = Math.max(1, Math.ceil(banners.length / 2)), ch = Math.min(80, Math.floor(712 / rows)), cell = (x, y, w, h, p = 1.5) => [(x + p) / S, 1 - (y + h - p) / S, (x + w - p) / S, 1 - (y + p) / S];
  const dom = hasDom(), [c, g] = dom ? canvas(S, S) : [null, null], r = rng(41);
  if (g) { g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); }
  banners.forEach((b, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * ch, w = 512, h = ch; cells[b.key] = cell(x, y, w, h); if (!g) return;
    const st = b.style, bg = { race: INK.tile, zone: INK.sun, finish: INK.lime, next: INK.sun, gate: INK.lime, simit: INK.blue }[st];
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = bg; g.fillRect(x, y, w, h);
    if (st === 'finish') { const q = h / 5; g.fillStyle = INK.night; for (let a = 0; a * q < w; a++) for (let j = 0; j < 5; j++) if ((a + j) % 2 && (a * q < 120 || a * q > w - 130)) g.fillRect(x + a * q, y + j * q, q, q); }
    if (st === 'next' || st === 'gate') { // aşağı bakan oklar: "buradan geç"
      g.lineWidth = h * 0.2; g.lineJoin = 'miter'; g.strokeStyle = st === 'next' ? INK.night : INK.tile;
      for (let a = 0; a < 7; a++) { const mx = x + w * (a + 0.5) / 7, s = h * 0.3; g.beginPath(); g.moveTo(mx - s, y + h * 0.28); g.lineTo(mx, y + h * 0.68); g.lineTo(mx + s, y + h * 0.28); g.stroke(); }
    }
    if (b.text) {
      const fg = st === 'zone' || st === 'finish' ? INK.night : INK.lime;
      if (st === 'race') for (const e of [x + 12, x + w - 12 - h * 0.75]) { const q = h * 0.15; g.fillStyle = INK.lime; for (let a = 0; a < 5; a++) for (let j = 0; j < 5; j++) if ((a + j) % 2 === 0) g.fillRect(e + a * q, y + h * 0.125 + j * q, q, q); }
      if (st === 'zone') for (const e of [x + 44, x + w - 44]) star(g, e, y + h / 2, h * 0.32, INK.tile);
      if (st === 'simit') for (const e of [x + 44, x + w - 44]) { g.strokeStyle = '#d99a3c'; g.lineWidth = h * 0.15; g.beginPath(); g.arc(e, y + h / 2, h * 0.24, 0, 7); g.stroke(); }
      paintText(g, b.text.toLocaleUpperCase('tr'), x + w / 2, y + h / 2 + 2, h * 0.58, w - 190, fg, r);
    }
    weave(g, x, y, w, h, r); g.restore();
  });
  const fy = 720, fw = 104, fh = 300;
  ['grade1', 'grade2', 'grade3', 'grade4', 'grade5', 'star', 'simitflag', 'target'].forEach((k, i) => {
    const x = i * fw, y = fy; cells[k] = cell(x, y, fw, fh); if (!g) return;
    const grade = i < 5 ? i + 1 : 0, bg = grade ? GRADE[grade] : k === 'star' ? INK.sun : k === 'simitflag' ? INK.blue : INK.tile;
    g.save(); g.beginPath(); g.rect(x, y, fw, fh); g.clip(); g.fillStyle = bg; g.fillRect(x, y, fw, fh);
    if (grade) { // yukarı ok ve zorluk kadar çizgi
      g.strokeStyle = INK.lime; g.lineWidth = 17; g.lineJoin = 'miter'; for (let a = 0; a < 2; a++) { g.beginPath(); g.moveTo(x + 24, y + 100 + a * 38); g.lineTo(x + 54, y + 68 + a * 38); g.lineTo(x + 84, y + 100 + a * 38); g.stroke(); }
      g.fillStyle = INK.sun; for (let a = 0; a < grade; a++) g.fillRect(x + 26, y + 266 - a * 21, 56, 12);
    } else if (k === 'star') { star(g, x + 54, y + 104, 34, INK.tile); star(g, x + 54, y + 180, 24, INK.night); }
    else if (k === 'simitflag') { g.strokeStyle = '#d99a3c'; g.lineWidth = 17; g.beginPath(); g.arc(x + 54, y + 112, 25, 0, 7); g.stroke(); g.fillStyle = '#f7e3b0'; for (let a = 0; a < 16; a++) g.fillRect(x + 52 + Math.cos(a * 0.393) * (a % 2 ? 22 : 29), y + 110 + Math.sin(a * 0.393) * (a % 2 ? 22 : 29), 4, 3); }
    else { g.fillStyle = INK.lime; for (let a = 0; a < 4; a++) g.fillRect(x, y + 74 + a * 52, fw, 24); }
    weave(g, x, y, fw, fh, r); g.restore();
  });
  cells.white = [(900) / S, 1 - 1000 / S, 1000 / S, 1 - 760 / S]; // atlasın boyanmamış beyaz köşesi
  return { tex: dom ? texture(c) : null, cells, aspect: 512 / ch };
}
function star(g, x, y, r, color) { g.fillStyle = color; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }

/** Tebeşir atlası (1024x512, saydam). Beyaz çizilir, köşe rengiyle boyanır. */
export function chalkAtlas() {
  const W = 1024, H = 512, cell = (x, y, w, h) => [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H];
  const cells = { arrow: cell(0, 0, 256, 512), land: cell(256, 0, 256, 256), star: cell(512, 0, 256, 256), simit: cell(768, 0, 256, 256), start: cell(256, 256, 512, 128) };
  if (!hasDom()) return { tex: null, cells };
  const [c, g] = canvas(W, H), r = rng(7); g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
  /** Tebeşirin yan yatırılmış ucu: aynı çizgiyi oynatarak birkaç kez geç. */
  const line = (pts, w = 15) => { for (let k = 0; k < 7; k++) { g.globalAlpha = 0.42; g.lineWidth = w * r.range(0.35, 0.8); g.beginPath(); pts.forEach(([x, y], i) => { const j = w * 0.3; g[i ? 'lineTo' : 'moveTo'](x + r.range(-j, j), y + r.range(-j, j)); }); g.stroke(); } g.globalAlpha = 1; };
  const ring = (x, y, q, w) => { const p = []; for (let i = 0; i <= 40; i++) p.push([x + Math.cos(i / 40 * 6.4) * q, y + Math.sin(i / 40 * 6.4) * q]); line(p, w); };
  line([[128, 40], [30, 168], [88, 168], [88, 330], [168, 330], [168, 168], [226, 168], [128, 40]], 20); // büyük ok
  for (let i = 0; i < 9; i++) line([[96, 180 + i * 17], [160, 168 + i * 17]], 13); for (let i = 0; i < 6; i++) line([[128 - 13 * i - 4, 62 + i * 19], [128 + 13 * i + 4, 58 + i * 19]], 13);
  line([[88, 378], [168, 378]], 20); line([[88, 428], [168, 428]], 18); line([[92, 474], [164, 474]], 14);
  const o = 256; for (const [a, b, u, v] of [[28, 28, 1, 1], [228, 28, -1, 1], [28, 228, 1, -1], [228, 228, -1, -1]]) line([[o + a + u * 58, b], [o + a, b], [o + a, b + v * 58]], 19); // iniş: köşeler ve çarpı
  line([[o + 88, 88], [o + 168, 168]], 21); line([[o + 168, 88], [o + 88, 168]], 21);
  ring(640, 128, 104, 17); const sp = []; for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 30 : 70; sp.push([640 + Math.cos(a) * q, 128 + Math.sin(a) * q]); } line(sp, 15);
  ring(896, 128, 104, 15); ring(896, 128, 62, 15); ring(896, 128, 30, 13); for (let i = 0; i < 22; i++) { const a = i * 0.9, q = 40 + (i % 3) * 7; line([[896 + Math.cos(a) * q, 128 + Math.sin(a) * q], [899 + Math.cos(a) * q, 130 + Math.sin(a) * q]], 8); }
  for (let i = 0; i < 16; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) for (let k = 0; k < 4; k++) line([[262 + i * 32, 264 + j * 30 + k * 7], [286 + i * 32, 262 + j * 30 + k * 7]], 9);
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 26000; i++) { g.globalAlpha = r.range(0.25, 0.85); const s = r.range(0.6, 2.6); g.fillRect(r() * W, r() * H, s * r.range(1, 2.5), s); } // taşın gözenekleri tebeşir tutmaz
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return { tex: texture(c), cells };
}
