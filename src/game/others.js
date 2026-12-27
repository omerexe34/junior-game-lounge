import * as THREE from 'three';
import { clamp, damp, sat, smooth } from '../core/math.js';
import { WAIT as WAIT_GPU, advance } from '../core/slice.js';
import { createBike } from '../models/bike.js';
import { createFarRider } from '../models/far-model.js';
import { pack, packNames } from '../models/packs.js';
import { createRider } from '../models/rider.js';
import { DEFAULT_LOADOUT, worn } from '../data/catalog.js';
import { loadoutOf } from '../net/wear.js';
import { createBreakage } from './kirik.js';
import { createOtherPose } from './other-pose.js';
import { SEAT_COLOR, createTags } from './other-tags.js';

/**
 * Odadaki öteki sürücülerin çizimi (yerleri net/remotes.js'ten akar). Üç kademe:
 *   yakın   en çok iki (düşük ayarda bir) kişi, NEAR içinde: oyuncununkiyle aynı bisiklet ve beden modeli
 *   uzak    en yakın MODELS kişi: bisikletiyle tek ağ, tek çizim; en yakın FINE kişi 2900, ötekiler ve TINY metreden sonrası 1000 üçgen (models/far-model.js); kamerayla oyuncunun arasına giren ya da hattı kopan da bununla, saydam çizilir
 *   işaret  modelin görünmediği uzaklıkta yalnız renkli işaret (other-tags.js); MODELS dolduğu için çizilmeyen yakındakinin işareti de yoktur, yalnız haritadadır
 * Kalabalıkta (açık şehir, net/online.js seats) çizim sayısı ve üçgen böyle sınırlıdır; sıra uzaklığa göredir, ekranın arkasında kalan geriye, çizilen öne sayılır (titremesin). Sınıra giren belirir, çıkan solar.
 * Yeni gelenin modeli karelere yayılarak kurulur (yavaş telefonda saniyeler sürer), hazır olana dek başlangıç donanımıyla görünür. Duruş hesabı kare başına en çok 2 + POSES kişiyedir; ötekilerin yeri yine her karede akar.
 * Ağa bağlı değildir: net yerine { room: true, seats: 16, riders: Map(yer -> { s, id, name, wear, look, call, hidden, track: { n: 1, shown: 0..1, view } }) } verilebilir (view'in alanları net/remotes.js'te;
 * wear net/wear.js wearOf ile). source(s) sürerken kaynağı değiştirir; kaynakta biri girip çıkınca ya da adı değişince bus.emit('net') denir. Aynı anda tek createOthers olur (view.others onundur).
 */
const NEAR = 15, TINY = 32, HOLD = 19, POSES = 4, DOLLS = 2, MODELS = { lean: 8, low: 10, mid: 20, high: 24 }, FINE = { low: 2, mid: 3, high: 10 }, FADE = 5, THRONG = 8, SEEN = { low: 60, mid: 95, high: 150 }; // HOLD: tam modelini bırakacağı uzaklık; THRONG: telefonda bundan çok kişi varken tam model kurulmaz (biri on altı bin üçgendir, kalabalık durmadan yer değiştirir); DOLLS: aynı anda savrulan beden
const BUSY = 1.5, CALM = 5, STILL = 10, WAIT = 1.2, REST = 1; // ms: sürerken, dururken, menüdeyken kuruluma ayrılan süre; sn: tam model, bu kadar yakında kalana hazırlanır; oyuncu bu kadar durunca başlanır

export function createOthers({ scene, renderer, camera, ground, quality, net, bus, player: P, view }) {
  const desk = quality.level === 'high', deck = { height: (x, z, y, o) => { const h = ground.height(x, z, y, o); return h + ground.cover(x, z, h); }, normal: (x, z, y, n, e) => ground.normal(x, z, y, n, e), collide: (x, z, r, lo, hi, o) => ground.collide(x, z, r, lo, hi, o) };
  const wrecks = { get on() { return view.fragile !== false; }, list: Array.from({ length: DOLLS }, () => createBreakage({ ground, few: true })) };
  const list = [], free = [], slots = [], seats = net.seats + 1, eye = new THREE.Vector3(), chest = new THREE.Vector3(), way = new THREE.Vector3(), top = new THREE.Vector3(), reach = SEEN[quality.rich ? 'high' : quality.level] || SEEN.mid, tags = createTags(scene, seats), most = MODELS[quality.lean ? 'lean' : quality.level] || MODELS.mid, fine = FINE[quality.level] || FINE.mid; let from = net, job = null, suit = null, ready = false, plain = null, opening = false, dolls = 0, dirty = true, rest = 0, slept = false, W = innerWidth, H = innerHeight;
  bus.on('net', () => { dirty = true; }); addEventListener('resize', () => { W = innerWidth; H = innerHeight; });
  /** Haritaların okuduğu işaretler; nesneler saklanır, dizi yerinde yenilenir. */
  const marks = []; const shades = view.others = [];

  function person(i) {
    const far = createFarRider({ quality, plain }), pose = createOtherPose({ ground, deck, wrecks }); scene.add(far.mesh);
    return { i, r: null, far, pose, look: '', wear: null, slot: null, d: 1e9, gap: 0, due: 0, a: 0.001, near: 0, worn: '', ok: false, rank: 1e9, on: false, vis: 0, tag: { i, s: 0, x: 0.5, y: 0.5, z: 0.5, d: 0.5, a: 0.5, call: -1, near: false }, mark: { x: 0.5, z: 0.5, yaw: 0.5, color: '', name: '' }, shade: { x: 0.5, y: 0.5, z: 0.5, yaw: 0.5, k: 0, ride: false, v: 0.5, free: false, hub: null } };
  }
  function slot() {
    const o = { quality: { ...quality, shadows: false }, game: true, shade: 3, lazy: true }, bike = createBike(DEFAULT_LOADOUT, o), rider = createRider(DEFAULT_LOADOUT, { ...o, shade: desk ? 3 : 0 }), vf = new THREE.Group(), body = new THREE.Group(); vf.add(bike.group); body.add(rider.group);
    for (const g of [vf, body]) { g.matrixAutoUpdate = false; g.visible = false; scene.add(g); } return { bike, rider, vf, body, look: '', who: null, ready: false };
  }

  /** Odaya ilk girişte: gölgelendiriciler sürüş başlamadan derlenir. */
  async function open() {
    if (!from.solo && !slots.length) for (let i = 0; i < (quality.level === 'low' ? 1 : 2); i++) slots.push(slot()); // yarıştaki rakipler hep uzak modelledir: hareket ederler, bütçeleri dardır
    if (opening) return; opening = true; const one = createFarRider({ quality }), it = one.dressing(DEFAULT_LOADOUT); scene.add(one.mesh); await new Promise(done => { const go = () => (advance(it, 6) ? done() : setTimeout(go)); go(); });
    const keep = [one.mesh, tags.mesh].map(m => [m, m.visible]); for (const [m] of keep) m.visible = true; try { for (const [m] of keep) await renderer.compileAsync(m, camera, scene); } catch (e) { console.warn('öteki sürücüler derlenemedi', e); } for (const [m, v] of keep) m.visible = v; one.mesh.removeFromParent(); plain = one; ready = true;
  }

  /* ---- Kim var ---- */
  function sync() {
    dirty = false; let born = false; const cast = from.near || from.riders; // kalabalık arkadaş odasında yalnız yakındakiler
    for (let i = list.length - 1; i >= 0; i--) { const q = list[i]; if (cast.get(q.r.s) !== q.r) { let same = null; for (const r of cast.values()) if (r.id === q.r.id) same = r; if (same) { q.r = same; continue; } leave(q); list.splice(i, 1); } }
    for (const r of cast.values()) if (!list.some(q => q.r === r)) {
      let k = free.findIndex(q => q.worn && q.worn === r.look); if (k < 0) k = free.length - 1; if (k < 0 && born) { dirty = true; break; } let q; if (k >= 0) [q] = free.splice(k, 1); else { born = true; q = person(list.length); } // az önce giden aynı kişiyse giysisi üstündedir. Kare başına bir yeni kişi: yirmi kişi birden gelince kare düşmez
      q.r = r; q.ok = !!q.worn && q.worn === r.look; q.look = q.ok ? r.look : ''; q.a = 0.001; q.vis = 0; q.on = false; q.rank = 1e9; q.pose.reset(); list.push(q);
    }
    for (const q of list) { tags.name(q.i, q.r.s % 16, q.r.name); q.tag.s = q.r.s % 16; q.mark.color = SEAT_COLOR[q.r.s % 16]; q.mark.name = q.r.name; }
  }
  function leave(q) { hide(q); if (job?.q === q) job = stop(job); if (q.slot) { q.slot.who = null; q.slot = null; } q.pose.release(); q.r = null; q.shade.k = 0; free.push(q); }
  function hide(q) { q.far.mesh.visible = false; if (q.slot) q.slot.vf.visible = q.slot.body.visible = false; }

  /* ---- Kurulum: uzak ağlar sırayla, yakındakinden başlayarak; tam modeller yalnız oyuncu dururken ya da menüdeyken (sürerken kareyi düşürecek hiçbir iş yapılmaz) ---- */
  /** Önce herkes başlangıç donanımıyla ayağa kalkar, sonra en öndekinden başlayarak kendi giysisi kurulur. Çizilmeyecek olanınki kurulmaz. */
  function nextFar() {
    let q = null; const n = Math.min(list.length, most + 2); for (let i = 0; i < n && !q; i++) if (!list[i].ok) q = list[i]; const first = !!q; for (let i = 0; i < n && !q; i++) if (list[i].look !== list[i].r.look) q = list[i]; if (!q) return null; const { look } = q.r, l = loadoutOf(q.r.wear), own = !first || q.far.ready(l), w = own ? l : DEFAULT_LOADOUT;
    return { q, it: q.far.dressing(w, () => q.pose.doll && !q.slot), done() { q.ok = true; q.worn = own ? look : ''; q.look = q.worn; q.wear = w; q.hub = worn(w, 'hub'); q.pose.reset(true); q.posed = false; } };
  }
  function nextFull() { for (const q of list) if (q.slot && !q.slot.ready) { const s = q.slot, { look } = q; return { q, s, it: fit(s, q.wear), done() { s.look = look; s.ready = s.who === q; } }; } return null; }
  /** Tam model giydirilir, sonra dokuları her karede biri ekran kartına gider. */
  function* fit(s, l) { s.ready = false; s.look = ''; yield* s.bike.dressing(l); yield; yield* s.rider.dressing(l); yield; for (const g of [s.bike.group, s.rider.group]) for (const m of g.children) { m.castShadow = desk; for (const u of Object.values(m.material.uniforms || m.material.uniforms2 || {})) if (u.value?.isTexture && u.value.image) { renderer.initTexture(u.value); yield WAIT_GPU; } } }
  /** Paketlerin uzak düzeyi önceden açılır: sürerken odaya giren, hiç görülmemiş bir bisikletle de gelse kare düşmez. */
  function* warm() { for (const n of packNames) { const p = pack(n); yield; p.channels(p.lv.length - 1); yield; } }
  const heat = warm(); let warmed = false; const stop = o => { o.it.return(); return null; };
  function build(ms, calm) {
    const end = performance.now() + ms; if (job && job.q.r === null) job = stop(job); if (suit && suit.s.who !== suit.q) suit = stop(suit);
    do { if (job ||= nextFar()) { if (!advance(job.it, end - performance.now())) return; job.done(); job = null; } else if (calm && (suit ||= nextFull())) { if (!advance(suit.it, end - performance.now())) return; suit.done(); suit = null; } else { if (calm && !warmed) warmed = advance(heat, end - performance.now()); return; } } while (performance.now() < end);
  }
  /** Tam modeller en yakında duranlara; yer değiştirirken titremesin diye tutan bir süre bırakmaz. Telefonun izlediği (view.star) uzakta da, beklemeden de tam modeldir: resmin konusu odur. */
  function deal(dt, calm) {
    const star = view.star; for (const q of list) q.near = q.look && star && q.r === star ? WAIT + 1 : q.look && q.d < NEAR ? q.near + dt : q.d > HOLD ? 0 : Math.min(q.near, WAIT); let a = null, b = null; const throng = !desk && list.length > THRONG; for (const q of list) if (q.near > (q.slot ? 0 : WAIT) && (!throng || q.r === star)) { const d = q.r === star ? 0 : q.d * (q.slot ? 0.7 : 1); q.rank = d; if (!a || d < a.rank) { b = a; a = q; } else if (!b || d < b.rank) b = q; }
    for (const q of list) if (q.slot && q !== a && q !== b && !q.pose.doll) { q.slot.vf.visible = q.slot.body.visible = false; q.slot.who = null; q.slot = null; }
    for (const q of [a, b]) if (q) { if (!q.slot && !q.pose.doll) { const s = slots.find(s => !s.who && s.look === q.look) || calm && slots.find(s => !s.who); if (s) { s.who = q; q.slot = s; s.ready = s.look === q.look; } } else if (q.slot && q.slot.look !== q.look && q.slot.ready) q.slot.ready = false; }
  }

  /** Kim çizilir: öndekiler. list bu sıradadır (yerinde sıralanır, bir kareden ötekine az değişir). */
  function order() {
    const e = camera.matrixWorld.elements, star = view.star; for (const q of list) { const v = q.r.track.view, back = (v.x - eye.x) * e[8] + (v.z - eye.z) * e[10] > 2; q.rank = q.r === star ? 0 : q.d * (back ? 1.6 : 1) * (q.on ? 0.85 : 1); }
    for (let i = 1; i < list.length; i++) { const q = list[i]; let j = i - 1; while (j >= 0 && list[j].rank > q.rank) { list[j + 1] = list[j]; j--; } list[j + 1] = q; } for (let i = 0; i < list.length; i++) { list[i].on = i < most && list[i].ok && list[i].d < reach * (list[i].on ? 1.05 : 1); list[i].fine = i < fine; }
  }

  /** Kamera ile oyuncunun arasına giren, oyuncunun içinden geçen ya da kameraya değen solar: arkadan gelen arkadaş yolu kapatmaz. */
  function clear(v) {
    chest.set(v.x, v.y + 0.95, v.z); way.set(P.pos.x, P.pos.y + 0.95, P.pos.z).sub(eye); const l = way.length() || 1, t = clamp(chest.sub(eye).dot(way) / l, 0, l), off = Math.hypot(chest.x - way.x / l * t, chest.y - way.y / l * t, chest.z - way.z / l * t), close = chest.length(), on = Math.hypot(v.x - P.pos.x, v.y - P.pos.y, v.z - P.pos.z);
    return Math.min(t < l - 1.1 ? 0.22 + 0.78 * smooth(0.6, 1.15, off) : 1, 0.3 + 0.7 * smooth(0.5, 1, on), smooth(0.7, 1.7, close));
  }

  /** Başın tepesi, sürücünün yerinden yukarıda (m): çömelince, devrilince levha onunla iner. */
  function head(q, v) { if (q.pose.doll) return 1; const { rider } = q.slot?.ready ? q.slot : q.far; return clamp(top.copy(rider.headPos).applyMatrix4(q.pose.body).y - v.y, 0.4, 2) + 0.3; }

  /** Bankta oturan arkadaş alkışladı. */
  function clapping(v) { const C = view.cues; if (C && C.n < C.list.length) { const s = C.list[C.n++]; s.name = 'alkis'; s.x = v.x; s.y = v.y + 1; s.z = v.z; s.g = 0.9; } }
  function place(q, v) { const m = q.mark; m.x = v.x; m.y = v.y; m.z = v.z; m.yaw = v.yaw; marks.push(m); }
  /** Menüde yalnız haritanın işaretleri akar. */
  function chart() { marks.length = 0; for (const q of list) { const t = q.r.track; if (t.n && !q.r.hidden && !t.view.hidden) place(q, t.view); } }

  /** film: başlık filmi oynuyor, kamera oyuncunun değildir; sürücüler ve adları görünmez. */
  function update(dt, paused, film = false) {
    if (!from.room || !from.riders.size && !list.length) { if (list.length) { for (const q of list) leave(q); list.length = 0; } dirty = true; shades.length = marks.length = 0; tags.mesh.visible = false; if (from.room) open(); return; }
    open(); if (!ready) return; if (dirty) sync(); rest = P.mode !== 'crash' && Math.abs(P.speed) < 1 ? rest + dt : 0; const calm = paused || film || rest > REST; build(from.solo && film ? BUSY : paused || film || view.hurry ? STILL : calm ? CALM : BUSY, calm); /* rakipler başlık açılırken de kurulur, filmi titretmesin */ if (film) { for (const q of list) { hide(q); q.pose.away(); } shades.length = marks.length = 0; tags.mesh.visible = false; } else if (paused) chart(); if (paused || film) return void (slept = true); if (slept) { slept = false; for (const q of list) q.pose.reset(true); } // menüdeyken ilerlediler: yaylar eski yerden savrulmasın
    camera.getWorldPosition(eye); tags.begin(); shades.length = marks.length = 0; dolls = 0; for (const q of list) { const v = q.r.track.view; q.d = q.r.track.n && !v.hidden ? Math.hypot(v.x - eye.x, v.y - eye.y, v.z - eye.z) / (view.zoom || 1) : 1e9; /* telefonun objektifi yaklaştırınca model de yakındaki gibi */ if (q.pose.doll) dolls++; } order(); deal(dt, calm);
    // Uzaktakilerin duruşu sırayla: ekranda büyük görünen daha sık
    for (const q of list) q.due = Math.min(3, q.due + dt * clamp(420 / q.d, 5, 40));
    for (let n = 0; n < POSES; n++) { let best = null; for (const q of list) if (q.due >= 1 && !(q.slot?.ready) && (q.on || q.vis > 0) && (!best || q.due > best.due)) best = q; if (!best) break; best.due = -1; }
    for (const q of list) {
      const { r, far, pose, tag } = q, v = r.track.view, show = r.hidden || q.d > 1e8 ? 0 : r.track.shown; q.gap += dt; if (!show) { hide(q); pose.reset(); q.a = 0.001; q.vis = 0; continue; } q.vis = q.on ? Math.min(1, q.vis + dt * FADE) : q.ok && q.d < 1e8 ? Math.max(0, q.vis - dt * FADE) : 0; if (v.fresh) { pose.reset(); q.gap = Math.min(q.gap, 0.05); }
      const want = clear(v); q.a = v.fresh ? want : damp(q.a, want, 9, dt); const a = q.a * show * q.vis, near = q.d < NEAR && q.fine, model = q.vis > 0, full = model && q.slot?.ready, solid = full && a > 0.985; hide(q);
      if (model) {
        const pair = full ? q.slot : far, bike = q.wear.bike; pose.use(pair); if (full) { pose.place(v, dt, true, bike); pose.pose(v, dt, true, dolls < DOLLS); q.gap = 0; if (pose.clap) clapping(v); } else { pose.place(v, dt, near, bike); if (q.due < 0 || pose.doll || !q.posed) { pose.pose(v, q.gap, near, dolls < DOLLS && q.d < 45); q.gap = 0; far.pose(); q.posed = true; if (q.due < 0) q.due = 0; } }
        if (solid) { q.slot.vf.matrix.copy(pose.vf); q.slot.body.matrix.copy(pose.body); q.slot.vf.matrixWorldNeedsUpdate = q.slot.body.matrixWorldNeedsUpdate = true; q.slot.vf.visible = !pose.bikeless; q.slot.body.visible = true; q.posed = false; }
        else if (a > 0.02) { if (full) far.pose(q.slot); far.place(pose.vf, pose.body, pose.bikeless, pose.doll ? pose.at : null); far.tiny(q.d > TINY || !q.fine); far.show(a > 0.985 ? 1 : a); far.mesh.visible = true; }
        const s = q.shade, body = pose.doll ? pose.at : null; s.x = body ? body.x : v.x; s.y = body ? body.y : v.y; s.z = body ? body.z : v.z; s.yaw = v.yaw; s.k = a * sat((reach - q.d) / 10); s.ride = v.mode === 'ride'; s.v = v.speed; s.free = s.ride && (!v.pedal || v.stairs) && Math.abs(v.speed) > 1; s.hub = q.hub; shades.push(s);
      } else pose.away();
      place(q, v);
      tag.x = v.x; tag.z = v.z; tag.y = damp(tag.y, v.y + (model ? head(q, v) : 1.9), v.fresh ? 1e3 : 12, dt); tag.d = q.d; tag.a = show * (0.35 + 0.65 * smooth(1.2, 3, q.d)); tag.call = r.call; tag.talk = r.talks; tag.near = false; if (model || !q.ok || q.d > reach || r.call >= 0 || r.talks) tags.add(tag);
    }
    tags.end(dt, camera, W, H); if (view.filming) tags.mesh.visible = false; // çekimde ad levhası olmaz
  }
  return { update, /** Sürücüler başka yerden (tek kişilik yarışın rakipleri); boş verilince yine oda. */ source(s) { from = s || net; dirty = true; }, marks, list, slots, tags, get ready() { return ready; }, /** Kurulacak bir şey kaldı mı (araçlar). */ get busy() { return dirty || !warmed || !!job || !!suit || list.some((q, i) => i < most && q.look !== q.r.look || q.slot && !q.slot.ready); } };
}
