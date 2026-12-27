import * as THREE from 'three';
import { clamp, damp, sat, smooth } from '../core/math.js';
import { WAIT as WAIT_GPU, advance } from '../core/slice.js';
import { createBike } from '../models/bike.js';
import { createFarCrowd, tonesOf, toneOf } from '../models/far-crowd.js';
import { bonesOf, createFarRider, hireFar } from '../models/far-model.js';
import { FAR_BONES } from '../models/lite-model.js';
import { pack, packNames } from '../models/packs.js';
import { createRider } from '../models/rider.js';
import { DEFAULT_LOADOUT, worn } from '../data/catalog.js';
import { loadoutOf } from '../net/wear.js';
import { createOtherPose } from './other-pose.js';
import { SEAT_COLOR, createTags } from './other-tags.js';

/**
 * Odadaki öteki sürücülerin çizimi (yerleri net/remotes.js'ten akar). Dört kademe, ekrandaki büyüklüğe göre:
 *   tam       en çok iki (düşük ayarda bir) kişi, NEAR içinde: oyuncununkiyle aynı bisiklet ve beden modeli
 *   kendi     en yakın OWN kişi, MINE içinde: bisikleti ve giysisiyle tek ağ, kişi başına bir çizim; en yakın FINE kişi 2900, ötekiler 1000 üçgen (models/far-model.js); kamerayla oyuncunun arasına giren ya da hattı kopan da bununla, saydam çizilir
 *   kalabalık kalan herkes: ortak ağ, kişinin kendi renkleri; yakındakiler tek çizim (760 üçgen), CROWD metreden sonrası bir çizim daha (340) (models/far-crowd.js). Kurulmaz, beklenmez
 *   işaret    modelin görünmediği uzaklıkta yalnız renkli işaret (other-tags.js)
 * Çizim sayısı kişi sayısıyla artmaz: yirmi dört kişi de üç yüz kişilik şehir de en çok OWN + 3 çizimdir. Sıra uzaklığa göredir, ekranın arkasında kalan geriye, çizilen öne sayılır (titremesin). Sınıra giren belirir, çıkan solar.
 * Kare başına iş de sınırlıdır: en çok POSES kişinin duruşu hesaplanır (yakındaki daha sık, ekranda olmayanınki hiç), arada kemikler bir önceki duruştan yenisine akar; ötekilerin yeri yine her karede. Kareler yetişmiyorsa (view.lag) bütçe kendiliğinden kısılır (tired).
 * Duruşu hesaplayan çiftler (stock) odaya girilince önden kurulur: yirmi kişi birden gelince yalnız renkleri hesaplanır.
 * Ağa bağlı değildir: net yerine { room: true, seats: 16, riders: Map(yer -> { s, id, name, wear, look, call, hidden, track: { n: 1, shown: 0..1, view } }) } verilebilir (view'in alanları net/remotes.js'te;
 * wear net/wear.js wearOf ile). source(s) sürerken kaynağı değiştirir; kaynakta biri girip çıkınca ya da adı değişince bus.emit('net') denir. Aynı anda tek createOthers olur (view.others onundur).
 */
const NEAR = 15, HOLD = 19, TINY = 22, MINE = 46, POSES = 4, COME = 2, DOLLS = 2, OWN = { lean: 2, low: 3, mid: 5, high: 10 }, MOST = { lean: 16, low: 24, mid: 24, high: 24 }, FINE = { low: 2, mid: 3, high: 10 }, CROWD = { low: 14, mid: 22, high: 60 }, FADE = 5, THRONG = 8, SEEN = { low: 80, mid: 130, high: 160 }; // COME: bir karede içeri alınan ve sırası dışında duruşu hesaplanan kişi; HOLD: tam modelini bırakacağı uzaklık; THRONG: telefonda bundan çok kişi varken tam model kurulmaz (biri on altı bin üçgendir, kalabalık durmadan yer değiştirir); DOLLS: aynı anda savrulan beden
const BUSY = 1.5, CALM = 5, STILL = 10, WAIT = 1.2, REST = 1; // ms: sürerken (144 Hz'de onda altısı), dururken, menüdeyken kuruluma ayrılan süre; sn: tam model, bu kadar yakında kalana hazırlanır; oyuncu bu kadar durunca başlanır
const N = FAR_BONES * 12, SPIN = [36, 60], TURN = 0.5; // SPIN: tekerlerin kemikleri (far-model.js sırası), dönen şey ortadan akıtılmaz; sn: bundan uzun duruşsuz kalanın yayları eskiyi hatırlamaz

export function createOthers({ scene, renderer, camera, ground, quality, net, bus, player: P, view }) {
  const desk = quality.level === 'high', kind = quality.lean ? 'lean' : quality.level, deck = { height: (x, z, y, o) => { const h = ground.height(x, z, y, o); return h + ground.cover(x, z, h); }, normal: (x, z, y, n, e) => ground.normal(x, z, y, n, e), collide: (x, z, r, lo, hi, o) => ground.collide(x, z, r, lo, hi, o) };
  const list = [], free = [], slots = [], owns = [], seats = net.seats + 1, eye = new THREE.Vector3(), chest = new THREE.Vector3(), way = new THREE.Vector3(), top = new THREE.Vector3(), box = new THREE.Frustum(), ball = new THREE.Sphere(new THREE.Vector3(), 2.2), sight = new THREE.Matrix4(), reach = SEEN[quality.rich ? 'high' : quality.level] || SEEN.mid, tags = createTags(scene, seats), crowd = createFarCrowd({ quality, seats }), own = OWN[kind] || OWN.mid, fine = FINE[quality.level] || FINE.mid, thin = CROWD[quality.level] || CROWD.mid; for (const m of crowd.meshes) scene.add(m);
  let from = net, job = null, suit = null, ready = false, plain = null, opening = false, dolls = 0, dirty = true, rest = 0, slept = false, W = innerWidth, H = innerHeight, born = 0, birth = null, waiting = false, tired = 0, most = MOST[kind] || MOST.mid;
  bus.on('net', () => { dirty = true; }); addEventListener('resize', () => { W = innerWidth; H = innerHeight; });
  /** Haritaların okuduğu işaretler; nesneler saklanır, dizi yerinde yenilenir. */
  const marks = []; const shades = view.others = [];

  /** Bir kişilik yer: duruşu hesaplayan sade çift (başlangıç donanımıyla, kalabalığın ortak ağına uyar), akan kemikler, renkler. Üreteç: adım adım kurulur. */
  function* raise(i) {
    const o = { lod: 1, lazy: true }, bike = createBike(DEFAULT_LOADOUT, o); yield; const rider = createRider(DEFAULT_LOADOUT, o); yield; yield* bike.dressing(DEFAULT_LOADOUT); yield; yield* rider.dressing(DEFAULT_LOADOUT); yield;
    free.push({ i, r: null, pair: { bike, rider }, at: null, own: null, pose: createOtherPose({ ground, deck }), A: new Float32Array(N), B: new Float32Array(N), C: new Float32Array(N), tones: tonesOf(DEFAULT_LOADOUT), look: '', wear: null, slot: null, d: 1e9, gap: 0.001, span: 0.001, due: 0.001, a: 0.001, near: 0.001, posed: false, has: false, rank: 1e9, on: false, seen: false, fine: false, vis: 0.001, hub: null, tag: { i, s: 0, x: 0.5, y: 0.5, z: 0.5, d: 0.5, a: 0.5, call: -1, near: false }, mark: { x: 0.5, z: 0.5, yaw: 0.5, color: '', name: '' }, shade: { x: 0.5, y: 0.5, z: 0.5, yaw: 0.5, k: 0.001, ride: false, v: 0.5, free: false, hub: null } });
  }
  function slot() {
    const o = { quality: { ...quality, shadows: false }, game: true, shade: 3, lazy: true }, bike = createBike(DEFAULT_LOADOUT, o), rider = createRider(DEFAULT_LOADOUT, { ...o, shade: desk ? 3 : 0 }), vf = new THREE.Group(), body = new THREE.Group(); vf.add(bike.group); body.add(rider.group);
    for (const g of [vf, body]) { g.matrixAutoUpdate = false; g.visible = false; scene.add(g); } return { bike, rider, vf, body, look: '', who: null, ready: false };
  }

  /** Odaya ilk girişte: gölgelendiriciler sürüş başlamadan derlenir, kalabalığın ortak ağı kurulur. */
  async function open() {
    if (!from.solo && !slots.length) for (let i = 0; i < (quality.level === 'low' ? 1 : 2); i++) slots.push(slot()); // yarıştaki rakipler hep uzak modelledir: hareket ederler, bütçeleri dardır
    if (opening) return; opening = true; hireFar(); const one = createFarRider({ quality, toneOf }), it = one.dressing(DEFAULT_LOADOUT), pause = () => new Promise(r => setTimeout(r)); scene.add(one.mesh); while (!advance(it, 6)) await pause(); crowd.start(one.mesh.geometry); plain = one;
    for (let i = 0; i < own; i++) { await pause(); const far = createFarRider({ quality, plain }); scene.add(far.mesh); owns.push({ far, q: null, look: '', done: false }); }
    const keep = [one.mesh, tags.mesh, crowd.meshes[0]].map(m => [m, m.visible]); for (const [m] of keep) m.visible = true; try { for (const [m] of keep) await renderer.compileAsync(m, camera, scene); } catch (e) { console.warn('öteki sürücüler derlenemedi', e); } for (const [m, v] of keep) m.visible = v; one.mesh.removeFromParent(); ready = true;
  }

  /* ---- Kim var ---- */
  function sync() {
    dirty = waiting = false; let come = 0; const cast = from.near || from.riders; // kalabalık arkadaş odasında (100 kişi) yalnız yakındakiler
    for (let i = list.length - 1; i >= 0; i--) { const q = list[i]; if (cast.get(q.r.s) !== q.r) { let same = null; for (const r of cast.values()) if (r.id === q.r.id) same = r; if (same) { q.r = same; continue; } leave(q); list.splice(i, 1); } }
    for (const r of cast.values()) { let q = null; for (const p of list) if (p.r === r) q = p; if (q) { if (q.look !== r.look) dress(q); continue; } if (come === COME && !slept) { dirty = true; break; } /* yirmisi birden gelse de karelere bölünür */ q = free.pop(); if (!q) { dirty = waiting = true; break; } /* yeri birazdan kurulur (build) */ q.r = r; dress(q); q.a = q.vis = 0.001; come++; q.on = q.posed = q.has = false; q.at = null; q.rank = 1e9; q.pose.reset(); list.push(q); }
    for (const q of list) { tags.name(q.i, q.r.s % 16, q.r.name); q.tag.s = q.r.s % 16; q.mark.color = SEAT_COLOR[q.r.s % 16]; q.mark.name = q.r.name; }
  }
  /** Giysisi değişti: renkleri hemen, kendi ağı (varsa) sırayla. */
  function dress(q) { q.look = q.r.look; q.wear = loadoutOf(q.r.wear); q.hub = worn(q.wear, 'hub'); tonesOf(q.wear, q.tones); }
  function leave(q) { hide(q); drop(q); if (q.slot) { q.slot.who = null; q.slot = null; } q.pose.release(); q.at = q.r = null; q.shade.k = 0; free.push(q); }
  function drop(q) { const o = q.own; if (!o) return; o.far.mesh.visible = false; o.q = q.own = null; }
  function hide(q) { if (q.own) q.own.far.mesh.visible = false; if (q.slot) q.slot.vf.visible = q.slot.body.visible = false; }

  /** Kendi ağı en yakın OWN kişiye. Bırakması iki sıra ve bir pay geç: yan yana sürenler ağı elden ele dolaştırmasın. Aynı giysi raftaysa iş yoktur. */
  function claim() {
    const n = tired ? Math.max(1, own - 2) : own; for (const o of owns) { const q = o.q; if (q && (q.place >= n + 2 || q.d > MINE * 1.15 && q.r !== view.star) && !q.pose.doll && !q.slot) drop(q); }
    for (let i = 0; i < n && i < list.length; i++) { const q = list[i]; if (q.own || !q.on || q.d > MINE && q.r !== view.star) continue; let o = null; for (const p of owns) if (!p.q && (!o || p.look === q.look)) o = p; if (!o) return; o.q = q; q.own = o; o.done = o.look === q.look; }
  }

  /* ---- Kurulum: önce yer bekleyene yer, sonra en öndekinden başlayarak kendi ağları; tam modeller yalnız oyuncu dururken ya da menüdeyken (sürerken kareyi düşürecek hiçbir iş yapılmaz) ---- */
  function nextOwn() {
    for (let i = 0; i < list.length; i++) { const q = list[i], o = q.own; if (!o || o.look === q.look) continue; const { look } = q; return { q, o, it: o.far.dressing(q.wear, () => o.done && q.pose.doll && !q.slot), done() { o.look = look; if (o.q === q) { o.done = true; q.pose.reset(true); q.posed = false; } } }; } return null;
  }
  function nextFull() { for (const q of list) if (q.slot && !q.slot.ready) { const s = q.slot, { look } = q; return { q, s, it: fit(s, q.wear), done() { s.look = look; s.ready = s.who === q; } }; } return null; }
  /** Tam model giydirilir, sonra dokuları her karede biri ekran kartına gider. */
  function* fit(s, l) { s.ready = false; s.look = ''; yield* s.bike.dressing(l); yield; yield* s.rider.dressing(l); yield; for (const g of [s.bike.group, s.rider.group]) for (const m of g.children) { m.castShadow = desk; for (const u of Object.values(m.material.uniforms || m.material.uniforms2 || {})) if (u.value?.isTexture && u.value.image) { renderer.initTexture(u.value); yield WAIT_GPU; } } }
  /** Paketlerin uzak düzeyi önceden açılır: sürerken odaya giren, hiç görülmemiş bir bisikletle de gelse kare düşmez. */
  function* warm() { for (const n of packNames) { const p = pack(n); yield; p.channels(p.lv.length - 1); yield; } }
  const heat = warm(); let warmed = false; const stop = o => { o.it.return(); return null; }, stocked = () => born >= Math.min(seats, from.solo ? from.riders.size : from.room?.city ? most + 1 : from.riders.size + 3);
  function build(ms, calm) {
    const end = performance.now() + ms; if (job && (job.o.q !== job.q || job.q.look !== job.look)) job = stop(job); if (suit && suit.s.who !== suit.q) suit = stop(suit);
    do {
      const left = end - performance.now(); if (birth || waiting && born < seats) { birth ||= raise(born++); if (!advance(birth, left)) return; birth = null; if (waiting) dirty = true; waiting = false; continue; }
      if (!job && (job = nextOwn())) job.look = job.q.look; if (job) { if (!advance(job.it, left)) return; job.done(); job = null; } else if (!stocked()) birth = raise(born++); else if (calm && (suit ||= nextFull())) { if (!advance(suit.it, left)) return; suit.done(); suit = null; } else { if (calm && !warmed) warmed = advance(heat, left); return; }
    } while (performance.now() < end);
  }
  /** Tam modeller en yakında duranlara; yer değiştirirken titremesin diye tutan bir süre bırakmaz. Telefonun izlediği (view.star) uzakta da, beklemeden de tam modeldir: resmin konusu odur. */
  function deal(dt, calm) {
    const star = view.star; let a = null, b = null; const throng = !desk && list.length > THRONG; for (const q of list) { const mine = !!q.own?.done; q.near = mine && star && q.r === star ? WAIT + 1 : mine && q.d < NEAR ? q.near + dt : q.d > HOLD ? 0.001 : Math.min(q.near, WAIT); if (q.near > (q.slot ? 0.001 : WAIT) && (!throng || q.r === star)) { const d = q.r === star ? 0 : q.d * (q.slot ? 0.7 : 1); q.rank = d; if (!a || d < a.rank) { b = a; a = q; } else if (!b || d < b.rank) b = q; } }
    for (const q of list) if (q.slot && q !== a && q !== b && !q.pose.doll) { q.slot.vf.visible = q.slot.body.visible = false; q.slot.who = null; q.slot = null; } if (a) seat(a, calm); if (b) seat(b, calm);
  }
  function seat(q, calm) { if (!q.slot && !q.pose.doll) { let s = null; for (const o of slots) if (!o.who && (o.look === q.look || calm && !s)) s = o; if (s) { s.who = q; q.slot = s; s.ready = s.look === q.look; } } else if (q.slot && q.slot.look !== q.look && q.slot.ready) q.slot.ready = false; }

  /** Kim çizilir: öndekiler. list bu sıradadır (yerinde sıralanır, bir kareden ötekine az değişir). */
  function order() {
    const e = camera.matrixWorld.elements, star = view.star, n = tired > 1 ? most >> 1 : most; for (const q of list) { const v = q.r.track.view, back = (v.x - eye.x) * e[8] + (v.z - eye.z) * e[10] > 2; q.rank = q.r === star ? 0 : q.d * (back ? 1.6 : 1) * (q.on ? 0.85 : 1); }
    for (let i = 1; i < list.length; i++) { const q = list[i]; let j = i - 1; while (j >= 0 && list[j].rank > q.rank) { list[j + 1] = list[j]; j--; } list[j + 1] = q; } for (let i = 0; i < list.length; i++) { const q = list[i]; q.place = i; q.on = i < n && q.d < reach * (q.on ? 1.05 : 1); q.fine = i < fine; }
  }
  /** Kareler yetişmiyor mu? view.lag: çizilen karenin süresi, istenenin kaç katı (main.js). Yavaş açılır, daha yavaş kapanır; kısılan kalabalığın üçgeni, duruşu, sonra kendisidir. */
  let late = 1, calmT = 0; function feel(dt) { late += (clamp(view.lag || 1, 0.5, 4) - late) * Math.min(1, dt * 0.7); if (late > 1.3) { calmT = 0; if (tired < 2) { tired++; late = 1.1; } } else if (late < 1.08) { if (tired && (calmT += dt) > 12) { tired--; calmT = 0; } } else calmT = 0; }

  /** Kamera ile oyuncunun arasına giren, oyuncunun içinden geçen ya da kameraya değen solar: arkadan gelen arkadaş yolu kapatmaz. */
  function clear(v) {
    chest.set(v.x, v.y + 0.95, v.z); way.set(P.pos.x, P.pos.y + 0.95, P.pos.z).sub(eye); const l = way.length() || 1, t = clamp(chest.sub(eye).dot(way) / l, 0, l), off = Math.hypot(chest.x - way.x / l * t, chest.y - way.y / l * t, chest.z - way.z / l * t), close = chest.length(), on = Math.hypot(v.x - P.pos.x, v.y - P.pos.y, v.z - P.pos.z);
    return Math.min(t < l - 1.1 ? 0.22 + 0.78 * smooth(0.6, 1.15, off) : 1, 0.3 + 0.7 * smooth(0.5, 1, on), smooth(0.7, 1.7, close));
  }

  /** Başın tepesi, sürücünün yerinden yukarıda (m): çömelince, devrilince levha onunla iner. */
  function head(q, v) { return q.pose.doll || !q.at ? 1 : clamp(top.copy(q.at.rider.headPos).applyMatrix4(q.pose.body).y - v.y, 0.4, 2) + 0.3; }

  function place(q, v) { const m = q.mark; m.x = v.x; m.y = v.y; m.z = v.z; m.yaw = v.yaw; marks.push(m); }
  /** Menüde yalnız haritanın işaretleri akar. */
  function chart() { marks.length = 0; for (const q of list) { const t = q.r.track; if (t.n && !q.r.hidden && !t.view.hidden) place(q, t.view); } }
  function blank() { shades.length = marks.length = 0; tags.mesh.visible = false; for (const m of crowd.meshes) m.visible = false; }

  /** Yeni duruş: gösterilenden yenisine, bir önceki aralık kadar sürede akılır. */
  function strike(q, v, near) {
    const { pose } = q; if (q.gap > TURN && !pose.doll) { pose.reset(true); q.posed = false; q.gap = 0.016; } pose.pose(v, q.gap, near, dolls < DOLLS && q.d < 45); bonesOf(q.at, q.B); if (q.posed) { q.A.set(q.C); q.span = q.gap; } else { q.A.set(q.B); q.span = 0.001; } q.gap = 0; q.posed = q.has = true; if (q.due < 0) q.due = 0.001;
  }
  function flow(q, dt) { const { A, B, C } = q, k = Math.min(1, (q.gap + dt) / q.span); if (k === 1) return C.set(B); for (let i = 0; i < N; i++) C[i] = A[i] + (B[i] - A[i]) * k; for (let i = SPIN[0]; i < SPIN[1]; i++) C[i] = B[i]; }

  /** film: başlık filmi oynuyor, kamera oyuncunun değildir; sürücüler ve adları görünmez. */
  function update(dt, paused, film = false) {
    if (!from.room || !from.riders.size && !list.length) { if (list.length) { for (const q of list) leave(q); list.length = 0; } dirty = true; blank(); if (from.room) { open(); if (ready && !stocked()) build(BUSY, false); } return; }
    open(); if (!ready) return; if (dirty) sync(); rest = P.mode !== 'crash' && Math.abs(P.speed) < 1 ? rest + dt : 0; const calm = paused || film || rest > REST; build(from.solo && film ? BUSY : paused || film || view.hurry ? STILL : calm ? CALM : BUSY * clamp(dt * 60, 0.6, 1), calm); /* rakipler başlık açılırken de kurulur, filmi titretmesin */ if (film) { for (const q of list) { hide(q); q.pose.away(); } blank(); } else if (paused) chart(); if (paused || film) return void (slept = true); if (slept) { slept = false; for (const q of list) { q.pose.reset(true); q.posed = false; } } // menüdeyken ilerlediler: yaylar eski yerden savrulmasın
    feel(dt); camera.getWorldPosition(eye); box.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); tags.begin(); crowd.begin(); shades.length = marks.length = 0; dolls = 0;
    for (const q of list) { const v = q.r.track.view; q.d = q.r.track.n && !v.hidden ? Math.hypot(v.x - eye.x, v.y - eye.y, v.z - eye.z) / (view.zoom || 1) : 1e9; /* telefonun objektifi yaklaştırınca model de yakındaki gibi */ ball.center.set(v.x, v.y + 0.9, v.z); ball.radius = q.pose.doll ? 8 : 2.2; q.seen = box.intersectsSphere(ball); if (q.pose.doll) dolls++; } order(); claim(); deal(dt, calm);
    // Duruşlar sırayla: ekranda büyük görünen daha sık. Sık kare isteyen telefonda (144 Hz) kare başına daha az kişi, saniyede aynı sayıda
    for (const q of list) q.due = Math.min(3, q.due + dt * clamp(360 / q.d, 5, 32)); const poses = Math.max(1, Math.min(POSES, Math.round(dt * 60 * POSES))) >> (tired ? 1 : 0) || 1;
    let extra = COME; for (let n = 0; n < poses; n++) { let best = null; for (const q of list) if (q.due >= 1 && q.seen && !q.slot?.ready && (q.on || q.vis > 0.001) && (!best || q.due > best.due)) best = q; if (!best) break; best.due = -1; }
    for (const q of list) {
      const { r, pose, tag } = q, v = r.track.view, show = r.hidden || q.d > 1e8 ? 0 : r.track.shown; q.gap += dt; hide(q); if (!show) { pose.reset(); q.a = q.vis = 0.001; q.posed = false; continue; } q.vis = q.on ? Math.min(1, q.vis + dt * FADE) : q.d < 1e8 ? Math.max(0, q.vis - dt * FADE) : 0; if (v.fresh) { pose.reset(); q.posed = false; q.gap = Math.min(q.gap, 0.05); }
      const want = clear(v); q.a = v.fresh ? want : damp(q.a, want, 9, dt); const a = q.a * show * q.vis, model = q.vis > 0, full = model && q.slot?.ready, own = q.own?.done && !(pose.doll && q.at !== q.own.far) ? q.own.far : null, near = q.d < NEAR && !!own, solid = full && (a > 0.985 || !own);
      if (model && (q.seen || full || pose.doll)) {
        const pair = full ? q.slot : own || q.pair; if (pair !== q.at) { pose.use(pair); q.at = pair; q.posed = false; } pose.place(v, dt, full || near, full || own ? q.wear.bike : DEFAULT_LOADOUT.bike); if (full) { pose.pose(v, dt, true, dolls < DOLLS); q.gap = 0; q.posed = false; } else { const turn = q.due < 0 || pose.doll || !q.posed && extra-- > 0; if (turn) strike(q, v, near); else if (!q.has) continue; /* hiç duruşu yok, sırası gelince belirir */ if (q.posed) flow(q, dt); }
        if (solid) { const { vf, body } = q.slot; vf.matrix.copy(pose.vf); body.matrix.copy(pose.body); vf.matrixWorldNeedsUpdate = body.matrixWorldNeedsUpdate = true; vf.visible = !pose.bikeless; body.visible = true; }
        else if (a > 0.02) { const doll = pose.doll ? pose.at : null, k = a > 0.985 ? 1 : a; if (own) { if (full) bonesOf(q.slot, q.C); own.bones.set(q.C); own.place(pose.vf, pose.body, pose.bikeless, doll); own.tiny(q.d > (desk ? 40 : TINY) || !q.fine || tired > 0); own.show(k); own.mesh.visible = true; } else crowd.put(q.C, q.tones, pose.vf, pose.body, pose.bikeless, k, q.d > (tired ? thin / 2 : thin)); }
      } else if (!model) { pose.away(); q.posed = false; }
      if (model) { const s = q.shade, body = pose.doll ? pose.at : null; s.x = body ? body.x : v.x; s.y = body ? body.y : v.y; s.z = body ? body.z : v.z; s.yaw = v.yaw; s.k = a * sat((reach - q.d) / 10); s.ride = v.mode === 'ride'; s.v = v.speed; s.free = s.ride && (!v.pedal || v.stairs) && Math.abs(v.speed) > 1; s.hub = q.hub; shades.push(s); }
      place(q, v);
      tag.x = v.x; tag.z = v.z; tag.y = damp(tag.y, v.y + (model ? head(q, v) : 1.9), v.fresh ? 1e3 : 12, dt); tag.d = q.d; tag.a = show * (0.35 + 0.65 * smooth(1.2, 3, q.d)); tag.call = r.call; tag.talk = r.talks; tag.near = false; if (model || q.d > reach || r.call >= 0 || r.talks) tags.add(tag);
    }
    crowd.end(); tags.end(dt, camera, W, H); if (view.filming) tags.mesh.visible = false; // çekimde ad levhası olmaz
  }
  return { update, /** Sürücüler başka yerden (tek kişilik yarışın rakipleri); boş verilince yine oda. */ source(s) { from = s || net; dirty = true; }, marks, list, slots, owns, crowd, tags, get ready() { return ready; }, /** Kareler yetişmediği için kısılan basamak, 0..2. */ get tired() { return tired; }, /** Kurulacak bir şey kaldı mı (araçlar). */ get busy() { return dirty || !warmed || !!birth || !!job || !!suit || list.some(q => q.own && q.own.look !== q.look || q.slot && !q.slot.ready); } };
}
