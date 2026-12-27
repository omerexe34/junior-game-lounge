import { pct, t } from '../i18n/index.js';
import { h, text } from './dom.js';

export const volume = v => (v ? pct(v) : t('Off|setting')), ON = [[true, t('On|setting')], [false, t('Off|setting')]];
/** Zıplama basınca mı (kolay), yoksa kurup bırakınca mı? physics.js rules.pop ile aynı karar. */
export const winds = s => s.controls === 'klasik' || s.assist !== 'kolay';

/** Ayar satırları: her seçim anında uygulanır ve saklanır. sync(): ekran açılınca bütün satırlar kayıttaki değeri gösterir. */
export function createChoices(ctx) {
  const all = () => ctx.store.data.settings, set = (k, v) => ctx.store.setting(k, v), list = [];
  const row = (name, ctl, note) => h('div.sat', null, h('div.sad', null, h('b', null, name), note), ctl);
  return {
    all, row, on: f => { list.push(f); return f; }, sync() { for (const f of list) f(); },
    slider(k, name, [min, max, step], show) {
      const out = h('span'), inp = h('input', { type: 'range', min, max, step, 'aria-label': name }), paint = () => { const v = +inp.value; text(out, show(v)); inp.style.setProperty('--p', (v - min) / (max - min) * 100 + '%'); };
      inp.addEventListener('input', () => { set(k, +inp.value); paint(); }); inp.addEventListener('change', () => ctx.sfx('click')); list.push(() => { inp.value = all()[k]; paint(); }); return row(name, inp, out);
    },
    /** options: [değer, yazı]; at(ayarlar): basılı görünecek değer (yoksa ayarın kendisi, hiç seçilmemişse ilki). after: seçince. note: adın yanındaki küçük söz (düğüm). can(değer): seçilebilir mi (yoksa soluk durur). */
    choice(k, name, options, { note, after, can = null, at = s => s[k] ?? options[0][0] } = {}) {
      const bs = options.map(([v, label]) => ctx.btn('seg', label, () => { set(k, v); paint(); after?.(); })), paint = () => bs.forEach((b, i) => { b.setAttribute('aria-pressed', at(all()) === options[i][0]); if (can) b.disabled = !can(options[i][0]); });
      list.push(paint); return row(name, h('div.segs', { role: 'group', 'aria-label': name }, bs), note);
    },
  };
}
