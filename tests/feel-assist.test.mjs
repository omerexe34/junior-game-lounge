// Sürüş yardımı: acemi botla kısa denetimler (uzun ölçüm: node dev/feel-olcum.mjs hepsi) ve yardımın oyuncuya verdiği sözler.
import test from 'node:test'; import assert from 'node:assert/strict';
import { DEFAULT_LOADOUT, makeWorld } from './feel-world.mjs';
import { casual, clamp, createGame, DT, follower, novice, rng, wrap } from './feel-bots.mjs';
import { LINES } from '../src/world/town-plan.js';
import { createLab, DESCENTS, nextMark } from './feel-lab.mjs';

const W = makeWorld(), { ground, world } = W, lab = createLab(W), T = id => world.transfers.find(t => t.id === id);
const run = (g, sec, inp) => { for (let t = 0; t < sec; t += DT) { const i = typeof inp === 'function' ? inp(t, g.P) : inp; if (i === false) return t; g.frame(i || {}); } return sec; };

test('kolay: acemi kasabada düşmeden gezer, takılmaz; yardımsızken sık düşer', () => {
  let falls = 0, sec = 0; for (let k = 0; k < 4; k++) {
    const r = lab.roam('kolay', k, { seconds: 150 }); falls += r.crash; sec += r.sec; assert.ok(r.stuck < 4, `${k}. gezintide ${r.stuck.toFixed(0)} sn takılı`); assert.ok(r.dist / r.sec > 3.5, 'çok yavaş');
  }
  assert.ok(falls / sec * 300 <= 1, `5 dakikada ${(falls / sec * 300).toFixed(1)} kaza`);
  let hard = 0; for (let k = 0; k < 3; k++) hard += lab.roam('pro', k, { seconds: 150 }).crash; assert.ok(hard >= 6, 'yardımsız kurallar gevşemiş: ' + hard); // tek gezinti şansa kalır: bir saksının yeri değişince 1 kaza da çıkar 10 da
});
test('kolay: dağ hatlarını ve kasaba inişlerini acemi en çok bir kazayla bitirir', () => {
  let ok = 0; const bad = []; for (const id of DESCENTS) { const r = lab.descend('kolay', id, 1); if (r.done && r.crash <= 1) ok++; else bad.push(`${id}: ${r.done ? r.crash + ' kaza' : 'bitmedi'}`); }
  assert.ok(ok >= DESCENTS.length - 1, bad.join(', '));
});
test('kolay: transferlere eğri büğrü yaklaşan acemi çoğunu ilk denemede yapar', () => {
  let ok = 0, n = 0; const bad = []; world.transfers.forEach((t, i) => { if (t.id.startsWith('macka')) return; /* oradaki üçlü marifet ister, kolayda en çok beşte biri tutar (macka.test.mjs) */ const r = lab.sloppy(t, 'kolay', 1, { first: i % 7 }); ok += r.ok; n += r.n; if (!r.ok) bad.push(t.id); });
  assert.ok(ok / n >= 0.85, `%${(ok / n * 100).toFixed(0)}: ${bad.join(', ')}`);
});

test('kolay: hedefi olan acemi okları izleyip yokuş yukarı da varır; yol kenarındaki merdiven onu kapmaz', () => {
  const at = n => world.deliveries.find(d => d.name === n), late = []; for (const [a, b, most] of [['The Bike Shop', 'Upper Town', 80], ['Clock Square', 'The Bike Shop', 80], ['Lighthouse', 'Clock Square', 80], ['Upper Town', 'Old Town', 75]]) for (const k of [0, 1]) { const t = lab.errand('kolay', at(a), at(b), k); if (t > most) late.push(`${a} → ${b}: ${t.toFixed(0)} sn`); }
  assert.ok(late.length <= 1, late.join(', '));
});
test('kolay: tepkisi yavaş acemi de varır: dönüşü geç bırakınca bisiklet oku geçip savrulmaz', () => { // tek yolculuk şansa kalır (bir taşa takılan yolu uzatır): sekiz yolda üçer yolculuğun ortalamasına ve geç kalanların payına bakılır
  const at = n => world.deliveries.find(d => d.name === n), late = [], T = [], see = (a, b, o, most) => { for (const k of [0, 1, 2]) { const t = lab.errand('kolay', at(a), at(b), k, { reaction: 0.6, limit: 160, ...o }); T.push(t); if (t > most) late.push(`${a} → ${b}${o.soft ? ' (öneri)' : ''} #${k}: ${t.toFixed(0)} sn`); } };
  for (const [a, b, most] of [['The Bike Shop', 'Upper Town', 80], ['Clock Square', 'The Bike Shop', 80], ['Lighthouse', 'Clock Square', 80], ['Upper Town', 'Old Town', 75]]) see(a, b, {}, most);
  for (const [a, b, most] of [['Lighthouse', 'The Market', 80], ['Old Town', 'Lantern Hill', 90], ['Upper Town', 'The Bakery', 90], ['The Bakery', 'Clock Square', 70]]) see(a, b, { soft: true }, most); const mean = T.reduce((x, y) => x + y, 0) / T.length; assert.ok(late.length <= 4 && mean < 62, `ortalama ${mean.toFixed(0)} sn; ${late.join(', ')}`);
});
test('öneri okları yalnız izleyene yardım eder: kendi yoluna giden sürücü çekilmez', () => {
  const g = createGame(W, { level: 'kolay', guide: true }), P = g.P, a = world.deliveries.find(d => d.name === 'Lantern Hill'), b = world.deliveries.find(d => d.name === 'Clock Square'), job = { x: b.x, y: b.y, z: b.z, kind: 'goal' }; g.missions.hud = () => job; g.missions.route = () => null; g.missions.setShuttle = () => {};
  g.ph.place(a.x, a.y, a.z, 0); const M = g.guide.marks; let n = 0; while (g.guide.state.marks < 4 && n++ < 900) g.frame({ brake: 1 }); assert.ok(g.guide.state.soft && g.guide.state.marks > 3, 'oklar serilir'); assert.equal(g.guide.lead(4), null, 'daha izlemedi');
  const to = q => ({ steer: clamp(wrap(Math.atan2(q.x - P.pos.x, q.z - P.pos.z) - P.yaw) * 2, -1, 1) }), next = () => { const i = nextMark(M, P.pos); return i < 0 ? b : { x: M.x[i], z: M.z[i] }; }; let on = 0; for (let t = 0; t < 14 && !on; t += DT) { g.frame(to(next())); if (g.guide.lead(4)) on = t; } assert.ok(on > 0.8, 'izleyene yardım başlar ' + on);
  const x0 = P.pos.x, z0 = P.pos.z, w = P.yaw + Math.PI; let off = 0; for (let t = 0; t < 8 && !off; t += DT) { g.frame({ steer: clamp(wrap(w - P.yaw) * 2, -1, 1) }); if (!g.guide.lead(4)) off = t || DT; } assert.ok(off && off < 4, 'sırtını dönen bırakılır ' + off); assert.ok(Math.hypot(P.pos.x - x0, P.pos.z - z0) < 30);
});
test('kolay: acemi listeden seçtiği transfere okları izleyip gider ve atlar', () => {
  const late = []; for (const id of ['c9', 'zip10', 'over8', 'c5', 'elbow8', 'roof8', 'zip4', 'iskele']) for (const k of [0, 2]) { const t = lab.pick('kolay', id, k); if (t > 120) late.push(`${id} #${k}: ${t.toFixed(0)} sn`); }
  assert.ok(late.length <= 1, late.join(', '));
});
test('kolay: acemi ilk teslimatlarını süresinde bitirir', () => {
  const R = [0, 1, 3].flatMap(done => [0, 1, 2, 3, 4, 5, 6, 7].map(k => lab.deliver('kolay', done, k))), share = R.map(r => (r.ok ? r.time / r.limit : 1)), say = share.map(v => v.toFixed(2)).join(' '); // tek yolculuk şansa kalır: yirmi dördünün payına ve ortalamasına bakılır (2. ve 4. yolda acemi dörtte bir yolunu yitirir; zıplama değişmeden önce de öyleydi)
  assert.ok(R.filter(r => r.ok).length >= 19 && share.reduce((a, b) => a + b) / 24 < 0.72, `süre / sınır ${say}`);
});
test('kolay: acemi yarışları bitirir, yoldan kopunca dağı yeniden tırmanmaz', () => {
  const bad = []; let medals = 0; world.races.forEach((r, i) => { for (const k of [i % 3, 3 + i % 2]) { const e = lab.race('kolay', r, k); if (e?.state !== 'win') bad.push(`${r.id} #${k}: ${e?.reason || 'bitmedi'}`); else if (e.medal) medals++; } });
  assert.deepEqual(bad, []); assert.ok(medals >= world.races.length * 2 - 3, medals + ' madalya');
});

test('pro: yardım girdiye dokunmaz', () => {
  const g = createGame(W, { level: 'pro', auto: false }), R = rng(5), s = world.spawn; g.ph.place(s.x, s.y, s.z, s.yaw); let i = {};
  run(g, 25, t => {
    if (Math.round(t * 60) % 20 === 0) i = { steer: R.range(-1, 1), pitch: R.range(-1, 1), pedal: R() < 0.7, brake: R() < 0.2 ? 1 : 0, jump: R() < 0.3, trick: R() < 0.2 ? 'tailwhip' : null };
    const o = g.out; if (o && g.P.mode === 'ride') { for (const k of ['steer', 'pitch', 'pedal', 'brake', 'jump', 'trick']) assert.equal(o[k], g.S[k], k); assert.ok(!o.hop && !o.push && !o.pivot && !o.rescue); } return i;
  });
});
test('filter hep aynı nesneyi döner; girdide auto ya da oto yoksa bozulmaz', () => {
  const g = createGame(W, {}), s = world.spawn; g.ph.place(s.x, s.y, s.z, s.yaw); const a = g.assist.filter({ steer: 0, pitch: 0, brake: 0 }, DT), b = g.assist.filter({ steer: 1, pitch: 0, brake: 0, trick: 'tailwhip' }, DT);
  assert.equal(a, b); assert.equal(b.trick, 'tailwhip'); assert.ok(Number.isFinite(b.steer));
});
test('merdivene çeker ama oyuncu bilerek kırınca direnmez', () => { // her merdivene 7 m geriden, 1 m yandan, 12° eğri
  const stairs = createGame(W, {}).assist.lines.lines.filter(l => l.kind === 'stairs'), o = {}, c = {}; let n = 0, on = 0, missed = 0, away = 0;
  for (const l of stairs) {
    l.at(6, o); const yaw = Math.atan2(o.tx, o.tz), x = o.x - o.tx * 7 + o.tz, z = o.z - o.tz * 7 - o.tx, y = ground.height(x, z, l.y(6) + 0.5); ground.collide(x, z, 0.5, y + 0.35, y + 1.4, c); if (c.hit || Math.abs(y - l.y(6)) > 0.3) continue;
    const go = (level, inp) => { const g = createGame(W, { level, auto: true }); g.ph.place(x, y, z, yaw + 0.2, 6); run(g, 1.6, inp); return g.P; }, side = q => l.nearest(q.pos.x, q.pos.z, {}).d;
    n++; if (side(go('kolay', {})) < l.half(0) + 0.3) on++; if (side(go('pro', { pedal: true })) > l.half(0) + 0.3) missed++; if (Math.abs(wrap(go('kolay', { steer: 1 }).yaw - yaw)) > 1) away++;
  }
  assert.ok(n > 25 && on >= n * 0.9, `eksene gelen ${on}/${n}`); assert.ok(missed >= n * 0.4, `yardımsız da gelen ${n - missed}/${n}: sınav kolay kaçmış`); assert.ok(away >= n * 0.9, `kırınca ayrılabilen ${away}/${n}`);
});
test('sahanlıktan kırılan transferler: "git" deyince elle dokunmadan olur, acemi de yapar; dümdüz inen merdivende kalır', () => {
  for (const [id, least] of [['zip10', 8], ['zip9', 8]]) { // ikiz merdivenin sahanlığından ötekine
    const g = createGame(W, {}), M = g.missions, it = M.list.find(m => m.kind === 'transfer' && m.src?.id === id).id, a = M.runUp(it), t = T(id); g.bus.emit('goto', a); M.start(it); run(g, 9, () => (g.count.transfer ? false : {}));
    assert.ok(g.count.transfer, id + ': başlangıçtan bırakılan bisiklet transferi yapmadı'); const r = lab.sloppy(t, 'kolay', 24, { job: true }); assert.ok(r.ok >= least, `${id}: acemi ${r.ok}/24 ${JSON.stringify(r.why)}`);
    const h = createGame(W, {}), l = h.assist.lines.lines.find(l => l.kind === 'stairs' && l.id === (id === 'zip10' ? 'z10a' : 'z9b')), o = {}; l.at(1, o); h.ph.place(o.x, l.y(1) + 0.1, o.z, Math.atan2(o.tx, o.tz), 5); let far = 0;
    run(h, 9, () => { const q = l.nearest(h.P.pos.x, h.P.pos.z, {}); if (q.s > l.len - 5) return false; far = Math.max(far, q.d); return {}; }); assert.ok(far < l.half(0), `${id}: düz inen oyuncu ${far.toFixed(1)} m yana çekildi`); assert.ok(!h.count.transfer && !h.count.crash);
  }
});
test('ayardan kendi pedallar; fren baskındır, durunca bekler, kıran hemen kalkar, dokunmayan sonra; basılı fren geri götürür', () => {
  const g = createGame(W, { auto: true }), P = g.P; g.ph.place(72, 2.6, 166, -1.57); run(g, 4, {}); const v = P.speed; assert.ok(v > 6 && v < P.vmax, 'gezinti hızı ' + v.toFixed(1));
  run(g, 1.2, { brake: 1 }); assert.ok(P.speed < 1.2, 'fren'); run(g, 0.5, t => (P.speed > 0.2 ? { brake: 1 } : false)); run(g, 4, {}); assert.ok(Math.abs(P.speed) < 0.4, 'beklemedi ' + P.speed.toFixed(1));
  run(g, 1.2, { steer: 0.5 }); assert.ok(P.speed > 1.5, 'kıran kalkmadı ' + P.speed.toFixed(1)); run(g, 3, { brake: 1 }); run(g, 0.5, { brake: 0.4 }); run(g, 1, {}); run(g, 12, {}); assert.ok(P.speed > 2, 'kendiliğinden kalkmadı'); g.ph.place(72, 2.6, 166, -1.57); run(g, 2, { brake: 1 }); assert.ok(P.speed < -0.8, 'geri gitmedi ' + P.speed.toFixed(1)); run(g, 0.5, {}); assert.ok(P.speed > -0.5, 'geri geri kaydı');
});
test('kendi pedallarken dükkânın önünde frenleyen oyuncu bir girdi verene kadar bekler', () => {
  const g = createGame(W, { auto: true }), s = world.places.shop; g.ph.place(s.x, s.y + 0.1, s.z, 0); run(g, 0.3, {}); run(g, 1, (t, p) => ({ brake: p.speed > 0.1 ? 1 : 0.4 })); run(g, 5, {});
  assert.ok(Math.abs(g.P.speed) < 0.2); assert.match(g.assist.hint?.text || '', /steer/i); run(g, 1.5, { steer: 0.8 }); assert.ok(g.P.speed > 1.5); run(g, 0.5, {}); assert.equal(g.assist.hint, null);
});
test('duvar ve ağaç kolayda düşürmez, hız yer; yardımsızken düşürür', () => {
  const hit = level => { const g = createGame(W, { level, auto: false }), P = g.P; g.ph.place(-10, 9.1, 128, 3.14, 9); let top = 0, end = 9; run(g, 2.6, () => { top = Math.max(top, P.speed); end = Math.min(end, Math.abs(P.speed)); return { pedal: true }; }); return { g, end }; };
  const a = hit('kolay'), b = hit('pro'); assert.equal(a.g.count.crash || 0, 0); assert.ok(b.g.count.crash || b.g.count.bump, 'duvara hiç değmedi');
});
test('Hareket düğmesi: kalan süreye sığanı seçer, çeşitlenir, inişten önce toplar', () => {
  const g = createGame(W, {}), t = T('roof10'), s = Math.sin(t.from.yaw), c = Math.cos(t.from.yaw), seen = new Set(); for (let k = 0; k < 8; k++) {
    g.ph.place(t.from.x - s * 6, ground.height(t.from.x - s * 6, t.from.z - c * 6, t.from.y + 0.6), t.from.z - c * 6, t.from.yaw, t.minSpeed); const n = g.log.length;
    run(g, 2.4, (q, p) => ({ trick: p.airborne && p.airTime > 0.08 && p.airTime < 0.3 ? 'oto' : null })); const land = g.log.slice(n).find(e => e.k === 'land' && e.airTime > 0.5); assert.ok(land && land.quality !== 'crash', `${k}. uçuş`);
    for (const e of g.log.slice(n)) if (e.k === 'trick' && /whip|spin|super|table|hand|foot|cancan|xup/.test(e.id)) seen.add(e.id);
  }
  assert.ok(seen.size >= 4, 'çeşit: ' + [...seen]); assert.equal(g.count.crash || 0, 0);
});
test('kolay: Hareket düğmesi insan tepkisiyle düz zeminde de çalışır; geç ya da yerde basılan istek sonraki sıçrayışta yapılır', () => {
  const go = (late, inp, level = 'kolay', bike = 'marti') => { // rıhtım boyunca düz yol; Zıpla'ya 1. saniyede dokunulur, late sn sonra harekete basılır
    const g = createGame(W, { level, auto: true, lo: { ...DEFAULT_LOADOUT, bike } }), got = []; g.bus.on('trick', e => got.push(e.id)); g.ph.place(-20, 2.6, 171.5, Math.PI / 2, 7);
    run(g, 3.4, t => ({ jump: t > 0.95 && t < 1, trick: t > 1 + late && t < 1.15 + late ? inp : null })); return got.filter(id => /^(barspin|tailwhip|nohander|superman|cancan|nofoot|tabletop|xup|onehand|whip)/.test(id));
  };
  for (const late of [0.1, 0.2, 0.3, 0.45, 0.6, 0.9]) { assert.ok(go(late, 'oto').length, `${late} sn sonra basınca hareket olmadı`); for (const bike of ['marti', 'taklaci']) assert.ok(go(late, 'barspin', 'kolay', bike).length, `${late} sn, ${bike}: barspin sığmayınca küçüğü de olmadı`); }
  assert.equal(go(0.6, 'oto', 'pro').length, 0, 'yardımsızken kendiliğinden zıpladı');
});
test('kazadan sonra: kolayda kendiliğinden kalkar ve yuvarlanarak sürer, dokununca hemen; yardımsızken eski süreler', () => {
  const fall = level => { // 24 m'den düze: her düzeyde kaza
    const g = createGame(W, { level }), P = g.P, s = world.spawn; g.ph.place(s.x, s.y, s.z, s.yaw); run(g, 2, { pedal: true }); g.ph.place(P.pos.x, P.pos.y + 24, P.pos.z, P.yaw, 2);
    run(g, 4, () => P.mode !== 'crash' && {}); assert.equal(P.mode, 'crash', level); return g;
  };
  const up = (g, inp) => run(g, 6, t => g.P.mode === 'crash' && (inp?.(t) || {})); const a = up(fall('kolay')), b = up(fall('kolay'), t => ({ jump: t > 0.2 })), c = up(fall('pro'));
  assert.ok(a > 0.85 && a < 1.3, 'kolay ' + a.toFixed(2)); assert.ok(b < 0.6, 'dokununca ' + b.toFixed(2)); assert.ok(c > 1.2, 'pro ' + c.toFixed(2));
  const g = fall('kolay'); up(g); assert.ok(g.P.speed > 0.5, 'durarak başladı'); const [x, z, yaw] = [g.P.pos.x, g.P.pos.z, g.P.yaw]; run(g, 1.2, {}); assert.equal(g.P.mode, 'ride'); assert.ok(Math.abs(wrap(Math.atan2(g.P.pos.x - x, g.P.pos.z - z) - yaw)) < 1.2, 'yanlış yöne bakıyor');
});
test('kolayda kaza komboyu tümden silmez, yardımsızken siler', () => {
  for (const [level, kept] of [['kolay', true], ['pro', false]]) {
    const g = createGame(W, { level }), s = world.spawn; g.ph.place(s.x, s.y, s.z, s.yaw); run(g, 0.5, {}); g.bus.emit('transfer', { id: 'x', name: 'Deneme', points: 1000 }); g.bus.emit('crash', { pos: g.P.pos, impact: 9, reason: 'deneme' });
    const e = g.log.filter(q => q.k === 'combo').at(-1); assert.equal(e.state, kept ? 'bank' : 'lost', level); if (kept) assert.ok(e.total > 300 && e.total < 1000, String(e.total));
  }
});
test('düzey oyun içinde değişince kurallar hemen değişir', () => {
  const g = createGame(W, { level: 'pro' }), w = g.P.rules.wall; g.store.setting('assist', 'kolay'); assert.ok(g.P.rules.wall > w); assert.equal(g.assist.level, 'kolay'); g.store.setting('assist', 'pro'); assert.equal(g.P.rules.wall, w);
});
test('daha iyi bisiklet kolayda da daha hızlı gezer', () => {
  const cruise = bike => { const g = createGame(W, { lo: { ...W.loadout, ...createGame(W, {}).store.data.loadout, bike } }); let top = 0; g.ph.place(90, 2.6, 166, -1.57); run(g, 8, () => { top = Math.max(top, g.P.speed); return {}; }); return top; }; // rıhtımda önüne masa çıkarsa sonda yavaşlar
  assert.ok(cruise('firtina') > cruise('marti') + 1.2);
});
test('kolay: kumsalda bırakılan bisiklet denize girmez; rıhtımdan uçan, yüzü karaya dönük ve yavaş döner', () => {
  for (const x of [-140, -100, -76]) for (const z of [180, 186]) {
    const g = createGame(W, {}); g.ph.place(x, ground.height(x, z, 400), z, 0, 4.5); run(g, 20); assert.equal(g.count.splash || 0, 0, `${x},${z}: ${g.count.splash} kez denizde`);
  }
  for (const x of [-52, -20, 30]) {
    const g = createGame(W, {}); g.ph.place(x, 2.6, 168, 0, 3); run(g, 1.8, { brake: 0.1 }); g.P.pos.set(x, -1, 181); run(g, 0.2); const P = g.P, ahead = d => ground.height(P.pos.x + Math.sin(P.yaw) * d, P.pos.z + Math.cos(P.yaw) * d, P.pos.y + 0.5);
    assert.ok(g.count.splash, 'denize uçmadı'); assert.ok(P.pos.y > 1 && ahead(3) > 1 && ahead(6) > 1, `${x}: yüzü denize dönük`); assert.ok(P.speed < 4.5, 'hızlı döndü ' + P.speed); run(g, 10); assert.equal(g.count.splash, 1, 'yeniden denize girdi');
  }
});
test('kolay: deniz üstündeki atlayışlar dokunmadan geçilir, rampanın ucunda bisiklet suya girmiş sayılmaz', () => {
  for (const id of ['iskele', 'mavna']) for (const off of [-0.8, 0, 0.8]) {
    const t = T(id), f = t.from, s = Math.sin(f.yaw), c = Math.cos(f.yaw), g = createGame(W, {}), P = g.P; let y = f.y, most = 0; for (let d = 0; d <= 12; d += 0.25) y = ground.height(f.x - s * d, f.z - c * d, y + 0.35);
    g.ph.place(f.x - s * 12 + c * off, y, f.z - c * 12 - s * off, f.yaw, 6); for (let k = 0; k < 360 && !g.count.transfer && !g.count.splash; k++) { g.frame({}); if (P.airborne && !most) most = P.speed; }
    assert.ok(g.count.transfer && !g.count.splash, `${id} ${off}: denize düştü`); assert.ok(most > t.minSpeed * 0.85, `${id}: rampadan ${most.toFixed(1)} m/sn ile çıktı`);
  }
});
test('kolay: dubada ve mavnada dokunmayan sürücü suya düşmeden döner, oklar kalastan karaya çıkarır', () => {
  const R = rng(5); let wet = 0, home = 0; for (const [x0, x1, z0, z1] of [[7.6, 10.4, 189, 196], [44, 46, 183, 194]]) for (let k = 0; k < 12; k++) {
    const g = createGame(W, {}), x = R.range(x0, x1), z = R.range(z0, z1); g.ph.place(x, ground.height(x, z, 3), z, k * 0.52, 2); run(g, 20); if (g.count.splash) wet++; // kenar kalaslarının üstünden kendiliğinden zıplamaz
  } assert.ok(wet <= 4, `24 sürücüden ${wet} tanesi denizde`);
  for (const [x, z] of [[9, 191], [45, 190]]) for (let k = 0; k < 4; k++) if (lab.errand('kolay', { x, y: 1.9, z }, { ...world.shuttleStops.find(s => s.id === 'liman') }, k, { limit: 60 }) < 60) home++; assert.ok(home >= 7, `8 sürücüden ${home} tanesi karaya çıktı`);
});
test('kolay: dar yarıkta yerinde sayan bisiklet kurtarılır; dönüş yeri de kapandaysa sokağa alınır', () => {
  const long = []; for (const [x0, z0, list] of [[74.3, 100.3, [[12, -1], [12, 0.5], [11, -0.5]]], [-84.3, -84.6, [[12, 0.5], [4, 0]]], [99.1, 97, [[4, 0], [12, 1]]], [-38.7, 30.3, [[9, 0.5], [15, -0.5]]]]) for (const [a, steer] of list) {
    const yaw = a / 8 * Math.PI, x = x0 - Math.sin(yaw) * 3, z = z0 - Math.cos(yaw) * 3, y0 = ground.height(x0, z0, 60), g = createGame(W, {}), P = g.P; g.ph.place(x, ground.height(x, z, y0 + 0.6), z, yaw, 3);
    let ax = P.pos.x, az = P.pos.z, stay = 0, most = 0; run(g, 24, () => { if (Math.hypot(P.pos.x - ax, P.pos.z - az) > 0.6) { ax = P.pos.x; az = P.pos.z; stay = 0; } else most = Math.max(most, stay += DT); return { steer }; }); if (most > 12) long.push(`${x0},${z0} yön ${a} çubuk ${steer}: ${most.toFixed(0)} sn`);
  } assert.deepEqual(long, [], 'yerinde saydı');
});
test('kolay: pedalı kesilip geri gelen bisiklet dik yerde çakılı kalmaz, kurtarma sayacı baştan almaz', () => {
  for (const [x, z, y, yaw] of [[1.15, -488.58, 166, 2.44], [0.6, -488.35, 166, 2.53]]) {
    const g = createGame(W, {}), P = g.P; let f = 0; g.missions.pace = () => (f++ % 6 < 3 ? 0 : 1.6); g.ph.place(x, ground.height(x, z, y), z, yaw, 0); const x0 = P.pos.x, z0 = P.pos.z;
    const t = run(g, 40, () => (Math.hypot(P.pos.x - x0, P.pos.z - z0) > 2.5 ? false : { steer: -1 })); assert.ok(t < 28, `${x},${z}: ${t.toFixed(0)} sn yerinde`);
  }
});
test('uzun rastgele sürüş: NaN yok, bir yere sıkışıp kalmaz', () => { // createGame her karede sayıları denetler
  const g = createGame(W, {}), R = rng(77), s = world.spawn, P = g.P; g.ph.place(s.x, s.y, s.z, s.yaw); let i = {}, n = 0, ax = P.pos.x, az = P.pos.z, pen = 0, worst = 0;
  run(g, 720, () => {
    if (--n < 0) { n = 10 + R() * 70; i = { steer: R() < 0.35 ? 0 : R.range(-1, 1), pitch: R() < 0.8 ? 0 : R.range(-1, 1), brake: R() < 0.06 ? 1 : 0, jump: R() < 0.2, trick: R() < 0.25 ? 'oto' : null, press: R() < 0.1 }; }
    if (Math.hypot(P.pos.x - ax, P.pos.z - az) > 5) { ax = P.pos.x; az = P.pos.z; pen = 0; } else worst = Math.max(worst, pen += DT); return i;
  }); assert.ok(worst < 30, `aynı yerde ${worst.toFixed(0)} sn`);
});
test('kendi pedallarken: yol servise çıkıyorsa bisiklet durakta durur, düğme ineceği durağı söyler ve basınca oraya çıkarır', () => {
  const top = world.shuttleStops.find(s => s.id === 'zirve'), at = world.shuttleStops.find(s => s.id === 'liman'); let ok = 0; const N = 4;
  for (let seed = 1; seed <= N; seed++) {
    const g = createGame(W, { auto: true, guide: true }), prompt = g.missions.prompt, drive = casual(g, { seed, buy: false, roam: 0 }); while (!g.guide.net.ready) g.guide.net.build(9999);
    g.missions.prompt = () => null; g.ph.place(at.x - 24, W.ground.height(at.x - 24, 171.5, 5), 171.5, Math.PI / 2); g.marker = { x: top.x + 10, y: top.y, z: top.z }; let seen = 0, still = 0; // sürücü düğmeye basmaz: ne kadar göründüğü ölçülür
    while (g.t < 80 && !(seen && still > 1.5)) { g.frame(drive()); const q = prompt(g.P); if (q?.text === 'Shuttle to ' + top.name) { seen += 1 / 60; if (Math.abs(g.P.speed) < 0.3) still += 1 / 60; } }
    if (seen > 1.5 && still > 1.5) { ok++; prompt(g.P).run(); assert.ok(Math.hypot(g.P.pos.x - top.x, g.P.pos.z - top.z) < 3); }
  }
  assert.ok(ok >= N - 1, `${ok}/${N}`);
});
test('teslimat yol tablosu dünyayla uyumlu (eskidiyse: node --import ./tools/node-assets.mjs dev/teslim-yol.mjs)', async () => {
  const { places, routes } = await import('../dev/teslim-yol.mjs'), { STOPS, WAYS } = await import('../src/game/teslim-yol.js'), M = routes(W); assert.deepEqual(STOPS, places(world).map(d => d.id));
  M.forEach((r, i) => r.forEach((d, j) => assert.ok(Math.abs(d - WAYS[i][j]) <= Math.max(30, d * 0.15), `${STOPS[i]} → ${STOPS[j]}: ölçülen ${d}, tablo ${WAYS[i][j]}`)));
});
test('ok ağı setin üstündeki açıklığı da kaplar: alttaki sokak yukarıyı dolu saydırmaz', async () => {
  const { createNet } = await import('../src/game/guide-net.js'), N = createNet(W).nodes, y = ground.height(-122, 104, 80), near = N.filter(n => Math.hypot(n.x + 122, n.z - 104) < 12);
  assert.ok(near.some(n => n.y < y - 5), 'aşağıda sokak düğümü yok: deneme yeri eskimiş'); assert.ok(near.some(n => Math.abs(n.y - y) < 3), 'yamaçta düğüm yok');
});

test('kolay: kararlı kıran parmak kazanır, tereddütlü parmağı yardım düzeltir', () => { // rıhtım boyunca giderken okun tersine; önüne bank, baba çıkan yerde yardım ikisini de tutar, onun için on iki yerden
  const go = (x, steer) => { const g = createGame(W, { level: 'kolay', guide: true }), P = g.P, job = { x: 90, y: 2.6, z: 171.5, kind: 'delivery' }; Object.defineProperty(g.missions, 'active', { get: () => job }); g.missions.hud = () => job; g.missions.route = () => null; while (!g.guide.net.ready) g.guide.net.build(9999);
    g.ph.place(x, 2.6, 171.5, Math.PI / 2, 7); run(g, 1.2, {}); const a = P.yaw; run(g, 0.7, { steer }); return wrap(P.yaw - a); };
  const all = steer => Array.from({ length: 12 }, (_, i) => go(-26 + i * 2.7, steer)), rest = all(0), up = (a, b) => a - b, hard = all(0.9).map(Math.abs).sort(up), soft = all(0.25).map((v, i) => Math.abs(v - rest[i])).sort(up), /* parmağın kendi payı: yolda bank, saksı varsa yardım parmak ortadayken de çevresinden dolanır */ say = L => L.map(v => v.toFixed(2)).join(' '); assert.ok(hard[5] > 0.75, `kararlı parmak ${say(hard)} rad`); assert.ok(soft[8] < 0.25, `tereddütlü parmak ${say(soft)} rad`);
});
test('kolay: denize ve duvara doğru zıplayan rıhtımda iner, durur ya da döner', () => {
  let wet = 0, n = 0; const crash = []; for (const x of [-52, -20, 5, 30, 48]) for (const yaw of [0, 0.5, -0.5]) for (const at of [170, 172.5]) { // yüzü denize dönük, hızla; parmak bir şey düzeltmiyor
    const g = createGame(W, {}), y = ground.height(x, at - 4, 4); if (y < 2) continue; n++; g.ph.place(x, y, at - 4, yaw, 8); run(g, 0.3, {}); run(g, 5, t => ({ jump: t < 0.1 || t > 1.4 && t < 1.5 })); wet += g.count.splash || 0; if (g.count.crash) crash.push(`${x} ${yaw}`);
  } assert.ok(n > 20 && !wet, `${n} denemede ${wet} kez denize uçtu`); assert.deepEqual(crash, []);
});
test('kolay: dudağa erken basılan Zıpla da transferi kaçırmaz; dudağa yakınsa orada, uzaksa hemen zıplatır', () => {
  const bad = []; let n = 0; for (const id of ['c9', 'roof10', 'c8', 'c5', 'c3']) for (const early of [0.12, 0.3, 0.5]) {
    const g = createGame(W, {}), P = g.P, it = g.missions.list.find(m => m.kind === 'transfer' && m.src?.id === id).id, t = T(id), s = Math.sin(t.from.yaw), c = Math.cos(t.from.yaw), a = g.missions.runUp(it); let hop = null, at = 0; g.bus.on('jump', e => { if (!e.auto && !hop) hop = (P.pos.x - t.from.x) * s + (P.pos.z - t.from.z) * c; });
    g.bus.emit('goto', a); g.missions.start(it); run(g, 12, t1 => { if (g.count.transfer) return false; const d = (t.from.x - P.pos.x) * s + (t.from.z - P.pos.z) * c; if (!at && P.speed > 3 && d > 0 && d < P.speed * early + 0.6) at = t1 || DT; return { jump: at > 0 && t1 < at + 0.08 }; }); n++;
    if (!g.count.transfer) bad.push(`${id} ${early}: olmadı`); else if (early < 0.2 && hop != null && hop < -2.2) bad.push(`${id} ${early}: dudaktan ${(-hop).toFixed(1)} m önce zıpladı`);
  } assert.ok(bad.length <= 1, `${n} denemede ${bad.join(', ')}`);
});
test('oklar köşeyi alçak duvarın üstünden kesmez: çarşıdan rampaya giren acemi avluda dönüp durmaz', () => {
  const at = n => world.deliveries.find(d => d.name === n); for (const [a, b, mean] of [['The Bike Shop', 'Upper Town', 45], ['Lighthouse', 'Lantern Hill', 85]]) { const T = [1, 2, 3, 4, 5, 6, 7, 8].map(k => lab.errand('kolay', at(a), at(b), k, { limit: 160 })), say = `${a} → ${b}: ${T.map(t => t.toFixed(0)).join(' ')} sn`; assert.ok(T.filter(t => t > 110).length <= 1, say); assert.ok(T.reduce((x, y) => x + y) / 8 < mean, say); } // sekiz acemiden en çok biri dolanır
});
test('kolay: rıhtımın, mendireğin ve iskelenin ucunda ağır giden, bir yana asılan oyuncu denize düşmez', () => { // yelpaze ön tekeri ve kayalık sahanlığı görür, kenarda dönen geri çekilir
  const wet = []; let n = 0; for (const [ad, x, z] of [['mendirek', -59.4, 196.4], ['mendirek yanı', -58.6, 190], ['iskele', 44.4, 196.4], ['rıhtım', 20, 174], ['transfer iskelesi', 5, 174.4]]) for (const yaw of [-1.57, -0.6, 0, 0.6, 1.57]) for (const v of [0.5, 2]) for (const steer of [-1, 0, 1]) {
    const g = createGame(W, {}), h = ground.height(x, z, 3), P = g.P; if ([-0.6, 0.6, 0.8].some(d => Math.abs(ground.height(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, h + 0.5) - h) > 0.3)) continue; n++; // tekeri baştan boşlukta olan yer sayılmaz
    g.ph.place(x, h, z, yaw, v); run(g, 5, t => (g.count.splash ? false : { steer: t < 3.5 ? steer : 0 })); if (g.count.splash) wet.push(`${ad} yön ${yaw} hız ${v} çubuk ${steer}`);
  } assert.ok(n > 100, `${n} deneme`); assert.deepEqual(wet, []);
});
test('ağır telefon (12 kare): bir dokunuş bir zıplama, inişte kendiliğinden yinelenmez', () => {
  const pts = LINES[0].pts, g = createGame(W, {}), drive = novice(g, follower(pts, 6), { seed: 500, jumps: false, tricks: false }), KARE = 1 / 12; let taps = 0, hops = 0, n = 0, next = 1.5; g.bus.on('jump', e => { if (!e.auto) hops++; });
  g.ph.place(pts[0][0], ground.height(pts[0][0], pts[0][1], 53), pts[0][1], Math.atan2(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]), 2);
  for (let t = 0; t < 45; t += KARE) { if (t > next) { next = t + 2.5; n = 2; taps++; } const i = drive(); i.trick = null; i.jump = n-- > 0; g.frame(i, KARE); } assert.ok(hops > taps * 0.6 && hops <= taps, `${taps} dokunuş, ${hops} zıplama`);
});
