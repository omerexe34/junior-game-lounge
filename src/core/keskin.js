/**
 * Ekranın ayrılmış tuvalinden büyük, istenen kadar net resim. Tuval büyütülmez (bellek yeniden ayrılır, kare kaçar): resim karolara bölünür, her karo tuvalin köşesine çizilip 2B tuvaldeki yerine kopyalanır.
 * Kenarlar için aynı resim pikselin içinde azar azar kaydırılarak n kez çizilir, ortalaması alınır; tuvalin kendi 4 örneğinin üstüne biner. Dokular ve yaprak kenarları da böyle durulur.
 * Karo ile kayma izdüşüm matrisine eklenir: kameranın kendi ayarına (setViewOffset kullanan başlık ve dükkân) dokunulmaz.
 */
import { Matrix4 } from 'three';
/** Kaymalar (pikselin kesri): az örnekle de iki yönde eşit dağılır. */
export const SHIFT = { 1: [[0, 0]], 2: [[-0.25, -0.25], [0.25, 0.25]], 3: [[-0.33, -0.1], [0.1, 0.33], [0.23, -0.23]], 4: [[-0.125, -0.375], [0.375, -0.125], [0.125, 0.375], [-0.375, 0.125]] };
/** w x h resmin karoları: hiçbiri bw x bh tuvalden büyük değildir. */
export function tiles(w, h, bw, bh) { const nx = Math.ceil(w / bw), ny = Math.ceil(h / bh); return { nx, ny, w: Math.ceil(w / nx), h: Math.ceil(h / ny), n: nx * ny }; }

/** Karo çizilirken bütün resmin yüksekliği (yoksa 0): boyunu pikselle ölçen noktalar (yıldızlar) karonunkine göre küçülmesin. */
export const whole = { h: 0 };
const M = new Matrix4(), P = new Matrix4(), I = new Matrix4();
/** Kameranın izdüşümünü (i, j) karosuna daraltır; k: [x, y] piksel kayması. j yukarıdan sayılır. */
export function aim(camera, T, i, j, k, w, h) {
  const sx = w / T.w, sy = h / T.h, tx = (w - 2 * i * T.w) / T.w - 1 + 2 * k[0] / T.w, ty = 1 - (h - 2 * j * T.h) / T.h - 2 * k[1] / T.h;
  M.set(sx, 0, 0, tx, 0, sy, 0, ty, 0, 0, 1, 0, 0, 0, 0, 1); camera.projectionMatrix.premultiply(M); camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

/**
 * Üreteç: her adımı bir karo çizer; g'nin (w x h) içi adım adım netleşir. copy(g, x, y, w, h): az önce çizilen karoyu yerine koyar. view(w, h): çizilecek köşe. draw(): kameranın baktığı sahneyi çizer.
 */
export function* polish({ g, w, h, bw, bh, n = 4, camera, view, draw, copy }) {
  const T = tiles(w, h, bw, bh), S = SHIFT[n];
  for (let s = 0; s < S.length; s++) for (let j = 0; j < T.ny; j++) for (let i = 0; i < T.nx; i++) {
    P.copy(camera.projectionMatrix); I.copy(camera.projectionMatrixInverse); view(T.w, T.h); aim(camera, T, i, j, S[s], w, h);
    whole.h = h; try { draw(); } finally { whole.h = 0; camera.projectionMatrix.copy(P); camera.projectionMatrixInverse.copy(I); }
    g.globalAlpha = 1 / (s + 1); copy(g, i * T.w, j * T.h, T.w, T.h); g.globalAlpha = 1; yield;
  }
}
