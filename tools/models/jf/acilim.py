"""Az adalı açılım: sade ağı yönüne göre birkaç iri parçaya böler (gövdenin önü ve arkası, kolun iki yarısı...), her parçayı ölçüsünü bozmadan düzler (LSCM, sonra ARAP). xatlas'ın kendi bölmesi bu ağlarda ada başına on üçgene iniyordu: atlasın üçte ikisi boşluk ve dikişti. Yerleştirmeyi yine xatlas yapar (pisir.ac)."""
import numpy as np
from scipy.sparse import coo_matrix, csr_matrix
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import factorized, spsolve
from .mesh import unit

YON = {'ust': [[0, 0, 1], [0, 0, -1]], 'alt': [[0, 0, 1], [0, 0, -1]], 'kol': [[0, 0, 1], [0, 0, -1]], 'el': [[1, 0, 0], [-1, 0, 0]], 'bas': [[0, .25, 1], [.55, 0, -.8], [-.55, 0, -.8]], 'sac': [[0, .5, 1], [.8, .2, -.5], [-.8, .2, -.5]], 'yelek': [[0, 0, 1], [0, 0, -1]], 'onluk': [[0, 0, 1], [0, 0, -1]]}  # grup -> parçaların baktığı yönler; öbürleri altı yön
ALTI = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]

def komsu(T):
    """Ortak kenarlı yüz çiftleri (kenarda ikiden çok yüz varsa o kenar açık sayılır)."""
    e = np.sort(np.vstack([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); f = np.tile(np.arange(len(T)), 3); o = np.lexsort(e.T); e, f = e[o], f[o]; u, i, n = np.unique(e, axis=0, return_index=True, return_counts=True); i = i[n == 2]; return np.stack([f[i], f[i + 1]], 1)
def adalar(K, m, n):
    """Etiketi (m) aynı olan komşu yüzler -> bağlı ada numarası."""
    k = K[m[K[:, 0]] == m[K[:, 1]]]; return connected_components(coo_matrix((np.ones(len(k)), (k[:, 0], k[:, 1])), shape=(n, n)), directed=False)[1]
def baglar(K, z, n):
    """z yüzlerinin kendi içindeki bağlı parçaları."""
    g = np.zeros(n, bool); g[z] = True; k = K[g[K].all(1)]; return np.unique(connected_components(coo_matrix((np.ones(len(k)), (k[:, 0], k[:, 1])), shape=(n, n)), directed=False)[1][z], return_inverse=True)[1]
def duzle(V, T, it=12):
    """Parçayı düzleme serer -> uv (V'nin ölçüsünde) ya da None."""
    n, m = len(V), len(T); a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; ex = b - a; l = np.linalg.norm(ex, axis=1); ex = ex / np.maximum(l, 1e-12)[:, None]; nn = np.cross(b - a, c - a); A2 = np.linalg.norm(nn, axis=1); ey = np.cross(unit(nn), ex); r = c - a; X = np.zeros((m, 3, 2)); X[:, 1, 0] = l; X[:, 2, 0] = (r * ex).sum(1); X[:, 2, 1] = (r * ey).sum(1)
    if (A2 < 1e-12).any(): A2 = np.maximum(A2, 1e-12)
    # LSCM: iki uç köşe sabit
    W = np.stack([X[:, 2] - X[:, 1], X[:, 0] - X[:, 2], X[:, 1] - X[:, 0]], 1) / np.sqrt(A2)[:, None, None]; i = np.repeat(np.arange(m), 3); j = T.reshape(-1); re, im = W[:, :, 0].reshape(-1), W[:, :, 1].reshape(-1)
    M = coo_matrix((np.concatenate([re, -im, im, re]), (np.concatenate([i, i, i + m, i + m]), np.concatenate([j, j + n, j, j + n]))), shape=(2 * m, 2 * n)).tocsc(); p = V @ np.linalg.svd(V - V.mean(0), full_matrices=False)[2][0]; s0, s1 = p.argmin(), p.argmax(); sab = np.array([s0, s1, s0 + n, s1 + n]); deg = np.array([0., p[s1] - p[s0], 0, 0]); ser = np.setdiff1d(np.arange(2 * n), sab); F = M[:, ser]; x = np.zeros(2 * n); x[sab] = deg
    try: x[ser] = spsolve((F.T @ F + 1e-10 * csr_matrix((np.ones(len(ser)), (range(len(ser)), range(len(ser))))) ).tocsc(), -F.T @ (M[:, sab] @ deg))
    except Exception: return None
    U = np.stack([x[:n], x[n:]], 1)
    if not np.isfinite(U).all(): return None
    # ARAP: her üçgen kendi ölçüsüne döner
    cot = np.stack([(lambda p, q: np.clip((p * q).sum(1) / A2, .02, 8))(X[:, (k + 1) % 3] - X[:, k], X[:, (k + 2) % 3] - X[:, k]) for k in range(3)], 1); I, J, C = [], [], []
    for k in range(3): p, q, w = T[:, (k + 1) % 3], T[:, (k + 2) % 3], cot[:, k]; I += [p, q, p, q]; J += [p, q, q, p]; C += [w, w, -w, -w]
    L = coo_matrix((np.concatenate(C), (np.concatenate(I), np.concatenate(J))), shape=(n, n)).tocsc(); L = L + coo_matrix(([1.], ([0], [0])), shape=(n, n)).tocsc(); coz = factorized(L)
    for _ in range(it):
        S = np.zeros((m, 2, 2))
        for k in range(3): p, q = (k + 1) % 3, (k + 2) % 3; S += cot[:, k, None, None] * np.einsum('ti,tj->tij', U[T[:, p]] - U[T[:, q]], X[:, p] - X[:, q])
        u, _, v = np.linalg.svd(S); d = np.sign(np.linalg.det(u @ v)); u[:, :, 1] *= d[:, None]; R = u @ v; B = np.zeros((n, 2))
        for k in range(3): p, q = (k + 1) % 3, (k + 2) % 3; g = cot[:, k, None] * np.einsum('tij,tj->ti', R, X[:, p] - X[:, q]); np.add.at(B, T[:, p], g); np.add.at(B, T[:, q], -g)
        B[0] += U[0]; U = np.stack([coz(B[:, 0]), coz(B[:, 1])], 1)
    return U
def secme(V, T, U, germe=1.75):
    """Açılımın kullanılacak yüzleri: en büyükten başlayarak yerleşir; ters dönen, ezilen ve yerleşmiş bir yüzün üstüne binen dışarıda kalır (onlar kendi parçalarını kurar)."""
    a, b, c = U[T[:, 0]], U[T[:, 1]], U[T[:, 2]]; x = lambda p, q: p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]; s = x(b - a, c - a); A = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); r = s / np.maximum(A, 1e-12); al = (r > 1 / germe ** 2) & (r < germe ** 2)
    lo, hi = U.min(0), U.max(0); h = max((hi - lo).max() / 200, 1e-9); w, y = (np.ceil((hi - lo) / h).astype(int) + 2); dolu = np.zeros((y, w), bool)
    for i in np.argsort(-A):
        if not al[i]: continue
        p, q, t = a[i], b[i], c[i]; k, l = np.floor((np.minimum(np.minimum(p, q), t) - lo) / h).astype(int), np.ceil((np.maximum(np.maximum(p, q), t) - lo) / h).astype(int); X, Y = np.meshgrid(np.arange(k[0], l[0] + 1), np.arange(k[1], l[1] + 1)); P = np.stack([X, Y], -1) * h + lo; d = s[i]; f = lambda m, n: ((n[0] - m[0]) * (P[..., 1] - m[1]) - (n[1] - m[1]) * (P[..., 0] - m[0])) / d; z = (f(p, q) > .02) & (f(q, t) > .02) & (f(t, p) > .02); g = dolu[Y[z], X[z]]
        if g.sum() > max(1, .08 * len(g)): al[i] = False
        else: dolu[Y[z], X[z]] = True
    return al
def ac(V, T, N, grup):
    """-> (köşe sırası, uv, üçgenler, her üçgenin T'deki sırası, parça sayısı): parça sınırında köşeler ayrılmıştır; kırıntı üçgenler listede yoktur."""
    fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); al = np.linalg.norm(fn, axis=1) + 1e-15; K = komsu(T); n = len(T); D = unit(np.array(YON.get(grup, ALTI), float)); q = unit(unit(fn) + unit(N[T].sum(1))); A = coo_matrix((np.ones(2 * len(K)), (np.r_[K[:, 0], K[:, 1]], np.r_[K[:, 1], K[:, 0]])), shape=(n, n)).tocsr(); W = coo_matrix((al, (range(n), range(n))), shape=(n, n)).tocsr()
    for _ in range(4): q = unit(q * al[:, None] * 1.5 + A @ (q * al[:, None]))
    m = (q @ D.T).argmax(1); out, U, S, k0 = [], [], [], 0
    for _ in range(6):  # küçük ada, en uzun sınırı paylaştığı komşuya katılır
        no = adalar(K, m, n); a = np.bincount(no, al); kucuk = a < .06 * a.max(); s = K[no[K[:, 0]] != no[K[:, 1]]]; s = np.vstack([s, s[:, ::-1]]); s = s[kucuk[no[s[:, 0]]]]
        if not len(s): break
        oy = coo_matrix((np.ones(len(s)), (no[s[:, 0]], m[s[:, 1]])), shape=(no.max() + 1, len(D))).toarray(); z = np.where(oy.sum(1) > 0)[0]; yeni = np.where(np.isin(no, z), oy[no].argmax(1), m)
        if (yeni == m).all(): break
        m = yeni
    no = adalar(K, m, n); is_ = [np.where(no == i)[0] for i in range(no.max() + 1)]
    while is_:
        f = is_.pop()
        if al[f].sum() < .0022 * al.sum() and len(f) < 5: continue  # kırıntı: yer tutmaz, en yakın köşenin rengini alır (pisir.ac)
        u, t = np.unique(T[f], return_inverse=True); t = t.reshape(-1, 3); X = V[u]; uv = None
        if len(f) > 1:
            uv = duzle(X, t)
            if uv is not None:
                z = secme(X, t, uv); r = baglar(K, f[z], n); i = np.bincount(r, al[f[z]]).argmax() if z.any() else -1; iyi = f[z][r == i] if z.any() else f[:0]
                if al[iyi].sum() < .35 * al[f].sum(): uv = None
                elif len(iyi) < len(f): kalan = np.setdiff1d(f, iyi); r = baglar(K, kalan, n); is_ += [kalan[r == i] for i in np.unique(r)]; f = iyi; v, t = np.unique(T[f], return_inverse=True); t = t.reshape(-1, 3); uv = uv[np.searchsorted(u, v)]; u, X = v, V[v]
        if uv is None and len(f) == 1: a, b, c = X[t[0]]; e = unit(b - a); g = np.cross(unit(np.cross(b - a, c - a)), e); uv = np.zeros((3, 2)); uv[t[0]] = [[0, 0], [(b - a) @ e, 0], [(c - a) @ e, (c - a) @ g]]
        if uv is None:  # olmadı: en uzun eksenine dik ikiye böl
            c = V[T[f]].mean(1); w = al[f][:, None]; o = (c * w).sum(0) / w.sum(); ek = np.linalg.svd((c - o) * np.sqrt(w), full_matrices=False)[2][0]; d = (c - o) @ ek; y = d > np.median(d)
            if y.all() or not y.any(): y = np.arange(len(f)) < len(f) // 2
            for z in (f[y], f[~y]): r = baglar(K, z, n); is_ += [z[r == i] for i in np.unique(r)]
            continue
        out.append(t + k0); U.append(uv); S.append(u); k0 += len(u); sira = f if len(out) == 1 else np.concatenate([sira, f])
    return np.concatenate(S), np.vstack(U), np.vstack(out), sira, len(out)
