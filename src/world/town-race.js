import { rng } from '../core/math.js';
import { LEVEL, STAIRS, layoutStair, roadDist } from './town-plan.js';
import { FINALE } from './town-data.js';
import { GOREVLI, LEANS, LOOKS, POSES, SEATED, STANDING } from './crowd-looks.js';
import { baslangicKusagi, bitisKusagi } from './reklam-plan.js';
/**
 * Kasabanın yarışı, SCALARA DOWNHILL: Skygate'te başlangıç takı, limanda bitiş, arada hattın iki yanında şerit, pano, balya, bayrak ve seyirci.
 * Yarış günü süsü sokağın kendi eşyasından önce konur ve yerini ayırtır (take); parkurun içine, transferin uçuş ve iniş yerine hiçbir şey girmez, her kavşakta karşıya geçilecek boşluk kalır.
 * Şerit, direk ve bayrak çarpışmasızdır, değince yatar; bariyer, balya, minder ve tribün katıdır.
 */
/** Yarışın mahalle mahalle boyası [gövde, şerit, dudak], terasa göre (rıhtım 0 ... Skygate 10): rampalar, bariyerler ve flamalar aynı çiftten boyanır. */
export const BOYA = [
  ['#173a6b', '#ffb21c', '#ffb21c'], ['#e8701c', '#f6efe0', '#f6efe0'], ['#d9477a', '#f6efe0', '#f6efe0'], ['#8a2637', '#f2dfb8', '#ffae24'], ['#6b7a2c', '#f2dfb8', '#ffae24'], ['#d8392b', '#f6efe0', '#f6efe0'],
  ['#12898a', '#ffb52e', '#ffae24'], ['#c5402f', '#ffae24', '#ffae24'], ['#e0a526', '#23407f', '#f6efe0'], ['#23407f', '#f6efe0', '#ffae24'], ['#1747a6', '#f6efe0', '#f6efe0'],
];
/**
 * Kavşakların düzeni. Merdiven: [ayak batı, ayak doğu, baş batı, baş doğu]; ayak sokağın üst yanı, baş alt yanı. Harf harf okunur:
 *   s5 şerit ve arkasında beş kişi, k3 şeritsiz üç kişi, h:AD merdivene kılavuz olan panolu bariyer, y:AD yelken bayrak, m:AD markalı minder, b balya yığını, f fotoğrafçı
 */
const DUZEN = {
  c10: ['s5 m:ROX', 'b y:DR', '', 'm:KNOTT'], c9: ['f b', 's6 m:RAVINE', 'h:DR', 'y:ROX k2'], c8: ['s5 y:SCALARA', 'm:MAGMA', 'b', 'h:SANTA_LUZ k3'], c7: ['y:TRAX b', 's6', 'h:RAVINE', 'm:KUBIK'],
  c6: ['', 's6 y:KNOTT', 'y:DR k3', 'h:MAXIMA'], c5: ['m:STRAM f', 's6 y:MAGMA', 'h:ROX', 'b k2'], c4: ['s5 b', 'm:SHIMADA', 'b k3', 'y:SANTA_LUZ h:DR'], c3: ['s6 y:KUBIK', 'm:99%', 'h:KNOTT', 'k3 m:ROX'],
  c2: ['b f', 's6 y:99%', 'y:SCALARA k3', 'h:TRAX'], c1: ['', '', '', 'y:ROX'],
  z10a: ['s4 m:DR', '', '', ''], z8b: ['', 's4 y:TRAX', '', 'b'], z6a: ['s4 b', '', 'm:KUBIK', ''], z4b: ['', 's3 y:MAGMA', '', ''], z2a: ['s4 y:RAVINE', '', '', 'm:99%'], z1b: ['', 's3 b', '', ''],
  o9: ['s3', 'b', 'k3', 'm:DR'], o7: ['b', 's4 y:ROX', '', 'k3'], o5: ['s4', 'm:MAXIMA', 'k3', ''], o3: ['y:KNOTT', 's4', 'm:KUBIK', 'k2'], o1: ['', 'y:DR', '', 's3'],
  e9: ['s3 b', '', '', 'm:TRAX'], e8: ['', 's3', 'y:ROX', ''], e6: ['b', 's4', '', ''], e4: ['s3 y:RAVINE', '', '', 'b'], e2: ['', 's4 m:KNOTT', '', ''],
};
const PI = Math.PI;

/** Yarışın eşyasını koyar. Dönen: bezler (game/race-cloth.js çizer) ve seyirci {x, y, z, yaw, s: boy, tip: POSES sırası, i: kit.showFan sayısı} (life-fans.js canlandırır). H: { near, take, free } sokak eşyasının yer defteri (town-decor.js). */
export function race({ ground, kit, quality }, { near, take, free }, houses = []) {
  const R = rng(2109), bezler = [], seyirci = [], hit = {}, few = quality?.level === 'low' ? 0.6 : 1;
  const put = (t, o) => bezler.push({ t, ...o }), y0 = (x, z, Y) => ground.height(x, z, Y + 1.4);
  /** Ayakta durulur mu: zemini Y kotunda, katı cismin ve yolun dışında. */
  const dur = (x, z, Y, r = 0.3) => Math.abs(y0(x, z, Y) - Y) < 0.14 && roadDist(x, z) > 0.7 && (ground.collide(x, z, r, Y + 0.25, Y + 1.5, hit), !hit.hit);
  /** Dükkânın önü mü: vitrin ile müşterinin duracağı yer kapanmaz. */
  const vitrin = (x, z, Y, r) => houses.some(h => { if (!h.shop || Math.abs(h.y - Y) > 1.5) return false; const s = Math.sin(h.yaw), yan = Math.abs(s) > 0.5, dx = x - h.x, dz = z - h.z, on = dx * s + dz * Math.cos(h.yaw) - (yan ? h.w : h.d) / 2; return on > -0.3 && on < 2.7 + r && Math.abs(yan ? dz : dx) < (yan ? h.d : h.w) * 0.4 + r; });
  /** Yakınında aynı görünümden (LOOKS) kimse olmayan biri seçilir: ikizler yan yana durmaz, canlı kadro (life-fans.js) her görünümden bir kişiyle bütün öbeği canlandırır. on: şeridin dibinde, yaslanabilir. */
  const sec = (x, z, list, on) => { let best = list[0], top = -1; for (const q of list) { if (LEANS(POSES[q][1]) && !on) continue; const l = LOOKS[POSES[q][0]]; let d = 34; for (const p of seyirci) { const u = LOOKS[POSES[p.tip][0]]; if (u.body === l.body) d = Math.min(d, Math.hypot(p.x - x, p.z - z) * (u === l ? 1 : 2.2)); } d += R.range(0, 7) + (LEANS(POSES[q][1]) ? 9 : 0); if (d > top) { top = d; best = q; } } return best; };
  const kisi = (x, z, Y, look, o = {}) => { let tip = sec(x, z, o.list || STANDING, o.on); if (!o.list && !o.on && seyirci.length % 11 === 5) tip = GOREVLI[(seyirci.length / 11 | 0) % GOREVLI.length]; /* on bir kişiden biri görevlidir */ const yaw = Math.atan2(look[0] - x, look[1] - z) + R.range(-0.3, 0.3), s = R.range(0.95, 1.05), y = o.y ?? y0(x, z, Y); seyirci.push({ x, y, z, yaw, s, tip, i: kit.fan({ x, y, z, yaw, s, tip }) }); };
  /** x0..x1, z0..z1 içinde n kişi, ikişer üçer yan yana: önce (px) kenarına yakın sıra dolar. Kimse kimsenin içinde durmaz. */
  const kume = (n, x0, x1, z0, z1, Y, look, px = null, o = {}) => {
    const P = []; n = Math.round(n * few);
    for (let i = 0; i < n * 18 && P.length < n; i++) {
      const q = R() ** (px === null ? 1 : 1.9), dost = P.length && R.chance(0.6) ? R.pick(P) : null, a = R.range(0, PI * 2), d = R.range(0.6, 0.78), x = dost ? dost[0] + Math.sin(a) * d : px === null ? R.range(x0, x1) : px === x0 ? x0 + (x1 - x0) * q : x1 - (x1 - x0) * q, z = dost ? dost[1] + Math.cos(a) * d : R.range(z0, z1);
      if (x < x0 || x > x1 || z < z0 || z > z1 || P.some(p => Math.hypot(p[0] - x, p[1] - z) < 0.58) || near(x, z, 0.2) || !dur(x, z, Y) || (!o.hat && !free(x, z, 0.3, { lane: 0.5 }))) continue; P.push([x, z]); kisi(x, z, Y, look, { ...o, on: px !== null && Math.abs(x - px) < 0.35 });
    } for (const p of P) take(p[0], p[1], 0.35); return P.length;
  };
  /** Direkler ve aralarında yarış şeridi. */
  const serit = (P, Y, c, h = 0.98) => { for (let i = 0; i < P.length; i++) { const [x, z] = P[i], y = y0(x, z, Y); put('direk', { at: [x, y, z], h: h + 0.12, color: i % 2 ? '#e8402c' : '#f3ebda', far: 70 }); take(x, z, 0.15); if (!i) continue; const [px, pz] = P[i - 1], L = Math.hypot(x - px, z - pz), u = R.int(0, 2) / 4; put('bez', { c, a: [px, y0(px, pz, Y) + h, pz], b: [x, y + h, z], h: 0.17, sag: 0.09 + L * 0.02, wind: 0.05, bend: 1, ns: 4, nt: 1, u: [u, u + L / 8], far: 90 }); } };
  /** Panolu çelik bariyer; ön yüzü yaw'a bakar. */
  const bariyer = (x, z, Y, yaw, ad) => { const y = y0(x, z, Y), c = Math.cos(yaw), s = Math.sin(yaw), P = (a, b) => [x + a * c + b * s, y + 1.0, z - a * s + b * c]; kit.barrier({ x, y, z, yaw }); take(x, z, 1.1); put('bez', { c: 'pano:' + ad, a: P(-1.1, 0.045), b: P(1.1, 0.045), h: 0.82, wind: 0.02, ns: 2, nt: 1, far: 120 }); };
  const yelken = (x, z, Y, ad, h = 3.5) => { put('yelken', { at: [x, y0(x, z, Y), z], yaw: PI + R.range(-0.5, 0.5), c: 'yelken:' + ad, h, far: 170 }); take(x, z, 0.3); };
  /** Balya yığını: yan yana iki, üstte bir. */
  const balya = (x, z, Y, yaw) => { const y = y0(x, z, Y), c = Math.cos(yaw), s = Math.sin(yaw); for (const [a, b, q] of [[-0.52, 0, 0.04], [0.52, 0.03, -0.05], [-0.1, 0, 0.12]]) kit.hay({ x: x + a * c + b * s, y: y + (a === -0.1 ? 0.455 : 0), z: z - a * s + b * c, yaw: yaw + q }); take(x, z, 0.9); };
  /** Markalı minder: önünde ve arkasında pano. */
  const minder = (x, z, Y, yaw, ad, k) => { const y = y0(x, z, Y), c = Math.cos(yaw), s = Math.sin(yaw); kit.foam({ x, y, z, yaw, color: BOYA[k][0] }); take(x, z, 0.75); put('bez', { c: 'pano:' + ad, a: [x - 0.72 * c + 0.3 * s, y + 0.86, z + 0.72 * s + 0.3 * c], b: [x + 0.72 * c + 0.3 * s, y + 0.86, z - 0.72 * s + 0.3 * c], h: 0.54, wind: 0, lean: 0.012, far: 100 }); };

  tepe(); for (const id in DUZEN) { const s = STAIRS.find(q => q.id === id); if (s) kavsak(s, DUZEN[id]); } liman();
  return { bezler, seyirci };

  /** Bir merdivenin dört köşesi. */
  function kavsak(s, D) {
    layoutStair(s); const b = s.bottom, orta = s.x;
    D.forEach((satir, i) => {
      if (!satir) return; const bas = i > 1, e = i % 2 ? 1 : -1, d = bas ? -1 : 1, Y = bas ? s.y : s.yb, Z = bas ? s.z : b.z, k = LEVEL.findIndex(v => Math.abs(v - Y) < 0.4), X = (bas ? orta : b.x) + e * (s.w / 2 + 0.75), kk = Math.max(0, k), look = bas ? [orta, Z - 9] : [b.x, Z - 6]; // herkes yukarıya, gelene bakar
      let dis = 0; // köşedeki eşya merdivenden dışarı doğru sıralanır
      const yer = r => { for (let t = 0; t < 10; t++) { const x = X + e * (dis + r), z = Z + d * (r + 0.1 + (t % 3) * 0.35); if (free(x, z, r * 0.8, { lane: 0.1 }) && dur(x, z, Y, r) && !vitrin(x, z, Y, r)) { dis += 2 * r + 0.15; return [x, z]; } dis += 0.25; } return null; };
      for (const oge of satir.split(' ')) {
        const ad = oge.slice(2).replace('_', ' '), n = +oge.slice(1);
        if (oge[0] === 's') { const x = X + e * 0.05, L = 3.5; if (!dur(x, Z + 0.4, Y, 0.1)) continue; serit([0.35, 0.35 + L / 2, 0.35 + L].map(q => [x, Z + d * q]), Y, k % 2 ? 'serit1' : 'serit2'); kume(n, Math.min(x + e * 0.4, x + e * 4.4), Math.max(x + e * 0.4, x + e * 4.4), Z - 0.6, Z + L, Y, look, x + e * 0.4); }
        else if (oge[0] === 'k') kume(n, Math.min(X + e * dis, X + e * (dis + 3.4)), Math.max(X + e * dis, X + e * (dis + 3.4)), Math.min(Z + d * 0.6, Z + d * 2.6), Math.max(Z + d * 0.6, Z + d * 2.6), Y, look);
        else if (oge[0] === 'h') { const x = X + e * 0.82, z = Z + d * 1.05; if (free(x, z, 0.55, { lane: 0 }) && dur(x, z, Y, 0.55) && !vitrin(x, z, Y, 0.55)) { bariyer(x, z, Y, PI + e * PI / 4, ad); dis = Math.max(dis, 1.9); } }
        else { const p = yer(oge[0] === 'y' ? 0.25 : oge[0] === 'f' ? 0.45 : 0.8); if (!p) continue; const bak = Math.atan2(look[0] - p[0], look[1] - p[1]); oge[0] === 'y' ? yelken(p[0], p[1], Y, ad) : oge[0] === 'm' ? minder(p[0], p[1], Y, PI - e * 0.35, ad, kk) : oge[0] === 'b' ? balya(p[0], p[1], Y, e * R.range(0.1, 0.5)) : (kit.photographer({ x: p[0], y: y0(p[0], p[1], Y), z: p[1], yaw: bak }), take(p[0], p[1], 0.5)); }
      }
    });
  }

  /** Skygate: merdivenin tam ağzında başlangıç takı; koridorun iki yanında bariyerler, batıda kalabalık ve takım çadırları. Doğusu garaja, kafeye ve şehir turuna açıktır. */
  function tepe() {
    const s = STAIRS.find(q => q.id === 'skygate'), Y = s.y, z = s.z - 0.75, top = 3.45; const g = kit.startGate({ x: 0, y: Y, z, yaw: 0, w: 8.8, top }), [hw, hy, hh] = g.header, look = [0, z - 1]; for (const e of [1, -1]) take(e * 4.9, z, 1);
    put('bez', { c: 'tak', a: [hw, Y + hy, z - 0.27], b: [-hw, Y + hy, z - 0.27], h: hh, ns: 4, nt: 1, wind: 0.025 }); put('bez', { c: 'tak', a: [-hw, Y + hy, z + 0.27], b: [hw, Y + hy, z + 0.27], h: hh, ns: 4, nt: 1, wind: 0.025 }); put('bez', baslangicKusagi([0, Y + top + 0.02, z - 0.27]));
    for (const [e, c] of [[1, '#ffb21c'], [-1, '#e8402c']]) put('kurdele', { at: [e * 4.9, Y + g.pole, z], yaw: PI / 2 + 0.35, l: 3.8, w: 0.5, color: c });
    ['ROX', 'KNOTT', 'DR'].forEach((ad, i) => bariyer(-5.75, z - 1.9 - i * 2.36, Y, PI / 2, ad)); bariyer(5.75, z - 1.9, Y, -PI / 2, 'SANTA LUZ');
    yelken(-6.9, z + 0.35, Y, 'SCALARA', 4.2); yelken(6.9, z + 0.35, Y, 'SCALARA', 4.2);
    kume(9, -10.4, -6.2, z - 8.2, z - 1, Y, look, -6.2, { hat: true }); kume(4, 6.2, 8.6, z - 3.2, z - 0.8, Y, look, 6.2, { hat: true });
    [['#1747a6', 'ROX', -9.4, -112.2, 1.2], ['#e8402c', 'DR', -9.2, -116.4, 1.75]].forEach(([c, ad, x, tz, a]) => { kit.tent({ x, y: y0(x, tz, Y), z: tz, yaw: a, color: c }); take(x, tz, 2.2); yelken(x + 2.3, tz + 1.9, Y, ad); }); kume(3, -7.4, -5.6, -115.4, -111, Y, [-9.3, -113.5], null, { hat: true });
    kit.photographer({ x: -5.3, y: y0(-5.3, s.bottom.z + 1.1, s.yb), z: s.bottom.z + 1.1, yaw: PI - 0.75 }); take(-5.3, s.bottom.z + 1.1, 0.5);
  }

  /** Liman: Büyük Merdiven'in karşısında tribün ve kürsü, ortada şişme takın altından deniz rampasına çıkan düzlük. Seyirci merdivenden inene bakar. */
  function liman() {
    const Y = LEVEL[0], z = FINALE.z - FINALE.d - 0.35, look = [0, 150], T = { x: 13.6, z: 166.4 }; kit.finishArch({ x: 0, y: Y, z, yaw: 0, color: '#e8402c' }); for (const e of [1, -1]) take(e * 5.2, z, 0.9);
    put('bez', { c: 'finish', a: [2.9, Y + 6.62, z - 0.57], b: [-2.9, Y + 6.62, z - 0.57], h: 1.15, ns: 3, nt: 1, wind: 0.02 }); put('bez', { c: 'finish', a: [-2.9, Y + 6.62, z + 0.57], b: [2.9, Y + 6.62, z + 0.57], h: 1.15, ns: 3, nt: 1, wind: 0.02 });
    put('bez', bitisKusagi([0, Y + 5.42, z]));
    [['KNOTT', 'SHIMADA'], ['MAGMA', 'RAVINE']].forEach((M, i) => { const e = i ? 1 : -1; M.forEach((ad, j) => bariyer(e * 6.1, z - 1.3 - j * 2.36, Y, -e * PI / 2, ad)); kume(5, Math.min(e * 6.6, e * 9), Math.max(e * 6.6, e * 9), z - 5, z + 0.4, Y, [0, 160], e * 6.6, { hat: true }); });
    const t = kit.grandstand({ x: T.x, y: Y, z: T.z, yaw: PI, l: 9.2, colors: BOYA[0] }), [bz, bh, bl] = t.back; take(T.x, T.z + 1.2, 2.4); take(T.x - 3, T.z + 1.2, 2.2); take(T.x + 3, T.z + 1.2, 2.2);
    put('bez', { c: 'tak', a: [T.x - bl / 2, Y + bh, T.z - bz + 0.02], b: [T.x + bl / 2, Y + bh, T.z - bz + 0.02], h: bl / 8, ns: 3, nt: 1, wind: 0.02 }); // arkası denize bakar: iskeleden ve kayıktan okunur
    for (const [a, b, c] of t.seats) { if (R.chance(1 - 0.72 * few)) continue; const k = Math.round((a + 4.15) / 0.66); if (k > 1 && k < 5 || k === 9 || k === 10) { R.chance(0.66); continue; } /* iki aralık boş durur: oyuncu orada oturur, önünde ve arkasında kimse olmaz (game/oturma.js) */ const x = T.x - a, zz = T.z - c, otur = R.chance(0.66); kisi(x, zz + (otur ? 0.12 : 0), Y, look, { list: otur ? SEATED : STANDING, y: Y + b }); }
    const K = { x: -13.2, z: 166.8 }; kit.podium({ x: K.x, y: Y, z: K.z, yaw: PI, colors: BOYA[0] }); take(K.x, K.z, 2); for (const e of [-1, 0, 1]) put('direk', { at: [K.x + e * 2.6, Y, K.z + 1], h: 2.75, r: 0.04, bend: 0 }); put('bez', { c: 'tak', a: [K.x + 2.6, Y + 2.7, K.z + 1], b: [K.x - 2.6, Y + 2.7, K.z + 1], h: 0.65, ns: 3, wind: 0.02 });
    ['ROX', 'DR', 'KNOTT', 'SANTA LUZ', 'MAGMA', 'TRAX'].forEach((ad, i) => { const x = K.x + 2.6 - (i % 3 + 0.5) * 5.2 / 3, y = Y + 2.05 - (i > 2 ? 0.66 : 0); put('bez', { c: 'pano:' + ad, a: [x + 0.85, y, K.z + 1], b: [x - 0.85, y, K.z + 1], h: 0.64, wind: 0.02, ns: 1, nt: 1 }); });
    kume(7, K.x - 3.4, K.x + 3.6, K.z - 4.4, K.z - 2.2, Y, [K.x, K.z], null, { hat: true }); [['#ffb21c', -20.4, 165.4], ['#1747a6', -20.6, 169.6]].forEach(([c, x, tz]) => { kit.tent({ x, y: Y, z: tz, yaw: PI / 2 + 0.06, color: c }); take(x, tz, 2.2); });
    [['ROX', -8.2, 163.4], ['KNOTT', -17.4, 163.6], ['SANTA LUZ', 7.8, 165.4], ['DR', 19.6, 165.6], ['SCALARA', -7.2, 174.2], ['SCALARA', 7.2, 174.2]].forEach(([ad, x, zz]) => yelken(x, zz, Y, ad, 4));
    kit.photographer({ x: -4.7, y: Y, z: z - 2.6, yaw: PI - 0.5 }); take(-4.7, z - 2.6, 0.5); balya(5.6, z - 1.35, Y, PI / 2); balya(-5.6, z + 1.25, Y, 0.2);
  }
}
