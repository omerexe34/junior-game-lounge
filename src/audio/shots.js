import { sat, clamp } from '../core/math.js';
import { stepSound } from './ride.js';
/** Olay sesleri. Her biri tek başına çağrılabilir (play(ad)); olay bağları en altta. */
const D3 = 146.83, semi = (f, n) => f * Math.pow(2, n / 12), HICAZ = [0, 1, 4, 5, 7, 8, 10, 12, 13, 16, 17, 19, 20, 22, 24], MINOR = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22, 24, 27, 29, 31];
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

export function createShots(M, bus, state) {
  let off = 0; const fan = createFanfare(() => M.ctx.currentTime), later = (name, len, play) => fan(name, len, at => { off = at; try { play(); } finally { off = 0; } });
  const saz = (n, g, at, wet = 0.25, dur = 0) => M.saz('ui', semi(D3, n), g, (at || 0) + off, wet, dur), H = (n, g, rate = 1, at = 0, pan = 0, wet = 0) => M.hit('fx', n, g, rate, at, pan, wet), U = (n, g, rate = 1, at = 0, wet = 0) => M.hit('ui', n, g, rate, at + off, 0, wet);
  let coinT = 0;
  const S = {
    // ---- ara yüz
    click: () => U('tik', 0.2, rr(0.96, 1.04)),
    open: () => U('ac', 0.26, 1, 0, 0.1), close: () => U('kapat', 0.24, 1, 0, 0.08),
    buy: () => { U('kasa', 0.32, 1, 0, 0.12); saz(12, 0.2, 0.16); saz(19, 0.2, 0.26); },
    equip: () => { U('clack', 0.26, 1.15); U('tik', 0.12, 0.8, 0.09); },
    error: () => { saz(6, 0.26, 0, 0.1, 0.09); saz(5, 0.28, 0.12, 0.1, 0.14); U('tahta', 0.12, 0.6, 0.12); },
    money: (n = 100) => { const t = M.ctx.currentTime; if (t - coinT < 0.12) return; coinT = t; const c = clamp(Math.round(Math.log10(Math.max(10, n)) * 1.6) - 1, 1, 6); for (let i = 0; i < c; i++) U('para', 0.17 - i * 0.012, 1 + i * 0.045, i * 0.068, 0.1); },
    level: () => { [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => saz(n, 0.26 + i * 0.015, i * 0.085, 0.35)); for (const n of [0, 7, 12, 16]) saz(n, 0.17, 0.72, 0.4); U('dum', 0.35, 1, 0); U('tek', 0.2, 1, 0.34); U('tek', 0.22, 1, 0.51); U('dum', 0.45, 1, 0.72, 0.2); U('hatO', 0.1, 1, 0.72); },
    combo: (n = 1) => { saz(MINOR[Math.min(n + 1, MINOR.length - 1)], 0.2, 0, 0.2, 0.22); U('tahta', 0.07, 1 + n * 0.05); },
    comboBank: (total = 500) => { const k = clamp(Math.floor(Math.log10(Math.max(10, total)) * 1.5) - 1, 1, 5); for (let i = 0; i < 3 + k; i++) saz(MINOR[i + 2] + 0, 0.15 + i * 0.012, i * 0.038, 0.3); U('para', 0.13, 1.1, 0.14, 0.15); if (k > 2) { U('dum', 0.28, 1, 0.02); U('hatO', 0.05, 1.1, 0.1); } },
    comboLost: () => { saz(7, 0.2, 0, 0.1, 0.12); saz(5, 0.2, 0.1, 0.1, 0.12); saz(1, 0.24, 0.21, 0.25, 0.3); U('tahta', 0.12, 0.5, 0.21); },
    checkpoint: () => { U('zil', 0.2, 1, 0, 0.2); U('zil', 0.17, 1.335, 0.075, 0.25); U('tek', 0.12); },
    door: () => S.checkpoint(),
    countdown: () => { U('tek', 0.38, 0.9, 0, 0.2); U('tahta', 0.2, 0.75); saz(0, 0.22, 0, 0.1, 0.2); },
    go: () => { U('dum', 0.6, 1.05, 0, 0.25); U('hatO', 0.12); for (const n of [0, 7, 12, 19]) saz(n, 0.24, 0.008 * n / 7, 0.3); },
    medalGold: () => { const T = [[0, 0], [4, 0.13], [7, 0.26], [12, 0.39], [7, 0.55], [12, 0.68], [16, 0.81], [19, 0.94]]; for (const [n, t] of T) { saz(n, 0.27, t, 0.35); saz(n + 12, 0.09, t + 0.01, 0.35); } U('dum', 0.45); U('tek', 0.2, 1, 0.26); U('dum', 0.4, 1, 0.39); U('tek', 0.2, 1, 0.55); U('tek', 0.2, 1, 0.68); U('dum', 0.55, 1, 0.94, 0.2); U('hatO', 0.13, 1, 0.94); for (let i = 0; i < 5; i++) U('para', 0.09, 1.2 + i * 0.07, 1.02 + i * 0.07, 0.2); },
    medalSilver: () => { for (const [n, t] of [[0, 0], [4, 0.13], [7, 0.26], [12, 0.42]]) saz(n, 0.27, t, 0.32); U('dum', 0.42); U('tek', 0.2, 1, 0.26); U('dum', 0.42, 1, 0.42, 0.2); U('zil', 0.12, 1.12, 0.44, 0.2); },
    medalBronze: () => { for (const [n, t] of [[0, 0], [5, 0.14], [7, 0.3]]) saz(n, 0.27, t, 0.3); U('dum', 0.4); U('dum', 0.4, 1, 0.3, 0.2); },
    fail: () => { [7, 5, 4, 1, 0].forEach((n, i) => saz(n, 0.24, i * 0.15, 0.25, i < 4 ? 0.2 : 0)); U('dum', 0.4, 0.85, 0.6, 0.2); },
    /** Hicaz tezene: transferin imzası. Zincir uzadıkça bir perde yukarıdan başlar. */
    transfer: (chain = 1) => { const o = Math.min(4, chain - 1); [4, 5, 7, 8, 7, 5, 7, 11].forEach((d, i) => saz(HICAZ[Math.min(d + o - 2, 14)], i === 7 ? 0.34 : 0.21 + (i % 2) * 0.03, i < 7 ? i * 0.072 : 0.56, 0.4, i < 7 ? 0.12 : 0)); saz(HICAZ[7 + o - 2], 0.18, 0.565, 0.4); U('dum', 0.5, 1, 0, 0.15); U('tek', 0.2, 1, 0.216); U('tek', 0.17, 1.1, 0.36); U('dum', 0.55, 1, 0.56, 0.25); U('hatO', 0.09, 1, 0.56); },
    simit: () => { U('citir', 0.42, 1, 0, 0.05); [12, 16, 19, 24].forEach((n, i) => saz(n, 0.15, 0.09 + i * 0.05, 0.35)); U('para', 0.09, 1.3, 0.28, 0.2); },
    milestone: () => { [12, 19, 24, 31].forEach((n, i) => saz(n, 0.18, i * 0.09, 0.4)); U('zil', 0.16, 1.5, 0.3, 0.3); U('tek', 0.15); },
    zone: () => { saz(7, 0.1, 0, 0.5); saz(12, 0.11, 0.16, 0.5); },
    // ---- sürüş
    bell: () => H('bell', 0.4, 1, 0, 0, 0.25),
    jump: (k = 1) => { H('hop', 0.22 + 0.24 * k, rr(0.95, 1.08) + 0.08 * k, 0, 0, 0.06); H('chain', 0.07 * k, 1.1, 0.03); },
    takeoff: (v = 8) => { H('whoosh', 0.06 + 0.16 * sat(v / 16), rr(0.9, 1.1), 0.02, 0, 0.1); H('chain', 0.05 + 0.06 * sat(v / 14), rr(0.95, 1.2), 0.04); },
    /** impact: yüzeye dik hız (m/s). 1-14 arası anlamlı. */
    land: (impact = 5, quality = 'clean', mat = 'stone') => {
      const k = sat(impact / 11); if (k < 0.12) return H('soft', 0.12 + k, rr(0.95, 1.1)); H(k < 0.3 ? 'soft' : 'land', 0.28 + 0.62 * k, rr(0.92, 1.06) * (1.08 - 0.16 * k), 0, 0, 0.14); H('psss', 0.1 + 0.14 * k, rr(0.8, 1), 0.015); H('chain', 0.08 + 0.2 * k, rr(0.9, 1.1), 0.012);
      if (k > 0.2) M.dip(0.75 - 0.45 * k); if (/wood/.test(mat)) H('stepWood', 0.5 * k + 0.1, 0.62); if (/dirt|trail|gravel|sand/.test(mat)) H('stepLoose', 0.25 + 0.4 * k, 0.7, 0.01);
      if (k > 0.62) H('bottom', 0.3 + 0.5 * (k - 0.62) / 0.38, rr(0.94, 1.05), 0.035, 0, 0.12);
      if (quality === 'sketchy') { H('bump', 0.4, rr(0.85, 1), 0.06, 0, 0.1); H('clang', 0.13, 1.25, 0.09, 0, 0.15); H('chain', 0.25, 0.85, 0.12); H('soft', 0.35, 1.1, 0.17); }
    },
    /** Merdivene giriş (hafif rüzgâr), basamakların düze çarptığı yer, her on basamakta bir perde yükselen tel. */
    dropIn: (v = 6) => { H('whoosh', 0.07 + 0.1 * sat(v / 12), rr(0.85, 1), 0, 0, 0.1); H('psss', 0.1, rr(0.75, 0.9), 0.05); }, floor: (v = 4) => { const k = sat(v / 7); H('land', 0.2 + 0.34 * k, rr(1, 1.12), 0, 0, 0.12); H('soft', 0.3 * k, 0.8); H('psss', 0.12 + 0.12 * k, rr(0.8, 0.95), 0.02); H('chain', 0.12 + 0.16 * k, rr(0.9, 1.1), 0.015); },
    tens: (n = 1) => saz([12, 14, 16, 19, 21, 24, 26, 28][Math.min(n, 8) - 1], 0.12, 0, 0.3),
    perfect: () => { saz(19, 0.13, 0.03, 0.45); saz(24, 0.13, 0.1, 0.45); },
    bottomOut: () => H('bottom', 0.7, 1, 0, 0, 0.12),
    bump: (i = 5) => { H('bump', 0.18 + 0.5 * sat(i / 8), rr(0.9, 1.1), 0, 0, 0.12); H('chain', 0.16 * sat(i / 6), 1, 0.02); },
    crash: (impact = 8) => {
      const k = 0.55 + 0.45 * sat(impact / 14); H('body', 0.75 * k, rr(0.92, 1.04), 0, 0, 0.18); H('clang', 0.42 * k, rr(0.85, 1), 0.03, -0.2, 0.3); H('chain', 0.35 * k, 0.85, 0.05);
      let t = 0.16; for (let i = 0; i < 5; i++) { H(i % 2 ? 'clang' : 'bump', (0.34 - i * 0.05) * k * rr(0.7, 1), rr(0.8, 1.35), t, rr(-0.4, 0.4), 0.25); if (i < 3) H('body', (0.42 - i * 0.11) * k, rr(1, 1.2), t + rr(0.03, 0.09), 0, 0.12); t += rr(0.11, 0.24) * (1 + i * 0.2); }
      if (state.helmet) { H('helmet', 0.42 * k, rr(0.92, 1.08), rr(0.12, 0.2), 0.1, 0.1); if (impact > 7) H('helmet', 0.24 * k, rr(1, 1.2), rr(0.5, 0.65), -0.1, 0.1); }
    },
    splash: () => { H('splash', 0.5, 1, 0, 0, 0.1); H('body', 0.3, 0.8); },
    mount: () => { H('clack', 0.3, rr(0.95, 1.05)); H('chain', 0.14, 1.1, 0.05); },
    dismount: () => { H('clack', 0.3, 0.85, 0.08); H('stepHard', 0.2); },
    respawn: () => { H('whoosh', 0.2, 0.8, 0, 0, 0.2); },
    stepHard: (mat = 'stone') => { H(stepSound(mat), 0.6, 0.8); H('soft', 0.45); },
    // ---- çevreden gelenler (life.js ipuçları)
    alkis: (g = 1, pan = 0) => { for (let i = 0; i < 9; i++) H('alkis', g * rr(0.1, 0.24), rr(0.85, 1.2), i * 0.13 + rr(0, 0.08), pan + rr(-0.15, 0.15), 0.3); },
    korna: (g = 1, pan = 0) => { H('korna', 0.24 * g, 1, 0, pan, 0.3); H('korna', 0.24 * g, 1, 0.5, pan, 0.3); }, miyav: (g = 1, pan = 0) => H('miyav', 0.22 * g, rr(0.92, 1.12), 0, pan, 0.2),
    pat: (g = 1, pan = 0) => { H('stepSoft', 0.3 * g, 1.2, 0, pan, 0.1); H('stepHard', 0.25 * g, 1, 0.22, pan, 0.1); }, kanat: (g = 1, pan = 0) => { for (let i = 0; i < 6; i++) H('shaker', 0.09 * g, 0.45, i * 0.085, pan, 0.1); H('marti', 0.13 * g, rr(0.95, 1.1), 0.12, pan, 0.3); },
  };

  // ---- olay bağları
  const last = {}, once = (k, gap) => { const t = M.ctx.currentTime; if (t - (last[k] ?? -9) < gap) return false; last[k] = t; return true; }, UI = { click: S.click, open: S.open, close: S.close, error: S.error, buy: S.buy };
  bus.on('ui', e => { if (e.name === 'buy' ? once('buy', 0.35) : once('ui' + e.name, 0.04)) UI[e.name]?.(); }); bus.on('buy', () => once('buy', 0.35) && S.buy()); bus.on('equip', () => once('equip', 0.12) && !(M.ctx.currentTime - (last.buy ?? -9) < 0.4) && S.equip());
  bus.on('money', e => { if (e.amount > 0) S.money(e.amount); }); bus.on('level', () => later('level', 1.15, S.level));
  bus.on('combo', e => { if (e.state === 'add') once('combo', 0.045) && S.combo(e.items?.length || 1); else if (e.state === 'bank') S.comboBank(e.total); else if (e.state === 'lost') S.comboLost(); });
  bus.on('checkpoint', () => S.checkpoint()); bus.on('countdown', e => (e.n > 0 ? S.countdown() : e.n === 0 && S.go()));
  bus.on('mission', e => { if (e.state === 'fail') S.fail(); else if (e.state === 'start') S.open(); });
  bus.on('result', e => { if (!e.fail) later('mission', e.medal === 'gold' ? 1.3 : 0.75, S[{ gold: 'medalGold', silver: 'medalSilver' }[e.medal]] || S.medalBronze); }); // madalya bitişte değil, sonuç kartında damgayla birlikte çalar
  bus.on('leap', () => S.alkis(0.9)); bus.on('dive', () => S.splash()); bus.on('plume', () => H('splash', 0.34, 0.7, 0, 0, 0.15));
  bus.on('transfer', e => later('transfer', 0.85, () => S.transfer(e.chain || 1))); bus.on('simit', () => later('simit', 0.4, S.simit)); bus.on('milestone', () => later('milestone', 0.6, S.milestone)); bus.on('zone', () => once('zone', 12) && S.zone());
  bus.on('bell', () => S.bell()); bus.on('jump', e => S.jump(e.k ?? 0.5)); bus.on('takeoff', e => S.takeoff(e.vel?.length?.() ?? 8)); bus.on('bump', e => once('bump', 0.1) && S.bump(e.impact));
  bus.on('land', e => { if (e.airTime < 0.12 || e.quality === 'crash') return; S.land(e.impact, e.quality, state.player?.mat); if (e.quality === 'perfect') S.perfect(); });
  bus.on('stairs', e => { if (e.phase === 'in') S.dropIn(e.v); else if (e.phase === 'floor') S.floor(e.v); else if (e.phase === 'tens') S.tens(e.n / 10); });
  bus.on('crash', e => S.crash(e.impact)); bus.on('splash', () => S.splash()); bus.on('respawn', e => once('respawn', 0.3) && !e?.travel && S.respawn()); bus.on('mount', e => (e.on ? S.mount() : S.dismount())); bus.on('step', e => e.hard && S.stepHard(state.player?.mat));
  return S;
}
