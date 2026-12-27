/**
 * Aksiyon kamerası: tam kaskın çenesinde (360 kamerası tepesinde) duran küçük kamera. Büyük cihaz menteşeli kola, küçükler (KALIP `kucuk`) çenenin alt dudağındaki alçak mıknatıslı ayağa takılır. Paket dosyası yoktur, üçgenleri burada kurulur: yapışkanı takılı kaskın kendi kabuğuna oturur (tutamak), hangi kask olursa olsun arada boşluk kalmaz.
 * Cihazların kendisi aksiyon-cihaz.js'te, resimleri aksiyon-boya.js'te. Kamera gerçek ölçüsündedir ve biraz yukarı bakar: sürerken baş öne eğilir. Açık kaskta ve şapkada çizilmez, sahibinde kalır (catalog.js kamerali).
 */
import { pack } from '../packs.js';
import { boya } from './aksiyon-boya.js';
import { lum } from './boya.js';
import { KALIP, M, MATS, cihaz } from './aksiyon-cihaz.js';
import { kaskb } from './kaskb.js';
import { Kur, SAG, SOL, UST, ard, donZ, egX, yer } from './kur.js';

const PAY = 0.0026, TILT = 0.2, YARI = 0.019, DAR = 0.0135, EGIM = 0.5; // yapışkanın kabuktan payı, kameranın yukarı bakışı (rad), yapışkanın yarı eni, küçük ayağınki; tokanın çenenin eğimine yattığı pay (kalanını takozu doldurur)

/** Kabuğun yüzü: z(x, y) = en dıştaki nokta, delikte -1. Çenede olduğu gibi, tepede [x, geri, yukarı] okunur: yalnız o yerin üçgenleri alınır. */
export function yuz({ idx, u16, o, s }, tepe, en = 0.03) {
  const T = []; for (let i = 0; i < idx.length; i += 3) { const t = [0, 1, 2].map(j => { const h = idx[i + j] * 12, p = [o[0] + u16[h] * s, o[1] + u16[h + 1] * s, o[2] + u16[h + 2] * s]; return tepe ? [p[0], -p[2], p[1]] : p; }); if ((tepe ? t.some(p => p[2] > 1.7) && t.every(p => Math.abs(p[1]) < 0.16) : t.some(p => p[2] > 0.17) && t.some(p => p[1] < 1.6)) && Math.min(...t.map(p => Math.abs(p[0]))) < en) T.push(t); }
  return (x, y) => { let z = -1; for (const [a, b, c] of T) { const d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(d) < 1e-12) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / d, w = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / d; if (u > -1e-6 && w > -1e-6 && u + w < 1 + 1e-6) z = Math.max(z, a[2] + u * (b[2] - a[2]) + w * (c[2] - a[2])); } return z > (tepe ? 1.7 : 0.18) ? z : -1; };
}
/** Yapışkanın yeri: { y0, y1, xs, ys, Z }. Çenenin ortasında durur; altında havalandırma ağzı varsa iki yandaki dolu kabuğa kadar uzar. Yüzü, oluklara girmeden üstlerinden geçer (dışbükey örtü). tepe: kaskın tepesi; y orada geriye doğrudur. kucuk: küçük cihazın ayağı; her kaskta dolu olan alt dudakta, cihazdan alçak. */
export function tutamak(g, nx = 5, ny = 7, tepe = false, kucuk = false) {
  const hx = kucuk ? DAR : YARI, f = yuz(g, tepe), dolu = y => f(0.0004, y) > 0 && f(-YARI + 0.004, y) > 0 && f(YARI - 0.004, y) > 0; let y0 = 1.523, y1 = 1.567;
  if (tepe) { y0 = -0.064; y1 = -0.016; } else if (kucuk) { y0 = 1.4995; y1 = 1.5215; } else { while (y0 > 1.506 && !dolu(y0)) y0 -= 0.003; while (y1 < 1.585 && !dolu(y1)) y1 += 0.003; if (y1 > 1.567) y1 = Math.min(1.588, y1 + 0.006); }
  const xs = Array.from({ length: nx }, (_, i) => (i / (nx - 1) * 2 - 1) * hx), N = 15, Y = Array.from({ length: N }, (_, j) => y0 + (y1 - y0) * j / (N - 1)), ys = Array.from({ length: ny }, (_, j) => y0 + (y1 - y0) * j / (ny - 1));
  const Z = xs.map(x => { const P = Y.map(y => [y, f(x + 0.0003, y)]).filter(p => p[1] > 0), H = []; for (const p of P) { while (H.length > 1) { const [a, b] = H.slice(-2); if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0) H.pop(); else break; } H.push(p); } return ys.map(y => { if (!H.length) return tepe ? 1.78 : 0.225; let k = 1; while (k < H.length - 1 && H[k][0] < y) k++; const a = H[k - 1] || H[0], b = H[Math.min(k, H.length - 1)]; return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0] || 1))); }); });
  if (tepe) { const m = ys.map((_, j) => Math.max(...Z.map(q => q[j]))), t = Math.max(...m); Z.forEach((q, i) => q.forEach((v, j) => { q[j] = Math.max(v, Math.max(m[j], t - 0.006) - xs[i] ** 2 * 6); })); } // delik deşik tepede de kubbe gibi kalır
  return { xs, ys, Z, y0, y1, hx };
}
/** Tabanın yüzü: (x, y) m -> z m. */
const yuzey = T => { const nx = T.xs.length, ny = T.ys.length; return (x, y) => { const a = (x + T.hx) / (2 * T.hx) * (nx - 1), b = (y - T.y0) / (T.y1 - T.y0) * (ny - 1), i = Math.max(0, Math.min(nx - 2, Math.floor(a))), j = Math.max(0, Math.min(ny - 2, Math.floor(b))), u = a - i, w = b - j; return (T.Z[i][j] * (1 - u) + T.Z[i + 1][j] * u) * (1 - w) + (T.Z[i][j + 1] * (1 - u) + T.Z[i + 1][j + 1] * u) * w; }; };
const TX = 15, TY = 19; // tokanın yarı eni ve boyu (mm)
/** Tokanın oturuşu (mm, rad): { yo, zo, eg }. Eğimi çeneninkinin yarısıdır; en çıkık yere değer, altında kalan aralığı takoz doldurur. */
export function oturus(T, tepe = false) {
  const z = yuzey(T), yo = (T.y0 + T.y1) / 2 * 1000 - (tepe ? 0 : 4), P = []; for (let i = -2; i <= 2; i++) for (let j = -4; j <= 4; j++) P.push([j / 4 * TY, z(i / 2 * (TX - 1) / 1000, (yo + j / 4 * TY) / 1000) * 1000]); const m = P.reduce((a, p) => a + p[1], 0) / P.length, b = P.reduce((a, p) => a + p[0] * (p[1] - m), 0) / P.reduce((a, p) => a + p[0] ** 2, 0), eg = Math.atan(b) * EGIM, t = Math.tan(eg);
  return { yo, zo: Math.max(...P.map(p => p[1] - p[0] * t)) + PAY * 1000, eg };
}

/** Yapışkan ve kavisli tabanı, (x, y, z) mm: koyu köpük kabuğa gömülü başlar, üstünde pahlı siyah plastik. Köşeleri yuvarlaktır. */
function taban(k, T, L) {
  const nx = T.xs.length, ny = T.ys.length, Y0 = (T.y0 + T.y1) / 2, HX = T.hx, HY = (T.y1 - T.y0) / 2, z = yuzey(T);
  const at = (u, w, d, ic = 0) => { const q = 1 - 0.17 * Math.abs(w) ** 7, r = 1 - 0.14 * Math.abs(u) ** 7, x = u * q * (HX - ic), y = Y0 + w * r * (HY - ic); return [x * 1000, y * 1000, (z(x, y) + d) * 1000]; }, eg = (u, w) => { const e = 0.002, x = u * HX, y = Y0 + w * HY; return [-(z(Math.min(HX, x + e), y) - z(Math.max(-HX, x - e), y)) / (2 * e), -(z(x, Math.min(T.y1, y + e)) - z(x, Math.max(T.y0, y - e))) / (2 * e), 1]; };
  const G = [...Array(nx).keys()].map(i => i / (nx - 1) * 2 - 1), H = [...Array(ny).keys()].map(j => j / (ny - 1) * 2 - 1), ic = L > 2 ? 0 : 0.0016, ust = G.map(u => H.map(w => k.p(at(u, w, PAY, ic), eg(u, w), M.yapiskan)));
  for (let i = 1; i < nx; i++) for (let j = 1; j < ny; j++) k.d(ust[i - 1][j - 1], ust[i][j - 1], ust[i][j], ust[i - 1][j]); if (L > 2) return;
  const tur = [...G.map(u => [u, -1]), ...H.slice(1).map(w => [1, w]), ...G.slice(0, -1).reverse().map(u => [u, 1]), ...H.slice(1, -1).reverse().map(w => [-1, w])], n = tur.length, kat = L > 1 ? [[-0.012, 0, M.yapiskan], [PAY * 0.6, 0, M.yapiskan], [PAY, ic]] : [[-0.012, 0.0006, M.kopuk], [PAY * 0.36, 0.0006, M.yapiskan], [PAY * 0.36, 0, M.yapiskan], [PAY * 0.7, 0, M.yapiskan], [PAY, ic]];
  for (let s = 1; s < kat.length; s++) { const [a, b] = [kat[s - 1], kat[s]], dz = b[0] - a[0], di = b[1] - a[1], q = [a, b].map(([d, c]) => tur.map(([u, w]) => { const l = Math.hypot(Math.abs(u) > 0.98 ? u : 0, Math.abs(w) > 0.98 ? w : 0) || 1; return k.p(at(u, w, d, c), [(Math.abs(u) > 0.98 ? u : 0) / l * Math.max(dz, 1e-5), (Math.abs(w) > 0.98 ? w : 0) / l * Math.max(dz, 1e-5), di + (di < 0 ? di * -2 : 0)], a[2], null, d < -0.005 ? 110 : 235); })); for (let i = 0; i < n; i++) k.d(q[0][i], q[0][(i + 1) % n], q[1][(i + 1) % n], q[1][i]); }
}

/** Takoz: tokanın çevresinden tabana inen dolu etek. Tokanın uzayında çalışır (bas); altta hafifçe açılır. */
function takoz(k, T, O, L) {
  const z = yuzey(T), c = Math.cos(O.eg), s = Math.sin(O.eg), n = L ? (L > 1 ? 1 : 2) : 6, R = 4, P = []; for (let q = 0; q < 4; q++) for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2, x = Math.cos(a), y = Math.sin(a), X = q === 0 || q === 3 ? 1 : -1, Y = q < 2 ? 1 : -1; P.push([X * (TX - R) + x * R, Y * (TY - R) + y * R, x, y]); }
  const dip = (X, Y) => { const x = Math.max(-T.hx, Math.min(T.hx, X / 1000)); let Z = 0; for (let i = 0; i < 6; i++) { const y = O.yo + Y * c - Z * s; Z += (z(x, Math.max(T.y0, Math.min(T.y1, y / 1000))) * 1000 + PAY * 1000 - 0.8 - (O.zo + Y * s + Z * c)) / c; } return Math.min(Z, 0); };
  const ust = P.map(([X, Y, x, y]) => k.p([X, Y, 0.4], [x, y, 0], M.plastik, null, 235)), alt = P.map(([X, Y, x, y]) => { const a = X + x * 1.2, b = Y + y * 1.2; return k.p([a, b, dip(a, b)], [x, y, 0.15], M.plastik, null, 190); }); for (let i = 0; i < P.length; i++) k.d(ust[i], ust[(i + 1) % P.length], alt[(i + 1) % P.length], alt[i]);
}
/** Küçük cihazın ayağı: gövdenin sırtındaki mıknatıslı tabla ve tabana giren kısa boyun. Gövdenin uzayında; yb: ayağın gövdeye göre yüksekliği, boy: boynun uzunluğu. */
function miknatis(k, K, L, yb, boy) {
  const p = M.plastik, [w, h, d] = K.b, en = Math.min(w * 0.6, 27), yk = Math.min(h * 0.68, 20), y = Math.max(yb, -h / 2 + yk / 2 + 1.5), a = -d / 2; k.kutu(p, 0, y, a - 0.8, en, yk, 3, { r: 4, b: L > 1 ? 0 : 0.6, k: L ? (L > 1 ? 1 : 2) : 6, e: L ? 1 : 2 });
  k.kat(p, [[6.6, 6.6, 6.6, a - boy], [6.6, 6.6, 6.6, a - 3.4], [8.4, 8.4, 8.4, a - 2]], { y: yb, k: L ? (L > 1 ? 1 : 3) : 8 }); if (L) return;
  for (let i = 0; i < 4; i++) { const q = a - 3.6 - i * 1.5; if (q > a - boy + 3) k.kat(M.siyah, [[6.66, 6.66, 6.66, q - 0.5], [6.66, 6.66, 6.66, q]], { y: yb, k: 8 }); } for (const s of [-1, 1]) k.kutu(M.vurgu, s * en / 2, y, a - 0.9, 0.8, yk * 0.34, 1.6, { r: 0.3, b: 0.15, k: 1 });
}

const MY = -23.5, MZ0 = 27; // menteşenin tokaya göre yeri (mm)
/** Kaydırmalı toka, J kolu, menteşe ve tırtıklı başlı vida. Tokanın sırtı z = 0. */
function kol(k, L, MZ) {
  const p = M.plastik; k.kutu(p, 0, 0, 1.4, TX * 2, TY * 2, 5.6, { r: 4, b: 1.1, k: L ? (L > 1 ? 1 : 2) : 5, e: L ? 1 : 3, arka: false });
  const J = [[-6, 6, 5.2], [-14, 7, 5.6], [-19, 10, 6.2], [-22, 15.5, 6.8], [MY, MZ - 5.5, 7.6]]; k.serit(p, L > 1 ? [J[0], J[2], J[4]] : J, -7.7, 7.7);
  if (L < 2) {
    for (const s of [-1, 1]) k.kutu(p, s * 13, 0.5, 5.2, 3, 35, 3.4, { r: 1.2, b: 0.6, k: 1, e: L ? 1 : 2, arka: false }); // ray
    k.kutu(p, 0, 1.5, 5, 21.6, 30, 4, { r: 2, b: 0.7, k: L ? 1 : 4, arka: false }); // sürgü
    for (const x of [-6.1, 0, 6.1]) k.ic(ard(yer(x, MY, MZ), SAG), () => k.kat(p, [[8.8, 7.2, 7, -1.35], [8.8, 7.2, 7, 1.35]], { x: 1.6, k: L ? 2 : 6, kapak: p + 1, dip: p + 1, ao: 235 }));
  }
  if (!L) { for (const s of [-1, 1]) { k.kutu(p, s * 8.2, -16.6, 5.4, 3.4, 7, 3.4, { r: 1, b: 0.5, arka: false }); for (let i = 0; i < 4; i++) k.kutu(p, s * 8.2, -18.6 + i * 1.3, 7.1, 3, 0.5, 0.5, { r: 0.1, b: 0, k: 0 }); } k.kutu(M.siyah, 0, 11, 7, 11, 4.6, 0.3, { r: 1.4, b: 0.1, k: 3, arka: false }); for (const y of [4, 1.4, -1.2]) k.kutu(p, 0, y, 7.1, 13, 1, 0.8, { r: 0.4, b: 0.2, k: 1, arka: false }); }
  // vida: sağda parmakla sıkılan tırtıklı baş, solda altıgen somun yuvası
  k.mil(p, MY, MZ, [[5, 7.5], [5, 8.3], [6.7, 9], [6.7, 14.8], [5.9, 15.6]], L ? (L > 1 ? 1 : 3) : 8); if (L > 1) return; k.mil(p, MY, MZ, [[5.4, -11.6], [5.8, -11.2], [5.8, -7.5]], L ? 2 : 6);
  k.ic(ard(yer(15.6, MY, MZ), SAG), () => k.pul(M.vida, 0, 0, -0.1, 2.5, 0.3, { b: 0.1, k: L ? 1 : 4 })); k.ic(ard(yer(-11.6, MY, MZ), SOL), () => k.pul(M.vida, 0, 0, -0.1, 3.1, 0.25, { b: 0.1, k: 2 }));
  if (!L) k.ic(ard(yer(11.9, MY, MZ), SAG), () => { for (let i = 0; i < 18; i++) k.ic(donZ(i / 18 * 2 * Math.PI), () => k.kutu(p, 6.7, 0, 0, 0.9, 1.3, 5.2, { r: 0.4, b: 0.2, k: 1 })); });
}
/** Kameranın altı: menteşeye inen iki parmak; kendi parmağı olmayanda mandallı tabla. Menteşe (0, 0), gövdenin altı y = 9.5. */
function ayak(k, K, L) {
  const p = M.plastik, [w, , d] = K.b; if (L > 1) return void k.kutu(p, 0, 5, 0, 9, 11, 9, { r: 1, b: 0, k: 0 });
  for (const x of [-3.05, 3.05]) k.ic(ard(yer(x, 0, 0), SAG), () => k.kat(p, [[7, 8.6, 6.9, -1.35], [7, 8.6, 6.9, 1.35]], { y: 1.6, k: L ? 2 : 6, kapak: p + 1, dip: p + 1, ao: 235 }));
  if (K.parmak) { k.ic(ard(yer(0, 9.6, 0), UST), () => k.kutu(M.siyah, 0, 0, -0.2, 21, 17, 0.6, { r: 3, b: 0.15, k: L ? 1 : 4 })); return; }
  const en = Math.min(w * 0.72, 42), de = Math.min(d * 0.86, 23); k.ic(ard(yer(0, 8, 0), UST), () => k.kutu(p, 0, 0, 0, en, de, 3, { r: 3, b: 0.6, k: L ? 1 : 5, e: L ? 1 : 2 })); if (L) return;
  for (const s of [-1, 1]) { k.kutu(p, s * (en / 2 + 0.4), 9.6, 0, 1.7, 6.4, de * 0.62, { r: 0.7, b: 0.35 }); k.kutu(M.vurgu, s * (en / 2 + 1.25), 8.4, 0, 0.5, 2.6, de * 0.34, { r: 0.2, b: 0.1, k: 1 }); }
}

/** ad: 'kalıp|kask paketi|kask kalıbı'. */
function kur(ad, level) {
  const [model, paket, kask] = ad.split('|'), P = pack(paket), K = KALIP[model], tepe = K.yer === 'tepe', kucuk = !!K.kucuk, yakin = level < 2, g = P.get(kask, Math.max(level, P.meta.ilk || 0)), T = tutamak(g, level ? (yakin ? 7 : 3) : 11, level ? (yakin ? 9 : 4) : 15, tepe, kucuk), k = new Kur(), [w, h, d] = K.b, H = h / 2, YUZ = tepe ? UST : yer(0, 0, 0), ct = Math.cos(TILT), st = Math.sin(TILT);
  k.ic(YUZ, () => taban(k, T, level)); const f = !tepe && yuz(g, false, 0.05);
  /** Gövdenin sırtı kabuğa ne kadar yakın (mm); (y, z): sırtın alt kenarının ortası. Yanlarda da bakılır. */
  const ara = (y0, z0) => { let az = 99; for (let i = -4; i <= 4; i++) for (let j = 0; j <= 8; j++) { const v = j / 8 * h, y = y0 + v * ct, z = z0 - v * st, q = f(i / 4 * w / 2000 + 0.0002, y / 1000) * 1000; if (q > 0) az = Math.min(az, z - q); } return az; };
  if (kucuk) {
    const by = (T.y0 + T.y1) / 2 * 1000, zy = yuzey(T), y0 = T.y0 * 1000 - 3; let z0 = Math.max(...T.Z.flat()) * 1000 + PAY * 1000 + 4.5; z0 += Math.max(0, 2.5 - ara(y0, z0)); // sırtın alt kenarı
    const yc = y0 + H * ct + d / 2 * st, zc = z0 - H * st + d / 2 * ct, yb = (by - yc) / ct + 2, a = yc + yb * ct - d / 2 * st, b = zc - yb * st - d / 2 * ct, boy = Math.max(6, (b - zy(0, Math.min(T.y1, a / 1000)) * 1000) / ct + 6); const govde = ard(yer(0, yc, zc), egX(-TILT));
    if (level < 3) k.ic(govde, () => miknatis(k, K, level, yb, boy)); k.ic(govde, () => cihaz(k, model, level)); return k.bitir();
  }
  const O = oturus(T, tepe), c = Math.cos(O.eg), s = Math.sin(O.eg), bas = ard(YUZ, yer(0, O.yo, O.zo), egX(O.eg)); let MZ = tepe ? MZ0 - 6 : MZ0, my, mz; /* tepedeki kısa durur: kask, ayak ve uzun cihaz köşe düzeninin 2 metresine rahat sığsın */ const mentese = () => { my = O.yo + MY * c - MZ * s; mz = O.zo + MY * s + MZ * c; }; mentese();
  if (!tepe) for (let n = 0; n < 40; n++) { // çenesi öne çıkan kaskta kol uzar: gövde kabuğa da tokaya da değmez
    const y0 = my + 9.5 * ct - (d / 2 - 1.5) * st, z0 = mz - 9.5 * st - (d / 2 - 1.5) * ct; let az = ara(y0, z0); for (const Y of [-TY, 0, TY]) { const y = O.yo + Y * c - 6.6 * s, z = O.zo + Y * s + 6.6 * c, v = (y - y0) / ct; if (v > -4 && v < h) az = Math.min(az, z0 - v * st - z + 2.5); } if (az >= 4) break; MZ += Math.max(0.5, 4 - az); mentese();
  }
  const govde = tepe ? ard(yer(0, mz, -my), yer(0, 0, 0)) : ard(yer(0, my, mz), egX(-TILT)); if (level < 3) { k.ic(bas, () => { takoz(k, T, O, level); kol(k, level, MZ); }); k.ic(govde, () => ayak(k, K, level)); }
  k.ic(ard(govde, yer(0, 9.5 + H, tepe ? 0 : 1.5)), () => cihaz(k, model, level)); return k.bitir();
}
const HAZIR = new Map();
/** pack.js'in paketi gibi okunur. */
const paket = { mats: MATS, meta: {}, has: () => true, alt: () => null, get(ad, level) { const key = ad + level; let r = HAZIR.get(key); if (!r) { if (HAZIR.size > 5) HAZIR.clear(); HAZIR.set(key, r = kur(ad, level)); } return r; } };

/** Koyu gövde eloksal gibi yansıtır: yansıması kendi rengindedir, aydınlık odada griye dönmez. */
const govdeli = (i, coat) => (lum(i.colors[0]) < 0.16 ? { metal: 0.8, coat: coat * 0.4 } : { coat });
const PLASTIK = { color: '#1b1c1f', rough: 0.62, coat: 0.06 };
export default {
  pack: paket, box: [0.5, 0, 0.5, 0.25],
  parts: (i, g) => (i.style === 'none' || g.helmet.style !== 'full' ? [] : [[`${i.model}|${kaskb(g.helmet) ? 'kaskb' : 'kask'}|${g.helmet.model}`]]),
  mats: i => (i.style === 'none' ? {} : {
    govde: { color: i.colors[0], rough: 0.58, ...govdeli(i, 0.12) }, on: { color: i.colors[1], rough: 0.6, kind: 1, ...govdeli(i, 0.1) }, yan: { color: i.colors[0], rough: 0.62, kind: 1, ...govdeli(i, 0.08) }, halka: { color: i.colors[2], rough: 0.36, coat: 0.45 }, halkay: { color: '#0b0c0f', rough: 0.4, coat: 0.25, kind: 1 }, cam: { color: '#05060a', rough: 0.07, coat: 1, kind: 1 }, siyah: { color: '#060708', rough: 0.85 },
    lamba: { color: '#ff2620', rough: 0.3, coat: 0.6 }, plastik: PLASTIK, yapiskan: { color: '#141517', rough: 0.55, coat: 0.1 }, kopuk: { color: '#2e3034', rough: 0.95 }, vida: { color: '#a4a9b0', rough: 0.3, metal: 0.9 }, ekran: { color: '#040506', rough: 0.12, coat: 0.55, kind: 1 }, vurgu: { color: i.vurgu || '#d8281f', rough: 0.4, coat: 0.35 }, oncam: { color: '#0c1220', rough: 0.05, coat: 0.9, glow: 0.93 },
  }),
  paint: boya,
};
