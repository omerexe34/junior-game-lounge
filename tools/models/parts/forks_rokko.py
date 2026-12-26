"""Rokko çatalları: bacağın önünden kalkan geniş omuzlu köprü, ön yüzünde tek keskin sırt, bacağın arkasında hava düğmesi, akıcı dövme taç, mavi sıkışma ve kırmızı geri tepme düğmesi."""

import numpy as np
import shapely
from scipy.ndimage import gaussian_filter1d
from jf.catal import *
from jf.catal import F, M, S


# Sadeleştirme eşiği (vitrin, yüksek, orta, düşük): gövde başına en çok 90 KB
LOD.update(zek=(1.5, 1.4, 1.6, 1.25), lyrix=(1.5, 1.4, 1.6, 1.25), spike=(1.5, 1.4, 1.6, 1.25), baxxer=(1.9, 1.7, 1.8, 1.5), spikedj=(1.9, 1.6, 1.6, 1.25), altin35=(1.9, 1.6, 1.6, 1.25))


class Cast(Model):
    """Döküm gövde: yumuşak yüzeylerin özgün normali yakın düzeylerde kalır, geniş köprü yüzü boğum boğum parlamaz."""

    near = (28, 28, 14, 0)


# ---------------------------------------------------------------- ailenin ortak parçaları
def leg(d, foot, w, lip, neck=0.020, dz=0.0006):
    """Bacak ve ağız bileziği. w: [(y, çap)] ayaktan ağza; lip: bileziğin yarıçapı, neck: boyu."""
    S0, X, Z = d.S0, d.X, d.Z
    q = [(foot, w[0][1])] + w[1:] + [(S0, w[-1][1])]
    body = column(X, (foot, S0), q, [(y, v + dz) for y, v in q], Z, 2.0, 0.0032)
    ring = turn([(0, S0 - neck), (lip - 0.0020, S0 - neck), (lip, S0 - neck + 0.0048), (lip, S0 - 0.0014), (lip - 0.0012, S0), (0, S0)], (X, 0, Z))
    return S.union(body, ring, k=0.004)


def flow(pts, k=3.0):
    """Köprünün önden çizgisi: noktalardan geçen eğri, eğriliği sıçramasın diye boyunca yumuşatılmış. Bir ucu x=0'dadır (orada aynasıyla sürer), öteki uç bacağın içindedir."""
    q = spline(pts)
    turn_ = abs(q[0, 0]) < 1e-9
    q = q[::-1] if turn_ else q
    pad = np.vstack([2 * q[0] - q[12:0:-1], q, q[-2:-14:-1] * [-1, 1]])
    q = gaussian_filter1d(pad, k, axis=0)[12:-12]
    return q[::-1] if turn_ else q


def ease(pts, k=0.012):
    """[(y, z)] -> yumuşak işlev: parlak yüzde nokta aralarında boğum görünmez."""
    y = np.arange(pts[0][0] - 0.06, pts[-1][0] + 0.06, 0.001)
    a, b = pts[0], pts[1]
    z = F.lerp_z(pts)(y) - np.maximum(a[0] - y, 0) * (b[1] - a[1]) / (b[0] - a[0])
    z = gaussian_filter1d(z, k / 0.001)
    return lambda q: np.interp(q, y, z)


def bridge(outer, inner, back, front, sweep, slope, wide, rim=None, r=0.0012, soft=0.003):
    """Önden görünüşü iki eğriyle çizilen köprü; ön yüzün iki kenarında `wide` genişliğinde, `slope` eğiminde pah. rim: (eğim, genişlik) yalnız dış kenara geniş ikinci pah: keskin sırt dış çizgiye koşut döner.
    -> (katı, çokgen, arka, ön)"""
    P = F.soften(both(shapely.Polygon(np.vstack([flow(outer), flow(inner)]))), soft)
    A, bk, fy = Flat(P), F.lerp_z(back), ease(front)
    face = lambda x, y: fy(y) - (x / 0.08) ** 2 * sweep - slope * np.maximum(wide + A(x, y), 0)
    if rim:
        O = Flat(both(shapely.Polygon(np.vstack([flow(outer), [(0, outer[0][1] - 0.05), (outer[0][0], outer[0][1] - 0.05)]]))))
        fr = lambda x, y: np.minimum(face(x, y), fy(y) - (x / 0.08) ** 2 * sweep - rim[0] * np.maximum(rim[1] + O(x, y), 0))
    else:
        fr = face
    return prism(P, lambda x, y: bk(y), fr, 'z', r), P, bk, fr


def panel(P, fr, inset, box, deep, gap=0.0, only=None, r=0.0008, soft=0.0025, fade=0.0, slant=0.0):
    """Köprünün ön yüzüne gömülen pano; box: kapsadığı yer, gap: ortada bırakılan etin yarı genişliği. slant: alt kenarın dışa doğru yükselişi, fade: alt uçtaki rampanın boyu."""
    x0, y0, x1, y1 = box
    q = P.buffer(-inset).intersection(shapely.Polygon([(-0.045, y0), (0.045, y0), (x1, y0 + slant), (x1, y1), (x0, y1), (x0, y0 + slant)]))
    if only:  # dış çizgiye koşut ince oluk: kenardan (başı, sonu)
        o = shapely.unary_union([shapely.Polygon(P.exterior), shapely.box(-0.0600, 0.1, 0.0600, 0.36)])
        q = q.intersection(o.buffer(-only[0]).difference(o.buffer(-only[1])))
    if gap:
        q = q.difference(shapely.box(-gap, 0, gap, 1))
    return prism(q.buffer(-soft).buffer(soft), lambda x, y: fr(x, y) - (deep + 0.0012) * (np.clip((y - y0) / fade, 0, 1) if fade else 1) + 0.0012, lambda x, y: fr(x, y) + 0.02, 'z', r)


def hollow_back(hoop, d, ribs, wall=0.0036, skin=0.0060, lo=0.345, w=0.0026):
    """Köprünün arkasını kaburga bırakarak boşaltır; lo altı dolu kalır (yağ ve keçe yuvası)."""
    return truss(hoop.inner(wall, skin), ribs, w, lo)


def caps(p, d, y, rc=0.0128, damper=True, up=0.0):
    """Üst kapaklar. Sağda sıkışma: tırtıklı geniş mavi halka, üstünde küçük siyah düğme. Solda hava: alçak, dolgun siyah kapak, ortasında anahtar yuvası."""
    y += up
    o, r, w = np.array([-d.X, y, d.Z]), d.r, (0, 1, 0)
    ring = [(r + 0.0004, -0.0004), (r + 0.0004, 0.0012), (r - 0.0006, 0.0020), (rc + 0.0008, 0.0020)]
    for c in (o, o * [-1, 1, 1]):
        swap(p, M.lathe(ring, c, w, 40, crease=30), peg(c, c + [0, 0.0020, 0], r + 0.0002, 14), 'cap')
    if damper:
        dial(p, o, 0.0018, 0.0082, rc, 'knob', 34, 0.0006, seg=14)
        p.add(M.lathe([(rc - 0.0006, 0.0082), (rc - 0.0018, 0.0090), (rc * 0.62, 0.0090)], o, w, 34, crease=30), 'knob', NEAR)
        dial(p, o, 0.0086, 0.0134, rc * 0.58, 'cap', 12, 0.0009, PLAY, 9)
        screw(p, o + [0, 0.0133, 0], w, 0.0030, 0.0003, 'flat', far=None, hexr=0.0013)
    else:
        swap(p, M.lathe([(rc, 0.0018), (rc, 0.0060), (rc - 0.0016, 0.0074), (0, 0.0078)], o, w, 34, crease=30), peg(o, o + [0, 0.0074, 0], rc, 12), 'knob')
    o = o * [-1, 1, 1]
    hi = [(rc + 0.0010, 0.0018), (rc + 0.0010, 0.0064), (rc - 0.0002, 0.0080), (rc - 0.0030, 0.0086), (0.0052, 0.0086), (0.0044, 0.0074)]
    swap(p, M.lathe(hi, o, w, 40, crease=30), Low([(rc + 0.0010, 0.0), (rc + 0.0008, 0.0064), (rc - 0.0030, 0.0086), (0, 0.0086)], o, w, 13), 'cap')
    screw(p, o + [0, 0.0075, 0], w, 0.0044, 0.0003, 'flat', 'knob', far=None, hexr=0.0021)


def feet(p, d, y, r=0.0092, h=0.0150):
    """Bacak altı: sağda çan ağızlı kırmızı geri tepme düğmesi, solda gömme somun."""
    o, w = np.array([-d.X, y, d.Z]), (0, -1, 0)
    q = lambda k, o=o: o - [0, k, 0]
    p.add(M.lathe([(r - 0.0010, -0.004), (r - 0.0010, 0.0030)], o, w, 24, crease=30), 'cap', NEAR)
    dial(p, o, -0.0026, -h + 0.0014, r, 'knobB', 20, 0.0007, seg=11)
    p.add(M.lathe([(r - 0.0005, h - 0.0014), (r - 0.0018, h), (0.0040, h), (0.0034, h - 0.0012), (0, h - 0.0012)], o, w, 24, crease=30), 'knobB', NEAR)
    o = o * [-1, 1, 1]
    swap(p, M.hexa(q(0.0036, o), (0, 1, 0), 0.0090, 0.0066), peg(q(-0.003, o), q(0.0036, o), 0.0088, 6), 'cap', PLAY)
    screw(p, q(0.0036, o), w, 0.0050, 0.0020, far=None)


# ---------------------------------------------------------------- ZEK: 38 mm enduro
ZEK = Dim('zek')
HOSE_ZEK = (0.215, 214, 0.0244)


def zek_bridge():
    """Aileden en iri köprü: bacakla aynı genişlikte kalkar, omuzda 45 derece kırılır, tepesi düz. Ön yüzünde geniş pah ve omuzdan omuza gömme iki pano."""
    return bridge(
        [(0.0900, 0.196), (0.0918, 0.245), (0.0920, 0.290), (0.0900, 0.3280), (0.0835, 0.3580), (0.0690, 0.3860), (0.0500, 0.4050), (0.0280, 0.4120), (0, 0.4128)],
        [(0, 0.3880), (0.0190, 0.3876), (0.0310, 0.3815), (0.0400, 0.3670), (0.0442, 0.3450), (0.0462, 0.3100), (0.0490, 0.2600), (0.0540, 0.1960)],
        [(0.196, 0.014), (0.270, 0.0270), (0.306, 0.0390), (0.3300, 0.0480), (0.4128, 0.0490)],
        [(0.196, 0.0360), (0.235, 0.0470), (0.280, 0.0590), (0.320, 0.0690), (0.355, 0.0750), (0.385, 0.0772), (0.4128, 0.0770)],
        sweep=0.0085,
        slope=0.62,
        wide=0.0052,
    )


def zek_lowers():
    p = Cast('zek.lowers')
    d = ZEK
    S0, X, Z = d.S0, d.X, d.Z
    column_ = leg(d, -0.0235, [(-0.0235, 0.0350), (0.004, 0.0400), (0.05, 0.0432), (0.13, 0.0452), (0.22, 0.0472), (0.30, 0.0490)], 0.0262)
    foot = boot((0, d.rake, 0.0182), (-0.006, Z + 0.002, 0.0172), (0.056, Z + 0.003, 0.0160), 0.0556, 0.0930, 0.0060, 0.014)
    hoop, P, bk, fr = zek_bridge()
    hole = hollow(P, bk, fr, 0.336, [(0, 0.3, 0, 0.5), (0.020, 0.378, 0.028, 0.430), (0.034, 0.366, 0.066, 0.410), (0.040, 0.345, 0.100, 0.362)], wall=0.0042, skin=0.0075)
    face = panel(P, fr, 0.0078, (-0.2, 0.246, 0.2, 0.5), 0.0026, slant=0.060)
    mount, holes = brake_mount(d, leg=(0.006, 0.008, 0.0105), up=(0.056, 0.012, 0.0125))
    legs = S.union(column_, foot, k=0.012).mirror()
    body = S.union(S.union(legs, S.cut(hoop, hole, face, k=0.0008), k=0.0070), mount, k=0.006)
    lowers(p, d, 0.0262, body, S.union(legs, hoop, mount, k=0.008), *bore(d, 0.00758, -0.0222, 0.0108), *holes, leg=0.0245)
    wiper(p, d)
    axle_ends(p, d, 0.0460, 0.0936, r=0.0075, ri=0.0050, flange=0.0112, xr=0.0958, mat='cap')
    feet(p, d, -0.0222)
    bleeder(p, d, S0 - 0.0100, 180, r=0.0046, out=0.0258)
    hose_guide(p, d, *HOSE_ZEK)
    return p.done()


def zek_crown():
    """Akıcı dövme taç: ortada geniş yatak tablası, kollar bacağa doğru derinleşir, altı kemer gibi oyuk."""
    p = Cast('zek.crown')
    d = ZEK
    X = d.X
    y0, y1 = d.low, -0.0095
    body = single_crown(
        d,
        0.0266,
        y0,
        y1,
        [(0, 0.0300), (0.016, 0.0300), (0.034, 0.0330), (0.054, 0.0420)],
        [(0.060, -0.0040), (0.046, -0.0075), (0.031, -0.0170), (0.015, -0.0264), (0, -0.0284)],
        [(0, -0.0082), (0.026, -0.0086), (0.040, -0.0120), (0.054, -0.0150), (X, -0.0150)],
        [(0, -0.0290), (0.020, -0.0296), (0.034, -0.0330), (0.046, -0.0400), (0.054, -0.0438), (X, -0.0440)],
        r=0.0066,
        k=0.0060,
        fil=0.010,
    )
    crown(p, body)
    steerer(p, -0.0275)
    caps(p, d, y1)
    return p.done()


# ---------------------------------------------------------------- Baxxer: 38 mm çift taç
BAX = Dim('baxxer')
HOSE_BAX = (0.215, 212, 0.0252)


def baxxer_lowers():
    """Düz ve uzun bacaklar, yukarı daralan sivri sırtlı köprü, ayakta önden tek cıvatalı 20 mm dingil kelepçesi."""
    p = Cast('baxxer.lowers')
    d = BAX
    S0, X, Z = d.S0, d.X, d.Z
    column_ = leg(d, -0.0240, [(-0.0240, 0.0370), (0.004, 0.0420), (0.05, 0.0452), (0.13, 0.0470), (0.24, 0.0490), (0.34, 0.0506)], 0.0272, 0.026)
    foot = boot((0, d.rake, 0.0205), (-0.006, Z + 0.004, 0.0172), (0.060, Z + 0.004, 0.0158), 0.0556, 0.0972, 0.0064, 0.016)
    jaw = prism(F.hull2([((0, -0.0040, d.rake + 0.0200), 0.0092), ((0, 0.0060, d.rake), 0.0180)]), 0.0580, 0.0948, 'x', 0.0034)
    hoop, P, bk, fr = bridge(
        [(0.0930, 0.205), (0.0945, 0.255), (0.0935, 0.300), (0.0890, 0.3400), (0.0790, 0.3720), (0.0640, 0.3960), (0.0440, 0.4100), (0.0220, 0.4120), (0, 0.4085)],
        [(0, 0.3880), (0.0200, 0.3874), (0.0320, 0.3800), (0.0410, 0.3640), (0.0470, 0.3400), (0.0520, 0.3000), (0.0560, 0.2550), (0.0600, 0.205)],
        [(0.205, 0.016), (0.290, 0.0300), (0.335, 0.0440), (0.3620, 0.0532), (0.4130, 0.0545)],
        [(0.205, 0.0380), (0.250, 0.0490), (0.295, 0.0600), (0.340, 0.0710), (0.375, 0.0775), (0.4130, 0.0800)],
        sweep=0.0070,
        slope=0.70,
        wide=0.0036,
        rim=(0.62, 0.0085),
    )
    face = panel(P, fr, 0.0092, (-0.2, 0.262, 0.2, 0.4060), 0.0026, 0.0210, slant=0.050)
    hole = hollow(P, bk, fr, 0.350, [(0, 0.3, 0, 0.5), (0.022, 0.378, 0.030, 0.430), (0.036, 0.366, 0.068, 0.408)], wall=0.0040, skin=0.0050)
    mount, holes = brake_mount(d, leg=(0.006, 0.006, 0.0110), up=(0.062, 0.010, 0.0130))
    legs = S.union(column_, S.union(foot, jaw, k=0.005), k=0.012).mirror()
    body = S.union(S.union(legs, S.cut(hoop, hole, face, k=0.0008), k=0.0070), mount, k=0.006)
    slit = S.box((X, -0.0010, d.rake + 0.022), (0.03, 0.0011, 0.022)).mirror()
    zb = d.rake + 0.0205
    at = [(e * 0.0765, 0.0082, zb) for e in (1, -1)]
    lowers(p, d, 0.0272, body, S.union(legs, hoop, mount, k=0.008), *bore(d, 0.01008, -0.0226, 0.0112), slit, *holes, *[S.cyl((x, y, z), (x, y + 0.02, z), 0.0058) for x, y, z in at], leg=0.0255)
    for x, y, z in at:
        screw(p, (x, y, z), (0, 1, 0), 0.0049, 0.0046)
    wiper(p, d)
    axle_ends(p, d, 0.0500, 0.0980, flange=0.0126, xr=0.1000, mat='cap')
    feet(p, d, -0.0226, 0.0098, 0.0180)
    bleeder(p, d, S0 - 0.0120, 180, r=0.0046, out=0.0270)
    hose_guide(p, d, *HOSE_BAX)
    return p.done()


def baxxer_crown():
    """Geniş dövme alt taç: yuvarlak hatlı beşik, önden cıvatalı uzun kelepçeler, üst borularda kauçuk takozlar."""
    p = Cast('baxxer.crown')
    d = BAX
    X, Z = d.X, d.Z
    R, Y0, Y1, T = d.r + 0.0074, d.low, 0.0340, -0.0078
    front = spline([(0, 0.0310), (0.018, 0.0312), (0.034, 0.0340), (0.048, 0.0400), (0.0620, 0.0460)], 60)
    back = spline([(0.0620, -0.0010), (0.0470, -0.0060), (0.0330, -0.0150), (0.0180, -0.0240), (0, -0.0285)], 60)
    plan = both(shapely.Polygon(np.vstack([front, [(X, Z + 0.0215), (X + 0.010, Z), (X, Z - 0.0215)], back])))
    over = spline([(0.0290, T), (0.0370, -0.0050), (0.0460, 0.0050), (0.0540, 0.0160), (0.0620, 0.0230)], 40)
    under = spline([(0.0620, Y0 + 0.0008), (0.0530, -0.0084), (0.0430, -0.0160), (0.0300, -0.0212), (0.0160, -0.0226), (0, -0.0228)], 50)
    side = both(shapely.Polygon(np.vstack([[(0, T)], over, [(0.12, 0.0230), (0.12, Y0 + 0.0008)], under])))
    cl = Clamp(d, R, Y0, Y1, 38, (0.0040, 0.0240), reach=0.0096, half=0.0098, rb=0.0045)
    cradle = S.inter(prism(plan, -0.0300, 0.0260, 'y', 0.0050), prism(side, -0.06, 0.08, 'z', 0.0030), k=0.0060)
    boss = S.cyl((0, -0.0270, 0), (0, T, 0), 0.0272, round_=0.0014)
    body = S.union(S.cut(S.union(cradle, boss, k=0.004), tyre_relief(d), k=0.0020), S.union(cl.ring, cl.ear, k=0.0030).mirror(), k=0.0050)
    pk = F.soften(shapely.Polygon([(0.0330, -0.0020), (0.0450, 0.0030), (0.0470, 0.0110), (0.0455, 0.0210), (0.0460, 0.0300), (0.0330, 0.0225)]), 0.003).buffer(-0.0006)
    body = S.cut(body, prism(both(pk), lambda x, z: np.interp(np.abs(x), [0.030, 0.050], [-0.0130, -0.0020]), 0.05, 'y', 0.0012), *cl.cuts, S.cyl((0, -0.05, 0), (0, 0.02, 0), 0.0150), k=0.0008)
    crown(p, body)
    cl.bolts(p)
    steerer(p, -0.0235)
    bumper(p, d, Y1 + 0.0010, Y1 + 0.0330, 0.0052)
    return p.done()


def baxxer_top():
    """Üst taç: yassı, yuvarlak köşeli plaka, önünde boğaz için düz tabla."""
    p = Model('baxxer.top')
    d = BAX
    X, Z = d.X, d.Z
    R, Y0, T = d.r + 0.0068, 0.0140, 0.0330
    front = spline([(0.0290, 0.0510), (0.0350, 0.0475), (0.0450, 0.0435), (0.0560, 0.0450), (0.0660, 0.0480)], 40)
    back = spline([(0.0620, 0.0015), (0.0480, -0.0020), (0.0340, -0.0100), (0.0210, -0.0190), (0.0110, -0.0225)], 50)
    plan = both(shapely.Polygon(np.vstack([[(0, 0.0520), (0.0250, 0.0520)], front, [(X, Z + 0.0215), (X + 0.010, Z), (X, Z - 0.0200)], back, [(0, -0.0230)]])))
    cl = Clamp(d, R, Y0, T, 38, (0.0235,), reach=0.0092, half=0.0094, rb=0.0045)
    plate = prism(plan, 0.0180, T, 'y', 0.0026)
    boss = S.union(S.cyl((0, 0.0090, 0), (0, T, 0), 0.0212, round_=0.0014), S.box((0, 0.0210, -0.0240), (0.0125, 0.0115, 0.0062), None, 0.0026), k=0.002)
    pk = F.soften(shapely.Polygon([(0.0320, 0.0000), (0.0460, 0.0060), (0.0475, 0.0130), (0.0465, 0.0230), (0.0470, 0.0330), (0.0390, 0.0360), (0.0320, 0.0330)]), 0.004).buffer(-0.0004)
    low = F.soften(shapely.Polygon([(0, 0.0240), (0.0210, 0.0220), (0.0240, 0.0440), (0, 0.0460)]), 0.003)
    by = (0.0150, 0.0275)
    body = S.cut(
        S.union(S.union(plate, boss, k=0.003), S.union(cl.ring, cl.ear, k=0.0030).mirror(), k=0.0040),
        prism(both(pk), 0.0225, 0.05, 'y', 0.0010),
        prism(both(low), 0, 0.0262, 'y', 0.0008),
        *cl.cuts,
        S.cyl((0, 0, 0), (0, 0.05, 0), 0.01442),
        S.box((0, 0.02, -0.0240), (0.0008, 0.03, 0.012)),
        *[S.cyl((0.0084, y, -0.0246), (0.03, y, -0.0246), 0.0040) for y in by],
        k=0.0007,
    )
    crown(p, body, False)
    cl.bolts(p)
    caps(p, d, T, 0.0132, up=0.0040)
    steer_cap(p, T)
    for y in by:
        screw(p, (0.0084, y, -0.0246), (1, 0, 0), 0.0036, 0.0034)
    return p.done()


# ---------------------------------------------------------------- Lyrix: 35 mm, uzun yollu patika
LYR = Dim('lyrix')
HOSE_LYR = (0.215, 214, 0.0230)


def lyrix_lowers():
    """Yuvarlak kemer: ön yüzü çatı gibi iki yana inen tek sırt, omuzda iki uzun oluk."""
    p = Cast('lyrix.lowers')
    d = LYR
    S0, X, Z = d.S0, d.X, d.Z
    column_ = leg(d, -0.0230, [(-0.0230, 0.0320), (0.004, 0.0365), (0.05, 0.0398), (0.13, 0.0420), (0.22, 0.0438), (0.30, 0.0456)], 0.0246)
    foot = boot((0, d.rake, 0.0172), (-0.006, Z + 0.002, 0.0160), (0.050, Z + 0.003, 0.0150), 0.0556, 0.0905, 0.0060, 0.014)
    hoop, P, bk, fr = bridge(
        [(0.0870, 0.215), (0.0885, 0.262), (0.0878, 0.302), (0.0838, 0.3380), (0.0748, 0.3680), (0.0605, 0.3920), (0.0420, 0.4060), (0.0210, 0.4108), (0, 0.4116)],
        [(0, 0.3880), (0.0170, 0.3868), (0.0300, 0.3795), (0.0390, 0.3640), (0.0440, 0.3400), (0.0468, 0.3050), (0.0500, 0.2620), (0.0545, 0.2150)],
        [(0.215, 0.014), (0.275, 0.0250), (0.308, 0.0370), (0.3320, 0.0455), (0.4116, 0.0465)],
        [(0.215, 0.0345), (0.250, 0.0440), (0.290, 0.0550), (0.330, 0.0650), (0.365, 0.0705), (0.4116, 0.0725)],
        sweep=0.0080,
        slope=0.70,
        wide=0.0030,
        rim=(0.85, 0.0085),
    )
    groove = panel(P, fr, 0.0, (-0.2, 0.250, 0.2, 0.5), 0.0016, r=0.0006, soft=0.0, slant=0.050, only=(0.0112, 0.0158))
    hole = hollow(P, bk, fr, 0.340, [(0, 0.3, 0, 0.5), (0.021, 0.376, 0.029, 0.430), (0.036, 0.362, 0.066, 0.402)], wall=0.0038, skin=0.0056)
    mount, holes = brake_mount(d, leg=(0.006, 0.008, 0.0100), up=(0.052, 0.012, 0.0120))
    legs = S.union(column_, foot, k=0.012).mirror()
    body = S.union(S.union(legs, S.cut(hoop, hole, groove, k=0.0006), k=0.0070), mount, k=0.006)
    lowers(p, d, 0.0246, body, S.union(legs, hoop, mount, k=0.008), *bore(d, 0.00758, -0.0216, 0.0104), *holes, leg=0.0230)
    wiper(p, d)
    axle_ends(p, d, 0.0460, 0.0912, r=0.0075, ri=0.0050, flange=0.0108, xr=0.0932, mat='cap')
    feet(p, d, -0.0216, 0.0088, 0.0142)
    bleeder(p, d, S0 - 0.0096, 180, r=0.0043, out=0.0242)
    hose_guide(p, d, *HOSE_LYR)
    return p.done()


def lyrix_crown():
    """İnce belli dövme taç: kolların üstünde birer oluk, bacak yuvaları dolgun."""
    p = Cast('lyrix.crown')
    d = LYR
    X = d.X
    y0, y1 = d.low, -0.0100
    dip = F.soften(shapely.Polygon([(0.0300, 0.0000), (0.0440, 0.0050), (0.0455, 0.0190), (0.0440, 0.0280), (0.0300, 0.0190)]), 0.004)
    body = single_crown(
        d,
        0.0248,
        y0,
        y1,
        [(0, 0.0286), (0.016, 0.0286), (0.034, 0.0310), (0.053, 0.0385)],
        [(0.058, -0.0030), (0.044, -0.0060), (0.030, -0.0160), (0.015, -0.0258), (0, -0.0280)],
        [(0, -0.0082), (0.025, -0.0086), (0.038, -0.0125), (0.052, -0.0160), (X, -0.0160)],
        [(0, -0.0282), (0.020, -0.0288), (0.034, -0.0320), (0.045, -0.0385), (0.053, -0.0422), (X, -0.0425)],
        r=0.0058,
        k=0.0050,
        fil=0.010,
        cuts=[prism(both(dip), lambda x, z: np.interp(np.abs(x), [0.030, 0.046], [-0.0140, -0.0185]), 0.02, 'y', 0.0012)],
    )
    crown(p, body)
    steerer(p, -0.0268)
    caps(p, d, y1, 0.0118)
    return p.done()


# ---------------------------------------------------------------- Spike: 35 mm hafif patika
SPI = Dim('spike')
HOSE_SPI = (0.215, 214, 0.0218)


def spike_lowers():
    """İnce bacak, omuzlarında derin üçgen cepleri olan dar köprü, solda mandallı dingil."""
    p = Cast('spike.lowers')
    d = SPI
    S0, X, Z = d.S0, d.X, d.Z
    column_ = leg(d, -0.0225, [(-0.0225, 0.0300), (0.004, 0.0340), (0.05, 0.0368), (0.13, 0.0388), (0.22, 0.0408), (0.30, 0.0432)], 0.0240, 0.016)
    foot = boot((0, d.rake, 0.0162), (-0.006, Z + 0.002, 0.0150), (0.044, Z + 0.003, 0.0142), 0.0556, 0.0880, 0.0060, 0.014)
    hoop, P, bk, fr = bridge(
        [(0.0820, 0.235), (0.0842, 0.275), (0.0842, 0.312), (0.0800, 0.3500), (0.0690, 0.3800), (0.0520, 0.3990), (0.0320, 0.4052), (0.0140, 0.4068), (0, 0.4070)],
        [(0, 0.3880), (0.0160, 0.3876), (0.0280, 0.3820), (0.0368, 0.3690), (0.0430, 0.3460), (0.0465, 0.3100), (0.0500, 0.2700), (0.0540, 0.2350)],
        [(0.235, 0.014), (0.285, 0.0240), (0.315, 0.0360), (0.3370, 0.0445), (0.4070, 0.0455)],
        [(0.235, 0.0320), (0.268, 0.0410), (0.305, 0.0520), (0.340, 0.0610), (0.370, 0.0660), (0.4070, 0.0680)],
        sweep=0.0070,
        slope=0.60,
        wide=0.0040,
    )
    pocket = panel(P, fr, 0.0062, (-0.2, 0.278, 0.2, 0.3905), 0.0074, 0.0330, r=0.0010, soft=0.003, slant=0.040, fade=0.030)
    hole = hollow(P, bk, fr, 0.340, [(0, 0.3, 0, 0.5), (0.020, 0.378, 0.026, 0.430)], wall=0.0034, skin=0.0052)
    hole = S.inter(hole, S.box((0, 0.42, 0), (0.0380, 0.05, 0.2)))
    mount, holes = brake_mount(d, leg=(0.006, 0.008, 0.0095), up=(0.046, 0.013, 0.0112))
    legs = S.union(column_, foot, k=0.012).mirror()
    body = S.union(S.union(legs, S.cut(hoop, hole, pocket, k=0.0010), k=0.0060), mount, k=0.006)
    lowers(p, d, 0.0240, body, S.union(legs, hoop, mount, k=0.008), *bore(d, 0.00758, -0.0210, 0.0100), *holes, leg=0.0215)
    wiper(p, d)
    axle_ends(p, d, 0.0460, 0.0886, r=0.0075, ri=0.0050, flange=0.0104, xr=0.0904, mat='cap')
    feet(p, d, -0.0210, 0.0084, 0.0134)
    bleeder(p, d, S0 - 0.0086, 180, r=0.0040, out=0.0236)
    hose_guide(p, d, *HOSE_SPI)
    return p.done()


def spike_crown():
    """Hafif taç: kolların üstünde uçtan uca açılmış cepler, keskin küçük pahlar."""
    p = Cast('spike.crown')
    d = SPI
    X = d.X
    y0, y1 = d.low, -0.0100
    dip = F.soften(shapely.Polygon([(0.0300, 0.0010), (0.0430, 0.0065), (0.0436, 0.0180), (0.0430, 0.0265), (0.0300, 0.0185)]), 0.003)
    body = single_crown(
        d,
        0.0240,
        y0,
        y1,
        [(0, 0.0282), (0.016, 0.0282), (0.033, 0.0296), (0.052, 0.0360)],
        [(0.057, -0.0025), (0.043, -0.0050), (0.030, -0.0155), (0.015, -0.0256), (0, -0.0278)],
        [(0, -0.0082), (0.025, -0.0086), (0.037, -0.0120), (0.050, -0.0140), (X, -0.0140)],
        [(0, -0.0276), (0.020, -0.0280), (0.034, -0.0306), (0.045, -0.0362), (0.052, -0.0398), (X, -0.0400)],
        c=(0.0016, 0.0036),
        k=0.0040,
        fil=0.008,
        cuts=[prism(both(dip), lambda x, z: np.interp(np.abs(x), [0.030, 0.044], [-0.0180, -0.0220]), 0.02, 'y', 0.0010)],
    )
    crown(p, body)
    steerer(p, -0.0262)
    caps(p, d, y1, 0.0112)
    return p.done()


# ---------------------------------------------------------------- Spike DJ: 35 mm, kısa yol, 26 teker
SDJ = Dim('spikedj')
HOSE_SDJ = (0.205, 214, 0.0226)


def spikedj_lowers():
    """Kısa, tok bacaklar; tepesi kalın ve düz köprünün ortasında tek pano."""
    p = Cast('spikedj.lowers')
    d = SDJ
    S0, X, Z = d.S0, d.X, d.Z
    column_ = leg(d, -0.0230, [(-0.0230, 0.0320), (0.004, 0.0364), (0.05, 0.0394), (0.13, 0.0412), (0.22, 0.0428), (0.27, 0.0444)], 0.0242, 0.018)
    foot = boot((0, d.rake, 0.0176), (-0.006, Z + 0.002, 0.0160), (0.042, Z + 0.003, 0.0150), 0.0506, 0.0855, 0.0060, 0.014)
    hoop, P, bk, fr = bridge(
        [(0.0805, 0.188), (0.0822, 0.230), (0.0820, 0.268), (0.0785, 0.3040), (0.0700, 0.3340), (0.0545, 0.3600), (0.0360, 0.3725), (0.0180, 0.3755), (0, 0.3758)],
        [(0, 0.3520), (0.0170, 0.3514), (0.0290, 0.3445), (0.0372, 0.3300), (0.0418, 0.3080), (0.0440, 0.2750), (0.0468, 0.2350), (0.0515, 0.1880)],
        [(0.188, 0.014), (0.248, 0.0240), (0.281, 0.0360), (0.3040, 0.0450), (0.3758, 0.0455)],
        [(0.188, 0.0335), (0.226, 0.0430), (0.265, 0.0540), (0.303, 0.0640), (0.335, 0.0695), (0.3758, 0.0710)],
        sweep=0.0070,
        slope=0.75,
        wide=0.0040,
    )
    face = panel(P, fr, 0.0070, (-0.0400, 0.300, 0.0400, 0.5), 0.0026)
    hole = hollow(P, bk, fr, 0.306, [(0, 0.3, 0, 0.5), (0.021, 0.342, 0.028, 0.390), (0.036, 0.328, 0.064, 0.364)], wall=0.0044, skin=0.0075)
    mount, holes = brake_mount(d, leg=(0.006, 0.008, 0.0100), up=(0.048, 0.013, 0.0118))
    legs = S.union(column_, foot, k=0.012).mirror()
    body = S.union(S.union(legs, S.cut(hoop, hole, face, k=0.0008), k=0.0070), mount, k=0.006)
    lowers(p, d, 0.0242, body, S.union(legs, hoop, mount, k=0.008), *bore(d, 0.00758, -0.0216, 0.0104), *holes, leg=0.0226)
    wiper(p, d)
    axle_ends(p, d, 0.0430, 0.0862, r=0.0075, ri=0.0050, flange=0.0110, xr=0.0884, mat='cap')
    feet(p, d, -0.0216, 0.0084, 0.0126)
    hose_guide(p, d, *HOSE_SDJ)
    return p.done()


def spikedj_crown():
    """Alçak ve düz taç: üstü tek düzlem, kenarları iri pahlı."""
    p = Cast('spikedj.crown')
    d = SDJ
    X = d.X
    body = single_crown(
        d,
        0.0246,
        d.low,
        -0.0086,
        [(0, 0.0284), (0.016, 0.0284), (0.032, 0.0308), (0.050, 0.0380)],
        [(0.055, -0.0030), (0.042, -0.0060), (0.029, -0.0165), (0.014, -0.0262), (0, -0.0282)],
        [(0, -0.0080), (0.026, -0.0082), (0.040, -0.0100), (X, -0.0112)],
        [(0, -0.0300), (0.020, -0.0304), (0.034, -0.0326), (0.044, -0.0360), (0.050, -0.0380), (X, -0.0382)],
        c=(0.0020, 0.0060),
        k=0.0040,
        fil=0.009,
    )
    crown(p, body)
    steerer(p, -0.0285)
    caps(p, d, -0.0086, 0.0114, damper=False)
    return p.done()


# ---------------------------------------------------------------- 35 Gold: sade, sağlam, altın borulu
ALT = Dim('altin35')
HOSE_ALT = (0.215, 214, 0.0230)


def altin35_lowers():
    """Dümdüz bacaklar, panosuz yuvarlak kemer, solda mandallı dingil."""
    p = Cast('altin35.lowers')
    d = ALT
    S0, X, Z = d.S0, d.X, d.Z
    column_ = leg(d, -0.0230, [(-0.0230, 0.0330), (0.004, 0.0375), (0.05, 0.0410), (0.13, 0.0424), (0.22, 0.0432), (0.30, 0.0438)], 0.0240, 0.014)
    foot = boot((0, d.rake, 0.0168), (-0.006, Z + 0.002, 0.0162), (0.046, Z + 0.003, 0.0150), 0.0556, 0.0885, 0.0070, 0.012)
    path = [(0.0680, 0.225, 0.0260), (0.0678, 0.268, 0.0370), (0.0670, 0.308, 0.0480), (0.0640, 0.3440, 0.0560), (0.0560, 0.3740, 0.0590), (0.0410, 0.3920, 0.0600), (0.0210, 0.4000, 0.0604), (0, 0.4020, 0.0605)]
    side = [(0, 0.0110), (0.4, 0.0126), (1, 0.0126)]
    hoop = Loft(path, [(0, 0.0094), (90, side), (-90, side), (180, 0.0104), (45, 0.0136), (-45, 0.0136)], 0.0050)
    hole = truss(hoop.inner(0.0042, 0.0060), [(0, 0.38, 0, 0.43), (0.024, 0.380, 0.030, 0.420), (0.036, 0.360, 0.080, 0.390)], 0.0026, 0.344)
    mount, holes = brake_mount(d, leg=(0.006, 0.008, 0.0100), up=(0.048, 0.012, 0.0116))
    legs = S.union(column_, foot, k=0.012).mirror()
    body = S.union(S.union(legs, S.cut(hoop, hole, k=0.0010), k=0.0090), mount, k=0.006)
    lowers(p, d, 0.0240, body, S.union(legs, hoop, mount, k=0.008), *bore(d, 0.00758, -0.0216, 0.0104), *holes, leg=0.0224)
    wiper(p, d)
    axle_ends(p, d, 0.0460, 0.0892, r=0.0075, ri=0.0050, left=False, mat='cap')
    p.add(M.lathe([(0.0075, 0.046), (0.0075, 0.0888), (0.0110, 0.0888), (0.0110, 0.0946), (0.0098, 0.0958), (0, 0.0960)], (0, 0, d.rake), (1, 0, 0), 24, crease=30), 'cap')
    lever_plate(p, d, 0.0902, 0.0044, [(0, 0, 0.0090), (0.022, -0.0060, 0.0070), (0.058, -0.0170, 0.0052)], 'cap')
    feet(p, d, -0.0216, 0.0084, 0.0126)
    hose_guide(p, d, *HOSE_ALT)
    return p.done()


def altin35_crown():
    """Kalın, köşeli ucuz dövme taç."""
    p = Cast('altin35.crown')
    d = ALT
    X = d.X
    body = single_crown(
        d,
        0.0246,
        d.low,
        -0.0110,
        [(0, 0.0286), (0.018, 0.0286), (0.036, 0.0330), (0.053, 0.0400)],
        [(0.058, -0.0040), (0.044, -0.0080), (0.030, -0.0180), (0.014, -0.0268), (0, -0.0284)],
        [(0, -0.0082), (0.026, -0.0086), (0.042, -0.0118), (0.054, -0.0140), (X, -0.0140)],
        [(0, -0.0320), (0.022, -0.0324), (0.036, -0.0346), (0.046, -0.0386), (0.053, -0.0410), (X, -0.0412)],
        r=0.0040,
        k=0.0050,
        fil=0.006,
    )
    crown(p, body)
    steerer(p, -0.0305)
    caps(p, d, -0.0110, 0.0114, damper=False)
    return p.done()


PARTS = {f'{b}.{q}': globals()[f'{b}_{q}'] for b, k in {'baxxer': 3, 'zek': 2, 'lyrix': 2, 'spike': 2, 'spikedj': 2, 'altin35': 2}.items() for q in ('lowers', 'crown', 'top')[:k]}
META, OCCLUDERS, SCENE = wire(
    PARTS,
    {
        'baxxer': dict(d=BAX, bike='firtina', hose=HOSE_BAX, top=0.0330, leg=0.0372, print=0.0255),
        'zek': dict(d=ZEK, bike='poyraz', hose=HOSE_ZEK, leg=-0.0100, print=0.0245),
        'lyrix': dict(d=LYR, bike='poyraz', hose=HOSE_LYR, leg=-0.0105, print=0.0230),
        'spike': dict(d=SPI, bike='yoruk', hose=HOSE_SPI, leg=-0.0105, print=0.0215),
        'spikedj': dict(d=SDJ, bike='taklaci', hose=HOSE_SDJ, leg=-0.0090, print=0.0226),
        'altin35': dict(d=ALT, bike='marti', hose=HOSE_ALT, leg=-0.0114, print=0.0224),
    },
)
GROUND = None
