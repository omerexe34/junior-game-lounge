import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, smooth, wrap } from '../core/math.js';
import { createPhone, ease } from '../models/phone.js';
import { createLook } from '../core/look.js';
import { createEye } from './telefon-goz.js';
import { LONGEST, createRecorder, frameOf } from './telefon-kayit.js';
import { createStunt } from './telefon-dublor.js';

/**
 * Oyunun içindeki telefon: duran sürücü bisikletten iner, telefonu cebinden çıkarır, resim onun gördüğü olur. Buradaki her şey durumdur; ekranı ui/telefon.js, albümü telefon-album.js çizer ve tutar.
 *   phase: 'off' | 'raise' (dışarıdan görünürken çekilir, kamera camın içine girer) | 'lens' | 'lower'
 * İzlenebilenler: birlikte sürenler ve rakipler (game/others.js list), dublör, kasabalı, kedi, martı. Hepsi aynı kayda okunur: { kind, ref, name, x, y, z (gövdenin ortası), vx, vy, vz, tall }.
 * Kare başına nesne üretilmez. Hiçbir çekim telefondan çıkmaz; paylaşan oyuncudur.
 */
const RAISE = 0.85, LOWER = 0.35, HIGH = 1.5, LOW = 0.62, REACH = 0.4, ARM = 0.8; // sn; m: göz ve çömelme yüksekliği, telefonun gövdeden uzaklığı, öz çekimde kolun boyu
const SEE = 170, HERE = 70, PATIENCE = 12, // m: kimler izlenebilir; telefon kalkarken kendiliğinden dönülecek kadar yakın olan; sn: dublörün modeli en çok bu kadar beklenir
   PHOTO = { low: [1920, 1080], mid: [2560, 1440] }, SMALL = [640, 360]; // fotoğraf; albümdeki küçük resmi
export const thing = () => ({ kind: '', ref: null, name: '', x: 0.5, y: 0.5, z: 0.5, vx: 0.5, vy: 0.5, vz: 0.5, tall: 1.8, fresh: false });
export const READ = {
  rider(q, o) { const r = o.ref, v = r.track.view; if (v.hidden || r.track.shown < 0.05) return false; o.name = r.name; o.x = v.x; o.y = v.y + (v.mode === 'crash' ? 0.4 : v.mode === 'walk' ? 0.92 : 0.74); o.z = v.z; o.vx = v.vx; o.vy = v.vy; o.vz = v.vz; o.tall = 1.65; o.fresh = v.fresh; return true; },
  person(q, o) { const w = o.ref; if (w.gone) return false; move(o, w.x, w.y + 0.95, w.z, q); o.tall = 1.75; return true; }, cat(q, o) { const w = o.ref; move(o, w.x, w.y + 0.16, w.z, q); o.tall = 0.5; return true; }, gull(q, o) { const w = o.ref; move(o, w.x, w.y, w.z, q); o.tall = 0.9; return true; },
};
/** Hızını söylemeyenin hızı yerinden çıkarılır. */
function move(o, x, y, z, dt) { if (dt > 0) { const k = 1 - Math.exp(-8 * dt); o.vx += (clamp((x - o.x) / dt, -9, 9) - o.vx) * k; o.vy += (clamp((y - o.y) / dt, -9, 9) - o.vy) * k; o.vz += (clamp((z - o.z) / dt, -9, 9) - o.vz) * k; } else o.vx = o.vy = o.vz = 0; o.x = x; o.y = y; o.z = z; }

export function createTelefon({ scene, camera, ground, world, sight, life, quality, player: P, ph, input, avatar, cam, bus, view, stage, album, sound, track = null, finish = null, draw, grain = () => 1, others, friends, moveTo, place }) {
  const eye = createEye(), look = createLook(), f = { k: 0.001, low: 0.001, self: 0.001, pitch: 0.001, in: 0 }, mesh = createPhone(avatar.bike.lite); avatar.rider.group.add(mesh); avatar.tel = { f, mesh };
  const stunt = createStunt({ ground, world, sight }), target = thing(), near = thing(), probe = thing(), at = new THREE.Vector3(), was = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), rect = {}, col = {};
  let phase = 'off', t = 0, following = false, seen = false, near0 = false, scan = 0, high = HIGH, reach = REACH, kind = 'photo', rode = false, wanted = false, fov0 = 60, shots = 0, busy = false, held = false, waiting = false, waited = 0, last = null;
  const rec = createRecorder({ sound, track, done: clip => { busy = false; if (clip) keep({ kind: 'video', type: clip.type, w: clip.w, h: clip.h, ms: clip.ms }, clip.blob, clip.poster, clip.tape); } });
  const at0 = (o, k, ref) => { o.kind = k; o.ref = ref; return READ[k](0, o); }, who = () => (target.kind === 'rider' ? target.name : '');
  album.ready.then(() => { last = album.list[0] || null; });

  async function keep(shot, blob, poster, tape) {
    const thumb = await new Promise(ok => poster.toBlob(ok, 'image/jpeg', 0.8)), s = await album.add({ ...shot, thumb, place: place(), who: following ? who() : '' }, blob); if (s) { last = s; shots++; finish?.keep(s.id, tape); } else tape?.drop();
    bus.emit('phone', { what: s ? 'kept' : 'full', kind: shot.kind, id: s?.id, best: !!s && !!finish?.can(s.id) });
  }

  /* ---- İzlenenler ---- */
  function each(fn) {
    for (const q of others()?.list || []) if (q.r) fn('rider', q.r); const W = life.walkers.list; for (let i = 0; i < W.length; i++) if (W[i].lod) fn('person', W[i]);
    const C = life.cats?.cats; if (C) for (let i = 0; i < C.length; i++) fn('cat', C[i]); const G = life.gulls?.gulls; if (G) for (let i = 0; i < G.length; i++) fn('gull', G[i]);
  }
  /** En yakın sürücü: çerçevede olmasa da adı önerilir. */
  function nearest() { let best = null, bd = SEE; for (const q of others()?.list || []) if (q.r && at0(probe, 'rider', q.r)) { const d = Math.hypot(probe.x - at.x, probe.y - at.y, probe.z - at.z); if (d < bd) { bd = d; best = q.r; } } near0 = !!best && at0(near, 'rider', best); }
  /** Sürücü hâlâ burada mı? Bir an görünmeyen (ışınlanan) burada sayılır; bağlantısı kopup dönenin kaydı yenidir, kimliğinden tanınır. */
  function around(ref) { const L = others()?.list; if (L && Math.hypot(target.x - at.x, target.y - at.y, target.z - at.z) < SEE * 1.3) for (let i = 0; i < L.length; i++) if (L[i].r === ref || ref.id != null && L[i].r.id === ref.id) { target.ref = L[i].r; return true; } return false; }
  function follow(k, ref) { target.name = ref.name || ''; seen = at0(target, k, ref); if (!seen && ref !== stunt.rider) return false; /* dublör daha belirmemiş olabilir */ eye.lose(); following = true; bus.emit('phone', { what: 'follow', name: target.name }); return true; }

  /* ---- Çıkarma, kaldırma ---- */
  /** Göz yüksekliği; bankta oturan (game/oturma.js) daha alçaktan çeker. */
  const level = () => (view.seat ? view.seat.h + 0.72 : HIGH);
  function open() {
    if (phase !== 'off' || !can()) return false; rode = P.mode === 'ride'; const yaw = P.yaw; if (rode && !ph.dismount()) return false; P.yaw = yaw; eye.self = false; eye.start(yaw, -0.03); high = level(); t = 0; phase = 'raise'; wanted = true; following = false; fov0 = camera.fov; scan = 0; bus.emit('phone', { what: 'up' });
    nearest(); if (near0 && Math.hypot(near.x - P.pos.x, near.z - P.pos.z) < HERE) { const a = Math.atan2(near.x - P.pos.x, near.z - P.pos.z); eye.yaw = eye.lookYaw = a; eye.pitch = eye.lookPitch = clamp(Math.atan2(near.y - P.pos.y - level(), Math.hypot(near.x - P.pos.x, near.z - P.pos.z)), -0.7, 0.5); } return true; // arkadaş nerede ise telefon oraya kalkar
  }
  function close() { if (phase === 'off' || phase === 'lower') return; rec.stop(); look.release(); wanted = false; phase = 'lower'; t = 0; following = false; eye.self && eye.turn(false); cam.snap(P); if (stunt.on) endStunt(); bus.emit('phone', { what: 'down' }); }
  function off() { phase = 'off'; f.k = f.low = f.self = 0; mesh.visible = false; view.star = null; view.zoom = 1; world.setZoom?.(1); if (rode && P.mode === 'walk') ph.dismount(); rode = false; }
  const can = () => P.mode === 'walk' ? P.grounded : P.mode === 'ride' && P.grounded && Math.abs(P.speed) < 1;

  /* ---- "Ride for me" ---- */
  /** Dublör odadakilerin yanına katılır: arkadaşlar o atlarken kaybolmaz. */
  let crowd = null; const both = { room: true, get riders() { return crowd ||= new Map(friends?.()).set(stunt.rider.s, stunt.rider); } }; bus.on('net', () => { crowd = null; }); // biri girip çıkınca yeniden sayılır
  let asked = false; async function ride() {
    if (asked) return; const q = stunt.pick(P.pos); if (!q) return bus.emit('phone', { what: 'nojump' }); asked = true; const crew = await others(true).catch(() => null); asked = false; if (!crew || !wanted) return; const go = () => {
      if (!wanted) return; // perde inerken telefon cebe girdi
      crowd = null;
      stunt.start(q.jump); waiting = true; waited = 0; /* modeli kurulana dek yola çıkmaz */ bus.emit('net', { what: 'dublor' }); follow('rider', stunt.rider); eye.yaw = Math.atan2(q.jump.from.x - P.pos.x, q.jump.from.z - P.pos.z); eye.pitch = 0.05;
    };
    if (q.move) moveTo(q.move, go); else go();
  }
  /**
   * Banktan izlenen gösteri (game/oturma.js): dublör, oturanın en iyi gördüğü atlayışı yapar; kimse yerinden oynamaz. e: göz; memo { perches, list, view }: aranan yer oturakta saklanır.
   * Dönen söz: { ref: izlenecek sürücü, perch, post } ya da null.
   */
  async function show(e, still, memo) {
    if (asked || stunt.on) return stunt.on ? { ref: stunt.rider, perch: null, post: null } : null; asked = true; if (memo.view === undefined) { const W = stunt.views({ x: e.x, y: e.y, z: e.z }, memo.perches, memo.list); for (;;) { const r = W.next(); if (r.done) { memo.view = r.value; break; } if (!still()) { asked = false; return null; } await new Promise(f => setTimeout(f)); } }
    const V = memo.view, crew = V && await others(true).catch(() => null); asked = false; if (!crew || !still()) return null; crowd = null; stunt.start(V.jump, true); waiting = true; waited = 0; bus.emit('net', { what: 'dublor' }); return { ref: stunt.rider, perch: V.perch, post: V.post || null };
  }
  function endStunt() { stunt.stop(); view.hurry = waiting = false; if (target.ref === stunt.rider) following = false; bus.emit('net', { what: 'dublor' }); }

  /* ---- Çekim ---- */
  /** Fotoğraf: ekrandakinden çok pikselle ve örnekle, üstünde hiçbir yazı olmadan yeniden çizilir (stage.photo). Sonunda ekrandaki resim de yeniden çizilir: doğrudan yolda tuvalde son karo kalmasın. */
  function photo() {
    if (busy) return; busy = true; bus.emit('phone', { what: 'photo' }); const [w, h] = PHOTO[quality.level] || PHOTO.mid, a = camera.aspect, g = camera.fov; frameOf(innerWidth, innerHeight, rect); camera.aspect = 16 / 9; camera.fov = 2 * Math.atan(Math.tan(g / 114.592) * rect.h / innerHeight) * 57.2958; camera.updateProjectionMatrix();
    const cv = stage.photo(w, h, draw, camera, grain(w * h / 1e6)); camera.aspect = a; camera.fov = g; camera.updateProjectionMatrix(); if (!stage.late) draw(); const small = document.createElement('canvas'), q = small.getContext('2d'); [small.width, small.height] = SMALL; q.imageSmoothingQuality = 'high'; q.drawImage(cv, 0, 0, ...SMALL);
    cv.toBlob(async b => { cv.width = cv.height = 0; if (b) await keep({ kind: 'photo', type: b.type, w, h, ms: 0 }, b, small); busy = false; }, 'image/jpeg', 0.94);
  }
  function shutter() { if (phase !== 'lens') return; if (kind === 'photo') return photo(); if (rec.on) return stop(); if (busy) return; if (album.room.full && !album.list.some(s => s.kept)) return bus.emit('phone', { what: 'full', kind }); if (rec.start({ left: album.free })) { busy = true; bus.emit('phone', { what: 'rec' }); } else bus.emit('phone', { what: 'norec' }); }
  function stop() { if (!rec.on) return; rec.stop(); bus.emit('phone', { what: 'cut' }); }

  /** İzlenen, çekilen resimde ne kadar iyi duruyor: 0 görünmüyor, 1 büyük ve ortada; havadaysa daha iyi. */
  const spotted = {}; function score() { if (!following || !seen) return 0; const m = tel.mark(target, spotted, 1, 1); return m.on ? Math.min(m.s, 0.75) * Math.max(0, 1 - Math.abs(m.x - 0.5) * 1.6) * Math.max(0, 1 - Math.abs(m.y - 0.5) * 1.4) * (target.ref.track?.view.air ? 1.6 : 1) : 0; }

  /* ---- Her kare ---- */
  /** Objektifin yeri (at): gövdenin önünde, bakışın yönünde; duvara girmez. Öz çekimde kolun ucunda. */
  function stand(dt) {
    const S = view.seat, o = S || P.pos, low = eye.zoom < 0.8 && !eye.self && !S ? 1 : 0; high = damp(high, low ? LOW : level(), 6, dt); const walk = P.walk.speed || 0, y0 = P.pos.y + high;
    if (eye.self) { const c = Math.cos(eye.lookPitch); at.set(o.x - Math.sin(eye.lookYaw - 0.2) * c * ARM, y0 + 0.1 - Math.sin(eye.lookPitch) * ARM, o.z - Math.cos(eye.lookYaw - 0.2) * c * ARM); } else { reach = damp(reach, REACH, 5, dt); at.set(o.x + Math.sin(eye.lookYaw) * reach, y0, o.z + Math.cos(eye.lookYaw) * reach); }
    ground.collide(at.x, at.z, 0.2, at.y - 0.12, at.y + 0.12, col); if (col.hit) { if (!eye.self) reach = Math.max(0, reach - Math.hypot(col.x - at.x, col.z - at.z)); at.x = col.x; at.z = col.z; } at.x += Math.cos(eye.lookYaw) * eye.dx; at.z -= Math.sin(eye.lookYaw) * eye.dx; at.y += eye.dy; return walk;
  }
  function update(dt, real) {
    if (stunt.on) { if (waiting) view.hurry = waiting = (waited += real) < PATIENCE && !others()?.list.some(q => q.r === stunt.rider && q.slot?.ready); else stunt.update(dt); } if (phase === 'off') return; if (P.mode === 'ride' || P.mode === 'crash') { wanted = false; rec.stop(); rode = false; if (stunt.on) endStunt(); bus.emit('phone', { what: 'down' }); return off(); }
    if (following && target.kind === 'rider' && target.ref !== stunt.rider && !around(target.ref)) { following = false; eye.lose(); } // odadan çıktı ya da çok uzağa gitti
    if (following) { seen = READ[target.kind](dt, target); if (!seen && target.kind !== 'rider') { following = false; eye.lose(); } } if ((scan -= dt) <= 0) { scan = 0.25; nearest(); } else if (near0) near0 = READ.rider(dt, near);
    const S = input.state; if (phase === 'lens') { const V = look.step(real); if (V.x || V.y) eye.drag(V.x / innerHeight, V.y / innerHeight); if (V.zoom !== 1) eye.pinch(1 / V.zoom); if (input.lookX || input.lookY) eye.drag(input.lookX / 430, input.lookY / 430); if (input.zoom && input.zoom !== 1) { eye.pinch(1 / input.zoom); input.zoom = 1; } if (S.jump && !held) shutter(); held = S.jump; } S.jump = false; input.lookX = input.lookY = 0;
    const walk = stand(dt); eye.aspect = 16 / 9; eye.update(real, following && seen ? target : null, at.x, at.y, at.z, walk); if (walk < 0.2 && !view.seat) P.yaw = dampAngle(P.yaw, eye.yaw + (eye.self ? Math.PI : 0), 9, dt); const low = view.seat ? 0 : clamp((HIGH - high) / (HIGH - LOW), 0, 1);
    ease(f, real, { on: wanted, low, self: eye.self, pitch: eye.self ? -eye.lookPitch : eye.lookPitch }); f.in = phase === 'lens' ? 1 : 0; view.star = following && target.kind === 'rider' ? target.ref : null; t += real; const k = phase === 'raise' ? smooth(0.42, 1, t / RAISE) : phase === 'lower' ? 1 - smooth(0, 1, t / LOWER) : 1;
    if (phase === 'raise' && t >= RAISE) { phase = 'lens'; bus.emit('phone', { what: 'lens' }); } if (phase === 'lower' && t >= LOWER) return off();
    e.set(eye.lookPitch, eye.lookYaw + Math.PI, eye.roll); q1.setFromEuler(e); const see = eye.fov * 57.2958, tall = frameOf(innerWidth, innerHeight, rect).h / innerHeight, fov = tall < 1 ? 2 * Math.atan(Math.tan(see / 114.592) / tall) * 57.2958 : see; // dar ekranda çerçeve yandan yana: objektif değişmez, üstü altı fazladan görünür
    if (k < 1) { was.copy(camera.position); q0.copy(camera.quaternion); fov0 = camera.fov; v.lerpVectors(was, at, k); v.y += Math.sin(k * Math.PI) * 0.12; camera.position.copy(v); camera.quaternion.slerpQuaternions(q0, q1, k); camera.fov = lerp(fov0, fov, k); } else { camera.position.copy(at); camera.quaternion.copy(q1); camera.fov = fov; }
    camera.updateProjectionMatrix(); view.zoom = k < 1 || eye.self ? 1 : Math.max(0.55, eye.zoom); world.setZoom?.(view.zoom < 1 ? Math.max(0.4, view.zoom * view.zoom) : view.zoom); /* geniş objektif çok şey görür ama hepsi küçüktür: ayrıntı daha yakında başlar */ avatar.rider.group.visible = eye.self || k < 0.8 && Math.hypot(camera.position.x - (view.seat || P.pos).x, camera.position.y - P.pos.y - level(), camera.position.z - (view.seat || P.pos).z) > 0.75; // camın içinden bakarken kendi kolları görünmez
  }

  const tel = {
    /** Dublör sürerken çizilecekler (others.js source), yoksa null. */ get cast() { return stunt.on ? both : null; }, eye, /** Camdaki parmaklar: down, move, up. */ look, target, near, rec, album, /** Filmin telefondan çıkacak hâli (film-hazir.js). */ finish, stunt, mesh, rect, longest: LONGEST, get phase() { return phase; }, get up() { return phase !== 'off'; }, get lens() { return phase === 'lens'; }, get following() { return following; }, get seen() { return seen; }, /** Dublörün modeli kuruluyor. */ get waiting() { return waiting; }, get nearby() { return near0; }, get kind() { return kind; }, get canVideo() { return !!rec.type; }, get last() { return last; }, get shots() { return shots; }, can, open, close, shutter, stop, ride, show, endStunt, update, follow,
    toggle() { return phase === 'off' ? open() : (close(), true); }, set kind(v2) { if (!rec.on) kind = v2 === 'video' && rec.type ? 'video' : 'photo'; }, drop() { following = false; eye.lose(); }, turn() { if (rec.on) return; following = false; eye.turn(!eye.self); },
    /** Ekranda (x, y) noktasına dokunuldu (CSS pikseli): oradaki kimse izlenir. */
    tap(x, y, w, h) { const r = tel.at(x, y, w, h); return r ? follow(r.k, r.ref) : false; },
    /** O noktadaki: { k, ref } ya da null. */
    at(x, y, w = innerWidth, h = innerHeight) {
      let bk = '', br = null, bd = 1; each((k, ref) => { if (!at0(probe, k, ref)) return; v.set(probe.x, probe.y, probe.z); const d = v.distanceTo(camera.position); if (d > SEE) return; v.project(camera); if (v.z > 1) return; const size = probe.tall / (2 * d * Math.tan(camera.fov / 114.592)) * h, r = Math.max(34, size * 0.7), q = Math.hypot((v.x + 1) / 2 * w - x, (1 - v.y) / 2 * h - y) / r * (k === 'rider' ? 0.6 : 1); if (q < bd) { bd = q; bk = k; br = ref; } });
      return br ? { k: bk, ref: br } : null;
    },
    /** Kaydın ekrandaki çerçevesi: { x, y, s (boyu), on (ekranda mı), side (değilse ne yanda: -1 sol, 1 sağ, 0 yukarı, 2 aşağı) }; o doldurulur. */
    mark(o, out, w = innerWidth, h = innerHeight) { v.set(o.x, o.y, o.z); const d = v.distanceTo(camera.position); v.project(camera); out.on = v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1.05; out.side = v.z >= 1 ? -Math.sign(v.x) || 1 : Math.abs(v.x) < 1 ? (v.y < 0 ? 2 : 0) : Math.sign(v.x); out.x = (v.x + 1) / 2 * w; out.y = (1 - v.y) / 2 * h; out.s = o.tall / (2 * d * Math.tan(camera.fov / 114.592)) * h; return out; },
    /** Çizilen her resimden hemen sonra (stage.tap). */ frame(src, x, y, w, h) { if (phase === 'off') return; rec.pace(h); if (!rec.on) return; rec.frame(src, x, y, w, h, score()); if (!rec.on) bus.emit('phone', { what: 'cut' }); /* süre doldu */ },
    /** Çekilen silindi. */ sync() { last = album.list[0] || null; },
  }; return tel;
}
