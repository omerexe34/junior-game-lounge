"""Rox çatalları: lastiği yakından saran kemer köprü, bacak sırtında hava kanalı, pahlı işlenmiş taç, altın iç boru. Her boru kalınlığının kemeri, omzu ve tacı kendinindir; tek taçlıların kemeri ve taç kolu şerit örgüsüdür (jf/serit.py)."""

import numpy as np
import shapely
from jf.catal import *
from jf.catal import F, M, S
from jf import serit
from jf.dokum import *
from jf.tektac import *
from jf.tektac import tac as tac_eski
from jf.foto import *

LIBS = ('jf/serit.py', 'jf/dokum.py', 'jf/tektac.py', 'jf/foto.py')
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
HOSE38, HOSE36, HOSE34, HOSEDJ = (0.215, 212, 0.0226), (0.212, 192, 0.0221), (0.210, 212, 0.0196), (0.190, 212, 0.0216)
MOUNT = dict(leg=(0.012, 0.004, 0.0098), up=(0.066, 0.006, 0.0112))
POSTS = dict(leg=(0.004, 0.004, 0.0088), up=(-0.004, 0.004, 0.0104), split=True)  # fren kulakları: bacaktan yatay çıkan iki ayrı ayak


def solo_top(id, R, base, keys, y1=-0.0145, k=0.0045, lip=0.0008, under=0.0080):
    """Üçlünün tacı: yatak tablasından aşağı ve öne inen, önü pahlı kollar; üstü ve altı oluklu, yuvanın ağzı bilezikli."""
    p = Cast(id + '.crown')
    d = Dim(id)
    tac_eski(p, d, R, d.low, y1, base, keys, k=k, lip=lip, under=under)
    caps(p, d, y1, 0.0016, d.r * 0.70, True)
    return p.done()


def kafes(d):
    return [serit.bridge(diz(d, q=q), kiris, soft=0.0030) for q in (KIRIS, KEMER)]


def kopru(q, soft=0.0040):
    return serit.bridge(q, plate(), soft=soft)


def mavi(p, d, y, c0='knob', c1='cap'):
    """Üst kapaklar: sağda geniş tırtıklı halka, üstünde küçük siyah düğme; solda alçak, kanatlı hava kapağı."""
    w = (0, 1, 0)
    o, r = np.array([-d.X, y, d.Z]), d.r
    swap(p, M.lathe([(r + 0.0012, -0.0006), (r + 0.0012, 0.0008), (r - 0.0004, 0.0016), (0.0120, 0.0016)], o, w, 40, crease=30), peg(o, o + [0, 0.0014, 0], r + 0.0008, 14), c1)
    dial(p, o, 0.0012, 0.0072, r + 0.0002, c0, 36, 0.0010, seg=16)
    p.add(M.lathe([(r - 0.0012, 0.0071), (r - 0.0046, 0.0094), (0.0096, 0.0098)], o, w, 36, crease=30), c0, HIGH)
    dial(p, o, 0.0088, 0.0124, 0.0092, c1, 14, 0.0010, PLAY, 9)
    screw(p, o + [0, 0.0123, 0], w, 0.0034, 0.0003, 'flat', far=None, hexr=0.0015)
    o = o * [-1, 1, 1]
    swap(p, M.lathe([(r + 0.0004, -0.0006), (r + 0.0004, 0.0014), (r - 0.0008, 0.0030), (0.0130, 0.0056), (0.0070, 0.0078), (0, 0.0080)], o, w, 40, crease=30), Low([(r, 0.0), (r, 0.0024), (0.0120, 0.0058), (0, 0.0078)], o, w, 14), c0)
    p.add(M.solid(S.box(o + [0, 0.0066, 0], (0.0118, 0.0026, 0.0022), None, 0.0008), 0.0006), c0, HIGH)


# Tek parça yay köprü: önden yarım çember, her yerinde aynı kalınlıkta, düz tenli; kolu bacağın bütün önünü kaplayarak ağzın altında bacağa karışır.
# Boylar ağızdan (S0), enler bacak ekseninden; dış x, dış y, iç x, iç y, ön z, arka z (bacak ekseninden), köşenin boyu, bombe
YAYIM = np.array(
    [
        (-0.0700, 0.0818, -0.0700, 0.0592, 0.0500, 0.0370, 0.0046, 0.0008),
        (-0.0550, 0.0803, -0.0585, 0.0578, 0.0499, 0.0369, 0.0046, 0.0008),
        (-0.0400, 0.0756, -0.0472, 0.0540, 0.0496, 0.0365, 0.0046, 0.0008),
        (-0.0235, 0.0662, -0.0370, 0.0478, 0.0490, 0.0355, 0.0046, 0.0009),
        (-0.0080, 0.0508, -0.0283, 0.0380, 0.0480, 0.0330, 0.0048, 0.0010),
        (0.0045, 0.0318, -0.0226, 0.0242, 0.0462, 0.0290, 0.0052, 0.0014),
        (0.0135, 0.0110, -0.0208, 0.0085, 0.0430, 0.0225, 0.0062, 0.0024),
        (0.0190, -0.0075, -0.0205, -0.0085, 0.0388, 0.0130, 0.0092, 0.0050),
        (0.0196, -0.0225, -0.0196, -0.0230, 0.0318, 0.0060, 0.0125, 0.0080),
        (0.0172, -0.0370, -0.0172, -0.0372, 0.0244, 0.0030, 0.0130, 0.0078),
        (0.0140, -0.0480, -0.0140, -0.0482, 0.0198, 0.0010, 0.0110, 0.0060),
    ]
)


def yayla(d, q=YAYIM, dx=0.0, dy=0.0, dz=0.0):
    """Köprü yolunu bu gövdenin ölçüsüne taşır. dx, dy: yayın genişlemesi ve yükselmesi (tepede tam), dz: önün kayması."""
    q = q.copy()
    q[0, [0, 2]] = -d.X
    t = np.clip(q[:, 1] / q[0, 1], 0, 1)
    k = d.X / 0.0700
    q[:, 0] = np.where(q[:, 0] < 0, (q[:, 0] + 0.07 * 0) * k, q[:, 0])
    q[:, 2] *= np.where(q[:, 1] > 0.03, k, 1)
    q[:, [0, 2]] += d.X
    q[0, [0, 2]] = 0
    q[:, [1, 3]] += d.S0 + dy * t[:, None]
    q[:, 4:6] += d.Z + dz
    return q


def ayak36(d, e, x0, x1, top=0.038, pinch=False, r=0.0150, ribs=((0.0010, 0.0050), (0.0128, 0.0046))):
    """Ayak: kısa dingil yuvası, ondan bacağa üçgen iki ince kaburga çıkar; pinch: altta sıkma kulağı. e: hangi bacak. ribs: (iç yüzden uzaklık, kalınlık)."""
    f = boot((0, d.rake, r), (-0.0020, d.Z + 0.006, 0.0105), (0.0240, d.Z + 0.0140, 0.0070), x0, x1, 0.0030, 0.010)
    for k, w in ribs:
        f = S.union(f, boot((0.0015, d.rake + 0.0004, r - 0.0012), (0.0, d.Z + 0.008, 0.0090), (top, d.Z + 0.0165, 0.0045), x0 + k, x0 + k + w, 0.0016, 0.012), k=0.0030)
    if pinch:
        lug = prism(F.hull2([((0, -0.004, d.rake), 0.0120), ((0, -0.0195, d.rake + 0.0020), 0.0070)]), x0 + 0.0012, x1 - 0.0030, 'x', 0.0026)
        f = S.union(f, lug, k=0.004)
    if e < 0:
        g, lo, hi = f, f.lo, f.hi
        f = S.S(lambda v: g(v * [-1, 1, 1]), [-hi[0], lo[1], lo[2]], [-lo[0], hi[1], hi[2]])
    return f


def dibi(p, d, dip, r=(0.0084, 0.0056), h=(0.0140, 0.0150), mat='cap'):
    """Bacak altı: sağda uzun siyah geri tepme düğmesi, solda ince hava başlığı."""
    w = (0, -1, 0)
    for e, y, R, L in ((-1, dip[0], r[0], h[0]), (1, dip[1], r[1], h[1])):
        o = np.array([e * d.X, y, d.Z])
        hi = M.lathe([(R + 0.0014, -0.002), (R + 0.0014, 0.0012), (R, 0.0020), (R, L - 0.0012), (R - 0.0012, L), (R * 0.5, L), (R * 0.42, L - 0.0010), (0, L - 0.0010)], o, w, 34, crease=30)
        swap(p, hi, peg(o + [0, 0.002, 0], o - [0, L, 0], R, 10), mat)
        for k in np.linspace(0.35, 0.75, 3) if e < 0 else ():
            p.add(M.lathe([(R - 0.0001, k * L - 0.0006), (R + 0.0005, k * L), (R - 0.0001, k * L + 0.0006)], o, w, 26), mat, NEAR)


def tikac(p, d, y, x, z, n=(0, 0, 1)):
    """Köprünün iç kenarındaki siyah hortum tutucusu."""
    f = S.union(S.box((x, y, z), (0.0056, 0.0044, 0.0032), None, 0.0014), S.cyl((x - 0.0040, y - 0.0044, z + 0.0018), (x - 0.0040, y + 0.0044, z + 0.0018), 0.0042, round_=0.0008), k=0.0010)
    p.cast(M.solid(S.cut(f, S.cyl((x - 0.0044, y - 0.02, z + 0.0022), (x - 0.0044, y + 0.02, z + 0.0022), 0.0024), k=0.0003), 0.0008), 'plastic', HIGH)


def rox36_lowers():
    """36: fotoğraftaki düz bacak, tek parça yarım çember köprü; ağızda ince bilezik, içte ve dışta döküm çıkıntıları, köprünün dibinde iki uzun cep."""
    p = Cast('rox36.lowers')
    d = Dim('rox36')
    S0, X, Z = d.S0, d.X, d.Z
    prof = [(0.0213, 0.0), (0.0216, 0.05), (0.0218, 0.14), (0.0220, 0.24), (0.0221, S0 - 0.0215), (0.0226, S0 - 0.0190), (0.0243, S0 - 0.0165), (0.0245, S0 - 0.0140), (0.0245, S0 - 0.0010)]
    dip = (-0.0080, -0.0120)
    br = serit.bridge(yayla(d), yay_kesit, soft=0.0075, bevel=0.0009, smooth=YAY)
    post, holes = brake_mount(d, **POSTS)
    feet = [S.union(ayak36(d, -1, 0.0556, 0.0750, pinch=True), ayak36(d, 1, 0.0556, 0.0860), k=0.0001), post]
    # Ağızdaki dökümler: içte burun (hava tahliyesinin yuvası), dışta yassı kulak
    burun = [S.union(S.cyl(d.at(S0 - 0.0052, a, 0.012, e), d.at(S0 - 0.0052, a, r, e), 0.0040, round_=0.0010), S.cyl(d.at(S0 - 0.0100, a, 0.012, e), d.at(S0 - 0.0100, a, r - 0.0020, e), 0.0040, round_=0.0010), k=0.004) for e in (1, -1) for a, r in ((-76, 0.0278), (100, 0.0262))]
    cep = []
    for e in (1, -1):
        for a, w in ((-0.0088, 0.0036), (0.0026, 0.0036)):  # köprünün dibindeki iki uzun cep: aşağı doğru sivrilir
            c = shapely.Polygon([(X + a - w, S0 + 0.0010), (X + a + w * 0.6, S0 + 0.0030), (X + a + w, S0 - 0.0060), (X + a + w * 0.9, S0 - 0.0300), (X + a + w * 0.2, S0 - 0.0300)])
            c = shapely.affinity.scale(c, e, 1, origin=(0, 0))
            cep.append(prism(F.soften(c, 0.0010), lambda x, y: Z + np.interp(y, [S0 - 0.036, S0 - 0.030, S0 - 0.022, S0 - 0.010, S0, S0 + 0.004], [0.0250, 0.0250, 0.0274, 0.0330, 0.0374, 0.0460]), 0.09, 'z', 0.0006))
    cuts = [delik(d, 0.0101), *holes, *cep]
    govde(p, d, prof, dip, [br], feet, cuts, [(b, 0.0030) for b in burun], print_=0.0220, seam=S0 + 0.0060)
    wiper(p, d)
    axle_ends(p, d, 0.0500, 0.0864, r=0.0100, ri=0.0062, flange=0.0112, xr=0.0776, mat='cap')
    dibi(p, d, dip)
    y, z = -0.0195, d.rake + 0.0020
    screw(p, (-0.0660, y, z + 0.0066), (0, 0, 1), 0.0040, 0.0016, 'flat', hexr=0.0020)
    for e in (1, -1):
        bleeder(p, d, S0 - 0.0330, 180, r=0.0044, out=0.0216) if e > 0 else None
    tikac(p, d, S0 + 0.0215, 0.0545, Z + 0.0480)
    hose_guide(p, d, *HOSE36)
    return p.done()


def kol36(a):
    """Yayın kesiti: üstü düz, önü iki geniş pahla kırılır."""
    _, zf, zb, yt, yb, cw, cd, cb = a
    e = 0.0026
    return [(zb + e, yb), (zb, yb + e), (zb, yt - e), (zb + e, yt), (zf - cw, yt), (zf, yt - cd), (zf, yb + cb), (zf - cb * 0.8, yb)]


KOL36 = [
    # x, ön z, arka z, üst y, alt y, ön üst pahın eni ve boyu, ön alt pah
    (0, 0.0262, -0.0258, -0.0094, -0.0318, 0.0050, 0.0060, 0.0030),
    (0.0120, 0.0262, -0.0252, -0.0094, -0.0318, 0.0050, 0.0060, 0.0030),
    (0.0205, 0.0258, -0.0226, -0.0096, -0.0326, 0.0052, 0.0064, 0.0034),
    (0.0265, 0.0254, -0.0186, -0.0104, -0.0380, 0.0054, 0.0068, 0.0040),
    (0.0330, 0.0252, -0.0140, -0.0154, -0.0440, 0.0056, 0.0072, 0.0044),
    (0.0415, 0.0252, -0.0096, -0.0240, -0.0530, 0.0056, 0.0072, 0.0044),
    (0.0480, 0.0254, -0.0074, -0.0290, -0.0635, 0.0056, 0.0072, 0.0040),
    (0.0525, 0.0256, -0.0062, -0.0312, -0.0730, 0.0056, 0.0072, 0.0030),
    (0.0590, 0.0258, -0.0056, -0.0328, -0.0750, 0.0056, 0.0072, 0.0026),
    (0.0660, 0.0258, -0.0052, -0.0332, -0.0750, 0.0056, 0.0072, 0.0026),
]


def rox36_crown():
    """36'nın tacı: yüksek, oyma yay; kollar tabladan derin, köşeli omuzlu yuvalara iner. Mavi kapaklar."""
    p = Cast('rox36.crown')
    d = Dim('rox36')
    top = -0.0335
    tac(p, d, 0.0217, top, 0.0288, KOL36, kol36, k=0.0050, bevel=(3, 4, 5, 6))
    mavi(p, d, top)
    halka(p, d, d.X, d.low - 0.0480, 0.0009)
    return p.done()


def esnet(K, d, top, low=None, x0=0.0700, e=1.0):
    """36'nın kol çizgisini başka çatalın ölçüsüne taşır: x boru aralığına, üst kenar yuvanın üstüne, alt kenar yuvanın altına göre; e: kolun derinliği."""
    low = d.low + 0.0015 if low is None else low
    y = lambda v, a, b, c: a + (v - a) * (c - a) / (b - a) if v < a else v
    return [(x * d.X / x0, zf * e, zb * e, y(yt, -0.0094, K[-1][3], top + 0.0003), y(yb, -0.0318, K[-1][4], low), cw, cd, cb) for x, zf, zb, yt, yb, cw, cd, cb in K]


def tac_rox(id, R, base, top=-0.0335, e=1.0, ring=True):
    """36'nın tacı, bu gövdenin borularına ve yuva derinliğine göre."""
    p = Cast(id + '.crown')
    d = Dim(id)
    tac(p, d, R, top, base, esnet(KOL36, d, top, e=e), kol36, k=0.0050, bevel=(3, 4, 5, 6))
    mavi(p, d, top)
    if ring:
        halka(p, d, d.X, d.low - 0.0480, 0.0009)
    return p.done()


def cift(d, dis, ic, dy, k=1.0, dz=0.0):
    """Kafes köprünün iki kolu: dis kabarık dış yay, ic 1,4 mm geride kalan ve bacağın önüne sivrilerek inen iç kol. Satır: dış x, dış y, iç x, iç y, ön z, arka z (bacak ekseninden)."""
    out = []
    for q, co, cd in ((dis, 0.0034, 0.0034), (ic, 0.0016, 0.0016)):
        q = np.array(q, float)
        q = np.column_stack([q, np.full((len(q), 4), (co, cd, 0.0020, 0.0020))])
        q[:, [0, 2]] *= k
        q[:, [1, 3]] += dy
        q[:, 4:6] += d.Z + dz
        out.append(serit.bridge(q, omurga, soft=0.0045, bevel=0.0009))
    return out


def kafesli(id, hose, prof, dip, dis, ic, bag, dy, k=1.0, dz=0.0, x1=(0.0750, 0.0860), burun=0.0290, axle=0.0062, print_=0.022, kulak=0.0238, clip=(0.0560, 0.0000)):
    """Kökünde iki pencereli döküm köprülü alt bacak (38 ve 34): dış yay ağzın dış kenarından, iç kol bacağın önünden kalkar, aralarını kısa bir bağ tutar."""
    p = Cast(id + '.lowers')
    d = Dim(id)
    S0, X, Z = d.S0, d.X, d.Z
    prof = [(r, y if y >= 0 else S0 + y) for r, y in prof]
    bands = cift(d, dis, ic, dy, k, dz)
    post, holes = brake_mount(d, **POSTS)
    feet = [S.union(ayak36(d, -1, 0.0556, x1[0], pinch=True), ayak36(d, 1, 0.0556, x1[1]), k=0.0001), post]
    ek = [S.union(S.cyl(d.at(S0 - 0.0050, a, 0.012, e), d.at(S0 - 0.0050, a, r, e), 0.0036, round_=0.0010), S.cyl(d.at(S0 - 0.0085, a, 0.012, e), d.at(S0 - 0.0085, a, r - 0.0030, e), 0.0036, round_=0.0010), k=0.004) for e in (1, -1) for a, r in ((-78, burun),)]
    govde(p, d, prof, dip, bands, feet, [delik(d, 0.0101), *holes], [(b, 0.0030) for b in ek], print_=print_, bevel=(2, 3), join=0.0030, root=0.016)
    y = lambda v: v + dy
    levha(p, [(a * k, y(b)) for a, b in bag], lambda a, b: Z + dz + np.interp(b, [S0, S0 + 0.030], [0.0350, 0.0466]), 0.0080, b=0.0012, d=0.0012)
    wiper(p, d)
    axle_ends(p, d, 0.0500, x1[1] + 0.0004, r=0.0100, ri=axle, flange=0.0112, xr=x1[0] + 0.0026, mat='cap')
    dibi(p, d, dip, h=(0.0200, 0.0100))
    screw(p, (-0.0660, -0.0195, d.rake + 0.0086), (0, 0, 1), 0.0040, 0.0016, 'flat', hexr=0.0020)
    bleeder(p, d, S0 - 0.0330, 180, r=0.0044, out=kulak - 0.0006)
    tikac(p, d, S0 + 0.0170 + clip[1], clip[0] * k, Z + dz + 0.0440)
    hose_guide(p, d, *hose)
    return p.done()


# 38: ölçüler üreticinin ön ve yan resminden (boy dingilden)
DIS38 = [
    (0, 0.4160, 0, 0.4050, 0.0560, 0.0410),
    (0.0150, 0.4153, 0.0140, 0.4043, 0.0560, 0.0410),
    (0.0300, 0.4131, 0.0275, 0.4023, 0.0558, 0.0408),
    (0.0450, 0.4085, 0.0395, 0.3986, 0.0554, 0.0402),
    (0.0580, 0.4018, 0.0490, 0.3932, 0.0548, 0.0394),
    (0.0690, 0.3920, 0.0570, 0.3850, 0.0540, 0.0382),
    (0.0790, 0.3790, 0.0650, 0.3725, 0.0528, 0.0364),
    (0.0880, 0.3658, 0.0735, 0.3600, 0.0510, 0.0335),
    (0.0948, 0.3520, 0.0800, 0.3475, 0.0482, 0.0270),
    (0.0984, 0.3385, 0.0838, 0.3350, 0.0430, 0.0160),
    (0.0986, 0.3270, 0.0866, 0.3240, 0.0360, 0.0060),
    (0.0958, 0.3160, 0.0888, 0.3150, 0.0270, 0.0020),
]
IC38 = [
    (0, 0.4075, 0, 0.3942, 0.0546, 0.0420),
    (0.0150, 0.4067, 0.0140, 0.3931, 0.0546, 0.0420),
    (0.0300, 0.4040, 0.0270, 0.3893, 0.0544, 0.0418),
    (0.0425, 0.3985, 0.0370, 0.3832, 0.0540, 0.0412),
    (0.0530, 0.3895, 0.0436, 0.3750, 0.0533, 0.0402),
    (0.0590, 0.3780, 0.0468, 0.3660, 0.0522, 0.0384),
    (0.0592, 0.3650, 0.0472, 0.3560, 0.0508, 0.0350),
    (0.0588, 0.3520, 0.0474, 0.3465, 0.0484, 0.0290),
    (0.0588, 0.3395, 0.0492, 0.3350, 0.0440, 0.0200),
    (0.0612, 0.3270, 0.0532, 0.3230, 0.0376, 0.0140),
    (0.0660, 0.3140, 0.0586, 0.3110, 0.0312, 0.0120),
    (0.0706, 0.3035, 0.0650, 0.3005, 0.0246, 0.0110),
]
BAG38 = [(0.0760, 0.3625), (0.0565, 0.3540), (0.0565, 0.3420), (0.0655, 0.3490), (0.0735, 0.3500), (0.0810, 0.3450)]


def rox38_lowers():
    """38: kalın bacak, yassı geniş yay, kökünde üçgen ve yarım ay iki pencere."""
    prof = [(0.0226, 0.0), (0.0230, 0.06), (0.0236, 0.15), (0.0239, 0.24), (0.0239, -0.0210), (0.0242, -0.0190), (0.0256, -0.0165), (0.0257, -0.0145), (0.0257, -0.0010)]
    return kafesli('rox38', HOSE38, prof, (-0.0080, -0.0100), DIS38, IC38, BAG38, -0.0150, print_=0.0238, burun=0.0308, kulak=0.0240)


def rox38_crown():
    return tac_rox('rox38', 0.0228, 0.0292, e=1.03)


# 34: aynı ailenin ince kardeşi; yayı daha ince, iç kolu bacağın önünde daha uzun iner
DIS34 = [
    (0, 0.3950, 0, 0.3886, 0.0540, 0.0415),
    (0.0200, 0.3945, 0.0190, 0.3880, 0.0540, 0.0415),
    (0.0350, 0.3922, 0.0325, 0.3855, 0.0538, 0.0412),
    (0.0480, 0.3873, 0.0435, 0.3806, 0.0534, 0.0404),
    (0.0585, 0.3793, 0.0520, 0.3730, 0.0528, 0.0394),
    (0.0700, 0.3672, 0.0615, 0.3605, 0.0518, 0.0376),
    (0.0820, 0.3530, 0.0705, 0.3480, 0.0500, 0.0345),
    (0.0900, 0.3425, 0.0765, 0.3390, 0.0470, 0.0280),
    (0.0942, 0.3315, 0.0800, 0.3285, 0.0420, 0.0170),
    (0.0958, 0.3210, 0.0826, 0.3185, 0.0355, 0.0070),
    (0.0935, 0.3110, 0.0850, 0.3095, 0.0290, 0.0030),
    (0.0905, 0.3030, 0.0868, 0.3022, 0.0210, 0.0020),
]
IC34 = [
    (0, 0.3910, 0, 0.3835, 0.0528, 0.0422),
    (0.0170, 0.3903, 0.0150, 0.3820, 0.0528, 0.0422),
    (0.0310, 0.3875, 0.0270, 0.3775, 0.0526, 0.0420),
    (0.0430, 0.3810, 0.0375, 0.3705, 0.0522, 0.0412),
    (0.0520, 0.3710, 0.0436, 0.3630, 0.0514, 0.0400),
    (0.0562, 0.3595, 0.0460, 0.3540, 0.0502, 0.0372),
    (0.0556, 0.3480, 0.0462, 0.3440, 0.0482, 0.0320),
    (0.0550, 0.3360, 0.0464, 0.3330, 0.0440, 0.0220),
    (0.0560, 0.3240, 0.0486, 0.3205, 0.0380, 0.0130),
    (0.0606, 0.3080, 0.0540, 0.3050, 0.0305, 0.0110),
    (0.0658, 0.2955, 0.0600, 0.2925, 0.0256, 0.0110),
    (0.0708, 0.2875, 0.0660, 0.2850, 0.0216, 0.0110),
]
BAG34 = [(0.0725, 0.3500), (0.0540, 0.3440), (0.0540, 0.3325), (0.0640, 0.3385), (0.0710, 0.3390), (0.0775, 0.3355)]


def rox34_lowers():
    prof = [(0.0197, 0.0), (0.0202, 0.06), (0.0211, 0.15), (0.0216, 0.24), (0.0217, -0.0210), (0.0220, -0.0190), (0.0233, -0.0165), (0.0234, -0.0145), (0.0234, -0.0010)]
    return kafesli('rox34', HOSE34, prof, (-0.0080, -0.0100), DIS34, IC34, BAG34, -0.0030, k=0.971, dz=-0.0012, x1=(0.0720, 0.0800), print_=0.0215, burun=0.0278, kulak=0.0217, clip=(0.0540, 0.0010))


def rox34_crown():
    return tac_rox('rox34', 0.0204, 0.0280, e=0.96)


# ---------------------------------------------------------------- 36 DJ: 26 tekerin kısa çatalı
def rox36dj_lowers():
    """36'nın yuvarlak yayı, kısa bacakta: cepsiz, dolu; boruya, korkuluğa vurunca kırılmasın diye kalın."""
    p = Cast('rox36dj.lowers')
    d = Dim('rox36dj')
    S0 = d.S0
    prof = [(0.0216, 0.0), (0.0218, 0.05), (0.0220, 0.14), (0.0222, S0 - 0.0215), (0.0227, S0 - 0.0190), (0.0243, S0 - 0.0165), (0.0245, S0 - 0.0140), (0.0245, S0 - 0.0010)]
    dip = (-0.0100, -0.0120)
    q = yayla(d)
    q[:, 5] -= 0.0014
    br = serit.bridge(q, yay_kesit, soft=0.0075, bevel=0.0009, smooth=YAY)
    post, holes = brake_mount(d, **MOUNT)
    feet = [S.union(ayak36(d, -1, 0.0556, 0.0790, pinch=True), ayak36(d, 1, 0.0556, 0.0790, pinch=True), k=0.0001), post]
    burun = [S.cyl(d.at(S0 - 0.0060, a, 0.012, e), d.at(S0 - 0.0060, a, r, e), 0.0044, round_=0.0010) for e in (1, -1) for a, r in ((-76, 0.0272), (100, 0.0258))]
    govde(p, d, prof, dip, [br], feet, [delik(d, 0.0118), *holes], [(b, 0.0030) for b in burun], print_=0.0221, seam=S0 + 0.0060)
    wiper(p, d)
    axle_ends(p, d, 0.0500, 0.0796, r=0.0116, ri=0.0075, flange=0.0128, xr=0.0812, mat='cap')
    dibi(p, d, dip, h=(0.0150, 0.0100))
    for e in (1, -1):
        screw(p, (e * 0.0670, -0.0195, d.rake + 0.0086), (0, 0, 1), 0.0040, 0.0016, 'flat', hexr=0.0020)
    bleeder(p, d, S0 - 0.0330, 180, r=0.0044, out=0.0218)
    hose_guide(p, d, *HOSEDJ)
    return p.done()


def rox36dj_crown():
    return tac_rox('rox36dj', 0.0220, 0.0290, e=1.03)


PARTS = {'rox40.lowers': rox40_lowers, 'rox40.crown': rox40_crown, 'rox40.top': rox40_top, 'rox38.lowers': rox38_lowers, 'rox38.crown': rox38_crown, 'rox36.lowers': rox36_lowers, 'rox36.crown': rox36_crown, 'rox34.lowers': rox34_lowers, 'rox34.crown': rox34_crown, 'rox36dj.lowers': rox36dj_lowers, 'rox36dj.crown': rox36dj_crown}
META, OCCLUDERS, SCENE = wire(
    PARTS,
    {
        'rox40': dict(d=R40, bike='firtina', hose=HOSE40, top=0.0330, leg=0.0490),
        'rox38': dict(d=Dim('rox38'), bike='poyraz', hose=HOSE38, leg=-0.0350, print=0.0238),
        'rox36': dict(d=Dim('rox36'), bike='yoruk', hose=HOSE36, leg=-0.0350, print=0.0220),
        'rox34': dict(d=Dim('rox34'), bike='yoruk', hose=HOSE34, leg=-0.0350, print=0.0215),
        'rox36dj': dict(d=Dim('rox36dj'), bike='taklaci', hose=HOSEDJ, leg=-0.0350, print=0.0221),
    },
)
GROUND = None
