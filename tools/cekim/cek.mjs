// tools/cekim.mjs'nin oyun içindeki yarısı (tools/play.mjs senaryosu): kadrajları çeker, ham PNG'yi .preview/cekim'e yazar, sonra hepsini webp yapar.
// Ortam: IS=acilis,foto · NE=kimlik,kimlik · HIZLI=1 (küçük, tek örnek; yalnız kadraja bakmak için, depoya yazmaz) · SIKISTIR=1 (çekmeden yeniden sıkıştırır)
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
import { ACILIS, FOTO } from './kadraj.mjs';

const RAW = '.preview/cekim/', jobs = (process.env.IS || 'acilis,foto').split(','), only = process.env.NE?.split(','), fast = !!process.env.HIZLI, keep = !!process.env.SIKISTIR;
/** size: resmin boyu, most: bir resmin en çok kaç bayt tutacağı, q: en yüksek nitelik. */
const KIND = { acilis: { size: [2560, 1152], most: 360e3, q: 0.86 }, foto: { size: [1280, 720], most: 95e3, q: 0.84 } };

/** webp'ten renk profilini atar (kendi yazdığımız resim zaten sRGB'dir): 30 piksellik küçük resmin üçte ikisi oydu. */
const bare = b => { const out = []; for (let i = 12; i + 8 <= b.length;) { const n = b.readUInt32LE(i + 4), end = i + 8 + n + (n & 1), id = b.toString('latin1', i, i + 4); if (id === 'VP8 ' || id === 'VP8L') out.push(b.subarray(i, end)); i = end; } const d = Buffer.concat(out), h = Buffer.alloc(12); h.write('RIFF', 0); h.writeUInt32LE(d.length + 4, 4); h.write('WEBP', 8); return Buffer.concat([h, d]); };

export default async h => {
  mkdirSync(RAW, { recursive: true });
  const list = [...(jobs.includes('acilis') ? ACILIS.map((s, i) => ['acilis', `${i + 1}`, s]) : []), ...(jobs.includes('foto') ? Object.entries(FOTO).map(([id, s]) => ['foto', id, s]) : [])].filter(([, id]) => !only || only.includes(id)), done = [];
  if (!keep) {
    await h.start(); const js = (await build({ entryPoints: ['tools/cekim/sahne.js'], bundle: true, format: 'iife', globalName: 'CEKIM', write: false })).outputFiles[0].text; await h.page.addScriptTag({ content: js }); await h.eval(() => CEKIM.setup());
  }
  for (const [kind, id, s] of list) {
    const file = `${RAW}${kind}-${id}.png`, [w, k] = KIND[kind].size.map(n => (fast ? n / (kind === 'acilis' ? 3.2 : 2) : n));
    if (!keep) {
      const t = Date.now(), r = await h.eval(s => __poz(s), s); if (r.yok) { h.log(`${kind} ${id}: haritada yok, atlandı`); continue; }
      const p = await h.eval(([c, w, k, n]) => __bas(c, w, k, n), [s.c, w, k, fast ? 1 : 4]); writeFileSync(file, Buffer.from(p.u, 'base64'));
      const bad = !r.ok ? 'KAÇIRDI (yerine varamadı)' : p.inside ? 'KAMERA DUVARIN İÇİNDE' : p.free < p.want ? `ÖNÜ KAPALI (${p.free} / ${p.want} m)` : ''; if (bad) process.exitCode = 1; h.log(kind, id, JSON.stringify(r), bad, ((Date.now() - t) / 1000).toFixed(0), 'sn');
    }
    if (existsSync(file)) done.push([kind, id, s, file]);
  }
  if (fast) return;
  await h.page.goto('about:blank'); let total = 0; const small = existsSync('assets/acilis/on.json') ? JSON.parse(readFileSync('assets/acilis/on.json')) : [];
  for (const [kind, id, s, file] of done) {
    const { size, most, q } = KIND[kind], out = await h.page.evaluate(async ([src, [w, k], most, top]) => {
      const i = new Image(); i.src = 'data:image/png;base64,' + src; await i.decode(); const at = (w, k) => { const c = document.createElement('canvas'); c.width = w; c.height = k; const g = c.getContext('2d', { alpha: false }); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, k); return c; };
      const c = at(w, k), pack = q => c.toDataURL('image/webp', q).split(',')[1]; let q = top, u = pack(q); while (u.length * 0.75 > most && q > 0.4) u = pack(q -= 0.03); return { u, q, on: at(32, Math.round(32 * k / w)).toDataURL('image/webp', 0.4).split(',')[1] };
    }, [readFileSync(file).toString('base64'), size, most, q]);
    const b = Buffer.from(out.u, 'base64'); mkdirSync(`assets/${kind}`, { recursive: true }); writeFileSync(`assets/${kind}/${id}.webp`, b); total += b.length; if (kind === 'acilis') small[+id - 1] = { on: bare(Buffer.from(out.on, 'base64')).toString('base64'), at: s.at };
    h.log(`${kind}/${id}.webp ${(b.length / 1000).toFixed(0)} KB, nitelik ${out.q.toFixed(2)}`);
  }
  if (jobs.includes('acilis')) writeFileSync('assets/acilis/on.json', JSON.stringify(small.slice(0, ACILIS.length)) + '\n'); h.log('toplam', (total / 1000).toFixed(0), 'KB');
};
