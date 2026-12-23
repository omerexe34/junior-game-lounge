/**
 * Tek işlik işçi: açılıştaki ağır hesap ana iş parçacığını meşgul etmeden ayrı çekirdekte yapılır. code: `import kod from './x.js?isci'` yazısı.
 * Dönen söz işin sonucudur. İşçi açılamaz, hata verir ya da susarsa null gelir; o zaman aynı işi çağıran yapar. Oyun her durumda açılır.
 */
export function runWorker(code, job, { start = 4000, max = 25000 } = {}) {
  if (!code || typeof Worker === 'undefined') return Promise.resolve(null);
  return new Promise(done => {
    let w = null, url = null, t = 0; const end = r => { clearTimeout(t); w?.terminate(); w = null; if (url) URL.revokeObjectURL(url); url = null; done(r); };
    // Bekçi: işçi ses vermezse (sessizce engellenen blob, ölen süreç). Ana parçacık o sırada meşgul olabilir; sıradaki ileti süre dolduktan sonra da bir tur beklenir.
    const watch = ms => { clearTimeout(t); t = setTimeout(() => { t = setTimeout(() => end(null), 300); }, ms); };
    try {
      url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); w = new Worker(url);
      w.onmessage = e => (e.data === 'basladi' ? watch(max) : end(e.data)); w.onerror = w.onmessageerror = e => { e.preventDefault?.(); end(null); }; w.postMessage(job); watch(start);
    } catch { end(null); }
  });
}
/** İşçi tarafı. buffers(sonuç): kopyalanmadan aktarılacak tamponlar. */
export function serve(work, buffers) { self.onmessage = e => { self.postMessage('basladi'); const r = work(e.data); self.postMessage(r, buffers(r)); }; }
