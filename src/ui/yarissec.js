import { t } from '../i18n/index.js';
import { SEATS } from '../net/codec.js';
import { h, text } from './dom.js';
import { photo } from './foto.js';

/** Birlikte yarış: hattı fotoğrafından seç. Arkadaş odasında seçilen hat herkes için hemen başlar, açık odada sorulur (ui/davet.js); seçen de sürüşe döner. */
export function createRacePick(ctx) {
  const row = h('div.hsec.scroll'), el = ctx.page('yarissec', t('Race together'), row);
  function open() {
    const M = ctx.missions, last = ctx.together?.race?.id, L = [...(M?.lines || [])].sort((a, b) => (a.id === last) - (b.id === last)); // az önceki sona kalır
    row.replaceChildren(...L.map(l => ctx.btn('hkart', [photo(l.id), h('b', null, t(l.name)), h('span', null, t('{m} m down', { m: l.drop }))], () => { if (ctx.together?.propose(l.id)) ctx.ride(); else ctx.toast({ text: t('No connection to the server'), kind: 'bad' }); })));
  }
  return { el, open };
}

/** Yarış düğmesi (oda sayfası, mola): arkadaş odasında tek dokunuşla son yarışılan ya da sıradaki hat herkes için başlar, açık odada önce hat seçilir. big: ekranın asıl işi (.ok); hattın adı o zaman düğmenin üstündeki şerittedir. Yarış 16 kişiliktir: arkadaş odası daha kalabalıksa düğme bunu söyler. */
export function createRaceButton(ctx, attrs, big) {
  const word = h(big ? 'b' : 'span'), sub = h('small'), friends = () => !ctx.net?.room?.open, btn = ctx.btn(big ? 'ok' : 'btn.yellow.katli', [word, sub], () => { const T = ctx.together; if (!friends()) ctx.open('racepick'); else if (T?.propose(T.next?.id)) ctx.ride(); else ctx.toast({ text: t('No connection to the server'), kind: 'bad' }); }, attrs);
  return { btn, draw() { const f = friends(); text(word, f ? t('Start race') : t('Race together')); const name = big ? '' : t(ctx.together?.next?.name || ''), many = f && ctx.net?.count > SEATS; text(sub, !f ? '' : !many ? name : name ? t('{name}, the {n} nearest', { name, n: SEATS }) : t('It takes the {n} nearest riders', { n: SEATS })); } };
}
