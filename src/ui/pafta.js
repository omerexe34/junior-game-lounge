import { SINIR, HARF, VERI, DAIRE, MEYDAN } from './pafta-veri.js';

/**
 * Basılı kasaba haritası. Kasabanın planından çizgi çizgi çizilir (tools/arayuz/pafta.mjs): her ölçekte keskindir, resim taşımaz.
 * Zemin gri tonlarıdır, basamaklar koyu, hatlar mürekkep, seçili hat sarıdır. Harita ekranı, moladaki parça ve köşedeki küçük harita aynı çizimi kullanır.
 */
/** Boyalar: açık olan sayfalardaki, koyu olan sürüşte köşedeki haritanın. Renk yalnız iki şeyi ayırır: basamak ve oyuncu. */
const ACIK = { dis: '#dfe5e9', deniz: '#b9c8d3', kara: '#f3f5f6', yamac: '#e5eae9', yuksek: '#d7dfde', bahce: '#d4dfd5', meydan: '#ffffff', yol: '#ffffff', kenar: '#b3bfc8', duvar: '#93a1ad', ev: '#cdd6dc', cati: '#aebbc5', basamak: '#5b6b78', ara: '#ffffff', agac: '#c2cfc5' };
const KOYU = { dis: '#0c151d', deniz: '#0c151d', kara: '#24333f', yamac: '#2a3a47', yuksek: '#31424f', bahce: '#2a3d42', meydan: '#3d4e5b', yol: '#566673', kenar: '#1b2833', duvar: '#6d7d8a', ev: '#3b4c59', cati: '#4a5b68', basamak: '#ffffff', ara: '#24333f', agac: '#2f4447' };
export const [X0, Z0, X1, Z1] = SINIR;

const at = new Uint8Array(128); for (let i = 0; i < HARF.length; i++) at[HARF.charCodeAt(i)] = i;
/** Tabanı 44 olan yazıyı sayılara çevirir (tools/arayuz/pafta.mjs put). */
function unpack(t) { const out = []; let n = 0, k = 1; for (let i = 0; i < t.length; i++) { const v = at[t.charCodeAt(i)]; if (v >= 44) { n += (v - 44) * k; k *= 44; } else { n += v * k; out.push(n & 1 ? -(n + 1) / 2 : n / 2); n = 0; k = 1; } } return out; }
/** Çizgiler: [[x, z, x, z …] …], metre. */
export function lines(t) { const q = unpack(t), out = []; for (let i = 1; i < q.length;) { const n = q[i++], p = new Float32Array(n * 2); let x = 0, z = 0; for (let k = 0; k < n; k++) { p[k * 2] = (x += q[i++]) / 2; p[k * 2 + 1] = (z += q[i++]) / 2; } out.push(p); } return out; }
const rects = (t, n) => { const q = unpack(t), out = []; let x = 0, z = 0; for (let i = 1; i < q.length; i += n) out.push([(x += q[i]) / 2, (z += q[i + 1]) / 2, q[i + 2] / 2, q[i + 3] / 2, ...q.slice(i + 4, i + n)]); return out; };

const trace = (p, l) => { p.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) p.lineTo(l[i], l[i + 1]); };
const path = ls => { const p = new Path2D(); for (const l of ls) trace(p, l); return p; };
const boxes = l => { const p = new Path2D(); for (const [x, z, w, d] of l) p.rect(x - w / 2, z - d / 2, w, d); return p; };
/** Bir eğrinin yüksek yanı. Haritanın kenarında biten eğri kenar boyunca saat yönünde dolanıp kapanır. */
function area(ls) {
  const W = X1 - X0, H = Z1 - Z0, T = 2 * (W + H), corner = [[W, X1, Z0], [W + H, X1, Z1], [2 * W + H, X0, Z1], [T, X0, Z0]], along = (x, z) => (z < Z0 + 6 ? x - X0 : x > X1 - 6 ? W + z - Z0 : z > Z1 - 6 ? W + H + X1 - x : 2 * W + H + Z1 - z), p = new Path2D();
  for (const l of ls) {
    const n = l.length, a = along(l[n - 2], l[n - 1]); let b = along(l[0], l[1]); if (b < a) b += T; trace(p, l);
    if (Math.abs(l[0] - l[n - 2]) + Math.abs(l[1] - l[n - 1]) > 1) for (let k = 0; k < 8; k++) { const [s, x, z] = corner[k & 3], q = s + (k > 3 ? T : 0); if (q > a && q < b) p.lineTo(x, z); }
    p.closePath();
  }
  return p;
}
let P = null;
/** Yollar (Path2D) ilk çizimde bir kez kurulur. */
function build() {
  const flight = new Path2D(), tread = new Path2D(), ridge = new Path2D(), houses = rects(VERI.ev, 4), coast = lines(VERI.kiyi), levels = [VERI.egri[0], VERI.egri[5]].map(lines), put = (p, l) => l.forEach((v, i) => (i ? p.lineTo(...v) : p.moveTo(...v)));
  for (const [x, z, w, len, deg, n] of rects(VERI.basamak, 6)) {
    const a = deg * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), q = (f, r) => [x + s * f + c * r, z + c * f - s * r], m = Math.round(n / 2);
    put(flight, [q(-len / 2, -w / 2), q(len / 2, -w / 2), q(len / 2, w / 2), q(-len / 2, w / 2)]); flight.closePath(); for (let i = 1; i < m; i++) put(tread, [q(len * (i / m - 0.5), -w / 2 + 0.25), q(len * (i / m - 0.5), w / 2 - 0.25)]);
  }
  for (const [x, z, w, d] of houses) put(ridge, w > d ? [[x - w / 2, z], [x + w / 2, z]] : [[x, z - d / 2], [x, z + d / 2]]); // mahya çizgisi: kutu değil çatı görünsün
  P = { flight, tread, ridge, house: boxes(houses), land: area(coast), coast: path(coast), high: levels.map(area), garden: boxes(rects(VERI.bahce, 4)), plaza: new Path2D(), turn: new Path2D(),
    road: VERI.yol.map(([w, t]) => [w, path(lines(t))]), trail: path(lines(VERI.patika)), wall: path(lines(VERI.duvar)), trees: lines(VERI.agac), route: Object.fromEntries(Object.entries(VERI.hat).map(([k, t]) => [k, path(lines(t))])) };
  for (const [a, b, c, d] of MEYDAN) P.plaza.rect(a, b, c - a, d - b); for (const [x, z, r] of DAIRE) { P.turn.moveTo(x + r, z); P.turn.arc(x, z, r, 0, 7); }
}
/** Hattın yükseklikleri (m), eşit aralıklarla baştan sona. */
export function heights(id) { const K = VERI.kesit[id]; if (!K) return null; let y = 0; return unpack(K[1]).map(d => (y += d) / 4); }
/** Hattın noktaları, başından sonuna: [x, z, x, z …] */
export const route = id => (VERI.hat[id] ? lines(VERI.hat[id])[0] : null);

/**
 * Haritayı çizer. v: { w, h, cx, cz, s }: css pikseli, ortadaki yer (m), ölçek (px/m). dpr: tuvalin piksel oranı.
 * lines: çizilecek hatların kimlikleri, on: seçili hat (sarı, ötekiler soluklaşır). koyu: sürüşteki köşe haritası.
 */
export function drawMap(g, v, dpr = 1, { lines: L = [], on, koyu } = {}) {
  if (!P) build(); const C = koyu ? KOYU : ACIK; const { w, h, cx, cz, s } = v, px = 1 / s, far = s < 0.9, line = (p, c, wide) => { g.strokeStyle = c; g.lineWidth = wide; g.stroke(p); }, fill = (p, c) => { g.fillStyle = c; g.fill(p); };
  g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.fillStyle = C.dis; g.fillRect(0, 0, w, h);
  g.setTransform(dpr * s, 0, 0, dpr * s, dpr * (w / 2 - cx * s), dpr * (h / 2 - cz * s)); g.lineJoin = 'round'; g.lineCap = 'butt'; g.beginPath(); g.rect(X0, Z0, X1 - X0, Z1 - Z0); g.clip(); g.fillStyle = C.deniz; g.fill();
  fill(P.land, C.kara); fill(P.high[0], C.yamac); fill(P.high[1], C.yuksek); line(P.coast, C.kenar, 1.6 * px); fill(P.plaza, C.meydan); if (!far) fill(P.garden, C.bahce);
  for (const [m, p] of P.road) line(p, C.kenar, Math.max(m, 3 * px) + 2 * px); line(P.trail, C.kenar, Math.max(2.4, 2 * px)); fill(P.turn, C.yol); for (const [m, p] of P.road) line(p, C.yol, Math.max(m, 3 * px)); line(P.trail, C.yol, Math.max(1.6, px));
  line(P.wall, C.duvar, Math.max(0.5, 1.2 * px)); fill(P.house, C.ev); if (!far) { line(P.house, C.cati, 1.1 * px); line(P.ridge, C.cati, 0.8 * px); }
  fill(P.flight, C.basamak); if (s > 1.6) line(P.tread, C.ara, Math.min(0.22, 1.1 * px));
  const r = Math.max(2.1, 2.2 * px), mx = w / 2 * px + 9, mz = h / 2 * px + 9;
  P.trees.forEach((l, olive) => {
    const q = new Path2D(); for (let i = 0; i < l.length; i += 2) { const x = l[i], z = l[i + 1]; if (Math.abs(x - cx) > mx || Math.abs(z - cz) > mz) continue; if (olive) { q.moveTo(x + r, z); q.arc(x, z, r, 0, 7); } else { q.moveTo(x, z - r * 1.6); q.lineTo(x + r, z + r * 0.8); q.lineTo(x - r, z + r * 0.8); q.closePath(); } }
    fill(q, C.agac);
  });
  for (const id of on ? [...L.filter(q => q !== on), on] : L) { const p = P.route[id]; if (!p) continue; const top = on === id; g.globalAlpha = on && !top ? 0.35 : 1; line(p, top ? INK : '#fff', (top ? 9 : 7) * px); line(p, top ? '#ffc629' : INK, (top ? 5 : 3.6) * px); }
  g.globalAlpha = 1; g.restore();
}

const INK = '#14202b', TAU = Math.PI * 2;
/** İşaretin içindeki çizim, 16 birimlik karede (merkez 0, 0). */
const GLYPH = {
  durak: (g, ink, box) => { box(-4.5, -4.8, 9, 8.2); box(-4, 3.4, 2.2, 1.8); box(1.8, 3.4, 2.2, 1.8); g.fillStyle = ink; box(-3.2, -3.4, 6.4, 3.2); box(-3.2, 1.1, 1.6, 1.2); box(1.6, 1.1, 1.6, 1.2); }, // önden bakan minibüs
  kapi: (g, ink, box) => { g.beginPath(); g.moveTo(-5.2, -0.6); g.lineTo(0, -5); g.lineTo(5.2, -0.6); g.lineTo(5.2, 4.8); g.lineTo(-5.2, 4.8); g.closePath(); g.fill(); g.fillStyle = ink; box(-2.4, 0.4, 4.8, 4.4); }, // kapısı açık ev
  koli: (g, ink, box) => { box(-5, -4, 10, 8.4); g.fillStyle = ink; box(-5, -1.6, 10, 1.3); box(-1, -1.6, 2, 3); }, // bantlı koli
  mil: g => { g.lineWidth = 1.7; g.beginPath(); g.arc(-3.2, 2.6, 2.3, 0, TAU); g.moveTo(5.5, -2.6); g.arc(3.2, -2.6, 2.3, 0, TAU); g.moveTo(-3.2, 2.6); g.lineTo(3.2, -2.6); g.lineTo(-0.4, -5); g.stroke(); }, // arka tekerinin üstünde bisiklet
  meydan: g => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * TAU / 10 - TAU / 4, q = 5.8 * (i & 1 ? 0.42 : 1); g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); },
};
/**
 * Harita işareti, merkez (x, y), css pikseli: yatık koyu levhada beyaz çizim. kind: gecis (transfer, küçük ve yazısız) | meydan | mil | durak | koli (teslimat) | kapi | bayrak.
 * on: seçili (büyük ve sarı), done: yapılmış (içi boş), koyu: koyu haritanın üstünde (levha beyaz).
 */
export function mark(g, kind, x, y, { on, done, koyu } = {}) {
  const ground = on ? '#ffc629' : done ? (koyu ? '#24333f' : '#fff') : koyu ? '#fff' : INK, ink = on || (koyu ? !done : done) ? INK : '#fff', edge = koyu ? (done ? '#b4c0ca' : INK) : on || done ? INK : '#fff';
  g.save(); g.translate(x, y); g.lineJoin = 'miter';
  if (kind === 'bayrak') { const k = on ? 1.35 : 1; g.scale(k, k); g.beginPath(); g.moveTo(-1.2, 0); g.lineTo(-1.2, -16); g.lineTo(12, -11.5); g.lineTo(1.2, -7); g.lineTo(1.2, 0); g.closePath(); g.lineWidth = 3; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#ffc629'; g.fill(); g.restore(); return; }
  const G = GLYPH[kind], q = G ? (on ? 11 : 8.5) : on ? 8 : 4.6, s = q * 0.22; g.beginPath(); g.moveTo(-q + s, -q); g.lineTo(q + s, -q); g.lineTo(q - s, q); g.lineTo(-q - s, q); g.closePath(); g.lineWidth = G ? 2.6 : 3; g.strokeStyle = edge; g.stroke(); g.fillStyle = ground; g.fill();
  if (G) { g.scale(q / 8.5, q / 8.5); g.fillStyle = g.strokeStyle = ink; G(g, ground, (a, b, w, d) => g.fillRect(a, b, w, d)); } g.restore();
}
/** Oyuncu oku; a: tuvalde saat yönünde açı, 0 yukarı. */
export function drawPlayer(g, x, y, s, a) {
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.78); g.lineTo(0, s * 0.36); g.lineTo(-s * 0.72, s * 0.78); g.closePath();
  g.lineJoin = 'miter'; g.lineWidth = s * 0.5; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#ffc629'; g.fill(); g.restore();
}

/** Birlikte süren biri: kendi renginde küçük ok; oyuncunun okuyla karışmasın diye beyaz kenarlıdır. */
export function drawMate(g, x, y, s, a, color) {
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.78); g.lineTo(0, s * 0.36); g.lineTo(-s * 0.72, s * 0.78); g.closePath(); g.lineJoin = 'round'; g.lineWidth = s * 0.55; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = color; g.fill(); g.restore();
}

/** Açık şehirde uzaktaki sürücü: adı da yönü de bilinmeyen küçük nokta. */
export function drawDot(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = r * 0.9; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = INK; g.fill(); }

const HIGH = 110; // m: en uzun inişin yüksekliği; kesitlerin boyu buna göre kısalır
/** Hattın yükseklik kesiti (svg yazısı): soluk gövde arazi, koyu sütunlar merdiven. w x h: çizim alanı. */
export function profile(id, w = 240, h = 48) {
  const K = VERI.kesit[id]; if (!K) return ''; const ys = heights(id), top = Math.max(...ys), low = Math.min(...ys), n = ys.length, tall = (h - 6) * (0.4 + 0.6 * Math.min(1, (top - low) / HIGH));
  const X = i => (2 + (w - 4) * i / (n - 1)).toFixed(1), Y = v => (h - 3 - (v - low) / (top - low || 1) * tall).toFixed(1), run = (a, b) => 'M' + ys.slice(a, b + 1).map((v, i) => X(a + i) + ' ' + Y(v)).join('L'), steps = []; for (let i = 0; i < K[2].length; i += 2) { const a = Math.max(0, K[2][i] - 1), b = K[2][i + 1]; steps.push(`${run(a, b)}V${h}H${X(a)}z`); }
  return `<svg class="kesit" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="yer" d="${run(0, n - 1)}V${h}H2z"/>${steps.length ? `<path class="bas" d="${steps.join('')}"/>` : ''}</svg>`;
}
/** Hattın uzunluğu (m). */
export const lineLength = id => VERI.kesit[id]?.[0] || 0;
