import code from './pismis-worker.js?isci';
import { openWorker } from '../core/worker.js';
import { regrow } from './terrain-set.js';
/**
 * Pişmiş dünya. Kasabayı ve dağı kurmak telefonun ana çekirdeğini saniyelerce meşgul eder; sonuç ise her açılışta aynıdır. Bu yüzden kurulmuş dünya (çarpışma, ağlar,
 * eşya sürüleri, görev noktaları) oyunun sayfasının yanında kademe başına bir dosyada hazır durur: dunya-low.bin, dunya-mid.bin. tools/pisir.mjs sayfayı bir kez açıp
 * kaydeder. Dosya yoksa, başka derlemeninse, bozuksa ya da ağ yavaşsa dünya eskisi gibi burada kurulur: tek dosyalık sayfa her yerde çalışır.
 *
 * Dosya: 'JFD1', başlığın boyu (u32), başlık { kaynak, seviye, parts: { ad: [baş, boy, açılmış boy] } }, parçalar (dosyadaki sırayla). Her parça deflate ile sıkışmış
 * bir core/paket.js ağacıdır. Parçalar indikçe iki işçide açılır; ana iş parçacığı o sırada malzemeleri ve göğü kurar. Arazinin ağları tohumundan örülür (terrain-set.js regrow): dünya kurulurken biter, arazi.meshes onun sözüdür.
 */
const MAGIC = 0x3144464a, SLOW = 7000; // ms: dosyanın inmesi toplam bundan uzun sürecek gibiyse beklenmez, dünya burada kurulur
/** Pişirme kaydı: tools/pisir.mjs sayfayı __pisir nesnesiyle açar, dünya kurulurken her parça oraya da yazılır. */
const tape = globalThis.__pisir || null;
export const baking = !!tape;
/** Düz ağacın kopyası. Sınıf örneğine dokunmaz: onu pakete koymaya kalkan pişirme aracı durur (core/paket.js encode). */
const copy = v => (ArrayBuffer.isView(v) ? v.slice() : Array.isArray(v) ? v.map(copy) : v && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, q]) => [k, copy(q)])) : v);
/** Parçayı pişirme kaydına kopyalar, değeri geri verir. Adı yoksa kaydedilmez. */
export function keep(name, value) { if (tape && name) tape[name] = copy(value); return value; }

/** say(true): başlık okundu, paket bu sayfanın. Dönen: { ad: ağaç }, kullanılamıyorsa null. */
async function load(level, say) {
  const stop = new AbortController(); let n = 0, size = 0, all = new Uint8Array(1 << 16), crew = null, last = performance.now(), t = 0; // t: ana iş parçacığının boşta geçirdiği süre
  /** Hızı gidişinden anlar; hiç gelmiyorsa da bekletmez. Ana iş parçacığı uzun bir işteyken inen baytlar okunmadan birikir: o aralık sayılmaz, karar da birikenler okunduktan sonraya kalır. */
  const watch = setInterval(() => { const now = performance.now(), gap = now - last; last = now; if (gap > 500) return; t += gap; const left = n && size ? t * (size / n - 1) : t; if (t > 900 && left > 2500 && t + left > SLOW) stop.abort(); }, 250);
  try {
    const file = await fetch(new URL(`dunya-${level}.bin`, document.baseURI), { signal: stop.signal }); if (!file.ok || !file.body) return null;
    const reader = file.body.getReader(), load = [0, 0], out = {}, jobs = []; let list = null, base = 0, soil = null; /* araziyi açan işçi */ crew = [openWorker(code), openWorker(code)];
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
    crew = crew.filter(w => w !== soil); out.arazi.meshes = land.then(r => { soil.close(); return r || regrow(out.arazi); }); return out;
  } finally { clearInterval(watch); if (crew) for (const w of crew) w.close(); }
}
/** Paketi ister. Dönen söz, parçaları açılınca { ad: ağaç }, kullanılamıyorsa null verir; hata vermez. found: paketin geleceği (true) ya da gelmeyeceği (false) erkenden belli olan söz. */
export function openBaked(level) {
  let say; const found = new Promise(r => { say = r; }), end = r => { say(false); performance.mark?.('jf:pismis ' + (r ? 'hazır' : 'yok')); return r; };
  const able = !tape && (level === 'low' || level === 'mid') && globalThis.DecompressionStream && !/^(file|about|data|blob):/.test(document.baseURI); // oralardan komşu dosya okunamaz; iOS kabuğunun kendi adresi (http değil) okunur
  return Object.assign(able ? load(level, say).catch(e => { console.warn('[pişmiş dünya] kullanılamadı:', e.message); return null; }).then(end) : Promise.resolve(end(null)), { found });
}
