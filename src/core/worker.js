/**
 * Arka plan işçisi: açılıştaki ağır hesap ana iş parçacığını meşgul etmeden ayrı çekirdekte yapılır. code: `import kod from './x.js?isci'`; tek dosyalı sayfada işçinin yazısı, uygulamada dosyasının adı.
 * Dosya okunup yine yazıdan kurulur: iki kabukta da yolu aynıdır, sayfanın öteki dosyalarını okuyan yol. O sırada verilen işler sırada bekler.
 * Erken açılmalıdır: tarayıcı işçiyi ancak ana iş parçacığı soluk alınca başlatır, açılmış işçiye verilen iş ise hemen yürür. İşler sırayla yapılır.
 * Arızanın nedeni konsola hata olarak yazılır (telefonda logcat'e düşer). run(ad, iş, aktarılan): sonucun sözü. aktarılan: kopyalanmadan geçen tamponlar; gönderenin elinde boşalırlar. İşçi açılamaz, hata verir ya da susarsa null gelir; o zaman işi çağıran yapar. Oyun her durumda açılır.
 */
const FILE = /^veri\/[\w-]+\.js$/, texts = {};
const read = name => texts[name] ||= fetch(name).then(r => { if (!r.ok) throw new Error(name + ' yok'); return r.text(); });
export function openWorker(code, { start = 4000, max = 25000 } = {}) {
  let w = null, url = null, t = 0, alive = false; const queue = [];
  const close = why => { if (why) console.error(`[işçi] ${why}; ${queue.length} iş ana iş parçacığında yapılacak`); clearTimeout(t); w?.terminate(); w = null; if (url) URL.revokeObjectURL(url); url = null; for (const done of queue.splice(0)) done(null); };
  // Bekçi: iş beklerken işçiden ses çıkmazsa (sessizce engellenen blob, ölen süreç). Ana parçacık o sırada meşgul olabilir; sıradaki ileti süre dolduktan sonra da bir tur beklenir.
  const watch = () => { clearTimeout(t); if (queue.length) t = setTimeout(() => { t = setTimeout(close, 300, alive ? 'yanıt gelmedi' : 'başlamadı'); }, alive ? max : start); };
  const open = text => {
    try {
      url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' })); w = new Worker(url);
      w.onmessage = e => { alive = true; if (e.data !== 'hazir') queue.shift()?.(e.data); watch(); }; w.onerror = w.onmessageerror = e => { e.preventDefault?.(); close(`hata verdi: ${e.message || e.type}`); };
    } catch (e) { close(`açılamadı: ${e.message}`); }
  };
  if (code && typeof Worker !== 'undefined') {
    if (!FILE.test(code)) open(code);
    else {
      const jobs = []; w = { postMessage: (...a) => jobs.push(a), terminate() { w = null; } }; const box = w; // dosya gelene dek işler burada bekler
      read(code).then(text => { if (w !== box) return; open(text); for (const a of jobs) { if (!w) break; w.postMessage(...a); } }, e => { if (w === box) close(`okunamadı: ${e.message}`); });
    }
  }
  return { close: () => close(), run: (name, job, move = []) => new Promise(done => { if (!w) return done(null); queue.push(done); try { w.postMessage({ name, job }, move); watch(); } catch (e) { close(`iş gönderilemedi: ${e.message}`); } }) };
}
/** İşçi tarafı. works: { ad: [iş(girdi) → sonuç, sonuç → kopyalanmadan aktarılacak tamponlar] }. */
export function serve(works) {
  self.onmessage = ({ data: { name, job } }) => { const [work, buffers] = works[name], r = work(job); self.postMessage(r, buffers(r)); }; self.postMessage('hazir');
}
