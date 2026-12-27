import { rng } from '../core/math.js';
import { GOREVLI, STANDING as AYAKTA } from './crowd-looks.js';
import { isRoad } from './mountain-mesh.js';
/** Dağdaki insanlar: atlayışların, kaya bahçelerinin ve sert virajların başında durup izleyenler, turuncu yelekli gözcüler, fotoğrafçılar, viraj dışında saman balyaları. Hepsi bandın dışındadır. */
const SHIRT = ['#d8412f', '#2f6fb0', '#f0c23c', '#3f8a5a', '#e9e4d8', '#7a4a86', '#2d3338', '#d9772b'];
/** hat → [[s, yan (+ sol), kaç kişi, f: fotoğrafçı, g: gözcü]] */
const SPOTS = {
  sarikiz: [[13, 1, 3, 'g'], [46, -1, 3, ''], [94, -1, 4, 'f'], [139, 1, 3, 'g'], [191, -1, 3, 'f'], [243, 1, 4, 'fg'], [300, 1, 3, ''], [332, -1, 3, 'g'], [382, 1, 4, 'f']],
  kaz: [[74, -1, 3, 'f'], [140, 1, 2, ''], [211, -1, 3, 'f'], [286, 1, 3, 'g'], [352, 1, 4, 'fg'], [474, -1, 3, '']],
  cam: [[130, 1, 2, ''], [426, -1, 2, 'f'], [645, 1, 2, ''], [962, 1, 3, 'f']],
  kucuk: [[62, -1, 3, 'f'], [136, -1, 4, 'g']],
};
/** Hatların bandı dışında boş yer mi (pankartlar da sorar). T: kenarına daha yakın durulabilecek kendi hattı. */
export const hattaBos = (trails, ground, x, z, T = null, near = {}) => trails.every(t => { const q = t.index.nearest(x, z, near); return !q || near.d > t.half(near.s) + (isRoad(t) ? 1.6 : t === T ? 1.5 : 2.4); }) && ground.height(x, z, ground.terrainY(x, z) + 6) < ground.terrainY(x, z) + 0.5;
export function buildCrowd({ kit, ground }, trails) {
  const R = rng(5150), o = {}, near = {}, seyirci = []; let k = 0;
  const free = (T, x, z) => hattaBos(trails, ground, x, z, T, near);
  for (const T of trails) for (const [s, sg, n, extra] of SPOTS[T.id] || []) {
    const eye = T.path.at(Math.max(0, s - 6)), ex = eye.x, ez = eye.z, put = (ds, out, fn) => { const q = s + ds; T.path.at(q, o); const u = sg * (T.half(q) + 1.65 + out), x = o.x + o.tz * u, z = o.z - o.tx * u; if (free(T, x, z)) fn(x, ground.height(x, z, ground.terrainY(x, z) + 1), z, Math.atan2(ex - x, ez - z) + R.range(-0.25, 0.25)); };
    const stand = color => /* rengi yoksa görevlidir */ (x, y, z, yaw) => { const h = R.range(0.94, 1.06), tip = color ? AYAKTA[(k++ * 5 + 3) % AYAKTA.length] : GOREVLI[k++ % GOREVLI.length]; seyirci.push({ x, y, z, yaw, ...(color && { c: color }), s: h, tip, i: kit.fan({ x, y, z, yaw, s: h, tip, color }) }); };
    for (let i = 0; i < n; i++) put(i * 0.95 + R.range(-0.2, 0.2), 0.3 + R.range(0, 0.7) + (i % 2) * 0.35, stand(SHIRT[(k * 3 + i) % SHIRT.length]));
    if (extra.includes('g')) put(-2.6, 0, stand()); if (extra.includes('f')) put(-1.2, 1.5, (x, y, z, yaw) => kit.photographer({ x, y, z, yaw }));
  }
  const D = trails.find(T => T.id === 'sarikiz'); // sert virajların çıkışında, savrulanı tutan balyalar
  for (const c of D.path.corners) for (let i = 0; i < 4; i++) { const s = c.s1 + 1.5 + i * 1.25; if (s > D.length - 12) continue; D.path.at(s, o); const u = -c.side * (D.half(s) + 1.7), x = o.x + o.tz * u, z = o.z - o.tx * u; if (free(D, x, z)) kit.hay({ x, y: ground.terrainY(x, z) - 0.02, z, yaw: Math.atan2(o.tx, o.tz) + Math.PI / 2 }); }
  return seyirci;
}
