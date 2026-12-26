import { clamp } from './math.js';

export const TURN = 0.0066, TIP = 0.0048;   // rad/px: parmağın yolundan bakışın dönüşü (yana, dikey). 480 px yarım tur; bu katsayıyı kullanan her yerde el aynı alışkanlığı bulur
const QUICK = 0.017;                        // sn: titreyen dokunuşu yumuşatan süre; yolun %95'i 50 ms'de ekrandadır
const FLING = [150, 2600], FADE = 0.15;     // px/sn: bundan yavaş bırakılan bakış yerinde durur, en hızlısı; sn: fırlatılan bakışın sönmesi
const FEEL = 0.05, BLANK = 0.03;                        // sn: bırakma hızının ölçüldüğü süre: durup kalkan parmak fırlatmaz; dokunuş ekranı bir kareyi olaysız geçebilir
const TAP = [0.22, 10], TWICE = [0.36, 60]; // çift dokunuş: [süre (sn), yol (px)] ve [ara (sn), uzaklık (px)]
const NEAR = 24;                            // px: birbirine değen parmaklarda oran çıldırmasın

/**
 * Parmaktan bakışa: takip kamerası, garaj, telefon ve bank aynı eli kullanır. DOM'a ve saate bakmaz.
 *   down(no, x, y) · move(no, x, y) · up(no) · release(): parmaklar (px), olay geldikçe
 *   push(dx, dy): fare tekeri, oyun kolu gibi parmaksız dönüş
 *   step(dt): karede bir kez. Aynı nesneyi döner: { x, y: bu karede dönülecek yol (px, TURN ve TIP ile çarpılır), zoom: iki parmağın uzaklık çarpanı (1'den büyük: uzaklaş),
 *     held: parmak basılı, busy: basılı ya da hâlâ dönüyor, back: çift dokunuldu }
 * Kaç karede okunursa okunsun toplam yol parmağınkidir. Tek parmak çevirir, bırakınca kısa süre süzülür; iki parmak yalnız uzaklığı ayarlar.
 */
export function createLook() {
  const F = [], out = { x: 0, y: 0, zoom: 1, held: false, busy: false, back: false };
  let owedX = 0, owedY = 0, rawX = 0, rawY = 0, velX = 0, velY = 0, zoom = 0, owedZ = 0, far = 0, clock = 0, calm = 0, tapT = -9, tapX = 0, tapY = 0, back = false, drop = false;
  const find = id => { for (let i = 0; i < F.length; i++) if (F[i].id === id) return i; return -1; };
  const span = () => Math.max(NEAR, Math.hypot(F[0].x - F[1].x, F[0].y - F[1].y));
  const L = {
    get held() { return F.length > 0; }, get count() { return F.length; },
    down(id, x, y) {
      if (find(id) >= 0 || F.length > 1) return false; F.push({ id, x, y, x0: x, y0: y, far: 0, t: clock, two: F.length > 0 }); velX = velY = calm = 0; drop = false; if (F.length > 1) { F[0].two = true; far = span(); } return true;
    },
    move(id, x, y) {
      const i = find(id); if (i < 0) return; const f = F[i], dx = x - f.x, dy = y - f.y; f.x = x; f.y = y; f.far = Math.max(f.far, Math.hypot(x - f.x0, y - f.y0));
      if (F.length > 1) { const s = span(); zoom += Math.log(far / s); far = s; } else { rawX += dx; rawY += dy; }
    },
    up(id, tap = true) {
      const i = find(id); if (i < 0) return; const [f] = F.splice(i, 1); if (F.length) return; drop = !f.two;
      if (!tap || f.two || f.far > TAP[1] || clock - f.t > TAP[0]) { tapT = -9; return; }
      if (clock - tapT < TWICE[0] && Math.hypot(f.x - tapX, f.y - tapY) < TWICE[1]) { back = true; tapT = -9; } else { tapT = clock; tapX = f.x; tapY = f.y; }
    },
    push(dx, dy) { owedX += dx; owedY += dy; }, pinch(k) { zoom += Math.log(k); },
    release() { F.length = 0; owedX = owedY = rawX = rawY = velX = velY = zoom = owedZ = 0; back = drop = false; tapT = -9; },
    step(dt) {
      clock += dt; const k = 1 - Math.exp(-dt / QUICK);
      if (dt > 0 && F.length && ((calm += dt) > BLANK || rawX || rawY)) { const m = 1 - Math.exp(-calm / FEEL); velX += (rawX / calm - velX) * m; velY += (rawY / calm - velY) * m; calm = 0; } // olaysız geçen tek kare duruş değildir
      owedX += rawX; owedY += rawY; rawX = rawY = 0; owedZ += zoom; zoom = 0;
      if (drop) { drop = false; const v = Math.hypot(velX, velY); if (v < FLING[0]) velX = velY = 0; else { const c = Math.min(1, FLING[1] / v); velX *= c; velY *= c; } }
      if (!F.length && (velX || velY)) { const q = FADE * (1 - Math.exp(-dt / FADE)); owedX += velX * q; owedY += velY * q; const e = Math.exp(-dt / FADE); velX *= e; velY *= e; if (Math.hypot(velX, velY) < 12) velX = velY = 0; }
      out.x = owedX * k; out.y = owedY * k; owedX -= out.x; owedY -= out.y; if (Math.abs(owedX) + Math.abs(owedY) < 0.02) { out.x += owedX; out.y += owedY; owedX = owedY = 0; }
      const z = owedZ * k; owedZ -= z; if (Math.abs(owedZ) < 1e-4) owedZ = 0; out.zoom = Math.exp(z); out.held = F.length > 0; out.busy = out.held || Math.abs(out.x) + Math.abs(out.y) > 0.05; out.back = back; back = false; return out;
    },
  };
  return L;
}
/** Kendi bakışını tutan yerler için (bank, seyir): o { yaw, pitch }. Yana sürüklenen yana, aşağı sürüklenen aşağı bakar; sınıra dayanan parmak geri dönerken boşluk bulmaz. */
export const turnBy = (o, look, sens = 1, low = -1.2, high = 1.2) => { o.yaw -= look.x * TURN * sens; o.pitch = clamp(o.pitch - look.y * TIP * sens, low, high); return o; };
