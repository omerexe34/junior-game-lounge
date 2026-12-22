"""Eldiven: elin kendi yüzeyi 1,5 mm dışarı alınıp düzleştirilir (parmak ağırlıkları gövdenin), üstüne mafsal korumaları, bileğe manşet ve cırtlı bant gelir.
Kare (0..1): sol yarı sol el, sağ yarı sağ el (u ekseninde ayna). META: avuç sınırı, el sırtı çatkısı, eklem noktaları (sol el uv'si). JS: src/models2/gear/eldiven.js."""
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


def eldiven(H):
    R = H.rig; p = SPart('eldiven', R); p.opt = {'scale': [1.5, 1.6, 1.4, 1.4], 'floor': .22, 'calm': 1, 'alone': True}; from trimesh import Trimesh; from trimesh.ray.ray_pyembree import RayMeshIntersector as RI
    for s in (0, 1):
        V0, N0, F, W, U = raw(H, s); V1 = smooth(V0, F, 5); D = V1 + N0 * .0024 - V0; h = np.maximum((D * N0).sum(1), .0016); V = V0 + (D - (D * N0).sum(1)[:, None] * N0) * .4 + N0 * h[:, None]; V, N, F2, W2, U2 = G.finer(V, B.normals(V, B.tri(F)), F, W, U); g = welded(V); Ng = np.zeros((g.max() + 1, 3)); T = B.tri(F2); fn = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); [np.add.at(Ng, g[T[:, i]], fn) for i in range(3)]; N = M.unit(Ng)[g]; p.add((V, N, T), 'leather', w=W2, uv=U2)
        # manşet: bilekten önkola
        a, b = R.pos('fore', s), R.pos('hand', s); L = np.linalg.norm(b - a); ax = (b - a) / L; f, d, up = frame(R, s); e1 = M.unit(up - ax * (up @ ax)); e2 = np.cross(ax, e1); reg = H.region[H.F].max(1); I = RI(Trimesh(H.V, B.tri(H.F[(reg < 250) & (H.V[H.F].mean(1)[:, 0] * (1 - 2 * s) > .3)]), process=False), scale_to_box=False); n = 24; th = np.arange(n) / n * 2 * np.pi; dr = np.cos(th)[:, None] * e1 + np.sin(th)[:, None] * e2
        def ring(t, out, arc=slice(None)):
            c = a + ax * t; q = dr[arc]; loc, ir, _ = I.intersects_location(c + q * .09, -q, multiple_hits=False); r = np.full(len(q), .027); r[ir] = np.linalg.norm(loc - c, axis=1); r = np.clip(r, .015, .045); r = (r * 2 + np.roll(r, 1) + np.roll(r, -1)) / 4 if isinstance(arc, slice) else r; return c + q * (r + out)[:, None]
        def tube(ts, outs, mat, keep=0, arc=slice(None), closed=True, uv=None):
            Gd = np.array([ring(L - t, o, arc) for t, o in zip(ts, outs)]); m, k = Gd.shape[:2]; I2 = np.arange(m * k).reshape(m, k); J = np.roll(I2, -1, 1) if closed else I2[:, 1:]; A = I2 if closed else I2[:, :-1]; T = np.concatenate([np.stack([A[:-1], J[:-1], J[1:]], -1).reshape(-1, 3), np.stack([A[:-1], J[1:], A[1:]], -1).reshape(-1, 3)]); v = Gd.reshape(-1, 3); q = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); o = v[T].mean(1) - a; o = o - (o @ ax)[:, None] * ax; bad = (q * o).sum(1) < -1e-12; T[bad] = T[bad][:, ::-1]; p.add((v, B.normals(v, T), T), mat, keep, w=near_w(H, v), uv=np.zeros((len(v), 2)) + [.25 + .5 * s, .5] if uv is None else uv(m, k))
        tube([-.013, -.0125, -.004, .010, .024, .040, .054, .0565, .0570], [.0016, .0042, .0044, .0036, .0028, .0026, .0027, .0022, .0004], 'canvas', uv=lambda m, k: np.stack([np.tile(np.arange(k) * .008, m), np.repeat(np.arange(m) * .009, k)], 1)); arc = np.arange(-7, 8) % n; tube([.0195, .0200, .0215, .0425, .0440, .0445], [.0020, .0040, .0046, .0046, .0040, .0020], 'strap', arc=arc, closed=False)
        # mafsal korumaları ve parmak barları
        IH = RI(Trimesh(V, T0 := B.tri(F2), process=False), scale_to_box=False)
        for i in range(4):
            k0, k1 = R.pos(f'f{i}a', s), R.pos(f'f{i}b', s); fd = M.unit(k1 - k0); u = M.unit(up - fd * (up @ fd)); sd = np.cross(fd, u); loc, ir, _ = IH.intersects_location((k0 + u * .05)[None], -u[None], multiple_hits=False)
            if len(loc): c = loc[0] - fd * .002; w = np.zeros((1, R.n)); w[0, R('hand', s)] = .5; w[0, R(f'f{i}a', s)] = .5; m = M.solid(S.box(c + u * .0010, (.0095 - .0008 * i, .0072 - .0004 * i, .0034), np.stack([fd, sd, u]), .0030), .0012); m = (m[0] - u * (np.abs((m[0] - c) @ sd) ** 2 * 26)[:, None], m[1], m[2]); p.add(m, 'plate', 0, w=np.repeat(w, len(m[0]), 0))
            for q, r in ((.46, .0052), (.66, .0046)):
                mid = k0 + (k1 - k0) * q; loc, ir, _ = IH.intersects_location((mid + u * .04)[None], -u[None], multiple_hits=False)
                if len(loc): m = M.solid(S.box(loc[0], (.0024, r, .0012), np.stack([fd, sd, u]), .0011), .0009); m = (m[0] - u * (np.abs((m[0] - loc[0]) @ sd) ** 2 * 40)[:, None], m[1], m[2]); p.add(m, 'plateB', 1, w=(f'f{i}a', s))
    return p


def META(P):
    H = B.Human(); R = H.rig; V, N, F, W, U = raw(H, 0); f, d, up = frame(R, 0); T = B.tri(F); from skimage.measure import find_contours; import shapely; from PIL import Image, ImageDraw
    h = N @ up; n = 160; im = Image.new('F', (n, 2 * n), -9.0); D = ImageDraw.Draw(im); [D.polygon([(float(U[i, 0] * 2 * (n - 1)), float(U[i, 1] * (2 * n - 1))) for i in t], fill=float(h[t].mean())) for t in T]; g = np.array(im).T.astype(float); g[g < -5] = np.nan; from scipy.ndimage import distance_transform_edt as E, gaussian_filter as GF; k = np.isnan(g); i = E(k, return_distances=False, return_indices=True); g = GF(g[tuple(i)], 1.6); g[E(k) > 5] = 1; g = np.pad(g, 1, constant_values=1)
    av = [[[round(float((x - 1) / (n - 1) * .5), 4), round(float((y - 1) / (2 * n - 1)), 4)] for x, y in shapely.LineString(c).simplify(.55).coords] for c in find_contours(g, -.12) if len(c) > 60]; back = h > .55
    def at(q, lim=.55): m = h > lim; e = np.linalg.norm(V - q, axis=1) + (~m) * 9; return U[e.argmin()]
    K = [[at(R.pos(f'f{i}{c}', 0) + up * .010).round(4).tolist() for c in 'abc'] for i in range(4)]; kn = np.mean([R.pos(f'f{i}a', 0) for i in range(4)], 0); o = R.pos('hand', 0) * .42 + kn * .58; m = back & (np.linalg.norm(V - o, axis=1) < .034); X = np.c_[(V[m] - o) @ d, (V[m] - o) @ f, np.ones(m.sum())]; A = np.linalg.lstsq(X, U[m], rcond=None)[0]; return {'avuc': av, 'sirt': {'o': A[2].round(4).tolist(), 'x': A[0].round(3).tolist(), 'y': A[1].round(3).tolist()}, 'eklem': K}
PARTS = {'eldiven': eldiven}
VIEWS = {'sirt': ((.28, .34, .10), (.64, 1.03, .05), 24, ('hand', 0)), 'avuc': ((-.30, -.10, .30), (.64, 1.03, .05), 24, ('hand', 0)), 'yan': ((.10, .16, .42), (.62, 1.05, .05), 26, ('hand', 0))}
SKIN = True
LOOK = {'leather': ('#d9532c', .8, 0, 0), 'canvas': ('#1c1e21', .9, 0, 0), 'strap': ('#1c1e21', .8, 0, 0), 'plate': ('#17181a', .45, 0, .2), 'plateB': ('#17181a', .5, 0, 0)}
