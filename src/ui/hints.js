import { clamp } from '../core/math.js';
import { h, text, cls } from './dom.js';
import { RIDER } from './icons.js';

/* İlk sürüşün üç resmi. Resimler tabela piktogramı gibidir; hareketli parçalar ayrı katmandır (yalnız transform/opacity oynar). */
const INK = '#14202b', SUN = '#ffc629', LIME = '#fbf7ee';
const svg = (box, body, c = '') => h('span' + (c && '.' + c), { svg: `<svg viewBox="0 0 ${box}" aria-hidden="true">${body}</svg>` });
/** Alttan uzanan başparmak; ucu (24, 6)'da. */
const THUMB = () => svg('48 60', `<path d="M8 62V22a16 17 0 0 1 32 0v40" fill="${LIME}" stroke="${INK}" stroke-width="3.5"/>`
  + `<path d="M16 21a8 9 0 0 1 16 0v5c0 3-16 3-16 0z" fill="#e7c9ae" stroke="${INK}" stroke-width="2"/>`, 'finger');
const DISC = (fill, body = '') => svg('60 60', `<circle cx="30" cy="30" r="27" fill="${fill}" stroke="#fff" stroke-width="4"/>${body}`, 'disc');
const BIKE = () => h('span.bike', { svg: `<svg viewBox="-2 -4 90 78" aria-hidden="true">${RIDER}</svg>` });
const stroke = (d, w) => `<path d="${d}" fill="none" stroke="${SUN}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const WAY = side => svg('24 40', stroke(side === 'l' ? 'M18 5 5 20l13 15' : 'M6 5l13 15L6 35', 7), 'way-' + side);
const STEP = () => svg('78 5', '<path d="M0 0h78v5H0z" fill="#fff"/>', 'step');
const SWOOSH = () => svg('90 60', stroke('M8 40C16 14 52 2 76 18M77 4l1 15-15 1', 6), 'swoosh');

const TIPS = [
  { id: 'yon', at: 'steer', words: o => (o.steerBy === 'tus' ? 'Bas, dön' : 'Kaydır, dön'),
    pic: () => [WAY('l'), WAY('r'), DISC('#ffffff2e'), THUMB()] },
  { id: 'zipla', at: 'act', words: () => 'Basılı tut, bırak', pic: () => [STEP(), BIKE(), DISC(SUN), THUMB()] },
  { id: 'hareket', at: 'act', words: o => (o.controls === 'klasik' ? 'Havadayken bas' : 'Havada basılı tut'),
    pic: () => [SWOOSH(), BIKE(), DISC('#0e7f86'), THUMB()] },
];
const KEY = id => 'ip_' + id;                      // store.data.done içinde; kayıt sıfırlanınca ipuçları da geri gelir
const MOVES = /^(tailwhip|barspin|superman|tabletop|nohander|cancan|nofoot|xup|onehand|backflip|frontflip)/;
const PLATE = 112;                                  // px: üst köşelerdeki levhaların (para, harita) alt sınırı
const TOAST = 170;                                  // px: para levhasının altındaki bildirimin alt sınırı
const LINGER = 14;                                  // sn: hareket ipucu yerde bu kadar durur, sonra yalnız havada çıkar
const LONG = 30, AGAIN = 45, BRIEF = 7;             // sn: yön ve zıpla kartı önce bu kadar durur; kullanmayana sonra yalnız arada bir, kısaca hatırlatır

/** Üç ipucu: yön, zıpla, hareket. Her biri ilk başarılı kullanımda kaybolur. */
export function createHints(ctx) {
  const done = () => ctx.store.data.done, cards = TIPS.map(t => {
    const label = h('b'), el = h('div.tip.tip-' + t.id, { hidden: true }, h('div.pic', null, t.pic()), label);
    return { ...t, el, label, shown: false };
  });
  const el = h('div.tips', { 'aria-hidden': 'true' }, cards.map(c => c.el));
  const put = (c, x, y, L) => { c.el.style.left = Math.round(x) + 'px'; c.el.style.top = Math.round(y) + 'px'; c.aside = !low && L.w > L.h && x > L.w / 2 && y < L.safe.t + TOAST ? Math.round(L.w - L.safe.r - x) : 0; };
  let turned = 0, waited = 0, hopAt = -1e9, low = false, oneByOne = false; // low: kartlar altta, düğmelerin yanında

  const learned = id => !!done()[KEY(id)];
  function learn(id) {
    if (learned(id)) return; done()[KEY(id)] = 1; ctx.store.touch(); const c = cards.find(q => q.id === id);
    if (c.shown) { cls(c.el, 'ok', true); c.leaving = true; setTimeout(() => { c.leaving = false; show(c, false); }, 420); }
  }
  const due = (c, dt) => { c.t = (c.t || 0) + dt; return c.t < LONG || c.t % AGAIN < BRIEF; };
  function show(c, on) { if (c.leaving || c.shown === on) return; c.shown = on; c.el.hidden = !on; if (on) cls(c.el, 'ok', false); }
  ctx.bus.on('jump', () => { if (performance.now() - hopAt < 250) learn('zipla'); }); // yardımın kendi zıplaması sayılmaz
  ctx.bus.on('trick', t => { if (MOVES.test(t.id)) learn('hareket'); });

  return {
    el,
    /**
     * Kartları kumandaya göre yerleştirir. L: padLayout sonucu, o: ayarlar. Yer varsa düğmenin üstüne, yoksa yanına, o da olmazsa
     * iki başparmağın ortasına konur; ortadayken kartlar sırayla gelir.
     */
    place(L, o) {
      const small = L.h < 380, W = small ? 132 : 152, H = small ? 86 : 98, steer = L.arrows || [L.stick], acts = [...L.sets.ride, ...L.sets.air],
        jump = L.sets.ride.find(p => p.id === 'jump');
      const topOf = l => Math.min(...l.map(p => p.y - p.r)), roof = L.h < 480 ? 128 : L.h * 0.34, [g0, g1] = L.gap;
      low = topOf(steer) - 12 - H < roof; oneByOne = low && g1 - g0 < 2 * W + 48;
      cls(el, 'small', small); el.style.setProperty('--w', W + 'px'); el.style.setProperty('--h', H + 'px');
      for (const c of cards) {
        text(c.label, c.words(o));
        const own = c.at === 'steer', pads = own ? steer : acts, cx = own ? steer.reduce((a, p) => a + p.x, 0) / steer.length : jump.x;
        const left = own === L.right; // kumandası solda
        const x = !low ? clamp(cx - W / 2, L.safe.l + 8, L.w - L.safe.r - W - 8) : oneByOne ? (g0 + g1 - W) / 2 : left ? g0 + 18 : g1 - W - 18;
        const y = low ? L.h - L.safe.b - H - 14 : topOf(pads) - 12 - H;
        if (!low && !own && y < L.safe.t + PLATE) { // üstünde para levhası ya da harita var: düğmelerin iç yanına
          const inner = left ? jump.x + jump.r + 16 : jump.x - jump.r - W - 16;
          put(c, inner, clamp(jump.y - H / 2, L.safe.t + PLATE, L.h - L.safe.b - H - 10), L); c.el.dataset.to = left ? 'left' : 'right'; continue;
        }
        put(c, x, y, L); c.el.dataset.to = !low ? 'down' : left ? 'left' : 'right';
        c.el.style.setProperty('--tip', Math.round(cx - x) + 'px');
      }
    },
    /** Zıpla düğmesi bırakıldı. */
    hop(now) { hopAt = now; },
    /** Her kare. Alt ortada kart varsa true (istem düğmesi yukarı çekilir). */
    update(s, T, dt) {
      const [steer, hop, trick] = cards, ride = s.mode === 'ride';
      if (steer.shown && ride && Math.abs(T.steer) > 0.3 && s.speed > 2 && (turned += dt) > 0.5) learn('yon');
      if (trick.shown) waited += dt;
      // Tek kartlık yer varsa sıra öğreticinin o an istediğinindir, yoksa önce yön
      const turn = !learned('yon'), step = oneByOne && turn ? ctx.missions?.tutorial?.id : null, jump = !learned('zipla'), move = !jump && !learned('hareket');
      const first = !oneByOne ? null : step === 'zipla' && jump ? hop : step === 'hareket' && move ? trick : turn ? steer : null, room = c => !first || first === c;
      show(steer, ride && turn && room(steer) && due(steer, dt)); show(hop, ride && jump && room(hop) && due(hop, dt));
      show(trick, ride && move && room(trick) && (waited < LINGER || !!s.airborne));
      return low && (steer.shown || hop.shown || trick.shown);
    },
    /** Yön kartı kombonun yerinde mi duruyor? */
    get overCombo() { return cards[0].shown && !low; },
    /** Sağdaki kart bildirimlerin yerine taşıyorsa bildirimler sağ kenardan bu kadar içeride durur (px). */
    get aside() { let a = 0; for (const c of cards) if (c.shown && c.aside > a) a = c.aside; return a; },
    /** Ekranda kart var mı? */
    get busy() { return cards.some(c => c.shown); },
    /** Ayarlardan yeniden göster. */
    reset() { for (const t of TIPS) delete done()[KEY(t.id)]; turned = waited = 0; for (const c of cards) c.t = 0; ctx.store.touch(); },
  };
}
