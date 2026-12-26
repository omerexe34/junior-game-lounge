/**
 * Işık takımı: telefon gölgelendiricilerinin (lite-model.js) ışıkla ilgili bütün uniformları iki dizidedir: L köşenin, F pikselin. Bisikletin ve sürücünün birer
 * takımı vardır, çizilmeden hemen önce kaynağından dolar: sokakta dünyanın ışık paketinden (lite-glsl.js PK), dükkânda odanın lambalarından (ui/showroom-light.js).
 * Program iki yerde de aynıdır, yalnız sayılar değişir.
 *
 * Ortam ışığı ikinci dereceden bir yön fonksiyonudur (küresel harmonik): gökyüzü, dolgu, sokak lambası, dükkânın yan lambaları hepsi içine toplanır;
 * köşede kaç ışık olduğu sorulmaz. Yalnız gölgesi olan ışık (güneş, odanın ana lambası) pikselde hesaplanır.
 */
import { DepthTexture, LessEqualCompare, Matrix4, Vector4 } from 'three';
import { AT, PK, SUN_TEX } from '../world/lite-glsl.js';
import { skyMap, stepSky } from '../world/lite-env.js';
import { HERO, LAMP_AT } from './lamp-light.js';
import { CLEAN } from './mud-map.js';

/** Dizilerdeki vec4 sıraları. L 0-3: görüş x izdüşüm. */
export const V = {
  eye: 4, //   xyz kamera, w bir metre uzaktaki pikselin boyu (m)
  amb: 5, //   üç satır (r, g, b): xyz yöne göre doğrusal pay, w sabit
  quad: 8, //  üç satır: xy, yz, zz, zx payları
  cross: 11, // rgb x² - y² payı, w kenar ışığı
  near: 12, self: 15, // gölge haritalarının üçer satırı: dünyanınki, oyuncunun kendisi
  sun: 18, //  xyz ana ışığa doğru, w yansıma haritasının kat kayması
  fall: 19, // ana ışığın yere göre gücü: dot(satır, konum)
  lift: 20, // x gölge okumasında yüzeyden öteleme (m), yzw çamur: lastik, bisiklet, sürücü (mud-map.js)
};
export const V_ROWS = 21;
/** F: ana ışığın yönü (w > 0: gölge haritası var), rengi (w > 0: kendi gölgesi var), parıltının yönü (w: gölgede de kalan pay), rengi (w > 0: çamur var), kenar ışığının rengi (w: yağmurda ıslaklık). */
export const F = { sun: 0, light: 1, gloss: 2, shine: 3, rim: 4 }, F_ROWS = 5;

const _m = new Matrix4(), _v = new Vector4(); let bare = null;
/** Gölge haritası olmayan yerde bağlanan tek noktalık derinlik dokusu: hiç okunmaz, ama gölge örnekleyicisine başka türden doku bağlıysa çizim geçersiz sayılır. */
export const noShade = () => { if (!bare) { bare = new DepthTexture(1, 1); bare.compareFunction = LessEqualCompare; bare.needsUpdate = true; } return bare; };
export class Lights {
  /** source: { map() → EnvMap, shadows: gölge haritaları (dizi benzeri), fill(lights, x, y, z) }. up: nesnenin ortası yerden ne kadar yüksekte (m). */
  constructor(source, up = 0) { this.source = source; this.up = up; this.soil = CLEAN; this.v = new Float32Array(V_ROWS * 4); this.f = new Float32Array(F_ROWS * 4); this.uniforms = { uL: { value: this.v }, uF: { value: this.f }, uEnv: { value: source.map().texture }, uSunT: { value: source.shadows } }; }
  put(row, x, y, z, w = 0) { const k = row * 4, a = this.v; a[k] = x; a[k + 1] = y; a[k + 2] = z; a[k + 3] = w; }
  pixel(row, x, y, z, w = 0) { const k = row * 4, a = this.f; a[k] = x; a[k + 1] = y; a[k + 2] = z; a[k + 3] = w; }
  /** Ortam ışığını sıfırlar. */
  dim() { this.v.fill(0, V.amb * 4, V.near * 4); }
  /** Ortama ekler: her yönden aynı c, d yönünden gelen a·(n·d) + b·(n·d)². c: [r, g, b], k: çarpan. */
  add(c, k, base, dx = 0, dy = 0, dz = 0, a = 0, b = 0) {
    const v = this.v, s = (dx * dx + dy * dy) / 2; for (let i = 0; i < 3; i++) { const q = c[i] * k, p = (V.amb + i) * 4, r = (V.quad + i) * 4; v[p] += q * a * dx; v[p + 1] += q * a * dy; v[p + 2] += q * a * dz; v[p + 3] += q * (base + b * s); v[r] += q * b * 2 * dx * dy; v[r + 1] += q * b * 2 * dy * dz; v[r + 2] += q * b * (dz * dz - s); v[r + 3] += q * b * 2 * dz * dx; v[V.cross * 4 + i] += q * b * (dx * dx - dy * dy) / 2; }
  }
  /** Yönlü ışık (n·d'nin eksi yanı kırpılmış hâlinin en yakın ikinci derece karşılığı). */
  beam(c, k, dx, dy, dz) { this.add(c, k, 0.09375, dx, dy, dz, 0.5, 0.46875); }
  /** Ortam ışığının n yönüne düşeni; köşe gölgelendiricisindeki hesabın aynısı (oda ışığı pişerken ve denemelerde). */
  glow(x, y, z, o) { const v = this.v; for (let i = 0; i < 3; i++) { const p = (V.amb + i) * 4, r = (V.quad + i) * 4; o[i] = Math.max(0, v[p] * x + v[p + 1] * y + v[p + 2] * z + v[p + 3] + v[r] * x * y + v[r + 1] * y * z + v[r + 2] * z * z + v[r + 3] * z * x + v[V.cross * 4 + i] * (x * x - y * y)); } return o; }
  /** Çizimden hemen önce. at: nesnenin dünya matrisi (elements). */
  aim(renderer, camera, at) {
    const e = _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, c = camera.matrixWorld.elements; renderer.getCurrentViewport(_v); for (let r = 0; r < 4; r++) this.put(r, e[r], e[4 + r], e[8 + r], e[12 + r]);
    this.put(V.eye, c[12], c[13], c[14], 2 / (_v.w * camera.projectionMatrix.elements[5])); this.dim(); this.source.fill(this, at[12], at[13] + this.up, at[14]);
    const s = this.soil, k = V.lift * 4; this.v[k + 1] = s.x; this.v[k + 2] = s.y; this.v[k + 3] = s.z; this.f[F.shine * 4 + 3] = s.x + s.y + s.z;
  }
}

const at = (i, k) => PK[i * 4 + k], FILL = [1, 0.98, 0.94], LAMP = [2, 1.08, 0.42], _c = [0, 0, 0], rgb = i => { for (let k = 0; k < 3; k++) _c[k] = PK[i * 4 + k]; return _c; };
/** Sokak: dünyanın ışık paketi, oyuncunun dolgu ve kenar ışığı, en yakın sokak lambası. */
export const WORLD = {
  map: skyMap, shadows: SUN_TEX,
  fill(q) {
    stepSky(); const fx = at(AT.flat, 0), fz = at(AT.flat, 1), { x: fill, y: rim } = HERO.value, l = LAMP_AT; q.add(rgb(AT.amb), 1, 1); q.add(rgb(AT.amb + 1), 1, 0, 0, 1, 0, 1); q.add(rgb(AT.amb + 2), 1, 0, fx, 0, fz, 1);
    if (fill > 0) q.add(FILL, fill, 0.675, 0, 1, 0, 0.325); if (l.w > 0) q.add(LAMP, l.w, 0.424, l.x, l.y, l.z, 0.4, 0.176); q.v[V.cross * 4 + 3] = rim;
    for (let r = 0; r < 3; r++) { // kendi gölgesinin haritası yakın haritanın koordinatından okunur: iki dönüşüm burada birleşir
      const i = AT.rider + r, o = (V.self + r) * 4; for (let c = 0; c < 4; c++) { q.v[(V.near + r) * 4 + c] = at(AT.near + r, c); q.v[o + c] = at(i, 0) * at(AT.near, c) + at(i, 1) * at(AT.near + 1, c) + at(i, 2) * at(AT.near + 2, c) + (c === 3 ? at(i, 3) : 0); }
    }
    const x = at(AT.sun, 0), y = at(AT.sun, 1), z = at(AT.sun, 2), [r, g, b] = rgb(AT.light); q.put(V.sun, x, y, z, 0); q.put(V.fall, 0, 0, 0, 1); q.put(V.lift, at(AT.lift, 0), 0, 0); q.pixel(F.sun, x, y, z, at(AT.light, 3)); q.pixel(F.light, r, g, b, at(AT.riderOn, 3)); q.pixel(F.rim, 0.62, 0.74, 0.86, at(AT.wet, 3));
    // Parıltı tek ışığındır: gündüz güneş, gece ay ile sokak lambasından hangisi göze çarpıyorsa (lamba yakındadır, dört kat sayılır). Eşitken ikisi de söner: yön değişirken parıltı atlamaz
    const sun = Math.max(r, g, b), lamp = l.w * 4, k = Math.abs(sun - lamp) / Math.max(sun, lamp, 1e-3); if (lamp > sun) { q.pixel(F.gloss, l.x, l.y, l.z, 1); q.pixel(F.shine, LAMP[0] * l.w * k, LAMP[1] * l.w * k, LAMP[2] * l.w * k); } else { q.pixel(F.gloss, x, y, z); q.pixel(F.shine, r * k, g * k, b * k); }
  },
};
/** Kemikleri dünyaya taşıyıp 3x4 satırlar hâlinde yazar: köşede model matrisiyle ayrıca çarpılmaz. m: nesnenin dünya matrisi, b: kemik dizisi (sütun öncelikli), o: içindeki yeri. */
export function carry(out, i, m, b, o = 0) {
  for (let r = 0; r < 3; r++) for (let c = 0, x = m[r], y = m[4 + r], z = m[8 + r]; c < 4; c++) { const k = o + c * 4; out[i * 12 + r * 4 + c] = x * b[k] + y * b[k + 1] + z * b[k + 2] + (c === 3 ? m[12 + r] : 0); }
}
