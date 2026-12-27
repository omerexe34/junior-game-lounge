"""Eldivenler: elin kendi yüzeyi dışarı alınıp düzleştirilir (parmak ağırlıkları gövdenin): `el` ince, `kalin` astarlı. Her yapı bunun üstüne kendi parçasını koyar: manşet, bant, mafsal koruması, parmak plakası, yastık.
warden: bantlı, mafsalda dört küçük plaka · ince: bileksiz yarış eldiveni · file: delikli sırt, cırtlı kısa bilek · zirh: tek parça mafsal kalkanı, parmak plakaları, avuç kenarında kızak · dolgu: kapitone sırt, avuçta jel yastık · kis: bileği örten kışlık · retro: seksenlerin lastik kanatlı motokros eldiveni.
Kare (0..1): sol yarı sol el, sağ yarı sağ el (u ekseninde ayna). META: avuç sınırı, el sırtı çatkısı, eklem noktaları (sol el uv'si). JS: src/models/gear/eldiven.js."""
import numpy as np
from jf import body as B, mesh as M, sdf as S
from jf.soft import SPart
import gear.govde as G

sm = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))


def frame(R, s):
    k = np.array([R.pos(f'f{i}a', s) for i in range(4)]); w = R.pos('hand', s); f = M.unit(k.mean(0) - w); d = k[0] - k[3]; d = M.unit(d - f * (d @ f)); return f, d, np.cross(d, f) * (1 if s == 0 else -1)  # ileri, başparmak yanı, el sırtı
def raw(H, s):
    R = H.rig; reg = H.region[H.F].max(1); c = H.V[H.F].mean(1); uv = H.UV[H.FT]; a, b = R.pos('fore', s), R.pos('hand', s); L = np.linalg.norm(b - a); t = (c - a) @ (b - a) / L; m = (reg == 6) & (c[:, 0] * (1 - 2 * s) > 0) & (uv[..., 1] < .212).all(1) & (t > L - .012); V, N, F, W, U = G.take(H, m, 'el'); lo, hi = U.min(0), U.max(0); q = (U - lo) / (hi - lo); return V, N, F, W, np.stack([.010 + q[:, 0] * .480 + (.5 if s else 0), .02 + q[:, 1] * .96], 1)
def welded(V): _, i = np.unique(np.round(V * 1e5).astype(np.int64), axis=0, return_inverse=True); return i.reshape(-1)
def smooth(V, F, it, lam=.5):
    """Dikişte ayrılmış köşeleri birlikte yürüten Laplace düzleştirme."""
    g = welded(V); n = g.max() + 1; T = B.tri(F); e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); e = np.unique(np.sort(g[e], 1), axis=0); P = np.zeros((n, 3)); P[g] = V; bd = np.zeros(n, bool)
    q = np.sort(np.concatenate([g[T[:, [0, 1]]], g[T[:, [1, 2]]], g[T[:, [2, 0]]]]), 1); u, c = np.unique(q, axis=0, return_counts=True); bd[u[c == 1].ravel()] = True
    for _ in range(it): s, k = np.zeros_like(P), np.zeros(n); np.add.at(s, e[:, 0], P[e[:, 1]]); np.add.at(s, e[:, 1], P[e[:, 0]]); np.add.at(k, e.ravel(), 1); Q = P + lam * (s / np.maximum(k, 1)[:, None] - P); P = np.where(bd[:, None], P, Q)
    return P[g]
def near_w(H, v, k=4):
    from scipy.spatial import cKDTree
    m = H.region < 250; d, i = cKDTree(H.V[m]).query(v, k=k); w = 1 / np.maximum(d, 1e-4); w /= w.sum(1, keepdims=True); return np.einsum('ij,ijk->ik', w, H.W[m][i])


class El:
    """Bir elin çatkısı: kabuk ağı, bileğin çevresindeki halkalar ve yüzeye serilen parçalar. Ölçüler metre; el sırtı düzlemi: x başparmak yanı, y parmak uçları, başlangıç avucun ortası (META sirt ile aynı)."""
    def __init__(self, H, s, kat=.0016, tur=5, kabar=.0024):
        from trimesh import Trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
        self.H, self.R, self.s = H, H.rig, s; R = H.rig; V0, N0, F, W, U = raw(H, s); V1 = smooth(V0, F, tur); D = V1 + N0 * kabar - V0; h = np.maximum((D * N0).sum(1), kat); V = V0 + (D - (D * N0).sum(1)[:, None] * N0) * .4 + N0 * h[:, None]
        V, N, F2, W2, U2 = G.finer(V, B.normals(V, B.tri(F)), F, W, U); g = welded(V); Ng = np.zeros((g.max() + 1, 3)); T = B.tri(F2); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); [np.add.at(Ng, g[T[:, i]], fn) for i in range(3)]; self.V, self.N, self.T, self.W, self.U = V, M.unit(Ng)[g], T, W2, U2
        self.a, self.b = R.pos('fore', s), R.pos('hand', s); self.L = np.linalg.norm(self.b - self.a); self.ax = (self.b - self.a) / self.L; self.f, self.d, self.up = frame(R, s); self.e1 = M.unit(self.up - self.ax * (self.up @ self.ax)); self.e2 = np.cross(self.ax, self.e1)
        reg = H.region[H.F].max(1); self.kol = RI(Trimesh(H.V, B.tri(H.F[(reg < 250) & (H.V[H.F].mean(1)[:, 0] * (1 - 2 * s) > .3)]), process=False), scale_to_box=False); self.yuz = RI(Trimesh(V, T, process=False), scale_to_box=False); from scipy.spatial import cKDTree; self.agac = cKDTree(V)
        kn = np.mean([R.pos(f'f{i}a', s) for i in range(4)], 0); self.o = self.b * .42 + kn * .58; self.sirt = (self.o, self.d, self.f, self.up); self.avuc = (self.o, self.d, self.f, -self.up); self.K = np.array([[(R.pos(f'f{i}a', s) - self.o) @ self.d, (R.pos(f'f{i}a', s) - self.o) @ self.f] for i in range(4)])
    def kabuk(self, p): p.add((self.V, self.N, self.T), 'leather', w=self.W, uv=self.U)
    def resim(self, v): d, i = self.agac.query(v, k=3); w = 1 / np.maximum(d, 1e-5); w /= w.sum(1, keepdims=True); return np.einsum('ij,ijk->ik', w, self.U[i])
    def agirlik(self, v): from scipy.spatial import cKDTree; d, i = self.agac.query(v, k=5); w = 1 / np.maximum(d, 4e-4); w /= w.sum(1, keepdims=True); return np.einsum('ij,ijk->ik', w, self.W[i])
    # bilek
    def halka(self, t, out, n=24, arc=slice(None)):
        th = np.arange(n) / n * 2 * np.pi; q = (np.cos(th)[:, None] * self.e1 + np.sin(th)[:, None] * self.e2)[arc]; c = self.a + self.ax * (self.L - t); loc, ir, _ = self.kol.intersects_location(c + q * .09, -q, multiple_hits=False); r = np.full(len(q), .027); r[ir] = np.linalg.norm(loc - c, axis=1); r = np.clip(r, .015, .045); r = (r * 2 + np.roll(r, 1) + np.roll(r, -1)) / 4 if isinstance(arc, slice) else r; return c + q * (r + out)[:, None]
    def boru(self, p, ts, outs, mat, keep=0, n=24, arc=slice(None), closed=True, uv=None):
        """ts: bilekten dirseğe uzaklıklar, outs: kolun üstündeki yükseklik (sayı ya da açıya göre dizi)."""
        Gd = np.array([self.halka(t, o, n, arc) for t, o in zip(ts, outs)]); m, k = Gd.shape[:2]; I2 = np.arange(m * k).reshape(m, k); J = np.roll(I2, -1, 1) if closed else I2[:, 1:]; A = I2 if closed else I2[:, :-1]; T = np.concatenate([np.stack([A[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([A[:-1], J[1:], A[1:]], -1).reshape(-1, 3)]); v = Gd.reshape(-1, 3); q = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); o = v[T].mean(1) - self.a; o = o - (o @ self.ax)[:, None] * self.ax; bad = (q * o).sum(1) < -1e-12; T[bad] = T[bad][:, ::-1]
        p.add((v, B.normals(v, T), T), mat, keep, w=near_w(self.H, v), uv=np.zeros((len(v), 2)) + [.25 + .5 * self.s, .5] if uv is None else uv(m, k))
    orgu = staticmethod(lambda m, k: np.stack([np.tile(np.arange(k) * .008, m), np.repeat(np.arange(m) * .009, k)], 1))
    def bant(self, p, t0, t1, mat='strap', yay=7, h=.0046, n=24, kay=0, keep=0): self.boru(p, [t0, t0 + .0005, t0 + .002, t1 - .002, t1 - .0005, t1], [h - .0026, h - .0006, h, h, h - .0006, h - .0026], mat, keep, n, np.arange(kay - yay, kay + yay + 1) % n, False)
    # yüzeye serilen parça
    def parmak(self, i, a='a', b='b'):
        """Parmağın bir boğumunun çatkısı: başlangıç boğumun ortası, x yana, y parmak ucuna. -> (çatkı, boğumun boyu). i 4: başparmak."""
        n = f'f{i}' if i < 4 else 't'; k0, k1 = self.R.pos(n + a, self.s), self.R.pos(n + b, self.s); fd = M.unit(k1 - k0); up = self.up if i < 4 else M.unit(self.up * .55 + self.d * .85); u = M.unit(up - fd * (up @ fd)); return ((k0 + k1) / 2, np.cross(fd, u) * (1 if np.cross(fd, u) @ self.d > 0 else -1), fd, u), np.linalg.norm(k1 - k0)
    def ser(self, p, sekil, h, mat, cat=None, keep=0, bev=.0014, ara=.0017, w=None, dip=.0008, uv=None):
        """Çokgeni çatkının düzlemine çizer, elin yüzeyine serer, h kadar kabartır (sayı ya da (x, y) -> yükseklik), kenarını yuvarlatır. w: sert parçanın kemiği; yoksa elin derisiyle bükülür. uv 'el': parça elin resmini taşır (etiket)."""
        from scipy.spatial import Delaunay; import shapely; o, X, Y, U = self.sirt if cat is None else cat; bev = min(bev, .9 * (h if np.isscalar(h) else 1))
        for P in getattr(sekil, 'geoms', [sekil]):
            def dizi(d): Q = P.buffer(-d, quad_segs=6) if d else P; return [np.array([r.interpolate(t, normalized=True).coords[0] for t in np.arange(k) / k]) for q in getattr(Q, 'geoms', [Q]) if not q.is_empty for r in [q.exterior] for k in [max(8, int(np.ceil(r.length / ara)))]]
            L0, L1, L2 = np.vstack(dizi(0)), dizi(bev * .3), dizi(bev); nb = len(L0); x0, y0, x1, y1 = P.bounds; g = np.stack(np.meshgrid(np.arange(x0, x1, ara * 1.2), np.arange(y0, y1, ara * 1.2)), -1).reshape(-1, 2); g = g[shapely.contains_xy(P.buffer(-bev - ara * .6), g[:, 0], g[:, 1])] if len(g) else g; XY = np.vstack([L0, *L1, *L2, g]); T = Delaunay(XY).simplices; c = XY[T].mean(1); A = XY[T]; e1, e2 = A[:, 1] - A[:, 0], A[:, 2] - A[:, 0]; ar = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]); T = T[shapely.contains_xy(P.buffer(1e-6), c[:, 0], c[:, 1]) & (ar > 1e-10)]
            e = shapely.distance(P.exterior, shapely.points(XY)); q = np.clip(e / bev, 0, 1); hh = (np.full(len(XY), h) if np.isscalar(h) else h(XY[:, 0], XY[:, 1])); z = hh - bev * (1 - np.sqrt(np.clip(1 - (1 - q) ** 2, 0, 1))) * .85; z[:nb] = hh[:nb] - bev * .85
            q0 = o + XY[:, :1] * X + XY[:, 1:] * Y; loc, ir, _ = self.yuz.intersects_location(q0 + U * .05, np.tile(-U, (len(q0), 1)), multiple_hits=False); base = np.full(len(q0), np.nan); base[ir] = (loc - q0[ir]) @ U; bad = np.isnan(base); from scipy.spatial import cKDTree
            if bad.all(): continue
            if bad.any(): base[bad] = base[~bad][cKDTree(XY[~bad]).query(XY[bad])[1]]
            for _ in range(2): base = smooth_n(base, T)
            v = q0 + U * (base + z)[:, None]; v2 = q0[:nb] + U * (base[:nb] - dip)[:, None]; n = len(v); r = np.arange(nb); r2 = np.roll(r, -1); K = np.vstack([np.stack([r, n + r, n + r2], 1), np.stack([r, n + r2, r2], 1)]); fn = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); T[fn @ U < 0] = T[fn @ U < 0][:, ::-1]
            VV = np.vstack([v, v2]); m = np.cross(VV[K[:, 1]] - VV[K[:, 0]], VV[K[:, 2]] - VV[K[:, 0]]); out = VV[K].mean(1) - v.mean(0); K[(m * out).sum(1) < 0] = K[(m * out).sum(1) < 0][:, ::-1]; TT = np.vstack([T, K]); W = self.agirlik(np.vstack([v - U * z[:, None], v2]))
            if w is not None: b = np.zeros(self.R.n); [b.__setitem__(self.R(k, self.s), a) for k, a in w.items()]; W = np.tile(b, (len(VV), 1))
            p.add((VV, B.normals(VV, TT), TT), mat, keep, w=W, uv=np.zeros((len(VV), 2)) + [.25 + .5 * self.s, .5] if uv is None else self.resim(np.vstack([v - U * z[:, None], v2])))


def smooth_n(x, T):
    s, c = np.zeros(len(x)), np.zeros(len(x)); np.add.at(s, T.ravel(), (x[T].sum(1, keepdims=True) - x[T]).ravel()); np.add.at(c, T.ravel(), 2); return np.where(c > 0, .5 * x + .5 * s / np.maximum(c, 1), x)
def kose(*p): import shapely; return shapely.Polygon(p)
def kapsul(a, b, r, r1=None): import shapely; from shapely.geometry import Point as P; return shapely.unary_union([P(a).buffer(r, quad_segs=6), P(b).buffer(r if r1 is None else r1, quad_segs=6)]).convex_hull
def yuvar(g, r): return g.buffer(-r, quad_segs=5).buffer(r, quad_segs=5)
def kutu(cx, cy, w, h, r=.002): import shapely; return yuvar(shapely.box(cx - w, cy - h, cx + w, cy + h), min(r, w * .95, h * .95))
def parca(ad, **o): p = SPart(ad, o.pop('R')); p.opt = {'scale': [1.5, 1.6, 1.4, 1.4], 'floor': .22, 'calm': 1, 'alone': True, **o}; return p


def el(H):
    p = parca('el', R=H.rig); [El(H, s).kabuk(p) for s in (0, 1)]; return p
def kalin(H):
    p = parca('kalin', R=H.rig); [El(H, s, .0038, 9, .0046).kabuk(p) for s in (0, 1)]; return p


def warden(H):
    R = H.rig; p = parca('warden', R=R)
    for s in (0, 1):
        E = El(H, s); f, d, up = E.f, E.d, E.up; E.boru(p, [-.013, -.0125, -.004, .010, .024, .040, .054, .0565, .0570], [.0016, .0042, .0044, .0036, .0028, .0026, .0027, .0022, .0004], 'canvas', uv=E.orgu); E.bant(p, .0195, .0445)
        for i in range(4):
            (c, X, Y, u), L = E.parmak(i); y0 = -L / 2 - .002; q = (c, X, Y, u); w = .0095 - .0008 * i
            E.ser(p, yuvar(kose((-w, y0 - .0068), (w, y0 - .0068), (w * .92, y0 + .0062), (-w * .92, y0 + .0062)), .0022), .0036, 'plate', q, bev=.0022, w={'hand': .5, f'f{i}a': .5})
            for k, r in ((.0, .0050), (.19, .0045)): E.ser(p, kutu(0, L * k, r, .0021, .0012), .0014, 'plateB', q, 1, bev=.001, w={f'f{i}a': 1})
    return p


def ince(H):
    """Yarış: kısa lastikli bilek, avuç yanında çekme dili; el sırtı bomboştur."""
    p = parca('ince', R=H.rig)
    for s in (0, 1):
        E = El(H, s); E.boru(p, [-.0135, -.013, -.006, .002, .010, .0165, .0190, .0194], [.0008, .0030, .0031, .0027, .0025, .0027, .0021, .0004], 'canvas', uv=E.orgu)
        E.boru(p, [.0140, .0145, .0290, .0325, .0330], [.0022, .0036, .0044, .0040, .0024], 'strap', 1, 24, (np.arange(-2, 3) + 12) % 24, False)  # çekme dili: bileğin içinde
    return p


def file(H):
    """Patika: delikli sırt, cırtlı bant el sırtında, mafsalda ince silikon şeritler."""
    p = parca('file', R=H.rig)
    for s in (0, 1):
        E = El(H, s); E.boru(p, [-.013, -.0125, -.004, .008, .020, .030, .0325, .0330], [.0014, .0036, .0037, .0031, .0028, .0028, .0022, .0004], 'canvas', uv=E.orgu); E.bant(p, .0045, .0255, yay=6, h=.0050, kay=1)
        K = E.K
        for i in range(4):
            x, y = K[i]; w = .0078 - .0007 * i
            for j, h in ((0, .0032), (1, .0028), (2, .0022)): yy = y - .001 - j * .0070; ww = w * (1.08 - .16 * j); E.ser(p, yuvar(kose((x - ww, yy - .0040), (x, yy - .0010), (x + ww, yy - .0040), (x + ww, yy - .0004), (x, yy + .0032), (x - ww, yy - .0004)), .0008), h, 'plate', bev=.0010, ara=.0014, keep=0 if j < 2 else 1)
            q, L = E.parmak(i)
            for k, r in ((.02, .0052), (.22, .0046)): E.ser(p, yuvar(kose((-r, L * k - .0024), (0, L * k + .0002), (r, L * k - .0024), (r, L * k), (0, L * k + .0026), (-r, L * k)), .0004), .0013, 'plateB', q, 1, bev=.0008, ara=.0014, w={f'f{i}a': 1})
    return p


def zirh(H):
    """İniş: dört mafsalı örten tek parça kalkan, parmakların iki boğumunda plaka, avucun dış kenarında kızak, uzun bilek ve uçlu bant."""
    import shapely; p = parca('zirh', R=H.rig)
    for s in (0, 1):
        E = El(H, s); E.boru(p, [-.013, -.0125, -.004, .010, .024, .040, .058, .0670, .0675], [.0018, .0046, .0048, .0040, .0032, .0031, .0034, .0028, .0004], 'canvas', uv=E.orgu); E.bant(p, .0190, .0475, h=.0054); E.bant(p, .0225, .0440, 'plateB', yay=3, h=.0070, kay=-3, keep=0)
        K = E.K; pads = [yuvar(kose((x - .0098 + .0005 * i, y - .0125), (x + .0098 - .0005 * i, y - .0125), (x + .0088 - .0006 * i, y + .0052), (x + .0040, y + .0088), (x - .0040, y + .0088), (x - .0088 + .0006 * i, y + .0052)), .0024) for i, (x, y) in enumerate(K)]
        taban = shapely.unary_union([shapely.unary_union(pads).buffer(.0014, quad_segs=5), *[kapsul(K[i] - [0, .0045], K[i + 1] - [0, .0045], .0075) for i in range(3)]]); taban = taban.buffer(.0015, quad_segs=5).buffer(-.0015, quad_segs=5); E.ser(p, taban, .0024, 'plateB', bev=.0016, w={'hand': .62, 'f1a': .19, 'f2a': .19})
        for i, P in enumerate(pads):
            x, y = K[i]; kub = lambda X, Y, x=x, y=y: .0066 - 34 * (X - x) ** 2 - 12 * (Y - y + .001) ** 2
            slot = kutu(x, y - .0065, .0044, .0011, .001); E.ser(p, P, kub, 'plate', bev=.0022, w={'hand': .62, 'f1a': .19, 'f2a': .19}); E.ser(p, slot, lambda X, Y, x=x, y=y: .0071 - 34 * (X - x) ** 2 - 12 * (Y - y + .001) ** 2, 'plateB', bev=.0006, ara=.0014, keep=1, w={'hand': .62, 'f1a': .19, 'f2a': .19})
            q, L = E.parmak(i); r = .0070 - .0005 * i
            for y0, y1, k in ((-.10, .16, 1), (.22, .42, .9)): E.ser(p, yuvar(kose((-r * k, L * y0), (r * k, L * y0), (r * k * .84, L * y1), (0, L * y1 + .0016), (-r * k * .84, L * y1)), .0014), lambda X, Y: .0034 - 30 * X ** 2, 'plate', q, bev=.0014, w={f'f{i}a': 1})
            q, L = E.parmak(i, 'b', 'c'); E.ser(p, yuvar(kose((-r * .78, -L * .20), (r * .78, -L * .20), (r * .62, L * .22), (-r * .62, L * .22)), .0014), lambda X, Y: .0028 - 30 * X ** 2, 'plateB', q, 0, bev=.0012, w={f'f{i}b': 1})
        q, L = E.parmak(4, 'b', 'c'); E.ser(p, yuvar(kose((-.0062, -L * .30), (.0062, -L * .30), (.0050, L * .28), (-.0050, L * .28)), .0016), lambda X, Y: .0032 - 30 * X ** 2, 'plate', q, bev=.0014, w={'tb': 1})
        yan = (E.o - E.d * .030 - E.f * .012, E.f, E.up, -E.d); E.ser(p, yuvar(kose((-.026, -.0070), (.018, -.0080), (.023, -.001), (.016, .0065), (-.022, .0055)), .003), .0030, 'plate', yan, bev=.002)
    return p


def dolgu(H):
    """Uzun yol: sırtında enine kapitone yastıklar, mafsalda köpük rulo, avuçta üç jel yastık, cırtlı bilek."""
    p = parca('dolgu', R=H.rig, scale=[1.6, 1.8, 1.5, 1.4])
    for s in (0, 1):
        E = El(H, s); E.boru(p, [-.013, -.0125, -.004, .010, .022, .034, .0385, .0390], [.0016, .0044, .0048, .0044, .0036, .0036, .0028, .0004], 'canvas', uv=E.orgu); E.bant(p, .0060, .0300, yay=7, h=.0056, kay=1)
        K = E.K; a, b = K[3], K[0]; E.ser(p, kapsul(a - [.0055, .0010], b + [.0060, -.0010], .0064), .0046, 'pad', bev=.0044)
        for j, (h, dx) in enumerate(((.0042, .0), (.0038, .001), (.0034, .002), (.0030, .003))): E.ser(p, kapsul(a + [-.004 + dx, -.0135 - .0112 * j], b + [.0045 - dx * 1.6, -.0160 - .0108 * j], .0047), h, 'pad', bev=.0036, keep=0 if j < 3 else 3)
        for i in range(4):
            q, L = E.parmak(i); r = .0056 - .0005 * i
            for k in (-.02, .17, .36): E.ser(p, kapsul((-r * .55, L * k), (r * .55, L * k), .0031), .0026, 'pad', q, 0 if k < .3 else 1, bev=.0024, w={f'f{i}a': 1})
        E.ser(p, yuvar(kose((-.033, -.004), (-.030, -.034), (-.016, -.037), (-.010, -.022), (-.014, -.001), (-.022, .006)), .005), .0036, 'leatherB', E.avuc, bev=.0032); E.ser(p, kapsul((.012, -.026), (.019, -.012), .0074), .0032, 'leatherB', E.avuc, bev=.0030); E.ser(p, kapsul(K[3] - [.001, .0085], K[0] - [.002, .0100], .0050), .0028, 'leatherB', E.avuc, bev=.0026)
    return p


def kis(H):
    """Kışlık: bileği ve formanın kolunu örten geniş manşet, üç şişme boğum, sırtta kabartma etiket, manşetin ağzında lastik ve çekme dili. Altında `kalin` vardır."""
    p = parca('kis', R=H.rig)
    for s in (0, 1):
        E = El(H, s, .0038, 9, .0046); ts, outs = [-.0185, -.0180], [.0020, .0066]
        for t0, t1, h in ((-.0172, .0040, .0084), (.0055, .0110, .0046), (.0125, .0400, .0082), (.0415, .0690, .0098)): q = np.linspace(0, 1, 6); ts += list(t0 + (t1 - t0) * q); outs += list(h - .0024 * (2 * q - 1) ** 4)
        ts += [.0705, .0720, .0745, .0770, .0775]; outs += [.0072, .0074, .0076, .0070, .0040]; E.boru(p, ts, outs, 'cloth', n=28); E.bant(p, .0050, .0118, 'strap', yay=8, h=.0062, n=28, kay=1); E.bant(p, .0050, .0118, 'plate', yay=1, h=.0076, n=28, kay=-4, keep=1)
        E.boru(p, [.0680, .0685, .0860, .0885, .0890], [.0072, .0088, .0092, .0086, .0060], 'strap', 1, 28, (np.arange(-2, 3) + 13) % 28, False)
        K = E.K; E.ser(p, kutu(K[1:3, 0].mean(), K[1:3, 1].mean() - .030, .0150, .0085, .003), .0014, 'plateB', bev=.0010, uv='el')
        for i in range(4):
            q, L = E.parmak(i); r = .0066 - .0005 * i
            for k in (-.03, .22): E.ser(p, kutu(0, L * k, r, L * .105, .0024), .0024, 'pad', q, bev=.0022, w={f'f{i}a': 1})
    return p


def retro(H):
    """Seksenler: el sırtında boydan boya dört lastik kanat, her parmakta üç kalın çubuk, kısa lastikli bilek ve kalın lastik etiket."""
    p = parca('retro', R=H.rig)
    for s in (0, 1):
        E = El(H, s); E.boru(p, [-.013, -.0125, -.004, .006, .016, .026, .0360, .0385, .0390], [.0014, .0040, .0046, .0044, .0038, .0040, .0044, .0034, .0004], 'canvas', uv=E.orgu); E.bant(p, .0060, .0300, 'rubber', yay=5, h=.0064, kay=0)
        K = E.K
        for i, (x, y) in enumerate(K):
            m = K[:, 0].mean(); x1 = m + (x - m) * .80; P = yuvar(kose((x - .0066, y + .0045), (x + .0066, y + .0045), (x1 + .0040, y - .0370), (x1 - .0040, y - .0370)), .002)
            for y0, y1 in ((-.0060, .0050), (-.0180, -.0076), (-.0290, -.0196), (-.0380, -.0306)):
                import shapely; q = yuvar(P.intersection(shapely.box(-1, y + y0, 1, y + y1)), .0012); E.ser(p, q, lambda X, Y, y=y: .0044 + .05 * np.clip(Y - y + .02, -.02, .03), 'rubber', bev=.0014, keep=0 if y0 > -.03 else 3)
            q, L = E.parmak(i); r = .0060 - .0005 * i
            for k in (-.04, .15, .34): E.ser(p, kutu(0, L * k, r, .0033, .0012), .0036, 'rubber', q, bev=.0012, w={f'f{i}a': 1})
            q, L = E.parmak(i, 'b', 'c'); E.ser(p, kutu(0, 0, r * .82, .0030, .0012), .0030, 'rubber', q, 1, bev=.0010, w={f'f{i}b': 1})
    return p


def META(P):
    H = B.Human(); R = H.rig; V, N, F, W, U = raw(H, 0); f, d, up = frame(R, 0); T = B.tri(F); from skimage.measure import find_contours; import shapely; from PIL import Image, ImageDraw
    h = N @ up; n = 160; im = Image.new('F', (n, 2 * n), -9.0); D = ImageDraw.Draw(im); [D.polygon([(float(U[i, 0] * 2 * (n - 1)), float(U[i, 1] * (2 * n - 1))) for i in t], fill=float(h[t].mean())) for t in T]; g = np.array(im).T.astype(float); g[g < -5] = np.nan; from scipy.ndimage import distance_transform_edt as E, gaussian_filter as GF; k = np.isnan(g); i = E(k, return_distances=False, return_indices=True); g = GF(g[tuple(i)], 1.6); g[E(k) > 5] = 1; g = np.pad(g, 1, constant_values=1)
    av = [[[round(float((x - 1) / (n - 1) * .5), 4), round(float((y - 1) / (2 * n - 1)), 4)] for x, y in shapely.LineString(c).simplify(.55).coords] for c in find_contours(g, -.12) if len(c) > 60]; back = h > .55
    def at(q, lim=.55): m = h > lim; e = np.linalg.norm(V - q, axis=1) + (~m) * 9; return U[e.argmin()]
    K = [[at(R.pos(f'f{i}{c}', 0) + up * .010).round(4).tolist() for c in 'abc'] for i in range(4)]; kn = np.mean([R.pos(f'f{i}a', 0) for i in range(4)], 0); o = R.pos('hand', 0) * .42 + kn * .58; m = back & (np.linalg.norm(V - o, axis=1) < .034); X = np.c_[(V[m] - o) @ d, (V[m] - o) @ f, np.ones(m.sum())]; A = np.linalg.lstsq(X, U[m], rcond=None)[0]; return {'avuc': av, 'sirt': {'o': A[2].round(4).tolist(), 'x': A[0].round(3).tolist(), 'y': A[1].round(3).tolist()}, 'eklem': K}
PARTS = {'el': el, 'kalin': kalin, 'warden': warden, 'ince': ince, 'file': file, 'zirh': zirh, 'dolgu': dolgu, 'kis': kis, 'retro': retro}
VIEWS = {'sirt': ((.28, .34, .10), (.64, 1.03, .05), 22, ('hand', 0)), 'avuc': ((-.30, -.10, .30), (.64, 1.03, .05), 24, ('hand', 0)), 'yan': ((.10, .16, .42), (.62, 1.05, .05), 26, ('hand', 0))}
SKIN = True
LOOK = {'leather': ('#d9532c', .8, 0, 0), 'canvas': ('#1c1e21', .9, 0, 0), 'cloth': ('#3a4048', .9, 0, 0), 'strap': ('#1c1e21', .8, 0, 0), 'plate': ('#17181a', .45, 0, .2), 'plateB': ('#8d98a6', .5, 0, 0), 'pad': ('#e9e2d0', .8, 0, 0), 'leatherB': ('#8d98a6', .6, 0, 0), 'rubber': ('#e6d21c', .6, 0, 0)}
