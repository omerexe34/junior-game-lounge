import { Vector3 } from 'three';
import { clamp, damp, dampAngle, lerp, sat, smooth, wrap } from '../core/math.js';

export const CAM_MODES = ['takip', 'yakın', 'geniş', 'kask'];
const HELMET = 3;
/** Kadraj: [sürücüye uzaklık, yükseliş açısı, bakılan noktanın sürücünün önüne uzaklığı] */
const FRAMES = [[3.3, 0.15, 2.4], [2.6, 0.12, 1.8], [5.2, 0.24, 3.2]], WALK = [3.6, 0.16, 1.2];
/** Arkası kapalıyken denenecek [yana kayma, yükselme] çiftleri; ucuzdan pahalıya. */
const DODGE = []; for (const y of [0, 0.45, -0.45, 0.85, -0.85]) for (const l of [0, 0.2, 0.4, 0.6, 0.8, 1, 1.15]) if ((y || l) && !(y && l > 0.6)) DODGE.push([y, l]);
DODGE.sort((a, b) => Math.abs(a[0]) * 0.6 + a[1] - Math.abs(b[0]) * 0.6 - b[1]);
const VEIL = 2.3; // m: tente altında kamera sürücüye en çok bu kadar sokulur
const JOLT = 0.012; // m: merdivende basamak vuruşunun bakılan noktayı oynattığı yol
const FLANK = 0.38; // rad: merdivende kameranın yana kayması
const BIAS = 0.13; // rad: düz sürüşte de kamera tam arkada değil, biraz yandadır: bisiklet çizgi değil bisiklet gibi görünür
const SOON = 0.35; // sn: kamera arkasının kapanacağını bu kadar önceden görür
const SPIN_MAX = 2.1; // en hızlı dönüş (rad/sn): sürücü birden döner, görüntü savrulmaz
const EDGE = [0.55, 1, 1.6]; // önündeki zemine bu oranlardaki uzaklıklardan bakılır

/**
 * Takip kamerası. Telefonda mide bulandırmasın diye sakin: küçük sallantıları izlemez, dönüşü yumuşak başlayıp biter, az yatar, az titrer.
 * Gideceği yeri gösterir: dönüşün içine ve yolun kıvrımına (P.ahead) döner, düşüş yaklaşınca yükselip aşağı bakar, uçuşta inilecek yeri kadraja alır.
 * Uzun uçuşta ve harekette sürücünün yanına süzülür (yan = C.yaw'a KATILMAZ, yön duygusu şaşmaz), inişten önce toparlanır.
 * Duvara girmez: arkası kapalıysa sırta yapışmak yerine yana kayar ya da tepeden bakar. Köşeyi ve şemsiyeyi önceden görüp yumuşakça yaklaşır. Elle çevrilirse birkaç saniye sonra geri döner.
 */
export function createCamera({ camera, ground, input, reduced = false }) {
  const foc = new Vector3(), pos = new Vector3(), tgt = new Vector3(), dir = new Vector3(), far = new Vector3(), hit = {};
  let mode = 0, t = 0, yaw = 0, spin = 0, turn = 0, oy = 0, op = 0, idle = 9; // yön ve elle bakış
  let stair = 0, jolt = 0; // merdiven: varlık, bu karedeki vuruş (-1..1)
  let slope = 0, drop = 0, look = 0, vy = 0, nod = 0, roll = 0, shake = 0, fov = 60, dist = 4.5; // kadraj
  let clear = 5, side = 0, sideDir = 0, bias = 0, open = 1, asideT = 0, lift = 0, swing = 0, wantL = 0, wantS = 0, dodgeT = 0, near = false, hold = 5, holdT = 0, pull = 0; // engeller

  /** (x, y, z)'den d yönünde katı engele kadar mesafe. cloth: şemsiye ve tente de sayılır, ama onlar için VEIL'den fazla yaklaşılmaz. */
  function room(x, y, z, d, max, cloth) { const r = ground.ray(x, y, z, d.x, d.y, d.z, max + 0.35, 0.16) - 0.3; return cloth ? Math.min(r, veil(x, y, z, d, max)) : r; }
  const veil = (x, y, z, d, max) => Math.max(VEIL, ground.shade(x, y, z, d.x, d.y, d.z, max + 0.35) - 0.3);
  const back = (a, p, v) => v.set(-Math.sin(a) * Math.cos(p), Math.sin(p), -Math.cos(a) * Math.cos(p));
  /** Odaktan geriye, verilen yön ve eğimde engele kadar mesafe. dir'i de doldurur. */
  const probe = (a, p, max, cloth = true) => room(foc.x, foc.y + 0.15, foc.z, back(a, p, dir), max, cloth);
  /** Aynı ölçü, SOON sn sonrası için: sürücü bu hızla gider, kamera bu hızla dönerse arkası nerede kapanır? */
  function soon(P, a, p, max) {
    for (let k = 1; k < 3; k++) {
      const s = SOON / k, x = foc.x + P.vel.x * s, z = foc.z + P.vel.z * s, y = Math.max(foc.y + P.vel.y * s, ground.height(x, z, foc.y) + 0.9) + 0.15;
      if (!ground.inside(x, y, z)) return room(x, y, z, back(a + clamp(spin, -1.6, 1.6) * s, p, far), max, true);
    } return max;
  }
  /** clear'ı yaklaşık T sn'de hedefe götürür: yumuşak kalkar, yumuşak durur. */
  function glide(to, T, dt) { const w = 2 / T, x = w * dt, k = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), c = clear - to, q = (pull + w * c) * dt; pull = (pull - w * q) * k; clear = to + (c + q) * k; }

  /* ---- Yön ---- */
  function steer(dt, P, hs, walk, snap) {
    if (input.lookX || input.lookY) { oy -= input.lookX * 0.0042; op = clamp(op + input.lookY * 0.0032, -0.5, 1.05); idle = 0; input.lookX = input.lookY = 0; } else idle += dt;
    oy = wrap(oy); if (!walk && idle > 1.3 && hs > 2.5) { oy = dampAngle(oy, 0, 2.2, dt); op = damp(op, 0, 1.8, dt); }
    if (walk) { spin = 0; if (snap) yaw = P.yaw; else if (idle > 1.5 && hs > 1) yaw = dampAngle(yaw, P.yaw - oy, 0.9, dt); return; }
    // Havada takla ve dönüşü değil gidiş yönünü izler
    const move = hs > 1.5 ? Math.atan2(P.vel.x, P.vel.z) : yaw, flying = P.airborne || P.mode === 'crash';
    let to = flying ? move : P.speed < -0.2 || hs < 3 ? P.yaw : P.yaw + wrap(move - P.yaw) * 0.5;
    turn = snap || flying ? 0 : damp(turn, clamp(P.steer || 0, -1, 1) * 0.12 * sat(hs / 5), 2.6, dt);
    const A = P.ahead; if (A && A.w > 0 && !flying) { const e = wrap(A.yaw - to); to += clamp(e, -0.7, 0.7) * 0.5 * A.w * (turn * e < -0.01 ? 0.3 : 1); }
    if (snap) { yaw = to; spin = 0; return; }
    const e = wrap(to + turn - yaw), k = lerp(1.1, 3.1, smooth(0.08, 0.8, Math.abs(e))) * (P.airborne ? 0.7 : 1);
    spin = damp(spin, clamp(e * k, -SPIN_MAX, SPIN_MAX), 12, dt); yaw = wrap(yaw + spin * dt);
  }

  /* ---- Odak ve eğim ---- */
  function follow(dt, P, hs, walk, snap) {
    const y = P.pos.y + (walk ? 1.35 : P.mode === 'crash' ? 0.5 : 1.02);
    if (snap) { foc.set(P.pos.x, y, P.pos.z); vy = 0; } else {
      foc.x = damp(foc.x + P.vel.x * dt, P.pos.x, 14, dt); foc.z = damp(foc.z + P.vel.z * dt, P.pos.z, 14, dt); // hızla birlikte: geride kalmaz, titremez
      vy = damp(vy, P.vel.y, vy < P.vel.y - 3 ? 16 : 9, dt); foc.y = damp(foc.y + vy * dt, y, 8, dt); // basamak tıkırtısını yutar, inişte hafifçe çöker
    }
    slope = snap ? 0 : damp(slope, P.airborne || walk ? 0 : clamp(Math.atan2(P.vel.y, Math.max(hs, 3)), -0.6, 0.4), 3, dt);
    // Önünde boşluk var mı? Zemin, gidilen eğimin ne kadar altına iniyor
    let deep = 0; if (P.grounded && !walk && hs > 1.5) {
      const reach = 4 + hs * 0.55, fx = P.vel.x / hs, fz = P.vel.z / hs; let h = P.pos.y;
      for (let i = 0; i < EDGE.length; i++) { const d = reach * EDGE[i]; h = ground.height(P.pos.x + fx * d, P.pos.z + fz * d, h + 0.7); deep = Math.max(deep, (P.pos.y + slope * d - h) / d); }
    }
    const goal = sat((deep - 0.12) / 0.7); drop = snap ? 0 : damp(drop, P.airborne ? drop : goal, goal > drop ? 3 : 1.8, dt);
  }

  /** Yan kayma: merdivende 22°, uzun uçuşta 17°, harekette 25° (burnun indiği, süspansiyonun çalıştığı böyle görünür); açık olan yanı seçer ve iniş ya da uçuş boyunca değiştirmez. */
  function flank(dt, P, a, pit, walk, left, snap) {
    let k = 0; if (P.stair?.on && !P.airborne && !walk) { k = FLANK; if (!sideDir) { const L = probe(a + k, pit, 5), R = probe(a - k, pit, 5); sideDir = Math.max(L, R) < 2.2 ? 0 : Math.abs(L - R) < 0.6 ? (P.steer > 0.1 ? -1 : 1) : L > R ? 1 : -1; } }
    else if (P.airborne && P.mode === 'ride' && !walk) {
      const show = P.trick || Math.abs(P.flip) > 0.5 || Math.abs(P.spin) > 0.9;
      if (show ? P.airTime > 0.12 && left > 0.24 : P.airTime > 0.3 && P.airTime + left > 0.9 && left > 0.34) k = show ? 0.44 : 0.3;
      if (k && !sideDir) { const L = probe(a + 0.45, pit, 5), R = probe(a - 0.45, pit, 5); sideDir = Math.max(L, R) < 2.6 ? 0 : Math.abs(L - R) < 0.6 ? (P.steer > 0.1 ? -1 : 1) : L > R ? 1 : -1; }
    } else if (Math.abs(side) < 0.03) sideDir = 0;
    side = snap ? 0 : damp(side, k * sideDir, k ? 4 : 3.5, dt);
  }

  /** Düz sürüşte küçük yan bakış; o yanda duvar varsa tam arkaya döner. Yan kayma başlayınca ona bırakır. */
  function aside(dt, P, a, pit, walk, sk, snap) {
    if ((asideT -= dt) <= 0 || snap) { asideT = 0.15; const d = probe(a + BIAS * 3, pit, dist); if (d < dist * 0.8) open = 0; else if (d > dist * 0.95) open = 1; }
    const to = walk || P.mode === 'crash' ? 0 : BIAS * open * (1 - sat(sk)); bias = snap ? to : damp(bias, to, to < bias ? 3 : 1.2, dt);
  }

  /** Arkası kapalıysa yeterli mesafeyi veren en küçük kayma + yükselme. Aday taraması saniyede sekiz kez yapılır. */
  function dodge(dt, P, a, pit, walk, hs, snap) {
    const need = Math.min(dist, 2.6) * 0.86; let best = P.mode === 'crash' && clear > 1.6 ? 9 : probe(a, pit, dist); dodgeT -= dt;
    if (best >= need) wantL = wantS = 0;
    else if (dodgeT <= 0 || snap) {
      dodgeT = 0.12; wantL = wantS = 0;
      for (let i = 0; i < DODGE.length && best < need; i++) {
        const dy = DODGE[i][0], dl = DODGE[i][1]; if (dy && (walk || hs > 5)) continue;
        const y = swing < -0.05 ? -dy : dy, e = Math.min(1.3, pit + dl); let d = probe(a + y, e, dist); if (y) d = Math.min(d, probe(a + y * 0.72, e, dist));
        if (d > best + 0.12) { best = d; wantL = dl; wantS = y; }
      }
    }
    lift = snap ? wantL : damp(lift, wantL, wantL > lift ? 7 : 2.2, dt); swing = snap ? wantS : damp(swing, wantS, wantS ? 6 : 2.4, dt);
  }

  /** Kask kamerası: sürücünün gözünden. Yunuslama hafifletilir, ufuk az yatar. */
  function helmet(dt, P, head) {
    nod = damp(nod, clamp(P.pitch, -7, 7) * (P.airborne ? 0.85 : 0.5), P.airborne ? 16 : 7, dt); near = false; const a = P.yaw + oy, p = nod - 0.16 - op - drop * 0.12;
    pos.copy(head); pos.x += Math.sin(P.yaw) * 0.14; pos.z += Math.cos(P.yaw) * 0.14; camera.position.copy(pos);
    tgt.set(pos.x + Math.sin(a) * Math.cos(p), pos.y + Math.sin(p), pos.z + Math.cos(a) * Math.cos(p)); camera.lookAt(tgt);
    roll = damp(roll, reduced ? 0 : -P.lean * 0.2, 5, dt); camera.rotateZ(roll); fov = damp(fov, 76 + (reduced ? 0 : sat((Math.hypot(P.vel.x, P.vel.z) - 5) / 15) * 6), 4, dt);
  }

  function chase(dt, P, hs, walk, snap) {
    const F = walk ? WALK : FRAMES[mode] || FRAMES[0], a = yaw + oy, L = P.airborne && P.landing, left = L ? L.t : 1.2, fall = P.airborne ? clamp(-P.vel.y * 0.02, -0.08, 0.24) : 0;
    const S = P.stair, onStair = S && !walk ? S.k : 0; stair = snap ? 0 : damp(stair, onStair, 5, dt);
    const pit = clamp(F[1] + op + clamp(-slope, -0.32, 0.5) * lerp(0.62, 0.45, stair) + drop * 0.26 * (1 - 0.85 * stair) + fall, -0.4, 1.35); flank(dt, P, a, pit, walk, left, snap); const sk = Math.abs(side) / 0.44;
    aside(dt, P, a, pit, walk, sk, snap);
    // Hızlanınca mercek açılır, kamera o kadar yaklaşır: sürücü ekranda küçülmez, çevresi akar
    const base = camera.aspect < 0.8 ? 74 : lerp(62, 58, sat((camera.aspect - 1.7) / 0.5)), dolly = Math.tan(base * 0.00873) / Math.tan((snap ? base : fov) * 0.00873);
    const full = (F[0] * dolly * (1 - 0.16 * stair) * (1 + 0.08 * sat(hs / 18)) + drop * 0.3 * (1 - stair) + (P.airborne ? Math.min(0.8, P.airTime * 0.7) : 0) + sk * 0.4 + (P.mode === 'crash' ? 1 : 0)) * (input.zoom ?? 1); dist = snap ? full : damp(dist, full, 3, dt);
    dodge(dt, P, a + side + bias, pit, walk, hs, snap);
    // Yer: katı engelin hep önünde. Az sonra kapanacak yere ve beze (şemsiye, tente) yumuşak yaklaşır: köşe dönerken görüntü sıçramaz. Duvar dibinden geçerken yandan da pay bırakır
    const b = a + side + bias + swing, e = Math.min(1.38, pit + lift - sk * 0.1), next = hs > 2 || Math.abs(spin) > 0.3 ? Math.max(1.8, soon(P, b, e, dist)) : dist, wall = probe(b, e, dist, false), bez = veil(foc.x, foc.y + 0.15, foc.z, dir, dist);
    if (next <= hold || (holdT -= dt) <= 0) { hold = next; holdT = SOON; } clear = Math.min(clear, dist);
    if (snap || wall <= clear) { clear = Math.max(0.7, wall); pull = 0; } else { const to = Math.min(wall, bez, hold); glide(to, to < clear ? 0.2 : 0.5, dt); } const d = clamp(Math.min(clear, dist), 0.7, 12); near = d < 1.05;
    pos.copy(foc).addScaledVector(dir, d); pos.y += 0.15; const g = ground.height(pos.x, pos.z, pos.y + 0.3) + 0.26; if (pos.y < g && g - pos.y < 0.5) pos.y = g;
    if (d > 1.4) { ground.collide(pos.x, pos.z, 0.3, pos.y - 0.2, pos.y + 0.2, hit); if (hit.hit && Math.hypot(hit.x - pos.x, hit.z - pos.z) < 0.35) { pos.x = hit.x; pos.z = hit.z; } }
    // Bakış: sürücünün biraz önü; tepeden bakarken yakını
    const up = Math.min(1, lift), ahead = (F[2] + up * (1 - up) * 1.2 - up * (F[2] - 0.9)) * (1 - sk * 0.7), ta = a + swing * 0.4;
    tgt.set(foc.x + Math.sin(ta) * ahead, foc.y + (walk ? 0.05 : -0.02) - up * up * 0.2, foc.z + Math.cos(ta) * ahead);
    // Uçuşta inilecek yer de kadraja girer; sürücü karenin dışına itilmez
    const h = Math.hypot(tgt.x - pos.x, tgt.z - pos.z), p0 = Math.atan2(pos.y - tgt.y, h); let more = drop * 0.12 + stair * 0.06;
    if (L) { const low = Math.atan2(pos.y - L.y, Math.hypot(L.x - pos.x, L.z - pos.z)), me = Math.atan2(pos.y - foc.y, d), top = me + camera.fov * 0.0055; more = clamp((low + me) / 2, p0, top) - p0; more *= sat((P.pos.y - L.y) / 2.5) * sat(P.airTime * 5); }
    look = snap ? 0 : damp(look, Math.max(0, more), 4.5, dt); if (h > 0.2) tgt.y = pos.y - Math.tan(Math.min(1.4, p0 + look)) * h;
    shake = damp(shake, 0, 7, dt); const s = shake * shake * 0.06;
    const j = reduced ? 0 : jolt * JOLT; jolt = 0; camera.position.set(pos.x + Math.sin(t * 61) * s, pos.y + Math.sin(t * 53 + 1) * s, pos.z + Math.sin(t * 67 + 2) * s); tgt.y -= j; camera.lookAt(tgt); // teker kalkarken görüntü iner: vuruş aynı anda ikisinde görünür
    roll = damp(roll, reduced ? 0 : -P.lean * 0.045 * sat(hs / 9), 4, dt); camera.rotateZ(roll);
    fov = snap ? base : damp(fov, base + (reduced ? 0 : sat((hs - 4) / 12) * 12 + stair * 3 + drop * 2), 3, dt); // geniş ekranda dikey açı biraz dardır: yanlar uzamaz

  }

  const C = {
    get yaw() { return yaw + oy; }, get mode() { return mode; }, set mode(m) { mode = ((m % CAM_MODES.length) + CAM_MODES.length) % CAM_MODES.length; },
    /** Kamera sürücünün içine girecek kadar yakın mı (main sürücüyü gizler). */
    get near() { return near; }, get side() { return side; }, get lift() { return lift; }, get drop() { return drop; },
    /** Bisikletin bu karede yediği basamak vuruşu (avatar.js). */
    jolt(v) { jolt = v; },
    kick(v) { if (!reduced && v > 0.25) shake = Math.min(0.9, Math.max(shake, v)); },
    snap(P) { oy = op = roll = shake = turn = nod = look = pull = holdT = 0; clear = hold = 12; side = lift = swing = sideDir = 0; C.update(1, P, null, true); },
    update(dt, P, head, snap = false) {
      t += dt; const walk = P.mode === 'walk', hs = Math.hypot(P.vel.x, P.vel.z); steer(dt, P, hs, walk, snap); follow(dt, P, hs, walk, snap);
      if (mode === HELMET && P.mode === 'ride' && head) helmet(dt, P, head); else chase(dt, P, hs, walk, snap);
      if (Math.abs(camera.fov - fov) > 0.02) { camera.fov = fov; camera.updateProjectionMatrix(); }
    },
  };
  return C;
}
