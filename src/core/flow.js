import { num, t, tn } from '../i18n/index.js';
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

const dec = (v, k = 1) => (Number.isFinite(v) ? v : 0).toFixed(k), WHY = { cizim: 'draw', telefon: 'phone', fizik: 'physics', gorev: 'missions', poz: 'rider', canli: 'life', dunya: 'world', arayuz: 'menus', ses: 'sound' };
/**
 * Akıcılığın sözle anlatımı. cumle: oyuncuya kısa ve dürüst, kendi dilinde; yazi: birkaç satırlık özet, kopyalanır ya da ekranın fotoğrafı çekilir (yapımcı içindir, her dilde İngilizcedir; kişisel bilgi yok).
 * f: actions.flow() (main.js): temponun durumu + { ride: report(), level, gpu, samples, version, phone: { model, os, screen }, blame: { bölüm: kez }, first: { resim, dokunus }, losses, heap, mode }.
 */
export function tellFlow(f) {
  const r = f.ride, by = Object.entries(f.blame || {}).sort((a, b) => b[1] - a[1]), forced = f.mode === '30', fps = r && Math.round(Math.min(r.fps, f.target || r.fps));
  let cumle = t('Not measured yet: ride a little, then look again.');
  if (r) {
    const smooth = r.late < 0.01 && !r.stalls, fine = r.late < 0.04 && r.stalls <= 2, few = r.stalls ? tn('{n} stutter (longest {s} s)|{n} stutters (longest {s} s)', r.stalls, { s: num(r.worst, 2) }) : t('a late frame now and then');
    cumle = smooth ? t('Smooth: {fps} frames a second, no stutter.', { fps }) : fine ? t('Mostly smooth: {fps} frames a second, {few}.', { fps, few }) : t('It stutters: {fps} frames a second, {few}.', { fps, few });
    if (f.target < 50 && !forced) cumle += ' ' + t('This phone cannot keep up 60 frames, so the game holds a steady {n}.', { n: Math.round(f.target) });
    if (!fine && by.length) cumle += by[0][0] === 'telefon' ? ' ' + t('The cause is mostly outside the game: the phone may be hot or busy with something else.') : by[0][0] === 'cizim' ? ' ' + t('Drawing takes the longest: choose one step less quality.') : '';
  }
  const p = f.parts || {}, line = (...a) => a.filter(Boolean).join(' '), yazi = [
    line('JF', f.version, '·', String(f.gpu || '').replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 60)), line(f.phone?.model, f.phone?.os, f.phone?.screen),
    line(`${f.hz} Hz, goal ${Math.round(f.target)}/s${f.mode && f.mode !== 'auto' ? ` (chosen: ${f.mode})` : ''}, ${f.spare ? 'spare' : f.late ? 'relay' : 'direct'}, ${f.level}, ${dec(f.mp, 2)} mp (${Math.round(100 * f.sharp)}%), ${f.samples || 0}x, detail ${f.detail}`),
    r ? `ride ${Math.round(r.seconds)} s: ${dec(r.fps)}/s, late ${dec(100 * r.late)}%, stalls ${r.stalls}, longest ${dec(r.worst, 2)} s` : 'ride not measured',
    `gpu ${dec(f.F)}+${dec(f.B)}*mp x${dec(f.k, 2)} = ${dec(f.gpu_ms ?? 0)} ms, cpu ${dec(f.cpu)} (${dec(p.oyun)}+${dec(p.cizim)}+${dec(p.sayfa)})`,
    by.length ? `cause: ${by.slice(0, 4).map(([k, n]) => `${WHY[k] || k} ${n}`).join(', ')}` : '',
    line(f.first?.dokunus ? `start ${dec(f.first.dokunus / 1000)} s` : '', f.heap ? `memory ${f.heap} MB` : '', f.losses ? `context lost ${f.losses}x` : '', f.why ? `last: ${f.why}` : ''),
  ].filter(Boolean).join('\n');
  return { cumle, yazi };
}
