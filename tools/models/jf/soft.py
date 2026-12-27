"""Derili parçalar (giysi, koruma, gövde): köşe başına uv, en çok dört kemik, isteğe bağlı ikinci biçimler (alt). Paket biçimi bake.py ile aynı kap, köşe 24 bayt (sıkıştıran: pak.py).
Köşe: konum u16x3, malzeme u8, AO u8, normal oct i16x2 | uv u16x2 | kemik u8x4 | ağırlık u8x3 (dördüncü = 255 - toplam), dalga u8 (rüzgârda oynama payı).
alt: aynı köşelerin başka bir kuşanımdaki yeri (göğüslük altında ezilen forma gibi): konum farkı i16x3 (0.02 mm), normal oct i8x2."""
import json, struct
import numpy as np
import meshoptimizer as mo
from . import bake, pak, body as B
from .mesh import Part, unit

MATS = ['skin', 'lip', 'eye', 'brow', 'hair', 'cloth', 'clothB', 'rib', 'stitch', 'shell', 'shellB', 'shellC', 'carbon', 'foam', 'liner', 'strap', 'buckle', 'velcro', 'plate', 'plateB', 'pad', 'padB', 'mesh', 'leather', 'leatherB', 'canvas', 'lace', 'sole', 'soleB', 'rubber', 'frame', 'lens', 'metal', 'plastic', 'dark', 'label', 'knit', 'knitB', 'shellD', 'shellE', 'petek', 'vida', 'frameB', 'shellF', 'amblem', 'amblemB', 'gumus']
MID = {m: i for i, m in enumerate(MATS)}
LOOK = {'shellF': ('#8d98a6', .4, 0, .4), 'amblem': ('#19c23c', .4, 0, .4), 'amblemB': ('#0f8f2b', .4, 0, .4), 'gumus': ('#c9ced4', .25, .8, 0), 'shellD': ('#e9e4d8', .3, 0, .8), 'shellE': ('#8d98a6', .3, 0, .8), 'petek': ('#5d8f2a', .7, 0, 0), 'vida': ('#c9402c', .3, .8, 0), 'frameB': ('#2b2d31', .5, 0, .1), 'skin': ('#c98d68', .5, 0, 0), 'lip': ('#a8604e', .4, 0, 0), 'eye': ('#efece6', .15, 0, .5), 'brow': ('#2b1c13', .8, 0, 0), 'hair': ('#2b1c13', .7, 0, 0), 'cloth': ('#2f7f96', .82, 0, 0), 'clothB': ('#0d3f66', .82, 0, 0), 'rib': ('#163b49', .85, 0, 0), 'stitch': ('#d8d2c4', .8, 0, 0), 'shell': ('#d8452a', .28, 0, 1), 'shellB': ('#f3ecdc', .3, 0, 1), 'shellC': ('#1b1c1f', .5, 0, 0), 'carbon': ('#17181a', .3, 0, 1), 'foam': ('#2a2b2e', .9, 0, 0), 'liner': ('#1d1e21', .95, 0, 0), 'strap': ('#1b1c1f', .8, 0, 0), 'buckle': ('#26282c', .4, .2, 0), 'velcro': ('#232427', .95, 0, 0),
        'plate': ('#1d2024', .42, 0, .3), 'plateB': ('#d9532c', .42, 0, .3), 'pad': ('#26292e', .9, 0, 0), 'padB': ('#5a6068', .9, 0, 0), 'mesh': ('#2c2e33', .95, 0, 0), 'leather': ('#22252a', .6, 0, 0), 'leatherB': ('#b98a55', .6, 0, 0), 'canvas': ('#c8502b', .85, 0, 0), 'lace': ('#e6e1d6', .8, 0, 0), 'sole': ('#ddd8cb', .75, 0, 0), 'soleB': ('#5b4632', .8, 0, 0), 'rubber': ('#1a1b1d', .8, 0, 0), 'frame': ('#f1ede2', .35, 0, .4), 'lens': ('#c7772a', .08, .85, 1), 'metal': ('#a9adb2', .3, 1, 0), 'plastic': ('#1f2023', .5, 0, 0), 'dark': ('#0c0c0d', .9, 0, 0), 'label': ('#efece3', .5, 0, 0), 'knit': ('#33475b', .95, 0, 0), 'knitB': ('#e9e2d0', .95, 0, 0)}


class SPart(Part):
    """add(mesh, mat, keep, w=..., uv=..., flex=..., alt={ad: (v2, n2)}). w: kemik adı ('head'), (ad, yan) ya da (köşe, kemik) yoğun ağırlık dizisi. Ağ bağlama uzayındadır (kumaşı cloth.unskin ile getir)."""
    def __init__(self, name='', rig=None): super().__init__(name); self.rig = rig or B.Rig(); self.U, self.BI, self.BW, self.FX, self.A = [], [], [], [], []; self.opt = {}
    def add(self, mesh, mat, keep=0, w=None, uv=None, flex=0, alt=None):
        v, n, t = mesh; k = len(v); super().add((v, n, t), MID[mat] if isinstance(mat, str) else mat, keep)
        if isinstance(w, (str, tuple)): i = self.rig(w) if isinstance(w, str) else self.rig(*w); bi, bw = np.zeros((k, 4), np.uint8), np.zeros((k, 4), np.uint8); bi[:, 0] = i; bw[:, 0] = 255
        elif w is None: raise ValueError(f'{self.name}: ağırlık yok')
        else: bi, bw = B.top4(np.asarray(w))
        self.BI.append(bi); self.BW.append(bw); self.U.append(np.zeros((k, 2)) if uv is None else np.asarray(uv, float)); self.FX.append(np.broadcast_to(np.asarray(flex, float), (k,)).copy()); self.A.append(alt or {})
    def both(self, mesh, mat, keep=0, w=None, uv=None, flex=0, uvr=None, alt=None):
        """Sol yan parçayı ve sağdaki aynasını ekler. uvr: sağ yanın uv'si (verilmezse aynı resim, yani ters okunan yazı)."""
        self.add(mesh, mat, keep, w, uv, flex, alt); v, n, t = mesh; s = np.array([-1, 1, 1]); R = self.rig
        if isinstance(w, tuple): w = (w[0], 1)
        elif not isinstance(w, str) and w is not None: w = np.asarray(w); p = np.arange(R.n); a, b = np.arange(6, 6 + R.side), np.arange(6 + R.side, 6 + 2 * R.side); p[a], p[b] = b, a; w = w[:, p]
        self.add((np.asarray(v) * s, np.asarray(n) * s, np.asarray(t)[:, ::-1]), mat, keep, w, uv if uvr is None else uvr, flex, {k: (np.asarray(a) * s, np.asarray(b) * s) for k, (a, b) in (alt or {}).items()})
    def soft(self):
        """-> uv, kemik, ağırlık, dalga, {alt: (v2, n2)}"""
        V, N = np.vstack(self.V), np.vstack(self.N); keys = sorted({k for a in self.A for k in a}); alts = {}
        for k in keys: alts[k] = (np.vstack([a[k][0] if k in a else v for a, v in zip(self.A, self.V)]), np.vstack([a[k][1] if k in a else n for a, n in zip(self.A, self.N)]))
        return np.vstack(self.U), np.vstack(self.BI), np.vstack(self.BW), np.concatenate(self.FX), alts


def dense(bi, bw, n): W = np.zeros((len(bi), n)); r = np.repeat(np.arange(len(bi)), 4); np.add.at(W, (r, bi.ravel()), bw.ravel() / 255.0); return W
def posed(part, rig, pose='atak', L=None, alt=None, geo=('cloth', 'clothB', 'rib')):
    """Önizleme: parça verilen duruşta (view.render girdisi). L: ayrıntı düzeyi, alt: ikinci biçim adı."""
    v, n, t, m, k = part.arrays()[:5]; uv, bi, bw, fx, alts = part.soft()
    if alt and alt in alts: v, n = alts[alt]
    if L is not None: t = _simplify(v, n, uv, t[bake.kept(k, L)[t[:, 0]]], L, (lambda q: q[L] if isinstance(q, (list, tuple)) else q)(getattr(part, 'opt', {}).get('scale', 1.0))); u, inv = np.unique(t, return_inverse=True); v, n, m, bi, bw, t = v[u], n[u], m[u], bi[u], bw[u], inv.reshape(-1, 3)
    if pose: v, n = B.skin(v, dense(bi, bw, rig.n), rig.poses[pose], n)
    if geo: _, i = np.unique(np.round(v * 1e5).astype(np.int64), axis=0, return_inverse=True); i = i.reshape(-1); q = np.zeros((i.max() + 1, 3)); q[i] = v; g = B.normals(q, i[t])[i]; k = np.isin(m, [MID[a] for a in geo]) & ((g * n).sum(1) > .2); n = np.where(k[:, None], g, n)  # kumaş: harita yerine ağın kendi kırışığı
    return v, n, t, m


def _simplify(v, n, uv, t, L, scale, also=None):
    e, nw = bake.LEVELS[L]; k, q = scale if isinstance(scale, tuple) else (scale, scale); return bake.simplify(v, n, bake.orient(v, n, t), e * k, nw * q, also)  # (konum payı, normal payı) çifti de verilebilir


def calm(a, T, it, es=None):
    """Köşe gölgesini komşularına yayar: kumaş katında kara leke yerine yumuşak geçiş. es: (yer, yön); verilirse resim dikişinde ayrılmış eş köşeler tek köşe sayılır, dikişte ton basamağı kalmaz."""
    if es is not None: _, w = np.unique(np.column_stack([np.round(es[0] * 2e4), np.round(es[1] * 12)]).astype(np.int64), axis=0, return_inverse=True); w = w.reshape(-1); return calm(np.bincount(w, a) / np.bincount(w), w[T], it)[w]
    for _ in range(it): s, c = np.zeros(len(a)), np.zeros(len(a)); np.add.at(s, T.ravel(), (a[T].sum(1, keepdims=True) - a[T]).ravel()); np.add.at(c, T.ravel(), 2); a = np.where(c > 0, .4 * a + .6 * s / np.maximum(c, 1), a)
    return a


AGREE = (.1, .1, .55, .6)  # düzey başına en küçük uyum
def agree(X, N, T, lim):
    """Sadeleşen ağda yönü yüzeyinden kopan köşe, yüzeyin kendi yönünü alır (yoksa kara leke olur). lim: iki yön arasındaki çarpımın en küçük kabul edilen değeri. Resim dikişinde ayrılmış eş köşeler yüzeyi birlikte sayar: tek ince üçgende kalan eş köşe o üçgenin yönüne dönüp kara kıymık bırakmasın."""
    fn = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); F = np.zeros_like(N); [np.add.at(F, T[:, j], fn) for j in range(3)]; u = np.unique(T); w = np.unique(np.column_stack([np.round(X[u] * 2e4), np.round(N[u] * 1.6)]).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1); G = np.zeros((w.max() + 1, 3)); np.add.at(G, w, F[u]); F[u] = G[w]; l = np.linalg.norm(F, axis=1); F /= np.maximum(l, 1e-14)[:, None]; k = (B.smooth(lim, lim - .3, (F * N).sum(1)) * (l > 1e-12))[:, None]; return unit(N * (1 - k) + F * k + 1e-9)


def write(path, parts, rig, body=None, meta=None, rays=64, reach=0.14, pose='atak'):
    """SPart.opt: scale (sadeleştirme payı; tek sayı ya da düzey başına dört sayı), floor (en koyu gölge 0..1), floors (malzeme adına göre floor), calm (gölge yumuşatma turu), dikissiz (yumuşatma resim dikişini aşar), ilk (paketteki en ince düzey; daha incesi yazılmaz, oyun meta.ilk'i kullanır), alone (gövdeden gölge almaz), own (her düzey yalnız kendi ağından gölge alır), morph (oyunda duruşa göre karışan alt adları: sadeleştirme onları da gözetir), poz (sadeleştirmenin gözettiği ikinci duruş: dirsek bükülünce de yuvarlak kalır), uvw (dokunun bir biriminin metre karşılığı: sadeleştirme resmin kaymasını da hata sayar). parts: ad -> SPart. body: (v, tri) gövde (duruşta gölge düşürür). Ortam gölgesi 'pose' duruşunda hesaplanır."""
    J, Bl, total = {'mats': MATS, 'parts': {}, 'meta': meta or {}}, [], np.zeros(4, int)
    for name, p in parts.items():
        v, n, t, m, k = p.arrays()[:5]; uv, bi, bw, fx, alts = p.soft(); opt = getattr(p, 'opt', {}); sc = opt.get('scale', 1.0)
        q = np.column_stack([np.round(v * 2e5), np.round(n * 60), m, k, np.round(uv * 8192)]).astype(np.int64); _, first, inv = np.unique(q, axis=0, return_index=True, return_inverse=True); t = inv.reshape(-1)[t]; t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]; v, n, m, k, uv, bi, bw, fx = (a[first] for a in (v, n, m, k, uv, bi, bw, fx)); alts = {a: (x[first], y[first]) for a, (x, y) in alts.items()}
        vp, np_ = B.skin(v, dense(bi, bw, rig.n), rig.poses[pose], n); occ = bake.Occluder([(vp, np_, t, m, k)] + ([(body[0], None, body[1])] if body is not None and not opt.get('alone') else [])); lo = v.min(0); s = float((v.max(0) - lo).max()) / 65535 or 1e-9; head = {'o': lo.round(7).tolist(), 's': s, 'x': 1, 'alt': list(alts), 'l': []}; info = []
        floor = np.array([opt.get('floors', {}).get(a, opt.get('floor', 0.0)) for a in MATS])
        for L in range(4):
            if L < opt.get('ilk', 0): head['l'].append(None); info.append(0); continue
            r = _simplify(v, n, uv, t[bake.kept(k, L)[t[:, 0]]], L, sc[L] if isinstance(sc, (list, tuple)) else sc, np.hstack([alts[a][0] - v for a in opt['morph']]) if opt.get('morph') else B.skin(v, dense(bi, bw, rig.n), rig.poses[opt['poz']]) if opt.get('poz') else uv * opt['uvw'] if opt.get('uvw') else None)
            if len(r) == 0: head['l'].append(None); info.append(0); continue
            occ = bake.Occluder([(vp, np_, r)]) if opt.get('own') else occ; u, iv = np.unique(r, return_inverse=True); r = iv.reshape(-1, 3); ao = np.clip(calm(occ.ao(vp[u], np_[u], rays, reach), r, opt.get('calm', 0), (v[u], n[u]) if opt.get('dikissiz') else None), floor[m[u]], 1); raw = np.zeros((len(u), 24), np.uint8); raw[:, :6] = np.round((v[u] - lo) / s).clip(0, 65535).astype('<u2').view(np.uint8).reshape(-1, 6); raw[:, 6] = m[u]; raw[:, 7] = np.round(ao * 255); nr = agree(v[u], unit(n[u]), r, AGREE[L]); raw[:, 8:12] = bake.oct_encode(nr).astype('<i2').view(np.uint8).reshape(-1, 4)
            raw[:, 12:16] = np.round(np.clip(uv[u], 0, 1) * 65535).astype('<u2').view(np.uint8).reshape(-1, 4); raw[:, 16:20] = bi[u]; raw[:, 20:23] = bw[u, :3]; raw[:, 23] = np.round(np.clip(fx[u], 0, 1) * 255)
            idx = r.astype(np.uint32).reshape(-1).copy(); out = np.zeros_like(idx); mo.optimize_vertex_cache(out, idx, vertex_count=len(u)); order = np.zeros(len(u), np.int64) - 1; seq = out[np.sort(np.unique(out, return_index=True)[1])]; order[seq] = np.arange(len(seq)); out = order[out].astype(np.uint32); raw = np.ascontiguousarray(raw[seq]); nv = len(seq); eb, ei = mo.encode_vertex_buffer(raw, nv, 24), mo.encode_index_buffer(out, len(out), nv); rec = [nv, len(eb), len(out), len(ei)]; Bl += [eb, ei]
            for a, (x, y) in alts.items(): d = np.zeros((nv, 8), np.uint8); d[:, :6] = np.round((x[u][seq] - v[u][seq]) / 2e-5).clip(-32767, 32767).astype('<i2').view(np.uint8).reshape(-1, 6); d[:, 6:8] = np.round(bake.oct_encode(agree(x[u], unit(y[u]), r, AGREE[L])[seq]) / 32767 * 127).astype(np.int8).view(np.uint8); ea = mo.encode_vertex_buffer(np.ascontiguousarray(d), nv, 8); Bl.append(ea); rec.append(len(ea))
            head['l'].append(rec); info.append(len(out) // 3)
        J['parts'][name] = head; total += info; print(f'  {name:22s} {len(t):7d} -> ' + ' '.join(f'{i:6d}' for i in info) + f'   {sum(sum(r[1:2] + r[3:]) for r in head["l"] if r) / 1024:.0f} KB')
    js = json.dumps(J, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); data = b'JFM1' + struct.pack('<I', len(js)) + js + b''.join(Bl); data = pak.save(path, data); print(f'{path}: {len(data) / 1024:.0f} KB, üçgen {total.tolist()}'); return data
