import { mark } from '../i18n/index.js';

/**
 * Anlık ipuçları: yalnız oyuncu bir şeyde takılınca, kısa süre ve seyrek. Sonuç hep aynı nesnedir ({ text, icon }, sözü ui/hud.js çevirir) ya da null.
 * Yardımsız düzeyde ("pro") hiç konuşmaz.
 */
const STAY = 4.5, QUIET = 12; // sn: ekranda kalma, iki ipucu arası
const TRIES = 2, FALLS = 3, WINDOW = 60; // aynı transferi bu kadar kaçırınca; bir dakikada bu kadar düşünce
const TUT = 'ipucu:uclu:', DOLU = 0.9, KENAR = [-0.03, 0.06]; // bir kez söylenen ipuçlarının kaydı; üçlüye yeten doluluk; tuşun bırakılabileceği an, gövde kenara göre (sn)

export function createHints({ player: P, bus, lines, store }) {
  const H = { text: '', icon: 'bulb' }, missed = new Map(), falls = [0, 0, 0]; let t = 0, left = 0, quiet = 4, run = null, v0 = 0, told = false, level = 'kolay', n = 0, wait = 0;
  const say = (text, icon = 'bulb') => { if (quiet > 0) return false; H.text = text; H.icon = icon; left = STAY; quiet = STAY + QUIET; return true; };

  // Transferin dudağından kalkıp karşıya varamayan oyuncuya tek bir şey söylenir: neyi değiştirsin
  bus?.on('takeoff', () => { const L = lines.cur; run = L?.kind === 'transfer' && !L.t.el && L.lipS - lines.s < 2.5 ? L : null; v0 = P.speed; });
  bus?.on('transfer', e => { missed.delete(e.id); if (run?.id === e.id) run = null; });
  function judge() {
    const L = run; run = null; if (!L) return; const k = (missed.get(L.id) || 0) + 1; missed.set(L.id, k); if (k < TRIES) return;
    if (say(v0 < L.t.minSpeed * 0.94 ? mark('Start from further back') : mark('Hop right at the edge'), v0 < L.t.minSpeed * 0.94 ? 'up' : 'jump')) missed.set(L.id, 0);
  }
  bus?.on('land', () => { wait = 0.2; }); bus?.on('crash', () => { judge(); falls[n++ % FALLS] = t; }); // falls[n % FALLS]: en eskisi

  /**
   * Elden zıplanan kenar (macka-data.js el): takılana gerçek nedeni söylenir. Üçlüsü kısa düşenin basışına, bıraktığı yere, sonra hızına bakılır; aynı neden ikinci kez görülünce söylenir, her biri ömürde bir kez.
   * Hızla gelip hiç zıplamadan inene de zıplamanın kendisi. Buradaki sözler ustaya söylenmez.
   */
  let uclu = null, neden = ''; const say2 = { bas: mark('Hold jump longer for the triple'), kenar: mark('Let go of jump right at the edge'), hiz: mark('More speed for the triple'), hic: mark('Hold jump, let go at the edge') }, kez = {};
  const yol = L => (P.pos.x - L.lipX) * L.dirX + (P.pos.z - L.lipZ) * L.dirZ, yan = L => Math.abs((P.pos.x - L.lipX) * L.dirZ - (P.pos.z - L.lipZ) * L.dirX);
  const kenarda = (far, f) => lines.transfers.find(L => L.t.el && f(L.t) && Math.abs(P.pos.y - L.lipY) < 3 && Math.abs(yol(L)) < far && yan(L) < L.t.from.w / 2 + 1) || null;
  bus?.on('jump', e => {
    uclu = e.auto ? null : kenarda(6, t => t.feat && t.size > 2); if (!uclu) return; const s = yol(uclu) / Math.max(P.speed, 3); neden = e.k < DOLU ? 'bas' : s < KENAR[0] || s > KENAR[1] ? 'kenar' : 'hiz';
  });
  bus?.on('transfer', e => { if (e.id === uclu?.id) { uclu = null; kez.bas = kez.kenar = kez.hiz = 0; } });
  bus?.on('stairs', e => { if (e.phase === 'in' && e.v > 7 && !(P.charge > 0) && P.lift.t > 1 && kenarda(2, () => true)) soyle('hic'); });
  function soyle(id) { if (level === 'pro' || !store || store.data.done[TUT + id]) return; if ((kez[id] = (kez[id] || 0) + 1) < TRIES) return; quiet = 0; say(say2[id], 'jump'); store.data.done[TUT + id] = 1; store.touch(); }
  function tut() { if (!uclu) return; uclu = null; soyle(neden); }

  return {
    set level(v) { level = v; },
    /** parked: durmuş, gitmek için bir girdi bekliyor. */
    update(dt, parked) {
      t += dt; if (wait > 0 && (wait -= dt) <= 0) { judge(); tut(); } // transfer olayı inişle aynı karede gelir, ondan sonra karar verilir
      if (level === 'pro') return null; if (quiet > 0) quiet -= dt;
      if (parked > 2.5) { H.text = mark('Steer to set off'); H.icon = 'right'; return H; } if (left > 0) { left -= dt; return left > 0 ? H : null; }
      if (level === 'normal' && !told && n >= FALLS && t - falls[n % FALLS] < WINDOW) told = say(mark('Too hard? Pick Easy in the settings'), 'gear');
      return left > 0 ? H : null;
    },
  };
}
