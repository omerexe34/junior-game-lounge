import { Worker } from 'node:worker_threads';

// Metin olarak durur: tek dosyaya paketlenen sunucuda ayrı bir işçi dosyası olmaz
const CODE = `
const { workerData: { beat, file } } = require('node:worker_threads'), { DatabaseSync } = require('node:sqlite'), db = new DatabaseSync(file); let last = -1, still = 0; db.exec('PRAGMA busy_timeout = 1000');
setInterval(() => {
  const n = Atomics.load(beat, 0); still = n === last ? still + 1 : 0; last = n; if (still > 5) { require('node:fs').writeSync(2, 'Sunucu 30 saniyedir yanıt vermiyor, yeniden başlatılıyor\\n'); process.kill(process.pid, 'SIGKILL'); }
  try { db.exec('PRAGMA wal_checkpoint(PASSIVE)'); } catch (e) { require('node:fs').writeSync(2, 'veritabanı: ' + e.message + '\\n'); }
}, 5000);`;
/**
 * Ayrı iş parçasında iki iş: biriken yazıları veritabanı dosyasına işler (disk beklenirken odalar durmasın) ve asıl iş parçası takılırsa süreci bitirir; systemd yeniden başlatır.
 */
export function startHelper(file) {
  const beat = new Int32Array(new SharedArrayBuffer(4)), w = new Worker(CODE, { eval: true, workerData: { beat, file } }), timer = setInterval(() => Atomics.add(beat, 0, 1), 1000); w.on('error', e => console.error('yardımcı', e.message)); return { stop() { clearInterval(timer); return w.terminate(); } };
}
