import { clamp } from '../core/math.js';
import { hitPad } from './padlayout.js';

/** Havada kaydırma yönü -> hareket. Dört ana yön, akılda kalacak dört hareket; aşağı çaprazlar arkayı o yana savurur (whip). */
export const SWIPES = { up: 'superman', left: 'tailwhip', right: 'barspin', down: 'tabletop', downleft: 'whip:l', downright: 'whip:r' };
/** Çaprazın dilimi: yataydan aşağı doğru açı (derece). HOLD: seçilmiş yön bu kadar taşınca değişir. Sınıra UNSURE'den yakın kaydırmada karar, yol SURE katına çıkana dek beklenir: aceleyle atılan başparmak yanlış harekete başlamasın. */
const SLOPE = [29, 66], HOLD = 9, UNSURE = 7, SURE = 1.45;
/** Kaydırmanın yönü. was: şimdiki yön (yoksa null), d ve least: yolun boyu ve en azı. Karar için erkense was döner. */
export function wayOf(dx, dy, was = null, d = 1, least = 0) {
  const a = Math.atan2(dy, Math.abs(dx)) * 180 / Math.PI, side = dx > 0 ? 'right' : 'left'; if (a < -45) return 'up';
  const diag = was === 'downleft' || was === 'downright', lo = SLOPE[0] + (diag ? -HOLD : was === 'left' || was === 'right' ? HOLD : 0), hi = SLOPE[1] + (diag ? HOLD : was === 'down' ? -HOLD : 0);
  if (!was && d < least * SURE && Math.min(Math.abs(a - lo), Math.abs(a - hi)) < UNSURE) return null;
  return a > hi ? 'down' : a > lo ? 'down' + side : side;
}

const MOVES = Object.values(SWIPES);
const DEAD = 0.06, CURVE = 1.1;       // çubuk: titremeyi yutacak kadar ölü bölge, sonrası neredeyse doğrusal
const PULL = 38, BACK = 14, EASE = 0.65, SLANT = 0.8, FIRM = 24, SOFTEST = 0.45; // px: duran parmak PULL, pedaldan dönen parmak BACK kadar aşağı çekilince fren, bu yolun EASE payına çıkınca bırakır; FIRM: bu kadar daha çekilince tam fren, ilk değdiğinde SOFTEST payı; SLANT: yana kıran parmağın çizdiği yay fren sayılmasın
const PUSH = 14, KEEP = 6, TILT = 0.45, BOW = 0.35; // px: parmak bu kadar ileri itilince pedal, tabana bu kadar yaklaşınca bırakır; TILT: yana kıran parmağın yayı pedal sayılmasın; BOW: aynı yay pedalı bıraktırmasın
const SLACK = 6, DEEP = 52;          // px: çubuğun geriye çekilişi (T.back) bu kadardan sonra 0, burada 1: ön tekerin üstünde arkanın yüksekliğini o söyler (core/double.js)
const AHEAD = 18, EASY = 14, LED = 450;          // px: taban ileri giden parmağın en çok bu kadar gerisinde kalır (geri çekince fren hemen gelsin); pedalda yorulup inen parmağa bırakılan pay; LED (ms): pedaldan yeni dönmüş sayılan süre
const SINK = 1, STEADY = 0.35;      // sn: taban ağır ağır aşağı süzülen eli bu sürede izler; çubuk bu paydan çok yana kırılmışken yerinde durur
const SWIPE = 22, DRAG = 8;           // px: havada yön sayılan kaydırma; dururken bakışa dönen kayma
const AWAY = 26, ASK = 40, DOUBT = [4, 95], SLIDE = [13, 34, 260]; // Zıpla'nın dışına basan parmak bakış da istiyor olabilir. AWAY (px): diskten bu kadar uzağı; ASK (ms): karar için beklenen süre, DOUBT: bu kadar kaymışsa (px) beklemenin uzadığı süre (ms); SLIDE: bakış sayılan kayma (px), SLIDE[2] ms'den uzun basılı ya da inişten sonra dinlenen parmakta istenen
const THINK = 90, TAP = 170, FLICK = 280; // ms: havada basınca yön beklenen süre; dokunuşun ve fiskenin hareketi tuttuğu en kısa süre
const FRESH = 600;                    // ms: bundan önce basılmış parmağın yerdeki kayması yön sayılmaz
const PULSE = 2;                      // kare: basışın T.jump'ta kaldığı süre; hangi sırayla okunursa okunsun bir kez görülür
const LATE = 420, AGAIN = 450;        // ms: kurmalı zıplamada havada / yerde basılı kalan parmağın yeni görevini üstlenmesi
const ARROW_START = 0.3, ARROW_RAMP = 0.22; // ok: dokununca ince ayar, basılı tutunca tam kırma (sn)
const REST = [140, 240], CORE = 0.8;  // ms: Zıpla'dan kayan parmak tek teker diskinin ortasında (yarıçapın CORE payı) yerde, havada bu kadar durunca oraya geçer: sola fiske (Tailwhip) yanından geçip gider
const LEAN = 8, STOP = 24;            // px: küçük disklerin görünmez payı; ötesi zıplamadır. Frenin payı geniştir (aceleyle basan el de tutsun) ama Zıpla'ya yakın olan Zıpla'nındır
const STILL = 7;                      // px: çubuğu elinde tutandan bu kadar çok yol alan parmak onu devralır; avuç içi ve yanlış değen parmak kıpırdamaz
const SOON = 150;                    // ms: inmeden bu kadar önce basılan Zıpla inince geçerlidir (physics.js POP)
const EYE = 250, STAY = 400;          // ms: disk değiştikten sonra gözün geç kaldığı süre; hareket diskinde bekleyen parmağın yerde frene dönmesi
const NONE = { down() {}, move() {}, up() {}, release() {} };
const NEAR = 34;                      // klasikte okların çevresindeki görünmez pay

const soft = v => { const a = (Math.abs(v) - DEAD) / (1 - DEAD); return a <= 0 ? 0 : Math.sign(v) * Math.pow(Math.min(1, a), CURVE); };

/**
 * Parmakları kumandaya çevirir. DOM'a dokunmaz, saate bakmaz (t: ms, dışarıdan gelir). Her parmak ilk işine bağlı kalır:
 *   stick / arrow: yön, pedal (ileri itilen parmak) ve fren (aşağı çekilen parmak) · act: tek eylem, yerde zıplar, havada hareket yapar (job) · teker: tek teker diski; basılıyken ön teker havada durur, zıpla diskine kayan parmak zıplar, havada basılıysa arka tekerin üstüne iner · pad: klasik düğmeler ve "Bin"
 *   look: bakış; ekranın üst bölümüne inen, dururken ya da Zıpla'nın dışından sürüklenen parmak. İkincisi uzaklığı ayarlar · wait: dururken boşluğa değen parmak; sürüklerse bakış olur, bırakırsa zıplatır
 *   ask: sürerken Zıpla'nın dışına inen parmak; bir an sonra zıplatır, sürüklenirse bakıştır. Zıplattıktan sonra da sürüklenirse zıplama geri alınır (T.undo)
 * Zıplama basınca olur: T.jump kısa bir darbedir. Kurmalı düzende (charge) T.jump basılı kalır, bırakınca zıplar.
 *   T.hold: zıplatan parmak hâlâ basılı; boyu o belirler (physics.js SOAR)
 *   T: yazılacak input.touch · look: core/look.js (parmakları olduğu gibi alır) · press(id): bir düğmeye basıldı
 */
export function createFingers({ T, look = NONE, press = () => {} }) {
  const fingers = [];
  /** Çizim için: çubuk tabanı ve topuzu, pedal, fren, basılı eylem, havadaki yön halkasının yeri ve seçilen yön. */
  const view = { stick: false, bx: 0, by: 0, kx: 0, ky: 0, go: false, slow: false, act: false, ways: false, wx: 0, wy: 0, swipe: null };
  let L = null, charge = false, mode = 'ride', air = false, still = false, set = [], turn = 0, ramp = 0, tapUntil = 0, tapTrick = null, now = 0, pop = 0, wake = false, tilt = 0, undo = 0, swapT = -1e9, soonT = -1e9; // soonT: havada basılıp hemen kalkan parmağın basıldığı an

  const arrows = () => (mode === 'walk' ? null : L.arrows); // yürürken dört yön gerekir: oklar yerine çubuk
  /** Parmak artık bakışındır; yolu (px) baştan sayılır, eşik kaybolmaz. */
  const gaze = (f, x = f.x, y = f.y) => { f.role = look.down(f.id, x, y) === false ? '' : 'look'; f.pad = f.job = f.dir = null; f.off = false; };
  /** Zıpla diskinden uzakta mı: oradan sürüklemek bakış olabilir. */
  const away = f => { const p = set.find(q => q.id === 'jump'); return !p || Math.hypot(f.x - p.x, f.y - p.y) > p.r + AWAY; };
  const has = role => fingers.some(f => f.role === role);
  const find = id => fingers.find(f => f.id === id);
  const isMove = f => f.role === 'pad' && f.live && MOVES.includes(f.pad.id) && set.includes(f.pad);
  const steers = f => f.role === 'stick' || f.role === 'arrow';

  /** Parmağın üstünde durduğu disk. pad: çevresindeki pay; büyük diskin payı yoktur, çevresi zaten onundur. */
  function onDisc(f, pad, list = set) {
    let best = null, bd = 0, stop = null, sd = STOP, jd = 1e9; for (let i = 0; i < list.length; i++) { const p = list[i], q = Math.hypot(f.x - p.x, f.y - p.y) - p.r, d = q - (p.id === 'jump' ? 0 : pad); if (d < bd) { bd = d; best = p; } if (p.id === 'jump') jd = q; else if (p.id === 'brake' && pad && q < sd) { sd = q; stop = p; } } return best || (sd < jd ? stop : null);
  }
  const onTeker = f => { const p = onDisc(f, 0); if (p && Math.hypot(f.x - p.x, f.y - p.y) > p.r * CORE) return null; return p?.id === 'teker' ? p : null; };
  /** İki disk arasında kayan parmak: tek tekerden ya da frenden zıplayıp çıkar, zıpladığı parmakla arka tekerin üstüne iner. */
  function across(f) {
    if (f.role !== 'act') {
      const p = set.find(q => q.id === 'jump'); if (!p || Math.hypot(f.x - p.x, f.y - p.y) > p.r + 2) return; f.role = 'act'; f.pad = f.dir = null; f.sx = f.x; f.sy = f.y; f.t = now; f.job = air ? 'trick' : 'jump'; if (!air && !charge) pop = PULSE;
    } else {
      const p = mode === 'ride' && L.halves && onTeker(f); if (!p) { f.over = 0; return; } f.over ||= now; if (now - f.over < REST[+air]) return; f.over = 0; if (air && f.job === 'trick' && f.dir) { tapUntil = Math.max(tapUntil, f.dirT + FLICK); tapTrick = SWIPES[f.dir]; } f.role = 'teker'; f.pad = p; f.job = f.dir = null; // başlamış hareket sürer
    }
  }
  /** Ok yarısında parmağın altındaki düğme: okların üstündeki pedal diski, değilse yakın olan ok. */
  const arrowAt = f => { const A = L.arrows, p = A[2], d = q => Math.hypot(f.x - q.x, f.y - q.y); return p && d(p) < p.r * 1.3 ? p : d(A[0]) < d(A[1]) ? A[0] : A[1]; };
  /** Yeni dokunuşa görev verir. */
  function claim(f) {
    const A = arrows(), low = f.y >= L.zone.y0, ownSide = f.x >= L.zone.x0 && f.x <= L.zone.x1, own = low && ownSide, open = L.halves && mode !== 'walk'; f.role = ''; f.pad = f.dir = f.job = null; f.live = true;
    if (mode === 'crash') wake = true; // düşünce nereye dokunursa dokunsun yeniden sürer
    const p = !open && hitPad(set, f.x, f.y, L.right);
    if (p) { f.role = 'pad'; f.pad = p; press(p.id); return; }
    const on = open && low && mode !== 'crash' && onDisc(f, LEAN); // oyuncu diski öbür yarıya da koymuş olabilir: disk çubuktan önce gelir
    if (on && air && now - swapT < EYE) { const p = onDisc(f, LEAN, L.sets.ride); if (p?.id === 'brake') { f.role = 'pad'; f.pad = p; press(p.id); return; } } // freni görüp basan parmak, disk o anda harekete dönse de frendir: inince tutar
    if (on && on.id !== 'jump') { f.role = on.id === 'teker' ? 'teker' : 'pad'; f.pad = on; press(on.id); return; }
    const a = !on && A && !(open && f.y < L.eyeOwn) && (open ? own && arrowAt(f) : hitPad(A, f.x, f.y, !L.right, NEAR));
    if (a) { f.role = 'arrow'; f.pad = a; return; }
    if (!on && f.y < (ownSide ? L.eyeOwn : L.eye) && mode !== 'crash' && (!open || !air || ownSide || !low)) { gaze(f); return; } // havada zıpla yarısının her yeri harekettir
    if (own && !A && !on) { if (has('stick')) f.spare = true; else { f.role = 'stick'; view.bx = f.x; } return; } // ikinci parmak direksiyonu kapmaz ama sıradadır (rival)
    if (!open) { gaze(f); return; }
    if (!low || own && !on || mode === 'crash') return;
    if (still && !air && !hitPad(set, f.x, f.y, L.right)) { f.role = 'wait'; return; }
    f.off = !on && away(f); if (f.off && !air) { f.role = 'ask'; return; } act(f);
  }
  function act(f) { f.role = 'act'; f.job = air ? 'trick' : 'jump'; if (!air && !charge) pop = PULSE; }
  /** Zıpla'nın dışından basan parmak bakış mı istiyor? Yana kayan, biraz daha çok dikey kayan; uzun basılı duranın eli gezinir, daha çok kayması beklenir. */
  function slid(f) { const dx = Math.abs(f.x - f.sx), dy = Math.abs(f.y - f.sy); return Math.max(dx, dy * 0.7) > (f.role === 'act' && (f.job !== 'jump' || now - f.t > SLIDE[2]) ? SLIDE[1] : SLIDE[0]); }

  /** Yön yarısındaki iki dokunuştan çubuk, çok yol alanındır: avuç içi önce ya da sonra değsin, başparmak kıpırdayınca direksiyon ondadır. */
  function rival(f) {
    const q = fingers.find(o => o.role === 'stick'); if (f.far < (q ? q.far : STILL) + STILL || mode === 'crash' || arrows()) return;
    if (q) { q.role = ''; q.spare = true; q.far = 0; q.x0 = q.x; q.y0 = q.y; } f.role = 'stick'; f.spare = f.go = f.slow = false; f.zero = f.mid = f.y0; view.bx = f.x0;
  }
  function down(id, x, y, t) {
    if (!L) return; up(id); now = t;
    const f = { id, role: '', off: false, pad: null, dir: null, dirT: 0, over: 0, job: null, live: true, slow: false, spare: false, far: 0, x, y, sx: x, sy: y, go: false, goT: -1e9, bar: PULL, zero: y, mid: y, t, x0: x, y0: y }; claim(f); fingers.push(f); sync();
  }
  function move(id, x, y) {
    const f = find(id); if (!f) return false;
    f.x = x; f.y = y; f.far = Math.max(f.far, Math.hypot(x - f.x0, y - f.y0)); if (f.spare) rival(f);
    if (f.role === 'wait' && Math.hypot(x - f.sx, y - f.sy) > DRAG || f.role === 'ask' && slid(f)) gaze(f, f.sx, f.sy);
    else if (f.off && f.role === 'act' && !air && slid(f)) { if (f.job === 'jump') undo = PULSE; gaze(f); pop = 0; sync(); return true; } // geç kaymaya başlayan: zıplama geri alınır
    if (f.role === 'look') { look.move(id, x, y); return false; }
    if (f.role === 'arrow') { const p = arrowAt(f); if ((p.id === 'pedal') !== (f.pad.id === 'pedal')) { f.zero = y; f.go = f.slow = false; } f.pad = p; } else if (f.role === 'act' || f.role === 'teker') { across(f); if (f.role === 'act') swipe(f); } else if (f.role === 'pad') { if (!L.halves || mode === 'walk') slide(f); else if (f.pad.id === 'brake') across(f); else if (isMove(f) && Math.hypot(x - f.sx, y - f.sy) > SWIPE * L.k) { f.role = 'act'; f.job = 'trick'; f.pad = null; swipe(f); } } // hareket diskinden başlayan kaydırma da yön seçer
    sync(); return true;
  }
  function up(id, tap = true) {
    const i = fingers.findIndex(f => f.id === id); if (i < 0) return false; const [f] = fingers.splice(i, 1);
    if (f.role === 'look') { look.up(id, tap); return false; } if (f.role === 'wait' || f.role === 'ask') pop = PULSE;
    if (air && f.job === 'trick' && !f.dir && !f.lift && now - f.t < TAP) soonT = f.t;
    const keep = f.dir ? f.dirT + FLICK : f.t + TAP; if (air && (f.job === 'trick' || isMove(f)) && now < keep) { tapUntil = keep; tapTrick = isMove(f) ? f.pad.id : f.dir ? SWIPES[f.dir] : 'oto'; } // kısa dokunuş ve fiske de hareketi gösterecek kadar sürer
    sync(); return true;
  }
  function release() { fingers.length = 0; turn = ramp = tapUntil = pop = undo = 0; look.release(); wake = false; sync(); }

  /** Eylem parmağının kaydırdığı yön. Merkez parmağın ardından gelir: yön değiştirmek için bütün yolu geri gitmek gerekmez. */
  function swipe(f) {
    const dx = f.x - f.sx, dy = f.y - f.sy, d = Math.hypot(dx, dy), least = SWIPE * L.k, most = least * 1.6; if (d < least) return;
    const dir = wayOf(dx, dy, f.dir, d, least); if (dir && dir !== f.dir) { f.dir = dir; f.dirT = now; }
    if (d > most) { f.sx += dx * (1 - most / d); f.sy += dy * (1 - most / d); }
  }
  /** Klasikte düğmeye basan parmak komşu düğmeye kayabilir; havada düğmeler parmağın altında değişir, yerinde duran parmak hareket seçmiş sayılmaz. */
  function slide(f) {
    const n = hitPad(set, f.x, f.y, L.right, 0); if (!n || n === f.pad || n.id === 'mount' || f.pad.id === 'mount') return;
    if (air && !set.includes(f.pad) && Math.hypot(f.x - f.sx, f.y - f.sy) < SWIPE * L.k) return;
    f.pad = n; f.live = true; press(n.id);
  }

  /** m: 'ride' | 'walk' | 'crash'; a: havada; since: havalanma anı (kurmalı düzende o andan sonra basan parmak zıplamayı değil hareketi ister). Kip değiştiyse true. */
  function setMode(m, a, t, since = t) {
    if (!L || (m === mode && a === air)) return false;
    const was = mode, last = !a && m === 'ride' && fingers.find(f => isMove(f) && t - f.t < THINK), hopped = !a && m === 'ride' && air && t - soonT < SOON; // inerken basılan da sayılır: hareket diski hareketi yeniden ister, zıpla parmağı kalkmış olsa da zıplatır
    if (a !== air) swapT = t; mode = m; air = a; now = t; set = L.sets[m === 'ride' && a ? 'air' : m]; tapUntil = last ? t + 50 : 0; tapTrick = last ? last.pad.id : null; if (hopped) pop = PULSE; soonT = -1e9; if (m !== 'crash') wake = false;
    for (const f of fingers) {
      if (f.role === 'ask') { act(f); f.job = 'jump'; if (a) pop = PULSE; } // karar verilemeden havalandı: basılmıştır (physics.js POP)
      if (f.role === 'act') duty(f, t, since); else if (f.role === 'teker') { if (m !== 'ride') f.role = ''; } else if (f.role === 'wait') f.role = ''; else if (f.role === 'pad') rebind(f, was);
      else if (f.role === 'arrow' && !arrows()) { f.role = has('stick') ? '' : 'stick'; view.bx = f.x; } else if (f.role === 'stick' && arrows()) claim(f);
      if (steers(f)) { const base = was === 'walk' ? f.mid : f.zero; f.mid = f.y; if (m !== was) { f.zero = Math.max(base, f.y); f.slow = false; if (m === 'walk') view.bx = f.x; } } // takla ve yürüyüş dikey sıfırdan, yeniden sürüş frensiz başlar ama ileri itili duran çubuk pedala devam eder; tümsekte havalanmak freni de pedalı da bırakmaz
      if (f.role !== 'act') { f.sx = f.x; f.sy = f.y; f.t = t; }
    }
    sync(); return true;
  }
  /** Eylem parmağının yeni işi: kalkışta basılı duran parmak hemen harekete geçer, inişte dinlenir (yeniden zıplatmaz; inmeden az önce basılmışsa zıplatır) ama bir sonraki uçuşta yine hazırdır. */
  function duty(f, t, since) {
    const on = f.job; if (!air) { f.job = !f.dir && on === 'trick' && !f.lift && now - f.t < SOON ? 'jump' : null; if (f.job && !charge) pop = PULSE; f.lift = false; f.dir = null; f.sx = f.x; f.sy = f.y; f.t = t; return; }
    if (t - f.t > FRESH) { f.dir = null; f.sx = f.x; f.sy = f.y; }
    if (charge && on === 'jump' && f.t <= since) { f.t = t; return; } // kurmayı sürdürüyor
    f.lift = on === 'jump'; f.job = 'trick'; f.dirT = t; f.t = !f.dir && Math.hypot(f.x - f.sx, f.y - f.sy) > SWIPE * L.k * 0.4 ? t : t - THINK; // kaymaya başlamış parmağın yönü beklenir
  }
  /** Kip değişirken basılı duran düğme parmağı (klasik ve yürüyüş). */
  function rebind(f, was) {
    if (f.pad.id === 'teker' && mode === 'ride' && was === 'ride') { f.pad = set.find(p => p.id === 'teker') || f.pad; return; } if (air) { if (L.halves && MOVES.includes(f.pad.id)) f.live = true; return; } // fren, pedal ve zıpla havada da aynı işi sürdürür; hareket diskinde bekleyen parmak yeni uçuşta yine yapar
    if (mode === 'crash') { f.pad = set[0]; f.live = true; return; } // basılı tutan parmak kalkmayı hızlandırır
    if (L.halves && MOVES.includes(f.pad.id)) { f.live = false; return; } const same = set.find(p => p.id === f.pad.id); if (same && was !== 'crash') { f.pad = same; return; }
    const p = hitPad(set, f.x, f.y, L.right, 0); if (p?.id === 'pedal') { f.pad = p; f.live = true; } else f.live = false; // hareketi bırakmadan inen parmak pedalın üstündeyse pedala geçer
  }

  /** Dinlenen el ağır ağır aşağı kayar: taban onu izler, ne fren basılır ne pedal bırakılır. Yana kıran parmakta taban durur; çizilen yay birikip dönüşte pedal ya da fren olmaz. */
  function settle(f, dt) {
    if (f.slow || air || mode !== 'ride' || !L.halves || f.role === 'stick' && Math.abs(f.x - view.bx) > L.reach * STEADY) return false;
    const d = f.y + (f.go ? EASY * L.k : 0) - f.zero; if (d < 0.5) return false; f.zero += d * (1 - Math.exp(-dt / SINK)); return true;
  }
  /** Her kare, girdi okunduktan sonra: zıplama darbesi biter, süresi gelen işler başlar. Bir şey değiştiyse true. */
  function tick(t, dt) {
    now = t; let changed = pop > 0 && !--pop; if (undo > 0 && !--undo) changed = true;
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i]; if (steers(f)) { if (settle(f, dt)) changed = true; continue; }
      if (f.role === 'pad' && !f.live && !air && mode === 'ride' && L.halves && t - f.t > STAY) { const p = onDisc(f, LEAN); if (p?.id === 'brake') { f.pad = p; f.live = changed = true; } } // indikten sonra da kalkmayan parmağın altında artık fren var
      if (f.role === 'ask' && t - f.t >= (Math.max(Math.abs(f.x - f.sx), Math.abs(f.y - f.sy)) > DOUBT[0] ? DOUBT[1] : ASK)) { act(f); changed = true; }
      if (f.over && f.role === 'act') { across(f); if (f.role !== 'act') { changed = true; continue; } }
      if (!charge || f.role !== 'act') continue;
      if (air ? f.job === 'jump' && t - f.t > LATE : mode === 'ride' && !f.job && t - f.t > AGAIN) { f.job = air ? 'trick' : 'jump'; f.sx = f.x; f.sy = f.y; f.dir = null; changed = true; }
    }
    if (leans()) T.steer = tilt; else if (turn && ramp < 1) { ramp = Math.min(1, ramp + dt * L.strength / ARROW_RAMP); T.steer = turn * ramp; }
    if (air) trick(); else if (T.trick && now >= tapUntil) T.trick = null; // THINK ve TAP süreleri işlesin
    if (changed) sync(); return changed;
  }

  /** Parmak aşağı çekildi mi? Tuttuktan sonra yana kırarken de sürer; en alta inmiş parmağın da azıcık kalkması bırakmaya yeter. */
  function pull(f, dx) {
    const d = f.y - f.zero; if (air && !f.slow) return false;
    if (!f.slow) f.bar = now - f.goT < LED ? BACK : PULL; f.slow = d > f.bar * (f.slow ? EASE : 1) * L.k && (f.slow || d > SLANT * Math.abs(dx)); if (f.slow) T.squeeze = Math.max(SOFTEST, Math.min(1, SOFTEST + (1 - SOFTEST) * (d / L.k - f.bar) / FIRM)); if (f.slow && d > L.reach) f.zero = f.y - L.reach; return f.slow;
  }
  /** Parmak ileri itildi mi? İtili tutuldukça sürer. */
  function push(f, dx) {
    const d = f.zero - f.y; if (air) return false; f.go = f.go ? d > KEEP * L.k - BOW * Math.abs(dx) : d > PUSH * L.k && d > TILT * Math.abs(dx);
    if (f.go) f.goT = now; if (d > AHEAD * L.k) f.zero = f.y + AHEAD * L.k; return f.go;
  }
  /** Sürerken çubuğun ya da okun dikeyi: ileri pedal, aşağı fren. -> 1 | 0 | -1 */
  const rise = (f, dx) => (pull(f, dx) ? (f.go = false, -1) : push(f, dx) ? 1 : 0);
  const leans = () => L?.tilt && mode === 'ride' && !air; // eğerek yönlenirken çubuk yalnız pedal ve frendir; havada ve yayan yine dört yön
  /** Parmağın geriye çekilişi (0..1), fren eşiğinden bağımsız. */
  const drawn = f => { const m = Math.min(DEEP, L.reach / L.k - 2); T.back = Math.max(T.back, clamp(((f.y - f.zero) / L.k - SLACK) / (m - SLACK), 0, 1)); };
  function stick(f) {
    const R = L.reach, flat = L.halves && mode === 'ride' && !air; let dx = f.x - view.bx, dy = flat ? 0 : f.y - f.mid; // yerde sağ-sol yön, aşağı fren; havada ve yayan dört yön
    const l = Math.hypot(dx, dy); if (l > R) { const k = 1 - R / l; view.bx += dx * k; f.mid += dy * k; dx -= dx * k; dy -= dy * k; } // taban parmağı izler
    const sy = soft(dy / R); T.steer = leans() ? tilt : soft(dx / R); T.pitch = air || mode === 'walk' ? sy : 0; T.press = !L.halves && !air && mode === 'ride' && sy > 0.65;
    view.kx = dx; view.ky = flat ? clamp(f.y - f.zero, -R, R) : dy; view.by = flat ? f.zero : f.mid; return l;
  }
  function trick() {
    let id = null; view.swipe = null; view.ways = false;
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i]; if (f.role === 'pad') { if (f.live && set.includes(f.pad) && f.pad.id !== 'teker') id = f.pad.id; continue; } if (f.job !== 'trick') continue;
      view.ways = true; view.wx = f.sx; view.wy = f.sy; view.swipe = f.dir; if (f.dir) id = SWIPES[f.dir]; else if (now - f.t >= THINK) id = 'oto';
    }
    T.trick = id || (now < tapUntil ? tapTrick : null);
  }
  /** Parmakların tümünü T'ye yazar. */
  function sync() {
    T.squeeze = 1; T.back = 0; T.ready = null; let pedal = false, brake = false, teker = false, jump = pop > 0 || wake, way = 0, two = 0, pitch = 0, on = false, slow = false, go = false, hold = false; view.act = false; const own = mode === 'ride' && L?.halves;
    for (let i = 0; i < fingers.length; i++) {
      const f = fingers[i], id = f.pad?.id;
      if (f.role === 'stick') { on = true; if (stick(f) > L.reach * 0.92 && mode === 'walk') pedal = true; const r = own ? rise(f, leans() ? 0 : view.kx) : mode === 'ride' && !air && view.ky < -L.reach * TILT ? 1 : 0; if (r < 0) slow = true; else if (r) go = true; if (own) drawn(f); } // yürürken sonuna dayanan çubuk koşturur
      else if (f.role === 'arrow') { if (id === 'pedal') go = true; else { way += id === 'left' ? -1 : 1; two++; } if (air) pitch = soft(clamp((f.y - f.mid) / L.reach, -1, 1)); const r = own && id !== 'pedal' ? rise(f, 0) : 0; if (r < 0) slow = true; else if (r) go = true; if (own && id !== 'pedal') drawn(f); } // okta takla: havada aşağı/yukarı kaydır
      else if (f.role === 'teker') teker = true;
      else if (f.role === 'act') { view.act = true; if (f.job === 'jump' || f.lift) hold = true; if (charge && f.job === 'jump') jump = true; if (!air && f.job && f.dir) T.ready = SWIPES[f.dir]; }
      else if (f.role === 'pad' && f.live) { if (id === 'pedal') pedal = true; else if (id === 'brake') brake = true; else if (id === 'jump') jump = true; else if (id === 'teker') teker = true; }
    }
    if (!on) {
      if (way !== turn) { turn = way; ramp = way ? ARROW_START : 0; }
      T.steer = leans() ? tilt : turn * ramp; T.pitch = pitch; T.press = false; view.kx = view.ky = 0;
    } else turn = ramp = 0;
    view.stick = on; view.slow = slow || two > 1 && !way && L.halves; view.go = go && !view.slow && !T.auto; // iki ok birden: dur
    T.pedal = pedal || view.go; T.brake = brake || view.slow; if (brake) T.squeeze = 1; if (brake && !L?.halves) T.back = 1; T.jump = jump; T.undo = undo > 0; T.hold = hold; T.manual = teker; if (air) trick(); else { T.trick = now < tapUntil ? tapTrick : null; view.swipe = null; view.ways = false; }
  }

  return {
    view, down, move, up, release, setMode, tick,
    /** L: padLayout sonucu; kur: zıplama basılı tutup bırakınca. Yerler değişince eski dokunuşlar geçersizdir. */
    layout(l, controls, kur = controls === 'klasik') { L = l; charge = kur; set = L.sets[mode === 'ride' && air ? 'air' : mode]; release(); },
    /** Takladan sonra: aşağı çekilmiş parmağın o anki yüksekliği yeni sıfırdır, fren basılmaz. İleri itili duran parmak pedala devam eder. */
    level() { for (const f of fingers) if (steers(f)) { f.zero = Math.max(f.zero, f.y); f.slow = false; } sync(); },
    held(id) { for (let i = 0; i < fingers.length; i++) { const f = fingers[i]; if (f.role === 'act' ? id === 'jump' : f.pad?.id === id && f.live) return true; } return false; },
    /** Telefonun eğimi -1..1 (ui/tilt.js). */
    set tilt(v) { tilt = v; }, set still(v) { still = v; }, get set() { return set; }, get arrows() { return L && arrows(); }, get count() { return fingers.length; }, get air() { return air; }, get mode() { return mode; },
  };
}
