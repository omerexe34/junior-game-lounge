// Gizlilik metninin mağaza klasöründeki kopyası: sunucunun /privacy sayfasıyla aynıdır (server/src/pages.js). Metin değişince: node tools/android/gizlilik.mjs
import { writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url'; import { ROOT } from '../build.mjs'; import { deletePage, privacy } from '../../server/src/pages.js';
export const PAGES = { 'gizlilik.html': privacy('', 30), 'hesap-silme.html': deletePage() }; // 30: bedava sunucunun yedekleri 30 gün durur
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) for (const [f, text] of Object.entries(PAGES)) writeFileSync(join(ROOT, 'magaza', f), text + '\n');
