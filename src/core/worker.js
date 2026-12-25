/**
 * Arka plan işçisi: açılıştaki ağır hesap ana iş parçacığını meşgul etmeden ayrı çekirdekte yapılır. code: `import kod from './x.js?isci'` yazısı.
 * Erken açılmalıdır: tarayıcı işçiyi ancak ana iş parçacığı soluk alınca başlatır, açılmış işçiye verilen iş ise hemen yürür. İşler sırayla yapılır.
 * Arızanın nedeni konsola hata olarak yazılır (telefonda logcat'e düşer). run(ad, iş, aktarılan): sonucun sözü. aktarılan: kopyalanmadan geçen tamponlar; gönderenin elinde boşalırlar. İşçi açılamaz, hata verir ya da susarsa null gelir; o zaman işi çağıran yapar. Oyun her durumda açılır.
 */
export function openWorker(code, { start = 4000, max = 25000 } = {}) {
  let w = null, url = null, t = 0, alive = false; const queue = [];
  const close = why => { if (why) console.error(`[işçi] ${why}; ${queue.length} iş ana iş parçacığında yapılacak`); clearTimeout(t); w?.terminate(); w = null; if (url) URL.revokeObjectURL(url); url = null; for (const done of queue.splice(0)) done(null); };
  // Bekçi: iş beklerken işçiden ses çıkmazsa (sessizce engellenen blob, ölen süreç). Ana parçacık o sırada meşgul olabilir; sıradaki ileti süre dolduktan sonra da bir tur beklenir.
  const watch = () => { clearTimeout(t); if (queue.length) t = setTimeout(() => { t = setTimeout(close, 300, alive ? 'yanıt gelmedi' : 'başlamadı'); }, alive ? max : start); };
  if (code && typeof Worker !== 'undefined') {
    try {
      url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); w = new Worker(url);
      w.onmessage = e => { alive = true; if (e.data !== 'hazir') queue.shift()?.(e.data); watch(); }; w.onerror = w.onmessageerror = e => { e.preventDefault?.(); close(`hata verdi: ${e.message || e.type}`); };
    } catch (e) { close(`açılamadı: ${e.message}`); }
  }
  return { close: () => close(), run: (name, job, move = []) => new Promise(done => { if (!w) return done(null); queue.push(done); try { w.postMessage({ name, job }, move); watch(); } catch (e) { close(`iş gönderilemedi: ${e.message}`); } }) };
}
/** İşçi tarafı. works: { ad: [iş(girdi) → sonuç, sonuç → kopyalanmadan aktarılacak tamponlar] }. */
export function serve(works) {
  let turn = Promise.resolve(); // yanıtlar iş sırasıyla döner: söz veren iş bitmeden sonraki başlamaz
  self.onmessage = ({ data: { name, job } }) => { turn = turn.then(async () => { const [work, buffers] = works[name], r = await work(job); self.postMessage(r, buffers(r)); }).catch(e => setTimeout(() => { throw e; })); }; self.postMessage('hazir');
}
