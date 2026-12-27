import { t, tn } from '../i18n/index.js';
import { SEAT_COLOR } from '../game/other-tags.js';
import { SEATS } from '../net/codec.js';
import { sentence } from '../net/words.js';
import { h, text } from './dom.js';
import { photo, setPhoto } from './foto.js';

/**
 * Yarış sorusu: biri yarış önerince herkesin ekranına, nerede olursa olsun (sürerken de menüde de) üstten asılan levha. Bir dokunuşla katılınır; katılan ve öneren, kimlerin geldiğini görür.
 * Arkadaş odasında soru yoktur: sayım sürerken altta kimin başlattığı ve vazgeçme düğmesi durur, ışıklar üstte kalır.
 * Soru üst ortada durur: iki başparmağın yeri boş kalır. Süresi sunucunundur, alttaki çubuk onu gösterir.
 */
export function createRaceSign(ctx) {
  const pic = photo(''), who = h('p'), name = h('h3'), seats = h('div.gelenler'), acts = h('div.ikili'), bar = h('i.sure'), el = h('div.davetlevha', { role: 'alertdialog', 'aria-label': t('Race together'), hidden: true }, pic, h('div', null, who, name, seats), acts, bar); let passed = 0, key = '', asked = false; // asked: bu yarış önce soruldu
  const say = m => () => ctx.net?.send({ t: m }), yes = ctx.btn('btn.yellow', t('Join'), say('race-in')), no = ctx.btn('btn', t('Not now'), () => { passed = ctx.net?.race?.until || 0; ctx.net?.send({ t: 'race-pass' }); draw(); }), start = ctx.btn('btn.yellow', t('Start now'), say('race-go')), quit = ctx.btn('btn', t('Cancel'), say('race-out')), out = ctx.btn('btn', t('Not me'), () => ctx.together.quit());
  function draw() {
    const r = ctx.net?.race, T = ctx.together, me = T?.mine(), mine = !!r && r.by === ctx.net.room?.seat; asked = r?.phase === 'open' || r?.phase === 'count' && asked;
    const count = r?.phase === 'count' && !asked && !mine && !!me && !me.out, open = !!T?.item && (count || r?.phase === 'open' && r.until !== passed && !ctx.net.riders.get(r.by)?.hidden); /* gizlenen sürücü soru da soramaz */ el.hidden = !open; el.classList.toggle('alt', count); if (!open) { key = ''; return; }
    const by = r.riders.find(q => q.s === r.by)?.name || ''; setPhoto(pic, r.id); text(name, t(T.item.name)); text(who, count ? t('{name} started a race', { name: by }) : mine ? t('Waiting for the others') : me ? t('You are in. {name} starts the race.', { name: by }) : t('{name} wants to race', { name: by }));
    seats.replaceChildren(...r.riders.map(q => h('b', { style: `background:${SEAT_COLOR[q.s % 16]}` }, q.name)));
    const now = count ? 'count' : mine ? (r.riders.length > 1 ? 'start' : 'wait') : me ? 'in' : 'ask'; name.hidden = now !== 'ask' && now !== 'count'; seats.hidden = !name.hidden; if (now !== key) { key = now; acts.replaceChildren(...{ count: [out], ask: [yes, no], in: [quit], wait: [quit], start: [start, quit] }[now]); if (now === 'ask') { ctx.sfx('open'); ctx.buzz(30); } }
    const left = Math.max(0, (count ? r.at : r.until) - ctx.net.clock.now()); bar.getAnimations?.().forEach(a => a.cancel()); bar.animate?.([{ transform: `scaleX(${left / 30e3})` }, { transform: 'scaleX(0)' }], { duration: left, fill: 'forwards' });
  }
  ctx.bus.on('net', e => {
    if (['race', 'room', 'riders'].includes(e.what)) draw(); if (e.what === 'no' && /^race/.test(e.to || '') && !(e.why === 'race_on' && ctx.together?.mine())) /* iki kişi aynı anda başlattı: ikisi de aynı yarıştadır */ ctx.toast({ text: sentence(e.why, e.more), kind: 'bad' });
    if (e.what === 'race' && !e.race && e.why === 'alone') ctx.toast({ text: t('No one joined') });
    if (e.what === 'race' && e.race?.phase === 'done' && e.was?.phase !== 'done' && !ctx.together?.mine()?.end) { const w = e.race.riders[0]; if (w?.end) ctx.toast({ text: t('{name} won', { name: w.name }) }); } // koşmayan ya da bitiremeyen de sonucu duyar
    if (e.what === 'race' && e.race?.phase === 'count' && e.was?.at !== e.race.at && ctx.net.room && !ctx.net.room.open && e.race.riders.length >= SEATS && !ctx.together?.mine()) ctx.toast({ text: t('Race on: {name}', { name: t(ctx.together?.item?.name || '') }), sub: t('It takes the {n} nearest riders', { n: SEATS }) }); // kalabalık odada dışarıda kalan nedenini duyar
    if ((e.what === 'in' || e.what === 'out') && ctx.net.riders.size > SEATS) return; // yüz kişilik odada her gelen gidene bildirim sürüşü bölerdi
    if (e.what === 'in') ctx.toast({ text: t('{name} is here', { name: e.rider.name }) }); if (e.what === 'out') ctx.toast({ text: t('{name} left', { name: e.rider.name }) }); if (e.what === 'rank' && e.rank <= 100) ctx.toast({ text: tn('Number {n} in the world|Number {n} in the world', e.rank) });
  });
  return { el, draw };
}
