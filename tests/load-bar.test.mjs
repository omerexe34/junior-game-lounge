import test from 'node:test'; import assert from 'node:assert/strict';
import { createLoadBar, readPast, STAGES } from '../src/ui/load-bar.js';
/** Aşamaları verilen anlarda (sn) bildirir; çubuğun yazdığı yer ve süreleri döndürür. */
function open(times, end, memo) {
  let t = 5000; const bar = { style: {} }, text = {}, seen = [], r = createLoadBar({ bar, text, now: () => t, memo });
  times.forEach((s, i) => { t = 5000 + s * 1000; r(STAGES[i][0], 'aşama ' + i); seen.push([parseFloat(bar.style.transform.slice(10)) / 100, +bar.style.transition.split(' ')[1].slice(0, -1)]); }); t = 5000 + end * 1000; r.done(); return { seen, text: text.textContent };
}
const memo = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), m }; };

test('aşamalar artar, çubuk son aşamada da akacak yer bırakır', () => {
  for (let i = 1; i < STAGES.length; i++) assert.ok(STAGES[i][0] > STAGES[i - 1][0] && STAGES[i][1] > STAGES[i - 1][1]); assert.ok(STAGES.at(-1)[1] < 0.95);
  const { seen, text } = open([0, 1, 1.5, 3, 4, 5, 6, 7], 8, memo()); assert.equal(text, 'aşama 7'); for (let i = 1; i < seen.length; i++) assert.ok(seen[i][0] > seen[i - 1][0]); assert.ok(seen.at(-1)[0] > 0.98 && seen.at(-1)[0] <= 1);
});
test('ikinci açılışta çubuk o cihazın kendi sürelerini kullanır', () => {
  const m = memo(), T = [0, 0.5, 1, 6, 8, 9, 12, 14], end = 20; open(T, end, m); const { seen } = open(T, end, m);
  seen.forEach(([x, sec], i) => { const from = T[i] / end, to = (T[i + 1] ?? end) / end; assert.ok(Math.abs(x - (from + (to - from) * 0.97)) < 0.002, `aşama ${i} yeri ${x}`); assert.ok(Math.abs(sec - Math.max(0.2, (to - from) * end)) < 0.06, `aşama ${i} süresi ${sec}`); });
});
test('bozuk, eksik ya da kapalı saklama açılışı etkilemez', () => {
  for (const raw of [null, '', 'x', '{}', '{"sn":5}', '{"sn":5,"pay":[1,2]}', JSON.stringify({ sn: 5, pay: STAGES.map(() => 1) }), JSON.stringify({ sn: -1, pay: STAGES.map(s => s[1]) }), JSON.stringify({ sn: 5, pay: STAGES.map(s => 0.9 - s[1]) })]) assert.equal(readPast(raw), null);
  assert.ok(readPast(JSON.stringify({ sn: 5, pay: STAGES.map(s => s[1]) }))); const r = createLoadBar({ bar: null, text: null }); r(0.05, 'x'); r(1); r.done(); // öğe ve localStorage yokken
  const m = memo(); open([0, 1, 2], 4, m); assert.equal(m.m.size, 0); // yarım kalan açılış saklanmaz
});
