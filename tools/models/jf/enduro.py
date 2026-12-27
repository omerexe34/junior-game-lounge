"""Dört mafsallı (Horst) enduro kadrosunun ortak takımı: yandan çizilen ön gövde, zincir kolu, üst maşa, plaka salıncak, zırh ve amblem.
Dış hatlar, eksenler ve genişlikler bisikletin kendi modülünden gelir (bikes/poyraz.py, bikes/boran.py); burada yalnız kalıba çeviren işler vardır.
Dizilim, dıştan içe: üst maşa (dingil ve Horst dışında en dışta), zincir kolu, salıncak plakaları, sele borusu."""
import numpy as np
import shapely
from scipy.spatial import cKDTree
from . import frame as F, kalip as K, marka, mesh as M, sdf as S
from .frame import X
from .karbon import bottom, collar, cover, cups, gland, part, peel, slab, split, tyre_env, washer

unit = M.unit


def along(ps, ds):
    """Çizginin yukarı kaydırılmışı: noktalar ps, her birinde dik pay ds."""
    P = np.array([K.pt(p) for p in ps]); t = np.gradient(P, axis=0); n = np.stack([t[:, 1], -t[:, 0]], 1) / np.linalg.norm(t, axis=1)[:, None]; return P + n * np.sign(n[:, :1]) * np.asarray(ds)[:, None]


def reader(o):
    """Fotoğraftan okunan noktalar: 'z,y z,y ...' orta göbeğe göre milimetre -> araç çerçevesinde noktalar."""
    return lambda s: [o.b(y / 1000, z / 1000) for z, y in (map(float, q.split(',')) for q in s.split())]


class Enduro:
    """o: ölçüler. HALF: orta göbek kovanının yarı eni. cal: arka kaliperin dingil çevresindeki açısı. own: bisikletin kendi yan yerleşimi (ARM_OUT, STAY_C, STAY_AT ... yerine geçer). r0, r1: kafa borusu."""

    def __init__(self, o, cal, half=.0365, r0=.0292, r1=.0250, post=.0187, **own):
        self.__dict__.update(own); self.o, self.cal, self.half, self.r0, self.r1, self.post = o, cal, half, r0, r1, post; self.hw = o.hub - .074  # geniş göbekte (157) dingil çevresi bu kadar dışarı açılır
        self.ax = o.axR; self.S = unit(o.P6 - o.P5); self.N = np.array([0, self.S[2], -self.S[1]])

    def zone(self, *ps, r=.004): """Yandan verilen (göbeğe göre) bölge, bütün genişlikte."""; return slab(K.poly(*[self.o.b(*p) for p in ps], r=r), -.2, .2)
    def sk(self, a, n=0.0): """Amortisör çerçevesi: ön gözden geriye a, eksenden yukarı n."""; return self.o.P6 - self.S * a + self.N * n

    # ------------------------------------------------------------ ön gövde
    def shell(self, body, width, top, up, pivots, ear=None, cut=((1.05, .0060),), slot_up=0, slot=.0151, k=.0014):
        """Tek kalıp gövde: yandan çizim ile genişlikten; kafa borusu, sele ağzı, orta göbek ve mafsal kovanları eklenir, amortisörün ön gözüne yarık açılır.
        pivots: [(nokta, yarıçap, yarı en)]; ear: ön gözü tutan kulağın çizimi ile yarı eni; slot_up: gözün çıktığı yön."""
        o, h, L = self.o, self.o.h, self.o.head; core = K.body(body, width, cut, k=k, crown=7)
        core = S.union(core, S.inter(S.cyl(h(.0012), h(L - .0012), self.r0, self.r1), S.cyl(h(.0016), h(L - .0016), .06)), k=.013); core = S.union(core, S.cyl(top - up * .050, top, self.post), k=.007)
        core = S.union(core, S.cyl(X(o.bb, -self.half), X(o.bb, self.half), .0262, round_=.0022), k=.008)
        for p, r, w in pivots: core = S.union(core, S.cyl(X(p, -w), X(p, w), r, round_=.0014), k=.008)
        if ear is None: return core
        core = S.union(core, slab(ear[0], -ear[1], ear[1], .0034), k=.009); nut = S.cyl(X(o.P6, ear[1] + .0008), X(o.P6, .06), .0112, round_=.001)
        gap = slab(K.hull((o.P6, .0160), (o.P6 + self.N * slot_up, .0160), (self.sk(.045), .0165)), -slot, slot, .0010); return S.cut(core, gap, S.cyl(self.sk(.0150), self.sk(.070), .0295, round_=.006), nut, nut.mirror(), k=.0020)

    def armour(self, f, core, low, line, pads=(), pitch=.027, slant=.55, thick=.0032, mat='rubber'):
        """Alt borunun zırhı: low bölgesini saran, oluklu kalın lastik (line: olukların sayıldığı çizgi) ve üstte taşımalık yamalar."""
        step = lambda v: np.clip(v, 0, 1) ** 2 * (3 - 2 * np.clip(v, 0, 1)); C = K.curve2(line, 220); T = cKDTree(C); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))])
        def ribs(p): d, j = T.query(p[:, 1:]); u = np.abs(p[:, 0]); g = step((.0030 - np.abs((s[j] + u * slant) % pitch - pitch / 2)) / .0014); return -.0015 * g * step((.027 - u) / .003) * step((s[j] - .02) / .01) * step((s[-1] - .018 - s[j]) / .01)
        f.add(peel(M.solid(cover(core, low, -.0026, thick, .0014, ribs), .0014, half=True), core), mat)
        for z in pads: f.add(peel(M.solid(cover(core, z, -.0020, .0018, .0010), .0014, half=True), core), 'rubber')

    def bosses(self, f, body, pts):
        """Matara ve alet yuvaları: [(dıştan nokta, yüzeye dik yön)] gövdenin kenarına oturur."""
        for c, n in pts:
            q = shapely.LineString([K.pt(c), K.pt(c + n * .09)]).intersection(body.boundary); q = shapely.get_coordinates(q); q = np.array([0, *q[np.argmax(q @ np.array(K.pt(n)))]])
            f.add(M.lathe([(.0070, -.001), (.0070, .0010), (.0062, .0017), (.0036, .0017)], q, n, 20), 'ano', 1); f.add(M.bolt(q + n * .0010, n, .0042, h=.0026, kind='dome', seg=14), 'steel', 1)

    def badge(self, f, core, word, size, at=.52, rim=None):
        """Kafa borusunun önündeki kabartma amblem; rim: çevresindeki koyu plaka."""
        o = self.o; c = o.h(o.head * at); m = marka.mark(word, size) if isinstance(word, str) else word
        for shape, lo, hi, mat in ([(rim, -.0012, .0008, 'ano')] if rim is not None else []) + [(m, -.0012, .0014 if rim is not None else .0009, 'alloy')]:
            D = K.inset(shape, .0004, .010); area = S.S(lambda p, D=D: np.maximum(-D((p - c) @ o.up, p[:, 0]) if rim is None and not isinstance(word, str) else -D(p[:, 0], (p - c) @ o.up), .010 - (p - c) @ o.fwd), c - .045, c + .045)
            f.add(peel(M.solid(cover(core, area, lo, hi, .0003), .0006), core), mat, 1)

    def furniture(self, f, core, top, up, port, way, bolts=.0076, ear=.024):
        """Yatak yuvaları, orta göbek kapları, sele kelepçesi, hortum ağızları, ön gözün cıvatası ile burcu."""
        o = self.o; F.headset(f, o, self.r0, self.r1, 'ano'); cups(f, o, self.r0 - .0004, self.r1 - .0004); bottom(f, o, self.half); collar(f, top + up * .0012, up, self.post - .0001, 'ano')
        for e in (1, -1): gland(f, core, port * [e, 1, 1], way * [e, 1, 1]); f.add(M.bolt(X(o.P6, e * (ear + .0010)), (e, 0, 0), bolts, kind='dome'), 'ano')
        f.add(M.rod(X(o.P6, -.0150), X(o.P6, .0150), .0049, seg=16), 'steel', 1)

    # ------------------------------------------------------------ zincir kolu
    # Yana açılma, orta göbekten geriye z'ye göre: dış yüz ve kalınlık. Aynakol ile lastiğin arasından geçer, rublenin dışından dolanır.
    ARM_OUT = [(-.60, .0800), (-.352, .0800), (-.330, .0786), (-.300, .0716), (-.262, .0604), (-.225, .0532), (-.175, .0503), (-.110, .0492), (-.075, .0488), (-.040, .0466), (.0, .0436), (.05, .0432)]
    ARM_T = [(-.60, .0054), (-.375, .0054), (-.345, .0066), (-.30, .0100), (-.22, .0128), (-.13, .0124), (-.075, .0104), (-.030, .0118), (.0, .0146), (.05, .0146)]

    def arm(self, shape, bridge, slap, ribs=(.0195, .0036), tone='paint', cap='ano', scale=1.35):
        """shape: zincir kolunun yandan çizimi, bridge: lastiğin önündeki köprü, slap: zincirliğin bölgesi (sağ kolda)."""
        o = self.o; w = self.hw; a = part('arm', scale); z_ = lambda z: z - o.bb[2]; out, th = F.lerp_z(self.ARM_OUT), F.lerp_z(self.ARM_T); outer = lambda y, z: out(z_(z)); inner = lambda y, z: out(z_(z)) - th(z_(z))
        left = K.plate(shape, inner, outer, ((1.0, .0026),), ((.95, .0056), (.32, .0105)), k=.0030); left = S.union(left, S.cyl(X(o.P1, .0286), X(o.P1, .0436), .0186, round_=.0014), S.cyl(X(o.P2, (.0744 + w)), X(o.P2, (.0802 + w)), .0132, round_=.0010), k=.004)
        core = S.union(left.mirror(), slab(bridge, -.040, .040, .0030), k=.010); core = S.cut(core, tyre_env(o, .0010), k=.0030)
        core = S.cut(core, S.cyl(X(o.P1, -.0286), X(o.P1, .0286), .0215), S.cyl(X(o.axR, -(.0742 + w)), X(o.axR, 0), .1090), S.cyl(X(o.axR, 0), X(o.axR, (.0742 + w)), .0190), S.cyl(X(o.P2, (.0802 + w)), X(o.P2, .11), .0165), S.cyl(X(o.P2, -(.0802 + w)), X(o.P2, -.11), .0165), k=.0014)
        mid = lambda v, n: np.abs(v[:, 0]) - (inner(v[:, 1], v[:, 2]) + outer(v[:, 1], v[:, 2])) / 2 + .0012; raw, skin = split(M.solid(core, .0016), mid); a.add(skin, tone); a.add(raw, 'rubber')
        side = slab(slap, -.2, 0); pitch, tall = ribs; c = lambda q: np.clip(q, 0, 1)
        def teeth(p): t = (p[:, 2] - o.bb[2]) / pitch % 1; k = c((.24 - np.abs(t - .5)) / .10); return tall * k * k * (3 - 2 * k) * c((p[:, 1] - o.bb[1] - .004) / .006)
        a.add(peel(M.solid(cover(core, side, -.0024, .0017, .0012, teeth), .0013), core), 'rubber', 1); a.add(peel(M.solid(cover(core, side, -.0024, .0042, .0010), .0013), core), 'rubber', 4)
        F.pivot_cap(a, o.P1, .0436, .0140, cap); washer(a, o.P1, .0272, .0287, .0150); washer(a, o.P2, (.0800 + w), (.0814 + w), .0112); return a, core

    # ------------------------------------------------------------ üst maşa
    STAY_CAP = 0  # P3 kapağının maşanın yüzünden dışarı payı (araya kol giriyorsa)
    STAY_AT = (.0402, .0500)  # maşanın P3 kovanı: iç ve dış yüzü
    STAY_C = [(-.60, .0797), (-.358, .0797), (-.338, .0782), (-.312, .0716), (-.270, .0586), (-.228, .0490), (-.178, .0450), (-.118, .0450), (.05, .0450)]
    STAY_T = [(-.60, .0110), (-.358, .0106), (-.338, .0104), (-.312, .0110), (-.270, .0120), (-.228, .0118), (-.178, .0104), (-.118, .0096), (.05, .0096)]

    def cal_(self, r, t): """Fren kulağı: dingilden r, teğet yönde t."""; a = self.cal; return self.ax + np.array([F.rotor_x(self.o.hub) + F.POST_X, np.sin(a) * r + np.cos(a) * t, np.cos(a) * r - np.sin(a) * t])

    def stay(self, shape, ears=((.052, .037), (.030, -.030)), tone='paint', scale=1.45, cuts=(), post=None):
        """post: fren kulaklarını gövdeye bağlayan kolların kökleri (kaliper maşanın üstünde ayakta duruyorsa; ears yerine). shape: maşanın çizimi (P3'ten dingile). Dingili, fren kulaklarını ve aktarıcı kulağını taşır; Horst mafsalında zincir kolunu dıştan kavrar. ears: kulakların gövdeye indiği (r, t)."""
        o, ax = self.o, self.ax; w = self.hw; s = part('stay', scale); z_ = lambda z: z - o.bb[2]; mid, th = F.lerp_z(self.STAY_C), F.lerp_z(self.STAY_T); outer = lambda y, z: mid(z_(z)) + th(z_(z)) / 2; inner = lambda y, z: mid(z_(z)) - th(z_(z)) / 2
        left = K.plate(shape, inner, outer, ((1.0, .0026),), ((.95, .0050), (.32, .0095)), k=.0030); left = S.union(left, S.cyl(X(o.P3, self.STAY_AT[0]), X(o.P3, self.STAY_AT[1]), .0150, round_=.0012), S.cyl(X(ax, (.0742 + w)), X(ax, (.0852 + w)), .0178, round_=.0014), k=.004)
        horst = slab(K.fill(K.hull((o.P2, .0136), (ax + [0, .004, .012], .0150)), .002), (.0814 + w), (.0866 + w), .0014); left = S.union(left, horst, k=.0030); body = S.union(left, left.mirror())
        tabs = [S.cyl(self.cal_(r, t * .8), self.cal_(.0805, .037 * np.sign(t)), .0112, .0082, round_=.0010) for r, t in ears]; body = S.union(body, *tabs, k=.008) if post is None else body; rx = F.rotor_x(o.hub)
        body = S.cut(body, tyre_env(o, .0010), k=.0030); body = S.cut(body, S.cyl(X(o.P3, -self.STAY_AT[0]), X(o.P3, self.STAY_AT[0]), .0175), S.cyl(X(ax, -(.0742 + w)), X(ax, 0), .1090), S.cyl(X(ax, 0), X(ax, (.0742 + w)), .0190), S.cyl(X(ax, rx - .0029), X(ax, rx + .0029), .1045), F.caliper_room(o, self.cal), *[S.cyl(X(o.P2, e * (.0740 + w)), X(o.P2, e * (.0814 + w)), .0160) for e in (1, -1)], *cuts, k=.0014); body = body if post is None else S.union(body, F.post_mount(o, self.cal, post), k=.0040)
        s.add(M.solid(body, .0015), tone); F.pivot_cap(s, o.P3, self.STAY_AT[1] + self.STAY_CAP, .0112, 'ano'); F.pivot_cap(s, o.P2, (.0866 + w), .0100, 'ano'); s.add(M.rod(X(ax, -(.0905 + w)), X(ax, (.0880 + w)), .0060, seg=20), 'steel'); s.add(M.bolt(X(ax, (.0852 + w)), (1, 0, 0), .0100, h=.0034, hexr=.0036, kind='dome'), 'ano')
        d_ = lambda y, z: ax + np.array([0, y, z]); hang = K.soft(K.hull((ax, .0125), (d_(-.027, .010), .0078)), .002).difference(K.disc(ax, .0061)); s.add(M.plate(hang, -(.0905 + w), -(.0838 + w), .0007), 'ano'); s.add(M.bolt(X(d_(-.027, .010), -(.0905 + w)), (-1, 0, 0), .0055, kind='cap'), 'steel', 1); return s, body

    # ------------------------------------------------------------ salıncak
    def rock(self, shape, x, holes=(), pockets=(), t=.0046, r3=.0142, r4=.0182, r5=.0132, mat='link', scale=1.15, tie=None):
        """İki yanda birer dövme plaka. x: plakanın ortası (y, z'ye göre), holes: boydan geçen pencereler, pockets: dış yüzdeki cepler, tie: iki plakayı bağlayan mil bölgesi."""
        o = self.o; r = part('rock', scale); side = S.union(slab(shape, -t, t, .0013), S.cyl(X(o.P3, -t), X(o.P3, t + .0004), r3, round_=.0010), S.cyl(X(o.P4, -t - .0004), X(o.P4, t + .0014), r4, round_=.0010), S.cyl(X(o.P5, -t), X(o.P5, t + .0010), r5, round_=.0010), k=.0010)
        side = S.cut(side, *[slab(q, -.05, .05) for q in holes], *[slab(q, t - .0024, .05, .0004) for q in pockets], k=.0010); f = F.warp_x(side, x, pad=.045); at = lambda p: float(x(np.array([p[1]]), np.array([p[2]]))[0]); mesh = f.mirror()
        if tie is not None: mesh = S.union(mesh, slab(tie[0], -tie[1], tie[1], .0016), k=.004)
        r.add(M.solid(mesh, .0011, half=True), mat); F.pivot_cap(r, o.P4, at(o.P4) + t + .0014, .0128, 'ano'); F.pivot_cap(r, o.P5, at(o.P5) + t + .0010, .0090, 'ano')
        for e in (1, -1): r.add(M.rod(X(o.P5, e * .0150), X(o.P5, e * (at(o.P5) - t + .0004)), .0085, seg=18), 'ano', 3)
        r.add(M.rod(X(o.P5, -.0235), X(o.P5, .0235), .0049, seg=14), 'steel', 1); washer(r, o.P3, at(o.P3) + t - .0004, .0404, .0112); return r

    # ------------------------------------------------------------ ön çamurluk
    def guard(self, lift=.0092, tail=.026, curl=.010, wide=(.024, .036, .038, .034, .036, .046, .044, .030)):
        """Köprünün altına bağlanan kısa plastik çamurluk: lastiğin sırtını izler, arkada bacakların ardında genişler. Açıları S[id].fend'dedir; yalnız fabrika çatalına takılır."""
        o = self.o; p = M.Part('fender'); n, m = 34, 15; A = np.radians(np.linspace(o.fend[0], o.fend[1], n)); s = np.linspace(0, 1, n); U = np.linspace(-1, 1, m); T = .0015
        rad = o.d['R'] + lift + curl * np.clip((.22 - s) / .22, 0, 1) ** 1.6 + tail * np.clip((s - .55) / .45, 0, 1) ** 1.6; w = np.interp(s, [0, .06, .18, .34, .52, .80, .94, 1], wide); t = []
        def sheet(q): return np.stack([o.axF + (rad[i] + q - .0180 * np.abs(U) ** 2.2)[:, None] * np.array([0, np.sin(a), np.cos(a)]) + (U * w[i])[:, None] * np.array([1, 0, 0]) for i, a in enumerate(A)])
        top, low = sheet(T), sheet(0); g = np.arange(n * m).reshape(n, m); q = np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4); t = np.vstack([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
        nr = unit(np.cross(np.gradient(top, axis=0), np.gradient(top, axis=1)).reshape(-1, 3)); nr *= np.sign((nr * (top.reshape(-1, 3) - o.axF)).sum(1))[:, None]
        for v, e in ((top, 1), (low, -1)):
            v = v.reshape(-1, 3); c = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); p.add((v, nr * e, t if ((c * nr[t[:, 0]]).sum() > 0) == (e > 0) else t[:, ::-1]), 'plastic')
        p.add(M.sweep(np.vstack([low[:, 0], low[-1, 1:], low[::-1, -1][1:], low[0, ::-1][1:]]), .0011, 5), 'plastic', 1); return p
