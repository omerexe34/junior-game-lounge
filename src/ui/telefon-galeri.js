import { num, t, tn, time } from '../i18n/index.js';
import { h, text } from './dom.js';

/** Telefonun galerisi: çekimler bitişik ızgarada durur. Dokununca biri açılır: paylaş, telefona kaydet, sil. Dosyalar bu telefondan yalnız oyuncu paylaşınca çıkar (game/telefon-album.js). */
const MB = b => num(Math.max(0.1, Math.round(b / 1e5) / 10), 1);

export function createGallery(ctx) {
  const album = () => ctx.tel?.album, urls = []; let open1 = null, url = '', busy = false, sure = 0;
  const url1 = b => { const u = URL.createObjectURL(b); urls.push(u); return u; }, free = () => { for (const u of urls.splice(0)) URL.revokeObjectURL(u); if (url) URL.revokeObjectURL(url); url = ''; };
  const grid = h('div.cekimler.scroll'), room = h('p.cyer'), none = h('div.cbos', null, h('div.koyu.basamak', null, h('b', null, t('No shots yet')), h('p', null, t('Stand still and take out your phone, or put a camera on your full face helmet.'))), Array.from({ length: 8 }, () => h('i')));
  // --- Tek çekim ---
  const frame = h('div.cbaski'), about = h('p.cbilgi'), share = ctx.btn('ok', h('b', null, t('Share')), () => send('share'), { 'data-focus': true }), keep = ctx.btn('btn', t('Save to my phone'), () => send('keep')), drop = ctx.btn('btn', t('Delete'), () => erase()), one = h('div.ctek', { hidden: true }, frame, h('div.cyan.koyu', null, about, drop, keep, share));
  const el = ctx.page('galeri', t('My shots'), h('div.cgovde', null, none, grid, one), room);

  el.addEventListener('click', e => { if (open1 && e.target.closest('.geri')) { e.stopPropagation(); ctx.sfx('close'); shut(); } }, true); // geri düğmesi tek çekimden önce albüme döner
  const label = s => [s.from === 'kask' ? t('Helmet camera') : '', s.who ? (s.kind === 'video' ? t('{name}, {time}', { name: s.who, time: time(s.ms / 1000, 0) }) : s.who) : s.kind === 'video' ? time(s.ms / 1000, 0) : '', t(s.place || '')].filter(Boolean).join(', ');
  function card(s) { return ctx.btn('cekim', [h('img', { src: url1(s.thumb), alt: '', draggable: 'false' }), s.kind === 'video' ? h('span.csure', null, h('i'), time(s.ms / 1000, 0)) : null], () => view(s), { 'aria-label': label(s) || t('Photo') }); }
  function paint() {
    const A = album(), L = A?.list || [], r = A?.room; none.hidden = !!L.length || !!open1; grid.hidden = !L.length || !!open1; one.hidden = !open1; room.hidden = !!open1; el.classList.toggle('tekli', !!open1); if (!open1) { free(); grid.replaceChildren(...L.map(s => card(s))); }
    text(room, L.length ? tn('{n} shot|{n} shots', L.length) + ', ' + t('{a} of {b} MB', { a: MB(r.used), b: num(Math.round(r.cap / 1e6)) }) : '');
  }
  /** Resmin üstüne dokununca oynar, durur; altındaki ince çizgi nerede olduğunu gösterir. */
  function player(src, s) {
    const bar = h('i'), v = h('video', { src, playsinline: true, loop: true, disablepictureinpicture: true }), play = h('span.coynat'), box = h('button.cvideo', { type: 'button', 'aria-label': t('Play') }, v, play, h('span.ccizgi', null, bar)); v.preload = 'auto';
    const go = () => (v.paused ? v.play().catch(() => {}) : v.pause()); box.addEventListener('click', go); for (const e of ['play', 'pause']) v.addEventListener(e, () => box.classList.toggle('oynar', !v.paused)); v.addEventListener('timeupdate', () => { bar.style.transform = `scaleX(${Math.min(1, v.currentTime * 1000 / s.ms)})`; }); setTimeout(go); return box;
  }
  async function view(s) {
    const b = await album().file(s.id); if (!b) return erase(s, true); open1 = s; free(); url = URL.createObjectURL(b); frame.replaceChildren(s.kind === 'video' ? player(url, s) : h('img', { src: url, alt: '', draggable: 'false' })); text(about, label(s)); sure = 0; text(drop, t('Delete')); drop.classList.remove('red'); keep.hidden = !ctx.files?.canKeep; share.hidden = !ctx.files?.canShare; paint();
  }
  const shut = () => { frame.replaceChildren(); open1 = null; paint(); };
  async function send(how) {
    if (busy || !open1) return; busy = true; const s = open1, b = await album().file(s.id), name = `junior-freeride-${s.id}.${/mp4/.test(s.type) ? 'mp4' : /webm/.test(s.type) ? 'webm' : 'jpg'}`, r = b && await ctx.files[how](b, name); busy = false;
    if (r) { if (how === 'keep' || !ctx.files.app) await album().keep(s.id); /* Android paylaşma ekranının vazgeçilip vazgeçilmediğini söylemez: çekimin tek kopyası burada sayılır */ if (how === 'keep') ctx.toast({ text: t('Saved to your phone'), kind: 'good' }); } else if (r === false) ctx.toast({ text: t('That did not work. Try again.'), kind: 'bad' });
  }
  async function erase(s = open1, now) { if (!now && !sure) { sure = 1; drop.classList.add('red'); return text(drop, t('Really delete?')); } await album().remove(s.id); ctx.tel.sync(); shut(); }
  return { el, async open() { await album()?.ready; if (!open1) paint(); }, close() { frame.replaceChildren(); open1 = null; free(); grid.replaceChildren(); }, esc() { if (!open1) return false; shut(); return true; } };
}
