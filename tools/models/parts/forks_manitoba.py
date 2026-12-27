"""Manitoba çatalları: köprü bacakların ARKASINDADIR, bacağın önü çıplak ve yassıdır; kapaklar ve dingil ucu altı köşe. Eldorado ters çataldır: kalın dış borular yukarıda taçlara bağlı, ince iç borular ve ayaklar aşağıda, önlerinde koruma."""

import numpy as np
from jf.catal import *
from jf.catal import F, M, S
from jf import serit
from jf.dokum import *
from jf.tektac import *
from jf.foto import *
from jf.aile import *

LIBS = ('jf/serit.py', 'jf/dokum.py', 'jf/tektac.py', 'jf/foto.py', 'jf/aile.py')
LOD.update(eldorado=(2.6, 2.6, 1.9, 1.6), mezzo=(1.4, 1.6, 1.7, 1.5), carnival=(1.4, 1.6, 1.7, 1.5))
HEX = np.stack([np.cos(np.arange(6) * np.pi / 3), np.sin(np.arange(6) * np.pi / 3)], 1)


def hexcap(p, o, r, y0, y1, mat, far=FAR):
    """Altı köşeli kapak, kenarı pahlı."""
    swap(p, disc_y(HEX * r, y0, y1, o, 0.0011), Low([(r * 0.97, y0), (r * 0.97, y1 - 0.0008), (r * 0.88, y1), (0, y1)], o, (0, 1, 0), 6), mat, far)


def caps(p, d, y, rc=0.0136, up=0.0):
    """Üstte iri altıgenler. Sağda kırmızı sıkışma düğmesi ve ortasında altın iç düğme, solda siyah hava kapağı."""
    y += up
    r, w = d.r, (0, 1, 0)
    o = np.array([-d.X, y, d.Z])
    ring = [(r + 0.0004, -0.0004), (r + 0.0004, 0.0012), (r - 0.0008, 0.0022), (rc * 0.7, 0.0022)]
    for c in (o, o * [-1, 1, 1]):
        swap(p, M.lathe(ring, c, w, 40, crease=30), peg(c, c + [0, 0.0022, 0], r + 0.0002, 14), 'cap')
    hexcap(p, o, rc * 1.08, 0.0020, 0.0064, 'cap')
    dial(p, o, 0.0064, 0.0122, rc * 0.86, 'knob', 16, 0.0010, seg=11)
    dial(p, o, 0.0122, 0.0160, rc * 0.48, 'knobB', 10, 0.0007, PLAY, 8)
    screw(p, o + [0, 0.0160, 0], w, 0.0026, 0.0002, 'flat', 'knobB', far=None, hexr=0.0012)
    o = o * [-1, 1, 1]
    hexcap(p, o, rc * 1.08, 0.0020, 0.0080, 'cap')
    p.add(M.lathe([(rc * 0.66, 0.0078), (rc * 0.66, 0.0098), (rc * 0.56, 0.0106), (0, 0.0106)], o, w, 28, crease=30), 'knob', NEAR)
    for keep in (6, MID):
        p.add(M.lathe([(rc * 0.64, 0.0078), (rc * 0.60, 0.0106), (0, 0.0106)], o, w, 8, crease=30), 'knob', keep)


def feet(p, d, y, r=0.0090, h=0.0132):
    """Bacak altı: sağda altın geri tepme düğmesi, solda altıgen somun."""
    o, w = np.array([-d.X, y, d.Z]), (0, -1, 0)
    p.add(M.lathe([(r - 0.0008, -0.004), (r - 0.0008, 0.0030)], o, w, 24, crease=30), 'cap', NEAR)
    dial(p, o, -0.0026, -h, r, 'knobB', 14, 0.0010, seg=10)
    screw(p, o - [0, h, 0], w, 0.0038, 0.0002, 'flat', 'cap', far=None, hexr=0.0016)
    o = o * [-1, 1, 1]
    swap(p, M.hexa(o - [0, 0.0040, 0], (0, 1, 0), 0.0092, 0.0070), peg(o + [0, 0.003, 0], o - [0, 0.0040, 0], 0.0090, 6), 'cap', PLAY)
    screw(p, o - [0, 0.0040, 0], w, 0.0050, 0.0020, far=None)


def hexaxle(p, d, x0, x1, r, rh):
    """Altı köşeli dingil: iki uçta bacaktan taşan altıgen, sağda anahtar yuvası."""
    c = np.array([0, 0, d.rake])
    U = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1]], float)
    for e in (1, -1):
        a, b = (x1 - 0.0010, x1 + 0.0030) if e > 0 else (-x1 - 0.0030, -x1 + 0.0010)
        swap(p, M.plate(HEX * rh, a, b, bevel=0.0009, R=U, o=c), Low([(rh * 0.96, 0), (rh * 0.96, 0.0032), (rh * 0.86, 0.0040), (0, 0.0040)], c + [e * (x1 - 0.0010), 0, 0], (e, 0, 0), 6), 'knob' if e < 0 else 'cap')
        swap(p, M.rod(c + [e * x0, 0, 0], c + [e * x1, 0, 0], r, seg=28, caps=False), peg(c + [e * x0, 0, 0], c + [e * x1, 0, 0], r, 10), 'cap')
    screw(p, c - [x1 + 0.0030, 0, 0], (-1, 0, 0), 0.0058, 0.0002, 'flat', 'dark', far=None, hexr=0.0046)


BACK = [1, 2, 3, 4, 5, 8, 9, 10]


def spine():
    """Arkadaki köprünün kesiti; geniş yüzü dışa bakar, orada uzun bir oluk vardır. Serbest sütunlar: 6 önde dış pahın eni, 7 boyu, 8 iç pahın eni, 9 boyu, 10 oluğun derinliği, 11 arka dış pah, 12 oluğun kenarı."""

    def shape(w, a):
        zf, zb, co, cd, ci, cj, g, k, m = a[4:13]
        lo, hi = zb + k + m, zf - cd - m
        return [(0, zb), (0, zf - cj), (ci, zf), (w - co, zf), (w, zf - cd), (w, hi), (w - g, hi - 0.6 * g), (w - g, lo + 0.6 * g), (w, lo), (w, zb + k), (w - k, zb)]

    return shape



# ---------------------------------------------------------------- tek taçlılar: üretici fotoğraflarından (toprak çatalı)
def kol_mani(a):
    """Yuvarlak boru gibi dövme kol; q: üstteki işlenmiş oluğun derinliği (yok: 0)."""
    _, zf, zb, yt, yb, c, q = a
    h = np.minimum(c, (yt - yb) * 0.42)
    m, k = (zf + zb) / 2, (zf - zb) / 2 - c - 0.0024
    g = np.minimum(q * 0.6, k * 0.4)
    return [(zb + c, yb), (zb + c * 0.3, yb + h * 0.3), (zb, yb + h), (zb, yt - h), (zb + c * 0.3, yt - h * 0.3), (zb + c, yt), (m - k, yt), (m - k + g, yt - q), (m + k - g, yt - q), (m + k, yt), (zf - c, yt), (zf - c * 0.3, yt - h * 0.3), (zf, yt - h), (zf, yb + h), (zf - c * 0.3, yb + h * 0.3), (zf - c, yb)]


YUV = (0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 14, 15)  # oluğun dört köşesi dışında kesit dikişsizdir

KOL_MEZ = [
    # x, ön z, arka z, üst y, alt y, köşenin boyu, oluk
    (0, 0.0276, -0.0262, -0.0094, -0.0298, 0.0070, 0),
    (0.0120, 0.0274, -0.0256, -0.0095, -0.0300, 0.0070, 0),
    (0.0210, 0.0266, -0.0218, -0.0106, -0.0328, 0.0070, 0.0010),
    (0.0300, 0.0260, -0.0166, -0.0146, -0.0378, 0.0070, 0.0052),
    (0.0390, 0.0257, -0.0126, -0.0204, -0.0466, 0.0070, 0.0072),
    (0.0470, 0.0256, -0.0104, -0.0256, -0.0536, 0.0070, 0.0056),
    (0.0540, 0.0256, -0.0092, -0.0290, -0.0590, 0.0070, 0.0012),
    (0.0620, 0.0256, -0.0086, -0.0302, -0.0612, 0.0070, 0),
    (0.0690, 0.0256, -0.0086, -0.0302, -0.0612, 0.0070, 0),
]
KOL_CAR = [
    (0, 0.0270, -0.0262, -0.0094, -0.0286, 0.0085, 0),
    (0.0120, 0.0268, -0.0254, -0.0095, -0.0289, 0.0085, 0),
    (0.0210, 0.0260, -0.0210, -0.0104, -0.0312, 0.0085, 0),
    (0.0300, 0.0252, -0.0148, -0.0136, -0.0356, 0.0085, 0),
    (0.0380, 0.0246, -0.0108, -0.0182, -0.0422, 0.0085, 0),
    (0.0450, 0.0242, -0.0084, -0.0222, -0.0474, 0.0085, 0),
    (0.0520, 0.0240, -0.0070, -0.0246, -0.0508, 0.0085, 0),
    (0.0640, 0.0240, -0.0066, -0.0250, -0.0516, 0.0085, 0),
]


def tac_mani(d, R, base, top, K, rc, k=0.0080):
    """Yayvan yuvarlak kollar, boru yuvası kolun hem üstünden hem altından taşan iri bir kovan; altı köşe kapaklar içine gömülü."""
    p = Cast(d.id + '.crown')
    tac(p, d, R, top, base, K, kol_mani, k=k, bevel=(6, 7, 8, 9), smooth=YUV, oval=0.0038)
    caps(p, d, top, rc)
    isaret(p, d, 'manitoba', 'steel', 0.0030)
    return p.done()


def arka(id, d, prof, dip, q, ft, hole, cuts=(), print_=0.022, **k):
    """Tek taçlı alt bacak: önü çıplak, köprüsü arkada; kolları ağzın hemen altından doğar."""
    return bacak(d, prof, dip, [yay(d, q, spine(), soft=0.0050)], ft, hole, cuts, print_=print_, bevel=BACK, **{'join': 0.0090, 'root': 0.026, **k})


# ---------------------------------------------------------------- Mezzo: 37 mm enduro
MEZ = Dim('mezzo')
HOSE_MEZ = (0.158, 212, 0.0216)
# dış x, dış y, iç x, iç y (ağızdan), ön z, arka z (bacak ekseninden), spine'ın sütunları, boş, geriye eğim
KEMER_MEZ = [
    (0, 0.0632, 0, 0.0504, -0.0430, -0.0716, 0.0024, 0.0040, 0.0022, 0.0040, 0.0030, 0.0030, 0.0036, 0, 0.30),
    (0.0170, 0.0632, 0.0150, 0.0504, -0.0430, -0.0716, 0.0024, 0.0040, 0.0022, 0.0040, 0.0030, 0.0030, 0.0036, 0, 0.30),
    (0.0370, 0.0608, 0.0305, 0.0476, -0.0424, -0.0712, 0.0026, 0.0044, 0.0022, 0.0040, 0.0034, 0.0030, 0.0036, 0, 0.28),
    (0.0560, 0.0506, 0.0415, 0.0380, -0.0402, -0.0692, 0.0032, 0.0056, 0.0024, 0.0044, 0.0042, 0.0032, 0.0038, 0, 0.22),
    (0.0725, 0.0330, 0.0462, 0.0220, -0.0340, -0.0632, 0.0042, 0.0080, 0.0028, 0.0050, 0.0050, 0.0036, 0.0040, 0, 0.12),
    (0.0850, 0.0130, 0.0472, 0.0060, -0.0230, -0.0532, 0.0056, 0.0104, 0.0036, 0.0064, 0.0050, 0.0040, 0.0042, 0, 0.04),
    (0.0908, -0.0060, 0.0474, -0.0090, -0.0110, -0.0424, 0.0070, 0.0110, 0.0050, 0.0080, 0.0036, 0.0050, 0.0044, 0, 0),
    (0.0898, -0.0230, 0.0498, -0.0240, -0.0020, -0.0332, 0.0080, 0.0100, 0.0060, 0.0080, 0.0014, 0.0064, 0.0044, 0, 0),
    (0.0840, -0.0390, 0.0550, -0.0395, 0.0030, -0.0262, 0.0070, 0.0080, 0.0060, 0.0070, 0, 0.0060, 0.0040, 0, 0),
    (0.0770, -0.0540, 0.0620, -0.0540, 0.0050, -0.0205, 0.0040, 0.0060, 0.0040, 0.0060, 0, 0.0040, 0.0036, 0, 0),
]


def mezzo_lowers():
    """Bacak yukarı doğru boru çiçeği gibi açılıp dudağa varır, önü bomboştur; arkadaki eğik yayın sırtında uzun oluk, altta altı köşe dingil."""
    d = MEZ
    S0 = d.S0
    prof = agiz([(0.0198, 0.0), (0.0203, 0.06), (0.0209, 0.14), (0.0213, S0 - 0.110), (0.0219, S0 - 0.070), (0.0232, S0 - 0.036)], S0, 0.0266, h=0.0076, k=0.0110)
    p = arka('mezzo', d, prof, (-0.0130, -0.0170), KEMER_MEZ, ayak(d, 0.0556, 0.0790, 0.0172, low=(-0.0050, 0.004, 0.0140)), 0.0076, print_=0.0214)
    hexaxle(p, d, 0.0460, 0.0796, 0.0075, 0.0112)
    feet(p, d, -0.0130, 0.0090, 0.0150)
    bleeder(p, d, S0 - 0.0170, 0, r=0.0038, out=0.0250)
    hose_guide(p, d, *HOSE_MEZ)
    return p.done()


def mezzo_crown():
    return tac_mani(MEZ, 0.0236, 0.0288, -0.0296, KOL_MEZ, 0.0138)


# ---------------------------------------------------------------- Carnival: 34 mm dirt
CAR = Dim('carnival')
HOSE_CAR = (0.150, 212, 0.0206)
KEMER_CAR = [
    (0, 0.0500, 0, 0.0350, -0.0430, -0.0680, 0.0040, 0.0060, 0.0024, 0.0040, 0, 0.0060, 0.0036, 0, 0.30),
    (0.0160, 0.0498, 0.0140, 0.0350, -0.0430, -0.0680, 0.0040, 0.0060, 0.0024, 0.0040, 0, 0.0060, 0.0036, 0, 0.30),
    (0.0350, 0.0466, 0.0290, 0.0322, -0.0424, -0.0676, 0.0042, 0.0062, 0.0024, 0.0040, 0, 0.0060, 0.0036, 0, 0.26),
    (0.0530, 0.0362, 0.0390, 0.0236, -0.0398, -0.0654, 0.0048, 0.0070, 0.0026, 0.0044, 0, 0.0062, 0.0036, 0, 0.20),
    (0.0680, 0.0200, 0.0420, 0.0110, -0.0330, -0.0594, 0.0060, 0.0086, 0.0030, 0.0050, 0, 0.0070, 0.0036, 0, 0.10),
    (0.0790, 0.0020, 0.0428, -0.0020, -0.0220, -0.0496, 0.0076, 0.0104, 0.0040, 0.0060, 0, 0.0084, 0.0036, 0, 0.03),
    (0.0824, -0.0150, 0.0436, -0.0160, -0.0110, -0.0392, 0.0088, 0.0110, 0.0056, 0.0080, 0, 0.0090, 0.0036, 0, 0),
    (0.0800, -0.0300, 0.0474, -0.0305, -0.0030, -0.0306, 0.0084, 0.0096, 0.0066, 0.0080, 0, 0.0080, 0.0036, 0, 0),
    (0.0740, -0.0440, 0.0530, -0.0442, 0.0020, -0.0240, 0.0060, 0.0070, 0.0060, 0.0060, 0, 0.0060, 0.0036, 0, 0),
    (0.0690, -0.0560, 0.0590, -0.0560, 0.0040, -0.0195, 0.0030, 0.0050, 0.0030, 0.0050, 0, 0.0040, 0.0036, 0, 0),
]


def carnival_lowers():
    """İnce boru bacak ağızda vazo gibi genişler, bilezik çizgisi yoktur; arkada etli kısa köprü, altta iki gümüş cıvatalı sıkma çenesi ve gümüş dingil gözü."""
    d = CAR
    S0 = d.S0
    prof = agiz([(0.0196, 0.0), (0.0197, 0.06), (0.0199, S0 - 0.110), (0.0204, S0 - 0.080), (0.0216, S0 - 0.050), (0.0236, S0 - 0.024)], S0, 0.0250, h=0.0056, k=0.0100)
    y = -0.0190
    p = arka('carnival', d, prof, (y, y), KEMER_CAR, ayak(d, 0.0506, 0.0780, 0.0182, low=(-0.0060, 0.004, 0.0140), high=(0.0540, 0.0000, 0.0105), edge=0.0048, kulak=0.0210), 0.01008, print_=0.0201)
    axle_ends(p, d, 0.0430, 0.0784, r=0.0100, ri=0.0078, flange=0.0128, xr=0.0800, mat='steel')
    for e in (1, -1):
        for x in (0.0580, 0.0706):
            screw(p, (e * x, -0.0210, d.rake + 0.0070), (0, 0, 1), 0.0042, 0.0022)
    feet(p, d, y, 0.0084, 0.0116)
    bleeder(p, d, S0 - 0.0150, 0, r=0.0036, out=0.0236)
    hose_guide(p, d, *HOSE_CAR)
    return p.done()


def carnival_crown():
    return tac_mani(CAR, 0.0224, 0.0284, -0.0218, KOL_CAR, 0.0122, 0.0090)


# ---------------------------------------------------------------- Eldorado: ters çift taç
ELD = Dim('eldorado')
OUT = Dim('eldorado', r=0.0240)  # taçların sıktığı dış boru
DOWN = 0.314  # dış borunun taç çerçevesinin altındaki boyu (fork-kit.js usd)
HOSE_ELD = (0.236, 92, 0.0296)


def guard(y0, y1, ri=0.0274, t=0.0024, lean=14.0):
    """Ayağa bağlı koruma: iç borunun önünü saran yüzlü kabuk, tepesi dil gibi incelir. -> şerit"""
    y = np.linspace(y0, y1, 81)
    s = (y - y0) / (y1 - y0)
    half = 70 * np.sqrt(np.clip(1 - (np.clip(s - 0.86, 0, 1) / 0.142) ** 2, 0.02, 1)) * (0.80 + 0.20 * np.clip(s / 0.18, 0, 1))
    r = ri + t
    ridge = 0.0022 * np.clip(s / 0.1, 0, 1) * np.clip((1 - s) / 0.2, 0, 1)
    P = []
    for u, R in [(-1, r), (-0.62, r + ridge * 0.4), (-0.22, r + ridge), (0.22, r + ridge), (0.62, r + ridge * 0.4), (1, r), (1, ri + 0 * y), (0.34, ri + 0.0006 + 0 * y), (-0.34, ri + 0.0006 + 0 * y), (-1, ri + 0 * y)]:
        a = np.radians(lean + u * half)
        P.append(np.stack([ELD.X + np.sin(a) * R, y, ELD.Z + np.cos(a) * R], 1))
    return serit.Strip(np.stack(P, 1), 'plastic', 0.0007, mirror=False)


def eldorado_lowers():
    """İç borular, onları önden iki cıvatayla sıkan yassı ayaklar, altı köşe dingil ve ön korumalar."""
    p = Cast('eldorado.lowers')
    d = ELD
    X, Z = d.X, d.Z
    p.lathe([(d.r, 0.030), (d.r, 0.360)], (X, 0, Z), (0, 1, 0), 'stanchion', (48, 26, 14, 8))
    sleeve = column(X, (-0.0240, 0.0610), [(-0.0240, 0.0380), (0.004, 0.0440), (0.050, 0.0452), (0.0610, 0.0440)], [(-0.0240, 0.0390), (0.004, 0.0460), (0.0610, 0.0460)], Z, 2.4, 0.0030)
    foot = boot((0, d.rake, 0.0200), (-0.006, Z + 0.004, 0.0176), (0.042, Z + 0.002, 0.0190), 0.0556, 0.0968, 0.0050, 0.012)
    jaw, slit, at = capped_axle(d, 0.0580, 0.0954)
    mount, holes = brake_mount(d, leg=(0.006, 0.006, 0.0110), up=(0.041, 0.010, 0.0108))
    legs = S.union(sleeve, S.union(foot, jaw, k=0.004), k=0.010).mirror()
    body = S.union(legs, mount, k=0.006)
    p.print = d, 0.024
    p.cast(M.solid(S.cut(body, *bore(d, 0.01008, -0.0226, 0.0110), *slit, *holes, k=0.0006), H['lowers']), 'lowers', 3, (50, 50, 56, 56))
    p.cast(M.solid(S.union(legs, mount, k=0.008), 0.0042), 'lowers', LAST, (62,) * 4)
    for q in at:
        screw(p, q, (0, 0, 1), 0.0050, 0.0040, both=True)
    ring = [(d.r + 0.0040, 0.0600), (d.r + 0.0038, 0.0630), (d.r + 0.0004, 0.0650)]
    p.lathe(ring, (X, 0, Z), (0, 1, 0), 'cap', (36, 18, 12, 7))
    q = guard(0.0480, 0.2960)
    for L, keep in enumerate(LEVEL):
        for m, a in q.mesh((26, 13, 8, 5)[L], (True, [1, 2, 3, 4], False, False)[L]):
            p.ready += [(m, a, keep), (M.mirror(m), a, keep)]
    for a in (-18, 46):
        t = np.radians(a)
        n = np.array([np.sin(t), 0, np.cos(t)])
        screw(p, np.array([X, 0.0585, Z]) + n * 0.0300, n, 0.0044, 0.0020, 'dome', 'cap', both=True)
    hexaxle(p, d, 0.0500, 0.0976, 0.0100, 0.0136)
    feet(p, d, -0.0226, 0.0098, 0.0150)
    hose_guide(p, d, *HOSE_ELD)
    return p.done()


def eldorado_crown():
    """Alt taç ve onun sıktığı dış borular: boru ağza doğru kalınlaşır, ağzında bilezik ve aşağı bakan keçe."""
    p = Cast('eldorado.crown')
    d = OUT
    X, Z = d.X, d.Z
    p.print = d, 0.024
    D = -DOWN
    p.lathe(
        [(0.0214, D), (0.0252, D), (0.0264, D + 0.0014), (0.0264, D + 0.0200), (0.0250, D + 0.0222), (0.0254, D + 0.0300), (0.0254, D + 0.1200), (0.0250, D + 0.2000), (0.0240, D + 0.2560), (0.0240, 0.0960)],
        (X, 0, Z),
        (0, 1, 0),
        'lowers',
        (52, 28, 15, 8),
    )
    p.lathe([(0.0268, D + 0.0060), (0.0268, D + 0.0100)], (X, 0, Z), (0, 1, 0), 'knob', (48, 26, 14, 0)[:3] + (8,))
    p.lathe([(0.0188, D - 0.0052), (0.0206, D - 0.0054), (0.0222, D - 0.0030), (0.0246, D - 0.0026), (0.0248, D + 0.0002)], (X, 0, Z), (0, 1, 0), 'rubber', (36, 20, 12, 7))
    cl = Clamp(d, d.r + 0.0062, d.low - 0.0040, 0.0300, 34, (0.0010, 0.0190), reach=0.0092, half=0.0098, rb=0.0045)
    dual_crown(
        p,
        d,
        cl,
        [
            (0, 0.0350, -0.0290, -0.0090, -0.0200, 0.0026, 0.0060, 0),
            (0.012, 0.0350, -0.0286, -0.0090, -0.0200, 0.0026, 0.0060, 0),
            (0.024, 0.0356, -0.0230, -0.0088, -0.0200, 0.0028, 0.0064, 0.0020),
            (0.034, 0.0380, -0.0150, -0.0030, -0.0186, 0.0030, 0.0070, 0.0090),
            (0.046, 0.0420, -0.0090, 0.0080, -0.0146, 0.0032, 0.0080, 0.0110),
            (0.056, 0.0446, -0.0060, 0.0170, -0.0104, 0.0032, 0.0088, 0.0060),
            (0.066, 0.0460, -0.0040, 0.0210, -0.0088, 0.0032, 0.0090, 0),
        ],
    )
    bumper(p, d, 0.0310, 0.0600, 0.0046)
    return p.done()


def eldorado_top():
    """Üst taç: köşeli kesilmiş plaka, iki yanda ikişer pencere, arası çapraz kaburga."""
    p = Cast('eldorado.top')
    d = OUT
    p.print = d, 0.024
    cl = Clamp(d, d.r + 0.0060, 0.0130, 0.0320, 34, (0.0225,), reach=0.0090, half=0.0094, rb=0.0045)
    top_crown(
        p,
        d,
        cl,
        [(0.0260, 0.0530), (0.0340, 0.0520), (0.0460, 0.0478), (0.0600, 0.0490), (0.0680, 0.0500)],
        [(0.0620, 0.0000), (0.0460, -0.0040), (0.0320, -0.0140), (0.0200, -0.0215), (0.0110, -0.0235)],
        0.0320,
        0.0150,
        holes=[
            [(0.0270, 0.0080), (0.0290, -0.0070), (0.0420, 0.0010), (0.0320, 0.0150)],
            [(0.0290, 0.0420), (0.0290, 0.0220), (0.0445, 0.0060), (0.0455, 0.0170), (0.0440, 0.0360), (0.0380, 0.0420)],
        ],
        edge=0.0016,
        by=(0.0145, 0.0262),
    )
    p.lathe([(d.r, -0.0420), (d.r, 0.0365)], (d.X, 0, d.Z), (0, 1, 0), 'lowers', (52, 28, 15, 8))
    caps(p, d, 0.0360, 0.0168)
    return p.done()


PARTS = {f'{b}.{q}': globals()[f'{b}_{q}'] for b, k in {'eldorado': 3, 'mezzo': 2, 'carnival': 2}.items() for q in ('lowers', 'crown', 'top')[:k]}
META, OCCLUDERS, SCENE = wire(
    PARTS,
    {
        'eldorado': dict(d=ELD, bike='firtina', hose=HOSE_ELD, top=0.0320, leg=0.0320, print=0.0240, meta={'usd': DOWN}),
        'mezzo': dict(d=MEZ, bike='poyraz', hose=HOSE_MEZ, leg=-0.0306, print=0.0214),
        'carnival': dict(d=CAR, bike='taklaci', hose=HOSE_CAR, leg=-0.0228, print=0.0201),
    },
)
GROUND = None
