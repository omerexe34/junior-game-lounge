import { clamp } from './math.js';

/**
 * Oyunun tek çarpışma kaynağı. Katmanlı yükseklik alanı: her katı cismin yürünebilir bir üst yüzeyi
 * ve dik yanları vardır. Hem hızlıdır hem de cisimlerin içinden geçme sorunu yaşatmaz.
 *
 * Yerel eksen: yaw = Object3D.rotation.y ile aynı. Yerel +z dünyada (sin yaw, cos yaw) yönüdür.
 */
const CELL = 6;
const WHEEL_R = 0.35;
const key = (i, j) => (i + 4096) * 8192 + (j + 4096);
const T = 10; // üçgen başına sayı: a (3), a->b (3), a->c (3), 1 / izdüşüm alanı
export const GRAIN = 65536; // yüzey köşelerinin ızgarası: metrede bu kadar nokta
/** İki yandaki yükseklik farkından eğim (tan); 56°'den dik fark kenardır, o yan sayılmaz. */
const tilt = (a, b, e) => { const p = Math.abs(a) > e * 1.5, q = Math.abs(b) > e * 1.5; return p && q ? 0 : (p ? b : q ? a : (a + b) / 2) / e; };
/** id'yi dikdörtgenin değdiği bütün hücrelere yazar. */
function spread(grid, id, minX, minZ, maxX, maxZ) {
  for (let i = Math.floor(minX / CELL); i <= Math.floor(maxX / CELL); i++)
    for (let j = Math.floor(minZ / CELL); j <= Math.floor(maxZ / CELL); j++) { const k = key(i, j), c = grid.get(k); if (!c) grid.set(k, [id]); else if (c.push) c.push(id); else grid.set(k, [...c, id]); } // hazır dünyanın hücreleri tipli dizidir
}

export class Ground {
  /**
   * Katı cisimler nesne, yüzey üçgenleri düz dizidir: dünyada yüz bine yakın üçgen var, her biri nesne olunca çöp toplayıcı
   * hepsini tek tek gezer ve telefonda oyun donar. İkisinin hücre listeleri de ayrıdır; duvar aramaları üçgenlere hiç bakmaz.
   */
  constructor() { this.grid = new Map(); this.solids = []; this.hm = null; this.matFn = () => 'grass'; this._q = 0; this._stamp = []; this.triGrid = new Map(); this.tris = new Float64Array(1024 * T); this.nt = 0; this.sheets = []; this.sheetOf = new Uint16Array(1024); this.shades = []; this.log = null; }

  /** hm = { x0, z0, cell, nx, nz, data:Float32Array(nx*nz) }, indeks iz*nx+ix. matFn(x,z)->malzeme adı. */
  setHeightmap(hm, matFn) { this.hm = hm; if (matFn) this.matFn = matFn; }

  /** Arazi yüksekliği. Üçgen bölünmesi: hücre köşegeni (ix,iz+1)-(ix+1,iz); ağ da AYNI bölünmeyi kullanmalı. */
  terrainY(x, z) {
    const h = this.hm; if (!h) return -1e9;
    const fx = clamp((x - h.x0) / h.cell, 0, h.nx - 1.0001), fz = clamp((z - h.z0) / h.cell, 0, h.nz - 1.0001);
    const ix = fx | 0, iz = fz | 0, u = fx - ix, v = fz - iz, i = iz * h.nx + ix, D = h.data;
    const a = D[i], d = D[i + 1], b = D[i + h.nx], c = D[i + h.nx + 1];
    return u + v <= 1 ? a + u * (d - a) + v * (b - a) : c + (1 - u) * (b - c) + (1 - v) * (d - c);
  }

  _insert(s, minX, minZ, maxX, maxZ) {
    s.id = this.solids.length; this.solids.push(s); this._stamp.push(0); spread(this.grid, s.id, minX, minZ, maxX, maxZ); return s;
  }
  _oriented(s) {
    const c = Math.cos(s.yaw), n = Math.sin(s.yaw); s.c = c; s.s = n;
    const ex = Math.abs(c) * s.hw + Math.abs(n) * s.hd, ez = Math.abs(n) * s.hw + Math.abs(c) * s.hd;
    return this._insert(s, s.x - ex - 0.6, s.z - ez - 0.6, s.x + ex + 0.6, s.z + ez + 0.6);
  }

  /** Düz tepeli kutu. x,z merkez; w yerel x, d yerel z genişliği. noTop: üstüne basılamaz (korkuluk, çit). */
  addBox({ x, z, w, d, y0, y1, yaw = 0, mat = 'stone', noTop = false, tag = null }) {
    return this._oriented({ kind: 0, x, z, hw: w / 2, hd: d / 2, y0, y1, yaw, mat, noTop, tag });
  }
  /** Yerel z boyunca yükseklik profili. ys: -d/2'den +d/2'ye eşit aralıklı MUTLAK üst yükseklikler. noSide: yanı itmez, yalnız üstüne basılır (tente). */
  addProfile({ x, z, w, d, y0, ys, yaw = 0, mat = 'wood', tag = null, noSide = false }) {
    return this._oriented({ kind: 1, x, z, hw: w / 2, hd: d / 2, y0, y1: Math.max(...ys), ys: Float32Array.from(ys), yaw, mat, tag, noSide });
  }
  /** Düz eğimli rampa: yerel +z yönünde yLow -> yHigh. */
  addRamp({ yLow, yHigh, ...o }) { return this.addProfile({ ...o, ys: [yLow, yHigh] }); }
  /**
   * Merdiven: yerel +z yönünde yükselir. rise=(yHigh-yLow)/steps, run=d/steps.
   * k. basamağın üstü yLow+(k+1)*rise, yerel z -d/2+k*run .. -d/2+(k+1)*run. Görsel ağ buna birebir uymalı.
   */
  addStairs({ x, z, w, d, y0, yLow, yHigh, steps, yaw = 0, mat = 'stone', tag = null }) {
    const rise = (yHigh - yLow) / steps, run = d / steps;
    return this._oriented({ kind: 2, x, z, hw: w / 2, hd: d / 2, y0: y0 ?? yLow - 1, y1: yHigh, yLow, yHigh, steps, rise, run, L: Math.hypot(rise, run), yaw, mat, tag });
  }
  /** Dikey silindir (ağaç gövdesi, direk, fıçı). */
  addCylinder({ x, z, r, y0, y1, mat = 'wood', noTop = false, tag = null }) {
    return this._insert({ kind: 3, x, z, r, y0, y1, mat, noTop, tag }, x - r - 0.6, z - r - 0.6, x + r + 0.6, z + r + 0.6);
  }
  /**
   * Üçgen yüzey (parkur şeridi, berm, eğri rampa). Yalnızca üstten basılır, yan duvarı yoktur.
   * positions: [x,y,z,...] DÜNYA koordinatı; indices: üçgen indeksleri. Çizilen ağın aynısını ver. Köşeler 0,015 mm'lik ızgaraya
   * oturtulur: hazır dünya paketinde (dump) az yer tutarlar ve paketten kurulan dünya hesaplananla bit bit aynı olur.
   */
  addSurface(positions, indices, mat = 'dirt', tag = null) {
    const P = Float64Array.from(positions, v => Math.round(v * GRAIN) / GRAIN), sheet = this.sheets.push({ kind: 4, mat, tag }) - 1, need = this.nt + indices.length / 3; this.log?.push([P, indices, mat, tag]);
    if (need > this.sheetOf.length) { const n = Math.ceil(Math.max(need, this.nt * 1.6)), a = new Float64Array(n * T), b = new Uint16Array(n); a.set(this.tris.subarray(0, this.nt * T)); b.set(this.sheetOf.subarray(0, this.nt)); this.tris = a; this.sheetOf = b; }
    for (let t = 0; t < indices.length; t += 3) {
      const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
      const ax = P[a], ay = P[a + 1], az = P[a + 2], e1x = P[b] - ax, e1y = P[b + 1] - ay, e1z = P[b + 2] - az, e2x = P[c] - ax, e2y = P[c + 1] - ay, e2z = P[c + 2] - az;
      const det = e1x * e2z - e2x * e1z; if (Math.abs(det) < 1e-8) continue;
      const id = this.nt++, q = this.tris, o = id * T; q[o] = ax; q[o + 1] = ay; q[o + 2] = az; q[o + 3] = e1x; q[o + 4] = e1y; q[o + 5] = e1z; q[o + 6] = e2x; q[o + 7] = e2y; q[o + 8] = e2z; q[o + 9] = 1 / det; this.sheetOf[id] = sheet;
      spread(this.triGrid, id, Math.min(ax, P[b], P[c]), Math.min(az, P[b + 2], P[c + 2]), Math.max(ax, P[b], P[c]), Math.max(az, P[b + 2], P[c + 2]));
    }
  }

  /** Fizikten birkaç santim yukarıda çizilen kaplama (yol, dönüş cebi, meydan halkası). Biçimi addSurface gibidir; çarpışmaya katılmaz, yalnız görünen şeyleri yerine oturtur. */
  addCover(positions, indices) { if (!this.skin) { this.skin = new Ground(); if (this.log) this.skin.log = []; } this.skin.addSurface(positions, indices); }
  /** (x, z)'de, yüksekliği y olan fizik yüzeyinin üstündeki kaplama payı (m); kaplama yoksa 0. */
  cover(x, z, y) { return this.skin ? Math.max(0, this.skin.height(x, z, y + 0.3) - y) : 0; }

  /**
   * Hazır dünya paketi için (world/pismis.js) her şeyin düz dizilerdeki hâli. Yüzeyler çağrıldıkları gibi yazılır: dünya kurulmadan önce log = [] yapılmalıdır.
   * load(meshed(d)) aynı zemini kurar, yükseklik haritası ayrıca verilir (setHeightmap).
   */
  dump() {
    const names = [], id = v => { let i = names.indexOf(v); if (i < 0) i = names.push(v) - 1; return i; }, n = this.solids.length, kind = new Uint8Array(n), mat = new Uint16Array(n), tag = new Uint16Array(n), flag = new Uint8Array(n), box = new Float64Array(n * 6), yaw = new Float64Array(n), more = [], sizes = [];
    this.solids.forEach((s, i) => {
      kind[i] = s.kind; mat[i] = id(s.mat); tag[i] = id(s.tag); flag[i] = (s.noTop ? 1 : 0) + (s.noSide ? 2 : 0); box.set([s.x, s.z, s.y0, s.y1, s.kind === 3 ? s.r : s.hw, s.kind === 3 ? 0 : s.hd], i * 6); yaw[i] = s.yaw || 0;
      if (s.kind === 1) { sizes.push(s.ys.length); more.push(...s.ys); } if (s.kind === 2) { sizes.push(s.steps); more.push(s.yLow, s.yHigh); }
    });
    const sheets = L => { const P = [], I = [], nP = [], nI = [], m = [], t = []; let most = 0; for (const [p, i, mt, tg] of L) { for (const v of p) P.push(v); for (const v of i) I.push(v); most = Math.max(most, p.length / 3); nP.push(p.length); nI.push(i.length); m.push(id(mt)); t.push(id(tg)); } return { P: Float64Array.from(P), I: (most > 65536 ? Uint32Array : Uint16Array).from(I), nP: Uint32Array.from(nP), nI: Uint32Array.from(nI), mat: Uint16Array.from(m), tag: Uint16Array.from(t) }; };
    const top = sheets(this.log), skin = this.skin ? sheets(this.skin.log) : null; return { names, kind, mat, tag, flag, box, yaw, more: Float64Array.from(more), sizes: Uint16Array.from(sizes), top, skin, shades: this.shades };
  }
  load({ names, kind, mat, tag, flag, box, yaw, more, sizes, top, skin, shades }) {
    let m = 0, k = 0; for (let i = 0; i < kind.length; i++) {
      const o = i * 6, x = box[o], z = box[o + 1], y0 = box[o + 2], y1 = box[o + 3], a = box[o + 4], w = a * 2, d = box[o + 5] * 2, noTop = (flag[i] & 1) > 0, q = { x, z, w, d, y0, y1, yaw: yaw[i], mat: names[mat[i]], noTop, tag: names[tag[i]] };
      if (kind[i] === 0) this.addBox(q); else if (kind[i] === 3) { q.r = a; this.addCylinder(q); }
      else if (kind[i] === 1) { q.ys = more.subarray(m, m += sizes[k++]); q.noSide = (flag[i] & 2) > 0; const s = this.addProfile(q); s.y1 = y1; if (noTop) s.noTop = true; } else { q.yLow = more[m++]; q.yHigh = more[m++]; q.steps = sizes[k++]; this.addStairs(q); }
    }
    const lay = (g, S) => {
      g.tris = S.tris; g.sheetOf = S.sheetOf; g.nt = S.sheetOf.length; g.sheets = Array.from(S.mat, (a, i) => ({ kind: 4, mat: names[a], tag: names[S.tag[i]] })); for (let i = 0; i < S.cells.length; i++) g.triGrid.set(S.cells[i], S.ids.subarray(S.from[i], S.from[i + 1]));
    };
    lay(this, top); if (skin) lay(this.skin = new Ground(), skin); this.shades = shades;
  }

  _top(s, lz) {
    if (s.kind === 0) return s.y1;
    if (s.kind === 1) { const n = s.ys.length - 1, f = clamp((lz + s.hd) / (2 * s.hd), 0, 1) * n, i = Math.min(f | 0, n - 1); return s.ys[i] + (s.ys[i + 1] - s.ys[i]) * (f - i); }
    // Merdiven: basamak burunlarında yuvarlanan teker merkezinin izi
    const q = clamp(lz + s.hd, 0, 2 * s.hd) / s.run, k = Math.min(Math.floor(q), s.steps - 1), p = q - k;
    const tread = s.yLow + (k + 1) * s.rise; if (k >= s.steps - 1) return tread;
    const e = Math.min(p, 1 - p) * s.L, dip = e < WHEEL_R ? WHEEL_R - Math.sqrt(WHEEL_R * WHEEL_R - e * e) : WHEEL_R;
    return Math.max(tread, s.yLow + s.rise * (1 + q) - dip);
  }

  /** yMax altındaki en yüksek basılabilir yüzey. out={y,mat,solid} (solid: katı cisim, yüzeyin {kind: 4, mat, tag} kaydı ya da arazide null). Arazi her zaman sayılır. */
  height(x, z, yMax, out) {
    let y = this.terrainY(x, z), best = null; const k = key(Math.floor(x / CELL), Math.floor(z / CELL)), tris = this.triGrid.get(k), cell = this.grid.get(k);
    if (tris) {
      const q = this.tris; let top = -1;
      for (let n = 0; n < tris.length; n++) {
        const o = tris[n] * T, px = x - q[o], pz = z - q[o + 2], inv = q[o + 9], u = (px * q[o + 8] - q[o + 6] * pz) * inv; if (u < -1e-4) continue; const v = (q[o + 3] * pz - px * q[o + 5]) * inv; if (v < -1e-4 || u + v > 1.0002) continue;
        const t = q[o + 1] + u * q[o + 4] + v * q[o + 7]; if (t > y && t <= yMax) { y = t; top = tris[n]; }
      }
      if (top >= 0) best = this.sheets[this.sheetOf[top]];
    }
    if (cell) for (let n = 0; n < cell.length; n++) {
      const s = this.solids[cell[n]]; let t; if (s.noTop) continue;
      if (s.kind === 3) { const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz > s.r * s.r) continue; t = s.y1; }
      else {
        const dx = x - s.x, dz = z - s.z, lx = dx * s.c - dz * s.s; if (lx > s.hw || lx < -s.hw) continue;
        const lz = dx * s.s + dz * s.c; if (lz > s.hd || lz < -s.hd) continue; t = this._top(s, lz);
      }
      if (t > y && t <= yMax) { y = t; best = s; }
    }
    if (out) { out.y = y; out.solid = best; out.mat = best ? best.mat : this.matFn(x, z); }
    return y;
  }

  /** Yumuşatılmış yüzey normali (4 örnek). n: {x,y,z} üzerine yazar. */
  normal(x, z, yMax, n, e = 0.3) {
    const a = this.height(x - e, z, yMax), b = this.height(x + e, z, yMax), c = this.height(x, z - e, yMax), d = this.height(x, z + e, yMax);
    const nx = clamp((a - b) / (2 * e), -3, 3), nz = clamp((c - d) / (2 * e), -3, 3), l = 1 / Math.hypot(nx, 1, nz);
    n.x = nx * l; n.y = l; n.z = nz * l; return n;
  }
  /** normal gibi, ama uçurumu ve basamağı eğim saymaz: damın kenarında yalnız damın kendi yanına bakar. Uçuşun ineceği yerin eğimi budur. */
  deck(x, z, yMax, n, e = 0.4) {
    const y = this.height(x, z, yMax), nx = clamp(tilt(this.height(x - e, z, yMax) - y, y - this.height(x + e, z, yMax), e), -3, 3), nz = clamp(tilt(this.height(x, z - e, yMax) - y, y - this.height(x, z + e, yMax), e), -3, 3), l = 1 / Math.hypot(nx, 1, nz);
    n.x = nx * l; n.y = l; n.z = nz * l; return n;
  }

  /**
   * Dikey aralığı yLo..yHi olan daireyi duvarlardan dışarı iter. yLo = ayak + çıkılabilir basamak yüksekliği.
   * out={hit,x,z,nx,nz,depth,solid}: x,z düzeltilmiş merkez; nx,nz en derin temasın dışa normali.
   */
  collide(x, z, r, yLo, yHi, out) {
    out.hit = false; out.depth = 0; out.solid = null; out.nx = out.nz = 0; const q = ++this._q;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
        const cell = this.grid.get(key(i, j)); if (!cell) continue;
        for (let n = 0; n < cell.length; n++) {
          const id = cell[n]; if (this._stamp[id] === q) continue; this._stamp[id] = q;
          const s = this.solids[id]; if (s.noSide || s.y1 <= yLo || s.y0 >= yHi) continue;
          const dx = x - s.x, dz = z - s.z; let nx, nz, depth;
          if (s.kind === 3) {
            const l = Math.hypot(dx, dz); if (l >= r + s.r) continue;
            depth = r + s.r - l; nx = l > 1e-5 ? dx / l : 1; nz = l > 1e-5 ? dz / l : 0;
          } else {
            const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
            const qx = clamp(lx, -s.hw, s.hw), qz = clamp(lz, -s.hd, s.hd);
            if (s.kind && this._top(s, qz) <= yLo) continue;
            let ex = lx - qx, ez = lz - qz; const l2 = ex * ex + ez * ez;
            if (l2 > 1e-10) { if (l2 >= r * r) continue; const l = Math.sqrt(l2); depth = r - l; ex /= l; ez /= l; }
            else { // merkez içeride: en yakın yüze it
              const ax = s.hw - Math.abs(lx), az = s.hd - Math.abs(lz);
              if (ax < az) { ex = lx < 0 ? -1 : 1; ez = 0; depth = ax + r; } else { ex = 0; ez = lz < 0 ? -1 : 1; depth = az + r; }
            }
            nx = ex * s.c + ez * s.s; nz = -ex * s.s + ez * s.c;
          }
          x += nx * depth; z += nz * depth; out.hit = true;
          if (depth > out.depth) { out.depth = depth; out.nx = nx; out.nz = nz; out.solid = s; }
        }
      }
    out.x = x; out.z = z; return out;
  }

  /** Nokta katı bir cismin ya da arazinin içinde mi? Bez (noSide) katı değildir: kamera ona shade ile yumuşakça yaklaşır. */
  inside(x, y, z) {
    if (y < this.terrainY(x, z)) return true;
    const cell = this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!cell) return false;
    for (let n = 0; n < cell.length; n++) {
      const s = this.solids[cell[n]]; if (s.noSide || y >= s.y1 || y <= s.y0) continue;
      const dx = x - s.x, dz = z - s.z;
      if (s.kind === 3) { if (s.r > 0.4 && dx * dx + dz * dz < s.r * s.r) return true; continue; }
      if (Math.min(s.hw, s.hd) < 0.08) continue;
      const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c;
      if (Math.abs(lx) < s.hw && Math.abs(lz) < s.hd && y < this._top(s, lz)) return true;
    }
    return false;
  }
  /** Kaba ışın (kamera için): engele kadar mesafe, yoksa max. Yön birim vektör olmalı. */
  ray(ox, oy, oz, dx, dy, dz, max, step = 0.2) {
    for (let t = step; t <= max; t += step) if (this.inside(ox + dx * t, oy + dy * t, oz + dz * t)) return t - step;
    return max;
  }

  /** İnce örtü (şemsiye, tente): çarpışmaya da ray'e de katılmaz; kamera içine girip ekranı bezle kaplamasın diye shade ile sorulur. */
  addShade({ x, z, w, d, y0, y1, yaw = 0 }) { this.shades.push({ x, z, hw: w / 2, hd: d / 2, y0, y1, c: Math.cos(yaw), s: Math.sin(yaw), far: Math.hypot(w, d) / 2 }); }
  /** Işının girdiği ilk örtüye mesafe, yoksa max. Örtünün içinde başlayan ışın onu görmez. */
  shade(ox, oy, oz, dx, dy, dz, max) {
    for (let n = 0; n < this.shades.length; n++) {
      const s = this.shades[n], px = ox - s.x, pz = oz - s.z, R = max + s.far; if (px > R || px < -R || pz > R || pz < -R) continue;
      const x = px * s.c - pz * s.s, z = px * s.s + pz * s.c, u = dx * s.c - dz * s.s, v = dx * s.s + dz * s.c; // yerel eksende kutu
      const ix = 1 / (u || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (v || 1e-9), x0 = (-s.hw - x) * ix, x1 = (s.hw - x) * ix, y0 = (s.y0 - oy) * iy, y1 = (s.y1 - oy) * iy, z0 = (-s.hd - z) * iz, z1 = (s.hd - z) * iz;
      const a = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1)), b = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1)); if (a > 0 && a < b && a < max) max = a;
    }
    return max;
  }
}

/** Yüzey listesi (dump) → üçgenler ve hücre listeleri, düz dizilerde: cells hücre anahtarları, i. hücrenin üçgenleri ids[from[i]..from[i + 1]]. */
function mesh({ P, I, nP, nI, mat, tag }) {
  const g = new Ground(); for (let n = 0, p = 0, i = 0; n < nP.length; n++) g.addSurface(P.subarray(p, p += nP[n]), I.subarray(i, i += nI[n]));
  const L = [...g.triGrid], cells = Int32Array.from(L, c => c[0]), from = new Uint32Array(L.length + 1); L.forEach(([, c], i) => { from[i + 1] = from[i] + c.length; }); const ids = new Uint32Array(from[L.length]); L.forEach(([, c], i) => ids.set(c, from[i]));
  return { mat, tag, tris: g.tris.slice(0, g.nt * T), sheetOf: g.sheetOf.slice(0, g.nt), cells, from, ids };
}
/** dump'ı load'un alacağı hâle getirir: yüz bin üçgeni dizmek telefonda yarım saniye sürer, hazır dünyayı açan işçi yapar (world/pismis-worker.js). */
export const meshed = d => ({ ...d, top: mesh(d.top), skin: d.skin && mesh(d.skin) });
