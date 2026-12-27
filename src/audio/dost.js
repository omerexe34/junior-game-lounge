/**
 * Seni çeken arkadaş: ne zaman ağzını açar. Sesi çalmaz, karar verir (sesi konus.js çalar, sözler tools/sozler.js); sınaması sessiz koşar (tests/dost.test.mjs).
 * Spiker değildir: gerçek bir an olunca bir şey söyler, çoğu zaman susar. Aynı anda tek söz; büyük an küçüğü yener, 0,6 sn içinde söylenemeyen söz düşer.
 */
const REST = [0, 3, 12, 28], LATE = 0.6, FRESH = 300, AGAIN = 75; // türüne göre son sözden sonraki en kısa ara (sn), sözün bekleyebileceği süre, bir varyantın yeniden duyulmasını istediğimiz ve en erken duyulabileceği süre
const MINUTE = 3, LOUD = 8, HUSH = 5, HELLO = 90; // dakikada en çok kaç söz (ders, sayım, sonuç ve w >= LOUD olan büyük anlar sayılmaz), arkadaşlarından biri konuştuktan sonra susulan süre, ilk karşılamanın söylenebileceği süre (sn)
/** Sesi olan diller. Öteki dillerde oyuncu ayardan birini seçmezse kimse konuşmaz. */
export const SESLI = ['tr', 'en'];
/** Türler: 0 ders ve sayım (beklemez), 1 yarışın sonucu, 2 gerçek an, 3 laf arasında. ders: "yalnız ders ve yarış" ayarında da duyulur. */
const R = (kind, w, more) => ({ kind, w, p: 1, every: 0, wait: 0.3, hold: LATE, ...more });
/** w: önem. p: söyleme olasılığı. every: aynı durumun en kısa arası (sn). wait: tepkinin gecikmesi (insan görüp söyler). once: açılış başına bir kez. */
export const RULES = {
  acilis: R(1, 6, { wait: 0.8, hold: 6, once: true }), basla: R(2, 2, { wait: 1.2, hold: 3, once: true }),
  pedal: R(0, 9, { once: true, ders: true }), steer: R(0, 9, { once: true, ders: true }), hop: R(0, 10, { wait: 0, once: true, ders: true }), trick: R(0, 10, { wait: 0, once: true, ders: true }), teker: R(0, 9, { wait: 0.1, once: true, ders: true }), oldu: R(0, 4, { wait: 0.9, every: 20, ders: true }),
  buyuk: R(2, 7, { every: 25 }), temiz: R(3, 2, { p: 0.4, every: 70 }), zor: R(2, 4, { every: 45, p: 0.8 }), transfer: R(2, 6, { every: 25, p: 0.8 }), iki: R(2, 5, { every: 40 }), uc: R(2, 7, { every: 40 }), seri: R(2, 7, { every: 30 }), serirekor: R(1, 9, { every: 120 }), hareket: R(2, 6, { every: 40 }),
  hizli: R(3, 3, { every: 120 }), basamak: R(3, 4, { every: 90, p: 0.7, wait: 0.7 }), tekteker: R(2, 5, { every: 45 }),
  dusme: R(2, 6, { wait: 1, every: 18, p: 0.85 }), suya: R(2, 7, { wait: 0.8 }), denize: R(1, 9, { wait: 0.2 }),
  say3: R(0, 20, { wait: 0, hold: 0.15, ders: true }), say2: R(0, 20, { wait: 0, hold: 0.15, ders: true }), say1: R(0, 20, { wait: 0, hold: 0.15, ders: true }), git: R(0, 21, { wait: 0, hold: 0.2, ders: true }),
  sonkapi: R(1, 8, { wait: 0.1, every: 60, ders: true }), rakip: R(2, 5, { every: 60 }), altin: R(1, 11, { wait: 0.5, hold: 1.5, ders: true }), rekor: R(1, 10, { wait: 0.5, hold: 1.5, ders: true }), gumus: R(1, 8, { hold: 1.5, ders: true }), bronz: R(1, 8, { hold: 1.5, ders: true }), kilpayi: R(1, 9, { hold: 1.5, ders: true }), olmadi: R(1, 6, { wait: 0.8, ders: true }),
  dag: R(2, 5, { once: true, hold: 5 }), ocak: R(2, 5, { once: true, hold: 5 }), liman: R(3, 3, { once: true, hold: 5 }), arkadas: R(2, 6, { every: 120, hold: 3 }), yagmur: R(2, 5, { every: 400, hold: 6 }), gece: R(3, 3, { once: true, hold: 20 }), cark: R(3, 2, { every: 90, p: 0.6 }), bekliyor: R(3, 1, { every: 240 }),
};
const DECOR = /^(air|drop|perfect|seat)/; // inişin kendi puanları: havada yapılmış bir hareket değildir
const PLACES = { 'Cresta Peak': 'dag', 'The Quarry': 'ocak', 'The Harbour': 'liman' };
const BIG = { air: 1.25, drop: 5.5, score: 250, steps: 45, fast: 15, near: 0.05, side: 25 }; // uçuş (sn), düşüş (m), hareketlerin puanı, merdiven (basamak), hız (m/s), madalyaya kalan pay, düşen rakibin uzaklığı (m)

/**
 * say(durum, sıra) sözü başlatır, süresini (sn) verir; 0: ses yok. stock(durum): kaç varyantı var. cut(): süren sözü keser. mode(): 'acik' | 'ders' | 'kapali'. quiet(): odadaki bir arkadaş konuşuyor.
 * seen: kalıcı işaretler { has(ad), add(ad) } (ilk karşılama bir kez).
 */
export function createDost({ bus, say, stock, cut = () => {}, mode = () => 'acik', quiet = () => false, seen = null, rand = Math.random }) {
  let now = 0, end = -1e3, last = '', due = null, live = false, lesson = null, greeted = false, race = false, counting = false, fast = 0, still = 0, wet = 0, leapt = -1e3, card = null, first = 0, heard = -1e3, me = null;
  const told = new Map(), at = new Map(), done = new Set(), taught = new Set(), golds = new Set(), lately = []; // sözün, durumun son söylenişi; bu açılışta bir kezlikler; dersi anlatılanlar; altını söylenen hatlar; son sözlerin saatleri
  /** Uzun süredir duyulmamış varyant; hepsi tazeyse önemli an en eskisini söyler (o da yeniyse susar), küçük an hep susar. Ders ve sayım her zaman söylenir. */
  function pick(key, r) {
    const all = Array.from({ length: stock(key) }, (_, i) => i), old = all.filter(i => now - (told.get(key + i) ?? -1e9) >= FRESH); if (old.length) return old[Math.floor(rand() * old.length)];
    if (r.kind === 3 || !all.length) return -1; const i = all.sort((a, b) => told.get(key + a) - told.get(key + b))[0]; return r.kind === 0 || (key + i !== last && now - told.get(key + i) >= AGAIN) ? i : -1;
  }
  function want(key, chance = true) {
    const r = RULES[key], m = mode(); if (m === 'kapali' || (m === 'ders' && !r.ders) || !stock(key) || (r.once && done.has(key)) || now - (at.get(key) ?? -1e9) < r.every || (chance && r.p < 1 && rand() > r.p)) return false;
    if (due && RULES[due.key].w > r.w && now <= due.until) return false; due = { key, from: now + r.wait, until: now + r.wait + r.hold }; return true;
  }
  function speak() {
    if (!due || now < due.from) return; if (now > due.until || now - heard < HUSH) { due = null; return; }
    const { key } = due, r = RULES[key]; if (now < end) { if (r.w < 20 && (r.kind || r.w < 10 || last.startsWith('acilis'))) return; cut(); end = now; } // sayım, "zıpla" ve "havada bir şey yap" süren sözü keser: o an beklemez. İlk karşılamayı yalnız sayım keser
    if (now - end < REST[r.kind]) return; due = null; const small = r.kind > 1 && r.w < LOUD; while (lately.length && now - lately[0] > 60) lately.shift(); if (small && lately.length >= MINUTE) return;
    const i = pick(key, r), s = i < 0 ? 0 : say(key, i); if (!s) return;
    end = now + s; last = key + i; told.set(last, now); at.set(key, now); if (small) lately.push(now); if (r.once) done.add(key); if (key === 'acilis') seen?.add(key);
  }
  const on = (name, f) => bus.on(name, e => { if (live) f(e || {}); });
  on('lesson', e => { if (e.done && taught.has(e.id) && e.id !== 'steer') { taught.delete(e.id); want('oldu'); } });
  on('land', e => {
    if (e.quality === 'crash') return; const big = e.airTime > BIG.air || (e.drop > BIG.drop && e.airTime > 0.8);
    if ((e.tricks || []).reduce((s, q) => s + (DECOR.test(q.id) ? 0 : q.points || 0), 0) >= BIG.score) want('hareket'); else if (e.quality === 'sketchy') { if (e.airTime > 0.6) want('zor'); } else if (big) want('buyuk'); else if (e.quality === 'perfect' && e.airTime > 0.7) want('temiz');
  });
  on('transfer', () => want('transfer'));
  on('chain', e => { if (e.phase === 'link') { if (e.best) want('serirekor'); else if (e.n > 1) want(e.n === 2 ? 'iki' : e.n === 3 ? 'uc' : 'seri'); } });
  on('crash', () => { due = null; want('dusme'); }); on('splash', () => { due = null; want('suya'); }); on('dive', () => { if (now - leapt > 8) want('suya'); }); on('leap', () => { leapt = now; want('denize'); });
  on('stairs', e => { if (e.phase === 'end' && e.n >= BIG.steps && !e.air) want('basamak'); }); on('wheelie', e => { if (e.phase === 'mark' && e.m >= 25) want('tekteker'); });
  on('countdown', e => { if (e.n > 0) { counting = true; if (e.n < 4) want('say' + e.n); } else if (counting) { counting = false; want('git'); } });
  on('checkpoint', e => { if (e.n >= 4 && e.i === e.n - 1 && race) want('sonkapi'); }); on('rival', e => { if (e.type === 'fall' && !(me?.pos && e.pos && Math.hypot(e.pos.x - me.pos.x, e.pos.z - me.pos.z) > BIG.side)) want('rakip'); });
  on('mission', e => {
    if (e.state === 'start') { race = e.kind === 'race'; return; } race = counting = false; if (e.state === 'fail') want('olmadi'); if (e.state !== 'win' || !e.medal && e.before === undefined) return; card = null;
    const better = e.before != null && (e.time != null ? e.time < e.before : e.score > e.before);
    if (e.medal === 'gold' && !golds.has(e.id)) { golds.add(e.id); want('altin'); } else if (better) want('rekor'); else if (e.medal === 'gold') return; else card = e.medal || 'none'; // gümüş, bronz ve kıl payı sonuç hesaplanınca belli olur
  });
  bus.on('result', e => {
    if (!card || !e) return; const a = e.aim, near = a?.at && (e.time ? (e.time - a.at) / a.at : e.score ? (a.at - e.score) / a.at : 1); if (near > 0 && near < BIG.near) want('kilpayi'); else if (card !== 'none') want(card === 'silver' ? 'gumus' : 'bronz'); card = null;
  });
  on('zone', e => PLACES[e.name] && want(PLACES[e.name])); on('net', e => { if (e.what === 'in') want('arkadas'); }); on('simit', () => want('cark'));
  return {
    /** Her karede. s: { on: oyuncu sürüyor (başlık ekranı ve mola değil), lesson: ekrandaki ders, player, wet, hour }. Molada başlamış söz biter, sonuç kartınınki söylenir. */
    update(dt, s) {
      now += dt; me = s.player; if (quiet()) heard = now; if (s.on && !live) live = true; else if (!s.on) { lesson = null; still = 0; if (s.title) live = false; }
      if (s.on) {
        if (!greeted) { greeted = true; first = !!seen && !seen.has('acilis') && stock('acilis') > 0 ? now + HELLO : 0; if (!first) want('basla'); }
        if (first && !due && !s.lesson && !counting && !s.player?.airborne && now - end >= REST[1]) { if (now < first) want('acilis'); if (now >= first || done.has('acilis')) first = 0; } // ilk karşılama derslerin arasında bir boşluk bekler
        if (s.lesson !== lesson) { lesson = s.lesson; if (lesson && RULES[lesson] && !done.has(lesson) && want(lesson)) taught.add(lesson); }
        if (lesson && due?.key === lesson) due.until = now + 0.3; else if (due && due.key !== lesson && taught.has(due.key) && now > due.from) due = null; // ders ekrandayken sözü bekler, ders kapanınca söylenmez
        const P = s.player, v = Math.abs(P?.speed) || 0, ride = P?.mode === 'ride'; fast = ride && !P.airborne && v > BIG.fast ? fast + dt : 0; if (fast > 1.2) { fast = -20; want('hizli'); }
        still = ride && v < 0.4 ? still + dt : 0; if (still > 40) { still = 0; want('bekliyor'); }
        const w = s.wet || 0; if (w > 0.12 && wet <= 0.12 && now > 5) want('yagmur'); wet = w; if ((s.hour >= 20.7 || s.hour < 5) && now > 20 && !done.has('gece') && !due) want('gece');
      }
      speak();
    },
    get talking() { return now < end; }, get due() { return due?.key || ''; },
  };
}

/** Sürücünün kendi sesi, sözsüz: sert pedalda zorlanma, ağır inişte soluk, büyük uçuşta sevinç, düşerken "of", kurtarınca gülme. play(ad, kazanç). Acı yoktur. */
export function createSoluk({ bus, play, rand = Math.random }) {
  let now = 0, push = 0, live = false, high = false; const at = {}, out = (name, g, every) => { if (now - (at[name] ?? -1e3) < every || !live) return; at[name] = now; play(name, g); };
  bus.on('crash', () => out('of', 0.8, 2)); bus.on('land', e => { if (!e || e.quality === 'crash') return; if (e.quality === 'sketchy' && e.airTime > 0.7 && rand() < 0.6) out('gul', 0.5, 60); else if (e.airTime > 0.8 || e.impact > 5) out('inis', Math.min(0.75, 0.35 + e.impact * 0.05), 5); });
  bus.on('result', e => { if (e && (e.fail || e.medal === null || e.medal === 'none')) out('ic', 0.55, 20); });
  return { update(dt, P, on) {
    now += dt; live = on; if (!on || P?.mode !== 'ride') { push = 0; return; }
    if (P.airborne && P.airTime > 0.85) { if (!high) { high = true; if (rand() < 0.7) out('sevinc', 0.7, 40); } } else if (!P.airborne) high = false;
    const v = Math.abs(P.speed) || 0; push = P.pedaling && !P.airborne && v < 7 && (P.pitch > 0.03 || v < 3.5) ? push + dt : Math.max(0, push - dt * 2); if (push > 2.2) { push = 0.4; out('zorla', 0.4, 5); } // yokuşta ya da kalkarken
  } };
}
