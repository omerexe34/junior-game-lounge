"""Kasabalılar: CC0 MakeHuman gövdesi ve kıyafetleri + burada yontulan eşyalar -> assets/halk.bin (ağlar) ve assets/halk.webp (tek doku).

  TEN=<ara3d-data>/assets python3 tools/models/halk.py [--yalniz amca,teyze] [--bake] [--jobs 4]
Her kişi 13 kemikli iskelete oturur (jf/insan.py), jf/pisir.py ile sadeleşir ve pişer. Önizleme: .preview/halk/<ad>.glb. Tanımlar: halk_kisi.py."""
import json, os, struct, sys, time
from functools import partial
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, dijkstra
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from jf import insan as I, pisir as P, sdf as S, mesh as M
from jf.insan import resim, normals, KEMIK
from jf.mesh import unit
from jf.pisir import Yuksek

ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../..'); OUT = ROOT + '/.preview/halk'
UST, ALT, EK, SAC = 1, 2, 3, 4  # köşe rengi yuvaları: üst giysi, alt giysi, ek (başlık, yelek...), saç; 0: doku rengi olduğu gibi
kem = lambda **w: np.array([w.get(k, 0.) for k in KEMIK])
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
hexc = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)]) / 255.


# ---- ağ yardımcıları
def parcala(F):
    """Dörtgen ağın bağlı parçaları -> yüz başına numara."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    e = np.vstack([F[:, [k, (k + 1) % F.shape[1]]] for k in range(F.shape[1])]); n = F.max() + 1; return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n)), directed=False)[1][F[:, 0]]
def kirp(V, T, f, *att):
    """f >= 0 tarafını bırakır, sınır üçgenlerini tam sıfırda keser. att: köşe dizileri (ara değerlenir)."""
    f = np.where(np.abs(f) < 1e-9, 1e-9, f); s = f[T] > 0; k = s.sum(1); keep = T[k == 3]; nv = len(V); new, idx = [], {}; X = [V, *att]; out = [keep]
    def mid(a, b):
        q = (min(a, b), max(a, b))
        if q not in idx: idx[q] = nv + len(new); new.append((a, b, f[a] / (f[a] - f[b])))
        return idx[q]
    L = []
    for t, m in zip(T[(k == 1) | (k == 2)], s[(k == 1) | (k == 2)]):
        one = int(np.argmax(m)) if m.sum() == 1 else int(np.argmin(m)); a, b, c = t[one], t[(one + 1) % 3], t[(one + 2) % 3]; p, q = mid(a, b), mid(a, c)
        L += [[a, p, q]] if m.sum() == 1 else [[p, b, c], [p, c, q]]
    if new: a, b, t = np.array([n[0] for n in new]), np.array([n[1] for n in new]), np.array([n[2] for n in new])[:, None]; X = [np.concatenate([x, x[a] * (1 - (u := t if x.ndim > 1 else t[:, 0])) + x[b] * u]) for x in X]; out.append(np.array(L, int).reshape(-1, 3))
    T = np.vstack(out); u, inv = np.unique(T, return_inverse=True); return (X[0][u], inv.reshape(-1, 3), *[x[u] for x in X[1:]])
def yerkey(V): return np.unique(np.round(V * 1e5).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1)
def budar(p, f, *att):
    """Yuksek parçayı f >= 0 bölgesine keser; ek köşe dizilerini kesilmiş döner."""
    at = [p.N, p.W, *att] + ([p.uv] if p.uv is not None else []); V, T, *at = kirp(p.V, p.T, f, *at) if (f > 0).any() else (p.V[:0], p.T[:0], *[a[:0] for a in at]); p.V, p.T, p.N, p.W = V, T, unit(at[0]), at[1]; p.uv = at[-1] if p.uv is not None else None; p.key = yerkey(V); return at[2:2 + len(att)]
def kenar(T):
    """Açık kenarlar (yönlü)."""
    e = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); k = set(map(tuple, e)); return np.array([x for x in map(tuple, e) if (x[1], x[0]) not in k], int).reshape(-1, 2)
def etek(V, N, T, kalin, *att):
    """Açık kenarlara içe dönen dudak ekler: ince kabuk kalın görünür."""
    e = kenar(T)
    if not len(e): return (V, N, T, *att)
    u, inv = np.unique(e, return_inverse=True); inv = inv.reshape(-1, 2); n = len(V); V2 = np.vstack([V, V[u] - N[u] * kalin]); N2 = np.vstack([N, N[u]]); q = n + inv; a, b = e[:, 0], e[:, 1]; T2 = np.vstack([T, np.stack([b, a, q[:, 0]], 1), np.stack([b, q[:, 0], q[:, 1]], 1)]); return (V2, N2, T2, *[np.vstack([x, x[u]]) for x in att])
def yumusat(V, T, it=6, k=.5, sabit=None):
    from scipy.sparse import coo_matrix, diags
    n = len(V); i = np.concatenate([T[:, 0], T[:, 1], T[:, 1], T[:, 2], T[:, 2], T[:, 0]]); j = np.concatenate([T[:, 1], T[:, 0], T[:, 2], T[:, 1], T[:, 0], T[:, 2]]); A = coo_matrix((np.ones(len(i)), (i, j)), shape=(n, n)).tocsr(); A.data[:] = 1; L = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A; V = V.copy()
    for s in range(it):
        for q in (k, -k * .92): D = (L @ V - V) * q; V = V + (D if sabit is None else D * ~sabit[:, None])
    return V


class Alan:
    """Kapalı ağların ızgaraya dökülmüş işaretli uzaklığı (m). kutu: (alt, üst) köşe."""
    def __init__(s, meshes, kutu, h=.004, yumusak=0.):
        lo, hi = map(np.asarray, kutu); s.lo, s.h = lo.astype(float), h; n = np.ceil((hi - lo) / h).astype(int) + 1; O = np.zeros(n, bool); s.n = n
        for V, T in meshes: q = np.round((ornek(V, T, h * .45) - lo) / h).astype(int); q = q[((q >= 0) & (q < n)).all(1)]; O[tuple(q.T)] = True
        from scipy.ndimage import label
        l, _ = label(~O); c = np.bincount(l[:, -1, :].ravel(), minlength=l.max() + 1); c[0] = 0; dis = l == c.argmax(); d = np.where(dis, distance_transform_edt(~O), -distance_transform_edt(~O)) * h; s.D = gaussian_filter(d, yumusak / h) if yumusak else d
    def pts(s): return np.stack(np.meshgrid(*[s.lo[i] + np.arange(s.n[i]) * s.h for i in range(3)], indexing='ij'), -1)
    def __call__(s, p): from scipy.ndimage import map_coordinates; return map_coordinates(s.D, ((p - s.lo) / s.h).T, order=1, mode='nearest')
def ornek(V, T, h, seed=1, uv=None):
    """Yüzeyi h aralığına yakın sıklıkta noktalar (ve istenirse uv)."""
    A = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1) / 2; n = int(A.sum() / (h * h) * 2.2) + 400; g = np.random.default_rng(seed); f = g.choice(len(T), n, p=A / A.sum()); u, v = g.random((2, n)); q = u + v > 1; u[q], v[q] = 1 - u[q], 1 - v[q]; b = np.stack([1 - u - v, u, v], 1); p = (V[T[f]] * b[..., None]).sum(1)
    return p if uv is None else (p, (uv[T[f]] * b[..., None]).sum(1))
def yuzey(D, lo, h, seviye=0., it=4):
    """Hacim -> yumuşatılmış ağ (V, N, T); dışarısı artı."""
    D = np.pad(D, 1, constant_values=D.max() + h); v, t, _, _ = marching_cubes(D.astype(np.float32), seviye, spacing=(h,) * 3); v = v + lo - h; t = t[:, ::-1]; g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); c = v[t].mean(1)
    if (g * (c - v.mean(0))).sum() < 0: t = t[:, ::-1]
    v = yumusat(v, t, it); return v, normals(v, t), t
def kati(f, h=.003, it=2):
    """jf.sdf katısı -> ağ."""
    lo = f.lo - 3 * h; n = np.ceil((f.hi - lo) / h).astype(int) + 4; g = np.stack(np.meshgrid(*[lo[i] + np.arange(n[i]) * h for i in range(3)], indexing='ij'), -1).reshape(-1, 3); return yuzey(np.concatenate([f.fn(g[k:k + 200000]) for k in range(0, len(g), 200000)]).reshape(n), lo, h, 0., it)


# ---- giysi, ten, saç
def gri(img, hedef=.93, alfa=False):
    """Doku -> boyanabilir gri: ortalaması hedefe çekilir."""
    a = img[..., 3] > .5 if alfa and img.shape[2] > 3 else np.ones(img.shape[:2], bool); g = img[..., :3] @ [.3, .59, .11]; g = g / max(np.median(g[a]), .05) * hedef; out = img.copy(); out[..., :3] = np.clip(g, 0, 1)[..., None]; return out
def doku(ad, tur='', boy=1024, mode='RGB'):
    for e in ('.jpg', '.png'):
        if os.path.exists(f'{I.SRC}/textures/{ad}{tur}{e}'): return resim(ad + tur + e, boy, mode)
    raise FileNotFoundError(ad + tur)
def giy(b, f, sec):
    """Vekil giysiyi giydirir. sec(parça no, merkez y (m)) -> None ya da Yuksek alanları {grup, img, slot, boya, ...}."""
    q = I.Vekil(f); W = q.weights(b.W); X = b.world(q.at(b.V), W); lab = parcala(q.F); nm = None; ad = f.replace('shoes_', 'outfit_')
    if os.path.exists(f'{I.SRC}/textures/{ad}_normal.jpg'): nm = resim(ad + '_normal.jpg')
    out = []
    for c in range(lab.max() + 1):
        m = lab == c; o = sec(c, X[np.unique(q.F[m]), 1].mean())
        if o is None: continue
        v, t, T = I.split(q.F[m], q.FT[m], len(q.uv)); o = {'nmap': nm, **o}; mask = o.pop('mask', None); r = Yuksek(X[v], T, b.kemik(W[v], X[v]), o.pop('grup'), o.pop('img'), uv=q.uv[t], key=v, **o)
        if mask is not None: r.T = r.T[mask(r.V[r.T].mean(1))]
        out.append(r)
    return out, q.dele
def tentonu(img, koyu):
    """Kaynak derinin rengi: koyu ten kaynakta kiremit kırmızısıdır, doygunluğu düşer, tonu kahveye döner; açık tenin gölgeli yeri biraz ılınır."""
    y = (img @ np.float32([.3, .59, .11]))[..., None]; return np.clip((y + (img - y) * .68) * np.float32([1.0, 1.015, .97]) if koyu else img * (1 + np.float32([.045, .0, -.055]) * np.clip(1.1 - y * 1.35, 0, 1)), 0, 1)
def ten(b, deri, dele, kas='eyebrow009', kasrenk='#3a2a20', kasguc=.8, goz='brown', ton=(1, 1, 1), boya=None, yaka=5, kirpik='1'):
    """Baş, eller ve açıkta kalan kol/bacak; göz, kirpik ve kaşlar."""
    koyu = 'african' in deri; img = tentonu(resim(f'skin_{deri}.jpg', 2048), koyu) * np.array(ton, np.float32); alin = 1.10 if koyu else 1.05; V, uv, T, W, v = b.ten(dele, yaka=yaka); hd = W[:, KEMIK.index('head')] + .0; fr = W[:, [4, 6]].max(1); ar = W[:, [3, 5]].max(1); c = lambda w: w[T].mean(1); out = []; neck = b.pivots()[2][1] - .075; N = normals(V, T, np.unique(v, return_inverse=True)[1].reshape(-1)); y = V[T].mean(1)[:, 1]
    wr = b.joint('wrist.L')[1] + .012; m = {'bas': (c(hd) > .45) | (c(fr) + c(ar) < .3) & (y > neck), 'el': (c(fr) > .5) & (y < wr)}; m['kol'] = ~m['bas'] & ~m['el']
    e, lip = b.joint('eye.L'), (b.joint('oris05') + b.joint('oris01')) / 2; ic = []
    for c, u, kap in ((e, .026, .018), (e * [-1, 1, 1], .026, .018), (lip, .036, .012)): r = V - c; l = np.linalg.norm(r, axis=1); k = (l < u) & ((l > kap) if u < .03 else (l < kap)) & ((N * r).sum(1) > .5 * l if u < .03 else N[:, 2] > .6); ic.append((c, u, I.oku(img, uv[k]).mean(0)))
    def yuzey_ici(p, n, uv, rgb):  # göz yuvasının ve ağzın içi dokuda koyu kırmızıdır: sadeleşen kapakta ve dudak ucunda leke olurdu
        for c, u, t in ic: q = c - p; l = np.linalg.norm(q, axis=1); rgb = np.where(((l < u) & ((q * n).sum(1) > .15 * l if u < .03 else n[:, 2] < .3))[:, None], t, rgb)
        d = p - lip; kr = rgb[:, 0] / np.maximum(rgb[:, 1], .02) / sk; m = (smooth(1.03, 1.16, kr) * smooth(1.15, .85, np.hypot(d[:, 0] / .029, d[:, 1] / .019)) * (d[:, 2] > -.03))[:, None]; rgb = rgb * (1 - m * ([.03, .20, .17] if koyu else [.02, .20, .18]))  # dudak: kenarı yumuşak
        kose = np.exp(-(((np.abs(d[:, 0]) - .0255) / .0045) ** 2 + ((d[:, 1] + .001) / .0032) ** 2))[:, None] * (d[:, 2:] > -.03); rgb = rgb * (1 - .30 * kose)  # ağzın köşesi: gülümseme uzaktan okunur
        isi = np.exp(-(((p - [0, e[1] + .040, e[2] + .018]) / [.034, .020, .04]) ** 2).sum(1)) + .8 * np.exp(-(((p - [0, e[1] - .030, e[2] + .034]) / [.009, .020, .02]) ** 2).sum(1)) + .7 * sum(np.exp(-(((p - e * [s_, 1, 1] - [s_ * .012, -.024, .008]) / [.014, .010, .03]) ** 2).sum(1)) for s_ in (1, -1)); rgb = rgb * (1 + (alin - 1) * isi)[:, None]  # alında, burunda, elmacıkta yumuşak ışık
        for s_ in (1, -1): c = e * [s_, 1, 1]; q = p - c; k = np.exp(-((q[:, 0] / .019) ** 2 + ((q[:, 1] - .010) / .007) ** 2)) + .55 * np.exp(-((q[:, 0] / .017) ** 2 + ((q[:, 1] + .012) / .005) ** 2)); rgb = rgb * (1 - np.clip(k, 0, 1)[:, None] * [.16, .21, .22] * (q[:, 2:] > -.02))  # göz çukuru: kaşın altı ve gözün altı hafif koyudur, bakış derinleşir
        for s_ in (1, -1): c = e * [s_, 1, 1] + [s_ * .016, -.036, .004]; g_ = np.exp(-(((p - c) / [.024, .017, .03]) ** 2).sum(1))[:, None]; rgb = rgb * (1 - g_ * [.0, .16, .15])  # yanak
        return boya(p, n, uv, rgb) if boya else rgb
    sk = np.median((lambda q: q[:, 0] / np.maximum(q[:, 1], .02))(I.oku(img, uv[(hd > .9) & (np.abs(V[:, 1] - e[1] - .04) < .02) & (V[:, 2] > e[2])])))
    def bakis(p, n, uv, rgb):  # gözde ışık noktası: donuk bakmaz; kahverengi göz kaynakta kan kırmızısıdır
        if 'brown' in goz: rgb = np.where((rgb[:, 0] > 1.35 * rgb[:, 1])[:, None] & (rgb.max(1, keepdims=True) < .75), rgb.mean(1, keepdims=True) * [1.45, .95, .60], rgb)
        for s_ in (1, -1): rgb = np.where((np.hypot(p[:, 0] - e[0] * s_ - .0024, p[:, 1] - e[1] - .0030) < .0017)[:, None] & (n[:, 2:] > .3), 1., rgb)
        y = p[:, 1] - e[1]; rgb = np.where((rgb.min(1) > .55)[:, None], rgb * [.90, .87, .83], rgb * .82); return rgb * (1 - .55 * smooth(.0030, .0075, y))[:, None]  # akı süt beyazı değildir; üst kapağın gölgesi göze düşer
    for g, q in m.items():
        if q.any(): r = Yuksek(V, T[q], W, g, img, uv=uv, key=v, N=N, parlak=.16, boya=yuzey_ici if g == 'bas' else None); out.append(r)
    f = I.Vekil('eyes_low-poly'); X, u, t, w, k = b.giy(f); out.append(Yuksek(X - [0, 0, .0006], t, kem(head=1), 'goz', np.clip((resim(f'eyes_{goz}.png', 512, 'RGB') - .03) * 1.45, 0, 1), uv=u, key=k, parlak=.55, ao=.22, boya=bakis))
    k = b.joint('eye.L')[0] / .0325; ac = np.clip(((b.joint('oris05') - b.joint('oris01'))[1] / k - .030) / .012, 0, 1); ag = lip - [0, .003 * ac, .014 * ac * k]; a = np.linspace(0, 2 * np.pi, 9)[:-1]  # ac: ağzın açıklığı; açık ağızda perde dişlerin arkasına çekilir
    out.append(Yuksek(np.vstack([ag + [0, 0, -.007 * k], ag + np.stack([np.cos(a) * .029, np.sin(a) * (.008 + .012 * ac), -.007 - np.cos(a) ** 2 * .015], 1) * k]), [[0, i + 1, (i + 1) % 8 + 1] for i in range(8)], kem(head=1), 'agiz', hexc('#4a1a18'), ao=0))
    f = I.Vekil('eyebrows_' + kas); X, u, t, w, k = b.giy(f); n = normals(X, t, k); im = resim(f'eyebrows_{kas}.png', 512, 'RGBA'); im = im.copy(); im[..., :3] = hexc(kasrenk); im[..., 3] = smooth(.22, .62, im[..., 3]) * min(1, kasguc * 1.1); out.append(Yuksek(X + n * .0012, t, kem(head=1), 'bas', im, uv=u, key=k, alfa=True, yalniz='pis', ao=0))
    f = I.Vekil('eyelashes_eyelashes0' + kirpik); X, u, t, w, k = b.giy(f); im = resim(f'eyelashes_eyelashes0{kirpik}.png', 512, 'RGBA').copy(); im[..., :3] = np.array([.07, .05, .045]); im[..., 3] = smooth(.22, .60, im[..., 3]) * (.42 if b.sex > .5 else .72)
    for g_ in ('bas', 'goz'): out.append(Yuksek(X, t, kem(head=1), g_, im, uv=u, key=k, alfa=True, yalniz='pis', ao=0))  # kirpik: kapağın kenarında koyu çizgi, gözü uzaktan okutur
    return out
def disler(b):
    """Açık ağızda üst dişler: dudağın içinde beyaz bir yay."""
    X, _, t, w, _ = b.giy('teeth_teeth_base'); a = np.linspace(-1, 1, 9); k = b.joint('eye.L')[0] / .0325; y, z = X[:, 1].max(), X[:, 2].max() - .001; u = np.stack([a * .027 * k, y + 0 * a, z - a ** 2 * .027 * k], 1); alt = u - np.stack([0 * a, (.0135 - a ** 2 * .003) * k, .001 + 0 * a], 1); V = np.vstack([u, alt]); N = unit(np.tile(np.stack([a * .8, 0 * a, 1 - .3 * a ** 2], 1), (2, 1))); T = np.array([q for i in range(8) for q in ([i, 9 + i, i + 1], [i + 1, 9 + i, 10 + i])])
    return [Yuksek(V, T, kem(head=1), 'dis', hexc('#f6f2ea'), N=N, parlak=.35, ao=.4)]
def mercek(V, M):
    """M: (merkez, yarıçap, güç) listesi; merkezin çevresini 1 + güç kat büyütür."""
    return V + sum((V - c) * g * (np.maximum(1 - ((V - c) ** 2).sum(1, keepdims=True) / r ** 2, 0) ** 2) for c, r, g in M)
def yuz(parts):
    """Göz ve ağız çevresi: (merkez, yarıçap, güç). Sadeleşme ve doku uzayı orada büyür (mercek): üçgen ve doku oraya toplanır, göz küresi kapağı delmez."""
    return [(q.mean(0), r, g) for q, r, g in [(p.V[np.unique(p.T)][(p.V[np.unique(p.T)][:, 0] > 0) == (s > 0)], .026, .8) for p in parts if p.grup == 'goz' for s in (1, -1)] + [(p.V, .034, .5) for p in parts if p.grup == 'agiz']]
def one(m, M):
    """Sade yüzün göz ve ağız çevresindeki normali öne döner: dudak ve kapak kıvrımından kalan yön ışını ağzın içine gönderir, orası kapkara boyanırdı."""
    m['N'] = unit(m['N'] + [0, 0, 2.5] * sum(np.maximum(1 - ((m['V'] - c) ** 2).sum(1, keepdims=True) / r ** 2, 0) for c, r, _ in M))
def govde(b): k = I.K(); V = b.world(b.V, b.W); return V, np.concatenate([k.F[:, [0, 1, 2]], k.F[:, [0, 2, 3]]])
def tutam(b, X):
    """Saça boyanan tutamlar: baştan aşağı inen 1-3 cm'lik açık koyu şeritler (daha incesi doku noktasına sığmaz, boncuk boncuk dizilir), tepede ışık halkası, koyu dip ve uç."""
    k = kafa(b); c = np.array([0, k['y'], k['z'] - .01]); lo = X[:, 1].min(); g = np.random.default_rng(3); T1, T2 = [gaussian_filter(g.normal(size=720), q, mode='wrap') for q in (15., 7.)]; T1, T2 = T1 / T1.std(), T2 / T2.std()
    def f(p, n, uv, rgb):
        q = p - c; a = np.arctan2(q[:, 0], q[:, 2]) + .10 * np.sin(q[:, 1] * 55) * smooth(.02, -.10, q[:, 1]); i = a / (2 * np.pi) * 720; j = np.floor(i).astype(int); t = i - j; al = lambda T: T[j % 720] * (1 - t) + T[(j + 1) % 720] * t; r = np.hypot(q[:, 0], q[:, 2]); s = smooth(.015, .05, r)
        el = np.arctan2(q[:, 1], np.maximum(r, 1e-6)); isi = np.exp(-((el - .80) / .20) ** 2) * (1 + .35 * al(T2)); v = 1 + s * (.19 * al(T1) + .10 * al(T2)) + .30 * isi - .26 * smooth(lo + .035, lo, p[:, 1]) - .12 * smooth(.30, -.1, el); return np.clip(rgb * np.clip(v, .45, 1.6)[:, None], 0, 1)
    return f
def sac(b, f, kapat=.013, r=.003, h=.004, renk=None, slot=SAC, kes=None, dip=.015, dar=1.):
    """Şerit saçı dolu kabuğa çevirir (sade ağ kabuktan, renk şeritlerden gelir). Kabuk saç dibinde tene iner. kes(p) >= 0 kalan bölge."""
    q = I.Vekil('hair_' + f); X, uv, T, W, k = b.giy(q); hd = kafa(b); hc = np.array([0, hd['y'] - .02, hd['z']]); X = hc + (X - hc) * dar; im = doku('hair_' + f, '', 1024, 'RGBA'); dy = doku('hair_' + f, '_dye', 1024, 'RGBA') if renk is None else im
    if im[..., 3].min() > .9: im = im.copy(); im[..., 3] = 1
    p, u = ornek(X, T, h * .5, uv=uv); a = I.oku(im, u)[:, 3] > .45; p = p[a]
    if kes is not None: p = p[kes(p) > 0]
    A = Alan([govde(b)], (p.min(0) - kapat - .025, p.max(0) + kapat + .025), h, 0); n = A.n; O = np.ones(n, bool); O[tuple(np.round((p - A.lo) / h).astype(int).T)] = False; uz = distance_transform_edt(O) * h
    d = np.minimum(uz - r, A.D + .001) - kapat; ac = np.where(d > 0, distance_transform_edt(d > 0), -distance_transform_edt(d <= 0)) * h + kapat; D = np.maximum(gaussian_filter(ac, .9), gaussian_filter(uz, 1.) - dip)
    v, nn, t = yuzey(D, A.lo, h, 0., 5); w = np.zeros((len(v), 13)); w[:, 2] = 1; near = cKDTree(X).query(v)[1]; c = np.clip(W[near][:, 1] * 1.2, 0, .8); w[:, 2] -= c; w[:, 1] += c
    if renk is None: g = gri(dy, .84, True); g[..., 3] = im[..., 3]; im = g
    return [Yuksek(v, t, w, 'sac', [.5, .5, .5], N=nn, slot=slot, parlak=.24, yalniz='ag'), Yuksek(X, T, W, 'sac', im, uv=uv, key=k, alfa=True, slot=slot, yalniz='pis', ao=.8, boya=tutam(b, X) if renk is None else None)], X
def yay(f, T, it=10):
    """Köşe değerini ağ üstünde yumuşatır (kesim çizgisi düzgün olsun)."""
    return yumusat(np.repeat(f[:, None], 3, 1), T, it)[:, 0]
def disla(X, N, G, pay):
    """X köşelerini, altındaki giysilerin (G) yüzeyinden en az pay (m) dışarıda tutar."""
    for g in G:
        p = ornek(g.V, g.T, .006); f = np.random.default_rng(1); T = g.T; A = np.linalg.norm(np.cross(g.V[T[:, 1]] - g.V[T[:, 0]], g.V[T[:, 2]] - g.V[T[:, 0]]), axis=1); k = f.choice(len(T), 90000, p=A / A.sum()); u, v = f.random((2, 90000)); q = u + v > 1; u[q], v[q] = 1 - u[q], 1 - v[q]; b = np.stack([1 - u - v, u, v], 1)[..., None]; p = (g.V[T[k]] * b).sum(1); n = unit((g.N[T[k]] * b).sum(1)); t = cKDTree(p)
        for _ in range(3):
            d, i = t.query(X, k=6); e = ((X[:, None] - p[i]) * n[i]).sum(2); ok = (n[i] * N[:, None]).sum(2) > .2; need = np.where(ok, pay - e, 0).max(1); X = X + N * np.clip(need, 0, .03)[:, None]
    return X
def tek(mesh, w, grup, renk, **k): v, n, t = mesh; return Yuksek(v, t, w, grup, hexc(renk) if isinstance(renk, str) else renk, N=n, **k)
def kafa(b):
    """Baş ölçüleri: tepe, kaş hizası, kulak üstü genişliği, ön ve arka."""
    k = I.K(); V = b.world(b.V[b.used], b.W[b.used]); e = b.joint('eye.L'); c = b.joint('head'); q = V[(V[:, 1] > e[1] + .035)]; top = q[:, 1].max(); r = V[(np.abs(V[:, 1] - e[1] - .045) < .012)]; return {'top': top, 'goz': e, 'rx': np.abs(r[:, 0]).max(), 'on': r[:, 2].max(), 'arka': r[:, 2].min(), 'y': e[1] + .045, 'z': (r[:, 2].max() + r[:, 2].min()) / 2, 'rz': (r[:, 2].max() - r[:, 2].min()) / 2}


# ---- katlar
KATMAN = {'bas': 0, 'el': 0, 'kol': 0, 'sac': 1, 'ayak': 1, 'alt': 2, 'ust': 3, 'yelek': 4, 'onluk': 4, 'baslik': 5}  # içten dışa
GOM = {'bas': (.045, .007), 'kol': (.050, .009), 'el': (.022, .005), 'sac': (.022, .005), 'ayak': (.030, .005)}  # grup -> (kenardan pay, içeri çekme) m; öbürleri .028, .010
def sikla(p, h=.014):
    """Seyrek hazır giysiyi böler (biçimi değişmez): örtülen yerin sınırı köşe aralığı kadar şaşmasın."""
    while np.median(np.linalg.norm(p.V[p.T[:, 0]] - p.V[p.T[:, 1]], axis=1)) > h:
        e = np.sort(np.vstack([p.T[:, [0, 1]], p.T[:, [1, 2]], p.T[:, [2, 0]]]), 1); u, i = np.unique(e, axis=0, return_inverse=True); n, k = len(p.V), i.reshape(3, -1) + len(p.V); a, b, c = p.T.T; o = lambda x: np.vstack([x, (x[u[:, 0]] + x[u[:, 1]]) / 2]); p.V, p.N, p.W = o(p.V), unit(o(p.N)), o(p.W); p.uv = o(p.uv) if p.uv is not None else None; p.T = np.vstack([np.stack(q, 1) for q in ((a, k[0], k[2]), (k[0], b, k[1]), (k[2], k[1], c), (k[0], k[1], k[2]))]); p.key = yerkey(p.V)
def kivrim(p, eks):
    """Kol ve paça ağzında, etek ucunda içe kıvrılan kumaşı kıvrım çizgisinden keser: uç düzgün biter; yana bakan pili yüzü kalır. Pantolonun ağı uç sayılmaz; etek iki bacağın ortak eksenine göre ölçülür."""
    ilk = np.unique(p.key, return_index=True)[1]; X, W, T = p.V[ilk], p.W[ilk], p.key[p.T]; N = normals(X, T); k = W.argmax(1); a, d = eks[k, 0].copy(), unit(eks[k, 1] - eks[k, 0]); bacak = k > 6; y = X[:, 1]; boru = bacak.any() and (np.abs(X[bacak & (y < y[bacak].min() + .08), 0]) < .015).any()
    if boru: a[bacak, 0] = 0; d[bacak] = [0, 1, 0]
    r = X - a; r = unit(r - d * (r * d).sum(1, keepdims=True)); f = (N * r).sum(1) - .2 + 1.3 * np.abs((N * np.cross(d, r)).sum(1)); uc = np.zeros(len(X), bool)
    for g in ((3, 4), (5, 6)) + (((7, 8, 9, 10),) if boru else ((7, 8), (9, 10))) + (() if bacak.any() and not boru else ((0, 1),)):
        t = np.isin(k, g)
        if t.any(): uc |= t & (y < y[t].min() + .05)
    def ada():  # yüz başına bağlı parça ve onun alanı
        T, q = p.key[p.T], p.V[p.T]; n = p.key.max() + 1; no = connected_components(coo_matrix((np.ones(3 * len(T)), (T.ravel(), T[:, [1, 2, 0]].ravel())), shape=(n, n)), directed=False)[1][T[:, 0]]; return no, np.bincount(no, np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1), n)[no]
    no, alan = ada(); once = np.zeros(len(p.V)); once[p.T.ravel()] = np.repeat(alan, 3); once = budar(p, yay(np.where(uc, np.clip(f, -.5, .5), .5), T, 1)[p.key], once[:, None])[0]
    alan = ada()[1]; p.T = p.T[(alan > .12 * once[p.T[:, 0], 0]) | ((alan > .003) & (alan < .015))]; u, i = np.unique(p.T, return_inverse=True); p.T = i.reshape(-1, 3); p.V, p.W = p.V[u], p.W[u]; p.uv = p.uv[u] if p.uv is not None else None; p.key = yerkey(p.V); p.N = normals(p.V, p.T, p.key)  # kesilince kopan kırpıntı ve kolun içindeki astar atılır, ceketin altından görünen manşet kalır; ucun normali yalnız dış yüzden
def gom(parts, eks):
    """Üst katın altında kalan kumaş, saç ve ten: kenardan pay kadar içerisi silinir, kalan şerit içeri çekilir. Ayrı ayrı sadeleşen katlar böylece birbirini delmez.
    Örtülü: köşeden dışarı bakınca ilk görülen, bir giysinin iç yüzü (yaka gibi kendi katı da olur). Örtünün yan kenarı açık duruyorsa pay büyür; askı gibi dar örtünün altı silinmez. p.gom: 0 açıkta, 1 pay kadar içeride."""
    Q = [p for p in parts if p.grup in KATMAN and p.yalniz != 'pis' and not p.alfa]; yeni = []; g = np.random.default_rng(4)
    for p in Q:
        if p.grup in P.KUMAS: sikla(p)
        if p.grup in P.KUMAS and p.uv is not None: kivrim(p, eks)
    for p in Q:
        k = KATMAN[p.grup]; pay, ic = GOM.get(p.grup, (.028, .010)); ilk = np.unique(p.key, return_index=True)[1]; X, N, W = p.V[ilk], p.N[ilk], p.W[ilk]; T = p.key[p.T]; ort, ara = np.zeros(len(X), bool), np.full(len(X), 9.); pay = np.full(len(X), pay); bacak = (W[:, 7:].sum(1) > .5) & (p.grup in ('kol', 'alt')); kulak = np.zeros(len(X), bool)
        if p.grup == 'bas': y = np.mean(np.vstack([q.V for q in parts if q.grup == 'goz'])[:, 1]); kulak = np.any([np.linalg.norm(X - X[np.where(np.abs(X[:, 1] - y) < .04, s * X[:, 0], -9).argmax()], axis=1) < .036 for s in (1, -1)], 0)  # saçın arasından çıkan kulak silinmez
        elde = lambda q: k == 0 or q.grup in ('yelek', 'onluk', 'baslik')  # sonradan yontulan kat biraz içeri batmış olabilir; hazır giysilerin sırasına güvenilir
        for dik, R in ((True, [q for q in Q if KATMAN[q.grup] > k and elde(q)]), (False, [q for q in Q if (q is not p or p.grup == 'ust') and k and not (KATMAN[q.grup] > k and elde(q)) and KATMAN[q.grup] and (q.grup == 'sac') == (p.grup == 'sac')])):
            if not R: continue
            V, F, _ = P._birlesik(R); I_ = P.isik(V, F); un = unit(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])); say = np.zeros(len(X)); geri = .012 if p.grup == 'sac' else .005 if dik else -.0008; o = X - N * geri; uz = np.where(bacak, .35 if p.grup == 'kol' else .15, .06); en = np.full(len(X), 9.); sacf = np.concatenate([np.full(len(q.T), q.grup == 'sac') for q in R]); kolf, govde = np.vstack([q.W for q in R])[F].mean(1)[:, 3:7].sum(1) > .5, (W[:, 3:7].sum(1) < .5) & (k > 0)  # kol kalkar: gövdeye değen kol kumaşı gövdedeki kumaşı örtmüş sayılmaz (yeleğin yanında delik açardı); ten yine silinir
            for j in range(9):
                d = unit(N + (0 if j == 0 else unit(g.normal(size=N.shape)) * .5)); i = I_.intersects_first(o, d); q = np.maximum(i, 0); c = (d * un[q]).sum(1); h = ((V[F[q, 0]] - o) * un[q]).sum(1); z = (i >= 0) & (c > .05) & (h / np.maximum(c, .05) < uz) & ~(kolf[q] & govde | sacf[q] & kulak); say += z * (1 if j else 3); en = np.where(z, np.minimum(en, h), en)
            ort |= say >= 9; ara = np.minimum(ara, en - geri); pay[ort & kulak] = .015  # başörtüsünün altındaki kulak kalmaz, kumaşı delerdi
            if dik and p.grup == 'alt' and any(q.grup == 'onluk' for q in R): i = I_.intersects_first(X, np.tile([0, 0, 1.], (len(X), 1))); q = np.maximum(i, 0); z = (i >= 0) & (un[q, 2] > .2) & (N[:, 2] > .15); h = np.where(z, ((V[F[q, 0]] - X) * un[q]).sum(1), 9); z &= h < .16; ort |= z; ara = np.where(z, np.minimum(ara, h), ara); pay[z] = .07  # önlüğün ardındaki pantolonun önü; koşuda önlüğün ucu uyluktan kayar, silinmeyen şerit geniş tutulur
        if not ort.any(): yeni.append(None); continue
        e = np.unique(np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1), axis=0); e = e[e[:, 0] != e[:, 1]]; L = np.linalg.norm(X[e[:, 0]] - X[e[:, 1]], axis=1) + 1e-6; n = len(X); ag = lambda m: coo_matrix((L[m], (e[m, 0], e[m, 1])), shape=(n, n))
        if ort.all(): der, kay = np.full(n, 9.), np.zeros(n, int)
        else: der, _, kay = dijkstra(ag(L > 0), directed=False, indices=np.where(~ort)[0], min_only=True, return_predecessors=True); der = np.minimum(der, 9.); kay = np.maximum(kay, 0)
        yan = ort & (der < .02) & (X[:, 1] - X[kay, 1] < .5 * der); ac, kac = np.bincount(kay[yan], np.clip(ara[yan], 0, .02), n), np.bincount(kay[yan], minlength=n)  # örtünün yan ve üst kenarındaki açıklık: oradan içerisi görünür (aşağı bakan etek ucundan görünmez)
        cek = np.where(ort, np.maximum(ic * smooth(0, pay, der), np.clip(.0025 - ara, 0, .02)), 0); sil = der - 1.5 * (ac / np.maximum(kac, 1))[kay] * (p.grup not in ('kol', 'sac'))
        no = connected_components(ag(ort[e].all(1)), directed=False)[1]; en = np.zeros(no.max() + 1); np.maximum.at(en, no, der); sil = np.where(en[no] < pay + .02, np.minimum(sil, .99 * pay), sil); yeni.append((X - N * cek[:, None], sil / pay))
    for p, y in zip(Q, yeni):
        if y is None: p.gom = np.zeros(len(p.V)); continue
        X, sil = y; p.V, sil = X[p.key], sil[p.key]; p.gom = budar(p, 1 - sil, np.clip(sil, 0, 1))[0]
    return [p for p in parts if len(p.T)]


# ---- boyanan ayrıntı: dikiş, kırışık, saç dibi
def kumasboya(p, piv, seed=1):
    """Kumaşa dikiş ve kırışık boyar: açık kenardan (kol ağzı, paça, etek ucu, yaka) içeride koyu dikiş çizgisi ve açık kıvrım payı; dirsek, diz, koltuk altı ve belde uzvu saran kırışıklar. Desenin ve dokunun üstüne çarpılır."""
    e = kenar(p.key[p.T]); X = p.V[np.unique(p.key, return_index=True)[1]]; agac = None
    if len(e): t = np.linspace(0, 1, 5)[:-1, None, None]; agac = cKDTree((X[e[:, 0]] * (1 - t) + X[e[:, 1]] * t).reshape(-1, 3))
    onceki, g = p.boya, np.random.default_rng(seed); D = [(piv[a], unit(piv[son] - piv[a]), c, w) for a, son, c, w in ((4, 3, .050, .9), (6, 5, .050, .9), (8, 7, .070, 1.), (10, 9, .070, 1.))] + [(piv[3], unit(np.array([1, 1.2, 0])), .07, .8), (piv[5], unit(np.array([-1, 1.2, 0])), .07, .8), (piv[7], np.array([.45, .9, 0]), .08, .8), (piv[9], np.array([-.45, .9, 0]), .08, .8), (piv[1] - [0, .03, 0], np.array([0, 1., 0]), .10, .7)]; F = [(g.random(3) * 6, g.uniform(150, 210)) for _ in D]
    def f(q, n, uv, rgb):
        c = rgb if onceki is None else onceki(q, n, uv, rgb); v = np.zeros(len(q))
        for (o, d, w, k), (z, fr) in zip(D, F):  # kırışık: ekleme dik, dalgalı, tek yanı keskin
            r = q - o; y = r @ d; u = np.linalg.norm(r - y[:, None] * d, axis=1); s = np.exp(-(y / w) ** 2) * smooth(.20, .12, u); h = y * fr + 1.7 * np.sin(q[:, 0] * 31 + z[0]) + 1.5 * np.sin(q[:, 2] * 37 + z[1]) + .8 * np.sin(q[:, 1] * 23 + z[2]); t = (np.sin(h) + .45 * np.sin(2 * h + .9)) * (.6 + .4 * np.sin(q[:, 0] * 19 - q[:, 2] * 24 + z[2])); v += k * s * t
        v = 1 + .13 * np.clip(v, -1.6, 1.2)
        if agac is not None: d = agac.query(q, distance_upper_bound=.05)[0]; v = v * (1 + .05 * (d < .016) - .24 * np.exp(-((d - .019) / .0042) ** 2) - .18 * smooth(.006, .001, d))
        return np.clip(c * v[:, None], 0, 1)
    return f
def sacdibi(parts):
    """Alında ve şakakta saçın bittiği yer: son santimde ten saça doğru koyulaşır, saç takma gibi durmaz."""
    S = [p for p in parts if p.grup == 'sac' and p.yalniz == 'pis']; B = [p for p in parts if p.grup == 'bas' and not p.alfa]
    if not S or not B: return
    x = []
    for p in S: q, u = ornek(p.V, p.T, .004, uv=p.uv); x.append(q[I.oku(p.img, u)[:, 3] > .45])
    agac = cKDTree(np.vstack(x)); eski = B[0].boya
    def f(q, n, uv, rgb): c = rgb if eski is None else eski(q, n, uv, rgb); d = agac.query(q, distance_upper_bound=.03)[0] + .0022 * np.sin(q[:, 0] * 900) * np.sin(q[:, 1] * 260 + 1); return c * (1 - smooth(.013, .003, d)[:, None] * [.38, .44, .48])
    B[0].boya = f


# ---- çıktı
OLCEK = {'tum': 1.25, 'kedi': 2.0, 'kanat': 1.0, 'kapali': 1.3, 'bas': 2.4, 'agiz': .3, 'dis': .9, 'flama': .8, 'goz': 1.8, 'el': 1.15, 'sac': 1.1, 'ust': 1.0, 'alt': .72, 'kol': .8, 'ayak': .9, 'baslik': 1.15, 'biyik': 1.5, 'sakal': 1.5, 'gozluk': 1.2, 'yelek': 1.0, 'onluk': .7, 'dugum': 1.1, 'elde': .8, 'ince': .5, 'kulaklik': .8, 'kamera': 1., 'canta': 1., 'tabla': .55, 'simit': .7, 'orgu': 1.1}  # doku yoğunluğu
DERIN = {'kedi': .006, 'kanat': .004, 'kapali': .004, 'bas': .010, 'agiz': .003, 'dis': .003, 'flama': .004, 'goz': .004, 'el': .008, 'sac': .022, 'ust': .012, 'alt': .012, 'ayak': .008, 'baslik': .008, 'kol': .008, 'biyik': .004, 'sakal': .008, 'gozluk': .003, 'yelek': .010, 'onluk': .010, 'dugum': .006, 'elde': .008, 'ince': .004, 'kulaklik': .005, 'kamera': .005, 'canta': .014, 'tabla': .006, 'simit': .008, 'orgu': .006}  # ışının başladığı yükseklik (m)
BUTCE = {'bas': 720, 'agiz': 8, 'dis': 24, 'flama': 160, 'goz': 40, 'el': 280, 'sac': 260, 'ust': 620, 'alt': 420, 'kol': 200, 'ayak': 240, 'baslik': 260, 'biyik': 60, 'sakal': 150, 'gozluk': 120, 'yelek': 260, 'onluk': 140, 'dugum': 56, 'elde': 200, 'ince': 100, 'kulaklik': 100, 'kamera': 120, 'canta': 280, 'tabla': 90, 'simit': 400, 'orgu': 200}  # yakın kademe, üçgen
UZAK = [(780, .50, .008), (240, .26, .012)]  # orta ve uzak kademe: üçgen, doku yoğunluğu payı, kabuk aralığı (m)
INSAN = P.UZUV.copy()
NW = {'bas': .010, 'el': .006, 'yelek': .004, 'ayak': .006, 'onluk': .002, 'alt': .008}


def tanimlar():
    import halk_kisi, halk_seyirci, hayvan
    return {**halk_kisi.KISI, **halk_seyirci.SEYIRCI, **hayvan.HAYVAN}
def kur(ad):
    """Kişi ya da hayvan -> (ayrıntılı parçalar, kabuklar), sade ağlar (kad: kademe), eksenler, bilgi. Kişinin tabanı y = 0'a oturur."""
    t = time.time(); b, parts, info = tanimlar()[ad](); hay = hasattr(b, 'uzuv'); P.UZUV = b.uzuv if hay else INSAN; y0 = 0 if hay else min(p.V[:, 1].min() for p in parts if p.grup == 'ayak')
    for p in parts:
        p.V = p.V - [0, y0, 0]
        if p.boya is not None and y0: p.boya = (lambda eski: lambda q, n, uv, rgb: eski(q + [0, y0, 0], n, uv, rgb))(p.boya)  # boya kişinin kendi yüksekliğinde yazılmıştır: tabanla birlikte kaymasın
    ten_ = [(p.V, p.T, p.W) for p in parts if p.grup in ('bas', 'el', 'kol') and not p.alfa]
    piv = b.pivots() - [0, y0, 0]; bt = {**BUTCE, **info.pop('butce', {})}; eks = b.eksenler() - [0, y0, 0]
    if not hay:
        parts = gom(parts, eks); yz = yuz(parts)
        for p in parts: p.egri = partial(mercek, M=yz) if p.grup == 'bas' else None
    if not hay:
        for p in parts:
            if p.grup in P.KUMAS and p.yalniz != 'ag': p.boya = kumasboya(p, piv, len(p.V))
        sacdibi(parts)
    kh, ky = info.pop('h', 1.), info.pop('yog', 1.); nu = info.pop('uzak', (1., 1.)); L = P.sade(parts, bt, nw=NW, eks=eks, piv=None if hay else piv, dolgu=() if hay else ten_); KB = {}
    for m in L:
        m['kad'], m['kat'] = 0, 1.
        if m['grup'] == 'bas' and not hay: one(m, yz)
    renk = {s: hexc(c) for s, c in info.get('renk', {}).items()}
    for k, (n, yog, h) in enumerate(UZAK):
        if info.get('kabuk', True): KB[k + 1] = P.kabuk(parts, h * kh, renk, kapa=.024 * kh); M = P.uzak(KB[k + 1], round(n * nu[k]), piv[2])
        else: M = P.sade(parts, {g: max(12, round(v * (.34, .13)[k])) for g, v in bt.items()}, nw=NW, eks=eks)
        for m in M:
            m['kad'], m['kat'] = k + 1, yog * ky; L.append(m)
            if 'renk' in m and m['slot'] in renk: m['renk'] = np.clip(m['renk'] / np.maximum(renk[m['slot']], .02), 0, 1)  # giysinin boyası oyunda köşeyle çarpılır
            if 'katla' in info: a, b = info['katla']; m['W'][:, b] += m['W'][:, a]; m['W'][:, a] = 0  # uzakta ayrı oynamayan kemik (göz)
    if not hay: import pickle; pickle.dump(heykel(KB[1], piv), open(f'{OUT}/kabuk-{ad}.pkl', 'wb'))
    info['boy'] = float(max(p.V[:, 1].max() for p in parts if hay or p.grup in ('bas', 'sac', 'baslik'))); info['uzuv'] = P.UZUV; say = lambda k: sum(len(m['T']) for m in L if m['kad'] == k)
    print(f'{ad:10s} {sum(len(p.T) for p in parts):7d} -> {say(0)}/{say(1)}/{say(2)} üçgen  ' + ' '.join(f'{g}:{sum(len(m["T"]) for m in L if m["grup"] == g and m["kad"] == 0)}' for g in dict.fromkeys(m['grup'] for m in L if not m['kad'])) + f'  {time.time() - t:.1f} s', flush=True); return (parts, KB), L, piv, info


def heykel(K_, piv, hedef=9000):
    """Donmuş seyircinin kaynağı (seyirci.py): orta kademenin kabuğundan ince ağ, rengi ve kemikleri köşesinde."""
    V, T = K_['V'], K_['T']; k = smooth(piv[2][1] - .02, piv[2][1] + .05, V[:, 1])[:, None]; t = P.azalt(piv[2] + (V - piv[2]) * (1 + 1.6 * k), K_['N'], T, hedef, .02, ek=K_['C'], ekw=.03); u, i = np.unique(t, return_inverse=True); W = K_['W'][u]; j = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, j, 1); return dict(V=V[u], N=K_['N'][u], T=i.reshape(-1, 3), C=K_['C'][u], slot=K_['slot'][u], B=j, w=w[:, 1] / np.maximum(w.sum(1), 1e-9), kol=K_['kol'][u])


def _isci(ads, isin, boru):
    """Kişileri kurar, ortak açılımı bekler, kendi piksellerini pişirir (boya işlevleri süreçler arasında taşınamaz)."""
    try:
        R = {n: kur(n) for n in ads}; boru.send({n: R[n][1:] for n in ads}); w, h, L = boru.recv(); img, dolu = np.zeros((h, w, 3), np.float32), np.zeros((h, w), bool)
        for n in ads:
            P.UZUV = R[n][3]['uzuv']; P.pisir(R[n][0][0], [m for m in L[n] if 'renk' not in m], w, h, img, dolu, DERIN, rays=isin)
        i = np.where(dolu.ravel())[0]; boru.send((i, img.reshape(-1, 3)[i]))
    except Exception: import traceback; boru.send(traceback.format_exc())


def main():
    import multiprocessing as mp, pickle
    a = sys.argv[1:]; opt = lambda n, d=None: a[a.index('--' + n) + 1] if '--' + n in a else d; dosya = OUT + ('/pismis-az.pkl' if '--yalniz' in a else '/pismis.pkl')
    if '--son' in a: return bitir(*pickle.load(open(dosya, 'rb')))
    ads = opt('yalniz', ','.join(tanimlar())).split(','); os.makedirs(OUT, exist_ok=True); en, isin, n = int(opt('en', 2048 if len(ads) > 4 else 1024)), int(opt('isin', 40)), min(len(ads), int(opt('jobs', 4))); K = mp.get_context('fork'); W = []
    for i in range(n): x, y = K.Pipe(); q = K.Process(target=_isci, args=(ads[i::n], isin, y)); q.start(); W.append((x, q))
    def al(x):
        r = x.recv()
        if isinstance(r, str): [q.terminate() for _, q in W]; sys.exit(r)
        return r
    R = {}; [R.update(al(x)) for x, _ in W]; w, h, util, tx = P.ac([R[k][0] for k in ads], OLCEK, en, float(opt('texel', 230))); print('atlas', w, h, f'doluluk %{util * 100:.0f}, {tx:.0f} px/m', flush=True); img, dolu = np.zeros((h, w, 3), np.float32), np.zeros((h, w), bool)
    for i, (x, _) in enumerate(W): x.send((w, h, {k: R[k][0] for k in ads[i::n]}))
    for x, q in W: i, c = al(x); img.reshape(-1, 3)[i] = c; dolu.reshape(-1)[i] = True; q.join()
    pickle.dump((ads, R, img, dolu), open(dosya, 'wb')); return bitir(ads, R, img, dolu)


def bitir(ads, R, img, dolu):
    """Pişen dokudan sonrası: dudaklar, orta kademenin dokusu, paket. `--son` yalnız burayı çalıştırır (ışınlar .preview/halk/pismis.pkl'dendir, dakika sürmez)."""
    a = sys.argv[1:]; opt = lambda n, d=None: a[a.index('--' + n) + 1] if '--' + n in a else d
    for k in ads:
        for m in R[k][0]: P.dudak(m) if m['kumas'] else m.update(koyu=np.ones(len(m['src'])))
    for k in ads: P.yakindan(R[k][0], img, dolu, R[k][1][2])
    img = P.yay(img, dolu); im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)); im.save(OUT + '/atlas.png')
    if '--bake' in a: paketle(ads, R, im)
    else: onizle(ads, R, img, int(opt('kad', 0)))
    return 0


def paketle(ads, R, im):
    """assets/halk.bin: başlık boyu (u32), başlık (JSON), ham deflate. Kişi ve kademe başına sütun sütun fark kodlu diziler (okuyan: src/world/life-pack.js). assets/halk.webp: doku."""
    import zopfli.zlib as Z
    yol = OUT + '/halk' if '--yalniz' in sys.argv else ROOT + '/assets/halk'
    raw, head = [], []; at = 0
    def yaz(x, kod=None):
        nonlocal at; x = np.asarray(x)
        if kod == 16: d = np.diff(np.concatenate([[0], x.astype(np.int64)])); d = ((d << 1) ^ (d >> 63)) & 0xffff; b = np.concatenate([d & 255, d >> 8]).astype(np.uint8).tobytes()  # zikzak fark, alt baytlar + üst baytlar
        elif kod == 8: b = (np.diff(np.concatenate([[0], x.astype(np.int64)])) & 255).astype(np.uint8).tobytes()
        else: b = x.astype(np.uint8).tobytes()
        raw.append(b); at += len(b)
    for k in ads:
        L, piv, info = R[k]; kad = []; o = at
        for s in range(3):
            V, N, U, B, S, G, T = [], [], [], [], [], [], []; n = 0; renkli = any('renk' in m for m in L if m['kad'] == s)
            for m in [m for m in L if m['kad'] == s]:
                c = m['src']; W = m['W'][c]; i = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, i, 1); w = w[:, 1] / np.maximum(w.sum(1), 1e-9); q = np.round(w * 63).astype(int); j = np.where(q == 0, i[:, 0], i[:, 1]); V.append(m['V'][c]); N.append(m['N'][c]); U.append(renk13(m['renk']) if renkli else m['uv']); B.append(np.stack([i[:, 0] | j << 4, q], 1)); S.append(m['slot'] | np.round(m['koyu'] * 31).astype(int) << 3); G.append(np.full(len(c), round(m['parlak'] * 255))); T.append(m['uvT'] + n); n += len(c)
            V, N, U, B, S, G, T = [np.concatenate(x) for x in (V, N, U, B, S, G, T)]; T, sira = _sirala(T, n); V, N, U, B, S, G = [x[sira] for x in (V, N, U, B, S, G)]
            for c in range(3): yaz(np.round(V[:, c] / (3e-4 if s == 0 else 1.2e-3)) * (1 if s == 0 else 4), 16)
            z = N / np.abs(N).sum(1, keepdims=True); e = z[:, :2].copy(); f = z[:, 2] < 0; e[f] = (1 - np.abs(z[f][:, 1::-1])) * np.where(z[f][:, :2] >= 0, 1, -1)
            for c in range(2): yaz(np.round(e[:, c] * 127) + 127, 8)
            for c in range(2): yaz(U[:, c] if renkli else np.round(np.clip(U[:, 0] if c == 0 else 1 - U[:, 1], 0, 1) * 8191), 16)  # v aşağı doğru (resim sırası)
            yaz(B[:, 0], 8); yaz(B[:, 1], 8); yaz(S, 8); yaz(G, 8); yaz(T.reshape(-1), 16); kad.append([n, len(T) * 3] + [1] * renkli)
        head.append({'ad': k, 'boy': round(info['boy'], 3), 'renk': {str(a): c for a, c in info.get('renk', {}).items()}, 'at': o, 'kad': kad, 'piv': np.round(piv, 4).tolist()})
    raw = b''.join(raw); z = Z.compress(raw, numiterations=8)[2:-4]; h = json.dumps({'boyut': len(raw), 'kisi': head}, separators=(',', ':')).encode(); open(yol + '.bin', 'wb').write(struct.pack('<I', len(h)) + h + z); im.save(yol + '.webp', quality=int(sys.argv[sys.argv.index('--q') + 1]) if '--q' in sys.argv else 80, method=6)
    print(f'{yol}.bin {(4 + len(h) + len(z)) / 1024:.0f} KB (ham {len(raw) / 1024:.0f} KB), .webp {os.path.getsize(yol + ".webp") / 1024:.0f} KB')


def renk13(c):
    """Köşe rengi (sRGB 0..1) iki uv sütununa sığar: u = r'nin 8 biti ve g'nin üst 5 biti, v = g'nin alt 3 biti ve b'nin 8 biti."""
    q = np.round(np.clip(c, 0, 1) * 255).astype(int); return np.stack([q[:, 0] << 5 | q[:, 1] >> 3, (q[:, 1] & 7) << 8 | q[:, 2]], 1)
def _sirala(T, n):
    """Üçgenleri ve köşeleri ekran kartı önbelleğine göre dizer -> (T, yeni köşe sırası)."""
    import meshoptimizer as mo
    t = np.ascontiguousarray(T.reshape(-1), np.uint32); o = np.zeros_like(t); mo.optimize_vertex_cache(o, t, len(t), n); u, first = np.unique(o, return_index=True); sira = u[np.argsort(first)]; yer = np.full(n, -1); yer[sira] = np.arange(len(sira)); assert len(sira) == n, (len(sira), n); return yer[o].reshape(-1, 3), sira


def onizle(ads, R, img, kad=0):
    """Pişmiş kişileri yan yana GLB yapar (.preview/sahne.bin; .preview/halk-bak.js gösterir)."""
    from jf.glb import glb
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)); Q = []; n = len(ads); yz = '--yuz' in sys.argv
    for i, a in enumerate(ads):
        L, piv, info = R[a]; X = np.array([(i % 6 - (min(n, 6) - 1) / 2) * .34, 1.62 - info['boy'] - (i // 6) * .42, 0]) if yz else np.array([(i - (n - 1) / 2) * .85, 0, 0]); renk = info.get('renk', {})
        for s in range(5):
            V, N, T, U, k = [], [], [], [], 0
            for m in [m for m in L if m['slot'] == s and m['kad'] == kad]: V.append(m['V'][m['src']]); N.append(m['N'][m['src']]); U.append(m['uv']); T.append(m['uvT'] + k); k += len(m['src'])
            if not V: continue
            V, T = np.vstack(V) + X, np.vstack(T); c = np.ones(3) if s == 0 or kad else hexc(renk.get(s, '#ffffff')); g = im if s == 0 or kad else Image.fromarray((np.clip((np.asarray(im) / 255.) ** 2.2 * c ** 2.2, 0, 1) ** (1 / 2.2) * 255 + .5).astype(np.uint8))
            if yz: T = T[V[T][:, :, 1].min(1) > 1.2 - (i // 6) * .42]
            if len(T): Q.append((V, np.vstack(U), T, g, 0, np.vstack(N)))
    glb(Q, ROOT + '/.preview/sahne.bin'); r = (n - 1) // 6; f = (7 if n < 5 else 10) + 5 * r; json.dump({'keepN': 1, 'cams': json.loads(sys.argv[sys.argv.index('--kam') + 1]) if '--kam' in sys.argv else [[[0, 1.5, 4], [0, 1.44 - .21 * r, 0], f], [[-2.6, 1.5, 3], [0, 1.44, 0], f]] if yz else [[[0, 1.1, 6], [0, .92, 0], 19], [[-3.2, 1.3, 5], [0, .92, 0], 19], [[3.2, 1.3, -5], [0, .92, 0], 19], [[0, 1.62, 2.6], [0, 1.52, 0], 14 if n < 4 else 24]]}, open(ROOT + '/.preview/sahne.json', 'w'))


if __name__ == '__main__': sys.exit(main())
