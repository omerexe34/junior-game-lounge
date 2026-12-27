// Modelleri oyunun kendi çizim hattında gösterir (sürücü + bisiklet), birden çok kamerayı tek resimde.
//   node tools/models/look.mjs cikti.png '{"wear":{"helmet":"he_dh"},"cams":["on","bas",[[1,1,1],[0,1,0],30]]}' [--cell 520x520]
// Alanlar: wear {slot: katalog kimliği} · sets [wear...] yan yana · pro true (dolu kuşanım) · cams [ad | [göz, hedef, görüş açısı]] (adlar: look-scene.js CAMS) · cols · lv high|mid|low · game true (oyundaki düzey)
//   head true (yalnız kask, gözlük, yüz; ürün kameraları kYan kOn kCephe kArka kSirt kUst; her kuşanım bir satır) · grid true (kuşanım x kamera) · yuz false (baş çizilmez) · env, sunK (çevre ve güneş gücü)
//   bike/rider/floor false · bind true (bağlama duruşu) · pose, motion (update alanları) · poses [pose...] (kuşanım başına) · adim (duruşa yerleşme karesi) · look {skin, hair, eyes} · bg, sun · hero true|[dolgu, kenar] (oyundaki kahraman ışığı) · dbg (parça gölgelendiriciye eklenecek satır; ör. "outgoingLight = normal * .5 + .5;")
import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const [out, json = '{}', ...rest] = process.argv.slice(2), Q = JSON.parse(json); Q.cams ||= ['on', 'arka']; const i = rest.indexOf('--cell'), [w, h] = (i < 0 ? '560x560' : rest[i + 1]).split('x').map(Number), grid = Q.head || Q.grid, n = Q.cams.length * (grid ? (Q.sets || [0]).length : 1), cols = Q.cols || (grid ? Q.cams.length : Math.min(n, 3)), rows = Math.ceil(n / cols);
const tmp = resolve('.preview', `look-${process.pid}.js`); writeFileSync(tmp, `import run from ${JSON.stringify(resolve('tools/models/look-scene.js'))};\nexport default a => run({ ...a, Q: ${JSON.stringify(Q)} });\n`);
const r = spawnSync('node', ['tools/preview.mjs', tmp, out, '--size', `${w * cols}x${h * rows}`], { encoding: 'utf8' }); rmSync(tmp, { force: true });
console.log((r.stdout + r.stderr).split('\n').filter(l => l && !/GPU stall/.test(l)).slice(0, 14).join('\n')); process.exit(r.status);
