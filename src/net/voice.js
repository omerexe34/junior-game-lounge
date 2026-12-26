import { END, FRAMES, START, VOICE_MAX, eachFrame, packVoice } from './codec.js';
import { createSpeech } from './speech.js';
import IP from './ses-ip.js?isci';

const RATE = 48000, OPUS = { codec: 'opus', sampleRate: RATE, numberOfChannels: 1 }, SEND = { ...OPUS, bitrate: 20000, opus: { frameDuration: 60000, application: 'voip', signal: 'voice', complexity: 5 } };
const PART = 2880, STEP = 60000, ECHO = 300, PAN = 0.25, AGAIN = 3000, RETRY = [700, 2000, 5000], DEAF = 60; // örnek; µs; ms: arkadaşın sesi bittikten sonra yankısı bu kadar sürer; sn: yönün yenilenme arası; ms: başka uygulamanın aldığı mikrofon bu kadar sonra yeniden istenir; ms: açılamayan mikrofon bu aralarla yeniden denenir; parça (60 ms): bu kadarı bomboşsa mikrofon açılmış ama susturulmuştur
const G = globalThis, able = () => !!(G.AudioEncoder && G.AudioDecoder && G.AudioWorkletNode && G.navigator?.mediaDevices?.getUserMedia);

/**
 * Odadakilerin konuşması. Mikrofon -> konuşma var mı (speech.js) -> Opus -> sunucu -> Opus -> tampon (speaker.js, kendi ipinde) -> hoparlör. Hiçbir yere kaydedilmez.
 * Yalnız kodla girilen odada vardır (room.voice, sunucu söyler). Mikrofon ancak oyuncu "evet" dediyse, odada başka biri varken ve oyun öndeyken açıktır; öbür türlü gerçekten bırakılır, telefonun yeşil noktası söner.
 *   state: 'none' burada konuşma yok · 'ask' oyuncuya daha sorulmadı · 'off' · 'wait' açılıyor · 'on' açık · 'blocked' telefon izin vermedi ya da mikrofon yok (why)
 *   speaking: kendi sesim gidiyor. rider.talks: arkadaş konuşuyor. Değişince bus 'net' { what: 'voice' }, arkadaşınki { what: 'talk', rider }.
 * Ayarlar: talk '' sorulmadı, 'on', 'off'; voices arkadaşların sesi 0..1 (0: sunucu hiç yollamaz). mic(açık): kabuğa haber (Android ses kipini oyuna uygun tutar).
 */
export function createVoice({ store, bus, line, riders, account, player, mic: shell = () => {}, retry = RETRY }) {
  const S = store.data.settings, speech = createSpeech(), can = able(), meta = new Map(), ears = new Map(); // meta: kodlanan parçanın başı sonu; ears: yer -> çözücü
  let room = null, fails = 0, ctx = null, out = null, setting = null, stream = null, src = null, tap = null, enc = null, opening = false, why = '', speaking = false, seq = 0, heardAt = -1e9, tries = 0, plain = false, empty = 0, code = '', panT = 0, group = [], flags = 0, first = 0, sent = 0;
  const now = () => performance.now(), tell = (what, more) => bus.emit('net', { what, ...more }), hidden = () => G.document?.visibilityState === 'hidden', here = () => can && fails < 3 && !!room?.voice, wanted = () => here() && S.talk === 'on' && !why && !hidden() && riders.size > 0, seat = s => riders.get(s);
  const loud = () => { for (const r of riders.values()) if (r.talks) return true; return false; };
  /** Sözü yarıda kesilen arkadaş (gitti, susturuldu, gizlendi): işareti kalkar, oyunun sesi geri açılır. */
  function hush(r) { if (r.talks) { r.talks = false; tell('talk', { rider: r }); } }
  function speak(on) { if (on !== speaking) { speaking = on; tell('voice'); } }

  /* ---- Ses ağı ---- */
  /** Oyununkinden ayrı bağlam: Opus 48 kHz ister. Mikrofondan önce kurulur: Android'de sonradan açılan çıkış telefon sesine döner. */
  function engine() {
    return setting ||= (async () => {
      const c = ctx = new G.AudioContext({ sampleRate: RATE, latencyHint: 'balanced' /* 'interactive' zayıf telefonda çıtırdar (audio.js CONTEXT) */ }), url = G.origin === 'null' ? 'data:text/javascript,' + encodeURIComponent(IP) : URL.createObjectURL(new Blob([IP], { type: 'text/javascript' })); /* dosyadan açılan sayfada blob adresi geçmez */ try { await c.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); } if (c !== ctx) return false;
      out = new G.AudioWorkletNode(c, 'jf-voices', { numberOfInputs: 0, outputChannelCount: [2] }); out.connect(c.destination); out.port.onmessage = ({ data: m }) => { if (m.stats) return void voice.stats?.(m.stats); const r = seat(m.s); heardAt = now(); if (r && !!r.talks !== m.on) { r.talks = m.on; aim(m.s, r); tell('talk', { rider: r }); } }; out.port.postMessage({ vol: S.voices }); c.resume().catch(() => {}); return true;
    })().catch(e => { console.warn('[konuşma]', e?.message); setting = null; fails++; return false; });
  }
  function shut() { release(); for (const s of [...ears.keys()]) deaf(s); const c = ctx; ctx = out = setting = null; c?.close().catch(() => {}); for (const r of riders.values()) hush(r); }

  /* ---- Mikrofon ---- */
  async function open() {
    opening = true; tell('voice'); try {
      if (!await engine()) return void (why = 'none'); const c = ctx, got = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !plain, noiseSuppression: !plain, autoGainControl: true, ...(!plain && { channelCount: 1 }) } }); empty = 0;
      if (!wanted() || ctx !== c) { /* beklerken odadan çıkıldı ya da başka odaya geçildi */ got.getTracks().forEach(t => t.stop()); return; } stream = got; got.getAudioTracks()[0].onended = () => { if (stream !== got) return; release(); setTimeout(sync, AGAIN); }; shell(true);
      src = ctx.createMediaStreamSource(got); tap = new G.AudioWorkletNode(ctx, 'jf-mic', { numberOfOutputs: 0 }); src.connect(tap); tap.port.onmessage = e => hear(e.data); speech.reset(); ctx.resume().catch(() => {});
    } catch (e) { release(); code = e?.name || ''; if (code === 'NotAllowedError') why = 'denied'; else again(code === 'NotFoundError' ? 'none' : 'busy'); console.warn('[mikrofon]', e?.name, e?.message); } finally { opening = false; tell('voice'); }
  }
  /** Açılamadı: izin penceresi kapanırken ya da başka uygulama bırakırken olur. Kendiliğinden, sonra yalın ayarla yeniden denenir; olmazsa nedeni söylenir. */
  function again(what) { plain = !plain; if (tries >= retry.length) { why = what; tries = 0; return; } setTimeout(sync, retry[tries++]); }
  function release() { if (!stream) return; stream.getTracks().forEach(t => t.stop()); stream = null; src?.disconnect(); if (tap) tap.port.onmessage = null; src = tap = null; if (enc?.state === 'configured') enc.close(); enc = null; meta.clear(); group = []; shell(false); speak(false); }
  /** Olması gerekene bakar: mikrofonu açar ya da bırakır. Odaya giriş, biri gelip gitti, arka plan, ayar: hepsi buraya gelir. */
  function sync() {
    if (!here() || hidden()) { if (ctx && !here()) shut(); else { release(); ctx?.suspend().catch(() => {}); } } else if (riders.size) { engine(); if (ctx?.state === 'suspended') ctx.resume().catch(() => {}); }
    if (wanted()) { if (!stream && !opening) open().then(() => { if (wanted() !== !!stream && !why && !tries) sync(); }); } else if (stream) release(); tell('voice');
  }
  function hear(part) {
    if (stream && empty >= 0) { if (part.some(x => x)) { empty = -1; tries = 0; } else if (++empty > DEAF) { code = 'Silent'; release(); again('busy'); return tell('voice'); } }
    if (!stream || line.state !== 'on') { if (speech.open) { speech.reset(); group = []; } return speak(false); } const q = speech.push(part, loud() || now() - heardAt < ECHO); if (!q) return;
    if (!enc) { enc = new G.AudioEncoder({ output: coded, error: e => { console.warn('[opus]', e.message); enc = null; speech.reset(); speak(false); } }); enc.configure(SEND); }
    if (q.start) speak(true); q.parts.forEach((p, i) => { meta.set(seq, { start: q.start && !i, end: q.end && i === q.parts.length - 1 }); const d = new G.AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: PART, numberOfChannels: 1, timestamp: seq++ * STEP, data: p }); enc.encode(d); d.close(); }); if (q.end) speak(false);
  }
  function coded(chunk) {
    const n = Math.round(chunk.timestamp / STEP), m = meta.get(n), b = new Uint8Array(chunk.byteLength); meta.delete(n); chunk.copyTo(b); if (!group.length) { first = n; flags = 0; } group.push(b); if (m?.start) flags |= START; if (m?.end) flags |= END;
    if (group.length === FRAMES || m?.end) { const p = packVoice(first, group, flags); if (p.length <= VOICE_MAX && line.voice(p)) sent++; group = []; }
  }

  /* ---- Arkadaşların sesi ---- */
  function ear(s) {
    let e = ears.get(s); if (e) return e; e = { next: -1, wait: [], dec: null }; ears.set(s, e);
    e.dec = new G.AudioDecoder({ error: x => { console.warn('[opus]', x.message); if (ears.get(s) === e) ears.delete(s); }, output(d) { const m = e.wait.shift() || {}, x = new Float32Array(d.numberOfFrames); d.copyTo(x, { planeIndex: 0, format: 'f32-planar' }); d.close(); out?.port.postMessage({ s, x, ...m }, [x.buffer]); } }); e.dec.configure(OPUS); return e;
  }
  function deaf(s) { const e = ears.get(s); ears.delete(s); if (e?.dec.state !== 'closed') e?.dec.close(); out?.port.postMessage({ drop: s }); }
  /** Gelen VOICES iletisi. Kaybolan bir iki ileti sessizlikle doldurulur ki sözün düzeni bozulmasın. */
  function take(b) {
    const s = b[1], r = seat(s); if (!out || !here() || !S.voices || !r || r.hidden || r.muted || b.length < 5) return; const f = b[2]; if (eachFrame(b, 2) < 0) return; const e = ear(s), head = b[3] | b[4] << 8; if (e.dec.decodeQueueSize > 40) return;
    let gap = f & START || e.next < 0 ? 0 : head - e.next & 65535; if (gap > FRAMES * 2) gap = 0; e.next = head + (f & 3) & 65535; let i = 0; eachFrame(b, 2, (n, x) => { e.wait.push({ ...(!i++ && gap && { gap: gap * PART }), ...(f & END && i === (f & 3) && { end: true }) }); e.dec.decode(new G.EncodedAudioChunk({ type: 'key', timestamp: n * STEP, data: x })); });
  }
  /** Sesin geldiği yan: hafifçe, uzaklıkla kısılmadan. */
  function aim(s, r) { const P = player?.pos, v = r.track.view; if (!P || !r.track.n || !out) return; const dx = v.x - P.x, dz = v.z - P.z, d = Math.hypot(dx, dz); out.port.postMessage({ s, pan: d < 1 ? 0 : (dz * Math.sin(player.yaw) - dx * Math.cos(player.yaw)) / d * 0.7 }); }

  G.document?.addEventListener?.('visibilitychange', () => { if (why === 'busy') { why = ''; tries = 0; } if (room) sync(); });
  G.addEventListener?.('jf-mikrofon', () => { if (!why) return; why = ''; tries = 0; if (room) sync(); else tell('voice'); });
  bus.on('setting', e => { if (e.key === 'talk') { why = ''; tries = 0; sync(); } if (e.key === 'voices') { out?.port.postMessage({ vol: S.voices }); if (here()) line.send({ t: 'hear', on: !!S.voices }); } });
  bus.on('net', e => { if (e.what === 'out') { deaf(e.rider.s); hush(e.rider); } if (e.what === 'riders') for (const r of riders.values()) if (r.hidden && r.talks) { deaf(r.s); hush(r); } if (room && (e.what === 'riders' || e.what === 'out')) sync(); });

  const voice = {
    take, sync, get able() { return can; }, get state() { return !here() ? 'none' : !S.talk ? 'ask' : S.talk !== 'on' ? 'off' : why ? 'blocked' : stream ? 'on' : opening ? 'wait' : 'on'; }, get why() { return why; }, /** Tarayıcının verdiği neden: oyuncunun yazdığı kusur bundan anlaşılır. */ get code() { return code; }, get speaking() { return speaking; }, /** Mikrofon gerçekten açık mı. */ get live() { return !!stream; }, /** Bir arkadaş konuşuyor: oyunun sesi kısılır. */ get loud() { return loud(); }, get sent() { return sent; },
    /** Sunucuya söylenen: bu oyun ses çalabilir mi. */ get hears() { return can && S.voices > 0; },
    /** Odaya girildi (null: çıkıldı) ya da odanın ses hakkı değişti. */ enter(r) { if (r?.code !== room?.code) for (const s of [...ears.keys()]) deaf(s); room = r; if (!r) shut(); sync(); },
    /** Sorunun yanıtı ve düğme. İzin dokunuşun içinden istenir: odada kimse yoksa da sorulup bırakılır. */
    set(on) { why = ''; store.setting('talk', on ? 'on' : 'off'); if (on && can && !riders.size) navigator.mediaDevices.getUserMedia({ audio: true }).then(s => s.getTracks().forEach(t => t.stop()), e => { if (e?.name === 'NotAllowedError') { why = 'denied'; tell('voice'); } }); },
    toggle() { voice.set(S.talk !== 'on' || !!why); }, mute(id, on) { account.mute(id, on); for (const r of riders.values()) if (r.id === id) { r.muted = on; if (on) { deaf(r.s); hush(r); } } tell('riders'); },
    update(dt) { if (!out || (panT -= dt) > 0) return; panT = PAN; for (const [s, r] of riders) if (r.talks) aim(s, r); }, /** Ölçüm için (dev/ses). */ debug: { get ctx() { return ctx; }, get out() { return out; }, ask() { out?.port.postMessage({ stats: true }); } }, stats: null,
  }; return voice;
}
