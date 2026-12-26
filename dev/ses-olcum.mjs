/**
 * Ses yüksekliği ölçümü: her olayın ve zeminin K ağırlıklı yüksekliği (LUFS), kulaklıkta ve telefon hoparlöründe
 * (420 Hz altını çalamayan küçük hoparlör benzetimi). node dev/ses-olcum.mjs [kazanç=1.4] [--kisa]
 * İlk satırlar "sürerken": olay anı, öncesindeki sürüş uğultusundan kaç dB yukarıda. 6 dB altı telefonda seçilmez.
 * Kazanç: telefonda 1.4 (audio.js), bilgisayarda 1.
 */
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), esbuild = req('esbuild'), { chromium } = req('playwright'), gain = +process.argv[2] || 1.4, short = process.argv.includes('--kisa');

const PAGE = `
import { render } from './audio-engine.js';
const SR = 44100, F = 1 / 60, at = (t, a) => t >= a && t < a + F - 1e-6, ev = (name, d, k = 0.6) => (t, P, bus) => { if (at(t, k)) bus.emit(name, d); };
const still = fn => (t, P, bus, E) => { P.speed = 0; P.pos.x = 1e4; fn?.(t, P, bus, E); }, ride = (v, mat, fn) => (t, P, bus, E) => { P.speed = v; P.mat = mat; fn?.(t, P, bus, E); };
async function weigh(d, phone) {
  const c = new OfflineAudioContext(1, d.length, SR), b = c.createBuffer(1, d.length, SR), s = c.createBufferSource(); b.copyToChannel(d, 0); s.buffer = b; let n = s;
  const f = (type, fr, q, g) => { const x = c.createBiquadFilter(); x.type = type; x.frequency.value = fr; if (q) x.Q.value = q; if (g) x.gain.value = g; n.connect(x); n = x; };
  if (phone) { f('highpass', 420, -5.33); f('highpass', 420, 2.32); f('lowpass', 12000, -3); } f('highshelf', 1681, 0, 4); f('highpass', 38, -6); n.connect(c.destination); s.start();
  const o = (await c.startRendering()).getChannelData(0), P = new Float64Array(o.length + 1); for (let i = 0; i < o.length; i++) P[i + 1] = P[i] + o[i] * o[i]; return (a, z) => { const i = Math.round(a * SR), j = Math.min(o.length, Math.round(z * SR)); return (P[j] - P[i]) / (j - i); };
}
const db = x => -0.691 + 10 * Math.log10(x + 1e-12), top = (E, a, z, w) => { let m = 0; for (let t = a; t + w <= z; t += 0.01) m = Math.max(m, E(t, t + w)); return m; };
const OVER = [['parke 8 + iniş', 8, 'cobble', 'land', { airTime: 0.8, impact: 6, quality: 'clean' }], ['parke 12 + iniş', 12, 'cobble', 'land', { airTime: 0.8, impact: 8, quality: 'clean' }], ['toprak 10 + iniş', 10, 'dirt', 'land', { airTime: 0.8, impact: 8, quality: 'clean' }], ['parke 8 + zıplama', 8, 'cobble', 'jump', { k: 1 }],
  ['parke 8 + çarpma', 8, 'cobble', 'bump', { impact: 5 }], ['parke 8 + para', 8, 'cobble', 'money', { amount: 150 }], ['parke 8 + hareket', 8, 'cobble', 'combo', { state: 'add', items: [1, 2], total: 300, mult: 2 }], ['parke 8 + halka 3', 8, 'cobble', 'chain', { phase: 'link', n: 3 }]];
const ALONE = [['ortam', 4, still()], ...[['cobble', 4], ['cobble', 8], ['cobble', 13], ['asphalt', 8], ['stone', 8], ['dirt', 10], ['trail', 10], ['gravel', 10], ['grass', 10], ['rock', 10], ['wood', 8], ['metal', 8], ['tile', 8], ['sand', 6]].map(([m, v]) => [m + ' ' + v + ' m/s', 3, ride(v, m)]), ['merdiven 8 m/s', 3, (t, P) => { P.speed = 8; P.mat = 'stone'; P.onStairs = true; }],
  ['iniş temiz', 1.8, still(ev('land', { airTime: 0.8, impact: 6, quality: 'clean' }))], ['iniş sert', 1.8, still(ev('land', { airTime: 1.2, impact: 12, quality: 'sketchy' }))], ['kaza', 3, still(ev('crash', { impact: 9 }))], ['suya düşme', 2.5, still(ev('splash', {}))], ['para', 1.8, still(ev('money', { amount: 150 }))], ['transfer', 4, still(ev('transfer', {}))], ...[1, 3, 8].map(n => ['halka ' + n, 2.5, still(ev('chain', { phase: 'link', n }))]), ['zincir sonu', 2.5, still(ev('chain', { phase: 'end', n: 8, money: 231 }))],
  ['altın madalya', 5, still(ev('mission', { state: 'win', medal: 'gold' }))], ['seviye', 4, still(ev('level', {}))], ['düğme', 1.2, still(ev('ui', { name: 'click' }))], ['satın alma', 1.8, still(ev('buy', {}))]];
window.go = async (boost, short) => {
  const out = []; for (const [n, v, m, name, d] of OVER) { const r = await render(2.6, ride(v, m, ev(name, d, 1.5)), { boost }), q = []; for (const phone of [false, true]) { const E = await weigh(r.d, phone); q.push(10 * Math.log10(top(E, 1.5, 1.98, 0.08) / E(0.6, 1.45))); } out.push([n, r.pk, ...q]); } if (short) return out; out.push(null);
  for (const [n, s, f] of ALONE) { const r = await render(s, f, { boost }), q = []; for (const phone of [false, true]) q.push(db(top(await weigh(r.d, phone), 0, s, 0.4))); out.push([n + (r.bad ? ' NaN!' : ''), r.pk, ...q]); }
  for (const k of [0, 0.5, 1]) { const r = await render(16, (t, P, b, E) => { P.speed = k * 16; P.paused = !k; E.M.world.value = 0; }, { music: 0.5, sound: 0.0001, seed: 1, boost }), q = []; for (const phone of [false, true]) q.push(db((await weigh(r.d, phone))(0, 16))); out.push(['müzik ' + k, r.pk, ...q]); } return out;
};`;
const js = await esbuild.build({ stdin: { contents: PAGE, resolveDir: import.meta.dirname }, bundle: true, loader: { '.bin': 'base64' }, write: false, format: 'iife', logLevel: 'error' }), browser = await chromium.launch(), page = await browser.newPage();
page.on('pageerror', e => console.log('HATA', e.message)); await page.setContent('<canvas></canvas>'); await page.addScriptTag({ content: js.outputFiles[0].text });
const head = u => console.log('\n' + u.padEnd(20), 'tepe', 'kulaklık', ' telefon'); head(`sürerken (dB fark)`);
for (const r of await page.evaluate(([g, s]) => window.go(g, s), [gain, short])) r ? console.log(r[0].padEnd(20), r[1].toFixed(2), r[2].toFixed(1).padStart(8), r[3].toFixed(1).padStart(8)) : head('tek başına (LUFS)');
await browser.close();
