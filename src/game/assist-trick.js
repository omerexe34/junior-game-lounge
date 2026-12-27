import { needOf, spins } from './trick-time.js';

/**
 * Tek "Hareket" düğmesi: basılınca kalan hava süresine sığan ve o komboda henüz yapılmamış bir hareket seçer.
 * Dokunup bırakmak kısa halini, basılı tutmak uzun (ya da çift tur) halini yapar; havadayken yeniden basmak yenisini sıraya koyar.
 * Yerdeyken ya da inişe yetişmeyecek kadar geç basılan istek unutulmaz (owed): kolayda yardım kendiliğinden zıplatır, hareket o uçuşta yapılır.
 */
// size: gösterişi. Yetip yetmediğini trick-time.js söyler: fizik de aynı sayıya bakar
const LIST = [['tailwhip', 5], ['superman', 4.6], ['barspin', 3.8], ['whip', 3.7], ['tabletop', 3.4], ['nohander', 3.2], ['cancan', 3], ['nofoot', 2.1], ['xup', 2], ['onehand', 1]].map(([id, size]) => ({ id, size, spin: spins(id) }));
const EARLY = 0.35, TAP = 0.34, KEEP = 1.6, SOON = 0.4; // KEEP: borç hareketin beklediği en uzun süre (sn), SOON: zıplamadan bu kadar önce (ya da çömelirken) basılan hareket her düzeyde o uçuşta yapılır

export function createTrickPicker({ player: P, bus }) {
  const used = new Map(); // hareket -> en son kaçıncı seçimde ve bu komboda yapıldı mı
  let combo = new Set(), was = null, wish = 9, cur = null, hold = 0, queued = false, turn = 0, seed = 7, air = false, asked = null, owed = null, owedT = 0, soon = null, soonT = 0, began = false;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, known = id => { const t = LIST.find(t => t.id === id.split(':')[0]); return t ? { ...t, ask: id } : null; };
  bus?.on('trick', t => { if (t?.id) combo.add(t.id.replace(/\d+$/, '')); }); bus?.on('combo', c => { if (c.state !== 'add') combo.clear(); });
  for (const k of ['crash', 'respawn', 'mount']) bus?.on(k, () => { asked = owed = soon = null; });

  /** left saniyeye sığan (most'tan küçük) en gösterişli hareket. */
  function choose(left, most = 9) {
    let best = null, top = -1e9;
    for (const t of LIST) {
      const need = needOf(t.id, P.deft, P.able); if (need > left - 0.015 || need >= most) continue; const last = used.get(t.id), age = last == null ? 9 : turn - last;
      const v = t.size - (combo.has(t.id) ? 4 : 0) - (age < 2 ? 3 : age < 4 ? 1.2 : 0) + rnd() * 1.4; if (v > top) { top = v; best = t; }
    } if (best) used.set(best.id, ++turn); return best;
  }
  /** Adıyla istenen hareket kalan süreye sığmıyorsa sığan bir küçüğü (less); hiçbiri sığmıyorsa istenenin kendisi. */
  function fit(q) { const t = known(q); if (!t || needOf(t.id, P.deft) <= P.left - 0.015) return t; const s = choose(P.left, needOf(t.id, P.deft)); return s ? { ...s, less: true } : t; }
  /** want: basılı hareket ('oto', belirli bir hareket ya da null), keep: yetişmeyen istek için yardım yeniden zıplatsın (kolay), raw: adıyla istenen harekete dokunma (pro): ne basıldıysa o, basıldığı an. Fiziğe verilecek hareket kimliğini (ya da null) döner. */
  function pick(dt, want, keep = false, raw = false) {
    const fresh = want === 'oto' && was !== 'oto', touched = want && want !== was; was = want; if (fresh) wish = 0; else wish += dt;
    if (owed && (owedT += dt) > KEEP) owed = null;
    if (!P.airborne) {
      if (touched) { soon = want; soonT = 0; } else if (soon && (soonT += P.squat > 0 || P.charge > 0 || P.crouch > 0.3 || P.lift?.t < 0.2 ? 0 : dt) > SOON) soon = null; // çömelen ya da tekerleri kalkmakta olan bisiklette istek eskimez
      if (keep && (touched || air && asked)) { owed = touched ? want : asked; owedT = 0; } // yerde basıldı ya da uçuşa yetişmedi
      air = false; asked = null; cur = null; queued = false; hold = 0; return want === 'oto' ? null : want;
    }
    const first = !air; if (first) { air = true; hold = 0; const q = owed || (raw && soon !== 'oto' ? null : soon); if (q === 'oto') wish = 0; else if (q && !want) { cur = fit(q); began = false; } owed = soon = null; }
    if (touched) asked = want; if (P.trick) asked = null;
    if (want && want !== 'oto') { if (!raw && (touched || first) && !P.trick) { cur = fit(want); began = false; hold = 0; } if (raw || !cur?.less) { cur = null; return want; } }
    if (cur && P.trick?.id === cur.id) began = true;
    if (cur && !began && !cur.ask && hold > 0.03) { cur = choose(P.left, needOf(cur.id, P.deft, P.able)); hold = 0; } // kestirim kısaldı, fizik başlatmadı: aynı anda bir küçüğü denenir
    if (cur && P.trick?.id !== cur.id && hold > 0.12) cur = null; // bitti (fizik topladı)
    if (cur) { if (fresh && hold > 0.15) queued = true; hold += dt; return (want && !queued) || hold < (cur.spin ? 0.1 : TAP) ? cur.ask || cur.id : null; }
    if (P.trick || !(queued || wish < EARLY && (fresh || P.airTime < EARLY + 0.1))) return null;
    cur = choose(P.left); began = queued = false; wish = 9; hold = 0; return cur ? cur.id : null;
  }
  return { pick, get owed() { return owed; } };
}
