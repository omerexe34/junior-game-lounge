// Çizerek tarama: gerçek sayfada dünyanın her yerine sürücü bırakır, oynatır, 0,3 saniyede bir çizdirir ve bozulanı yazar. Yerleri dünyadan okur: yeni harita ya da bisiklet gelince değişmeden koşar.
// Derleme: node tools/build.mjs x.html   Sonra iki tarayıcı yan yana, her biri kendi payını tarar:
//   PAY=1/2 node tools/play.mjs dev/cizim-tara.mjs --size 640x296 --touch --q mid --url x.html      (öteki: PAY=2/2)
// Kaldığı yerden sürer: biten yerler .preview/tara/<derleme>/ altında durur, SURE dolunca çıkar (aynı komut yeniden verilir). Bitince ve her çıkışta özet yazar.
//   IZ=1: her çizimde sürücünün, kameranın yeri de yazılır (YER ile birlikte, bir kusuru izlemek için)
//   SURE=80 sn · TUR=merdiven,ramp,... yalnız o türler · YER='ad;ad*' yalnız bu yerler (* ile biten: böyle başlayanlar) · YENI=1 baştan · RESIM=1 kusurun resmini çeker · ETIKET=ad ayrı kayıt klasörü · OZET=1 taramadan yalnız eldekini özetler
// Yakaladığı: sayfa hatası, sayı olmayan konum, matris ve kemik, GL hatası, bağlam kaybı, 100 ms'den uzun kare, artan ağ, doku ve program, zeminin altı, sıkışma, duvarın içindeki kamera.
import { createHash } from 'node:crypto'; import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs'; import { join } from 'node:path';
const env = process.env, [PART, PARTS] = (env.PAY || '1/1').split('/').map(Number), LIMIT = +(env.SURE || 80) * 1000, KINDS = env.TUR?.split(',');

/** Sayfada: taranacak yerler. { id, tur, x, y, z, yaw, v, t (sn), nasil: sürüş biçimi, ... } */
const plan = () => {
  const g = __game, W = g.world, G = g.ground, L = [], ids = new Set(), PI = Math.PI, r1 = v => Math.round(v * 10) / 10;
  const add = (tur, id, q, more) => { if (tur !== 'gorev' && G.inside(q.x, (q.y ?? G.height(q.x, q.z, 400)) + 0.9, q.z)) return; /* duvarın içinden başlanmaz */ let k = `${tur}:${id}`; for (let n = 2; ids.has(k); n++) k = `${tur}:${id}#${n}`; ids.add(k); L.push({ id: k, tur, x: q.x, y: q.y ?? G.height(q.x, q.z, 400), z: q.z, yaw: q.yaw || 0, v: 0, t: 3, nasil: 'duz', yardim: 'kolay', ...more }); };
  const at = (s, u, w) => ({ x: s.x + s.c * u + s.s * w, z: s.z - s.s * u + s.c * w }); // cismin kendi eksenleri: u yana, w yukarı doğru
  const bos = W.transfers.filter(T => T.bare); // boş duran merdivenler (Maçka): oyuncunun donma bulduğu yer, orada her basamak; ötekilerde dörtte biri
  for (const s of G.solids) {
    if (s.kind === 2) { // merdiven: üç şeritten iniş (yavaş ve hızlı), yandan girme, bisikletle ve yürüyerek çıkış, her basamağa bırakma
      const name = `${r1(s.x)},${r1(s.z)},${r1(s.y0)}`, lanes = s.hw > 1.6 ? [-(s.hw - 0.6), 0, s.hw - 0.6] : [0], long = 2 * s.hd, down = s.yaw + PI;
      for (const u of lanes) for (const v of [2.5, 9]) { const q = at(s, u, s.hd + 1.2), top = G.height(q.x, q.z, s.y1 + 0.6), ok = Math.abs(top - s.y1) < 0.8, p = ok ? q : at(s, u, s.hd - 0.2); add('merdiven', `${name}/${r1(u)}/${v}`, { ...p, y: s.y1 + 0.1, yaw: down }, { v, t: Math.min(9, long / v + 1.6), yardim: u ? 'pro' : 'kolay' }); }
      add('merdiven', name + '/yan', { ...at(s, 0, 0), y: s.y1, yaw: s.yaw + PI / 2 }, { v: 3, t: 2.5, yardim: 'pro' }); { const q = at(s, 0, -s.hd - 2); add('merdiven', name + '/yukari', { ...q, y: s.yLow + 0.4, yaw: s.yaw }, { v: 6, t: 3 }); add('yurume', 'merdiven ' + name, { ...q, y: s.yLow + 0.4, yaw: s.yaw }, { nasil: 'yuru', t: Math.min(9, long / 1.4 + 2) }); }
      const every = bos.some(T => Math.hypot(T.from.x - s.x, T.from.z - s.z) < 45) ? 1 : 4; for (let i = s.steps % every; i < s.steps; i += every) { const w = -s.hd + (i + 0.5) * s.run; add('basamak', `${name}/${i}`, { ...at(s, lanes[i % lanes.length], w), y: s.yLow + (i + 1) * s.rise, yaw: down + (i % 3 - 1) * 0.5 }, { v: 1 + i % 4 * 2, t: 0.7, yardim: i % 2 ? 'pro' : 'kolay' }); }
    } else if (s.kind === 1 && s.hw > 0.4 && s.hd > 0.5) { const n = `${r1(s.x)},${r1(s.z)},${r1(s.y0)}`; for (const d of [L.length % 2 ? 1 : -1]) { const q = at(s, 0, -d * (s.hd + 2.5)); add('rampa', `${n}/${d}`, { ...q, y: Math.min(G.height(q.x, q.z, s.y1 + 1.5), s.y1 + 1), yaw: s.yaw + (d > 0 ? 0 : PI) }, { v: 7, t: 2.6 }); } }
  }
  for (const T of W.transfers) { const a = T.from, run = g.missions.runUp(T.id) || a, yaw = Math.atan2(T.to.x - a.x, T.to.z - a.z); add('transfer', T.id + '/gorev', run, { nasil: 'gorev', gorev: T.id, t: 7 }); for (const [n, v, j] of [['kisa', T.minSpeed * 0.75, 0], ['tam', T.minSpeed + 1, 1], ['uzun', T.minSpeed + 5, 1]]) add('transfer', `${T.id}/${n}`, { ...a, yaw }, { v, t: 3.6, nasil: j ? 'zipla' : 'duz', yardim: 'pro' }); }
  for (const R of W.races) { const P = R.points; P.forEach((q, i) => { if (P[i + 1]) add('hat', `${R.id}/${i}`, { ...q, yaw: Math.atan2(P[i + 1].x - q.x, P[i + 1].z - q.z) }, { v: 7, t: 5, nasil: 'hat', hat: R.id, i: i + 1 }); }); }
  for (const m of g.missions.list) if (m.kind !== 'transfer' && m.type !== 'transfer') add('gorev', m.id, g.missions.startPoint(m.id) || g.missions.rollPoint(m.id) || W.spawn, { nasil: 'gorev', gorev: m.id, t: 12 });
  const spots = [['durak', W.shuttleStops], ['teslim', W.deliveries], ['simit', W.simit], ['puan', W.scoreZones], ['mahalle', W.zones], ['yer', Object.entries(W.places).map(([id, q]) => ({ id, ...q }))], ['avlu', W.yards], ['oturak', (W.oturaklar || []).filter((q, i) => i % 5 === 0).map(q => ({ ...q, x: q.x + Math.sin(q.yaw) * 1.3, z: q.z + Math.cos(q.yaw) * 1.3, y: q.y + 0.4 }))]];
  for (const [n, list] of spots) (list || []).forEach((q, i) => { const id = `${n} ${q.id || q.name || i}`; add('yer', id, { ...q, yaw: q.yaw ?? i * 2.4 }, { v: 4, t: 4, nasil: 'gez', tohum: i + 1 }); if (n === 'oturak') add('oturma', id, q, { nasil: 'otur', t: 9 }); else if (n !== 'simit') add('yurume', id, { ...q, yaw: i * 1.7 }, { nasil: 'yuru', t: 5 }); });
  (W.miles || []).forEach(m => add('yer', 'tek teker ' + m.id, { ...m.pts[0], yaw: Math.atan2(m.pts[1].x - m.pts[0].x, m.pts[1].z - m.pts[0].z) }, { v: 5, t: 8, nasil: 'teker' }));
  W.walkPaths.forEach((p, k) => p.forEach((q, i) => { if (i % 3 === 0) add('yer', `yol ${k}.${i}`, { ...q, yaw: k + i }, { v: 5, t: 3, nasil: 'gez', tohum: k * 31 + i }); }));
  const h = G.hm, x1 = h.x0 + (h.nx - 1) * h.cell, z1 = h.z0 + (h.nz - 1) * h.cell; for (let x = h.x0 + 12, i = 0; x < x1 - 10; x += 14, i++) for (let z = h.z0 + 12, k = 0; z < z1 - 10; z += 14, k++) { const y = G.height(x, z, 400); if (y > 0.4) add('izgara', `${x},${z}`, { x, y, z, yaw: (i * 7 + k * 5) % 13 / 2 }, { v: 6, t: 2.4, nasil: 'gez', tohum: i * 97 + k, yardim: (i + k) % 2 ? 'pro' : 'kolay' }); }
  for (let i = 0; i < 24; i++) { const T = W.transfers[i * 5 % W.transfers.length].from; add('kaza', String(i), { ...T, yaw: T.yaw + i }, { v: 6 + i % 5, t: 6, nasil: 'kaza' }); }
  for (const s of ['garage', 'shop', 'map', 'missions', 'pause', 'settings', 'quick']) add('ekran', s, W.spawn, { nasil: 'ekran', ekran: s, t: 2 }); return L;
};

/** Sayfada: yerleri oynatır. Her yer için { id, kusur: [[ad, ayrıntı]], ms (en uzun güncelleme), konum } döner. */
const play = async ({ list, ms, trace }) => {
  const g = __game, { P, ground: G, renderer: R, camera } = g, gl = R.getContext(), out = [], T0 = performance.now(), DT = 1 / 60, wait = t => new Promise(r => setTimeout(r, t)), REAL = window.__ciz ||= R.render, races = Object.fromEntries(g.world.races.map(r => [r.id, r.points]));
  const count = () => ({ ağ: R.info.memory.geometries, doku: R.info.memory.textures, program: R.info.programs.length }), at = () => [P.pos.x, P.pos.y, P.pos.z].map(v => v.toFixed(2)).join(), odd = m => { for (let i = 0; i < 16; i++) if (!Number.isFinite(m.elements[i])) return true; return false; };
  // Ekran kartı bu bilgisayarda yoktur, bir kare 150 ms sürer: three.js her çizimde baştan sona çalışır, çizim komutları yalnız her yerin ilk ve son çiziminde karta gider
  const mute = window.__sus ||= (() => { const names = ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements'], own = names.map(n => gl[n]), e = gl.getExtension('WEBGL_multi_draw'), multi = e ? Object.keys(Object.getPrototypeOf(e)).filter(n => typeof e[n] === 'function') : [], ownM = multi.map(n => e[n]); return off => { names.forEach((n, i) => { gl[n] = off ? () => {} : own[i]; }); multi.forEach((n, i) => { e[n] = off ? () => {} : ownM[i]; }); }; })();
  /** Ekrandaki her şeyin matrisi sayı mı? Hareketliler her çizimde, bütün sahne her yerin sonunda bakılır. */
  const broken = root => { let bad = null; root.traverse(o => { if (bad) return; if (odd(o.matrixWorld) || o.isInstancedMesh && o.count && odd({ elements: o.instanceMatrix.array })) bad = `${o.type} ${o.name || o.parent?.name || ''}`; else if (o.isSkinnedMesh) for (const b of o.skeleton.bones) if (odd(b.matrixWorld)) { bad = 'kemik ' + b.name; break; } }); return bad; };
  for (const c of list) {
    if (performance.now() - T0 > ms) break; const B0 = performance.now(), kusur = new Map(), fault = (n, d) => { if (!kusur.has(n)) kusur.set(n, d); }, real = g.input.update, was = count(); let worst = 0, inWall = 0, low = 0, t = 0, moved = 0, sx = 0, sz = 0, still = 0, crashed = -1, idx = c.i || 0, seed = (c.tohum || 1) * 7919, steer = 0, next = 0, jump = false, brake = 0, free = 0, drew = 0;
    const rnd = () => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return seed / 0x7fffffff; }, set = o => Object.assign(g.input.state, { steer: 0, pitch: 0, moveY: 0, pedal: false, brake: 0, jump: false, press: false, manual: false, trick: null, run: false, pivot: 0 }, o);
    const to = q => { const a = Math.atan2(q.x - P.pos.x, q.z - P.pos.z) - P.yaw; return Math.max(-1, Math.min(1, -2 * Math.atan2(Math.sin(a), Math.cos(a)))); };
    const drive = () => {
      if (free > 0) { free -= DT; return set({ pedal: true, steer: free > 2 ? 0.8 : -0.8 }); }
      switch (c.nasil) {
        case 'zipla': return set({ pedal: true, jump: t < 0.12 }); case 'teker': return set({ pedal: true, manual: true, pitch: 0.2 }); case 'kaza': return set({ pedal: true, trick: P.airborne ? 'superman' : null, jump: t < 0.4, steer: Math.sin(t * 5) }); case 'yuru': return set({ moveY: 1, run: t % 4 > 2, steer: Math.sin(t) * 0.25, jump: t % 3 < 0.05 });
        case 'hat': { const p = races[c.hat], q = p[idx]; if (q && Math.hypot(q.x - P.pos.x, q.z - P.pos.z) < 5) idx++; return set({ pedal: true, steer: q ? to(q) : 0, jump: P.aim?.on || false }); }
        case 'gez': if (t > next) { next = t + 0.4 + rnd(); steer = rnd() < 0.4 ? 0 : rnd() * 2 - 1; jump = rnd() < 0.2; brake = rnd() < 0.1 ? 1 : 0; } return set({ pedal: !brake, brake, steer, jump: jump && t < next - 0.4 }); case 'otur': case 'ekran': return set({}); default: return set({ pedal: true }); }
    };
    const iz = [], inspect = () => {
      const p = P.mode === 'crash' ? g.avatar.crashView.pos : P.pos; if (trace) iz.push(`${t.toFixed(1)} ${P.mode} bisiklet ${at()} ${P.mode === 'crash' ? 'sürücü ' + [p.x, p.y, p.z].map(v => v.toFixed(2)) : ''} zemin ${G.height(p.x, p.z, p.y + 1.2).toFixed(2)} arazi ${G.terrainY(p.x, p.z).toFixed(2)} kamera ${[camera.position.x, camera.position.y, camera.position.z].map(v => v.toFixed(2))} v ${P.speed.toFixed(1)}`); if (!Number.isFinite(P.pos.x + P.pos.y + P.pos.z + P.yaw + P.vel.x + P.vel.y + P.vel.z)) fault('sayı değil', 'oyuncu'); const deep = P.mode === 'crash' ? G.inside(p.x, p.y + 0.25, p.z) : p.y < G.height(p.x, p.z, p.y + 1.2) - 0.9 && G.inside(p.x, p.y + 0.6, p.z); low = deep ? low + 1 : 0; if (low > 1) fault('yerin altında', `${(G.height(p.x, p.z, p.y + 1.2) - p.y).toFixed(1)} m, ${P.mode}, ${at()}`);
      const b = broken(g.vf) || broken(g.rider.group) || odd(camera.matrixWorld) && 'kamera'; if (b) fault('sayı değil', `${b}, ${at()}`); const e = camera.position; if (!g.ui.screen && !g.seat.on && (G.inside(e.x, e.y, e.z) || e.y < 0)) { if (++inWall > 1) fault('kamera duvarda', `${[e.x, e.y, e.z].map(v => v.toFixed(2))}, sürücü ${at()}`); } else inWall = 0;
    };
    const step = () => { const a = performance.now(); g.frame(DT); const d = performance.now() - a; t += DT; return d; };
    try {
      if (g.tel.up) g.tel.close(); if (g.seat.on) g.seat.stand(); if (g.ui.screen) g.ui.close(); if (g.missions.active) g.missions.abort(); g.missions.result?.(true); g.finale.clear(); g.shots.drop(); if (P.mode !== 'ride') { g.bus.emit('respawn', {}); if (P.mode === 'walk') g.ph.dismount(); }
      if (g.store.data.settings.assist !== c.yardim) g.store.setting('assist', c.yardim); g.ph.clearSafe(); g.ph.place(c.x, c.y + 0.05, c.z, c.yaw, c.v); g.bus.emit('respawn', { travel: true }); g.cam.snap(P); sx = P.pos.x; sz = P.pos.z; g.input.update = drive; R.render = () => {};
      if (c.nasil === 'gorev') { if (g.missions.rollPoint(c.gorev)) { const q = g.missions.rollPoint(c.gorev); g.ph.place(q.x, q.y, q.z, q.yaw, q.v); g.missions.fly(c.gorev); } else g.missions.start(c.gorev); } if (c.nasil === 'yuru') { P.vel.set(0, 0, 0); P.speed = 0; for (let i = 0; i < 10 && !P.grounded; i++) step(); g.ph.dismount(); } if (c.nasil === 'ekran') { g.ui.open(c.ekran); await wait(30); }
      for (let n = 0; t < c.t; n++) {
        const draw = n % 18 === 17; if (draw) { R.render = REAL; mute(drew > 0 && t < c.t - 0.3); } const d = step(); if (draw) { R.render = () => {}; drew++; inspect(); const e = gl.getError(); if (e) fault('GL hatası', '0x' + e.toString(16)); if (gl.isContextLost()) { fault('bağlam koptu', at()); break; } } else if (d > worst) { worst = d; if (d > 100) fault('uzun kare', `${d.toFixed(0)} ms, ${t.toFixed(1)}. sn, ${at()}`); }
        if (c.nasil === 'otur') { if (n === 20 && g.seat.offer) g.seat.prompt.run(); if (t > 6 && g.seat.on) g.seat.stand(); if (n % 30 === 0) await wait(0); }
        if (P.mode === 'crash') { if (crashed < 0) crashed = t; if (t - crashed > 2.5 && t < c.t + 9) { g.ph.respawn(1); g.bus.emit('respawn', {}); crashed = -1; if (c.nasil !== 'kaza') c.t = Math.min(c.t, t + 1); } else if (c.t - t < 0.1) c.t = Math.min(c.t + 0.5, 14); continue; }
        // Sıkışma: pedal çevrilirken yarım metre gitmiyor. Kolayda oyun en geç on saniyede (ikinci kurtarmada) kendisi yola almalıdır; ustada 2,5 saniyede kurtarma düğmesi çıkmalı ve kurtarmalıdır
        if (Math.hypot(P.pos.x - sx, P.pos.z - sz) > 0.5) { sx = P.pos.x; sz = P.pos.z; still = 0; } else if (P.mode === 'ride' && g.input.state.pedal && !g.ui.screen || free > 0) { still += DT; if (c.yardim === 'kolay') { if (still > 1.5) c.t = Math.max(c.t, t + 0.5); if (still > 12) { fault('sıkıştı', at()); break; } } else if (still > 2.5 && !free) { if (!P.stuck) fault('düğmesiz sıkıştı', at()); g.ph.respawn(2); g.bus.emit('respawn', {}); free = 4; c.t = t + 4.5; } else if (still > 5.5) { fault('sıkıştı', at()); break; } }
        if (g.ui.screen && c.nasil !== 'ekran') { if (g.missions.result?.(true), true) g.ui.close(); }
      }
      if (c.nasil === 'ekran') { if (!g.ui.screen) fault('ekran açılmadı', c.ekran); g.ui.close(); for (let i = 0; i < 20; i++) step(); R.render = REAL; step(); }
    } catch (e) { fault('hata', `${e.message.slice(0, 140)} ${(e.stack || '').split('\n').slice(1, 4).map(s => s.trim().replace(/\(?(file|http)\S*\/[^:]*/, '')).join(' < ').slice(0, 220)}, ${at()}`); }
    mute(false); R.render = REAL; g.input.update = real; const b = broken(g.scene); if (b) fault('sayı değil', 'sahnede ' + b); const now = count(), more = Object.keys(now).filter(k => now[k] > was[k]).map(k => `${k} +${now[k] - was[k]}`); if (now.program > was.program) fault('yeni program', `${more} (${R.info.programs.slice(was.program).map(p => p.name).join()})`);
    out.push({ id: c.id, kusur: [...kusur], sure: Math.round(performance.now() - B0), ms: +worst.toFixed(1), n: drew, ...(trace && { iz }), say: now, son: at(), kip: P.mode }); await wait(crashed >= 0 ? 300 : 0); if (kusur.has('bağlam koptu')) break;
  }
  return out;
};

const summary = (dir, log) => {
  const all = new Map(); for (const f of readdirSync(dir).filter(f => f.endsWith('.jsonl'))) for (const l of readFileSync(join(dir, f), 'utf8').split('\n')) if (l) { const o = JSON.parse(l); all.set(o.id, o); } const by = {}, kind = {}, ms = []; for (const o of all.values()) { kind[o.id.split(':')[0]] = (kind[o.id.split(':')[0]] || 0) + 1; ms.push(o.ms); for (const [n, d] of o.kusur) (by[n] ||= []).push([o.id, d]); }
  ms.sort((a, b) => a - b); log(`taranan ${all.size} yer`, JSON.stringify(kind)); log(`en uzun güncelleme: ortanca ${ms[ms.length >> 1]} ms, %99 ${ms[Math.floor(ms.length * 0.99)]} ms, en çok ${ms.at(-1)} ms`); for (const [n, L] of Object.entries(by)) { log(`== ${n}: ${L.length}`); for (const [id, d] of L.slice(0, +(env.COK || 25))) log('  ', id, '|', d); } if (!Object.keys(by).length) log('kusur yok'); return all;
};

export default async h => {
  const url = process.argv[process.argv.indexOf('--url') + 1] || '', stamp = env.ETIKET || createHash('md5').update(existsSync(url) && !url.endsWith('/') ? readFileSync(url) : url).digest('hex').slice(0, 8), dir = join('.preview/tara', stamp), file = join(dir, `${PART}-${PARTS}.jsonl`);
  if (env.YENI) rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true }); if (env.OZET) return void summary(dir, h.log);
  const done = new Set(); if (!env.YER) for (const f of readdirSync(dir).filter(f => f.endsWith('.jsonl'))) for (const l of readFileSync(join(dir, f), 'utf8').split('\n')) if (l) done.add(JSON.parse(l).id);
  const errors = []; h.page.on('pageerror', e => errors.push(e.message.slice(0, 200))); h.page.on('console', m => { if (m.type() === 'error' && !/Failed to load|ERR_/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await h.start(); await h.eval(pix => { const g = __game; g.missions.skipTutorial?.(); g.store.setting('rivals', true); g.pacer.fix(+pix); return g.drawOthers(); /* öteki sürücülerin gölgelendiricileri önceden hazırlansın: oyunda da sürerken değil, onlar kurulurken derlenir */ }, env.PIKSEL || 0.03); await h.eval(async () => { const g = __game; for (let i = 0; i < 400 && !g.others.ready; i++) { g.frame(1 / 60); await new Promise(r => setTimeout(r, 20)); } }); const t0 = Date.now(), all = await h.eval(plan), mine = all.filter((c, i) => i % PARTS === PART - 1 && !done.has(c.id) && (!KINDS || KINDS.includes(c.tur)) && (!env.YER || env.YER.split(';').some(y => c.id === y || y.endsWith('*') && c.id.startsWith(y.slice(0, -1))))); h.log(`${all.length} yer, bu payda kalan ${mine.length}`);
  while (mine.length && Date.now() - t0 < LIMIT) {
    const got = await h.eval(play, { list: mine.slice(0, 40), ms: 6000, trace: !!env.IZ }); mine.splice(0, got.length); if (errors.length) { const id = got.at(-1)?.id; got.at(-1)?.kusur.push(['sayfa hatası', `(${got[0].id} ile ${id} arasında) ` + [...new Set(errors)].join(' | ')]); errors.length = 0; }
    if (env.ZAMAN) h.log('tur', got.length, 'yer', got.reduce((a, o) => a + o.sure, 0), 'ms oyun', Date.now() - t0, 'ms saat'); if (env.IZ) for (const o of got) { h.log(`== ${o.id}`); for (const l of o.iz) h.log('  ', l); } appendFileSync(file, got.map(o => JSON.stringify(o) + '\n').join('')); if (env.RESIM) for (const o of got) if (o.kusur.length) await h.page.screenshot({ path: join(dir, o.id.replace(/[^\w,.-]+/g, '_') + '.png') }); if (got.some(o => o.kusur.some(k => k[0] === 'bağlam koptu'))) break;
  }
  h.log(mine.length ? `KALDI ${mine.length}: aynı komut sürdürür` : 'BİTTİ'); summary(dir, h.log);
};
