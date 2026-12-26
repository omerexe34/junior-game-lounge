/**
 * Sesli film, ikinci adım: dev/arkadas-film.mjs'in kaydından (kayit.json) oyunun bütün sesini işler ve arkadaşın hangi saniyede ne dediğini yazar.
 *   D=<klasör> [DIL=tr] [ARKADAS=0.8: sesi, 0 susar] node dev/arkadas-ses.mjs   -> D/ses.wav, ekrana sözler. Kareler de çekildiyse: ffmpeg -framerate 12 -i D/k%05d.jpg -i D/ses.wav -c:a aac film.mp4
 */
import { createRequire } from 'node:module'; import { readFileSync, writeFileSync } from 'node:fs';
import { SOZLER } from '../tools/sozler.js';
const req = createRequire(import.meta.url), esbuild = req('esbuild'), { chromium } = req('playwright'), D = process.env.D, dil = process.env.DIL || 'tr';
const PAGE = `
import { createBus } from '../src/core/events.js'; import { createEngine } from '../src/audio/audio.js'; import { renderHit, renderLoop } from '../src/audio/bank.js'; import { bankOrder } from '../src/audio/bank-load.js'; import { openPack } from '../src/audio/ornek.js'; import { fromBase64 } from '../src/models/inflate.js'; import data from '../assets/ses.bin'; import { byId } from '../src/data/catalog.js';
const SR = 32000, F = 1 / 60, pack = openPack(fromBase64(data)), ways = new Map(bankOrder().map(q => [q[0], q])), bank = { take(k) { if (pack.has(k)) return pack.get(k); const [, n, i] = ways.get(k); return i < 0 ? renderLoop(n) : renderHit(n, i); } };
window.go = async (K, dil) => {
  let s = 7; Math.random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const ctx = new OfflineAudioContext(2, Math.round(K.length * F * SR), SR), wait = new Set(), D = ctx.decodeAudioData.bind(ctx), said = []; let t = 0, P = null;
  ctx.decodeAudioData = (b, ok, no) => { const p = D(b).then(ok, no).finally(() => wait.delete(p)); wait.add(p); }; // işleme gerçek zamandan hızlıdır: söz çözülmeden ilerlemesin
  const seen = new Set(), bus = createBus(), state = { vol: { sound: 0.8, music: 0.5, hub: 1, friend: ${+(process.env.ARKADAS ?? 0.8)} }, helmet: true, hour: 17, seed: 5, dost: 'acik', talk: false }, E = createEngine(ctx, bus, state, { boost: 1.4, bank, offline: true, lang: dil, seen, bike: () => byId.kartal, said: n => said.push([+t.toFixed(1), n]) }); await E.voices.load();
  const step = i => { const q = K[i]; t = i * F; P = q.p || P; for (const [n, e] of q.e) bus.emit(n, e || {}); E.update(F, { player: P, view: q.v, paused: !!q.s, lesson: q.l }); };
  step(0); for (let i = 1; i < K.length - 2; i++) ctx.suspend(i * F).then(async () => { step(i); while (wait.size) await Promise.all(wait); await null; ctx.resume(); });
  const b = await ctx.startRendering(), l = b.getChannelData(0), r = b.getChannelData(1), o = new Int16Array(l.length * 2); let pk = 0; for (let i = 0; i < l.length; i++) { pk = Math.max(pk, Math.abs(l[i]), Math.abs(r[i])); o[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
  const u = new Uint8Array(o.buffer), out = []; for (let i = 0; i < u.length; i += 32766) out.push(btoa(String.fromCharCode(...u.subarray(i, i + 32766)))); return { pk, said, d: out.join('') };
};`;
const js = await esbuild.build({ stdin: { contents: PAGE, resolveDir: import.meta.dirname }, bundle: true, write: false, format: 'iife', logLevel: 'error', loader: { '.bin': 'base64', '.webp': 'dataurl', '.jpg': 'dataurl', '.png': 'dataurl', '.ses': 'binary' } }), browser = await chromium.launch(), page = await browser.newPage();
page.on('pageerror', e => console.log('HATA', e.message)); await page.setContent('<canvas></canvas>'); await page.addScriptTag({ content: js.outputFiles[0].text }); const K = JSON.parse(readFileSync(`${D}/kayit.json`)), r = await page.evaluate(([k, l]) => window.go(k, l), [K, dil]); await browser.close();
const pcm = Buffer.from(r.d, 'base64'), head = Buffer.alloc(44); head.write('RIFF'); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(32000, 24); head.writeUInt32LE(128000, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
writeFileSync(`${D}/ses.wav`, Buffer.concat([head, pcm])); console.log(`${(K.length / 60).toFixed(0)} sn, tepe ${r.pk.toFixed(2)}, ${r.said.length} söz`); for (const [t, n] of r.said) console.log(String(t).padStart(6), n.padEnd(11), SOZLER[n.replace(/\d$/, '')]?.[dil]?.[+n.at(-1)] || '');
