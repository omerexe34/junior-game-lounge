// Kabul sınaması: bugünkü tempo ve döngü (src/core/tempo.js) sanal telefonlarda. Sayılan şey resimlerin EKRANA ÇIKIŞ anlarıdır (dev/telefon.mjs), geri çağrılar değil.
// Eski tempoyla yan yana tablo: node dev/tempo-yarisi.mjs
import test from 'node:test'; import assert from 'node:assert/strict'; import { PHONES, drive, dusk, heat35, look } from '../dev/telefon.mjs';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} yerine ${b} beklendi`), pc = v => `%${(100 * v).toFixed(1)}`, phone = (gpu, hz = 60, more = {}) => ({ gpu, hz, slack: 500 / (typeof hz === 'function' ? 60 : hz), gov: 0.85, seed: 5, ...more });
const three = ['Mali-G57 MC2', 'Adreno 610 (600)', 'Mali-G52 MC1'], say = (n, a, r) => `${n}: geç ${pc(a.late)}, çok geç ${pc(a.over)}, ${a.fps}/sn, ${a.mp.toFixed(2)} mp, değişim ${JSON.stringify(a.rates)} (${r.pacer.state.why})`;
/** Bir koşu akıcı mı? late, over: pay sınırları. */
const smooth = (name, r, { from = 3, to, late = 0.03, over = 0.01, rates = 0 } = {}) => { const a = look(r.phone, { from, to }), m = say(name, a, r); assert.ok(a.n > 50, `${name}: resim yok`); assert.ok(a.late <= late, m); assert.ok(a.over <= over, m); assert.ok(a.jump < 0.06, `${m} netlik sıçradı ${pc(a.jump)}`); assert.ok(a.rates.length <= rates, m); return a; };

for (const hz of [60, 90, 120]) test(`yirmi dakika, on telefon, ${hz} Hz: yer değişimi, %35 ısınma, akşam`, () => {
  let sum = 0; for (const gpu of Object.keys(PHONES)) {
    const r = drive(phone(gpu, hz, { heat: heat35, night: dusk }), 1200), a = look(r.phone), first = look(r.phone, { to: 60 }), m = say(gpu, a, r); sum += a.late;
    assert.ok(a.late <= 0.05, m); assert.ok(a.over <= 0.01, m); assert.ok(a.jump < 0.06, `${m} çeyrek saniyede netlik ${pc(a.jump)} değişti`); assert.equal(first.rates.length, 0, `${m} ilk dakikada kare hızı değişti`); assert.ok(a.rates.length <= 1, m); assert.ok(a.mp > 0.3 && a.fps >= 20, m);
    assert.ok(Math.abs(r.steps.slice(1).reduce((x, y) => x + y, 0) / 1200 - 1) < 0.003, `${gpu}: oyunun saati ${r.sim.toFixed(1)} sn`);
  }
  assert.ok(sum / 10 < 0.01, `ortalama geç ${pc(sum / 10)}`);
});
test('başlar başlamaz ağır bir yer: netlik iner, kare hızı kalır', () => { for (const g of three) smooth(g, drive(phone(g), 60, { settleAt: 4, scene: s => ({ name: 'ride', load: s > 5 ? 1.6 : 1 }) })); });
test('menüde boş kalıp saatini düşüren ekran kartı: dönünce birkaç kareden çok sürmez', () => {
  for (const g of three) { const r = drive(phone(g), 90, { scene: s => (s > 30 && s < 50 ? { name: 'still', load: 0.1 } : { name: 'ride', load: 1 }) }); smooth(g, r, { from: 51, to: 90 }); assert.ok(look(r.phone, { from: 49.5, to: 52 }).uneven <= 2, g); }
});
test('saatini hep dolu tutan yönetici (%93): netlik boşuna inmez', () => { for (const g of three) { const a = smooth(g, drive(phone(g, 60, { gov: 0.93 }), 300)); assert.ok(a.mp > (g === 'Mali-G52 MC1' ? 0.6 : 0.85), `${g}: ${a.mp}`); } });
test('saatini hep dolu tutan yönetici, sıcak gece: kart yetişirken kare hızı boşuna düşmez', () => { for (const [g, hz] of [['Mali-G52 MC2', 90], ['Mali-G52 MC2', 120], ['Adreno 610 (600)', 90], ['Mali-G52 MC1', 60]]) smooth(`${g} ${hz} Hz`, drive(phone(g, hz, { gov: 0.93, heat: heat35, night: dusk }), 1200)); });
test('ölçü iki kat yanıldıysa: sürüş yine düzgün', () => {
  for (const g of three) { const { F, B, cpu: c } = PHONES[g]; smooth(`${g} yavaş çıktı`, drive(phone(g), 180, { boot: { F: F / 2 + 1, B: B / 2, cpu: { oyun: c / 4, cizim: c / 4, sayfa: 1 } } }), { rates: 1 }); smooth(`${g} hızlı çıktı`, drive(phone(g), 180, { settleAt: 6, boot: { F: F * 2 + 1, B: B * 2, cpu: { oyun: c * 0.6, cizim: c * 0.6, sayfa: 3 } } }), { rates: 1 }); }
});
test('ölçü patladı: güvenli varsayılanla düzgün sürüş', () => { for (const g of three) { const c = PHONES[g].cpu; smooth(g, drive(phone(g), 120, { settleAt: 6, boot: { F: NaN, B: -3, cpu: { oyun: c * 0.4, cizim: c * 0.4, sayfa: c * 0.2 } } }), { rates: 1 }); } });
test('60 ile 90 arasında gidip gelen ekran: her değişim bir kez, takılmadan izlenir', () => { for (const g of three) smooth(g, drive(phone(g, s => (Math.floor(s / 20) % 2 ? 60 : 90)), 120), { rates: 5 }); });
test('pil koruma geri çağrıyı 30a indirdi: resimler yine eşit aralıklı', () => {
  for (const g of three) { const r = drive(phone(g, 60, { raf: s => (s > 20 ? 30 : 60) }), 90), t = r.phone.pres.filter(p => p.t > 22000).map(p => p.t); let odd = 0; for (let i = 1; i < t.length; i++) if (Math.abs(t[i] - t[i - 1] - 1000 / 30) > 4) odd++; assert.ok(odd / t.length < 0.02, `${g}: ${odd} / ${t.length}`); }
});
test('beş dakika arka planda kaldıktan sonra: tek olağan adım, düzgün sürüş', () => { for (const g of three) { const r = drive(phone(g, 60, { cut: [[30, 300]] }), 400); smooth(g, r, { from: 331 }); assert.ok(Math.max(...r.steps) <= 0.0501); assert.ok(r.sim < 102 && r.sim > 98, `${r.sim}`); } });
// Yedek resimle süren ağır telefonda resim 120 Hz'in ya bu ya bir sonraki tazelemesine düşer: 17 yerine arada 25 ms; bir resim hiç atlanmaz (over)
test('120 Hz ekranda 60 geri çağrı', () => { for (const g of three) smooth(g, drive(phone(g, 120, { raf: 60 }), 120), { late: g === 'Adreno 610 (600)' ? 0.12 : 0.03 }); });
test('devir yolu yoksa (eski tarayıcı): 60 Hz ekranda her karede yetişen telefon aynı, ötekiler sınırda', () => {
  for (const g of ['Mali-G57 MC2', 'Adreno 618', 'Adreno 730']) smooth(g, drive(phone(g, 60, { heat: heat35, night: dusk }), 900, { late: false })); smooth('Mali-G52 MC1', drive(phone('Mali-G52 MC1'), 180, { late: false }), { late: 0.12 });
});
test('yavaş işlemci, 60 kare: yedekteki resim uzun kareyi örter; yedek yalnız gerekince tutulur', () => {
  const go = late => { const r = drive(phone('Adreno 610 (600)', 60, { heat: heat35, night: dusk }), 1200, { late, mode: '60' }); return { ...look(r.phone), spare: r.pacer.state.spare, queued: r.pacer.queued }; }, a = go(true), b = go(false);
  assert.ok(a.spare && a.queued && !b.spare && !b.queued); assert.ok(a.over < 0.004 && b.over > 3 * a.over, `yedekli ${pc(a.over)}, yedeksiz ${pc(b.over)}`); const fast = drive(phone('Adreno 730'), 20); assert.ok(!fast.pacer.state.spare && !fast.pacer.queued, 'hızlı telefonda boşuna gecikme yok');
});
test('açılışta hızlı görünen işlemciyle de sürüş düzgün; ekran 90 iken 60 olunca yedek resim tutulur', () => {
  const fast = drive(phone('Adreno 610 (600)', 60, { heat: heat35 }), 300, { boot: { F: 1.5, B: 9.4, cpu: { oyun: 2, cizim: 2, sayfa: 1 } } }), a = smooth('hızlı göründü', fast, { late: 0.006, over: 0.006 }); assert.equal(a.fps, 60);
  const hop = drive(phone('Adreno 610 (600)', s => (s < 20 ? 90 : 60)), 60).pacer; assert.deepEqual([hop.step, hop.state.spare, hop.queued], [1, true, true]);
});
test('dükkân: durgun oda birkaç saniyede ekranın kendi piksellerine çıkar, yavaş kartta yetiştiği kadarına; çıkınca sürüş aynı netlikle sürer', () => {
  for (const [g, least] of [['Adreno 730', 2.55], ['Mali-G68 MC4', 2.5], ['Adreno 618', 2.5], ['Mali-G57 MC2', 2], ['Adreno 610 (600)', 1.3], ['Mali-G52 MC2', 1], ['Mali-G52 MC1', 0.6]]) {
    const r = drive(phone(g), 60, { scene: s => (s > 20 && s < 40 ? { name: 'room', load: 0.5 } : { name: 'ride', load: 1 }) }), room = look(r.phone, { from: 26, to: 40 }), was = look(r.phone, { from: 15, to: 20 }), back = look(r.phone, { from: 41, to: 60 });
    assert.ok(room.mp > least, say(g + ' oda', room, r)); assert.ok(room.mp > 1.25 * was.mp || was.mp > 2, say(g + ' oda', room, r)); assert.ok(room.over < 0.02, say(g + ' oda', room, r)); near(back.mp, was.mp, 0.12 * was.mp); assert.ok(back.over < 0.01, say(g + ' dönüş', back, r)); assert.equal(back.rates.length, 0);
  }
});
test('zorla seçilen hızlar', () => { assert.equal(smooth('30', drive(phone('Adreno 730', 60), 60, { mode: '30' })).fps, 30); assert.equal(smooth('max', drive(phone('Adreno 730', 120), 60, { mode: 'max' })).fps, 120); assert.equal(smooth('60', drive(phone('Mali-G57 MC2', 120), 60, { mode: '60' })).fps, 60); });
test('ikinci açılış: birinci açılışta yetişilemeyen hız denenmez, sürüş baştan düzgün', () => {
  const o = phone('Mali-G52 MC1', 60, { heat: () => 1.54 }), boot = { F: 0.5, B: 5, cpu: { oyun: 3, cizim: 3, sayfa: 1 } }, first = drive(o, 120, { boot }), { memo } = first.pacer; assert.equal(first.pacer.step, 2, 'sınama boşa çıktı: sıcak telefonda hız düşmedi'); assert.equal(look(first.phone).rates.length, 1); near(memo.E, 1000 / 60, 0.1); assert.equal(memo.wait, 3);
  assert.equal(smooth('ikinci', drive({ ...o, seed: 9 }, 60, { boot, memo }), { from: 0.5 }).fps, 30);
});
