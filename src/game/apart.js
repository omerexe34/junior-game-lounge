/**
 * Yan yana durulacak yerler: aynı odadakiler (yerlerinin sırasıyla) ve yarışın başındakiler (listedeki sıralarıyla) aynı noktaya konmaz, yoksa iki arkadaş birbirinin içinde başlar.
 * Yerler herkeste aynı haritadan hesaplanır: telefonlar konuşmadan her birine ayrı yer düşer. Duvarın içi, direğin dibi, basamağın boşluğu ve önü kapalı yer atlanır.
 */
const SIDE = [0, 1.25, -1.25, 2.5, -2.5], BACK = 2.3, ROWS = 4, STEP = 0.45, AHEAD = 2.4; // m: yan aralık; arka sıra; bir sırada izin verilen kot farkı; önünde boş kalması gereken yol
const hit = { hit: false, x: 0, z: 0 };
/** q yakınında bisiklet sığar mı? Dönen: zemin ya da null. */
function firm(ground, x, z, y, dy) { const h = ground.height(x, z, y + 1); return Math.abs(h - y) > dy || ground.inside(x, h + 1, z) || ground.collide(x, z, 0.45, h + 0.5, h + 1.7, hit).hit ? null : h; }
/** q: { x, y, z, yaw }; k: kaçıncı sürücü. Yer yetmezse baştan paylaşılır. */
export function apart(ground, q, k) {
  if (!(k > 0)) return q; const c = Math.cos(q.yaw), s = Math.sin(q.yaw), spots = [q];
  for (let row = 0; row < ROWS && spots.length <= k; row++) for (const side of SIDE) {
    if (!row && !side) continue; const at = (a, b) => [q.x + c * a + s * b, q.z - s * a + c * b], [x, z] = at(side, -row * BACK), y = firm(ground, x, z, q.y, STEP * (row + 1)); if (y == null) continue;
    const [mx, mz] = at(side / 2, -row * BACK), [fx, fz] = at(side, AHEAD - row * BACK); if (firm(ground, mx, mz, y, STEP) == null || firm(ground, fx, fz, y, 1.6) == null) continue; spots.push({ ...q, x, y, z }); // arada duvar yok, önü açık
  }
  return spots[k % spots.length];
}
