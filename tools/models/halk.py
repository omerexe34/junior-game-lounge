"""Kasabalılar: CC0 MakeHuman gövdesi ve kıyafetleri + burada yontulan eşyalar -> assets/halk.bin (ağlar) ve assets/halk.webp (tek doku).

  TEN=<ara3d-data>/assets python3 tools/models/halk.py [--yalniz amca,teyze] [--bake] [--jobs 4]
Her kişi 13 kemikli iskelete oturur (jf/insan.py), jf/pisir.py ile sadeleşir ve pişer. Önizleme: .preview/halk/<ad>.glb. Tanımlar: halk_kisi.py."""
import json, os, struct, sys, time
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter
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
        v, t, T = I.split(q.F[m], q.FT[m], len(q.uv)); o = {'nmap': nm, **o}; mask = o.pop('mask', None); r = Yuksek(X[v], T, W[v] @ b.life, o.pop('grup'), o.pop('img'), uv=q.uv[t], key=v, **o)
        if mask is not None: r.T = r.T[mask(r.V[r.T].mean(1))]
        out.append(r)
    return out, q.dele
def ten(b, deri, dele, kas='eyebrow009', kasrenk='#3a2a20', kasguc=.8, goz='brown', ton=(1, 1, 1), boya=None, yaka=5):
    """Baş, eller ve açıkta kalan kol/bacak; göz ve kaşlar."""
    img = resim(f'skin_{deri}.jpg', 2048) * np.array(ton, np.float32); V, uv, T, W, v = b.ten(dele, yaka=yaka); hd = W[:, KEMIK.index('head')] + .0; fr = W[:, [4, 6]].max(1); ar = W[:, [3, 5]].max(1); c = lambda w: w[T].mean(1); out = []; neck = b.pivots()[2][1] - .075; N = normals(V, T, np.unique(v, return_inverse=True)[1].reshape(-1)); y = V[T].mean(1)[:, 1]
    wr = b.joint('wrist.L')[1] + .012; m = {'bas': (c(hd) > .45) | (c(fr) + c(ar) < .3) & (y > neck), 'el': (c(fr) > .5) & (y < wr)}; m['kol'] = ~m['bas'] & ~m['el']
    for g, q in m.items():
        if q.any(): r = Yuksek(V, T[q], W, g, img, uv=uv, key=v, N=N, parlak=.16, boya=boya if g == 'bas' else None); out.append(r)
    f = I.Vekil('eyes_low-poly'); X, u, t, w, k = b.giy(f); out.append(Yuksek(X - [0, 0, .0006], t, kem(head=1), 'goz', resim(f'eyes_{goz}.png', 512, 'RGB'), uv=u, key=k, parlak=.55, ao=.35))
    lip = b.joint('oris05'), b.joint('oris01'); ag = (lip[0] + lip[1]) / 2; a = np.linspace(0, 2 * np.pi, 9)[:-1]; k = b.joint('eye.L')[0] / .0325; out.append(Yuksek(np.vstack([ag + [0, 0, -.007 * k], ag + np.stack([np.cos(a) * .029, np.sin(a) * .008, -.007 - np.cos(a) ** 2 * .015], 1) * k]), [[0, i + 1, (i + 1) % 8 + 1] for i in range(8)], kem(head=1), 'agiz', hexc('#3a1512'), ao=0))
    f = I.Vekil('eyebrows_' + kas); X, u, t, w, k = b.giy(f); n = normals(X, t, k); im = resim(f'eyebrows_{kas}.png', 512, 'RGBA'); im = im.copy(); im[..., :3] = hexc(kasrenk); im[..., 3] = np.clip(im[..., 3] * kasguc, 0, 1); out.append(Yuksek(X + n * .0012, t, kem(head=1), 'bas', im, uv=u, key=k, alfa=True, yalniz='pis', ao=0)); return out
def govde(b): k = I.K(); V = b.world(b.V, b.W); return V, np.concatenate([k.F[:, [0, 1, 2]], k.F[:, [0, 2, 3]]])
def sac(b, f, kapat=.013, r=.003, h=.004, renk=None, slot=SAC, kes=None, dip=.015):
    """Şerit saçı dolu kabuğa çevirir (sade ağ kabuktan, renk şeritlerden gelir). Kabuk saç dibinde tene iner. kes(p) >= 0 kalan bölge."""
    q = I.Vekil('hair_' + f); X, uv, T, W, k = b.giy(q); im = doku('hair_' + f, '', 1024, 'RGBA'); dy = doku('hair_' + f, '_dye', 1024, 'RGBA') if renk is None else im
    if im[..., 3].min() > .9: im = im.copy(); im[..., 3] = 1
    p, u = ornek(X, T, h * .5, uv=uv); a = I.oku(im, u)[:, 3] > .45; p = p[a]
    if kes is not None: p = p[kes(p) > 0]
    A = Alan([govde(b)], (p.min(0) - kapat - .025, p.max(0) + kapat + .025), h, 0); n = A.n; O = np.ones(n, bool); O[tuple(np.round((p - A.lo) / h).astype(int).T)] = False; uz = distance_transform_edt(O) * h
    d = np.minimum(uz - r, A.D + .001) - kapat; ac = np.where(d > 0, distance_transform_edt(d > 0), -distance_transform_edt(d <= 0)) * h + kapat; D = np.maximum(gaussian_filter(ac, .9), gaussian_filter(uz, 1.) - dip)
    v, nn, t = yuzey(D, A.lo, h, 0., 5); w = np.zeros((len(v), 13)); w[:, 2] = 1; near = cKDTree(X).query(v)[1]; c = np.clip(W[near][:, 1] * 1.2, 0, .8); w[:, 2] -= c; w[:, 1] += c
    if renk is None: g = gri(dy, .84, True); g[..., 3] = im[..., 3]; im = g
    return [Yuksek(v, t, w, 'sac', [.5, .5, .5], N=nn, slot=slot, parlak=.24, yalniz='ag'), Yuksek(X, T, W, 'sac', im, uv=uv, key=k, alfa=True, slot=slot, yalniz='pis', ao=.8)], X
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


# ---- çıktı
OLCEK = {'tum': 1.25, 'kedi': 2.0, 'kanat': 1.0, 'kapali': 1.3, 'bas': 2.4, 'agiz': .3, 'goz': 1.8, 'el': 1.15, 'sac': 1.1, 'ust': 1.0, 'alt': .72, 'kol': .8, 'ayak': .9, 'baslik': 1.15, 'biyik': 1.5, 'sakal': 1.5, 'gozluk': 1.2, 'yelek': 1.0, 'onluk': .7, 'elde': .8, 'kulaklik': .8, 'kamera': 1., 'canta': .6, 'tabla': .55, 'simit': .7, 'orgu': 1.1}  # doku yoğunluğu
DERIN = {'kedi': .006, 'kanat': .004, 'kapali': .004, 'bas': .010, 'agiz': .003, 'goz': .004, 'el': .008, 'sac': .022, 'ust': .012, 'alt': .012, 'ayak': .008, 'baslik': .008, 'kol': .008, 'biyik': .004, 'sakal': .008, 'gozluk': .003, 'yelek': .010, 'onluk': .010, 'elde': .008, 'kulaklik': .005, 'kamera': .005, 'canta': .008, 'tabla': .006, 'simit': .008, 'orgu': .006}  # ışının başladığı yükseklik (m)
BUTCE = {'bas': 720, 'agiz': 8, 'goz': 40, 'el': 280, 'sac': 260, 'ust': 620, 'alt': 420, 'kol': 160, 'ayak': 200, 'baslik': 260, 'biyik': 60, 'sakal': 150, 'gozluk': 120, 'yelek': 260, 'onluk': 140, 'elde': 200, 'kulaklik': 100, 'kamera': 120, 'canta': 240, 'tabla': 90, 'simit': 400, 'orgu': 200}  # yakın kademe, üçgen
UZAK = [(780, .50, .008), (240, .26, .012)]  # orta ve uzak kademe: üçgen, doku yoğunluğu payı, kabuk aralığı (m)
INSAN = P.UZUV.copy()
NW = {'bas': .010, 'el': .006, 'yelek': .004, 'ayak': .006, 'onluk': .002, 'alt': .008}


def tanimlar():
    import halk_kisi, hayvan
    return {**halk_kisi.KISI, **hayvan.HAYVAN}
def kur(ad):
    """Kişi ya da hayvan -> (ayrıntılı parçalar, kabuklar), sade ağlar (kad: kademe), eksenler, bilgi. Kişinin tabanı y = 0'a oturur."""
    t = time.time(); b, parts, info = tanimlar()[ad](); hay = hasattr(b, 'uzuv'); P.UZUV = b.uzuv if hay else INSAN; y0 = 0 if hay else min(p.V[:, 1].min() for p in parts if p.grup == 'ayak')
    for p in parts: p.V = p.V - [0, y0, 0]
    piv = b.pivots() - [0, y0, 0]; bt = {**BUTCE, **info.pop('butce', {})}; eks = b.eksenler() - [0, y0, 0]; kh, ky = info.pop('h', 1.), info.pop('yog', 1.); nu = info.pop('uzak', (1., 1.)); L = P.sade(parts, bt, nw=NW, eks=eks, piv=None if hay else piv); KB = {}
    for m in L: m['kad'], m['kat'] = 0, 1.
    renk = {s: hexc(c) for s, c in info.get('renk', {}).items()}
    for k, (n, yog, h) in enumerate(UZAK):
        if info.get('kabuk', True): KB[k + 1] = P.kabuk(parts, h * kh, renk, kapa=.024 * kh); M = P.uzak(KB[k + 1], round(n * nu[k]), piv[2])
        else: M = P.sade(parts, {g: max(12, round(v * (.34, .13)[k])) for g, v in bt.items()}, nw=NW, eks=eks)
        for m in M:
            m['kad'], m['kat'] = k + 1, yog * ky; L.append(m)
            if 'katla' in info: a, b = info['katla']; m['W'][:, b] += m['W'][:, a]; m['W'][:, a] = 0  # uzakta ayrı oynamayan kemik (göz)
    info['boy'] = float(max(p.V[:, 1].max() for p in parts if hay or p.grup in ('bas', 'sac', 'baslik'))); info['uzuv'] = P.UZUV; say = lambda k: sum(len(m['T']) for m in L if m['kad'] == k)
    print(f'{ad:10s} {sum(len(p.T) for p in parts):7d} -> {say(0)}/{say(1)}/{say(2)} üçgen  ' + ' '.join(f'{g}:{sum(len(m["T"]) for m in L if m["grup"] == g and m["kad"] == 0)}' for g in dict.fromkeys(m['grup'] for m in L if not m['kad'])) + f'  {time.time() - t:.1f} s', flush=True); return (parts, KB), L, piv, info


def _isci(ads, isin, boru):
    """Kişileri kurar, ortak açılımı bekler, kendi piksellerini pişirir (boya işlevleri süreçler arasında taşınamaz)."""
    try:
        R = {n: kur(n) for n in ads}; boru.send({n: R[n][1:] for n in ads}); w, h, L = boru.recv(); img, dolu = np.zeros((h, w, 3), np.float32), np.zeros((h, w), bool)
        for n in ads:
            P.UZUV = R[n][3]['uzuv']; P.pisir(R[n][0][0], [m for m in L[n] if m['grup'] != 'tum'], w, h, img, dolu, DERIN, rays=isin)
            for k, K_ in R[n][0][1].items(): P.pisir_uzak(K_, [m for m in L[n] if m['kad'] == k], w, h, img, dolu)
        i = np.where(dolu.ravel())[0]; boru.send((i, img.reshape(-1, 3)[i]))
    except Exception: import traceback; boru.send(traceback.format_exc())


def main():
    import multiprocessing as mp
    a = sys.argv[1:]; opt = lambda n, d=None: a[a.index('--' + n) + 1] if '--' + n in a else d
    ads = opt('yalniz', ','.join(tanimlar())).split(','); os.makedirs(OUT, exist_ok=True); en, isin, n = int(opt('en', 2048 if len(ads) > 4 else 1024)), int(opt('isin', 40)), min(len(ads), int(opt('jobs', 4))); K = mp.get_context('fork'); W = []
    for i in range(n): x, y = K.Pipe(); q = K.Process(target=_isci, args=(ads[i::n], isin, y)); q.start(); W.append((x, q))
    def al(x):
        r = x.recv()
        if isinstance(r, str): [q.terminate() for _, q in W]; sys.exit(r)
        return r
    R = {}; [R.update(al(x)) for x, _ in W]; w, h, util, tx = P.ac([R[k][0] for k in ads], OLCEK, en, float(opt('texel', 175))); print('atlas', w, h, f'doluluk %{util * 100:.0f}, {tx:.0f} px/m', flush=True); img, dolu = np.zeros((h, w, 3), np.float32), np.zeros((h, w), bool)
    for i, (x, _) in enumerate(W): x.send((w, h, {k: R[k][0] for k in ads[i::n]}))
    for x, q in W: i, c = al(x); img.reshape(-1, 3)[i] = c; dolu.reshape(-1)[i] = True; q.join()
    for k in ads:
        for m in R[k][0]: P.dudak(m) if m['kumas'] else m.update(koyu=np.ones(len(m['src'])))
    img = P.yay(img, dolu); im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)); im.save(OUT + '/atlas.png')
    if '--bake' in a: paketle(ads, R, im)
    else: onizle(ads, R, img, int(opt('kad', 0)))
    return 0


def paketle(ads, R, im):
    """assets/halk.bin: başlık boyu (u32), başlık (JSON), ham deflate. Kişi ve kademe başına sütun sütun fark kodlu diziler (okuyan: src/world/life-pack.js). assets/halk.webp: doku."""
    import zopfli.zlib as Z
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
            V, N, U, B, S, G, T = [], [], [], [], [], [], []; n = 0
            for m in [m for m in L if m['kad'] == s]:
                c = m['src']; W = m['W'][c]; i = np.argsort(-W, 1)[:, :2]; w = np.take_along_axis(W, i, 1); w = w[:, 1] / np.maximum(w.sum(1), 1e-9); q = np.round(w * 63).astype(int); j = np.where(q == 0, i[:, 0], i[:, 1]); V.append(m['V'][c]); N.append(m['N'][c]); U.append(m['uv']); B.append(np.stack([i[:, 0] | j << 4, q], 1)); S.append(m['slot'] | np.round(m['koyu'] * 31).astype(int) << 3); G.append(np.full(len(c), round(m['parlak'] * 255))); T.append(m['uvT'] + n); n += len(c)
            V, N, U, B, S, G, T = [np.concatenate(x) for x in (V, N, U, B, S, G, T)]; T, sira = _sirala(T, n); V, N, U, B, S, G = [x[sira] for x in (V, N, U, B, S, G)]
            for c in range(3): yaz(np.round(V[:, c] / (3e-4 if s == 0 else 1.2e-3)) * (1 if s == 0 else 4), 16)
            z = N / np.abs(N).sum(1, keepdims=True); e = z[:, :2].copy(); f = z[:, 2] < 0; e[f] = (1 - np.abs(z[f][:, 1::-1])) * np.where(z[f][:, :2] >= 0, 1, -1)
            for c in range(2): yaz(np.round(e[:, c] * 127) + 127, 8)
            for c in range(2): yaz(np.round(np.clip(U[:, 0] if c == 0 else 1 - U[:, 1], 0, 1) * 8191), 16)  # v aşağı doğru (resim sırası)
            yaz(B[:, 0], 8); yaz(B[:, 1], 8); yaz(S, 8); yaz(G, 8); yaz(T.reshape(-1), 16); kad.append([n, len(T) * 3])
        head.append({'ad': k, 'boy': round(info['boy'], 3), 'renk': {str(a): c for a, c in info.get('renk', {}).items()}, 'at': o, 'kad': kad, 'piv': np.round(piv, 4).tolist()})
    raw = b''.join(raw); z = Z.compress(raw, numiterations=8)[2:-4]; h = json.dumps({'boyut': len(raw), 'kisi': head}, separators=(',', ':')).encode(); open(ROOT + '/assets/halk.bin', 'wb').write(struct.pack('<I', len(h)) + h + z); im.save(ROOT + '/assets/halk.webp', quality=int(sys.argv[sys.argv.index('--q') + 1]) if '--q' in sys.argv else 76, method=6)
    print(f'assets/halk.bin {(4 + len(h) + len(z)) / 1024:.0f} KB (ham {len(raw) / 1024:.0f} KB), assets/halk.webp {os.path.getsize(ROOT + "/assets/halk.webp") / 1024:.0f} KB')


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
