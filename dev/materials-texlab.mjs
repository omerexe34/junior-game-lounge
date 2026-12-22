// Doku süresi ve ortalama renkler: node dev/materials-texlab.mjs [boy]
import { makeTexture, makeLeafCard, makeMacro, makeWater, TEXTURE_NAMES } from '../src/world/textures.js';
const S = +(process.argv[2] || 512); let tot = 0;
for (const n of TEXTURE_NAMES) { const t = performance.now(), r = makeTexture(n, S), dt = performance.now() - t; tot += dt; const a = [0, 0, 0, 0]; for (let i = 0; i < r.albedo.length; i++) a[i & 3] += r.albedo[i]; console.log(n.padEnd(10), dt.toFixed(0).padStart(5), 'ms  ort #' + a.slice(0, 3).map(v => Math.round(v / (S * S)).toString(16).padStart(2, '0')).join('')); }
for (const f of [makeLeafCard, () => makeMacro(), () => makeWater()]) { const t = performance.now(); f(S); tot += performance.now() - t; console.log(f.name || 'yardımcı', (performance.now() - t).toFixed(0)); }
console.log('toplam', tot.toFixed(0), 'ms');
