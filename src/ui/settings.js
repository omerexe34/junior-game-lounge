import { h, text } from './dom.js';
import { createChoices, ON, pct } from './secim.js';

const ASSIST = [['kolay', 'Kolay'], ['normal', 'Normal'], ['pro', 'Pro']], HELP = { kolay: 'Dengeyi, inişi bisiklet toparlar', normal: 'Küçük hataları affeder', pro: 'Yardım yok, hata düşürür' };
const QUALITY = [['auto', 'Otomatik'], ['low', 'Düşük'], ['mid', 'Orta'], ['high', 'Yüksek']], LEVEL = { low: 'düşük', mid: 'orta', high: 'yüksek' };
const DAY = [[8, 'Sabah'], [13, 'Öğle'], [19, 'Akşam'], [22, 'Gece']], part = t => (t > 5 && t < 11 ? 8 : t >= 11 && t < 17 ? 13 : t >= 17 && t < 20.5 ? 19 : 22); // sa: oyunda saat akar, basılı görünen düğme o ana göredir

/** Ayarlar: oyuncunun gerçekten değiştirdiği yedi şey tek ekranda, gerisi "Diğer"de (diger.js). */
export function createSettings(ctx) {
  const C = createChoices(ctx), { all } = C, help = h('span'), look = h('span'), boot = all().quality;
  const again = ctx.btn('btn.yellow', 'Yeniden başlat', () => { ctx.store.save(); location.reload(); }, { hidden: true }); // kalite ancak baştan açılınca bütünüyle değişir
  const quality = C.on(() => { const s = all(), l = LEVEL[s.autoLevel], changed = s.quality !== boot; again.hidden = !changed; text(look, changed ? 'Yeniden başlayınca değişir' : s.quality === 'auto' ? (l ? 'Telefonuna göre ' + l : 'Telefonuna göre') : 'Takılırsa düşür'); });
  const assist = C.on(() => text(help, HELP[all().assist] || '')), hand = [C.choice('buzz', 'Titreşim', ON, { after: () => ctx.buzz(25) }), C.choice('hand', 'Zıpla düğmesi', [['sol', 'Solda'], ['sag', 'Sağda']])];
  const el = ctx.page('settings', 'Ayarlar', h('div.ayar', null,
    h('div', null, C.slider('sound', 'Ses', [0, 1, 0.05], pct), C.slider('music', 'Müzik', [0, 1, 0.05], pct), hand),
    h('div.ustte', null, C.choice('assist', 'Yardım', ASSIST, { note: help, after: assist }), C.choice('quality', 'Görüntü', QUALITY, { note: look, after: quality }), C.choice('hour', 'Günün saati', DAY, { at: s => part(ctx.world?.env?.hour ?? s.hour) }))),
  [h('span.bosluk'), again, ctx.btn('btn', 'Diğer', () => ctx.open('more'))]);
  return { el, open() { for (const e of hand) e.hidden = !ctx.touch; C.sync(); } };
}
