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
];
/** Durağan biçimler (kitte 'seyirci' + sıra): [görünüm, tavır]. Ayakta her görünümün biri coşkulu, bazılarının biri sakin iki pozu vardır; tribünde oturanlar ayrıdır. */
export const POSES = [
  ...LOOKS.map((l, i) => [i, l.act]), [0, 'kollar'], [1, 'alkis'], [4, 'alkis'], [7, 'siper'], [8, 'alkis'], [9, 'bel'], [12, 'alkis'], [14, 'bel'],
  [0, 'otur'], [1, 'otur2'], [5, 'otur'], [8, 'otur2'], [12, 'otur3'], [15, 'otur'],
];
/** Fotoğrafçı kitte ayrı bir eşyadır (kit.photographer). */
export const PHOTO = { body: 's_foto', act: 'diz' };
export const SEATED = POSES.flatMap(([, a], i) => (a.startsWith('otur') ? [i] : [])), STANDING = POSES.flatMap(([, a], i) => (a.startsWith('otur') ? [] : [i]));
/** Şeride ya da bariyere yaslanan poz: yalnız ön sırada durur. */
export const LEANS = a => a === 'yasla';
