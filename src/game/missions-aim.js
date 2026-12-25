/** Işınlanan oyuncunun konacağı yer: önünde hız alacak düz pist, arkasında kameraya yer. */

/** Takip kamerası q'nun ({x, y, z, yaw}) arkasında kaç metre açık yer bulur? VIEW kadarı yetmezse kamera tepeye kalkar, yol görünmez. */
export const VIEW = 2.2;
export function viewRoom(ground, q, max = 4.5) {
  const pit = 0.3; return ground.ray ? ground.ray(q.x, q.y + 1.2, q.z, -Math.sin(q.yaw) * Math.cos(pit), Math.sin(pit), -Math.cos(q.yaw) * Math.cos(pit), max + 0.35, 0.16) - 0.3 : max;
}

/**
 * Kalkışın gerisinde hız alınacak yer: en çok want metre geriye, engel ya da basamak çıkana dek.
 * Duvar, aynı noktaya daha yukarıdan bakılınca çıkan ikinci yüzeyden anlaşılır.
 */
export function runUp(ground, from, want = 16) {
  const fx = Math.sin(from.yaw), fz = Math.cos(from.yaw), at = d => ({ x: from.x - fx * d, y, z: from.z - fz * d, yaw: from.yaw }), hit = {}, sea = Math.min(0.3, from.y - 0.2); let y = from.y; const way = [at(0)];
  const clear = (x, z) => { const a = ground.height(x, z, y + 1), b = ground.height(x, z, y + 2.6); return a > sea && Math.abs(a - y) < 0.4 && b - a < 0.3; };
  for (let d = 0.5; d <= want; d += 0.5) {
    const p = at(d); if (!clear(p.x, p.z) || !clear(p.x + fz * 0.6, p.z - fx * 0.6) || !clear(p.x - fz * 0.6, p.z + fx * 0.6)) break;
    ground.collide?.(p.x, p.z, 0.35, y + 0.4, y + 1.5, hit); if (hit.hit) break; y = p.y = ground.height(p.x, p.z, y + 1); way.push(p);
  }
  const i = Math.max(0, way.length - (way.length > want * 2 ? 1 : 4)); // engelin dibinde değil, bir buçuk metre önünde dur
  for (let k = i; k >= 0 && k > i - 7; k--) if (viewRoom(ground, way[k]) >= VIEW) return way[k];
  return way[i];
}
