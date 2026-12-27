// Bisikletleri ürün fotoğrafı gibi beyaz zeminde çizer: her göze bir bisiklet. Oyuncunun gönderdiği resimle aynı açı: "foto" kamerası.
//   node dev/bike-foto.mjs cikti.png '{"bikes":["firtina",{"bike":"ida","paint":"p_mat"}],"cams":["foto","sag"]}' [--cell 573x349]
// Alanlar: bikes (katalog kimliği ya da kuşanım; "hepsi": hepsi) · cams (ad ya da [göz, hedef, açı]; adlar bike-foto.js CAMS) · cols · lv high|mid|low · game true (oyundaki düzey) · lod 1 (uzak)
//   parca 'fork': yalnız o takım (çatal dik durur, dingil hizası başlangıçta)
//   motion (update alanları) · bg, sun, env, exp (ışık) · room true (three'nin odası)
import { spawnSync } from 'node:child_process';
import { rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const ALL = ['firtina', 'kasirga', 'ida', 'kackar', 'boran', 'devran', 'yaman', 'lodos', 'sis', 'kartal', 'sahin', 'poyraz', 'taklaci', 'keci', 'cakal', 'yoruk', 'marti', 'kaya', 'ari'];
const [out, json = '{}', ...rest] = process.argv.slice(2), Q = JSON.parse(json); if (!Q.bikes || Q.bikes === 'hepsi') Q.bikes = ALL; Q.cams ||= ['foto']; if (Q.cams.length === 1) Q.cols ||= Math.min(4, Q.bikes.length); Q.cols ||= Q.cams.length;
const i = rest.indexOf('--cell'), [w, h] = (i < 0 ? '573x349' : rest[i + 1]).split('x').map(Number), rows = Math.ceil(Q.bikes.length * Q.cams.length / Q.cols), tmp = resolve('.preview', `foto-${process.pid}.js`);
writeFileSync(tmp, `import run from ${JSON.stringify(resolve('dev/bike-foto.js'))};\nexport default a => run({ ...a, Q: ${JSON.stringify(Q)} });\n`);
const r = spawnSync('node', ['tools/preview.mjs', tmp, out, '--size', `${w * Q.cols}x${h * rows}`, '--timeout', '400'], { encoding: 'utf8' }); rmSync(tmp, { force: true });
console.log((r.stdout + r.stderr).split('\n').filter(l => l && !/GPU stall|GL Driver/.test(l)).slice(0, 40).join('\n')); process.exit(r.status);
