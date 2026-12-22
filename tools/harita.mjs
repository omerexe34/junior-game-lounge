// Haritanın hazır resmini (src/world/harita.webp) oyunun kendi çizicisiyle üretir. Kasaba, dağ ya da arazi değişince çalıştırılır:
//   node tools/play.mjs tools/harita.mjs --q 'high&harita=1'
import { writeFileSync } from 'node:fs';
const OUT = new URL('../src/world/harita.webp', import.meta.url);
export default async h => {
  await h.load();
  const url = await h.page.evaluate(async () => {
    const g = __game; g.manual(true); await new Promise(r => setTimeout(r, 300)); if (!g.map.finish) throw new Error('Adreste harita=1 yok'); g.world.env.setHour?.(14); g.frame(1 / 60); g.frame(1 / 60); g.map.finish();
    return g.map.canvas.toDataURL('image/webp', 0.6);
  });
  if (!url.startsWith('data:image/webp')) throw new Error('Tarayıcı webp üretmedi'); const data = Buffer.from(url.split(',')[1], 'base64'); writeFileSync(OUT, data); h.log('harita.webp', (data.length / 1024).toFixed(0), 'KB');
};
