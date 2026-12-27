"""Rokko çatalları: bacağın önünden kalkan geniş omuzlu, yüzleri keskin köprü, bacağın arkasında hava düğmesi, dövme taç, mavi sıkışma ve kırmızı geri tepme düğmesi.
Bacaklar SDF'tir; köprü ve taç kolları şerit örgüsüdür (jf/serit.py), yüzleri telefon düzeyinde de düz ve keskin parlar."""

import numpy as np
import shapely
from jf.catal import *
from jf.catal import F, M, S
from jf import serit
from jf.dokum import *
from jf.tektac import *
from jf.kopru import *

LIBS = ('jf/serit.py', 'jf/dokum.py', 'jf/tektac.py', 'jf/kopru.py')  # değişince parça yeniden pişer (build.py)
# Sadeleştirme eşiği (vitrin, yüksek, orta, düşük): gövde başına en çok 90 KB
LOD.update({k: (1.4, 1.6, 1.7, 1.5) for k in ('zek', 'lyrix', 'spike', 'spikedj', 'altin35')}, baxxer=(2.8, 3.1, 1.9, 1.6))


# ---------------------------------------------------------------- ailenin ortak parçaları
def caps(p, d, y, rc=0.0128, damper=True, up=0.0):
    """Üst kapaklar. Sağda sıkışma: tırtıklı geniş mavi halka, üstünde küçük siyah düğme. Solda hava: alçak, dolgun siyah kapak, içi derin oyuk, dibinde anahtar yuvası."""
    y += up
    o, r, w = np.array([-d.X, y, d.Z]), d.r, (0, 1, 0)
    ring = [(r + 0.0004, -0.0004), (r + 0.0004, 0.0012), (r - 0.0006, 0.0020), (rc + 0.0008, 0.0020)]
    for c in (o, o * [-1, 1, 1]):
        swap(p, M.lathe(ring, c, w, 40, crease=30), peg(c, c + [0, 0.0020, 0], r + 0.0002, 14), 'cap')
    if damper:
        dial(p, o, 0.0018, 0.0074, rc, 'knob', 30, 0.0008, seg=14)
        p.add(M.lathe([(rc - 0.0006, 0.0074), (rc - 0.0018, 0.0082), (rc * 0.62, 0.0082)], o, w, 34, crease=30), 'knob', NEAR)
        dial(p, o, 0.0078, 0.0118, rc * 0.60, 'cap', 12, 0.0009, PLAY, 9)
        screw(p, o + [0, 0.0117, 0], w, 0.0030, 0.0003, 'flat', far=None, hexr=0.0013)
    else:
        swap(p, M.lathe([(rc, 0.0018), (rc, 0.0060), (rc - 0.0016, 0.0074), (0, 0.0078)], o, w, 34, crease=30), peg(o, o + [0, 0.0074, 0], rc, 12), 'knob')
    o = o * [-1, 1, 1]
    hi = [(rc + 0.0010, 0.0018), (rc + 0.0010, 0.0054), (rc - 0.0002, 0.0066), (rc - 0.0024, 0.0068), (rc - 0.0034, 0.0060), (rc - 0.0040, 0.0024), (0.0044, 0.0022)]
    swap(p, M.lathe(hi, o, w, 40, crease=30), Low([(rc + 0.0010, 0.0), (rc + 0.0008, 0.0054), (rc - 0.0024, 0.0068), (0, 0.0060)], o, w, 13), 'cap')
    screw(p, o + [0, 0.0023, 0], w, 0.0044, 0.0003, 'flat', 'knob', far=None, hexr=0.0021)


def feet(p, d, y, r=0.0092, h=0.0150, mat='knobB'):
    """Bacak altı: sağda çan ağızlı kırmızı geri tepme düğmesi, solda gömme somun."""
    o, w = np.array([-d.X, y, d.Z]), (0, -1, 0)
    q = lambda k, o=o: o - [0, k, 0]
    p.add(M.lathe([(r - 0.0010, -0.004), (r - 0.0010, 0.0030)], o, w, 24, crease=30), 'cap', NEAR)
    dial(p, o, -0.0026, -h + 0.0014, r, mat, 20, 0.0007, seg=11)
    p.add(M.lathe([(r - 0.0005, h - 0.0014), (r - 0.0018, h), (0.0040, h), (0.0034, h - 0.0012), (0, h - 0.0012)], o, w, 24, crease=30), mat, NEAR)
    o = o * [-1, 1, 1]
    swap(p, M.hexa(q(0.0036, o), (0, 1, 0), 0.0090, 0.0066), peg(q(-0.003, o), q(0.0036, o), 0.0088, 6), 'cap', PLAY)
    screw(p, q(0.0036, o), w, 0.0050, 0.0020, far=None)


# ---------------------------------------------------------------- ZEK: 38 mm enduro
ZEK = Dim('zek')
HOSE_ZEK = (0.215, 214, 0.0236)


def zek_arch():
    """Ağzın önünden çıkıp içeri yatan iki kalın düz kol, aralarında alçak ve düz bağ. Bağın üstüne koyu plaka oturur, arkası oyuktur; kökler bacağın içine doğru kama gibi sivrilir."""
    return serit.bridge(aci(ZEK), plate(), soft=0.0018, plug=(0.0370, 'plate', 0.0011))


SPLIT = dict(leg=(0.004, 0.004, 0.0088), up=(-0.004, 0.004, 0.0105), split=True)


def zek_lowers():
    d = ZEK
    w = [(-0.0212, 0.0386), (0.02, 0.0402), (0.08, 0.0412), (0.16, 0.0424), (0.24, 0.0438), (0.31, 0.0454)]
    foot = (0, d.rake, 0.0158), (-0.004, d.Z + 0.006, 0.0140), (0.044, d.Z + 0.004, 0.0140), 0.0556, 0.0716, 0.0028, 0.006
    p = kasa('zek', d, w, 0.0254, 0.018, foot, SPLIT, [zek_arch()], 0.0075, -0.0198, 0.0112, HOSE_ZEK, 0.0225, foot=0.013, join=0.0060)
    axle_ends(p, d, 0.0460, 0.0722, r=0.0075, ri=0.0050, flange=0.0104, xr=0.0738, mat='cap')
    feet(p, d, -0.0198, 0.0100, 0.0160, 'cap')
    # Sol kolun dış yüzündeki siyah hortum tutucusu
    p.add(M.lathe([(0.0046, -0.004), (0.0046, 0.0060), (0.0038, 0.0070), (0.0024, 0.0070), (0.0022, 0.0040), (0, 0.0040)], (0.0762, 0.3600, 0.0470), (0.94, 0.30, 0.10), 18, crease=30), 'cap', HIGH)
    bleeder(p, d, d.S0 - 0.0100, 180, r=0.0046, out=0.0252)
    return p.done()


def zek_yazi():
    """Köprü kolunun düz yüzündeki seri adı ve plakadaki marka; yalnız Ultimate'te takılır."""
    p = Cast('zek.yazi')
    q = zek_arch()
    lettering(p, q, 'ultimate', 0.0058, 0.0672, lift=0.0006)
    lettering(p, q, 'rokko', 0.0056, 0.0195, mat='dark', lift=-0.0008, both=False)
    return p.done()


def zek_crown():
    """Kısa dövme taç: yüksek yatak tablasından aşağı ve öne inen ince belli kollar, bacakların tepesi tablanın 17 mm altındadır."""
    p = Cast('zek.crown')
    d = ZEK
    top = -0.0236
    keys = [
        (0, 0.0262, -0.0266, -0.0094, -0.0290, 0.0036, 0.0044, 0.0010),
        (0.0140, 0.0258, -0.0256, -0.0096, -0.0294, 0.0036, 0.0044, 0.0020),
        (0.0250, 0.0232, -0.0170, -0.0106, -0.0318, 0.0042, 0.0054, 0.0064),
        (0.0350, 0.0230, -0.0092, -0.0136, -0.0376, 0.0048, 0.0062, 0.0070),
        (0.0460, 0.0244, -0.0062, -0.0196, -0.0466, 0.0050, 0.0066, 0.0040),
        (0.0560, 0.0250, -0.0056, -0.0240, -0.0524, 0.0050, 0.0066, 0.0006),
        (0.0670, 0.0250, -0.0050, -0.0254, -0.0540, 0.0050, 0.0066, 0),
    ]
    tac(p, d, 0.0226, d.low, top, 0.0290, keys, k=0.0034, lip=0.0006, under=0.0090)
    for x in (0.0100, -0.0100):  # yatak tablasının önündeki iki hafifletme deliği
        c = np.array([x, -0.0200, 0.0262])
        p.add(M.lathe([(0.0044, -0.0010), (0.0044, 0.0003), (0.0036, 0.0003), (0.0034, -0.0006), (0, -0.0006)], c, (0, 0, 1), 18, crease=30), 'dark', HIGH)
    caps(p, d, top, 0.0122)
    # Sol borunun üst ucunda duran kırmızı yol halkası
    p.add(M.lathe([(d.r + 0.0002, -0.0009), (d.r + 0.0012, -0.0009), (d.r + 0.0016, 0), (d.r + 0.0012, 0.0009), (d.r + 0.0002, 0.0009)], (d.X, d.low - 0.0125, d.Z), (0, 1, 0), 40, crease=70), 'knobB', HIGH)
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
    mount, holes = brake_mount(d, leg=(0.006, 0.006, 0.0110), up=(0.062, 0.010, 0.0130))
    legs = S.union(column_, S.union(foot, jaw, k=0.005), k=0.012).mirror()
    body = S.union(legs, mount, k=0.006)
    slit = S.box((X, -0.0010, d.rake + 0.022), (0.03, 0.0011, 0.022)).mirror()
    zb = d.rake + 0.0205
    at = [(e * 0.0765, 0.0082, zb) for e in (1, -1)]
    lowers(p, d, 0.0272, body, S.union(legs, mount, k=0.008), *bore(d, 0.01008, -0.0226, 0.0112), slit, *holes, *[S.cyl((x, y, z), (x, y + 0.02, z), 0.0058) for x, y, z in at], leg=0.0255)
    for x, y, z in at:
        screw(p, (x, y, z), (0, 1, 0), 0.0049, 0.0046)
    p.strip(
        serit.bridge(
            [
                (0, 0.41, 0, 0.388, 0.08, 0.0505, 0.006, 0.006, 0.0026, 0.0036, 0.0095, 0.0052, 0, 0.02),
                (0.012, 0.4108, 0.008, 0.388, 0.0798, 0.0505, 0.006, 0.006, 0.0026, 0.0036, 0.0095, 0.0052, 0, 0.02),
                (0.028, 0.413, 0.02, 0.3874, 0.079, 0.0505, 0.0062, 0.0062, 0.0028, 0.0036, 0.0095, 0.0052, 0, 0.02),
                (0.046, 0.41, 0.032, 0.38, 0.0775, 0.0505, 0.0066, 0.007, 0.003, 0.004, 0.01, 0.0056, 0.006, 0.016),
                (0.068, 0.393, 0.04, 0.366, 0.0745, 0.0505, 0.0074, 0.0084, 0.0034, 0.0044, 0.0108, 0.006, 0.009, 0.01),
                (0.085, 0.365, 0.045, 0.346, 0.07, 0.05, 0.008, 0.01, 0.0038, 0.0052, 0.0114, 0.0064, 0.0095, 0.004),
                (0.092, 0.33, 0.0485, 0.318, 0.063, 0.032, 0.0082, 0.0125, 0.004, 0.007, 0.0116, 0.0068, 0.0085, 0),
                (0.0935, 0.29, 0.0515, 0.285, 0.054, 0.02, 0.0084, 0.015, 0.0042, 0.009, 0.0118, 0.0072, 0.0025, 0),
                (0.093, 0.245, 0.055, 0.244, 0.0432, 0.015, 0.0084, 0.016, 0.0044, 0.011, 0.0118, 0.0074, 0, 0),
                (0.0905, 0.205, 0.059, 0.205, 0.033, 0.01, 0.0084, 0.016, 0.0044, 0.011, 0.0118, 0.0074, 0, 0),
            ],
            plate(),
            mat=WINDOW,
        ),
        FACE,
    )
    wiper(p, d)
    axle_ends(p, d, 0.0500, 0.0980, flange=0.0126, xr=0.1000, mat='cap')
    feet(p, d, -0.0226, 0.0098, 0.0180)
    bleeder(p, d, S0 - 0.0120, 180, r=0.0046, out=0.0270)
    hose_guide(p, d, *HOSE_BAX)
    return p.done()


def baxxer_crown():
    """Geniş dövme alt taç: yatak tablasından kelepçelere yükselen keskin hatlı kollar, önden cıvatalı uzun kelepçeler, üst borularda kauçuk takozlar."""
    p = Cast('baxxer.crown')
    d = BAX
    R, Y0, Y1 = d.r + 0.0074, d.low, 0.0340
    cl = Clamp(d, R, Y0, Y1, 38, (0.0040, 0.0240), reach=0.0096, half=0.0098, rb=0.0045)
    crown(p, S.cut(S.union(cl.ring, cl.ear, k=0.0030).mirror(), *cl.cuts, k=0.0008))
    cl.bolts(p)

    def shape(a):
        _, zf, zb, yt, yb, cw, cd, q = a
        m, e = 0.0040, 0.0034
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
            (zf - 0.0056, yb),
        ]

    keys = [
        (0, 0.0320, -0.0290, -0.0092, -0.0196, 0.0040, 0.0040, 0),
        (0.012, 0.0322, -0.0286, -0.0092, -0.0196, 0.0042, 0.0042, 0),
        (0.026, 0.0344, -0.0220, -0.0082, -0.0194, 0.0052, 0.0052, 0),
        (0.036, 0.0376, -0.0140, -0.0030, -0.0178, 0.0062, 0.0062, 0.0022),
        (0.046, 0.0416, -0.0080, 0.0060, -0.0138, 0.0070, 0.0074, 0.0050),
        (0.054, 0.0442, -0.0050, 0.0140, -0.0094, 0.0074, 0.0084, 0.0050),
        (0.062, 0.0456, -0.0030, 0.0200, -0.0058, 0.0076, 0.0090, 0.0020),
        (0.068, 0.0460, -0.0020, 0.0220, -0.0048, 0.0076, 0.0090, 0),
    ]
    p.strip(serit.arm(keys, shape), [8, 9, 10], (20, 11, 7, 4))
    p.lathe([(0.0144, -0.0198), (0.0150, -0.0208), (0.0276, -0.0208), (0.0300, -0.0186), (0.0300, -0.0100), (0.0276, -0.0078), (0, -0.0078)], (0, 0, 0), (0, 1, 0), 'crown', (40, 22, 14, 8), False)
    p.lathe([(0, -0.0201), (0.0150, -0.0201)], (0, 0, 0), (0, 1, 0), 'dark', (18, 10, 7, 5), False)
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
HOSE_LYR = (0.215, 214, 0.0214)


def lyrix_lowers():
    """ZEK'in incesi: aynı yatık kollar, ama içleri boydan boya açık; bağ bacakla aynı boyada."""
    d = LYR
    w = [(-0.0212, 0.0358), (0.02, 0.0374), (0.08, 0.0384), (0.16, 0.0396), (0.24, 0.0410), (0.31, 0.0424)]
    foot = (0, d.rake, 0.0150), (-0.004, d.Z + 0.006, 0.0130), (0.042, d.Z + 0.004, 0.0130), 0.0556, 0.0706, 0.0028, 0.006
    mount = dict(leg=(0.004, 0.004, 0.0084), up=(-0.004, 0.004, 0.0100), split=True)
    p = kasa('lyrix', d, w, 0.0238, 0.017, foot, mount, aci_kafes(d, bar=0.0006), 0.0075, -0.0198, 0.0106, HOSE_LYR, 0.0210, foot=0.013, join=0.0060, faces=KENAR)
    axle_ends(p, d, 0.0460, 0.0712, r=0.0075, ri=0.0050, flange=0.0104, xr=0.0712 + 0.0016, mat='cap')
    feet(p, d, -0.0198, 0.0094, 0.0150)
    for x in (-0.0170, 0.0170):  # çamurluğun bağlandığı iki kör cıvata
        screw(p, (x, 0.4040, 0.0600), (0, 0, 1), 0.0036, 0.0014, 'dome', 'cap', far=None)
    bleeder(p, d, d.S0 - 0.0092, 180, r=0.0042, out=0.0238 - 0.0002)
    return p.done()


def lyrix_crown():
    """ZEK'in tacı, ince boruya göre; üstündeki oluk daha derin."""
    p = Cast('lyrix.crown')
    d = LYR
    top = -0.0160
    keys = [
        (0, 0.0254, -0.0262, -0.0094, -0.0288, 0.0032, 0.0040, 0.0014),
        (0.0140, 0.0248, -0.0250, -0.0096, -0.0292, 0.0032, 0.0040, 0.0030),
        (0.0250, 0.0216, -0.0160, -0.0104, -0.0312, 0.0038, 0.0048, 0.0080),
        (0.0350, 0.0212, -0.0080, -0.0126, -0.0362, 0.0042, 0.0054, 0.0086),
        (0.0450, 0.0226, -0.0050, -0.0162, -0.0436, 0.0044, 0.0058, 0.0054),
        (0.0550, 0.0234, -0.0044, -0.0184, -0.0486, 0.0044, 0.0060, 0.0010),
        (0.0650, 0.0234, -0.0040, -0.0190, -0.0496, 0.0044, 0.0060, 0),
    ]
    tac(p, d, 0.0211, d.low, top, 0.0288, keys, k=0.0032, lip=0.0006, under=0.0090)
    caps(p, d, top, 0.0116)
    return p.done()


# ---------------------------------------------------------------- Spike: 35 mm hafif patika
SPI = Dim('spike')
HOSE_SPI = (0.215, 214, 0.0206)


def spike_lowers():
    """En incesi: dar kollar, önlerinde boydan boya keskin oluk, alçak bağ."""
    d = SPI
    w = [(-0.0212, 0.0338), (0.02, 0.0354), (0.08, 0.0364), (0.16, 0.0376), (0.24, 0.0392), (0.31, 0.0408)]
    foot = (0, d.rake, 0.0144), (-0.004, d.Z + 0.006, 0.0124), (0.040, d.Z + 0.004, 0.0124), 0.0556, 0.0696, 0.0026, 0.006
    mount = dict(leg=(0.004, 0.004, 0.0082), up=(-0.004, 0.004, 0.0096), split=True)
    q = aci(d, slim=0.0042, bar=0.0030, front=0.0034)
    q[:, 10:12] = np.maximum(q[:, 10:12] * 0.76, 0.0036)
    q[:, 12] = (0.0040, 0.0040, 0.0040, 0.0044, 0.0052, 0.0056, 0.0048, 0.0024, 0, 0, 0)
    p = kasa('spike', d, w, 0.0232, 0.015, foot, mount, [serit.bridge(q, plate(), soft=0.0024)], 0.0075, -0.0198, 0.0100, HOSE_SPI, 0.0202, foot=0.013, join=0.0060)
    axle_ends(p, d, 0.0460, 0.0702, r=0.0075, ri=0.0050, flange=0.0104, xr=0.0702 + 0.0016, mat='cap')
    feet(p, d, -0.0198, 0.0088, 0.0140)
    bleeder(p, d, d.S0 - 0.0092, 180, r=0.0042, out=0.0232 - 0.0002)
    return p.done()


def spike_crown():
    """Hafif taç: kolların üstü uçtan uca oyuk, pahları ince."""
    p = Cast('spike.crown')
    d = SPI
    top = -0.0160
    keys = [
        (0, 0.0244, -0.0254, -0.0094, -0.0284, 0.0028, 0.0034, 0.0020),
        (0.0140, 0.0236, -0.0240, -0.0096, -0.0286, 0.0028, 0.0034, 0.0044),
        (0.0250, 0.0196, -0.0140, -0.0106, -0.0302, 0.0032, 0.0040, 0.0094),
        (0.0350, 0.0194, -0.0060, -0.0128, -0.0344, 0.0036, 0.0046, 0.0098),
        (0.0450, 0.0212, -0.0034, -0.0160, -0.0412, 0.0038, 0.0050, 0.0066),
        (0.0550, 0.0224, -0.0030, -0.0182, -0.0458, 0.0038, 0.0052, 0.0014),
        (0.0640, 0.0224, -0.0026, -0.0188, -0.0466, 0.0038, 0.0052, 0),
    ]
    tac(p, d, 0.0207, d.low, top, 0.0280, keys, k=0.0030, lip=0.0005, under=0.0080)
    caps(p, d, top, 0.0116)
    return p.done()


# ---------------------------------------------------------------- Spike DJ: 35 mm, kısa yol, 26 teker
SDJ = Dim('spikedj')
HOSE_SDJ = (0.205, 214, 0.0214)


def spikedj_lowers():
    """Kısa ve dolu: penceresiz köprü, kalın ayak."""
    d = SDJ
    w = [(-0.0212, 0.0360), (0.02, 0.0380), (0.08, 0.0394), (0.16, 0.0406), (0.29, 0.0416)]
    foot = (0, d.rake, 0.0158), (-0.004, d.Z + 0.006, 0.0136), (0.040, d.Z + 0.004, 0.0136), 0.0506, 0.0680, 0.0034, 0.008
    mount = dict(leg=(0.012, 0.002, 0.0095), up=(0.066, 0.004, 0.0108))
    q = aci(d, front=0.0010)
    q[:, 12] = 0
    p = kasa('spikedj', d, w, 0.0236, 0.015, foot, mount, [serit.bridge(q, plate(), soft=0.0034)], 0.0075, -0.0198, 0.0104, HOSE_SDJ, 0.0210)
    axle_ends(p, d, 0.0410, 0.0686, r=0.0075, ri=0.0050, flange=0.0104, xr=0.0702, mat='cap')
    feet(p, d, -0.0198, 0.0092, 0.0140)
    bleeder(p, d, d.S0 - 0.0092, 180, r=0.0042, out=0.0234)
    return p.done()


def spikedj_crown():
    """Dolu dövme taç: üstünde sığ oluk."""
    p = Cast('spikedj.crown')
    d = SDJ
    top = -0.0160
    keys = [
        (0, 0.0268, -0.0262, -0.0094, -0.0292, 0.0044, 0.0050, 0),
        (0.0140, 0.0264, -0.0252, -0.0095, -0.0296, 0.0044, 0.0050, 0),
        (0.0250, 0.0244, -0.0176, -0.0102, -0.0320, 0.0050, 0.0058, 0.0016),
        (0.0350, 0.0240, -0.0096, -0.0126, -0.0372, 0.0054, 0.0064, 0.0024),
        (0.0450, 0.0248, -0.0062, -0.0160, -0.0436, 0.0056, 0.0068, 0.0012),
        (0.0550, 0.0254, -0.0056, -0.0182, -0.0474, 0.0056, 0.0070, 0),
        (0.0640, 0.0254, -0.0052, -0.0188, -0.0484, 0.0056, 0.0070, 0),
    ]
    tac(p, d, 0.0213, d.low, top, 0.0286, keys, k=0.0042)
    caps(p, d, top, 0.0116, damper=False)
    return p.done()


# ---------------------------------------------------------------- 35 Gold: sade, sağlam, altın borulu
ALT = Dim('altin35')
HOSE_ALT = (0.215, 214, 0.0212)


def altin35_lowers():
    """Dümdüz bacaklar, panosuz dolgun kemer, solda mandallı dingil."""
    d = ALT
    w = [(-0.0212, 0.0352), (0.02, 0.0368), (0.08, 0.0380), (0.16, 0.0392), (0.24, 0.0404), (0.31, 0.0416)]
    foot = (0, d.rake, 0.0152), (-0.004, d.Z + 0.006, 0.0134), (0.042, d.Z + 0.004, 0.0134), 0.0556, 0.0706, 0.0040, 0.008
    mount = dict(leg=(0.012, 0.002, 0.0095), up=(0.066, 0.004, 0.0108))
    br = serit.bridge(yuvar(d, slim=0.0010), plate(), soft=0.0060, bevel=0.0016)
    p = kasa('altin35', d, w, 0.0236, 0.014, foot, mount, [br], 0.0075, -0.0198, 0.0104, HOSE_ALT, 0.0208)
    axle_ends(p, d, 0.0460, 0.0712, r=0.0075, ri=0.0050, left=False, mat='cap')
    p.add(M.lathe([(0.0075, 0.046), (0.0075, 0.0708), (0.0110, 0.0708), (0.0110, 0.0766), (0.0098, 0.0778), (0, 0.0780)], (0, 0, d.rake), (1, 0, 0), 24, crease=30), 'cap')
    lever_plate(p, d, 0.0722, 0.0044, [(0, 0, 0.0090), (0.022, 0.0090, 0.0068), (0.054, 0.0150, 0.0050)], 'cap')
    feet(p, d, -0.0198, 0.0088, 0.0136)
    return p.done()


def altin35_crown():
    """Sade dövme taç: oluksuz, köşesi dolgun."""
    p = Cast('altin35.crown')
    d = ALT
    top = -0.0160
    keys = [
        (0, 0.0268, -0.0262, -0.0094, -0.0292, 0.0044, 0.0050, 0),
        (0.0140, 0.0264, -0.0252, -0.0095, -0.0296, 0.0044, 0.0050, 0),
        (0.0250, 0.0244, -0.0176, -0.0102, -0.0320, 0.0050, 0.0058, 0.0016),
        (0.0350, 0.0240, -0.0096, -0.0126, -0.0372, 0.0054, 0.0064, 0.0024),
        (0.0450, 0.0248, -0.0062, -0.0160, -0.0436, 0.0056, 0.0068, 0.0012),
        (0.0550, 0.0254, -0.0056, -0.0182, -0.0474, 0.0056, 0.0070, 0),
        (0.0640, 0.0254, -0.0052, -0.0188, -0.0484, 0.0056, 0.0070, 0),
    ]
    tac(p, d, 0.0215, d.low, top, 0.0286, keys, k=0.0055)
    caps(p, d, top, 0.0114, damper=False)
    return p.done()


PARTS = {f'{b}.{q}': globals()[f'{b}_{q}'] for b, k in {'baxxer': 3, 'zek': 2, 'lyrix': 2, 'spike': 2, 'spikedj': 2, 'altin35': 2}.items() for q in ('lowers', 'crown', 'top')[:k]}
PARTS['zek.yazi'] = zek_yazi
META, OCCLUDERS, SCENE = wire(
    PARTS,
    {
        'baxxer': dict(d=BAX, bike='firtina', hose=HOSE_BAX, top=0.0330, leg=0.0372, print=0.0255),
        'zek': dict(d=ZEK, bike='poyraz', hose=HOSE_ZEK, leg=-0.0175, print=0.0225),
        'lyrix': dict(d=LYR, bike='poyraz', hose=HOSE_LYR, leg=-0.0165, print=0.0210),
        'spike': dict(d=SPI, bike='yoruk', hose=HOSE_SPI, leg=-0.0165, print=0.0202),
        'spikedj': dict(d=SDJ, bike='taklaci', hose=HOSE_SDJ, leg=-0.0165, print=0.0210),
        'altin35': dict(d=ALT, bike='marti', hose=HOSE_ALT, leg=-0.0165, print=0.0208),
    },
)
GROUND = None
