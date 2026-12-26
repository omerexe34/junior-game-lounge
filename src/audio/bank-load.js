import { rng } from '../core/math.js';
import { makeDsp } from './dsp.js';
import { HITS, LOOPS, makeBank, renderHit, renderLoop } from './bank.js';
import { makeOrnek, openPack } from './ornek.js';
import { fromBase64 } from '../models/inflate.js';
import { stocked } from '../core/crate.js';
import data from '../../assets/ses.bin';
/**
 * Ses bankasını oyun ipini hiç meşgul etmeden doldurur. Sentez toplamda telefonda 4-5 saniye sürer, yalnız deniz döngüsü bir saniyedir;
 * oyun içinde yapılsaydı görüntü donardı. İşçi, dsp.js ve bank.js'in kendi kaynağından kurulur (tek dosyalık yapıda ayrı dosya yok).
 * Gerçek kaydı olan sesler (ornek.js) üretilmez, paketten açılır: hem daha iyi hem daha çabuktur.
 * İşçi açılamazsa step() aynı işi kare kare burada yapar.
 */
const LONG = ['cricket', 'cicada', 'trees', 'town', 'sea']; // kare arasına sığmayacak uzunlukta olanlar

/** Üretim sırası: önce ara yüz ve bisiklet, sonra müzik, en son uzun ortam döngüleri. [anahtar, ad, varyant (-1: döngü)] */
export function bankOrder() {
  const first = ['tik', 'ac', 'kapat', 'tahta', 'stepHard', 'hop', 'soft', 'land', 'tac', 'toc', 'ta', 'chain', 'takir', 'pof', 'psss', 'tok', 'gum', 'tugon', 'tugar', 'ahson', 'ahsar', 'izgon', 'izgar', 'devir', 'gec', 'cin', 'savur', 'kick', 'rim', 'shaker', 'saz1', 'saz2', 'saz3', 'saz4', 'saz0', 'saz5'];
  const hits = [...first, ...Object.keys(HITS).filter(n => !first.includes(n))], loops = Object.keys(LOOPS).filter(n => !LONG.includes(n)), out = [];
  const hit = n => { for (let i = 0; i < HITS[n][0]; i++) out.push([n + i, n, i]); }, loop = n => out.push([n, n, -1]);
  hits.slice(0, first.length).forEach(hit); loops.forEach(loop); hits.slice(first.length).forEach(hit); LONG.forEach(loop); return out;
}

/** İşçide çalışır; dışarıdan yalnız kendisine verilenleri bilir. */
function serve(bank, open, scope) {
  scope.onmessage = e => { const P = e.data.pack && open(e.data.pack); for (const [key, name, i] of e.data.list) { const d = P?.has(key) ? P.get(key) : i < 0 ? bank.renderLoop(name) : bank.renderHit(name, i); scope.postMessage([key, d], [d.buffer]); } scope.postMessage(null); };
}
export const workerSource = () => `"use strict";(${serve})((${makeBank})((${makeDsp})(),${rng}),(${makeOrnek})(),self);`;

/**
 * { take(anahtar): hazır örnek ya da null (bir kez verilir), step(ms, molada mı): işçi yoksa burada üretir, done }
 */
export function loadBank() {
  let raw = null, pack = null;
  const ready = new Map(), store = { left: bankOrder(), done: false, take(k) { const d = ready.get(k); if (d) ready.delete(k); return d || null; }, step() {} };
  const here = () => { // işçisiz yol
    try { pack = raw && openPack(raw); } catch { pack = null; }
    store.step = (ms, calm) => {
      const t = performance.now();
      while (store.left.length && performance.now() - t < ms) { const [k, n, i] = store.left[0]; if (!calm && LONG.includes(n)) return; store.left.shift(); ready.set(k, pack?.has(k) ? pack.get(k) : i < 0 ? renderLoop(n) : renderHit(n, i)); }
      store.done = !store.left.length;
    };
  };
  let worker = null; const got = new Set(), fall = () => { worker?.terminate(); worker = null; store.left = store.left.filter(q => !got.has(q[0])); here(); };
  const start = () => { try {
    try { raw = fromBase64(data); if (!openPack(raw).has('tac0')) raw = null; } catch { raw = null; } // paket açılmazsa hepsi sentez
    const url = URL.createObjectURL(new Blob([workerSource()], { type: 'text/javascript' })); worker = new Worker(url);
    worker.onerror = e => { e.preventDefault?.(); fall(); };
    worker.onmessage = ({ data }) => { if (data) { ready.set(data[0], data[1]); got.add(data[0]); return; } store.done = true; store.left = []; worker.terminate(); worker = null; URL.revokeObjectURL(url); };
    worker.postMessage({ list: store.left, pack: raw }); const mute = () => { if (worker && !got.size) fall(); }; setTimeout(() => setTimeout(mute, 500), 12000); // bekçi: ses vermeyen işçi bırakılır, örnekler burada üretilir
  } catch { fall(); } };
  if (globalThis.__veri) stocked.then(start, start); else start(); // uygulamada paketler ayrı dosyadır: inmesi beklenir
  return store;
}
