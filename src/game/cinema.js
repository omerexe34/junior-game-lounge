import { Vector3 } from 'three';
import { clamp, damp, lerp, sat, smooth, wrap } from '../core/math.js';
import { RULES } from './physics.js';

const SHOW = { ...RULES.kolay, low: 0, lift: 1, snap: 1 }; // çekimlerin uçuşları bu zıplamaya göre ayarlı
/**
 * Başlık ekranının sineması: şehrin en güzel basamaklarında duran sürücü, arada merdivenden merdivene transferleri yineleyen yan planlar.
 * Oyuncu nesnesinin kendisini gerçek fizikle, kendi bisikleti ve giysisiyle sürer; main bu sırada ödül ve görev olaylarını susturur.
 * Oyna deyince kısa bir perdeyle sürüşün başlayacağı yere kesilir (main.js begin).
 */
/** Duruşlar: yer, sürücünün yönü, kameranın sürücüye göre yeri (dünya açısı, uzaklık, yükseklik). Kamera basamakların altından bakar: merdiven yukarı akar, arkasında şehir ve gök kalır. */
export const HERO = [{ x: 1, z: 14, yaw: -0.5, cam: 0.5, r: 4.5, up: -0.7 }, { x: 0, z: 86.5, yaw: 0.3, cam: 0.9, r: 4.6, up: -0.85 }, { x: 0, z: -62, yaw: 0.25, cam: 0.9, r: 4.8, up: -0.95 }];
/** Gösterilecek transferler: kimlik, havadaki girdi, kameranın durduğu yan (+1 uçuş yönünün solu). */
export const JUMPS = [['c5', { trick: 'superman' }, 1], ['high6', { pitch: 1 }, -1], ['c3', { trick: 'tabletop' }, 1], ['zip7', { trick: 'nohander' }, -1], ['c7', { steer: 1 }, 1]];
const REST = 0.5; // sn
const IDLE = { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false };

export function createCinema({ camera, ground, world, ph, reduced = false }) {
  const P = ph.player, eye = new Vector3(), look = new Vector3(), aim = new Vector3(), inp = { ...IDLE }, jumps = JUMPS.map(j => ({ t: (world.transfers || []).find(q => q.id === j[0]), air: j[1], side: j[2] })).filter(j => j.t);
  let home = HERO[0], own = null, shot = null, n = -1, t = 0, end = 0, fov = 46, landed = 0, slow = 1, offX = 0, offY = 0;
  const free = (a, b) => { const d = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z), u = (b.x - a.x) / d, v = (b.y - a.y) / d, w = (b.z - a.z) / d; return ground.shade(a.x, a.y, a.z, u, v, w, d) >= d && ground.ray(a.x, a.y, a.z, u, v, w, d - 0.6, 0.35) >= d - 0.7; };

  /** Kalkışı, uçuşu ve inişi birlikte gören bir köşe arar; bulamazsa null. */
  function tripod({ t: T, side }) {
    const f = T.from, s = Math.sin(f.yaw), c = Math.cos(f.yaw), len = Math.hypot(T.to.x - f.x, T.to.z - f.z), a = { x: f.x, y: f.y + 1.2, z: f.z }, m = { x: (f.x + T.to.x) / 2, y: Math.max(f.y, T.to.y) + 1, z: (f.z + T.to.z) / 2 }, b = { x: T.to.x, y: T.to.y + 1, z: T.to.z };
    for (const h of [1.1, 2.2, 3.4]) for (const along of [0.45, 0.25, 0.05, 0.7]) for (const e of [6.5, 5, 8]) for (const k of [side, -side]) { const p = { x: f.x + s * len * along + c * e * k, z: f.z + c * len * along - s * e * k }; const g = ground.height(p.x, p.z, f.y + 2.5); p.y = Math.max(g + 0.5, T.to.y + h, f.y - 1.4 + h); if (!ground.inside(p.x, p.y, p.z) && free(p, a) && free(p, m) && free(p, b)) return p; }
    return null;
  }
  function next() {
    n++; t = 0; landed = 0; slow = 1; const j = n % 2 && !reduced && jumps.length ? jumps[(n >> 1) % jumps.length] : null; shot = null;
    if (j) {
      j.eye ??= tripod(j) || 0; if (j.eye) {
        const f = j.t.from, s = Math.sin(f.yaw), c = Math.cos(f.yaw); let y = f.y, L = 0; const col = {}; for (; L < 6; L += 0.25) { const x = f.x - s * (L + 0.25), z = f.z - c * (L + 0.25), h = ground.height(x, z, y + 0.35); if (Math.abs(h - y) > 0.4) break; ground.collide(x, z, 0.5, h + 0.35, h + 1.5, col); if (col.hit) break; y = h; }
        ph.place(f.x - s * L, y, f.z - c * L, f.yaw, j.t.minSpeed * 1.1); shot = j; eye.set(j.eye.x, j.eye.y, j.eye.z); end = 7; look.copy(P.pos); look.y += 1;
      }
    }
    if (!shot) { home = HERO[(n >> 1) % HERO.length]; ph.place(home.x, ground.height(home.x, home.z, 1e3), home.z, home.yaw); end = reduced ? 1e9 : n ? 9 : 13; look.set(P.pos.x, P.pos.y + 1.02, P.pos.z); }
    api.cutT = 0;
  }
  const api = {
    cutT: 1, get slow() { return slow; }, /** Bekleyen sürücünün fiziği yayları oturunca durur: yokuş başında ne kayar ne geri geri gider. */ get still() { return !shot && t > REST; }, get shot() { return shot ? shot.t.id : 'poz'; },
    /** Ayar ne olursa olsun bağışlayıcı kurallarla sürer: başlıkta kimse duvara çarpmasın. */
    start() { if (P.rules !== SHOW) own = P.rules; P.rules = SHOW; n = -1; next(); },
    stop() { if (own) P.rules = own; camera.clearViewOffset(); shot = null; },
    /** Bu karenin sanal girdisi. */
    input() {
      Object.assign(inp, IDLE); if (!shot) { inp.brake = 0.5; return inp; } // tam basılı fren duran bisikleti geri geri yürütür
      const f = shot.t.from, dx = P.pos.x - f.x, dz = P.pos.z - f.z, d = dx * Math.sin(f.yaw) + dz * Math.cos(f.yaw), T = P.landing ? P.landing.t : 1;
      if (P.airborne) { if (d > 0.3 && P.airTime > 0.1 && (T > 0.32 || shot.air.pitch || shot.air.steer)) Object.assign(inp, shot.air); if (Math.abs(P.flip) > 4.2) inp.pitch = 0; if (Math.abs(P.spin) > 4) inp.steer = 0; }
      else { const e = wrap(f.yaw - P.yaw); inp.steer = clamp(e * 3, -1, 1); inp.pedal = d < 0 && P.speed < shot.t.minSpeed * 1.12; inp.press = d > 1; inp.jump = !!shot.t.hop && d > -2 && d < 0; inp.brake = landed > 0.9 ? 0.4 : 0; }
      return inp;
    },
    /** Kamera; dt gerçek zaman. */
    update(dt) {
      t += dt; api.cutT += dt; P.landInfo = null; const tall = camera.aspect < 0.8;
      if (shot) {
        if (P.mode === 'crash') { if (t > 1) next(); return; }
        const past = (P.pos.x - shot.t.from.x) * Math.sin(shot.t.from.yaw) + (P.pos.z - shot.t.from.z) * Math.cos(shot.t.from.yaw); if (past > 2 && P.grounded) landed += dt;
        slow = damp(slow, P.airborne && past > 0 ? 0.55 : 1, 6, dt); aim.set(P.pos.x, P.pos.y + 0.95, P.pos.z); look.lerp(aim, 1 - Math.exp(-9 * dt)); const d = eye.distanceTo(P.pos); fov = damp(fov, clamp(2 * Math.atan(3.2 / d) * 57.3, 26, 60) * (tall ? 1.35 : 1), 4, dt);
        camera.position.copy(eye); camera.position.y += Math.sin(t * 0.8) * 0.05; if (landed > 1.5 || t > end) next();
      } else {
        const a = home.cam + Math.sin(t * 0.16) * 0.1, r = home.r * lerp(1.16, 1, smooth(0, 5, t)) * (tall ? 1.45 : 1), x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
        camera.position.set(x, Math.max(P.pos.y + home.up, ground.height(x, z, P.pos.y + 3) + 0.45) + Math.sin(t * 0.21) * 0.08, z); look.set(P.pos.x, P.pos.y + 0.8, P.pos.z); fov = 46; if (t > end) next();
      }
      // Oyunun adı sol üstte, düğmeler altta: sürücü ortanın az sağında ve üstünde, dikeyde ortada dursun
      const w = innerWidth, h = innerHeight; offX = tall ? 0 : -0.11 * w * sat((w / h - 0.8) / 0.6); offY = (tall ? 0.02 : 0.06) * h; camera.fov = fov; camera.setViewOffset(w, h, offX, offY, w, h); camera.lookAt(look); camera.updateProjectionMatrix();
    },
  };
  return api;
}
