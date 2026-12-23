/**
 * Sürüşün akıcılık kaydı: oyuncunun kendi telefonunda ölçülen kare hızı ve duraksamalar (Ayarlar > Görüntü). Yalnız ekranda görünür, hiçbir yere gönderilmez.
 * İki kova: dolan ve bir önceki. Rapor son bir iki dakikayı anlatır, eski bir takılma sonsuza dek "en uzun" diye durmaz.
 */
export function createFlow(bucket = 60) {
  const fresh = () => ({ n: 0, t: 0, worst: 0, stalls: 0 }); let now = fresh(), old = fresh();
  return {
    /** s: iki çizim arasındaki gerçek süre (sn). Bir buçuk saniyeden uzunu uygulama değiştirmektir, sayılmaz. */
    add(s) { if (!(s > 0) || s > 1.5) return; if (now.t > bucket) { old = now; now = fresh(); } now.n++; now.t += s; if (s > now.worst) now.worst = s; if (s > 0.1) now.stalls++; },
    /** { fps, worst: en uzun kare (sn), stalls: 0,1 saniyeyi aşan kare sayısı, seconds } ya da yeterince sürülmediyse null. */
    report() { const t = now.t + old.t; return t < 8 ? null : { fps: (now.n + old.n) / t, worst: Math.max(now.worst, old.worst), stalls: now.stalls + old.stalls, seconds: t }; },
  };
}
