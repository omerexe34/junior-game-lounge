"""Rockraider Street: sahibinin sokak için topladığı küçük kadrolu, 26 tekerli mat siyah hardtail. Boruları yuvarlağa yakın hidroform alüminyumdur, dikişleri açıkta durur:
kalın alt boru kafanın altında boynunu öne kırar, üst maşalar uzun bir yay çizip sele borusuna üst borunun bir karış altından bağlanır. Arka fren hortumu alt borunun karnında üç
kelepçeyle dışarıdan gider. Sahibinin ekledikleri de modeldendir: sağ alt maşaya sarılı kırmızı bant, kırmızı sele kelepçesi, mavi alt yatak halkası, kafadaki çıkartmalar,
boğazın önünde altı gözlü far, gidonun yazısı, selenin çizgisi. Ölçüler fotoğraftan çözülmüştür."""
import numpy as np
import shapely
from shapely import affinity
from jf import bake, hidroform as K, sdf as S, mesh as M, frame as F
from jf.hidro import X, HALF, Hidro, bukum, gobek_kapak, hat, hortum, giris, cikis, kabartma, kati, kaynak, kulak_yuzu, kur, yumusat, kafa
from jf.hidroform import V
from jf.freze import word
from jf.kabartma import CODE  # 9-12: ağ o düzey için kurulmuştur, sadeleştirilmez

from parts import shocks_ortak  # noqa: F401 ('dar' harfleri)

ID = 'kaya'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR; CX = o.chainX
HR0, HR1 = .0275, .0245; ST0, ST1 = b(0, .004), b(.368, -.1205); DIR = M.unit(ST1 - ST0); st = lambda s: ST0 + DIR * s; STR = .0162; SU = float(np.linalg.norm(ST1 - ST0))
dr = lambda y, z, x=0.0: ax + V(x, y, z)  # dingile göre nokta

# ---------------------------------------------------------------- ön üçgen (noktalar göbeğe göre [y, z])
KAFA, KAFAT = kafa(o, HR0, HR1, (.0255, .0238, .0232), .0125, .0110)
ALT = Hidro(bukum([h(.043, .0), b(.5180, .3230), b(.4640, .2695), b(.0170, .0010)], [.050, .080], 160), [(0, .043), (.12, .046), (.30, .048), (.85, .048), (1, .056)], [(0, .0262), (.14, .0262), (.30, .0246), (.85, .0246), (1, .0255)], eu=2.7, tap=-.05, kir=1.62, n=160)  # kafadan göbeğe
UST = Hidro([h(.0770, -.004), b(.4985, .2120), b(.4213, .0620), b(.3430, -.0880), b(.3316, -.1100)], [(0, .0375), (.35, .0345), (1, .0318)], [(0, .0187), (.35, .0168), (1, .0158)], eu=2.9, kir=1.60, n=120)  # kafadan sele borusuna, sırtı düz
SELE = S.union(S.cyl(st(.010), st(SU), STR, round_=.0004), S.cyl(st(.0), st(.120), .0185, STR), k=.004)
GOBEK = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0235, round_=.0014)
LASTIK = S.cyl(X(ax, -.0350), X(ax, .0350), o.Rr + .0060, round_=.020)


def cift(pts, *a, **k):
    """Sol kol ile aynası."""
    s = Hidro([b(y, z, x) for y, z, x in pts], *a, flat=False, **k); g = S.S(lambda p: s.fn(p * [-1, 1, 1]), s.lo * [0, 1, 1] - [s.hi[0], 0, 0], s.hi * [0, 1, 1] - [s.lo[0], 0, 0]); return s, g


SS = [(.300, -.100, .0120), (.296, -.120, .0225), (.285, -.155, .0400), (.268, -.190, .0475), (.236, -.243, .0510), (.189, -.305, .0545), (.139, -.365, .0605), (.086, -.415, .0690), (.054, -.436, .0715)]
CS = [(.004, -.020, .0330), (.005, -.055, .0405), (.0055, -.105, .0438), (.0055, -.180, .0490), (.0050, -.270, .0590), (.0040, -.345, .0680), (.0035, -.398, .0710)]
SSL, SSR = cift(SS, [(0, .0150), (.18, .0170), (1, .0150)], [(0, .0100), (.2, .0112), (.8, .0108), (1, .0100)], eu=2.6, kir=1.66, n=90)
CSL, CSR = cift(CS, [(0, .0170), (.20, .0125), (.42, .0140), (1, .0140)], [(0, .0150), (.25, .0130), (.6, .0108), (1, .0105)], eu=2.6, n=80)
XI, XD = .0742, .0815  # kulağın iç ve dış yüzü
_dr = lambda y, z, r: (ax[1] + y, ax[2] + z, r)
KULAK = yumusat(shapely.unary_union([K.hull(_dr(0, 0, .0165), _dr(.0300, -.0015, .0118)), K.hull(_dr(.0300, -.0015, .0118), _dr(.0560, .0010, .0098)), K.hull(_dr(0, .002, .0158), _dr(.0020, .0400, .0112)), K.hull(_dr(.036, .006, .006), _dr(.0030, .0400, .006)).intersection(K.hull(_dr(.014, .014, .012)))]), .010, .0010)
KAL = .52  # arka kaliper iki maşanın arasında


def _bosluk(e):
    """Sağda aynakol dişlisine, solda diske yer: maşanın yanından alınan sığ ezik."""
    return S.cyl(X(o.bb, -CX - .0035), X(o.bb, -CX + .0055), o.ringR + .0045, round_=.002) if e < 0 else S.box(b(0, 0) - [0, .5, 0], (.001, .001, .001))


def on_ucgen(f): f.add(kati(S.union(S.cut(ALT, S.cyl(h(-.05), h(L + .05), .0180)), S.cut(UST, S.cyl(h(-.05), h(L + .05), .0180)), SELE, GOBEK, k=.0009), .0019, half=True), 'paint'); f.add(kati(KAFAT, .0019, half=True), 'paint')


def arka(f):
    """Maşalar, sacdan kesilmiş kulaklar, iki köprü."""
    for e, s, c in ((1, SSL, CSL), (-1, SSR, CSR)):
        f.add(kati(S.cut(s, S.cyl(st(.2), st(.36), STR - .003)), .0017), 'paint'); f.add(kati(S.cut(c, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0190), LASTIK, _bosluk(e), k=.0015), .0017), 'paint')
        f.add(M.plate(KULAK.difference(F.disc2(ax, .0061)), *((XI, XD) if e > 0 else (-XD, -XI)), .0010), 'paint')
        f.add(M.ring(X(ax, e * XD), X(ax, e * (XD + .0006)), .0135, .0062, 32, .0002), 'alloy', 1)
    f.add(kati(S.cut(S.cyl(b(.2745, -.1740, -.040), b(.2745, -.1740, .040), .0072), LASTIK), .0012), 'paint'); kop = S.slab(yumusat(shapely.Polygon([b(y, z)[1:] for y, z in ((.012, -.018), (.0125, -.070), (-.0060, -.070), (-.0075, -.018))]), .003, .003), -.041, .041, .002)
    f.add(kati(S.cut(kop, LASTIK, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0190), k=.003), .0016), 'paint')
    f.add(kati(F.post_mount(o, KAL, [X(dr(.0440, .012), .0715), X(dr(.0030, .068), .0690)]), .0013), 'paint'); kulak_yuzu(f, o, KAL)


def dikis(f):
    """Açıkta duran TIG dikişleri: telefonda da borunun dibinde ince bir ışık halkası."""
    for A, B, kw in ((ALT, KAFA, {}), (UST, KAFA, {}), (UST, SELE, {}), (ALT, GOBEK, {}), (S.cyl(st(.0), st(.120), .0185, STR), GOBEK, {}), (SSL, SELE, {'k': 1}), (CSL, GOBEK, {'k': 1})):
        w = kaynak(A, B, r=.0031, pitch=.0036, lift=.0007, dalga=.40)
        if w: f.add(w, 'weld', 1); kw.get('k') and f.add(M.mirror(w), 'weld', 1)


def uclar(f):
    """Aktarıcı kulağı ve boydan boya mil."""
    km = dr(-.027, .010); hang = yumusat(shapely.unary_union([F.disc2(ax, .0140), F.hull2([(ax, .0115), (dr(-.015, .0060), .0086)]), F.hull2([(dr(-.015, .0060), .0080), (km, .0084)])]), .006).difference(F.disc2(ax, .0061))
    f.add(M.plate(hang.difference(F.disc2(km, .0048)), -.0880, -(XD + .0004), .0008), 'ano'); f.add(M.lathe([(.0076, 0), (.0076, .0068), (.0070, .0074), (.0046, .0074), (.0046, .0030)], X(km, -.0826), (-1, 0, 0), 24), 'ano', 1)
    f.add(M.rod(X(ax, -.0888), X(ax, XD + .001), .0060, seg=20), 'steel'); f.add(M.lathe([(.0104, -.0004), (.0104, .0010), (.0096, .0017), (.0060, .0017)], X(ax, -.0880), (-1, 0, 0), 28), 'ano')
    f.add(M.lathe([(.0110, -.0010), (.0110, .0042), (.0098, .0056), (.0046, .0056), (.0040, .0010), (0, .0010)], X(ax, XD), (1, 0, 0), 30), 'ano')


BANT = Hidro([b(y, z, -x) for y, z, x in ((.0060, -.094, .0437), (.0055, -.180, .0490), (.0050, -.270, .0590), (.0040, -.345, .0680), (.0020, -.392, .0705))], [(0, .0150), (.1, .0172), (.6, .0190), (.9, .0205), (1, .0170)], [(0, .0140), (.08, .0152), (.45, .0150), (.75, .0168), (.93, .0172), (1, .0130)], eu=2.5, n=90, flat=False)


def bant(f):
    """Sağ alt maşaya elle sarılmış parlak bant: çapraz bindirmeler, uzun yumuşak kırışıklar. Dört düzey ayrı ızgaradan kurulur: sadeleştirme bükümü kırık taşa çevirir."""
    LB = float(np.linalg.norm(np.diff(BANT.C, axis=0), axis=1).sum())
    def yuz(t, a):
        s = t * LB; k = np.mod(s / .0205 - .45 * np.sin(a + .6) + .10 * np.sin(s * 71), 1); uc = np.clip(np.minimum(t, 1 - t) / .02, 0, 1)
        r = .0013 * (1 - k) ** 1.4 * np.clip(k / .07, 0, 1) + .0006 * np.sin(s * 150 + 2 * a) * np.sin(s * 53 + a) + .0003 * np.sin(s * 420 - 3 * a) * k
        return BANT.surf(t, a, r * uc - .0028 * (1 - uc))
    for kod, m_, n_ in zip(CODE, (190, 104, 26, 10), (28, 18, 10, 7)):
        P = np.array([[yuz(t, a) for a in np.arange(n_) / n_ * 2 * np.pi] for t in np.linspace(0, 1, m_)]); T = np.gradient(P, axis=0); Q = np.roll(P, -1, 1) - np.roll(P, 1, 1); N = np.cross(T, Q); N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
        if (N * (P - P.mean(1, keepdims=True))).sum() < 0: N = -N
        i, j = (g.ravel() for g in np.meshgrid(np.arange(m_ - 1), np.arange(n_), indexing='ij')); j2 = (j + 1) % n_; q = lambda a, c: a * n_ + c; t = np.concatenate([np.stack([q(i, j), q(i + 1, j), q(i + 1, j2)], 1), np.stack([q(i, j), q(i + 1, j2), q(i, j2)], 1)])
        P, N = P.reshape(-1, 3), N.reshape(-1, 3); e = np.einsum('ij,ij->i', np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]), N[t[:, 0]]).sum(); f.add((P, N, t if e > 0 else t[:, ::-1]), 'spring', kod)


# Arka frenin hortumu: ilk kelepçeden göbeğin altına, oradan sol maşanın içinden kalipere
TK = (.235, .500, .765); _t = np.linspace(.20, .90, 9); HAT = hat(ALT, [(t, 90) for t in _t], .0095)
_altta = [b(-.0290, .0100, .008), b(-.0290, -.014, .018), b(-.0175, -.060, .0355), b(-.0140, -.120, .0410), b(-.0130, -.200, .0480)]; HOR = S.curve(HAT + _altta, 70)


def kelepce(f, t):
    """Hortumu borudan bir parmak açıkta tutan kelepçe: borudaki göz, vidalı plastik ayak."""
    p = ALT.surf(t, np.pi / 2); n = M.unit(S.grad(ALT, p[None])[0]); T = ALT.at(t)[1]; T = M.unit(T - (T @ n) * n); c = p + n * .0095
    f.add(M.rod(p - n * .002, p + n * .0022, .0056, seg=18, chamfer=.0005), 'paint', 1); f.add(kati(S.union(S.cyl(c - T * .0062, c + T * .0062, .0044, round_=.0010), S.box(p + n * .0030, (.0062, .0050, .0024), np.stack([V(1, 0, 0), T, n]), .0010), k=.002), .0008), 'ano')


def donanim(f):
    """Kelepçe, göbek kapakları, kelepçeli hortum, çamurluk gözleri."""
    gobek_kapak(f, o, HALF, .0218); hortum(f, HOR, .0026)
    for t in TK: kelepce(f, t)
    q = b(-.0140, -.120, .0410); f.add(M.rod(q - [0, 0, .003], q + [0, 0, .003], .0042, seg=14), 'ano', 1)
    for t, e in ((.40, 1), (.40, -1), (.93, 1), (.93, -1)): p = SSL.surf(t, 0) * [e, 1, 1]; f.add(M.rod(p - V(e * .002, 0, 0), p + V(e * .0012, 0, 0), .0050, seg=18, chamfer=.0005), 'paint', 1); f.add(M.bolt(p + V(e * .0010, 0, 0), (e, 0, 0), .0036, h=.0016, kind='dome', seg=14), 'steel', 2)


SECTIONS = {'govde': on_ucgen, 'arka': arka, 'dikis': dikis, 'uclar': uclar, 'donanim': donanim}; BORULAR = [ALT, UST, SELE, KAFA, GOBEK, SSL, SSR, CSL, CSR]


def _yaz(s, boy, en=None, tip='koseli'):
    """Harfleri çokgen olarak verir, ortası sıfırda."""
    g = word(tip, s, boy); x0, y0, x1, y1 = g.bounds; g = affinity.translate(g, -(x0 + x1) / 2, -(y0 + y1) / 2); return affinity.scale(g, en / (x1 - x0), 1, origin=(0, 0)) if en else g


def _sik(v, t, en):
    """Yazı boruya sarılmadan önce iç kenarları en boyuna kadar böler: uzun üçgenin ortası borunun içine gömülür, harf kırık görünür."""
    from trimesh.remesh import subdivide_to_size
    v, t = subdivide_to_size(v, t, en, max_iter=12); a, i = np.unique(np.round(v, 7), axis=0, return_inverse=True); t = i.reshape(-1)[t]; return a, t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]


def cikartma(f):
    """Kafa borusunun önündeki eski çıkartmalar: üstte beyaz ve mavi sprey yazısı, ortada kırmızı kelime, altta mavi beyaz dikey şerit (bizim çizimlerimiz)."""
    r = lambda d: np.interp(d, [.0125, L * .5, L - .011], [.0253, .0239, .0232]); kat = lambda g, d, mat, z=.00045, kp=1: f.add(kati(kabartma(o, g, float(r(d)), -.0010, z, d, .0001), .00055), mat, kp)
    leke = shapely.unary_union([shapely.Point(x, y).buffer(q) for x, y, q in ((-.0068, .006, .0042), (.0010, .0085, .0050), (.0072, .005, .0040), (-.0030, -.002, .0046), (.0052, -.0035, .0042), (-.0082, -.0065, .0026), (.0006, -.0078, .0030))])
    oy = shapely.unary_union([shapely.Point(x, y).buffer(q) for x, y, q in ((-.0050, .0050, .0016), (.0030, .0062, .0020), (.0008, -.0012, .0018), (.0060, -.0010, .0014), (-.0040, -.0040, .0012))]); d = L - .0270
    leke, oy = (affinity.scale(g, 1.22, 1.30, origin=(0, 0)) for g in (leke, oy)); kat(leke.difference(oy), d, 'label'); kat(shapely.unary_union([oy.buffer(-.0004), affinity.translate(leke.buffer(-.0025), .0014, -.0010).difference(leke.buffer(-.0032))]), d, 'shockC', .0006)
    kat(shapely.box(-.0135, -.0050, .0135, .0050), L - .0480, 'spring'); kat(_yaz('CORE', .0062, .0220), L - .0480, 'label', .0007, 2)
    kat(shapely.box(-.0100, -.0022, .0040, .0022), L - .0565, 'label'); kat(shapely.box(-.0098, -.0165, -.0012, .0165), .0420, 'shockC'); kat(shapely.box(-.0004, -.0165, .0058, .0165), .0420, 'label')
    kat(affinity.translate(affinity.rotate(_yaz('STREET', .0044, .0290), -90, origin=(0, 0)), .0027, 0), .0420, 'dark', .0007, 2)


def frame():
    f = M.Part('frame'); f.merge(kur(SECTIONS, BORULAR, 1.0)); bant(f); cikartma(f)
    f.add(M.lathe([(.0165, L + .0006), (HR1, L + .0006), (HR1 - .0008, L + .004), (HR1 - .0055, L + .0078), (.0165, L + .0078)], o.h(0), o.up, 56), 'ano')
    f.add(M.lathe([(.0200, -.0078), (HR0 - .0018, -.0078), (HR0 - .0004, -.0068), (HR0 + .0014, .0002), (HR0 + .0022, .0010), (HR0 + .0022, .0100), (HR0 + .0014, .0108), (.0240, .0112)], o.h(0), o.up, 56), 'shockC')  # mavi eloksal alt yatak
    K.clamp(f, st(SU - .0125), st(SU + .0010), STR, .0042, 'link', side=-1); return f


# ---------------------------------------------------------------- sahibinin ekledikleri: gidonla dönen far, gidonun yazısı, selenin çizgisi
STEM = o.geo['stem']; GY = .022  # gidon merkezi, boğazın çerçevesinde (0, GY, STEM)


def far():
    """Altı gözlü LED far: boğazın önünde gidona kelepçeli, yatay; çerçevesi boğazın çerçevesidir (y=0 yatak kapağının üstü)."""
    f = M.Part('far'); c = V(-.001, GY - .0050, STEM + .0420); W, Hh, D = .0665, .0165, .0165
    kesit = shapely.Polygon([(-Hh, -D), (Hh * .55, -D), (Hh, -D * .55), (Hh, D * .60), (Hh * .72, D), (-Hh * .80, D), (-Hh, D * .75)]).buffer(-.0014).buffer(.0014)  # (y, z)
    g = S.slab(affinity.translate(kesit, c[1], c[2]), c[0] - W, c[0] + W, .0012); cam = S.box(c + V(0, -.0010, D), (W - .0050, .0108, .0024), None, .0012)
    f.add(kati(S.cut(g, cam, *[S.box(c + V(0, Hh, z), (W - .008, .0007, .0010), None, .0002) for z in (-.006, -.001, .004)], k=.0004), .0010), 'ano')
    f.add(M.plate(shapely.box(-W + .0052, -.0106, W - .0052, .0106), 0, .0006, bevel=.0002, R=np.stack([V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)], 1), o=c + V(0, -.0010, D - .0024)), 'alloy')
    R = np.stack([V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)], 1)  # gözler: açık renkli yansıtıcı hücre, ortasında LED, üst ve yanda gölgeli kırım
    for i in range(6):
        q = c + V((i - 2.5) * .0202, -.0010, D - .0019); f.add(M.plate(shapely.box(-.0092, -.0100, .0092, .0100), 0, .0005, bevel=.0002, R=R, o=q), 'label')
        f.add(M.plate(shapely.Polygon([(-.0092, .0100), (.0092, .0100), (.0050, .0052), (-.0050, .0052)]), .0004, .0008, bevel=.0001, R=R, o=q), 'steel', 1); f.add(M.plate(shapely.Polygon([(-.0092, -.0100), (-.0092, .0085), (-.0056, .0040), (-.0056, -.0060)]), .0004, .0008, bevel=.0001, R=R, o=q), 'steel', 1)
        f.add(M.plate(shapely.box(-.0024, -.0026, .0024, .0022), .0004, .0011, bevel=.0002, R=R, o=q), 'dark', 1); f.add(M.plate(shapely.box(-.0015, -.0017, .0015, .0013), .0010, .0015, bevel=.0001, R=R, o=q), 'label', 1)
    for e in (1, -1): f.add(M.plate(kesit.buffer(.0009), 0, .0036, bevel=.0008, R=np.diag([e, 1, 1]), o=c + V(e * (W - .0004), 0, 0)), 'plastic')
    f.add(M.plate(_yaz('LUMEN', .0032, .0150), 0, .0003, bevel=.00005, R=np.stack([V(0, 1, 0), V(1, 0, 0), V(0, 0, -1)], 1), o=c + V(-.018, Hh, .0065)), 'label', 1)
    k = V(-.030, GY, STEM); f.add(kati(S.union(S.tube_ring(k - V(.0060, 0, 0), k + V(.0060, 0, 0), .0205, .0166, .0008), S.box(k + V(0, .001, .0225), (.0060, .0085, .0060), None, .0012), k=.002), .0011), 'plastic')
    f.add(kati(S.box(c + V(.028, -Hh - .0065, -.001), (.0105, .0075, .0085), None, .0022), .0012), 'plastic')  # altındaki düğme ve şarj kapağı
    f.add(M.sweep(S.curve([c + V(.040, -.004, -D), c + V(.046, -.010, -.034), V(.030, -.014, .020), V(.026, -.020, -.004), V(.0, -.022, -.0275), V(-.026, -.020, -.006), V(-.026, -.016, .018)], 40), .0019, 8, caps=True), 'hose', 1); return f


def _gidon():
    """bike-build.js barCurve ile aynı eğri; sağ yarı, çatal yerelinde. y: gidonun merkezi."""
    s = lambda a, c, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (c - a), 0, 1)); r, w = o.geo['rise'], o.geo['bars'] / 2; x1 = .132 + max(0, r - .03) * .25; y = o.a2c + L + .0078 + .006 + GY
    x = np.linspace(.03, .20, 60); return np.stack([-x, y + r * s(.034, x1, x) + np.tan(.087) * np.maximum(0, x - x1 * .75), STEM - np.tan(.14) * np.maximum(0, x - .09)], 1), .0111 + .0064 * (1 - s(.034, .125, x))


def far_egik():
    """Far gidonun ekseninde 20 derece öne yatar: çatal açısı kadar kalkık duran boğazda ışık yolu ancak böyle görür."""
    a = np.radians(20); R = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]]); q = V(0, GY, STEM); return M.Part('far').merge(far(), R, q - R @ q)


# Alt bacakların köprüsü: tepesi düz, iki köşesi kırık, geniş yanaklı kemer; dış pah köşeden bacağın ortasına inen uzun çizgiyi verir. Kolun dibi ağızda bacağın dış yüzüne taşar, aşağıda sivrilip bacağa gömülür.
# satır: dış x, dış y, iç x, iç y, ön z, arka z, dış pahın eni ve boyu, iç pahın eni ve boyu, dış çıta, iç çıta, oyuk, arka oyuk
KEMER = [(0, .4060, 0, .3835, .0705, .045, .0105, .0060, .004, .004, .0112, .0046, 0, .015), (.018, .4054, .017, .3833, .0705, .045, .0105, .0062, .004, .004, .0112, .0046, 0, .015),
         (.0360, .4030, .0320, .3800, .0702, .045, .0112, .0068, .004, .004, .0119, .0046, 0, .014), (.0500, .3940, .0400, .3720, .0690, .045, .0125, .0078, .004, .004, .0132, .0046, 0, .012),
         (.0665, .3790, .0455, .3560, .0660, .045, .0145, .0096, .004, .004, .0152, .0046, 0, .010), (.0810, .3640, .0490, .3380, .0610, .042, .0180, .0120, .0045, .0045, .0187, .0051, 0, .004),
         (.0935, .3490, .0510, .3160, .0535, .020, .0235, .0150, .0055, .0055, .0242, .0061, 0, 0), (.0915, .3180, .0500, .2960, .0470, .010, .0225, .0125, .0075, .0065, .0232, .0081, 0, 0),
         (.0860, .2750, .0510, .2650, .0425, .008, .0160, .0100, .0085, .0070, .0167, .0091, 0, 0), (.0770, .2250, .0600, .2250, .0385, .008, .0060, .0040, .003, .003, .0067, .0036, 0, 0)]


def _dokum(ad):
    """35 serisinin kalıbı, bu çatalın kemeriyle ve tacıyla: dövme kollar ortadan bacaklara iner, altları kavislidir."""
    from parts import forks_rokko as R
    kemer, tac, kapak = R.serit.bridge, R.fork_crown, R.caps
    R.caps = lambda p, d, y, *a, **k: kapak(p, d, -.0150, *a, **k)
    R.serit.bridge = lambda keys, *a, **k: kemer(KEMER, *a, **{**k, 'soft': .0060, 'bevel': .0026})
    KOL = [(0, .0345, -.0282, -.0080, -.0290, .006, .006, 0), (.016, .0340, -.0270, -.0084, -.0290, .006, .006, 0), (.028, .0350, -.0195, -.0104, -.0304, .007, .007, 0), (.041, .0372, -.0090, -.0148, -.0360, .008, .008, 0), (.054, .0398, -.0040, -.0186, -.0420, .009, .009, 0), (.0685, .0402, -.0030, -.0200, -.0444, .009, .009, 0)]
    R.fork_crown = lambda p, d, Y, y0, y1, base, keys, *a: tac(p, d, .0232, -.0457, -.0150, base, KOL, *a)
    try: return getattr(R, ad)()
    finally: R.serit.bridge, R.fork_crown, R.caps = kemer, tac, kapak


def masa(): return _dokum('altin35_lowers')
def tac(): return _dokum('altin35_crown')


def halka():
    """Sol iç boruda yukarı itilmiş kırmızı çöküş lastiği: taçla birlikte durur."""
    f = M.Part('halka'); f.add(M.ring(V(.0685, -.0668, .018), V(0.0685, -.0642, .018), .0190, .0170, 32, .0008), 'link'); return f


def gidon_yazi():
    """Gidonun sağ kolundaki dik kalın harfler: boruya sarılan baskı, çatalın yerel çerçevesinde."""
    f = M.Part('gidonYazi'); C, r = _gidon(); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; T = M.unit(np.gradient(C, s, axis=0))
    v, n, t = M.plate(_yaz('DAYTON', .0200, .0560, 'yatik'), 0, .0004, bevel=.00005, res=.0024); v, t = _sik(v, t, .0046)  # harfler uçtan boğaza doğru okunur
    u, a, k = .062 - v[:, 1], v[:, 2], v[:, 0]; at = lambda A: np.stack([np.interp(u, s, A[:, i]) for i in range(3)], 1); c, d, R_ = at(C), M.unit(at(T)), np.interp(u, s, r); on = M.unit(np.cross(np.tile(V(0, 1, 0), (len(d), 1)), d)); on *= np.sign(on[:, 2:3]); up = M.unit(np.cross(d, on)); up *= np.sign(up[:, 1:2]); w = a / R_ + .35
    N = on * np.cos(w)[:, None] + up * np.sin(w)[:, None]; P = c + N * (R_ + k + .0008)[:, None]; e = np.einsum('ij,ij->i', np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]), N[t[:, 0]]).sum(); [f.add((P, N, t if e > 0 else t[:, ::-1]), 'dark', kod) for kod in CODE[:2]]; return f


def sele(sade=False):
    """Dolgun yanaklı eski usul sele: arkası geniş, burnu aşağı kıvrık; yanaklarında önden arkaya dalgalanan iki turkuaz çizgi ve küçük beyaz marka. Çerçevesi parts/cockpit.py selelerininkidir."""
    from parts import cockpit as C; import trimesh  # sade: Wasp'ın selesi, çizgi yerine yanakta tek ince dikiş ve marka
    p = M.Part('sele'); uc = [(28, 98), (27, 118), (21, 133), (11, 140), (0, 142)] if sade else [(25, 98), (21.5, 121), (13, 136), (0, 140)]; plan = [(0, -116), (20, -121), (42, -127), (60, -122), (74, -106), (78, -84), (73, -60), (59, -36), (45, -12), (35.5, 14), (30, 42), (28 if sade else 27, 70), *uc]
    spine = [(-127, 13), (-104, 12.5), (-80, 8), (-50, 2.6), (-20, .4), (0, 0), (45, 1.4), (85, 1.2), *([(108, -.5), (126, -5), (142, -13)] if sade else [(108, -5), (126, -14), (140, -24)])]
    alt = [(-127, -9), (-112, -28), (-88, -41), (-55, -44), (-20, -40), (0, -36), (50, -29), (100, -30), (126, -33), (142, -30)] if sade else [(-127, -14), (-100, -38), (-60, -45), (-20, -33), (0, -26), (50, -17), (100, -18), (140, -29)]
    Y = C.Cushion(plan, spine, [(-127, 8), (-85, 12), (-40, 12), (0, 10), (60, 8.5), (110, 7.5), (140, 7)], alt,
                  [(-127, 4), (-80, 7), (-40, 6), (0, 2), (60, 0), (140, 0)], [(-127, 1), (-108, 1.5), (-80, 2.4), (-20, 2.6), (36, 2.0), (66, 1.0), (88, 0), (140, 0)], [(-127, 30), (-60, 24), (0, 18), (60, 14), (140, 11)], 3.4, .12, 6.5)
    C.saddle_base(p, Y, socket=((31, -23, -78), (34, -13, -97), (0, -26.5, 104)))
    C.rails(p, [(8, -26, 106), (13, -30, 86), (20, -34, 52), (22, -35, 28), (22, -35, 0), (22, -35, -34), (25, -32, -57), (31, -23, -82), (33.5, -16, -95)], mat='ano'); sade or C.seat_head(p, -35, 12.5)
    v, n, t, m, kp = p.arrays(); mesh = trimesh.Trimesh(v, t[np.isin(m[t].min(1), [M.MID['saddle']]) & (kp[t].max(1) <= 2)], process=False)
    def in_(c, d):
        """c noktasından d yönüne: kılıfın yüzü ve dikmesi."""
        hit = mesh.ray.intersects_location([c - d * .10], [d], multiple_hits=True)
        if not len(hit[0]): return None
        i = np.linalg.norm(hit[0] - (c - d * .10), axis=1).argmin(); g = M.unit(mesh.face_normals[hit[2][i]]); return hit[0][i], g * (1 if g @ d < 0 else -1)
    def yon(P, N, T, w):
        e = np.einsum('ij,ij->i', np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]), N[T[:, 0]]).sum(); p.add((P, N, T if e > 0 else T[:, ::-1]), *w)
    def serit(e, pts, w):
        """pts: (z, yanaktan yukarı açı derece): boyuna yer ve bakış açısı; çizgi oraya iner."""
        z, a = S.spread([q[0] for q in pts], 48), np.radians(S.spread([q[1] for q in pts], 48)); H = [in_(V(0, -.018, zz), V(-e * np.cos(aa), -np.sin(aa), 0)) for zz, aa in zip(z, a)]; H = [q for q in H if q]
        P, N = np.array([q[0] for q in H]), np.array([q[1] for q in H]); T = M.unit(np.gradient(P, axis=0)); Y_ = M.unit(np.cross(T, N)); k = np.interp(np.arange(len(P)), [0, 6, len(P) - 9, len(P) - 1], [.3, 1, 1, .3])[:, None] * w / 2; q = len(P)
        A = np.concatenate([P + Y_ * k + N * .0002, P + N * .0009, P - Y_ * k + N * .0002]); yon(A, np.tile(N, (3, 1)), np.array([x for r in (0, 1) for i in range(q - 1) for x in ((r * q + i, r * q + q + i, r * q + i + 1), (r * q + i + 1, r * q + q + i, r * q + q + i + 1))]), ('alloy', 1) if sade else ('stem', 0))
    for e in (1, -1) if sade else ():
        serit(e, [(-.040, -6), (-.041, 14), (-.030, 28), (.0, 36), (.045, 45), (.085, 43), (.104, 26), (.110, 6)], .0017)
        v, n, t = M.plate(_yaz('CHROMA', .0075, .0580, 'yatik'), 0, .0003, bevel=.00003, res=.0030); v, t = _sik(v, t, .0040); H = [in_(V(0, -.0085 + b_, .012 - e * u), V(-e, 0, 0)) for _, u, b_ in v]
        yon(np.array([q[0] + q[1] * .0008 for q in H]), np.array([q[1] for q in H]), t, ('steel', CODE[0]))
    for e in () if sade else (1, -1):
        serit(e, [(-.112, 47), (-.090, 34), (-.062, 24), (-.034, 24), (-.004, 35), (.030, 47), (.064, 50), (.096, 42), (.116, 26), (.127, 8)], .0056); serit(e, [(-.078, 22), (-.056, 13), (-.030, 12), (-.004, 20), (.022, 31), (.042, 38)], .0050)
        v, n, t = M.plate(_yaz('BELLONA', .0052, .0300, 'dar'), 0, .0003, bevel=.00003, res=.0030); v, t = _sik(v, t, .0040); H = [in_(V(0, -.0125 + b_, .058 - e * u), V(-e, 0, 0)) for _, u, b_ in v]
        if any(q is None for q in H): print('sele yazısı boşa düştü')
        else: yon(np.array([q[0] + q[1] * .0008 for q in H]), np.array([q[1] for q in H]), t, ('label', CODE[0]))
    if sade: q = M.Part('sele'); C.seat_head(q, -35, 12.5); return q.merge(p, np.diag([1, 1, .96]), [0, 0, .024])  # sele direğin önüne sürülüdür
    return p


def elcik():
    """İki kilitli blok elcik: iri dikdörtgen lastik bloklar, aralarında dar oluk, iki ucunda siyah bilezik. Çerçevesi parts/cockpit.py elciklerininkidir."""
    from parts import cockpit as C
    p = M.Part('elcik'); Z0, X = (0, 0, 0), (1, 0, 0); L0, L1, L23 = C.L0, C.L1, C.L23
    for a in (0, 123.4): C.lock_ring(p, a, a + 9.6, 16.4)
    p.add(C.lathe([(14.6, 9.6), (14.6, 123.6)], Z0, X, 24), 'grip', L0); p.add(C.lathe([(14.6, 9.6), (14.6, 123.6)], Z0, X, 13), 'grip', L1); p.add(C.lathe([(15.4, 9.6), (16.0, 66), (15.4, 123.6)], Z0, X, 12, 50), 'grip', L23)
    hucre = [(18.0 + i * 16.3, k * 51.43, 7.4, 23.5, 0) for k in range(0, 7, 2) for i in range(7)] + [q for k in range(1, 7, 2) for q in [(13.7, k * 51.43, 3.1, 23.5, 0), (119.7, k * 51.43, 3.0, 23.5, 0)] + [(26.1 + i * 16.3, k * 51.43, 7.4, 23.5, 0) for i in range(6)]]
    p.add(C.pads(hucre, 14.5, 16.0, .7, fine=False), 'grip', L0); p.add(C.pads(hucre, 14.5, 16.0, .7, fine=False), 'grip', L1)
    for kod, n in ((L0, 24), (L1, 12), (L23, 9)): p.add(C.lathe([(14.6, 132.6), (14.2, 134.0), (11.6, 135.0), (0, 134.8)], Z0, X, n), 'plastic', kod)
    return p


PARTS = {'elcik': elcik, 'frame': frame, 'far': far_egik, 'masa': masa, 'tac': tac, 'halka': halka, 'gidonYazi': gidon_yazi, 'sele': sele}; BAKE = {'scale': 0.8}
META = {'ports': {'rear': [F.vec(HOR[0] - V(.001, 0, 0)), F.vec(M.unit(HOR[0] - HOR[1]) + V(-.25, 0, .35))]}, 'exit': {'rear': cikis(HOR)}, 'caliper': KAL, 'caliperBone': 'frame', 'hanger': F.vec(X(dr(-.027, .010), -.0901)), 'post': {'r': .0136, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}}
# Parçaların çerçeveleri ayrıdır, hepsi sıfırda üst üste durur: gölgeyi her biri yalnız kendinden alır.
OCCLUDERS = lambda P: {n: bake.Occluder([P[n]]) for n in P}
FAR = lambda P: {n: bake.far_occluders([P['far' if n in ('gidonYazi', 'halka') else n]]) for n in P}  # bu ikisi uzakta çizilmez
LOOK = {'paint': ('#26282b', .5, 0, .1), 'weld': ('#222326', .5, .3, .1), 'spring': ('#dc1f3a', .35, 0, .5), 'link': ('#e2261c', .32, .85, 0), 'shockC': ('#1467c8', .3, .9, 0)}
VIEWS = lambda: F.side_views(o)
