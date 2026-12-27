/** Pantolon boyası. META[parça][pano]: kutu (uv karesi), k (metre -> uv), orta/dis/ic [[gövde yüksekliği, u, v]...] (bacak ortası, yan dikiş, iç dikiş), paca (ağız kenarı ve ondan ROW metre yukarısı, iç dikişten yan dikişe), cep, fly çizgileri. */
import { dark, glow, grain, groove, inkOn, light, line, lum, mix, offset, poly, word } from './boya.js';

const at = (L, y) => { let i = 1; while (i < L.length - 1 && L[i][2] < y) i++; const a = L[i - 1], b = L[i], t = (y - a[2]) / (b[2] - a[2] || 1); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
/** Panoyu piksele çevirir; draw(p): p.at(y) bacak ortası, p.frame(y, fn) o yükseklikte metre ölçekli yerel çizim (x sağ, y aşağı). */
function panel(c, r, W, H, fn) {
  const q = ([y, u, v]) => [u * W, (1 - v) * H, y], uv = L => L.map(([u, v]) => [u * W, (1 - v) * H]), m = r.k * W, [bx, by, bw, bh] = r.kutu, p = { m, o: r.orta.map(q), dis: r.dis.map(q), ic: r.ic.map(q), cep: uv(r.cep), paca: r.paca.map(uv), fly: r.fly ? uv(r.fly) : null, box: [bx * W - 1, (1 - by - bh) * H, bw * W + 2, bh * H + 1] };
  p.side = Math.sign(at(p.dis, 0.6)[0] - at(p.o, 0.6)[0]) || 1; // yan dikiş resmin hangi yanında
  p.frame = (y, f) => { const o = at(p.o, y), a = at(p.o, y + 0.03), b = at(p.o, y - 0.03); c.save(); c.translate(o[0], o[1]); c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.PI / 2); c.scale(m, m); f(); c.restore(); };
  /** Yan (k = 1) ya da iç (k = -1) kenardan içeri d metre kaydırılmış çizgi, y0..y1 arası. Kenardan uzak çizgi dikişin küçük kıvrımlarını izlemez. */
  const soft = L => { for (let n = 0; n < 6; n++) L = L.map((q, i) => (i && i < L.length - 1 ? [(L[i - 1][0] + 2 * q[0] + L[i + 1][0]) / 4, q[1], q[2]] : q)); return L; };
  p.edge = (k, d, y0 = 0, y1 = 2) => { const A = k > 0 ? p.dis : p.ic, L = (d > 0.02 ? soft(A) : A).filter(q => q[2] >= y0 && q[2] <= y1), s = k * p.side; return L.map(([x, y]) => [x - s * d * m, y]); };
  c.save(); c.beginPath(); c.rect(...p.box); c.clip(); fn(p); c.restore();
}
const ROW = [0, 0.012, 0.028, 0.045];
/** Paça ağzından up metre yukarıdaki çizgi: kumaşın kendi kenarını izler. Eksi değer ağzın dışıdır (boya kenara taşsın diye). */
const rise = (p, up) => { let i = 1; while (i < 3 && ROW[i] < up) i++; const t = (up - ROW[i - 1]) / (ROW[i] - ROW[i - 1]), A = p.paca[i - 1], B = p.paca[i]; return A.map(([x, y], k) => [x + (B[k][0] - x) * t, y + (B[k][1] - y) * t]); };
/** Çizginin iki ucunu d piksel uzatır: dolgu dikişin ötesine taşar. */
const wide = (L, d) => { const f = (a, b) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; return [a[0] + (a[0] - b[0]) / l * d, a[1] + (a[1] - b[1]) / l * d]; }, n = L.length; return [f(L[0], L[1]), ...L, f(L[n - 1], L[n - 2])]; };
const hem = (c, p, up, w, col, o) => line(c, wide(rise(p, up), p.m * 0.004), w * p.m, col, o);
const DASH = m => (m > 500 ? [m * 0.0034, m * 0.0022] : null); // küçük atlasta kesik dikiş merdiven gibi kırılır: düz ince çizgi

/** Kıvrımlar: [yüksekliği, içteki x, dıştaki x (m, bacak ortasından), dışa doğru iniş, yarı en, derinlik]. Önde kasıktan kalçaya ve dizin üstünde, arkada kalçanın altında ve diz arkasında. */
const FOLDS = {
  on: [[0.875, -0.075, 0.085, -0.05, 0.022, 0.9], [0.845, -0.070, 0.060, -0.075, 0.020, 0.7], [0.735, -0.02, 0.10, 0.07, 0.028, 0.6], [0.655, -0.09, 0.03, 0.06, 0.026, 0.7], [0.60, -0.02, 0.095, -0.05, 0.024, 0.7], [0.555, -0.085, 0.02, -0.03, 0.018, 0.6], [0.36, -0.06, 0.05, 0.05, 0.020, 0.5], [0.25, -0.05, 0.05, -0.04, 0.018, 0.5]],
  arka: [[0.800, -0.085, 0.07, 0.03, 0.022, 0.9], [0.765, -0.06, 0.095, 0.055, 0.022, 0.7], [0.66, -0.095, 0.02, -0.07, 0.028, 0.6], [0.565, -0.08, 0.075, 0.03, 0.018, 0.8], [0.530, -0.075, 0.080, 0.00, 0.015, 1], [0.497, -0.080, 0.070, -0.02, 0.015, 0.9], [0.462, -0.06, 0.08, -0.035, 0.018, 0.7], [0.33, -0.06, 0.04, 0.05, 0.022, 0.5], [0.22, -0.04, 0.05, -0.03, 0.016, 0.5]],
};
export function foldPants(n, W, H, M, style) {
  n.save(); n.translate(W, 0); const k = style === 'short' ? 0.85 : style === 'dh' ? 0.8 : 1;
  for (const key of ['onL', 'onR', 'arL', 'arR']) panel(n, M[key], W, H, p => { const e = key[2] === 'L' ? 1 : 0.85; for (const [y, x0, x1, d, w, g] of FOLDS[key[0] === 'o' ? 'on' : 'arka']) if (y > p.o[0][2]) p.frame(y, () => groove(n, [[p.side * x0, -d / 2], [p.side * (x0 + x1) / 2, w * 0.7], [p.side * x1 * e, d / 2]], w, g * k)); }); // iki bacak birebir ayna olmasın diye sağda boyu değişir
  n.restore();
}

const STYLE = {
  jean(c, item, W, H, M) {
    const [a, b] = item.colors, black = lum(a) < 0.24, thread = black ? '#767d88' : '#c98f45', deep = dark(a, 0.42), worn = light(a, black ? 0.22 : 0.42); c.fillStyle = a; c.fillRect(0, 0, W, H); grain(c, 0, 0, W, H, { a: 0.42, kind: 'denim' });
    for (const key of ['onL', 'onR', 'arL', 'arR']) panel(c, M[key], W, H, p => {
      const m = p.m, front = key[0] === 'o', st = (pts, a = 0.95) => line(c, pts, Math.max(1.1, m * 0.0013), thread, { dash: DASH(m), a });
      const spot = (y, dx, rx, ry, col, k) => p.frame(y, () => glow(c, dx, 0, rx, ry, col, k));
      if (front) { spot(0.72, 0.004, 0.085, 0.20, worn, 0.62); spot(0.50, 0, 0.075, 0.085, worn, 0.6); spot(0.30, 0, 0.05, 0.16, worn, 0.3); for (let i = 0; i < 6; i++) p.frame(0.862 - i * 0.012, () => { c.rotate(p.side * (0.32 - i * 0.02)); glow(c, p.side * 0.035, 0, 0.06, 0.0042, worn, 0.42); }); }
      else { spot(0.86, 0, 0.085, 0.085, worn, 0.42); spot(0.62, 0, 0.06, 0.16, worn, 0.26); for (let i = 0; i < 5; i++) p.frame(0.515 - i * 0.014, () => glow(c, 0, 0, 0.07, 0.0045, i % 2 ? deep : worn, 0.4)); }
      spot(0.10, 0, 0.12, 0.035, '#5a4b38', 0.28); // paça ucu tozu
      for (const k of [1, -1]) { line(c, p.edge(k, 0.004), m * 0.011, deep, { a: 0.5 }); line(c, p.edge(k, 0.0105), m * 0.003, worn, { a: 0.3 }); } st(p.edge(-1, 0.007)); st(p.edge(-1, 0.0125)); if (!front) st(p.edge(1, 0.008), 0.7);
      if (front) { const pk = p.cep; line(c, pk, m * 0.0055, deep, { a: 0.75 }); st(offset(pk, p.side * 0.005 * m)); st(offset(pk, p.side * 0.010 * m)); if (p.fly) { st(p.fly); st(offset(p.fly, -p.side * 0.0045 * m)); } for (const q of [pk[0], pk[3]]) { c.fillStyle = '#b8793a'; c.beginPath(); c.arc(q[0], q[1], m * 0.0036, 0, 7); c.fill(); } }
      else {
        const pk = p.cep, cx = pk.reduce((s, q) => s + q[0], 0) / 5, cy = pk.reduce((s, q) => s + q[1], 0) / 5, ins = d => pk.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy); return [x - (x - cx) / l * d * m, y - (y - cy) / l * d * m]; }); poly(c, pk, light(a, black ? 0.05 : 0.1)); line(c, pk, m * 0.0045, deep, { a: 0.7, close: true }); line(c, ins(0.006), Math.max(1.1, m * 0.0013), thread, { dash: DASH(m), close: true }); line(c, ins(0.0105), Math.max(1.1, m * 0.0013), thread, { dash: DASH(m), close: true, a: 0.8 });
        const T = ins(0.010), mid = (u, v) => [T[0][0] + (T[1][0] - T[0][0]) * u, T[0][1] + (T[1][1] - T[0][1]) * u + v * m]; for (const e of [0, 0.006]) st([mid(0.02, 0.026 + e), mid(0.25, 0.034 + e), mid(0.5, 0.050 + e), mid(0.75, 0.034 + e), mid(0.98, 0.026 + e)], 0.9); if (key === 'arR') { const q = mid(0.5, 0.004); c.fillStyle = '#b3392a'; c.fillRect(q[0] + m * 0.028, q[1] - m * 0.002, m * 0.007, m * 0.016); }
      }
      hem(c, p, 0.0155, 0.004, deep, { a: 0.55 }); hem(c, p, 0.018, 0.0013, thread, { dash: DASH(m) }); hem(c, p, 0.001, 0.004, worn, { a: 0.5 });
    });
    c.fillStyle = a; c.fillRect(0, H * 0.978, W, H * 0.022);
  },
  short(c, item, W, H, M) {
    const [a, b] = item.colors, ink = inkOn(a), tone = Math.abs(lum(a) - lum(b)) < 0.12, st = tone ? light(a, 0.3) : mix(a, b, 0.75); c.fillStyle = a; c.fillRect(0, 0, W, H); grain(c, 0, 0, W, H, { a: 0.3 });
    for (const key of ['onL', 'onR', 'arL', 'arR']) panel(c, M[key], W, H, p => {
      const m = p.m, front = key[0] === 'o', sw = Math.max(1.1, m * 0.0012), in1 = item.stripe ? 0.021 : front ? 0.050 : 0.034, E = p.edge(1, item.stripe ? -0.012 : -0.004), I = p.edge(1, in1), dash = DASH(m); // stripe: yanda geniş pano yerine, iki kenarı açık biyeli şerit; dikişten taşar ki araya kumaş rengi girmesin
      poly(c, [...E, ...I.slice().reverse()], b); if (item.stripe) line(c, p.edge(1, in1 + 0.003), m * 0.008, '#fbf3e2'); else line(c, I, m * 0.002, dark(a, 0.35), { a: 0.7 }); line(c, p.edge(1, in1 + (item.stripe ? 0.011 : 0.004)), sw, st, { dash }); line(c, p.edge(-1, 0.007), sw, st, { dash, a: 0.8 }); line(c, p.edge(-1, 0.003), m * 0.006, dark(a, 0.4), { a: 0.35 });
      if (front) { // fermuarlı yan cep, sol paçada marka
        const L = p.edge(1, 0.058, 0.68, 0.84); line(c, L, m * 0.0055, '#101113', { a: 0.9 }); line(c, L, m * 0.0022, '#8b9096', { dash: [m * 0.0016, m * 0.0016] }); if (key === 'onL') p.frame(0.545, () => { word(c, 'ROX', -p.side * 0.018, 0, 0.018, { fill: ink }); c.fillStyle = tone ? '#d9532c' : b; c.fillRect(-p.side * 0.018 - 0.030, 0.014, 0.060, 0.0032); }); if (p.fly) line(c, p.fly, sw, st, { dash, a: 0.8 });
      } else p.frame(0.875, () => { c.fillStyle = dark(a, 0.35); c.fillRect(-0.045, -0.002, 0.095, 0.004); c.fillStyle = st; c.globalAlpha = 0.7; c.fillRect(-0.045, 0.0035, 0.095, 0.0012); });
      poly(c, [...wide(rise(p, -0.012), m * 0.02), ...wide(rise(p, 0.026), m * 0.02).reverse()], tone ? dark(a, 0.11) : b); hem(c, p, 0.0265, 0.002, dark(a, 0.35), { a: 0.7 }); hem(c, p, 0.0235, 0.0012, tone ? st : dark(b, 0.3), { dash }); hem(c, p, 0.0295, 0.0012, st, { dash });
    });
    c.fillStyle = b; c.fillRect(0, H * 0.978, W, H * 0.022);
  },
  dh(c, item, W, H, M) {
    const [a, b] = item.colors, ink = inkOn(a), low = lum(a) < 0.2 ? light(a, 0.10) : dark(a, 0.30), rib = lum(a) < 0.2 ? '#0d0e10' : '#1b1d20', st = lum(a) < 0.3 ? light(a, 0.32) : dark(a, 0.35); c.fillStyle = a; c.fillRect(0, 0, W, H); grain(c, 0, 0, W, H, { a: 0.3 });
    for (const key of ['onL', 'onR', 'arL', 'arR']) panel(c, M[key], W, H, p => {
      const m = p.m, front = key[0] === 'o', s = p.side, sw = Math.max(1.1, m * 0.0012), dash = DASH(m), X = (y, t) => { const d = at(p.dis, y), i = at(p.ic, y); return [d[0] + (i[0] - d[0]) * t, d[1] + (i[1] - d[1]) * t]; };
      if (front) {
        poly(c, [X(0.93, -0.1), X(0.93, 0.30), X(0.80, 0.50), X(0.66, 0.30), X(0.612, -0.1)], b); poly(c, [X(0.81, 0.56), X(0.80, 0.515), X(0.655, 0.315), X(0.612, -0.1), X(0.592, -0.1), X(0.64, 0.35)], ink === '#17181a' ? '#17181a' : '#f1ebdc'); // kalçadan dizüstüne kama
        poly(c, [X(0.422, -0.1), X(0.40, 0.42), X(0.20, 0.52), X(0.12, 0.40), X(0.12, -0.1)], b); poly(c, [X(0.43, 1.1), X(0.36, 0.86), X(0.13, 0.80), X(0.13, 1.1)], low);
        p.frame(0.505, () => { c.beginPath(); c.roundRect(-0.062, -0.088, 0.124, 0.176, 0.016); c.fillStyle = rib; c.fill(); c.strokeStyle = st; c.lineWidth = 0.0014; c.setLineDash([0.0034, 0.0022]); c.stroke(); c.setLineDash([]); c.fillStyle = light(rib, 0.16); for (let y = -0.078; y < 0.080; y += 0.0107) c.fillRect(-0.054, y, 0.108, 0.0042); });
        const nm = key === 'onL' ? 'STEPDOWN' : 'FREERIDE'; p.frame(0.275, () => { c.rotate(s * Math.PI / 2); word(c, nm, 0, 0.002, 0.028, { fill: ink, stroke: null, max: 0.19, skew: 0.16 }); }); p.frame(0.795, () => word(c, key === 'onL' ? '34' : 'DH', s * 0.066, 0, 0.026, { fill: inkOn(b), skew: 0.14, max: 0.05 }));
        line(c, p.cep, m * 0.005, '#0d0e10', { a: 0.85 }); if (p.fly) line(c, p.fly, sw, st, { dash, a: 0.7 });
      } else {
        poly(c, [X(0.96, 1.1), X(0.95, 0.30), X(0.80, 0.26), X(0.70, 0.62), X(0.66, 1.1)], low); line(c, [X(0.95, 0.30), X(0.80, 0.26), X(0.70, 0.62), X(0.66, 1.0)], sw, st, { dash }); // oturak: dayanıklı kumaş
        poly(c, [X(0.60, -0.1), X(0.62, 0.20), X(0.30, 0.34), X(0.12, 0.26), X(0.12, -0.1)], b); p.frame(0.90, () => { c.fillStyle = rib; c.fillRect(-0.075, -0.030, 0.15, 0.034); c.fillStyle = light(rib, 0.16); for (let y = -0.027; y < 0.002; y += 0.0078) c.fillRect(-0.070, y, 0.14, 0.0034); }); p.frame(0.33, () => { c.rotate(-s * Math.PI / 2); word(c, 'STEPDOWN', 0, -0.012, 0.018, { fill: ink, max: 0.13, skew: 0.16 }); });
        p.frame(0.50, () => { c.fillStyle = low; c.fillRect(-0.055, -0.05, 0.11, 0.10); c.fillStyle = dark(low, 0.25); for (let y = -0.044; y < 0.046; y += 0.0107) c.fillRect(-0.050, y, 0.10, 0.003); });
      }
      for (const k of [1, -1]) { line(c, p.edge(k, 0.003), m * 0.005, '#000000', { a: 0.32 }); line(c, p.edge(k, 0.0075), sw, st, { dash, a: 0.75 }); }
    });
    c.fillStyle = rib; c.fillRect(0, H * 0.978, W, H * 0.022); c.fillStyle = light(rib, 0.18); for (let x = 0; x < W; x += W / 230) c.fillRect(x, H * 0.978, W / 520, H * 0.022);
  },
  /** Yarış takımı (dh kalıbı): yanda kalçadan bileğe kırık şerit, dizde esnek panel, baldırda dikey yazı. */
  atak(c, item, W, H, M) {
    const [a, b] = item.colors, k = item.accent || mix(b, a, 0.35), ink = inkOn(a), rib = lum(a) < 0.2 ? '#0d0e10' : '#1b1d20', low = lum(a) < 0.2 ? light(a, 0.07) : dark(a, 0.16), st = lum(a) < 0.3 ? light(a, 0.32) : dark(a, 0.35), said = item.print || ['ROX', 'ATTACK']; c.fillStyle = a; c.fillRect(0, 0, W, H); grain(c, 0, 0, W, H, { a: 0.3 });
    for (const key of ['onL', 'onR', 'arL', 'arR']) panel(c, M[key], W, H, p => {
      const m = p.m, front = key[0] === 'o', s = p.side, sw = Math.max(1.1, m * 0.0012), dash = DASH(m), X = (y, t) => { const d = at(p.dis, y), i = at(p.ic, y); return [d[0] + (i[0] - d[0]) * t, d[1] + (i[1] - d[1]) * t]; }, way = (o, w, col) => { const L = [[0.97, 0.16], [0.80, 0.30], [0.66, 0.14], [0.52, 0.10], [0.40, 0.24], [0.10, 0.10]]; poly(c, [...L.map(([y, t]) => X(y, t + o + w)), ...L.map(([y, t]) => X(y, w < 1 && o ? t + o : -0.1)).reverse()], col); };
      way(0, 0, b); way(0.035, 0.05, k);
      if (front) {
        poly(c, [X(0.62, 1.1), X(0.58, 0.62), X(0.40, 0.70), X(0.12, 0.66), X(0.12, 1.1)], low);
        p.frame(0.505, () => { c.beginPath(); c.roundRect(-0.058, -0.082, 0.116, 0.164, 0.02); c.fillStyle = rib; c.fill(); c.strokeStyle = st; c.lineWidth = 0.0014; c.setLineDash([0.0034, 0.0022]); c.stroke(); c.setLineDash([]); c.fillStyle = light(rib, 0.16); for (let y = -0.072; y < 0.076; y += 0.0092) { c.beginPath(); c.moveTo(-0.050, y + 0.004); c.lineTo(0, y - 0.004); c.lineTo(0.050, y + 0.004); c.lineTo(0.050, y + 0.0075); c.lineTo(0, y); c.lineTo(-0.050, y + 0.0075); c.fill(); } });
        p.frame(0.275, () => { c.rotate(s * Math.PI / 2); word(c, said[key === 'onL' ? 0 : 1], 0, 0.006, 0.040, { fill: ink, max: 0.19, skew: 0.16 }); }); p.frame(0.745, () => { c.rotate(-s * 0.2); word(c, said[0], -s * 0.026, 0, 0.024, { fill: ink, skew: 0.16, max: 0.07 }); });
        line(c, p.cep, m * 0.005, '#0d0e10', { a: 0.85 }); if (p.fly) line(c, p.fly, sw, st, { dash, a: 0.7 });
      } else {
        poly(c, [X(0.96, 1.1), X(0.95, 0.40), X(0.80, 0.42), X(0.70, 0.66), X(0.66, 1.1)], low); line(c, [X(0.95, 0.40), X(0.80, 0.42), X(0.70, 0.66), X(0.66, 1.0)], sw, st, { dash });
        p.frame(0.90, () => { c.fillStyle = rib; c.fillRect(-0.075, -0.030, 0.15, 0.034); c.fillStyle = light(rib, 0.16); for (let y = -0.027; y < 0.002; y += 0.0078) c.fillRect(-0.070, y, 0.14, 0.0034); }); p.frame(0.30, () => { c.rotate(-s * Math.PI / 2); word(c, said[0], 0, 0.012, 0.036, { fill: ink, max: 0.16, skew: 0.16 }); });
      }
      for (const e of [1, -1]) { line(c, p.edge(e, 0.003), m * 0.005, '#000000', { a: 0.32 }); line(c, p.edge(e, 0.0075), sw, st, { dash, a: 0.75 }); }
    });
    c.fillStyle = rib; c.fillRect(0, H * 0.978, W, H * 0.022); c.fillStyle = light(rib, 0.18); for (let x = 0; x < W; x += W / 230) c.fillRect(x, H * 0.978, W / 520, H * 0.022);
  },
};
export default { pack: 'pantolon', paint(c, item, W, H, meta) { (STYLE[item.cut] || STYLE[item.style] || STYLE.jean)(c, item, W, H, meta); } };
