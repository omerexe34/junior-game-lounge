import { clamp, damp, rng, sat, wrap } from '../core/math.js';
import { rides, warm } from './rivals-data.js';
import { field } from './rivals-cast.js';

/**
 * Yarıştaki rakipler. Her biri dev/rakip.mjs'in kaydettiği gerçek bir inişi (rivals-data.js) sürer; burada yalnız o inişin hızı, yoldaki yanı ve düşüşü yönetilir. Çizim game/others.js'indir (riders haritası odadaki sürücülerinkiyle aynı biçimdedir).
 *
 * Sıra ile madalya hep aynı şeyi söyler. j. rakibin bir sınırı vardır (LIMIT): birincininki altın, ikincininki gümüş, üçüncününki bronz süresi, dördüncününki ondan sonrası; beşinci hep geçilir. Oyuncunun varacağı süre T kestirilir;
 *   T sınırdan geçse: rakip önde kalır; oyuncunun hemen önündeki farkın yarısı kadar önde, daha öndekiler tam sınırlarında bitirir. T sınırın altındaysa: oyuncunun hemen arkasında, en geç sınırda bitirir (CHASE sn geride).
 * Yani önde gideni yakalamak bir üst madalyayı kazanmaktır; geride kalan ise peşini bırakmaz. Süreleri değiştirmez, kimseyi yavaşlatmaz: madalyayı yalnız oyuncunun saati verir.
 * Kapı cezası da saatten sayılır: ceza yiyen oyuncunun rakibi o kadar hızlanır.
 */
const CHASE = [0.8, 1.3, 2, 3.4, 5.2], AFTER = [1, 1.25, 9]; // CHASE: geçilen rakibin oyuncudan kaç sn sonra bitireceği (45 sn'lik hatta); AFTER: bronzdan sonrakilerin sınırı, sonuncunun yoktur: en yavaş inen de birini geçer, arkasında birini duyar
const GUESS = { kolay: 1.22, normal: 1.25, pro: 1.32 }; // hattı ilk kez inen oyuncunun beklenen süresi, altının katı
const NEAR = 1.3, PULL = 0.05, FAIR = 0.62; // sn: yakın sayılan ara; yakın kalmak için oynanan hız payı; hattın bu kesrinden sonra hız payı yok
const OFF = 2, SEEN = 0.7; // sn
const EASE = { back: 0.3, front: 0.5 }; // erken varacak rakip en çok bu kadar yavaşlar: arkada görülmezken çok, göz önünde az. Oyuncu durunca ya da düşünce herkes geçip gitmesin, sıra bitişte de gözle görülen olsun
const SHARE = 0.5, PREY = 0.58, LEAD = 1.2, RUSH = 0.32, LEAP = 0.55, GO = 4; // hattın bu kesrine dek geçilecek ilk rakip oyuncunun bu kadar sn önündedir; arkada kaldıysa (görülmezken) bu payla yetişir; LEAP, GO: ışıkla başlangıçta ilk saniyelerde önde çıkmak için daha sert basar
const AIR = 0.03, HURRY = 0.14, WIDE = 0.95, LONG = 2.4, SIDE = 2.1; // havada hız oynaması; arkada, görülmeyen yerde havada da biraz çabuk (yoksa zıplayarak inen hiç yetişemez); iki sürücünün yan yana (m) ve art arda (m) en az arası; yana kayma hızı (m/s)
const PATIENCE = 2.2, FALL = 2.7, REST = 14; // sn: duran oyuncunun arkasında bekleme; yerde kalma; iki düşüş arası
const STAGGER = [12, 0, -6, 5, 8.5], LANE = [1.6, -1.6, 1.3, -1.2, 1]; // yuvarlanan başlangıçta oyuncuya göre m (+ önde) ve yan yer (yol genişse; tam önde giden, oyuncunun sırtının arkasında görünmez): en güçlü önden çıkar, yakalanacak odur; sonuncular da önde başlar, ilk saniyelerde geçilir
const GRID = [[1.15, 0.2], [-1.15, 0.2], [2.25, 0], [-2.25, 0], [1.6, -1.9], [-1.6, -1.9], [2.7, -1.9], [-2.7, -1.9], [3.3, 0], [-3.3, 0], [0.8, -3.6], [-0.8, -3.6]]; // durarak başlarken oyuncuya göre yan ve ileri (m); boş olan ilk yerler alınır: önce iki yan, sonra arkada iki yan (tam arkadaki kameranın önünü kapatır)

export function createRivals({ ground, store, bus, count = 5 }) {
  const cast = new Map(), riders = new Map(), field5 = []; let item = null, races = null, phase = '', left = 0, u0 = 0, T = 0, lastFall = -99, clock = 0, seed = 1, from = null; const S = { place: 1, of: 1 };

  function rider(c) {
    if (cast.has(c.id)) return cast.get(c.id); const view = { t: 0.5, x: 0.5, y: 0.5, z: 0.5, vx: 0.5, vy: 0.5, vz: 0.5, yaw: 0.5, pitch: 0.5, lean: 0.5, steer: 0.5, crouch: 0.5, manual: 0.5, k: 0.5, spin: 0.5, air0: false, compF: 0.15, compR: 0.15, speed: 0.5, mode: 'ride', trick: null, air: false, pedal: false, brake: false, stairs: false, skid: false, still: false, fresh: true, hidden: true };
    const q = { c, view, i: 0, ride: null, U: null, t: 0, rate: 1, side: 0, lane: 0, drift: 0, lift: 0, sink: 0, give: 0, leapt: false, down: 0, wait: 0, fell: false, limit: 0, passed: null, time: null, out: false, u: 0, d: 1e9, r: null };
    q.r = { s: c.seat, id: 'rakip:' + c.id, name: c.name, look: 'rakip:' + c.id, wear: c.wear, hidden: false, call: -1, track: { n: 1, view, shown: 0.001 } }; cast.set(c.id, q); return q;
  }

  /* ---- Hattın üstündeki yer: takların arası 1; 0 ilk takın çizgisi, n - 1 bitiş ---- */
  const seg = [], dirs = []; let P = null, n = 0;
  function line(points) { P = points; n = P.length; seg.length = 0; for (let i = 0; i < n - 1; i++) { const dx = P[i + 1].x - P[i].x, dz = P[i + 1].z - P[i].z; seg.push([dx, dz, dx * dx + dz * dz || 1]); } }
  const frac = (i, x, z) => ((x - P[i].x) * seg[i][0] + (z - P[i].z) * seg[i][1]) / seg[i][2];
  /** İnişin her örneğinin hattaki yeri; geri gitmez. */
  function trace(ride) {
    if (ride.U?.of === P) return ride.U; const U = new Float32Array(ride.n); U.of = P; let g = 0, top = -1e9; for (let i = 0; i < ride.n; i++) { const t = ride.start + i / 10; while (g < n - 1 && t >= ride.gate[g + 1]) g++; const v = t < 0 ? Math.min(0, frac(0, ride.x[i], ride.z[i])) : g >= n - 1 ? n - 1 + (t - ride.time) * 0.2 : g + clamp(frac(g, ride.x[i], ride.z[i]), 0, 0.999); U[i] = top = Math.max(top, v); } return ride.U = U;
  }
  /** İniş bu yerden ne zaman geçti (yarış saati, sn). */
  function timeAt(ride, u) { const U = trace(ride); let a = 0, b = ride.n - 1; if (u <= U[0]) return ride.start; if (u >= U[b]) return ride.end; while (b - a > 1) { const m = a + b >> 1; if (U[m] <= u) a = m; else b = m; } return ride.start + (a + (u - U[a]) / (U[b] - U[a] || 1)) / 10; }
  const place01 = (ride, t) => { const U = trace(ride), q = clamp((t - ride.start) * 10, 0, ride.n - 1.001), i = Math.floor(q); return U[i] + (U[i + 1] - U[i]) * (q - i); };

  /** Rakibin bitirmesi gereken süre. */
  function target(q) {
    if (T < q.limit) return Math.min(q.limit, T + CHASE[q.i] * clamp(T / 45, 0.6, 1.6)); return nextUp(q) ? Math.min(q.limit + (T - q.limit) * SHARE, Math.max(q.limit, T - 1.5)) : q.limit; // hemen öndeki gözden kaybolmaz: farkın yarısı kadar önde biter. Oyuncu hızlandıkça o da sınırına iner, fark her denemede gerçekten kapanır
  }
  /** Oyuncunun hemen önünde bitirecek olan mı? */
  const nextUp = q => T >= q.limit && !field5.some(o => o.limit > q.limit && T >= o.limit);
  /** want sürede bitirmeye en yakın iniş; biçimi rakibinkine uyan yeğlenir, kapılmış olan geri bırakılır. u: oradan sonrasına bakılır. */
  function pick(q, want, u = null) {
    let best = null, cost = 1e9; races.forEach((r, i) => { const w = u === null ? r.time : r.time - timeAt(r, u), style = (r.air ||= airs(r)) > 0.24 ? 'air' : 'clean', c = Math.abs(Math.log(w / Math.max(0.5, want))) + (style === 'air' === (q.c.like === 'air') ? 0 : 0.05) + (field5.some(o => o !== q && o.ride === r) ? 0.07 : 0); if (c < cost) { cost = c; best = r; } }); return best;
  }
  const airs = r => { let k = 0; for (const f of r.flags) k += f & 1; return k / r.n; };

  /** Yarış alındı. how: 'fly' yuvarlanarak, 'grid' durarak, sayı: sayfa yenilendi, yarış o saniyede sürüyor. */
  function begin(it, how, p) {
    end(); races = store.data.settings.rivals === false ? null : rides().of[it.id]; if (!races?.length || S.busy?.()) return false;
    item = it; line(it.src.points); const times = it.src.times, best = store.data.best[it.id]; const guess = times.gold * (GUESS[store.data.settings.assist] || GUESS.pro); T = Math.min(best ?? guess, guess * 1.3); /* yolunu şaşırdığı bir inişin süresi rakipleri baştan uyutmasın */ seed++; const R = rng(seed * 97 + 13); clock = 0; lastFall = -99; from = null; field5.length = 0;
    field(it.id, count).forEach((c, i) => { const q = rider(c); Object.assign(q, { i, limit: i < 3 ? [times.gold, times.silver, times.bronze][i] : times.bronze * AFTER[i - 2], fell: false, down: 0, wait: 0, time: null, out: false, go: 0, rate: 1, lift: 0, drift: 0, passed: new Float32Array(n).fill(-1), ride: null, side: 0 }); field5.push(q); });
    // Sınırlar birbirine değmesin: en üst düzeyde altın, gümüş ve bronz yakın olabilir
    for (const q of field5) { q.ride = pick(q, q.i ? target(q) * (q.i > 2 ? 0.94 : 1) : q.limit); /* en güçlü kendi hızıyla çıkar: oyuncu tahminden iyiyse de önünde biri olsun */ q.lane = LANE[q.i] * R.range(0.85, 1.1); q.view.hidden = true; q.r.track.shown = 0.001; }
    if (typeof how === 'number') { phase = 'run'; const ref = pick({ i: 0, c: { like: '' } }, T), u = place01(ref, how / T * ref.time); for (const q of field5) { q.t = timeAt(q.ride, u) + STAGGER[q.i] / 7; q.side = q.lane; show(q); } }
    else if (how === 'grid') { phase = 'grid'; grid(p); } else { phase = 'fly'; const len = Math.sqrt(seg[0][2]); for (const q of field5) { const m = STAGGER[q.i] * R.range(0.9, 1.1); q.t = m < 0 ? q.ride.start + m / 7 : timeAt(q.ride, trace(q.ride)[0] + m / len); /* uzaklıkla: süreyle dizilse yavaş inenler en güçlünün önünü kapatırdı */ q.side = q.lane; } field5[0].go = GO; /* yakalanacak olan, oyuncu çizgiyi geçerken basar: dar pistte arkada kalırsa bir daha geçemez */ }
    S.of = field5.length + 1; S.place = 1; return true;
  }
  function show(q) { q.view.fresh = true; q.view.hidden = false; q.r.track.shown = 0.001; }

  /** Çizginin gerisinde yan yana: oyuncunun iki yanı, sığmayan bir sıra öne ya da arkaya. */
  function grid(p) {
    const G = P[0], s = Math.sin(G.yaw), c = Math.cos(G.yaw), hit = {}, taken = [[p.pos.x, p.pos.z]], y0 = p.pos.y, slots = GRID.map(([a, f]) => ({ a, x: p.pos.x + c * a + s * f, z: p.pos.z - s * a + c * f })), line0 = (x, z) => (x - G.x) * s + (z - G.z) * c;
    for (const q of field5) {
      let at = null; for (const o of slots) { if (o.used || line0(o.x, o.z) > -0.3 || taken.some(([x, z]) => Math.hypot(x - o.x, z - o.z) < 1)) continue; const y = ground.height(o.x, o.z, y0 + 0.8); if (Math.abs(y - y0) > 0.9) continue; ground.collide(o.x, o.z, 0.35, y + 0.4, y + 1.5, hit); if (hit.hit) continue; at = o; o.used = true; o.y = y; break; }
      const v = q.view; if (!at) { q.out = true; continue; } taken.push([at.x, at.z]); q.t = timeOn(q.ride, at); q.ride.at(q.t, v, 0); q.side = (at.x - v.x) * c - (at.z - v.z) * s; q.lane = Math.abs(q.lane) * Math.sign(at.a); /* kendi yanından çıkar, oyuncunun önünden karşıya geçmez */ v.x = at.x; v.z = at.z; v.y = at.y; v.yaw = G.yaw; idle(v); q.go = GO + 0.12 * q.i; q.stand = { x: at.x, z: at.z, k: 1, wait: 0.12 + 0.08 * q.i }; /* yeşili görüp basana dek geçen süre: güçlü olan çabuk */ show(q);
    }
  }
  /** Kaydın bu noktaya en yakın geçtiği an. */
  function timeOn(r, o) { let b = 0, d = 1e9; for (let i = 0; i < r.n && r.start + i / 10 < 0.4; i++) { const e = Math.hypot(r.x[i] - o.x, r.z[i] - o.z); if (e < d) { d = e; b = i; } } return r.start + b / 10; }
  const idle = v => { v.vx = v.vy = v.vz = v.speed = 0; v.lean = v.steer = v.crouch = v.manual = 0; v.trick = null; v.k = v.spin = 0; v.air = v.pedal = v.brake = v.skid = false; };

  /** Yarış bitti (time: oyuncunun süresi) ya da bırakıldı (null): kalanlar bir süre daha iner, sonra kaybolur. Bitişte sıralama döner. */
  function end(time = null) {
    if (!phase || phase === 'after') return null; if (phase === 'grid' || time === null) { for (const q of field5) q.out = true; phase = 'after'; left = 1.5; return null; }
    const list = field5.map(q => { let t = q.time ?? time + Math.max(0.1 + 0.2 * q.i, (q.ride.time - q.t) / clamp(q.rate, 0.9, 1.15)); if (time > q.limit) t = Math.min(t, time - 0.01); else if (!(q.time !== null && q.time < time - SEEN)) t = Math.max(t, time + 0.05 + 0.07 * q.i); /* kıl payı madalyaya uyar; oyuncu çizginin önünde durduysa geçip gidenler gözüyle gördüğü gibi yazılır */ return { id: q.c.id, name: q.c.name, no: q.c.no, bike: q.c.wear.bike, time: t, you: false }; }); list.push({ id: '', name: '', no: 0, bike: '', time, you: true });
    list.sort((a, b) => a.time - b.time || (a.you ? -1 : 1)); phase = 'after'; left = 9; S.place = list.findIndex(o => o.you) + 1; return list;
  }

  /* ---- Bir kare ---- */
  /** r: raceRun'ın kendisi: phase, time (cezalarla), gate (beklenen kapı). */
  function update(dt, p, run) {
    if (!phase || !(dt > 0)) return; clock += dt; const pos = p.pos, sum = run?.time ?? 0;
    if (phase === 'after') { if ((left -= dt) <= 0) return off(); for (const q of field5) move(q, dt, p, q.out ? 0.9 : 1, sum); return; }
    if (phase === 'grid') { if (run.phase === 'run') phase = 'run'; else { for (const q of field5) near(q, pos); return; } }
    if (phase === 'fly' && run.phase === 'run') phase = 'run'; const racing = phase === 'run', i = racing ? Math.min(n - 1, run.gate) : 0, u = racing ? Math.max(u0, i - 1 + clamp(frac(i - 1, pos.x, pos.z), 0, 0.999)) : 0; if (!racing) u0 = 0; else u0 = Math.max(u0 > i ? 0 : u0, u);
    if (racing) foresee(dt, u, sum); let ahead = 0;
    for (const q of field5) { let rate = 1; if (racing && q.time === null) rate = plan(q, u, sum, pos); move(q, dt, p, rate, sum); if (q.u > u && !(q.out && q.time === null)) ahead++; }
    S.u = u; S.T = T; if (racing) S.place = ahead + 1;
  }
  /** Oyuncunun varacağı süre: şimdiye dek, benzer bir inişe göre ne kadar hızlı ya da yavaş geldiğinden. İlk OFF sn sayılmaz: durarak başlayanın kalkışı, yuvarlanarak gelen kayda göre onu iki kat yavaş gösterirdi. */
  function foresee(dt, u, sum) {
    if (sum < OFF || !from) from = { u, sum }; const ref = S.ref && Math.abs(S.ref.time / T - 1) < 0.2 && races.includes(S.ref) ? S.ref : S.ref = races.reduce((a, b) => (Math.abs(b.time - T) < Math.abs(a.time - T) ? b : a)), rest = ref.time - timeAt(ref, u), t = Math.max(0.01, timeAt(ref, u) - timeAt(ref, from.u)), w = sat(t / ref.time * 3), m = clamp((1 - w) * T / ref.time + w * (sum - from.sum) / t, 0.6, 2.6);
    T = damp(T, Math.max(sum + 0.05, sum + rest * m), 1.5, dt);
  }
  /** Bu karede kayıt ne hızla oynasın: 1 kendi hızı. */
  function plan(q, u, sum, pos) {
    const rem = q.ride.time - q.t, behind = q.u < u, lose = T < q.limit && u > (n - 1) * PREY, want = target(q) + (lose && !behind ? 0.5 : 0), due = Math.max(0.25, want - sum), unseen = q.d > 75 || behind && q.d > 26, late = u / (n - 1) > FAIR; let need = rem / due;
    if (unseen && !q.view.air && q.t > 2 && (need > 1.22 || need < 0.82)) { const r = pick(q, due, q.u); if (r !== q.ride) { q.t = timeAt(r, q.u); q.ride = r; need = (r.time - q.t) / due; q.leapt = true; } }
    else if (!q.view.air && !q.view.trick && q.t > 1 && !late0(u) && (q.hold = (q.hold || 0) - 1) <= 0 && (need > 1.16 || need < 0.86)) { q.hold = 20; const r = pick(q, due, q.u); if (r !== q.ride && cross(q, r)) need = (r.time - q.t) / due; }
    // Yakın kavga: aranın büyümesine küçük bir payla karşı koyar; hattın son bölümünde bu da yoktur
    const gap = timeAt(q.ride, u) - q.t, early = u < (n - 1) * 0.18, lead = LEAD * clamp(T / 45, 0.6, 1), prey = u < (n - 1) * PREY && (nextUp(q) ? gap > -lead : T < q.limit && !field5.some(o => o.i < q.i && T < o.limit)); let r = need;
    if (prey) r += clamp((gap + lead) * (q.go > 0 ? 0.6 : 0.2), -PULL, q.go > 0 ? LEAP : behind ? (u < (n - 1) * 0.35 ? RUSH * 1.5 : RUSH) : early ? RUSH : 0.08); // önde bitirecek olan ile geçilecek ilk rakip önce az ileride gider: yakalanacak biri hep vardır
    else if (!late && Math.abs(gap) > NEAR) r += PULL * Math.sign(gap);
    if (q.c.falls && !q.fell && !late && !behind && need < 0.8 && q.d < 40 && q.d > 5 && clock - lastFall > REST && sum > 6 && !q.view.air && !q.view.trick && Math.hypot(q.view.vx, q.view.vz) > 3.5) { q.fell = true; q.down = FALL; lastFall = clock; q.view.mode = 'crash'; bus.emit('rival', { type: 'fall', id: q.c.id, pos: q.view }); }
    q.lose = lose; return clamp(r, behind || unseen || lose ? EASE.back : EASE.front, q.go > 0 || unseen ? 1.6 : prey && behind ? (u < (n - 1) * 0.35 ? 1.48 : 1.34) : behind || early ? 1.24 : 1.13);
  }
  const late0 = u => u / (n - 1) > 0.9, alt = {};
  /** Göz önünde başka bir inişe geçer: yalnız iki tekeri yerdeyken, iki iniş orada yan yana ve aynı yöne giderken. Yan fark olduğu gibi kalır, sonra yavaşça kapanır; hız da sürer. */
  function cross(q, r) {
    const v = q.view, t = timeAt(r, q.u); r.at(t, alt, 1); if (alt.air || Math.abs(wrap(alt.yaw - v.yaw)) > 0.4 || Math.abs(alt.y - v.y) > 0.35) return false;
    const c = Math.cos(alt.yaw), s = Math.sin(alt.yaw), dx = v.x - alt.x, dz = v.z - alt.z, e = dx * c - dz * s, f = dx * s + dz * c; if (Math.abs(f) > 1.2 || e > open(r, 'right', t) || -e > open(r, 'left', t)) return false;
    const sp = Math.hypot(v.vx, v.vz), to = Math.hypot(alt.vx, alt.vz), t1 = t + f / Math.max(2, to); r.at(t1, alt, 1); if (alt.air || Math.abs((v.x - alt.x) * s + (v.z - alt.z) * c) > 0.12) return false; /* yavaş yerde ileri geri fark kapanmaz, sıçrardı */ q.t = t1; q.ride = r; q.side = e; q.rate = clamp(sp / Math.max(1, to), 0.5, 1.6); return true;
  }
  const near = (q, pos) => { const v = q.view; q.d = Math.hypot(v.x - pos.x, v.y - pos.y, v.z - pos.z); q.r.track.shown = Math.min(1, q.r.track.shown + 0.08); };

  function move(q, dt, p, want, sum) {
    const v = q.view, ride = q.ride, tr = q.r.track; if (!ride) return; if (q.out) { tr.shown = Math.max(0, tr.shown - dt * 2.5); if (!tr.shown) { v.hidden = true; return; } } else if (v.hidden) { if (q.t < ride.start) { q.t += dt; return; } show(q); } else { v.fresh = !!q.leapt; q.leapt = false; tr.shown = Math.min(1, tr.shown + dt * 4); }
    if (q.down > 0) { q.down -= dt; q.d = Math.hypot(v.x - p.pos.x, v.y - p.pos.y, v.z - p.pos.z); if (q.down < 0.25) tr.shown = Math.max(0.02, q.down * 4); if (q.down > 0) return; v.mode = 'ride'; v.fresh = true; tr.shown = 0.02; q.rate = 0.1; }
    // Yol: önündekine çarpmaz, arkasındakine yer açar. x: yanında (sağ +), f: ilerisinde kalan öteki
    const s = Math.sin(v.yaw), c = Math.cos(v.yaw), sp = Math.hypot(v.vx, v.vz), own = sp / Math.max(0.3, q.rate); q.give -= dt; let cap = 9, floor = 0, push = 0, lane = q.lane; const roomR = open(ride, 'right', q.t), roomL = open(ride, 'left', q.t);
    const meet = (x, y, z, vx, vz, me, yields) => {
      const dx = x - v.x, dz = z - v.z, f = dx * s + dz * c, e = dx * c - dz * s, dy = y - v.y; if (f > 11 || f < -7 || Math.abs(e) > 2.4 || Math.abs(dy) > 2.2) return; const theirs = vx * s + vz * c, close = f > 0 ? sp - theirs : theirs - sp; if (Math.abs(f) > LONG + 0.4 && close < 0.3) return;
      const now = q.side, at = now + e, goR = roomR - at, goL = at + roomL, way = Math.abs(e) > 0.35 ? -Math.sign(e) : goR >= goL ? 1 : -1, free = way > 0 ? goR : goL, k = free >= WIDE - 0.1 ? way : (way > 0 ? goL : goR) >= WIDE - 0.1 && Math.abs(f) > 1.6 ? -way : 0, short = WIDE + 0.1 - Math.abs(e);
      if (short > 0) { if (k) { const to = at + k * (WIDE + 0.15); lane = to; push = Math.max(push, Math.abs(f) < LONG + 1.5 ? 1 + short : 0.6); } else if (Math.abs(f) < LONG) push = Math.max(push, 0.4);
        if (yields && f > 0 && f < LONG + 3 && short > 0.12) { if (me && Math.abs(theirs) < 0.8) q.wait += dt; else q.wait = Math.max(0, q.wait - dt); if (q.wait < PATIENCE || !me) cap = Math.min(cap, me && f < 1.2 && Math.abs(theirs) < 1 ? -0.25 : Math.max(0, theirs + (f - LONG) * 1.6) / Math.max(1, own)); } // önünde birden duranın içinde kalmaz, geri çekilir
       
        const run = (theirs + (LONG + f) * 1.1) / Math.max(1, own); if (me && !k && short > 0.3 && theirs > 4 && f <= 0 && f > -1.6 && run > 1.3) q.give = 0.9; // iki yan da dar, kaçamıyor: üstünden geçilmesin, arkaya düşer
        if (me && q.give > 0 && theirs > 3) { cap = Math.min(cap, theirs * 0.62 / Math.max(1, own)); return; }
        if (f <= 0 && f > -LONG && me && theirs > sp - 0.2) floor = Math.max(floor, Math.min(1.35, run)); }
    };
    meet(p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.z, true, true); const alone = phase === 'run' && q.u < S.u && q.d > 10; // arkada, görülmeyen yerde birbirlerini az beklerler: dar yolda dizilip kopmasınlar
    for (const o of field5) if (o !== q && !o.view.hidden && !o.out && o.down <= 0) meet(o.view.x, o.view.y, o.view.z, o.view.vx, o.view.vz, false, o.u > q.u); // iki rakipten yalnız gerideki bekler: köşede ikisi de ötekini önünde görüp durmasın
    if (alone) cap = Math.max(cap, 0.8); if (q.go > 0 && phase === 'run') { q.go -= dt; if (S.u < 1) cap = Math.max(cap, 0.9); } // kalkışta herkes kendi yerinden çıkar, birbirini beklemez
    let goal = clamp(want, 0, 2); if (v.air) goal = clamp(goal, q.lose ? 0.86 : 1 - AIR, 1 + (phase === 'run' && (q.u < S.u - 0.05 || q.go > 0) ? HURRY : AIR)); else { if (floor > goal) goal = floor; if (cap < goal) goal = cap; } const slow = goal < q.rate && cap < 1 ? 9 : 2.6; q.rate = damp(q.rate, goal, v.air ? 9 : slow, dt); if (v.air) q.rate = Math.max(0.85, q.rate);
    if (q.stand) { if (phase === 'run' && (q.stand.wait -= dt) > 0) return; q.stand.k = Math.max(0, q.stand.k - dt * (1.15 - 0.14 * q.i)); q.rate = Math.min(Math.max(1, goal), cap, (goal > 1.1 ? 1.4 : 1.06) - q.stand.k, (2 + 7 * (1 - q.stand.k)) / Math.max(2, own)); /* bacakla kalkılır: bir saniyede 9 m/s'den hızlı değil */ if (!q.stand.k && !v.air0) q.stand = null; }
    const yOld = v.y; q.t += q.rate * dt; ride.at(q.t, v, q.rate); if (q.stand) v.air0 = v.air; const was = q.u; q.u = place01(ride, q.t);
    // Yan yer: kaydın çizgisinden sağa; havada değişmez, daralan yerde yolun içine çekilir
    const lim = q.stand ? q.side : clamp(lane, -roomL, roomR), most = SIDE * (0.45 + push) * dt; q.drift = v.air ? 0 : damp(q.drift, clamp((lim - q.side) / dt, -most / dt, most / dt), 9, dt); if (!v.air && !q.stand) { q.side += q.drift * dt; const over = q.side - clamp(q.side, -roomL, roomR); q.side -= clamp(over, -4 * dt, 4 * dt); }
    const a = v.yaw, cy = Math.cos(a), sy = Math.sin(a), y0 = v.y; v.x += cy * q.side; v.z -= sy * q.side; v.vx += cy * q.drift; v.vz -= sy * q.drift; v.yaw = wrap(a + Math.atan2(q.drift, Math.max(4, sp)) * 0.7); v.lean += q.drift * 0.05; v.speed = v.vx * Math.sin(v.yaw) + v.vz * Math.cos(v.yaw);
    if (v.air) { q.lift = damp(q.lift, 0, 3, dt); v.y += q.lift; } else { const h = ground.height(v.x, v.z, y0 + 0.5); const to = Math.abs(h - y0) < 0.8 ? h - y0 : 0, by = to - q.lift; if (by < -0.2 || q.sink > 0 && by < 0) { q.sink += 13 * dt; q.lift = Math.max(to, q.lift - q.sink * dt); } else { q.sink = 0; q.lift += Math.min(by, 0.2); } v.y = y0 + q.lift; } // yana kayarken dudaktan inen düşer, aşağı ışınlanmaz
    if (q.stand) { const k = q.stand.k * q.stand.k; v.x += (q.stand.x - v.x) * k; v.z += (q.stand.z - v.z) * k; const h = ground.height(v.x, v.z, Math.max(v.y, yOld) + 0.5); if (yOld - h > 0.25 || q.sink > 0 && yOld > h) { q.sink += 13 * dt; v.y = Math.max(h, yOld - q.sink * dt); } else { q.sink = 0; v.y = h; } q.lift = clamp(v.y - y0, -0.8, 0.8); v.air = false; v.trick = null; v.k = 0; /* kayıt bu yeri hızla geçti, dudaktan uçmuş olabilir */ v.yaw = wrap(v.yaw + wrap(P[0].yaw - v.yaw) * k); v.lean *= 1 - k; v.pedal = true; }
    v.compF = v.compR = v.air ? 0.02 : 0.2 + 0.25 * v.crouch; v.still = sp < 0.2; q.d = Math.hypot(v.x - p.pos.x, v.y - p.pos.y, v.z - p.pos.z);
    if (phase === 'run') { const g = Math.min(n - 1, Math.floor(q.u)); for (let k = g; k > 0 && q.passed[k] < 0; k--) q.passed[k] = sum; } if (q.time === null && q.t >= ride.time) q.time = phase === 'run' ? sum : null; if (q.t >= ride.end - 0.05) { if (!q.out) bus.emit('rival', { type: 'gone', id: q.c.id, pos: v }); q.out = true; }
  }
  /** O yanda şimdi ve yarım saniye sonra ne kadar yer var. */
  const open = (r, side, t) => Math.min(room(r[side], r, t), room(r[side], r, t + 0.45));
  function room(col, ride, t) { const x = clamp((t - ride.start) * 10, 0, ride.n - 1.001), i = Math.floor(x); return Math.min(col[i], col[i + 1]) }
  function off() { phase = ''; item = null; for (const q of field5) { q.view.hidden = true; q.r.track.shown = 0.001; } field5.length = 0; }

  /** k. kapıda önde gidene (yoksa arkadakine) ara: { name, s: + geride, - önde } ya da null. */
  function gap(k, time) {
    if (phase !== 'run') return null; let a = null, b = null; for (const q of field5) { const t = q.passed[k]; if (t >= 0) { if (!a || t > a.passed[k]) a = q; } else if (!q.out && (!b || q.u > b.u)) b = q; } if (a) return { name: a.c.name, s: Math.max(0.01, time - a.passed[k]) }; return b && q0(b, k);
  }
  const q0 = (q, k) => ({ name: q.c.name, s: -Math.max(0.01, (timeAt(q.ride, k) - q.t) / clamp(q.rate, 0.7, 1.2)) });
  return Object.defineProperties(S, Object.getOwnPropertyDescriptors({ /* others.js'in kaynağı */ room: true, solo: true, riders, begin, update, end, gap, field: field5, timeAt, /** Yarış sürüyor mu (sıra yazılır). */ get racing() { return phase === 'run'; }, get phase() { return phase; }, get on() { return !!phase; }, /** Rakip çıkacak mı: ayar açık, hattın kaydı var. */ ready: () => store.data.settings.rivals !== false && riders.size > 0, /** Hepsini önceden tanıt: modelleri yarıştan önce, boş zamanda kurulsun. */ warm() { warm(); for (const c of field('', count)) { const q = rider(c); riders.set(q.r.s, q.r); } } }));
}
