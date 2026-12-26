/**
 * Renk düzeni: katalogdaki boya, jant, fren ve bisikletin kendi stilinden bütün malzemelerin görünümü.
 * Değerler gerçek yüzeylere göre: verniklenmiş boya, eloksal, dövme alüminyum, titanyum nitrür kaplı iç boru, mat plastik.
 */
import { Color } from 'three';
const _a = new Color(), _b = new Color();
export const lum = c => { _a.set(c); return 0.3 * Math.sqrt(_a.r) + 0.59 * Math.sqrt(_a.g) + 0.11 * Math.sqrt(_a.b); };
/** Algısal renk farkı (kaba): yazı okunur mu, vurgu seçilir mi. */
export function contrast(a, b) { const l = Math.abs(lum(a) - lum(b)); _a.set(a); _b.set(b); return l + 0.35 * (Math.abs(Math.sqrt(_a.r) - Math.sqrt(_b.r)) + Math.abs(Math.sqrt(_a.b) - Math.sqrt(_b.b))); }
const mix = (a, b, t) => '#' + _a.set(a).lerp(_b.set(b), t).getHexString();

/** İç boru kaplamaları. */
const TUBE = { siyah: ['#17181b', 0.16, 0.85], altin: ['#c08a34', 0.17, 1], krom: ['#d5d9dc', 0.10, 1] };
/** Bisiklet başına donanım rengi: iç boru, alt bacak, yay, tepe eloksalı. null: boyadan türetilir. */
export const STYLE = {
  firtina: { tube: 'altin', lowers: '#17181b', spring: null, pop: null },
  ida: { tube: 'altin', lowers: null, spring: '#1747a6', pop: '#c9a24a', chain: '#c9a24a' },
  kartal: { tube: 'altin', lowers: '#17181b', spring: '#e9e6dc', pop: '#c8ccd0' },
  sahin: { tube: 'altin', lowers: '#17181b', spring: '#2a2c31', pop: null },
  poyraz: { tube: 'altin', lowers: '#17181b', pop: null },
  kackar: { tube: 'altin', lowers: '#17181b', pop: '#c8ccd0' },
  taklaci: { tube: 'siyah', lowers: '#17181b', pop: null },
  marti: { tube: 'krom', lowers: '#202226', pop: '#f0a81c', rim: '#cfcabb', simple: true },
  yoruk: { tube: 'siyah', lowers: '#17181b', pop: null },
  keci: { tube: 'siyah', lowers: '#17181b', pop: '#c8ccd0' },
  cakal: { tube: 'siyah', lowers: '#17181b', pop: '#c8ccd0' },
};

/** -> { malzeme adı: { color, rough, metal, coat, kind, second, text } }. far: düşük ayarda az ve kalın çizilen teller, gerçek teller gibi araya karışsın diye donuk orta griye boyanır. */
export function materials(o, item, paint, { rim, brake, tire, second, far = false }) {
  const st = STYLE[item.id] || {}, base = paint.color || item.colors.frame, light = lum(base) > 0.6; let accent = second || item.colors.accent; if (contrast(base, accent) < 0.3) accent = light ? '#17181a' : '#f1ede2';
  const text = item.colors.text && !paint.color ? item.colors.text : contrast(base, accent) > 0.42 ? accent : light ? '#17181a' : '#f4f1e8', dark = lum(accent) < 0.25, pop = st.pop || (dark ? '#c8ccd0' : accent), tube = TUBE[st.tube] || TUBE.siyah, simple = !!st.simple, lowers = st.lowers || accent;
  const finish = paint.metal ? { rough: 0.30, metal: 0.92, coat: 0.35 } : paint.matte ? { rough: 0.58, metal: 0, coat: 0.06 } : { rough: 0.42, metal: 0.05, coat: 1 }, P = (color, x) => ({ color, ...x }), ano = c => P(c, { rough: 0.30, metal: 0.92 }), wall = tire.wall && tire.wall !== '#1a1a1a';
  return {
    paint: { ...P(base, finish), kind: 1, second: accent, text }, paintB: P(accent, finish), weld: { ...P(mix(base, '#000000', 0.12), { ...finish, rough: finish.rough + 0.08 }), kind: 1, second: mix(accent, '#000000', 0.12), text },
    lowers: { ...P(lowers, { rough: 0.40, metal: 0.05, coat: simple ? 0.4 : 1 }), kind: 1, second: mix(lowers, '#ffffff', 0.25), text: contrast(lowers, accent) > 0.35 ? accent : lum(lowers) > 0.55 ? '#17181a' : '#e9e6dc' },
    crown: P('#191a1d', { rough: 0.36, metal: 0.65 }), stanchion: P(tube[0], { rough: tube[1], metal: tube[2] }), ano: P('#1a1b1e', { rough: 0.38, metal: 0.65 }), anoC: ano(pop), alloy: P('#b9bdc1', { rough: 0.34, metal: 1 }), steel: P('#9a9ea3', { rough: 0.28, metal: 1 }), rotor: P('#b9bdc0', { rough: 0.27, metal: 1 }),
    rubber: P('#161719', { rough: 0.84 }), tread: P('#2b2b2a', { rough: 0.86 }), wall: { ...P(wall ? tire.wall : '#272726', { rough: 0.74 }), kind: 3, second: '#000000', text: wall ? mix(tire.wall, '#2a221a', 0.72) : '#85878a' }, // yanak yazısı kendi tonunda: uzaktan kalabalık etmez
    rim: { ...P(rim.color, lum(rim.color) > 0.3 && rim.id !== 'ri_beyaz' ? { rough: 0.32, metal: 0.8 } : { rough: 0.42, metal: 0.25, coat: rim.id === 'ri_beyaz' ? 0.6 : 0.15 }), kind: 3, second: '#000000', text: lum(rim.color) > 0.45 ? '#1a1b1d' : st.rim || '#a9abab' }, spoke: far ? P(simple ? '#7b7f84' : '#3a3c40', { rough: 0.55, metal: 0.4 }) : P(simple ? '#b5babf' : '#26282b', { rough: 0.32, metal: 0.9 }), nipple: ano(simple ? '#b5babf' : pop),
    plastic: P('#1c1d20', { rough: 0.6 }), saddle: P('#18191b', { rough: 0.68 }), spring: P(st.spring || accent, { rough: 0.36, metal: 0.1, coat: 0.7 }), shock: P('#1b1c1f', { rough: 0.34, metal: 0.65 }), shockC: ano('#c9352b'), chain: P(st.chain || (simple ? '#8a8e92' : '#b7bbc0'), { rough: 0.28, metal: 1 }), cassette: P(simple ? '#8f9398' : '#a5a9ae', { rough: 0.28, metal: 1 }), ring: P(simple ? '#8f959b' : '#26282c', { rough: 0.36, metal: 0.8 }),
    crank: P(simple ? '#8d9297' : '#1b1c1f', { rough: 0.36, metal: 0.7 }), pedal: simple ? P('#222427', { rough: 0.6 }) : ano(pop), lever: P(simple ? '#a9adb2' : '#c5c9cd', { rough: 0.28, metal: 1 }), brake: P('#1a1b1e', { rough: 0.36, metal: 0.65 }), brakeC: ano(lum(brake.color) < 0.3 ? '#9da2a7' : brake.color), grip: P('#141517', { rough: 0.86 }), hose: P('#101113', { rough: 0.48 }), post: P('#18191c', { rough: 0.24, metal: 0.75 }), carbon: P('#16171a', { rough: 0.34, coat: 1, kind: 2 }),
    link: P(simple ? '#26282b' : dark ? '#2a2c30' : '#1e2023', { rough: 0.34, metal: 0.75 }), stem: P(simple ? '#26282b' : '#1b1c1f', { rough: 0.36, metal: 0.7 }), bar: P(simple ? '#aeb2b7' : '#17181b', { rough: simple ? 0.3 : 0.42, metal: simple ? 0.9 : 0.3 }), dark: P('#0b0b0c', { rough: 0.85 }), label: P('#e9e6dc', { rough: 0.45 }), pad: P('#24262a', { rough: 0.8 }),
  };
}
