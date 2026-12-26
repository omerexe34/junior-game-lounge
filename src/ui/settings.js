import { LANGS, guess, lang, t } from '../i18n/index.js';
import { h, text } from './dom.js';
import { createChoices, ON, volume } from './secim.js';

const ASSIST = [['kolay', t('Easy|riding help')], ['normal', t('Normal|riding help')], ['pro', t('Pro|riding help')]], HELP = { kolay: t('The bike balances and lands for you'), normal: t('Small mistakes are forgiven'), pro: t('No help, mistakes throw you off') };
const QUALITY = [['auto', t('Auto')], ['low', t('Low')], ['mid', t('Medium')], ['high', t('High')]], LEVEL = Object.fromEntries(QUALITY);
const DAY = [[8, t('Morning')], [13, t('Noon')], [19, t('Evening')], [22, t('Night')]], part = q => (q > 5 && q < 11 ? 8 : q >= 11 && q < 17 ? 13 : q >= 17 && q < 20.5 ? 19 : 22); // sa: oyunda saat akar, basılı görünen düğme o ana göredir

/** Ayarlar: oyuncunun gerçekten değiştirdiği sekiz şey tek ekranda, gerisi "Diğer"de (diger.js). */
export function createSettings(ctx) {
  const C = createChoices(ctx), { all } = C, help = h('span'), look = h('span'), boot = all().quality;
  const again = ctx.btn('btn.yellow', t('Restart'), () => ctx.act('renew', 'settings'), { hidden: true }); // kalite ancak baştan açılınca bütünüyle değişir
  const quality = C.on(() => { const s = all(), l = LEVEL[s.autoLevel], changed = s.quality !== boot; again.hidden = !changed; text(look, changed ? t('Changes after a restart') : s.quality !== 'auto' ? t('Lower it if the game stutters') : l ? t('Set for your phone: {level}', { level: l }) : t('Set for your phone')); });
  const assist = C.on(() => text(help, HELP[all().assist] || '')), hand = [C.choice('buzz', t('Vibration'), ON, { after: () => ctx.buzz(25) }), C.choice('hand', t('Hop button'), [['sol', t('Left|side')], ['sag', t('Right|side')]])];
  const tongue = C.row(t('Language') + (lang() === 'en' ? '' : ' / Language'), ctx.btn('btn', LANGS.find(l => l.code === lang()).name, () => ctx.open('lang'))); // yanlış dilde açılan oyunda da bulunsun: adı İngilizce de yazar
  const el = ctx.page('settings', t('Settings'), h('div.ayar', null,
    h('div', null, C.slider('sound', t('Sound'), [0, 1, 0.05], volume), C.slider('music', t('Music'), [0, 1, 0.05], volume), C.slider('hub', t('Hub sound'), [0, 1.5, 0.05], volume), C.slider('voices', t('Voices'), [0, 1, 0.05], volume), C.slider('friend', t('Friend with the camera'), [0, 1, 0.05], volume), hand),
    h('div.ustte', null, C.choice('assist', t('Riding help'), ASSIST, { note: help, after: assist }), C.choice('quality', t('Graphics'), QUALITY, { note: look, after: quality }), C.choice('hour', t('Time of day'), DAY, { at: s => part(ctx.world?.env?.hour ?? s.hour) }), tongue)),
  [h('span.bosluk'), again, ctx.btn('btn', t('More'), () => ctx.open('more'))]);
  return { el, open() { for (const e of hand) e.hidden = !ctx.touch; C.sync(); } };
}

/**
 * Dil listesi: her dil kendi adıyla. Seçilince kaydedilir, sayfa yeni dilde baştan kurulur ve oyuncu ayarlara döner (main.js renew).
 * Telefonun kendi dili seçilirse ayar boş kalır: telefonun dili değişince oyununki de değişir.
 */
export function createLanguages(ctx) {
  const pick = code => { if (code === lang()) return ctx.back(); ctx.store.setting('lang', code === guess() ? '' : code); ctx.act('renew', 'settings'); };
  return { el: ctx.page('diller', t('Language'), h('div.scroll', null, LANGS.map(l => ctx.btn('dil', l.name, () => pick(l.code), { lang: l.code, 'aria-pressed': l.code === lang() })))) };
}
