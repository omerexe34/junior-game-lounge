/** Eski tarayıcı eksikleri (Safari 15): Canvas roundRect. Tek yarıçapla kullanılır. */
const C = globalThis.CanvasRenderingContext2D?.prototype;
if (C && !C.roundRect) C.roundRect = function (x, y, w, h, r = 0) {
  r = Math.min(+(Array.isArray(r) ? r[0] : r) || 0, Math.abs(w) / 2, Math.abs(h) / 2);
  this.moveTo(x + r, y); this.arcTo(x + w, y, x + w, y + h, r); this.arcTo(x + w, y + h, x, y + h, r); this.arcTo(x, y + h, x, y, r); this.arcTo(x, y, x + w, y, r); this.closePath();
};
