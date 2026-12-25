import { decode } from '../core/paket.js';
import { serve } from '../core/worker.js';
/** Pişmiş dünyanın (pismis.js) bir parçasını açar: deflate, sonra sayı paketi. Dönen ağacın dizileri kopyalanmadan geçer. */
let arrays = [];
async function open(bytes) { const u = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer()), r = decode(u); arrays = r.arrays; return r.tree; }
serve({ ac: [open, () => arrays.map(a => a.buffer)] });
