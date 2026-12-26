import { builtServer, mapOf } from './config.js';

/**
 * Birlikte sürüşün kapısı: oyunun geri kalanı yalnız bunu çağırır. Sunucusu daha bilinmeyen oyunda da çalışır: ekranlar hep açılır, sunucuyu net.server arar.
 * Oyuncu "birlikte sür"e basana ya da hesabı olana dek tek istek çıkmaz, kayda bir şey yazılmaz. Dönen: online.js createOnline'ınki + cloud (cloud.js) + scores (scores.js), update ikisini birden yürütür.
 * address: gömülen adres; pointer: herkese açık adres dosyası (sınamalar kendi sunucusunu verir, o zaman dosyaya bakılmaz); reach: Android kabuğuna izinli kökenler; mic: kabuğa mikrofon açıldı, kapandı.
 */
export async function openNet({ store, bus, world, player, ground, socket, fetch, reach, mic, address, pointer = address === undefined ? undefined : '' }) {
  const [{ createOnline }, { createCloud }, { createScores }, { wearOf }] = await Promise.all([import('./online.js'), import('./cloud.js'), import('./scores.js'), import('./wear.js')]); let map = '';
  const net = createOnline({ store, bus, built: address ?? builtServer(), pointer, reach, mic, player, ground, socket, fetch, env: world.env, map: () => (map ||= mapOf(world)), wear: () => wearOf(store.data) }), cloud = createCloud({ store, bus, account: net.account }), { update } = net;
  net.cloud = cloud; net.scores = createScores({ bus, store, account: net.account, server: () => net.address, src: id => world.races.find(r => r.id === id) }); net.update = (dt, paused, absent) => { update(dt, paused, absent); cloud.update(dt, paused || absent); }; return net;
}
