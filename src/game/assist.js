import { clamp, damp, lerp, sat, smooth, wrap } from '../core/math.js';
import { gain } from '../data/skills.js';
import { RULES } from './physics.js';
import { CRUISE as ROLL } from './wheelie.js';
import { BOUNDS } from '../world/layout.js';
import { createLines } from './assist-lines.js';
import { createLook, sea, CLEAR, WALL, WATER } from './assist-look.js';
import { createFlight, ALONG, SIDE, reachOf, waitOf } from './assist-fly.js';
import { createFit } from './assist-fit.js';
import { createTrickPicker } from './assist-trick.js';
import { createComeback } from './assist-comeback.js';
import { createHints } from './assist-hint.js';
import { t } from '../i18n/index.js';

/**
 * Sürüş yardımı: oyuncunun girdisini fizik okumadan önce düzeltir, kazadan ne zaman kalkılacağına karar verir.
 * İlke: yardım, iyi bir sürücünün kendiliğinden yapacağını yapar ve oyuncunun belirgin isteğine asla direnmez.
 *
 * filter(input, dt) hep aynı nesneyi döner (kare başına nesne üretilmez). Girdi alanlarına ek olarak fiziğe şunları yazar:
 *   el, edge: elden zıplanan kenara koşuyor, kenara kalan süre (sn); hop: bu karede zıpla (m/s), leap: hop hesaplanmış uçuşun kalkış hızıdır (1 oyuncu bastı, 2 kendiliğinden), clear: o uçuşta tekerlerin ayrıldıkları kenara takılmadığı süre (sn), wind: zıplamadan önce çömelsin (hesaplanmış uçuş değil), brace: dudağa saklanan zıplamayı bekle (sürücü çömelir), loft: transferin dudağında, merdiven bisikleti yere bastırmasın, push: transfer hızına asıl (m/s), pivot: önü kapalıyken yerinde dön (-1..1), rescue: son sağlam yere dön.
 */
// magnet: hatta çekim, avoid: engelden kaçış, hop: kendiliğinden atlanan engel (m), fly: uçuş düzeltmesi, lift: uçuşta en çok kaldırma (m/s),
// ease: tehlikeden önce yavaşlama, up: kazadan sonra kendiliğinden kalkma süresi (sn), tap: dokununca kalkabilmek için geçmesi gereken süre,
// turn: tam kırılan çubuğun dönüş hızı oranı, late: dönüşü geç bırakana tanınan sürenin başı ve sonu (sn; magnet() içindeki meant),
// give: hattın çekimi çubuk bu paydan sonra gevşer, sonunda tümden bırakır: kararlı kıran parmak hep kazanır; lip: transferin dudağına giderken aynısı
const LEVELS = {
  kolay: { turn: 1, late: [0.3, 0.6], give: [0.3, 0.7], lip: [0.6, 0.95], magnet: 0.88, avoid: 1, hop: 0.78, fly: 1, lift: 0.7, ease: 1, push: true, up: 0.9, tap: 0.25, show: 1.9 },
  normal: { turn: 1, late: null, give: null, lip: null, magnet: 0.4, avoid: 0.45, hop: 0.4, fly: 0.4, lift: 0.3, ease: 0.6, push: false, up: 2, tap: 0.4 },
  pro: { turn: 1, late: null, give: null, lip: null, magnet: 0, avoid: 0, hop: 0, fly: 0, lift: 0, ease: 0, push: false, up: 3, tap: 0.45 },
};
const CRUISE = [0.95, 8.4, 11], FREE = 14.5, BRAKE = [1, 0.1], TRAIL = 1.1, COAST = 0.9, ARCS = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1], N = ARCS.length, AHEAD = 1.35, HB = 0.6, G = 12, TURN = 4.4, TURNING = 0.12, LEAN = 0.8, PUSHY = 1, EDGE = 0.07, SAVE = 0.15, HOLD = 0.95, REAL = 1.15, FIT = 1.25, GRAB = 16, RUNUP = [4, 1.3], ERKEN = 0.1; // RUNUP: elden zıplanan kenara (macka-data.js el) en az bu hızla (m/s) bu kadar saniye kala kurmalı zıplama başlar; ERKEN: transferin en üst ustası o kenarda bu kadar erken bırakabilir (sn); CRUISE: gezinti hızı bisikletin tepe hızının bu kadarı, en az ve en çok (m/s); FREE: bir neden yokken yardım bu hızdan önce fren yapmaz, yokuş hızını oyuncuya bırakır (patikada düz yol hızının TRAIL katı: yol dar, kenarı ağaç); COAST: pedalsız gelen sürücünün atlayışa yetişmesi için gereken hız payı; BRAKE: sınır bu kadar aşılınca fren sıkılır, bu kadar kalınca bırakılır (m/s); TURNING: tam kırarken pedalın azaldığı pay; EDGE, SAVE: dudağa bu kadar saniye kala basılan Zıpla dudağa saklanır ; daha erken basan hemen zıplar, düğme cevapsız kalmaz. Transferin rampasında HOLD: önce hemen zıplamak denenir (launch), dudağı kaçıracaksa beklenir; REAL: basılı kalan zıplama parmağı ancak bu kadar süren uçuşta harekete döner; FIT: tam kırılan yay bu kadar saniye açık olmalı; GRAB: rıhtımın kenarındaki son çare fren (m/s²)

export function createAssist({ player: P, ground, world, missions, store, bus, guide = null }) {
  const out = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, gas: false, trick: null, ready: null, run: false, auto: false, hold: false, el: false, edge: 9, hop: 0, leap: 0, clear: 0, wind: false, loft: false, push: 0, pivot: 0, brace: false, rescue: false };
  const lines = createLines({ ground, world, player: P }), look = createLook({ ground, player: P }), fit = createFit({ ground, player: P }), flight = createFlight({ ground, player: P, lines, fit }), oto = createTrickPicker({ player: P, bus });
  const back = createComeback({ ground, player: P, lines, flight, bus, stops: world?.shuttleStops, streets: world?.walkPaths?.flat() }), hints = createHints({ player: P, bus, lines, store });
  let dive = null; bus?.on('leap', e => { dive = e.sea; flight.end(); }); // denizde biten hat (game/finale.js): son rampadan suya uçulsun diye atlanır, o uçuşa karışılmaz
  const leaping = () => { const q = missions?.active?.run?.item?.src?.sea || dive; return !!q && Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < 8; };
  const arcs = ARCS.map(() => ({ t: AHEAD, kind: CLEAR, sev: 0, hop: 0, solid: null, top: 0, side: 0 })), opt = { maxHop: 0, deep: 11 }, o = {}, c = {}, g = {}, open = new Float32Array(8);
  let L = LEVELS.kolay, level = 'kolay', basinca = true, turn = 0, fan = 0, pull = 0, away = 0, fix = 0, side = 0, firm = 0, was = false, latchS = false, latchP = false, spinT = 0, flipT = 0, askS = 0.28, askP = 0.28, sinceHop = 9, solid = null, solidT = 0;
  const road = { yaw: 0, w: 0 }; let bend = 0, grip = 1; // yer oklarının gösterdiği yön (bir önceki kareden), ona göre sapma; grip: hat hâlâ izleniyor mu (0..1). Oyuncu hattan koptuysa dudağın ötesi yine boşluktur, sudur
  bus.on('countdown', e => { if (!e.n) parked = false; }); // yeşil ışıkta beklenmez
  let parked = false, rest = 0, still = 0, ring = null, rein = 0, idle = 0, blockedT = 0, pivot = 0, lost = 0, ax = 0, az = 0, hx = 0, hz = 0, penT = 0, knocks = 0, held = true, tapped = false, keys = 0, cruise = CRUISE[1];

  /** Basılı tuşlar: kazada yeni bir dokunuşu basılı kalmış tuştan ayırır (yardımsız kipte yalnız zıpla ve pedal sayılır). */
  const bits = i => (level === 'pro' ? 0 : (i.jump ? 1 : 0) | (i.pedal ? 2 : 0) | (i.trick ? 4 : 0) | (i.brake > 0.3 ? 8 : 0));
  const rules = P.rules; // başlık sineması P.rules'u bir süreliğine kendi kurallarıyla değiştirir; düzey hep buraya yazılır
  function setLevel() { const s = store?.data.settings || {}; level = LEVELS[s.assist] ? s.assist : 'kolay'; L = LEVELS[level]; hints.level = level; Object.assign(rules, RULES[level]); rules.pop = basinca = level === 'kolay' && s.controls !== 'klasik'; }
  bus?.on('bump', e => { if (e.impact > 1) knocks++; }); setLevel(); bus?.on('setting', e => { if (e?.key === 'assist' || e?.key === 'controls') setLevel(); }); bus?.on('reset', setLevel);

  /* ---- Direksiyon ---- */
  /**
   * Yola (ok, patika, merdiven) doğru kıran oyuncu o yöne vardıktan sonra çubuğu bir an daha tutuyorsa bu sapma isteği değil, geç
   * bırakılmış dönüştür: bisiklet o yönde bekler, ısrar eden yine döner. e: yolun yönüne kalan açı -> çubuğun geçerli sayılan kısmı (0..1)
   */
  let aimed = 0, lateT = 0; // aimed: çubuğun yönü, yola doğru basıldıysa
  function meant(p, e, dt) {
    if (!L.late) return 1; const k = Math.abs(p) > 0.3 ? Math.sign(p) : 0; if (k !== aimed) { aimed = k && e * k > 0.12 ? k : 0; lateT = 0; } if (!aimed) return 1;
    lateT = e * k > 0.12 ? 0 : lateT + dt; return lateT > 0 ? smooth(L.late[0], L.late[1], lateT) : 1;
  }
  /** Yoldan bilerek ayrılan kararlı parmak (0): sapması yavaşlatılmaz. e: yolun yönüne kalan açı. */
  const stays = (p, e) => (L.give && p * e < 0 ? 1 - smooth(L.give[0], L.give[1], Math.abs(p)) : 1);
  /** Bu hızla dönebildiği kadar (k) dönse de dudağın yanından mı geçer? O zaman dudak da herhangi bir kenardır: hızlandırılmaz, önünde durulur. */
  function misses(C, v, k) {
    const d = C.lipS - lines.s; if (C.side || d < 0.5) return false;
    return Math.abs((C.lipX - P.pos.x) * Math.cos(P.yaw) - (C.lipZ - P.pos.z) * Math.sin(P.yaw)) - k * P.turnMax * d * d / Math.max(v, 2) > C.half() + 0.35;
  }
  /** Hatta çekim. Çubuk hatta göre sapma ister; ters yöne bilerek asılınca hat bırakılır. */
  function magnet(p, v, dt) {
    const job = missions?.active, p0 = p, q = L.magnet && guide?.lead ? guide.lead(clamp(1.4 + v * 0.45, 2.4, 7)) : null, to = q ? Math.atan2(q.x - P.pos.x, q.z - P.pos.z) : 0; lines.road = q && Math.abs(wrap(to - P.yaw)) < 1.75 ? to : null;
    lines.want = job?.kind === 'transfer' ? job.run.item.src?.id || '' : ''; lines.stick = p; lines.lead = q ? guide.lead : null; lines.fork = !!q && !missions?.route?.(); lines.find(); const C = lines.cur, win = C?.kind === 'transfer' ? L.lip : L.give, own = L.give ? 1 - smooth(win[0], win[1], Math.abs(p)) : 1; let help = p, w = 0; bend = 0; grip = 1; // tam kıran parmak her yerde o karede kazanır, dudağın önünde de: çekim yalnız duran ve azıcık kıran parmağı düzeltir
    if (C && v > 0.8) {
      const d = clamp(1.4 + v * 0.45, 2.4, 7), room = C.half(lines.s) * (C.kind === 'transfer' ? 0.55 : 0.6), u = clamp(lines.u * lines.way, -room, room); lines.look(d, o);
      const e = wrap(Math.atan2(o.x + o.tz * u - P.pos.x, o.z - o.tx * u - P.pos.z) - P.yaw), jump = C.kind === 'transfer'; p *= meant(p, e, dt); const want = clamp(e + p * (jump ? 0.35 : 0.6), -1.4, 1.4);
      away = clamp(away + (Math.abs(p) > 0.65 && p * e < 0.02 ? dt / (jump ? 0.9 : 0.45) : -dt / 0.3), 0, 1); help = clamp((turning(C) ? 3.6 : 2) * v * Math.sin(want) / d / P.turnMax, -1, 1); grip = jump && misses(C, v, Math.abs(p) > 0.65 && p * e < 0 ? 0.1 : 0.42) ? 0 : (1 - smooth(0.45, 1, away)) * own; w = ring && !jump ? 0 : lines.w * L.magnet * (1 - smooth(0.45, 1, away));
      if (lines.fork && C.T && leaves(C, guide.lead(clamp(v * 1.4, 5, 15)))) bend = 1.2; // oklar az sonra patikadan ayrılıyor: sapağı kaçırmayacak kadar yavaşla
    } else if (!q && road.w > 0.3 && v > 0.8 && missions?.route?.()) { // yarışta yoldan taşan sürücüyü oklara geri çevirir
      const e = wrap(road.yaw - P.yaw); p *= meant(p, e, dt); away = clamp(away + (Math.abs(p) > 0.65 && p * e < 0.02 ? dt / 0.45 : -dt / 0.3), 0, 1);
      help = clamp(2 * v * Math.sin(clamp(e + p * 0.6, -1.4, 1.4)) / 7 / P.turnMax, -1, 1); w = 0.6 * L.magnet * (1 - smooth(1.4, 2.2, Math.abs(e))) * (1 - smooth(0.45, 1, away)); bend = Math.abs(e) * stays(p0, e);
    } else if (q && v > 0.8) { // hedefi olan sürücü okları izler; bilerek sapan ya da ters yöne asılan bırakılır
      const e = wrap(to - P.yaw); p *= meant(p, e, dt); away = clamp(away + (Math.abs(p) > 0.65 && p * e < 0.02 ? dt / 0.4 : -dt / 0.3), 0, 1);
      help = clamp(2 * v * Math.sin(clamp(e + p * 0.6, -1.4, 1.4)) / clamp(1.4 + v * 0.45, 2.4, 7) / P.turnMax, -1, 1); w = 0.8 * L.magnet * (1 - smooth(1, 1.6, Math.abs(e))) * (1 - smooth(0.45, 1, away)); bend = Math.max(Math.abs(e), q.turn * 0.8) * stays(p0, e);
    } else away = Math.max(0, away - dt * 3);
    pull = damp(pull, w, w <= pull ? 14 : C && turning(C) ? 25 : 7, dt); return lerp(p * L.turn, help, pull * own);
  }
  /** Yer okları bu noktada patikanın dışında mı? */
  const leaves = (C, q) => !!q && !(C.nearest(q.x, q.z, o) && Math.abs(o.u) < C.half(o.s) + 1.2);
  /** Merdivenden çapraz inilen kalkışta sahanlıktaki kısa dönüş: yer dar, direksiyon çabuk ve sert. */
  const turning = C => C.side && C.lipS - lines.s < 3.4;
  /** Puan bölgesinde dışarı süzülen oyuncuyu içeri döndürür: başparmağı zıplamaya ve harekete kalır. */
  function leash(s, p, v) {
    if (!ring || v < 1) { rein = 0; return s; } const z = ring, e = wrap(Math.atan2(z.x - P.pos.x, z.z - P.pos.z) - P.yaw); if (Math.abs(e) < 1.1) { rein = 0; return s; }
    if (!rein || Math.abs(e) < 2.4) rein = Math.sign(Math.abs(p) > 0.15 && Math.abs(e) > 2 ? p : e) || 1; const d = Math.hypot(P.pos.x + Math.sin(P.yaw) * v - z.x, P.pos.z + Math.cos(P.yaw) * v - z.z);
    return lerp(s, rein, smooth(z.r * 0.6, z.r * 0.92, d) * L.magnet * (1 - smooth(0.35, 0.85, -p * rein)));
  }
  /** Atlayışa girerken dudağın ötesi (boşluk, su) tehlike sayılmaz: uçuşu flight ayarlar. sure: dudağa kalan süre. */
  let sure = 99, exit = 0, far = AHEAD; // exit: en iyi kaçış yönünün tehlikesi; far: bakış süresi; kumsalda uzar, çünkü kum ve eğim freni zayıflatır
  const short = (C, v) => P.pos.y < 5 && v * v + 10 * Math.max(0, C.lipS - lines.s - HB) < (0.8 * C.t.minSpeed) ** 2; // rıhtımdan karşıya yetmeyecek hız: atlayış değil, denize düşüş olur; kıyıdaymış gibi durur
  function toLip(v) {
    const C = lines.cur; if (!C || lines.w * grip < 0.2) return 99; if (C.kind === 'transfer') return short(C, v) ? 99 : Math.max(0, C.lipS - lines.s - HB) / Math.max(v, 2);
    if (C.T && lines.way > 0) for (const j of C.T.jumps) { const d = j.sL - lines.s; if (d > -0.5 && d < 14) return Math.max(0, d) / Math.max(v, 2); } return 99;
  }
  // Zıplanacak engel küçük bir bedeldir: az kırınca yanından geçilebiliyorsa geçilir
  const danger = a => (a.hop ? 0.1 + 0.25 * a.top : 0) + (a.kind === CLEAR || a.t > sure - 0.06 ? 0 : 3.2 * (a.kind === WALL ? 0.28 + 0.72 * a.sev : 0.55 + 0.6 * a.sev) * Math.pow(sat(1 - a.t / (a.kind === WATER ? far : AHEAD)), 1.15));
  const nearest = s => clamp(Math.round((s + 1) * (N - 1) / 2), 0, N - 1);
  /** Dönülebilecek açık taraf: her karede yelpazeden bir ışın. Denize açılan, duvara açılandan kötüdür. */
  function scan() {
    fan = (fan + 1) % 8; const a = P.yaw + [0.6, -0.6, 1.2, -1.2, 1.9, -1.9, 2.7, -2.7][fan], sx = Math.sin(a), sz = Math.cos(a); let y = P.pos.y, d = 0.6;
    for (; d < 10; d += 0.6) {
      const x = P.pos.x + sx * d, z = P.pos.z + sz * d, h = ground.height(x, z, y + 0.4, g); if (sea(h, y, g)) { d -= 3; break; } if (y - h > 2.4 || x < BOUNDS.x0 + 7 || x > BOUNDS.x1 - 7 || z < BOUNDS.z0 + 7 || z > BOUNDS.z1 - 7) break; y = h;
      ground.collide(x, z, 0.4, y + 0.36, y + 1.4, c); if (c.hit) break;
    } open[fan] = d;
  }
  const freer = () => open[0] + open[2] * 0.8 + open[4] * 0.5 - open[1] - open[3] * 0.8 - open[5] * 0.5;
  /** Bu yönde tehlike varsa en yakın temiz yaya doğru kırar. */
  function avoid(s, p, dt) {
    const n = nearest(s); sure = toLip(P.speed); far = P.pos.y < 3.4 && (P.mat === 'sand' || P.mat === 'grass') ? 2 : AHEAD; opt.maxHop = Math.min(L.hop, reachUp()); opt.deep = ring && ring.r < 24 ? 1.6 : P.hard * 0.72; look(ARCS[n], far, arcs[n], opt); turn = (turn + 1) % N; if (turn === n) turn = (turn + 1) % N; look(ARCS[turn], far, arcs[turn], opt); scan();
    const f = (s + 1) * (N - 1) / 2, i = Math.min(N - 2, f | 0), now = Math.max(danger(arcs[n]) * 0.8, lerp(danger(arcs[i]), danger(arcs[i + 1]), f - i)); let goal = 0;
    if (now > 0.05) {
      const tilt = clamp(freer() / 9, -1, 1) * 0.16, stay = arcs[n].kind === WATER ? 0.7 : 0.12; let best = 1e9, b = n; for (let k = 0; k < N; k++) { const j = (ARCS[k] - s) ** 2 * 0.85 + danger(arcs[k]) - tilt * ARCS[k] - (Math.sign(ARCS[k]) === side ? stay : 0) - (Math.sign(ARCS[k]) === Math.sign(p) ? Math.abs(p) * 0.25 : 0); if (j < best) { best = j; b = k; } }
      exit = danger(arcs[b]); const gain = now - exit; goal = (ARCS[b] - s) * smooth(0.03, 0.45, gain); side = Math.sign(ARCS[b]); firm = Math.abs(p) > 0.7 && p * goal < 0 ? firm + dt : 0; const hard = arcs[n].kind === WALL && arcs[n].t < 0.7 || arcs[n].kind === WATER; goal *= L.avoid * (firm > 0.45 && !hard ? 0.45 : 1); // ısrar edeni bırakır, duvara sürtene kadar
    } else { side = 0; firm = 0; exit = 0; }
    fix = damp(fix, goal, Math.abs(goal) > Math.abs(fix) ? 13 : 7, dt); return clamp(s + fix, -1, 1);
  }

  /* ---- Zıplama ---- */
  /** Bu bisikletin, bu sürücüyle zıplayıp aşabildiği engel (m): tekerler boyun biraz üstündekine de basıp çıkar. */
  const reachUp = () => P.pop * P.pop / (2 * G) + 0.1;
  /** Teker önünden engelin başına ve sonuna uzaklık (m): yalnız o katıya bakar. */
  function span(q) {
    const sx = Math.sin(P.yaw), sz = Math.cos(P.yaw); let a = -1, b = -1; for (let d = 0; d < 6; d += 0.08) {
      const x = P.pos.x + sx * (HB + 0.25 + d) - q.x, z = P.pos.z + sz * (HB + 0.25 + d) - q.z, inn = q.kind === 3 ? x * x + z * z < (q.r + 0.12) ** 2 : Math.abs(x * q.c - z * q.s) < q.hw + 0.12 && Math.abs(x * q.s + z * q.c) < q.hd;
      if (inn) { if (a < 0) a = d; b = d; } else if (a >= 0) break; } o.a = a; o.b = b; return a >= 0;
  }
  /** Atlanacak engelin ardı deniz mi? Rıhtımın ve iskelenin kenar kalasları bisikleti durdurmak içindir. */
  function overSea(len) {
    if (P.pos.y > 5) return false; const sx = Math.sin(P.yaw), sz = Math.cos(P.yaw), wet = (d, b) => ground.height(P.pos.x + sx * d + sz * b, P.pos.z + sz * d - sx * b, P.pos.y + 1, g) < 0.1;
    const d0 = o.b + HB + 0.4, d1 = Math.max(d0, len) + 1.2; for (let d = d0; d < d1; d += 0.4) if (wet(d, 0)) return true; return wet(d1, 0.8) || wet(d1, -0.8); // iskelenin kenarı boyunca da atlanmaz
  }
  /** Dudağa az kala basılan Zıpla dudağa saklanır: hemen zıplasa rampayı aşar, dudağın ardındaki boşluğa kısa düşerdi. Parmak kalksa da geçerlidir. */
  let pressed = false, saved = false, waited = 0, twice = false, buffer = 0, owed = 0; // buffer: inmeden az önce basıldı (physics.js POP), owed: istenen kalkışı fizik henüz yapmadı (yerine yeni konan bisiklet bir an zıplamaz)
  /**
   * Elden zıplanan kenara (macka-data.js el) koşan her düzeyde aynı zıplar: basılı tutan kurulur, düğme dolar, bırakınca kalkar; basmayan hiç zıplamaz. Kenarı geçerken tuşu hâlâ tutan da o kenarın sürücüsüdür.
   * kala: ağırlık merkezinin kenara varmasına kalan süre (sn, geçtiyse eksi).
   */
  let elden = false, kala = 9;
  function hand(v) {
    kala = 9; for (const { t, lipX, lipY, lipZ, dirX, dirZ } of lines.transfers) {
      if (!t.el || Math.abs(P.pos.y - lipY) > 3) continue; const dx = lipX - P.pos.x, dz = lipZ - P.pos.z, d = dx * dirX + dz * dirZ; if (d < -5 || d > v * RUNUP[1] || Math.abs(dx * dirZ - dz * dirX) > t.from.w / 2 + 0.4 || Math.sin(P.yaw) * dirX + Math.cos(P.yaw) * dirZ < 0.7) continue;
      if (d > -0.1 ? v > RUNUP[0] : elden && P.charge > 0) { kala = d / Math.max(v, 2); break; }
    } elden = kala < 9; out.el = elden; out.edge = kala; if (basinca) rules.pop = !elden;
  }
  function early(input, dt) {
    if (!rules.pop) { patience(input, dt); pressed = !!input.jump; return; } if (owed > 0) { owed -= dt; if (P.lift.t > 0.2) launch(1); else owed = 0; } const eye = waitOf(true, rules.skill?.transfer), seen = eye > SAVE && (saved || !(P.squat > 0)) && flight.match(P.pos, 9) ? (flight.lipD - HB) / Math.max(P.speed, 2) - dt * 1.2 : 99, /* usta, hattın çizgisinde olmasa da gittiği dudağı görür */ lip = Math.min(sure < 90 ? sure - (L.fly >= 1 ? dt * 1.5 : EDGE) : 99, L.fly >= 1 ? fit.edge(P.speed) - dt * 1.2 : 99, seen < eye ? seen : 99), far = seen > 0 && seen < eye || lines.cur?.kind === 'transfer' && lines.w * grip > 0.25, near = lip > 0 && !(P.squat > 0) && !(saved && waited > HOLD) && lip < (far ? HOLD : SAVE), press = buffer > 0 || input.jump && !pressed;
    pressed = !!input.jump; buffer = 0; if (P.squat > 0) { if (P.squat <= dt * 1.01 || lip < dt * 1.5) launch(1); return; } /* çömeldi: uçuş, tekerlerin kalkacağı yerden hesaplanır */ if (twice && P.lift.t > 0.32) { twice = false; saved = true; waited = 0; }
    if (press && near) { if (far && lip > SAVE && launch(1)) return; saved = true; waited = 0; } waited += dt; if (!saved) { if (press && (P.crouch > 0.4 || lip < dt * 1.5)) launch(1); return; } // dudağın üstünde çömelmeye yer yok
    saved = near; out.jump = !near; out.brace = near; if (!near) launch(1);
  }
  /** Kurmalı düzende transfer ustası: dudağa az kala bırakılan Zıpla dudakta patlar (waitOf). Dudağı kaçıran, zaten kenardan ayrılınca zıplar (physics.js). */
  let kept = 0;
  function patience(input, dt) {
    if (pressed && !input.jump) kept = elden ? ERKEN * gain('transfer', rules.skill?.transfer) : waitOf(false, rules.skill?.transfer); if (!(kept > 0)) return; if (elden) { kept = input.jump || kala < dt * 1.5 || kala > kept ? 0 : kept - dt; if (kept > 0) out.jump = true; return; } kept = input.jump || !flight.match(P.pos, 7) || flight.lipD - HB < P.speed * dt * 1.5 || (flight.lipD - HB) / Math.max(P.speed, 2) > kept ? 0 : kept - dt; if (kept > 0) out.jump = true;
  }
  /** Zıplayış başlıyor: merdivene inilecekse kalkış hızını seçilen basamak belirler. Transferin rampasında erken basan ya buradan kutuya uçar ya da rampaya inecek kadar alçak zıplar, dudakta bir daha (twice). lo: arka tekeri kenardan aşıran en alçak zıplayış. */
  function launch(who) {
    if (L.fly < 1 || P.mode !== 'ride') return false; const C = lines.cur, T = C?.kind === 'transfer' && lines.w * grip > 0.25 && sure < 0.95 ? C.t : null, vy = P.vel.y, up = Math.max(vy, 0), road = P.speed * Math.sin(P.pitch), push = P.pop * Math.cos(P.pitch), hi = T ? up + P.pop * (1 + 0.3 * smooth(8, 11.5, P.speed)) : Math.max(vy, road) + push, /* işaretli atlayış değilse kalkış elin zıplayışı kadardır: yokuş boyunca gidilen hızın üstüne tek itiş */ t = 1.25 / Math.max(P.speed, 2.5), lo = who > 1 ? vy - 0.6 : road < -0.5 ? road + 0.6 * push : Math.max(0.8, 6 * t - 0.1 / t);
    const early = T && sure > 0.2 && !fit.inside(T.from, P.pos.x, P.pos.z), q = early ? null : fit.plan(P.vel.x, P.vel.z, lo, hi, ALONG * reachOf(P, L.fly), SIDE * reachOf(P, L.fly), T?.to); if (q) { q.auto = who > 1; flight.due = q; if (q.auto && q.vy - vy < 0.4) return true; return leap(q.vy, who, q.T - 0.1); } // kendi hızı yetiyorsa rampadan zıplamadan uçar
    if (who > 1 || C?.T || !T) return false; if (T.bare && !early) { const r = fit.plan(P.vel.x, P.vel.z, lo, hi, ALONG * reachOf(P, L.fly), SIDE * reachOf(P, L.fly)); if (r) { r.auto = false; flight.due = r; return leap(r.vy, who, r.T - 0.1); } } /* rampasız merdivende hız uzaktaki kola yetmiyor: sahanlığa çakılmaktansa yakındaki kola oturur */ let s = early ? 0 : fit.arc(P.vel.x, P.vel.z, Math.max(vy, lo), hi, ALONG * reachOf(P, L.fly), T.to); if (!s && sure > SAVE) twice = !!(s = fit.brief(P.vel.x, P.vel.z, up, P.pop, sure - 0.1)); return !!s && leap(s, who, 0.3);
  }
  function leap(vy, who, most) { out.hop = vy; out.leap = who; out.clear = Math.min(2 / Math.max(P.speed, 4), most); out.jump = false; sinceHop = 0; if (who === 1 && owed <= 0) owed = 0.2; return true; }
  function hops(input, v, s, dt) {
    sinceHop += dt; solidT -= dt; if (P.charge > 0 || input.jump || sinceHop < 0.2 || !rules.pop && basinca && P.lift.t < 0.4) return; const C = lines.cur; if (elden || C?.kind === 'transfer' && C.t.el) return; // orada yalnız oyuncu zıplar
    // Transferin dudağı: oyuncu bir şey yapmadıysa boyu yetecek kadar kaldırır
    if (C?.kind === 'transfer' && lines.w * grip > 0.25 && L.lift > 0 && !short(C, v)) {
      const d = C.lipS - lines.s - HB; out.loft = d < 2.5 && !(input.brake > 0.3); if (!saved && d < v * dt * 1.5 + 0.12 && d > -HB && !(flight.due && sinceHop < 0.4) && !launch(2)) { const need = flight.wanted(C, v) - Math.max(0, C.slope) * v * 0.85; if (need > 0.5) { out.hop = clamp(need, 1.3, P.pop); sinceHop = 0; } }
      if (d < 3) return;
    }
    if (sinceHop < 0.45) return; const a = arcs[nearest(s)]; if (a.hop > 0 && a.solid) { solid = a.solid; solidT = 0.25; } if (!solid || solidT <= 0 || v < 0.9 || input.brake > 0.3) return;
    if (!span(solid)) return; const H = solid.y1 - P.pos.y; /* tekerin kendi çıktığı kenardan (physics.js STEP) zıplanmaz */ if (H < 0.29 || H > opt.maxHop + 0.05) return;
    const thick = o.b - o.a, wide = thick > 1.3 ? 0 : thick, half = (1.2 + wide) / 2 / Math.max(v, 2.4), v0 = clamp(Math.sqrt(2 * G * (H + (wide ? 0.06 : -0.08) + 0.5 * G * half * half)), 1.6, P.pop * 1.15);
    if ((o.a / v + half * 0.9 < v0 / G || o.a < 0.12) && !overSea(v * 2 * v0 / G)) { out.hop = v0; sinceHop = 0; solidT = 0; }
  }

  /** Yerde ya da geç basılan Hareket: kendiliğinden zıplar, hareket o uçuşta yapılır. Atlayışın dudağına yakınsa zaten uçacaktır; suya doğru zıplamaz. */
  function again(input, v, s) {
    if (P.charge > 0 || input.jump || input.brake > 0.3 || sinceHop < 0.12 || v < 1 || toLip(v) < 1.5) return; const a = arcs[nearest(s)]; if (a.kind === WATER || a.kind === WALL && a.t < 0.5) return; out.hop = P.pop; out.wind = true; sinceHop = 0;
  }

  /* ---- Pedal ---- */
  /**
   * Okların çizdiği yolun ilerisi (3 m arayla sekiz nokta, her karede biri tazelenir): köşenin eğriliği oraya ne hızla girileceğini, bisikletin durma gücü frenin nereye dek bekleyebileceğini söyler. -> şimdiki en yüksek hız
   */
  const way = Array.from({ length: 9 }, () => ({ x: 0, z: 0, ok: false })); let wayN = 0;
  function corners() {
    wayN = wayN % 8 + 1; const q = guide?.lead ? guide.lead(wayN * 3) : null, p = way[wayN]; p.ok = !!q; if (q) { p.x = q.x; p.z = q.z; } way[0].x = P.pos.x; way[0].z = P.pos.z; const b = 2 * clamp(P.stop * 0.9, 1, 7), side = Math.min(11, P.hold * 0.9); let h0 = P.yaw, top = 99;
    for (let i = 1; i < 9 && way[i].ok; i++) { const dx = way[i].x - way[i - 1].x, dz = way[i].z - way[i - 1].z; if (dx * dx + dz * dz < 0.6) continue; const h = Math.atan2(dx, dz), k = Math.abs(wrap(h - h0)) / 3; h0 = h; if (i > 1 && k > 0.05) top = Math.min(top, Math.sqrt(side / k + b * (i * 3 - 4.5))); } return top;
  }
  let shore = false, haste = 0, goal = 0, limit = FREE, sharp = 0; // sharp: çubuk ne kadardır sonuna yakın kırık (sn): düzeltme değil, dönme isteği // haste: suya varmadan durmak için gereken yavaşlama (m/s²)
  /** Yolun eğimi: tek tekerde bisikletin değil yüzeyin açısıdır. */
  const slope = () => (P.wheelie?.on ? P.wheelie.slope : P.pitch);
  /** Bir neden (viraj, tehlike, durak) hızı sınırlıyor: hem pedal hem fren ona uyar. */
  const cap = v => { if (v < goal) goal = v; if (v < limit) limit = v; };
  /** goal'e dek pedallar, limit'i geçince fren yapar. Arada kalan hız yokuşundur: oyuncu onu kazanmıştır, yardım elinden almaz. */
  function pace(input, v, s, dt) {
    const C = lines.cur; goal = cruise; limit = FREE;
    const on = C && lines.w * grip > 0.3; if (on) {
      if (C.kind === 'transfer') {
        const need = Math.min(11, C.t.minSpeed * 1.06), d = C.lipS - lines.s; // merdivenden çapraz inilen kalkışta sahanlığa ağır varılır, hız dudağa dönünce gelir
        const skew = Math.abs(wrap(C.t.from.yaw - P.yaw)); if (C.side && d > 0.7 && (d > 3 || skew > 0.3)) cap(TURN + d * 0.1); else if (!C.side && skew > 0.5) cap(TURN + d * 0.25); else { goal = Math.max(goal, need); if (L.push && d < 9) out.push = need; }
      }
      else if (C.T) {
        goal = P.vmax * 1.04; limit = P.vmax * TRAIL; const slow = 2 * clamp(P.stop * 0.8, 1, 3.5); for (let d = 2; d < 4 + v * 1.5; d += 2.5) { const k = Math.abs(C.curv(lines.s + lines.way * d)); if (k > 0.02) cap(Math.sqrt(9.5 / k + slow * d)); }
        for (const j of C.T.jumps) { const d = j.sL - lines.s; if (d < -0.5 || lines.way < 0) continue; const need = Math.min(12, j.v * 0.99); if (d < 15) { goal = limit = need; if (L.push && d < 9) out.push = need; } else cap(Math.sqrt(need * need + 5 * d)); break; } // atlayışa hızı ayarlanmış varılır
      }
    }
    // Merdiven bisikleti çeker, yardım orada fren yapmaz: hız dipte, düzlükte kesilir. Köşeye fren önceden ve bir kez; yola sırtını dönmüş sürücü ayrıca yavaşlar
    const pulled = P.stair.on && slope() < -0.25; if (!pulled && !(on && C.kind === 'transfer')) { if (bend > 0.9) cap(lerp(cruise, 4.5, smooth(0.9, 1.6, bend))); if (L.magnet && !(on && C.T)) cap(corners()); }
    shore = false; haste = 0; if (L.ease) {
      if (L.push && !on) { let wets = 0, shut = 0; for (const q of arcs) if (q.kind === WATER) wets += q.t < 1.2; else if (q.kind !== CLEAR) shut += q.t < 0.6; if (wets > 3 || wets > 1 && wets + shut > 5) cap(wets > 4 || shut ? 2.2 : 3.6); } // dar iskelede ağır gider; dubada ve duvarla su arasında yürüyüş hızıyla
      goal *= 1 - TURNING * L.ease * smooth(0.6, 1, Math.abs(input.steer)); const a = arcs[nearest(s)]; if (a.kind === WATER && a.t < sure - 0.06 && L.push && !(P.charge > 0)) { const d = a.t * Math.max(v, 1.6) - 0.6; shore = d < 0.8; haste = v * v / 2 / Math.max(d, 0.15); cap(d > 0 ? Math.sqrt(1.3 * clamp(P.stop, 1, 5.5) * d) : 0); out.push = 0; } // rıhtımın ucunda durur; zıplamaya basan atlayabilir
      else if (a.kind !== CLEAR && a.sev > 0.35 && !out.push) cap(lerp(goal, Math.max(2.6, v * a.t / (exit < 0.25 ? 0.65 : 1.05)), L.ease)); // yanından geçilebiliyorsa frene değil gidona güvenilir
      const q = arcs[input.steer > 0 ? N - 1 : 0]; sharp = Math.abs(input.steer) > 0.6 ? sharp + dt : 0; if (sharp > 0.08 && !pulled && q.kind === WALL && q.sev > 0.3 && q.t < FIT && !out.push) cap(lerp(goal, Math.max(3.4, v * q.t / FIT), L.ease)); // tam kırsa da bu hızla köşeye sığmıyor: sığana dek yavaşlar
    }
  }
  /**
   * Ayak ve parmak insan gibi çalışır. Pedala birkaç tur asılır, hız tutunca bırakıp süzülür, düşünce yeniden asılır; merdivende, yokuş aşağı, derin yatarken ve frenden hemen sonra çevirmez.
   * Fren geç ama kararlıdır: hız sınırı epey aşılınca basılır, sınıra inene dek bırakılmaz. Aşım yumuşatılır: engel taramasının bir karelik boşluğu parmağı frene götürmez, frenden de çekmez.
   */
  let feet = false, finger = false, over = 0, wait = 0, grab = 0; // grab: parmağın frende geçirdiği süre: kıpır kıpır basıp bırakmaz
  function rhythm(v, dt, wet) {
    const more = Math.max(0, v - limit); over = more > over ? (wet ? more : Math.min(more, over + 14 * dt)) : Math.max(more, over - 10 * dt); wait = Math.max(0, wait - dt); grab += dt;
    const exact = out.push > 0 || !!lines.cur?.T && lines.w * grip > 0.3; // atlayışın istediği hız ve dar patika: orada süzülünmez, frende geç kalınmaz
    if (over > (wet ? 0.2 : exact ? 0.7 : BRAKE[0])) { if (!finger) grab = 0; finger = true; } else if (grab > 0.35 && over < (wet ? 0.02 : BRAKE[1])) { if (finger) wait = 0.2; finger = false; }
    const down = v > 3 && (P.stair.on || slope() < -0.14), deep = v > 3.2 && Math.abs(P.lean) > P.strike - 0.02;
    if (v >= goal || down || deep || finger) feet = false; else if (wait <= 0 && (exact || v < goal * 0.92 || slope() > 0.05 || v < 3)) feet = true;
    const most = Math.abs(P.steer) > 0.4 ? 0.8 : 0.95; // kırarken fren lastiğin tutuşundan pay alır: parmak biraz gevşer
    out.pedal = feet; out.brake = !finger ? 0 : wet ? clamp(haste / P.stop + 0.1, 0.15, 1) : clamp(0.36 + over * 0.2, 0.36, most);
  }
  function drive(input, v, s, dt) {
    pace(input, v, s, dt); const hold = missions?.pace ? missions.pace(P) : 99, stop = guide?.pace ? guide.pace() : 99; cap(hold); cap(stop || 99);
    if (!stop && !parked && missions?.active?.phase !== 'run') { parked = true; idle = 0; rest = 9; still = 2.6; } // yol buradan servisle sürüyor: durakta durur; oku izleyen parmak hemen geri kaçırmasın
    // Frenle durdu: bekler (haritaya, kumbaraya bakılır). Kıran, zıplayan hemen kalkar; dokunmayan da bir süre sonra yine yola çıkar
    if (input.brake > 0.3) { out.pedal = false; if (v < 0.4) { parked = true; still = 0; rest = missions?.prompt?.(P) ? 12 : P.speed < -0.5 ? 0.4 : 6; } idle = 0; return; }
    if (parked) { idle += dt; if (idle > still && Math.abs(input.steer) > 0.3 || input.jump || input.pedal || input.trick || idle > rest) parked = false; else { out.pedal = P.speed < -0.15; out.brake = v > 0.1 ? 0.6 : 0; return; } }
    const a = arcs[nearest(s)], teker = P.wheelie?.on && level !== 'pro'; if (teker) goal = Math.min(goal, ROLL); // arka tekerin üstünde sakin gidilir; fren burnu düşürür, onu yalnız su, duvar ya da durak ister
    rhythm(v, dt, a.kind === WATER); if (teker && out.brake && stop && hold > 90 && !(a.kind === WATER || a.kind === WALL && a.t < 0.8)) out.brake = 0; if (input.pedal) { out.pedal = true; out.brake = 0; } if (hold < 0.1) { out.pedal = false; out.brake = v > 0.05 ? 1 : 0; }
  }
  /**
   * Pedal oyuncunundur (çubuk ileri): ayak yalnız o isteyince çevirir, bırakınca bisiklet süzülür. Yardımın elinde kolayda bir tek fren parmağı kalır: viraja, suya, engele, atlayışa fazla hızlı
   * girilirse sıkar, geri sayımda bisikleti kapıda tutar. İleri iten oyuncu varacağı yerde durmak istemiyordur: orada fren yapılmaz.
   */
  function lead(input, v, s, dt) {
    pace(input, v, s, dt); const hold = missions?.pace ? missions.pace(P) : 99, stop = guide?.pace ? guide.pace() : 99, go = !!input.pedal; if (!go) { cap(hold); cap(stop || 99); }
    if (!stop && !parked && !go) { parked = true; idle = 0; rest = 9; still = 2.6; }
    if (input.brake > 0.2) { out.pedal = false; out.push = 0; if (v < 0.4) { parked = true; still = 0.4; rest = 1e9; } idle = 0; return; }
    if (parked) { idle += dt; if (go || input.jump || input.trick || idle > still && Math.abs(input.steer) > 0.5 || idle > rest) parked = false; else { out.pedal = false; out.push = 0; out.brake = v > 0.1 ? 0.6 : 0; return; } } // frenle durdurulan bisiklet yokuşta da olduğu yerde bekler
    rhythm(v, dt, arcs[nearest(s)].kind === WATER); const by = arcs[nearest(s)], must = !go || over > PUSHY || bend > 1 || by.kind !== CLEAR && by.t < sure - 0.06; if (!must) out.brake = 0; feet = out.pedal = go && (!finger || !must && v < limit + 0.6); /* ileri iten oyuncunun pedalı virajda kesilmez: fren yalnız su, duvar ya da gerçekten fazla hız içindir */ if (!go && v < out.push * COAST) out.push = 0; // atlayışa gelen sürücü biraz ağırsa yardım tamamlar, çok ağırsa pedala basması gerekir
    if (hold < 0.1) { feet = out.pedal = false; out.push = 0; out.brake = v > 0.05 ? 1 : 0; }
  }
  let reef = 0; const wetNear = q => q.kind === WATER && q.t < 0.3, tight = d => d < 1.5;
  /** Önü kapalı ve durmuş: açık tarafa yerinde döner. Hiç ilerleyemezse ya da dar bir avluda dönüp duruyorsa dışarı alır. */
  function unstick(input, v, dt) {
    // Rıhtımın altındaki kayalıkta: her yanı deniz, geri çıkılmaz. Suya yuvarlanmadan yola alınır
    reef = P.pos.y < 2.2 && arcs.every(wetNear) && open.every(tight) ? reef + dt : 0; if (reef > 0.5) { reef = 0; return rescue(); }
    const go = (out.pedal || v > 0.6 || shore && (input.auto || input.pedal)) && !(input.brake > 0.3), stuck = Math.hypot(P.pos.x - ax, P.pos.z - az) < 0.8; if (go && stuck) {
      if ((lost += dt) > 5) { if (v > 1.5) back.escape(); back.unjam(); rescue(); } // hızı var ama yeri değişmiyor: iki duvar arasında itiliyor
      else if (P.pitch < -0.4 && sinceHop > 0.8 && lost > 0.5) { out.hop = 3.4; sinceHop = 0; const w = arcs[3].kind === WATER ? -2.2 : 2.2; P.vel.x += Math.sin(P.yaw) * w; P.vel.z += Math.cos(P.yaw) * w; } // korkuluğa bindi, burnu boşlukta: arkayı kaldırıp aşırır; önü denizse geri alır
    } else if (!stuck || parked || input.brake > 0.3) { lost = 0; ax = P.pos.x; az = P.pos.z; } // yokuşta ve uçurum başında pedal bir var bir yok: sayaç yalnız kıpırdayınca, frende ya da bekleyince sıfırlanır
    if (Math.hypot(P.pos.x - hx, P.pos.z - hz) > 10) { hx = P.pos.x; hz = P.pos.z; penT = knocks = 0; } else if (go && (penT += dt) > 11 && knocks > 4) { back.escape(); rescue(); }
    if (!go || v > 1.5 && !pivot) { blockedT = 0; pivot = 0; return; } const a = look(0, 0.9, arcs[3], opt);
    if (a.kind === WALL ? a.t > (pivot ? 0.8 : 0.42) : a.kind !== WATER || a.t > (pivot ? 1.5 : 0.85) || sure < 90) { blockedT = 0; pivot = 0; return; } if ((blockedT += dt) < 0.1) return;
    // Taraf bir kez seçilir ve önü açılana kadar korunur: açık taraf, eşitse oyuncunun tuttuğu yön
    if (!pivot) { knocks++; pivot = Math.sign(clamp(freer() / 5, -1, 1) + clamp(input.steer, -1, 1) * 0.8 || 1); } out.pivot = pivot; out.steer = 0; if (v > 0.6) out.pedal = false; if (a.kind === WATER) { out.pedal = false; if (v > 0.1) out.brake = 1; } // kenarda dönerken ileri kaymaz
  }
  function rescue(sub = '') { out.rescue = true; lost = penT = knocks = 0; bus?.emit('toast', { text: t('Put back on the road'), sub, kind: 'info' }); }
  /** Yarışta yoldan kopan son geçtiği kapıya döner: dağı yeniden tırmanmaz. */
  function regate() { const q = L.magnet && missions?.astray?.(); if (q) { back.at(q, 4); rescue(t('The last gate you passed')); } }

  /* ---- Kare ---- */
  function airborne(input, dt) {
    if (!was) { was = true; latchS = !!L.give || Math.abs(input.steer) > 0.2; latchP = !!L.give || Math.abs(input.pitch) > 0.25; spinT = flipT = 0; askS = L.give && Math.abs(input.steer) > 0.2 ? 0.6 : 0.28; askP = L.give && Math.abs(input.pitch) > 0.25 ? 0.6 : 0.28; if (P.mode === 'ride' && !leaping()) flight.begin(L.fly, L.lift); }
    flight.update(dt); const left = P.landing ? P.landing.t : 0.8;
    // Çubuk basılıyken kalkıldıysa takla/dönüş istenmiş sayılmaz: bırakılıp yeniden basılınca ya da havada ısrarla tutulunca başlar. Kolayda hep ısrar ister, yerden basılı gelen parmak daha uzun: dudakta dönmekte olan acemi havada ters dönmesin. O zamana dek beden çubuğu izler (LEAN: tur başlatmayan en büyük itiş)
    if (latchS) { spinT = Math.abs(input.steer) > 0.85 && left > 0.65 ? spinT + dt : 0; if (Math.abs(input.steer) < 0.22 && !L.give || spinT > askS) latchS = false; else out.steer = clamp(input.steer, -LEAN, LEAN); }
    if (latchP) { flipT = Math.abs(input.pitch) > 0.85 && left > 0.7 ? flipT + dt : 0; if (Math.abs(input.pitch) < 0.22 && !L.give || flipT > askP) latchP = false; else out.pitch = clamp(input.pitch, -LEAN, LEAN); }
  }
  /** Yardımsız düzeyde havada yalnız transfer ustasının kendi eli vardır (assist-fly.js reachOf). */
  function solo(dt) { if (!was) { was = true; if (rules.skill?.transfer && !leaping()) flight.begin(0, 0); } flight.update(dt); }
  function grounded(input, dt) {
    if (was) { was = false; flight.end(); pull = 0; fix = 0; } const v = Math.max(0, P.speed), p = clamp(input.steer, -1, 1); let s = p;
    ring = L.magnet ? missions?.leash?.() : null; if (L.magnet || L.avoid) { s = avoid(leash(magnet(p, v, dt), p, v), p, dt); if (P.speed < -0.1) s = p; out.steer = s; if (L.hop || L.lift) hops(input, v, s, dt); }
    hand(v); if (elden) saved = false; if (basinca && elden) out.jump = out.hold; early(input, dt); if (oto.owed) again(input, v, s);
    if (input.auto) drive(input, v, s, dt); else if (L.push) lead(input, v, s, dt); else if (missions?.pace && missions.pace(P) < 0.1) { out.pedal = false; out.brake = v > 0.05 ? 1 : 0; } // geri sayımda kapı her düzeyde kapalıdır
    if (L.magnet) { unstick(input, v, dt); gaze(v); regate(); }
  }
  /** Yolun gittiği yön: kamera oraya bakar. */
  function gaze(v) {
    if (!lines.cur || v < 1.5) return; lines.look(5 + v * 0.75, o); const x = o.x - P.pos.x, z = o.z - P.pos.z; if (x * x + z * z < 4) return;
    P.ahead.yaw = Math.atan2(x, z); P.ahead.w = lines.w * (lines.cur.kind === 'transfer' ? 0.6 : 1);
  }

  /** Rıhtım bekçisi: babaya, duvara çarpıp denize doğru savrulan bisiklet kenarda durur. Yönü değil hızı izler; dudağa giden atlayışa karışmaz. */
  function curb(dt) {
    if (!L.push || P.airborne || P.pos.y > 5 || P.lift.t < 0.3 || sure < 1.2 || leaping()) return; const vx = P.vel.x, vz = P.vel.z, sp = Math.hypot(vx, vz); if (sp < 0.4) return;
    const d = 0.75 + sp * sp / 2 / GRAB, h = ground.height(P.pos.x + vx / sp * d, P.pos.z + vz / sp * d, P.pos.y + 0.5, g); if (h > 0.1 || P.pos.y - h < 1) return; const k = Math.max(0, 1 - GRAB * dt / sp); P.vel.x *= k; P.vel.z *= k;
  }

  const A = {
    /** Arayüzün göstereceği anlık ipucu ({ text, icon }) ya da null. */
    hint: null, lines, flight, arcs, back, get level() { return level; }, get parked() { return parked; },
    update(dt) { road.yaw = P.ahead.yaw; road.w = P.ahead.w; P.ahead.w = 0; if (P.mode !== 'crash') { held = true; tapped = false; } back.update(dt); A.hint = hints.update(dt, parked && out.auto ? idle : 0); }, // pedal oyuncudaysa ne yapacağını ilk ders gösterir (game/lessons.js)
    filter(input, dt = 1 / 60) {
      out.steer = input.steer; out.pitch = input.pitch; out.moveY = input.moveY; out.pedal = input.pedal; out.brake = input.brake; out.jump = input.jump; out.press = input.press; out.manual = input.manual; out.nose = input.nose || 0; out.undo = !!input.undo; out.ready = input.ready || null; out.gas = (!!input.pedal || !!input.auto && !!input.manual) && !(input.brake > 0.2); /* yardım ayağı durdursa da oyuncunun niyeti budur; kendi pedallayan bisiklette tek teker disk basılıyken sürer */ out.run = input.run; out.auto = !!input.auto; out.hold = !!(input.hold || input.jump);
      const brief = out.hold && P.airborne && P.landing && P.airTime + P.landing.t < REAL; // basılı tutulan Zıpla uzun uçuşta harekettir; kısa zıplayışta yalnız yükselmek istenmiştir. Hareket düğmesi her uçuşta harekettir
      out.trick = oto.pick(dt, input.trick || (rules.pop && input.jump && !brief && P.airborne && P.airTime > 0.1 ? 'oto' : null), L.push, level === 'pro');
      out.hop = out.leap = out.push = out.pivot = 0; out.rescue = out.loft = out.brace = out.wind = false; cruise = level === 'pro' ? 99 : clamp(P.vmax * CRUISE[0], CRUISE[1], CRUISE[2]);
      if (out.undo) { buffer = owed = 0; saved = false; } // parmak bakışa döndü: bekletilen basış da düşer
      if (P.mode !== 'crash') keys = bits(input); if (P.mode !== 'ride') { was = parked = twice = false; return out; }
      if (P.airborne) { if (basinca) rules.pop = !(elden = out.el = elden && P.charge > 0); if (P.lift.t < 0.2) owed = 0; /* zıplama oldu: ağır telefonda bir sonraki kare zaten havadadır, alacak inişe kalmasın */ buffer = input.jump && !pressed ? 0.15 : buffer - dt; pressed = !!input.jump; saved = false; kept = 0; if (level === 'pro') solo(dt); else airborne(input, dt); if (input.auto && !input.brake) out.pedal = false; } else { grounded(input, dt); curb(dt); }
      if (P.stoppie?.on) { out.steer = clamp(input.steer, -1, 1); out.pivot = 0; } if (out.nose && missions?.pace && missions.pace(P) < 0.1) out.nose = 0; // ön tekerin üstünde yön oyuncunundur; kapıda kalkılmaz
      return out;
    },
    /** Kazada: yeni bir dokunuş hemen, yoksa süre dolunca (kolayda 0,9 sn) true döner. settled: kaza bebeğinin durduğu süre, risen: ne kadar doğrulduğu (0..1): kendiliğinden dönüş ayağa kalkmasını bekler, dokunan beklemez. seen: dağılan bisikletin görülen süresi (sn; ağırlaşan zaman sayılmaz): kolayda kendiliğinden dönüş gösterinin yarısında kesmez. */
    recover(input, settled, risen = 1, seen = 9) {
      const k = bits(input), t = P.crashT; if (k & ~keys) tapped = true; keys = k; if (tapped && t > L.tap) return true;
      if (seen < (L.show || 0)) return false; const up = risen >= 1; if (level !== 'pro') return t > L.up && (up || t > L.up + (risen > 0 ? 1.1 : 0.6));
      const key = input.jump || input.pedal; if (!key) held = false;
      return (key && !held && t > 0.45) || (key && t > 1) || (settled > 0.3 && up && t > 1.2) || t > (up ? 3 : 3.6);
    },
  };
  return A;
}
