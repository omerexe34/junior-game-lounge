/**
 * Aksiyon kameralarının gövdeleri: ölçüler (mm) örnek alınan gerçek cihazların yayımlanan ölçüleridir. Orta gövdenin ortası, öne bakan yüz +z; karşıdan bakana göre +x sağdır.
 * Düzey 0 vitrin (nervür, vida, kapak, saydam ön cam), 1 yakın oyun, 2 telefonda sürüş. Yazılar ve ekranlar resimdendir (aksiyon-boya.js), resmin kareleri burada (KARE) durur.
 */
import { ARKA, SAG, SOL, UST, ard, donZ, yer } from './kur.js';

export const MATS = ['govde', 'on', 'yan', 'halka', 'halkay', 'cam', 'siyah', 'lamba', 'plastik', 'yapiskan', 'kopuk', 'vida', 'ekran', 'vurgu', 'oncam'], M = Object.fromEntries(MATS.map((n, i) => [n, i]));
/** Resmin kareleri: 512 x 256 birimlik tuvalde [x, y, en, boy], y aşağı. */
export const KARE = { on: [0, 0, 256, 180], cam: [256, 0, 128, 128], halka: [384, 0, 128, 128], ekran: [256, 128, 128, 128], arka: [384, 128, 128, 80], ust: [384, 208, 128, 48], sag: [0, 180, 128, 76], sol: [128, 180, 128, 76] };
/** w x h mm'lik yüzün karedeki yeri: ortası karenin ortasında, oranı bozulmaz. */
export const olcek = (kare, w, h) => Math.min((KARE[kare][2] - 4) / w, (KARE[kare][3] - 4) / h);
const oku = (kare, w, h, ox = 0, oy = 0) => { const [x, y, a, b] = KARE[kare], s = olcek(kare, w, h); return (X, Y) => [(x + a / 2 + (X + ox) * s) / 512, 1 - (y + b / 2 - (Y + oy) * s) / 256]; };

/**
 * Kalıplar. b: gövdenin eni, boyu, derinliği (mercek hariç); r köşe, pah kenar. lens: [x, y] orta, H dış yarı en, R dış köşe (H: yuvarlak), cik çıkıntı, G cam yarı eni, g camın köşesi, ic ön merceğin yarıçapı.
 * ekran: öndeki [x, y, en, boy]. ad: öndeki adın yeri [x, y, en, boy]. nerv: nervür alanları. yer: takıldığı yer (cene ya da tepe).
 */
export const KALIP = {
  hero: { b: [71.8, 50.8, 26.6], r: 6.5, pah: 2.6, lens: { x: 18.2, y: 7.2, H: 14.4, R: 5.2, cik: 7, G: 12.4, g: 3.8, ic: 6.6 }, ekran: [-15.4, 6.6, 29, 28], ad: [-17.5, -16.4, 24, 4.6], nerv: [[-33, -22.4, 33, -9.4]], dik: true, parmak: true },
  vizyon: { b: [78.6, 56.4, 28.6], r: 7.5, pah: 3, lens: { x: 19, y: 8.4, H: 18.2, R: 18.2, cik: 11.5, G: 15.4, g: 15.4, ic: 9.6, kap: 2.6 }, ekran: [-18.4, 9.2, 30, 29], ad: [-20.5, -18.6, 25, 4.8], nerv: [[-36, -25, 36, -11.6]], dik: true, parmak: true },
  osmo: { b: [70.5, 44.2, 26.4], r: 8.5, pah: 3, lens: { x: 18.6, y: 3.6, H: 14.8, R: 7.6, cik: 6.4, G: 11.8, g: 11.8, ic: 6.8 }, ekran: [-16.2, 3.6, 28.6, 28.6], ad: [-24.6, -16.3, 11, 4], nerv: [[-32.4, -20.2, 32.4, 20.2]], dik: false },
  osmo6: { b: [72.8, 47.2, 25.8], r: 9, pah: 3.2, lens: { x: 18.4, y: 4.4, H: 16.6, R: 9.4, cik: 7.3, G: 13.8, g: 13.8, ic: 8.4, dis: true }, ekran: [-17.4, 4.6, 29, 29], ad: [-26, -17.4, 11, 4], nerv: [[-33.4, -21.6, 33.4, 21.6]], dik: false },
  ace: { b: [71.9, 52.2, 27.6], r: 6, pah: 2.4, lens: { x: 16.6, y: 6.8, H: 17, R: 17, cik: 10.4, G: 13.4, g: 13.4, ic: 8.2, dis: true }, ekran: [-22.6, 13.8, 18, 18], ad: [-18.6, -18.6, 27, 4.4], nerv: [[-32.4, -13.4, -4.4, 2.4]], dik: true },
  mini: { b: [54.4, 25.6, 20.4], r: 12.7, pah: 7.2, lens: { x: 14.3, y: 0, H: 11.2, R: 11.2, cik: 4.4, G: 9.7, g: 9.7, ic: 5.6 }, ekran: null, ad: [-8.4, 0, 21, 4], kucuk: true },
  ultra: { b: [46, 45.7, 15.2], r: 13.5, pah: 5.2, lens: { x: -5.6, y: 5.8, H: 13.6, R: 13.6, cik: 5.6, G: 12, g: 12, ic: 7.2 }, ekran: null, ad: [4.6, -15.4, 21, 3.8], kucuk: true },
  nano: { b: [57.3, 29.5, 21.6], r: 8.6, pah: 4.4, lens: { x: 14.2, y: 0, H: 12.2, R: 12.2, cik: 6.4, G: 10.2, g: 10.2, ic: 6.2 }, ekran: null, ad: [-15.2, 5.6, 12, 4.2], nerv: [[-25.4, -10.4, -1, 0.4]], dik: false, kucuk: true },
  yuvar: { b: [46, 124.5, 26.2], r: 10, pah: 5, lens: { x: 0, y: 41, H: 17.2, R: 17.2, cik: 1.6, G: 15.6, g: 15.6, ic: 15.2, kure: 5 }, ekran: null, ad: [0, 13.6, 25, 4.2], nerv: [[-16.5, -52, 16.5, -6]], dik: false, yer: 'tepe' },
};

function mercek(k, L, { x, y, H, R, cik, G, g, ic, dis, kap = 1.1, kure }, z, son) {
  const n = L ? (L > 1 ? 2 : 4) : 12, u = z + cik, uvC = oku('cam', ic * 2, ic * 2), uvH = oku('halka', G * 2, G * 2);
  if (L > 1) { k.kat(M.halka, [[H, H, R, z - 0.5], [H, H, R, u]], { x, y, k: 2, kapak: M.halka + 1 }); const q = kure ? ic : Math.min(G, ic * 1.35); k.kat(M.cam, [[q, q, Math.min(q, g), u, M.cam], [q * 0.5, q * 0.5, Math.min(q, g) * 0.5, u + (kure || 0.7)]], { x, y, k: 2, kapak: M.cam + 1, uv: oku('cam', q * 2, q * 2) }); return; }
  const b = Math.min(kap, H - G - 0.3), S = [[H, H, R, z - 0.5]]; for (let j = 0; j <= (L ? 1 : 3); j++) { const a = j / (L ? 1 : 3) * Math.PI / 2, q = b * (1 - Math.cos(a)); S.push([H - q, H - q, R - q, u - b + b * Math.sin(a)]); }
  if (kure) { k.kat(M.halka, [...S, [ic, ic, ic, u]], { x, y, k: n }); const D = []; const N = L ? 4 : 9; for (let j = 0; j <= N; j++) { const a = j / N * Math.PI / 2, q = Math.max(0.02, ic * Math.cos(a)); D.push([q, q, q, u + kure * Math.sin(a)]); } k.kat(M.cam, D, { x, y, k: n, uv: uvC, sert: -1 }); return; }
  // çerçevenin önü, camın yuvası, yazılı halka, kademeli koyu hazne, ön mercek
  const t = u - 1.1, R2 = Math.min(G, g > G - 0.1 ? G * 0.86 : G * 0.92), dip = t - Math.min(L ? 2.2 : 3.4, cik - 1.6); // hazne gövdenin ön yüzüne inmez S.push([G, G, g, u, M.siyah], [G, G, g, t, M.halkay], [R2, R2, R2, t - 0.25, M.siyah]);
  if (L) S.push([ic, ic, ic, dip]); else for (let j = 1; j <= 4; j++) { const q = R2 + (ic - R2) * j / 4, h = t - 0.25 + (dip - t + 0.25) * j / 4; S.push([R2 + (ic - R2) * (j - 1) / 4, R2 + (ic - R2) * (j - 1) / 4, R2 + (ic - R2) * (j - 1) / 4, h, M.siyah, 200 - j * 26], [q, q, q, h, M.siyah, 190 - j * 26]); }
  k.kat(M.halka, S, { x, y, k: n, uv: uvH });
  const N = L ? 2 : 6, D = []; for (let j = 0; j <= N; j++) { const q = Math.max(0.02, ic * (1 - j / N)); D.push([q, q, q, dip + (L ? 1.4 : 2.3) * (1 - (q / ic) ** 2)]); } k.kat(M.cam, D, { x, y, k: n, uv: uvC, sert: -1 });
  if (L) return; son.push(() => k.kat(M.oncam, [[G, G, g, u - 0.36], [G, G, g, u - 0.35]], { x, y, k: n, kapak: M.oncam + 1 }));
  if (dis) for (let i = 0; i < 56; i++) k.ic(ard(yer(x, y, 0), donZ(i / 56 * 2 * Math.PI)), () => R > H - 0.1 && k.kutu(M.halka, H, 0, z + cik * 0.5, 0.9, 1.0, cik * 0.62, { r: 0.2, b: 0.15, k: 0 }));
}

/** Tırnaklı basma düğmesi: yuvası ve kendisi; halka: kayıt düğmesinin kırmızı halkası. */
function dugme(k, L, x, y, w, h, { r = Math.min(w, h) / 2, kirmizi = 0, m = M.plastik } = {}) {
  if (!L) k.kat(M.siyah, [[w / 2 + 0.7, h / 2 + 0.7, r + 0.7, -0.2], [w / 2 + 0.7, h / 2 + 0.7, r + 0.7, 0.12]], { x, y, k: 4, kapak: M.siyah + 1 });
  k.kutu(m, x, y, 0.45, w, h, 1.3, { r, b: 0.45, k: L ? 2 : 5, e: L ? 1 : 2, arka: false });
  if (kirmizi) k.kat(M.vurgu, [[kirmizi, kirmizi, kirmizi, 1.1], [kirmizi, kirmizi, kirmizi, 1.17], [kirmizi * 0.72, kirmizi * 0.72, kirmizi * 0.72, 1.17]], { x, y, k: L ? 2 : 6 });
}
const vida = (k, x, y, z, r = 1.15) => { k.pul(M.vida, x, y, z, r, 0.28, { b: 0.1, k: 3 }); for (const a of [0.5, 0.5 + Math.PI / 2]) k.ic(ard(yer(x, y, z + 0.27), donZ(a)), () => k.kutu(M.siyah, 0, 0, 0, r * 1.2, r * 0.3, 0.08, { r: 0.1, b: 0, k: 0 })); };
const delikler = (k, x, y, z, n, adim, r = 0.42) => { for (let i = 0; i < n; i++) k.pul(M.siyah, x + (i - (n - 1) / 2) * adim, y, z, r, 0.05, { b: 0, k: 1 }); };

/** Cihazı kurar: k, düzey L. Alt yüzü y = -boy/2. */
export function cihaz(k, ad, L) {
  const K = KALIP[ad], [w, h, d] = K.b, z = d / 2, W = w / 2, H = h / 2, l = K.lens, son = [], uv = oku('on', w, h);
  if (L > 2) return void k.kutu(M.govde, 0, 0, 0, w, h, d, { r: 0.1, b: 0, k: 0, on: M.ekran, uv: () => [0.62, 0.3] });
  k.kutu(M.govde, 0, 0, 0, w, h, d, { r: K.r, b: K.pah, k: L ? (L > 1 ? 1 : 3) : 9, e: L ? (L > 1 ? 1 : 2) : 5, on: M.on, uv });
  mercek(k, L, l, z, son);
  if (ad === 'yuvar') k.ic(ARKA, () => mercek(k, L, l, z, son));
  const lamba = { hero: [-28, 21.8], vizyon: [-31, 24.9], osmo: [-1, 19], osmo6: [-1.6, 20.4], ace: [-9.6, 20.6], mini: [-22.4, 0], ultra: [16.6, -4], nano: [-22.6, 10], yuvar: [0, 19.6] }[ad];
  if (L > 1) { k.kutu(M.lamba, ...lamba, z + 0.1, 2.6, 2.6, 0.8, { r: 0.1, b: 0, k: 0, arka: false }); if (K.ekran) { const [x, y, a, b] = K.ekran; k.kutu(M.ekran, x, y, z + 0.1, a, b, 0.8, { r: 1, b: 0, k: 0, arka: false, uv: oku('ekran', a, b, -0, -0) }); } return; }
  // öndeki ekran: siyah cam, içinde yanan görüntü
  if (K.ekran) { const [x, y, a, b] = K.ekran; k.kutu(M.ekran, x, y, z + 0.1, a, b, 1.1, { r: ad === 'ace' ? 2.4 : 3.2, b: 0.35, k: L ? 2 : 6, e: L ? 1 : 2, arka: false, uv: oku('ekran', a, b) }); }
  k.pul(M.lamba, ...lamba, z - 0.1, ad === 'mini' ? 1.3 : 0.95, 0.35, { b: 0.12, k: L ? 1 : 4 });
  // arka ekran (küçüklerde yoktur) ve düğmeler
  if (!K.kucuk && ad !== 'yuvar') k.ic(ARKA, () => k.kutu(M.ekran, 0, K.dik ? 0.6 : 0.4, z, w * 0.82, h * 0.80, 1, { r: 3, b: 0.3, k: L ? 1 : 5, arka: false, uv: oku('arka', w * 0.82, h * 0.80) }));
  if (ad === 'yuvar') k.ic(ARKA, () => { k.kutu(M.ekran, 0, -11, z, 33, 62, 1, { r: 3, b: 0.3, k: L ? 1 : 5, arka: false, uv: (x, y) => oku('arka', 62, 33)(y, -x) }); for (const x of [-8.5, 8.5]) k.ic(yer(0, 0, z), () => dugme(k, L, x, -50, 10, 10, { kirmizi: x > 0 ? 2.4 : 0 })); });
  k.ic(ard(yer(0, H, 0), UST), () => {
    if (ad === 'hero' || ad === 'vizyon') dugme(k, L, -W * 0.52, 0, 14, 9.6, { r: 3.2, kirmizi: 2.5, m: M.govde });
    else if (ad === 'ace') dugme(k, L, -W * 0.5, 0, 15, 10, { r: 5, kirmizi: 3.1 }); else if (ad === 'osmo' || ad === 'osmo6') dugme(k, L, -W * 0.52, 0, 12.6, 12.6, { kirmizi: 4.1 });
    else if (ad === 'nano') dugme(k, L, -9, 0, 12, 7.5, { kirmizi: 2.2 }); else if (ad === 'ultra') dugme(k, L, 0, 0, 13, 5, {});
    if (!L && !K.kucuk && ad !== 'yuvar') delikler(k, W * 0.45, 3, 0.02, 4, 1.6);
  });
  if (ad === 'yuvar') k.ic(ard(yer(W, 0, 0), SAG), () => { dugme(k, L, 0, 26, 6.4, 13, { r: 3.2 }); dugme(k, L, 0, 9, 6.4, 9, { r: 3.2 }); });
  if (L) return void son.forEach(f => f());

  // --- yalnız vitrin ---
  const e = [l.x - l.H - 1, l.y - l.H - 1, l.x + l.H + 1, l.y + l.H + 1], E = K.ekran && [K.ekran[0] - K.ekran[2] / 2 - 1, K.ekran[1] - K.ekran[3] / 2 - 1, K.ekran[0] + K.ekran[2] / 2 + 1, K.ekran[1] + K.ekran[3] / 2 + 1], A = [K.ad[0] - K.ad[2] / 2 - 2.2, K.ad[1] - K.ad[3] / 2 - 1.9, K.ad[0] + K.ad[2] / 2 + 2.2, K.ad[1] + K.ad[3] / 2 + 1.9], q = K.r * 0.3; if (K.parmak) { A[1] = -H; A[3] = A[1] + 17; } // adın çevresi düzdür, kısa çubuk artığı kalmaz
  for (const a of K.nerv || []) k.nervur(M.govde, a, z - 0.02, K.dik ? { dik: true, adim: ad === 'ace' ? 1.7 : 2.05, en: ad === 'ace' ? 0.95 : 1.25, boy: 0.85, engel: [e, E, A].filter(Boolean) } : { dik: false, adim: ad === 'yuvar' ? 2.3 : 1.5, en: ad === 'yuvar' ? 1.4 : 0.85, boy: ad === 'yuvar' ? 0.7 : 0.55, engel: [e, E, A, [-W - 1, H - q - 3, W + 1, H + 1], [-W - 1, -H - 1, W + 1, -H + q + 1]].filter(Boolean) });
  if (ad === 'yuvar') k.ic(ARKA, () => { });
  // mikrofon yarıkları
  if (ad === 'hero' || ad === 'vizyon') delikler(k, l.x + 4, l.y - l.H - 2.4, z + 0.01, 5, 1.7, 0.5); else if (ad === 'mini' || ad === 'ultra' || ad === 'nano') delikler(k, ad === 'ultra' ? -12 : ad === 'nano' ? -10 : -8.4, ad === 'ultra' ? -15.4 : ad === 'nano' ? 10.4 : -7, z + 0.01, ad === 'mini' ? 0 : 3, 1.5, 0.4);
  // yanlar: menüsü olan yanda düğme ve ad, öbüründe conta çizgili kapak ve mandalı
  k.ic(ard(yer(W, 0, 0), SAG), () => {
    if (K.kucuk || ad === 'yuvar') return; const uvS = oku('sag', d, h); k.kutu(M.yan, 0, 0, 0, d - K.pah * 2 - 2, h - K.r * 2, 0.5, { r: 2.2, b: 0.2, k: 4, arka: false, uv: uvS });
    if (K.parmak) dugme(k, 0, 0, H - K.r - 6.5, 8.2, 8.2, { m: M.govde }); else { dugme(k, 0, 0, H - K.r - 6, 7.4, 11, { r: 3.4 }); k.kutu(M.siyah, 0, -H + K.r + 4.4, 0.2, 9, 1.1, 0.7, { r: 0.5, b: 0.1, arka: false }); }
    vida(k, d / 2 - K.pah - 2.6, -H + K.r + 2, 0.24); vida(k, -d / 2 + K.pah + 2.6, -H + K.r + 2, 0.24);
  });
  k.ic(ard(yer(-W, 0, 0), SOL), () => {
    if (ad === 'yuvar') { k.kutu(M.govde, 0, -18, 0.1, 15, 50, 0.9, { r: 3, b: 0.3, k: 4, arka: false }); k.kutu(M.vurgu, 0, 3.6, 0.7, 6, 2.4, 0.5, { r: 1.1, b: 0.15, arka: false }); return; } if (K.kucuk) return;
    k.kat(M.siyah, [[d / 2 - K.pah - 0.7, H - K.r + 1.3, 2.7, -0.1], [d / 2 - K.pah - 0.7, H - K.r + 1.3, 2.7, 0.1]], { k: 4, kapak: M.siyah + 1 }); k.kutu(M.yan, 0, 0, 0.25, d - K.pah * 2 - 2, h - K.r * 2 + 2, 0.7, { r: 2.3, b: 0.25, k: 4, arka: false, uv: oku('sol', d, h) });
    k.kutu(K.parmak ? M.govde : M.vurgu, 0, -H + K.r + 4.5, 0.9, 9.5, 4, 0.9, { r: 1.6, b: 0.3, k: 3, arka: false }); for (const i of [-1, 0, 1]) k.kutu(M.siyah, 0, -H + K.r + 4.5 + i * 1.1, 1.33, 6, 0.35, 0.08, { r: 0.1, b: 0, k: 0 });
  });
  k.ic(ard(yer(0, 0, z), yer(0, 0, 0)), () => { if (K.kucuk) return; });
  son.forEach(f => f());
}
