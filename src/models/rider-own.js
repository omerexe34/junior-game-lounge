/**
 * Sürücünün kendi gözünden görünüşü (kask kamerası): aynı iki ağ, aynı malzeme, yalnız çizilen üçgenler değişir. Kollar, eller ve bacaklar kalır; baş, boyun ve gövde çizilmez.
 * Ekranın üst kenarındaki siperlik ve köşelerdeki gözlük çerçevesi takılı kaskın ve gözlüğün kendi parçalarıdır: iskeletin dışındaki iki kemikle (rider-rig.js VISOR, RIM) kameraya bağlanır.
 * Dizin düzeni: [siperlik, çerçeve | kollar, bacaklar | geri kalan beden | gölge kopyası].
 */
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp } from '../core/math.js';
import { SCALE } from './rider-build.js';
import { B, L, RIM, SIDE_N, VISOR } from './rider-rig.js';

const HIDE = new Set([B.pelvis, B.spine, B.chest, B.neck, B.head, B.lids, B.clav, B.clav + SIDE_N]);
/** Gözün bağlama uzayındaki yeri (m). */
const EYE = new Vector3(0, 1.645, 0.1), ZOOM = 3; // kamerayla gelen parçalar gözün çevresinde bu kadar büyütülür: görüntü aynı kalır, yakın kesme düzlemine değmezler
const TIP = 0.065, HALF = 0.5, EDGE = 1.16; // siperlik ekranın üstünden bu pay kadar sarkar; çerçevenin dışı ekrandan bu kadar taşar
const peak = (x, y, z) => z > 0.175 && y > 1.68, rim = (x, y, z, mat) => (mat === 'foam' || mat === 'padB') && (y > 1.625 || Math.abs(x) > 0.05); // çerçevenin yalnız koyu süngeri; burun payı gidonu örterdi

/** Omuzların kameraya göre yeri (sol; m) ve kolun en uzun hâli (uzanamayınca üst kol uzatılır, kısalma görülmez: kolun kesik ucu hep ekranın altında kalsın): ekranın hemen altında dururlar, kollar yanlardan girer ve gidona uzanır. Gerçek omuzlar telefonun geniş merceğinde kesik kesik görünürdü. Eller yerinden oynamaz. */
const SHOULDER = new Vector3(-0.25, -0.33, -0.24), LONG = L.upper * 1.75, REACH = 0.985 * (LONG + L.fore), POLE = new Vector3(-1, 0.1, 0.35);

/** Kameraya bağlanan parçalar: [yuva kaydı, parça adı, birleştirici seçenekleri]. */
export function eyeParts(list) {
  const out = []; for (const e of list) { const [p] = e.m.parts(e.item, e.g); if (!p) continue; if (/^kask/.test(e.slot)) out.push([e, p[0], { keep: peak, bone: VISOR }]); else if (e.slot === 'gozluk') out.push([e, p[0], { keep: rim, bone: RIM, as: 'dark' }]); } return out;
}

/** Görünür üçgenleri öne toplar: önce kendi gördükleri, sonra geri kalanı; ikisinin de kendi sırası bozulmaz (cam en sonda kalmalı). device: tepedeki 360 kamerasının malzemeleri; onlar en arkaya gider, kendi çektiği görüntüde çizilmez. */
export function sortOwn(geo, device = null) {
  const I = geo.index.array, { eyes, main } = geo.userData, b = geo.attributes.skinIndex.array, w = geo.attributes.skinWeight.array, n = geo.attributes.position.count, hide = new Uint8Array(n), rest = [], last = [], mix = device && geo.attributes.aMix.array; let k = eyes;
  for (let v = 0; v < n; v++) { let h = 0; for (let j = v * 4; j < v * 4 + 4; j++) if (HIDE.has(b[j])) h += w[j]; hide[v] = h > 30 ? 1 : 0; }
  for (let i = eyes; i < main; i += 3) { const p = I[i], q = I[i + 1], r = I[i + 2]; if (device?.has(mix[p * 4])) last.push(p, q, r); else if (hide[p] | hide[q] | hide[r]) rest.push(p, q, r); else { I[k++] = p; I[k++] = q; I[k++] = r; } }
  geo.userData.own = k; I.set(rest, k); I.set(last, k + rest.length); geo.userData.bare = k + rest.length;
}

export class Own {
  constructor(rig, group) { this.rig = rig; this.group = group; this.on = this.bare = this.stick = false; this.meshes = []; this.tip = null; this.m = new Matrix4(); this.a = new Matrix4(); this.b = new Matrix4(); this.p = new Vector3(); this.q = new Quaternion(); this.s = new Vector3(); this.hand = new Quaternion(); this.pole = new Vector3(); }
  /** Yeni ağlar takıldı: siperliğin ucunun göze göre yüksekliği ölçülür. */
  wear(meshes) {
    this.meshes = meshes; this.tip = null; this.box = [0, 0]; const e = meshes[0]?.geometry, P = e?.attributes.position.array, b = e?.attributes.skinIndex.array; if (!e) return; const pts = [];
    for (let i = 0, n = e.userData.eyes; i < n; i++) {
      const v = e.index.array[i], x = P[v * 4] * SCALE / 32767, y = P[v * 4 + 1] * SCALE / 32767 - EYE.y, z = P[v * 4 + 2] * SCALE / 32767 - EYE.z;
      if (b[v * 4] === RIM) { this.box[0] = Math.max(this.box[0], Math.abs(x)); this.box[1] = Math.max(this.box[1], y); } else { pts.push(x, y, z); }
    }
    if (pts.length) { // siperlik ne kadar eğilirse en aşağı sarkan yeri üst kenardan TIP kadar iner: aranır (yarım açı HALF iken; başka açıda ekranla birlikte kayar)
      const k = 1 / Math.tan(HALF), low = r => { const c = Math.cos(r), s = Math.sin(r); let v = 9; for (let i = 0; i < pts.length; i += 3) { const y = pts[i + 1] * c - pts[i + 2] * s, z = pts[i + 1] * s + pts[i + 2] * c; if (z > 0.02 && Math.abs(pts[i]) * k < z * 2) v = Math.min(v, y / z * k); } return v; };
      let a = -0.4, b = 0.9; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (low(m) > 1 - 2 * TIP) a = m; else b = m; } this.tip = a + HALF;
    } for (const m of meshes) this.range(m.geometry);
  }
  range(geo) { const { eyes, own, main, bare } = geo.userData, from = this.bare ? eyes : 0; if (this.on) geo.setDrawRange(from, own - from); else geo.setDrawRange(eyes, (this.stick ? bare : main) - eyes); }
  put(bone, m) { m.toArray(this.rig.skeleton.boneMatrices, bone * 16); }
  /** W: kameradan sürücü uzayına. */
  arms(W) {
    const { J, quat } = this.rig, p = this.p; for (let s = 0; s < 2; s++) {
      const x = s ? -1 : 1, w = J.W[s]; p.copy(SHOULDER).setX(SHOULDER.x * x).applyMatrix4(W).sub(w); const d = p.length(); if (d > REACH) p.multiplyScalar(REACH / d); const upper = clamp(d / 0.96 - L.fore, L.upper, LONG);
      this.rig.solve(J.S[s].copy(w).add(p), w, J.armPole[s].copy(this.pole.copy(POLE).setX(POLE.x * x).transformDirection(W)), upper, L.fore, J.E[s]); this.rig.armJoints(s, this.hand.copy(quat[B.hand + s * SIDE_N]));
    }
  }
  /** bare: çenedeki kamera; siperlik ve gözlük onun önünde değildir. */
  see(camera, bare = false, stick = false) {
    if (this.on !== !!camera || this.bare !== bare || this.stick !== stick) { this.on = !!camera; this.bare = bare; this.stick = stick; for (const m of this.meshes) this.range(m.geometry); } if (!camera) return;
    camera.updateMatrixWorld(); this.group.updateWorldMatrix(true, false); const half = camera.fov * Math.PI / 360, ty = Math.tan(half), W = this.m.copy(this.group.matrixWorld).invert().multiply(camera.matrixWorld);
    this.arms(W);
    // siperlik: uç, görüş açısı ne olursa olsun üst kenardan aynı payla sarkar
    this.a.makeRotationY(Math.PI).multiply(this.b.makeRotationX((this.tip ?? 0) - half)).scale(this.s.setScalar(ZOOM)).multiply(this.b.makeTranslation(-EYE.x, -EYE.y, -EYE.z)); this.put(VISOR, this.b.multiplyMatrices(W, this.a));
    if (!this.box[0]) return; const d = 0.3; // çerçeve: ekranın biçimine uydurulur, yalnız köşelerde ve üst kenarda ince bir karanlık
    this.a.makeTranslation(0, 0, -d).multiply(this.b.makeScale(-EDGE * ty * camera.aspect * d / this.box[0], EDGE * ty * d / this.box[1], -0.4)).multiply(this.b.makeTranslation(0, -EYE.y, -EYE.z - 0.05)); this.put(RIM, this.b.multiplyMatrices(W, this.a));
  }
}
