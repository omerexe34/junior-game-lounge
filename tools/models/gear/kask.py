"""Tam kasklar: rampa (köşeli downhill kaskı), d4, anayol, acik. Hepsi 'head' kemiğine bağlı, bağlama uzayında (docs/MODELLER.md "Kask"); yontma aracı jf/heykel.py, ortak işler gear/kabuk.py.
Her kalıp tarif(lv) işlevidir: kabuk ve siperlik ayrı katı; ayrıntı düzeyle azalır (1 yakın, 2 orta, 3 uzak). Çizgiler yan görünüşte yazılır; F noktaları bir ürün fotoğrafının pikselidir (1 px = 1,05 mm)."""
import numpy as np
from gear import kabuk as K, kaskeski as E, yuz
from gear.gozluk import KH, KULAK
from jf import heykel as Y
from jf.soft import SPart

PETEK = (.76, .01, .23, .115)  # resim karesinde petek (10 x 5 cm)
YAZI = ((.01, .335, .48, .15), (.01, .175, .48, .15), (.01, .015, .48, .15))  # yazı kareleri
SIPER = (.51, .51, .48, .48); SU, SZ = .125, (.03, .275)  # siperliğin karesi: üstten görünüş, enine ±SU, boyuna SZ
O = .00105
def F(*q): return [((a - 150.8) * O, 1.6925 - (b - 174) * O) for a, b in q]
def Fz(px): return (px - 150.8) * O
def Fy(py): return 1.6925 - (py - 174) * O
def hat(pts):
    """Yan görünüşte çizilen çizgi: z -> y (dışında sabit)."""
    from scipy.interpolate import PchipInterpolator
    q = np.array(F(*pts)); q = q[np.argsort(q[:, 0])]; g = PchipInterpolator(q[:, 0], q[:, 1]); return lambda z: g(np.clip(z, q[0, 0], q[-1, 0]))
def kirik(pts): q = np.array(pts, float); return lambda a: np.interp(a, q[:, 0], q[:, 1])
def dogru(a, b):
    """a -> b doğrusunun sağına uzaklık (m; fotoğraf noktaları)."""
    (az, ay), (bz, by) = F(a, b); d = np.array([bz - az, by - ay]); d /= np.hypot(*d); return lambda p: (p[:, 2] - az) * d[1] - (p[:, 1] - ay) * d[0]
def pul(c, r): (z, y), = F(c); return lambda p: np.hypot(p[:, 2] - z, p[:, 1] - y) - r
def sirt(d, off): return -(d + off)  # yüzeyin off altındaki katman: cikar(d, max(bölge, sirt(d, off))) bölgeyi off kadar oyar
BOYA, METRE = lambda v, s: K.uv_disk(K.flat2(v)), lambda v, s: K.MD(v)
UST = lambda v, s: K.ustten_uv(SIPER, v, SU, SZ)
def etiketler(yazi=(), **ek): return {**{k: (k, BOYA) for k in ('shell', 'shellB', 'shellC', 'shellD', 'shellE', 'shellF', 'amblem', 'amblemB')}, **{k: (k, None) for k in ('rubber', 'dark', 'liner', 'vida', 'pad', 'plastic')}, 'mesh': ('mesh', METRE), **{f'yazi{i}': (d['mat'], lambda v, s, d=d: K.yazi_uv(d, v, s)) for i, d in enumerate(yazi)}, **ek}


# ---------------------------------------------------------------- ROX RAMPART
C0, C2 = F((194, 214))[0], F((60, 203))[0]
AMBLEM_R = [[(15, 23), (-3, 12), (-14, -6), (-2, -4)], [(15, 23), (-2, -4), (3, -22), (13, -4)], [(-14, -6), (-11, -15), (3, -22), (-2, -4)]]  # kaya kıymığı: üç yüz (mm; ileri, yukarı)
def amblem(c, olcek=1.0, aci=0, bos=.8):
    """Kaya kıymığı: yan görünüşte bölge. Yüzlerin arası bos (mm) kadar açılır; None: tek parça dış çizgi (uzak düzey)."""
    import shapely
    t = np.radians(aci); D = np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]]) * olcek * 1e-3; P = [shapely.Polygon(q) for q in AMBLEM_R]; P = [shapely.unary_union(P)] if bos is None else [q.buffer(-bos, join_style='mitre') for q in P]
    G = [Y.cokgen('yan', np.array(q.exterior.coords)[:-1] @ D + c, ham=True) for q in P]; return lambda p: np.minimum.reduce([g(p) for g in G])
def yazili(yazi, lv):
    """Kalıbın yazı kareleri: bu düzeyde görünenler için (kesme çizgileri, boya kuralları)."""
    L = [(i, d) for i, d in enumerate(yazi) if lv <= d.get('lv', 2)]; return [lambda p, d=d: K.yazi_icinde(d, p) for _, d in L], [(f'yazi{i}', lambda p, n, d=d: (K.yazi_icinde(d, p) < 0) & d.get('kosul', lambda p: True)(p)) for i, d in L]
_r = {}
RAMPA_YAZI = (dict(c=F((234.5, 283.5))[0], aci=-17, en=.0215, boy=.0067, kare=YAZI[2], mat='label', ne='model', lv=1), dict(yon='arka', c=(0, 1.6985), en=.0440, boy=.01375, kare=YAZI[1], mat='shell', ne='marka'))
def rampa_govde():
    if _r: return _r['f']
    P = F((186, 87), (150, 89.5), (120, 98), (98, 110), (82, 124), (72, 139), (62, 165), (45, 205), (50, 225), (55, 243), (60, 262), (72, 295), (100, 335), (150, 365), (200, 378), (250, 370), (285, 335), (298, 290), (302, 240), (300, 200), (294, 165), (282, 135), (262, 110), (230, 93))
    a, b = Y.govde(P, C0, .1180, 2.35, keskin=(7,)), Y.govde(P[:6] + F((60, 168), (48, 205), (50, 228)) + P[9:], C0, .1180, 2.35)  # ensedeki kırık yana doğru sönüyor
    c = Y.govde(F((361, 261), (383, 283), (363, 313), (372, 352), (362, 374), (300, 440), (200, 470), (60, 420), (-20, 300), (-40, 203), (0, 120), (60, 100), (200, 110), (300, 150), (345, 215)), C2, .1205, 2.3, keskin=(0, 1, 2, 3))
    def f(p): k = Y.yumrampa(p[:, 2], Fz(50), Fz(105)); return Y.yumusak(a(p) * (1 - k) + b(p) * k, np.maximum(c(p), Fz(175) - p[:, 2]), .010)
    _r.update(f=f, cene=c); return f
def rampa(lv):
    kutle = rampa_govde(); cene = _r['cene']; h = (.00125, .0020, .0032)[lv - 1]; pah = lambda v: v if v >= 1.2 * h else 0.; yakin = np.bool_(lv == 1); B = lambda q, r=.001, r2=None: Y.cokgen('yan', F(*q), r if yakin else 0, r2 if yakin else None)  # orta ve uzakta yarıklar oyuk değil düz koyu yüzdür
    dam_y = hat([(88, 104.5), (100, 99), (112, 95), (130, 90.5), (150, 86.5), (170, 84), (186, 83), (213, 83), (225, 85.5), (240, 90), (255, 96), (264, 101), (300, 125)]); ken_y = hat([(88, 105.5), (110, 104), (140, 100), (160, 98), (180, 96.5), (210, 97), (224, 99.5), (264, 115), (300, 140)]); ken_x = kirik([(Fz(88), .048), (Fz(112), .056), (Fz(150), .064), (Fz(186), .066), (Fz(224), .060), (Fz(264), .050)])
    alt = B([(-100, 268), (56, 268), (67, 282), (80, 297), (95, 306), (108, 311), (140, 319), (166, 324), (200, 330.5), (240, 339), (280, 349), (330, 361), (358, 367.5), (420, 382), (420, 700), (-100, 700)], 0); kanat = B([(40, 117), (88, 117), (95, 122), (112, 130), (126, 140), (150, 190), (40, 190)], 0)
    port_d = B([(241, 206), (243.5, 197), (250, 190.5), (262, 185.5), (296, 173.5), (326, 160.5), (332, 150), (460, 140), (460, 262), (361, 262), (340, 277), (327, 284), (318, 284), (300, 277), (253, 259), (246, 250), (243.5, 240), (242, 220)], .001, .002)
    port_i = B([(242.5, 206), (245, 197.5), (251.5, 192), (263, 187), (297, 175), (327, 162), (333, 150), (460, 140), (460, 259), (354, 259.5), (335, 266.5), (313, 273), (290, 265), (254, 250), (248, 243), (245, 235), (243.5, 218)], .001, .002)
    ic0 = Y.govde([(.045, 1.757), (-.04, 1.735), (-.078, 1.66), (-.066, 1.58), (-.05, 1.45), (.05, 1.40), (.13, 1.45), (.150, 1.56), (.156, 1.66), (.13, 1.725)], (.045, 1.640), .0965, 2.3); bosluk = lambda p: np.minimum(ic0(p), np.maximum(cene(p) + .021, .10 - p[:, 2]))
    ust_yarik, alt_yarik = B([(65, 182), (79, 185), (95, 172), (119, 145), (110, 143), (92, 155), (75, 169)], .0006), B([(64, 228), (71, 230), (90, 250), (107, 270), (95, 268), (88, 263), (72, 247), (67, 238)], .0006)
    ust_kepce, alt_kepce = B([(40, 184), (79, 186.5), (95, 173.5), (121, 145), (122, 139), (100, 138), (80, 145), (60, 160), (40, 170)]), B([(40, 226), (71, 228.5), (91, 249), (110, 270), (113, 277), (90, 275), (66, 250), (40, 240)]); l_ust, l_alt = dogru((119, 146), (65, 183)), dogru((64, 228), (107, 270))
    ense = B([(40, 256), (59, 259), (70, 272), (80, 284), (89, 297), (97, 300), (105, 303), (108.5, 312), (95, 320), (40, 300)], .0008); canak, file_ = B([(187, 273), (203, 266), (222, 269), (262, 284), (299, 299), (262, 318), (240, 324), (215, 318), (198, 300)], .004), B([(195, 275), (203, 271.5), (220, 275), (240, 283), (265, 290), (282, 298), (255, 312), (245, 314), (225, 311), (213, 303)], .002)
    kose_c, kose = B([(262, 330), (300, 311), (314, 304), (331, 307), (353, 346), (345, 351), (300, 341)], .002), B([(288, 325), (300, 316.5), (314, 309), (327, 312), (340, 328), (338, 335), (329, 336.5), (310, 331)], .0015); burun = B([(338, 293), (352, 282), (358, 275), (369, 278), (366, 285), (350, 300)]); nokta = pul((207, 247), .0060)
    agiz, agiz_c = Y.cokgen('on', [(-.02, 1.5735), (.0195, 1.5735), (.0285, 1.5660), (.0250, 1.5480), (.0165, 1.5400), (-.02, 1.5400)], .002), Y.cokgen('on', [(-.02, 1.5770), (.0220, 1.5770), (.0335, 1.5675), (.0290, 1.5455), (.0185, 1.5355), (-.02, 1.5355)], .002); egzoz = Y.cokgen('on', [(.0065, 1.7530), (.0390, 1.7512), (.0445, 1.7415), (.0370, 1.7325), (.0100, 1.7325)], .002)
    ayrim = B([(183, 60), (180, 97), (177, 120), (174, 145), (172.5, 180), (171.5, 205), (170.5, 220), (169, 250), (168, 275), (167, 300), (166, 340), (-200, 340), (-200, 60)], 0)  # iki rengin dik sınırı (içerisi arka yarı)
    kas = Y.govde(F((200, 60), (140, 50), (60, 60), (-20, 203), (60, 300), (200, 300), (290, 240), (318, 185), (326, 160.5), (329, 149.5), (313, 126), (285, 104), (250, 84)), C2, .1200, 2.25, keskin=(8, 9, 10)); serit, kas_ag = B([(218, 177.5), (246, 170), (270, 161.5), (300, 153.5), (313, 151), (345, 148.5), (345, 155), (326, 161), (296, 174), (262, 186), (250, 191), (243, 198), (236, 200)], .0006), B([(240, 172), (250, 120), (300, 100), (345, 100), (345, 149.5), (329, 149.5), (313, 151), (300, 153.5), (270, 161.5)])
    sirt_ = lambda x: Y.yumrampa(x, .018, .034)  # kepçeler ensenin orta omurgasında söner
    def kabuk(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]; d = kutle(p); xe = ken_x(z); dy, ky = dam_y(z), ken_y(z); dam = (y - dy - (ky - dy) * np.clip(x / xe, 0, 1.6)) * .97  # tepe düzlüğü ve arkaya taşan kanat
        kn = Y.kes(np.maximum(dam, Fz(91) - .0036 * (x / .047) ** 2 - z), x - xe - np.clip(ky - y, 0, .05) * .55, pah=pah(.0018)); kn = np.maximum(np.maximum(kn, -kanat(p)), z - Fz(262)); d = np.maximum(Y.yumusak(d, kn, .006), dam)
        om = np.maximum(np.maximum(dam - .0034, x - .0235), np.maximum(Fz(186) - z, z - Fz(270))); d = np.minimum(d, np.maximum(om, d - .02)); t = d
        if yakin:
            s = sirt_(x); d = Y.cikar(d, np.maximum(ust_kepce(p), sirt(t, .0066 * s * np.clip(1 - l_ust(p) / (21 * O), 0, 1))), pah=pah(.0016)); d = Y.cikar(d, np.maximum(alt_kepce(p), sirt(t, .0054 * s * np.clip(1 - l_alt(p) / (13 * O), 0, 1))), pah=pah(.0016)); d = Y.cikar(d, np.maximum(ust_yarik(p), sirt(t, .016))); d = Y.cikar(d, np.maximum(alt_yarik(p), sirt(t, .014))); d = np.where(z < -.02, Y.cikar(d, np.maximum(egzoz(p), sirt(t, .020)), pah=pah(.0016)), d)
        k = kas(p); d = np.minimum(d, np.maximum(np.maximum(k + .0045, kas_ag(p) - .002), .060 - z)); d = np.minimum(d, np.maximum(Y.kes(np.maximum(k, sirt(k, .007)), serit(p), pah=pah(.0016)), Fz(214) - z)); t = d
        if yakin: d = Y.cikar(d, Y.kes(canak(p), sirt(t, .0042), pah=.0045), pah=pah(.0016)); d = Y.cikar(d, Y.kes(kose_c(p), sirt(t, .0036), pah=pah(.002)), pah=pah(.0016)); d = Y.cikar(d, np.maximum(file_(p), sirt(t, .0085)))
        if lv < 3: d = Y.cikar(d, np.maximum(kose(p), .09 - z), pah=pah(.0016)); d = Y.cikar(d, np.maximum(burun(p), .12 - z), pah=pah(.0016))
        if yakin:
            d = np.where(z > .15, Y.cikar(Y.cikar(d, np.maximum(agiz_c(p), sirt(t, .0030)), pah=pah(.0016)), np.maximum(agiz(p), sirt(t, .0140))), d)
            d = Y.cikar(d, np.maximum(nokta(p), sirt(t, .006)), pah=pah(.0016))
        d = np.minimum(d, Y.kes(np.maximum(t - .0016, ense(p)), x - .092, r=.0016)); d = Y.cikar(d, alt(p), pah=pah(.0018)); on = z > .05
        d = np.where(on, Y.cikar(d, np.maximum(port_d(p), sirt(kutle(p), .0018)), pah=pah(.0016)), d) if yakin else d; d = np.where(on, Y.cikar(d, port_i(p) if lv < 3 else port_d(p), pah=pah(.0016)), d); return Y.cikar(d, bosluk(p), pah=pah(.0018))
    am = amblem(F((130, 258.5))[0], bos=.8 if lv < 3 else None); bant = lambda p: np.abs(ayrim(p) + 11 * O) - 4.2 * O; ykes, yrenk = yazili(RAMPA_YAZI, lv); etk = etiketler(RAMPA_YAZI)
    renk = [('shellB', lambda p, n: ayrim(p) > 0), ('shellD', lambda p, n: (bant(p) < 0) & (lv < 3)), ('shellF', lambda p, n: (np.abs(p[:, 0]) < .0240) & (p[:, 2] > Fz(185)) & (p[:, 1] > dam_y(p[:, 2]) - .0075) & (p[:, 2] < Fz(268)) & (ayrim(p) > 0)),
            ('shellC', lambda p, n: (np.minimum(canak(p), kose_c(p)) < .0002) & (p[:, 2] > .03)), ('dark', lambda p, n: (np.minimum(ust_yarik(p), alt_yarik(p)) < .0004) & (~yakin | (kutle(p) < -.0042))), ('dark', lambda p, n: (egzoz(p) < .0004) & (p[:, 2] < 0) & (~yakin | (kutle(p) < -.0035))),
            ('mesh', lambda p, n: (kas_ag(p) < .0025) & (p[:, 2] > .07) & (np.abs(kas(p) + .0045) < .0012) & (kutle(p) > -.001)), ('mesh', lambda p, n: (file_(p) < .0004) & (kutle(p) < (-.0055 if yakin else .0010))), ('mesh', lambda p, n: (agiz(p) < .0003) & (p[:, 2] > .15) & (~yakin | (kutle(p) < -.0045))),
            ('rubber', lambda p, n: (ense(p) < .0004) & (p[:, 2] < .02)), ('rubber', lambda p, n: (port_d(p) < .0006) & (p[:, 2] > .05) & ((kutle(p) < 0) & (cene(p) < -.0008) | ~yakin)), ('dark', lambda p, n: (nokta(p) < .0004) & (kutle(p) < -.003)), ('rubber', lambda p, n: alt(p) < .0021), ('liner', lambda p, n: bosluk(p) < .0018)]
    renk.insert(3, ('amblem', lambda p, n: am(p) < 0))
    renk += yrenk
    if lv == 3: renk.append(('dark', lambda p, n: (kose(p) < 0) & (p[:, 2] > .09) | (burun(p) < 0) & (p[:, 2] > .15)))
    kes = [ayrim, lambda p: bosluk(p) - .0018, lambda p: alt(p) - .0021, port_d, ense, am, *ykes] + ([bant] if lv < 3 else []) + ([egzoz, ust_yarik, alt_yarik, file_, agiz, canak, kose_c] + ([kose, burun] if lv == 3 else []) if not yakin else [])
    return [dict(f=kabuk, kutu=((0, 1.48, -.125), (.135, 1.80, .255)), h=h, hedef=(4200, 1600, 520)[lv - 1], renk=renk, kes=kes, etiket=etk, ozel=lambda p: 1 + 9 * (nokta(p) < .002) if yakin else 1 + 4 * (am(p) < .003) + 3 * (np.abs(port_i(p)) < .004)), rampa_siper(lv, kutle)]


def rampa_siper(lv, kutle):
    """Uzun siperlik: iki yandan milden gelen kollar, ortada arkası açık yükseltilmiş plaka, iki yanında yarık."""
    h = (.00115, .0018, .0018)[lv - 1]; uzak = lv == 3; B = lambda q, r=.0008: Y.cokgen('yan', F(*q), 0 if uzak else r)
    yp = kirik([(170, 86), (246, 85.5), (300, 84), (340, 82), (372, 81), (410, 81)]); y2 = kirik([(170, 100), (270, 100), (310, 97), (335, 91.5), (360, 86.5), (385, 83), (410, 82.5)]); y1 = kirik([(170, 118), (207, 117), (240, 115), (285, 111), (330, 108.5), (355, 106), (370, 101.5), (385, 94), (402, 87), (410, 86)]); yb = kirik([(170, 182), (229, 179), (250, 161), (262, 154), (275, 147), (283, 141), (296, 135), (313, 131), (340, 124), (360, 118), (369, 114), (380, 108), (390, 101), (402, 93), (410, 92)])
    x1 = kirik([(230, 88), (250, 87), (285, 82.5), (330, 74), (360, 63), (380, 53), (402, 41), (410, 38)]); xb = kirik([(230, 117), (250, 112.5), (262, 109.5), (285, 101), (313, 91), (340, 80.5), (369, 66), (385, 56), (402, 43.5), (410, 40)]); x2 = kirik([(224, 68), (250, 68), (285, 64.5), (330, 58), (360, 50), (385, 41), (402, 33), (410, 31)]); x0 = kirik([(224, 34), (300, 34), (340, 32), (402, 25), (410, 24)]); ist = []
    for a in (172, 186, 200, 212, 224, 236, 250, 264, 285, 306, 330, 350, 368, 385, 402, 410):
        ym = [y1(a) + (yb(a) - y1(a)) * k for k in (.33, .66)]; q = [(0, yp(a)), (x0(a), yp(a) + 1.2), (x2(a), y2(a)), (x1(a), y1(a)), (x1(a) + (xb(a) - x1(a)) * .40, ym[0]), (x1(a) + (xb(a) - x1(a)) * .73, ym[1]), (xb(a), yb(a))]; q = [(u / 1e3, Fy(v)) for u, v in q]; w = Y.yumrampa(262 - a, 0, 40)
        if w > 0: q[2:] = [(u * (1 - w) + float(Y.en(kutle, [Fz(a)], [v], .0040)[0]) * w, v) for u, v in q[2:]]  # kollar kabuğun üstüne oturur
        ist.append((Fz(a), q))
    ana = Y.yaprak(ist, .0036 if lv == 1 else .0042); kanat = Y.yaprak([(Fz(a), [(x0(a) / 1e3 - .0004, Fy(yp(a) + 1.4)), (x0(a) / 1e3 + .0012, Fy(yp(a) + 1.2 + b))]) for a, b in ((240, 1), (250, 4), (270, 11), (290, 11), (310, 10), (332, 3), (345, 1))], .0032)
    dis = B([(224, 98), (243, 97.5), (243, 70), (430, 60), (430, 75), (402, 88.5), (390, 97.5), (380, 104), (369, 110), (340, 120), (313, 127), (296, 131), (283, 137), (275, 143), (250, 157), (229, 172), (215, 176.5), (200, 174.5), (190, 171), (180.5, 160), (177, 155.5), (180, 150), (193, 134), (207, 117)]); pen = B([(213, 129), (263, 126), (272, 129), (231, 154.5), (204, 149)], .0015); mil = lambda p, r, c=F((211, 160))[0]: np.hypot(p[:, 2] - c[0], p[:, 1] - c[1]) - r
    yar = Y.cokgen('ust', [(x0(228) / 1e3 + .0025, Fz(200)), (x2(228) / 1e3 - .004, Fz(200)), (x2(270) / 1e3 - .004, Fz(270)), (x2(312) / 1e3 - .004, Fz(312)), (x2(325) / 1e3 - .007, Fz(325)), (x0(330) / 1e3 + .007, Fz(334)), (x0(322) / 1e3 + .0025, Fz(326))], .002); arka = Y.cokgen('ust', [(-.05, Fz(246.5)), (.018, Fz(246.5)), (.040, Fz(262)), (.040, Fz(200)), (-.05, Fz(200))]); uc = Y.cokgen('ust', [(-.2, -.2), (.2, -.2), (.2, Fz(360)), (.0600, Fz(372)), (.0420, Fz(396)), (.0300, Fz(402)), (.012, Fz(403.2)), (-.2, Fz(403.2))], .002)
    def f(p):
        y, z = p[:, 1], p[:, 2]; d = np.minimum(ana(p), np.maximum(kanat(p), np.maximum(Fz(248) - z, z - Fz(338)))) if lv < 3 else ana(p); d = Y.kes(d, dis(p)); d = np.maximum(np.maximum(d, -np.where(y > Fy(97), arka(p), 1)), uc(p)); d = np.maximum(d, -np.where(y > Fy(108), yar(p), 1))
        if uzak: return d
        d = Y.cikar(d, pen(p)); g = kutle(p) - .0040
        if lv == 1: d = Y.cikar(d, np.maximum(mil(p, .0092), sirt(g, .0004)))
        return np.minimum(d, np.maximum(mil(p, .0068), np.abs(g + .0002) - .0018))
    plaka = lambda p: np.maximum(np.abs(p[:, 0]) - x0((p[:, 2]) / O + 150.8) / 1e3 - .0022, Fy(100) - p[:, 1]); E = {k: (k, UST) for k in ('shellE', 'shellF')}; E['vida'] = ('vida', None); E['plastic'] = ('plastic', None)
    return dict(f=f, kutu=((0, 1.66, .02), (.13, 1.80, .275)), h=h, hedef=(1500, 560, 140)[lv - 1], renk=[('shellE', lambda p, n: p[:, 1] > 0), ('shellF', lambda p, n: plaka(p) < 0), ('plastic', lambda p, n: (ana.yan(p) < 0) & (p[:, 2] > Fz(232)))] + ([('vida', lambda p, n: mil(p, .0072) < 0)] if not uzak else []), kes=[plaka, ana.yan], etiket=E, ozel=lambda p: 1 + 6 * (mil(p, .011) < 0) if lv == 1 else 1)


def basi(H):
    """Baş (ense ve boyunla): orta ve uzak düzeyde kaskın içini kapatır."""
    v, t = yuz.Kafa(yuz.biciml(H)).ten; return v, t[(v[t][:, :, 1] > 1.42).all(1) & (np.abs(v[t][:, :, 0]) < .16).all(1)]
def kask(H, ad): p = SPart(ad, H.rig); p.opt = {'ilk': 1, 'scale': [(1e-3, 1e-3)] * 4, 'floor': .06, 'floors': K.TABAN, 'calm': 1, 'dikissiz': True, 'alone': True, 'own': True}; return K.kur(p, MODEL[ad], basi(H))
def kayis(H, ad): p = SPart(ad + '.kayis', H.rig); p.opt = {'ilk': 1, 'scale': [.3, .3, .2, .2], 'floor': .3, 'alone': True, 'own': True}; f, yol = KAYIS_YOL[ad]; return K.kayis(p, f(), yol, KULAK, KH, .0020)
MODEL = {'rampa': rampa}; YAZILAR = {'rampa': RAMPA_YAZI}; KAYIS_YOL = {'rampa': (rampa_govde, [(-.11, 1.6640), (-.05, 1.6620), (.03, 1.6530), (.10, 1.6435)])}
def yazilar(M): return {k: [[*[round(float(q), 4) for q in d['kare']], d['en'], d['boy'], d['ne'], d['mat']] for d in L] for k, L in M.items()}  # resmi çizen (src/models/gear/kask.js) için: kare, gerçek boyu, ne yazılacağı, altındaki bölge
PARTS = {**{k: (lambda H, k=k: kask(H, k)) for k in MODEL}, **{k + '.kayis': (lambda H, k=k: kayis(H, k)) for k in MODEL}, **E.PARTS}
KAYNAK = ('gear/kabuk.py', 'gear/kaskeski.py', 'gear/gozluk.py', 'gear/yuz.py', 'human/yuz.npz', 'jf/heykel.py')
def META(P): return {'ilk': 1, 'daire': K.DISK, 'r': K.RAD, 'petek': PETEK, 'siper': SIPER, 'su': SU, 'sz': SZ, 'kayis': K.KAYIS, 'yazi': {**yazilar(YAZILAR), **E.yazilar(E.MODEL)}, 'uc': {'rampa': .263, **{k: o['siper']['dis'][0][1] for k, o in E.MODEL.items()}}}
SKIN = True
_g = lambda *e: (e, (0, 1.645, .070), 6.2, 'head')
VIEWS = {'yan': _g(-4, 0, 0), 'on': _g(-2.3, .5, 3.2), 'cephe': _g(0, .1, 4), 'arka': _g(-2.1, .85, -3.2), 'sirt': _g(0, .5, -4), 'ust': _g(0, 4, -.01)}
