import { iconSVG } from './icons.js';

// Chrome 85'te yok; Android kabuğu o sürüme kadar açılıyor
const E = globalThis.Element?.prototype;
if (E && !E.replaceChildren) E.replaceChildren = function (...kids) { this.textContent = ''; this.append(...kids); };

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
/** Yalnız değişince DOM'a dokunur. */
export function text(el, s) { if (el._t !== s) { el._t = s; el.textContent = s; } }
export function cls(el, name, on) { on = !!on; if (el.classList.contains(name) !== on) el.classList.toggle(name, on); }

/*
 * Kare başına çağrılan yazıcılar: son değeri kendileri tutar; değer değişmedikçe DOM'a dokunmaz, nesne ya da yazı üretmez.
 */
/** writer(el, biçim)(değer): metin düğümünü yerinde günceller. */
export function writer(el, fmt = String) {
  const node = document.createTextNode(''); el.append(node); let was;
  return v => { if (v !== was) { was = v; node.data = v == null ? '' : fmt(v); } };
}
/** toggler(el, sınıf)(açık) */
export function toggler(el, name) {
  let was = el.classList.contains(name);
  return on => { on = !!on; if (on !== was) { was = on; el.classList.toggle(name, on); } };
}
/** shower(el)(görünsün) */
export function shower(el) {
  let was = !el.hidden;
  return on => { on = !!on; if (on !== was) { was = on; el.hidden = !on; } };
}
/** styler(el, özellik, biçim)(değer) */
export function styler(el, prop, fmt = String) {
  let was;
  return v => { if (v !== was) { was = v; el.style[prop] = fmt(v); } };
}
/** mover(el)(x, y): tam piksel değişmedikçe yazmaz. */
export function mover(el) {
  let x0, y0;
  return (x, y) => { x = Math.round(x); y = Math.round(y); if (x !== x0 || y !== y0) { x0 = x; y0 = y; el.style.transform = `translate(${x}px,${y}px)`; } };
}
/** Sınıfı söküp takarak CSS animasyonunu baştan oynatır. */
export function replay(el, name) { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); }

/** 12480 -> "12.480". Intl kullanmaz: para sayarken her karede çağrılabilir. */
export function num(n) {
  let v = Math.abs(Math.round(n || 0)), s = ''; const minus = n < 0 && v > 0;
  while (v >= 1000) { const r = v % 1000; s = '.' + (r < 10 ? '00' : r < 100 ? '0' : '') + r + s; v = Math.floor(v / 1000); }
  return (minus ? '-' : '') + v + s;
}
export const tl = n => num(n) + ' ₺';
export const upper = s => String(s).toLocaleUpperCase('tr-TR');
export const dist = m => m >= 1000 ? (m / 1000).toFixed(1).replace('.', ',') + ' km' : Math.round(m) + ' m';
export function clock(t) {
  if (t == null || !isFinite(t)) return '--';
  t = Math.round(Math.max(0, t) * 10) / 10; const m = Math.floor(t / 60), s = t - m * 60; // önce yuvarlanır: 59,97 sn '1:00,0' yazılır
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
