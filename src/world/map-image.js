import { BOUNDS } from './layout.js';
import art from './harita.webp';
/**
 * Dünyanın hazır kuşbakışı resmi. Dünya her açılışta aynıdır; oyunda çizmek yirmi dört tam ayrıntılı kare ve ekrandan geri okuma demekti
 * (telefonda saniyeler, "Oyna"ya erken basılınca donma). Dünya değişince yenilenir:
 *   node tools/play.mjs tools/harita.mjs --q 'high&harita=1'
 * Dönen nesne minimap.js renderMap ile aynı biçimdedir.
 */
export function mapImage() {
  const canvas = document.createElement('canvas'), W = BOUNDS.x1 - BOUNDS.x0, H = BOUNDS.z1 - BOUNDS.z0, c = canvas.getContext('2d', { willReadFrequently: true }); canvas.width = 1024; canvas.height = Math.round(1024 * H / W);
  c.fillStyle = '#b9a56a'; c.fillRect(0, 0, canvas.width, canvas.height); let busy = true;
  const img = new Image(), url = URL.createObjectURL(new Blob([art], { type: 'image/webp' })), done = () => { busy = false; URL.revokeObjectURL(url); };
  img.src = url; const ready = img.decode().then(() => c.drawImage(img, 0, 0, canvas.width, canvas.height)).catch(e => console.warn('[harita]', e.message)).finally(done);
  return { canvas, x0: BOUNDS.x0, x1: BOUNDS.x1, z0: BOUNDS.z0, z1: BOUNDS.z1, ready, get busy() { return busy; } };
}
