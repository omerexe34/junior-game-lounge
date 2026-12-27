/**
 * Android kabuğuyla köprü (android/app/src/main/java/com/juniorfreeride/game). Tarayıcıda kabuk çağrıları sessizce boşa düşer.
 *
 * Kabuk -> oyun, window.JFHost:   back() oyun işledi mi · pause() · resume() · insets(üst, sağ, alt, sol) CSS pikseli · sound(açık mı) · link() yeni davet bağlantısı var · micAllowed() öne gelindi, mikrofon izni var · update() güncellemenin durumu değişti · shop() mağazadan haber var
 * Oyun -> kabuk, window.JFNative: buzz(ms) pattern(süreler, şiddet) exit() version() insets() playing(açık) fps(kip) ready() otherMusic() updateWebView()
 *                                 save(json, damga) load() saved() copy(yazı) paste()
 *                                 fileOpen(ad, tür) → numara · filePart(numara, base64) · fileShare(numara) · canKeep() fileKeep(numara) fileKeepAt(numara, an): telefonla çekilenler (oyuncu paylaşınca ya da kaydedince)
 *                                 fileRoom() telefonda kalan yer (bayt) · fileKeepAs(numara) Android 9 ve öncesi: yerini oyuncu seçer, sonucu JFHost.kept(1 oldu, 0 olmadı, -1 vazgeçti) söyler
 *                                 aacOpen(hız, kanal, bit/sn) → numara · aacPart(numara, base64 PCM) → base64 kareler · aacEnd(numara): filmin sesi (Aac.java, game/film-sade.js)
 *                                 update(iş) uzaktan güncelleme: '' durumu sorar, 'bak' yayına baktırır, 'kur' hazır sürümle yeniden açar; dönen {durum, surum, boy} (core/guncelle.js)
 *                                 mic(açık) mikrofon açıldı, kapandı: ses oyunun sesi kalsın · reach(kökenler) ağda yalnız bunlara izin · share(yazı) paylaş sayfası · link() uygulamayı açan davet, bir kez
 *                                 shop() satış var mı · shopOpen(ürünler) shopRead() shopBuy(ürün, kimlik) shopDone(makbuz, kalıcı mı): Coin satışı (Shop.java); yalnız mağaza paketinde
 *
 * Kayıt yedeği: WebView'in deposu temizlenebilir, uygulama aniden kapatılırsa son yazılanı da kaybedebilir. Kayıt bu yüzden kabuğun kendi
 * deposuna da yazılır; açılışta hangisi yeniyse o kullanılır. Geri yükleme bu dosya içe aktarılırken, yani oyun kaydını okumadan önce olur.
 */
import { readUpdate } from './guncelle.js';

const N = globalThis.JFNative || null, BACKUP_MS = 30000;
/** game/store.js içindeki SAVE_KEY ile aynı olmalı (tests/android-kopru.test.mjs denetler). */
export const SAVE_KEY = 'junior-freeride';
const STAMP_KEY = SAVE_KEY + '.an', SIDES = ['--st', '--sr', '--sb', '--sl'];

const storage = () => { try { return globalThis.localStorage || null; } catch { return null; } };
/** Kabuk oyundan eski olabilir: bilmediği yöntem oyunu durdurmaz. */
const call = (name, ...a) => { try { return N?.[name]?.(...a); } catch (e) { console.warn('[kabuk]', name, e?.message); return undefined; } };
const isSave = text => { try { return !!JSON.parse(text)?.v; } catch { return false; } };

/** Oyunun kendi kaydı yoksa, bozuksa ya da kabuktaki yedek daha yeniyse yedeği geri koyar. Geri koyduysa true. */
export function restoreSave(native = N, store = storage()) {
  if (!native?.load || !store) return false;
  try {
    const copy = native.load(), theirs = +native.saved() || 0, mine = +store.getItem(STAMP_KEY) || 0;
    if (!isSave(copy) || (theirs <= mine && isSave(store.getItem(SAVE_KEY)))) return false;
    store.setItem(SAVE_KEY, copy); store.setItem(STAMP_KEY, String(theirs)); return true;
  } catch (e) { console.warn('[yedek] okunamadı', e?.message); return false; }
}

/** Kayıt değiştiyse kabuğa yollayan işlev. Önce kabuk, sonra damga yazılır: arada kapanırsa yedek daha yeni sayılır. */
export function createBackup(native = N, store = storage()) {
  let last = null, stamp = 0; try { stamp = +store?.getItem(STAMP_KEY) || 0; } catch { /* erişim yok */ }
  return () => {
    if (!native?.save || !store) return false;
    try {
      const json = store.getItem(SAVE_KEY); if (json === null || json === last) return false;
      stamp = Math.max(Date.now(), stamp + 1); // telefonun saati geri alınsa da damga büyür
      native.save(json, String(stamp)); store.setItem(STAMP_KEY, String(stamp)); last = json; return true;
    } catch (e) { console.warn('[yedek] yazılamadı', e?.message); return false; }
  };
}

const restored = restoreSave(), backup = createBackup();

// Telefon görüşmesi gibi kesintilerde sesi kabuk susturur; bunun için oyunun açtığı ses bağlamları bilinmeli. Oyun her dokunuşta
// sesi açmayı dener (tarayıcılar böyle ister); kabuk susturmuşken bu deneme boşa düşer, görüşmenin üstüne ses binmez.
const contexts = new Set(), AC = globalThis.AudioContext; let hushed = false;
if (N && AC) globalThis.AudioContext = class extends AC {
  constructor(...a) { super(...a); contexts.add(this); this.addEventListener('statechange', () => { if (hushed && this.state === 'running') this.suspend().catch(() => {}); }); } // önceden istenmiş açılma geç gelebilir
  resume() { return hushed ? Promise.resolve() : super.resume(); }
};

const H = {
  back: () => false, pause() {}, resume() {}, heard() {}, link() {}, quiet() {}, shop() {}, kept() {},
  /** Uygulama öne geldi ve mikrofon izni var: izin telefonun ayarlarından yeni verilmiş olabilir (net/voice.js dinler). */
  micAllowed() { dispatchEvent(new Event('jf-mikrofon')); },
  /** Uzaktan güncellemenin durumu değişti (ui/guncelleme.js dinler). */
  update() { dispatchEvent(new Event('jf-guncelle')); },
  /** Çentik ve sistem çubuğu payları: css/temel.css'teki --st --sr --sb --sl değerlerinin (env(safe-area-inset-*)) yerine geçer. */
  insets(...px) {
    const style = document.documentElement.style; let changed = false;
    SIDES.forEach((k, i) => { const v = (+px[i] || 0) + 'px'; if (style.getPropertyValue(k) !== v) { style.setProperty(k, v); changed = true; } });
    if (changed) dispatchEvent(new Event('resize'));
  },
  sound(on) {
    hushed = !on; if (!on) H.quiet(); for (const c of contexts) if (c.state !== 'closed') (on && !document.hidden ? c.resume() : c.suspend()).catch(() => {});
    if (on) H.heard(); // kabuk bu arada başka uygulamanın müziğini duymuş olabilir
  },
};
if (typeof document !== 'undefined') {
  globalThis.JFHost = H;
  const px = call('insets'); if (px) H.insets(...px.split(','));
}

/** Telefon tarayıcısında sürüş tam ekran ve yatay başlar (uygulama zaten öyledir). Dokunuşun içinden çağrılmalı. */
async function goFullscreen() {
  if (N || document.fullscreenElement || !document.fullscreenEnabled || !matchMedia('(hover: none) and (pointer: coarse)').matches) return;
  try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); await screen.orientation?.lock?.('landscape'); } catch { /* izin yok */ }
}

const PART = 393216; // bayt: köprüden tek seferde geçen parça (üçün katı: base64 parçaları uç uca eklenir)
const base64 = b => { let s = ''; for (let i = 0; i < b.length; i += 8190) s += String.fromCharCode.apply(null, b.subarray(i, i + 8190)); return btoa(s); };
/** Kabuğun ses kodlayıcısı; olmayan kabukta numara 0 döner. */
export const aac = { aacOpen: (...a) => call('aacOpen', ...a) || 0, aacPart: (...a) => call('aacPart', ...a), aacEnd: id => call('aacEnd', id) };
/**
 * Telefonla çekilen fotoğraf ve videonun oyundan çıktığı tek yer. Uygulamada kabuk Android'in paylaşma ekranını açar ya da dosyayı telefonun galerisine koyar (izin gerekmez); tarayıcıda onun kendi yolu.
 * share, keep: true oldu, false olmadı, null oyuncu vazgeçti, 'full' telefonda yer yok, 'again' tarayıcı düğmeye bir daha basılmasını istiyor (dosya hazırlanırken dokunuş eskidi). o: { at çekildiği an, progress(0..1), signal }.
 */
export function createFiles(native = N, nav = globalThis.navigator, host = H) {
  const probe = () => { try { return !!nav?.canShare?.({ files: [new File(['a'], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } }, app = !!native?.fileOpen, own = app && !!native.canKeep(), old = app && !own && !!native.fileKeepAs;
  const room = () => { try { return native.fileRoom ? native.fileRoom() : 1 / 0; } catch { return 1 / 0; } };
  async function hand(blob, name, how, { at = Date.now(), progress = () => {}, signal } = {}) {
    try {
      if (room() < blob.size * (how === 'share' ? 1 : 2) + 2e7) return 'full'; const id = native.fileOpen(name, blob.type); if (!id) return false;
      for (let i = 0, n = 0; i < blob.size; i += PART) { const b = new Uint8Array(await blob.slice(i, i + PART).arrayBuffer()); n += b.length; if (n !== Math.min(blob.size, i + PART)) return false; /* tarayıcı dosyayı tam okuyamadı */ if (!native.filePart(id, base64(b))) return room() < 2e7 ? 'full' : false; progress(n / blob.size); await new Promise(r => setTimeout(r)); if (signal?.aborted) return null; }
      if (how === 'share') return !!native.fileShare(id);
      if (old) { const said = new Promise(ok => { host.kept = k => { host.kept = () => {}; ok(k > 0 ? true : k < 0 ? null : false); }; }); return native.fileKeepAs(id) ? said : false; }
      return !!(native.fileKeepAt ? native.fileKeepAt(id, at) : native.fileKeep(id));
    } catch (e) { console.warn('[dosya]', e?.message); return false; }
  }
  return {
    app, /** Telefonda kalan yer (bayt); bilinmiyorsa sonsuz. */ room: () => (app ? room() : 1 / 0), canShare: app || !native && probe(), canKeep: app ? own || old : !native,
    async share(blob, name, o) { if (app) return hand(blob, name, 'share', o); try { await nav.share({ files: [new File([blob], name, { type: blob.type })], title: 'Stepdown' }); return true; } catch (e) { return e?.name === 'AbortError' ? null : e?.name === 'NotAllowedError' ? 'again' : false; } },
    async keep(blob, name, o) { if (app) return hand(blob, name, 'keep', o); const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); return true; },
  };
}

/**
 * Mağazanın satışı (Shop.java). Kabuk beklenmez: haber verince (JFHost.shop) durumu okunur. Satışı olmayan kabukta ve tarayıcıda null: native.buy ve native.prices da olmaz.
 * Burası yalnız taşır; Coin'i game/till.js verir.
 */
function createShop() {
  if (call('shop') !== true) return null; let state = { prices: {}, owned: [] }, open = null, heard = () => {}; // open: { id, ok, no } süren satın alma
  function read() {
    let s = null; try { s = JSON.parse(call('shopRead') || ''); } catch { return; } state = { prices: s.prices || {}, owned: Array.isArray(s.owned) ? s.owned : [] };
    const e = s.ended, w = open; if (e && w?.id === e.id) { open = null; if (e.how === 'ok') w.ok({ receipt: e.token }); else if (e.how === 'fail') w.no(new Error('shop')); else w.ok(e.how === 'wait' ? { wait: true } : null); } heard(); // vazgeçme ve yarım kalmış eski alım sessizdir
  }
  H.shop = read;
  return {
    prices: () => state.prices, /** → { receipt: makbuz } · { wait } ödeme sonra yapılacak · null oyuncu vazgeçti; olmadıysa atar. */
    buy: (id, who = '') => (open ? Promise.reject(new Error('busy')) : new Promise((ok, no) => { open = { id, ok, no }; call('shopBuy', id, who); })),
    shop: {
      owned: () => state.owned, on(f) { heard = f; }, /** Fiyatları ve bitmemiş satın almaları yeniden sorar. */ refresh: ids => { call('shopOpen', ids.join()); },
      /** Coin verildi ve kaydedildi: önce kaydın yedeği kabuğa gider, sonra mağazaya söylenir. */ done(token, keep) { backup(); call('shopDone', token, keep); state.owned = state.owned.filter(p => p.token !== token); },
    },
  };
}

/** onSound: kabuk sesi açtı (otherMusic yeniden okunmalı). onLink: oyun açıkken davet bağlantısına basıldı (native.link() verir). onHush: kabuk sesi kapattı (telefon çaldı). */
export function createNative({ onBack = () => false, onPause = () => {}, onResume = () => {}, onSound = () => {}, onLink = () => {}, onHush = () => {} } = {}) {
  H.back = () => { try { return !!onBack(); } catch (e) { console.error('[geri]', e); return false; } };
  H.pause = () => { onPause(); backup(); };
  H.resume = () => onResume(); H.heard = () => onSound(); H.link = () => onLink(); H.quiet = () => onHush();
  let fps = null, playing = null, started = false;
  const native = {
    /** Uygulamanın içinde miyiz? · Bu açılışta kayıt yedekten mi geldi? */
    present: !!N, restored, files: createFiles(), ...createShop(),
    version: (typeof __SURUM__ === 'string' && __SURUM__) || call('version') || '', // sayfanın kendi sürümü: uzaktan gelen oyun uygulamadan yenidir
    /** Uzaktan güncelleme. state: core/guncelle.js readUpdate ya da null. restart: önce oyun kaydeder, sonra sayfa hazır sürümle yeniden açılır. */
    update: { get state() { return readUpdate(call('update', '')); }, look: () => { call('update', 'bak'); }, restart: () => { H.pause(); call('update', 'kur'); } },
    /**
     * Titreşim: ms ya da [titre, dur, titre, ...]; 0 süren deseni keser. Desen tek çağrıdır: her yeni çağrı bir öncekini keser, vuruş vuruş yollanamaz.
     * Uzun desen (merdiven) yarı şiddette çalar; desen bilmeyen eski kabuk ilk vuruşu çalar.
     */
    buzz(p) {
      if (!N) globalThis.navigator?.vibrate?.(p); else if (p > 0) call('buzz', p | 0); else if (!N.pattern) { if (p.length) call('buzz', p[0]); } else call('pattern', p ? p.join() : '', p.length > 3 ? 130 : 255);
    },
    exit() { H.pause(); call('exit'); }, // önce oyun kaydeder, sonra yedek gider
    /** Film hazırlanırken ekran kapanmasın. */
    awake: on => { call('playing', on || !!playing); },
    /** Oyun kendini kapatabilir mi? iPhone'da uygulama kendini kapatmaz, Çık düğmesi görünmez. */
    closes: typeof N?.exit === 'function',
    /** Kare hızı ayarı: ekranın yenileme hızı buna göre istenir ('auto', '30' ve '60' için 60 Hz, 'max' için en yükseği). */
    fps(mode) { if (mode && mode !== fps) call('fps', fps = String(mode)); },
    /** Arkada başka bir uygulama müzik çalıyor mu? Çalıyorsa oyunun müziği susmalı. */
    get otherMusic() { return !!call('otherMusic'); },
    /** Birlikte sürüşün ulaşacağı kökenler ['https://sunucu', …]; kabuk ağda yalnız bunlara yol verir. */
    reach: origins => { call('reach', origins.join(' ')); },
    /** Mikrofon açıldı ya da bırakıldı: Android telefon görüşmesi kipine geçip müziği inceltmesin. */
    mic: on => { call('mic', !!on); },
    /** Uygulamayı açan davet bağlantısı ya da ''; okununca biter. */
    link: () => String(call('link') || ''),
    /** Yazıyı paylaşır. 'shared': telefonun paylaş sayfası açıldı (ya da oyuncu vazgeçti) · 'copied': panoya kondu · '': olmadı. Dokunuşun içinden çağrılmalı. */
    async share(text) {
      if (N) return call('share', text) === true ? 'shared' : call('copy', text) === true ? 'copied' : '';
      try { if (globalThis.navigator?.share) { await navigator.share({ text }); return 'shared'; } } catch (e) { if (e?.name === 'AbortError') return 'shared'; }
      try { await navigator.clipboard.writeText(text); return 'copied'; } catch { return ''; }
    },
    /** Telefonun panosu (yalnız uygulamada): copy başardı mı, paste panodaki yazı. */
    copy: text => call('copy', text) === true, paste: () => String(call('paste') || ''),
  };

  // Hangi ekranın açık olduğu arayüz kökünden okunur (boş: sürüş). Kabuk sürerken ekranı açık tutar, kenardan geri kaydırmayı kapatır.
  const ui = globalThis.document?.querySelector('.ui'); if (!ui) return native;
  const savedFps = () => /"fps":"(\w+)"/.exec(storage()?.getItem(SAVE_KEY) || '')?.[1] || 'auto';
  const screenChanged = () => {
    const now = !ui.dataset.screen; if (now === playing) return; playing = now;
    if (!now && !started) { started = true; call('ready'); native.fps(savedFps()); } // başlık ekranı geldi: açılış bitti
    call('playing', now); if (started && now) goFullscreen();
  };
  new MutationObserver(screenChanged).observe(ui, { attributes: true, attributeFilter: ['data-screen'] }); screenChanged();
  if (N) {
    setInterval(() => (globalThis.requestIdleCallback || setTimeout)(backup), BACKUP_MS);
    document.addEventListener('visibilitychange', () => { if (document.hidden) setTimeout(backup); }); // önce oyun kendi kaydını yazar
  } else document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && playing) onPause(); }); // tam ekrandan çıkan mola veriyordur
  return native;
}
