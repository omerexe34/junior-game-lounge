/**
 * Duvar resimlerinin atlası (assets/duvar.webp): ad → [x, y, en, boy] piksel. Boyayan araç (tools/resim.mjs) ile oyun (town-murals.js) aynı tabloyu okur.
 * Resimlerin arasında en az 6 piksel vardır; araç oraya komşunun kenarını taşırır ki uzaktan (küçük mip) bir resme ötekinin rengi sızmasın.
 */
export const ATLAS = [2048, 1024];
export const YER = {
  buyuk: [0, 3, 1024, 250], dalga: [1032, 4, 640, 212], ahtapot: [1680, 4, 364, 248],
  kedi: [4, 262, 560, 240], eller: [572, 262, 432, 240], bitki: [1012, 260, 368, 248], dagel: [1388, 260, 300, 248], gunes: [1696, 260, 272, 248],
  balina: [4, 518, 560, 232], kuslar: [572, 518, 448, 224], limon: [1028, 518, 300, 232], migfer: [1336, 516, 256, 248], up: [1600, 518, 232, 232], fener: [1840, 516, 184, 248],
  balik: [4, 774, 512, 212], ride: [524, 774, 448, 212], karo: [980, 774, 232, 232], ucan: [1220, 774, 440, 230],
};
