/**
 * Resmin çizildiği tuval. İki yol vardır, ikisi de aynı çizimi yapar:
 *  - doğrudan: WebGL sayfadaki tuvale çizer, resim biter bitmez ekrana gider. Her tazelemede bir çizen telefonda en kısa yol budur.
 *  - devir: WebGL sayfada görünmeyen bir tuvale (OffscreenCanvas) çizer, biten resim KOPYALANMADAN sayfadakine verilir (transferToImageBitmap -> bitmaprenderer). Gösterme anı çizimden bağımsız
 *    olduğu için (show) iki ya da üç tazelemede bir çizilen resimler, ekran kartı işini sınırın hangi yanında bitirirse bitirsin eşit aralıkla görünür (tempo.js, late).
 * Netlik: tuvalin boyu sürerken HİÇ değişmez. Sol alt köşesindeki dikdörtgene çizilir, CSS onu ekrana yayar, tuvalin kutusu taşanı keser: bellek yeniden ayrılmaz, resim silinmez, kare düşmez.
 * Kenar yumuşatma tuvalin kendisinindir: telefonun ekran kartı onu bellekten geçirmeden, karo içinde çözer. Ayrı bir hedefe çizmek dört kat veriyi bellekten geçirirdi.
 */
import { polish } from './keskin.js';
const G = globalThis, STILL = 4.2e6; // STILL: duran resmin en çok pikseli (telefonun kendi pikselleri, tablette sınır)

/** Bu tarayıcıda devir yolu var mı ve kopyasız mı? Kopyasız olduğu yalnız Chromium'da biliniyor (WebView dahil). */
export function canHandOver(nav = G.navigator) {
  return /Chrom(e|ium)\//.test(nav?.userAgent || '') && typeof G.OffscreenCanvas === 'function' && !!G.OffscreenCanvas.prototype.transferToImageBitmap && !!G.ImageBitmapRenderingContext;
}
/**
 * Devir yolu yalnız bir resmin iki tazeleme ya da daha uzun kalabileceği telefonda işe yarar: ekran 60'tan hızlıysa, ekran kartının yetişeceği kesin değilse, geçen oturum öyle bittiyse; bir de işlemcisi yavaş olanda (tempo.js, spare).
 * sure: device.js steady60(ad). hz: ölçülen tazeleme (bilinmiyorsa 0). every: geçen oturumda bir karenin süresi, cpu: işlemcinin payı (ms).
 */
export const needsHandOver = ({ touch, sure = false, hz = 0, every = 0, cpu = 0 }) => !!touch && (hz > 75 || every > 18 || cpu > 7.5 || !sure);

/** antialias: tuvalin 4x kenar yumuşatması. handOver: devir yolu istenir; kurulamazsa sessizce doğrudan yola düşer. */
export function createStage({ canvas, handOver = false, antialias = true, doc = G.document }) {
  const attrs = { alpha: false, depth: true, stencil: false, antialias, premultipliedAlpha: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
  let off = null, out = null, gl = null, css = 'none', worn = '', renderer = null, next = null, cover = null, job = null, sharp = false; // next: sırası gelmemiş resim { bitmap, css }. cover: duran resmin tuvali, job: süren netleştirmesi
  // Netlik düşünce tuval büyütülür. Taşan kısım kendi kutusunda kesilir: #app'te kesilseydi sayfa kaydırılabilir olurdu, menüde seçilen kart (scrollIntoView) bütün ekranı yana iterdi
  const home = canvas.parentElement; let box = null; if (home) { box = doc.createElement('div'); box.style.cssText = 'position:absolute;inset:0;overflow:hidden'; canvas.style.cssText += ';position:absolute;inset:0;width:100%;height:100%;display:block;outline:none;touch-action:none'; home.insertBefore(box, canvas); box.appendChild(canvas); }
  if (handOver) try { off = new OffscreenCanvas(16, 16); gl = off.getContext('webgl2', attrs); out = gl && canvas.getContext('bitmaprenderer', { alpha: false }); } catch { out = null; }
  if (!out) { off = null; gl = canvas.getContext('webgl2', attrs); if (!gl) throw new Error('WebGL2 açılamadı'); }
  canvas.style.transformOrigin = '0 100%'; canvas.style.willChange = 'transform';
  const target = off || canvas, wear = v => { if (v !== worn) { worn = v; canvas.style.transform = v; } };
  let W = 1, H = 1, top = 1, bw = 16, bh = 16, vw = 16, vh = 16;
  const view = (w, h) => renderer.setViewport(0, 0, w, h), copy = (g, x, y, w, h) => g.drawImage(target, 0, bh - h, w, h, x, y, w, h), plate = (w, h) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };
  /** Duran resmi kaldırır, belleğini bırakır. Yalnız altındaki tuvale yeni bir resim konduğu anda çağrılır. */
  const bare = () => { job = null; sharp = false; if (cover) { cover.remove(); cover.width = cover.height = 0; cover = null; } };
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
      if (x !== bw || y !== bh) { bw = x; bh = y; next?.bitmap.close(); next = null; renderer.setDrawingBufferSize(bw, bh, 1); } S.scale(top);
    },
    /** Netlik: ayrılan tuvalin mp milyon piksellik köşesine çizilir. */
    scale(mp) {
      const s = Math.min(1, Math.sqrt(mp / top)); vw = Math.max(2, Math.round(bw * s)); vh = Math.max(2, Math.round(bh * s)); renderer.setViewport(0, 0, vw, vh);
      css = vw >= bw && vh >= bh ? 'none' : `scale(${(bw / (vw - 1)).toFixed(5)},${(bh / (vh - 1)).toFixed(5)})`; // bir piksel pay: ekranın kenarında, dışarıdaki boş yerin rengi süzgece karışmasın
    },
    /** f çizer; resim hazır olur. Doğrudan yolda zaten ekrandadır, devir yolunda sırasını bekler. */
    draw(f) { f(); S.tap?.(target, 0, bh - vh, vw, vh); if (!off) { bare(); return wear(css); } if (gl.isContextLost()) return; next?.bitmap.close(); next = { bitmap: off.transferToImageBitmap(), css }; },
    /** Biten her resmi, tuval boşalmadan gören (telefonun video kaydı): tap(tuval, x, y, en, boy). */ tap: null,
    /**
     * Dünya duruyor (menü, mola, sonuç): ekrandaki resim adım adım ekranın kendi piksellerine çıkar, sonra bir daha hiç çizilmez. Her çağrı bir karo çizer; bitince false.
     * İlk çağrı o anki resmi olduğu gibi üste serer: değişim görülmez. Sıradaki draw duran resmi kaldırır, sürüşün tuvali hiç yeniden ayrılmamıştır.
     */
    sharpen(camera, f, n = 4) {
      if (sharp || !box || gl.isContextLost()) return false;
      if (!cover) {
        const k = Math.min(G.devicePixelRatio || 1, Math.sqrt(STILL / (W * H))), w = Math.round(W * k), h = Math.round(H * k), c = plate(w, h), g = c.getContext('2d', { alpha: false }); if (!g) { sharp = true; return false; }
        view(vw, vh); f(); g.imageSmoothingQuality = 'high'; g.drawImage(target, 0, bh - vh, vw, vh, 0, 0, w, h); c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; box.appendChild(c); cover = c; job = polish({ g, w, h, bw, bh, n, camera, view, draw: f, copy }); return true;
      }
      const { done } = job.next(); view(vw, vh); if (done) { job = null; sharp = true; } return !done;
    },
    /** f'nin çizdiği tek kare w x h piksellik ayrı bir tuvalde, n kat örnekle; tuvalin boyu değişmez. Hepsi aynı görevde çizilir: hareket eden bir şey karolar arasında kaymaz. */
    photo(w, h, f, camera, n = 1) { const c = plate(w, h), g = c.getContext('2d', { alpha: false }); for (const it = polish({ g, w, h, bw, bh, n, camera, view, draw: f, copy }); !it.next().done;); view(vw, vh); return c; },
    /** photo gibi, ama verilen 2B tuvale: film karesi (game/film-cizim.js) art arda aynı tuvale çizilir. */
    into(g, w, h, f, camera, n = 1) { for (const it = polish({ g, w, h, bw, bh, n, camera, view, draw: f, copy }); !it.next().done;); view(vw, vh); },
    /** Bekleyen resmi ekrana verir. */
    show() { if (!next) return; const q = next; next = null; out.transferFromImageBitmap(q.bitmap); wear(q.css); bare(); },
    /** f'nin çizdiğini w piksel enli küçük bir tuvale kopyalar (bağlam koparsa ekranda duracak resim için). Aynı görevde alınmalıdır: tuval sonra boşalır. */
    snapshot(f, w = 480) { f(); const c = doc.createElement('canvas'); c.width = w; c.height = Math.max(1, Math.round(w * H / W)); c.getContext('2d', { willReadFrequently: true }).drawImage(target, 0, bh - vh, vw, vh, 0, 0, c.width, c.height); return c; },
    /** Devredilen resim gerçekten dolu mu? Kimi sürücüde boş gelebilir; o telefonda doğrudan yola dönülür (main.js). */
    works(f) {
      if (!off) return true; try { S.draw(f); const c = doc.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(next.bitmap, 0, bh - vh, vw, vh, 0, 0, 8, 8); const px = g.getImageData(0, 0, 8, 8).data; S.show(); for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] > 24) return true; return false; } catch { return false; }
    },
  };
  return S;
}
