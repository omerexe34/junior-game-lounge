/**
 * Resmin çizildiği tuval. İki yol vardır, ikisi de aynı çizimi yapar:
 *  - doğrudan: WebGL sayfadaki tuvale çizer, resim biter bitmez ekrana gider. Her tazelemede bir çizen telefonda en kısa yol budur.
 *  - devir: WebGL sayfada görünmeyen bir tuvale (OffscreenCanvas) çizer, biten resim KOPYALANMADAN sayfadakine verilir (transferToImageBitmap -> bitmaprenderer). Gösterme anı çizimden bağımsız
 *    olduğu için (show) iki ya da üç tazelemede bir çizilen resimler, ekran kartı işini sınırın hangi yanında bitirirse bitirsin eşit aralıkla görünür (tempo.js, late).
 * Netlik: tuvalin boyu sürerken HİÇ değişmez. Sol alt köşesindeki dikdörtgene çizilir, CSS onu ekrana yayar, #app taşanı keser: bellek yeniden ayrılmaz, resim silinmez, kare düşmez.
 * Kenar yumuşatma tuvalin kendisinindir: telefonun ekran kartı onu bellekten geçirmeden, karo içinde çözer. Ayrı bir hedefe çizmek dört kat veriyi bellekten geçirirdi.
 */
const G = globalThis;

/** Bu tarayıcıda devir yolu var mı ve kopyasız mı? Kopyasız olduğu yalnız Chromium'da biliniyor (WebView dahil). */
export function canHandOver(nav = G.navigator) {
  return /Chrom(e|ium)\//.test(nav?.userAgent || '') && typeof G.OffscreenCanvas === 'function' && !!G.OffscreenCanvas.prototype.transferToImageBitmap && !!G.ImageBitmapRenderingContext;
}
/**
 * Devir yolu yalnız bir resmin iki tazelemeden uzun kalabileceği telefonda işe yarar: ekran 60'tan hızlıysa, ekran kartı zayıf ya da tanınmıyorsa, geçen oturum öyle bittiyse.
 * level: device.js gpuLevel(ad). hz: ölçülen tazeleme (bilinmiyorsa 0). every: geçen oturumda bir karenin süresi (ms).
 */
export const needsHandOver = ({ touch, level, hz = 0, every = 0 }) => !!touch && (hz > 75 || every > 18 || level === null || level === 'low');

/** antialias: tuvalin 4x kenar yumuşatması. handOver: devir yolu istenir; kurulamazsa sessizce doğrudan yola düşer. */
export function createStage({ canvas, handOver = false, antialias = true, doc = G.document }) {
  const attrs = { alpha: false, depth: true, stencil: false, antialias, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
  let off = null, out = null, gl = null, css = 'none', worn = '', renderer = null; const queue = []; // sırası gelmemiş resimler { bitmap, css }: çizim ile gösterme arasında en çok iki tane
  if (handOver) try { off = new OffscreenCanvas(16, 16); gl = off.getContext('webgl2', attrs); out = gl && canvas.getContext('bitmaprenderer', { alpha: false }); } catch { out = null; }
  if (!out) { off = null; gl = canvas.getContext('webgl2', attrs); if (!gl) throw new Error('WebGL2 açılamadı'); }
  canvas.style.transformOrigin = '0 100%'; canvas.style.willChange = 'transform';
  const target = off || canvas, wear = v => { if (v !== worn) { worn = v; canvas.style.transform = v; } };
  let W = 1, H = 1, top = 1, bw = 16, bh = 16, vw = 16, vh = 16;
  const S = {
    gl, target, get late() { return !!off; }, /** Tuvalin gerçekten aldığı örnek sayısı: sürücü isteği yok sayabilir. */ samples: antialias ? gl.getParameter(gl.SAMPLES) || 0 : 0,
    /** Şu an çizilen dikdörtgen ve ayrılmış tuval (piksel). */ get size() { return { width: vw, height: vh, full: [bw, bh] }; },
    use(r) {
      renderer = r; if (!off) return S;
      for (const name of ['webglcontextlost', 'webglcontextrestored']) off.addEventListener(name, e => { if (!canvas.dispatchEvent(new Event(name, { cancelable: true }))) e.preventDefault(); }); // sayfanın geri kalanı bağlamı tuvalden dinler
      return S;
    },
    /** Tuvali ayırır: w x h CSS pikseli, en çok mp milyon piksel (aygıtın kendi pikselinden çok olmaz). Yalnız ekran ya da sahne değişince; ardından hemen çizilmelidir, tuval boştur. */
    fit(w, h, mp, dpr = G.devicePixelRatio || 1) {
      W = Math.max(1, w); H = Math.max(1, h); top = Math.min(mp, W * H * dpr * dpr / 1e6); const k = Math.sqrt(top * 1e6 / (W * H)), x = Math.max(2, Math.round(W * k)), y = Math.max(2, Math.round(H * k));
      if (x !== bw || y !== bh) { bw = x; bh = y; for (const q of queue) q.bitmap.close(); queue.length = 0; renderer.setDrawingBufferSize(bw, bh, 1); } S.scale(top);
    },
    /** Netlik: ayrılan tuvalin mp milyon piksellik köşesine çizilir. */
    scale(mp) {
      const s = Math.min(1, Math.sqrt(mp / top)); vw = Math.max(2, Math.round(bw * s)); vh = Math.max(2, Math.round(bh * s)); renderer.setViewport(0, 0, vw, vh);
      css = vw >= bw && vh >= bh ? 'none' : `scale(${(bw / (vw - 1)).toFixed(5)},${(bh / (vh - 1)).toFixed(5)})`; // bir piksel pay: ekranın kenarında, dışarıdaki boş yerin rengi süzgece karışmasın
    },
    /** f çizer; resim hazır olur. Doğrudan yolda zaten ekrandadır, devir yolunda sırasını bekler. */
    draw(f) { f(); if (!off) return wear(css); if (gl.isContextLost()) return; queue.push({ bitmap: off.transferToImageBitmap(), css }); if (queue.length > 2) queue.shift().bitmap.close(); },
    /** Sırada keep'ten çok resim varsa en eskisini ekrana verir; keep 0 ise en yenisini, eskileri atarak. */
    show(keep = 0) { if (queue.length <= keep) return; while (!keep && queue.length > 1) queue.shift().bitmap.close(); const q = queue.shift(); out.transferFromImageBitmap(q.bitmap); wear(q.css); },
    /** f'nin çizdiğini w piksel enli küçük bir tuvale kopyalar (bağlam koparsa ekranda duracak resim için). Aynı görevde alınmalıdır: tuval sonra boşalır. */
    snapshot(f, w = 480) { f(); const c = doc.createElement('canvas'); c.width = w; c.height = Math.max(1, Math.round(w * H / W)); c.getContext('2d', { willReadFrequently: true }).drawImage(target, 0, bh - vh, vw, vh, 0, 0, c.width, c.height); return c; },
    /** Devredilen resim gerçekten dolu mu? Kimi sürücüde boş gelebilir; o telefonda doğrudan yola dönülür (main.js). */
    works(f) {
      if (!off) return true; try { S.draw(f); const c = doc.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(queue[0].bitmap, 0, bh - vh, vw, vh, 0, 0, 8, 8); const px = g.getImageData(0, 0, 8, 8).data; S.show(); for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 24) return true; return false; } catch { return false; }
    },
  };
  return S;
}
