"""Tek taçlı çatalların gövdesi. Bacak, yuva ve tabla torna; köprü ile taç kolu şerit (serit.py): her düzeyde keskin ve pürüzsüz.
Yalnız bunlar olsa köprü bacağa saplanmış durur, dibinde sert bir çizgi kalırdı; gerçek alt bacak tek parça dökümdür. Kesitler burada katıya (SDF) çevrilir, vitrinde ve yakında aradaki döküm kavisleri ile ayak katıdan gelir. Sürüşte (2, 3) kavis görünmez, yalnız ayak kalır."""

import numpy as np
import shapely
from numba import njit
from .catal import *
from .catal import F, M, S, bake
from . import serit
from .dokum import Cast, plate, FACE, WINDOW, LEVEL, lettering, arch as kose, hoop as yay  # noqa: F401


@njit(fastmath=True)
def _section(q, I, E, G, U, W, sh, zf, k, out):
    """q: (|x|, y, z). İstasyon i: başlangıcı I, kesit yönü E (ikinci eksen z), düzlem dikmesi G (xy'de); U, W: çokgenin köşeleri (n, c); sh, zf: kesitin geriye eğimi. k 1: duraklar x düzlemidir, dik inen kolda en yakın durak yalnız x ile bulunur."""
    n, c = U.shape
    for a in range(len(q)):
        x, y, z = q[a]
        best, j = 1e18, 0
        for i in range(0, n, 4):
            m = 0.5 * U[i].max()
            d = (I[i, 0] + E[i, 0] * m - x) ** 2 + (1 - k) * (I[i, 1] + E[i, 1] * m - y) ** 2
            if d < best:
                best, j = d, i
        lo, hi = max(0, j - 26), min(n - 1, j + 26)
        s, t, near, end = -1, 0.0, 1e18, 0.0
        g0 = G[lo, 0] * (x - I[lo, 0]) + G[lo, 1] * (y - sh[lo] * (z - zf[lo]) - I[lo, 1])
        for i in range(lo, hi):
            g1 = G[i + 1, 0] * (x - I[i + 1, 0]) + G[i + 1, 1] * (y - sh[i + 1] * (z - zf[i + 1]) - I[i + 1, 1])
            if g0 >= 0 and g1 < 0:
                u = E[i, 0] * (x - I[i, 0]) + E[i, 1] * (y - I[i, 1])
                m = 0.5 * U[i].max()
                if abs(u - m) < near:
                    near, s, t = abs(u - m), i, g0 / (g0 - g1)
            g0 = g1
        if s < 0:  # yolun ucundan öte: son kesit uzar, uzaklık eklenir
            s, t = (n - 2, 1.0) if hi == n - 1 else (lo if lo > 0 else 0, 0.0)
            i = n - 1 if t else s
            e = G[i, 0] * (x - I[i, 0]) + G[i, 1] * (y - sh[i] * (z - zf[i]) - I[i, 1])
            end = max(e, 0.0) if t else max(-e, 0.0)
        w = 1 - t
        ix, iy = I[s, 0] * w + I[s + 1, 0] * t, I[s, 1] * w + I[s + 1, 1] * t
        ex, ey = E[s, 0] * w + E[s + 1, 0] * t, E[s, 1] * w + E[s + 1, 1] * t
        yy = y - (sh[s] * w + sh[s + 1] * t) * (z - zf[s] * w - zf[s + 1] * t)
        u, v = ex * (x - ix) + ey * (yy - iy), z
        d2, ins = 1e18, False
        pu, pv = U[s, c - 1] * w + U[s + 1, c - 1] * t, W[s, c - 1] * w + W[s + 1, c - 1] * t
        for b in range(c):
            qu, qv = U[s, b] * w + U[s + 1, b] * t, W[s, b] * w + W[s + 1, b] * t
            du, dv = qu - pu, qv - pv
            h = du * du + dv * dv
            r = 0.0 if h < 1e-16 else min(max(((u - pu) * du + (v - pv) * dv) / h, 0.0), 1.0)
            d2 = min(d2, (u - pu - r * du) ** 2 + (v - pv - r * dv) ** 2)
            if (pv > v) != (qv > v) and u < (qu - pu) * (v - pv) / (qv - pv) + pu:
                ins = not ins
            pu, pv = qu, qv
        d = d2**0.5
        out[a] = (-d if ins else d) if end <= 0 else (max(d if not ins else 0.0, 0.0) ** 2 + end * end) ** 0.5


def _station(I, E, U, W, sh, zf, k=0.0):
    G = np.gradient(I + E * (0.5 * U.max(1))[:, None], axis=0)
    G -= (G * E).sum(1)[:, None] * E
    G /= np.maximum(np.linalg.norm(G, axis=1), 1e-12)[:, None]
    a = [np.ascontiguousarray(q, np.float64) for q in (I, E, G, U, W, sh, zf)]

    def fn(p):
        out = np.empty(len(p))
        _section(np.ascontiguousarray(np.column_stack([np.abs(p[:, 0]), p[:, 1:]]), np.float64), *a, k, out)
        return out

    return fn


def kemer(q):
    """serit.bridge'in katısı."""
    P = q.P
    O = P[:, :, :2]
    a = q.keys
    I, E = a[2:4].T, a[:2].T - a[2:4].T
    E = E / np.linalg.norm(E, axis=1)[:, None]
    sh = a[14] if len(a) > 14 else np.zeros(len(I))
    U = ((np.dstack([O[:, :, 0], O[:, :, 1] - sh[:, None] * (P[:, :, 2] - a[4][:, None])]) - I[:, None]) * E[:, None]).sum(-1)
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    lo[0] = -hi[0]
    return S.S(_station(I, E, U, P[:, :, 2], sh, a[4]), lo, hi)


def kol(q):
    """serit.arm'ın katısı: durakları x düzlemleridir."""
    P = q.P
    n = len(P)
    I = np.column_stack([P[:, 0, 0], np.full(n, -0.10)])
    E = np.tile([0.0, 1.0], (n, 1))
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    lo[0] = -hi[0]
    return S.S(_station(I, E, P[:, :, 1] + 0.10, P[:, :, 2], np.zeros(n), np.zeros(n), 1.0), lo, hi)


SEG = (48, 26, 12, 7)  # bacağın düzeylerdeki dilimi
ARMS, ARCHES = (24, 12, 6, 3), (36, 16, 8, 4)  # taç kolunun ve köprünün durak sayısı
SINK = 0.0003  # kavis katısı keskin yüzlerin bu kadar altında kalır


def torna(q, c=(0, 0, 0)):
    """Torna profilinin [(r, y)] katısı: SDF, dikey eksen, aynasıyla."""
    f = turn(q, c)
    return f.mirror() if c[0] else f


def kavis(p, mat, blend, raw, h, crease=(56, 50, 50, 50), half=False):
    """Yalnız kavisler ve ham gövdede olmayan katılar kalır: blend'in, keskin yüzlü raw'ın içinde kalan üçgenleri atılır. Keskin yüzler şeritten ve tornadan gelir, SDF ağı onları yumuşatıp dalgalandırmaz."""
    v, n, t = M.solid(blend, h, half=half)
    t = t[(raw(v) > -SINK * 0.45)[t].any(1)]
    u, i = np.unique(t, return_inverse=True)
    v, n = v[u], n[u]
    # Kavis keskin yüzden doğduğu yerde onun normaliyle başlar: iki ağın kesiştiği tırtıklı çizgi ışıkta görünmez
    e = np.eye(3) * 0.0002
    g = M.unit(np.stack([raw(v + a) - raw(v - a) for a in e], 1))
    w = np.clip((raw(v) + SINK) / 0.0016, 0, 1)[:, None]
    w = np.where((g * n).sum(1)[:, None] > 0.5, w * w * (3 - 2 * w), 1)
    a = v, M.unit(g + (n - g) * w), i.reshape(-1, 3)
    for L in (0, 1):
        ince(p, a, mat, L, crease)


def ince(p, mesh, mat, L, crease=(50, 50, 56, 62)):
    """Katıyı yalnız L düzeyi için kendi boyuna göre sadeleştirip ekler: bütün gövdeyle birlikte sadeleşince iki katı üçgen kalıyordu."""
    v, n, t = mesh
    e, w = bake.LEVELS[L]
    q = p.lod[L] * (1.5, 1.3, 1, 1)[L]
    t = bake.simplify(v, n, t, e * q, w * q)
    u, i = np.unique(t, return_inverse=True)
    p.cast((v[u], n[u], i.reshape(-1, 3)), mat, LEVEL[L], crease)


def lengthen(s):
    return S.S(lambda q: np.minimum.reduce([f(q, 1.0) for f in s]), np.min([f.lo for f in s], 0), np.max([f.hi for f in s], 0))


def alt(p, d, rim, feet, tube, bridges, *cuts, extra=(), leg=0.0225, foot=0.015, join=0.009, neck=0.017, faces=FACE, root=0.022, braces=()):
    """Alt bacak. Bacak torna (tube: [(y, çap)]), köprü şerit (bridges: [Strip]); ayak ile kulaklar (feet: SDF listesi, ilki ayak) ve bütün kavisler SDF: gövde tek parça döküm gibi okunur.
    extra: bacağın üstündeki kabartılar; foot, join: ayağın ve köprünün bacağa kavisi; neck: ağız bileziğinin boyu; root: köprünün bacağa bu kadar yakın kesimi kavislenir."""
    p.print = d, leg
    y = [q[0] for q in tube]
    at = lambda h: float(np.interp(h, y, [q[1] / 2 for q in tube]))
    e = d.S0 - neck

    def prof(ks, k=0.0):
        return [(0, y[0] + k), (at(y[0]) - 0.0030 - k, y[0] + k), (at(y[0]) - 0.0009 - k, y[0] + 0.0008 + k), (at(y[0]) - k, y[0] + 0.0030 + k)] + [(at(h) - k, h) for h in ks] + [(at(e) - k, e - 0.0045), (rim - 0.0006 - k, e + 0.0006), (rim - k, e + 0.0022), (rim - k, d.S0 - 0.0012), (rim - 0.0011 - k, d.S0 - k), (d.r, d.S0 - k)]

    C, near = (d.X, 0, d.Z), [h for h in y[1:] if h < e - 0.02]
    for n, keep, ks in zip(SEG, LEVEL, (near, near, (0.0, 0.10, 0.24), (0.0,))):
        q = prof(ks)
        if n < 20:
            q = q[:2] + q[3:]
            q = [w for i, w in enumerate(q) if i not in (len(q) - 5, len(q) - 3)]
        m = M.lathe(q, C, (0, 1, 0), n, crease=40)
        p.ready += [(m, 'lowers', keep), (M.mirror(m), 'lowers', keep)]
    for q in bridges:
        p.strip(q, faces, ARCHES)
    full = lambda k: torna(prof(near, k) + [(0, d.S0 - k)], C)
    raw = lengthen([full(0)] + [kemer(q) for q in bridges])
    body = full(SINK)
    feet = [f for f in feet if f is not None]
    legs = S.union(body, feet[0], k=foot)
    for f, k in extra:
        legs = S.union(legs, f, k=k)
    for f in feet[1:]:
        legs = S.union(legs, f, k=0.005)
    near_leg = body.grow(root)
    arches = [S.inter(kemer(q).grow(-SINK), near_leg) for q in bridges]
    if len(arches) > 1:  # kafes köprü: kirişlerin buluştuğu yerler de kavislidir
        arches = [S.union(S.union(*[kemer(q).grow(-SINK) for q in bridges], k=0.005), *braces, k=0.004)]
    kavis(p, 'lowers', S.cut(S.union(legs, *arches, k=join), *cuts, k=0.0006), raw, H['lowers'], (50, 50, 56, 56))
    low = S.union(*feet, k=0.004) if len(feet) > 1 else feet[0]
    ince(p, M.solid(S.cut(low, *cuts, k=0.0006), 0.0018), 'lowers', 2)
    ince(p, M.solid(low, 0.0040), 'lowers', 3)


def kasa(id, d, tube, lip, neck, boots, mount, bridges, r, y, nut, hose, pr, cuts=(), foot=0.014, **k):
    """Tek taçlı alt bacağın ortak kuruluşu. boots: ayak (SDF ya da catal.boot değişkenleri), mount: brake_mount ayarı, r: dingil deliği, y: ayak altı yuvasının tavanı, nut: yarıçapı, pr: baskının yattığı bacak yarıçapı."""
    p = Cast(id + '.lowers')
    post, holes = brake_mount(d, **mount)
    ft = (boots if isinstance(boots, S.S) else boot(*boots)).mirror()
    alt(p, d, lip, [ft, post], tube, bridges, *bore(d, r + 0.00008, y, nut), *holes, *cuts, leg=pr, foot=foot, neck=neck, **k)
    wiper(p, d)
    hose_guide(p, d, *hose)
    return p


def kiris(w, a):
    """Kafes köprünün kirişi: dört yanı pahlı dikdörtgen kesit. a[6]: pah."""
    zf, zb, c = a[4], a[5], np.minimum(a[6], w * 0.3)
    return [(c, zb), (0, zb + c), (0, zf - c), (c, zf), (w - c, zf), (w, zf - c), (w, zb + c), (w - c, zb)]


KENAR = [2, 3, 4, 5]  # kirişin oyunda pahı kalan ön köşeleri


def tac(p, d, R, y0, y1, base, keys, bore=0.0143, k=0.0050, lip=0.0, race=0.0, low=-0.0286, under=0.0):
    """Dövme tek taç: kol şerit, yatak tablası ve boru yuvaları torna, aralarındaki kavisler (k) SDF. lip: yuvanın ağzındaki kalın bilezik, race: tablanın üstündeki yatak yüzünün çekilmesi, low: tablanın altı, under: kolun altındaki boşaltma oluğunun derinliği."""
    X, Z, b, c = d.X, d.Z, base, (d.X, 0, d.Z)
    q = serit.arm(keys, lambda a: _arm(a, under), 0.005)
    lipped = [(R + lip, y0 + 0.0062), (R, y0 + 0.0076 + lip)] if lip else []
    sock = [(d.r + 0.0002, y0 + 0.0016), (d.r + 0.0012, y0), (R + lip - 0.0012, y0), (R + lip, y0 + 0.0012)] + lipped + [(R, y1 - 0.0034), (R - 0.0010, y1 - 0.0012), (R - 0.0030, y1), (0, y1)]
    hub = [(bore - 0.0006, low + 0.0010), (bore, low), (b - 0.0046, low), (b - 0.0014, low + 0.0030), (b, low + 0.0080), (b, -0.0112), (b - 0.0010, -0.0092), (b - 0.0026 - race, -0.0078), (0, -0.0078)]
    p.strip(q, [k_ for k_ in range(len(q.mats)) if k_ >= len(q.mats) - 4], ARMS)
    kaba = lambda f, at: [w for i, w in enumerate(f) if i not in at]  # sürüşte ağız yuvarlağı ve iç yüz görünmez
    for f, at, seg, mir, at2 in ((sock, c, (44, 24, 12, 7), True, {1, 3, len(sock) - 3}), (hub, (0, 0, 0), (52, 32, 14, 8), False, {0, 1, 3, len(hub) - 3})):
        for n, keep in zip(seg, LEVEL):
            g = M.lathe(f if n > 20 else kaba(f, at2), at, (0, 1, 0), n, crease=30 if n > 20 else 44)
            p.ready += [(w, 'crown', keep) for w in ((g, M.mirror(g)) if mir else (g,))]
    p.lathe([(0, low + 0.0008), (bore, low + 0.0008)], (0, 0, 0), (0, 1, 0), 'dark', (18, 10, 7, 5), False)
    solid_ = lambda f: [(0, f[0][1])] + [w for w in f if w[0] > 0][1:] + [(0, f[-1][1])]
    kat = lambda f: S.S(lambda v: f(v) + SINK, f.lo, f.hi)
    parts = kol(q), torna(solid_(hub)), torna(solid_(sock), c)
    blend = S.union(S.union(kat(parts[0]), kat(parts[1]), k=k), kat(parts[2]), k=k)
    holes = [S.cyl((e * X, y0 - 0.02, Z), (e * X, y0 + 0.02, Z), d.r + 0.0010) for e in (1, -1)] + [S.cyl((0, -0.06, 0), (0, low + 0.004, 0), bore + 0.0006)]
    kavis(p, 'crown', S.cut(S.cut(blend, tyre_relief(d), k=0.0010), *holes), lengthen(parts), 0.0010, half=True)


def _arm(a, under=0.0):
    """Kolun kesiti: satır x, ön z, arka z, üst y, alt y, ön üst pahın eni, boyu, üstteki oluğun derinliği. under: alttaki oluk, üst oluğun gerçekten açıldığı yerde."""
    _, zf, zb, yt, yb, cw, cd, q = a
    m, e = 0.0045, 0.0030
    u = under * np.clip(q / 0.004, 0, 1)
    low = [(zf - 0.0078, yb), (zf - 0.0078 - u * 0.5, yb + u), (zb + e + 0.0030 + u * 0.5, yb + u), (zb + e + 0.0030, yb)] if under else []
    return low[3:] + [(zb + e, yb), (zb, yb + e), (zb, yt - e), (zb + e, yt), (zb + e + m, yt), (zb + e + m + q * 0.7, yt - q), (zf - cw - m - q * 0.7, yt - q), (zf - cw - m, yt), (zf - cw, yt), (zf, yt - cd), (zf, yb + 0.0050), (zf - 0.0050, yb)] + low[:3]
