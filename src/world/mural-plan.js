import { ATLAS, YER } from './mural-atlas.js';
import { PIERS, murals, planHouses } from './town-houses.js';
import { LEVEL, LINES, STAIRS, cliffs, layoutStair } from './town-plan.js';
import { TRANSFERS } from './town-data.js';
/**
 * Sokak sanatı şenliğinin yer planı: hangi resim hangi duvarda. Duvarlar sayılmaz, ölçülür: sürücülerin hatlar boyunca gerçekten gördüğü duvar kazanır, resim de duvarın görünen parçasına oturur.
 * Bir büyük resim şehirde yalnız bir kez vardır; yer tarif ederken adıyla söylenir. Çizen: town-murals.js.
 * Duvar: o dışarıdan bakınca sol alt köşe, r sağa, t yukarı, n dışarı; w, h metre; (u0, v0) duvar dokusunun o köşedeki yeri (town-masonry.js ve kit-house.js ile aynı kural), kat dokunun katmanı.
 */

/**
 * Resimlerin huyu. uzar: iki yana kendi kenar rengiyle en çok bu kadar sürer, kirp: yanlardan en çok bu kadarı kesilir (ikisi de resmin enine oranla). renk: yan yana gelmemesi gereken aile. sev: yakıştığı kademeler.
 * yon: resimdeki gidiş yönü (1 sağa); merdiven kenarındaki duvarda sürücüyle aynı yöne, aşağıya bakacak biçimde aynalanır, 0 ise (yazı) hiç aynalanmaz. serbest: zemini yok, duvarın kendi rengi üstünde durur. karo: yan yana yinelenir. deger: iyi duvarda önceliği (1 yazılmaz). koyu: gölgede kararır, güneş alan duvar ister.
 */
const HUY = {
  dalga: { deger: 1.3, uzar: 0.1, kirp: 0.05, renk: 'sari', sev: [0, 4], yon: 1 }, balina: { koyu: 1, uzar: 0.1, renk: 'gece', sev: [0, 5], yon: -1 }, kedi: { deger: 1.15, uzar: 0.16, kirp: 0.02, renk: 'yesil', sev: [3, 8], yon: -1 }, ahtapot: { deger: 1.1, uzar: 0.14, renk: 'yesil', sev: [0, 3], yon: 1 },
  eller: { kirp: 0.16, renk: 'sicak', sev: [4, 9], yon: 1 }, bitki: { koyu: 1, kirp: 0.16, renk: 'orman', sev: [6, 10], yon: 1 }, dagel: { uzar: 0.16, kirp: 0.03, renk: 'sari', sev: [6, 10], yon: 1 }, gunes: { deger: 1.2, uzar: 0.1, kirp: 0.02, renk: 'mavi', sev: [3, 7], yon: -1 },
  kuslar: { serbest: true, renk: 'acik', sev: [5, 10], yon: 1 }, limon: { uzar: 0.14, renk: 'mavi', sev: [5, 10], yon: 1 }, migfer: { uzar: 0.1, kirp: 0.02, renk: 'sicak', sev: [1, 6], yon: -1 }, ride: { uzar: 0.08, renk: 'pembe', sev: [2, 7], yon: 0 },
  up: { uzar: 0.08, renk: 'acik', sev: [5, 10], yon: 0 }, fener: { koyu: 1, uzar: 0.16, renk: 'gece', sev: [0, 3], yon: 1 }, balik: { uzar: 0.08, kirp: 0.02, renk: 'sicak', sev: [0, 4], yon: -1 }, ucan: { uzar: 0.1, kirp: 0.03, renk: 'mavi', sev: [4, 9], yon: 1 }, karo: { karo: true, renk: 'karo', sev: [1, 8], yon: 0 },
};
export const BUYUKLER = Object.keys(HUY);
const PAY = 0.3; // resmin tırtıklı dış kenarının eni (m)

// ---------------------------------------------------------------- duvarlar
/** Set duvarlarının önü açık parçaları: ev, merdiven, dolgu ayağı durmayan yerler. Üst silme ile kaide arası boyanır. */
function setler() {
  const out = [], evler = planHouses(); for (const e of cliffs(5)) {
    if (e.yLow < 2) continue; const eksen = e.axis, lo = eksen ? e.z0 : e.x0, hi = eksen ? e.z1 : e.x1, onu = e.nx + e.nz > 0 ? [e.c - 0.2, e.c + 2.6] : [e.c - 2.6, e.c + 0.2], cut = [[hi, hi]];
    const kes = (x, z, w, d, y0, y1) => { if (y0 > e.y - 0.8 || y1 < e.yLow + 0.8) return; const [a, p, b, q] = eksen ? [z, d, x, w] : [x, w, z, d]; if (b + q / 2 > onu[0] && b - q / 2 < onu[1] && a - p / 2 < hi && a + p / 2 > lo) cut.push([a - p / 2 - 0.3, a + p / 2 + 0.3]); };
    for (const s of STAIRS) for (const p of layoutStair(s)) { const c = Math.abs(Math.cos(p.yaw)), k = Math.abs(Math.sin(p.yaw)), w = p.r ? p.r * 2 : p.w + 0.7, l = p.r ? p.r * 2 : p.len; kes(p.x, p.z, c * w + k * l, k * w + c * l, p.yBot ?? p.y, (p.yTop ?? p.y) + 0.5); }
    for (const h of evler) kes(h.x, h.z, h.w, h.d, h.y, h.top ?? h.y + h.floors * 3); for (const p of PIERS) kes(p.x, p.z, p.w, p.d, p.y0, p.y1);
    let p = lo; for (const [a, b] of cut.sort((q, r) => q[0] - r[0])) { if (Math.min(a, hi) - p > 3) out.push(set(e, p + 0.3, Math.min(a, hi) - 0.3)); p = Math.max(p, b); }
  } return out;
}
function set(e, a, b) {
  const y0 = e.yLow + 0.55, sol = e.nz > 0 || e.nx < 0 ? a : b; return { o: [e.axis ? e.c : sol, y0, e.axis ? sol : e.c], r: [e.nz, 0, -e.nx], n: [e.nx, 0, e.nz], w: b - a, h: e.y - 0.75 - y0, u0: e.nx > 0 ? 2 * e.z1 - b : sol, v0: y0, kat: 'stoneWall', k: LEVEL.indexOf(e.yLow) };
}
/** Evlerin resme ayırdığı yüzler. */
const evDuvari = m => ({ o: [m.x - m.nz * m.w / 2, m.y0, m.z + m.nx * m.w / 2], r: [m.nz, 0, -m.nx], n: [m.nx, 0, m.nz], w: m.w, h: m.h, u0: -m.w / 2, v0: m.y0 - m.house.y, kat: m.house.wall, k: m.k, ev: m.house });
export const duvarlar = () => [...murals().map(evDuvari), ...setler()];

// ---------------------------------------------------------------- kim neyi görüyor
/** Duvara bakan gözler: [x, y, z, gidiş x, gidiş z, ağırlık, menzil]. Hatlardan inenler (takip kamerası yolun 2,3 m üstündedir), limanda duranlar ve denizden bakan kartpostal. */
function gozler(ground) {
  const E = []; for (const { pts } of LINES) for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 5)); for (let j = 0; j < n; j++) { const x = a[0] + (b[0] - a[0]) * j / n, z = a[1] + (b[1] - a[1]) * j / n; E.push([x, ground.height(x, z, 400) + 2.3, z, (b[0] - a[0]) / L, (b[1] - a[1]) / L, 1, 60]); } }
  for (const [x, y, z, w] of [[0, 5, 182, 2], [-46, 5, 176, 2], [48, 5, 176, 2], [0, 16, 250, 12], [-60, 14, 236, 12], [60, 14, 236, 12]]) E.push([x, y, z, 0, -1, w, 400]); return E;
}
const GX = 5, GY = 4;
/** Duvarın kareleri ne kadar görünür: göz başına açı payı. Yakın, karşıdan ve önü açık olan çok alır; ekranın dışında kalan almaz. */
function gorunus(s, E, ground, nx = GX, ny = GY) {
  const G = new Float32Array(nx * ny), [ox, oy, oz] = s.o, [rx, , rz] = s.r, [a, , b] = s.n, cx = ox + rx * s.w / 2, cz = oz + rz * s.w / 2, da = s.w * s.h / nx / ny;
  for (const [x, y, z, fx, fz, w, far] of E) {
    if ((x - ox) * a + (z - oz) * b < 0.4 || Math.hypot(cx - x, cz - z) > far + s.w / 2) continue;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const X = s.w * (i + 0.5) / nx, dx = ox + rx * X + a * 0.25 - x, dy = oy + s.h * (j + 0.5) / ny - y, dz = oz + rz * X + b * 0.25 - z, d = Math.hypot(dx, dy, dz), c = -(dx * a + dz * b) / d, f = dx * fx + dz * fz, yan = Math.abs(dz * fx - dx * fz); if (d > far || c < 0.12 || f < 0.5 || yan > f * 1.15) continue;
      const dik = (dy + f * 0.14) / Math.hypot(f, yan); if (dik > 0.55 || dik < -0.6 || ground.ray(x, y, z, dx / d, dy / d, dz / d, d, 0.45) < d - 0.6) continue; G[j * nx + i] += w * c * da / (d * d);
    }
  } return G;
}
/** Duvarın görünen penceresi: payı küçük kenar satırlar ve sütunlar atılır. Resim oraya oturur. */
function pencere(s, G) {
  const top = G.reduce((a, b) => a + b, 0), sat = j => { let n = 0; for (let i = 0; i < GX; i++) n += G[j * GX + i]; return n; }, sut = i => { let n = 0; for (let j = 0; j < GY; j++) n += G[j * GX + i]; return n; }; let j0 = 0, i0 = 0, i1 = GX;
  while (j0 < GY - 1 && sat(j0) < top * 0.09) j0++; while (i0 < GX - 2 && sut(i0) < top * 0.05) i0++; while (i1 > i0 + 2 && sut(i1 - 1) < top * 0.05) i1--;
  const x0 = i0 ? s.w * i0 / GX : 0, y0 = j0 ? s.h * j0 / GY : 0; return { top, x0, w: (i1 < GX ? s.w * i1 / GX : s.w) - x0, y0, h: s.h - y0 };
}

// ---------------------------------------------------------------- büyük resimler
/** Resmin [w x h] penceredeki yeri: { sol, alt, boy, X0, X1, Y0, Y1, kenar } metre. ceza: ne kadar uzadığı, kesildiği, küçüldüğü. */
function yerlestir(ad, w, h) {
  const { uzar = 0, kirp = 0, serbest, karo } = HUY[ad], [, , pw, ph] = YER[ad], A = pw / ph; let boy = h, en = A * h;
  if (karo) { const boy = w > h ? h : w; return { sol: 0, alt: 0, boy, X0: 0, X1: w, Y0: 0, Y1: h, kenar: PAY, ceza: Math.max(w / h, h / w) > 1.5 ? 0.14 : 0.45 }; } // uzun duvarda yan yana, kule gibi duvarda üst üste
  if (serbest) { boy = Math.min(h, w / A); en = boy * A; return { sol: (w - en) / 2, alt: (h - boy) / 2, boy, X0: (w - en) / 2, X1: (w + en) / 2, Y0: (h - boy) / 2, Y1: (h + boy) / 2, kenar: 0, ceza: Math.abs(Math.log(A * h / w)) * 0.8 }; }
  if (en * (1 - 2 * kirp) > w) { boy = w / (A * (1 - 2 * kirp)); en = A * boy; } const X = Math.min(w, en * (1 + uzar)), X0 = (w - X) / 2, alt = (h - boy) * 0.5;
  return { sol: (w - en) / 2, alt, boy, X0, X1: X0 + X, Y0: alt, Y1: alt + boy, kenar: PAY, ceza: Math.max(0, Math.log(w / (en * (1 + uzar)))) * 0.3 + Math.abs(Math.log(Math.min(w, en * 1.02) / en)) + (1 - boy / h) * 0.8 };
}
/** Güneş güneybatıdan gelir: kuzeye ve doğuya bakan duvar günün çoğunda gölgededir. */
export const golgede = s => s.n[2] < -0.5 || s.n[0] > 0.5;
const orta = s => [s.o[0] + s.r[0] * s.w / 2, s.o[2] + s.r[2] * s.w / 2];
/** Merdiven kenarındaki (x'e bakan) duvarda resim aşağıya, denize doğru gider. */
const cevir = (s, yon) => (yon && Math.abs(s.n[0]) > 0.5 ? Math.sign(s.r[2]) !== yon : false);
/** Resim alabilecek duvarlar: görünen penceresi, göründüğü pay (top) ve gücü. */
export function adaylar(ground) {
  const E = gozler(ground), D = duvarlar().map(s => ({ s, ...pencere(s, gorunus(s, E, ground)) })).filter(q => q.top > 0.03 && q.w > 3 && q.h > 2.3 && q.w * q.h > 13);
  for (const q of D) { [q.x, q.z] = orta(q.s); q.yer = {}; q.guc = Math.sqrt(q.top); } return D.sort((a, b) => b.top - a.top);
}
let son = null, zemin = null;
/**
 * Büyük resimlerin planı: çok görünen duvarla oraya oturan resim eşleşir. Önce en iyi ikili seçile seçile dizilir, sonra iki resim yer değiştirince ya da biri boş duvara taşınınca toplam artıyorsa öyle yapılır.
 * Aynı renk ailesinden iki resim birbirini gören yerde durmaz.
 */
export function planMurals(ground) {
  if (son && zemin === ground) return son; const L = [], ara = (p, q) => Math.hypot(p.x - q.x, p.s.o[1] - q.s.o[1], p.z - q.z), D = adaylar(ground);
  const puan = (q, ad, ...yok) => { const H = HUY[ad], k = q.s.k; return q.guc * (H.deger || 1) * (0.8 - (q.yer[ad] ??= yerlestir(ad, q.w, q.h)).ceza - (k < H.sev[0] || k > H.sev[1] ? 0.14 : 0) - (H.koyu && golgede(q.s) ? 0.2 : 0) - (L.some(o => !yok.includes(o) && HUY[o.ad].renk === H.renk && ara(o.q, q) < 45) ? 0.35 : 0)); };
  const bos = (q, ...yok) => L.every(o => yok.includes(o) || ara(o.q, q) > 13), kalan = [...BUYUKLER, 'karo']; // karo bir resim değil örgüdür: biri uzun duvarda, biri kulede
  while (kalan.length) { let en = 0, sec = null; for (const q of D) if (bos(q)) for (const ad of kalan) { const p = puan(q, ad); if (p > en) { en = p; sec = { q, ad }; } } if (!sec) break; L.push(sec); kalan.splice(kalan.indexOf(sec.ad), 1); }
  for (let tur = 0, oldu = true; oldu && tur < 8; tur++) {
    oldu = false; for (const a of L) {
      for (const b of L) if (a !== b) { const once = puan(a.q, a.ad, a) + puan(b.q, b.ad, b), sonra = puan(a.q, b.ad, a, b) + puan(b.q, a.ad, a, b); if (sonra > once + 1e-6) { [a.ad, b.ad] = [b.ad, a.ad]; oldu = true; } }
      for (const q of D) if (q !== a.q && bos(q, a) && puan(q, a.ad, a) > puan(a.q, a.ad, a) + 1e-6) { a.q = q; oldu = true; }
    }
  }
  zemin = ground; return son = L.map(({ ad, q }) => { const y = q.yer[ad], H = HUY[ad]; return { ad, s: q.s, x: q.x, z: q.z, pay: q.top, ayna: cevir(q.s, H.yon), karo: H.karo, yas: 0.4, X0: y.X0 + q.x0, X1: y.X1 + q.x0, sol: y.sol + q.x0, Y0: y.Y0 + q.y0, Y1: y.Y1 + q.y0, alt: y.alt + q.y0, boy: y.boy, kenar: y.kenar }; });
}

// ---------------------------------------------------------------- ikiz merdivenin arasındaki duvar
/** Zipper'ın iki kolu arasında kalan, basamakla inen duvar: geç inen kolun açık yanı. Hat boyunca hep sürücünün yanındadır. Dönen duvar merdivenin eğimiyle yamuktur (r aşağı iner). */
function ikizDuvar(k) {
  const [a, b] = ['a', 'b'].map(q => layoutStair(STAIRS.find(s => s.id === `z${k}${q}`)).filter(p => p.kind === 'flight')), [gec, erken] = a.length > b.length ? [a.at(-1), b[0]] : [b.at(-1), a[0]], m = gec.rise / gec.run, z0 = gec.z - gec.len / 2 + 0.2, z1 = erken.z + erken.len / 2, yon = Math.sign(erken.x - gec.x), x = gec.x + yon * gec.w / 2;
  const ust = z => gec.yTop - (z - gec.z + gec.len / 2) * m, alt = z => erken.yTop - (z - erken.z + erken.len / 2) * m + erken.rise, h = ust(z0) - alt(z0) - 0.1, w = z1 - z0, sol = yon < 0 ? z0 : z1; // denize inen yön -x'e bakan duvarda sağdadır
  return { o: [x, alt(sol) + 0.05, sol], r: [0, yon < 0 ? -m : m, -yon], n: [yon, 0, 0], w, h, u0: 0, v0: 0, kat: 'stoneWall', k, iner: yon < 0 };
}
/** Resme ayrılıp boş kalan ev duvarı: çatıya doğru yükselen kırlangıçlar. [yer (duvarın enine ve boyuna oran), en (m)] */
const KUS = [[0.06, 0.1, 1.3], [0.34, 0.22, 1.7], [0.1, 0.4, 1.15], [0.5, 0.45, 2.1], [0.26, 0.62, 1.4], [0.66, 0.7, 1.6], [0.44, 0.84, 1.1]];
const ayni = (a, b) => a.o.every((v, i) => Math.abs(v - b.o[i]) < 0.1);
function bosluklar(buyuk) { const out = []; for (const s of murals().map(evDuvari)) if (!buyuk.some(b => ayni(b.s, s))) KUS.forEach(([u, v, en], i) => { const X = u * (s.w - 0.6), Y = v * (s.h - 0.6); if (X + en < s.w) out.push({ ad: 'suru', s, sol: X, alt: Y, boy: en / 2, X0: X, X1: X + en, Y0: Y, Y1: Y + en / 2, kenar: 0, yas: 0.16, goz: 1 + (i * 3) % 5 }); }); return out; }
/** Duvarlardaki sürüler: kırlangıçlar, uzun kedi, atlayışın kareleri, balıklar, yuvarlanan dişliler. Her biri bir kademede. */
function suruler() {
  const out = [], koy = (s, ad, X, Y, en, o = {}) => { const boy = en * YER[ad][3] / (YER[ad][2] / (o.goz ? 10 : 1)), X0 = s.iner ? X : s.w - X - en; out.push({ ad, s, sol: X0, alt: Y, boy, X0, X1: X0 + en, Y0: Y, Y1: Y + boy, kenar: 0, yas: 0.16, ayna: !s.iner, ...o }); };
  let s = ikizDuvar(9); for (let i = 0; i * 1.05 + 1.5 < s.w; i++) koy(s, 'suru', 0.2 + i * 1.05, [0.75, 0.15, 0.5, 0.02, 0.68, 0.3, 0.8, 0.1][i % 8], [1.25, 1.05, 1.4, 1.1][i % 4], { goz: 1 + (i * 3) % 5 });
  s = ikizDuvar(7); const p = s.h * YER.kedibas[2] / YER.kedibas[3], n = Math.floor((s.w - 0.5) / p); for (let i = 0; i < n; i++) koy(s, i ? (i < n - 1 ? 'kedigovde' : 'kedibas') : 'kedikuyruk', 0.25 + i * p, 0, p);
  s = ikizDuvar(5); for (let i = 0; i * 1.15 + 1.4 < s.w; i++) koy(s, 'suru', 0.15 + i * 1.15, [0.7, 0.08, 0.42, 0.85, 0.2][i % 5], [1.3, 1.15, 1.25][i % 3], { goz: 6 + (i * 2) % 5 });
  s = ikizDuvar(3); for (let i = 0; i < 4; i++) koy(s, 'ssurucu', 0.3 + i * (s.w - 1.9) / 3, [-0.28, -0.1, -0.12, -0.3][i], 1.5);
  s = ikizDuvar(1); for (let i = 0; i < 5; i++) koy(s, 'sdisli', 0.3 + i * (s.w - 1.5) / 4, [0.0, 0.12, 0.02][i % 3], 1.08); return out;
}

// ---------------------------------------------------------------- afişler ve şablonlar
/** Yol boyundaki taş gövdelerin (sahanlık duvarı, dolgu ayağı) düşey yüzleri. */
function tasYuzler(ground) {
  const out = [], evler = planHouses(); for (const q of ground.solids) {
    if (q.kind > 1 || q.mat !== 'stone' || q.noTop) continue; const tepe = q.kind ? Math.min(...q.ys) : q.y1; if (tepe - q.y0 < 1.3) continue;
    for (const [a, b, e, t] of [[1, 0, q.hd, q.hw], [-1, 0, q.hd, q.hw], [0, 1, q.hw, q.hd], [0, -1, q.hw, q.hd]]) {
      if (e < 0.7) continue; const nx = a * q.c + b * q.s, nz = b * q.c - a * q.s, x = q.x + nx * t, z = q.z + nz * t, g = Math.max(...[-0.8, 0, 0.8].map(k => ground.height(x + nx * 0.5 + nz * e * k, z + nz * 0.5 - nx * e * k, tepe + 0.5))); if (tepe - g < 1.25 || tepe - g > 9 || evler.some(h => Math.abs(h.x - x) < h.w / 2 + 0.4 && Math.abs(h.z - z) < h.d / 2 + 0.4 && h.y < tepe)) continue;
      out.push({ o: [x - nz * e, g, z + nx * e], r: [nz, 0, -nx], n: [nx, 0, nz], w: e * 2, h: tepe - g - 0.12, u0: 0, v0: g, kat: 'stoneWall', k: -1 });
    }
  } return out;
}
/** Evlerin afişe ayrılmış gözü (planHouses, h.afis): sokak katında, kapının yanında penceresiz duvar parçası. */
const afisGozu = h => { const c = h.yaw ? -1 : 1, w = h.w / h.bays, u = h.afis * w - h.w / 2; return { o: [h.x + c * u, h.y, h.z + c * h.d / 2], r: [c, 0, 0], n: [0, 0, c], w, h: h.storeys[0], u0: u, v0: 0, kat: h.wall, k: h.k }; };
/** Göz hizasındaki küçük işler. Yarış afişleri evlerin kapı yanında, takım takım; yol boyundaki taşlarda şablonlar: transferden önce ok ve dişli, aralarda kedi. */
function kucukler(ground, buyuk) {
  const out = []; let n = 0; const koy = (s, ad, X, Y, en, o) => { const boy = en * YER[ad][3] / YER[ad][2]; out.push({ ad, s, sol: X, alt: Y, boy, X0: X, X1: X + en, Y0: Y, Y1: Y + boy, kenar: 0, yas: 0.1, ...o }); };
  for (const h of planHouses()) if (h.afis !== undefined) { // sırayla: iki iri afiş, üç küçük, dördü ikişer üst üste
    const s = afisGozu(h), t = n++ % 3, en = t === 0 ? 0.98 : t === 1 ? 0.66 : 0.62, m = Math.min([2, 3, 2][t], Math.floor((s.w - 0.1) / (en + 0.03))), x0 = (s.w - m * (en + 0.03)) / 2; for (let j = 0; j < (t === 2 ? 2 : 1); j++) for (let i = 0; i < m; i++) koy(s, 'afis' + (1 + (i + n + j * 2) % 4), x0 + i * (en + 0.03), [0.72, 0.98, 0.62][t] + j * 0.9 + ((i * 7 + n) % 3 - 1) * 0.02, en);
  }
  const E = gozler(ground).filter(e => e[6] < 100); for (const e of E) e[6] = 20; const kalkis = TRANSFERS.map(t => [t.at[0], t.at[1], Math.sin(t.yaw || 0), Math.cos(t.yaw || 0)]); for (const [x, z, s, c] of kalkis) for (const u of [3, 7, 11]) E.push([x - s * u, ground.height(x - s * u, z - c * u, 400) + 2.1, z - c * u, s, c, 1.5, 16]);
  const D = [], kon = []; for (const s of tasYuzler(ground)) { const m = Math.max(1, Math.floor(s.w / 3.6)), w = s.w / m; for (let i = 0; i < m; i++) D.push({ ...s, o: s.o.map((v, q) => v + s.r[q] * w * i), u0: s.u0 + w * i, w, h: Math.min(s.h, 2.5) }); }
  for (const s of D) { s.top = gorunus(s, E, ground, 2, 2).reduce((a, b) => a + b, 0); [s.x, s.z] = orta(s); }
  for (const s of D.sort((a, b) => b.top - a.top)) {
    if (s.top < 0.004 || kon.length > 24 || kon.some(o => Math.hypot(o.x - s.x, o.z - s.z) < 11 && Math.abs(o.o[1] - s.o[1]) < 5) || buyuk.some(b => Math.hypot(b.x - s.x, b.z - s.z) < 7)) continue; kon.push(s);
    const t = kalkis.find(([x, z, a, b]) => { const dx = x - s.x, dz = z - s.z, u = dx * a + dz * b; return u > -1 && u < 13 && Math.abs(dx * b - dz * a) < 7; }), y = Math.max(0.3, Math.min(0.6, (s.h - 1.4) / 2)); n++;
    if (t) { koy(s, 'sok', s.w / 2 - 0.55, y * 0.7, 1.05, { ayna: s.r[0] * t[2] + s.r[2] * t[3] < 0 }); if (s.w > 3) koy(s, 'sdisli', s.w / 2 - 1.7, y * 0.7, 0.95); if (s.w > 4) koy(s, 'skedi', s.w / 2 + 0.75, y * 0.5, 0.9); }
    else koy(s, ['skedi', 'ssurucu', 'sdisli'][n % 3], s.w / 2 - 0.45, Math.min(y, 0.4), 0.9, { ayna: n % 2 > 0 });
  } return out;
}
/** Duvarlara konacak her şey, çizim sırasıyla. */
export const planAll = ground => { const b = planMurals(ground); return [...b, ...suruler(), ...bosluklar(b), ...kucukler(ground, b)]; };

/** Büyük Merdiven'in alnı: üstten step. basamağın [x0, x1] parçası (0..1, denizden bakınca soldan sağa) resmin neresini taşır. Dönen [u0, v0, u1, v1] atlastadır, v0 üst kenar. */
export function gradePicture(step, steps, x0 = 0, x1 = 1) { const [x, y, w, h] = YER.buyuk; return [(x + 0.5 + x0 * (w - 1)) / ATLAS[0], (y + h * step / steps) / ATLAS[1], (x + 0.5 + x1 * (w - 1)) / ATLAS[0], (y + h * (step + 1) / steps) / ATLAS[1]]; }
