import { clamp } from '../core/math.js';

const RAD = Math.PI / 180, DEAD = 2, FULL = 24, CURVE = 1.2; // derece: elin titremesi, tam kırma; CURVE: ortası ince ayarlı
const FOLLOW = 30, REST = 25;          // 1/sn: algılayıcının titremesini yutacak kadar; derece: sıfır en çok bu kadar yamuk tutuşta alınır

/**
 * Ekranın direksiyon gibi dönüşü (derece, sağa artı). beta/gamma tek başına yatay ve dik tutulan telefonda sıçrar; onlardan yerin yukarısı
 * hesaplanır ve ekranın kendi sağına izdüşürülür. angle: ekranın telefona göre açısı (screen.orientation.angle), iki yatay yön de çalışsın.
 */
export function wheelAngle(beta, gamma, angle) {
  const b = beta * RAD, g = gamma * RAD, a = angle * RAD, x = -Math.cos(b) * Math.sin(g), y = Math.sin(b); return -Math.asin(clamp(x * Math.cos(a) - y * Math.sin(a), -1, 1)) / RAD;
}
/** Sıfırdan sapma (derece) -> yön -1..1. */
export function leanSteer(d, strength = 1) { const a = (Math.abs(d) - DEAD) / (FULL / strength - DEAD); return a <= 0 ? 0 : Math.sign(d) * Math.pow(Math.min(1, a), CURVE); }

/** Telefonu eğerek yönlenme. Algılayıcı yalnız seçiliyken dinlenir; `seen`: bu telefonda gerçekten veri geliyor. */
export function createTilt(win = globalThis) {
  let on = false, raw = 0, zero = null, out = 0; const waiting = []; const angle = () => win.screen?.orientation?.angle ?? win.orientation ?? 90;
  const hear = e => { if (e.beta == null || e.gamma == null) return; tilt.seen = true; raw = wheelAngle(e.beta, e.gamma, angle()); while (waiting.length) waiting.pop()(); if (!on) win.removeEventListener('deviceorientation', hear); };
  const listen = () => win.addEventListener?.('deviceorientation', hear);
  const tilt = {
    seen: false, /** iPhone izin ister: orada seçenek dokununca denenir. Yeni Chrome'da işlev var ama sormaz. */ asks: typeof win.DeviceOrientationEvent?.requestPermission === 'function' && !/Chrome|Android/.test(win.navigator?.userAgent || ''),
    /** Algılayıcı varsa fn çağrılır: hemen ya da ilk veri gelince. */
    probe(fn) { if (tilt.seen) return fn(); waiting.push(fn); listen(); },
    /** Dokunuşun içinden çağrılır (izin penceresi). */
    ask() { if (tilt.asks) win.DeviceOrientationEvent.requestPermission().then(r => { if (r === 'granted') listen(); }, () => {}); },
    use(v) { if (v === on) return; on = v; if (on) listen(); else win.removeEventListener?.('deviceorientation', hear); zero = null; out = 0; },
    /** Sürüş yeniden başlıyor: telefon şimdi nasıl tutuluyorsa düz orasıdır. */
    level() { zero = null; out = 0; },
    value(dt, strength) { if (!on || !tilt.seen) return 0; zero ??= clamp(raw, -REST, REST); out += (leanSteer(raw - zero, strength) - out) * (1 - Math.exp(-FOLLOW * dt)); return out; },
  };
  return tilt;
}
