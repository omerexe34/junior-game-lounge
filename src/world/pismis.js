import code from './pismis-worker.js?isci';
import { openWorker } from '../core/worker.js';
/**
 * Pişmiş dünya. Kasabayı ve dağı kurmak telefonun ana çekirdeğini saniyelerce meşgul eder; sonuç ise her açılışta aynıdır. Bu yüzden kurulmuş dünya (çarpışma, ağlar,
 * eşya sürüleri, görev noktaları) oyunun sayfasının yanında kademe başına bir dosyada hazır durur: dunya-low.bin, dunya-mid.bin. tools/pisir.mjs sayfayı bir kez açıp
 * kaydeder. Dosya yoksa, başka sürümündense, bozuksa ya da ağ yavaşsa dünya eskisi gibi burada kurulur: tek dosyalık sayfa her yerde çalışır.
 *
 * Dosya: 'JFD1', başlığın boyu (u32), başlık { kaynak, seviye, parts: { ad: [baş, boy] } }, parçalar. Her parça deflate ile sıkışmış bir core/paket.js ağacıdır.
 */
const MAGIC = 0x3144464a, SLOW = 7000; // ms: dosyanın inmesi bundan uzun sürecekse beklenmez
/** Pişirme kaydı: tools/pisir.mjs sayfayı __pisir nesnesiyle açar, dünya kurulurken her parça oraya da yazılır. */
const tape = globalThis.__pisir || null;
export const baking = !!tape;
/** Parçayı pişirme kaydına kopyalar, değeri geri verir. */
export function keep(name, value) { if (tape) tape[name] = structuredClone(value); return value; }

/** Sayfanın kendisi ne hızla indi (bayt/ms)? Bilinmiyorsa 0. */
function speed() { const n = performance.getEntriesByType?.('navigation')[0]; return n?.transferSize > 1e6 && n.responseEnd > n.responseStart ? n.transferSize / (n.responseEnd - n.responseStart) : 0; }
const stamp = () => document.querySelector('meta[name=kaynak]')?.content || '';

async function load(level) {
  const file = await fetch(new URL(`dunya-${level}.bin`, document.baseURI)); if (!file.ok) return null;
  const size = +file.headers.get('content-length') || 0, v = speed(); if (v && size / v > SLOW) { file.body?.cancel(); return null; }
  const all = await file.arrayBuffer(), view = new DataView(all); if (all.byteLength < 12 || view.getUint32(0, true) !== MAGIC) return null;
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(all, 8, view.getUint32(4, true)))), base = 8 + view.getUint32(4, true); if (head.kaynak !== stamp() || head.seviye !== level) return null;
  // Parçalar iki işçiye, sıradaki en iri parça o an daha az yükü olana verilir
  const crew = [openWorker(code), openWorker(code)], load = [0, 0], out = {};
  try {
    await Promise.all(Object.entries(head.parts).sort((a, b) => b[1][2] - a[1][2]).map(async ([name, [at, n, raw]]) => {
      const w = load[0] <= load[1] ? 0 : 1; load[w] += raw; const u = new Uint8Array(all.slice(base + at, base + at + n)), r = await crew[w].run('ac', u, [u.buffer]); if (!r) throw new Error('açılamadı: ' + name); out[name] = r;
    }));
  } finally { for (const w of crew) w.close(); } return out;
}
/** Paketi ister; parçaları açılınca { ad: ağaç }, kullanılamıyorsa null verir. Hata vermez. */
export async function openBaked(level) {
  if (tape || (level !== 'low' && level !== 'mid') || !globalThis.DecompressionStream || !/^http/.test(location.protocol)) return null;
  try { const r = await load(level); performance.mark('jf:pismis ' + (r ? 'hazır' : 'yok')); return r; } catch (e) { console.warn('[pişmiş dünya]', e.message); return null; }
}
