import { createApp } from './app.js';
import { startHelper } from './helper.js';
import { VERSION } from './version.js';
import { manage } from './yonet.js';

/** Ayarlar ortamdan gelir (kur.sh /etc/junior-freeride/ayar dosyasına yazar). Komut verilirse sunucu açılmaz, o iş yapılır: "node sunucu.cjs durum". */
const { JF_PORT = '8080', JF_HOST = '127.0.0.1', JF_DB = 'junior.db', JF_MAIL = '', JF_MAX = '1500', JF_CITY = '300', JF_PLAY_KEY = '', JF_APPLE_TEST = '', JF_ROOM_TEST = '' } = process.env, [command, ...rest] = process.argv.slice(2);

async function serve() {
  const app = createApp({ file: JF_DB, mail: JF_MAIL, max: +JF_MAX || 1500, city: Math.min(2000, Math.max(0, Math.floor(+JF_CITY) || 0)), version: VERSION, joins: [[1 / 2, 400], [1 / 20, 40]], doors: [5, 500] /* aynı telefon şirketinin yüzlerce müşterisi tek adresten gelir */, play: JF_PLAY_KEY ? { key: JF_PLAY_KEY } : null, apple: { test: JF_APPLE_TEST === '1' }, room: +JF_ROOM_TEST }), port = await app.listen(+JF_PORT, JF_HOST), helper = startHelper(JF_DB); console.log(`Stepdown sunucusu ${VERSION} çalışıyor: ${JF_HOST}:${port}`); if (app.passes.free > 5) console.log(`DENEME: arkadaş odaları geçişsiz ${app.passes.free} kişilik (JF_ROOM_TEST)`);
  let closing = false; const stop = async () => { if (closing) return; closing = true; console.log('Kapanıyor'); await app.close('restart'); await helper.stop(); process.exit(0); }; for (const s of ['SIGTERM', 'SIGINT']) process.on(s, stop);
}
if (command) manage(command, rest, { file: JF_DB, port: +JF_PORT }).catch(e => { console.error(e.message); process.exit(1); }); else serve().catch(e => { console.error('Açılamadı:', e.message); process.exit(1); });
