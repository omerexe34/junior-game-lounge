import code from './pismis-worker.js?isci';
import { openWorker } from '../core/worker.js';
/**
 * Pişmiş dünyanın (pismis.js) dosyasını okuyan. Uygulamada oyunun betiğinden önce, sayfanın başında çalışır (src/erken.js); o yüzden küçüktür, işçi kodundan başka şey taşımaz.
 *
 * Dosya: 'JFD1', başlığın boyu (u32), başlık { kaynak, seviye, parts: { ad: [baş, boy, açılmış boy] } }, parçalar (dosyadaki sırayla). Her parça deflate ile sıkışmış
 * bir core/paket.js ağacıdır. Parçalar indikçe iki işçide açılır; ana iş parçacığı o sırada malzemeleri ve göğü kurar.
 */
const MAGIC = 0x3144464a, SLOW = 7000; // ms: dosyanın inmesi toplam bundan uzun sürecek gibiyse beklenmez, dünya burada kurulur

/** say(true): başlık okundu, paket bu sayfanın. stop: vazgeçiren AbortController. Dönen: { ad: ağaç }, kullanılamıyorsa null. */
async function load(level, say, stop) {
  let n = 0, size = 0, all = new Uint8Array(1 << 16), crew = null, last = performance.now(), t = 0; // t: ana iş parçacığının boşta geçirdiği süre
  /** Hızı gidişinden anlar; hiç gelmiyorsa da bekletmez. Ana iş parçacığı uzun bir işteyken inen baytlar okunmadan birikir: o aralık sayılmaz, karar da birikenler okunduktan sonraya kalır. */
  const watch = setInterval(() => { const now = performance.now(), gap = now - last; last = now; if (gap > 500) return; t += gap; const left = n && size ? t * (size / n - 1) : t; if (t > 900 && left > 2500 && t + left > SLOW) stop.abort(); }, 250);
  try {
    const file = await fetch(new URL(`dunya-${level}.bin`, document.baseURI), { signal: stop.signal }); if (!file.ok || !file.body) return null;
    const reader = file.body.getReader(), load = [0, 0], out = {}, jobs = []; let list = null, base = 0, soil = null; /* araziyi açan işçi */ crew = [openWorker(code), openWorker(code)]; stop.signal.onabort = () => { for (const w of crew) w.close(); };
    const open = async ([name, [at, count, raw]]) => { const w = load[0] <= load[1] ? 0 : 1, u = all.slice(base + at, base + at + count); load[w] += raw; if (name === 'arazi') soil = crew[w]; const r = await crew[w].run('ac', u, [u.buffer]); if (!r) throw new Error(name + ' açılamadı'); out[name] = r; };
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      if (n + value.length > all.length) { const b = new Uint8Array(Math.max(size, all.length * 2, n + value.length)); b.set(all.subarray(0, n)); all = b; } all.set(value, n); n += value.length;
      if (!list) {
        if (n < 12) continue; const view = new DataView(all.buffer), long = view.getUint32(4, true); if (view.getUint32(0, true) !== MAGIC) return stop.abort(), null; if (n < 8 + long) continue;
        const head = JSON.parse(new TextDecoder().decode(all.subarray(8, 8 + long))); if (head.kaynak !== document.querySelector('meta[name=kaynak]')?.content || head.seviye !== level) return stop.abort(), null;
        list = Object.entries(head.parts); base = 8 + long; size = base + Math.max(...list.map(q => q[1][0] + q[1][1])); say(true);
      }
      while (jobs.length < list.length && n >= base + list[jobs.length][1][0] + list[jobs.length][1][1]) { const j = open(list[jobs.length]); j.catch(() => {}); jobs.push(j); } // parça bütünüyle indi: açılmaya gider
    }
    if (!list || jobs.length < list.length) throw new Error('yarım'); all = null; const land = soil.run('ac', 'ag'); await Promise.all(jobs);
    crew = crew.filter(w => w !== soil); out.arazi.meshes = land.then(r => { soil.close(); return r; }); return out;
  } finally { clearInterval(watch); if (crew) for (const w of crew) w.close(); }
}
/**
 * Okumayı başlatır; hata vermez. Dönen: { level, hot: parçaları açılınca { ad: ağaç }, kullanılamıyorsa null olan söz (arazi.meshes de sözdür; ağları ören işçi susarsa null),
 * found: paketin geleceği (true) ya da gelmeyeceği (false) erkenden belli olan söz, stop(): vazgeçer }.
 */
export function readBaked(level) {
  let say, gone = false; const found = new Promise(r => { say = r; }), stop = new AbortController();
  const able = !globalThis.__pisir && (level === 'low' || level === 'mid') && globalThis.DecompressionStream && !/^(file|about|data|blob):/.test(document.baseURI); // oralardan komşu dosya okunamaz; iOS kabuğunun kendi adresi (http değil) okunur
  const hot = (able ? load(level, say, stop).catch(e => { if (!gone) console.warn('[pişmiş dünya] kullanılamadı:', e.message); return null; }) : Promise.resolve(null)).then(r => { say(!!r); return r; }); return { level, hot, found, stop() { gone = true; stop.abort(); } };
}
