import * as THREE from 'three';
import { clamp, damp, sat } from '../core/math.js';
import { drawCall } from '../ui/calls-art.js';

/**
 * Öteki sürücülerin adları, uzaktakilerin işaretleri ve hazır sözlerin çizimleri: tek ağ, tek doku, tek çizim. Hep en üstte çizilir: köşeyi dönen arkadaş gözden yitmez.
 * Yer ekranda hesaplanır: levhalar birbirinin üstüne binmez, öndeki yerinde kalır, arkadaki yukarı çıkar. Levha kasabanın emaye tabelalarındandır; rengi yerin (seat) rengidir, haritalarda da odur.
 */
export const SEAT_COLOR = ['#1747a6', '#c22a2a', '#1f7d45', '#d96a0b', '#7440a8', '#0c8288', '#cc3f86', '#7b4b26', '#2f86cc', '#8d7a08', '#94243f', '#4b7a1c', '#3c4a5c', '#b0527a', '#5a55c9', '#a5512b'];
const W = 1024, H = 384, CW = 340, CH = 52, ICON = 84, PIN = 48, ROW1 = 5 * CH, TALK = 6 * ICON + 8 * PIN + 8, MAX = 40, CELLS = 15, SLOW = 0.4, BATCH = 6, NAMED = 60, CROWD = 8, THRONG = 5; // hücreler (px): adlar 3 x 5, sözler, işaretler. NAMED: adın okunduğu en uzak yer (m); CROWD: aynı anda ekranda duran ad, ötesi iğne kalır (on beş ad yolu kapatır); on beşten çok kişi varken THRONG. CELLS: yazılı duran ad; kalabalıkta en uzun süredir görünmeyenin hücresi yenisine geçer, SLOW sn'de bir, BATCH tanesi birden (her yazış bütün dokuyu yeniden yollar: yirmi kişi gelince yirmi kez değil, üç kez), o ana dek iğnesi durur
const FONT = "700 34px 'Asap Condensed','Arial Narrow','Roboto Condensed','Helvetica Neue',Arial,sans-serif";
const cell = i => [i % 3 * CW, Math.floor(i / 3) * CH];

const byDist = (a, b) => a.d - b.d;

export function createTags(scene, seats) {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.premultiplyAlpha = true;
  const geo = new THREE.InstancedBufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), 2)); geo.setIndex([0, 1, 2, 0, 2, 3]);
  const box = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), uv = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4), ink = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); for (const a of [box, uv, ink]) a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aBox', box); geo.setAttribute('aUv', uv); geo.setAttribute('aInk', ink);
  const mat = new THREE.RawShaderMaterial({ name: 'ad-levhasi', glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uMap: { value: tex } },
    vertexShader: 'precision highp float; in vec2 position; in vec4 aBox, aUv; in float aInk; out vec2 vUv; out float vInk; void main() { vUv = aUv.xy + (position * .5 + .5) * aUv.zw; vInk = aInk; gl_Position = vec4(aBox.xy + position * aBox.zw, 0., 1.); }',
    fragmentShader: 'precision mediump float; uniform sampler2D uMap; in vec2 vUv; in float vInk; out vec4 o; void main() { o = texture(uMap, vUv) * vInk; }' });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'ad-levhalari'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 70; mesh.visible = false; mesh.raycast = () => {}; geo.instanceCount = 0; geo.boundingSphere = new THREE.Sphere(); scene.add(mesh);
  const cells = Array.from({ length: CELLS }, () => ({ key: '', at: -1 })), who = Array.from({ length: seats }, () => ({ key: '', s: 0, text: '', want: false })), wide = new Float32Array(CELLS), lift = new Float32Array(seats), pop = new Float32Array(seats), v = new THREE.Vector3(), put = [], list = Array.from({ length: seats }, () => ({ x: 0.5, w: 0.5, lo: 0.5, hi: 0.5 })); let n = 0, m = 0, frame = 0, wrote = SLOW, wants = 0;
  const cellOf = key => { for (let i = 0; i < CELLS; i++) if (cells[i].key === key) return i; return -1; };

  // Değişmeyenler: sözlerin levhaları (kâğıt, mürekkep), renkli işaretler
  for (let k = 0; k < 6; k++) { const x = k * ICON, y = ROW1; g.beginPath(); g.moveTo(x + 8, y + 4); g.lineTo(x + ICON - 8, y + 4); g.lineTo(x + ICON - 8, y + ICON - 18); g.lineTo(x + ICON / 2 + 9, y + ICON - 18); g.lineTo(x + ICON / 2, y + ICON - 5); g.lineTo(x + ICON / 2 - 9, y + ICON - 18); g.lineTo(x + 8, y + ICON - 18); g.closePath(); g.fillStyle = '#fbf7ee'; g.fill(); g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = '#14202b'; g.stroke(); drawCall(g, k, x + ICON / 2, y + (ICON - 14) / 2, 58); }
  for (let s = 0; s < 16; s++) { const x = 6 * ICON + (s % 8) * PIN + PIN / 2, y = ROW1 + Math.floor(s / 8) * PIN + PIN / 2; g.beginPath(); g.arc(x, y - 4, 14, 0.75, Math.PI - 0.75, true); g.lineTo(x, y + 20); g.closePath(); g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = SEAT_COLOR[s]; g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y - 4, 5, 0, 7); g.fill(); }
  { const x = TALK, y = ROW1; g.fillStyle = '#ffc21a'; g.strokeStyle = '#14202b'; g.lineWidth = 6; g.beginPath(); g.roundRect(x + 4, y + 4, ICON - 8, ICON - 8, 9); g.fill(); g.stroke(); g.fillStyle = '#14202b'; g.beginPath(); g.moveTo(x + 15, y + 33); g.lineTo(x + 27, y + 33); g.lineTo(x + 42, y + 19); g.lineTo(x + 42, y + 65); g.lineTo(x + 27, y + 51); g.lineTo(x + 15, y + 51); g.fill(); for (const q of [13, 24]) { g.beginPath(); g.arc(x + 42, y + 42, q, -0.85, 0.85); g.stroke(); } } // konuşanın işareti
  /** Adın levhası: emaye zemin, içeride ince beyaz çerçeve. i: hücre, s: yer (renk). */
  function plate(i, s, name) {
    const [x, y] = cell(i); g.clearRect(x, y, CW, CH); g.font = FONT; const w = wide[i] = Math.min(CW - 4, Math.ceil(g.measureText(name).width) + 34); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x + 2, y + 2, w - 2, CH - 4, 7); g.fill(); g.fillStyle = SEAT_COLOR[s % 16]; g.beginPath(); g.roundRect(x + 5, y + 5, w - 8, CH - 10, 5); g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, x + w / 2 + 1, y + CH / 2 + 2, CW - 26); tex.needsUpdate = true;
  }
  const quad = (x, y, w, h, u, t, uw, th, a) => { if (n >= MAX) return; const i = n * 4; box.array[i] = x; box.array[i + 1] = y; box.array[i + 2] = w; box.array[i + 3] = h; uv.array[i] = u / W; uv.array[i + 1] = 1 - (t + th) / H; uv.array[i + 2] = uw / W; uv.array[i + 3] = th / H; ink.array[n++] = a; };
  return {
    mesh, tex,
    /** Adı değişen sürücü. i: çizimdeki sırası. Boş hücre varsa levhası sıradaki yazışta hazırlanır. */
    name(i, s, text) { const w = who[i], k = s + ':' + text; if (w.key === k) return; w.key = k; w.s = s; w.text = text; w.want = cellOf(k) < 0 && cellOf('') >= 0; },
    begin() { put.length = n = 0; },
    /** Bu karede gösterilecek sürücü. (x, y, z): başının üstü; d: kameraya uzaklık; a: görünme payı; call: söz ya da -1; talk: konuşuyor; near: adı uzaktan da yazılan. o: çağıranın saklanan nesnesi. */
    add(o) { put.push(o); },
    end(dt, camera, width, height) {
      put.sort(byDist); m = 0; frame++; wrote += dt; wants = 0; for (const w of who) if (w.want) wants++;
      for (const o of put) {
        v.set(o.x, o.y, o.z).project(camera); const i = o.i; if (v.z > 1 || Math.abs(v.x) > 1.08 || Math.abs(v.y) > 1.1) { lift[i] = -1; continue; } let big = (o.d < NAMED || o.near) && m < (put.length > 15 ? THRONG : CROWD), c = -1; if (big) { c = cellOf(who[i].key); if (c < 0) { big = false; who[i].want = true; wants++; } else cells[c].at = frame; } const px = clamp(19 - o.d * 0.1, 13, 18), h = (big ? px : 17) / height, w = big ? h * height * wide[c] / CH / width : 17 / width; let y = v.y + h; const tall = h + (o.call >= 0 ? 62 / height : 0); // sözün çizimi de levhanın boyundandır
        for (let j = 0; j < m; j++) { const q = list[j]; if (Math.abs(q.x - v.x) < q.w + w && y - h < q.hi - 1e-5 && y + tall > q.lo) { y = q.hi + h * 1.08; j = -1; } } // çıktığı yer de doluysa baştan
        const up = y - v.y - h; lift[i] = lift[i] < 0 ? up : damp(lift[i], up, 20, dt); y = v.y + h + lift[i]; const q = list[m++]; q.x = v.x; q.w = o.talk ? w + 2.2 * h * height / width : w; q.lo = y - h; q.hi = y + tall;
        const a = o.a * sat(1.25 - o.d / 420); if (big) { const [cx, cy] = cell(c); quad(v.x, y, w, h, cx, cy, wide[c], CH, a); } else quad(v.x, y, w, h, 6 * ICON + (o.s % 8) * PIN, ROW1 + Math.floor(o.s % 16 / 8) * PIN, PIN, PIN, a); if (o.talk) quad(v.x + w + h * height / width * 1.15, y, h * height / width, h, TALK, ROW1, ICON, ICON, sat(o.a * 1.6));
        pop[i] = o.call >= 0 ? Math.min(1, pop[i] + dt * 6) : 0; if (o.call >= 0) { const k = pop[i], e = k < 0.7 ? k / 0.7 * 1.15 : 1.15 - (k - 0.7) / 2, s = 30 * e; quad(v.x, y + h + s / height, s / width, s / height, o.call * ICON, ROW1, ICON, ICON, sat(o.a * 1.5)); }
      }
      if (wants && wrote > SLOW) { wrote = 0; let left = BATCH; for (const w of who) if (w.want && left-- > 0) { w.want = false; if (cellOf(w.key) >= 0) continue; let old = 0; for (let i = 1; i < CELLS; i++) if (cells[i].at < cells[old].at) old = i; if (cells[old].at === frame) continue; cells[old].key = w.key; cells[old].at = frame; plate(old, w.s, w.text); } }
      if ((geo.instanceCount = n)) for (const a of [box, uv, ink]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; } mesh.visible = n > 0;
    },
    dispose() { mesh.removeFromParent(); geo.dispose(); mat.dispose(); tex.dispose(); },
  };
}
