/**
 * Tabela simgeleri. Her simge 24x24 alanda çizgi yollarıdır; aynı yollar DOM'da <svg>, haritada Path2D olarak kullanılır.
 * 'F:' ile başlayan yol doldurulur, ötekiler çizgi olarak çekilir.
 */
const P = {
  play: ['F:M7 4.5v15l12.5-7.5z'],
  pause: ['F:M6 4.5h4v15H6zM14 4.5h4v15h-4z'],
  back: ['M20 12H5M11 5.5 4.5 12l6.5 6.5'],
  close: ['M6 6l12 12M18 6 6 18'],
  check: ['M4.5 12.5 10 18 19.5 6.5'],
  lock: ['F:M5.5 11h13v9h-13z', 'M8.5 11V8a3.5 3.5 0 0 1 7 0v3'],
  plus: ['M12 5v14M5 12h14'], minus: ['M5 12h14'],
  gear: ['M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z', 'M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1'],
  wrench: ['M14.5 9.5 5 19M20 6.6a5 5 0 0 1-6.6 5.2 5 5 0 0 1 5.6-7.9L16.4 6.5l1.1 1.1z'],
  map: ['M3.5 6.5 9 4l6 2.5 5.5-2.5v13.5L15 20l-6-2.5-5.5 2.5zM9 4v13.5M15 6.5V20'],
  list: ['M9 6h11M9 12h11M9 18h11', 'F:M3.5 4.5h3v3h-3zM3.5 10.5h3v3h-3zM3.5 16.5h3v3h-3z'],
  keys: ['M3 6.5h18v11H3zM6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9'],
  up: ['M12 20V5M5.5 11.5 12 5l6.5 6.5'],
  stop: ['M8 3.5h8l4.5 4.5v8L16 20.5H8L3.5 16V8zM8 12h8'],
  jump: ['M3 19.5h18M6 15.5c.5-6.5 4-9.5 11.5-9.5M13.5 2.5 17.5 6l-3.5 3.8'],
  respawn: ['M5.2 8.5A8 8 0 1 1 4 13M4.5 3.5v5.5H10'],
  hand: ['M8 12V5.5a1.6 1.6 0 0 1 3.2 0V11M11.2 11V4.2a1.6 1.6 0 0 1 3.2 0V11M14.4 11V6a1.6 1.6 0 0 1 3.2 0v8.5c0 3.6-2.4 6-5.6 6-3 0-4.2-1.2-5.6-3.6L4 13c-.6-1.1 1-2.2 2-1.3l2 2'],
  bike: ['M6 12.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM18 12.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M6 16.5 9 10h6.5l-4 6.5zM9 10l2.5 6.5M18 16.5 14.8 7H18M7.5 7.8h3.2'],
  walk: ['F:M13 1.8a2.1 2.1 0 1 1 0 4.2 2.1 2.1 0 0 1 0-4.2z', 'M12.5 8.5 10.5 14l3.5 3 1 4.5M10.5 14 8 21.5M12.5 8.5 8.5 10 7 13.5M12.5 8.5l2.5 3.5 3 .8'],
  flag: ['M6 21.5v-19', 'F:M6 3h12.5l-3 4 3 4H6z'],
  goto: ['M14.5 21.5v-19M2.5 14h8M7 10l4 4-4 4', 'F:M14.5 3h8l-2 3.5 2 3.5h-8z'],
  race: ['M5.5 21.5v-19M5.5 3.5h14v9.5h-14', 'F:M5.5 3.5h4.7v3.2H5.5zM14.9 3.5h4.6v3.2h-4.6zM10.2 6.7h4.7v3.2h-4.7zM5.5 9.9h4.7V13H5.5zM14.9 9.9h4.6V13h-4.6z'],
  transfer: ['M2 13h3.5v3.5H9V20M22 13h-3.5v3.5H15V20', 'M5 8.5C8 3.5 16 3.5 19 8.5M19.5 4v5h-5'],
  star: ['F:M12 2.5l2.9 6.2 6.8.8-5 4.7 1.3 6.7-6-3.3-6 3.3 1.3-6.7-5-4.7 6.8-.8z'],
  box: ['M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4zM3.5 7.5l8.5 4 8.5-4M12 11.5v9'],
  simit: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M7 7.5l1 .8M16.5 7l-.8 1M5.5 13h1.3M17.3 13.5h1.3M9 17.3l.6-1M14.5 17.5l-.5-1.1M12 5.2v1.2'],
  bus: ['M3.5 6.5h13l4 5v6h-17zM3.5 11.5h17M10 6.5v5', 'F:M7.5 15.5a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM16.5 15.5a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z'],
  shop: ['M4 10v10h16V10M9.5 20v-6h5v6', 'F:M3 4h18l1 5.5a2.7 2.7 0 0 1-5 .8 2.9 2.9 0 0 1-5 0 2.9 2.9 0 0 1-5 0 2.7 2.7 0 0 1-5-.8z'],
  garage: ['M3 20V9.5L12 4l9 5.5V20M6.5 20v-8h11v8M6.5 16h11'],
  camera: ['M3 7.5h4l1.8-3h6.4l1.8 3h4v12H3zM12 10a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z'],
  bell: ['M5 17.5h14l-1.8-2.5v-4.5a5.2 5.2 0 0 0-10.4 0V15zM10 20.5h4M12 5V3'],
  medal: ['M8 2.5l2.8 6M16 2.5l-2.8 6', 'F:M12 8.5a6.3 6.3 0 1 0 0 12.6 6.3 6.3 0 0 0 0-12.6z'],
  clock: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5V12l3.5 2'],
  rotate: ['M3 12c0-3 4-5 9-5s9 2 9 5-4 5-9 5M15 13.5 11.5 17l3.5 3.5'],
  // hareketler
  tailwhip: ['M12 12V4.5M9 4.5h6', 'M12 12l7 5.5M19.5 14v4h-4', 'M4 13.5c0 4 3.5 7 8 7'],
  barspin: ['M4.5 8.5h15M12 8.5V20', 'M6 4.8c3-2.6 9-2.6 12 0M18.5 1.8v3.5H15'],
  superman: ['F:M5.5 6.5a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z', 'M9 9.5 21.5 7M9 9.5l3.5 5M14.5 8.5 21 11.5', 'M4 17.5h16'],
  tabletop: ['M3 11.5h18M7 11.5l3-4h5l2.5 4', 'M4 16c4 4 12 4 16 0M20.5 19.5V16H17'],
  // giysi ve parça sekmeleri
  paint: ['M4 4h12v5H4zM16 6.5h4v5.5h-9v3', 'F:M9.5 15h3v6h-3z'],
  brakes: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z', 'M12 5.8v1M17 9l-.8.5M17 15l-.8-.5M12 18.2v-1M7 15l.8-.5M7 9l.8.5'],
  tires: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z', 'M12 1.8v1.7M12 20.5v1.7M1.8 12h1.7M20.5 12h1.7M4.8 4.8 6 6M18 18l1.2 1.2M19.2 4.8 18 6M6 18l-1.2 1.2'],
  rims: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4'],
  helmet: ['M3.5 13.5C3.5 7.5 7 4 12.5 4s8.5 3.5 8.5 8l-2 7.5-7 1.5-2-3.5M3.5 13.5h4l2.5 4M21 11.5h-9l-1.5-3'],
  goggles: ['M3 8.5h18v5c0 2.5-2 3.5-4 3.5-2.5 0-3-2.5-5-2.5S9.5 17 7 17c-2 0-4-1-4-3.5zM3 11H1.5M21 11h1.5'],
  armor: ['M7 3.5 4 6l1 6-1 7.5h16L19 12l1-6-3-2.5c-1 2.5-3 3.5-5 3.5s-4-1-5-3.5zM12 7v12.5M7.5 11.5h9'],
  pads: ['M7.5 2.5h9l-.8 6.5 1.3 3-2 9.5H9L7 12l1.3-3zM8 9.5c2.5-1.5 5.5-1.5 8 0M8 13c2.5 1.5 5.5 1.5 8 0'],
  jersey: ['M8.5 4 3 7l1.5 5.5 3-1V20h9v-8.5l3 1L21 7l-5.5-3c-1 2-6 2-7 0z'],
  pants: ['M6.5 3.5h11l1 17h-5L12 10l-1.5 10.5h-5zM6.5 7h11'],
  gloves: ['M7 21v-6l-3-4.5c-.8-1.5 1.2-2.6 2.2-1.2L8 11.5V5.5c0-2 2.6-2 2.6 0V4c0-2 2.7-2 2.7 0v1c0-1.8 2.5-1.8 2.5 0v1.5c0-1.6 2.2-1.6 2.2 0V15l-1 6zM7 17.5h10'],
  shoes: ['M4 6.5c2 1.5 4 1.5 6-.5l3.5 5 5.5 1.5c1.5.4 2.3 2 2 4H3.5C3 13 4.5 9 4 6.5zM3.5 19.5H21M11.5 9.5l-1.8 1.2M13 11.5l-1.5 1.3'],
};
export const ICON_NAMES = Object.keys(P);

export function iconSVG(name) {
  const d = P[name] || P.flag;
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d.map(p => p[1] === ':' ? `<path class="f" d="${p.slice(2)}"/>` : `<path d="${p}"/>`).join('')}</svg>`;
}
const cache = {};
/** Simgeyi tuvale çizer: merkez (x,y), kenar uzunluğu s. */
export function drawIcon(g, name, x, y, s, color) {
  const list = cache[name] || (cache[name] = (P[name] || P.flag).map(p => p[1] === ':' ? { fill: true, p: new Path2D(p.slice(2)) } : { fill: false, p: new Path2D(p) }));
  g.save(); g.translate(x - s / 2, y - s / 2); g.scale(s / 24, s / 24);
  g.fillStyle = g.strokeStyle = color; g.lineWidth = 2.5; g.lineCap = g.lineJoin = 'round';
  for (const o of list) o.fill ? g.fill(o.p) : g.stroke(o.p);
  g.restore();
}

/** Uçan binici: başlık tabelası ve yükleme ekranı. Yol levhası piktogramı gibi tek renk. */
export const RIDER = `
<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
  <g stroke-width="4.2"><circle cx="17" cy="58" r="12.5"/><circle cx="69" cy="58" r="12.5"/></g>
  <path stroke-width="4.6" d="M17 58 33 44 57 40.5 41 59zM33 44l8 15M69 58 59 33.5M52.5 32.5 62 31"/>
  <path stroke-width="7.5" d="M41 59 48.5 45 29 34"/>
  <path stroke-width="9.5" d="M29 33.5 45 18"/>
  <path stroke-width="5.8" d="M45.5 19.5 47 31.5 57.5 31.5"/>
</g>
<path fill="currentColor" d="M44.5 10.5C44 3.5 49.5-.5 56-.5c6 0 10 3.5 10.5 8.5l5.5 1-.8 2.6-7.7-.6-.7 1.8 4 2.2-1.3 4.8-6.5 1.2-4.5-4.2c-4.5-.3-9.5-1.5-10-6.3z"/>`;
