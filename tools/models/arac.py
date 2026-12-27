"""Taşıtlar: sedan, hatchback, kamyonet, yokuş servisi minibüsü, scooter -> assets/arac.bin (okuyan: src/world/park-cars.js)
  python3 tools/models/arac.py [--yalniz sahin,hatch] [--jobs 4]
Gövde bir uzaklık alanıdır (yan, üst ve ön görünüşün yumuşak kesişimi). Ağı çıkarılır, cam/far/ızgara bölgeleri eğri boyunca kesilip ayrı
malzeme olur, sonra hepsi birlikte sadeleşir; böylece malzeme sınırları keskin, yüzey su geçirmez kalır. Doku yoktur: renk malzemeden, gölge köşeden.
Eksenler: +z ön, +y yukarı, +x sol. Simetrik parçaların yalnız sol yarısı yazılır, aynası oyunda kurulur. Tekerlek bir kez yazılır (dönebilsin diye ayrı)."""
import json, os, struct, sys, time
import numpy as np
from numba import njit, prange
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from jf import sdf as S, mesh as M
from jf.mesh import unit
from jf.pisir import azalt, isik

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
A = lambda *v: np.array(v, float)
# malzeme -> [renk, parlaklık, boyanır mı, gece ışıması]
MALZEME = {
    'boya': ['#ffffff', .86, 1, 0], 'boya2': ['#ffffff', .86, 1, 0], 'cam': ['#26343c', .97, 0, 0], 'siyah': ['#1b1d1f', .30, 0, 0], 'krom': ['#d3d7da', .93, 0, 0], 'lastik': ['#1a1b1c', .10, 0, 0], 'jant': ['#aeb3b7', .74, 0, 0], 'delik': ['#0d0e0f', .1, 0, 0],
    'far': ['#f4f6f1', .97, 0, .6], 'farcam': ['#93a3a8', .97, 0, 0], 'sinyal': ['#ee8416', .88, 0, .15], 'stop': ['#a91c16', .88, 0, .35], 'geri': ['#e4e4df', .88, 0, 0], 'karanlik': ['#121314', .04, 0, 0], 'gri': ['#7d8286', .55, 0, 0], 'koltuk': ['#3b2c22', .32, 0, 0],
    'ahsap': ['#93714b', .12, 0, 0], 'kasa': ['#b98e5c', .12, 0, 0], 'domates': ['#c22a1c', .5, 0, 0], 'portakal': ['#ea8d1b', .42, 0, 0], 'karpuz': ['#2f6b31', .45, 0, 0], 'serit': ['#1747a6', .72, 0, 0], 'sari': ['#ffc629', .72, 0, 0], 'tabela': ['#e8eaea', .5, 0, 0], 'yansi': ['#5d7988', .97, 0, 0], 'icerisi': ['#10171b', .93, 0, 0],
}
MID = {m: i for i, m in enumerate(MALZEME)}


# ---------------------------------------------------------------- iki boyutlu biçimler
@njit(parallel=True, fastmath=True, cache=True)
def _uzak2(P, x, y):
    n = len(P); out = np.empty(len(x))
    for i in prange(len(x)):
        d = 1e18; ic = False; px, py = x[i], y[i]; j = n - 1
        for k in range(n):
            ax, ay, bx, by = P[k, 0], P[k, 1], P[j, 0], P[j, 1]; ex, ey, wx, wy = bx - ax, by - ay, px - ax, py - ay; t = min(1., max(0., (wx * ex + wy * ey) / (ex * ex + ey * ey + 1e-18))); dx, dy = wx - ex * t, wy - ey * t; d = min(d, dx * dx + dy * dy)
            if (ay > py) != (by > py) and px < (bx - ax) * (py - ay) / (by - ay) + ax: ic = not ic
            j = k
        out[i] = -np.sqrt(d) if ic else np.sqrt(d)
    return out
def yuvar(P, r=0., n=5):
    """Köşeleri yuvarlanmış çokgen. Köşe (a, b) ya da (a, b, yarıçap)."""
    out = []; m = len(P)
    for i in range(m):
        p = np.array(P[i][:2], float); q = P[i][2] if len(P[i]) > 2 else r; a, b = np.array(P[i - 1][:2], float) - p, np.array(P[(i + 1) % m][:2], float) - p; la, lb = np.linalg.norm(a), np.linalg.norm(b); a, b = a / la, b / lb; c = np.clip(a @ b, -1, 1); yarim = np.arccos(c) / 2
        if q <= 1e-6 or yarim > np.pi / 2 - .02: out.append(p); continue
        t = min(q / np.tan(yarim), la * .49, lb * .49); q = t * np.tan(yarim); o = p + unit(a + b) * q / np.sin(yarim); u, v = p + a * t - o, p + b * t - o; f = np.arccos(np.clip(u @ v / q ** 2, -1, 1)); s = np.linspace(0, 1, n)
        out += [o + (np.sin((1 - k) * f) * u + np.sin(k * f) * v) / np.sin(f) for k in s]
    return np.array(out)
def cok(P): P = np.ascontiguousarray(P, np.float64); return lambda a, b: _uzak2(P, np.ascontiguousarray(a, np.float64), np.ascontiguousarray(b, np.float64))
def smax(a, b, k): return -S.smin(-a, -b, k)
def yumusak(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def dik(a0, a1, b0, b1, r=0.): return yuvar([(a0, b0), (a1, b0), (a1, b1), (a0, b1)], r)
def daire(a, b, r, n=20): t = np.linspace(0, 2 * np.pi, n, endpoint=False); return np.stack([a + np.cos(t) * r, b + np.sin(t) * r], 1)


# ---------------------------------------------------------------- ağ işlemleri
def yarim_ag(f, h):
    """x >= 0 yarısının ağı; kesit sınırı tam x = 0 düzlemindedir."""
    v, n, t = M._outward(*S.to_mesh(f, h, half=True)); m = (v[t][:, :, 0] >= -1e-9).all(1) & (v[t][:, :, 0].max(1) > 1e-9); t = t[m]; u, q = np.unique(t, return_inverse=True); return v[u], n[u], q.reshape(-1, 3)
def kes(V, N, T, D, g):
    """Ağı g = 0 eğrisi boyunca böler. D: üçgen etiketi (bölünenlere geçer). -> V, N, T, D, içeride mi (üçgen başına)"""
    d = g(V); d = np.where(np.abs(d) < 4e-4, -4e-4, d); s = d < 0; k = s[T].sum(1); keep = (k == 0) | (k == 3); E = {}; V2, N2, T2, D2 = [], [], [], []; nv = len(V)
    def orta(i, j):
        nonlocal nv; e = (min(i, j), max(i, j))
        if e not in E: t = d[i] / (d[i] - d[j]); V2.append(V[i] + (V[j] - V[i]) * t); N2.append(N[i] + (N[j] - N[i]) * t); E[e] = nv; nv += 1
        return E[e]
    ic = list(k[keep] == 3)
    for q in np.where(~keep)[0]:
        t = T[q]; a = [i for i in range(3) if s[t[i]] == (k[q] == 1)][0]; p, r, w = t[a], t[(a + 1) % 3], t[(a + 2) % 3]; u, v = orta(p, r), orta(p, w); T2 += [(p, u, v), (u, r, w), (u, w, v)]; D2 += [D[q]] * 3; ic += [k[q] == 1, k[q] != 1, k[q] != 1]
    if T2: V, N, T, D = np.vstack([V, V2]), np.vstack([N, unit(np.array(N2))]), np.vstack([T[keep], T2]), np.concatenate([D[keep], D2])
    else: T, D = T[keep], D[keep]
    return V, N, T, D, np.array(ic, bool)
def ayir(V, N, T, D):
    """Etiketi farklı üçgenler köşe paylaşmaz (konum aynı kalır: sadeleştirici dikişi korur)."""
    u, q = np.unique(T.reshape(-1) * 64 + np.repeat(D, 3), return_inverse=True); return V[u // 64], N[u // 64], q.reshape(-1, 3), (u % 64).astype(int)
def agirlikli(V, T, N0, aci=42, us=1., n1=0.):
    """Yüz alanıyla ağırlıklı köşe normali: geniş panel düz, dar pah yumuşak görünür. aci'dan keskin kenar bölünür. -> V, N, T"""
    e = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); a = np.linalg.norm(e, axis=1); f = e / np.maximum(a, 1e-14)[:, None]; w = a ** us; _, key = np.unique(np.round(V * 1e5).astype(np.int64), axis=0, return_inverse=True); key = key.reshape(-1); k = key[T.reshape(-1)]; o = np.argsort(k, kind='stable'); start = np.searchsorted(k[o], np.arange(key.max() + 2)); c = np.cos(np.radians(aci)); fi = np.arange(len(T)).repeat(3); kn = np.zeros((len(k), 3))
    for v in range(key.max() + 1):
        q = o[start[v]:start[v + 1]]; F = f[fi[q]]; n = ((F @ F.T) > c).astype(float) @ (F * w[fi[q]][:, None]); kn[q] = n
    kn = unit(kn); bad = np.linalg.norm(kn, axis=1) < .5; kn[bad] = N0[T.reshape(-1)[bad]]; kn = unit(kn * (1 - n1) + N0[T.reshape(-1)] * n1) if n1 else kn; orta_ = np.abs(V[T.reshape(-1), 0]) < 1e-6; kn[orta_, 0] = 0; kn = unit(kn); z = np.concatenate([T.reshape(-1)[:, None], np.round(kn * 60).astype(np.int64)], 1); _, i, q = np.unique(z, axis=0, return_index=True, return_inverse=True); return V[T.reshape(-1)[i]], kn[i], q.reshape(-1, 3), T.reshape(-1)[i]


class Arac:
    """f: x'te simetrik gövde alanı. Parça: V, N, T, malzeme (köşe başına), sim (aynası var), kad: kademe başına üçgen payı (0 yok, None olduğu gibi)."""
    def __init__(s, ad, f=None, h=.013): s.ad, s.f, s.h, s.P, s.teker, s.dingil, s.bilgi, s.X = ad, f, h, [], [], [], {}, None
    # -- gövde
    def _bol(s, f, h, bolgeler, varsayilan, lv):
        V, N, T = yarim_ag(f, h); D = np.full(len(T), MID[varsayilan])
        for mat, g, sec, *en in bolgeler:
            if lv > (en[0] if en else 1): continue
            C = V[T].mean(1); F = unit(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])); m = np.ones(len(T), bool) if sec is None else sec(C, F)
            if not m.any(): print('  boş bölge', s.ad, mat); continue
            i = np.where(m)[0]; u, q = np.unique(T[i], return_inverse=True); v, n, t, d, ic = kes(V[u], N[u], q.reshape(-1, 3), D[i], g); d = np.where(ic, MID[mat], d)
            # kesilen parçayı geri dik: eski köşeler yerinde, yeniler sona
            mp = np.concatenate([u, np.arange(len(v) - len(u)) + len(V)]); V, N = np.vstack([V, v[len(u):]]), np.vstack([N, n[len(u):]]); T, D = np.vstack([T[~m], mp[t]]), np.concatenate([D[~m], d])
        return ayir(*s._dik(V, N, T, D))
    @staticmethod
    def _kilit(V, N, m, bolgeler, tol=0.):
        """Bölge çokgeninin köşelerine düşen ağ köşeleri sadeleşirken yerinde kalır: cam ile çerçevesi tam oturur. tol: uzak kademede çokgen bu sapmayla seyreltilir."""
        L = np.zeros(len(V), np.uint8)
        for mat, g, sec, *_ in bolgeler:
            P = getattr(g, 'P', None)
            if P is None: continue
            P = [np.asarray(p, float) for p in P]
            while tol and len(P) > 3:
                a, b, c = np.roll(P, 1, 0), np.array(P), np.roll(P, -1, 0); e = c - a; h = np.abs(e[:, 0] * (b - a)[:, 1] - e[:, 1] * (b - a)[:, 0]) / np.maximum(np.hypot(*e.T), 1e-9); k = h.argmin()
                if h[k] > tol: break
                P.pop(k)
            i = np.where((m == MID[mat]) & (sec(V, N) if sec else True))[0]
            if not len(i): continue
            q = V[i][:, [2, 1]] if g.yon == 'yan' else np.stack([np.abs(V[i][:, 0]), V[i][:, 1]], 1)
            for p in P:
                if g.yon == 'on' and p[0] < 0: continue
                d = np.hypot(*(q - p).T); k = d.argmin()
                if d[k] < (.02 if tol else .012): L[i[k]] = 1
            if g.yon == 'on' and min(p[0] for p in P) < 0:  # ortadan geçen bölge: ayna çizgisindeki uçlar da kalsın
                o = np.where(V[i][:, 0] < 1e-6)[0]
                if len(o): L[i[o[V[i][o, 1].argmin()]]] = L[i[o[V[i][o, 1].argmax()]]] = 1
        return L
    def govde(s, bolgeler, kad, f=None, varsayilan='boya', h=None, ger=.45):
        """bolgeler: [(malzeme, g(V), seç(yüz merkezi, yüz normali) ya da None, en uzak kademe = 1)] sırayla kesilir. kad: yarım gövdenin kademe başına üçgen payı.
        ger: köşe normalinde gerçek yüzeyin payı (0: paneller dümdüz, 1: bütün yüzey akışkan)."""
        f, h = f or s.f, h or s.h; B = [s._bol(f, h, bolgeler, varsayilan, 0), None, s._bol(f, h * 1.6, bolgeler, varsayilan, 2) if kad[2] else None]; B[1] = B[0]; L = []
        for lv in range(3):
            if not kad[lv]: L.append(None); continue
            V, N, T, m = B[lv]; T = azalt(V, N, T, kad[lv], (.05, .05, .03)[lv], lock=s._kilit(V, N, m, bolgeler, (0, .022, .03)[lv])); V, N, T, i = agirlikli(V, T, N, (40, 40, 50)[lv], n1=ger); L.append((V, N, T, m[i]))
        V, N, T, m = B[0]; s.P.append(dict(V=V, N=N, T=T, m=m, sim=True, kad=kad, ad='gövde', L=L)); s.X = None; s._camlar(bolgeler)
    def _camlar(s, bolgeler):
        """Camların üstüne iki ince pano: içerideki koltukların koyu gölgesi ve gökyüzünün çapraz yansıması. Cam böylece boş, düz bir levha gibi durmaz (yalnız yakın kademede)."""
        import shapely as sh; from shapely.affinity import translate
        for mat, g, sec, *_ in bolgeler:
            P = getattr(g, 'P', None)
            if mat != 'cam' or P is None: continue
            P = sh.Polygon(P); P = P if g.yon == 'yan' or P.bounds[0] < 0 else P.union(sh.Polygon(np.asarray(P.exterior.coords) * [-1, 1])); yon = g.yon
            if g.yon == 'on' and not bool(np.all(sec(np.array([[0, 1.5, 9.]]), np.array([[0, 0, 1.]])))): yon = 'arka'
            ic = P.buffer(-.030)
            if ic.is_empty or ic.geom_type != 'Polygon': continue
            x0, y0, x1, y1 = ic.bounds; w, h = x1 - x0, y1 - y0
            if w < .22: continue
            kol = lambda x, k=1.: sh.Polygon([(x - .20 * k, y0 - .1), (x + .20 * k, y0 - .1), (x + .17 * k, y0 + h * .34), (x + .085 * k, y0 + h * .44), (x + .080 * k, y0 + h * .70), (x - .080 * k, y0 + h * .70), (x - .085 * k, y0 + h * .44), (x - .17 * k, y0 + h * .34)])
            yer = [x0 + .38 * w] if g.yon == 'yan' else [-.30 * w, .30 * w] if w < 1.3 else [-.36, .36]; bant = lambda a, e: sh.Polygon([(a, y0 - .1), (a + e, y0 - .1), (a + e + (h + .2) * .75, y1 + .1), (a + (h + .2) * .75, y1 + .1)])
            for q in yer: s._pano(ic.intersection(kol(q, .72 if g.yon == 'yan' else 1.)), yon, 'icerisi', .0035)
            for a, e in ((.12, .16), (.36, .05)): s._pano(ic.intersection(bant(x0 + (w - h * .3) * a, w * e)), yon, 'yansi', .0055)
    def _pano(s, P, yon, mat, kalk):
        if P.is_empty or P.geom_type != 'Polygon' or P.area < .002: return
        s.levha(np.asarray(P.simplify(.004).exterior.coords)[:-1], yon, mat, kalk, ic=.34, sim=yon == 'yan')
    @staticmethod
    def _dik(V, N, T, D):
        """Seçimin kenarında kalan T kavşaklarını kapatır: komşunun kenarına düşen yeni köşe komşuyu da böler."""
        for _ in range(3):
            e = np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); q = np.sort(e, 1); u, c = np.unique(q, axis=0, return_counts=True); b = u[c == 1]; b = b[~(np.abs(V[b][:, :, 0]) < 1e-9).all(1)]
            if not len(b): return V, N, T, D
            pts = np.unique(b); from scipy.spatial import cKDTree
            tr = cKDTree(V[pts]); ek = {}
            for i, j in b:
                a, d = V[i], V[j] - V[i]; L = np.linalg.norm(d)
                if L < 1e-9: continue
                for k in tr.query_ball_point((V[i] + V[j]) / 2, L / 2 + 1e-7):
                    p = pts[k]; t = (V[p] - a) @ d / L ** 2
                    if p not in (i, j) and 1e-6 < t < 1 - 1e-6 and np.linalg.norm(V[p] - a - d * t) < 1e-7: ek[(min(i, j), max(i, j))] = p; break
            if not ek: return V, N, T, D
            T2, D2 = [], []
            for t, d in zip(T, D):
                for k in range(3):
                    p = ek.get((min(t[k], t[(k + 1) % 3]), max(t[k], t[(k + 1) % 3])))
                    if p is not None: T2 += [(t[k], p, t[(k + 2) % 3]), (p, t[(k + 1) % 3], t[(k + 2) % 3])]; D2 += [d, d]; break
                else: T2.append(tuple(t)); D2.append(d)
            T, D = np.array(T2), np.array(D2)
        return V, N, T, D
    # -- yüzeye izdüşüm
    def yuz(s, P2, yon):
        """İki boyutlu noktaları (yakın kademedeki sade) gövde yüzeyine düşürür -> nokta, normal. yon: yan (z, y), on/arka (x, y), ust (x, z)."""
        if s.X is None: G = [p['L'][0] for p in s.P if 'L' in p and p['L'][0]]; k = np.cumsum([0] + [len(g[0]) for g in G]); s.X = isik(np.vstack([g[0] for g in G]), np.vstack([g[2] + a for g, a in zip(G, k)])), np.vstack([g[1] for g in G]), np.vstack([g[2] + a for g, a in zip(G, k)]), np.vstack([g[0] for g in G])
        X, GN, GT, GV = s.X; P2 = np.asarray(P2, float); n = len(P2); o = np.zeros((n, 3)); d = {'yan': A(-1, 0, 0), 'on': A(0, 0, -1), 'arka': A(0, 0, 1), 'ust': A(0, -1, 0)}[yon]
        if yon == 'yan': o[:, 2], o[:, 1], o[:, 0] = P2[:, 0], P2[:, 1], 1.5
        elif yon == 'ust': o[:, 0], o[:, 2], o[:, 1] = P2[:, 0], P2[:, 1], 3.
        else: o[:, 0], o[:, 1], o[:, 2] = P2[:, 0], P2[:, 1], 3.2 if yon == 'on' else -3.2
        sg = np.where(o[:, 0] < 0, -1., 1.); o[:, 0] = np.maximum(np.abs(o[:, 0]), 1e-4); loc, r, t = X.intersects_location(o + [0, 1.3e-5, 1.7e-5], np.tile(d, (n, 1)), multiple_hits=False); p = np.full((n, 3), np.nan); p[r] = loc; bad = np.isnan(p[:, 0]); assert not bad.any(), (s.ad, 'gövdeyi ıskalayan nokta', yon, P2[bad][:4])
        a, b, c = [GV[GT[t, k]] for k in range(3)]; fn = np.cross(b - a, c - a); q = (fn ** 2).sum(1); w1 = (np.cross(loc - a, c - a) * fn).sum(1) / q; w2 = (np.cross(b - a, loc - a) * fn).sum(1) / q; nn = np.zeros((n, 3)); nn[r] = GN[GT[t, 0]] * (1 - w1 - w2)[:, None] + GN[GT[t, 1]] * w1[:, None] + GN[GT[t, 2]] * w2[:, None]; nn = unit(nn); p[:, 0] *= sg; nn[:, 0] *= sg; return p, nn
    # -- hazır parçalar
    def ekle(s, ag, mat, sim=True, kad=(None, 0, 0), ad=''):
        v, n, t = ag; v = np.asarray(v, float); s.P.append(dict(V=v, N=unit(n), T=np.asarray(t, int), m=np.full(len(v), MID[mat]), sim=sim, kad=kad, ad=ad or mat)); return s
    def serit(s, P2, yon, w, mat, kalk=.004, kapali=False, tur='bombe', kad=(None, 0, 0), adim=.16, sim=True, pay=0.):
        """Yüzeye yapışan şerit: cam çerçevesi, çıta, kapı aralığı. tur: 'bombe' kabarık, 'duz' ince çizgi."""
        P2 = np.asarray(P2, float); Q = np.vstack([P2, P2[:1]]) if kapali else P2; R = [Q[0]]
        for a, b in zip(Q[:-1], Q[1:]): k = max(1, int(np.ceil(np.linalg.norm(b - a) / adim))); R += [a + (b - a) * i / k for i in range(1, k + 1)]
        R = np.array(R[:-1] if kapali else R); p, n = s.yuz(R, yon); m = len(R); g = lambda x: (np.roll(x, -1, 0) - np.roll(x, 1, 0)) if kapali else np.gradient(x, axis=0); t = unit(g(p)); b = unit(np.cross(n, t)); p = p + n * pay
        # köşede genişlik korunur
        d0, d1 = (unit(p - np.roll(p, 1, 0)), unit(np.roll(p, -1, 0) - p)) if kapali else (unit(np.vstack([p[1:2] - p[:1], p[1:] - p[:-1]])), unit(np.vstack([p[1:] - p[:-1], p[-1:] - p[-2:-1]]))); c = np.clip((unit(d0 + d1) * d0).sum(1), .5, 1)[:, None]; b = b / c
        K = {'bombe': [(-.5, 0., -.8), (0, 1., 0), (.5, 0., .8)], 'genis': [(-.5, 0., -.6), (-.34, 1., -.2), (.34, 1., .2), (.5, 0., .6)], 'duz': [(-.5, 1., 0), (.5, 1., 0)]}[tur]
        V = np.concatenate([p + b * w * x + n * kalk * y for x, y, _ in K]); N = np.concatenate([unit(n + unit(b) * e) for _, _, e in K]); T = []
        for i in range(m if kapali else m - 1):
            j = (i + 1) % m
            for k in range(len(K) - 1): T += [(k * m + i, k * m + j, (k + 1) * m + j), (k * m + i, (k + 1) * m + j, (k + 1) * m + i)]
        return s.ekle(M._outward(V, N, np.array(T)), mat, sim, kad, 'şerit')
    def levha(s, P2, yon, mat, kalk=.003, kad=(None, 0, 0), ic=.12, sim=True):
        """Yüzeye oturan düz ya da az kavisli pano (çokgen)."""
        import mapbox_earcut as ec
        P2 = np.asarray(P2, float); lo, hi = P2.min(0), P2.max(0); g = np.stack(np.meshgrid(*[np.arange(lo[k] + ic / 2, hi[k], ic) for k in (0, 1)], indexing='ij'), -1).reshape(-1, 2); g = g[cok(P2)(g[:, 0], g[:, 1]) < -ic * .35] if len(g) else g
        if len(g):
            from scipy.spatial import Delaunay
            Q = np.vstack([P2, g]); T = Delaunay(Q).simplices; T = T[cok(P2)(*Q[T].mean(1).T) < 0]
        else: Q = P2; T = ec.triangulate_float64(P2, np.array([len(P2)], np.uint32)).reshape(-1, 3).astype(int)
        p, n = s.yuz(Q, yon); return s.ekle(M._outward(p + n * kalk, n, T), mat, sim, kad, 'levha')
    def kutu(s, x0, x1, y0, y1, z0, z1, mat, r=.0, sim=True, kad=(None, 0, 0), R=None, o=None, atla=''):
        """Pahlı kutu (r: pah). atla: çizilmeyecek yüzler: f ön, k arka, l sol, r sağ, t üst, b alt."""
        c, e = A(x0 + x1, y0 + y1, z0 + z1) / 2, A(x1 - x0, y1 - y0, z1 - z0) / 2; V, N, T = [], [], []
        def dort(P, n):
            i = len(V); V.extend(P); N.extend([n] * 4); T.extend([(i, i + 1, i + 2), (i, i + 2, i + 3)])
        for ax in range(3):
            for sg in (1, -1):
                if 'lrtbfk'[ax * 2 + (sg < 0)] in atla: continue
                n = np.zeros(3); n[ax] = sg; u, v = (ax + 1) % 3, (ax + 2) % 3; P = []
                for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1)): p = np.zeros(3); p[ax] = sg * e[ax]; p[u], p[v] = a * (e[u] - r), b * (e[v] - r); P.append(p)
                dort(P, n)
        if r:
            for ax in range(3):
                u, v = (ax + 1) % 3, (ax + 2) % 3
                for a in (1, -1):
                    for b in (1, -1):
                        n = np.zeros(3); n[u], n[v] = a, b; P = []
                        for q, w in ((-1, 0), (1, 0), (1, 1), (-1, 1)): p = np.zeros(3); p[ax] = q * (e[ax] - r); p[u] = a * (e[u] - (r if w else 0)); p[v] = b * (e[v] - (0 if w else r)); P.append(p)
                        dort(P, unit(n))
        V, N = np.array(V), np.array(N); V, N, T = M._outward(V, N, np.array(T))
        if R is not None: V, N = V @ np.asarray(R).T, N @ np.asarray(R).T
        return s.ekle((V + (c if o is None else np.asarray(o, float)), N, T), mat, sim, kad, 'kutu')
    def boru(s, P, r, mat, seg=6, n=None, sim=True, kad=(None, 0, 0), kapak=False): return s.ekle(M.sweep(P, r, seg, n, caps=kapak), mat, sim, kad, 'boru')
    def torna(s, prof, a, ek, mat, seg=14, sim=True, kad=(None, 0, 0), crease=35): return s.ekle(M.lathe(prof, a, ek, seg, crease), mat, sim, kad, 'torna')
    def tampon(s, yol, kesit, mat, kad=(None, 60, 24), sim=True):
        """Tampon: kesit [(dışa, yukarı)] plan yolunda [(x, z)] sürülür; yol x = 0'dan dışa ve arkaya gider."""
        yol = np.asarray(yol, float); t = unit(np.gradient(yol, axis=0)); d = np.stack([-t[:, 1], t[:, 0]], 1); d *= np.sign((d * (yol - A(0, 0))).sum(1))[:, None]; K = np.asarray(kesit, float); q, nn, E = M._crease(K, False, 38); m = len(yol); k = len(q); V, N, T = [], [], []
        d0, d1 = unit(np.vstack([yol[1:2] - yol[:1], yol[1:] - yol[:-1]])), unit(np.vstack([yol[1:] - yol[:-1], yol[-1:] - yol[-2:-1]])); c = np.clip((unit(d0 + d1) * d0).sum(1), .6, 1)
        for i in range(m): V.append(np.stack([yol[i, 0] + d[i, 0] * q[:, 0] / c[i], q[:, 1], yol[i, 1] + d[i, 1] * q[:, 0] / c[i]], 1)); N.append(np.stack([d[i, 0] * nn[:, 0], nn[:, 1], d[i, 1] * nn[:, 0]], 1))
        for i in range(m - 1):
            for a, b in E: T += [(i * k + a, i * k + b, (i + 1) * k + b), (i * k + a, (i + 1) * k + b, (i + 1) * k + a)]
        V, N = np.vstack(V), np.vstack(N); u = len(V); V, N = np.vstack([V, V[-k:]]), np.vstack([N, np.tile([t[-1, 0], 0, t[-1, 1]], (k, 1))]); T += [(u, u + i, u + i + 1) for i in range(1, k - 1)]; return s.ekle(M._outward(V, N, np.array(T)), mat, sim, kad, 'tampon')
    # -- tekerlek (merkezde, dışı +x)
    def tekerlek(s, r, w, jr, yer, tur='celik', kapak='krom', yarim=False):
        """r yarıçap, w lastik genişliği, jr jant yarıçapı; yer: [(x dış yüz, z)...] sol taraf. yarim: ortadaki teker (scooter); iki yarısı aynadan gelir."""
        h = w / 2; X = A(1, 0, 0); O = A(0, 0, 0); T = s.teker
        def don(prof, mat, seg, p1=None, s1=0, p2=None, s2=0): T.append(dict(ag=M.lathe(prof, O, X, seg, 32), alt=[M.lathe(q, O, X, n, 40) if q else None for q, n in ((p1, s1), (p2, s2))], mat=mat))
        don(([(r * 1.01, 0)] if yarim else [(r * .93, -h), (r, -h * .60)]) + [(r, h * .60), (r * .94, h * .97), (jr * 1.07, h * .95), (jr, h * .80)], 'lastik', 22, [(r, 0) if yarim else (r * .97, -h), (r, h * .3), (r * .95, h), (jr, h * .9)], 12, [(r, 0 if yarim else -h), (r, h * .9), (jr, h)], 8)
        renk = 'jant' if tur == 'celik' else kapak; don_ = [(jr, h * .82), (jr * .93, h * .60), (jr * .80, h * .34), (jr * .60, h * .50), (jr * .32, h * .54)] if tur == 'celik' else [(jr, h * .84), (jr * .95, h * .92), (jr * .74, h * .74), (jr * .40, h * .90), (0, h * .95)]
        don(don_, renk, 16, [(jr, h * .85), (jr * .8, h * .42), (0, h * .75)], 9, [(jr, h * .98), (0, h * .8)], 8); n, a_, d_, e_ = (8, .715, .40, .085) if tur == 'celik' else (10, .80, .78, .07); q = []
        for i in range(n): f = i / n * 2 * np.pi; c, d = np.cos(f), np.sin(f); u, v = A(0, c, d), A(0, -d, c); C = u * jr * a_ + X * (h * d_ + .004); q.append((np.array([C + (u * a + v * b) * jr * e_ for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]), np.tile(X, (4, 1)), np.array([(0, 1, 2), (0, 2, 3)])))
        T.append(dict(ag=M._outward(*M.join(*q)), alt=[None, None], mat='delik'))
        if tur == 'celik': don([(jr * .33, h * .52), (jr * .31, h * .72), (0, h * .84)], kapak, 10)
        s.dingil = [(0 if yarim else x - h, r, z) for x, z in yer]; s.bilgi['r'] = r; return s
    # -- pişirme
    def bitir(s):
        """Kademeleri kurar ve gölgeler -> [{V, N, T, m, s, sim}] kademe başına iki öbek (simetrik, tek) + tekerlek."""
        t0 = time.time(); K = []; ort = []
        for p in s.P:
            if p['ad'] not in ('gövde', 'tampon', 'kasa'): continue  # küçük parçaların gölgesi geniş panellere yayılmasın
            ort.append((p['V'], p['T'])); ort += [(p['V'] * [-1, 1, 1], p['T'][:, ::-1])] if p['sim'] else []
        for x, y, z in s.dingil:
            for g in (1, -1):
                for q in s.teker:
                    if q['ag'] is not None: v, _, t = q['ag']; ort.append((v * [g, 1, 1] + [g * x, y, z], t if g > 0 else t[:, ::-1]))
        k = np.cumsum([0] + [len(v) for v, _ in ort]); X = isik(np.vstack([v for v, _ in ort]), np.vstack([t + a for (_, t), a in zip(ort, k)]))
        def golge(V, N, rays=96, reach=.55):
            """Her köşeye aynı yön demeti: komşu köşeler arasında gürültü olmaz, geniş panelde leke görünmez."""
            o = V + N * .006; acc = np.zeros(len(V)); i_ = np.arange(rays) + .5; y_ = 1 - 2 * i_ / rays; f_ = i_ * 2.399963; U = np.stack([np.cos(f_) * np.sqrt(1 - y_ ** 2), y_, np.sin(f_) * np.sqrt(1 - y_ ** 2)], 1)
            for u_ in U:
                d = unit(N + u_ * .99); loc, i, _ = X.intersects_location(o, d, multiple_hits=False); r = np.full(len(V), 9.); r[i] = np.linalg.norm(loc - o[i], axis=1); y = np.where(d[:, 1] < -1e-3, -o[:, 1] / np.minimum(d[:, 1], -1e-3), 9.); acc += np.maximum(np.clip(1 - r / reach, 0, 1), .62 * np.clip(1 - np.maximum(y, 0) / reach, 0, 1))
            return np.clip(1 - .86 * (acc / rays) ** .9, .1, 1)
        for lv in range(3):
            G = {True: [], False: []}
            for p in s.P:
                b = p['kad'][lv]
                if b == 0: continue
                if 'L' in p: G[p['sim']].append(p['L'][lv]); continue
                V, N, T, m = p['V'], p['N'], p['T'], p['m']
                if b is not None and len(T) > b: T = azalt(V, N, T, b, .02)
                u, q = np.unique(T, return_inverse=True); V, N, T, m = V[u], N[u], q.reshape(-1, 3), m[u]
                G[p['sim']].append((V, N, T, m))
            out = {}
            for sim, L in G.items():
                if not L: continue
                k = np.cumsum([0] + [len(g[0]) for g in L]); V, N, T, m = np.vstack([g[0] for g in L]), np.vstack([g[1] for g in L]), np.vstack([g[2] + a for g, a in zip(L, k)]), np.concatenate([g[3] for g in L]); g_ = golge(V, N); kr, cm, by = m == MID['krom'], (m == MID['cam']) | (m == MID['yansi']), (m == MID['boya']) | (m == MID['boya2']); g_ = np.where(by, g_ * (.74 + .26 * yumusak(.22, .95, V[:, 1])), g_); g_ = np.where(kr, np.clip(g_, .55, 1) * (.34 + .66 * yumusak(-.25, .75, N[:, 1])), np.where(cm, np.clip(g_, .7, 1) * (.62 + .9 * np.clip(N[:, 1], 0, .42)), g_)); out['sim' if sim else 'tek'] = dict(V=V, N=N, T=T, m=m, s=np.clip(g_, 0, 1))
            L = []
            for q in s.teker:
                g = q['ag'] if lv == 0 else q['alt'][lv - 1]
                if g is not None: L.append((g[0], g[1], g[2], np.full(len(g[0]), MID[q['mat']])))
            if L: k = np.cumsum([0] + [len(g[0]) for g in L]); V, N, T, m = np.vstack([g[0] for g in L]), unit(np.vstack([g[1] for g in L])), np.vstack([g[2] + a for g, a in zip(L, k)]), np.concatenate([g[3] for g in L]); r = np.hypot(V[:, 1], V[:, 2]); out['teker'] = dict(V=V, N=N, T=T, m=m, s=np.clip(.55 + .45 * np.clip(N[:, 0], 0, 1), 0, 1))
            K.append(out)
        if '--dok' in sys.argv: c = {}; [c.__setitem__(p['ad'], c.get(p['ad'], 0) + len(p['T'] if p['kad'][0] is None else p['T'][:p['kad'][0]]) * (2 if p['sim'] else 1)) for p in s.P]; print('  ', c, 'teker', sum(len(q['ag'][2]) for q in s.teker))
        say = [sum(len(o[g]['T']) * (2 if g == 'sim' else 2 * len(s.dingil) if g == 'teker' else 1) for g in o) for o in K]; print(f'{s.ad:9s} üçgen {say}  {time.time() - t0:.1f} s', flush=True); return K


# ---------------------------------------------------------------- ortak biçimler
def davlumbaz(d, p, tek_, W, ra, dudak=.020, ic=.24):
    """Çamurluk boşluğu ve kabarık dudağı. tek_: teker merkezleri [(z, y)]."""
    x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    for cz, cy in tek_:
        r = np.hypot(z - cz, y - cy); d = S.smin(d, smax(smax(smax(np.abs(r - ra - .010) - .020, x - W(y, z) - dudak * .5, .012), W(y, z) - .05 - x, .0), cy + .02 - y, .01), .018); d = smax(d, -np.maximum(r - ra, (W(y, z) - ic) - x), .006)
    return d
def govde_alani(alt, ust, W, Wu, kose=.040, kose2=.045, tepe=.05, on=.06, arka=.05, zo=.3, ek=None, k=.012):
    """Alt gövde + kabin. alt/ust: yan görünüş (z, y) çokgenleri; W(y, z), Wu(y, z): yarı genişlik; tepe: tavan bombesi; on/arka: ön ve arka camın plan kavisi."""
    a, u = cok(alt), cok(ust)
    def f(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; q = x ** 2; zz = z + q * on * yumusak(zo - .1, zo + .5, z) - q * arka * yumusak(zo - .2, zo - .9, z)
        d1 = smax(a(zz, y + q * .020 * yumusak(.6, .9, y)), (x - W(y, z)) * .985, kose); d2 = smax(u(zz, y + q * tepe), (x - Wu(y, z)) * .95, kose2); d = S.smin(d1, d2, k); return d if ek is None else ek(d, p)
    return S.S(f, [-1.12, .1, -2.75], [1.12, 2.6, 2.8])
def hat(w0, y0, alt=(.09, .10), ust=(.045, .30)):
    """Yan kesit: y0'da keskin karakter çizgisi olan yarı genişlik."""
    return lambda y: w0 - np.where(y < y0, alt[0] * (y0 - y) + alt[1] * (y0 - y) ** 2, ust[0] * (y - y0) + ust[1] * (y - y0) ** 2)
def hat_bolge(y0): return ('boya2', lambda V: y0 - V[:, 1], None, 1)
def yan_sec(ymin=0.): return lambda C, F: (F[:, 0] > .5) & (C[:, 1] > ymin)
def on_sec(z): return lambda C, F: (F[:, 2] > .45) & (C[:, 2] > z)
def arka_sec(z): return lambda C, F: (F[:, 2] < -.45) & (C[:, 2] < z)
def _bolge(P, yon, g): g.P, g.yon = P, yon; return g
def g_yan(P): c = cok(P); return _bolge(P, 'yan', lambda V: c(V[:, 2], V[:, 1]))
def g_on(P): c = cok(P); return _bolge(P, 'on', lambda V: c(np.abs(V[:, 0]), V[:, 1]))
def g_cember(cz, cy, r): return lambda V: np.hypot(V[:, 2] - cz, V[:, 1] - cy) - r


# ---------------------------------------------------------------- sahin: köşeli yerli sedan
def sahin():
    W0 = .815; H = hat(W0, .70)
    def W(y, z): return H(y) - .055 * yumusak(1.25, 2.12, z) ** 1.5 - .045 * yumusak(-1.45, -2.12, z) ** 1.5
    def Wu(y, z): return .752 - (y - .93) * .37 - .02 * yumusak(-.5, -1.3, z)
    alt = yuvar([(1.88, .215, .03), (2.030, .30, .03), (2.062, .50, .02), (2.055, .775, .035), (1.50, .872, .4), (.90, .918, .2), (-1.20, .945, .2), (-1.93, .925, .045), (-2.045, .84, .035), (-2.062, .52, .02), (-2.02, .31, .03), (-1.86, .215, .03)])
    ust = yuvar([(.955, .88), (.905, .925), (.305, 1.372, .11), (-.20, 1.398, .5), (-.745, 1.388, .13), (-1.262, .925), (-1.30, .88), (-1.0, .7), (.7, .7)]); tk = [(1.28, .29), (-1.24, .29)]
    s = Arac('sahin', govde_alani(alt, ust, W, Wu, .036, .045, .055, .055, .05, .2, lambda d, p: davlumbaz(d, p, tk, W, .345)))
    cam1 = yuvar([(.715, .972), (.340, 1.290), (-.285, 1.306), (-.285, .972)], .028, 3); cam2 = yuvar([(-.345, .972), (-.345, 1.306), (-.690, 1.294), (-1.020, .980)], .028, 3); on = yuvar([(-.6, .972), (.655, .972), (.535, 1.322), (-.6, 1.322)], .05, 3); ar = yuvar([(-.6, .990), (.635, .990), (.520, 1.322), (-.6, 1.322)], .05, 3)
    far, izg, sin = dik(.448, .712, .558, .732), dik(-.5, .442, .558, .732), dik(.722, .90, .565, .725, .01); st1, st2, st3 = dik(.655, .95, .594, .781), dik(.500, .649, .594, .781), dik(.427, .494, .594, .781)
    s.govde([hat_bolge(.70), ('karanlik', g_cember(1.28, .29, .349), None), ('karanlik', g_cember(-1.24, .29, .349), None), ('siyah', lambda V: V[:, 1] - .285, lambda C, F: C[:, 1] < .5), ('cam', g_yan(cam1), yan_sec(.9), 2), ('cam', g_yan(cam2), yan_sec(.9), 2), ('cam', g_on(on), lambda C, F: (F[:, 2] > .3) & (C[:, 1] > .93) & (C[:, 2] > .2), 2), ('cam', g_on(ar), lambda C, F: (F[:, 2] < -.3) & (C[:, 1] > .95) & (C[:, 2] < -.6), 2),
             ('farcam', g_on(far), on_sec(1.9)), ('siyah', g_on(izg), on_sec(1.9)), ('sinyal', g_on(sin), on_sec(1.86)), ('sinyal', g_on(st1), arka_sec(-1.86)), ('stop', g_on(st2), arka_sec(-1.9)), ('geri', g_on(st3), arka_sec(-1.9))], (720, 280, 150))
    for P in (cam1, cam2): s.serit(P, 'yan', .020, 'krom', .006, True, adim=.3)
    s.serit(np.vstack([[0, .972], on[on[:, 0] > 0], [0, 1.322]]), 'on', .024, 'siyah', .005, adim=.3); s.serit(np.vstack([[0, .990], ar[ar[:, 0] > 0], [0, 1.322]]), 'arka', .024, 'siyah', .005, adim=.3)
    s.serit([(.44, .985), (.44, 1.205)], 'yan', .016, 'siyah', .004); s.serit([(-.80, .985), (-.80, 1.200)], 'yan', .016, 'siyah', .004)
    s.serit([(.815, .955), (.555, 1.150), (.315, 1.332), (-.20, 1.352), (-.695, 1.342), (-.93, 1.150), (-1.125, .968)], 'yan', .014, 'krom', .008, adim=.5)  # yağmur oluğu
    ince = dict(w=.0065, mat='delik', kalk=.0018, tur='duz', adim=.11)
    s.serit([(.700, .295), (.700, .80), (.735, .955)], 'yan', **ince); s.serit([(-.315, .295), (-.315, .955)], 'yan', **ince); s.serit([(-.80, .295), (-.82, .50), (-.95, .68), (-1.02, .80), (-1.06, .955)], 'yan', **ince); s.serit([(.70, .310), (-.80, .310)], 'yan', **ince)
    s.serit([(.655, .965), (.665, 1.4), (.655, 1.985)], 'ust', **ince); s.serit([(0, 1.995), (.655, 1.985)], 'ust', **ince); s.serit([(.60, -1.33), (.625, -1.93)], 'ust', **ince); s.serit([(0, -1.335), (.60, -1.33)], 'ust', **ince)
    for a, b in ((.90, -.86), (1.98, 1.66), (-1.62, -1.98)): s.serit([(a, .545), (b, .545)], 'yan', .042, 'siyah', .012, adim=.45, tur='genis'); s.serit([(a, .545), (b, .545)], 'yan', .009, 'krom', .0135, adim=.45, tur='duz')
    for z in (-.235, -.93): p, n = s.yuz([(z, .815)], 'yan'); x = p[0, 0]; s.kutu(x - .004, x + .020, .803, .828, z - .055, z + .075, 'krom', .006, atla='r')
    # Izgara: yatay çıtalar, krom çerçeve; far bilezikleri
    for y in np.linspace(.588, .702, 5): s.kutu(0, .43, y - .0045, y + .0045, 2.050, 2.064, 'gri', atla='rkl')
    s.serit(np.vstack([[0, .558], [.440, .558], [.712, .558], [.712, .732], [.440, .732], [0, .732]]), 'on', .013, 'krom', .007, adim=.5); s.serit([(.445, .562), (.445, .728)], 'on', .012, 'krom', .007); s.torna([(.030, 0), (.028, .008), (0, .010)], A(0, .645, 2.062), (0, 0, 1), 'krom', 10, sim=False)
    s.levha(daire(.580, .645, .066, 10), 'on', 'far', .003)
    s.serit([(.755, .592), (.425, .592), (.425, .783), (.755, .783)], 'arka', .010, 'krom', .005, adim=.5)
    # Tamponlar: krom sac + lastik kuşak + dikme
    ks = [(-.03, .335), (.0, .325), (.026, .345), (.030, .40), (.026, .455), (.0, .475), (-.03, .465)]; y1 = [(0, 2.088), (.45, 2.086), (.70, 2.072), (.795, 2.035), (.832, 1.965), (.838, 1.66)]; y2 = [(0, -2.108), (.45, -2.106), (.70, -2.094), (.795, -2.055), (.832, -1.985), (.838, -1.62)]
    for y in (y1, y2): s.tampon(y, ks, 'krom', (None, 26, 12)); s.tampon(y, [(.024, .378), (.040, .384), (.040, .420), (.024, .426)], 'siyah', (None, 0, 0))
    for z0, z1 in ((2.09, 2.134), (-2.154, -2.11)): s.kutu(.36, .42, .325, .50, z0, z1, 'siyah', .010)
    # Ayna, silecek, anten, egzoz, bagaj kilidi
    p, _ = s.yuz([(.62, .985)], 'yan'); x = p[0, 0]; s.kutu(x + .035, x + .165, .985, 1.075, .605, .655, 'siyah', .014); s.kutu(x + .045, x + .155, .995, 1.065, .600, .604, 'cam', atla='flrtb'); s.kutu(x - .01, x + .05, .975, 1.005, .61, .645, 'siyah', atla='r')
    for x0, x1 in ((.06, .50), (-.52, -.08)): q, n = s.yuz([(x0, .952), (x1, .990)], 'on'); s.boru([q[0] + n[0] * .014, q[1] + n[1] * .012], .006, 'siyah', 4, sim=False)
    q, n = s.yuz([(.60, .74)], 'ust'); s.boru([q[0], q[0] + [.02, .62, -.16]], .0035, 'krom', 4, sim=False); s.boru([(-.42, .27, -1.70), (-.42, .265, -2.10)], .022, 'gri', 8, sim=False, kapak=True); s.torna([(.016, 0), (.014, .008), (0, .009)], A(0, .70, -2.058), (0, 0, -1), 'krom', 8, sim=False)
    s.levha(dik(-1.62, -1.50, .70, .81, .012), 'yan', 'boya', .003, sim=True); s.serit(dik(-1.62, -1.50, .70, .81, .012), 'yan', .005, 'delik', .0036, True, 'duz')
    return s.tekerlek(.29, .175, .175, [(W0 - .012, 1.28), (W0 - .012, -1.24)], 'celik')


# ---------------------------------------------------------------- hatch: küçük, yuvarlak hatlı üç kapılı
def hatch():
    W0 = .785; H = hat(W0, .66, (.08, .12), (.05, .34))
    def W(y, z): return H(y) - .085 * yumusak(.95, 1.80, z) ** 1.6 - .055 * yumusak(-1.0, -1.82, z) ** 1.6
    def Wu(y, z): return .728 - (y - .95) * .30 - .015 * yumusak(-.6, -1.5, z)
    alt = yuvar([(1.60, .215, .05), (1.705, .32, .05), (1.745, .52, .05), (1.715, .775, .10), (1.36, .885, .35), (.95, .950, .2), (-1.30, 1.0, .2), (-1.63, .965, .07), (-1.735, .82, .08), (-1.755, .50, .05), (-1.70, .32, .05), (-1.58, .215, .05)])
    ust = yuvar([(1.02, .90), (.965, .945), (.235, 1.462, .16), (-.35, 1.502, .8), (-1.165, 1.480, .15), (-1.600, .985), (-1.64, .92), (-1.3, .7), (.8, .7)]); tk = [(1.08, .30), (-1.10, .30)]
    s = Arac('hatch', govde_alani(alt, ust, W, Wu, .070, .070, .060, .085, .060, .15, lambda d, p: davlumbaz(d, p, tk, W, .352, .024), .02))
    cam1 = yuvar([(.700, .995), (.262, 1.372), (-.425, 1.396), (-.425, .998)], .045, 3); cam2 = yuvar([(-.490, 1.0), (-.490, 1.396), (-1.055, 1.376), (-1.290, 1.030)], .055, 3); on = yuvar([(-.6, .998), (.630, .998), (.515, 1.402), (-.6, 1.402)], .07, 3); ar = yuvar([(-.6, 1.040), (.590, 1.040), (.500, 1.392), (-.6, 1.392)], .07, 3)
    izg = dik(-.5, .385, .600, .712, .02)
    s.govde([hat_bolge(.66), ('karanlik', g_cember(1.08, .30, .356), None), ('karanlik', g_cember(-1.10, .30, .356), None), ('siyah', lambda V: V[:, 1] - .280, lambda C, F: C[:, 1] < .5), ('cam', g_yan(cam1), yan_sec(.9), 2), ('cam', g_yan(cam2), yan_sec(.9), 2), ('cam', g_on(on), lambda C, F: (F[:, 2] > .3) & (C[:, 1] > .95) & (C[:, 2] > .15), 2), ('cam', g_on(ar), lambda C, F: (F[:, 2] < -.3) & (C[:, 1] > .99) & (C[:, 2] < -1.0), 2),
             ('farcam', g_on(daire(.525, .655, .092, 14)), on_sec(1.5)), ('siyah', g_on(izg), on_sec(1.5))], (740, 280, 150), ger=.6)
    for P in (cam1, cam2): s.serit(P, 'yan', .024, 'siyah', .006, True, adim=.3)
    s.serit(np.vstack([[0, .998], on[on[:, 0] > 0], [0, 1.402]]), 'on', .028, 'siyah', .006, adim=.3); s.serit(np.vstack([[0, 1.040], ar[ar[:, 0] > 0], [0, 1.392]]), 'arka', .026, 'siyah', .006, adim=.3)
    ince = dict(w=.0065, mat='delik', kalk=.0018, tur='duz', adim=.11)
    s.serit([(.665, .300), (.690, .55), (.715, .80), (.745, .955)], 'yan', **ince); s.serit([(-.458, .300), (-.458, .985)], 'yan', **ince); s.serit([(.665, .308), (-.458, .308)], 'yan', **ince)
    s.serit([(.560, 1.0), (.585, 1.35), (.520, 1.60), (.0, 1.665)], 'ust', **ince); s.serit([(.0, .560), (.530, .560), (.530, .90), (.600, 1.00)], 'arka', **ince)
    s.serit([(.70, .505), (-.72, .505)], 'yan', .030, 'siyah', .011, adim=.45, tur='genis')
    p, _ = s.yuz([(-.345, .845)], 'yan'); x = p[0, 0]; s.kutu(x - .004, x + .020, .832, .858, -.400, -.270, 'krom', .006, atla='r')
    # Yuvarlak farlar: krom bilezik, içte yansıtıcı; altında sinyal; krom bıyıklı ızgara
    s.serit(daire(.525, .655, .094, 14), 'on', .020, 'krom', .012, True, adim=.5); s.levha(daire(.525, .655, .056, 9), 'on', 'far', .004); s.levha(dik(.475, .585, .505, .536), 'on', 'sinyal', .006); s.serit(np.vstack([[0, .600], [.385, .600], [.385, .712], [0, .712]]), 'on', .011, 'krom', .006, adim=.5)
    for y in (.637, .675): s.serit([(0, y), (.375, y)], 'on', .010, 'krom', .008, adim=.4)
    for y0, y1, m_ in ((.742, .818, 'sinyal'), (.638, .738, 'stop'), (.588, .634, 'geri')): s.levha(dik(.560, .668, y0, y1), 'arka', m_, .010, kad=(None, None, 0))
    s.serit(dik(.551, .677, .580, .826), 'arka', .014, 'siyah', .012, True, adim=.5)
    ks = [(-.03, .325), (.0, .315), (.030, .335), (.036, .39), (.030, .445), (.0, .462), (-.03, .455)]; y1 = [(0, 1.756), (.38, 1.752), (.60, 1.722), (.735, 1.640), (.790, 1.52), (.800, 1.44)]; y2 = [(0, -1.776), (.38, -1.772), (.60, -1.742), (.735, -1.660), (.790, -1.54), (.800, -1.46)]
    for y in (y1, y2): s.tampon(y, ks, 'siyah', (None, 26, 12)); s.serit  # plastik tampon
    # Açılır bez tavan, ayna, silecek, anten, egzoz
    s.levha(yuvar([(-.02, .02), (.42, .02), (.42, -.62), (-.02, -.62)], .04, 3), 'ust', 'siyah', .010, ic=.3); s.serit([(0, .03), (.43, .03), (.43, -.63), (0, -.63)], 'ust', .020, 'siyah', .016, adim=.4)
    p, _ = s.yuz([(.56, 1.005)], 'yan'); x = p[0, 0]; s.kutu(x + .03, x + .155, 1.005, 1.090, .545, .600, 'siyah', .016); s.kutu(x - .01, x + .05, .995, 1.025, .55, .59, 'siyah', atla='r')
    for x0, x1 in ((.04, .46), (-.48, -.06)): q, n = s.yuz([(x0, .980), (x1, 1.016)], 'on'); s.boru([q[0] + n[0] * .014, q[1] + n[1] * .012], .006, 'siyah', 4, sim=False)
    q, n = s.yuz([(-.22, .16)], 'ust'); s.boru([q[0], q[0] + [0, .34, -.20]], .0035, 'siyah', 4, sim=False); s.boru([(.40, .27, -1.45), (.40, .26, -1.80)], .020, 'gri', 8, sim=False, kapak=True); q, n = s.yuz([(-.10, 1.055), (.24, 1.075)], 'arka'); s.boru([q[0] + n[0] * .014, q[1] + n[1] * .012], .006, 'siyah', 4, sim=False)
    return s.tekerlek(.30, .165, .178, [(W0 - .010, 1.08), (W0 - .010, -1.10)], 'kapak', 'jant')


# ---------------------------------------------------------------- kamyonet: tek kabinli, kasasında sebze meyve
def meyve_kasasi(s, x, z, y0, mat, r, nx, nz, seed):
    """Açık tahta kasa ve üstünde meyve tepesi."""
    w, d, h = .29, .21, .20
    for sx in (1, -1): [s.kutu(x + sx * w - .009, x + sx * w + .009, y0 + a, y0 + a + .072, z - d, z + d, 'kasa', sim=False, atla='bfk', kad=(None, 6 if a else 0, 0)) for a in (.012, .118)]
    for sz in (1, -1): [s.kutu(x - w, x + w, y0 + a, y0 + a + .072, z + sz * d - .009, z + sz * d + .009, 'kasa', sim=False, atla='blr', kad=(None, 6 if a else 0, 0)) for a in (.012, .118)]
    s.kutu(x - w + .01, x + w - .01, y0 + h - .035, y0 + h - .030, z - d + .01, z + d - .01, mat, sim=False, atla='bfklr', kad=(None, None, 0)); g = np.random.default_rng(seed); V, N, T = [], [], []
    for i in range(nx):
        for k in range(nz):
            c = A(x + (i - (nx - 1) / 2) * (2 * w - .05) / nx + g.uniform(-.006, .006), y0 + h - .030 + r * .35 + .035 * (1 - abs(2 * i / max(nx - 1, 1) - 1) * abs(2 * k / max(nz - 1, 1) - 1)), z + (k - (nz - 1) / 2) * (2 * d - .04) / nz + g.uniform(-.006, .006)); b = len(V); a = g.uniform(0, 6)
            P = [A(0, 1, 0)] + [A(np.cos(a + q * 1.2566) * .78, .62, np.sin(a + q * 1.2566) * .78) for q in range(5)] + [A(np.cos(a + q * 1.2566 + .63), -.05, np.sin(a + q * 1.2566 + .63)) for q in range(5)]; V += [c + p * r for p in P]; N += [unit(p) for p in P]; T += [(b, b + 1 + q, b + 1 + (q + 1) % 5) for q in range(5)] + [t for q in range(5) for t in ((b + 1 + q, b + 6 + q, b + 1 + (q + 1) % 5), (b + 6 + q, b + 6 + (q + 1) % 5, b + 1 + (q + 1) % 5))]
    s.ekle(M._outward(np.array(V), np.array(N), np.array(T)), mat, False, (None, 0, 0), 'meyve')
def kamyonet():
    W0 = .825; H = hat(W0, .80, (.05, .10), (.05, .28))
    def W(y, z): return H(y) - .065 * yumusak(1.40, 2.16, z) ** 1.6
    def Wu(y, z): return .762 - (y - 1.06) * .27
    alt = yuvar([(1.94, .330, .03), (2.055, .42, .03), (2.095, .58, .03), (2.085, .880, .05), (1.75, 1.010, .3), (1.42, 1.062, .2), (.02, 1.085), (-.035, 1.06, .02), (-.035, .330, .02)])
    ust = yuvar([(1.45, 1.02), (1.405, 1.070), (.800, 1.622, .11), (.45, 1.660, .4), (.085, 1.648, .09), (-.020, 1.06), (-.035, 1.0), (.1, .8), (1.3, .8)]); tk = [(1.35, .31)]
    s = Arac('kamyonet', govde_alani(alt, ust, W, Wu, .045, .050, .050, .065, .0, .6, lambda d, p: davlumbaz(d, p, tk, W, .375, .022)))
    cam = yuvar([(1.170, 1.105), (.735, 1.545), (.185, 1.562), (.140, 1.105)], .035, 3); on = yuvar([(-.6, 1.110), (.690, 1.110), (.575, 1.560), (-.6, 1.560)], .05, 3); ar = yuvar([(-.6, 1.180), (.560, 1.180), (.510, 1.530), (-.6, 1.530)], .05, 3); far, izg = dik(.430, .700, .690, .850), dik(-.5, .424, .690, .850)
    s.govde([hat_bolge(.80), ('karanlik', g_cember(1.35, .31, .379), None), ('siyah', lambda V: V[:, 1] - .400, lambda C, F: C[:, 1] < .6), ('cam', g_yan(cam), yan_sec(1.), 2), ('cam', g_on(on), lambda C, F: (F[:, 2] > .3) & (C[:, 1] > 1.07) & (C[:, 2] > .5), 2), ('cam', g_on(ar), lambda C, F: (F[:, 2] < -.5) & (C[:, 1] > 1.1), 2), ('farcam', g_on(far), on_sec(1.9)), ('siyah', g_on(izg), on_sec(1.9)), ('sinyal', g_on(dik(.710, .90, .700, .840)), on_sec(1.86))], (560, 215, 105))
    s.serit(cam, 'yan', .022, 'siyah', .006, True, adim=.3); s.serit(np.vstack([[0, 1.110], on[on[:, 0] > 0], [0, 1.560]]), 'on', .028, 'siyah', .006, adim=.3); s.serit(np.vstack([[0, 1.180], ar[ar[:, 0] > 0], [0, 1.530]]), 'arka', .024, 'siyah', .005, adim=.4); s.serit([(.80, 1.120), (.80, 1.47)], 'yan', .016, 'siyah', .004)
    ince = dict(w=.0065, mat='delik', kalk=.0018, tur='duz', adim=.11); s.serit([(.900, .420), (.910, .75), (1.115, 1.0), (1.155, 1.085)], 'yan', **ince); s.serit([(.100, .420), (.100, 1.075)], 'yan', **ince); s.serit([(.900, .428), (.100, .428)], 'yan', **ince); s.serit([(.675, 1.40), (.665, 1.70), (.620, 2.025), (0, 2.040)], 'ust', **ince)
    p, _ = s.yuz([(.20, .945)], 'yan'); x = p[0, 0]; s.kutu(x - .004, x + .020, .932, .958, .150, .275, 'krom', .006, atla='r')
    for y in (.735, .770, .805): s.kutu(0, .418, y - .006, y + .006, 2.080, 2.098, 'gri', atla='rkl')
    s.serit([(0, .684), (.706, .684), (.706, .856), (0, .856)], 'on', .014, 'krom', .007, adim=.5); s.serit([(.427, .690), (.427, .850)], 'on', .012, 'krom', .007); s.levha(daire(.565, .770, .062, 10), 'on', 'far', .003); s.torna([(.034, -.004), (.031, .008), (0, .012)], A(0, .770, 2.094), (0, .05, 1), 'krom', 10, sim=False)
    # Kasa: içi oyuk kutu, arka teker boşluğu, kaburgalar, ahşap taban
    dis, ic_ = S.box((0, .80, -1.195), (.825, .285, 1.088), r=.014), S.box((0, 1.20, -1.195), (.782, .495, 1.045), r=.008)
    def kasa(p): x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; d = smax(dis(p, 9), -ic_(p, 9), .006); r = np.hypot(z + 1.45, y - .31); d = S.smin(d, smax(smax(np.abs(r - .392) - .018, x - .838, .01), smax(.76 - x, .53 - y, 0), .01), .012); return smax(d, -np.maximum(r - .375, .52 - x), .006)
    k = S.S(kasa, [-.86, .5, -2.30], [.86, 1.10, -.09]); s.govde([('karanlik', g_cember(-1.45, .31, .379), lambda C, F: C[:, 1] < .70), ('ahsap', lambda V: np.maximum(V[:, 1] - .72, V[:, 0] - .79), lambda C, F: (F[:, 1] > .7) & (C[:, 1] < .75) & (C[:, 1] > .69))], (330, 110, 40), k, h=.012, ger=0)
    for y in (.80, .965): s.serit([(-.14, y), (-2.24, y)], 'yan', .040, 'boya', .011, adim=1.1, tur='genis')
    for z in (-.55, -.95, -1.95): s.kutu(.822, .840, .62, 1.07, z - .018, z + .018, 'boya', atla='rb')
    s.kutu(0, .785, 1.072, 1.096, -.150, -.105, 'boya', .006, atla='r'); s.kutu(.775, .838, 1.074, 1.094, -2.283, -.107, 'boya', .006); s.kutu(0, .775, 1.074, 1.094, -2.283, -2.225, 'boya', .006, atla='r')
    for x0, x1, m_ in ((.55, .72, 'stop'), (.44, .54, 'sinyal')): s.kutu(x0, x1, .505, .585, -2.312, -2.270, m_, .008, atla='f')
    s.kutu(.40, .76, .485, .605, -2.285, -2.262, 'siyah', atla='f'); s.kutu(.60, .66, .98, 1.03, -2.296, -2.27, 'krom', atla='f'); s.serit([(.745, .60), (.745, 1.06)], 'arka', **ince); s.kutu(.30, .40, .40, .52, -2.24, -.03, 'karanlik', kad=(None, None, 0), atla='t'); s.kutu(.0, .50, .20, .30, -1.52, -1.38, 'karanlik', atla='r')
    # Kabin arkası demiri, tamponlar, aynalar, çamurluk paspası, depo
    s.boru([(.74, 1.08, -.128), (.74, 1.60, -.128), (.66, 1.665, -.128), (0, 1.665, -.128)], .019, 'siyah', 5); s.boru([(0, 1.38, -.128), (.74, 1.38, -.128)], .012, 'siyah', 4); s.boru([(.34, 1.08, -.128), (.34, 1.665, -.128)], .012, 'siyah', 4)
    ks = [(-.03, .355), (.0, .340), (.032, .355), (.036, .42), (.032, .490), (.0, .505), (-.03, .495)]; s.tampon([(0, 2.134), (.48, 2.130), (.70, 2.105), (.815, 2.045), (.842, 1.95), (.846, 1.78)], ks, 'siyah', (None, 24, 12)); s.boru([(0, .42, -2.352), (.70, .42, -2.352), (.77, .43, -2.300)], .034, 'gri', 6, kapak=True, kad=(None, None, 0)); s.kutu(.44, .48, .40, .52, -2.36, -2.20, 'siyah')
    s.boru([(.77, 1.09, 1.02), (.90, 1.15, 1.03), (.92, 1.30, 1.03), (.77, 1.42, .86)], .009, 'siyah', 4); s.kutu(.850, .985, 1.13, 1.32, 1.005, 1.050, 'siyah', .014); s.kutu(.60, .80, .14, .42, -1.86, -1.846, 'siyah', atla='tb'); s.kutu(.48, .78, .34, .56, -.95, -.30, 'gri', .03)
    for x0, x1 in ((.05, .50), (-.52, -.07)): q, n = s.yuz([(x0, 1.090), (x1, 1.128)], 'on'); s.boru([q[0] + n[0] * .014, q[1] + n[1] * .012], .006, 'siyah', 4, sim=False)
    for q in [(-.42, -.42, 'domates', .058, 4, 3, 1), (.34, -.46, 'portakal', .060, 4, 3, 2), (-.36, -.98, 'karpuz', .115, 2, 2, 3), (.38, -1.02, 'domates', .058, 4, 3, 4), (-.02, -1.62, 'portakal', .060, 4, 3, 5)]: x, z, *r = q; meyve_kasasi(s, x, z, .706, *r)
    return s.tekerlek(.31, .185, .180, [(W0 - .008, 1.35), (W0 - .008, -1.45)], 'celik', 'gri')


# ---------------------------------------------------------------- dolmus: yokuş servisi minibüsü (tavan tabelası ve arka askı dâhil)
ASKI = [(-.62, 1.96), (0., 1.83), (.62, 1.96)]  # HANG (src/world/kit-vehicles.js) ile aynı
def dolmus():
    W0 = 1.0
    def W(y, z): return W0 - np.where(y < .66, .10 * (.66 - y) + .06 * (.66 - y) ** 2, 0) - np.where(y > 1.24, .080 * (y - 1.24) + .035 * (y - 1.24) ** 2, 0) - .115 * yumusak(1.75, 2.66, z) ** 1.6 - .045 * yumusak(-2.25, -2.60, z) ** 1.6
    alt = yuvar([(2.42, .335, .04), (2.565, .42, .04), (2.615, .62, .04), (2.605, .985, .08), (2.40, 1.185, .16), (2.045, 1.275, .10), (1.470, 2.275, .16), (1.05, 2.395, .5), (-2.36, 2.408, .13), (-2.555, 2.0, .3), (-2.588, 1.2, .3), (-2.575, .42, .04), (-2.46, .335, .04)]); a = cok(alt); tk = [(1.62, .36), (-1.60, .36)]
    def f(p): x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; q = x ** 2; d = smax(a(z + q * .085 * yumusak(1.1, 1.9, z) - q * .035 * yumusak(-2.0, -2.6, z), y + q * .055 * yumusak(1.7, 2.3, y)), (x - W(y, z)) * .985, .075); return davlumbaz(d, p, tk, W, .425, .020)
    s = Arac('dolmus', S.S(f, [-1.12, .2, -2.75], [1.12, 2.55, 2.8]), .015); K = lambda P: yuvar(P, .055, 3)
    sofor = K([(1.660, 1.345), (1.300, 2.030), (.985, 2.050), (.985, 1.345)]); yan = [K([(b, 1.345), (b, 2.050), (c, 2.050), (c, 1.345)]) for b, c in ((.905, .115), (.035, -.755), (-.835, -1.625), (-1.705, -2.400))]; on = yuvar([(-.6, 1.380), (.815, 1.380), (.735, 2.145), (-.6, 2.145)], .09, 3); ar = K([(.050, 1.365), (.760, 1.365), (.715, 2.080), (.050, 2.080)]); far, izg = dik(.560, .850, .690, .880), dik(-.6, .552, .690, .880)
    s.govde([('boya2', lambda V: 1.240 - V[:, 1], None, 1), ('karanlik', g_cember(1.62, .36, .429), None), ('karanlik', g_cember(-1.60, .36, .429), None), ('siyah', lambda V: V[:, 1] - .400, lambda C, F: C[:, 1] < .6), ('serit', lambda V: np.maximum(np.abs(V[:, 1] - .760) - .100, np.maximum(V[:, 2] - 1.98, -2.42 - V[:, 2])), lambda C, F: (F[:, 0] > .5), 2), ('sari', lambda V: np.maximum(np.abs(V[:, 1] - .912) - .026, np.maximum(V[:, 2] - 1.98, -2.42 - V[:, 2])), lambda C, F: (F[:, 0] > .5)),
             ('cam', g_yan(sofor), yan_sec(1.3), 2)] + [('cam', g_yan(P), yan_sec(1.3), 2) for P in yan] + [('cam', g_on(on), lambda C, F: (F[:, 2] > .3) & (C[:, 1] > 1.30) & (C[:, 2] > 1.), 2), ('cam', g_on(ar), lambda C, F: (F[:, 2] < -.5) & (C[:, 1] > 1.3), 2), ('farcam', g_on(far), on_sec(2.2)), ('siyah', g_on(izg), on_sec(2.2))], (860, 340, 210))
    for P in [sofor] + yan: s.serit(P, 'yan', .028, 'siyah', .007, True, adim=.5)
    s.serit(np.vstack([[0, 1.380], on[on[:, 0] > 0], [0, 2.145]]), 'on', .034, 'siyah', .007, adim=.4); s.serit(ar, 'arka', .028, 'siyah', .006, True, adim=.5); s.serit([(1.215, 1.36), (1.215, 2.035)], 'yan', .016, 'siyah', .004); s.serit([(0, 1.39), (0, 2.135)], 'on', .018, 'siyah', .006, sim=False, adim=.4)
    ince = dict(w=.008, mat='delik', kalk=.0022, tur='duz', adim=.14); s.serit([(1.120, .420), (1.130, .70), (1.700, 1.12), (1.735, 1.27), (1.330, 2.075), (.950, 2.095), (.950, .420)], 'yan', **ince); s.serit([(1.120, .430), (.950, .430)], 'yan', **ince)
    s.serit([(.920, .420), (.920, 2.095), (.075, 2.095), (.075, .420), (.920, .420)], 'yan', **ince); s.serit([(.05, 1.175), (-2.42, 1.175)], 'yan', .030, 'gri', .012, adim=.8); s.serit([(0, .42), (0, 2.24)], 'arka', **{**ince, 'sim': False}); s.serit([(0, 2.24), (.80, 2.22), (.86, 1.3), (.84, .44)], 'arka', **ince)
    s.serit([(.66, 1.99), (.70, 2.30), (.62, 2.545), (0, 2.565)], 'ust', **ince)
    for z in (1.02, .84): p, _ = s.yuz([(z, 1.085)], 'yan'); x = p[0, 0]; s.kutu(x - .004, x + .022, 1.070, 1.100, z - .065, z + .065, 'krom', .006, atla='r')
    for y in (.730, .765, .800, .835): s.kutu(0, .545, y - .0065, y + .0065, 2.600, 2.624, 'gri', atla='rkl')
    s.serit([(0, .684), (.858, .684), (.858, .886), (0, .886)], 'on', .016, 'krom', .008, adim=.6); s.serit([(.556, .690), (.556, .880)], 'on', .014, 'krom', .008); s.levha(daire(.705, .785, .076, 11), 'on', 'far', .003); s.levha(dik(.60, .84, .600, .655, .01), 'on', 'sinyal', .006); s.torna([(.05, 0), (.045, .012), (0, .016)], A(0, .985, 2.600), (0, .15, 1), 'krom', 12, sim=False)
    for y0, y1, m_ in ((.905, 1.005, 'sinyal'), (.745, .900, 'stop'), (.665, .740, 'geri')): s.levha(dik(.80, .905, y0, y1), 'arka', m_, .006, kad=(None, None, 0))
    s.serit(dik(.792, .913, .657, 1.013), 'arka', .012, 'siyah', .008, True, adim=.5)
    ks = [(-.03, .345), (.0, .330), (.038, .350), (.043, .42), (.038, .500), (.0, .520), (-.03, .510)]; s.tampon([(0, 2.652), (.56, 2.648), (.80, 2.612), (.945, 2.525), (.995, 2.40), (1.002, 2.10)], ks, 'siyah', (None, 28, 12)); s.tampon([(0, -2.618), (.70, -2.614), (.90, -2.585), (.985, -2.50), (1.006, -2.30), (1.008, -2.08)], ks, 'siyah', (None, 28, 12))
    # Aynalar, silecekler, basamak, egzoz, çamurluk paspası
    s.boru([(.93, 1.46, 1.66), (1.10, 1.50, 1.70), (1.12, 1.78, 1.68), (.92, 1.86, 1.40)], .010, 'siyah', 4); s.kutu(1.045, 1.205, 1.44, 1.75, 1.655, 1.705, 'siyah', .016)
    for x0, x1 in ((.06, .66), (-.68, -.08)): q, n = s.yuz([(x0, 1.345), (x1, 1.405)], 'on'); s.boru([q[0] + n[0] * .016, q[1] + n[1] * .014], .008, 'siyah', 4, sim=False)
    s.kutu(-1.06, -.90, .315, .345, .10, .90, 'gri', .008, sim=False); s.boru([(-.55, .30, -2.0), (-.55, .29, -2.66)], .028, 'gri', 8, sim=False, kapak=True); s.kutu(.74, .96, .15, .47, -2.075, -2.055, 'siyah', atla='tb')
    # Tavan: yük rayları, hat tabelasının kutusu
    s.boru([(.715, 2.445, -2.20), (.715, 2.445, .82)], .019, 'siyah', 5, kad=(None, None, 0))
    for z in (-2.12, -1.14, -.16, .74): q, _ = s.yuz([(.715, z)], 'ust'); s.kutu(.695, .735, q[0, 1] - .012, 2.436, z - .025, z + .025, 'siyah', atla='tb'); s.boru([(0, 2.462, z), (.765, 2.462, z)], .013, 'siyah', 4)
    s.kutu(-.66, .66, 2.36, 2.73, .925, 1.015, 'tabela', .010, sim=False, kad=(None, 12, 12))
    # Arka bisiklet askısı: ölçüler HANG ile aynı
    s.boru([(.55, .50, -2.57), (.55, .50, -2.96)], .026, 'siyah', 6); s.boru([(.55, .46, -2.965), (.55, 2.00, -2.980)], .026, 'siyah', 6, kapak=True, kad=(None, None, 0)); s.boru([(.55, 1.94, -2.55), (.55, 1.94, -2.98)], .020, 'siyah', 5); s.boru([(0, 1.90, -3.0), (.95, 1.90, -3.0)], .026, 'siyah', 6, kapak=True, kad=(None, None, 0)); s.boru([(0, .95, -3.02), (.95, .95, -3.02)], .022, 'siyah', 6, kapak=True, kad=(None, None, 0))
    for x, y in ASKI:
        for e in (-.07, .07): s.boru([(x + e, 1.90, -3.0), (x + e, y - .045, -2.985), (x + e, y - .012, -2.885)], .012, 'siyah', 5, sim=False, kapak=True)
    return s.tekerlek(.36, .20, .205, [(W0 - .012, 1.62), (W0 - .012, -1.60)], 'celik', 'gri')


# ---------------------------------------------------------------- scooter
def scooter():
    from scipy.interpolate import PchipInterpolator
    def f(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; E = lambda c, r: S.ellipsoid(c, r).fn(np.stack([x, y, z], 1)); r1, r2 = np.hypot(z - .580, y - .215), np.hypot(z + .560, y - .215)
        # arka gövde: tek akışkan damla (en, tavan ve karın eğrileri z boyunca)
        K = lambda v: PchipInterpolator([-.94, -.90, -.80, -.62, -.42, -.24, -.10], v, extrapolate=True)(np.clip(z, -.94, -.10)); w, u, a = K([.030, .085, .145, .190, .186, .140, .100]), K([.625, .672, .722, .748, .745, .738, .728]), K([.560, .500, .385, .312, .326, .420, .520]); o, h_ = (u + a) / 2, (u - a) / 2; q = ((x / w) ** 2.5 + (np.abs(y - o) / h_) ** 2.5) ** .4
        g = smax(smax((q - 1) * np.minimum(w, h_) * .8, z + .115, .03), -.925 - z, .03); g = smax(g, -np.maximum(r2 - .245, x - .068), .008)
        t = S.box((0, .262, .075), (.165, .022, .265), r=.02).fn(p); ks = np.interp(y, [.24, .40, .62, .80, .93], [.165, .192, .200, .165, .090]); zs = .322 - (y - .26) * .115 - x ** 2 * 1.3; k = smax(smax(np.abs(z - zs) - .013, x - ks, .012), np.maximum(y - .945, .240 - y), .03)
        b = S.cyl((0, .34, .425), (0, .95, .265), .056, .042, .02).fn(p); c = S.smin(b, smax(smax(r1 - .270, x - .078, .045), .335 - .16 * (z - .58) - y, .015), .05); c = smax(c, -smax(r1 - .240, x - .060, .02), .006)
        h = E((0, 1.035, .235), (.088, .070, .100)); h = S.smin(h, S.cyl((0, .90, .270), (0, 1.03, .24), .036).fn(p), .03)
        return S.smin(S.smin(S.smin(S.smin(g, t, .05), k, .035), c, .035), h, .02)
    s = Arac('scooter', S.S(f, [-.30, .18, -.95], [.30, 1.14, .92]), .0085); s.govde([('karanlik', lambda V: np.maximum(np.minimum(np.hypot(V[:, 2] + .560, V[:, 1] - .215) - .247, np.hypot(V[:, 2] - .580, V[:, 1] - .215) - .242), V[:, 0] - .0665), None)], (640, 240, 90), ger=1)
    def oturak(p): x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; w = np.interp(z, [-.80, -.62, -.40, -.18, -.08], [.085, .120, .125, .090, .050]); u = .800 + .022 * np.cos((z + .62) * 9) * yumusak(-.05, -.3, z); return smax(smax(y - u - .012, x - w, .045), smax(.735 - y, np.maximum(z + .085, -.80 - z), .02), .03)
    s.govde([], (90, 34, 14), S.S(oturak, [-.15, .72, -.83], [.15, .86, -.05]), 'koltuk', .009, ger=1); s.X = None
    # Gidon, elcikler, manetler, aynalar
    s.boru([(0, 1.045, .205), (.12, 1.050, .195), (.225, 1.062, .150), (.335, 1.068, .095)], .0125, 'krom', 6); s.boru([(.225, 1.062, .150), (.350, 1.069, .088)], .0185, 'siyah', 7, kapak=True, kad=(None, 14, 0)); s.boru([(.200, 1.066, .185), (.255, 1.064, .200), (.340, 1.060, .165)], .006, 'krom', 4)
    s.boru([(.165, 1.055, .180), (.215, 1.175, .165), (.245, 1.225, .160)], .006, 'krom', 4); s.torna([(.050, -.010), (.054, .004), (.042, .016), (0, .020)], A(.250, 1.265, .158), (0, 0, 1), 'siyah', 12); s.torna([(.047, .0), (0, .001)], A(.250, 1.265, .147), (0, 0, -1), 'farcam', 10)
    s.torna([(.066, -.012), (.068, .012), (.058, .022)], A(0, 1.035, .312), (0, 0, 1), 'krom', 14, sim=False); s.torna([(.058, .014), (.040, .024), (0, .029)], A(0, 1.035, .312), (0, 0, 1), 'far', 12, sim=False, kad=(None, 12, 0)); s.torna([(.030, 0), (.027, .010), (0, .013)], A(.118, .790, .268), (.35, .1, 1), 'sinyal', 8)
    s.levha(daire(0, .815, .020, 8), 'on', 'krom', .004, sim=False)
    for x in (.040, .100): s.kutu(x - .014, x + .014, .284, .292, -.13, .28, 'siyah', .003, atla='b')
    # Stop, plakalık, arka taşıyıcı, egzoz, ayak
    s.kutu(-.048, .048, .612, .664, -.955, -.895, 'stop', .014, sim=False); s.torna([(.026, 0), (.024, .012), (0, .016)], A(.122, .600, -.850), (.75, .1, -1), 'sinyal', 8); s.kutu(-.085, .085, .425, .535, -.930, -.922, 'geri', sim=False); s.kutu(-.012, .012, .52, .60, -.925, -.89, 'siyah', sim=False)
    s.boru([(.085, .775, -.72), (.090, .800, -.86), (.075, .806, -1.00), (0, .806, -1.035)], .008, 'krom', 5); s.boru([(0, .803, -.88), (.090, .803, -.88)], .007, 'krom', 4); s.boru([(-.105, .20, -.40), (-.125, .20, -.62), (-.130, .235, -.86)], [.022, .040, .036], 'gri', 7, sim=False, kapak=True); s.boru([(.085, .24, .02), (.135, .012, -.05)], .009, 'krom', 4, sim=False, kapak=True)
    for z in (-.560, .580): s.kutu(.050, .060, .190, .38 if z > 0 else .30, z - .020, z + .020, 'gri', .004)
    return s.tekerlek(.215, .100, .120, [(.05, .58), (.05, -.56)], 'celik', 'gri', yarim=True)


ARAC = {'sahin': sahin, 'hatch': hatch, 'kamyonet': kamyonet, 'dolmus': dolmus, 'scooter': scooter}



# ---------------------------------------------------------------- çıktı
def paketle(R):
    """assets/arac.bin: başlık boyu (u32), başlık (JSON), ham deflate. Öbek başına sütun sütun: konum i16 x3 (0,25 mm, zikzak fark, bayt düzlemleri), normal i8 x3 fark, malzeme u8, gölge u8 fark, dizin u16 zikzak fark."""
    import zopfli.zlib as Z
    raw, head, at = [], [], 0
    def yaz(b): nonlocal at; raw.append(b); o = at; at += len(b); return o
    def f16(x): d = np.diff(np.concatenate([[0], np.asarray(x, np.int64)])); d = ((d << 1) ^ (d >> 63)) & 0xffff; return np.concatenate([d & 255, d >> 8]).astype(np.uint8).tobytes()
    def f8(x): return (np.diff(np.concatenate([[0], np.asarray(x, np.int64)])) & 255).astype(np.uint8).tobytes()
    import meshoptimizer as mo
    for ad, (K, din, bilgi) in R.items():
        kad = []
        for o in K:
            g = {}
            for ob, m in o.items():
                n = len(m['V']); t = np.ascontiguousarray(m['T'].reshape(-1), np.uint32); c = np.zeros_like(t); mo.optimize_vertex_cache(c, t, len(t), n); u, first = np.unique(c, return_index=True); sira = u[np.argsort(first)]; yer = np.full(n, -1); yer[sira] = np.arange(len(sira)); t = yer[c]; n = len(sira); assert n < 65536
                V, N = np.round(m['V'][sira] * 4000), np.round(m['N'][sira] * 127); at0 = yaz(b''.join([f16(V[:, k]) for k in range(3)] + [f8(N[:, k]) for k in range(3)] + [f8(m['m'][sira]), f8(np.round(m['s'][sira] * 255)), f16(t)])); g[ob] = [at0, n, len(t)]
            kad.append(g)
        head.append({'ad': ad, 'kad': kad, 'dingil': [[round(float(v), 4) for v in d] for d in din], **bilgi})
    raw = b''.join(raw); z = Z.compress(raw, numiterations=12)[2:-4]; h = json.dumps({'boyut': len(raw), 'malzeme': MALZEME, 'arac': head}, separators=(',', ':'), ensure_ascii=False).encode(); out = os.path.join(ROOT, 'assets/arac.bin'); open(out, 'wb').write(struct.pack('<I', len(h)) + h + z); print(f'assets/arac.bin {(4 + len(h) + len(z)) / 1024:.0f} KB (ham {len(raw) / 1024:.0f} KB)')


def _kur(ad): s = ARAC[ad](); return ad, (s.bitir(), s.dingil, s.bilgi)
def main():
    a = sys.argv; opt = lambda k, d: a[a.index('--' + k) + 1] if '--' + k in a else d; ads = opt('yalniz', ','.join(ARAC)).split(','); import multiprocessing as mp; import pickle; ara = os.path.join(ROOT, '.preview/arac'); os.makedirs(ara, exist_ok=True)
    if len(ads) > 1:
        with mp.get_context('fork').Pool(min(len(ads), int(opt('jobs', 4)))) as P: R = P.map(_kur, ads, chunksize=1)
    else: R = [_kur(ads[0])]
    for ad, r in R: pickle.dump(r, open(f'{ara}/{ad}.pkl', 'wb'))
    paketle({ad: pickle.load(open(f'{ara}/{ad}.pkl', 'rb')) for ad in ARAC if os.path.exists(f'{ara}/{ad}.pkl')})


if __name__ == '__main__': main()
