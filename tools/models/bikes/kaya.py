"""Rockraider Street: sahibinin sokak için topladığı küçük kadrolu, 26 tekerli mat siyah hardtail. Boruları yuvarlağa yakın hidroform alüminyumdur, dikişleri açıkta durur:
kalın alt boru kafanın altında boynunu öne kırar, üst maşalar yay çizip sele borusuna üst borunun bir karış altından bağlanır. Arka fren hortumu alt borunun karnında üç
kelepçeyle dışarıdan gider. Sahibinin ekledikleri de modeldendir: sağ alt maşaya sarılı kırmızı bant, kırmızı sele kelepçesi, mavi alt yatak halkası, kafadaki çıkartmalar,
boğazın önünde altı gözlü far, gidonun yazısı, selenin çizgisi. Ölçüler fotoğraftan çözülmüştür."""
import numpy as np
import shapely
from shapely import affinity
from jf import hidroform as K, sdf as S, mesh as M, frame as F
from jf.hidro import X, HALF, Hidro, bukum, gobek_kapak, hat, hortum, giris, cikis, kabartma, kati, kaynak, kilavuz, kulak_yuzu, kur, yumusat, kafa
from jf.hidroform import V
from jf.freze import word

ID = 'kaya'; o = F.load(ID); b, h = o.b, o.h; L = o.head; ax = o.axR; CX = o.chainX
HR0, HR1 = .0275, .0245; ST0, ST1 = b(0, .004), b(.362, -.1425); DIR = M.unit(ST1 - ST0); st = lambda s: ST0 + DIR * s; STR = .0162; SU = float(np.linalg.norm(ST1 - ST0))
dr = lambda y, z, x=0.0: ax + V(x, y, z)  # dingile göre nokta

# ---------------------------------------------------------------- ön üçgen (noktalar göbeğe göre [y, z])
KAFA, KAFAT = kafa(o, HR0, HR1, (.0255, .0238, .0232), .0125, .0110)
ALT = Hidro(bukum([h(.046, .004), b(.5180, .3330), b(.4520, .2795), b(.0060, .0165)], [.055, .085], 160), [(0, .046), (.12, .050), (.30, .056), (.85, .057), (1, .064)], [(0, .0270), (.14, .0300), (.35, .0300), (1, .0295)], eu=2.7, tap=-.05, kir=1.62, n=160)  # kafadan göbeğe
UST = Hidro([h(.0925, -.004), b(.5000, .1920), b(.4300, .0660), b(.3300, -.1130)], [(0, .0400), (.35, .0365), (1, .0320)], [(0, .0200), (.35, .0185), (1, .0170)], eu=2.9, kir=1.60, n=120)  # kafadan sele borusuna, sırtı düz
SELE = S.union(S.cyl(st(.010), st(SU), STR, round_=.0004), S.cyl(st(.0), st(.120), .0185, STR), k=.004)
GOBEK = S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0235, round_=.0014)
LASTIK = S.cyl(X(ax, -.0350), X(ax, .0350), o.Rr + .0060, round_=.020)


def cift(pts, *a, **k):
    """Sol kol ile aynası."""
    s = Hidro([b(y, z, x) for y, z, x in pts], *a, flat=False, **k); g = S.S(lambda p: s.fn(p * [-1, 1, 1]), s.lo * [0, 1, 1] - [s.hi[0], 0, 0], s.hi * [0, 1, 1] - [s.lo[0], 0, 0]); return s, g


SS = [(.294, -.120, .0120), (.291, -.140, .0225), (.279, -.166, .0400), (.262, -.194, .0475), (.226, -.243, .0510), (.175, -.300, .0545), (.115, -.362, .0605), (.058, -.415, .0690), (.036, -.434, .0715)]
CS = [(.004, -.020, .0330), (.005, -.055, .0405), (.0055, -.105, .0438), (.0055, -.180, .0490), (.0050, -.270, .0590), (.0040, -.345, .0680), (.0035, -.398, .0710)]
SSL, SSR = cift(SS, [(0, .0150), (.18, .0170), (1, .0150)], [(0, .0100), (.2, .0112), (.8, .0108), (1, .0100)], eu=2.6, kir=1.66, n=90)
CSL, CSR = cift(CS, [(0, .0170), (.20, .0125), (.42, .0140), (1, .0140)], [(0, .0150), (.25, .0130), (.6, .0108), (1, .0105)], eu=2.6, n=80)
XI, XD = .0742, .0815  # kulağın iç ve dış yüzü
_dr = lambda y, z, r: (ax[1] + y, ax[2] + z, r)
KULAK = yumusat(shapely.unary_union([K.hull(_dr(0, 0, .0165), _dr(.0300, .0010, .0112)), K.hull(_dr(.0300, .0010, .0112), _dr(.0430, .0110, .0095)), K.hull(_dr(0, .002, .0158), _dr(.0020, .0400, .0112)), K.hull(_dr(.036, .006, .006), _dr(.0030, .0400, .006)).intersection(K.hull(_dr(.014, .014, .012)))]), .010, .0010)
KAL = .52  # arka kaliper iki maşanın arasında


def _bosluk(e):
    """Sağda aynakol dişlisine, solda diske yer: maşanın yanından alınan sığ ezik."""
    return S.cyl(X(o.bb, -CX - .0035), X(o.bb, -CX + .0055), o.ringR + .0045, round_=.002) if e < 0 else S.box(b(0, 0) - [0, .5, 0], (.001, .001, .001))


def on_ucgen(f): f.add(kati(S.union(S.cut(ALT, S.cyl(h(-.05), h(L + .05), .0180)), S.cut(UST, S.cyl(h(-.05), h(L + .05), .0180)), SELE, GOBEK, k=.0030), .0019, half=True), 'paint'); f.add(kati(KAFAT, .0019, half=True), 'paint')


def arka(f):
    """Maşalar, sacdan kesilmiş kulaklar, iki köprü."""
    for e, s, c in ((1, SSL, CSL), (-1, SSR, CSR)):
        f.add(kati(S.cut(s, S.cyl(st(.2), st(.36), STR - .003)), .0017), 'paint'); f.add(kati(S.cut(c, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0190), LASTIK, _bosluk(e), k=.0015), .0017), 'paint')
        f.add(M.plate(KULAK.difference(F.disc2(ax, .0061)), *((XI, XD) if e > 0 else (-XD, -XI)), .0010), 'paint')
        f.add(M.ring(X(ax, e * XD), X(ax, e * (XD + .0006)), .0135, .0062, 32, .0002), 'alloy', 1)
    f.add(kati(S.cut(S.cyl(b(.2745, -.1740, -.040), b(.2745, -.1740, .040), .0072), LASTIK), .0012), 'paint'); kop = S.slab(yumusat(shapely.Polygon([b(y, z)[1:] for y, z in ((.012, -.018), (.0125, -.070), (-.0060, -.070), (-.0075, -.018))]), .003, .003), -.041, .041, .002)
    f.add(kati(S.cut(kop, LASTIK, S.cyl(X(o.bb, -.06), X(o.bb, .06), .0190), k=.003), .0016), 'paint')
    f.add(kati(F.post_mount(o, KAL, [X(dr(.0480, .034), .0700), X(dr(.0030, .068), .0690)]), .0013), 'paint'); kulak_yuzu(f, o, KAL)


def dikis(f):
    """Açıkta duran TIG dikişleri: telefonda da borunun dibinde ince bir ışık halkası."""
    for A, B, kw in ((ALT, KAFA, {}), (UST, KAFA, {}), (UST, SELE, {}), (ALT, GOBEK, {}), (S.cyl(st(.0), st(.120), .0185, STR), GOBEK, {}), (SSL, SELE, {'k': 1}), (CSL, GOBEK, {'k': 1})):
        w = kaynak(A, B, r=.0027, pitch=.0032, lift=.0002, dalga=.34)
        if w: f.add(w, 'weld', 1); kw.get('k') and f.add(M.mirror(w), 'weld', 1)


def uclar(f):
    """Aktarıcı kulağı ve boydan boya mil."""
    km = dr(-.027, .010); hang = yumusat(shapely.unary_union([F.disc2(ax, .0140), F.hull2([(ax, .0115), (dr(-.015, .0060), .0086)]), F.hull2([(dr(-.015, .0060), .0080), (km, .0084)])]), .006).difference(F.disc2(ax, .0061))
    f.add(M.plate(hang.difference(F.disc2(km, .0048)), -.0880, -(XD + .0004), .0008), 'ano'); f.add(M.lathe([(.0076, 0), (.0076, .0068), (.0070, .0074), (.0046, .0074), (.0046, .0030)], X(km, -.0826), (-1, 0, 0), 24), 'ano', 1)
    f.add(M.rod(X(ax, -.0888), X(ax, XD + .001), .0060, seg=20), 'steel'); f.add(M.lathe([(.0104, -.0004), (.0104, .0010), (.0096, .0017), (.0060, .0017)], X(ax, -.0880), (-1, 0, 0), 28), 'ano')
    f.add(M.lathe([(.0110, -.0010), (.0110, .0042), (.0098, .0056), (.0046, .0056), (.0040, .0010), (0, .0010)], X(ax, XD), (1, 0, 0), 30), 'ano')


BANT = Hidro([b(y, z, -x) for y, z, x in ((.0060, -.094, .0437), (.0055, -.180, .0490), (.0050, -.270, .0590), (.0040, -.345, .0680), (.0020, -.392, .0705))], [(0, .0150), (.1, .0172), (.6, .0190), (.9, .0205), (1, .0170)], [(0, .0140), (.08, .0152), (.45, .0150), (.75, .0168), (.93, .0172), (1, .0130)], eu=2.5, n=90, flat=False)


def bant(f):
    """Sağ alt maşaya elle sarılmış parlak bant: çapraz bindirmeler, yer yer kabaran kırışıklar."""
    A, B_ = BANT.C[0], BANT.C[-1]; u = M.unit(B_ - A); w = np.cross(V(1, 0, 0), u)
    def fn(p):
        q = p - A; s = q @ u; t = q @ w; a = np.arctan2(t - .0005, p[:, 0] + .056); k = np.mod(s / .0165 + .42 * np.sin(a) + .16 * np.sin(s * 71) + 40, 1)
        return BANT.fn(p) - .00125 * (1 - k) ** 1.5 - .00045 * np.sin(s * 520 + 3 * a) * np.sin(s * 47 + a) - .0003
    f.add(kati(S.cut(S.S(fn, BANT.lo - .002, BANT.hi + .002), _bosluk(-1), k=.001), .00125), 'spring')


# Arka frenin hortumu: ilk kelepçeden göbeğin altına, oradan sol maşanın içinden kalipere
TK = (.235, .500, .765); _t = np.linspace(.20, .90, 9); HAT = hat(ALT, [(t, 90) for t in _t], .0042)
_altta = [b(-.0290, .0100, .008), b(-.0290, -.014, .018), b(-.0175, -.060, .0355), b(-.0140, -.120, .0410), b(-.0130, -.200, .0480)]; HOR = S.curve(HAT + _altta, 70)


def donanim(f):
    """Kelepçe, göbek kapakları, kelepçeli hortum, çamurluk gözleri."""
    gobek_kapak(f, o, HALF, .0218); hortum(f, HOR, .0026)
    for t in TK: kilavuz(f, ALT, t, 90, r=.0026, yan=1)
    q = b(-.0140, -.120, .0410); f.add(M.rod(q - [0, 0, .003], q + [0, 0, .003], .0042, seg=14), 'ano', 1)
    for t, e in ((.40, 1), (.40, -1), (.93, 1), (.93, -1)): p = SSL.surf(t, 0) * [e, 1, 1]; f.add(M.rod(p - V(e * .002, 0, 0), p + V(e * .0012, 0, 0), .0050, seg=18, chamfer=.0005), 'paint', 1); f.add(M.bolt(p + V(e * .0010, 0, 0), (e, 0, 0), .0036, h=.0016, kind='dome', seg=14), 'steel', 2)


SECTIONS = {'govde': on_ucgen, 'arka': arka, 'dikis': dikis, 'uclar': uclar, 'donanim': donanim}; BORULAR = [ALT, UST, SELE, KAFA, GOBEK, SSL, SSR, CSL, CSR]


def _yaz(s, boy, en=None, tip='koseli'):
    """Harfleri çokgen olarak verir, ortası sıfırda."""
    g = word(tip, s, boy); x0, y0, x1, y1 = g.bounds; g = affinity.translate(g, -(x0 + x1) / 2, -(y0 + y1) / 2); return affinity.scale(g, en / (x1 - x0), 1, origin=(0, 0)) if en else g


def cikartma(f):
    """Kafa borusunun önündeki eski çıkartmalar: üstte beyaz ve mavi sprey yazısı, ortada kırmızı kelime, altta mavi beyaz dikey şerit (bizim çizimlerimiz)."""
    r = lambda d: np.interp(d, [.0125, L * .5, L - .011], [.0253, .0239, .0232]); kat = lambda g, d, mat, z=.00045, kp=1: f.add(kati(kabartma(o, g, float(r(d)), -.0010, z, d, .0001), .00055), mat, kp)
    leke = shapely.unary_union([shapely.Point(x, y).buffer(q) for x, y, q in ((-.0068, .006, .0042), (.0010, .0085, .0050), (.0072, .005, .0040), (-.0030, -.002, .0046), (.0052, -.0035, .0042), (-.0082, -.0065, .0026), (.0006, -.0078, .0030))])
    oy = shapely.unary_union([shapely.Point(x, y).buffer(q) for x, y, q in ((-.0050, .0050, .0016), (.0030, .0062, .0020), (.0008, -.0012, .0018), (.0060, -.0010, .0014), (-.0040, -.0040, .0012))]); d = L - .0270
    kat(leke.difference(oy), d, 'label'); kat(shapely.unary_union([oy.buffer(-.0004), affinity.translate(leke.buffer(-.0025), .0014, -.0010).difference(leke.buffer(-.0032))]), d, 'shockC', .0006)
    kat(shapely.box(-.0110, -.0044, .0110, .0044), L - .0455, 'spring'); kat(_yaz('CORE', .0052, .0180), L - .0455, 'label', .0007, 2)
    kat(shapely.box(-.0100, -.0022, .0040, .0022), L - .0535, 'label'); kat(shapely.box(-.0098, -.0165, -.0012, .0165), .0420, 'shockC'); kat(shapely.box(-.0004, -.0165, .0058, .0165), .0420, 'label')
    kat(affinity.translate(affinity.rotate(_yaz('STREET', .0044, .0290), -90, origin=(0, 0)), .0027, 0), .0420, 'dark', .0007, 2)


def frame():
    f = M.Part('frame'); f.merge(kur(SECTIONS, BORULAR, 1.0)); bant(f); cikartma(f)
    f.add(M.lathe([(.0165, L + .0006), (HR1, L + .0006), (HR1 - .0008, L + .004), (HR1 - .0055, L + .0078), (.0165, L + .0078)], o.h(0), o.up, 56), 'ano')
    f.add(M.lathe([(.0200, -.0078), (HR0 - .0018, -.0078), (HR0 - .0004, -.0068), (HR0 + .0014, .0002), (HR0 + .0022, .0010), (HR0 + .0022, .0100), (HR0 + .0014, .0108), (.0240, .0112)], o.h(0), o.up, 56), 'shockC')  # mavi eloksal alt yatak
    K.clamp(f, st(SU - .0125), st(SU + .0010), STR, .0042, 'anoC', side=-1); return f


# ---------------------------------------------------------------- sahibinin ekledikleri: gidonla dönen far, gidonun yazısı, selenin çizgisi
STEM = o.geo['stem']; GY = .022  # gidon merkezi, boğazın çerçevesinde (0, GY, STEM)


def far():
    """Altı gözlü LED far: boğazın önünde gidona kelepçeli, yatay; çerçevesi boğazın çerçevesidir (y=0 yatak kapağının üstü)."""
    f = M.Part('far'); c = V(-.004, GY + .0050, STEM + .0420); W, Hh, D = .0560, .0128, .0165
    kesit = shapely.Polygon([(-Hh, -D), (Hh * .55, -D), (Hh, -D * .55), (Hh, D * .60), (Hh * .72, D), (-Hh * .80, D), (-Hh, D * .75)]).buffer(-.0014).buffer(.0014)  # (y, z)
    g = S.slab(affinity.translate(kesit, c[1], c[2]), c[0] - W, c[0] + W, .0012); cam = S.box(c + V(0, -.0010, D), (W - .0050, .0078, .0024), None, .0012)
    f.add(kati(S.cut(g, cam, *[S.box(c + V(0, Hh, z), (W - .008, .0007, .0010), None, .0002) for z in (-.006, -.001, .004)], k=.0004), .0010), 'ano')
    f.add(M.plate(shapely.box(-W + .0052, -.0076, W - .0052, .0076), 0, .0006, bevel=.0002, R=np.stack([V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)], 1), o=c + V(0, -.0010, D - .0024)), 'alloy')
    for i in range(6):  # gözler: ortasında parlak çip, çevresinde yansıtıcı
        q = c + V((i - 2.5) * .0166, -.0010, D - .0018); f.add(M.lathe([(.0072, .0010), (.0046, -.0002), (.0026, -.0002)], q, (0, 0, 1), 20), 'steel', 1); f.add(M.lathe([(.0028, -.0002), (.0028, .0004), (0, .0004)], q, (0, 0, 1), 12), 'label', 1)
    for i in range(1, 6): f.add(M.plate(shapely.box(-.0007, -.0070, .0007, .0070), 0, .0010, bevel=.0002, R=np.stack([V(0, 0, 1), V(1, 0, 0), V(0, 1, 0)], 1), o=c + V((i - 3) * .0166, -.0010, D - .0020)), 'dark', 1)
    for e in (1, -1): f.add(M.plate(kesit.buffer(.0009), 0, .0036, bevel=.0008, R=np.diag([e, 1, 1]), o=c + V(e * (W - .0004), 0, 0)), 'plastic')
    f.add(M.plate(_yaz('LUMEN', .0032, .0150), 0, .0003, bevel=.00005, R=np.stack([V(0, 1, 0), V(1, 0, 0), V(0, 0, -1)], 1), o=c + V(-.018, Hh, .0065)), 'label', 1)
    k = V(-.030, GY, STEM); f.add(kati(S.union(S.tube_ring(k - V(.0060, 0, 0), k + V(.0060, 0, 0), .0205, .0166, .0008), S.box(k + V(0, .001, .0225), (.0060, .0085, .0060), None, .0012), k=.002), .0011), 'plastic')
    f.add(kati(S.box(c + V(.028, -Hh - .0065, -.001), (.0105, .0075, .0085), None, .0022), .0012), 'plastic')  # altındaki düğme ve şarj kapağı
    f.add(M.sweep(S.curve([c + V(.040, -.004, -D), c + V(.046, -.010, -.034), V(.030, -.014, .020), V(.026, -.020, -.004), V(.0, -.022, -.0275), V(-.026, -.020, -.006), V(-.026, -.016, .018)], 40), .0019, 8, caps=True), 'hose', 1); return f


def _gidon():
    """bike-build.js barCurve ile aynı eğri; sağ yarı, çatal yerelinde. y: gidonun merkezi."""
    s = lambda a, c, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (c - a), 0, 1)); r, w = o.geo['rise'], o.geo['bars'] / 2; x1 = .132 + max(0, r - .03) * .25; y = o.a2c + L + .0078 + .006 + GY
    x = np.linspace(.03, .20, 60); return np.stack([-x, y + r * s(.034, x1, x) + np.tan(.087) * np.maximum(0, x - x1 * .75), STEM - np.tan(.14) * np.maximum(0, x - .09)], 1), .0111 + .0064 * (1 - s(.034, .125, x))


def gidon_yazi():
    """Gidonun sağ kolundaki dik kalın harfler: boruya sarılan baskı, çatalın yerel çerçevesinde."""
    f = M.Part('gidonYazi'); C, r = _gidon(); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; T = M.unit(np.gradient(C, s, axis=0))
    v, n, t = M.plate(_yaz('DAYTON', .0200, .0560, 'yatik'), 0, .0004, bevel=.00005, res=.0012)  # harfler uçtan boğaza doğru okunur
    u, a, k = .062 - v[:, 1], v[:, 2], v[:, 0]; at = lambda A: np.stack([np.interp(u, s, A[:, i]) for i in range(3)], 1); c, d, R_ = at(C), M.unit(at(T)), np.interp(u, s, r); on = M.unit(np.cross(np.tile(V(0, 1, 0), (len(d), 1)), d)); on *= np.sign(on[:, 2:3]); up = M.unit(np.cross(d, on)); up *= np.sign(up[:, 1:2]); w = a / R_ + .35
    N = on * np.cos(w)[:, None] + up * np.sin(w)[:, None]; P = c + N * (R_ + k + .0001)[:, None]; e = np.einsum('ij,ij->i', np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]), N[t[:, 0]]).sum(); f.add((P, N, t if e > 0 else t[:, ::-1]), 'dark', 0); return f


def sele_cizgi():
    """Selenin iki yanında önden arkaya dalgalanan turkuaz çizgi: hazır selenin yüzüne yukarıdan ve yandan indirilir."""
    from parts import cockpit as C; import trimesh  # noqa: E401
    p = C.PARTS['saddle_trail'](); v, n, t, m, kp = p.arrays(); ok = np.isin(kp[t].max(1), (0, 1, 2)) & np.isin(m[t].min(1), [M.MID['saddle']]); mesh = trimesh.Trimesh(v, t[ok], process=False); f = M.Part('seleCizgi')
    def serit(pts, w):
        q = S.curve([V(*a) for a in pts], 44); P, N = [], []
        for c in q:
            d = M.unit(V(-np.sign(c[0]) * .55, -1, 0)); hit = mesh.ray.intersects_location([c - d * .08], [d], multiple_hits=True); L_ = hit[0]
            if len(L_): i = np.linalg.norm(L_ - (c - d * .08), axis=1).argmin(); P.append(L_[i]); N.append(M.unit(mesh.face_normals[hit[2][i]]))
        P, N = np.array(P), np.array(N); N *= np.sign(N[:, 1:2] + 1e-9); T = M.unit(np.gradient(P, axis=0)); Y = M.unit(np.cross(T, N)); k = np.interp(np.arange(len(P)), [0, 5, len(P) - 8, len(P) - 1], [.35, 1, 1, .3])[:, None] * w / 2
        A = np.concatenate([P + Y * k + N * .0002, P + N * .0008, P - Y * k + N * .0002]); NN = np.tile(N, (3, 1)); n_ = len(P); tr = []
        for r in (0, 1):
            for i in range(n_ - 1): a, c_ = r * n_ + i, (r + 1) * n_ + i; tr += [(a, c_, a + 1), (a + 1, c_, c_ + 1)]
        tr = np.array(tr); e = np.einsum('ij,ij->i', np.cross(A[tr[:, 1]] - A[tr[:, 0]], A[tr[:, 2]] - A[tr[:, 0]]), NN[tr[:, 0]]).sum(); f.add((A, NN, tr if e > 0 else tr[:, ::-1]), 'stem')
    for e in (1, -1):
        serit([(e * .038, 0, -.118), (e * .046, 0, -.092), (e * .047, 0, -.055), (e * .032, 0, -.018), (e * .020, 0, .025), (e * .0165, 0, .075), (e * .0185, 0, .112), (e * .0150, 0, .132)], .0034); serit([(e * .050, 0, -.082), (e * .056, 0, -.052), (e * .046, 0, -.018), (e * .030, 0, .012), (e * .024, 0, .040)], .0026)
    return f


PARTS = {'frame': frame, 'far': far, 'gidonYazi': gidon_yazi, 'seleCizgi': sele_cizgi}; BAKE = {'scale': 0.8}
META = {'ports': {'rear': [F.vec(HOR[0]), F.vec(M.unit(HOR[0] - HOR[1]) + V(.25, 0, .35))]}, 'exit': {'rear': cikis(HOR)}, 'caliper': KAL, 'caliperBone': 'frame', 'hanger': F.vec(X(dr(-.027, .010), -.0901)), 'post': {'r': .0136, 'top': F.vec(st(SU)), 'dir': F.vec(DIR)}}
LOOK = {'paint': ('#1d1e20', .5, 0, .1), 'weld': ('#222326', .5, .3, .1), 'spring': ('#dc1f3a', .35, 0, .5), 'anoC': ('#e2261c', .32, .85, 0), 'shockC': ('#1467c8', .3, .9, 0)}
VIEWS = lambda: F.side_views(o)
