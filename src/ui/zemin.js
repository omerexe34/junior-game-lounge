import { pictureUrl } from '../core/crate.js';
import { h } from './dom.js';
import oda from '../../assets/oda.webp';

/** Çevrimiçi ekranların zemini: oyundan bir kare, üstüne hafif mürekkep (css/online.css .manzara). Sayfanın ilk çocuğu olur, resim ilk açılışta okunur. */
let url = '';
export function backdrop(el) {
  const img = h('img.manzara', { alt: '', draggable: 'false', 'aria-hidden': 'true' }); el.prepend(img); el.classList.add('zeminli');
  return () => { if (!img.src) img.src = url ||= pictureUrl(oda); };
}
