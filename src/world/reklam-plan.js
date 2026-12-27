import { bez, en } from './reklam.js';
import { edges, part, surfY } from './macka-plan.js';
import { STAIRS, layoutStair } from './town-plan.js';
import { planHouses } from './town-houses.js';
import { PLAZA } from './mountain-field.js';
import { SPECIAL } from './town-data.js';
import { WALK_POINTS } from './town-walks.js';
/**
 * Pankartların yer planı (yazı ve renk: reklam.js). Her satır bir taşıyıcıdır ve sayıyla değil, dünyanın bir parçasına bağlanarak durur: harita oynarsa pankart da onunla gider.
 * Yer doluysa en yakın boş yere kayar, hiç yer yoksa konmaz. Hepsi bezdir ve çarpışması yoktur: bisiklet değince direk de bez de yana kaçar.
 *   tur: 'cit' direkler arasında alçak uzun bez · 'levha' iki direkte büyük bez · 'yelken' dikey bayrak · 'cati' evin damında iskeleli levha
 *   Bağ: [merdiven kimliği, 'bas' | 'ayak', dx, dz] · { ev: k, x, z } o kademedeki düz damlı evlerden (x, z)'ye en yakını · { macka: parça, n, u, s } · { hat, s, yan } dağ ve park hattı · { meydan } hatların bittiği düzlük
 *   { yapi: özel bina, dx, dz } onun ortasından · { semt: ad, x, z } yeni semt: kendi build'inde pankartlar({ ground, sec: bolge(ad), uygun }) çağırır, dönen bezler'i kendi listesine katar
 *   yon: ön yüzün baktığı yön (π kuzey: inen onu karşıdan görür). Hatta ve Maçka'da yola göredir: aci, yola bakıştan gelene doğru dönüş.
 */
const PI = Math.PI;
export const YERLER = [
  // Şehir: hatların baktığı köşeler (sokak eşyasından sonra konur, town-decor.js)
  { id: 'tepe', tur: 'cit', bez: 'uzun2', bag: ['e10', 'bas', 12, -3], yon: -PI / 2 },
  { id: 'zipper', tur: 'cit', bez: 'uzun1', bag: ['z9a', 'bas', -8, 0], yon: PI },
  { id: 'fener', tur: 'cit', bez: 'uzun3', bag: ['c7', 'bas', 11, -2], yon: PI },
  { id: 'ust-gecit', tur: 'yelken', bez: 'yelken2', h: 4.6, bag: ['o8', 'bas', 5.5, -2.6], yon: PI },
  { id: 'dukkan', tur: 'levha', bez: 'afis', h: 2.6, bag: { yapi: 'dukkan', dx: -8.5, dz: 7 }, yon: 0.35 * PI },
  { id: 'saat', tur: 'cit', bez: 'uzun2', bag: ['c3', 'ayak', 10, 5], yon: -0.75 * PI },
  { id: 'carsi', tur: 'cit', bez: 'uzun3', bag: ['e2', 'ayak', -10.5, 8], yon: 0.75 * PI },
  { id: 'cati', tur: 'cati', bez: 'pano1', h: 2.6, bag: { ev: 6, x: 53.7, z: 12.6 }, yon: PI },
  { id: 'liman-bati', tur: 'cit', bez: 'uzun1', bag: ['z1b', 'ayak', -1, 11], yon: 0.95 * PI },
  { id: 'mavna', tur: 'yelken', bez: 'yelken3', h: 4.8, bag: ['o1', 'ayak', 11.5, 11], yon: PI },
  // Maçka: yalnız yolun kıyısında, bordürün dışında; merdivenler boş kalır. Çalılar alçak bezi örter, bu yüzden yelken bayrak
  { id: 'macka-teras', tur: 'yelken', bez: 'yelken1', h: 5.1, bag: { macka: 'teras', n: 0, u: 0.31, s: 0 }, aci: 1.1, dis: 0.7 },
  { id: 'macka-dip', tur: 'yelken', bez: 'yelken3', h: 5.1, bag: { macka: 'gezinti', n: 0, u: 0.5, s: 1 }, aci: 1.1, dis: 0.7 },
  // Taş ocağı parkı ve dağ
  { id: 'park-inis', tur: 'levha', bez: 'pano1', h: 1.9, bag: { hat: 'buyuk', atla: 'devGap', son: 14, yan: -1 }, aci: 0.8, dis: 3 },
  { id: 'park-mega', tur: 'levha', bez: 'pano2', h: 1.9, bag: { hat: 'mega', atla: 'mega', son: 6, yan: -1 }, aci: 0.8, dis: 3 },
  { id: 'park-slalom', tur: 'cit', bez: 'uzun1', bag: { hat: 'kucuk', s: 45, yan: 1 }, aci: 0.3 },
  { id: 'dag-bitis', tur: 'cit', bez: 'uzun1', bag: { meydan: 'dag', dx: -9, dz: 11.5 }, yon: PI },
  { id: 'dag-kaz', tur: 'yelken', bez: 'yelken1', h: 4.6, bag: { hat: 'kaz', s: 252, yan: -1 }, aci: 0.9 },
];
const BOY = { cit: 0.86, levha: 2, yelken: 4.6, cati: 2.6 }, FAR = { cit: 130, levha: 130, yelken: 170, cati: 240 }, DIREK = '#dfe3e8';
/** Yakından uzağa denenecek kaymalar (m). */
const KAY = []; for (let a = -8; a <= 8; a += 0.5) for (let b = -8; b <= 8; b += 0.5) KAY.push([a, b]); KAY.sort((p, q) => Math.hypot(...p) - Math.hypot(...q));

/** Yürüyenlerin yolu (town-walks.js) buradan geçiyor mu. */
const yaya = (x, z, r) => WALK_POINTS.some(w => { for (let i = 2; i < w.length; i += 2) { const a = w[i - 2], b = w[i - 1], dx = w[i] - a, dz = w[i + 1] - b, t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - a - dx * t, z - b - dz * t) < r) return true; } return false; });

/** Yarışın kendi yapılarındaki bezler (town-race.js): başlangıç takının başlığı altında ve bitiş takının altında dar kuşak. m: üst kenarın ortası, yaw: ön yüzün baktığı yön. */
const yarista = (ad, h, [x, y, z], yaw, o) => { const L = en(ad, h) / 2, c = Math.cos(yaw) * L, s = Math.sin(yaw) * L; return { c: bez(ad), a: [x - c, y, z + s], b: [x + c, y, z - s], h, ...o }; };
export const baslangicKusagi = m => yarista('serit2', 0.5, m, PI, { wind: 0.02, ns: 4, nt: 1, far: 150 });
export const bitisKusagi = m => yarista('serit1', 0.44, m, PI, { wind: 0.02, ns: 4, nt: 1, far: 150 });

/** Taşıyıcının yerdeki eni (m). */
export const eni = q => (q.tur === 'yelken' ? 0.5 : en(q.bez, q.h || BOY[q.tur]));
/** Yerdeki noktaları: ortası (x, z), bakışı yaw olan L boyundaki bezin altı, metrede bir. */
export const izi = ({ x, z, yaw, L }) => { const n = Math.max(2, Math.ceil(L)), c = Math.cos(yaw), s = Math.sin(yaw); return Array.from({ length: n + 1 }, (_, i) => { const u = L * (i / n - 0.5); return [x + c * u, z - s * u]; }); };

/** Bağın dünyadaki yeri { x, y, z, yaw }. hatlar: dağın ve parkın hatları (kimlik → Trail). */
function yeri({ bag: b, yon, aci = 0, dis = 2, tur }, hatlar) {
  if (Array.isArray(b)) { const s = STAIRS.find(q => q.id === b[0]); if (!s) return null; layoutStair(s); const p = b[1] === 'bas' ? { x: s.x, z: s.z, y: s.y } : { ...s.bottom, y: s.yb }; return { x: p.x + b[2], z: p.z + b[3], y: p.y, yaw: yon }; }
  if (b.ev !== undefined) { const h = planHouses().filter(h => h.on && h.k === b.ev && h.roof === 'flat' && h.w > 5.4).sort((p, q) => Math.hypot(p.x - b.x, p.z - b.z) - Math.hypot(q.x - b.x, q.z - b.z))[0]; return h && { x: h.x, z: h.z + (Math.cos(yon) < 0 ? -1 : 1) * (h.d / 2 - 1.3), y: h.top, yaw: yon, ev: h }; }
  if (b.yapi) { const h = SPECIAL.find(q => q.id === b.yapi); return h && { x: h.x + b.dx, z: h.z + b.dz, y: null, yaw: yon }; }
  if (b.semt) return { x: b.x, z: b.z, y: null, yaw: yon };
  if (b.meydan) return { x: PLAZA.x + b.dx, z: PLAZA.z + b.dz, y: PLAZA.y, yaw: yon, dogal: true };
  if (b.macka) { const p = part(b.macka, b.n), z = p.z0 + p.len * b.u, e = b.s ? 1 : -1, x = edges(z)[b.s] + e * dis; return { x, z, y: surfY(z), yaw: -e * (PI / 2 + aci), yanX: e }; }
  const T = hatlar?.[b.hat]; if (!T) return null; const j = b.atla && T.jumps.find(q => q.key === b.atla), s = j ? j.sK + b.son : b.sondan ? T.length - b.sondan : b.s, o = T.path.at(s), u = b.yan * (T.half(s) + dis + (tur === 'cit' ? 1 : 0)); // yan +: yolun solu
  return { x: o.x + o.tz * u, z: o.z - o.tx * u, y: T.y(s), yaw: Math.atan2(-o.tz * b.yan, o.tx * b.yan) - aci * b.yan, hat: T };
}

/**
 * Planın bir bölümünü yerleştirir. sec: hangi satırlar, uygun(x, z, r): eşyanın girebileceği yer mi (bölgenin kendi yasakları), al(x, z, r): yeri ayırır.
 * Dönen: { bezler (game/race-cloth.js), yerler: [{ ...satır, x, y, z, yaw, L }] }.
 */
export function pankartlar({ ground, sec, uygun = () => true, al = () => {}, hatlar = null }) {
  const bezler = [], yerler = [], hit = {}, put = (t, o) => bezler.push({ t, ...o });
  for (const q of YERLER) if (sec(q)) {
    const p = yeri(q, hatlar), L = eni(q), tur = q.tur; if (!p) continue;
    if (tur === 'cati') { const o = { ...q, ...p, L }; yerler.push(o); cati(o); continue; }
    const boy = tur === 'cit' ? 1.1 : tur === 'levha' ? 0.8 + (q.h || BOY.levha) : 2.6, arazi = !!(p.hat || p.dogal || q.bag.macka), yuk = (x, z) => ground.height(x, z, (arazi ? ground.terrainY(x, z) : p.y) + 1.6); p.y ??= ground.height(p.x, p.z, 60);
    for (const [a, b] of KAY) {
      const o = { ...q, x: p.x + a, z: p.z + b, yaw: p.yaw, L }, P = izi(o), Y = P.map(([x, z]) => yuk(x, z)), egim = !arazi ? 0.05 : tur === 'yelken' ? 0.9 : 0.32, dy = Y.at(-1) - Y[0];
      if (!P.every(([x, z], i) => Math.abs(Y[i] - p.y) < (arazi ? 5 : 0.16) && Math.abs(Y[i] - Y[0] - dy * i / (P.length - 1)) < (arazi ? 0.26 : 0.1) && uygun(x, z, 0.3) && !yaya(x, z, 0.6) && (ground.collide(x, z, 0.32, Y[i] + 0.25, Y[i] + boy, hit), !hit.hit)) || Math.abs(dy) > L * egim) continue;
      o.y = Y[Math.floor(Y.length / 2)]; o.uc = [Y[0], Y.at(-1)]; yerler.push(o); for (const [x, z] of P) al(x, z, 0.5); tur === 'yelken' ? put('yelken', { at: [o.x, o.y, o.z], yaw: o.yaw, c: bez(q.bez), h: q.h || BOY.yelken, far: FAR.yelken }) : gergi(o); break;
    }
  } return { bezler, yerler };

  /** Direkler arasında gergin bez: çit (alçak, uzun) ve levha (iki direk, yukarıda). Yalnız iki ucun kotu bilinir; bez aralarında düz gerilir. */
  function gergi(o) {
    const cit = o.tur === 'cit', h = o.h || BOY[o.tur], alt = cit ? (Array.isArray(o.bag) ? 0.14 : 0.24) : 0.75, c = Math.cos(o.yaw), s = Math.sin(o.yaw), L = o.L, [ya, yb] = o.uc, n = cit ? Math.round(L / 2.3) : 1, P = u => [o.x + c * L * (u - 0.5), ya + (yb - ya) * u, o.z - s * L * (u - 0.5)];
    for (let i = 0; i <= n; i++) { const [x, , z] = P(i / n), g = ground.height(x, z, o.y + 1.6), y = P(i / n)[1]; put('direk', { at: [x - s * 0.05, g, z - c * 0.05], h: y - g + alt + h + 0.06, r: cit ? 0.024 : 0.045, color: DIREK, bend: cit ? 0.9 : 0.6, far: FAR[o.tur] }); }
    const a = P(0), b = P(1), ust = alt + h; put('bez', { c: bez(o.bez), a: [a[0], a[1] + ust, a[2]], b: [b[0], b[1] + ust, b[2]], h, sag: cit ? 0.02 : 0, wind: 0.03, bend: cit ? 1 : 0.6, ns: cit ? 6 : 3, nt: cit ? 1 : 2, far: FAR[o.tur] });
  }
  /** Damda iskele: dört dikme, arkasında kısa ayaklar, alt ve üst kuşak. Bez iki yüzlüdür. */
  function cati(o) {
    const h = o.h || BOY.cati, alt = o.y + 0.9, c = Math.cos(o.yaw), s = Math.sin(o.yaw), L = o.L, P = (u, d, y) => [o.x + c * u + s * d, y, o.z - s * u + c * d], far = FAR.cati;
    for (let i = 0; i < 4; i++) { const u = L * (i / 3 - 0.5) * 0.92; for (const [d, t] of [[-0.12, alt + h], [-0.9, alt + h * 0.45]]) { const [x, , z] = P(u, d, 0); put('direk', { at: [x, o.y, z], h: t - o.y, r: 0.045, color: '#4b5560', bend: 0, far }); } }
    for (const y of [alt - 0.02, alt + h * 0.45, alt + h + 0.06]) put('bez', { c: 'white', a: P(-L / 2 - 0.05, -0.06, y), b: P(L / 2 + 0.05, -0.06, y), h: 0.08, wind: 0, far });
    put('bez', { c: bez(o.bez), a: P(-L / 2, 0, alt + h), b: P(L / 2, 0, alt + h), h, wind: 0.015, ns: 3, nt: 2, far });
  }
}
const bagli = q => (Array.isArray(q.bag) || q.bag.ev !== undefined || q.bag.yapi ? 'sehir' : q.bag.semt || (q.bag.macka ? 'macka' : 'dag'));
/** Bölgenin satırları: 'sehir' | 'macka' | 'dag' | semtin adı. */
export const bolge = ad => q => bagli(q) === ad;
