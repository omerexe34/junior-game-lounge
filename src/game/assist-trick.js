/**
 * Tek "Hareket" düğmesi: basılınca kalan hava süresine sığan ve o komboda henüz yapılmamış bir hareket seçer.
 * Dokunup bırakmak kısa halini, basılı tutmak uzun (ya da çift tur) halini yapar; havadayken yeniden basmak yenisini sıraya koyar.
 */
// need: hareketi tam gösterip toplamaya yeten süre (sn), size: gösterişi, spin: tam tur isteyen
const LIST = [
  { id: 'tailwhip', need: 0.74, size: 5, spin: true }, { id: 'superman', need: 0.8, size: 4.6 }, { id: 'barspin', need: 0.56, size: 3.8, spin: true }, { id: 'tabletop', need: 0.6, size: 3.4 },
  { id: 'nohander', need: 0.62, size: 3.2 }, { id: 'cancan', need: 0.6, size: 3 }, { id: 'xup', need: 0.46, size: 2 }, { id: 'nofoot', need: 0.46, size: 2.1 }, { id: 'onehand', need: 0.4, size: 1 },
];
const EARLY = 0.35, TAP = 0.34;

export function createTrickPicker({ player: P, bus }) {
  const used = new Map(); // hareket -> en son kaçıncı seçimde ve bu komboda yapıldı mı
  let combo = new Set(), was = false, wish = 9, cur = null, hold = 0, queued = false, turn = 0, seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  bus?.on('trick', t => { if (t?.id) combo.add(t.id.replace(/\d+$/, '')); }); bus?.on('combo', c => { if (c.state !== 'add') combo.clear(); });

  function choose(left) {
    let best = null, top = -1e9; for (const t of LIST) {
      if (t.need > left) continue; const last = used.get(t.id), age = last == null ? 9 : turn - last;
      const v = t.size - (combo.has(t.id) ? 4 : 0) - (age < 2 ? 3 : age < 4 ? 1.2 : 0) + rnd() * 1.4; if (v > top) { top = v; best = t; }
    } if (best) used.set(best.id, ++turn); return best;
  }
  /** input.trick === 'oto' iken çağrılır; fiziğe verilecek gerçek hareket kimliğini (ya da null) döner. */
  return function pick(dt, pressed) {
    const fresh = pressed && !was; was = pressed; if (fresh) wish = 0; else wish += dt;
    if (!P.airborne) { cur = null; queued = false; hold = 0; return null; }
    const left = P.landing ? P.landing.t : 0.9;
    if (cur && P.trick?.id !== cur.id && hold > 0.12) cur = null; // bitti (fizik topladı)
    if (cur) { if (fresh && hold > 0.15) queued = true; hold += dt; return (pressed && !queued) || hold < (cur.spin ? 0.1 : TAP) ? cur.id : null; }
    if (P.trick || !(queued || wish < EARLY && (fresh || P.airTime < EARLY + 0.1))) return null;
    cur = choose(left - 0.03); queued = false; wish = 9; hold = 0; return cur ? cur.id : null;
  };
}
