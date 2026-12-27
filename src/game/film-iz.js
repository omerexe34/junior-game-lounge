import { Object3D, ShaderLib } from 'three';

/**
 * Filmin izi: çekilirken ekranın resmi değil, sahnenin DURUMU saklanır (kamera, bütün hareketlilerin matrisleri, kemikleri, tamponları, malzeme sayıları). Kaydederken aynı sahne bu izden kare kare,
 * telefonun ayarından bağımsız boyda ve netlikte yeniden çizilir (film-cizim.js). Sürerken bedeli karede bir küçük karşılaştırmadır: yalnız DEĞİŞEN sayılar yazılır, bellek dolunca diske iner (Blob).
 * Neyin nasıl modellendiğini bilmez, sahneyi gezer: yeni bir model, canlı ya da efekt ek iş istemez. Çizimden hemen önce hesaplanan (onBeforeRender) sayılar yazılmaz, onlar yeniden çizerken yine hesaplanır.
 * Dünya (roots) yazılmaz: durağandır, izin saatiyle ve kamerasıyla yeniden güncellenir. İz yalnız bu oturumda, bu sahneyle oynar.
 * Oyuncunun donanımı sonradan değişebilir: iz neyle çekildiğini bilir (tape.look), çizen önce onu giydirir (film-cizim.js), kanallar yeni ağa adından bağlanır (open).
 */
export const HEAD = { t: 0, x: 1, y: 2, z: 3, q: 4, fov: 8, zoom: 9, px: 10, py: 11, pz: 12, vx: 13, vy: 14, vz: 15, yaw: 16, time: 17, hour: 18, cut: 19, air: 20, lens: 30 }, HEADS = 31; // air: hava ve far, 10 sayı (world/environment.js air); lens: o karede aksiyon kamerasının merceğinden bakılıyor
const PART = 1 << 19, BLOCK = 16, FAR = 2.6, MAX = 420e6; // PART: kelime (2 MB); BLOCK: bir matris; FAR: m, bir karede bundan çok yer değiştiren ışınlanmıştır; MAX: bayt, iz bundan büyürse bırakılır
const BUILT = new Set(Object.values(ShaderLib).flatMap(s => Object.keys(s.uniforms))), DERIVED = new Set(['uL', 'uF', 'uSunT']), OWN = /^(bisiklet|surucu-)/;
const words = a => (a.byteOffset % 4 || a.byteLength % 4 ? null : new Uint32Array(a.buffer, a.byteOffset, a.byteLength / 4));

/** Bir uniformun sayılarını f dizisine yazar; kaç tane. Sayı olmayanlar -1. */
function flat(v, f) {
  if (typeof v === 'number') { f[0] = v; return 1; } if (typeof v === 'boolean') { f[0] = +v; return 1; } if (!v || v.isTexture) return -1;
  if (v.toArray) { v.toArray(f, 0); return v.elements ? v.elements.length : v.isColor || v.isVector3 ? 3 : v.isVector2 ? 2 : 4; }
  if (Array.isArray(v)) { let n = 0; for (const q of v) if (typeof q === 'number') f[n++] = q; else if (q?.toArray) { q.toArray(f, n); n += q.elements ? q.elements.length : q.isColor || q.isVector3 ? 3 : q.isVector2 ? 2 : 4; } else return -1; return n; } return -1;
}
function unflat(u, f, n) { const v = u.value; if (typeof v === 'number') u.value = f[0]; else if (typeof v === 'boolean') u.value = !!f[0]; else if (v?.fromArray) v.fromArray(f, 0); else if (Array.isArray(v)) { let i = 0; v.forEach((q, k) => { if (typeof q === 'number') v[k] = f[i++]; else { q.fromArray(f, i); i += q.elements ? q.elements.length : q.isColor || q.isVector3 ? 3 : q.isVector2 ? 2 : 4; } }); } }

/** world: { roots } yazılmayacak kökler (Set). */
/** self: oyuncunun kendi grupları (bisiklet, sürücü): çekim SÜRERKEN giysisi değişirse iz geçersizdir (main.js bunu film bitene dek bekletir). look(): üstündeki donanım, izin başında bir kez sorulur. Ötekilerin modeli değişirse şimdiki hâliyle oynar. */
export function createTrack({ scene, renderer, world, self = [], look = () => null, max = MAX, now = () => performance.now() }) {
  let chans = [], tops = [], map = new Map(), stamp = 0, on = false, key = false, W = null, F = null, p = 0, begin = 0, parts = [], bytes = 0, frames = 0, dead = '', skip = null, known = 0, glass = null, cost = 0, lx = 0, ly = 0, lz = 0, tag = 0; const small = new Float32Array(4096), smallW = new Uint32Array(small.buffer), six = new Float32Array(6), geos = new Set();
  function room(n) { if (p + n <= W.length) return; const w = new Uint32Array(Math.max(PART, (p - begin + n) * 2)); w.set(W.subarray(begin, p)); if (begin) { parts.push(new Blob([W.subarray(0, begin)])); bytes += begin * 4; } p -= begin; begin = 0; W = w; F = new Float32Array(w.buffer); }
  const op = (id, off, src, from, n) => { room(n + 3); W[p] = id; W[p + 1] = off; W[p + 2] = n; W.set(src.subarray(from, from + n), p + 3); p += n + 3; };
  /** Kanalın değişen yerlerini yazar. n: kullanılan kelime. */
  function diff(c, src, n) {
    let L = c.last; if (!L || L.length < n) { L = c.last = new Uint32Array(Math.max(n, c.cap || 0)); c.tag = 0; } if (c.tag !== tag) { c.tag = tag; if (n) op(c.id, 0, src, 0, n); L.set(src.subarray(0, n)); return; }
    let from = -1; for (let b = 0; b < n; b += BLOCK) { const e = Math.min(n, b + BLOCK); let same = true; for (let i = b; i < e; i++) if (L[i] !== src[i]) { same = false; break; } if (!same) { if (from < 0) from = b; for (let i = b; i < e; i++) L[i] = src[i]; } else if (from >= 0) { op(c.id, from, src, from, b - from); from = -1; } } if (from >= 0) op(c.id, from, src, from, n - from);
  }
  const chan = (kind, ref, more) => { const c = { id: chans.length, kind, ref, last: null, tag: 0, ...more }; chans.push(c); return c; }, lost = () => { dead ||= 'model changed'; }; let worn = null;
  function uniforms(m) { return renderer.properties.get(m).uniforms || (m.isShaderMaterial ? m.uniforms : null); }
  function material(m, o) {
    let M = map.get(m); if (!M) map.set(m, M = { stamp: 0, list: null }); if (M.stamp === stamp) return; M.stamp = stamp;
    if (!M.list) { const U = uniforms(m); if (!U) return; M.list = []; for (const k in U) { const u = U[k], v = u?.value; if (!u || skip.has(u) || (typeof v === 'object' && v && skip.has(v)) || DERIVED.has(k) || (m.isMeshStandardMaterial || !m.isShaderMaterial) && BUILT.has(k) || k === 'uBone' && OWN.test(o.name)) continue; let c = map.get(u); if (!c) { const n0 = chans.length; if (ArrayBuffer.isView(v)) c = chan('arr', u, { row: /bone|root/i.test(k) && v.length % 12 === 0 ? 12 : 0 }); else if (v?.isDataTexture && ArrayBuffer.isView(v.image?.data) && v.image.data.byteLength <= 262144) c = chan('tex', v, { version: -1 }); else if (flat(v, small) > 0) c = chan('uni', u); else continue; map.set(u, c); if (chans.length > n0 && OWN.test(o.name) && o.parent) { c.at = o.parent; c.name = o.name; c.key = k; } } M.list.push(c); } }
    for (const c of M.list) { if (c.stamp === stamp) continue; c.stamp = stamp; if (c.kind === 'uni') { const n = flat(c.ref.value, small); if (n > 0) diff(c, smallW, n); } else if (c.kind === 'arr') { const w = words(c.ref.value); if (w) diff(c, w, w.length); } else if (c.version !== c.ref.version || c.tag !== tag) { c.version = c.ref.version; const w = words(c.ref.image.data); if (w) diff(c, w, w.length); } }
  }
  function buffer(a) { // köşe ya da örnek tamponu: yalnız sürümü değişince bakılır
    if (!a) return; const b = a.isInterleavedBufferAttribute ? a.data : a; let c = map.get(b); if (!c) { map.set(b, c = chan('buf', b, { version: b.version, live: b.version > 1 })); c.stamp = 0; } if (c.stamp === stamp) return; c.stamp = stamp; if (c.version !== b.version) { c.version = b.version; c.live = true; } else if (!(c.live && c.tag !== tag)) return;
    const s = b.array; if (!s?.length) return; let w = words(s); if (!w) { w = c.pad ||= new Uint32Array(Math.ceil(s.byteLength / 4)); new Uint8Array(w.buffer).set(new Uint8Array(s.buffer, s.byteOffset, s.byteLength)); } c.cap = w.length; diff(c, w, w.length);
  }
  function walk(o) {
    let c = map.get(o); if (!c && OWN.test(o.name) && o.parent) { const kin = map.get(o.parent), was = kin?.kids?.[o.name]; if (was) { c = was; c.f.ref = o; c.m.ref = o.matrixWorld; if (c.skin) c.skin.ref = o.skeleton; c.attrs = null; map.set(o, c); } } // yeniden giydirilen modelin ağı yenidir, yeri aynıdır
    if (!c) { map.set(o, c = { seen: 0, gone: false, f: chan('obj', o), m: chan('mw', o.matrixWorld, { row: 16 }), geo: null, skin: null, bones: null, look: null }); if (o.skeleton?.boneMatrices) c.skin = chan('skin', o.skeleton, { row: 16 }); if (o.userData.bones) { c.bones = chan('mats', o.userData.bones, { row: 16 }); c.flat = new Float32Array(o.userData.bones.length * 16); } if (OWN.test(o.name) && o.parent) { const kin = map.get(o.parent); if (kin) (kin.kids ||= {})[o.name] = c; c.f.home = c.m.home = o.parent; c.f.name = c.m.name = o.name; } if (o.parent === scene || c.f.home) tops.push(c); }
    c.seen = stamp; c.gone = false; const g = o.geometry, r = g?.drawRange; six[0] = +o.visible; six[1] = o.count ?? -1; six[2] = r ? r.start : 0; six[3] = r && r.count !== Infinity ? r.count : -1; six[4] = g?.instanceCount !== undefined && g.instanceCount !== Infinity ? g.instanceCount : -1; six[5] = o.renderOrder; small.set(six); diff(c.f, smallW, 6); if (!o.visible) return;
    small.set(o.matrixWorld.elements); diff(c.m, smallW, 16);
    if (c.bones) { const B = o.userData.bones, f = c.flat; for (let i = 0; i < B.length; i++) f.set(B[i].elements, i * 16); diff(c.bones, c.words ||= new Uint32Array(f.buffer), f.length); }
    if (g) {
      if (c.geo !== g) { const mine = self.includes(o.parent); if (c.geo && mine) lost(); c.geo = g; c.attrs = null; if (mine && !geos.has(g)) { geos.add(g); g.addEventListener('dispose', lost); } }
      if (c.skin) { const w = words(o.skeleton.boneMatrices); if (w) diff(c.skin, w, w.length); } if (o.isInstancedMesh) { buffer(o.instanceMatrix); buffer(o.instanceColor); } buffer(g.index); const A = c.attrs ||= Object.values(g.attributes); for (let i = 0; i < A.length; i++) buffer(A[i]);
      const m = o.material; if (Array.isArray(m)) for (const q of m) material(q, o); else if (m) material(m, o);
    }
    const K = o.children; for (let i = 0; i < K.length; i++) walk(K[i]);
  }
  /** Dünyanın uniformları: dünya onları kendi yazar. Yeni malzeme derlenince liste yenilenir. */
  function owned() { if (skip && known === renderer.info.programs?.length) return; known = renderer.info.programs?.length; skip ||= new Set(world.shared || []); for (const r of world.roots) r.traverse(o => { for (const m of o.material ? [].concat(o.material) : []) { const U = uniforms(m); if (U) for (const k in U) { skip.add(U[k]); const v = U[k]?.value; if (v && typeof v === 'object') skip.add(v); } } }); }
  const free = () => { for (const g of geos) g.removeEventListener('dispose', lost); geos.clear(); };
  const T = {
    get on() { return on; }, get frames() { return frames; }, get bytes() { return bytes + p * 4; }, get cost() { return cost; }, get dead() { return dead; }, get channels() { return chans.length; },
    start() { free(); chans = []; tops = []; map = new Map(); skip = null; owned(); W = new Uint32Array(PART); F = new Float32Array(W.buffer); p = begin = bytes = frames = 0; parts = []; dead = ''; glass = null; tag++; on = true; cost = 0; worn = look(); },
    /** Çizilen her kareden hemen sonra. eye: { fici, ton, oran (ekranın eni/boyu) } ya da null: resmi büken mercek; yeniden çizerken bütün kareye uygulanır (film-cizim.js createYuv). t: filmin başından beri (ms). fov: 16:9 çerçevenin dikey açısı (derece). */
    frame(t, camera, fov, zoom, P, time, env, eye = null) {
      if (!on || dead) return; const t0 = now(); stamp++; begin = p; room(HEADS + 1); p++; const c = camera.position, q = camera.quaternion, h = p, cut = frames && Math.hypot(c.x - lx, c.y - ly, c.z - lz) > FAR ? 1 : 0; lx = c.x; ly = c.y; lz = c.z;
      F[h] = t; F[h + 1] = c.x; F[h + 2] = c.y; F[h + 3] = c.z; F[h + 4] = q.x; F[h + 5] = q.y; F[h + 6] = q.z; F[h + 7] = q.w; F[h + 8] = fov; F[h + 9] = zoom; F[h + 10] = P.pos.x; F[h + 11] = P.pos.y; F[h + 12] = P.pos.z; F[h + 13] = P.vel.x; F[h + 14] = P.vel.y; F[h + 15] = P.vel.z; F[h + 16] = P.yaw; F[h + 17] = time; F[h + 18] = env.hour; F[h + 19] = cut; env.air?.(F, h + HEAD.air); if (eye) glass = eye; F[h + HEAD.lens] = +!!eye; p += HEADS;
      const K = scene.children; for (let i = 0; i < K.length; i++) if (!world.roots.has(K[i])) walk(K[i]); for (const c of tops) if (c.seen !== stamp && !c.gone) { c.gone = true; const L = c.f.last; if (L?.[0]) { small[0] = 0; for (let i = 1; i < 6; i++) smallW[i] = L[i]; diff(c.f, smallW, 6); } } W[begin] = p - begin; begin = p; frames++; if (bytes + p * 4 > max) dead = 'track too big'; cost += (now() - t0 - cost) * 0.05;
    },
    /** Biten iz; tek kareyse ya da sahne değiştiyse null. */
    stop() {
      if (!on) return null; on = false; if (p) { parts.push(new Blob([W.subarray(0, p)])); bytes += p * 4; } W = F = null; p = 0; for (const c of chans) c.last = c.pad = null; const tape = { parts, chans, frames, bytes, lens: glass, look: worn, dead: '', drop() { this.dead = 'dropped'; parts.length = chans.length = 0; } }, bad = dead;
      free(); map = new Map(); chans = []; tops = []; parts = []; return frames > 3 && !bad ? tape : null;
    },
  };
  return T;
}

/* ---------------- Oynatma ---------------- */
/** A ile B katı hareketi arasında k kadar: vida hareketi (dönme ekseni nerede ise orada kalır: hızla dönen teker kaymaz, küçülmez). 4x4 sütun öncelikli; o ayrı dizi olabilir. */
export function screw(A, B, k, o, i = 0) {
  let d = 0; for (let n = 0; n < 11; n++) if ((n & 3) < 3) d = Math.max(d, Math.abs(A[i + n] - B[i + n])); if (d === 0 || d < 0.06) { for (let n = 0; n < 16; n++) o[i + n] = A[i + n] + (B[i + n] - A[i + n]) * k; return; }
  const s = [0, 4, 8].map(c => Math.hypot(A[i + c], A[i + c + 1], A[i + c + 2])), z = [0, 4, 8].map(c => Math.hypot(B[i + c], B[i + c + 1], B[i + c + 2])); if (s.some((v, n) => v < 1e-5 || z[n] < 1e-5)) { for (let n = 0; n < 16; n++) o[i + n] = (k < 0.5 ? A : B)[i + n]; return; }
  // R = B · A⁻¹ (birim sütunlarla), sonra eksen ve açı
  const R = [0, 0, 0, 0, 0, 0, 0, 0, 0]; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let n = 0; n < 3; n++) R[r * 3 + c] += B[i + n * 4 + r] / z[n] * A[i + n * 4 + c] / s[n];
  const cs = Math.max(-1, Math.min(1, (R[0] + R[4] + R[8] - 1) / 2)), a = Math.acos(cs), sn = Math.sin(a); if (a < 1e-4 || sn < 1e-3) { for (let n = 0; n < 16; n++) o[i + n] = (k < 0.5 ? A : B)[i + n]; return; }
  const x = (R[7] - R[5]) / 2 / sn, y = (R[2] - R[6]) / 2 / sn, w = (R[3] - R[1]) / 2 / sn, p = [A[i + 12], A[i + 13], A[i + 14]], q = [B[i + 12], B[i + 13], B[i + 14]], t = [0, 1, 2].map(r => q[r] - R[r * 3] * p[0] - R[r * 3 + 1] * p[1] - R[r * 3 + 2] * p[2]), h = t[0] * x + t[1] * y + t[2] * w, u = [t[0] - h * x, t[1] - h * y, t[2] - h * w], m = 0.5 / Math.tan(a / 2), C = [u[0] / 2 + (y * u[2] - w * u[1]) * m, u[1] / 2 + (w * u[0] - x * u[2]) * m, u[2] / 2 + (x * u[1] - y * u[0]) * m];
  const b = a * k, c = Math.cos(b), n = Math.sin(b), v = 1 - c, turn = (X, Y, Z, e) => { const g = (x * X + y * Y + w * Z) * v; return e === 0 ? X * c + (y * Z - w * Y) * n + x * g : e === 1 ? Y * c + (w * X - x * Z) * n + y * g : Z * c + (x * Y - y * X) * n + w * g; };
  for (let j = 0; j < 3; j++) { const g = i + j * 4, f = (s[j] + (z[j] - s[j]) * k) / s[j], X = A[g], Y = A[g + 1], Z = A[g + 2]; for (let e = 0; e < 3; e++) o[g + e] = turn(X, Y, Z, e) * f; o[g + 3] = A[g + 3]; }
  for (let e = 0; e < 3; e++) o[i + 12 + e] = C[e] + turn(p[0] - C[0], p[1] - C[1], p[2] - C[2], e) + h * k * [x, y, w][e]; o[i + 15] = 1;
}
const _a = new Float32Array(16), _b = new Float32Array(16), _o = new Float32Array(16), full = (F, i, m) => { for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) m[c * 4 + r] = F[i + r * 4 + c]; m[3] = m[7] = m[11] = 0; m[15] = 1; };
/** İki kare arası bir kanal. row 16: sütun öncelikli matrisler, 12: 3x4 satırlar. */
export function between(A, B, k, o, row) {
  for (let i = 0; i + row <= A.length; i += row) { let same = true; for (let n = i; n < i + row; n++) if (A[n] !== B[n]) { same = false; break; } if (same) { for (let n = i; n < i + row; n++) o[n] = B[n]; continue; } if (row === 16) screw(A, B, k, o, i); else { full(A, i, _a); full(B, i, _b); screw(_a, _b, k, _o); for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[i + r * 4 + c] = _o[c * 4 + r]; } }
}

/** İzi sahneye uygular. at(t) t anını (ms, artan sırayla) hazırlar ve başlığını döndürür; apply() sahneye yazar; close() sahneyi olduğu gibi geri koyar. */
export function createReel(tape, { scene, roots, uniforms = null } = {}) {
  const hidden = [], live = tape.chans.map(c => null), head = new Float32Array(HEADS), none = () => {}; let A = new Float32Array(HEADS), B = new Float32Array(HEADS), part = 0, W = null, F = null, p = 0, n = 0, k = 0, started = false; const held = [], lost = [], shy = [];
  /** Gölge geçişi ağın çizilen aralığını değiştirir, sonra modelin O ANKİ hâline göre geri koyar (rider.js: kask kamerasında mı?). Film çizilirken geçerli olan izdeki aralıktır: geçişten önce ne varsa sonra da o kalır. */
  function shade(o) {
    const before = o.onBeforeShadow, after = o.onAfterShadow, g = o.geometry; if (!g?.drawRange || !before || before === Object3D.prototype.onBeforeShadow && after === Object3D.prototype.onAfterShadow) return; const own = ['onBeforeShadow', 'onAfterShadow'].map(q => Object.hasOwn(o, q)); let a = 0, b = 0, c = 0;
    o.onBeforeShadow = function (...q) { a = g.drawRange.start; b = g.drawRange.count; c = g.instanceCount; before.apply(this, q); }; o.onAfterShadow = function (...q) { after.apply(this, q); g.drawRange.start = a; g.drawRange.count = b; if (c !== undefined) g.instanceCount = c; }; shy.push(() => { if (own[0]) o.onBeforeShadow = before; else delete o.onBeforeShadow; if (own[1]) o.onAfterShadow = after; else delete o.onAfterShadow; });
  }
  /** Yeniden giydirilen modelin malzemesi de yeni olabilir (masaüstünde bisiklet): sayının yeni yeri. */
  function fresh(c) { const m = [].concat(c.at.children.find(q => q.name === c.name)?.material || [])[0], u = m && ((uniforms?.(m) || {})[c.key] || m.uniforms?.[c.key] || m.uniforms2?.[c.key]); if (!u) return; if (c.kind !== 'tex') c.ref = u; else if (u.value?.isDataTexture) c.ref = u.value; }
  const state = c => (live[c.id] ||= { c, a: null, b: null, o: null, dirty: false, cap: 0 });
  /** Kanalın bugünkü değeri (kelimeler). */
  function read(c) { const r = c.ref; switch (c.kind) { case 'obj': { const d = r.geometry?.drawRange; return new Float32Array([+r.visible, r.count ?? -1, d ? d.start : 0, d && d.count !== Infinity ? d.count : -1, r.geometry?.instanceCount !== undefined && r.geometry.instanceCount !== Infinity ? r.geometry.instanceCount : -1, r.renderOrder]); } case 'mw': return new Float32Array(r.elements); case 'skin': return r.boneMatrices.slice(); case 'mats': { const f = new Float32Array(r.length * 16); r.forEach((m, i) => f.set(m.elements, i * 16)); return f; } case 'uni': { const f = new Float32Array(4096), q = flat(r.value, f); return f.slice(0, Math.max(0, q)); } case 'arr': return r.value.slice(); case 'tex': return r.image.data.slice(); default: return r.array?.slice() || null; } }
  function write(c, v) {
    const r = c.ref; if (!v) return; const f = v instanceof Float32Array ? v : new Float32Array(v.buffer, v.byteOffset, v.byteLength >> 2), raw = (to, up) => { if (!to?.length) return; const s = new Uint8Array(v.buffer, v.byteOffset, v.byteLength), d = new Uint8Array(to.buffer, to.byteOffset, to.byteLength); d.set(s.length > d.length ? s.subarray(0, d.length) : s); up(); };
    switch (c.kind) {
      case 'obj': r.visible = !!f[0]; if (f[1] >= 0 && r.isInstancedMesh) r.count = f[1]; if (r.geometry) { r.geometry.drawRange.start = f[2]; r.geometry.drawRange.count = f[3] < 0 ? Infinity : f[3]; if (f[4] >= 0) r.geometry.instanceCount = f[4]; } r.renderOrder = f[5]; break; case 'mw': for (let i = 0; i < 16; i++) r.elements[i] = f[i]; break; case 'skin': r.boneMatrices.set(f.subarray(0, r.boneMatrices.length)); if (r.boneTexture) r.boneTexture.needsUpdate = true; break;
      case 'mats': for (let i = 0; i < r.length; i++) for (let j = 0; j < 16; j++) r[i].elements[j] = f[i * 16 + j]; break; case 'uni': unflat(r, f, f.length); break; case 'arr': raw(r.value, none); break; case 'tex': raw(r.image.data, () => { r.needsUpdate = true; }); break; default: raw(r.array, () => { r.clearUpdateRanges?.(); r.needsUpdate = true; });
    }
  }
  async function next() { // B'nin ardındaki kare
    while (!W || p >= W.length) { if (part >= tape.parts.length) return false; W = new Uint32Array(await tape.parts[part++].arrayBuffer()); F = new Float32Array(W.buffer); p = 0; }
    const e = p + W[p]; [A, B] = [B, A]; for (const s of live) if (s?.moved) { s.a.set(s.b); s.moved = false; s.dirty = true; } B.set(F.subarray(p + 1, p + 1 + HEADS)); p += 1 + HEADS;
    while (p < e) { const c = tape.chans[W[p]], off = W[p + 1], q = W[p + 2], s = state(c); if (!s.b || s.b.length < off + q) { const b = new Uint32Array(off + q); if (s.b) b.set(s.b); s.b = b; if (s.a) { const a = new Uint32Array(off + q); a.set(b); a.set(s.a); s.a = a; } s.o = null; } s.b.set(W.subarray(p + 3, p + 3 + q), off); if (!s.a) s.a = s.b.slice(); s.moved = s.dirty = true; p += 3 + q; } n++; return true;
  }
  return {
    get frame() { return n; }, head,
    /** Filmin ilk karesinden önce: şimdiki sahne saklanır, matrisleri kimse ezmesin diye kilitlenir. */
    open() { if (started) return; started = true; for (const c of tape.chans) { const o = c.home?.children.find(q => q.name === c.name); if (o) c.ref = c.kind === 'mw' ? o.matrixWorld : o; if (c.at) fresh(c); } const known = new Set(); for (const c of tape.chans) { held.push([c, read(c)]); if (c.kind === 'obj') { known.add(c.ref); c.ref.updateMatrixWorld = c.ref.updateWorldMatrix = none; } } for (const c of tape.chans) if (c.kind === 'obj') { c.ref.visible = false; /* filmde sonradan gelen, gelene dek görünmez */ shade(c.ref); let q = c.ref; while (q.parent) q = q.parent; if (q !== scene && known.has(q)) { scene.add(q); lost.push(q); } } // filmden sonra sahneden çıkan geri konur
      for (const o of scene?.children || []) if (!roots.has(o) && !known.has(o) && o.visible) { o.visible = false; hidden.push(o); } }, // filmden sonra sahneye giren filme girmez
    async at(t) { while (n < 2 || t > B[0]) if (!await next()) break; const a = A[0], b = B[0]; k = n < 2 || b <= a || B[HEAD.cut] ? (t >= b ? 1 : 0) : Math.max(0, Math.min(1, (t - a) / (b - a))); for (let i = 0; i < HEADS; i++) head[i] = A[i] + (B[i] - A[i]) * k; const q = HEAD.q; let d = 0; for (let i = 0; i < 4; i++) d += A[q + i] * B[q + i]; if (d < 0) for (let i = 0; i < 4; i++) head[q + i] = A[q + i] * (1 - k) - B[q + i] * k; const l = Math.hypot(head[q], head[q + 1], head[q + 2], head[q + 3]) || 1; for (let i = 0; i < 4; i++) head[q + i] /= l; const y = B[HEAD.yaw] - A[HEAD.yaw]; head[HEAD.yaw] = A[HEAD.yaw] + Math.atan2(Math.sin(y), Math.cos(y)) * k; return head; },
    apply() { for (const s of live) { if (!s?.b || !s.dirty && !s.c.row) continue; if (s.c.row) { if (!s.dirty) continue; const a = new Float32Array(s.a.buffer), b = new Float32Array(s.b.buffer); s.o ||= new Float32Array(s.b.length); between(a, b, k, s.o, s.c.row); write(s.c, s.o); if (!s.moved && k >= 0) s.dirty = false; } else { write(s.c, k >= 1 || n < 2 ? s.b : s.a); if (!s.moved) s.dirty = false; } } },
    /** t'den sonra kare var mı? */ get done() { return part >= tape.parts.length && W && p >= W.length; }, get end() { return B[0]; },
    close() { if (!started) return; started = false; for (const [c, v] of held) { if (c.kind === 'obj') { delete c.ref.updateMatrixWorld; delete c.ref.updateWorldMatrix; } write(c, v); } for (const o of hidden) o.visible = true; for (const o of lost) o.removeFromParent(); for (const f of shy) f(); shy.length = lost.length = hidden.length = held.length = live.length = 0; },
  };
}
