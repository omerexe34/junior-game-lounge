"""Rox çatalları: öne kaçık çember köprü, bacak sırtında hava kanalı, pahlı işlenmiş taç, altın iç boru. Her boru kalınlığının kemeri, omzu ve tacı kendinindir."""

import numpy as np
import shapely
from jf.catal import *
from jf.catal import F, M, S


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


# ---------------------------------------------------------------- tek taçlılar: ortak iskelet, ölçüsü ve köprüsü gövdenin
def solo(id, hose, leg, ear, bridge, canal=None, pinch=(-1,), axle=0.01008, tip=0.0984, collar=0.0016, mount={}):
    """Tek taçlı alt bacak. leg: [(y, dış ölçü)]; ear: dingil kulağının yarıçapı; bridge: -> (kemer, kesimler); canal: hava kanalı (açı, alt, üst, yarıçap); pinch: sıkma cıvatalı bacaklar."""
    p = Model(id + '.lowers', (1.7, 1.3, 1.4, 1.0))
    d = Dim(id)
    S0, X, Z = d.S0, d.X, d.Z
    D = leg[-1][1]
    body = column(X, (-0.0220, S0), leg, [(y, w + 0.0004) for y, w in leg], Z, 2.0, 0.0035)
    c = D / 2 + collar
    body = S.union(body, turn([(0, S0 - 0.0170), (c - 0.0014, S0 - 0.0170), (c, S0 - 0.0140), (c, S0 - 0.0014), (c - 0.0012, S0), (0, S0)], (X, 0, Z)), k=0.0030)
    x1 = X + leg[0][1] / 2 + 0.0030
    foot_ = boot((0, d.rake, ear), (-0.0040, Z + 0.004, leg[0][1] * 0.40), (0.0500, Z + 0.004, leg[0][1] * 0.36), 0.0554, x1, 0.0055, 0.017)
    legs = S.union(body, foot_, k=0.012).mirror()
    cuts, bolts = [], []
    for e in pinch:
        jaw = prism(shapely.box(-0.0105, d.rake - 0.001, 0.0105, d.rake + ear + 0.0050).buffer(-0.0035).buffer(0.0035), *sorted((e * 0.0568, e * (x1 - 0.0010))), 'x', 0.0026)
        legs = S.union(legs, jaw, k=0.005)
        cuts.append(S.box((e * X, 0, d.rake + 0.02), (0.03, 0.0011, 0.020)))
        bolts += [(e * x, d.rake + ear - 0.0020) for x in ((0.0635, 0.0800) if len(pinch) > 1 else (0.0715,))]
    if canal:
        a, y0, y1, r = canal
        R = D / 2 - 0.0010
        q = [d.at(y, a, R + k) for y, k in ((y0 - 0.020, -0.0135), (y0 + 0.020, -0.0040), (y0 + 0.055, 0), (y1 - 0.080, 0.0004), (y1 - 0.040, -0.0040), (y1 + 0.004, -0.0135))]  # iki uçta uzun uzun bacağa batar: küt biterse telefon düzeyinde buruşur
        legs = S.union(legs, S.Tube(q, 2 * r, 2 * r, 2.4, n=60, flat=False).mirror(), k=0.0060)
    hoop, holes_ = bridge(d)
    post, holes = brake_mount(d, **{**dict(leg=(0.008, 0.012, 0.0100), up=(0.058, 0.018, 0.0125)), **mount})
    body = S.union(S.union(legs, S.cut(hoop, *holes_, k=0.0009), k=0.0070), post, k=0.006)
    lowers(p, d, c, body, S.union(legs, hoop, post, k=0.008), *bore(d, axle, -0.0205, 0.0112), *cuts, *holes, *[S.cyl((x, 0.0072, z), (x, 0.03, z), 0.0052) for x, z in bolts], leg=round(D / 2, 4))
    wiper(p, d)
    axle_ends(p, d, 0.0500, x1 + 0.0004, r=axle - 0.00008, ri=axle - 0.0031, flange=axle + 0.0026, xr=x1 + 0.0030, mat='cap')
    foot(p, d, -0.0205, 0.0098, 0.0215)
    bleeder(p, d, S0 - 0.0088, 150, out=c - 0.0004)
    hose_guide(p, d, *hose)
    for x, z in bolts:
        screw(p, (x, 0.0072, z), (0, 1, 0), 0.0045, 0.0046)
    return p.done()


def solo_crown(id, R, y1, front, back, top, under, pockets, slots, base=0.0275, c=(0.0010, 0.0022), up=0.0030, r1=0.0136):
    """Tek taç: üstten görünüş (front, back) x yandan yüzler (top, under); pockets: üst yüzde [(çokgen, taban)], slots: ön yüzde [(çokgen, derinlik z'si)]. Borular taçtan `up` kadar taşar, kapakları üstünde."""
    p = Model(id + '.crown', (2.0, 1.5, 1.5, 1.1))
    d = Dim(id)
    X, Z, y0 = d.X, d.Z, d.low
    side = [(X, Z + R * 0.94), (X + R * 0.5, Z), (X, Z - R * 0.94)]
    plan = F.soften(both(shapely.Polygon(np.vstack([spline(front, 50), side, spline(back, 50)]))), 0.004)
    T, B = F.lerp_z(top), F.lerp_z(under)
    arm = prism(plan, lambda x, z: B(np.abs(x)), lambda x, z: T(np.abs(x)), 'y', 0, c, 0.0010)
    seat = turn([(0, -0.0290), (base - 0.0050, -0.0290), (base, -0.0235), (base, -0.0090), (base - 0.0012, -0.0078), (0, -0.0078)])
    sock = turn([(0, y0), (R - 0.0012, y0), (R, y0 + 0.0014), (R, y1 - 0.0020), (R - 0.0020, y1), (0, y1)], (X, 0, Z)).mirror()
    body = S.cut(S.union(S.union(arm, seat, k=0.0030), sock, k=0.0030), tyre_relief(d), k=0.0022)
    cuts = [prism(both(F.soften(shapely.Polygon(q), 0.0024)), b, 0.04, 'y', 0.0008) for q, b in pockets] + [prism(both(F.soften(shapely.Polygon(q), 0.0016)), z, 0.09, 'z', 0.0006) for q, z in slots]
    tubes = [S.cyl((e * X, y0 - 0.02, Z), (e * X, 0.03, Z), d.r + 0.00012) for e in (1, -1)]
    crown(p, S.cut(body, *cuts, *tubes, S.cyl((0, -0.06, 0), (0, 0.02, 0), 0.0150), k=0.0006))
    caps(p, d, y1, up, r1, True)
    steerer(p, -0.0240)
    return p.done()


def facet(outer, front, w, k):
    """Kemerin ön yüzü: dış kenardan w içeride, ona koşut bir kırım; dışı k eğimle geri düşer. Işık kemer boyunca tek uzun çizgi çizer."""
    o = np.asarray(outer)
    A = Flat(both(shapely.Polygon(np.vstack([o, [(0, -0.05), (o[0, 0], -0.05)]]))), 0.0006)
    return lambda x, y: front(x, y) - np.maximum(w + A(x, y), 0) * k


# ---------------------------------------------------------------- 38: enduronun kalını
def arch38(d):
    """Geniş omuzlu, önü dış kenara koşut kırılan kemer; omuzda uzun damla cep."""
    outer = spline([(0.0750, 0.170), (0.0815, 0.225), (0.0862, 0.275), (0.0880, 0.318), (0.0850, 0.350), (0.0752, 0.3790), (0.0590, 0.3985), (0.0390, 0.4095), (0.0190, 0.4142), (0, 0.4152)], 70)
    inner = spline([(0, 0.3930), (0.0170, 0.3915), (0.0300, 0.3850), (0.0392, 0.3710), (0.0440, 0.3480), (0.0465, 0.3180), (0.0500, 0.2700), (0.0570, 0.2200), (0.0650, 0.1700)], 70)
    P = F.soften(both(shapely.Polygon(np.vstack([outer, inner]))), 0.002)
    bk = F.lerp_z([(0.17, 0.0180), (0.25, 0.0240), (0.30, 0.0330), (0.345, 0.0450), (0.370, 0.0505), (0.415, 0.0540)])
    fy = F.lerp_z([(0.17, 0.0230), (0.215, 0.0350), (0.26, 0.0500), (0.31, 0.0635), (0.35, 0.0715), (0.38, 0.0765), (0.415, 0.0785)])
    fr = facet(outer, lambda x, y: fy(y) - (x / 0.08) ** 2 * 0.0040, 0.0105, 0.70)
    c = np.polyfit([0.245, 0.28, 0.31, 0.35, 0.38, 0.415], fy(np.array([0.245, 0.28, 0.31, 0.35, 0.38, 0.415])), 2)
    hoop = prism(P, lambda x, y: bk(y), fr, 'z', 0, (0.0016, 0.0032), 0.0012)
    ribs = [(0, 0.38, 0, 0.43), (0.021, 0.382, 0.036, 0.424), (0.038, 0.372, 0.072, 0.404), (0.040, 0.350, 0.095, 0.354)]
    # I kesit: iki dudağın arası boş; omuzdaki çapraz kiriş oluğu ikiye böler, tepede ortası dolu kalır
    band = both(shapely.Polygon(np.vstack([outer, inner]))).buffer(-0.0058)
    split = shapely.LineString([(0.0350, 0.3400), (0.0850, 0.3960)]).buffer(0.0034)
    top = band.intersection(shapely.box(0.0130, 0.3420, 0.1, 0.43)).difference(split)
    low = band.intersection(shapely.Polygon([(0.0400, 0.3800), (0.0480, 0.3200), (0.0640, 0.2520), (0.0730, 0.2660), (0.1000, 0.3300), (0.1000, 0.3900)])).difference(split)
    pick = lambda q: max(getattr(q, 'geoms', [q]), key=lambda g: g.area)
    grooves = [prism(both(F.soften(pick(q), r)), lambda x, y: np.polyval(c, y) - (x / 0.08) ** 2 * 0.0040 - h, 0.12, 'z', 0, (0.0012, 0), 0.0008) for q, r, h in ((top, 0.0026, 0.0060), (low, 0.0036, 0.0074))]  # taban tek yumuşak yüzey: önün kırımı izlenirse ışık buruşur
    return hoop, [hollow(P, bk, fr, 0.334, ribs, 0.0042, 0.0112), *grooves]


HOSE38, HOSE36, HOSE34, HOSEDJ = (0.215, 212, 0.0238), (0.212, 212, 0.0224), (0.210, 212, 0.0200), (0.190, 212, 0.0220)


def rox38_lowers():
    return solo('rox38', HOSE38, [(-0.022, 0.0390), (0.0, 0.0424), (0.05, 0.0444), (0.14, 0.0462), (0.24, 0.0472), (0.37, 0.0476)], 0.0180, arch38, (168, 0.072, 0.322, 0.0125))


def rox38_crown():
    return solo_crown(
        'rox38', 0.0252, -0.0030,
        [(0, 0.0325), (0.018, 0.0322), (0.034, 0.0335), (0.050, 0.0385), (0.0660, 0.0440)],
        [(0.0660, -0.0010), (0.0500, -0.0030), (0.0360, -0.0125), (0.0220, -0.0235), (0.0100, -0.0275), (0, -0.0280)],
        [(0, -0.0078), (0.034, -0.0078), (0.050, -0.0050), (0.09, -0.0040)],
        [(0, -0.0290), (0.030, -0.0290), (0.048, -0.0300), (0.09, -0.0300)],
        [([(0.0320, 0.0040), (0.0400, -0.0060), (0.0450, 0.0060), (0.0440, 0.0200), (0.0465, 0.0330), (0.0400, 0.0300), (0.0340, 0.0270)], -0.0165)],
        [([(0.0060, -0.0115), (0.0360, -0.0110), (0.0480, -0.0095), (0.0480, -0.0180), (0.0380, -0.0245), (0.0220, -0.0215), (0.0060, -0.0205)], lambda x, y: np.interp(np.abs(x), [0, 0.030, 0.05], [0.0285, 0.0290, 0.0335]))],
    )


# ---------------------------------------------------------------- 36: içi boş kafes köprü
def arch36(d):
    """Omzu iki pencereli kafes kemer: yük çizgileri dolu, arası boş; bacakla tepe arasında ince dış ve iç kiriş."""
    outer = spline([(0.0730, 0.180), (0.0785, 0.235), (0.0828, 0.285), (0.0838, 0.325), (0.0790, 0.3560), (0.0680, 0.3810), (0.0520, 0.3975), (0.0340, 0.4065), (0.0160, 0.4100), (0, 0.4105)], 70)
    inner = spline([(0, 0.3925), (0.0160, 0.3910), (0.0290, 0.3845), (0.0380, 0.3710), (0.0428, 0.3490), (0.0455, 0.3190), (0.0492, 0.2750), (0.0555, 0.2300), (0.0630, 0.1800)], 70)
    P = F.soften(both(shapely.Polygon(np.vstack([outer, inner]))), 0.002)
    bk = F.lerp_z([(0.18, 0.0170), (0.25, 0.0230), (0.30, 0.0320), (0.345, 0.0440), (0.370, 0.0490), (0.41, 0.0530)])
    fy = F.lerp_z([(0.18, 0.0215), (0.225, 0.0330), (0.27, 0.0470), (0.31, 0.0585), (0.35, 0.0680), (0.38, 0.0725), (0.41, 0.0745)])
    fr = lambda x, y: fy(y) - (x / 0.08) ** 2 * 0.0060
    hoop = prism(P, lambda x, y: bk(y), fr, 'z', 0, (0.0014, 0.0036), 0.0012)
    w1 = F.soften(shapely.Polygon([(0.0500, 0.3600), (0.0535, 0.3260), (0.0610, 0.2960), (0.0720, 0.3200), (0.0715, 0.3400)]), 0.0050)
    w2 = F.soften(shapely.Polygon([(0.0475, 0.3725), (0.0705, 0.3505), (0.0690, 0.3610), (0.0590, 0.3785), (0.0420, 0.3905), (0.0350, 0.3935)]), 0.0034)
    lip = [prism(both(w.buffer(0.0030)), lambda x, y: fr(x, y) - 0.0026, 0.12, 'z', 0, (0.0010, 0), 0.0008) for w in (w1, w2)]
    ribs = [(0, 0.38, 0, 0.43), (0.024, 0.384, 0.030, 0.420)]
    return hoop, [hollow(P, bk, fr, 0.384, ribs, 0.0040, 0.0095), *[prism(both(w), -0.05, 0.12, 'z', 0) for w in (w1, w2)], *lip]


def rox36_lowers():
    return solo('rox36', HOSE36, [(-0.022, 0.0366), (0.0, 0.0396), (0.05, 0.0414), (0.14, 0.0432), (0.24, 0.0442), (0.37, 0.0446)], 0.0168, arch36, (168, 0.080, 0.318, 0.0112), pinch=(), mount=dict(win=0.0105))


def rox36_crown():
    return solo_crown(
        'rox36', 0.0238, -0.0040,
        [(0, 0.0310), (0.016, 0.0305), (0.032, 0.0300), (0.048, 0.0345), (0.0640, 0.0415)],
        [(0.0640, -0.0020), (0.0480, -0.0020), (0.0350, -0.0110), (0.0215, -0.0225), (0.0100, -0.0270), (0, -0.0275)],
        [(0, -0.0078), (0.032, -0.0078), (0.044, -0.0110), (0.052, -0.0110), (0.066, -0.0070), (0.09, -0.0060)],
        [(0, -0.0290), (0.028, -0.0290), (0.040, -0.0265), (0.050, -0.0265), (0.062, -0.0290), (0.09, -0.0290)],
        [([(0.0320, 0.0060), (0.0390, -0.0030), (0.0440, 0.0060), (0.0430, 0.0180), (0.0450, 0.0285), (0.0390, 0.0265), (0.0330, 0.0250)], -0.0180)],
        [([(0.0290, -0.0125), (0.0420, -0.0145), (0.0470, -0.0160), (0.0450, -0.0215), (0.0370, -0.0230), (0.0270, -0.0205)], lambda x, y: np.interp(np.abs(x), [0, 0.030, 0.05], [0.0250, 0.0255, 0.0290])), ([(0.0040, -0.0120), (0.0215, -0.0120), (0.0195, -0.0205), (0.0040, -0.0205)], 0.0290)],
        r1=0.0130,
    )


# ---------------------------------------------------------------- 34: patikanın hafifi
def arch34(d):
    """İnce, yüksek kavisli kemer: tek uzun pencere, omuz bacağın içinde erir."""
    outer = spline([(0.0700, 0.200), (0.0745, 0.250), (0.0772, 0.300), (0.0758, 0.340), (0.0690, 0.3670), (0.0570, 0.3870), (0.0410, 0.3995), (0.0230, 0.4055), (0, 0.4075)], 70)
    inner = spline([(0, 0.3930), (0.0170, 0.3905), (0.0300, 0.3825), (0.0385, 0.3670), (0.0428, 0.3430), (0.0458, 0.3100), (0.0500, 0.2650), (0.0560, 0.2300), (0.0620, 0.2000)], 70)
    P = F.soften(both(shapely.Polygon(np.vstack([outer, inner]))), 0.002)
    bk = F.lerp_z([(0.20, 0.0170), (0.26, 0.0225), (0.31, 0.0330), (0.345, 0.0425), (0.370, 0.0475), (0.41, 0.0515)])
    fy = F.lerp_z([(0.20, 0.0200), (0.24, 0.0305), (0.28, 0.0430), (0.32, 0.0540), (0.35, 0.0610), (0.38, 0.0660), (0.41, 0.0680)])
    fr = lambda x, y: fy(y) - (x / 0.08) ** 2 * 0.0050
    hoop = prism(P, lambda x, y: bk(y), fr, 'z', 0, (0.0014, 0.0030), 0.0012)
    w = F.soften(shapely.Polygon([(0.0480, 0.3700), (0.0520, 0.3450), (0.0570, 0.3020), (0.0665, 0.3080), (0.0665, 0.3380), (0.0610, 0.3590), (0.0510, 0.3760)]), 0.0044)
    lip = prism(both(w.buffer(0.0024)), lambda x, y: fr(x, y) - 0.0022, 0.12, 'z', 0, (0.0010, 0), 0.0008)
    return hoop, [hollow(P, bk, fr, 0.380, [(0, 0.38, 0, 0.43)], 0.0036, 0.0085), prism(both(w), -0.05, 0.12, 'z', 0), lip]


LOD['rox34'] = (1.7, 1.3, 1.4, 0.65)  # duvarı 2.4 mm: düşük düzeyde altıgene inerse iç boru yandan çıkar


def rox34_lowers():
    return solo('rox34', HOSE34, [(-0.022, 0.0318), (0.0, 0.0338), (0.05, 0.0354), (0.14, 0.0374), (0.24, 0.0388), (0.37, 0.0394)], 0.0158, arch34, (168, 0.110, 0.312, 0.0092), pinch=(), collar=0.0012, mount=dict(leg=(0.010, 0.012, 0.0085), up=(0.054, 0.018, 0.0105), win=0.0095))


def rox34_crown():
    return solo_crown(
        'rox34', 0.0216, -0.0060,
        [(0, 0.0295), (0.014, 0.0288), (0.030, 0.0262), (0.046, 0.0300), (0.0620, 0.0385)],
        [(0.0620, -0.0020), (0.0470, 0.0000), (0.0340, -0.0085), (0.0215, -0.0205), (0.0100, -0.0262), (0, -0.0268)],
        [(0, -0.0078), (0.030, -0.0078), (0.044, -0.0120), (0.052, -0.0120), (0.064, -0.0090), (0.09, -0.0080)],
        [(0, -0.0290), (0.026, -0.0285), (0.040, -0.0245), (0.050, -0.0245), (0.062, -0.0270), (0.09, -0.0270)],
        [([(0.0315, 0.0070), (0.0380, 0.0000), (0.0430, 0.0070), (0.0420, 0.0160), (0.0435, 0.0240), (0.0380, 0.0225), (0.0320, 0.0215)], -0.0190)],
        [([(0.0040, -0.0120), (0.0200, -0.0120), (0.0180, -0.0200), (0.0040, -0.0200)], 0.0272)],
        r1=0.0118,
    )


# ---------------------------------------------------------------- 36 DJ: 26 tekerin kısa çatalı
def archdj(d):
    """Alçak, köşeli ve penceresiz kemer: boruya, korkuluğa vurunca kırılmasın diye dolu yüz; tepesinde sığ bir pano."""
    outer = spline([(0.0740, 0.165), (0.0800, 0.205), (0.0840, 0.245), (0.0850, 0.285), (0.0835, 0.318), (0.0755, 0.3450), (0.0610, 0.3640), (0.0420, 0.3735), (0.0200, 0.3765), (0, 0.3770)], 70)
    inner = spline([(0, 0.3560), (0.0200, 0.3550), (0.0330, 0.3490), (0.0405, 0.3360), (0.0440, 0.3140), (0.0465, 0.2850), (0.0500, 0.2450), (0.0560, 0.2050), (0.0640, 0.1650)], 70)
    P = F.soften(both(shapely.Polygon(np.vstack([outer, inner]))), 0.002)
    bk = F.lerp_z([(0.165, 0.0170), (0.23, 0.0230), (0.28, 0.0340), (0.315, 0.0445), (0.337, 0.0490), (0.377, 0.0530)])
    fy = F.lerp_z([(0.165, 0.0215), (0.20, 0.0320), (0.24, 0.0460), (0.28, 0.0600), (0.315, 0.0695), (0.345, 0.0745), (0.377, 0.0765)])
    fr = facet(outer, lambda x, y: fy(y) - (x / 0.08) ** 2 * 0.0060, 0.0070, 0.55)
    hoop = prism(P, lambda x, y: bk(y), fr, 'z', 0, (0.0016, 0.0046), 0.0012)
    ribs = [(0, 0.34, 0, 0.40), (0.022, 0.345, 0.034, 0.385), (0.038, 0.336, 0.072, 0.366)]
    # Pano omza dek iner: kenarı iki yanda da aynı kalınlıkta, düz tabanlı sığ oluk
    pan = both(shapely.Polygon(np.vstack([outer, inner]))).buffer(-0.0062).intersection(shapely.box(-0.1, 0.2900, 0.1, 0.40))
    return hoop, [hollow(P, bk, fr, 0.316, ribs, 0.0044, 0.0108), prism(F.soften(pan, 0.0026), lambda x, y: fr(x, y) - 0.0036, 0.12, 'z', 0, (0.0012, 0), 0.0008)]


def rox36dj_lowers():
    return solo('rox36dj', HOSEDJ, [(-0.022, 0.0380), (0.0, 0.0416), (0.04, 0.0434), (0.10, 0.0446), (0.335, 0.0450)], 0.0190, archdj, None, pinch=(1, -1), axle=0.0118)


def rox36dj_crown():
    return solo_crown(
        'rox36dj', 0.0240, -0.0040,
        [(0, 0.0315), (0.020, 0.0315), (0.036, 0.0330), (0.050, 0.0375), (0.0640, 0.0410)],
        [(0.0640, -0.0040), (0.0480, -0.0060), (0.0350, -0.0140), (0.0215, -0.0235), (0.0100, -0.0272), (0, -0.0275)],
        [(0, -0.0078), (0.034, -0.0078), (0.050, -0.0062), (0.09, -0.0060)],
        [(0, -0.0320), (0.030, -0.0310), (0.048, -0.0300), (0.09, -0.0300)],
        [],
        [([(0.0060, -0.0125), (0.0420, -0.0120), (0.0420, -0.0165), (0.0340, -0.0215), (0.0060, -0.0205)], lambda x, y: np.interp(np.abs(x), [0, 0.030, 0.05], [0.0288, 0.0290, 0.0325]))],
        r1=0.0118,
    )


PARTS = {'rox40.lowers': rox40_lowers, 'rox40.crown': rox40_crown, 'rox40.top': rox40_top, 'rox38.lowers': rox38_lowers, 'rox38.crown': rox38_crown, 'rox36.lowers': rox36_lowers, 'rox36.crown': rox36_crown, 'rox34.lowers': rox34_lowers, 'rox34.crown': rox34_crown, 'rox36dj.lowers': rox36dj_lowers, 'rox36dj.crown': rox36dj_crown}
META, OCCLUDERS, SCENE = wire(
    PARTS,
    {
        'rox40': dict(d=R40, bike='firtina', hose=HOSE40, top=0.0330, leg=0.0490),
        'rox38': dict(d=Dim('rox38'), bike='poyraz', hose=HOSE38, leg=0.0000, print=0.0238),
        'rox36': dict(d=Dim('rox36'), bike='yoruk', hose=HOSE36, leg=-0.0010, print=0.0223),
        'rox34': dict(d=Dim('rox34'), bike='yoruk', hose=HOSE34, leg=-0.0030, print=0.0197),
        'rox36dj': dict(d=Dim('rox36dj'), bike='taklaci', hose=HOSEDJ, leg=-0.0010, print=0.0225),
    },
)
GROUND = None
