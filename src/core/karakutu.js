/**
 * Kara kutu: oyun BU telefonda gerçekte nasıl aktı? Beş saniyelik dilimler, her takılmanın anı ve olası nedeni, sürüşün izi.
 * Yalnız bu sayfanın kendi deposuna yazılır (claude db: sahibinden başkası açamaz). Depo yoksa (Android uygulaması, yerel sayfa)
 * telefonda kalır; Ayarlar > Görüntü'den kopyalanır. Aynı yerden kapatılır. Ad, konum, hesap gibi kişisel bilgi toplanmaz.
 */
const G = globalThis, PARTS = 8, SLICE = 5000, GAP = 20000, FULL = 190000, KEEP = { dilim: 420, takil: 200, uzun: 100, olay: 360, iz: 2000, hata: 30, soluk: 80, tempo: 80, derleme: 60, sicrama: 80 }; // GAP: iki yazma arası (ms). FULL: belge bundan uzamaz (harf)
/** Karenin bölümleri (lap sırası): fizik ve yardım · görev ve oklar · poz, efekt, kamera · canlılar · dünya · arayüz · ses · çizim */
export const PART_NAMES = ['fizik', 'gorev', 'poz', 'canli', 'dunya', 'arayuz', 'ses', 'cizim'];
const EVENTS = {
  crash: d => d?.reason, respawn: d => (d?.travel ? 'gezi' : ''), land: d => (d?.airTime > 0.3 ? `${d.quality} ${d.airTime.toFixed(1)}sn` : null), zone: d => d?.name, mission: d => `${d?.state} ${d?.id}`,
  transfer: d => d?.id, buy: d => d?.id, equip: d => d?.id, level: d => d?.level, toast: d => d?.text, setting: d => `${d?.key}=${d?.value}`, checkpoint: d => d?.i, trick: d => d?.id, jump: d => (d?.k > 0.1 ? d.k.toFixed(1) : null), edge: () => '', splash: () => '', goto: () => '',
};
const n1 = v => (Number.isFinite(v) ? Math.round(v * 10) / 10 : 0), n2 = v => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 0);
const JUMP = 1.5; // kamera iki resim arasında, önceki dönüşünden bu kadar (derece) saparsa sıçramış sayılır

/** İşçideki nabız: ana iş parçacığı mı dondu, yoksa bütün telefon mu (bellek takası, ısınma)? 150 ms'den uzun soluksuzluğu bildirir. */
const PULSE = 'let l=performance.now();setInterval(()=>{const n=performance.now();if(n-l>150)postMessage(Math.round(n-l));l=n},50)';

/** camera, steady: kamera sıçraması yalnız steady() iken aranır (perde, sinema, çarpışma gibi bilerek yapılan kesmeler sayılmaz). canvas: bağlam kopması buradan duyulur. */
export function createBlackBox({ store, bus, player, renderer, pacer, quality, version = '', screen = () => '', gpu = '', camera = null, steady = () => false, canvas = null }) {
  const t0 = performance.now(), sec = (t = performance.now()) => Math.round((t - t0) / 100) / 10, on = () => store.data.settings.olcum !== false;
  const nav = G.navigator || {}, id = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-') + '-' + Math.random().toString(36).slice(2, 5);
  const doc = {
    v: 2, surum: version, basla: new Date().toISOString(), sure: 0,
    aygit: { ua: String(nav.userAgent || '').slice(0, 220), model: '', os: '', gpu, cekirdek: nav.hardwareConcurrency || 0, bellek: nav.deviceMemory || 0, ekran: `${G.innerWidth}x${G.innerHeight}@${n1(G.devicePixelRatio || 1)}`, cerceve: G.parent !== G, uygulama: !!G.JFNative, dokun: nav.maxTouchPoints || 0 },
    kalite: { level: quality.level, auto: !!quality.auto, px: quality.px, ayar: { ...store.data.settings } }, acilis: [], ilk: {}, kopma: 0, alan: 't ekran kare fps p50 p95 enuzun >33 >50 >100 >250 js jsmax ' + PART_NAMES.join(' ') + ' gpu gpumax adim mp ayrinti k hz isl yuk yol cizim bincgen MB x z hiz direksiyon fren temas',
    dilim: [], takil: [], uzun: [], olay: [], soluk: [], hata: [], tempo: [], derleme: [], sicrama: [], iz: '',
  };
  try { nav.userAgentData?.getHighEntropyValues?.(['model', 'platformVersion']).then(v => { doc.aygit.model = v.model || ''; doc.aygit.os = `${v.platform || ''} ${v.platformVersion || ''}`; }, () => {}); } catch { /* tarayıcı söylemiyor */ }
  let size = 1500; /** Listeye ekler. Uzayan liste baştan, takılmalar ortadan kısalır (ilk ve son anlar en çok şey söyleyendir); belge dolunca en uzun liste seyrelir. */
  const add = (k, text) => {
    const l = doc[k]; l.push(text); size += text.length + 3; if (l.length > KEEP[k]) size -= l.splice(k === 'takil' || k === 'uzun' ? KEEP[k] >> 1 : 0, 1)[0].length + 3;
    if (size + trail.length * 14 > FULL) { const q = doc.dilim.length > 60 ? doc.dilim : doc.uzun; for (let i = q.length - 2; i >= 0; i -= 2) size -= q.splice(i, 1)[0].length + 3; if (trail.length > 300) trail = trail.filter((_, i) => i & 1); }
  };

  // --- dilim: beş saniyelik özet
  const raws = new Float32Array(1024), part = new Float64Array(PARTS), sums = new Float64Array(PARTS), was = new Float64Array(PARTS); let n = 0, began = 0, own = 0, ownMax = 0, wasOwn = 0, gpuSum = 0, gpuN = 0, gpuMax = 0, slow = [0, 0, 0, 0], b = 0, steerSum = 0, brakeN = 0, touch = 0, touchN = 0, trail = [], trailT = 0, scr = '', dirty = false, raw = 0, gear = 0, det = -1, opened = false, newest = 0, lastP = null, quiet = 0;
  const q0 = new Float64Array(4), r0 = new Float64Array(3), r1 = new Float64Array(3); let q0ok = 0, q0ms = 0; // kameranın önceki yönü ve dönüşü
  const LIMITS = [33.5, 50, 100, 250];
  function closeSlice(t) {
    const c = Math.min(n, raws.length); if (c < 3) { began = t; n = 0; return; }
    const s = raws.slice(0, c).sort(), q = k => n1(s[Math.min(c - 1, Math.floor(c * k))]), st = pacer.state, info = renderer.info.render, m = performance.memory?.usedJSHeapSize || 0, p = player;
    let sum = 0; for (let i = 0; i < c; i++) sum += s[i];
    add('dilim', [sec(t), scr || 'surus', n, n1(1000 * c / sum), q(0.5), q(0.95), n1(s[c - 1]), ...slow, n1(own / n), n1(ownMax), ...[...sums].map(v => n1(v / n)), gpuN ? n1(gpuSum / gpuN) : '-', n1(gpuMax), st.step, n2(st.mp), st.detail, n2(st.k), st.hz, n1(st.cpu), n2(st.load), st.spare ? 'yedek' : st.late ? 'devir' : 'dogru',
      info.calls, Math.round(info.triangles / 1000), Math.round(m / 1048576), Math.round(p.pos.x), Math.round(p.pos.z), n1(p.speed), n2(steerSum / n), n2(brakeN / n), touchN ? Math.round(touch / touchN) : '-'].join(' '));
    sums.fill(0); n = 0; own = ownMax = gpuSum = gpuN = gpuMax = steerSum = brakeN = touch = touchN = 0; slow = [0, 0, 0, 0]; began = t; dirty = true;
  }
  const event = (name, text = '') => add('olay', `${sec()} ${name}${text === '' || text == null ? '' : ' ' + String(text).slice(0, 60)}`);
  /** Tempo ne seçti, neden? */ const pace = () => { const q = pacer.state; gear = pacer.target; det = pacer.detail; add('tempo', `${sec()} ${q.why}: ${q.hz} Hz ${q.target}/sn ${n2(q.mp)} mp, kart ${n1(q.F)}+${n1(q.B)}*mp k${n2(q.k)}, islemci ${n1(q.cpu)}, ayrinti ${q.detail}`); };
  for (const [name, say] of Object.entries(EVENTS)) bus.on(name, d => { const s = say(d); if (s !== null) event(name, s); });
  bus.on('respawn', () => { q0ok = 0; quiet = performance.now() + 400; });
  canvas?.addEventListener('webglcontextlost', () => { doc.kopma++; event('baglam koptu'); save(0); }); canvas?.addEventListener('webglcontextrestored', () => event('baglam dondu'));

  // --- tarayıcının kendi kayıtları: uzun kareyi hangi iş uzattı, dokunuş ekrana kaç ms'de yansıdı
  const watch = (type, fn, extra) => { try { new PerformanceObserver(l => { if (on()) for (const e of l.getEntries()) fn(e); }).observe({ type, buffered: true, ...extra }); } catch { /* bu tarayıcıda yok */ } };
  watch('long-animation-frame', e => {
    const s = [...(e.scripts || [])].sort((x, y) => y.duration - x.duration).slice(0, 3).map(q => `${q.sourceFunctionName || q.invoker || q.invokerType}@${q.sourceCharPosition}:${Math.round(q.duration)}${q.forcedStyleAndLayoutDuration > 1 ? '/yerlesim' + Math.round(q.forcedStyleAndLayoutDuration) : ''}`);
    add('uzun', `${sec(e.startTime)} ${Math.round(e.duration)}ms kilit${Math.round(e.blockingDuration)} cizim+${e.renderStart ? Math.round(e.renderStart - e.startTime) : '-'} bicem+${e.styleAndLayoutStart ? Math.round(e.styleAndLayoutStart - e.startTime) : '-'} ${s.join(' ')}`);
  });
  watch('event', e => { if (e.name === 'pointerdown' || e.name === 'pointerup') { touch += e.duration; touchN++; } }, { durationThreshold: 16 });
  const oops = t => { if (doc.hata.length < KEEP.hata) add('hata', `${sec()} ${String(t).slice(0, 300)}`); };
  addEventListener('error', e => oops(e.message + ' ' + (e.error?.stack || '').split('\n')[1])); addEventListener('unhandledrejection', e => oops(e.reason?.stack || e.reason));
  let pulse = null; const beat = () => { if (pulse || !on()) return; try { pulse = new Worker(URL.createObjectURL(new Blob([PULSE], { type: 'text/javascript' }))); pulse.onmessage = e => { if (!G.document.hidden) { add('soluk', `${sec()} ${e.data}`); } }; } catch { /* işçi yok */ } };

  // --- yazma: en çok 20 saniyede bir, arka plana geçerken ve bağlam kopunca hemen. Aynı anda tek yazma gider. Listeler kopyalanır, yazıya çevrilip geri okunmaz: yavaş telefonda o iş tek başına bir kareyi kaçırırdı
  let db = null, busy = false, saved = -GAP, wrote = 0;
  const pack = () => { doc.sure = sec(); doc.iz = trail.join(';'); return doc; };
  const copy = () => { const d = { ...pack() }; for (const k in KEEP) if (Array.isArray(d[k])) d[k] = d[k].slice(); return d; };
  async function save(gap = GAP) {
    const t = performance.now(); if (!db || busy || !dirty || !on() || t - saved < gap) return; busy = true; dirty = false; saved = t;
    try { await db.doc('olcum/' + id).set(copy()); wrote++; } catch (e) { if (e?.code !== 'unavailable' && e?.code !== 'resource_exhausted') db = null; dirty = true; } busy = false;
  }
  G.document?.addEventListener('visibilitychange', () => { event(G.document.hidden ? 'gizlendi' : 'geri geldi'); if (G.document.hidden) { closeSlice(performance.now()); save(0); } });

  /** Sürerken yeni bir ekran kartı programı kurulduysa: adı ve o çizimin süresi. Açılıştan sonra hiç olmamalıdır. */
  function programs(ms) {
    const l = renderer.info.programs, tip = l && l[l.length - 1]; if (!tip || tip === lastP) return; lastP = tip; let names = ''; for (const q of l) if (q.id > newest && opened) names += (names ? '+' : '') + (q.name || q.type || 'program'); for (const q of l) if (q.id > newest) newest = q.id;
    if (names) add('derleme', `${sec()} ${Math.round(ms)}ms ${names.slice(0, 90)} ${scr || 'surus'}`);
  }
  /** Kameranın iki resim arasındaki dönüşü öncekinin hızını sürdürmüyorsa sıçramıştır. Dönüş, küçük açının yarım vektörüyle ölçülür (radyan). */
  function turn(ms, t) {
    const { x, y, z, w } = camera.quaternion, ok = steady() && !scr && t > quiet && ms < 200; if (q0ok && ok) {
      const a = q0[0], b = q0[1], c = q0[2], d = q0[3], s = a * x + b * y + c * z + d * w < 0 ? -2 : 2; r1[0] = s * (d * x - a * w - b * z + c * y); r1[1] = s * (d * y + a * z - b * w - c * x); r1[2] = s * (d * z - a * y + b * x - c * w);
      const k = q0ms ? ms / q0ms : 0, off = Math.hypot(r1[0] - r0[0] * k, r1[1] - r0[1] * k, r1[2] - r0[2] * k) * 57.3; if (q0ms && off > JUMP) { add('sicrama', `${sec(t)} ${n1(off)} derece ${Math.round(ms)}ms ${Math.round(player.pos.x)},${Math.round(player.pos.z)} v${n1(player.speed)}${player.airborne ? ' havada' : ''}`); q0ms = 0; } else q0ms = ms; r0.set(r1);
    } else q0ms = 0; q0ok = ok; q0[0] = x; q0[1] = y; q0[2] = z; q0[3] = w;
  }

  return {
    get wrote() { return wrote; }, get ready() { return !!db; }, doc,
    /** Oyun açıldı: depo aranır (yoksa sessizce vazgeçilir). */
    async open() {
      programs(0); opened = true; for (const m of performance.getEntriesByType?.('mark') || []) if (m.name.startsWith('jf:')) doc.acilis.push(`${Math.round(m.startTime)} ${m.name.slice(3)}`); doc.ilk = { resim: Math.round(performance.getEntriesByType?.('paint')?.[0]?.startTime || 0), dokunus: Math.round(performance.now()) }; pace(); event('acildi'); beat(); try { db = (await G.claude?.use?.('db')) || null; } catch { db = null; } if (db) { dirty = true; setTimeout(() => save(0), 4000); } },
    /** Bir karenin ekran kartındaki süresi (ms). */
    gpu(ms) { gpuSum += ms; gpuN++; if (ms > gpuMax) gpuMax = ms; },
    /** Oyun ilerletilmeye başladı. */
    begin() { b = performance.now(); part.fill(0); },
    /** Karenin i. bölümü bitti. */
    lap(i) { const t = performance.now(); part[i] += t - b; b = t; },
    /** Çizim başlıyor: oyun bir önceki görevde ilerletilmiş olabilir, aradaki bekleyiş hiçbir bölüme yazılmaz. */ mark() { b = performance.now(); },
    /** Kare bitti. ms: önceki çizimden bu yana geçen gerçek süre. */
    end(ms) {
      raw = ms; if (!on() || !(raw > 0)) return; let mine = 0; for (let i = 0; i < PARTS; i++) mine += part[i]; const t = performance.now(), now = screen(), p = player; if (!began) began = t;
      if (now !== scr) { closeSlice(t); event('ekran', now || 'surus'); scr = now; if (now) save(); }
      if (!now && !doc.ilk.surus) doc.ilk.surus = Math.round(t); if (pacer.target !== gear || pacer.detail !== det) pace();
      if (raw < 3000) {
        if (n < raws.length) raws[n] = raw; for (let i = 0; i < 4; i++) if (raw > LIMITS[i]) slow[i]++;
        // uzun aralığı bir önceki kare yaratır: onun kendi işi uzun değilse neden oyunun dışındadır (ekran kartı, tarayıcı, telefon)
        if (raw > Math.max(48, 1700 / gear)) { let top = 0; for (let i = 1; i < PARTS; i++) if (was[i] > was[top]) top = i; add('takil', `${sec(t)} ${Math.round(raw)}ms js${n1(wasOwn)} ${PART_NAMES[top]}${n1(was[top])} ${scr || 'surus'} ${Math.round(p.pos.x)},${Math.round(p.pos.z)} v${n1(p.speed)} h${Math.round(gear)} a${det}`); }
      }
      programs(part[7]); if (camera) turn(ms, t);
      n++; own += mine; if (mine > ownMax) ownMax = mine; steerSum += Math.abs(p.steer || 0); if (p.brake) brakeN++; for (let i = 0; i < PARTS; i++) { sums[i] += part[i]; was[i] = part[i]; } wasOwn = mine;
      if (!scr && t - trailT > 1000) { trailT = t; trail.push(`${Math.round(p.pos.x)},${Math.round(p.pos.z)},${Math.round(p.speed * 10)}${p.mode === 'ride' ? (p.airborne ? 'h' : '') : p.mode[0]}`); if (trail.length > KEEP.iz) trail.shift(); }
      if (t - began > SLICE) { closeSlice(t); save(); }
    },
    /** Takılmaların nedenleri: { bölüm: kaç kez }. Karenin kendi işi aranın yarısını doldurmuyorsa neden oyunun dışındadır ('telefon'). from: bu saniyeden sonrakiler. */
    blame(from = 0) { const by = {}; for (const l of doc.takil) { const [, t, raw, js, part] = /^(\S+) (\d+)ms js(\S+) ([a-z]+)/.exec(l) || []; if (+t >= from) { const k = +js > 0.5 * raw ? part : 'telefon'; by[k] = (by[k] || 0) + 1; } } return by; },
    get seconds() { return sec(); },
    event, /** Uygulamada: rapor yazı olarak (panoya). */ text() { closeSlice(performance.now()); return JSON.stringify(pack()); },
  };
}
