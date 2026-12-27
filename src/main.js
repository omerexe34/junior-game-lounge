import './core/compat.js';
import * as THREE from 'three';
import { Ground } from './core/ground.js';
import { createBus } from './core/events.js';
import { createInput } from './core/input.js';
import { sat } from './core/math.js';
import { aac, createNative } from './core/native.js';
import { stocked } from './core/crate.js';
import { drain, keepPrograms, prewarm } from './core/prewarm.js';
import { createFlow, tellFlow } from './core/flow.js';
import { createBlackBox } from './core/karakutu.js';
import { gpuName } from './core/device.js';
import { bench, createGpuProbe, createHeater, warmUp } from './core/bench.js';
import { openPhone } from './core/phone.js';
import { createLoop, createPacer } from './core/tempo.js';
import { advance } from './core/slice.js';
import { TOUCH, judge, leastPixels, mostPixels, pickQuality, ridePixels, roomPixels } from './core/quality.js';
import { byId, deriveStats, withBike, worn, PRO_LOADOUT } from './data/catalog.js';
import { driveSound } from './models/drive-kit.js';
import { lang, t, tn } from './i18n/index.js';
import { createWorld } from './world/index.js';
import { prepareTextures } from './world/materials.js';
import { openBaked } from './world/pismis.js';
import { createLife } from './world/life.js';
import { createRain } from './world/rain.js';
import { MUD } from './models/mud-map.js';
import { createPhysics } from './game/physics.js';
import { createTricks } from './game/tricks.js';
import { ACTION, createCamera, CAM_MODES, HELMET } from './game/camera.js';
import { createFx } from './game/fx.js';
import { gather, wash } from './game/mud.js';
import { createWeather } from './game/weather.js';
import { createCinema } from './game/cinema.js';
import { createShots } from './game/shots.js';
import { createTill } from './game/till.js';
import { createStore } from './game/store.js';
import { openNet } from './net/index.js';
import { wearOf } from './net/wear.js';
import { createTogether } from './game/birlikte.js';
import { createAssist } from './game/assist.js';
import { createBeceri } from './game/beceri.js';
import { createAvatar } from './game/avatar.js';
import { createGuide } from './game/guide.js';
import { createMissions } from './game/missions.js';
import { createFinale } from './game/finale.js';
import { createLessons } from './game/lessons.js';
import { freeThumbs } from './ui/thumbs.js';
import { createUI } from './ui/ui.js';
import { createLoadBar } from './ui/load-bar.js';
import { freeImages } from './models/images.js';
import { freePacks } from './models/packs.js';
import { createGoz, gozOf } from './game/aksiyon-goz.js';
import { createKaskKayit } from './game/kask-kayit.js';
import { createTelefon } from './game/telefon.js';
import { createSight } from './game/gorus.js';
import { createOturma } from './game/oturma.js';
import { createAlbum } from './game/telefon-album.js';
import { createStudio } from './game/film-cizim.js';
import { createFinisher } from './game/film-hazir.js';
import { createTrack } from './game/film-iz.js';
import { frameOf } from './game/telefon-kayit.js';
import { createRoom } from './ui/room.js';
import { lampOn, lampOff } from './models/lamp-light.js';
import { createAudio } from './audio/audio.js';
import { createReturn } from './ui/donus.js';

const $ = s => document.querySelector(s), REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* global __MAGAZA__ */
const MAGAZA = typeof __MAGAZA__ === 'boolean' && __MAGAZA__; // mağaza yapımı (build-apk.mjs --magaza)
const BOL_PARA = !MAGAZA; // oyunun sahibinin isteği: deneme sürümünde para sınırsız gelir, oyuncu Ayarlar > Diğer > Kayıt'ta değiştirir (store.js `bol`). Mağaza sürümünde hiç yoktur
const TRY_TIME = 180, WAKE = 0.6; // WAKE sn: menü arkasında duran dünya, bir değişiklikten sonra bu kadar çizilir
const ROOM = 13; // ms: dükkân açılırken ekranın bir yenilenişinde odanın kuruluşuna verilen süre
const SHOW = 3; // sn: sonuç kartının arkasında dünyanın yaşadığı süre (sular durulsun, konfeti insin)

async function boot() {
  const canvas = $('#game') || $('canvas'), root = $('#ui'), bus = createBus(), store = createStore(bus, { bol: BOL_PARA, magaza: MAGAZA }), query = new URLSearchParams(location.search), set0 = store.data.settings;
  const keepLevel = (level, key) => { store.setting('autoLevel', level); store.setting('autoKey', key); }; // ölçülen kademe bir dahaki açılışta hazır olsun
  let ride = () => null, snap = () => null, lost = false; // sürüş kurulana dek saklanacak yer, çizilecek resim yoktur
  if (set0.lang && set0.lang !== lang()) return location.reload(); // kayıt bu açılışta yedekten geldi (core/native.js): sayfanın başındaki dil seçimi onu göremedi
  const comeback = createReturn({ canvas, state: () => ride(), picture: () => snap(), onLost: () => { lost = true; store.save(); } });
  const quality = pickQuality(query.get('q') || set0.quality, { memo: { level: set0.autoLevel, key: set0.autoKey }, save: keepLevel }), baked = openBaked(quality.level), textures = prepareTextures(quality, baked); // dokular ayrı çekirdekte üretilir, dünya kurulurken hazır olur; hazır dünya paketi sayfanın yanındaysa o sırada iner
  const phone = await openPhone({ canvas, quality, query, touch: TOUCH, version: typeof __SURUM__ === 'string' ? __SURUM__ : '' }), { stage } = phone, renderer = new THREE.WebGLRenderer({ canvas: stage.target, context: stage.gl }); stage.use(renderer);
  renderer.shadowMap.enabled = quality.shadows; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = true;
  renderer.debug.checkShaderErrors = !TOUCH || query.has('q'); // telefonda her programın denetimi ekran kartını beklemek demek
  let awake = 0; const wake = () => { awake = WAKE; }; // duran dünyayı uyandırır (bkz. frame)
  let kutu = null, px = quality.px, ceil = 0, full = 0, sized = false; const probe = createGpuProbe(renderer.getContext()), most = () => ceil || (ceil = mostPixels(quality, px)), own = () => full || (full = mostPixels(quality, roomPixels(px))); // own: başlık, dükkân ve telefon kamerası, ekranın kendi piksellerine kadar. px: çizilebilecek en çok piksel; çok güçlü telefonda ölçüden sonra artar. ceil: pencerenin boyuyla birlikte bir kez hesaplanır (innerWidth okumak sayfayı o anda yerleştirir)
  const pacer = createPacer({ hz: phone.hz, late: stage.late, memo: phone.memo, mode: query.get('fps') || set0.fps, cap: most, own, floor: () => leastPixels(most(), innerWidth, innerHeight, quality.least), want: () => quality.want, apply: () => { sized = false; }, detail: k => setDetail(k), probe: probe && { sample: cb => probe.sample((hi, lo) => { kutu?.gpu((hi + lo) / 2); cb(hi, lo); }) } });
  stage.fit(innerWidth, innerHeight, 0.5);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.12, 2600), ground = new Ground();
  const input = createInput(canvas, a => onAction(a)); input.enabled = false;
  const audio = createAudio(bus, { helmet: byId[store.data.loadout.helmet]?.style !== 'none', touch: TOUCH, level: quality.level, bike: () => byId[wear().bike], hub: () => worn(wear(), 'hub'), drive: () => driveSound(byId[wear().bike], worn(wear(), 'mech')), seen: { has: k => !!store.data.done['dost:' + k], add: k => { store.data.done['dost:' + k] = 1; store.touch(); } } }); // sesler dünya kurulurken ayrı bir işçide üretilir
  let ui = null, net = null; const bar = createLoadBar({ bar: $('#load-bar'), text: $('#load-text') }), early = (p, s) => { performance.mark('jf:yukle ' + p); bar(p, s); };
  const step = async (p, s) => { early(p, s); await new Promise(r => setTimeout(r)); };
  await stocked; const world = await createWorld({ scene, renderer, ground, quality, textures, baked, progress: early });
  const life = createLife({ scene, world, ground, quality, mats: world.mats, bus });
  const rain = createRain({ scene, level: quality.rich ? 'high' : quality.level, ground }), weather = createWeather({ mode: () => store.data.settings.weather, shared: () => net?.sky?.rain, clock: () => (net?.sky ? net.clock.now() : store.data.stats.time * 1000) });
  const missions = createMissions({ scene, world, ground, store, bus, quality }); if (missions.markers) missions.markers.eye = camera; // bakış dışındaki işaretler çizilmez
  world.env.setHour?.(store.data.settings.hour ?? 17.2);
  world.env.update(0.016, { camera, player: { pos: new THREE.Vector3(0, 0, 0) }, time: 0 }); renderer.compile(scene, camera); // gölgelendiriciler, aşağıdaki işler sürerken arka planda derlenir

  // Oyuncu. Başlık ekranında sinema sürücüsünü oynatır (demo): kendi bisikleti ve giysisiyle, ama filmin transferlerine yeten hız ve dengeyle; olayları görev ve ödüllere ulaşmaz.
  // Deneme sürüşü (trial): dükkândaki bisiklet TRY_TIME saniye bedava sürülür.
  let shown = store.data.loadout, demo = true, trial = null; const wear = () => (trial ? withBike(store.data.loadout, trial.id) : store.data.loadout);
  const pbus = { on: bus.on, emit(k, d) { if (!demo) bus.emit(k, d); } };
  let stats = deriveStats(wear()); const film = deriveStats(PRO_LOADOUT), ph = createPhysics({ ground, bus: pbus, stats: () => (demo ? film : stats), geo: () => byId[wear().bike].geo, obstacles: life, wet: () => weather.wet }), P = ph.player;
  const tricks = createTricks({ bus, player: P }), cam = createCamera({ camera, ground, input, reduced: REDUCED }), fx = createFx({ scene, renderer, ground });
  for (const k of ['sound', 'music', 'hub', 'friend']) audio.setVolume?.(k, store.data.settings[k]); audio.dost(store.data.settings.dost, store.data.settings.dostdil);
  const S = store.data.settings; input.sens = S.sens ?? 1; input.invert = !!S.invert; cam.mode = S.cam || 0; cam.zoom = S.uzak; cam.onZoom = z => store.setting('uzak', +z.toFixed(2)); cam.head = S.bas ?? 50;
  const avatar = createAvatar({ scene, ground, quality, player: P, loadout: wear(), cam, fx, isDemo: () => demo }), { vf, bike, rider, pose, endCrash, crashView } = avatar;
  const guide = createGuide({ scene, player: P, ground, world, missions, store, bus, quality }), assist = createAssist({ player: P, ground, world, missions, store, bus, guide }); createBeceri({ store, bus, player: P });
  const sp = world.spawn; ph.place(sp.x, sp.y, sp.z, sp.yaw); cam.snap(P);
  const cinema = createCinema({ camera, ground, world, ph, reduced: REDUCED }), shots = createShots({ camera }); let resumeAt = null;
  const finale = createFinale({ player: P, bus, missions, store }), lessons = createLessons({ player: P, ground, store, bus });
  /** Donanımı (yeniden) hemen giydirir; telefonda çeyrek saniye sürebilir: perde arkasında çağrılır (bkz. dressSoon). */
  function dress() { const l = wear(); undressed = false; fitting = null; stats = deriveStats(l); avatar.dress(l); pacer.excuse(0.6); }
  /** Hız ve denge hemen değişir; görünüş ise oyuncu dururken ya da bir ekran açıkken karelere yayılarak. Sürerken gelen hediye kareyi düşürmesin. */
  function dressSoon() { stats = deriveStats(wear()); undressed = true; fitting = null; }
  /** Film çekilirken üstündeki değişmez (iz tek donanımla çizilir): giysi film bitince giyilir. */ const filmed = () => !tel?.rec.on && (!kask || kask.yield());
  let undressed = false, fitting = null, fromRoom = false, tidy = false; const calm = () => ui.screen || P.mode === 'walk' || (P.mode === 'ride' && Math.abs(P.speed) < 0.5);
  /** Bekleyen giysi değişimi: dükkândayken vitrinden artan zamanda, dışarıda sakin anlarda adım adım. Bitmeden dükkândan çıkılırsa kalanı perde arkasında. */
  /** Kamera sürücüye bir kol boyu yakınken ayrıntılı giyinir: öz çekimde ve kask kamerasında (orada kollarla eller hep ekrandadır, bedenin kalanı çizilmez). Telefon inmeye başlayınca ya da görünüş değişince eskisine döner; geçiş sürerken de biter, ayrıntılı ağ yola çıkmasın. */
  let near = false, back2 = false, up0 = 0; function closeUp() { const f = avatar.tel?.f; if (!f) return; const eye = (cam.mode === HELMET || cam.chin && !cam.pole) && P.mode !== 'walk', on = eye || f.k >= up0 && (f.self > 0.02 || near && f.k > 0.01); up0 = f.k; if (on !== near && rider.fine(near = on)) { undressed = true; fitting = null; back2 = eye || !on; } }
  function redress(room) {
    closeUp();
    if (undressed && !veiled) {
      if (manualStep) { if (!room && (back2 || calm()) && filmed()) { dress(); back2 = false; } } else if (fromRoom && !room) { undressed = false; cut(dress, 120); } else if ((room ? shopRoom.ready && !shopRoom.show.busy : back2 || calm()) && filmed()) { fitting ||= avatar.dressing(wear()); if (advance(fitting, 4)) { fitting = null; tidy ||= back2; undressed = back2 = false; } }
    }
    if (fromRoom && !room) tidy = true; if (tidy && !undressed && !room && !veiled) { tidy = false; tidyUp(); } // bakılan bütün malların çözülmüş verisi bellekte kalmasın
    fromRoom = room;
  }
  /** Odadaysa arkadaşlarının yanındaki kendi yeri. */
  let together = null; const beside = q => together?.spot(q) || q;
  /** Başlıkta görev işaretleri (takılar, altın dişliler) çizilmez: film temiz kalır, 9 bin üçgen eksilir. İlk çizimleri açılış ısınmasında yapıldığı için geri gelirken takılma olmaz. */
  const signs = on => { const g = scene.getObjectByName('isaretler'); if (g) g.visible = on; };
  function startDemo() {
    if (demo) return; missions.active && missions.abort(); missions.result(true); endCrash(); seat.off(); if (P.mode === 'walk') ph.dismount(); const q = finale.phase === 'sea' && finale.sea.shore; resumeAt = q ? { x: q[0], y: ground.height(q[0], q[1], 4), z: q[1], yaw: q[2] } : { x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw };
    finale.clear(); shots.drop(); playing = false; demo = true; flag.visible = false; signs(false); cinema.start();
  }
  /** Hattın tepesinde, yuvarlanırken bırakır: ilk takı geçince süre işler. */
  function fly(id) { const q = beside(missions.rollPoint(id)); endCrash(); ph.clearSafe(); ph.place(q.x, q.y, q.z, q.yaw, q.v); bus.emit('respawn', { travel: true }); missions.fly(id); }
  function endDemo() {
    if (!demo) return; cinema.stop(); demo = false; tricks.clear(); ph.clearSafe(); lessons.begin(); const q = beside(resumeAt || sp), l = !resumeAt && missions.nextLine(); if (l) fly(l.id); else { ph.place(q.x, q.y, q.z, q.yaw); bus.emit('respawn', { travel: true }); } flag.visible = !!marker; signs(true); rider.group.visible = true;
  }

  // İşaret (oturum noktası)
  const flag = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 1.5, 8), new THREE.MeshStandardMaterial({ color: '#f4efe2' })), cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.4, 6, 1), new THREE.MeshStandardMaterial({ color: '#ffc629', side: THREE.DoubleSide, roughness: 0.8 }));
  pole.position.y = 0.75; cloth.position.set(0.32, 1.27, 0); flag.add(pole, cloth); flag.visible = false; scene.add(flag); let marker = null;

  // Geçiş perdesi
  const veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;background:#14202b;opacity:0;pointer-events:none;transition:opacity .22s;z-index:5'; document.body.append(veil); let veiled = false;
  /** Perdeyi k saydamlığına ms sürede getirir (0: hemen). */
  const curtain = (k, ms) => { veil.style.transition = ms ? `opacity ${ms}ms` : 'none'; veil.style.opacity = k; void veil.offsetWidth; };
  const cut = (fn, ms = 240) => { if (veiled) return false; veiled = true; curtain(1, ms * 0.9); setTimeout(() => { fn(); if (undressed && filmed()) dress(); cam.snap(P); setTimeout(() => { curtain(0, ms * 0.9); veiled = false; }, 60); }, ms); return true; };
  /** Başlıktan sürüşe: kısa bir perdeyle hattın başına. Dükkândan yeni giysiyle gelindiyse giydirme de o perdenin arkasında yapılır. */
  let warned = store.persistent; // tarayıcının deposu kapalıysa (gizli sekme, engellenmiş çerez) oyuncu bilsin
  function begin() {
    if (veiled) return void setTimeout(begin, 50);
    if (!warned && !manualStep) { warned = true; setTimeout(() => bus.emit('toast', { text: t('This browser does not keep your save'), sub: t('Copy it before you leave: Settings, Save data'), kind: 'bad' }), 1500); }
    const go = () => { pacer.scene('ride'); pacer.settle(); endDemo(); playing = true; pacer.excuse(1); if (document.hidden) pauseNow(); }; if (manualStep) go(); else cut(go, 160);
  }

  let others = null; const shopRoom = createRoom({ renderer, quality, scene, progress: k => ui.showroomWait(k) }), tidyUp = () => { freePacks(); freeImages(); freeThumbs(); };
  let playing = false, hitstop = 0, zone = '', nearZone = '', zoneT = 0, ringT = 0; const ahead = { x: 0, z: 1 }, view = { camera, player: P, time: 0, hour: 17, fallen: crashView.pos, wet: 0, rain: 0, open: 1, /** Ayar: sert düşüşte bisiklet kırılsın mı (kendi ve arkadaşınki). */ get fragile() { return store.data.settings.kirik !== false; } };
  const teleport = (x, y, z, yaw, then, v = 0) => cut(() => { endCrash(); ph.clearSafe(); ph.place(x, y, z, yaw, v); bus.emit('respawn', { travel: true }); then?.(); });
  /** Kart kapandı, oyuncu burada kalıyor: denizdeki rıhtıma alınır. */
  function ashore() { const q = finale.phase === 'sea' && finale.sea.shore; if (q) teleport(q[0], ground.height(q[0], q[1], 4), q[1], q[2]); else { finale.clear(); shots.drop(); } }
  function endTry(silent) { if (!trial) return; const b = byId[trial.id]; trial = null; dressSoon(); if (!silent) bus.emit('toast', { text: t('Test ride over'), sub: t('The {bike} is back in the shop', { bike: t(b.name) }), kind: 'info' }); }
  let portraits = null; const portrait = async wear => { portraits ||= import('./game/portre.js').then(m => m.createPortraits({ stage, renderer, quality, calm: () => !!ui.screen })); return (await portraits)(wear); }; // oda sayfasındaki sürücü resimleri
  const arrows = scene.getObjectByName('yol-oklari') || {}; // yoldaki yön okları çekime girmez
  const album = createAlbum(), iz = createTrack({ scene, renderer, world, self: [avatar.bike.group, avatar.rider.group], look: () => avatar.dressed }), lensAt = {}; let filming = false, eye = null; // filmin izi: kaydederken en iyi kalitede yeniden çizilsin diye (game/film-iz.js, game/film-cizim.js)
  const track = { start: () => iz.start(), shot(t) { const g = cam.film && !tel.up && !shots.busy ? gozOf(kask.camera) : null, oran = innerWidth / innerHeight; if (g && (eye?.goz !== g || eye.oran !== oran)) eye = { ...g, goz: g, oran }; /* düşük ayarda ekranda mercek geçişi yoktur ama film onunla çizilir: açı da onunki olur */ const k = g && !goz.on ? 1 + g.fici / 2 : 1; iz.frame(t, camera, 2 * Math.atan(Math.tan(camera.fov / 114.592) * k * frameOf(innerWidth, innerHeight, lensAt).h / innerHeight) * 57.2958, view.zoom || 1, P, view.time, world.env, g && eye); }, stop(ms) { const q = iz.stop(); if (q) q.ms = ms; return q; } };
  /** Film çizilirken oyunun döngüsü durur, ekranda duran resim yerinde kalır. */ async function hold(on) { if (on) stage.sharpen(camera, drawWorld); filming = on; native.awake(on); }
  /** Film çekildiği donanımla çizilsin. Dönen işlev şimdikini geri giydirir. */ function wearFilm(look) { const was = avatar.dressed; if (!look || JSON.stringify(look) === JSON.stringify(was)) return null; fitting = null; avatar.dress(look); return () => { avatar.dress(was); tidy = true; pacer.excuse(0.6); }; }
  const studio = createStudio({ renderer, stage, scene, camera, world, view, player: P, draw: () => drawWorld(), hold, wear: wearFilm }), finish = createFinisher({ album, studio, aac, stamp: (...a) => kask.stamp(...a) });
  const sight = createSight({ ground, world }), tel = createTelefon({ scene, camera, ground, world, sight, life, quality, player: P, ph, input, avatar, cam, bus, view, stage, album, track, finish, sound: () => audio.tap(), draw: () => drawWorld(), grain: mp => pacer.grain(mp), others: load => (load ? drawOthers() : others), friends: () => net?.riders, moveTo: (q, then) => teleport(q.x, q.y, q.z, q.yaw, () => { ph.dismount(); P.pos.set(q.x, q.y, q.z); then(); }), place: () => zone });
  avatar.carry(tel.mesh.material); const seat = createOturma({ camera, ground, world, sight, life, player: P, ph, avatar, cam, bus, view, tel, others: () => others, room: () => !!net?.room, closed: () => byId[wear().helmet]?.style === 'full' }); // bankta oturma ve izleme
  const kask = createKaskKayit({ store, bus, album, track, finish, player: P, tel, sound: () => audio.tap(), place: () => zone, level: quality.level }), goz = createGoz(renderer, quality.level); // kasktaki kamera ve onun gözü
  /** "Aksiyon" görünümü takılı kamerasız kalmaz: kayıt açılınca, kamera ya da tam kask çıkınca takip kamerasına döner ve öyle saklanır. */
  const unmount = () => { if ((store.data.settings.cam || 0) === ACTION && !kask.camera) { cam.mode = 0; store.setting('cam', 0); } }; unmount(); for (const e of ['equip', 'gift', 'reset', 'load']) bus.on(e, unmount);
  const actions = {
    portrait, wear: () => wearOf(store.data),
    /** Dükkândaki bisikleti almadan dener. */
    tryBike(id) { if (byId[id]?.slot !== 'bike') return false; trial = { id, left: TRY_TIME }; dressSoon(); if (demo) return true; bus.emit('toast', { text: t(byId[id].name), sub: tn('Yours for {n} minute|Yours for {n} minutes', Math.round(TRY_TIME / 60)), kind: 'good' }); return true; }, endTry() { endTry(); }, get trial() { return trial; },
    play() { audio.unlock(); hush(); begin(); }, resume() { audio.unlock(); hush(); }, /** Başlık ekranına dön (sinema yeniden başlar; Oyna deyince kalınan yerden sürer). */ title() { ui.open('title'); const go = () => { if (manualStep) startDemo(); else if (ui.screen && !cut(startDemo, 160)) setTimeout(go, 50); /* beklerken Sür'e basıldıysa film kurulmaz */ }; go(); }, respawn() { if (!demo) cut(() => { const c = P.mode === 'crash'; endCrash(); ph.respawn(c ? 1 : 2); }, P.mode === 'crash' ? 150 : 240); },
    setMarker() { if (demo) return; if (P.mode === 'crash' || !P.grounded) return bus.emit('toast', { text: t('Land first'), kind: 'bad' }); marker = { x: P.pos.x, y: P.pos.y, z: P.pos.z, yaw: P.yaw }; flag.position.copy(P.pos); flag.visible = true; bus.emit('toast', { text: t('Flag planted'), sub: TOUCH ? t('Come back here from the map') : t('Press G to come back here'), kind: 'info' }); },
    gotoMarker() { if (!marker) return bus.emit('toast', { text: t('Plant a flag first'), sub: TOUCH ? '' : t('Press T'), kind: 'bad' }); teleport(marker.x, marker.y, marker.z, marker.yaw); },
    /** Haritadan işaret. Denize konmaz: false döner. */
    markAt(x, z, y0) { const y = ground.height(x, z, y0 != null ? y0 + 1 : 400); if (y < 0.3) return false; marker = { x, y, z, yaw: P.yaw }; flag.position.set(x, y, z); flag.visible = true; },
    travel(id) { const s = world.shuttleStops.find(q => q.id === id); if (s) { missions.active && missions.abort(); const q = beside(s); teleport(q.x, q.y, q.z, q.yaw); bus.emit('toast', { text: t(s.name), sub: t('The shuttle dropped you off'), kind: 'info' }); } },
    /** Yukarı çık: istenen (yoksa sıradaki) hattın tepesine. liftList: hangisi olduğunu seçtirir. */
    lift(id = missions.nextLine()?.id) { if (!demo && missions.rollPoint(id)) cut(() => fly(id)); }, liftList() { ui.open('quick'); }, /** Kartın solu kaplı: sürücü sağdaki açıklığa kayar. k: ekranın payı, 0 düz bakış. */ yana(k) { const w = innerWidth, l = innerHeight; if (k && w > l) camera.setViewOffset(w, l, -k * w, 0, w, l); else camera.clearViewOffset(); }, garage() { ui.open('garage'); }, /** Oyna nereden başlatır: hattın adı ya da kalınan yer. Sürüşten dönerken başlık, yer kaydedilmeden (perdeden) önce açılır. */ where: () => (resumeAt || !demo ? t('Where you left off') : t(missions.nextLine()?.name || '')),
    startMission(id) { if (missions.rollPoint(id) && !missions.rivals.ready()) return actions.lift(id); /* rakipli yarış listeden ışıklarla başlar */ const at = missions.startPoint(id); if (!at) return missions.start(id); if (missions.active) missions.abort(); teleport(at.x, at.y, at.z, at.yaw, () => missions.start(id)); /* önce ışınlan, sonra başlat: yoksa kendi ışınlanmamız hile sayılır */ }, abortMission() { missions.abort(); }, /** Odadaki herkese bu hatta yarış önerir. */ raceTogether(id) { if (net?.room) together?.propose(id); else actions.lift(id); },
    /** Transferin gerisine götürür ve onu hedef yapar. Önce ışınlan, sonra başlat: ışınlanma göreve hile sayılmasın. */
    gotoTransfer(id) { const at = missions.runUp(id); if (missions.active) missions.abort(); if (at) teleport(at.x, at.y, at.z, at.yaw, () => missions.start(id)); else missions.start(id); },
    /** Garajda göbeği dinletir: arka teker kalkar, elle döndürülür. */ spinHub(id) { shopRoom.show?.spinHub(); audio.spinHub(byId[id].voice ? byId[id] : worn({ ...shown, hub: id }, 'hub')); },
    preview(l) { shown = l || store.data.loadout; shopRoom.show?.setLoadout(shown); }, focus(s) { shopRoom.show?.focus(s); }, /** Toplanan kadro tezgâhta mı, hangi parça takılmayı bekliyor. */ bench(on, part) { shopRoom.show?.bench(on, part); }, /** Vitrinde dokunulan parçanın yuvası. */ pick(x, y) { return shopRoom.show?.pick(x, y); },
    /** Ayarlar > Görüntü: bu telefonda son sürüş nasıl aktı. */
    flow() {
      const d = kutu.doc, s = pacer.state, f = { ...s, gpu_ms: s.gpu, samples: stage.samples, level: quality.level, gpu: gpuName(renderer.getContext()), ride: flow.report(), sent: kutu.wrote, box: kutu.ready, version: native.version, mode: set0.fps, phone: { model: d.aygit.model, os: d.aygit.os, screen: d.aygit.ekran }, blame: kutu.blame(kutu.seconds - 120), first: d.ilk, losses: d.kopma, heap: Math.round((performance.memory?.usedJSHeapSize || 0) / 1048576) };
      return Object.assign(f, tellFlow(f)); // cumle: oyuncuya; yazi: kopyalanacak özet
    }, report: () => kutu.text(),
    /** Sayfayı yeniler (dil ya da görüntü kalitesi değişti); oyuncu aynı yere, verilen ekrana döner. */ renew(screen) { store.save(); comeback.renew(screen, store.data.settings.lang); },
    look(what, no, x, y) { return shopRoom.show?.look[what](no, x, y); }, zoom(d) { shopRoom.show?.zoom(d); }, inset(o) { shopRoom.show?.setInset(o); }, toggleBike() { ph.dismount(); }, clearMarker() { marker = null; flag.visible = false; }, get marker() { return marker; },
  };
  ui = createUI({ root, store, bus, input, actions, missions, world, touch: TOUCH, tel, seat, kask }); stage.tap = (src, x, y, w, h) => { tel.frame(src, x, y, w, h); kask.frame(src, x, y, w, h); };
  bus.on('ui-open', d => ui.open(d.screen)); bus.on('goto', d => (d.stop ? actions.travel(d.stop) : teleport(d.x, d.y, d.z, d.yaw)));

  let arka = cam.mode < HELMET ? cam.mode : 0;
  function onAction(a) {
    if (!ui || demo && !ui.screen) return; if (ui.screen) { if (a === 'pause' || (a === 'map' && ui.screen === 'map') || (a === 'missions' && ui.screen === 'missions')) ui.back ? ui.back() : ui.close(); return; }
    if (!playing) return;
    if (a === 'film') return kask.toggle(); if (a === 'phone') { if (!P.airborne && P.mode !== 'crash') tel.toggle(); return; } if (tel.up) { if (a === 'pause' || a === 'dismount') tel.close(); return; } if (seat.on && (a === 'dismount' || a === 'interact')) return seat.stand(); if (seat.on && (a === 'camera' || a === 'view' || a === 'marker')) return;
    if (a === 'pause' || a === 'map' || a === 'missions') return ui.open(a);
    if (a === 'view') { if (cam.mode < HELMET) { arka = cam.mode; cam.mode = HELMET; } else cam.mode = arka; return store.setting('cam', cam.mode); } // göz düğmesi: arkadan hangi uzaklıkta bakıyorsa oraya döner
    if (a === 'camera') { cam.mode = cam.mode + 1; if (cam.mode === ACTION && !kask.camera) cam.mode = 0; store.setting('cam', cam.mode); return bus.emit('toast', { text: t('Camera: {view}', { view: t(CAM_MODES[cam.mode]) }), kind: 'info' }); }
    if (a === 'marker') return actions.setMarker(); if (a === 'goto') return actions.gotoMarker(); if (a === 'bell') { const { model: kind } = worn(store.data.loadout, 'bell'); return kind && bus.emit('bell', { pos: P.pos, kind }); } // zili olmayan çalamaz
    if (a === 'respawn') return actions.respawn(); if (P.mode === 'crash') return;
    if (a === 'dismount') { if (!ph.dismount() && P.mode === 'ride') bus.emit('toast', { text: t('Slow down to get off'), kind: 'info' }); return; }
    if (a === 'interact') { const p = missions.prompt(P) || seat.offer && seat.prompt; if (p) p.run(); }
  }
  /** Sert düşüşte bisiklet kırılır (game/kirik.js). Dağılınca zaman bir an ağırlaşır; yarışta ağırlaşmaz, kalkma süresi de uzamaz. */
  const racing = () => missions.clocked || net?.race?.phase === 'run'; // saat işlerken gösteri beklemez, zaman ağırlaşmaz
  const clank = { name: '', g: 0.5, pan: 0.5, hits: 0 }; avatar.clatter = (name, g, x, y, z, P) => { const m = camera.matrixWorld.elements, dx = x - m[12], dy = y - m[13], dz = z - m[14], d = Math.hypot(dx, dy, dz); clank.name = name; clank.g = g / (1 + Math.max(0, d - 4) * 0.12); clank.pan = d > 0 ? (dx * m[0] + dy * m[1] + dz * m[2]) / d * 0.7 : 0; clank.hits = P.hits; bus.emit('parca', clank); };
  bus.on('crash', () => { hitstop = REDUCED ? 0 : 0.05; cam.kick(0.9); avatar.fragile = view.fragile; avatar.startCrash(ph.matrix); { const g = avatar.broken.grade; if (g) bus.emit('kirik', { grade: g, part: P.hurt.part }); avatar.heavy.begin(g > 1 && !REDUCED && !racing()); } fx.burst(P.pos, P.mat, 0.8, P); store.data.stats.crashes = (store.data.stats.crashes || 0) + 1; });
  bus.on('land', d => { if (d.quality !== 'crash' && d.airTime > 0.2) { const k = sat(d.impact / 11); if (d.seat) fx.burst(P.pos, 'basamak', 0.45 + k * 0.5, P); else if (k > 0.12) fx.burst(P.pos, P.mat, k * 0.8, P); cam.kick(k * 0.6); } });
  bus.on('chain', d => { if (d.phase === 'link' && d.n > 1) cam.open(Math.min(1, 0.4 + d.n * 0.1)); });
  bus.on('stairs', d => { if (d.phase === 'floor') { cam.kick(0.22 + d.v * 0.05); fx.burst(P.pos, P.mat, sat(d.v / 12), P); } });
  bus.on('splash', d => { wash(); fx.splash(d.pos); endCrash(); bus.emit('toast', { text: t('You fell in the sea'), kind: 'bad' }); }); bus.on('respawn', () => { endCrash(); shots.drop(); if (!veiled) cam.snap(P); }); bus.on('jump', d => { if (d.k > 0.3) fx.burst(P.pos, P.mat, 0.12 * d.k, P); });
  // Final: rıhtımdan denize. Kamera uçuşu yandan izler; suya girince sıçrama, konfeti ve yazı; ardından sonuç kartı
  bus.on('leap', ({ sea: q }) => { const c = Math.cos(q.yaw), n = Math.sin(q.yaw); shots.side(q.x - c * 9 + n * 5, 2.4, q.z + n * 9 + c * 5, 0.45); });
  bus.on('plume', ({ pos }) => fx.splash(pos, 2.1)); bus.on('dive', ({ pos }) => { wash(); fx.splash(pos, 1.7); missions.markers.burst(pos.x, 1.4, pos.z); ui.shout(t('Big splash!')); });
  bus.on('bump', d => { cam.kick(sat((d.impact || 0) / 14)); if (d.x !== undefined && d.speed > 3.5) fx.sparks(d.x, d.y + 0.25, d.z, d.nx, d.nz, P.vel.x, 0.4, P.vel.z, Math.round(3 + d.impact * 1.4), 'stone'); });
  bus.on('edge', () => { if (!demo) bus.emit('toast', { text: t('The road ends here'), sub: t('Turn back'), kind: 'info' }); });
  bus.on('equip', e => { if (e?.slot === 'bike') trial = null; dressSoon(); });
  let ownMusic = false; bus.on('setting', ({ key, value }) => { if (key === 'music') { ownMusic = value > 0; hush(); } if (key === 'sens') input.sens = value; else if (key === 'bas') cam.head = value; else if (key === 'invert') input.invert = value; else if (key === 'hour') { if (!net?.room) world.env.setHour?.(value); } else if (key === 'cam') cam.mode = value; else if (key === 'sound' || key === 'music' || key === 'hub' || key === 'friend') { audio.setVolume?.(key, value); if (key === 'friend') audio.dostDene(); } else if (key === 'dost' || key === 'dostdil') { const s = store.data.settings; audio.dost(s.dost, s.dostdil); audio.dostDene(); } else if (key === 'fps') { pacer.setMode(value); native.fps?.(value); } else if (key === 'quality') { const q = pickQuality(value, { memo: { level: set0.autoLevel, key: set0.autoKey } }); quality.dpr = q.dpr; px = quality.px = q.px; quality.want = q.want; quality.least = q.least; quality.auto = false; ceil = hall = 0; pacer.reset(); } });
  for (const e of ['pointerdown', 'keydown']) addEventListener(e, () => audio.unlock(), { once: true });

  /** Kare temposu yükü azaltınca ya da artırınca: 2 tam, 1 az, 0 en az. */
  function setDetail(k) { world.setDetail?.(k); life.setDetail?.(k); fx.setDetail?.(k); rain.setDetail(k); }
  /** Arkada başka bir uygulama müzik çalıyorsa oyunun müziği susar; oyuncu Müzik ayarına dokunduysa oyununkini istiyordur. */
  const hush = () => audio.otherMusic(!ownMusic && native.otherMusic);
  /** Bu aygıtta oyun gerçekte nasıl aktı? Kademe yanlış seçildiyse bir dahaki açılış doğrusuyla başlar. */
  function learn() { const v = quality.auto && judge(quality.level, pacer.tally, set0.autoKey); if (v) keepLevel(v.level, v.key); phone.save(pacer, gpuName(renderer.getContext())); }
  // Boyu değişen tuvalin içi silinir. Yeni boy bu yüzden bir sonraki çizimin hemen önünde verilir; çizimden sonra verilirse ekran bir kare kararır
  const size = () => { if (!sized) { sized = true; stage.fit(innerWidth, innerHeight, pacer.top); stage.scale(pacer.mp); } };
  function resize() { sized = false; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); shopRoom.resize(innerWidth, innerHeight); wake(); }
  let resizeT = 0; const refit = () => { ceil = full = 0; pacer.refit(); resize(); }, later = () => { refit(); clearTimeout(resizeT); resizeT = setTimeout(refit, 260); }; // telefonda dönüşün ölçüsü gecikmeli gelir
  addEventListener('resize', later); addEventListener('orientationchange', later); visualViewport?.addEventListener('resize', later);
  let till = null; const native = createNative({ onBack: () => goBack(), onPause: () => { pauseNow(); store.save(); }, onResume: () => { hush(); till?.resume(); }, onSound: () => hush(), onLink: () => arrive(), onHush: () => { tel.stop(); kask.stop(); } }); ui.native = native; hush(); // başlık müziği başlamadan sorulur
  /** Android geri tuşu: açık ekranı kapatır, oyundaysa molaya alır; başlıkta false döner (kabuk uygulamayı küçültür). */
  let leaving = false; // tam kalitesi alınmamış film varken oyundan çıkaran ilk geri tuşu o filmi açar
  function goBack() { if (ui.screen === 'title' || !ui.screen && !playing) { if (!finish.waiting || leaving) return false; leaving = true; ui.open('galeri', { id: finish.next }); ui.tell({ text: t('Your film is not saved in full quality yet'), sub: t('Save it before you close the game') }); return true; } if (ui.screen) ui.back ? ui.back() : ui.close(); else if (tel.up) tel.close(); else if (seat.on) seat.stand(); else ui.open('pause'); return true; }
  const pauseNow = () => { tel.stop(); kask.stop(); if (playing && !ui.screen) ui.open('pause'); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pauseNow(); learn(); store.save(); } }); addEventListener('gamepaddisconnected', pauseNow);
  // Sayfa yenilenirse dönülecek yer (ui/donus.js). Havadaysa kalkışına, düştüyse yardımın seçtiği yere, denizdeyse rıhtıma dönülür
  ride = () => {
    if (demo || !playing) return null; const p = P.pos, c = P.comeback, sea = finale.phase === 'sea' && finale.sea.shore, y = sea && ground.height(sea[0], sea[1], 4);
    const at = sea ? [sea[0], y, sea[1], sea[2], 0] : P.mode === 'walk' || P.mode === 'ride' && P.grounded ? [p.x, p.y, p.z, P.yaw, P.mode === 'ride' ? P.speed : 0] : P.mode === 'crash' && c?.ok ? [c.x, c.y, c.z, c.yaw, c.speed] : [P.from.x, P.from.y, P.from.z, P.fromYaw, P.mode === 'ride' ? P.speed : 0];
    return { at: at.map(v => +v.toFixed(3)), task: missions.keep(), trial: trial && [trial.id, trial.left] };
  };
  /** Ekrandaki resim: çizimden sonra tuval boşalır, bakılacaksa yeniden çizilir. */
  snap = () => stage.snapshot(roomScreens[ui.screen] && shopRoom.ready && shopRoom.show ? drawRoom : drawWorld);
  /** Yenilenen sayfa: başlığa uğramadan aynı yerde, molada. */
  function comeBack({ at: [x, y, z, yaw, v], task, trial: tried }) {
    cinema.stop(); demo = false; tricks.clear(); ph.clearSafe(); lessons.begin(); ph.place(x, y, z, yaw, v); if (tried && byId[tried[0]]) { trial = { id: tried[0], left: tried[1] }; dressSoon(); }
    playing = true; missions.load(task); rider.group.visible = true; pose(0.016); cam.snap(P); ui.open('pause');
  }

  const hud = { player: { x: 0, y: 0, z: 0, yaw: 0 }, combo: null, touch: TOUCH, wheelie: { W: P.wheelie, x: 0.5, y: 0.5, mile: null } }, tekerAt = new THREE.Vector3(); let after = 0; // after: kartın arkasında dünyanın yaşayacağı süre
  // Mola, harita, görevler, ayarlar: arkadaki dünya durur, son resim ekranda kalır. Yalnız ekran açılınca, ayar ya da pencere değişince WAKE sn çizilir; sonra bir kez ekranın kendi piksellerine netleşir (stage.sharpen) ve hiç çizilmez. Telefon menüde soğur.
  let behind = null, rest = false, turnNo = 0; const flow = createFlow(); kutu = createBlackBox({ store, bus, player: P, renderer, pacer, quality, version: native.version, screen: () => (ui.screen ? ui.screen : demo ? 'baslik' : ''), gpu: gpuName(renderer.getContext()), camera, canvas, steady: () => playing && !veiled && !shots.busy && !finale.phase && P.mode === 'ride' });
  bus.on('setting', wake); document.addEventListener('visibilitychange', wake);
  const roomScreens = { shop: 1, garage: 1 }; 

  let titled = false, crew = null; const R = missions.rivals, friends = () => !!net?.room && net.count > 1, whom = () => others?.source(tel.cast || (R.racing || !friends() && R.ready() ? R : null)) /* yarışın ortasında arkadaş gelirse rakipler bitişe dek kalır; telefon dublör istediyse o */; R.busy = friends;
  /** Arkadaşların yarışı başlıyor: hangi ekranda olursa olsun oyuncu çizgiye gelir. */
  function summon(at, then) { ui.close(); audio.unlock(); hush(); const go = () => (veiled ? setTimeout(go, 60) : cut(() => { if (demo) endDemo(); endCrash(); ph.clearSafe(); ph.place(at.x, at.y, at.z, at.yaw); bus.emit('respawn', { travel: true }); then(); })); go(); }
  const opened = openNet({ store, bus, world, player: P, ground, reach: native.reach, mic: native.mic }).then(n => { net = n; together = createTogether({ net, missions, ground, player: P, bus, enter: summon, teleport: (q, then) => teleport(q.x, q.y, q.z, q.yaw, then, q.v) }); ui.bind({ net, together }); arrive(); }); // birlikte sürüş; oyuncu istemeden ağa çıkmaz
  ui.till = till = createTill({ native, store, bus, net: () => net }); opened.catch(() => {}).then(() => till.start()); // yarım kalmış satın almalar açılışta tamamlanır
  /** Öteki sürücüler: odadaki insanlar ya da yarıştaki rakipler. İkisi bir arada olmaz: arkadaşlarla sürerken rakip onlardır. İlk odada ya da ilk inişten sonra yüklenir: yeni oyuncu bedelini ödemez. */
  const drawOthers = async () => { await (crew ||= load()); whom(); return others; }, load = async () => { await opened; others = (await import('./game/others.js')).createOthers({ scene, renderer, camera, ground, quality, net, bus, player: P, view }); R.warm(); };
  bus.on('net', () => { if (net?.room || others) drawOthers(); }); bus.on('mission', e => { if (e.state !== 'start') drawOthers(); }); bus.on('setting', () => { if (store.data.settings.rivals === false && R.on) R.end(); if (others) whom(); });
  bus.on('net', e => { if (e.what === 'talk' || e.what === 'room') audio.under(!!net?.voice.loud); }); // arkadaş konuşurken oyun kısılır
  /** Davet bağlantısıyla gelindi: başlık açılınca ya da sürerken Online ekranı açılır, odaya girilince sürüş başlar. */
  function arrive() { const link = net && titled && native.link(); if (link && net.invited(link)) ui.open('online', 'davet'); }
  let paint = null; // bu karede çizilecek yer (drawWorld | drawRoom); menü arkasında uyuyan dünya için boş
  /** Oyunu bir kare ilerletir. real: gerçek zaman (girdi, arayüz, ses). dt: dünyanın zamanı; çarpışma anında, derste ve finalde ağırlaşır (fizik, sürücü, izler, kamera, canlılar birlikte). */
  function update(real) {
    paint = null; rest = false; const scr = ui.screen, room = roomScreens[scr]; if (scr !== behind && playing) { if (scr === 'kart') after = SHOW; else if (scr && !behind) missions.settle(); }
    const paused = !!scr && !(scr === 'kart' && (after -= real) > 0); let dt = real; redress(room); input.enabled = playing && !scr; if (scr && !demo) ph.letGo(); if (hitstop > 0) { hitstop -= real; dt *= 0.15; }
    const inp = input.update(real, P.airborne && playing); if (demo) input.lookX = input.lookY = 0; if (!demo && !paused && !room) { finale.update(real); lessons.update(real, inp, !scr && !finale.phase); dt *= Math.min(finale.slow, lessons.slow, REDUCED ? 1 : missions.beat(real)); if (P.mode === 'crash') { const d = avatar.heavy.step(real, dt); P.crashT += dt - d; dt = d; } else avatar.heavy.stop(); } net?.update(real, paused, demo); view.lag = pacer.raw * 1000 / pacer.every; view.time += dt; view.hour = world.env.hour;
    if (room) {
      if (manualStep) shopWork(); const showroom = shopRoom.ready && shopRoom.show; ui.update(hud); audio.update(real, { player: P, view, paused: true }); if (showroom) { showroom.soil(store.data.loadout); showroom.update(real, manualStep ? 1e9 : undefined); paint = drawRoom; } return;
    } shopRoom.rest(real);
    if (demo) { // başlık ekranı
      guide.prepare();
      const d = dt * cinema.slow; if (!cinema.still) ph.step(d, cinema.input()); const L = P.landInfo; if (L && L.airTime > 0.25) fx.burst(P.pos, P.mat, sat(L.impact / 14), P); cinema.update(dt); pose(d); fx.update(d, P, 1 - 0.75 * (world.env.nightFactor || 0)); rider.group.visible = true;
    } else if (!paused) {
      if (!veiled && !manualStep) flow.add(pacer.raw, pacer.every / 1000); assist.update(dt); if (finale.step(dt)) { const out = assist.filter(inp, dt); finale.steer(out, inp); lessons.steer(out); if (seat.on) seat.step(dt, out, tel.up ? null : input); else ph.step(dt, out, tel.up ? tel.eye.yaw : cam.yaw); } tricks.update(dt); kutu.lap(0); missions.update(dt, P); if (P.mode === 'ride') store.data.stats.dist = (store.data.stats.dist || 0) + Math.sqrt(P.vel.x * P.vel.x + P.vel.z * P.vel.z) * dt;
      if (P.mode === 'crash' && assist.recover(inp, avatar.settled, avatar.risen, avatar.broken.grade > 1 && !racing() ? avatar.broken.t : 9)) actions.respawn();
      if (trial && (trial.left -= real) <= 0) endTry(); guide.update(dt, marker); kutu.lap(1);
      pose(dt); fx.update(dt, P, 1 - 0.75 * (world.env.nightFactor || 0));
      cam.goz = gozOf(kask.camera, !goz.on); cam.chin = kask.chin || (cam.mode === ACTION && !!kask.camera); cam.update(dt, P.mode === 'crash' ? crashView : P, avatar.headWorld()); shots.update(real, P); view.inside = cam.inside && !tel.up; rider.see(view.inside ? camera : null, cam.chin, cam.stick); rider.group.visible = view.inside || shots.busy || !cam.near; if (seat.on) seat.look(dt, real); tel.update(dt, real); if (view.filming !== tel.lens) arrows.visible = !(view.filming = tel.lens); kutu.lap(2);
      if (!scr && !veiled) { if (finale.ready) ui.open('kart', missions.result()); else if (finale.over) ashore(); }
    }
    kask.update(real, !!scr || !!demo); rider.filming = kask.on && kask.time % 1 < 0.55; pacer.film(kask.rec.on || tel.rec.on); if (scr !== behind) { behind = scr; wake(); } const asleep = paused && scr !== 'title' && !veiled && !manualStep && (awake -= real) <= 0;
    camera.updateMatrixWorld(); if (!asleep) { // başlık filmi hep açık havadadır
      weather.update(dt, demo); world.env.setWeather(weather); const drops = net?.sky && store.data.settings.weather === 'sunny' ? 0 : weather.rain; /* yağmuru kapatan telefon odada damlayı çizmez; gök, ıslak yol ve tutunma herkeste aynıdır */ rain.update(paused ? 0 : dt, drops, camera, !!view.inside, world.env); view.wet = weather.wet; view.rain = drops; view.open = rain.open; if (store.data.settings.mud === false) wash(); else if (!demo && !paused) gather(dt, Math.abs(P.speed), P.mat, P.grounded && P.mode === 'ride', weather.wet, weather.rain * rain.open, worn(store.data.loadout, 'fender').keep);
      if (drops > 0.01 && !paused && rain.open > 0.5) { const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; ahead.x = -e[8] / l; ahead.z = -e[10] / l; fx.rain(dt, drops, camera.position, ahead, P); }
    } others?.update(real, paused, demo); if (demo || !paused) life.update(dt, view); kutu.lap(3); if (!asleep) world.update(dt, view); kutu.lap(4); // canlılar kameranın yeni yerine göre seçilir
    cloth.rotation.y = Math.sin(view.time * 3) * 0.25;
    ringT -= real; if (ringT <= 0) { ringT = 0.4; keepPrograms(renderer); let z = '', br = 1e9; for (const q of world.zones) { const d = Math.hypot(q.x - P.pos.x, q.z - P.pos.z); if (d < q.r && q.r < br) { br = q.r; z = q.name; } } if (z !== nearZone) { nearZone = z; zoneT = 0; } else if (z && z !== zone && playing && (zoneT += 0.4) > 1.5) { zone = z; bus.emit('zone', { name: z }); } } // köşeden geçen girmiş sayılmaz
    hud.mode = P.mode; hud.speed = Math.abs(P.speed) * 3.6; hud.grounded = P.grounded; hud.airborne = !!P.airborne; hud.airTime = P.airborne ? P.airTime : 0; hud.combo = tricks.combo; hud.live = tricks.liveText(); hud.steps = P.stair.on ? P.stair.n : 0; hud.beat = P.onStairs && !P.airborne ? P.stair.rate : 0; hud.money = store.purse; hud.level = store.data.level; hud.xpK = store.xpK?.() ?? 0; hud.zone = zone; hud.prompt = playing && P.mode !== 'crash' && !finale.phase ? missions.prompt(P) || seat.scan(real, P.mode === 'walk' || !missions.active) : null;
    const front = P.stoppie.live; if (P.wheelie.on || front) { hud.wheelie.W = front ? P.stoppie : P.wheelie; hud.wheelie.mile = front ? null : missions.active?.run.far ?? null; hud.wheelie.won = missions.active?.run.won || 0; const q = tekerAt.set(0, front ? 1.05 : 0.95, front ? -0.85 : -0.35).applyMatrix4(vf.matrixWorld).project(camera), w = hud.wheelie; w.x = (q.x + 1) / 2 * innerWidth; w.y = (1 - q.y) / 2 * innerHeight; } // denge işareti bisikletin yanında durur
    hud.objective = missions.hud(); hud.way = guide.way(); hud.blips = missions.blips(); hud.charge = P.charge; hud.others = others?.marks; hud.dots = net?.dots; hud.camYaw = cam.yaw; hud.eye = cam.mode >= HELMET; hud.manual = P.manual; hud.canDismount = P.mode === 'walk' || (P.grounded && Math.abs(P.speed) < 3.5); hud.marker = marker; hud.fps = pacer.fps; hud.trial = trial; hud.hint = assist.hint; hud.stuck = P.stuck; hud.lesson = playing && !scr ? lessons.now : null; hud.lift = playing ? missions.lift : null; hud.earned = missions.earned;
    hud.player.x = P.pos.x; hud.player.y = P.pos.y; hud.player.z = P.pos.z; hud.player.yaw = P.yaw; ui.update(hud); kutu.lap(5); view.near = others?.list; audio.update(real, { player: P, view, paused, title: demo, lesson: demo ? null : lessons.now }); kutu.lap(6);
    if (asleep) { rest = true; return; } paint = drawWorld;
  }
  const lens = () => (goz.on && !filming && cam.film && !tel.up && !shots.busy ? gozOf(kask.camera) : null); // aksiyon kamerasından bakılıyor. Film çizilirken mercek bütün kareye sonra uygulanır (film-cizim.js)
  const drawWorld = () => { lampOn(world.env, P.pos, camera); avatar.lamps.update(world.env); renderer.render(scene, camera); lampOff(); const g = lens(), z = g && stage.size; if (g) goz.draw(g, z.width, z.height, z.full, world.env.nightFactor || 0); };
  const drawRoom = () => { shopRoom.show?.render(); keepPrograms(renderer); }; // parça değişince atılan gölgelendirici yeniden derlenmesin
  /** İlerletilmiş kareyi çizer; çizilecek bir şey yoksa false. */
  function draw() { if (!paint) { if (rest && !lens() && ++turnNo % 2) stage.sharpen(camera, drawWorld); /* mercek resmin bütününü büker, karo karo çizilmez */ return false; } size(); stage.draw(paint); return true; }
  /** Araçlar ve denemeler için: tek kare, baştan sona. */
  const frame = real => { update(real); draw(); stage.show(); };
  /** Dükkânın odası yalnız dükkân ya da garaj açıkken kurulur; o sırada dünyanın son karesi ekranda durur, menü çalışır. */
  function shopWork(ms) { if (!shopRoom.ready && shopRoom.work(shown, ms)) ui.showroomReady(); }
  let manualStep = false; const still = () => manualStep || lost || document.hidden || filming;
  // Kare ne zaman ilerletilir, ne zaman çizilir, ne zaman gösterilir: tempo.js. Aradaki görevde durum değişmiş olabilir (araç devraldı, bağlam koptu), ikisi de ayrıca bakar
  const posts = [], line = new MessageChannel(); line.port1.onmessage = () => posts.shift()(); const post = f => { posts.push(f); line.port2.postMessage(0); };
  const turn = createLoop({ pacer, stage, post, update(dt) { if (still()) return; kutu.begin(); update(dt); }, draw() { if (still()) return false; kutu.mark(); const drawn = draw(); kutu.lap(7); kutu.end(pacer.raw * 1000); return drawn; } });
  function loop(now) {
    requestAnimationFrame(loop); if (manualStep) return; const scr = ui.screen, room = roomScreens[scr]; if (room && !lost) shopWork(ROOM); // ekranın her yenilenişinde: kare hızı sınırı kurulumu yavaşlatmasın
    if (still()) return; probe?.look(); pacer.scene(room ? 'room' : veiled || (scr && scr !== 'title') ? 'still' : demo ? 'title' : tel.up ? 'lens' : 'ride'); turn(now);
  }
  /** Bu telefon bu sahneyi ne kadar sürede çiziyor? Kare hızı ve netlik buna göre bir kez, yükleme çubuğunun ardında seçilir (tempo.js boot). Önce kod ısınır: başlık filminin transferi perdenin ardında bir kez oynar. */
  async function measure() {
    const high = Math.min(1, most()), gl = renderer.getContext(), heat = createHeater(renderer), draw = mp => { stage.scale(mp); drawWorld(); }, empty = () => drain(gl); stage.fit(innerWidth, innerHeight, high); cinema.update(60);
    const warm = await warmUp({ high, draw, heat, drain: empty, step: () => update(1 / 60), rest: () => new Promise(r => setTimeout(r)) }); cinema.start();
    const b = bench({ high, draw, heat, drain: empty, warm }); heat.dispose(); if (TOUCH) px = ridePixels(px, b, phone.memo), ceil = full = 0; return b;
  }
  // Son hazırlık: her şey bir kez çizilir, ekran kartı işini bitirir, ekranın yenilenme hızı ölçülür; başlık ekranı takılmadan başlar
  audio.prepare(); await world.ready; renderer.compile(scene, camera); cinema.start(); ph.step(0.016, cinema.input()); cinema.update(0.016); pose(0.016); fx.burst(P.pos, 'dirt', 0.5, P); fx.update(0.016, P, 1); await step(0.97, t('Casting shadows'));
  world.update(0.016, view); life.update(0.016, view); await life.ready; prewarm(renderer, scene, camera); keepPrograms(renderer); await step(1, t('Last checks')); drain(renderer.getContext());
  refit(); // dünya kurulurken telefon döndüyse olayı dinleyiciden önce geçti
  // Başlığın düzeni ölçüden ÖNCE kurulur, ilk kare ölçünün hemen ardından çizilir: arada boş bekleyen ekran kartı saatini düşürür, başlığın ilk yarım saniyesi titrerdi. Yükleme perdesi hâlâ önündedir
  const back = comeback.back?.at; if (!back) ui.ready ? ui.ready() : ui.open('title'); void $('#ui').offsetWidth; await pacer.calibrate();
  if (phone.tools) pacer.fix(most()); else { pacer.boot(await measure()); if (!back) pacer.scene('title'); size(); if (!stage.works(drawWorld) && phone.flat()) return location.reload(); }
  if (back) comeBack(comeback.back); if (comeback.back?.screen) ui.open(comeback.back.screen); { const l = $('#loading'); if (l) { l.classList.add('gitti'); setTimeout(() => l.remove(), manualStep ? 0 : 260); } } bar.done(); phone.opened(); performance.mark('jf:baslik'); titled = true; if (demo) signs(false); arrive();
  if (renderer.getContext().isContextLost()) canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true })); // dünya kurulurken kopan bağlamın olayı dinleyiciden önce geçti: aynı toparlanma işlesin
  requestAnimationFrame(loop); kutu.open(); if (missions.seasoned) drawOthers();
  addEventListener('pagehide', () => { learn(); store.save(); }); try { window.claude?.hot?.snapshot?.(() => ({ save: store.data })); } catch (e) { console.warn('[anlık kayıt]', e); }
  window.__game = { tel, kask, seat, iz, studio, weather, MUD, rain, get net() { return net; }, get others() { return others; }, get together() { return together; }, drawOthers, lampOn, lampOff, audio, cinema, avatar, assist, guide, finale, lessons, shots, pacer, stage, native, startDemo, get demo() { return demo; }, THREE, scene, camera, renderer, ground, world, life, missions, store, bus, input, ph, P, tricks, cam, ui, rider, bike, vf, actions, quality, kutu, frame, pose, hud, manual: v => { manualStep = v; }, get showroom() { return shopRoom.show; } };
}
boot().catch(e => { console.error(e); const l = $('#load-text') || document.body; l.textContent = /webgl/i.test(e.message) ? t('This browser cannot draw the game. Try another one.') : t('The game could not start: {why}', { why: e.message }); });
