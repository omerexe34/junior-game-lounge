import { SINIR, HARF, VERI, DAIRE, MEYDAN } from './pafta-veri.js';

/**
 * Basılı kasaba haritası. Kasabanın planından çizgi çizgi çizilir (tools/arayuz/pafta.mjs): her ölçekte keskindir, resim taşımaz.
 * Merdivenler kiremit, yollar beyaz, hatlar pist haritasındaki gibi renkli yoldur. Harita ekranı, moladaki parça ve göstergedeki küçük harita aynı çizimi kullanır.
 * bak: { w, h, cx, cz, s } (css pikseli; merkez, m; ölçek, px/m)
 */
const C = { deniz: '#a9d2cf', kiyi: '#6fb0ae', kara: '#f4ecd8', yamac: '#e3e6bf', yuksek: '#d3dcaa', bahce: '#cfd9a3', meydan: '#ffe9ae', yol: '#fffdf6', kenar: '#a8977a', duvar: '#8b7656', ev: '#dd9a72', evk: '#a2583a', basamak: '#c8502b', egri: '#b9a67c', agac: '#8fae6c', govde: '#5f7f45' };
export const HAT_RENK = r => (/^dag_/.test(r) ? '#7a3f1c' : '#1747a6');

const at = new Uint8Array(128); for (let i = 0; i < HARF.length; i++) at[HARF.charCodeAt(i)] = i;
/** Farkları ve taban 44 yazıyı sayıya çevirir. */
function unpack(t) { const out = []; let n = 0, k = 1; for (let i = 0; i < t.length; i++) { const v = at[t.charCodeAt(i)]; if (v >= 44) { n += (v - 44) * k; k *= 44; } else { n += v * k; out.push(n & 1 ? -(n + 1) / 2 : n / 2); n = 0; k = 1; } } return out; }
/** Çizgi listesi: [[x, z, x, z …] …], metre. */
export function lines(t) { const q = unpack(t), out = []; for (let i = 1; i < q.length;) { const n = q[i++], p = new Float32Array(n * 2); let x = 0, z = 0; for (let k = 0; k < n; k++) { p[k * 2] = (x += q[i++]) / 2; p[k * 2 + 1] = (z += q[i++]) / 2; } out.push(p); } return out; }
const rects = (t, n) => { const q = unpack(t), out = []; let x = 0, z = 0; for (let i = 1; i < q.length; i += n) out.push([(x += q[i]) / 2, (z += q[i + 1]) / 2, q[i + 2] / 2, q[i + 3] / 2, ...q.slice(i + 4, i + n)]); return out; };

const trace = (p, l, close) => { p.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) p.lineTo(l[i], l[i + 1]); if (close) p.closePath(); };
const path = (ls, close) => { const p = new Path2D(); for (const l of ls) trace(p, l, close); return p; };
const boxes = l => { const p = new Path2D(); for (const [x, z, w, d] of l) p.rect(x - w / 2, z - d / 2, w, d); return p; };
let P = null;
/** Yollar (Path2D) ilk çizimde bir kez kurulur. */
function build() {
  const [x0, z0, x1, z1] = SINIR, steps = rects(VERI.basamak, 6), flight = new Path2D(), tread = new Path2D(), ends = l => Math.abs(l[0] - l.at(-2)) + Math.abs(l[1] - l.at(-1)) < 1;
  for (const [x, z, w, len, deg, n] of steps) {
    const a = deg * Math.PI / 180, s = Math.sin(a), c = Math.cos(a), q = (f, r) => [x + s * f + c * r, z + c * f - s * r], put = (p, ...pts) => pts.forEach((v, i) => (i ? p.lineTo(...v) : p.moveTo(...v)));
    put(flight, q(-len / 2, -w / 2), q(len / 2, -w / 2), q(len / 2, w / 2), q(-len / 2, w / 2)); flight.closePath(); const m = Math.round(n / 2); for (let i = 1; i < m; i++) put(tread, q(len * (i / m - 0.5), -w / 2 + 0.25), q(len * (i / m - 0.5), w / 2 - 0.25));
  }
  // Kıyı eğrisi ve harita kenarı: açık eğriler kenardan dolanarak kapanır (kara eğrinin solunda)
  const fillOf = ls => { const p = new Path2D(); for (const l of ls) { trace(p, l); if (!ends(l)) { const [ax, az, bx, bz] = [l.at(-2), l.at(-1), l[0], l[1]], side = (x, z) => (z <= z0 + 6 ? x - x0 : x >= x1 - 6 ? x1 - x0 + z - z0 : z >= z1 - 6 ? x1 - x0 + z1 - z0 + x1 - x : 2 * (x1 - x0) + z1 - z0 + z1 - z), T = 2 * (x1 - x0 + z1 - z0), a = side(ax, az); let b = side(bx, bz); const K = [[x1, z0], [x1, z1], [x0, z1], [x0, z0]].map(([x, z]) => [side(x, z) || T, x, z]).flatMap(q => [q, [q[0] + T, q[1], q[2]]]), dir = CW; if (dir ? b < a : b > a) b += dir ? T : -T;
    for (const [k, x, z] of dir ? K.sort((u, v) => u[0] - v[0]) : K.map(q => [q[0] - T, q[1], q[2]]).sort((u, v) => v[0] - u[0])) if (dir ? k > a && k < b : k < a && k > b) p.lineTo(x, z); } p.closePath(); } return p; };
  const coast = lines(VERI.kiyi), levels = VERI.egri.map(lines), CW = true; const land = fillOf(coast);
  P = { land, coast: path(coast), high: [0, 5].map(i => fillOf(levels[i])), contour: path(levels.flat()), garden: boxes(rects(VERI.bahce, 4)), plaza: new Path2D(), road: VERI.yol.map(([w, t]) => [w, path(lines(t))]), turn: new Path2D(), trail: path(lines(VERI.patika)), wall: path(lines(VERI.duvar)), flight, tread, house: boxes(rects(VERI.ev, 4)), trees: lines(VERI.agac), route: Object.fromEntries(Object.entries(VERI.hat).map(([k, t]) => [k, path(lines(t))])) };
  for (const [a, b, c, d] of MEYDAN) P.plaza.rect(a, b, c - a, d - b); for (const [x, z, r] of DAIRE) { P.turn.moveTo(x + r, z); P.turn.arc(x, z, r, 0, 7); }
}
/** Hattın noktaları [x, z, x, z …], başından sonuna. */
export const route = id => (VERI.hat[id] ? lines(VERI.hat[id])[0] : null);

/**
 * Haritayı çizer. dpr: tuvalin piksel oranı. o: { hat: çizilecek hatların kimlikleri (boşsa hiçbiri), sec: seçili hat }
 */
export function drawMap(g, v, dpr = 1, o = {}) {
  if (!P) build(); const { w, h, cx, cz, s } = v, px = 1 / s, near = s > 1.6, far = s < 0.9;
  g.save(); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.fillStyle = C.deniz; g.fillRect(0, 0, w, h);
  g.setTransform(dpr * s, 0, 0, dpr * s, dpr * (w / 2 - cx * s), dpr * (h / 2 - cz * s)); g.lineJoin = g.lineCap = 'round';
  const line = (p, c, wide) => { g.strokeStyle = c; g.lineWidth = wide; g.stroke(p); }, fill = (p, c) => { g.fillStyle = c; g.fill(p); };
  g.globalAlpha = 0.45; for (const k of [15, 9]) { line(P.coast, C.kiyi, k * px + 1.4 * px); line(P.coast, C.deniz, k * px - 1 * px); } g.globalAlpha = 1; // kıyıya koşut su çizgileri
  fill(P.land, C.kara); fill(P.high[0], C.yamac); fill(P.high[1], C.yuksek); line(P.contour, C.egri, 0.9 * px); line(P.coast, C.kenar, 1.6 * px);
  fill(P.plaza, C.meydan); if (!far) fill(P.garden, C.bahce);
  for (const [w0, p] of P.road) line(p, C.kenar, Math.max(w0, 3 * px) + 2 * px); line(P.trail, C.kenar, Math.max(2.4, 2 * px)); fill(P.turn, C.yol); for (const [w0, p] of P.road) line(p, C.yol, Math.max(w0, 3 * px)); line(P.trail, C.yol, Math.max(1.6, 1 * px));
  line(P.wall, C.duvar, Math.max(0.5, 1.4 * px)); fill(P.house, C.ev); if (!far) line(P.house, C.evk, 1.1 * px);
  fill(P.flight, C.basamak); if (near) line(P.tread, C.kara, Math.min(0.22, 1.1 * px));
  const r = Math.max(2.1, 2.2 * px); for (let k = 0; k < 2; k++) { const l = P.trees[k], q = new Path2D(); for (let i = 0; i < l.length; i += 2) { const x = l[i], z = l[i + 1]; if (Math.abs(x - cx) * s > w / 2 + 9 || Math.abs(z - cz) * s > h / 2 + 9) continue; if (k) { q.moveTo(x + r, z); q.arc(x, z, r, 0, 7); } else { q.moveTo(x, z - r * 1.6); q.lineTo(x + r, z + r * 0.8); q.lineTo(x - r, z + r * 0.8); q.closePath(); } } fill(q, C.agac); if (!far) line(q, C.govde, 0.8 * px); }
  for (const id of o.hat || []) { const p = P.route[id]; if (!p) continue; const on = !o.sec || o.sec === id; g.globalAlpha = on ? 1 : 0.35; line(p, C.kara, 7 * px); line(p, HAT_RENK(id), (o.sec === id ? 4.6 : 3.4) * px); } g.globalAlpha = 1; g.restore();
}
