// Derlenen oyun (tools/build.mjs): tek dosyalık sayfanın veri kutuları ve uygulama klasörünün dosyaları yerinde mi, betik küçük mü, sınırlar aşılmıyor mu
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bundle, bundleApp, sourceStamp } from '../tools/build.mjs';

const page = await bundle(), start = page.lastIndexOf('<script type="module">'), js = page.slice(start), boxes = [...page.matchAll(/<script type="text\/plain" id="([\w-]+)">([^<]*)<\/script>/g)];
test('model paketleri ve resimler betiğin dışında, okunan her kutu sayfada bir kez var', () => {
  const read = [...js.matchAll(/\b[\w$]+\("(assets-[\w-]+|src-[\w-]+-(?:webp|bin|png|jpg|js))"\)/g)].map(m => m[1]), have = boxes.map(b => b[1]); assert.ok(have.length > 30, `${have.length} kutu`);
  assert.deepEqual([...new Set(read)].sort(), [...have].sort()); assert.equal(new Set(have).size, have.length); assert.ok(boxes.every(b => b.index < start), 'kutular betikten önce gelir: betik koşarken hazırdırlar');
  assert.ok(Buffer.from(boxes.find(b => b[1] === 'assets-park-bin')[2], 'base64').equals(readFileSync(new URL('../assets/park.bin', import.meta.url))), 'içerik dosyayla aynı');
});
test('betik küçük ve düz ASCII (tarayıcı iki katı bellek ayırmasın), tek dosyalık sayfa (yalnız sınama aracı) 38 MB altında (uygulama veriyi ayrı dosyalardan okur), dışarıdan bir şey istemez', () => {
  // Sınır 27 Aralık'ta 3,6 MB oldu: kameralar, ekipman, oturma, kırılma, aktarıcılar ve uzaktaki kalabalık gerçek koddur (three.js 730 KB, işçilerin kopyası 270 KB). Uygulamada işçiler ayrı dosyadadır, oradaki sınır aşağıda.
  assert.ok(js.length < 3.6e6, `betik ${js.length}`); assert.ok(!/[^\x00-\x7f]/.test(js), 'betikte ASCII dışı harf'); assert.ok(Buffer.byteLength(page) < 38 * 1024 * 1024, `sayfa ${Buffer.byteLength(page)}`);
  assert.equal(/<(?:script|link|img)[^>]+(?:src|href)="(?!data:)/.test(page), false); assert.match(page, /<meta name="kaynak" content="[0-9a-f]{16}">/);
});
test('uygulama klasörü: sayfa küçük, betiğin okuduğu her dosya yerinde, fazlası yok, içerik kaynaktakiyle aynı', async () => {
  const app = await bundleApp(), html = app['index.html'].toString(), code = app['oyun.js'].toString('latin1'), names = Object.keys(app).filter(n => n.startsWith('veri/') && !n.startsWith('veri/acilis-'));
  const words = boxes.filter(b => b[1].startsWith('src-i18n-')), small = words.reduce((h, b) => h.replace(b[0], ''), html); assert.ok(small.length < 230e3, `sayfa ${small.length}`); assert.ok(html.includes(`<meta name="kaynak" content="${sourceStamp()}">`)); assert.equal(html.match(/<script type="module" src="oyun\.js">/g)?.length, 1); assert.equal(/type="text\/plain"/.test(small), false, 'sayfada dil tablolarından başka kutu kalmadı');
  const early = html.lastIndexOf('<script>'), start = html.indexOf('<script type="module"'); assert.ok(html.slice(early, start).includes('__dunya') && start - early < 40e3 && code.includes('__dunya'), 'hazır dünyayı betikten önceki küçük betik ister'); assert.ok(html.indexOf('name="kaynak"') < early && html.indexOf('__kart') < early, 'ön denetimden sonra');
  assert.ok(!/[^\x00-\x7f]/.test(code), 'betikte ASCII dışı harf'); assert.deepEqual([...new Set(code.match(/veri\/[\w.-]+/g))].sort(), names.sort()); const crew = names.filter(n => n.startsWith('veri/isci-')); assert.equal(names.length - crew.length, boxes.length - words.length, 'iki yerleşimde aynı veri');
  assert.deepEqual(crew.sort(), ['crew', 'far', 'pismis'].map(n => `veri/isci-${n}-worker.js`)); assert.ok(app['oyun.js'].length < 3.35e6, `işçiler ana betikte değil: ${app['oyun.js'].length}`); for (const n of crew) assert.ok(app[n].length > 5e3 && /onmessage/.test(app[n]) && !/[^\x00-\x7f]/.test(app[n].toString('latin1')), n);
  assert.deepEqual(JSON.parse(/__veri=\{\};(\[[^\]]*\])/.exec(html)[1]), names.filter(n => n.endsWith('.bin')), 'paketleri sayfanın başı ister');
  const first = Object.keys(app).filter(n => n.startsWith('veri/acilis-')); assert.ok(first.length >= 1 && first.every(n => html.includes(`"src":"${n}"`) && app[n].length < 420e3), 'yükleme resimleri sayfanın yanında, her açılışta biri okunur'); assert.ok(JSON.parse(/var R = (\[.*?\]),/.exec(html)[1]).every(q => q.on.length < 700 && /^\d+% \d+%$/.test(q.at)), 'küçük hâli sayfanın içinde'); assert.ok(app['veri/models-kask.bin'].equals(readFileSync(new URL('../assets/models/kask.bin', import.meta.url)))); assert.ok(app['veri/halk.webp'].equals(readFileSync(new URL('../assets/halk.webp', import.meta.url))));
});
// Yayından önce: YAYIN=1 npm test. Geliştirirken eski olması olağandır.
test('kökteki index.html şimdiki kaynaklardan üretilmiş', { skip: !process.env.YAYIN && 'yalnız yayından önce (YAYIN=1)' }, () => {
  const root = readFileSync(new URL('../index.html', import.meta.url), 'utf8'); assert.equal(/<meta name="kaynak" content="(\w+)">/.exec(root)?.[1], sourceStamp(), 'npm run build çalıştır, index.html dosyasını kaydet');
});
