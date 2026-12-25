import { decode } from '../core/paket.js';
import { regrow, terrainBuffers } from './terrain-set.js';
/** Pişmiş dünyanın (pismis.js) parçalarını açar: deflate, sonra sayı paketi; arazinin ağları tohumundan burada örülür. Ağacın dizileri kopyalanmadan geçer; bozuk parçanın yanıtı null'dur. Yanıtlar iş sırasıyla döner (core/worker.js openWorker öyle bekler): bir parça bitmeden sonraki açılmaz. */
let turn = Promise.resolve();
async function open(bytes) {
  try { const { tree, arrays } = decode(new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())); if (!tree.cuts) return self.postMessage(tree, arrays.map(a => a.buffer)); const land = regrow(tree); self.postMessage(land, terrainBuffers(land)); } catch { self.postMessage(null); }
}
self.onmessage = ({ data }) => { turn = turn.then(() => open(data.job)); }; self.postMessage('hazir');
