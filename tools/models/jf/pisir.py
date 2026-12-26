"""Ayrıntılı ağdan sade ağa: gizli yüz ayıklama, hedefli sadeleştirme, ortak açılım (xatlas) ve renk pişirme (ışın izleme, AO, kıvrım gölgesi).

Yuksek: pişirilecek ayrıntılı parça. sade(...) onlardan oyunun ağını, ac(...) hepsinin tek atlastaki açılımını, pisir(...) dokuyu üretir."""
import ctypes
import numpy as np
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from .bake import _simp, _u, _f
from .insan import normals, oku
from .mesh import unit


class Yuksek:
    """grup: birlikte sadeleşen ve pişen parçalar. img: doku (uv ile) ya da düz renk (3,). alfa: dokunun dördüncü kanalı delik açar.
    boya(p, n, uv, rgb) -> rgb: konuma bağlı renk. slot: köşe rengiyle çarpılan giysi yuvası. yalniz: 'pis' yalnız pişirmede, 'ag' yalnız ağda, 'yakin' yalnız yakın kademede görünür, 'ust' başka parçayı örtmez (martının açılıp kapanan kanadı). key: dikişte ayrılmış köşelerin ortak numarası. gom: köşenin üst katın altına ne kadar girdiği (0..1; halk.gom yazar). egri(V): sadeleştirme hatasının ve doku yoğunluğunun ölçüldüğü yer (kedide yüzü büyütür; modül düzeyinde işlev olmalı)."""
    def __init__(s, V, T, W, grup, img, uv=None, N=None, key=None, alfa=False, boya=None, slot=0, parlak=.1, nmap=None, yalniz='', ao=1., egri=None):
        s.V, s.T, s.W, s.grup, s.uv, s.alfa, s.boya, s.slot, s.parlak, s.nmap, s.yalniz, s.ao, s.egri = np.asarray(V, float), np.asarray(T, np.int64), np.asarray(W, float), grup, uv, alfa, boya, slot, parlak, nmap, yalniz, ao, egri; s.gom = None
        s.img = np.asarray(img, np.float32); s.key = np.arange(len(s.V)) if key is None else np.unique(key, return_inverse=True)[1].reshape(-1); s.N = normals(s.V, s.T, s.key) if N is None else unit(N)
        if s.W.ndim == 1: s.W = np.tile(s.W, (len(s.V), 1))
    def renk(s, t, b):
        """Yüz t'de (b: ağırlık merkezli yer) -> rgb, alfa, eğik normal."""
        q = s.T[t]; g = lambda A: (A[q] * b[..., None]).sum(1); p, n = g(s.V), unit(g(s.N)); a = np.ones(len(t)); uv = g(s.uv) if s.uv is not None else None
        if s.img.ndim == 1: c = np.tile(s.img[:3], (len(t), 1))
        else:
            c = oku(s.img, uv)
            if s.alfa: a = c[:, 3]
            c = c[:, :3]
        if s.nmap is not None:
            e1, e2 = s.V[q[:, 1]] - s.V[q[:, 0]], s.V[q[:, 2]] - s.V[q[:, 0]]; d1, d2 = s.uv[q[:, 1]] - s.uv[q[:, 0]], s.uv[q[:, 2]] - s.uv[q[:, 0]]; r = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; r = np.where(np.abs(r) < 1e-12, 1e-12, r)[:, None]
            tx = unit((e1 * d2[:, 1:] - e2 * d1[:, 1:]) / r); ty = unit((e2 * d1[:, :1] - e1 * d2[:, :1]) / r); m = oku(s.nmap, uv) * 2 - 1; n = unit(tx * m[:, :1] + ty * m[:, 1:2] + n * np.maximum(m[:, 2:3], .2))
        if s.boya is not None: c = s.boya(p, n, uv, c)
        return c, a, n


def _birlesik(parts):
    V, T, I, k = [], [], [], 0
    for i, p in enumerate(parts): V.append(p.V); T.append(p.T + k); I.append(np.full(len(p.T), i)); k += len(p.V)
    return np.vstack(V), np.vstack(T), np.concatenate(I)
def isik(V, T): return RayMeshIntersector(trimesh.Trimesh(V, T, process=False), scale_to_box=False)


ESIK = {'ayak': (.10, 1), 'ust': (.13, 5), 'bas': (.02, 6), 'kol': (.02, 4), 'el': (.02, 3), 'agiz': (-1, 0), 'goz': (-1, 0), 'tabla': (-1, 0), 'canta': (-1, 0)}  # grup -> (görünürlük eşiği, kenar payı): ten giysi ve saçın altına doğru sürer; -1 hiç ayıklanmaz (tablanın iri üçgenleri simitlerin arasından görünür, çantanın kapağı tırtıklı kesim kenarı yüzünden biçimini yitirir)
KUMAS = ('ust', 'alt')
UST_KEMIK = [0, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9, 8, 10]
POZLAR = [{}, {3: (0, 0, 1.9), 5: (0, 0, -1.9), 4: (0, 0, .4), 6: (0, 0, -.4), 7: (-.55, 0, 0), 9: (.4, 0, 0), 10: (.6, 0, 0)}, {3: (-1.25, 0, 0), 5: (-.7, 0, 0), 4: (-1.5, 0, 0), 6: (-1.3, 0, 0), 7: (.4, 0, 0), 8: (.6, 0, 0), 9: (-.55, 0, 0)}]  # duruş; kollar yukarıda ve adım; eller önde ve öbür adım
def poz(V, W, piv, aci):
    """Oyunun iskeletiyle poz verilmiş köşeler. aci: kemik -> (rx, ry, rz)."""
    if not aci: return V
    M = np.tile(np.eye(4), (13, 1, 1))
    for k in range(1, 13):
        x, y, z = aci.get(k, (0, 0, 0)); a, b, c, d, e, f = np.cos(x), np.sin(x), np.cos(y), np.sin(y), np.cos(z), np.sin(z); R = np.array([[c * e + d * b * f, d * b * e - c * f, d * a], [a * f, a * e, -b], [c * b * f - d * e, d * f + c * b * e, c * a]]); m = np.eye(4); m[:3, :3] = R; m[:3, 3] = piv[k] - R @ piv[k]; M[k] = M[UST_KEMIK[k]] @ m
    B = np.einsum('vk,kij->vij', W / W.sum(1, keepdims=True), M); return np.einsum('vij,vj->vi', B[:, :3, :3], V) + B[:, :3, 3]


def gorunur(parts, rays=32, esik=.13, halka=3, seed=2, eks=None, piv=None, dolgu=()):
    """Her parçada dışarıdan görülebilen yüzler (artı kenarında birkaç halka). piv verilirse birkaç pozda bakılır: kol kalkınca koltuk altı, adımda kasık açılır. dolgu: yalnız örten ağlar (V, T, W); giysi altında silinmiş ten, kumaşın iç yüzünü yine örter."""
    solid = [p for p in parts if p.yalniz != 'pis' and not p.alfa]; V0, T, I = _birlesik(solid); W = np.vstack([p.W for p in solid]); ort = np.concatenate([np.full(len(p.T), p.yalniz != 'ust') for p in solid]); g = np.random.default_rng(seed); see = np.zeros(len(T)); out = {}
    for aci in POZLAR if piv is not None else [{}]:
        V = poz(V0, W, piv, aci); D = [(poz(v, w, piv, aci), t) for v, t, w in dolgu]; k = np.cumsum([len(V)] + [len(v) for v, _ in D]); X = isik(np.vstack([V] + [v for v, _ in D]), np.vstack([T[ort]] + [t + a for (_, t), a in zip(D, k)])); A, B, C = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; n = unit(np.cross(B - A, C - A)); c = (A + B + C) / 3; acc = np.zeros(len(T))
        for _ in range(rays): d = unit(n + unit(g.normal(size=n.shape)) * .98); acc += ~X.intersects_any(c + n * 8e-4, d)
        see = np.maximum(see, acc / rays)
    A, B, C = V0[T[:, 0]], V0[T[:, 1]], V0[T[:, 2]]; n = unit(np.cross(B - A, C - A)); c = (A + B + C) / 3; yer = np.unique(np.round(V0 * 1e5).astype(np.int64), axis=0, return_inverse=True)[1].reshape(-1); acik = np.zeros(yer.max() + 1, bool)
    ten = np.isin(I, [i for i, p in enumerate(solid) if p.grup in ('bas', 'el', 'kol')]); acik[yer[T[ten & (see > .02)]]] = True; see[ten & acik[yer[T]].any(1)] += .021  # ten parçaları birbirinin payını sürdürür (boyun -> göğüs)
    for i, p in enumerate(solid):
        z = I == i; lim, pay = ESIK.get(p.grup, (esik, halka)); m = see[z] > lim; ykl = eks is not None and p.grup == 'ust' and p.uv is not None
        if ykl: m |= (np.linalg.norm(c[z] - eks[2, 0] + [0, .04, 0], axis=1) < .19)  # yaka altı ayıklanmaz
        m = m; k = p.key[p.T]; q = n[z]; e = np.sort(np.vstack([k[:, [0, 1]], k[:, [1, 2]], k[:, [2, 0]]]), 1); o = np.lexsort(e.T); same = (e[o[1:]] == e[o[:-1]]).all(1); f = np.tile(np.arange(len(k)), 3); a, b = f[o[1:][same]], f[o[:-1][same]]; ok = (q[a] * q[b]).sum(1) > (.25 if lim > .05 else -.2); a, b = a[ok], b[ok]
        for _ in range(pay): g2 = m.copy(); g2[a[m[b]]] = True; g2[b[m[a]]] = True; m = g2  # keskin kıvrımın (paça içi) ötesine geçmez
        out[id(p)] = m; p.gor = see[z]
    return out


def azalt(V, N, T, hedef, nw=.012, lock=None, esik=1e9, ek=None, ekw=.02):
    """Üçgen sayısına göre sadeleştirme. nw: normal sapmasının, ekw: ek köşe değerlerindeki (n, k) sapmanın metre karşılığı."""
    if len(T) <= hedef: return T
    A = N if ek is None else np.hstack([N, ek]); k = A.shape[1]; vf = np.ascontiguousarray(np.round(V, 8) + 0.0, np.float32); nf = np.ascontiguousarray(A, np.float32); idx = np.ascontiguousarray(T, np.uint32).reshape(-1); out = np.zeros_like(idx); ext = float((vf.max(0) - vf.min(0)).max()); w = (np.array([nw] * 3 + [ekw] * (k - 3)) / max(ext, 1e-6)).astype(np.float32); P = lambda a, t: a.ctypes.data_as(t)
    lk = None if lock is None else np.ascontiguousarray(lock, np.uint8)
    for op in (8, 0):  # 8: Prune. Hedefe inemeyen küçük parçayı büsbütün silebilir; o zaman onsuz
        c = _simp(P(out, _u), P(idx, _u), len(idx), P(vf, _f), len(vf), 12, P(nf, _f), 4 * k, P(w, _f), k, None if lk is None else lk.ctypes.data_as(ctypes.c_void_p), int(hedef) * 3, esik, op, None)
        if c > hedef * 1.5: break
    return out[:c].reshape(-1, 3).astype(np.int64)


def uclar(V, T, tol=.005, gor=None, gizli=None):
    """Açık kenarın biçimini taşıyan köşeler (Douglas-Peucker): kilitlenir ki etek ucu, yaka ve kol ağzı sadeleşince tırtıklanmasın. Dışarıdan az görünen (gor: yüz başına) ve başka katın altında biten (gizli: köşe başına) kenar kilitlenmez. Tende her açık kenar kilitlidir: giysinin altına doğru sürsün."""
    e = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); k = set(map(tuple, e)); son = {a: b for a, b in map(tuple, e) if (b, a) not in k}; L = np.zeros(len(V), np.uint8)
    while son:
        a, b = son.popitem(); z = [a, b]
        while b in son: b = son.pop(b); z.append(b)
        q = V[z]; tut = {0, len(z) - 1}; y = [(0, len(z) - 1)] if z[0] != z[-1] else [(0, m := int(np.linalg.norm(q - q[0], axis=1).argmax())), (m, len(z) - 1)]; tut |= {i for p in y for i in p}
        while y:
            i, j = y.pop()
            if j - i < 2: continue
            d = q[j] - q[i]; r = q[i + 1:j] - q[i]; h = np.linalg.norm(r - np.clip(r @ d / max(d @ d, 1e-12), 0, 1)[:, None] * d, axis=1); m = int(h.argmax())
            if h[m] > tol: tut.add(i + 1 + m); y += [(i, i + 1 + m), (i + 1 + m, j)]
        L[np.array(z)[sorted(tut)]] = 1
    if gor is not None: g = np.zeros(len(V)); np.maximum.at(g, T.ravel(), np.repeat(gor, 3)); L[g < .3] = 0
    if gizli is not None: L[gizli] = 0
    return L
def _tara(p, h, g):
    """Parça yüzeyinden h aralıklı örnekler -> yüz, ağırlık merkezli yer."""
    A = np.linalg.norm(np.cross(p.V[p.T[:, 1]] - p.V[p.T[:, 0]], p.V[p.T[:, 2]] - p.V[p.T[:, 0]]), axis=1) / 2; n = int(A.sum() / (h * h) * 2.2) + 200; f = g.choice(len(A), n, p=A / A.sum()); u, v = g.random((2, n)); q = u + v > 1; u[q], v[q] = 1 - u[q], 1 - v[q]; return f, np.stack([1 - u - v, u, v], 1)
def kabuk(parts, h, renkler, kapa=.024, rays=24, reach=.13, seed=3):
    """Uzak kademelerin kaynağı: kişiyi saran kapalı kabuk, rengi ve gölgesi köşesinde. Yaka, kol ağzı, etek altı kapatılır; kollar gövdeden ayrı kabuktur (salınınca zar oluşmaz).
    renkler: yuva -> çarpan renk. -> {V, N, T, W, C (sRGB), slot, parlak, kol}"""
    from scipy.ndimage import distance_transform_edt as edt, gaussian_filter, label
    from skimage.measure import marching_cubes
    g = np.random.default_rng(seed); P, W, S, G, C, NN, M, R = [], [], [], [], [], [], [], []
    for p in parts:
        if p.yalniz == 'yakin': continue
        f, b = _tara(p, h * .5, g); q = p.T[f]; a = (p.V[q] * b[..., None]).sum(1); c, al, nn = p.renk(f, b); ok = al > .45
        P.append(a[ok]); W.append((p.W[q] * b[..., None]).sum(1)[ok]); S.append(np.full(ok.sum(), p.slot)); G.append(np.full(ok.sum(), p.parlak)); C.append((np.clip(c, 0, 1) * renkler.get(p.slot, 1.))[ok]); NN.append(nn[ok]); M.append(np.full(ok.sum(), p.yalniz != 'pis' and not p.alfa)); R.append(np.full(ok.sum(), p.yalniz != 'ag'))
    P, W, S, G, C, NN, M, R = [np.concatenate(x) for x in (P, W, S, G, C, NN, M, R)]; u5 = UZUV[W.argmax(1)]; kl = np.where(u5 == 1, 1, np.where(u5 == 2, 2, 0)); pad = int(np.ceil(kapa / h)) + 3; lo = P[M].min(0) - pad * h; n = np.ceil((P[M].max(0) - lo) / h).astype(int) + pad + 1; r = kapa / h; B = np.zeros((3, *n), bool)
    def disi(X): l, _ = label(~X); return l == l.flat[0]
    for q in range(5):  # kapama uzuv uzuv: bacak arası dolmaz
        z = M & (u5 == q)
        if z.sum() < 20: continue
        O = np.zeros(n, bool); O[tuple(np.round((P[z] - lo) / h).astype(int).T)] = True; D = edt(~O) <= r; B[1 if q == 1 else 2 if q == 2 else 0] |= O | (edt(~disi(D)) > r)
    F = B.any(0)
    for X in (*B, F):
        for y in range(n[1]): X[:, y] |= ~disi(X[:, y])  # etek, kova gibi altı üstü açık borular
    F = ~disi(F); alt = np.arange(n[1]) * h + lo[1] < P[M & (kl > 0)][:, 1].max(initial=-9.) - .2; c = np.stack(np.where(F), 1); ts = cKDTree(P[M]); lab = np.full(n, -1); lab[F] = kl[M][ts.query(lo + c * h)[1]]; out = []; k0 = 0
    for q in range(3):
        A = lab == q
        if A.sum() < 30: continue
        if q: A |= F & (edt(~A) <= 2.5)  # kol omuzun içine biraz girer
        A = np.where(alt[:, None], B[q], A)  # koltuk altından aşağıda her parça kendi hacmidir: el kalçayı oymaz, uyluk ele katılmaz
        D = gaussian_filter(np.where(A, .5 - edt(A), edt(~A) - .5), .8); v, t, _, _ = marching_cubes(D.astype(np.float32), .45); v = v * h + lo; t = t.astype(np.int64); vol = np.einsum('ij,ij->', v[t[:, 0]] - v.mean(0), np.cross(v[t[:, 1]] - v.mean(0), v[t[:, 2]] - v.mean(0)))
        if vol < 0: t = t[:, ::-1]
        N = normals(v, t); z = np.where(M & (kl == q))[0]; d, i = cKDTree(P[z]).query(v, k=6); e = P[z][i] - v[:, None]; a = (e * N[:, None]).sum(2); yan = np.sqrt(np.maximum((e ** 2).sum(2) - a ** 2, 0)); a = np.where(yan < 1.3 * h, a, -9.).max(1); a = np.where(a < -2.2 * h, -.8 * h, np.clip(a, -1.6 * h, .4 * h)); v = v + N * a[:, None]; e = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); dg = np.bincount(e.ravel(), minlength=len(v))[:, None]  # yüzeye oturt, hafif düzelt
        for _ in range(2): x = np.zeros_like(v); np.add.at(x, e[:, 0], v[e[:, 1]]); np.add.at(x, e[:, 1], v[e[:, 0]]); v = v * .5 + x / dg * .5
        N = normals(v, t); w = 1 / (d + .002); w = (W[z][i] * w[..., None]).sum(1) / w.sum(1, keepdims=True); z = np.where(R & (kl == q))[0]; d, i = cKDTree(P[z]).query(v, k=20); e = P[z][i] - v[:, None]; a = (e * N[:, None]).sum(2) - 3 * np.maximum(d - d[:, :1] - 1.2 * h, 0) + .35 * h * (NN[z][i] * N[:, None]).sum(2); i = np.take_along_axis(i, np.argsort(-a, 1)[:, :4], 1)  # en dıştaki örneklerin rengi
        out.append({'V': v, 'N': N, 'T': t + k0, 'W': w, 'C': (C[z][i] ** 2.2).mean(1), 'slot': S[z][i[:, 0]], 'parlak': G[z][i[:, 0]], 'kol': np.full(len(v), q)}); k0 += len(v)
    K_ = {k: np.concatenate([o[k] for o in out]) for k in out[0]}; V, N, T = K_['V'], K_['N'], K_['T']; occ = isik(V, T); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); uz = UZUV[K_['W'].argmax(1)]; acc = np.zeros(len(V)); o = V + N * h * .4
    for _ in range(rays): d = unit(N + unit(g.normal(size=N.shape)) * .985); f = occ.intersects_first(o, d); z = f >= 0; q = f[z]; den = (d[z] * fn[q]).sum(1); x = ((V[T[q, 0]] - o[z]) * fn[q]).sum(1) / np.where(np.abs(den) < 1e-18, 1e-18, den); acc[z] += np.clip(1 - x / reach, 0, 1) * ETKI[uz[z], uz[T[q, 0]]]
    K_['C'] = np.clip(K_['C'] * (.42 + .58 * (1 - acc / rays) ** 1.15)[:, None], 0, 1) ** (1 / 2.2); return K_
def uzak(K_, hedef, boyun, bas=1.7, nw=.02):
    """Kabuğu hedef üçgene indirir -> sade'nin biçiminde ağ listesi (yuva başına bir ağ, grup 'tum'). Baş, bas katı önem taşır."""
    V, T = K_['V'], K_['T']; k = np.clip((V[:, 1] - boyun[1]) / .05 + .5, 0, 1)[:, None]; t = azalt(boyun + (V - boyun) * (1 + (bas - 1) * k), K_['N'], T, hedef, nw); c = V[t]; q = K_['kol'][t[:, 0]]; oy = np.zeros((len(t), 5)); par = np.zeros(len(t))
    for a in range(3):
        m, z = np.where(q == a)[0], np.where(K_['kol'] == a)[0]
        if not len(m): continue
        tr = cKDTree(V[z])
        for b in ((1 / 3, 1 / 3, 1 / 3), (.62, .19, .19), (.19, .62, .19), (.19, .19, .62)): i = z[tr.query((c[m] * np.array(b)[:, None]).sum(1))[1]]; oy[m, K_['slot'][i]] += 1; par[m] += K_['parlak'][i] / 4
    s = oy.argmax(1); L = []
    for a in range(5):
        m = s == a
        if not m.any(): continue
        u, inv = np.unique(t[m], return_inverse=True); c = np.zeros((len(u), 3))
        for k in range(3):  # köşe, çevresindeki aynı yuvadan kabuk köşelerinin ortalamasını taşır (doğrusal): gömlekle pantolonun sınırı keskin kalır
            z, j = np.where((K_['kol'] == k) & (K_['slot'] == a))[0], np.where(K_['kol'][u] == k)[0]; z = z if len(z) > 30 else np.where(K_['kol'] == k)[0]
            if not len(j): continue
            X = K_['C'][z] ** 2.2; i = cKDTree(V[u[j]]).query(V[z])[1]; n = np.bincount(i, minlength=len(j)); c[j] = np.stack([np.bincount(i, X[:, e], len(j)) for e in range(3)], 1) / np.maximum(n, 1)[:, None]; b = np.where(n < 3)[0]
            if len(b): c[j[b]] = X[cKDTree(V[z]).query(V[u[j[b]]], k=6)[1]].mean(1)
        L.append({'grup': 'tum', 'kumas': False, 'V': V[u], 'N': K_['N'][u], 'T': inv.reshape(-1, 3), 'W': K_['W'][u], 'slot': a, 'parlak': float(np.median(par[m])), 'renk': c ** (1 / 2.2)})
    return L
def yakindan(L, img, dolu, boyun):
    """Orta kademe dokusunu yakın kademenin yamalarından alır: atlasta yer tutmaz, yüzü, deseni ve dikişi yakındakiyle birdir, kademe değişince göze çarpmaz. Her üçgen, altındaki yüzeyin en çok gördüğü yamaya bağlanır; yamanın dışına düşen köşe onun kenarına çekilir.
    Göz ve ağız yüz yamasında deliktir: oraya göz küresinin ve ağız içinin önden görünüşü yazılır."""
    ikikat = lambda u: np.abs((u[:, 1, 0] - u[:, 0, 0]) * (u[:, 2, 1] - u[:, 0, 1]) - (u[:, 2, 0] - u[:, 0, 0]) * (u[:, 1, 1] - u[:, 0, 1])); h, w = dolu.shape; Y = [m for m in L if m['kad'] == 0]; g = np.random.default_rng(5); O, k0 = [], 0
    for m in Y:
        t = m['uvT']; no = connected_components(coo_matrix((np.ones(3 * len(t)), (t.ravel(), t[:, [1, 2, 0]].ravel())), shape=(len(m['uv']),) * 2), directed=False)[1][t[:, 0]]; q = m['V'][m['T']]; al = np.linalg.norm(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]), axis=1) / 2; u = m['uv'][t]; ua = ikikat(u); al = al * (ua > 1e-9)
        if al.sum() < 1e-9: continue
        n = int(np.clip(al.sum() / (.0022 ** 2), 400, 60000)); i = g.choice(len(t), n, p=al / al.sum()); b = g.dirichlet([1, 1, 1], n)[..., None]; O.append((np.full(n, m['slot']), (q[i] * b).sum(1), (m['N'][m['T'][i]] * b).sum(1), (u[i] * b).sum(1), no[i] + k0, np.full(n, {'bas': 1, 'goz': 2, 'agiz': 3, 'dis': 4}.get(m['grup'], 0)))); k0 += no.max() + 1
    S, X, N, U, C, G = [np.concatenate(x) for x in zip(*O)]; px = lambda u: (np.clip(((1 - u[:, 1]) * h).astype(int), 0, h - 1), np.clip((u[:, 0] * w).astype(int), 0, w - 1))
    for kume in ([2], [3, 4]):  # yüz yamasındaki delikler: çevresindeki yüzden konumu kestirilir, önden bakınca orada görünen renk yazılır
        q = np.isin(G, kume)
        for yan in ((1, -1) if kume == [2] else (0,)):
            z = q & ((X[:, 0] * yan > 0) if yan else True)
            if not z.any(): continue
            c = X[z].mean(0); f = (G == 1) & (N[:, 2] > .2) & (np.linalg.norm((X - c)[:, :2], axis=1) < (.026 if yan else .042)); 
            if f.sum() < 60: continue
            no = np.bincount(C[f]).argmax(); f &= C == no; a = np.column_stack([U[f][:, 0] * w, (1 - U[f][:, 1]) * h]); o = a.mean(0); mal = lambda e: np.column_stack([np.ones(len(e)), e, e[:, 0] ** 2, e[:, 0] * e[:, 1], e[:, 1] ** 2]); kat = np.linalg.lstsq(mal((a - o) / 40), X[f][:, :2], rcond=None)[0]; lo, hi = np.floor(a.min(0)).astype(int), np.ceil(a.max(0)).astype(int); yy, xx = np.mgrid[max(lo[1], 0):min(hi[1], h), max(lo[0], 0):min(hi[0], w)]; yy, xx = yy.ravel(), xx.ravel(); e = np.column_stack([xx, yy]) + .5; bos = ~dolu[yy, xx] & (cKDTree(a).query(e)[0] < (22 if yan else 34)); e, yy, xx = e[bos], yy[bos], xx[bos]
            if not len(e): continue
            r, i = cKDTree(X[z][:, :2]).query(mal((e - o) / 40) @ kat, k=8); on = np.where(r < r[:, :1] + .0012, X[z][i][:, :, 2], -9).argmax(1); r, i = r[np.arange(len(r)), on], i[np.arange(len(r)), on]; ic = r < .0035; img[yy[ic], xx[ic]] = img[px(U[z][i[ic]])]; dolu[yy[ic], xx[ic]] = True
    for m in L:
        if m['kad'] != 1 or 'renk' not in m: continue
        z = (S == m['slot']) & ((G == 0) | (G == 1)); z = z if z.sum() > 200 else (G < 2); Xs, Us, Cs = X[z], U[z], C[z]; ag = cKDTree(np.hstack([Xs, N[z] * .045])); T = m['T']; p, n = m['V'][T], m['N'][T]; b = np.array([[1, 1, 1], [3, 1, 1], [1, 3, 1], [1, 1, 3], [6, 1, 1], [1, 6, 1], [1, 1, 6]], float); b /= b.sum(1, keepdims=True); q = np.einsum('kj,tjc->tkc', b, p); nn = np.einsum('kj,tjc->tkc', b, n)
        oy = Cs[ag.query(np.concatenate([q, nn * .045], 2).reshape(-1, 6))[1]].reshape(len(T), -1); yama = np.array([np.bincount(o).argmax() for o in oy]); uv = np.zeros((len(T), 3, 2))
        for c in np.unique(yama): i = np.where(yama == c)[0]; j = np.where(Cs == c)[0]; uv[i] = Us[j][cKDTree(Xs[j]).query(p[i].reshape(-1, 3))[1]].reshape(-1, 3, 2)
        dar = ikikat(uv) * w * h < 1.; uv[dar] = uv[dar].mean(1, keepdims=True)
        anahtar = np.column_stack([T.reshape(-1), np.repeat(yama, 3), np.round(uv.reshape(-1, 2) * w * 2).astype(int)]); _, ilk, ters = np.unique(anahtar, axis=0, return_index=True, return_inverse=True); m.update(src=T.reshape(-1)[ilk], uv=uv.reshape(-1, 2)[ilk], uvT=ters.reshape(-1, 3), koyu=np.ones(len(ilk))); del m['renk']
def tekil(T):
    """Sadeleşince yakanın iki katı üst üste biner: aynı üç köşedeki ikizlerden biri kalır (oyunda kumaş çift yüz çizilir). İkizler açılımda yer bulamaz, kapkara görünürdü."""
    return T[np.sort(np.unique(np.sort(T, 1), axis=0, return_index=True)[1])]


def sade(parts, butce, nw=None, halka=3, eks=None, piv=None, dolgu=()):
    """-> [{grup, V, N, T, W, slot, parlak}] grup başına tek ağ. butce: grup -> üçgen."""
    see = gorunur(parts, halka=halka, eks=eks, piv=piv, dolgu=dolgu); L = []; order = []
    for p in parts:
        if p.yalniz != 'pis' and p.grup not in order and butce.get(p.grup): order.append(p.grup)
    seen = {}
    for i, p in enumerate(parts):
        if p.yalniz != 'pis' and p.grup in ('bas', 'el', 'kol'):
            for q in np.unique(np.round(p.V[np.unique(p.T)] * 1e5).astype(np.int64), axis=0): seen.setdefault(tuple(q), set()).add(i)
    ortak = {k for k, v in seen.items() if len(v) > 1}
    for g in order:
        Q = [p for p in parts if p.grup == g and p.yalniz != 'pis']; area = []
        for p in Q: m = see.get(id(p), np.ones(len(p.T), bool)); t = p.T[m]; area.append(np.linalg.norm(np.cross(p.V[t[:, 1]] - p.V[t[:, 0]], p.V[t[:, 2]] - p.V[t[:, 0]]), axis=1).sum())
        for p, a in zip(Q, area):
            m = see.get(id(p), np.ones(len(p.T), bool)); first = np.unique(p.key, return_index=True)[1]; t = p.key[p.T[m]]; dz = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); t = t[dz]; gr = p.gor[m][dz] if getattr(p, 'gor', None) is not None else None
            if not len(t): continue
            V, N, W = p.V[first], p.N[first], p.W[first]; ks = p.uv is not None and g in KUMAS; N = np.where((np.abs(q := normals(V, t)).sum(1) > 0)[:, None], q, N) if ks else N; b = butce[g]; b = b * a / max(sum(area), 1e-12) if not isinstance(b, dict) else b[p.slot]; lk = np.maximum(np.array([tuple(q) in ortak for q in np.round(V * 1e5).astype(np.int64)], np.uint8), 0 if p.gom is None else uclar(V, t, .009)) if g in ('bas', 'el', 'kol') else np.maximum(uclar(V, t, gor=gr, gizli=None if p.gom is None else p.gom[first] > .3), uclar(V, t, .012)) if ks else uclar(V, t, .007, gor=gr) if g == 'ayak' else None; t = azalt(p.egri(V) if p.egri else V, N, t, max(8, round(b)), (nw or {}).get(g, .012), lk, ek=W[:, 3:] if g == 'kol' else None, ekw=.03); fn = normals(V[t].reshape(-1, 3), np.arange(t.size).reshape(-1, 3))[::3]; ters = ((N[t] * fn[:, None]).sum(2) < -.2).all(1) & (g not in ('bas', 'el', 'kol')); t[ters] = t[ters][:, ::-1]; t = tekil(t); G = normals(V, t); N = np.where((g in ('bas', 'el', 'kol')) & ((N * G).sum(1) < .3)[:, None] & (np.abs(G).sum(1) > 0)[:, None], G, N); u, inv = np.unique(t, return_inverse=True)  # çıplak kol ve bacakta kemik ağırlığı da korunur: dirsek ve diz bükülünce sivrilmez; sadeleşirken ters dönen üçgen kumaşta delik görünürdü, çevrilir; tende çevrilmez: göz kapağının içi göz küresinin rengini alırdı
            ic = N.copy()
            if ks: k = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); v = set(map(tuple, k)); k = np.unique([e for e in map(tuple, k) if (e[1], e[0]) not in v] or np.zeros((0, 2), int)); N[k] = normals(V, t)[k]  # ucu içe dönen kumaşta kenarın normali aşağı bakar, koca üçgeni karartırdı
            L.append({'grup': g, 'kumas': p.uv is not None and g in KUMAS, 'V': V[u], 'N': N[u], 'T': inv.reshape(-1, 3), 'W': W[u], 'slot': p.slot, 'parlak': p.parlak, 'egri': p.egri, 'gom': None if p.gom is None else p.gom[first][u], 'ic': ic[u]})
    return L


def ac(kisiler, olcek, en=2048, texel=190.):
    """Bütün kişilerin sade ağlarını tek atlasa açar (parçalar: acilim.py, yerleşim: dizgi.py). olcek: grup -> doku yoğunluğu katı. Sığmazsa yoğunluk düşer. -> (genişlik, yükseklik, doluluk, yoğunluk); her ağa 'uv', 'src', 'uvT' eklenir. Rengi köşesinde olan (uzak kademe) atlasta yer tutmaz."""
    from .acilim import ac as parcala; from .dizgi import diz
    L, P, E = [], [], []
    for m in [m for k in kisiler for m in k]:
        if 'renk' in m: m.update(src=np.arange(len(m['V'])), uvT=m['T'], uv=np.zeros((len(m['V']), 2))); continue
        V = (m['egri'](m['V']) if m.get('egri') else m['V']) * olcek.get(m['grup'], 1.) * m.get('kat', 1.); s, uv, t, f, _ = parcala(V, m['T'], m['N'], m['grup']); no = connected_components(coo_matrix((np.ones(3 * len(t)), (t.ravel(), t[:, [1, 2, 0]].ravel())), shape=(len(s), len(s))), directed=False)[1]; L.append((m, s, f, t, no, len(P)))
        for c in range(no.max() + 1): j = np.where(no == c)[0]; q = np.searchsorted(j, t[no[t[:, 0]] == c]); P.append(uv[j]); E.append(np.unique(np.sort(np.vstack([q[:, [0, 1]], q[:, [1, 2]], q[:, [2, 0]]]), 1), axis=0))
    Y, texel = diz(P, E, en, texel); dolu = 0.
    for m, s, f, t, no, k0 in L:
        uv = np.zeros((len(s), 2))
        for c in range(no.max() + 1): uv[no == c] = Y[k0 + c]
        a, b = uv[t[:, 1]] - uv[t[:, 0]], uv[t[:, 2]] - uv[t[:, 0]]; dolu += np.abs(a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]).sum() / 2; uv = uv / en; T = np.zeros_like(m['T']); T[f] = t
        k = np.ones(len(T), bool); k[f] = False; k = np.where(k)[0]  # kırıntı üçgenler: her biri en yakın yerleşmiş köşenin rengini alır
        if len(k): q = np.unique(t); n = q[cKDTree(m['V'][s[q]]).query(m['V'][m['T'][k]].mean(1))[1]]; T[k] = len(s) + np.arange(3 * len(k)).reshape(-1, 3); s = np.concatenate([s, m['T'][k].reshape(-1)]); uv = np.vstack([uv, np.repeat(uv[n], 3, 0)])
        u, j = np.unique(T, return_inverse=True); m['src'], m['uv'], m['uvT'] = s[u], uv[u], j.reshape(-1, 3)
    return en, en, dolu / en ** 2, texel


def onde(V, T, q, uzak=.012):
    """q (n, 3, 3) üçgenlerinden kumaşın önüne yatanlar: hemen arkasında (uzak, m) aynı kumaşın dış yüzü var, o yüzün önü açık. Böyle dudak kumaşın üstünde koyu yama gibi durur."""
    I, fn = isik(V, T), unit(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])); n = unit(np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])); m = np.zeros(len(q), bool)
    def ilk(p, d): i = I.intersects_first(p + d * 3e-4, d); f = fn[np.maximum(i, 0)]; c = (d * f).sum(1); return np.where(i < 0, 9, ((V[T[np.maximum(i, 0), 0]] - p) * f).sum(1) / np.where(np.abs(c) < 1e-9, 1e-9, c)), c, f
    for b in ((1 / 3, 1 / 3, 1 / 3), (.7, .15, .15), (.15, .7, .15), (.15, .15, .7)):
        p = (q * np.array(b)[:, None]).sum(1)
        for s in (n, -n): u, c, f = ilk(p, -s); m |= (u < uzak) & (c < -.35) & (ilk(p, f)[0] > .03)
    return m


def dudak(m, kalin=.011):
    """Kumaşın açık kenarına içe dönen dudak ekler (pişirmeden sonra): rengi kenarınkidir, koyulaşır; içi boş görünmez. Üst katın altında biten (gömülü) kenara gerek yoktur."""
    T, U = m['T'], m['uvT']; assert (m['src'][U] == T).all(); e = np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]); f = np.vstack([U[:, [0, 1]], U[:, [1, 2]], U[:, [2, 0]]]); k = set(map(tuple, e)); o = np.array([(b, a) not in k for a, b in e]); o &= m.get('gom') is None or ~(m['gom'][e] > .3).all(1); e, f = e[o], f[o]; m['koyu'] = np.ones(len(m['src']))
    if not len(e): return m
    V, N, S = m['V'], m['N'], m['src']; g = np.zeros((len(V), 3)); a, b = V[e[:, 0]], V[e[:, 1]]; fn = np.cross(a - b, b - N[e[:, 1]] * kalin - b)
    for i in (0, 1): np.add.at(g, e[:, i], fn)
    j = np.tile(np.arange(len(T)), 3)[o]; fn = np.cross(V[T[j, 1]] - V[T[j, 0]], V[T[j, 2]] - V[T[j, 0]]); G = np.zeros((len(V), 3))
    for i in (0, 1): np.add.at(G, e[:, i], fn)
    tek = np.linalg.norm(G, axis=1) > .8 * np.bincount(e.ravel(), np.repeat(np.linalg.norm(fn, axis=1), 2), len(V)); G = unit(G); tek &= (m['ic'] * G).sum(1) < .3; b = e[tek[e].all(1)]; no = connected_components(coo_matrix((np.ones(len(b)), (b[:, 0], b[:, 1])), shape=(len(V),) * 2), directed=False)[1]
    tek &= np.bincount(no[b[:, 0]], np.linalg.norm(V[b[:, 0]] - V[b[:, 1]], axis=1), len(V))[no] > .05; ic = np.where(tek[:, None], G, m['ic']); y = e[(ic[e[:, 0]] * ic[e[:, 1]]).sum(1) > .3]  # ceketin kalın yaka ucunda ayrıntılı normal boydan boya yana bakar, dudak öne çıkardı: orada komşu yüzlerin ortak normali
    for _ in range(5): t = ic.copy(); np.add.at(t, y[:, 0], ic[y[:, 1]]); np.add.at(t, y[:, 1], ic[y[:, 0]]); ic = unit(t)  # dudağın yönü ayrıntılı ağın normalidir, kenar boyunca yumuşar: tırtıklı yaka ağzı saçaklanmasın. Yakanın dış ve iç katı birbirine karışmaz
    g = unit(g); u, inv = np.unique(f, return_inverse=True); inv = inv.reshape(-1, 2); c = S[u]; nv, q, n = len(V), len(S), len(u); b = V[c] - ic[c] * 5e-4; i = isik(V, T).intersects_first(b, -ic[c]); t = T[np.maximum(i, 0)]; fn = np.cross(V[t[:, 1]] - V[t[:, 0]], V[t[:, 2]] - V[t[:, 0]]); k = (ic[c] * fn).sum(1); uz = np.where((i < 0) | (t == c[:, None]).any(1) | (np.abs(k) < 1e-12), 9, ((b - V[t[:, 0]]) * fn).sum(1) / np.where(np.abs(k) < 1e-12, 1, k)); boy = np.clip(uz - .0015, 5e-4, kalin)[:, None]  # iki katlı kumaşta dudak öbür katı delip öne çıkmaz
    A, B = inv[:, 0], inv[:, 1]; L = np.vstack([np.stack([B, A, A + n], 1), np.stack([B, A + n, B + n], 1)]); X = np.vstack([V[c], V[c] - ic[c] * boy]); k, L = np.unique(L[~onde(V, T, X[L])], return_inverse=True); L = L.reshape(-1, 3); r = k % n  # k: kullanılan dudak köşeleri
    m['V'] = np.vstack([V, X[k]]); m['N'] = np.vstack([N, g[c[r]]]); m['W'] = np.vstack([m['W'], m['W'][c[r]]]); m['koyu'] = np.concatenate([m['koyu'], np.where(k < n, .8, .4)]); m['src'] = np.concatenate([S, nv + np.arange(len(k))]); m['uv'] = np.vstack([m['uv'], m['uv'][u[r]]]); m['uvT'] = np.vstack([U, L + q]); m['T'] = np.vstack([T, L + nv]); return m


def _raster(uv, T, w, h, y0=0, ss=1):
    """uv (0..1, sol alt) üçgenlerini piksele yazar -> piksel sırası, yüz, ağırlıklar."""
    P = uv * [w * ss, h * ss]; px, fi, ba = [], [], []
    A, B, C = P[T[:, 0]], P[T[:, 1]], P[T[:, 2]]; lo = np.floor(np.minimum(np.minimum(A, B), C) - .5).astype(int); hi = np.ceil(np.maximum(np.maximum(A, B), C) + .5).astype(int); W, H = w * ss, h * ss
    for i in range(len(T)):
        x0, y0_, x1, y1 = max(lo[i, 0], 0), max(lo[i, 1], 0), min(hi[i, 0], W - 1), min(hi[i, 1], H - 1); X, Y = np.meshgrid(np.arange(x0, x1 + 1), np.arange(y0_, y1 + 1)); q = np.stack([X.ravel() + .5, Y.ravel() + .5], 1); d = (B[i, 0] - A[i, 0]) * (C[i, 1] - A[i, 1]) - (C[i, 0] - A[i, 0]) * (B[i, 1] - A[i, 1])
        if abs(d) < 1e-9: continue
        b1 = ((q[:, 0] - A[i, 0]) * (C[i, 1] - A[i, 1]) - (C[i, 0] - A[i, 0]) * (q[:, 1] - A[i, 1])) / d; b2 = ((B[i, 0] - A[i, 0]) * (q[:, 1] - A[i, 1]) - (q[:, 0] - A[i, 0]) * (B[i, 1] - A[i, 1])) / d; b0 = 1 - b1 - b2; e = -.75 / np.sqrt(abs(d)); m = (b0 >= e) & (b1 >= e) & (b2 >= e)
        if m.any(): px.append((H - 1 - Y.ravel()[m]) * W + X.ravel()[m]); fi.append(np.full(m.sum(), i)); b = np.clip(np.stack([b0, b1, b2], 1)[m], 0, 1); ba.append(b / b.sum(1, keepdims=True))
    return np.concatenate(px), np.concatenate(fi), np.vstack(ba)


TEN_US = np.array([.78, 1.08, 1.18])  # tende gölge ılıktır (kırmızı ışık derinin içinden geçer): gölgenin kanal başına üssü
UZUV = np.array([0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 3, 4])  # kemik -> gövde, sol kol, sağ kol, sol bacak, sağ bacak
ETKI = np.array([[1, .3, .3, .8, .8], [.35, 1, .2, .15, .15], [.35, .2, 1, .15, .15], [.8, .1, .1, 1, .45], [.8, .1, .1, .45, 1]])  # [gölgelenen, gölgeleyen]


def pisir(parts, aglar, w, h, img, dolu, derin=None, rays=48, reach=.13, ss=1, ao_alt=.42, kivrim=.75, seed=5):
    """parts -> img (h, w, 3) sRGB; dolu: yazılan pikseller. Işın sade yüzeyin dışından içeri gönderilir; saydam katmanlar üst üste birleşir."""
    solid = [p for p in parts if not p.alfa and p.yalniz not in ('pis', 'ust')]; SV, ST, _ = _birlesik(solid); occ = isik(SV, ST); g = np.random.default_rng(seed); uz = lambda W: UZUV[W.argmax(1)]; su = np.concatenate([uz(p.W)[p.T[:, 0]] for p in solid])
    for grup in dict.fromkeys(m['grup'] for m in aglar):
        Q = [p for p in parts if (p.grup == grup or grup == 'tum') and p.yalniz != 'ag']
        if not Q: continue
        V, T, I = _birlesik(Q); X = isik(V, T); sa = np.array([p.alfa for p in Q]); first = np.cumsum([0] + [len(p.T) for p in Q]); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]])
        # Işının ıskaladığı yer için en yakın yüzey noktası
        ar = np.linalg.norm(fn, axis=1); r0 = np.random.default_rng(1); pick = r0.choice(len(T), 60000, p=ar / ar.sum()); u, v = r0.random((2, 60000)); q = u + v > 1; u[q], v[q] = 1 - u[q], 1 - v[q]; sb = np.stack([1 - u - v, u, v], 1); sp = (V[T[pick]] * sb[..., None]).sum(1); tree = cKDTree(sp); dd = (derin or {}).get(grup, .028 if grup == 'tum' else .014)
        for m in [a for a in aglar if a['grup'] == grup]:
            px, fi, b = _raster(m['uv'], m['uvT'], w, h, ss=ss); t = m['uvT'][fi]; s = m['src']; G = lambda A: (A[s[t]] * b[..., None]).sum(1); P, N = G(m['V']), unit(G(m['N'])); n = len(P); col = np.zeros((n, 3)); left = np.ones(n); o = P + N * dd; far = np.full(n, 2.2 * dd); act = np.arange(n); hp, hn, ha = P.copy(), N.copy(), np.ones(n); got = np.zeros(n, bool)
            for _ in range(9):
                if not len(act): break
                f = X.intersects_first(o[act], -N[act]); hit = f >= 0; q = f[hit]; a = act[hit]; A0 = V[T[q, 0]]; den = -(fn[q] * N[a]).sum(1); dist = ((A0 - o[a]) * fn[q]).sum(1) / np.where(np.abs(den) < 1e-15, 1e-15, den); ok = (dist <= far[a]) & (dist >= -1e-6); q, a, dist = q[ok], a[ok], dist[ok]
                if not len(a): break
                x = o[a] - N[a] * dist[:, None]; e1, e2 = V[T[q, 1]] - V[T[q, 0]], V[T[q, 2]] - V[T[q, 0]]; d2 = (fn[q] ** 2).sum(1); wv = x - V[T[q, 0]]; bb = (np.cross(wv, e2) * fn[q]).sum(1) / d2; bc = (np.cross(e1, wv) * fn[q]).sum(1) / d2; bar = np.clip(np.stack([1 - bb - bc, bb, bc], 1), 0, 1); al = np.ones(len(a)); c = np.zeros((len(a), 3)); nn = np.zeros((len(a), 3)); aw = np.ones(len(a))
                for i, p in enumerate(Q):
                    k = I[q] == i
                    if k.any(): c[k], al[k], nn[k] = p.renk(q[k] - first[i], bar[k]); aw[k] = p.ao
                al = np.where(al > .96, 1, al); al[(den[ok] >= 0) & ~sa[I[q]]] = 0; col[a] += c * (left[a] * al)[:, None]; k = (al > .5) & ~got[a]; got[a[k]] = True; hp[a[k]], hn[a[k]], ha[a[k]] = x[k], nn[k], aw[k]; left[a] *= 1 - al; o[a] = x - N[a] * 2e-5; far[a] -= dist + 2e-5; act = a[left[a] > .02]
            k = np.where(left > .02)[0]
            if len(k):
                dk, near = tree.query(P[k], k=12); sn = unit(fn[pick]); ay = (sn[near] * N[k][:, None]).sum(2); near = near[np.arange(len(k)), np.argmin(dk + np.where(ay > .2, 0, .05), 1)]; c = np.zeros((len(k), 3)); al = np.ones(len(k)); nn = np.zeros((len(k), 3)); f = pick[near]
                for i, p in enumerate(Q):
                    z = I[f] == i
                    if z.any(): c[z], al[z], nn[z] = p.renk(f[z] - first[i], sb[near[z]])
                bad = al < .3
                if bad.any() and (~bad).any(): c[bad] = c[~bad][cKDTree(P[k][~bad]).query(P[k][bad])[1]]
                col[k] += c * left[k][:, None]; z = ~got[k]; hp[k[z]] = sp[near[z]]; hn[k[z]] = np.where((nn[z] * N[k[z]]).sum(1, keepdims=True) > 0, nn[z], N[k[z]])
            flip = (hn * N).sum(1) < 0; hn[flip] = N[flip]; acc = np.zeros(n); so = hp + unit(hn + N) * 2.5e-3; mu = uz(m['W'][s[t[:, 0]]]); SN = np.cross(SV[ST[:, 1]] - SV[ST[:, 0]], SV[ST[:, 2]] - SV[ST[:, 0]]); S0 = SV[ST[:, 0]]
            for _ in range(rays):
                d = unit(N + unit(g.normal(size=N.shape)) * .985); f = occ.intersects_first(so, d); z = f >= 0; q = f[z]; den = (d[z] * SN[q]).sum(1); r = ((S0[q] - so[z]) * SN[q]).sum(1) / np.where(np.abs(den) < 1e-18, 1e-18, den); acc[z] += np.clip(1 - r / reach, 0, 1) * ETKI[mu[z], su[q]]
            ao = 1 - acc / rays; ao = 1 - (1 - (ao_alt + (1 - ao_alt) * ao ** 1.15)) * ha; up = np.array([.12, .86, .5]); kv = 1 + kivrim * (1.7 if grup in KUMAS else 1) * (hn @ up - N @ up); us = TEN_US if grup in ('bas', 'el', 'kol') else 1.; out = np.clip(col, 0, 1) ** 2.2 * np.maximum(ao, 1e-4)[:, None] ** us * np.clip(kv, .5, 1.5)[:, None]
            img.reshape(-1, 3)[px] = np.clip(out, 0, 1) ** (1 / 2.2); dolu.reshape(-1)[px] = True


def yay(img, dolu):
    """Boş pikselleri en yakın dolu pikselin rengiyle doldurur (mip kenarında sızma olmasın)."""
    from scipy.ndimage import distance_transform_edt
    i = distance_transform_edt(~dolu, return_distances=False, return_indices=True); return img[i[0], i[1]]
