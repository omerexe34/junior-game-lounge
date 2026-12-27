/**
 * Çifte çekiş: geri, ortaya, yine geri ve TUT. Ön tekerin üstünde gitmenin (game/stoppie.js) düğmesiz başlangıcıdır; ilk çekiş her zamanki frendir, hiçbir şey beklemez.
 * x: çubuğun geriye çekilişi (0..1; klavyede 0 ya da 1). Üç şey onu frenden ayırır: ilk çekiş kısadır (uzun çekiş frendir), ondan önce ara vardır (fren pompalayan art arda çeker) ve ikincisi tutulur.
 */
const UP = 0.32, BACK = 0.55, AGAIN = 0.22; // çekiş sayılan yol; ilk çekişin bu payına dönen el ortaya dönmüştür; oradan yeniden bu kadar geri gelen el ikinci kez çekmiştir (el tam ortaya varmasa da)
const FIRST = 0.3, GAP = 0.34, BOTH = 0.56; // sn: ilk çekişin en uzunu, iki çekişin arası, ikisinin başları arasının en çoğu
const REST = 0.5, HOLD = 0.09, SURE = 0.32, LOST = 0.4, IDLE = 0.12; // sn: ilk çekişten önceki ara, ikincinin tutuluşu; bundan önce bırakılan ikinci çekiş de frendir (pompalayan el); ortaya dönen elin hâlâ sürüyor sayıldığı süre; bundan azı ortadır

export function createDouble() {
  let phase = 0, t = 0, u = 0, rest = 9, peak = 0, low = 0; // t: ilk çekişten beri geçen süre, u: evrenin süresi
  return {
    get held() { return phase === 4; },
    /** Yeni saydırma: araya ekran girdi, ileri itildi. */
    clear() { if (phase) { phase = 0; rest = 0; } },
    /** fresh: yeni bir çekiş başlayabilir (yerde). -> çifte çekiş tutuluyorsa true. */
    step(dt, x, fresh = true) {
      t += dt; u += dt;
      if (phase === 0) { if (x < UP * BACK) rest += dt; else if (x >= UP) { if (rest >= REST && fresh) { phase = 1; t = u = 0; peak = x; } rest = 0; } }
      else if (phase === 1) { peak = Math.max(peak, x); if (u > FIRST) { phase = 0; rest = 0; } else if (x < peak * BACK) { phase = 2; u = 0; low = x; } }
      else if (phase === 2) { low = Math.min(low, x); if (u > GAP) { phase = 0; rest = u; } else if (x >= low + AGAIN && x >= UP) { phase = t <= BOTH ? 3 : 0; u = rest = 0; peak = x; } }
      else if (phase === 3) { peak = Math.max(peak, x); if (x < peak * BACK) { phase = 0; rest = 0; } else if (u >= HOLD) { phase = 4; t = u = 0; } }
      else if (x > IDLE && (t > SURE || x > UP * BACK)) u = 0; else if (t < SURE || u > LOST) { phase = 0; rest = 0; }
      return phase === 4;
    },
  };
}
