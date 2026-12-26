"""Rox çatalları: öne kaçık çember köprü, bacak sırtında hava kanalı, pahlı işlenmiş taç, altın iç boru."""

import numpy as np
import shapely
from jf.catal import *
from jf.catal import F, M, S


def caps(p, d, y, up=0.0, r1=0.0146):
    """Üst kapaklar: sağda çift halkalı sıkışma düğmesi, solda alçak hava kapağı. up: borunun taçtan taşan payı."""
    y += up
    o = np.array([-d.X, y, d.Z])
    r = d.r
    a = np.radians([k * 45 + q for k in range(8) for q in (0, 11, 13, 29, 43)])
    n = np.array([r - 0.0020, r - 0.0020, r + 0.0006, r + 0.0006, r + 0.0006] * 8)
    ring = lambda c: swap(p, disc_y(np.stack([np.cos(a) * n, np.sin(a) * n], 1), -0.0002, 0.0030, c), peg(c, c + [0, 0.0030, 0], r + 0.0003, 14), 'cap')
    ring(o)
    dial(p, o, 0.0028, 0.0104, r1, 'cap', 30, 0.0007, seg=14)
    dial(p, o, 0.0102, 0.0146, r1 * 0.60, 'knob', 18, 0.0006, PLAY, 9)
    screw(p, o + [0, 0.0145, 0], (0, 1, 0), 0.0030, 0.0003, 'flat', far=None, hexr=0.0014)
    o = o * [-1, 1, 1]
    ring(o)
    hi = M.lathe([(r - 0.0030, 0.0028), (r - 0.0030, 0.0056), (r - 0.0040, 0.0066), (0.0098, 0.0066)], o, (0, 1, 0), 40)
    swap(p, hi, peg(o, o + [0, 0.0066, 0], r - 0.0032, 12), 'cap')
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

PARTS = {'rox40.lowers': rox40_lowers, 'rox40.crown': rox40_crown, 'rox40.top': rox40_top}
META, OCCLUDERS, SCENE = wire(PARTS, {'rox40': dict(d=R40, bike='firtina', hose=HOSE40, top=0.0330, leg=0.0490)})
GROUND = None
