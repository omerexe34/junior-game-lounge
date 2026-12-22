"""Kumaş: gövdeden kalıp çıkarma, sürüş duruşunda fizik benzetimi (Blender), kırışıkların bağlama uzayına taşınması, uv açılımı ve kırışık normal haritası.

Akış (örnek: gear/forma.py): shell -> subdivide -> settle (benzetim) -> weights -> unwrap -> lip -> soft.SPart.
Kumaş 'atak' duruşunda biçimlenir ve ters deriyle bağlama uzayına yazılır: oyunda o duruşta birebir benzetimdeki gibi görünür.
"""
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.sparse import coo_matrix, diags, csr_matrix
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
from .mesh import unit
from . import body as B


# ---------------------------------------------------------------- ağ yardımcıları (dörtgen ya da üçgen yüzler)
def edges(F):
    k = F.shape[1]; e = np.sort(np.vstack([F[:, [i, (i + 1) % k]] for i in range(k)]), 1); u, inv, n = np.unique(e, axis=0, return_inverse=True, return_counts=True); return u, inv.reshape(-1), n
def compact(V, F, *extra):
    """Kullanılmayan köşeleri atar. -> V, F, eski numaralar, ek diziler"""
    u, i = np.unique(F, return_inverse=True); return (V[u], i.reshape(F.shape), u) + tuple(e[u] for e in extra)
def biggest(F, m):
    """Yüz maskesinin en büyük bağlı parçası."""
    from scipy.sparse.csgraph import connected_components
    i = np.where(m)[0]; f = F[i]; n = F.max() + 1; k = F.shape[1]; g = coo_matrix((np.ones(len(f) * k), (np.repeat(np.arange(len(f)), k), f.ravel())), shape=(len(f), n)).tocsr(); l = connected_components(g @ g.T, directed=False)[1]; o = np.zeros(len(F), bool); o[i[l == np.bincount(l).argmax()]] = True; return o
def laplace(F, n):
    e, _, _ = edges(F); A = coo_matrix((np.ones(len(e) * 2), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(n, n)).tocsr(); d = np.asarray(A.sum(1)).ravel(); return diags(1 / np.maximum(d, 1)) @ A
def relax(X, F, it=10, k=0.5, fix=None, keep=0.0):
    """Komşu ortalamasına çeker. fix: yerinde kalan köşeler. keep: 0..1 taubin geri itmesi (hacim korunur)."""
    L = laplace(F, len(X)); Y = X.copy()
    for _ in range(it):
        D = L @ Y - Y; Y = Y + k * D
        if keep: D = L @ Y - Y; Y = Y - k * keep * D
        if fix is not None: Y[fix] = X[fix]
    return Y
def loops(F):
    """Açık kenar halkaları: sıralı köşe listeleri."""
    k = F.shape[1]; H = np.vstack([F[:, [i, (i + 1) % k]] for i in range(k)]); s = set(map(tuple, H)); nx = {a: b for a, b in H if (b, a) not in s}; out = []
    while nx:
        a = next(iter(nx)); L = [a]
        while nx.get(L[-1]) is not None:
            b = nx.pop(L[-1])
            if b == L[0]: break
            L.append(b)
        out.append(np.array(L))
    return out
def subdivide(V, F, *att, n=1, k=0.5):
    """Dörtgenleri böler; yeni köşeler komşularına hafifçe yaklaşır (Catmull-Clark benzeri). att: köşe başına ek diziler."""
    for _ in range(n):
        e, inv, _ = edges(F); nv, ne, nf = len(V), len(e), len(F); q = F.shape[1]; ei = inv.reshape(q, nf).T + nv; fi = np.arange(nf) + nv + ne; up = lambda A: np.concatenate([A, A[e].mean(1), A[F].mean(1)]) if np.issubdtype(A.dtype, np.floating) else np.concatenate([A, A[e[:, 0]], A[F[:, 0]]])
        V, att = up(V), [up(a) for a in att]; F = np.vstack([np.stack([F[:, i], ei[:, i], fi, ei[:, i - 1]], 1) for i in range(q)]); b = np.unique(np.concatenate(loops(F))) if len(loops(F)) else None; V = relax(V, F, 1, k, fix=b)
    return (V, F, *att)


class Surface:
    """Üçgen ağa en yakın nokta, içeride mi, nitelik taşıma."""
    def __init__(self, V, T): import trimesh; self.V, self.T = V, T; self.m = trimesh.Trimesh(V, T, process=False); self.N = B.normals(V, T); self.tree = cKDTree(V[T].mean(1))
    def near(self, P, k=12):
        """-> en yakın nokta, üçgen, barisentrik, işaretli uzaklık (dışarısı +)."""
        _, c = self.tree.query(P, k=k); V, T = self.V, self.T; best = np.full(len(P), 1e9); tri = np.zeros(len(P), int); bar = np.zeros((len(P), 3))
        for j in range(k):
            t = c[:, j]; a, b, d = V[T[t, 0]], V[T[t, 1]], V[T[t, 2]]; w = _closest(P, a, b, d); q = a * w[:, :1] + b * w[:, 1:2] + d * w[:, 2:]; r = ((P - q) ** 2).sum(1); m = r < best; best[m] = r[m]; tri[m] = t[m]; bar[m] = w[m]
        Q = (V[T[tri]] * bar[:, :, None]).sum(1); n = (self.N[T[tri]] * bar[:, :, None]).sum(1); return Q, tri, bar, np.sqrt(best) * np.where(((P - Q) * n).sum(1) >= 0, 1, -1)
    def carry(self, A, tri, bar): return (A[self.T[tri]] * bar.reshape(bar.shape + (1,) * (A.ndim - 1))).sum(1)
    def push(self, P, gap):
        """Yüzeye gap'ten yakın ya da içerideki noktaları dışarı iter."""
        Q, t, b, d = self.near(P); n = unit(self.carry(self.N, t, b)); g = np.broadcast_to(gap, d.shape); m = d < g; P = P.copy(); P[m] = Q[m] + n[m] * g[m, None]; return P


def _closest(p, a, b, c):
    """Üçgendeki en yakın noktanın barisentrik katsayıları (vektörel)."""
    ab, ac, ap = b - a, c - a, p - a; d1, d2 = (ab * ap).sum(1), (ac * ap).sum(1); bp = p - b; d3, d4 = (ab * bp).sum(1), (ac * bp).sum(1); cp = p - c; d5, d6 = (ab * cp).sum(1), (ac * cp).sum(1); va, vb, vc = d3 * d6 - d5 * d4, d5 * d2 - d1 * d6, d1 * d4 - d3 * d2
    s = np.maximum(va + vb + vc, 1e-20); w = np.stack([va / s, vb / s, vc / s], 1); f = lambda x, y: np.clip(x / np.where(np.abs(y) < 1e-20, 1e-20, y), 0, 1)
    m = (vc <= 0) & (d1 >= 0) & (d3 <= 0); t = f(d1, d1 - d3); w[m] = np.stack([1 - t, t, 0 * t], 1)[m]; m = (vb <= 0) & (d2 >= 0) & (d6 <= 0); t = f(d2, d2 - d6); w[m] = np.stack([1 - t, 0 * t, t], 1)[m]; m = (va <= 0) & (d4 - d3 >= 0) & (d5 - d6 >= 0); t = f(d4 - d3, (d4 - d3) + (d5 - d6)); w[m] = np.stack([0 * t, 1 - t, t], 1)[m]
    w[(d1 <= 0) & (d2 <= 0)] = [1, 0, 0]; w[(d3 >= 0) & (d4 <= d3)] = [0, 1, 0]; w[(d6 >= 0) & (d5 <= d6)] = [0, 0, 1]; return w


# ---------------------------------------------------------------- kalıp
def shell(H, mask, ease, smooth_=20, gap=0.004):
    """Gövdenin mask'li yüzlerinden bolluk payı (ease: sayı ya da köşe başına dizi, m) verilmiş açık dörtgen ağ. -> V, F, gövde köşe numaraları"""
    VB, NB = H.V, H.N; V, F, u = compact(VB, H.F[mask]); e = np.broadcast_to(ease, len(VB))[u] if np.ndim(ease) else np.full(len(V), ease); S = Surface(VB, B.tri(H.F)); X = V + NB[u] * e[:, None]; X = relax(X, F, smooth_, 0.5, keep=0.35); return S.push(X, np.maximum(gap, e * 0.55)), F, u


def weights(H, X, it=12, F=None):
    """Kumaş ağırlıkları: gövdenin en yakın noktasından alınır, kumaş üstünde yumuşatılır."""
    S = Surface(H.V, B.tri(H.F)); _, t, b, _ = S.near(X); W = S.carry(H.W, t, b)
    if F is not None: W = relax(W, F, it, 0.6)
    return W / W.sum(1, keepdims=True)


def unfold(X, F, it=3, a=.25, b=-.35, body=None, gap=.003):
    """Keskin plileri açar: komşu yüzlerin normalleri arasındaki açı büyüdükçe köşe, çevresinin yumuşatılmış haline yaklaşır. a, b: normal çarpımının başladığı ve tam etki ettiği değer. body: Surface; gövdeye girmez."""
    T = B.tri(F); E = {}
    for i, t in enumerate(T):
        for p, q in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])): E.setdefault((min(p, q), max(p, q)), []).append(i)
    k = np.array([(p, q, *f) for (p, q), f in E.items() if len(f) == 2]); rim = np.unique([i for (p, q), f in E.items() if len(f) == 1 for i in (p, q)]).astype(int)
    for _ in range(it):
        n = B.unit(np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]) + 1e-20); d = (n[k[:, 2]] * n[k[:, 3]]).sum(1); m = np.ones(len(X)); np.minimum.at(m, k[:, 0], d); np.minimum.at(m, k[:, 1], d); w = B.smooth(a, b, m)
        for _ in range(3): w[rim] = 0; r = w.copy(); np.maximum.at(r, k[:, 0], w[k[:, 1]] * .8); np.maximum.at(r, k[:, 1], w[k[:, 0]] * .8); w = r
        w[rim] = 0; X = X + (relax(X, F, 24, .6) - X) * w[:, None]
        if body is not None: X = body.push(X, gap)
    return X


# ---------------------------------------------------------------- benzetim
def settle(rest, start, F, body, frames=60, pin=None, stiff=12.0, bend=0.4, mass=0.22, gap=0.004, damp=6.0, gravity=1.0, self_hit=True, quality=6, shrink=0.0, move=None, pressure=0.0, friction=8.0, log=0):
    """rest: kalıbın dinlenme biçimi, start: duruşa taşınmış başlangıç, body: (v, tri) çarpışan gövde. pin: köşe başına 0..1 sabitleme. move: (v0) gövdenin başlangıç hali;
    verilirse gövde ilk karelerde v0 -> v'ye gider ve kumaşı doğal çeker. -> yerleşmiş köşeler"""
    import bpy, time
    t = time.time(); bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.frame_start, sc.frame_end = 1, frames; sc.gravity = (0, 0, -9.81 * gravity); Z = lambda a: np.stack([a[:, 0], -a[:, 2], a[:, 1]], 1)  # y yukarı -> z yukarı
    def obj(name, v, f): m = bpy.data.meshes.new(name); m.from_pydata(Z(v).tolist(), [], f.tolist()); o = bpy.data.objects.new(name, m); sc.collection.objects.link(o); return o
    bv, bt = body; bo = obj('govde', bv if move is None else move, bt)
    if move is not None:
        bo.shape_key_add(name='a'); k = bo.shape_key_add(name='b'); k.data.foreach_set('co', Z(bv).ravel()); k.value = 0; k.keyframe_insert('value', frame=1); k.value = 1; k.keyframe_insert('value', frame=int(frames * 0.45))
    bo.modifiers.new('c', 'COLLISION'); bo.collision.thickness_outer = 0.001; bo.collision.cloth_friction = friction; co = obj('kumas', start, F); co.shape_key_add(name='bas'); r = co.shape_key_add(name='dinlenme'); r.data.foreach_set('co', Z(rest).ravel())
    m = co.modifiers.new('k', 'CLOTH'); s = m.settings; s.quality = quality; s.mass = mass * 0.01 if False else mass; s.air_damping = 1.0; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * 0.35; s.bending_stiffness = bend; s.tension_damping = s.compression_damping = s.shear_damping = damp; s.bending_damping = 0.6; s.rest_shape_key = r; s.shrink_min = shrink
    if pressure: s.use_pressure = True; s.uniform_pressure_force = pressure
    if pin is not None: g = co.vertex_groups.new(name='pin'); [g.add([int(i)], float(w), 'REPLACE') for i, w in enumerate(pin) if w > 0]; s.vertex_group_mass = 'pin'; s.pin_stiffness = 1.0
    c = m.collision_settings; c.use_collision = True; c.collision_quality = 3; c.distance_min = gap; c.use_self_collision = self_hit; c.self_distance_min = 0.0035; c.self_friction = 5; m.point_cache.frame_start, m.point_cache.frame_end = 1, frames
    for f in range(1, frames + 1):
        sc.frame_set(f)
        if log and f % log == 0: print(f'   kare {f}/{frames} {time.time() - t:.0f} sn', flush=True)
    o = co.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = o.to_mesh(); a = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', a); a = a.reshape(-1, 3); o.to_mesh_clear(); return np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)


# ---------------------------------------------------------------- uv
def islands(F, cut):
    """cut: dikiş kenarları kümesi {(a, b)} (a < b). -> yüz başına ada numarası"""
    k = F.shape[1]; e, inv, n = edges(F); nf = len(F); cutset = set(map(tuple, np.sort(np.asarray(list(cut)).reshape(-1, 2), 1))) if len(cut) else set(); fi = np.tile(np.arange(nf), k); o = np.argsort(inv, kind='stable'); a = inv[o]; same = np.where(a[1:] == a[:-1])[0]; p, q = fi[o[same]], fi[o[same + 1]]; ok = np.array([tuple(e[i]) not in cutset for i in a[same]], bool)
    from scipy.sparse.csgraph import connected_components
    return connected_components(coo_matrix((np.ones(ok.sum()), (p[ok], q[ok])), shape=(nf, nf)), directed=False)[1]
def lscm(V, F, pins):
    """Açı koruyan açılım. pins: {köşe: (u, v)} en az iki. -> uv (metre ölçeğinde)"""
    T = B.tri(F); n = len(V); a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; x = unit(b - a); nn = unit(np.cross(b - a, c - a)); y = np.cross(nn, x); p = np.stack([np.zeros((len(T), 2)), np.stack([np.linalg.norm(b - a, axis=1), np.zeros(len(T))], 1), np.stack([((c - a) * x).sum(1), ((c - a) * y).sum(1)], 1)], 1); A2 = np.sqrt(np.maximum(p[:, 1, 0] * p[:, 2, 1], 1e-14))
    W = np.stack([p[:, 2] - p[:, 1], p[:, 0] - p[:, 2], p[:, 1] - p[:, 0]], 1) / A2[:, None, None]; r = np.repeat(np.arange(len(T)), 3); j = T.ravel(); re, im = W[:, :, 0].ravel(), W[:, :, 1].ravel(); m = len(T); M = coo_matrix((np.r_[re, -im, im, re], (np.r_[r, r, r + m, r + m], np.r_[j, j + n, j, j + n])), shape=(2 * m, 2 * n)).tocsr()
    k = np.array(list(pins)); val = np.array([pins[i] for i in k], float); fx = np.r_[k, k + n]; free = np.setdiff1d(np.arange(2 * n), fx); rhs = -M[:, fx] @ np.r_[val[:, 0], val[:, 1]]; Mf = M[:, free]; s = splu((Mf.T @ Mf + 1e-10 * diags(np.ones(len(free)))).tocsc()).solve(Mf.T @ rhs); out = np.zeros(2 * n); out[free] = s; out[fx] = np.r_[val[:, 0], val[:, 1]]; return np.stack([out[:n], out[n:]], 1)
def grads(V, T, uv, N):
    """Köşe başına uv'nin yüzeydeki değişim yönleri (three.js getTangentFrame ile aynı tanım). -> Tan, Bit (N'e dik, ortak ölçekli)"""
    a, b, c = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]; q0, q1 = b - a, c - a; s0, s1 = uv[T[:, 1]] - uv[T[:, 0]], uv[T[:, 2]] - uv[T[:, 0]]; Tn, Bn = np.zeros_like(V), np.zeros_like(V); fn = np.cross(q0, q1)
    p1, p0 = np.cross(q1, fn), np.cross(fn, q0); d = np.maximum((fn * fn).sum(1), 1e-20)[:, None]; gt, gb = (p1 * s0[:, :1] + p0 * s1[:, :1]) / d, (p1 * s0[:, 1:] + p0 * s1[:, 1:]) / d; ar = np.sqrt(d) * 0.5
    for k in range(3): np.add.at(Tn, T[:, k], gt * ar); np.add.at(Bn, T[:, k], gb * ar)
    Tn -= N * (Tn * N).sum(1)[:, None]; Bn -= N * (Bn * N).sum(1)[:, None]; m = np.sqrt(np.maximum((Tn ** 2).sum(1), (Bn ** 2).sum(1)))[:, None] + 1e-20; return Tn / m, Bn / m
def raster(uv, T, size):
    """uv uzayında üçgen rasterı. size: (g, y). -> yüz numarası (−1 boş), barisentrik; satır 0 = v 1 (resim üstü)"""
    w, h = size; tri = np.full((h, w), -1); bar = np.zeros((h, w, 3)); P = np.stack([uv[:, 0] * w - 0.5, (1 - uv[:, 1]) * h - 0.5], 1)
    for t, (i, j, k) in enumerate(T):
        a, b, c = P[i], P[j], P[k]; lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int), 0); hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, [w, h])
        if (hi <= lo).any(): continue
        x, y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
        if abs(d) < 1e-12: continue
        u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d; v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; m = (u >= -1e-4) & (v >= -1e-4) & (u + v <= 1.0001); tri[y[m], x[m]] = t; bar[y[m], x[m]] = np.stack([1 - u - v, u, v], -1)[m]
    return tri, bar
def fill(img, mask, n=12):
    """Boş pikselleri kenardan taşırarak doldurur (mip'te sızma olmasın)."""
    from scipy.ndimage import distance_transform_edt
    d, (y, x) = distance_transform_edt(~mask, return_indices=True); return img[y, x]
def normal_map(V, T, uv, Nhi, Nlo, size, path=None, strength=1.0, quality=82, detail=None, limit=1.3, blur=.8):
    """Kırışık haritası: ayrıntılı normalin yumuşak normale göre teğet uzay karşılığı. detail(u, v piksel ızgarası) -> (dx, dy) ek dokuma. -> resim dizisi"""
    Tn, Bn = grads(V, T, uv, Nlo); tri, bar = raster(uv, T, size); m = tri >= 0; f = T[tri[m]]; w = bar[m][:, :, None]; g = lambda A: (A[f] * w).sum(1); n, z, t, b = unit(g(Nhi)), unit(g(Nlo)), g(Tn), g(Bn); G = np.stack([(t * t).sum(1), (t * b).sum(1), (b * b).sum(1)], 1); a, c = (n * t).sum(1), (n * b).sum(1); d = np.maximum(G[:, 0] * G[:, 2] - G[:, 1] ** 2, 1e-9); x, y = (a * G[:, 2] - c * G[:, 1]) / d, (c * G[:, 0] - a * G[:, 1]) / d; o = np.stack([x * strength, y * strength, np.maximum((n * z).sum(1), 0.08)], 1)
    o = unit(o); r = np.linalg.norm(o[:, :2], axis=1); t = r / np.maximum(o[:, 2], .02); o = np.column_stack([o[:, :2] / np.maximum(r, 1e-9)[:, None] * (t / (1 + t / limit))[:, None], np.ones(len(o))]); img = np.zeros((size[1], size[0], 3)); img[..., 2] = 1; img[m] = unit(o)  # eğim yumuşak sınırlı: ters dönen cepler kara leke olmaz
    if blur: img = fill(img, m); img = unit(np.stack([gaussian_filter(img[..., i], blur) for i in range(3)], -1))
    if detail is not None: dx, dy = detail(*np.meshgrid(np.arange(size[0]), np.arange(size[1]))); img[..., 0] += dx; img[..., 1] += dy; img = unit(img)
    img = fill(img, m); q = np.clip(np.round(img * 127.5 + 127.5), 0, 255).astype(np.uint8)
    if path: from PIL import Image; Image.fromarray(q).save(path, quality=quality, method=6)
    return q


# ---------------------------------------------------------------- kesim ve biçim
def diffuse(F, n, at, val, reach=8, zero=None):
    """at köşelerindeki yer değiştirmeyi (val) komşulara yumuşakça dağıtır; reach: kaç halka öteye. zero: hareketsiz köşeler. -> (n, 3)"""
    D = np.zeros((n, 3)); D[at] = val; L = laplace(F, n)
    for _ in range(reach * 2):
        D = 0.97 * (L @ D); D[at] = val
        if zero is not None: D[zero] = 0
    return D
def hemline(X, F, loop, p, nrm, reach=10, axis=None):
    """Kenar halkasını p noktasından geçen, normali nrm olan düzleme oturtur; komşular yumuşakça izler. axis: kaydırma yönü (yoksa nrm)."""
    nrm = unit(np.asarray(nrm, float)); ax = nrm if axis is None else unit(np.asarray(axis, float)); d = ((np.asarray(p) - X[loop]) @ nrm) / (ax @ nrm); D = diffuse(F, len(X), loop, d[:, None] * ax, reach); return X + D
class Base:
    """Giysi kalıbı ve çarpışma için sadeleşmiş gövde: göğüs ucu ve göbek deliğinin sık halkaları düz dörtgenlerle kapanır, kas araları yumuşar. V, N, F, W, region, rig (bağlama uzayı, metre)."""
    def __init__(self, H, it=8):
        self.rig = R = H.rig; F, V, W = H.F, H.V, H.W; body = np.clip(W[:, [R(n) for n in ('pelvis', 'spine', 'chest')]].sum(1) + sum(W[:, R(n, s)] for n in ('clav', 'hip', 'shoulder') for s in (0, 1)), 0, 1); e = edges(F)[0]; l = np.linalg.norm(V[e[:, 0]] - V[e[:, 1]], axis=1); d = np.bincount(np.r_[e[:, 0], e[:, 1]], np.r_[l, l], len(V)) / np.maximum(np.bincount(np.r_[e[:, 0], e[:, 1]], minlength=len(V)), 1)
        m = (body > .9) & (H.region < 250) & (d < .5 * np.median(d[(body > .9) & (H.region < 250)])) & (V[:, 1] > 1.0) & (V[:, 2] > .05); cut = m[F].any(1); keep = F[~cut]; V, W, reg = V.copy(), W, H.region; seen = set(np.unique(F[cut]).tolist()); new = []
        for L in loops(keep):
            if len(L) > 40 or not set(L.tolist()) <= seen: continue
            L = L[::-1]; n = len(L); c = V[L].mean(0); r = np.linalg.norm(V[L] - c, axis=1).mean(); k = max(1, int(round(r / .011))); ring = L
            for i in range(1, k): t = i / k; q = np.arange(len(V), len(V) + n); V = np.vstack([V, V[L] * (1 - t) + c * t]); W = np.vstack([W, W[L]]); reg = np.r_[reg, reg[L]]; new.append(np.stack([ring, np.roll(ring, -1), np.roll(q, -1), q], 1)); ring = q
            q = len(V); V = np.vstack([V, c]); W = np.vstack([W, W[L].mean(0)]); reg = np.r_[reg, reg[L[0]]]; j = np.arange(0, n - 1, 2); new.append(np.stack([ring[j], ring[j + 1], ring[(j + 2) % n], np.full(len(j), q)], 1))
        self.F = np.vstack([keep] + new); self.W = W / W.sum(1, keepdims=True); self.region = reg; self.V = V; g = B.normals(V, B.tri(self.F)); f0 = np.arange(len(V)) >= len(H.V); a = relax(V, self.F, it, .5, keep=.9); far = laplace(self.F, len(V)); z = f0.astype(float)
        for _ in range(5): z = np.maximum(z, (far @ z > .02).astype(float))
        k = np.clip(np.r_[body, np.ones(len(V) - len(body))], .25, 1)[:, None]; hand = W[:, [R(x, s) for x in ('hand',) for s in (0, 1)] + [R(f'f{i}{c}', s) for i in range(4) for c in 'abc' for s in (0, 1)] + [R('t' + c, s) for c in 'abc' for s in (0, 1)] + [R('head')]].sum(1)[:, None]; self.V = V + (a - V) * k * (1 - np.clip(hand, 0, 1)); self.V = relax(self.V, self.F, 60, .5, fix=np.where(z < .5)[0]); self.N = B.normals(self.V, B.tri(self.F))
def base(H):
    if getattr(H, '_base', None) is None: H._base = Base(H)
    return H._base
def spread(X, F, it=120, k=.5):
    """Köşeleri yüzey üstünde eşit dağıtır (gövde ağındaki sık bölgeler seyrelir): kumaş her yerde aynı davranır."""
    S = Surface(X, B.tri(F)); L = laplace(F, len(X)); lp = loops(F); fix = np.unique(np.concatenate(lp)) if lp else np.zeros(0, int); Y = X.copy(); T = B.tri(F)
    for i in range(it):
        if i % 10 == 0: N = B.normals(Y, T)
        D = L @ Y - Y; D -= N * (D * N).sum(1)[:, None]; D[fix] = 0; Y = Y + k * D
        if i % 20 == 19: Q, t, b, _ = S.near(Y); Y = np.where(np.isin(np.arange(len(Y)), fix)[:, None], Y, Q)
    return Y
def snap(X, F, pid, fns, it=4):
    """Pano sınırlarını düz dikiş çizgisine oturtur. fns: (pano a, pano b) -> f(noktalar) işaretli uzaklık (m). Sınır köşeleri yüzey boyunca f = 0'a kayar."""
    e, inv, n = edges(F); k = F.shape[1]; fi = np.tile(np.arange(len(F)), k); o = np.argsort(inv, kind='stable'); a = inv[o]; same = np.where(a[1:] == a[:-1])[0]; p, q = pid[fi[o[same]]], pid[fi[o[same + 1]]]; T = B.tri(F)
    for (i, j), f in fns.items():
        m = ((p == i) & (q == j)) | ((p == j) & (q == i)); v = np.unique(e[a[same][m]])
        if not len(v): continue
        for _ in range(it): N = B.normals(X, T)[v]; h = 1e-4; g = np.stack([(f(X[v] + np.eye(3)[c] * h) - f(X[v] - np.eye(3)[c] * h)) / (2 * h) for c in range(3)], 1); g -= N * (g * N).sum(1)[:, None]; d = -f(X[v]) / np.maximum((g * g).sum(1), .2); D = diffuse(F, len(X), v, g * np.clip(d, -.02, .02)[:, None], 3); X = X + D
    return X
def curve_smooth(X, loop, it=6, k=.5):
    """Kapalı kenar eğrisini yumuşatır (yerinde değiştirir)."""
    P = X[loop].copy()
    for _ in range(it): P += k * ((np.roll(P, 1, 0) + np.roll(P, -1, 0)) / 2 - P)
    X[loop] = P; return X
class Tube:
    """Eksen çizgisi çevresinde kutupsal koordinat: s (uzunluk), a (açı, 0 = ref yönü), r (yarıçap)."""
    def __init__(self, pts, ref): self.p = np.asarray(pts, float); d = np.diff(self.p, axis=0); self.l = np.linalg.norm(d, axis=1); self.d = d / self.l[:, None]; self.s0 = np.r_[0, np.cumsum(self.l)]; self.ref = np.asarray(ref, float)
    def to(self, P):
        t = np.stack([(P - a) @ d for a, d in zip(self.p, self.d)], 1); k = len(self.l); lo = np.where(np.arange(k) == 0, -1e9, 0); hi = np.where(np.arange(k) == k - 1, 1e9, self.l); c = np.clip(t, lo, hi); q = self.p[:-1] + self.d * c[:, :, None]; e = np.linalg.norm(P[:, None] - q, axis=2); i = e.argmin(1); r = np.arange(len(P)); s = self.s0[i] + c[r, i]; x, y = self.frame(s); v = P - self.at(s); return s, np.arctan2((v * y).sum(1), (v * x).sum(1)), np.sqrt((v * x).sum(1) ** 2 + (v * y).sum(1) ** 2)
    def at(self, s): i = np.clip(np.searchsorted(self.s0, s, 'right') - 1, 0, len(self.l) - 1); return self.p[i] + self.d[i] * (s - self.s0[i])[:, None]
    def frame(self, s):
        m = (self.s0[:-1] + self.s0[1:]) / 2; d = unit(np.stack([np.interp(s, m, self.d[:, k]) for k in range(3)], 1)) if len(m) > 1 else np.tile(self.d[0], (len(s), 1)); x = unit(self.ref - d * (d @ self.ref)[:, None]); return x, np.cross(d, x)
    def back(self, s, a, r): x, y = self.frame(s); return self.at(s) + (x * np.cos(a)[:, None] + y * np.sin(a)[:, None]) * r[:, None]
def boxy(X, tube, use, s0, s1, slack=1.0, nb=48, na=36, flare=0.0):
    """Tüpün s0..s1 arasındaki yarıçapını boyca iç bükey zarfa çeker: kumaş göğüsten kalçaya, omuzdan bileğe düz iner. use: 0..1 karışım (köşe başına)."""
    s, a, r = tube.to(X); from scipy.spatial import cKDTree as K; gs, ga = np.linspace(s0, s1, nb), np.linspace(-np.pi, np.pi, na, endpoint=False); inside = (use > .02) & (s > s0 - .03) & (s < s1 + .03); q = np.c_[s[inside], np.cos(a[inside]) * .09, np.sin(a[inside]) * .09]; tr = K(q); G, A = np.meshgrid(gs, ga, indexing='ij'); d, i = tr.query(np.c_[G.ravel(), np.cos(A.ravel()) * .09, np.sin(A.ravel()) * .09], k=4); w = 1 / (d + .002); R = ((r[inside][i] * w).sum(1) / w.sum(1)).reshape(nb, na); E = R.copy()
    for j in range(na):  # üst iç bükey zarf
        h = [0]
        for k in range(1, nb):
            while len(h) > 1 and (R[h[-1], j] - R[h[-2], j]) * (k - h[-2]) <= (R[k, j] - R[h[-2], j]) * (h[-1] - h[-2]): h.pop()
            h.append(k)
        E[:, j] = np.interp(np.arange(nb), h, R[h, j])
    E = R + (E - R) * slack; E += flare * np.linspace(0, 1, nb)[:, None]
    for _ in range(2): E = (np.roll(E, 1, 1) + 2 * E + np.roll(E, -1, 1)) / 4
    from scipy.interpolate import RegularGridInterpolator as I; f = I((gs, np.r_[ga, np.pi]), np.c_[E - R, E[:, 0] - R[:, 0]], bounds_error=False, fill_value=None); m = use > 0; D = np.zeros(len(X)); D[m] = f(np.c_[np.clip(s[m], s0, s1), np.clip(a[m], -np.pi, np.pi)]); fade = B.smooth(s0 - .05, s0 + .02, s); return X + (tube.back(s, a, r + np.maximum(D, 0)) - X) * (use * fade)[:, None]


# ---------------------------------------------------------------- pano, kenar, giyim üstü/altı
def split(V, F, pid, ang=None):
    """Panoları dikişten ayırır (köşeler çoğalır). pid: yüz başına pano. ang: yüz başına açı (-pi..pi; nan = kesik yok): boru biçimli pano +-pi çizgisinden açılır. -> V, F, eski köşe numarası, köşe panosu"""
    k = F.shape[1]; m = pid.max() + 1; side = np.zeros(len(F), int)
    if ang is not None:
        hi, lo = np.zeros((len(V), m), bool), np.zeros((len(V), m), bool); a = np.nan_to_num(ang)
        for i in range(k): hi[F[a > np.pi / 2, i], pid[a > np.pi / 2]] = True; lo[F[a < -np.pi / 2, i], pid[a < -np.pi / 2]] = True
        seam = hi & lo; key = (F * m + pid[:, None]) * 2 + (seam[F, pid[:, None]] & (a < 0)[:, None])
    else: key = (F * m + pid[:, None]) * 2
    u, i = np.unique(key, return_inverse=True); old, p = u // 2 // m, u // 2 % m; return V[old], i.reshape(F.shape), old, p
def unwrap(rest, F, pid, boxes, up, scale=None):
    """Her panoyu dinlenme biçiminden açar ve atlas kutusuna yerleştirir. boxes: pano -> (x, y, g, y) 0..1 (sol alt köşe), up: pano -> dünyada resmin yukarısı (3 vektör) ve sağ ipucu.
    scale: metre -> atlas birimi (u, v); verilmezse kutuya orantılı sığdırır. -> uv, pano bilgisi"""
    uv = np.zeros((len(rest), 2)); info = {}
    for q, (x, y, w, h) in boxes.items():
        V, f, old = compact(rest, F[pid == q]); u3, r3 = (np.asarray(a, float) for a in up[q]); t = V @ u3; a, b = t.argmin(), t.argmax(); st = lscm(V, f, {a: (0, 0), b: (0, float(np.linalg.norm(V[b] - V[a])))}); T = B.tri(f)
        A = lambda z: np.cross(z[T[:, 1]] - z[T[:, 0]], z[T[:, 2]] - z[T[:, 0]]); area = np.linalg.norm(A(V), axis=1).sum() / 2; e1, e2 = st[T[:, 1]] - st[T[:, 0]], st[T[:, 2]] - st[T[:, 0]]; a2 = e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]; st *= np.sqrt(area / (np.abs(a2).sum() / 2))
        c = st - st.mean(0); M = np.linalg.lstsq(c, np.c_[(V - V.mean(0)) @ r3, (V - V.mean(0)) @ u3], rcond=None)[0]; ang = np.arctan2(M[0, 1] - M[1, 0], M[0, 0] + M[1, 1]); R = np.array([[np.cos(ang), np.sin(ang)], [-np.sin(ang), np.cos(ang)]]); c = c @ R; flip = np.sign(a2.sum())
        lo, hi = c.min(0), c.max(0); s = scale or min(w / (hi - lo)[0], h / (hi - lo)[1]); s = np.broadcast_to(np.asarray(s, float), (2,)); uv[old] = (c - (lo + hi) / 2) * s + [x + w / 2, y + h / 2]; info[q] = {'boy': (hi - lo).round(4).tolist(), 'olcek': s.round(4).tolist(), 'cevrik': bool(flip < 0)}
    return uv, info
def inward(F, loop, n, V):
    """Kenar halkasından içeri doğru n sıra köşe: (n + 1, m). Dörtgen ağda karşı komşuya yürür."""
    k = F.shape[1]; nb, fs = {}, {}
    for f in F[np.isin(F, np.unique(F[np.isin(F, loop).any(1)])).any(1)] if n < 3 else F:
        for i in range(k): a = f[i]; nb.setdefault(a, set()).update((f[i - 1], f[(i + 1) % k])); fs.setdefault(a, []).append(set(f))
    on = set(loop.tolist()); rows = [loop]; prev = None; cur = []
    for v in loop: c = [u for u in nb[v] if u not in on]; cur.append(c[0] if c else v)
    e = V[np.array(cur)] - V[loop]; rows.append(np.array(cur)); prev = loop
    for _ in range(n - 1):
        nx = []
        for p, v in zip(prev, rows[-1]):
            near = set().union(*[q for q in fs.get(v, []) if p in q]) if p != v else {v}; c = [u for u in nb.get(v, ()) if u not in near and u not in on]; d = V[v] - V[p]
            if not c: c = [u for u in nb.get(v, ()) if u != p and u not in on] or [v]
            nx.append(max(c, key=lambda u: (V[u] - V[v]) @ d))
        prev = rows[-1]; rows.append(np.array(nx))
    return np.array(rows)
def lip(V, N, F, loop, rows=4, thick=.0012, att=()):
    """Kenarı içe kıvırır: yuvarlak ağız ve kumaşın iç yüzünü izleyen rows sıralık şerit (açıklıktan bakınca kumaşın kalınlığı ve içi görünür). att: köşe başına taşınacak diziler. -> V, N, tri, att"""
    R = inward(F, loop, rows, V); n = len(loop); P, Q = V[loop], N[loop]; inn = unit(relax_loop(V[R[1]] - P)); L = [(P, unit(Q - inn * .3), loop), (P - inn * thick * .7 - Q * thick * .5, -inn, loop)] + [(V[r] - N[r] * thick * (1 + .25 * i), unit(-N[r] - inn * (.4 if i == 0 else 0)), r) for i, r in enumerate(R)]
    v = np.vstack([l[0] for l in L]); nn = np.vstack([l[1] for l in L]); j = np.arange(n); jn = (j + 1) % n; T = np.vstack([np.vstack([np.stack([r * n + j, (r + 1) * n + j, r * n + jn], 1), np.stack([r * n + jn, (r + 1) * n + j, (r + 1) * n + jn], 1)]) for r in range(len(L) - 1)]); T = T[(np.abs(np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]])).sum(1) > 1e-10)]; g = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); f = (g * nn[T].sum(1)).sum(1) < 0; T[f] = T[f][:, ::-1]; return v, nn, T, [np.concatenate([a[loop]] * 3 + [a[r] for r in R[1:]]) for a in att]
def band(V, N, F, loop, body=None, height=.016, thick=.0013, gap=.0035, lean=.35, n=5, m=96, att=()):
    """Kenara dikilen fitilli şerit (yaka, manşet): kumaşın devamı yönünde yükselir, içe hafif yatar. body: (v, tri) verilirse gövdeden gap kadar uzakta tutulur. -> V, N, tri, uv (u: çevre metre, v: 0 dip .. 1 ağız), att"""
    P, Q = V[loop], N[loop]; R = inward(F, loop, 2, V); out = unit(relax_loop(P - V[R[2]], 6)); out = unit(out - Q * (out * Q).sum(1)[:, None]); c = P.mean(0); s = np.r_[0, np.cumsum(np.linalg.norm(np.roll(P, -1, 0) - P, axis=1))]; g = lambda A: np.stack([np.interp(np.linspace(0, s[-1], m, endpoint=False), s, np.r_[A[:, k], A[:1, k]]) for k in range(A.shape[1])], 1); P0, O, Q0 = g(P), unit(g(out)), unit(g(Q)); P0 = relax_loop(P0, 4); O = unit(relax_loop(O, 8)); Q0 = unit(relax_loop(Q0, 8)); mid = []
    for i in range(n):
        t = i / (n - 1); a = lean * t; d = O * np.cos(a) - Q0 * np.sin(a); mid.append((mid[-1] if mid else P0 - O * height * .22 + Q0 * thick * .8) + (d * height * 1.22 / (n - 1) if mid else 0))
    if body is not None: S = Surface(*body); mid = [relax_loop(S.push(q, gap + thick), 2) for q in mid]
    nn = [unit(np.cross(np.roll(q, -1, 0) - np.roll(q, 1, 0), (mid[min(i + 1, n - 1)] - mid[max(i - 1, 0)]))) for i, q in enumerate(mid)]; sg = 1 if sum((a * Q0).sum() for a in nn) > 0 else -1; nn = [a * sg for a in nn]; top = unit(mid[-1] - mid[-2]); rows = [(q + a * thick * (.55 if i == n - 1 else 1), a if i < n - 1 else unit(a + top), i / (n - 1)) for i, (q, a) in enumerate(zip(mid, nn))] + [(mid[-1] + top * thick * .8, top, 1.0)] + [(q - a * thick * (.55 if i == n - 1 else 1), -a if i < n - 1 else unit(top - a), i / (n - 1)) for i, (q, a) in reversed(list(enumerate(zip(mid, nn))))]
    v = np.vstack([np.vstack([r[0], r[0][:1]]) for r in rows]); nv = np.vstack([np.vstack([r[1], r[1][:1]]) for r in rows]); k = m + 1; j = np.arange(m); T = np.vstack([np.vstack([np.stack([r * k + j, (r + 1) * k + j, r * k + j + 1], 1), np.stack([r * k + j + 1, (r + 1) * k + j, (r + 1) * k + j + 1], 1)]) for r in range(len(rows) - 1)]); f = (np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]) * nv[T].sum(1)).sum(1) < 0; T[f] = T[f][:, ::-1]
    uv = np.vstack([np.stack([np.linspace(0, s[-1], k), np.full(k, r[2])], 1) for r in rows]); w = [np.vstack([np.vstack([a, a[:1]])] * len(rows)) for a in (g(np.asarray(a[loop], float).reshape(len(loop), -1)) for a in att)]; return v, nv, T, uv, w
def relax_loop(A, it=3):
    for _ in range(it): A = (np.roll(A, 1, 0) + 2 * A + np.roll(A, -1, 0)) / 4
    return A
def clampd(H, v, lo=None, hi=None, F=None, it=6, V=None):
    """Kumaşı gövdeye göre sıkıştırır/kaldırır: işaretli uzaklık lo..hi arasına çekilir (köşe başına dizi; nan = serbest). Zırhın altında ezilen ya da yeleğin üstünde kabaran forma için."""
    S = Surface(H.V if V is None else V, B.tri(H.F)); Q, t, b, d = S.near(v); n = unit(S.carry(S.N, t, b)); e = d.copy(); lo, hi = (None if a is None else np.broadcast_to(np.asarray(a, float), d.shape) for a in (lo, hi))
    if hi is not None: m = ~np.isnan(hi); e[m] = np.minimum(e[m], hi[m])
    if lo is not None: m = ~np.isnan(lo); e[m] = np.maximum(e[m], lo[m])
    D = n * (e - d)[:, None]; return v + (relax(D, F, it, .5) if F is not None else D)
