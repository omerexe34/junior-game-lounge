import { h } from './dom.js';

/**
 * Sürüşe kaldığı yerden dönüş. Android, oyuncu başka uygulamaya geçince ekran kartı bağlamını geri alabilir ya da sayfayı büsbütün kapatabilir.
 * Köşelerin ve dokuların ana bellekte kopyası tutulmaz (core/release.js), dünya yerinde yeniden yüklenemez: yer, hız, yön ve görev yazılır, sayfa
 * yenilenir, açılış oyuncuyu başlığa uğratmadan aynı yere bırakır (main.js comeBack).
 *
 * Durum sayfa arkaya geçerken yazılır, öne gelince ya da sayfa öndeyken kapatılınca silinir: açılışta duruyorsa sayfa arkadayken ölmüştür.
 */
const KEY = 'junior-freeride.don', LIFE = 30 * 60e3; // ms: bundan eski durum geçersizdir, oyun başlıktan açılır
const SHOW = 1500, SOON = 120e3, TRIES = 3; // SHOW ms: sözün okunması ve ekran kartının toparlanması. SOON içinde TRIES kez koptuysa kendiliğinden yenilenmez

/**
 * Yenilemeden sağ çıkan kutu: sekmenin deposu, uygulamada kalıcı depo (WebView baştan kurulur, sekmesininki gider). Depo kapalıysa pencerenin adı.
 */
export function carrier(win = globalThis) {
  const store = () => (win.JFNative ? win.localStorage : win.sessionStorage), named = () => (String(win.name || '').startsWith(KEY) ? win.name.slice(KEY.length) : null);
  return {
    get() { try { const t = store().getItem(KEY); if (t) return t; } catch { /* depo kapalı */ } return named(); },
    set(text) { try { store().setItem(KEY, text); } catch { win.name = KEY + text; } },
    clear() { try { store().removeItem(KEY); } catch { /* depo kapalı */ } if (named() !== null) win.name = ''; },
  };
}
const read = text => { try { const s = JSON.parse(text); return s && typeof s === 'object' ? s : null; } catch { return null; } };

/**
 * canvas: oyunun tuvali. state(): saklanacak durum; açılış bitmeden ya da başlıkta boş olabilir. picture(): sayfa arkaya geçerken ekrandaki resim (tuval),
 * sözün arkasında durur. onLost(): bağlam koptu. Dönen: { back: önceki sayfanın bıraktığı durum ya da null, lost }.
 */
export function createReturn({ canvas, state, picture = () => null, onLost = () => {}, box = carrier(), reload = () => location.reload(), win = window, doc = document, now = Date.now }) {
  const born = now(), was = read(box.get()), back = was && born - was.t < LIFE ? was : null; box.clear();
  let lost = false, leaving = false, gone = false, timer = 0, shot = null;
  /** Açılırken yeniden koparsa dönülmekte olan durum korunur. */
  function keep() { const s = state() || back, tries = lost ? (now() - born < SOON && back?.tries || 0) + 1 : 0; if (s || lost) box.set(JSON.stringify({ ...s, t: now(), tries })); return { s, tries }; }
  const go = () => { leaving = true; reload(); }, wait = () => { clearTimeout(timer); if (!doc.hidden) timer = setTimeout(go, SHOW); };
  canvas.addEventListener('webglcontextlost', () => {
    if (lost) return; lost = true; onLost(); const { s, tries } = keep(), stuck = tries > TRIES;
    doc.body.append(h('div.donus', { role: 'status' }, shot, h('div', null, h('b', null, stuck ? 'Telefonun belleği doldu' : 'Bir saniye'), h('p', null, stuck ? 'Arkada açık kalan uygulamaları kapat, sonra devam et.' : s?.at ? 'Kaldığın yerden devam edeceksin.' : 'Oyun yeniden açılıyor.'),
      stuck && h('button.btn.yellow.big', { type: 'button', onclick: go }, 'Devam et')))); if (!stuck) wait();
  });
  doc.addEventListener('visibilitychange', () => {
    if (gone) return; if (doc.hidden) { if (!lost) { keep(); shot = small(picture()); } } else if (!lost) { box.clear(); shot = null; } else if (timer || !doc.querySelector('.donus button')) wait();
  });
  // Oyuncunun kapattığı ya da yenilediği sayfa: Chrome önce pagehide, sonra visibilitychange gönderir, durum yeniden yazılmasın. Arkadayken kapanan sayfayı ise Android kapatmıştır, durumu kalır
  win.addEventListener('pagehide', () => { if (!leaving && !doc.hidden) { gone = true; box.clear(); } }); win.addEventListener('pageshow', () => { gone = false; });
  /** Ekranın küçük kopyası. İşlemci belleğinde durur (willReadFrequently): ekran kartındaki kopya bağlamla birlikte giderdi. */
  function small(from) { if (!from?.width) return null; const c = doc.createElement('canvas'); c.width = 480; c.height = Math.round(480 * from.height / from.width); c.getContext('2d', { willReadFrequently: true }).drawImage(from, 0, 0, c.width, c.height); return c; }
  return { back, get lost() { return lost; } };
}
