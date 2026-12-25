import { byId } from '../data/catalog.js';
import { packSave, readSave } from '../game/savecode.js';
import { TRICKS } from '../game/tricks.js';
import { h, icon, text, tl } from './dom.js';
import { SWIPES } from './fingers.js';
import { RIDER } from './icons.js';
import { createPads } from './pads.js';
import { padLayout } from './padlayout.js';
import { createChoices, ON, pct, winds } from './secim.js';
import { padOptions } from './touch.js';

const KEYS = [
  ['Yerde', [['W ↑', 'Pedal'], ['S ↓', 'Fren'], ['A D ← →', 'Yön'], ['Boşluk', s => (winds(s) ? 'Basılı tut, bırakınca zıpla' : 'Zıpla, havada tutunca hareket')], ['Shift', 'Çömel, pompala'],
    ['Q', 'Ön tekeri kaldır'], ['F', 'Bisikletten in, bin'], ['E', 'Gir, al']]],
  ['Havada', [['W S', 'Öne, arkaya takla'], ['A D', 'Spin'], ['J', 'Tailwhip'], ['K', 'Barspin'], ['L', 'Superman'], ['U', 'Ellersiz'], ['I', 'Can-can'],
    ['O', 'Tabletop'], ['P', 'X-up'], ['N', 'Ayaksız']]],
  ['Gezerken', [['R', 'Kalk, yola dön'], ['T', 'İşaret koy'], ['G', 'İşarete dön'], ['C', 'Kamera'], ['M', 'Harita'], ['Tab', 'Görevler'], ['B', 'Zil'], ['Esc', 'Mola']]],
];
const PAGES = [['ctl', 'Kontroller'], ['cam', 'Kamera'], ['flow', 'Akıcılık'], ['save', 'Kayıt']];
const CONTROLS = [['basit', 'Basit'], ['klasik', 'Klasik']], KIND = { basit: 'Bisiklet kendi pedallar', klasik: 'Pedal da sende' };
const CAMS = [[0, 'Takip'], [1, 'Yakın'], [2, 'Geniş'], [3, 'Kask']], FPS = [['auto', 'Otomatik'], ['30', '30'], ['60', '60'], ['max', 'En yüksek']];

/** Önizlemede gösterilen işler: [ad, yazı, kip, basılı düğmeler, parmak]. L: padLayout sonucu. half: anlatılan yarı ('yon' çubuğunki, 'is' öbürü). */
function demos(s, L) {
  const tus = s.steerBy === 'tus', at = { stick: !tus, bx: L.stick.x, by: L.stick.y, kx: 0, ky: 0 }, j = L.sets.air.find(p => p.id === 'jump');
  const turn = ['Dön', tus ? 'Oka bas, o yana döner' : (s.hand === 'sol' ? 'Sağ' : 'Sol') + ' yarıya dokun, yana kaydır', 'ride', tus ? ['right'] : [], { ...at, kx: L.reach * 0.6, half: tus ? '' : 'yon' }];
  if (s.controls === 'klasik') return [turn, ['Yerde', 'Pedal, fren, zıpla ayrı düğme', 'ride', ['pedal'], {}], ['Havada', 'Hareketin düğmesine bas, inmeden bırak', 'air', ['superman'], {}]];
  return [turn, ['Fren', tus ? 'İki oka birden bas' : 'Aynı parmağı aşağı çek', 'ride', tus ? ['left', 'right'] : [], { ...at, ky: L.reach * 0.75, slow: true, half: tus ? '' : 'yon' }],
    ['Zıpla', winds(s) ? 'Öbür yarıya basılı tut, bırakınca zıplar' : 'Öbür yarıya dokun', 'ride', ['jump'], { half: 'is' }], ['Hareket', 'Havada basılı tut ya da kaydır', 'air', ['jump'], { half: 'is', ways: true, wx: j.x, wy: j.y, swipe: 'up' }]];
}

/** Diğer ayarlar: solda dört ad, sağda satırlar. Kontrollerin üstünde gerçek düzenin küçüğü durur, her işi sırayla gösterir. */
export function createMore(ctx) {
  const C = createChoices(ctx), { all, row } = C;

  // --- Kontroller ---
  const pads = createPads(), half = h('i.phalf'), scene = h('div.pscreen', null, half, h('span.prider', { svg: `<svg viewBox="-2 -4 90 78" aria-hidden="true">${RIDER}</svg>` }), pads.el), phone = h('div.phone', { 'aria-hidden': 'true' }, scene);
  const when = h('b'), legend = h('p'), preview = h('div.onizle', null, phone, when, legend); let L = null, turn = 0, timer = 0;
  function drawPads() {
    const box = phone.clientWidth; if (!box) return; const s = all(), w = Math.max(innerWidth, innerHeight), hgt = Math.min(innerWidth, innerHeight), k = box / w;
    phone.style.height = Math.round(hgt * k) + 'px'; scene.style.cssText = `width:${w}px;height:${hgt}px;transform:scale(${k});--pa:${s.padAlpha}`; L = padLayout({ w, h: hgt, ...padOptions(s) }); pads.place(L); view(turn);
  }
  function view(i) {
    if (!L) return; const D = demos(all(), L), [name, say, mode, on, finger] = D[turn = i % D.length]; pads.show(mode); text(when, name); text(legend, say); half.hidden = !finger.half; half.style.left = (finger.half === 'yon') === L.right ? '0' : '50%';
    pads.paint({ view: { stick: false, slow: false, ways: false, swipe: null, ...finger }, set: L.sets[mode], arrows: L.arrows, held: id => on.includes(id) });
  }
  const moves = row('Havada kaydırınca', h('div.yonler', null, Object.entries(SWIPES).map(([d, id]) => h('div', null, h('span', null, { up: 'Yukarı', left: 'Sola', right: 'Sağa', down: 'Aşağı' }[d]), icon(id), h('b', null, TRICKS[id].name)))));
  moves.classList.add('genis'); const kind = h('span'), mode = C.on(() => { text(kind, KIND[all().controls]); moves.hidden = all().controls === 'klasik'; });
  const touchPane = h('div.kontrol', null, preview, h('div.scroll', null,
    C.choice('controls', 'Düzen', CONTROLS, { note: kind, after: () => { mode(); drawPads(); } }), C.choice('steerBy', 'Yön', [['cubuk', 'Çubuk'], ['tus', 'Oklar']], { after: drawPads }),
    C.slider('padScale', 'Düğme boyu', [0.75, 1.5, 0.05], pct), C.slider('padAlpha', 'Görünürlük', [0.25, 1, 0.05], pct), moves,
    row('Dersler', ctx.btn('btn', 'Baştan göster', () => { ctx.hints?.reset(); ctx.toast({ text: 'Dersler sürerken baştan gelecek' }); }))));
  ctx.bus.on('setting', ({ key }) => { if (!el.hidden && page === 'ctl' && (key === 'padScale' || key === 'padAlpha')) drawPads(); });
  function keyText(v) { const dd = h('dd', null, typeof v === 'string' ? v : ''); if (typeof v !== 'string') C.on(() => text(dd, v(all()))); return dd; }
  const keyPane = h('div.tuslar.scroll', null, KEYS.map(([t, list]) => h('div', null, h('h3', null, t), h('dl', null, list.map(([k, v]) => h('div', null, h('dt', null, k.split(' ').map(x => h('kbd', null, x))), keyText(v)))))));

  // --- Akıcılık: "kasıyor" diyen oyuncu nedenini burada görür ---
  const speed = h('b'), detail = h('span'), dec = v => v.toFixed(2).replace('.', ','), flow = row('Son sürüş', speed, detail);
  C.on(() => {
    const f = ctx.act('flow'), r = f?.ride; flow.hidden = !f; if (!f) return; text(speed, r ? `Saniyede ${Math.round(r.fps)} kare` : 'Biraz sür, sonra bak');
    text(detail, r ? `En uzun takılma ${dec(r.worst)} sn, netlik %${Math.round(f.sharp * 100)}, ayrıntı ${['az', 'orta', 'tam'][f.detail]}${f.gpu ? ', ' + f.gpu.replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 60) : ''}` : '');
  });
  const boxNote = h('span'), copy = ctx.btn('btn', 'Kopyala', () => { const ok = ctx.native?.copy?.(ctx.act('report') || ''); ctx.toast(ok ? { text: 'Takılma kaydı kopyalandı', sub: 'Mesaja yapıştır' } : { text: 'Kopyalanamadı', kind: 'bad' }); });
  const box = C.on(() => {
    const f = ctx.act('flow'), app = ctx.native?.present, off = all().olcum === false; copy.hidden = !app || off;
    text(boxNote, off ? 'Hiçbir şey yazılmıyor' : app ? 'Kare süresi, telefon modeli, sürüş izi. Telefonunda kalır, istersen kopyalayıp yollarsın' : f?.sent || f?.box ? 'Kare süresi, telefon modeli, sürüş izi. Yalnız senin açabildiğin depoya yazılır' : 'Bu sayfada yazılacak yer yok');
  });
  const share = C.choice('olcum', 'Takılma kaydı', ON, { note: boxNote, after: box }); share.append(copy);

  // --- Kayıt: başka telefona bir yazı olarak taşınır ---
  const moving = h('div.sat'), wiping = h('div.sat'), area = h('textarea.kod', { rows: 3, spellcheck: false, autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'Kayıt kodu' }); let step = '', sure = false;
  const put = (el, name, note, ...ctl) => { el.classList.toggle('genis', ctl.length > 1); el.replaceChildren(h('div.sad', null, h('b', null, name), h('span', null, note)), ...ctl.slice(0, -1), h('div.ikili', null, ctl[ctl.length - 1])); };
  function move(to = '', got = null) {
    step = to; const no = (t = 'Vazgeç') => ctx.btn('btn', t, () => move());
    if (to === 'kopya') { area.value = packSave(ctx.store.data); area.readOnly = true; put(moving, 'Kaydın bu kod', 'Basılı tut, tümünü seç, kopyala. Sonra kendine mesajla yolla', area, [no('Tamam')]); area.focus(); area.select(); }
    else if (to === 'yapistir') {
      area.value = ''; area.readOnly = false; put(moving, 'Kodu buraya yapıştır', 'Kutuya basılı tut, Yapıştır de', area, [ctx.btn('btn.yellow', 'Devam', () => { const s = readSave(area.value); if (s) move('emin', s); else ctx.toast({ text: 'Kod eksik ya da bozuk', sub: 'Baştan kopyalayıp yeniden yapıştır', kind: 'bad' }); }), no()]);
      if (!ctx.touch) area.focus(); // telefonda klavye açılıp kutuyu örtmesin
    } else if (to === 'emin') put(moving, 'Bu kayıt yüklensin mi?', `${tl(got.money)}, seviye ${got.level}, ${got.owned.filter(id => byId[id].slot === 'bike').length} bisiklet. Buradaki kaydın silinir`, [ctx.btn('btn.red', 'Yükle', () => { ctx.store.adopt(got); move(); ctx.toast({ text: 'Kayıt yüklendi' }); }), no()]);
    else put(moving, 'Başka telefona taşı', 'Kopyala, kendine mesajla yolla, öbür telefonda buraya yapıştır', [ctx.btn('btn', 'Kopyala', copySave), ctx.btn('btn', 'Yapıştır', pasteSave)]);
  }
  /** Uygulamada kod panodan doğrudan okunur. Panoda kod yoksa ve tarayıcıda kutu açılır: oyuncu kendi yapıştırır. */
  function pasteSave() { const s = readSave(ctx.native?.paste?.() || ''); if (s) move('emin', s); else move('yapistir'); }
  async function copySave() {
    const code = packSave(ctx.store.data); let ok = true; if (!ctx.native?.copy?.(code)) try { await navigator.clipboard.writeText(code); } catch { move('kopya'); try { ok = document.execCommand('copy'); } catch { ok = false; } } // pano kapalıysa kod ekranda durur, elle kopyalanır
    if (ok) ctx.toast({ text: 'Kayıt kopyalandı', sub: 'Şimdi kendine mesajla yolla' });
  }
  function wipe(on = false) {
    sure = on; if (on) { put(wiping, 'Emin misin?', 'Para, bisikletler ve rekorlar silinir', [ctx.btn('btn.red', 'Sil', () => { ctx.store.reset(); wipe(); ctx.toast({ text: 'Kayıt silindi' }); }), ctx.btn('btn', 'Vazgeç', () => wipe())]); wiping.querySelector('.btn:last-child').focus(); }
    else put(wiping, 'Kaydı sil', 'Oyuna baştan başlarsın, ayarların kalır', [ctx.btn('btn', 'Sil', () => wipe(true))]);
  }
  const version = h('b');

  const panes = {
    ctl: h('div'), cam: h('div.scroll', null, C.choice('cam', 'Kamera', CAMS), C.slider('sens', 'Bakış hızı', [0.2, 3, 0.1], v => v.toFixed(1).replace('.', ',') + '×'), C.choice('invert', 'Dikey bakış', [[false, 'Düz'], [true, 'Ters']]), C.choice('kmh', 'Hız göstergesi', [[true, 'Açık'], [false, 'Kapalı']], { at: s => !!s.kmh })),
    flow: h('div.scroll', null, C.choice('fps', 'Kare hızı', FPS, { note: h('span', null, '30 kare telefonu az ısıtır') }), flow, share),
    save: h('div.scroll', null, !ctx.store.persistent && row('Bu tarayıcı kaydını tutmuyor', null, h('span', null, 'Sekme kapanınca silinir, çıkmadan kopyala')), moving, wiping, row('Sürüm', version)),
  };
  let page = 'ctl'; const names = PAGES.map(([id, t]) => ctx.btn('gad', h('b', null, t), () => show(id), { role: 'tab' }));
  function show(id) {
    page = id; PAGES.forEach(([k], i) => { panes[k].hidden = k !== id; names[i].setAttribute('aria-selected', k === id); });
    clearInterval(timer); if (id !== 'ctl' || !ctx.touch) return; turn = 0; drawPads(); timer = setInterval(() => view(turn + 1), 2200);
  }
  const el = ctx.page('diger', 'Diğer', h('div.ggovde', null, h('div.gsol', { role: 'tablist' }, names), h('div.gliste', null, Object.values(panes))));
  return {
    el, resize() { if (page === 'ctl' && ctx.touch) drawPads(); },
    /** id: açılacak bölüm (PAGES). */
    open(id) { panes.ctl.replaceChildren(ctx.touch ? touchPane : keyPane); C.sync(); wipe(); move(); text(version, String(ctx.native?.version || 'geliştirme')); show(panes[id] ? id : page); },
    close() { clearInterval(timer); },
    esc() { if (!sure && !step) return false; wipe(); move(); return true; },
  };
}
