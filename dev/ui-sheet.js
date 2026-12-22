// Simge ve kart resimlerinin toplu görünümü.
import { iconSVG, ICON_NAMES, RIDER } from '../src/ui/icons.js';
import { thumb } from '../src/ui/thumbs.js';
import { ITEMS } from '../src/data/catalog.js';
export default async function ({ view }) {
  document.querySelector('canvas').style.display = 'none';
  const d = document.createElement('div'); document.body.append(d);
  d.innerHTML = '<style>.ic{width:44px;height:44px;fill:none;stroke:currentColor;stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}.ic .f{fill:currentColor;stroke:none}</style>' + (view === 0
    ? `<div style="background:#1747a6;color:#fff;height:600px;display:flex;flex-wrap:wrap;gap:6px;align-content:flex-start;padding:8px">${ICON_NAMES.map(n => `<div style="text-align:center;font:9px sans-serif;width:62px">${iconSVG(n)}<br>${n}</div>`).join('')}<svg viewBox="-4 -6 94 82" width="240">${RIDER}</svg></div>`
    : '<style>.thumb>*{width:100%}</style><div id="kartlar" style="background:#fbf7ee;height:600px;display:grid;grid-template-columns:repeat(13,1fr);gap:4px;padding:4px"></div>');
  if (view) document.getElementById('kartlar').append(...ITEMS.map(i => thumb(i.id)));
}
