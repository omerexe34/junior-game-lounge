import { seenCard } from './core/device.js';
import { knownLevel, pathOf } from './core/quality.js';
import { readBaked } from './world/pismis-oku.js';
/**
 * Uygulamada sayfanın içinde, oyunun betiğinden (oyun.js) önce çalışır: 2 MB'lık betik okunup derlenirken hazır dünyanın dosyası gelmeye, işçiler onu açmaya başlar. Oyun kaldığı yerden sürdürür
 * (world/pismis.js openBaked). Kademe burada oyundaki kuralla seçilir; bilinmiyorsa (adı tanınmayan kartta ilk açılış) okuma oyuna kalır. Kayıt yalnız okunur, telefon yedeğini geri yüklemek de oyunun işidir.
 */
const read = () => { try { return JSON.parse(localStorage.getItem('junior-freeride'))?.settings || {}; } catch { return {}; } }; // game/store.js SAVE_KEY (tests/android-kopru.test.mjs denetler)
const set = read(), level = !document.documentElement.hasAttribute('data-jf') && pathOf(knownLevel(new URLSearchParams(location.search).get('q') || set.quality, { level: set.autoLevel, key: set.autoKey }, seenCard() || '')); // data-jf: ön denetim oyunu durdurdu
if (level === 'low' || level === 'mid') globalThis.__dunya = readBaked(level);
