import { h, text, tl } from './dom.js';
import { thumb } from './thumbs.js';

/**
 * Kumbara: sıradaki bisikletin resmi, kalan para ve dolan çubuk. Sonuç kartında ve molada aynıdır.
 * show(next, from): next missions.piggy; from önceki doluluk (0..1): verilirse çubuk orada bekler, fill(k) (0..1) onu yenisine yürütür.
 */
export function createPiggy() {
  const pic = h('span.kpic'), label = h('b'), bar = h('i'), el = h('div.kumbara', null, pic, h('div', null, label, h('span.kcubuk', null, bar))); let id = '', a = 0, b = 0;
  const api = {
    el, fill(k) { bar.style.transform = `scaleX(${(a + (b - a) * k).toFixed(4)})`; },
    show(n, from) {
      el.hidden = !n; if (!n) return; if (id !== n.bike) { id = n.bike; pic.replaceChildren(thumb(id)); }
      text(label, n.left > 0 ? `${n.name} için ${tl(n.left)} kaldı` : n.level ? `${n.name}, ${n.level}. seviyede` : `${n.name} artık senin olabilir`); el.classList.toggle('tamam', !(n.left > 0 || n.level)); b = n.k; a = Math.min(b, from ?? b); api.fill(from == null ? 1 : 0);
    },
  };
  return api;
}
