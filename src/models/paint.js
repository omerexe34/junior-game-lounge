/**
 * Renk düzeni: katalogdaki boya, jant, fren ve bisikletin kendi stilinden bütün malzemelerin görünümü.
 * Değerler gerçek yüzeylere göre: verniklenmiş boya, eloksal, dövme alüminyum, titanyum nitrür kaplı iç boru, mat plastik.
 */
import { Color } from 'three';
import { brakeLook } from './brake-kit.js';
import { shockLook } from './shock-kit.js';
import { forkLook } from './fork-kit.js';
import { stockHub } from '../data/parts.js';
import { discLook } from './disc-kit.js';
const _a = new Color(), _b = new Color(), SIDE = '#151617', PRINT = '#b4b5b1'; // lastik yanağı gerçekte sırttan koyudur; yazısı da kâğıt beyazı değildir
export const lum = c => { _a.set(c); return 0.3 * Math.sqrt(_a.r) + 0.59 * Math.sqrt(_a.g) + 0.11 * Math.sqrt(_a.b); };
/** Algısal renk farkı (kaba): yazı okunur mu, vurgu seçilir mi. */
export function contrast(a, b) { const l = Math.abs(lum(a) - lum(b)); _a.set(a); _b.set(b); return l + 0.35 * (Math.abs(Math.sqrt(_a.r) - Math.sqrt(_b.r)) + Math.abs(Math.sqrt(_a.b) - Math.sqrt(_b.b))); }
const mix = (a, b, t) => '#' + _a.set(a).lerp(_b.set(b), t).getHexString();

/** İç boru kaplamaları. */
export const TUBE = { siyah: ['#232428', 0.17, 0.90], altin: ['#d8993c', 0.22, 0.75], bakir: ['#ab6b32', 0.27, 0.9], sari: ['#c0914a', 0.30, 1], krom: ['#d5d9dc', 0.10, 1] };
/**
 * Bisiklet başına donanım rengi; verilmeyen boyadan türetilir. finish: fabrika boyasının yüzeyi ('satin' ipek mat, 'ipek' ipek mat altında ince metal, 'cilali' ipek mat boya üstünde ince vernik, 'matte', 'flake' simli, 'candy' sim üstünde saydam renk, 'metal' çıplak metal, 'krom' ayna gibi kaplama; yoksa parlak vernik),
 * piyano: ayna gibi parlak derin siyah kadro; lacquer: siyah alt bacağın kendi yüzeyi (beyaz stüdyoda griye çalmayan ayna siyah), hoop: parlak jant, spoke: tel rengi, sok: ownShock,
 * tube: iç boru, lowers: alt bacak ('paint' kadronun kendi rengi), ink: üstündeki yazı, spring: yay, trim: amortisörün eloksal halkaları, pop: mafsal kapakları ve kelepçe, grip, hub, nipple, pedal, lever, ring, cassette, nylon (plastik pedal), bar, stem: verilmezse siyah ya da çelik. hose: fren hortumu, hubs: iki göbek, hub: yalnız arka (bike-kit.js hubC). tubeOwn: çatalın serisi iç borusunu değiştirir.
 */
export const STYLE = {
  firtina: { finish: 'satin', tube: 'altin', lowers: '#f26206', ink: '#0d0d0f', spring: '#ee5c05', trim: '#a82a24', pop: '#1b1c1f' },
  ida: { tube: 'altin', lowers: '#17181b', ink: '#ffffff', spring: '#d8f03a', pop: '#d8f03a', trim: '#1b1c1f' },
  kasirga: { finish: 'cilali', tube: 'siyah', lowers: '#17181b', lacquer: { rough: 0.15, metal: 0.9, coat: 0.25 }, spoke: '#54575b', hoop: true, ink: '#3a3c40', spring: '#101113', trim: '#1b1c1f', pop: '#1b1c1f', tag: '#e01226', sok: { shock: '#121315', shaft: '#1a1b1d', shockC: '#232528', dialB: '#17181a', label: '#4d5054' } },
  lodos: { tube: 'sari', lowers: '#141517', lacquer: { rough: 0.15, metal: 0.9, coat: 0.25 }, ink: '#34363a', spring: '#17181b', trim: '#1b1c1f', pop: '#1b1c1f', spoke: '#54575b', sok: { dialB: '#17181a', dialR: '#17181a', label: '#4d5054' } },
  sis: { finish: 'metal', grip: '#5a4e49', tube: 'sari', lowers: '#1c1d20', lacquer: { rough: 0.5, metal: 0.3, coat: 0.1 }, ink: '#666b71', ink2: '#a98b55', spring: '#f0480a', trim: '#1b1c1f', pop: '#1b1c1f', ring: '#2a2b2e', cassette: '#6a6e73', spoke: '#54575b', rim: '#e6e7e8', sok: { dialB: '#17181a', dialR: '#17181a', label: '#4d5054' } },
  yaman: { tube: 'bakir', lowers: '#f65000', lacquer: { rough: 0.46, metal: 0.30, coat: 0.25 }, ink: '#17181a', spring: '#101113', trim: '#1b1c1f', pop: '#1b1c1f', spoke: '#3c3e41', chain: '#3d3f43', tag: '#c9a24a', tagLen: 0.040, rimText: 'DT SUISSE', rimTag: 'FR 540', rim: '#eceeee', ink2: '#7a6258' },
  kartal: { finish: 'piyano', tube: 'siyah', lowers: '#141517', lacquer: { rough: 0.15, metal: 0.9, coat: 0.25 }, ink: '#4a4d52', link: '#aeb3bc', spring: '#1b1c1f', trim: '#1b1c1f', pop: '#1b1c1f', spoke: '#54575b' },
  sahin: { finish: 'piyano', tube: 'siyah', lowers: '#141517', lacquer: { rough: 0.15, metal: 0.9, coat: 0.25 }, ink: '#4a4d63', spring: '#101113', trim: '#1b1c1f', pop: '#1b1c1f', spoke: '#54575b', sok: { label: '#8b8f96' } },
  poyraz: { finish: 'candy', tube: 'altin', lowers: 'paint', ink: '#f4f6fa', trim: '#8f939a', pop: '#1b1c1f' },
  kackar: { finish: 'flake', tube: 'altin', lowers: '#4d0a3a', ink: '#ff7a66', pop: '#c8ccd0' },
  devran: { finish: 'candy', tube: 'altin', lowers: '#131417', lacquer: { rough: 0.15, metal: 0.9, coat: 0.25 }, spoke: '#54575b', chain: '#bdb3a3', ink: '#2f3236', trim: '#c08a3c', pop: '#1b1c1f', crank: '#66717d', ring: '#626d79', cassette: '#dcd6c8' },
  taklaci: { tube: 'siyah', lowers: '#f2f4f4', pop: '#c8ccd0', crank: '#ccd1d5' },
  marti: { finish: 'satin', tubeOwn: 'siyah', lowers: '#141518', ink: '#8f959c', pop: '#26282c' },
  yoruk: { finish: 'satin', tube: 'siyah', lowers: '#17181a', ink: '#8f959c', pop: '#1b1c1f' },
  keci: { finish: 'krom', tube: 'siyah', lowers: '#f2560a', ink: '#121214', pop: '#f2560a', grip: '#f2560a' },
  cakal: { tube: 'siyah', lowers: '#17181b', ink: '#ffce0a', pop: '#1b1c1f' },
  ari: { finish: 'metal', lowers: '#5e6267', lacquer: { rough: 0.38, metal: 0.35, coat: 0.4 }, ink: '#060607', spokeR: '#b9bdc2', hide: 0.42, pop: '#8d2f94', link: '#8d2f94', hubs: '#a32a9e', hose: '#8e897d', pedal: '#9a3596', crank: '#cfd1cd', ring: '#cbc6b6', lever: '#c9ccd0', chain: '#a59a86' },
  kaya: { finish: 'ipek', tubeOwn: 'siyah', gloss: true, lowers: '#1d2024', rotor: '#7d6c5a', chain: '#c9c0b2', ink: '#eef1f4', pop: '#1b1c1f', link: '#e2261c', trim: '#1467c8', spring: '#e02641', grip: '#c6e81c', nylon: '#dc2230', bar: '#b4b9be', stem: '#12b4d2', hub: '#6420b4', ring: '#3c3e43' },
};

/** Kadrodan seçilmeyen rengi, kendi kalarak, seçilene dek açar ya da koyultur: yazı ve çizgi hiçbir çiftte kaybolmaz. */
export function legible(base, c, min) { for (let t = 0; t < 1; t += 0.05) for (const to of ['#ffffff', '#000000']) { const m = t ? mix(c, to, t) : c; if (contrast(base, m) >= min) return m; } return lum(base) > 0.6 ? '#17181a' : '#f4f1e8'; }

/** Bisikletin kendi amortisörünün renkleri (STYLE sok: malzeme -> renk): takım siyahsa düğmesi, mili ve künyesi de siyahtır. Dükkândan takılana dokunmaz. */
const ownShock = (look, own) => { for (const k in own || {}) look[k] = { ...(look[k] || { rough: 0.45 }), color: own[k] }; return look; };
/** -> { malzeme adı: { color, rough, metal, coat, kind, second, text } }. İlk satırdakiler dışında verilmeyen parça (data/parts.js) bisikletin kendisininkidir. far: düşük ayarda az ve kalın çizilen teller, gerçek teller gibi araya karışsın diye donuk orta griye boyanır. */
export function materials(o, item, paint, { rim, brake, rotor, tire, second, fork, shock, bar, grips, saddle, pedals, hub, far = false }) {
  const st = STYLE[item.id] || {}, base = paint.color || item.colors.frame, light = lum(base) > 0.6, own = !second?.color && !second?.tonal, accent = legible(base, own ? item.colors.accent : second.color || mix(base, light ? '#000000' : '#ffffff', light ? 0.5 : 0.3), 0.3);
  const text = item.colors.text && !paint.color && own ? item.colors.text : legible(base, accent, 0.42), dark = lum(accent) < 0.25, pop = (own && st.pop) || (dark ? '#c8ccd0' : accent), tube = TUBE[fork?.tube || st.tubeOwn || o.fork.tube || st.tube] || TUBE.siyah, simple = !!st.simple, lowers = fork?.lowers || (st.lowers === 'paint' ? base : st.lowers) || accent, wheel = rim.color || '#1b1c1e';
  const look = paint.color ? paint : { [st.finish]: true }, finish = look.krom ? { rough: 0.05, metal: 1, coat: 0 } : look.piyano ? { rough: 0.17, metal: 0.88, coat: 0.3 } : look.metal ? { rough: 0.30, metal: 0.92, coat: 0.35 } : look.matte ? { rough: 0.58, metal: 0, coat: 0.06 } : look.satin ? { rough: 0.50, metal: 0, coat: 0.3 } : look.cilali ? { rough: 0.36, metal: 0, coat: 0.55 } : look.ipek ? { rough: 0.40, metal: 0.6, coat: 0.35 }: look.candy ? { rough: 0.27, metal: 0.66, coat: 1 } : look.flake ? { rough: 0.36, metal: 0.5, coat: 1 } : { rough: 0.42, metal: 0.05, coat: 1 }, lines = second?.metal ? { rough: 0.32, metal: 0.8, coat: 0.6 } : finish, P = (color, x) => ({ color, ...x }), ano = c => P(c, { rough: 0.30, metal: 0.92 }), wall = tire.wall && tire.wall !== '#1a1a1a';
  return {
    paint: { ...P(base, finish), kind: 1, second: accent, text }, paintB: P(accent, lines), weld: { ...P(mix(base, '#000000', 0.12), { ...finish, rough: finish.rough + (look.krom ? 0.17 : 0.08) }), kind: 1, second: mix(accent, '#000000', 0.12), text },
    lowers: { ...P(lowers, fork?.matte ? { rough: 0.58, metal: 0.05 } : fork?.candy ? { rough: 0.22, metal: 0.52, coat: 1 } : !fork?.lowers && st.lowers === 'paint' ? finish : (!fork?.lowers && st.lacquer) || { rough: st.gloss ? 0.13 : 0.40, metal: st.gloss ? 0.9 : 0.05, coat: simple ? 0.4 : 1 }), kind: 1, second: (!fork?.lowers && st.ink2) || mix(lowers, '#ffffff', 0.25), text: fork?.ink || (!fork?.lowers && st.ink) || (contrast(lowers, accent) > 0.35 ? accent : lum(lowers) > 0.55 ? '#17181a' : '#e9e6dc') },
    crown: P('#191a1d', { rough: 0.36, metal: 0.65 }), stanchion: P(tube[0], { rough: tube[1], metal: tube[2] }), ano: P('#1a1b1e', { rough: 0.38, metal: 0.65 }), gobek: st.hubs && hub?.id === stockHub(item) ? ano(st.hubs) : hub?.color ? ano(hub.color) : P('#1a1b1e', { rough: 0.38, metal: 0.65 }), anoC: ano(pop), alloy: P('#b9bdc1', { rough: 0.34, metal: 1 }), steel: P('#9a9ea3', { rough: 0.28, metal: 1 }), rotor: P(st.rotor || '#8f9397', { rough: 0.25, metal: 1, kind: 5 }),
    tag: P(rim.color && rim.id !== 'ri_siyah' ? rim.color : st.tag || '#d01522', { rough: 0.4, coat: 0.5 }), rubber: P('#161719', { rough: 0.84 }), tread: P(tire.worn || tire.rubber?.[1] || '#343537', { rough: 0.86 }), wall: { ...P(wall ? tire.wall : tire.rubber?.[0] || SIDE, { rough: 0.85 }), kind: 3, second: tire.ink2 || (wall ? tire.wall : SIDE), text: wall ? mix(tire.wall, '#2a221a', 0.72) : tire.ink || PRINT },
    rim: { ...P(wheel, lum(wheel) > 0.3 && rim.id !== 'ri_beyaz' ? { rough: 0.32, metal: 0.8 } : rim.carbon ? { rough: 0.30, metal: 0.1, coat: 0.8 } : { rough: st.hoop ? 0.2 : 0.30, metal: 0.25, coat: st.hoop ? 0.8 : rim.id === 'ri_beyaz' ? 0.6 : 0.4 }), kind: 3, second: st.rimTag ? st.tag : wheel, text: lum(wheel) > 0.45 ? '#1a1b1d' : rim.carbon ? '#9b9d9f' : st.rim || '#56585c' }, wallR: { ...P(tire.rear || (wall ? tire.wall : SIDE), { rough: 0.85 }), kind: 3, second: tire.rear || SIDE, text: (tire.rear && tire.rearInk) || tire.ink || PRINT }, hubC: ano(st.hub || '#1a1b1e'), spoke: far ? P(simple ? '#7b7f84' : '#3a3c40', { rough: 0.55, metal: 0.4 }) : P(simple ? '#b5babf' : st.spoke || '#26282b', { rough: 0.32, metal: 0.9 }), spokeR: P(st.spokeR || '#26282b', far ? { rough: 0.55, metal: 0.4 } : { rough: 0.32, metal: 0.9 }), nipple: ano(st.nipple || '#1b1c1f'),
    plastic: P('#1c1d20', { rough: 0.6 }), saddle: P(saddle?.color || '#18191b', { rough: (!saddle?.color && st.hide) || 0.68 }), spring: P(shock?.spring || st.spring || accent, { rough: 0.40, metal: 0, coat: 0.35 }), shock: P(shock?.can || '#1b1c1f', { rough: 0.34, metal: 0.65 }), shockC: ano(shock?.trim || st.trim || '#c9352b'), chain: P(st.chain || '#8b8e92', { rough: 0.28, metal: 1 }), cassette: P(st.cassette || (simple ? '#8f9398' : '#9a9ea3'), { rough: 0.28, metal: 1 }), ring: P(st.ring || (simple ? '#8f959b' : '#26282c'), { rough: 0.36, metal: 0.8 }),
    crank: st.crank ? ano(st.crank) : P(simple ? '#8d9297' : '#1b1c1f', { rough: 0.36, metal: 0.7 }), pedal: pedals?.color ? (pedals.metal ? ano(pedals.color) : P(pedals.color, { rough: 0.6 })) : st.nylon ? P(st.nylon, { rough: 0.5 }) : st.pedal ? ano(st.pedal) : P('#1c1d20', { rough: 0.45, metal: 0.5 }), lever: P(st.lever || '#1f2124', { rough: 0.32, metal: 0.75 }), brake: P('#1a1b1e', { rough: 0.36, metal: 0.65 }), calC: P(brake.calC || '#1a1b1e', { rough: 0.40, metal: 0.75 }), brakeC: ano(lum(brake.color) < 0.3 ? '#9da2a7' : brake.color), grip: P(grips?.color || st.grip || '#141517', { rough: 0.86 }), hose: P(st.hose || '#101113', { rough: 0.48 }), post: P('#18191c', { rough: 0.24, metal: 0.75 }), carbon: P('#16171a', { rough: 0.34, coat: 1, kind: 2 }),
    link: st.link ? ano(st.link) : P(simple ? '#26282b' : dark ? '#2a2c30' : '#1e2023', { rough: 0.34, metal: 0.75 }), stem: st.stem ? ano(st.stem) : P(simple ? '#26282b' : '#1b1c1f', { rough: 0.36, metal: 0.7 }), bar: bar?.metal ? ano(bar.color) : bar?.carbon ? P(bar.color, { rough: 0.34, coat: 1, kind: 2 }) : st.bar && !bar?.color ? ano(st.bar) : bar?.color || !simple ? P(bar?.color || '#17181b', { rough: 0.42, metal: 0.3 }) : P('#aeb2b7', { rough: 0.3, metal: 0.9 }), dark: P('#0b0b0c', { rough: 0.85 }), label: P('#e9e6dc', { rough: 0.45 }), pad: P('#24262a', { rough: 0.8 }), ...brakeLook(brake), ...discLook(rotor), ...forkLook(o.fork, fork), ...ownShock(shockLook(o.shockId, shock), !shock?.model && st.sok),
  };
}
