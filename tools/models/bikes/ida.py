"""Kubik 220: 220/208 mm iniş yarışçısı, 29/27.5. Bütün dış çizgiler yandan çekilmiş fotoğraftan okundu (jf/enduro.py `reader`: göbeğe göre z,y mm).
Kimliği: kafadan dibe cetvelle inen iri alt boru, dipte göbeğe tek dirsek; ince uzun üst boru; öne kamburlaşan sele borusunu iki yandan saran üçgen pencereli salıncak, ucunda dimdik duran
hazneli havalı amortisör; üst maşayla tek çizgi olan salıncak. Zincir göbeğin arkasındaki küçük makaranın üstünden geçer."""
import numpy as np
import shapely
from jf import mesh as M, frame as F, kalip as K, sdf as S
from jf.enduro import Enduro, reader
from jf.frame import X
from jf.karbon import cover, gland, occluders, peel, slab, part

LIBS = ('jf/enduro.py',)
ID = 'ida'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; ax = o.axR; HALF = .0415; _p = reader(o); _P = lambda s, r=.003: K.poly(*_p(s), r=r)
E = Enduro(o, 1.42, half=HALF, r0=.0296, r1=.0262, STAY_CAP=.0,
           ARM_OUT=[(-.60, .0845), (-.352, .0845), (-.330, .0828), (-.300, .0756), (-.262, .0622), (-.225, .0540), (-.175, .0505), (-.110, .0494), (-.075, .0488), (-.040, .0466), (.0, .0440), (.05, .0436)],
           STAY_C=[(-.60, .0842), (-.358, .0842), (-.338, .0824), (-.312, .0748), (-.270, .0606), (-.228, .0504), (-.178, .0455), (-.118, .0450), (.05, .0450)]); HR0, HR1 = E.r0, E.r1

# ---------------------------------------------------------------- yandan çizim: ana gövde
UPST = M.unit(np.array([0, .957, -.290])); TOP = b(.3770, -.0155)
DIS = _p('-32,372 1,382 4,370 12,358 24,351 37,349 47,352 60,360 83,375 167,433 250,490 333,547 417,602 440,618 452,626 500,560 498,534 485,533 471,526 456,504 437,471 396,394 342,296 292,208 250,129 221,79 196,37 178,12 160,-3 120,-16 60,-24 0,-28 -20,-22 -28,0 -28,40 -25,70 -25,96 -10,122 3,151 8,164 14,185 16,205 14,228 5,258 -3,281 -14,316 -22,345')
PENCERE = _p('45,315 83,342 167,400 250,454 333,510 386,541 397,541 398,533 383,500 333,412 292,342 250,267 208,190 183,140 167,104 154,79 142,60 125,46 104,36 97,35 88,38 79,48 70,56 58,55 45,57 34,74 36,110 44,140 51,166 58,205 65,232 69,245 67,258 57,280 47,300')
HEAD = K.poly(h(-.001, -.029), h(-.001, .0276), h(L + .001, .0242), h(L + .001, -.025))
EAR = K.fill(K.join(K.hull((P6, .0150), (b(.046, .078), .007), (b(.036, .030), .009)), K.hull((b(.046, .078), .007), (b(.030, .092), .008))), .006)  # amortisörün alt gözünü tutan dövme ayak
BODY = K.fill(K.fill(K.join(K.poly(*DIS, r=.004).difference(K.poly(*PENCERE, r=.0045)), HEAD, K.disc(o.bb, .0305), K.hull((P1, .0225), (b(.050, .004), .024)), K.disc(P4, .0200)), .007).union(EAR), .004)

W = K.widest(K.ridge([h(.050, .0), *_p('470,540 430,480 367,382 316,300 270,232 230,158 200,102 176,62 146,26 100,8 50,-2')], [(0, .0296), (.12, .0300), (.45, .0300), (.68, .0320), (.84, .0375), (1, HALF - .0005)], [(0, .42), (.62, .42), (.86, .22), (1, .10)], [(0, .30), (.62, .30), (1, .12)], .0018),
             K.ridge([h(.086, .0), *_p('410,585 333,528 250,472 167,416 83,358 44,332 10,330')], [(0, .0272), (.2, .0205), (.6, .0178), (1, .0190)], .46, .42, .0020),
             K.ridge([TOP, *_p('0,325 22,280 38,240 38,205 30,166 16,128 4,92 2,50 0,0')], [(0, .0190), (.25, .0190), (.5, .0205), (.68, .0220), (.80, .0250), (.9, .0320), (1, HALF - .0005)], .10, .10, .0020), k=.0040)

# ---------------------------------------------------------------- arka üçgen
CS = K.fill(K.join(_P('-388,-4 -353,6 -299,20 -240,33 -180,46 -142,56 -95,70 -65,84 -40,100 -14,110 6,108 14,92 6,74 -8,69 -26,64 -45,49 -65,32 -84,10 -99,3 -118,-5 -159,-5 -230,-13 -299,-22 -365,-31 -388,-32', .004), K.disc(P1, .0205), K.disc(P2, .0145)), .010)
STAY = K.soft(K.fill(K.join(_P('-22,298 -45,287 -95,258 -153,224 -211,189 -288,133 -326,105 -365,76 -403,49 -434,28 -451,12 -457,-2 -448,-16 -418,-26 -393,-32 -372,-33 -360,-20 -370,-5 -386,5 -378,24 -353,43 -311,60 -234,128 -203,155 -134,201 -65,245 -38,266 -18,272', .003), K.disc(P3, .0165), K.disc(ax, .0190), K.disc(P2, .0150)), .010), .0022)
PORT = h(.060, -.038, .0246); DIR = M.unit(np.array([.42, .10, .90]))


def roller(f):
    """Zincir makarası: kadroya üç cıvatayla bağlı siyah köprü, ucunda küçük dişli; üstünde zinciri tutan kanat."""
    c = o.idler['p']; c = np.array([0, *c]) if len(c) == 2 else np.asarray(c); r = o.idler['r']; x = -o.chainX; T = 10; th = np.arange(T * 12) / (T * 12) * 2 * np.pi; k = np.cos(th * T); rr = r + np.where(k > 0, .0032 * np.abs(k) ** .8, -.0034 * np.abs(k) ** .55)
    cog = shapely.Polygon(np.stack([c[1] + rr * np.sin(th), c[2] + rr * np.cos(th)], 1)); f.add(M.plate(cog, x - .0012, x + .0012, .0003), 'steel', 0); f.add(M.rod(X(c, x - .0052), X(c, x + .0085), .0118, seg=24), 'ano'); f.add(M.bolt(X(c, x - .0052), (-1, 0, 0), .0088, h=.0022, kind='dome', seg=20), 'steel', 1)
    link = K.fill(K.join(K.hull((c, .0125), (b(.1080, -.0060), .0090)), K.hull((b(.1080, -.0060), .0090), (b(.1300, .0100), .0100), (b(.1080, .0180), .0100))), .006); f.add(M.solid(slab(link, x + .0060, x + .0115, .0012), .0011), 'ano')
    for p in _p('8,134 22,128 18,110'): f.add(M.rod(X(p, x + .0060), X(p, -.0235), .0058, seg=16), 'ano', 3); f.add(M.bolt(X(p, x + .0060), (-1, 0, 0), .0050, h=.0022, kind='cap', seg=14), 'steel', 1)
    fin = K.soft(_P('-58,122 -30,120 -18,127 -10,118 -20,108 -40,113 -56,113', .0015), .0015); f.add(M.solid(slab(fin, x - .0050, x + .0085, .0014), .0011), 'plastic', 3)


def taco(f):
    """Alt darbe koruması: zincirin altını saran naylon kızak, göbeğin arkasındaki kulağa bağlı."""
    R = 34 * .0127 / 2 / np.pi; at = lambda r, a: o.bb[1:] + r * np.array([np.sin(np.radians(a)), np.cos(np.radians(a))]); x = lambda v: -o.chainX + v
    sec = lambda r0, r1, a0, a1: shapely.Polygon([*[at(r1, q) for q in np.linspace(a0, a1, 40)], *[at(r0, q) for q in np.linspace(a1, a0, 40)]])
    back = K.soft(K.join(sec(.0232, .0330, -160, 12), sec(.0300, R + .0120, -150, -128), sec(.0300, R + .0120, -74, -54)), .003).difference(K.disc(o.bb, .0232)); f.add(M.plate(back, x(.0106), x(.0132), .0005), 'ano', 3)
    skid = S.union(slab(K.soft(K.join(sec(R + .0085, R + .0170, -158, -38), K.hull((b(-.036, -.084), .0165), (b(-.060, -.060), .0120))), .003), x(-.0080), x(.0136), .0018), k=.0016); f.add(M.solid(skid, .0012), 'plastic')
    f.add(M.bolt(b(-.034, -.084, x(-.0080)), (-1, 0, 0), .0052, h=.0020, kind='dome', seg=16), 'steel', 1)
    for a in (-120, -80, -50): f.add(M.bolt(np.array([x(-.0080), *at(R + .0120, a)]), (-1, 0, 0), .0032, h=.0010, kind='dome', seg=12), 'steel', 2)


def slot(f, core):
    """Kafanın yanındaki uzun kablo kapağı: çukura oturan siyah levha, iki ucunda cıvata; altında hortumların girdiği ağız."""
    for e in (1, -1):
        a, c = _p('470,581 445,543'); zon = slab(K.hull((a, .0135), (c, .0118)), 0 if e > 0 else -.2, .2 if e > 0 else 0); f.add(peel(M.solid(cover(core, zon, -.0020, .0021, .0010), .0011), core), 'ano'); inn = slab(K.hull((a * .78 + c * .22, .0062), (c * .80 + a * .20, .0055)), 0 if e > 0 else -.2, .2 if e > 0 else 0); f.add(peel(M.solid(cover(core, inn, .0012, .0036, .0008), .0010), core), 'plastic', 1)
        for p in (a + [0, .0015, .001], c):
            q = np.linspace(.06, 0, 500); w = np.column_stack([q * e, np.full(500, p[1]), np.full(500, p[2])]); s = w[int(np.argmax(core(w, 1.0) < .0021))]; f.add(M.bolt(s, (e, 0, 0), .0040, h=.0020, kind='cap', seg=14), 'steel', 1)


def frame():
    """Ana kadro."""
    f = part('frame', 1.15); core = E.shell(BODY, W, TOP, UPST, [(P4, .0190, .0252), (P1, .0205, .0272)], (EAR, .0232), cut=((1.05, .0085), (.42, .0170)), k=.0024); core = S.cut(core, S.cyl(E.sk(.0190), E.sk(.1650), .0302, round_=.006), k=.0020)
    f.add(M.solid(core, .0016, half=True), 'paint')
    low = E.zone(*[(y / 1000, z / 1000) for z, y in ((354, 310), (338, 304), (326, 284), (306, 249), (281, 204), (246, 139), (216, 86), (196, 78), (184, 58), (168, 38), (150, 14), (120, -8), (120, -40), (240, -20), (330, 180), (380, 300))], r=.004)
    E.armour(f, core, low, _p('330,296 292,216 250,137 221,87 196,45 160,6 120,-12'), pitch=.023, slant=.45, thick=.0034)
    ring = shapely.Polygon([(.0125 * np.cos(np.radians(a)), .0125 * np.sin(np.radians(a))) for a in range(30, 390, 60)]); cut = shapely.unary_union([shapely.LineString([(0, 0), 1.3 * np.array(ring.exterior.coords[i])]).buffer(.0009) for i in (0, 2, 4)]); E.badge(f, core, ring.difference(cut), .0135)
    E.furniture(f, core, TOP, UPST, PORT, DIR); slot(f, core); roller(f); taco(f); return f


OUT = {'rear': (b(.0170, -.262, .0660), M.unit(np.array([.24, .34, -.90]))), 'gear': (b(-.0060, -.318, -.0805), M.unit(np.array([-.34, -.05, -.94])))}
def arm():
    """Zincir kolu: arkadan öne derinleşen kutu, önde ana mile kalkan kemer; üstünü ve ucunu saran lastik."""
    slap = _P('-350,12 -299,28 -180,54 -142,63 -95,80 -62,90 -62,70 -96,58 -108,44 -108,-8 -122,-10 -124,28 -150,33 -300,8 -330,-2 -330,-34 -356,-34 -356,0', .002)
    a, core = E.arm(CS, K.hull((b(.0800, -.0560), .0080), (b(.0560, -.0600), .0080)), slap, ribs=(.0210, .0030))
    for k in OUT: gland(a, core, *OUT[k], .62, 'rubber')
    return a


def stay():
    """Üst maşa: köprüsüz iki uzun düz kol; altındaki zincir lastiği kaburgalı."""
    s, core = E.stay(STAY, post=[b(.020, -.450, .0800), b(.052, -.396, .0800)]); pad = slab(_P('-208,166 -208,140 -240,110 -318,44 -352,30 -372,20 -366,36 -330,58 -300,86 -240,136 -218,158', .003), -.2, 0); s.add(peel(M.solid(cover(core, pad, -.0024, .0019, .0011), .0014), core), 'rubber', 3); return s


ROCK = K.soft(K.fill(K.join(_P('-32,300 -9,312 20,311 124,307 140,296 138,282 110,268 70,244 60,232 44,232 34,242 24,272 8,281 -13,280 -30,267', .002), K.disc(P3, .0165), K.disc(P5, .0145), K.disc(P4, .0195)), .004), .0020)
def rock():
    """Salıncak: iki yanda birer dövme üçgen; arkada maşa, ortada sele borusu, önde amortisör."""
    x = F.lerp_z([(P3[2] - .02, .0345), (P3[2] + .05, .0325), (P4[2] + .02, .0305)]); win = _P('58,287 105,286 72,264 64,270', .0025); return E.rock(ROCK, lambda y, z: x(z), holes=[win], pockets=[_P('-12,304 24,303 110,300 104,294 40,295 6,296', .0012)], t=.0050, r3=.0146, r4=.0178, r5=.0128, mat='paint')


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
# ports: hortumların girdiği ağız ve dış yön; exit: arkada çıktığı kemik, ağız, yön; caliper: arka kaliperin açısı; shock: gövde ile hazne salıncakta (P5), hazne önde
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])]}, 'exit': {k: ['arm', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'caliper': E.cal, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P5', 'pig': 1}}
LOOK = {'paint': ('#3f5a69', .30, .2, 1), 'paintB': ('#17181c', .42, 0, 1), 'anoC': ('#1a1b1e', .4, 0, .6), 'rubber': ('#101113', .8, 0, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
