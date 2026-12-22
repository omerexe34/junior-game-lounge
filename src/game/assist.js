/**
 * Sürüş yardımı: oyuncunun girdisini fizik okumadan önce düzeltir.
 * filter(input, dt) aynı nesneyi (ya da yeniden kullanılan bir kopyasını) döner; kare başına nesne üretmez.
 */
export function createAssist({ player, ground, world, missions, store }) {
  return { filter: input => input, update() {} };
}
