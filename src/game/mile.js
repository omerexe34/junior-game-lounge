import { sat } from '../core/math.js';
import { MEDALS, ZONE_PAY, medalPay, zoneMedal } from './missions-econ.js';
import { mark, num, t } from '../i18n/index.js';

/**
 * Tek teker yolu (Wheelie Mile): düz ya da inen bir sokakta boyalı mesafe çizgileri. Koşuyu bir düğme değil teker başlatır: ön teker havadayken başlangıç
 * çizgisini geçen sürücü yoldadır, ön teker yere değince biter. Derece, tekerin indiği yerin çizgilere göre metresidir; ekrandaki sayı da yerdekinin aynısıdır.
 * Son çizgiyi geçenin sayacı durmaz, teker havada kaldıkça işler: yolun boyu rekorun tavanı değildir.
 * Dünya verisi: { id, name, w: en (m), lead: çizgiden önceki hız alma payı (m), pts: [{ x, y, z }] }; ilk nokta sürücünün bırakıldığı yer.
 */
export const LEAD = 12, STEP = 10; // m: başlangıç çizgisinin gerisindeki pay; yerdeki çizgilerin arası
/** Madalya metreleri, yardım düzeyine göre: yardım tekeri tutarken aynı madalya daha uzaktadır. */
export const MILE_AIM = { kolay: { bronze: 20, silver: 70, gold: 130 }, normal: { bronze: 15, silver: 45, gold: 100 }, pro: { bronze: 15, silver: 40, gold: 90 } };
const OPEN = 7, WIDE = 1.1, ALONG = 0.6; // m, m, kosinüs: çizgiden sonra bu kadar içeride kaldırmak da olur (parmak tam çizgide basamaz); yolun iki yanındaki pay; yola göre en çok sapma
const LOST = 14; // m: çizginin çevresinde bu kadar yakındayken ne yapılacağı yazar

/** Yolun ekseni. at(d, u): çizgiden d metre ileride, u metre solda; find: noktanın yoldaki yeri { d, u, y } (dönen nesne ortaktır). */
export function createLane({ pts, lead = LEAD, w = 3 }) {
  const D = [0]; for (let i = 1; i < pts.length; i++) D.push(D[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z)); const len = D[D.length - 1] - lead, hit = { d: 0, u: 0, y: 0, yaw: 0 };
  return {
    len, w,
    at(d, u = 0) {
      const s = Math.max(0, d + lead); let i = 1; while (i < pts.length - 1 && D[i] < s) i++; const a = pts[i - 1], b = pts[i], l = D[i] - D[i - 1], k = (s - D[i - 1]) / l, sx = (b.x - a.x) / l, sz = (b.z - a.z) / l;
      return { x: a.x + (b.x - a.x) * k + sz * u, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k - sx * u, yaw: Math.atan2(sx, sz) };
    },
    find(x, z) {
      let best = 1e18; for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i], ux = b.x - a.x, uz = b.z - a.z, l = D[i] - D[i - 1], k = Math.min(1, Math.max(0, ((x - a.x) * ux + (z - a.z) * uz) / (l * l))), dx = x - a.x - ux * k, dz = z - a.z - uz * k, q = dx * dx + dz * dz;
        if (q < best) { best = q; hit.d = D[i - 1] + l * k - lead; hit.u = (dx * uz - dz * ux) / l; hit.y = a.y + (b.y - a.y) * k; hit.yaw = Math.atan2(ux, uz); }
      }
      return hit;
    },
  };
}

/** Ön tekeri havada başlangıç çizgisini şimdi geçiyor mu. */
export function onLine(lane, p) {
  if (!p.wheelie?.on || p.mode !== 'ride') return false; const h = lane.find(p.pos.x, p.pos.z);
  return h.d >= 0 && h.d < OPEN && Math.abs(h.u) < lane.w / 2 + WIDE && Math.abs(p.pos.y - h.y) < 1.6 && Math.cos(p.yaw - h.yaw) > ALONG;
}

/** ctx.leave(söz, hız): kart açmadan biter ve yeniden denemeyi önerir; kart yalnız yeni bir madalyada açılır, on denemede on kart çıkmaz. */
export function mileRun(ctx, item) {
  const { store, markers } = ctx, T = item.src.target, lane = item.lane, best = store.data.best[item.id] || 0, S = lane.at(0), prev = store.data.done['md:' + item.id] || 0; let phase = 'goto', far = 0, near = false, won = 0, past = -1; // past: yolun sonu geçilirken tekerin sayacı (m)
  function end(p) {
    const m = Math.floor(far), record = m > best; if (record) { store.data.best[item.id] = m; markers.mile?.(item.id, m, true); store.touch(); }
    const medal = zoneMedal(T, m), next = MEDALS[medal + 1]; if (record && m >= STEP) { const q = lane.at(Math.min(m, lane.len) + 1, lane.w / 2 + 0.5); markers.burst(q.x, q.y + 2.4, q.z, 'gold'); }
    if (medal > prev) { const pay = medalPay(ZONE_PAY, medal, prev, item.count); store.data.done['md:' + item.id] = medal; return ctx.finish({ medal: MEDALS[medal], score: m, before: best || null, ...pay, parts: [[mark('Medal bonus'), pay.money]] }); }
    ctx.leave(record && best ? t('New best, {m} m', { m: num(m) }) : next ? t('{medal} at {m} m', { medal: t(NAME[next]), m: num(T[next]) }) : t('Your best: {best}', { best: t('{m} m', { m: num(best) }) }), '', record ? 'good' : 'info'); // gidilen metre zaten bisikletin yanında yazar
  }
  return {
    item, at: S, free: true, get phase() { return phase; }, /** Çizgilere göre gidilen yol (m), koşu sürerken. */ get far() { return phase === 'run' ? far : null; }, /** Bu koşuda geçilen madalya (0-3). */ get won() { return phase === 'run' ? won : 0; },
    update(dt, p, jump) {
      if (jump && phase === 'run') return ctx.leave(); const h = lane.find(p.pos.x, p.pos.z);
      if (phase === 'goto') { near = Math.abs(h.d) < LOST && Math.abs(h.u) < LOST; if (!onLine(lane, p)) return; phase = 'run'; far = 0; ctx.begin(); }
      const W = p.wheelie, off = Math.abs(h.u) > lane.w / 2 + 2.6; if (past >= 0) far = lane.len + W.m - past; else if (!off) { far = Math.min(lane.len, Math.max(far, h.d)); if (far >= lane.len) past = W.m; }
      const k = zoneMedal(T, far); if (k > won) { won = k; const q = lane.at(T[MEDALS[k]], -lane.w / 2 - 0.5); if (T[MEDALS[k]] <= lane.len) markers.burst(q.x, q.y + 2.2, q.z, 'gold'); ctx.medal(k); } // levhasını geçtiği an: söz, ses ve kâğıt; daha önce almış olana da
      if (!W.on || past < 0 && off) end(p); // yoldan çıkan orada bitirmiş sayılır; çizgiler bitince teker sürdükçe metre de sürer: dönüp gelmek ustaya kalır
    },
    on(type) { if (phase === 'run' && (type === 'crash' || type === 'respawn')) ctx.leave(); },
    hud(o) { const go = phase === 'goto'; o.title = go && near ? t('Lift the front wheel at the line') : t(item.name); o.time = null; o.x = go ? S.x : null; o.y = go ? S.y : null; o.z = go ? S.z : null; o.progress = go ? null : sat(far / (T[MEDALS[won + 1]] || lane.len)); },
  };
}
const NAME = { bronze: mark('Bronze'), silver: mark('Silver'), gold: mark('Gold') };
