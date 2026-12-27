/** Bisikletin kurulması: ölçü setine göre paket parçalarını yerine koyar, boruları, gidonu, tekerleri ve kabloları üretir. */
import * as THREE from 'three';
import { BONE, makeSpec } from './bike-spec.js';
import { Builder, Soup } from './builder.js';
import { ChainPath, cableSoup, chainSoup } from './flex.js';
import { kitOf } from './bike-kit.js';
import { mechPackName } from './drive-kit.js';
import { STYLE } from './paint.js';
import { NATIVE_DISC, discPart, discSize } from './disc-kit.js';
import { shockParts } from './shock-kit.js';
import { brakeParts } from './brake-kit.js';
import { FORKS, forkBody, forkSwap } from './fork-kit.js';
import { FLEX } from './model-material.js';
import { sideMap } from './livery.js';
import { pack } from './packs.js';
import { frames, tube } from './tubes.js';
import { finish } from '../core/slice.js';
import { EK, extras } from './ek-kit.js';
import { wheelSteps } from './wheel.js';

export const PEDAL = { x: 0.1405, top: 0.0125 };
/** Kadro paketinden gelen fabrika parçaları (kendi selesi, gidon yazısı): dükkândan renklisi alınınca ağ yeniden kurulur. */
export const ownParts = (item, set) => { const F = pack(item.id); return ((F.has('sele') || kitOf(item).sung) && !set.saddle?.color ? 's' : '') + (F.has('gidonYazi') && !set.bar?.color ? 'g' : ''); };
/** Tezgâhtaki kadroda eksik yuvanın götürdükleri: çatal gelmeden gidon ve ön teker, teker gelmeden aktarma ve diskler takılmaz. Ekler (ek-kit.js) biten bisiklete takılır. */
const GONE = { fork: ['fork', 'bar', 'grips', 'lever', 'kokpit', 'saddle', 'diskF', 'kalF', 'tekerF', 'hortum', 'telF'], shock: ['shock'], rims: ['rims', 'diskF', 'diskR', 'tekerF', 'tekerR', 'drive', 'mech', 'pedals', 'telF', 'telR'], brakes: ['lever', 'kalF', 'kalR', 'hortum', 'hortumR'] };
/** Arka kaliperin bağlandığı ayak: bu kadrolarda gövdeye değil kaliperin arkasına dayanır, fren takılmadan havada kalır. [y, y, z, z, x] kutusundaki üçgenler frenle gelir. */
const FOOT = { poyraz: [0.400, 0.439, -0.611, -0.576, 0.058], boran: [0.419, 0.457, -0.623, -0.588, 0.058], kasirga: [0.406, 0.447, -0.668, -0.641, 0.063] };
/** Naylon pedalın gövdesi pedalın rengini alır (pakette siyah plastik yazılıdır). */
const NYLON = { plastic: 'pedal' }, SHELL = { ano: 'gobek' };
const V = (...p) => new THREE.Vector3(...p), M4 = () => new THREE.Matrix4(), at = (x, y, z) => M4().makeTranslation(x, y, z), MIRROR = M4().makeScale(-1, 1, 1), smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** x, y, z eksenleri ve başlangıç noktasından matris. */
const basis = (x, y, z, p) => M4().makeBasis(x, y, z).setPosition(p);

/** Çatal yerel çerçevesi: x sol, y direksiyon ekseni yukarı, z ileri; başlangıç, eksenin dingil hizası. */
export const forkMatrix = o => basis(V(1, 0, 0), V(0, ...o.up), V(0, ...o.fwd), V(0, ...o.S0));

/** Gidon (çatal yerelinde, sol yarı): kelepçe düz, sonra yükselir, uçlar 8° geri ve 5° yukarı. -> { pts, y, z, half: [[x, y, z]...], end, w } */
export function barCurve(o) {
  const y = o.barY, z = o.geo.stem, r = o.rise, w = o.geo.bars / 2, x1 = 0.132 + Math.max(0, r - 0.03) * 0.25, back = Math.tan(0.14), up = Math.tan(0.087), half = [];
  for (const x of [0, 0.018, 0.034, 0.055, 0.078, 0.102, x1, 0.165, 0.22, w - 0.12, w - 0.06, w]) half.push([x, y + r * smooth(0.034, x1, x) + up * Math.max(0, x - x1 * 0.75), z - back * Math.max(0, x - 0.09)]);
  return { half, y, z, w, pts: [...half].reverse().concat(half.slice(1).map(p => [-p[0], p[1], p[2]])) };
}
/** Gidonun sol yarısında, uçtan d kadar içerideki nokta ve dışa dönük yön. */
function onBar(B, d) { const c = B.curve || (B.curve = new THREE.CatmullRomCurve3(B.half.map(p => V(...p)), false, 'centripetal')), L = c.getLength(), u = Math.max(0, 1 - d / L); return { p: c.getPointAt(u), t: c.getTangentAt(u) }; }

/** Kaliperin çatal/araç çerçevesindeki yeri: disk düzleminde a açısında, balata merkezi r uzaklığında. */
function caliperAt(axle, x, a, r) { const u = V(0, Math.sin(a), Math.cos(a)); return basis(V(1, 0, 0), u, V(0, -Math.cos(a), Math.sin(a)), V(x, axle[0] + u.y * r, axle[1] + u.z * r)); }

/** Teker ağları bisikletten bisiklete ortaktır (aynı lastik, çap ve göbek): dükkânda gezinirken yeniden kurulmaz. */
const WHEELS = new Map(), KEEP = 6;
function* wheel(R, o) {
  const k = [R, o.tire.tread, o.tire.knob, o.level, o.bold, o.seed, o.ids.wall, o.ids.spoke, o.deep, o.decal, ...Object.values(o.hub)].join(); let s = WHEELS.get(k); if (s) { WHEELS.delete(k); WHEELS.set(k, s); return s; }
  s = (yield* wheelSteps(R, o)).trim(); yield; WHEELS.set(k, s); if (WHEELS.size > KEEP) WHEELS.delete(WHEELS.keys().next().value); return s;
}

export const assemble = (...a) => finish(assembleSteps(...a));
/**
 * Aynısı, üreteç olarak (core/slice.js): parça parça kurar, arada durabilir. set: takılan parçalar (data/parts.js); fren ve lastik hep verilir, verilmeyen öteki parçalar bisikletin kendisininkidir. shadow: gölge haritasına çizilen sade kopyanın düzeyi.
 * far: o kopyanın parçaları uzaktan bakışta ekrana da çizilir (geometry.userData.far). Dizin sırası: ayrıntılı parçalar | tekerler | sade boru, kablo, zincir | sade parçalar | yalnız gölge;
 * yakın = ilk iki öbek, uzak = 2-4. öbekler: tekerler ortaktır, geçişte yazı ve teller kıpırdamaz.
 */
export function* assembleSteps(item, set, level, { shadow = 0, flex = true, far = false } = {}) {
  const { brake, tire, bar } = set, o = makeSpec(item, set), kit = kitOf(item, set), F = pack(item.id), P = { fork: pack(o.fork.pack), cock: pack('cockpit'), drive: pack('drive'), brake: pack('brakes'), disc: pack('disk') }, b = new Builder(F.mats), ids = b.id, stop = brakeParts(brake), damp = o.fs && shockParts(item, o.shockId, set.shock); if (set.missing?.length) b.hide = new Set(EK.concat(set.missing.flatMap(k => GONE[k])));
  const fm = P.fork.meta[o.forkId] || {}, S = sideMap(o, fm.leg), print = o.fork.print ? S.leg : S.fork, side = { uv: S.frame }, FM = forkMatrix(o), inFork = m => FM.clone().multiply(m), top = o.a2c + o.head, T = V(), size = discSize(item, brake, set.rotor), rotorR = Math.max(size, NATIVE_DISC), rf = o.fork.hub - 0.0165, rr = o.hub - 0.0165;
  const soup = (fn, opt) => { const s = new Soup(); fn(s); b.soup(s, opt); };

  // --- Sele: borunun ekseni kadrodan gelir, sele o eksene oturur (sürücünün oturduğu nokta da budur)
  const fm0 = { post: { r: 0.0157, top: [0, o.seat[0] - 0.12, o.seat[1] + 0.03], dir: [0, 0.97, -0.243] }, shock: { body: 'P6', pig: 0 }, caliper: 0.3, caliperBone: 'frame', ...F.meta }, post = fm0.post, tilt = kit.tilt, ct = Math.cos(tilt), st = Math.sin(tilt), H = 0.045, k = (o.seat[0] - H * ct - post.top[1]) / post.dir[1], clampP = [post.top[1] + post.dir[1] * k, post.top[2] + post.dir[2] * k]; o.seat = [clampP[0] + H * ct, clampP[1] - H * st];
  const seatM = basis(V(1, 0, 0), V(0, ct, -st), V(0, st, ct), V(0, ...o.seat)).scale(V(0.45 + 0.55 * (kit.short || 1), 1, kit.short || 1)); // short: küçük tekerli kadroda selenin arkası lastiğe değmesin; eni de biraz daralır, mantar gibi durmaz
  // --- Gidon boğazı ve gidonun yeri
  const stemY = top + (o.dual ? (fm.topY ?? 0.037) : 0.0078 + (kit.spacer ?? 0.006)); o.barY = stemY + 0.022; const BC = barCurve(o);

  function* parts(lv) {
    const put = (p, name, opt) => p.has(name) ? b.part(p, name, lv, opt) : miss(name);
    b.of('frame'); const taco = kit.taco && b.hide?.has('drive') ? (y, z) => { const v = y - o.bb[0], u = z - o.bb[1], r = Math.hypot(u, v); return r > 0.044 && r < 0.08 && v < 0 && u > -0.03; } : null; /* kadronun ağındaki darbe siperi aynayla gelir */ const f = b.hide?.has('kalR') && FOOT[item.id], foot = f && ((y, z, x) => x > f[4] && y > f[0] && y < f[1] && z > f[2] && z < f[3]); for (const n of ['frame', 'arm', 'stay', 'rock']) if (F.has(n)) { put(F, n, { bone: BONE[n], ...side, ...(n === 'frame' && taco ? { but: taco } : n === 'stay' && foot && { but: foot }) }); yield; } b.sub('drive'); if (F.has('kol')) put(F, 'kol', { bone: BONE.crank }); yield;
    b.of('fork');
    // Çatal; kadronun kendi tamponu ile çamurluğu yalnız fabrika çatalına oturur
    if (F.has('fender') && o.fork === FORKS[forkBody(o.id)] && !set.fender?.model) { if (F.has('bumper')) put(F, 'bumper', { bone: BONE.steer }); put(F, 'fender', { bone: BONE.lowers }); }
    // Çatal
    const swap = forkSwap(o.fork), legs = (x, y, z, nx, mat) => mat === 'lowers' ? print(x, y, z, nx) : mat === 'leg' ? S.blank : null; const kendi = F.has('masa') && !set.fork?.body; if (kendi) put(F, 'halka', { m: inFork(at(0, o.a2c, 0)), bone: BONE.steer }); put(kendi ? F : P.fork, kendi ? 'masa' : o.forkId + '.lowers', { m: FM, bone: BONE.lowers, swap, warp: o.legs ? o.leg : null, uv: legs }); put(kendi && F.has('tac') ? F : P.fork, kendi && F.has('tac') ? 'tac' : o.forkId + '.crown', { m: inFork(at(0, o.a2c, 0)), bone: BONE.steer, swap, uv: legs }); if (o.dual) put(P.fork, o.forkId + '.top', { m: inFork(at(0, top, 0)), bone: BONE.steer, swap, uv: legs }); if (P.fork.has(o.forkId + '.yazi') && (set.fork?.line || o.fork.print[1]) === 'ultimate') { const u = S.legInk; put(P.fork, o.forkId + '.yazi', { m: FM, bone: BONE.lowers, swap, warp: o.legs ? o.leg : null, uv: () => u }); } yield;
    b.of('shock');
    // Amortisör
    if (o.fs) { const { e0, e1, n } = shockLay(o, fm0.shock, damp.seat), { seat0, seat1, len } = damp.seat, dir = V(0, e1[0] - e0[0], e1[1] - e0[1]).normalize(), pig = fm0.shock.pig || 1, z = V().crossVectors(V(1, 0, 0), dir), s = (z.z * pig >= 0 ? 1 : -1), A = basis(V(s, 0, 0), dir, z.clone().multiplyScalar(s), V(0, ...e0)), dn = dir.clone().negate(), z2 = V().crossVectors(V(1, 0, 0), dn), B = basis(V(1, 0, 0), dn, z2, V(0, ...e1));
      put(damp.P, damp.body, { m: A, bone: BONE.shockA }); put(damp.P, damp.shaft, { m: B, bone: BONE.shockB }); if (F.has('yoke')) put(F, 'yoke', { bone: BONE.shockB, ...side });
      const wire = damp.spring && { m: A.clone().multiply(at(0, seat0, 0)).scale(V(1, (n - seat0 - seat1) / len, 1)), bone: BONE.spring }; if (wire) put(damp.P, damp.spring, wire);
      for (const [sign, [y, z, round]] of damp.signs) put(damp.P, sign, { m: (round ? A.elements[5] > 0 : A.elements[9] < 0) ? A.clone().multiply(at(0, 2 * y, 2 * z)).scale(V(1, -1, -1)) : A, bone: BONE.shockA }); // hazne altta duruyorsa baskı yerinde yarım tur döner, baş aşağı okunmaz; çevre boyunca okunan (round) gövdenin gözü alttaysa döner
      if (damp.print) put(damp.P, damp.print, damp.ink ? { ...wire, swap: { label: damp.ink } } : { m: A, bone: BONE.shockA }); }
    yield;
    b.of('drive');
    // Aktarma
    const bb = [-o.chainX, o.bb[0], o.bb[1]], ax = [-o.chainX, o.axleR[0], o.axleR[1]]; put(mechPack(kit.crank), kit.crank, { m: at(0, o.bb[0], o.bb[1]), bone: BONE.crank, swap: kit.eye }); put(F.has(kit.ring) ? F : P.drive, kit.ring, { m: at(...bb), bone: BONE.crank }); if (kit.guide) put(P.drive, kit.guide, { m: at(...bb), bone: BONE.frame }); b.of('mech'); put(F.has(kit.cass) ? F : P.drive.has(kit.cass) ? P.drive : pack('aktarici'), kit.cass, { m: at(...ax), bone: BONE.wheelR , swap: kit.silver });
    if (kit.mech) { const M = F.has(kit.mech + '.body') ? F : mechPack(kit.mech), swap = M === F ? null : kit.skin, body = { m: at(...ax), bone: !o.fs ? BONE.frame : o.axleOn === 'arm' ? BONE.arm : BONE.stay, swap }; put(M, kit.mech + '.body', body); if (kit.print && M.has(`${kit.mech}.${kit.print}`)) put(M, `${kit.mech}.${kit.print}`, body); put(M, kit.mech + '.cage', { m: at(...ax), bone: BONE.cage, swap }); }
    const face = mechPack(kit.crank).meta[kit.crank]?.face ?? P.drive.meta.face ?? 0.0855; b.of('pedals'); for (const e of [1, -1]) { const m = at(e * face, o.bb[0], o.bb[1] + e * o.crank); if (e < 0) m.multiply(MIRROR); put(P.drive, kit.pedal, { m, bone: e > 0 ? BONE.pedalL : BONE.pedalR, swap: kit.pedal === 'pedal_comp' ? NYLON : null }); }
    yield;
    // Kokpit
    b.of('bar'); put(P.cock, kit.stem, { m: inFork(at(0, stemY, 0)), bone: BONE.steer }); if (F.has('far')) put(F, 'far', { m: inFork(at(0, stemY, 0)), bone: BONE.steer }); if (F.has('gidonYazi') && !set.bar?.color) put(F, 'gidonYazi', { m: FM, bone: BONE.steer });
    b.of('saddle'); const mine = F.has('sele') && !set.saddle?.color; put(mine ? F : P.cock, mine ? 'sele' : kit.saddle, { m: kit.sung && !set.saddle?.color ? seatM.clone().scale(V(1, kit.sung, 1)) : seatM, bone: BONE.seat });
    const G = gripFrame(BC, 0.134), C = leverFrame(o, BC, 0.134 + 0.030), X = leverFrame(o, BC, 0.134 + 0.058), both = (p, l, r, m, bones, swap) => { put(p, l, { m: inFork(m), bone: bones[0], swap }); put(p, r, { m: inFork(MIRROR.clone().multiply(m)), bone: bones[1], swap }); }, fix = [BONE.steer, BONE.steer];
    b.of('grips'); const elim = F.has('elcik') && !set.grips?.color; both(elim ? F : P.cock, ...Array(2).fill(elim ? 'elcik' : kit.grip), G, fix); b.of('brakes'); b.sub('lever'); both(stop.L, stop.body, stop.body, C, fix, stop.swap); if (stop.print) both(stop.L, ...stop.print, C, fix); both(stop.L, stop.blade, stop.blade, C, [BONE.leverL, BONE.leverR], stop.swap); b.of('mech').sub('kokpit'); if (!o.bare) put(kit.pod ? pack('aktarici') : P.cock, kit.pod ? 'pod' : 'shifter', { swap: kit.pod && !kit.swapped ? { lever: 'steel' } : kit.pod ? { lever: 'mechC' } : null, m: inFork(MIRROR.clone().multiply(X)), bone: BONE.steer }); b.of('drive').sub('kokpit'); if (o.dropper) put(P.cock, 'dropper', { m: inFork(X), bone: BONE.steer });
    yield;
    b.of('rotor');
    // Frenler ve göbekler
    const thin = m => (size < 0.19 ? m.scale(V(1, 0.93, 0.93)) : m), own = F.has('disk') && !set.rotor?.price && size === NATIVE_DISC, disc = (x, axle, bone) => put(own ? F : P.disc, own ? 'disk' : discPart(set.rotor, size), { m: thin(at(x, axle[0], axle[1])), bone }), rc = rotorR / 2 - 0.0075;
    b.sub('diskF'); disc(rf, o.axleF, BONE.wheelF); b.sub('diskR'); disc(rr, o.axleR, BONE.wheelR);
    b.of('brakes'); const cf = inFork(caliperAt([0, o.rake], rf, fm.caliper ?? 2.39, rc)), cr = caliperAt(o.axleR, rr, fm0.caliper, rc); b.sub('kalF'); put(stop.K, stop.cal, { m: cf, bone: BONE.lowers, swap: stop.calSwap || stop.swap }); b.sub('kalR'); put(stop.K, stop.cal, { m: cr, bone: BONE[fm0.caliperBone] ?? BONE.frame, swap: stop.calSwap || stop.swap });
    if (rotorR > NATIVE_DISC + 0.001) { b.sub('kalF'); put(P.brake, 'adapter_220', { m: cf, bone: BONE.lowers }); b.sub('kalR'); put(P.brake, 'adapter_220', { m: cr, bone: BONE[fm0.caliperBone] ?? BONE.frame }); }
    b.of('rims').sub('tekerF'); put(P.brake, 'hubF_' + (o.fork.hub > 0.052 ? 110 : 100), { m: at(0, ...o.axleF), bone: BONE.wheelF, swap: SHELL }); b.sub('tekerR'); put(P.brake, kit.hubR, { m: at(0, ...o.axleR), bone: BONE.wheelR, swap: kit.hubC && !set.hub?.color ? { ano: 'hubC' } : SHELL }); const af = 'axleF_' + (o.fork.hub > 0.052 ? 110 : 100); if (P.brake.has(af)) b.of('fork') && put(P.brake, af, { m: at(0, ...o.axleF), bone: BONE.lowers });
    extras(b, { o, set, F, BC, FM, seatM, stemY }, lv); return { C, X, cf, cr, face };
  }
  const R = yield* parts(level); yield;

  // --- Düz borular (iç borular, gidon borusu, gidon, sele borusu), kablolar ve zincir
  const seal = o.leg(fm.sealTop ?? o.a2c - 0.2), y0 = seal - o.geo.travelF * 0.25 - 0.02, y1 = o.dual ? top + (fm.legTop ?? 0.028) : o.a2c + (fm.legTop ?? -0.012), lm = stop.meta, chain = flex ? new ChainPath(o) : null;
  function* lines(lv) {
    const L = (a, b, c, d) => [a, b, c, d][lv], n = L(40, 26, 14, 8);
    b.of('fork');
    soup(s => { s.mat = ids.stanchion; if (!o.fork.usd) for (const e of [1, -1]) s.rod([e * o.legX, y0, o.legZ], [e * o.legX, y1, o.legZ], o.stanchion, o.stanchion, n); if (o.ring1 && !set.fork?.body) { s.mat = b.own('knobB'); const y = o.a2c - o.fork.gap - 0.0005; s.rod([o.legX, y - 0.0042, o.legZ], [o.legX, y, o.legZ], o.stanchion + 0.0030, o.stanchion + 0.0030, n, { caps: true }); } s.mat = ids.ano; s.rod([0, o.a2c + 0.004, 0], [0, stemY + 0.002, 0], 0.0152, 0.0152, L(28, 18, 10, 6)); if (!o.dual && stemY - top > 0.009) { s.mat = ids.ano; s.lathe([[0, 0]], 1); } }, { m: FM, bone: BONE.steer });
    b.of('bar');
    soup(s => { s.mat = ids.bar; const Fr = frames(BC.pts, L(72, 44, 26, 14), { ref: [0, 1, 0] }), w = BC.w; tube(s, null, t => { const x = Math.abs(t * 2 - 1) * w; return 0.0111 + (0.0175 - 0.0111) * (1 - smooth(0.034, 0.125, x)); }, { F: Fr, sides: L(22, 14, 9, 6), caps: true });
      if (bar?.brace) { // üst çubuk: iki dirseğin arasında, ortasında köpük yastık
        const x1 = 0.132 + Math.max(0, o.rise - 0.03) * 0.25, x = 0.034 + (x1 - 0.034) * 0.6, y = BC.y + o.rise * 0.648, t = 1.44 * o.rise / (x1 - 0.034), d = 0.007 / Math.hypot(1, t), n = L(14, 10, 7, 5); s.rod([-x, y, BC.z], [x, y, BC.z], 0.0055, 0.0055, n);
        s.mat = ids.ano; for (const e of [1, -1]) s.rod([e * (x - d), y - d * t, BC.z], [e * (x + d), y + d * t, BC.z], 0.0158, 0.0158, n, { caps: true }); s.mat = ids.pad; s.rod([-0.04, y, BC.z], [0.04, y, BC.z], 0.0125, 0.0125, n, { caps: true });
      } }, { m: FM, bone: BONE.steer });
    b.of('frame');
    soup(s => {
      const D = V(...post.dir), T0 = V(...post.top), up = T0.clone().addScaledVector(D, k), q = p => [p.x, p.y, p.z], sides = L(28, 18, 10, 6); s.mat = ids.post;
      if (o.dropper) { const c = T0.clone().addScaledVector(D, Math.min(0.075, k * 0.4)); s.rod(q(T0.clone().addScaledVector(D, -0.022)), q(c), post.r, post.r, sides); s.mat = o.up ? ids.post : ids.stanchion; s.rod(q(c), q(up), post.r - 0.0026, post.r - 0.0026, sides); if (P.cock.has('collar')) b.part(P.cock, 'collar', lv, { m: basis(V(1, 0, 0), D, V().crossVectors(V(1, 0, 0), D), c), bone: BONE.frame }); }
      else s.rod(q(T0.clone().addScaledVector(D, -0.022)), q(up), post.r, post.r, sides);
    }, { bone: BONE.frame }); yield;
    // Kırılınca görünen yüzler (game/kirik.js); sağlam bisiklette hepsi borunun içindedir: furş borusunun iki ağzı, iç boruların dibi, alt bacakların ağzı, sele borusunun tepesi
    const n1 = L(20, 14, 10, 6), disc = (s, x, y, z, e, r0, r1, m) => { s.mat = m; const a = [], c = [], o0 = r0 ? 0 : s.v(x, y, z, 0, e, 0); for (let i = 0; i < n1; i++) { const q = i / n1 * Math.PI * 2, u = Math.cos(q), v = Math.sin(q); a.push(s.v(x + u * r1, y, z + v * r1, 0, e, 0)); if (r0) c.push(s.v(x + u * r0, y, z + v * r0, 0, e, 0)); } for (let i = 0; i < n1; i++) { const j = (i + 1) % n1; if (r0) s.face(a[i], a[j], c[j], c[i]); else if (e > 0) s.tri(o0, a[j], a[i]); else s.tri(o0, a[i], a[j]); } }, D1 = V(...post.dir);
    b.of('frame'); soup(s => { for (const [y, e] of [[o.a2c + 0.003, -1], [top - 0.003, 1]]) { disc(s, 0, y, 0, e, 0.0165, 0.0215, ids.stanchion); disc(s, 0, y - e * 0.004, 0, e, 0, 0.0170, ids.ano); } }, { m: FM, bone: BONE.frame });
    soup(s => disc(s, 0, 0, 0, 1, 0, (post.r - (o.dropper ? 0.0026 : 0)) * 0.98, ids.ano), { m: basis(V(1, 0, 0), D1, V().crossVectors(V(1, 0, 0), D1), V(...post.top).addScaledVector(D1, k)), bone: BONE.frame });
    if (!o.fork.usd) { b.of('fork'); soup(s => { for (const e of [1, -1]) disc(s, e * o.legX, y0, o.legZ, -1, 0, o.stanchion, ids.ano); }, { m: FM, bone: BONE.steer }); soup(s => { for (const e of [1, -1]) disc(s, e * o.legX, seal - 0.004, o.legZ, 1, 0, o.stanchion * 0.985, ids.ano); }, { m: FM, bone: BONE.lowers }); }
    b.of('frame'); // sonrası (kablolar) çatalın değildir: çatalın dükkân resminde boşlukta kablo durmasın
    if (chain) { hoses(b, o, { F, R, FM, BC, lm, cable: stop.cable, level: lv, L, ids, seal, fm, mech: kit.mech, wired: !o.bare && !kit.pod }); yield; b.of('chain').sub('drive').soup(chainSoup(chain.N, lv, set.chain?.inner ? { ...ids, chainI: b.own('chainI') } : ids), { bone: FLEX.chain }); yield; }
  }
  yield* lines(level); const from = b.ni;
  // --- Tekerler (gölge kopyası istenmeyen düzey 2 düşük ayarın vitrinidir: teller kalın)
  const tyre = function* (name, Rw, axle, bone, seed) { b.of('wheels').sub(bone === BONE.wheelR ? 'tekerR' : 'tekerF'); if (b.off) return; b.soup(yield* wheel(Rw, { tire, hub: P.brake.meta.hub?.[name] || { fl: 0.022, fr: -0.028, rl: 0.027, rr: 0.027 }, art: ART, deep: set.rim?.deep || 0, decal: !!set.rim?.decal, tag: !set.rim?.decal && STYLE[item.id]?.tag && b.own('tag'), label: !set.rim?.decal && !!STYLE[item.id]?.rimTag, tagLen: STYLE[item.id]?.tagLen, level, bold: level === 2 && !shadow, ids: bone === BONE.wheelR ? { ...ids, ...(tire.rear && { wall: b.own('wallR') }), ...(STYLE[item.id]?.spokeR && { spoke: b.own('spokeR') }) } : ids, seed: (seed + (kit.roll || 0)) * Math.PI / 4 }), { m: at(0, ...axle), bone }); yield; };
  yield* tyre('hubF_' + (o.fork.hub > 0.052 ? 110 : 100), o.R, o.axleF, BONE.wheelF, 6); yield* tyre(kit.hubR, o.Rr, o.axleR, BONE.wheelR, 6); // 6: sibop ve marka yazısı dükkânda altta durur
  const main = b.ni; let end = main; if (far) yield* lines(shadow);
  if (shadow) { b.shadow(); yield* parts(shadow); end = b.ni; b.sub('fork'); soup(s => { s.mat = 0; for (const e of [1, -1]) s.rod([e * o.legX, y0, o.legZ], [e * o.legX, y1, o.legZ], o.stanchion, o.stanchion, 4); tube(s, null, () => 0.013, { F: frames(BC.pts, 8), sides: 4 }); }, { m: FM, bone: BONE.steer }); for (const [Rw, a, bone] of [[o.R, o.axleF, BONE.wheelF], [o.Rr, o.axleR, BONE.wheelR]]) b.sub(bone === BONE.wheelR ? 'tekerR' : 'tekerF') && soup(s => { s.mat = 0; s.lathe([[-0.02, Rw - 0.05, -0.7, -0.7], [-0.028, Rw - 0.03, -1, 0], [0, Rw, 0, 1], [0.028, Rw - 0.03, 1, 0], [0.02, Rw - 0.05, 0.7, -0.7], [-0.02, Rw - 0.05, 0, -1]], 20); }, { m: at(0, ...a), bone }); }

  // --- Durağan ölçüler: sürücünün tuttuğu noktalar, kol mafsalları
  const geometry = yield* b.pour(), G = geometry.userData; G.dark = G.main; if (far) { G.main = main; G.far = [from, end - from]; geometry.setDrawRange(0, main); }
  const g = gripPoint(BC, 0.068).applyMatrix4(FM), pv = V(...(lm.pivot || [0.01, 0, 0.03])).applyMatrix4(R.C).applyMatrix4(FM), an = V(...(lm.axis || [0, 1, 0])).transformDirection(R.C).transformDirection(FM), pull = lm.pull ?? 0.28;
  return {
    o, geometry, mats: b.mats, chain, forkLen: seal, pedal: { x: R.face + 0.055, top: PEDAL.top }, shock: o.fs ? shockLay(o, fm0.shock, damp.seat) : null, lever: { pL: pv, pR: pv.clone().setX(-pv.x), aL: an, aR: V(an.x, -an.y, -an.z), pull },
    rest: { gripL: g, gripR: g.clone().setX(-g.x), seat: V(0, ...o.seat), bb: V(0, ...o.bb), head: V(0, ...o.head1), axis: V(0, ...o.up), H: V(0, ...o.S0), Z: V(0, 0, 1), /* gece lambaları: gidonda boğazın solu, sele borusunun arkası */ lamp: V(0.052, BC.y + 0.001, BC.z).applyMatrix4(FM), tail: V(0, -0.088, -0.018).applyMatrix4(seatM) },
  };
}
import { ART } from './livery.js';
const missed = new Set(), miss = n => { if (!missed.has(n)) { missed.add(n); console.warn('model parçası yok:', n); } };
const gripPoint = (B, d) => onBar(B, d).p.clone();
/** Elcik: eksen +x dışa, iç uç x=0. d: iç ucun gidon ucundan uzaklığı. */
function gripFrame(B, d) { const { p } = onBar(B, d), e = onBar(B, 0.002).p, x = e.clone().sub(p).normalize(), y = V(0, 1, 0).addScaledVector(x, -x.y).normalize(); return basis(x, y, V().crossVectors(x, y), p); }
/** Fren kolu: +x dışa, +z yatayın 24° altına bakar (araç çerçevesinde). */
function leverFrame(o, B, d) { const { p, t } = onBar(B, d), down = 0.42, w = V(0, -Math.sin(down), Math.cos(down)), f = V(0, w.y * o.up[0] + w.z * o.up[1], w.y * o.fwd[0] + w.z * o.fwd[1]); f.addScaledVector(t, -f.dot(t)).normalize(); return basis(t.clone(), V().crossVectors(f, t), f, p); }

/** Amortisörün iki ucu: e0 gövdenin, e1 milin gözü ([y, z]), q: milin bağlandığı mafsal, n: gözden göze boy (kadroda çatal varsa mil gözü mafsaldan `yoke` kadar içeridedir); spring: ölçekleme sabitleri. */
function shockLay(o, m, c) {
  const moving0 = m.body === 'P5', e0 = moving0 ? o.P5 : o.P6, q = moving0 ? o.P6 : o.P5, dy = (q[0] - e0[0]) / o.link.S, dz = (q[1] - e0[1]) / o.link.S, n = o.link.S - (m.yoke || 0), e1 = [e0[0] + dy * n, e0[1] + dz * n];
  return { e0, e1, q, n, moving0, spring: { dy, dz, q: e0[0] * dy + e0[1] * dz + c.seat0, span: n - c.seat0 - c.seat1 } };
}

/** Telsiz aktarıcı kendi paketindedir, ötekiler aktarma takımınınkinde. */
const mechPack = mech => pack(mechPackName(mech));
/** Hortumlar: ön fren (kol → sol bacağın arkası → kaliper), arka fren ve vites (kol → kadro girişi; kadro çıkışı → kaliper/aktarıcı). mech: aktarıcının paketteki adı. */
function hoses(b, o, { F, R, FM, BC, lm, cable, level, L, ids, seal, fm, mech, wired }) {
  const rings = L(30, 20, 12, 8), sides = L(8, 6, 4, 3), P3 = a => V(...a), inv = FM.clone().invert(), add = (pts, r, weight, bone, bend) => { const s = new Soup(); s.mat = r < 0.0023 && STYLE[o.id]?.hose ? ids.rubber : ids.hose; // örgülü fren hortumunun yanında vites kablosu siyah kalır
    cableSoup(s, pts, r, weight, { rings, sides, bend }); b.soup(s, { bone }); };
  const hose = lm.hose || [[-0.035, 0, 0.03], [-1, 0, 0]], back = lm.back || [0.012, 0.0165], hd = P3(hose[1]).transformDirection(R.C), hp = P3(hose[0]).applyMatrix4(R.C).addScaledVector(hd, level < 3 ? 0 : -back[0]), W = v => v.clone().applyMatrix4(FM), top = o.a2c + o.head, mir = v => v.clone().setX(-v.x), rad = cable ? 0.0024 : 0.0025;
  b.sub('hortum'); // ön fren: çatal yerelinde kurulur, bacakla birlikte kayan uca doğru ağırlık artar
  // Uzak düzeylerde kaliperin (en uzakta kolun da) hortum bağlantısı çizilmez: uç oradan gövdeye çekilir
  const end = m => { const [p, d] = lm.cal || [[0.012, 0.012, 0.03], [0, 0.4, 1]], n = P3(d).transformDirection(m); return [P3(p).applyMatrix4(m).addScaledVector(n, level < 2 ? 0 : -back[1]), n]; };
  const [cal, cd] = end(R.cf), leg = fm.guide ? P3([fm.guide[0], o.leg(fm.guide[1]), fm.guide[2]]) : V(o.legX + 0.012, seal * 0.72, o.legZ - 0.024);
  // koldan içeri kıvrılır, bacağın dış arkasına yaslanır (taç kelepçelerinin 3 mm dışından), alt bacağın kelepçesine iner
  const bow = o.loop === true ? 0 : o.loop, by = (y, k, f = 0) => V(o.legX + k, y, o.legZ + f);
  if (F.meta.wide && o.dual) add([hp, hp.clone().addScaledVector(hd, 0.045), ...F.meta.wide, leg].map(p => (p.isVector3 ? p : P3(p))).map(W).concat([cal.clone().addScaledVector(cd, 0.035), cal]), rad, t => smooth(0.36, 0.72, t), FLEX.slide, 0.05); // hortum tacın önünden geniş yay çizer (fotoğraftaki gibi), kemerin önünden bacağa döner
  else if (o.loop) add([hp, hp.clone().addScaledVector(hd, 0.030), V(0.128, BC.y - 0.036, BC.z + 0.052 + bow * 0.5), by(o.a2c, 0.028, 0.071 + bow), by(o.a2c - 0.12, 0.024, 0.066 + bow), by(o.a2c - 0.188, 0.022, 0.050 + bow * 0.5), leg].map(W).concat([cal.clone().addScaledVector(cd, 0.035), cal]), rad, t => smooth(0.36, 0.80, t), FLEX.slide, 0.07); // öne açılıp furş köprüsüne inen uzun kavis
  else add([hp, hp.clone().addScaledVector(hd, 0.045), V(0.112, BC.y - 0.052, BC.z + 0.026), ...(o.dual ? [by(top - 0.012, 0.031, -0.002), by(o.a2c + 0.02, 0.0305, -0.006)] : [by(o.a2c + 0.03, 0.026, 0.004)]), by(o.a2c - 0.045, 0.029, -0.008), by(seal + 0.045, o.fork.usd ? 0.033 : 0.026, o.fork.usd ? -0.004 : -0.012), leg].map(W).concat([cal.clone().addScaledVector(cd, 0.035), cal]), rad, t => smooth(0.36, 0.80, t), FLEX.slide, 5);
  // kadroya giren kablolar
  const ports = F.meta.ports || {}, into = (from, dir, port, s, bow, r) => { if (!port) return; const q = P3(port[0]), n = P3(port[1]).normalize(); add([W(from), W(from.clone().addScaledVector(dir, 0.05)), W(V(s * 0.055 * bow, top - 0.02, o.geo.stem + 0.050 * bow)), W(V(s * 0.047, o.a2c + o.head * 0.45, 0.050 * bow)), q.clone().addScaledVector(n, 0.022).add(V(0, 0.012, 0.010)), q.clone().addScaledVector(n, -0.004)], r, t => 1 - smooth(0.24, 0.95, t), FLEX.wrap); };
  into(mir(hp), mir(hd), ports.rear, Math.sign(ports.rear?.[0][0] || 1), 1.12, rad); const sh = V(-0.030, -0.006, 0.022).applyMatrix4(R.X), sd = V(-1, -0.1, 0.15).transformDirection(R.X); b.sub('telF'); if (wired) into(mir(sh), mir(sd), ports.gear, Math.sign(ports.gear?.[0][0] || -1), 0.92, 0.0022); b.sub(b.hide?.has('fork') ? 'fork' : 'frame'); if (o.dropper) into(sh, sd, ports.drop || ports.gear, Math.sign((ports.drop || ports.gear)?.[0][0] || 1), 0.8, 0.0022);
  // kadrodan çıkanlar: [kemik, nokta, yön]. Çıkış salınım kolunda, uç üst destekteyse kablo ikisi arasında esner.
  const exit = F.meta.exit || {}, out = (e, [p, d], r, bone) => { if (!e) return; const q = P3(e[1]), n = P3(e[2]).normalize(), k = q.distanceTo(p) * 0.42, two = e[0] === 'arm' && bone === BONE.stay; add([q.clone().addScaledVector(n, -0.004), q.clone().addScaledVector(n, k), p.clone().addScaledVector(d, k), p], r, t => two ? smooth(0.12, 0.88, t) : 0, two ? FLEX.rear : bone, 0.03); };
  b.sub('hortumR'); out(exit.rear, end(R.cr), rad, BONE[F.meta.caliperBone] ?? BONE.frame); const to = wired && (F.meta[mech] || mechPack(mech).meta[mech])?.hose; b.sub('telR'); if (to && exit.gear) out(exit.gear, [P3(to[0]).add(V(-o.chainX, ...o.axleR)), P3(to[1]).normalize()], 0.0022, !o.fs ? BONE.frame : o.axleOn === 'arm' ? BONE.arm : BONE.stay);
}
