/** Kumandanın simgeleri, 24x24 alanda çizgi yolları. 'F:' ile başlayan yol doldurulur, ötekiler çizilir. Ekranlarda yer ve iş adıyla, resmiyle anılır. */
const P = {
  pause: ['F:M6 4.5h4v15H6zM14 4.5h4v15h-4z'],
  yon: ['F:M12 2.2 20.8 12H15v9.8H9V12H3.2z'],
  mik: ['F:M12 2.5a3.4 3.4 0 0 1 3.4 3.4v5.4a3.4 3.4 0 0 1-6.8 0V5.9A3.4 3.4 0 0 1 12 2.5z', 'M5.5 10.8v.6a6.5 6.5 0 0 0 13 0v-.6M12 18v3.5M8.5 21.5h7'],
  zil: ['F:M12 3.2a1.5 1.5 0 0 1 1.5 1.5v.6c3 .6 5 3 5 6.2v4l1.8 2.3H3.7L5.5 15.500v-4c0-3.200 2-5.600 5-6.200v-.6A1.500 1.500 0 0 1 12 3.200zM9.800 19h4.400a2.200 2.200 0 0 1-4.400 0z'],
  mikyok: ['F:M12 2.5a3.4 3.4 0 0 1 3.4 3.4v5.4a3.4 3.4 0 0 1-6.8 0V5.9A3.4 3.4 0 0 1 12 2.5z', 'M5.5 10.8v.6a6.5 6.5 0 0 0 13 0v-.6M12 18v3.5M8.5 21.5h7', 'M3 3.5 21 20.5'],
  ses: ['F:M3 9h4l5-4.5v15L7 15H3z', 'M15.5 8.5a5 5 0 0 1 0 7M18.3 5.7a9 9 0 0 1 0 12.6'],
  sesyok: ['F:M3 9h4l5-4.5v15L7 15H3z', 'M15.5 9.2 21 14.8M21 9.2 15.5 14.8'],
  up: ['M12 20V5M5.5 11.5 12 5l6.5 6.5'],
  left: ['F:M16 4.2v15.6a1 1 0 0 1-1.6.8L4.6 12.8a1 1 0 0 1 0-1.6l9.8-7.8a1 1 0 0 1 1.6.8z'],
  right: ['F:M8 4.2v15.6a1 1 0 0 0 1.6.8l9.8-7.8a1 1 0 0 0 0-1.6L9.6 3.4a1 1 0 0 0-1.6.8z'],
  stop: ['M8 3.5h8l4.5 4.5v8L16 20.5H8L3.5 16V8zM8 12h8'],
  cubuk: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'F:M14.6 8.6a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2z'],
  oklar: ['F:M10 6v12a.8.8 0 0 1-1.3.6L1.8 12.7a.9.9 0 0 1 0-1.4l6.9-5.9A.8.8 0 0 1 10 6zM14 6v12a.8.8 0 0 0 1.3.6l6.9-5.9a.9.9 0 0 0 0-1.4l-6.9-5.9A.8.8 0 0 0 14 6z'],
  egim: ['M4.2 9.6 17.4 6a1.5 1.5 0 0 1 1.8 1l1.6 5.8a1.5 1.5 0 0 1-1 1.8L6.6 18.2a1.5 1.5 0 0 1-1.8-1L3.2 11.4a1.5 1.5 0 0 1 1-1.8z', 'M6.5 5C8.6 3 11 2.2 13.6 2.4M4.8 2.6v3.2H8M17.5 19c-2.1 2-4.5 2.8-7.1 2.6M19.2 21.4v-3.2H16'],
  krank: ['M12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z', 'M13.9 8.7 17 4M14 3.6h6M10.1 15.3 7 20M4 20.4h6'],
  bike: ['M6 12.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM18 12.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M6 16.5 9 10h6.5l-4 6.5zM9 10l2.5 6.5M18 16.5 14.8 7H18M7.5 7.8h3.2'],
  alkis: ['M9.2 20.6 4 15.4c-1.2-1.2-1.6-2.4-1.3-4l.5-2.6c.3-1.3 2-1.2 2.1.1l.1 1.6 5.2-5.2c1-1 2.5.4 1.5 1.5L9 10l5-5c1-1 2.6.5 1.6 1.6l-4.8 4.9 4.2-4.2c1-1 2.6.5 1.6 1.6l-4.3 4.4 2.9-2.9c1-1 2.5.5 1.5 1.5l-5.9 5.9', 'M18.6 13.2l1 .6-6 6.4a4 4 0 0 1-4.4.4M17.6 2v2.4M21.8 4.6l-1.9 1.6M22.4 9h-2.4'],
  telefon: ['M8.8 2.2h6.4c1 0 1.8.8 1.8 1.8v16c0 1-.8 1.8-1.8 1.8H8.8c-1 0-1.8-.8-1.8-1.8V4c0-1 .8-1.8 1.8-1.8zM10.8 18.6h2.4'],
  ayar: ['M12 8.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8z', 'M10.3 2.8h3.4l.5 2.7 1.9.8 2.3-1.6 2.4 2.4-1.6 2.3.8 1.9 2.7.5v3.4l-2.7.5-.8 1.9 1.6 2.3-2.4 2.4-2.3-1.6-1.9.8-.5 2.7h-3.4l-.5-2.7-1.9-.8-2.3 1.6-2.4-2.4 1.6-2.3-.8-1.9-2.7-.5v-3.4l2.7-.5.8-1.9-1.6-2.3 2.4-2.4 2.3 1.6 1.9-.8z'],
  kisi: ['M12 3.5a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c0-4 3.2-6.2 7.5-6.2s7.5 2.2 7.5 6.2z'],
  dunya: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3.2 9.5h17.6M3.2 14.5h17.6M12 3c-3 2.6-4.2 5.6-4.2 9s1.2 6.4 4.2 9c3-2.6 4.2-5.6 4.2-9S15 5.6 12 3z'],
  ev: ['M3.5 11.5 12 4l8.5 7.5M6 9.8V20h12V9.8M10 20v-5.5h4V20'],
  hava: ['M8.2 3.2v2M2.6 8.8h2M4.2 4.8l1.4 1.4M12.2 4.8l-1.4 1.4', 'F:M8.2 6.6a3.6 3.6 0 0 0-3.4 4.7A5.6 5.6 0 0 1 11.8 8.6 3.6 3.6 0 0 0 8.2 6.6z', 'M8.6 20.5a4.1 4.1 0 1 1 .7-8.1 5 5 0 0 1 9.5 1.6 3.3 3.3 0 0 1-.4 6.5z'],
  kapat: ['M5.5 5.5 18.5 18.5M18.5 5.5 5.5 18.5'],
  cevir: ['M3.5 12a8.5 8.5 0 0 1 14.6-5.9M20.5 12a8.5 8.5 0 0 1-14.6 5.9', 'M18.6 2.2v4.4h-4.4M5.4 21.8v-4.4h4.4', 'F:M12 9.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z'],
  tailwhip: ['M12 12V4.5M9 4.5h6', 'M12 12l7 5.5M19.5 14v4h-4', 'M4 13.5c0 4 3.5 7 8 7'],
  barspin: ['M4.5 8.5h15M12 8.5V20', 'M6 4.8c3-2.6 9-2.6 12 0M18.5 1.8v3.5H15'],
  superman: ['F:M5.5 6.5a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z', 'M9 9.5 21.5 7M9 9.5l3.5 5M14.5 8.5 21 11.5', 'M4 17.5h16'],
  'whip:l': ['F:M17.6 3.2a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z', 'M4.4 7.6a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2zM17.4 13.6a3.6 3.6 0 1 0 0 7.2 3.6 3.6 0 0 0 0-7.2z', 'M4.4 11.2l7 2.6 4.4-2.4 1.6 5.8M12.2 9.6l3.4 1.4'],
  'whip:r': ['F:M6.4 3.2a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4z', 'M19.6 7.6a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2zM6.6 13.6a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2z', 'M19.6 11.2l-7 2.6-4.4-2.4-1.6 5.8M11.8 9.6l-3.4 1.4'],
  tabletop: ['M3 11.5h18M7 11.5l3-4h5l2.5 4', 'M4 16c4 4 12 4 16 0M20.5 19.5V16H17'],
};
export const ICON_NAMES = Object.keys(P);

export function iconSVG(name) {
  const d = P[name];
  return `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${d.map(p => p[1] === ':' ? `<path class="f" d="${p.slice(2)}"/>` : `<path d="${p}"/>`).join('')}</svg>`;
}

const HEAD = '<path fill="currentColor" d="M44.5 10.5C44 3.5 49.5-.5 56-.5c6 0 10 3.5 10.5 8.5l5.5 1-.8 2.6-7.7-.6-.7 1.8 4 2.2-1.3 4.8-6.5 1.2-4.5-4.2c-4.5-.3-9.5-1.5-10-6.3z"/>';
/** Uçan binici: başlık tabelası ve yükleme ekranı. Yol levhası piktogramı gibi tek renk. */
export const RIDER = `
<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
  <g stroke-width="4.2"><circle cx="17" cy="58" r="12.5"/><circle cx="69" cy="58" r="12.5"/></g>
  <path stroke-width="4.6" d="M17 58 33 44 57 40.5 41 59zM33 44l8 15M69 58 59 33.5M52.5 32.5 62 31"/>
  <path stroke-width="7.5" d="M41 59 48.5 45 29 34"/>
  <path stroke-width="9.5" d="M29 33.5 45 18"/>
  <path stroke-width="5.8" d="M45.5 19.5 47 31.5 57.5 31.5"/>
</g>
${HEAD}`;

/** Tek teker: aynı binici arka tekerin üstünde, ön teker havada. */
export const TEKER = `<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="translate(8 13) rotate(-44 24 70) scale(.92)">${RIDER}</g><path fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" d="M5 96h90"/></svg>`;

/** Zıpla: aynı binici bir taşın üstünden aşıyor. */
export const HOP = `<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="translate(9 7) rotate(-13 43 40) scale(.96)">${RIDER}</g><path fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" d="M5 96h90"/><path fill="currentColor" d="M37 97V84.5h26V97z"/></svg>`;

/** Fren: dur diyen el. Kırmızı yuvarlağın içinde yazısız anlaşılan tek işaret. */
export const FREN = `<svg viewBox="0 0 100 100" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-linecap="round"><path stroke-width="11.5" d="M36 54V23M49.5 50V15M63 52V20M76 58V32M38 74 20 55"/></g><path fill="currentColor" d="M30.2 46h51.5v16c0 16-10 27-25 27-12 0-19-5-25-15z"/></svg>`;

/** Hareket: binici ters dönmüş, çevresinde dönüş oku. Zıpla diski havada bunu gösterir. */
export const HAREKET = `<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="translate(19 15) rotate(-152 36 36) scale(.8)">${RIDER}</g><path fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" d="M9 62A43 43 0 0 0 83 79"/><path fill="currentColor" d="M93 66 88 88 72 74z"/></svg>`;

/** Havadaki iki disk: ayakları geride uçan binici; gövde yerinde, bisiklet çevresinde döner. */
export const SUPERMAN = `<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="translate(20 27) rotate(-9 43 40) scale(.9)"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><g stroke-width="4.4"><circle cx="17" cy="58" r="12.5"/><circle cx="69" cy="58" r="12.5"/></g><path stroke-width="4.8" d="M17 58 33 44 57 40.5 41 59zM33 44l8 15M69 58 59 33.5M52.5 32.5 62 31"/><path stroke-width="7" d="M12 20 -9 27"/><path stroke-width="9" d="M35 9 12 18"/><path stroke-width="5.8" d="M36 9 44 23 57.5 31"/></g><g transform="translate(-13 -9)">${HEAD}</g></g></svg>`;
export const TAILWHIP = `<svg viewBox="0 0 100 100" aria-hidden="true"><g transform="translate(-4 6) scale(.86)"><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><g stroke-width="4.6"><circle cx="66" cy="62" r="12.5"/><circle cx="105" cy="37" r="12.5"/></g><path stroke-width="5" d="M66 62 61 35M54 33.5 65 32M105 37 88 33 66 43 88 53zM88 33l0 20"/><path stroke-width="7.5" d="M43 66 49 50 32 39"/><path stroke-width="9.5" d="M32 38 45 19"/><path stroke-width="5.8" d="M45.5 20 48 32 59 33"/></g>${HEAD}</g><g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="6" d="M14 63C20 86 58 98 85 70"/></g><path fill="currentColor" d="M95 57 93 79 77 65z"/></svg>`;
