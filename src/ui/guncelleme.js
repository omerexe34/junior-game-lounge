import { num, t } from '../i18n/index.js';
import { h, text } from './dom.js';

const MB = b => num(Math.max(0.1, b / 1048576), b < 10485760 ? 1 : 0);
/** Uzaktan güncellemenin durumu, oyuncunun diliyle (core/guncelle.js readUpdate). home: süren bir sürüş yok, hemen yeniden başlatılabilir. */
export function updateWords(u, home) {
  switch (u?.durum) {
    case 'guncel': return t('You have the newest version');
    case 'bakiyor': return t('Looking for an update');
    case 'iniyor': return t('Update {v} is on its way, {n} MB left', { v: u.surum, n: MB(u.boy) });
    case 'dur': return t('The update waits until you stop riding');
    case 'bekliyor': return t('Update {v} is {n} MB, it waits for Wi-Fi', { v: u.surum, n: MB(u.boy) });
    case 'hazir': return home ? t('Update {v} is ready', { v: u.surum }) : t('Update {v} is ready, it opens next time', { v: u.surum });
    case 'kabuk': return t('Get the new app, version {v} needs it', { v: u.surum });
    case 'yer': return t('No room for the update, free up {n} MB', { n: MB(u.boy + 33554432) });
    case 'hata': return t('Could not look for updates');
    case 'dondu': return t('The last update did not open, the one before it is back');
    default: return '';
  }
}
const hear = f => addEventListener('jf-guncelle', f);

/** Ayarlardaki sürüm satırının durumu ve düğmesi. Güncelleme kapalıysa (tarayıcı, adressiz paket) ikisi de yoktur. */
export function createUpdateRow(ctx) {
  const note = h('span', { 'aria-live': 'polite' }), up = () => ctx.native?.update, ready = u => u.durum === 'hazir' && ctx.home, btn = ctx.btn('btn', '', () => { const u = up()?.state; if (!u) return; if (ready(u)) up().restart(); else up().look(); });
  function draw() {
    const u = up()?.state; note.hidden = btn.hidden = !u; if (!u) return; text(note, updateWords(u, ctx.home)); text(btn, ready(u) ? t('Restart now') : t('Check now'));
    btn.classList.toggle('yellow', ready(u)); btn.hidden = ['bakiyor', 'iniyor', 'kabuk'].includes(u.durum) || u.durum === 'hazir' && !ctx.home;
  }
  hear(() => { if (note.isConnected && ctx.native) draw(); }); return { note, btn, draw };
}

/** Başlıkta, köşedeki simgelerin altında sessiz haber: hazır güncelleme (basınca yeniden açar) ya da yeni uygulama gereği. Sürerken hiç görünmez, başlık yalnız sürüş yokken açıktır. */
export function createUpdateSign(ctx) {
  const name = h('b'), sub = h('small'), el = ctx.btn('btn.bos.guncel', [name, sub], () => ctx.native?.update.restart());
  function draw() { const u = ctx.native?.update?.state, on = u?.durum === 'hazir', old = u?.durum === 'kabuk'; el.hidden = !on && !old; el.disabled = !on; if (el.hidden) return; text(name, on ? t('Update ready') : t('Get the new app')); text(sub, on ? t('Restart now') : t('Version {v} needs it', { v: u.surum })); }
  el.hidden = true; hear(draw); return { el, draw };
}
