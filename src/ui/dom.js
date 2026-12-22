import { iconSVG } from './icons.js';

/** Küçük DOM kurucu: h('button.btn.yellow', { onclick, 'aria-label': '' }, ...çocuklar). Metinler her zaman metin düğümüdür. */
export function h(sel, props, ...kids) {
  const [tag, ...cls] = sel.split('.'), el = document.createElement(tag || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const k in props || {}) {
    const v = props[k]; if (k.startsWith('aria-') && typeof v === 'boolean') { el.setAttribute(k, v); continue; } if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'svg') el.innerHTML = v; // yalnız kendi ürettiğimiz çizimler
    else if (k === 'style') el.style.cssText = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids); return el;
}
export function add(el, kids) { for (const k of kids.flat(3)) if (k != null && k !== false) el.append(k); return el; }
export function icon(name) { const t = document.createElement('template'); t.innerHTML = iconSVG(name); return t.content.firstChild; }
/** Yalnız değişince DOM'a dokunur: kare başına çağrılabilir. */
export function text(el, s) { if (el._t !== s) { el._t = s; el.textContent = s; } }
export function cls(el, name, on) { on = !!on; const k = '_c_' + name; if (el[k] !== on) { el[k] = on; el.classList.toggle(name, on); } }
/** Sınıfı söküp takarak CSS animasyonunu baştan oynatır. */
export function replay(el, name) { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); }

const nf = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
export const num = n => nf.format(Math.round(n || 0));
export const tl = n => num(n) + ' ₺';
export const upper = s => String(s).toLocaleUpperCase('tr-TR');
export const dist = m => m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m) + ' m';
export function clock(t) {
  if (t == null || !isFinite(t)) return '--';
  t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60;
  return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1).replace('.', ',');
}
export const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Öbür parmak kumandadayken tarayıcı 'click' üretmez: düğmeyi parmak kalkınca kendimiz tıklatırız. */
export function quickTap(b) {
  b.addEventListener('touchend', e => {
    const t = e.changedTouches[0], r = b.getBoundingClientRect(); if (e.cancelable) e.preventDefault(); // tarayıcının geciken tıklaması gelmesin
    if (!b.disabled && t && t.clientX > r.left - 12 && t.clientX < r.right + 12 && t.clientY > r.top - 12 && t.clientY < r.bottom + 12) b.click();
  }, { passive: false }); return b;
}
