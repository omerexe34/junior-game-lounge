import { decode } from '../core/paket.js';
/** Pişmiş dünyanın (pismis.js) parçalarını açar: deflate, sonra sayı paketi. Ağacın dizileri kopyalanmadan geçer. Yanıtlar iş sırasıyla döner (core/worker.js openWorker öyle bekler): bir parça bitmeden sonraki açılmaz. */
let turn = Promise.resolve();
async function open(bytes) {
  const { tree, arrays } = decode(new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())); self.postMessage(tree, arrays.map(a => a.buffer));
}
self.onmessage = ({ data }) => { turn = turn.then(() => open(data.job)).catch(e => setTimeout(() => { throw e; })); }; // bozuk parça: hata işçinin dışına çıkar, paket bütünüyle bırakılır
self.postMessage('hazir');
