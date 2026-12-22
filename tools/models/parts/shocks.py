"""Amortisörler: hazneli yaylı DH (coil), hazneli havalı enduro (air), kısa ve haznesiz havalı (airs).
Çerçeve: her parçanın kendi gözü (0,0,0)'da, +y öbür göze, x göz cıvatası, hazne +z yanında.
Gözün 32 mm yakınında hiçbir şey |x| = 14.5 mm'yi geçmez: salıncak ve kadro kulakları (iç yüz ±15 mm) dönerken oradan süpürür."""

import numpy as np
import shapely
from shapely import affinity
from jf import sdf as S, mesh as M, frame as F
from parts.forks import FAR, HIGH, LAST, MID, NEAR, PLAY, Low, Model, Shade, dial, disc_y, peg, prism, screw, shown, stable, swap, turn

EYE, HALF, HW = 0.0114, 0.0078, 0.0145  # göz yarıçapı, göz yarı genişliği, donanımla birlikte yarı genişlik
C_SEAT0, C_SEAT1, C_END, C_LEN = 0.0540, 0.0300, 0.1240, 0.1590  # yay tablaları, yaylı gövdenin ucu, yayın modellenen boyu
A_END, S_END = 0.1285, 0.1175  # havalı gövdelerin ucu
Zc, Rc, Za, Ra = 0.0445, 0.0158, 0.0432, 0.0154  # hazne ekseni ve yarıçapı: yaylı, havalı
O, X, Y = (0, 0, 0), (1, 0, 0), (0, 1, 0)
H = 0.0007
LOD = (1.20, 1.10, 1.40, 1.05)  # düzey başına sadeleştirme eşiği çarpanı


# ---------------------------------------------------------------- ortak
def at(y, z, r):
    return (0, y, z), r


def eye_ring():
    return S.cyl((-HALF, 0, 0), (HALF, 0, 0), EYE, round_=0.0011)


def solid(p, body, far, *cuts):
    """Baş gövdesi: göz deliği ve cepler yakında; en uzakta deliksiz kaba biçim."""
    eye = S.cyl((-0.03, 0, 0), (0.03, 0, 0), 0.0079)
    p.cast(M.solid(S.cut(body, eye, *cuts, k=0.0007), H, half=True), 'shock', 3)
    p.cast(M.solid(far, 0.0030, half=True), 'shock', LAST)


def eye_hardware(p):
    """Küresel yatak: çelik dış halka, bilya, toz keçesi ve kulağa dayanan kademeli burç."""
    race = [(0.0080, 0.0072), (0.0073, 0.0074), (0.0068, 0.0066)]
    ball = [(0.0067, 0.0066), (0.0062, 0.0082), (0.0050, 0.0090)]
    bush = [(0.0050, 0.0088), (0.0072, 0.0092), (0.0074, 0.0098), (0.0074, 0.0116), (0.0066, 0.0126), (0.0066, HW - 0.0003), (0.0063, HW), (0, HW)]
    p.both(M.lathe(race, O, X, 20, crease=30), 'steel', NEAR)
    p.both(M.lathe(ball, O, X, 20, crease=60), 'steel', NEAR)
    swap(
        p,
        M.lathe(bush, O, X, 20, crease=30),
        Low([(0.0082, 0.0070), (0.0073, 0.0074), (0.0073, 0.0120), (0.0064, HW), (0, HW)], O, X, 9),
        'ano',
        6,
        True,
    )
    # uzakta yalnız burç: etekli ucu göz deliğini örter, arkası görünmesin
    p.both(M.lathe([(0.0094, 0.0074), (0.0074, 0.0076), (0.0067, HW), (0, HW)], O, X, 6, crease=30), 'ano', MID)
    p.both(M.lathe([(0.0078, 0.0070), (0.0070, HW), (0, HW)], O, X, 4, crease=30), 'ano', LAST)


def spin(p, hi, lo, mat, z=0.0, seg=36, far=FAR, n=12, crease=25):
    """Eksene ya da hazneye torna parçası: vitrin kesiti hi, oyun kesiti lo."""
    swap(p, M.lathe(hi, (0, 0, z), Y, seg, crease=crease), Low(lo, (0, 0, z), Y, n), mat, far)


def tube(p, r, ys, mat, seg, n, cap=False):
    """Uzun düz silindir, `ys` halkalarından bölünür: köşe gölgesi yalnız iki uçta değil, ortada da örneklensin.
    Bölümler 10 µm basamaklıdır; yoksa kaynaşır ve sadeleşirken ara halkalar silinir."""

    def ring(ys, k, keep):
        for i, (a, b) in enumerate(zip(ys, ys[1:])):
            q = r - 1e-5 * (i % 2)
            end = [(0, b)] if cap and b == ys[-1] else []
            p.add(M.lathe([(q, a - 2e-5), (q, b), *end], O, Y, k, crease=30), mat, keep)

    n = Low([(r, 0)], n=n).n
    ring(ys, min(seg, stable(r, 0.00026)), NEAR)  # halkalar köşe eksiltirse araları çatlar
    ring(ys, n[0], 6)
    for k, keep in zip(n[1:], (MID, LAST)):
        ring([ys[0], ys[len(ys) // 2], ys[-1]], k, keep)


def sleeve(p, R, y0, y1, z):
    """Hazne yuvasının dış yüzü: SDF gövdesinin üstüne vitrinde tornalı kabuk; ağzı ve ışığı pürüzsüz döner."""
    e = 0.00026  # çokgenin kiriş ortası da gövdenin dışında kalsın
    a = [(R - 0.0012, y0 - e), (R + e, y0 + 0.0018), (R + e, y1 - 0.0010), (R - 0.0008, y1 + e)]
    p.add(M.lathe(a, (0, 0, z), Y, 24, crease=30), 'shock', NEAR)


def wrap(poly, R, y, ang, z=0.0, step=0.0016):
    """Düz çizimi (u: boy, v: çevre) R yarıçaplı dik silindire sarar; ang: ortasının açısı (0 ön, 90 sol).
    Çevre boyunca dilimlenir ki üçgenler yüzeye gömülmesin."""
    import mapbox_earcut as ec

    a, b, c, d = poly.bounds
    V, N, T, k = [], [], [], 0
    cuts = np.arange(np.floor(b / step), np.ceil(d / step) + 1) * step
    for lo, hi in zip(cuts, cuts[1:]):
        q = poly.intersection(shapely.box(a - 1, lo, c + 1, hi))
        for g in getattr(q, 'geoms', [q]):
            if g.geom_type != 'Polygon' or g.area < 1e-10:
                continue
            g = shapely.geometry.polygon.orient(g, 1.0)
            rings = [np.array(r.coords)[:-1] for r in (g.exterior, *g.interiors)]
            P = np.vstack(rings)
            t = ec.triangulate_float64(P, np.cumsum([len(r) for r in rings]).astype(np.uint32)).reshape(-1, 3).astype(int)
            w = np.radians(ang) - P[:, 1] / R
            n = np.column_stack([np.sin(w), np.zeros(len(w)), np.cos(w)])
            V.append(n * R + np.column_stack([np.zeros(len(w)), y + P[:, 0], np.full(len(w), z)]))
            N.append(n)
            T.append(t + k)
            k += len(P)
    return M._outward(np.vstack(V), np.vstack(N), np.vstack(T))


# Çizgi yazımız: harf başına kırık çizgiler, büyük harf boyu 1
GLYPH = {
    'Z': [[(0, 1), (0.62, 1), (0, 0), (0.62, 0)]],
    'İ': [[(0, 0), (0, 1)], [(-0.10, 1.22), (0.10, 1.22)]],
    'R': [[(0, 0), (0, 1), (0.56, 1), (0.56, 0.5), (0, 0.5)], [(0.22, 0.5), (0.58, 0)]],
    'V': [[(0, 1), (0.32, 0), (0.64, 1)]],
    'E': [[(0.56, 1), (0, 1), (0, 0), (0.56, 0)], [(0, 0.5), (0.48, 0.5)]],
    'Y': [[(0, 1), (0.32, 0.48), (0.64, 1)], [(0.32, 0.48), (0.32, 0)]],
    'A': [[(0, 0), (0.33, 1), (0.66, 0)], [(0.12, 0.32), (0.54, 0.32)]],
    'M': [[(0, 0), (0, 1), (0.38, 0.35), (0.76, 1), (0.76, 0)]],
    'Ç': [[(0.58, 1), (0, 1), (0, 0), (0.58, 0)], [(0.29, 0), (0.29, -0.24)]],
}


def text(s, h, w=0.20, slant=0.18, gap=0.30):
    """h: büyük harf boyu. -> ortalanmış çokgen (u boyunca okunur)"""
    out, x = [], 0
    for c in s:
        g = shapely.unary_union([shapely.LineString(q).buffer(w / 2, cap_style='flat', join_style='mitre') for q in GLYPH[c]])
        g = affinity.translate(g, x - g.bounds[0])
        out.append(g)
        x = g.bounds[2] + gap
    g = affinity.skew(shapely.unary_union(out), xs=np.degrees(np.arctan(slant)))
    a, _, b, _ = g.bounds
    return affinity.scale(affinity.translate(g, -(a + b) / 2, -0.5), h, h, origin=(0, 0))


def decal(p, s, h, R, y0, y1, z=0.0):
    """Silindirin iki yanına, y0..y1 arasına sığan yazı; ikisi de yatık amortisörde düz okunur.
    Düzeyler kurulduktan sonra eklenir: sadeleştirme ince harfleri kemirmesin."""
    g = text(s, h)
    k = min(1, (y1 - y0) / (g.bounds[2] - g.bounds[0]))
    for ang, e in ((90, k), (-90, -k)):
        p.add(wrap(affinity.scale(g, e, e, origin=(0, 0)), R + 0.0002, (y0 + y1) / 2, ang, z), 'label', NEAR)
    return p


def shoulder(r0, y0, r1, y1, y2):
    """Boyundan geniş bileziğe içbükey tornalı geçiş (kesit)."""
    t = np.linspace(0, np.pi / 2, 14)
    R = r1 - 0.0008
    arc = [(R - (R - r0) * np.cos(q), y0 + 0.0045 + (y1 - y0 - 0.0045) * np.sin(q)) for q in t]
    return [(0, y0 - 0.0044), (r0 - 0.0046, y0 - 0.0040), (r0, y0 + 0.0006)] + arc + [(r1, y1 + 0.0008), (r1, y2), (0, y2)]


def neck(r, y):
    return prism(F.hull2([at(0, 0, 0.0104), at(y, 0, r)]), -0.0100, 0.0100, 'x', 0.0028)


def shaft_eye(p, *profile):
    """Mil tarafındaki göz ve tornalanmış boynu."""
    body = S.union(eye_ring(), turn([(0, 0.004), *profile, (0, profile[-1][1])], O), k=0.004)
    solid(p, body, body)


# ---------------------------------------------------------------- coil
def coil_body():
    """Göz, frezelenmiş baş ve hazne köprüsü, dişli gövde, ön yükleme somunu, ayar düğmeleri."""
    p = Model('coil.body', LOD)
    barrel = turn([(0, 0.0078), (0.0092, 0.0080), (0.0142, 0.0130), (0.0172, 0.0160), (0.0172, 0.0345), (0.0162, 0.0358), (0, 0.0358)], O)
    barrel = S.inter(barrel, S.box((0, -0.0345, 0), (0.0142, 0.0655, 0.2), None, 0.0004), k=0.0004)  # kulaklara bakan yanlar düz
    sock = turn([(0, -0.0085), (0.0148, -0.0085), (0.0164, -0.0066), (0.0164, 0.0230), (0.0156, 0.0242), (0, 0.0242)], (0, 0, Zc))
    k = [F.hull2([at(0.0225, 0.004, 0.0115), at(0.0060, Zc - 0.004, 0.0110)]), F.hull2([at(0.0150, 0.004, 0.0095), at(0.0010, Zc - 0.006, 0.0075)])]
    bridge = prism(F.soften(shapely.unary_union(k), 0.004), -0.0118, 0.0118, 'x', 0.0034)
    pk = F.hull2([at(0.0195, 0.0190, 0.0050), at(0.0125, 0.0275, 0.0050)])
    pockets = [prism(pk, a, b, 'x', 0.0008) for a, b in ((-0.03, -0.0092), (0.0092, 0.03))]
    head = S.union(S.union(eye_ring(), neck(0.0142, 0.0200), k=0.004), barrel, k=0.003)
    head = S.union(S.union(head, bridge, k=0.004), sock, k=0.003)
    solid(p, head, head, *pockets, S.cyl((0, -0.03, Zc), (0, -0.0072, Zc), 0.0112))
    sleeve(p, 0.0164, -0.0085, 0.0242, Zc)
    eye_hardware(p)
    for e in (1, -1):
        screw(p, (e * 0.0092, 0.0160, 0.0232), (e, 0, 0), 0.0026, 0.0008, 'dome', far=None)
    # hazne tüpü, uç kapağı, gaz supabı ve altındaki iki sıkışma düğmesi
    spin(p, [(Rc, 0.0220), (Rc, 0.0690), (Rc - 0.0007, 0.0697), (Rc - 0.0007, 0.0705)], [(Rc, 0.0225), (Rc, 0.0707)], 'shock', Zc, n=11)
    cap = [
        (Rc - 0.0007, 0.0705),
        (Rc + 0.0002, 0.0709),
        (Rc + 0.0002, 0.0762),
        (Rc - 0.0012, 0.0780),
        (0.0098, 0.0786),
        (0.0092, 0.0778),
        (0.0052, 0.0778),
    ]
    spin(p, cap, [(Rc + 0.0002, 0.0705), (Rc + 0.0002, 0.0766), (Rc - 0.0020, 0.0784), (0, 0.0784)], 'anoC', Zc)
    spin(
        p, [(0.0052, 0.0770), (0.0050, 0.0818), (0.0044, 0.0826), (0, 0.0826)], [(0.0051, 0.0780), (0.0048, 0.0826), (0, 0.0826)], 'ano', Zc, 18, 6, 7
    )
    dial(p, (0, 0, Zc), -0.0074, -0.0126, 0.0106, 'shockC', 20, seg=11)
    dial(p, (0, 0, Zc), -0.0124, -0.0160, 0.0066, 'ano', 14, 0.0006, PLAY, 8)
    screw(p, (0, -0.0160, Zc), (0, -1, 0), 0.0030, 0.0002, 'flat', far=None)
    # dişli gövde: diş yalnız vitrinde
    thread = [q for v in np.arange(0.0352, 0.0444, 0.0015) for q in ((0.0160, v), (0.0169, v + 0.00075))]
    spin(p, [(0.0160, 0.0345), *thread, (0.0164, 0.0452), (0.0164, 0.0600), (0.0162, 0.0604)], [(0.0167, 0.0345), (0.0167, 0.0600)], 'shock', seg=24)
    tube(p, 0.0162, (0.0600, 0.0660, 0.0820, 0.1000, 0.1160), 'shock', 28, 12)
    gland = [(0.0162, 0.1160), (0.0168, 0.1164), (0.0168, 0.1226), (0.0156, C_END), (0.0096, C_END)]
    spin(p, gland, [(0.0168, 0.1156), (0.0168, 0.1226), (0.0150, C_END), (0.0070, C_END)], 'shock', seg=28)
    p.add(M.lathe([(0.0098, C_END - 0.0004), (0.0094, C_END + 0.0010), (0.0076, C_END + 0.0014), (0.0070, C_END)], O, Y, 24), 'rubber', NEAR)
    # ön yükleme somunu (anahtar çentikli) ve yay tablası
    a = np.radians([30 * i + q for i in range(12) for q in (0, 0.6, 9.4, 10, 20)])
    r = np.tile([0.0226, 0.0205, 0.0205, 0.0226, 0.0226], 12)
    swap(
        p,
        disc_y(np.stack([np.cos(a) * r, np.sin(a) * r], 1), 0.0452, 0.0504, O, 0.0006),
        peg((0, 0.0504, 0), (0, 0.0452, 0), 0.0224, 12),
        'ano',
        PLAY,
    )
    seat = [
        (0.0200, 0.0500),
        (0.0262, 0.0506),
        (0.0272, 0.0516),
        (0.0272, 0.0534),
        (0.0266, C_SEAT0),
        (0.0176, C_SEAT0),
        (0.0174, 0.0580),
        (0.0166, 0.0586),
    ]
    spin(p, seat, [(0.0140, 0.0500), (0.0268, 0.0506), (0.0270, C_SEAT0), (0.0140, C_SEAT0)], 'ano', seg=32, crease=30)
    screw(p, (0, 0.0478, -0.0214), (0, 0, -1), 0.0021, 0.0014, far=None)
    return decal(p.done(), 'ZİRVE', 0.0088, Rc, 0.0290, 0.0650, Zc)


def coil_shaft():
    """Mil gözü, geri tepme halkası, yarıklı yay tablası, krom mil ve dip takozu."""
    p = Model('coil.shaft', LOD)
    shaft_eye(p, (0.0118, 0.004), (0.0120, 0.0128), (0.0106, 0.0146))
    eye_hardware(p)
    p.add(M.lathe([(0.0100, 0.0140), (0.0100, 0.0230)], O, Y, 16), 'ano', 3)
    dial(p, O, 0.0156, 0.0208, 0.0130, 'shockC', 20)
    cup = [(0, 0.0224), (0.0126, 0.0224), (0.0146, 0.0235), (0.0200, 0.0258), (0.0257, 0.0268), (0.0267, 0.0277), (0.0267, 0.0293), (0.0260, C_SEAT1)]
    cup += [(0.0174, C_SEAT1), (0.0170, 0.0332), (0.0160, 0.0340), (0, 0.0340)]
    slot = S.box((0, 0.028, -0.020), (0.0076, 0.012, 0.020), None, 0.0005)
    n = [np.array([np.sin(q), 0, np.cos(q)]) * 0.0262 for q in np.radians([0, 60, 120, 240, 300])]
    dents = [S.cyl(q + [0, 0.015, 0], q + [0, 0.0271, 0], 0.0058, round_=0.001) for q in n]
    p.cast(M.solid(S.cut(turn(cup, O), slot, *dents, S.cyl((0, 0.02, 0), (0, 0.04, 0), 0.0072), k=0.0007), H, half=True), 'ano', HIGH)
    far = [(0.0264, 0.0270), (0.0264, C_SEAT1), (0.0172, C_SEAT1), (0.0165, 0.0338), (0, 0.0338)]
    p.add(M.lathe([(0, 0.0224), (0.0128, 0.0226), *far], O, Y, 12), 'ano', MID)
    p.add(M.lathe([(0, 0.0206), (0.0112, 0.0206), *far], O, Y, 7), 'ano', LAST)
    tube(p, 0.0070, (0.0330, 0.0460, 0.0620, 0.0860, 0.1080, 0.1340), 'stanchion', 22, 8, True)
    stop = [
        (0.0072, 0.0338),
        (0.0116, 0.0340),
        (0.0122, 0.0350),
        (0.0122, 0.0372),
        (0.0106, 0.0382),
        (0.0106, 0.0390),
        (0.0120, 0.0400),
        (0.0120, 0.0420),
        (0.0108, 0.0436),
        (0.0074, 0.0440),
    ]
    spin(p, stop, [(0.0110, 0.0338), (0.0122, 0.0350), (0.0120, 0.0422), (0.0070, 0.0442)], 'rubber', seg=28, far=PLAY, n=10, crease=40)
    p.add(M.lathe([(0.0095, 0.0439), (0.0098, 0.0442), (0.0098, 0.0447), (0.0095, 0.0450), (0.0070, 0.0450)], O, Y, 22), 'steel', NEAR)
    return p.done()


def coil_spring():
    """7.6 sarım, 10 mm tel; uç sarımlar kapalı ve taşlanmış (tablaya düz oturur). Her düzeyin kendi örneklemesi vardır."""
    p = Model('coil.spring', LOD)
    for keep, per, seg, cut in ((NEAR, 20, 9, 0), (6, 14, 6, 0), (MID, 8, 4, 0), (LAST, 5, 3, 0.45)):
        p.add(ground_helix(C_LEN, 0.0225, 0.0050, 7.6, seg, per, cut), 'spring', keep)
    return p.done()


def ground_helix(L, R, r, turns, seg, per, cut=0.0):
    """Uçları L boyuna taşlanmış yay; uç birer sarım neredeyse yatıktır. cut: uzakta iki uçtan eksiltilen sarım (tablaya yatan kısım seçilmez)."""
    t = np.linspace(cut, turns - cut, int((turns - 2 * cut) * per) + 1)
    w = max(3, per // 2) | 1
    y = np.interp(t, [0, 1.0, turns - 1.0, turns], [r * 0.05, r * 1.95, L - r * 1.95, L - r * 0.05])
    y = np.convolve(np.pad(y, w // 2, mode='reflect', reflect_type='odd'), np.ones(w) / w, 'valid')
    a = t * 2 * np.pi + 0.6
    v, n, f = M.sweep(np.stack([np.cos(a) * R, y, np.sin(a) * R], 1), r, seg)
    n = n.copy()
    n[v[:, 1] < 0], n[v[:, 1] > L] = (0, -1, 0), Y
    v[:, 1] = np.clip(v[:, 1], 0, L)
    return v, n, f


# ---------------------------------------------------------------- air
def can(p, R, R1, y, seg=44):
    """Hava kutusu: baştan çıkan gövde, kalın orta bilezik, dışta sıkma somunu. y: baş, bilezik başı, bilezik sonu, uç."""
    a, b, c, d = y
    hi = [
        (R - 0.0008, a),
        (R - 0.0008, a + 0.0010),
        (R - 0.0002, a + 0.0014),
        (R, b - 0.0020),
        (R1 - 0.0002, b + 0.0002),
        (R1, c - 0.0014),
        (R1 - 0.0006, c),
    ]
    hi += [(R - 0.0006, c + 0.0004), (R - 0.0006, d - 0.0012), (R - 0.0016, d - 0.0002), (R - 0.0044, d)]
    spin(p, hi, [(R, a), (R, b - 0.0010), (R1, b), (R1, c), (R - 0.0005, c + 0.0002), (R - 0.0008, d), (R - 0.0060, d)], 'shock', seg=seg, n=16)
    swap(
        p,
        M.lathe([(R + 0.0002, b - 0.0011), (R1 + 0.0001, b - 0.0008), (R1 + 0.0001, b + 0.0001), (R, b + 0.0004)], O, Y, seg),
        Low([(R1 + 0.0004, b - 0.0012), (R1 + 0.0004, b + 0.0004)], O, Y, 16),
        'shockC',
        6,
    )
    s = R - 0.0060
    p.add(
        M.lathe([(s + 0.0016, d - 0.0006), (s + 0.0014, d + 0.0011), (s + 0.0006, d + 0.0017), (s - 0.0006, d + 0.0015), (s - 0.0008, d)], O, Y, 32),
        'rubber',
        NEAR,
    )


def valve(p, y, z, L):
    """Arkadaki hava supabı ve kapağı."""
    n = M.unit([0, -0.25, -1])
    k = L - 0.0128
    q = [(0.0052, k), (0.0052, k + 0.0072), (0.0045, k + 0.0076), (0.0045, k + 0.0120), (0.0038, L), (0, L)]
    swap(p, M.lathe(q, (0, y, z), n, 18, crease=30), peg(np.array([0, y, z]) + n * k, np.array([0, y, z]) + n * L, 0.0050, 8), 'ano', PLAY)


def lever(p, o, axis, tip, r=0.0084, h=0.0056, R=None):
    """Tırmanma mandalı: göbek, kol ve göbek cıvatası. tip: kolun ucu (u, v), R: levhanın eksenleri."""
    w = M.unit(axis)
    o = np.asarray(o, float)
    hi = [(r, 0), (r, h - 0.0008), (r - 0.0008, h), (0.0060, h), (0.0056, h - 0.0005), (0, h - 0.0005)]
    swap(p, M.lathe(hi, o, w, 24, crease=30), peg(o, o + w * h, r, 10), 'ano', PLAY)
    screw(p, o + w * (h - 0.0005), w, 0.0032, 0.0007, 'dome', far=None)
    q = F.soften(shapely.unary_union([shapely.Point(0, 0).buffer(0.0064), shapely.Point(*tip).buffer(0.0036)]).convex_hull, 0.001)
    p.add(M.plate(q, h * 0.4, h * 0.4 + 0.0030, 0.0007, R=np.eye(3) if R is None else R, o=o), 'anoC', 3)


def air_shaft_parts(p, r, y, L, ring, end):
    """Parlak iç gövde, dip plakası ve yol halkası. y: plakanın altı, end: açıkken kutunun ağzına kadar görünen boy."""
    hi = [
        (r - 0.0070, y - 0.0006),
        (r + 0.0006, y - 0.0002),
        (r + 0.0015, y + 0.0006),
        (r + 0.0015, y + 0.0026),
        (r + 0.0008, y + 0.0034),
        (r - 0.0002, y + 0.0036),
    ]
    spin(p, hi, [(r - 0.0070, y - 0.0004), (r + 0.0014, y), (r + 0.0014, y + 0.0030), (r - 0.0040, y + 0.0034)], 'ano', crease=30, n=14)
    top = y + 0.0030
    tube(p, r, (top, top + (end - top) * 0.30, top + (end - top) * 0.62, end - 0.0040, L), 'stanchion', 40, 16, True)
    a = np.arange(30) / 30 * 2 * np.pi
    o = np.stack([np.cos(a) * (r + 0.0006), 0 * a + ring, np.sin(a) * (r + 0.0006)], 1)
    swap(
        p,
        M.sweep(o, 0.0011, 6, closed=True),
        Low([(r, ring - 0.0010), (r + 0.0016, ring - 0.0005), (r + 0.0016, ring + 0.0005), (r, ring + 0.0010)], O, Y, 14),
        'rubber',
        6,
    )


def air_body():
    """Göz ve konik baş, hazne köprüsü, tırmanma mandalı, geniş hava kutusu, toz keçesi."""
    p = Model('air.body', LOD)
    cone = turn(shoulder(0.0134, 0.0120, 0.0252, 0.0296, 0.0345), O)
    sock = turn([(0, -0.0040), (0.0146, -0.0040), (0.0160, -0.0022), (0.0160, 0.0262), (0.0153, 0.0272), (0, 0.0272)], (0, 0, Za))
    bridge = prism(F.soften(F.hull2([at(0.0230, 0.004, 0.0110), at(0.0115, Za - 0.004, 0.0125)]), 0.004), -0.0124, 0.0124, 'x', 0.0040)
    head = S.union(S.union(eye_ring(), neck(0.0142, 0.0200), k=0.004), cone, k=0.003)
    head = S.union(S.union(head, bridge, k=0.005), sock, k=0.003)
    v = F.hull2([at(0.0205, 0.0235, 0.0038), at(0.0165, 0.0290, 0.0038)])
    solid(p, head, head, *[prism(v, a, b, 'x', 0.0008) for a, b in ((-0.03, -0.0098), (0.0098, 0.03))])
    eye_hardware(p)
    sleeve(p, 0.0160, -0.0040, 0.0272, Za)
    can(p, 0.0258, 0.0268, (0.0346, 0.0820, 0.1204, 0.1274))
    tube = [
        (Ra, 0.0255),
        (Ra, 0.0752),
        (Ra - 0.0006, 0.0757),
        (Ra - 0.0006, 0.0764),
        (Ra + 0.0001, 0.0768),
        (Ra + 0.0001, 0.0806),
        (Ra - 0.0014, 0.0822),
        (0.0090, 0.0828),
        (0.0084, 0.0818),
        (0.0048, 0.0818),
    ]
    spin(p, tube, [(Ra, 0.0260), (Ra, 0.0808), (Ra - 0.0018, 0.0826), (0, 0.0826)], 'ano', Za)
    spin(
        p, [(0.0048, 0.0814), (0.0046, 0.0852), (0.0038, 0.0860), (0, 0.0860)], [(0.0047, 0.0824), (0.0044, 0.0860), (0, 0.0860)], 'ano', Za, 18, 6, 7
    )
    lever(p, (0.0128, 0.0110, Za + 0.001), X, (-0.0085, 0.0165))
    valve(p, 0.0290, 0, 0.0252)
    dial(p, (0, 0, Za), -0.0036, -0.0082, 0.0092, 'shockC', 18, 0.0006, seg=10)
    screw(p, (0, -0.0082, Za), (0, -1, 0), 0.0028, 0.0002, 'flat', far=None)
    return decal(p.done(), 'YAMAÇ', 0.0090, 0.0258, 0.0395, 0.0780)


def air_shaft():
    """Mil gözü, geri tepme halkası, dip plakası, parlak iç gövde ve yol halkası."""
    p = Model('air.shaft', LOD)
    shaft_eye(p, (0.0122, 0.004), (0.0136, 0.0110), (0.0136, 0.0142), (0.0128, 0.0150))
    eye_hardware(p)
    dial(p, O, 0.0152, 0.0198, 0.0140, 'shockC', 24)
    air_shaft_parts(p, 0.0190, 0.0200, 0.1190, 0.0700, 0.0867)
    return p.done()


# ---------------------------------------------------------------- airs
def airs_body():
    """Haznesiz: göz, kısa baş, yanda kilit mandalı, ince hava kutusu."""
    p = Model('airs.body', LOD)
    cone = turn(shoulder(0.0132, 0.0115, 0.0222, 0.0262, 0.0306), O)
    boss = S.cyl((0, 0.0190, 0.008), (0, 0.0190, 0.0205), 0.0082, round_=0.0012)
    eye = S.union(eye_ring(), neck(0.0138, 0.0190), k=0.004)
    solid(p, S.union(eye, S.union(cone, boss, k=0.003), k=0.003), S.union(eye, cone, k=0.003))
    eye_hardware(p)
    can(p, 0.0229, 0.0236, (0.0306, 0.0713, 0.1092, 0.1164), 40)
    lever(p, (0, 0.0190, 0.0203), (0, 0, 1), (0.0130, 0.0110), 0.0076, 0.0044, np.array([[0, 1, 0], [0, 0, 1], [1, 0, 0]], float))
    valve(p, 0.0262, 0, 0.0242)
    return decal(p.done(), 'YAMAÇ', 0.0080, 0.0229, 0.0350, 0.0675)


def airs_shaft():
    """Kısa amortisörün mil tarafı."""
    p = Model('airs.shaft', LOD)
    shaft_eye(p, (0.0120, 0.004), (0.0128, 0.0100), (0.0128, 0.0124), (0.0120, 0.0132))
    eye_hardware(p)
    dial(p, O, 0.0134, 0.0174, 0.0128, 'shockC', 22)
    air_shaft_parts(p, 0.0165, 0.0175, 0.0850, 0.0480, 0.0648)
    return p.done()


# ---------------------------------------------------------------- tablolar
PARTS = {
    'coil.body': coil_body,
    'coil.shaft': coil_shaft,
    'coil.spring': coil_spring,
    'air.body': air_body,
    'air.shaft': air_shaft,
    'airs.body': airs_body,
    'airs.shaft': airs_shaft,
}
META = {'coil': {'seat0': C_SEAT0, 'seat1': C_SEAT1, 'len': C_LEN}}  # yay tablaları kendi gözlerinden, yayın modellenen boyu
REST = {'coil': 0.2448, 'air': 0.2152, 'airs': 0.1823}  # önizleme ve gölge için gözden göze boy


def place(id, L):
    """Parçaların gövde çerçevesindeki yeri: mil karşıdan bakar, yay iki tabla arasına ölçeklenir. ad -> (3x3, kaydırma)"""
    k = (L - C_SEAT0 - C_SEAT1) / C_LEN
    return {
        id + '.body': (np.eye(3), np.zeros(3)),
        id + '.shaft': (np.diag([1.0, -1.0, -1.0]), np.array([0, L, 0])),
        id + '.spring': (np.diag([1.0, k, 1.0]), np.array([0, C_SEAT0, 0])),
    }


def STAGE(P, id, L=None, frame=None):
    """Amortisörü L boyunda toplar. frame: sonucun hangi parçanın çerçevesinde isteneceği (yoksa gövde)."""
    Q = place(id, L or REST[id])
    R0, t0 = Q[frame or id + '.body']
    I = np.linalg.inv(R0)
    out = []
    for n, (R, t) in Q.items():
        if n in P:
            q = M.Part()
            q.merge(P[n], I @ R, I @ (t - t0))
            out.append(q)
    return out


def OCCLUDERS(P):
    """Gölge: toplanmış amortisör, her parçanın kendi çerçevesinde."""
    return {n: Shade(P[n], STAGE(P, n.split('.')[0], None, n), P[n].opt['scale']) for n in P}


def SCENE(P):
    """Yan yana dizilmiş, toplanmış amortisörler."""
    ids = [k for k in REST if any(n.startswith(k + '.') for n in P)]
    out = []
    for i, id in enumerate(ids):
        for q in STAGE(P, id):
            s = M.Part()
            s.merge(shown(q), None, (((len(ids) - 1) / 2 - i) * 0.11, 0, 0))
            out.append(s)
    return out


GROUND = None
VIEWS = {
    'on': ((0.42, 0.28, 0.52), (0, 0.11, 0.01), 30),
    'arka': ((-0.42, 0.26, -0.52), (0, 0.11, 0.01), 30),
    'yan': ((0.76, 0.13, 0.02), (0, 0.115, 0.015), 28),
    'alt': ((0.30, -0.30, 0.50), (0, 0.10, 0.01), 28),
}
