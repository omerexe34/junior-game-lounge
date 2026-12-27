/**
 * Bisikletin ekleri: yarış numarası, çamurluk, zil, lamba, çanta ve matara, kadro çıkartması (data/ek.js). Hepsi burada üretilir, paketi yoktur; bisikletle aynı ağa girer, çizim çağrısı artmaz.
 * Ölçüler metredir. Çatal çerçevesi (fork): x sol, y direksiyon ekseni, z ileri. Levha ve bezeme resimleri kadro atlasının boş üst arka köşelerindedir (EK_BOX: livery.js, iki yarıda birer kare).
 */
import * as THREE from 'three';
import { BONE, makeLinkState, solveLink } from './bike-spec.js';
import { Soup } from './builder.js';
import { tube } from './tubes.js';

export const EK = ['plate', 'fender', 'bell', 'light', 'carry', 'sticker'];
/** Atlastaki kareler [x, y, en, boy] (piksel, 1024 x 512): numara levhası sol yarıda, çamurlukla çantanın yazısı sağ yarıda. */
export const EK_BOX = { plate: [348, 3, 160, 108], print: [860, 3, 160, 52], label: [860, 58, 160, 52], tone: [348, 114, 160, 34] };
const uvIn = ([x, y, w, h]) => (u, v) => [(x + 1 + u * (w - 2)) / 1024, 1 - (y + 1 + (1 - v) * (h - 2)) / 512];
const V = (...p) => new THREE.Vector3(...p), M4 = () => new THREE.Matrix4(), at = (x, y, z) => M4().makeTranslation(x, y, z), basis = (x, y, z, p) => M4().makeBasis(x, y, z).setPosition(p), pw = (v, e) => Math.sign(v) * Math.abs(v) ** e, TAU = Math.PI * 2;

/** Bir malzeme üç renk taşır (gövde, ikinci, yazı): düz boyalı yer atlasın o renkli karesini okur. Böylece her ek paletten tek satır alır. */
const TONE = [0, 1, 2].map(i => uvIn(EK_BOX.tone)((i + 0.5) / 3, 0.5)), ink = (b, name, tone = 0) => b.own(name) + (tone + 1) * 256;
class Ink extends Soup { v(x, y, z, a, b, c, ao, u = 0, w = 0) { const t = this.mat >> 8; if (t && !u && !w) [u, w] = TONE[t - 1]; return super.v(x, y, z, a, b, c, ao, u, w); } }

/** Köşesi yumuşak kutu (süper elips): c orta, r yarı boylar, e: 1 yumurta, 0.3 yastık. uv(x, y, z) isteğe bağlı. */
function pad(s, c, r, nu, nv, e = 0.4, f = e, ao = null, uv = null) {
  const rows = []; for (let j = 0; j <= nv; j++) { const a = -Math.PI / 2 + Math.PI * j / nv, ca = Math.max(0, Math.cos(a)), sa = Math.sin(a), row = []; for (let i = 0; i <= nu; i++) {
    const b = i / nu * TAU, cb = Math.cos(b), sb = Math.sin(b), p = [r[0] * pw(ca, e) * pw(cb, f), r[1] * pw(sa, e), r[2] * pw(ca, e) * pw(sb, f)], n = [pw(ca, 2 - e) * pw(cb, 2 - f) / r[0], pw(sa, 2 - e) / r[1], pw(ca, 2 - e) * pw(sb, 2 - f) / r[2]], l = Math.hypot(...n) || 1, t = uv ? uv(p[0] / r[0], p[1] / r[1], p[2] / r[2], n[0] / l) : null;
    row.push(s.v(c[0] + p[0], c[1] + p[1], c[2] + p[2], n[0] / l, n[1] / l, n[2] / l, ao ? ao(p[1] / r[1]) : 1, t ? t[0] : 0, t ? t[1] : 0)); } rows.push(row); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { if (!j) { s.tri(rows[0][i], rows[1][i], rows[1][i + 1]); continue; } if (j === nv - 1) { s.tri(rows[j][i], rows[nv][i], rows[j][i + 1]); continue; } s.quad(rows[j][i], rows[j + 1][i], rows[j + 1][i + 1], rows[j][i + 1]); }
}
/** İki yüzlü ince levha: P(u, v, yan) -> [x, y, z], N(u, v) -> dışa normal; u 0..1 enine, v 0..1 boyuna. back: arka yüzün malzemesi. */
function sheet(s, nu, nv, P, N, front, back, uv = null) {
  for (const side of [1, -1]) { s.mat = side > 0 ? front : back; const rows = []; for (let j = 0; j <= nv; j++) { const row = []; for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv, p = P(u, v, side), n = N(u, v), t = uv && side > 0 ? uv(u, v, p) : [0, 0]; row.push(s.v(p[0], p[1], p[2], n[0] * side, n[1] * side, n[2] * side, side > 0 ? 1 : 0.55, t[0], t[1])); } rows.push(row); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) s.face(rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]); }
}
/** Kapalı kayış: çerçeveyi saran yassı halka. pts: kapalı çizgi [x, y] (z sabit), w: kayışın yarı eni. */
function belt(s, pts, z, w, slope = 0) {
  const n = pts.length, a = [], c = pts.reduce((q, p) => [q[0] + p[0] / n, q[1] + p[1] / n], [0, 0]); for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], o = pts[(i + n - 1) % n], t = [q[0] - o[0], q[1] - o[1]], l = Math.hypot(...t) || 1; let k = [t[1] / l, -t[0] / l]; if (k[0] * (p[0] - c[0]) + k[1] * (p[1] - c[1]) < 0) k = [-k[0], -k[1]]; a.push([-w, w].map(e => s.v(p[0], p[1] - slope * e, z + e, k[0], k[1], 0))); }
  for (let i = 0; i < n; i++) { const b = a[(i + 1) % n]; s.face(a[i][0], a[i][1], b[1], b[0]); }
}
/** Gidon borusunun üstünde, ortadan x uzaktaki nokta ve borunun yönü (çatal çerçevesi). */
function onBar(BC, x) { const e = Math.sign(x) || 1, H = BC.half, a = Math.abs(x); let i = 1; while (i < H.length - 1 && H[i][0] < a) i++; const p = H[i - 1], q = H[i], t = (a - p[0]) / (q[0] - p[0]); return { p: V(e * a, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t), t: V(e * (q[0] - p[0]), q[1] - p[1], q[2] - p[2]).normalize().multiplyScalar(e) }; }

/** Kadronun bir z'deki üst yüzü (üst boru): [y, yarı en]; dizi bir kez taranır. */
function ridge(F, o) {
  const g = F.get('frame', 3) || F.get('frame', 2), n = 48, z0 = Math.min(...o.st.map(p => p[1])), z1 = o.head1[1], y = new Float32Array(n).fill(-1), w = new Float32Array(n), P = []; for (let k = 0; k < g.nv; k++) { const h = k * 6, X = g.o[0] + g.u16[h] * g.s, Y = g.o[1] + g.u16[h + 1] * g.s, Z = g.o[2] + g.u16[h + 2] * g.s; P.push([X, Y, Z]); }
  // üçgenlerin kenarları da örneklenir: uzun düz boruda köşe seyrektir
  const put = (p, q) => { const m = Math.max(1, Math.ceil(Math.abs(q[2] - p[2]) / (z1 - z0) * n * 2)); for (let i = 0; i <= m; i++) { const t = i / m, X = p[0] + (q[0] - p[0]) * t, Y = p[1] + (q[1] - p[1]) * t, b = Math.floor((p[2] + (q[2] - p[2]) * t - z0) / (z1 - z0) * n); if (b >= 0 && b < n && Math.abs(X) < 0.03 && Y > y[b]) y[b] = Y; } }, I = g.idx; for (let k = 0; k < I.length; k += 3) for (let e = 0; e < 3; e++) put(P[I[k + e]], P[I[k + (e + 1) % 3]]);
  for (const [X, Y, Z] of P) { const b = Math.floor((Z - z0) / (z1 - z0) * n); for (const c of [b - 1, b, b + 1]) if (c >= 0 && c < n && Y > y[c] - 0.035) w[c] = Math.max(w[c], Math.abs(X)); }
  return z => { const b = Math.max(0, Math.min(n - 1, (z - z0) / (z1 - z0) * n - 0.5)), i = Math.floor(b), j = Math.min(n - 1, i + 1), t = b - i; return [y[i] + (y[j] - y[i]) * t, Math.min(0.03, Math.max(w[i], w[j])) || 0.018]; };
}

/** Levhanın yarı eni: v alttan üste. mx: motokros levhası, yanları içbükey, üstü boynuzlu; mini: küçük yuvarlak sokak levhası. */
const EDGE = {
  dh: { w: 0.200, h: 0.158, half: v => 0.5 * (0.80 + 0.20 * Math.min(1, v * 1.4)), r: 0.020 },
  mx: { w: 0.206, h: 0.182, half: v => 0.5 * (0.62 + 0.38 * v ** 0.7 - 0.07 * Math.sin(Math.PI * v)), r: 0.026 },
  mini: { w: 0.150, h: 0.118, half: () => 0.5, r: 0.040 },
};
function plate(b, x, lv, L) {
  const { o, BC, FM, stemY } = x, E = EDGE[x.set.plate.model], nu = L(14, 8, 5, 4), nv = L(16, 10, 6, 5), s = new Ink(), uv = uvIn(EK_BOX.plate);
  // satırlar köşede sıklaşır: v = (1 - cos) / 2
  const yv = v => (1 - Math.cos(Math.PI * v)) / 2, half = v => { const y = yv(v) * E.h, d = Math.min(y, E.h - y), k = d < E.r ? E.r - Math.sqrt(Math.max(0, E.r * E.r - (E.r - d) ** 2)) : 0; return Math.max(0.004, E.half(yv(v)) * E.w - k); }, front = Math.max(BC.z + 0.020, (o.dual ? o.legZ + o.stanchion + 0.010 : 0) + 0.004, 0.040, (o.geo.stem || 0) + 0.054) + 0.016, y0 = Math.max(BC.y - E.h * 0.80, stemY - E.h * 0.86), bend = 1.9;
  const P = (u, v, side) => { const X = (u * 2 - 1) * half(v), y = yv(v); return [X, y0 + y * E.h, front + 0.010 * (1 - y) - bend * X * X - (side < 0 ? 0.0022 : 0)]; }, N = (u, v) => { const X = (u * 2 - 1) * half(v), n = [2 * bend * X, 0.05, 1], l = Math.hypot(...n); return n.map(q => q / l); };
  sheet(s, nu, nv, P, N, b.own('plaka'), b.id.plastic, (u, v, p) => uv(0.5 + p[0] / E.w, yv(v))); // karşıdan bakınca soldan sağa okunur: x (bisikletin solu) o bakışta sağdadır
  { const rim = []; for (let i = 0; i <= nv; i++) rim.push([1, i / nv]); for (let i = nv; i >= 0; i--) rim.push([0, i / nv]); s.mat = b.id.plastic; const q = rim.map(([u, v]) => { const f = P(u, v, 1), k = P(u, v, -1), y = yv(v) * 2 - 1, n = [(u * 2 - 1), y * y * y, 0], l = Math.hypot(...n) || 1; return [s.v(...f, n[0] / l, n[1] / l, 0), s.v(...k, n[0] / l, n[1] / l, 0)]; }); for (let i = 0; i < q.length; i++) { const c = q[(i + 1) % q.length]; s.face(q[i][0], q[i][1], c[1], c[0]); } }
  if (lv < 2) for (const e of [1, -1]) { // iki cırtlı kelepçe gidona, altta bir plastik bağ
    const { p } = onBar(BC, e * 0.052); s.mat = b.id.rubber; const y = p.y, z = P(0.5 + e * 0.052 / (2 * half(0.8)), 0.8, 1)[2]; s.rod([p.x, y + 0.0165, p.z - 0.004], [p.x, y + 0.013, z + 0.001], 0.0050, 0.0050, L(6, 5, 4, 3)); s.rod([p.x, y - 0.0165, p.z - 0.004], [p.x, y - 0.015, z + 0.001], 0.0050, 0.0050, L(6, 5, 4, 3)); s.mat = b.id.ano; s.rod([p.x - 0.008, y, p.z], [p.x + 0.008, y, p.z], 0.0190, 0.0190, L(14, 10, 7, 5), { caps: true });
  }
  b.soup(s, { m: FM, bone: BONE.steer });
}

/** Tekerin üstündeki çamurluk: a0..a1 dingil çevresinde açı (0 direksiyon ekseni yönü, + ileri; radyan). */
const FENDER = { kisa: { a: [-1.02, 0.34], w: 0.050, tip: 0.72 }, uzun: { a: [-1.36, 0.62], w: 0.053, tip: 0.86, flare: 1 } };
function fender(b, x, lv, L) {
  const { o, FM, set } = x, K = FENDER[set.fender.model.split('+')[0]], s = new Ink(), R = o.R + Math.max(0.0125, (o.gap || 0) * 0.55), hw = Math.min(K.w, o.legX - 0.026), nu = L(10, 7, 4, 4), nv = L(26, 15, 8, 7), [a0, a1] = K.a, zc = o.rake, print = uvIn(EK_BOX.print);
  const W = v => { const q = Math.min(1, v / 0.16), e = Math.min(1, (1 - v) / 0.12), k = 1 - (1 - q) ** 2.2 * 0.62, t = 1 - (1 - e) ** 2.2 * 0.55; return hw * k * t * (v < 0.42 ? 1 + (K.flare ? 0.34 : 0.10) * Math.sin(Math.PI * Math.min(1, v / 0.42)) : 1); }; // bacakların arkasında genişler
  const P = (u, v, side) => { const a = a0 + (a1 - a0) * v, q = u * 2 - 1, X = q * W(v), r = R - 0.022 * Math.abs(q) ** 2.6 + 0.0035 * Math.exp(-((q / 0.16) ** 2)) - (side < 0 ? 0.0018 : 0); return [X, Math.cos(a) * r, zc + Math.sin(a) * r]; }, N = (u, v) => { const a = a0 + (a1 - a0) * v, q = u * 2 - 1, t = 0.022 * 2.6 * Math.abs(q) ** 1.6 * Math.sign(q) / W(v), l = Math.hypot(1, t); return [t / l, Math.cos(a) / l, Math.sin(a) / l]; };
  // Çatalın kemeri tam üstünden geçer (a = 0): arkasına çizgiler, önüne enine yazılmış ad düşer; ad bölünmez, karşıdan bakınca düz okunur
  const vs = -a0 / (a1 - a0), nb = Math.round(nv * vs), cut = (v0, v1, uv, n) => sheet(s, nu, n, (u, v, side) => P(u, v0 + (v1 - v0) * v, side), (u, v) => N(u, v0 + (v1 - v0) * v), ink(b, 'camurluk'), b.id.plastic, uv);
  cut(0, vs, (u, v) => print(1 - 0.40 * v, 1 - u), nb); cut(vs, 1, name(print, 2 * hw, (a1 - a0) * (1 - vs) * R, 0.56), Math.max(2, nv - nb));
  if (lv < 2) { s.mat = b.id.dark; for (const v of [0.50]) for (const e of [1, -1]) { const p = P(0.5 + e * 0.46, v, 1), q = [e * (o.legX - 0.004), p[1] + 0.006, Math.min(Math.max(p[2], o.legZ - 0.022), o.legZ + 0.022)]; s.rod(p, q, 0.0022, 0.0022, L(6, 5, 4, 3)); } } // plastik bağlar kemere
  b.soup(s, { m: FM, bone: BONE.lowers });
  if (x.hug) hugger(b, x, lv, L);
}

/** Çamurluğun adı parçanın enine yazılır: u enine, v yazının tepesinden dibine 0..1; w, h: parçanın eni ve boyu (m), mid: yazının ortası (v). */
function name(print, w, h, mid) { const k = 0.46 / 0.82, y = w / (k * h) * (EK_BOX.print[3] / EK_BOX.print[2]); return (u, v) => print(Math.max(0.03, Math.min(0.60, 0.33 + (u - 0.5) * k)), Math.max(0.02, Math.min(0.98, 0.5 - (v - mid) / y))); }

/**
 * Arka çamurluk maşayla birlikte gezer: lastiğe değmez, sele çantasına yer bırakır. Tekerin çevresinde bir yaydır (açı: 0 yukarı, + arkaya), maşaya her yanda iki çubukla bağlıdır.
 * -> { bone, gap, feet } ; gap: tepenin lastikten uzaklığı. Maşa dingilin çevresinde dönmeyen kadroda aradaki kayma paya eklenir. Kadro başına bir kez hesaplanır.
 */
const HUG = new Map();
function hug(o, F) {
  const key = o.id + o.Rr; if (HUG.has(key)) return HUG.get(key); let best = null;
  for (const [name, bone] of o.fs ? [['stay', BONE.stay], ['arm', BONE.arm]] : [['frame', BONE.frame]]) { if (!F.has(name)) continue; const g = F.get(name, 3) || F.get(name, 2), I = g.idx, P = [], feet = [null, null]; for (let k = 0; k < g.nv; k++) { const h = k * 6; P.push([g.o[0] + g.u16[h] * g.s, g.o[1] + g.u16[h + 1] * g.s - o.axleR[0], g.o[2] + g.u16[h + 2] * g.s - o.axleR[1]]); }
    // üst maşanın 20-24 cm dışarıdaki en üst noktası, her yanda bir tane
    for (let k = 0; k < I.length; k += 3) for (let c = 0; c < 3; c++) { const p = P[I[k + c]], q = P[I[k + (c + 1) % 3]]; for (let i = 0; i <= 12; i++) { const t = i / 12, X = p[0] + (q[0] - p[0]) * t, Y = p[1] + (q[1] - p[1]) * t, Z = p[2] + (q[2] - p[2]) * t, r = Math.hypot(Y, Z), a = Math.atan2(-Z, Y), e = X > 0 ? 0 : 1; if (Math.abs(X) < 0.030 || r < 0.20 || r > 0.24 || a > 1.4) continue; if (!feet[e] || a > feet[e].a) feet[e] = { a, p: [X, Y, Z] }; } }
    if (feet[0] && feet[1] && (!best || feet[0].a > best.feet[0].a + 0.1)) best = { bone, feet }; }
  let slip = 0; if (best && o.fs) { const l = makeLinkState(), [piv, base] = best.bone === BONE.arm ? ['P1', 'arm'] : ['P2', 'stay']; for (let i = 1; i <= 8; i++) { solveLink(o, i / 8, l); const now = piv === 'P1' ? o.P1 : l.P2, a = l[base], c = Math.cos(a), n = Math.sin(a), y = l.axle[0] - now[0], z = l.axle[1] - now[1]; slip = Math.max(slip, Math.hypot(o[piv][0] + y * c + z * n - o.axleR[0], o[piv][1] - y * n + z * c - o.axleR[1])); } }
  const r = best && { ...best, gap: 0.018 + slip }; HUG.set(key, r); return r;
}
/** Arka çamurluğun en kalın yeriyle lastiğe uzaklığı: sele çantası bunun üstünde durur. */
const HUG_A = [-0.20, 1.10], hugTop = h => h.gap + 0.012;
function hugger(b, x, lv, L) {
  const { o, hug: H } = x, s = new Ink(), [a0, a1] = HUG_A, R = o.Rr + H.gap, nu = L(10, 7, 3, 3), nv = L(22, 14, 5, 5), print = uvIn(EK_BOX.print), hw = 0.043;
  const W = v => hw * (1 - (1 - Math.min(1, v / 0.22)) ** 2 * 0.42) * (1 - (1 - Math.min(1, (1 - v) / 0.10)) ** 2.2 * 0.5), P = (u, v, side) => { const a = a0 + (a1 - a0) * v, q = u * 2 - 1, r = R - 0.014 * Math.abs(q) ** 2.6 + 0.020 * v ** 3 + 0.0032 * Math.exp(-((q / 0.16) ** 2)) + (side > 0 ? 0.0018 : 0); return [q * W(v), Math.cos(a) * r, -Math.sin(a) * r]; };
  const N = (u, v) => { const a = a0 + (a1 - a0) * v, q = u * 2 - 1, t = 0.014 * 2.6 * Math.abs(q) ** 1.6 * Math.sign(q) / W(v), l = Math.hypot(1, t); return [t / l, Math.cos(a) / l, -Math.sin(a) / l]; };
  const vs = 0.56, nb = Math.round(nv * vs), cut = (v0, v1, uv, n) => sheet(s, nu, n, (u, v, side) => P(1 - u, v0 + (v1 - v0) * v, side), (u, v) => N(1 - u, v0 + (v1 - v0) * v), ink(b, 'camurluk'), b.id.plastic, uv);
  cut(0, vs, (u, v) => print(1 - 0.40 * (1 - v), u), nb); cut(vs, 1, name(print, 2 * hw, (a1 - a0) * (1 - vs) * R, 0.45), nv - nb); // ad arkadan bakınca düz okunur
  s.mat = b.id.dark; for (const [e, f] of [[1, H.feet[0]], [-1, H.feet[1]]]) { const q = [f.p[0] + e * 0.002, f.p[1], f.p[2]]; for (const v of lv < 2 ? [0.10, 0.50] : [0.30]) { const p = P(0.5 + e * 0.47, v, -1); s.rod(q, p, 0.0030, 0.0030, L(7, 6, 3, 3)); } if (lv < 2) s.rod([q[0] - e * 0.012, q[1] - 0.004, q[2] - 0.004], [q[0] + e * 0.004, q[1] + 0.001, q[2] + 0.001], 0.0085, 0.0085, L(12, 8, 5, 4), { caps: true }); }
  b.soup(s, { m: at(0, o.axleR[0], o.axleR[1]), bone: H.bone });
}

/** Zil: fırçalı pirinç çan, gidonu saran halka ya da lastik ördek. Fren kolunun ve gece lambasının arasında, solda. */
function bell(b, x, lv, L) {
  const kind = x.set.bell.model, s = new Ink(), A = ink(b, 'zil'), B2 = ink(b, 'zil', 1), { p, t } = onBar(x.BC, 0.098), up = V(0, 1, 0.18).addScaledVector(t, -V(0, 1, 0.18).dot(t)).normalize(), m = x.FM.clone().multiply(basis(up, V().crossVectors(up, t).negate().normalize(), t.clone(), p)), n = L(28, 17, 10, 7); { const e = m.determinant(); if (e < 0) m.multiply(M4().makeScale(1, -1, 1)); } // yerel: x yukarı, y ileri geri, z gidon boyunca
  if (kind === 'halka') { s.mat = A; const r = 0.0158, g = new Ink(); g.mat = A; g.lathe([[-0.0115, r - 0.002, -1, 0], [-0.0115, r + 0.0008, -1, 0], null, [-0.0115, r + 0.0008, -0.7, 0.7], [-0.0100, r + 0.0022, 0, 1], [0.0100, r + 0.0022, 0, 1], [0.0115, r + 0.0008, 0.7, 0.7], null, [0.0115, r + 0.0008, 1, 0], [0.0115, r - 0.002, 1, 0]], n); if (lv < 3) { g.mat = B2; pad(g, [0, -0.0215, 0.004], [0.0062, 0.0050, 0.0068], L(12, 8, 6, 4), L(8, 6, 4, 3), 0.7); g.mat = b.id.dark; g.rod([-0.0030, 0, r + 0.0021], [0.0030, 0, r + 0.0021], 0.0022, 0.0022, 5); } b.soup(g, { m: x.FM.clone().multiply(basis(t.clone(), up, V().crossVectors(t, up), p)), bone: BONE.steer }); return; }
  s.mat = b.id.plastic; s.rod([0, 0, -0.0058], [0, 0, 0.0058], 0.0158, 0.0158, L(16, 12, 6, 5), { caps: true }); s.rod([0.012, 0, 0], [0.024, 0, 0], 0.0062, 0.0052, L(10, 8, 6, 4));
  if (kind === 'ordek') { // yukarı x, öne y: gövde, kuyruk, baş, gaga, kask, gözler
    const q = (c, r, mat, e = 1, k = 1) => { s.mat = mat; pad(s, c, r, Math.round(L(18, 11, 7, 5) * k), Math.round(L(12, 7, 5, 4) * k), e); }, f = 1; q([0.0335, f * -0.001, 0], [0.0150, 0.0225, 0.0165], A); q([0.0420, f * -0.0215, 0], [0.0055, 0.0085, 0.0070], A, 1, 0.7); q([0.0560, f * 0.0100, 0], [0.0130, 0.0126, 0.0126], A); q([0.0535, f * 0.0238, 0], [0.0030, 0.0068, 0.0072], B2, 0.8, 0.7);
    s.mat = ink(b, 'zil', 2); s.lathe([[0.0600, 0.0136, 0.1, 1], [0.0640, 0.0128, 0.4, 0.9], [0.0680, 0.0098, 0.75, 0.66], [0.0705, 0.0050, 0.95, 0.3], [0.0712, 0, 1, 0]], L(18, 13, 6, 5), { cy: f * 0.0095 }); s.lathe([[0.0600, 0.0110, -1, 0], [0.0600, 0.0156, -0.4, 0.9], [0.0612, 0.0136, 0.9, 0.4]], L(18, 13, 6, 5), { cy: f * 0.0105 });
    if (lv < 2) for (const e of [1, -1]) { q([0.0575, f * 0.0205, e * 0.0056], [0.0024, 0.0016, 0.0022], b.id.dark, 1, 0.6); q([0.0355, f * -0.004, e * 0.0150], [0.0078, 0.0130, 0.0036], A, 1, 0.8); }
  } else { // çan: geniş ağız, omuz, tepe düğmesi; yanında çekiç
    const r = 0.0245, H = 0.0145, h0 = 0.0190, dome = [[h0, r, -0.2, 1], [h0 + 0.0012, r + 0.0006, 0, 1], [h0 + 0.0030, r - 0.0004, 0.25, 0.97]]; for (let i = 1; i <= 7; i++) { const a = i / 7 * Math.PI / 2; dome.push([h0 + 0.0030 + H * Math.sin(a), (r - 0.0004) * Math.cos(a) ** 0.72, Math.sin(a) ** 1.2, Math.max(0, Math.cos(a))]); } s.mat = A; s.lathe(dome, n); s.mat = b.id.dark; s.lathe([[h0 + 0.002, r - 0.001, -1, 0], [h0 + 0.002, 0, -1, 0]], n);
    s.mat = B2; s.lathe([[h0 + H + 0.0022, 0.0042, 0, 1], [h0 + H + 0.0044, 0.0036, 0.6, 0.8], [h0 + H + 0.0050, 0, 1, 0]], L(10, 8, 5, 4)); if (lv < 2) { s.rod([0.0135, 0, -0.004], [0.0150, -0.0265, -0.006], 0.0016, 0.0016, 5); pad(s, [0.0200, -0.0285, -0.0062], [0.0062, 0.0040, 0.0040], L(12, 9, 6, 4), L(8, 6, 4, 3), 0.8); }
  }
  b.soup(s, { m, bone: BONE.steer });
}

/** Lamba: gövde ve gündüz görünen gözler burada, gece parlayan camlar aynı gözlerde (headlamp.js LAMP okur). Gidonun eğimine bakmaz, yola düz bakar; orijini gidon borusudur. model: ince (tek gözlü tüp) | yassi (yatık gövde, iki göz) | dev (üç gözlü yuvarlak baş, geniş soğutucu). */
export const LAMP_Y = 0.036, LAMP_Z = 0.0262, LAMP = { ince: { r: 0.0190, len: 0.066, eyes: [[0, 0, 0.0158]] }, yassi: { r: 0.0205, len: 0.064, eyes: [[0.0148, 0, 0.0128], [-0.0148, 0, 0.0128]] }, dev: { r: 0.0300, len: 0.070, eyes: [[0, 0.0128, 0.0124], [0.0132, -0.0098, 0.0124], [-0.0132, -0.0098, 0.0124]] } };
/** Yuvarlak köşeli kesitlerden gövde: S: [z, yarı en, yarı boy, köşe, normalin z payı]; null: keskin kenar. */
function loft(s, S, n) { let A = null; for (const q of S) { if (!q) { A = null; continue; } const [z, a, b, r, k = 0] = q, row = []; for (let i = 0; i <= n; i++) { const t = (i + 0.5) / n * TAU, c = Math.cos(t), d = Math.sin(t), l = Math.hypot(1, k); row.push(s.v(Math.sign(c) * (a - r) + c * r, Math.sign(d) * (b - r) + d * r, z, c / l, d / l, k / l)); } if (A) for (let i = 0; i < n; i++) s.face(A[i], A[i + 1], row[i + 1], row[i]); A = row; } }
/** Kesitin kapağı. */
function lid(s, [z, a, b, r], n, k) { const c = s.v(0, 0, z, 0, 0, k), row = []; for (let i = 0; i <= n; i++) { const t = (i + 0.5) / n * TAU; row.push(s.v(Math.sign(Math.cos(t)) * (a - r) + Math.cos(t) * r, Math.sign(Math.sin(t)) * (b - r) + Math.sin(t) * r, z, 0, 0, k)); } for (let i = 0; i < n; i++) k > 0 ? s.tri(c, row[i], row[i + 1]) : s.tri(c, row[i + 1], row[i]); }
function light(b, x, lv, L) {
  const kind = x.set.light.model, { r, len, eyes } = LAMP[kind], s = new Ink(), A = ink(b, 'fener'), GLASS = ink(b, 'fener', 1), p = V(0.052, x.BC.y + 0.001, x.BC.z).applyMatrix4(x.FM), y = LAMP_Y, f = LAMP_Z, one = kind === 'ince', n = kind === 'yassi' ? L(28, 20, 12, 8) : L(30, 18, one ? 10 : 9, 7);
  const [a, h] = kind === 'yassi' ? [0.0325, 0.0180] : [r, r], q = kind === 'yassi' ? 0.0130 : r, S = (z, k, e = 0) => [z, a * k, h * k, q * k, e]; // yerel: x sola, y yukarı, z ileri; orijin lambanın gözü
  const back = f - len, body = lv < 2 ? [S(back, 0.70, -1), S(back + 0.003, 0.80, -0.3)] : [S(back, 0.70, -0.5)], fins = one ? 3 : kind === 'yassi' ? 5 : 6, step = lv ? 0.0078 : 0.0052; s.mat = A; lid(s, S(back, 0.70), n, -1);
  if (lv < 2) for (let i = 0; i < (lv ? 3 : fins); i++) { const z = back + 0.008 + i * step, d = one ? 0.76 : 0.66; body.push(S(z, 0.82), null, S(z, 0.82, -1), S(z, d, -1), null, S(z, d), S(z + step * 0.45, d), null, S(z + step * 0.45, d, 1), S(z + step * 0.45, 0.82, 1), null, S(z + step * 0.45, 0.82)); }
  if (lv < 2) body.push(S(f - 0.020, 0.86)); body.push(S(f - 0.013, 1, -0.4), S(f - 0.0012, 1), S(f + 0.0004, 0.965, 1)); loft(s, body, n);
  if (one) { s.mat = b.id.alloy; loft(s, [S(f + 0.0004, 0.965, 1), S(f + 0.0006, 0.86, 1)], n); } else { s.mat = b.id.dark; lid(s, S(f + 0.0003, 0.965), n, 1); }
  for (const [ex, ey, er] of eyes) { const m = L(18, 12, one ? 8 : 6, 5), T = new Ink(), z0 = f + 0.0006; T.mat = b.id.alloy; T.lathe([[z0, er, 0.6, 0.8], [z0 + 0.0014, er * 0.94, 1, 0.1], null, [z0 + 0.0013, er * 0.93, 0.5, -0.86], [z0 - 0.0002, er * 0.56, 0.75, -0.66]], m); T.mat = GLASS; T.lathe([[z0 + 0.0001, er * 0.60, 0.8, 0.6], [z0 + 0.0022, er * 0.34, 0.9, 0.4], [z0 + 0.0030, 0, 1, 0]], m); // aynalı çukur, ortasında cam gözü
    b.soup(T, { m: basis(V(0, 0, 1), V(1, 0, 0), V(0, 1, 0), V(p.x, p.y + y, p.z)).multiply(at(0, ex, ey)), bone: BONE.steer }); }
  if (lv < 2) { s.mat = b.id.rubber; s.rod([0, h * 0.80, back + len * 0.62], [0, h * 1.03, back + len * 0.62], 0.0058, 0.0052, 10, { caps: true }); if (!one) { s.mat = b.id.dark; s.rod([0, -h * 0.2, back + 0.001], [0, -h * 0.2, back - 0.007], 0.0042, 0.0036, 6, { caps: true }); } } // üstte düğme, arkada kablo başı
  b.soup(s, { m: at(p.x, p.y + y, p.z), bone: BONE.steer });
  const c = new Ink(); c.mat = b.id.ano; c.rod([p.x - 0.0075, p.y, p.z], [p.x + 0.0075, p.y, p.z], 0.0168, 0.0168, L(16, 12, 5, 5), { caps: true }); c.rod([p.x, p.y + 0.014, p.z], [p.x, p.y + y - h * 0.78, p.z - 0.004], 0.0078, 0.0092, L(10, 8, 6, 4)); b.soup(c, { bone: BONE.steer });
  const t = new Ink(); t.mat = A; pad(t, [0, 0, -0.0045], [0.0145, 0.0235, 0.0095], L(16, 12, 6, 5), L(10, 8, 4, 4), 0.35); t.mat = ink(b, 'fener', 2); pad(t, [0, 0, -0.0100], [0.0115, 0.0195, 0.0070], L(16, 12, 6, 5), L(10, 8, 4, 4), 0.35); t.mat = b.id.rubber; t.rod([0, 0.012, 0.004], [0, 0.012, 0.022], 0.0045, 0.0045, 5); b.soup(t, { m: x.seatM.clone().multiply(at(0, -0.088, -0.018)), bone: BONE.frame });
}

/** Alt borunun üstünde şişeye yer var mı: kadro ve amortisör köşelerinden uzaklık. -> { p, u } ya da null. */
function cage(x, r, len) {
  const { o, F } = x, P = []; for (const n of ['frame', 'rock']) { if (!F.has(n)) continue; const g = F.get(n, 3) || F.get(n, 2); for (let k = 0; k < g.nv; k++) { const h = k * 6, X = g.o[0] + g.u16[h] * g.s; if (Math.abs(X) < 0.045) P.push([g.o[1] + g.u16[h + 1] * g.s, g.o[2] + g.u16[h + 2] * g.s, n]); } } if (o.fs) for (let i = 0; i <= 10; i++) { const t = i / 10; for (const d of [-0.034, 0.034]) P.push([o.P5[0] + (o.P6[0] - o.P5[0]) * t + d * 0.7, o.P5[1] + (o.P6[1] - o.P5[1]) * t - d * 0.7]); }
  const a = o.bb, h = o.head0, u = [h[0] - a[0], h[1] - a[1]], l = Math.hypot(...u); u[0] /= l; u[1] /= l; const nrm = [u[1], -u[0]], S = P.map(p => [(p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], (p[0] - a[0]) * nrm[0] + (p[1] - a[1]) * nrm[1]]); let best = null;
  for (let c = l - len / 2 - 0.10; c > len / 2 + 0.05; c -= 0.012) for (let n = 0.03; n < 0.17; n += 0.006) { let lo = 9; for (const [s, q] of S) { const ds = Math.max(0, Math.abs(s - c) - len / 2), dq = Math.max(0, Math.abs(q - n) - r); lo = Math.min(lo, Math.hypot(ds, dq)); if (lo < 0.005) break; } if (lo >= 0.005 && (!best || n < best.n - 0.004)) best = { n, p: [a[0] + u[0] * c + nrm[0] * n, a[1] + u[1] * c + nrm[1] * n], u, lo }; }
  return best;
}
/** Matara (y yukarı, orijin dibi): gövde, boğum, kapak, emzik. Yazı iki yanda boydan boya, eğik duran şişede soldan sağa okunur. */
function bottle(b, s, r, h, L, art) { const n = L(24, 15, 8, 7); s.mat = ink(b, 'yuk'); const wrap = uvIn(EK_BOX.label), prof = [[0, 0, -1, 0], [0, r * 0.90, -1, 0.1], [0.003, r, 0, 1], [h * 0.56, r, 0, 1], [h * 0.585, r * 0.90, 0.5, 0.85], [h * 0.625, r * 0.90, -0.5, 0.85], [h * 0.65, r, 0, 1], [h * 0.76, r, 0.1, 1], [h * 0.82, r * 0.86, 0.7, 0.7]]; if (L(0, 0, 1, 1)) prof.splice(4, 5, [h * 0.60, r * 0.90, 0, 1], [h * 0.66, r, 0, 1], [h * 0.82, r * 0.86, 0.7, 0.7]); s.lathe(prof, n, art ? { uv: (k, a) => { const d = a * 360, left = d > 90 && d < 270, u = Math.min(1, prof[k][0] / (h * 0.60)), v = left ? (142 - d) / 57 : (d - 38 - (d > 270 ? 360 : 0)) / 57; return wrap(Math.max(0.01, Math.min(0.99, left ? 1 - u : u)), Math.max(0.01, Math.min(0.99, 0.5 + v))); } } : {}); s.mat = ink(b, 'yuk', 1); s.lathe(L(0, 0, 1, 1) ? [[h * 0.81, r * 0.88, 0, 1], [h * 0.90, r * 0.84, 0.4, 0.9], [h * 0.915, r * 0.30, 0.6, 0.8], [h, r * 0.20, 0.7, 0.7], [h, 0, 1, 0]] : [[h * 0.81, r * 0.88, 0, 1], [h * 0.89, r * 0.88, 0, 1], [h * 0.905, r * 0.80, 0.8, 0.6], [h * 0.915, r * 0.34, 1, 0.2], null, [h * 0.91, r * 0.30, 0, 1], [h * 0.985, r * 0.26, 0, 1], [h, r * 0.16, 0.9, 0.3], [h, 0, 1, 0]], n); }
const STAND = basis(V(0, 1, 0), V(0, 0, 1), V(1, 0, 0), V(0, 0, 0)); // torna ekseni x yukarı bakar

/** Yük: sele altı çantası, üst boruya sarılı takım rulosu, gidonun ardında matara çantası, alt boruda matara (sığmayan kadroda matara çantaya girer). */
function carry(b, x, lv, L) {
  const { o, set, F, BC, FM, seatM } = x; let kind = set.carry.model; const A = ink(b, 'yuk'), B2 = ink(b, 'yuk', 1), s = new Ink(), nu = L(24, 15, 9, 7), nv = L(14, 9, 6, 5), fold = y => 0.78 + 0.22 * Math.min(1, Math.max(0, (y + 1) * 0.8)), lab = uvIn(EK_BOX.label);
  if (kind === 'kafes') { const c = cage(x, 0.0375, 0.186) || cage(x, 0.0345, 0.150); if (c) {
    const big = !!cage(x, 0.0375, 0.186), r = big ? 0.0365 : 0.0335, h = big ? 0.186 : 0.150, m = basis(V(1, 0, 0), V(0, c.u[0], c.u[1]), V(0, -c.u[1], c.u[0]), V(0, ...c.p)).multiply(at(0, -h / 2, 0)).multiply(M4().makeRotationY(Math.PI)); /* kafesin sırtı (yerel -z) alt boruya bakar */ bottle(b, s, r, h, L, true); b.soup(s, { m: m.clone().multiply(STAND), bone: BONE.frame });
    const t = new Ink(), k = r + 0.0032, wire = (pts, q = 0.0024) => tube(t, pts, q, { seg: L(22, 13, 8, 5), sides: L(7, 5, 3, 3) }); t.mat = b.id.ano; for (const e of [1, -1]) wire([[e * 0.007, h * 0.02, -k], [e * 0.008, h * 0.50, -k], [e * k * 0.75, h * 0.46, -k * 0.66], [e * k, h * 0.36, 0], [e * k * 0.80, h * 0.26, k * 0.60], [e * 0.008, h * 0.20, k], [e * 0.006, -0.004, k * 0.72], [e * 0.006, -0.0042, -k * 0.6]]); t.mat = b.id.ano; t.rod([0, h * 0.10, -k], [0, h * 0.10, -k - 0.010], 0.005, 0.005, 6); t.rod([0, h * 0.44, -k], [0, h * 0.44, -k - 0.010], 0.005, 0.005, 6); b.soup(t, { m, bone: BONE.frame }); return; } kind = 'matara'; }
  if (kind === 'matara') { // gidonun sağ köşesinde, boğaza ve gidona bağlı bez silindir; içinde matara
    const h = 0.118, r = 0.041, p = V(-0.070, BC.y - 0.088, BC.z - 0.062), n = L(24, 15, 7, 7), m = FM.clone().multiply(at(p.x, p.y, p.z)); s.mat = ink(b, 'yuk', 2); s.lathe([[0, 0, -1, 0, 0.7], [0, r * 0.82, -1, 0.2, 0.7], [0.008, r * 0.97, -0.2, 1, 0.8], [h * 0.5, r * 1.02, 0, 1], [h, r, 0, 1], null, [h, r, 1, 0], [h, r - 0.004, 1, 0], null, [h, r - 0.004, 0, -1, 0.7], [h * 0.7, r - 0.005, 0, -1, 0.3]], n); s.mat = B2; s.lathe([[h - 0.012, r + 0.0010, 0, 1], [h - 0.002, r + 0.0010, 0, 1]], n); s.lathe([[h * 0.30, r * 1.012 + 0.0012, 0, 1], [h * 0.30 + 0.014, r * 1.018 + 0.0012, 0, 1]], n); b.soup(s, { m: m.clone().multiply(STAND), bone: BONE.steer });
    const t = new Ink(); bottle(b, t, 0.0335, 0.182, L, false); b.soup(t, { m: m.clone().multiply(at(0, 0.006, 0)).multiply(STAND), bone: BONE.steer }); const q = new Ink(); q.mat = b.id.dark; q.rod([-0.012, h - 0.016, r - 0.002], [-0.012, 0.088, 0.062], 0.006, 0.006, 5); q.rod([0.030, h * 0.55, r * 0.62], [0.056, 0.074, 0.052], 0.006, 0.006, 5); b.soup(q, { m, bone: BONE.steer }); return; }
  if (kind === 'sele') { // sele raylarına asılı, arkaya doğru incelen çanta; tam sıkışmada teker değmesin diye gerekirse küçülür
    let k = 1; { const y = o.fs ? solveLink(o, 1, makeLinkState()).axle : [o.axleR[0] + 0.03, o.axleR[1]], q = V(0, 0, 0); for (; k > 0.5; k -= 0.05) { let lo = 9; for (const [Y, Z] of [[-0.082, -0.05], [-0.078, -0.11], [-0.040, -0.150]]) { q.set(0, -0.022 + (Y + 0.022) * k, -0.032 + (Z + 0.032) * k).applyMatrix4(seatM); lo = Math.min(lo, Math.hypot(q.y - y[0], q.z - y[1]) - o.Rr); } if (lo > (x.hug ? hugTop(x.hug) + 0.004 : 0.006)) break; } }
    const m = seatM.clone().multiply(at(0, -0.022, -0.032)).multiply(M4().makeScale(Math.max(0.8, k), k, k)); s.mat = A; pad(s, [0, 0, 0], [0.034, 0.030, 0.058], nu, nv, 0.42, 0.42, fold, (X, Y, Z, n) => (Math.abs(n) > 0.6 ? lab(0.5 - 0.48 * Z * Math.sign(X), 0.5 + 0.48 * Y) : lab(0.01, 0.01))); { const p = s.p; for (let i = 0; i < s.nv; i++) { const z = p[i * 3 + 2], t = (0.058 - z) / 0.116; p[i * 3 + 1] = p[i * 3 + 1] * (1 - 0.36 * t) - 0.030 + 0.012 * t; p[i * 3] *= 1 - 0.28 * t; p[i * 3 + 2] = z - 0.060; } } b.soup(s, { m, bone: BONE.frame });
    const t = new Ink(); t.mat = b.id.dark; if (lv < 3) { for (const e of [1, -1]) { t.rod([e * 0.017, -0.006, -0.050], [e * 0.017, 0.010, -0.050], 0.0060, 0.0060, 5); t.rod([e * 0.0318, -0.0072, -0.012], [e * 0.0232, -0.0105, -0.106], 0.0020, 0.0020, 5); } } t.rod([0, -0.046, -0.006], [0, -0.046, 0.022], 0.010, 0.010, 6); b.soup(t, { m, bone: BONE.frame }); return; }
  // rulo: üst borunun üstünde, iki kayışla. Eğim ve boru yüksekliği kadronun kendisinden okunur
  const top = ridge(F, o), z0 = o.bb[1] + 0.02, z1 = o.head1[1] - 0.10, z = z0 + (z1 - z0) * 0.72, [ya, wa] = top(z - 0.05), [yb, wb] = top(z + 0.05), a = Math.atan2(yb - ya, 0.10), w = Math.max(wa, wb), y = (ya + yb) / 2, big = kind === 'tup', r = big ? [0.036, 0.027, 0.080] : [0.030, 0.023, 0.068], m = basis(V(1, 0, 0), V(0, Math.cos(a), -Math.sin(a)), V(0, Math.sin(a), Math.cos(a)), V(0, y + r[1] * 0.92, z));
  s.mat = A; pad(s, [0, 0, 0], r, nu, nv, 0.62, 0.40, fold, (X, Y, Z, n) => (Math.abs(n) > 0.5 ? lab(Math.max(0.01, Math.min(0.99, 0.5 - 0.94 * (Z + 0.02) * Math.sign(X))), 0.5 + 0.46 * Y) : lab(0.01, 0.01))); // yazı iki kayışın arasındadır
  if (big && lv < 3) { // pompa ile lastik levyesi, kayışların altında
    s.mat = b.id.alloy; s.rod([0.012, r[1] + 0.004, -0.052], [0.012, r[1] + 0.004, 0.030], 0.0078, 0.0078, L(12, 9, 4, 3), { caps: true }); if (lv < 2) { s.mat = b.id.steel; s.rod([-0.012, r[1] + 0.002, -0.040], [-0.012, r[1] + 0.002, 0.052], 0.0052, 0.0052, L(8, 6, 3, 3), { caps: true }); } }
  s.mat = B2; const N = L(24, 18, 8, 8), up = r[1] + (big ? 0.0125 : 0.0014), dn = -r[1] * 0.92 - 0.036, hx = Math.max(r[0], w) + 0.0014; for (const e of [-0.52, 0.48]) belt(s, Array.from({ length: N }, (_, i) => { const t = i / N * TAU, c = Math.cos(t), q = Math.sin(t); return q >= 0 ? [hx * pw(c, 0.62), up * pw(q, 0.62)] : [(w + 0.003 + (hx - w - 0.003) * Math.max(0, 1 + q * 1.6)) * pw(c, 0.5), -dn * pw(q, 0.6)]; }), e * r[2], 0.0085); if (lv < 2) { s.mat = b.id.ano; for (const e of [-0.52, 0.48]) pad(s, [0, up + 0.0008, e * r[2]], [0.010, 0.0030, 0.0110], 10, 6, 0.3); } b.soup(s, { m, bone: BONE.frame });
}

/** Ekleri ağa koyar. x: { o, F, BC, FM, seatM, stemY, set }. */
export function extras(b, x, lv) {
  const L = (...q) => q[lv], { set } = x, on = k => set[k]?.model && (b.of(k), true); x.hug = set.fender?.model?.endsWith('+') ? hug(x.o, x.F) : null; if (on('plate')) plate(b, x, lv, L); if (on('fender')) fender(b, x, lv, L); if (on('bell')) bell(b, x, lv, L); if (on('light')) light(b, x, lv, L); if (on('carry')) carry(b, x, lv, L);
}
/** Ağın biçimini belirleyenler (renk değil). */
export const extraShape = set => EK.filter(k => k !== 'sticker').map(k => set[k]?.model || '').join();
/** Atlasın çizimini belirleyenler. */
export const extraArt = set => ({ plaka: set.plate?.model ? set.plate : null, basma: set.fender?.model ? set.fender : null, etiket: set.carry?.model ? set.carry : null, cikartma: set.sticker?.model || '' });
/** Ek malzemelerin renkleri. */
export function extraLook(set) {
  const { plate: p, fender: f, bell: z, light: l, carry: c } = set, r = {}, K = (q, x) => ({ color: q[0], second: q[1] || q[0], text: q[2] || q[1] || q[0], kind: 3, ...x });
  if (p?.model) r.plaka = K(p.colors, { rough: 0.34, coat: 0.5 }); if (f?.model) r.camurluk = K(f.colors, { rough: 0.46, coat: 0.15 }); if (l?.model) r.fener = K([l.colors[0], '#dfe8ee', '#c40c14'], { rough: 0.30, metal: 0.35, coat: 0.6 });
  if (z?.model) r.zil = K(z.colors, z.model === 'ordek' ? { rough: 0.42, coat: 0.3 } : z.krom ? { rough: 0.10, metal: 1 } : { rough: 0.22, metal: 0.95 }); if (c?.model) r.yuk = K(c.colors, { rough: /kafes|matara/.test(c.model) ? 0.5 : 0.88 }); return r;
}
