import { sat, clamp } from '../core/math.js';
import { CIN } from './bank.js';
import { hardness, looseness, stepSound } from './ride.js';
import { floorOf, kitOf } from './stairs.js';
import { heft } from '../game/impact.js';
/**
 * Olay sesleri. Her biri tek başına çağrılabilir (play(ad)); olay bağları en altta.
 * Ödül sesleri müziğin o anki kipinden çalar (state.note: music.js); müzik yoksa Re dorian.
 */
const D3 = 146.83, semi = (f, n) => f * Math.pow(2, n / 12), PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28], DORIAN = [0, 2, 3, 5, 7, 9, 10];
const plain = (deg, oct = 0) => semi(D3, DORIAN[((deg % 7) + 7) % 7] + 12 * (Math.floor(deg / 7) + oct));
/** Beş perdeli basamak: her kipte birbirine yakışan dereceler (1, 3, 4, 5, 7). n: kaçıncı basamak. */
const climb = n => [0, 2, 3, 4, 6][n % 5] + 7 * Math.floor(n / 5);
const rr = (a, b) => a + Math.random() * (b - a);

/**
 * Ezgi sırası. Bir yarış bitişi aynı anda madalya, seviye ve kilometre taşı doğurur; üst üste çalarsa çorba olur.
 * Aynı anda gelenler önem sırasına dizilir, her biri öncekinin kuyruğunda başlar. Çok geciken çalınmaz, yazısı ekranda zaten var.
 * now(): saniye. add(ad, uzunluk, çal(gecikme)).
 */
const ORDER = ['mission', 'transfer', 'level', 'milestone', 'simit'], LATE = 3.2;
export function createFanfare(now, defer = queueMicrotask) {
  let free = 0, wait = null;
  const flush = () => { const l = wait.sort((a, b) => ORDER.indexOf(a.name) - ORDER.indexOf(b.name)), t = now(), seen = new Set(); wait = null; for (const f of l) { if (seen.has(f.name)) continue; seen.add(f.name); const at = Math.max(0, free - t); if (at > LATE) continue; free = t + at + f.len; f.play(at); } };
  return (name, len, play) => { if (!wait) { wait = []; defer(flush); } wait.push({ name, len, play }); };
}

/** Sokak çalgıcılarının ezgisi (kipin dereceleri; null sustur). Kendi ezgimizdir; perdesini müzikten alır, ikisi çakışmaz. */
const EZGI = [0, 2, 4, null, 5, 4, 2, null, 0, 2, 4, 7, 6, 4, 2, null, 4, 5, 7, null, 6, 5, 4, 2, 1, 2, 4, null, 0, null, null, null];

export function createShots(M, bus, state) {
  let off = 0; const fan = createFanfare(() => M.ctx.currentTime), later = (name, len, play) => fan(name, len, at => { off = at; try { play(); } finally { off = 0; } });
  const note = (deg, oct) => (state.note || plain)(deg, oct), saz = (n, g, at, wet = 0.25, dur = 0) => M.saz('ui', semi(note(0, 0), n), g, (at || 0) + off, wet, dur), H = (n, g, rate = 1, at = 0, pan = 0, wet = 0) => M.hit('fx', n, g, rate, at, pan, wet), U = (n, g, rate = 1, at = 0, wet = 0) => M.hit('ui', n, g, rate, at + off, 0, wet);
  /** Kombo çınlaması: deg kipin derecesi (iki sekizli yukarıda: telefonun çaldığı yer). */
  const cin = (deg, g, at = 0, wet = 0.3, oct = 2) => M.hit('ui', 'cin', g, note(deg, oct) / CIN, at + off, 0, wet);
  /** Aynı karede gelen notalar üst üste binmez, sıraya dizilir: üç hareketlik iniş üç basamak çıkar. İlk nota inişin vuruşuna yer bırakır. */
  let rowT = 0; const row = gap => { const t = M.ctx.currentTime, at = Math.max(0.085, rowT - t); rowT = t + at + gap; return at; };
  const hard = () => hardness(state.bike?.()), loose = () => looseness(state.bike?.()), kit = () => kitOf(floorOf(state.player || {})), lag = v => (state.bike?.()?.geo.wheelbase || 1.15) / Math.max(1.5, v); // arka teker aynı yere bu kadar sonra varır (sn)
  let tune = 0, coinT = 0; const last = {}, once = (k, gap) => { const t = M.ctx.currentTime; if (t - (last[k] ?? -9) < gap) return false; last[k] = t; return true; };
  const S = {
    // ---- ara yüz
    click: () => U('tik', 0.2, rr(0.96, 1.04)),
    open: () => U('ac', 0.26, 1, 0, 0.1), close: () => U('kapat', 0.24, 1, 0, 0.08),
    buy: () => { U('kasa', 0.32, 1, 0, 0.12); saz(12, 0.2, 0.16); saz(19, 0.2, 0.26); },
    equip: () => { U('clack', 0.26, 1.15); U('tik', 0.12, 0.8, 0.09); },
    error: () => { saz(6, 0.26, 0, 0.1, 0.09); saz(5, 0.28, 0.12, 0.1, 0.14); U('tahta', 0.12, 0.6, 0.12); },
    money: (n = 1) => { const t = M.ctx.currentTime; if (t - coinT < 0.12) return; coinT = t; const c = clamp(Math.round(Math.log10(Math.max(10, n * 100)) * 1.6) - 1, 1, 6); for (let i = 0; i < c; i++) U('para', 0.17 - i * 0.012, 1 + i * 0.045, i * 0.068, 0.1); },
    level: () => { [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => saz(n, 0.26 + i * 0.015, i * 0.085, 0.35)); for (const n of [0, 7, 12, 16]) saz(n, 0.17, 0.72, 0.4); U('dum', 0.35, 1, 0); U('tek', 0.2, 1, 0.34); U('tek', 0.22, 1, 0.51); U('dum', 0.45, 1, 0.72, 0.2); U('hatO', 0.1, 1, 0.72); },
    /** Kombonun n. parçası: dizi her parçada bir basamak çıkar. */
    combo: (n = 1) => { const at = row(0.078), d = climb(Math.min(n, 12) - 1); cin(d, 0.2 + 0.008 * Math.min(n, 8), at); M.saz('ui', note(d, 1), 0.12, at, 0.2, 0.2); U('tahta', 0.06, 1 + n * 0.05, at); },
    /** Kombo kasaya girdi: akor aşağıdan yukarı taranır, tepede dolgun kapanır, paralar dökülür. Toplam büyüdükçe daha yukarı çıkar. */
    comboBank: (total = 500) => {
      const k = clamp(Math.floor(Math.log10(Math.max(10, total)) * 1.5) - 1, 1, 5), at = row(0.5), T = [0, 2, 4, 7, 9, 11, 14, 16], n = 3 + k; for (let i = 0; i < n; i++) cin(T[i], 0.17 + 0.02 * i, at + i * 0.042, 0.3);
      const z = at + n * 0.042 + 0.03; for (const d of [T[n - 1], T[n - 1] - 3, T[n - 1] - 5]) cin(d, 0.24, z, 0.45); for (const d of [0, 4, 7]) M.saz('ui', note(d, 1), 0.17, z, 0.35); U('tek', 0.2, 0.9, z, 0.15); if (k > 1) U('dum', 0.24 + 0.05 * k, 1, z); for (let i = 0; i < k; i++) U('para', 0.1, 1.05 + i * 0.06, z + 0.09 + i * 0.062, 0.15); if (k > 3) U('hatO', 0.07, 1.1, z);
    },
    comboLost: () => { saz(7, 0.2, 0, 0.1, 0.12); saz(5, 0.2, 0.1, 0.1, 0.12); saz(1, 0.24, 0.21, 0.25, 0.3); U('tahta', 0.12, 0.5, 0.21); },
    checkpoint: () => { U('zil', 0.2, 1, 0, 0.2); U('zil', 0.17, 1.335, 0.075, 0.25); U('tek', 0.12); },
    door: () => S.checkpoint(),
    /** İyi kalkış: lastik ısırır, ardından kısa bir yükseliş. */
    launch: () => { U('tahta', 0.3, 1.3); saz(4, 0.24, 0.02, 0.12, 0.2); saz(7, 0.26, 0.09, 0.16, 0.3); },
    countdown: () => { U('tek', 0.38, 0.9, 0, 0.2); U('tahta', 0.2, 0.75); saz(0, 0.22, 0, 0.1, 0.2); },
    go: () => { U('dum', 0.6, 1.05, 0, 0.25); U('hatO', 0.12); for (const n of [0, 7, 12, 19]) saz(n, 0.24, 0.008 * n / 7, 0.3); },
    medalGold: () => { const T = [[0, 0], [4, 0.13], [7, 0.26], [12, 0.39], [7, 0.55], [12, 0.68], [16, 0.81], [19, 0.94]]; for (const [n, t] of T) { saz(n, 0.27, t, 0.35); saz(n + 12, 0.09, t + 0.01, 0.35); } U('dum', 0.45); U('tek', 0.2, 1, 0.26); U('dum', 0.4, 1, 0.39); U('tek', 0.2, 1, 0.55); U('tek', 0.2, 1, 0.68); U('dum', 0.55, 1, 0.94, 0.2); U('hatO', 0.13, 1, 0.94); for (let i = 0; i < 5; i++) U('para', 0.09, 1.2 + i * 0.07, 1.02 + i * 0.07, 0.2); },
    medalSilver: () => { for (const [n, t] of [[0, 0], [4, 0.13], [7, 0.26], [12, 0.42]]) saz(n, 0.27, t, 0.32); U('dum', 0.42); U('tek', 0.2, 1, 0.26); U('dum', 0.42, 1, 0.42, 0.2); U('zil', 0.12, 1.12, 0.44, 0.2); },
    medalBronze: () => { for (const [n, t] of [[0, 0], [5, 0.14], [7, 0.3]]) saz(n, 0.27, t, 0.3); U('dum', 0.4); U('dum', 0.4, 1, 0.3, 0.2); },
    fail: () => { [7, 5, 3, 2, 0].forEach((n, i) => saz(n, 0.24, i * 0.15, 0.25, i < 4 ? 0.2 : 0)); U('dum', 0.4, 0.85, 0.6, 0.2); },
    /** Transferin imzası: beş perdeli parlak gitar koşusu, sonunda beşli. Merdivenden merdivene ineninki çalınmaz, orada zincirin sesi vardır (link). */
    transfer: () => { [2, 3, 5, 6, 5, 3, 5, 8].forEach((d, i) => saz(PENTA[d], i === 7 ? 0.34 : 0.21 + (i % 2) * 0.03, i < 7 ? i * 0.072 : 0.56, 0.4, i < 7 ? 0.12 : 0)); saz(PENTA[5], 0.18, 0.565, 0.4); U('dum', 0.5, 1, 0, 0.15); U('tek', 0.2, 1, 0.216); U('tek', 0.17, 1.1, 0.36); U('dum', 0.55, 1, 0.56, 0.25); U('hatO', 0.09, 1, 0.56); },
    /**
     * Zincirin n. halkası: kipin merdiveninden bir basamak yukarı üç nota (önceki basamak, yeni basamak, sekizlisi). Üçüncüden sonra altına davul ve beşli girer, beşinciden sonra zil: her halka öncekinden dolgun.
     * İlk vuruş inişin darbesine biner, notalar ağırlaşan ana yayılır.
     */
    link: (n = 1) => {
      const m = Math.min(n, 11), d = climb(m), at = Math.min(row(0.3), 0.2), g = 0.2 + 0.012 * m; cin(climb(m - 1), g * 0.8, at, 0.4); cin(d, g + 0.05, at + 0.085, 0.5); cin(d + 7, g * 0.6, at + 0.19, 0.6); M.saz('ui', note(d, 1), 0.2, at + 0.085, 0.35, 0.5);
      if (n > 2) { U('dum', 0.32 + 0.02 * m, 1, 0, 0.15); for (const q of [0, 4]) M.saz('ui', note(q, 1), 0.15, at + 0.19, 0.4); U('tek', 0.2, 1, at + 0.085); } if (n > 4) { U('hatO', 0.08, 1, at + 0.19); M.saz('ui', note(d + 4, 1), 0.13, at + 0.19, 0.45); }
    },
    /** Zincir bitti: parası keseye iner. Uzun zincir daha uzun dökülür. */
    linkEnd: (n = 2) => { for (const [i, d] of [4, 2, 0].entries()) cin(d + 7, 0.13, i * 0.07, 0.45); for (let i = 0; i < Math.min(6, n); i++) U('para', 0.09, 1.05 + i * 0.05, 0.2 + i * 0.062, 0.15); },
    simit: () => { U('citir', 0.42, 1, 0, 0.05); [12, 16, 19, 24].forEach((n, i) => saz(n, 0.15, 0.09 + i * 0.05, 0.35)); U('para', 0.09, 1.3, 0.28, 0.2); },
    milestone: () => { [12, 19, 24, 31].forEach((n, i) => saz(n, 0.18, i * 0.09, 0.4)); U('zil', 0.16, 1.5, 0.3, 0.3); U('tek', 0.15); },
    zone: () => { saz(7, 0.1, 0, 0.5); saz(12, 0.11, 0.16, 0.5); },
    // ---- sürüş
    bell: kind => (kind === 'ordek' ? H('vak', 0.5, 1, 0, 0, 0.2) : H('bell', 0.4, kind === 'halka' ? 1.26 : 1, 0, 0, 0.25)), // kind: zilin biçimi (data/ek.js)
    /** Kalkış: lastiklerin yerden kopuşu, ardından açılan rüzgâr. */
    jump: (k = 1) => { H('hop', 0.36 + 0.34 * k, rr(0.96, 1.06), 0, 0, 0.06); H('chain', 0.1 * k * hard(), 1.1, 0.03); H('bez', 0.05 + 0.08 * k, rr(1.1, 1.25), 0.02); },
    takeoff: (v = 8) => { const k = sat((v - 4) / 12); H('devir', 0.04 + 0.26 * k * k, rr(1.1, 1.25), 0.02, 0, 0.12); H('hop', 0.1 + 0.18 * k, rr(0.8, 0.88)); H('chain', 0.04 + 0.05 * k, rr(1, 1.2), 0.05); },
    /**
     * İniş. impact: yüzeye dik hız (m/s; 1-14). Gücü düşüşün enerjisidir (heft): 0,8 m kısa bir "tup", 3 m bütün bedeni sarsan uzun ve pes bir gümlemedir; aradaki fark kulakta da üç dört kattır.
     * Lastikler ezilir (gum), kadro ve zemin vurur (land), öbür teker hemen ardından basar; büyüdükçe süspansiyon tıslar, dibe vurur, sürücü soluğunu bırakır, bisiklet bir kez sekip oturur.
     * seat: merdivene oturan iniş. steps: teker basamağa indi; sekme duyulmaz, arkasını gelen basamaklar anlatır.
     * Tertemiz inişte çınlama (perfect), savruk inişte lastik sürter. Geri kalan her şey o an çekilir, büyük inişte daha derin ve uzun (M.dip).
     */
    land: (impact = 5, quality = 'clean', mat = 'stone', seat = false, steps = seat) => {
      const k = seat ? Math.max(0.3, heft(impact)) : heft(impact), h = hard(), t = 0.026 + 0.03 * k; if (k < 0.07) return H('soft', 0.16 + 1.6 * k, rr(1, 1.12)); M.dip(1 - 0.62 * Math.sqrt(k), 0.09 + 0.16 * k);
      H('soft', 0.1 + 0.26 * k, rr(0.98, 1.06) * (1.08 - 0.2 * k), 0, 0, 0.1); if (k > 0.13) H('land', 0.86 * k, rr(0.98, 1.04) * (1.14 - 0.24 * k), 0, 0, 0.16); H('gum', 0.84 * k, rr(0.96, 1.04) * (1.16 - 0.3 * k), 0.004, 0, 0.12); H('soft', 0.07 + 0.36 * k, rr(0.84, 0.92), t);
      if (h < 0.6) H('pof', 0.06 + 0.4 * k, 0.9, 0.01); else H('takir', (0.04 + 0.32 * k) * loose(), rr(0.85, 1), 0.016); H('chain', (0.02 + 0.26 * k) * (0.5 + 0.5 * h), rr(0.9, 1.1), 0.02);
      if (k > 0.3) { H('psss', 0.04 + 0.26 * k * (1 - 0.6 * h), rr(0.8, 0.95), 0.03); if (!steps) { H('soft', 0.24 * k, rr(1.02, 1.12), 0.2 + 0.05 * k); H('chain', 0.14 * k * h, rr(1, 1.2), 0.21 + 0.05 * k); } } if (k > 0.7) H('bottom', 0.2 + 1.1 * (k - 0.7), rr(0.96, 1.06), 0.03, 0, 0.12); if (k > 0.5 && once('hih', 2.5)) H('hih', 0.05 + 0.16 * k, rr(0.94, 1.08), 0.045);
      if (/wood|metal/.test(mat)) H(kitOf(mat)[2], 0.7 * k + 0.12, 0.8); if (/dirt|trail|gravel|sand|grass/.test(mat)) H('stepLoose', 0.16 + 0.6 * k, 0.7, 0.006);
      if (quality === 'sketchy') { H('surt', 0.5, rr(0.92, 1.05), 0.05, 0, 0.08); H('chain', 0.18, 0.85, 0.12); H('soft', 0.35, 1.15, 0.19); }
    },
    /** Merdivene giriş: önce ön teker düşer, dingil boyu kadar sonra arka. */
    dropIn: (v = 6) => { const k = sat(v / 11), t = lag(v), K = kit(); H(K[0], 0.4 + 0.3 * k, 0.94, 0, 0, 0.1); H('gum', 0.16 + 0.2 * k, 1.2); H(K[2], 0.44 + 0.3 * k, 0.9, t, 0, 0.08); H('gum', 0.14 + 0.18 * k, 1.06, t); if (hard() < 0.6) H('psss', 0.12, rr(0.75, 0.9), 0.05); },
    /** Basamakların düze çarptığı yer: inişin birikmiş hızı iki tekerde birden boşalır, zincir söner. v: düşey hız. */
    floor: (v = 4) => { const k = Math.min(1, 0.22 + heft(v * 1.25)), t = lag(Math.abs(state.player?.speed) || 6), h = hard(); M.dip(1 - 0.5 * Math.sqrt(k), 0.1 + 0.1 * k); H('land', 0.2 + 0.7 * k, rr(0.96, 1.02), 0, 0, 0.12); H('gum', 0.2 + 0.7 * k, rr(0.98, 1.06), 0.003, 0, 0.1); H(kit()[2], 0.2 + 0.6 * k, 0.86, t, 0, 0.1); H('gum', 0.12 + 0.5 * k, 0.9, t, 0, 0.1); H('chain', 0.06 + 0.24 * k * h, rr(0.9, 1.1), t + 0.015); if (h < 0.6) H('psss', 0.12 + 0.16 * k, rr(0.8, 0.95), 0.03); },
    /** Her on basamakta bir basamak yükselen küçük ödül: takırtının üstüne çıkmaz, arkasında çınlar. */
    tens: (n = 1) => { const d = climb(Math.min(n, 9)); cin(d, 0.07); cin(d, 0.035, 0.055, 0.4, 3); },
    /** Merdivene tam oturan iniş, land'in üstüne: iki teker aynı anda basamağa; süspansiyon nefes verir, tek bir tını kalır. Arka arkaya oturdukça tını tırmanır. n 0: tını yok, zincirin sesi çalıyor. */
    seat: (k = 0.5, n = 1) => { const K = kit(); H(K[2], 0.5 + 0.3 * k, 0.76, 0, 0, 0.1); H(K[0], 0.3 + 0.2 * k, 0.84, 0.006, 0, 0.06); H('psss', 0.18 + 0.14 * k, 0.84, 0.045); if (!n) return; const at = row(0.12), d = climb(Math.min(n + 1, 10)); cin(d, 0.24, at, 0.5); cin(d + 7, 0.09, at + 0.05, 0.55); },

    perfect: () => { const at = row(0.16); cin(9, 0.24, at, 0.5); cin(14, 0.27, at + 0.075, 0.55); cin(16, 0.1, at + 0.15, 0.6); },
    bottomOut: () => H('bottom', 0.7, 1, 0, 0, 0.12),
    bump: (i = 5) => { if (i > 3) M.dip(0.7); H('bump', 0.18 + 0.5 * sat(i / 8), rr(0.9, 1.1), 0, 0, 0.12); H('chain', 0.16 * sat(i / 6), 1, 0.02); },
    crash: (impact = 8) => {
      const k = 0.55 + 0.45 * sat(impact / 14); H('body', 0.75 * k, rr(0.92, 1.04), 0, 0, 0.18); H('clang', 0.42 * k, rr(0.85, 1), 0.03, -0.2, 0.3); H('chain', 0.35 * k, 0.85, 0.05);
      let t = 0.16; for (let i = 0; i < 5; i++) { H(i % 2 ? 'clang' : 'bump', (0.34 - i * 0.05) * k * rr(0.7, 1), rr(0.8, 1.35), t, rr(-0.4, 0.4), 0.25); if (i < 3) H('body', (0.42 - i * 0.11) * k, rr(1, 1.2), t + rr(0.03, 0.09), 0, 0.12); t += rr(0.11, 0.24) * (1 + i * 0.2); }
      if (state.helmet) { H('helmet', 0.42 * k, rr(0.92, 1.08), rr(0.12, 0.2), 0.1, 0.1); if (impact > 7) H('helmet', 0.24 * k, rr(1, 1.2), rr(0.5, 0.65), -0.1, 0.1); }
    },
    /** Bisiklet kırıldı. 1: kadroda tok bir çatırtı, jantın çınlaması, sönen lastik; 2: kopuşun şaklaması, dağılan parçalar. */
    kirik: (grade = 1, part = 0) => {
      H('tahta', 0.5, 0.62, 0, 0, 0.12); H('clang', 0.26, 1.75, 0.012, 0.15, 0.4); H('clack', 0.34, 0.72, 0.03); if (grade < 2) { H('psss', 0.3, rr(0.58, 0.68), 0.12, 0.1, 0.1); H('chain', 0.3, 0.8, 0.09); return; }
      H('tahta', 0.7, 0.4, 0.01, 0, 0.3); H('bottom', 0.55, 1.5, 0, 0, 0.2); H('clang', 0.4, 0.62, 0.02, -0.2, 0.45); H('clang', 0.2, 2.3, 0.05, 0.3, 0.5); H('chain', 0.45, 0.75, 0.08, -0.2); H('psss', 0.36, rr(0.5, 0.6), 0.16, part === 1 ? -0.2 : 0.2, 0.15); if (rr(0, 1) < 0.5) H('zil', 0.05, 0.7, 0.1, 0.2, 0.5);
    },
    /** Yuvarlanan, seken parçalar: teker her vuruşta lastiğiyle zıplar, jantı çınlar; ötekiler taşta tıngırdar. */
    parca: (name, g = 0.5, pan = 0) => { if (name === 'wheel') { H('gum', 0.42 * g, rr(0.86, 0.98), 0, pan, 0.1); H('bump', 0.3 * g, rr(1.2, 1.4), 0, pan, 0.1); H('clang', 0.15 * g, rr(1.55, 1.85), 0.006, pan, 0.45); } else if (name === 'soft') H('body', 0.2 * g, 1.7, 0, pan, 0.1); else { H('clang', 0.24 * g, rr(1.1, 1.7), 0, pan, 0.3); H('clack', 0.2 * g, rr(0.8, 1.2), 0.01, pan, 0.1); } },
    splash: () => { H('splash', 0.5, 1, 0, 0, 0.1); H('body', 0.3, 0.8); H('land', 0.3, 0.75); },
    mount: () => { H('clack', 0.3, rr(0.95, 1.05)); H('chain', 0.14, 1.1, 0.05); },
    dismount: () => { H('clack', 0.3, 0.85, 0.08); H('stepHard', 0.2); },
    respawn: () => { H('devir', 0.26, 1.1, 0, 0, 0.2); },
    stepHard: (mat = 'stone') => { H(stepSound(mat), 0.6, 0.8); H('soft', 0.45); },
    // ---- çevreden gelenler (life.js ipuçları)
    /** Çalgıcıların sıradaki sesi (life.js, sekizlik başına bir): önde ezgi, dört seste bir altında pes tel. */
    calgi: (g = 1) => { const i = tune++ % EZGI.length, d = EZGI[i]; if (d !== null) M.saz('fx', note(d, 2), 0.13 * g, 0, 0.35, 0.3); if (i % 4 === 0) M.saz('fx', note([0, 4, 3, 0][(i >> 2) % 4], 0), 0.1 * g, 0, 0.2, 0.4); },
    gec: (g = 1, pan = 0) => H('gec', 0.62 * g, rr(0.9, 1.08), 0, pan, 0.06),
    /** Çevredekiler: alkış; büyük harekette bağırış ve ıslık da; uçuş sürerken tek kişinin "hey"i. */
    alkis: (g = 1, pan = 0) => H('alkis', 0.5 * g, rr(0.94, 1.08), 0.06, pan, 0.3), hey: (g = 1, pan = 0) => H('hey', 0.34 * g, rr(0.95, 1.08), 0, pan, 0.35),
    sevinc: (g = 1, pan = 0) => { S.alkis(g, pan); H('vuu', 0.44 * g, rr(0.95, 1.08), 0.12, pan, 0.35); if (Math.random() < 0.5) H('islik', 0.12 * g, rr(0.95, 1.08), 0.45, pan * 0.5, 0.4); },
    suru: (g = 1, pan = 0) => H('suru', 0.6 * g, rr(0.94, 1.06), 0, pan, 0.15),
    korna: (g = 1, pan = 0) => { H('korna', 0.24 * g, 1, 0, pan, 0.3); H('korna', 0.24 * g, 1, 0.5, pan, 0.3); }, miyav: (g = 1, pan = 0) => H('miyav', 0.22 * g, rr(0.92, 1.12), 0, pan, 0.2),
    pat: (g = 1, pan = 0) => { H('stepSoft', 0.3 * g, 1.2, 0, pan, 0.1); H('stepHard', 0.25 * g, 1, 0.22, pan, 0.1); }, kanat: (g = 1, pan = 0) => { H('suru', 0.34 * g, 0.78, 0, pan, 0.1); H('marti', 0.13 * g, rr(0.95, 1.1), 0.12, pan, 0.3); },
  };

  // ---- olay bağları
  /** Telefon: perdeli kısa bir çift tık; kayıt başlar ve biterken tek yumuşak nota. */
  const phone = { shutter() { M.hit('ui', 'ta', 0.5, 1.7); M.hit('ui', 'clack', 0.3, 1.5, 0.045); }, rec() { M.hit('ui', 'ta', 0.35, 1.3); } };
  const UI = { ...phone, click: S.click, open: S.open, close: S.close, error: S.error, buy: S.buy };
  bus.on('ui', e => { if (e.name === 'buy' ? once('buy', 0.35) : once('ui' + e.name, 0.04)) UI[e.name]?.(); }); bus.on('buy', () => once('buy', 0.35) && S.buy()); for (const k of ['equip', 'fit']) bus.on(k, () => once('equip', 0.12) && !(M.ctx.currentTime - (last.buy ?? -9) < 0.4) && S.equip());
  bus.on('money', e => { if (e.amount > 0) S.money(e.amount); }); bus.on('level', () => later('level', 1.15, S.level));
  bus.on('wheelie', e => { if (e.phase === 'mark') S.combo(e.k + 2); }); bus.on('stoppie', e => { if (e.phase === 'mark') S.combo(e.k + 2); else if (e.phase === 'turn') S.combo(3); }); bus.on('mile', e => { if (e.phase === 'medal') S.checkpoint(); });
  bus.on('combo', e => { if (e.state === 'add') S.combo(e.items?.length || 1); else if (e.state === 'bank') S.comboBank(e.total); else if (e.state === 'lost') S.comboLost(); });
  bus.on('checkpoint', () => S.checkpoint()); bus.on('launch', () => S.launch()); bus.on('countdown', e => (e.n > 0 ? S.countdown() : e.n === 0 && S.go()));
  bus.on('mission', e => { if (e.state === 'fail') S.fail(); else if (e.state === 'start') S.open(); });
  bus.on('result', e => { if (!e.fail) later('mission', e.medal === 'gold' ? 1.3 : 0.75, S[{ gold: 'medalGold', silver: 'medalSilver' }[e.medal]] || S.medalBronze); }); // madalya bitişte değil, sonuç kartında damgayla birlikte çalar
  bus.on('leap', () => S.alkis(0.9)); bus.on('dive', () => S.splash()); bus.on('plume', () => H('splash', 0.34, 0.7, 0, 0, 0.15));
  bus.on('chain', e => { if (e.phase === 'link') { last.link = M.ctx.currentTime; S.link(e.n); } else if (e.money) S.linkEnd(e.n); });
  bus.on('transfer', e => e.link || later('transfer', 0.85, () => S.transfer())); bus.on('simit', () => later('simit', 0.4, S.simit)); bus.on('milestone', () => later('milestone', 0.6, S.milestone)); bus.on('zone', () => once('zone', 12) && S.zone());
  bus.on('bell', e => S.bell(e?.kind)); bus.on('bell-try', e => S.bell(e?.kind)); bus.on('jump', e => S.jump(e.k ?? 0.5)); bus.on('takeoff', e => S.takeoff(e.vel?.length?.() ?? 8)); bus.on('bump', e => once('bump', 0.1) && S.bump(e.impact));
  bus.on('land', e => { if (e.airTime < 0.12 || e.quality === 'crash') return; S.land(e.impact, e.quality, state.player?.mat, !!e.seat, !!(e.seat || state.player?.onStairs)); const link = M.ctx.currentTime === last.link; if (e.seat) S.seat(sat((e.impact - 1) / 6), link ? 0 : e.chain); else if (e.quality === 'perfect' && !link) S.perfect(); });
  bus.on('stairs', e => { if (e.phase === 'in') e.air || S.dropIn(e.v); else if (e.phase === 'floor') S.floor(e.v); else if (e.phase === 'tens') S.tens(e.n / 10); });
  bus.on('crash', e => S.crash(e.impact)); bus.on('kirik', e => S.kirik(e.grade, e.part)); bus.on('parca', e => once('parca' + e.name, 0.05) && S.parca(e.name, e.g, e.pan)); bus.on('splash', () => S.splash()); bus.on('respawn', e => once('respawn', 0.3) && !e?.travel && S.respawn()); bus.on('mount', e => (e.on ? S.mount() : S.dismount())); bus.on('step', e => e.hard && S.stepHard(state.player?.mat));
  return S;
}
