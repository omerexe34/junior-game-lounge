import { byId } from '../data/catalog.js';

/** Dükkân kartı resimleri: katalogdaki renk, biçim ve geometriden çizilen küçük SVG'ler (96x72). */
const INK = '#14202b', RUB = '#23262a';
const path = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ring = (x, y, r, c, w) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
const dot = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const EDGE = `stroke="${INK}" stroke-opacity=".32" stroke-width="1.2" stroke-linejoin="round"`;

/** Yandan bisiklet; gerçek dingil mesafesi, kafa açısı ve süspansiyon yolu kullanılır. Sağa bakar. */
function bike({ geo: G, colors: C }) {
  const k = 45, y = 53, xr = 48 - G.wheelbase * k / 2, xf = 48 + G.wheelbase * k / 2, r = G.wheelR * k, a = G.hta * Math.PI / 180;
  const at = d => [xf - Math.cos(a) * d * k - 1.5, y - Math.sin(a) * d * k], [cx, cy] = at(G.travelF > 0.15 ? 0.58 : 0.5), [hx, hy] = at(G.travelF > 0.15 ? 0.7 : 0.62), [tx, ty] = at(0.76);
  const bx = xr + 21, by = y - 1, sx = bx - 7, sy = by - (0.2 + G.seat * 0.42) * k, S = `${sx} ${sy}`, B = `${bx} ${by}`;
  let o = '';
  for (const x of [xr, xf]) o += ring(x, y, r - 1.6, RUB, 4) + ring(x, y, r - 4.4, '#8d9399', 1.1) + ring(x, y, 3.6, '#8d9399', 1.4) + dot(x, y, 1.8, INK);
  o += line(`M${xf} ${y}L${cx} ${cy}`, C.fork, G.fork === 'dual' ? 4.4 : 3.4);
  if (G.fork === 'dual') o += line(`M${cx - 3.5} ${cy + 1}l6.5 1.5M${hx - 3.5} ${hy}l6 1.3`, C.fork, 2.4);
  if (G.shock) o += line(`M${xr} ${y}L${bx + 1} ${by - 4}M${xr} ${y}L${bx - 4} ${by - 14}L${bx + 1} ${by - 4}`, C.accent, 2.6) + line(`M${bx - 4} ${by - 14}L${bx + 10} ${by - 17}`, '#d8b04a', 3.6);
  else o += line(`M${xr} ${y}L${B}M${xr} ${y}L${S}`, C.frame, 2.8);
  o += line(`M${B}L${cx} ${cy - 1}L${hx} ${hy}L${S}Z`, C.frame, G.shock ? 5 : 4) + line(`M${bx + 7} ${by - 6}L${cx - 6} ${cy + 4}`, C.accent, 1.7);
  o += line(`M${S}L${sx - 2} ${sy - 5}`, INK, 2.2) + line(`M${sx - 8} ${sy - 6}L${sx + 5} ${sy - 5.5}`, INK, 3.4);
  o += line(`M${hx} ${hy}L${tx} ${ty}L${tx + 5} ${ty - 1}M${tx + 5} ${ty - 1}L${tx} ${ty - 4}`, INK, 2.6);
  return o + ring(bx, by, 4.2, INK, 2) + line(`M${bx - 5} ${by + 5}l10-10`, INK, 2);
}

function helmet({ style, hat, motif, colors: [a, b], carbon }) {
  if (hat === 'cap') return path('M18 46C16 24 29 13 46 13s29 11 28 33z', a, EDGE) + path('M44 46c14-6 34-4 46 5-1 4-3 5-6 5-12-5-26-6-42-3z', b, EDGE) + line('M46 13v32M31 18c-3 8-4 18-4 27M61 18c3 8 4 18 4 26', INK + '2e', 1.8) + dot(46, 13, 2.6, b);
  if (style === 'none') return path('M22 46C20 24 32 12 48 12s28 12 26 34z', a, EDGE) + path('M19 43c18-5 40-5 58 0v11c-18-5-40-5-58 0z', b, EDGE) + line('M34 17l-3 23M48 13v26M62 17l3 23', INK + '2e', 2);
  if (style === 'half') return path('M18 47C16 25 30 13 49 13c18 0 30 12 30 30l-2 5c-18-3-40-3-59-1z', a, EDGE) + path('M76 41l13 5-1 4-14-3z', b, EDGE) + path('M30 26l10-7-3 13-9 3zM46 18h9l-2 13h-9zM60 20l9 7 1 8-10-3z', b) + line('M26 48l8 15 8-14', INK, 2.2);
  const v = 'M14 40C12 20 27 8 47 8c20 0 32 12 33 28l-26-4-6 13 8 6 25-3-3 12-28 7c-13 1-22-3-25-9z';
  const art = { dalga: line('M15 33c7-8 12 4 19-3s10-7 16-3M15 40c6-6 11 3 17-2', b, 3.4), simsek: path('M22 14l14-3-7 11 9-1-20 21 6-15-8 2z', b), yaris: path('M27 12l6-3 1 24-6 6zM37 9h5l-1 22-5 3z', b) }[motif] || '';
  return path(v, a, EDGE) + art + (carbon ? line('M18 34l14-20M20 46l26-36M26 56l12-17M38 62l8-11', '#5b626b', 1) : '') + path('M54 32l26 4c1 4 1 8 0 12l-24 3-8-6z', INK)
    + path('M40 12c14-6 36-3 50 9l-3 5c-15-7-30-8-46-4z', b, EDGE) + path('M16 42c10 2 18 7 23 20l-6 2c-8-1-13-4-15-9z', b) + line('M62 56l12-3M61 61l11-3', b, 2.2) + path('M22 26l12-7-2 7-11 5z', INK);
}
function goggles(i) {
  if (i.style === 'none') return none(line('M16 30h64v12c0 9-8 12-15 12-9 0-10-9-17-9s-8 9-17 9c-7 0-15-3-15-12z', '#8b9199', 3));
  return line('M4 34h14M78 34h14', i.frame, 9) + path('M14 24c20-5 48-5 68 0v18c0 11-8 14-16 14-10 0-11-8-18-8s-8 8-18 8c-8 0-16-3-16-14z', i.frame, EDGE)
    + path('M20 29c18-4 38-4 56 0v13c0 7-5 9-10 9-9 0-10-8-18-8s-9 8-18 8c-5 0-10-2-10-9z', i.lens) + path('M26 31l12-2-9 17-5-3z', '#fff', 'opacity=".55"');
}
const none = shape => `<g stroke-dasharray="4 4">${shape}</g>` + line('M22 62L74 10', '#c8502b', 4);
function armor({ style, colors: c }) {
  const v = 'M30 10L20 17l5 17-4 28h54l-4-28 5-17-10-7c-3 7-10 10-18 10S33 17 30 10z';
  if (style === 'none') return none(line(v, '#8b9199', 3));
  let o = style === 'suit' ? path('M20 17C10 20 8 30 9 38l12 2 4-14zM76 17c10 3 12 13 11 21l-12 2-4-14z', c[0], EDGE) + path('M8 40l12 2-2 14-9-2zM88 40l-12 2 2 14 9-2z', c[1], EDGE) : '';
  o += path(v, c[0], EDGE);
  if (style === 'vest') return o + path('M31 26h15v11H31zM50 26h15v11H50zM31 41h15v14H31zM50 41h15v14H50z', c[1]);
  return o + path('M31 23c10 5 24 5 34 0l3 14-20 7-20-7z', c[1], EDGE) + path('M31 42l17 6 17-6-1 6-16 5-16-5zM32 52l16 5 16-5-1 5-15 4-15-4z', c[1]) + line('M40 31l8 3 8-3', '#fff', 1.6);
}
function pads({ style, colors: c }) {
  const leg = x => `M${x} 8h20l-1 18 3 10-5 28H${x + 3}L${x - 2} 36l3-10z`;
  if (style === 'none') return none(line(leg(22) + leg(54), '#8b9199', 3));
  let o = ''; for (const x of [22, 54]) o += path(leg(x), c[0], EDGE) + (style === 'hard' ? path(`M${x} 22c6-5 14-5 20 0l1 12c-6 5-16 5-22 0z`, c[1], EDGE) + path(`M${x + 3} 41h14l-2 20h-10z`, c[1], EDGE) : path(`M${x + 1} 24c6-3 12-3 18 0v10c-6 3-12 3-18 0z`, c[1]));
  return o;
}
function jersey({ sleeve, pattern, print, colors: c }) {
  const L = sleeve === 'long', body = 'M36 9L22 14v50h52V14L60 9c-4 6-20 6-24 0z', arm = L ? 'M23 13L6 52l10 5 10-24zM73 13l17 39-10 5-10-24z' : 'M23 13L9 31l10 7 7-9zM73 13l14 18-10 7-7-9z';
  let o = path(arm, pattern === 'block' ? c[1] : c[0], EDGE) + path(body, c[0], EDGE);
  if (pattern === 'stripe') o += path('M22 23h52v5H22zM22 34h52v5H22zM22 45h52v5H22zM22 56h52v5H22zM17 27l8 3-2 5-8-3zM12 39l9 3-2 5-9-3zM79 27l-8 3 2 5 8-3zM84 39l-9 3 2 5 9-3z', c[1]);
  if (pattern === 'fade') o += path('M22 38l52-12v38H22zM12 40l9 3-6 13-9-4zM84 40l-9 3 6 13 9-4z', c[1]);
  if (pattern === 'block') o += path('M22 40h52v24H22z', c[1]);
  if (pattern === 'logo') o += path('M22 30h52v14H22z', c[1]) + line('M32 41h7v-4h7v-4h7M58 34l5 3-5 3', c[0], 2.2);
  const T = print ? [].concat(print) : [], ink = pattern === 'logo' ? c[0] : pattern === 'plain' ? c[1] : '#fff'; if (T.length && pattern !== 'logo') T.forEach((t, k) => { o += `<text x="48" y="${(T.length > 1 ? 29 : 32) + k * 10}" text-anchor="middle" font-family="Arial Narrow,Arial,sans-serif" font-weight="700" font-size="${t.length > 6 ? 8 : 10}" fill="${ink}" stroke="${pattern === 'plain' ? 'none' : INK}" stroke-width="1.6" paint-order="stroke">${t}</text>`; });
  return o + line('M36 9c4 6 20 6 24 0', pattern === 'plain' ? c[1] : '#ffffffaa', 2.4);
}
function pants({ style, colors: c }) {
  const v = style === 'short' ? 'M28 9h40l6 34-20 4-6-20-6 20-20-4z' : style === 'jean' ? 'M30 7h36l5 58H55l-7-40-7 40H25z' : 'M29 7h38l7 34-3 24H56l-8-38-8 38H25l-3-24z';
  let o = path(v, c[0], EDGE) + path('M29 7h38l1 6H28z', c[1]);
  if (style === 'dh') o += path('M25 30l14 3-3 14-12-3zM71 30l-14 3 3 14 12-3z', c[1]) + line('M31 53l5 1M65 53l-5 1', c[1], 2.4);
  if (style === 'jean') o += line('M31 18c5 2 7 0 8-4M65 18c-5 2-7 0-8-4', '#d8b886', 1.4);
  return o;
}
function gloves({ style, colors: c }) {
  const v = 'M34 64V47L23 33c-4-6 4-11 8-5l6 8V17c0-7 8-7 8 0v-4c0-7 8-7 8 0v4c0-6 8-6 8 0v5c0-5 7-5 7 0v25l-4 17z';
  if (style === 'none') return none(line(v, '#8b9199', 3));
  return path(v, c[0], EDGE) + path('M40 36h24v8l-6 6H44l-4-6zM38 16h6v8h-6zM46 12h6v9h-6zM54 16h6v8h-6zM62 22h5v7h-5z', c[1]) + path('M33 56h32v8H33z', c[1], 'opacity=".75"');
}
const shoes = ({ colors: c, level }) => path((level ? 'M20 8h22l3 20 21 9' : 'M18 20c6 5 14 5 22-1l24 18') + 'c12 3 20 5 20 16H17z', c[0], EDGE) + path('M14 53h71v5c-1 4-3 6-6 6H17c-2-3-3-7-3-11z', c[1], EDGE) + line('M44 30l9-5M50 35l8-6M57 39l8-5', '#fff', 2.4);
const brakes = i => { const r = 15 + (i.rotor - 0.16) * 200; let o = ring(43, 36, r, '#aab0b5', 7) + ring(43, 36, 9, '#6b7177', 4); for (let k = 0; k < 10; k++) { const a = k * 0.628; o += dot(43 + Math.cos(a) * r, 36 + Math.sin(a) * r, 1.7, INK); } return o + `<rect x="${39 + r}" y="22" width="18" height="28" rx="5" fill="${i.color}" ${EDGE}/>` + (i.style === 'mech' ? line(`M${48 + r} 22V6`, INK, 2.4) : [29, 43].slice(0, i.style === 'hyd4' ? 2 : 1).map(y => dot(48 + r, i.style === 'hyd4' ? y : 36, 4.4, '#ffffff66')).join('')); };
const tires = i => { let o = ''; for (let k = 0; k < 26; k++) { const a = k * Math.PI / 13; o += line(`M${48 + Math.cos(a) * 28} ${36 + Math.sin(a) * 28}L${48 + Math.cos(a) * (29 + i.knob * 4)} ${36 + Math.sin(a) * (29 + i.knob * 4)}`, RUB, 4); } return o + ring(48, 36, 26, RUB, 8) + ring(48, 36, 21, i.wall === '#1a1a1a' ? '#3b4046' : i.wall, 4) + ring(48, 36, 17, '#8d9399', 2); };
const rims = i => { let s = ''; for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7; s += `M48 36L${48 + Math.cos(a) * 25} ${36 + Math.sin(a) * 25}`; } return ring(48, 36, 31, RUB, 4) + line(s, '#9aa0a6', 1) + ring(48, 36, 26, i.color, 6) + dot(48, 36, 5, i.color); };
const paint = i => { const c = i.color || '#ece6d6'; return path('M16 40C10 22 26 8 44 12c20-10 42 6 36 24 6 16-10 28-26 22-16 10-38 0-38-18z', c, EDGE) + (i.color ? path(i.matte ? 'M0 0' : 'M28 24c6-7 14-8 20-6-8 2-14 5-18 11z', '#fff', `opacity="${i.metal ? 0.85 : 0.5}"`) : line('M34 46l22-22M44 50l16-16', '#c8502b', 3)); };
const DRAW = { bike, helmet, goggles, armor, pads, jersey, pants, gloves, shoes, brakes, tires, rims, paint };
export function thumbSVG(id) { const i = byId[id]; return `<svg viewBox="0 0 96 72" aria-hidden="true" focusable="false">${DRAW[i.slot](i)}</svg>`; }
