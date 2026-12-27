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
    const b = await album().file(s.id); if (!b) return erase(s, true); open1 = s; free(); url = URL.createObjectURL(b); frame.replaceChildren(s.kind === 'video' ? player(url, s) : h('img', { src: url, alt: '', draggable: 'false' })); text(about, label(s)); told(s); drop.hidden = about.hidden = false; sure = 0; text(drop, t('Delete')); drop.classList.remove('red'); keep.hidden = !ctx.files?.canKeep; share.hidden = !ctx.files?.canShare; paint();
  }
  const shut = () => { stop?.abort(); frame.replaceChildren(); open1 = null; paint(); };
  // --- Gönderme: film önce her telefonun açtığı en iyi hâline getirilir (game/film-hazir.js), sonra telefona geçer ---
  const doing = h('b'), much = h('span'), fill = h('i'), rest = h('span.ckalan'), quick = ctx.btn('btn', t('Save it as filmed'), () => { hurry = true; stop?.abort(); }), quit = ctx.btn('btn', t('Cancel'), () => stop?.abort()), work = h('div.chazir', { hidden: true, role: 'status' }, doing, h('span.cdolu', null, fill), h('span.csayi', null, much, rest), quick, quit); one.lastChild.append(work); const what = h('b'), why = h('span'), full = h('p.ctam', { hidden: true }, what, why); about.after(full); let stop = null, hurry = false;
  const say = (text, kind = 'bad', sub) => ctx.toast({ text, kind, sub }), bar = (k, left = -1) => { fill.style.transform = `scaleX(${k})`; text(much, t('{n}%', { n: num(Math.floor(k * 100)) })); text(rest, left < 0 ? '' : t('{time}, keep the game open', { time: long(left) })); }, step = (label, fast = false) => { text(doing, label); quick.hidden = !fast; bar(0); if (fast) text(rest, t('Keep the game open')); /* süre ilk karelerden sonra bilinir */ };
  /** Bekleme: yuvarlak ve yukarıya doğru, saniye saniye oynamaz. */
  const long = s => (s < 8 ? t('A few seconds') : s < 55 ? tn('About {n} second|About {n} seconds', Math.ceil(s / 10) * 10) : tn('About {n} minute|About {n} minutes', Math.ceil(s / 60 - 0.2)));
  /** Kaydedilince ne ineceği hep yazar: boyu, kare hızı, beklemesi; tam kalitesi kaçtıysa o da (izi yalnız bu oturumda durur). */
  function told(s) {
    const F = ctx.tel.finish; if (full.hidden = s.kind !== 'video' || !F) return; const q = F.state(s, ctx.files?.room()), size = t('{h}p, {n} frames a second', { h: q.h, n: q.fps });
    text(what, q.how === 'plain' ? t('As filmed, {h}p', { h: q.h }) : t('Full quality')); text(why, q.how === 'best' ? size : q.how === 'can' ? `${size}. ${q.sec ? t('Takes {time} to make.', { time: small(long(q.sec)) }) : ''} ${t('Save it before you close the game.')}`.replace(/ +/g, ' ') : q.out ? t('The full quality film is in your phone gallery.') : t('Full quality can only be made while the game stays open after filming.'));
  }
  const small = w => w.charAt(0).toLocaleLowerCase() + w.slice(1);
  /** Filmin gönderilecek hâli; oyuncu vazgeçtiyse null. */
  async function film(s, how) {
    const F = ctx.tel.finish; hurry = false; for (;;) try { stop = new AbortController(); return await F.make(s, { quick: hurry, room: ctx.files.room(), signal: stop.signal, progress: bar, step: k => { const q = k === 'best' && F.state(s, ctx.files.room()); step(q ? t('Making your film in full quality') : t('Getting your film ready'), !!q); if (q?.sec) bar(0, q.sec); } }); } catch (e) { if (e.name === 'AbortError' && hurry && open1 === s) continue; if (e.name !== 'AbortError') say(t('This film is damaged')); return null; }
  }
  async function send(how) {
    if (busy || !open1) return; busy = true; const s = open1, video = s.kind === 'video', A = album(); if (video) { one.dataset.is = 'hazir'; work.hidden = false; for (const b of [share, keep, drop, full, about]) b.hidden = true; frame.querySelector('video')?.pause(); }
    try {
      const q = video ? await film(s, how) : { blob: await A.file(s.id), said: '' }; if (!q?.blob) return; const b = q.blob, ext = /mp4/.test(b.type) ? 'mp4' : /webm/.test(b.type) ? 'webm' : 'jpg'; if (video) { step(how === 'keep' ? t('Saving to your phone') : t('Getting your film ready')); stop = new AbortController(); }
      const r = await ctx.files[how](b, `stepdown-${s.id}.${ext}`, { at: s.at, progress: bar, signal: stop?.signal });
      if (r === true) { if (how === 'keep' && video) await ctx.tel.finish.saved?.(s.id); if (how === 'keep' || !ctx.files.app) await A.keep(s.id); /* Android paylaşma ekranının vazgeçilip vazgeçilmediğini söylemez: çekimin tek kopyası burada sayılır */ if (q.said) say(q.said === 'asfilmed' ? t('This is the film as recorded. Full quality did not work, try again.') : q.said === 'noroom' ? t('This is the film as recorded. There is not enough room for full quality.') : q.said === 'mute' ? t('Saved without sound. Update the app to get the sound.') : t('Saved. Some apps may not open this film.'), 'bad', q.mute && q.said !== 'mute' ? t('Saved without sound. Update the app to get the sound.') : undefined); else if (how === 'keep') say(t('Saved to your phone'), 'good'); }
      else if (r === 'full') say(t('Your phone is full. Make some room and try again.')); else if (r === 'again') say(t('Your film is ready. Tap Share again.'), 'good'); else if (r === false) say(t('That did not work. Try again.'));
    } finally { busy = false; stop = null; if (video) { delete one.dataset.is; work.hidden = true; if (open1) { const fresh = A.list.find(x => x.id === s.id); about.hidden = false; told(fresh || s); drop.hidden = false; keep.hidden = !ctx.files?.canKeep; share.hidden = !ctx.files?.canShare; if (fresh && fresh !== s && open1 === s) view(fresh); } } }
  }
  async function erase(s = open1, now) { if (!now && !sure) { sure = 1; drop.classList.add('red'); return text(drop, t('Really delete?')); } await album().remove(s.id); ctx.tel.finish?.drop(s.id); ctx.tel.sync(); shut(); }
  return { el, /** o: { id } o çekimle açılır; keep: hemen tam kalitede telefona kaydedilir. */ async open(o) { await album()?.ready; const s = o?.id && album().list.find(q => q.id === o.id); if (s) { await view(s); if (o.keep && ctx.files?.canKeep && !el.hidden) send('keep'); } else if (!open1) paint(); }, close() { stop?.abort(); frame.replaceChildren(); open1 = null; free(); grid.replaceChildren(); ctx.tel?.finish?.rest(); }, esc() { if (!open1) return false; if (stop) { stop.abort(); return true; } shut(); return true; } };
}
