"""Heykel: sert kabuklu parçalar (kask, siperlik, gözlük). Biçim işaretli alanlarla yontulur, keskin kenarı ve boya sınırı her düzeyde yerinde kalan ağa çevrilir.

alan (N,3) -> (N,) yaklaşık metre, içerisi eksi  ->  çift kontur (köşe ve kırık çizgi yerinde)  ->  boya sınırından bölme  ->  görünmeyen yüzleri atma  ->  kenar çökertme (hedef üçgen sayısı)  ->  normaller ilk yüzeyden.
Yalnız x >= 0 yarısı kurulur (alanlar |x| ile okunur), sonra aynalanır: kask her düzeyde simetriktir."""
import numpy as np
import shapely
from numba import njit
from scipy.spatial import cKDTree

birim = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
DUZLEM = {'yan': (2, 1), 'on': (0, 1), 'ust': (0, 2)}  # çokgenin yazıldığı bakış: (z, y), (x, y), (x, z)


# ---------------------------------------------------------------- alanlar
@njit(cache=True, fastmath=True)
def _cok(u, v, X, Y):
    out = np.empty(len(u)); n = len(X)
    for i in range(len(u)):
        a, b, best, ic, j = u[i], v[i], 1e18, False, n - 1
        for k in range(n):
            x0, y0, x1, y1 = X[j], Y[j], X[k], Y[k]; dx, dy, wx, wy = x1 - x0, y1 - y0, a - x0, b - y0; t = min(max((wx * dx + wy * dy) / (dx * dx + dy * dy + 1e-30), 0.), 1.); ex, ey = wx - t * dx, wy - t * dy; best = min(best, ex * ex + ey * ey)
            if (y0 > b) != (y1 > b) and a < dx * (b - y0) / dy + x0: ic = not ic
            j = k
        out[i] = -np.sqrt(best) if ic else np.sqrt(best)
    return out
def halka(pts, r=0.0, r2=None):
    """Köşeleri r (dışa bakan) ve r2 (içe bakan; verilmezse r) yarıçapıyla yuvarlanmış çokgenin köşeleri."""
    P = shapely.Polygon(pts); r2 = r if r2 is None else r2
    if not P.is_valid: P = P.buffer(0)
    if r: P = P.buffer(-r, quad_segs=4, join_style='mitre').buffer(r, quad_segs=4)
    if r2: P = P.buffer(r2, quad_segs=4, join_style='mitre').buffer(-r2, quad_segs=4)
    if P.geom_type != 'Polygon': P = max(P.geoms, key=lambda g: g.area)
    return np.array(P.exterior.coords)[:-1]
def cokgen(yon, pts, r=0.0, r2=None, ham=False):
    """Çokgen sütunu: bakış yönünde sonsuz uzanan delik ya da bölge. x'li bakışlarda |x| okunur."""
    i, j = DUZLEM[yon]; Q = np.asarray(pts, float) if ham else halka(pts, r, r2); X, Y = Q[:, 0].copy(), Q[:, 1].copy()
    return lambda p: _cok(np.abs(p[:, 0]) if i == 0 else p[:, i], p[:, j], X, Y)
def cizgi(pts, n=0, keskin=None):
    """Noktalardan geçen yumuşak (merkezcil Catmull-Rom) çizgi; keskin: köşesi kırık kalacak noktaların sırası."""
    P = np.asarray(pts, float); K = sorted({0, len(P) - 1, *(keskin or ())}); out = []
    for a, b in zip(K[:-1], K[1:]):
        Q = P[a:b + 1]
        if len(Q) == 2: out.append(Q[:-1]); continue
        Q = np.vstack([2 * Q[0] - Q[1], Q, 2 * Q[-1] - Q[-2]]); T = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=0), axis=1) ** .5)]
        for i in range(1, len(Q) - 2):
            t0, t1, t2, t3 = T[i - 1:i + 3]; t = np.linspace(t1, t2, n or 12, endpoint=False)[:, None]; A1, A2, A3 = (t1 - t) / (t1 - t0) * Q[i - 1] + (t - t0) / (t1 - t0) * Q[i], (t2 - t) / (t2 - t1) * Q[i] + (t - t1) / (t2 - t1) * Q[i + 1], (t3 - t) / (t3 - t2) * Q[i + 1] + (t - t2) / (t3 - t2) * Q[i + 2]
            B1, B2 = (t2 - t) / (t2 - t0) * A1 + (t - t0) / (t2 - t0) * A2, (t3 - t) / (t3 - t1) * A2 + (t - t1) / (t3 - t1) * A3; out.append((t2 - t) / (t2 - t1) * B1 + (t - t1) / (t2 - t1) * B2)
    return np.vstack(out + [P[-1:]])
def govde(profil, c, w, n=2.3, keskin=(), ham=False):
    """Kabuk kütlesi. profil: yandan kapalı silüet [(z, y)], c: (z, y) merkezi (profildeki kırıklar bu merkeze doğru sönerek uzanır), w: yarı en (sayı ya da işlev(p)), n: enine üs (2 yuvarlak, 3 köşeli; sayı ya da işlev)."""
    P = np.asarray(profil, float); L = P if ham else cizgi(np.vstack([P, P[:1]]), keskin=keskin)[:-1]; q = L - c; a, r = np.arctan2(q[:, 1], q[:, 0]), np.hypot(q[:, 0], q[:, 1]); o = np.argsort(a); a, r = a[o], r[o]; T = np.linspace(-np.pi, np.pi, 7201)
    A, R = np.r_[a[-1] - 2 * np.pi, a, a[0] + 2 * np.pi], np.r_[r[-1], r, r[0]]; k = np.clip(np.searchsorted(A, T, side='right') - 1, 0, len(A) - 2); da = A[k + 1] - A[k]; tab = np.where(da > 1e-9, R[k] * R[k + 1] * np.sin(da) / np.maximum(R[k] * np.sin(T - A[k]) + R[k + 1] * np.sin(A[k + 1] - T), 1e-12), R[k])  # merkezden ışın: düz kenar düz kalır
    def f(p):
        dz, dy, x = p[:, 2] - c[0], p[:, 1] - c[1], np.abs(p[:, 0]); r = np.hypot(dz, dy); ro = np.interp(np.arctan2(dy, dz), T, tab); W = w(p) if callable(w) else w; m = n(p) if callable(n) else n; g = ((x / W) ** m + (r / ro) ** m) ** (1 / m); return np.sqrt(x * x + r * r) * (1 - 1 / np.maximum(g, 1e-3))
    return f
@njit(cache=True, fastmath=True)
def _yaprak(p, z0, dz, T):
    out = np.empty(len(p)); K = T.shape[1]; m = len(T) - 1
    for i in range(len(p)):
        x, y = abs(p[i, 0]), p[i, 1]; u = min(max((p[i, 2] - z0) / dz, 0.), m - 1e-6); j = int(u); t = u - j; best = 1e18; ax, ay = 0., 0.
        for k in range(K):
            bx, by = T[j, k, 0] * (1 - t) + T[j + 1, k, 0] * t, T[j, k, 1] * (1 - t) + T[j + 1, k, 1] * t
            if k: dx, dy, wx, wy = bx - ax, by - ay, x - ax, y - ay; s = min(max((wx * dx + wy * dy) / (dx * dx + dy * dy + 1e-30), 0.), 1.); best = min(best, (wx - s * dx) ** 2 + (wy - s * dy) ** 2)
            ax, ay = bx, by
        out[i] = np.sqrt(best)
    return out
@njit(cache=True, fastmath=True)
def _yaprak_yan(p, z0, dz, T):
    out = np.empty(len(p)); K = T.shape[1]; m = len(T) - 1
    for i in range(len(p)):
        x, y = abs(p[i, 0]), p[i, 1]; u = min(max((p[i, 2] - z0) / dz, 0.), m - 1e-6); j = int(u); t = u - j; best = 1e18; ax, ay, c = 0., 0., 0.
        for k in range(K):
            bx, by = T[j, k, 0] * (1 - t) + T[j + 1, k, 0] * t, T[j, k, 1] * (1 - t) + T[j + 1, k, 1] * t
            if k:
                dx, dy, wx, wy = bx - ax, by - ay, x - ax, y - ay; l = dx * dx + dy * dy + 1e-30; s = min(max((wx * dx + wy * dy) / l, 0.), 1.); d = (wx - s * dx) ** 2 + (wy - s * dy) ** 2
                if d < best: best = d; c = (dx * wy - dy * wx) / np.sqrt(l)
            ax, ay = bx, by
        out[i] = c
    return out
def yaprak(ist, kal, adim=.0005):
    """İnce levha (siperlik): z istasyonlarında aynı sayıda (x, y) noktasıyla verilen kesit, aralarında yumuşak geçer. ist: [(z, [(x, y), ...])], kal: kalınlık. f.yan(p): levhanın hangi yüzü (ortadan yana giden kesitin üstü +)."""
    from scipy.interpolate import PchipInterpolator
    z = np.array([a for a, _ in ist], float); P = np.array([b for _, b in ist], float); Z = np.arange(z[0], z[-1] + adim, adim); T = np.ascontiguousarray(PchipInterpolator(z, P, axis=0)(np.clip(Z, z[0], z[-1]))); f = lambda p: _yaprak(np.ascontiguousarray(p), z[0], adim, T) - kal / 2; f.yan = lambda p: _yaprak_yan(np.ascontiguousarray(p), z[0], adim, T); return f
def en(f, z, y, pay=0.0, a=0.0, b=.2):
    """Kütlenin (z, y) noktasındaki yarı eni: f = pay olan x."""
    z, y = np.broadcast_arrays(np.asarray(z, float), np.asarray(y, float)); a, b = np.full(z.size, a), np.full(z.size, b)
    for _ in range(40): x = (a + b) / 2; d = f(np.column_stack([x, y.ravel(), z.ravel()])) < pay; a, b = np.where(d, x, a), np.where(d, b, x)
    return ((a + b) / 2).reshape(z.shape)
def kes(a, b, r=0.0, pah=0.0):
    """Kesişim (ikisi de içeride). r: yuvarlak kenar, pah: düz kırık kenar."""
    if r: return np.minimum(np.maximum(a, b), -r) + np.hypot(np.maximum(a + r, 0), np.maximum(b + r, 0))
    m = np.maximum(a, b); return np.maximum(m, (a + b + pah) * .70710678) if pah else m
def ekle(a, b, r=0.0, pah=0.0): return -kes(-a, -b, r, pah)
def cikar(a, b, r=0.0, pah=0.0): return kes(a, -b, r, pah)
def yumusak(a, b, k):
    """Yumuşak birleşim (kübik): iki kütle k genişliğinde birbirine akar."""
    h = np.maximum(k - np.abs(a - b), 0) / k; return np.minimum(a, b) - h * h * h * k / 6
def kirma(d, yuk, aci):
    """Karakter çizgisi: yüzey yuk = 0 çizgisinden sonra (yuk > 0) aci derece içeri kırılır; çizginin kendisi yerinde kalır. aci: sayı ya da nokta başına."""
    a = np.radians(aci); return np.maximum(d, d * np.cos(a) + yuk * np.sin(a))
def don(g, aci):
    """Yan görünüşte yazılmış alanı, düşey eksende aci derece arkaya (+) ya da öne (-) dönmüş bakıştan okur: köşedeki yarık yüzeye dik kesilir. Yazıldığı eksen: |x| sin + z cos."""
    c, s = np.cos(np.radians(aci)), np.sin(np.radians(aci)); return lambda p: g(np.stack([np.abs(p[:, 0]) * c - p[:, 2] * s, p[:, 1], np.abs(p[:, 0]) * s + p[:, 2] * c], 1))
rampa = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)
def yumrampa(x, a, b): t = rampa(x, a, b); return t * t * (3 - 2 * t)


# ---------------------------------------------------------------- çift kontur
def _egim(f, p, e): k = np.array([[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]], float); return sum(k[i] * f(p + k[i] * e)[:, None] for i in range(4)) / (4 * e)
def kontur(f, lo, hi, h, blok=8, guven=2.0):
    """Alan -> (köşe, üçgen); x >= 0 yarısı, x = 0 dikişi tam. h: ızgara adımı. guven: alanın gerçek uzaklıktan sapma payı (kaba elemede)."""
    lo, hi = np.array(lo, float), np.array(hi, float); lo[0] = -h / 2; B = np.maximum(np.ceil((hi - lo) / (h * blok)).astype(int), 1); N = B * blok + 1; I = np.stack(np.meshgrid(*[np.arange(b) for b in B], indexing='ij'), -1).reshape(-1, 3); c = lo + (I + .5) * blok * h; d = f(c); near = np.abs(d) < guven * blok * h * .87
    V = np.repeat(np.repeat(np.repeat(np.where(d < 0, -1., 1.).reshape(B), blok, 0), blok, 1), blok, 2); V = np.pad(V, ((0, 1),) * 3, mode='edge'); K = np.zeros(N, bool); g = np.arange(blok + 1); L = np.stack(np.meshgrid(g, g, g, indexing='ij'), -1).reshape(-1, 3)
    for s in range(0, near.sum(), 1500): K[tuple((I[near][s:s + 1500, None] * blok + L[None]).reshape(-1, 3).T)] = True
    G = np.argwhere(K); V[K] = np.concatenate([f(lo + G[s:s + 400000] * h) for s in range(0, len(G), 400000)]) if len(G) else 0; V[V == 0] = 1e-12; E, P, A = [], [], []
    for a in range(3):
        s0, s1 = [slice(None)] * 3, [slice(None)] * 3; s0[a], s1[a] = slice(None, -1), slice(1, None); m = (V[tuple(s0)] < 0) != (V[tuple(s1)] < 0); e = np.argwhere(m)
        if not len(e): continue
        p0 = lo + e * h; va, vb = V[tuple(s0)][m], V[tuple(s1)][m]; u0, u1 = np.zeros(len(e)), np.ones(len(e)); t = va / (va - vb)
        for _ in range(4):  # kesişme yeri: köşeli alanda doğrusal tahmin kayar, daraltılır
            q = p0.copy(); q[:, a] += t * h; ft = f(q); s = (ft < 0) == (va < 0); u0, va, u1, vb = np.where(s, t, u0), np.where(s, ft, va), np.where(s, u1, t), np.where(s, vb, ft); t = np.clip(u0 + (u1 - u0) * np.clip(va / np.where(va == vb, 1, va - vb), .05, .95), 0, 1)
        q = p0.copy(); q[:, a] += t * h; E.append(np.column_stack([e, np.full(len(e), a)])); P.append(q); A.append(V[tuple(s0)][m] < 0)
    E, P, ic = np.vstack(E), np.vstack(P), np.concatenate(A); n = birim(_egim(f, P, h * .04)); dim = N - 1; off = {0: [(0, 0, 0), (0, -1, 0), (0, -1, -1), (0, 0, -1)], 1: [(0, 0, 0), (0, 0, -1), (-1, 0, -1), (-1, 0, 0)], 2: [(0, 0, 0), (-1, 0, 0), (-1, -1, 0), (0, -1, 0)]}
    C = np.stack([E[:, :3] + np.array([off[a] for a in E[:, 3]])[:, k] for k in range(4)], 1); ok = ((C >= 0) & (C < dim)).all(2); cid = C @ np.array([dim[1] * dim[2], dim[2], 1]); cid[~ok] = -1; u, inv = np.unique(cid, return_inverse=True); inv = inv.reshape(cid.shape); m = len(u); w = lambda x: np.bincount(inv.ravel(), np.repeat(x, 4), m)
    cnt = np.maximum(w(np.ones(len(P))), 1); M = np.stack([w(P[:, k]) for k in range(3)], 1) / cnt[:, None]; b = (n * P).sum(1); H = np.empty((m, 3, 3))
    for i in range(3):
        for j in range(i, 3): H[:, i, j] = H[:, j, i] = w(n[:, i] * n[:, j])
    r = np.stack([w(n[:, k] * b) for k in range(3)], 1) - (H @ M[:, :, None])[:, :, 0]; l, Q = np.linalg.eigh(H); inv_l = np.where(l > .08 * l[:, -1:], 1 / np.maximum(l, 1e-12), 0); x = M + (Q @ (inv_l[:, :, None] * (Q.transpose(0, 2, 1) @ r[:, :, None])))[:, :, 0]
    J = np.stack(np.unravel_index(np.maximum(u, 0), dim), 1); a0 = lo + J * h; far = (np.abs(x - a0 - h / 2) > h * .95).any(1); x[far] = M[far]; x = np.clip(x, a0 - h * .1, a0 + h * 1.1); x[J[:, 0] == 0, 0] = 0
    k = ok.all(1) & (E[:, 3] == 0) | ok.all(1) & (E[:, 0] >= 1); q = inv[k]; q[~ic[k]] = q[~ic[k]][:, ::-1]; d1, d2 = np.abs(f((x[q[:, 0]] + x[q[:, 2]]) / 2)), np.abs(f((x[q[:, 1]] + x[q[:, 3]]) / 2)); s = d1 <= d2; T = np.vstack([q[s][:, [0, 1, 2]], q[s][:, [0, 2, 3]], q[~s][:, [1, 2, 3]], q[~s][:, [1, 3, 0]]])
    T = T[(T[:, 0] != T[:, 1]) & (T[:, 1] != T[:, 2]) & (T[:, 0] != T[:, 2])]; return derle(x, T)
def derle(v, t, *ek):
    u, i = np.unique(t, return_inverse=True); return (v[u], i.reshape(-1, 3), *[e[u] for e in ek])


# ---------------------------------------------------------------- boya sınırı
def bol(v, t, g, etiket, tol=.12):
    """Üçgenleri g = 0 çizgisinden böler. etiket: üçgen başına sayı(lar), parçalara geçer. Çizgiye çok yakın köşe çizginin üstüne çekilir: kıymık üçgen kalmaz."""
    s = g(v); e = np.unique(np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1), axis=0); a, b = e.T; x = (s[a] < 0) != (s[b] < 0); a, b = a[x], b[x]
    if not len(a): return v, t, etiket
    k = s[a] / (s[a] - s[b])
    for _ in range(2): q = v[a] + k[:, None] * (v[b] - v[a]); w = g(q); m = (w < 0) == (s[a] < 0); k = np.where(m, k + (1 - k) * np.abs(w) / np.maximum(np.abs(w) + np.abs(s[b]), 1e-15), k * np.abs(s[a]) / np.maximum(np.abs(w) + np.abs(s[a]), 1e-15))
    v = v.copy(); p = v[a] + k[:, None] * (v[b] - v[a]); on = np.zeros(len(v), bool)
    for i, w in ((a, k), (b, 1 - k)): c = np.where((w < tol) & ~((np.abs(v[i, 0]) < 1e-9) & (np.abs(p[:, 0]) > 1e-9)))[0]; c = c[~on[i[c]]]; j, f = np.unique(i[c], return_index=True); v[j] = p[c[f]]; on[j] = True
    s = np.where(on, 0, s); x = s[a] * s[b] < 0; a, b, p = a[x], b[x], p[x]; key = {(i, j): len(v) + n for n, (i, j) in enumerate(zip(a.tolist(), b.tolist()))}; v = np.vstack([v, p]); S = np.sign(s).astype(int); T, L = [], []; m = (S[t].min(1) < 0) & (S[t].max(1) > 0); keep = t[~m], etiket[~m]
    for f, l in zip(t[m].tolist(), etiket[m]):
        sg = [S[i] for i in f]; n0 = sg.count(0)
        if n0 == 1: i = sg.index(0); A, B, C = f[i], f[(i + 1) % 3], f[(i + 2) % 3]; q = key.get((min(B, C), max(B, C))); T += [[A, B, q], [A, q, C]]; L += [l, l]
        else: i = [j for j in range(3) if sg[j] != sg[(j + 1) % 3] and sg[j] != sg[(j + 2) % 3]][0]; A, B, C = f[i], f[(i + 1) % 3], f[(i + 2) % 3]; q, r = key[(min(A, B), max(A, B))], key[(min(A, C), max(A, C))]; T += [[A, q, r], [q, B, C], [q, C, r]]; L += [l, l, l]
    return v, np.vstack([keep[0], np.array(T, np.int64).reshape(-1, 3)]), np.concatenate([keep[1], np.array(L).reshape(-1, *etiket.shape[1:])])


def ada(v, t, m, enaz=9e-6, tur=3):
    """Küçük boya adalarını (alanı enaz m2'den küçük bağlı parça) en uzun sınırını paylaştığı komşunun boyasına katar: gürültü sadeleştirmeyi kilitlemesin."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    E = np.sort(np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]), 1); F = np.tile(np.arange(len(t)), 3); o = np.lexsort((E[:, 1], E[:, 0])); E, F = E[o], F[o]; k = np.flatnonzero((E[1:] == E[:-1]).all(1)); a, b = F[k], F[k + 1]; L = np.linalg.norm(v[E[k, 0]] - v[E[k, 1]], axis=1); A = np.linalg.norm(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), axis=1) / 2; m = m.copy()
    for _ in range(tur):
        q = m[a] == m[b]; n, c = connected_components(coo_matrix((np.ones(q.sum(), np.int8), (a[q], b[q])), shape=(len(t),) * 2), directed=False); al = np.bincount(c, A, n); x, y, w = np.r_[a[~q], b[~q]], np.r_[b[~q], a[~q]], np.r_[L[~q], L[~q]]; g = al[c[x]] < np.minimum(enaz, al[c[y]])
        if not g.any(): break
        x, y, w = c[x[g]], m[y[g]], w[g]; K = m.max() + 1; u, i = np.unique(x * K + y, return_inverse=True); s = np.bincount(i, w); o = np.argsort(s); yeni = np.full(n, -1); yeni[u[o] // K] = u[o] % K; m = np.where(yeni[c] >= 0, yeni[c], m)
    return m


# ---------------------------------------------------------------- sadeleştirme (Garland-Heckbert, boya dikişi korunur)
@njit(cache=True)
def _it(H, A, S, n, c, a, b, s):
    i = n
    while i > 0:
        p = (i - 1) >> 1
        if H[p] <= c: break
        H[i] = H[p]; A[i] = A[p]; S[i] = S[p]; i = p
    H[i] = c; A[i, 0] = a; A[i, 1] = b; S[i] = s; return n + 1
@njit(cache=True)
def _al(H, A, S, n):
    c, a, b, s = H[0], A[0, 0], A[0, 1], S[0]; n -= 1; x, xa, xb, xs = H[n], A[n, 0], A[n, 1], S[n]; i = 0
    while 2 * i + 1 < n:
        j = 2 * i + 1
        if j + 1 < n and H[j + 1] < H[j]: j += 1
        if H[j] >= x: break
        H[i] = H[j]; A[i] = A[j]; S[i] = S[j]; i = j
    H[i] = x; A[i, 0] = xa; A[i, 1] = xb; S[i] = xs; return n, c, a, b, s
@njit(cache=True)
def _dik(V, F, M, hd, nx, al, v):
    """Köşedeki dikiş (malzeme ya da açık kenar) sayısı."""
    s = 0; c = hd[v]
    while c >= 0:
        f, k = c // 3, c % 3
        if al[f]:
            w = F[f, (k + 1) % 3]; es = False; d = hd[v]
            while d >= 0:
                g, l = d // 3, d % 3
                if al[g] and g != f and F[g, (l + 2) % 3] == w: es = M[g] == M[f]; break
                d = nx[d]
            if not es: s += 1
            w = F[f, (k + 2) % 3]; var = False; d = hd[v]
            while d >= 0:
                g, l = d // 3, d % 3
                if al[g] and g != f and F[g, (l + 1) % 3] == w: var = True; break
                d = nx[d]
            if not var: s += 1
        c = nx[c]
    return s
@njit(cache=True)
def _ortak(F, M, hd, nx, al, a, b):
    """Kenarın yüz sayısı ve dikiş olup olmadığı."""
    n, m, dik = 0, -1, False; c = hd[a]
    while c >= 0:
        f = c // 3
        if al[f] and (F[f, 0] == b or F[f, 1] == b or F[f, 2] == b):
            n += 1
            if m >= 0 and M[f] != m: dik = True
            m = M[f]
        c = nx[c]
    return n, dik or n == 1
@njit(cache=True)
def _hata(q, x, y, z): return q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9]
@njit(cache=True)
def _yer(V, Q, sm, a, b, dik):
    """Çöken kenarın yeni yeri ve bedeli. sm: köşenin dikiş sayısı; -1 bedel: yasak."""
    sa, sb = sm[a], sm[b]
    if dik:
        if sa != 2 and sb != 2: return -1., 0., 0., 0.
        sabit = a if sa != 2 else b if sb != 2 else -1
    else:
        if sa > 0 and sb > 0: return -1., 0., 0., 0.
        sabit = a if sa > 0 else b if sb > 0 else -1
    q = Q[a] + Q[b]; oa, ob = V[a, 0] == 0., V[b, 0] == 0.
    if oa != ob:  # simetri dikişi: içerideki köşe dikişe çöker
        o = a if oa else b
        if sabit >= 0 and sabit != o: return -1., 0., 0., 0.
    if sabit >= 0: x, y, z = V[sabit]; return max(_hata(q, x, y, z), 0.), x, y, z
    L = (V[a, 0] - V[b, 0]) ** 2 + (V[a, 1] - V[b, 1]) ** 2 + (V[a, 2] - V[b, 2]) ** 2; mx, my, mz = (V[a] + V[b]) / 2
    if oa or ob:
        o = a if oa else b; mx = 0.
        if oa != ob: my, mz = V[o, 1], V[o, 2]
        r = 1e-3 * (q[4] + q[7]) + 1e-16; A, B, C = q[4] + r, q[5], q[7] + r; p, s = -q[6] + r * my, -q[8] + r * mz; D = A * C - B * B
        y, z = ((p * C - s * B) / D, (A * s - B * p) / D) if D > 1e-30 else (my, mz)
        if (y - my) ** 2 + (z - mz) ** 2 > 1.5 * L: y, z = my, mz
        return max(_hata(q, 0., y, z), 0.), 0., y, z
    r = 1e-3 * (q[0] + q[4] + q[7]) + 1e-16; a0, a1, a2, a4, a5, a7 = q[0] + r, q[1], q[2], q[4] + r, q[5], q[7] + r; b0, b1, b2 = -q[3] + r * mx, -q[6] + r * my, -q[8] + r * mz
    c0, c1, c2 = a4 * a7 - a5 * a5, a2 * a5 - a1 * a7, a1 * a5 - a2 * a4; D = a0 * c0 + a1 * c1 + a2 * c2
    if D > 1e-45: x, y, z = (b0 * c0 + b1 * c1 + b2 * c2) / D, (b0 * c1 + b1 * (a0 * a7 - a2 * a2) + b2 * (a1 * a2 - a0 * a5)) / D, (b0 * c2 + b1 * (a1 * a2 - a0 * a5) + b2 * (a0 * a4 - a1 * a1)) / D
    else: x, y, z = mx, my, mz
    if (x - mx) ** 2 + (y - my) ** 2 + (z - mz) ** 2 > 1.5 * L or x < 0: x, y, z = mx, my, mz
    return max(_hata(q, x, y, z), 0.), x, y, z
@njit(cache=True)
def _donmez(V, F, Y0, hd, nx, al, a, b, x, y, z):
    """a'nın yüzleri (b'yi içermeyen) yeni yerde ters dönmez, kıymıklaşmaz, ilk yönünden (Y0) uzaklaşmaz."""
    c = hd[a]
    while c >= 0:
        f, k = c // 3, c % 3
        if al[f]:
            i, j = F[f, (k + 1) % 3], F[f, (k + 2) % 3]
            if i != b and j != b:
                e1, e2 = V[j] - V[i], V[a] - V[i]; n0, n1, n2 = e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]; g0, g1, g2 = x - V[i, 0], y - V[i, 1], z - V[i, 2]
                m0, m1, m2 = e1[1] * g2 - e1[2] * g1, e1[2] * g0 - e1[0] * g2, e1[0] * g1 - e1[1] * g0; ln, lm = np.sqrt(n0 * n0 + n1 * n1 + n2 * n2), np.sqrt(m0 * m0 + m1 * m1 + m2 * m2); L = max(e1[0] ** 2 + e1[1] ** 2 + e1[2] ** 2, g0 * g0 + g1 * g1 + g2 * g2)
                if lm < .012 * L and lm < ln: return False
                if ln > 1e-14 and n0 * m0 + n1 * m1 + n2 * m2 < .35 * ln * lm: return False
                if Y0[f, 0] * m0 + Y0[f, 1] * m1 + Y0[f, 2] * m2 < .2 * lm * (abs(Y0[f, 0]) + abs(Y0[f, 1]) + abs(Y0[f, 2]) > 0): return False
        c = nx[c]
    return True
@njit(cache=True)
def _cokert(V, F, M, Q, Y0, hedef, enhata):
    nv, nf = len(V), len(F); hd = np.full(nv, -1, np.int64); son = np.full(nv, -1, np.int64); nx = np.full(3 * nf, -1, np.int64); al = np.ones(nf, np.bool_)
    for c in range(3 * nf):
        v = F[c // 3, c % 3]
        if hd[v] < 0: hd[v] = c
        else: nx[son[v]] = c
        son[v] = c
    sm = np.zeros(nv, np.int64); st = np.zeros(nv, np.int64); yas = np.ones(nv, np.bool_); mk = np.zeros(nv, np.int64); im = 0
    for v in range(nv): sm[v] = _dik(V, F, M, hd, nx, al, v)
    cap = 12 * nf + 1000; H = np.empty(cap); A = np.empty((cap, 2), np.int64); S = np.empty(cap, np.int64); n = 0
    for f in range(nf):
        for k in range(3):
            a, b = F[f, k], F[f, (k + 1) % 3]; ne, dik = _ortak(F, M, hd, nx, al, a, b)
            if a > b and ne > 1 or ne > 2: continue
            c, x, y, z = _yer(V, Q, sm, a, b, dik)
            if c >= 0: n = _it(H, A, S, n, c, a, b, 0)
    kal = nf; enb = 0.
    while n > 0 and kal > hedef:
        n, c, a, b, s = _al(H, A, S, n)
        if not yas[a] or not yas[b] or st[a] + st[b] != s: continue
        ne, dik = _ortak(F, M, hd, nx, al, a, b)
        if ne == 0 or ne > 2: continue
        c, x, y, z = _yer(V, Q, sm, a, b, dik)
        if c < 0: continue
        if c > enhata: break
        im += 1; d = hd[a]; ort = 0  # komşuluk koşulu: ortak komşu yalnız kenarın yüzlerinden gelir
        while d >= 0:
            if al[d // 3]: mk[F[d // 3, 0]] = mk[F[d // 3, 1]] = mk[F[d // 3, 2]] = im
            d = nx[d]
        im += 1; d = hd[b]
        while d >= 0:
            if al[d // 3]:
                for k in range(3):
                    w = F[d // 3, k]
                    if w != a and w != b and mk[w] == im - 1: ort += 1; mk[w] = im
            d = nx[d]
        son_yuz = False; d = hd[a]  # tek üçgene inmiş boya adası yok edilmez
        while d >= 0 and dik:
            f = d // 3
            if al[f] and (F[f, 0] == b or F[f, 1] == b or F[f, 2] == b):
                w = F[f, 0] + F[f, 1] + F[f, 2] - a - b
                if _ortak(F, M, hd, nx, al, a, w)[1] and _ortak(F, M, hd, nx, al, b, w)[1]: son_yuz = True
            d = nx[d]
        if son_yuz or ort != ne or not _donmez(V, F, Y0, hd, nx, al, a, b, x, y, z) or not _donmez(V, F, Y0, hd, nx, al, b, a, x, y, z): continue
        V[a, 0], V[a, 1], V[a, 2] = x, y, z; Q[a] += Q[b]; yas[b] = False; d = hd[b]; sonu = hd[a]; enb = max(enb, c)
        while nx[sonu] >= 0: sonu = nx[sonu]
        while d >= 0:
            f, k = d // 3, d % 3; nd = nx[d]
            if al[f]:
                if F[f, 0] == a or F[f, 1] == a or F[f, 2] == a: al[f] = False; kal -= 1
                else: F[f, k] = a; nx[sonu] = d; nx[d] = -1; sonu = d
            d = nd
        p, d = -1, hd[a]  # ölü yüzleri listeden at
        while d >= 0:
            if al[d // 3]: p = d
            elif p < 0: hd[a] = nx[d]
            else: nx[p] = nx[d]
            d = nx[d]
        st[a] += 1; sm[a] = _dik(V, F, M, hd, nx, al, a); im += 1; mk[a] = im; d = hd[a]
        while d >= 0:
            for k in range(3):
                w = F[d // 3, k]
                if mk[w] == im: continue
                mk[w] = im; sm[w] = _dik(V, F, M, hd, nx, al, w); ne, dik = _ortak(F, M, hd, nx, al, a, w)
                if ne > 2 or n >= cap - 2: continue
                c, x, y, z = _yer(V, Q, sm, a, w, dik)
                if c >= 0: st_ = st[a] + st[w]; n = _it(H, A, S, n, c, a, w, st_)
            d = nx[d]
    return al, enb
def _kareler(v, t, m, agir, dikis):
    """Köşe başına hata karesi: yüz düzlemleri (alan ağırlıklı), boya dikişinden ve keskin kenardan geçen dik düzlemler."""
    e1, e2 = v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]; g = np.cross(e1, e2); l = np.linalg.norm(g, axis=1); n = g / np.maximum(l, 1e-15)[:, None]; w = l / 2 * agir / 3; d = -(n * v[t[:, 0]]).sum(1); Q = np.zeros((len(v), 10))
    def kat(n, d, w, idx): a, b, c = n.T; q = np.stack([a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d], 1) * w[:, None]; [np.add.at(Q, i, q) for i in idx]
    kat(n, d, w, t.T); E = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); F = np.tile(np.arange(len(t)), 3); lo, hi = np.minimum(*E.T), np.maximum(*E.T); o = np.lexsort((hi, lo)); k = lo[o] * len(v) + hi[o]; u, i0, c = np.unique(k, return_index=True, return_counts=True); tek = o[i0[c == 1]]; c2 = i0[c == 2]; cift = c2[m[F[o[c2]]] != m[F[o[c2 + 1]]]]; s = np.concatenate([tek, o[cift], o[cift + 1]])
    kir = c2[(n[F[o[c2]]] * n[F[o[c2 + 1]]]).sum(1) < .82]; kat_s = np.r_[np.ones(len(s)), np.full(2 * len(kir), .35)]; s = np.r_[s, o[kir], o[kir + 1]]  # keskin kenar da (yarı güçte) yerinde tutulur: ince parça erimesin
    k = ~((v[E[s, 0], 0] == 0) & (v[E[s, 1], 0] == 0)); s, kat_s = s[k], kat_s[k]; a, b = v[E[s, 0]], v[E[s, 1]]; d = b - a; L = np.linalg.norm(d, axis=1); q = birim(np.cross(d, n[F[s]])); kat(q, -(q * a).sum(1), L * L * dikis * kat_s * agir[F[s]], E[s].T); return Q
def sade(v, t, m, hedef, agir=None, dikis=.6, enhata=1e9):
    """Ağı hedef üçgen sayısına indirir. m: üçgen malzemesi (sınırı yerinde kalır), agir: üçgenin önemi (0..1)."""
    if len(t) <= hedef: return v, t, m
    v, t, m = v.astype(float).copy(), t.astype(np.int64).copy(), m.astype(np.int64).copy(); Q = _kareler(v, t, m, np.ones(len(t)) if agir is None else agir, dikis); g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); l = np.linalg.norm(g, axis=1); L = np.max([((v[t[:, k]] - v[t[:, k - 1]]) ** 2).sum(1) for k in range(3)], 0); al, e = _cokert(v, t, m, Q, np.where((l > .12 * L)[:, None], g / np.maximum(l, 1e-15)[:, None], 0), hedef, enhata); return (*derle(v, t[al]), m[al])
def cevir(v, t, m, kv, kt, kn, tur=8):
    """Köşegen çevirme: aynı boyadaki komşu iki üçgenin ortak kenarı ilk yüzeye (kv, kt, kn) öbür köşegende daha iyi oturuyorsa çevrilir; kırık çizgi yerinden geçer, ters dönmüş kıymık kalmaz."""
    kc = kv[kt].mean(1); K = cKDTree(kc); t = t.copy(); N = len(v)
    def bedel(a, b, c):
        A, B, C = v[a], v[b], v[c]; g = np.cross(B - A, C - A); l = np.linalg.norm(g, axis=1); n = g / np.maximum(l, 1e-15)[:, None]; s = 0
        for w in ((1 / 3, 1 / 3, 1 / 3), (.6, .2, .2), (.2, .6, .2), (.2, .2, .6)): q = A * w[0] + B * w[1] + C * w[2]; i = K.query(q)[1]; s = s + np.abs(((q - kc[i]) * kn[i]).sum(1)) + .18 * np.sqrt(l) * (1 - (n * kn[i]).sum(1))
        return s * l / 8 + 2e-8 * np.max([((B - A) ** 2).sum(1), ((C - B) ** 2).sum(1), ((A - C) ** 2).sum(1)], 0)
    for _ in range(tur):
        E = np.vstack([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]]); F, O = np.tile(np.arange(len(t)), 3), np.r_[t[:, 2], t[:, 0], t[:, 1]]; key = E.min(1) * N + E.max(1); o = np.argsort(key, kind='stable'); k = key[o]; i = np.flatnonzero((k[1:] == k[:-1])); f, g = o[i], o[i + 1]; q = m[F[f]] == m[F[g]]; f, g = f[q], g[q]; (a, b), c, d = E[f].T, O[f], O[g]
        q = ~np.isin(np.minimum(c, d) * N + np.maximum(c, d), key) & (c != d) & ~((v[c, 0] == 0) & (v[d, 0] == 0)); f, g, a, b, c, d = (x[q] for x in (f, g, a, b, c, d)); es, ye = bedel(a, b, c) + bedel(b, a, d), bedel(a, d, c) + bedel(d, b, c); kar = es - ye; o = np.argsort(-kar); o = o[kar[o] > .08 * es[o] + 1e-13]; dolu, n = np.zeros(len(t), bool), 0
        for j in o:
            x, y = F[f[j]], F[g[j]]
            if dolu[x] or dolu[y]: continue
            dolu[x] = dolu[y] = True; t[x], t[y] = (a[j], d[j], c[j]), (d[j], b[j], c[j]); n += 1
        if n < 3: break
    return t


# ---------------------------------------------------------------- sade ağa kazıma
def kazi(v, t, m, isler, etiket):
    """Sadeleşmiş (yarım) ağın üstüne çokgenleri kesin çizgiyle işler: yarık, amblem, şerit ve yazı karesi sadeleştirmeye hiç girmez, köşesi tam kalır. Üçgen, çokgenin içinde ve dışında kalan parçalara ayrılır; parçalar üçgenin kendi düzlemindedir, biçim değişmez.
    isler: [(etiket adı ya da None (yüz atılır), iz, çokgen [(a, b)], koşul(c, n) -> maske)], sonraki öncekinin üstüne yazar. iz: 'yan' | 'on' | 'ust' ya da işlev(p) -> (N, 2)."""
    P = [shapely.Polygon(q) for _, _, q, _ in isler]
    for i, (ad, iz, _, kosul) in enumerate(isler):
        g = iz if callable(iz) else (lambda p, j=DUZLEM[iz]: np.stack([np.abs(p[:, 0]) if j[0] == 0 else p[:, j[0]], p[:, j[1]]], 1)); c = v[t].mean(1); n = birim(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])); q = g(v); U = q[t]; pol = P[i]; al = kosul(c, n) & (np.abs((U[:, 1, 0] - U[:, 0, 0]) * (U[:, 2, 1] - U[:, 0, 1]) - (U[:, 2, 0] - U[:, 0, 0]) * (U[:, 1, 1] - U[:, 0, 1])) > 1e-10)
        uc = shapely.polygons(U); al &= shapely.intersects(uc, pol) & (shapely.area(shapely.intersection(shapely.make_valid(uc), pol)) > 1e-10); V, T, M = [v], [t[~al]], [m[~al]]; k0 = len(v)
        for j in np.flatnonzero(al):
            A = np.column_stack([U[j], np.ones(3)]); A_ = np.linalg.inv(A.T); w0 = v[t[j]]; ters = np.linalg.det(A) < 0
            for bolum, et in ((uc[j].intersection(pol), None if ad is None else etiket.index(ad)), (uc[j].difference(pol), m[j])):
                if et is None or bolum.is_empty: continue
                for u in shapely.get_parts(shapely.constrained_delaunay_triangles(bolum)):
                    x = np.array(u.exterior.coords)[:3]
                    if u.area < 1e-11: continue
                    if u.exterior.is_ccw == ters: x = x[::-1]
                    V.append(np.column_stack([x, np.ones(3)]) @ A_.T @ w0); T.append(np.arange(k0, k0 + 3)[None]); M.append([et]); k0 += 3
        v, t, m = np.vstack(V), np.vstack(T), np.concatenate(M); a = cKDTree(v).query_pairs(2e-6, output_type='ndarray')  # ortak kenarda iki üçgenin bulduğu köşeler birleşir
        if len(a):
            from scipy.sparse import coo_matrix
            from scipy.sparse.csgraph import connected_components
            _, k = connected_components(coo_matrix((np.ones(len(a), np.int8), a.T), shape=(len(v),) * 2), directed=False); _, f = np.unique(k, return_index=True); v, t = v[f], k[t]
        q = (t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2]); t, m = t[q], m[q]; v, t = derle(v, t)
    return sade(v, t, m, 0, None, 60, 2e-12)  # düzlemi bozmadan birleşebilen parçalar birleşir


# ---------------------------------------------------------------- normaller, görünürlük, aynalama
def yonler(v, t, kv, kt, kn, r=(.0012, .009), us=6, aci=32, dar=0.):
    """Sade ağın köşe normalleri ilk yüzeyden okunur: köşenin çevresindeki, yüzle aynı yana bakan ilk üçgenlerin alan ağırlıklı ortalaması. Aralarındaki açı 'aci'dan küçük yüzler ortak normal alır (yumuşak geçiş), büyükse kenar keskin kalır.
    kv, kt, kn: ilk ağ ve üçgen yönleri. dar: bundan ince yüz (pah) komşusunun yönünü alır, kenar yuvarlak görünür. -> köşe (üçgen başına 3 ayrı), normal"""
    c = kv[kt].mean(1); A = np.linalg.norm(np.cross(kv[kt[:, 1]] - kv[kt[:, 0]], kv[kt[:, 2]] - kv[kt[:, 0]]), axis=1); T = cKDTree(c); g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); alan = np.linalg.norm(g, axis=1); fn = birim(g); e = np.stack([np.linalg.norm(v[t[:, (k + 1) % 3]] - v[t[:, k]], axis=1) for k in range(3)], 1); kisa = np.full(len(v), 1.)
    for k in range(3): np.minimum.at(kisa, t[:, k], e[:, k]); np.minimum.at(kisa, t[:, (k + 1) % 3], e[:, k])
    R = np.clip(kisa * .45, *r); _, I = T.query(v, k=40); D = c[I] - v[:, None]; L = np.linalg.norm(D, axis=2); N = np.zeros((len(t), 3, 3)); mer = v[t].mean(1); ince = alan / np.maximum(e.max(1), 1e-9)
    for k in range(3):
        i = t[:, k]; q = birim(mer - v[i]); w = A[I[i]] * np.exp(-(L[i] / R[i][:, None]) ** 2) * np.clip((kn[I[i]] * fn[:, None]).sum(2), 0, 1) ** us * (.08 + np.clip((D[i] * q[:, None]).sum(2) / np.maximum(L[i], 1e-9), 0, 1)); s = (kn[I[i]] * w[:, :, None]).sum(1); z = np.linalg.norm(s, axis=1); N[:, k] = np.where(z[:, None] > 1e-14, birim(s), fn)
    o = np.argsort(t.ravel(), kind='stable'); b = np.r_[0, np.flatnonzero(np.diff(t.ravel()[o])) + 1, t.size]; C, out = N.reshape(-1, 3), np.zeros((t.size, 3)); fa, inc = np.repeat(alan, 3), np.repeat(ince, 3); ca, cd = np.cos(np.radians(aci)), np.cos(np.radians(62))
    for s, f in zip(b[:-1], b[1:]):
        j = o[s:f]; n = C[j]; d = n @ n.T; m = len(j); bag = d > ca
        if dar: y = inc[j] < dar; bag |= (d > cd) & (y[:, None] != y[None])
        gr = -np.ones(m, int); k = 0
        for a in range(m):
            if gr[a] >= 0: continue
            yig = [a]; gr[a] = k
            while yig:
                x = yig.pop()
                for y_ in np.flatnonzero(bag[x] & (gr < 0)): gr[y_] = k; yig.append(y_)
            k += 1
        for a in range(k): q = gr == a; w = fa[j[q]] * (np.where(inc[j[q]] < dar, .02, 1) if dar else 1); out[j[q]] = birim((n[q] * w[:, None]).sum(0)[None])
    bad = (out * np.repeat(fn, 3, 0)).sum(1) < .15; out[bad] = np.repeat(fn, 3, 0)[bad]; return v[t].reshape(-1, 3), out
def gorunen(v, t, engel=(), isin=40, tohum=2, alt=-.45):
    """Üçgenin dışarıdan görünme payı (0..1). Aşağıdan bakış (yön y < alt) sayılmaz: oyunda da mağaza resminde de olmaz. engel: [(v, t)] içeriyi kapatan ağlar. Yarım ağ aynasıyla birlikte sınanır."""
    import trimesh
    from trimesh.ray.ray_pyembree import RayMeshIntersector
    V, F, k = [v, v * [-1, 1, 1]], [t, t[:, ::-1] + len(v)], 2 * len(v)
    for a, b in engel: V.append(a); F.append(np.asarray(b) + k); k += len(a)
    I = RayMeshIntersector(trimesh.Trimesh(np.vstack(V), np.vstack(F), process=False), scale_to_box=False); n = birim(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])); o = v[t].mean(1) + n * 2e-4; g = np.random.default_rng(tohum); s = np.zeros(len(t))
    for _ in range(isin): d = birim(n + birim(g.normal(size=n.shape)) * .97); k = d[:, 1] > alt; s[k] += ~I.intersects_any(o[k], d[k])
    return s / isin
def ayna(v, n, t, m):
    """Yarım ağ (köşeleri üçgen başına ayrı) -> bütün ağ; aynı yer, yön ve malzemedeki köşeler birleşir."""
    s = np.array([-1, 1, 1]); V, N, M = np.vstack([v, v * s]), np.vstack([n, n * s]), np.r_[m, m]; T = np.vstack([t, t[:, ::-1] + len(v)]); o = np.abs(V[:, 0]) < 1e-9; N[o, 0] = 0; N = birim(N); q = np.column_stack([np.round(V * 1e6), np.round(N * 200), M]).astype(np.int64); _, f, i = np.unique(q, axis=0, return_index=True, return_inverse=True); return V[f], N[f], i.reshape(-1)[T], M[f]


# ---------------------------------------------------------------- hepsi bir arada
def icinde(g, iz=.0004):
    """Boya sınaması: oyuğun tabanı da duvarı da içeride sayılır (nokta yüzün baktığı yana, oyuğun içine iz kadar kayar); kenarda tırtık olmaz."""
    return lambda p, n: g(p + n * iz) < 0
def yont(f, lo, hi, h, hedef, renk=(), kes=(), etiket=('govde',), ilk=24000, aci=32, dar=0., ozel=None, engel=(), oy=()):
    """Alanı yontup bütün (iki yanlı) sade ağ döner: köşe, normal, üçgen, köşe başına etiket sırası.
    renk: [(etiket adı, sınama(yer, yön) -> doğru/yanlış)], sonraki öncekini ezer; kes: sınırın geçtiği alanlar (g = 0 çizgisi ağa işlenir). hedef: iki yanın üçgen sayısı. ozel(yer) -> 0..1: önem çarpanı. engel: içeriyi kapatan ağlar (arkasında kalan yüz atılır). oy: sade ağa kazınan çokgenler (kazi)."""
    v, t = kontur(f, lo, hi, h); m = np.zeros(len(t), np.int64)
    for g in kes: v, t, m = bol(v, t, g, m)
    c = v[t].mean(1); n = birim(_egim(f, c, 3e-4)); gn = birim(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])); k = (n * gn).sum(1) < .3; n[k] = gn[k]; m[:] = 0
    for ad, s in renk: m[np.asarray(s(c, n))] = etiket.index(ad)
    m = ada(v, t, m); a, b, l = sade(v, t, m, ilk) if len(t) > ilk else (v, t, m); w = gorunen(a, b, engel); g = w > 0
    for _ in range(3): q = np.zeros(len(a), bool); q[b[g].ravel()] = True; g = q[b].any(1)  # sınır tırtıklı kalmasın
    a, b, l, w = *derle(a, b[g]), l[g], w[g]; w = np.clip(.05 + 1.5 * w, 0, 1) * (1 if ozel is None else ozel(a[b].mean(1))); a, b, l = sade(a, b, l, hedef // 2, w); b = cevir(a, b, l, v, t, n); a, b, l = kazi(a, b, l, oy, etiket) if len(oy) else (a, b, l); V, N = yonler(a, b, v, t, n, aci=aci, dar=dar); return ayna(V, N, np.arange(len(V)).reshape(-1, 3), np.repeat(l, 3))
