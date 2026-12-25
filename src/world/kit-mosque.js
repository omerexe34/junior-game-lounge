/**
 * Mahalle camisi: tek kubbeli taş harim, kiremit sundurmalı son cemaat yeri, sağ köşede tek şerefeli minare. Kasabanın uzaktan seçilen
 * dik çizgisi budur. Ön yüzü +z; minare +x yanında. 10,5 x 12 m yer ister (z: -4,3 ... +7,8), tepesi tabandan 22,4 m yukarıdadır.
 * S: Sculpt (yerel eksen, y=0 taban), K: yerel çarpışma yardımcıları (kit.js local()).
 */
const TAS = '#ffffff', SOVE = '#dcc49a', KURSUN = '#9fb0ba', KIREC = '#fbf7ee', KIREMIT = '#f6e3d6', CAM = '#4d6670', ALTIN = '#c99a35', DEMIR = '#1f2427';

/** Yuvarlak kemerli pencere; w yarı en, h düz bölümün boyu. Duvar z=0'da, söve öne taşar. bars: demir parmaklık. */
function pencere(S, x, y, w, h, bars) {
  const n = bars ? 5 : 4, P = [[w, y]]; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n; P.push([Math.cos(a) * w, y + h + Math.sin(a) * w]); } P.push([-w, y]);
  S.at(x, 0, 0).use('fx').brush(CAM, { gloss: 0.9, glow: 0.8 }).poly(P, 0.012); S.use('plaster').brush(SOVE); const e = 1 + 0.17 / w, g = ([a, b]) => [a * e, b > y + h ? y + h + (b - y - h) * e : b, 0.07];
  for (let i = 0; i < P.length - 1; i++) S.quad([...P[i], 0.07], g(P[i]), g(P[i + 1]), [...P[i + 1], 0.07], null, i % 2 ? 0.95 : 1.05);
  S.box(-w - 0.24, w + 0.24, y - 0.14, y, 0, 0.16, 'kblr'); if (bars) { S.use('fx').brush(DEMIR); for (const q of [-w / 3, w / 3]) S.rect(q - 0.02, q + 0.02, y, y + h + w * 0.9, 0.04); S.rect(-w, w, y + h * 0.5 - 0.02, y + h * 0.5 + 0.02, 0.045); } S.at();
}

export function mosque(S, K, { name = 'Çınaraltı Camii', year = '1893' } = {}) {
  const a = 4.2, H = 5.3; S.at().use('stoneWall').brush(TAS).grad(0.82, 1).box(-a, a, -1, H, -a, a, 'tb'); K.solid(0, 0, 2 * a, 2 * a, -1, H, 'stone');
  S.use('plaster').brush(SOVE).grad(); S.box(-a - 0.14, a + 0.14, H, H + 0.2, -a - 0.14, a + 0.14); S.use('stoneWall').brush(TAS).box(-a + 0.35, a - 0.35, H + 0.2, H + 0.85, -a + 0.35, a - 0.35, 'b'); K.solid(0, 0, 2 * a - 0.7, 2 * a - 0.7, H, H + 0.85, 'stone');
  for (const x of [-1, 1]) for (const z of [-1, 1]) { const p = x * (a + 0.02), q = z * (a + 0.02); S.use('plaster').brush(SOVE).box(Math.min(p, p - x * 0.5), Math.max(p, p - x * 0.5), -0.2, H, Math.min(q, q - z * 0.5), Math.max(q, q - z * 0.5), 'tb'); }
  // Kasnak ve kubbe
  S.at(0, H + 0.85, 0, Math.PI / 8).use('plaster').brush(KIREC).lathe([[3.62, 0], [3.62, 1.05]], 8, { flat: true }).brush(SOVE).lathe([[3.62, 1.05], [3.84, 1.12], [3.5, 1.28]], 8, { flat: true }); S.at(0, H + 2.1, 0).brush(KURSUN); const D = []; for (let i = 0; i <= 4; i++) { const t = i / 4 * Math.PI / 2; D.push([3.55 * Math.cos(t), 3.05 * Math.sin(t)]); } S.lathe(D, 14);
  for (let i = 0; i < 8; i++) S.within(0, 0, 0, i * Math.PI / 4, () => { S.at(0, 0, 3.345).use('fx').brush(CAM, { gloss: 0.9, glow: 0.8 }).rect(-0.24, 0.24, H + 1.06, H + 1.72, 0.015); });
  K.pole(0, 0, 3.6, H + 0.85, H + 2.1, 0, 'stone'); K.pole(0, 0, 2.6, H + 2.1, H + 4.4, 0, 'metal'); alem(S, 0, H + 5.1, 0, 1);
  // Yan ve arka yüzler: altta demirli, üstte küçük pencereler
  for (const [yaw, n] of [[Math.PI / 2, 2], [-Math.PI / 2, 2], [Math.PI, 2], [0, 2]]) S.within(Math.sin(yaw) * a, 0, Math.cos(yaw) * a, yaw, () => { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 4.2; pencere(S, x, 1.1, 0.46, 1.15, true); if (yaw) pencere(S, x, 3.75, 0.3, 0.5, false); } });
  // Son cemaat yeri: dört sütun, kemer yerine düz kiriş, kiremit sundurma
  const z1 = a + 2.8; S.at().use('plaster').brush(SOVE).grad(0.9, 1).box(-a, a, -0.5, 0.3, a, z1 + 0.25, 'kb'); K.solid(0, a + 1.5, 2 * a, 3.1, -0.5, 0.3, 'stone'); S.grad(); S.box(-1.4, 1.4, -0.5, 0.15, z1 + 0.25, z1 + 0.62, 'kb'); K.solid(0, z1 + 0.43, 2.8, 0.38, -0.5, 0.15, 'stone');
  for (const x of [-3.85, -1.35, 1.35, 3.85]) { S.at(x, 0, z1).brush('#f2ead8').lathe([[0.25, 0.3], [0.17, 0.5], [0.15, 2.75], [0.28, 3.12]], 8); K.pole(x, z1, 0.18, 0.3, 3.1); }
  S.at().brush(SOVE).box(-a, a, 3.12, 3.42, z1 - 0.18, z1 + 0.18); const e = a + 0.3, y0 = 3.36, y1 = 4.35, q = z1 + 0.5, l = Math.hypot(q - a, y1 - y0); S.use('roofTile').brush(KIREMIT).quad([-e, y0, q], [e, y0, q], [e, y1, a], [-e, y1, a], [-e, 0, e, 0, e, l, -e, l]); S.use('plaster').brush(KIREC).quad([-e, y1 - 0.12, a], [e, y1 - 0.12, a], [e, y0 - 0.12, q], [-e, y0 - 0.12, q], null, 0.75); S.brush(SOVE).quad([-e, y0 - 0.12, q], [e, y0 - 0.12, q], [e, y0, q], [-e, y0, q]); for (const s of [1, -1]) { const A = [s * e, y0 - 0.12, q], B = [s * e, y1 - 0.12, a], C = [s * e, y1, a], G = [s * e, y0, q]; s > 0 ? S.quad(A, B, C, G) : S.quad(B, A, G, C); }
  K.profile(0, (a + q) / 2, 2 * e, q - a, y0 - 0.12, [y1, y0], 'tile');
  // Kapı ve kitabe
  S.at(0, 0, a).use('plaster').brush('#efe6d2').box(-1, -0.68, 0.3, 2.95, 0, 0.16, 'kb').box(0.68, 1, 0.3, 2.95, 0, 0.16, 'kb').box(-1, 1, 2.6, 3.0, 0, 0.18, 'k'); S.use('fx').brush('#6b4327', { gloss: 0.3 }).grad(0.8, 1).box(-0.68, 0.68, 0.3, 2.6, 0, 0.06, 'k').grad(); S.brush('#573419'); S.box(-0.02, 0.02, 0.3, 2.6, 0.06, 0.09, 'k'); for (const x of [-0.34, 0.34]) for (const [b, t] of [[0.5, 1.3], [1.45, 2.4]]) S.box(x - 0.22, x + 0.22, b, t, 0.06, 0.085, 'k'); S.at();
  K.sign({ matrix: S.frame(0, 3.2, a + 0.03), w: 1.5, h: 0.52, style: 'plaque', text: name, sub: year, depth: 0.02 });
  // Minare: kare kaide, pabuç, gövde, şerefe, külah
  const mx = a + 0.95, mz = a - 1.3; S.at(mx, 0, mz).use('stoneWall').brush(TAS).grad(0.82, 1).box(-0.95, 0.95, -1, 4.9, -0.95, 0.95, 'tb'); S.use('plaster').brush(SOVE).grad().box(-1.03, 1.03, 4.9, 5.05, -1.03, 1.03); K.solid(mx, mz, 1.9, 1.9, -1, 5.05, 'stone'); K.pole(mx, mz, 0.72, 5.05, 18, 0, 'stone');
  S.use('stoneWall').brush(TAS).lathe([[1.0, 5.05], [0.68, 6.3]], 8, { flat: true, a0: Math.PI / 8, a1: Math.PI * 2 + Math.PI / 8 }); S.use('plaster').brush(SOVE).lathe([[0.74, 6.3], [0.66, 6.5]], 10).brush(KIREC).grad(0.94, 1).lathe([[0.64, 6.5], [0.58, 15.2]], 10).grad();
  S.brush(SOVE).lathe([[0.6, 15.1], [0.8, 15.5], [1.06, 15.8], [1.08, 16]], 10); S.brush('#efe6d2').lathe([[1.06, 16], [1.08, 16.94], [0.96, 16.94], [0.96, 16.02], [0.5, 16.02]], 10); S.brush(KIREC).lathe([[0.5, 16], [0.48, 18.35]], 10).brush(SOVE).lathe([[0.5, 18.3], [0.7, 18.56]], 10); S.brush(KURSUN).lathe([[0.7, 18.56], [0.44, 19.5], [0, 21.7]], 10);
  for (const w of [0.4, 2.5, 4.6]) S.within(mx, 0, mz, w, () => S.at().use('fx').brush(CAM, { gloss: 0.9, glow: 0.8 }).rect(-0.08, 0.08, 8.6 + w * 1.5, 9.3 + w * 1.5, 0.66 - w * 0.012)); S.within(mx, 0, mz, 0, () => S.at().use('fx').brush('#5a3a22').rect(-0.24, 0.24, 16.04, 17.6, 0.505)); alem(S, mx, 21.55, mz, 0.7);
  return { top: 22.4 };
}
/** Tepe süsü: iki küre üstünde hilal. */
function alem(S, x, y, z, k) {
  S.at(x, y, z, 0, 0, 0, k).use('fx').brush(ALTIN, { gloss: 0.95 }).lathe([[0.1, -0.1], [0.04, 0.12], [0.13, 0.26], [0.04, 0.42], [0.03, 0.62]], 6); const P = [], n = 7; for (let i = 0; i <= n; i++) { const t = -2.5 + 5 * i / n; P.push([Math.sin(t) * 0.22, 0.85 - Math.cos(t) * 0.22, 0]); } S.tube(P, P.map((_, i) => 0.012 + 0.034 * Math.sin(i / n * Math.PI)), 4, false); S.at();
}
