import { clamp, sat, damp } from '../core/math.js';
import { byId } from '../data/catalog.js';
import { loadBank } from './bank-load.js';
import { createMixer } from './mixer.js';
import { createHub, demoSpeed, hubGain } from './hub.js';
import { createRide } from './ride.js';
import { createCompany } from './company.js';
import { createShots } from './shots.js';
import { createAmbience } from './ambience.js';
import { createMusic } from './music.js';
import { createDost, createSoluk } from './dost.js';
import { createKonus } from './konus.js';
/**
 * Oyunun bütün sesi: WebAudio sentezi ve sürüşün gerçek kayıtları (ornek.js).
 *   createAudio(bus) -> { unlock(), update(dt,{player,view,paused}), setVolume('sound'|'music'|'hub'|'friend', 0..1), play(ad) }
 * Ses ağı yüklenirken kurulur (prepare), ses ilk dokunuşta başlar (unlock); öncesinde bütün çağrılar sessizce geçilir.
 * Sesler dünya kurulurken ayrı bir işçide üretilir (bank-load.js). view.cues (life.js) konumlu sesler taşır.
 * opts.helmet: başta kask var mı (kaza sürtmesi). Verilmezse kask takılı sayılır, 'equip' olayıyla güncellenir. opts.bike(): binilen bisikletin katalog kaydı;
 * merdiven ve iniş ona göre duyulur (sert kadro takırdar, uzun süspansiyon tok iner). opts.hub(): takılı arka göbeğin kaydı (hub.js). view.wall: yanlardaki duvarın yakınlığı. view.wet: yolun ıslaklığı 0..1 (yağmur).
 */
const vol = v => { v = clamp(+v || 0, 0, 1); return v * v * 1.25; };
export function createEngine(ctx, bus, state, o) {
  const M = createMixer(ctx, o), ride = createRide(M, o.bike, { hub: o.hub, drive: o.drive, hubVol: () => state.vol.hub ?? 1 }), company = createCompany(M), music = createMusic(M, state.seed), amb = createAmbience(M), sound = state.vol; let duck = 1, heat = 0, combo = 0, late = 0, up = false, open = 0, near1 = 0;
  state.note = music.note; state.bike = o.bike; const shots = createShots(M, bus, state); // ödül sesleri müziğin o anki perdesinden çalar
  bus.on('combo', e => { combo = e.state === 'add' ? sat((e.total * e.mult) / 2500) * 0.6 + 0.15 : 0; }); bus.on('transfer', () => { heat = Math.min(1, heat + 0.35); }); bus.on('chain', e => { if (e.phase === 'link') heat = Math.min(1, heat + 0.1 * Math.min(4, e.n)); });
  // Çeken arkadaş ve sürücünün soluğu
  const voices = createKonus(ctx, o.lang); let line = null, turn = 0; const breath = createSoluk({ bus, play: (name, g) => { const n = voices.stock('soluk', name); if (n) voices.get('soluk', name + Math.floor(Math.random() * n), b => M.voice('fx', b, g, 0.97 + Math.random() * 0.06, 0, 0, 0.08)); } });
  /** Sözü çalar. Telefon yetişemez de geç çözülürse söz atlanır: geç kalan "zıpla" yanıltır. */
  const talk = name => { const n = ++turn, t0 = ctx.currentTime; voices.get('soz', name, b => { if (n !== turn || (!o.offline && ctx.currentTime - t0 > 0.5)) return; line?.stop(); line = M.talk(b); o.said?.(name); }); return voices.ms('soz', name) / 1000; };
  const friend = createDost({
    bus, seen: o.seen, mode: () => (!(sound.friend > 0 && sound.sound > 0) ? 'kapali' : state.other && state.dost === 'acik' ? 'ders' : state.dost), // oyunun sesi kapalıysa o da susar; oyuncu kendi müziğini dinliyorsa yalnız ders ve yarışta konuşur
    quiet: () => state.talk, stock: k => voices.stock('soz', k), cut: () => { turn++; line?.stop(); line = null; }, say: (k, i) => (ctx.state === 'suspended' && !o.offline ? 0 : talk(k + i)),
  });
  bus.on('mission', e => { if (e.state === 'start' && e.kind === 'race') voices.warm('soz', ['say30', 'say20', 'say10', 'git0']); }); M.speech.value = vol(sound.friend);
  const musicVol = () => (state.other ? 0 : vol(sound.music) * 0.95); M.sound.value = vol(sound.sound); M.musicVol.value = musicVol();
  function cues(view) {
    const C = view?.cues; if (!C?.n) return; const e = view.camera?.matrixWorld?.elements, c = view.camera?.position;
    for (let i = 0; i < C.n; i++) { const q = C.list[i]; if (!shots[q.name]) continue; const dx = q.x - (c?.x ?? q.x), dy = q.y - (c?.y ?? q.y), dz = q.z - (c?.z ?? q.z), d = Math.hypot(dx, dy, dz) || 1, g = q.g * clamp(7 / (7 + Math.max(0, d - 4)), 0, 1); if (d < 70) shots[q.name](g, e ? clamp((dx * e[0] + dy * e[1] + dz * e[2]) / d, -1, 1) * 0.7 : 0); } C.n = 0;
  }
  // Garajda elle döndürülen teker: mola sesi kısar, bu yüzden ara yüzün yolundan çalar
  let show = null, showT = 0; const spin = (dt, on) => { showT += dt; const v = demoSpeed(showT); show.set(v, on && v > 0.25 ? 0.62 * Math.max(0.4, state.vol.hub ?? 1) * hubGain(v) : 0); }; // ayar kısık olsa da denenen göbek duyulur; garajdan çıkınca susar
  // Odadaki arkadaş: boşta kayarak yakından geçenin göbeği, aynı anda bir kişi
  let near = null, last = null, pan = null, far0 = 0, shift = 1; const friends = (list, P, on, dt, cam) => {
    let b = null, bd = 12, far = 0; if (on && P?.pos && list) for (const s of list) if (s.free && s.hub) { const d = Math.hypot(s.x - P.pos.x, s.y - P.pos.y, s.z - P.pos.z), q = s === last ? d * 0.7 : d; if (d < 12 && q < bd) { bd = q; far = d; b = s; } } // yan yana iki arkadaş arasında gidip gelmez
    if (b) {
      if (!near) { pan = ctx.createStereoPanner?.(); pan?.connect(M.bus.ride); near = createHub(ctx, pan || M.bus.ride, { whole: false, send: M.send }); } near.use(b.hub); near.echo(0.12); const go = b === last && dt > 0 ? clamp((far0 - far) / dt, -30, 30) : 0; shift += (1 / (1 - go / 343) - shift) * 0.2; far0 = far; last = b; // yaklaşırken ince, geçince pes
      const e = cam?.matrixWorld?.elements; if (e && pan) { const dx = b.x - e[12], dy = b.y - e[13], dz = b.z - e[14]; pan.pan.setTargetAtTime(clamp((dx * e[0] + dy * e[1] + dz * e[2]) / (Math.hypot(dx, dy, dz) || 1), -0.85, 0.85), ctx.currentTime, 0.06); }
    } if (near) near.set(last.v * shift, b ? (state.vol.hub ?? 1) * 0.3 * b.k * hubGain(b.v) * sat(1.15 - far / 12) : 0, 0.08);
  };
  return {
    M, shots, music, amb, friend, voices,
    /** Ayarda dinletir: arkadaş kısa bir söz söyler. */
    async sample() { await voices.load(); if (state.dost === 'kapali' || !(sound.friend > 0) || friend.talking || state.talk) return; const n = voices.stock('soz', 'basla'); if (n) talk('basla' + Math.floor(Math.random() * n)); },
    /** Göbeği iki saniye döndürüp dinletir. */
    spinHub(item) { show ||= createHub(ctx, M.bus.ui, { whole: false }); show.use(item); showT = 0; },
    volume(k) { (k === 'music' ? M.musicVol : k === 'friend' ? M.speech : M.sound).setTargetAtTime(k === 'music' ? musicVol() : vol(sound[k]), ctx.currentTime, 0.04); },
    update(dt, { player: P, view, paused, title, lesson }) {
      state.player = P; cues(view); late += dt; if (late < 0.024) return; dt = late; late = 0; // sürekli sesler 30-40 Hz'de yeter: ses ipine daha az buyruk gider
      if (show) spin(dt, paused); friends(view?.others, P, !paused, dt, view?.camera); const on = !paused, d = on ? 1 : 0; if (d !== duck) M.duck(duck = d, on ? 0.12 : 0.06);
      voices.load(); friend.update(dt, { on: on && !title, title, lesson: lesson || null, player: P, wet: view?.wet, hour: view?.hour }); breath.update(dt, P, on && !title);
      company.update(dt, view?.near, view?.camera, on); if (P) { ride.update(dt, P, on, view?.wall, view?.inside ? 1.35 : 1, view?.wet || 0, sat(1 - (view?.open ?? 1))); if (P.pos) amb.update(dt, P.pos.x, P.pos.y, P.pos.z, view?.hour ?? 17, on, view?.rain || 0, view?.open ?? 1); }
      const riding = P && on && P.mode === 'ride', v = riding ? Math.abs(P.speed) || 0 : 0, air = !!(riding && P.airborne); heat = damp(heat, sat((v - 5) / 9) * 0.62 + (air ? 0.3 : 0) + combo, 0.8, dt);
      const lead = riding ? Math.max((P.stair?.k || 0) * sat(v / 2), 0.6 * sat((v - 3) / 7)) : 0; if (Math.abs(lead - near1) > 0.08 || (!lead && near1)) M.front(near1 = lead);
      const clear = Math.max(sat(v / 12), heat); if (air !== up || Math.abs(clear - open) > 0.06) M.sky(open = clear, up = air); music.update(dt, on ? heat : heat * 0.3, sound.music > 0.004 && !state.other);
    },
  };
}

/** Ses bağlamı seçenekleri. Telefonda: seyrek uyanan tampon ve bankanın kendi örnek hızı (dönüşüm yok, yük üçte bir az). */
const CONTEXT = [{ latencyHint: 'balanced', sampleRate: 32000 }, { latencyHint: 'interactive' }];

/** opts.touch: telefon; opts.level: açılış kademesi ('low' aynı anda en az ses çalar). */
export function createAudio(bus, opts = {}) {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext, vols = { sound: 0.8, music: 0.5, hub: 1, friend: 0.8 }, state = { vol: vols, helmet: opts.helmet ?? true, player: null, other: false, talk: false, dost: 'acik', dil: '' }; let ctx = null, E = null, dead = !AC, trial = 0;
  const bank = dead ? null : loadBank(), load = { voices: opts.level === 'low' ? 22 : opts.touch ? 30 : 56, bank, awake: () => ctx.state === 'running', boost: opts.touch ? 1.4 : 1, bike: opts.bike, hub: opts.hub, seen: opts.seen };
  bus.on('equip', e => { if (e.slot === 'helmet') state.helmet = byId[e.id]?.style !== 'none'; });
  const silent = () => vols.sound <= 0 && vols.music <= 0;
  const resume = () => { if (ctx && ctx.state !== 'running' && !document.hidden && !silent()) ctx.resume().catch(() => {}); }, rest = () => { if (ctx?.state === 'running') ctx.suspend().catch(() => {}); };
  function open() {
    for (const o of opts.touch ? CONTEXT : CONTEXT.slice(1)) try { return new AC(o); } catch { /* bu hız desteklenmiyor: sıradaki */ }
    return new AC();
  }
  const api = {
    /** Ağı kurar ama sesi başlatmaz (yükleme sırasında çağrılır: ilk dokunuş kare düşürmesin). */
    prepare() { if (dead || ctx) return; try { ctx = open(); ctx.onstatechange = () => { if (globalThis.document?.hidden || silent()) rest(); }; E = createEngine(ctx, bus, state, { ...load, lang: state.dil }); } catch (e) { console.warn('[ses] kapalı:', e.message); dead = true; ctx = E = null; } },
    unlock() { api.prepare(); resume(); },
    update(dt, s) { if (bank && !bank.done) bank.step(s.paused ? 7 : 3, s.paused); if (E && ctx.state === 'running') E.update(dt, s); else if (s.view?.cues) s.view.cues.n = 0; },
    setVolume(k, v) { if (!(k in vols)) return; vols[k] = clamp(+v || 0, 0, k === 'hub' ? 1.5 : 1); if (k !== 'hub') E?.volume(k); if (silent()) rest(); else resume(); },
    /** Arkada başka bir uygulamanın müziği çalıyor: oyunun müziği susar, sesleri sürer. */
    otherMusic(on) { if (state.other === !!on) return; state.other = !!on; E?.volume('music'); },
    /** Oyunun duyulan sesinin kopyası (telefonun videosu için): { stream, close() }; ses kapalıysa null. */
    tap() { if (!E || ctx.state !== 'running' || !ctx.createMediaStreamDestination) return null; const d = ctx.createMediaStreamDestination(); E.M.out.connect(d); return { stream: d.stream, close() { try { E.M.out.disconnect(d); } catch { /* bağlam kapanmış */ } } }; },
    /** Arkadaş konuşuyor. */
    under(on) { state.talk = !!on; E?.M.under(on); },
    /** Çeken arkadaş: 'acik' | 'ders' (yalnız ders ve yarış) | 'kapali'; dil: '' (oyununki) ya da SESLI'den biri (dost.js). Sesi sıfırsa da konuşmaz. */
    dost(v, dil = state.dil) { state.dost = v; state.dil = dil; E?.voices.use(dil); },
    /** Ayar değişince arkadaşın sesi duyulur; kaydırırken bir kez. */
    dostDene() { clearTimeout(trial); trial = setTimeout(() => { if (E && ctx.state === 'running') E.sample(); }, 350); },
    play(name, ...a) { if (E && ctx.state === 'running') E.shots[name]?.(...a); },
    /** Garajda seçilen göbeğin sesi (katalog kaydı). */
    spinHub(item) { if (E && ctx.state === 'running') E.spinHub(item); },
    get debug() { return E && { state: ctx.state, other: state.other, rate: ctx.sampleRate, bank: bank.done, voices: E.M.voices, music: E.music.state, mix: E.amb.mix }; },
  };
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); else if (ctx) resume(); });
    // iOS dokunuşta ancak bırakınca açılır; kesinti (telefon, Siri) sonrası da sonraki dokunuş sesi geri getirir.
    for (const e of ['pointerup', 'touchend', 'keydown', 'click']) addEventListener(e, () => { if (E) resume(); else api.unlock(); }, { passive: true, capture: true });
  }
  return api;
}
