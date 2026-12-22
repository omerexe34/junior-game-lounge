/**
 * Sürüş yardımı: oyuncunun girdisini fizik okumadan önce düzeltir, kazadan ne zaman kalkılacağına karar verir.
 * filter(input, dt) aynı nesneyi (ya da yeniden kullanılan bir kopyasını) döner; kare başına nesne üretmez.
 * hint: arayüzün göstereceği anlık ipucu ({ text, icon }) ya da null.
 */
export function createAssist({ player: P }) {
  let held = true;
  return {
    hint: null,
    update() { if (P.mode !== 'crash') held = true; },
    filter: input => input,
    /** Kazada: tuş bırakılıp yeniden basılınca hemen, yoksa ragdoll durunca true döner. settled: ragdoll'un durduğu süre. */
    recover(input, settled) {
      const key = input.jump || input.pedal; if (!key) held = false;
      return (key && !held && P.crashT > 0.45) || (key && P.crashT > 1) || (settled > 0.3 && P.crashT > 1.2) || P.crashT > 3;
    },
  };
}
