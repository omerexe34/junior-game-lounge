"""Radion Loop: 170/170 mm enduro, iki tekeri de 29, dört mafsallı. Kimliği: kafadan selenin dibine cetvelle çizilmiş gibi inen üst boru ve onu arkada
aynı çizgide sürdüren üst maşalar, sele borusunun önünde neredeyse yatay duran hazneli havalı amortisör, onu iten kısa salıncak ve baştan sona iri,
düz yüzlü alt boru. Koyu gümüş karbon; alt boruyu boydan boya dolduran öne yatık siyah marka (bike-art.js)."""
import numpy as np
import shapely
from jf import mesh as M, frame as F, kalip as K
from jf.enduro import Enduro, along
from jf.karbon import gland, occluders, part, slab

LIBS = ('jf/enduro.py',)
ID = 'boran'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; ax = o.axR; E = Enduro(o, .34); HR0, HR1 = E.r0, E.r1

# ---------------------------------------------------------------- yandan çizim: ana gövde
SLOPE = .49; top = lambda z: .3440 + SLOPE * (z + .064)  # üst borunun sırtı; arkada maşanın sırtına karışır
SL = .275; st = lambda y: -.0540 - SL * (y - .300); TOP = b(.3840, st(.3840)); UPST = M.unit(np.array([0, 1, -SL]))
TT_AX = [b(top(.447), .447), b(top(.32), .32), b(top(.16), .16), b(top(.02), .02), b(top(-.079), -.079)]
DT_AX = [h(.040, -.024), b(.4270, .3950), b(.3000, .2930), b(.1750, .1900), b(.1080, .1320), b(.0560, .0850), b(.0100, .0320), b(-.0040, .0060)]
MAST_AX = [TOP, b(.300, st(.300)), b(.235, -.0372), b(.170, -.0180), b(.105, -.0010), b(.050, .0040), b(.0, .0)]
TT = K.band(TT_AX, 0.0, [(0, .058), (.25, .046), (.6, .0400), (1, .0400)])
DT = K.band(DT_AX, [(0, .042), (.2, .0400), (.5, .0385), (.8, .0375), (1, .0290)], [(0, .042), (.2, .0400), (.5, .0390), (.8, .0390), (1, .0300)])
MAST = K.band(MAST_AX, [(0, .0186), (.25, .0190), (.45, .0195), (.7, .0230), (.85, .0290), (1, .0290)], [(0, .0186), (.25, .0190), (.45, .0185), (.6, .0220), (.75, .0290), (.9, .0330), (1, .0290)])
HEAD = K.poly(h(-.001, -.031), h(-.001, .004), h(L + .001, .004), h(L + .001, -.027))
NODE = K.fill(K.join(K.hull((P4, .0195), (b(.170, -.010), .013)), K.hull((P4, .0195), (b(.080, .040), .030)), K.hull((b(.170, -.010), .013), (b(.080, .030), .030))), .02)  # salıncağın milini taşıyan ön omuz
EAR = K.fill(K.hull((P6, .0155), (b(.232, .270), .012), (b(.190, .222), .012)), .010)  # amortisörün ön gözünü alt borunun sırtına bağlayan yanak
BODY = K.fill(K.fill(K.join(TT, DT, MAST, HEAD, NODE, K.hull((o.bb, .0305), (P1, .0215), (b(.030, .050), .031))), .024).union(EAR), .016)

W = K.widest(K.ridge(along([h(.050, .0), *DT_AX[1:]], [.004, .0060, .0070, .0070, .0060, .0040, .0010, .0]), [(0, .0290), (.12, .0305), (.45, .0325), (.7, .0342), (.85, .0368), (1, .0378)], [(0, .66), (.62, .66), (.86, .24), (1, .12)], [(0, .20), (1, .12)], .0022),
             K.ridge([h(.092, .0), b(top(.40) - .0165, .40), b(top(.25) - .0155, .25), b(top(.08) - .0150, .08), b(top(-.079) - .0150, -.079)], [(0, .0272), (.25, .0240), (.65, .0212), (1, .0200)], .66, .30, .0022),
             K.ridge([TOP, b(.300, st(.300)), b(.235, -.0372), b(.170, -.0120), b(.105, .0060), b(.050, .0060), b(.0, .0)], [(0, .0188), (.25, .0188), (.45, .0190), (.62, .0205), (.80, .0262), (1, .0372)], .05, .05), k=.0045)

# ---------------------------------------------------------------- arka üçgen
CS = K.fill(K.join(K.band([P1, b(.0530, -.0400), b(.0360, -.0850), b(.0170, -.1600), b(.0045, -.2500), b(-.0030, -.3380), P2], [(0, .0190), (.12, .0215), (.3, .0205), (.6, .0170), (1, .0128)], [(0, .0190), (.12, .0215), (.3, .0205), (.6, .0165), (1, .0128)]), K.disc(P1, .0186), K.disc(P2, .0132)), .010)
SS = K.band([P3, b(.2620, -.1500), b(.2020, -.2250), b(.1300, -.3150), b(.0700, -.3860), b(.0200, -.4330)], [(0, .0148), (.12, .0154), (.5, .0132), (.8, .0125), (1, .0165)], [(0, .0148), (.12, .0154), (.5, .0132), (.8, .0140), (1, .0175)])
STAY = K.soft(K.fill(K.join(SS, K.disc(P3, .0152), K.hull((ax, .0205), (b(.0350, -.4190), .0175))), .040), .004)
PORT = h(.066, -.040, .0245); DIR = M.unit(np.array([.42, .10, .90]))


def frame():
    """Ana kadro."""
    f = part('frame', 1.0); core = E.shell(BODY, W, TOP, UPST, [(P4, .0195, .0196), (P1, .0200, .0272)], (EAR, .0236), slot_up=.03)
    f.add(M.solid(core, .0016, half=True), 'paint')
    E.armour(f, core, E.zone((-.05, -.020), (-.014, .008), (.004, .046), (.038, .090), (.080, .132), (.112, .160), (.110, .24), (.05, .32), (-.08, .10)), [b(-.034, .000), b(-.010, .064), b(.036, .122), b(.110, .192)], [slab(K.band(DT_AX, -.0400, .070).intersection(shapely.box(*b(.318, 0)[1:], *b(.408, 1)[1:])).buffer(-.006).buffer(.006), -.2, .2)])
    n = M.unit(np.array([0, .775, -.632])); E.bosses(f, BODY, [(b(.3200, .3080), n), (b(.3690, .3480), n)])
    ring = shapely.Polygon([(-.0125, .0), (-.0085, .0100), (.0085, .0100), (.0125, .0), (.0085, -.0100), (-.0085, -.0100)]).buffer(.0008); E.badge(f, core, ring.difference(ring.buffer(-.0036)).difference(shapely.box(-.0012, -.02, .0012, .0)), .0135)
    E.furniture(f, core, TOP, UPST, PORT, DIR); return f


OUT = {'rear': (b(.0240, -.264, .0598), M.unit(np.array([.24, .34, -.90]))), 'gear': (b(-.0010, -.315, -.0750), M.unit(np.array([-.34, -.05, -.94])))}
def arm():
    """Zincir kolu."""
    slap = K.poly(b(.088, -.094), b(.024, -.094), b(.008, -.118), b(-.002, -.235), b(-.006, -.333), b(.05, -.343), r=.003)
    a, core = E.arm(CS, K.hull((b(.0600, -.0430), .0080), (b(.0360, -.0500), .0085)), slap)
    for k in OUT: gland(a, core, *OUT[k], .62, 'rubber')
    return a


def stay(): """Üst maşa: köprüsüz iki ince kol."""; return E.stay(STAY)[0]


_m = P4 * .52 + P3 * .48; ROCK = K.fill(K.join(K.hull((P3, .0140), (P5, .0140)), K.hull((P5, .0140), (P4, .0186)), K.hull((P4, .0186), (_m, .0125)), K.hull((P3, .0140), (_m, .0125))), .024)
_c = P3 * .30 + P4 * .32 + P5 * .38; ROCK = ROCK.difference(K.hull(*[(_c + (p - _c) * k, r) for p, k, r in ((P3, .34, .0040), (P4, .32, .0050), (P5, .28, .0045))]))
def rock():
    """Kısa salıncak: sele borusunu iki yandan geçen dövme plakalar; ortası penceredir."""
    x = F.lerp_z([(P3[2] - .02, .0345), (P3[2] + .012, .0342), (P3[2] + .036, .0264), (P5[2], .0250), (P4[2] - .02, .0252), (P4[2] + .03, .0252)]); return E.rock(ROCK, lambda y, z: x(z), pockets=[K.hull((P5 * .74 + P4 * .26, .0048), (P5 * .36 + P4 * .64, .0062))])


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
# ports: hortumların girdiği ağız ve dış yön; exit: arkada çıktığı kemik, ağız, yön; caliper: arka kaliperin açısı; shock: gövde önde (P6), hazne üstte
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])], 'drop': [F.vec(h(.082, -.038, -.0240)), F.vec(DIR * [-1, 1, 1])]}, 'exit': {k: ['arm', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'caliper': E.cal, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P6', 'pig': -1}}
LOOK = {'paint': ('#565a60', .40, .6, 1), 'paintB': ('#1a1b1e', .30, 0, 1), 'anoC': ('#1a1b1e', .32, .85, 0), 'rubber': ('#101113', .8, 0, 0), 'link': ('#2a2c30', .34, .75, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
