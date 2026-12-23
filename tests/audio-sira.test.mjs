import test from 'node:test'; import assert from 'node:assert/strict'; import { createFanfare, createShots } from '../src/audio/shots.js';
const run = () => { let t = 10, job = null; const out = [], add = createFanfare(() => t, f => { job = f; }); return { out, add: (n, len) => add(n, len, at => out.push([n, +(t + at).toFixed(2)])), flush: () => { job?.(); job = null; }, go: s => { t += s; } }; };
test('aynı anda gelen ezgiler önem sırasıyla art arda çalar', () => { const r = run(); r.add('milestone', 0.6); r.add('level', 1.15); r.add('mission', 1.3); r.flush(); assert.deepEqual(r.out, [['mission', 10], ['level', 11.3], ['milestone', 12.45]]); });
test('sessizlikten sonra ezgi beklemeden başlar, aynı ad iki kez çalmaz', () => { const r = run(); r.add('level', 1); r.add('level', 1); r.flush(); r.go(5); r.add('simit', 0.4); r.flush(); assert.deepEqual(r.out, [['level', 10], ['simit', 15]]); });
test('çok geciken ezgi atlanır', () => { const r = run(); for (const n of ['mission', 'level', 'milestone']) r.add(n, 2); r.flush(); assert.deepEqual(r.out.map(o => o[0]), ['mission', 'level']); });
test('geri sayım ve kilometre taşı duyulur; gecikme sesin her notasına işler', async () => {
  const on = {}, notes = [], bus = { on: (k, f) => (on[k] ||= []).push(f), emit: (k, e) => on[k]?.forEach(f => f(e)) }, M = { ctx: { currentTime: 0 }, saz: (b, f, g, at) => notes.push(at), hit: (b, n, g, r, at) => notes.push(at) };
  createShots(M, bus, {}); bus.emit('countdown', { n: 3 }); const a = notes.length; assert.ok(a > 0); bus.emit('countdown', { n: 0 }); assert.ok(notes.length > a);
  notes.length = 0; bus.emit('level', { level: 2 }); bus.emit('milestone', {}); await null; await null; assert.ok(notes.length > 5); assert.ok(notes.every(Number.isFinite)); assert.ok(notes.slice(-3).every(t => t >= 1.15), 'kilometre taşı seviyeyi bekler');
});
test('madalya ezgisi bitişte değil sonuç kartında çalar; bozulan koşunun kartı susar; suya giriş duyulur', async () => {
  const on = {}, hits = [], bus = { on: (k, f) => (on[k] ||= []).push(f), emit: (k, e) => on[k]?.forEach(f => f(e)) }, M = { ctx: { currentTime: 0 }, saz: () => hits.push('saz'), hit: (b, n) => hits.push(n) }, after = async (k, e) => { hits.length = 0; M.ctx.currentTime += 9; bus.emit(k, e); await null; await null; return hits.length; };
  createShots(M, bus, {}); assert.equal(await after('mission', { state: 'win', medal: 'gold' }), 0); const g = await after('result', { medal: 'gold', fail: '' }), s = await after('result', { medal: 'silver', fail: '' }), n = await after('result', { medal: null, fail: '' }); assert.ok(g > s && s > n && n > 0, [g, s, n].join());
  assert.equal(await after('result', { medal: null, fail: 'Süre doldu' }), 0); await after('dive', {}); assert.ok(hits.includes('splash')); await after('leap', {}); assert.ok(hits.includes('alkis'));
});
