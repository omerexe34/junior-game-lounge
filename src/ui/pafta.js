import { SINIR, HARF, VERI, DAIRE, MEYDAN } from './pafta-veri.js';

/**
 * Basılı kasaba haritası. Kasabanın planından çizgi çizgi çizilir (tools/arayuz/pafta.mjs): her ölçekte keskindir, resim taşımaz.
 * Merdivenler kiremit, yollar beyaz, hatlar pist haritasındaki gibi renkli yoldur. Harita ekranı, moladaki parça ve köşedeki küçük harita aynı çizimi kullanır.
 */
const C = { kenarlik: '#fbf7ee', cerceve: '#14202b', deniz: '#a9d2cf', kiyi: '#7fbab7', kara: '#f4ecd8', yamac: '#e3e6bf', yuksek: '#d3dcaa', bahce: '#cfd9a3', meydan: '#ffe9ae', yol: '#fffdf6', kenar: '#a8977a', duvar: '#8b7656', ev: '#dd9a72', cati: '#b8643f', basamak: '#c8502b', egri: '#bfae86', agac: '#93b170', govde: '#5f7f45' };
export const [X0, Z0, X1, Z1] = SINIR;
/** Dağ hatları toprak rengi, kasaba hatları emaye mavisi. */
export const lineColor = id => (/^dag_/.test(id) ? '#7a3f1c' : '#1747a6');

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
  const flight = new Path2D(), tread = new Path2D(), ridge = new Path2D(), houses = rects(VERI.ev, 4), coast = lines(VERI.kiyi), levels = VERI.egri.map(lines), put = (p, l) => l.forEach((v, i) => (i ? p.lineTo(...v) : p.moveTo(...v)));
  for (const [x, z, w, len, deg, n] of rects(VERI.basamak, 6)) {
    const a = deg * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), q = (f, r) => [x + s * f + c * r, z + c * f - s * r], m = Math.round(n / 2);
    put(flight, [q(-len / 2, -w / 2), q(len / 2, -w / 2), q(len / 2, w / 2), q(-len / 2, w / 2)]); flight.closePath(); for (let i = 1; i < m; i++) put(tread, [q(len * (i / m - 0.5), -w / 2 + 0.25), q(len * (i / m - 0.5), w / 2 - 0.25)]);
  }
  for (const [x, z, w, d] of houses) put(ridge, w > d ? [[x - w / 2, z], [x + w / 2, z]] : [[x, z - d / 2], [x, z + d / 2]]); // mahya çizgisi: kutu değil çatı görünsün
  P = { flight, tread, ridge, house: boxes(houses), land: area(coast), coast: path(coast), high: [area(levels[0]), area(levels[5])], contour: path(levels.flat()), garden: boxes(rects(VERI.bahce, 4)), plaza: new Path2D(), turn: new Path2D(),
    road: VERI.yol.map(([w, t]) => [w, path(lines(t))]), trail: path(lines(VERI.patika)), wall: path(lines(VERI.duvar)), trees: lines(VERI.agac), route: Object.fromEntries(Object.entries(VERI.hat).map(([k, t]) => [k, path(lines(t))])) };
  for (const [a, b, c, d] of MEYDAN) P.plaza.rect(a, b, c - a, d - b); for (const [x, z, r] of DAIRE) { P.turn.moveTo(x + r, z); P.turn.arc(x, z, r, 0, 7); }
}
/** Hattın noktaları, başından sonuna: [x, z, x, z …] */
export const route = id => (VERI.hat[id] ? lines(VERI.hat[id])[0] : null);

/**
 * Haritayı çizer. v: { w, h, cx, cz, s }: css pikseli, ortadaki yer (m), ölçek (px/m). dpr: tuvalin piksel oranı.
 * lines: çizilecek hatların kimlikleri, on: seçili hat (ötekiler soluklaşır).
 */
export function drawMap(g, v, dpr = 1, { lines: L = [], on } = {}) {
  if (!P) build(); const { w, h, cx, cz, s } = v, px = 1 / s, far = s < 0.9, line = (p, c, wide) => { g.strokeStyle = c; g.lineWidth = wide; g.stroke(p); }, fill = (p, c) => { g.fillStyle = c; g.fill(p); };
  g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.fillStyle = C.kenarlik; g.fillRect(0, 0, w, h);
  g.setTransform(dpr * s, 0, 0, dpr * s, dpr * (w / 2 - cx * s), dpr * (h / 2 - cz * s)); g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.rect(X0, Z0, X1 - X0, Z1 - Z0); g.clip(); g.fillStyle = C.deniz; g.fill(); // paftanın dışı boş kâğıttır
  for (const k of [17, 9]) { line(P.coast, C.kiyi, k * px); line(P.coast, C.deniz, (k - 2.4) * px); } // kıyıya koşut su çizgileri
  fill(P.land, C.kara); fill(P.high[0], C.yamac); fill(P.high[1], C.yuksek); line(P.contour, C.egri, 0.9 * px); line(P.coast, C.kenar, 1.6 * px); fill(P.plaza, C.meydan); if (!far) fill(P.garden, C.bahce);
  for (const [m, p] of P.road) line(p, C.kenar, Math.max(m, 3 * px) + 2 * px); line(P.trail, C.kenar, Math.max(2.4, 2 * px)); fill(P.turn, C.yol); for (const [m, p] of P.road) line(p, C.yol, Math.max(m, 3 * px)); line(P.trail, C.yol, Math.max(1.6, px));
  line(P.wall, C.duvar, Math.max(0.5, 1.4 * px)); fill(P.house, C.ev); if (!far) { line(P.house, C.cati, 1.1 * px); line(P.ridge, C.cati, 0.8 * px); }
  fill(P.flight, C.basamak); if (s > 1.6) line(P.tread, C.kara, Math.min(0.22, 1.1 * px));
  const r = Math.max(2.1, 2.2 * px), mx = w / 2 * px + 9, mz = h / 2 * px + 9;
  P.trees.forEach((l, olive) => {
    const q = new Path2D(); for (let i = 0; i < l.length; i += 2) { const x = l[i], z = l[i + 1]; if (Math.abs(x - cx) > mx || Math.abs(z - cz) > mz) continue; if (olive) { q.moveTo(x + r, z); q.arc(x, z, r, 0, 7); } else { q.moveTo(x, z - r * 1.6); q.lineTo(x + r, z + r * 0.8); q.lineTo(x - r, z + r * 0.8); q.closePath(); } }
    fill(q, C.agac); if (!far) line(q, C.govde, 0.8 * px);
  });
  for (const id of L) { const p = P.route[id]; if (!p) continue; g.globalAlpha = !on || on === id ? 1 : 0.4; line(p, C.kara, 7 * px); line(p, lineColor(id), (on === id ? 4.6 : 3.4) * px); }
  g.globalAlpha = 1; g.strokeStyle = C.cerceve; g.lineWidth = 4 * px; g.strokeRect(X0, Z0, X1 - X0, Z1 - Z0); g.restore(); // yarısı kırpılır: 2 piksel
}

const INK = '#14202b', TAU = Math.PI * 2;
/** Harita işareti, merkez (x, y), css pikseli. kind: gecis (transfer) | meydan | mil | durak | koli (teslimat) | kapi | bayrak. on: seçili (büyük), done: yapılmış (içi boş). */
export function mark(g, kind, x, y, { on, done } = {}) {
  const r = on ? 9 : 6; g.lineWidth = 2; g.lineJoin = 'round'; g.strokeStyle = INK; g.fillStyle = done ? '#fbf7ee' : '#ffc629'; g.beginPath();
  if (kind === 'durak' || kind === 'kapi') { // durak: mavi levhada önden bakan minibüs, her dilde aynı
    const q = r + 2, k = q / 8, box = (c, a, b, w, d) => { g.fillStyle = c; g.fillRect(x + a * k, y + b * k, w * k, d * k); }, BLUE = '#1747a6'; box(BLUE, -8, -8, 16, 16);
    if (kind === 'kapi') { g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.strokeRect(x - q + 1.75, y - q + 1.75, q * 2 - 3.5, q * 2 - 3.5); return; }
    box('#fff', -4.5, -5.5, 9, 9); box('#fff', -4, 3.5, 2, 2); box('#fff', 2, 3.5, 2, 2); box(BLUE, -3.2, -3.6, 6.4, 3.6); box(BLUE, -3.2, 1.3, 1.5, 1.2); box(BLUE, 1.7, 1.3, 1.5, 1.2); return;
  }
  if (kind === 'koli') { const q = r + 0.5; g.fillStyle = done ? '#fbf7ee' : '#d9a05b'; g.rect(x - q, y - q * 0.85, q * 2, q * 1.7); g.fill(); g.stroke(); g.fillStyle = INK; g.fillRect(x - q, y - q * 0.3, q * 2, 1.5); g.fillRect(x - 1.5, y - q * 0.3, 3, q * 0.55); return; }
  if (kind === 'mil') { // arka tekerinin üstünde bir bisiklet: iki teker, arasında kalkık kadro
    const q = (r + 3) / 9; g.arc(x, y, r + 3, 0, TAU); g.fill(); g.stroke(); g.lineWidth = 1.7 * q; g.beginPath(); g.moveTo(x - 1.4 * q, y + 3.2 * q); g.arc(x - 3.2 * q, y + 3.2 * q, 2.1 * q, 0, TAU); g.moveTo(x + 5 * q, y - 2.6 * q); g.arc(x + 2.9 * q, y - 2.6 * q, 2.1 * q, 0, TAU); g.moveTo(x - 3.2 * q, y + 3.2 * q); g.lineTo(x + 2.9 * q, y - 2.6 * q); g.lineTo(x - 0.4 * q, y - 5.2 * q); g.stroke(); return;
  }
  if (kind === 'meydan') { for (let i = 0; i < 10; i++) { const a = i * TAU / 10 - TAU / 4, q = (r + 3) * (i & 1 ? 0.45 : 1); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
  else if (kind === 'bayrak') { g.moveTo(x, y); g.lineTo(x, y - r * 2.4); g.stroke(); g.beginPath(); g.moveTo(x, y - r * 2.4); g.lineTo(x + r * 1.7, y - r * 1.7); g.lineTo(x, y - r); g.closePath(); }
  else g.arc(x, y, r, 0, TAU);
  g.fill(); g.stroke();
}
/** Oyuncu oku; a: tuvalde saat yönünde açı, 0 yukarı. */
export function drawPlayer(g, x, y, s, a) {
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.78); g.lineTo(0, s * 0.36); g.lineTo(-s * 0.72, s * 0.78); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = s * 0.5; g.strokeStyle = INK; g.stroke(); g.fillStyle = '#ffc629'; g.fill(); g.restore();
}

/** Birlikte süren biri: kendi renginde küçük ok; oyuncunun okuyla karışmasın diye beyaz kenarlıdır. */
export function drawMate(g, x, y, s, a, color) {
  g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.72, s * 0.78); g.lineTo(0, s * 0.36); g.lineTo(-s * 0.72, s * 0.78); g.closePath(); g.lineJoin = 'round'; g.lineWidth = s * 0.55; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = color; g.fill(); g.restore();
}

/** Açık şehirde uzaktaki sürücü: adı da yönü de bilinmeyen küçük nokta. */
export function drawDot(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = r * 0.9; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = INK; g.fill(); }

const HIGH = 110; // m: en uzun inişin yüksekliği; kesitlerin boyu buna göre kısalır
/** Hattın yükseklik kesiti (svg yazısı): ince çizgi arazi, kalın kiremit parçalar merdiven. w x h: çizim alanı. */
export function profile(id, w = 240, h = 48) {
  const K = VERI.kesit[id]; if (!K) return ''; let y = 0; const ys = unpack(K[1]).map(d => (y += d) / 4), top = Math.max(...ys), low = Math.min(...ys), n = ys.length, tall = (h - 6) * (0.4 + 0.6 * Math.min(1, (top - low) / HIGH));
  const X = i => (2 + (w - 4) * i / (n - 1)).toFixed(1), Y = v => (h - 3 - (v - low) / (top - low || 1) * tall).toFixed(1), run = (a, b) => 'M' + ys.slice(a, b + 1).map((v, i) => X(a + i) + ' ' + Y(v)).join('L'), steps = []; for (let i = 0; i < K[2].length; i += 2) steps.push(run(Math.max(0, K[2][i] - 1), K[2][i + 1]));
  return `<svg class="kesit" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path class="yer" d="${run(0, n - 1)}V${h}H2z"/><path class="iz" d="${run(0, n - 1)}"/>${steps.length ? `<path class="bas" d="${steps.join('')}"/>` : ''}</svg>`;
}
/** Hattın uzunluğu (m). */
export const lineLength = id => VERI.kesit[id]?.[0] || 0;
