"""Fren takımlarının ortak parçaları: gidon kelepçesi, mafsal, hortum bağlantısı, balata, ayak ve cıvatalar (fren_*.py kullanır). Ölçüler mm.

Kol çerçevesi: kelepçenin ortası gidon ekseninde (0, 0, 0); +x dışarı, +y yukarı, +z ileri; delik yarıçapı 11.15. Sol kol çizilir, sağdaki aynasıdır.
  İşaret parmağı x = 66'nın çevresinde (58-74) durur; kolun ön yüzü orada gidon ekseninden 58-62 mm ötededir.
Kaliper çerçevesi: balata merkezi disk düzleminde (0, 0, 0); +x dışarı (sol), +y dingilden dışarı, +z teğet. Dingil y = -94, disk yarıçapı 101.5 (y = 7.5'e dek),
  kulakların oturma yüzü y = -12.5, cıvata eksenleri x = 10.5, z = ±37. Gövde diskin iki yanında 17.5 mm'yi geçmez; ayaklar |z| < 25'e dek ince kalır (önde çatal bacağı).
"""
import numpy as np
from jf.freze import *
from jf import bake, frame as FR

AXLE, SEAT, EAR, PX = -94.0, -12.5, 37.0, FR.POST_X * 1e3
SLOT = 2.9  # disk yarığının yarı eni (perçinli diskler değmeden geçer)
HOSE_D = M.unit((0, .82, .57))  # hortumun kaliperden çıkış yönü: önde bacağın arkasından yukarı, arkada zincir maşası boyunca ileri
BORE = 11.15
# Frenlerin kendi malzemeleri: brakeB ikinci gövde rengi (kelepçe, kapak), bolt vidalar, brakeL baskı
material('brakeB', ('#1b1c1f', .4, .6, 0)); material('bolt', ('#b9bdc1', .28, 1, 0)); material('brakeL', ('#e9e9e6', .5, 0, 0))


# ---------------------------------------------------------------- kol: kelepçe
def bore(): return cyl((-40, 0, 0), (40, 0, 0), BORE)


def clamp2(p, w=5.6, ro=14.5, lug=15.8, r=4.7, mat='brakeB', d=4, bolt_mat='bolt', h=2.6, sink=5.2, c=.9):
    """İki vidalı kelepçenin arka yarısı (gidonun sürücü yanı): yandan üç dairenin teğetleriyle çizilen yastık biçimi, başlar arkadaki yuvalarda.
    -> gövdeyle birleşecek ön yarı (katı)"""
    side = hull(disc(0, 0, ro), disc(0, lug, r), disc(0, -lug, r)); full = prism(side, -w, w, c=c); split = lambda z0, z1: prism(rect(z0, -60, z1, 60), -30, 30)
    seat = [cyl((0, e * lug, -sink), (0, e * lug, -30), 4.0) for e in (1, -1)]; back = minus(meet(full, split(-60, -.35), c=.3), bore(), *seat, c=.5)
    mill(p, back, mat, .5, hide=tube_in(BORE), err=(.07, .35, .85, 2.4), far=minus(meet(full, split(-60, 0)), bore()))
    for e in (1, -1): screw(p, (0, e * lug, -sink), (0, 0, -1), d, h=h, mat=bolt_mat, far=.4, tall=True)
    return meet(full, split(.35, 60), c=.3)


def clamp1(p, w=5.6, ro=14.4, mat='brakeB', top=35, lug=(8.6, 16.4), d=5, bolt_mat='bolt', h=3.2):
    """Menteşeli tek vidalı kelepçenin arka yarısı: üstte pim, altta vida kulağı. -> gövdeyle birleşecek ön yarı (katı)"""
    a = np.radians(top); hy, hz = 14.0 * np.cos(a), 14.0 * np.sin(a)
    split = Polygon([(hz + .4, hy), (hz + 40, hy + 30), (60, -60), (lug[0] - .5, -60), (lug[0] - .5, -11), (0, 0)])
    front = prism(split, -30, 30); knuckle = cyl((-w, hy + .6, hz), (w, hy + .6, hz), 3.5, c=.7)
    ear = prism(fil([(-1, -9), (-1, -14), (lug[0] - 6.2, -20.6, 2), (lug[1], -20.6, 1.6), (lug[1], -9)]), -w, w, c=.9)
    full = add(cyl((-w, 0, 0), (w, 0, 0), ro, c=.9), ear, k=.8)
    band = minus(minus(add(full, knuckle), bore(), c=.5), front, box((0, hy + .6, hz), (2.1, 5, 5)))
    mill(p, band, mat, .5, hide=tube_in(BORE))
    pin(p, (0, hy + .6, hz), (1, 0, 0), 1.6, -w, w + .35, bolt_mat, seg=10); pin(p, (0, hy + .6, hz), (-1, 0, 0), 1.6, -w, w + .35, bolt_mat, seg=10)
    screw(p, (0, -16.4, lug[1] - 1.2), (0, 0, 1), d, h=h, mat=bolt_mat, far=.2, tall=True)
    return meet(add(full, box((0, hy + .6, hz), (1.8, 3.2, 3.2), 1.2)), front)


def pivot(p, at, y1, y0=None, r=4.4, mat='bolt', seg=18, ring=None):
    """Kolun mafsal mili: üstte yıldız yuvalı baş (ring: altındaki bileziğin rengi), altta düz uç."""
    x, z = at
    if ring: turned(p, [(r + 1.1, -.4), (r + 1.1, .5), (r + .7, .9), (r * .5, .9)], (x, y1, z), Y, ring, seg)
    b = .9 if ring else 0; pin(p, (x, y1 + b, z), Y, r, -.5, .95, mat, hexr=r * .52, seg=seg, far=True); pin(p, (x, (y0 if y0 is not None else -y1), z), -Y, r * .86, -.5, .7, mat, seg=12)


def prints(name, fn):
    """Kolun yazıları ayrı parçadır: fn(p, flip) sol (yaziL) ve aynalanacak sağ kol (yaziR) için bir kez çağrılır."""
    def one(k, flip): q = M.Part(f'{name}.{k}'); q.opt = {'scale': .3}; fn(q, flip); return q
    return {f'{name}.yaziL': lambda: one('yaziL', False), f'{name}.yaziR': lambda: one('yaziR', True)}


# ---------------------------------------------------------------- kaliper
def slot(): return cyl((-SLOT, AXLE, 0), (SLOT, AXLE, 0), 104.6)


def foot(top=-2.6, r=6.0, reach=20.0, knee=26.0, w=4.2, x0=None, c=.8):
    """İki bağlantı ayağı: altı kulağa oturan düz yüz, üstü pul yüzü. reach: gövdenin içine girdiği z; kol knee'ye kadar dar ve içeride."""
    q = PX - 3.2 if x0 is None else x0; one = lambda e: many(hull(disc(q, e * reach, w), disc(q, e * knee, w)), hull(disc(q, e * knee, w), disc(PX, e * EAR, r)))
    return prism(many(one(1), one(-1)), SEAT, top, 'y', c=c)


def gusset(z0=24.0, z1=31.0, y1=4.5, x=(3.4, 10.4), c=.8):
    """Ayak kolundan gövdenin omzuna çıkan destek (iki uçta)."""
    g = fil([(z0, SEAT + 2), (z1, SEAT + 2), (z1, -2.8, 2), (z1 - 3.4, y1 - 3.0, 3), (z0, y1)]); return prism(many(g, shapely.affinity.scale(g, -1, 1, origin=(0, 0))), *x, c=c)


def foot_bolts(p, top=-2.6, mat='bolt', d=6, washer='bolt', h=5.0):
    """Konik pul çifti ve M6 cıvata (torx): kaliper pulların üstünde diske paralel ayarlanır."""
    for e in (1, -1):
        c = np.array([PX, top, e * EAR]); p.add(lathe([(5.6, -.2), (5.6, 1.0), (4.7, 1.9), (5.5, 2.4), (5.5, 3.3), (4.2, 3.3)], c, Y, 13, 40), washer, L0)
        p.add(lathe([(5.4, -.2), (5.4, 3.2), (4.4, 3.2)], c, Y, 8, 40), washer, L1); screw(p, c + [0, 3.2, 0], Y, d, h=h, mat=mat, far=.2, tall=True, seg=13)


def banjo_end(at, d=HOSE_D, L=16.5): """Hortumun başladığı nokta (mm)."""; return np.asarray(at, float) + [2.8, 0, 0] + M.unit(d) * L


def banjo(p, at, mat='ano', bolt_mat='bolt', d=HOSE_D, L=16.5, r=5.9):
    """Döner hortum başlığı: x eksenli göz, içinden geçen cıvata, boyun ve pres kovan. at: gözün oturduğu yüzün ortası (dış yüz +x)."""
    q = np.asarray(at, float); m = q + [2.8, 0, 0]; d = M.unit(d)
    p.add(lathe([(r - .8, 0), (r, .7), (r, 4.9), (r - .8, 5.6), (3, 5.6)], q, X, 16, 40), mat, L0); p.add(lathe([(r, 0), (r, 5.3), (0, 5.3)], q, X, 9, 50), mat, L1)
    screw(p, q + [5.6, 0, 0], X, 4, r=4.3, h=2.6, mat=bolt_mat, far=.2, seg=14)
    p.add(lathe([(2.6, 4.2), (2.6, 7.6), (3.4, 8.0), (3.4, 9.4), (3.0, 9.8), (3.0, L - 1), (3.4, L - .6), (3.4, L), (2.6, L + .3)], m, d, 11, 40), mat, L0)
    p.add(lathe([(3.1, 3), (3.1, L), (0, L)], m, d, 7, 50), mat, L1)


def tab(poly, x0, x1):
    """Pahsız ince sac: x yönünde kalın, çizim (z, y)."""
    P = shapely.affinity.affine_transform(poly, [0, MM, MM, 0, 0, 0]); return M.plate(P, x0 * MM, x1 * MM, bevel=0.0, res=1e-4)


def pads(p, spans, y0=5.0, y1=19.5, top=.5, x=(3.7, 5.6), mat='steel', hole=1.4, keep=L0):
    """Balataların pencereden görünen çelik sırtları: tepesi daralan, delikli kulak. spans: her balatanın z aralığı; y0: pencerenin tabanının altı."""
    for a, b in spans:
        m, h = (a + b) / 2, (b - a) / 2; g = Polygon([(m - h, y0), (m + h, y0), (m + h, y0 + 5.2), (m + h * (top + .1), y1 - 6.5), (m + h * top, y1 - 1), (m + h * (top - .12), y1), (m - h * (top - .12), y1), (m - h * top, y1 - 1), (m - h * (top + .1), y1 - 6.5), (m - h, y0 + 5.2)])
        if hole: g = g.difference(Point(m, y1 - 3.0).buffer(hole, quad_segs=2))
        for e in (1, -1): p.add(tab(g, *sorted((e * x[0], e * x[1]))), mat, keep)


def ring(p, c, out, r0=8.35, r1=11.7, h=1.1, mat='brakeC', seg=26, near=True, far=True):
    """Piston yuvasının çevresindeki renkli halka. near: iyi görünen (dış) yan; far: en uzakta da kalır. c: yuvanın yüzü, out: +1 dış, -1 iç yan."""
    w = (out, 0, 0); full = [(r1, -1.0), (r1, h * .55), (r1 - .6, h), (r0 + .6, h), (r0, h * .5), (r0, -1.4)]
    p.add(lathe(full if near else [(r1, -1), (r1 - .2, h), (r0 + .2, h), (r0, -1.2)], c, w, seg if near else seg * 2 // 3, 40), mat, L0)
    p.add(lathe([(r1, -1), (r1 - .2, h), (r0 + .2, h), (r0, -.8)], c, w, 14 if near else 10, 50), mat, L1); p.add(flat_ring(c, w, r0 - .5, r1 + .2, 10, h + .2), mat, L23 if near and far else L2)


# ---------------------------------------------------------------- paket
def meta(pivot, hose, cal, pull=.30, d=HOSE_D, back=(13.0, 16.5)):
    """JS'in okuduğu ölçüler (mm verilir, m yazılır). pivot, axis, pull: kolun mafsalı ve çekiş açısı; hose: hortumun koldan, cal: kaliperden çıktığı nokta ve yön;
    back: bağlantının çizilmediği uzak düzeylerde (kolda 3, kaliperde 2 ve 3) hortum ucunun geri çekildiği pay."""
    return {'pivot': FR.vec(v3(pivot)), 'axis': [0, 1, 0], 'pull': pull, 'hose': [FR.vec(v3(hose)), [-1, 0, 0]], 'cal': [FR.vec(v3(cal)), FR.vec(M.unit(d))], 'back': [round(b * MM, 4) for b in back]}


def disc_ring(): return M.Part('disk').add(M.plate(Point(0, AXLE * MM).buffer(.1015, quad_segs=24).difference(Point(0, AXLE * MM).buffer(.0865, quad_segs=24)), -.0009, .0009, bevel=0.0), 'rotor')


def OCCLUDERS(P):
    """Köşe gölgesi: kol kendi parçalarından ve gidondan, kaliper kendinden ve diskten gölge alır (ikisinin çerçevesi ayrıdır, üst üste durmazlar)."""
    bar = M.Part('gidon').add(rod((-70, 0, 0), (30, 0, 0), 11.1, seg=24, c=.01), 'bar').add(rod((30, 0, 0), (150, 0, 0), 15.5, seg=24, c=.01), 'grip'); rim, out = disc_ring(), {}
    for n in P:
        k, cal = n.split('.')[0], n.endswith('.cal'); own = [P[m] for m in P if m.split('.')[0] == k and m.endswith('.cal') == cal and '.yazi' not in m]; out[n] = bake.Occluder(own + [rim if cal else bar])
    return out


BAKE = {'reach': .07}  # küçük parça: gölge 7 cm'den uzağa bakmaz
GROUND = None
