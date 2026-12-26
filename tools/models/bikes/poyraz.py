"""DR Ibex: 170/168 mm enduro, 29/27.5, dört mafsallı. Kimliği: kafadan selenin önüne dimdik inen alçak üst boru, hemen altında ona koşut yatan
hazneli havalı amortisör, onu sele borusunun önünden iten küçük üçgen salıncak, üst borunun çizgisini arkada sürdüren ince maşalar ve aşağıda göbeğin
önüne kavisle inen kalın alt boru. Baştan ayağa mat siyah; tek açık şey alt borunun dibindeki dev iki harftir (bike-art.js)."""
import numpy as np
import shapely
from jf import mesh as M, frame as F, kalip as K
from jf.enduro import Enduro, along
from jf.karbon import gland, occluders, part, slab

LIBS = ('jf/enduro.py',)
ID = 'poyraz'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; ax = o.axR; E = Enduro(o, .34); HR0, HR1 = E.r0, E.r1
q = lambda p, y=0.0, z=0.0: p + np.array([0, y, z])

# ---------------------------------------------------------------- yandan çizim: ana gövde
SLOPE = .475; top = lambda z: .3490 + SLOPE * (z + .070)  # üst borunun sırtı
SL = .26; st = lambda y: -.0635 - SL * (y - .286); TOP = b(.3860, st(.3860)); UPST = M.unit(np.array([0, 1, -SL]))  # sele borusunun ekseni ve ağzı
TT_AX = [b(top(.445), .445), b(top(.32), .32), b(top(.16), .16), b(top(.02), .02), b(top(-.080), -.080)]
DT_AX = [h(.036, -.026), b(.4180, .3830), b(.3000, .2850), b(.1700, .1770), b(.0950, .1110), b(.0380, .0560), b(-.0020, .0080)]
MAST_AX = [TOP, b(.300, st(.300)), b(.235, st(.235)), b(.170, -.0330), b(.105, -.0150), b(.050, -.0040), b(.0, .0)]
TT = K.band(TT_AX, 0.0, [(0, .062), (.25, .050), (.6, .0390), (1, .0350)])
DT = K.band(DT_AX, [(0, .043), (.2, .0395), (.5, .0360), (.8, .0345), (1, .0290)], [(0, .043), (.2, .0395), (.5, .0370), (.8, .0360), (1, .0300)])
MAST = K.band(MAST_AX, [(0, .0186), (.25, .0190), (.42, .0205), (.6, .0230), (.75, .0265), (.9, .0300), (1, .0290)], [(0, .0186), (.25, .0190), (.42, .0215), (.6, .0290), (.75, .0320), (.9, .0330), (1, .0290)])
HEAD = K.poly(h(-.001, -.031), h(-.001, .004), h(L + .001, .004), h(L + .001, -.027))
NODE = K.fill(K.join(K.hull((P4, .0190), (b(.205, -.030), .016)), K.hull((P4, .0190), (b(.120, .012), .020)), K.hull((b(.205, -.03), .016), (b(.120, .012), .020))), .02)  # salıncağın milini taşıyan ön çıkıntı
EAR = K.fill(K.join(K.hull((P6, .0152), (b(top(.262) - .038, .262), .008)), K.hull((P6, .0152), (b(top(.205) - .036, .205), .006))), .016)  # amortisörün ön gözünü tutan üçgen kulak
BODY = K.fill(K.fill(K.join(TT, DT, MAST, HEAD, NODE, K.hull((o.bb, .0305), (P1, .0215), (b(.030, .042), .031))), .026).union(EAR), .012)

W = K.widest(K.ridge(along([h(.050, .0), *DT_AX[1:]], [.006, .0100, .0110, .0105, .0080, .0040, .0]), [(0, .0290), (.12, .0300), (.45, .0318), (.7, .0338), (.85, .0368), (1, .0378)], [(0, .60), (.62, .60), (.86, .22), (1, .12)], [(0, .16), (1, .10)], .0022),
             K.ridge([h(.092, .0), b(top(.40) - .0165, .40), b(top(.25) - .0145, .25), b(top(.08) - .0130, .08), b(top(-.080) - .0120, -.080)], [(0, .0272), (.25, .0238), (.65, .0206), (1, .0194)], .62, .24, .0022),
             K.ridge([TOP, b(.300, st(.300)), b(.235, st(.235)), b(.170, -.0230), b(.105, -.0070), b(.050, .0), b(.0, .0)], [(0, .0188), (.25, .0188), (.42, .0190), (.6, .0205), (.78, .0262), (1, .0372)], .05, .05), k=.0045)

# ---------------------------------------------------------------- arka üçgen
CS = K.fill(K.join(K.band([P1, b(.0400, -.0400), b(.0270, -.0850), b(.0130, -.1600), b(.0030, -.2500), b(-.0030, -.3350), P2], [(0, .0190), (.12, .0215), (.3, .0215), (.6, .0180), (1, .0128)], [(0, .0190), (.12, .0215), (.3, .0205), (.6, .0170), (1, .0128)]), K.disc(P1, .0186), K.disc(P2, .0132)), .010)
SS = K.band([P3, b(.2450, -.1720), b(.1880, -.2360), b(.1200, -.3120), b(.0640, -.3760), b(.0180, -.4300)], [(0, .0148), (.12, .0158), (.5, .0132), (.8, .0125), (1, .0165)], [(0, .0148), (.12, .0158), (.5, .0132), (.8, .0140), (1, .0175)])
STAY = K.soft(K.fill(K.join(SS, K.disc(P3, .0152), K.hull((ax, .0205), (b(.0340, -.4160), .0175))), .040), .004)
PORT = h(.066, -.040, .0240); DIR = M.unit(np.array([.42, .10, .90]))


def frame():
    """Ana kadro."""
    f = part('frame', 1.0); core = E.shell(BODY, W, TOP, UPST, [(P4, .0190, .0196), (P1, .0200, .0272)], (EAR, .0236), slot_up=-.03)
    f.add(M.solid(core, .0016, half=True), 'paint')
    E.armour(f, core, E.zone((-.05, -.020), (-.014, .008), (.006, .046), (.050, .094), (.086, .128), (.120, .154), (.118, .22), (.05, .30), (-.08, .10)), [b(-.032, .000), b(-.004, .064), b(.046, .122), b(.118, .188)], [slab(K.band(DT_AX, -.0360, .070).intersection(shapely.box(*b(.300, 0)[1:], *b(.392, 1)[1:])).buffer(-.006).buffer(.006), -.2, .2)])
    n = M.unit(np.array([0, .775, -.632])); E.bosses(f, BODY, [(b(.2050, .2050), n), (b(.2540, .2460), n)])
    E.badge(f, core, 'dr', .0135, rim=shapely.Polygon([(-.0165, .0120), (.0165, .0120), (.0140, -.0120), (-.0140, -.0120)]).buffer(.0016)); E.furniture(f, core, TOP, UPST, PORT, DIR); return f


OUT = {'rear': (b(.0225, -.262, .0598), M.unit(np.array([.24, .34, -.90]))), 'gear': (b(-.0010, -.312, -.0750), M.unit(np.array([-.34, -.05, -.94])))}
def arm():
    """Zincir kolu."""
    slap = K.poly(b(.075, -.094), b(.018, -.094), b(.002, -.118), b(-.004, -.235), b(-.006, -.330), b(.05, -.340), r=.003)
    a, core = E.arm(CS, K.hull((b(.0500, -.0450), .0080), (b(.0290, -.0520), .0085)), slap)
    for k in OUT: gland(a, core, *OUT[k], .62, 'rubber')
    return a


def stay(): """Üst maşa."""; return E.stay(STAY)[0]


_m = q(P4 * .5 + P3 * .5, -.004); ROCK = K.fill(K.join(K.hull((P3, .0140), (P5, .0140)), K.hull((P5, .0140), (P4, .0184)), K.hull((P4, .0184), (_m, .0125)), K.hull((P3, .0140), (_m, .0125))), .024)
_c = P3 * .30 + P4 * .33 + P5 * .37; ROCK = ROCK.difference(K.hull(*[(_c + (p - _c) * k, r) for p, k, r in ((P3, .36, .0040), (P4, .30, .0048), (P5, .30, .0045))]))
def rock():
    """Üçgen salıncak: sele borusunu iki yandan geçen dövme plakalar; ortası penceredir."""
    x = F.lerp_z([(P3[2] - .02, .0345), (P3[2] + .012, .0342), (P3[2] + .036, .0262), (P5[2], .0250), (P4[2] - .02, .0252), (P4[2] + .03, .0252)]); return E.rock(ROCK, lambda y, z: x(z), pockets=[K.hull((P5 * .74 + P4 * .26, .0048), (P5 * .36 + P4 * .64, .0062))])


def fender(): return E.guard(lift=.0072, tail=.012, curl=.004)
PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock, 'fender': fender}
# ports: hortumların girdiği ağız ve dış yön; exit: arkada çıktığı kemik, ağız, yön; caliper: arka kaliperin açısı; shock: gövde önde (P6), hazne altta
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])], 'drop': [F.vec(h(.082, -.038, -.0236)), F.vec(DIR * [-1, 1, 1])]}, 'exit': {k: ['arm', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'caliper': E.cal, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P6', 'pig': 1}}
LOOK = {'paint': ('#4a4d52', .40, 0, 1), 'paintB': ('#1a1b1e', .30, 0, 1), 'anoC': ('#1a1b1e', .32, .85, 0), 'rubber': ('#101113', .8, 0, 0), 'link': ('#2a2c30', .34, .75, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
