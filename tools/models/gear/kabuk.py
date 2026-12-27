"""Kask kabuğunun ortak aracı (tam kasklar gear/kask.py, açık kasklar gear/kaskc.py; docs/MODELLER.md "Kask").
Gözlük kayışı (kayis), çene kayışının dokuması (Dokuma), toka (kutu), yan resim dairesi ve yazı kareleri (uv_disk, yazi_uv), yontulan kabuğun düzeylere pişirilmesi (kur).
Yan resim uzayı (a ileri, b yukarı; birim daire): O'dan bakan eş uzaklıklı izdüşüm; iki yan aynı daireyi okur."""
import numpy as np
import shapely
from scipy.interpolate import CubicSpline, PchipInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import Delaunay, cKDTree
from skimage.measure import find_contours
from jf import bake, fast, mesh as M, sdf as S
from jf.soft import MID as SPart_MID

O = np.array([0, 1.650, .045]); SPAN = np.radians(97); RC = np.pi / 2 / SPAN; BIR = .215  # BIR: yan resimde 1 birimin yüzeydeki yaklaşık boyu (m)
DISK, RAD = (.25, .75), .245  # resim karesinde yan resim dairesi
TABAN = dict(shell=.50, shellB=.50, shellC=.40, shellD=.50, vida=.5, buckle=.4, velcro=.4)  # boyalı yüz siperlik altında da kirli görünmesin
sm = lambda t: (lambda q: q * q * (3 - 2 * q))(np.clip(t, 0, 1))
Poly, birim = shapely.Polygon, M.unit


def disk2(p): d = birim(p - O); r = np.arccos(np.clip(np.abs(d[:, 0]), 0, 1)) / SPAN; k = r / np.maximum(np.hypot(d[:, 1], d[:, 2]), 1e-9); return d[:, 2] * k, d[:, 1] * k
def flat2(p): return np.stack(disk2(p), 1)
def uv_disk(q): return np.stack([DISK[0] + q[:, 0] * RAD, DISK[1] + q[:, 1] * RAD], 1)
def fine(L, h=.003): L = np.asarray(L, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(L, axis=0), axis=1))]; u = np.unique(np.r_[np.arange(0, s[-1], h), s]); return np.stack([np.interp(u, s, L[:, i]) for i in range(L.shape[1])], 1)
def egri(P, n=160): P = np.asarray(P, float); return S.curve(np.c_[P, np.zeros(len(P))] if P.shape[1] == 2 else P, n)[:, :P.shape[1]]
def march(f, o, d, t, n=90):
    """Işını dıştan içe ilk yüzeye indirir."""
    t = np.full(len(d), float(t))
    for _ in range(n): v = f(o + d * t[:, None]); t = t - np.clip(v, -.002, .02) * np.where(v > 0, .7, 1.0)
    return o + d * t[:, None]


class Plan:
    """Düzlemdeki noktalar (Q) ve üçgen kenarı olması istenen çizgiler (L: ad -> nokta sıraları)."""
    def __init__(self, bare=None): self.Q, self.L, self.bare = [], {}, bare or Poly()
    def add(self, name, q, closed=False): k = len(self.Q); self.Q += [tuple(x) for x in np.asarray(q, float)]; self.L[name] = list(range(k, k + len(q))) + ([k] if closed else [])
    def weld(self, tol=1e-5):
        Q = np.array(self.Q); m = np.arange(len(Q))
        for i, j in sorted(cKDTree(Q).query_pairs(tol)): m[j] = m[i]
        u, inv = np.unique(m, return_inverse=True); self.Q = [self.Q[i] for i in u]
        for k, v in self.L.items(): v = [int(inv[i]) for i in v]; self.L[k] = v[:1] + [b for a, b in zip(v[:-1], v[1:]) if a != b]
    def halve(self, bad, rim):
        """bad(a, b) dediği kenarları ortadan böler (rim çemberindekiler çemberde kalır). -> bölünen sayısı"""
        Q = np.array(self.Q); done = {}
        for k, v in self.L.items():
            out = v[:1]
            for a, b in zip(v[:-1], v[1:]):
                e = (min(a, b), max(a, b))
                if e not in done: done[e] = len(self.Q) if bad(Q, a, b) else None; c = (Q[a] + Q[b]) / 2; self.Q += [] if done[e] is None else [tuple(c / np.hypot(*c) * rim if rim and min(np.hypot(*Q[a]), np.hypot(*Q[b])) > rim - 1e-6 else c)]
                out += [b] if done[e] is None else [done[e], b]
            self.L[k] = out
        return len(self.Q) - len(Q)
    def mesh(self, D, step, off=None, rim=RC):
        """Sınırları koruyan Delaunay: kurulmayan sınır kenarı bölünür, kurulana dek. off(Q, T): ortasına nokta eklenecek üçgenler (yüzeyin yönü orada ara değerden sapıyor)."""
        x0, y0, x1, y1 = D.bounds; gx, gy = np.meshgrid(np.arange(x0, x1, step), np.arange(y0, y1, step * .87)); gx[1::2] += step / 2; g = np.stack([gx.ravel(), gy.ravel()], 1); shapely.prepare(D); g = g[shapely.contains(D, shapely.points(g))]; E = shapely.MultiLineString([np.array(self.Q)[v] for v in self.L.values() if len(v) > 1]); shapely.prepare(E); g = g[(shapely.distance(E, shapely.points(g)) > step * .62) & ~shapely.contains(self.bare, shapely.points(g))]; self.Q += [tuple(x) for x in g]
        for _ in range(4 if off else 0):
            Q = np.array(self.Q); T = Delaunay(Q).simplices; T = T[shapely.contains(D, shapely.points(Q[T].mean(1)))]; g = Q[off(Q, T)].mean(1)
            if not len(g): break
            self.Q += [tuple(x) for x in g[~shapely.contains(self.bare, shapely.points(g))]]
        for _ in range(12):
            T = Delaunay(np.array(self.Q)).simplices; E = {(min(a, b), max(a, b)) for t in T.tolist() for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0]))}
            if not self.halve(lambda Q, a, b: (min(a, b), max(a, b)) not in E and np.linalg.norm(Q[a] - Q[b]) > 1e-4, rim): break
        Q = np.array(self.Q); T = T[shapely.contains(D, shapely.points(Q[T].mean(1)))]; a, b = Q[T[:, 1]] - Q[T[:, 0]], Q[T[:, 2]] - Q[T[:, 0]]; c = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; T[c > 0] = T[c > 0][:, ::-1]; way = lambda t: ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])); E = {e for t in T[np.abs(c) > 1e-9].tolist() for e in way(t)}
        for i in np.where(np.abs(c) <= 1e-9)[0]:  # doğru üstündeki üç nokta: sarımı komşusundan (atılırsa kaldırılan yüzeyde kıl payı çatlak kalır)
            if any(e in E for e in way(T[i].tolist())): T[i] = T[i][::-1]
            E |= set(way(T[i].tolist()))
        return Q, T


# ---------------------------------------------------------------- küçük ağ araçları
def strip(R, N, closed=False):
    """Nokta sıraları (k, n, 3) -> üçgen şerit; sarım yönlere uyar."""
    R, N = np.asarray(R, float), np.asarray(N, float); k, n = R.shape[:2]; I = np.arange(k * n).reshape(k, n); J = np.roll(I, -1, 1) if closed else I[:, 1:]; I = I if closed else I[:, :-1]; T = np.concatenate([np.stack([I[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([I[:-1], J[1:], I[1:]], -1).reshape(-1, 3)]); V, N = R.reshape(-1, 3), birim(N.reshape(-1, 3)); g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); T = T[np.linalg.norm(g, axis=1) > 1e-12]; g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); return V, N, T if (g * N[T].mean(1)).sum() > 0 else T[:, ::-1]
def loft(G, eye):
    """(istasyon, sıra, 3) ızgara -> eye noktasına bakan ağ."""
    N = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)); k = len(G) // 2; N = N if (N[k] * (eye - G[k])).sum() > 0 else -N; return strip(G.transpose(1, 0, 2), N.transpose(1, 0, 2))
def pick(m, k): v, n, t = m; t = t[k]; u, i = np.unique(t, return_inverse=True); return v[u], n[u], i.reshape(-1, 3)


# ---------------------------------------------------------------- kenar, dolgu, yastık
def tabla(T, th): T = np.array(sorted(T), float); return PchipInterpolator(T[:, 0], T[:, 1:])(np.clip(th, T[0, 0], T[-1, 0]))


# ---------------------------------------------------------------- siperlik
def vida(p, c, n, r, keep=(1, 7), mat='vida', kind='pivot', orta=False):
    ek = p.add if orta else p.both
    for k in keep: ek(M.bolt(c, n, r, kind=kind, seg=12 if r > .006 else 8) if k == 1 else M.lathe([(r, -r * .3), (r, r * .28), (r * .7, r * .42), (0, r * .42)], c, n, 8, crease=30), mat, k, w='head')


# ---------------------------------------------------------------- gözlük kayışı
KAYIS = (.51, .355, .48, .105)  # resim karesinde yarım kayış: iki yan aynı resmi okur, yazı ikisinde de düz
def kayis(p, f, yol, uc, hw, kat, seri=((1, 27, 5), (7, 15, 3), (5, 9, 2)), pay=(.0026, .0042, .0062), eksen=.02):
    """Gergin kayış: kolun ucundan (uc) enseye, kabuğun üstünden. Her sıranın yatay kesiti kabuğun ve kol ucunun dışbükey örtüsüdür: çukura girmez, havada da sallanmaz. yol: [(z, orta çizginin yüksekliği)] arkadan öne. kat: kenar kalınlığı."""
    a = np.radians(np.linspace(0, 128, 240)); d = np.stack([np.sin(a), 0 * a, -np.cos(a)], 1); Z, Y = np.array(yol, float).T; mer = lambda z: PchipInterpolator(Z, Y)(np.clip(z, Z[0], Z[-1])); x, y, w, h = KAYIS
    for i, (keep, n, m) in enumerate(seri):
        G = []
        for e in np.linspace(-1, 1, m):
            hh = np.full(len(a), mer(-.09))
            for _ in range(3): q = march(f, np.stack([0 * a, hh + e * hw, 0 * a + eksen], 1), d, .17); hh = mer(q[:, 2])
            r = np.linalg.norm(q[:, [0, 2]] - [0, eksen], axis=1); k = q[:, 2] < uc[2] - .004; r = np.maximum(r, gaussian_filter1d(r, 5)); g = np.stack([d[:, 0] * (r + pay[i]), d[:, 2] * (r + pay[i]) + eksen], 1)[k]; g = np.vstack([g, [uc[0], uc[2]]]); C = np.array(shapely.MultiPoint(np.vstack([g, g * [-1, 1]])).convex_hull.exterior.coords)[:-1]; C = C[(C[:, 0] >= -1e-9) & (C[:, 1] <= uc[2] + 1e-9)]; C = C[np.argsort(np.arctan2(C[:, 0], -(C[:, 1] - eksen)))]; C[0, 0] = 0; C = fine(C, .002); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; t = np.linspace(0, s[-1], n); P = np.stack([np.interp(t, s, C[:, j]) for j in (0, 1)], 1); yy = mer(P[:, 1]) + e * hw; b = sm((P[:, 1] - uc[2] + .03) / .03); G.append(np.stack([P[:, 0], yy * (1 - b) + (uc[1] + e * hw) * b, P[:, 1]], 1))
        G = np.stack(G, 1); c = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)); c *= np.sign((c * (G - [0, 1.65, eksen])).sum(2, keepdims=True)); c[0, :, 0] = 0; c = birim(c); v = np.linspace(0, 1, m); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(G[:, m // 2], axis=0), axis=1))]; u = 1 - s / s[-1]; L = [(strip(G.transpose(1, 0, 2), c.transpose(1, 0, 2)), np.stack([np.tile(u, m), np.repeat(v, n)], 1))]
        if keep != 5:
            for j, k in ((0, -1), (m - 1, 1)): L.append((strip([G[:, j], G[:, j] - c[:, j] * kat], np.tile([0, float(k), 0], (2, n, 1))), np.stack([np.tile(u, 2), np.full(2 * n, float(j > 0))], 1)))
        for q, t in L: p.add(q, 'strap', keep, w='head', uv=np.stack([x + w * t[:, 0], y + h * t[:, 1]], 1)); p.add(M.mirror(q), 'strap', keep, w='head', uv=np.stack([x + w * (1 - t[:, 0]), y + h * t[:, 1]], 1))
    return p


# ---------------------------------------------------------------- çene kayışının dokuması, toka
class Dokuma:
    """Başa gergin oturan dokuma kayış. yol: iki ucu sabit nokta sırası; arası yüzeyin üstünde en kısa yola çekilir."""
    def __init__(s, Kf, W=None): from jf import cloth as C; s.S = C.Surface(*Kf.ten); s.W = W
    def deri(s, P, n=1):
        """Noktaların altındaki derinin kemik ağırlığı (her biri n kez): çene yukarı kalkınca kayış boğazın derisiyle gider, içinde kaybolmaz."""
        _, t, b, _ = s.S.near(np.atleast_2d(P)); w = s.S.carry(s.W, t, b); return np.repeat(w / w.sum(1, keepdims=True), n, 0)
    def yol(s, P, n=33, pay=.0022, tur=90):
        P = np.array(P, float); Q = fine(P, .001); t = np.linspace(0, len(Q) - 1, n); Q = np.stack([np.interp(t, np.arange(len(Q)), Q[:, i]) for i in range(3)], 1); a, b = Q[0].copy(), Q[-1].copy()
        for _ in range(tur): Q[1:-1] = Q[1:-1] * .3 + (Q[:-2] + Q[2:]) * .35; Q = s.S.push(Q, pay); Q[0], Q[-1] = a, b
        return Q
    def serit(s, p, Q, en, n, keep, mat='velcro', kal=.0016, pay=.0020, orta=False, deri=False):
        """orta: son nokta x = 0'dadır, öteki yarıyla birleşir. deri: kayış başa değil altındaki deriye bağlıdır."""
        t = np.linspace(0, len(Q) - 1, n); Q = np.stack([np.interp(t, np.arange(len(Q)), Q[:, i]) for i in range(3)], 1); q, tr, b, _ = s.S.near(Q); N = birim(s.S.carry(s.S.N, tr, b)); T = birim(np.gradient(Q, axis=0)); N = birim(N - (N * T).sum(1)[:, None] * T); W = birim(np.cross(T, N)); 
        if orta: W[-1, 0] = N[-1, 0] = 0; W, N = birim(W), birim(N)
        A, B_ = (s.S.push(Q + W * k * en / 2, pay) for k in (-1, 1)); C = s.S.push(Q, pay) + N * .0004
        if orta: A[-1, 0] = B_[-1, 0] = C[-1, 0] = 0
        a = s.deri(Q) if deri else None; w = lambda k: 'head' if a is None else np.tile(a, (k, 1))
        p.both(strip([A + N * kal, C + N * kal, B_ + N * kal], [N - W * .25, N, N + W * .25]), mat, keep, w=w(3))
        if keep == 1: [p.both(strip([e + N * kal, e - N * .0006], [W * k, W * k]), mat, keep, w=w(2)) for e, k in ((A, -1), (B_, 1))]
        return Q, N, W, T
def kutu(p, c, ex, ez, ol, mat, keep, pah=.0012, yan=True, w='head'):
    """Pahlı kutu: ex boyuna, ez dışa bakan yön; ol: (boy, en, yükseklik). w: kemik ya da bütün kutunun tek ağırlık satırı."""
    ez = birim(np.array(ez, float)); ex = birim(np.array(ex, float) - ez * (np.array(ex, float) @ ez)); ey = np.cross(ez, ex); a, b, h = ol[0] / 2, ol[1] / 2, ol[2]; f = lambda i, j, k, z: c + ex * i * (a - k) + ey * j * (b - k) + ez * z; ust = [f(i, j, pah, h) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; orta = [f(i, j, 0, h - pah) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; alt = [f(i, j, 0, 0) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; V, T = [], []
    for q in [ust] + [[orta[i], orta[(i + 1) % 4], ust[(i + 1) % 4], ust[i]] for i in range(4)] + [[alt[i], alt[(i + 1) % 4], orta[(i + 1) % 4], orta[i]] for i in range(4)]: k = len(V); V += q; T += [(k, k + 1, k + 2), (k, k + 2, k + 3)]
    V, T = np.array(V), np.array(T); g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); o = V[T].mean(1) - (c + ez * h * .3); T = np.where(((g * o).sum(1) < 0)[:, None], T[:, ::-1], T); g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); N = np.zeros_like(V); [np.add.at(N, T[:, i], g) for i in range(3)]; (p.both if yan else p.add)((V, birim(N), T), mat, keep, w=w if isinstance(w, str) else np.tile(w, (len(V), 1)))


# ---------------------------------------------------------------- yontulan kask (jf/heykel.py)
SEVIYE = ((1, 1), (7, 2), (5, 3))  # keep işareti, düzey (1 yakın, 2 orta, 3 uzak): her düzey kendi alanından ayrı yontulur
MD = lambda v: np.stack([np.clip((v[:, 2] + .15) * 2, 0, 1), np.clip((v[:, 1] - 1.4) * 2, 0, 1)], 1)  # delikli yüz: uv yarım metredir
def _yazi(d, p):
    """Yazı karesinin kendi eksenlerinde yeri (-.5..5). d: dict(c, en, boy, kare, aci, yon). yon 'yan': c = (z, y), iki yanda da düz okunur; 'arka', 'on': c = (0, y), kaskı ortadan geçer. aci: yazının öne giden ucu kaç derece kalkık."""
    t = np.radians(d.get('aci', 0)); q = np.stack([p[:, 2] if d.get('yon', 'yan') == 'yan' else p[:, 0], p[:, 1]], 1) - d['c']; return q @ [np.cos(t), np.sin(t)] / d['en'], q @ [-np.sin(t), np.cos(t)] / d['boy']
def yazi_uv(d, v, sag): a, b = _yazi(d, v); x, y, w, h = d['kare']; a = np.where(sag, a, -a) if d.get('yon', 'yan') == 'yan' else -a if d['yon'] == 'arka' else a; return np.stack([x + w * np.clip(.5 + a, 0, 1), y + h * np.clip(.5 + b, 0, 1)], 1)
def yazi_icinde(d, p): a, b = _yazi(d, p); s = {'yan': 1, 'arka': p[:, 2] < 0, 'on': p[:, 2] > .05}[d.get('yon', 'yan')]; return np.where(s, np.maximum((np.abs(a) - .5) * d['en'], (np.abs(b) - .5) * d['boy']), 1)
def ustten_uv(kare, v, su, sz): x, y, w, h = kare; return np.stack([x + w * np.clip(.5 + v[:, 0] / su / 2, 0, 1), y + h * np.clip((v[:, 2] - sz[0]) / (sz[1] - sz[0]), 0, 1)], 1)
def kur(p, tarif, bas=None, keep=SEVIYE):
    """tarif(lv) -> [dict(f, kutu, h, hedef, renk, kes, etiket: {ad: (malzeme, uv(v, sag) ya da None)}, aci, dar, ozel, oy)]. Her katı kendi üçgen payıyla yontulur ve parçaya eklenir. bas: (köşe, üçgen); orta ve uzak düzeyde başın arkasında kalan iç yüz atılır."""
    from jf import heykel as Y
    for k, lv in keep:
        for s in tarif(lv):
            ad = list(s['etiket']); v, n, t, m = Y.yont(s['f'], *s['kutu'], s['h'], s['hedef'], s.get('renk', ()), s.get('kes', ()), ad, aci=s.get('aci', 32), dar=s.get('dar', 0.), ozel=s.get("ozel"), oy=s.get("oy", ()), engel=(bas,) if bas is not None and lv > 1 else ()); u = np.zeros((len(v), 2)); sag = np.zeros(len(v), bool); sag[t.ravel()] = np.repeat(v[t][:, :, 0].mean(1) < 0, 3); mat = np.array([SPart_MID[s['etiket'][a][0]] for a in ad], np.uint8)[m]
            for i, a in enumerate(ad):
                g = s['etiket'][a][1]; q = m == i
                if g is not None and q.any(): u[q] = g(v[q], sag[q])
            p.add((v, n, t), mat, k, w='head', uv=u)
    return p
