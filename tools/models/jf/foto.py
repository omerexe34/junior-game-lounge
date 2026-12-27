"""Fotoğraftan ölçülen tek taçlı çatallar (oyuncunun iki ürün fotoğrafı: turuncu 36, kırmızı ZEK). Ölçü birimi bacak aralığıdır; boylar dingilden.
Bacak ile ağız bileziği torna, köprü yolu ölçülen şerit (band), üstüne oturan plakalar ve plaka gömmesi ayrı levha (levha, gomme): hepsi her düzeyde keskin. Aralarındaki döküm kavisini ve ayakları katı (SDF) verir, yalnız keskin yüzlerin dışında kalanı tutulur (tektac.kavis)."""

import numpy as np
import shapely
from .catal import *
from .catal import F, M, S, bake
from . import serit
from .dokum import Cast, LEVEL
from .tektac import SINK, kavis, ince, kemer, kol, lengthen, torna
from .marka import mark

SEG = (48, 25, 13, 8)  # bacağın dilimleri
BAND = (40, 18, 9, 5)  # köprünün durakları
TOL = (0.0, 0.0002, 0.0008, 0.0026)  # torna profilinin düzeylerdeki sadeliği


def sade(q, tol):
    """Profili tol kadar sapmayla seyreltir."""
    if tol <= 0:
        return q
    return [tuple(w) for w in shapely.LineString(q).simplify(tol, preserve_topology=False).coords]


def tor(p, q, c, mat, axis=(0, 1, 0), seg=SEG, crease=34, levels=(0, 1, 2, 3)):
    for L in levels:
        p.ready.append((M.lathe(sade(q, TOL[L]), c, axis, seg[L], crease=crease), mat, LEVEL[L]))


def yay_kesit(w, a):
    """Yuvarlak yaylı köprünün kesiti: önü hafif bombeli, köşesi dolgun, arkası oyuk. a[6]: köşenin boyu, a[7]: bombe."""
    zf, zb, r, h = a[4], a[5], np.minimum(a[6], w * 0.42), a[7]
    k, g = r * 0.29, np.clip((zb - 0.030) / 0.012, 0, 1) * 0.0085  # g: arkadaki oyuk, bacağa inerken kapanır
    return [(0.0018, zb), (0, zb + 0.0018), (0, zf - h - r), (k, zf - h - k), (r, zf - h * 0.55), (w * 0.5, zf), (w - r, zf - h * 0.55), (w - k, zf - h - k), (w, zf - h - r), (w, zb + 0.0018), (w - 0.0018, zb), (w - 0.0040, zb), (w - 0.0054, zb + g), (0.0054, zb + g), (0.0040, zb)]


YAY = tuple(range(2, 9))  # bu köşeler dikişsiz


def omurga(w, a):
    """Köşeli köprünün gövdesi: dışta ve içte geniş yatık yüz, arada düz sırt. a[6:10]: dış yüzün eni, boyu, iç yüzün eni, boyu."""
    zf, zb, co, cd, ci, cj = a[4:10]
    m = np.minimum(1, (w - 0.0010) / (co + ci))
    return [(0, zb), (0, zf - cj), (ci * m, zf), (w - co * m, zf), (w, zf - cd), (w, zb)]


def durak(q, y):
    """Kolun orta çizgisi y'ye ilk indiği sık durak."""
    c = q.P[:, :, 1].mean(1)
    return int(np.argmax(c < y)) or None


def levha(p, poly, z, t, mat='lowers', b=0.0012, d=None, levels=(0, 1, 2, 3), both=True, side=1, dik=(0, 0), yum=0.0):
    """Önden görünüşü verilen, kenarı pahlı levha. z(x, y) ön yüz, t kalınlık, b pahın eni, d boyu. Yüzü düz, normali tektir.
    dik: yüzün ışığı alt ve üst ucunda bu kadar öne çevrilir (yatık geniş yüz gökyüzünü tek parça yansıtıp beyazlamasın). yum: yan yüzlerin normali ön yüze bu kadar yaklaşır (ince sırtın yanı kıl gibi parlamasın)."""
    import mapbox_earcut as ec

    d = b if d is None else d
    P = shapely.geometry.polygon.orient(shapely.Polygon(poly), 1.0)
    out = np.array(P.exterior.coords)[:-1]
    n = len(out)
    e = np.roll(out, -1, 0) - out
    e /= np.linalg.norm(e, axis=1)[:, None]
    m = np.stack([e[:, 1], -e[:, 0]], 1)  # kenarın dış dikmesi
    mm = np.roll(m, 1, 0) + m
    mit = mm / np.maximum((mm * m).sum(1), 0.35)[:, None]
    inn = out - mit * b
    h = lambda q, k=0.0: np.column_stack([q, z(q[:, 0], q[:, 1]) - k])
    A, B, C = h(inn), h(out, d), h(out, t)
    f = np.cross(A[1] - A[0], A[2] - A[0])
    g = lambda i: M.unit(np.cross(A[(i + 1) % n] - A[i], [0, 0, 1.0]))
    T = ec.triangulate_float64(inn, np.array([n], np.uint32)).reshape(-1, 3).astype(int)
    zn = M.unit(sum(np.cross(A[t_[1]] - A[t_[0]], A[t_[2]] - A[t_[0]]) for t_ in T))
    zn = zn if zn[2] > 0 else -zn
    yk = np.interp(A[:, 1], [A[:, 1].min(), A[:, 1].max()], dik)[:, None]
    V, N, K = [A], [M.unit(zn * (1 - yk) + np.array([0, 0, 1.0]) * yk)], [T]
    k = n
    for i in range(n):
        j = (i + 1) % n
        s = np.array([m[i, 0], m[i, 1], 0.0])
        bev = M.unit(s * d + zn * b) if b else s
        if yum:
            s, bev = M.unit(s + zn * yum), M.unit(bev + zn * yum)
        for q, nn in (((A[i], A[j], B[j], B[i]), bev), ((B[i], B[j], C[j], C[i]), s))[0 if b else 1 :]:
            V.append(np.array(q))
            N.append(np.tile(nn, (4, 1)))
            K.append(np.array([[0, 1, 2], [0, 2, 3]]) + k)
            k += 4
    mesh = M._outward(np.vstack(V), np.vstack(N), np.vstack(K))
    if side < 0:
        mesh = M.mirror(mesh)
    for L in levels:
        if L == 3 and b:  # uzakta pah yok
            levha(p, poly, z, t, mat, 0.0, levels=(3,), both=both, side=side, dik=dik, yum=yum)
            continue
        p.ready += [(q, mat, LEVEL[L]) for q in ((mesh, M.mirror(mesh)) if both else (mesh,))]
    return mesh


def sabit(p, mesh, mat, keep):
    """Yalnız vitrinde görünen ince baskı olduğu gibi kalır: sadeleşince harfin gözü ve çatalı kapanıyordu."""
    p.ready.append((mesh, mat, keep)) if keep == NEAR else p.add(mesh, mat, keep)


def yazi(p, name, h, at, u, n, mat='lowers', keep=HIGH, step=6.0):
    """Düz yüzde yazı: at ortası, u okuma yönü, n yüzün dikmesi."""
    from parts.shocks_ortak import dice

    V, T = dice(mark(name, h * 1000), 0, step)
    u, n = M.unit(np.asarray(u, float)), M.unit(np.asarray(n, float))
    u = M.unit(u - n * (u @ n))
    v = np.cross(n, u)
    q = np.asarray(at, float) + V[:, :1] / 1000 * u + V[:, 1:] / 1000 * v
    sabit(p, M._outward(q, np.tile(n, (len(q), 1)), T), mat, keep)


def boru_yazi(p, name, h, x, y, ang, r, z, mat='dark', e=1, up=1):
    """Dik borunun çevresine sarılan yazı. ang: 0 ön, 90 dış; e: hangi bacak, up -1: baş aşağı."""
    from parts.shocks_ortak import dice

    V, T = dice(mark(name, h * 1000), 0, 3.0)
    a = np.radians(ang) + V[:, 0] / 1000 / r * up  # önden bakana soldan sağa
    n = np.stack([np.sin(a), np.zeros(len(a)), np.cos(a)], 1)
    sabit(p, M._outward(np.array([e * x, y, z]) + n * r + np.array([0, 1.0, 0]) * (V[:, 1:] / 1000 * up), n, T), mat, NEAR)


def cizik(p, d, y, ang, w, h=0.0008, mat='steel', e=1):
    """İç borudaki yol çizgisi: w derece genişliğinde ince yay."""
    a = np.radians(np.linspace(ang - w / 2, ang + w / 2, 5))
    n = np.stack([np.sin(a), 0 * a, np.cos(a)], 1)
    c, r = np.array([e * d.X, y, d.Z]), d.r + 0.0004
    v = np.vstack([c + n * r + [0, h / 2, 0], c + n * r - [0, h / 2, 0]])
    t = np.array([q for i in range(4) for q in ((i, i + 5, i + 6), (i, i + 6, i + 1))])
    sabit(p, M._outward(v, np.vstack([n, n]), t), mat, NEAR)


def mil_yazi(p, d, name, h, x, dy=0.0, r=0.0072):
    """Dingilin önündeki açık renk yazı; teker takılıyken göbeğin içinde kalır."""
    yazi(p, name, h, (x, dy, d.rake + r), (1, 0, 0), (0, 0, 1), 'steel', NEAR)


def iplik(p, d, x, w, ys, zs, t=0.0090, b=0.0012, levels=(0, 1)):
    """Yüzeyin eğrisini izleyen ince döküm sırtı; iki ucu sivrilip gövdeye gömülür. ys: ağızdan boy, zs: bacak ekseninden ön yüz."""
    y, q = np.array(ys), w / 2 * np.array([0.3] + [1] * (len(ys) - 2) + [0.3])
    o = np.argsort(ys)
    levha(p, [(x + e * a, d.S0 + v) for e, i in ((1, 1), (-1, -1)) for v, a in list(zip(y, q))[::i]], lambda x_, y_: d.Z + np.interp(y_ - d.S0, y[o], np.array(zs)[o]), t, b=b, d=b, levels=levels, yum=0.7)


def kaburga(p, d, poly, z0, k, t=0.0120, b=0.0011, levels=(0, 1, 2, 3)):
    """Ağzın altından bacağa inen keskin döküm kaburgası. poly: [(x, ağızdan y)]; ön yüzü z0 + k * y düzlemidir."""
    levha(p, [(x, d.S0 + y) for x, y in poly], lambda x, y: d.Z + z0 + k * (y - d.S0), t, b=b, d=b, levels=levels)


def govde(p, d, prof, dip, bands, feet, cuts=(), extra=(), print_=0.022, seam=None, bevel=(), foot=0.012, join=0.008, soft=0.004, root=0.030):
    """Alt bacaklar. prof: bacağın dış çizgisi [(yarıçap, y)] ayaktan ağza; dip: (sağ, sol) bacağın altının y'si; bands: köprü şeritleri; feet: iki ayağın katıları (aynasız), ilki asıl gövde;
    extra: [(katı, kavis)] ağızdaki döküm kabartıları; cuts: kesimler; seam: bu y'nin altında köprüyü vitrinde ve yakında katı verir (döküm cepleri açılabilsin)."""
    p.print = d, print_
    S0, X, Z = d.S0, d.X, d.Z
    r0 = prof[0][0]
    solids = []
    for e, y0 in ((-1, dip[0]), (1, dip[1])):
        q = [(0, y0), (r0 - 0.0034, y0), (r0 - 0.0012, y0 + 0.0008), (r0, y0 + 0.0034)] + [w for w in prof if w[1] > y0 + 0.006]
        full = q + [(q[-1][0] - 0.0011, S0), (d.r, S0)]
        tor(p, full, (e * X, 0, Z), 'lowers')
        solids.append(lambda k, q=full, e=e: turn([(max(r - k, 0), min(max(y, y0 + k), S0 - k)) for r, y in q] + [(0, S0 - k)], (e * X, 0, Z)))
    seams = [durak(q, seam) if seam else None for q in bands]
    say = 1 if len(bands) < 2 else 0.72  # iki kollu köprüde durak kol başına azalır
    for q, s in zip(bands, seams):
        for L, keep in enumerate(LEVEL):
            p.ready += [(m, a, keep) for m, a in q.mesh(max(5, round(BAND[L] * say)), bevel if L < 3 else False, s if L < 2 else None)]
    K = [kemer(q) for q in bands]
    upper = [S.S(lambda v, f=f, y=seam: np.maximum(f(v), y - v[:, 1]), f.lo, f.hi) if seam else f for f in K]
    raw = lengthen([s(0) for s in solids] + upper)
    body = S.union(*[s(SINK) for s in solids])
    legs = S.union(body, feet[0], k=foot)
    for f in feet[1:]:
        legs = S.union(legs, f, k=0.004)
    near = body.grow(root)
    arch = [S.inter(f.grow(-SINK), near) for f in K]
    m = S.union(legs, *arch, k=join)
    for f, k in extra:
        m = S.union(m, f, k=k)
    kavis(p, 'lowers', S.cut(m, *cuts, k=soft * 0.25), raw, H['lowers'], (50, 50, 56, 56))
    low = S.union(*feet, k=0.004)
    ince(p, M.solid(low, 0.0016), 'lowers', 2)
    ince(p, M.solid(feet[0], 0.0036), 'lowers', 3)


def delik(d, r):
    """Dingil deliği."""
    return S.cyl((-0.2, 0, d.rake), (0.2, 0, d.rake), r)


TAC_KOL = (30, 18, 9, 4)


def tac(p, d, R, y1, base, keys, section, low=-0.0294, k=0.0045, bevel=(), smooth=(), hubtop=0.0, cuts=(), bore=0.0143, lip=0.0, extra=(), oval=0.0010, waist=0.0, sk=0.0110):
    """Dövme tek taç: ölçülen kol (şerit), torna yatak tablası ve boru yuvaları, aralarında kavis. section(a): kolun kesiti (serit.arm), y1: yuvanın üstü, base: tablanın yarıçapı, oval: yuvanın alt kenarının yuvarlağı;
    waist: tablanın kol içindeki dar yarıçapı (tek parça taç, kolun önü tek düz yüz kalsın), sk: o taçta kolun yuvaya kavisi (ötekilerde k)."""
    X, Z, b, c, y0 = d.X, d.Z, base, (d.X, 0, d.Z), d.low
    if waist:
        p.lod = (0.8, 1.4, *p.lod[2:])  # parlak siyah yüz üçgenlerini ele verir: kavisler sık kalır
    else:
        sk = k
    q = serit.arm(keys, section, 0.0035)
    if smooth:
        q.smooth = list(smooth)
    sock = [(d.r + 0.0002, y0 + 0.0014), (d.r + 0.0008, y0), *([(R + lip - 0.0010, y0), (R + lip, y0 + 0.0010)] if oval <= 0.0010 else [(R + lip - oval * (1 - np.sin(t)), y0 + oval * (1 - np.cos(t))) for t in np.radians([0, 22, 45, 68, 90])])] + ([(R + lip, y0 + 0.0052), (R, y0 + 0.0064)] if lip else []) + [(R, y1 - 0.0030), (R - 0.0009, y1 - 0.0010), (R - 0.0026, y1), (0, y1)]
    hub = [(bore - 0.0006, low + 0.0010), (bore, low), (b - 0.0056, low), (b - 0.0022, low + 0.0030), (b - 0.0012, low + 0.0080), (b - 0.0012, -0.0180), (b, -0.0150), (b, -0.0092), (b - 0.0010, -0.0080), (b - 0.0024, -0.0078), (0, -0.0078)]
    if waist:  # tabla kolun içinde daralır, üstünde yakaya açılır
        hub = [(bore - 0.0006, low + 0.0010), (bore, low), (waist - 0.0030, low), (waist, low + 0.0030), (waist, -0.0165), (b - 0.0022, -0.0112), (b, -0.0096), (b, -0.0088), (b - 0.0012, -0.0078), (0, -0.0078)]
    for L, keep in enumerate(LEVEL):
        p.ready += [(m, a, keep) for m, a in q.mesh(TAC_KOL[L], list(bevel) if L < 3 else False)]
    for e in (1, -1):
        tor(p, sock, (e * X, 0, Z), 'crown', seg=(48, 24, 14, 8), crease=30)
    tor(p, hub, (0, 0, 0), 'crown', seg=(56, 26, 16, 9), crease=30)
    p.lathe([(0, low + 0.0008), (bore, low + 0.0008)], (0, 0, 0), (0, 1, 0), 'dark', (18, 10, 7, 5), False)
    solid_ = lambda f: [(0, f[0][1])] + [w for w in f if w[0] > 0][1:] + [(0, f[-1][1])]
    kat = lambda f: S.S(lambda v: f(v) + SINK, f.lo, f.hi)
    parts = kol(q), torna(solid_(hub)), torna(solid_(sock), c)
    blend = S.union(S.union(kat(parts[0]), kat(parts[1]), k=k), kat(parts[2]), k=sk)
    for f, j in extra:
        blend = S.union(blend, f, k=j)
    holes = [S.cyl((e * X, y0 - 0.02, Z), (e * X, y0 + 0.02, Z), d.r + 0.0010) for e in (1, -1)] + [S.cyl((0, -0.06, 0), (0, low + 0.004, 0), bore + 0.0006)]
    kavis(p, 'crown', S.cut(S.cut(blend, tyre_relief(d), k=0.0010), *holes, *cuts), lengthen(parts), 0.0010, half=True)
    return q


def halka(p, d, x, y, r=0.0010, mat='dark', out=0.0012):
    """Borudaki yol halkası (o-ring)."""
    q = [(d.r + 0.0001, -r), (d.r + out * 0.8, -r * 0.8), (d.r + out, 0), (d.r + out * 0.8, r * 0.8), (d.r + 0.0001, r)]
    for L, n in ((0, 44), (1, 28), (2, 14)):
        p.ready.append((M.lathe(q if L < 2 else [q[0], q[2], q[4]], (x, y, d.Z), (0, 1, 0), n, crease=70), mat, LEVEL[L]))
