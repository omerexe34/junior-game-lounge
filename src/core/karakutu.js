/**
 * Kara kutu: oyun BU telefonda gerçekte nasıl aktı? Beş saniyelik dilimler, her takılmanın anı ve olası nedeni, sürüşün izi.
 * Yalnız bu sayfanın kendi deposuna yazılır (claude db: sahibinden başkası açamaz). Depo yoksa (Android uygulaması, yerel sayfa)
 * telefonda kalır; Ayarlar > Görüntü'den kopyalanır. Aynı yerden kapatılır. Ad, konum, hesap gibi kişisel bilgi toplanmaz.
 */
const G = globalThis, PARTS = 8, SLICE = 5000, KEEP = { dilim: 480, takil: 220, uzun: 120, olay: 400, iz: 2400, hata: 30, soluk: 80 };
/** Karenin bölümleri (lap sırası): fizik ve yardım · görev ve oklar · poz, efekt, kamera · canlılar · dünya · arayüz · ses · çizim */
export const PART_NAMES = ['fizik', 'gorev', 'poz', 'canli', 'dunya', 'arayuz', 'ses', 'cizim'];
const EVENTS = {
  crash: d => d?.reason, respawn: d => (d?.travel ? 'gezi' : ''), land: d => (d?.airTime > 0.3 ? `${d.quality} ${d.airTime.toFixed(1)}sn` : null), zone: d => d?.name, mission: d => `${d?.state} ${d?.id}`,
  transfer: d => d?.id, buy: d => d?.id, equip: d => d?.id, level: d => d?.level, toast: d => d?.text, setting: d => `${d?.key}=${d?.value}`, checkpoint: d => d?.i, trick: d => d?.id, jump: d => (d?.k > 0.1 ? d.k.toFixed(1) : null), edge: () => '', splash: () => '', goto: () => '',
};
const n1 = v => (Number.isFinite(v) ? Math.round(v * 10) / 10 : 0), trim = (list, k) => { if (list.length > KEEP[k]) list.splice(k === 'takil' || k === 'uzun' ? Math.floor(KEEP[k] / 2) : 0, 1); };

/** İşçideki nabız: ana iş parçacığı mı dondu, yoksa bütün telefon mu (bellek takası, ısınma)? 150 ms'den uzun soluksuzluğu bildirir. */
const PULSE = 'let l=performance.now();setInterval(()=>{const n=performance.now();if(n-l>150)postMessage(Math.round(n-l));l=n},50)';

export function createBlackBox({ store, bus, player, renderer, pacer, quality, version = '', screen = () => '', gpu = '' }) {
  const t0 = performance.now(), sec = (t = performance.now()) => Math.round((t - t0) / 100) / 10, on = () => store.data.settings.olcum !== false;
  const nav = G.navigator || {}, id = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-') + '-' + Math.random().toString(36).slice(2, 5);
  const doc = {
    v: 1, surum: version, basla: new Date().toISOString(), sure: 0,
    aygit: { ua: String(nav.userAgent || '').slice(0, 220), model: '', os: '', gpu, cekirdek: nav.hardwareConcurrency || 0, bellek: nav.deviceMemory || 0, ekran: `${G.innerWidth}x${G.innerHeight}@${n1(G.devicePixelRatio || 1)}`, cerceve: G.parent !== G, uygulama: !!G.JFNative, dokun: nav.maxTouchPoints || 0 },
    kalite: { level: quality.level, auto: !!quality.auto, px: quality.px, ayar: { ...store.data.settings } }, acilis: [], alan: 't ekran kare fps p50 p95 enuzun >33 >50 >100 >250 js jsmax ' + PART_NAMES.join(' ') + ' gpu gpumax adim mp ayrinti k hz cizim bincgen MB x z hiz direksiyon fren temas',
    dilim: [], takil: [], uzun: [], olay: [], soluk: [], hata: [], iz: '',
  };
  try { nav.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion']).then(v => { doc.aygit.model = v.model || ''; doc.aygit.os = `${v.platform || ''} ${v.platformVersion || ''}`; }, () => {}); } catch { /* tarayıcı söylemiyor */ }
  for (const m of performance.getEntriesByType?.('mark') || []) if (m.name.startsWith('jf:')) doc.acilis.push(`${Math.round(m.startTime)} ${m.name.slice(3)}`);

  // --- dilim: beş saniyelik özet
  const raws = new Float32Array(1024), part = new Float64Array(PARTS), sums = new Float64Array(PARTS), was = new Float64Array(PARTS); let n = 0, began = 0, own = 0, ownMax = 0, wasOwn = 0, gpuSum = 0, gpuN = 0, gpuMax = 0, slow = [0, 0, 0, 0], b = 0, steerSum = 0, brakeN = 0, touch = 0, touchN = 0, trail = [], trailT = 0, scr = '', state = '', dirty = false, raw = 0;
  const LIMITS = [33.5, 50, 100, 250];
  function closeSlice(t) {
    const c = Math.min(n, raws.length); if (c < 3) { began = t; n = 0; return; }
    const s = raws.slice(0, c).sort(), q = k => n1(s[Math.min(c - 1, Math.floor(c * k))]), st = pacer.state, info = renderer.info.render, m = performance.memory?.usedJSHeapSize || 0, p = player;
    let sum = 0; for (let i = 0; i < c; i++) sum += s[i];
    doc.dilim.push([sec(t), scr || 'surus', n, n1(1000 * c / sum), q(0.5), q(0.95), n1(s[c - 1]), ...slow, n1(own / n), n1(ownMax), ...[...sums].map(v => n1(v / n)), gpuN ? n1(gpuSum / gpuN) : '-', n1(gpuMax), st.step, Math.round(st.mp * 100) / 100, st.detail, Math.round(st.k * 100) / 100, st.hz,
      info.calls, Math.round(info.triangles / 1000), Math.round(m / 1048576), Math.round(p.pos.x), Math.round(p.pos.z), n1(p.speed), Math.round(steerSum / n * 100) / 100, Math.round(brakeN / n * 100) / 100, touchN ? Math.round(touch / touchN) : '-'].join(' '));
    trim(doc.dilim, 'dilim'); sums.fill(0); n = 0; own = ownMax = gpuSum = gpuN = gpuMax = steerSum = brakeN = touch = touchN = 0; slow = [0, 0, 0, 0]; began = t; dirty = true;
  }
  const event = (name, text = '') => { doc.olay.push(`${sec()} ${name}${text === '' || text == null ? '' : ' ' + String(text).slice(0, 60)}`); trim(doc.olay, 'olay'); };
  for (const [name, say] of Object.entries(EVENTS)) bus.on(name, d => { const s = say(d); if (s !== null) event(name, s); });

  // --- tarayıcının kendi kayıtları: uzun kareyi hangi iş uzattı, dokunuş ekrana kaç ms'de yansıdı
  const watch = (type, fn, extra) => { try { new PerformanceObserver(l => { if (on()) for (const e of l.getEntries()) fn(e); }).observe({ type, buffered: true, ...extra }); } catch { /* bu tarayıcıda yok */ } };
  watch('long-animation-frame', e => {
    const s = [...(e.scripts || [])].sort((x, y) => y.duration - x.duration).slice(0, 3).map(q => `${q.sourceFunctionName || q.invoker || q.invokerType}@${q.sourceCharPosition}:${Math.round(q.duration)}${q.forcedStyleAndLayoutDuration > 1 ? '/yerlesim' + Math.round(q.forcedStyleAndLayoutDuration) : ''}`);
    doc.uzun.push(`${sec(e.startTime)} ${Math.round(e.duration)}ms kilit${Math.round(e.blockingDuration)} cizim+${e.renderStart ? Math.round(e.renderStart - e.startTime) : '-'} bicem+${e.styleAndLayoutStart ? Math.round(e.styleAndLayoutStart - e.startTime) : '-'} ${s.join(' ')}`); trim(doc.uzun, 'uzun');
  });
  watch('event', e => { if (e.name === 'pointerdown' || e.name === 'pointerup') { touch += e.duration; touchN++; } }, { durationThreshold: 16 });
  const oops = t => { if (doc.hata.length < KEEP.hata) doc.hata.push(`${sec()} ${String(t).slice(0, 300)}`); };
  addEventListener('error', e => oops(e.message + ' ' + (e.error?.stack || '').split('\n')[1])); addEventListener('unhandledrejection', e => oops(e.reason?.stack || e.reason));
  let pulse = null; const beat = () => { if (pulse || !on()) return; try { pulse = new Worker(URL.createObjectURL(new Blob([PULSE], { type: 'text/javascript' }))); pulse.onmessage = e => { if (!G.document.hidden) { doc.soluk.push(`${sec()} ${e.data}`); trim(doc.soluk, 'soluk'); } }; } catch { /* işçi yok */ } };

  // --- yazma: bir ekran açılınca, arka plana geçerken ve sürerken 45 saniyede bir. Aynı anda tek yazma gider
  let db = null, busy = false, saved = 0, wrote = 0;
  const pack = () => { doc.sure = sec(); doc.iz = trail.join(';'); return doc; };
  async function save(gap = 45000) {
    const t = performance.now(); if (!db || busy || !dirty || !on() || t - saved < gap) return; busy = true; dirty = false; saved = t;
    try { await db.doc('olcum/' + id).set(JSON.parse(JSON.stringify(pack()))); wrote++; } catch (e) { if (e?.code !== 'unavailable' && e?.code !== 'resource_exhausted') db = null; dirty = true; } busy = false;
  }
  G.document?.addEventListener('visibilitychange', () => { event(G.document.hidden ? 'gizlendi' : 'geri geldi'); if (G.document.hidden) { closeSlice(performance.now()); save(0); } });

  return {
    get wrote() { return wrote; }, get ready() { return !!db; }, doc,
    /** Oyun açıldı: depo aranır (yoksa sessizce vazgeçilir). */
    async open() { event('acildi'); beat(); try { db = (await G.claude?.use?.('db')) || null; } catch { db = null; } if (db) { dirty = true; setTimeout(() => save(0), 4000); } },
    /** Bir karenin ekran kartındaki süresi (ms). */
    gpu(ms) { gpuSum += ms; gpuN++; if (ms > gpuMax) gpuMax = ms; },
    /** Oyun ilerletilmeye başladı. */
    begin() { b = performance.now(); part.fill(0); },
    /** Karenin i. bölümü bitti. */
    lap(i) { const t = performance.now(); part[i] += t - b; b = t; },
    /** Çizim başlıyor: oyun bir önceki görevde ilerletilmiş olabilir, aradaki bekleyiş hiçbir bölüme yazılmaz. */ mark() { b = performance.now(); },
    /** Kare bitti. ms: önceki çizimden bu yana geçen gerçek süre. */
    end(ms) {
      raw = ms; if (!on() || !(raw > 0)) return; let mine = 0; for (let i = 0; i < PARTS; i++) mine += part[i]; const t = performance.now(), st = pacer.state, now = screen(), p = player; if (!began) began = t;
      if (now !== scr) { closeSlice(t); event('ekran', now || 'surus'); scr = now; if (now) save(10000); }
      const s = `h${st.target} a${st.detail}`; if (s !== state) { state = s; event('tempo', s); }
      if (raw < 3000) {
        if (n < raws.length) raws[n] = raw; for (let i = 0; i < 4; i++) if (raw > LIMITS[i]) slow[i]++;
        // uzun aralığı bir önceki kare yaratır: onun kendi işi uzun değilse neden oyunun dışındadır (ekran kartı, tarayıcı, telefon)
        if (raw > Math.max(48, 1700 / st.target)) { let top = 0; for (let i = 1; i < PARTS; i++) if (was[i] > was[top]) top = i; doc.takil.push(`${sec(t)} ${Math.round(raw)}ms js${n1(wasOwn)} ${PART_NAMES[top]}${n1(was[top])} ${scr || 'surus'} ${Math.round(p.pos.x)},${Math.round(p.pos.z)} v${n1(p.speed)} ${s}`); trim(doc.takil, 'takil'); }
      }
      n++; own += mine; if (mine > ownMax) ownMax = mine; steerSum += Math.abs(p.steer || 0); if (p.brake) brakeN++; for (let i = 0; i < PARTS; i++) { sums[i] += part[i]; was[i] = part[i]; } wasOwn = mine;
      if (!scr && t - trailT > 1000) { trailT = t; trail.push(`${Math.round(p.pos.x)},${Math.round(p.pos.z)},${Math.round(p.speed * 10)}${p.mode === 'ride' ? (p.airborne ? 'h' : '') : p.mode[0]}`); if (trail.length > KEEP.iz) trail.shift(); }
      if (t - began > SLICE) { closeSlice(t); save(); }
    },
    event, /** Uygulamada: rapor yazı olarak (panoya). */ text() { closeSlice(performance.now()); return JSON.stringify(pack()); },
  };
}
