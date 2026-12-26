/**
 * Sürüş kolaylığı ölçümü (tarayıcısız). node dev/feel-olcum.mjs <kasaba|dag|transfer|bolge|yaris|yol|teslimat|ilk|avlu|para|hepsi>
 *   --level kolay,normal,pro   --n 6 (yineleme)   --only id,id   --lo pro (en iyi donanım)   --tepki 0.5 (acemilerin tepki süresi, sn)   --v (ayrıntı)   --log (başarısız denemenin dökümü)
 */
import { makeWorld } from '../tests/feel-world.mjs';
import { HAND, casual, createGame, DEFAULT_LOADOUT, PRO_LOADOUT, DT } from '../tests/feel-bots.mjs';
import { createLab, DESCENTS } from '../tests/feel-lab.mjs';

const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : a[i + 1]; }, has = n => a.includes('--' + n);
const what = a[0] && !a[0].startsWith('--') ? a[0] : 'hepsi', levels = opt('level', 'kolay,normal,pro').split(','), only = opt('only', '').split(',').filter(Boolean);
const lo = opt('lo', '') === 'pro' ? PRO_LOADOUT : DEFAULT_LOADOUT, N = +opt('n', 6), W = makeWorld(), { world } = W, lab = createLab(W); HAND.reaction = +opt('tepki', HAND.reaction);
const pad = (s, n) => String(s).padEnd(n), num = (s, n = 6) => String(s).padStart(n), pct = (x, y) => '%' + (x / Math.max(1, y) * 100).toFixed(0);
const why = o => Object.entries(o).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join(', '), merge = (o, p) => { for (const k in p) o[k] = (o[k] || 0) + p[k]; };
const wanted = list => list.filter(q => !only.length || only.includes(q.id ?? q));

function town(level) {
  const S = { sec: 0, crash: 0, splash: 0, dist: 0, stuck: 0, money: 0 }, W2 = {};
  for (let k = 0; k < N; k++) { const r = lab.roam(level, k, { lo }); for (const f in S) S[f] += r[f]; merge(W2, r.why); }
  console.log(pad('kasaba ' + level, 16), '5 dk kaza', num((S.crash / S.sec * 300).toFixed(2)), '| deniz', S.splash, '| ort hız', (S.dist / S.sec).toFixed(1), 'm/s | takılı', pct(S.stuck, S.sec),
    '| 10 dk', Math.round(S.money / S.sec * 600), 'Coin |', why(W2));
}
/** Kasabada noktadan noktaya, okları izleyerek. */
function errands(level) {
  const D = world.deliveries.slice(0, 8); let sum = 0, n = 0, late = 0; for (let i = 0; i < D.length; i++) for (let k = 0; k < N; k++) { const b = D[(i + 1 + k % 7) % 8], t = lab.errand(level, D[i], b, k); sum += t; n++; if (t >= 260) { late++; if (has('v')) console.log('      varamadı', D[i].name, '→', b.name); } }
  console.log(pad('yol ' + level, 16), 'ortalama', (sum / n).toFixed(0), 'sn | varamayan', `${late}/${n}`);
}
function deliveries(level) {
  let ok = 0, n = 0; for (let s = 0; s < 8; s++) for (let k = 0; k < Math.max(1, N / 3 | 0); k++) { const r = lab.deliver(level, s, k); ok += r.ok; n++; if (has('v')) console.log('     ', r.ok ? 'oldu ' : 'kaldı', `${r.time.toFixed(0)}/${r.limit} sn`, r.stops.join(' > ')); }
  console.log(pad('teslimat ' + level, 16), `${ok}/${n}`);
}
function descents(level) {
  let all = 0, done = 0, clean = 0, falls = 0; for (const id of wanted(DESCENTS)) {
    let fin = 0, one = 0, crash = 0, time = 0; const w = {}, spots = [];
    for (let k = 0; k < N; k++) { const r = lab.descend(level, id, k, { lo }); crash += r.crash; merge(w, r.why); spots.push(...r.spots); if (r.done) { fin++; time += r.time; if (r.crash <= 1) one++; } }
    all += N; done += fin; clean += one; falls += crash;
    console.log(pad(`${id} ${level}`, 16), 'biten', num(`${fin}/${N}`), '| ≤1 kaza', num(`${one}/${N}`), '| kaza/iniş', num((crash / N).toFixed(2)), '| süre', num((time / Math.max(1, fin)).toFixed(0)), 'sn |', why(w));
    if (has('v')) for (const s of spots) console.log('     ', s.map(v => v.toFixed?.(1) ?? v).join(' '));
  }
  console.log(pad('TOPLAM ' + level, 16), 'biten', pct(done, all), '| ≤1 kaza', pct(clean, all), '| kaza/iniş', (falls / all).toFixed(2));
}
/** --log: başarısız denemenin olay dökümü (kalkışa göre ileri/yan/yükseklik). */
function tell(t, r) {
  const s = Math.sin(t.from.yaw), c = Math.cos(t.from.yaw); console.log(`  ${t.id}: ${r.why}`);
  for (const e of r.g.log) {
    if (!/takeoff|land|crash|transfer|jump|splash|respawn|trick/.test(e.k)) continue; const p = e.pos || r.g.P.pos, q = e.vel, f = (p.x - t.from.x) * s + (p.z - t.from.z) * c, b = (p.x - t.from.x) * c - (p.z - t.from.z) * s;
    console.log('    ', e.t.toFixed(2), e.k.padEnd(8), e.pos ? `ileri ${f.toFixed(1)} yan ${b.toFixed(1)} y ${(p.y - t.from.y).toFixed(1)}` : '',
      q ? `v ${Math.hypot(q.x, q.z).toFixed(1)} vy ${q.y.toFixed(1)}` : '', e.quality || e.reason || e.id || '', e.airTime ? `hava ${e.airTime.toFixed(2)} mesafe ${e.dist.toFixed(1)}` : '');
  }
}
function transfers(level) {
  let ok = 0, all = 0, okC = 0, allC = 0; const bad = []; for (const t of wanted(world.transfers)) {
    const poss = lab.can(t, lo), r = lab.sloppy(t, level, N, { lo, each: q => { if (!q.ok && has('log')) tell(t, q); } }); ok += r.ok; all += N; if (poss) { okC += r.ok; allC += N; }
    if (r.ok / N < 0.8 || has('v')) bad.push(`   ${pad(t.id, 14)} z${t.difficulty} v${pad(t.minSpeed, 4)} ${poss ? '        ' : 'olanaksız'} ${num(`${r.ok}/${N}`)}  ${why(r.why)}`);
  }
  console.log(pad('transfer ' + level, 16), 'başarı', pct(ok, all), '| bisikletin yapabildikleri', `${allC / N}/${all / N}`, '→', pct(okC, allC)); for (const b of bad) console.log(b);
}
function medals(level, name, list, run) {
  for (const q of wanted(list)) { const m = {}; for (let k = 0; k < N; k++) { const e = run(q, k); m[e?.state === 'win' ? e.medal || 'madalyasız' : e?.reason || 'süre'] = (m[e?.state === 'win' ? e.medal || 'madalyasız' : e?.reason || 'süre'] || 0) + 1; } console.log(pad(`${name} ${level}`, 14), pad(q.id, 15), why(m)); }
}
/** İlk iki dakika (Oyna'dan başlayarak), sonra her hattın tepesinden yuvarlanarak baştan sona iniş. */
function first(level) {
  const R = Array.from({ length: N }, (_, k) => lab.session(level, k)), q = (f, p = 0.5) => R.map(f).sort((x, y) => x - y)[Math.min(N - 1, N * p | 0)], mean = f => R.reduce((s, r) => s + f(r), 0) / N;
  console.log(pad('ilk ' + level, 16), `ilk iniş ${q(r => r.down).toFixed(1)} sn (%90 ${q(r => r.down, 0.9).toFixed(1)}) | ilk 40 sn ${mean(r => r.kmh40).toFixed(1)}, ortalama ${mean(r => r.kmh).toFixed(1)} km/sa | yokuş yukarı ${pct(mean(r => r.up), 1)}, havada ${pct(mean(r => r.air), 1)} | biten hat ${mean(r => r.lines.length).toFixed(1)}, ilki ${q(r => r.lines[0]?.t ?? 999).toFixed(0)}. sn | kaza ${mean(r => r.crash).toFixed(2)}, deniz ${mean(r => r.splash).toFixed(2)} | ${q(r => r.money)} ₺`);
  for (const l of wanted(world.races)) { const G = Array.from({ length: N }, (_, k) => lab.rolling(level, l.id, k)); console.log(pad('hat ' + level, 16), pad(l.id, 15), 'biten', num(`${G.filter(r => r.ok).length}/${N}`), '| süre', num((G.reduce((s, r) => s + r.time, 0) / N).toFixed(0)), 'sn | kaza', (G.reduce((s, r) => s + r.crash, 0) / N).toFixed(2)); }
}
/** Duvarlı avluya giren acemi oklarla ne kadar sürede çıkıyor? */
function yards(level) {
  const T = []; world.yards.forEach((y, i) => { for (let k = 0; k < N; k++) { const far = world.deliveries.slice(0, 8).filter(d => Math.hypot(d.x - y.x, d.z - y.z) > 45); T.push(lab.leave(level, y, far[(i + k) % far.length], k)); } });
  T.sort((a, b) => a - b); console.log(pad('avlu ' + level, 16), 'ortanca', T[T.length >> 1].toFixed(1), 'sn | %90', T[T.length * 0.9 | 0].toFixed(1), '| bir dakikada çıkamayan', `${T.filter(t => t >= 60).length}/${T.length}`);
}
/** Sıradan oyuncunun --dk dakikalık geliri ve alışverişi. */
function money(level) {
  const minutes = +opt('dk', 60); for (let k = 1; k <= N; k++) {
    const g = createGame(W, { level, guide: true }), at = []; g.begin();
    const drive = casual(g, { seed: k }); let next = 5; while (g.t < minutes * 60) { g.frame(drive()); if (g.t >= next * 60) { at.push(`${next} dk ${g.store.data.stats.earned}`); next *= 2; } }
    console.log(pad(`para ${level}`, 12), at.join(' | '), '| sonunda', g.store.data.stats.earned, 'Coin, seviye', g.store.data.level, '| alınan', drive.bought.map(b => `${b.id} ${(b.t / 60).toFixed(1)}. dk`).join(', ') || '-');
  }
}

for (const l of levels) {
  if (what === 'kasaba' || what === 'hepsi') town(l);
  if (what === 'dag' || what === 'hepsi') descents(l);
  if (what === 'transfer' || what === 'hepsi') transfers(l);
  if (what === 'bolge' || what === 'hepsi') medals(l, 'bölge', world.scoreZones, (z, k) => lab.zone(l, z, k));
  if (what === 'yol' || what === 'hepsi') errands(l); if (what === 'teslimat' || what === 'hepsi') deliveries(l);
  if (what === 'yaris' || what === 'hepsi') medals(l, 'yarış', world.races, (r, k) => lab.race(l, r, k));
  if (what === 'ilk' || what === 'hepsi') first(l); if (what === 'avlu' || what === 'hepsi') yards(l);
  if (what === 'para') money(l);
}
