"""Sunrise çatalları: kafes köprü. Omuzlarda içinden arkası görünen iki pencere kalır; Durolite'te pencere büyük ve üçgen, 34'te köprü tek parça ve üç kaburgalıdır. Düğmeler mavi."""

import numpy as np
from jf.catal import *
from jf.catal import F, M, S
from jf import serit
from jf.dokum import *

LIBS = ('jf/serit.py', 'jf/dokum.py')
LOD.update(sunrise34=(1.8, 1.8, 1.7, 1.5), durolite=(1.9, 1.9, 1.75, 1.5))


def caps(p, d, y, rc=0.0130, lever=False):
    """Sağda mavi kollu düğme (lever: kilit kolu), solda konik siyah hava kapağı."""
    r, w = d.r, (0, 1, 0)
    o = np.array([-d.X, y, d.Z])
    ring = [(r + 0.0004, -0.0004), (r + 0.0004, 0.0014), (r - 0.0008, 0.0024), (rc * 0.7, 0.0024)]
    for c in (o, o * [-1, 1, 1]):
        swap(p, M.lathe(ring, c, w, 40, crease=30), peg(c, c + [0, 0.0024, 0], r + 0.0002, 14), 'cap')
    dial(p, o, 0.0022, 0.0084, rc, 'knob', 26, 0.0008, seg=13)
    if lever:
        k = F.soften(F.chain2([((a, b, 0), c) for a, b, c in [(0, 0, 0.0088), (-0.012, 0.004, 0.0056), (-0.021, 0.008, 0.0038)]]), 0.002)
        swap(p, disc_y(k, 0.0084, 0.0120, o, 0.0007), Low([(rc * 0.66, 0.0084), (rc * 0.66, 0.0120), (0, 0.0120)], o, w, 8), 'knob', PLAY)
    else:
        dial(p, o, 0.0084, 0.0132, rc * 0.62, 'cap', 12, 0.0010, PLAY, 9)
    screw(p, o + [0, 0.0120 if lever else 0.0132, 0], w, 0.0034, 0.0003, 'flat', far=None, hexr=0.0015)
    o = o * [-1, 1, 1]
    hi = [(rc + 0.0006, 0.0022), (rc - 0.0002, 0.0086), (rc - 0.0016, 0.0102), (0.0050, 0.0102), (0.0042, 0.0092), (0, 0.0092)]
    swap(p, M.lathe(hi, o, w, 40, crease=30), Low([(rc + 0.0006, 0.0), (rc - 0.0002, 0.0086), (rc - 0.0016, 0.0102), (0, 0.0102)], o, w, 13), 'cap')


def feet(p, d, y, r=0.0090, h=0.0130):
    """Bacak altı: sağda kırmızı geri tepme düğmesi, solda gömme somun."""
    o, w = np.array([-d.X, y, d.Z]), (0, -1, 0)
    p.add(M.lathe([(r - 0.0008, -0.004), (r - 0.0008, 0.0030)], o, w, 24, crease=30), 'cap', NEAR)
    dial(p, o, -0.0026, -h, r, 'knobB', 18, 0.0008, seg=11)
    screw(p, o - [0, h, 0], w, 0.0040, 0.0002, 'flat', 'knobB', far=None, hexr=0.0016)
    o = o * [-1, 1, 1]
    swap(p, M.hexa(o - [0, 0.0036, 0], (0, 1, 0), 0.0090, 0.0066), peg(o + [0, 0.003, 0], o - [0, 0.0036, 0], 0.0088, 6), 'cap', PLAY)
    screw(p, o - [0, 0.0036, 0], w, 0.0050, 0.0020, far=None)


def lever_axle(p, d, x1, r, pts):
    """Aletsiz dingil: solda düz uç, sağda bacağın altına yatan sıkma kolu."""
    c = (0, 0, d.rake)
    swap(p, M.lathe([(r, 0.043), (r, x1), (r + 0.0036, x1), (r + 0.0036, x1 + 0.0050), (r + 0.0024, x1 + 0.0062), (0, x1 + 0.0062)], c, (1, 0, 0), 28, crease=30), peg((0.043, 0, d.rake), (x1 + 0.006, 0, d.rake), r + 0.003, 10), 'cap')
    swap(p, M.lathe([(r, 0.043), (r, x1), (r + 0.0044, x1), (r + 0.0044, x1 + 0.0060), (0, x1 + 0.0060)], c, (-1, 0, 0), 28, crease=30), peg((-0.043, 0, d.rake), (-x1 - 0.006, 0, d.rake), r + 0.004, 10), 'cap')
    lever_plate(p, d, x1 + 0.0012, 0.0044, pts, 'cap')


def base(id, d, foot, w, lip, neck, boots, mounts, r, y, pr, blend=0.012):
    p = Cast(id + '.lowers')
    column_ = leg(d, foot, w, lip, neck)
    mount, holes = brake_mount(d, leg=mounts[0], up=mounts[1])
    legs = S.union(column_, boot(*boots), k=blend).mirror()
    body = S.union(legs, mount, k=0.006)
    lowers(p, d, lip, body, S.union(legs, mount, k=0.008), *bore(d, r + 0.0001, y, 0.0106), *holes, leg=pr)
    sleeve(p, d, w, neck=neck + 0.006)
    wiper(p, d)
    feet(p, d, y)
    return p


# ---------------------------------------------------------------- Durolite 38: enduro
DUR = Dim('durolite')
HOSE_DUR = (0.205, 214, 0.0232)


def durolite_lowers():
    """Köşeli köprü; omuzdan ağza inen iki kolun içi büyük pencere gibi oyuktur."""
    d = DUR
    p = base(
        'durolite',
        d,
        -0.0212,
        [(-0.0212, 0.0390), (0.02, 0.0408), (0.08, 0.0420), (0.16, 0.0434), (0.24, 0.0448), (0.31, 0.0462)],
        0.0256,
        0.0180,
        ((0, d.rake, 0.0162), (-0.004, d.Z + 0.006, 0.0144), (0.048, d.Z + 0.004, 0.0144), 0.0556, 0.0722, 0.0040, 0.008),
        ((0.012, 0.002, 0.0100), (0.066, 0.004, 0.0115)),
        0.0075,
        -0.0198,
        0.0226,
        0.0060,
    )
    q = arch(d)
    q[:, 10:12] = 0.0042, 0.0046
    q[:3, 10:12] = 0.0060
    q[3, 10:12] = q[7:, 10:12] = 0.05  # pencere yalnız kolda açılır
    q[:, 12] = (0.0040, 0.0040, 0.0036, 0.0020, 0.0150, 0.0160, 0.0120, 0, 0, 0, 0)
    p.strip(serit.bridge(q, plate(), soft=0.0036, mat=WINDOW, plug=(0.0375, 'leg', 0.0)), FACE)
    axle_ends(p, d, 0.0460, 0.0728, r=0.0075, ri=0.0050, flange=0.0108, xr=0.0746, mat='cap')
    bleeder(p, d, d.S0 - 0.0100, 180, r=0.0046, out=0.0252)
    hose_guide(p, d, *HOSE_DUR)
    return p.done()


def durolite_crown():
    """Geniş dövme taç: kolların üstünde uzun cep, yanlarda köşeli omuz."""
    p = Cast('durolite.crown')
    d = DUR
    top = -0.0160
    fork_crown(p, d, 0.0230, d.low, top, 0.0294, low_crown(d, 0.0262, 0.0236, 0.0084, -0.0180, 0.0056))
    caps(p, d, top, 0.0124)
    return p.done()


# ---------------------------------------------------------------- Sunrise 34: patika, ilk iyi çatal
S34 = Dim('sunrise34')
HOSE_S34 = (0.205, 214, 0.0226)


def ribs():
    """Üç kaburgalı ön yüz. Serbest sütunlar: 6 dış pahın eni, 7 boyu, 8 iç pahın eni, 9 boyu, 10 olukların derinliği."""

    def shape(w, a):
        zf, zb, co, cd, ci, cj, g = a[4:11]
        m = w - co - ci
        f = lambda q: ci + m * q
        return [(0, zb), (0, zf - cj), (ci, zf), (f(0.10), zf), (f(0.22), zf - g), (f(0.38), zf - g), (f(0.46), zf), (f(0.56), zf), (f(0.64), zf - g), (f(0.80), zf - g), (f(0.90), zf), (w - co, zf), (w, zf - cd), (w, zb)]

    return shape


def sunrise34_lowers():
    """İnce, düz bacaklar; ön yüzü iki oluklu tok köprü, sağda sıkma kollu dingil."""
    d = S34
    p = base(
        'sunrise34',
        d,
        -0.0225,
        [(-0.0225, 0.0306), (0.004, 0.0350), (0.05, 0.0384), (0.13, 0.0396), (0.22, 0.0408), (0.30, 0.0420)],
        0.0234,
        0.0130,
        ((0, d.rake, 0.0164), (-0.006, d.Z + 0.002, 0.0154), (0.046, d.Z + 0.003, 0.0144), 0.0556, 0.0880, 0.0064, 0.012),
        ((0.006, 0.008, 0.0098), (0.047, 0.012, 0.0114)),
        0.0075,
        -0.0212,
        0.0218,
    )
    p.strip(
        serit.bridge(
            [
                (0, 0.4120, 0, 0.388, 0.0700, 0.0446, 0.0040, 0.0040, 0.0030, 0.0036, 0.0036),
                (0.014, 0.4114, 0.010, 0.388, 0.0700, 0.0446, 0.0040, 0.0040, 0.0030, 0.0036, 0.0036),
                (0.033, 0.4070, 0.0225, 0.3860, 0.0694, 0.0446, 0.0040, 0.0042, 0.0030, 0.0036, 0.0036),
                (0.053, 0.3950, 0.0345, 0.3772, 0.0682, 0.0446, 0.0042, 0.0046, 0.0032, 0.0040, 0.0036),
                (0.0710, 0.3720, 0.0415, 0.3590, 0.0656, 0.0446, 0.0046, 0.0056, 0.0036, 0.0046, 0.0034),
                (0.0805, 0.3410, 0.0444, 0.3300, 0.0610, 0.0430, 0.0052, 0.0072, 0.0040, 0.0060, 0.0030),
                (0.0830, 0.3060, 0.0464, 0.2990, 0.0540, 0.0260, 0.0058, 0.0094, 0.0046, 0.0080, 0.0022),
                (0.0832, 0.2700, 0.0486, 0.2660, 0.0450, 0.0180, 0.0060, 0.0124, 0.0050, 0.0100, 0.0008),
                (0.0820, 0.2320, 0.0516, 0.2320, 0.0350, 0.0120, 0.0060, 0.0130, 0.0050, 0.0110, 0),
            ],
            ribs(),
            soft=0.0070,
        ),
        [2, 6, 7, 11, 12],
    )
    lever_axle(p, d, 0.0884, 0.0075, [(0, 0, 0.0094), (0.020, -0.0050, 0.0066), (0.050, -0.0150, 0.0054), (0.062, -0.0190, 0.0058)])
    hose_guide(p, d, *HOSE_S34)
    return p.done()


def sunrise34_crown():
    """Sade, yuvarlak hatlı dövme taç."""
    p = Cast('sunrise34.crown')
    d = S34
    fork_crown(
        p,
        d,
        0.0236,
        d.low,
        -0.0105,
        0.0284,
        [
            (0, 0.0300, -0.0278, -0.0090, -0.0262, 0.0064, 0.0050, 0),
            (0.012, 0.0302, -0.0274, -0.0090, -0.0262, 0.0066, 0.0052, 0),
            (0.026, 0.0318, -0.0206, -0.0102, -0.0278, 0.0076, 0.0062, 0),
            (0.040, 0.0350, -0.0090, -0.0120, -0.0310, 0.0086, 0.0074, 0),
            (0.052, 0.0376, -0.0044, -0.0132, -0.0340, 0.0090, 0.0080, 0),
            (0.067, 0.0384, -0.0036, -0.0136, -0.0350, 0.0090, 0.0080, 0),
        ],
    )
    caps(p, d, -0.0105, 0.0118, lever=True)
    return p.done()


PARTS = {f'{b}.{q}': globals()[f'{b}_{q}'] for b in ('durolite', 'sunrise34') for q in ('lowers', 'crown')}
META, OCCLUDERS, SCENE = wire(
    PARTS,
    {
        'durolite': dict(d=DUR, bike='poyraz', hose=HOSE_DUR, leg=-0.0165, print=0.0226),
        'sunrise34': dict(d=S34, bike='marti', hose=HOSE_S34, leg=-0.0110, print=0.0218),
    },
)
GROUND = None
