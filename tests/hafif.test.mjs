// Telefonun hafif gölgelendirme yolu: ışık takımı, yansıma haritası, program metinleri, giydirme sırasında yazılan köşe verileri, dükkân odasının ışığı
import test from 'node:test';
import assert from 'node:assert/strict';
import { BoxGeometry, Matrix4, Mesh, MeshStandardMaterial, PerspectiveCamera, Scene, Vector3 } from 'three';
import { finish } from '../src/core/slice.js';
import { DEFAULT_LOADOUT, PRO_LOADOUT } from '../src/data/catalog.js';
import { createBike } from '../src/models/bike.js';
import { Lights, V, WORLD, carry } from '../src/models/lite-light.js';
import { SOURCES, isLite } from '../src/models/lite-model.js';
import { createRider } from '../src/models/rider.js';
import { KEY, bakeRoom, roomLight, shed } from '../src/ui/showroom-light.js';
import { tint } from '../src/ui/showroom-set.js';
import { createShowroom } from '../src/ui/showroom.js';
import { AT, PK } from '../src/world/lite-glsl.js';
import { EnvMap, skyMap, stepSky } from '../src/world/lite-env.js';

const around = function* (n) { for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963; yield [Math.cos(a) * r, y, Math.sin(a) * r]; } };
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} ~ ${b}`);

test('ortam ışığı: yönlü ışık kırpılmış kosinüse yakındır, eklenenler toplanır', () => {
  const q = new Lights(WORLD), o = [0, 0, 0], d = new Vector3(0.48, 0.6, -0.64); q.dim(); q.beam([1, 0.5, 0], 2, d.x, d.y, d.z); for (const [x, y, z] of around(200)) { const c = Math.max(0, x * d.x + y * d.y + z * d.z); q.glow(x, y, z, o); near(o[0], 2 * c, 0.19, 'kırmızı'); near(o[1], o[0] / 2, 1e-5, 'yeşil'); assert.equal(o[2], 0); }
  q.dim(); q.add([1, 1, 1], 0.4, 0.675, 0, 1, 0, 0.325); near(q.glow(0, 1, 0, o)[0], 0.4, 1e-6, 'yukarı'); near(q.glow(0, -1, 0, o)[0], 0.14, 1e-6, 'aşağı');
});
test('kemikler dünya matrisiyle birleşip satır satır yazılır', () => {
  const w = new Matrix4().makeRotationY(0.7).setPosition(3, 4, 5), b = new Matrix4().makeRotationX(-0.4).setPosition(0.1, 0.2, 0.3), m = w.clone().multiply(b), out = new Float32Array(24); carry(out, 1, w.elements, [...new Matrix4().elements, ...b.elements], 16); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) near(out[12 + r * 4 + c], m.elements[c * 4 + r], 1e-6, `${r},${c}`);
});
test('yansıma haritası: düz ışıma her katta aynı kalır, paketleme doğru, okuma yönü şaşırmaz', () => {
  const e = new EnvMap(64); finish(e.bake((x, y, z, c) => { c[0] = 0.5; c[1] = 2; c[2] = 0.03; })); for (const { data } of e.texture.mipmaps) for (const v of [data[0], data[data.length >> 1], data[data.length - 1]]) { const k = 2 ** ((v >>> 27) - 24); near((v & 511) * k, 0.5, 0.005, 'r'); near((v >>> 9 & 511) * k, 2, 0.01, 'g'); near((v >>> 18 & 511) * k, 0.03, 0.005, 'b'); }
  finish(e.bake((x, y, z, c) => { c[0] = Math.max(0, x); c[1] = Math.max(0, y); c[2] = Math.max(0, -z); })); const o = [0, 0, 0]; for (const [x, y, z] of around(60)) { e.look(x, y, z, 0, o); near(o[0], Math.max(0, x), 0.06, 'x'); near(o[1], Math.max(0, y), 0.06, 'y'); near(o[2], Math.max(0, -z), 0.06, 'z'); }
  finish(e.bake((x, y, z, c) => { c.fill(y > 0.9 ? 20 : 0); })); const sharp = e.look(0, 1, 0, 0, o)[0], rough = e.look(0, 1, 0, 3, [0, 0, 0])[0]; assert.ok(sharp > 19 && rough < sharp * 0.8 && rough > 1, `${sharp} ${rough}`); e.dispose();
});
test('gökyüzü haritası ışık paketinden pişer; ufak kıpırtıda dokunulmaz, saat atlayınca hemen yenilenir', () => {
  const set = (i, ...v) => PK.set(v, i * 4), old = PK.slice(); set(AT.sun, 0.5, 0.7, 0.5, 0); set(AT.light, 1.2, 1.1, 0.9, 1); set(AT.amb, 0.2, 0.25, 0.3, 0); set(AT.amb + 1, 0.1, 0.12, 0.15, 0); set(AT.horizon, 0.7, 0.8, 0.9, 0.3); set(AT.zenith, 0.2, 0.4, 0.8); set(AT.glow, 0.9, 0.8, 0.6);
  const m = skyMap(), v = () => m.texture.version; stepSky(); const a = v(), o = [0, 0, 0]; m.look(0.3, 0.95, -0.1, 0, o); assert.ok(o[2] > o[0] * 1.3, 'tepe mavi ' + o); m.look(0, -1, 0, 1, o); assert.ok(o[0] >= o[2] && o[0] > 0.05, 'yer ılık ' + o); PK[AT.sun * 4] += 0.01; stepSky(); assert.equal(v(), a); set(AT.sun, -0.9, 0.1, 0.2, 1); stepSky(); assert.equal(v(), a + 1); PK.set(old);
});
test('program metinleri: türev, discard ve çeşit yok; köşe uniformları telefon sınırının altında', () => {
  assert.deepEqual(Object.keys(SOURCES), ['kumas', 'takim', 'bisiklet', 'oda', 'uzak', 'suru', 'surucu-golge', 'bisiklet-golge']); for (const [name, [v, f]] of Object.entries(SOURCES)) {
    assert.doesNotMatch(f, /discard|dFd[xy]|fwidth/, name); assert.doesNotMatch(v + f, /#(define|if)|undefined|NaN|\[object/, name); let n = 0; for (const [, type, list] of v.matchAll(/uniform (?:highp |mediump )?(\w+) ([^;]+);/g)) for (const u of list.split(',')) n += (+(u.match(/\[(\d+)\]/)?.[1] || 1)) * (type === 'mat4' ? 4 : 1); assert.ok(n <= 240, `${name} ${n} vec4`); // WebGL2 her telefonda en az 256 verir
  }
});
test('low ve mid hafif yolu, high three malzemesini kullanır; malzeme ömür boyu birdir', () => {
  assert.ok(isLite('low') && isLite('mid') && !isLite('high') && !isLite(undefined));
  for (const [level, lean] of [['low', true], ['low', false], ['mid', false]]) for (const game of [true, false]) {
    const o = { quality: { level, lean }, game }, b = createBike(DEFAULT_LOADOUT, o), r = createRider(DEFAULT_LOADOUT, o), mats = () => [...b.group.children, ...r.group.children].map(m => m.material), first = mats(); assert.deepEqual(first.map(m => m.name).sort(), ['bisiklet', 'kumas', 'takim']); b.apply(PRO_LOADOUT); r.apply(PRO_LOADOUT); assert.deepEqual(mats(), first);
    const pal = first[0].uniforms.uPal.value; assert.ok(pal.some(v => v > 0) && pal.every(Number.isFinite)); const n = b.group.children[0].geometry; assert.equal(n.index.count > n.userData.main, game && !lean, 'sade kopya (gölge ve uzak bakış) en zayıf telefonda kurulmaz'); b.dispose(); r.dispose();
  }
  const b = createBike(DEFAULT_LOADOUT, { quality: { level: 'high' }, game: true }); assert.ok(b.group.children[0].material.isMeshPhysicalMaterial); b.dispose();
});
test('telefonda takip kamerası (4 - 6 m) bisikletin ayrıntılı parçalarını, uzaktan bakan kamera sadelerini çizer, eşikte gidip gelmez; vitrinde ve en zayıf telefonda tek ağ vardır', () => {
  const reach = (g, a, n) => { const b = [9, -9, 9, -9, 9, -9], I = g.index.array, P = g.attributes.position.array; for (let i = a; i < a + n; i++) for (let k = 0; k < 3; k++) { const v = P[I[i] * 4 + k] / 32767 * 1.5; b[k * 2] = Math.min(b[k * 2], v); b[k * 2 + 1] = Math.max(b[k * 2 + 1], v); } return b; };
  for (const bike of ['marti', 'firtina']) {
    const b = createBike({ ...DEFAULT_LOADOUT, bike }, { quality: { level: 'mid' }, game: true }), m = b.group.children[0], g = m.geometry, { main, far, dark } = g.userData, cam = new PerspectiveCamera(60, 2, 0.1, 100), shown = d => { cam.position.set(0, 0.5, -d); cam.updateMatrixWorld(); m.onBeforeRender({ getCurrentViewport: v => v.set(0, 0, 1600, 800) }, null, cam, g, m.material, null); return g.drawRange.start === 0 && g.drawRange.count === main ? 'yakın' : g.drawRange.start === far[0] && g.drawRange.count === far[1] ? 'uzak' : 'karışık'; };
    assert.deepEqual([4, 6.2, 6.7, 6.2, 5.9, 5.5, 6.2, 9].map(shown), ['yakın', 'yakın', 'uzak', 'uzak', 'uzak', 'yakın', 'yakın', 'uzak']); m.onBeforeShadow(null, m, null, { userData: {} }); assert.deepEqual([g.drawRange.start, g.drawRange.count], [dark, g.index.count - dark]); m.onAfterShadow(); assert.equal(shown(9), 'uzak');
    assert.ok(far[1] < main * 0.65 && far[0] < main && far[0] + far[1] > dark, `${main} ${far}`); const near = reach(g, 0, main); reach(g, ...far).forEach((v, i) => assert.ok(Math.abs(v - near[i]) < 0.004, `${bike} sınır ${i} ${v} ${near[i]}`)); b.dispose();
  }
  for (const [level, lean, game] of [['mid', false, false], ['low', true, true], ['low', false, false]]) { const b = createBike(DEFAULT_LOADOUT, { quality: { level, lean }, game }); assert.equal(b.group.children[0].geometry.userData.far, undefined); b.dispose(); }
});
test('giydirirken: kumaşın teğeti birim ve normale dik, takımın rengi köşede, yalnız cam saydam', () => {
  const r = createRider({ ...PRO_LOADOUT, helmet: 'he_yarim', goggles: 'go_seffaf' }, { quality: { level: 'mid' }, game: true }), of = n => r.group.children.find(m => m.name === 'surucu-' + n).geometry.attributes, c = of('kumas'), un = (x, y) => { const v = new Vector3(x, y, 1 - Math.abs(x) - Math.abs(y)), t = Math.max(-v.z, 0); v.x += v.x >= 0 ? -t : t; v.y += v.y >= 0 ? -t : t; return v.normalize(); };
  let worst = 0, flips = 0; for (let i = 0; i < c.position.count; i++) { const n = un(c.normal.getX(i), c.normal.getY(i)), w = c.position.array[i * 4 + 3], t = un(c.aMix.getW(i) / 127.5 - 1, Math.abs(w) / 32767 * 2 - 1); worst = Math.max(worst, Math.abs(n.dot(t))); assert.notEqual(w, 0); flips += w < 0; } assert.ok(worst < 0.03, `teğet ${worst}`); assert.ok(flips < c.position.count);
  const g = of('takim'); let clear = 0; for (let i = 0; i < g.aColor.count; i++) { const see = g.aSurf.getW(i); assert.equal(g.aMix.getW(i), see > 0 ? 1 : 0); clear += see > 0; } assert.ok(clear > 0 && clear < g.aColor.count * 0.2, `${clear} saydam köşe`); r.dispose();
});
test('dükkân odası: ana lamba gölgeli ışıktır, dekorun ışığı köşelere pişer ve duranlar tek ağda birleşir', () => {
  const light = roomLight(), q = new Lights(light, 1), d = [0, 0, 0]; finish(light.bake()); q.dim(); light.fill(q, 0, 1, 0); const k = shed(KEY, 0, 1, 0, d); near(q.v[V.sun * 4 + 1], d[1], 1e-6, 'lamba yönü'); near(q.f[4], KEY.rgb[0] * k, 1e-6, 'lamba gücü'); const o = [0, 0, 0]; q.glow(0, 1, 0, o); assert.ok(o[0] > o[2] && o[0] > 1 && o[0] < 5, `ortam ${o}`);
  const gain = p => q.v[V.fall * 4] * p[0] + q.v[V.fall * 4 + 1] * p[1] + q.v[V.fall * 4 + 2] * p[2] + q.v[V.fall * 4 + 3]; near(gain([0, 1, 0]), 1, 1e-6, 'ortası'); near(gain([0.4, 1.3, 0.5]), shed(KEY, 0.4, 1.3, 0.5, d) / k, 0.12, 'lambaya yaklaşan yer');
  const s = new Scene(), box = (x, o) => { const m = new Mesh(tint(new BoxGeometry(0.4, 0.4, 0.4)), new MeshStandardMaterial({ color: '#999', ...o })); m.position.set(x, 0.6, 0); s.add(m); return m; }; box(-0.5); box(0.5, { metalness: 0.9, roughness: 0.3 }); const own = box(0); finish(bakeRoom(s, light, new Map([[own, { turns: 4 }]])));
  const L = s.children; assert.equal(L.length, 2); assert.equal(L.filter(m => m.name === 'oda').length, 1); for (const m of L) { assert.equal(m.material.name, 'oda'); const c = m.geometry.attributes.color; assert.equal(c.itemSize, 4); assert.ok(c.array.every(v => Number.isFinite(v) && v >= 0)); for (let i = 0; i < c.count; i++) assert.ok(c.getW(i) <= 1); }
});
test('dükkân telefonda three ışığı, PMREM ve başka program istemez; oda birkaç çizimdir', () => {
  const pen = new Proxy({}, { get: (t, k) => t[k] ?? (k === 'getImageData' ? (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'measureText' ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: (t, k, v) => { t[k] = v; return true; } }), had = globalThis.document; globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) };
  try {
    for (const level of ['low', 'mid']) {
      const room = createShowroom({ renderer: { shadowMap: { enabled: true }, getRenderTarget: () => null, setRenderTarget() {}, getClearColor: c => c, getClearAlpha: () => 1, setClearColor() {}, clear() {}, render() {} }, quality: { level } }); finish(room.boot(() => true)); room.resize(844, 390); for (let i = 0; i < 5; i++) room.update(1 / 30, 1e9); const seen = [], bad = []; room.scene.traverse(o => { if (o.isLight) bad.push(o.type); if (o.isMesh) (o.material.isRawShaderMaterial ? seen : bad).push(o.material.name || o.material.type); });
      assert.deepEqual(bad, []); assert.equal(room.scene.environment, null); assert.deepEqual([...new Set(seen)].sort(), ['bisiklet', 'kumas', 'oda', 'takim']); assert.ok(seen.length <= 20, `${seen.length} çizim`); room.focus('jersey'); room.setLoadout({ ...PRO_LOADOUT }); for (let i = 0; i < 40; i++) room.update(1 / 30, 1e9); assert.ok(!room.busy);
    }
  } finally { globalThis.document = had; }
});
