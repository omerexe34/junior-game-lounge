"""Şerit köprülü çatalların ortak dökümü (Rokko, Marzano, Manitoba, Sunrise): torna bacak, köprü kesiti, dövme tek taç. Bacaklar SDF'tir; köprü ve taç kolları şerit örgüsüdür (serit.py)."""

import numpy as np
from .catal import *
from .catal import F, M, S
from . import serit
from .marka import mark


class Cast(Model):
    """Bacaklar sadeleşir, şerit örgüsü düzeyine göre kurulmuş gelir ve olduğu gibi kalır."""

    near = (28, 28, 14, 0)

    def __init__(s, name):
        super().__init__(name)
        s.ready = []

    def strip(s, q, bevel=True, count=serit.COUNT):
        """bevel: oyunda pahı kalan köşeler (True: hepsi); en uzakta hiçbiri kalmaz."""
        for L, keep in enumerate(LEVEL):
            s.ready += [(m, a, keep) for m, a in q.mesh(count[L], (True, bevel, bevel, False)[L])]

    def lathe(s, profile, at, axis, mat, seg=(36, 20, 13, 7), both=True):
        for n, keep in zip(seg, LEVEL):
            m = M.lathe(profile, at, axis, n, crease=30)
            s.ready += [(q, mat, keep) for q in ((m, M.mirror(m)) if both else (m,))]

    def done(s):
        out = super().done()
        for m, a, keep in s.ready:
            for q, b in s.stamp(m, np.full(len(m[0]), M.MID[a])) if a == 'lowers' and s.print else [(m, a)]:
                out.add(q, b, keep)
        return out


LEVEL = (NEAR, 6, MID, LAST)


def lettering(p, q, name, h, x, k=8, mat='lowers', lift=0.00025, both=True):
    """Köprünün düz yüzüne (köşe k ile k+1 arası) yatan yazı. q: Strip, h: harf boyu, x: yazının ortasının |x|'i. Yazı aşağıdan yukarı okunur, dibi öne bakar. both False: yalnız sol yanda, önden bakana soldan sağa."""
    from parts.shocks_ortak import dice

    P, N = q.P[:, [k, k + 1]], q.N[:, k]
    c = P.mean(1)
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]
    s0 = np.interp(x, c[:, 0], s)
    V, T = dice(mark(name, h * 1000), 0, 6.0)
    u, v = s0 - V[:, 0] / 1000, V[:, 1] / 1000
    at = lambda a: np.stack([np.interp(u, s, a[:, i]) for i in range(3)], 1)
    n, w = M.unit(at(N)), M.unit(at(P[:, 1] - P[:, 0]))
    if both:  # aynası ters okunurdu: sol bacakta yazı yerinde yarım tur döner
        p.add(M.mirror(M._outward(at(c) + w * v[:, None] + n * lift, n, T)), mat, HIGH)
    u, v = s0 + V[:, 0] / 1000, V[:, 1] / 1000
    n, w = M.unit(at(N)), M.unit(at(P[:, 1] - P[:, 0]))
    p.add(M._outward(at(c) + w * v[:, None] + n * lift, n, T), mat, HIGH)


def leg(d, foot, w, lip, neck=0.020, dz=0.0006, e=2.0):
    """Bacak ve ağız bileziği. w: [(y, çap)] ayaktan ağza; lip: bileziğin yarıçapı, neck: boyu, e: kesitin üssü (2 yuvarlak, büyüdükçe köşeli)."""
    S0, X, Z = d.S0, d.X, d.Z
    q = [(foot, w[0][1])] + w[1:] + [(S0, w[-1][1])]
    body = column(X, (foot, S0), q, [(y, v + dz) for y, v in q], Z, e, 0.0032)
    ring = turn([(0, S0 - neck), (lip - 0.0020, S0 - neck), (lip, S0 - neck + 0.0048), (lip, S0 - 0.0014), (lip - 0.0012, S0), (0, S0)], (X, 0, Z))
    return S.union(body, ring, k=0.004)


def sleeve(p, d, w, y0=-0.012, neck=0.024):
    """Bacağın baskı düşen boyu torna halkadır: sadeleşen SDF yüzü geniş düzlüklere iner, üstündeki yazı kırık görünürdü. w: [(y, çap)]."""
    ys, D = np.array(w, float).T
    k = np.r_[y0, ys[(ys > y0 + 0.01) & (ys < d.S0 - neck - 0.01)], d.S0 - neck]
    q = [(np.interp(y, ys, D) / 2 + 0.0004, y) for y in k]
    for n, keep in ((44, NEAR), (24, 6)):
        m = M.lathe(q, (d.X, 0, d.Z), (0, 1, 0), n)
        p.ready += [(m, 'lowers', keep), (M.mirror(m), 'lowers', keep)]


def plate(back=0.0042):
    """Köprü kesiti. Serbest sütunlar: 6 dış pahın eni, 7 dış pahın boyu, 8 iç pahın eni, 9 iç pahın boyu, 10 dış çıta, 11 iç çıta, 12 oyuğun derinliği, 13 arkadaki oyuğun derinliği."""

    def shape(w, a):
        zf, zb, co, cd, ci, cj, ro, ri, d, bd = a[4:14]
        m = np.minimum(1, (w - 0.0003) / (ro + ri + 0.9 * d))  # yüzden geniş çıtalar pencereyi kapatır
        ro, ri = ro * m, ri * m
        k = 0.45 * d
        return [
            (0, zb),
            (0, zf - cj),
            (ci, zf),
            (ri, zf),
            (ri + k, zf - d),
            (w - ro - k, zf - d),
            (w - ro, zf),
            (w - co, zf),
            (w, zf - cd),
            (w, zb),
            (w - back, zb),
            (w - back, zb + bd),
            (back, zb + bd),
            (back, zb),
        ]

    return shape


WINDOW = ['leg'] * 4 + ['crown'] + ['leg'] * 9  # oyuğun dibi taç gibi siyahtır, köprü içi boş görünür
FACE = [2, 3, 6, 7, 8]  # oyunda pahı kalan ön köşeler


# ---------------------------------------------------------------- tek taçlıların köprüleri: ağzın önünden çıkan iki yatık kol, aralarında alçak bağ
# Dış x, dış y, iç x, iç y, ön z, arka z, dış pah (en, boy), iç pah, dış çıta, iç çıta, oyuk, arka oyuk
ARCH = np.array(
    [
        (0, 0.4215, 0, 0.3885, 0.0610, 0.0360, 0.0034, 0.0030, 0.0022, 0.0030, 0.0050, 0.0050, 0.0010, 0.017),
        (0.0200, 0.4215, 0.0180, 0.3885, 0.0610, 0.0360, 0.0034, 0.0030, 0.0022, 0.0030, 0.0050, 0.0050, 0.0010, 0.017),
        (0.0400, 0.4215, 0.0270, 0.3880, 0.0612, 0.0360, 0.0034, 0.0030, 0.0022, 0.0030, 0.0050, 0.0050, 0.0010, 0.016),
        (0.0500, 0.4205, 0.0312, 0.3850, 0.0614, 0.0360, 0.0034, 0.0030, 0.0022, 0.0030, 0.0052, 0.0070, 0.0020, 0.014),
        (0.0560, 0.4110, 0.0352, 0.3790, 0.0616, 0.0360, 0.0034, 0.0030, 0.0022, 0.0030, 0.0052, 0.0076, 0.0032, 0.010),
        (0.0760, 0.3700, 0.0560, 0.3480, 0.0588, 0.0362, 0.0034, 0.0030, 0.0022, 0.0030, 0.0052, 0.0076, 0.0032, 0.003),
        (0.0845, 0.3500, 0.0606, 0.3340, 0.0550, 0.0350, 0.0036, 0.0036, 0.0024, 0.0036, 0.0056, 0.0078, 0.0026, 0),
        (0.0878, 0.3330, 0.0618, 0.3200, 0.0492, 0.0220, 0.0050, 0.0064, 0.0030, 0.0050, 0.0080, 0.0086, 0, 0),
        (0.0876, 0.3130, 0.0600, 0.3040, 0.0412, 0.0150, 0.0060, 0.0090, 0.0036, 0.0070, 0.0096, 0.0086, 0, 0),
        (0.0862, 0.2920, 0.0580, 0.2860, 0.0326, 0.0100, 0.0070, 0.0110, 0.0040, 0.0080, 0.0106, 0.0086, 0, 0),
        (0.0850, 0.2760, 0.0580, 0.2740, 0.0270, 0.0060, 0.0070, 0.0110, 0.0040, 0.0080, 0.0106, 0.0086, 0, 0),
    ]
)


def arch(d, thin=0.0, bar=0.0, root=0.0):
    """Köşeli köprü (Rokko, Durolite) bu gövdeye göre: kökleri ağızla ve bacakla birlikte kayar. thin: kolun, bar: bağın, root: kökün incelmesi (m)."""
    q = ARCH.copy()
    up = d.R - 0.374
    t = np.clip((q[0, 1] - q[:, 1]) / (q[0, 1] - 0.3339), 0, 1)
    q[:, 0] += (d.X - 0.0700) * t - (thin * (1 - abs(2 * t - 1)) + root * t**2) * 0.7
    q[:, 1] += (d.S0 - up - 0.3339) * t - bar * 0.6 * (1 - t)
    q[:, 2] += (d.X - 0.0700) * t + root * t**2 * 0.3
    q[:, 3] += (d.S0 - up - 0.3339) * t + thin * 0.5 * (1 - abs(2 * t - 1)) + bar * 0.4 * (1 - t)
    q[:, [1, 3]] += up
    return q


# Aynı sütunlar: içi lastiği izleyen yay, dışı köşeli iri omuzlu, ortası hafif çukur; önü iki dudağın arasında oluk (I kesit)
HOOP = np.array(
    [
        (0, 0.4185, 0, 0.3890, 0.0650, 0.0370, 0.0040, 0.0036, 0.0024, 0.0036, 0.0070, 0.0062, 0.0050, 0.016),
        (0.0200, 0.4190, 0.0150, 0.3880, 0.0650, 0.0370, 0.0040, 0.0036, 0.0024, 0.0036, 0.0070, 0.0062, 0.0050, 0.016),
        (0.0370, 0.4212, 0.0255, 0.3842, 0.0648, 0.0370, 0.0040, 0.0036, 0.0024, 0.0036, 0.0072, 0.0064, 0.0046, 0.014),
        (0.0505, 0.4195, 0.0340, 0.3775, 0.0644, 0.0370, 0.0040, 0.0036, 0.0024, 0.0036, 0.0076, 0.0070, 0.0008, 0.010),
        (0.0630, 0.4000, 0.0430, 0.3660, 0.0634, 0.0370, 0.0040, 0.0036, 0.0024, 0.0036, 0.0072, 0.0068, 0.0060, 0.005),
        (0.0760, 0.3735, 0.0540, 0.3475, 0.0612, 0.0368, 0.0042, 0.0040, 0.0026, 0.0040, 0.0072, 0.0072, 0.0066, 0.002),
        (0.0848, 0.3500, 0.0598, 0.3320, 0.0566, 0.0355, 0.0046, 0.0050, 0.0030, 0.0046, 0.0078, 0.0080, 0.0050, 0),
        (0.0880, 0.3280, 0.0612, 0.3160, 0.0500, 0.0220, 0.0056, 0.0070, 0.0034, 0.0060, 0.0092, 0.0090, 0.0010, 0),
        (0.0878, 0.3060, 0.0600, 0.2980, 0.0412, 0.0150, 0.0066, 0.0094, 0.0040, 0.0076, 0.0106, 0.0090, 0, 0),
        (0.0866, 0.2830, 0.0585, 0.2790, 0.0324, 0.0100, 0.0074, 0.0110, 0.0044, 0.0084, 0.0112, 0.0090, 0, 0),
        (0.0852, 0.2640, 0.0585, 0.2630, 0.0262, 0.0060, 0.0074, 0.0110, 0.0044, 0.0084, 0.0112, 0.0090, 0, 0),
    ]
)


def hoop(d, thin=0.0, front=0.0, groove=None):
    """Yay köprü (Rox, Z1) bu gövdeye göre: kök ağızla, tamamı tekerin boyuyla kayar. thin: kolun ve bağın incelmesi, front: önün geri çekilmesi (m), groove: oluğun derinliği (satır satır)."""
    q = HOOP.copy()
    t = np.clip((0.4185 - q[:, 1]) / (0.4185 - 0.3379), 0, 1)
    up = d.R - 0.374
    dx, dy = d.X - 0.0705, d.S0 - up - 0.3379
    q[:, 0] += dx * t - thin * 0.7 * t
    q[:, 1] += dy * t - thin * (1 - t)
    q[:, 2] += dx * t + thin * 0.25 * t
    q[:, 3] += dy * t
    q[:, [1, 3]] += up
    q[:, 4] -= front
    if groove:
        q[:, 12] = groove
    return q


def low_crown(d, z=0.0252, waist=0.0232, q=0.0050, top=-0.0190, e=0.0050):
    """Alçak yuvalı tek tacın kolu: yatak tablasından aşağı ve öne iner, bacağa inerken derinleşir. waist: belin önü, q: üstteki oluğun derinliği, e: ön üst pah. -> fork_crown satırları"""
    X, y = d.X, d.low + 0.0076
    x = lambda k: X * k
    return [
        (0, z + 0.0010, -0.0262, -0.0094, -0.0290, 0.8 * e, e, q * 0.7),
        (x(0.20), z + 0.0006, -0.0254, -0.0094, -0.0292, 0.8 * e, e, q * 0.7),
        (x(0.37), waist, -0.0190, -0.0098, -0.0312, 0.8 * e, e, q * 0.84),
        (x(0.51), waist, -0.0100, -0.0112, -0.0364, 0.9 * e, 1.1 * e, q),
        (x(0.66), z - 0.0008, d.Z - 0.0160, (top - 0.0106) / 2, (y - 0.0360) / 2, 0.96 * e, 1.2 * e, q * 0.7),
        (x(0.80), z - 0.0002, d.Z - 0.0156, top + 0.0006, y + 0.0020, e, 1.3 * e, q * 0.16),
        (x(0.94), z - 0.0002, d.Z - 0.0150, top - 0.0002, y, e, 1.3 * e, 0),
    ]


def fork_crown(p, d, R, y0, y1, base, keys, bore=0.0143):
    """Tek taç: iki torna boru yuvası, ortada yatak tablası, aralarında keskin hatlı dövme kol. keys: serit.arm satırları (x, ön z, arka z, üst y, alt y, ön üst pahın eni, boyu, üstteki oluğun derinliği)."""

    def shape(a):
        _, zf, zb, yt, yb, cw, cd, q = a
        m, e = 0.0045, 0.0030
        return [
            (zb + e, yb),
            (zb, yb + e),
            (zb, yt - e),
            (zb + e, yt),
            (zb + e + m, yt),
            (zb + e + m + q * 0.7, yt - q),
            (zf - cw - m - q * 0.7, yt - q),
            (zf - cw - m, yt),
            (zf - cw, yt),
            (zf, yt - cd),
            (zf, yb + 0.0050),
            (zf - 0.0050, yb),
        ]

    p.strip(serit.arm(keys, shape), [8, 9, 10], (20, 11, 7, 4))
    X, Z = d.X, d.Z
    p.lathe([(d.r + 0.0002, y0 + 0.0016), (d.r + 0.0012, y0), (R - 0.0014, y0), (R, y0 + 0.0014), (R, y1 - 0.0030), (R - 0.0030, y1), (0, y1)], (X, 0, Z), (0, 1, 0), 'crown')
    p.lathe(
        [(bore - 0.0006, -0.0276), (bore, -0.0286), (base - 0.0024, -0.0286), (base, -0.0262), (base, -0.0102), (base - 0.0024, -0.0078), (0, -0.0078)],
        (0, 0, 0),
        (0, 1, 0),
        'crown',
        (52, 36, 22, 12),
        False,
    )
    p.lathe([(0, -0.0279), (bore, -0.0279)], (0, 0, 0), (0, 1, 0), 'dark', (18, 10, 7, 5), False)


# ---------------------------------------------------------------- çift taç
def forged(e=0.0034, m=0.0040):
    """Dövme kolun kesiti: üstte oluk, ön üstte iri pah. Satır: x, ön z, arka z, üst y, alt y, pahın eni, boyu, oluğun derinliği."""

    def shape(a):
        _, zf, zb, yt, yb, cw, cd, q = a
        s = q * 0.7
        return [(zb + e, yb), (zb, yb + e), (zb, yt - e), (zb + e, yt), (zb + e + m, yt), (zb + e + m + s, yt - q), (zf - cw - m - s, yt - q), (zf - cw - m, yt), (zf - cw, yt), (zf, yt - cd), (zf, yb + 0.0050), (zf - 0.0056, yb)]

    return shape


def dual_crown(p, d, cl, keys, base=0.0300, shape=None, k=0.0030):
    """Alt taç: SDF kelepçeler, aralarında şerit kol, ortada torna yatak tablası. cl: Clamp."""
    crown(p, S.cut(S.union(cl.ring, cl.ear, k=k).mirror(), *cl.cuts, k=0.0008))
    cl.bolts(p)
    p.strip(serit.arm(keys, shape or forged()), [8, 9, 10], (20, 11, 7, 4))
    b = base
    p.lathe([(0.0144, -0.0198), (0.0150, -0.0208), (b - 0.0024, -0.0208), (b, -0.0186), (b, -0.0100), (b - 0.0024, -0.0078), (0, -0.0078)], (0, 0, 0), (0, 1, 0), 'crown', (40, 22, 14, 8), False)
    p.lathe([(0, -0.0201), (0.0150, -0.0201)], (0, 0, 0), (0, 1, 0), 'dark', (18, 10, 7, 5), False)


def top_crown(p, d, cl, front, back, T, y0, pockets=(), holes=(), edge=0.0026, by=(0.0150, 0.0275), boss=0.0212):
    """Üst taç: üstten görünüşü verilen plaka. front/back: ortadan kelepçeye kenar [(x, z)]; pockets: [(çokgen, taban y)] üstten oyuk, holes: boydan boya delik; by: arkadaki sıkma cıvatalarının y'leri."""
    X, Z = d.X, d.Z
    plan = both(shapely.Polygon(np.vstack([[(0, front[0][1])], spline(front, 40), [(X, Z + 0.0215), (X + 0.010, Z), (X, Z - 0.0200)], spline(back, 50), [(0, back[-1][1])]])))
    hub = S.union(S.cyl((0, 0.0090, 0), (0, T, 0), boss, round_=0.0014), S.box((0, 0.0210, -0.0240), (0.0125, 0.0115, 0.0062), None, 0.0026), k=0.002)
    low = F.soften(shapely.Polygon([(0, 0.0240), (0.0210, 0.0220), (0.0240, front[0][1] - 0.007), (0, front[0][1] - 0.006)]), 0.003)
    body = S.cut(
        S.union(S.union(prism(plan, y0, T, 'y', edge), hub, k=0.003), S.union(cl.ring, cl.ear, k=0.0030).mirror(), k=0.0040),
        *[prism(both(F.soften(shapely.Polygon(q), 0.004)), y, 0.05, 'y', 0.0010) for q, y in pockets],
        *[prism(both(F.soften(shapely.Polygon(q), 0.004)), -0.05, 0.05, 'y', 0) for q in holes],
        prism(both(low), 0, T - 0.0068, 'y', 0.0008),
        *cl.cuts,
        S.cyl((0, 0, 0), (0, 0.05, 0), 0.01442),
        S.box((0, 0.02, -0.0240), (0.0008, 0.03, 0.012)),
        *[S.cyl((0.0084, y, -0.0246), (0.03, y, -0.0246), 0.0040) for y in by],
        k=0.0007,
    )
    crown(p, body, False)
    cl.bolts(p)
    steer_cap(p, T)
    for y in by:
        screw(p, (0.0084, y, -0.0246), (1, 0, 0), 0.0036, 0.0034)


def lobed(p, o, y0, y1, r, mat, n=6, depth=0.0018, far=FAR, seg=12):
    """Parmak yerleri oyuk düğme; y1 görünen yüz."""
    o = np.asarray(o, float)
    a = np.arange(n * 10) / (n * 10) * 2 * np.pi
    q = r - depth * np.clip(np.cos(a * n), 0, 1) ** 1.5
    lo = peg(o + [0, y0, 0], o + [0, y1, 0], r - depth * 0.3, seg, closed=True)
    swap(p, disc_y(np.stack([np.cos(a) * q, np.sin(a) * q], 1), min(y0, y1), max(y0, y1), o, 0.0008), lo, mat, far)


def capped_axle(d, x0, x1, h=0.0165, z0=0.0010, z1=0.0205, rb=0.0050):
    """Önden iki cıvatalı dingil kapağı (20 mm): ayağa eklenecek gövde, kesimler, sol bacağın cıvata yerleri."""
    xm = (x0 + x1) / 2 + 0.004
    q = shapely.Polygon([(-h, d.rake - 0.012), (-h, d.rake + z1 - 0.006), (-h + 0.006, d.rake + z1), (h - 0.006, d.rake + z1), (h, d.rake + z1 - 0.006), (h, d.rake - 0.012)])
    at = [(xm, e * (h - 0.0052), d.rake + z1 - 0.0034) for e in (1, -1)]
    cuts = [S.box((xm, 0, d.rake + z0 + 0.0042), (0.05, 0.05, 0.0006)).mirror(), *[S.cyl((e * x, y, z), (e * x, y, z + 0.02), rb + 0.0007) for x, y, z in at for e in (1, -1)]]
    return prism(q, x0, x1, 'x', 0.0022), cuts, at
