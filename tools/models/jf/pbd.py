"""Hızlı kumaş çözücü (XPBD, numba). Gövde bir uzaklık ızgarasıdır; kumaş kenar, çapraz ve bükülme bağlarıyla tutulur, kendine çarpar.
On bin köşe için saniyeler sürer. Kullanım: drape(rest, start, F, body=(v, tri), ...)"""
import time
import numpy as np
from numba import njit
from . import body as B


@njit(cache=True, fastmath=True)
def _pt(px, py, pz, a, b, c, out):
    """Noktadan üçgene uzaklık karesi; out: barisentrik (v, w)."""
    abx, aby, abz, acx, acy, acz, apx, apy, apz = b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2], px - a[0], py - a[1], pz - a[2]
    d1, d2 = abx * apx + aby * apy + abz * apz, acx * apx + acy * apy + acz * apz; bpx, bpy, bpz = px - b[0], py - b[1], pz - b[2]; d3, d4 = abx * bpx + aby * bpy + abz * bpz, acx * bpx + acy * bpy + acz * bpz; cpx, cpy, cpz = px - c[0], py - c[1], pz - c[2]; d5, d6 = abx * cpx + aby * cpy + abz * cpz, acx * cpx + acy * cpy + acz * cpz
    va, vb, vc = d3 * d6 - d5 * d4, d5 * d2 - d1 * d6, d1 * d4 - d3 * d2
    if d1 <= 0 and d2 <= 0: v, w = 0.0, 0.0
    elif d3 >= 0 and d4 <= d3: v, w = 1.0, 0.0
    elif d6 >= 0 and d5 <= d6: v, w = 0.0, 1.0
    elif vc <= 0 and d1 >= 0 and d3 <= 0: v, w = d1 / (d1 - d3 + 1e-18), 0.0
    elif vb <= 0 and d2 >= 0 and d6 <= 0: v, w = 0.0, d2 / (d2 - d6 + 1e-18)
    elif va <= 0 and d4 - d3 >= 0 and d5 - d6 >= 0: w = (d4 - d3) / ((d4 - d3) + (d5 - d6) + 1e-18); v = 1 - w
    else: s = 1 / (va + vb + vc + 1e-24); v, w = vb * s, vc * s
    out[0], out[1] = v, w; x, y, z = a[0] + abx * v + acx * w - px, a[1] + aby * v + acy * w - py, a[2] + abz * v + acz * w - pz; return x * x + y * y + z * z


@njit(cache=True, fastmath=True)
def _grid(V, N, T, lo, h, D, band):
    nx, ny, nz = D.shape; bar = np.zeros(2); best = np.full(D.shape, 1e9, np.float32)
    for t in range(len(T)):
        a, b, c = V[T[t, 0]], V[T[t, 1]], V[T[t, 2]]; na, nb, nc = N[T[t, 0]], N[T[t, 1]], N[T[t, 2]]
        i0, i1 = max(0, int((min(a[0], b[0], c[0]) - band - lo[0]) / h)), min(nx - 1, int((max(a[0], b[0], c[0]) + band - lo[0]) / h) + 1); j0, j1 = max(0, int((min(a[1], b[1], c[1]) - band - lo[1]) / h)), min(ny - 1, int((max(a[1], b[1], c[1]) + band - lo[1]) / h) + 1); k0, k1 = max(0, int((min(a[2], b[2], c[2]) - band - lo[2]) / h)), min(nz - 1, int((max(a[2], b[2], c[2]) + band - lo[2]) / h) + 1)
        for i in range(i0, i1 + 1):
            for j in range(j0, j1 + 1):
                for k in range(k0, k1 + 1):
                    px, py, pz = lo[0] + i * h, lo[1] + j * h, lo[2] + k * h; d2 = _pt(px, py, pz, a, b, c, bar)
                    if d2 < best[i, j, k]:
                        best[i, j, k] = d2; v, w = bar[0], bar[1]; u = 1 - v - w; s = 0.0
                        for q in range(3): s += ((px, py, pz)[q] - (a[q] * u + b[q] * v + c[q] * w)) * (na[q] * u + nb[q] * v + nc[q] * w)
                        D[i, j, k] = np.sqrt(d2) if s >= 0 else -np.sqrt(d2)


class Field:
    """Gövdenin işaretli uzaklık ızgarası (dar bant). Bandın dışı dışarıda +, içeride − kabul edilir."""
    def __init__(self, V, T, h=0.006, band=0.03):
        V = np.asarray(V, float); self.h, self.lo = h, V.min(0) - band - h; n = np.ceil((V.max(0) + band + h - self.lo) / h).astype(int) + 1; self.D = np.full(n, 9.0, np.float32); _grid(V, B.normals(V, T), np.asarray(T, np.int64), self.lo, h, self.D, band)
        from scipy.ndimage import label
        far = self.D > 8; lab, m = label(far); out = lab[0, 0, 0]; self.D[far & (lab != out)] = -band; self.D[far & (lab == out)] = band
    def at(self, P): g = np.zeros((len(P), 4)); _sample(np.asarray(P, float), self.D, self.lo, self.h, g); return g[:, 0], g[:, 1:]


@njit(cache=True, fastmath=True)
def _s1(x, y, z, D, lo, h):
    fx, fy, fz = (x - lo[0]) / h, (y - lo[1]) / h, (z - lo[2]) / h; i, j, k = int(fx), int(fy), int(fz)
    if fx < 0 or fy < 0 or fz < 0 or i >= D.shape[0] - 1 or j >= D.shape[1] - 1 or k >= D.shape[2] - 1: return 1.0
    a, b, c = fx - i, fy - j, fz - k; return (((D[i, j, k] * (1 - a) + D[i + 1, j, k] * a) * (1 - b) + (D[i, j + 1, k] * (1 - a) + D[i + 1, j + 1, k] * a) * b) * (1 - c) + ((D[i, j, k + 1] * (1 - a) + D[i + 1, j, k + 1] * a) * (1 - b) + (D[i, j + 1, k + 1] * (1 - a) + D[i + 1, j + 1, k + 1] * a) * b) * c)
@njit(cache=True, fastmath=True)
def _sample(P, D, lo, h, out):
    e = h * 0.7
    for i in range(len(P)):
        x, y, z = P[i]; out[i, 0] = _s1(x, y, z, D, lo, h); gx, gy, gz = _s1(x + e, y, z, D, lo, h) - _s1(x - e, y, z, D, lo, h), _s1(x, y + e, z, D, lo, h) - _s1(x, y - e, z, D, lo, h), _s1(x, y, z + e, D, lo, h) - _s1(x, y, z - e, D, lo, h); m = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-12; out[i, 1], out[i, 2], out[i, 3] = gx / m, gy / m, gz / m


@njit(cache=True, fastmath=True)
def _pairs(X, cell, thick, ring, ptr, out):
    """Birbirine thick'ten yakın olabilecek, komşu olmayan köşe çiftleri. ring/ptr: köşe başına dışlanan komşular."""
    n = len(X); m = 1
    while m < n * 2: m *= 2
    head = np.full(m, -1, np.int64); nxt = np.full(n, -1, np.int64); key = np.zeros((n, 3), np.int64); c = 0
    for i in range(n):
        for q in range(3): key[i, q] = int(np.floor(X[i, q] / cell))
        k = ((key[i, 0] * 73856093) ^ (key[i, 1] * 19349663) ^ (key[i, 2] * 83492791)) & (m - 1); nxt[i] = head[k]; head[k] = i
    r2 = (cell) ** 2
    for i in range(n):
        for a in range(-1, 2):
            for b in range(-1, 2):
                for d in range(-1, 2):
                    k = (((key[i, 0] + a) * 73856093) ^ ((key[i, 1] + b) * 19349663) ^ ((key[i, 2] + d) * 83492791)) & (m - 1); j = head[k]
                    while j >= 0:
                        if j > i:
                            s = (X[i, 0] - X[j, 0]) ** 2 + (X[i, 1] - X[j, 1]) ** 2 + (X[i, 2] - X[j, 2]) ** 2
                            if s < r2:
                                ok = True
                                for q in range(ptr[i], ptr[i + 1]):
                                    if ring[q] == j: ok = False; break
                                if ok and c < len(out): out[c, 0], out[c, 1] = i, j; c += 1
                        j = nxt[j]
    return c


@njit(cache=True, fastmath=True)
def _run(x, v, w, C, L0, al, aLc, D, lo, h, gap, sub, dt, g, wind, T, mass, mu, damp, P, nP, thick, goal, gk, relaxc):
    n = len(x); p = np.empty_like(x); hh = dt / sub; ih2 = 1 / (hh * hh); e = h * 0.7; dl = np.exp(-damp * hh)
    for _ in range(sub):
        f = np.zeros_like(x)
        if wind[0] != 0 or wind[1] != 0 or wind[2] != 0:
            for t in range(len(T)):
                a, b, c = T[t]; ux, uy, uz, wx, wy, wz = x[b, 0] - x[a, 0], x[b, 1] - x[a, 1], x[b, 2] - x[a, 2], x[c, 0] - x[a, 0], x[c, 1] - x[a, 1], x[c, 2] - x[a, 2]; nx, ny, nz = uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx; A = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-18; s = (nx * wind[0] + ny * wind[1] + nz * wind[2]) / A * 0.5 / 3 * 0.6
                for q in (a, b, c): f[q, 0] += nx * s; f[q, 1] += ny * s; f[q, 2] += nz * s
        for i in range(n):
            for q in range(3):
                p[i, q] = x[i, q]
                if w[i] > 0: v[i, q] = (v[i, q] + (g[q] + f[i, q] / mass) * hh) * dl; x[i, q] += v[i, q] * hh
        for k in range(len(C)):
            i, j = C[k, 0], C[k, 1]; wi, wj = w[i], w[j]; s = wi + wj
            if s == 0: continue
            dx, dy, dz = x[i, 0] - x[j, 0], x[i, 1] - x[j, 1], x[i, 2] - x[j, 2]; l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12; c = l - L0[k]; a = al[k] if c > 0 else aLc[k]; q = -c / (s + a) / l * relaxc; x[i, 0] += wi * q * dx; x[i, 1] += wi * q * dy; x[i, 2] += wi * q * dz; x[j, 0] -= wj * q * dx; x[j, 1] -= wj * q * dy; x[j, 2] -= wj * q * dz
        for k in range(nP):
            i, j = P[k, 0], P[k, 1]; dx, dy, dz = x[i, 0] - x[j, 0], x[i, 1] - x[j, 1], x[i, 2] - x[j, 2]; l2 = dx * dx + dy * dy + dz * dz
            if l2 < thick * thick and w[i] + w[j] > 0: l = np.sqrt(l2) + 1e-9; q = (thick - l) / l / (w[i] + w[j]) * 0.8; x[i, 0] += w[i] * q * dx; x[i, 1] += w[i] * q * dy; x[i, 2] += w[i] * q * dz; x[j, 0] -= w[j] * q * dx; x[j, 1] -= w[j] * q * dy; x[j, 2] -= w[j] * q * dz
        for i in range(n):
            if w[i] == 0: continue
            if gk[i] > 0:
                for q in range(3): x[i, q] += (goal[i, q] - x[i, q]) * gk[i]
            d = _s1(x[i, 0], x[i, 1], x[i, 2], D, lo, h) - gap[i]
            if d < 0:
                X, Y, Z = x[i, 0], x[i, 1], x[i, 2]; gx, gy, gz = _s1(X + e, Y, Z, D, lo, h) - _s1(X - e, Y, Z, D, lo, h), _s1(X, Y + e, Z, D, lo, h) - _s1(X, Y - e, Z, D, lo, h), _s1(X, Y, Z + e, D, lo, h) - _s1(X, Y, Z - e, D, lo, h); m = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-12; gx /= m; gy /= m; gz /= m
                d = max(d, -0.006); x[i, 0] -= d * gx; x[i, 1] -= d * gy; x[i, 2] -= d * gz; tx, ty, tz = x[i, 0] - p[i, 0], x[i, 1] - p[i, 1], x[i, 2] - p[i, 2]; s = tx * gx + ty * gy + tz * gz; tx -= s * gx; ty -= s * gy; tz -= s * gz; tl = np.sqrt(tx * tx + ty * ty + tz * tz) + 1e-12; s = min(1.0, mu * (-d) / tl); x[i, 0] -= s * tx; x[i, 1] -= s * ty; x[i, 2] -= s * tz
        for i in range(n):
            for q in range(3): v[i, q] = (x[i, q] - p[i, q]) / hh


def bonds(F):
    """Kenarlar, çaprazlar, bükülme bağları (iki kenar ötedeki komşu)."""
    from .cloth import edges
    e, inv, n = edges(F); k = F.shape[1]; dg = np.vstack([F[:, [0, 2]], F[:, [1, 3]]]) if k == 4 else np.zeros((0, 2), int); nb = [[] for _ in range(F.max() + 1)]; [(nb[a].append(b), nb[b].append(a)) for a, b in e]; fs = {}
    for f in F:
        for i in range(k): fs.setdefault(f[i], set()).update(f)
    bend = set()
    for m, ns in enumerate(nb):  # aynı yüzü paylaşmayan komşu çifti: m üstünden karşılıklı
        for i, a in enumerate(ns):
            for b in ns[i + 1:]:
                if b not in fs[a]: bend.add((min(a, b), max(a, b)))
    return e, dg, np.array(sorted(bend)), n


def drape(rest, start, F, body, frames=60, sub=24, gap=0.0025, pin=None, stretch=0.0, compress=1.0, shear=2.0, bend=12.0, mass=0.18, gravity=9.81, wind=(0, 0, 0), friction=0.5, damp=3.0, thick=0.0045, goal=None, goal_k=None, scale=None, relaxc=1.0, field=None, log=0):
    """rest: dinlenme biçimi (kalıp), start: başlangıç, body: (v, tri) ya da hazır Field. Uyum (büyük = yumuşak): stretch çekme, compress basma, shear çapraz, bend bükülme.
    pin: sabit köşe maskesi. goal/goal_k: köşeyi hedefe çeken kare başına oran (kemer, yaka). scale: köşe başına dinlenme boyu çarpanı (lastikli manşet < 1). -> köşeler"""
    t = time.time(); D = field or (body if isinstance(body, Field) else Field(*body)); e, dg, bd, _ = bonds(F); C = np.vstack([e, dg, bd]).astype(np.int64); L = np.linalg.norm(rest[C[:, 0]] - rest[C[:, 1]], axis=1)
    if scale is not None: L *= (scale[C[:, 0]] + scale[C[:, 1]]) / 2
    al = np.r_[np.full(len(e), stretch), np.full(len(dg), shear), np.full(len(bd), bend)]; ac = np.r_[np.full(len(e), compress), np.full(len(dg), shear), np.full(len(bd), bend)]; rng = np.random.default_rng(1); o = rng.permutation(len(C)); C, L, al, ac = C[o], L[o], al[o], ac[o]
    x = np.array(start, float); v = np.zeros_like(x); w = np.ones(len(x)); w[pin if pin is not None else np.zeros(0, int)] = 0; n = len(x); nb = [set() for _ in range(n)]
    for a, b in np.vstack([e, dg, bd]): nb[a].add(b); nb[b].add(a)
    ptr = np.r_[0, np.cumsum([len(s) for s in nb])].astype(np.int64); ring = np.array([j for s in nb for j in s], np.int64); P = np.zeros((n * 12, 2), np.int64); T = B.tri(F).astype(np.int64); G = x.copy() if goal is None else np.asarray(goal, float); gk = np.zeros(n) if goal_k is None else np.asarray(goal_k, float); gp = np.broadcast_to(np.asarray(gap, float), (n,)).copy()
    for f in range(frames):
        c = _pairs(x, thick * 1.7, thick, ring, ptr, P) if thick else 0; _run(x, v, w, C, L, al, ac, D.D, D.lo.astype(float), D.h, gp, sub, 1 / 30, np.array([0, -gravity, 0.0]), np.asarray(wind, float), T, mass * 1.0, friction, damp, P, c, thick, G, gk, relaxc)
        if log and (f + 1) % log == 0: print(f'   kare {f + 1}/{frames} hız {np.abs(v).mean():.3f} çift {c} {time.time() - t:.1f} sn', flush=True)
    return x
