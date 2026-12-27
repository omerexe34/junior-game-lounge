import { clamp, damp, lerp, sat, wrap } from '../core/math.js';
import { heft } from './impact.js';
import { accent, countBeats, stepRate } from './stair-beat.js';
import { frontTravel } from '../data/catalog.js';

/**
 * Görünen tekerler ve süspansiyon. Fizik gövdeyi yumuşak taşır (physics.js); burada her karede:
 *  - iki teker altındaki GERÇEK yüzeye oturtulur: basamağın burnuna değer, iki burnun arasına düşer, taşa gömülmez, havada asılı kalmaz;
 *  - kadro onların üstünde yayla durur: çatal ve amortisör aradaki farkı yutar, sert arkada kadro tekerle birlikte oynar;
 *  - ağırlık görünür: inişte düşüşün enerjisi kadar çöker, dibine vurur, bir kez geri teper; frende çatal dalar, arka hafifler.
 * out'un hızlı payı (fastH, fastS) gövdenin izlemediği titreşimdir (rider-pose.js): diz ve dirsek çalışır, kalça ve baş sakin kalır.
 */
const G = 12, R = 0.35, BUMPER = 0.98; // R: ground.js'teki basamak izinin teker yarıçapı; BUMPER: bike.js'teki dip tamponu
/** Kaplamaya göre tekerin titreşimi (m). */
const ROUGH = { cobble: 0.0055, stone: 0.0035, tile: 0.003, wood: 0.003, dirt: 0.006, trail: 0.006, grass: 0.005, gravel: 0.007, rock: 0.008 };
/** Boşluğa düşen tekeri aşağı iten ivme (m/s²): yaylı teker çevik, kadroya bağlı arka teker ağırdır; hızlı inişte basamağın dibine yetişemez, burunların üstünden sekerek geçer. */
const FALL = [170, 150, 110];
const SINK = 17, SLACK = 0.36; // çöküşün yayı: açısal hız (1/sn) ve sönüm; bir kez geri teper
const CLANG = 0.2; // basamak vuruşunun kadrodaki çınlaması (sönüm); sıklığı vuruşlarınkini izler: kadro tam bir sonraki vuruşta dibe iner

/** Taşlı yolun dalgası: uyumsuz üç dalga, düzenli sallanmaz. -0,5..1. 50 turda bir başa döner; her karede altı sinüs almamak için baştan hesaplanır. */
const TURNS = 50, STONES = Float32Array.from({ length: TURNS * 40 }, (_, i) => { const q = i / 40 * Math.PI * 2; return 0.25 + (Math.sin(q) + Math.sin(q * 0.62 + 1.7) + 0.7 * Math.sin(q * 1.74 + 0.6)) * 0.28; });
const stony = turn => STONES[Math.floor((turn < 0 ? turn + TURNS : turn) * 40) % STONES.length];
/** Tek tekerde dingil yerden bir yarıçap yukarıda kalır: araç çizgisi arka tekerin değdiği yerde döndüğü için bisiklet o kadar kaldırılır (m, çizgiye dik). */
export const raise = rel => R / Math.cos(clamp(rel, 0, 1.15)) - R;
/** Basamak burnundan e uzaktaki tekerin burun çizgisinin altına indiği pay. Teker yarıçapından uzaktaki burun artık değmez: basamak ne kadar uzun olursa olsun sonuç sayıdır (Maçka'nın eski kapısında 0,46 m'ydi, kök eksiye düşüyor, bisiklet çizilemiyordu). */
const dip = e => (e < R ? R - Math.sqrt(R * R - e * e) : R);

/** Sönümlü yay, küçük alt adımlarla. s: [yer, hız] */
function ring(s, w, z, dt) { const n = Math.max(1, Math.ceil(dt * w * 3)), h = dt / n; for (let i = 0; i < n; i++) { s[1] -= (s[0] * w * w + 2 * z * w * s[1]) * h; s[0] += s[1] * h; } return s[0]; }

export function createWheels({ ground, player: P }) {
  const out = { compF: 0, compR: 0, heave: 0, shake: 0, fastH: 0, fastS: 0, roll: 0, bar: 0, hit: 0, accel: 0, pitch: 0 }, hit = {};
  const sinkF = [0.001, 0.001], sinkR = [0.001, 0.001], ringF = [0.001, 0.001], ringR = [0.001, 0.001], rollS = [0.001, 0.001], barS = [0.001, 0.001];
  let eF = 0.026, eR = 0.026, slow = 0.026, squash = 0.001, slams = 0, vWas = 0.5, acc = 0.001, rough = 0.001, jig = 0.5, note = 42.5, calm = 0.001, posS = 0.5, velS = 0.5, frameT = 1 / 60, seen = 0.5, from = 0.5, rearAt = 1e9, rearK = 0.5, live = false;

  let tilt = 0.5; // under()'ın baktığı yerde, gidilen yönde zeminin eğimi (rad); 9: kenar, eğim yok
  /** (x, z)'de tekerin değdiği yükseklik. fall: tekeri aşağı iten ivme, v: basamaklar boyunca hız. */
  function under(x, z, y, sy, cy, fall, v) {
    const h = ground.height(x, z, y, hit), q = hit.solid; if (!q || q.kind !== 2) { const s = (ground.height(x + sy * 0.2, z + cy * 0.2, h + 0.3) - h) / 0.2; tilt = Math.abs(s) < 0.65 ? Math.atan(s) : 9; return h + (ground.cover ? ground.cover(x, z, h) : 0); }
    const u = clamp((x - q.x) * q.s + (z - q.z) * q.c + q.hd, 0, 2 * q.hd) / q.run, k = Math.floor(u), p = u - k; if (k >= q.steps - 1) { tilt = 0; return h; } tilt = Math.atan(q.rise / q.run * (sy * q.s + cy * q.c));
    const t = q.L / 2 / Math.max(v, 1), line = q.yLow + q.rise * (1 + u); return h + Math.max(0, line - h) * (1 - Math.min(1, 0.5 * fall * t * t / dip(q.L / 2)));
  }

  /** Tekerin aştığı kenar (son basamağın burnu, kaldırım, duvarın üstü): teker ondan yuvarlanarak iner, içinden geçmez. */
  const edge = () => ({ on: false, x: 0.5, y: 0.5, z: 0.5, px: 0.5, py: 0.5, pz: 0.5 }), edges = [edge(), edge()];
  /** Tekerin araç çizgisinden kalkıklığı (m, çizgiye dik). (x, y, z): çizgide tekerin altındaki nokta, sy, cy yönü, sp, cp eğimi. was: önceki kalkıklık. */
  function contact(E, x, y, z, sy, cy, sp, cp, fall, v, was, live) {
    // Teker merkezi yüzeyden bir yarıçap uzaktadır: gövde yüzeye göre eğikse (merdivenin dibi, dudağı) dingil o kadar daha kalkık durur
    const h = under(x, z, y + 0.45, sy, cy, fall, v); let e = tilt > 8 ? (h - y) * cp : (R + (h - y) * Math.cos(tilt)) / Math.max(0.5, Math.cos(Math.asin(sp) - tilt)) - R;
    if (live && E.py - h > 0.05 && e < was - 0.05) { // kenar iki karenin arasında bir yerde: ikiye bölerek bulunur
      let a = 0, b = 1; const top = E.py - 0.05; for (let i = 0; i < 4; i++) { const m = (a + b) / 2; if (ground.height(E.px + (x - E.px) * m, E.pz + (z - E.pz) * m, y + 0.45) > top) a = m; else b = m; }
      E.on = true; E.x = E.px + (x - E.px) * a; E.z = E.pz + (z - E.pz) * a; E.y = ground.height(E.x, E.z, y + 0.45);
    }
    if (E.on) { const d = (E.x - x) * sy + (E.z - z) * cy, a = d * cp + (E.y - y) * sp, b = (E.y - y) * cp - d * sp; if (a < -R || a > R) E.on = false; else e = Math.max(e, b - R + Math.sqrt(R * R - a * a)); }
    E.px = x; E.py = h; E.pz = z; return e;
  }

  /** Basamak vuruşları: ses, toz ve titreşimle ortak sayaç ve güç (stair-beat.js). Sakin çatal, amortisör ve gidon (calm) vuruşu yutar: kadro, gidon ve kamera daha az sarsılır. */
  function beats(dt, hs, soft) {
    const S = P.stair; out.hit = 0; if (!S || !S.on || S.k < 0.02 || P.airborne) { live = false; return; }
    const av = Math.abs(P.speed), rate = stepRate(S, av), ease = 1 - 0.55 * S.calm; countBeats(S, av); if (!live) { live = true; seen = S.last; from = -1; rearAt = 1e9; }
    if (S.last !== seen) {
      const i = seen = S.last; if (i >= from) {
        const k = accent(i) * sat(hs / 5) * S.k * ease; note += (clamp(4.6 * rate / S.every, 22, 48) - note) * 0.5; ringF[1] += (0.036 + 0.008 * (1 - soft)) * note * k; rearAt = i + 0.4 * S.every; rearK = accent(i + 7.3) * sat(hs / 5) * S.k * ease; out.hit = k;
        const side = accent(i + 3.1, -1, 1); barS[1] += side * k * (1.8 + 0.14 * hs); rollS[1] -= side * k * (0.42 + 0.03 * hs); from = i + S.every * Math.max(1, Math.ceil(rate / S.every * 4 * frameT - 0.05)) - 0.3; // kare hızı yetmezse gösterilen vuruşlar seyrelir, ama hep duyulan bir vuruşa denk gelir
      }
    }
    if (S.step >= rearAt) { rearAt = 1e9; ringR[1] += (0.034 + 0.03 * (1 - soft)) * note * rearK; rollS[1] += accent(seen + 5.7, -1, 1) * rearK * 0.4; }
  }

  /** Yere çarpış: çöküş düşüşün enerjisiyle büyür (3 m, 0,8 m'nin dört katıdır); uzun yol aynı düşüşü daha küçük payla karşılar. */
  function slam(trF, trR) {
    const S = P.slam; if (!S || S.n === slams) return; slams = S.n; const k = 0.62 * heft(S.v), f = clamp(2 * S.f, 0, 1.6), r = clamp(2 - 2 * S.f, 0, 1.6);
    sinkF[1] -= k * f * trF * Math.sqrt(0.12 / trF) * SINK * 1.7; sinkR[1] -= k * r * trR * Math.sqrt(0.12 / trR) * SINK * 1.7; squash = Math.max(squash, 0.016 * Math.min(1, S.v / 7));
  }

  /** geo: bisikletin ölçüleri; hs: hızın büyüklüğü; load: sürücünün bastırdığı pay (0..1); axF, axR: çizilen dingiller (araç çerçevesinde, bir önceki kareden); lift: araç çizgisinin fizikten yukarı çizildiği pay (kaplama), dip: zıplayıştan önce yaylara basış (0..1). */
  const nosed = () => { const W = P.stoppie; return W && W.k > 0.01 && P.grounded ? raise(wrap(W.slope - P.pitch)) : 0; }; // ön tekerin üstünde
  const raised = () => { const W = P.wheelie; return W && (W.on || W.k > 0.02) && P.grounded ? raise(wrap(P.pitch - W.slope)) : 0; };

  function update(dt, geo, hs, load, axF, axR, lift = 0, dip = 0) {
    const wb = geo.wheelbase, zF = axF && axF.z > 0.3 ? axF.z : wb / 2, zR = axR && axR.z < -0.3 ? axR.z : -wb / 2, trF = Math.max(0.05, frontTravel(geo)) * BUMPER, hard = !(geo.travelR > 0), trR = hard ? 0.07 : geo.travelR, sy = Math.sin(P.yaw + (P.turn || 0)), cy = Math.cos(P.yaw + (P.turn || 0)), sp = Math.sin(P.pitch), cp = Math.cos(P.pitch), on = P.grounded && !P.airborne;
    frameT += (dt - frameT) * Math.min(1, dt * 2); const soft = sat(geo.travelF / 0.2);
    if (dt > 0) { const a = clamp((P.speed - vWas) / dt, -14, 9); acc = damp(acc, on ? a : 0, (a < acc ? 16 : 9) * (1 - 0.7 * (P.stair?.k || 0)), dt); } vWas = P.speed; out.accel = acc; // merdivende hız basamak basamak titrer: çatal ona değil, gerçek frene dalar
    // Fiziğin kendi titremesi (basamak başına iki kare) de gövdeye geçmez: eğimin ve yüksekliğin sakin hâli ayrı izlenir, aradaki fark kollara ve bacaklara kalır
    calm += wrap(P.pitch - calm) * (1 - Math.exp(-13 * dt)); const jogS = clamp(wrap(P.pitch - calm), -0.03, 0.03); calm = P.pitch - jogS; velS = damp(velS, P.vel.y, 14, dt); posS += velS * dt; posS += (P.pos.y - posS) * (1 - Math.exp(-10 * dt)); const jogH = clamp(P.pos.y - posS, -0.02, 0.02); posS = P.pos.y - jogH;
    slam(trF, trR); ring(sinkF, SINK, SLACK, dt); ring(sinkR, SINK, SLACK, dt); ring(ringF, note, CLANG, dt); ring(ringR, note, CLANG, dt); out.roll = ring(rollS, 13, 0.4, dt); out.bar = ring(barS, 30, 0.32, dt); squash = damp(squash, 0, 13, dt); beats(dt, hs, soft); // vuruş çınlamadan sonra: kadro ses duyulan karede dipte, sonrakinde yukarıdadır
    rough = damp(rough, on ? (ROUGH[P.mat] || 0) * sat(hs / 6) * (1 - (P.stair?.k || 0)) : 0, 6, dt); jig = (jig + Math.min(7.5, 1 + hs * 0.7, 0.2 / frameT) * dt) % TURNS;
    // Tekerler: yüzey araç çizgisinin ne kadar üstünde. Boşluğa birden inmez, kaldırıma yuvarlanarak çıkar
    const yF = P.pos.y + lift + zF * sp, yR = P.pos.y + lift + zR * sp, down = 3.4 * dt, up = (2 + 2.2 * hs) * dt;
    const tF = contact(edges[0], P.pos.x + sy * zF * cp, yF, P.pos.z + cy * zF * cp, sy, cy, sp, cp, FALL[0], hs, eF, on), tR = contact(edges[1], P.pos.x + sy * zR * cp, yR, P.pos.z + cy * zR * cp, sy, cy, sp, cp, hard ? FALL[2] : FALL[1], hs, eR, on);
    const hang = raised(), hangF = nosed(), free = hang > 0.006, freeR = hangF > 0.004, nose = freeR ? P.stoppie.k : 0; // free: ön teker havada, çatal boyunca açık durur; freeR: arka havada, amortisör açık, bütün yük çatalda
    eF = clamp(tF - hangF + rough * stony(jig), eF - down, Math.min(0.4, eF + up)); eR = clamp(tR - hang + rough * stony(jig - 0.334), eR - down, Math.min(0.4, eR + up));
    // Kadronun iki ucu: ağır pay (yük aktarımı, çöküş, bastırma) ve çınlama
    const dive = clamp(-acc / G, -0.5, 1) * (on ? 1 : 0), press = load * 0.2 + dip * 0.08, sF = sinkF[0] - trF * (dive > 0 ? 0.36 * dive : 0.12 * dive) - press * trF - 0.62 * nose * trF, sR = sinkR[0] + trR * (dive > 0 ? 0.25 * dive : 0.3 * dive) - press * trR;
    let uF = sF + ringF[0] * lerp(1, 0.75, soft), uR = sR + ringR[0] * lerp(1, 0.7, soft); const wF = eF - squash, wR = eR - squash;
    // Teker kadronun en açık yerinden aşağı sarkamaz: havada orada durur, yerdeyken kadro bir santimden çok kopmaz
    let cF = (wF - uF) / trF, cR = 0; if (cF > 1) { uF = wF - trF; cF = 1; } else if (cF < 0) { if (on && !free) uF = Math.max(-0.05, Math.min(uF, wF + 0.012)); cF = 0; eF = Math.max(eF, uF); }
    let sRear = sR; if (hard) { eR = Math.max(eR, on ? -0.05 : 0); slow = on ? damp(slow, eR, 9, dt) : eR; sRear = slow; uR = eR - squash + (on ? clamp(ringR[0], 0, 0.04) : 0); }
    else { cR = (wR - uR) / trR; if (cR > 1) { uR = wR - trR; cR = 1; } else if (cR < 0) { if (on && !freeR) uR = Math.max(-0.05, Math.min(uR, wR + 0.012)); cR = 0; eR = Math.max(eR, uR); } }
    out.compF = cF; out.compR = cR; out.shake = (uF - uR) / wb; out.heave = (uF + uR) / 2 + hang + hangF; out.fastS = out.shake - (sF - sRear) / wb + jogS; out.fastH = out.heave - hang - hangF - (sF + sRear) / 2 + jogH; out.pitch = calm;
    if (!Number.isFinite(out.compF + out.compR + out.shake + out.heave + out.fastS + out.fastH + out.roll + out.bar + out.hit + out.accel + out.pitch)) heal(); return out; // bozuk tek sayı bütün çizimi durdurur

  }
  /** Işınlanınca yaylar durur, eski kenarlar ve eski eğim unutulur. */
  const reset = () => { for (const s of [sinkF, sinkR, ringF, ringR, rollS, barS]) s[0] = s[1] = 0.0001; for (const E of edges) { E.on = false; E.py = -1e3; } eF = eR = slow = 0.026; slams = P.slam ? P.slam.n : 0; vWas = P.speed; acc = 0.0001; calm = P.pitch; posS = P.pos.y; velS = P.vel.y; live = false; };
  function heal() { reset(); squash = rough = 0.0001; jig = 0.5; note = 42.5; frameT = 1 / 60; calm = calm || 0; velS = velS || 0; posS = posS || 0; vWas = vWas || 0; for (const k in out) out[k] = 0; out.pitch = calm; }
  return { out, update, reset };
}
