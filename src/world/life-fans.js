import { rng, wrap } from '../core/math.js';
import { Color } from 'three';
import { LOOKS, POSES, dyeOf } from './crowd-looks.js';
import { poseFan } from './crowd-pose.js';
/**
 * Yarış seyircisinin canlı kadrosu. Hatların yanında duran donmuş kişiler (kit.fan) kameraya yaklaşınca yerlerini aynı kılıktaki canlısına bırakır: önce donmuş pozunda belirir, oradan harekete geçer; gözden çıkınca ya da
 * uzakta küçülünce yerini geri verir. Her görünümden (LOOKS) tek canlı vardır: yerleşim (town-race.js) ikizleri uzak tuttuğu için bu bütün öbeği canlandırmaya yeter. Çizimi kasabalılarınkiyle birdir.
 */
const SEAT = new Set(['otur', 'otur2', 'otur3', 'oku', 'telefonla', 'sohbet', 'sohbetS', 'saril', 'yaslan', 'arkalan']), SIT = a => SEAT.has(a), CALM = { otur: 'otur3', otur2: 'otur3', otur3: 'otur3' };
/** Parktakiler: elleri dolu ya da birbirine dönük, hep kendi duruşunda kalır; sürücüye yalnız başını çevirir. DOWN: okurken eğik başın payı, bakınca kalkar. FIXED: çalgısı ağzında, başı da oynamaz. */
const OWN = new Set(['oku', 'telefonla', 'sohbet', 'sohbetS', 'saril', 'yaslan', 'arkalan', 'trompet', 'saks', 'gitar', 'puset']), DOWN = { oku: 0.34, telefonla: 0.30, gitar: 0.16, puset: 0.12 }, SIDE = { sohbet: 0.42, sohbetS: -0.42, saril: 0.34, gitar: 0.28 }, FIXED = new Set(['trompet', 'saks']);
/** Büyük harekette ne yapar: eli dolu olan elindekini daha coşkulu sallar, boş olan kollarını kaldırır. */
const CHEER = { alkis: 'kollar', yasla: 'kollar', siper: 'kollar', bel: 'alkis', otur: 'otur2', otur3: 'otur2' }, BUSY = new Set(['tasi', 'film', 'can', 'flama']);
/** Büyük harekete alkış tutan parktakiler. */
const CLAP = new Set(['sohbet', 'sohbetS', 'arkalan', 'yaslan']);
/** near: donmuş kişinin canlandığı, far: gözden çıkmasa da geri döndüğü uzaklık (m); at: kademe sınırları. */
const BEAT = [0.03, 0.013, 0.03, 0.045, 0.09]; // sn: kademeye göre en sık adım (144 Hz telefonda yakındaki iki karede bir)
const REACH = { low: { near: 13, far: 19, at: [4.5, 14] }, mid: { near: 17, far: 24, at: [9, 18] }, high: { near: 24, far: 34, at: [16, 30] } };

/** D: kadro (life-people.js buildFan), crowd: world.seyirci, show(i, on): donmuş kişiyi gizler ya da gösterir. */
const _c = new Color(), _h = [0, 0, 0], half = hex => { _c.set(hex); _h[0] = Math.sqrt(_c.r); _h[1] = Math.sqrt(_c.g); _h[2] = Math.sqrt(_c.b); return _h; };
export function createFans({ D, crowd = [], show, mesh, discs, disc0, sight, say, sound, level }) {
  const r = rng(31), V = REACH[level] || REACH.mid, flat = Math.hypot, sat = x => Math.max(0, Math.min(1, x)), at = LOOKS.map((_, l) => crowd.filter(c => POSES[c.tip][0] === l));
  const W = D.map((d, n) => ({ d, n, l: d.look, c: null, lod: 0, x: 0, y: 0, z: 0, yaw: 0, a: 'rahat', b: 'rahat', mix: 1, t: 0, q: 0, look: 0, nod: 0, cheer: 0, power: 0, fear: 0, whim: 0, on: false, wait: 0, base: '', kid: d.kid ? { x: 0, y: 0, z: 0, yaw: 0, a: 'omuz', b: 'omuz', mix: 1, t: 0, q: 0, look: 0, nod: 0 } : null, seat: d.kid ? { data: mesh.boneData, base: d.base, D: d.fig } : null })); let turn = 0;
  const idle = w => w.n >= api.limit && !OWN.has(w.base || LOOKS[w.l].act); // düşük ayrıntıda yarış seyircisi donuk kalır, parkta oturan yine canlıdır
  const lodOf = (d, was) => (d < V.at[0] * (was > 1 ? 0.9 : 1) ? 1 : d < V.at[1] * (was > 2 ? 0.9 : 1) ? 2 : d < V.at[2] * (was > 3 ? 0.9 : 1) ? 3 : 4);
  function level1(w, lod) { if (lod === w.lod) return; w.lod = lod; mesh.show(w.d.id, lod); if (w.kid) mesh.show(w.d.kid.id, lod); }
  function leave(w) { if (!w.c) return; show(w.c.i, true); w.c = null; level1(w, 0); discs.drop(disc0 + w.n); }
  /** Donmuş pozla aynı yerde, aynı anda (tools/models/poz.mjs t ve q) başlar: yer değiştirdikleri görülmez. */
  function take(w, c) { leave(w); const act = POSES[c.tip][1]; w.c = c; show(c.i, false); mesh.dye(w.d.id, half(dyeOf(c))); w.x = c.x; w.y = c.y; w.z = c.z; w.yaw = c.yaw; w.base = act; w.a = w.b = act; w.mix = 1; w.t = 1.3 + c.tip * 2.17; w.q = 0.75; w.look = w.nod = 0; w.cheer = w.fear = 0; w.whim = r.range(1, 4); w.on = true; w.wait = 1; }
  /** Canlının kime verileceği: uzaklık, resmin ortasından saptıkça artar. Ekranın ortasındaki, kenardaki yakından önce canlanır. */
  const far = (c, cam) => { const dx = c.x - cam.x, dz = c.z - cam.z, d = flat(dx, dz); return d + Math.abs(c.y - cam.y) * 0.5 + (d > 2.5 ? Math.max(0, 0.75 - (dx * api.fx + dz * api.fz) / d) * 9 : 0); };
  function pick(w, cam, cut) {
    let best = null, m = V.near; for (const c of at[w.l]) { const d = far(c, cam); if (d < m) { m = d; best = c; } }
    if (w.c) { const d = flat(w.x - cam.x, w.z - cam.z) + Math.abs(w.y - cam.y) * 0.5, seen = sight.sees(w.x, w.y + 1, w.z, 1.4); if (cut || idle(w) || (seen ? d > V.far : d > 5 && (d > V.near || (best && best !== w.c && m < far(w.c, cam) - 3)))) leave(w); }
    if (!w.c && best && !idle(w)) take(w, best);
  }
  /** Ne yapmak istediği: korku, sevinç, sürücü geçerken kendi tavrı, yoksa sakin duruşu. */
  const want = (w, live) => { if (OWN.has(w.base)) return CLAP.has(w.base) && w.cheer > 0 && w.power > 0.3 ? 'otur' : w.base; const sit = SIT(w.base), busy = BUSY.has(w.base); if (w.fear > 0) return sit ? 'otur3' : busy ? w.base : 'irkil'; if (w.cheer > 0) return busy ? w.base : (w.power > 0.4 && CHEER[w.base]) || w.base; return live || w.on ? w.base : sit ? CALM[w.base] : busy ? w.base : LOOKS[w.l].own; };
  function step(w, P, cam, sp) {
    const dt = w.wait, dx = P.pos.x - w.x, dz = P.pos.z - w.z, d = flat(dx, dz), dc = flat(cam.x - w.x, cam.z - w.z), near = d < 20 && Math.abs(P.pos.y - w.y) < 8, k = 1 - Math.exp(-4 * dt); w.wait = 0;
    w.cheer -= dt; w.fear -= dt; w.whim -= dt; if (w.whim < 0) { w.on = !w.on; w.whim = w.on ? r.range(2.5, 5) : r.range(2, 6); }
    const live = near && sp > 1.6, act = want(w, live); if (w.mix >= 1 && act !== w.b) { w.a = w.b; w.b = act; w.mix = 0; } w.mix = Math.min(1, w.mix + dt * (w.fear > 0 || w.cheer > 0 ? 4.5 : 2.4));
    const q = w.fear > 0 ? 0 : w.cheer > 0 ? 0.6 + 0.4 * w.power : live ? 0.45 + 0.4 * sat(1 - d / 14) : 0.2; w.q += (q - w.q) * k; w.t += dt * (0.8 + 0.45 * w.q);
    const own = OWN.has(w.base), stay = own && !live; const face = near && !stay && !FIXED.has(w.base) && d > 0.6 ? wrap(Math.atan2(dx, dz) - w.c.yaw) : 0, seen = Math.abs(face) < 2.3 ? Math.max(-1.5, Math.min(1.5, face)) : 0, body = own || SIT(w.base) || w.base === 'yasla' ? 0 : seen * 0.4; w.yaw += (body + w.c.yaw - w.yaw) * k * 0.6;
    const side = own && face ? SIDE[w.b] || 0 : 0; w.look += (Math.max(-1.1, Math.min(1.1, seen - side - (w.yaw - w.c.yaw))) - w.look) * k; w.nod += ((face || near && !own ? Math.max(-0.45, Math.min(0.35, -Math.atan2(P.pos.y + 0.9 - w.y - 1.55, Math.max(d, 1.5)))) - (DOWN[w.b] || 0) : 0) - w.nod) * k;
    const film = w.b === 'film' && w.mix > 0.5; if (film) { w.yaw += (w.c.yaw + seen * 0.85 - w.yaw) * k; w.look *= 1 - k; } // telefon tutan bütün gövdesiyle izler
    poseFan(mesh.boneData, w.d.base, w.d.fig, w); if (w.kid) { const c = w.kid; c.yaw = w.yaw; c.t = w.t; c.q = w.cheer > 0 ? 1 : 0.4 + 0.4 * w.q; c.look = w.look * 0.8; c.nod = w.nod; poseFan(mesh.boneData, w.d.kid.base, w.d.kid.fig, c, w.seat); } mesh.touch();
    level1(w, lodOf(dc, w.lod)); discs.cast(disc0 + w.n, w, 1.75 * w.d.scale, 0.3, 1, dc);
  }
  const each = (P, far, high, f) => { let best = null, m = 1e9; for (const w of W) { if (!w.c || Math.abs(w.y - P.pos.y) > high) continue; const d = flat(w.x - P.pos.x, w.z - P.pos.z); if (d > far) continue; f(w, d); if (d < m) { m = d; best = w; } } return best; };
  const api = {
    list: W, limit: W.length, fx: 0, fz: 1, // f: bakışın yatay yönü
    /** Sürücü havada: nefesler tutulur, kollar kalkmaya başlar. */
    gaze(P) { return !!each(P, 24, 14, w => { w.cheer = 0.9 + r() * 0.5; w.power = r.chance(0.4) ? 0.6 : 0.2; }); },
    /** İniş ya da numara: power 0..1. Ses, yanda kasabalı yoksa buradan çıkar (alone). */
    applaud(P, power, alone) { const w = each(P, 28, 11, v => { v.cheer = 2.2 + power * 2 + r(); v.power = Math.min(1, power + r.range(0, 0.35)); v.fear = 0; }); if (!w) return 0; if (alone) sound(power > 0.45 ? 'sevinc' : 'alkis', w.x, w.y + 1, w.z, 0.7 + 0.3 * power); if (alone || r.chance(0.5)) say('alkis', w, !!alone); return 1; },
    pity(P, alone) { const w = each(P, 20, 8, v => { v.fear = 2 + r() * 0.8; v.cheer = 0; }); if (w && alone) say('kaza', w, true); },
    update(dt, P, cam, cut) {
      const sp = flat(P.vel?.x || 0, P.vel?.z || 0); if (cut) for (const w of W) pick(w, cam, true); else for (let i = 0; i < 2 && W.length; i++) { turn = (turn + 1) % W.length; pick(W[turn], cam, false); }
      for (const w of W) if (w.c) { w.wait += dt; if (w.lod < 3 && flat(cam.x - w.x, cam.z - w.z) < 7 || w.wait > BEAT[w.lod]) step(w, P, cam, sp); }
    },
  }; for (const w of W) { mesh.show(w.d.id, 0); if (w.kid) mesh.show(w.d.kid.id, 0); } return api;
}
