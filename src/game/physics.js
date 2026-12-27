import { Vector3, Quaternion, Euler, Matrix4 } from 'three';
import { clamp, lerp, sat, smooth, damp, dampAngle, wrap, TAU } from '../core/math.js';
import { BOUNDS } from '../world/layout.js';
import { frontTravel } from '../data/catalog.js';
import { PART, createHurt } from './kirik-derece.js';
import { gain } from '../data/skills.js';
import { accent, clearBeats, countBeats } from './stair-beat.js';
import { mark } from '../i18n/index.js';
import { grabOf, needOf, shapeOf, spins, turnOf } from './trick-time.js';
import { SIDES, TURN } from '../models/whip-shape.js';
import { BALANCE, createWheelie, nimble } from './wheelie.js';
import { wetGrip } from './weather.js';
import { MIN_SPEED, createStoppie } from './stoppie.js';

/**
 * Bisiklet fiziği. Gövde konumu (pos) araç çerçevesinin orijinidir: süspansiyon boştayken tekerlerin yere
 * değdiği noktaların ortası. Yerde yay-sönüm ile yüzeyi izler, havada kütle merkezi çevresinde döner.
 * pitch + burun yukarı, lean + sola yatış, yaw + sola dönüş.
 */
export const G = 12;
const COM = 0.92, STEP = 0.28, DEG = Math.PI / 180, LIE = 1.25, CLIMB = 7, STEEP = -0.2; // LIE: devrilmiş bisikletin yatıklığı; CLIMB: damın kenarına takılan bisikletin yukarı çıkma hızı (m/s)
const POP = 0.15; // sn: tekerler yerden bu kadar önce kesildiyse ya da bu kadar sonra değecekse Zıpla yine geçerlidir
const FULL = 0.86, HELD = 0.1; // havada tur isteyen çubuk: bu kadar itilmiş, bu kadar tutulmuş (sn)
const TAPPED = 0.76, LONG = [0.03, 0.1]; // kısa dokunuşun kalkış hızı (tam boyun payı; boyu yarısı eder), basışın tam boya vardığı süre (sn). Karar tekerler yerdeyken verilir: havada kaldıran bir şey yoktur, uçuş hep yer çekiminindir
const GATHER = 0.19, SPARE = 0.05; // sn: yarım kalan hareketin yerde toplanma süresi; havada el ve ayak yerine vardıktan sonra inişe kalan pay
const PRE = 0.045, HEAVE = 0.09, NOSE = 0.42; // zıplayış: PRE sn çömelir (yaylar kurulur), ön teker kalkar, arka teker HEAVE sn daha yerde iter (en çok NOSE rad şahlanır), sonra o da ayrılır
/**
 * Elden zıplanan kenar (Maçka; input.el, input.edge): yardım uçuşa karışmaz, boyu basış belirler. KISA: anlık dokunuşun kalkış hızı payı, basış doldukça yumuşak bir eğriyle tam boya çıkar (yarım basış yarı boy); kenara varmadan (0,12-0,4 sn önce) zıplayan olağan boyunu kullanır.
 * GEC: ön teker kenarı geçtikten sonra bırakılan zıplayış ilk sayıya dek kenardan, ikincisinde artık basamaktan kalkar; arası yumuşak azalır (sn). SEK: dolu basışı merdivende bırakanın düşey hızı en az bu kadardır (m/s): transfer değil ama gözle görülür bir sekiş.
 */
const KISA = 0.1, GEC = [0.1, 0.28], SEK = 0;
/** Bisikletin yaklaşık ağırlığı (kg): süspansiyon yolu, çift taç ve teker boyu ağırlaştırır. */
export const weightOf = g => 11.2 + 14 * (g.travelF + (g.travelR || 0)) + (g.fork === 'dual' ? 1 : 0) + (g.wheelR - 0.31) * 14;
/** Düz yolda tam basılan zıplayışın boyu (m): ilk bisiklette 0,35, en iyisinde 0,73; ağır ve uzun yaylı bisiklet zor kalkar. Sürücünün ustalığı (0..5) her bisiklete aynı boyu ekler (basamakta 4 cm), tavan TOP_HOP'tur. Düzey (kolay, normal, pro) değiştirmez. */
const TOP_HOP = 0.9; // m
export const hopHeight = (st, g, skill = 0) => Math.min(lerp(0.37, 0.8, sat((st.jump - 42) / 50)) * (1 - 0.012 * Math.max(0, weightOf(g) - 13.5)) + gain('hop', skill), TOP_HOP);
/** Kalkış hızı v (m/s) olan boya, arka teker yerdeyken iterek varan bacakların vermesi gereken hız: itiş sürerken gövde zaten yükselir. */
const heaved = v => { const a = G * HEAVE / 2; return Math.sqrt(a * a + v * v) - a; };
// [tutunma çarpanı, yuvarlanma direnci m/s²]
/**
 * Yardım düzeyinin fizikteki karşılığı; assist.js oyuncunun ayarına göre P.rules'a yazar. Varsayılan, yardımsız ('pro') kurallardır.
 * wall: kaza yaptıran çarpma hızı (m/s), slide: çarpma duvar boyunca kayışa döner, fall: sert iniş toleransı çarpanı,
 * open: yarım kalan hareketin kaza sınırı, tip/side: inişteki yunuslama/yön hatasının kaza sınırı (derece), keep: kazada komboda kalan pay, life: kombonun ömrü (sn),
 * pop: Zıpla basılınca çömelip zıplar, basılı tutan daha yükseğe (yoksa basılı tutup kurulur, bırakınca zıplar); oyuncunun kumandasına göre assist.js yazar,
 * low: kurmalı zıplamada kısa dokunuşun en az kurulmuş sayıldığı pay, lift: zıplama hızı çarpanı, skill: sürücünün ustalıkları 0..5 (data/skills.js; yoksa 0), snap: hava süresi azsa hareket en çok bu kadar hızlanıp yine tamamlanır,
 * legs: merdiven yukarı bacak yorulur, 10-15 basamak sonra durur (kolayda 0: oklar yukarı da merdivenden götürür),
 * late: basılı tutulan zıplama merdivenin düz (rampasız) kenarını ön teker bu kadar (sn) geçince bırakılırsa kenarın kendisinden kalkılmış sayılır (gövde kenardan en çok 0,1 sn ötededir),
 * teker: tek tekerin yardım düzeyi (wheelie.js LEVELS), skill: öğrenilmiş beceriler, her biri 0..5 (data/skills.js; beceri.js yazar, yoksa hepsi 0),
 * rise: düşenin yerden kalkışı [en erken sn, bundan hızlı kayıyorsa bekler (m/s), süresi sn] (models/rider-getup.js; dokunan beklemez),
 * cling: merdivende tekerleri basamağa bastıran en büyük ivme (m/s²). Üst kenardan v hızıyla dönmek kabaca 0,41·v² - 10 ister: 95 her hızda, 45 11 m/s'ye, 24 9 m/s'ye dek yeter.
 */
export const RULES = {
  pro: { wall: 6.9, slide: 0, fall: 1, open: 0.55, tip: 62, side: 58, keep: 0, life: 2.6, pop: false, low: 0, lift: 1, snap: 1, cling: 24, lip: 0.34, late: 0.115, legs: 1, rise: [1.2, 1.2, 0.85], teker: 'pro' },
  normal: { wall: 9.5, slide: 0.6, fall: 1.25, open: 0.75, tip: 75, side: 70, keep: 0.25, life: 2.9, pop: false, low: 0.15, lift: 1, snap: 1.4, cling: 45, lip: 0.5, late: 0.15, legs: 1, rise: [1, 2, 0.75], teker: 'normal' },
  kolay: { wall: 14, slide: 1, fall: 1.6, open: 9, tip: 105, side: 180, keep: 0.6, life: 3.4, pop: false, low: 0.45, lift: 1, snap: 2.2, cling: 95, lip: 0.65, late: 0.15, legs: 0, rise: [0.6, 3.6, 0.6, 0.25], teker: 'kolay' },
};
/** Zemin: tutunma, yuvarlanma direnci (m/s²), pürüzün hızla (karesiyle) büyüyen kaybı. Düz taş hızı bırakmaz, köklü toprak yer. brick: Maçka'nın aşınmış, aralı tuğlası; 10 m/s'nin üstünü geri alır, yokuşu her bisiklete aynı hızı verir (macka-plan.js). */
const SURF = { asphalt: [1, 0.22, 0], cobble: [0.9, 0.42, 0.0006], stone: [0.92, 0.35, 0.0003], concrete: [1, 0.25, 0], brick: [0.92, 0.35, 0.0035], tile: [0.78, 0.5, 0], wood: [0.9, 0.3, 0.0003], metal: [0.72, 0.25, 0], dirt: [0.8, 0.5, 0.003], trail: [0.92, 0.36, 0.0038], grass: [0.68, 0.85, 0.004], gravel: [0.58, 0.8, 0.005], sand: [0.5, 1.6, 0.008], rock: [0.82, 0.5, 0.004] };

/** Arka lastiğin virajın sınırında ne kadar kaydığı (0..1): taş ve asfalt tutar, gevşek zemin salar. */
const SLIDE = { dirt: 0.8, trail: 0.6, gravel: 1, sand: 0.9, grass: 0.7, rock: 0.3, metal: 0.4, tile: 0.3, wood: 0.12, cobble: 0.1 };
/** Islakta her zemin biraz salar; pay düzeyden gelir. */
const WET_SLIDE = { kolay: 0.4, normal: 0.55, pro: 0.7 };

/** wet(): yerin ıslaklığı 0..1 (game/weather.js). */
export function createPhysics({ ground, bus, stats, geo, obstacles = null, wet = null }) {
  const P = {
    mode: 'ride', pos: new Vector3(), vel: new Vector3(), quat: new Quaternion(), yaw: 0, pitch: 0, lean: 0, speed: 0,
    grounded: true, airTime: 0, height: 0, mat: 'asphalt', wet: 0, onStairs: false, overStairs: false, brake: 0, pedaling: false, steer: 0, crouch: 0, charge: 0,
    trick: null, spin: 0, flip: 0, compF: 0.25, compR: 0.25, wheelF: 0, wheelR: 0, crank: 0, deft: 0.4, able: 1, left: 9, barspin: 0, whip: 0, table: 0, swing: 0, flat: 0, poise: 0, // deft: bisikletin havası 0..1, able: sürücünün hareket ustalığı (1..1,35 kat hız), left: havadayken tekerlerin değmesine kalan süre (sn); whip tailwhip'in açısıdır; swing whip'te arkanın savruluşu (rad, + sola; models/whip-shape.js), flat inişten sonra yatışın söndüğü pay, poise dudakta kuruluş (-1..1)
    skid: 0, manual: 0, impact: 0, landing: null, crashT: 0, fling: new Vector3(), ahead: { yaw: 0, w: 0 }, from: new Vector3(), fromYaw: 0, takeoffVel: new Vector3(), walk: { speed: 0, run: false, turn: 0, grounded: true, vy: 0 },
    bikePos: new Vector3(), bikeYaw: 0, bikePitch: 0, stopT: 0, turn: 0, slip: 0, wobble: 0, rub: 0, airborne: false, stuck: false,
    slam: { n: 0, v: 0, f: 0.5, air: false }, // yere çarpış: n sayaç, v yüzeye dik hız (m/s), f ön tekerin payı (0 yalnız arka, 1 yalnız ön), air: uçuştan indi (yoksa merdivenin dibi). Görünen ağırlık (wheels.js, rider-pose.js) buradan gelir
    lift: { t: 9, k: 0, own: false }, // zıplayış: basıldığından beri geçen süre (sn), gücü 0..1, oyuncunun kendi basışı mı (yardımın zıplattığı değil)
    squat: 0, pop: 2.9, aim: { on: false, yaw: 0, g: 1, nx: 0, ny: 1, nz: 0 }, // squat: zıplayıştan önceki çömelişin kalan süresi (sn), pop: tam boy zıplayışın kalkış hızı (m/s), aim: merdivene oturan uçuş (assist-fly.js): bisikletin döneceği yön, inilecek kolun dikmesi (n), düşüşün kaç kat hızlandığı (g)
    turnMax: 2.9, hold: 9.5, strike: 0.7, hard: 9, vmax: 8, stop: 5, // hold: lastiğin virajda tuttuğu en büyük yanal ivme (m/s²); o anki en yüksek dönüş hızı (rad/s), kaza yaptıran iniş hızı, düz yol hızı (m/s), tam frenle yavaşlama (m/s²; yokuş aşağı ve kumda azalır)
    stair: { k: 0, n: 0, drop: 0, step: 0, rate: 0, t: 0, on: false, every: 0, next: -1, last: -1, calm: 0 }, // merdiven inişi: k 0..1 yumuşak varlık, calm takılı çatal, amortisör ve gidonun vuruşlardan yuttuğu pay, n inilen basamak, drop inilen yükseklik, step ön tekerin basamak sayacı (kesirli), rate basamak/sn; every, next, last ortak vuruşun sayacı (stair-beat.js)
    rules: { ...RULES.pro }, obstacles, comeback: null, // comeback: assist.js'in seçtiği dönüş yeri {ok,x,y,z,yaw,speed}
  };
  const hurt = createHurt(); P.hurt = hurt.now; // kazanın bisiklete yaptığı (kirik-derece.js)
  const wheelie = createWheelie({ bus }), T1 = P.wheelie = wheelie.W, ctl = { hold: false, gas: false, brake: 0.5, speed: 0.5, mat: '', stair: 0.5, agile: 0.5, level: 'pro', skill: 0 }; const stop = createStoppie({ bus }), T2 = P.stoppie = stop.W, cts = { nose: 0.5, gas: false, steer: 0.5, speed: 0.5, agile: 0.5, level: 'pro', skill: 0, down: false }; let fresh = 0, sag = 0.0001, nosed = -1; // ön tekerin üstünde (stoppie.js); fresh: çifte çekişin geçerli kaldığı süre, sag: başlarken gövdenin tekerden sapması (m), yumuşakça kapanır; nosed: ön tekerin üstüne inişin açısı (-1: yok)
  let tail = false; // tek teker (wheelie.js); tail: oyuncu arka tekerin üstüne inmek istiyor
  let swingV = 0.0001, side = 1, about = 0.0001, skate = 0.0001, scrub = 0, loosen = false, cased = false, hung = 0, room = 1, deckY = 1e9; // about: geri geri inişten sonra görüntünün dönüşü; skate: arka lastiğin saldığı pay; scrub: savruk inişin hızı yediği süre; cased: bu uçuşta damın kenarına takıldı; hung: karnı kenarda asılı geçen süre; room: kenara takılan bisikletin bu adımda daha ne kadar yükselebileceği, deckY: bu uçuşta takıldığı damın yüksekliği: ondan yükseğe tırmanılmaz
  let pitchRate = 0, leanV = 0.0001, spinRate = 0, noseRate = 0, airborne = false, sinceContact = 0, sinceJump = 9, jumpHeld = false, contactF = true, contactR = true, predictT = 0, every = 0.1, topY = 0, jumpBoost = 0, whipRate = 0, barRate = 0, landLock = 0, popT = 0, jumpWas = false, stuckT = 0, stuckX = 0, stuckZ = 0, sinceLand = 1, clock = 0, loose = false, stairY = 0, stairQ = 0, stairS = null, stairBack = false, offT = 9, latchP = 0, latchS = 0, loop = 0, glance = 0, glanceYaw = 0, glanceBy = null, heave = 0, heaveA = 0, heaveB = 0, heaveS = 0, lipT = 9, lipV = 0, elde = false, kala = 9, held = 0, wound = 0, mild = false, clearT = 0.06; // mild: son zıplama oyuncunun olağan zıplaması, hesaplı uçuş değil; clearT: zıplayınca tekerler bu kadar süre yeri görmez; heave: arka tekerin yeri itişine kalan süre, heaveA, heaveB: itişin sonunda kısa ve uzun basışın düşey hızı, heaveS: yokuş aşağıda öne düşen payı, lipT: ön teker merdivenin kenarını geçeli (sn), lipV: kenardaki düşey hız, elde, kala: girdinin el ve edge alanları (assist.js), held: Zıpla kaç sn'dir basılı, wound: çömelen zıplayışın kurulma payı
  const n = new Vector3(0, 1, 0), f = new Vector3(), t = new Vector3(), s = new Vector3(), com = new Vector3(), v3 = new Vector3(), e = new Euler(0, 0, 0, 'YXZ');
  const hf = {}, hr = {}, hm = {}, hw = {}, col = {}, safe = []; let safeT = 0, backT = -9, backX = 0, backZ = 0, home = null, edge = false;
  let bite = 0, free = true, backing = false, fullS = 0, fullP = 0, kick = 0, climb = 0; // bite: parmağın sıktığı fren (birden değil, 0,15 sn'de tutar); free: fren kolu boş; backing: dururken yeniden sıkan geri geri gider; fullS, fullP: havada sonuna dek itilen çubuğun süresi; kick: frenle dönerken arkanın savrulan payı; climb: merdivende ara vermeden çıkılan yükseklik (m)
  const landInfo = { t: 0, touch: 0, x: 0, y: 0, z: 0, slope: 0, nx: 0, ny: 1, nz: 0 };

  const slam = (v, front, air) => { const S = P.slam; S.n++; S.v = v; S.f = front; S.air = air; };
  const setQuat = () => { e.set(-P.pitch, P.yaw + P.turn, -P.lean); P.quat.setFromEuler(e); };
  const fwd = () => f.set(Math.sin(P.yaw), 0, Math.cos(P.yaw));
  /** Kayıtlı nokta hâlâ ayak basılır mı? (denizin dibi ya da boşluk değil) */
  const firm = q => { const g = ground.height(q[0], q[2], q[1] + 0.6); return g > 0.2 && g > q[1] - 1.2; };
  /** heading boyunca eğim açısı (+ yokuş yukarı) */
  const slopeAlong = (nn, yaw) => Math.atan2(-(nn.x * Math.sin(yaw) + nn.z * Math.cos(yaw)), nn.y);

  function place(x, y, z, yaw, speed = 0) {
    P.done = P.landInfo = null; const q = [x, y, z, yaw]; if (!home || firm(q)) home = q;
    P.mode = 'ride'; hurt.clear(); P.yaw = yaw; P.lean = P.steer = P.spin = P.flip = 0; P.trick = null; P.barspin = P.whip = P.table = P.swing = P.flat = P.poise = swingV = 0; P.charge = P.crouch = P.skid = P.manual = P.airTime = P.impact = 0;
    ground.height(x, z, y + 0.6, hm); P.pos.set(x, Math.max(hm.y, y - 1.5), z); ground.normal(x, z, P.pos.y + 0.5, n); P.pitch = clamp(slopeAlong(n, yaw), -0.7, 0.7);
    fwd(); P.vel.copy(f).multiplyScalar(speed); P.speed = speed; pitchRate = spinRate = noseRate = whipRate = barRate = leanV = 0; airborne = false; sinceContact = 0; jumpHeld = false; popT = 0; P.grounded = true; contactF = contactR = true; landLock = 0.2; P.landing = null; jumpBoost = 0; stuckT = 0; P.stuck = P.airborne = false; P.turn = P.slip = P.wobble = about = skate = scrub = hung = latchP = latchS = loop = glance = heave = P.squat = 0; bite = kick = climb = 0; free = true; backing = false; wheelie.reset(); stop.reset(); fresh = 0; P.lift.t = 9; P.aim.on = false; P.aim.g = 1; loose = false; P.stair.on = false; P.stair.k = P.stair.n = 0;
    P.from.copy(P.pos); topY = P.pos.y; setQuat();
  }

  /** over: takılınan alçak engelin geri verdiği hız (m/s); sürücü onu geri almaz, engelin üstünden aşar. Arkası uçurumsa aşmaz. */
  function crash(reason, impact, over = 0, how = 'wall', part = PART.front, limit = 0) {
    if (P.mode !== 'ride') return; hurt.judge(impact, Math.hypot(P.vel.x, P.vel.z), how, part, limit, P.pos.x, P.pos.z);
    wheelie.end('crash'); wheelie.reset(); stop.end('crash'); stop.reset(); fresh = 0; P.manual = 0; P.mode = 'crash'; P.crashT = 0; P.aim.on = false; P.aim.g = 1; P.trick = null; P.charge = 0; P.grounded = false; airborne = false; P.airTime = 0; P.barspin = P.whip = P.poise = 0; // savrulmuş bisiklet yuvarlanırken düzelir (unswing)
    P.crashSpin = { pitch: noseRate * 0.6 - clamp(P.speed * 0.25, 0, 3), roll: (P.lean >= 0 ? 1 : -1) * 2.4, yaw: spinRate * 0.4 + (P.lean >= 0 ? 1 : -1) * accent(Math.round(P.pos.x * 7 + P.pos.z * 13), 0.35, 1) * Math.min(3.4, Math.hypot(P.vel.x, P.vel.z) * 0.36), over: over > 0 && ground.height(P.pos.x - col.nx * 2.2, P.pos.z - col.nz * 2.2, P.pos.y + 1) > P.pos.y - 1.2, heavy: how === 'land' || reason === 'sert' ? 1 : 0 }; if (!P.crashSpin.over) over = 0;
    // Sürücü hızını korur, gidonun üstünden savrulur; bisiklet arkasını kaldırıp yarı hızla yana devrilir: ayrı yerlere düşerler
    const hs = Math.hypot(P.vel.x, P.vel.z), k = smooth(2, 7, hs), side = Math.sign(P.crashSpin.roll) * 1.6 * k; fwd(); P.fling.set(P.vel.x - (over && col.nx * over) - f.z * side * 0.3, Math.max(P.vel.y, -3) + 1.7 * Math.max(k, sat(over / 6)), P.vel.z - (over && col.nz * over) + f.x * side * 0.3);
    P.airborne = false; P.stuck = false; bus.emit('crash', { pos: P.pos.clone(), impact, reason, grade: hurt.now.grade }); fwd(); P.vel.set(P.vel.x * 0.55 + f.z * side, P.vel.y + 1.3 * k, P.vel.z * 0.55 - f.x * side);
  }

  /** T sn sonra bitecek uçuşta tekerlerden birinin yere ya da inişin ön kenarına ilk değeceği an (sn). Burun önce uçuş çizgisini izler, inişe doğru zemine paralel döner. */
  function strike(T, g1) {
    if (Math.abs(P.spin) > 0.5 || Math.abs(P.flip) > 1) return 9; const hs = Math.max(4, Math.hypot(P.vel.x, P.vel.z)), hb = geo().wheelbase / 2, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), sl = clamp(slopeAlong(v3, P.yaw), -0.8, 0.8), h = 0.05; let pf = -1, pr = -1;
    for (let t = Math.max(h, 0.16 - P.airTime), was = 0; t < T + h; was = t, t += h) {
      const x = P.pos.x + P.vel.x * t, z = P.pos.z + P.vel.z * t, vy = P.vel.y - g1 * t, y = P.pos.y + (P.vel.y - g1 * t / 2) * t, a = lerp(lerp(P.pitch, clamp(Math.atan2(vy, hs) * 0.8, -0.62, 0.6), Math.min(1, t / 0.25)), sl, smooth(0.45, 0.12, T - t)), c = hb * Math.cos(a), sn = hb * Math.sin(a);
      const qf = ground.height(x + sy * c, z + cy * c, y + sn + 0.4) - y - sn, qr = ground.height(x - sy * c, z - cy * c, y - sn + 0.4) - y + sn, q = qf > 0 && pf <= 0 ? pf / (pf - qf) : qr > 0 && pr <= 0 ? pr / (pr - qr) : -1; pf = qf; pr = qr; if (q >= 0) return was + (t - was) * q;
    }
    return 9;
  }

  /** Uçuşun nereye ineceğini kestirir (otomatik denge, kamera ve ses için). touch: iki tekerden birinin yere ilk değeceği an; inişin ön kenarına takılan teker ortadan önce değer. */
  function predict() {
    let x = P.pos.x, y = P.pos.y, z = P.pos.z, vy = P.vel.y; const h = 0.05, g1 = G * P.aim.g;
    for (let i = 1; i <= 60; i++) {
      const y0 = y; x += P.vel.x * h; z += P.vel.z * h; vy -= g1 * h; y += vy * h; const g = ground.height(x, z, y0 + 0.35);
      if (g >= y - 0.02) {
        if (P.aim.on) v3.set(P.aim.nx, P.aim.ny, P.aim.nz); else ground.deck(x, z, g + 0.4, v3, 0.6); landInfo.t = i * h - h * clamp((g - y) / Math.max(0.05, y0 - y), 0, 0.98); landInfo.x = x; landInfo.y = g; landInfo.z = z; landInfo.nx = v3.x; landInfo.ny = v3.y; landInfo.nz = v3.z;
        landInfo.touch = Math.min(landInfo.t, strike(landInfo.t, g1)); return P.landing = landInfo;
      }
    }
    return P.landing = null;
  }

  /**
   * Merdivene zıplamadan giren sürücü üst kenarda çömelip bisikleti basamaklara bastırır: teker boşlukta kalmaz, burun basamakların eğimine döner.
   * Dönen değer izin verilen en büyük çekiş (m/s²); merdivende değilse, zıpladıysa ya da yukarı çıkıyorsa 0. Çok hızlı giren yine de uçar.
   */
  function cling(input) {
    if (airborne || loose || input.loft) return 0; const q = hf.solid?.kind === 2 ? hf.solid : hr.solid?.kind === 2 ? hr.solid : hm.solid?.kind === 2 ? hm.solid : null;
    if (!q || f.x * q.s + f.z * q.c > -0.25 || P.vel.y > 1.2) return 0; return P.rules.cling + (input.press ? 40 : 0);
  }

  /**
   * Merdiven inişinin sayacı. Olaylar ('stairs'): in (ilk basamak), tens (her on basamakta), floor (ön teker düze çarptı: v düşey hız), end (iniş bitti: n basamak, drop metre, t sn).
   * Basamağı ön teker sayar; o havadayken (tek teker) arka teker. İki kol arasındaki sahanlık inişi bölmez; havalanmak ve düz yola çıkmak bitirir.
   */
  function tally(dt) {
    const S = P.stair, back = T1.on, q = !back && contactF && hf.solid?.kind === 2 ? hf.solid : back && contactR && hr.solid?.kind === 2 ? hr.solid : null, on = !airborne && P.onStairs && P.vel.y < -0.4; S.k = damp(S.k, on ? 1 : 0, on ? 16 : 7, dt);
    if (on) {
      if (!S.on) { S.on = true; S.n = S.step = S.drop = S.t = S.rate = 0; clearBeats(S); stairY = P.pos.y; stairS = null; bus.emit('stairs', { phase: 'in', v: P.speed, stair: S, air: !!P.landInfo }); } offT = 0; S.t += dt;
      if (q) { const w = geo().wheelbase / (back ? -2 : 2) * Math.cos(P.pitch), same = q === stairS && back === stairBack, u = ((P.pos.x + f.x * w - q.x) * q.s + (P.pos.z + f.z * w - q.z) * q.c + q.hd) / q.run, d = stairQ - u; if (same && d > 0) { S.step += d; S.rate = damp(S.rate, d / dt, 10, dt); } else if (!same) { const k = q.steps - u, m = k - Math.floor(k); S.step = S.step ? Math.ceil(S.step - m) + m : clamp(k, 0, 2); } stairQ = u; } // sahanlıktan sonraki kolda da tam sayı basamağın burnudur: vuruşlar gerçek oyuklara denk gelir
      else if (stairS && contactF) { const v = -P.vel.y; P.impact = Math.max(P.impact, sat(0.06 + v * 0.075)); slam(v, 0.8, false); bus.emit('stairs', { phase: 'floor', v, n: Math.round(S.step) }); }
      stairS = q; stairBack = back; countBeats(S, Math.abs(P.speed)); const m = Math.round(S.step); if (m > S.n && Math.floor(m / 10) > Math.floor(S.n / 10)) bus.emit('stairs', { phase: 'tens', n: Math.floor(m / 10) * 10 }); S.n = m; S.drop = stairY - P.pos.y; return;
    }
    if (!S.on) return; offT += dt; if (offT > 0.75 || airborne || P.mode !== 'ride') { S.on = false; S.rate = 0; bus.emit('stairs', { phase: 'end', n: S.n, drop: S.drop, t: S.t, air: airborne }); }
  }

  /**
   * k: 0..1 kurulma; want: yardımın istediği kalkış hızı (m/s), verilirse k yerine geçer.
   * leap: want hesaplanmış uçuşun düşey hızıdır, olduğu gibi verilir (assist-fit.js; 1 oyuncu bastı, 2 yardım kendiliğinden); clear: ayrılan tekerler bu süre kenara takılmaz (sn).
   */
  function hop(k, want = 0, leap = 0, clear = 0) {
    const R = P.rules, plain = !want && !leap, dosed = R.pop && plain, el = plain && !R.pop && elde, lip = plain && !R.pop && lipT > 0 && lipT < (el ? GEC[1] : R.late) && lipV < 0.5 && P.vel.y < lipV, late = lip || !P.grounded; P.squat = 0; if (!el) k = Math.max(k, R.low);
    const v = want || P.pop * (dosed ? 1 : el ? lerp(lerp(KISA, TAPPED, smooth(0.12, 0.4, kala)), 1, smooth(0.2, 1, k)) : lerp(TAPPED, 1, k)), s = 0.75 + 0.25 * n.y, sl = slopeAlong(n, P.yaw), down = sl * P.speed < 0 && !lip; // down: yokuş aşağı gidiyor
    // Bacak bisikleti yerden iter: hız, yokuş boyunca gidilen hızın ÜSTÜNE eklenir. Yokuş aşağıda itiş yüzeye diktir ve düşüş hızı silinmez: orada da düz yoldaki kadar yükselir
    const vy = lip ? el ? lerp(lipV, P.vel.y, smooth(GEC[0], GEC[1], lipT)) : lipV : late && P.vel.y < 0 ? Math.min(P.takeoffVel.y, 0) : P.vel.y, dn = late ? 0 : Math.min(0, P.vel.dot(n)), base = leap ? 0 : lip ? vy : want || !down ? Math.max(vy, 0) : vy - dn * n.y, raw = leap ? want : base + v * (want || !down ? s : Math.cos(sl)), up = el && kala < 0 ? Math.max(raw, lerp(-9, SEK, smooth(0.5, 0.9, k))) : raw, side = down && plain ? -Math.sin(sl) * v : 0;
    if (leap) k = sat((up - P.vel.y) / P.pop); else { if (want) k = sat((want - 2) / 3); if (!side) { P.vel.x += n.x * v * 0.15; P.vel.z += n.z * v * 0.15; } }
    // Yerden: önce ön teker kalkar, arka teker HEAVE sn daha iter. Dudakta ve havada (geç basılan) hız hemen verilir: orada beklemek boyu kısaltır. Merdivene alçak uçuşta burun öne eğilir ki arka teker kenarı aşsın
    if (want || leap || late || el && kala < PRE + HEAVE || sinceContact > 0.02 || T2.on) { P.vel.y = up; P.vel.x += f.x * side; P.vel.z += f.z * side; P.pos.y += 0.02; clearT = leap ? Math.max(0.06, clear) : 0.06; noseRate = leap ? clamp((up - G / 2 * clearT - 0.05 / clearT) * 2.2, -1.6, 0.9) : down ? clamp(up * 0.5, -1.2, 0.9) : 0.9; } else { const w = up - base; heave = HEAVE; heaveS = side; heaveB = base + heaved(w); heaveA = dosed ? base + heaved(w * TAPPED) : heaveB; clearT = HEAVE + 0.035; }
    mild = plain; if (T1.on) { wheelie.end('hop'); noseRate = Math.min(noseRate, 0.2); } if (T2.on) { noseRate = 1.2; pitchRate = 0; clearT = 0.1; stop.end('hop'); } P.lift.t = 0; lipT = 9; P.lift.k = k; P.lift.own = plain || leap === 1; sinceJump = popT = 0; loose = true; P.charge = 0; jumpHeld = false; bus.emit('jump', { k, auto: leap ? leap > 1 : want > 0 });
  }

  /** Düz yolda zıplayış: önce çömelir (PRE), yaylar kurulur; çömelirken kenara varan orada patlar. Zaten çömelmiş olan (kurmalı düzen, dudağa saklanan) beklemez. */
  function wind(k) { if (P.crouch > 0.4 || elde && !P.rules.pop && kala < PRE + HEAVE || T1.on || T2.on) return hop(k); if (P.squat > 0) return; P.squat = PRE; wound = k; }

  function trickStep(dt, input) {
    const air = airborne, ask = air ? input.trick : null, id = SIDES[ask] ? 'whip' : ask, tr = P.trick, q = P.deft = Math.min(1, stats().air / 100), able = P.able = 1 + gain('tricks', P.rules.skill?.tricks), snap = P.rules.snap; P.left = air ? touch() : 9;
    if (id && touch() > needOf(id, q, able) && (!tr || (tr.id !== id && tr.k < 0.15))) { // tamamlanamayacak harekete hiç başlamaz
      const t = touch(); if (id === 'whip') { P.trick = whipOf(ask, input, Math.max(0.3, t), q, able); return; } P.trick = { id, k: 0, hold: 0, turns: 0, late: 0, k0: 0, a0: 0, fast: clamp(0.55 / t, 1, snap), ...(spins(id) ? { size: 1, in: 0.18 / able, out: grabOf(id) / able } : shapeOf(id, t, t + Math.min(P.airTime, 0.12), q, able)) };
    }
    const T = P.trick; if (!T) { barRate = whipRate = 0; return; } if (T.id === 'whip') return whipStep(dt, T, id === 'whip' && (!SIDES[ask] || SIDES[ask] === T.side));
    if (T.late || !air) return gather(dt, T);
    const left = touch(), spin = spins(T.id), held = id === T.id && left > (spin ? 0.2 : T.out * T.k / T.size + SPARE); // inişten önce kendiliğinden toplanır
    if (spin) { // tam tur tamamlanana kadar döner
      const a = T.id === 'barspin' ? 'barspin' : 'whip', best = turnOf(T.id, q) / able, rate = TAU / best, slow = rate / 1.35, grab = T.out + SPARE;
      const next = Math.floor(P[a] / TAU + 1e-6) + 1, need = next * TAU - P[a], fresh = P[a] % TAU <= 0.02;
      if (snap < 2 && !T.done && !fresh && id !== T.id && left > 0.25 && need > TAU * 0.75) { P[a] = Math.max((next - 1) * TAU, P[a] - rate * dt); T.done = P[a] <= (next - 1) * TAU + 1e-4; if (T.done && next > 1) T.turns = next - 1; } // ilk çeyreğinde bırakılan tur geri sarar; kolayda yardım başlanan turu bitirir
      else if (fresh ? held && !T.done && need / (T.turns ? slow : rate) < left - grab + 0.02 : true) { P[a] += clamp(need * able / Math.max(0.05, left - grab), slow, rate) * dt; T.k = Math.min(1, T.k + dt / T.in); if (P[a] >= next * TAU) { T.turns = next; P[a] = next * TAU; if (!held) T.done = true; } } else T.done = true;
      if (T.done) { T.k -= dt / T.out; if (T.k <= 0) { P[a] = 0; if (T.turns) P.done = { id: T.id, turns: T.turns, hold: 0 }; P.trick = null; } }
    } else {
      const Z = T.size; if (held && !T.done) { T.k = Math.min(Z, T.k + dt * Z / T.in); if (T.k > 0.6 * Z) T.hold += dt * T.fast; } else { T.done = T.k > 0.4 * Z || T.done; T.k -= dt * Z / T.out; if (T.k <= 0) { if (T.hold > 0.03) P.done = { id: T.id, turns: 0, hold: T.hold }; P.trick = null; } }
      if (T.id === 'tabletop') P.table = sat(T.k) * 1.25;
    }
    if (!P.trick) P.table = 0;
  }
  /** Yarım hareketle yere değen sürücü bir karede yerine ışınlanmaz: eller, ayaklar ve gidon GATHER sn'de toplanır, bisiklet sallanır. Yerden kesilse de toplanma sürer. */
  function gather(dt, T) {
    const a = T.id === 'barspin' ? 'barspin' : T.id === 'tailwhip' ? 'whip' : null; if (!T.late) { T.late = GATHER; T.k0 = T.k; T.a0 = a ? P[a] : 0; } T.late -= dt; const u = smooth(0, GATHER, T.late); T.k = T.k0 * u;
    if (a) { const to = Math.round(T.a0 / TAU) * TAU; P[a] = to + (T.a0 - to) * smooth(0.25, 1, u); } if (T.id === 'tabletop') P.table = sat(T.k) * 1.25; if (T.late <= 0) { P.trick = null; P.barspin = P.whip = P.table = 0; }
  }
  /**
   * Whip. Boyu uçuşun süresindendir: kısa zıplayışta 25-40 derecelik küçük bir savruluş, tamı ancak 0,9 saniyelik uçuştan sonra. Yan: isteğin yanı, yoksa direksiyon, o da yoksa yatılan yan, sonra sıra ile.
   * Uçuş çizgisine dokunmaz: yalnız P.swing'i yazar.
   */
  function whipOf(ask, input, t, q, able) {
    const s = SIDES[ask] || (Math.abs(input.steer) > 0.2 ? Math.sign(input.steer) : Math.abs(P.lean) > 0.12 ? Math.sign(P.lean) : side), all = t + P.airTime * 0.6 + 0.1 * q; side = -s; swingV = 0;
    return { id: 'whip', k: 0, hold: 0, turns: 0, fast: 1, side: s, swing: 0, peak: 0, age: 0, back: 0, from: 0, size: lerp(0.36, 1, smooth(0.46, 0.95, all * able)), in: clamp(t * 0.4, 0.1, 0.42) / able, out: clamp(t * 0.34, 0.1, 0.38) / able };
  }
  /** Yay gibi izlenir: hızlı açılır, tepede yumuşayıp süzülür, inişten önce toplanır; nerede bırakılırsa bırakılsın hız kesilmez. */
  function whipStep(dt, T, asked) {
    const left = touch(), held = asked && !T.done && left > T.out * 1.15 + 0.03 + 0.08 * T.size; if (held) { T.age += dt; T.from = P.swing; T.back = 0; } else { T.back += dt; if (T.k > 0.25 * T.size) T.done = true; }
    const wind = 0.07 * sat(T.in * 8 - 1.2) * smooth(0, 0.18, T.age / T.in) * smooth(0.42, 0.2, T.age / T.in), full = T.side * T.size * TURN * (0.95 + 0.05 * smooth(0, 0.5, T.hold)), out = Math.min(Math.max(T.out, 0.42 * (left + T.back)), 0.45, Math.max(0.08, (left + T.back - 0.02 - 0.06 * T.size) / 1.2)); // bol vakitte ağır ağır, dar vakitte çabuk toplar
    spring(dt, held ? full * smooth(0.14 * sat(T.in * 8 - 1.2), 0.8, T.age / T.in) - T.side * wind : T.from * smooth(0.72, 0, T.back / out), held ? 7.5 / T.in : 8 / out);
    T.swing = P.swing; T.k = Math.min(1, Math.abs(P.swing) / TURN); T.peak = Math.max(T.peak, T.k); if (held && T.k > 0.6 * T.size) T.hold += dt;
    if (!held && T.k < 0.02) { if (T.peak > 0.2) P.done = { id: 'whip', turns: 0, hold: T.hold, size: T.peak }; P.trick = null; }
  }
  /** P.swing'i hedefe götüren kritik sönümlü yay. */
  function spring(dt, to, w) { const x = w * dt, k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), c = P.swing - to, v = (swingV + w * c) * dt; swingV = (swingV - w * v) * k; P.swing = to + (c + v) * k; }
  /** Hareket yokken: yamuk inen bisiklet kısa bir kayışla kendini düzeltir, yatışı hemen söner. poise: dudağa varmadan istenen whip, sürücü ters yana kurulur. */
  function unswing(dt, input) {
    if (P.trick?.id !== 'whip' && P.swing) { spring(dt, 0, airborne ? 14 : 15); P.flat = airborne ? P.flat : damp(P.flat, 1, 22, dt); if (Math.abs(P.swing) + Math.abs(swingV) * 0.05 < 0.004) P.swing = swingV = P.flat = 0; }
    const g = airborne || P.mode !== 'ride' ? 0 : SIDES[input.ready] || SIDES[input.trick] || (input.trick === 'whip' || input.ready === 'whip' ? (Math.abs(input.steer) > 0.2 ? Math.sign(input.steer) : side) : 0); P.poise = Math.abs(P.poise) < 1e-3 && !g ? 0 : damp(P.poise, P.speed > 3 ? g : 0, airborne ? 9 : 7, dt);
  }

  /** Tekerlerden birinin yere (ya da inişin ön kenarına) değmesine kalan süre (sn): hareket buna göre toplanır. */
  const touch = () => (P.landing ? Math.max(0, P.landing.touch - (every - Math.max(0, predictT))) : 1.5);
  /** Kestirilen inişe kalan süre (sn). */
  const timeLeft = () => (P.landing ? Math.max(0, P.landing.t - (every - Math.max(0, predictT))) : 1.5);

  function land(vn, slope) {
    const st = stats(), soft = clamp(P.rules.skill?.landing || 0, 0, 5), late = 1 + gain('tricks', P.rules.skill?.tricks), limit = (8 + st.susp * 0.042 + st.guard * 0.018) * (1 + 0.03 * soft), sweet = 13 * (1 + gain('landing', soft)), wide = P.from.y - P.pos.y > 0.6 ? gain('transfer', P.rules.skill?.transfer) : 0, /* sweet: kusursuz sayılan sapma (derece), wide: alçaktaki yere uçanın eğri inişe payı (0..1) */ hs = Math.hypot(P.vel.x, P.vel.z), raw = vn;
    // Merdivenden/yokuştan taşan iniş hızı sürücünün suçu değil: sertliği düşülen yükseklik belirler
    vn = Math.min(vn, Math.sqrt(2 * G * Math.max(0, topY - P.pos.y)) + 0.9);
    const rel = wrap(P.pitch - slope), pe = (tail || T1.on) && rel > 0.1 && rel < 1.3 ? Math.max(0, Math.abs(rel - 0.62) - 0.45) : fresh > 0 && rel < 0 ? Math.max(0, -rel - 0.5) : Math.abs(rel), // arka tekerin üstüne bilerek inen eğri inmiş sayılmaz
      ye = hs > 2.5 ? Math.abs(wrap(Math.atan2(P.vel.x, P.vel.z) - P.yaw)) : 0, fakie = ye > Math.PI - 0.75;
    const yawErr = fakie ? Math.PI - ye : ye, T = P.trick?.late ? null : P.trick, open = T ? (spins(T.id) ? Math.max(T.k * 0.6, (Math.min(P[T.id === 'barspin' ? 'barspin' : 'whip'] % TAU, TAU - P[T.id === 'barspin' ? 'barspin' : 'whip'] % TAU) / Math.PI) * 1.6) : T.k) : 0;
    // İki teker de basamakta, burun ve yön merdivene oturdu: seat, kalkıştan beri aşılan basamak sayısı
    const q = hf.solid?.kind === 2 && hr.solid?.kind === 2 && P.airTime > 0.45 && pe < 9 * DEG && yawErr < 27 * DEG && raw < limit * 0.72 ? hf.solid : null, seat = q ? Math.max(1, Math.round((P.from.y - P.pos.y) / q.rise)) : 0;
    const info = { seat, pos: P.pos.clone(), from: P.from.clone(), fromYaw: P.fromYaw, airTime: P.airTime, dist: Math.hypot(P.pos.x - P.from.x, P.pos.z - P.from.z), drop: topY - P.pos.y, impact: vn, limit, spin: P.spin, flip: P.flip, fakie, trick: P.trick, quality: 'clean' };
    airborne = false; const flipped = Math.abs(P.flip) > 1.3, spun = Math.abs(P.spin) > 0.9;
    if (P.airTime > 0.25) {
      // Düşürme nedeni ya oyuncunun kendi hareketidir ya da gerçekten sert bir darbe; kendiliğinden yamulan bisiklet toparlanır
      const R = P.rules, why = open > R.open * late ? mark('Trick not finished') : pe > (R.tip + 20 * wide) * DEG && flipped ? (wrap(P.pitch - slope) > 0 ? mark('Fell off the back') : mark('Front wheel dug in'))
        : yawErr > (R.side + 20 * wide) * DEG && spun ? mark('Landed sideways') : vn > limit * 1.12 * R.fall ? mark('Landed too hard') : null;
      if (why) { bus.emit('land', { ...info, quality: 'crash', tricks: [], score: 0 }); const over = wrap(P.pitch - slope), side = yawErr > (R.side + 20 * wide) * DEG && spun, hard = limit * 1.12 * R.fall; return crash(why, vn, 0, side ? 'side' : vn > hard ? 'land' : 'trick', side ? PART.side : over > 0.28 ? PART.tail : over < -0.16 ? PART.front : PART.flat, hard); }
      if (pe > (32 + 2 * soft + 10 * wide) * DEG || yawErr > (30 + 2 * soft + 12 * wide) * DEG || vn > limit * 0.86 || open > 0.2 * late || cased || (fakie && !spun)) info.quality = 'sketchy';
      else if (seat || pe < sweet * DEG && yawErr < sweet * DEG && raw < limit * (0.6 + 0.03 * soft) && P.airTime > 0.45 && (P.from.y - P.pos.y > 0.6 || slope < -0.14 || P.airTime > 1.1)) info.quality = 'perfect'; // düz yolda zıplayış uçuş sayılmaz: aşağı inen, eğime oturan ya da uzun uçan kazanır
    }
    if (T) { const a = T.id === 'barspin' ? 'barspin' : T.id === 'tailwhip' ? 'whip' : null; if (a ? P[a] > TAU * 0.6 : T.hold > 0.05) P.done = { id: T.id, turns: a ? Math.round(P[a] / TAU) : 0, hold: T.hold, size: T.peak }; if (T.id === 'whip') { swingV = 0; const k = T.k; if (k > 0.08) bus.emit('skid', { k: Math.min(1, 0.3 + k) }); } }
    if (!T || T.id === 'whip' || !(open > 0.02)) { if (P.trick === T) P.trick = null; if (!P.trick) P.barspin = P.whip = P.table = 0; } else if (open > 0.2) P.wobble = 0.45; // açık kalan yerde toplanır (gather)
    P.pitch = wrap(P.pitch); P.impact = Math.max(P.impact, sat(vn / limit)); if (yawErr > 1 && !spun) { glance = 0.3; glanceBy = null; glanceYaw = Math.atan2(P.vel.x, P.vel.z); } // duvardan sekip ters düşen bisiklet bir karede dönmez, 0,3 sn'de döner
    if (fakie) { P.turn = about = (P.spin >= 0 ? -1 : 1) * Math.PI; P.yaw = wrap(P.yaw + Math.PI); P.pitch = -P.pitch; } // görüntü P.turn ile yumuşakça döner
    // Savruk iniş: hız bir karede değil, bisiklet toparlanırken gider (scrub)
    if (info.quality === 'sketchy') { const k = (1 - 0.16 * soft) * (1 - 0.6 * wide); P.vel.multiplyScalar(1 - 0.08 * k); scrub = 0.4 * k; P.wobble = 0.5 * k; } /* usta savruk inişte hızının çoğunu tutar */ else if (info.quality === 'perfect') { const k = Math.min(1.08, (hs + 0.9 * (1 - smooth(8.5, 11.5, hs))) / Math.max(hs, 1)); P.vel.x *= k; P.vel.z *= k; } // ödül hızı: zaten hızlı gelen almaz, yoksa art arda inişler bisikleti durdurulmaz kılar
    // Basamağın üstü düzdür: düşüşün hızı taşa gider, bayır inişindeki gibi ileri hıza dönmez
    if (P.overStairs || hf.solid?.kind === 2 || hr.solid?.kind === 2) { const c = Math.cos(slope), sn = Math.sin(slope), more = Math.hypot(P.vel.x, P.vel.z) * (c - 1 / c) + P.vel.y * sn; if (more > 0) { const m = more * (1 - 0.5 * wide); P.vel.x -= f.x * c * m; P.vel.y -= sn * m; P.vel.z -= f.z * c * m; } /* usta inişte taşa daha az hız verir */ }
    if (!fakie) wheelie.land(wrap(P.pitch - slope), slope, tail); else wheelie.end('down'); info.tail = T1.on; if (fresh > 0 && !T1.on && !fakie && !spun && slope > STEEP && rel > -0.75 && rel < 0.12 && yawErr < 0.5 && hs > MIN_SPEED * 0.8 && !P.overStairs) nosed = clamp(-rel, 0.06, 0.6); P.landInfo = info; pitchRate = spinRate = noseRate = 0; P.landing = null;
  }

  /** Yerinde dönerken ön tekerin geleceği yer boşluk ya da kalas mı? Arkası sağlamsa bisiklet geri çekilir: rıhtımın ucunda dönen teker denize sarkmasın. */
  function over(turn, hb, wb, yf, yr) {
    const rx = P.pos.x - f.x * hb, rz = P.pos.z - f.z * hb, a = P.yaw + turn, off = (x, z, y) => Math.abs(ground.height(x, z, y + 0.48) - y) > 0.35;
    return off(rx + Math.sin(a) * wb, rz + Math.cos(a) * wb, yf) && !off(rx - f.x * 0.3, rz - f.z * 0.3, yr);
  }

  /** Ön tekerin üstüne geçiş. a: arkanın başlangıçtaki kalkıklığı; gövde o anki yerinden yumuşakça ön tekerin üstüne oturur. */
  function tipUp(a, land) {
    nosed = -1; fresh = 0.3; P.pitch = Math.min(P.pitch, T2.slope - a); fwd(); const v = Math.hypot(P.vel.x, P.vel.z), hb = geo().wheelbase / 2; stop.start(a, Math.atan2(P.vel.x, P.vel.z), v, land); T2.turn = wrap(P.yaw - T2.way); P.speed = v; noseRate = pitchRate = 0; latchP = 0;
    const x = P.pos.x + f.x * hb * Math.cos(P.pitch), z = P.pos.z + f.z * hb * Math.cos(P.pitch), y = P.pos.y + hb * Math.sin(P.pitch); sag = clamp(y - ground.height(x, z, y + 0.48), -0.12, 0.12);
  }
  /**
   * Arka havada: bisiklet ön tekerin değdiği yerin çevresinde durur, kalkar ve savrulur. Kendi adımıdır, yerdeki sürüşün (ride) hiçbir hesabına karışmaz.
   * Ön teker T2.way yönünde yuvarlanır, burun T2.turn kadar başka yere bakabilir. Önünde kenar, merdiven ya da dik iniş varsa arka hemen iner.
   */
  function onFront(dt, input, gm, hb, sp, cp) {
    const W = T2, sy = Math.sin(W.way), cy = Math.cos(W.way); let x = P.pos.x + f.x * hb * cp, z = P.pos.z + f.z * hb * cp, y = P.pos.y + hb * sp - sag, v = Math.max(0, P.speed); const h0 = ground.height(x, z, y + 0.48, hf); ground.height(P.pos.x, P.pos.z, P.pos.y + 0.3, hm);
    contactF = true; contactR = false; airborne = P.airborne = false; P.grounded = true; P.airTime = sinceContact = P.spin = P.flip = 0; P.height = Math.max(0, P.pos.y - hm.y); if (sinceJump > 0.35) loose = false; sinceLand += dt; P.mat = hf.mat; P.onStairs = P.overStairs = hf.solid?.kind === 2; popT = Math.max(popT, -1);
    const off = h0 < y - 0.22, gripK = (SURF[P.mat] || SURF.stone)[0]; if (off) { stop.end('air'); P.vel.set(sy * v, 0, cy * v); noseRate = 1.4; return ride(dt, input); } // ön teker yerden kesildi
    const at = (yaw, d) => { const g = ground.height(x + Math.sin(yaw) * d, z + Math.cos(yaw) * d, h0 + 0.35) - h0; return Math.abs(g) > 0.3 ? 0 : g / d; }, road = (at(W.way, 0.3) - at(W.way, -0.3)) / 2, own = Math.atan((at(P.yaw, 0.3) - at(P.yaw, -0.3)) / 2), d = 0.4 + v * 0.3, next = ground.height(x + sy * d, z + cy * d, h0 + 0.5, hw);
    W.slope = damp(W.slope, own, 12, dt); cts.nose = input.nose || 0; cts.gas = !!(input.gas ?? input.pedal); cts.steer = input.steer; cts.speed = v; cts.agile = nimble(gm); cts.level = P.rules.teker; cts.skill = P.rules.skill?.stoppie || 0; cts.down = hf.solid?.kind === 2 || hw.solid?.kind === 2 && next < h0 - 0.05 || h0 - next > 0.22 + 0.25 * d || road < STEEP;
    const q = stop.step(dt, cts); if (q === -2) { P.vel.set(sy * v, 1.2, cy * v); return crash(mark('Over the bars'), v, 0, 'over'); }
    v = Math.max(0, v - (Math.max(0, q) * (0.55 + 0.45 * gripK) + G * Math.sin(Math.atan(road))) * dt); W.way = wrap(W.way + clamp(input.steer, -1, 1) * 0.3 * sat(v / 4) * dt);
    P.yaw = wrap(W.way + W.turn); P.pitch = W.slope - W.a; sag = damp(sag, 0, 12, dt); fwd(); x += sy * v * dt; z += cy * v * dt; const h1 = ground.height(x, z, y + 0.48, hf), c1 = hb * Math.cos(P.pitch); y = h1 < h0 - 0.12 ? y - 2 * dt : damp(Math.max(y, h1 - 0.1), h1, 30, dt);
    P.pos.set(x - f.x * c1, y - hb * Math.sin(P.pitch) + sag, z - f.z * c1); P.vel.set(sy * v, v * road, cy * v); P.speed = v; P.pedaling = false; P.brake = q > 0 && cts.nose > 0 ? 0.35 + 0.4 * W.nose : 0; bite = kick = skate = 0; P.slip = 0; P.stuck = false; stuckT = P.stopT = 0; P.wobble = 0;
    P.steer = damp(P.steer, clamp(input.steer, -1, 1), 18, dt); P.lean = damp(P.lean, clamp(W.w * 0.05 + input.steer * 0.1 * sat(v / 4), -0.3, 0.3), 10, dt); leanV = 0.0001; P.skid = damp(P.skid, W.a > 0.08 ? 0.12 + 0.3 * smooth(0.5, 0.1, W.a) + 0.3 * sat(Math.abs(W.w) / 4) : 0, 12, dt); P.crouch = damp(P.crouch, 0, 14, dt);
    P.compF = damp(P.compF, 0.75, 14, dt); P.compR = damp(P.compR, 0, 14, dt); P.from.copy(P.pos); P.fromYaw = P.yaw; topY = P.pos.y; P.takeoffVel.copy(P.vel);
    const pops = P.rules.pop ? popT > 0 && !input.brace : jumpHeld && !input.jump; if (!P.rules.pop && input.jump) { P.charge = Math.min(1, P.charge + dt / 0.42); jumpHeld = true; }
    if (q === -1) { const t2 = W.turn; stop.end('down'); fresh = -1; P.pitch = W.slope; if (Math.abs(t2) > Math.PI / 2) P.speed = -v; slam(0.7 + Math.min(1.4, v * 0.12), 0.1, false); P.impact = Math.max(P.impact, 0.12); sinceLand = 0; landLock = 0.05; } else if (pops && W.t > 0.15) hop(P.rules.pop ? 1 : P.charge);
    tally(dt); const wr = gm.wheelR; P.wheelF += v / wr * dt; W.spin *= Math.exp(-0.5 * dt); P.wheelR += W.spin / wr * dt; setQuat(); const sx = P.vel.x, sz = P.vel.z; walls(dt); limits(); if (P.mode !== 'ride' || !T2.on) return;
    if (P.vel.x !== sx || P.vel.z !== sz) { const u = Math.hypot(P.vel.x, P.vel.z); if (u > 0.2) W.way = Math.atan2(P.vel.x, P.vel.z); P.speed = u; } W.turn = Math.abs(W.turn) > 2.6 ? W.turn : wrap(P.yaw - W.way); // duvar yolu çevirdi
  }

  function ride(dt, input) {
    elde = !!input.el; kala = input.edge ?? 9;
    const st = stats(), gm = geo(), wb = gm.wheelbase, trF = Math.max(frontTravel(gm), 0.09), trR = Math.max(gm.travelR, 0.07), tr = (trF + trR) / 2;
    sinceJump += dt; P.lift.t = sinceJump; landLock = Math.max(0, landLock - dt); P.impact = damp(P.impact, 0, 5, dt); P.rub = Math.max(0, P.rub - dt); P.wobble = Math.max(0, P.wobble - dt); clock += dt; about = damp(about, 0, 8, dt); if (airborne || P.mode !== 'ride') P.slip = skate = damp(P.slip, 0, 9, dt); P.turn = about + P.slip;
    const sp = Math.sin(P.pitch), cp = Math.cos(P.pitch), hb = wb / 2; fwd();
    fresh = !(input.nose > 0) ? 0 : fresh === 0 ? 0.3 : airborne || T2.on ? fresh : Math.max(-1, fresh - dt); if (T2.on) return onFront(dt, input, gm, hb, sp, cp); if (T2.k) stop.rest(dt);

    // Teker temasları
    tail = !!input.manual; const up = T1.on || wheelie.away; const yf = P.pos.y + hb * sp, yr = P.pos.y - hb * sp, reach = airborne ? 0.3 + Math.max(0, -P.vel.y) * dt * 2 : 0.48;
    ground.height(P.pos.x + f.x * hb * cp, P.pos.z + f.z * hb * cp, yf + reach, hf); ground.height(P.pos.x - f.x * hb * cp, P.pos.z - f.z * hb * cp, yr + reach, hr); ground.height(P.pos.x, P.pos.z, P.pos.y + reach, hm);
    const rim = short() ? ledge(yf, yr, hb, cp) : null; room = CLIMB * dt; let cF = hf.y - yf, cR = hr.y - yr; const cM = hm.y - P.pos.y;
    const hold = cling(input), slack = hold ? -0.5 : -0.015; contactF = cF > (up ? -0.015 : slack) && sinceJump > clearT; contactR = cR > slack && sinceJump > clearT;
    if (airborne && contactR && !contactF && P.vel.y > 0 && P.airTime < 0.45 && cR < 0.12) contactR = false; // dudaktan ayrılan arka teker: yükselen bisiklet inmiş sayılmaz
    let any = contactF || contactR; const belly = !any && cM > 0.05 && sinceJump > clearT; hung = !any && cM > -0.06 && !airborne && sinceJump > 0.5 && input.pedal && !(input.brake > 0.3) && Math.abs(P.speed) < 1 && P.pitch > -0.2 ? hung + dt : Math.max(0, hung - 2 * dt); if (belly) { any = true; contactF = contactR = true; cF = Math.max(cF, cM); cR = Math.max(cR, cM); } // karın teması (rampa sırtı)
    if (hung > 0.3) heft(); // karnı kenarda asılı kaldı
    P.height = Math.max(0, P.pos.y - hm.y); P.overStairs = hm.solid?.kind === 2; // altında merdiven var (uçarken de)

    if (any) {
      // Yüzey normali: iki teker değiyorsa (inişte öbürü de değmek üzereyse) dingil hattı, değilse değen tekerin çevresi
      let sl; if (rim !== null) sl = rim; else if (contactF && contactR || airborne && Math.min(cF, cR) > -0.16) sl = (hf.y - hr.y) / Math.max(0.3, wb * cp);
      else { // tekerin önündeki uçurum eğim değildir: yalnız ardına bakılır, yoksa bisiklet frende bile kenardan aşağı çekilir. Arkasındaki de değildir: damın kenarına yeni basan teker önüne bakar
        const k = contactF ? 1 : -1, bx = P.pos.x + f.x * hb * cp * k, bz = P.pos.z + f.z * hb * cp * k, h0 = contactF ? hf.y : hr.y, on = ground.height(bx + f.x * 0.3, bz + f.z * 0.3, h0 + 0.35), ard = ground.height(bx - f.x * 0.3, bz - f.z * 0.3, h0 + 0.35);
        const up = h0 - ard, cut = up > 0.1 && Math.abs(up / 2 - (h0 - ground.height(bx - f.x * 0.15, bz - f.z * 0.15, h0 + 0.35))) > up * 0.3; // dik basamak: rampa değildir, hızı yukarı çevirmez
        sl = cut || up > 0.4 && Math.abs(on - h0) < 0.3 ? (Math.abs(on - h0) < 0.3 ? (on - h0) / 0.3 : 0) : contactR || h0 - on > 0.7 ? clamp((h0 - ard) / 0.3, -1.5, 1.5) : clamp((on - ard) / 0.6, -2, 2);
      }
      const yq = Math.max(contactF ? hf.y : -1e9, contactR ? hr.y : -1e9, hm.y) + 0.35, lx = f.z * 0.3, lz = -f.x * 0.3; // sol
      let sb = (ground.height(P.pos.x + lx, P.pos.z + lz, yq) - ground.height(P.pos.x - lx, P.pos.z - lz, yq)) / 0.6; if (Math.abs(sb) > 1.3) sb = 0;
      n.set(-f.x * sl - f.z * sb, 1, -f.z * sl + f.x * sb).normalize();
      const slope = Math.atan(sl), vn0 = -P.vel.dot(n);

      if (airborne) { P.airTime = sinceContact; land(Math.max(0, vn0), slope); if (P.mode !== 'ride') return; slam(Math.max(0, vn0), contactF && contactR ? 0.5 : contactF ? 0.85 : 0.15, true); sinceLand = 0; if (vn0 > 2.6) P.vel.addScaledVector(n, vn0 - 2.6); fwd(); }
      P.airTime = 0; P.spin = P.flip = 0; sinceContact = 0; P.grounded = true; if (sinceJump > 0.35) loose = false;
      const m = contactR ? hr : hf; P.mat = m.mat; P.onStairs = (hf.solid?.kind === 2) || (hr.solid?.kind === 2);
      const [dryK, roll, rough] = SURF[P.mat] || SURF.stone, soak = P.wet = wet ? wet() : 0, gripK = soak ? dryK * wetGrip(P.mat, soak, P.rules.teker, st.wet) : dryK, slippy = soak ? Math.min(1, (SLIDE[P.mat] || 0) + soak * WET_SLIDE[P.rules.teker]) : SLIDE[P.mat] || 0, turnK = (gripK + dryK) / 2; // turnK: ıslakta fren payını yitirir, gidon yarısını: bisiklet gideceği yere yine döner, arkası açılarak

      // Süspansiyon kuvveti yüzey normali boyunca
      const c = contactF && contactR ? (cF + cR) / 2 : (contactF ? cF : cR), sag = tr * 0.28, K = G / sag, w = Math.sqrt(K), vn = P.vel.dot(n);
      let F = Math.max(-hold, K * Math.min(c, tr) - vn * (vn < 0 ? 1.1 : 1.7) * w) * (contactF && contactR ? 1 : 0.8);
      F = Math.min(F, 160); const press = input.press && sinceJump > 0.3;
      // ön teker dudaktan çıktı, arka hâlâ rampada: fırlama hızını koru
      const lip = !up && !contactF && contactR && P.vel.y > 0.8 && P.pitch > 0.08; P.vel.y -= G * dt * (lip ? 0.1 : 1); const e0 = P.vel.length(); P.vel.addScaledVector(n, F * dt);
      if (c > tr) { let up = Math.min(0.08, (c - tr) * (contactF && contactR ? 1 : 0.6)); if (rim !== null) room -= up = Math.min(up, room); P.pos.y += up; const v = P.vel.dot(n); if (v < 0) P.vel.addScaledVector(n, -v); }
      sinceLand += dt; // eğri rampalar hızı yutmaz: süspansiyonun aldığı enerjiyi gidiş yönüne geri ver
      const loss = sinceLand > 0.12 && vn < 0 ? Math.max(0, e0 - P.vel.length()) * 0.92 : 0;

      // Yatay hız: gidiş yönü ve yanal kayma
      t.copy(f).addScaledVector(n, -f.dot(n)).normalize(); s.crossVectors(n, t); // s = sol
      let vf = P.vel.dot(t), vl = P.vel.dot(s); const vN = P.vel.dot(n); if (Math.abs(vf) > 1) vf += Math.sign(vf) * loss; const av = Math.abs(vf);
      const vmax = 6.2 + st.speed * 0.062, acc = 3.1 + st.accel * 0.038;
      // Pedal: güç ayağın bastığı yerde doğar (krank yatayken), dipte söner; hız vuruş vuruş artar. Hızlı virajda derin yatarken çevrilmez, pedal yere çarpar; ağır hızda dar dönerken ve yokuş tırmanırken çevrilir
      P.strike = lerp(0.76, 0.6, smooth(5, 7.5, av)) + 0.4 * smooth(0.05, 0.16, P.pitch); const rise = P.onStairs && P.vel.y > 0.15 && slope > 0.12; climb = rise ? climb + P.vel.y * dt : Math.max(0, climb - (P.onStairs ? 0 : 1.6 * dt)); const tired = P.rules.legs * smooth(0.8, 1.9, climb); // merdiven yukarı kısa sürer: birkaç basamak ayakta çıkılır, sonra bacak yetmez
      const push = input.pedal && !wheelie.away && (av < 3 || Math.abs(P.lean) < P.strike); if (push && !P.brake && !P.pedaling) P.crank = Math.round(P.crank / Math.PI) * Math.PI; P.pedaling = push && !P.brake; // ilk vuruş hep yatay koldan: süzülen sürücünün ayakları yataydır
      if (push && vf < vmax * 1.02) { const up = Math.max(0, G * Math.sin(slope)); vf += (acc * (0.42 + 1.56 * Math.cos(P.crank) ** 2) * (1 - Math.pow(sat(vf / vmax), 3)) * (1 - 0.8 * tired) + (vf < 1.8 * (1 - tired) ? up * 0.95 + 1 : 0)) * dt; } if (tired && vf > 0) vf = Math.max(0, vf - (P.onStairs ? 2.6 * tired : 0) * dt);
      if (input.push > 0 && vf > 0 && vf < input.push) vf = Math.min(input.push, vf + 3.4 * dt); // yardım: transferin istediği hıza son metrelerde asılır
      const brake = clamp(input.brake, 0, 1); P.brake = brake; P.stop = (4 + st.brake * 0.075) * gripK + roll + G * Math.sin(slope);
      bite = brake > bite && av > 1.5 ? Math.min(brake, bite + dt / 0.15) : brake; if (brake < 0.1) { free = true; backing = false; } else if (free) { free = false; backing = brake > 0.5 && av < 0.4; } const pinch = (4 + st.brake * 0.075) * bite * gripK;
      if (backing && !input.pedal && slope > -0.35 && vf <= 0.15 && P.stopT > 0.3) vf = Math.max(vf - 3 * dt, -1.9); else if (brake > 0) vf = Math.sign(vf) * Math.max(0, Math.abs(vf) - pinch * dt); // basılı kalan fren bisikleti yerinde tutar
      P.stopT = brake > 0.5 && vf < 0.15 ? P.stopT + dt : 0; const res = (roll + (0.0046 + rough + P.stair.k * (0.0285 - 0.035 * tr) * (1 - 0.12 * P.stair.calm)) * av * av) * dt; /* hava direnci gerçek bisikletinki kadar: merdivenden kazanılan hız düzlükte hemen erimez. Basamaklar hızı yer: merdiven bisikleti 12-13 m/s'ye dek çeker, daha hızlısını tekerin her basamağa vuruşu geri alır; böylece art arda atlayışların hızı kendiliğinden aynı kalır. Uzun süspansiyon daha az kaptırır; sakin yay (calm) pek az: atlayış zincirinin ritmi parçayla bozulmaz */ vf = Math.abs(vf) < res ? 0 : vf - Math.sign(vf) * res;
      if (wheelie.away) vf = damp(vf, Math.min(vf, 2.4), 3.2, dt); // sürücü ardında koşuyor
      if (scrub > 0) { vf *= Math.exp(-0.41 * dt); scrub -= dt; } // savruk inişin bedeli: toparlanana dek toplam beşte bir
      const wade = sat(-Math.max(hm.y, P.pos.y) / 0.45); if (wade) vf /= 1 + wade * (1.5 + 1.8 * Math.abs(vf)) * dt; // sığ su tekeri tutar: kumsaldan giren bisiklet batmadan durur (rampanın ucunda altı deniz olan bisiklet suda değildir)
      if (!input.pedal && !brake && av < 0.5 && Math.abs(slope) < 0.5) vf = damp(vf, 0, 12, dt);
      const turning = input.pivot && av < 1.7, hang = turning && over(input.pivot * 2.7 * dt, hb, wb, yf, yr); if (hang) vf = Math.max(vf - 9 * dt, -1.1); // önce geri çeker, sonra döner

      const tyre = G * turnK * (0.6 + st.grip * 0.0083) * (1 + clamp(Math.abs(sb) * 1.4, 0, 1.1)), gripA = tyre * (glance > 0 ? 0.4 : 1), share = Math.sqrt(1 - 0.55 * sat(pinch / tyre) ** 2); // share: fren lastiğin tutuşundan pay alır, viraja kalanı
      const dl = clamp(-vl, -gripA * dt, gripA * dt), before = vf * vf + vl * vl; vl += dl; if (av > 1) vf = Math.sign(vf) * Math.sqrt(Math.max(0, before - vl * vl)) * 0.35 + vf * 0.65;
      P.skid = damp(P.skid, Math.max(sat((Math.abs(vl) - 0.7) / 2.5) + (brake > 0.9 && av > 3 && st.brake > 50 && P.mat !== 'asphalt' ? 0.35 : 0), skate * (0.36 + 0.22 * Math.abs(Math.sin(clock * 6.1))), kick * 0.7), 14, dt);
      P.vel.set(0, 0, 0).addScaledVector(t, vf).addScaledVector(s, vl).addScaledVector(n, vN); P.speed = vf;

      // Yön
      const bar = clamp(input.steer, -1, 1), undo = bar * P.steer < 0 || Math.abs(bar) < Math.abs(P.steer); // bırakınca ve ters kırınca daha da çabuk: gidon parmağın ardında kalmaz
      P.steer = damp(P.steer, bar, (undo ? 24 : 18) + st.agility * 0.06, dt);
      const lat = share * G * turnK * (0.62 + st.agility * 0.005 + st.grip * 0.002) * (1 + clamp(Math.abs(sb) * 1.3, 0, 1)), arc = 1 - 0.45 * P.manual, yr0 = arc * Math.min(2.9, lat / Math.max(av, 1.2)) * sat(av / 1.4);
      P.turnMax = arc * Math.min(2.9, lat / Math.max(av, 1.2)); P.hold = Math.min(lat, tyre); P.vmax = vmax; P.pop = Math.sqrt(2 * G * hopHeight(st, gm, P.rules.skill?.hop)) * P.rules.lift; P.hard = (8 + st.susp * 0.042 + st.guard * 0.018) * 1.12 * P.rules.fall * (1 + 0.03 * (P.rules.skill?.landing || 0)); P.stair.calm = sat(st.calm || 0);
      const yawRate = P.steer * yr0 * (vf < -0.1 ? -1 : 1); P.yaw = wrap(P.yaw + yawRate * dt);
      // Arka lastik: gevşek zeminde virajın sınırına gelince salar, tutar, yine salar. Çizilen yol değişmez; bisikletin burnu viraja birkaç derece fazla döner (P.slip), gidon karşılar. Savruk inişte de arka savrulup toparlanır
      const brim = slippy * sat((Math.abs(yawRate) * av / lat - 0.74) / 0.26) * sat((av - 4) / 4); if (brim > 0.3 && skate < 0.12) loosen = true; skate = damp(skate, brim, brim > skate ? 4.5 : 8, dt); if (loosen && skate > 0.22) { loosen = false; bus.emit('skid', { k: brim }); }
      const swing = bite * smooth(0.35, 0.9, Math.abs(P.steer)) * smooth(2.5, 5.5, av); if (swing > 0.5 && kick < 0.2 && !loosen) bus.emit('skid', { k: swing }); kick = damp(kick, swing, swing > kick ? 9 : 6, dt); // frenle kırılan virajda arka birkaç derece dışarı savrulur, gidilen yol gidonu izler
      P.slip = Math.sign(yawRate) * kick * (0.24 + 0.14 * slippy) + Math.sign(yawRate) * skate * (0.1 + 0.05 * sat((av - 7) / 6)) * (1 + 0.35 * Math.sin(clock * 9.7) * Math.sin(clock * 4.1)) + Math.sin(P.wobble * 25) * P.wobble * 0.22;
      if (glance > 0) { glance -= dt; P.yaw = wrap(P.yaw + clamp(wrap(glanceYaw - P.yaw) * 12, -7, 7) * dt); }
      if (turning && !hang) { // önü kapalıyken arka teker üstünde döner
        const rx = P.pos.x - f.x * hb, rz = P.pos.z - f.z * hb; P.yaw = wrap(P.yaw + input.pivot * 2.7 * dt); fwd(); P.pos.x = rx + f.x * hb; P.pos.z = rz + f.z * hb;
      }
      // Yatış niyeti izler, gidonu değil: beden viraja teker dönmeden yatar. Bisikletin ağırlığı vardır: birden değil, hızlanarak yatar, bir yandan öbürüne saniyenin üçte birinde geçer
      const tilt = clamp(Math.atan(vf * bar * yr0 * (vf < -0.1 ? -1 : 1) / G) * 1.05, -0.95, 0.95); const tip = lerp(4.4, 3.5, smooth(5, 11, av)); leanV = clamp((leanV + (tilt - P.lean) * 340 * dt) / (1 + 34 * dt + 340 * dt * dt), -tip, tip); P.lean = clamp(P.lean + leanV * dt, -1, 1);

      // Yunuslama: yüzeye otur; tek tekerde denge modeli söyler (gövde arka tekerin değdiği yerin çevresinde döner), düşük hızda burun düşer
      ctl.hold = !!input.manual && contactR && sinceJump > 0.3; ctl.gas = !!(input.gas ?? input.pedal); ctl.brake = brake; ctl.speed = vf; ctl.mat = P.mat; ctl.stair = P.stair.k; ctl.agile = nimble(gm); ctl.level = P.rules.teker; ctl.skill = P.rules.skill?.wheelie || 0;
      const roof = contactF && !contactR ? 9 : Math.atan2(hf.y - hr.y, wb * cp) - (up ? T1.slope : slope), teker = contactR ? wheelie.step(dt, up && !contactF ? slope : contactF && contactR ? slope : T1.slope, clamp(roof, -0.5, 1.3), ctl) : null; P.manual = T1.k;
      if (teker !== null) { const p0 = P.pitch; P.pitch += clamp(wrap(teker - p0), -7 * dt, 7 * dt); pitchRate = lerp(pitchRate, wrap(P.pitch - p0) / dt, 0.25); P.pos.y += hb * (Math.sin(P.pitch) - sp); const c1 = hb * (Math.cos(P.pitch) - cp); P.pos.x += f.x * c1; P.pos.z += f.z * c1; if (wheelie.away) landLock = 0.12; }
      else if (contactF && contactR) { const p0 = P.pitch; P.pitch = dampAngle(P.pitch, slope, 24, dt); pitchRate = lerp(pitchRate, wrap(P.pitch - p0) / dt, 0.25); }
      else if (hang) P.pitch = dampAngle(P.pitch, Math.max(0, slope), 9, dt); // gidonu kaldırıp çeker
      else if (contactR) { if (av < 3) P.pitch = Math.max(P.pitch - 2.6 * dt, -0.62); else P.pitch -= 0.35 * dt; }
      else P.pitch = dampAngle(P.pitch, slope, 11, dt);

      // Çifte çekiş: arka kalkar
      if (fresh > 0) { if (nosed >= 0 && contactF) { T2.slope = slope; tipUp(nosed, true); } else if (contactF && contactR && vf > MIN_SPEED && slope > STEEP && !T1.on && !wheelie.away && T1.k < 0.1 && !P.onStairs && P.stair.k < 0.1 && sinceJump > 0.3 && landLock <= 0 && Math.abs(vl) < 1.5) { T2.slope = slope; tipUp(0, false); } } nosed = -1;

      // Zıplama
      if (P.onStairs && P.speed > 0) lipT += dt; else { lipT = 0; lipV = P.vel.y; }
      if (P.rules.pop) { if (popT > 0 && landLock <= 0 && sinceJump > 0.3 && sinceLand > 0.02 && !input.brace && !input.leap) { wind(1); popT = 0; } } // inerken basılan bir kare bekler: yardım onu öndeki dudağa saklayabilsin
      else if (input.jump && landLock <= 0 && sinceJump > 0.25) { P.charge = Math.min(1, P.charge + dt / 0.42); jumpHeld = true; } else if (jumpHeld) { jumpHeld = false; wind(P.charge); } else if (popT > 0 && sinceLand < 0.05 && landLock <= 0 && sinceJump > 0.25) { wind(0); popT = 0; } // inmeden az önce basıp bırakan küçük zıplar
      if ((input.hop > 0 || input.leap) && !jumpHeld && landLock <= 0 && sinceJump > 0.3) { if (input.wind) wind(1); else hop(0, input.hop, input.leap, input.clear); }
      if (P.squat > 0) { P.vel.y -= G * 1.5 * dt; if ((P.squat -= dt) <= 1e-6) hop(wound); }
      P.crouch = damp(P.crouch, P.squat > 0 ? 0.9 : press || input.brace ? 0.8 : jumpHeld ? 0.3 + P.charge * 0.65 : 0, jumpHeld || P.squat > 0 ? 26 : 14, dt); if (press) P.vel.y -= G * 0.6 * dt;

      safeT += dt; const q = safe[safe.length - 1]; if (safeT > 0.4 && contactF && contactR && n.y > 0.85 && av > 0.5 && !P.onStairs && P.pos.y > 0.5 && !(q && Math.hypot(P.pos.x - q[0], P.pos.z - q[2]) < 1)) { safeT = 0; safe.push([P.pos.x, P.pos.y, P.pos.z, P.yaw]); if (safe.length > 12) safe.shift(); }
      // Sıkıştı: gitmek istiyor (ya da dar yarıkta iki duvarın ittiği hızı var) ama yeri değişmiyor
      if (Math.hypot(P.pos.x - stuckX, P.pos.z - stuckZ) > 0.3 || !(input.pedal || av > 0.6) || brake > 0.3 || input.pivot) { stuckX = P.pos.x; stuckZ = P.pos.z; stuckT = 0; } else stuckT += dt; P.stuck = stuckT > 1.2;
      P.crank += (P.pedaling ? Math.min(10.5, 3 + av * 0.62) : 0) * dt; // kalkışta dakikada 30, düz yolda 75 devir
      P.from.copy(P.pos); P.fromYaw = P.yaw; topY = P.pos.y; P.takeoffVel.copy(P.vel);
      P.compF = damp(P.compF, sat(cF / trF), 30, dt); P.compR = damp(P.compR, sat(cR / trR), 30, dt);
    } else {
      // Hava
      sinceContact += dt; P.airTime = sinceContact; wheelie.air(dt); P.manual = T1.k; topY = Math.max(topY, P.pos.y);
      if (input.leap && sinceContact < POP && sinceJump > 0.3) hop(0, input.hop, input.leap, input.clear); else if (P.squat > 0) { P.grounded = false; hop(wound); } else if (popT > 0 && P.rules.pop && sinceContact < POP && sinceJump > 0.3 && !input.brace) hop(1); else if (jumpHeld && sinceContact < 0.12) { if (!input.jump || sinceContact > (elde ? 0.1 : 0.02)) hop(P.charge * (input.jump ? 0.75 : 1)); }
      if (heave > 0) { const d = Math.min(dt, heave); P.vel.y += (lerp(heaveA, heaveB, smooth(LONG[0], LONG[1], held)) - P.vel.y) * d / heave + G * d; if (heaveS) { P.vel.x += f.x * heaveS * d / HEAVE; P.vel.z += f.z * heaveS * d / HEAVE; } heave -= dt; P.pitch = Math.max(P.pitch, Math.asin(clamp((P.pos.y + 0.01 - hr.y) / hb, -0.6, NOSE))); noseRate = 1; } // arka teker yerde, gövde onun çevresinde şahlanır
      if (!airborne && heave <= 0 && (sinceContact > 0.07 && (P.height > 0.1 || sinceJump < 0.3))) { airborne = true; cased = false; deckY = 1e9; P.grounded = false; P.spin = P.flip = 0; noseRate += clamp(pitchRate, -1.5, 1.5) * 0.5; predictT = 0; loop = P.pitch; const hopped = sinceJump < 0.35; latchP = (input.pedal && input.pitch < -0.25) || (!hopped && input.brake > 0.3 && input.pitch > 0.25) ? Math.sign(input.pitch) : 0; latchS = !hopped && Math.abs(input.steer) > 0.2 ? Math.sign(input.steer) : 0; bus.emit('takeoff', { pos: P.from.clone(), vel: P.vel.clone(), yaw: P.fromYaw }); }
      P.vel.y -= G * dt * (input.press && P.height < 1.6 && sinceJump > 0.35 && !P.trick ? 2.1 : P.aim.g);
      P.pedaling = false; P.brake = input.brake; P.speed = P.vel.x * f.x + P.vel.z * f.z; P.skid = damp(P.skid, 0, 10, dt); P.charge = jumpHeld ? P.charge : 0;
      if (airborne) {
        predictT -= dt; if (predictT <= 0) { predict(); predictT = every = P.landing?.t > 0.9 ? 0.1 : 0.05; }
        // Pedal, fren ya da virajdan tuşa basılı çıkmak hareket sayılmaz: tuş havada bırakılıp yeniden basılmalı
        if (latchP && Math.sign(input.pitch) !== latchP) latchP = 0; if (latchS && Math.sign(input.steer) !== latchS) latchS = 0;
        const q = st.air / 100, A = P.aim, L = A.on ? A : P.landing, left = A.on ? A.left : timeLeft(), steer = !latchS && Math.abs(input.steer) > 0.2 && input.trick !== 'whip' ? input.steer : 0, dip = fresh > 0 && !input.trick && !T1.on, pit = !dip && !latchP && Math.abs(input.pitch) > 0.25 ? input.pitch : 0; // dip: çifte çekişi tutan ön tekerin üstüne iner
        com.set(0, COM, 0).applyQuaternion(P.quat).add(P.pos);
        const big = P.height > 0.4 || P.airTime > 0.14, back = Math.abs(wrap(P.spin)) > 1.6, tidy = w => Math.max(0.05, left - 0.05 - 0.1 * (1 - Math.min(1, Math.abs(w) / 6)));
        // Tur, inişten önce bitecekse döner (gerekirse biraz hızlanır); yetişmeyecekse yeni tura başlamaz, gövde yalnız yamulur
        // Çubuk beden gibidir: yarım itiş bisikleti o kadar yatırır ve çevirir, bırakınca geri gelir; tur ancak sonuna dek itilip tutulunca başlar
        fullS = Math.abs(input.steer) > FULL ? fullS + dt : 0; fullP = Math.abs(input.pitch) > FULL ? fullP + dt : 0; const settle = smooth(0.1, 0.35, left), sway = input.trick === 'whip' ? 0 : clamp(input.steer, -0.8, 0.8) * settle, nod = dip ? 0 : clamp(input.pitch, -0.8, 0.8) * settle, turning = Math.abs(P.spin) > 0.6, rolling = Math.abs(P.flip) > 0.9;
        let tilt = sway * 0.32, turn = 0; if (steer && big && (fullS > HELD || turning)) {
          const d = Math.sign(steer), base = lerp(5, 8.2, q) * Math.abs(steer), next = (Math.floor((P.spin * d) / Math.PI + 0.12) + 1) * Math.PI, need = (next - P.spin * d) / tidy(spinRate), mid = Math.abs(P.spin * d - (next - Math.PI)) > 0.8;
          if (need < base * 1.6 || mid) turn = d * clamp(need, base, base * 1.6);
        }
        if (turn) spinRate = damp(spinRate, turn, 9, dt);
        else { // gidiş yönüne göre en yakın tam (ya da yarım) tura yumuşak tamamla
          const hv = Math.hypot(P.vel.x, P.vel.z), al = P.aim.on ? wrap(P.aim.yaw - P.fromYaw) : hv > 2 ? wrap(Math.atan2(P.vel.x, P.vel.z) - P.fromYaw) : 0, goal = Math.round((P.spin - al + clamp(spinRate * 0.16, -0.9, 0.9)) / Math.PI) * Math.PI;
          spinRate = damp(spinRate, clamp((goal + al + tilt - P.spin) * 9, -9, 9), 12, dt);
        }
        const sl = L ? clamp(slopeAlong(v3.set(L.nx, L.ny, L.nz), back ? P.yaw + Math.PI : P.yaw), -0.8, 0.8) * (back ? -1 : 1) : -0.25; let roll = 0; tilt = nod * 0.36;
        if (pit && big && (fullP > HELD || rolling)) {
          const d = Math.sign(pit), base = lerp(5.8, 8.4, q) * Math.abs(pit), at = (P.pitch - sl) * d, next = (Math.floor(at / TAU + 0.1) + 1) * TAU, need = (next - at) / tidy(noseRate), mid = at - (next - TAU) > 1;
          if (need < base * 1.65 || mid) roll = d * clamp(need, base, base * 1.65);
        }
        if (roll) noseRate = damp(noseRate, roll, 9, dt);
        else { const near = A.on ? smooth(0.66, 0.3, left) : L ? smooth(0.52, 0.17, left) : 0.2, base = T1.on ? P.pitch : clamp(Math.atan2(P.vel.y, Math.max(4, Math.hypot(P.vel.x, P.vel.z))) * 0.8, -0.62, 0.6) * (back ? -1 : 1); // bisiklet uçuş çizgisini izler, inmeden az önce zemine paralel döner
          const want = lerp(base, sl + (tail && !back ? BALANCE - 0.12 : dip && !back ? -0.36 : 0), near) + tilt, cur = P.pitch, k = Math.round((cur + clamp(noseRate * 0.17, -1.3, 1.3) - want) / TAU) * TAU;
          noseRate = damp(noseRate, clamp((k + want - cur) * 7.5, -10, 10), 11, dt); }
        P.yaw += spinRate * dt; P.spin += spinRate * dt; P.pitch += noseRate * dt; P.flip += noseRate * dt;
        P.steer = damp(P.steer, input.steer * 0.3, 8, dt); P.lean = damp(P.lean, clamp(spinRate * 0.05 + sway * 0.42, -0.45, 0.45), 11, dt); leanV = 0.0001; P.crouch = damp(P.crouch, L && L.t < 0.22 ? 0.05 : 0.35 + Math.min(0.35, Math.abs(noseRate) * 0.06), 9, dt);
        setQuat(); P.pos.copy(com).sub(v3.set(0, COM, 0).applyQuaternion(P.quat)); trickStep(dt, input);
      }
      P.compF = damp(P.compF, 0, 16, dt); P.compR = damp(P.compR, 0, 16, dt);
    }
    if (airborne === false && P.trick) trickStep(dt, input); unswing(dt, input); tally(dt);
    P.airborne = airborne; const wr = gm.wheelR; T1.spin = up && !contactF ? T1.spin * Math.exp(-0.22 * dt) : any ? P.speed : P.speed * 0.9; P.wheelF += T1.spin / wr * dt; // havadaki ön teker dönmeyi sürdürür, yavaş yavaş durur
    P.wheelR += (any && P.brake > 0.9 ? P.speed * 0.4 : P.speed) / wr * dt;
    P.pos.addScaledVector(P.vel, dt); setQuat(); walls(dt); limits();
  }

  /**
   * Affedici çarpma: hızın bir bölümü duvar boyunca kayışa döner, gidiş yönü kısa sürede duvara hizalanır.
   * Sıyırmada hız neredeyse aynen kalır; dik çarpmada üçte biri kalır, bisiklet sallanır.
   */
  function slide(into, hs, much) {
    const tx = -col.nz, tz = col.nx, vt = P.vel.x * tx + P.vel.z * tz, sin = into / Math.max(hs, 0.1);
    // Dik çarpmada yan: önce oyuncunun direksiyonu, yoksa burnun baktığı taraf
    const lean = P.steer * (f.z * tx - f.x * tz) * 1.5 + (f.x * tx + f.z * tz), way = Math.abs(vt) > hs * 0.3 ? Math.sign(vt) : Math.sign(lean + vt * 0.2) || 1;
    const keep = hs * lerp(0.94, 0.36, smooth(0.25, 0.95, sin)), along = lerp(Math.abs(vt), Math.max(Math.abs(vt) * 0.97, keep), much), out = Math.min(0.9, into * 0.12);
    P.vel.x = tx * way * along + col.nx * out; P.vel.z = tz * way * along + col.nz * out;
    // Ağaç, direk gibi ince engelin çevresinden dolanır (yarım sapma), duvarda duvara paralel döner
    const q = col.solid, thin = q && (q.kind === 3 ? q.r : Math.max(q.hw, q.hd)) < 0.7; if (glance > 0 && glanceBy === q) return;
    glance = 0.36 * much; glanceBy = q; glanceYaw = P.yaw + wrap(Math.atan2(P.vel.x, P.vel.z) - P.yaw) * (thin ? 0.5 : 1);
    if (into > 3) P.wobble = Math.max(P.wobble, Math.min(0.42, into * 0.05));
  }

  /**
   * Toprak tepeciğin dik yüzü (atlayışın omzu, setin yanı): ağın yan duvarı yoktur, bisiklet içine girip gözden kaybolurdu. Tekerin çıkabileceğinden yüksek, başın altında kalan toprak yüzdür;
   * yönü çevresindeki açık yanlardan bulunur. Duvar gibi col'a yazar.
   */
  function mound(x, z, y) {
    const lo = y + (airborne ? 0.55 : 0.62); if (ground.height(x, z, y + 1.5, hw) < lo || hw.solid?.kind !== 4) return false; let nx = 0, nz = 0;
    for (let i = 0; i < 8; i++) { const dx = Math.sin(i * 0.7854), dz = Math.cos(i * 0.7854); if (ground.height(x + dx * 0.45, z + dz * 0.45, y + 1.5) < lo) { nx += dx; nz += dz; } }
    let l = Math.hypot(nx, nz); if (l < 0.5) { nx = -P.vel.x; nz = -P.vel.z; l = Math.hypot(nx, nz) || 1; } // çepeçevre toprak: gelinen yana
    col.hit = true; col.nx = nx / l; col.nz = nz / l; col.x = x + col.nx * 0.12; col.z = z + col.nz * 0.12; col.solid = null; return true;
  }
  /**
   * Kısa kalan uçuş (casing): ön teker damı aştı, arka teker ya da gövde damın kenarına alttan değdi. Bisiklet orada durmaz: kenardan seker,
   * arkası birkaç karede dama çıkar, hızının bir payı gider, iniş savruk sayılır.
   */
  const short = () => (airborne || sinceLand < 0.16) && P.speed > 2;
  function clip() { if (cased) return; cased = true; P.vel.x *= 0.88; P.vel.z *= 0.88; P.wobble = 0.5; slam(3.2, 0.15, true); bus.emit('bump', { impact: 2.6, x: P.pos.x - f.x * 0.5, y: P.pos.y - 0.1, z: P.pos.z - f.z * 0.5, nx: -f.x, nz: -f.z, speed: P.speed }); }
  /** Tekerlerin altı: kenarın dik yüzü eğim sayılmaz, damın eğimi geriye uzatılır ve kenarın altında kalan teker ona göre ölçülür. -> damın eğimi (tanjant), kenar yoksa null */
  function ledge(yf, yr, hb, cp) {
    const lim = P.rules.lip, back = 2 * hm.y - hf.y; if (hf.y < yf - 0.25) return null; // ön teker daha damın üstünde değil
    if (hm.y - hr.y > 0.3 && back - hr.y > 0.3) { if (back - yr < lim && back > yr) clip(); if (back - yr < lim) hr.y = back; return (hf.y - hm.y) / (hb * cp); }
    if (hf.y - hm.y < 0.3 || hf.y - P.pos.y > lim) return null; const h = ground.height(P.pos.x + f.x * (hb * cp + 0.4), P.pos.z + f.z * (hb * cp + 0.4), yf + 0.3), k = (hf.y - h) / 0.4; if (Math.abs(k) > 1) return null;
    const m = hf.y + k * hb * cp; if (m > P.pos.y) clip(); hm.y = m; hr.y = Math.max(hr.y, m + k * hb * cp); return -k;
  }
  /** Karnı kenara oturup asılı kalan bisiklet: pedala basan sürücü arkayı kaldırıp öne atlar. */
  function heft() { hung = 0; hop(0, 2.9); P.vel.x = f.x * 2.4; P.vel.z = f.z * 2.4; clearT = 0.12; noseRate = -2.2; }
  /** Damın kenarına yandan değen teker (k: 1 ön, 0 gövde, -1 arka) dama çıkıyorsa kaldırır; -> çıkıyorsa true, o zaman kenar duvar değildir. */
  function mount(k, x, z, base, hb, cp, sp) {
    if (!short()) return false; const lim = P.rules.lip * (k > 0 ? 0.5 : 1), y = ground.height(x - col.nx * 0.42, z - col.nz * 0.42, base + lim + 0.02); if (y < base + 0.05 || y > deckY + 0.08 || k < 1 && P.pos.y + hb * sp < y - STEP) return false; if (deckY > 1e8) deckY = y;
    const up = Math.min(y - base, k ? room * 2 : room), h = k ? up / 2 : up; room -= h; P.pos.y += h; P.pitch += k * up / (2 * hb * cp); P.vel.y = Math.max(P.vel.y, -0.4); noseRate = 0; clip(); setQuat(); return true;
  }
  /** Dik yüzeyler: ön/arka teker ve gövde dairesi. */
  function walls() {
    const hb = geo().wheelbase / 2, cp = Math.cos(P.pitch), sp = Math.sin(P.pitch); fwd();
    for (let k = 1; k >= -1; k--) {
      const ox = f.x * hb * cp * k, oz = f.z * hb * cp * k, wy = P.pos.y + hb * sp * k, base = k ? wy : P.pos.y;
      const body = k === 0, yLo = T1.on && k >= 0 ? P.pos.y - hb * sp + 0.62 : base + (body ? STEP + 0.05 + Math.min(0.32, Math.abs(sp) * hb * 1.2) : P.airborne ? STEP + 0.04 : STEP + (k > 0 ? P.compF : P.compR) * 0.15), r = k ? 0.27 : 0.33;
      for (const src of obstacles ? [ground, obstacles] : [ground]) {
        src.collide(P.pos.x + ox, P.pos.z + oz, r, yLo, base + (body ? 1.5 : 0.75), col); if (!col.hit && !(src === ground && k === (P.speed < 0 ? -1 : 1) && mound(P.pos.x + ox, P.pos.z + oz, base)) || src === ground && mount(k, P.pos.x + ox, P.pos.z + oz, base, hb, cp, sp)) continue;
        const dx = col.x - (P.pos.x + ox), dz = col.z - (P.pos.z + oz); P.pos.x += dx; P.pos.z += dz;
        const into = -(P.vel.x * col.nx + P.vel.z * col.nz); if (into <= 0) continue;
        const hs = Math.hypot(P.vel.x, P.vel.z), R = P.rules, lim = R.wall + stats().guard * 0.024 + (into < hs * 0.75 ? 1.6 : 0); // yandan sıyırma daha affedicidir
        if (into > lim) { P.vel.x += col.nx * into * 1.25; P.vel.z += col.nz * into * 1.25; const low = src === ground && col.solid && col.solid.y1 - base < 0.95; crash(src !== ground ? mark('Hit a car') : low ? mark('Hit an obstacle') : mark('Hit a wall'), into, low ? into * 1.25 : 0, 'wall', k < 0 ? PART.tail : into < hs * 0.6 ? PART.side : PART.front, lim); return; }
        if (R.slide && k >= 0 && into > 1.4) slide(into, hs, R.slide); else { P.vel.x += col.nx * into * 1.12; P.vel.z += col.nz * into * 1.12; }
        if (into > 1.5) bus.emit('bump', { impact: into, x: P.pos.x + ox - col.nx * r, y: base + 0.6, z: P.pos.z + oz - col.nz * r, nx: col.nx, nz: col.nz, speed: hs }); P.rub = 0.12;
        // sıyırınca duvar boyunca döndür
        if (glance > 0) continue; const ta = Math.atan2(P.vel.x, P.vel.z); if (k >= 0 && P.speed > 0.5 && !P.airborne && Math.hypot(P.vel.x, P.vel.z) > 0.6) P.yaw = dampAngle(P.yaw, ta, 9, 1 / 60);
        else if (k > 0 && P.speed > 0) { const side = Math.sign(f.x * col.nz - f.z * col.nx) || 1; if (P.steer) P.yaw += P.steer * 0.02; else P.yaw += -side * 0.006; }
      }
    }
  }
  function limits() {
    const m = 6; if (P.pos.x < BOUNDS.x0 + m || P.pos.x > BOUNDS.x1 - m || P.pos.z < BOUNDS.z0 + m || P.pos.z > BOUNDS.z1 - m) { const x = clamp(P.pos.x, BOUNDS.x0 + m, BOUNDS.x1 - m), z = clamp(P.pos.z, BOUNDS.z0 + m, BOUNDS.z1 - m); if ((P.pos.x - x) * P.vel.x > 0) P.vel.x = 0; if ((P.pos.z - z) * P.vel.z > 0) P.vel.z = 0; P.pos.x = x; P.pos.z = z; }
    const out = Math.min(P.pos.x - BOUNDS.x0, BOUNDS.x1 - P.pos.x, P.pos.z - BOUNDS.z0, BOUNDS.z1 - P.pos.z); if (out < 16 && !edge) { edge = true; bus.emit('edge', {}); } else if (out > 30) edge = false;
    if (P.pos.y < -0.55) { bus.emit('splash', { pos: P.pos.clone() }); respawn(3); }
    if (!Number.isFinite(P.pos.x + P.pos.y + P.pos.z + P.yaw + P.pitch)) { console.error('[fizik] geçersiz durum, geri alınıyor'); P.vel.set(0, 0, 0); P.pos.set(0, 0, 0); P.yaw = P.pitch = 0; respawn(0); }
  }

  /** Yardımın seçtiği yere, yoksa son güvenli noktaya döner; back: kaç kayıt geriden. */
  function respawn(back = 2) {
    const c = P.comeback; if (c?.ok && firm([c.x, c.y, c.z])) { c.ok = false; safe.length = Math.max(0, safe.length - back); place(c.x, c.y, c.z, c.yaw, c.speed); bus.emit('respawn', {}); return; }
    let q = safe.length ? safe[Math.max(0, safe.length - 1 - back)] : [P.from.x, P.from.y, P.from.z, P.fromYaw]; if (!firm(q)) q = home || q; safe.length = Math.max(0, safe.length - back);
    const again = clock - backT < 5 && Math.hypot(q[0] - backX, q[2] - backZ) < 1.5; backT = clock; backX = q[0]; backZ = q[2]; place(q[0], q[1], q[2], q[3] + (again ? Math.PI : 0)); bus.emit('respawn', {}); // aynı yere hemen ikinci kez düşen geriye bakarak döner: suya bir daha yuvarlanmaz
  }

  /** Kazada bisiklet yuvarlanır; sürücü ragdoll'u rider modülündedir. */
  function tumble(dt) {
    unswing(dt, {}); P.crashT += dt; const c = P.crashSpin; P.vel.y -= G * dt; P.pos.addScaledVector(P.vel, dt);
    const g = ground.height(P.pos.x, P.pos.z, P.pos.y + 0.5), side = (Math.abs(P.lean) > 0.12 ? P.lean : c.roll) >= 0 ? 1 : -1, lie = 0.03; // yan yatan bisiklet iki lastiğinin kenarı ve gidon ucu üzerinde durur
    P.compF = damp(P.compF, 0.05, 9, dt); P.compR = damp(P.compR, 0.05, 9, dt); P.crank = dampAngle(P.crank, side > 0 ? 3.9 : 0.76, 5, dt); // alttaki pedal yukarı kalkar, kadroyu yerden kaldırmaz
    if (P.pos.y <= g + lie * Math.min(1, Math.abs(P.lean) / 1.4)) {
      P.pos.y = damp(P.pos.y, g + lie * Math.min(1, Math.abs(P.lean) / 1.4), 25, dt); ground.normal(P.pos.x, P.pos.z, P.pos.y + 0.4, v3); const vn = P.vel.dot(v3); if (vn < 0) P.vel.addScaledVector(v3, -1.25 * vn); const k = Math.exp(-2.6 * dt); P.vel.x *= k; P.vel.z *= k;
      P.pitch = dampAngle(wrap(P.pitch), slopeAlong(v3, P.yaw), 6, dt); c.pitch = 0; const rest = side * LIE - clamp(slopeAlong(v3, P.yaw + Math.PI / 2), -0.6, 0.6); // yamaçta zeminin yan eğimine de yatar
      c.roll += side * 11 * Math.sin(Math.min(1.5, Math.abs(P.lean) + 0.25)) * dt; P.lean += c.roll * dt; if ((P.lean - rest) * side > 0) { P.lean = rest; c.roll = Math.abs(c.roll) > 1.2 ? -0.3 * c.roll : 0; } // devrilirken hızlanır, yere vurur, bir kez seker
      c.yaw -= Math.sign(c.yaw) * Math.min(Math.abs(c.yaw), 2.8 * dt); // sürtünürken kendi çevresinde döner, durunca durur
    } else { P.pitch += c.pitch * dt; const m = Math.max(LIE, Math.abs(P.lean)); P.lean = clamp(P.lean + c.roll * dt, -m, m); }
    P.yaw += c.yaw * dt; ground.collide(P.pos.x, P.pos.z, 0.4, P.pos.y + 0.35, P.pos.y + 1, col); if (col.hit) { P.pos.x = col.x; P.pos.z = col.z; const i = P.vel.x * col.nx + P.vel.z * col.nz; if (i < 0) { P.vel.x -= col.nx * i * 1.4; P.vel.z -= col.nz * i * 1.4; } }
    const sp = Math.hypot(P.vel.x, P.vel.z); P.speed = sp; P.wheelF += (4 + sp) * dt * Math.exp(-P.crashT); P.wheelR += (6 + sp) * dt * Math.exp(-P.crashT); setQuat(); if (P.pos.y < -0.7) P.vel.set(0, 0, 0);
  }

  /** at { x, z }: inilecek yer bellidir (oturma.js). */
  function dismount(at = null) {
    if (P.mode === 'ride') {
      if (!P.grounded || T2.on || Math.abs(P.speed) > 3.5) return false;
      P.bikePos.copy(P.pos); P.bikeYaw = P.yaw; P.bikePitch = P.pitch; fwd(); P.mode = 'walk';
      // sol, sağ, arka: duvara ya da boşluğa denk gelmeyen ilk yan; hiçbiri olmazsa bisikletin yeri
      let x = at ? at.x : P.pos.x, z = at ? at.z : P.pos.z; if (!at) for (const [a, b] of [[0.75, 0], [-0.75, 0], [0, -1.1], [0, 1.1], [0.45, -0.5], [-0.45, -0.5], [0, -0.55], [0, 0.55]]) { const cx = P.pos.x + f.z * a + f.x * b, cz = P.pos.z - f.x * a + f.z * b; const g = ground.height(cx, cz, P.pos.y + 1.1); ground.collide(cx, cz, 0.3, g + 0.4, g + 1.7, col); if (col.hit && Math.hypot(col.x - cx, col.z - cz) > 0.2 || g < P.pos.y - 0.55 || g > P.pos.y + 0.4) continue; /* bankın, balyanın üstüne inilmez */ x = cx; z = cz; break; }
      P.pos.set(x, ground.height(x, z, P.pos.y + 1.1), z); P.vel.set(0, 0, 0); P.pitch = P.lean = P.speed = 0; P.walk.vy = 0; P.walk.speed = 0; bus.emit('mount', { on: false }); return true;
    }
    if (P.mode === 'walk') { const far = Math.hypot(P.pos.x - P.bikePos.x, P.pos.z - P.bikePos.z) > 4 || Math.abs(P.pos.y - P.bikePos.y) > 2.5; if (far) place(P.pos.x, P.pos.y, P.pos.z, P.yaw); else place(P.bikePos.x, P.bikePos.y, P.bikePos.z, P.bikeYaw); bus.emit('mount', { on: true, called: far }); return true; }
  }
  function walkStep(dt, input, camYaw) {
    P.crouch = 0; /* yayanda bu, oturanın tavrıdır (oturma.js) */ const W = P.walk, mx = input.steer, mz = input.moveY, mag = Math.min(1, Math.hypot(mx, mz)), sp = mag * (input.run ? 5.6 : 2.7);
    if (mag > 0.1) { const a = camYaw + Math.atan2(mx, mz), old = P.yaw; P.yaw = dampAngle(P.yaw, a, 10, dt); W.turn = wrap(P.yaw - old) / Math.max(dt, 1e-4); } else W.turn = 0;
    W.speed = damp(W.speed, sp, 9, dt); W.run = input.run && mag > 0.1; fwd(); const vx = f.x * W.speed, vz = f.z * W.speed;
    if (input.jump && W.grounded && !P.walkJump) { W.vy = 4.4; W.grounded = false; } P.walkJump = input.jump;
    W.vy -= G * dt; let x = P.pos.x + vx * dt, z = P.pos.z + vz * dt;
    for (const src of obstacles ? [ground, obstacles] : [ground]) { src.collide(x, z, 0.3, P.pos.y + 0.36, P.pos.y + 1.75, col); if (col.hit) { x = col.x; z = col.z; } }
    const was = W.grounded; if (was) { // dik toprak şev koşarak çıkılmaz
      const d = Math.hypot(x - P.pos.x, z - P.pos.z), up = d > 1e-5 ? (ground.terrainY(x, z) - ground.terrainY(P.pos.x, P.pos.z)) / d : 0; if (up > 0.9 && ground.height(x, z, P.pos.y + 0.4, hm) && !hm.solid) { const k = Math.max(0.12, 1.9 - up); if (k < 1) { x = P.pos.x + (x - P.pos.x) * k; z = P.pos.z + (z - P.pos.z) * k; } }
    }
    const y = P.pos.y + W.vy * dt, g = ground.height(x, z, P.pos.y + 0.4);
    if (y <= g || (was && P.pos.y - g < 0.45 && W.vy <= 0)) { if (!was && W.vy < -5) { P.impact = sat(-W.vy / 12); bus.emit('step', { hard: true }); } P.pos.y = was ? Math.max(damp(P.pos.y, g, 22, dt), g - 0.12) : g; W.vy = 0; W.grounded = true; } else { P.pos.y = y; W.grounded = false; }
    P.pos.x = x; P.pos.z = z; P.vel.set(vx, W.vy, vz); P.speed = W.speed; P.grounded = W.grounded; P.impact = damp(P.impact, 0, 4, dt); ground.height(x, z, P.pos.y + 0.3, hm); P.mat = hm.mat; limits();
  }

  /** Zıplatan parmak bakışa döndü: kurulan zıplama boşa gider, yeni başlamış olan yarıda kesilir ve teker yumuşakça yere değer. */
  function takeBack() {
    jumpHeld = false; P.charge = popT = P.squat = 0; if (P.mode !== 'ride' || sinceJump > 0.45 || !mild) return;
    if (heave > 0) { heave = 0; P.vel.y = Math.min(P.vel.y, 0.3); } else if (airborne && P.vel.y > 0.3) P.vel.y = 0.3; noseRate = Math.min(noseRate, 0);
  }

  return {
    player: P, place, respawn, crash, dismount, clearSafe: () => { safe.length = 0; },
    /** Doldurulan zıplamayı boşa bırakır (araya ekran girdi). */
    letGo: () => { jumpHeld = false; P.charge = popT = P.squat = 0; },
    matrix: (m = new Matrix4()) => m.compose(P.pos, P.quat, v3.set(1, 1, 1)),
    /** dt'yi alt adımlara bölerek ilerletir. */
    step(dt, input, camYaw = 0) {
      if (input.rescue && P.mode === 'ride') respawn(1); if (input.jump && !jumpWas) { popT = POP; held = 0; } else popT -= dt; if (input.jump || input.hold) held += dt; jumpWas = !!input.jump; const k = Math.max(1, Math.ceil(dt * 120)), h = dt / k;
      if (input.undo) takeBack();
      if (dt > 0) for (let i = 0; i < k; i++) { if (P.mode === 'ride') ride(h, input); else if (P.mode === 'crash') tumble(h); else walkStep(h, input, camYaw); }
    },
  };
}
