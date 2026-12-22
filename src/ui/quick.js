import { h, icon, dist } from './dom.js';
import { deriveStats } from '../data/catalog.js';
import { raceStart, missionId, isDone, isMountain, runUp } from './worldinfo.js';

/**
 * "Hızlı git": tek dokunuşla sevdiğin yere. Altında sürerken az lazım olan işler durur; ekranda sürekli düğme olmasınlar.
 * Yerler ve görevler dünyadan okunur; burada uydurma yer yoktur.
 */
export function createQuick(ctx) {
  const cards = h('div.qcards'), acts = h('div.qacts'), el = ctx.frame('quick', 'Hızlı git', 'sign', h('div.fill.scroll', null, cards, acts)), recent = [];
  const ride = ctx.ride;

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
  const height = (x, z, y) => (ctx.act('markAt', x, z, y) === false ? null : ctx.marker?.y ?? null);
  /** Kalkışın gerisine, hız alacak yere. İşaret bunun için kısa süre ödünç alınır, sonra yerine konur. */
  function toTransfer(t) {
    const id = missionId(ctx, 'transfer', t.id), start = () => ctx.act('startMission', id); recent.unshift(t.id); recent.length = Math.min(recent.length, 3);
    if (ctx.missions?.startPoint?.(id) || !ctx.has('markAt')) return start(); // görev kendi başlangıç yerini biliyor
    const old = ctx.marker && { ...ctx.marker }, p = runUp(height, t.from), there = height(p.x, p.z, p.y) != null;
    if (there) { ctx.marker.yaw = p.yaw; ctx.act('gotoMarker'); }
    if (old) { ctx.act('markAt', old.x, old.z, old.y); ctx.marker.yaw = old.yaw; } else ctx.act('clearMarker');
    setTimeout(start, there ? 340 : 0); // önce ışınlan, sonra başlat: ışınlanma göreve hile sayılmasın
  }

  function places() {
    const w = ctx.world || {}, me = ctx.hud?.player || { x: 0, y: 0, z: 0 }, far = p => Math.hypot(p.x - me.x, p.z - me.z), out = [];
    const stop = (id, c, ic, title) => {
      const s = (w.shuttleStops || []).find(q => q.id === id);
      if (s) out.push({ c, ic, title, name: s.name === title ? '' : s.name, at: s, run: () => ctx.act('travel', s.id) });
    };
    const line = (w.races || []).filter(r => !isMountain(r)).sort((a, b) => far(raceStart(a)) - far(raceStart(b)))[0], t = suited(me), shop = w.places?.shop,
      m = ctx.marker;
    if (line) out.push({ c: 'stairs', ic: 'stairs', title: 'Merdiven', name: line.name, at: raceStart(line),
      run: () => ctx.act('startMission', missionId(ctx, 'race', line.id)) });
    if (t) out.push({ c: 'transfer', ic: 'transfer', title: 'Transfer', name: t.name, at: t.from, run: () => toTransfer(t) });
    stop('zirve', 'brown', 'summit', 'Zirve'); stop('park', 'brown', 'ramp', 'Park'); stop('liman', 'blue', 'anchor', 'Liman');
    if (shop) out.push({ c: 'shop', ic: 'shop', title: 'Dükkân', name: shop.name || '', at: shop, here: true });
    if (m) out.push({ c: 'mark', ic: 'flag', title: 'İşaretin', name: 'Koyduğun yer', at: m, run: () => ctx.act('gotoMarker') });
    return out.map(o => ({ ...o, far: dist(far(o.at)) }));
  }
  function card(o, i, list) {
    const wide = list.length % 2 && i === list.length - 1 ? '.wide' : ''; // tek sayıda kart: sonuncusu boş kalan yeri doldurur
    const face = [h('span.qic', null, icon(o.ic)), h('span.qtext', null, h('b', null, o.title), h('span', null, o.name)),
      h('small', null, o.here ? 'Hemen aç' : o.far)];
    return ctx.btn('qcard.q-' + o.c + wide, face, () => ride(o.here ? () => setTimeout(() => ctx.bus.emit('ui-open', { screen: 'shop' })) : o.run),
      { 'data-focus': !i });
  }
  function open() {
    const s = ctx.hud || {}, list = places(), walking = s.mode === 'walk',
      act = (ic, label, fn, c = '') => ctx.btn('qact' + c, [icon(ic), h('span', null, label)], fn);
    cards.style.setProperty('--n', Math.max(2, Math.ceil(list.length / 2))); cards.replaceChildren(...list.map(card));
    acts.replaceChildren(...[
      ctx.missions?.active && act('close', 'Görevi bırak', () => ride(() => ctx.act('abortMission')), '.red'),
      act('respawn', 'Yola dön', () => ride(() => ctx.act('respawn'))), act('flag', 'İşaret koy', () => ride(() => ctx.act('setMarker'))),
      act(walking ? 'bike' : 'walk', walking ? 'Bisiklete bin' : 'Bisikletten in',
        () => ride(() => (walking ? setTimeout(() => ctx.input?.press?.('dismount')) : ctx.getOff()))),
      act('camera', 'Kamera', () => ride(() => setTimeout(() => ctx.input?.press?.('camera')))), act('map', 'Harita', () => ctx.open('map')),
    ].filter(Boolean));
  }
  return { el, open };
}
