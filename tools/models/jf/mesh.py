"""Parça ağları: torna, pahlı levha, süpürme, kaynak dikişi, cıvata. Bir `Part` köşe başına malzeme taşır."""
import numpy as np
from . import sdf as S

# Oyundaki malzeme sırası (src/models/kit.js ile aynı olmalı; dosyaya adlarıyla yazılır)
MATS = ['paint', 'paintB', 'weld', 'lowers', 'crown', 'stanchion', 'ano', 'anoC', 'alloy', 'steel', 'rotor', 'rubber', 'tread', 'wall', 'rim', 'spoke', 'nipple', 'plastic',
        'saddle', 'spring', 'shock', 'shockC', 'chain', 'cassette', 'ring', 'crank', 'pedal', 'lever', 'brake', 'brakeC', 'grip', 'hose', 'post', 'carbon', 'link', 'stem', 'bar', 'dark', 'label', 'pad']
MID = {m: i for i, m in enumerate(MATS)}


def unit(v): v = np.asarray(v, float); return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


class Part:
    def __init__(self, name=''):
        self.name, self.V, self.N, self.T, self.M, self.K, self.nv = name, [], [], [], [], [], 0

    def add(self, mesh, mat, keep=0):
        """mesh: (v, n, tri). keep: 1 ise uzak düzeylerde ilk atılacak küçük parça, 2 yalnız vitrinde."""
        v, n, t = mesh; v = np.asarray(v, float); m = MID[mat] if isinstance(mat, str) else mat
        self.V.append(v); self.N.append(unit(n)); self.T.append(np.asarray(t, np.int64) + self.nv); self.M.append(np.full(len(v), m, np.uint8) if np.isscalar(m) else np.asarray(m, np.uint8)); self.K.append(np.full(len(v), keep, np.uint8)); self.nv += len(v); return self

    def both(self, mesh, mat, keep=0):
        """Parçayı ve x=0'daki aynasını ekler."""
        self.add(mesh, mat, keep); return self.add(mirror(mesh), mat, keep)

    def arrays(self):
        if not self.V: return np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3), int), np.zeros(0, np.uint8), np.zeros(0, np.uint8)
        return np.vstack(self.V), np.vstack(self.N), np.vstack(self.T), np.concatenate(self.M), np.concatenate(self.K)

    def merge(self, o, R=None, t=None):
        v, n, tr, m, k = o.arrays(); R = np.eye(3) if R is None else np.asarray(R); v = v @ R.T + (0 if t is None else np.asarray(t)); n = n @ R.T
        if np.linalg.det(R) < 0: tr = tr[:, ::-1]
        self.V.append(v); self.N.append(n); self.T.append(tr + self.nv); self.M.append(m); self.K.append(k); self.nv += len(v); return self

    @property
    def tris(self): return sum(len(t) for t in self.T)


def mirror(m): v, n, t = m; s = np.array([-1, 1, 1]); return np.asarray(v) * s, np.asarray(n) * s, np.asarray(t)[:, ::-1]
def move(m, d): return np.asarray(m[0]) + np.asarray(d, float), m[1], m[2]
def rot(m, R, d=(0, 0, 0)):
    """R: 3x3 (sütunlar yeni eksenler)."""
    R = np.asarray(R, float); t = np.asarray(m[2]); return np.asarray(m[0]) @ R.T + np.asarray(d, float), np.asarray(m[1]) @ R.T, t if np.linalg.det(R) > 0 else t[:, ::-1]
def join(*ms):
    V, N, T, k = [], [], [], 0
    for v, n, t in ms: V.append(v); N.append(n); T.append(np.asarray(t) + k); k += len(v)
    return np.vstack(V), np.vstack(N), np.vstack(T)


def solid(f, h=0.0015, half=False, smooth=2):
    """SDF katısını ağa çevirir."""
    return S.to_mesh(f, h, half, smooth)


def _crease(P, closed, deg):
    """Profil noktalarının (r, h) dış normalleri; keskin köşede nokta ikiye ayrılır. -> noktalar, normaller, kenar çiftleri"""
    P = np.asarray(P, float); n = len(P); E = [(i, (i + 1) % n) for i in range(n if closed else n - 1)]; en = {}
    for i, j in E: d = P[j] - P[i]; L = np.hypot(*d); en[(i, j)] = np.array([d[1], -d[0]]) / max(L, 1e-12)
    pts, nor, idx = [], [], {}; c = np.cos(np.radians(deg))
    for i in range(n):
        a = en.get(((i - 1) % n, i)); b = en.get((i, (i + 1) % n))
        if a is not None and b is not None and a @ b < c: idx[(i, 0)] = len(pts); pts.append(P[i]); nor.append(a); idx[(i, 1)] = len(pts); pts.append(P[i]); nor.append(b)
        else: m = unit((a if a is not None else 0) + (b if b is not None else 0)); idx[(i, 0)] = idx[(i, 1)] = len(pts); pts.append(P[i]); nor.append(m)
    return np.array(pts), np.array(nor), [(idx[(i, 1)], idx[(j, 0)]) for i, j in E]


def lathe(profile, a, axis, seg=48, crease=28, closed=False, start=0.0, sweep=2 * np.pi):
    """profile: [(yarıçap, boy)] eksen boyunca; dış yüzey için boy artarken sağdan sola değil, dışbükey yönde sıralanır (normal: ilerleme yönünün sağı)."""
    Q, Nn, E = _crease(profile, closed, crease); F_ = S.frame_of(axis); a = np.asarray(a, float); full = abs(sweep - 2 * np.pi) < 1e-9; m = seg if full else seg + 1; th = start + np.arange(m) / seg * sweep; c, s = np.cos(th), np.sin(th); k = len(Q)
    D = c[:, None] * F_[0] + s[:, None] * F_[1]; V = a + (D[:, None] * Q[None, :, :1] + F_[2] * Q[None, :, 1:]).reshape(-1, 3); N = (D[:, None] * Nn[None, :, :1] + F_[2] * Nn[None, :, 1:]).reshape(-1, 3); T = []
    for i in range(seg):
        i1 = (i + 1) % m
        for p, q in E:
            A, B, C, D_ = i * k + p, i1 * k + p, i1 * k + q, i * k + q
            if Q[p, 0] > 1e-7: T.append((A, B, C))
            if Q[q, 0] > 1e-7: T.append((A, C, D_))
    return _outward(V, N, np.array(T, int))


def _outward(V, N, T):
    """Üçgen sarımını normallerle uyumlu yapar."""
    f = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); bad = (f * N[T].sum(1)).sum(1) < 0; T = T.copy(); T[bad] = T[bad][:, ::-1]; return V, N, T


def rod(a, b, r, r1=None, seg=24, chamfer=0.0008, caps=True):
    """Pahlı düz silindir / koni."""
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); r1 = r if r1 is None else r1; c = min(chamfer, r * 0.45, L * 0.3)
    prof = ([(0, 0), (r - c, 0), (r, c), (r1, L - c), (r1 - c, L), (0, L)] if caps else [(r, 0), (r1, L)]); return lathe(prof, a, b - a, seg, crease=30)


def ring(a, b, ro, ri, seg=48, chamfer=0.0008):
    """Boru halkası (kelepçe, yatak kapağı, makara)."""
    a, b = np.asarray(a, float), np.asarray(b, float); L = np.linalg.norm(b - a); c = min(chamfer, (ro - ri) * 0.3, L * 0.3)
    return lathe([(ri, c), (ri + c, 0), (ro - c, 0), (ro, c), (ro, L - c), (ro - c, L), (ri + c, L), (ri, L - c)], a, b - a, seg, crease=30, closed=True)


def plate(poly, x0, x1, bevel=0.0006, R=None, o=(0, 0, 0), res=0.0025, crease=35):
    """Pahlı levha. poly: shapely çokgeni ya da [(u,v)...]; kalınlık x0..x1. Varsayılan düzlem yz (u=y, v=z), normal x.
    R: 3x3, sütunları (kalınlık, u, v) eksenleri; o: başlangıç. bevel: kenar pahı (yuvarlak normalle)."""
    import shapely, mapbox_earcut as ec
    P = poly if hasattr(poly, 'geom_type') else shapely.Polygon(poly); parts = list(P.geoms) if hasattr(P, 'geoms') else [P]; out = []; R = np.eye(3) if R is None else np.asarray(R, float); o = np.asarray(o, float); b = bevel
    for Q in parts:
        Q = shapely.geometry.polygon.orient(Q, 1.0); rings = [Q.exterior] + list(Q.interiors); V, N, T, inner = [], [], [], []; nv = 0
        for g in rings:
            C = np.array(g.coords)[:-1]; C = _resample(C, res, crease); pts, nor, E = _crease(C, True, crease)
            # iç kenar: her noktayı komşu kenarların açıortayı boyunca pah kadar içeri çek
            n = len(C); d0 = unit(C - np.roll(C, 1, 0)); d1 = unit(np.roll(C, -1, 0) - C); n0 = np.stack([d0[:, 1], -d0[:, 0]], 1); n1 = np.stack([d1[:, 1], -d1[:, 0]], 1); m = n0 + n1; m = m / np.maximum((m * n0).sum(1), 0.35)[:, None]; I = C - m * b
            key = {}; near = [int(np.argmin(((C - q) ** 2).sum(1))) for q in pts]; k = len(pts)
            for x, sx in ((x0, -1), (x1, 1)):  # yan yüz köşesi ve pah iç köşesi
                V.append(np.column_stack([np.full(k, x - sx * b), pts])); N.append(np.column_stack([np.zeros(k), nor])); V.append(np.column_stack([np.full(k, x), I[near]])); N.append(np.column_stack([np.full(k, sx * 1.0), nor * 0.55]))
            for i, j in E: T += [(nv + i, nv + j, nv + 2 * k + j), (nv + i, nv + 2 * k + j, nv + 2 * k + i), (nv + k + i, nv + k + j, nv + j), (nv + k + i, nv + j, nv + i), (nv + 2 * k + i, nv + 2 * k + j, nv + 3 * k + j), (nv + 2 * k + i, nv + 3 * k + j, nv + 3 * k + i)]
            nv += 4 * k; inner.append(I)
        flat = np.vstack(inner); ends = np.cumsum([len(i) for i in inner]).astype(np.uint32); tri = ec.triangulate_float64(flat.astype(np.float64), ends).reshape(-1, 3).astype(np.int64)
        for x, sx in ((x0, -1), (x1, 1)): V.append(np.column_stack([np.full(len(flat), x), flat])); N.append(np.tile([sx, 0, 0], (len(flat), 1)).astype(float)); T += (tri + nv).tolist(); nv += len(flat)
        out.append(_outward(np.vstack(V), np.vstack(N), np.array(T, int)))
    v, n, t = join(*out); return rot((v, n, t), R, o)


def _resample(C, res, crease):
    """Çok sık noktalı kenarları seyreltir (köşeleri korur)."""
    if len(C) < 8: return C
    keep = [0]; n = len(C)
    for i in range(1, n):
        a, b, c = C[keep[-1]], C[i], C[(i + 1) % n]; u, w = b - a, c - b; ang = np.degrees(np.arccos(np.clip((u @ w) / max(np.linalg.norm(u) * np.linalg.norm(w), 1e-12), -1, 1)))
        if np.linalg.norm(u) >= res or ang > crease * 0.6: keep.append(i)
    return C[keep] if len(keep) > 5 else C


def sweep(points, r, seg=10, n=None, closed=False, caps=True, section=None, up=None, twist=0.0):
    """Yol boyunca daire (r sayı ya da liste) veya verilen kesit [(x, y)...] süpürür; dönmesiz çatkı kullanır."""
    C = np.asarray(points, float) if n is None else S.curve(points, n, closed); m = len(C); T = np.gradient(C, axis=0) if not closed else np.roll(C, -1, 0) - np.roll(C, 1, 0); T = unit(T); R = S.spread(r, m)
    X = np.zeros((m, 3)); f = np.asarray(up, float) if up is not None else S.frame_of(T[0])[0]; f = unit(f - (f @ T[0]) * T[0]); X[0] = f
    for i in range(1, m): f = X[i - 1] - (X[i - 1] @ T[i]) * T[i]; X[i] = unit(f)
    Y = np.cross(T, X)
    if section is None: a = np.arange(seg) / seg * 2 * np.pi; sec = np.stack([np.cos(a), np.sin(a)], 1); sn = sec
    else: sec, sn, _ = _crease(section, True, 40); 
    k = len(sec); V, N = [], []
    for i in range(m):
        tw = twist * i / max(m - 1, 1); c_, s_ = np.cos(tw), np.sin(tw); x, y = X[i] * c_ + Y[i] * s_, Y[i] * c_ - X[i] * s_; q = sec * R[i] if section is None else sec * (R[i] if not np.isscalar(r) or r != 1 else 1)
        V.append(C[i] + q[:, :1] * x + q[:, 1:] * y); N.append(sn[:, :1] * x + sn[:, 1:] * y)
    E = [(j, (j + 1) % k) for j in range(k)] if section is None else _crease(section, True, 40)[2]; tri = []
    for i in range(m if closed else m - 1):
        i1 = (i + 1) % m
        for p, q in E: tri += [(i * k + p, i * k + q, i1 * k + q), (i * k + p, i1 * k + q, i1 * k + p)]
    V, N = np.vstack(V), np.vstack(N)
    if caps and not closed:
        for i, s in ((0, -1), (m - 1, 1)):
            b = len(V); V = np.vstack([V, V[i * k:(i + 1) * k], C[i]]); N = np.vstack([N, np.tile(T[i] * s, (k + 1, 1))]); tri += [(b + p, b + q, b + k) for p, q in E]
    return _outward(V, N, np.array(tri, int))


def helix(a, b, R, r, turns, seg=10, per=26, flat=True):
    """Yay: uçları oturmuş (ölü sarım) helezon."""
    a, b = np.asarray(a, float), np.asarray(b, float); F_ = S.frame_of(b - a); L = np.linalg.norm(b - a); n = int(turns * per); t = np.linspace(0, 1, n); dead = 0.9 / turns if flat else 0
    h = np.interp(t, [0, dead, 1 - dead, 1], [r, r * 2.1, L - r * 2.1, L - r]) if flat else t * L
    if flat: h = np.convolve(np.pad(h, 6, mode='edge'), np.ones(13) / 13, 'valid')
    th = t * turns * 2 * np.pi; return sweep(a + np.cos(th)[:, None] * R * F_[0] + np.sin(th)[:, None] * R * F_[1] + h[:, None] * F_[2], r, seg)


# ---------------------------------------------------------------- kaynak dikişi
def seam(A, B, h=0.004, k=None):
    """İki katının (SDF) kesişim eğrileri: [(noktalar, yüzey normalleri)] ; eğriler kapalı ve sıralıdır."""
    v, n, t = S.to_mesh(A, h, smooth=1); d = B(v, 1.0); out = []; segs = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        i, j = t[:, a], t[:, b]; m = (d[i] < 0) != (d[j] < 0); segs.append(np.where(m)[0])
    pts, key = {}, lambda i, j: (min(i, j), max(i, j)); adj = {}
    for f in np.unique(np.concatenate(segs)):
        e = []
        for a, b in ((0, 1), (1, 2), (2, 0)):
            i, j = t[f, a], t[f, b]
            if (d[i] < 0) != (d[j] < 0): q = key(i, j); pts.setdefault(q, v[i] + (v[j] - v[i]) * d[i] / (d[i] - d[j])); e.append(q)
        if len(e) == 2: adj.setdefault(e[0], []).append(e[1]); adj.setdefault(e[1], []).append(e[0])
    seen = set()
    for s in adj:
        if s in seen: continue
        loop, cur, prev = [s], s, None; seen.add(s)
        while True:
            nx = [q for q in adj[cur] if q != prev and (q not in seen)]
            if not nx: break
            prev, cur = cur, nx[0]; seen.add(cur); loop.append(cur)
        if len(loop) > 8: P = np.array([pts[q] for q in loop]); out.append((P, s in adj[loop[-1]]))
    return out


def weld(A, B, r=0.0028, pitch=0.0032, lift=0.0004, ripple=0.34, keep=None, minlen=0.03):
    """A ve B borularının birleşim yerine üst üste binen damlalardan TIG dikişi. keep(p)->bool: dikişin görüneceği noktalar."""
    out = []
    for P, closed in seam(A, B):
        for _ in range(3): P = 0.5 * P + 0.25 * (np.roll(P, 1, 0) + np.roll(P, -1, 0)) if closed else P
        Q = np.vstack([P, P[:1]]) if closed else P; s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1))]); L = s[-1]
        if L < minlen: continue
        n = max(int(L / pitch) * 4, 16); u = np.linspace(0, L, n, endpoint=not closed); C = np.stack([np.interp(u, s, Q[:, i]) for i in range(3)], 1)
        T = unit(np.roll(C, -1, 0) - np.roll(C, 1, 0)); na, nb = unit(S.grad(A, C)), unit(S.grad(B, C)); m = unit(na + nb); w = unit(np.cross(T, m)); ph = (np.arange(n) % 4) / 4; rr = r * (1 - ripple * ph ** 1.5); a = np.linspace(-0.25 * np.pi, 1.25 * np.pi, 7)
        ok = np.ones(n, bool) if keep is None else np.array([keep(c) for c in C]); V, N = [], []
        for i in range(n): cs, sn = np.cos(a), np.sin(a); V.append(C[i] + m[i] * lift + rr[i] * (cs[:, None] * w[i] + sn[:, None] * m[i] * 0.72)); N.append(cs[:, None] * w[i] + sn[:, None] * m[i] * 1.2 - T[i] * (0.55 if i % 4 == 3 else -0.18))
        tri = []; k = len(a)
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            if ok[i] and ok[j]: tri += [q for p in range(k - 1) for q in ((i * k + p, i * k + p + 1, j * k + p + 1), (i * k + p, j * k + p + 1, j * k + p))]
        if tri: V, N, T_ = _outward(np.vstack(V), unit(np.vstack(N)), np.array(tri, int)); used = np.unique(T_); mp = np.full(len(V), -1); mp[used] = np.arange(len(used)); out.append((V[used], N[used], mp[T_]))
    return join(*out) if out else None


# ---------------------------------------------------------------- cıvatalar
def bolt(p, axis, r=0.004, h=None, hexr=None, kind='cap', seg=20):
    """Alyan başlı cıvata. p: oturma yüzeyindeki merkez, axis: dışarı. kind: 'cap' silindir, 'dome' bombe, 'flat' gömme, 'pivot' geniş pul gibi mil başı."""
    p, w = np.asarray(p, float), unit(axis); h = h if h is not None else {'cap': r * 1.1, 'dome': r * 0.62, 'flat': r * 0.1, 'pivot': r * 0.28}[kind]; hx = hexr or {'cap': r * 0.55, 'dome': r * 0.45, 'flat': r * 0.45, 'pivot': r * 0.4}[kind]; dp = min(h * 0.75 + 0.0006, r * 0.8)
    c = r * 0.12; prof = {'cap': [(r, -r * 0.2), (r, h - c), (r - c, h), (hx * 1.16, h)], 'dome': [(r, -r * 0.1), (r, h * 0.25), (r * 0.86, h * 0.72), (r * 0.62, h * 0.96), (hx * 1.16, h)], 'flat': [(r, -r * 0.3), (r, h - c * 0.3), (r - c, h), (hx * 1.16, h)], 'pivot': [(r, -r * 0.3), (r, h - c), (r - c, h), (r * 0.72, h), (r * 0.68, h - c * 0.6), (hx * 1.3, h - c * 0.6), (hx * 1.16, h - c * 0.6)]}[kind]
    top = prof[-1][1]; head = lathe(prof, p, w, seg, crease=30); F_ = S.frame_of(w); a = np.arange(6) / 6 * 2 * np.pi; H = np.stack([np.cos(a), np.sin(a)], 1) * hx * 1.1; ang = np.arange(seg) / seg * 2 * np.pi; C = np.stack([np.cos(ang), np.sin(ang)], 1) * hx * 1.16
    to = lambda q, z: p + q[:, :1] * F_[0] + q[:, 1:] * F_[1] + w * z; V, N, T = [to(C, top), to(H, top)], [np.tile(w, (seg, 1)), np.tile(w, (6, 1))], []
    for i in range(seg): j = (i + 1) % seg; T.append((i, j, seg + int(round((i + 0.5) / seg * 6)) % 6))
    for i in range(6): j = (i + 1) % 6; k = [q for q in range(seg) if int(round((q + 0.5) / seg * 6)) % 6 == i]; T.append((seg + i, seg + j, (k[-1] + 1) % seg))
    b = seg + 6
    for i in range(6):  # altıgen yuva
        j = (i + 1) % 6; nn = -unit((H[i] + H[j]) @ F_[:2]); V.append(np.vstack([to(H[[i, j]], top), to(H[[i, j]], top - dp)])); N.append(np.tile(nn, (4, 1))); T += [(b, b + 1, b + 3), (b, b + 3, b + 2)]; b += 4
    V.append(np.vstack([to(H, top - dp), to(np.zeros((1, 2)), top - dp)])); N.append(np.tile(w, (7, 1))); T += [(b + i, b + (i + 1) % 6, b + 6) for i in range(6)]
    return join(head, _outward(np.vstack(V), np.vstack(N), np.array(T, int)))


def hexa(c, axis, r, h):
    """Altıgen somun."""
    F_ = S.frame_of(axis); a = np.arange(6) / 6 * 2 * np.pi; return plate(np.stack([np.cos(a), np.sin(a)], 1) * r, 0, h, bevel=r * 0.08, R=np.stack([F_[2], F_[0], F_[1]], 1), o=c)
