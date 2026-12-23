import * as THREE from 'three';
/**
 * Sürü: yüz kadar farklı biçimden binlerce küçük eşyayı TEK çizim komutuyla çizer.
 *
 * Neden: Android'de çoklu çizim uzantısı öykünmedir; BatchedMesh'in her örneği sürücüye ayrı bir çizim olarak gider ve
 * kasabada iki bini bulur. Burada her biçim PIECE üçgenlik parçalara bölünüp bir veri dokusuna yazılır. Çizilecekler,
 * "şu parçayı şuraya, şu dönüş, ölçek ve renkle koy" diyen tek bir örnek tamponudur; köşeyi gölgelendirici dokudan okur.
 * Liste her karede değil, kamera payını aşınca yeniden kurulur: o sırada görüş dışı ve uzak eşya ayıklanır, kalanın kademesi seçilir.
 */
export const PIECE = 24;
const VERTS = PIECE * 3, TEX_W = 1024, WORDS = 8, CELL = 32, MAX_LEVELS = 8;
/** Köşe konumu 0.5 mm adımla 16 bit (±16 m), ölçek 0.004 adımla 10 bit, salınım 1 mm adımla 8 bit. */
const POS = 2000, SCALE = 250, SWAY = 1000;
/** Listenin payı: kamera bu kadar kayana (m) ya da dönene (radyan) dek aynı liste kullanılır. */
const SLACK_M = 1.5, SLACK_A = 0.1;

const byte = v => (v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255)), F = new Float32Array(1), FU = new Uint32Array(F.buffer), bits = v => { F[0] = v; return FU[0]; };
const snorm = v => Math.round(Math.max(-1, Math.min(1, v)) * 32767) & 0xffff;
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), paints = new Map();
const paint = c => { let p = paints.get(c); if (!p) paints.set(c, p = _c.set(c).toArray()); return p; }; // binlerce eşyanın boyası birkaç renktendir
/** encode'un köşe defteri: ortak köşe bir kez kodlanır, ötekiler kopyadır. MARK: köşenin son kodlandığı çağrı, SLOT: yazıldığı yer. */
let MARK = new Int32Array(0), SLOT = MARK, call = 0;

/** Örnek tamponu: dolunca büyür, yalnız dolu başı gönderilir. */
function createList(g, cap) {
  const range = { start: 0, count: 0 }, list = {
    g, cap: 0, n: 0, buf: null, out: null,
    grow(c) {
      const was = list.out; list.cap = c; list.out = new Uint32Array(c * WORDS); if (was) { list.out.set(was); g.dispose(); g._maxInstanceCount = undefined; }
      list.buf = new THREE.InstancedInterleavedBuffer(list.out, WORDS, 1); list.buf.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('aPlace', new THREE.InterleavedBufferAttribute(list.buf, 4, 0)); g.setAttribute('aPose', new THREE.InterleavedBufferAttribute(list.buf, 4, 4));
    },
    send() { const b = list.buf; range.start = 0; range.count = list.n * WORDS; b.updateRanges.length = 0; if (list.n) { b.updateRanges.push(range); b.needsUpdate = true; } },
  };
  list.grow(cap); return list;
}

export class Swarm {
  constructor() {
    this.uniforms = { uSwarm: { value: null }, uReach: { value: 1 } }; this.chunks = []; this.pieces = 0; this.types = []; this.items = []; this.n = 0; this.reach = 1; this.mesh = null; this.shade = null;
    this.key = { x: 1e9, y: 0, z: 0, fx: 0, fy: 0, fz: 0, rx: 0, ry: 0, rz: 0, th: 0, reach: 0 }; this.stats = { shown: 0, pieces: 0, fills: 0 };
  }

  /** Bir biçimin bir kademesini (Sculpt tamponu) parçalara böler. idx: üçgen dizini; konumlar (ox, oy, oz) merkezine göre, k katı küçük yazılır. */
  encode(B, leaf, idx = B.i, ox = 0, oy = 0, oz = 0, k1 = 1) {
    const tris = idx.length / 3, count = Math.ceil(tris / PIECE), n = count * VERTS, D = new Uint32Array(n * 4), first = this.pieces, q = POS / k1, last = idx.length - 1;
    if (MARK.length < B.p.length / 3) { MARK = new Int32Array(B.p.length); SLOT = new Int32Array(B.p.length); call = 0; } call++;
    for (let k = 0; k < n; k++) {
      const v = idx[k < last ? k : last], a = v * 3, f = v * 4, o = k * 4; // artan köşeler son köşeye yığılır: alansız üçgen, çizilmez
      if (MARK[v] === call) { const was = SLOT[v]; D[o] = D[was]; D[o + 1] = D[was + 1]; D[o + 2] = D[was + 2]; D[o + 3] = D[was + 3]; continue; } MARK[v] = call; SLOT[v] = o;
      const px = Math.round((B.p[a] - ox) * q) + 32768, py = Math.round((B.p[a + 1] - oy) * q) + 32768, pz = Math.round((B.p[a + 2] - oz) * q) + 32768;
      if (px < 0 || py < 0 || pz < 0 || px > 65535 || py > 65535 || pz > 65535) throw new Error('Sürüye sığmayan biçim: köşe merkezinden çok uzak');
      let nx = B.n[a], ny = B.n[a + 1], nz = B.n[a + 2]; const s = Math.abs(nx) + Math.abs(ny) + Math.abs(nz) || 1; nx /= s; ny /= s; // normal: sekizyüzlü açılımı
      if (nz < 0) { const t = nx; nx = (1 - Math.abs(ny)) * (t >= 0 ? 1 : -1); ny = (1 - Math.abs(t)) * (ny >= 0 ? 1 : -1); }
      D[o] = px | (py << 16); D[o + 1] = pz | (byte(nx * 0.5 + 0.5) << 16) | (byte(ny * 0.5 + 0.5) << 24);
      D[o + 2] = byte(Math.sqrt(B.c[a])) | (byte(Math.sqrt(B.c[a + 1])) << 8) | (byte(Math.sqrt(B.c[a + 2])) << 16) | (byte(B.f[f]) << 24);
      const sway = Math.min(255, Math.round(B.f[f + 3] * SWAY)); // yaprakta gece ışıması yoktur, yerini doku konumu alır (0, 1, 2)
      D[o + 3] = byte(B.f[f + 1]) | (sway << 8) | (leaf ? (Math.round(B.u[v * 2] * 64) << 16) | (Math.round(B.u[v * 2 + 1] * 64) << 24) : byte(B.f[f + 2]) << 16);
    }
    this.chunks.push(D); this.pieces += count; return { first, count };
  }

  /**
   * Yeni biçim. levels: [{ from: başladığı uzaklık (m), buf (null: bu aralıkta çizilmez) }], end: görünürlük sonu (m), cast: gölge atar mı. Dönen numara add() içindir.
   * front: cepheye takılı, yalnız önünden (+z) görülen eşya; kamera duvarın arkasındayken çizilmez. Değer, duvardan taşan eşyanın payıdır (0 düz, 0.6 klima gibi kutu).
   */
  type(levels, end, { leaf = false, cast = true, name = '', front = -1 } = {}) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const l of levels) if (l.buf) for (let k = 0, p = l.buf.p; k < 3; k++) { let a = lo[k], b = hi[k]; for (let i = k; i < p.length; i += 3) { const v = p[i]; if (v < a) a = v; if (v > b) b = v; } lo[k] = a; hi[k] = b; }
    const c = [0, 1, 2].map(k => (lo[k] + hi[k]) / 2), [cx, cy, cz] = c; let r = 0; for (const l of levels) if (l.buf) for (let i = 0, p = l.buf.p; i < p.length; i += 3) { const x = p[i] - cx, y = p[i + 1] - cy, z = p[i + 2] - cz, d = x * x + y * y + z * z; if (d > r) r = d; } r = Math.sqrt(r);
    this.types.push({ levels: levels.slice(0, MAX_LEVELS).map(l => ({ from: l.from, ...(l.buf ? this.encode(l.buf, leaf) : { first: 0, count: 0 }) })), name, end, cast, front, c, r }); return this.types.length - 1;
  }
  /**
   * Yerinde duran, tek örnekli biçim (pervaz, tel, korkuluk): köşeler dünya konumundadır. idx kalından inceye dizilidir ve kademeler
   * dizinin kısalan başlarıdır (counts, bkz. lod.js sortByWidth): kademe için ayrı veri tutulmaz. at: hücre merkezi, half: yarı boyu.
   */
  fixed(B, idx, counts, steps, at, half, { cast = true } = {}) {
    let r = 0, far = 0; const p = B.p, [ax, ay, az] = at; for (let i = 0; i < idx.length; i++) { const a = idx[i] * 3, x = p[a] - ax, y = p[a + 1] - ay, z = p[a + 2] - az, d = x * x + y * y + z * z; if (d > r) r = d; const m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)); if (m > far) far = m; } r = Math.sqrt(r);
    // uzun üçgen (tek parça küpeşte) hücresinden taşar: konumlar sığacak kadar küçültülüp örnek ölçeğiyle geri büyütülür
    const k = Math.ceil(Math.max(1, far / 16.3) * SCALE) / SCALE, all = this.encode(B, false, idx, at[0], at[1], at[2], k), levels = [], bos = counts.indexOf(0); // bos: hiç üçgeni kalmayan ilk kademe
    counts.forEach((c, i) => { const n = Math.ceil(c / 3 / PIECE); if (n && (!i || n < levels[levels.length - 1].count)) levels.push({ from: i ? steps[i] + half : 0, first: all.first, count: n }); });
    this.types.push({ levels, end: bos < 0 ? 1e9 : steps[bos] + half, cast, near: true, front: -1, c: [0, 0, 0], r: r / k });
    this.items.push({ type: this.types.length - 1, m: [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, at[0], at[1], at[2], 1], c: [1, 1, 1] });
  }
  /** Örnek ekler; dönen numara move() ile sonradan oynatmak içindir. color: tint payı olan köşelerin boyası. */
  add(type, matrix, color = '#ffffff') { if (matrix.determinant() < 0) throw new Error('Sürüye aynalı örnek eklenemez: ' + (this.types[type]?.name || type)); this.items.push({ type, m: matrix.elements.slice(), c: paint(color) }); return this.items.length - 1; }

  /** Kayıtları bitirir: eşyalar hücrelere dizilir, doku ve ağlar kurulur. depth verilirse gölge atan ikinci ağ da kurulur. */
  finish({ name, material, depth = null, receive = true }) {
    const T = this.types, L = this.items, n = this.n = L.length, order = new Uint32Array(n), cellOf = new Int32Array(n);
    for (let i = 0; i < n; i++) { order[i] = i; cellOf[i] = (Math.floor(L[i].m[12] / CELL) + 512) * 1024 + Math.floor(L[i].m[14] / CELL) + 512; }
    order.sort((a, b) => cellOf[a] - cellOf[b]);
    this.at = new Uint32Array(n); this.kind = new Uint16Array(n); this.state = new Int8Array(n).fill(-1);
    this.x = new Float32Array(n); this.y = new Float32Array(n); this.z = new Float32Array(n); this.r = new Float32Array(n); this.rec = new Uint32Array(n * WORDS); this.face = new Float32Array(T.some(t => t.front >= 0) ? n * 2 : 0);
    const cells = []; for (let k = 0; k < n; k++) { const i = order[k]; this.at[i] = k; this.kind[k] = L[i].type; this.pose(k, L[i].m, L[i].c); if (!k || cellOf[i] !== cellOf[order[k - 1]]) cells.push(k); } cells.push(n);
    // tür tabloları düz dizide: listeyi kuran döngü nesne aramasın
    this.from2 = new Float32Array(T.length * MAX_LEVELS).fill(Infinity); this.first = new Uint32Array(T.length * MAX_LEVELS); this.many = new Uint16Array(T.length * MAX_LEVELS); this.last = new Uint8Array(T.length); this.end = new Float32Array(T.length); this.cast = new Uint8Array(T.length); this.front = new Float32Array(T.length);
    T.forEach((t, i) => { this.last[i] = t.levels.length - 1; this.end[i] = t.end; this.cast[i] = t.cast ? 1 : 0; this.front[i] = t.front; t.levels.forEach((l, k) => { this.from2[i * MAX_LEVELS + k] = l.from * l.from; this.first[i * MAX_LEVELS + k] = l.first; this.many[i * MAX_LEVELS + k] = l.count; }); });
    this.cells = cells.slice(0, -1).map((a, k) => { // hücrenin kapsayan küresi ve en uzun görünürlüğü
      const b = cells[k + 1], lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let end = 0; for (let i = a; i < b; i++) { const p = [this.x[i], this.y[i], this.z[i]]; for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], p[j] - this.r[i]); hi[j] = Math.max(hi[j], p[j] + this.r[i]); } end = Math.max(end, this.end[this.kind[i]]); }
      return { a, b, x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, end, d: 0 };
    });
    this.near = new Array(this.cells.length); for (let i = 0; i < this.near.length; i++) this.near[i] = this.cells[i];

    const h = Math.max(1, Math.ceil(this.pieces * VERTS / TEX_W)), data = new Uint32Array(TEX_W * h * 4); let o = 0; for (const D of this.chunks) { data.set(D, o); o += D.length; } this.chunks = this.items = null;
    const tex = new THREE.DataTexture(data, TEX_W, h, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); tex.internalFormat = 'RGBA32UI'; tex.needsUpdate = true; this.uniforms.uSwarm.value = tex;
    // normal dokudan okunur; yine de adı duyurulmalı, yoksa three düz yüzeyli (köşeli) boyamaya zorlar
    const corner = new THREE.BufferAttribute(new Uint8Array(VERTS).map((_, i) => i), 1), said = new THREE.BufferAttribute(new Int8Array(VERTS * 4), 4, true), build = (cap, m) => {
      const g = new THREE.InstancedBufferGeometry(), mesh = new THREE.Mesh(g, m); g.setAttribute('position', corner); g.setAttribute('normal', said); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e4, -1e4, -1e4), new THREE.Vector3(1e4, 1e4, 1e4));
      mesh.name = name; mesh.isSwarm = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = mesh.matrixWorldAutoUpdate = false; mesh.userData.list = createList(g, cap); return mesh;
    };
    this.mesh = build(2048, material); this.mesh.receiveShadow = receive; this.mesh.castShadow = false;
    if (depth) {
      const s = this.shade = build(2048, material); s.name += '-gölge'; s.castShadow = true; s.customDepthMaterial = depth; s.geometry.instanceCount = 0; // renkli geçişte hiç çizilmez
      s.onBeforeShadow = (r, ob, cam, sc) => { s.geometry.instanceCount = sc.userData.uzak ? 0 : s.userData.list.n; }; s.onAfterShadow = () => { s.geometry.instanceCount = 0; };
      const f = this.shadeFar = build(1024, material); f.name += '-uzak-gölge'; f.castShadow = true; f.customDepthMaterial = depth; f.geometry.instanceCount = 0;
      f.onBeforeShadow = (r, ob, cam, sc) => { f.geometry.instanceCount = sc.userData.uzak ? f.userData.list.n : 0; }; f.onAfterShadow = () => { f.geometry.instanceCount = 0; };
    }
    return this;
  }
  pose(k, m, c) {
    const t = this.types[this.kind[k]], e = m, R = this.rec, o = k * WORDS; M4.fromArray(e).decompose(_p, _q, _s); const [cx, cy, cz] = t.c;
    this.x[k] = e[0] * cx + e[4] * cy + e[8] * cz + e[12]; this.y[k] = e[1] * cx + e[5] * cy + e[9] * cz + e[13]; this.z[k] = e[2] * cx + e[6] * cy + e[10] * cz + e[14]; this.r[k] = t.r * Math.max(_s.x, _s.y, _s.z); if (t.front >= 0) { const l = Math.hypot(e[8], e[10]) || 1; this.face[k * 2] = e[8] / l; this.face[k * 2 + 1] = e[10] / l; }
    R[o] = bits(_p.x); R[o + 1] = bits(_p.y); R[o + 2] = bits(_p.z); R[o + 4] = snorm(_q.x) | (snorm(_q.y) << 16); R[o + 5] = snorm(_q.z) | (snorm(_q.w) << 16);
    const q = v => Math.max(1, Math.min(1023, Math.round(v * SCALE))); R[o + 6] = q(_s.x) | (q(_s.y) << 10) | (q(_s.z) << 20);
    if (c) R[o + 7] = byte(Math.sqrt(c[0])) | (byte(Math.sqrt(c[1])) << 8) | (byte(Math.sqrt(c[2])) << 16) | (Math.min(255, Math.round(t.end / 2)) << 24); // 255: sonu yok
  }
  /** Eklenmiş bir örneği taşır (saat ibreleri). Hücresi değişmez, hücrenin kapsayan küresi gerekirse büyür. */
  move(id, matrix) {
    if (!this.rec) { this.items[id].m = matrix.elements.slice(); return; } const k = this.at[id]; this.pose(k, matrix.elements, null); this.key.x = 1e9;
    for (const c of this.cells) if (k >= c.a && k < c.b) { c.r = Math.max(c.r, Math.hypot(this.x[k] - c.x, this.y[k] - c.y, this.z[k] - c.z) + this.r[k]); break; }
  }

  /** Uzaklık çarpanı (1 tam): düşünce eşya erken sadeleşir ve kaybolur. */
  setReach(k) { this.reach = k; this.uniforms.uReach.value = 1 / k; }

  /** Kamera payını aştıysa listeyi yeniden kurar. force: her durumda. */
  update(cam, force = false) {
    const e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements, K = this.key, x = e[12], y = e[13], z = e[14], th = 1 / p[0], tv = 1 / p[5];
    const dx = x - K.x, dy = y - K.y, dz = z - K.z, turn = -(e[8] * K.fx + e[9] * K.fy + e[10] * K.fz), roll = e[0] * K.rx + e[1] * K.ry + e[2] * K.rz;
    if (!force && dx * dx + dy * dy + dz * dz < SLACK_M * SLACK_M && turn > COS_SLACK && roll > COS_SLACK && Math.abs(th - K.th) < 0.05 * K.th && K.reach === this.reach) return false;
    K.x = x; K.y = y; K.z = z; K.fx = -e[8]; K.fy = -e[9]; K.fz = -e[10]; K.rx = e[0]; K.ry = e[1]; K.rz = e[2]; K.th = th; K.reach = this.reach;
    const a = Math.atan(th * 1.05) + SLACK_A, b = Math.atan(tv * 1.05) + SLACK_A, tx = Math.tan(Math.min(1.5, a)), ty = Math.tan(Math.min(1.5, b));
    this.fill(this.mesh.userData.list, x, y, z, e, tx, ty, Math.sqrt(1 + tx * tx), Math.sqrt(1 + ty * ty)); return true;
  }
  fill(list, x, y, z, e, tx, ty, sx, sy) {
    const near = this.near, X = this.x, Y = this.y, Z = this.z, R = this.r, ST = this.state, KD = this.kind, FR = this.front, F = this.face, inv = 1 / (this.reach * this.reach); let shown = 0; list.n = 0;
    for (let i = 0; i < near.length; i++) { const c = near[i], dx = c.x - x, dy = c.y - y, dz = c.z - z; c.d = Math.sqrt(dx * dx + dy * dy + dz * dz) - c.r; }
    for (let i = 1; i < near.length; i++) { const c = near[i], d = c.d; let j = i - 1; while (j >= 0 && near[j].d > d) { near[j + 1] = near[j]; j--; } near[j + 1] = c; } // yakından uzağa: örtülen piksel boşuna boyanmaz
    for (let i = 0; i < near.length; i++) {
      const c = near[i], rx = c.x - x, ry = c.y - y, rz = c.z - z, f = -(rx * e[8] + ry * e[9] + rz * e[10]), s = Math.abs(rx * e[0] + ry * e[1] + rz * e[2]), u = Math.abs(rx * e[4] + ry * e[5] + rz * e[6]), pad = c.r + SLACK_M;
      if (c.d > c.end * this.reach || f < -pad || s > f * tx + pad * sx || u > f * ty + pad * sy) { ST.fill(-1, c.a, c.b); continue; }
      for (let k = c.a; k < c.b; k++) {
        const qx = X[k] - x, qy = Y[k] - y, qz = Z[k] - z, d2 = (qx * qx + qy * qy + qz * qz) * inv, t = KD[k], end = this.end[t], was = ST[k]; if (d2 > end * end) { ST[k] = -1; continue; }
        let l = this.last[t]; const o = t * MAX_LEVELS; while (l > 0 && d2 < this.from2[o + l] * (was >= 0 && was < l ? 1.12 : 1)) l--; ST[k] = l; // sınırda gidip gelmesin
        const g = -(qx * e[8] + qy * e[9] + qz * e[10]), w = R[k] + SLACK_M; if (g < -w || Math.abs(qx * e[0] + qy * e[1] + qz * e[2]) > g * tx + w * sx || Math.abs(qx * e[4] + qy * e[5] + qz * e[6]) > g * ty + w * sy) continue;
        if (FR[t] >= 0 && qx * F[k * 2] + qz * F[k * 2 + 1] > SLACK_M + FR[t] * Math.sqrt(qx * qx + qy * qy + qz * qz)) continue; // duvarın arkasındayız
        shown++; this.push(list, k, o + l);
      }
    }
    this.stats.shown = shown; this.stats.pieces = list.n; this.stats.fills++; list.send(); list.g.instanceCount = list.n;
  }
  push(list, k, l) {
    const n = this.many[l], first = this.first[l], rec = this.rec, o = k * WORDS; if (list.n + n > list.cap) list.grow(Math.ceil((list.n + n) * 1.4)); const out = list.out; let w = list.n * WORDS;
    const a = rec[o], b = rec[o + 1], c = rec[o + 2], d = rec[o + 4], e = rec[o + 5], f = rec[o + 6], g = rec[o + 7];
    for (let i = 0; i < n; i++) { out[w] = a; out[w + 1] = b; out[w + 2] = c; out[w + 3] = first + i; out[w + 4] = d; out[w + 5] = e; out[w + 6] = f; out[w + 7] = g; w += WORDS; } list.n += n;
  }
  /** Yakın gölge haritasının listesi: (x, z) çevresinde yarı boyu half olan karedeki eşya, uzaklığına göre sade. rough: hiçbir eşya bu uzaklıktaki hâlinden ayrıntılı çizilmez, pervaz üç katındakinden (haritanın noktası 10 cm'dir). at: haritanın izdüşümü (sun.js); gölgesi haritaya düşmeyen eşya listeye girmez. */
  updateShade(x, z, half, rough = 0, at = null) {
    if (!this.shade) return; const K = this.shadeKey || (this.shadeKey = { x: 1e9, z: 0, u: 0, v: 0 }), eu = at ? at[4] : 0, ev = at ? at[5] : 0; if (Math.abs(x - K.x) < 3 && Math.abs(z - K.z) < 3 && Math.abs(eu - K.u) + Math.abs(ev - K.v) < 1e-4) return; K.x = x; K.z = z; K.u = eu; K.v = ev; const list = this.shade.userData.list; list.n = 0;
    const gu = at ? Math.hypot(at[0], at[4], at[8]) : 0, gv = at ? Math.hypot(at[1], at[5], at[9]) : 0, off = (x, y, z, r) => { const u = at[0] * x + at[4] * y + at[8] * z + at[12], v = at[1] * x + at[5] * y + at[9] * z + at[13]; return u < -r * gu || u > 1 + r * gu || v < -r * gv || v > 1 + r * gv; };
    for (const c of this.cells) {
      if (Math.abs(c.x - x) > half + c.r + 3 || Math.abs(c.z - z) > half + c.r + 3 || (at && off(c.x, c.y, c.z, c.r))) continue;
      for (let k = c.a; k < c.b; k++) { const t = this.kind[k]; if (!this.cast[t]) continue; const dx = Math.abs(this.x[k] - x), dz = Math.abs(this.z[k] - z), w = half + this.r[k] + 3; if (dx > w || dz > w || (at && off(this.x[k], this.y[k], this.z[k], this.r[k]))) continue; const d2 = Math.max(dx * dx + dz * dz, rough * rough * (this.types[t].near ? 9 : 1)); let l = this.last[t]; while (l > 0 && d2 < this.from2[t * MAX_LEVELS + l]) l--; this.push(list, k, t * MAX_LEVELS + Math.max(l, Math.min(1, this.last[t]))); }
    }
    list.send();
  }
  /** Bütün dünyanın uzak gölgesi: yalnız iri eşya (görünürlüğü big metreden uzun), en sade hâliyle. Bir kez kurulur. */
  fillFarShade(big) { if (!this.shadeFar) return; const list = this.shadeFar.userData.list; list.n = 0; for (let k = 0; k < this.n; k++) { const t = this.kind[k]; if (this.cast[t] && this.end[t] >= big && !this.types[t].near) this.push(list, k, t * MAX_LEVELS + this.last[t]); } list.send(); }
  /** Kuşbakışı çizim (harita karosu): düzlemsel kameranın gördüğü iri eşya. Sonraki update() listeyi baştan kurar. */
  fillTop(cam, big) {
    const e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements, list = this.mesh.userData.list; list.n = 0; this.key.x = 1e9;
    for (let k = 0; k < this.n; k++) {
      const t = this.kind[k], far = this.types[t].levels; if (this.end[t] < big || (!far[0].count && far[1].from > big)) continue; // yalnız çok uzakta görünen vekil haritaya girmez
      const dx = this.x[k] - e[12], dy = this.y[k] - e[13], dz = this.z[k] - e[14], r = this.r[k];
      if (Math.abs((dx * e[0] + dy * e[1] + dz * e[2]) * p[0] + p[12]) > 1 + r * p[0] || Math.abs((dx * e[4] + dy * e[5] + dz * e[6]) * p[5] + p[13]) > 1 + r * p[5]) continue; this.push(list, k, t * MAX_LEVELS + Math.min(1, this.last[t]));
    }
    list.send(); list.g.instanceCount = list.n;
  }
}
const M4 = new THREE.Matrix4(), COS_SLACK = Math.cos(SLACK_A);

/**
 * Köşe gölgelendiricisinin sürüye özgü parçası. main()'in başında çalışır ve şunları bırakır: swPos (yerel, ölçekli), swNrm, swRgb,
 * swTint, swFx (parlaklık, boya payı, ışıma, salınım), swUv; dünyaya geçiş: swTurn(swQ, konum) + swAt.
 */
export const SWARM_PARS = /* glsl */`
uniform highp usampler2D uSwarm; attribute highp uvec4 aPlace; attribute highp uvec4 aPose; uniform float uReach;
vec3 swTurn( vec4 q, vec3 v ) { return v + 2. * cross( q.xyz, cross( q.xyz, v ) + q.w * v ); }`;
export const swarmRead = (leaf, fade) => /* glsl */`
  int swI = int( aPlace.w ) * ${VERTS} + int( position.x ); uvec4 swD = texelFetch( uSwarm, ivec2( swI & ${TEX_W - 1}, swI >> ${Math.log2(TEX_W)} ), 0 );
  vec3 swAt = uintBitsToFloat( aPlace.xyz ), swSize = vec3( aPose.zzz >> uvec3( 0u, 10u, 20u ) & 1023u ) * ${1 / SCALE};
  vec4 swQ = vec4( unpackSnorm2x16( aPose.x ), unpackSnorm2x16( aPose.y ) );
  vec3 swPos = ( vec3( swD.x & 65535u, swD.x >> 16, swD.y & 65535u ) - 32768. ) * ${1 / POS} * swSize;
  vec3 swNrm = vec3( vec2( ( swD.yy >> uvec2( 16u, 24u ) ) & 255u ) / 127.5 - 1., 0. ); swNrm.z = 1. - abs( swNrm.x ) - abs( swNrm.y );
  { float t = max( - swNrm.z, 0. ); swNrm.xy += vec2( swNrm.x >= 0. ? - t : t, swNrm.y >= 0. ? - t : t ); }
  swNrm = normalize( swTurn( swQ, swNrm / swSize ) );
  vec3 swRgb = vec3( ( swD.zzz >> uvec3( 0u, 8u, 16u ) ) & 255u ) / 255., swTint = vec3( ( aPose.www >> uvec3( 0u, 8u, 16u ) ) & 255u ) / 255.; swRgb *= swRgb; swTint *= swTint;
  vec4 swFx = vec4( float( swD.z >> 24 ) / 255., float( swD.w & 255u ) / 255., ${leaf ? '0.' : 'float( ( swD.w >> 16 ) & 255u ) / 255.'}, float( ( swD.w >> 8 ) & 255u ) * ${1 / SWAY} );
  ${leaf ? 'vec2 swUv = vec2( ( swD.ww >> uvec2( 16u, 24u ) ) & 255u ) / 64.;' : ''}
  ${fade ? '{ uint e = aPose.w >> 24; float end = float( e ) * 2.; if ( e < 255u ) swPos *= 1. - smoothstep( end * .93, end, distance( cameraPosition, swAt ) * uReach ); } // görünürlük sonunda küçülerek kaybolur' : ''}`;
