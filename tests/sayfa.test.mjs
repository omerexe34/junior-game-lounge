// Derlenen tek dosyalık sayfa (tools/build.mjs): veri kutuları yerinde mi, betik küçük mü, sınırlar aşılmıyor mu
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bundle, sourceStamp } from '../tools/build.mjs';

const page = await bundle(), start = page.lastIndexOf('<script type="module">'), js = page.slice(start), boxes = [...page.matchAll(/<script type="text\/plain" id="([\w-]+)">([^<]*)<\/script>/g)];
test('model paketleri ve resimler betiğin dışında, okunan her kutu sayfada bir kez var', () => {
  const read = [...js.matchAll(/\b[\w$]+\("(assets-[\w-]+|src-[\w-]+-(?:webp|bin|png|jpg|js))"\)/g)].map(m => m[1]), have = boxes.map(b => b[1]); assert.ok(have.length > 30, `${have.length} kutu`);
  assert.deepEqual([...new Set(read)].sort(), [...have].sort()); assert.equal(new Set(have).size, have.length); assert.ok(boxes.every(b => b.index < start), 'kutular betikten önce gelir: betik koşarken hazırdırlar');
  assert.ok(Buffer.from(boxes.find(b => b[1] === 'assets-park-bin')[2], 'base64').equals(readFileSync(new URL('../assets/park.bin', import.meta.url))), 'içerik dosyayla aynı');
});
test('betik küçük ve düz ASCII (tarayıcı iki katı bellek ayırmasın), sayfa 16 MB sınırının altında, dışarıdan bir şey istemez', () => {
  assert.ok(js.length < 2.4e6, `betik ${js.length}`); assert.ok(!/[^\x00-\x7f]/.test(js), 'betikte ASCII dışı harf'); assert.ok(Buffer.byteLength(page) < 16 * 1024 * 1024 - 65536, `sayfa ${Buffer.byteLength(page)}`);
  assert.equal(/<(?:script|link|img)[^>]+(?:src|href)="(?!data:)/.test(page), false); assert.match(page, /<meta name="kaynak" content="[0-9a-f]{16}">/);
});
// Yayından önce: YAYIN=1 npm test. Geliştirirken eski olması olağandır.
test('kökteki index.html şimdiki kaynaklardan üretilmiş', { skip: !process.env.YAYIN && 'yalnız yayından önce (YAYIN=1)' }, () => {
  const root = readFileSync(new URL('../index.html', import.meta.url), 'utf8'); assert.equal(/<meta name="kaynak" content="(\w+)">/.exec(root)?.[1], sourceStamp(), 'npm run build çalıştır, index.html dosyasını kaydet');
});
