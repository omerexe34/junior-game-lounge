/**
 * Kare temposu yarışı: sanal telefonlarda (dev/telefon.mjs) bugünkü tempo ile 2.1.2 sürümünün temposu yan yana.
 *   node dev/tempo-yarisi.mjs [--hz 60|90|120] [--raf 60] [--dk 20] [--gpu Mali] [--dogrudan] [--ayrinti] [--yalniz yeni|eski]
 * Her telefon üç kez sürer (birleştiricinin payı ve saat yöneticisi değişir). Sayılar resimlerin EKRANA ÇIKIŞ anlarındandır:
 *   geç: aralığı 1,2 kare süresini aşan resimlerin payı. çok geç: 1,5'i aşan. dalgalı: içinde en az iki düzensiz aralık olan saniyelerin payı. sıçrama: çeyrek saniyedeki en büyük kenar boyu değişimi.
 */
import { execFileSync } from 'node:child_process'; import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url';
import { PHONES, createPhone, drive, dusk, heat35, look } from './telefon.mjs';

const OLD = 'fb687de', arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; }, has = n => process.argv.includes('--' + n);
/** Eski tempo git geçmişinden okunur: kaynakta tutulmaz. */
export async function loadOld() {
  const dir = mkdtempSync(join(tmpdir(), 'jf-tempo-')); for (const f of ['quality.js', 'device.js']) writeFileSync(join(dir, f), execFileSync('git', ['show', `${OLD}:src/core/${f}`], { cwd: new URL('..', import.meta.url) }));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}'); const Q = await import(pathToFileURL(join(dir, 'quality.js'))), D = await import(pathToFileURL(join(dir, 'device.js'))); rmSync(dir, { recursive: true, force: true }); return { ...Q, gpuLevel: D.gpuLevel };
}
/** Eski tempo aynı telefonda: ekran kartının adına göre 1,2 ya da 0,6 milyon pikselle başlar, basamaklarını kendi seçer, tuvali yeniden ayırır (15 ms). */
export function driveOld({ createPacer, gpuLevel }, o, seconds) {
  const phone = createPhone(o), P = 1000 / (o.raf || o.hz || 60), mid = gpuLevel(String(o.gpu)) !== 'low', full = Math.min(mid ? 1.2 : 0.6, phone.screenMp), base = Math.sqrt(full * 1e6 / (844 * 390)); let dpr = base, extra = 0, ask = null, asking = false, sim = 0;
  const pacer = createPacer({ quality: { level: mid ? 'mid' : 'low', dpr: 2, px: 1 }, base: () => base, floor: Math.min(base, 360 / 390), now: phone.now, resize: d => { dpr = d; extra = 1; }, detail: d => { phone.detail = d; }, gpu: { sample: cb => { ask = cb; } } });
  { let t = 0; pacer.calibrate(f => f(t += P)); } dpr = pacer.dpr;
  phone.run(seconds, t => {
    const dt = pacer.begin(t); if (!dt) return; sim += dt; if (extra) { phone.work('sayfa', 2); extra = 0; } phone.work('oyun'); const pic = phone.draw(full * (dpr / base) ** 2, { sim, every: pacer.state.step * P }); pacer.end();
    if (ask && !asking) { const f = ask, t0 = phone.now(); ask = null; asking = true; const go = () => { if (phone.done(pic) || phone.now() - t0 > 80) { asking = false; f(phone.now() - t0); } else phone.after(2, go); }; phone.after(2, go); }
  });
  return { phone, pacer };
}
/** Bir telefonun üç koşusu: ortalama ve en kötü. cases: [birleştiricinin payı (tazelemenin kesri), saat yöneticisinin tuttuğu doluluk]. Pay tam tazelemeye yakın seçilmez: orada boş sayfa bile titrer. */
export function race(run, o, seconds, cases = [[0.14, 0.85], [0.5, 0], [0.74, 0.85]]) {
  const all = cases.map(([part, gov], i) => { const r = run({ heat: heat35, night: dusk, ...o, slack: part * 1000 / o.hz, gov, seed: 11 + 97 * i }, seconds), a = look(r.phone), b = look(r.phone, { to: 60 }); return { ...a, uneven: a.uneven / a.seconds, first: b.late, mp1: b.mp, rates1: b.rates.length, rates: a.rates.length, r }; });
  const avg = k => all.reduce((s, x) => s + x[k], 0) / all.length, max = k => Math.max(...all.map(x => x[k])); return { all, avg, max };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dk = +arg('dk', 20), raf = +arg('raf', 0), only = arg('gpu', ''), late = !has('dogrudan'), kinds = arg('yalniz', '') ? [arg('yalniz')] : ['eski', 'yeni'], old = kinds.includes('eski') && await loadOld(), pc = v => (100 * v).toFixed(1).padStart(5);
  for (const hz of arg('hz', '60,90,120').split(',').map(Number)) {
    console.log(`\n${hz} Hz${raf ? `, geri çağrı ${raf}` : ''}, ${dk} dakika, yer değişimi + %35 ısınma + akşam${late ? '' : ', doğrudan yol'}`); console.log('telefon            tempo   geç   (en k.)  çok geç  dalgalı sn  ilk dk  kare/sn   mp ilk>ort  hız değ.  sıçrama');
    const sum = {}; for (const gpu of Object.keys(PHONES).filter(n => n.includes(only))) for (const kind of kinds) {
      const o = { gpu, hz, ...(raf ? { raf } : {}) }, { all, avg, max } = race(kind === 'eski' ? (a, s) => driveOld(old, a, s) : (a, s) => drive(a, s, { late }), o, dk * 60), t = sum[kind] ||= { n: 0, late: 0, over: 0, bad: 0 };
      t.n += all.length; t.late += avg('late') * all.length; t.over += avg('over') * all.length; t.bad += all.filter(x => x.late > 0.05 || x.over > 0.01).length;
      console.log(`${gpu.padEnd(18)} ${kind}  ${pc(avg('late'))} (${pc(max('late'))}) ${pc(avg('over'))}   ${pc(avg('uneven'))}      ${pc(max('first'))}   ${[...new Set(all.map(x => x.fps))].join('/').padEnd(8)} ${avg('mp1').toFixed(2)}>${avg('mp').toFixed(2)}   ${max('rates')} (${max('rates1')})    ${pc(max('jump'))}`);
      if (has('ayrinti')) for (const x of all) { const s = x.r.pacer.state; console.log(`     fps ${x.fps} mp ${x.mp.toFixed(2)} geç ${pc(x.late)} değişim ${JSON.stringify(x.rates)} işlemci ${typeof s.cpu === 'number' ? s.cpu.toFixed(1) : '-'} neden ${s.why || '-'} yer ${s.when ?? '-'} k ${s.k?.toFixed(2) ?? '-'}`); }
    }
    for (const k in sum) console.log(`HEPSİ ${k}: geç %${(100 * sum[k].late / sum[k].n).toFixed(2)}, çok geç %${(100 * sum[k].over / sum[k].n).toFixed(2)}, sınır dışı koşu ${sum[k].bad}/${sum[k].n}`);
  }
}
