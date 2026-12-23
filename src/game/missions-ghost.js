import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, damp, sat, wrap, TAU } from '../core/math.js';

/**
 * Hayalet kaydı: 5 Hz, örnek başına 4 bayt (dx, dy, dz 5 cm adımlı fark + yön), base64.
 * 60 saniyelik tur ~1,6 KB. Fark ÇÖZÜLMÜŞ konuma göre alınır: hata birikmez, ışınlanma birkaç örnekte yakalanır.
 */
export const HZ = 5, STEP = 1 / HZ, Q = 0.05, MAX_SAMPLES = HZ * 300;

export function createRecorder() {
  const buf = new Int8Array(MAX_SAMPLES * 4); let n = 0, t = 0, ox = 0, oy = 0, oz = 0, cx = 0, cy = 0, cz = 0, px = 0, py = 0, pz = 0, pyaw = 0;
  const q = v => clamp(Math.round(v / Q), -127, 127);
  function put(x, y, z, yaw) {
    if (n >= MAX_SAMPLES) return; const i = n * 4;
    cx += (buf[i] = q(x - cx)) * Q; cy += (buf[i + 1] = q(y - cy)) * Q; cz += (buf[i + 2] = q(z - cz)) * Q; buf[i + 3] = Math.round(wrap(yaw) / Math.PI * 127); n++;
  }
  return {
    start(p, yaw) { n = 0; t = 0; ox = cx = px = +p.x.toFixed(2); oy = cy = py = +p.y.toFixed(2); oz = cz = pz = +p.z.toFixed(2); pyaw = yaw; put(ox, oy, oz, yaw); },
    /** Kare hızı ne olursa olsun örnekler tam 0.2 s aralığa ara değerlenir. */
    step(dt, p, yaw) {
      if (dt <= 0) return; const t1 = t + dt;
      while (n * STEP <= t1 && n < MAX_SAMPLES) { const f = sat((n * STEP - t) / dt); put(px + (p.x - px) * f, py + (p.y - py) * f, pz + (p.z - pz) * f, pyaw + wrap(yaw - pyaw) * f); }
      t = t1; px = p.x; py = p.y; pz = p.z; pyaw = yaw;
    },
    finish(time, splits) {
      let s = ''; const u = new Uint8Array(buf.buffer, 0, n * 4); for (let i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
      return { o: [ox, oy, oz], t: +time.toFixed(2), s: splits.map(v => +v.toFixed(2)), d: btoa(s) };
    },
    get count() { return n; },
  };
}

/** Kaydı çözer; bozuksa null. at(t, out) -> out={x,y,z,yaw}, t süreyi aşınca false. */
export function decodeGhost(g) {
  try {
    const s = atob(g.d), n = s.length >> 2; if (n < 2 || g.o.length !== 3 || !g.o.every(Number.isFinite)) return null;
    const D = new Float32Array(n * 4), sb = i => (s.charCodeAt(i) << 24) >> 24; let [x, y, z] = g.o;
    for (let i = 0; i < n; i++) { x += sb(i * 4) * Q; y += sb(i * 4 + 1) * Q; z += sb(i * 4 + 2) * Q; D[i * 4] = x; D[i * 4 + 1] = y; D[i * 4 + 2] = z; D[i * 4 + 3] = sb(i * 4 + 3) / 127 * Math.PI; }
    const cr = (k, i, f) => { const a = D[Math.max(0, i - 1) * 4 + k], b = D[i * 4 + k], c = D[Math.min(n - 1, i + 1) * 4 + k], d = D[Math.min(n - 1, i + 2) * 4 + k]; return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); };
    return { duration: (n - 1) * STEP, at(t, out) {
      const v = clamp(t / STEP, 0, n - 1), i = Math.min(n - 2, Math.floor(v)), f = v - i;
      out.x = cr(0, i, f); out.y = cr(1, i, f); out.z = cr(2, i, f); const a = D[i * 4 + 3]; out.yaw = a + wrap(D[i * 4 + 7] - a) * f; return t <= (n - 1) * STEP;
    } };
  } catch { return null; }
}

/* ---- Görünüm: tek ağ, tek çizim çağrısı. Sade ama okunur bir bisikletli silueti. ---- */
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _q = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _m = new THREE.Matrix4(), _s = new THREE.Vector3(1, 1, 1);
function limb(a, b, r0, r1, seg = 7) {
  _a.fromArray(a); _b.fromArray(b); const l = _a.distanceTo(_b), g = new THREE.CapsuleGeometry(1, Math.max(0.01, l), 2, seg);
  const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), k = sat(y / l + 0.5), r = r0 + (r1 - r0) * k, e = Math.abs(y) > l / 2 ? Math.sign(y) * (Math.abs(y) - l / 2) * r : 0; P.setXYZ(i, P.getX(i) * r, clamp(y, -l / 2, l / 2) + e, P.getZ(i) * r); }
  _q.setFromUnitVectors(_up, _b.clone().sub(_a).normalize()); return g.applyMatrix4(_m.compose(_a.lerp(_b, 0.5), _q, _s));
}
function riderGeometry() {
  const parts = [], R = 0.345, wb = 0.6, L = (...v) => parts.push(limb(...v));
  for (const z of [wb, -wb]) {
    parts.push(new THREE.TorusGeometry(R - 0.03, 0.03, 6, 26).rotateY(Math.PI / 2).translate(0, R, z));
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 4, c = Math.cos(a) * (R - 0.04), s = Math.sin(a) * (R - 0.04); L([0, R - c, z - s], [0, R + c, z + s], 0.006, 0.006, 3); }
  }
  const bb = [0, 0.36, -0.1], head = [0, 0.86, 0.36], seat = [0, 0.74, -0.28];
  L(bb, head, 0.03, 0.035); L(seat, head, 0.022, 0.025); L(seat, bb, 0.022, 0.03); L([0, R, -wb], bb, 0.018, 0.022); L([0, R, -wb], [0, 0.66, -0.24], 0.015, 0.018);
  for (const s of [-1, 1]) L([s * 0.065, R, wb], [s * 0.05, 0.9, 0.4], 0.02, 0.026);
  L([-0.39, 1.02, 0.34], [0.39, 1.02, 0.34], 0.016, 0.016); L([0, 0.9, 0.36], [0, 1.02, 0.37], 0.025, 0.02); L([0, 0.8, -0.38], [0, 0.82, -0.16], 0.05, 0.025);
  // sürücü: ayakta hücum duruşu, kalça geride, dirsekler açık
  L([0, 1.02, -0.36], [0, 1.38, 0.02], 0.14, 0.175, 10);
  for (const s of [-1, 1]) {
    L([s * 0.17, 1.4, 0.05], [s * 0.42, 1.2, 0.12], 0.062, 0.05); L([s * 0.42, 1.2, 0.12], [s * 0.34, 1.05, 0.33], 0.05, 0.04);
    const z = s > 0 ? 0.07 : -0.27; L([s * 0.1, 1, -0.36], [s * 0.17, 0.74, z + 0.2], 0.09, 0.066); L([s * 0.17, 0.74, z + 0.2], [s * 0.13, 0.42, z - 0.02], 0.062, 0.045); L([s * 0.13, 0.37, z - 0.08], [s * 0.13, 0.36, z + 0.14], 0.045, 0.04);
  }
  parts.push(new THREE.SphereGeometry(0.135, 12, 9).scale(1, 1.05, 1.12).translate(0, 1.56, 0.17)); // full face kask
  L([0, 1.49, 0.24], [0, 1.47, 0.31], 0.085, 0.055); parts.push(new THREE.BoxGeometry(0.2, 0.015, 0.14).rotateX(-0.25).translate(0, 1.66, 0.33));
  const g = mergeGeometries(parts.map(p => { const o = p.index ? p.toNonIndexed() : p; o.deleteAttribute('uv'); return o; })); return g;
}

export function createGhostView(scene, ground = null) {
  // Kenarlar dolgun, yüzler seyrek: siluet okunur ama arkasındaki yol kapanmaz
  const mat = new THREE.MeshStandardMaterial({ color: '#a9eef0', emissive: '#12a0a8', emissiveIntensity: 0.7, roughness: 1, transparent: true, opacity: 0.6, depthWrite: true });
  mat.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rim = 1. - abs(dot(normalize(vViewPosition), normal)); diffuseColor.a *= mix(.55, 1.6, rim * rim);\n#include <opaque_fragment>'); };
  const mesh = new THREE.Mesh(riderGeometry(), mat); mesh.name = 'hayalet'; mesh.rotation.order = 'YXZ'; mesh.visible = false; mesh.renderOrder = 5; scene.add(mesh);
  const o = { x: 0, y: 0, z: 0, yaw: 0 }, n = { x: 0, y: 0, z: 0, yaw: 0 }; let g = null, lean = 0, pitch = 0;
  return {
    mesh, load(ghost) { g = ghost; mesh.visible = false; lean = pitch = 0; }, hide() { g = null; mesh.visible = false; },
    /** t: tur saati. Oyuncuya yaklaşınca saydamlaşır, görüşü kapatmaz. */
    update(t, dt, player) {
      if (!g) return; const on = g.at(t, o); g.at(t + 0.12, n); mesh.visible = on; if (!on) return;
      const dx = n.x - o.x, dz = n.z - o.z, h = Math.hypot(dx, dz); pitch = damp(pitch, h > 0.05 ? -Math.atan2(n.y - o.y, h) : 0, 9, dt);
      lean = damp(lean, clamp(wrap(n.yaw - o.yaw) / 0.12 * h / 0.12 / 12, -0.6, 0.6), 7, dt); mesh.position.set(o.x, o.y + (ground ? ground.cover(o.x, o.z, o.y) : 0), o.z); mesh.rotation.set(clamp(pitch, -0.8, 0.8), o.yaw % TAU, -lean);
      mat.opacity = 0.6 * sat((Math.hypot(o.x - player.pos.x, o.y - player.pos.y, o.z - player.pos.z) - 0.8) / 4);
    },
  };
}
