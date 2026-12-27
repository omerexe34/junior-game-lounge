// Eksik modülleri vekille doldurup oyunu derler (yalnız arayüz denemesi için): node dev/ui-build.mjs çıktı.html [--sessiz]
import { build } from 'esbuild'; import { readFileSync, writeFileSync, existsSync } from 'node:fs'; import { resolve, dirname } from 'node:path'; import { stil } from '../tools/stil.mjs';
const STUB = { 'life.js': 'export const createLife = () => ({ update() {} });', 'audio.js': 'export const createAudio = () => ({ unlock() {}, update() {}, setVolume() {} });' };
const plugin = { name: 'vekil', setup(b) { b.onResolve({ filter: /(life|audio)\.js$/ }, a => { const p = resolve(dirname(a.importer), a.path); if (existsSync(p) && !(process.argv.includes('--sessiz') && p.endsWith('audio.js'))) return null; console.log('vekil:', a.path); return { path: a.path.split('/').pop(), namespace: 'vekil' }; }); b.onLoad({ filter: /.*/, namespace: 'vekil' }, a => ({ contents: STUB[a.path] })); } };
const r = await build({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', write: false, target: 'es2021', logLevel: 'warning', plugins: [plugin] }), js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
// Harita fotoğrafı ilk gölge çiziminden önce çekiliyor; denemede gölgeyi zorla
const js2 = js.replace('renderer.shadowMap.autoUpdate = false', 'renderer.shadowMap.needsUpdate = true');
writeFileSync(process.argv[2], readFileSync('src/index.html', 'utf8').replace('<!--CSS-->', () => `<style>\n${stil()}\n</style>`).replace('<!--JS-->', () => `<script type="module">\n${js2}\n</script>`));
