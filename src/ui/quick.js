import { h, icon, dist, tl, clock } from './dom.js';
import { deriveStats } from '../data/catalog.js';
import { missionId, isDone, isMountain, MEDAL_NAME } from './worldinfo.js';

/**
 * "Yukarı çık": hatların listesi. Başta önerilen (hiç inilmemiş, sonra madalyası en düşük), ardından ötekiler; altta tek dokunuşluk yerler.
 * Hatlar görevlerden (missions.lines), yerler dünyadan okunur.
 */
const MEDAL = ['', 'bronze', 'silver', 'gold'];
export function createQuick(ctx) {
  const lines = h('div.hatlar'), spots = h('div.yerler'), el = ctx.frame('quick', 'Yukarı çık', 'summit', h('div.fill.scroll', null, lines, spots)), recent = [];

  /** Bisikletin kaldıracağı zorlukta, daha yapılmamış ve yakın bir transfer. */
  function suited(me) {
    const s = deriveStats(ctx.store.data.loadout), want = 1 + ((s.jump + s.air + s.susp) / 3 - 25) / 20, fast = 6.2 + s.speed * 0.062;
    let best = null, low = 1e9;
    for (const t of ctx.world?.transfers || []) {
      const k = Math.abs(t.difficulty - want) + Math.max(0, (t.minSpeed || 0) - fast) * 2 + (isDone(ctx, t.id) ? 3 : 0) + (recent.includes(t.id) ? 2 : 0)
        + Math.hypot(t.from.x - me.x, t.from.z - me.z) / 160;
      if (k < low) { low = k; best = t; }
    }
    return best;
  }
  function toTransfer(t) { recent.unshift(t.id); recent.length = Math.min(recent.length, 3); ctx.act('gotoTransfer', missionId(ctx, 'transfer', t.id)); }

  /** Önerilen hattın vaadi: hiç inilmemişte ödül, sonra alınmamış bir üst madalyanın süresi. */
  const promise = (l, n) => { const m = MEDAL[l.item.medal + 1]; return n ? (m ? `${MEDAL_NAME[m]} için ${clock(l.item.src.times[m])}` : 'Rekorunu geç') : `İlk inişte ${tl(l.item.reward)}`; };
  function line(l, i) {
    const n = ctx.missions?.rides?.(l.id) || 0, m = MEDAL[l.item.medal];
    return ctx.btn('hat' + (isMountain(l) ? '.dag' : '') + (i ? '' : '.ilk'), [h('b', null, l.name), !i && h('em', null, promise(l, n)), h('span', null, icon('up'), `${l.drop} m`), m ? h('i.md.has.' + m, { 'aria-label': MEDAL_NAME[m] }, icon('medal')) : !n && h('i.yeni', null, 'Yeni')],
      () => ctx.ride(() => ctx.act('lift', l.id)), { 'data-focus': !i });
  }
  function places() {
    const w = ctx.world || {}, me = ctx.hud?.player || { x: 0, y: 0, z: 0 }, out = [], put = (ic, name, at, fn) => out.push([ic, name, dist(Math.hypot(at.x - me.x, at.z - me.z)), fn]);
    for (const [id, ic] of [['zirve', 'summit'], ['park', 'ramp'], ['liman', 'anchor']]) { const s = (w.shuttleStops || []).find(q => q.id === id); if (s) put(ic, s.name, s, () => ctx.act('travel', s.id)); }
    const t = suited(me), m = ctx.marker, shop = w.places?.shop; if (t) put('transfer', t.name, t.from, () => toTransfer(t)); if (m) put('flag', 'İşaretin', m, () => ctx.act('gotoMarker'));
    if (shop) out.push(['shop', 'Dükkân', 'hemen', () => setTimeout(() => ctx.bus.emit('ui-open', { screen: 'shop' }))]); return out;
  }
  function open() {
    const M = ctx.missions, first = M?.nextLine?.()?.id, L = [...(M?.lines || [])].sort((a, b) => (b.id === first) - (a.id === first));
    lines.replaceChildren(...L.map(line)); spots.replaceChildren(...places().map(([ic, name, sub, fn]) => ctx.btn('yer', [icon(ic), h('b', null, name), h('small', null, sub)], () => ctx.ride(fn))));
  }
  return { el, open };
}
