"""Marzano çatalları: ortası çökük, omuzları kalkık "M" köprü, köprünün tepesinde kabartma M, parlak kaplanmış loblu üst düğmeler, bacak ağzında çift bilezik."""

import numpy as np
from jf.catal import *
from jf.catal import F, M, S
from jf import serit
from jf.dokum import *

LIBS = ('jf/serit.py', 'jf/dokum.py')
LOD.update(bombard58=(2.8, 3.0, 1.9, 1.6), z1=(1.8, 1.8, 1.7, 1.5), bombarddj=(1.8, 1.8, 1.7, 1.5))


def collar(p, d, y, r, h=0.0050):
    """Ağız bileziğinin altındaki ikinci halka."""
    p.lathe([(r - 0.0016, -h), (r, -h + 0.0010), (r, -0.0010), (r - 0.0016, 0)], (d.X, y, d.Z), (0, 1, 0), 'leg', (36, 18, 12, 0)[:3] + (6,))


ON = np.array([[0, 1, 0], [0, 0, 1], [1, 0, 0]], float)  # M.plate: kalınlık +z


def badge(p, y, z, h=0.0125, w=0.0190):
    """Köprünün alnındaki kabartma M: iki keskin tepe, arada V."""
    a, b = w / 2, h / 2
    t = w * 0.20
    q = [(-a, -b), (-a, b), (-a + t * 0.9, b), (0, -b * 0.15), (a - t * 0.9, b), (a, b), (a, -b), (a - t, -b), (a - t, b * 0.10), (0.0010, -b), (-0.0010, -b), (-a + t, b * 0.10), (-a + t, -b)]
    p.add(M.plate(q, z - 0.0012, z + 0.0010, bevel=0.0004, R=ON, o=(0, y, 0)), 'steel', NEAR)
    for keep in (6, MID):
        p.add(M.plate(q, z - 0.0004, z + 0.0008, bevel=0, R=ON, o=(0, y, 0)), 'steel', keep)


def caps(p, d, y, rc=0.0132, up=0.0, coil=True):
    """Üst düğmeler parlak: sağda altı loblu sıkışma düğmesi, solda altıgen yay kapağı; ikisi de siyah halkaya oturur."""
    y += up
    r, w = d.r, (0, 1, 0)
    o = np.array([-d.X, y, d.Z])
    ring = [(r + 0.0004, -0.0004), (r + 0.0004, 0.0014), (r - 0.0008, 0.0024), (rc * 0.7, 0.0024)]
    for c in (o, o * [-1, 1, 1]):
        swap(p, M.lathe(ring, c, w, 40, crease=30), peg(c, c + [0, 0.0024, 0], r + 0.0002, 14), 'cap')
    lobed(p, o, 0.0022, 0.0104, rc, 'knob', 7, 0.0020, seg=14)
    p.add(M.lathe([(rc * 0.70, 0.0104), (rc * 0.66, 0.0112), (rc * 0.30, 0.0112)], o, w, 30, crease=30), 'cap', NEAR)
    screw(p, o + [0, 0.0112, 0], w, 0.0036, 0.0003, 'flat', 'knob', far=None, hexr=0.0017)
    o = o * [-1, 1, 1]
    a = np.arange(6) / 6 * 2 * np.pi
    k = rc * 0.98
    swap(p, disc_y(np.stack([np.cos(a), np.sin(a)], 1) * k, 0.0022, 0.0078, o, 0.0009), Low([(k * 0.95, 0.0022), (k * 0.95, 0.0078), (0, 0.0078)], o, w, 6), 'knob')
    p.add(M.lathe([(rc * 0.62, 0.0078), (rc * 0.62, 0.0098), (rc * 0.52, 0.0106), (0, 0.0106)], o, w, 28, crease=30), 'cap', NEAR)


def feet(p, d, y, r=0.0094, h=0.0140):
    """Bacak altı: sağda loblu kırmızı geri tepme düğmesi, solda parlak somun."""
    o, w = np.array([-d.X, y, d.Z]), (0, -1, 0)
    p.add(M.lathe([(r - 0.0008, -0.004), (r - 0.0008, 0.0030)], o, w, 24, crease=30), 'cap', NEAR)
    lobed(p, o, -0.0026, -h, r, 'knobB', 6, 0.0015, seg=11)
    screw(p, o - [0, h, 0], w, 0.0040, 0.0002, 'flat', 'knobB', far=None, hexr=0.0016)
    o = o * [-1, 1, 1]
    swap(p, M.hexa(o - [0, 0.0040, 0], (0, 1, 0), 0.0092, 0.0070), peg(o + [0, 0.003, 0], o - [0, 0.0040, 0], 0.0090, 6), 'knob', PLAY)
    screw(p, o - [0, 0.0040, 0], w, 0.0050, 0.0020, far=None)


# ---------------------------------------------------------------- Bombard 58: çift taç
B58 = Dim('bombard58')
HOSE_58 = (0.205, 212, 0.0260)


def bombard58_lowers():
    """Kalın, dolgun bacaklar; M köprünün omuzlarında derin cepler; önden iki cıvatalı dingil kapakları."""
    p = Cast('bombard58.lowers')
    d = B58
    S0, X, Z = d.S0, d.X, d.Z
    column_ = leg(d, -0.0245, [(-0.0245, 0.0390), (0.004, 0.0440), (0.05, 0.0470), (0.13, 0.0484), (0.24, 0.0500), (0.34, 0.0516)], 0.0282, 0.017)
    foot = boot((0, d.rake, 0.0200), (-0.006, Z + 0.004, 0.0180), (0.062, Z + 0.004, 0.0165), 0.0556, 0.0985, 0.0064, 0.016)
    jaw, slit, at = capped_axle(d, 0.0600, 0.0962)
    mount, holes = brake_mount(d, leg=(0.006, 0.006, 0.0110), up=(0.062, 0.010, 0.0130))
    legs = S.union(column_, S.union(foot, jaw, k=0.004), k=0.012).mirror()
    body = S.union(legs, mount, k=0.006)
    lowers(p, d, 0.0282, body, S.union(legs, mount, k=0.008), *bore(d, 0.01008, -0.0231, 0.0114), *slit, *holes, leg=0.0262)
    for q in at:
        screw(p, q, (0, 0, 1), 0.0050, 0.0040, both=True)
    collar(p, d, S0 - 0.0190, 0.0276)
    p.strip(
        serit.bridge(
            [
                (0, 0.4070, 0, 0.388, 0.0815, 0.0505, 0.0050, 0.0052, 0.0030, 0.0040, 0.0100, 0.0088, 0, 0.020),
                (0.012, 0.4080, 0.009, 0.388, 0.0815, 0.0505, 0.0050, 0.0052, 0.0030, 0.0040, 0.0104, 0.0088, 0, 0.020),
                (0.030, 0.4134, 0.0205, 0.3876, 0.0810, 0.0505, 0.0052, 0.0054, 0.0030, 0.0040, 0.0118, 0.0096, 0.0040, 0.020),
                (0.051, 0.4148, 0.0315, 0.3806, 0.0798, 0.0505, 0.0060, 0.0062, 0.0032, 0.0042, 0.0120, 0.0084, 0.0100, 0.016),
                (0.0755, 0.4010, 0.0405, 0.3664, 0.0768, 0.0505, 0.0068, 0.0076, 0.0036, 0.0046, 0.0130, 0.0084, 0.0120, 0.010),
                (0.0918, 0.3700, 0.0450, 0.3460, 0.0718, 0.050, 0.0076, 0.0094, 0.0040, 0.0054, 0.0146, 0.0096, 0.0110, 0.004),
                (0.0956, 0.330, 0.0480, 0.318, 0.0640, 0.032, 0.0082, 0.0125, 0.0042, 0.0070, 0.0178, 0.0144, 0.0084, 0),
                (0.0956, 0.290, 0.0510, 0.285, 0.0545, 0.020, 0.0086, 0.0155, 0.0044, 0.0090, 0.0228, 0.0214, 0, 0),
                (0.0950, 0.245, 0.0545, 0.244, 0.0435, 0.015, 0.0086, 0.0165, 0.0046, 0.0110, 0.0205, 0.0195, 0, 0),
                (0.0920, 0.205, 0.0590, 0.205, 0.0330, 0.010, 0.0086, 0.0165, 0.0046, 0.0110, 0.0165, 0.0160, 0, 0),
            ],
            plate(),
            soft=0.0060,
            mat=WINDOW,
        ),
        FACE,
    )
    badge(p, 0.3972, 0.0815)
    wiper(p, d)
    axle_ends(p, d, 0.0500, 0.0992, flange=0.0128, xr=0.1010, mat='knob')
    feet(p, d, -0.0231, 0.0100, 0.0160)
    bleeder(p, d, S0 - 0.0100, 180, r=0.0046, out=0.0280)
    hose_guide(p, d, *HOSE_58)
    return p.done()


def bombard58_crown():
    """Alt taç: yatak tablasından kelepçelere düz çizgiyle yükselen iri kollar, önden iki cıvatalı köşeli kelepçe."""
    p = Cast('bombard58.crown')
    d = B58
    cl = Clamp(d, d.r + 0.0076, d.low, 0.0350, 30, (0.0040, 0.0250), reach=0.0098, half=0.0104, rb=0.0047)
    dual_crown(
        p,
        d,
        cl,
        [
            (0, 0.0335, -0.0290, -0.0092, -0.0196, 0.0070, 0.0050, 0),
            (0.012, 0.0335, -0.0286, -0.0092, -0.0196, 0.0070, 0.0050, 0),
            (0.027, 0.0350, -0.0215, -0.0086, -0.0194, 0.0080, 0.0060, 0),
            (0.037, 0.0384, -0.0130, 0.0010, -0.0170, 0.0086, 0.0070, 0.0050),
            (0.047, 0.0430, -0.0070, 0.0120, -0.0120, 0.0090, 0.0084, 0.0080),
            (0.056, 0.0460, -0.0040, 0.0210, -0.0070, 0.0090, 0.0096, 0.0070),
            (0.063, 0.0474, -0.0024, 0.0250, -0.0050, 0.0090, 0.0100, 0.0020),
            (0.069, 0.0478, -0.0014, 0.0260, -0.0046, 0.0090, 0.0100, 0),
        ],
    )
    bumper(p, d, 0.0360, 0.0680, 0.0052)
    return p.done()


def bombard58_top():
    """Üst taç: köşeli plaka, iki yanda boydan boya üçgen pencere."""
    p = Model('bombard58.top')
    d = B58
    cl = Clamp(d, d.r + 0.0070, 0.0140, 0.0330, 30, (0.0235,), reach=0.0094, half=0.0098, rb=0.0047)
    top_crown(
        p,
        d,
        cl,
        [(0.0270, 0.0530), (0.0360, 0.0505), (0.0480, 0.0470), (0.0600, 0.0470), (0.0690, 0.0490)],
        [(0.0620, 0.0010), (0.0480, -0.0040), (0.0340, -0.0130), (0.0210, -0.0205), (0.0110, -0.0230)],
        0.0330,
        0.0170,
        pockets=[([(0.0270, 0.0080), (0.0300, -0.0060), (0.0480, 0.0030), (0.0500, 0.0150), (0.0490, 0.0340), (0.0420, 0.0420), (0.0290, 0.0420)], 0.0250)],
        holes=[[(0.0315, 0.0110), (0.0330, 0.0010), (0.0440, 0.0070), (0.0455, 0.0160), (0.0445, 0.0300), (0.0400, 0.0355), (0.0320, 0.0345)]],
        edge=0.0022,
    )
    caps(p, d, 0.0330, 0.0142, up=0.0040)
    return p.done()


# ---------------------------------------------------------------- tek taçlılar
def solo(id, d, foot, w, lip, neck, boots, mounts, axle, keys, hose, face, foot_r=(0.0092, 0.0130), cap20=None, bleed=True, y=-0.0222, blend=0.012):
    p = Cast(id + '.lowers')
    S0 = d.S0
    column_ = leg(d, foot, w, lip, neck)
    bt = boot(*boots)
    mount, holes = brake_mount(d, *mounts[:0], leg=mounts[0], up=mounts[1])
    slit, at = [], []
    if cap20:
        jaw, slit, at = capped_axle(d, *cap20)
        bt = S.union(bt, jaw, k=0.004)
    legs = S.union(column_, bt, k=blend).mirror()
    body = S.union(legs, mount, k=0.006)
    lowers(p, d, lip, body, S.union(legs, mount, k=0.008), *bore(d, axle[0] + 0.0001, y, foot_r[0] + 0.0016), *slit, *holes, leg=axle[4])
    for q in at:
        screw(p, q, (0, 0, 1), 0.0046, 0.0038, both=True)
    collar(p, d, S0 - neck - 0.0030, lip - 0.0006)
    p.strip(serit.bridge(keys, plate(), soft=0.0060), FACE)
    badge(p, *face)
    sleeve(p, d, w, neck=neck + 0.008)
    wiper(p, d)
    axle_ends(p, d, 0.0430, axle[1], r=axle[0], ri=axle[0] - 0.0025, flange=axle[2], xr=axle[3], mat='knob')
    feet(p, d, y, *foot_r)
    if bleed:
        bleeder(p, d, S0 - 0.0090, 180, r=0.0044, out=lip - 0.0004)
    hose_guide(p, d, *hose)
    return p.done()


Z1 = Dim('z1')
HOSE_Z1 = (0.205, 214, 0.0222)


def z1_lowers():
    """Yuvarlak, dolgun bacaklar; M köprüde omuzdan omuza inen geniş oluk, ortası çukur."""
    d = Z1
    q = hoop(d, 0.0, 0.0, (0, 0.0010, 0.0050, 0.0058, 0.0062, 0.0062, 0.0046, 0.0010, 0, 0, 0))
    q[0, 1], q[1, 1] = 0.4130, 0.4160
    q[:, 6:8] += 0.0014
    return solo(
        'z1',
        d,
        -0.0215,
        [(-0.0215, 0.0372), (0.02, 0.0392), (0.08, 0.0406), (0.16, 0.0420), (0.24, 0.0434), (0.31, 0.0446)],
        0.0244,
        0.0150,
        ((0, d.rake, 0.0162), (-0.004, d.Z + 0.006, 0.0142), (0.044, d.Z + 0.004, 0.0142), 0.0556, 0.0724, 0.0044, 0.008),
        ((0.012, 0.003, 0.0100), (0.066, 0.005, 0.0112)),
        (0.0075, 0.0730, 0.0108, 0.0748, 0.0216),
        q,
        HOSE_Z1,
        (0.4010, 0.0650),
        (0.0094, 0.0146),
        y=-0.0200,
        blend=0.0060,
    )


def z1_crown():
    """Kalın dövme taç: kolları dolgun, ön yüzü boydan boya düz pahlı."""
    p = Cast('z1.crown')
    d = Z1
    top = -0.0150
    fork_crown(p, d, 0.0222, d.low, top, 0.0290, low_crown(d, 0.0262, 0.0244, 0.0036, -0.0170, 0.0072))
    caps(p, d, top, 0.0124)
    return p.done()


BDJ = Dim('bombarddj')
HOSE_BDJ = (0.198, 214, 0.0232)


def bombarddj_lowers():
    """Kısa ve sert: köprü alçak, omuzları köşeli; önden cıvatalı 20 mm dingil kapağı."""
    d = BDJ
    return solo(
        'bombarddj',
        d,
        -0.0235,
        [(-0.0235, 0.0340), (0.004, 0.0384), (0.05, 0.0408), (0.13, 0.0422), (0.22, 0.0436), (0.27, 0.0450)],
        0.0246,
        0.0140,
        ((0, d.rake, 0.0180), (-0.006, d.Z + 0.002, 0.0166), (0.046, d.Z + 0.003, 0.0156), 0.0506, 0.0886, 0.0060, 0.014),
        ((0.006, 0.008, 0.0100), (0.048, 0.013, 0.0118)),
        (0.0100, 0.0892, 0.0122, 0.0912, 0.0232),
        [
            (0, 0.3690, 0, 0.352, 0.0740, 0.0450, 0.0050, 0.0050, 0.0036, 0.0040, 0.0086, 0.0076, 0, 0.018),
            (0.010, 0.3700, 0.007, 0.352, 0.0740, 0.0450, 0.0050, 0.0050, 0.0036, 0.0040, 0.0090, 0.0078, 0, 0.018),
            (0.026, 0.3766, 0.018, 0.3517, 0.0736, 0.0450, 0.0052, 0.0052, 0.0036, 0.0040, 0.0104, 0.0080, 0, 0.018),
            (0.044, 0.3790, 0.0290, 0.3448, 0.0724, 0.0450, 0.0056, 0.0056, 0.0038, 0.0042, 0.0090, 0.0068, 0, 0.015),
            (0.069, 0.3650, 0.0378, 0.3285, 0.0692, 0.0450, 0.0062, 0.0068, 0.0042, 0.0046, 0.0096, 0.0072, 0, 0.010),
            (0.0815, 0.3340, 0.0412, 0.3080, 0.0640, 0.0445, 0.0070, 0.0086, 0.0046, 0.0054, 0.0104, 0.0076, 0, 0.003),
            (0.0838, 0.294, 0.0432, 0.280, 0.0565, 0.027, 0.0076, 0.0112, 0.0050, 0.0070, 0.0160, 0.0136, 0, 0),
            (0.0840, 0.258, 0.0452, 0.250, 0.0476, 0.019, 0.0080, 0.0136, 0.0052, 0.0090, 0.0194, 0.0184, 0, 0),
            (0.0828, 0.222, 0.0478, 0.219, 0.0380, 0.014, 0.0080, 0.0146, 0.0052, 0.0100, 0.0176, 0.0166, 0, 0),
            (0.0806, 0.185, 0.0512, 0.185, 0.0290, 0.010, 0.0080, 0.0146, 0.0052, 0.0100, 0.0148, 0.0140, 0, 0),
        ],
        HOSE_BDJ,
        (0.3606, 0.0740),
        (0.0088, 0.0120),
        cap20=(0.0560, 0.0868, 0.0155, 0.0010, 0.0190, 0.0046),
        bleed=False,
        y=-0.0221,
    )


def bombarddj_crown():
    """Alçak, köşeli taç: üstü tek düzlem."""
    p = Cast('bombarddj.crown')
    d = BDJ
    fork_crown(
        p,
        d,
        0.0250,
        d.low,
        -0.0088,
        0.0288,
        [
            (0, 0.0312, -0.0284, -0.0090, -0.0272, 0.0090, 0.0070, 0),
            (0.012, 0.0312, -0.0280, -0.0090, -0.0272, 0.0090, 0.0070, 0),
            (0.024, 0.0326, -0.0224, -0.0092, -0.0276, 0.0096, 0.0074, 0),
            (0.038, 0.0366, -0.0094, -0.0096, -0.0296, 0.0104, 0.0082, 0),
            (0.050, 0.0398, -0.0044, -0.0100, -0.0322, 0.0110, 0.0088, 0),
            (0.0655, 0.0408, -0.0034, -0.0102, -0.0338, 0.0110, 0.0088, 0),
        ],
    )
    caps(p, d, -0.0088, 0.0124)
    return p.done()


PARTS = {f'{b}.{q}': globals()[f'{b}_{q}'] for b, k in {'bombard58': 3, 'z1': 2, 'bombarddj': 2}.items() for q in ('lowers', 'crown', 'top')[:k]}
META, OCCLUDERS, SCENE = wire(
    PARTS,
    {
        'bombard58': dict(d=B58, bike='firtina', hose=HOSE_58, top=0.0330, leg=0.0372, print=0.0262),
        'z1': dict(d=Z1, bike='poyraz', hose=HOSE_Z1, leg=-0.0155, print=0.0216),
        'bombarddj': dict(d=BDJ, bike='taklaci', hose=HOSE_BDJ, leg=-0.0092, print=0.0232),
    },
)
GROUND = None
