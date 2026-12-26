import { mark } from '../i18n/index.js';

/**
 * Anlık ipuçları: yalnız oyuncu bir şeyde takılınca, kısa süre ve seyrek. Sonuç hep aynı nesnedir ({ text, icon }, sözü ui/hud.js çevirir) ya da null.
 * Yardımsız düzeyde ("pro") hiç konuşmaz.
 */
const STAY = 4.5, QUIET = 12; // sn: ekranda kalma, iki ipucu arası
const TRIES = 2, FALLS = 3, WINDOW = 60; // aynı transferi bu kadar kaçırınca; bir dakikada bu kadar düşünce

export function createHints({ player: P, bus, lines }) {
  const H = { text: '', icon: 'bulb' }, missed = new Map(), falls = [0, 0, 0]; let t = 0, left = 0, quiet = 4, run = null, v0 = 0, told = false, level = 'kolay', n = 0, wait = 0;
  const say = (text, icon = 'bulb') => { if (quiet > 0) return false; H.text = text; H.icon = icon; left = STAY; quiet = STAY + QUIET; return true; };

  // Transferin dudağından kalkıp karşıya varamayan oyuncuya tek bir şey söylenir: neyi değiştirsin
  bus?.on('takeoff', () => { const L = lines.cur; run = L?.kind === 'transfer' && L.lipS - lines.s < 2.5 ? L : null; v0 = P.speed; });
  bus?.on('transfer', e => { missed.delete(e.id); if (run?.id === e.id) run = null; });
  function judge() {
    const L = run; run = null; if (!L) return; const k = (missed.get(L.id) || 0) + 1; missed.set(L.id, k); if (k < TRIES) return;
    if (say(v0 < L.t.minSpeed * 0.94 ? mark('Start from further back') : mark('Hop right at the edge'), v0 < L.t.minSpeed * 0.94 ? 'up' : 'jump')) missed.set(L.id, 0);
  }
  bus?.on('land', () => { wait = 0.2; }); bus?.on('crash', () => { judge(); falls[n++ % FALLS] = t; }); // falls[n % FALLS]: en eskisi

  return {
    set level(v) { level = v; },
    /** parked: durmuş, gitmek için bir girdi bekliyor. */
    update(dt, parked) {
      t += dt; if (wait > 0 && (wait -= dt) <= 0) judge(); // transfer olayı inişle aynı karede gelir, ondan sonra karar verilir
      if (level === 'pro') return null; if (quiet > 0) quiet -= dt;
      if (parked > 2.5) { H.text = mark('Steer to set off'); H.icon = 'right'; return H; } if (left > 0) { left -= dt; return left > 0 ? H : null; }
      if (level === 'normal' && !told && n >= FALLS && t - falls[n % FALLS] < WINDOW) told = say(mark('Too hard? Pick Easy in the settings'), 'gear');
      return left > 0 ? H : null;
    },
  };
}
