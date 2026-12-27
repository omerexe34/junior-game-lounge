import { clamp, lerp, sat, wrap } from '../core/math.js';
import { readState } from './codec.js';

/**
 * Başka telefondaki bir sürücünün hareketi. Durumlar saniyede on iki kez ve hep biraz geç gelir; sürücü bu yüzden kısa bir süre (olağan hatta 150 ms) geriden,
 * iki durumun arasından akıtılarak gösterilir. Gecikme her sürücüde ölçülür: hat düzgünse kısalır, takılıyorsa uzar; değişirken zamanın akışı en çok onda bir oynar, göz görmez.
 * Durum gelmeyince çeyrek saniye kendi hızıyla sürer, sonra yavaşlayıp durur; susmaya devam ederse kaybolur (shown).
 */
const KEEP = 32, DELAY = [110, 420], MARGIN = 12; // tutulan durum sayısı; gösterim gecikmesinin sınırları ve payı (ms)
const AHEAD = 3000; // ms: bundan ilerideki durum gelecekten değil, 16 bitlik saatin bir tur gerisinden gelir (çoktan kopmuş birinin odada kalan son durumu)
const COAST = 0.25, SILENT = 1700, QUIET = 5200; // sn: kendi hızıyla sürdüğü süre; ms: bu kadar susan kaybolur (duran sürücü iki saniyede bir yazar)
const STEP = 1.6, TRAIL = 48; // m: izin iki noktası arası; nokta sayısı
const G = 12; // physics.js: yerçekimi

const blank = () => ({ t: 0.5, x: 0.5, y: 0.5, z: 0.5, vx: 0.5, vy: 0.5, vz: 0.5, yaw: 0.5, pitch: 0.5, lean: 0.5, steer: 0.5, crouch: 0.5, manual: 0.5, k: 0.5, spin: 0.5, compF: 0.5, compR: 0.5, mode: 'ride', trick: null, air: false, pedal: false, brake: false, stairs: false, skid: false, still: false, jump: false });
/** Olduğu gibi gösterilen (arası alınmayan) alanlar. */
function marks(v, s) { v.t = s.t; v.mode = s.mode; v.air = s.air; v.pedal = s.pedal; v.brake = s.brake; v.stairs = s.stairs; v.skid = s.skid; v.still = s.still; }
function copy(v, s) { marks(v, s); v.x = s.x; v.y = s.y; v.z = s.z; v.vx = s.vx; v.vy = s.vy; v.vz = s.vz; v.yaw = s.yaw; v.pitch = s.pitch; v.lean = s.lean; v.steer = s.steer; v.crouch = s.crouch; v.manual = s.manual; v.k = s.k; v.spin = s.spin; v.compF = s.compF; v.compR = s.compR; v.trick = s.trick; }
/** a açısından b'ye, uçlardaki dönüş hızlarıyla (rad/ms) yumuşak geçiş. h: aradaki süre (ms). */
function swing(a, b, da, db, s, h) { const d = wrap(b - a), s2 = s * s, s3 = s2 * s; return a + (3 * s2 - 2 * s3) * d + (s3 - 2 * s2 + s) * h * da + (s3 - s2) * h * db; }

export class Track {
  constructor() {
    this.ring = Array.from({ length: KEEP }, blank); this.n = 0; this.delay = 160.5; this.need = 150.5; this.base = -1.5; this.live = false; this.on = true;
    /** Görünen pay, 0..1. */
    this.shown = 0.001;
    /** Şu an gösterilen durum: codec.js'teki alanlar, speed (baktığı yönde, m/s), fresh (başka yere ışınlandı: modelin yayları sıfırlansın), hidden (görünmüyor). */
    this.view = { ...blank(), speed: 0.5, fresh: true, hidden: true }; this.err = [0.001, 0.001, 0.001]; this.was = [0.5, 0.5, 0.5];
    this.trail = new Float32Array(TRAIL * 4); this.trails = 0;
  }
  /** Oyunu arka planda olan sürücü susması beklenmeden kaybolur. Kopan ise beklenir: hattı çoğu kez bir saniyede döner, göz kırpmasın. */
  present(on) { this.on = on; }
  /** i. en yeni durum (0: sonuncu). */
  at(i) { return this.ring[(this.n - 1 - i + KEEP) % KEEP]; }
  /** Gelen durum. b, o: codec.js; now: sunucunun saati. */
  push(b, o, now) {
    const s = this.ring[this.n % KEEP], p = this.n ? this.at(0) : null; readState(b, o, now, s); if (s.t > now + AHEAD) return; if (p && s.t <= p.t) { if (p.t - s.t < 3000) return; this.n = 0; this.base = -1.5; return this.push(b, o, now); } // eskisi atılır; saat baştan kurulduysa baştan başlanır
    const h = p ? (s.t - p.t) / 1000 : 0; s.jump = !p || h > 4 && !p.still || Math.hypot(s.x - p.x - (s.vx + p.vx) / 2 * h, s.y - p.y - (s.vy + p.vy) / 2 * h, s.z - p.z - (s.vz + p.vz) / 2 * h) > 1.6 + 7 * h; if (++this.n >= KEEP * 4) this.n -= KEEP * 2;
    if (p && !p.still) { const late = Math.min(DELAY[1], now - p.t); this.need = Math.max(late, this.need + (late - this.need) * 0.04); } // önceki durum, bu gelene dek ne kadar eskidi: takılmadan akması için gereken gecikme odur
    if (s.jump) this.trails = 0; if (s.mode !== 'ride' || s.air) return; const T = this.trail, i = (this.trails - 1 + TRAIL) % TRAIL * 4; if (this.trails && Math.hypot(s.x - T[i], s.z - T[i + 2]) < STEP) return;
    const k = this.trails % TRAIL * 4; T[k] = s.x; T[k + 1] = s.y; T[k + 2] = s.z; T[k + 3] = s.yaw; if (++this.trails >= TRAIL * 4) this.trails -= TRAIL * 2;
  }
  /** Sürücünün geçtiği yolda, ondan en az back metre geride bir yer: { x, y, z, yaw } ya da null. Oradan gerçekten geçilmiştir: duvarın içi ya da boşluk olamaz. */
  behind(back = 5) {
    const T = this.trail, s = this.n && this.at(0); if (!s || !this.trails) return null; let k = 0;
    for (let i = this.trails - 1; i >= Math.max(0, this.trails - TRAIL); i--) { k = i % TRAIL * 4; if (Math.hypot(T[k] - s.x, T[k + 2] - s.z) >= back) break; } return { x: T[k], y: T[k + 1], z: T[k + 2], yaw: T[k + 3] };
  }
  /** now anında (sunucunun saati) görüneceği hâl; dt gerçek saniye. Hiç durumu yoksa null. */
  sample(now, dt) {
    if (!this.n) return null; const v = this.view, last = this.at(0), count = Math.min(this.n, KEEP); this.delay += clamp((clamp(this.need + MARGIN, DELAY[0], DELAY[1]) - this.delay) * 2, -60, 110) * dt;
    const T = now - this.delay; let i = 0; while (i < count - 1 && this.at(i).t > T) i++; const a = this.at(i), b = i ? this.at(i - 1) : null; let jumped = false;
    for (let k = i; k < count && this.at(k).t > this.base; k++) if (this.at(k).jump) jumped = true; this.base = a.t; if (!b || b.jump || a.t > T) this.coast(a, Math.max(0, T - a.t) / 1000, i + 1 < count && !a.jump ? this.at(i + 1) : null); else this.between(a, b, i, T);
    // Tahminle gerçek arasındaki fark birden kapanmaz, bir saniyenin beşte birinde erir. Işınlanan sürücü yeni yerinde belirir
    const E = this.err, W = this.was; v.fresh = !this.live || jumped; if (!v.fresh) {
      const x = W[0] + v.vx * dt - v.x, y = W[1] + v.vy * dt - v.y, z = W[2] + v.vz * dt - v.z, d = Math.hypot(x - E[0], y - E[1], z - E[2]); if (d > 6) v.fresh = true; else if (d > 0.12 + Math.hypot(v.vx, v.vy, v.vz) * dt * 0.5) { E[0] = x; E[1] = y; E[2] = z; }
    } if (v.fresh) { E[0] = E[1] = E[2] = 0.0001; this.shown = 0.001; }
    const k = Math.exp(-9 * dt); E[0] *= k; E[1] *= k; E[2] *= k; W[0] = v.x += E[0]; W[1] = v.y += E[1]; W[2] = v.z += E[2];
    v.speed = v.vx * Math.sin(v.yaw) + v.vz * Math.cos(v.yaw); const here = this.on && now - last.t < (last.still ? QUIET : SILENT); this.shown = sat(this.shown + (here ? 5 : -4) * dt); this.live = !(v.hidden = this.shown <= 0); return v;
  }
  /** Son durumdan sonrası bilinmiyor: kendi hızıyla ve dönüşüyle, sonra yavaşlayarak. p: bir önceki durum. */
  coast(s, t, p) {
    const v = this.view; copy(v, s); if (s.still || t <= 0) return; const u = t < COAST ? t : COAST + COAST * (1 - Math.exp((COAST - t) / COAST)), slow = t < COAST ? 1 : Math.exp((COAST - t) / COAST), fall = s.air ? G * Math.min(u, COAST) : 0;
    if (p) { const h = (s.t - p.t) / 1000; v.yaw = wrap(s.yaw + clamp(wrap(s.yaw - p.yaw) / h, -8, 8) * u); if (s.air) v.pitch = wrap(s.pitch + clamp(wrap(s.pitch - p.pitch) / h, -8, 8) * u); } // yarım kalan takla da sürer
    v.x += s.vx * u; v.y += (s.vy - fall / 2) * u; v.z += s.vz * u; v.vx *= slow; v.vy = (s.vy - fall) * slow; v.vz *= slow;
  }
  between(a, b, i, T) {
    const v = this.view, start = a.still && b.t - a.t > 300 ? b.t - 120 : a.t; if (T < start) return copy(v, a); const hm = b.t - start, h = hm / 1000, s = (T - start) / hm, s2 = s * s, s3 = s2 * s; // duran sürücünün kalkışı iki saniyelik boşluğa yayılmaz
    const p1 = 3 * s2 - 2 * s3, p0 = 1 - p1, q0 = (s3 - 2 * s2 + s) * h, q1 = (s3 - s2) * h, d = (6 * s - 6 * s2) / h, e0 = 3 * s2 - 4 * s + 1, e1 = 3 * s2 - 2 * s;
    v.x = p0 * a.x + p1 * b.x + q0 * a.vx + q1 * b.vx; v.y = p0 * a.y + p1 * b.y + q0 * a.vy + q1 * b.vy; v.z = p0 * a.z + p1 * b.z + q0 * a.vz + q1 * b.vz;
    v.vx = d * (b.x - a.x) + e0 * a.vx + e1 * b.vx; v.vy = d * (b.y - a.y) + e0 * a.vy + e1 * b.vy; v.vz = d * (b.z - a.z) + e0 * a.vz + e1 * b.vz;
    const p = i + 1 < Math.min(this.n, KEEP) && !a.jump ? this.at(i + 1) : a, n = i > 1 && !this.at(i - 2).jump ? this.at(i - 2) : b, ta = b.t - p.t, tb = n.t - a.t;
    v.yaw = wrap(swing(a.yaw, b.yaw, wrap(b.yaw - p.yaw) / ta, wrap(n.yaw - a.yaw) / tb, s, hm)); v.pitch = wrap(swing(a.pitch, b.pitch, wrap(b.pitch - p.pitch) / ta, wrap(n.pitch - a.pitch) / tb, s, hm)); v.lean = swing(a.lean, b.lean, wrap(b.lean - p.lean) / ta, wrap(n.lean - a.lean) / tb, s, hm);
    v.steer = lerp(a.steer, b.steer, s); v.crouch = lerp(a.crouch, b.crouch, s); v.manual = lerp(a.manual, b.manual, s); v.compF = lerp(a.compF, b.compF, s); v.compR = lerp(a.compR, b.compR, s); v.spin = wrap(a.spin + wrap(b.spin - a.spin) * s);
    marks(v, s < 0.5 ? a : b); v.t = T; const id = v.trick = b.trick || a.trick; v.k = id ? lerp(a.trick === id ? a.k : 0, b.trick === id ? b.k : 0, s) : 0; if (v.mode === 'crash') { const c = b.mode === 'crash' ? b : a; v.k = c.k; v.crouch = c.crouch; } // kazada ikisi sayı değil koddur (net/pose.js)
  }
}
