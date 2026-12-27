"""Rox çatalları: lastiği yakından saran kemer köprü, bacak sırtında hava kanalı, pahlı işlenmiş taç, altın iç boru. Her boru kalınlığının kemeri, omzu ve tacı kendinindir; tek taçlıların kemeri ve taç kolu şerit örgüsüdür (jf/serit.py)."""

import numpy as np
import shapely
from jf.catal import *
from jf.catal import F, M, S
from jf import serit
from jf.dokum import *
from jf.tektac import *

LIBS = ('jf/serit.py', 'jf/dokum.py', 'jf/tektac.py')
LOD.update(rox38=(1.4, 1.6, 1.7, 1.5), rox36=(1.4, 1.6, 2.0, 1.5), rox34=(1.4, 1.6, 1.7, 1.2), rox36dj=(1.7, 1.6, 1.9, 1.3))


def caps(p, d, y, up=0.0, r1=0.0146, solo=False):
    """Üst kapaklar: sağda çift halkalı sıkışma düğmesi, solda alçak hava kapağı. up: borunun taçtan taşan payı.
    solo: tek taçta geniş halka renkli, küçük düğme siyah; hava kapağı altı köşe ve siyah."""
    big, small = ('knob', 'cap') if solo else ('cap', 'knob')
    y += up
    o = np.array([-d.X, y, d.Z])
    r = d.r
    a = np.radians([k * 45 + q for k in range(8) for q in (0, 11, 13, 29, 43)])
    n = np.array([r - 0.0020, r - 0.0020, r + 0.0006, r + 0.0006, r + 0.0006] * 8)
    ring = lambda c: swap(p, disc_y(np.stack([np.cos(a) * n, np.sin(a) * n], 1), -0.0002, 0.0030, c), peg(c, c + [0, 0.0030, 0], r + 0.0003, 14), 'cap')
    ring(o)
    dial(p, o, 0.0028, 0.0104, r1, big, 30, 0.0007, seg=14)
    dial(p, o, 0.0102, 0.0146, r1 * 0.60, small, 18, 0.0006, PLAY, 9)
    screw(p, o + [0, 0.0145, 0], (0, 1, 0), 0.0030, 0.0003, 'flat', far=None, hexr=0.0014)
    o = o * [-1, 1, 1]
    ring(o)
    hi = M.lathe([(r - 0.0030, 0.0028), (r - 0.0030, 0.0056), (r - 0.0040, 0.0066), (0.0098, 0.0066)], o, (0, 1, 0), 40)
    swap(p, hi, peg(o, o + [0, 0.0066, 0], r - 0.0032, 12), 'cap')
    if solo:
        dial(p, o, 0.0062, 0.0112, 0.0116, 'cap', 32, 0.0005, seg=12)
        p.add(M.lathe([(0.0098, 0.0110), (0.0092, 0.0119), (0.0078, 0.0119), (0.0070, 0.0113), (0, 0.0113)], o, (0, 1, 0), 28), 'cap', HIGH)
        return
    dial(p, o, 0.0060, 0.0112, 0.0098, 'knob', 16, 0.0006, seg=10)


# ---------------------------------------------------------------- 40: dünya kupası çift tacı
R40 = Dim('rox40')


def arch40():
    """Köprü: bacağın önünden kanat gibi büyüyen geniş döküm kemer. Omuzda bacağın dış çizgisinden içeri döner, tepede hafif bombelidir; önü geniş pahlı, omuzunda üçgen boşaltma cebi, arkası kaburgalı. -> (kemer, arka boşluk, omuz cepleri)"""
    outer = spline([(0.0800, 0.170), (0.0862, 0.225), (0.0905, 0.280), (0.0915, 0.322), (0.0882, 0.353), (0.0785, 0.379), (0.0620, 0.3970), (0.0420, 0.4070), (0.0200, 0.4112), (0, 0.4122)], 70)
    inner = spline([(0, 0.3920), (0.0170, 0.3908), (0.0300, 0.3850), (0.0395, 0.3715), (0.0450, 0.3500), (0.0480, 0.3200), (0.0520, 0.2700), (0.0600, 0.2200), (0.0690, 0.1700)], 70)
    P = F.soften(both(shapely.Polygon(np.vstack([outer, inner]))), 0.002)
    bk = F.lerp_z([(0.17, 0.0180), (0.25, 0.0240), (0.30, 0.0330), (0.345, 0.0440), (0.372, 0.0495), (0.41, 0.0545)])
    fy = F.lerp_z([(0.17, 0.0240), (0.215, 0.0360), (0.26, 0.0500), (0.31, 0.0620), (0.35, 0.0700), (0.38, 0.0752), (0.41, 0.0785)])
    fr = lambda x, y: fy(y) - (x / 0.08) ** 2 * 0.0060
    hoop = prism(P, lambda x, y: bk(y), fr, 'z', 0, (0.0016, 0.0042), 0.0012)
    ribs = [(0, 0.38, 0, 0.43), (0.019, 0.380, 0.034, 0.420), (0.036, 0.370, 0.072, 0.402), (0.040, 0.352, 0.095, 0.356)]
    pock = F.soften(shapely.Polygon([(0.0815, 0.3600), (0.0660, 0.3790), (0.0560, 0.3700), (0.0555, 0.3380), (0.0600, 0.2850), (0.0800, 0.3150)]), 0.004)
    return hoop, hollow(P, bk, fr, 0.336, ribs, 0.0042, 0.0105), prism(both(pock), lambda x, y: fr(x, y) - 0.0058, 0.12, 'z', 0, (0.0016, 0), 0.0010)


def rox40_lowers():
    """Baştan aşağı aynı kalınlıkta bacaklar, omuzdan öne çıkan ince çember köprü, bacağın önünde dingil kulağı."""
    p = Model('rox40.lowers')
    d = R40
    S0, X, Z = d.S0, d.X, d.Z
    leg = column(
        X,
        (-0.0230, S0),
        [(-0.0230, 0.0400), (-0.010, 0.0440), (0.03, 0.0466), (0.10, 0.0486), (0.17, 0.0502), (0.24, 0.0512), (0.34, 0.0516), (S0, 0.0516)],
        [(-0.0230, 0.0400), (-0.010, 0.0440), (0.03, 0.0470), (0.10, 0.0490), (0.17, 0.0506), (0.24, 0.0514), (0.34, 0.0516), (S0, 0.0516)],
        Z,
        2.0,
        0.0035,
    )
    collar = turn([(0, S0 - 0.0200), (0.0262, S0 - 0.0200), (0.0276, S0 - 0.0165), (0.0276, S0 - 0.0014), (0.0264, S0), (0, S0)], (X, 0, Z))
    ear = boot((0, d.rake, 0.0192), (-0.0060, Z + 0.006, 0.0160), (0.0460, Z + 0.006, 0.0150), 0.0554, 0.0978, 0.0060, 0.016)
    jaw = prism(shapely.box(-0.0115, d.rake, 0.0115, d.rake + 0.0235).buffer(-0.0035).buffer(0.0035), 0.0568, 0.0962, 'x', 0.0030)
    hoop, hole, face = arch40()
    mount, holes = brake_mount(d, leg=(0.006, 0.006, 0.0110), up=(0.062, 0.010, 0.0130))
    canal = S.Tube([d.at(y, 168, 0.0243 + k) for y, k in ((0.070, -0.012), (0.092, -0.001), (0.13, 0), (0.29, 0.0010), (0.318, 0), (0.338, -0.012))], 0.0135, 0.0135, 2.4, n=60, flat=False).mirror()
    legs = S.union(S.union(S.union(leg, collar, k=0.0030), S.union(ear, jaw, k=0.004), k=0.012).mirror(), canal, k=0.0050)
    body = S.union(S.union(legs, S.cut(hoop, hole, face, k=0.0009), k=0.0075), mount, k=0.006)
    slit = S.box((X, 0, d.rake + 0.02), (0.03, 0.00115, 0.020)).mirror()
    bx = [(e * x, d.rake + 0.0160) for e in (1, -1) for x in (0.0660, 0.0868)]
    lowers(
        p,
        d,
        0.0276,
        body,
        S.union(legs, hoop, mount, k=0.008),
        *bore(d, 0.01008, -0.0212, 0.0116),
        slit,
        *holes,
        *[S.cyl((x, 0.0080, z), (x, 0.03, z), 0.0056) for x, z in bx],
    )
    wiper(p, d)
    axle_ends(p, d, 0.0500, 0.0984, flange=0.0126, xr=0.1010, mat='cap')
    foot(p, d, -0.0212)
    for a in (150,):
        bleeder(p, d, S0 - 0.0105, a, out=0.0272)
    hose_guide(p, d, *HOSE40)
    for x, z in bx:
        screw(p, (x, 0.0080, z), (0, 1, 0), 0.0049, 0.0050)
    return p.done()


def foot(p, d, y, r=0.0104, h=0.0250):
    """Bacak altları: sağda uzun geri tepme düğmesi, solda altıgen somun ve hava kapağı."""
    o = np.array([-d.X, y, d.Z])
    q = lambda k, o=o: o - [0, k, 0]
    hi = M.lathe([(r * 0.72, -0.004), (r * 0.72, 0.0016), (r, 0.0024), (r, h - 0.0016), (r - 0.0016, h), (0, h)], o, (0, -1, 0), 34, crease=30)
    swap(p, hi, peg(q(-0.002), q(h), r, 10), 'cap')
    for k in (0.0070, 0.0110):
        p.add(M.lathe([(r + 0.0003, k - 0.0008), (r + 0.0008, k), (r + 0.0003, k + 0.0008)], o, (0, -1, 0), 24), 'cap', NEAR)
    p.add(M.lathe([(r - 0.0004, h - 0.0062), (r + 0.0009, h - 0.0056), (r + 0.0009, h - 0.0026), (r - 0.0004, h - 0.0020)], o, (0, -1, 0), 24, crease=30), 'knobB', HIGH)
    o = o * [-1, 1, 1]
    swap(p, M.hexa(q(0.0042, o), (0, 1, 0), 0.0098, 0.0076), peg(q(-0.003, o), q(0.0042, o), 0.0096, 6), 'cap', PLAY)
    hi = M.lathe([(0.0070, 0.0040), (0.0070, 0.0110), (0.0058, 0.0122), (0, 0.0122)], o, (0, -1, 0), 24, crease=30)
    swap(p, hi, peg(q(0.003, o), q(0.0122, o), 0.0068, 8), 'cap', PLAY)


def rox40_crown():
    """Alt taç: ortası alçak beşik, uçları kafa borusunun yanına yükselen iki kelepçe; ön yüzde ve üstte boşaltma cepleri."""
    p = Model('rox40.crown')
    d = R40
    X, Z = d.X, d.Z
    R, Y0, Y1 = d.r + 0.0066, d.low, 0.0300
    T = -0.0078
    front = spline([(0, 0.0300), (0.016, 0.0296), (0.032, 0.0305), (0.046, 0.0350), (0.0600, 0.0420)], 60)
    back = spline([(0.0600, 0.0000), (0.0460, -0.0040), (0.0320, -0.0130), (0.0190, -0.0225), (0.0090, -0.0268), (0, -0.0275)], 60)
    plan = both(shapely.Polygon(np.vstack([front, [(X, Z + 0.0215), (X + 0.010, Z), (X, Z - 0.0215)], back])))
    over = spline([(0.0300, T), (0.0370, -0.0070), (0.0450, 0.0000), (0.0530, 0.0110), (0.0600, 0.0180)], 40)
    under = spline([(0.0600, Y0 + 0.0010), (0.0520, -0.0078), (0.0430, -0.0140), (0.0320, -0.0196), (0.0180, -0.0214), (0, -0.0216)], 50)
    view_ = both(shapely.Polygon(np.vstack([[(0, T)], over, [(0.12, 0.0180), (0.12, Y0 + 0.0010)], under])))
    cl = Clamp(d, R, Y0, Y1, 135, (0.0030, 0.0212), reach=0.0092, half=0.0092, rb=0.0043)
    bridge = S.inter(prism(plan, -0.0300, 0.0220, 'y', 0, (0.0010, 0.0024)), prism(view_, -0.06, 0.08, 'z', 0.0010), k=0.0016)
    boss = S.cyl((0, -0.0262, 0), (0, T, 0), 0.0262, round_=0.0012)
    body = S.union(S.cut(S.union(bridge, boss, k=0.003), tyre_relief(d), k=0.0020), S.union(cl.ring, cl.ear, k=0.0022).mirror(), k=0.0026)
    pk = F.soften(shapely.Polygon([(0.0325, 0.0010), (0.0440, 0.0050), (0.0500, 0.0085), (0.0482, 0.0200), (0.0500, 0.0300), (0.0440, 0.0275), (0.0325, 0.0235)]), 0.0025).buffer(-0.0008)
    deep = lambda x, z: np.interp(np.abs(x), [0.030, 0.042, 0.052], [-0.0145, -0.0085, 0.0020])
    slot = F.soften(shapely.Polygon([(0.0080, -0.0112), (0.0330, -0.0112), (0.0420, -0.0060), (0.0480, 0.0010), (0.0480, -0.0060), (0.0400, -0.0124), (0.0300, -0.0166), (0.0080, -0.0176)]), 0.0014)
    body = S.cut(
        body,
        prism(both(pk), deep, 0.04, 'y', 0.0008),
        prism(both(slot), lambda x, y: np.interp(np.abs(x), [0, 0.032, 0.05], [0.0262, 0.0265, 0.0322]), 0.08, 'z', 0.0006),
        *cl.cuts,
        S.cyl((0, -0.05, 0), (0, 0.02, 0), 0.0150),
        k=0.0006,
    )
    crown(p, body)
    cl.bolts(p)
    steerer(p, -0.0225)
    return p.done()


def rox40_top():
    """Üst taç: gidon boğazının oturduğu düz göbek, ince kollar, borular taçtan 16 mm taşar."""
    p = Model('rox40.top')
    d = R40
    X, Z = d.X, d.Z
    R = d.r + 0.0062
    Y0, T = 0.0145, 0.0330
    front = spline([(0.0290, 0.0505), (0.0330, 0.0470), (0.0420, 0.0400), (0.0540, 0.0400), (0.0660, 0.0440)], 40)
    back = spline([(0.0620, 0.0000), (0.0480, 0.0000), (0.0330, -0.0060), (0.0215, -0.0160), (0.0120, -0.0205)], 50)
    plan = both(shapely.Polygon(np.vstack([[(0, 0.0515), (0.0255, 0.0515)], front, [(X, Z + 0.0215), (X + 0.010, Z), (X, Z - 0.0200)], back, [(0, -0.0210)]])))
    cl = Clamp(d, R, Y0, T, 135, (0.0238,), reach=0.0090, half=0.0092, rb=0.0043)
    plate = prism(plan, 0.0190, T, 'y', 0, (0.0012, 0.0024))
    boss = S.union(S.cyl((0, 0.0090, 0), (0, T, 0), 0.0208, round_=0.0012), S.box((0, 0.0215, -0.0235), (0.0120, 0.0110, 0.0060), None, 0.0022), k=0.002)
    pk = F.soften(shapely.Polygon([(0.0340, 0.0050), (0.0440, 0.0085), (0.0480, 0.0120), (0.0470, 0.0200), (0.0485, 0.0310), (0.0440, 0.0325), (0.0340, 0.0350)]), 0.003).buffer(-0.0006)
    low = F.soften(shapely.Polygon([(0, 0.0240), (0.0200, 0.0220), (0.0240, 0.0440), (0, 0.0460)]), 0.003)
    body = S.union(S.union(plate, boss, k=0.0026), S.union(cl.ring, cl.ear, k=0.0022).mirror(), k=0.0026)
    by = (0.0150, 0.0275)
    body = S.cut(
        body,
        prism(both(pk), 0.0232, 0.05, 'y', 0.0008),
        prism(both(low), 0, 0.0268, 'y', 0.0008),
        *cl.cuts,
        S.cyl((0, 0, 0), (0, 0.05, 0), 0.01442),
        S.box((0, 0.02, -0.0235), (0.0008, 0.03, 0.012)),
        *[S.cyl((0.0080, y, -0.0240), (0.03, y, -0.0240), 0.0040) for y in by],
        k=0.0006,
    )
    crown(p, body, False)
    cl.bolts(p)
    caps(p, d, T, 0.0160)
    steer_cap(p, T)
    for y in by:
        screw(p, (0.0080, y, -0.0240), (1, 0, 0), 0.0036, 0.0034)
    return p.done()


HOSE40 = (0.215, 212, 0.0254)


# ---------------------------------------------------------------- tek taçlılar: ortak iskelet, ölçüsü, köprüsü ve tacı gövdenin
# Köprünün önden izi: iç kenar bacağın iç yüzünden kesintisiz çıkıp lastiği sarar, dış kenar bacağın dışından içeri döner, dizde kırılır, ortada hafif çöker. Sütunlar dokum.py ARCH ile aynı.
DIZ = np.array(
    [
        (0, 0.4150, 0, 0.3905, 0.0640, 0.0415, 0.0034, 0.0034, 0.0026, 0.0034, 0.0060, 0.0060, 0.0030, 0.012),
        (0.0200, 0.4156, 0.0165, 0.3896, 0.0640, 0.0415, 0.0034, 0.0034, 0.0026, 0.0034, 0.0060, 0.0060, 0.0030, 0.012),
        (0.0370, 0.4182, 0.0275, 0.3856, 0.0638, 0.0415, 0.0036, 0.0036, 0.0026, 0.0034, 0.0062, 0.0062, 0.0036, 0.012),
        (0.0500, 0.4165, 0.0358, 0.3790, 0.0632, 0.0410, 0.0040, 0.0040, 0.0028, 0.0036, 0.0066, 0.0064, 0.0060, 0.010),
        (0.0635, 0.3965, 0.0425, 0.3678, 0.0620, 0.0395, 0.0042, 0.0042, 0.0030, 0.0038, 0.0066, 0.0064, 0.0074, 0.007),
        (0.0748, 0.3715, 0.0468, 0.3510, 0.0606, 0.0375, 0.0044, 0.0044, 0.0032, 0.0040, 0.0066, 0.0066, 0.0072, 0.004),
        (0.0830, 0.3440, 0.0490, 0.3290, 0.0568, 0.0340, 0.0050, 0.0050, 0.0036, 0.0044, 0.0070, 0.0070, 0.0056, 0),
        (0.0866, 0.3130, 0.0508, 0.3020, 0.0506, 0.0240, 0.0062, 0.0064, 0.0044, 0.0054, 0.0080, 0.0076, 0.0024, 0),
        (0.0874, 0.2820, 0.0530, 0.2745, 0.0430, 0.0150, 0.0080, 0.0084, 0.0056, 0.0066, 0.0096, 0.0084, 0, 0),
        (0.0866, 0.2520, 0.0560, 0.2465, 0.0350, 0.0100, 0.0096, 0.0100, 0.0070, 0.0080, 0.0110, 0.0096, 0, 0),
        (0.0850, 0.2250, 0.0595, 0.2205, 0.0280, 0.0060, 0.0096, 0.0100, 0.0070, 0.0080, 0.0110, 0.0096, 0, 0),
    ]
)


# 36'nın kafes köprüsü: dıştaki kiriş dizde kırılır, içteki kemer lastiği sarar; ortada ve kökte birleşirler, arası boydan boya açıktır. Sütunlar: dış x, dış y, iç x, iç y, ön z, arka z, pah
KIRIS = np.array(
    [
        (0, 0.4140, 0, 0.4030, 0.0635, 0.0430, 0.0024),
        (0.0180, 0.4146, 0.0165, 0.4034, 0.0635, 0.0430, 0.0024),
        (0.0360, 0.4172, 0.0315, 0.4058, 0.0634, 0.0430, 0.0024),
        (0.0495, 0.4152, 0.0418, 0.4050, 0.0630, 0.0428, 0.0024),
        (0.0622, 0.3955, 0.0530, 0.3895, 0.0620, 0.0415, 0.0024),
        (0.0735, 0.3705, 0.0640, 0.3660, 0.0600, 0.0395, 0.0024),
        (0.0815, 0.3430, 0.0710, 0.3390, 0.0562, 0.0360, 0.0026),
        (0.0848, 0.3120, 0.0690, 0.3080, 0.0500, 0.0250, 0.0040),
        (0.0856, 0.2810, 0.0670, 0.2760, 0.0425, 0.0150, 0.0060),
        (0.0850, 0.2510, 0.0670, 0.2460, 0.0345, 0.0100, 0.0070),
        (0.0835, 0.2240, 0.0670, 0.2200, 0.0275, 0.0060, 0.0070),
    ]
)
KEMER = np.array(
    [
        (0, 0.4050, 0, 0.3905, 0.0612, 0.0425, 0.0024),
        (0.0165, 0.4044, 0.0150, 0.3895, 0.0612, 0.0425, 0.0024),
        (0.0298, 0.3985, 0.0262, 0.3856, 0.0612, 0.0425, 0.0024),
        (0.0405, 0.3878, 0.0345, 0.3795, 0.0610, 0.0422, 0.0024),
        (0.0496, 0.3735, 0.0418, 0.3680, 0.0602, 0.0410, 0.0024),
        (0.0556, 0.3555, 0.0463, 0.3515, 0.0584, 0.0390, 0.0024),
        (0.0598, 0.3340, 0.0486, 0.3300, 0.0548, 0.0350, 0.0026),
        (0.0690, 0.3060, 0.0505, 0.3020, 0.0490, 0.0240, 0.0040),
        (0.0710, 0.2770, 0.0528, 0.2740, 0.0418, 0.0150, 0.0060),
        (0.0720, 0.2480, 0.0555, 0.2460, 0.0340, 0.0100, 0.0060),
        (0.0730, 0.2230, 0.0590, 0.2205, 0.0272, 0.0060, 0.0060),
    ]
)


def diz(d, slim=0.0, bar=0.0, front=0.0, groove=1.0, back=1.0, q=DIZ):
    """Dizli köprü bu gövdeye göre. slim: kolun dıştan incelmesi, bar: bağın üstten alçalması, front: önün geri çekilmesi (m); groove, back: ön oluğun ve arka oyuğun derinlik çarpanı."""
    q = q.copy()
    t = np.clip((0.4150 - q[:, 1]) / (0.4150 - 0.3440), 0, 1)
    up, r = d.R - 0.374, d.S0 - (d.R - 0.374) - 0.3379
    q[:, 0] += (d.X - 0.0705) * t - slim * np.minimum(t * 2, 1)
    q[:, 1] += r * t - bar * (1 - t)
    q[:, 2] += (d.X - 0.0705 + slim * 0.35) * t
    q[:, 3] += r * t
    q[:, [1, 3]] += up
    q[:, 4] -= front
    if q.shape[1] > 12:
        q[:, 12] *= groove
        q[:, 13] *= back
    return q


def solo(id, hose, leg, ear, keys, canal=None, pinch=(-1,), axle=0.01008, tip=0.0984, collar=0.0016, mount={}, out=None, join=0.010, nut=0.0150, braces=()):
    """Tek taçlı alt bacak. leg: [(y, dış ölçü)]; ear: dingil kulağının yarıçapı; keys: -> köprünün şeridi ya da şeritleri; out: ayağın bacak ekseninden dışa taşması; canal: hava kanalı (açı, alt, üst, yarıçap, çıkıntı); pinch: sıkma cıvatalı bacaklar."""
    p = Cast(id + '.lowers')
    d = Dim(id)
    S0, X, Z = d.S0, d.X, d.Z
    D = leg[-1][1]
    c = D / 2 + collar
    x1 = X + (out or leg[0][1] / 2 + 0.0030)
    feet = boot((0, d.rake, ear), (-0.0040, Z + 0.004, leg[0][1] * 0.40), (0.0500, Z + 0.004, leg[0][1] * 0.36), 0.0554, x1, 0.0055, 0.017).mirror()
    cuts, bolts = [], []
    for e in pinch:
        jaw = prism(shapely.box(-0.0105, d.rake - 0.001, 0.0105, d.rake + ear + 0.0050).buffer(-0.0035).buffer(0.0035), *sorted((e * 0.0568, e * (x1 - 0.0010))), 'x', 0.0026)
        feet = S.union(feet, jaw, k=0.005)
        cuts.append(S.box((e * X, 0, d.rake + 0.02), (0.03, 0.0011, 0.020)))
        bolts += [(e * x, d.rake + ear - 0.0020) for x in ((0.0635, 0.0800) if len(pinch) > 1 else (0.0690,))]
    extra = []
    if canal:  # sırttaki hava kanalı: bacağa paralel, iki yanı belirgin dar kabartı, uçları uzun uzun bacağa batar
        a, y0, y1, r, h = canal
        q = [d.at(y, a, D / 2 + k - r) for y, k in ((y0, -0.0050), (y0 + 0.030, h * 0.70), (y0 + 0.056, h), (y1 - 0.040, h), (y1 - 0.016, h * 0.70), (y1, -0.0050))]
        extra = [(S.Tube(q, 2 * r, 2 * r, 2.6, n=60, flat=False).mirror(), 0.0030)]
    post, holes = brake_mount(d, **{**dict(leg=(0.008, 0.012, 0.0100), up=(0.058, 0.018, 0.0125)), **mount})
    br = keys(d)
    alt(p, d, c, [feet, post], leg, br if isinstance(br, list) else [br], *bore(d, axle, -0.0205, 0.0112), *cuts, *holes, *[S.cyl((x, 0.0072, z), (x, 0.03, z), 0.0052) for x, z in bolts], extra=extra, leg=round(D / 2, 4), join=join, **(dict(braces=braces, faces=KENAR) if braces else {}))
    wiper(p, d)
    axle_ends(p, d, 0.0500, x1 + 0.0004, r=axle - 0.00008, ri=axle - 0.0031, flange=axle + 0.0026, xr=x1 + 0.0030, mat='cap')
    foot(p, d, -0.0205, 0.0092, nut)
    bleeder(p, d, S0 - 0.0088, 150, out=c - 0.0004)
    hose_guide(p, d, *hose)
    for x, z in bolts:
        screw(p, (x, 0.0072, z), (0, 1, 0), 0.0045, 0.0046)
    return p.done()


# ---------------------------------------------------------------- 38, 36, 34: tek taçlı üçlü
HOSE38, HOSE36, HOSE34, HOSEDJ = (0.215, 212, 0.0226), (0.212, 212, 0.0214), (0.210, 212, 0.0196), (0.190, 212, 0.0216)
MOUNT = dict(leg=(0.012, 0.004, 0.0098), up=(0.066, 0.006, 0.0112))
POSTS = dict(leg=(0.004, 0.004, 0.0088), up=(-0.004, 0.004, 0.0104), split=True)  # fren kulakları: bacaktan yatay çıkan iki ayrı ayak


def solo_top(id, R, base, keys, y1=-0.0145, k=0.0045, lip=0.0008, under=0.0080):
    """Üçlünün tacı: yatak tablasından aşağı ve öne inen, önü pahlı kollar; üstü ve altı oluklu, yuvanın ağzı bilezikli."""
    p = Cast(id + '.crown')
    d = Dim(id)
    tac(p, d, R, d.low, y1, base, keys, k=k, lip=lip, under=under)
    caps(p, d, y1, 0.0016, d.r * 0.70, True)
    return p.done()


def kafes(d):
    return [serit.bridge(diz(d, q=q), kiris, soft=0.0030) for q in (KIRIS, KEMER)]


def kopru(q, soft=0.0040):
    return serit.bridge(q, plate(), soft=soft)


def rox38_lowers():
    """38: kalın bacak, geniş dizli döküm köprü; önü boydan boya oluklu, dizde derin üçgen cep."""
    leg = [(-0.022, 0.0384), (0.0, 0.0404), (0.05, 0.0424), (0.14, 0.0440), (0.24, 0.0452), (0.37, 0.0460)]
    return solo('rox38', HOSE38, leg, 0.0170, lambda d: kopru(diz(d)), (180, 0.080, 0.322, 0.0080, 0.0030), out=0.0125, mount=POSTS)


def rox38_crown():
    keys = [
        (0, 0.0276, -0.0270, -0.0094, -0.0300, 0.0046, 0.0050, 0),
        (0.0130, 0.0276, -0.0262, -0.0094, -0.0305, 0.0046, 0.0050, 0.0004),
        (0.0250, 0.0264, -0.0190, -0.0100, -0.0330, 0.0052, 0.0060, 0.0046),
        (0.0360, 0.0258, -0.0100, -0.0120, -0.0385, 0.0056, 0.0068, 0.0060),
        (0.0470, 0.0264, -0.0056, -0.0152, -0.0455, 0.0058, 0.0072, 0.0036),
        (0.0570, 0.0270, -0.0050, -0.0172, -0.0500, 0.0058, 0.0074, 0.0008),
        (0.0670, 0.0270, -0.0046, -0.0178, -0.0505, 0.0058, 0.0074, 0),
    ]
    return solo_top('rox38', 0.0228, 0.0292, keys)


def rox36_lowers():
    """36: kafes köprü; dizde dışarıdaki kiriş ile içerideki kemer arasında boydan boya üçgen pencere, bağ ince."""
    leg = [(-0.022, 0.0356), (0.0, 0.0376), (0.05, 0.0396), (0.14, 0.0412), (0.24, 0.0424), (0.37, 0.0434)]
    brace = S.cyl((0.0478, 0.4060, 0.0520), (0.0512, 0.3660, 0.0505), 0.0036).mirror()
    return solo('rox36', HOSE36, leg, 0.0160, kafes, (180, 0.092, 0.320, 0.0072, 0.0026), pinch=(), out=0.0118, mount=POSTS, braces=(brace,))


def rox36_crown():
    keys = [
        (0, 0.0268, -0.0262, -0.0094, -0.0290, 0.0040, 0.0044, 0),
        (0.0130, 0.0266, -0.0252, -0.0094, -0.0294, 0.0040, 0.0044, 0.0010),
        (0.0250, 0.0246, -0.0170, -0.0102, -0.0316, 0.0046, 0.0052, 0.0066),
        (0.0350, 0.0238, -0.0080, -0.0122, -0.0362, 0.0048, 0.0060, 0.0078),
        (0.0460, 0.0244, -0.0044, -0.0152, -0.0425, 0.0050, 0.0064, 0.0052),
        (0.0560, 0.0252, -0.0038, -0.0170, -0.0466, 0.0050, 0.0066, 0.0012),
        (0.0660, 0.0252, -0.0034, -0.0176, -0.0470, 0.0050, 0.0066, 0),
    ]
    return solo_top('rox36', 0.0217, 0.0286, keys, under=0.0090)


def rox34_lowers():
    """34: ince bacak, ince yuvarlak köprü; önünde tek ince oluk."""
    leg = [(-0.022, 0.0324), (0.0, 0.0342), (0.05, 0.0360), (0.14, 0.0376), (0.24, 0.0390), (0.37, 0.0400)]
    return solo('rox34', HOSE34, leg, 0.0150, lambda d: kopru(diz(d, 0.0050, 0.0050, 0.0050, 0.5), 0.0090), (180, 0.100, 0.312, 0.0062, 0.0022), pinch=(), collar=0.0012, out=0.0108, mount=POSTS)


def rox34_crown():
    keys = [
        (0, 0.0256, -0.0254, -0.0094, -0.0284, 0.0034, 0.0036, 0),
        (0.0130, 0.0252, -0.0242, -0.0094, -0.0286, 0.0034, 0.0036, 0.0020),
        (0.0250, 0.0224, -0.0150, -0.0104, -0.0300, 0.0038, 0.0042, 0.0080),
        (0.0350, 0.0212, -0.0060, -0.0124, -0.0336, 0.0040, 0.0048, 0.0090),
        (0.0450, 0.0220, -0.0024, -0.0152, -0.0392, 0.0042, 0.0052, 0.0066),
        (0.0550, 0.0232, -0.0018, -0.0170, -0.0430, 0.0042, 0.0054, 0.0018),
        (0.0640, 0.0232, -0.0014, -0.0176, -0.0436, 0.0042, 0.0054, 0),
    ]
    return solo_top('rox34', 0.0206, 0.0280, keys, lip=0.0006)


# ---------------------------------------------------------------- 36 DJ: 26 tekerin kısa çatalı
def rox36dj_lowers():
    """Penceresiz, dolu yüzlü köprü: boruya, korkuluğa vurunca kırılmasın."""
    leg = [(-0.022, 0.0374), (0.0, 0.0396), (0.04, 0.0414), (0.10, 0.0428), (0.335, 0.0436)]
    return solo('rox36dj', HOSEDJ, leg, 0.0184, lambda d: kopru(diz(d, 0.0, 0.0010, 0.0010, 0.35, 0.6), 0.0080), None, pinch=(1, -1), axle=0.0118, out=0.0190, mount=MOUNT)


def rox36dj_crown():
    keys = [
        (0, 0.0274, -0.0266, -0.0094, -0.0300, 0.0050, 0.0054, 0),
        (0.0130, 0.0272, -0.0258, -0.0094, -0.0305, 0.0050, 0.0054, 0),
        (0.0250, 0.0258, -0.0180, -0.0102, -0.0330, 0.0056, 0.0062, 0.0020),
        (0.0350, 0.0252, -0.0090, -0.0122, -0.0380, 0.0058, 0.0068, 0.0026),
        (0.0460, 0.0258, -0.0050, -0.0152, -0.0440, 0.0060, 0.0072, 0.0016),
        (0.0560, 0.0264, -0.0044, -0.0170, -0.0476, 0.0060, 0.0074, 0),
        (0.0660, 0.0264, -0.0040, -0.0176, -0.0480, 0.0060, 0.0074, 0),
    ]
    return solo_top('rox36dj', 0.0218, 0.0288, keys)


PARTS = {'rox40.lowers': rox40_lowers, 'rox40.crown': rox40_crown, 'rox40.top': rox40_top, 'rox38.lowers': rox38_lowers, 'rox38.crown': rox38_crown, 'rox36.lowers': rox36_lowers, 'rox36.crown': rox36_crown, 'rox34.lowers': rox34_lowers, 'rox34.crown': rox34_crown, 'rox36dj.lowers': rox36dj_lowers, 'rox36dj.crown': rox36dj_crown}
META, OCCLUDERS, SCENE = wire(
    PARTS,
    {
        'rox40': dict(d=R40, bike='firtina', hose=HOSE40, top=0.0330, leg=0.0490),
        'rox38': dict(d=Dim('rox38'), bike='poyraz', hose=HOSE38, leg=-0.0129, print=0.0222),
        'rox36': dict(d=Dim('rox36'), bike='yoruk', hose=HOSE36, leg=-0.0129, print=0.0210),
        'rox34': dict(d=Dim('rox34'), bike='yoruk', hose=HOSE34, leg=-0.0129, print=0.0193),
        'rox36dj': dict(d=Dim('rox36dj'), bike='taklaci', hose=HOSEDJ, leg=-0.0129, print=0.0218),
    },
)
GROUND = None
