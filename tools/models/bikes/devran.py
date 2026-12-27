"""Gigant Rein: 170/160 mm karbon enduro, 29/27.5. Kimliği: kafadan omuz verip düz inen, sele borusuna derin bir kavisle dönen ince üst boru;
dizde kırılıp orta göbeğin önüne yatan kalın alt boru; yukarı genişleyen kısa sele ayağı ve önünde dimdik duran havalı amortisör.
Arka üçgen tek parçadır (öndeki dik ayağıyla), iki kısa kolla asılır: üstte pencereli salıncak, altta amortisörün alt mafsalını paylaşan kol."""
import numpy as np
import shapely
import shapely.affinity
from scipy.interpolate import PchipInterpolator, splev, splprep
from scipy.ndimage import map_coordinates
from jf import bake, fast, hidroform as K, sdf as S, mesh as M, frame as F, marka
from jf.frame import X
from jf.kabartma import Relief as R
from jf.hidroform import V, _val, clamp, collars, cups, post_ears, races, smax, solid

ID = 'devran'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6
L = o.head; HALF = .0415; HR0, HR1 = .0272, .0250; B2 = o.bb[1:]; ax = o.axR; Q3, Q4, Q5, Q6 = (p[1:] - B2 for p in (P3, P4, P5, P6)); Q1, Q2, QA = P1[1:] - B2, P2[1:] - B2, ax[1:] - B2
H = lambda d, f=0.0: h(d, f)[1:] - B2; p2 = lambda p: (p[1], p[2])
def poly(*q):
    """K.poly; neredeyse düz giden köşeye yay konmaz (dört dereceden az dönüşte yay ters döner)."""
    P = [V(*p[:2]) for p in q]; n = len(q); turn = lambda i: M.unit(P[i] - P[i - 1]) @ M.unit(P[(i + 1) % n] - P[i]); return K.poly(*[p[:2] if turn(i) > .9976 else p for i, p in enumerate(q)], o=B2)
hull = lambda *q: K.hull(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q]); chain = lambda *q: K.chain(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q])
field = lambda *q: K.field(*[(p[0] + B2[0], p[1] + B2[1], p[2]) for p in q])
SL = .352; st = lambda y, d=0.0: -.0577 - SL * (y - .4175) + d * np.hypot(1, SL); sp = lambda y: b(y, st(y)); SDIR = M.unit(V(0, 1, -SL)); YS = .4155  # sele borusunun ekseni ve ağzı


class Line:
    """Borunun yandan orta çizgisi: her nokta için boydaki yer t (0..1) ve çizgiye dik uzaklık n (üste ve arkaya +). Izgaradan okunur."""
    def __init__(self, pts, g=.0012, pad=.09):
        q = np.array(pts, float) + B2; tck, _ = splprep(q.T, s=0, k=3); C = np.stack(splev(np.linspace(0, 1, 90), tck), 1); d = np.diff(C, axis=0); l = np.hypot(*d.T); s = np.r_[0, np.cumsum(l)]; self.len = s[-1]; self.C, self.s = C, s
        self.lo = C.min(0) - pad; n = np.ceil((C.max(0) + pad - self.lo) / g).astype(int) + 2; self.g = g; Y, Z = (a.ravel() for a in np.meshgrid(*[self.lo[k] + np.arange(n[k]) * g for k in (0, 1)], indexing='ij')); best = np.full(len(Y), 9.0); T, N = np.zeros(len(Y)), np.zeros(len(Y))
        for i in range(len(d)):
            u = d[i] / l[i]; a = (Y - C[i, 0]) * u[0] + (Z - C[i, 1]) * u[1]; m = (Y - C[i, 0]) * u[1] - (Z - C[i, 1]) * u[0]; k = np.clip(a, 0 if i else -1, l[i] if i < len(d) - 1 else 9); e = np.hypot(a - k, m); w = e < best; best[w] = e[w]; T[w] = (s[i] + k[w]) / s[-1]; N[w] = m[w] + np.sign(m[w]) * (e[w] - np.abs(m[w]))
        self.T, self.N = T.reshape(n), N.reshape(n)
    def __call__(self, y, z): q = np.stack([(np.asarray(y, float) - self.lo[0]) / self.g, (np.asarray(z, float) - self.lo[1]) / self.g]); return tuple(map_coordinates(a, q, order=1, mode='nearest') for a in (self.T, self.N))
    def off(self, n, t0=0, t1=1): """Çizginin n kadar üstünden giden kırık çizgi."""; k = (self.s >= t0 * self.len) & (self.s <= t1 * self.len); d = np.gradient(self.C, axis=0); d /= np.hypot(*d.T)[:, None]; return (self.C + np.stack([d[:, 1], -d[:, 0]], 1) * np.asarray(_val(n, self.s / self.len, 0))[..., None])[k]


ip = lambda *q: (lambda f, a, c: lambda t: f(np.clip(t, a, c)))(PchipInterpolator(*zip(*q)), q[0][0], q[-1][0])
def shell(line, up, dn, w, e=2.6, k=.93):
    """Kalıp karbon kesit: kenarda yuvarlanıp kaybolan süper elips. up, dn: çizginin iki yanındaki yükseklik, w: yarı en (t'ye göre)."""
    def g(y, z): t, n = line(y, z); q = np.abs(n) / np.where(n > 0, up(t), dn(t)) * k; return np.where(q < 1, w(t) * np.maximum(1 - np.minimum(q, 1) ** e, 0) ** (1 / 2.2), -(q - 1) * .05)
    return g


# ---------------------------------------------------------------- ana gövde: orta çizgiler, yandan siluet
DT = Line([(.0060, .0350), (.0330, .0980), (.0640, .1620), (.1080, .2130), (.1760, .2465), (.2650, .2830), (.3600, .3230), (.4450, .3590), (.5150, .3830), (.5750, .4200)])
TT = Line([(.3000, -.0120), (.3420, .0180), (.3920, .0980), (.4640, .2000), (.5380, .3020), (.5830, .3700), (.6080, .4500)])
top = lambda z: .4842 + .727 * (z - .201)  # üst borunun düz sırtı


def side():
    out = poly((*H(L - .003, .0), 0), (*H(L - .003, -.024), .004), (.6270, .414, .06), (.6000, .361, .16), (.5560, .3015, .12), (.4050, .098, .12), (.3560, .030, .060), (.3800, -.0100, .08), (YS - .002, st(YS - .002, .0195), .002), (YS - .002, st(YS, -.0195), .002),
               (.3200, st(.3200, -.0195), .10), (.2750, -.0275, .03), (.2250, -.0150, .05), (.1950, -.0075, .08), (.0900, -.0040, .03), (.0560, -.0130, .03), (.0200, -.0250, .024), (-.0225, -.0210, .022), (-.0245, .0180, .03), (.0240, .1200, .08), (.0460, .1620, .06), (.0760, .2170, .055), (.1050, .2360, .12), (.1760, .2690, .12), (.2960, .3200, .12), (.3560, .3460, .12), (.4460, .3850, .12), (.4870, .4090, .10), (.5170, .4260, .05), (*H(.006, -.0560), .03), (*H(.001, -.030), .004), (*H(.001, .0), 0))
    win = poly((.2900, .0020, .014), (.3270, .0350, .10), (.3700, .098, .12), (.4470, .2010, .12), (.5190, .3010, .12), (.5470, .3400, .014), (.5380, .3500, .02), (.5030, .3570, .06), (.4800, .3480, .12), (.4340, .3260, .12), (.3720, .2985, .12), (.2960, .2665, .12), (.2160, .2320, .12), (.1620, .2070, .10), (.1120, .1810, .055), (.0900, .1390, .08), (.0730, .1080, .012), (*(Q6 + V(.020, .020)), .010), (*(Q6 + V(.024, -.024)), .010),
               (.0900, .0400, .012), (.1400, .0450, .12), (.1950, .0520, .12), (.2250, .0590, .016), (.2480, .0560, .014), (.2700, .0200, .03))
    head = poly((*H(.0005, HR0), 0), (*H(L - .0005, HR1), 0), (*H(L - .0005, -HR1), 0), (*H(.0005, -HR0), 0)); eye = hull((*Q6, .0168), (*(Q6 + (Q5 - Q6) * .30), .0180)); mast = poly((YS, st(YS, -.0195), 0), (YS, st(YS, .0195), 0), (.30, st(.30, .0195), 0), (.30, st(.30, -.0195), 0))
    return K.fil([out.difference(win).difference(eye), head, mast.difference(win)], .005)


_base = field((.60, .43, .0225), (.565, .40, .0215), (.545, .37, .0165), (.52, .30, .0080), (.40, .10, .0080), (.350, .015, .0150), (.31, -.015, .0150), (.38, -.035, .0140), (.24, .02, .0180), (.20, .02, .0165), (.12, .02, .0170), (.07, .015, .0225), (.0, .0, .0330), (.0, .05, .0260), (.03, .11, .0150), (.10, .20, .0120), (.25, .28, .0100), (.42, .35, .0110), (.50, .395, .0170))
_dt = shell(DT, ip((0, .034), (.2, .0290), (.36, .0300), (.6, .0290), (.85, .0320), (1, .05)), ip((0, .036), (.2, .0290), (.36, .0320), (.6, .0290), (.85, .0320), (1, .05)), ip((0, .0370), (.18, .0355), (.4, .0335), (.7, .0325), (.9, .0300), (1, .0270)), 3.2)
_tt = shell(TT, ip((0, .03), (.12, .0200), (.4, .0165), (.7, .0165), (.86, .0200), (1, .028)), ip((0, .03), (.12, .0220), (.4, .0165), (.7, .0165), (.86, .0190), (1, .026)), ip((0, .0190), (.2, .0200), (.6, .0215), (.85, .0245), (1, .0270)), 2.8)
STL = Line([(.0500, .0130), (.1000, .0165), (.1500, .0190), (.2050, .0215), (.2500, .0140)])
_st = shell(STL, ip((0, .024), (.3, .0215), (.6, .0265), (.8, .0330), (1, .034)), ip((0, .024), (.3, .0215), (.6, .0265), (.8, .0350), (1, .036)), ip((0, .0235), (.3, .0212), (1, .0205)), 3.4)
W = lambda y, z: smax(smax(smax(_base(y, z), _dt(y, z), .010), _tt(y, z), .010), _st(y, z), .006)
def ridge(line, cut):
    """Karakter çizgisi: orta çizgiden cut'ın verdiği eğimlerle içeri kırılan yanak; çizgiden uzakta kesmez."""
    def g(y, z): t, n = line(y, z); return _val(W, y, z) - cut(t, n)
    return g


def sst(x, a, b): """0'dan 1'e yumuşak geçiş: uçlarında kırık bırakmaz, boyada basamak görünmez."""; q = np.clip((x - a) / (b - a), 0, 1); return q * q * (3 - 2 * q)
# alt borunun önde kırılan yanağı: sırtı ışıkta, ön yüzü gölgede kalır
DN = ip((0, -.004), (.3, -.004), (.7, -.006), (1, -.008)); _dc = lambda t, n: np.where((t > .16) & (t < .93), np.maximum(DN(t) - n, 0) * .92 * sst(t, .16, .30) * (1 - sst(t, .60, .93)), 0)
TN = ip((0, .004), (.3, .0050), (.85, .0060), (1, .008)); _tc = lambda t, n: np.where((t > .12) & (t < .84), np.maximum(TN(t) - n, 0) * .52 * sst(t, .12, .28) * (1 - sst(t, .60, .84)) * sst(n, -.042, -.026), 0)  # üst borunun altına kaçan yanağı
LA, LB = V(.5905, .3720) + B2, H(L * .72, -.012) + B2; _lu = M.unit(LB - LA); _ll = np.linalg.norm(LB - LA)  # kafada üst borunun saçağı: altında gölge veren basamak
def eave(y, z): t = ((y - LA[0]) * _lu[0] + (z - LA[1]) * _lu[1]) / _ll; n = (y - LA[0]) * _lu[1] - (z - LA[1]) * _lu[0]; d = .0062 * sst(t, 0, .35) * (1 - sst(t, .70, 1.15)); return _val(W, y, z) - np.where(n < 0, d * sst(-n, 0, .0018) * (1 - sst(-n, .004, .058)), 0)
_arm = lambda a: shapely.affinity.rotate(hull((*Q1, .0155), (*Q2, .0140)), np.degrees(a), origin=(P1[1], P1[2]))  # alt kolun süpürdüğü yer: gövde orada incelir
_link = fast.flat(shapely.unary_union([_arm(a) for a in np.linspace(0, o.sweep[-1]['arm'], 7)]), .001, .03)
def yuva():
    """Sıkışınca öne yatan amortisör kutusunun dibine açılan sığ oyuk: kutu alt borunun köşesine girmez."""
    c0 = P6[1:]; ic = []
    for sw in o.sweep[2:]:
        d = np.array(sw['P5']) - c0; d /= np.linalg.norm(d); n = np.array([-d[1], d[0]]); ic.append(shapely.Polygon([c0 + d * a + n * r for a, r in ((.010, .0185), (.028, .0195), (.036, .0285), (.100, .0285), (.100, -.0285), (.036, -.0285), (.028, -.0195), (.010, -.0185))]))
    return shapely.unary_union(ic).buffer(.004).buffer(-.004)


BODY = R(side().difference(yuva()).buffer(-.003).buffer(.010, quad_segs=16).buffer(-.007, quad_segs=16), W, .0026).cut(ridge(DT, _dc), shapely.LineString(DT.off(lambda t, _: DN(t), .17, .92))).cut(ridge(TT, _tc), shapely.LineString(TT.off(lambda t, _: TN(t), .14, .83)), to=2).cut(eave, shapely.LineString([LA, LB]), to=2)
BODY = BODY.tube(p2(h(0)), p2(h(L)), HR0, .012, HR1).tube(p2(sp(.33)), p2(sp(YS)), .0195, .009).cut(lambda y, z: .0208 + np.maximum(_link(y, z) - .0008, 0) * 2.2).boss(p2(o.bb), .0245, HALF, to=3).boss(p2(P4), .0180, .0218)
PORT = {'rear': (.5700, .4330, 1), 'drop': (.5700, .4330, -1)}


def put(B, p, mat, both=False, q=1.7):
    """Kabartmayı dört düzeyde ekler; oyunun yakın düzeyi vitrinden q kadar kaba kurulur."""
    B.put(p, mat, both, (0,), 1.6); B.put(p, mat, both, (1, 2, 3), q)


GUARD = poly((-.05, -.030, 0), (-.012, -.026, .01), (.004, .020, .02), (.0400, .1000, .02), (.0560, .1520, .03), (.0800, .2030, .03), (.1080, .2230, .03), (.2010, .2640, .003), (.2010, .2690, .003), (.3500, .3340, .003), (.3620, .3700, .003), (.10, .40, 0), (-.08, .20, 0))
def frame():
    """Ana gövde, amortisör kulakları, alt borunun önündeki siyah zırh."""
    f = M.Part('frame'); put(BODY, f, 'paint', q=1.8)
    ear = K.fil([hull((*Q6, .0165), (.0350, .0560, .012)), hull((*Q6, .0165), (.0380, .1080, .010)), hull((.0350, .0560, .012), (.0300, .1000, .010))], .012)
    R(ear, .0030, .0010).chamfer(.0050, .0014, to=1).boss(p2(P6), .0112, .0036).at(lambda y, z: .0186).put(f, 'paint', both=True)
    collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'anoC'); cups(f, o, HALF); races(f, P4, .0216, .0223, .0140)
    K.badge(f, o, S.cyl(h(0), h(L), HR0 - .0012), L * .56, shapely.Point(0, 0).buffer(.0148, quad_segs=24), marka.mark('gigant', .0052), 'ano', 'alloy')
    T = .0026; g = lambda y, z: BODY.half(y, z) + T; zone = BODY.outline.buffer(T).intersection(GUARD)
    R(zone, g, .0012).put(f, 'rubber', levels=(0, 1), q=2.2); R(zone, g, .0012).put(f, 'rubber', levels=(2, 3))
    # matara ve alet yuvaları alt borunun sırtında, siyah kayış köprüsü altlarında
    for t in (.300, .395, .535): c = V(0, *DT.off(lambda q, _: np.interp(q, [.2, .36, .6, .85], [.0290, .0300, .0290, .0320]), t, 1)[0]); u = DT.off(lambda q, _: 0 * q, t, 1); d = M.unit(u[1] - u[0]); K.boss(f, c + V(0, d[1], -d[0]) * .0002, V(0, d[1], -d[0]))
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0222), (e, 0, 0), .0082, h=.0024, kind='dome', seg=18), 'steel', 3)
    ka = M.unit(V(*DT.C[34]) - V(*DT.C[30])); kc = V(*DT.C[32]); kn = V(ka[1], -ka[0]); ku = lambda n, a: tuple(kc + kn * n + ka * a)  # matara yuvasının altındaki kayış yatağı
    f.add(solid(S.slab(shapely.Polygon([ku(.0270, -.022), ku(.0345, -.018), ku(.0345, .018), ku(.0270, .022)]).buffer(-.0014).buffer(.0014), -.0130, .0130, .0016), .0012, half=True), 'rubber')
    clamp(f, sp(YS - .0110), sp(YS + .0010), .0195, .0034, side=1)
    for y, z, e in PORT.values(): K.grommet(f, *BODY.surf(*(B2 + V(y, z)), e), M.unit(V(0, -.8, -.45)), L=.0170, r=.0062)
    return f


# ---------------------------------------------------------------- arka üçgen
SSU, SSD = [(.0850, -.3950), (.1120, -.3470), (.1830, -.2100), (.2160, -.1470), (.2410, -.0890)], [(.0560, -.3920), (.0790, -.3470), (.1010, -.3020), (.1560, -.1970), (.1890, -.1300)]
STAY = K.fil([poly((.0440, -.4560, .012), (.0640, -.4290, .03), *[(*q, .10) for q in SSU], (.2600, -.0480, .012), (.2540, -.0355, .010), (.2330, -.0400, .010), (.2120, -.0600, .016), (.1770, -.0620, .10), (.1220, -.0580, .10), (.0600, -.0545, .05), (.0330, -.0530, .014), (.0180, -.0600, .014), (-.0265, -.0620, .010), (-.0360, -.0970, .05), (-.0320, -.1680, .1), (-.0230, -.2100, .10), (-.0170, -.2850, .10), (-.0130, -.3430, .05), (-.0040, -.4000, .05), (.0010, -.4400, .015), (.0050, -.4560, .012)),
               hull((*QA, .0205), (.0300, -.4100, .0200)), hull((*Q3, .0150), (.2280, -.0800, .0140))], .012)
WIN = poly((.0480, -.3930, .016), *[(*q, .10) for q in SSD[1:4]], (.1950, -.1180, .013), (.1880, -.0880, .014), (.1640, -.0850, .1), (.1020, -.0795, .10), (.0600, -.0785, .05), (.0260, -.0800, .014), (.0120, -.1060, .05), (.0120, -.1680, .1), (.0180, -.2270, .10), (.0250, -.2930, .10), (.0330, -.3350, .10))
STAY = K.fil([STAY.difference(WIN)], .004)
SX = field((*Q3, .0393), (.262, -.070, .0393), (.225, -.120, .0412), (.183, -.200, .0452), (.140, -.270, .0535), (.105, -.332, .0650), (.070, -.385, .0755), (.0244, -.4373, .0800), (.0, -.440, .0800), (.150, -.070, .0405), (.080, -.068, .0402), (*Q2, .0402), (-.010, -.085, .0408), (-.012, -.130, .0440), (-.005, -.190, .0525), (.003, -.250, .0625), (.009, -.310, .0725), (.013, -.360, .0770), (.018, -.400, .0790))
SW = field((*Q3, .0043), (.225, -.120, .0056), (.140, -.270, .0060), (.070, -.385, .0050), (.0244, -.4373, .0052), (.150, -.070, .0058), (*Q2, .0052), (-.010, -.085, .0056), (-.012, -.130, .0066), (-.005, -.190, .0070), (.009, -.310, .0060), (.018, -.400, .0048))
SEATS = Line([(.0440, -.4200), (.0955, -.3470), (.1420, -.2560), (.1860, -.1700), (.2220, -.1000), (.2455, -.0495)])
EXIT = {'rear': (.0215, -.2330, 1)}


def stay():
    """Arka üçgen: üst maşa, alt maşa ve ön ayağı tek karbon kalıp; önde lastiğin önünden geçen köprü."""
    s = M.Part('stay'); f = lambda: R(STAY, SW, .0018).chamfer(.0095, .0030, to=2)
    fold = lambda y, z: (lambda t, n: _val(SW, y, z) - np.where((t > .03) & (n < .030) & (n > -.03), np.maximum(.0030 - n, 0) * .20, 0))(*SEATS(y, z))  # üst maşanın ışığı bölen çizgisi
    B = f().cut(fold, shapely.LineString(SEATS.off(lambda t, _: 0 * t + .0030, .05, .97)), to=2).boss(p2(P3), .0128, .0046).boss(p2(P2), .0118, .0054).boss(p2(ax), .0150, .0060).at(SX, f().boss(p2(ax), .0110, .0057).dip(p2(P2), .0150, .0036)); put(B, s, 'paint', True)
    R(poly((.2020, -.0680, .007), (.1990, -.0830, .007), (.1520, -.0810, .007), (.1520, -.0670, .007)), .0385, .0050).put(s, 'paint', q=1.5)
    # fren ayağı: üst maşanın sırtından kalkan iki kulak
    c, u, t = post_ears(o, META['caliper']); x = c[0][0]; dr = lambda y, z: ax + V(0, y, z)
    ribs = K.fil([F.hull2([(q - u * .0085, .0068), (b(*g), .0090)]) for q, g in zip(sorted(c, key=lambda q: q[2]), ((.0500, -.4300), (.0960, -.3560)))] + [F.hull2([(c[0] - u * .0125, .0052), (c[1] - u * .0125, .0052)])], .0060)
    ears = [S.cyl(q - u * .013, q, .0078, round_=.0007) for q in c]
    s.add(solid(S.cut(S.union(S.slab(ribs, x - .0066, x + .0090, .0016), *ears, k=.003), *[S.cyl(q - u * .012, q + u * .01, .0031) for q in c], k=.0004), .0012), 'paintB')
    K.pivot(s, P2, .0452, .0085); K.pivot(s, P3, .0438, .0088); s.add(M.rod(X(ax, -.0855), X(ax, .0855), .0060, seg=16), 'steel'); s.add(M.bolt(X(ax, .0861), (1, 0, 0), .0105, h=.0030, hexr=.0036, kind='dome'), 'ano')
    s.add(M.ring(X(ax, -.0874), X(ax, -.0856), .0140, .0058, 32), 'ano', 1); s.add(M.bolt(X(ax, -.0870), (-1, 0, 0), .0092, h=.0016, hexr=.0036, kind='flat'), 'steel')
    # zincir kolunun sırtını saran kauçuk
    T = .0018; z0 = poly((.06, -.1850, 0), (.0020, -.1850, .004), (.0110, -.3300, .004), (.0230, -.3420, .004), (.06, -.3420, 0)); R(STAY.buffer(T).intersection(z0).intersection(poly((.05, -.19, 0), (.0, -.10, 0), (-.02, -.40, 0), (.0405, -.3480, 0))), lambda y, z: _val(SW, y, z) + T, .0010).at(lambda y, z: -SX(y, z)).put(s, 'rubber', q=2.2)
    q, n = B.surf(*(B2 + V(*EXIT['rear'][:2])), 1); K.grommet(s, q, n, M.unit(V(0, .15, -1)), L=.0100, r=.0042); return s


# ---------------------------------------------------------------- kısa kollar
RKX = field((*Q3, .0305), (.2600, -.012, .0282), (*Q4, .0268), (.267, .030, .0262), (.258, .066, .0222), (*Q5, .0197))
def rock():
    """Salıncak: sele ayağının iki yanında pencereli karbon kol; üst kenarı üst maşanın çizgisini düz sürdürür."""
    r = M.Part('rock'); out = K.fil([hull((*Q3, .0145), (.2632, -.010, .0150)), hull((.2632, -.010, .0150), (.2672, .0350, .0118)), hull((.2672, .0350, .0118), (*Q5, .0128)), hull((*Q4, .0190), (*Q5, .0105)), hull((.2590, .0050, .0150), (*Q4, .0190)), hull((*Q3, .0140), (.2540, -.0050, .0160))], .022)
    win = poly((.2675, .0440, .004), (.2690, .0660, .006), (.2560, .0740, .006), (.2475, .0650, .004)); out = out.difference(win)
    f = lambda: R(out, .0043, .0014).chamfer(.0060, .0022, to=2); B = f().boss(p2(P4), .0165, .0052).boss(p2(P5), .0098, .0050).at(RKX, f().chamfer(.003, .001)); put(B, r, 'paintB', True, 2.0)
    K.pivot(r, P4, .0320, .0118, face='ano'); K.pivot(r, P5, .0247, .0078); r.both(M.bolt(X(P4, .0318), (1, 0, 0), .0066, h=.0016, hexr=.0036, kind='flat', seg=20), 'alloy', 1); r.both(M.rod(X(P3, .0340), X(P3, .0362), .0120, seg=20), 'steel', 1)
    return r


ARX = field((*Q1, .0278), (.046, .02, .0290), (.038, -.040, .0315), (*Q2, .0315))
def arm():
    """Alt kol: önde amortisörün alt mafsalında, sele borusunu iki yandan geçip arkada köprüyle birleşir."""
    a = M.Part('arm'); out = K.fil([hull((*Q1, .0140), (.0470, .0100, .0105)), hull((.0470, .0100, .0105), (*Q2, .0125))], .03)
    put(R(out, .0040, .0010).chamfer(.0045, .0018, to=2).pocket(hull((.0500, .0420, .0055), (.0400, -.0350, .0055)), .0016, 1.3).boss(p2(P1), .0105, .0048).boss(p2(P2), .0100, .0044).at(ARX, R(out, .0040, .0010).chamfer(.003, .001)), a, 'link', True, 2.2)
    R(poly((.0470, -.0400, .004), (.0440, -.0580, .005), (.0270, -.0600, .005), (.0290, -.0400, .004)), .0300, .0014).put(a, 'link', q=2)
    K.pivot(a, P1, .0326, .0092); return a


def _open(a): """Takoz ile kablo ağzı gölge düşürmez."""; return (*a[:2], a[2][~np.isin(a[3][a[2][:, 0]], [M.MATS.index(q) for q in ('rubber', 'dark')])], *a[3:])
OCCLUDERS = lambda P: dict.fromkeys(P, bake.Occluder([_open(p.arrays()) for p in P.values()]))
def FAR(P): """Uzak düzey kendi ağından gölgelenir: kaba köşe, yakın ağın içinde kalınca kapkara çıkar."""; return dict.fromkeys(P, {L_: bake.Occluder([_open(bake.level(p, L_)) for p in P.values()]) for L_ in (2, 3)})
PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock}
def _s(B, y, z, e): c, n = B.surf(*(B2 + V(y, z)), e); return F.vec(c)
_SB = R(STAY, SW, .0018).at(SX)
# ports ve exit: hortumun girdiği ve çıktığı yer; vites telsizdir (gear yok); caliper: arka kaliperin dingile göre açısı; shock: gövde üstte, hazne önde
META = {'ports': {k: [_s(BODY, *q), [q[2] * .35, .80, .45]] for k, q in PORT.items()}, 'exit': {'rear': ['stay', _s(_SB, *EXIT['rear']), [.12, .22, -.96]]},
        'caliper': 1.22, 'caliperBone': 'stay', 'post': {'r': .0157, 'top': F.vec(sp(YS + .0010)), 'dir': F.vec(SDIR)}, 'shock': {'body': 'P5', 'pig': 1}}
LOOK = {'paint': ('#a09daf', .36, .6, 1), 'paintB': ('#1d1e1c', .4, .3, 1), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
