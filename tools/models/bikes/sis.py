"""Zerone G4: 200 mm iniş bisikleti, boyasız parlatılmış alüminyum, 29/27.5. Kimliği: göbeğin yerinde siyah vites kutusu, sele borusunun dibindeki yüksek ana mil ve üstünden zincirin geçtiği
makara, arkada tek dişli; dümdüz üst boru, kutuya kıvrılan alt boru, üst borunun üstünde kısa takviyeli sele kütüğü, ortası pencereli dikme ve içinden öne yatan turuncu yay.
Arka üçgen: ana milden dingile dümdüz inen kalın kol ile altında ince maşa. Kenar çizgileri oyuncunun fotoğrafından çözüldü: kamera iki tekerin elipsinden bulundu, noktalar bisikletin
düzlemine indirildi (docs/devir/gorev-birebir.md). Ön üçgen jf/hidro.py borularıdır, dövme ve frezeli parçalar jf/kabartma.py kabartması. Dingil koldadır (P2 dingilin altında, önünde);
maşa, dikmenin içindeki kısa salıncağı iter."""
import numpy as np
import shapely
from jf import bake, hidroform as K, kalip as Q, marka, sdf as S, mesh as M, frame as F
from jf.frame import X
from jf.hidro import Hidro, kafa, kati, kaynak, silu
from jf.hidroform import V, collars, fil, post_ears, races, solid
from jf.kabartma import Relief as R
from parts import drive as D

ID = 'sis'; o = F.load(ID); b, h = o.b, o.h; P1, P2, P3, P4, P5, P6 = o.P1, o.P2, o.P3, o.P4, o.P5, o.P6
L = o.head; HR0, HR1 = .0300, .0268; B2 = o.bb[1:]; ax = o.axR; J = o.d['idler']; GER = o.d['tense']; CX = o.chainX; CAL = .54; STR = .0172
r2 = lambda p: p[1:] - B2; p2 = lambda p: (p[1], p[2]); w_ = lambda P: [(q[0] + B2[0], q[1] + B2[1]) for q in P]
poly = lambda *q: K.poly(*q, o=B2); sh = lambda q: (q[0] + B2[0], q[1] + B2[1], *q[2:]); field = lambda *q: K.field(*map(sh, q)); hull = lambda *q: K.hull(*map(sh, q)); chain = lambda *q: K.chain(*map(sh, q))
_1, _2, _3, _4, _5, _6, _a = (tuple(r2(q)) for q in (P1, P2, P3, P4, P5, P6, ax)); SHOCK = M.unit(P5 - P6)
MAST = lambda y: .010 - (y - .250) * .0606 / .164; sp = lambda y, x=0.0: b(y, MAST(y), x); SDIR = M.unit(V(0, .164, -.0606)); TOP = .4110  # sele borusunun ekseni, ağzı

# ---------------------------------------------------------------- borular (öndeki uçtan arkaya)
KAFA, KAFAT = kafa(o, HR0, HR1, (.0276, .0256, .0250), .0150, .0120)
ALT = Hidro([h(.0320, .002), b(.5320, .4300), b(.4960, .3860), b(.4500, .3590), b(.4000, .3340), b(.3130, .2900), b(.2260, .2480), b(.1560, .2140), b(.1130, .1830), b(.0850, .1420), b(.0670, .0980), b(.0510, .0500)],
            [(0, .0540), (.12, .0570), (.60, .0580), (1, .0600)], [(0, .0275), (.15, .0278), (.35, .0266), (.70, .0262), (.88, .0252), (1, .0240)], eu=2.9, kir=1.62, n=180)
UST = Hidro([h(.0900, -.002), b(.5280, .3595), b(.4270, .2180), b(.3200, .0690), b(.2530, -.0240)], [(0, .0460), (.20, .0420), (.80, .0400), (1, .0400)], [(0, .0205), (.15, .0180), (1, .0174)], eu=3.0, kir=1.64, n=130, flat=False)
SELE = Hidro([sp(TOP), sp(.3400), sp(.2820)], 2 * STR, STR, eu=2.0, n=60)


def slab(p, x, r=.0016): return S.slab(p, -x, x, r)


# ---------------------------------------------------------------- dövme ve frezeli parçalar
KASA = fil([hull((0, 0, .0425), (.0060, .0480, .0320)), hull((.0060, .0480, .0320), (.0330, .1220, .0165), (.0560, .1580, .0085)), hull((.0220, .0300, .0280), (.0440, .1000, .0120))], .012).difference(hull((*_3, .0175), (.0600, -.0560, .0195)))  # vites kutusunun yandan çizimi: arkada maşanın mafsalına yer açar, önde alt borunun dibine girer
KASA = KASA.buffer(-.004).buffer(.004)
CERC = [[(.2450, -.0210), (.2300, -.0085), (.2029, .0070), (.1423, .0199), (.0888, .0527), (.0560, .0880)], [(.2580, .0040), (.2420, .0220), (.2129, .0429), (.1418, .0599), (.0777, .0927), (.0560, .1150)]]  # dikmenin arka ve ön kenarı
DIK = fil([shapely.Polygon(np.vstack([Q.curve2(w_(CERC[0]), 60), Q.curve2(w_(CERC[1]), 60)[::-1]])).buffer(0), hull((*_1, .0215), (.2260, -.0060, .0160))], .012)
_yol = [tuple((np.array(a) + c) / 2) for a, c in zip(Q.curve2(CERC[0], 60), Q.curve2(CERC[1], 60))]; PENCERE = Q.band(w_(_yol[17:44]), .0112).buffer(-.005).buffer(.005)  # içinden yayın göründüğü yarık
UC = shapely.unary_union([DIK.intersection(poly((.2340, -.2, 0), (.2340, .2, 0), (.4, .2, 0), (.4, -.2, 0))), DIK.intersection(poly((.0920, -.2, 0), (.0920, .2, 0), (0, .2, 0), (0, -.2, 0)))])  # iki yanağı bağlayan dolu uçlar
TASI = fil([hull((*_4, .0185), (.1180, .0260, .0120)), hull((.1180, .0260, .0120), (.0720, .0580, .0130)), hull((*_4, .0160), (.0560, .0360, .0130))], .014)  # salıncağın yatağı
KULAK = fil([hull((*_6, .0145), (.2100, .2160, .0085)), hull((*_6, .0145), (.2980, .2640, .0085)), hull((.2100, .2160, .0085), (.2980, .2640, .0085))], .010).difference(poly((.2475, .2210, .004), (.2690, .2400, .004), (.2280, .2290, .004))); GOZ = K.hull((*P6[1:], .0180), (*(P6 + SHOCK * .080)[1:], .0300))
TAKVIYE = fil([poly((TOP - .0300, MAST(TOP - .03) + .006, 0), (.3710, .0020, .02), (.3430, .0460, .02), (.3350, .0720, 0), (.3100, .0520, 0), (.2900, -.0020, 0), (.3200, -.0120, 0))], .004)  # sele kütüğünün önündeki takviye
KASAB = S.union(slab(KASA, .0350, .0045), slab(KASA.buffer(-.0085), .0372, .0020), S.cyl(X(o.bb, -.0425), X(o.bb, .0425), .0235, round_=.0012), k=.0012)
YANAK = S.cut(slab(DIK, .0425, .0026), S.inter(S.slab(DIK.buffer(.01).difference(UC), -.0350, .0350, .0030), S.slab(DIK.buffer(.02), -.05, .05)), S.slab(PENCERE, -.06, .06, .0010), k=.0014)
YUVA = S.cut(S.union(slab(TASI, .0150, .0022), S.cyl(X(P4, -.0190), X(P4, .0190), .0180, round_=.0014), k=.0030), slab(KASA, .0376, .0030), k=.0010)
LUG = S.cut(slab(KULAK, .0245, .0024), S.slab(GOZ, -.0163, .0163, .0010), S.cyl(P6 + SHOCK * .0175, P6 + SHOCK * .1200, .0320, round_=.0050), k=.0012); KAMA = S.cut(slab(TAKVIYE, .0118, .0030), *[S.slab(TAKVIYE.buffer(-.0085).buffer(.0015), *q, .0004) for q in ((.0086, .05), (-.05, -.0086))], k=.0010)


def govde(f):
    """Ön üçgen: iki hidroform boru, kafa, sele kütüğü ile takviyesi, pencereli dikme, salıncağın yatağı ve amortisörün kulağı."""
    kovan = S.cyl(h(-.05), h(L + .05), .0195); kasa = slab(KASA, .0376, .0030)
    f.add(kati(S.cut(S.union(S.cut(ALT, kovan), S.cut(UST, kovan), k=.0009), kasa, S.slab(GOZ, -.0163, .0163, .0010), k=.0004), .0019, half=True), 'paint'); f.add(kati(KAFAT, .0019, half=True), 'paint')
    f.add(kati(S.cut(S.union(SELE, KAMA, k=.006), S.cyl(sp(TOP - .0110), sp(.4400), .0156), k=.0004), .0017, half=True), 'paint'); f.add(kati(S.cut(YANAK, kasa), .0016, half=True), 'paint'); f.add(kati(YUVA, .0016, half=True), 'paint'); f.add(kati(LUG, .0014, half=True), 'paint')


def dikis(f):
    """Açıkta duran iri TIG dikişleri: çıplak alüminyumda gövdenin süsü."""
    for A, B in ((ALT, KAFA), (UST, KAFA), (UST, ALT), (UST, S.union(SELE, KAMA, k=.006)), (YANAK, UST), (YANAK, ALT), (LUG, ALT)):
        for keep, q in ((2, {}), (6, {'pitch': .0120, 'kesit': 4})):  # oyunda damlalar seyrek
            w = kaynak(A, B, **{'r': .0036, 'pitch': .0050, 'lift': .0004, 'dalga': .38, **q})
            if w: f.add(w, 'weld', keep)


def kutu(f):
    """Vites kutusu: döküm gövde, çevresinde cıvatalar, yan kapakta künye, altta taş siperi ile tahliye tapası."""
    f.add(kati(KASAB, .0022, half=True), 'ano'); r = KASA.buffer(-.0042); r = max(r.geoms, key=lambda q: q.area) if hasattr(r, 'geoms') else r; n = 9
    for i in range(n):
        q = r.exterior.interpolate((i + .35) / n, normalized=True); c = V(0, q.x, q.y)
        for e in (1, -1): f.add(M.bolt(X(c, e * .0348), (e, 0, 0), .0034, h=.0026, kind='dome', seg=12), 'steel', 1)
    for e in (1, -1): f.add(M.ring(X(o.bb, e * .0420), X(o.bb, e * .0436), .0205, .0150, 36, .0003), 'alloy', 1)
    f.add(M.plate(marka.mark('g4', .0130), .0370, .0378, bevel=.0002, R=np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float).T, o=b(.0040, .0800)), 'alloy', 2)
    siper = lambda t: S.cut(slab(KASA.buffer(t), .0300, .0030), slab(KASA.buffer(-.0010), .05), S.slab(poly((-.0060, -.2, 0), (-.0060, .0900, 0), (.0100, .1450, 0), (.0100, .3, 0), (.3, .3, 0), (.3, -.2, 0)), -.05, .05), k=.0008); f.add(solid(siper(.0032), .0014, half=True), 'rubber')


def makara(f, c, r, T, x0, bore, mat):
    """Zincir makarası: dişli halka, pencereli göbek, göbek mili ile kapağı."""
    x = -CX; th = np.arange(T * 10) / (T * 10) * 2 * np.pi; k = np.cos(th * T); rr = r + np.where(k > 0, .0030 * np.abs(k) ** .8, -.0036 * np.abs(k) ** .55); g = shapely.Polygon(np.stack([c[1] + rr * np.sin(th), c[2] + rr * np.cos(th)], 1))
    n = 6 if r > .03 else 5; win = shapely.unary_union([F.hull2([(c + [0, r * .50 * np.sin(a), r * .50 * np.cos(a)], r * .11), (c + [0, r * .60 * np.sin(a), r * .60 * np.cos(a)], r * .14)], 4) for a in np.arange(n) / n * 2 * np.pi])
    f.add(M.plate(g.difference(F.disc2(c, r * .74)), x - .0011, x + .0011, .0003), mat); f.add(M.plate(F.disc2(c, r * .76).difference(win), x - .0022, x + .0022, .0006), 'ano', 1)
    f.add(M.rod(X(c, x0), X(c, x - .0040), bore, seg=24), 'ano', 3); f.add(M.bolt(X(c, x - .0040), (-1, 0, 0), bore * .92, h=.0026, hexr=bore * .36, kind='dome', seg=22), 'steel', 1)


def kilavuz(f):
    """Ana mildeki makara, boş kolu maşaların arasına kaldıran küçük makara ve ikisini taşıyan siyah levha."""
    c = V(0, *GER['p']); makara(f, P1, J['r'], 18, -.0350, .0110, 'ano'); makara(f, c, GER['r'], 12, -.0420, .0066, 'ano'); g = tuple(r2(c))
    p = fil([hull((*g, .0130), (.1330, -.0040, .0110)), hull((.1330, -.0040, .0110), (.1580, .0220, .0110)), hull((.1330, -.0040, .0110), (.1010, .0560, .0090))], .012).difference(shapely.unary_union([hull((.1250, -.0260, .0045), (.1300, -.0120, .0045)), hull((.1420, .0060, .0040), (.1490, .0130, .0040))]))
    f.add(M.plate(p, -.0468, -.0428, .0010), 'ano', 3)
    k = fil([hull((*_1, .0290), (*_1, .0290)), hull((*g, .0180), (*g, .0180)), hull((*_1, .0150), (*g, .0140))], .030); k = k.difference(shapely.unary_union([hull((*_1, .0085)), hull((.1500, -.0400, .0042), (.1620, -.0360, .0046)), *[hull((*(V(*_1) + .0205 * V(np.sin(a), np.cos(a))), .0046)) for a in np.radians((20, 80, 140, 320))]]))
    f.add(M.plate(k, -.0652, -.0624, .0009), 'ano')  # zincirin dışındaki siyah kapak
    f.add(M.bolt(X(P1, -.0650), (-1, 0, 0), .0112, h=.0016, hexr=.0040, kind='flat', seg=26), 'steel', 1); f.add(M.bolt(X(c, -.0650), (-1, 0, 0), .0068, h=.0014, hexr=.0026, kind='flat', seg=20), 'steel', 1)
    for q in ((.1580, .0220), (.1010, .0560)): f.add(M.bolt(X(b(*q), -.0466), (-1, 0, 0), .0044, h=.0026, kind='cap', seg=14), 'steel', 1)
    f.add(M.bolt(X(P1, .0424), (1, 0, 0), .0100, h=.0016, kind='flat', seg=22), 'steel', 2)


def karin(f):
    """Alt borunun karnındaki siyah koruma."""
    LA = np.linspace(.12, .86, 48); A = np.radians(np.linspace(58, 122, 9)); P = np.array([[ALT.surf(t, a, .0026) for a in A] for t in LA]); Z = np.array([[ALT.surf(t, a, -.0008) for a in A] for t in LA])
    def grid(P, flip): m, n = P.shape[:2]; i, j = (g.ravel() for g in np.meshgrid(np.arange(m - 1), np.arange(n - 1), indexing='ij')); q = lambda a, c: a * n + c; return np.concatenate([np.stack([q(i, j), q(i + 1, j), q(i + 1, j + 1)], 1), np.stack([q(i, j), q(i + 1, j + 1), q(i, j + 1)], 1)])
    t = grid(P, 0); v = P.reshape(-1, 3); n = M.unit(S.grad(ALT, v)); e = np.einsum('ij,ij->i', np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), n[t[:, 0]]).sum(); f.add((v, n, t if e > 0 else t[:, ::-1]), 'rubber')
    rim = lambda G: np.concatenate([G[0], G[1:, -1], G[-1, ::-1][1:], G[::-1][1:, 0]]); a, z = rim(P), rim(Z); m = len(a); i = np.arange(m - 1); v = np.vstack([a, z]); c = P.reshape(-1, 3).mean(0); t = np.concatenate([np.stack([i, i + 1, m + i + 1], 1), np.stack([i, m + i + 1, m + i], 1)])
    d = np.gradient(a, axis=0); n = M.unit(np.cross(d, S.grad(ALT, a))); n = np.vstack([n, n]); n *= np.sign(np.einsum('ij,ij->i', n, v - c))[:, None]; e = np.einsum('ij,ij->i', np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]), n[t[:, 0]]); t[e < 0] = t[e < 0][:, ::-1]; f.add((v, n, t), 'rubber', 2)


ONU = S.union(ALT, UST, KAFAT, k=.001)
def yuz(y, z, e):
    """Ön üçgenin yan yüzünde (göbeğe göre) y, z noktası ile normali."""
    x = np.linspace(.07, 0, 700); q = np.column_stack([x, np.full(700, y + B2[0]), np.full(700, z + B2[1])]); c = q[max(int(np.argmax(ONU.fn(q) < 0)) - 1, 0)]; n = M.unit(S.grad(ONU, c[None])[0]); return c * [e, 1, 1], n * [e, 1, 1]


PORT = {'rear': yuz(.5600, .4450, 1), 'gear': yuz(.5600, .4450, -1)}  # hortumların kadroya girdiği noktalar


def agiz(p, govde, y, z, d, L_=.0200, w=.0068, yan=(1, -1)):
    """Hortumların gövdeye girdiği eğik oval ağız: yüzeyi izleyen siyah lastik, ortasında koyu yarık."""
    d = M.unit(V(*d)); oval = lambda k, g: K.hull((*(V(y, z) + B2 - d * (L_ - g)), g), (*(V(y, z) + B2 + d * (L_ - g)), g)).buffer(k)
    for e in yan:
        for t, k, mat in ((.0017, 0, 'rubber'), (.0021, -.0036, 'dark')):
            zon = oval(k, w); f = S.S(lambda q, t=t: govde.fn(q) - t, [0, zon.bounds[0] - .004, zon.bounds[1] - .004], [.05, zon.bounds[2] + .004, zon.bounds[3] + .004]); m = solid(S.cut(S.inter(f, S.slab(zon, .004, .06, .0008), k=.0010), govde.grow(-.0008), k=.0003), .0009)
            p.add(m if e > 0 else (m[0] * [-1, 1, 1], m[1] * [-1, 1, 1], m[2][:, ::-1]), mat, 3 if mat == 'rubber' else 2)


def frame():
    """Ana kadro."""
    f = M.Part('frame'); govde(f); dikis(f); kutu(f); kilavuz(f); karin(f); collars(f, o, HR0, HR1); F.headset(f, o, HR0, HR1, 'ano'); races(f, P4, .0189, .0196, .0150)
    for e in (1, -1): f.add(M.bolt(X(P6, e * .0242), (e, 0, 0), .0084, h=.0026, kind='dome', seg=18), 'steel', 3)
    K.clamp(f, sp(TOP - .0125), sp(TOP + .0010), STR, .0042, side=-1)
    agiz(f, ONU, .5540, .4370, (.030, .042), .0240, .0062)
    s = shapely.Polygon([(-.0098, .0120), (.0098, .0120), (.0098, .0066), (-.0020, -.0066), (.0098, -.0066), (.0098, -.0120), (-.0098, -.0120), (-.0098, -.0066), (.0020, .0066), (-.0098, .0066)])
    K.badge(f, o, S.cyl(h(0), h(L), HR0 - .0024), L * .50, shapely.Polygon([(-.0150, .0125), (0, .0230), (.0150, .0125), (.0150, -.0125), (0, -.0230), (-.0150, -.0125)]).buffer(-.002).buffer(.002), s, 'ano', 'alloy'); return f


# ---------------------------------------------------------------- arka
_cu = M.unit(V(*_a) - V(*_1)); _cn = V(-_cu[1], _cu[0]) * np.sign(-_cu[1]); LC = np.linalg.norm(V(*_a) - V(*_1)); cs = lambda t, n=0.0: tuple(V(*_1) + _cu * t * LC + _cn * n)  # kol boyu, n yukarı
CSP = fil([hull((*_1, .0215), (*cs(.12), .0200)), hull((*cs(.12), .0200), (*cs(.90, .0010), .0175)), hull((*cs(.86, .0010), .0175), (*_a, .0195)), hull((*_a, .0190), (*_2, .0165)), hull((*_2, .0150), (*cs(.86, -.006), .0080))], .012)
_c = lambda t, v: (*cs(t), v)
CSX = field(_c(0, .0476), _c(.10, .0478), _c(.20, .0560), _c(.34, .0648), _c(.50, .0716), _c(.70, .0776), _c(.88, .0816), _c(1, .0824), (*_2, .0822)); CSW = field(_c(0, .0040), _c(.10, .0042), _c(.20, .0078), _c(.34, .0092), _c(.50, .0090), _c(.70, .0072), _c(.88, .0050), _c(1, .0046), (*_2, .0044))
HOSE = b(*cs(.42, .0190), .0640)


def put(B, p, mat, both=False, q=1.6, q0=1.8):
    """Kabartmayı dört düzeyde ekler; oyunun yakın düzeyi vitrinden q kadar kaba kurulur."""
    B.put(p, mat, both, (0,), q0); B.put(p, mat, both, (1, 2, 3), q)


def arm():
    """Kol: ana milden dingile dümdüz inen kalın kutu profil, dingil ile maşa mafsalını taşıyan işlenmiş uç. Fren ayağı buradadır."""
    a = M.Part('arm'); hat = [V(*cs(t, .0030)) + B2 for t in (.10, .90)]; mk = lambda: R(CSP, CSW, .0016).ridge(*hat, .16, .16).chamfer(.0070, .0028, to=2)
    put(mk().boss(p2(ax), .0150, .0052).boss(p2(P2), .0125, .0050).at(CSX, mk()), a, 'paint', True)
    br = S.Tube([b(*cs(.105), 0), b(*cs(.107), .030), b(*cs(.118), .0480)], [(0, .024), (1, .030)], [(0, .0200), (1, .0260)], 3.0, n=40, up=(0, 1, 0), flat=False); a.add(solid(br.mirror(), .0015, half=True), 'paint')  # köprü
    c, u, t = post_ears(o, CAL); x = c[0][0]; ribs = fil([F.hull2([(c[0] - u * .0100, .0068), (b(*cs(.735, -.006)), .0085)]), F.hull2([(c[1] - u * .0060, .0064), (b(*cs(.92, -.012)), .0095)]), F.chain2([(c[1] - u * .0080, .0045), ((c[0] + c[1]) / 2 - u * .0170, .0050), (c[0] - u * .0110, .0055)])], .0050)
    s = S.cut(S.union(S.slab(ribs, x - .0066, x + .0120, .0016), *[S.cyl(q - u * k_, q, .0078, round_=.0007) for q, k_ in zip(c, (.016, .012))], k=.003), *[S.cyl(q - u * .012, q + u * .01, .0031) for q in c], k=.0004); a.add(solid(s, .0012), 'paint')
    K.grommet(a, HOSE, V(0, *_cn), V(0, *_cu)); K.pivot(a, P1, .0516, .0155, both=False); races(a, P1, .0426, .0434, .0150); K.pivot(a, P2, .0872, .0100)
    a.add(M.rod(X(ax, -.0885), X(ax, .0880), .0060, seg=16), 'steel'); a.add(M.bolt(X(ax, .0876), (1, 0, 0), .0112, h=.0030, hexr=.0036, kind='dome'), 'ano'); a.add(M.bolt(X(ax, -.0876), (-1, 0, 0), .0112, h=.0022, hexr=.0040, kind='flat'), 'ano')
    kap = fil([shapely.Polygon([V(*cs(*q)) + B2 for q in ((-.02, .024), (.05, .037), (.15, .045), (.30, .041), (.385, .032), (.385, .025), (.12, .0245), (.07, .008), (.02, .004))]).buffer(-.004).buffer(.004), hull((*_1, .0260))], .014)
    a.add(solid(S.cut(S.slab(kap, -.0700, -.0470, .0016), S.slab(shapely.unary_union([kap.buffer(-.0028), hull((*_1, .0232)), shapely.Polygon([V(*cs(*q)) + B2 for q in ((-.01, .010), (.36, .029), (.36, .015), (-.01, -.010))])]), -.0672, -.02), k=.0006), .0013), 'plastic')  # kolla birlikte dönen kayış siperi: makarayı üstten örter
    a.add(M.bolt(X(P1, -.0700), (-1, 0, 0), .0100, h=.0018, hexr=.0040, kind='flat', seg=24), 'steel', 1)
    face = mk(); T = .0018; zone = shapely.Polygon([V(*cs(*q)) + B2 for q in ((.22, .06), (.22, .014), (.24, .010), (.80, .010), (.82, .014), (.82, .06))]).buffer(-.003).buffer(.003)
    R(CSP.buffer(T).intersection(zone), lambda y, z: face.half(y, z) + T, .0010).at(lambda y, z: -CSX(y, z)).put(a, 'rubber', q=1.8); return a  # zincirin altındaki koruma


SSM = [_3, (.0500, -.0420), (.0580, -.0680), (.0560, -.0917), (.0296, -.1935), (.0035, -.2953), (-.0215, -.3700), _2]  # maşanın ekseni: önde siyah levhanın arkasında mafsala kıvrılır
SSP = fil([Q.band(Q.curve2(w_(SSM), 120), [(0, .0124), (.12, .0120), (.8, .0118), (1, .0140)]), hull((*_3, .0132)), hull((*_2, .0150))], .012)
DSX = field((*_3, .0350), (.0500, -.0420, .0396), (.0580, -.0680, .0440), (.0616, -.0917, .0456), (.0490, -.1400, .0530), (.0352, -.1935, .0630), (.0160, -.2680, .0762), (.0089, -.2953, .0815), (-.0100, -.3450, .0890), (*_2, .0926)); DSW = field((*_3, .0044), (.0500, -.0420, .0048), (.0580, -.0680, .0050), (.0616, -.0917, .0056), (.0352, -.1935, .0068), (.0089, -.2953, .0062), (*_2, .0042))


def stay():
    """Maşa: kolun altında dingilin altından öne gelen ince çubuk; ucunda salıncağı iter."""
    s = M.Part('stay'); mk = lambda: R(SSP, DSW, .0014).chamfer(.0060, .0026, to=2)
    put(mk().boss(p2(P3), .0112, .0050).boss(p2(P2), .0130, .0050).at(DSX, mk()), s, 'paint', True)
    K.pivot(s, P3, .0400, .0098); K.pivot(s, P2, .0966, .0108); s.both(M.rod(X(P3, .0290), X(P3, .0310), .0080, seg=20), 'steel', 1); s.both(M.rod(X(P2, .0866), X(P2, .0886), .0090, seg=20), 'ano', 1); return s


RKX = field((*_4, .0246), (*_5, .0246), (*_3, .0246))
RKP = fil([hull((*_4, .0195), (*_3, .0125)), hull((*_4, .0195), (*_5, .0145))], .020)


def rock():
    """Salıncak: dikmenin içinde duran kısa frezeli plaka; maşa alttan iter, üst ucu yayı bastırır."""
    r = M.Part('rock'); near = lambda q, d: hull((*q, d)); win = K.inset(RKP, .0068, .0026, near(_4, .0215), near(_5, .0170), near(_3, .0165))
    g = R(RKP, .0048, .0010).chamfer(.0030, .0024, to=2); g = g.pocket(max(win.geoms, key=lambda q: q.area) if hasattr(win, 'geoms') else win, .0034, 1.5) if win.area > 2e-5 else g; put(g.at(RKX), r, 'paint', True, 2.6, 2.0)
    r.add(M.rod(X(P3, -.0200), X(P3, .0200), .0090, seg=22), 'ano', 3); K.pivot(r, P4, .0294, .0150); K.pivot(r, P5, .0294, .0100); r.both(M.rod(X(P5, .0146), X(P5, .0204), .0100, seg=22), 'ano', 3); return r


# ---------------------------------------------------------------- aktarma (dişlinin kendi merkezine göre)
def ring_sis():
    """28 dişli ayna: beş eğik kol, kilit bilezikli."""
    r = D.toothR(28); return D.lockring(D.sprocket('ring_sis', 28, D.spokes(5, .0290, r - .0095, .0044, 16, .0026)))


def cog_sis():
    """Tek arka dişli, 25 diş: altı kolu boşaltılmış."""
    return D.single('cog_sis', 25, .0215, wins=D.spokes(6, .0240, D.toothR(25) - .0090, .0032, 14, .0022))


TASLAK = lambda: [(silu(ALT), lambda y, z: y * 0, (255, 0, 0, 255)), (silu(UST), lambda y, z: y * 0, (255, 0, 0, 255)), (TAKVIYE, lambda y, z: y * 0, (255, 120, 0, 255)), (DIK, lambda y, z: y * 0 - .0425, (255, 0, 0, 255)), (PENCERE, lambda y, z: y * 0 - .0425, (255, 120, 0, 255)), (KASA, lambda y, z: y * 0 - .035, (0, 200, 255, 255)),
                  (CSP, lambda y, z: -CSX(y, z), (0, 0, 255, 255)), (SSP, lambda y, z: -DSX(y, z), (0, 120, 0, 255)), (RKP, lambda y, z: y * 0 - .0246, (160, 0, 200, 255)), (KULAK, lambda y, z: y * 0 - .0245, (255, 0, 0, 255))]  # fotoğrafın üstüne düşürülen çizgiler
BAKE = {'scale': 1.35}
PARTS = {'frame': frame, 'arm': arm, 'stay': stay, 'rock': rock, 'ring_sis': ring_sis, 'cog_sis': cog_sis}; SETS = ('frame', 'arm', 'stay', 'rock')
def _open(a): """Lastik ve koyu parçalar parlak yüzde leke bırakmasın diye gölgeye katılmaz."""; return (*a[:2], a[2][~np.isin(a[3][a[2][:, 0]], [M.MATS.index(q) for q in ('rubber', 'dark')])], *a[3:])
OCCLUDERS = lambda P: {n: bake.Occluder([_open(P[q].arrays()) for q in SETS if q in P]) if n in SETS else bake.Occluder([P[n]]) for n in P}
def FAR(P): """Uzak düzey kendi ağından gölgelenir."""; far = {L_: bake.Occluder([_open(bake.level(P[q], L_)) for q in SETS if q in P]) for L_ in (2, 3)}; return {n: far if n in SETS else bake.far_occluders([P[n]]) for n in P}
META = {'ports': {k: [F.vec(p), F.vec([n[0] * .8, .1, .6])] for k, (p, n) in PORT.items()}, 'exit': {'rear': ['arm', F.vec(HOSE), [.10, .55, -.75]]}, 'caliper': CAL, 'caliperBone': 'arm', 'post': {'r': .0154, 'top': F.vec(sp(TOP + .0010)), 'dir': F.vec(SDIR)}, 'shock': {'body': 'P6', 'pig': -1}}
LOOK = {'paint': ('#c9ccce', .3, .9, .3), 'paintB': ('#141517', .4, 0, 1), 'weld': ('#b4b7ba', .36, .9, .1), 'anoC': ('#1a1b1e', .32, .85, 0)}
VIEWS = lambda: F.side_views(o)
