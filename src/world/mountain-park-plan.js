import { clamp, lerp, smooth, noise2 } from '../core/math.js';
import { Path } from './mountain-path.js';
import { Trail } from './mountain-trail.js';
import { GATES, baseHeight } from './layout.js';
/** Eski sarı taş ocağı: ölçüler ve hatlar. Ocak çukuru x 160..226, z -88..-8; doğusunda üç atlayış sırası. */
export const PIT = { x0: 160, x1: 226, z0: -88, z1: -8 };
export const pitY = z => 35.4 - (z + 88) * 0.018;
const jit = (a, b) => Math.round((noise2(Math.floor(a / 6) * 3.7 + 11, b) - 0.5) * 2.4) * 2;
/** Ocak çukuru basamakları. Düğümler 2 m; dik yüzleri mountain-field kaya kutularıyla örter. */
export function parkLevel(x, z, y) {
  const f = pitY(z);
  // Doğu sınırına ocak artığı tepesi (parkın arkasını kapatır)
  if (x > 284) { const w = x + (noise2(z * 0.045 + 3, 8.1) - 0.5) * 10; y += smooth(287, 299, w) * smooth(314, 302, x) * smooth(-124, -96, z) * smooth(44, 8, z) * (1 + 3.4 * noise2(x * 0.05 + 60, z * 0.035)); }
  const north = PIT.z0 + jit(x, 3.1), east = PIT.x1 + jit(z, 7.7), west = PIT.x0 + (z < -56 ? jit(z, 5.3) * 0.5 : 0), south = PIT.z1;
  const dx = Math.max(west - x, x - east), dz = north - z, out = Math.max(dx, dz);
  if (z > south) { if (out > 0 || z > 30) return y; return lerp(f, y, smooth(south, south + 26, z)); }
  if (x < west && z > -56 && z < -32) return lerp(f, y, smooth(0, 12, west - x)); // girişten iniş
  if (out <= 0) return f; if (y <= f + 0.8) return lerp(f, y, smooth(0, 10, out));
  const benches = Math.max(1, Math.round((y - f) / 3.6)), k = Math.floor(out / 4) + 1; return k >= benches ? y : f + (y - f) * k / benches;
}
const nat = (x, z) => parkLevel(x, z, baseHeight(x, z));
const row = (x, z0, z1) => new Path([[x, z0], [x, z1]]);
/** Bağlantı ve çevre yolu: kapıdan kuzey sırtına tırmanır, sıraların başına gider. */
const access = new Trail(new Path([[135, -45], [149, -45, 6], [152, -64, 20], [153, -92, 12], [172, -108, 20], [212, -116, 30], [290, -116]]), { id: 'parkYol', w: 4.2, gMin: -0.135, gMax: 0.03, y0: GATES.parkRoad.y, y1: 50, blur: 16, round: 8, berm: 0.1, noWide: true, crown: 0.02, step: 1.6, natural: (x, z) => baseHeight(x, z), wfn: s => lerp(7, 4.2, smooth(8, 30, s)) });
const intoPit = new Trail(new Path([[149, -45], [172, -46]]), { id: 'parkGiris', w: 5, gMin: 0, gMax: 0.2, y0: access.base(14), y1: pitY(-46), blur: 4, round: 4, berm: 0, noWide: true, step: 1.6, natural: nat });
/** Dönüş yolu: sıraların bitiminden çukura geri tırmanış. */
const back = new Trail(new Path([[288, 34], [236, 36, 12], [176, 26, 12], [166, 6, 14], [172, -14]]), { id: 'parkDonus', w: 3.6, gMin: -0.13, gMax: 0.03, y0: 26.2, y1: pitY(-14), blur: 12, round: 8, berm: 0.1, noWide: true, crown: 0.02, step: 1.6, natural: nat });
const S0 = -112, S1 = 33;
const rowSpec = { gMin: 0.03, gMax: 0.24, y0: 50, y1: 26.3, blur: 14, round: 6, natural: baseHeight, noWide: true };
/** Büyük sıranın kalkış kulesi. */
export const TOWER = { x: 244, z: -114, y: 52.6 };
const buyuk = new Trail(row(244, S0, S1), { ...rowSpec, id: 'buyuk', w: 3.8, stepA: 3.2, y0: TOWER.y, gMax: 0.34, decks: [{ s: 0, len: 10, w: 3, clear: 0.25, rail: true }], jumps: [
  { key: 'devTable', leg: 0, t: 26, type: 'table', v: 9.8, deg: 15, step: 1.8, lz: 12, R: 16 }, { key: 'devGap', leg: 0, t: 56, type: 'gap', v: 10.6, deg: 14, step: 1.4, lz: 13, R: 16 }, { key: 'devGap2', leg: 0, t: 89, type: 'gap', v: 11.6, deg: 14, step: 1.3, lz: 13, R: 16 }, { key: 'parkHip', leg: 0, t: 120, type: 'table', v: 11.3, deg: 12, step: 1.4, lz: 11, R: 10, wl: 6 }] });
const orta = new Trail(row(257, S0, S1), { ...rowSpec, id: 'orta', w: 3.2, stepA: 2.6, jumps: [20, 45, 71, 98, 123].map((t, i) => ({ leg: 0, t, type: i === 3 ? 'gap' : 'table', v: [8.5, 8.9, 9.8, 10.2, 10.1][i], deg: 13, lz: 10, R: 14, step: 1.5 })) });
/** Quarry Slalom: iki hat yan yana, dönüşleri ve kotları bire bir aynı (arkadaşla omuz omuza). İkincisi IKIZ m doğudadır. */
const IKIZ = 5.4, slalom = (id, dx) => new Trail(new Path([[270, S0], [270, -92, 14], [282, -76, 10], [270, -56, 10], [283, -36, 10], [270, -14, 10], [277, 4, 14], [276, S1]].map(([x, z, r]) => [x + dx, z, r])), { ...rowSpec, id, w: 2.8, noWide: false, berm: 0.9, stepA: 1.6, natural: (x, z) => baseHeight(x - dx, z), jumps: [{ leg: 6, t: 12, type: 'table', v: 9, deg: 11, lz: 8, R: 10 }], rollers: [{ leg: 0, t: 12, h: 0.35, len: 3.5 }, { leg: 2, t: 6, h: 0.35, len: 3.5 }, { leg: 3, t: 6, h: 0.35, len: 3.5 }, { leg: 4, t: 7, h: 0.35, len: 3.5 }] });
const kucuk = slalom('kucuk', 0), kucuk2 = slalom('kucuk2', IKIZ);
/** Ahşap droplar: kuzey sırtından çukura. Dudak-iniş farkı 1, 2, 3.5 m. */
const LIPZ = -74, dropLine = (x, H, knuckle, id) => { const T = new Trail(row(x, -109, -52), {
  id, w: 2.6, gMin: 0, gMax: 0.6, y0: access.base(access.index?.nearest(x, -110, {})?.s ?? 0) + 0.1, y1: pitY(-52), blur: 1, round: 2, noWide: true, natural: () => 0,
  pins: [{ s: -96 + 109, y: 44 }, { s: LIPZ + 109 - 8, y: pitY(LIPZ) + knuckle + H }, { s: LIPZ + 109 + 0.4, y: pitY(LIPZ) + knuckle + H }, { s: LIPZ + 109 + 0.9, y: pitY(LIPZ) }],
  jumps: [{ key: id, s: LIPZ + 109, type: 'drop', v: H > 3 ? 10 : 10.8, deg: -1, H, La: 3, run: 4, w: 2.6, wl: 3.6 }], decks: [{ jump: 0, before: 15, w: 2.4, clear: 0.5, rail: true }] }); return T; };
const drops = [dropLine(184, 1, 3.2, 'dropKucuk'), dropLine(191, 2, 2.6, 'dropOrta'), dropLine(198, 3.5, 1.9, 'dropBuyuk')];
/** Tek büyük gösteri rampası. */
const mega = new Trail(row(216, -108, -14), { id: 'mega', w: 4.4, gMin: 0, gMax: 0.62, y0: 48.8, y1: pitY(-14), blur: 1, round: 7, noWide: true, natural: () => 0,
  pins: [{ s: 4, y: 48.6 }, { s: 30, y: pitY(-78) + 0.1 }], jumps: [{ key: 'mega', s: 46, type: 'gap', safe: 0.88, v: 11.8, deg: 28, La: 8.5, run: 0.6, w: 4, wl: 7, land: 27, reach: 0 }], decks: [{ s: 2, len: 27, w: 3.4, clear: 0.3, rail: true }, { jump: 0, w: 4, clear: 0.2 }] });
/** Konteyner transferine inen ahşap yol; ucu üst üste iki konteynerin damıyla aynı kottadır. */
export const KONT = { x: 207, z: -88.12, top: pitY(-82) + 5.18 };
const kont = new Trail(row(KONT.x, -109, KONT.z), { id: 'kontYol', w: 2.6, gMin: 0, gMax: 0.62, y0: access.base(access.index?.nearest(KONT.x, -110, {})?.s ?? 0) + 0.1, y1: KONT.top + 0.03, blur: 1.6, round: 2, noWide: true, natural: () => 0,
  pins: [{ s: 6.5, y: 47.4 }, { s: 16.6, y: KONT.top + 0.95 }], decks: [{ s: 9, len: 109 + KONT.z - 9, w: 2.4, clear: 0.5, rail: true }] });
/** Pump track: kapalı döngü. */
const PC = { x: 175, z: -28 }, pump = new Trail(new Path([[PC.x - 13, PC.z - 10, 7], [PC.x - 2, PC.z - 10, 7], [PC.x + 4, PC.z - 4, 7], [PC.x + 13, PC.z - 4, 6], [PC.x + 13, PC.z + 9, 6.4], [PC.x - 13, PC.z + 9, 7]], { closed: true }), { id: 'pump', w: 2.3, gMin: -1, gMax: 1, blur: 3, round: 2, berm: 0.9, y0: pitY(PC.z) + 0.35, y1: pitY(PC.z) + 0.35, natural: () => pitY(PC.z) + 0.35, noWide: false, step: 0.7 });
{ const R = pump.spec.rollers = []; for (const l of pump.path.legs) { const n = Math.floor(l.len / 3.4); for (let i = 0; i < n; i++) R.push({ s: l.s0 + (i + 0.5) * l.len / n, h: 0.5, len: l.len / n / 2 }); } }
/** Dik duvar berm: konteyner ve drop çıkışını geri döndürür, wallride gibi yüksekten alınır. */
const duvar = new Trail(new Path([[207, -47], [207, -11, 8], [191, -11, 8], [191, -42]]), { id: 'duvar', w: 4.4, gMin: -0.1, gMax: 0.1, y0: pitY(-47) + 0.05, y1: pitY(-42) + 0.05, blur: 2, round: 3, berm: 1.45, natural: (x, z) => pitY(z) + 0.05, step: 0.8 });
export const PARK = { duvar, access, intoPit, back, buyuk, orta, kucuk, kucuk2, dropKucuk: drops[0], dropOrta: drops[1], dropBuyuk: drops[2], mega, kontYol: kont, pump };
