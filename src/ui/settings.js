import { SESLI } from '../audio/dost.js';
import { SESLENDIRME } from '../audio/sesler.js';
import { LANGS, guess, lang, t } from '../i18n/index.js';
import { h, text } from './dom.js';
import { DAY, partOf, skyText } from './gok.js';
import { ON, volume } from './secim.js';

const ASSIST = [['kolay', t('Easy|riding help')], ['normal', t('Normal|riding help')], ['pro', t('Pro|riding help')]], HELP = { kolay: t('The bike balances and lands for you'), normal: t('Small mistakes are forgiven'), pro: t('No help, mistakes throw you off') };
const QUALITY = [['auto', t('Auto')], ['low', t('Low')], ['mid', t('Medium')], ['high', t('High')]], LEVEL = Object.fromEntries(QUALITY);
const SKY = [['auto', t('Now and then|rain')], ['sunny', t('Never|rain')], ['rain', t('Always|rain')]];

/** Ayarlar ekranının (diger.js) üç sayfası: oyun, ses, görüntü. C: ekranın ortak satırları (secim.js); görüntünün altındaki kare hızı satırları diger.js'ten gelir. */
export function createBasics(ctx, C) {
  const { all } = C, help = h('span'), look = h('span'), boot = all().quality;
  const again = ctx.btn('btn.yellow', t('Restart'), () => ctx.act('renew', 'settings'), { hidden: true }); // kalite ancak baştan açılınca bütünüyle değişir
  const quality = C.on(() => { const s = all(), l = LEVEL[s.autoLevel], changed = s.quality !== boot; again.hidden = !changed; text(look, changed ? t('Changes after a restart') : s.quality !== 'auto' ? t('Lower it if the game stutters') : l ? t('Set for your phone: {level}', { level: l }) : t('Set for your phone')); });
  const assist = C.on(() => text(help, HELP[all().assist] || '')), graphics = C.choice('quality', t('Graphics'), QUALITY, { note: look, after: quality }); graphics.append(again);
  const tongue = C.row(t('Language') + (lang() === 'en' ? '' : ' / Language'), ctx.btn('btn', LANGS.find(l => l.code === lang()).name, () => ctx.open('lang'))); // yanlış dilde açılan oyunda da bulunsun: adı İngilizce de yazar
  // Saat akar, basılı görünen düğme o ana göredir. Odadayken gök odanındır: kendi saatinin yerinde odanınki durur, değiştirmek sahibine açıktır
  const hour = C.choice('hour', t('Time of day'), DAY, { at: s => partOf(ctx.world?.env?.hour ?? s.hour) }), sky = h('span'), change = ctx.btn('btn', t('Change'), () => ctx.open('sky')), shared = C.row(t('Sky of the room'), change, sky);
  C.on(() => { const s = ctx.net?.sky; hour.hidden = !!s; shared.hidden = !s; change.hidden = !s?.mine; text(sky, skyText(s)); });
  return {
    game: [C.choice('assist', t('Riding help'), ASSIST, { note: help, after: assist }), C.choice('rivals', t('Rivals'), ON, { at: s => s.rivals !== false, note: h('span', null, t('Five riders race you down')) }), C.choice('ghost', t('Your best ride as a ghost'), ON, { at: s => s.ghost ?? s.rivals === false }), C.choice('kirik', t('Bike breaks'), ON, { at: s => s.kirik !== false, note: h('span', null, t('In a hard crash, and always whole again')) }), hour, shared, C.choice('weather', t('Rain'), SKY, { note: h('span', null, t('Wet roads are slippery. Friends in a room share the weather')) }), C.choice('mud', t('Mud'), ON, { at: s => s.mud !== false }), tongue],
    sound: [C.slider('sound', t('Sound'), [0, 1, 0.05], volume), C.slider('music', t('Music'), [0, 1, 0.05], volume), C.slider('hub', t('Hub sound'), [0, 1.5, 0.05], volume), C.slider('voices', t('Voices'), [0, 1, 0.05], volume), ...(SESLENDIRME ? [C.slider('friend', t('Friend with the camera'), [0, 1, 0.05], volume), C.choice('dost', t('The friend talks'), [['acik', t('The whole ride')], ['ders', t('Lessons and races')], ['kapali', t('Off|setting')]]), C.choice('dostdil', t('Language of the friend'), [['', t('Same as the game')], ...SESLI.map(c => [c, LANGS.find(l => l.code === c).name])])] : []), ctx.touch && C.choice('buzz', t('Vibration'), ON, { after: () => ctx.buzz(25) })],
    graphics,
  };
}

/**
 * Dil listesi: her dil kendi adıyla. Seçilince kaydedilir, sayfa yeni dilde baştan kurulur ve oyuncu ayarlara döner (main.js renew).
 * Telefonun kendi dili seçilirse ayar boş kalır: telefonun dili değişince oyununki de değişir.
 */
export function createLanguages(ctx) {
  const pick = code => { if (code === lang()) return ctx.back(); ctx.store.setting('lang', code === guess() ? '' : code); ctx.act('renew', 'settings'); };
  return { el: ctx.page('diller', t('Language'), h('div.scroll', null, LANGS.map(l => ctx.btn('dil', l.name, () => pick(l.code), { lang: l.code, 'aria-pressed': l.code === lang() })))) };
}
