import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, damp, lerp, sat, smooth, wrap } from '../core/math.js';
import { BONE as BIKE } from './bike-spec.js';
import { SCALE } from './builder.js';
import { filming } from './phone.js';
import { sitting } from './sit.js';
import { B as BONE, L, frameYZ } from './rider-rig.js';
import { TOP } from './trick-shape.js';
import { TURN, WHIP_POSE as W } from './whip-shape.js';

/**
 * Duruş çözücü. Her kare bir HEDEF parametre dizisi yazılır (kalça, gövde, eller, ayaklar), geçerli dizi ona sönümle
 * yaklaşır; böylece bütün geçişler yumuşaktır. Tutamaca/pedala bağlı el ve ayaklar sönümsüz, birebir izler.
 * Uzunluklar metre, açılar radyan. Konumlar grup yerelinde (sürüşte araç çerçevesi). Yan değerler SOL için yazılır, sağda x aynalanır.
 */
const NAMES = ['hx', 'hy', 'hz', 'pp', 'pr', 'py', 'cp', 'cr', 'cy', 'np', 'nr', 'ny',
  ...[0, 1].flatMap(s => ['ga', 'gx', 'gy', 'gz', 'ox', 'oy', 'oz', 'ex', 'ey', 'ez', 'cu', 'sp', 'fa', 'fx', 'fy', 'fz', 'ft', 'fw', 'fb', 'kx', 'ky', 'kz', 'tb', 'lp'].map(n => n + s))];
const K = Object.fromEntries(NAMES.map((n, i) => [n, i])), SIDE = K.ga1 - K.ga0;
/** Yan başına parametrelerin yeri [sol, sağ]: her karede metin birleştirip aramak pahalıdır, çöp de üretir. */
const Q = Object.fromEntries(NAMES.filter(n => n.endsWith('0')).map(n => [n.slice(0, -1), [K[n], K[n.slice(0, -1) + '1']]]));
const GRIP = new Vector3(0, 0.088, -0.0315), SOLE = new Vector3(0.004, -L.ankle - 0.01, 0.078), BALL = new Vector3(0.004, -L.ankle, 0.118);
/**
 * Sürüş duruşları: [kalçanın göbekten yüksekliği, kalçanın ilerisi (m), göğsün öne eğimi (rad)]. Bisikletin değil dünyanın yatayına göredir:
 * burun merdivende aşağı dönünce kalça onunla öne gitmez, göbeğin arkasında kalır. Dik inişte kalçayı arka lastik ve kolun boyu durdurur.
 */
const FLAT = [0.715, -0.27, 0.98], STEEP = [0.745, -0.145, 1.3], CLIMB = [0.74, 0.02, 1], LOW = [0.47, -0.32, 1.3], WHEELIE = [0.46, -0.62, 0.04], STOPPIE = [0.78, -0.5, 0.82]; // ön tekerin üstünde: kalça geride ve yüksekte, kollar düz; tek teker: kalça selenin üstünde ve arka dingilin gerisine doğru, göğüs dik, kollar uzun
/** Taklada (bisiklet çatkısında): geriye, öne. */
const TUCK = [[0.42, -0.2, 1.02], [0.42, -0.2, 1.22]];
const OPEN = { nohander: 1, superman: 0.9, nofoot: 1, onehand: 1, tabletop: 0.4 }; // açılırken taşabilen hareketler
const TORSO = 0.463; // kalça kemiğinden omuza (m)
const CALM = 0.94; // sarsıntının bacak ve kollarda yutulan payı: gövde ve baş sakin kalır
/** Yere çarpışta kalçanın çöktüğü yol (m): bacak düşüşün enerjisini yolla yer, yol onunla büyür. 0,4 m'den 4 cm, 0,8 m'den 8 cm, 3 m'den 40 cm (kalça seleye varınca kalanını göğüs ve kollar yer). */
const plunge = v => 0.42 * (Math.min(v, 9.5) / 8.5) ** 2.4;
/** Düzensiz küçük salınım (-1..1): denge arayan beden hiçbir an bir öncekinin aynısı değildir. Üç uyumsuz dalganın değeri karede bir kez alınır (stir), her eklem onu kendi evresiyle karıştırır. */
const PHASE = [0.5, 2.2, 4.1, 1.1, 1.6, 3, 1.3, 5, 2, 4.6, 3.4, 5.3].map(a => [a, a * 2.1 + 1.3, a * 0.7 + 0.4].flatMap((p, i) => [Math.cos(p), Math.sin(p)].map(v => v * (i > 1 ? 0.26 : 0.37)))), WAVE = new Float64Array(6);
const stir = t => { WAVE[0] = Math.sin(t * 2.3); WAVE[1] = Math.cos(t * 2.3); WAVE[2] = Math.sin(t * 3.7); WAVE[3] = Math.cos(t * 3.7); WAVE[4] = Math.sin(t * 5.9); WAVE[5] = Math.cos(t * 5.9); };
const waver = i => { const q = PHASE[i]; return WAVE[0] * q[0] + WAVE[1] * q[1] + WAVE[2] * q[2] + WAVE[3] * q[3] + WAVE[4] * q[4] + WAVE[5] * q[5]; };
const BODY = [K.hy, K.hz, K.cp, K.pp, K.np];
const V = () => new Vector3();

const EDGE = new WeakMap(), _m = new Matrix4();
/**
 * Fren kolunun işaret parmağı hizasındaki kesiti: [üst ön kenar, alt ön kenar, gidondan kola doğrultu], dinlenme çatkısında sol kol (sağdaki aynası).
 * Bisikletin kendi ağından, her ağ için bir kez okunur: kol hangi donanımda, hangi ayrıntı düzeyindeyse parmak onun üstüne oturur.
 */
function leverEdges(bike) {
  const g = bike.group?.children.find(c => c.name === 'bisiklet')?.geometry, M = g?.attributes.aMix?.array; if (!M) return null; if (EDGE.has(g)) return EDGE.get(g);
  const P = g.attributes.position, I = g.index.array, n = g.userData.main, G = V().copy(bike.points.gripL).applyMatrix4(_m.copy(bike.bones[BIKE.steer]).invert()), x = G.x - 0.0288, cut = []; let y = 0, z = 0, front = 0, hi = -1, lo = 1, out = null;
  for (let i = 0; i < n; i++) { // parmak düzlemini kesen kenarlar, gidon eksenine göre
    const a = I[i]; if (M[a * 4 + 2] !== BIKE.leverL) continue; const b = I[i % 3 === 2 ? i - 2 : i + 1], p = P.getX(a) * SCALE - x, q = P.getX(b) * SCALE - x; if (p * q >= 0) continue;
    const f = p / (p - q), Y = lerp(P.getY(a), P.getY(b), f) * SCALE - G.y, Z = lerp(P.getZ(a), P.getZ(b), f) * SCALE - G.z; cut.push([Y, Z]); y += Y; z += Z;
  }
  if (cut.length) { // (y, z) gidondan kola, (z, -y) ona dik yukarı
    const l = Math.hypot(y, z); y /= l; z /= l; for (const [Y, Z] of cut) { const u = Y * z - Z * y; front = Math.max(front, Y * y + Z * z); hi = Math.max(hi, u); lo = Math.min(lo, u); }
    out = [hi, lo].map(u => V().set(x, G.y + front * y + u * z, G.z + front * z - u * y)); out.push(V().set(0, y, z));
  }
  EDGE.set(g, out); return out;
}

/** Tam sayı başlayıp sürüşte ondalığa dönen alan, motorun hızlı kodunu her seferinde çöpe attırır (kısa takılma). Hepsi baştan ondalık olur. */
function decimals(o) { for (const k in o) if (typeof o[k] === 'number') { const v = o[k]; o[k] = 0.5; o[k] = v; } }

export class Pose {
  constructor(rig) {
    this.rig = rig; this.c = new Float32Array(NAMES.length); this.t = new Float32Array(NAMES.length); this.fresh = true; this.mode = '';
    this.time = 0; this.phase = 0; this.imp = 0; this.impV = 0; this.sit = 0; this.idle = 0; this.air = 0; this.ped = 0; this.blinkT = 2; this.blink = 0; this.walkAir = 0; this.runK = 0; this.look = 0; this.since = 0; this.load = 0; this.pop = 0; this.flip = 0; this.lip = 0; this.hot = 0; this.fold = 0; this.chest = 1; this.act = null; this.actT = 0; this.top = 0; this.seek = 0;
    this.G = [0, 0, 0]; this.S = [0, 0, 0]; this.M = { y: 0, z: 0, dy: 0, dz: 0, vy: 0, vz: 0, k: 156, quiet: 0 }; // istenen duruş, izlenen duruş, kütlenin gecikmesi (k: bacakların sertliği, quiet: çarpıştan sonra hızdaki sıçramanın sayılmadığı süre)
    this.slams = 0; this.up = 0; this.gaze = -0.13; this.live = 0; this.lag = 0; this.flat = 0; this.slack = 0; // slack: gidon boyunca uzanan sağ kolun eli tutamaçta kola doğru döner, parmaklar gevşer; flat: yatan bisiklette (tabletop) sele kalçanın altında değildir, onu itmez
    this.bb = V().set(0, 0.34, -0.16); this.gr = V().set(0, 1.02, 0.36); this.seat = V().set(0, 0.7, -0.38);
    this.give = [0, 0]; this.reach = 0; // whip'te: give, arkada kalan elin tutamaçta fren kolundan önkola doğru döndüğü pay; reach, kolların düze yakın uzanabildiği pay
    this.a = V(); this.b = V(); this.d = V(); this.e = new Euler(0, 0, 0, 'YXZ'); this.qp = new Quaternion(); this.qc = new Quaternion(); this.qh = new Quaternion(); this.q1 = new Quaternion(); this.q2 = new Quaternion();
    this.W = [V(), V()]; this.A = [V(), V()]; this.qf = [new Quaternion(), new Quaternion()]; this.qg = [new Quaternion(), new Quaternion()]; this.gw = [V(), V()]; this.pa = [V(), V()]; this.pq = [new Quaternion(), new Quaternion()]; this.p0 = [V(), V()]; this.carry = 0; this.pel = V(); this.pole = V(); this.lift = V(); this.qb = new Quaternion(); this.F = { sy: 0.6, sz: -0.15, ay: 0.05, az: -0.43, R: 0.352 }; this.curl = [0, 0, 0, 0]; this.curlR = [0, 0, 0, 0]; decimals(this); decimals(this.M); decimals(this.F);
  }
  /** Parametrelerin yeri (models/sit.js): I tek, Q yan başına [sol, sağ]. */ get I() { return K; } get Q() { return Q; }
  set(n, v) { this.t[K[n]] = v; }
  add(n, v) { this.t[K[n]] += v; }
  mix(n, v, k) { const i = K[n]; this.t[i] += (v - this.t[i]) * k; }
  put(q, s, v) { this.t[q[s]] = v; }
  blend(q, s, v, k) { const i = q[s]; this.t[i] += (v - this.t[i]) * k; }
  /** İki yan için aynı değer (sol değerler; x bileşenleri çözümde aynalanır). */
  both(n, v) { const q = Q[n]; this.t[q[0]] = v; this.t[q[1]] = v; }
  mixB(n, v, k) { const q = Q[n]; this.blend(q, 0, v, k); this.blend(q, 1, v, k); }
  hand(s, x, y, z, k = 1) { this.blend(Q.gx, s, x, k); this.blend(Q.gy, s, y, k); this.blend(Q.gz, s, z, k); }
  back(s, x, y, z, k = 1) { this.blend(Q.ox, s, x, k); this.blend(Q.oy, s, y, k); this.blend(Q.oz, s, z, k); }
  elbow(s, x, y, z, k = 1) { this.blend(Q.ex, s, x, k); this.blend(Q.ey, s, y, k); this.blend(Q.ez, s, z, k); }
  foot(s, x, y, z, ft, k = 1) { this.blend(Q.fx, s, x, k); this.blend(Q.fy, s, y, k); this.blend(Q.fz, s, z, k); this.blend(Q.ft, s, ft, k); }
  knee(s, x, y, z, k = 1) { this.blend(Q.kx, s, x, k); this.blend(Q.ky, s, y, k); this.blend(Q.kz, s, z, k); }

  update(p) {
    const dt = clamp(p.dt || 0, 0, 0.05); this.time += dt; const first = this.fresh || !this.mode; this.since += dt; if (p.mode !== this.mode) { this.mode = p.mode; this.imp = this.impV = 0; this.since = 0; }
    this.blinkT -= dt; if (this.blinkT < 0) this.blinkT = 1.8 + (Math.sin(this.time * 7.3) * 0.5 + 0.5) * 3.2; this.blink = this.blinkT < 0.16 ? Math.sin(this.blinkT / 0.16 * Math.PI) : 0;
    let rate = 13; if (p.mode === 'walk') rate = this.walk(p, dt); else rate = this.ride(p, dt);
    this.keep = first ? 0 : Math.exp(-32 * dt); const c = this.c, t = this.t; if (first) { c.set(t); this.fresh = false; } else {
      const k = 1 - Math.exp(-rate * dt); for (let i = 0; i < c.length; i++) c[i] += (t[i] - c[i]) * k;
      if (this.hot) { const h = 1 - Math.exp(-150 * this.hot * dt); for (const i of BODY) c[i] += (t[i] - c[i]) * h; } // gövdenin yayı zaten yumuşak: gecikmesiz izlenir
    }
    this.apply(p);
  }
  /** Yumuşatmayı atla (ışınlanma, vitrin). */
  snap(up = false) { this.fresh = true; this.up = up ? 1 : 0; }

  /** Selenin ve arka lastiğin kadro çatkısındaki yeri (göbeğe göre). Lastik çabuk kalkar, yavaş iner: taşlı yolda kalça titremez. stairs: merdivende daha da yavaş; sürücü her basamakta kalkacak lastiğe baştan yer bırakır. */
  frame(bike, dt, stairs = 0) {
    const P = bike.points, F = this.F, a = this.a, q = this.qb.copy(P.quat).invert(); a.copy(P.seat).sub(P.bb).applyQuaternion(q); F.sy = a.y; F.sz = a.z;
    a.copy(P.axleR).sub(P.bb).applyQuaternion(q); F.ay += (a.y - F.ay) * (this.fresh || a.y > F.ay + 0.03 ? 1 : 1 - Math.exp(-(a.y > F.ay ? 70 : 3 - 2.6 * stairs) * dt)); F.az = a.z; F.R = bike.spec?.Rr ?? 0.352;
  }
  /** Leğen bu z'de en çok nereye iner: selenin üstü (kumaş payı 2,5 cm). th gövdenin öne eğimi, r kasığın leğenden sarkması. */
  onSeat(z, th, r) { const F = this.F, d = clamp(0, F.sz - 0.115 - z, F.sz + 0.135 - z), t = Math.min(th + 0.19, 1.5); return F.sy - 0.025 + (d < 0 ? Math.sqrt(Math.max(0, r * r - d * d)) : Math.min(r, (0.155 - d * Math.cos(t)) / Math.sin(t))); }
  /** Arka lastiğin üstü, 3 cm boşluk payıyla. */
  onTyre(z, r) { const F = this.F, R = F.R + r + 0.048, e = z - F.az; return F.ay + Math.sqrt(Math.max(0, R * R - e * e)); }
  floor(z, th, r) { return Math.max(this.onSeat(z, th, r), this.onTyre(z, r)); }

  /** Pedala basan ayağın bileği (pa) ve açısı (pq): taban pedala paralel, dişler tabana 3 mm batar. */
  pedal(s, P) {
    const c = this.c, o = s * SIDE, x = s ? -1 : 1, q = this.pq[s].copy(P.quat).multiply(this.q2.setFromAxisAngle(this.d.set(1, 0, 0), P.pedalAngle)).multiply(this.q2.setFromAxisAngle(this.d.set(0, 1, 0), x * c[K.fw0 + o]));
    this.pa[s].copy(s ? P.pedalR : P.pedalL).sub(this.b.copy(SOLE).setX(SOLE.x * x).setZ(SOLE.z + c[K.fb0 + o]).applyQuaternion(q));
  }

  // -------------------------------------------------------------- sürüş
  /**
   * Gövde ağır bir kütledir: bisikletin hızındaki her değişim ona geç geçer, bacak ve kollar yay gibi toplar. İnişte ve rampa dibinde kalça çöker,
   * boşlukta bacaklar açılır, frende gövde öne kayar. Zıplarken tersine: önce gövde fırlar, bisiklet arkasından gelir.
   * Uçuştan iniş ayrıdır (slamV: yüzeye dik hız): çöküş düşüşün enerjisi kadardır, büyük düşüşte bacaklar daha yumuşak ve uzun toplar.
   */
  mass(p, dt) {
    const M = this.M, v = p.vel, hit = p.slams !== undefined && p.slams !== this.slams ? p.slamV : 0; this.slams = p.slams || 0; if (!v) return; const vy = v.y, vz = v.x * Math.sin(p.yaw) + v.z * Math.cos(p.yaw), jy = vy - M.vy, jz = vz - M.vz, hop = (p.lift ?? 9) < 0.16 || jy > 1 && M.vy > -1; M.vy = vy; M.vz = vz;
    if (this.fresh || Math.abs(jy) > 18 || Math.abs(jz) > 7) { M.y = M.z = M.dy = M.dz = 0; return; } // ışınlanma
    M.k += (156 - M.k) * Math.min(1, 2.5 * dt); if (hit > 1.2) { M.k = lerp(156, 88, sat((hit - 3.5) / 5)); M.dy = Math.min(0, M.dy) - plunge(hit) * Math.sqrt(M.k) / 0.509; M.quiet = 0.12; } else if (M.quiet > 0) M.quiet -= dt; else M.dy += hop ? jy * 0.3 : -jy * 0.8;
    M.dz -= jz * 0.45; const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n, c = 1.152 * Math.sqrt(M.k);
    for (let i = 0; i < n; i++) { M.dy -= (M.y * M.k + M.dy * c) * h; M.y += M.dy * h; M.dz -= (M.z * 121 + M.dz * 16.5) * h; M.z += M.dz * h; }
    if (M.y > 0.15) { M.y = 0.15; M.dy = Math.min(0, M.dy); } else if (M.y < -0.42) { M.y = -0.42; M.dy = Math.max(0, M.dy); } M.z = clamp(M.z, -0.14, 0.12);
  }
  /** İstenen duruşu r satırına k payında yaklaştırır. */
  near(r, k) { const G = this.G; for (let i = 0; i < 3; i++) G[i] += (r[i] - G[i]) * k; }
  /** İki bacağın da pedala yetiştiği en büyük yükseklik (z'ye göre) ve en geri yer (y'ye göre). Leğen, bisiklet çatkısında, göbekten. */
  roof(z) { let y = 9; for (let s = 0; s < 2; s++) { const f = this.a.copy(this.p0[s]).sub(this.bb), dx = Math.abs(f.x) - 0.09, dz = z - f.z; y = Math.min(y, f.y + 0.025 + Math.sqrt(Math.max(0, 0.65 - dx * dx - dz * dz))); } return y; }
  tether(y) { let z = -9; for (let s = 0; s < 2; s++) { const f = this.a.copy(this.p0[s]).sub(this.bb), dx = Math.abs(f.x) - 0.09, dy = y - 0.025 - f.y; z = Math.max(z, f.z - Math.sqrt(Math.max(0, 0.65 - dx * dx - dy * dy))); } return z; }

  ride(p, dt) {
    const P = p.bike.points, tr = p.trick, k = tr ? sat(tr.k) : 0, id = tr ? tr.id : null, lean = clamp(p.lean || 0, -1, 1), steer = p.steer || 0, sp = Math.abs(p.speed || 0), at = p.airTime || 0, grounded = p.grounded !== false;
    if (!tr || this.fresh) { const f = this.fresh ? 1 : 1 - Math.exp(-10 * dt); this.bb.lerp(P.bb, f); this.a.copy(P.gripL).add(P.gripR).multiplyScalar(0.5); this.gr.lerp(this.a, f); this.seat.lerp(P.seat, f); for (let s = 0; s < 2; s++) { if (this.fresh) this.pedal(s, P); this.p0[s].copy(this.pa[s]); } } // hareket sürerken hepsi donar
    this.frame(p.bike, dt, p.stairs || 0); const bb = this.bb, gr = this.gr, ph = clamp((P.pedalL.y - P.pedalR.y) / 0.34, -1, 1), pz = clamp((P.pedalL.z - P.pedalR.z) / 0.34, -1, 1);
    this.carry = this.flat = this.slack = this.reach = this.give[0] = this.give[1] = 0;
    const g = 1 - Math.exp(-9 * dt), to = (v, w, r = g) => v + (w - v) * (this.fresh ? 1 : r), aim = this.t, B = (i, v) => { aim[i] = v; };
    this.idle = to(this.idle, p.idle && grounded && !tr ? 1 : 0); this.air = to(this.air, grounded ? 0 : 1, 1 - Math.exp(-11 * dt)); this.ped = to(this.ped, p.pedaling && grounded ? 1 : 0); this.look = to(this.look, clamp(p.look || 0, -1.25, 1.25), 1 - Math.exp(-8 * dt)); this.hot = to(this.hot, tr ? 0 : 1, tr ? 1 : 1 - Math.exp(-7 * dt)); const edge = p.lip ?? 9; this.lip = to(this.lip, smooth(0.5, 0.34, edge) * smooth(0.08, 0.18, edge), 1 - Math.exp(-18 * dt));
    let crouch = grounded ? Math.max(sat(p.crouch || 0), 0.8 * this.lip) : 0; this.sit = to(this.sit, grounded && !tr && crouch < 0.25 && !p.sprint && sp < 4.2 && (p.pedaling || sp < 2.2) ? 1 : 0, 1 - Math.exp(-4.5 * dt));
    // zıplama ve kenar: çömelmede biriken yük, kalkışta patlayan uzanma (kollar düz, kalça geride), ardından bisikleti gövdeye toplama
    const hop = p.lift ?? 9, wind = hop < 0.085 && at < 0.1 ? Math.sin(Math.PI * hop / 0.085) * (1 - this.load) : 0, dip = p.dip || 0; // dokununca bisiklet hemen kalkmaya başlar, gövde önce kısacık çöker (girdi beklemez)
    this.load = Math.max(crouch, this.load - dt * 1.6); this.pop = to(this.pop, Math.max(this.load * (at > 0 ? smooth(0, 0.03, at) * smooth(0.4, 0.17, at) : smooth(0.12, 0.03, edge)), smooth(0.005, 0.1, hop) * smooth(0.3, 0.13, hop)), 1 - Math.exp(-30 * dt)); crouch *= 1 - 0.75 * this.pop;
    const spinV = p.flipRate || 0; this.flip = to(this.flip, grounded || tr ? 0 : Math.sign(spinV) * smooth(2.2, 5, Math.abs(spinV)), 1 - Math.exp(-7 * dt)); // takla, + geri
    const { pop, flip, air } = this, tuckF = Math.abs(flip), sit = Math.max(this.sit * (1 - air), this.idle), go = this.ped * (1 - sit), spr = p.sprint ? 1 : 0, br = sat(p.brake || 0) * (grounded ? 1 : 0), breathe = Math.sin(this.time * 1.9) * 0.006;

    // duruş: eğime, hıza ve ne yaptığına göre satırlardan karışır
    const pitch = wrap(p.pitch || 0), th = clamp(pitch, -0.8, 0.65) * smooth(1.5, 0.85, Math.abs(pitch)) * (1 - tuckF), steep = smooth(0.08, 0.46, -th) * (1 - 0.5 * air) * (1 - 0.7 * sat(p.nose || 0)), land = p.toLand ?? 9, G = this.G, S = this.S;
    const up = air * smooth(0.06, 0.26, at) * smooth(0.18, 0.42, land), seek = grounded ? 0 : smooth(0.42, 0.2, land), reach = air * (this.seek = seek > this.seek ? seek : to(this.seek, seek, 1 - Math.exp(-7 * dt))); // havada bisiklet gövdeye çekilir, yere yaklaşınca bacak ve kollar yeri arar
    // Merdiven: varmadan ağırlık geriye ve alçağa alınır (gözler basamaklara inmiştir), biterken bacaklar tabandaki basınca yer açar; arada beden dengesini arar, iki an birbirinin aynısı değildir
    const gz0 = p.gaze ?? -0.13 - 0.7 * Math.max(0, -th); this.gaze = to(this.gaze, gz0, 1); const pre = grounded ? smooth(0.2, 0.34, -gz0) * smooth(0.3, 0.06, -th) * sat(sp / 5) : 0, post = steep * smooth(0.42, 0.3, -gz0) * (1 - air); this.live = to(this.live, grounded ? sat(steep + 0.35 * pre) * sat(sp / 5) : 0.25 * sat(at * 2), 1 - Math.exp(-6 * dt)); const lv = this.live; stir(this.time);
    this.near(FLAT, 1); this.near(STEEP, steep); this.near(CLIMB, smooth(0.1, 0.4, th) * (1 - air) * smooth(7.5, 3.5, sp)); this.near(LOW, crouch * (1 - 0.35 * steep)); this.near(WHEELIE, sat((p.manual || 0) * 1.5)); this.near(STOPPIE, sat((p.nose || 0) * 1.2));
    const deep = sat(-this.M.y / 0.36);
    G[0] += go * (0.03 - 0.02 * Math.abs(ph)) - 0.1 * br - 0.16 * up + (p.bike?.spec?.geo?.shock === false ? 0.13 : 0.1) * reach /* arkası sert bisiklette yeri bacaklar arar */ - 0.05 * pre + 0.035 * post + 0.028 * lv * waver(0); G[1] += 0.1 * go - 0.22 * br - 0.03 * pre - 0.02 * post - 0.03 * reach + 0.016 * lv * waver(1); G[2] -= 0.12 * br - go * (0.12 - 0.22 * spr) + 0.12 * up - 0.16 * reach + 0.07 * pre - 0.08 * post + 0.06 * lv * waver(2); G[0] += reach * (0.09 * steep - 0.05 * smooth(1, 0.7, at)); G[1] += (lerp(-0.33, 0.2, steep) - G[1]) * (0.7 + 0.1 * steep) * deep; /* düzde kalça geriye çöker; merdivene inerken arka lastik kalçanın altındadır, orada öne ve aşağı, selenin önüne çöker */ if (tuckF > 0.01) this.near(TUCK[flip > 0 ? 0 : 1], tuckF);
    const q = this.fresh ? 1 : 1 - Math.exp(-(15 + 8 * reach) * dt); for (let i = 0; i < 3; i++) S[i] += (G[i] - S[i]) * q; this.mass(p, dt);
    if (id !== this.act) { if (!id && land > 0.3 && !grounded) this.M.dy -= 0.9; this.act = id; this.actT = this.top = 0; } else if (id) { this.actT += dt; if (k > 0.98) this.top += dt; } // bisikleti yakalayan gövde yaylanır
    // dünyadan bisiklet çatkısına; kalça lastikle sele üstünde, bacakların yettiği yerde ve gövde baş aşağı düşmeden kolların uzandığı yerde kalır
    const w = 1 - tuckF, sink = this.M.y * w, ct = Math.cos(th), st = Math.sin(th), gy = gr.y - bb.y, gz = gr.z - bb.z, Y = S[0] + sink - 0.055 * wind * (1 - dip) - 0.19 * dip + 0.17 * pop, low = Y - 0.05 - gy * ct - gz * st, X = Math.max(S[1] + this.M.z * w - 0.12 * pop - 0.09 * dip, gz * ct - gy * st - 0.46 - Math.sqrt(Math.max(0, 0.366 - low * low))), want = Y * ct - X * st; let hz = X * ct + Y * st, hy = Math.max(Math.min(want, this.roof(hz)), this.floor(hz, 1, 0.115) + 0.018 * (p.stairs || 0)); const back = this.tether(hy); if (hz < back) { hz = back; hy = Math.max(Math.min(want, this.roof(hz)), this.floor(hz, 1, 0.115)); }
    // göğüs kalçanın ardından çöker, kalça inemiyorsa darbeyi o yutar. Omuz elciğe ne çok yaklaşır ne kolun boyundan uzağa gider
    const ry = gy - hy, rz = gz - hz, R = Math.max(0.2, Math.hypot(ry, rz)), dirG = Math.atan2(rz, ry), bend = e => dirG - Math.acos(clamp((TORSO * TORSO + R * R - e * e) / (2 * TORSO * R), -1, 1)), far = bend(lerp(0.575, 0.57, steep));
    const fold = clamp(hy - want, 0, 0.24) * 1.7 - clamp(sink * 1.9, -0.6, 0.2) + 0.12 * wind + 0.2 * dip; this.fold = to(this.fold, fold, 1 - Math.exp(-(fold > this.fold ? 16 + 24 * dip : 10) * dt));
    const full = (clamp((S[2] - 0.45 * pop + th + this.fold) * 0.894 - 0.063, far, Math.max(far, bend(lerp(0.4, 0.32, Math.max(crouch, sat(this.fold * 2.5)))))) + 0.063) / 0.894, step = this.fresh ? 9 : 7 * dt, cp = this.chest = clamp(full, this.chest - step, this.chest + step);

    const sway = go * (1 + spr * 0.7), turn = p.turn ?? steer; this.lag = to(this.lag, lean, this.fresh ? 1 : 1 - Math.exp(-11 * dt)); const flick = (lean - this.lag) * (1 - tuckF); // bisiklet altta yatar, ağır gövde ardından gelir: hızlı yön değiştirirken baş savrulmaz
    B(K.hx, -lean * 0.15 - 0.14 * flick - sway * ph * 0.032 + Math.sin(this.time * 1.1) * 0.004 + 0.032 * lv * waver(3)); B(K.hy, bb.y + hy + breathe); B(K.hz, bb.z + hz);
    B(K.pp, cp * 0.72 - 0.05); B(K.pr, lean * 0.25 + sway * ph * 0.09 + 0.05 * lv * waver(4)); B(K.py, sway * pz * 0.07 + steer * 0.12 + 0.06 * lv * waver(5));
    B(K.cp, cp); B(K.cr, lean * 0.64 + 0.5 * flick - sway * ph * 0.05 - 0.09 * lv * waver(6)); B(K.cy, turn * 0.13 + steer * 0.1 + lean * 0.2 - sway * pz * 0.06 + 0.08 * lv * waver(7));
    // oturuş
    if (sit > 0.001) { const s = this.seat, sw = this.ped * 0.6, climb = Math.max(0, th) * 0.8; this.mix('hx', sw * -ph * 0.012, sit); this.mix('hy', s.y + 0.105 + breathe, sit); this.mix('hz', s.z - 0.005, sit); this.mix('cp', 0.62 + climb, sit); this.mix('pp', 0.36 + climb * 0.5, sit); this.mix('cr', lean * 0.3 - sw * ph * 0.03, sit); this.mix('pr', sw * ph * 0.04, sit); }
    // baş dünyaya göre durur: gözler gidilecek yerdedir (p.gaze: basamakların ucu, inilecek yer), viraja gövdeden önce döner; inişte ağır kask öne düşer
    const hd = -this.gaze + th - 0.06 * pop - 0.55 * Math.min(0, sink); B(K.np, hd + (flip > 0 ? (-0.42 - hd) * flip : (1.28 - hd) * -flip)); B(K.nr, lean * 0.8); B(K.ny, this.look + turn * 0.34 + lean * 0.42);
    for (let s = 0; s < 2; s++) {
      const x = s ? -1 : 1, out = -lean * x; // virajın dışı (+): dirsek yanda kalkık; içi (-): kol bisikleti yere doğru iter
      this.put(Q.ga, s, 1); this.hand(s, 0.12, -0.3, 0.3); this.back(s, 0.5, 0.8, 0.1); this.elbow(s, 1.15 + 0.1 * out + 0.25 * steep, lerp(0.5, 0.4, crouch) + (out > 0 ? -0.1 : 0.55) * out - 0.9 * sit - 0.6 * tuckF - 0.4 * br + 0.22 * lv * waver(8 + s), -0.5); this.put(Q.cu, s, 1); this.put(Q.sp, s, 0);
      this.put(Q.fa, s, 1); this.foot(s, x * this.p0[s].x, this.p0[s].y, this.p0[s].z, 0.1); this.put(Q.fw, s, 0.1); this.put(Q.fb, s, 0); this.knee(s, 0.4 + 0.3 * crouch + 0.45 * Math.max(0, lean * x) - clamp(sink, -0.3, 0) * 1.2 - 0.05 * this.ped - 0.16 * tuckF + 0.1 * lv * waver(10 + s), 0.1, 1); this.put(Q.tb, s, 0);
    }
    if (this.idle > 0.001) { // sol ayak yerde
      const w = this.idle; this.mix('fa0', 0, w); this.foot(0, 0.27, L.ankle, this.seat.z + 0.24, 0, w); this.mix('fw0', 0.3, w); this.knee(0, 0.35, 0, 1, w); this.mix('hx', 0.035, w); this.mix('pr', -0.05, w); this.mix('cr', 0.03, w); this.mix('cp', 0.5, w); this.mix('hz', this.seat.z + 0.05, w); this.mix('np', 0.08, w); this.mix('ny', this.look + Math.sin(this.time * 0.45) * 0.3, w);
    }
    if (this.up > 0) { // düştükten sonra: bisiklete tırmanan sürücü. Alçakta, bir ayağı yerde başlar, yarım saniyede doğrulur; sürüş beklemez, yalnız görünen duruştur
      this.up = Math.max(0, this.up - dt / 0.62); const w = smooth(0, 0.85, this.up), h = smooth(0.35, 1, this.up), y = lerp(L.ankle, bb.y + 0.05, sat(sp / 4)); this.mix('hx', 0.13, w); this.mix('hy', this.seat.y + 0.1 - 0.03 * h, w); this.mix('hz', this.seat.z + 0.02, w); this.mix('pr', -0.2, w); this.mix('py', 0.16, w); this.mix('cp', 1.12, w); this.mix('pp', 0.62, w); this.mix('cr', 0.12, w); this.mix('np', lerp(0.1, 0.75, h), w);
      this.mix('fa0', 0, w); this.foot(0, 0.33, y, this.seat.z + 0.12, 0.35 * sat(sp / 4), w); this.mix('fw0', 0.35, w); this.knee(0, 0.55, 0.1, 1, w);
    }
    if (p.wheelie?.off > 0.01) this.stepOff(p.wheelie.off, p.wheelie.a, p.bike.points);
    if (id && k > 0) this.trick(id, k, p, land);
    return id === 'whip' ? 34 : id === 'tabletop' ? 110 : id === 'tailwhip' ? 40 : id === 'cancan' ? 32 : id === 'barspin' || id === 'xup' ? 24 : id === 'superman' ? 12 : id ? 17 : air > 0.5 ? (at < 0.4 ? 20 : 13) : crouch > 0.3 || sink < -0.03 ? 20 : 17;
  }

  /**
   * Duruşlar bütün bisikletlerde taranmıştır: beden bisiklete, kol ve bacaklar birbirine girmez.
   * Hareket bir duruş değil bir olaydır: gövde önce toplanır, açılırken biraz taşar, tuttukça açılmayı sürdürür, baş inişe döner. Taşma ve büyüme yalnız açık hareketlerde (OPEN); ötekilerde beden bisiklete değerdi.
   */
  trick(id, k, p, land) {
    if (id === 'nohander' || id === 'onehand') k = Math.max(0, k * 1.22 - 0.22); // el, hareket bitmeden elciğe varmış olur
    const top = this.top, e = k * (1 + (OPEN[id] || 0) * (0.13 * Math.exp(-5 * top) * Math.sin(12 * top) + 0.08 * smooth(0, 0.6, top)));
    const P = p.bike.points, bb = this.bb, gr = this.gr, m = (n, v, q = e) => this.mix(n, v, q), mb = (n, v, q = k) => this.mixB(n, v, q), wave = Math.sin(this.time * 9) * 0.02, off = Math.min(1, k * 5), fast = Math.min(1, k * 1.9);
    if (id === 'barspin' || id === 'xup') for (let s = 0; s < 2; s++) { const u = smooth(0, 0.12, (s ? P.pedalR : P.pedalL).z - P.bb.z); m('fb' + s, 0.055 * u, fast); m('fw' + s, 0.1 + 0.12 * u, fast); } // öndeki ayak pedalda geriye kayar: dönen lastik burnuna değmez
    if (id === 'barspin') { // kalça geride, gidon bacakların önünden döner; eller elciklerin yanında açık bekler
      m('hy', bb.y + 0.68); m('hz', Math.min(bb.z - 0.33, gr.z - 0.84)); m('cp', 0.84); m('pp', 0.68); m('np', 0.6); mb('ga', 0); mb('cu', 0.12); mb('sp', 1); for (let s = 0; s < 2; s++) { this.hand(s, 0.28, -0.31, 0.29, k); this.back(s, 0.75, 0.55, -0.2, k); this.elbow(s, 1.28, 0.2, -1.15, k); this.knee(s, 0.7, 0.13, 1, k); }
    } else if (id === 'tailwhip') { // ayaklar kadronun üstünde toplanır, kollar gidona basar
      const j = smoothK(k), w = this.carry = P.bb.x < P.head.x ? smooth(1.7, 0.4, 2 * Math.acos(Math.min(1, Math.abs(P.quat.w)))) : 0; // sağ ayak savrulan kadroyla kalkar, üstüne çıkınca kadro altından geçer
      m('hx', -0.03 * Math.sin(Math.PI * j)); m('hy', bb.y + 1.22 + 0.21 * w, Math.min(1, k * 1.9)); m('hz', bb.z - 0.26 + 0.05 * w); m('cp', 0.95); m('pp', lerp(0.55, 0.3, w)); m('np', 0.7); mb('fa', 0, off); mb('tb', 0.15); this.elbow(0, 1.5, 0.45, 0, k); this.elbow(1, 1.55, 0.76, 0.08, k);
      this.foot(0, 0.09, bb.y + 0.64, bb.z + 0.03, 0, j); this.knee(0, 0.7, 0.63, 1.25, k); this.foot(1, 0.135, bb.y + 0.61, bb.z - 0.03, 0, (j + k) / 2); m('fy1', bb.y + 0.61 + 0.02 * w, smooth(0, 0.58, k)); this.knee(1, lerp(0.7, 0.9, w), lerp(0.63, 0.7, w), lerp(1.25, 0.22, w), k);
    } else if (id === 'nohander') { // kollar iki yana ve geriye açık, göğüs önde
      m('hy', bb.y + 0.6); m('hz', bb.z - 0.14); m('cp', 0.12); m('pp', 0.34); m('np', -0.34); mb('ga', 0); mb('cu', 0.04); mb('sp', 1); for (let s = 0; s < 2; s++) { this.hand(s, 0.45, 0.15 + wave * (s ? 1.6 : 1.2), -0.25, e); this.back(s, 0.05, 0.55, -0.85, k); this.elbow(s, 0.2, -0.75, -0.6, k); this.knee(s, 0.05, 0.1, 1, k); }
    } else if (id === 'superman') { // gövde ve bacaklar arkada yatay
      const low = smooth(0.55, 1, k), dip = clamp(-wrap(p.pitch || 0), -0.15, 0.45) * low; m('hx', 0); m('hy', gr.y + 0.25 - 0.2 * low - 0.3 * dip); m('hz', gr.z - 1 - 0.11 * low); m('cp', 1.4 + 0.1 * low); m('pp', 1.5); m('np', 0.42); m('pr', wave * 1.2); mb('fa', 0); for (let s = 0; s < 2; s++) { this.foot(s, 0.15 + 0.12 * Math.sin(Math.PI * k), gr.y + 0.36 - 0.22 * low - 1.15 * dip + wave * (s ? 2.4 : -2.4) - 1.1 * Math.sin(Math.PI * k), gr.z - 1.86 - 0.1 * low, 2.05, e); this.knee(s, 0.25, -1, 0, k); this.elbow(s, 1, 0.1, -0.2, k); } mb('tb', -0.2); // önce selenin üstünden geriye açılır, sonra gidonun hizasına iner: kollar ileri uzanır, gövde bisikletin ardında yatar; burun yere dönse de ufka paralel kalır (dip)
    } else if (id === 'cancan') { // sağ bacak göğse çekilir, üst borunun üstünden sol kolun altına uzanır; ayak borunun üstündeyken inmez
      const u = Math.max(smooth(0, 0.72, k), smooth(0.1, -0.24, this.c[K.fx1])), v = smooth(0.42, 1, k), g = u * (1 - v); m('hx', -0.08); m('hy', bb.y + 0.84 + 0.25 * g, Math.min(1, k * 1.6)); m('hz', bb.z - 0.2 - 0.29 * g); m('pr', 0.39); m('py', 0.42); m('cr', 0.41); m('cy', 0.07); m('cp', 0.36); m('pp', 0.15); m('ny', 0.52); m('np', 0.02); this.elbow(0, 1.2, 1, -0.8, k); this.elbow(1, 0.75, 0.1, -0.1, k);
      m('fa1', 0, off); m('fx1', 0.09, u); m('fy1', bb.y + 0.638, u); m('fz1', bb.z + 0.174, u); this.foot(1, -0.6, bb.y + 0.823, bb.z + 0.127, -0.67, v); m('fw1', -1.2, v); this.knee(1, lerp(0.13, 1.28, g), lerp(0.2, 0.04, g), lerp(1.4, 0.18, g), Math.min(1, k * 2.2)); this.knee(0, 0.62, 0.3, 1, k);
    } else if (id === 'nofoot') { // iki bacak yana açık
      m('hy', bb.y + 0.7); m('hz', bb.z - 0.2); m('cp', 0.86); m('pp', 0.42); m('np', 0.05); mb('fa', 0); for (let s = 0; s < 2; s++) { this.foot(s, 0.82, bb.y + 0.5 + wave * (s ? 1.8 : -1.8), bb.z + 0.14, -0.1, e); this.knee(s, 0.4, 0.9, 0.5, k); this.elbow(s, 1, 0.35, -0.4, k); } mb('fw', 0.75); mb('tb', -0.15);
    } else if (id === 'tabletop') { // ölçüleri trick-shape.js TOP'tadır: gövde bisikletin yattığı yana, ön tekerin ardına döner; sağ kol ileri uzanır, sol kol karnın önünde kırılır, baş inişe bakar
      const T = TOP, E = T.ease, M = T.mid, u = k, g = n => smooth(E[n][0], E[n][1], u), t = this.t, q = g('q'), mid = Math.sin(Math.PI * u) ** 2, on = smooth(0, 0.2, u), h = this.a.set(t[K.hx], t[K.hy], t[K.hz]).sub(gr); this.flat = smooth(0, 0.3, k); this.slack = q; m('cu1', 0.62, q); m('fw0', T.fw0, q);
      h.set(lerp(h.x, T.hx, g('x')) + M.hx * mid, lerp(h.y, T.hy, g('y')) + M.hy * mid, lerp(h.z, T.hz, g('z')) + M.hz * mid).applyQuaternion(this.q1.setFromRotationMatrix(p.bike.bones[BIKE.steer])).add(this.b.addVectors(P.gripL, P.gripR).multiplyScalar(0.5)); m('hx', h.x, on); m('hy', h.y, on); m('hz', h.z, on); // kalça gidonun çatkısında gider: gövde dönen gidonla birlikte döner, sol elcik karnın önünden kalçaya geçer
      for (const n of ['pp', 'py', 'pr', 'cp', 'cy', 'cr', 'np', 'ny', 'nr']) { m(n, T[n], n[0] === 'n' ? q : g(n[0] === 'p' ? 'p' : 'c')); this.add(n, (M[n] || 0) * mid); } this.elbow(0, ...T.e0, q); this.elbow(1, ...T.e1, q); this.knee(0, ...T.k0, q); this.knee(1, ...T.k1, q);
      const f = Math.sin(this.time * 5.2) * q; this.t[K.hy] += 0.01 * f; this.t[K.cp] += 0.025 * f; this.t[K.np] -= 0.03 * f; // tutarken gövde donup kalmaz, süzülür
    } else if (id === 'whip') { this.whip(p, m); // arka yana savrulur, gövde gittiği yere bakar
    } else if (id === 'xup') { // gidon ters, kollar çapraz; kalça geride, elcik bacağın önünden geçer
      const g = Math.sign(P.barDir.z || 1); m('hy', bb.y + 0.97, fast); m('hz', bb.z - 0.31, fast); m('cp', 0.6); m('pp', 0.72); m('np', -0.05); m('cy', -0.08 * g); m('cr', -0.07 * g); m('pr', -0.31 * g); for (let s = 0; s < 2; s++) { this.elbow(s, 1.7, 0.63, -0.4, k); this.knee(s, 1.06, -0.13, 1.12, k); }
    } else if (id === 'onehand') { // sol kol havada selam; kalça selenin üstünde kalır
      m('hx', 0); m('hy', bb.y + Math.max(0.64, this.onSeat(-0.18, 0.42, 0.155))); m('hz', bb.z - 0.18); m('cp', 0.42); m('pp', 0.36); m('cr', -0.2); m('cy', 0.42); m('np', -0.12); m('ny', 0.5); m('ga0', 0); m('cu0', 0.05); m('sp0', 1); this.hand(0, 0.36 + wave * 1.5, 0.4 + wave * 2, -0.1, e); this.back(0, -0.2, 0.1, -1, k); this.elbow(0, 0.6, -0.5, -0.6, k); this.knee(0, 0.5, 0.1, 1, k);
    }
    const wind = Math.sin(Math.PI * Math.min(1, this.actT / 0.14)), home = smooth(0.5, 0.28, land) * k; this.t[K.hy] -= 0.055 * wind; this.t[K.cp] += 0.1 * wind; m('ny', this.look, 0.75 * home); this.t[K.np] += 0.2 * home;
  }

  /**
   * Whip: bisiklet altında yana döner, gövde dönmez. Kalça kadronun arka yanına geçer; dıştaki bacak üst borunun üstünden aşıp büküldükçe öbürü aşağı uzanır, dıştaki kol göğsün önünden gidona varır, öbürü dik iner.
   * Bacak ve kol yerleri savruluşun kendisinden gelir (P.swing): açılışta da dönüşte de bisikletle birliktedirler. Kurulurken gövde önce ters yana yaslanır, baş hep inişe bakar.
   */
  whip(p, m) {
    const s = p.trick.swing || 0, g = Math.sign(s) || 1, u = clamp(Math.abs(s) / TURN, 0, 1.06), k = smoothK(u), arc = Math.sin(Math.PI * Math.min(1, u)), o = g > 0 ? 0 : 1, i = 1 - o, set = Math.sin(Math.PI * Math.min(1, this.actT / 0.22)) * (1 - k), q = smooth(0, W.qu, u);
    m('hx', g * (W.hx * k + W.ax * arc + 0.05 * set), q); m('hy', this.bb.y + W.hy * k + (1 - k) * W.my + W.ay * arc, q); m('hz', this.bb.z + W.hz * k - (1 - k) * W.mz + W.az * arc, q);
    m('pp', W.pp, k); m('pr', g * (W.pr * k - 0.1 * set), q); m('py', g * W.py * k, q); m('cp', W.cp, k); m('cr', g * (W.cr * k - 0.12 * set), q); m('cy', g * W.cy * k, q); m('np', W.np, k); m('nr', g * W.nr * k, q); m('ny', g * W.ny * k, q);
    this.elbow(o, ...W.eo, k); this.elbow(i, ...W.ei, k); this.knee(o, ...W.ko, k); this.knee(o, ...W.km, arc * W.kq); this.knee(i, ...W.ki, k); this.blend(Q.fw, o, W.fo, k); this.blend(Q.fw, i, W.fi, k); this.give[i] = W.gi * k; this.reach = W.reach * k;
  }

  /** Tek tekerden geriye inen sürücü: eller gidonda, bisikletin ardında iki ayağının üstünde koşar. a: bisikletin yere göre açısı; at(d, h): arka tekerin d m gerisinde, yerden h m yukarıdaki nokta (bisiklet çatkısında). */
  stepOff(k, a, P) {
    const s0 = Math.sin(a), c0 = Math.cos(a), hb = P.axleR.z, gr = this.gr, Y = (d, h) => d * s0 + h * c0, Z = (d, h) => hb - d * c0 + h * s0, d = Math.max(0.3, gr.y * s0 - (gr.z - hb) * c0 + 0.44), run = this.time * 17;
    this.mix('hx', 0, k); this.mix('hy', Y(d, 0.86 + 0.025 * Math.sin(run * 2)), k); this.mix('hz', Z(d, 0.86), k); this.mix('cp', a + 0.3, k); this.mix('pp', a + 0.2, k); this.mix('np', a + 0.1, k);
    for (let s = 0; s < 2; s++) { const w = run + s * Math.PI, f = d - 0.05 + 0.34 * Math.cos(w), h = L.ankle + 0.26 * Math.max(0, Math.sin(w)); this.blend(Q.fa, s, 0, k); this.foot(s, 0.11, Y(f, h), Z(f, h), a + 0.5 * Math.max(0, Math.sin(w)), k); this.knee(s, 0.1, s0, c0, k); }
  }

  // -------------------------------------------------------------- yürüme
  walk(p, dt) {
    const w = p.walk || {}, v = Math.abs(w.speed || 0), ground = w.grounded !== false, B = (n, x) => this.set(n, x); this.bb.set(0, 0, 0);
    this.runK = damp(this.runK, smooth(2.4, 4.4, v), 8, dt); const r = this.runK, m = smooth(0.05, 0.9, v), stride = 0.78 + 0.33 * v; this.phase = (this.phase + v / stride * dt) % 1;
    const wa = this.walkAir; this.walkAir = damp(wa, ground ? 0 : 1, ground ? 16 : 12, dt); if (ground && this.wasAir) this.impV = clamp(-(this.lastVy || 0) * 0.9, 1.5, 9); this.wasAir = !ground; this.lastVy = ground ? 0 : w.vy || 0;
    this.impV += (-this.imp * 110 - this.impV * 15) * dt; this.imp = clamp(this.imp + this.impV * dt, -0.05, 1); this.look = damp(this.look, clamp(p.look || 0, -1.2, 1.2), 8, dt);
    const T = this.time, ph = this.phase * Math.PI * 2, c = Math.cos(ph), idle = 1 - m, tn = clamp((w.turn || 0) * 0.06, -0.22, 0.22) * m, air = this.walkAir, vy = w.vy || 0, st = lerp(0.6, 0.34, r), amp = stride * st * 0.5 * m, bob = lerp(Math.cos(2 * ph - 3.77), -Math.cos(2 * ph - 2.14), r), front = lerp(0.8, 0.68, r);
    const rest = idle * (1 - this.walkAir), sh = 0.75 + 0.25 * Math.sin(T * 0.5); /* dururken ağırlık sol bacakta: kalça oraya kayar, öteki diz gevşer, omuzlar ters döner, iki kol birbirine benzemez */ B('hx', rest * 0.036 * sh + m * 0.012 * Math.sin(ph)); B('hy', 0.944 - 0.010 * rest + breatheY(T) - m * lerp(0.028, 0.045, r) + m * bob * lerp(0.013, 0.03, r) - 0.26 * Math.max(0, this.imp)); B('hz', 0.0 - 0.05 * this.imp);
    B('pp', 0.02 + m * lerp(0.06, 0.17, r) + 0.25 * this.imp); B('pr', rest * -0.062 * sh - tn + m * 0.035 * Math.sin(ph)); B('py', rest * -0.10 - m * c * lerp(0.10, 0.17, r)); B('cp', 0.05 + m * lerp(0.07, 0.27, r) + 0.012 * Math.sin(T * 1.8) + 0.45 * this.imp); B('cr', rest * 0.075 * sh - tn * 1.2); B('cy', rest * 0.13 + m * c * lerp(0.09, 0.2, r)); B('np', 0.03 + 0.05 * m); B('nr', rest * -0.035 * sh - tn * 0.4); B('ny', this.look + idle * (0.38 * Math.sin(T * 0.37) * smooth(0.2, 0.7, Math.abs(Math.sin(T * 0.21)))) + tn);
    for (let s = 0; s < 2; s++) {
      const u = (this.phase + s * 0.5) % 1; let z, y = 0, pitch; // u=0 topuk teması
      if (u < st) { const q = u / st; z = lerp(amp * front, amp * (front - 2), q); pitch = lerp(-0.32, 0, smooth(0, 0.18, q)) + lerp(0.55, 0.8, r) * smooth(0.62, 1, q); }
      else { const q = (u - st) / (1 - st), e = q * q * (3 - 2 * q); z = lerp(amp * (front - 2), amp * front, e); y = lerp(0.055, 0.2, r) * Math.sin(Math.PI * Math.pow(q, 0.72)) + lerp(0.02, 0.07, r) * Math.sin(Math.PI * q); pitch = lerp(lerp(0.55, 0.8, r) + r * 0.55 * Math.sin(Math.PI * Math.min(1, q * 1.7)), -0.32, smooth(0.05, 0.85, q)); }
      const stand = s ? 0.085 : -0.015, el = s ? rest : 0;
      this.put(Q.fa, s, 0); this.foot(s, lerp(s ? 0.135 : 0.105, 0.078, m), y * m, lerp(stand, z, m), pitch * m); this.put(Q.fw, s, lerp(s ? 0.34 : 0.14, 0.05, m)); this.knee(s, 0.12 + 0.2 * el, 0.05, 1); this.put(Q.tb, s, m * Math.max(0, pitch) * (u < st ? 0.9 : 0.25));
      const sw = -Math.cos(u * Math.PI * 2 + 0.25); // kol karşı bacakla
      this.put(Q.ga, s, 0); const az = 0.06 + 0.23 * sw, ay = -Math.sqrt(0.283 - az * az * 0.9);
      this.hand(s, lerp(s ? 0.095 : 0.062, lerp(0.05, -0.03, r), m), lerp(s ? -0.505 : -0.528, lerp(ay + 0.03 * Math.max(0, sw), -0.27 + 0.1 * sw, r), m), lerp((s ? 0.105 : 0.035) + 0.01 * Math.sin(T * 0.9 + s), lerp(az, 0.15 + 0.22 * sw, r), m)); this.back(s, 1, 0.12 + 0.18 * el + 0.75 * m * Math.max(0, sw), -0.05 - 0.2 * r); this.elbow(s, 0.3, -0.1 - 0.4 * r, -1); this.put(Q.cu, s, lerp(s ? 0.62 : 0.52, lerp(0.62, 0.8, r), m)); this.put(Q.sp, s, 0.05);
    }
    if (air > 0.01) { // sıçrama ve düşüş
      const up = smooth(-1.5, 2.5, vy), f = smooth(-3, -9, vy); this.mix('cp', lerp(0.14, 0.05, up) + 0.15 * f, air); this.mix('hy', 0.95, air);
      for (let s = 0; s < 2; s++) { const l = s ? 0.6 : 1; this.foot(s, 0.11 + 0.1 * f, lerp(0.12, 0.2 + 0.14 * l, up), lerp(0.1 - 0.16 * s, 0.24 - 0.4 * s, up), lerp(0.35, 0.5 + 0.35 * s, up), air); this.hand(s, lerp(0.42, 0.2, up), lerp(0.02 + 0.22 * f, -0.05, up), lerp(0.12, 0.33, up), air); this.elbow(s, 0.8, -0.6, -0.7, air); this.back(s, 0.4, 0.9, 0, air); this.blend(Q.cu, s, 0.1, air); this.blend(Q.sp, s, 1, air); }
    }
    let rate = this.since > 0.3 ? lerp(12, 45, m * (1 - air)) : 12; this.both('lp', 0); if (p.sit) rate = sitting(this, p.sit, rate); /* bankta: models/sit.js */ if (p.phone) return filming(this, p.phone, idle, rate); // telefon elindeyken kollar ve gövde oradan (models/phone.js)
    return rate; // adım eğrileri zaten sürekli: gecikmesiz izle
  }

  // -------------------------------------------------------------- parametrelerden iskelete
  q(out, pitch, yaw, roll) { return out.setFromEuler(this.e.set(pitch, yaw, roll)); }
  apply(p) {
    const c = this.c, rig = this.rig, J = rig.J, ride = p.mode !== 'walk', P = ride ? p.bike.points : null, edge = this.edge = ride ? leverEdges(p.bike) : null, a = this.a, b = this.b, d = this.d; let cp = c[K.cp], pp = c[K.pp];
    this.pel.set(c[K.hx], c[K.hy], c[K.hz]); let np0 = c[K.np], tip = 0, tw = 0, offY = 0, offZ = 0; if (ride && p.shake !== undefined) { // bisiklet titrer ve sağa sola yatar, gövde titremez: duruş sakin çatkıda yazılır, burada titreyen çatkıya taşınır
      const w = CALM * (1 - this.sit), r = p.shake * w, y = this.pel.y - (p.heave || 0) * w; offY = this.pel.y - y + this.pel.z * r; offZ = -y * r; this.pel.y = y - this.pel.z * r; this.pel.z += y * r; cp += r; pp += r; np0 += r; tip = (p.roll || 0) * w; this.pel.x += (this.pel.y - (p.hinge || 0)) * tip; tw = (p.twist || 0) * w; this.pel.x -= (this.pel.z - 0.3) * tw;
    } const long = lerp(0.5, 0.56, Math.max(this.hot, this.reach)), short = lerp(0.3, 0.27, this.hot);
    // temas hedefleri
    for (let s = 0; s < 2; s++) {
      const o = s * SIDE, x = s ? -1 : 1, fa = c[K.fa0 + o], A = this.A[s];
      this.q(this.qf[s], c[K.ft0 + o], x * c[K.fw0 + o], 0); A.set(x * c[K.fx0 + o], c[K.fy0 + o], c[K.fz0 + o]); if (!ride) A.sub(a.copy(BALL).setX(BALL.x * x).applyQuaternion(this.qf[s])).add(b.set(0, 0, BALL.z)); // yürürken parmak ucu izlenir
      if (ride) { this.pedal(s, P); if (s && this.carry) A.lerp(a.copy(A).sub(this.bb).applyQuaternion(P.quat).add(P.bb), this.carry); A.lerp(this.pa[s], smoothK(fa)); this.qf[s].slerp(this.pq[s], fa); }
    }
    // gövde: kollar ve bacaklar yetişene, kalça seleden ve lastikten çıkana kadar kalçayı/göğsü düzelt
    const lift = this.lift.set(0, 0, 0); for (let n = 0; n < 5; n++) {
      this.q(this.qp, pp, c[K.py] - tw, c[K.pr] - tip); this.q(this.qc, cp, c[K.cy] - tw, c[K.cr] - tip);
      const np = clamp(np0, cp - 1.24, cp + 0.75); this.q(this.qh, np, clamp(c[K.ny], c[K.cy] - 1.25, c[K.cy] + 1.25) - tw, c[K.nr] - tip);
      rig.torso(this.pel, this.qp, this.qc, this.qh, this.blink); if (n === 4 || !ride) break; let fix = 0;
      for (let s = 0; s < 2; s++) {
        const o = s * SIDE, ga = c[K.ga0 + o], fa = c[K.fa0 + o]; // paylar iki yanla birlikte 1'i aşmaz: aşarsa kalça geri seker; tabletop'ta sınır yumuşak başlar (kol uzarken gövde sarsılmaz)
        if (ga > 0.01) { this.grip(s, P, p.bike); d.copy(this.gw[s]).sub(J.S[s]); const l = d.length(), x = l - long, hi = this.flat ? (x + Math.sqrt(x * x + 9e-4 * this.flat * this.flat)) * 0.5 : x, lo = short - l; if (hi > 2e-4) { this.pel.addScaledVector(d, hi / l * ga * 0.25); cp += hi * ga * 0.5; pp += hi * ga * 0.14; fix = 1; } else if (lo > 0) { this.pel.addScaledVector(d, -lo / l * ga * 0.3); cp -= lo * ga * 0.4; fix = 1; } }
        if (fa > 0.01) { d.copy(this.A[s]).sub(J.H[s]); const l = d.length(), hi = l - 0.822, lo = 0.3 - l; if (hi > 0) { this.pel.addScaledVector(d, hi / l * fa * 0.6); fix = 1; } else if (lo > 0) { this.pel.addScaledVector(d, -lo / l * fa * 0.6); fix = 1; } }
      }
      // Yumuşak sınır: temasa yaklaşırken başlar; sakin çatkıda ölçülür (offY, offZ), yoksa titreyen lastik kalçayı da titretir. Sele payı bacağın boyuyla sınırlı, lastik payı değil.
      const h = lift.length(); this.pel.sub(lift); a.copy(this.pel).sub(P.bb); a.y += offY; a.z += offZ; a.applyQuaternion(this.qb); d.copy(rig.pos[BONE.chest]).sub(rig.pos[BONE.pelvis]).applyQuaternion(this.qb);
      const r = clamp(0.063 + 0.1 * a.y, 0.105, 0.135), near = (1 - smooth(0.13, 0.27, Math.abs(a.x))) * (1 - this.flat), push = x => (Math.sqrt(x * x + 4e-4) - x) * 0.5; let k = push(a.y - this.onSeat(a.z, Math.atan2(d.z, d.y), r)); const kt = Math.max(push(a.y - this.onTyre(a.z, r)), push(a.y - this.F.sy - 0.015));
      b.set(0, 1, 0).applyQuaternion(P.quat); for (let s = 0; s < 2; s++) if (c[K.fa0 + s * SIDE] > 0.5) { d.copy(this.A[s]).sub(J.H[s]).add(lift); const u = d.dot(b); k = Math.min(k, Math.max(0, u + Math.sqrt(Math.max(0, u * u - d.lengthSq() + 0.664)))); }
      k = Math.max(k, kt) * near; this.pel.add(lift.copy(b).multiplyScalar(k));
      if (!fix && Math.abs(k - h) < 1e-3) n = 3;
    }
    for (let s = 0; s < 2; s++) {
      const o = s * SIDE, x = s ? -1 : 1, ga = ride ? c[K.ga0 + o] : 0, W = this.W[s], gk = smoothK(ga);
      W.copy(J.S[s]).add(a.set(x * c[K.gx0 + o], c[K.gy0 + o], c[K.gz0 + o])); if (gk > 0) { this.grip(s, P, p.bike); W.lerp(this.gw[s], gk); }
      this.pole.set(x * c[K.ex0 + o], c[K.ey0 + o], c[K.ez0 + o]).normalize(); if (ride) this.pole.applyQuaternion(this.q2.identity().slerp(this.qc, 0.35)); if (this.keep) this.pole.lerp(J.armPole[s], this.keep); rig.armIK(s, W, this.pole);
      frameYZ(this.q1, a.copy(J.W[s]).sub(J.E[s]), b.set(x * c[K.ox0 + o], c[K.oy0 + o], c[K.oz0 + o])); const lp = ride ? 0 : c[K.lp0 + o]; if (Math.abs(lp) > 0.01) { if (lp > 0) { a.copy(J.K[s]).sub(J.H[s]).normalize(); a.x -= x * 0.12; } else a.set(x * 0.75, 0, -0.65); this.q1.slerp(frameYZ(this.q2, a, b.set(x * 0.1, 1, 0.05)), Math.abs(lp)); } /* oturanın avucu uyluğun (+) ya da oturağın (-) üstüne yatar: sit.js */ if (gk > 0) this.q1.slerp(this.qg[s], gk); rig.armJoints(s, this.q1);
      this.pole.set(x * c[K.kx0 + o], c[K.ky0 + o], c[K.kz0 + o]).normalize(); if (ride) {
        // arka teker bacakların arasındaysa bükülü diz dışa açılır (düz bacak açılmaz: dizin arkasındaki bol kumaş lastiğe dönerdi)
        const R = this.F.R, w = smooth(0.84, 0.72, J.H[s].distanceTo(this.A[s])); rig.solve(J.H[s], a.copy(this.A[s]), b.copy(this.pole), L.thigh, L.shin, d); a.copy(d).sub(P.axleR).applyQuaternion(this.qb);
        this.pole.add(b.set(x * 1.3 * w * smooth(R + 0.2, R + 0.03, Math.hypot(a.y, a.z)) * (1 - smooth(0.2, 0.4, Math.abs(a.x))), 0, 0).applyQuaternion(P.quat)).normalize();
      }
      if (this.keep) this.pole.lerp(J.legPole[s], this.keep * 0.6); rig.leg(s, this.A[s], this.pole, this.qf[s], c[K.tb0 + o]);
      const cu = c[K.cu0 + o], q = s ? this.curlR : this.curl; q[0] = cu * lerp(0.85, 1, gk); q[1] = q[2] = cu; q[3] = Math.min(1, cu * 1.05 + 0.03); let lever = null; // işaret parmağı fren kolunun üstünde durur, kolla birlikte çekilir
      if (edge && gk > 0.5 && !(s && this.slack > 0.2)) { const M = p.bike.bones[s ? BIKE.leverR : BIKE.leverL], hi = edge[0], lo = edge[1]; lever = rig.onLever(s, a.copy(hi).setX(hi.x * x).applyMatrix4(M), b.copy(lo).setX(lo.x * x).applyMatrix4(M), sat(p.brake || 0), smooth(0.5, 1, gk)); }
      if (this.give[s] > 0.3) lever = null; rig.hand(s, q, lerp(0.1, 1, cu), c[K.sp0 + o], lever);
    }
  }
  /** Tutamaçtaki bilek konumu (gw) ve el çatkısı (qg). X ekseni gidon boyunca, parmaklar omuz->tutamaç yönünde; el fren kolundan çok sapmaz: parmak kola yetişir, bilek kırılmaz. */
  grip(s, P, bike) {
    const G = s ? P.gripR : P.gripL, x = this._gx || (this._gx = V()), y = this._gy || (this._gy = V()), z = this._gz || (this._gz = V()), S = this.rig.J.S[s]; x.copy(P.barDir).normalize(); y.copy(G).sub(S); y.addScaledVector(x, -y.dot(x)); if (y.lengthSq() < 1e-4) y.set(0, 0, 1); y.normalize(); z.crossVectors(x, y);
    y.multiplyScalar(0.94).addScaledVector(z, 0.34).normalize(); z.crossVectors(x, y);
    if (this.edge) { const n = this.a.copy(this.edge[2]).transformDirection(bike.bones[BIKE.steer]), e = Math.atan2(n.dot(z), n.dot(y)) + 0.05, r = e * 0.65 * smooth(2.1, 0.8, Math.abs(e)) * (1 - this.give[s]); y.multiplyScalar(Math.cos(r)).addScaledVector(z, Math.sin(r)); z.crossVectors(x, y); } // e: kol parmakların ne kadar üstünde; gidon tersse (xup) el serbesttir
    if (this.give[s]) { const a = clamp(Math.asin(clamp(this.b.copy(G).sub(S).normalize().dot(x), -1, 1)), -0.6, 0.6) * this.give[s]; y.multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)); } // el gidon boyunca da kola doğru biraz döner
    if (s && this.slack) { const a = clamp(Math.asin(clamp(this.b.copy(G).sub(S).normalize().dot(x), -1, 1)), -0.75, 0.75) * this.slack; y.multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)); }
    frameYZ(this.qg[s], y, z); this.gw[s].copy(G).sub(z.copy(GRIP).applyQuaternion(this.qg[s])); return this.gw[s];
  }
}
const smoothK = k => { k = sat(k); return k * k * (3 - 2 * k); };
const breatheY = t => 0.004 * Math.sin(t * 1.8);
