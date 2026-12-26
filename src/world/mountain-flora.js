import * as THREE from 'three';
import { clamp, lerp, rng } from '../core/math.js';
/**
 * Bitki kalıpları: yaprak atlası (canvas), yakın ağaç geometrileri ve uzak "afiş" atlası.
 * Yakın ağaç: eğri gövde + dallar + alfa kartlardan yaprak kümeleri. Uzak ağaç: aynı kartların 2B canvas'a
 * derinlik sırasıyla boyanmış hâli, tek dörtgen.
 */
const TAU = Math.PI * 2, T = 256, AW = 1024, AH = 512; // T: karo, AW, AH: doku (piksel)
export const TILE = { needle: 0, olive: 1, plane: 2, cypress: 3, maki: 4, heath: 5, grass: 6, bark: 7, spray: 8 };
const BASE = ['#55653a', '#747e5c', '#66793a', '#3d4b30', '#55633a', '#7d6a62', '#a8976b', '#7a6a5b'];
/** Çam karosu ikiye bölünür: üst yarı (needle) dal demetinin yandan, alt yarı (spray) sürgünlü dalın üstten görünüşü. [sol, üst, en, boy] piksel. */
const tileBox = t => (t === 0 ? [0, 0, T, T / 2] : t === 8 ? [0, T / 2, T, T / 2] : [(t % 4) * T, (t >> 2) * T, T, T]);
const tileUV = (t, u, v) => { const [x, y, w, h] = tileBox(t); return [(x + 3 + u * (w - 6)) / 1024, 1 - (y + 3 + (1 - v) * (h - 6)) / 512]; };
const mixHex = (a, b, k) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString();

/**
 * 8 karo: çam iğnesi, zeytin, çınar, servi, maki, funda, kuru ot, kabuk.
 * Yapraklar gerçek boydadır (çam iğnesi 13 cm, zeytin 6 cm, maki 3 cm): iri yapraklı kart uzaktan maket gibi durur. Her karo arkadan öne katman katman boyanır; bir katmanda
 * aynı tondaki yaprakların hepsi tek yolda toplanır, çünkü telefonda tuvalin işi yaprak sayısıyla değil yol sayısıyla artar.
 */
function paintLeaves() {
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH; const g = cv.getContext('2d'); g.lineCap = 'round'; g.lineJoin = 'round';
  const tile = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * T, (i >> 2) * T, T, T); g.clip(); g.translate((i % 4) * T, (i >> 2) * T); fn(rng(400 + i)); g.restore(); };
  /** depth katman, tones: koyudan açığa renkler. put(d, ink): d 0 arka .. 1 ön; ink(k) k tonunun (0..1) yolunu verir. w: çizgi kalınlığı, 0 ise yollar doldurulur. */
  const heap = (depth, tones, w, put) => { for (let d = 0; d < depth; d++) { const n = tones.length, P = tones.map(() => new Path2D()); put(depth > 1 ? d / (depth - 1) : 1, k => P[clamp(k * n | 0, 0, n - 1)]); P.forEach((q, i) => { if (w) { g.strokeStyle = tones[i]; g.lineWidth = w; g.stroke(q); } else { g.fillStyle = tones[i]; g.fill(q); } }); } };
  const ramp = (n, ...c) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1) * (c.length - 1), k = Math.min(c.length - 2, t | 0); return mixHex(c[k], c[k + 1], t - k); });
  const leaf = (P, x, y, a, l, w) => { const c = Math.cos(a), d = Math.sin(a), mx = x + c * l * 0.5, my = y + d * l * 0.5; P.moveTo(x, y); P.quadraticCurveTo(mx - d * w, my + c * w, x + c * l, y + d * l); P.quadraticCurveTo(mx + d * w, my - c * w, x, y); };
  const twig = (P, x0, y0, x1, y1) => { P.moveTo(x0, y0); P.quadraticCurveTo((x0 + x1) / 2, y0 * 0.7 + y1 * 0.3, x1, y1); }, WOOD = ['#54463a', '#6d5b4b'];
  const PINE = ramp(8, '#202b1a', '#3d5030', '#64783f', '#8a9a55', '#b0b273');
  /** Bir sürgün: ucundan yelpaze gibi açılan ince iğneler; yukarı bakanlar güneşte, aşağıdakiler gölgededir. f: ışığı. */
  const shoot = (r, ink, x, y, a, l, n, f) => { const c = Math.cos(a) * 3, d = Math.sin(a) * 3; for (let i = 0; i < n; i++) { const t = (i + r.range(-0.3, 0.3)) / (n - 1) * 2 - 1, b = a + t * 1.8, q = l * (1 - Math.abs(t) * 0.25) * r.range(0.75, 1.12), P = ink(f - Math.sin(b) * 0.2 + r.range(-0.08, 0.08)); P.moveTo(x - c, y - d); P.lineTo(x + Math.cos(b) * q, y + Math.sin(b) * q); } };
  /** Sürgün öbeği. C: öbekçikler [x, y, rx, ry]. Arka katman sık ve koyu, öndekiler seyrek ve aydınlıktır; aralarında karanlık kalır, öbek dolu ama pamuk gibi değildir. */
  const boughs = (r, C, depth) => { heap(1, WOOD, 2.2, (d, ink) => { for (const [x, y] of C) twig(ink(r()), 128, 116, x, y); }); heap(depth, PINE, 1.2, (d, ink) => { for (const [x, y, rx, ry] of C) for (let k = 0, m = Math.round(rx * ry / 34 * (1 - d * 0.62)); k < m; k++) { const a = r() * TAU, q = Math.sqrt(r()) * 1.06, u = Math.cos(a) * q, v = Math.sin(a) * q - d * 0.12; shoot(r, ink, x + u * rx, y + v * ry, Math.atan2(v * 0.9 - 0.7, u * 1.2), r.range(11, 17), 12, 0.02 + d * 0.42 - v * 0.2 + r.range(-0.1, 0.12)); } }); };
  tile(0, r => { // çam: üstte öbeğin yandan, altta dalın üstten görünüşü
    g.save(); g.beginPath(); g.rect(0, 0, T, 126); g.clip(); boughs(r, [[56, 76, 34, 21], [112, 50, 40, 25], [172, 62, 38, 22], [214, 84, 25, 15], [92, 94, 40, 13], [154, 96, 40, 12], [28, 92, 16, 10]], 4); g.restore();
    g.save(); g.beginPath(); g.rect(0, 130, T, 126); g.clip(); g.translate(0, 128); g.scale(1, 0.5); heap(1, WOOD, 3, (d, ink) => { twig(ink(1), 0, 130, 214, 124); for (let k = 0; k < 9; k++) twig(ink(0), 20 + k * 20, 128, 46 + k * 21, 128 + (k % 2 ? 1 : -1) * (88 - k * 6)); }); // kart karedir, karo yarım: iğneler enine basık çizilir ki kartta uzamasın
    boughs(r, [[70, 64, 26, 24], [120, 48, 29, 24], [172, 62, 28, 27], [92, 196, 28, 24], [146, 204, 30, 24], [196, 178, 24, 27], [222, 120, 20, 30], [134, 126, 46, 17]], 3); g.restore();
  });
  /** Yuvarlak bir öbeğe dağılmış ince dallar ve üstlerinde iki yanlı yapraklar. */
  const sprigs = (r, n, R, len, step, l, w, ink, f) => { for (let k = 0; k < n; k++) { const a0 = r() * TAU, q = Math.sqrt(r()) * R, x = 128 + Math.cos(a0) * q, y = 128 + Math.sin(a0) * q * 0.94, a = a0 + r.range(-1.1, 1.1), s = f + (128 - y) / R * 0.17; for (let t = 0, i = 0; t < len; t += step, i++) leaf(ink(s + r.range(-0.12, 0.12)), x + Math.cos(a) * t, y + Math.sin(a) * t, a + (i % 2 ? 1 : -1) * r.range(0.45, 1), l * r.range(0.8, 1.15), w * r.range(0.8, 1.2)); } };
  tile(1, r => { heap(1, WOOD, 1.6, (d, ink) => { for (let k = 0; k < 40; k++) { const a = r() * TAU, q = r.range(50, 104); twig(ink(r()), 128, 132, 128 + Math.cos(a) * q, 128 + Math.sin(a) * q); } }); heap(4, ramp(7, '#39442f', '#5f6b4a', '#8a9370', '#b9bd9f'), 0, (d, ink) => sprigs(r, 34, 86 - d * 10, 40, 4.6, 12.5, 2.3, ink, 0.12 + d * 0.42)); });
  tile(2, r => heap(4, ramp(7, '#2c3a1f', '#4c5f2e', '#738545', '#9ca163'), 0, (d, ink) => { for (let k = 0; k < 96; k++) { const a = r() * TAU, q = Math.sqrt(r()) * (100 - d * 8), x = 128 + Math.cos(a) * q, y = 128 + Math.sin(a) * q, b = r() * TAU, P = ink(0.12 + d * 0.42 + (128 - y) / 100 * 0.16 + r.range(-0.14, 0.14)), s = r.range(9, 14); for (let i = -2; i <= 2; i++) leaf(P, x, y, b + i * 0.62, s * (1.1 - Math.abs(i) * 0.16), s * 0.3); } }));
  tile(3, r => heap(3, ramp(7, '#1d2a20', '#324029', '#4e5f38', '#75804f'), 1.3, (d, ink) => { for (let k = 0; k < 130; k++) { const x = r.range(36, 220), y = r.range(34, 252), f = 0.1 + d * 0.42 + r.range(-0.1, 0.1); for (let i = 0; i < 9; i++) { const b = -Math.PI / 2 + r.range(-0.42, 0.42) + (128 - x) * 0.0012, l = r.range(12, 25), P = ink(f + r.range(-0.12, 0.12)), x0 = x + r.range(-4, 4), y0 = y + r.range(-8, 8); P.moveTo(x0, y0); P.quadraticCurveTo(x0 + Math.cos(b) * l * 0.7, y0 - l * 0.4, x0 + Math.cos(b) * l * 0.8, y0 - l); } } }));
  tile(4, r => { heap(1, WOOD, 1.4, (d, ink) => { for (let k = 0; k < 34; k++) { const a = r() * TAU, q = r.range(50, 100); twig(ink(r()), 128, 150, 128 + Math.cos(a) * q, 128 + Math.sin(a) * q); } }); heap(4, ramp(7, '#242e1c', '#3f4e2a', '#64733c', '#8f9455'), 0, (d, ink) => sprigs(r, 84, 100 - d * 10, 17, 3.4, 7.5, 2.7, ink, 0.12 + d * 0.42)); });
  /** Dipten yelpaze gibi açılan ince saplar. end(x, y, a, u): sapın ucu ve yönü, u: 0 dip .. 1 uç. */
  const fan = (r, ink, n, base, open, l0, l1, end) => { for (let k = 0; k < n; k++) { const x0 = 128 + r.range(-base, base), a = -Math.PI / 2 + r.range(-open, open) + (x0 - 128) * 0.004, l = r.range(l0, l1), x = clamp(x0 + Math.cos(a) * l, 5, 251), y = 254 + Math.sin(a) * l, P = ink(r()); P.moveTo(x0, 256); P.quadraticCurveTo(x0 + (x - x0) * 0.25, 256 - l * 0.6, x, y); end?.(x, y, x0, a, l); } };
  tile(5, r => { const S = []; heap(3, ramp(4, '#453f2c', '#77704b'), 1.3, (d, ink) => fan(r, ink, 40, 40, 0.8, 90, 205, (x, y, x0, a, l) => S.push([x, y, x0, l]))); // funda: ince dallar, dip yeşili, uçta solgun küçük çiçekler
    const dots = (tones, n, lo, hi, w) => heap(1, tones, w, (d, ink) => { for (const [x, y, x0, l] of S) for (let i = 0; i < n; i++) { const t = r.range(lo, hi), px = lerp(x0, x, t * t) + r.range(-6, 6), py = 256 - (256 - y) * t + r.range(-4, 4), P = ink(r()); P.moveTo(px, py); P.lineTo(px + r.range(-1.6, 1.6), py - 2.2); } }); dots(ramp(4, '#39452a', '#75804c'), 11, 0.2, 0.75, 1.8); dots(ramp(5, '#7e5468', '#a97f93', '#cdb0bd'), 12, 0.62, 1.02, 2.3); });
  tile(6, r => { heap(3, ramp(7, '#6f6a42', '#93855a', '#b5a273', '#d3c497'), 1.25, (d, ink) => fan(r, ink, 100, 50, 0.6, 80 + d * 30, 238, (x, y, x0, a) => { if (r() < 0.3) { const P = ink(0.8); for (let i = 0; i < 5; i++) { P.moveTo(x - Math.cos(a) * i * 3, y - Math.sin(a) * i * 3); P.lineTo(x - Math.cos(a) * i * 3 + r.range(-2, 2), y - Math.sin(a) * i * 3 - 4); } } })); heap(1, ramp(4, '#5f6a3a', '#8b8d55'), 1.3, (d, ink) => fan(r, ink, 60, 46, 0.75, 40, 120)); });
  tile(7, r => { // kabuk: boyuna pul pul levhalar, aralarında koyu yarık. Karonun eni gövdenin çevresidir: kenardan taşan levha öbür yandan girer
    const W = T - 6; g.fillStyle = '#41352c'; g.fillRect(0, 0, T, T);
    heap(3, ramp(7, '#5d4d41', '#7a6a5b', '#8f7f6e', '#a08a76'), 0, (d, ink) => { for (let k = 0; k < 150; k++) { const x = r.range(3, W), y = r.range(-40, T), w = r.range(8, 19), h = r.range(24, 62), P = ink(r()), J = Array.from({ length: 6 }, () => r.range(-3.5, 3.5)); for (const o of [-W, 0, W]) if (x + o < T && x + o + w > 0) { P.moveTo(x + o + J[0], y); P.lineTo(x + o + w * 0.6, y - 3 + J[1]); P.lineTo(x + o + w + J[2], y + h * 0.3); P.lineTo(x + o + w + J[3], y + h * 0.8); P.lineTo(x + o + w * 0.4, y + h + J[4]); P.lineTo(x + o + J[5], y + h * 0.7); } } });
    heap(1, ['rgba(38,29,23,.5)', 'rgba(190,168,146,.35)'], 1.1, (d, ink) => { for (let k = 0; k < 420; k++) { const x = r.range(3, T - 3), y = r.range(0, T), P = ink(r()); P.moveTo(x, y); P.lineTo(x + r.range(-1.5, 1.5), y + r.range(4, 14)); } });
  });
  return cv;
}
/** Tuvalin pikselleri, alttan üste. Saydam yerlerin rengi karonun kendi rengidir (base): küçültülen dokuda yaprağın kenarı kararmasın. */
function pixels(cv, base) {
  const img = cv.getContext('2d').getImageData(0, 0, AW, AH).data, out = new Uint8Array(AW * AH * 4), C = base.map(c => { const n = parseInt(c.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; });
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) { const s = (y * AW + x) * 4, d = ((AH - 1 - y) * AW + x) * 4, a = img[s + 3], b = C[Math.floor(y / T) * 4 + Math.floor(x / T)], k = a / 255; for (let q = 0; q < 3; q++) out[d + q] = Math.round(b[q] * (1 - k) + img[s + q] * k); out[d + 3] = a; }
  return out;
}
/** Yaprakların (near) ve uzak afişlerin (far) pikselleri. On binlerce çizgi telefonda bir saniyeyi bulur: pişmiş dünyada hazır gelirler (nature.js). */
export function paintAtlases(plants) { const cv = paintLeaves(); return { near: pixels(cv, BASE), far: pixels(paintFar(cv, plants), DEEP) }; }
export function atlasTexture(data) {
  const t = new THREE.DataTexture(data, AW, AH); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Tek ağaç/çalı kalıbı kurar. */
class Plant {
  constructor(seed) { this.r = rng(seed); this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; this.cards = []; this.tubes = []; }
  tube(pts, rad, seg, tint = [1, 1, 1], top = tint) { // tint: dipteki, top: uçtaki renk
    const o = this.p.length / 3; let v = 0; this.tubes.push({ pts, rad, tint });
    for (let k = 0; k < pts.length; k++) { if (k) v += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]); for (let q = 0; q <= seg; q++) { const a = q / seg * TAU, c = Math.cos(a), s = Math.sin(a); this.p.push(pts[k][0] + c * rad[k], pts[k][1], pts[k][2] + s * rad[k]); this.n.push(c, 0.1, s); this.u.push(...tileUV(7, q / seg, (v * 0.45) % 1)); const d = clamp(0.75 + pts[k][1] * 0.08, 0.7, 1), f = k / (pts.length - 1); for (let e = 0; e < 3; e++) this.c.push(lerp(tint[e], top[e], f) * d); } }
    for (let k = 0; k < pts.length - 1; k++) for (let q = 0; q < seg; q++) { const a = o + k * (seg + 1) + q, b = a + seg + 1; this.i.push(a, b, b + 1, a, b + 1, a + 1); }
  }
  /** Kart: merkez, sağ ve yukarı yarım vektörler, karo; normal = ışık için yapay (kümeden dışa); k, low: üst ve alt kenarın parlaklığı. */
  card(c, R, U, tile, N, k, low = k) {
    const o = this.p.length / 3; this.cards.push({ c, R, U, tile, k: (k + low) / 2 });
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = b < 0 ? low : k; this.p.push(c[0] + R[0] * a + U[0] * b, c[1] + R[1] * a + U[1] * b, c[2] + R[2] * a + U[2] * b); this.n.push(N[0], N[1], N[2]); this.u.push(...tileUV(tile, a / 2 + 0.5, b / 2 + 0.5)); this.c.push(q, q, q * 0.98); }
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  /** Yaprak kümesi: elipsoit yüzeyine dağılmış, rastgele dönük kartlar. */
  clump(x, y, z, rx, ry, n, size, tile, crown) {
    const { r } = this;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n * 2 - 1, a = i * 2.39996 + r() * 0.6, q = Math.sqrt(1 - u * u), dx = q * Math.cos(a), dy = u, dz = q * Math.sin(a), f = r.range(0.35, 0.75), s = size * r.range(0.82, 1.18) / 2;
      const c = [x + dx * rx * f, y + dy * ry * f, z + dz * rx * f], t = r() * TAU, lean = r.range(-0.55, 0.55), R = [Math.cos(t) * s, 0, Math.sin(t) * s], w = [-Math.sin(t), 0, Math.cos(t)], U = [w[0] * Math.sin(lean) * s, Math.cos(lean) * s, w[2] * Math.sin(lean) * s];
      const ox = c[0] - crown[0], oy = (c[1] - crown[1]) * 1.2, oz = c[2] - crown[2], l = Math.hypot(ox, oy, oz) || 1, N = [ox / l, oy / l * 0.8 + 0.45, oz / l], m = Math.hypot(...N), rel = clamp(l / crown[3], 0, 1);
      this.card(c, R, U, tile, [N[0] / m, N[1] / m, N[2] / m], clamp(0.52 + rel * 0.34 + dy * 0.16 + (c[1] - crown[1]) / crown[3] * 0.12, 0.42, 1.12) * r.range(0.92, 1.08));
    }
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); return g; }
}
const curve = (r, a, b, wob, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, w = Math.sin(t * Math.PI) * wob; return [lerp(a[0], b[0], t) + r.range(-w, w), lerp(a[1], b[1], t), lerp(a[2], b[2], t) + r.range(-w, w)]; });
/**
 * İğne yaprak öbeği: dalın dış ucunda yuvarlak bir küme. Bir devrik kart (dalın üstten görünüşü), dal boyunca bir dik kart ve onu çaprazlayan iki kart; hiçbiri yatay durmaz.
 * e: öbeğin ortası, a: dalın yönü, L, W, h: boyu, eni, kalınlığı, rise: dışa doğru yükselme (rad), k: parlaklık.
 */
function pad(P, e, a, L, W, h, rise, k) {
  const { r } = P, c = Math.cos(a), s = Math.sin(a), cr = Math.cos(rise), sr = Math.sin(rise), N = [c * 0.5, 0.8, s * 0.5], roll = r.range(-0.42, 0.42), D = [c * cr, sr, s * cr], at = (t, y) => [e[0] + D[0] * t * L, e[1] + D[1] * t * L + y, e[2] + D[2] * t * L];
  P.card(at(0, h * 0.12), D.map(v => v * L * 0.54), [-s * W / 2, Math.sin(roll) * W / 2, c * W / 2], TILE.spray, N, k * 0.9);
  P.card(at(0, h * 0.2), D.map(v => v * L * 0.52), [-s * h * 0.2, h * 0.62, c * h * 0.2], TILE.needle, N, k * 1.06, k * 0.68);
  for (const t of [-0.5, 0.5]) { const b = a + Math.PI / 2 + t * 0.9 + r.range(-0.3, 0.3), w = W * 0.47, lean = r.range(-0.2, 0.2) + t * 0.6; P.card(at(t * 0.55, h * 0.18), [Math.cos(b) * w, r.range(-0.22, 0.22) * w, Math.sin(b) * w], [c * h * 0.56 * lean, h * 0.6, s * h * 0.56 * lean], TILE.needle, [N[0] + c * t * 0.5, N[1], N[2] + s * t * 0.5], k * r.range(0.98, 1.12), k * 0.66); }
}
/** Çamın eğri gövdesi ve üstünde bir noktayı veren işlev. Kabuk dipte boz, yukarıda kızıldır. */
function pineTrunk(P, H, top) { const trunk = curve(P.r, [0, -0.5, 0], top, 0.28, 5), rad = trunk.map((_, i) => lerp(0.25, 0.06, i / 5) * H / 9); rad[0] *= 1.4; P.tube(trunk, rad, 6, [0.94, 0.9, 0.87], [1.2, 0.94, 0.78]); return t => { const f = clamp(t, 0, 0.999) * 5, i = f | 0; return trunk[i].map((v, q) => lerp(v, trunk[i + 1][q], f - i)); }; }
/** Kızılçam: çıplak gövde, burgu burgu dizilmiş dallar. Her dalın ucunda ayrı boyda ve yükseklikte bir iğne öbeği vardır; aralarından gökyüzü görünür, taç kat kat raf gibi durmaz. */
function pine(seed, H, spread, low, lean, n = 17) {
  const P = new Plant(seed), { r } = P, at = pineTrunk(P, H, [lean, H * 0.93, r.range(-0.3, 0.3)]), k = H / 9;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), t = lerp(low, 0.95, f ** 0.92) + r.range(-0.03, 0.03), b = at(t - 0.04), a = i * 2.4 + r.range(-0.45, 0.45), L = spread * (0.5 + 0.62 * Math.sin(Math.min(1, f * 0.86 + 0.2) * Math.PI)) * r.range(0.68, 1.14), rise = r.range(0.06, 0.42) + f * 0.3, e = [b[0] + Math.cos(a) * L * 0.68, b[1] + L * 0.68 * Math.tan(rise), b[2] + Math.sin(a) * L * 0.68], q = clamp(L * 1.02, 1.35, 2.7) * r.range(0.86, 1.1);
    if (i < n - 4) P.tube([b, e], [0.055 * k, 0.025], 3, [0.94, 0.84, 0.76]); pad(P, e, a, q, q * r.range(0.8, 1.02), q * r.range(0.34, 0.5) + 0.25 * k, rise * 0.8, lerp(0.8, 1.05, f) * r.range(0.9, 1.08));
  }
  const e = at(0.999); for (const a of [0.7, 2.27]) { const c = Math.cos(a), s = Math.sin(a), N = [-s * 0.3, 0.92, c * 0.3]; P.card([e[0], e[1] + 0.12 * k, e[2]], [c * 0.8 * k, 0, s * 0.8 * k], [s * 0.1 * k, 0.62 * k, -c * 0.1 * k], TILE.needle, N, 1.08, 0.78); }
  return P;
}
/** Fıstık çamı: eğik gövde, yukarıda çatallanan dallar, altı düz şemsiye taç. */
function umbrella(seed, H, spread, lean) {
  const P = new Plant(seed), { r } = P, at = pineTrunk(P, H, [lean, H * 0.86, r.range(-0.3, 0.3)]), fork = at(0.6), x = at(0.97)[0] * 0.8, ring = (n, R, y, q, h, k, a0) => { for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n + r.range(-0.16, 0.16), L = spread * R * r.range(0.9, 1.1), e = [x + Math.cos(a) * L, H * (y + r.range(-0.018, 0.018)), Math.sin(a) * L]; if (n > 7 && i % 2 === 0) P.tube([fork, [lerp(fork[0], e[0], 0.5), lerp(fork[1], e[1], 0.68), lerp(fork[2], e[2], 0.5)], [e[0], e[1] + 0.05, e[2]]], [0.1, 0.065, 0.028], 3, [1.05, 0.9, 0.8]); pad(P, e, a, q, q * 1.05, h, n > 7 ? -0.06 : 0.04, k * r.range(0.95, 1.05)); } };
  ring(9, 0.7, 0.75, 1.75, 0.85, 0.9, 0); ring(5, 0.36, 0.84, 1.8, 0.9, 1.02, 0.5); ring(1, 0, 0.92, 1.7, 0.75, 1.1, r() * TAU); return P;
}
function cypress(seed, H, w) {
  const P = new Plant(seed), { r } = P, crown = [0, H * 0.5, 0, H * 0.5]; P.tube([[0, -0.4, 0], [0, 0.9, 0], [0, H * 0.6, 0]], [0.17, 0.14, 0.05], 5, [0.85, 0.85, 0.85]); const n = 11;
  for (let i = 0; i < n; i++) { const t = i / (n - 1), R = w * Math.sin(clamp(0.1 + t * 0.86, 0, 1) * Math.PI) ** 0.6 * (1 - t * 0.5), y = 0.6 + t * (H - 1.4), h = H / n * 1.7; for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + i * 0.55 + r.range(-0.2, 0.2), nx = Math.cos(a), nz = Math.sin(a), s = R * 1.18; P.card([nx * R * 0.42, y + r.range(-0.1, 0.2), nz * R * 0.42], [-nz * s, 0, nx * s], [-nx * h * 0.13, h, -nz * h * 0.13], 3, [nx * 0.9, 0.4, nz * 0.9], 0.62 + t * 0.35 + r.range(-0.05, 0.08)); } } void crown; return P;
}
/** Zeytin: burulmuş, çoğu kez çift gövde; gümüşi, alçak geniş taç. */
function olive(seed, H, twin) {
  const P = new Plant(seed), { r } = P, g = [0.95, 0.98, 0.95], fork = [0.12, H * 0.33, 0], crown = [0, H * 0.66, 0, H * 0.5]; P.tube([[0, -0.4, 0], [0.09, 0.25, 0.05], [-0.07, 0.75, -0.04], fork], [0.42, 0.29, 0.22, 0.2], 7, g); if (twin) P.tube([[0.28, -0.4, 0.12], [0.24, 0.4, 0.2], [0.02, 1.0, 0.1]], [0.2, 0.14, 0.12], 5, g);
  const n = 7; for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 0.5, L = H * r.range(0.27, 0.36), e = [Math.cos(a) * L, H * r.range(0.56, 0.72), Math.sin(a) * L]; P.tube(curve(r, fork, e, 0.14, 2), [0.13, 0.08, 0.035], 4, g); P.clump(e[0], e[1] + 0.1, e[2], H * 0.23, H * 0.18, 8, H * 0.36, 1, crown); }
  P.clump(0.1, H * 0.84, 0, H * 0.27, H * 0.15, 8, H * 0.38, 1, crown); return P;
}
function plane(seed, H) {
  const P = new Plant(seed), { r } = P, g = [1.35, 1.45, 1.4], fork = [0.1, H * 0.27, 0], crown = [0, H * 0.64, 0, H * 0.46]; P.tube([[0, -0.5, 0], [0.05, 0.6, 0], [-0.05, H * 0.15, 0.05], fork], [0.75, 0.46, 0.4, 0.36], 8, g);
  for (let i = 0; i < 9; i++) { const a = i * 2.4, up = i / 8, L = H * lerp(0.34, 0.12, up) * r.range(0.9, 1.1), e = [Math.cos(a) * L, H * lerp(0.5, 0.88, up), Math.sin(a) * L]; P.tube(curve(r, fork, e, 0.25, 3), [0.26, 0.17, 0.1, 0.05], 4, g); P.clump(e[0], e[1], e[2], H * 0.18, H * 0.13, 10, H * 0.27, 2, crown); } return P;
}
function bush(seed, h, tile, n, size) { const P = new Plant(seed), c = [0, h * 0.3, 0, h * 0.9]; P.clump(0, h * 0.42, 0, h * 0.75, h * 0.42, n, size, tile, c); return P; }
/** Dik kartlı ot/funda. */
function tuft(seed, w, h, tile, n, k) { const P = new Plant(seed), { r } = P; for (let i = 0; i < n; i++) { const a = i / n * Math.PI + r() * 0.4, x = r.range(-0.12, 0.12), z = r.range(-0.12, 0.12); P.card([x, h / 2 - 0.05, z], [Math.cos(a) * w / 2, 0, Math.sin(a) * w / 2], [r.range(-0.06, 0.06), h / 2, r.range(-0.06, 0.06)], tile, [0, 1, 0], k); } return P; }

/** kind -> {plant, r gövde, H boy, W en, size uzak afişin kenarı (FAR türlerinde)} */
export function makePlants() {
  const L = {
    cam0: { plant: pine(11, 9.5, 2.8, 0.4, 0.5), r: 0.27 }, cam1: { plant: pine(23, 11.5, 2.8, 0.48, -0.4), r: 0.3 }, cam2: { plant: umbrella(37, 7, 2.9, 0.9), r: 0.22 }, servi: { plant: cypress(5, 9, 0.95), r: 0.3 },
    zeytin0: { plant: olive(61, 4.2, true), r: 0.36 }, zeytin1: { plant: olive(67, 3.6, false), r: 0.3 }, cinar: { plant: plane(71, 12.5), r: 0.5 }, cali: { plant: bush(81, 1.3, 4, 11, 1.25), r: 0 },
    cali2: { plant: bush(83, 0.75, 4, 7, 0.95), r: 0 }, funda: { plant: tuft(85, 0.95, 0.62, 5, 4, 1), r: 0 }, ot: { plant: tuft(87, 0.95, 0.62, 6, 3, 1), r: 0 }, ot2: { plant: tuft(89, 0.75, 0.38, 6, 3, 1.05), r: 0 },
  };
  for (const k in L) { const e = L[k]; e.geo = e.plant.geometry(); e.geo.computeBoundingBox(); const b = e.geo.boundingBox; e.H = b.max.y; e.W = Math.max(b.max.x, -b.min.x, b.max.z, -b.min.z) * 2; e.tris = e.plant.i.length / 3; }
  for (const k of FAR) L[k].size = Math.max(L[k].H, L[k].W) * T / 250; return L; // afişin boyu (m): bitki karonun 250 pikseline sığar
}
/** Uzak afişler: 4x2 karo. Işık soldan ve yukarıdan; asıl ışık yine malzemeden gelir. */
export const FAR = ['cam0', 'cam1', 'cam2', 'servi', 'zeytin0', 'zeytin1', 'cinar', 'cali'];
const DEEP = ['#4d6533', '#4d6533', '#4d6533', '#33492b', '#707c56', '#707c56', '#64803a', '#55662f'];
function paintFar(leaf, plants) {
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH; const g = cv.getContext('2d'), tiles = new Map();
  const tinted = (tile, k) => { const q = Math.round(clamp(k, 0.4, 1.2) * 10), id = tile * 100 + q; let c = tiles.get(id); if (c) return c; c = document.createElement('canvas'); c.width = c.height = 128; const h = c.getContext('2d'); h.drawImage(leaf, ...tileBox(tile), 0, 0, 128, 128); h.globalCompositeOperation = 'source-atop'; const d = q / 10; if (d < 1) { h.fillStyle = `rgba(14,22,10,${(1 - d) * 0.95})`; h.fillRect(0, 0, 128, 128); } tiles.set(id, c); return c; };
  FAR.forEach((id, i) => {
    const e = plants[id], P = e.plant, s = 250 / Math.max(e.H, e.W), ox = (i % 4) * T + 128, oy = (i >> 2) * T + 253, X = p => ox + p[0] * s, Y = p => oy - Math.max(0, p[1]) * s; g.save(); g.beginPath(); g.rect((i % 4) * T, (i >> 2) * T, T, T); g.clip();
    const items = [...P.tubes.map(t => ({ z: t.pts[t.pts.length - 1][2] - 0.2, t })), ...P.cards.map(c => ({ z: c.c[2], c }))].sort((a, b) => a.z - b.z);
    for (const it of items) {
      if (it.t) { const { pts, rad, tint } = it.t; g.strokeStyle = '#' + new THREE.Color('#7f6d5d').multiply(new THREE.Color().setRGB(...tint)).getHexString(); g.lineCap = 'round'; for (let k = 0; k < pts.length - 1; k++) { g.lineWidth = Math.max(1.2, (rad[k] + rad[k + 1]) * s); g.beginPath(); g.moveTo(X(pts[k]), Y(pts[k])); g.lineTo(X(pts[k + 1]), Y(pts[k + 1])); g.stroke(); } continue; }
      const { c, R, U, tile, k } = it.c, wide = v => Math.max(Math.abs(v[0]), Math.hypot(...v) * 0.72) * (v[0] < 0 ? -s : s), up = Math.abs(R[1]) > Math.abs(R[0]) + Math.abs(R[2]), w = up ? R[0] * s : wide(R), ux = up ? wide(U) : U[0] * s, uy = -U[1] * s, light = k + clamp(-c[0] * 0.03, -0.08, 0.08) + it.z * 0.02;
      g.setTransform(w / 64, -R[1] * s / 64, -ux / 64, -uy / 64, X(c), oy - c[1] * s); g.drawImage(tinted(tile, light), -64, -64, 128, 128); g.setTransform(1, 0, 0, 1, 0, 0);
    }
    g.restore();
  });
  return cv;
}
export const farUV = (i, u, v) => [((i % 4) + 0.004 + u * 0.992) / 4, 1 - ((i >> 2) + 0.004 + (1 - v) * 0.992) / 2];
