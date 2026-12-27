"""Santa Luz Drifter: 170 mm karbon enduro, 29/27.5. Bütün dış çizgiler yandan çekilmiş fotoğraftan okundu (`_p`: göbeğe göre z,y mm; fotoğraftaki göbek 14 mm alçaktır, pay ortada verilir).
Kimliği: arka üçgenin üst kolu neredeyse yatıktır, sele borusunun iki yanından geçip önünde duran dik siyah kolun ucuna bağlanır; o uçtan bir dikme göbeğin arkasındaki alt kola iner.
Amortisör alçakta yatar: alt kol onu sele borusunun dibindeki tünelden öne, alt borunun sırtındaki kulağa iter. Alt boru dibinde göbeğe kırılır; kaynak yoktur, yüzler birbirine akar."""
import numpy as np
import shapely
from scipy.spatial import cKDTree
from jf import sdf as S, mesh as M, frame as F, kalip as K
from jf.frame import X
from jf.karbon import bottom, collar, cover, cups, gland, occluders, part, peel, slab, split, swept, tyre_env, washer

ID = 'kackar'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6; L = o.head; HALF, HR0, HR1 = .0365, .0292, .0250
ax = o.axR; d_ = lambda y, z, x=0.0: ax + np.array([x, y, z])  # dingile göre nokta
SHOCK = M.unit(P6 - P5); NORM = np.array([0, SHOCK[2], -SHOCK[1]]); END = o.sweep[-1]  # amortisör ekseni (arkadan öne) ve üst yanı
sk = lambda a, n=0.0: P6 - SHOCK * a + NORM * n  # ön gözden geriye a, eksenden yukarı n

def _p(s):
    """'z,y ...' (mm, fotoğraf) -> araç çerçevesinde noktalar."""
    f = lambda z: np.interp(z, [-440, -60, 60, 480], [0, 14, 14, 0]), lambda z: np.interp(z, [380, 460], [0, 6]); return [b((y + f[0](z)) / 1000, (z + f[1](z)) / 1000) for z, y in (map(float, q.split(',')) for q in s.split())]
_P = lambda s, r=.003: K.poly(*_p(s), r=r)

# ---------------------------------------------------------------- yandan çizim: ana gövde
UPST = M.unit(np.array([0, .939, -.344])); TOP = _p('-62,393')[0]  # sele borusunun ekseni ve ağzı
DIS = _p('-79,386 -72,370 -57,326 -38,272 -18,220 -9,195 -2,176 4,152 10,130 13,112 8,88 -6,66 -20,45 -29,14 -31,-14 -24,-32 0,-44 40,-34 81,-10 127,19 202,69 227,92 243,111 254,132 285,186 322,261 377,365 402,411 435,469 450,497 464,509 487,514 500,540 470,620 445,622 439,612 418,598 335,542 252,487 168,432 85,378 22,337 12,332 0,330 -12,332 -20,337 -26,348 -34,370 -45,401')
PENCERE = _p('39,307 127,363 210,417 293,472 341,503 354,506 373,502 378,494 368,480 335,417 302,349 277,297 252,251 229,205 221,193 210,184 204,160 203,140 193,131 168,114 127,88 91,65 80,64 71,74 67,97 64,150 62,180 48,196 32,208 20,235 7,266 3,280 6,288 14,294 24,296')
DT_AX = [h(.034, -.022), *_p('411,494 362,402 304,284 256,192 218,120 146,64 98,34 48,8 0,-14')]
HEAD = K.poly(h(-.001, -.030), h(-.001, .0272), h(L + .001, .0232), h(L + .001, -.026))
EAR = K.fill(K.join(K.hull((P6, .0140), (_p('216,180')[0], .008), (_p('214,142')[0], .010)), K.hull((_p('216,180')[0], .008), (_p('236,205')[0], .006))), .006)
BODY = K.fill(K.join(K.poly(*DIS, r=.004).difference(K.poly(*PENCERE, r=.0065)), HEAD, K.disc(o.bb, .0305), K.hull((P1, .0195), (o.bb, .028))), .010).union(EAR)

# ---------------------------------------------------------------- arka üçgen
REAR = K.fill(K.join(_P('-442,20 -430,35 -417,49 -403,57 -345,82 -299,97 -211,130 -134,155 -57,182 1,201 39,214 58,212 68,202 68,188 58,180 41,155 20,124 14,108 1,78 -7,51 -16,14 -26,-22 -40,-53 -57,-63 -76,-64 -172,-52 -276,-39 -357,-27 -418,-16 -440,-8 -455,4', .003).difference(_P('-413,16 -399,34 -365,47 -288,72 -211,99 -134,126 -76,145 -26,158 -14,155 -8,146 -22,101 -32,66 -45,32 -61,-2 -70,-10 -82,-14 -115,-14 -145,-9 -211,-3 -288,3 -365,7 -400,9', .004)), K.disc(P3, .0172), K.disc(P2, .0170), K.disc(ax, .0215)), .005)
ROCK = K.hull((P4, .0140), (P3, .0185)); _r = lambda k: P4 + (P3 - P4) * k; RWIN = [K.hull((_r(.37), .0058), (_r(.72), .0074))]; RPOC = [K.hull((_r(.235), .0032), (_r(.245), .0032))]

def off(ps, ds):
    """Çizginin yukarı kaydırılmışı: noktalar ps, her birinde dik pay ds."""
    P = np.array([K.pt(p) for p in ps]); t = np.gradient(P, axis=0); n = np.stack([t[:, 1], -t[:, 0]], 1) / np.linalg.norm(t, axis=1)[:, None]; return P + n * np.sign(n[:, :1]) * np.asarray(ds)[:, None]


# Her boruda tek net sırt: üstünde göğe bakan dik yüz, altında dik duran yanak. Işığı bölen budur, araya ikinci kırım girmez.
W = K.widest(K.ridge(off([h(.046, .0), *DT_AX[1:]], [.006, .0150, .0190, .0185, .0170, .0130, .0100, .0060, .0, .0]), [(0, .0292), (.12, .0300), (.45, .0310), (.7, .0325), (.85, .0370), (1, .0388)], [(0, .70), (.70, .70), (.86, .30), (1, .12)], [(0, .10), (1, .08)], .0022),
             K.ridge([h(.092, .0), *_p('425,590 335,531 252,476 168,421 85,367 22,325 -14,316')], [(0, .0276), (.2, .0238), (.6, .0202), (1, .0192)], .70, .24, .0022),
             K.ridge([TOP, *_p('-41,326 -17,272 4,220 18,186 36,150 40,110 34,72 16,26 0,-14')], [(0, .0188), (.2, .0192), (.40, .0215), (.52, .0330), (.60, .0385), (1, .0390)], .06, .06), k=.0045)
WALL, OUT_ = .0322, .0392  # tünel duvarının iç yüzü ile ana mil göbeğinin dış yüzü (|x|)


def tri(g=0.0):
    """Alt kolun yandan görünüşü: ana mil, arka üçgen ve amortisör gözleri arasında üç köşe; amortisörün geçtiği yer boş."""
    q = lambda a, c: tuple((P5 + SHOCK * a + NORM * c)[1:]); neck = shapely.Polygon([q(.0225, .05), q(.0225, -.0130), q(.0330, -.0178), q(.08, -.0178), q(.08, .05)]).buffer(-.004).buffer(.004)
    return K.fill(K.hull((P1, .0165), (P2, .0146), (P5, .0126)).difference(neck), .010).buffer(g)


def tunnel():
    """Amortisörün (en kalını yaylı) ve alt kolun bütün hareket boyunca süpürdüğü alan."""
    def bar(q):
        u = M.unit(q - P6); n = np.array([0, -u[2], u[1]]) * .0335; return [tuple(p[1:]) for p in (P6 + u * .074 + n, P6 + u * .074 - n, q - u * .020 - n, q - u * .020 + n)]
    ps = [np.array([0, *s['P5']]) for s in o.sweep]; body = K.join(*[shapely.MultiPoint(bar(p) + bar(q)).convex_hull for p, q in zip(ps, ps[1:])])
    return K.fill(K.join(body, swept(tri(.0024), P1, 0, END['arm'], 9)), .012)


HOLE = tunnel(); _in = K.inset(HOLE, .0012, .16)
def _tun(p): x = np.abs(p[:, 0]); d = .017 * np.clip(x / WALL, 0, 1) ** 3 * np.clip((p - P6) @ NORM / .030, 0, 1) - _in(p[:, 1], p[:, 2]); return -S.smin(WALL - x, -d, .004)
TUN = S.S(_tun, [-WALL, *HOLE.bounds[:2]], [WALL, *HOLE.bounds[2:]])  # tavanı kemerlidir: duvarların ağzı basamaksız kapanır
PORT = h(.064, -.016, .0272); DIR = M.unit(np.array([.30, .06, .95])); CAL = 1.02  # hortum girişi; arka kaliperin dingil çevresindeki açısı


# ---------------------------------------------------------------- ana gövde
def shell():
    """Ön üçgenin tek kalıptan çıkan gövdesi: dolu kurulur, dibi amortisörün geçtiği iki duvara oyulur."""
    near = K.inset(HOLE, .003, .40); fade = lambda lo, hi: lambda y, z: lo + (hi - lo) * (lambda t: t * t * (3 - 2 * t))(np.clip((-near(y, z) - .002) / .060, 0, 1))  # tünel duvarının kenarı dolgun kalır: pah orada söner
    ramp = lambda v, a, c: np.clip((v - a) / (c - a), 0, 1); D = K.curve2(DT_AX, 300); T_ = cKDTree(D)
    def under(y, z):  # alt yüz: alt borunun karnı geniş pahla içeri döner, gölgede kalıp yanağı inceltir
        q = np.stack([y, z], 1); j = np.clip(T_.query(q)[1], 1, 298); t = D[j + 1] - D[j - 1]; lo = (q[:, 1] - D[j][:, 1]) * t[:, 0] - (q[:, 0] - D[j][:, 0]) * t[:, 1]; lo = lo / -np.hypot(*t.T)
        return .0195 * ramp(lo, .002, .010) * ramp(j / 299, .97, .80) * ramp(z - o.bb[2], .430, .370) + 1e-6
    core = K.body(BODY, W, ((1.10, fade(.0040, .0085)), (.60, under)), k=.0014, crown=7); core = S.cut(core, S.cyl(sk(.034), sk(.125), .0355, round_=.014), k=.016)
    core = S.union(core, S.inter(S.cyl(h(.0012), h(L - .0012), HR0, HR1), S.cyl(h(.0016), h(L - .0016), .06)), k=.013)
    core = S.union(core, S.cyl(TOP - UPST * .050, TOP, .0187), k=.007); core = S.union(core, S.cyl(X(o.bb, -HALF), X(o.bb, HALF), .0262, round_=.0022), k=.008)
    core = S.union(core, S.cyl(X(P4, -.0218), X(P4, .0218), .0186, round_=.0014), k=.012)
    core = S.cut(core, TUN, k=.0036); core = S.union(core, S.cyl(X(P1, -OUT_), X(P1, OUT_), .0172, round_=.0012), k=.006)
    core = S.cut(core, S.cyl(X(P1, -WALL), X(P1, WALL), .0185, round_=.001), k=.001); ear = slab(EAR, -.0240, .0240, .0036); core = S.union(core, ear, k=.009); ear2 = S.cyl(X(P6, .0252), X(P6, .06), .0118, round_=.001); core = S.cut(core, ear2, ear2.mirror(), k=.0016)
    slot = slab(K.hull((P6, .0155), (P6 + [0, .05, .0], .0155), (sk(.045), .0155)), -.0151, .0151, .0010); return S.cut(core, slot, S.cyl(sk(.0145), sk(.060), .0290, round_=.006), k=.0022)


def zone(*ps, r=.004): """Yandan verilen (göbeğe göre) bölge, bütün genişlikte."""; return slab(K.poly(*[b(*p) for p in ps], r=r), -.2, .2)


def carcass(f, core):
    """Gövdenin ağı: dışı boya, tünelin içi mat siyah."""
    mesh = M.solid(core, .0016, half=True)
    raw, skin = split(mesh, lambda v, n: np.maximum(np.abs(TUN(v, 1.0)) - .0012, np.maximum(np.abs(v[:, 0]) - WALL - .0008, v[:, 2] - o.bb[2] - .050))); f.add(skin, 'paint'); f.add(raw, 'plastic'); return f


def armour(f, core):
    """Alt borunun zırhı: dirseğin altında enine oluklu kalın lastik, yukarıda taşımalık için ince yama."""
    step = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1)); low = K.curve2(_p('40,-34 81,-10 127,19 202,69 243,111 254,132'), 220); T = cKDTree(low); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(low, axis=0), axis=1))])
    def ribs(p):
        d, j = T.query(p[:, 1:]); u = np.abs(p[:, 0]); g = step((.0032 - np.abs((s[j] + u * .55) % .027 - .0135)) / .0014); return -.0015 * g * step((.027 - u) / .003) * step((s[j] - .02) / .01) * step((s[-1] - .022 - s[j]) / .01)
    Z = lambda s, r=.004: slab(_P(s, r), -.2, .2)
    f.add(peel(M.solid(cover(core, Z('34,-20 78,8 127,36 196,82 226,106 240,134 250,143 275,143 300,100 200,20 80,-60 30,-60'), -.0026, .0032, .0014, ribs), .0014, half=True), core), 'rubber')
    f.add(peel(M.solid(cover(core, Z('312,256 314,266 390,410 402,420 432,420 432,380 340,226'), -.0020, .0042, .0014), .0014, half=True), core), 'rubber')


C2 = K.curve2(DT_AX, 400); N2 = np.stack([(lambda t: np.array([-t[1], t[0]]) / np.hypot(*t))(C2[min(i + 1, 399)] - C2[max(i - 1, 0)]) for i in range(400)])
def back(t, d=0.0):
    """Alt borunun sırtında, çizgi boyunca t'deki nokta ve dışa bakan yön."""
    c, n = C2[int(t * 399)], N2[int(t * 399)]; q = shapely.LineString([c, c + n * .09]).intersection(BODY.boundary); q = np.array(shapely.get_coordinates(q)[0]); return np.array([0, *(q + n * d)]), np.array([0, *n])


def box(f, core):
    """Alt borunun sırtındaki eşya gözünün siyah kapağı: conta payıyla ayrılır, altında mandalı, üstünde iki matara cıvatası."""
    zs = [q[2] for q in _p('256,192 340,362')]; ts = np.linspace(0, 1, 400); w = [t for t in ts if zs[0] < C2[int(t * 399)][1] < zs[1]]; t0, t1 = min(w), max(w); at = lambda k: t0 + (t1 - t0) * k; mid = [back(t)[0][1:] for t in np.linspace(t0, t1, 40)]; nn = [back(t)[1][1:] for t in np.linspace(t0, t1, 40)]
    lid = slab(shapely.Polygon([p + n * .02 for p, n in zip(mid, nn)] + [p - n * .0065 for p, n in zip(mid, nn)][::-1]).buffer(-.003).buffer(.003), -.0190, .0190, .004); top_ = lambda p: .0012 * (np.abs((p[:, 1] - o.bb[1]) % .064 - .032) > .0012)
    f.add(peel(M.solid(cover(core, lid, -.0026, .0044, .0016, top_), .0013, half=True), core), 'plastic')
    for k in (.30, .66): p, n = back(at(k), .0050); f.add(M.lathe([(.0070, -.001), (.0070, .0010), (.0062, .0017), (.0036, .0017)], p, n, 20), 'ano', 1); f.add(M.bolt(p + n * .0008, n, .0042, h=.0026, kind='dome', seg=14), 'steel', 1)
    p, n = back(at(.93), .0046); u = np.array([0, -n[2], n[1]]); R = np.stack([[1, 0, 0], n, u]); f.add(M.solid(S.union(S.box(p, (.0125, .0034, .0062), R, .0022), S.box(p + n * .0030 - u * .003, (.0055, .0022, .0050), R, .0016), k=.002), .0009, half=True), 'ano')


def badge(f, core):
    """Kafa borusunun önündeki kabartma amblem: ufukta yarım güneş, beş ışın."""
    sun = K.disc((0, 0), .0062).intersection(shapely.box(0, -1, 1, 1)); rays = [shapely.LineString([(r0 * np.sin(a), r0 * np.cos(a)) for r0 in (.0084, .0128)]).buffer(.00085) for a in np.radians([18, 54, 90, 126, 162])]
    m = shapely.unary_union([sun, *rays, shapely.box(-.0032, -.0128, -.0015, .0128)]).buffer(.0002); m = shapely.affinity.translate(m, -.004, 0); c = h(L * .52);
    D = K.inset(m, .0004, .010); area = S.S(lambda p: np.maximum(-D((p - c) @ o.up, p[:, 0]), .010 - (p - c) @ o.fwd), c - .045, c + .045); f.add(peel(M.solid(cover(core, area, -.0012, .0009, .0004), .0006), core), 'alloy', 1)


def frame():
    """Ana kadro."""
    f = part('frame', 1.0); core = shell(); carcass(f, core); armour(f, core); box(f, core); badge(f, core)
    F.headset(f, o, HR0, HR1, 'ano'); cups(f, o, HR0 - .0004, HR1 - .0004); bottom(f, o, HALF); collar(f, TOP + UPST * .0012, UPST, .0186, 'ano'); F.pivot_cap(f, P1, OUT_, .0132, 'ano')
    for e in (1, -1): gland(f, core, PORT * [e, 1, 1], DIR * [e, 1, 1]); f.add(M.bolt(X(P6, e * .0250), (e, 0, 0), .0076, kind='dome'), 'ano')
    f.add(M.rod(X(P6, -.0150), X(P6, .0150), .0049, seg=16), 'steel', 1); return f


# ---------------------------------------------------------------- alt kol
def arm():
    """Alt kol: tünel duvarlarının arasında döner, arka üçgeni ve amortisörün arka gözünü taşır."""
    a = part('arm', 1.25); mid = (P1 + P2 + P5) / 3; hole = K.fill(K.hull(*[(mid + (p - mid) * .42, .0045) for p in (P1, P2, P5)]), .002); plate = S.cut(slab(tri(), .0218, .0282, .0014), slab(hole, 0, .05), k=.0014)
    side = S.union(plate, S.cyl(X(P1, .0170), X(P1, .0306), .0152, round_=.0010), S.cyl(X(P2, .0190), X(P2, .0390), .0142, round_=.0012), S.cyl(X(P5, .0150), X(P5, .0282), .0122, round_=.0008), k=.0020)
    core = S.union(side.mirror(), S.cyl(X(P1, -.027), X(P1, .027), .0108), S.cyl(X(P2, -.030), X(P2, .030), .0110), k=.004); a.add(M.solid(core, .0012, half=True), 'link')
    washer(a, P1, .0302, .0322, .0140); washer(a, P2, .0385, .0412, .0125); a.add(M.rod(X(P5, -.0235), X(P5, .0235), .0049, seg=14), 'steel', 1)
    for e in (1, -1): a.add(M.bolt(X(P5, e * .0282), (e, 0, 0), .0066, kind='flat'), 'steel', 1)
    return a


# ---------------------------------------------------------------- arka üçgen: tek parça karbon
_z = lambda z: z - o.bb[2]; _y = lambda y: y - o.bb[1]
_flare = F.lerp_z([(-.70, .0850), (-.350, .0850), (-.330, .0838), (-.300, .0755), (-.262, .0600), (-.225, .0525), (-.175, .0500), (-.110, .0492), (-.070, .0498), (.05, .0500)])
_thick = F.lerp_z([(-.70, .0106), (-.330, .0106), (-.29, .0116), (-.22, .0132), (-.13, .0128), (-.085, .0096), (-.05, .0090), (.05, .0090)])
def outer(y, z): u, w = _y(y), _z(z); return _flare(w - .030 * np.clip((u - .03) / .10, 0, 1))
def inner(y, z): u, w = _y(y), _z(z); return outer(y, z) - _thick(w)
SEAM = lambda v: np.abs(v[:, 0]) - (inner(v[:, 1], v[:, 2]) + outer(v[:, 1], v[:, 2])) / 2
cal_ = lambda r, t: ax + np.array([F.rotor_x(o.hub) + F.POST_X, np.sin(CAL) * r + np.cos(CAL) * t, np.cos(CAL) * r - np.sin(CAL) * t])  # fren kulağı: dingilden r, teğet yönde t


WEB = S.union(slab(K.hull((_p('-62,164')[0], .0095), (_p('-40,170')[0], .0085)), -.044, .044, .003), slab(K.hull((_p('-66,-40')[0], .0100), (_p('-58,-48')[0], .0090)), -.044, .044, .003))  # iki dikmeyi lastiğin önünde bağlayan perde: siyahtır, amortisörü çamurdan koruyan kanat gibi durur


def swing(left_only=False):
    """Arka üçgenin katısı; dikmeleri lastiğin önünde geniş bir perde bağlar, fren kulakları yalnız solda."""
    left = K.plate(REAR, inner, outer, ((1.0, .0030),), ((.9, .0068), (.30, .0125)), k=.0034); left = S.union(left, S.cyl(X(P2, .0412), X(P2, .0500), .0166, round_=.0014), S.cyl(X(P3, .0406), X(P3, .0506), .0162, round_=.0014), k=.005)
    left = S.union(left, S.cyl(X(ax, .0742), X(ax, .0852), .0178, round_=.0014), k=.004); body = S.union(left.mirror(), WEB, k=.012)
    rx = F.rotor_x(o.hub); seats = S.union(S.cyl(X(P2, .0500), X(P2, .07), .0130), S.cyl(X(P3, .0506), X(P3, .07), .0125))
    cuts = [S.cyl(X(P2, -.0412), X(P2, .0412), .0168), S.cyl(X(P3, -.0406), X(P3, .0406), .0170), S.cyl(X(ax, -.0742), X(ax, 0), .1090), S.cyl(X(ax, 0), X(ax, .0742), .0190), S.cyl(X(ax, rx - .0029), X(ax, rx + .0029), .1045), seats.mirror()]
    body = S.cut(S.cut(body, tyre_env(o, .0010), k=.0030), *cuts, k=.0022); return body if left_only else S.union(body, F.post_mount(o, CAL, [_p('-436,22')[0] + [.0790, 0, 0], _p('-382,58')[0] + [.0790, 0, 0]]), k=.004)


def slap():
    """Zincir maşasını boydan boya örten lastik: yüzü düz, sırtı kaburgalı, önde kalınlaşan bilezikle biter."""
    core = swing(True); c = lambda q: np.clip(q, 0, 1); T = K.curve2(_p('-400,9 -365,7 -288,3 -211,-3 -145,-9 -84,-14'), 80)
    def ribs(p):
        t = (p[:, 2] - o.bb[2]) / .0135 % 1; k = c((.30 - np.abs(t - .5)) / .10); up = c((p[:, 1] - np.interp(p[:, 2], T[:, 1], T[:, 0]) + .0050) / .003); front = c((p[:, 2] - o.bb[2] + .106) / .003); return .0024 * k * k * (3 - 2 * k) * up * (1 - front) + .0016 * front
    side = slab(_P('-396,14 -300,12 -145,2 -84,-4 -80,-70 -108,-68 -176,-54 -276,-41 -345,-30 -372,-14', .003), -.2, 0); return [(cover(core, side, -.0024, .0018, .0012, ribs), 1), (cover(core, side, -.0024, .0042, .0010), 4)]


OUT = {'rear': (b(-.0040, -.285, .0697), M.unit(np.array([.22, .42, -.88]))), 'gear': (d_(-.0045, .044, -.0905), M.unit(np.array([-.14, -.22, -.96])))}


def stay():
    """Tek parça karbon arka üçgen."""
    s = part('stay', 1.55); core = swing(); raw, skin = split(M.solid(core, .0016), lambda v, n: SEAM(v)); s.add(skin, 'paint'); s.add(raw, 'rubber')
    for g, keep in slap(): s.add(peel(M.solid(g, .0013), core), 'rubber', keep)
    F.pivot_cap(s, P2, .0500, .0118, 'ano'); F.pivot_cap(s, P3, .0506, .0112, 'ano'); s.add(M.rod(X(ax, -.0905), X(ax, .0880), .0060, seg=20), 'steel'); s.add(M.bolt(X(ax, .0852), (1, 0, 0), .0100, h=.0034, hexr=.0036, kind='dome'), 'ano')
    hang = K.soft(K.hull((ax, .0125), (d_(-.027, .010), .0078)), .002).difference(K.disc(ax, .0061)); s.add(M.plate(hang, -.0905, -.0838, .0007), 'ano'); s.add(M.bolt(X(d_(-.027, .010), -.0905), (-1, 0, 0), .0055, kind='cap'), 'steel', 1)
    for e, k in ((1, 'rear'), (-1, 'gear')): gland(s, core, *OUT[k], .62, 'rubber')
    return s


# ---------------------------------------------------------------- salıncak
def rock():
    """Üst kol: sele borusunun önünde dik duran siyah dövme çatal; ortası boydan pencereli, üstünde cep."""
    r = part('rock', 1.2); x = F.lerp_z([(P4[2] - .02, .0276), (P4[2] + .006, .0276), (P3[2] - .004, .0340), (P3[2] + .03, .0340)])
    side = S.union(slab(ROCK, -.0050, .0050, .0014), S.cyl(X(P3, -.0050), X(P3, .0054), .0140, round_=.0010), S.cyl(X(P4, -.0054), X(P4, .0058), .0138, round_=.0010), k=.0010); side = S.cut(side, *[slab(q, -.05, .05) for q in RWIN], *[slab(q, .0020, .05, .0004) for q in RPOC], k=.0012)
    tie = slab(K.hull((_r(.305) - [0, 0, .003], .0042), (_r(.305) + [0, 0, .003], .0042)), -.028, .028, .0016); m = F.warp_x(side, lambda y, z: x(z), pad=.045).mirror(); r.add(M.solid(S.union(m, tie, k=.003), .0011, half=True), 'link'); F.pivot_cap(r, P4, .0332, .0118, 'ano'); washer(r, P3, .0386, .0408, .0112); return r


PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
# ports: hortumların girdiği ağız ve dış yön; exit: arkada çıktığı kemik, ağız, yön; caliper: arka kaliperin açısı; shock: gövde önde (P6), hazne üstte
META = {'ports': {'rear': [F.vec(PORT), F.vec(DIR)], 'gear': [F.vec(PORT * [-1, 1, 1]), F.vec(DIR * [-1, 1, 1])], 'drop': [F.vec(h(.078, -.040, -.0240)), F.vec(DIR * [-1, 1, 1])]}, 'exit': {k: ['stay', F.vec(OUT[k][0]), F.vec(OUT[k][1])] for k in ('rear', 'gear')},
        'caliper': CAL, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(TOP + UPST * .0012), 'dir': F.vec(UPST)}, 'shock': {'body': 'P6', 'pig': -1}}
LOOK = {'paint': ('#a52a1c', .26, 0, 1), 'paintB': ('#4a1238', .30, 0, 1), 'anoC': ('#1a1b1e', .32, .85, 0), 'rubber': ('#101113', .8, 0, 0)}
OCCLUDERS = occluders
VIEWS = lambda: F.side_views(o)
