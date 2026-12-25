import * as THREE from 'three';
import { PIECE } from './swarm.js';
/**
 * Güneş haritalarına çizilecekler (sun.js). Durağan ağlar sahnedekiyle aynı köşe tamponunu paylaşır, yalnız dizinin uygun kademesi çizilir.
 * Ağaçlar çarpışma kayıtlarından kurulur: yakın haritaya kendi yaprak kartlarıyla, dünya haritasına sade bir taçla girer.
 * Çizim öğesi: { mesh, tris, before?(renderer, cam), after?(...) }. Hareketli hiçbir şey durağan haritalara girmez.
 */
const HEAD = 'precision highp float; uniform mat4 projectionMatrix;', FRAG = 'precision mediump float; void main() {}';
/** Ağaç türü, gövde yarıçapının çarpışma boyuna oranından bulunur (nature.js TR). [ad, oran, boy, tacın dibi, tepesi, yarıçapı] ölçek 1 için metre. */
const KIND = [
  ['cam0', 0.27 / 4.2, 4.2, 3.2, 10, 2.4], ['cam1', 0.3 / 4.2, 4.2, 4.9, 12, 2.4], ['cam2', 0.22 / 4.2, 4.2, 4.6, 7.4, 2.7], ['servi', 0.34 / 5, 5, 0.5, 9, 0.8],
  ['zeytin0', 0.36 / 1.35, 1.35, 1.1, 4.4, 2.1], ['zeytin1', 0.3 / 1.35, 1.35, 1, 4, 1.9], ['cinar', 0.52 / 4.2, 4.2, 3, 12, 4.6],
];
export function treeKind(c) { const h = c.y1 - c.y0 - 1, q = c.r / h; let best = 0, d = 1e9; KIND.forEach((k, i) => { const e = Math.abs(k[1] / q - 1); if (e < d) { d = e; best = i; } }); return d < 0.02 ? { kind: best, s: h / KIND[best][2] } : null; }

/** Altıgen iki uçlu taç + ince gövde: y 0..1, yarıçap 1. */
function crownGeometry() {
  const P = [0, 1, 0, 0, 0, 0], I = []; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; P.push(Math.cos(a), 0.36, Math.sin(a)); } for (let i = 0; i < 6; i++) { const a = 2 + i, b = 2 + (i + 1) % 6; I.push(0, b, a, 1, a, b); } return { P, I };
}

export function createCasters({ scene, ground, level, roots = [...scene.children] }) {
  const low = level === 'low', plain = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, name: 'golge', side: THREE.DoubleSide, colorWrite: false, vertexShader: `${HEAD} in vec3 position; uniform mat4 modelMatrix; void main() { gl_Position = projectionMatrix * ( modelMatrix * vec4( position, 1. ) ); }`, fragmentShader: FRAG });
  const still = [], swarms = [], own = [plain], proxy = (g, m) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.matrixAutoUpdate = o.matrixWorldAutoUpdate = false; return o; };
  scene.updateMatrixWorld(true);
  for (const root of roots) root.traverse(o => {
    if (!o.isMesh || !o.castShadow || o.isSkinnedMesh) return; const lod = o.userData.lod, custom = o.customDepthMaterial, shade = o.userData.tiles?.shade;
    if (shade) { // karolu ağ (lod-tiles.js): gölgeye girecek parçalar kurulurken belirlenmiştir
      const g = o.geometry, D = g.drawRange; for (const k of ['near', 'far']) for (const [b, from, n] of shade[k]) {
        const m = proxy(g, plain); let s = 0, c = 0; m.onBeforeRender = () => { s = D.start; c = D.count; D.start = from; D.count = n; }; m.onAfterRender = () => { D.start = s; D.count = c; };
        still.push({ mesh: m, tris: n / 3, box: new THREE.Box3(new THREE.Vector3().fromArray(b, 0), new THREE.Vector3().fromArray(b, 3)), near: k === 'near' ? 0 : -1, far: k === 'far' ? 0 : -1, use() {} });
      } return;
    }
    if (lod) { // durağan ağ: yakında ince parçalar da, dünya haritasında yalnız kaba yapı
      const g = o.geometry, R = lod.ranges, near = lod.shadow < 0 ? -1 : Math.max(0, Math.min(lod.shadow, R.length - 1) - (low && R.length > 4 ? 1 : 0)), far = lod.range < Infinity ? -1 : lod.farShadow, m = proxy(g, plain); m.matrixWorld.copy(o.matrixWorld);
      const item = { mesh: m, tris: 0, box: lod.b, near, far, k: 0, before() { this.s = g.drawRange.start; this.n = g.drawRange.count; g.drawRange.start = R[this.k][0]; g.drawRange.count = R[this.k][1]; }, after() { g.drawRange.start = this.s; g.drawRange.count = this.n; } };
      m.onBeforeRender = () => item.before(); m.onAfterRender = () => item.after(); still.push({ ...item, mesh: m, before: null, after: null, use(k) { item.k = k; this.tris = R[k][1] / 3; } });
    } else if (custom && o.onBeforeShadow !== THREE.Object3D.prototype.onBeforeShadow) { // sürü ve toplu ağlar kendi gölge listesini taşır: malzemesi çizim süresince değişir
      const both = !/gölge/.test(o.name), isFar = /uzak/.test(o.name); custom.side = THREE.DoubleSide;
      const list = o.userData.list; swarms.push({ mesh: o, get tris() { return list ? list.n * PIECE : 15e3; }, far: both || isFar, near: both || !isFar, before(r, cam) { this.m = o.material; o.material = custom; o.onBeforeShadow(r, o, cam, cam, o.geometry, custom, null); }, after(r, cam) { o.onAfterShadow(r, o, cam, cam, o.geometry, custom, null); o.material = this.m; } });
    }
  });

  // ---- ağaçlar
  const trees = KIND.map(() => []), blobs = []; for (const c of ground.solids || []) { if (c.tag !== 'agac') continue; const t = treeKind(c); if (!t) continue; const y = c.y0 + 0.95; trees[t.kind].push(c.x, y, c.z, t.s); blobs.push([c.x, y, c.z, t.s, t.kind]); }
  const cardVert = `${HEAD} in vec3 position; in vec2 uv; in vec4 aAt; out mediump vec2 vUv; void main() { float a = fract( sin( dot( aAt.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) * 6.283; vec3 p = position * aAt.w; vUv = uv; gl_Position = projectionMatrix * vec4( vec3( p.x * cos( a ) + p.z * sin( a ), p.y, p.z * cos( a ) - p.x * sin( a ) ) + aAt.xyz, 1. ); }`;
  const wood = [];
  trees.forEach((T, i) => {
    const src = scene.getObjectByName('bitki-' + KIND[i][0]), map = src?.material?.map; if (!T.length || !map || !src.geometry.attributes.uv) return;
    const g = new THREE.InstancedBufferGeometry(), at = new THREE.InstancedBufferAttribute(new Float32Array(Math.min(T.length / 4, 420) * 4), 4), m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, name: 'golge-agac', side: THREE.DoubleSide, colorWrite: false, uniforms: { uMap: { value: map } }, vertexShader: cardVert, fragmentShader: 'precision mediump float; uniform sampler2D uMap; in vec2 vUv; void main() { if ( texture( uMap, vUv ).a < .42 ) discard; }' });
    at.setUsage(THREE.DynamicDrawUsage); g.index = src.geometry.index; g.setAttribute('position', src.geometry.attributes.position); g.setAttribute('uv', src.geometry.attributes.uv); g.setAttribute('aAt', at); own.push(m); if (!src.geometry.boundingSphere) src.geometry.computeBoundingSphere(); g.boundingSphere = src.geometry.boundingSphere; // köşeler karta yüklenince silinir (core/release.js), küre sonradan hesaplanamaz
    const one = (g.index ? g.index.count : g.attributes.position.count) / 3;
    wood.push({ mesh: proxy(g, m), tris: 0, fill(x, z, h, L) { let n = 0; const A = at.array, sx = L.x / L.y * 6, sz = L.z / L.y * 6; for (let k = 0; k < T.length && n < A.length / 4; k += 4) { const dx = T[k] - x, dz = T[k + 2] - z; if (Math.max(Math.abs(dx), Math.abs(dz)) > h + 4 && Math.max(Math.abs(dx - sx), Math.abs(dz - sz)) > h + 4) continue; A.set(T.slice(k, k + 4), n++ * 4); } g.instanceCount = n; this.tris = n * one; at.clearUpdateRanges(); at.addUpdateRange(0, n * 4); at.needsUpdate = true; return n; } });
  });
  let crowns = null; if (blobs.length) { // dünya haritası: her ağaç on iki üçgen
    const { P, I } = crownGeometry(), g = new THREE.InstancedBufferGeometry(), A = new Float32Array(blobs.length * 4), B = new Float32Array(blobs.length * 2); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I);
    blobs.forEach(([x, y, z, s, k], i) => { const [, , , a, b, r] = KIND[k]; A.set([x, y + a * s, z, (b - a) * s], i * 4); B[i * 2] = r * s * 0.82; B[i * 2 + 1] = i; }); g.setAttribute('aAt', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('aWide', new THREE.InstancedBufferAttribute(B, 2)); g.instanceCount = blobs.length;
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, name: 'golge-tac', side: THREE.DoubleSide, colorWrite: false, vertexShader: `${HEAD} in vec3 position; in vec4 aAt; in vec2 aWide; void main() { gl_Position = projectionMatrix * vec4( aAt.xyz + position * vec3( aWide.x, aAt.w, aWide.x ), 1. ); }`, fragmentShader: FRAG }); own.push(m); crowns = { mesh: proxy(g, m), tris: blobs.length * I.length / 3 };
  }

  // ---- sonradan kurulan durağan ağlar (görev takları ve bayraklar): kendi gölge listesini taşır, yakın harita her çizildiğinde yeniden aranır
  const basic = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }), late = new Map(); own.push(basic);
  const lateItem = o => ({ mesh: o, tris: 2e4, before(r, cam) { this.m = o.material; o.material = plain; o.onBeforeShadow(r, o, cam, cam, o.geometry, plain, null); }, after(r, cam) { o.onAfterShadow(r, o, cam, cam, o.geometry, plain, null); o.material = this.m; } });
  const seek = (o, out, deep) => { if (!o.visible) return; if (o.isMesh && o.castShadow && !o.isSkinnedMesh && !o.isInstancedMesh && !o.userData.lod && !o.customDepthMaterial && o.onBeforeShadow !== THREE.Object3D.prototype.onBeforeShadow) { if (!late.has(o)) late.set(o, lateItem(o)); out.push(late.get(o)); } if (deep) for (const k of o.children) seek(k, out, deep - 1); };

  // ---- hareketliler (oyuncu)
  const cache = new WeakMap(), live = [], at = new THREE.Vector3(), box = new THREE.Box3(); live.c = new THREE.Vector3(); live.r = 1;
  const visit = o => {
    if (!o.visible) return; if (o.isMesh && o.castShadow) {
      let q = cache.get(o); if (!q) cache.set(o, q = { mesh: o, tris: 0, before(r, cam) { this.m = o.material; this.f = o.frustumCulled; o.material = o.customDepthMaterial || basic; o.frustumCulled = false; o.onBeforeShadow(r, o, cam, cam, o.geometry, o.material, null); }, after(r, cam) { o.onAfterShadow(r, o, cam, cam, o.geometry, o.material, null); o.material = this.m; o.frustumCulled = this.f; } }); live.push(q); // sürücü ve bisiklet gölgeye en sade ağlarını verir
      if (o.isSkinnedMesh) at.copy(o.boundingSphere.center).applyMatrix4(o.matrixWorld); else at.setFromMatrixPosition(o.matrixWorld); if (box.isEmpty() || box.distanceToPoint(at) < 2.6) box.expandByPoint(at); // sürücüden uzakta kalan bisiklet pencereyi büyütmesin (onun altına life.js leke koyar)
    }
    for (let i = 0; i < o.children.length; i++) visit(o.children[i]);
  };
  const p = new THREE.Vector3(), out = [];
  /** Kutunun haritadaki izi karenin içine düşüyor mu? */
  const inside = (b, e) => { let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9; for (let i = 0; i < 8; i++) { p.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z); const u = e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12], w = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]; u0 = Math.min(u0, u); u1 = Math.max(u1, u); w0 = Math.min(w0, w); w1 = Math.max(w1, w); } return u1 > 0 && u0 < 1 && w1 > 0 && w0 < 1; };
  return {
    count: still.length, trees: blobs.length,
    /** D: haritanın userData'sı (at, L). area: yakın karenin ortası ve yarı boyu. */
    pick(D, isFar, area) {
      out.length = 0; const e = D.at.elements; for (const q of still) { const k = isFar ? q.far : q.near; if (k < 0 || !inside(q.box, e)) continue; q.use(k); if (q.tris) out.push(q); }
      if (isFar) { if (crowns) out.push(crowns); } else { for (const c of scene.children) seek(c, out, 2); for (const w of wood) if (w.fill(area.x, area.z, area.half, D.L) || !w.warm) { w.mesh.onAfterRender = () => { w.warm = true; }; out.push(w); } } // ilk seferde çevrede ağaç olmasa da girer: gölgelendiricisi oyunun ortasında değil yüklemede derlenir
      for (const w of swarms) if (isFar ? w.far : w.near) out.push(w); return out.slice();
    },
    /** Görünen oyuncu ağları; c, r: hepsini içine alan pencerenin ortası ve yarı boyu. fresh: bu kare çizilecek, matrisler bugünkü duruşa getirilir. */
    moving(groups, p, fresh) {
      live.length = 0; box.makeEmpty(); for (let i = groups.length - 1; i >= 0; i--) { const g = groups[i]; if (g.parent && !groups.includes(g.parent)) { if (fresh) g.updateWorldMatrix(false, true); visit(g); } } if (!live.length) return live; // önce sürücü: inince ve düşünce pencere onunla gider
      box.getCenter(live.c); const span = box.getSize(at).length(); if (span < 1.5 && live.c.distanceToSquared(p) < 1.7) live.c.set(p.x, p.y + 0.8, p.z); live.r = Math.min(3, 1.4 + span * 0.5); if (live.r < 2) live.r = 1.5; return live;
    },
    /** Oyuncunun grubunu konumundan tanır (main.js setPlayer çağırmıyorsa). İkinci çocuk sürücüdür: yayan gezerken gruptan ayrılır. */
    findPlayer(p) {
      const casts = o => { let n = 0; o.traverse(q => { if (q.isMesh && q.castShadow) n++; }); return n > 0; };
      const g = scene.children.find(o => o.isGroup && o.visible && o.children.length > 1 && o.position.distanceToSquared(p) < 1 && casts(o)); return g ? [g, ...g.children.slice(1)] : null;
    },
    dispose() { for (const m of own) m.dispose(); },
  };
}
