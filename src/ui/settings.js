import { byId } from '../data/catalog.js';
import { packSave, readSave } from '../game/savecode.js';
import { h, icon, text, shower, tl } from './dom.js';
import { RIDER } from './icons.js';
import { createPads } from './pads.js';
import { padLayout } from './padlayout.js';
import { padOptions } from './touch.js';
import { SWIPES } from './fingers.js';
import { TRICKS } from '../game/tricks.js';

/** Zıplama basınca mı (kolay), yoksa kurup bırakınca mı? physics.js rules.pop ile aynı karar. */
const winds = s => s.controls === 'klasik' || s.assist !== 'kolay';
const KEYS = [
  ['Yerde', [['W ↑', 'Pedal'], ['S ↓', 'Fren'], ['A D ← →', 'Yön'], ['Boşluk', s => (winds(s) ? 'Basılı tut, bırak: zıpla' : 'Zıpla; havada tut: hareket')], ['Shift', 'Çömel, pompala'],
    ['Q', 'Ön tekeri kaldır'], ['F', 'Bisikletten in, bin'], ['E', 'Gir, al, konuş']]],
  ['Havada', [['W S', 'Öne, arkaya takla'], ['A D', 'Spin'], ['J', 'Tailwhip'], ['K', 'Barspin'], ['L', 'Superman'], ['U', 'Ellersiz'], ['I', 'Can-can'],
    ['O', 'Tabletop'], ['P', 'X-up'], ['N', 'Ayaksız']]],
  ['Gezerken', [['R', 'Kalk, geri dön'], ['T', 'İşaret koy'], ['G', 'İşarete dön'], ['C', 'Kamera'], ['M', 'Harita'], ['Tab', 'Görevler'], ['B', 'Zil'],
    ['Esc', 'Mola']]],
];
const TABS = [
  ['ride', 'Sürüş', 'bike'], ['ctl', 'Kontroller', 'hand'], ['view', 'Görüntü', 'screen'], ['audio', 'Ses', 'sound'], ['save', 'Kayıt', 'save'],
];
const ASSIST = [
  ['kolay', 'Kolay', 'Dengeyi, inişi ve hareketleri bisiklet toparlar.'],
  ['normal', 'Normal', 'Küçük hataları affeder, gerisi sende.'],
  ['pro', 'Pro', 'Yardım yok. Her hata düşürür.'],
];
const CONTROLS = [
  ['basit', 'Basit', 'Bisiklet kendi pedallar. Bir parmak döndürür, öbürü zıplatır.'],
  ['klasik', 'Klasik', 'Pedal da sende. Her işin ayrı düğmesi var.'],
];
const CAMS = [[0, 'Takip'], [1, 'Yakın'], [2, 'Geniş'], [3, 'Kask']], ON = [[true, 'Açık'], [false, 'Kapalı']];
const QUALITY = [['auto', 'Otomatik'], ['low', 'Düşük'], ['mid', 'Orta'], ['high', 'Yüksek']],
  FPS = [['auto', 'Otomatik'], ['30', '30'], ['60', '60'], ['max', 'En yüksek']];
const LEVEL = { low: 'düşük', mid: 'orta', high: 'yüksek' };
const pct = v => (v ? '%' + Math.round(v * 100) : 'Kapalı'), hour = v => `${Math.floor(v)}:${v % 1 ? '30' : '00'}`;

/** Önizlemede gösterilen işler: [ad, yazı, kip, basılı düğmeler, parmak]. L: padLayout sonucu. half: anlatılan yarı ('yon' çubuğunki, 'is' öbürü). */
function demos(s, L) {
  const tus = s.steerBy === 'tus', at = { stick: !tus, bx: L.stick.x, by: L.stick.y, kx: 0, ky: 0 }, j = L.sets.air.find(p => p.id === 'jump'), hop = 'basılı tut, bırak';
  const turn = ['Dön', tus ? 'Oka bas, o yana döner.' : (s.hand === 'sol' ? 'Sağ' : 'Sol') + ' yarıya dokun, parmağını yana kaydır.', 'ride', tus ? ['right'] : [], { ...at, kx: L.reach * 0.6, half: tus ? '' : 'yon' }];
  if (s.controls === 'klasik') return [turn, ['Yerde', `Pedal, fren ve zıpla ayrı. Zıpla: ${hop}.`, 'ride', ['pedal'], {}], ['Havada', 'Hareket düğmesine bas, inmeden bırak.', 'air', ['superman'], {}]];
  return [turn, ['Fren', tus ? 'İki oka birden bas.' : 'Aynı parmağı aşağı çek.', 'ride', tus ? ['left', 'right'] : [], { ...at, ky: L.reach * 0.75, slow: true, half: tus ? '' : 'yon' }],
    ['Zıpla', winds(s) ? `Öbür yarının her yeri: ${hop}.` : 'Öbür yarının her yeri: dokun, hemen zıplar.', 'ride', ['jump'], { half: 'is' }], ['Hareket', 'Havada basılı tut ya da bir yöne kaydır.', 'air', ['jump'], { half: 'is', ways: true, wx: j.x, wy: j.y, swipe: 'up' }]];
}

/** Ayarlar: Sürüş, Kontroller (canlı önizlemeli), Görüntü, Ses, Kayıt. Her seçim anında uygulanır ve saklanır. */
export function createSettings(ctx) {
  const all = () => ctx.store.data.settings, set = (k, v) => ctx.store.setting(k, v), sync = [];
  const line = (label, ctl, note, out) => h('div.set', null, h('div.lab', null, h('span', null, label, out), note && h('small', null, note)), ctl);

  function slider(k, label, [min, max, step], show, note) {
    const out = h('output'), inp = h('input', { type: 'range', min, max, step, 'aria-label': label });
    const paint = () => { const v = +inp.value; text(out, show(v)); inp.style.setProperty('--p', (v - min) / (max - min) * 100 + '%'); };
    inp.addEventListener('input', () => { set(k, +inp.value); paint(); }); inp.addEventListener('change', () => ctx.sfx('click'));
    // saat akar: kaydırıcı o anı gösterir
    sync.push(() => { inp.value = k === 'hour' ? Math.min(max, Math.max(min, Math.round((ctx.world?.env?.hour ?? all().hour) * 2) / 2)) : all()[k]; paint(); });
    return line(label, inp, note, out);
  }
  /** Seçenek takımı: seçili olan basılı görünür. */
  function group(k, label, list, sel, face, after) {
    const bs = list.map(o => ctx.btn(sel, face(o), () => { set(k, o[0]); paint(); after?.(); })),
      paint = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', (all()[k] ?? list[0][0]) === list[i][0])); // hiç seçilmemişse ilki geçerlidir
    sync.push(paint); return { role: h('div.' + sel + 's', { role: 'group', 'aria-label': label }, bs) };
  }
  const choice = (k, label, list, note, after) => line(label, group(k, label, list, 'seg', o => o[1], after).role, note);
  const picks = (k, label, list, after) => h('div.set.wide', null, h('div.lab', null, h('span', null, label)),
    group(k, label, list, 'pick', o => [h('b', null, o[1]), h('span', null, o[2])], after).role);

  // --- Kontroller: üstte gerçek düzenin küçüğü, her işi sırayla gösterir ---
  const pads = createPads(), rider = h('span.prider', { svg: `<svg viewBox="-2 -4 90 78" aria-hidden="true">${RIDER}</svg>` });
  const half = h('i.phalf'), scene = h('div.pscreen', null, half, rider, pads.el), phone = h('div.phone', { 'aria-hidden': 'true' }, scene);
  const when = h('b'), legend = h('span'), preview = h('div.preview', null, phone, h('p', null, when, legend)); let L = null, turn = 0, timer = 0;
  function drawPads() {
    const box = phone.clientWidth; if (!box) return;
    const s = all(), w = Math.max(innerWidth, innerHeight), hgt = Math.min(innerWidth, innerHeight), k = box / w;
    phone.style.height = Math.round(hgt * k) + 'px'; scene.style.cssText = `width:${w}px;height:${hgt}px;transform:scale(${k})`;
    scene.style.setProperty('--pa', s.padAlpha);
    L = padLayout({ w, h: hgt, ...padOptions(s) }); pads.place(L); view(turn);
  }
  function view(i) {
    if (!L) return; const D = demos(all(), L), [name, say, mode, on, finger] = D[turn = i % D.length]; pads.show(mode); text(when, name); text(legend, say);
    half.hidden = !finger.half; half.style.left = (finger.half === 'yon') === L.right ? '0' : '50%';
    pads.paint({ view: { stick: false, slow: false, ways: false, swipe: null, ...finger }, set: L.sets[mode], arrows: L.arrows, held: id => on.includes(id) });
  }
  const moves = h('dl.moves', null, Object.entries(SWIPES).map(([d, id]) =>
    h('div', null, h('dt', null, { up: 'Yukarı', left: 'Sola', right: 'Sağa', down: 'Aşağı' }[d]), h('dd', null, icon(id), TRICKS[id].name))));
  const movesBox = h('div.set.wide', null, h('div.lab', null, h('span', null, 'Havada kaydırınca')), moves);
  const tips = ctx.btn('btn', 'İpuçlarını yeniden göster', () => {
    ctx.hints?.reset(); ctx.toast({ text: 'İpuçları açıldı', sub: 'Sürerken göreceksin', kind: 'good' });
  });
  const touchPane = h('div.ctl', null, preview, h('div.opts.scroll', null,
    picks('controls', 'Düzen', CONTROLS, () => { movesBox.hidden = all().controls === 'klasik'; drawPads(); }),
    choice('steerBy', 'Yön', [['cubuk', 'Çubuk'], ['tus', 'Oklar']], null, drawPads),
    choice('hand', 'Zıpla düğmesi', [['sol', 'Solda'], ['sag', 'Sağda']], null, drawPads),
    slider('padScale', 'Düğme boyu', [0.75, 1.5, 0.05], pct),
    slider('padAlpha', 'Görünürlük', [0.25, 1, 0.05], pct),
    choice('buzz', 'Titreşim', ON, null, () => ctx.buzz(25)),
    movesBox, h('div.set', null, h('div.lab', null, h('span', null, 'İpuçları')), tips)));
  ctx.bus.on('setting', ({ key }) => { if (!el.hidden && !panes.ctl.hidden && (key === 'padScale' || key === 'padAlpha')) drawPads(); });
  function keyText(v) { const dd = h('dd', null, typeof v === 'string' ? v : ''); if (typeof v !== 'string') sync.push(() => text(dd, v(all()))); return dd; }
  const keyPane = h('div.keys', null, KEYS.map(([t, list]) => h('div', null, h('h3', null, t),
    h('dl', null, list.map(([k, v]) => h('div', null, h('dt', null, k.split(' ').map(x => h('kbd', null, x))), keyText(v)))))));

  // --- Görüntü: kalite ancak yeniden başlayınca bütünüyle değişir ---
  const boot = all().quality, restart = h('div.restart', { hidden: true },
    h('span', null, 'Yeni kalite oyun yeniden başlayınca tam uygulanır. İlerlemen kaydedilir.'),
    ctx.btn('btn.yellow', 'Yeniden başlat', () => { ctx.store.save(); location.reload(); }));
  const showRestart = shower(restart), qualityNote = h('small'), checkQuality = () => {
    showRestart(all().quality !== boot); const l = LEVEL[all().autoLevel];
    text(qualityNote, all().quality === 'auto' ? 'Telefonuna göre seçilir' + (l ? ': şu an ' + l : '') + '.' : 'Takılıyorsa bir düşüğünü seç.');
  };
  sync.push(checkQuality);
  // Oyunun bu telefonda nasıl aktığı: "kasıyor" diyen oyuncu buraya bakınca nedenini görür
  const flowVal = h('b.flow'), flowNote = h('small'), dec = v => v.toFixed(2).replace('.', ','), flowRow = h('div.set', null, h('div.lab', null, h('span', null, 'Son sürüşte ölçülen'), flowNote), flowVal);
  sync.push(() => {
    const f = ctx.act('flow'), r = f?.ride; flowRow.hidden = !f; if (!f) return; text(flowVal, r ? `Saniyede ${Math.round(r.fps)} kare` : 'Henüz ölçülmedi');
    text(flowNote, r ? `En uzun duraksama ${dec(r.worst)} sn. Netlik %${Math.round(f.sharp * 100)}, ayrıntı ${['az', 'orta', 'tam'][f.detail]}.${f.gpu ? ' ' + f.gpu.replace(/^ANGLE \((.*)\)$/, '$1').slice(0, 60) : ''}` : 'Biraz sür, sonra yine bak.');
  });
  const boxNote = h('small'), boxRow = choice('olcum', 'Akıcılık ölçümünü paylaş', ON, null, () => boxSync()), copyBox = ctx.btn('btn', 'Kopyala', () => {
    const ok = ctx.native?.copy?.(ctx.act('report') || ''); ctx.toast(ok ? { text: 'Ölçüm kopyalandı', sub: 'Sohbete yapıştır', kind: 'good' } : { text: 'Kopyalanamadı', kind: 'bad' });
  }); boxRow.querySelector('.lab').append(boxNote);
  const boxSync = () => {
    const f = ctx.act('flow'), app = ctx.native?.present; copyBox.hidden = !app || all().olcum === false; if (app && !copyBox.parentNode) boxRow.append(copyBox);
    text(boxNote, all().olcum === false ? 'Kapalı: hiçbir şey yazılmaz.' : app ? 'Kare süreleri, telefon modeli ve sürüş izi telefonunda kalır. Göndermek istersen kopyala.' : `Kare süreleri, telefon modeli ve sürüş izi yalnız senin açabildiğin sayfa deposuna yazılır.${f?.sent ? ' Yazıldı.' : f?.box ? '' : ' Bu sayfada depo yok, yazılmıyor.'}`);
  }; sync.push(boxSync);
  const quality = choice('quality', 'Kalite', QUALITY, null, checkQuality); quality.querySelector('.lab').append(qualityNote);

  // --- Kayıt ---
  // Taşıma: kayıt bir yazı olarak kopyalanır, öbür telefonda yapıştırılır
  const moveBox = h('div.set.wide'), area = h('textarea.kod', { rows: 3, spellcheck: false, autocomplete: 'off', autocapitalize: 'off', 'aria-label': 'Kayıt kodu' }); let moving = '';
  function moveStep(step = '', got = null) {
    moving = step; const put = (t, n, ...rest) => moveBox.replaceChildren(h('div.lab', null, h('span', null, t), h('small', null, n)), ...rest), no = (t = 'Vazgeç') => ctx.btn('btn', t, () => moveStep());
    if (step === 'kopya') { area.value = packSave(ctx.store.data); area.readOnly = true; put('Kaydın bu kod', 'Kutuya basılı tut, tümünü seç, kopyala. Sonra kendine mesajla yolla.', area, h('div.pair', null, no('Tamam'))); area.focus(); area.select(); }
    else if (step === 'yapistir') {
      area.value = ''; area.readOnly = false; put('Kodu buraya yapıştır', 'Kutuya basılı tut, Yapıştır de.', area, h('div.pair', null, ctx.btn('btn.yellow', 'Devam', () => {
        const s = readSave(area.value); if (s) moveStep('emin', s); else ctx.toast({ text: 'Kod eksik ya da bozuk', sub: 'Baştan kopyalayıp yeniden yapıştır', kind: 'bad' });
      }), no())); if (!ctx.touch) area.focus(); // telefonda klavye açılıp kutuyu örtmesin
    } else if (step === 'emin') {
      put('Bu kayıt yüklensin mi?', `${tl(got.money)}, seviye ${got.level}, ${got.owned.filter(id => byId[id].slot === 'bike').length} bisiklet. Buradaki kaydın yerine geçer.`, h('div.pair', null,
        ctx.btn('btn.red', 'Evet, yükle', () => { ctx.store.adopt(got); moveStep(); ctx.toast({ text: 'Kayıt yüklendi', sub: 'Kaldığın yerden sür', kind: 'good' }); }), no()));
    } else put('Başka telefona taşı', 'Kopyala, kendine mesajla yolla, öbür telefonda burada yapıştır.', h('div.pair', null, ctx.btn('btn', 'Kopyala', copySave), ctx.btn('btn', 'Yapıştır', pasteSave)));
  }
  /** Uygulamada kod panodan doğrudan okunur. Panoda kod yoksa ve tarayıcıda kutu açılır: oyuncu kendi yapıştırır. */
  function pasteSave() { const s = readSave(ctx.native?.paste?.() || ''); if (s) moveStep('emin', s); else moveStep('yapistir'); }
  async function copySave() {
    const code = packSave(ctx.store.data); let ok = true; if (!ctx.native?.copy?.(code)) try { await navigator.clipboard.writeText(code); } catch { moveStep('kopya'); try { ok = document.execCommand('copy'); } catch { ok = false; } } // pano kapalıysa kod ekranda durur, elle kopyalanır
    if (ok) ctx.toast({ text: 'Kayıt kopyalandı', sub: 'Şimdi kendine mesajla yolla', kind: 'good' });
  }
  const resetBox = h('div.set'); let sure = false;
  function resetStep(on, focus) {
    sure = on; const lab = (t, n) => h('div.lab', null, h('span', null, t), n && h('small', null, n));
    if (on) {
      resetBox.replaceChildren(lab('Emin misin?', 'Para, bisikletler ve rekorlar silinir. Geri dönüşü yok.'), h('div.pair', null,
        ctx.btn('btn.red', 'Evet, sil', () => { ctx.store.reset(); resetStep(false); ctx.toast({ text: 'Kayıt sıfırlandı', kind: 'info' }); }),
        ctx.btn('btn', 'Vazgeç', () => resetStep(false), { 'data-keep': true })));
    } else {
      resetBox.replaceChildren(lab('Kaydı sıfırla', 'Oyuna en baştan başlarsın. Ayarların kalır.'),
        h('div.pair', null, ctx.btn('btn.quiet', 'Sıfırla', () => resetStep(true, true))));
    }
    if (focus) resetBox.querySelector('[data-keep]')?.focus();
  }
  const version = h('span');

  const panes = {
    ride: h('div.pane.scroll', null, picks('assist', 'Yardım', ASSIST), choice('cam', 'Kamera', CAMS), choice('kmh', 'Hız göstergesi', [[false, 'Kapalı'], [true, 'Açık']]),
      slider('sens', 'Bakış hızı', [0.2, 3, 0.1], v => v.toFixed(1).replace('.', ',') + '×'),
      choice('invert', 'Dikey bakış', [[false, 'Düz'], [true, 'Ters']])),
    ctl: h('div.pane.bare'),
    view: h('div.pane.scroll', null, quality, restart, choice('fps', 'Kare hızı', FPS, '30 daha az ısıtır, pili uzun götürür.'), flowRow, boxRow,
      slider('hour', 'Günün saati', [5, 23, 0.5], hour)),
    audio: h('div.pane.scroll', null, slider('sound', 'Ses', [0, 1, 0.05], pct), slider('music', 'Müzik', [0, 1, 0.05], pct)),
    save: h('div.pane.scroll', null, !ctx.store.persistent && h('div.set', null, h('div.lab', null, h('span', null, 'Bu tarayıcı kaydını tutmuyor'), h('small', null, 'Sekme kapanınca silinir. Çıkmadan önce kaydını kopyala.'))), moveBox, resetBox, h('div.set', null, h('div.lab', null, h('span', null, 'Sürüm')), version)),
  };
  let tab = 'ride'; const tabs = TABS.map(([id, t, ic]) => ctx.btn('tab', [icon(ic), h('span', null, t)], () => show(id), { role: 'tab' }));
  function show(id) {
    tab = id;
    TABS.forEach(([k], i) => {
      panes[k].hidden = k !== id; tabs[i].setAttribute('aria-selected', k === id);
      if (k === id) tabs[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
    clearInterval(timer); if (id !== 'ctl' || !ctx.touch) return; turn = 0; drawPads(); timer = setInterval(() => view(turn + 1), 2200);
  }
  const el = ctx.frame('settings', 'Ayarlar', 'gear', h('div.fill', null, h('div.tabs.scroll', { role: 'tablist' }, tabs), Object.values(panes)));
  return {
    el, resize() { if (tab === 'ctl' && ctx.touch) drawPads(); },
    /** t: açılacak bölüm; 'keys' tuş listesi ya da dokunmatik düzendir. */
    open(t) {
      panes.ctl.replaceChildren(ctx.touch ? touchPane : keyPane); panes.ctl.classList.toggle('scroll', !ctx.touch);
      panes.ctl.classList.toggle('bare', ctx.touch);
      movesBox.hidden = all().controls === 'klasik'; sync.forEach(f => f()); resetStep(false); moveStep(); text(version, String(ctx.native?.version || 'geliştirme'));
      show(t === 'keys' ? 'ctl' : panes[t] ? t : 'ride');
    },
    close() { clearInterval(timer); },
    esc() { if (!sure && !moving) return false; resetStep(false); moveStep(); return true; },
  };
}
