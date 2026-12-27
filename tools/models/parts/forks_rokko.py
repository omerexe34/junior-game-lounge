"""Rokko çatalları: bacağın önünden kalkan geniş omuzlu, yüzleri keskin köprü, bacağın arkasında hava düğmesi, dövme taç, mavi sıkışma ve kırmızı geri tepme düğmesi.
Bacaklar SDF'tir; köprü ve taç kolları şerit örgüsüdür (jf/serit.py), yüzleri telefon düzeyinde de düz ve keskin parlar."""

import numpy as np
import shapely
from jf.catal import *
from jf.catal import F, M, S
from jf import serit
from jf.dokum import *
from jf.tektac import *
from jf.tektac import tac as tac_eski
from jf.kopru import *
from jf.foto import *

LIBS = ('jf/serit.py', 'jf/dokum.py', 'jf/tektac.py', 'jf/kopru.py', 'jf/foto.py')  # değişince parça yeniden pişer (build.py)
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
HOSE_ZEK = (0.215, 192, 0.0224)


# Köprünün gövdesi: alçak düz bağ, kırılıp dışa inen omuz, içte bacağın iç yüzünden taşan dik yanak. Boylar ağızdan, enler ortadan.
# dış x, dış y, iç x, iç y, ön z, arka z (bacak ekseninden), dış yüzün eni, boyu, iç yüzün eni, boyu
OMUZ = np.array(
    [
        (0, 0.0736, 0, 0.0556, 0.0545, 0.0410, 0.0020, 0.0020, 0.0020, 0.0020),
        (0.0230, 0.0736, 0.0215, 0.0556, 0.0545, 0.0410, 0.0020, 0.0020, 0.0020, 0.0020),
        (0.0400, 0.0730, 0.0312, 0.0524, 0.0545, 0.0405, 0.0020, 0.0024, 0.0030, 0.0030),
        (0.0540, 0.0720, 0.0382, 0.0430, 0.0538, 0.0395, 0.0020, 0.0030, 0.0080, 0.0070),
        (0.0670, 0.0515, 0.0408, 0.0320, 0.0520, 0.0340, 0.0020, 0.0040, 0.0130, 0.0115),
        (0.0815, 0.0275, 0.0415, 0.0180, 0.0496, 0.0250, 0.0022, 0.0060, 0.0190, 0.0165),
        (0.0945, 0.0060, 0.0416, 0.0020, 0.0450, 0.0120, 0.0040, 0.0100, 0.0240, 0.0210),
        (0.0955, -0.0130, 0.0418, -0.0150, 0.0382, 0.0040, 0.0160, 0.0170, 0.0245, 0.0200),
        (0.0920, -0.0330, 0.0440, -0.0340, 0.0310, 0.0020, 0.0150, 0.0170, 0.0210, 0.0190),
        (0.0850, -0.0520, 0.0515, -0.0525, 0.0250, 0.0010, 0.0118, 0.0135, 0.0160, 0.0175),
        (0.0790, -0.0680, 0.0600, -0.0682, 0.0208, 0.0000, 0.0080, 0.0060, 0.0090, 0.0070),
    ]
)


def omuz(d, q, soft=0.0030, bevel=0.0009, section=omurga, **k):
    q = np.array(q, float)
    q[:, [1, 3]] += d.S0
    q[:, 4:6] += d.Z
    return serit.bridge(q, section, soft=soft, bevel=bevel, **k)


# Omuz plakası iki yüzlüdür: dışta geniş yatık yüz, içte ondan 1 mm geride kalan dar kuşak. Köşeler (x, ağızdan y); alt kenar ağzın hizasında
PLAKA = [(0.0556, 0.0738), (0.0532, 0.0738), (0.0532, 0.0402), (0.0758, 0.0036), (0.0976, 0.0010), (0.0988, 0.0032)]
KUSAK = [(0.0534, 0.0738), (0.0449, 0.0738), (0.0449, 0.0392), (0.0664, 0.0042), (0.0757, 0.0032), (0.0534, 0.0398)]


def plaka_z(d):
    return lambda x, y: d.Z + 0.0485 + (y - d.S0) * 0.112


def plaka(p, d, dis, ic):
    z = plaka_z(d)
    levha(p, [(x, d.S0 + y) for x, y in dis], z, 0.0050, b=0.0016, d=0.0015)
    levha(p, [(x, d.S0 + y) for x, y in ic], lambda x, y: z(x, y) - 0.0016, 0.0042, b=0.0012, d=0.0010, levels=(0, 1, 2))


# Omuzun altından bacağın ortasına inen sivri kaburga ve onun iki yanındaki yatık yanaklar (bacak ekseninden x, ağızdan y)
KABURGA = [(-0.0062, 0.0030), (0.0056, 0.0030), (0.0054, -0.0300), (0.0040, -0.0540), (0.0006, -0.0700), (-0.0034, -0.0560), (-0.0056, -0.0300)]


def sirt(p, d, X, k, z=0.0478, e=0.371):
    kaburga(p, d, [(X + x, y) for x, y in k], z, e)
    # yanaklar: plakanın alt kenarından geriye yatan iki kısa yüz; altlarında cep başlar
    for w, zx in (([(0.0050, 0.0030), (0.0248, 0.0010), (0.0256, -0.0100), (0.0236, -0.0132), (0.0050, -0.0132)], -1.02), ([(-0.0056, -0.0122), (-0.0200, -0.0122), (-0.0226, 0.0010), (-0.0056, 0.0030)], 0.95)):
        levha(p, [(X + x, d.S0 + y) for x, y in w], lambda x, y, zx=zx, w=w: d.Z + z - 0.0022 + zx * (x - X - w[0][0]) + 0.20 * (y - d.S0), 0.0090, b=0.0010, d=0.0010, levels=(0, 1))


# Bağın önüne geçen siyah parça: ortası düz ve en önde, iki ucu omuz plakalarına doğru kırılıp yatar, altı ağzın yuvarlağını izler
TAKMA = [
    (0, 0.0755, 0, 0.0549, 0.0645, 0.0480),
    (0.0220, 0.0753, 0.0220, 0.0547, 0.0643, 0.0480),
    (0.0290, 0.0751, 0.0280, 0.0531, 0.0640, 0.0480),
    (0.0325, 0.0747, 0.0318, 0.0509, 0.0634, 0.0480),
    (0.0390, 0.0736, 0.0378, 0.0436, 0.0598, 0.0480),
    (0.0446, 0.0733, 0.0424, 0.0372, 0.0566, 0.0480),
]


def takma(p, d, q, mat='plate'):
    q = np.array(q, float)
    q = np.column_stack([q, np.full((len(q), 4), (0.0028, 0.0028, 0.0016, 0.0016))])
    k = omuz(d, q, soft=0.0008, bevel=0.0007, mat=mat, cap=True)
    for L, keep in enumerate(LEVEL):
        p.ready += [(m, a, keep) for m, a in k.mesh((12, 7, 5, 3)[L], L < 2)]


SPLIT = dict(leg=(0.004, 0.004, 0.0088), up=(-0.004, 0.004, 0.0105), split=True)


def ayak_zek(d, e, x0, x1, r=0.0158):
    """Ayak: dingil yuvasından bacağa uzun düz bir perdeyle çıkan üçgen döküm, iç yanında ikinci kısa kaburga."""
    f = boot((0, d.rake, r), (-0.0040, d.Z + 0.006, 0.0110), (0.0100, d.Z + 0.0100, 0.0090), x0, x1, 0.0022, 0.008)
    if e < 0:
        g, lo, hi = f, f.lo, f.hi
        f = S.S(lambda v: g(v * [-1, 1, 1]), [-hi[0], lo[1], lo[2]], [-lo[0], hi[1], hi[2]])
    return f


def perde(p, d, r, k=1.0):
    """Ayağın önündeki yüz: dingil yuvasının alnından bacağa yatık çıkan, içe doğru kırılan düz döküm perdesi."""
    q = [(-0.0180, 0.0098), (-0.0056, 0.0292), (-0.0056, 0.0486), (-0.0030, 0.0500), (0.0046, 0.0430), (0.0056, 0.0310), (0.0048, 0.0040), (-0.0180, 0.0040)]
    a = d.rake + r + 0.0002
    b = (a - (d.Z + 0.0205 * k)) / 0.0495
    levha(p, [(d.X + x, y) for x, y in q], lambda x, y: a - b * y, 0.0240, b=0.0012, d=0.0012, levels=(0, 1, 2), dik=(0.95, 0.55))


def taban(p, d, dip, k=1.0):
    """Bacak altı: sağda tırtıklı siyah geri tepme düğmesi, solda altıgen hava somunu."""
    w = (0, -1, 0)
    o = np.array([-d.X, dip[0], d.Z])
    p.add(M.lathe([(0.0118 * k, -0.002), (0.0118 * k, 0.0010), (0.0106 * k, 0.0018)], o, w, 30, crease=30), 'cap', NEAR)
    dial(p, o, 0.0010, -0.0162, 0.0106 * k, 'cap', 26, 0.0006, seg=12)
    o = np.array([d.X, dip[1], d.Z])
    p.add(M.lathe([(0.0128 * k, -0.002), (0.0128 * k, 0.0012), (0.0118 * k, 0.0018)], o, w, 30, crease=30), 'cap', NEAR)
    swap(p, M.hexa(o - [0, 0.0082, 0], (0, 1, 0), 0.0134 * k, 0.0082), peg(o + [0, 0.002, 0], o - [0, 0.0082, 0], 0.0130 * k, 6), 'cap', PLAY)
    p.add(M.lathe([(0.0120 * k, 0.0080), (0.0112 * k, 0.0104), (0.0050, 0.0108), (0, 0.0100)], o, w, 24, crease=30), 'cap', HIGH)


def zek_lowers():
    """ZEK: kalın düz bacak, ağızda geniş bilezik; iki köşeli omuz plakası arasında siyah parçalı alçak ve geniş köprü. Sol bacak sağdan 12 mm uzundur."""
    p = Cast('zek.lowers')
    d = ZEK
    S0, X, Z = d.S0, d.X, d.Z
    prof = [(0.0212, 0.0), (0.0214, 0.06), (0.0217, 0.14), (0.0221, 0.22), (0.0223, S0 - 0.0560), (0.0230, S0 - 0.0400), (0.0262, S0 - 0.0140), (0.0268, S0 - 0.0090), (0.0268, S0 - 0.0012)]
    dip = (-0.0150, -0.0262)
    br = omuz(d, OMUZ)
    post, holes = brake_mount(d, **SPLIT)
    feet = [S.union(ayak_zek(d, -1, 0.0556, 0.0790), ayak_zek(d, 1, 0.0556, 0.0790), k=0.0001), post]
    govde(p, d, prof, dip, [br], feet, [delik(d, 0.0076), *holes], print_=0.0222, seam=S0 - 0.0010, bevel=(1, 2, 3, 4), root=0.020, join=0.0040, foot=0.007)
    perde(p, d, 0.0158)
    plaka(p, d, PLAKA, KUSAK)
    sirt(p, d, X, KABURGA)
    takma(p, d, TAKMA)
    mil_yazi(p, d, 'rokkos', 0.0056, 0.0)
    wiper(p, d)
    axle_ends(p, d, 0.0460, 0.0794, r=0.0075, ri=0.0050, flange=0.0104, xr=0.0806, mat='cap')
    taban(p, d, dip)
    # Sol omuzun altındaki siyah hortum tutucusu ve kör gözü
    c = np.array([0.0800, S0 - 0.0062, Z + 0.0440])
    p.cast(M.solid(S.box(c, (0.0092, 0.0052, 0.0052), None, 0.0012), 0.0010), 'plastic', HIGH)
    p.add(M.lathe([(0.0030, -0.001), (0.0030, 0.0003), (0.0022, 0.0003), (0.0020, -0.0004), (0, -0.0004)], c + [-0.0034, 0, 0.0052], (0, 0, 1), 16, crease=30), 'cap', NEAR)
    bleeder(p, d, S0 - 0.0100, 180, r=0.0046, out=0.0262)
    hose_guide(p, d, *HOSE_ZEK)
    return p.done()


def omuz_yazi(d, dis, h, bag):
    """Sağ omuz plakasındaki seri adı ve siyah parçaya gömük marka; yalnız Ultimate'te takılır. bag: markanın (x, y, z)'si ve boyu."""
    p = Cast(d.id + '.yazi')
    a, b = np.array(dis[0]), np.array(dis[-1])
    u = (a - b) / np.linalg.norm(a - b)
    c = (a + b) / 2 - np.array([u[1], -u[0]]) * h * 1.15 - u * 0.0035
    x, y = c[0], d.S0 + c[1]
    yazi(p, 'ultimate', h, (-x, y, plaka_z(d)(x, y) + 0.0003), (-u[0], u[1], 0), np.array([0, -0.112, 1.0]))
    yazi(p, 'rokko', bag[3], (bag[0], d.S0 + bag[1], d.Z + bag[2]), (1, 0, 0), (0, 0, 1), 'dark')
    return p.done()


def zek_yazi():
    return omuz_yazi(ZEK, PLAKA, 0.0054, (0.0150, 0.0638, 0.0648, 0.0070))


def kol_zek(a):
    """Yayın kesiti: üstünde geniş işlenmiş oluk, ön yüzün altı ve üstü pahlı kiriş. a[7]: ön alt pah, a[8]: oluğun derinliği."""
    _, zf, zb, yt, yb, cw, cd, cb, q = a
    e, m = 0.0026, 0.0036
    s = q * 0.6
    return [(zb + e, yb), (zb, yb + e), (zb, yt - e), (zb + e, yt), (zb + e + m, yt), (zb + e + m + s, yt - q), (zf - cw - m - s, yt - q), (zf - cw - m, yt), (zf - cw, yt), (zf, yt - cd), (zf, yb + cb), (zf - cb, yb)]


KOL_ZEK = [
    # x, ön z, arka z, üst y, alt y, ön üst pah (en, boy), ön alt pah, oluk
    (0, 0.0276, -0.0250, -0.0112, -0.0300, 0.0034, 0.0040, 0.0036, 0),
    (0.0090, 0.0274, -0.0246, -0.0116, -0.0300, 0.0034, 0.0040, 0.0036, 0),
    (0.0170, 0.0268, -0.0232, -0.0148, -0.0306, 0.0036, 0.0044, 0.0040, 0.0006),
    (0.0250, 0.0262, -0.0196, -0.0186, -0.0364, 0.0036, 0.0046, 0.0044, 0.0034),
    (0.0350, 0.0258, -0.0142, -0.0236, -0.0420, 0.0038, 0.0048, 0.0046, 0.0046),
    (0.0450, 0.0254, -0.0104, -0.0286, -0.0476, 0.0038, 0.0050, 0.0046, 0.0036),
    (0.0510, 0.0252, -0.0088, -0.0312, -0.0560, 0.0038, 0.0050, 0.0040, 0.0010),
    (0.0550, 0.0252, -0.0080, -0.0324, -0.0690, 0.0038, 0.0050, 0.0030, 0),
    (0.0610, 0.0250, -0.0074, -0.0332, -0.0696, 0.0038, 0.0050, 0.0026, 0),
    (0.0680, 0.0250, -0.0070, -0.0332, -0.0696, 0.0038, 0.0050, 0.0026, 0),
]


def zek_kapak(p, d, y, q=1.0):
    """q: kapakların boruya göre küçülmesi. Sağda iki katlı iri tırtıklı düğme, solda alçak hava kapağı; hepsi siyah."""
    w = (0, 1, 0)
    o = np.array([-d.X, y, d.Z])
    swap(p, M.lathe([(0.0186 * q, -0.0004), (0.0186 * q, 0.0014), (0.0178 * q, 0.0022), (0.0150 * q, 0.0022)], o, w, 40, crease=30), peg(o, o + [0, 0.0020, 0], 0.0184 * q, 14), 'cap')
    dial(p, o, 0.0022, 0.0086, 0.0176 * q, 'cap', 20, 0.0013, seg=16)
    dial(p, o, 0.0084, 0.0128, 0.0126 * q, 'cap', 16, 0.0010, PLAY, 11)
    p.add(M.lathe([(0.0098 * q, 0.0126), (0.0094 * q, 0.0131), (0.0066 * q, 0.0131), (0.0062 * q, 0.0127)], o, w, 34, crease=30), 'knob', HIGH)
    screw(p, o + [0, 0.0127, 0], w, 0.0034, 0.0003, 'flat', 'cap', far=None, hexr=0.0015)
    o = o * [-1, 1, 1]
    swap(p, M.lathe([(0.0178 * q, -0.0004), (0.0178 * q, 0.0012), (0.0168 * q, 0.0020), (0.0126 * q, 0.0022), (0.0122 * q, 0.0044), (0.0112 * q, 0.0054), (0.0040 * q, 0.0056), (0, 0.0056)], o, w, 40, crease=30), Low([(0.0178 * q, 0.0), (0.0174 * q, 0.0018), (0.0118 * q, 0.0050), (0, 0.0054)], o, w, 14), 'cap')
    p.add(M.solid(S.box(o + [0, 0.0058, 0], (0.0086, 0.0012, 0.0020), None, 0.0005), 0.0006), 'cap', NEAR)


def olcek(p, d):
    """Borunun yuvadan çıktığı yerde açık renk çökme payı çizgileri ve küçük marka."""
    for a in (-52, 52):
        for k, w in ((0.0030, 26), (0.0052, 18), (0.0074, 12)):
            cizik(p, d, d.low - k, a, w)
    boru_yazi(p, 'rokkos', 0.0026, d.X, d.low - 0.0080, 0, d.r + 0.00025, d.Z, 'steel', -1)


def zek_crown():
    """Dövme taç: tablanın önünden iki yana düz inen kalın kiriş, üstünde işlenmiş oluk; derin yuvarlak yuvalar, iri siyah düğme, kırmızı yol halkası."""
    p = Cast('zek.crown')
    d = ZEK
    top = -0.0308
    tac(p, d, 0.0210, top, 0.0284, esnet(KOL_ZEK, d, top), kol_zek, k=0.0060, bevel=(7, 8, 9, 10, 11), lip=0.0003, waist=0.0244)
    zek_kapak(p, d, top)
    halka(p, d, d.X, d.low - 0.0250, 0.0011, 'knobB', 0.0016)
    olcek(p, d)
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
def esnet(K, d, top, x0=0.0725, e=1.0, oluk=1.0):
    """ZEK'in kol çizgisini başka çatalın boru aralığına ve yuva derinliğine taşır."""
    y = lambda v, a, b, c: a + (v - a) * (c - a) / (b - a) if v < a else v
    return [(x * d.X / x0, zf * e, zb * e, y(yt, -0.0112, K[-1][3], top + 0.0003), y(yb, -0.0300, K[-1][4], d.low + 0.0014), cw, cd, cb, q * oluk) for x, zf, zb, yt, yb, cw, cd, cb, q in K]


def tac_rokko(d, R, base, top, e, oluk, halka_=0.0250):
    p = Cast(d.id + '.crown')
    tac(p, d, R, top, base, esnet(KOL_ZEK, d, top, e=e, oluk=oluk), kol_zek, k=0.0056, bevel=(7, 8, 9, 10, 11), lip=0.0003, waist=base - 0.0040)
    zek_kapak(p, d, top, d.r / 0.0190)
    halka(p, d, d.X, d.low - halka_, 0.0011, 'knobB', 0.0016)
    olcek(p, d)
    return p.done()


def govde_rokko(d, prof, dip, br, cep, foot, hose, print_, kapak, seam=-0.0010, bevel=(1, 2, 3, 4), mount=SPLIT, axle=0.0790, x0=0.0556, **k):
    """Ortak kuruluş: düz bacak, köprü, ayaklar, fren kulağı, dingil, altlar. cep: [(köşeler, derinlik)] omuz altındaki döküm cepleri."""
    p = Cast(d.id + '.lowers')
    S0, X, Z = d.S0, d.X, d.Z
    prof = [(r, y if y >= 0 else S0 + y) for r, y in prof]
    post, holes = brake_mount(d, **mount)
    feet = [S.union(ayak_zek(d, -1, x0, axle, foot), ayak_zek(d, 1, x0, axle, foot), k=0.0001), post]
    cut = []
    for e in (1, -1):
        for q, z in cep:
            c = shapely.affinity.scale(F.soften(shapely.Polygon([(x, S0 + y) for x, y in q]), 0.0020), e, 1, origin=(0, 0))
            cut.append(prism(c, lambda x, y, z=z: Z + np.interp(y - S0, [-0.055, -0.033, -0.013, 0, 0.030], z), 0.09, 'z', 0.0010))
    govde(p, d, prof, dip, [br], feet, [delik(d, 0.0076), *holes, *cut], print_=print_, seam=None if seam is None else S0 + seam, bevel=bevel, **{'root': 0.020, 'join': 0.0040, 'foot': 0.007, **k})
    wiper(p, d)
    axle_ends(p, d, x0 - 0.0096, axle + 0.0004, r=0.0075, ri=0.0050, flange=0.0104, xr=axle + 0.0016, mat='cap')
    perde(p, d, foot, 0.94)
    taban(p, d, dip, 0.94)
    bleeder(p, d, S0 - 0.0100, 180, r=0.0044, out=kapak)
    hose_guide(p, d, *hose)
    return p


def tutucu(p, d, x, y, z, w=0.0092, h=0.0052):
    """Köprüye vidalı siyah hortum tutucusu."""
    c = np.array([x, d.S0 + y, d.Z + z])
    p.cast(M.solid(S.box(c, (w, h, 0.0052), None, 0.0012), 0.0010), 'plastic', HIGH)
    p.add(M.lathe([(0.0030, -0.001), (0.0030, 0.0003), (0.0022, 0.0003), (0.0020, -0.0004), (0, -0.0004)], c + [-w * 0.37, 0, 0.0052], (0, 0, 1), 16, crease=30), 'cap', NEAR)


LYR = Dim('lyrix')
LYR.id = 'lyrix'
HOSE_LYR = (0.215, 192, 0.0208)
OMUZ_LYR = [
    (0, 0.0745, 0, 0.0555, 0.0535, 0.0410, 0.0020, 0.0020, 0.0020, 0.0020),
    (0.0200, 0.0744, 0.0190, 0.0553, 0.0535, 0.0410, 0.0020, 0.0020, 0.0020, 0.0020),
    (0.0380, 0.0738, 0.0298, 0.0492, 0.0535, 0.0405, 0.0020, 0.0024, 0.0030, 0.0030),
    (0.0532, 0.0730, 0.0388, 0.0410, 0.0528, 0.0395, 0.0020, 0.0030, 0.0070, 0.0065),
    (0.0650, 0.0545, 0.0402, 0.0310, 0.0512, 0.0340, 0.0020, 0.0040, 0.0125, 0.0110),
    (0.0795, 0.0310, 0.0402, 0.0190, 0.0488, 0.0250, 0.0022, 0.0060, 0.0190, 0.0165),
    (0.0935, 0.0080, 0.0402, 0.0040, 0.0440, 0.0120, 0.0040, 0.0100, 0.0240, 0.0210),
    (0.0960, -0.0080, 0.0408, -0.0110, 0.0380, 0.0040, 0.0165, 0.0190, 0.0245, 0.0220),
    (0.0935, -0.0230, 0.0432, -0.0240, 0.0325, 0.0020, 0.0170, 0.0180, 0.0220, 0.0190),
    (0.0880, -0.0400, 0.0490, -0.0405, 0.0262, 0.0010, 0.0140, 0.0145, 0.0170, 0.0165),
    (0.0790, -0.0600, 0.0600, -0.0602, 0.0208, 0.0000, 0.0080, 0.0060, 0.0090, 0.0070),
]
PLAKA_LYR = [(0.0540, 0.0737), (0.0508, 0.0737), (0.0508, 0.0462), (0.0752, 0.0108), (0.0942, 0.0062), (0.0955, 0.0080)]
KUSAK_LYR = [(0.0510, 0.0737), (0.0418, 0.0737), (0.0418, 0.0456), (0.0650, 0.0100), (0.0751, 0.0103), (0.0510, 0.0458)]
KABURGA_LYR = [(-0.0050, 0.0080), (0.0044, 0.0080), (0.0042, -0.0280), (0.0030, -0.0480), (0.0002, -0.0620), (-0.0032, -0.0490), (-0.0046, -0.0280)]
TAKMA_LYR = [
    (0, 0.0757, 0, 0.0550, 0.0628, 0.0470),
    (0.0200, 0.0754, 0.0195, 0.0548, 0.0626, 0.0470),
    (0.0260, 0.0752, 0.0250, 0.0532, 0.0623, 0.0470),
    (0.0292, 0.0750, 0.0282, 0.0508, 0.0616, 0.0470),
    (0.0355, 0.0744, 0.0340, 0.0460, 0.0590, 0.0470),
    (0.0415, 0.0736, 0.0394, 0.0408, 0.0562, 0.0470),
]


def lyrix_lowers():
    """ZEK'in ince kardeşi: aynı siyah parçalı alçak bağ, ama omuz daha dik iner, yanağı dar, bacağı 41 mm."""
    d = LYR
    prof = [(0.0198, 0.0), (0.0200, 0.06), (0.0204, 0.14), (0.0208, 0.22), (0.0210, -0.0520), (0.0216, -0.0380), (0.0243, -0.0140), (0.0248, -0.0090), (0.0248, -0.0012)]
    p = govde_rokko(d, prof, (-0.0140, -0.0225), omuz(d, OMUZ_LYR), [], 0.0152, HOSE_LYR, 0.0209, 0.0243, axle=0.0770)
    plaka(p, d, PLAKA_LYR, KUSAK_LYR)
    sirt(p, d, d.X, KABURGA_LYR, 0.0474, 0.395)
    takma(p, d, TAKMA_LYR)
    mil_yazi(p, d, 'rokkos', 0.0056, 0.0)
    tutucu(p, d, 0.0770, 0.0020, 0.0440)
    return p.done()


def lyrix_yazi():
    return omuz_yazi(LYR, PLAKA_LYR, 0.0050, (0.0130, 0.0640, 0.0631, 0.0064))


def lyrix_crown():
    return tac_rokko(LYR, 0.0196, 0.0284, -0.0335, 0.95, 1.15)


# ---------------------------------------------------------------- Spike: 35 mm hafif patika
SPI = Dim('spike')
SPI.id = 'spike'
HOSE_SPI = (0.215, 192, 0.0202)
OMUZ_SPI = [
    (0, 0.0778, 0, 0.0560, 0.0580, 0.0420, 0.0085, 0.0052, 0.0090, 0.0040),
    (0.0240, 0.0765, 0.0220, 0.0547, 0.0580, 0.0420, 0.0085, 0.0052, 0.0090, 0.0040),
    (0.0390, 0.0738, 0.0325, 0.0488, 0.0576, 0.0415, 0.0090, 0.0056, 0.0098, 0.0044),
    (0.0505, 0.0712, 0.0392, 0.0400, 0.0570, 0.0405, 0.0125, 0.0070, 0.0125, 0.0070),
    (0.0600, 0.0610, 0.0430, 0.0320, 0.0558, 0.0370, 0.0170, 0.0095, 0.0115, 0.0110),
    (0.0720, 0.0440, 0.0462, 0.0230, 0.0536, 0.0300, 0.0205, 0.0125, 0.0100, 0.0140),
    (0.0840, 0.0230, 0.0464, 0.0110, 0.0500, 0.0190, 0.0245, 0.0170, 0.0100, 0.0160),
    (0.0955, 0.0010, 0.0452, -0.0020, 0.0440, 0.0070, 0.0330, 0.0235, 0.0110, 0.0190),
    (0.0948, -0.0120, 0.0466, -0.0130, 0.0390, 0.0040, 0.0320, 0.0210, 0.0100, 0.0180),
    (0.0900, -0.0230, 0.0512, -0.0235, 0.0325, 0.0020, 0.0260, 0.0190, 0.0070, 0.0140),
    (0.0800, -0.0370, 0.0550, -0.0372, 0.0205, 0.0010, 0.0160, 0.0080, 0.0060, 0.0060),
]


def spike_lowers():
    """Tek renk, tek parça: üstü hafif kavisli bağ, uzun yatık omuz, ortasından bacağın önüne inen keskin sırt."""
    d = SPI
    prof = [(0.0196, 0.0), (0.0197, 0.06), (0.0199, 0.14), (0.0201, 0.22), (0.0202, -0.0260), (0.0206, -0.0220), (0.0232, -0.0130), (0.0236, -0.0100), (0.0236, -0.0012)]
    p = govde_rokko(d, prof, (-0.0130, -0.0160), omuz(d, OMUZ_SPI, soft=0.0036), [], 0.0150, HOSE_SPI, 0.0202, 0.0232, seam=None, axle=0.0770, root=0.030)
    tutucu(p, d, 0.0720, 0.0170, 0.0400, 0.0070, 0.0066)
    return p.done()


def spike_crown():
    return tac_rokko(SPI, 0.0197, 0.0282, -0.0330, 0.96, 0.35, 0.0220)


# ---------------------------------------------------------------- Spike DJ: 35 mm, kısa yol, 26 teker
SDJ = Dim('spikedj')
SDJ.id = 'spikedj'
HOSE_SDJ = (0.190, 192, 0.0210)
OMUZ_SDJ = [
    (0, 0.0650, 0, 0.0503, 0.0560, 0.0410, 0.0070, 0.0030),
    (0.0220, 0.0648, 0.0190, 0.0478, 0.0560, 0.0410, 0.0070, 0.0030),
    (0.0380, 0.0615, 0.0310, 0.0412, 0.0556, 0.0405, 0.0080, 0.0034),
    (0.0510, 0.0550, 0.0385, 0.0310, 0.0548, 0.0385, 0.0090, 0.0040),
    (0.0630, 0.0425, 0.0412, 0.0210, 0.0532, 0.0335, 0.0100, 0.0050),
    (0.0760, 0.0265, 0.0412, 0.0100, 0.0505, 0.0262, 0.0110, 0.0065),
    (0.0890, 0.0090, 0.0402, -0.0010, 0.0465, 0.0150, 0.0130, 0.0085),
    (0.0948, -0.0050, 0.0398, -0.0110, 0.0420, 0.0040, 0.0150, 0.0100),
    (0.0925, -0.0200, 0.0412, -0.0230, 0.0368, 0.0020, 0.0160, 0.0105),
    (0.0880, -0.0350, 0.0460, -0.0360, 0.0310, 0.0010, 0.0160, 0.0095),
    (0.0820, -0.0520, 0.0540, -0.0522, 0.0205, 0.0000, 0.0120, 0.0060),
]


def spikedj_lowers():
    """Sokak çatalı: köşesiz, etli yay; omuz dolgun bir kabarıkla bacağa akar, cep yoktur."""
    d = SDJ
    prof = [(0.0202, 0.0), (0.0206, 0.05), (0.0208, 0.12), (0.0208, 0.20), (0.0210, -0.0500), (0.0218, -0.0360), (0.0238, -0.0160), (0.0242, -0.0100), (0.0242, -0.0012)]
    mount = dict(leg=(0.012, 0.002, 0.0095), up=(0.066, 0.004, 0.0108))
    p = govde_rokko(d, prof, (-0.0120, -0.0140), omuz(d, OMUZ_SDJ, soft=0.0070, section=yay_kesit, smooth=YAY), [], 0.0158, HOSE_SDJ, 0.0207, 0.0238, seam=None, bevel=0.0009, mount=mount, axle=0.0720, x0=0.0506, join=0.0060)
    tutucu(p, d, 0.0620, 0.0230, 0.0470, 0.0076, 0.0056)
    return p.done()


def spikedj_crown():
    return tac_rokko(SDJ, 0.0202, 0.0290, -0.0335, 1.02, 0.0, 0.0330)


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
    tac_eski(p, d, 0.0215, d.low, top, 0.0286, keys, k=0.0055)
    caps(p, d, top, 0.0114, damper=False)
    return p.done()


PARTS = {f'{b}.{q}': globals()[f'{b}_{q}'] for b, k in {'baxxer': 3, 'zek': 2, 'lyrix': 2, 'spike': 2, 'spikedj': 2, 'altin35': 2}.items() for q in ('lowers', 'crown', 'top')[:k]}
PARTS |= {'zek.yazi': zek_yazi, 'lyrix.yazi': lyrix_yazi}
META, OCCLUDERS, SCENE = wire(
    PARTS,
    {
        'baxxer': dict(d=BAX, bike='firtina', hose=HOSE_BAX, top=0.0330, leg=0.0372, print=0.0255),
        'zek': dict(d=ZEK, bike='poyraz', hose=HOSE_ZEK, leg=-0.0350, print=0.0222),
        'lyrix': dict(d=LYR, bike='poyraz', hose=HOSE_LYR, leg=-0.0350, print=0.0209),
        'spike': dict(d=SPI, bike='yoruk', hose=HOSE_SPI, leg=-0.0350, print=0.0202),
        'spikedj': dict(d=SDJ, bike='taklaci', hose=HOSE_SDJ, leg=-0.0350, print=0.0207),
        'altin35': dict(d=ALT, bike='marti', hose=HOSE_ALT, leg=-0.0165, print=0.0208),
    },
)
GROUND = None
