import { t } from '../i18n/index.js';
import { h } from './dom.js';

/**
 * Sürüşe kaldığı yerden dönüş. Android, oyuncu başka uygulamaya geçince ekran kartı bağlamını geri alabilir ya da sayfayı büsbütün kapatabilir.
 * Köşelerin ve dokuların ana bellekte kopyası tutulmaz (core/release.js), dünya yerinde yeniden yüklenemez: yer, hız, yön ve görev yazılır, sayfa
 * yenilenir, açılış oyuncuyu başlığa uğratmadan aynı yere bırakır (main.js comeBack).
 *
 * Durum sayfa arkaya geçerken yazılır, öne gelince ya da sayfa öndeyken kapatılınca silinir: açılışta duruyorsa sayfa arkadayken ölmüştür.
 * Dil ya da görüntü kalitesi değişince sayfayı oyun kendisi yeniler (renew): aynı yol oyuncuyu bıraktığı ekrana getirir.
 */
const KEY = 'junior-freeride.don4', LIFE = 30 * 60e3; // KEY'in sonundaki sayı saklananın biçimidir (4: kesedeki para yeni birimle); ms: bundan eski durum geçersizdir, oyun başlıktan açılır
const SHOW = 1500, SOON = 120e3, TRIES = 3; // SHOW ms: sözün okunması ve ekran kartının toparlanması. SOON içinde TRIES kez koptuysa kendiliğinden yenilenmez

/**
 * Yenilemeden sağ çıkan kutu: sekmenin deposu, uygulamada kalıcı depo (WebView baştan kurulur, sekmesininki gider). Depo kapalıysa pencerenin adı.
 */
export function carrier(win = globalThis) {
  const store = () => (win.JFNative ? win.localStorage : win.sessionStorage), named = () => (String(win.name || '').startsWith(KEY) ? win.name.slice(KEY.length) : null);
  return {
    get() { try { const s = store().getItem(KEY); if (s) return s; } catch { /* depo kapalı */ } return named(); },
    set(text) { try { store().setItem(KEY, text); } catch { win.name = KEY + text; } },
    clear() { try { store().removeItem(KEY); } catch { /* depo kapalı */ } if (named() !== null) win.name = ''; },
  };
}
const read = text => { try { const s = JSON.parse(text); return s && typeof s === 'object' ? s : null; } catch { return null; } };

/**
 * canvas: oyunun tuvali. state(): saklanacak durum; açılış bitmeden ya da başlıkta boş olabilir. picture(): sayfa arkaya geçerken ekrandaki resmin işlemci belleğinde duran
 * küçük kopyası (core/stage.js snapshot), sözün arkasında durur. onLost(): bağlam koptu. Dönen: { back: önceki sayfanın bıraktığı durum ya da null, lost }.
 */
export function createReturn({ canvas, state, picture = () => null, onLost = () => {}, box = carrier(), reload = () => location.reload(), win = window, doc = document, now = Date.now }) {
  const born = now(), was = read(box.get()), back = was && born - was.t < LIFE ? was : null; box.clear();
  let lost = false, leaving = false, gone = false, timer = 0, shot = null;
  /** Açılırken yeniden koparsa dönülmekte olan durum korunur. */
  function keep() { const s = state() || back, tries = lost ? (now() - born < SOON && back?.tries || 0) + 1 : 0; if (s || lost) box.set(JSON.stringify({ ...s, t: now(), tries })); return { s, tries }; }
  const go = () => { leaving = true; reload(); }, wait = () => { clearTimeout(timer); if (!doc.hidden) timer = setTimeout(go, SHOW); };
  canvas.addEventListener('webglcontextlost', () => {
    if (lost) return; lost = true; onLost(); const { s, tries } = keep(), stuck = tries > TRIES;
    doc.body.append(h('div.donus', { role: 'status' }, shot, h('div.basamak', null, h('b', null, stuck ? t('Your phone is out of memory') : t('One second')), h('p', null, stuck ? t('Close the apps left open in the background, then carry on.') : s?.at ? t('You will carry on where you left off.') : t('The game is opening again.')),
      stuck && h('button.btn.yellow', { type: 'button', onclick: go }, t('Carry on'))))); if (!stuck) wait();
  });
  doc.addEventListener('visibilitychange', () => {
    if (gone) return; if (doc.hidden) { if (!lost) { keep(); shot = picture(); } } else if (!lost) { box.clear(); shot = null; } else if (timer || !doc.querySelector('.donus button')) wait();
  });
  // Oyuncunun kapattığı ya da yenilediği sayfa: Chrome önce pagehide, sonra visibilitychange gönderir, durum yeniden yazılmasın. Arkadayken kapanan sayfayı ise Android kapatmıştır, durumu kalır
  win.addEventListener('pagehide', () => { if (!leaving && !doc.hidden) { gone = true; box.clear(); } }); win.addEventListener('pageshow', () => { gone = false; });
  return {
    back, get lost() { return lost; },
    /** Sayfayı yeniler; açılış aynı yere ve verilen ekrana döner. lang: deposu kapalı tarayıcıda yeni dil de yalnız buradan geçer (index.html okur). */
    renew(screen, lang) { box.set(JSON.stringify({ ...state(), screen, lang, t: now(), tries: 0 })); go(); },
  };
}
