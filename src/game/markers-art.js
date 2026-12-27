import * as THREE from 'three';
import { rng } from '../core/math.js';
import { upper } from '../i18n/index.js';
import { RACE_H, raceCells } from './race-art.js';
import { REKLAM_H, reklamCells, tipGelince } from '../world/reklam.js';

/** İşaretlerin bez ve yer boyası dokuları. Hücreler [u0,v0,u1,v1] (v aşağıdan yukarı). INK: konfeti. */
export const INK = { lime: '#fbf7ee', tile: '#c8502b', sun: '#ffc629', blue: '#1747a6', sea: '#12a0a8' };
/** Bütün yer boyası tek renktir: badana kremi. Taşta, tahtada, kiremitte ve toprakta aynı el çizmiş gibi durur. */
const CREAM = '#f6efe0';
/** Güneşte solmuş bez renkleri: bayrak kasabanın begonvilinden ve panjurundan yüksek sesle konuşmaz. */
export const CLOTH = { lime: '#f3ebda', tile: '#b9593c', sun: '#dfb354', blue: '#3b639c', night: '#26343f' };
/** Zorluk 1-5: parkur tabelalarındaki sıra (yeşil, mavi, kırmızı, siyah), en tepede begonvil. Boyada küçük çentik, bezde zemin. */
const GRADE = ['#5b8a4c', '#5b8a4c', '#3b6fae', '#b9473d', '#26343f', '#ab4377'];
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
function star(g, x, y, r, color) { g.fillStyle = color; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); g.fill(); }
/** Yarış damalısı: (x, y) köşesinden nx x ny kare. */
function checks(g, x, y, nx, ny, q, color) { g.fillStyle = color; for (let a = 0; a < nx; a++) for (let j = 0; j < ny; j++) if ((a + j) % 2 === 0) g.fillRect(x + a * q, y + j * q, q, q); }

/** Dikey yelken bayraklar: zorluk (transfer), puan bölgesi, kolilerin alındığı yer, teslimat kapısı, yarış başlangıcı, merdiven. */
const FEATHERS = ['grade1', 'grade2', 'grade3', 'grade4', 'grade5', 'star', 'koli', 'target', 'start', 'stairs'];
/**
 * Bez atlası (1024 en): banners = [{key, text, style}] -> cells[key]; style: 'race' | 'finish' | 'next' | 'gate'. Altında dikey bayraklar (FEATHERS), sonra yarışın kalıcı bezleri (race-art.js), en altta pankartlar (world/reklam.js).
 * `white`: köşe rengiyle boyanan düz yer (direkler). aspect: yatay bezin en/boy oranı.
 */
export function clothAtlas(banners) {
  const S = 1024, ch = 80, rows = Math.ceil(banners.length / 2), fw = 102, fh = 300, fy = rows * ch + 24, my = fy + fh + 4, ry = my + 150, ky = ry + RACE_H + 4, H = Math.ceil((ky + REKLAM_H) / 64) * 64, cells = {}, cell = (x, y, w, h, p = 1.5) => [(x + p) / S, 1 - (y + h - p) / H, (x + w - p) / S, 1 - (y + p) / H];
  const dom = hasDom(), [c, g] = dom ? canvas(S, H) : [null, null], r = rng(41);
  if (g) { g.fillStyle = '#fff'; g.fillRect(0, 0, S, H); }
  banners.forEach((b, i) => {
    const x = (i % 2) * 512, y = Math.floor(i / 2) * ch, w = 512, h = ch, st = b.style; cells[b.key] = cell(x, y, w, h); if (!g) return;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = { race: CLOTH.tile, finish: CLOTH.lime, next: CLOTH.sun, gate: CLOTH.lime }[st]; g.fillRect(x, y, w, h);
    if (st === 'finish') for (const e of [x, x + w - 128]) checks(g, e, y, 8, 5, 16, CLOTH.night);
    if (st === 'race') for (const e of [x + 12, x + w - 72]) checks(g, e, y + 10, 5, 5, 12, CLOTH.lime);
    if (st === 'next' || st === 'gate') { // aşağı bakan oklar: "buradan geç"
      g.lineWidth = h * 0.2; g.lineJoin = 'miter'; g.strokeStyle = st === 'next' ? CLOTH.night : CLOTH.tile;
      for (let a = 0; a < 7; a++) { const mx = x + w * (a + 0.5) / 7, s = h * 0.3; g.beginPath(); g.moveTo(mx - s, y + h * 0.28); g.lineTo(mx, y + h * 0.68); g.lineTo(mx + s, y + h * 0.28); g.stroke(); }
    }
    if (b.text) paintText(g, upper(b.text), x + w / 2, y + h / 2 + 2, h * 0.58, w - (st === 'race' ? 170 : 280), st === 'finish' ? CLOTH.night : CLOTH.lime, r);
    weave(g, x, y, w, h, r); g.restore();
  });
  FEATHERS.forEach((k, i) => {
    const x = i * fw, y = fy, m = x + 53; cells[k] = cell(x, y, fw, fh); if (!g) return; const grade = i < 5 ? i + 1 : 0;
    g.save(); g.beginPath(); g.rect(x, y, fw, fh); g.clip(); g.fillStyle = grade ? GRADE[grade] : { star: CLOTH.sun, koli: CLOTH.blue, target: CLOTH.tile, start: CLOTH.lime, stairs: CLOTH.blue }[k]; g.fillRect(x, y, fw, fh); g.lineJoin = 'miter';
    if (grade) { // yukarı oklar ve zorluk kadar çizgi
      g.strokeStyle = CLOTH.lime; g.lineWidth = 17; for (let a = 0; a < 2; a++) { g.beginPath(); g.moveTo(m - 30, y + 104 + a * 40); g.lineTo(m, y + 70 + a * 40); g.lineTo(m + 30, y + 104 + a * 40); g.stroke(); }
      g.fillStyle = CLOTH.lime; for (let a = 0; a < grade; a++) g.fillRect(m - 26, y + 266 - a * 21, 52, 11);
    } else if (k === 'star') { star(g, m, y + 112, 36, CLOTH.tile); g.fillStyle = CLOTH.night; g.fillRect(x, y + 236, fw, 12); g.fillRect(x, y + 256, fw, 12); }
    else if (k === 'koli') { g.fillStyle = '#d9a550'; g.fillRect(m - 34, y + 88, 68, 58); g.fillStyle = CLOTH.lime; g.fillRect(m - 34, y + 104, 68, 5); g.fillRect(m - 8, y + 88, 16, 30); } // kapağı bantlı kutu
    else if (k === 'target') { g.fillStyle = CLOTH.lime; for (let a = 0; a < 4; a++) g.fillRect(x, y + 74 + a * 52, fw, 24); }
    else if (k === 'start') { checks(g, x, y + 60, 6, 4, 17, CLOTH.night); g.fillStyle = CLOTH.tile; g.fillRect(x, y + 236, fw, 32); }
    else { g.strokeStyle = CLOTH.lime; g.lineWidth = 15; g.beginPath(); for (let a = 0; a < 4; a++) { g.lineTo(m - 36 + a * 17, y + 84 + a * 24); g.lineTo(m - 19 + a * 17, y + 84 + a * 24); } g.stroke(); } // inen basamaklar
    weave(g, x, y, fw, fh, r); g.restore();
  });
  mileCells(g, my, cells, cell, r); Object.assign(cells, raceCells(g, ry, cell, { weave, checks, r }));
  cells.white = [0.4, 1 - (fy - 8) / H, 0.6, 1 - (fy - 16) / H]; // iki sıra arasındaki boyanmamış şerit
  const tex = dom ? texture(c) : null, pankart = () => Object.assign(cells, reklamCells(g, ky, cell, (x, y, w, h) => weave(g, x, y, w, h, r))); pankart(); if (g) tipGelince(() => { pankart(); tex.needsUpdate = true; });
  return { tex, cells, aspect: 512 / ch };
}

/** Tek teker yapan sürücü, 72 birim en: yer boyasında ve tabelada aynı çizim (ui/icons.js TEKER'in kardeşi). */
function wheelie(g, x, y, k, color, floor = true) {
  g.save(); g.translate(x, y); g.scale(k, k); g.strokeStyle = g.fillStyle = color; g.lineCap = g.lineJoin = 'round'; if (floor) { g.lineWidth = 5; g.beginPath(); g.moveTo(-8, 73.5); g.lineTo(66, 73.5); g.stroke(); }
  g.translate(17, 58); g.rotate(-0.77); g.translate(-17, -58); const go = (w, d) => { g.lineWidth = w; g.stroke(new Path2D(d)); }; for (const c of [17, 69]) { g.lineWidth = 4.6; g.beginPath(); g.arc(c, 58, 12.5, 0, 7); g.stroke(); }
  go(4.8, 'M17 58 33 44 57 40.5 41 59zM33 44l8 15M69 58 59 33.5M52.5 32.5 62 31'); go(7.5, 'M41 59 48.5 45 29 34'); go(9.5, 'M29 33.5 45 18'); go(5.8, 'M45.5 19.5 47 31.5 57.5 31.5'); g.beginPath(); g.arc(55, 8, 8.4, 0, 7); g.fill(); g.restore();
}
/** Tek teker yolunun tabelaları: mavi boyalı tahta, sayıların tek tek kesiti (sayı köşelerden dizilir: rekor değişince doku çizilmez) ve başlangıç levhası. */
function mileCells(g, y, cells, cell, r) {
  const F = '0123456789m', plank = (x, w, h) => {
    g.fillStyle = CLOTH.blue; g.fillRect(x, y, w, h); for (let i = 0; i < 60; i++) { g.globalAlpha = r.range(0.03, 0.1); g.fillStyle = r.chance(0.5) ? '#fff' : '#0c1c33'; g.fillRect(x + r() * w * 0.7, y + r() * h, r.range(w * 0.1, w * 0.4), r.range(1, 2.5)); }
    g.globalAlpha = 0.45; g.fillStyle = '#0c1c33'; for (let k = 1; k < 3; k++) g.fillRect(x, y + h * k / 3, w, 2); g.globalAlpha = 1; g.strokeStyle = CLOTH.lime; g.lineWidth = 5; g.strokeRect(x + 7, y + 7, w - 14, h - 14);
  };
  cells.tahta = cell(0, y, 220, 120, 0); cells.milteker = cell(228, y, 188, 141, 0); [...F].forEach((ch, i) => { cells['n' + ch] = cell(424 + i * 54, y + 4, 50, 84, 1); }); if (!g) return;
  plank(0, 220, 120); plank(228, 188, 141); wheelie(g, 228 + 62, y + 24, 1.3, CLOTH.lime);
  [...F].forEach((ch, i) => { const x = 424 + i * 54; g.fillStyle = CLOTH.blue; g.fillRect(x - 2, y, 54, 92); paintText(g, ch, x + 25, y + 48, ch === 'm' ? 46 : 78, 47, CLOTH.lime, r); });
}

/**
 * Yer boyası atlası (1024x872, saydam): kalın fırçayla çekilmiş krem badana. Çevresindeki yumuşak koyuluk ıslak taşın izi gibidir ve
 * krem boyayı soluk kaldırımda da okutur. tick1..5: zorluk çentiği, tek renkli parça odur. Üst kenar sürüş yönünün ilerisidir.
 */
export function paintAtlas() {
  const W = 1024, H = 872, cell = (x, y, w, h) => [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H];
  const cells = { arrow: cell(0, 0, 256, 512), land: cell(256, 0, 256, 256), star: cell(512, 0, 256, 256), koli: cell(768, 0, 256, 256), start: cell(256, 256, 512, 128), chevron: cell(768, 256, 256, 160) };
  for (let i = 1; i < 6; i++) cells['tick' + i] = cell(256 + (i - 1) * 100, 388, 96, 120);
  const MARKS = 16; for (let i = 0; i < MARKS; i++) cells['m' + (i + 1) * 10] = cell((i % 8) * 128, 514 + (i >> 3) * 112, 128, 108); cells.teker = cell(0, 742, 200, 130); cells.cizgi = cell(210, 760, 512, 40);
  if (!hasDom()) return { tex: null, cells };
  const [c, g] = canvas(W, H), r = rng(7); g.lineCap = 'butt'; g.lineJoin = 'round';
  /** Bir boya parçası: gölgesi, düz kat, fırçanın sürüş yönünde bıraktığı izler. shape yolu kurar, width verilirse yol çizgidir. */
  const coat = (shape, width = 0, color = CREAM) => {
    const trace = () => { g.beginPath(); shape(); }, fill = () => { trace(); if (width) { g.lineWidth = width; g.stroke(); } else g.fill(); };
    g.fillStyle = g.strokeStyle = color; g.save(); g.shadowColor = 'rgba(52,32,18,.7)'; g.shadowBlur = 13; fill(); g.restore(); fill();
    if (!width) { g.lineWidth = 5; trace(); g.stroke(); } // köşeleri yuvarlat
  };
  const poly = pts => () => { pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); }, circle = (x, y, q) => () => g.arc(x, y, q, 0, 7);
  coat(poly([[128, 16], [240, 206], [166, 190], [166, 490], [90, 490], [90, 190], [16, 206]])); // kalkış oku: geniş uç, dolgun gövde
  coat(poly([[896, 268], [1008, 344], [1008, 402], [896, 326], [784, 402], [784, 344]])); // okun gerisindeki köşeli çizgi
  const o = 256; for (const [a, b, u, v] of [[24, 24, 1, 1], [232, 24, -1, 1], [24, 232, 1, -1], [232, 232, -1, -1]]) coat(() => { g.moveTo(o + a + u * 62, b); g.lineTo(o + a, b); g.lineTo(o + a, b + v * 62); }, 24); // iniş: köşeler ve çarpı
  coat(() => { g.moveTo(o + 84, 84); g.lineTo(o + 172, 172); g.moveTo(o + 172, 84); g.lineTo(o + 84, 172); }, 27);
  coat(circle(640, 128, 104), 19); coat(poly([...Array(10)].map((_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? 34 : 74; return [640 + Math.cos(a) * q, 128 + Math.sin(a) * q]; })));
  coat(() => g.roundRect(802, 44, 188, 168, 12), 24); coat(() => { g.moveTo(806, 98); g.lineTo(986, 98); }, 16); coat(() => { g.moveTo(896, 48); g.lineTo(896, 138); }, 40); // koli: kapağı bantlı kutu
  g.fillStyle = 'rgba(38,27,20,.62)'; g.fillRect(262, 262, 500, 116); for (let a = 0; a < 8; a++) coat(poly([[264 + a * 62, 264 + (a % 2) * 57], [326 + a * 62, 264 + (a % 2) * 57], [326 + a * 62, 320 + (a % 2) * 57], [264 + a * 62, 320 + (a % 2) * 57]])); // başlangıç: damalı şerit
  for (let i = 1; i < 6; i++) { const x = 256 + (i - 1) * 100; coat(() => g.roundRect(x + 14, 402, 68, 92, 14)); coat(() => g.roundRect(x + 23, 411, 50, 74, 9), 0, GRADE[i]); }
  g.save(); g.shadowColor = 'rgba(52,32,18,.7)'; g.shadowBlur = 11; for (let i = 0; i < MARKS; i++) paintText(g, String((i + 1) * 10), (i % 8) * 128 + 64, 514 + (i >> 3) * 112 + 56, 92, 112, CREAM, r); wheelie(g, 62, 758, 1.32, CREAM); g.fillStyle = CREAM; g.fillRect(218, 768, 496, 24); g.restore(); // tek teker yolu: metreler, resim, çizgi
  // Aşınma: fırça izleri boyunca seyrek çizik, taşın çıkıntısında kalkmış küçük pullar
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 1500; i++) { g.globalAlpha = r.range(0.08, 0.3); g.fillRect(r() * W, r() * H, r.range(0.8, 2), r.range(8, 46)); }
  for (let i = 0; i < 9000; i++) { g.globalAlpha = r.range(0.2, 0.7); const s = r.range(0.6, 2.2); g.fillRect(r() * W, r() * H, s * r.range(1, 2), s); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; return { tex: texture(c), cells };
}
