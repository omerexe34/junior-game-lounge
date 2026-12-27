import { clamp } from '../core/math.js';

/** Oyuncunun yollanan durumu: codec.js writeState'in okuduğu alanlar. Açılar ekranda görünen bisikletin açılarıdır. */
export const blankPose = () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, lean: 0, steer: 0, crouch: 0, manual: 0, mode: 'ride', trick: null, k: 0, spin: 0, compF: 0, compR: 0, air: false, pedal: false, brake: false, stairs: false, skid: false, still: false });
const SPIN = { barspin: 'barspin', tailwhip: 'whip', tabletop: 'table', whip: 'swing' };
/** Gidonun görünen açısı: hızlandıkça az döner (game/avatar.js ile aynı). */
const bars = P => P.steer * clamp(0.62 - Math.abs(P.speed) * 0.045, 0.1, 0.62) - P.slip * 0.9 + (P.stoppie?.bar || 0);

/** P: physics.js oyuncusu. paused: oyuncu menüde; ground verilir: havada durdurulan oyuncu öbür telefonlarda yerde bekler, boşlukta asılı kalmaz. */
export function poseOf(P, o, paused = false, ground = null) {
  const walk = P.mode === 'walk', T = P.trick, air = P.mode === 'ride' && P.airborne; o.x = P.pos.x; o.y = P.pos.y; o.z = P.pos.z; o.mode = P.mode; o.yaw = P.yaw + (walk ? 0 : P.turn); o.pitch = P.pitch; o.lean = P.lean;
  o.steer = P.mode === 'ride' ? bars(P) : 0; o.crouch = Math.max(0, P.crouch); o.manual = P.manual; o.trick = T ? T.id : null; o.k = T ? T.k : 0; o.spin = T && SPIN[T.id] ? P[SPIN[T.id]] : 0; o.compF = P.compF; o.compR = P.compR;
  o.air = air || walk && !P.walk.grounded; o.pedal = P.pedaling && P.grounded; o.brake = P.brake > 0.3; o.stairs = P.stair.k > 0.3; o.skid = P.skid > 0.3;
  if (o.mode === 'crash') { o.k = (P.hurt.grade | P.hurt.part << 2) / 15; o.crouch = P.hurt.seed / 15; } // kazada boş duran iki alan: bisiklet nasıl kırıldı (game/kirik-derece.js). Eski sürüm kazada bunlara bakmaz
  if (!paused) { o.vx = P.vel.x; o.vy = P.vel.y; o.vz = P.vel.z; return o; }
  o.vx = o.vy = o.vz = 0; o.pedal = o.brake = o.stairs = o.skid = false; if (o.mode === 'crash') o.mode = 'ride'; if (o.air || o.mode === 'ride') { o.air = false; o.trick = null; o.k = o.spin = o.crouch = o.manual = o.lean = o.steer = 0; if (ground) stand(o, ground); } return o;
}
/** Altındaki zemine, zeminin eğimiyle oturtur. */
function stand(o, ground) { const s = Math.sin(o.yaw) * 0.6, c = Math.cos(o.yaw) * 0.6, y = ground.height(o.x, o.z, o.y + 0.6), a = ground.height(o.x + s, o.z + c, y + 0.7), b = ground.height(o.x - s, o.z - c, y + 0.7), flat = Math.abs(a - b) < 1.3; o.y = flat ? (a + b) / 2 : y; o.pitch = flat ? Math.atan2(a - b, 1.2) : 0; }

/** Oyuncu duruyor mu: durum bir öncekiyle göze görünür biçimde aynı. */
export const same = (a, b) => a.mode === b.mode && a.trick === b.trick && (a.mode !== 'walk' || Math.abs(a.crouch - b.crouch) < 0.03) && /* oturanın tavrı */ Math.abs(a.x - b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 0.02 && Math.abs(a.yaw - b.yaw) + Math.abs(a.pitch - b.pitch) + Math.abs(a.lean - b.lean) + Math.abs(a.steer - b.steer) < 0.03 && Math.hypot(a.vx, a.vy, a.vz) < 0.15;
