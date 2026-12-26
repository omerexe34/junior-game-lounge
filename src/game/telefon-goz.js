import { clamp, damp, lerp, sat, smooth, wrap } from '../core/math.js';

/**
 * Telefonun objektifi: nereye bakar, ne kadar yakın, el nasıl titrer, arkadaşı nasıl izler. Sahneden habersizdir; yalnız sayı tutar, kare başına nesne üretmez (tests/telefon.test.mjs).
 * yaw, pitch: istenen bakış (rad). Ekrana giden bakış lookYaw, lookPitch, roll'dur: üstüne elin payı biner.
 * İzleyen, iyi bir filmcinin yaptığını yapar: hareketi biraz geç fark eder, sonra gidilen yöne boşluk bırakarak onunla döner; uçanı da ineceği yeri de çerçevede tutar.
 */
export const LENSES = [0.5, 1, 3], NEAR = 0.5, FAR = 6;
const TAN = Math.tan(22 * Math.PI / 180), SELF = 58 * Math.PI / 180; // 1x: dikeyde 44 derece (yatay telefonda 26 mm'lik göz); ön kamera
const UP = 1.25, DOWN = -1.15, FAST = 5.5; // bakışın sınırları (rad), elin en hızlı dönüşü (rad/sn)
const BIG = 0.6; // izlenen çerçevenin boyunun en çok bu kadarı: yanından geçerken objektif açılır
const SWING = 2.4; // rad/sn: arkadaş birden başka yere geçince (yukarı ışınlandı, dublör başa döndü) telefon ona kırbaç gibi değil, bu hızla döner
const LEAD = 0.3, ROOM = 0.3; // sn: gidilen yöne bırakılan pay; çerçevenin yarısının en çok bu kadarı
/** z yakınlığında dikey görüş açısı (rad). */
export const fovOf = z => 2 * Math.atan(TAN / z);

export function createEye() {
  let time = 0, calm = 0, panY = 0, panP = 0, wY = 0, wP = 0, rate = 0, rateP = 0, step = 0, auto = 1, grip = 1; // grip: hedef elde mi; yeni ya da yer değiştirmiş hedefe dönülürken 0'dan 1'e çıkar
  const E = {
    yaw: 0.001, pitch: 0.001, lookYaw: 0.001, lookPitch: 0.001, roll: 0.001, zoom: 1.001, lens: 1, want: 1.001, /** Ön kamera. */ self: false, /** Elin titreyişinin yer payı (m). */ dx: 0.0001, dy: 0.0001,
    /** Çerçevenin en/boy oranı (yan sınır buna göre). */ aspect: 16 / 9, /** Yakınlığı izleyen kendisi ayarlasın mı: oyuncu iki parmakla dokununca bırakır. */ easy: true, still: 0.001,
    get fov() { return E.self ? SELF : fovOf(E.zoom); },
    start(yaw, pitch = 0) { E.yaw = E.lookYaw = yaw; E.pitch = E.lookPitch = pitch; panY = panP = wY = wP = rate = rateP = 0; calm = 0; E.zoom = E.want = E.lens = 1; E.easy = true; auto = grip = 1; },
    /** Parmak: k ekran yüksekliğinin payı. Çerçevedeki nokta parmağın altında kalır: yakınken ince, uzakken geniş döner. */
    drag(kx, ky) { const f = E.fov; panY += kx * f; panP += ky * f; calm = 0; },
    /** Ok tuşu ya da çubuk: -1..1, saniyede dönüş. */
    push(x, y, dt) { if (x || y) E.drag(-x * dt * 1.1, y * dt * 0.8); },
    pinch(k) { E.want = clamp(E.want * k, NEAR, FAR); E.easy = false; E.lens = 0; for (const l of LENSES) if (Math.abs(E.want / l - 1) < 0.06) E.lens = l; },
    pick(l) { E.want = E.lens = l; E.easy = true; auto = 1; },
    turn(self) { if (E.self === self) return; E.self = self; E.yaw = E.lookYaw = wrap(E.yaw + Math.PI); E.pitch = E.lookPitch = self ? -0.06 : -E.pitch * 0.5; panY = panP = wY = wP = 0; },
    /** Takip bırakıldı ya da başkasına geçildi. */ lose() { rate = rateP = grip = 0; E.easy = true; auto = 1; },
    /**
     * Bir kare. t: izlenen ya da null { x, y, z (gövdesinin ortası), vx, vy, vz, tall (m), fresh: bu karede başka yere geçti }; (ex, ey, ez): objektifin yeri. walk: filmcinin yürüyüşü (m/s).
     */
    update(dt, t, ex, ey, ez, walk = 0) {
      time += dt; let turning = 0;
      if (t && !E.self) {
        const dx = t.x - ex, dy = t.y - ey, dz = t.z - ez, flat = Math.max(0.4, Math.hypot(dx, dz)), d = Math.hypot(flat, dy), half = E.fov / 2, wide = Math.atan(Math.tan(half) * E.aspect), a = Math.atan2(dx, dz), b = Math.atan2(dy, flat);
        if (E.easy) { const size = t.tall / (2 * d * Math.tan(fovOf(E.want) / 2)); const big = size > BIG; auto = damp(auto, big ? Math.max(BIG / size, Math.min(1, 0.6 / E.want)) : clamp(0.3 / size, 1, E.want < 1 ? 1.6 : 2.4), big && size * auto > BIG ? 6 : 1.7, dt); } // uzaktan gelen küçük kalmasın, yanından geçen çerçeveye sığsın
        // Açısının hızı: el onu bir an geç öğrenir, sonra onunla birlikte döner
        const sy = (t.vx * dz - t.vz * dx) / (flat * flat), sp = (t.vy * flat - dy * (t.vx * dx + t.vz * dz) / flat) / (d * d);
        if (t.fresh) rate = rateP = grip = 0; const fast = lerp(SWING, FAST, grip); rate = damp(rate, clamp(sy, -FAST, FAST), 9, dt); rateP = damp(rateP, clamp(sp, -FAST, FAST), 11, dt); const lead = clamp(sy * LEAD, -wide * ROOM, wide * ROOM), leadP = clamp(sp * 0.3, -half * 0.3, half * 0.1), eY = wrap(a + lead - E.yaw), eP = b + leadP - E.pitch;
        const k = 5.5 + 9 * smooth(0.35, 0.85, Math.abs(wrap(a - E.yaw)) / wide), kp = 7 + 11 * smooth(0.22, 0.7, Math.abs(b - E.pitch) / half); // kaçmak üzereyse el hızlanır
        wY = damp(wY, clamp(rate + eY * k * 0.55, -fast, fast), k * 1.7, dt); wP = damp(wP, clamp(rateP + eP * kp * 0.55, -fast, fast), kp * 1.7, dt); E.yaw = wrap(E.yaw + wY * dt); E.pitch += wP * dt;
        // Son sınır: arkadaş çerçeveden çıkmaz (tepesinden geçmedikçe)
        const oY = wrap(a - E.yaw), oP = b - E.pitch, mY = wide * 0.72, mP = half * 0.5; if (grip < 1) grip = Math.abs(oY) < mY && Math.abs(oP) < mP ? Math.min(1, grip + dt * 4) : grip; if (grip === 1 && Math.abs(oY) > mY) E.yaw = wrap(E.yaw + (oY - Math.sign(oY) * mY) * (1 - Math.exp(-14 * dt))); if (grip === 1 && Math.abs(oP) > mP) E.pitch += (oP - Math.sign(oP) * mP) * (1 - Math.exp(-14 * dt));
        turning = Math.abs(wY) + Math.abs(wP); panY = panP = 0;
      } else { wY = damp(wY, 0, 9, dt); wP = damp(wP, 0, 9, dt); E.yaw = wrap(E.yaw + wY * dt); E.pitch += wP * dt; auto = damp(auto, 1, 3, dt); // bırakılan takip birden durmaz
        const k = 1 - Math.exp(-24 * dt), qy = panY * k, qp = panP * k; panY -= qy; panP -= qp; E.yaw = wrap(E.yaw + qy); E.pitch += qp; turning = dt > 0 ? (Math.abs(qy) + Math.abs(qp)) / dt : 0; }
      E.pitch = clamp(E.pitch, DOWN, UP); const z = E.want * (E.easy && t ? auto : 1); E.zoom = Math.abs(z / E.zoom - 1) < 1e-4 ? z : Math.exp(damp(Math.log(E.zoom), Math.log(z), 11, dt));
      // El: iki elle tutulan telefon hafifçe gezinir; kıpırdamadan durunca nefes kadar kalır, yürürken adımla sallanır
      calm = turning > 0.05 || walk > 0.2 ? Math.max(0, calm - dt * 3) : Math.min(1, calm + dt / 2.2); E.still = calm; step += walk * dt * 4.2; const s = lerp(1, 0.3, smooth(0, 1, calm)) / Math.pow(Math.max(0.5, E.zoom), 0.55), w = sat(walk / 2.7) / Math.max(1, E.zoom * 0.6);
      const a1 = Math.sin(time * 0.9 + 1) + 0.6 * Math.sin(time * 1.7 + 2.3) + 0.28 * Math.sin(time * 4.3), a2 = Math.sin(time * 0.7) + 0.6 * Math.sin(time * 2.1 + 0.7) + 0.3 * Math.sin(time * 5.1 + 1);
      E.lookYaw = E.yaw + a1 * 0.0042 * s + Math.sin(step) * 0.006 * w; E.lookPitch = E.pitch + a2 * 0.0038 * s + Math.sin(step * 2) * 0.007 * w; E.roll = (Math.sin(time * 0.53 + 0.4) + 0.4 * Math.sin(time * 1.9)) * 0.005 * s + Math.sin(step + 0.6) * 0.008 * w - clamp(wY * 0.012, -0.03, 0.03);
      E.dx = Math.sin(time * 0.8) * 0.006 * s + Math.sin(step) * 0.014 * w; E.dy = Math.sin(time * 1.1 + 2) * 0.005 * s + Math.sin(step * 2) * 0.012 * w;
    },
  };
  return E;
}
