/**
 * Oyun içi takılmaları yükleme çubuğunun ardına taşır. Telefonda bir gölgelendiriciyi derlemek 50-300 ms, büyük bir tamponu yüklemek
 * birkaç ms sürer; ikisi de nesne ilk göründüğü karede olur. Burada her şey bir kez, dört piksellik bir pencereye çizilir.
 */
const px = new Uint8Array(4);

/** Bekleyen bütün ekran kartı işi bitene kadar durur. */
export function drain(gl) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }

/**
 * Malzemesi atılan program da silinir; aynısı yeniden kurulunca (bisiklet, giysi değişince) oyun ortasında baştan derlenir.
 * Derlenen her programa bir de buradan tutunulur: sayıları bellidir, bellekte kalmaları derlemekten ucuzdur.
 */
export function keepPrograms(renderer) { for (const p of renderer.info.programs) if (!p.kept) { p.kept = true; p.usedTimes++; } }

/** Gizli ve görüş dışı nesneler dahil bütün sahneyi bir kez çizer. skip(nesne): hiç açılmayacaklar. */
export function prewarm(renderer, scene, camera, skip = null) {
  const hidden = [], culled = [], gl = renderer.getContext(), auto = renderer.info.autoReset;
  const open = o => { if (skip?.(o)) return; if (!o.visible) { hidden.push(o); o.visible = true; } if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } for (const c of o.children) open(c); };
  open(scene); const w = gl.drawingBufferWidth / renderer.getPixelRatio(), h = gl.drawingBufferHeight / renderer.getPixelRatio();
  renderer.setViewport(0, 0, 2, 2); renderer.setScissor(0, 0, 2, 2); renderer.setScissorTest(true); renderer.info.autoReset = false;
  try { renderer.render(scene, camera); } finally {
    renderer.info.autoReset = auto; renderer.setScissorTest(false); renderer.setScissor(0, 0, w, h); renderer.setViewport(0, 0, w, h);
    for (const o of hidden) o.visible = false; for (const o of culled) o.frustumCulled = true;
  }
}
