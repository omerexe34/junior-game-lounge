"""Amortisörlerin ortak parçaları: göz ve burçlar, yay, ayar düğmeleri, silindire sarılan baskı, sahne ve gölge (shocks_<marka>.py kullanır). Ölçüler mm.

Çerçeve: her parçanın kendi gözü (0, 0, 0)'da, +y öbür göze doğru, x göz cıvatası, hazne +z yanında. Gövde ile mil karşı karşıya durur (STAGE).
  Gözün 32 mm yakınında hiçbir şey |x| = 14.5'i geçmez: kulaklar (iç yüz ±15) dönerken oradan süpürür. Yayın dış yarıçapı ≤ 28, hava kutusununki ≤ 27, hazne ekseni z = 43-46.
  Yay eksenel ölçeklenir (gözden göze boy ve strok bisikletindir); tabla yerleri ve yayın modellenen boyu META'dadır (seat0, seat1, len).
"""
import numpy as np
from jf.freze import *
from jf import bake, freze
from jf.marka import mark

freze._HARF.update(json.load(open(os.path.join(os.path.dirname(os.path.abspath(freze.__file__)), 'harf_amor.json'), encoding='utf8')))
EYE, HALF, HW = 11.4, 7.8, 15.0  # göz yarıçapı, göz yarı eni, burçlarla birlikte kulağın iç yüzü
REST = {'coil': 248, 'air': 212, 'mini': 187}  # önizleme ve gölge için gözden göze boy
# Amortisörlerin kendi malzemeleri (adlar çatallarla ortaktır): shaft kaplamalı mil, dialB sıkışma ayarının düğmesi
material('shaft', ('#e3ad55', .26, .75, 0)); material('dialB', ('#1f62c9', .3, .9, 0))


# ---------------------------------------------------------------- göz ve burç
def eye(w=HALF, r=EYE - .6, y=0): return cyl((-w, y, 0), (w, y, 0), r, c=.9)
def eye_hole(): return cyl((-40, 0, 0), (40, 0, 0), 8.0)


def bushing(p, w=HALF, washer='rubber', face='shock'):
    """Gözün içindeki yatak ve iki yanındaki kademeli burç: çelik bilezik, flanşlı keçe, kulağa dayanan siyah ara halkası. Cıvata kadronundur."""
    if face: p.add(lathe([(10.6, w + .1), (EYE + .15, w - .7), (EYE + .15, .7 - w), (10.6, -w - .1)], O, X, 30, 26), face, L0)  # gözün torna yüzü: kenarı köşesiz, pahı ışık alır
    for e in (1, -1): p.add(lathe([(9.5, w - .1), (9.4, w + .5), (8.8, w + .8)], O, (e, 0, 0), 30, 40), 'label', L0); p.add(lathe([(9.6, w - .1), (8.7, w + .8)], O, (e, 0, 0), 14, 50), 'label', L1)  # keçenin çevresindeki açık renk ince halka
    for e in (1, -1):
        v = (e, 0, 0); p.add(lathe([(8.1, w - 1.0), (8.1, w), (7.0, w)], O, v, 15, 30), 'steel', L0); p.add(lathe([(8.95, w - .1), (8.95, w + 1.0), (8.6, w + 1.3), (8.0, w + 1.3)], O, v, 18, 30), washer, L0)
        p.add(lathe([(8.2, w + 1.0), (8.2, w + 1.6), (7.7, w + 1.6)], O, v, 17, 30), 'alloy', L0); p.add(lathe([(7.8, w + 1.0), (7.8, w + 2.3), (6.9, w + 3.2), (6.9, HW), (4.6, HW)], O, v, 17, 30), 'ano', L0)  # siyah ara halkası, dibinde ince parlak çizgi
        p.add(lathe([(8.9, w - .1), (8.9, w + 1.1), (8.0, w + 1.2), (6.9, HW), (4, HW)], O, v, 10, 40), 'ano', L1)
        p.add(lathe([(8.8, w - .1), (7.0, HW), (0, HW)], O, v, 7, 50), 'ano', L2); p.add(lathe([(8.6, w - .1), (6.8, HW), (0, HW)], O, v, 4, 60), 'ano', L3)


# ---------------------------------------------------------------- torna
def rounds(p, hi, lo, mat, z=0.0, seg=(36, 20, 12, 7), crease=26, keep=4, x=0.0, lo1=None):
    """Eksene ya da hazneye torna parçası: vitrin kesiti hi, telefonun kesiti lo; ikinci düzey hi'yi az köşeyle (ya da lo1 kesitini) alır. keep: kaç düzeyde durur."""
    for i, (q, k) in enumerate(((hi, L0), (lo1 or hi, L1), (lo, L2), (lo, L3))[:keep]): p.add(lathe(q, (x, 0, z), Y, seg[i], crease if i < 2 else 80), mat, k)


def groove(r, y0, y1, z=0.0): """Tornada açılan kanal: r dibin yarıçapı."""; return minus(cyl((0, y0, z), (0, y1, z), r + 12), cyl((0, y0 - 9, z), (0, y1 + 9, z), r))


def lathed(prof):
    """y ekseni çevresinde torna katısı: kesit [(yarıçap, y)]."""
    f = freze.outline(shapely.affinity.scale(unary_union([twin(Polygon([(0, prof[0][1]), *prof, (0, prof[-1][1])]))]), MM, MM, origin=(0, 0))); R, y = max(r for r, _ in prof) * MM, [v * MM for _, v in prof]
    return S.S(lambda q: f(np.hypot(q[:, 0], q[:, 2]), q[:, 1]), [-R, min(y), -R], [R, max(y), R])


def rings(r, ys, d=.012):
    """Uzun düz silindirin kesiti, ara halkalı: köşe gölgesi ortada da örneklensin. Halkalar 12 µm basamaklıdır, yoksa sadeleşirken silinir."""
    return [(r - d * (i % 2), y) for i, y in enumerate(ys)]


def threads(r, y0, y1, pitch=1.5, depth=.75): return [q for y in np.arange(y0, y1 - pitch * .5, pitch) for q in ((r - depth, y), (r, y + pitch * .38), (r, y + pitch * .62))]


def notched(n, r, dip, share=.36, k=5):
    """Çentikli tekerin üstten çizimi (x, z): n oluk, çentiğin payı share."""
    a = []; w = 2 * np.pi / n
    for i in range(n): a += [(r, (i + share / 2) * w + (1 - share) * w * t) for t in np.linspace(0, 1, k)] + [(r - dip, (i + 1 - share * .28) * w), (r - dip, (i + 1 + share * .28) * w)]
    return Polygon([(q * np.cos(t), q * np.sin(t)) for q, t in a])


def knob(p, a, axis, r, h, mat, n=12, top=None, dip=.55, hexr=1.5):
    """İki katlı ayar düğmesi: altta geniş (hızlı), üstte dar (yavaş) tırtıllı teker, tepesinde anahtar yuvası. top: üst tekerin (yarıçap, boy, malzeme)'si. -> toplam boy"""
    a, u = np.asarray(a, float), M.unit(axis); p.add(lathe([(r - 1.2, -.6), (r - 1.2, .3)], a, u, 16), 'dark', L0); dial(p, a + u * .3, u, r, h, n, mat, dip)
    H = h + .3
    if top: q, g, m = top; dial(p, a + u * (H + .25), u, q, g, max(n - 3, 8), m, dip * .8); p.add(lathe([(q, H - .3), (q, H + .3)], a, u, 14), 'dark', L0); H += g + .25
    if hexr: p.add(star(a + u * H, u, hexr, .05), 'dark', L0); p.add(facing(a + u * H, u, hexr, 5, .09), 'dark', L1)
    prof = [(r, 0), (r, h + .3), *([(top[0], h + .4), (top[0], H), (0, H)] if top else [(0, H)])]
    p.add(lathe(prof if not top or top[2] == mat else prof[:2] + [(top[0], h + .3)], a, u, 7, 50), mat, L2); p.add(lathe([(r, 0), (r * .8, H), (0, H)], a, u, 4, 60), mat, L3)
    if top and top[2] != mat: p.add(lathe([(top[0], h + .3), (top[0], H), (0, H)], a, u, 6, 50), top[2], L2)
    return H


# ---------------------------------------------------------------- yay
def coil(p, L, R, r, turns, phase=0.0, sect=1.0, near=(24, 10, 15, 7)):
    """Yay: uç sarımlar kapalı ve taşlanmış (ucun yarı kalınlığı kalır, tablanın yanından ince dil sarkmaz). sect: telin eksen boyunca basıklığı; near: yakın iki düzeyin sarım ve tel bölmeleri. Her düzeyin kendi örneklemesi vardır; üç köşeli tel ince görünmesin diye kalındır."""
    for keep, per, seg, cut in ((L0, *near[:2], 0), (L1, *near[2:], 0), (L2, 11, 4, 0), (L3, 8, 3, .4)):
        c, _ = coil_line(L, R, r, turns, phase, per, cut); v, n, t = M.sweep(c * MM, r * MM * (1.2 if seg == 3 else 1), seg); n = n.copy(); lo, hi = v[:, 1] < 0, v[:, 1] > L * MM
        n[lo], n[hi] = (0, -1, 0), (0, 1, 0); v[:, 1] = np.clip(v[:, 1], 0, L * MM); p.add((v, n, t), 'spring', keep)


def coil_line(L, R, r, turns, phase, per, cut=0.0):
    t = np.linspace(cut, turns - cut, int((turns - 2 * cut) * per) + 1); w = max(3, per // 2) | 1
    y = np.interp(t, [0, .95, turns - .95, turns], [-r * .25, r * 1.95, L - r * 1.95, L + r * .25]); y = np.convolve(np.pad(y, w // 2, mode='reflect', reflect_type='odd'), np.ones(w) / w, 'valid')
    a = t * 2 * np.pi + phase; return np.stack([np.cos(a) * R, y, np.sin(a) * R], 1), t


def side_turn(phase, n, left=False):
    """Yayın iki yanına bakan sarım yeri (x yönü): yazı orada ortalanır."""; return n + ((.5 if left else 0) - phase / 2 / np.pi) % 1


def coil_print(p, words, h, L, R, r, turns, phase, at, mat='label'):
    """Yayın telindeki baskı (oran, ölçü): harfler telin dış yüzünü izler. at: yazının ortası (sarım). Yazı 30 mm'yi geçmesin, ucu telin arkasında kalır."""
    c, t = coil_line(L, R, r, turns, phase, 60); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]); s0 = np.interp(at, t, s); T = M.unit(np.gradient(c, s, axis=0))
    for keep, tol in ((L0, 0), (L1, h * .05)):
        V, F_ = dice(words.simplify(tol) if tol else words, 3.0 if tol else 1.6, 1.1 if tol else .7); u = s0 - V[:, 0]; q = lambda a: np.stack([np.interp(u, s, a[:, i]) for i in range(3)], 1); o, d = q(c), M.unit(q(T))
        out = M.unit(o * [1, 0, 1]); up = np.cross(d, out); up *= np.sign(up[:, 1:2]); f = V[:, 1:] / r; n = out * np.cos(f) + up * np.sin(f); p.add(M._outward((o + n * (r + .08)) * MM, n, F_), mat, keep)


# ---------------------------------------------------------------- baskı
def dice(poly, du, dv):
    """Çizimi ızgaraya böler ve üçgenler: bombeli yüze sarılınca üçgenler yüzeye gömülmesin. -> köşeler (u, v), üçgenler"""
    import mapbox_earcut as ec
    x0, y0, x1, y1 = poly.bounds; V, T, k = [], [], 0; cut = lambda a, b, d: np.append(np.arange(a, b, d), b) if d else np.array([a, b])
    for a, b in zip(*(lambda q: (q, q[1:]))(cut(x0, x1, du))):
        for c, d in zip(*(lambda q: (q, q[1:]))(cut(y0, y1, dv))):
            for g in shapely.get_parts(poly.intersection(rect(a, c, b, d))):
                if g.geom_type != 'Polygon' or g.area < 1e-3: continue
                g = shapely.geometry.polygon.orient(g, 1.0); R = [np.array(r.coords)[:-1] for r in (g.exterior, *g.interiors)]; F_ = np.vstack(R); V.append(F_); T.append(ec.triangulate_float64(F_, np.cumsum([len(r) for r in R]).astype(np.uint32)).reshape(-1, 3).astype(int) + k); k += len(F_)
    return np.vstack(V), np.vstack(T)


def wrap(p, poly, R, y, ang, mat='label', z=0.0, far=False, lift=.12, near=False):
    """Yazıyı y eksenli silindire sarar, okuma yönü eksen boyunca. ang: ortasının açısı (0 ön +z, 90 sol +x); iki yanda da yazının üstü öne (+z) bakar.
    far: 2. düzeyde de sadeleşmiş harfleri kalır (iri yazı). 4.2 mm'den kısa yazı oyunda okunmaz, yalnız vitrinde durur."""
    e = -1 if np.sin(np.radians(ang)) < -.01 else 1; g0 = shapely.affinity.scale(poly, e, e, origin=(0, 0)); tall = poly.bounds[3] - poly.bounds[1] > 4.2 and not near
    for keep, tol, dv, up in ((L0, .06, 2.4, 0), (L1, .24, 4.4, .08), (L2, .32, 5.0, .4))[:(3 if far else 2) if tall else 1]:
        V, T = dice(g0.simplify(tol) if tol else g0, 0, dv); w = np.radians(ang) - V[:, 1] / R; n = np.stack([np.sin(w), 0 * w, np.cos(w)], 1); q = n * (R + lift + up); q[:, 1] = y + V[:, 0]; q[:, 2] += z; p.add(M._outward(q * MM, n, T), mat, keep)


def fit(poly, w):
    """Yazıyı en çok w boyuna küçültür."""
    a, _, b, _ = poly.bounds; k = min(1, w / (b - a)); return shapely.affinity.scale(poly, k, k, origin=(0, 0))


def beside(*parts, gap=2.0):
    """Çizimleri yan yana dizer, ortalar."""
    out, x = [], 0
    for g in parts: a, _, b, _ = g.bounds; out.append(shapely.affinity.translate(g, x - a)); x += b - a + gap
    return shapely.affinity.translate(unary_union(out), -(x - gap) / 2)


# ---------------------------------------------------------------- iki yanın ortak parçaları
def lever(p, a, r, h, reach, dirs, mat='dialB'):
    """Tırmanma mandalı: haznenin ucunda dönen halka ve yana uzanan parmak. dirs: parmağın (x, z) yönü."""
    x, y, z = a; d = M.unit(np.array([dirs[0], dirs[1]], float)); tip = np.array([x, z]) + d * reach; q = outer(inner(many(disc(x, z, r), hull(disc(*(np.array([x, z]) + d * r * .5), r * .52), disc(*tip, 2.6))), 3), .8)
    f = prism(q, y - h, y, 'y', c=.6); mill(p, f, mat, .45, err=(.08, .4, .9, 2.4), mid=f)


def valve(p, y, r, mat='ano'):
    """Hava supabı: omuzdan yana çıkan kovan ve tırtıllı kapağı."""
    u = M.unit((.9, -.16, .42)); a = np.array([.9, 0, .42]) * r + [0, y, 0]; p.add(lathe([(5.6, -3), (5.6, 1.4), (5.0, 2.0), (4.2, 2.0)], a, u, 20), 'shock', L0); dial(p, a + u * 2.0, u, 4.3, 4.6, 9, mat, .35); p.add(lathe([(5.2, -3), (4.4, 6.4), (0, 6.6)], a, u, 6, 50), mat, L23)


def rebound(p, neck, y=14.6, mat='shockC', n=24, h=3.6):
    """Gözün üstünde mile geçen geri tepme tekeri."""
    f = prism(notched(n, neck + 1.0, .7, .5, 2), y, y + h, 'y', c=.5); mill(p, f, mat, .45, keep=2, err=(.12, .5, .85, 2.4)); [p.add(lathe([(neck - 1, y - .2), (neck + .8, y), (neck + .8, y + h), (neck - 1, y + h + .1)], O, Y, n_, 40), mat, k) for n_, k in ((20, L1), (11, L2), (6, L3))]


def shaft_eye(p, neck, top=14.4, half=12.6, err=(.5, .9, 1.3, 2.6), nw=1.0):
    """Mil yanının gözü: göz, yanları düzleşen boyun."""
    f = add(eye(), meet(add(prism(hull(disc(0, 0, 10.8), rect(-half + .1, 11, half - .1, 14)), -9.4, 9.4, c=1.2), cyl((0, 8, 0), (0, top, 0), neck, c=1.0), k=1.0), box((0, 8, 0), (half, 30, 40)), c=.8), k=1.2)
    mill(p, minus(f, eye_hole(), c=.5), 'shock', .5, far=f, err=err, nw=nw); bushing(p)


def air_shaft(name, r, plate, L, neck, knob_=None, ring=66, wheels=1, teeth=24):
    """Havalı amortisörün mil yanı: göz, (varsa) geri tepme tekerleri, dip kapağı, kaplamalı gövde ve yol halkası. r: gövdenin, plate: kapağın yarıçapı."""
    p = M.Part(name + '.shaft'); p.opt = {'scale': .5}; shaft_eye(p, neck); y = 14.6
    if knob_:
        for i in range(wheels): rebound(p, neck - .9 * i, y + 3.0 * i, n=teeth, h=3.6 if wheels == 1 else 2.7)
        y += 3.8 if wheels == 1 else 6.1
    rounds(p, [(neck - 1.5, y - .6), (neck, y), (plate - 1.6, y + 1.6), (plate, y + 2.6), (plate, y + 5.6), (plate - .8, y + 6.4), (r + .4, y + 6.6)], [(neck - 1, y - .4), (plate, y + 2), (plate, y + 6), (r - .4, y + 6.6)], 'ano', 0, (32, 17, 12, 7))
    t = y + 6; rounds(p, [*rings(r, (t, ring - 4, ring + 4)), (r, L), (0, L)], [(r + .1, t), (r + .1, 70), (r + .1, L), (0, L)], 'shaft', 0, (34, 18, 13, 7))
    rounds(p, [(r, ring - 1.2), (r + 1.2, ring - .6), (r + 1.2, ring + .6), (r, ring + 1.2)], None, 'rubber', 0, (30, 15, 0, 0), crease=50, keep=2); return p


def mouth(p, y, r0=18.6, r1=14.3):
    """Hava kutusunun ağzı: ince milin çevresini kapatan basamaklı keçe yatağı."""
    rounds(p, [(r0, y - .4), (r0 - .8, y + 1.0), (17.0, y + 1.4), (17.0, y + 2.4), (16.2, y + 3.0)], [(r0, y - .4), (17.2, y + 1.6), (r1, y + 3.2)], 'ano', 0, (36, 20, 12, 7)); p.add(lathe([(16.3, y + 2.9), (16.0, y + 3.6), (r1, y + 3.6)], O, Y, 34), 'rubber', L0); p.add(lathe([(16.4, y + 2.8), (r1, y + 3.4)], O, Y, 20), 'rubber', L1)


def gauge(p, r, y0, step=7.5, font='ince', ters=True):
    """Koyu gövdedeki beyaz çökme cetveli: iki yanda çizgiler ve yüzdeler. ters: mil yanındaki boruda yazı döner."""
    g = many(*[many(rect(i * step - .32, -2.6, i * step + .32, 2.8), moved(word(font, f'{(i + 1) * 10}', 2.5, .04), i * step + 3.4, 1.6)) for i in range(4)], moved(word(font, 'SAG %', 2.5, .06), 11, -5.4))
    k = -1 if ters else 1; g = shapely.affinity.scale(moved(g, -13, 0), k, k, origin=(0, 0))  # mil gövdeye karşıdan bakar: yazı hava kutusununkiyle aynı yöne okunsun
    for s in (1, -1): wrap(p, g, r, y0 + 13, s * 78, 'label', 0, lift=.3, near=True)


def collar(p, r, y0, seat, mat='ano', n=16, dip=1.9, share=.36, R=23.4, lip=25.0, tab='ano'):
    """Ön yükleme bileziği: sıkma yarıklı tırtıllı somun ve yayın oturduğu ince tabla. r: gövde borusunun yarıçapı."""
    y1 = seat - 2.8; col = minus(prism(notched(n, R, dip, share, 3), y0, y1, 'y', c=.5), cyl((0, y0 - 9, 0), (0, y1 + 9, 0), r - .3), prism(rect(-.7, 10, .7, 40), y0 - 9, y1 + 9, 'y')); mill(p, col, mat, .5, keep=2, err=(.12, .5, .85, 2.4))
    for m, k in ((26, L1), (12, L2), (7, L3)): p.add(lathe([(r - 1, y0), (R - .8, y0 + .2), (R - .8, y1 - .1)], O, Y, m, 40), mat, k); p.add(lathe([(R - .8, y1 - .1), (lip - .1, y1 + .5), (lip - .1, seat), (r - .5, seat)], O, Y, m, 40), tab, k)
    p.add(lathe([(r, y1 - .2), (lip - .8, y1 - .2), (lip, y1 + .5), (lip, seat - .6), (lip - .5, seat), (r + 1.2, seat), (r + 1.0, seat + 2.6), (r, seat + 3)], O, Y, 32, 30), tab, L0); screw(p, (4.6, (y0 + y1) / 2, R - 2.8), X, 2.5, mat='steel', far=None, near=False)


def cup(p, seat, y0, neck, spokes, arc=26, mat='ano', slot=7.2):
    """Milin ucundaki yay tablası: yandan takılan C yuva ve pencereler. y0: altı, neck: orada koninin yarıçapı; spokes: pencere sayısı, arc: pencerenin yarı açısı."""
    body = add(meet(cyl((0, y0, 0), (0, seat, 0), 25.2, c=1.0), cyl((0, y0 - 3.6, 0), (0, y0 + 5.4, 0), neck - 1, neck + 23), c=.5), cyl((0, seat - 3.5, 0), (0, seat + 3.7, 0), 16.8, c=.8)); hole = cyl((0, 0, 0), (0, 60, 0), 7.3); sl = prism(rect(-slot, -40, slot, 0), 0, 60, 'y')
    pts = lambda a: [(q * np.sin(t), q * np.cos(t)) for q, e in ((18.8, 1), (22.6, -1)) for t in np.radians(a + e * np.linspace(-arc, arc, 7))]; W = [prism(outer(Polygon(pts(a)), 1.4), 0, seat + 1, 'y') for a in np.arange(spokes) * 360 / spokes if abs((a - 180 + 180) % 360 - 180) > 24]
    mill(p, minus(body, hole, sl, *W, c=.4), mat, .5, far=body, err=(.5, .9, 1.3, 2.6), nw=1.0, mid=minus(body, hole, sl))


def bumper(p, prof, lo, band=None):
    rounds(p, prof, lo, 'rubber', 0, (22, 12, 9, 0), crease=50, keep=3)
    if band: a, b, r = band; p.add(lathe([(r - .3, a), (r, a + .3), (r, b - .4), (r - .5, b), (7.0, b)], O, Y, 24), 'label', L0)


# ---------------------------------------------------------------- gövde kalıpları
def bridge(z, lo0, lo1, hi0, hi1, r=8):
    """Köprünün yan çizimi: altı içbükey kavisli, üstü düz iner."""
    return inner(many(Polygon([(0, lo0), (z, lo1), (z, hi1), (0, hi0)]), rect(-4, lo0 - 2, 9, hi0 + 4), rect(z - 7, lo1 - 5, z, hi1 + 5)), r)


def cast(p, f, cut, mid=1): mill(p, minus(f, *cut, c=.5), 'shock', .5, far=f, err=(.55, 1.0, 1.3, 2.6), nw=1.0, mid=minus(f, *cut[:mid])); bushing(p)


def shoulder(p, prof): """Havalı gövdenin omzu: dövme başın üstüne oturan ayrı torna yüzü, bombesi düzgün parlar."""; rounds(p, prof, [prof[0], prof[2], prof[-2], prof[-1]], 'shock', 0, (36, 20, 13, 8), crease=34)


def tank(p, z, r, y0, y1, belt=None, cap='shock', mat='shock'):
    """Hazne: boru, (varsa) kuşak olukları, yuvarlak omuzlu kapak ve gaz supabı."""
    b = [q for y in (belt or ()) for q in ((r, y - .9), (r - .9, y - .6), (r - .9, y + .6), (r, y + .9))]; rounds(p, [(r, y0), *b, *rings(r, (y0 + 12, y1 - 6)), (r - .6, y1 - 5.4), (r - .6, y1 - 4.6)], [(r, y0), (r, (y0 + y1) / 2), (r, y1 - 5)], mat, z, (30, 17, 12, 7))
    dome_ = [(r - .6, y1 - 4.8), (r, y1 - 4.4), (r, y1 - 1.6), (r - 1.0, y1 + 1.2), (r - 3.4, y1 + 3.2), (r - 6.2, y1 + 4.0), (6.2, y1 + 4.2)]; rounds(p, [*dome_, (6.2, y1 + 3.0), (4.7, y1 + 3.0), (4.7, y1 + 6.4), (4.0, y1 + 7.0), (0, y1 + 7.0)], [(r, y1 - 5), (r, y1 - 1.4), (r - 3.0, y1 + 3.4), (0, y1 + 4.2)], cap, z, (30, 17, 12, 7), crease=34)


def coil_side(name, wheels, seat, spokes, arc, prof, lo, band=None, mat='ano', r=7.0, n=14, slot=7.2, cone=12.4):
    """Yaylı amortisörün mil yanı: göz, geri tepme tekerleri, yay tablası, mil ve takoz (prof, lo: kesiti; band: açık renk halkası)."""
    p = M.Part(name + '.shaft'); p.opt = {'scale': .5}; shaft_eye(p, 13.0); y = 14.6
    for i in range(wheels): rebound(p, 13.4 - .9 * i, y + 3.2 * i, h=4.2 if wheels == 1 else 2.8, n=n)
    cup(p, seat, seat - 7.2, cone, spokes, arc, mat, slot)
    rounds(p, [*rings(r, (18, 49, 60, 118)), (r, 134), (0, 134)], [(r + .1, 18), (r + .1, 80), (r + .1, 134), (0, 134)], 'shaft', 0, (30, 16, 8, 5)); bumper(p, prof, lo, band); return p


def rows(p, R, y, z, lines, far=0):
    """Eksen boyunca okunan satırlar, iki yanda: (çizim, açı, malzeme); far. satır telefonda da kalır."""
    for s in (1, -1):
        for i, (g, a, mat, *up) in enumerate(lines): wrap(p, g, R, y, s * a, mat, z, i == far or bool(up) and mat != 'label', lift=up[0] if up else .12)


# ---------------------------------------------------------------- toplama
def stage(P, id, kind, frame=None, L=None, spring=None):
    """Amortisörü L boyunda toplar: mil karşıdan bakar, yay iki tabla arasına ölçeklenir. frame: sonucun hangi parçanın çerçevesinde isteneceği."""
    L = (L or REST[kind]) * MM; I = np.eye(3); Q = {'body': (I, O), 'yazih': (I, O), 'yazik': (I, O), 'yazib': (I, O), 'shaft': (np.diag([1., -1, -1]), np.array([0, L, 0]))}
    if spring: s0, s1, n = (v * MM for v in spring); k = (L - s0 - s1) / n; Q['spring'] = Q['yazi'] = (np.diag([1., k, 1.]), np.array([0, s0, 0]))
    R0, t0 = Q[frame or 'body']; J = np.linalg.inv(R0); out = []
    for k, (R, t) in Q.items():
        if f'{id}.{k}' in P: q = M.Part(); q.merge(P[f'{id}.{k}'], J @ R, J @ (t - t0)); out.append(q)
    return out


def shop(KIND, SPRING, PIG={}, CAN={}, ROUND=(), INTO=()):
    """Modülün sahnesi, gölgesi ve META'sı. KIND: {kimlik: 'coil' | 'air' | 'mini'}, SPRING: {kimlik: (seat0, seat1, len)}, PIG ve CAN: baskıların ortası, haznede (y, z), hava kutusunda y; mm.
    META[kimlik]: seat0, seat1, len (yaylıda), yazih, yazik ([y, z]: JS baskıyı bu noktada ters çevirir, hazne altta duran kadroda yazı baş aşağı kalmasın). ROUND: kutusunun yazısı çevre boyunca okunan gövdeler (üçüncü sayı 1), onlar gözleri alttayken döner. INTO: gövde borusu mil yanındaki kutuya giren amortisörler."""
    def SCENE(P):
        ids = [k for k in KIND if k + '.body' in P]; out = []
        for i, k in enumerate(ids):
            for q in stage(P, k, KIND[k], None, None, SPRING.get(k)): s = M.Part(); s.merge(q, None, (((len(ids) - 1) / 2 - i) * .11, 0, 0)); out.append(s)
        return out
    def around(P, n): return {k: v for k, v in P.items() if k == n} if n.endswith('.shaft') else {k: v for k, v in P.items() if k != n[:-5] + '.shaft'} if n[:-5] in INTO else P  # mil gövdeye girip çıkar: duruştaki gölgesi yola çıkan altını kararttığı için yalnız kendi gölgesi pişer
    def OCCLUDERS(P): return {n: bake.Occluder(stage(around(P, n), n.split('.')[0], KIND[n.split('.')[0]], n.split('.')[1], None, SPRING.get(n.split('.')[0]))) for n in P}
    return SCENE, OCCLUDERS, {k: {**dict(zip(('seat0', 'seat1', 'len'), (round(v * MM, 5) for v in SPRING.get(k, ())))), **({'yazih': [round(v * MM, 5) for v in PIG[k]]} if k in PIG else {}), **({'yazik': [round(CAN[k] * MM, 5), 0, *([1] if k in ROUND else [])]} if k in CAN else {})} for k in KIND}


BAKE = {'reach': .05, 'ao_floor': .3}
GROUND = None
LIBS = ('jf/freze.py', 'jf/harf_amor.json', 'parts/shocks_ortak.py')
