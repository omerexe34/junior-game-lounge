/**
 * Dükkânın ışığı. Lambalar ve çevre panoları tek yerde, burada yazılıdır. Masaüstü onlardan three ışıkları ve PMREM haritası kurar (showroom.js). Telefonda
 * ekran kartına hiçbiri gitmez, hepsi işlemcide bir kez hesaplanır:
 *  - bisikletle sürücünün ışık takımı (models/lite-light.js): ana lamba gölgeli tek ışıktır, ötekiler ve oda ortam ışığına toplanır,
 *  - parlak yüzeylerin yansıtacağı harita (world/lite-env.js),
 *  - odanın kendi ışığı, köşe rengine pişer (bakeRoom).
 * Bisiklet ve sürücü sokaktaki programla, oda da tek küçük programla (models/lite-model.js) çizilir: dükkân ilk açıldığında hiçbir şey derlenmez.
 */
import { BufferAttribute, BufferGeometry, Color, DepthTexture, LessEqualCompare, LinearFilter, Matrix4, Mesh, NearestFilter, RedFormat, Scene, Camera, UnsignedByteType, UnsignedShortType, Vector3, WebGLRenderTarget } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sat, smooth } from '../core/math.js';
import { F, Lights, noShade, V } from '../models/lite-light.js';
import { liteRoom } from '../models/lite-model.js';
import { EnvMap } from '../world/lite-env.js';
import { lightWindow } from '../world/sun.js';

const PI = Math.PI, rgb = c => { const { r, g, b } = new Color(c); return [r, g, b]; };
/** Işık konisi: renk, güç (kandela), menzil, yarım açı, kenar yumuşaklığı, sönüm, yer, baktığı nokta. */
const lamp = (color, power, reach, angle, soft, decay, from, to) => { const a = from.map((v, i) => to[i] - v), l = Math.hypot(...a); return { color, power, reach, angle, soft, decay, from, to, rgb: rgb(color), axis: a.map(v => v / l), cone: Math.cos(angle), full: Math.cos(angle * (1 - soft)) }; };
/** Platforma düşen ışık nötre yakındır: boya burada ne görünüyorsa sokakta da o. Sıcaklık arkadaki atölyenin. */
export const KEY = lamp('#fffaf3', 50, 12, 0.62, 0.55, 1.8, [2.3, 3.5, 2.8], [0, 0.6, 0]), SUN = lamp('#ffe2bf', 26, 11, 0.5, 0.7, 1.7, [-4, 2.6, 0.9], [0.2, 0.7, -0.3]);
/** Kontur ışıkları: arkadan iki yanı çizer, koyu donanım sıcak duvardan ayrılır (yalnız platformu görür). */
export const RIMS = [lamp('#dcecff', 62, 6, 0.42, 0.8, 1.8, [1.75, 2.75, -1.75], [0, 1.05, 0.1]), lamp('#fff0da', 44, 6, 0.42, 0.8, 1.8, [-1.6, 2.75, -1.75], [0, 1.05, 0.1])];
export const SKY = { color: '#f0f2f2', ground: '#4a443c', power: 0.42 }, COOL = { color: '#a9c9e6', power: 0.55, from: [3, 2.4, -2] }, MIRROR = 0.7; // MIRROR: çevre haritasının gücü
/** Parlak yüzeylerin yansıtacağı atölye: karanlık kutu, ışıklı pencereler; yumuşak panolar: yandan ve çaprazdan bakılan çelik karanlığı değil bunları yansıtır. [en, boy, derinlik, x, y, z, renk, güç] */
export const PANELS = [
  [12, 7, 12, 0, 2, 0, '#716a62', 0.5], [12, 0.1, 12, 0, -1.4, 0, '#3a3633', 0.6], [9, 3.7, 0.05, 0, 0.5, 5.7, '#fff6ea', 1.3], [0.05, 3.7, 8.2, -5.7, 0.5, 1.5, '#fff6ea', 1.3], [0.05, 3.7, 8.2, 5.7, 0.5, 1.5, '#f3f6fa', 1.3],
  [2.6, 0.05, 1, -1.4, 5, 0.6, '#fff7ea', 12.5], [2.6, 0.05, 1, 1.6, 5, 1.6, '#fff7ea', 12.5], [0.05, 2.4, 2.8, -5.6, 2.4, 0.4, '#ffe6c6', 7.5], [0.05, 3, 1.4, 5.6, 2, 2.4, '#b9d6ef', 3], [5, 0.5, 0.05, 0, 3.4, 5.6, '#fff3df', 5],
];

/** Lambanın bir noktaya verdiği ışık (/π); yönü o'ya yazılır. three'nin SpotLight hesabıyla aynıdır. */
export function shed(L, x, y, z, o) {
  const dx = L.from[0] - x, dy = L.from[1] - y, dz = L.from[2] - z, d = Math.hypot(dx, dy, dz); o[0] = dx / d; o[1] = dy / d; o[2] = dz / d;
  return L.power * smooth(L.cone, L.full, -(o[0] * L.axis[0] + o[1] * L.axis[1] + o[2] * L.axis[2])) * d ** -L.decay * sat(1 - (d / L.reach) ** 4) ** 2 / PI;
}
const SIDE = [SUN, ...RIMS], DECK = 0.14, EDGE = 0.12, _d = [0, 0, 0], FAN = 2.399963;
/** Odanın ışıması: panolar yumuşak kenarlı. strips: kontur lambaları da görünür (boruların sırtında uzun çizgi bırakan ışık şeritleri) ve altta ana lambanın aydınlattığı platform. */
function indoors(strips) {
  const L = PANELS.map(([w, h, d, x, y, z, c, k]) => { const s = [w, h, d], p = [x, y, z], a = s.indexOf(Math.min(w, h, d)); return { s, p, a, b: (a + 1) % 3, e: (a + 2) % 3, c: rgb(c).map(v => v * k * MIRROR) }; }), [room, floor, ...boards] = L;
  const bars = strips ? RIMS.map(q => { const k = shed(q, 0, 1, 0, _d), [x, y, z] = _d, l = Math.hypot(x, z), hu = 0.07, hv = 0.42; return { d: [x, y, z], s: [z / l, 0, -x / l], u: [-x * y / l, l, -z * y / l], hu, hv, c: q.rgb.map(v => v * k * PI / (4 * hu * hv)) }; }) : [];
  const wood = [0.21, 0.185, 0.15], up = 0.6; // up: bakılan noktanın platformdan yüksekliği
  return (x, y, z, c) => {
    const v = [x, y, z], low = y < 0 && 1.35 / -y < Math.min(6 / Math.abs(x || 1e-6), 6 / Math.abs(z || 1e-6)), put = (q, m) => { for (let i = 0; i < 3; i++) c[i] += (q[i] - c[i]) * m; }; for (let i = 0; i < 3; i++) c[i] = (low ? floor : room).c[i];
    for (const { s, p, a, b, e, c: q } of boards) { const t = p[a] / v[a]; if (t > 0 && Number.isFinite(t)) put(q, smooth(EDGE, -EDGE, Math.abs(v[b] * t - p[b]) - s[b] / 2) * smooth(EDGE, -EDGE, Math.abs(v[e] * t - p[e]) - s[e] / 2)); }
    if (strips && y < -0.05) { const t = up / -y, X = x * t, Z = z * t, m = smooth(1.3, 1.15, Math.hypot(X, Z)); if (m > 0) { const k = shed(KEY, X, DECK, Z, _d) * _d[1] + 0.25; put(wood.map((w, i) => w * k * KEY.rgb[i]), m); } }
    for (const { d, s, u, hu, hv, c: q } of bars) { const t = x * d[0] + y * d[1] + z * d[2]; if (t > 0.3) put(q, smooth(0.02, -0.02, Math.abs(x * s[0] + z * s[2]) / t - hu) * smooth(0.06, -0.06, Math.abs(x * u[0] + y * u[1] + z * u[2]) / t - hv)); }
  };
}

/** Dükkânın ışık kaynağı (lite-light.js). shade: ana lambanın gölge haritası (createShade) ya da null. */
export function roomLight(shade = null) {
  const map = new EnvMap(128), tex = shade?.tex || noShade(), light = { map: () => map, shadows: { length: 3, 0: tex, 1: tex, 2: tex }, fill }, around = light.around = new Lights(light), FROM = V.amb * 4, still = around.v.subarray(FROM, V.near * 4);
  /** Üreteç (core/slice.js): haritayı ve lambalar dışındaki ortam ışığını hesaplar. */
  light.bake = function* () {
    const see = indoors(false), c = [0, 0, 0], N = 400; around.dim(); for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N * 2, r = Math.sqrt(1 - y * y), a = i * FAN; see(Math.cos(a) * r, y, Math.sin(a) * r, c); around.beam(c, 4 / N, Math.cos(a) * r, y, Math.sin(a) * r); }
    const s = rgb(SKY.color), g = rgb(SKY.ground), k = SKY.power / PI / 2; around.add(s.map((v, i) => v + g[i]), k, 1); around.add(s.map((v, i) => v - g[i]), k, 0, 0, 1, 0, 1); const [x, y, z] = COOL.from, l = Math.hypot(x, y, z); around.beam(rgb(COOL.color), COOL.power / PI, x / l, y / l, z / l);
    yield; yield* map.bake(indoors(true));
  };
  function fill(q, x, y, z) {
    q.v.set(still, FROM); for (const L of SIDE) { const k = shed(L, x, y, z, _d); q.beam(L.rgb, k, _d[0], _d[1], _d[2]); } q.v[V.cross * 4 + 3] = 0.12;
    const k = shed(KEY, x, y, z, _d), a = _d[0], b = _d[1], c = _d[2], g = KEY.decay / Math.hypot(KEY.from[0] - x, KEY.from[1] - y, KEY.from[2] - z), R = KEY.rgb[0] * k, G = KEY.rgb[1] * k, B = KEY.rgb[2] * k; q.put(V.sun, a, b, c, map.bias); q.put(V.fall, a * g, b * g, c * g, 1 - g * (a * x + b * y + c * z)); // ana lamba yakındır: ona yaklaşan yer daha çok aydınlanır
    if (shade) { q.v.set(shade.rows, V.near * 4); q.v.set(shade.rows, V.self * 4); } q.put(V.lift, 0.018, 0.018, 0); q.pixel(F.sun, a, b, c, shade ? 1 : 0); q.pixel(F.light, R, G, B); q.pixel(F.gloss, a, b, c); q.pixel(F.shine, R, G, B); q.pixel(F.rim, 0.8, 0.9, 1);
  }
  return light;
}

/** Ana lambanın gölgesi (yalnız mid; 1,9 mm'de bir nokta, kaskın gölgesi formada basamaklanmasın): bisikletle sürücü her karede küçük bir derinlik dokusuna çizilir. Çizen programlar dünyadaki oyuncu gölgesininkilerdir. */
export function createShade(renderer, size = 2048) {
  const tex = new DepthTexture(size, size, UnsignedShortType); tex.compareFunction = LessEqualCompare; tex.minFilter = tex.magFilter = LinearFilter; const target = new WebGLRenderTarget(size, size, { format: RedFormat, type: UnsignedByteType, minFilter: NearestFilter, magFilter: NearestFilter, generateMipmaps: false, stencilBuffer: false, depthTexture: tex });
  const stage = new Scene(), cam = new Camera(), at = new Matrix4(), rows = new Float32Array(12), dir = new Vector3(...KEY.from).sub(new Vector3(...KEY.to)).normalize(); lightWindow(dir, new Vector3(-0.35, 0.8, -0.1), 1.9, 3, at); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) rows[r * 4 + c] = at.elements[c * 4 + r];
  cam.projectionMatrix.set(2, 0, 0, -1, 0, 2, 0, -1, 0, 0, 2, -1, 0, 0, 0, 1).multiply(at); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); stage.matrixWorldAutoUpdate = cam.matrixAutoUpdate = cam.matrixWorldAutoUpdate = false; target.scissor.set(1, 1, size - 2, size - 2);
  return {
    tex, rows,
    draw(...groups) {
      const old = renderer.getRenderTarget(), auto = renderer.autoClear, kids = stage.children, mats = []; target.scissorTest = false; renderer.setRenderTarget(target); renderer.clear(true, true, false); target.scissorTest = true; renderer.setRenderTarget(target); renderer.autoClear = false; // kenar halkası boş kalır: dışarı taşan okuma aydınlıktır
      for (const g of groups) { g.updateWorldMatrix(true, true); g.traverse(o => { if (o.isMesh && o.castShadow && o.customDepthMaterial) kids.push(o); }); } for (const o of kids) { mats.push(o.material, o.frustumCulled); o.material = o.customDepthMaterial; o.frustumCulled = false; o.onBeforeShadow(renderer, o, cam, cam, o.geometry, o.material, null); }
      if (kids.length) renderer.render(stage, cam); kids.forEach((o, i) => { o.onAfterShadow(renderer, o, cam, cam, o.geometry, o.material, null); o.material = mats[i * 2]; o.frustumCulled = mats[i * 2 + 1]; }); kids.length = 0; renderer.setRenderTarget(old); renderer.autoClear = auto;
    },
  };
}

/** Odanın bakıldığı yer: pişen yansımalar (takımların çeliği, zeminin parıltısı) buradan hesaplanır; kamera hep bu yandadır. */
const EYE = [0, 1.25, 5.2];
/**
 * Köşelerin aldığı ışık renge pişer. color: rgb biten renk (doğrusal), a ana lambanın payı: gölge haritasında karanlıkta kalan yer o kadar kısılır.
 * m: three malzemesi (rengi, metali, pürüzü okunur). turns: nesne dönüyorsa kaç açının ortalaması alınacak.
 */
function bakeMesh(geo, world, m, light, turns = 1) {
  const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, U = geo.attributes.uv, n = P.count, out = new Float32Array(n * 4), p = new Vector3(), q = new Vector3(), E = [0, 0, 0], S = [0, 0, 0], own = m.color, glow = m.emissive ? m.emissive.clone().multiplyScalar(m.emissiveIntensity) : new Color(0), lit = m.isMeshStandardMaterial, metal = m.metalness || 0, rough = m.roughness ?? 1;
  for (let i = 0; i < n; i++) {
    const base = C ? [C.getX(i) * own.r, C.getY(i) * own.g, C.getZ(i) * own.b] : [own.r, own.g, own.b]; let R = 0, G = 0, B = 0, K = 0; if (!lit) { out.set([...base, 0], i * 4); continue; }
    for (let t = 0; t < turns; t++) {
      p.fromBufferAttribute(P, i).applyMatrix4(world); q.fromBufferAttribute(N, i).transformDirection(world); if (turns > 1) { const a = t / turns * 2 * PI; p.applyAxisAngle(UP, a); q.applyAxisAngle(UP, a); }
      const { x, y, z } = p; light.around.glow(q.x, q.y, q.z, E); for (const L of SIDE) { const k = shed(L, x, y, z, _d) * Math.max(0, q.x * _d[0] + q.y * _d[1] + q.z * _d[2]); for (let j = 0; j < 3; j++) E[j] += L.rgb[j] * k; }
      const key = shed(KEY, x, y, z, _d) * Math.max(0, q.x * _d[0] + q.y * _d[1] + q.z * _d[2]); let vx = EYE[0] - x, vy = EYE[1] - y, vz = EYE[2] - z; const l = Math.hypot(vx, vy, vz), nv = (vx * q.x + vy * q.y + vz * q.z) / l, f = (1 - sat(nv)) ** 5 * (1 - rough) * 0.6; vx = 2 * nv * q.x - vx / l; vy = 2 * nv * q.y - vy / l; vz = 2 * nv * q.z - vz / l; light.map().look(vx, vy, vz, rough * 5, S);
      const c = [0, 1, 2].map(j => { const d = base[j] * (1 - metal); K += d * KEY.rgb[j] * key; return d * (E[j] + KEY.rgb[j] * key) + S[j] * (0.04 * (1 - metal) + base[j] * metal + f); }); R += c[0]; G += c[1]; B += c[2];
    }
    R = R / turns + glow.r; G = G / turns + glow.g; B = B / turns + glow.b; out.set([R, G, B, sat(K / turns / Math.max(R + G + B, 1e-4))], i * 4);
  }
  const g = new BufferGeometry(), uv = new Float32Array(n * 2), rep = m.map?.repeat; g.setAttribute('position', new BufferAttribute(P.array.slice(), 3)); for (let i = 0; i < n; i++) { uv[i * 2] = U.getX(i) * (rep?.x ?? 1); uv[i * 2 + 1] = U.getY(i) * (rep?.y ?? 1); }
  g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setAttribute('color', new BufferAttribute(out, 4)); g.setIndex(geo.index ? geo.index.clone() : [...Array(n).keys()]); return g;
}
const UP = new Vector3(0, 1, 0);
/**
 * Üreteç: sahnedeki üç boyutlu dekoru (three malzemeli ağlar) telefon programına çevirir. Yerinde duranlar dokusuna göre tek ağda birleşir: bütün oda birkaç çizimdir.
 * moving: Map(ağ → { turns, turn }): kendi başına kalacaklar (dönen platform, yer gölgeleri). shade: gölge haritası.
 */
export function* bakeRoom(scene, light, moving, shade = null) {
  const list = [], bins = new Map(); scene.updateMatrixWorld(true); scene.traverse(o => { if (o.isMesh && (o.material.isMeshStandardMaterial || o.material.isMeshBasicMaterial)) list.push(o); });
  for (const o of list) { const m = o.material, own = moving.get(o), geo = bakeMesh(o.geometry, o.matrixWorld, m, light, own?.turns); if (own) { o.geometry.dispose(); o.geometry = geo; o.material = liteRoom({ map: m.map, opacity: m.opacity, transparent: m.transparent, depthWrite: m.depthWrite, shade: m.transparent ? null : shade, turn: own.turn }); } else { geo.applyMatrix4(o.matrixWorld); if (!bins.has(m.map)) bins.set(m.map, []); bins.get(m.map).push(geo); o.removeFromParent(); o.geometry.dispose(); } m.dispose(); yield; }
  for (const [map, parts] of bins) { const o = new Mesh(mergeGeometries(parts), liteRoom({ map, shade })); o.name = 'oda'; o.matrixAutoUpdate = false; scene.add(o); yield; }
}
