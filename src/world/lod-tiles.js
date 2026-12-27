import * as THREE from 'three';
import { once } from '../core/release.js';
import { LEAN, SIDES } from './weave.js';
/**
 * Karolu ağlar (telefon yolu). Büyük bir ağ tek malzeme ayarıyla çizilir; dizin tamponu bir karo ağacına bölünmüştür. Her karede yalnız
 * görünen karoların uzaklıklarına uygun kademesi çizilir: birkaç dizin aralığı, tek çizim çağrısı (WEBGL_multi_draw; yoksa three aralıkları tek tek çizer).
 *
 * Düğüm: { b: [x0, y0, z0, x1, y1, z1], at: [kademe başlangıç uzaklıkları (m)], run: [kademe başına aralık], kids, split, range }
 *   aralık: [başlangıç, adet] (iki parçaysa [başlangıç, adet, başlangıç, adet]) ya da duvarları yönüne göre dizilmiş { d, a, s }: d..a aşağı bakan, a..s[0] yukarı bakan, s[i]..s[i+1] i. yöne bakan yüzler
 *   kids: split'ten yakınken düğümün yerine çocukları çizilir. range: bu uzaklıktan sonra düğüm hiç çizilmez.
 */
export const LOD = { k: 1, full: false, dis: 1, x0: 0, x1: 0, z0: 0 }; // dis: göz ağaçlı bir vadideyken [x0, x1] dışında ve z0'ın gerisinde kalanlar bu kat uzak sayılır, çoğu ağaçların ardındadır (macka.js)
// k: uzaklık çarpanı (world.setDetail), full: her şey en ayrıntılı (kuşbakışı harita)
const TURN = Math.PI * 2, SIDE = TURN / SIDES;

const planes = new Float32Array(20), eye = { x: 0, y: 0, z: 0 }, _m = new THREE.Matrix4();
/** Bakışın yan, alt, üst ve yakın düzlemleri; uzak düzlem denenmez (dünya onun içindedir). */
export function setView(camera) {
  const e = _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, w = camera.matrixWorld.elements; eye.x = w[12]; eye.y = w[13]; eye.z = w[14];
  for (let i = 0; i < 5; i++) { const r = i >> 1, s = i & 1 ? -1 : 1; for (let k = 0; k < 4; k++) planes[i * 4 + k] = e[k * 4 + 3] + s * e[k * 4 + r]; }
}
/** Kutuyu open'daki düzlemlerle dener. -1: dışarıda; değilse kutuyu hâlâ kesen düzlemler. Düğümün bütünüyle içinde olduğu düzlem çocuklarında bir daha denenmez. */
const sift = (b, open) => {
  for (let i = 0, k = 1; i < 20; i += 4, k <<= 1) { if (!(open & k)) continue; const x = planes[i], y = planes[i + 1], z = planes[i + 2]; if (x * (x > 0 ? b[3] : b[0]) + y * (y > 0 ? b[4] : b[1]) + z * (z > 0 ? b[5] : b[2]) + planes[i + 3] < 0) return -1; if (x * (x > 0 ? b[0] : b[3]) + y * (y > 0 ? b[1] : b[4]) + z * (z > 0 ? b[2] : b[5]) + planes[i + 3] >= 0) open &= ~k; } return open;
};
const far = b => { const x = b[0] > eye.x ? b[0] - eye.x : eye.x > b[3] ? eye.x - b[3] : 0, y = b[1] > eye.y ? b[1] - eye.y : eye.y > b[4] ? eye.y - b[4] : 0, z = b[2] > eye.z ? b[2] - eye.z : eye.z > b[5] ? eye.z - b[5] : 0; return (LOD.dis > 1 && (b[3] < LOD.x0 || b[0] > LOD.x1 || b[5] < LOD.z0) ? LOD.dis : 1) * Math.sqrt(x * x + y * y + z * z); };

function push(T, s, n) { if (n <= 0) return; if (T.n && T.s[T.n - 1] + T.c[T.n - 1] === s) { T.c[T.n - 1] += n; return; } T.s[T.n] = s; T.c[T.n++] = n; }

/** Yönlü aralık: duvarların yalnız kameraya bakabilenleri. Yönler halka olduğundan en çok iki aralık çıkar. */
export function pushSides(T, b, r) {
  const { a, s } = r, from = eye.y < b[4] || LOD.full ? r.d : a, dx = Math.max(b[0] - eye.x, 0, eye.x - b[3]), dz = Math.max(b[2] - eye.z, 0, eye.z - b[5]); if (LOD.full || dx * dx + dz * dz < 64) return push(T, from, s[SIDES] - from);
  const mid = Math.atan2(eye.z - (b[2] + b[5]) / 2, eye.x - (b[0] + b[3]) / 2); let lo = 0, hi = 0;
  for (let k = 0; k < 4; k++) { let q = Math.atan2(eye.z - b[k & 1 ? 5 : 2], eye.x - b[k & 2 ? 3 : 0]) - mid; q -= Math.round(q / TURN) * TURN; if (q < lo) lo = q; if (q > hi) hi = q; }
  const u = Math.floor((mid + lo - Math.PI / 2 - LEAN) / SIDE), v = Math.floor((mid + hi + Math.PI / 2 + LEAN) / SIDE); if (v - u >= SIDES - 1) return push(T, from, s[SIDES] - from);
  const i = ((u % SIDES) + SIDES) % SIDES, j = ((v % SIDES) + SIDES) % SIDES; if (i <= j) { push(T, from, s[0] - from); push(T, s[i], s[j + 1] - s[i]); } else { push(T, from, s[j + 1] - from); push(T, s[i], s[SIDES] - s[i]); }
}

/** Dönüşte %6 pay: sınırda gidip gelmesin. */
function visit(q, T, open) {
  if (open && (open = sift(q.b, open)) < 0) return; const d = LOD.full ? 0 : far(q.b) * LOD.k; if (d > q.range) return;
  if (q.kids) { q.open = d < q.split * (q.open ? 1 : 0.94); if (q.open || LOD.full) { for (let i = 0; i < q.kids.length; i++) visit(q.kids[i], T, open); return; } }
  const A = q.at; let k = q.k; while (k + 1 < A.length && d >= A[k + 1]) k++; while (k > 0 && d < A[k] * 0.94) k--; q.k = k; const r = q.run[k]; if (r.length) for (let i = 0; i < r.length; i += 2) push(T, r[i], r[i + 1]); else pushSides(T, q.b, r);
}

const fill = q => { q.k = 0; q.open = false; q.range ??= Infinity; q.split ??= 0; let n = 2; for (const c of q.kids || []) { c.range ??= q.range; n += fill(c); } return n; };
/** Aralık listesi: s başlangıç, c adet, o başlangıcın baytı. */
export const runList = n => ({ n: 0, s: new Int32Array(n), c: new Int32Array(n), o: new Int32Array(n) });
/**
 * Ağı karolu yapar. nodes: en üst düğümler. shade: güneş haritasına girecek parçalar { near: [[kutu, başlangıç, adet]], far: [...] } (sun-casters.js).
 * Seçim scene.onBeforeRender içinde yapılır (pickTiles); ağın kendisi three'nin görüş elemesine girmez. Çizim, three'nin BatchedMesh için hazırladığı
 * çoklu çizim yoludur: ağ o üç alanı taşır, ötesi (matris dokusu) bizim ham gölgelendiricilerde yoktur.
 */
export function tile(mesh, nodes, scene, shade = null) {
  let n = 0; for (const q of nodes) n += fill(q); const T = mesh.userData.tiles = Object.assign(runList(n), { nodes, shade }); mesh.frustumCulled = false; (scene.userData.tiles ||= []).push(mesh);
  T.big = mesh.geometry.index.array.BYTES_PER_ELEMENT; Object.assign(mesh, { isBatchedMesh: true, _multiDrawStarts: T.o, _multiDrawCounts: T.c, _multiDrawCount: 0, _multiDrawInstances: null, _matricesTexture: null, _indirectTexture: null, _colorsTexture: null });
  const b = new THREE.Box3(), v = new THREE.Vector3(); for (const q of nodes) { b.expandByPoint(v.fromArray(q.b, 0)); b.expandByPoint(v.fromArray(q.b, 3)); } mesh.geometry.boundingBox = b; mesh.geometry.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); once(mesh.geometry); T.b = [...b.min.toArray(), ...b.max.toArray()]; return mesh; // karo seçimi düğümlerle çalışır, köşelere bir daha bakmaz
}
/** Düğümler yakından uzağa: öndeki duvar arkadakinin pikselini boyatmaz. Göz beş metre yürüdükçe tazelenir; sıra az değişir, dizi yerinde sıralanır. */
function nearFirst(L) { for (let i = 0; i < L.length; i++) { const q = L[i], d = q.away = far(q.b); let j = i - 1; while (j >= 0 && L[j].away > d) { L[j + 1] = L[j]; j--; } L[j + 1] = q; } }
/**
 * Bu bakış için bütün karolu ağların aralıklarını seçer; görünen karosu olmayan ağ gizlenir. İlk çizimde (yükleme çubuğunun ardında) her ağdan bir
 * üçgen geçer: köşe tamponları oyunun ortasında değil o anda karta yüklenir.
 */
export function pickTiles(scene, camera) {
  const list = scene.userData.tiles; if (!list) return; setView(camera);
  for (let i = 0; i < list.length; i++) {
    const m = list[i], T = m.userData.tiles; T.n = 0; const open = sift(T.b, 31); if (open >= 0) { if (!T.sx || Math.abs(eye.x - T.sx) + Math.abs(eye.z - T.sz) > 5) { T.sx = eye.x; T.sz = eye.z; nearFirst(T.nodes); } for (let k = 0; k < T.nodes.length; k++) visit(T.nodes[k], T, open); }
    if (!T.warm) { T.warm = true; if (!T.n) push(T, 0, 3); } for (let k = 0; k < T.n; k++) T.o[k] = T.s[k] * T.big; m._multiDrawCount = T.n; m.visible = T.n > 0;
  }
}
