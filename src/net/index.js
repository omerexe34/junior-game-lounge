import { mapOf, serverOf } from './config.js';

/**
 * Birlikte sürüşün kapısı: oyunun geri kalanı yalnız bunu çağırır. Sunucu adresi yoksa null döner; ağ katmanı yüklenmez, dinleyici kurulmaz, ekranlar birlikte sürüşü hiç göstermez.
 * Adres varsa da oyuncu "birlikte sür"e basana ya da hesabı olana dek tek istek çıkmaz. Dönen: online.js createOnline'ınki + cloud (cloud.js), update ikisini birden yürütür.
 */
export async function openNet({ store, bus, world, player, ground, socket, fetch, address = serverOf(store.data.net?.server) }) {
  if (!address) return null; const [{ createOnline }, { createCloud }, { wearOf }] = await Promise.all([import('./online.js'), import('./cloud.js'), import('./wear.js')]); let map = '';
  const net = createOnline({ store, bus, address, player, ground, socket, fetch, env: world.env, map: () => (map ||= mapOf(world)), wear: () => wearOf(store.data) }), cloud = createCloud({ store, bus, account: net.account }), { update } = net;
  net.cloud = cloud; net.update = (dt, paused, absent) => { update(dt, paused, absent); cloud.update(dt, paused || absent); }; return net;
}
