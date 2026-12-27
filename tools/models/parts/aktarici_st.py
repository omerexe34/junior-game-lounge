"""Dükkânın Stram ve Shimada aktarıcıları: eagle (12 vites, telli), gxdh (kısa DH), trans (telsiz, dingile cıvatalı); deora (12 vites, uzun kafes), saynt (kısa DH). Çevre çizgileri gerçeklerinin yandan görünüşünden ölçülmüştür: nokta listeleri o ölçünün
birimindedir (x öne, y aşağı) ve `Olcu` ile dingil çerçevesine taşınır. Gövde kulağa asılıdır; kafes kavrama milinin (C) çevresinde döner, üst makara milden ayrıdır (yatay paralelkenarın imzası).
x = 0 zincir düzlemi, −x dışarı; derinlikler mm olarak dışa doğru verilir."""
import math
import numpy as np
import shapely
import shapely.affinity
from jf import frame as F, mesh as M, sdf as S
from parts import drive as D

X3, UX, P2 = D.X3, D.UX, D.P2
XI = .0098  # gövdenin içe bakan yüzü kafesin dış levhasının önünde biter


def yumusat(P, aci=38, n=5):
    """Kapalı çizginin hafif dönüşlerini eğriye çevirir; aci dereceden keskin köşeler köşe kalır."""
    P = np.array(P, float); m = len(P); d = M.unit(np.roll(P, -1, 0) - P); don = np.degrees(np.arccos(np.clip((d * np.roll(d, 1, 0)).sum(1), -1, 1))); out = []
    L = np.linalg.norm(np.roll(P, -1, 0) - P, axis=1); t = M.unit(d + np.roll(d, 1, 0))  # köşede iki kenarın ortası
    for i in range(m):
        j = (i + 1) % m; a = t[i] if don[i] < aci else d[i]; b = t[j] if don[j] < aci else d[i]; u = np.linspace(0, 1, n, endpoint=False)[:, None]; h = L[i]
        out.append((2 * u**3 - 3 * u**2 + 1) * P[i] + (u**3 - 2 * u**2 + u) * h * a + (-2 * u**3 + 3 * u**2) * P[j] + (u**3 - u**2) * h * b)
    return np.vstack(out)


def disa(prof, x, c, seg): """Dış yüzdeki dönel parça: profil dıştan ortaya, h negatifse dışarı."""; return M.lathe([(r, -h) for r, h in prof], X3(x, c), -UX, seg)


class Olcu:
    """Ölçü çerçevesi -> (y, z). a -> A ve b -> B noktalarını birbirine oturtan benzerlik (döner, büyür); üçüncü çift verilirse makaralar da tam yerine otursun diye afin."""
    def __init__(self, *cift):
        P = np.array([[q[0], -q[1]] for q, _ in cift], float); Q = np.array([[k[1], k[0]] for _, k in cift], float)  # ikisi de (öne, yukarı)
        if len(cift) == 2: z = lambda v: complex(*v); r = (z(Q[1]) - z(Q[0])) / (z(P[1]) - z(P[0])); self.A = np.array([[r.real, -r.imag], [r.imag, r.real]])
        else: self.A = np.linalg.solve((P[1:] - P[0]), (Q[1:] - Q[0])).T
        self.b = Q[0] - self.A @ P[0]; self.s = math.sqrt(abs(np.linalg.det(self.A)))

    def __call__(self, x, y): u = self.A @ [x, -y] + self.b; return float(u[1]), float(u[0])
    def ters(self, y, z): """(y, z) dizileri -> ölçü çerçevesi"""; u = np.linalg.solve(self.A, np.stack([z - self.b[0], y - self.b[1]])); return u[0], -u[1]
    def cok(self, *q, r=0.0, ic=None): g = shapely.Polygon(yumusat([self(*k) for k in q])).buffer(0); return D.round_(g, r, r if ic is None else ic) if r or ic else g
    def zincir(self, *q): """[(x, y, yarıçap)] yuvarlak uçlu şerit"""; return F.chain2([(X3(0, self(x, y)), r * self.s) for x, y, r in q])
    def daire(self, x, y, r): return shapely.Point(*self(x, y)).buffer(r * self.s, quad_segs=20)


def yuz(o, *duz):
    """Dış yüzün derinliği (m): her düzlem [(x, y, mm) * 3] ya da tek sayı; en alçakları birleşir, aralarında kırık çizgi kalır."""
    K = []
    for d in duz:
        if np.isscalar(d): K.append((0, 0, d * .001))
        else: A = np.array([[x, y, 1.] for x, y, _ in d]); K.append(tuple(np.linalg.solve(A, np.array([k for *_, k in d]) * .001)))
    def f(y, z):
        X, Y = o.ters(y, z); e = K[0][0] * X + K[0][1] * Y + K[0][2]
        for a, b, c in K[1:]: e = S.smin(e, a * X + b * Y + c, .0004)
        return e
    f.en = max(max(k for *_, k in d) if not np.isscalar(d) else d for d in duz) * .001 + .004; return f


def dovme(g, ic, dis, bo=(.0016, 45), bi=(.0008, 45), k=.0006):
    """Çevresi g, iç yüzü `ic` (m), dış yüzü `dis` (yuz) olan, kenarı pahlı parça."""
    A = D.Flat(g); wo, ao = bo; wi, ai = bi; so, co, si, ci = math.sin(math.radians(ao)), math.cos(math.radians(ao)), math.sin(math.radians(ai)), math.cos(math.radians(ai)); a, b, c, d = g.bounds
    def fn(p):
        t = -p[:, 0]; e = A(p[:, 1], p[:, 2]); u = t - dis(p[:, 1], p[:, 2]); v = ic - t; q = D.smax(e, u, k); q = D.smax(q, u * co + (e + wo) * so, k); return D.smax(D.smax(q, v, k), v * ci + (e + wi) * si, k)
    return S.S(fn, [-dis.en, a, b], [-ic + .001, c, d])


def cep(g, dis, derin, egim=20, k=.0005):
    """Dış yüze frezelenen cep; tabanı yüzü izler."""
    A = D.Flat(g); s, c = math.sin(math.radians(egim)), math.cos(math.radians(egim)); a, b, e, d = g.bounds
    def fn(p): t = -p[:, 0]; h = dis(p[:, 1], p[:, 2]); return D.smax(A(p[:, 1], p[:, 2]) * c - (t - h) * s, h - derin - t, k)
    return S.S(fn, [-dis.en - .01, a - .004, b - .004], [0, e + .004, d + .004])


def delik(g): a, b, c, d = g.bounds; return S.slab(g, -.08, .02, 0.0)


def levha(p, g, W, x0, x1, mat, pah=.0012, ek=None):
    """Kafes levhası: vitrinde geniş pahlı katı, oyunda seyrek levha."""
    Wu = shapely.unary_union(W) if W else shapely.Polygon(); f = lambda y, z: np.full(np.shape(y), -x0); f.en = -x0 + .002; s = dovme(g.difference(Wu), -x1, f, (pah, 45), (.0004, 45), .0004)
    p.put(M.solid(S.cut(s, *ek, k=.0004) if ek else s, .0007), mat, '0')
    for q, (a, st, h) in enumerate(((.0003, .010, .0003), (.0010, .014, .0012))): p.fix(D.sheet(D.dotted(shapely.Polygon(g.simplify(a).exterior), st).difference(Wu.simplify(h)), x0, x1, *((.0005, 0) if not q else ())), mat, q + 1)
    p.fix(D.sheet(g.simplify(.0025), x0, x1), mat, 3)


def makara(p, c, T, kol=0):
    """kol: geniş kollu makara (telsiz takımın alt makarası gibi), yoksa parts/drive.py'nin deliklisi."""
    if not kol: return D.pulley(p, c, T, 6)
    R = D.toothR(T); C = X3(0, c); web = shapely.unary_union([D.round_(shapely.Polygon([P2(R - .0048, a + e) for e in np.linspace(9, 360 / kol - 9, 7)] + [P2(R * .42, a + e + 14) for e in (360 / kol - 22, 8)]), .0010) for a in np.arange(kol) * 360 / kol])
    p.fix(M.move(D.sheet(D.gear(T, .0027, (.0022,), 0, 3).difference(web.simplify(.0001)), -.0013, .0013), C), 'plastic', 0); p.fix(M.move(D.sheet(D.saw(T, .0024, .0034, .0011).difference(web.simplify(.0005)), -.0012, .0012), C), 'plastic', 1)
    p.put(M.lathe([(0, -.0064), (.0046, -.0064), (.0046, -.0040), (.0080, -.0034), (R * .40, -.0020), (R * .40, .0020), (.0080, .0034), (.0046, .0040), (.0046, .0064), (0, .0064)], C, UX, 15), 'ano', '0', k=1.); p.put(M.lathe([(.0046, -.0064), (.0070, -.0026), (.0070, .0026), (.0046, .0064)], C, UX, 9), 'ano', '1', k=.5)
    for lv, seg in (('2', 9), ('3', 6)): p.put(M.lathe([(0, -.0030), (R + .0006, -.0014), (R + .0006, .0014), (0, .0030)], C, UX, seg), 'plastic', lv, k=.3)


# ---------------------------------------------------------------- yerleşim: H kulak, C kavrama mili, J0 J1 makaralar (y, z; dingile göre)
def yer(H, C, HC, CJ0, CJ1, mm, don):
    """Kafesin ölçüsünü (öne, aşağı; birim) mm'ye çevirip don derece öne döndürür: zincir takılıyken kafes gerilir. -> C, J0, J1"""
    c, s = math.cos(math.radians(don)), math.sin(math.radians(don)); C = C or (H[0] - HC[1] / mm * .001, H[1] + HC[0] / mm * .001)
    q = lambda v: (round(C[0] + (v[0] * s - v[1] * c) / mm * .001, 5), round(C[1] + (v[0] * c + v[1] * s) / mm * .001, 5)); return tuple(round(k, 5) for k in C), q(CJ0), q(CJ1)


KULAK = (-.027, .010)
def _yer():
    e = yer(KULAK, None, (281, 482), (326 - 657, 470 - 545), (257 - 657, 1000 - 545), 5.37, 21)
    g = yer(KULAK, None, (279, 427), (438 - 570, 303 - 497), (254 - 570, 667 - 497), 4.9, 44)
    t = yer((0, 0), None, (349, 540), (337 - 610, 565 - 616), (337 - 610, 1028 - 616), 4.85, 13)
    # Shimada: H-C kısa tarafı dik inen duruştan (44 öne, 79 aşağı); saynt'ın gövdesi 0,86'sı, kafesi kısadır
    d = yer(KULAK, None, (44, 79), (0, 0), (0, 0), 1., 0)[0]; d = yer(KULAK, d, None, (650 - 812, 330 - 392), (548 - 812, 752 - 392), 4.69, 25); k = yer(KULAK, None, (38, 68), (0, 0), (0, 0), 1., 0)[0]; k = yer(KULAK, k, None, (650 - 812, 330 - 392), (626 - 812, 630 - 392), 4.69, 27)
    return {'deora': dict(H=KULAK, C=d[0], J0=d[1], J1=d[2], T=(13, 13)), 'saynt': dict(H=KULAK, C=k[0], J0=k[1], J1=k[2], T=(13, 13)), 'eagle': dict(H=KULAK, C=e[0], J0=e[1], J1=e[2], T=(12, 14)), 'gxdh': dict(H=KULAK, C=g[0], J0=g[1], J1=g[2], T=(12, 12)), 'trans': dict(H=(0, 0), C=t[0], J0=t[1], J1=t[2], T=(12, 16))}


ST = _yer()
OL = {'deora': ((525, 85), (812, 392), (650, 330), (548, 752)), 'saynt': ((525, 85), (812, 392), (650, 330), (626, 630)), 'eagle': ((376, 63), (657, 545), (326, 470), (257, 1000)), 'gxdh': ((291, 70), (570, 497), (438, 303), (254, 667)), 'trans': ((261, 76), (610, 616), (337, 565), (337, 1028))}
def olc(n): h, c, j, k = OL[n]; m = ST[n]; return Olcu((h, m['H']), (c, m['C'])), Olcu((c, m['C']), (j, m['J0']), (k, m['J1']))


def _kasnak(p, o, x, y, r, d0, d1):
    """Tel kasnağı: yivli halka, üç kol, göbek."""
    c = o(x, y); R = r * o.s; a, b = -d1 * .001, -d0 * .001; m = (a + b) / 2; e = b - a
    p.put(M.lathe([(R - .0030, a), (R - .0002, a), (R, a + .0004), (R - .0012, m), (R, b - .0004), (R - .0002, b), (R - .0030, b), (R - .0030, a)], X3(0, c), UX, 30), 'ano', '01'); p.put(M.rod(X3(a, c), X3(b, c), R, seg=10), 'ano', '2')
    p.put(M.rod(X3(a, c), X3(b, c), .0040, seg=14), 'ano', '01')
    for k in range(3): q = P2(1., 120 * k + 20); p.put(M.solid(S.box(X3(m, (c[0] + q[0] * R * .5, c[1] + q[1] * R * .5)), (e * .36, .0011, R * .42), np.stack([UX, np.cross(UX, X3(0, q)), X3(0, q)]), .0003), .0009), 'ano', '01')


def _kapak(p, C, x, r, trim=True, vida='steel'):
    """Kavrama kapağı: basık halka, ortasında yıldız cıvata."""
    p.put(disa([(r, .0010), (r, -.0004), (r - .0006, -.0010), (r - .0013, -.0010), (r - .0018, -.0004), (r * .52, -.0004), (r * .48, -.0010), (r * .42, -.0010), (r * .36, .0001), (0, .0001)], x, C, 36), 'ano', '012')
    if trim: p.put(disa([(r * .74, -.0002), (r * .74, -.0007), (r * .70, -.0007), (r * .70, -.0002)], x, C, 32), 'lever', '0')
    p.put(M.bolt(X3(x + .0002, C), -UX, r * .30, h=.0010, hexr=r * .15, kind='flat', seg=16), vida, '01')


def _kilit(p, o, x, y, r, d0, d1):
    """Kafes kilidi: kafesin üstünde duran yuvarlak düğme."""
    c = o(x, y); R = r * o.s; a, b = -d1 * .001, -d0 * .001; p.put(disa([(R, b), (R, a + .0012), (R - .0012, a), (R * .62, a), (R * .58, a + .0008), (R * .30, a + .0008), (0, a + .0008)], 0, c, 26), 'ano', '012'); p.put(disa([(R * .60, a + .0009), (R * .58, a - .0004), (R * .42, a - .0004), (R * .40, a + .0009)], 0, c, 22), 'lever', '01')


def _pim(o, a, b, d, r): return S.cyl(X3(-d * .001, o(*a)), X3(-d * .001, o(*b)), r, round_=.0006)


def _kulak(p, m, x0, xs, r, xh=None):
    """Kulak cıvatası: gömme başlık, arkasında ara burç."""
    H = m['H']; p.put(disa([(r, .0008), (r, -.0006), (r - .0008, -.0014), (r * .66, -.0014), (r * .60, -.0002), (0, -.0002)], x0, H, 30), 'lever', '012'); p.put(M.bolt(X3(x0 - .0001, H), -UX, r * .56, h=.0009, hexr=r * .34, kind='flat', seg=18), 'steel', '01')
    p.put(M.rod(X3(xs - .0012, H), X3(xs, H), r + .0030, seg=22, chamfer=.0002), 'steel', '0')
    if xh: p.put(M.rod(X3(xs - .0010, H), X3(xh, H), .0074, seg=16), 'steel', '012')


def _durak(p, q, d): """Kablo ucu: ayar kovanı, conta, tel çıkışı."""; p.put(M.lathe([(.0048, -.0040), (.0048, .0030), (.0042, .0036), (.0040, .0050), (.0040, .0100), (.0028, .0106), (.0028, .0124), (0, .0124)], q, d, 14), 'ano', '01')


DURAK = {'deora': ((330, 40), -.0415, (-.18, .72, -.62)), 'saynt': ((384, 54), -.0415, (-.18, .62, -.76)), 'eagle': ((205, 40), -.0415, (-.18, .62, -.76)), 'gxdh': ((112, 66), -.0415, (-.18, .62, -.76))}
def durak(n): q, x, d = DURAK[n]; return X3(x, olc(n)[0](*q)), M.unit(np.array(d))


BAKLA = {  # dış baklanın yüzleri
    'deora': ([(566, 176, 46.5), (560, 236, 46.0), (740, 186, 42.5)], [(640, 181, 43), (770, 190, 40.5), (660, 240, 47.0)], [(572, 252, 42), (722, 312, 39.5), (650, 240, 47.5)]),
    'saynt': ([(566, 176, 47.5), (560, 236, 47.0), (740, 186, 43.5)], [(640, 170, 43), (770, 190, 41), (660, 220, 48.0)], [(560, 268, 43), (722, 322, 40), (650, 250, 48.5)]),
    'eagle': ([(420, 200, 46.5), (330, 340, 46.0), (600, 440, 42.0)], [(455, 200, 46.5), (590, 380, 42.5), (480, 330, 47.5)], [(275, 318, 41), (570, 455, 40), (440, 330, 49)]),
    'gxdh': ([(340, 170, 46.5), (270, 330, 46.0), (500, 400, 42.0)], [(370, 180, 46), (520, 330, 42), (420, 300, 48.5)], [(190, 315, 41), (490, 430, 40), (380, 330, 49.5)]),
    'trans': ([(350, 360, 45.5), (340, 500, 45), (560, 560, 42.5)], [(330, 470, 41), (510, 640, 39.5), (420, 500, 48)], [(380, 340, 43.5), (580, 500, 40), (440, 470, 49)])}
KAPAK = ([(166, 180, 44.5), (282, 210, 44.5), (228, 300, 45)],)  # telsizin üstünde adı duran kapak


def govde_eagle():
    m = ST['eagle']; o, _ = olc('eagle'); p = D.Kit('eagle.body', 1.4, (1., 1.25)); xs = -.0374; C = m['C']; sol = lambda s, h=.0008: M.solid(s, h)
    # kulak mafsalı: üst kiriş, ortası boş, sola inen iri yanak
    g = o.cok((142, 75), (160, 48), (200, 27), (235, 23), (275, 38), (322, 34), (345, 14), (376, 3), (410, 12), (434, 34), (446, 66), (438, 96), (432, 130), (424, 168), (404, 186), (392, 215), (384, 326), (330, 314), (270, 282), (238, 232), (206, 176), (160, 112), r=1.2e-3, ic=2e-3)
    w = o.cok((272, 90), (292, 82), (314, 100), (334, 136), (352, 150), (366, 150), (364, 160), (346, 163), (318, 150), (290, 122), r=6e-4); y = yuz(o, [(376, 63, 47.5), (200, 60, 48.5), (330, 260, 46.5)], [(150, 60, 47), (240, 230, 47), (290, 150, 54)], [(300, 40, 49), (376, 3, 45), (420, 120, 48)])
    bk = S.union(dovme(g, .0376, y, (.0022, 42), (.0012, 45), .0008), S.slab(o.cok((262, 190), (398, 190), (388, 322), (330, 312), (276, 282), r=1.5e-3), -.0420, -.0250, .0016), _pim(o, (424, 196), (386, 324), 40, .0052), k=.0022)
    yanak = cep(o.cok((214, 100), (262, 104), (300, 168), (352, 214), (340, 292), (300, 282), (258, 226), r=3e-3), y, .0013, 30, .0010)
    p.put(sol(S.cut(bk, delik(w), yanak, S.cyl(X3(-.06, o(218, 46)), X3(-.03, o(218, 46)), .0030), S.cyl(X3(-.06, m['H']), X3(-.0462, m['H']), .0089), k=.0005)), 'crank')
    _kulak(p, m, -.0462, xs, .0087, -.0284)
    # kasnak ve yatağı
    _kasnak(p, o, 156, 190, 82, 34, 41); p.put(sol(dovme(o.cok((139, 86), (176, 100), (196, 150), (202, 196), (186, 262), (178, 281), (142, 252), (134, 170), r=1e-3), .0300, yuz(o, 44.5), (.0012, 45)), .0009), 'crank'); p.put(M.bolt(X3(-.0444, o(161, 196)), -UX, .0040, h=.0008, hexr=.0014, kind='dome', seg=16), 'ano', '01')
    q, d = durak('eagle'); _durak(p, q, d)
    for k in ((236, 238), (262, 262)): c = o(*k); p.put(M.bolt(X3(-.0360, c), M.unit(np.array([0, c[0] - o(300, 200)[0], c[1] - o(300, 200)[1]])), .0021, h=.0030, kind='cap', seg=9), 'steel', '01')
    # dış bakla
    yb = yuz(o, *BAKLA['eagle'])
    g = o.cok((402, 188), (424, 173), (456, 200), (530, 266), (598, 372), (578, 386), (592, 430), (612, 456), (600, 474), (545, 457), (450, 416), (330, 352), (276, 319), (290, 303), (330, 313), (386, 332), (404, 262), r=9e-4, ic=1.2e-3)
    w = [o.cok((512, 312), (534, 308), (566, 372), (580, 388), (560, 402), (532, 392), (514, 356), r=6e-4), o.cok((398, 206), (446, 222), (412, 280), (374, 262), (372, 244), r=6e-4)]
    p.put(sol(S.cut(dovme(g, .0352, yb, (.0013, 40), (.0008, 45)), *map(delik, w), k=.0004)), 'crank'); p.put(sol(_pim(o, (430, 212), (396, 322), 41.5, .0048), .0009), 'ano', '012')
    a, b = X3(-.0385, o(500, 318)), X3(-.0372, o(585, 392)); p.put(M.helix(a, b, .0043, .0008, 8, 5, 10, False), 'steel', '0', k=1.); p.put(M.rod(a, b, .0043, seg=8), 'steel', '1')
    c = o(440, 412); p.put(M.lathe([(.0052, -.0060), (.0040, .0040), (0, .0044)], X3(-.0390, c), X3(0, (o(440, 470)[0] - c[0], o(440, 470)[1] - c[1])) / .0075, 9), 'steel', '01')
    # iç bakla
    p.put(sol(dovme(o.cok((436, 148), (482, 166), (560, 250), (612, 274), (676, 306), (662, 322), (606, 320), (598, 306), (524, 262), (470, 204), (440, 178), r=1e-3), .0220, yuz(o, [(440, 150, 35.5), (560, 250, 33.5), (670, 310, 31.5)]), (.0014, 40)), .0009), 'crank')
    # kavrama yanı
    yp = yuz(o, [(620, 330, 40.0), (600, 460, 41.5), (690, 480, 42.0)], [(684, 333, 34), (745, 480, 33), (690, 470, 44)], [(600, 590, 41), (720, 590, 39), (650, 540, 42.5)])
    g = o.cok((616, 318), (640, 311), (684, 332), (714, 378), (738, 436), (746, 498), (736, 548), (708, 590), (662, 609), (612, 600), (574, 572), (558, 520), (560, 470), (602, 472), (610, 452), (572, 424), (580, 398), (604, 378), r=2.2e-3, ic=1.4e-3)
    pk = S.union(dovme(g, XI, yp, (.0040, 38), (.0010, 45), .0016), S.cyl(X3(-.0415, C), X3(-XI, C), .0122, round_=.0010), k=.0030)
    p.put(sol(S.cut(pk, S.cyl(X3(-.06, C), X3(-.0398, C), .0108), cep(o.cok((640, 332), (676, 342), (706, 400), (700, 440), (640, 452), (606, 440), (620, 372), r=2.5e-3), yp, .0010, 30, .0010), k=.0005)), 'crank')
    _kapak(p, C, -.0398, .0106); p.put(sol(_pim(o, (640, 322), (584, 446), 36, .0050), .0009), 'ano', '012'); return p


def kafes_eagle():
    m = ST['eagle']; _, o = olc('eagle'); p = D.Kit('eagle.cage', 1.4)
    g = o.cok((272, 465), (280, 436), (300, 418), (330, 412), (430, 410), (480, 440), (560, 480), (640, 500), (704, 540), (700, 590), (660, 640), (470, 836), (405, 890), (318, 945), (335, 976), (372, 1030), (404, 1084), (408, 1116), (386, 1162), (340, 1171), (220, 1166), (160, 1146), (90, 1081), (22, 1000), (0, 960), (14, 916), (110, 936), (190, 958), (226, 955), (262, 925), (330, 840), (400, 750), (425, 690), (443, 620), (440, 576), (400, 551), (320, 522), (288, 500), r=1.4e-3, ic=2.4e-3)
    W = [o.cok((510, 604), (586, 625), (591, 641), (482, 755), (470, 744), r=7e-4), o.cok((82, 972), (205, 990), (222, 1028), (258, 1050), (296, 1030), (332, 1010), (362, 1080), (360, 1100), (312, 1138), (215, 1138), (150, 1104), (74, 1032), (68, 1000), r=1.3e-3)]
    levha(p, g, W, -.0094, -.0064, 'post', .0016, [S.cyl(X3(-.02, o(326, 470)), X3(-.0086, o(326, 470)), .0044)])
    inn = shapely.unary_union([o.zincir((326, 470, 62), (308, 640, 26), (290, 830, 26), (257, 1000, 52)), o.zincir((330, 670, 20), (410, 664, 20), (448, 570, 26), (420, 480, 30), (340, 470, 44)), o.zincir((257, 1000, 40), (120, 950, 24), (26, 926, 14))]); levha(p, F.soften(inn, .0012), [], .0064, .0082, 'lever', .0004)
    makara(p, m['J0'], 12); makara(p, m['J1'], 14); _kilit(p, o, 515, 530, 44, 9, 15.5)
    for c in (m['J0'], m['J1']): p.put(M.bolt(X3(-.0088, c), -UX, .0044, h=.0014, hexr=.0020, kind='flat', seg=16), 'steel', '01'); p.put(M.lathe([(.0044, -.0002), (.0044, .0010), (.0030, .0014), (0, .0014)], X3(.0082, c), UX, 14), 'steel', '01')
    p.put(M.bolt(X3(-.0092, o(645, 626)), -UX, .0030, h=.0020, hexr=.0013, kind='cap', seg=12), 'steel', '01'); return p


def govde_gxdh():
    m = ST['gxdh']; o, _ = olc('gxdh'); p = D.Kit('gxdh.body', 1.4, (1., 1.25)); xs = -.0374; C = m['C']; sol = lambda s, h=.0008: M.solid(s, h)
    g = o.cok((75, 104), (95, 66), (118, 50), (160, 51), (245, 38), (262, 24), (290, 15), (325, 22), (347, 48), (353, 90), (342, 124), (346, 150), (322, 166), (314, 292), (300, 313), (262, 301), (236, 286), (206, 236), (150, 152), (120, 118), r=1.2e-3, ic=2e-3)
    w = o.cok((203, 104), (225, 95), (246, 108), (264, 160), (277, 195), (262, 200), (243, 188), (222, 150), r=7e-4); y = yuz(o, [(291, 70, 47.5), (110, 80, 48.5), (270, 250, 46.0)], [(90, 90, 46), (220, 240, 46.5), (190, 120, 54)], [(200, 48, 48), (340, 40, 45), (300, 130, 49.5)])
    bk = S.union(dovme(g, .0376, y, (.0020, 42), (.0012, 45), .0008), S.slab(o.cok((205, 190), (330, 175), (312, 300), (262, 296), (232, 272), r=1.5e-3), -.0420, -.0250, .0016), _pim(o, (338, 176), (302, 306), 40, .0052), k=.0022)
    p.put(sol(S.cut(bk, delik(w), S.cyl(X3(-.06, o(136, 70)), X3(-.03, o(136, 70)), .0030), S.cyl(X3(-.06, m['H']), X3(-.0462, m['H']), .0089), k=.0005)), 'crank'); _kulak(p, m, -.0462, xs, .0087, -.0284)
    _kasnak(p, o, 100, 194, 78, 34, 41); p.put(sol(dovme(o.cok((76, 104), (124, 118), (150, 168), (158, 208), (134, 262), (122, 293), (72, 264), r=1e-3), .0300, yuz(o, 44.5), (.0012, 45)), .0009), 'crank'); p.put(M.bolt(X3(-.0444, o(101, 208)), -UX, .0040, h=.0008, hexr=.0014, kind='dome', seg=16), 'ano', '01')
    q, d = durak('gxdh'); _durak(p, q, d)
    for k in ((206, 262), (222, 284)): c = o(*k); p.put(M.bolt(X3(-.0360, c), M.unit(np.array([0, c[0] - o(270, 200)[0], c[1] - o(270, 200)[1]])), .0021, h=.0030, kind='cap', seg=9), 'steel', '01')
    yb = yuz(o, *BAKLA['gxdh'])
    g = o.cok((320, 163), (370, 178), (450, 236), (522, 286), (516, 330), (486, 386), (514, 408), (500, 433), (430, 402), (350, 372), (268, 350), (188, 314), (200, 291), (262, 300), (318, 314), (330, 300), (372, 304), (420, 300), (424, 262), (384, 222), (352, 205), (330, 200), r=9e-4, ic=1.2e-3)
    p.put(sol(dovme(g, .0352, yb, (.0013, 40), (.0008, 45))), 'crank'); p.put(sol(_pim(o, (346, 186), (312, 304), 41.5, .0048), .0009), 'ano', '012')
    a, b = X3(-.0400, o(330, 240)), X3(-.0390, o(420, 282)); p.put(M.helix(a, b, .0056, .0010, 8, 5, 10, False), 'steel', '0', k=1.); p.put(M.rod(a, b, .0056, seg=8), 'steel', '1')
    p.put(sol(dovme(o.cok((345, 150), (376, 160), (450, 214), (520, 250), (578, 278), (566, 300), (520, 290), (450, 240), (368, 186), r=1e-3), .0220, yuz(o, [(345, 150, 35.5), (450, 214, 33.5), (578, 290, 31.5)]), (.0014, 40)), .0009), 'crank')
    for k in ((362, 157), (560, 262)): p.put(M.bolt(X3(-.0340, o(*k)), X3(0, (.8, .6)), .0024, h=.0014, kind='cap', seg=10), 'steel', '01')
    yp = yuz(o, [(530, 300, 39.5), (500, 420, 41.0), (600, 440, 42.0)], [(585, 296, 33), (649, 450, 33), (596, 430, 44)], [(500, 560, 40.5), (640, 540, 38.5), (570, 497, 42.5)])
    g = o.cok((530, 291), (582, 296), (612, 342), (638, 402), (650, 462), (642, 518), (612, 558), (562, 577), (510, 564), (480, 536), (474, 490), (510, 440), (520, 410), (488, 386), (516, 340), r=2.2e-3, ic=1.4e-3)
    pk = S.union(dovme(g, XI, yp, (.0040, 38), (.0010, 45), .0016), S.cyl(X3(-.0415, C), X3(-XI, C), .0124, round_=.0010), k=.0030); ay = cep(o.cok((560, 306), (580, 304), (620, 372), (636, 440), (616, 440), (590, 370), r=5e-4), yp, .0010, 30, .0006)
    p.put(sol(S.cut(pk, S.cyl(X3(-.06, C), X3(-.0398, C), .0112), ay, k=.0005)), 'crank'); _kapak(p, C, -.0398, .0110); p.put(sol(_pim(o, (548, 300), (500, 420), 36, .0050), .0009), 'ano', '012'); return p


def kafes_gxdh():
    m = ST['gxdh']; _, o = olc('gxdh'); p = D.Kit('gxdh.cage', 1.4)
    g = o.cok((408, 404), (440, 440), (520, 440), (604, 480), (610, 520), (560, 548), (500, 570), (400, 622), (330, 682), (270, 732), (215, 766), (190, 773), (164, 765), (100, 702), (42, 642), (38, 612), (54, 596), (150, 628), (200, 637), (256, 632), (320, 604), (368, 555), (396, 490), r=1.4e-3, ic=2.4e-3)
    W = [o.cok((96, 646), (112, 645), (150, 690), (204, 712), (222, 690), (230, 692), (216, 722), (190, 746), (168, 740), (128, 702), r=7e-4)]
    levha(p, g, W, -.0094, -.0064, 'post', .0016); inn = shapely.unary_union([o.zincir((438, 303, 56), (372, 440, 26), (320, 540, 26), (254, 667, 50)), o.zincir((254, 667, 36), (150, 640, 20), (62, 610, 12)), o.zincir((370, 470, 18), (430, 462, 22))]); levha(p, F.soften(inn, .0012), [o.cok((388, 392), (408, 402), (398, 450), (380, 446), r=5e-4)], .0064, .0082, 'lever', .0004)
    makara(p, m['J0'], 12); makara(p, m['J1'], 12); _kilit(p, o, 440, 500, 42, 9, 15.5)
    ust = o.zincir((438, 303, 52), (430, 400, 40), (440, 500, 46)); levha(p, ust, [], -.0088, -.0066, 'ano', .0004)
    for c in (m['J0'], m['J1']): p.put(M.bolt(X3(-.0088, c), -UX, .0044, h=.0014, hexr=.0020, kind='flat', seg=16), 'steel', '01'); p.put(M.lathe([(.0044, -.0002), (.0044, .0010), (.0030, .0014), (0, .0014)], X3(.0082, c), UX, 14), 'steel', '01')
    return p


def govde_trans():
    """Telsiz: dingile cıvatalanan çift duvarlı çerçeve, arkasında kutu ile pil, delikli dış bakla, iri kavrama kapağı."""
    m = ST['trans']; o, _ = olc('trans'); p = D.Kit('trans.body', 1.8, (1., 1.25)); xs = -.0350; C = m['C']; sol = lambda s, h=.0008: M.solid(s, h)
    y = yuz(o, [(261, 76, 46.5), (180, 260, 46.5), (310, 330, 47.5)], [(261, 10, 44), (200, 60, 44.5), (260, 90, 48.5)]); g = o.cok((187, 60), (205, 26), (235, 5), (262, 0), (296, 8), (322, 32), (334, 70), (342, 210), (345, 296), (338, 336), (318, 376), (298, 408), (276, 392), (214, 330), (150, 262), (148, 238), (166, 150), r=1.2e-3, ic=2e-3)
    w = o.cok((198, 142), (276, 146), (280, 196), (282, 252), (240, 302), (218, 300), (164, 250), (164, 238), (190, 150), r=9e-4)
    p.put(sol(S.cut(dovme(g, .0352, y, (.0024, 40), (.0012, 45), .0007), delik(w), S.cyl(X3(-.06, m['H']), X3(-.0452, m['H']), .0113), *[S.cyl(X3(-.06, o(*k)), X3(-.0440, o(*k)), .0036) for k in ((311, 243), (287, 328))], k=.0005)), 'crank'); _kulak(p, m, -.0452, xs, .0111)
    for k in ((311, 243), (287, 328)): p.put(disa([(.0036, 0), (.0034, -.0006), (.0014, -.0006), (.0010, 0), (0, 0)], -.0442, o(*k), 16), 'ano', '01')
    p.put(sol(dovme(o.cok((166, 172), (196, 184), (282, 206), (280, 250), (228, 302), (164, 252), r=9e-4), .0300, yuz(o, *KAPAK), (.0010, 45))), 'plastic', '012')  # üstünde ad duran kapak
    # kutu (elektronik) ve pil
    k1 = yuz(o, [(140, 270, 44), (330, 470, 43), (110, 370, 41)], [(20, 330, 37), (250, 480, 38), (200, 380, 46.5)]); g = o.cok((66, 318), (142, 270), (200, 326), (296, 410), (346, 456), (340, 490), (318, 500), (250, 486), (166, 456), (100, 404), (66, 372), r=1.5e-3); p.put(sol(dovme(g, .0180, k1, (.0022, 40), (.0014, 45), .0009), .0009), 'plastic')
    k2 = yuz(o, [(80, 200, 41), (160, 160, 42), (100, 300, 42)], [(20, 290, 36), (90, 180, 37.5), (110, 240, 44)]); g = o.cok((22, 292), (72, 204), (80, 182), (130, 146), (150, 140), (184, 150), (166, 200), (112, 304), (66, 318), (24, 304), r=1.6e-3); p.put(sol(S.cut(dovme(g, .0165, k2, (.0028, 40), (.0022, 45), .0009), cep(o.cok((52, 254), (68, 236), (106, 250), (118, 282), (104, 300), (56, 288), r=1e-3), k2, .0009, 25), k=.0004), .0009), 'plastic')
    p.put(sol(dovme(o.cok((0, 322), (12, 312), (66, 326), (72, 370), (104, 410), (168, 460), (150, 462), (90, 420), (20, 354), r=1e-3), .0190, yuz(o, 40.5), (.0016, 45)), .0009), 'plastic', '012'); p.put(M.bolt(X3(-.0405, o(89, 273)), -UX, .0022, h=.0010, hexr=.0010, kind='dome', seg=12), 'steel', '01'); p.put(disa([(.0020, .0010), (.0020, -.0006), (.0014, -.0008), (0, -.0008)], -.0438, o(163, 320), 12), 'lever', '01')
    # iç bakla, dış bakla
    p.put(sol(dovme(o.cok((336, 300), (384, 314), (468, 390), (586, 486), (600, 520), (580, 540), (540, 510), (420, 400), (350, 340), r=1e-3), .0220, yuz(o, [(340, 300, 37), (468, 390, 35), (590, 500, 32)]), (.0014, 40)), .0009), 'crank')
    yb = yuz(o, *BAKLA['trans']); g = o.cok((338, 336), (366, 334), (420, 372), (500, 440), (576, 498), (560, 512), (520, 496), (484, 588), (520, 606), (512, 632), (460, 616), (400, 592), (330, 540), (306, 508), (346, 492), (400, 420), (372, 376), r=9e-4, ic=1.3e-3)
    w = [o.cok((456, 452), (490, 462), (494, 480), (462, 540), (444, 538), (404, 504), (410, 490), r=8e-4)]; p.put(sol(S.cut(dovme(g, .0352, yb, (.0015, 40), (.0008, 45)), *map(delik, w), cep(o.cok((408, 430), (500, 446), (512, 480), (474, 562), (440, 560), (376, 506), r=1.2e-3), yb, .0010, 30), k=.0004)), 'crank')
    p.put(sol(_pim(o, (372, 372), (326, 478), 41, .0056), .0009), 'plastic', '012'); a, b = X3(-.0385, o(512, 500)), X3(-.0385, o(484, 572)); p.put(M.helix(a, b, .0026, .0007, 8, 5, 9, False), 'lever', '0', k=1.); p.put(M.rod(a, b, .0026, seg=7), 'lever', '1')
    yp = yuz(o, [(590, 490, 39.5), (520, 620, 41.5), (650, 620, 41.0)], [(640, 500, 35), (688, 600, 34), (640, 590, 43)]); g = o.cok((584, 486), (604, 488), (644, 516), (672, 548), (688, 590), (688, 640), (672, 668), (636, 702), (600, 706), (560, 686), (504, 644), (516, 604), (486, 584), (524, 498), (560, 520), r=2e-3, ic=1.4e-3)
    pk = dovme(g, XI, yp, (.0032, 38), (.0010, 45), .0012); kap = o.cok((590, 538), (648, 540), (672, 556), (684, 600), (670, 650), (634, 690), (600, 696), (562, 682), (530, 640), r=1.4e-3); p.put(sol(pk), 'crank'); f = lambda a_, b_: yp(a_, b_) + .0007; f.en = yp.en + .001; p.put(sol(S.cut(dovme(kap, .0320, f, (.0018, 40), (.0006, 45), .0006), *[cep(o.zincir((582 + 7 * k, 598 + 16 * k, 3), (617, 622 + 14 * k, 3), (652 - 7 * k, 596 + 16 * k, 3)), f, .0006, 30, .0002) for k in range(3)], k=.0002)), 'ano')
    p.put(sol(_pim(o, (556, 508), (520, 590), 35, .0056), .0009), 'plastic', '012'); return p


def kafes_trans():
    m = ST['trans']; _, o = olc('trans'); p = D.Kit('trans.cage', 1.7)
    g = o.cok((462, 636), (500, 626), (580, 640), (640, 660), (632, 700), (560, 800), (470, 910), (402, 998), (384, 1040), (490, 1108), (492, 1134), (470, 1166), (366, 1218), (340, 1216), (232, 1180), (68, 1022), (82, 978), (176, 986), (296, 996), (318, 990), (340, 960), (420, 836), (500, 718), (470, 690), r=1.3e-3, ic=1.8e-3)
    W = [o.cok((108, 1002), (160, 1006), (168, 1014), (148, 1054), (138, 1054), (104, 1018), r=6e-4), o.cok((206, 1020), (300, 1040), (330, 1068), (376, 1064), (448, 1112), (436, 1136), (366, 1176), (336, 1186), (252, 1158), (204, 1112), (190, 1084), r=1.1e-3)]
    oluk = o.cok((512, 742), (556, 770), (430, 930), (376, 996), (350, 984), r=8e-4); f = lambda y, z: np.full(np.shape(y), .0094); f.en = .0114; levha(p, g, W, -.0094, -.0064, 'post', .0016, [cep(oluk, f, .0009, 30, .0004)])
    inn = shapely.unary_union([o.zincir((337, 565, 56), (320, 720, 22), (322, 880, 22), (337, 1028, 46)), o.zincir((330, 700, 14), (440, 690, 14), (500, 664, 22))]); levha(p, F.soften(inn, .0012), [], .0064, .0082, 'ano', .0004); ust = o.zincir((337, 565, 50), (420, 620, 38), (490, 662, 40)); levha(p, ust, [], -.0088, -.0066, 'ano', .0004)
    makara(p, m['J0'], 12, 6); makara(p, m['J1'], 16, 7); _kilit(p, o, 490, 662, 40, 9, 15.5)
    for c in (m['J0'], m['J1']): p.put(M.bolt(X3(-.0090, c), -UX, .0046, h=.0014, hexr=.0020, kind='flat', seg=16), 'steel', '01'); p.put(M.lathe([(.0044, -.0002), (.0044, .0010), (.0030, .0014), (0, .0014)], X3(.0082, c), UX, 14), 'steel', '01')
    return p


# ---------------------------------------------------------------- Shimada ailesi: kablo boynuzu arkaya uzanan kulak mafsalı, geniş parlak bakla, önü şişkin kavrama kutusu ve üstünde açma kolu
def govde_shim(name):
    m = ST[name]; o, _ = olc(name); p = D.Kit(name + '.body', 1.4, (1., 1.25)); xs = -.0374; C = m['C']; sol = lambda s, h=.0008: M.solid(s, h); dh = name == 'saynt'; q_ = lambda x, y: X3(0, o(x, y))
    # kulak mafsalı ve boynuz
    y = yuz(o, [(340, 50, 46.5), (525, 85, 47.0), (540, 220, 45.0)], [(340, 40, 45), (480, 62, 46), (420, 120, 50)], [(400, 120, 45), (500, 190, 45), (480, 100, 50)])
    boy = ((372, 52), (400, 44)) if dh else ((318, 42), (338, 31)); g = o.cok(*boy, (396, 47), (468, 62), (486, 44), (525, 34), (562, 50), (577, 88), (566, 128), (550, 152), (562, 168), (566, 214), (558, 246), (530, 260), (500, 244), (492, 196), (442, 166), (392, 112), *(((374, 84),) if dh else ((340, 72),)), r=1.1e-3, ic=2.2e-3)
    alt = o.cok((400, 118), (492, 170), (520, 200), (536, 262), (520, 290), (494, 292), (442, 256), (412, 204), r=1.4e-3)
    p.put(sol(S.cut(S.union(dovme(g, .0376, y, (.0018, 42), (.0010, 45), .0006), dovme(alt, .0240, yuz(o, 40.5), (.0016, 42), (.0012, 45)), S.cyl(X3(-.0465, m['H']), X3(-.0376, m['H']), .0106, round_=.0014), k=.0018), S.cyl(X3(-.06, m['H']), X3(-.0458, m['H']), .0088), k=.0005)), 'crank'); _kulak(p, m, -.0458, xs, .0086, -.0284)
    q, d = durak(name); _durak(p, q, d); p.put(sol(S.cyl(q - d * .0060, q + d * .0010, .0048, round_=.0008), .0010), 'crank')
    for k in ((448, 214), (462, 240)): p.put(M.bolt(X3(-.0404, o(*k)), -UX, .0020, h=.0016, kind='cap', seg=9), 'steel', '01')
    for k in ((344, 48),) if not dh else (): p.put(M.bolt(X3(-.0462, o(*k)), -UX, .0016, h=.0004, hexr=.0008, kind='flat', seg=10), 'steel', '0')
    # dış bakla: üstü parlak geniş yüz, altında ikinci basamak
    yb = yuz(o, *BAKLA[name]); g = o.cok((566, 173), (640, 181), (738, 183), (776, 192), (728, 214), (704, 240), (684, 262), (700, 288), (726, 300), (720, 314), (640, 281), (572, 252), (559, 236), r=8e-4, ic=1.2e-3) if not dh else o.cok((566, 168), (650, 170), (744, 178), (780, 192), (732, 214), (706, 244), (700, 280), (730, 300), (722, 326), (640, 306), (560, 268), (556, 230), r=1.2e-3, ic=1.4e-3)
    p.put(sol(S.cut(dovme(g, .0352, yb, (.0012, 40), (.0008, 45)), *([cep(o.cok((668, 196), (716, 200), (690, 236), (664, 226), r=7e-4), yb, .0010, 30)] if not dh else [])), .0007), 'crank')
    p.put(sol(dovme(o.cok((498, 262), (572, 246), (640, 276), (724, 312), (706, 336), (600, 306), (518, 288), r=8e-4), .0300, yuz(o, [(500, 270, 40.5), (572, 250, 41.5), (720, 320, 38.5)]), (.0012, 45)), .0009), 'crank'); p.put(sol(_pim(o, (558, 172), (538, 256), 41.5, .0050), .0009), 'ano', '012'); p.put(sol(_pim(o, (744, 192), (712, 318), 38.5, .0054), .0009), 'ano', '012')
    p.put(sol(dovme(o.cok((590, 150), (640, 158), (770, 180), (830, 222), (800, 236), (700, 214), (600, 190), r=1e-3), .0220, yuz(o, [(590, 160, 34.5), (700, 180, 33.0), (820, 220, 31.0)]), (.0012, 40)), .0009), 'ano', '012'); a, b = X3(-.0330, o(588, 228)), X3(-.0310, o(700, 282)); p.put(M.helix(a, b, .0040, .0008, 8, 4, 9, False), 'steel', '0', k=1.); p.put(M.rod(a, b, .0040, seg=7), 'dark', '1')
    # kavrama kutusu: öne doğru şişer, altı kafese iner
    yp = yuz(o, [(750, 220, 38.0), (740, 460, 40.0), (850, 400, 42.5)], [(880, 250, 35), (902, 440, 35), (850, 350, 43.5)], [(760, 190, 37), (850, 240, 36), (800, 330, 44)], [(740, 490, 38), (890, 460, 36.5), (810, 400, 43.8)])
    g = o.cok((768, 189), (812, 204), (850, 240), (878, 252), (890, 290), (905, 332), (904, 400), (898, 442), (884, 460), (800, 500), (758, 492), (724, 470), (716, 420), (722, 372), (742, 330), (724, 298), (742, 230), r=2e-3, ic=1.4e-3); pk = dovme(g, XI, yp, (.0034, 36), (.0010, 45), .0014)
    c = o(792, 316); ka = S.cyl(X3(-.06, C), X3(-.0412, C), .0100); p.put(sol(S.cut(S.union(pk, S.cyl(X3(-.0424, C), X3(-.0200, C), .0116, round_=.0010), S.cyl(X3(-.0420, c), X3(-.0200, c), .0072, round_=.0010), k=.0022), ka, S.cyl(X3(-.06, c), X3(-.0412, c), .0054), k=.0004)), 'crank')
    p.put(disa([(.0097, .0010), (.0097, -.0004), (.0088, -.0010), (.0082, -.0010), (.0078, -.0005), (0, -.0005)], -.0412, C, 34), 'ano', '012'); p.put(M.plate(F.hull2([(X3(0, (C[0], C[1] - .0052)), .0007), (X3(0, (C[0], C[1] + .0052)), .0007)]), -.0420, -.0414, 0), 'steel', '01')  # yarıklı kapak
    # açma kolu: yuvarlak göbekten öne uzanan dil
    uc = lambda x, y: X3(0, o(x, y)); kol = S.union(S.cyl(X3(-.0436, c), X3(-.0400, c), .0050, round_=.0008), S.slab(F.hull2([(uc(792, 316), .0040), (uc(866, 300), .0032), (uc(912, 322), .0030)]), -.0432, -.0404, .0008), S.slab(F.hull2([(uc(904, 306), .0026), (uc(924, 366), .0024)]), -.0440, -.0360, .0010), k=.0010); p.put(M.solid(kol, .0007), 'lever', '012'); p.put(M.bolt(X3(-.0435, c), -UX, .0026, h=.0006, hexr=.0012, kind='flat', seg=12), 'steel', '01')
    return p


def kafes_shim(name):
    m = ST[name]; _, o = olc(name); p = D.Kit(name + '.cage', 1.4); J1 = (548, 752); ham = o
    if name == 'saynt':  # kısa kafes: alt makaranın çevresi biçimini korur, arası kısalır
        def tas(x, y): t = min(1., max(0., (y - 430) / 220)); t = t * t * (3 - 2 * t); return x + 78 * t, y - 122 * t
        class Kisa(Olcu):
            def __init__(self): self.A, self.b, self.s = ham.A, ham.b, ham.s
            def __call__(self, x, y): return ham(*tas(x, y))
        o = Kisa()
    halka = lambda a, b: o.daire(*J1, b).difference(o.daire(*J1, a)); kes = lambda *q: o.zincir(*q)
    g = o.cok((718, 400), (770, 350), (836, 360), (862, 410), (846, 460), (800, 502), (772, 538), (724, 592), (668, 648), (628, 694), (642, 728), (666, 784), (673, 814), (656, 846), (610, 879), (550, 896), (498, 880), (438, 838), (388, 790), (354, 746), (352, 716), (374, 699), (440, 713), (490, 706), (528, 688), (566, 640), (612, 578), (658, 520), (694, 474), (706, 440), r=1.2e-3, ic=2.2e-3)
    W = [kes((732, 498, 16), (690, 550, 14)), kes((658, 592, 14), (612, 646, 11)), o.cok((378, 726), (404, 728), (428, 768), (416, 778), (386, 752), r=6e-4), D.round_(halka(56, 92).difference(shapely.unary_union([kes((548, 752, 30), (640, 640, 34)), kes((548, 752, 26), (430, 700, 30)), kes((548, 752, 12), (520, 880, 12)), kes((548, 752, 14), (680, 800, 14))])), 5e-4)]
    if name == 'saynt': W = [kes((716, 518, 15), (646, 606, 13)), W[2], W[3]]
    levha(p, g, [q for w in W for q in shapely.get_parts(w)], -.0094, -.0064, 'post', .0014)
    inn = shapely.unary_union([o.zincir((650, 330, 52), (612, 480, 24), (576, 620, 24), (548, 752, 48)), o.zincir((640, 400, 16), (720, 430, 20), (780, 400, 30)), o.zincir((548, 752, 36), (430, 740, 18), (370, 716, 12))]); levha(p, F.soften(inn, .0012), [kes((606, 520, 9), (588, 600, 8))], .0064, .0082, 'alloy', .0004); levha(p, o.zincir((650, 330, 46), (720, 370, 40), (790, 400, 46)), [], -.0088, -.0066, 'ano', .0004)
    makara(p, m['J0'], 13); makara(p, m['J1'], 13)
    for c in (m['J0'], m['J1']): p.put(M.bolt(X3(-.0088, c), -UX, .0044, h=.0014, hexr=.0020, kind='flat', seg=16), 'steel', '01'); p.put(M.lathe([(.0044, -.0002), (.0044, .0010), (.0030, .0014), (0, .0014)], X3(.0082, c), UX, 14), 'steel', '01')
    return p


# Yazının yeri: ölçü çerçevesinde orta nokta, okuma yönü (derece, aşağı +), en çok boy ve en (birim)
YER = {'deora': ((628, 226), 9, 116, 30), 'saynt': ((640, 236), 12, 130, 40), 'eagle': ((446, 338), 36, 104, 62), 'gxdh': ((474, 326), 33, 100, 40), 'trans': ((224, 232), 13, 86, 50)}


def yaz(name, text, font, freze):
    """Gövdenin üstündeki yazı: yüzün düzlemlerine iner; yalnız yakından çizilir."""
    o, _ = olc(name); dis = yuz(o, *(BAKLA[name] if name != 'trans' else KAPAK)); (cx, cy), don, en, boy = YER[name]; g = freze.word(font, text, 1.0, track=.09); a, b, c, d = g.bounds; h = min(boy / (d - b), en / (c - a)); g = shapely.affinity.translate(g, -(a + c) / 2, -(b + d) / 2)
    g = shapely.affinity.scale(g, h, h, origin=(0, 0)).simplify(.12); co, si = math.cos(math.radians(don)), math.sin(math.radians(don)); p = D.Kit(f'{name}.{text}'); at = lambda q: o(cx + q[0] * co + q[1] * si, cy + q[0] * si - q[1] * co)
    G = shapely.union_all([shapely.Polygon([at(k) for k in q.exterior.coords], [[at(k) for k in r.coords] for r in q.interiors]) for q in shapely.get_parts(g)]); v, n, t = D.sheet(G.segmentize(.0025), -.001, 0, back=False); u = n[:, 0] < -.5; m = u[t].all(1); t = t[m]
    v = v.copy(); e = 2e-4; y, z = v[:, 1], v[:, 2]; dy, dz = (dis(y + e, z) - dis(y - e, z)) / (2 * e), (dis(y, z + e) - dis(y, z - e)) / (2 * e); v[:, 0] = -dis(y, z) - .00032; N = M.unit(np.column_stack([-np.ones(len(v)), -dy, -dz])); k = np.unique(t); r = np.full(len(v), -1); r[k] = np.arange(len(k))
    p.fix(M._outward(v[k], N[k], r[t]), 'label', 0, 1); return p


PARTS = {**{f'{n}.{q}': (lambda n=n, q=q: govde_shim(n) if q == 'body' else kafes_shim(n)) for n in ('deora', 'saynt') for q in ('body', 'cage')}, 'eagle.body': govde_eagle, 'eagle.cage': kafes_eagle, 'gxdh.body': govde_gxdh, 'gxdh.cage': kafes_gxdh, 'trans.body': govde_trans, 'trans.cage': kafes_trans}
