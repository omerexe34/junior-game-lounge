/**
 * Sürüşün akıcılık kaydı: oyuncunun kendi telefonunda ölçülen kare hızı ve duraksamalar (Ayarlar > Görüntü). Yalnız ekranda görünür, hiçbir yere gönderilmez.
 * İki kova: dolan ve bir önceki. Rapor son bir iki dakikayı anlatır, eski bir takılma sonsuza dek "en uzun" diye durmaz.
 */
export function createFlow(bucket = 60) {
  const fresh = () => ({ n: 0, t: 0, worst: 0, stalls: 0, late: 0 }); let now = fresh(), old = fresh();
  return {
    /** s: iki çizim arasındaki gerçek süre, every: temponun hedeflediği (sn). Bir buçuk saniyeden uzunu uygulama değiştirmektir, sayılmaz. */
    add(s, every = 0) { if (!(s > 0) || s > 1.5) return; if (now.t > bucket) { old = now; now = fresh(); } now.n++; now.t += s; if (s > now.worst) now.worst = s; if (s > 0.1) now.stalls++; if (every && s > 1.35 * every) now.late++; },
    /** { fps, worst: en uzun kare (sn), stalls: 0,1 saniyeyi aşan kare sayısı, late: bir tazeleme ya da daha çok geciken karelerin payı, seconds } ya da yeterince sürülmediyse null. */
    report() { const t = now.t + old.t, n = now.n + old.n; return t < 8 ? null : { fps: n / t, worst: Math.max(now.worst, old.worst), stalls: now.stalls + old.stalls, late: (now.late + old.late) / n, seconds: t }; },
  };
}

const dec = (v, k = 1) => (Number.isFinite(v) ? v : 0).toFixed(k).replace('.', ','), WHY = { cizim: 'çizim', telefon: 'telefon', fizik: 'fizik', gorev: 'görev', poz: 'sürücü', canli: 'canlılar', dunya: 'dünya', arayuz: 'arayüz', ses: 'ses' };
/**
 * Akıcılığın sözle anlatımı. cumle: oyuncuya kısa ve dürüst; yazi: birkaç satırlık özet, kopyalanır ya da ekranın fotoğrafı çekilir (kişisel bilgi yok).
 * f: actions.flow() (main.js): temponun durumu + { ride: report(), level, gpu, samples, version, phone: { model, os, screen }, blame: { bölüm: kez }, first: { resim, dokunus }, losses, heap, mode }.
 */
export function tellFlow(f) {
  const r = f.ride, by = Object.entries(f.blame || {}).sort((a, b) => b[1] - a[1]), forced = f.mode === '30', fps = r && Math.round(Math.min(r.fps, f.target || r.fps));
  let cumle = 'Henüz ölçülmedi: biraz sür, sonra yine bak.';
  if (r) {
    const smooth = r.late < 0.01 && !r.stalls, fine = r.late < 0.04 && r.stalls <= 2, few = r.stalls ? `${r.stalls} takılma (en uzunu ${dec(r.worst, 2)} sn)` : 'arada bir geç gelen kare';
    cumle = smooth ? `Akıcı: saniyede ${fps} kare, takılma yok.` : `${fine ? 'Çoğunlukla akıcı' : 'Takılıyor'}: saniyede ${fps} kare, ${few}.`;
    if (f.target < 50 && !forced) cumle += ` Bu telefon 60 kareye yetişmiyor, oyun ${Math.round(f.target)} kareyi düzenli tutuyor.`;
    if (!fine && by.length) cumle += by[0][0] === 'telefon' ? ' Neden çoğunlukla oyunun dışında: telefon ısınmış ya da arkada başka iş çalışıyor olabilir.' : by[0][0] === 'cizim' ? ' En çok çizim uzuyor: kaliteyi bir basamak düşür.' : '';
  }
  const p = f.parts || {}, line = (...a) => a.filter(Boolean).join(' '), yazi = [
    line('JF', f.version, '·', String(f.gpu || '').replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 60)), line(f.phone?.model, f.phone?.os, f.phone?.screen),
    line(`${f.hz} Hz, hedef ${Math.round(f.target)}/sn${f.mode && f.mode !== 'auto' ? ` (seçili: ${f.mode})` : ''}, ${f.spare ? 'yedekli' : f.late ? 'devir' : 'doğrudan'}, ${f.level}, ${dec(f.mp, 2)} mp (%${Math.round(100 * f.sharp)}), ${f.samples || 0}x, ayrıntı ${f.detail}`),
    r ? `sürüş ${Math.round(r.seconds)} sn: ${dec(r.fps)}/sn, geç %${dec(100 * r.late)}, takılma ${r.stalls}, en uzun ${dec(r.worst, 2)} sn` : 'sürüş ölçülmedi',
    `kart ${dec(f.F)}+${dec(f.B)}*mp x${dec(f.k, 2)} = ${dec(f.gpu_ms ?? 0)} ms, işlemci ${dec(f.cpu)} (${dec(p.oyun)}+${dec(p.cizim)}+${dec(p.sayfa)})`,
    by.length ? `neden: ${by.slice(0, 4).map(([k, n]) => `${WHY[k] || k} ${n}`).join(', ')}` : '',
    line(f.first?.dokunus ? `açılış ${dec(f.first.dokunus / 1000)} sn` : '', f.heap ? `bellek ${f.heap} MB` : '', f.losses ? `bağlam ${f.losses} kez koptu` : '', f.why ? `son: ${f.why}` : ''),
  ].filter(Boolean).join('\n');
  return { cumle, yazi };
}
