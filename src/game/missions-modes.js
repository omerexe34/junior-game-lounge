import { clamp, rng, sat } from '../core/math.js';
import { MEDALS, ZONE_PAY, linePay, medalPay, raceMedal, zoneMedal, planDelivery, deliveryPay, SIMIT_PER_PACK } from './missions-econ.js';
import { createRecorder, decodeGhost } from './missions-ghost.js';
import { VIEW, viewRoom } from './missions-aim.js';

/**
 * Görev türleri. Her fabrika ortak arayüzlü bir "koşu" döndürür:
 *   { item, phase, at, update(dt, player, jump), hud(o), on?(olay, veri), pace?(player), leash?, astray?, keep?(), load?(saklanan) }
 * keep/load: sayfa yenilenirse (ui/donus.js) koşu kaldığı yerden sürer; saklanan JSON'a sığar.
 * jump: bu karede ışınlandıysa metre cinsinden mesafe, yoksa 0. pace: kendi pedallayan bisikletin uyacağı hız sınırı (m/s).
 * ctx: { store, bus, markers, ghost, ground, lines, gentle, finish(sonuç), fail(neden, kart), say(metin, alt, tür) }. Koşu bitince yalnız finish/fail çağrılır;
 * sonuç: { money, xp, parts: [[ad, para]], medal, time | score, before: bundan önceki en iyi derece ya da null }. gentle: ilk inişler, kapı cezası ve uyarısı yok.
 */
export const fmtDelta = d => (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2).replace('.', ',') + ' sn';
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
/** Noktanın kapı eksenindeki yeri: along ileri (+ geçti), side yana. */
const along = (g, x, z) => (x - g.x) * Math.sin(g.yaw) + (z - g.z) * Math.cos(g.yaw);
const side = (g, x, z) => (x - g.x) * Math.cos(g.yaw) - (z - g.z) * Math.sin(g.yaw);

/** Ödülü ödenmiş en iyi madalya. Listede görünen değildir: o, yardım düzeyi değişince eski dereceden de çıkabilir. */
const paid = (store, item) => store.data.done['md:' + item.id] || 0;

/** Başlangıç çizgisinin gerisinde düzgün bir bekleme yeri: zemini düz, arkasında kameraya yer var (yoksa en çok yer olanı). */
export function behindGate(g, ground) {
  let best = { x: g.x, y: g.y, z: g.z, yaw: g.yaw }, room = -1;
  for (const d of [3, 2, 1, 0.5]) {
    const x = g.x - Math.sin(g.yaw) * d, z = g.z - Math.cos(g.yaw) * d, y = ground.height(x, z, g.y + 1); if (Math.abs(y - g.y) >= 0.3 + d * 0.35 || ground.inside(x, y + 1, z)) continue;
    const q = { x, y, z, yaw: g.yaw }, r = viewRoom(ground, q); if (r >= VIEW) return q; if (r > room) { room = r; best = q; }
  }
  return best;
}

/* ---------------- Yarış ---------------- */
const COUNT = 3, SKIP = { kolay: 2, normal: 3, pro: 5 }; // atlanan kapı başına ceza (sn): kısayol hiçbir düzeyde altın getirmez
const ROLLING = 5; // yuvarlanarak başlayan takı bu kadar saniyede geçmezse süre yine işler
/** flying: sürücü takın gerisine yuvarlanırken bırakıldı (yukarı çıkış): geri sayım yok, takı geçince süre işler. */
export function raceRun(ctx, item, flying = false) {
  const { store, bus, markers, ghost } = ctx, race = item.src, P = race.points, n = P.length, rec = createRecorder(), best = store.data.best[item.id], old = store.data.ghosts[item.id];
  const slack = store.data.settings.assist === 'kolay' ? 1.5 : 1, limit = Math.max(race.times.bronze * 2, race.times.bronze + 60) * slack, last = { x: 0, y: 0, z: 0 };
  // i: beklenen kapı, aim: gösterilen kapı. Yardım açıkken geride kalan kapıya döndürülmez, sıradaki gösterilir
  const gentle = ctx.gentle, warn = gentle ? () => {} : ctx.say, back = store.data.settings.assist === 'pro' && !gentle, penalty = gentle ? 0 : SKIP[store.data.settings.assist] || SKIP.pro, path = { points: P, i: 0 };
  let phase = flying ? 'fly' : 'goto', onBike = true, count = 0, t = 0, clock = 0, i = 1, aim = 1, splits = [0], warned = false, delta = null, skipped = 0, whole = true; markers.gates(P, 0); // whole: hayalet kaydı baştan beri tutuluyor
  // Sayım başlayınca yer biraz genişler: tam sınırda duran bisikletin milim oynaması sayımı baştan almaz
  const inPlace = (p, slack = phase === 'count' ? 1.2 : 0) => p.mode === 'ride' && flat(p.pos, P[0]) < 9 + slack && Math.abs(p.pos.y - P[0].y) < 4 + slack && along(P[0], p.pos.x, p.pos.z) < 1 + slack;
  /** Bu karede g kapısının düzlemi geçildi mi? 0 hayır, >0 geçiş oranı, -1 yandan kaçtı. */
  function crossed(g, p) {
    const a = along(g, last.x, last.z), b = along(g, p.x, p.z); if ((a < 0) === (b < 0)) return 0;
    const f = a / (a - b), s = Math.abs(side(g, last.x + (p.x - last.x) * f, last.z + (p.z - last.z) * f)), dy = last.y + (p.y - last.y) * f - g.y;
    if (s <= (g.w || 4) / 2 + 0.8 && dy > -2.5 && dy < 9) return Math.max(1e-4, f); return a < 0 && s < 30 && Math.abs(dy) < 14 ? -1 : 0;
  }
  /** k. kapı geride mi kaldı: sonrakine doğru yol alındı ya da belirgin aşağısına inildi. */
  function behind(k, p) {
    const g = P[k], q = P[k + 1], dx = q.x - g.x, dz = q.z - g.z, f = ((p.x - g.x) * dx + (p.z - g.z) * dz) / (dx * dx + dz * dz || 1);
    return f > 0.25 && along(g, p.x, p.z) > 1.5 || f > 0 && g.y - p.y > 4;
  }
  let gone = 0, gap = 1e9, pulls = 0; // yoldan kopalı kaç saniye oldu, gösterilen kapıya uzaklık, bu kapıya kaç kez geri alındı
  /** Yoldan koptu mu (yardım açıkken): son iki kapının arasından 26 m'den fazla uzakta ya da belirgin aşağıda ve kapıya yaklaşmıyor. */
  function stray(dt, q) {
    const a = P[i - 1], b = P[aim], dx = b.x - a.x, dz = b.z - a.z, f = sat(((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz || 1)), off = Math.hypot(a.x + dx * f - q.x, a.z + dz * f - q.z), d = flat(q, b), closer = d < gap - 0.01; gap = d;
    gone = !back && (off > 26 || off > 9 && Math.min(a.y, b.y) - q.y > 7) ? Math.max(0, gone + (closer ? -dt / 2 : dt)) : 0;
  }
  /** Bitişin yanından mı geçildi: çizgi aşıldı ya da altına inildi (bütün yarışlar iniştir). Yardım açıkken yarış orada cezayla biter, son kapı için yokuş geri tırmandırılmaz. */
  const wide = q => { const F = P[n - 1]; return !back && aim >= n - 1 && (along(F, q.x, q.z) > 1 || q.y < F.y - 1.5) && flat(q, F) < 45 && Math.abs(q.y - F.y) < 14; };
  function miss() {
    if (back) { if (!warned) { warned = true; warn('Kapıyı kaçırdın', i + 1 < n ? `Geri dön ya da sonrakinden geç: +${penalty} sn` : 'Bitiş kapısından geçmelisin', 'bad'); } return; }
    if (aim >= n - 1) { if (!warned) { warned = true; warn('Kapıyı kaçırdın', 'Bitiş kapısından geçmelisin', 'bad'); } return; }
    aim++; warned = false; markers.gates(P, aim); warn('Kapı kaçtı', `Boş ver, sonrakine sür: +${penalty} sn`, 'bad');
  }
  /** aside: bitiş kapısının kendisi de kaçtı. */
  function reach(k, time, aside = false) {
    pulls = 0;
    const lost = k - i + aside; if (lost) { const fine = penalty * lost; t += fine; time += fine; skipped += lost; for (let j = i; j < k; j++) splits[j] = time; if (aside) warn('Bitişi yandan geçtin', `+${penalty} sn ceza`, 'bad'); else if (back || k > aim) warn('Kapı atladın', `+${fine} sn ceza`, 'bad'); }
    splits[k] = time; i = aim = k + 1; warned = false; delta = old?.s?.[k] != null ? time - old.s[k] : null;
    bus.emit('checkpoint', { i: k, n: n - 1, time, delta }); if (i >= n) return end(time); markers.gates(P, i);
  }
  function end(time) {
    const medal = raceMedal(race.times, time), prev = paid(store, item), runs = ctx.lines.rides(item.id), pay = linePay(medal, prev, runs, race.times.gold), record = best == null || time < best;
    if (record) { store.data.best[item.id] = +time.toFixed(2); if (whole) store.data.ghosts[item.id] = rec.finish(time, splits); }
    if (medal) { store.stat('raceWins', 1); store.data.done['md:' + item.id] = Math.max(prev, medal); }
    ctx.finish({ medal: MEDALS[medal] || null, time, before: best ?? null, fine: skipped * penalty, money: pay.money, xp: pay.xp, parts: [[runs ? 'İniş' : 'İlk iniş', pay.base], ['Madalya primi', pay.bonus]] });
  }
  /** Süre işlemeye başlar: takın arkasından kalkışta geri sayımla, yukarıdan yuvarlanarak gelende takı geçerken. */
  function go(p) { phase = 'run'; t = clock = 0; i = aim = 1; splits = [0]; delta = null; skipped = 0; warned = false; whole = true; rec.start(p.pos, p.yaw); ghost.load(old ? decodeGhost(old) : null); markers.gates(P, 1); }
  return {
    item, at: item.at, get phase() { return phase; }, get gate() { return i; }, get time() { return t; },
    update(dt, p, jump) {
      const q = p.pos; onBike = p.mode !== 'walk';
      if (phase === 'fly') { clock += dt; if (along(P[0], q.x, q.z) > -0.2 || clock > ROLLING) { go(p); bus.emit('checkpoint', { i: 0, n: n - 1, time: 0, delta: null }); } last.x = q.x; last.y = q.y; last.z = q.z; return; } // az önceki ışınlanma da burada yutulur
      if (phase !== 'goto' && jump && inPlace(p)) { phase = 'goto'; ghost.hide(); markers.gates(P, 0); }
      if (phase === 'run' && jump) return ctx.fail('Yarış bırakıldı: ışınlandın'); // yakındaki işarete dönmek de kestirme sayılır
      if (phase === 'goto') { if (inPlace(p)) { phase = 'count'; count = COUNT; t = 0; bus.emit('countdown', { n: COUNT }); } }
      else if (phase === 'count') {
        if (!inPlace(p)) { phase = 'goto'; ctx.say('Erken çıkış', 'Takın arkasına dön, geri sayım yeniden başlar', 'bad'); }
        else { const c = Math.ceil(count); count -= dt; if (count <= 0) { go(p); bus.emit('countdown', { n: 0 }); } else if (Math.ceil(count) < c) bus.emit('countdown', { n: Math.ceil(count) }); }
      } else {
        t += dt; clock += dt; if (whole) rec.step(dt, q, p.yaw); ghost.update(clock, dt, p); if (t > limit) return ctx.fail('Süre doldu', true);
        if (!onBike) { last.x = q.x; last.y = q.y; last.z = q.z; return; } // kapılar yalnız bisikletle geçilir
        const f = crossed(P[i], q); let hit = f > 0 ? i : 0, at = f; for (let k = i + 1; !hit && k <= Math.min(n - 1, aim + 1); k++) if ((at = crossed(P[k], q)) > 0) hit = k;
        stray(dt, q); if (hit) reach(hit, t - dt * (1 - at)); else if (wide(q)) reach(n - 1, t, true); else if (aim === i && f < 0 || !back && aim < n - 1 && behind(aim, q)) miss();
      }
      last.x = q.x; last.y = q.y; last.z = q.z;
    },
    keep: () => (phase === 'run' ? [i, aim, +t.toFixed(2), +clock.toFixed(2), skipped, splits.map(v => +v.toFixed(2))] : phase),
    load(s) { if (Array.isArray(s)) { phase = 'run'; [i, aim, t, clock, skipped, splits] = s; whole = false; last.x = last.z = NaN; /* ilk karede geçilen kapı aranmasın */ ghost.load(old ? decodeGhost(old) : null); markers.gates(P, aim); } else if (s === 'fly') phase = 'fly'; },
    /** Takın arkasında durur, geri sayım bitince kendiliğinden kalkar. */
    pace(p) {
      if (phase === 'run' || phase === 'fly') return 99; if (phase === 'count') return 0;
      const d = flat(p.pos, P[0]); return d < 16 && Math.abs(p.pos.y - P[0].y) < 4 ? Math.max(1.6, (d - 6) * 0.9) : 99;
    },
    /** Yoldan kopan sürücünün geri alınacağı kapı (son geçtiği); bir kez okunur. Aynı kapıya üç kez alınan yine gidiyorsa bilerek gidiyordur, bırakılır. */
    get astray() { if (phase !== 'run' || gone < 2.5 || pulls > 2) return null; gone = 0; pulls++; return behindGate(P[i - 1], ctx.ground); },
    /** Yer oklarının izleyeceği kapılar ve sıradaki. */
    get route() { path.i = phase === 'run' ? Math.min(aim, n - 1) : phase === 'fly' ? 1 : 0; return path; },
    hud(o) {
      const g = P[phase === 'run' ? Math.min(aim, n - 1) : phase === 'fly' ? 1 : 0]; o.title = race.name; o.x = g.x; o.y = g.y; o.z = g.z; o.progress = null; o.time = null;
      if (phase === 'fly') { o.sub = ''; o.time = 0; } else if (phase === 'goto') o.sub = onBike ? 'Başlangıç takının arkasında dur' : 'Bisikletine bin'; else if (phase === 'count') { o.title = `Hazır ol: ${Math.max(1, Math.ceil(count))}`; o.sub = 'Çizgiyi geçme'; o.time = 0; }
      else { o.time = t; o.progress = (i - 1) / (n - 1); o.sub = !onBike ? 'Bisikletine bin, süre işliyor' : (aim === n - 1 ? 'Son kapı' : `Kapı ${aim}/${n - 1}`) + (warned ? ', geri dön' : delta != null ? `   ${fmtDelta(delta)}` : ''); }
    },
  };
}

/* ---------------- Puan bölgesi ---------------- */
export const ZONE_TIME = 60;
const GRACE = 5, OUT_LIMIT = { kolay: 20, normal: 12, pro: 8 }, MED_TR = ['bronz', 'gümüş', 'altın'];
export function zoneRun(ctx, item) {
  const { store } = ctx, z = item.src, T = z.target, best = store.data.best[item.id], away = OUT_LIMIT[store.data.settings.assist] || OUT_LIMIT.pro;
  let phase = 'goto', left = ZONE_TIME, score = 0, held = 0, was = 0, open = false, grace = GRACE, out = 0, inside = false, medal = 0;
  /** Süre bittiğinde açık kalan kombo da sayılır: durmadan zincir yapan eli boş kalmaz. */
  function end() {
    score += held; held = 0; medal = Math.max(medal, zoneMedal(T, score)); const prev = paid(store, item), pay = medalPay(ZONE_PAY, medal, prev, item.count), record = best == null || score > best;
    if (record && score > 0) store.data.best[item.id] = Math.round(score);
    if (!medal) return ctx.fail(`Bronz için ${num(T.bronze)} puan gerek`, true, { score: Math.round(score), before: best ?? null });
    store.stat('zoneWins', 1); store.data.done['md:' + item.id] = Math.max(prev, medal); ctx.finish({ medal: MEDALS[medal], score: Math.round(score), before: best ?? null, ...pay, parts: [['Puan bölgesi', pay.money]] });
  }
  const num = v => Math.round(v).toLocaleString('tr-TR');
  return {
    item, at: item.at, get phase() { return phase; }, get score() { return score; }, get left() { return left; },
    on(type, e) {
      if (type === 'crash' || type === 'respawn') { if (!open) held = was = 0; return; } if (type !== 'combo') return;
      if (e.state === 'add') { const v = Math.round(e.total * e.mult); if (inside && phase !== 'goto') held += v - was; was = v; open = true; return; }
      // Kasaya yazıldı ya da koptu (yardımda bir payı kurtulur): bölgede kazanılan kadarı sayılır, nerede bittiği önemli değil
      const won = e.state === 'bank' ? held * (e.part ?? 1) : 0; open = false; held = was = 0; if (phase !== 'run' || !won) return;
      score += won; const m = zoneMedal(T, score); if (m > medal) { medal = m; ctx.say(['', 'Bronz cepte', 'Gümüşe çıktın', 'Altın! Süre bitene kadar rekor senin'][m], num(score) + ' puan', 'good'); }
    },
    update(dt, p) {
      const d = flat(p.pos, z); inside = d <= z.r * 1.05 && Math.abs(p.pos.y - z.y) < 14;
      if (phase === 'goto') { if (inside) { phase = 'ready'; } return; }
      if (phase === 'ready') { if (!inside) phase = 'goto'; else if ((p.airborne ?? !p.grounded) || open) phase = 'run'; else return; }
      if (inside) out = 0; else { if (!out) ctx.say('Bölgeden çıktın', 'Dışarıda kombo sayılmaz, geri dön', 'bad'); out += dt; if (out > away) return medal || zoneMedal(T, score + held) ? end() : ctx.fail('Bölgeden çıktın'); }
      if (left > 0) { left = Math.max(0, left - dt); return; }
      if (open && inside && grace > 0) { grace -= dt; return; } // süre dolarken açık kalan son komboya izin ver
      end();
    },
    keep: () => [phase, +left.toFixed(1), score, medal], load(s) { [phase, left, score, medal] = s; },
    /** Koşu sürerken yardımın oyuncuyu içinde tutacağı daire. */
    get leash() { return phase === 'run' || phase === 'ready' ? z : null; },
    /** Küçük bölgede ağır sürer: dönmeye ve zıplamaya yer kalır. */
    pace: () => (phase !== 'goto' && inside && z.r < 24 ? 5.6 : 99),
    hud(o) {
      o.title = z.name; o.x = z.x; o.y = z.y; o.z = z.z; o.time = left; const next = [T.bronze, T.silver, T.gold][Math.min(2, medal)]; o.progress = sat((score + held) / next);
      if (phase === 'goto') { o.sub = 'Bölgeye gir'; o.time = null; o.progress = null; } else if (phase === 'ready') o.sub = 'Süre ilk zıplayışında başlar';
      else { if (inside) o.x = o.y = o.z = null; o.sub = out ? 'Bölgeye dön!' : left <= 0 ? 'Son kombo!' : `${num(score + held)} / ${num(next)} (${MED_TR[Math.min(2, medal)]})`; }
    },
  };
}

/* ---------------- Simit teslimatı ---------------- */
export function deliveryRun(ctx, item) {
  const { store, markers, bus } = ctx, from = item.at, plan = planDelivery(from, item.points, store.data.stats.deliveries || 0, store.data.settings.assist), r = rng(31 + (store.data.stats.deliveries || 0)), given = [];
  let phase = 'goto', left = plan.limit, simit = plan.simit, k = 0, slow = false;
  const need = () => Math.min(SIMIT_PER_PACK, simit - Math.max(0, plan.stops.length - 1 - k)); // kalan her müşteriye en az bir simit ayır
  function give(p) {
    const s = plan.stops[k], c = Math.max(1, need()); given.push(c); simit -= c; k++; store.stat('simitSold', c); markers.burst(s.x, s.y + 1.1, s.z, 'simit'); bus.emit('checkpoint', { i: k, n: plan.stops.length, time: plan.limit - left });
    if (k < plan.stops.length) { markers.target(plan.stops[k]); ctx.say(s.name || 'Teslim edildi', c < SIMIT_PER_PACK ? `${c} simit verdin, eksik ama sıcak` : 'Mis gibi, eline sağlık', 'good'); return; }
    const pay = deliveryPay(plan, given, left); store.stat('deliveries', 1); if (!(store.data.best[item.id] >= pay.money)) store.data.best[item.id] = pay.money;
    ctx.finish({ money: pay.money, xp: pay.xp, time: plan.limit - left, note: pay.clean ? 'Tek simit düşmedi' : `${pay.sold} simit ulaştı`, parts: [['Teslimat', pay.money - pay.tip - pay.clean], ['Bahşiş', pay.tip], ['Temizlik primi', pay.clean]] });
  }
  return {
    item, at: from, plan, get phase() { return phase; }, get simit() { return simit; }, get stop() { return k; }, get left() { return left; },
    on(type, e) {
      if (type !== 'crash' || phase !== 'run') return; const lost = Math.min(simit, clamp(Math.round((e?.impact || 5) / 5 + r()), 1, 3)); simit -= lost;
      if (simit < plan.stops.length - k) return ctx.fail('Simitler yola saçıldı', true); ctx.say(`${lost} simit yola saçıldı`, `${simit} simit kaldı`, 'bad');
    },
    update(dt, p, jump) {
      if (phase === 'goto') { if (flat(p.pos, from) < 6 && Math.abs(p.pos.y - from.y) < 4) { phase = 'run'; markers.target(plan.stops[0]); ctx.say(`${plan.stops.length} paket, ${plan.simit} simit`, 'Düşersen simit eksilir', 'info'); } return; }
      if (jump) return ctx.fail('Servisle ya da işaretle simit taşınmaz'); left -= dt; if (left <= 0) return ctx.fail('Simitler soğudu', true);
      const s = plan.stops[k], near = flat(p.pos, s) < 4.5 && Math.abs(p.pos.y - s.y) < 3.5 && p.mode !== 'crash'; slow = near && Math.abs(p.speed) > 5; if (near && !slow) give(p);
    },
    keep: () => [phase, +left.toFixed(1), simit, k, given], load(s) { let done; [phase, left, simit, k, done] = s; given.push(...done); if (phase === 'run') markers.target(plan.stops[k]); }, // plan teslimat sayısından üretilir, aynısı çıkar
    /** Kapının önünde simit verecek kadar yavaşlar. */
    pace(p) { const s = phase === 'goto' ? from : plan.stops[Math.min(k, plan.stops.length - 1)], d = flat(p.pos, s); return d < 14 && Math.abs(p.pos.y - s.y) < 3.5 ? Math.max(4, (d - 3) * 0.95) : 99; },
    hud(o) {
      const s = phase === 'goto' ? from : plan.stops[Math.min(k, plan.stops.length - 1)]; o.x = s.x; o.y = s.y; o.z = s.z;
      if (phase === 'goto') { o.title = item.name; o.sub = 'Önce simitçiye uğra'; o.time = o.progress = null; }
      else { o.title = `${k + 1}/${plan.stops.length}  ${s.name || 'Müşteri'}`; o.sub = slow ? 'Yavaşla, simitleri fırlatma' : `${simit} simit yolda`; o.time = left; o.progress = left / plan.limit; }
    },
  };
}

/* ---------------- Seçilmiş transfer (süresiz hedef) ---------------- */
export function transferRun(ctx, item) {
  const t = item.src; let near = false, flying = false;
  return {
    item, at: item.at, phase: 'run', free: true, on(type, e) { if (type === 'transfer' && e.id === t.id) ctx.close(); },
    /** Hedef havalanana dek kalkıştır: iniş yerini erken göstermek, okları kalkışın çevresinden iniş yerine götürüyordu. */
    update(dt, p) { near = flat(p.pos, t.from) < 25 && Math.abs(p.pos.y - t.from.y) < 5; flying = p.airborne && (flying || near && flat(p.pos, t.from) < 6 && p.pos.y > t.from.y - 0.5 && Math.cos(p.yaw - t.from.yaw) > 0.5); },
    hud(o) { const b = flying ? t.to : t.from; o.title = t.name; o.x = b.x; o.y = b.y; o.z = b.z; o.time = o.progress = null; o.sub = near && t.minSpeed ? `En az ${Math.round(t.minSpeed * 3.6)} km/sa ile gir` : t.desc || 'Tebeşir okunu bul'; },
  };
}
