"""DR Ibex: 170/167 mm enduro, 29/27.5. Bütün ölçüler oyuncunun fotoğrafından okundu (kamera tekerlerin elipslerinden çözüldü). Kimliği: kafadan neredeyse dik inip dipte göbeğe kıvrılan
köşeli alt boru, ince uzun üst boru, sele borusunu alt boruya bağlayan yatay köprü, köprünün iki yanından arkaya uzanan kısa kol ve üst maşanın ucundan sele borusunu iki yandan sarıp
amortisörü iten çatal. Amortisörün ön gözü alt borunun sırtındadır. Baştan ayağa mat siyah; tek açık şey alt boruda üst üste duran iki dev harf (bike-art.js)."""
import numpy as np
import shapely
from jf import mesh as M, frame as F, kalip as K, sdf as S
from jf.enduro import Enduro
from jf.hidro import dik
from jf.karbon import gland, occluders, part, slab

LIBS = ('jf/enduro.py',)
X = F.X
# Yan dizilim, içten dışa: sele borusu 18.5, amortisör çatalı 21.5-30, maşanın ucu 31.5-40.5, alt kol 41.5-49.5 mm
ID = 'poyraz'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; ax = o.axR
E = Enduro(o, .60, STAY_AT=(.0315, .0405), STAY_CAP=.0092, STAY_C=[*Enduro.STAY_C[:-2], (-.118, .0438), (-.060, .0366), (.05, .0360)], STAY_T=[*Enduro.STAY_T[:-2], (-.118, .0100), (-.060, .0090), (.05, .0090)]); HR0, HR1 = E.r0, E.r1

# ---------------------------------------------------------------- yandan çizim: ana gövde
SL = .323; st = lambda y: -.0364 - SL * (y - .3105); TOP = b(.4190, st(.4190)); UPST = M.unit(np.array([0, 1, -SL]))
TT_AX = [h(L - .030, -.004), b(.5610, .3880), b(.4990, .2900), b(.4346, .1880), b(.3698, .0850), b(.3130, -.0050), b(.2960, -.0330)]
DT_AX = [h(.036, -.020), b(.4920, .3950), b(.4240, .3590), b(.3175, .2920), b(.2450, .2480), b(.1720, .2050), b(.1130, .1700), b(.0660, .1360), b(.0300, .0970), b(.0090, .0540), b(.0020, .0100)]
MAST_AX = [TOP, b(.3105, st(.3105)), b(.2550, -.0180), b(.2005, -.0008), b(.1500, .0055), b(.0900, .0065), b(.0300, .0050), b(.0, .0)]
TT = K.band(TT_AX, [(0, .0260), (.2, .0215), (.45, .0180), (1, .0165)])
DT = K.band(DT_AX, [(0, .034), (.12, .0265), (.6, .0250), (.8, .0255), (1, .0270)], [(0, .034), (.12, .0265), (.6, .0255), (.8, .0275), (1, .0300)])
MAST = K.band(MAST_AX, [(0, .0186), (.4, .0186), (.6, .0190), (.85, .0215), (1, .0280)], [(0, .0186), (.4, .0186), (.6, .0190), (.85, .0215), (1, .0280)])
YELKEN = K.poly(b(.4060, st(.406)), b(.4040, st(.404) + .0165), b(.3720, -.0290), b(.3480, .0000), b(.3440, .0420), b(.3100, st(.31)))  # sele borusunun önünden üst boruya inen ince yelken
HEAD = K.poly(h(-.001, -.028), h(-.001, .0272), h(L + .001, .0232), h(L + .001, -.022))
KOPRU = K.band([b(.1560, .0040), P4 + [0, -.0020, -.006], b(.1300, .1240), b(.1240, .1700)], [(0, .0165), (.3, .0180), (.7, .0185), (1, .0230)])
EAR = K.fill(K.hull((P6, .0140), (b(.3700, .3020), .006), (b(.3140, .2720), .008)), .008)
BODY = K.fill(K.fill(K.join(TT, DT, MAST, HEAD, K.disc(o.bb, .0300), K.hull((P1, .0205), (b(.030, .004), .026))), .0085).union(YELKEN).union(KOPRU), .009).union(EAR); BODY = K.fill(BODY, .005)

W = K.widest(K.ridge([h(.055, .0), *DT_AX[1:]], [(0, .0290), (.12, .0285), (.45, .0270), (.7, .0290), (.85, .0350), (1, .0378)], [(0, .52), (.7, .52), (.86, .24), (1, .12)], [(0, .42), (.7, .42), (1, .12)], .0018),
             K.ridge([h(.092, .0), *TT_AX[1:]], [(0, .0272), (.2, .0215), (.6, .0175), (1, .0180)], .34, .34, .0020),
             K.ridge([b(.1560, .0040), P4, b(.1300, .1240), b(.1240, .1700)], [(0, .0190), (.25, .0320), (.45, .0310), (1, .0250)], .10, .10, .0014),
             K.ridge(MAST_AX, [(0, .0188), (.45, .0186), (.6, .0186), (.75, .0210), (.88, .0290), (1, .0372)], .05, .05), k=.0035)

# ---------------------------------------------------------------- arka üçgen
CS = K.fill(K.join(K.poly(b(.0035, -.3930), b(.0085, -.3000), b(.0115, -.2350), b(.0125, -.1270), b(.0140, -.0850), b(.0350, -.0520), b(.0520, -.0300), b(.0200, -.0180), b(-.0180, -.0480), b(-.0270, -.0690), b(-.0290, -.1290), b(-.0306, -.2400), b(-.0290, -.3000), b(-.0270, -.3950), r=.005), K.hull((P1, .0186), (b(.0330, -.0330), .0190)), K.disc(P2, .0150)), .016)
SS = K.band([b(.2010, -.0420), b(.1880, -.0720), b(.1630, -.1230), b(.1110, -.2345), b(.0580, -.3500), b(.0300, -.4080), b(.0150, -.4380)], [(0, .0190), (.12, .0190), (.3, .0192), (.5, .0212), (.72, .0190), (.88, .0176), (1, .0175)])
STAY = K.soft(K.fill(K.join(SS, K.hull((P5, .0128), (P3, .0138)), K.hull((ax, .0190), (b(.0300, -.4080), .0165)), K.hull((ax, .0170), (P2 + [0, .0120, -.010], .0120))), .030), .003)
PORT = h(.066, -.030, .0245); DIR = M.unit(np.array([.42, .10, .90]))


def frame():
    """Ana kadro."""
    f = part('frame', 1.0); core = E.shell(BODY, W, TOP, UPST, [(P4, .0165, .0398), (P1, .0200, .0272)], (EAR, .0232), slot_up=.03)
    f.add(M.solid(core, .0016, half=True), 'paint')
    # ince, iki geçişli dikiş: borular kafa ile sele borusuna burada kavuşur
    dik(f, [(core, S.cyl(h(-.010), h(L + .010), HR0 + .0060, HR1 + .0060), {'lod': 1, 'minlen': .05}), (core, S.cyl(b(.2750, -.0250), TOP, .0232), {'lod': 1, 'keep': lambda c: c[1] > o.bb[1] + .285 and c[2] > np.interp(c[1] - o.bb[1], [.28, .42], [-.010, -.056]) + o.bb[2]})], r=.0017, pitch=.0024)
    E.armour(f, core, E.zone((-.05, -.020), (-.012, .010), (-.004, .050), (.020, .090), (.056, .124), (.112, .148), (.124, .262), (.02, .24), (-.07, .10)), [b(-.026, .010), b(-.010, .070), b(.036, .130), b(.118, .196)], pitch=9, thick=.0030)
    f.add(M.bolt(b(.0940, .1720, .0300), (1, 0, 0), .0042, h=.0022, kind='dome', seg=14), 'steel', 1); f.add(M.bolt(b(.0940, .1720, -.0300), (-1, 0, 0), .0042, h=.0022, kind='dome', seg=14), 'steel', 1)
    n = M.unit(np.array([0, -.86, .51])); E.bosses(f, BODY, [(b(.4340, .1980), n), (b(.4720, .2530), n)])
    E.badge(f, core, 'dr', .0135, rim=shapely.Polygon([(-.0165, .0120), (.0165, .0120), (.0140, -.0120), (-.0140, -.0120)]).buffer(.0016)); E.furniture(f, core, TOP, UPST, PORT, DIR); return f


OUT = {'rear': (b(.0100, -.262, .0598), M.unit(np.array([.24, .34, -.90]))), 'gear': (b(-.0090, -.312, -.0750), M.unit(np.array([-.34, -.05, -.94])))}
def arm():
    """Zincir kolu: derin kutu; üstünde çentikli lastik."""
    slap = K.poly(b(.040, -.094), b(.002, -.120), b(.000, -.330), b(.040, -.343), r=.003)
    a, core = E.arm(CS, K.hull((b(.0440, -.0450), .0080), (b(.0240, -.0520), .0085)), slap)
    for k in OUT: gland(a, core, *OUT[k], .62, 'rubber')
    return a


def stay():
    """Üst maşa: ucunda alt alta iki mafsal; üsttekine amortisör çatalı, alttakine kısa kol bağlanır."""
    s, body = E.stay(STAY); F.pivot_cap(s, P5, .0405, .0106, 'ano'); return s


def _plate(shape, x, t, bosses, name, scale, mat='paint', pockets=(), cuts=()):
    """İki yanda birer dövme levha; x(z): ortası, bosses: [(mafsal, yarıçap)]."""
    r = part(name, scale); side = S.union(slab(shape, -t, t, .0016), *[S.cyl(X(p, -t), X(p, t + .0004), q, round_=.0010) for p, q in bosses], k=.0010); side = S.cut(side, *[slab(q, t - .0024, .05, .0004) for q in pockets], k=.0010) if pockets else side
    m = F.warp_x(side, lambda y, z: x(z), pad=.05).mirror(); r.add(M.solid(S.cut(m, *cuts, k=.0010) if cuts else m, .0011, half=True), mat); return r


def rock():
    """Kısa alt kol: maşanın alt mafsalını dıştan tutar, sele borusunun iki yanından geçip köprünün başında döner."""
    shape = K.soft(K.join(K.hull((P3, .0142), (P4 + [0, .0010, .004], .0138))), .002); r = _plate(shape, lambda z: np.full(np.shape(z), .0455), .0040, [(P3, .0140), (P4, .0138)], 'rock', 1.15); F.pivot_cap(r, P3, .0499, .0100, 'ano'); F.pivot_cap(r, P4, .0499, .0086, 'ano'); return r


SA = M.unit(P6 - P5); NA = np.array([0, SA[2], -SA[1]]); YL = .0730; sa = lambda t, n=0.0: P5 + SA * t + NA * n
def yoke():
    """Dövme amortisör çatalı: iki kolun arasında yuvarlak uçlu pencere; maşanın ucundan sele borusunu iki yandan sarar, önde amortisörün gözünü tutar."""
    shape = K.fill(K.join(K.hull((P5, .0148), (sa(.030), .0150)), K.hull((sa(.030), .0150), (sa(YL - .006), .0138), (sa(YL), .0122))), .02); x = F.lerp_z([(P5[2] - .02, .0258), (P5[2] + .034, .0258), (P5[2] + .056, .0236), (P5[2] + .10, .0236)])
    y = _plate(shape, x, .0042, [(P5, .0130), (sa(YL), .0110)], 'yoke', 1.2, cuts=[slab(K.hull((sa(.0400), .0058), (sa(.0555), .0062)), -.06, .06)]); e_ = sa(YL)
    for e in (1, -1): y.add(M.bolt(X(e_, e * .0282), (e, 0, 0), .0082, h=.0022, kind='dome', seg=16), 'shockC', 1); y.add(M.rod(X(e_, e * .0150), X(e_, e * .0198), .0082, seg=16), 'ano', 3)
    y.add(M.rod(X(e_, -.0220), X(e_, .0220), .0049, seg=14), 'steel', 1); return y


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock, 'yoke': yoke}
# ports: hortumların girdiği ağız ve dış yön; exit: arkada çıktığı kemik, ağız, yön; caliper: arka kaliperin açısı; shock: gövde önde (P6), hazne üstte, mil gözü çatalın ucunda
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])], 'drop': [F.vec(h(.082, -.030, -.0236)), F.vec(DIR * [-1, 1, 1])]}, 'exit': {k: ['arm', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'caliper': E.cal, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P6', 'pig': -1, 'yoke': YL}}
LOOK = {'paint': ('#4a4d52', .40, 0, 1), 'paintB': ('#1a1b1e', .30, 0, 1), 'anoC': ('#1a1b1e', .32, .85, 0), 'rubber': ('#101113', .8, 0, 0), 'link': ('#2a2c30', .34, .75, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
