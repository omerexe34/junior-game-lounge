/**
 * Yükleme: binici merdivenden iner (index.html #load-bar), yolu ne kadar kaldığını gösterir. Aşamalar: bildirilen p ve o aşama BAŞLARKEN geçmiş olan sürenin payı (tools/load-profile.mjs ile ölçüldü; sonuncusu, ilk
 * karenin çizilmesini bekleme). Bunlar yalnız ilk açılış içindir: her telefonun dağılımı başkadır, ölçülen süreler saklanır ve sonraki
 * açılışta binici o telefonun kendi hızında, sonuna dek düzgün iner. Her aşamada bir sonrakinin yerine doğru, beklenen sürede akar:
 * geçişi tarayıcının birleştiricisi yürütür, iş parçacığı meşgulken de durmaz.
 */
export const STAGES = [[0.05, 0], [0.2, 0.08], [0.35, 0.13], [0.6, 0.32], [0.8, 0.44], [0.9, 0.58], [0.97, 0.7], [1, 0.86]];
const KEY = 'jf-acilis', FIRST = 8; // FIRST: ilk açılışta beklenen süre (sn)

/** Saklanan ölçü: { sn: toplam, pay: aşama başına } ya da bozuksa, eskiyse null. */
export function readPast(raw) {
  try { const m = JSON.parse(raw); return m && m.sn > 0.3 && m.sn < 120 && Array.isArray(m.pay) && m.pay.length === STAGES.length && m.pay.every((v, i) => v >= (i ? m.pay[i - 1] : 0) && v < 1) ? m : null; } catch { return null; }
}

/** Dönen: (p, yazı) aşamayı bildirir; done() ölçüyü saklar. now: ms saati, memo: localStorage gibi. */
export function createLoadBar({ bar, text, now = () => performance.now(), memo = safeMemo() }) {
  const start = now(), past = readPast(memo.getItem(KEY)), share = past ? past.pay : STAGES.map(s => s[1]), whole = past ? past.sn : FIRST, at = STAGES.map(() => NaN);
  const report = (p, t) => {
    if (text && t) text.textContent = t; let i = STAGES.findIndex(s => s[0] >= p); if (i < 0) i = STAGES.length - 1; const spent = (now() - start) / 1000; at[i] = spent; if (!bar) return;
    // kalan süre: beklenen ile şimdiye kadarki gidişin ortası (bu açılış öncekinden yavaş ya da hızlı olabilir)
    const from = share[i], to = share[i + 1] ?? 1, total = from > 0.1 ? (whole + spent / from) / 2 : whole, sec = Math.max(0.2, (to - from) * total);
    const where = ((from + (to - from) * 0.97) * 100).toFixed(1); bar.style.transition = `transform ${sec.toFixed(2)}s linear`; bar.style.transform = `translate(${where}%,${where}%)`;
  };
  /** Açılış bitti. Aşaması eksik ya da arka planda beklemiş (olağandışı uzun) açılış saklanmaz. */
  report.done = () => { const sn = (now() - start) / 1000; if (at.some(Number.isNaN) || sn > (past ? past.sn * 4 : 120)) return; memo.setItem(KEY, JSON.stringify({ sn: +sn.toFixed(2), pay: at.map(v => +Math.min(0.999, v / sn).toFixed(3)) })); };
  return report;
}

/** localStorage kapalıysa sessizce boş durur. */
function safeMemo() {
  return { getItem(k) { try { return localStorage.getItem(k); } catch { return null; } }, setItem(k, v) { try { localStorage.setItem(k, v); } catch { /* özel pencere */ } } };
}
