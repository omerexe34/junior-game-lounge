import { Euler, Quaternion, Vector3 } from 'three';
import { clamp, damp, dampAngle, lerp, sat, smooth, wrap } from '../core/math.js';
import { mark } from '../i18n/index.js';
import { TIP, TURN } from '../core/look.js';
import { heft } from './impact.js';

export const CAM_MODES = [mark('Chase'), mark('Close'), mark('Wide'), mark('Helmet|camera'), mark('Action|camera')];
export const HELMET = 3; export const ACTION = 4; // ACTION: takılı aksiyon kamerasının gördüğü (main.js cam.chin); kamera yoksa takip kamerası
/** Kadraj: [sürücüye uzaklık, yükseliş açısı, bakılan noktanın sürücünün önüne uzaklığı] */
const FRAMES = [[3.3, 0.15, 2.4], [2.6, 0.12, 1.8], [5.2, 0.24, 3.2]], WALK = [3.6, 0.16, 1.2];
/** Arkası kapalıyken denenecek [yana kayma, yükselme] çiftleri; ucuzdan pahalıya. */
const DODGE = []; for (const y of [0, 0.45, -0.45, 0.85, -0.85]) for (const l of [0, 0.2, 0.4, 0.6, 0.8, 1, 1.15]) if ((y || l) && !(y && l > 0.6)) DODGE.push([y, l]);
DODGE.sort((a, b) => Math.abs(a[0]) * 0.6 + a[1] - Math.abs(b[0]) * 0.6 - b[1]);
const VEIL = 2.3; // m: tente altında kamera sürücüye en çok bu kadar sokulur
const QUAKE = 0.028; // rad: en sert darbede görüntünün başını sallaması (telefonda ~10 piksel)
const JOLT = 0.0052; // rad: merdivende basamak vuruşunun görüntüyü sallaması (telefonda iki piksel); her vuruş kendi gücünde, yana payı rastgele: makine gibi titremez
const TURN_MAX = 1.36 * 60 / 57.2958, RISE_MAX = 9, PEEK = [1.6, 0.75, 0.24, 0.62]; // görüntü bir saniyede en çok bu kadar döner (rad; 60 karede kare başına 1,36°) ve sürücüye göre bu kadar yükselir (m): engel ne yaparsa yapsın görüntü kesilmez. PEEK: dudağa bu kadar saniye kala yükselmeye başlar, bu kadar kala tamamdır; alışılmış eğimi, en çok eklediği eğim (rad)
const FLANK = 0.38; // rad: merdivende kameranın yana kayması
const WHEELIE = 0.52; // rad: tek tekerde kamera yana ve aşağı kayar: havadaki teker de önündeki yol da görünür
const NOSE = [0.66, 0.1]; // rad: ön tekerin üstünde kamera daha yandan ve biraz alçaktan bakar: havadaki arka teker görünür
const BIAS = 0.13; // rad: düz sürüşte de kamera tam arkada değil, biraz yandadır: bisiklet çizgi değil bisiklet gibi görünür
const SOON = 0.35; // sn: kamera arkasının kapanacağını bu kadar önceden görür
const WIDEN = [0.7, 9]; // m, derece: zincir uzadıkça inişte açılan görüntünün en çoğu
const SPIN_MAX = 1.4; // en hızlı dönüş (rad/sn): sürücü birden döner, görüntü savrulmaz; dar virajda bisiklet biraz yandan görünür
/** Hareketin görünüşü: [yan açı, geri çekilme payı]. Arkadan bakınca gövdenin örttükleri daha yandan ve yakından; superman'de ayaklar merceğe uzanır, yaklaşılmaz. */
const SHOW = { barspin: [0.58, 0.2], xup: [0.58, 0.2], tailwhip: [0.58, 0.4], superman: [0.5, 1], whip: [0.26, 0.55] }, PLAIN = [0.44, 0.3];
const EDGE = [0.55, 1, 1.6]; // önündeki zemine bu oranlardaki uzaklıklardan bakılır
const FREE = [1.5, 5.2, 9], NEED = 0.75; // elle bakış: bırakıldıktan sonra sürerken beklediği süre (sn), arkaya dönüşün çevikliği (1/sn), kalkışta, merdivende ve çift dokunuşta çevikliği; NEED (sn): dudağa bu kadar kala bakış yola döner
const FAR = [2.8, 9]; // m: iki parmakla en yakın ve en uzak
const LOW = -0.3, TOP = 1.36; // rad: elle bakışın en alçağı (yere yakın) ve en tepesi
/** Yumuşak kalkıp yumuşak duran izleyici (kritik sönümlü yay). s: [değer, hız], w: çeviklik (1/sn). Hedef bir karede değişse de değer sıçramaz. */
function ease(s, to, w, dt) { const x = w * dt, k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), c = s[0] - to, q = (s[1] + w * c) * dt; s[1] = (s[1] - w * q) * k; return s[0] = to + (c + q) * k; }
const DRY = 0.4; // m: kameranın deniz yüzeyinden en az yüksekliği
const SEAT = [0, -0.17, 0.29], CENE = { yer: [-0.25, 0.13], aci: 112, ufuk: 0.22, sars: 1, cubuk: null }, EGIK = 0.46, TOPLA = 0.24, ACIK = 112, KISA = 0.7, YAKIN = 0.075, LENS = [99, 6], REAR = [0.3, 0.22], SIT = 0.4, CLEAR = 0.5, LOOK = 0.38, HANDS = 0.7, HEAD = 1.15; // göz: başın ortasına göre [_, yukarı, geri] m (biraz geriden: gidon ve kollar telefonun yassı ekranına sığar); yatay görüş açısı ve hızla açılması (derece). CENE: takılı aksiyon kamerasının olağan gözü (her cihazınki aksiyon-goz.js GOZ), EGIK: en çok aşağı bakışı (rad), TOPLA: eller görünsün diye en çok bu kadar geri durur (m), ACIK: en geniş dikey açı (derece), KISA: 360 kamerasının çubuğu engel yüzünden en çok buraya kadar kısalır (m), YAKIN: aksiyon kamerasının yakın kesme düzlemi: en geniş mercekte omuz başı kesilmesin (m). REAR: tek tekerde baş uzanır, gidonun üstünden yola bakar (m). CLEAR: gözden çıkılırken kamera gözün bıraktığı yere bundan yakınken (m) sürücü çizilmez, kaskın içi görünürdü. LOOK: en çok bu kadar aşağı bakar (rad), HANDS: elcikler ekranın ortasıyla altı arasında buradadır
const put = (s, v) => { s[1] = 0; return s[0] = v; };

/**
 * Takip kamerası. Telefonda mide bulandırmasın diye sakin: küçük sallantıları izlemez, dönüşü yumuşak başlayıp biter, az yatar, az titrer.
 * Gideceği yeri gösterir: dönüşün içine ve yolun kıvrımına (P.ahead) döner, düşüş yaklaşınca yükselip aşağı bakar, uçuşta inilecek yeri kadraja alır.
 * Uzun uçuşta ve harekette sürücünün yanına süzülür (yan = C.yaw'a KATILMAZ, yön duygusu şaşmaz), inişten önce toparlanır.
 * Duvara girmez: arkası kapalıysa sırta yapışmak yerine yana kayar ya da tepeden bakar. Köşeyi ve şemsiyeyi önceden görüp yumuşakça yaklaşır. Elle çevrilen görüntü elindir (`gaze`).
 */
export function createCamera({ camera, ground, input, reduced = false }) {
  const NEAR = camera.near, foc = new Vector3(), pos = new Vector3(), tgt = new Vector3(), dir = new Vector3(), far = new Vector3(), hit = {};
  let mode = 0, t = 0, yaw = 0, spin = 0, turn = 0, oy = 0, op = 0, idle = 9, own = 0, home = 0, turned = 0, tipped = 0, zoom = 1, zoomT = 0; // yön ve elle bakış; own: görüntü şu an elin (0..1), kendiliğinden kaymalar durur; home: 1 arkaya dönüyor, 2 çabuk; turned, tipped: bu karede elin döndürdüğü (rad), hız sınırına katılmaz
  const oyS = [0, 0], opS = [0, 0];
  let stair = 0, joltA = 0.0001, joltV = 0.0001, tiltA = 0.0001, tiltV = 0.0001, slams = -1, due = 0, pull = 0, speedWas = 0, high = 9; const was = new Quaternion(), aim = new Quaternion(), shown = new Quaternion(); // merdiven: varlık, vuruşun sallaması (eğim ve yatış, yaylı); görülen son çarpış; hızlanınca geride kalma payı; son karenin yüksekliği ve yönü
  let peek = 0, peekN = 0, want = 0; const lip = { ok: false, t: 9, d: 0, y: 0, x: 0, h: 0, z: 0, far: 1 }; // peek: dudağın ötesine bakmak için yükselme payı; lip: önündeki dudak (d uzaklık, y kot) ve oradan uçanın ineceği yer (x, h, z; far dudağa uzaklığı)
  let chin = false, ck = 0, goz = CENE, pole = 0, poleY = 0, poleB = 0; // çenedeki kamera; ck: göz ile çene arasındaki geçiş; pole, poleY: 360 kamerasının çubuğunun o anki boyu ve dibinin yüksekliği
  let slope = 0, drop = 0, vy = 0, nod = 0, roll = 0, shake = 0, wave = 0, fov = 60, dist = 4.5, wide = 0; const tilt = [0, 0], look = [0, 0], widen = [0, 0]; // kadraj
  const gap = [5, 0], flankS = [0, 0], liftS = [0, 0], swingS = [0, 0]; let side = 0, sideDir = 0, sideTo = 0, berthT = 0, bias = 0, open = 1, asideT = 0, lift = 0, rise = 0, swing = 0, wantL = 0, wantS = 0, dodgeT = 0, near = false, hold = 5, holdT = 0; // engeller

  let barX = 0.6, barY = -0.4, ahead0 = 0, eyeY = 0, pedals = 0, bob = reduced ? 0 : 1, seat = 0, fresh = true, live = false, cut = false; const rear = [0, 0], glance = [0, 0], gazeS = [0, 0], backS = [0, 0], underS = [0, 0], eyeF = [0.86], eyeP = new Vector3(), eyeQ = new Quaternion(), ang = new Euler(); // kask kamerası: gözün yeri ve yönü; seat: takip kamerasından göze geçiş (0..1)

  /** (x, y, z)'den d yönünde katı engele kadar mesafe. cloth: şemsiye ve tente de sayılır, ama onlar için en çok `least` metreye kadar yaklaşılır. */
  function room(x, y, z, d, max, cloth, least = VEIL) { const r = ground.ray(x, y, z, d.x, d.y, d.z, max + 0.35, 0.16) - 0.3; return cloth ? Math.min(r, veil(x, y, z, d, max, least)) : r; }
  const veil = (x, y, z, d, max, least = VEIL) => Math.max(least, ground.shade(x, y, z, d.x, d.y, d.z, max + 0.35) - 0.3);
  const back = (a, p, v) => v.set(-Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p));
  /** Odaktan geriye, verilen yön ve eğimde engele kadar mesafe. dir'i de doldurur. */
  const probe = (a, p, max, cloth = true, least = VEIL) => room(foc.x, foc.y + 0.15, foc.z, back(a, p, dir), max, cloth, least);
  /** Yayada bacaklar da görünmeli: dizinden kameraya giden doğruyu alçak duvar ya da set altındaki çatı kesiyorsa orası da kapalıdır. */
  function clear(a, p, max) {
    const d = probe(a, p, max); if (d < max * 0.86) return d;
    far.copy(dir).multiplyScalar(d).y += 1; const l = far.length(); return room(foc.x, foc.y - 0.85, foc.z, far.multiplyScalar(1 / l), l) < l * 0.9 ? 1 : d;
  }
  /** Aynı ölçü, SOON sn sonrası için: sürücü bu hızla gider, kamera bu hızla döner ve go kadar daha yana açılırsa arkası nerede kapanır? */
  function soon(P, a, p, max, go = 0) {
    for (let k = 1; k < 3; k++) {
      const s = SOON / k, x = foc.x + P.vel.x * s, z = foc.z + P.vel.z * s, y = Math.max(foc.y + P.vel.y * s, ground.height(x, z, foc.y) + 0.9) + 0.15;
      if (!ground.inside(x, y, z)) return room(x, y, z, back(a + clamp(spin, -1.6, 1.6) * s + go * (k > 1 ? 0.35 : 0.7), p, far), max, true);
    } return max;
  }

  /* ---- Yön ---- */
  /**
   * Elle bakış. Parmağın yolu o karede olduğu gibi döner. Bırakılınca dururken ve yayan kaldığı yerde durur; sürerken biraz sonra, yolun görülmesi gerekince (kalkış, dudak, merdiven) hemen sürücünün ardına süzülür. Parmak basılıyken hiç dönmez.
   */
  function gaze(dt, P, hs, walk, snap) {
    const y0 = oy, p0 = op, x = input.lookX || 0, y = input.lookY || 0, z = input.zoom || 1; turned = tipped = 0; if (snap) { home = own = 0; put(oyS, 0); put(opS, 0); input.lookX = input.lookY = 0; input.lookBack = false; return; }
    const lens = seat > 0.5; if (x || y) { oy = wrap(oy - x * TURN); op = lens ? clamp(op + y * TIP, -1, 0.9) : clamp(tilt[0] + op + y * TIP, LOW, TOP) - tilt[0]; } input.lookX = input.lookY = 0; // sınıra dayanan parmak geri dönerken boşluk bulmaz
    if (x || y || input.looking) { idle = home = 0; own = 1; } else idle += dt;
    if (z !== 1) { const F = (walk ? WALK : FRAMES[mode] || FRAMES[0])[0]; zoom = clamp(F * zoom * z, Math.min(F, FAR[0]), FAR[1]) / F; input.zoom = 1; zoomT = 0.6; } else if (zoomT > 0 && (zoomT -= dt) <= 0) C.onZoom?.(zoom);
    if (input.lookBack) { input.lookBack = false; home = 2; }
    if (own && !home && !walk && hs > 2.5) { if (P.airborne ? P.airTime > 0.12 : lip.ok && lip.t < NEED || P.stair?.k > 0.5) home = idle > 0.06 ? 2 : 0; else if (idle > FREE[0]) home = 1; }
    if (home) {
      const to = walk ? wrap(P.yaw - yaw) : 0, w = FREE[home]; if (oyS[1] === 0) { oyS[0] = oy; opS[0] = op; } oyS[0] = to + wrap(oyS[0] - to); oy = ease(oyS, to, w, dt); op = ease(opS, 0, w, dt);
      if (Math.abs(oy - to) + Math.abs(op) < 0.004) { home = own = op = 0; oyS[1] = opS[1] = 0; if (walk) { yaw = P.yaw; oy = 0; } else oy = 0; }
    } else oyS[1] = opS[1] = 0;
    turned = Math.abs(wrap(oy - y0)); tipped = Math.abs(op - p0);
  }
  function steer(dt, P, hs, walk, snap) {
    gaze(dt, P, hs, walk, snap);
    if (walk) { spin = 0; if (snap) yaw = P.yaw; else if (!own && hs > 1) yaw = dampAngle(yaw, P.yaw, 0.9, dt); return; } // yayan: bakışı oyuncu koyduysa orada kalır, çift dokunuş arkaya alır
    // Havada takla ve dönüşü değil gidiş yönünü izler
    const move = hs > 1.5 ? Math.atan2(P.vel.x, P.vel.z) : yaw, flying = P.airborne || P.mode === 'crash';
    let to = flying ? move : P.stoppie?.on ? P.stoppie.way + P.stoppie.turn * 0.4 : P.speed < -0.2 || hs < 3 ? P.yaw : P.yaw + wrap(move - P.yaw) * 0.5;
    turn = snap || flying ? 0 : damp(turn, clamp(P.steer || 0, -1, 1) * 0.12 * sat(hs / 5), 2.6, dt);
    const A = P.ahead; if (A && A.w > 0 && !flying) { const e = wrap(A.yaw - to); to += clamp(e, -0.7, 0.7) * 0.5 * A.w * (turn * e < -0.01 ? 0.3 : 1); }
    if (snap) { yaw = to; spin = 0; return; }
    const e = wrap(to + turn - yaw), k = lerp(1.5, 4.2, smooth(0.06, 0.6, Math.abs(e))) * (P.airborne ? 0.7 : 1);
    spin = damp(spin, clamp(e * k, -SPIN_MAX, SPIN_MAX), 14, dt); yaw = wrap(yaw + spin * dt);
  }

  /** Dudağın ötesi: gidilen yönde yol birden dikleşiyor ya da kesiliyor mu, bu hızla uçan nereye iner? Yer oklarına, düzeye bakmaz: her merdiven başında, dağda ve çatıda aynıdır. */
  function beyond(P, hs) {
    lip.ok = false; const fx = P.vel.x / hs, fz = P.vel.z / hs, most = hs * PEEK[0] + 1; let h = P.pos.y, was = 0; if (P.stair?.k > 0.5) return;
    for (let d = 0.6; d < most; d += 0.6) {
      const q = ground.height(P.pos.x + fx * d, P.pos.z + fz * d, h + 0.5); if (h - q < Math.max(0.2, was + 0.15)) { was = Math.max(0, h - q); h = q; continue; } let y = h, vy = 2.4; const v = hs * 0.09;
      for (let u = v; u < v * 22; u += v) { vy -= 12 * 0.09; y += vy * 0.09; const x = P.pos.x + fx * (d + u), z = P.pos.z + fz * (d + u), g = ground.height(x, z, y + 0.8); if (y > g) continue; if (h - g > 1.2) { lip.ok = true; lip.t = d / hs; lip.d = d; lip.y = h; lip.x = x; lip.h = g; lip.z = z; lip.far = u; } return; }
      return;
    }
  }

  /* ---- Odak ve eğim ---- */
  function follow(dt, P, hs, walk, snap) {
    const y = P.pos.y + (walk ? 1.35 : P.mode === 'crash' ? 0.5 : 1.02);
    if (snap) { foc.set(P.pos.x, y, P.pos.z); vy = 0; } else {
      foc.x = damp(foc.x + P.vel.x * dt, P.pos.x, 14, dt); foc.z = damp(foc.z + P.vel.z * dt, P.pos.z, 14, dt); // hızla birlikte: geride kalmaz, titremez
      vy = damp(vy, P.vel.y, vy < P.vel.y - 3 ? 30 : 9, dt); foc.y = damp(foc.y + vy * dt, y, 8, dt); // basamak tıkırtısını yutar, inişte hafifçe çöker
    }
    slope = snap ? 0 : damp(slope, P.airborne || walk ? 0 : clamp(Math.atan2(P.vel.y, Math.max(hs, 3)), -0.6, 0.4), 3, dt);
    // Önünde boşluk var mı? Zemin, gidilen eğimin ne kadar altına iniyor
    let deep = 0; if (P.grounded && !walk && hs > 1.5) {
      const reach = 4 + hs * 0.55, fx = P.vel.x / hs, fz = P.vel.z / hs; let h = P.pos.y;
      for (let i = 0; i < EDGE.length; i++) { const d = reach * EDGE[i]; h = ground.height(P.pos.x + fx * d, P.pos.z + fz * d, h + 0.7); deep = Math.max(deep, (P.pos.y + slope * d - h) / d); }
    }
    const goal = sat((deep - 0.12) / 0.7); drop = snap ? 0 : damp(drop, P.airborne ? drop : goal, goal > drop ? 3 : 1.8, dt);
    if (!P.grounded || walk || hs < 3) lip.ok = false; else if (snap || ++peekN % 3 === 0) beyond(P, hs); const see = lip.ok ? smooth(PEEK[0], PEEK[1], lip.t) : 0; peek = snap ? 0 : damp(peek, see, see > peek ? 5 : 1.6, dt); // inilecek yer kalkıştan önce görünsün
  }

  /** Yana ne kadar açılabilir (işaretli açı)? Az sonra geçeceği yerin geniş yanını seçer (merdivenin alçak korkuluğunu da görür); kamera orada şimdi de az sonra da duvara, babaya sokulmamalı. Bütünü sığmazsa yarısı denenir. Bir yana açılmışken öbür yana savrulmaz. */
  function berth(P, a, k, pit) {
    const n = Math.abs(side) > 0.08 ? 1 : 2; let first = sideDir || 1;
    if (n > 1) { const x = foc.x + P.vel.x * SOON, z = foc.z + P.vel.z * SOON, y = ground.height(x, z, foc.y) + 0.35, L = room(x, y, z, back(a + 1.57, 0, far), 3, false), R = room(x, y, z, back(a - 1.57, 0, far), 3, false); first = Math.abs(L - R) < 0.4 ? (P.steer > 0.1 ? -1 : 1) : L > R ? 1 : -1; }
    for (let i = 0; i < 2 * n; i++) { const w = (n > 1 && i & 1 ? -first : first) * k * (i < n ? 1 : 0.5), b = a + w + bias; if (probe(b, pit, dist) > dist * 0.92 && soon(P, b, pit, dist) > dist * 0.92) return w; }
    return 0;
  }
  /** Yan kayma: merdivende 22°, uzun uçuşta 17°, harekette 25° (burnun indiği, süspansiyonun çalıştığı böyle görünür). */
  function flank(dt, P, a, pit, walk, left, snap) {
    let k = 0; if (P.wheelie?.on && P.manual > 0.5 && !walk) k = WHEELIE; else if (P.stoppie?.on && P.stoppie.a > 0.25 && !walk) k = NOSE[0]; else if (P.stair?.on && !P.airborne && !walk) k = FLANK;
    else if (P.airborne && P.mode === 'ride' && !walk) { const show = P.trick || Math.abs(P.flip) > 0.5 || Math.abs(P.spin) > 0.9; if (show ? P.airTime > 0.05 && left > 0.3 : P.airTime > 0.3 && P.airTime + left > 0.9 && left > 0.34) k = !show ? 0.3 : (P.trick && SHOW[P.trick.id] || PLAIN)[0]; }
    if (!k) { berthT = sideTo = 0; if (Math.abs(side) < 0.03) sideDir = 0; } else if (own) sideTo = side; else if ((berthT -= dt) <= 0) { berthT = 0.12; sideTo = berth(P, a, k, pit); sideDir = Math.sign(sideTo) || sideDir; }
    side = snap ? put(flankS, sideTo = 0) : ease(flankS, sideTo, k ? 7 : 6, dt);
  }

  /** Düz sürüşte küçük yan bakış; o yanda duvar varsa tam arkaya döner. Yan kayma başlayınca ona bırakır. */
  function aside(dt, P, a, pit, walk, sk, snap) {
    if (own && !snap) return; if ((asideT -= dt) <= 0 || snap) { asideT = 0.15; const d = probe(a + BIAS * 3, pit, dist); if (d < dist * 0.8) open = 0; else if (d > dist * 0.95) open = 1; }
    const to = walk || P.mode === 'crash' ? 0 : BIAS * open * (1 - sat(sk)); bias = snap ? to : damp(bias, to, to < bias ? 3 : 1.2, dt);
  }

  /** Arkası kapalıysa yeterli mesafeyi veren en küçük kayma + yükselme. Aday taraması saniyede sekiz kez yapılır. */
  function dodge(dt, P, a, pit, walk, hs, snap) {
    const need = Math.min(dist, 2.6) * 0.86; let best = P.mode === 'crash' && gap[0] > 1.6 ? 9 : walk ? clear(a, pit, dist) : probe(a, pit, dist); dodgeT -= dt;
    if (own && P.mode !== 'crash' || best >= need) wantL = wantS = 0;
    else if (dodgeT <= 0 || snap) {
      dodgeT = 0.12; wantL = wantS = 0;
      for (let i = 0; i < DODGE.length && best < need; i++) {
        const dy = DODGE[i][0], dl = DODGE[i][1]; if (dy && (walk || hs > 5)) continue;
        const y = swing < -0.05 ? -dy : dy, e = Math.min(1.3, pit + dl); let d = walk ? clear(a, e, dist) : probe(a + y, e, dist, true, 0); if (y) d = Math.min(d, probe(a + y * 0.72, e, dist, true, 0)); // bezin içine yükselen yer işe yaramaz
        if (d > best + 0.12) { best = d; wantL = dl; wantS = y; }
      }
    }
    lift = snap ? put(liftS, wantL) : ease(liftS, wantL, wantL > lift ? 8 : 4.5, dt); swing = snap ? put(swingS, wantS) : ease(swingS, wantS, wantS ? 10 : 5, dt);
  }

  /**
   * Kask kamerası: sürücünün gözünden. Baş kadroya çakılı değildir: gövde darbeyi yutar, baş gecikerek ve yumuşayarak izler; dönüşün içine, kıvrıma ve inilecek yere bisikletten önce bakar.
   * Ufuk az yatar. Takla dışında bisikletin burnu görüntüyü sürüklemez: tek tekerde ve basamakta gidon yükselip alçalır, dünya yerinde durur.
   */
  function helmet(dt, P, head, hs, snap) {
    ck = snap ? +chin : damp(ck, +chin, 8, dt); const Sy = lerp(SEAT[1], goz.yer[0], ck), Sz = lerp(SEAT[2], goz.yer[1], ck), down = lerp(LOOK, goz.egik || EGIK, ck);
    const A = P.ahead, L = P.airborne && P.landing, bank = P.airborne ? 0 : sat(hs / 5), put1 = (s, to, w) => (snap ? put(s, to) : ease(s, to, w, dt)), about = smooth(0.35, 0.9, Math.abs(P.flip || 0));
    let to = clamp(P.steer || 0, -1, 1) * 0.2 * bank; if (A && A.w > 0 && !P.airborne) to += clamp(wrap(A.yaw - P.yaw), -0.7, 0.7) * 0.34 * A.w; const lx = L ? L.x - P.pos.x : 0, lz = L ? L.z - P.pos.z : 0; if (L && Math.abs(P.spin) < 0.6 && lx * lx + lz * lz > 3) to = clamp(wrap(Math.atan2(lx, lz) - P.yaw), -0.6, 0.6) * 0.5; if (P.airborne) to += clamp(P.spin || 0, -1, 1) * 0.16;
    const by = P.yaw + (P.turn || 0), m = (3.2 + 6 * smooth(0.5, 2, Math.abs((P.airborne ? P.spin : P.turn * 2) || 0))) * dt; ahead0 = snap ? by : wrap(ahead0 + clamp(wrap(by - ahead0) * (1 - Math.exp(-16 * dt)), -m, m)); const a = ahead0 + put1(glance, to, 5.5) + oy;
    // Yön: duvardan seken bisiklet birden döner, baş dönmez; geri geri inişte gövdeyle aynı yandan döner (P.turn). Eğim: gözün aradığı yer (avatar.js, watch), ufuk ekranda kalacak kadar. Taklada baş gövdeyle döner; açı sarılır, yoksa takladan sonra bir tam tur fazlası gökte kalır
    const up = put1(rear, P.airborne ? 0 : smooth(0.12, 0.7, P.pitch) * smooth(0.1, 0.5, P.manual || 0), 6), low = Math.atan(Math.tan(eyeF[0]) / camera.aspect * HANDS), steady = P.grounded && !P.trick && !P.manual && head.bar;
    // Eller ekranda: elcikler gözün çok altındaysa baş biraz geri durur ve biraz aşağı bakar. Yavaş izler, basamağın vuruşu buradan geçmez
    if (steady) { const c = Math.cos(nod), n = Math.sin(nod); barX = (head.bar.x - head.x) * Math.sin(ahead0) + (head.bar.z - head.z) * Math.cos(ahead0) + Sz * c + Sy * n; barY = head.bar.y - head.y - Sy * c + Sz * n; } const back = put1(backS, clamp(-barY / Math.tan(down + low) - barX, 0, lerp(0.36, TOPLA, ck)), 3), under = put1(underS, Math.atan2(barY, barX + back) + low, 3);
    const calm = put1(gazeS, clamp(Math.min((head.gaze ?? -0.12) * 0.7 - 0.165, under), -down, 0.1) + (P.manual || 0) * 0.05, L ? 7 : 5); nod = snap ? calm : wrap(dampAngle(nod, calm + wrap(P.pitch - calm) * about, lerp(14, 9, ck) + 8 * about, dt));
    pedals = damp(pedals, P.pedaling && P.grounded ? sat(1.2 - hs / 12) : 0, 4, dt); const p = (about > 0 ? nod : clamp(nod, -1.2, 1.2)) - op + Math.sin(t * 1.7) * 0.0016 * bob, s = Math.sin(P.crank || 0) * pedals * bob;
    roll = snap ? 0 : damp(roll, -P.lean * lerp(0.22, goz.ufuk, ck) * Math.min(bob, 1.3), 6, dt); eyeQ.setFromEuler(ang.set(p, a + Math.PI, roll + s * 0.009, 'YXZ'));
    // Yer: başın yeri; dikte küçük titremeyi yutar ama gövdeden kopmaz
    if (snap) eyeY = head.y; else { const e = damp(eyeY + P.vel.y * dt, head.y, 11, dt); eyeY = clamp(e, head.y - 0.045, head.y + 0.045); }
    eyeP.set(s * 0.008, Sy + up * REAR[0], Sz - up * REAR[1]).applyQuaternion(eyeQ).add(tgt.set(head.x - Math.sin(ahead0) * back, eyeY, head.z - Math.cos(ahead0) * back)); const w = (lerp(LENS[0], goz.aci, ck) + (reduced ? 0 : smooth(5, 15, hs) * LENS[1] * (1 - ck))) * 0.00873; eyeF[0] = snap ? w : damp(eyeF[0], w, 4, dt);
  }

  /** 360 kamerasının görünmez çubuğu, sürücünün başının ardında (tek tekerde geriye yaslanan sürücü karenin altından çıkmaz): sürücüyü arkadan ve yukarıdan görür, ufku düz tutar, taklada dönmez. Parmak çevresinde dolaştırır. Duvar ve tente çubuğu kısaltır, sonra yavaşça uzar. */
  function stick(dt, P, head, snap) {
    ck = 1; ahead0 = P.yaw; const [len, el, dip] = goz.cubuk, a = yaw + oy, up = clamp(el + op, -0.15, 1.4), y = P.pos.y + 1.45; if (snap) poleY = y; else poleY = clamp(damp(poleY + P.vel.y * dt, y, 10, dt), y - 0.12, y + 0.12);
    const lie = P.grounded ? clamp((P.pos.x - head.x) * Math.sin(P.yaw) + (P.pos.z - head.z) * Math.cos(P.yaw) - 0.15, 0, 1) : 0; poleB = snap ? lie : damp(poleB, lie, 6, dt); tgt.set(P.pos.x - Math.sin(P.yaw) * poleB, poleY, P.pos.z - Math.cos(P.yaw) * poleB);
    const free = clamp(room(tgt.x, tgt.y, tgt.z, back(a, up, dir), len, true, KISA), KISA, len); pole = snap ? free : free < pole ? Math.max(free, damp(pole, free, 22, dt)) : damp(pole, free, 2.2, dt); eyeP.copy(tgt).addScaledVector(dir, pole);
    roll = snap ? 0 : damp(roll, -P.lean * goz.ufuk * Math.min(bob, 1.3), 6, dt); eyeQ.setFromEuler(ang.set(-dip - (up - el) * 0.92, a + Math.PI, roll, 'YXZ')); nod = -dip; eyeF[0] = goz.aci * 0.00873;
  }

  /**
   * Darbe sarsıntısı: yer değiştirmeden, dönerek; hızla başlar, karesel söner (sert iniş yarım saniye sarsar, küçük darbe hemen geçer). Dalga en çok karenin beşte biri sıklığında.
   * İnişin sarsıntısı düşüşün enerjisiyle büyür (P.slam): 3 metreden iniş 0,8 metredekinin üç katı sallar.
   */
  function quake(dt, P, g = 1) {
    const S = P.slam; if (S && S.n !== slams) { if (slams >= 0 && S.v > 1 && !reduced) due = (S.air ? 0.92 : 0.5) * heft(S.v); slams = S.n; } // aynı olay için gelen kick() sayılmaz: çarpışın hızı ondan doğrudur
    if (due > 0) { if (shake < 0.15) wave = 0; shake = Math.min(1, Math.sqrt(shake * shake + due)); due = 0; } // yeni darbe hep aşağı doğru başlar: görüntü inişle birlikte çöker
    if (joltA || joltV || tiltV) { const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; for (let i = 0; i < n; i++) { joltV -= (joltA * 2300 + joltV * 34) * h; joltA += joltV * h; tiltV -= (tiltA * 1500 + tiltV * 24) * h; tiltA += tiltV * h; } camera.rotateX(joltA * g); camera.rotateZ(tiltA * g); }
    if (!(shake > 0)) return; shake = Math.max(0, shake - dt * 1.7); const s = shake * shake * g; wave += Math.min(dt, 0.02) * (1 - 0.3 * shake * shake); // ağır darbe ağır sallar
    camera.rotateX(-Math.sin(wave * 47) * s * QUAKE); camera.rotateY(Math.sin(wave * 37) * s * QUAKE * 0.45); camera.rotateZ(Math.sin(wave * 41) * s * QUAKE * 0.7);
  }

  /** Görüntüyü bir önceki yönünden (q) en çok m kadar döndürür. */
  function limit(q, m) { aim.copy(camera.quaternion); const e = q.angleTo(aim); if (e > m) camera.quaternion.copy(q).slerp(aim, m / e); }

  /** Kamera, dudağın kenarı ve iniş yeri bir çizgiye gelsin diye gereken fazladan yükseliş (rad). */
  function rising() { if (lip.ok) { const y = lip.y + 0.55 + (lip.y - lip.h) / Math.max(lip.far, 1) * (lip.d + dist) - foc.y; want = clamp(Math.asin(clamp(y / Math.max(dist, 1), 0, 0.95)) - PEEK[2], 0, PEEK[3]); } return want; }

  function chase(dt, P, hs, walk, snap) {
    const F = walk ? WALK : FRAMES[mode] || FRAMES[0], a = yaw + oy, L = P.airborne && P.landing, left = L ? L.t : 1.2, T = P.airborne ? P.trick : null, away = T ? (SHOW[T.id] || PLAIN)[1] : 1, fall = P.airborne ? clamp(-P.vel.y * 0.02, -0.08, 0.24) * sat(left / 0.3) * lerp(0.4, 1, away) : 0;
    const S = P.stair, onStair = S && !walk ? S.k : 0; stair = snap ? 0 : damp(stair, onStair, 5, dt);
    // Bisiklet ileri atılınca kamera geride kalır; frende ona sokulur, burnunu eğer. Hızlanınca yere yaklaşır: yol altından akar
    const surge = dt > 0 && !snap && !P.airborne && !walk ? clamp((hs - speedWas) / dt, -11, 7) : 0; speedWas = hs; pull = snap ? 0 : damp(pull, surge, surge < pull ? 7 : 4, dt);
    const lean = F[1] + clamp(-slope, -0.32, 0.5) * lerp(0.62, 0.45, stair) + drop * 0.26 * (1 - 0.85 * stair) + fall - 0.035 * smooth(7, 12, hs) * (1 - stair) * (1 - drop) + Math.max(0, -pull) * 0.006 - 0.05 * (P.airborne ? 0 : P.manual || 0) - NOSE[1] * (P.airborne ? 0 : P.stoppie?.k || 0) + peek * rising(), pit = clamp((snap ? put(tilt, lean) : ease(tilt, lean, 8, dt)) + op, own ? LOW : -0.4, own ? TOP : 1.35); flank(dt, P, a, pit, walk, left, snap); const sk = Math.abs(side) / 0.44;
    aside(dt, P, a, pit, walk, sk, snap);
    // Hızlanınca mercek açılır, kamera o kadar yaklaşır: sürücü ekranda küçülmez, çevresi akar
    const base = camera.aspect < 0.8 ? 74 : lerp(62, 58, sat((camera.aspect - 1.7) / 0.5)), dolly = Math.tan(base * 0.00873) / Math.tan((snap ? base : fov) * 0.00873);
    const full = (F[0] * zoom * dolly * (1 - 0.16 * stair) * (1 + 0.08 * sat(hs / 18)) + ((drop * 0.2 + smooth(0.4, 0.9, drop) * 0.4) * (1 - stair) + Math.max(peek * 0.9, P.airborne ? Math.min(0.5, P.airTime * 0.5) : 0) + sk * 0.4) * away + (P.mode === 'crash' ? 1 : 0) + (reduced ? 0 : pull * 0.06)); dist = snap ? full : damp(dist, full + ease(widen, wide = damp(wide, 0, 1.6, dt), 9, dt) * WIDEN[0], T ? 5 : 3, dt);
    dodge(dt, P, a + side + bias, pit, walk, hs, snap);
    // Yer: katı engelin hep önünde. Az sonra kapanacak yere ve beze (şemsiye, tente) yumuşak yaklaşır: köşe dönerken görüntü sıçramaz. Duvar dibinden geçerken yandan da pay bırakır
    const b = a + side + bias + swing, e = Math.min(1.38, pit + lift - sk * 0.1), next = hs > 2 || Math.abs(spin) > 0.3 ? Math.max(1.8, soon(P, b, e, dist, sideTo - side)) : dist, wall = probe(b, e, dist, false), bez = veil(foc.x, foc.y + 0.15, foc.z, dir, dist);
    if (next <= hold || (holdT -= dt) <= 0) { hold = next; holdT = SOON; } gap[0] = Math.min(gap[0], dist);
    if (snap || wall <= gap[0]) put(gap, Math.max(0.7, wall)); else { const to = Math.min(wall, bez, hold); ease(gap, to, to < gap[0] ? 10 : 4, dt); } const d = clamp(Math.min(gap[0], dist), 0.7, 12); near = d < 1.05;
    pos.copy(foc).addScaledVector(dir, wall < d && ground.inside(foc.x + dir.x * d, foc.y + dir.y * d + 0.15, foc.z + dir.z * d) ? Math.max(0.12, wall) : d); pos.y += 0.15; // duvara 0,7 m'den yakın düşende: içine girmektense dibine sokulur
    const g = ground.height(pos.x, pos.z, pos.y + 0.3) - pos.y, low = g > -0.3 && g < 0.4; rise = damp(rise, low ? g + 0.3 : 0, snap ? 99 : 14, dt); pos.y += low ? Math.max(rise, g + 0.1) : rise; if (pos.y < DRY) pos.y = DRY; // set kenarından geçerken yumuşakça yükselir; denize savrulan sürücünün ardından suyun altına inmez
    if (d > 1.4) { ground.collide(pos.x, pos.z, 0.3, pos.y - 0.2, pos.y + 0.2, hit); if (hit.hit && Math.hypot(hit.x - pos.x, hit.z - pos.z) < 0.35) { pos.x = hit.x; pos.z = hit.z; } }
    // Bakış: sürücünün biraz önü; tepeden bakarken yakını (elle tepeye çıkarken kendisi)
    const up = Math.min(1, lift), ahead = (F[2] + up * (1 - up) * 1.2 - up * (F[2] - 0.9)) * (1 - sk * 0.7) * (own ? 1 - 0.85 * smooth(0.5, 1.2, pit) : 1), ta = a + swing * 0.4;
    tgt.set(foc.x + Math.sin(ta) * ahead, foc.y + (walk ? 0.05 : -0.02) - up * up * 0.2, foc.z + Math.cos(ta) * ahead);
    // Uçuşta inilecek yer de kadraja girer; sürücü karenin dışına itilmez
    const h = Math.hypot(tgt.x - pos.x, tgt.z - pos.z), p0 = Math.atan2(pos.y - tgt.y, h); let more = drop * 0.12 + stair * 0.06 + peek * want * 0.55;
    if (L) { const low = Math.atan2(pos.y - L.y, Math.hypot(L.x - pos.x, L.z - pos.z)), me = Math.atan2(pos.y - foc.y, d), top = me + camera.fov * 0.0055; more = clamp((low + me) / 2, p0, top) - p0; more *= sat((P.pos.y - L.y) / 2.5) * sat(P.airTime * 5); }
    const down = snap ? put(look, 0) : ease(look, Math.max(0, more), 8, dt); if (h > 0.2) tgt.y = pos.y - Math.tan(Math.min(1.4, p0 + down)) * h;
    const y = pos.y - foc.y; high = snap ? y : clamp(y, high - RISE_MAX * dt - tipped * d * 1.2, high + RISE_MAX * dt + tipped * d * 1.2); pos.y = foc.y + high; camera.position.copy(pos); camera.lookAt(tgt);
    roll = damp(roll, reduced ? 0 : -P.lean * 0.085 * sat(hs / 8), 4.5, dt); camera.rotateZ(roll);
    const free = (turned + tipped) * 1.3; if (!snap) limit(was, TURN_MAX * dt + free); was.copy(camera.quaternion); quake(dt, P); if (!snap) limit(shown, TURN_MAX * 1.08 * dt + free); shown.copy(camera.quaternion);
    fov = snap ? base : damp(fov, base + (reduced ? 0 : smooth(3, 13, hs) * 12 + stair * 3 + drop * 2 + widen[0] * WIDEN[1]), 3 + widen[0] * 2, dt); // geniş ekranda dikey açı biraz dardır: yanlar uzamaz
  }

  const C = {
    get yaw() { return yaw + oy; }, get mode() { return mode; }, set mode(m) { mode = ((m % CAM_MODES.length) + CAM_MODES.length) % CAM_MODES.length; },
    /** Kamera sürücünün içine girecek kadar yakın mı (main sürücüyü gizler). */
    /** Kamera sürücünün gözünde mi: başı ve gövdesi çizilmez (rider-own.js). Çekim kamerası uzaktaysa değildir. */
    get inside() { return live && !(chin && goz.cubuk) && seat > 0.5 && camera.position.distanceToSquared(eyeP) < 0.5; },
    /** Ekran şu an takılı kameranın çektiği mi (mercek çizimi buna bakar)? 360 kamerasında sürücü de görünür: inside değildir. */
    get film() { return live && chin && seat > 0.5 && camera.position.distanceToSquared(eyeP) < 0.5; }, get stick() { return C.film && !!goz.cubuk; }, /** Takılı kamera sürücüyü dışarıdan çeker (360); kazada da değişmez. */ get pole() { return chin && !!goz.cubuk; },
    /** Kayıt sürerken görünüm kaskın çenesindeki kameradır (game/kask-kayit.js): geniş mercek, siperliksiz. */
    get chin() { return chin; }, /** Takılı kameranın gözü (aksiyon-goz.js) ya da null: olağanı. */ set goz(v) { v ||= CENE; if (chin && live && !!v.cubuk !== !!goz.cubuk) cut = true; goz = v; }, set chin(v) { if (v && !chin) cut = true; /* filmin ilk karesi de çenedendir */ chin = v; },
    /** Baş hareketi (0..100; 50: olağan, 0: görüntü sallanmaz, yatmaz). */
    set head(v) { bob = reduced ? 0 : clamp(v, 0, 100) / 50; },
    get near() { return near; }, /** Oyuncunun uzaklık çarpanı (iki parmak, teker); onZoom(z): elini çekince. */ get zoom() { return zoom; }, set zoom(z) { zoom = clamp(z || 1, 0.4, 3.5); }, onZoom: null, /** Görüntü şu an elin mi. */ get own() { return own > 0; }, get side() { return side; }, get lift() { return lift; }, get drop() { return drop; },
    /** Bisikletin bu karede yediği basamak vuruşu (avatar.js; gücü vuruştan vuruşa değişir): görüntü önce çöker, kendi yayıyla söner. */
    jolt(v) { if (reduced) return; joltV -= v * JOLT * 62; tiltV += Math.sin(v * 977) * v * JOLT * 26; },
    /** v: darbenin gücü (0..1). Açı güçle doğru orantılıdır, üst üste gelen darbeler toplanır. */
    kick(v) { if (!reduced && v > 0) due = Math.max(due, v); },
    /** Zincirin halkası (0..1): inişte görüntü açılır, sıradaki merdiven kadraja girer, bir saniyede toplanır. */
    open(v) { if (!reduced) wide = Math.max(wide, v); },
    snap(P) { wide = put(widen, 0); oy = op = roll = shake = turn = nod = holdT = joltA = joltV = tiltA = tiltV = due = pull = 0; slams = P.slam ? P.slam.n : -1; speedWas = Math.hypot(P.vel.x, P.vel.z); gap[0] = hold = 12; side = lift = swing = sideDir = 0; C.update(1, P, null, true); },
    update(dt, P, head, snap = false) {
      t += dt; const walk = P.mode === 'walk', hs = Math.hypot(P.vel.x, P.vel.z); steer(dt, P, hs, walk, snap); follow(dt, P, hs, walk, snap);
      live = (mode === HELMET || chin) && P.mode === 'ride' && !!head; const now = snap || cut; cut = snap && !live; if (now) seat = live ? 1 : 0; else seat = clamp(seat + (live ? dt : -dt) / SIT, 0, 1);
      if (seat < 1) { chase(dt, P, hs, walk, snap || fresh); fresh = false; } else { fresh = true; near = false; } let f = fov;
      if (seat > 0) { // geçiş kesilmeden: iki kameranın arasından; gözden çıkılırken son bakış durur, sürücü önden uzaklaşır
        if (live) { if (chin && goz.cubuk) stick(dt, P, head, now || seat <= dt / SIT); else helmet(dt, P, head, hs, now || seat <= dt / SIT); } const k = seat * seat * (3 - 2 * seat); f = lerp(fov, clamp(2 * Math.atan(Math.tan(eyeF[0]) / camera.aspect) / 0.0174533, 50, lerp(78, ACIK, ck)), k); if (live && k > 0.5) near = false;
        if (seat < 1) { camera.position.lerp(eyeP, k); camera.quaternion.slerp(eyeQ, k); near ||= !live && !(chin && goz.cubuk) && camera.position.distanceTo(eyeP) < CLEAR; } else { camera.position.copy(eyeP); camera.quaternion.copy(eyeQ); quake(dt, P, bob * HEAD * lerp(1, goz.sars, ck)); }
      }
      const n = live && chin && seat > 0.5 ? YAKIN : NEAR; if (Math.abs(camera.fov - f) > 0.02 || camera.near !== n) { camera.fov = f; camera.near = n; camera.updateProjectionMatrix(); }
    },
  };
  return C;
}
