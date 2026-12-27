import { TAU } from '../core/math.js';
import { mark, num, t, tn } from '../i18n/index.js';
export const TRICKS = {
  barspin: { name: mark('Barspin'), base: 180, spin: true }, tailwhip: { name: mark('Tailwhip'), base: 280, spin: true },
  nohander: { name: mark('No-hander'), base: 130 }, superman: { name: mark('Superman'), base: 170 }, cancan: { name: mark('Can-can'), base: 130 }, nofoot: { name: mark('No-footer'), base: 100 },
  tabletop: { name: mark('Tabletop'), base: 120 }, xup: { name: mark('X-up'), base: 90 }, onehand: { name: mark('One-hander'), base: 60 },
  whip: { name: mark('Whip'), base: 150 }, // boyu puanına geçer: küçüğü 130, tamı 165 (takeDone)
};
const TIMES = [, , mark('Double {trick}'), mark('Triple {trick}'), mark('Quad {trick}')], times = (n, name) => (TIMES[n] ? t(TIMES[n], { trick: t(name) }) : t(name));
const LIFE = 2.6, WHEELIE = 5, DROP = 1.2, STOPPIE = 2, HALF = 150; // sn; m: bundan kısa tek teker yazılmaz; bu kadar yüksekten arka tekere inmek ayrı sayılır; ön tekerin üstünde bundan kısası yazılmaz; derece: yarım tur sayılan dönüş
export const stoppiePoints = (m, good) => 14 * m + 16 * good;
export const wheeliePoints = (m, good) => (4 * m + 5 * good) * (1 + Math.min(m, 250) / 125);
/**
 * Hareketleri puanlar ve komboyu yürütür. Kombo: iniş sonrası LIFE saniye içinde yeni bir şey yapmazsan kasaya yazılır.
 * Yardım düzeyi P.rules ile gelir: life kombonun ömrü (sn), keep kazada komboda kalan pay (0: hepsi gider).
 */
export function createTricks({ bus, player: P }) {
  const C = { items: [], total: 0, mult: 1, active: false, life: 0, lifeK: 0, live: [] };
  let air = [];
  const life = () => P.rules?.life || LIFE;
  const add = (id, name, points) => {
    points = Math.round(points / 5) * 5; const rep = C.items.filter(i => i.id === id).length; if (rep) points = Math.round(points / (rep + 1) / 5) * 5;
    const it = { id, name, points }; C.items.push(it); C.total += points; C.mult = Math.min(8, 1 + 0.5 * (new Set(C.items.map(i => i.id)).size - 1)); C.active = true; C.life = life(); bus.emit('trick', it); bus.emit('combo', { ...C, state: 'add' }); return it;
  };
  const clear = () => { C.items = []; C.total = 0; C.mult = 1; C.active = false; C.life = 0; air = []; C.live = air; };
  const bank = (part = 1) => {
    const total = part < 1 ? Math.round(C.total * C.mult * part / 5) * 5 : Math.round(C.total * C.mult); bus.emit('combo', { items: C.items, total, mult: C.mult, part, state: 'bank' }); clear();
  };
  /** Kombo koptu: yardım açıksa bir bölümü yine de yazılır. */
  const drop = () => { const keep = P.rules?.keep || 0; if (C.active && keep > 0) bank(keep); else { bus.emit('combo', { ...C, state: 'lost' }); clear(); } };
  bus.on('crash', () => (C.active || air.length ? drop() : clear())); bus.on('respawn', () => (C.active ? drop() : clear())); bus.on('mount', () => (C.active ? bank() : clear()));
  bus.on('stepoff', () => C.active && drop());
  /** Arka tekerin üstünde girilen ya da ondan çıkılan yerler: steps merdiven boyunca inmedi, out son uçuş tek tekerden kalktı, over o uçuş bir geçişti, big bu iniş (tek tekerin sırası) büyük bir düşüştü. */
  const T1 = P.wheelie, on = () => !!T1?.on, link = { steps: false, out: false, over: false, big: 0 };
  bus.on('transfer', d => { link.over = true; if (d.points !== 0) add('tr_' + d.id, t(d.name), d.points || 400); });

  bus.on('stairs', e => { if (e.phase === 'in') link.steps = on(); if (e.phase === 'end' && link.steps && e.n >= 10 && P.mode === 'ride') { link.steps = false; add('tekbasamak', t('Stairs on the back wheel'), e.n * 5); } if (e.phase === 'end' && e.n >= 10 && P.mode === 'ride') add('stairs', tn('Stairs, {n} step|Stairs, {n} steps', e.n), e.n * 3.5); });

  /** Tek tekerin puanı: metre başına, denge noktasında iki katı; uzadıkça her metre daha değerlidir. */
  bus.on('wheelie', e => {
    if (e.phase === 'end') { link.steps = false; link.out = e.how === 'hop' || e.how === 'air'; }
    if (e.phase !== 'end' || e.how === 'crash' || e.how === 'off' || e.m < WHEELIE || P.mode !== 'ride') return; if (e.tail && C.active) { const big = link.big === e.n; add(big ? 'tailbig' : 'tail', big ? t('Drop to the back wheel') : t('Back wheel landing'), big ? 160 : 60); }
    const linked = C.items.filter(i => i.id.startsWith('wheelie')).length; add('wheelie' + (linked || ''), t('Wheelie {m} m', { m: num(Math.floor(e.m)) }), wheeliePoints(e.m, e.good));
  });

  /** Ön tekerin üstünde: metresi tek tekerinkinden değerlidir (fren onu hep bitirir), yarım tur ayrıca yazılır. */
  bus.on('stoppie', e => {
    if (e.phase !== 'end' || e.how === 'crash' || P.mode !== 'ride') return; const half = e.turn >= HALF; if (e.m < STOPPIE && !half) return;
    const id = half ? 'stoppie180' : 'stoppie', again = C.items.filter(i => i.id.split('-')[0] === id).length; add(id + (again ? '-' + again : ''), half ? t('Stoppie 180') : t('Stoppie {m} m', { m: num(Math.floor(e.m)) }), stoppiePoints(e.m, e.good) + (half ? 220 : 0) + (e.land ? 60 : 0));
  });

  function takeDone() {
    const d = P.done; if (!d) return; P.done = null; const T = TRICKS[d.id]; if (!T) return; bus.emit('caught', { id: d.id }); // hareket toplandı: el duyar, puanı inişte yazılır
    air.push({ id: d.id + (d.turns > 1 ? d.turns : ''), name: times(T.spin ? d.turns : 1, T.name), points: T.spin ? T.base * d.turns * (1 + 0.25 * (d.turns - 1)) : T.base * (d.size ? 0.75 + 0.35 * d.size : 1) + d.hold * 160 });
  }
  function landed(L) {
    takeDone(); const k = { perfect: 1.25, clean: 1, sketchy: 0.6 }[L.quality] || 0, out = [], was = air; let chain = 0; air = []; C.live = air;
    if (L.airTime > 0.25) {
      const fl = Math.round(L.flip / TAU), sp = Math.round(Math.abs(L.spin) / Math.PI);
      if (fl) was.push({ id: fl > 0 ? 'backflip' + fl : 'frontflip' + -fl, name: times(Math.abs(fl), fl > 0 ? mark('Backflip') : mark('Frontflip')), points: (fl > 0 ? 500 : 620) * Math.abs(fl) ** 1.6 });
      if (sp) was.push({ id: 'spin' + sp, name: String(sp * 180), points: 130 * sp ** 1.6 });
      if (L.airTime > 0.75) was.push({ id: 'air', name: t('Air {s} s', { s: num(L.airTime, 1) }), points: L.airTime * 90 });
      if (L.drop > 2.2) was.push({ id: 'drop', name: t('Drop {m} m', { m: num(L.drop, 1) }), points: L.drop * 45 });
      if (L.seat) { chain = C.items.filter(i => i.id.startsWith('seat')).length + 1; was.push({ id: 'seat' + chain, name: t('Stomped it'), points: 60 + 8 * L.seat }); } // arka arkaya oturanlar ayrı sayılır: kombo uzar
      else if (L.quality === 'perfect' && was.length) was.push({ id: 'perfect', name: t('Perfect landing'), points: 80 });
      for (const w of was) out.push(add(w.id, w.name, w.points * k));
    }
    const { limit, spin, flip, trick, ...ev } = L; link.over = false; bus.emit('land', { ...ev, chain, tricks: out, score: out.reduce((a, b) => a + b.points, 0) });
    if (k && L.airTime > 0.3 && (link.over || L.drop > DROP)) { if (link.out) add('tekucus', t('Off the back wheel'), 120); if (on() && T1.tail) link.big = T1.n; } link.out = false;
  }
  return {
    combo: C, clear,
    update(dt) {
      if (P.landInfo) { const L = P.landInfo; P.landInfo = null; if (P.mode === 'ride') landed(L); }
      takeDone(); if (P.mode !== 'ride') return;
      if ((P.wheelie?.on || P.stoppie?.live) && C.active) C.life = life(); // arka tekerin üstünde kombo beklemez: hareketleri birbirine o bağlar
      if (P.stair?.on && C.active) C.life = Math.max(C.life, 1.4);
      if (C.active && !P.airborne) { C.life -= dt; if (C.life <= 0) bank(); }
      C.lifeK = C.life / life();
    },
    /** Havadayken arayüzde gösterilecek anlık liste */
    liveText() { if (!P.airborne) return null; const a = air.map(x => x.name), T = P.trick; if (T) a.push(t(TRICKS[T.id].name)); const sp = Math.floor((Math.abs(P.spin) + 0.6) / Math.PI) * 180, fl = Math.floor((Math.abs(P.flip) + 1.2) / TAU); if (fl) a.push(times(fl, P.flip > 0 ? mark('Backflip') : mark('Frontflip'))); if (sp) a.push(String(sp)); return a; },
  };
}
