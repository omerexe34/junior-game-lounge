// assets/models içindeki paketlerin içe aktarma listesini yazar: src/models2/packs.js (yeni paket eklenince çalıştır)
import { readdirSync, writeFileSync, existsSync } from 'node:fs';
const root = new URL('../../', import.meta.url), dir = existsSync(new URL('src/models2/pack.js', root)) ? 'models2' : 'models', names = readdirSync(new URL('assets/models/', root)).filter(f => f.endsWith('.bin')).map(f => f.slice(0, -4)).sort();
writeFileSync(new URL(`src/${dir}/packs.js`, root), `/** Üretilmiş dosya: node tools/models/packs.mjs. Model paketleri; ilk istendiğinde açılır. */
import { Pack } from './pack.js';
${names.map(n => `import ${n} from '../../assets/models/${n}.bin';`).join('\n')}
const BYTES = { ${names.join(', ')} }, OPEN = {};
/** Paket yoksa boş paket döner: eksik parça uyarıyla atlanır, oyun çalışmayı sürdürür. */
export const pack = name => OPEN[name] || (OPEN[name] = BYTES[name] ? new Pack(BYTES[name]) : { mats: [], meta: {}, parts: {}, has: () => false, get: () => null });
export const packNames = Object.keys(BYTES);
`); console.log(names.join(' '));
