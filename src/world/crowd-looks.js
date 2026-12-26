import { ACTS } from './crowd-pose.js';
/**
 * Yarışın seyircisi: kim, ne giyer, ne yapar. Yalnız veri; işçi, yontma tezgâhı (kit-race.js), yerleşim (town-race.js), canlılar (life-fans.js) ve pişirme (tools/models/seyirci.py) aynı tabloyu okur.
 * Her görünüm (LOOKS) canlı kadroda TEK kişidir: yakına gelince yerini aynı kılıktaki canlısı alır. Yan yana duranlar bu yüzden hep farklı görünümden seçilir.
 * renk yuvaları: 1 üst, 2 alt, 3 şapka ve elindeki, 4 saç; verilmeyen, modelin kendi rengidir. own: heyecan yokken duruşu, act: hep yaptığı.
 */
export const LOOKS = [
  { body: 's_genc', act: 'alkis', own: 'rahat' }, { body: 's_kizil', act: 'kollar', own: 'bel' }, { body: 's_baba', act: 'tasi', own: 'tasi', kid: 's_bebe' }, { body: 's_nine', act: 'flama', own: 'flama' },
  { body: 's_ergen', act: 'yasla', own: 'yasla' }, { body: 's_dayi', act: 'can', own: 'can' }, { body: 's_anne', act: 'film', own: 'film' }, { body: 's_ergenK', act: 'kollar', own: 'siper' },
  { body: 'delikanli', act: 'kollar', own: 'rahat', renk: { 1: '#1747a6', 2: '#c9b48a', 4: '#8a5a30' } }, { body: 'gencK2', act: 'alkis', own: 'bel', renk: { 1: '#ff8a3c', 2: '#f0e8da', 4: '#1d1512' } },
  { body: 'cocuk', act: 'zipla', own: 'rahat', renk: { 1: '#d6ecf4', 2: '#7a6a4c', 3: '#c8302a', 4: '#2e211a' } }, { body: 'gencK', act: 'film', own: 'film', renk: { 1: '#8a2637', 2: '#2c3036', 4: '#5a3a26' } },
  { body: 's_genc', act: 'kollar', own: 'siper', renk: { 1: '#d8352f', 2: '#e0d3b4' } }, { body: 'kiz', act: 'zipla', own: 'rahat', renk: { 1: '#e58aa6', 4: '#2b1c14', 3: '#1f8a83' } },
  { body: 's_kizil', act: 'alkis', own: 'rahat', renk: { 1: '#ffb21c', 2: '#2f3b4c', 4: '#e0b96a' } }, { body: 's_ergen', act: 'alkis', own: 'bel', renk: { 1: '#f4f1e8', 2: '#5b6b4a', 3: '#12898a', 4: '#5a3a22' } },
  // parktakiler (Maçka): yarış hattında durmaz
  { body: 'amca', act: 'oku', renk: { 1: '#8fb0c4', 2: '#5a5244' } }, { body: 'gencK', act: 'telefonla' }, { body: 'delikanli', act: 'saril', renk: { 1: '#5c7a5a', 2: '#3a3f4a' } }, { body: 'gencK2', act: 'yaslan', renk: { 1: '#e9c46a', 2: '#4a6a8c' } },
  { body: 'turist', act: 'sohbet' }, { body: 'gencK', act: 'sohbetS', renk: { 1: '#c8553d', 2: '#e6dcc4', 4: '#1f1713' } }, { body: 'bey', act: 'arkalan', renk: { 1: '#6a5a48', 2: '#8a7a62' } },
  { body: 'amca', act: 'trompet', renk: { 1: '#2b2e35', 2: '#23262b', 3: '#1b1c20' } }, { body: 'bey', act: 'saks' }, { body: 'delikanli', act: 'gitar', renk: { 1: '#30343c', 2: '#23262b' } }, { body: 'gencK', act: 'puset', renk: { 1: '#f0e8da', 2: '#6a4a5a', 4: '#5a3a26' } },
];
const YARISTA = 16;
/** Durağan biçimler (kitte 'seyirci' + sıra): [görünüm, tavır]. Ayakta her görünümün biri coşkulu, bazılarının biri sakin iki pozu vardır; tribünde oturanlar ayrıdır. */
export const POSES = [
  ...LOOKS.slice(0, YARISTA).map((l, i) => [i, l.act]), [0, 'kollar'], [1, 'alkis'], [4, 'alkis'], [7, 'siper'], [8, 'alkis'], [9, 'bel'], [12, 'alkis'], [14, 'bel'],
  [0, 'otur'], [1, 'otur2'], [5, 'otur'], [8, 'otur2'], [12, 'otur3'], [15, 'otur'],
  ...LOOKS.slice(YARISTA).map((l, i) => [i + YARISTA, l.act]),
];
/** Fotoğrafçı kitte ayrı bir eşyadır (kit.photographer). */
export const PHOTO = { body: 's_foto', act: 'diz' };
const yarista = f => POSES.flatMap(([l, a], i) => (l < YARISTA && f(a) ? [i] : []));
export const SEATED = yarista(a => a.startsWith('otur')), STANDING = yarista(a => !a.startsWith('otur'));
/** Şeride ya da bariyere yaslanan poz: yalnız ön sırada durur. */
export const LEANS = a => a === 'yasla';
/** Parktakiler: tavır -> POSES sırası. kit.fan({ x, y, z, yaw, s, tip: PARK.oku }) kişiyi elindekiyle koyar; dönen sayıyla birlikte world.seyirci'ye yazılan kişi yaklaşınca canlanır. Oturanda y = oturağın üstü - OTURAK. */
export const PARK = Object.fromEntries(POSES.flatMap(([l, a], i) => (l >= YARISTA ? [[a, i]] : []))), OTURAK = 0.42;
/** Elindeki eşya kitte ayrı parçadır (kit-people.js). */
const ELDE = { oku: 'kitap', trompet: 'trompet', saks: 'saksofon', gitar: 'gitar', puset: 'puset' };
/** Eşyayı tutanların ölçüsü (crowd-pose.js figure: omuz ortası y ve z, el erimi, boy oranı). Beden değişince tests/kisiler.test.mjs söyler. */
export const OLCU = { amca: [1.357, 0.014, 0.946, 1.002], gencK: [1.314, 0.021, 0.931, 0.974], delikanli: [1.439, 0.020, 1.012, 1.056], bey: [1.373, 0.013, 0.951, 1.007] };
/** Kişinin elindeki: { ad, x, y, z, yaw, s } ya da null. o: kit.fan'ın yeri. */
export function held({ x, y, z, yaw = 0, s = 1, tip }) {
  const [l, a] = POSES[tip], ad = ELDE[a], m = ad && OLCU[LOOKS[l].body]; if (!m) return null; const [my, mz, r, k] = m, S = new Float64Array(38); ACTS[a](S, 0, 0); const c = Math.cos(yaw), n = Math.sin(yaw), e = yaw + S[3], zc = Math.cos(e) * mz, zs = Math.sin(e) * mz;
  return { ad, x: x + ((S[0] * c + S[2] * n) * k + zs) * s, y: y + (S[1] * k + my) * s, z: z + ((S[2] * c - S[0] * n) * k + zc) * s, yaw: e, s: r * s };
}
