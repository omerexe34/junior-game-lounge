import { HITS, LOOPS, renderHit, renderLoop } from '../src/audio/bank.js'; import { SR, rms } from '../src/audio/dsp.js'; import { sheet, draw } from './audio-draw.js';
/** Ses bankasının görsel dökümü: her görünüm 24 örnek. */
export default async function ({ view }) {
  const all = [...Object.keys(HITS).map(n => [n, () => renderHit(n, 0)]), ...Object.keys(LOOPS).map(n => ['~' + n, () => renderLoop(n)])], g = sheet(960, 600), part = all.slice(view * 24, view * 24 + 24);
  part.forEach(([n, f], i) => { const d = f(); draw(g, d, SR, (i % 6) * 160 + 2, Math.floor(i / 6) * 150 + 2, 156, 146, `${n} ${(d.length / SR).toFixed(2)}s r${rms(d).toFixed(2)}`); });
}
