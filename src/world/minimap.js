import * as THREE from 'three';
import { BOUNDS } from './layout.js';
import { fullDetail } from './lod.js';
/**
 * Dünyanın kuşbakışı görüntüsü; küçük harita ve tam ekran harita bunu kullanır. Yüklemeyi uzatmasın diye karo karo çizilir:
 * step() bir karo çizer (oyun karesinden hemen önce çağrılır, kare üstüne yazar), finish() kalanların hepsini bir kerede bitirir.
 * hide: çizime girmeyecek nesneler.
 */
export function renderMap({ renderer, scene, scale = 1.6, hide = [] }) {
  const W = BOUNDS.x1 - BOUNDS.x0, H = BOUNDS.z1 - BOUNDS.z0, w = Math.round(W * scale), h = Math.round(H * scale), size = renderer.getSize(new THREE.Vector2()), view = new THREE.Vector4();
  const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 900); cam.position.set((BOUNDS.x0 + BOUNDS.x1) / 2, 600, (BOUNDS.z0 + BOUNDS.z1) / 2); cam.up.set(0, 0, -1); cam.lookAt(cam.position.x, 0, cam.position.z); cam.updateMatrixWorld();
  const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h; const c = canvas.getContext('2d', { willReadFrequently: true }), tiles = []; c.fillStyle = '#b9a56a'; c.fillRect(0, 0, w, h);
  let drawn = false; const T = 256; for (let y = 0; y < h; y += T) for (let x = 0; x < w; x += T) tiles.push([x, y]);
  // Oyunun kendi çerçevesine çizilir: ayrı bir hedef, bütün gölgelendiricilerin ikinci kez derlenmesine yol açardı. Sis aynı nedenle sökülmez, yalnız yoğunluğu sıfırlanır
  function draw(n) {
    renderer.getSize(size); renderer.getViewport(view); const gl = renderer.domElement, ratio = renderer.getPixelRatio(), small = Math.min(gl.width, gl.height) < T, t = T / ratio, fog = scene.fog, density = fog?.density, hidden = hide.filter(o => o.visible), auto = renderer.shadowMap.autoUpdate;
    const sun = scene.getObjectByName('deniz')?.material.uniforms?.uSunDir?.value, was = sun?.clone(); sun?.set(0, -1, 0); // tepeden bakınca güneş parıltısı denizde beyaz leke olur
    if (fog) fog.density = 0; for (const o of hidden) o.visible = false; if (drawn) renderer.shadowMap.autoUpdate = false; const restore = fullDetail(scene); if (small) renderer.setSize(Math.max(t, size.x), Math.max(t, size.y), false);
    const top = gl.height - T; renderer.setViewport(0, 0, t, t); renderer.setScissor(0, 0, t, t); renderer.setScissorTest(true);
    for (; n > 0 && tiles.length; n--) { const [x, y] = tiles.shift(); cam.setViewOffset(w, h, x, y, T, T); renderer.render(scene, cam); renderer.shadowMap.autoUpdate = false; c.drawImage(gl, 0, top, T, T, x, y, T, T); }
    renderer.setScissorTest(false); if (small) renderer.setSize(size.x, size.y, false); renderer.setViewport(view); renderer.shadowMap.autoUpdate = auto; restore(); drawn = true; if (was) sun.copy(was); if (fog) fog.density = density; for (const o of hidden) o.visible = true;
    if (!tiles.length) level();
  }
  /** Gece açılan oyunda da harita okunaklı kalsın diye parlaklığı eşitler. */
  function level() {
    const im = c.getImageData(0, 0, w, h), px = im.data; let sum = 0; for (let i = 0; i < px.length; i += 64) sum += px[i] + px[i + 1] + px[i + 2]; const gain = Math.min(3, Math.max(0.6, 135 / (sum / (px.length / 64) / 3 || 1)));
    if (Math.abs(gain - 1) > 0.02) { for (let i = 0; i < px.length; i++) if ((i & 3) !== 3) px[i] = Math.min(255, px[i] * gain); c.putImageData(im, 0, 0); }
  }
  return { canvas, x0: BOUNDS.x0, x1: BOUNDS.x1, z0: BOUNDS.z0, z1: BOUNDS.z1, get busy() { return tiles.length > 0; }, step() { if (tiles.length) draw(1); }, finish() { if (tiles.length) draw(1e9); } };
}
