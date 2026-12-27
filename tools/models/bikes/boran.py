"""Radion Loop: 170/170 mm enduro, iki tekeri de 29, dört mafsallı. Bütün dış çizgiler oyuncunun yandan çekilmiş fotoğrafından okundu: f(x, y) fotoğrafın pikselidir (1.6 mm).
Kimliği: kafadan cetvelle inen ince üst boru, ondan yukarı yelken gibi kalkan sele borusu, göbeğin üstünde öne kamburlaşan alt yarısı, neredeyse yatık uzun
üst maşalar, alt boruyla sele borusunun arasında yatan siyah salıncak ve alt borunun sırtına bağlanan hazneli havalı amortisör. Koyu gümüş karbon; alt boruda öne yatık siyah marka (bike-art.js)."""
import numpy as np
import shapely
from jf import mesh as M, frame as F, kalip as K, sdf as S
from jf.enduro import Enduro
from jf.karbon import gland, occluders, part, slab

LIBS = ('jf/enduro.py',)
ID = 'boran'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; ax = o.axR; E = Enduro(o, .60, STAY_C=[(-.60, .0797), (-.338, .0797), (-.304, .0792), (-.268, .0650), (-.228, .0512), (-.178, .0454), (-.118, .0450), (.05, .0450)]); HR0, HR1 = E.r0, E.r1
f_ = lambda x, y: b((565 - y) * .0016, (x - 515.5) * .0016)
F_ = lambda s: [f_(*map(float, q.split(','))) for q in s.split()]

# ---------------------------------------------------------------- yandan çizim: ana gövde
UPST = M.unit(np.array([0, .938, -.347])); TOP = f_(465.5, 280.5)
DIS = F_('455.5,284 470,324 484,362 500,404 508,425 516,446 519.5,460 519,472 515,486 509,506 504,522 498,540 495,560 500,580 515,586 532,584 552,568 575,551 597,540 612,530 625,512 640,490 656,462 680,421 700,387 720,354 740,325 762,291.5 776,266 787,252 798,243 811,237 826,233.5 836,236 860,224 858,205 850,186 842,170 832,156 822,154 806,166 780,181 760,191 740,203 700,228 660,254 620,279 580,305 550,323 540,329.5 530,332 521,329 510,318 499,307 491,296 484,286 478,277.5')
PENCERE = F_('752,221 740,228 700,253.5 660,279 620,304.5 580,334 560,344 537,357 530,364 524,375 521,383 520.5,391 523,399 528,412 534,428 541,445 544.5,460 544.8,480 543.5,498 541.5,517 543,522.5 547,523 555,521.5 566,518 580,511 589,505 597,496 606,482 614,468 619.5,457 633,434 643,419 660,392 670,375 681,358 703,328 719,301 738,270 753,246 762,234 765.5,228 765,223.5 760,221')
HEAD = K.poly(h(-.001, -.026), h(-.001, .0272), h(L + .001, .0232), h(L + .001, -.022))
NODE = K.fill(K.join(K.hull((P4, .0175), (f_(633, 447), .013)), K.hull((P4, .0175), (f_(645, 424), .008)), K.hull((f_(622, 462), .008), (f_(648, 420), .006))), .012)  # salıncağın milini taşıyan, alt borudan arkaya uzanan omuz
EAR = K.hull((P6, .0118), (f_(705, 329), .003), (f_(702, 352), .006), (f_(690, 366), .003))  # amortisörün ön gözünü tutan yanak
BODY = K.fill(K.join(K.poly(*DIS, r=.004).difference(K.poly(*PENCERE, r=.004)), HEAD, K.disc(o.bb, .0305), K.hull((P1, .0215), (f_(520, 550), .018))), .006); BODY = K.fill(BODY.union(NODE), .010).union(EAR)

W = K.widest(K.ridge([h(.055, .0), *F_('770,248 730,309 680,389 650,437 616,492 588,528 553,545 522,560')], [(0, .0290), (.12, .0290), (.45, .0290), (.7, .0318), (.85, .0368), (1, .0378)], [(0, .50), (.62, .50), (.86, .24), (1, .12)], [(0, .24), (1, .14)], .0020),
             K.ridge([h(.092, .0), *F_('755,203 700,238 620,289 540,340 500,366')], [(0, .0272), (.2, .0220), (.65, .0180), (1, .0186)], .50, .30, .0020),
             K.ridge([TOP, *F_('492,345 508,390 524,430 532,462 531,485 522,520 516,560')], [(0, .0188), (.25, .0188), (.45, .0188), (.62, .0205), (.80, .0262), (1, .0372)], .08, .08), k=.0040)

# ---------------------------------------------------------------- arka üçgen
CS = K.fill(K.join(K.poly(*F_('257,567 262,560 270,556.5 300,556 370,552 376,554.5 430,553 455,547 480,545 500,540 510,563 494,577 440,577.5 372,577 368,575.5 300,576 280,577.5 268,577 260,573'), r=.004), K.hull((P1, .0186), (f_(498, 556), .017)), K.disc(P2, .0145)), .012)
STAY = K.soft(K.fill(K.join(K.poly(*F_('223,539 235,532.5 260,524 300,507.5 340,489.5 380,474 420,459 460,441 500,424 530,413 545,408 552,409 563,421 556,428 547,430 540,431 500,449 460,466 420,482 380,501 340,519 300,537 284,544 268,549 260,561 245,563 230,557'), r=.003), K.disc(P3, .0148), K.disc(ax, .0182)), .020), .0022)
PORT = h(.074, -.034, .0248); DIR = M.unit(np.array([.42, .10, .90]))


def frame():
    """Ana kadro."""
    f = part('frame', 1.0); core = E.shell(BODY, W, TOP, UPST, [(P4, .0165, .0252), (P1, .0200, .0272)], (EAR, .0232), slot_up=.03); core = S.cut(core, S.cut(S.cyl(TOP - UPST * .0135, TOP + UPST * .03, .0330), S.cyl(TOP - UPST * .03, TOP + UPST * .05, .0187)), k=.0006)  # sırt sele kelepçesinin altında biter
    f.add(M.solid(core, .0016, half=True), 'paint')
    E.armour(f, core, E.zone(*[((565 - y) * .0016, (x - 515.5) * .0016) for x, y in ((510, 600), (540, 566), (580, 545), (606, 531), (630, 505), (652, 469), (672, 470), (640, 540), (560, 610))]), F_('520,580 560,562 612,530 656,462'), pitch=9, thick=.0026)
    n = M.unit(np.array([0, .84, -.55])); E.bosses(f, BODY, [(f_(712, 330), n), (f_(738, 288), n)])
    ring = shapely.Polygon([(-.0125, .0), (-.0085, .0100), (.0085, .0100), (.0125, .0), (.0085, -.0100), (-.0085, -.0100)]).buffer(.0008); E.badge(f, core, ring.difference(ring.buffer(-.0036)).difference(shapely.box(-.0012, -.02, .0012, .0)), .0135)
    E.furniture(f, core, TOP, UPST, PORT, DIR); return f


OUT = {'rear': (b(.0170, -.264, .0598), M.unit(np.array([.24, .34, -.90]))), 'gear': (b(-.0060, -.318, -.0750), M.unit(np.array([-.34, -.05, -.94])))}
def arm():
    """Zincir kolu: baştan başa derin, yatay kutu."""
    slap = E_('368,549 376,549 455,543 484,540 484,556 455,553.8 430,558 374,559 368,555')
    a, core = E.arm(CS, K.hull((b(.0480, -.0450), .0080), (b(.0250, -.0520), .0085)), slap, ribs=(.0195, .0))
    for k in OUT: gland(a, core, *OUT[k], .62, 'rubber')
    return a


E_ = lambda s: K.poly(*F_(s), r=.0015)
def stay(): """Üst maşa: köprüsüz iki uzun, yatık kol; ucu salıncağı dıştan örter. Kaliperin yanında dışarıda kalır (yuva dış yüzü delmesin), fren kulakları sırtından kalkar."""; return E.stay(STAY, post=[b(.0480, -.3920, .0775), b(.0590, -.3480, .0770)])[0]


ROCK = K.soft(K.join(E_('541,424 540,414 545,408 552,406 559,406 580,413.5 600,419.5 618,425.5 624.5,430 626.5,437 624,443.5 617,447.5 609,446.5 590,440.5 560,432 547,430.5'), K.disc(P5, .0112)), .0020)
def rock():
    """Yatık salıncak: iki siyah levha, ucunda maşa, üstünde amortisörün gözü; ortasında küçük pencere."""
    x = F.lerp_z([(P3[2] - .02, .0345), (P3[2] + .06, .0320), (P4[2] + .03, .0305)]); return E.rock(ROCK, lambda y, z: x(z), holes=[K.hull((f_(585.5, 423.5), .0040), (f_(590.5, 424.5), .0040))], pockets=[K.hull((f_(570, 420), .0034), (f_(577, 422), .0034)), K.hull((f_(597, 429), .0050), (f_(600, 430), .0050))], r3=.0140, r4=.0150, r5=.0104)


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
# ports: hortumların girdiği ağız ve dış yön; exit: arkada çıktığı kemik, ağız, yön; caliper: arka kaliperin açısı; shock: gövde ile hazne salıncakta (P5), hazne üstte
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])], 'drop': [F.vec(h(.090, -.034, -.0240)), F.vec(DIR * [-1, 1, 1])]}, 'exit': {k: ['arm', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'caliper': E.cal, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P5', 'pig': -1}}
LOOK = {'paint': ('#7a7b7d', .40, .6, 1), 'paintB': ('#1a1b1e', .30, 0, 1), 'anoC': ('#1a1b1e', .32, .85, 0), 'rubber': ('#101113', .8, 0, 0), 'link': ('#1a1b1e', .34, .75, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
