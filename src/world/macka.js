import { lerp, noise2, rng, smooth } from '../core/math.js';
import { createMasonry, YOL } from './town-masonry.js';
import { exportTransfers } from './town.js';
import { linear } from './tint.js';
import { keep } from './pismis.js';
import { ALT, AXIS, FOOT_Z, KENAR, MACKA_ROADS, MACKA_TRANSFERS, PARTS, STREET, UST, bankY, edges, mackaPlan, surfY } from './macka-plan.js';
/**
 * Maçka merdiveni: kızıl tuğla basamaklar, iki yanında eğimli bordür, solda çimen, sağda çit ve taflanlar, çıplak çınarlar, tepede soluk apartmanlar.
 * Ölçüler macka-plan.js'ten gelir. Her parça hem çizilir (batch) hem çarpışır (ground).
 */
export const plan = mackaPlan;
const TUGLA = 'tugla', PI = Math.PI, HEP = 'hep';
/** Tuğla dokusunun üstüne binen tonlar (doğrusal çarpan): basılan yüz, eskimiş koyu burun, gölgede kalan alın, bordür. */
const YUZ = [1.16, 1.12, 1.08], BURUN = [0.5, 0.42, 0.42], DIP = [0.13, 0.1, 0.1], ALIN = [0.5, 0.33, 0.31], YOSUN = [0.7, 0.95, 0.52], BORDUR = [0.98, 0.86, 0.8];
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), mul = (a, k) => a.map(v => v * k);

/** hot: pişmiş dünya (pismis.js); verilirse geometri ve oyun verisi hazırdır. */
export function build(ctx, hot = null) {
  if (hot) return hot['veri-macka']; const { batch, ground, kit } = ctx, M = createMasonry(ctx), R = rng(4801);
  const quad = (a, b, c, d, uv, tones) => batch.quad(a, b, c, d, TUGLA, '#fff', uv, false, tones);
  /** Yatay ya da z boyunca eğimli tuğla zemin. Kenarlara doğru yosun, ortada ayak ve teker izi açar; renk köşelere yazılır. */
  function pave(x0, x1, z0, z1, ya, yb, step = 2, off = 0.004) {
    const nz = Math.max(1, Math.round((z1 - z0) / step)), W = x1 - x0, xs = [0, 0.45, 1.3, W / 2 - 1.4, W / 2 + 1.4, W - 1.3, W - 0.45, W].filter((v, i, l) => !i || v > l[i - 1] + 0.05), at = (u, z) => { const e = Math.min(u, W - u), n = noise2((x0 + u) * 0.55 + 7, z * 0.55), m = noise2((x0 + u) * 0.17 + 31, z * 0.17); return mul(mix(YUZ, YOSUN, 0.75 * (1 - smooth(0, 1.2, e)) * (0.35 + n) + 0.3 * smooth(0.6, 0.85, m)), 0.86 + n * 0.24); };
    for (let j = 0; j < nz; j++) { const a = lerp(z0, z1, j / nz), b = lerp(z0, z1, (j + 1) / nz), h = z => lerp(ya, yb, (z - z0) / (z1 - z0)) + off; for (let i = 1; i < xs.length; i++) { const p = xs[i - 1], q = xs[i]; quad([x0 + p, h(b), b], [x0 + q, h(b), b], [x0 + q, h(a), a], [x0 + p, h(a), a], [b, x0 + p, b, x0 + q, a, x0 + q, a, x0 + p], [...at(p, b), ...at(q, b), ...at(q, a), ...at(p, a)]); } }
  }
  /** Bir kol: her basamakta yatık parke, dik tuğladan aşınmış burun, içeride duran koyu alın. Dipte ve köşelerde yosun. */
  function flight(p) {
    const x0 = p.x - p.w / 2, x1 = p.x + p.w / 2, W = p.w, B = 0.095, xs = [0, 0.4, 1.6, W - 1.6, W - 0.4, W]; batch.band = HEP;
    for (let j = 0; j < p.steps; j++) {
      const y = p.yTop - j * p.rise, za = p.z0 + j * p.run, zb = za + p.run, lo = y - p.rise, k = 0.94 + R() * 0.12;
      for (let i = 1; i < xs.length; i++) {
        const a = x0 + xs[i - 1], b = x0 + xs[i], t = u => { const e = Math.min(u, W - u), n = noise2((x0 + u) * 0.8, zb * 1.7); return [e < 0.1 ? 0.75 : e < 0.5 ? 0.35 * n + 0.1 : 0, 0.9 + n * 0.18]; }, [ma, ka] = t(xs[i - 1]), [mb, kb] = t(xs[i]), c = (T, m, q) => mul(mix(T, YOSUN, m), q * k), F = (h0, z0, h1, z1, u0, u1, T0, T1, d = 0) => quad([a, h0, z0], [b, h0, z0], [b, h1, z1], [a, h1, z1], [u0, a + d, u0, b + d, u1, b + d, u1, a + d], [...c(T0, ma, ka), ...c(T0, mb, kb), ...c(T1, mb, kb), ...c(T1, ma, ka)]);
        F(y, zb - B, y, za - 0.02, zb - B, za - 0.02, YUZ, mul(YUZ, 0.7)); // basılan yüz, dibi alnın gölgesinde
        F(y - 0.016, zb + 0.022, y + 0.004, zb - B, 0.095, 0.005, BURUN, mul(YUZ, 0.8), j * 0.31); // burun: dik tuğla sırası, ucu yuvarlak
        F(y - 0.055, zb + 0.016, y - 0.016, zb + 0.022, 0.05, 0.09, DIP, BURUN, j * 0.31);
        F(lo - 0.002, zb, y - 0.055, zb, 0, p.rise - 0.05, ALIN, DIP, j * 0.17);
      }
    }
    batch.band = null; ground.addStairs({ x: p.x, z: p.z, w: p.w + 0.1, d: p.len, y0: p.yBot - 1.2, yLow: p.yBot, yHigh: p.yTop, steps: p.steps, yaw: PI, mat: 'stone', tag: YOL });
  }
  /** Eğimli bordür: yüksekliği iki uçta. */
  const kerb = (x, z0, z1, ya, yb, low) => M.slopedWall({ x, z: (z0 + z1) / 2, yaw: 0, w: KENAR, d: z1 - z0, y0: low, ya, yb, mat: TUGLA, color: '#e8dcd6', cap: false });
  const slab = (x0, x1, z0, z1, ya, yb) => { const o = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, y0: Math.min(ya, yb) - 1.2, yaw: 0, mat: 'stone', tag: YOL }; if (Math.abs(ya - yb) < 1e-4) ground.addBox({ ...o, y1: ya }); else ground.addProfile({ ...o, ys: [ya, yb] }); pave(x0, x1, z0, z1, ya, yb); };

  for (const p of PARTS) {
    const [a, b] = p.e, x0 = a + KENAR, x1 = b - KENAR, foot = p.z1 > 149.5, up = foot ? 0.2 : 0.3; if (p.steps) flight(p); else slab(x0, x1, p.z0, p.z1, p.yTop, p.yBot);
    kerb(b - KENAR / 2, p.z0, p.z1, p.yTop + up, p.yBot + up, p.yBot - 0.9); const son = foot ? 159.5 : p.z1; kerb(a + KENAR / 2, p.z0, son, p.yTop + up, lerp(p.yTop, p.yBot, (son - p.z0) / p.len) + up, p.yBot - 0.9);
  }
  // Merdivenin genişlediği yer: iki yandaki tarhlar üst kolun yan duvarını saklar
  { const p = PARTS.find(q => q.e === ALT), y = p.yTop, h = y + 0.8; for (const [x0, x1] of [[ALT[0], UST[0]], [UST[1], ALT[1]]]) { const o = { x: (x0 + x1) / 2, z: p.z0 - 1.1, w: x1 - x0, d: 2.2, y0: y - 1, y1: h }; ground.addBox({ ...o, mat: 'stone' }); batch.box({ ...o, mat: TUGLA, color: '#e2cfc8', top: 'grass' }); batch.box({ ...o, z: p.z0 - 0.08, w: o.w + 0.06, d: 0.34, y0: h - 0.02, y1: h + 0.1, mat: TUGLA, color: '#f2e2da' }); for (let i = 0; i < (x1 - x0) / 0.8; i++) kit.tree({ kind: 'taflan', x: x0 + 0.5 + i * 0.8, y: h - 0.1, z: p.z0 - 0.75, s: 0.8, seed: i + x0 }); } }
  // Meydanın sağında bordür boyunca oluk: koyu, nemli, içinde yosun ve yaprak
  batch.band = HEP; for (let z = 143; z < FOOT_Z - 1; z += 3) { const x = ALT[1] - KENAR - 0.72, y = q => surfY(q) + 0.009, e = Math.min(z + 3, FOOT_Z - 0.4), s = (a, b, c, d) => batch.quad([x + a, y(e), e], [x + b, y(e), e], [x + b, y(z), z], [x + a, y(z), z], 'concrete', '#fff', null, false, [...c, ...d, ...d, ...c]); s(0, 0.12, [0.45, 0.4, 0.33], [0.13, 0.11, 0.08]); s(0.12, 0.38, [0.13, 0.11, 0.08], [0.17, 0.15, 0.09]); s(0.38, 0.5, [0.17, 0.15, 0.09], [0.42, 0.42, 0.28]); } batch.band = null;
  MACKA_TRANSFERS.forEach(({ at: [x, z], y, kicker: q }, i) => kit.kicker({ x, y, z: z - q.d / 2, w: q.w, d: q.d, h: q.h, yaw: 0, curve: 0.5, seed: 60 + i }));
  streets(); green();
  const at = (x, z, top = 40) => ground.height(x, z, top), transfers = exportTransfers(ground, MACKA_TRANSFERS), spot = (x, z, yaw) => ({ x, y: at(x, z, STREET.y + 1), z, yaw });
  const gate = (z, w = 6) => ({ x: AXIS, y: at(AXIS, z, surfY(z) + 1.6), z, yaw: 0, w });
  return keep('veri-macka', {
    transfers, places: { macka: { ...spot(AXIS, 61, 0), name: 'Maçka' } }, shuttleStops: [{ id: 'macka', name: 'Maçka', ...spot(AXIS + 6, 61, -PI / 2) }],
    races: [{ id: 'macka', name: 'Maçka', desc: 'Three, one, three, all in one line', points: [gate(68.6), gate(82), gate(109), gate(127), gate(152), gate(168, 7)], times: { gold: 11, silver: 13, bronze: 17 } }],
    scoreZones: [], deliveries: [], zones: [{ name: 'Maçka', x: AXIS, z: 84, r: 34 }, { name: 'Maçka', x: AXIS, z: 140, r: 38 }], walkPaths: [], carPaths: [],
    simit: [[AXIS, 92.4, 2.1], [AXIS, 136.6, 2.1], [AXIS - 3.1, 97, 1], [176, 150, 0.9]].map(([x, z, up]) => ({ x, y: at(x, z) + up, z })),
  });

  // ------------------------------------------------------------------------------------------ yukarıdaki sokak
  function streets() {
    for (const { pts, w, mat } of MACKA_ROADS) for (let s = 0; s < pts.length - 1; s += 6) M.ribbon(pts, s, Math.min(s + 6, pts.length - 1), w, mat);
    const S = STREET, walk = (x0, x1, z0, z1) => { for (let x = x0; x < x1; x += 8) { const b = Math.min(x + 8, x1), y = S.y + 0.03; batch.quad([x, y, z1], [b, y, z1], [b, y, z0], [x, y, z0], 'slab', '#cfcbc0'); batch.quad([x, y - 0.12, z1], [b, y - 0.12, z1], [b, y, z1], [x, y, z1], 'marble', '#c9c4b8'); batch.quad([b, y - 0.12, z0], [x, y - 0.12, z0], [x, y, z0], [b, y, z0], 'marble', '#c9c4b8'); } };
    walk(S.x0, S.x1, 55, 57); walk(S.x0, UST[0], 63.8, S.z1); walk(UST[1], S.x1, 63.8, S.z1); pave(UST[0], UST[1], 63.7, S.z1, S.y, S.y, 2, 0.03); // merdivenin başında kaldırım kesilir, tuğla yola kadar gelir
    // Apartmanlar: beş altı kat, soluk krem ve gri, yarısının önü yuvarlak çıkmalı
    const T = [['#e4ded0', '#b9b4a8'], ['#d5d3cb', '#a9aaa6'], ['#ece6d8', '#c2bbab'], ['#cfcabd', '#a8a397'], ['#e8e5dd', '#b4b6b2'], ['#dcd4c4', '#b3a997']]; let x = 150, i = 0;
    for (const [w, floors] of [[13, 5], [12.4, 6], [14.6, 5], [12.8, 6], [13.6, 5], [12.6, 5]]) {
      const [wall, trim] = T[i], round = i % 2 === 0 || i === 3, cx = x + w / 2; kit.house({ x: cx, z: 49.6, w, d: 10.4, y: S.y, floors, roof: 'flat', yaw: 0, seed: 610 + i * 7, wall: 'plaster', color: wall, tone: { wall, shut: '#8d9390', door: '#4a3a30', trim, base: '#a39d90' }, foundation: 1.5, balcony: !round, cumba: false, plain: ['back'], props: true });
      if (round) for (const s of i === 2 || i === 3 ? [-1, 1] : [1]) bay(cx + s * (w / 2 - 2.6), 54.8, S.y + 3.1, floors - 1, wall, trim, i); x += w + 0.4; i++;
    }
    for (const lx of [158, 178, 200, 221]) kit.lamp({ x: lx, y: S.y, z: 64.4, yaw: PI });
    for (const [cx, k, q] of [[160.6, 'hatch', 1], [168, 'sahin', 1], [209, 'hatch', 1], [216.4, 'kamyonet', 1]]) kit.car({ x: cx, y: S.y, z: 58.1, yaw: q * PI / 2, kind: k, seed: cx | 0 });
    kit.streetSign({ x: UST[0] - 1, y: S.y, z: 65, yaw: PI, text: 'Maçka', w: 1.3 }); kit.streetSign({ x: ALT[0] - 1, y: bankY(ALT[0] - 1, 151, 0), z: 151, yaw: 0, text: 'Maçka', w: 1.3 });
  }
  /** Yarım yuvarlak çıkma: her katta düz sıva korkuluk, üstünde şerit pencere, ince kat silmesi. */
  function bay(x, z, y, floors, wall, trim, seed) {
    const r = 1.9, n = 8, P = (k, q) => { const a = PI * (k / n); return [x - Math.cos(a) * q, z - 0.1 + Math.sin(a) * q * 0.78]; }, ring = (y0, y1, q, mat, c, f = null) => { for (let k = 0; k < n; k++) { const [ax, az] = P(k, q), [bx, bz] = P(k + 1, q); batch.quad([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], mat, f ? f(k) : c, [k * 0.7, y0, k * 0.7 + 0.7, y0, k * 0.7 + 0.7, y1, k * 0.7, y1]); } };
    const lid = (h, q, c, up) => { for (let k = 0; k < n; k++) { const a = P(k, q), b = P(k + 1, q); up ? batch.quad([a[0], h, a[1]], [b[0], h, b[1]], [x, h, z - 0.2], [x, h, z - 0.2], 'plaster', c, [0, 0, 1, 0, 1, 1, 0, 1]) : batch.quad([b[0], h, b[1]], [a[0], h, a[1]], [x, h, z - 0.2], [x, h, z - 0.2], 'plaster', c, [0, 0, 1, 0, 1, 1, 0, 1]); } };
    lid(y - 0.14, r + 0.08, trim, false); for (let f = 0; f < floors; f++) { const b = y + f * 3; ring(b - 0.14, b + 0.1, r + 0.08, 'marble', trim); ring(b + 0.1, b + 0.95, r, 'plaster', wall); ring(b + 0.95, b + 1.02, r + 0.05, 'marble', '#f1eee6'); ring(b + 1.02, b + 2.4, r - 0.07, 'paint', '', k => ['#3c4a52', '#55666e', '#46545b', '#6d7d83'][(k * 3 + f * 5 + seed) % 4]); ring(b + 2.4, b + 2.86, r, 'plaster', wall); for (let k = 0; k <= n; k++) { const [ax, az] = P(k, r - 0.02); batch.box({ x: ax, z: az, w: 0.09, d: 0.09, y0: b + 1.02, y1: b + 2.4, mat: 'paint', color: '#eeece4', top: false }); } }
    ring(y + floors * 3 - 0.14, y + floors * 3 + 0.12, r + 0.1, 'marble', trim); lid(y + floors * 3 + 0.12, r + 0.1, trim, true); ground.addBox({ x, z: z + 0.6, w: 3.2, d: 1.6, y0: y - 0.14, y1: y + floors * 3, mat: 'stone' });
  }

  // ------------------------------------------------------------------------------------------ yeşil
  function g0(x, z) { return ground.terrainY(x, z); }
  function green() {
    const g = (x, z) => ground.terrainY(x, z), tree = (kind, x, z, s = 1, o = {}) => kit.tree({ kind, x, y: g(x, z) - 0.05, z, s, seed: Math.round(x * 7 + z * 3), ...o });
    // Sağ: bordürün hemen ardında budanmış çit, onun ardında kenardan sarkan büyük parlak taflanlar
    for (let z = 70; z < 172; z += 1.75) { const b = edges(z)[1], hi = z > 139 || (z > 92 && z < 128); tree('cit', b + 0.75, z, hi ? 1.25 : 1.05, { yaw: PI / 2 + R.range(-0.06, 0.06) }); if (hi && R.chance(0.75)) tree('cit', b + 2, z + 0.8, 1.6, { yaw: PI / 2 + R.range(-0.3, 0.3) }); }
    for (const [x, z, s] of [[200.6, 130.5, 3.3], [199.8, 137.4, 3.6], [202.6, 134.2, 4], [202, 143, 2.6], [201.6, 151, 2.4], [203, 159, 2.8], [196.8, 122, 2.7], [198, 114.5, 3], [197, 105, 2.6], [198.4, 97, 3], [197, 88.5, 2.4], [198, 79, 2.6], [202, 167, 2.5], [204.5, 147, 3.2], [203.5, 126.5, 3.4]]) tree('taflan', x, z, s);
    // Sol: açık çimen, bordür dibinde tek tük yuvarlak çalı, sarı çiçekli katırtırnağı
    for (const [x, z, s] of [[181.4, 131.2, 1.3], [180.2, 128.4, 1.8], [182.4, 125.4, 1.3], [182.4, 117, 1.6], [181, 103, 2.1], [182.6, 95.5, 1.5], [181.4, 84, 1.9], [182.8, 74, 1.5]]) tree('taflan', x, z, s);
    for (const [x, z, s] of [[178.6, 123.5, 2.1], [177.2, 121.4, 1.8], [170.4, 101, 1.9], [178.4, 88, 1.6], [168, 141, 1.8], [205, 139.6, 1.5]]) tree('katir', x, z, s);
    for (const [x, z, s] of [[178.4, 137.5, 1.25], [181.8, 121.6, 1.3], [174.6, 128, 1.1], [170.6, 146, 1.2], [177, 109, 1.2], [180.6, 90.2, 1.15], [174, 79, 1.2], [201, 145.6, 1.35], [199, 118.4, 1.2], [200.4, 102, 1.25], [199, 84, 1.15], [205.4, 156, 1.2], [173, 160, 1.15], [206, 131, 1.2]]) tree('ciplak', x, z, s);
    // Vadinin sırtı: koyu kozalaklılar ve çalı, ötesini saklar
    for (let z = 72; z < 174; z += 5.2) for (const e of [-1, 1]) { const q = edges(z), x = (e < 0 ? q[0] - R.range(18, 25) : q[1] + R.range(12, 19)), z1 = z + R.range(-1.6, 1.6); tree(R.chance(0.6) ? 'pine' : 'cypress', x, z1, R.range(1.15, 1.6)); if (R.chance(0.6)) tree('taflan', x - e * R.range(2, 4), z1 + 2, R.range(2, 3)); if (R.chance(0.7)) tree('pine', x + e * R.range(5, 8), z1 + 2.4, R.range(1.2, 1.7)); }
    for (let x = 151; x < 231; x += 1.8) if (x < UST[0] - 2 || x > UST[1] + 1) kit.tree({ kind: 'cit', x, y: STREET.y - 0.05, z: 66.5, s: 1.05, yaw: R.range(-0.05, 0.05), seed: x | 0 });
    // Yaprak, ot öbeği, bank, çöp kutusu, lamba
    const lawn = (x, z) => ({ x, y: g(x, z), z });
    kit.container({ kind: 'cop', ...lawn(178.4, 141.4), yaw: 0.4, color: '#1f4a37' }); kit.container({ kind: 'cop', ...lawn(180.4, 141.9), yaw: 0.2, color: '#2a5a42' }); for (const [x, z] of [[176.4, 147.6], [180.6, 113.4]]) kit.bin(lawn(x, z));
    for (const [x, z, yaw] of [[179.8, 146.8, PI / 2], [180.6, 109.4, PI / 2], [180.8, 155.6, PI / 2]]) kit.bench({ ...lawn(x, z), yaw });
    for (const [x, z, yaw] of [[181, 149.4, PI / 2], [181.8, 119.6, PI / 2], [182.2, 100.4, PI / 2], [199.4, 162, -PI / 2]]) kit.lamp({ ...lawn(x, z), yaw });
    lawns(); leaves();
  }
  /** Kışın yeşil kalan bakımlı çim: arazinin üstünde ince örtü; vadinin sırtına doğru kendi otuna karışır. */
  function lawns() {
    for (const e of [-1, 1]) for (let j = 0; j < 7; j++) {
      const P = [], U = [], C = [], I = [], z0 = 68 + j * 14, nz = 7, nx = 8; for (let r = 0; r <= nz; r++) for (let c = 0; c <= nx; c++) { const z = z0 + r * 2, q = edges(Math.min(z, FOOT_Z - 0.1)), x = (e < 0 ? q[0] - c * 2 : q[1] + c * 2), n = noise2(x * 0.13, z * 0.13), k = smooth(5, 8, c) * 0.4; P.push(x, g0(x, z) + 0.035, z); U.push(x, z); C.push(...mul(mix([0.78, 1.12, 0.6], [1, 1, 0.9], k), 0.82 + n * 0.4)); if (r && c) { const a = (r - 1) * (nx + 1) + c - 1, b = a + 1, d = a + nx + 1, f = d + 1; e < 0 ? I.push(a, b, d, b, f, d) : I.push(a, d, b, b, d, f); } }
      batch.surface(P, I, U, 'grass', '#fff', C); ground.addCover(P, I);
    }
  }
  /** Tek tek düşmüş sarı yapraklar ve derzden çıkan ot: tuğlanın üstünde birer küçük yüz. Alt tarafta seyrek, köşelerde sık. */
  function leaves() {
    const leaf = linear('#d9b64a'), dry = linear('#a9743a'), ot = linear('#6f8f3c');
    for (let i = 0; i < 420; i++) {
      const z = i < 230 ? R.range(143, FOOT_Z - 0.5) : R.range(68, 143), [a, b] = edges(z), side = R.chance(0.5), u = R.chance(0.55) ? R.range(0.6, 1.6) : R.range(0.6, (b - a) / 2), x = side ? a + KENAR + u - 0.5 : b - KENAR - u + 0.5, p = PARTS.find(q => z >= q.z0 && z < q.z1); if (!p) continue; const y = p.steps ? p.yTop - Math.floor((z - p.z0) / p.run) * p.rise : surfY(z);
      if (i % 5 === 4) { const h = R.range(0.05, 0.13), t = mul(ot, R.range(0.8, 1.25)), e = side ? a + KENAR + 0.05 : b - KENAR - 0.05; for (let k = 0; k < 4; k++) { const s = R.range(0, PI), c = Math.cos(s) * 0.07, d = Math.sin(s) * 0.07, ox = (R() - 0.3) * 0.18 * (side ? 1 : -1), oz = R() * 0.24; for (const q of [1, -1]) batch.quad([e + ox - c * q, y, z + oz - d * q], [e + ox + c * q, y, z + oz + d * q], [e + ox + c * q * 1.5 + 0.02, y + h, z + oz + d * q * 1.4], [e + ox - c * q * 0.6, y + h * 0.8, z + oz - d * q * 0.6], 'paint', '#fff', [0, 0, 1, 0, 1, 1, 0, 1], false, [...mul(t, 0.55), ...mul(t, 0.55), ...t, ...t]); } continue; }
      const s = R.range(0.035, 0.065), w = R() * 6.3, c = Math.cos(w) * s, d = Math.sin(w) * s, h = y + 0.012, t = mul(R.chance(0.65) ? leaf : dry, R.range(0.7, 1.1)); batch.quad([x - c, h, z + d], [x + d, h + 0.012, z + c], [x + c, h, z - d], [x - d * 0.8, h + 0.008, z - c * 0.8], 'paint', '#fff', [0, 0, 1, 0, 1, 1, 0, 1], false, [...t, ...t, ...t, ...t]);
    }
  }
}
