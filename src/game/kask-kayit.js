import { kamerali } from '../data/catalog.js';
import { t } from '../i18n/index.js';
import { LONGEST, VOICE, createRecorder } from './telefon-kayit.js';

/**
 * Kaskın çenesindeki kamera (models/gear/aksiyon.js) sürerken kaydeder. Kaydediciyi (telefon-kayit.js) ve albümü (telefon-album.js) telefonla paylaşır, ikisi aynı anda çekmez.
 * Resim ekranda görünendir; ayar `kayit: 'kask'` ise çekim boyunca ekran da çenedeki kameraya geçer (camera.js `chin`): telefon hiçbir zaman iki resim çizmez. Göstergeler filme girmez.
 * Ses oyunun karıştırıcısındandır: arkadaşların sesi ve mikrofon oraya hiç uğramaz.
 * Menü, telefon, arama ve uygulamadan çıkış kaydı bitirir ve saklar. Yer azsa film baştan kısa tutulur: çekilen her film albüme sığar.
 * `anlar` ayarı: sürerken arkada kısa bir film döner; iyi bir iniş, transfer ya da düşüşten sonra dört saniye boyunca saklanabilir. Kareyi yavaşlatan telefonda kendini kapatır.
 */
export const FILM = 180, SIZES = [[1920, 1080, 12e6], [1280, 720, 7e6]]; // sn; [en, boy, bit/sn]: üç dakika 720p yaklaşık 163 MB
const THUMB = 0.8, SHORT = 8, OFFER = 4, TAIL = 1.3, FRESH = 24, MIN = 5, SLOWER = 1.15, FAST = 19, SETTLE = 6; // sn: çift dokunuşun ikincisi filmi bitirmez · bundan kısa film başlamaz · öneri süresi · anın ardından çekilen · dönen film bundan sonra sakin bir yerde yenilenir · en kısa an; kat ve ms: dönen filmin izinli yavaşlatması; sn: ölçü

export function createKaskKayit({ store, bus, album, player: P, tel, sound, place, level = 'mid', track = null, finish = null, make = createRecorder }) {
  const S = () => store.data.settings; let cam = kamerali(store.data.loadout), kind = '', want = false, top = FILM, offer = null, offerT = 0, hit = 0, calm = 0, base = 0, slow = 0, lineT = 0, line = '', saved = 0;
  const rec = make({ sound, track, sizes: SIZES, stamp: sayi, done: clip => {
    const was = kind; kind = ''; if (!clip && was === 'film' && rec.ms > 1500) bus.emit('film', { what: 'lost' }); if (clip) { if (was === 'film') { clip.stamp = S().kayitsayi; keep(clip); } else if (hit < 0) { offer = clip; offerT = OFFER; bus.emit('film', { what: 'offer' }); } else clip.tape?.drop(); } hit = 0; if (want) { want = false; start(); }
  } });
  for (const e of ['equip', 'gift', 'reset', 'load']) bus.on(e, () => { cam = kamerali(store.data.loadout); if (!cam) stop(); });
  const good = () => { if (kind === 'an' && !hit && rec.time > MIN - TAIL) hit = TAIL; }; bus.on('transfer', good); bus.on('crash', good); bus.on('land', e => { if (e.tricks?.length || e.airTime > 1.1) good(); });

  async function keep(clip) {
    const thumb = await new Promise(ok => clip.poster.toBlob(ok, 'image/jpeg', 0.8)), s = await album.add({ kind: 'video', from: 'kask', type: clip.type, w: clip.w, h: clip.h, ms: clip.ms, thumb, place: place(), who: '' }, clip.blob); if (s) { saved++; tel?.sync(); if (clip.tape) clip.tape.stamp = clip.stamp; finish?.keep(s.id, clip.tape); } else clip.tape?.drop(); bus.emit('film', { what: s ? 'kept' : 'full', id: s?.id, best: !!s && !!finish?.can(s.id) });
  }
  /** Filmin altındaki ince satır: hız ve yükseklik. Yazı saniyede dört kez değişir. */
  function sayi(g, w, h, now, again = false) {
    if (!again && (kind !== 'film' || !S().kayitsayi)) return; if (now - lineT > 250 || now < lineT || !line) { lineT = now; line = `${t('{n} km/h', { n: Math.round(Math.hypot(P.vel.x, P.vel.z) * 3.6) })}   ${t('{n} m', { n: Math.round(P.pos.y) })}`; }
    const y = Math.round(h * 0.045); g.font = `700 ${y}px "Sofia", sans-serif`; g.textAlign = 'right'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.lineWidth = y * 0.16; g.strokeStyle = 'rgba(10,15,20,.75)'; g.fillStyle = '#fff'; g.strokeText(line, w - y, h - y); g.fillText(line, w - y, h - y);
  }
  function start() {
    if (!K.ready || kind === 'film') return false; if (kind) { want = true; hit = 0; rec.stop(); return true; } offer?.tape?.drop(); offer = null; const free = album.free * 0.96, [, , bits] = rec.fit(FILM, free), room = free / ((bits + VOICE) / 8);
    if (room < SHORT) { bus.emit('film', { what: 'full' }); return false; } top = Math.min(FILM, Math.floor(room)); if (!rec.start({ longest: top, space: free })) { bus.emit('film', { what: 'norec' }); return false; } kind = 'film'; line = ''; bus.emit('film', { what: 'rec', top: top < FILM ? top : 0 }); return true;
  }
  function stop() { want = false; if (!rec.on) return; if (kind === 'film') bus.emit('film', { what: 'cut' }); else hit = 0; rec.stop(); }

  /** Dönen film: yolda başlar, yenilenmek için sakin bir yer bekler. */
  function moments(dt) {
    const on = K.moments && S().anlar === 'acik' && P.mode !== 'walk', easy = P.grounded && !P.trick && !P.stair; calm = easy ? calm + dt : 0;
    if (offer && (offerT -= dt) <= 0) { offer.tape?.drop(); offer = null; } if (kind === 'film' || want) return; if (kind === 'an' && (!on || rec.time > FRESH && calm > 0.6 && !hit)) { hit = 0; return rec.stop(); }
    if (hit > 0 && (hit -= dt) <= 0) { hit = -1; return rec.stop(); } if (kind) { slow = rec.beat > Math.max(FAST, base * SLOWER) && rec.time > 3 ? slow + dt : 0; if (slow > SETTLE) { slow = 0; hit = 0; rec.stop(); store.setting('anlar', 'kapali'); bus.emit('film', { what: 'slow' }); } return; }
    if (on && calm > 0.6 && Math.hypot(P.vel.x, P.vel.z) > 2 && rec.beat < FAST) { base = rec.beat; if (rec.start({ longest: LONGEST + 8, light: true })) kind = 'an'; }
  }
  const K = {
    rec, /** Aynı satır, film yeniden çizilirken (film-cizim.js). */ stamp: (g, w, h, now) => sayi(g, w, h, now, true), /** Takılı kamera (katalog kaydı) ya da null. */ get camera() { return cam; }, /** Kayıt düğmesi görünür: kamera takılı, telefon kaydedebiliyor, elinde oyun telefonu yok. */ get ready() { return !!cam && !!rec.type && !tel?.up; },
    get on() { return kind === 'film' && rec.on; }, get time() { return kind === 'film' ? rec.time : 0; }, get longest() { return top; }, get saved() { return saved; }, /** Bu telefonda dönen film önerilir mi (düşük ayarda hiç)? */ get moments() { return !!rec.type && level !== 'low'; }, /** Saklanabilecek bir an var. */ get offer() { return !!offer; },
    /** Ekran çekim boyunca çenedeki kameraya geçsin mi? */ get chin() { return K.on && S().kayit === 'kask'; },
    /** Giysi değişecek: arkada dönen kısa film bırakılır. Oyuncunun kendi filmi sürüyorsa false: giysi film bitince değişir. */ yield() { if (!rec.on) return true; if (kind === 'film' || want || hit < 0) return false; hit = 0; rec.stop(); return true; },
    toggle() { if (!K.on) return start(); if (rec.time > THUMB) stop(); return true; }, stop,
    /** Önerilen anı albüme koyar. */ take() { if (!offer) return; const c = offer; offer = null; keep(c); },
    /** Her karede. busy: bir ekran açık ya da başlık filmi oynuyor. */
    update(dt, busy) { if (rec.on && (busy || !K.ready)) return stop(); if (!busy && K.ready) moments(dt); else if (offer) { offer.tape?.drop(); offer = null; } },
    /** Çizilen her resimden hemen sonra (stage.tap). Küçük resim en hızlı ya da en uzun havadaki andır. */
    frame(src, x, y, w, h) { if (!cam) return; rec.pace(h); if (!rec.on) return; const film = kind === 'film'; rec.frame(src, x, y, w, h, P.airborne ? 1 + (P.airTime || 0) : 0.2 + Math.hypot(P.vel.x, P.vel.z) / 30); if (film && !rec.on) bus.emit('film', { what: 'cut' }); /* süre doldu */ },
  }; return K;
}
