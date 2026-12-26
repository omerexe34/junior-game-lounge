/**
 * Sürüş seslerinin dinletisi: aynı 32 saniyelik iniş, ses motorunun tamamıyla (şehir, müzik, rüzgâr, göbek). node dev/ses-film.mjs <motor: dev/audio-engine.js yolu> <çıktı.wav>
 * Önce ve sonra: eski sürümün ağacındaki audio-engine.js verilir. Süreleri ve başlıkları yanına json olarak yazar. BISIKLET, MUZIK (0-1), KAZANC (telefon 1.4) ortamdan.
 */
import { createRequire } from 'node:module'; import { writeFileSync } from 'node:fs'; import { resolve, dirname } from 'node:path';
const req = createRequire(import.meta.url), esbuild = req('esbuild'), { chromium } = req('playwright'), [engine, out] = process.argv.slice(2);
/** [başlık, sn, hız ya da hız eğrisi, zemin, ek]. Basamaklar gerçek sayaçla: 0,3 m, 28 derece. */
const PAGE = `
import { render } from ${JSON.stringify(resolve(engine))}; import { byId } from ${JSON.stringify(resolve(dirname(engine), '../src/data/catalog.js'))};
const F = 1 / 60, PARTS = [
  ['Stone stairs, slow', 4, k => 2 + k, 'stone', { stairs: 1 }], ['Stone stairs, fast', 4, k => 6 + 5 * k, 'stone', { stairs: 1 }], ['Landing on stairs', 4, 9, 'stone', { stairs: 1, air: 1, seat: 1 }], ['Maçka brick steps', 4, k => 5 + 3 * k, 'stone', { stairs: 1, brick: 1, run: 0.34 }], ['Wooden steps', 2.5, 5, 'wood', { stairs: 1 }], ['Metal grate steps', 2.5, 5, 'metal', { stairs: 1 }],
  ['Asphalt', 3, k => 6 + 5 * k, 'asphalt', {}], ['Cobbles', 2.5, 8, 'cobble', {}], ['Brick', 2, 8, 'stone', { brick: 1 }], ['Grass', 2.5, 8, 'grass', {}], ['Earth', 2.5, 9, 'dirt', {}], ['Gravel', 2.5, 9, 'gravel', {}], ['Skid on stone', 2.2, k => 9 - 7 * k, 'stone', { skid: 1 }], ['Skid on earth', 2.2, k => 9 - 7 * k, 'dirt', { skid: 1 }], ['Big jump and landing', 3.4, 11, 'cobble', { air: 1 }]];
window.PARTS = PARTS.map(p => [p[0], p[1]]);
const starts = []; let sum = 0; for (const p of PARTS) { starts.push(sum); sum += p[1]; } window.total = sum;
const S = { on: false, step: 0, rate: 0, t: 0, every: 0, next: -1, last: -1, k: 0, calm: 0 };
window.go = async (bike, music, boost) => { let j = -1, flew = false, n = 0; const t0 = performance.now(), A = BaseAudioContext.prototype, make = A.createBufferSource; A.createBufferSource = function () { n++; return make.call(this); };
  const r = await render(sum, (t, P, bus) => { let i = starts.length - 1; while (starts[i] > t + 1e-6) i--; const [, len, sp, mat, o] = PARTS[i], k = (t - starts[i]) / len, v = typeof sp === 'function' ? sp(k) : sp;
    if (i !== j) { j = i; flew = false; Object.assign(S, { on: !!o.stairs, step: 0, rate: v / (o.run || 0.34), t: 0, every: 0, next: -1, last: -1 }); if (o.stairs && !o.air) bus.emit('stairs', { phase: 'in', v, stair: S }); if (o.air) { bus.emit('jump', { k: 1 }); } }
    const fly = o.air && k * len < 1; P.stair = S; P.mat = mat; P.speed = v; P.pos.x = o.brick ? 189 : 0; P.pos.z = o.brick ? 90 : 20; P.airborne = !!fly; P.grounded = !fly; P.airTime = fly ? k * len : 0; P.onStairs = !!o.stairs && !fly && (o.air || k * len > 0.15); P.vel.y = fly ? 3 - 7 * k * len : o.stairs ? -v * 0.47 : 0; P.brake = P.skid = o.skid ? (k < 0.1 ? 0 : 0.85) : 0; P.pedaling = !o.stairs && !fly && !o.skid; S.k = P.onStairs ? 1 : 0;
    if (P.onStairs) { S.t += F; S.rate = v / (o.run || 0.34); S.step += v / (o.run || 0.34) * F; } if (o.air && !fly && !flew) { flew = true; S.t = 0; S.step = 0; bus.emit('land', { airTime: 1, impact: o.seat ? 5 : 8, quality: 'perfect', seat: o.seat ? 9 : 0, chain: 1 }); if (o.stairs) bus.emit('stairs', { phase: 'in', v, stair: S, air: true }); }
  }, { music, boost, bike: () => byId[bike] }); return { n: n / sum, ms: performance.now() - t0, pk: r.pk, bad: r.bad, maxV: r.maxV, d: btoa(Array.from(new Uint8Array(Int16Array.from(r.d, x => Math.max(-1, Math.min(1, x)) * 32767).buffer), c => String.fromCharCode(c)).join('')) }; };`;
const js = await esbuild.build({ stdin: { contents: PAGE, resolveDir: import.meta.dirname }, bundle: true, write: false, format: 'iife', logLevel: 'error', loader: { '.bin': 'base64', '.webp': 'dataurl', '.jpg': 'dataurl', '.png': 'dataurl', '.ses': 'binary' } }), browser = await chromium.launch(), page = await browser.newPage();
page.on('pageerror', e => console.log('HATA', e.message)); await page.setContent('<canvas></canvas>'); await page.addScriptTag({ content: js.outputFiles[0].text });
const parts = await page.evaluate(() => window.PARTS), r = await page.evaluate(([b, m, g]) => window.go(b, m, g), [process.env.BISIKLET || 'kartal', +(process.env.MUZIK ?? 0.5), +(process.env.KAZANC ?? 1.4)]); await browser.close();
const pcm = Buffer.from(r.d, 'base64'), head = Buffer.alloc(44); head.write('RIFF'); head.writeUInt32LE(36 + pcm.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(44100, 24); head.writeUInt32LE(88200, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write('data', 36); head.writeUInt32LE(pcm.length, 40);
writeFileSync(out, Buffer.concat([head, pcm])); writeFileSync(out.replace(/\.wav$/, '.json'), JSON.stringify(parts)); console.log('tepe', r.pk.toFixed(2), r.bad ? 'NaN!' : '', 'en çok ses', r.maxV, 'saniyede', r.n.toFixed(1), 'vuruş, işleme', Math.round(r.ms), 'ms');
