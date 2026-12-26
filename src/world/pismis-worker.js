import { decode } from '../core/paket.js';
import { meshBuffers, regrow } from './terrain-set.js';
/**
 * Pişmiş dünyanın (pismis.js) parçalarını açar: deflate, sonra sayı paketi. Ağacın dizileri kopyalanmadan geçer; bozuk parçanın yanıtı null'dur. Yanıtlar iş sırasıyla döner (core/worker.js openWorker öyle bekler): bir parça bitmeden sonraki açılmaz.
 * Arazinin tohumu işçide de kalır; ağları en son, 'ag' işiyle örülür: dünya o sırada kurulmaya başlamıştır.
 */
let turn = Promise.resolve(), land = null;
async function open(bytes) {
  try {
    if (bytes === 'ag') { const meshes = regrow(land); land = null; return self.postMessage(meshes, meshBuffers(meshes)); }
    const { tree, arrays } = decode(new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer())); if (tree.cuts) land = tree; self.postMessage(tree, tree.cuts ? [] : arrays.map(a => a.buffer));
  } catch { self.postMessage(null); }
}
self.onmessage = ({ data }) => { turn = turn.then(() => open(data.job)); }; self.postMessage('hazir');
