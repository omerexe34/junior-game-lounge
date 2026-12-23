"""Frenler ve göbekler: üç kaliper, dört disk deseni, beş göbek, 220 takozu, ön dingil milleri.

Parçalar
- cal_h4 dört pistonlu iniş freni, cal_h2 hafif iki pistonlu, cal_mech telli.
- rotor_160 rotor_180 rotor_203 rotor_220; rotor_160_203 ve rotor_180_203 aynı desenin 203 mm yapımı (kulaklar 203 mm'ye göre sabit).
- hubF_110 hubF_100 (ön), hubR_157 hubR_148 hubR_135 (arka): sayı göbek genişliği, mm.
- adapter_220: 220 mm diskte kulakla kaliper arasındaki takoz. axleF_110 axleF_100: ön göbeğin içinden geçen mil.

Çerçeveler (m): +x sol (dış yan), +y yukarı.
- Kaliper: orijin disk düzleminde balata merkezi, +y dingilden dışarı, +z teğet (Rx dönüşüyle ön bacakta yukarı-ileri bakar).
- Disk: eksen x, düzlem x=0. Göbek: eksen x, merkez 0; disk düzlemi x = rotor_x(yarı genişlik).
- Açılar +y'den +z'ye ölçülür: nokta (y, z) = (r cos t, r sin t); teker ileri dönerken açı büyür.

Düzeyler elle kurulur: delikli levhayı sadeleştirici kapatamadığı için her düzeyin kendi çokgeni vardır.
Malzeme: gövdeler 'brake', vurgu 'brakeC'; göbek gövdesi 'anoC' ya da 'ano'."""
import sys
import numpy as np
import shapely
from shapely import affinity
from jf import bake, sdf as S, mesh as M, frame as F

TAU, D = 2 * np.pi, np.radians
HT = 0.00095  # disk yarı kalınlığı (1.9 mm)
RIM = .0155  # sürtünme halkasının eni: iç yarıçap = dış - RIM
BC, BA = .0220, (np.arange(6) + .5) / 6 * TAU  # disk cıvatalarının çemberi (44 mm) ve açıları: disk ile göbek aynı yeri kullanır
LIFT = .0085  # 220 mm diskte kaliperin dışarı kayması (kulaklar 203 mm'ye göre)

# keep işaretleri. Ortak tabloda "yalnız 2. düzey" yoksa bu süreç için sona eklenir
MID = next((k for k, v in bake.KEEP.items() if v == (2, 2)), None)
if MID is None: MID = len(bake.KEEP); bake.KEEP[MID] = (2, 2)
SHOW, NEAR, HIGH, FAR = 2, 1, 6, 4  # yalnız vitrin; vitrin + yüksek; yalnız yüksek; telefon düzeyleri
ONLY = {0: SHOW, 1: HIGH, 2: MID, 3: 5}  # düzey -> yalnız o düzeyde görünen işaret


# ---------------------------------------------------------------- kutupsal çokgen araçları
def pol(r, t): return np.stack([np.asarray(r) * np.cos(t), np.asarray(r) * np.sin(t)], -1)


def disc(c, r, n=10, a0=0.0):
    """n kenarlı daire: delik başına üçgen sayısını elle seçebilmek için."""
    return shapely.Polygon(np.asarray(c, float) + pol(r, a0 + np.arange(n) / n * TAU))


def circle(r, n=96): return disc((0, 0), r, n)


def arc_path(r0, t0, r1, t1, n=6):
    """Kutupsal düz giden yol: yarıçap ve açı birlikte değişir (kıvrık kol, eğik yarık)."""
    k = np.linspace(0, 1, n); return pol(r0 + (r1 - r0) * k, t0 + (t1 - t0) * k)


def stroke(P, w0, w1=None, m=4):
    """Yolu kalınlaştırır: w0'dan w1'e daralan, uçları yuvarlak şerit. m: yarım daire uçtaki kenar sayısı."""
    P = np.asarray(P, float); w = np.linspace(w0, w0 if w1 is None else w1, len(P))[:, None] / 2
    T = M.unit(np.gradient(P, axis=0)); N = np.stack([-T[:, 1], T[:, 0]], 1)

    def cap(c, r, d):
        t = np.arctan2(d[1], d[0]) - np.pi * np.arange(1, m) / m; return c + r * np.stack([np.cos(t), np.sin(t)], 1)
    return shapely.Polygon(np.vstack([P + N * w, cap(P[-1], w[-1], N[-1]), (P - N * w)[::-1], cap(P[0], w[0], -N[0])])).buffer(0)


def around(g, n, a0=0.0):
    """Şekli ya da şekil listesini dingil çevresinde n kez çoğaltır."""
    gs = g if isinstance(g, (list, tuple)) else [g]
    return [affinity.rotate(q, np.degrees(a0 + i * TAU / n), origin=(0, 0)) for i in range(n) for q in gs]


def U(*gs): return shapely.unary_union([q for g in gs for q in (g if isinstance(g, (list, tuple)) else [g])])


def fillet(g, r, q=5):
    """İç köşeleri r yarıçapıyla yuvarlar, dış köşelere dokunmaz."""
    return g.buffer(r, quad_segs=q).buffer(-r, quad_segs=q)


def wave(r, amp, n, ph=0.0, m=8):
    """Dalgalı kenar: n loblu daire (yarıçap tepede r, çukurda r - amp)."""
    t = np.arange(n * m) / (n * m) * TAU; return shapely.Polygon(pol(r - amp * (.5 - .5 * np.cos(n * (t - ph))), t))


# ---------------------------------------------------------------- levha
def _no_sliver(P, t, h=2e-6):
    """Aynı doğru üstündeki üç noktadan doğan alansız üçgenleri atar: sadeleştirici onlara bakıp koca yüzü ters katlayabiliyor."""
    e = P[t[:, [1, 2, 0]]] - P[t]; area = np.abs(e[:, 0, 0] * e[:, 1, 1] - e[:, 0, 1] * e[:, 1, 0])
    return t[area > h * np.linalg.norm(e, axis=2).max(1)]


def _outdir(C):
    """Halkanın köşelerinde dışa bakan yön; köşede boyu uzar ki pah her kenarda aynı genişlikte kalsın."""
    d = M.unit(np.roll(C, -1, 0) - C); n1 = np.stack([d[:, 1], -d[:, 0]], 1); n0 = np.roll(n1, 1, 0); m = n0 + n1
    return m / np.maximum((m * n0).sum(1), .4)[:, None]


def _plate(Q, x0, x1, b, b0, crease, walls, sharp):
    """Tek çokgenin levhası (bkz. sheet)."""
    import mapbox_earcut as ec
    V, N, T, faces = [], [], [], {-1.: [], 1.: []}  # faces: iki yüzün pah kadar içeri çekilmiş halkaları

    def put(x, yz, n):  # köşe sırası ekler, ilk köşesinin numarasını döner
        first = sum(map(len, V)); V.append(np.column_stack([np.full(len(yz), x), yz])); N.append(n); return first
    for g in [Q.exterior, *Q.interiors]:
        C = np.array(g.coords)[:-1]; out = _outdir(C); br, bl = (0, 0) if sharp and sharp(C) else (b0, b)
        faces[-1.].append(C - out * br); faces[1.].append(C - out * bl)
        if walls and not walls(C): continue
        P, nor, E = M._crease(C, True, crease); i, j = np.array(E).T; side = np.column_stack([np.zeros(len(P)), nor])
        near = ((P[:, None] - C[None]) ** 2).sum(2).argmin(1)  # keskin köşede ikiye ayrılan noktanın halkadaki karşılığı
        band = lambda a, c: T.append(np.vstack([np.stack([a + i, a + j, c + j], 1), np.stack([a + i, c + j, c + i], 1)]))
        r, l = put(x0 + br, P, side), put(x1 - bl, P, side); band(r, l)
        for sd, bb, x, row in ((-1., br, x0, r), (1., bl, x1, l)):
            if bb: band(row, put(x, faces[sd][-1][near], np.column_stack([np.full(len(P), sd), nor * .8])))
    for x, sd in ((x0, -1.), (x1, 1.)):
        flat = np.vstack(faces[sd]); ends = np.cumsum([len(q) for q in faces[sd]]).astype(np.uint32)
        tri = _no_sliver(flat, ec.triangulate_float64(flat, ends).reshape(-1, 3).astype(np.int64))
        T.append(tri + put(x, flat, np.tile([sd, 0, 0], (len(flat), 1))))
    return M._outward(np.vstack(V), M.unit(np.vstack(N)), np.vstack(T))


def sheet(poly, x0, x1, b=0.0, b0=0.0, crease=65, walls=None, sharp=None):
    """yz çokgeninden levha. b: dış (+x) yüzdeki kenar pahı, b0: iç yüzdeki (0 ise pah sırası hiç üretilmez).
    walls(C): kenar halkasının duvarı çizilsin mi (uzak düzeylerde küçük delikler duvarsız). sharp(C): True dönen halka pahsız kalır."""
    Q = [shapely.geometry.polygon.orient(q, 1.0) for q in (poly.geoms if hasattr(poly, 'geoms') else [poly])]
    return M.join(*[_plate(q, x0, x1, b, b0, crease, walls, sharp) for q in Q])


# ---------------------------------------------------------------- cıvatalar
def torx(p, axis, r, h, seg=12, sock=.46):
    """Yıldız yuvalı bombe başlı cıvata. Yuvanın dibi sivri çukurdur: bu ölçekte düz tabandan ayırt edilmez, üçgeni azdır."""
    import mapbox_earcut as ec
    p, w = np.asarray(p, float), M.unit(axis); Fr = S.frame_of(w); i = np.arange(12); a = i / 12 * TAU; deep = min(h * .62, r * .5)
    to = lambda q, z: p + q @ Fr[:2] + w * z
    head = M.lathe([(r, -.0002), (r * .97, h * .50), (r * .60, h)], p, w, seg, crease=55)
    star = pol(np.where(i % 2, sock * r * .74, sock * r), a); f = np.vstack([pol(r * .60, np.arange(seg) / seg * TAU), star]); k = len(f)
    top = ec.triangulate_float64(f, np.array([seg, seg + 12], np.uint32)).reshape(-1, 3)
    V = np.vstack([to(f, h), to(star, h), to(np.zeros((1, 2)), h - deep)])
    N = np.vstack([np.tile(w, (k, 1)), M.unit(-pol(1, a) @ Fr[:2] + w * .5), w[None]])
    T = np.vstack([top, np.stack([k + i, k + (i + 1) % 12, np.full(12, k + 12)], 1)]).astype(np.int64)
    return M.join(head, M._outward(V, N, T))


def stud(p, axis, r, h, seg=6, k=.8):
    """Uzak düzey cıvata başı: kapalı, tepesi hafif dar silindir."""
    return M.lathe([(r, -.0002), (r, h * .55), (r * k, h), (0, h)], p, axis, seg, crease=50)


# ---------------------------------------------------------------- disk desenleri (yz çokgenleri). L: ayrıntı düzeyi
TOL = (1.1e-4, 4e-4)  # yakın düzeylerde çokgen sadeleştirme payı
SEG = ((88, 3, 8, 3), (36, 1, 4, 1), (32, 1, 4, 1), (20, 1, 4, 1))  # kenar sayısı: dış çevre, köşe yayı, yuvarlak delik, yarık ucu


def web(Ro, L, arms, hub=.0285, r=.0035, ring=None):
    """Göbek + kollar + (varsa) sürtünme halkası. arms: [(yol, kökte en, uçta en)]. Uzak düzeyde kollar düz, kenarlar seyrek."""
    e, q, *_ = SEG[L]; far = L > 1

    def thin(P):
        if L < 2: return np.vstack([P[:-1:1 + L], P[-1:]])  # son nokta hep kalır: kol halkaya değer
        return P[[0, -1]] if L == 3 else P[np.linspace(0, len(P) - 1, 4).astype(int)] if len(P) > 7 else P[[0, len(P) // 2, -1]]
    g = U([circle(hub, e // 3 if far else e // 2)], [stroke(thin(P), a, b, 1 if far else 4 - L) for P, a, b in arms], [ring] if ring else [])
    return g.simplify(2.5e-4) if far else fillet(g, r, q).simplify(TOL[L])  # mikron boyu kenarlar sadeleştiriciyi yanıltır


def band_of(Ro, L, edge=None):
    """Sürtünme halkası. edge: düz daire yerine dalgalı dış kenar."""
    e = SEG[L][0]; return (edge or circle(Ro, e)).difference(circle(Ro - RIM, 12 if L == 3 else e))


def by_level(L, near, mid):
    """Delikler: yakın düzeylerde gerçek desen, telefonda birkaç iri yarık, en uzakta hiç."""
    return near if L < 2 else mid if L == 2 else []


def pat_160(Ro, L):
    """Tek parça pres disk: üçerli eğik yuvarlak delik sıraları, altı kıvrık kol."""
    nh = min(SEG[L][2], 6); n = 6 * int(round(Ro * 38)); k = .072 / (Ro - .0076); sw = D(-40) * (Ro - .0415) / .0385
    arms = [(arc_path(.024, a, Ro - .0130, a + sw, 9), .0108, .0082) for a in np.arange(6) * TAU / 6]
    # delikler arasında en az 1.4 mm köprü: pahlar birbirine girmesin
    trio = [disc(pol(Ro + r, D(a * k)), d, nh) for r, a, d in ((-.0113, -4.5, .0025), (-.0073, 0, .0025), (-.0036, 4.0, .0021))]
    far = stroke(arc_path(Ro - .0120, D(-4 * k), Ro - .0034, D(4 * k), 2), .0046, .0042, 1)
    return dict(steel=web(Ro, L, arms, ring=band_of(Ro, L)), holes=by_level(L, around(trio, n), around(far, 12)), bolts='steel')


def pat_180(Ro, L):
    """Tek parça dalga kenarlı disk: uzun damla yarık ile iki yuvarlak delik sırayla; her biri ikiye ayrılan altı kol."""
    _, _, nh, m = SEG[L]; n = 12; k = .082 / (Ro - .008); s = (Ro - .0415) / .0485; w = lambda r: wave(r, .0017, n, 0, (8, 4, 3, 2)[L])
    ring = w(Ro).difference(w(Ro - .0146) if L < 3 else circle(Ro - RIM, 12)); fork = (-6, -36) if L < 3 else (-20,)
    arms = [(arc_path(.022, a, Ro - .0125, a + D(b * s), 9), .0100, .0068) for a in D(-9) + np.arange(6) * TAU / 6 for b in fork]
    drop = stroke(arc_path(Ro - .0116, D(-5.0 * k), Ro - .0040, D(4.4 * k), 3 if L == 0 else 2), .0050, .0034, m)
    pair = [disc(pol(Ro + r, D(15 + a * k)), .0025, nh) for r, a in ((-.0120, -3.4), (-.0064, 1.6))]
    return dict(steel=web(Ro, L, arms, r=.0030, ring=ring), holes=by_level(L, around([drop, *pair], n), around(drop, n)), bolts='ano')


def floating(Ro, ang, rb, L, edge=None):
    """Yüzer çelik halka: iç kulakları, göbek kolları ile aynı makarayı yarım ay yuvalarla paylaşır. -> (halka, makara yuvaları, merkezler)"""
    b = [pol(rb, t) for t in ang]; ring = band_of(Ro, L, edge)
    if L > 1: return ring, None, b
    hole = U([disc(c, .0046, 10) for c in b]) if L == 0 else shapely.Polygon()  # düzey 1'de makaranın arka başı yok: yuva açılırsa içi görünür
    tab = [stroke([c * (rb - .001) / rb, c * (Ro - RIM + .003) / rb], .0135, .0168, 2) for c in b]
    g = fillet(U(ring, tab), .0030, SEG[L][1]).difference(circle(rb + .0003, 180)).difference(hole)
    return shapely.Polygon(g.exterior.simplify(TOL[L]), [q.simplify(TOL[L] * 2) for q in g.interiors]), hole, b  # iç kenar gölgede: daha seyrek


def spider(Ro, L, arms, b, hole, rb, win=None):
    """Yüzer diskin alüminyum göbeği: kollar, uçlarında makara gözleri; yakın düzeylerde hafifletme pencereleri."""
    g = web(Ro, L, arms, .0296, .0045 if L == 0 else .0030)
    if L > 1: return g
    g = fillet(U(g, [disc(c, .0066, 10 if L == 0 else 6) for c in b]), .003, 2 if L == 0 else 1)
    g = g.intersection(circle(rb - .0003, 180)).difference(hole); return (g.difference(U(win)) if win else g).simplify(TOL[L] * 2.6)


def pat_203(Ro, L):
    """Yüzer disk: siyah eloksal altı kollu göbek, çelik halka, makara perçinler; içeri ve dışarı kaydırılmış eğik yarıklar."""
    m = SEG[L][3]; n = 17; ph = D(-10) + np.arange(6) * TAU / 6; rb = .0815; ring, hole, b = floating(Ro, ph, rb, L)
    cut = lambda r0, a0, r1, a1, *w: stroke(arc_path(Ro + r0, D(a0), Ro + r1, D(a1), 2), *w)
    arms = [(arc_path(.022, a + D(10), .0880 if L > 1 else .0800, a, 5), .0165, .0112) for a in ph]
    win = around(stroke(arc_path(.0370, D(-1.8), .0665, D(-7.4), 4 if L == 0 else 2), .0082, .0050, max(m, 2)), 6)
    pair = [cut(-.0125, -4.6, -.0058, 1.0, .0042, .0034, m), cut(-.0092, 6.0, -.0028, 11.4, .0042, .0032, m)]
    holes = by_level(L, around(pair, n), around(cut(-.0118, -4, -.0034, 3, .0050, .0046, 1), 12))
    return dict(steel=ring, spider=spider(Ro, L, arms, b, hole, rb, win), mat='ano', pins=b, holes=holes, bolts='steel')


def pat_220(Ro, L):
    """Yarış diski: vurgu renkli beş V kollu göbek, merkez kilit, on makara; dalga kenar, uzun ve kısa yarık ile küçük delik."""
    m = SEG[L][3]; n = 16; rb = .0895; pairs = [(i * TAU / 5, s) for i in range(5) for s in (-1, 1)]; ph = [a + s * D(13) for a, s in pairs]
    ring, hole, b = floating(Ro, ph, rb, L, wave(Ro, .0020, 10, D(18), (10, 5, 3)[L]) if L < 3 else None)
    cut = lambda r0, a0, r1, a1, *w: stroke(arc_path(Ro + r0, D(a0), Ro + r1, D(a1), 2), *w)
    arms = [(arc_path(.022, a + s * D(10.5), .0960 if L > 1 else .0880, a + s * D(13), 4), .0098, .0086) for a, s in pairs]
    long, short = cut(-.0126, -4.4, -.0046, 2.6, .0040, .0032, m), cut(-.0126, 1.6, -.0080, 5.6, .0040, .0034, m)
    dot = disc(pol(Ro - .0052, D(8.0)), .0018, 6)
    holes = by_level(L, around([long, short, dot][:3 - L], n), around(long, 12))
    return dict(steel=ring, spider=spider(Ro, L, arms, b, hole, rb), mat='anoC', pins=b, holes=holes, bolts=None)


ROT = {'160': (pat_160, .080), '180': (pat_180, .090), '203': (pat_203, .1015), '220': (pat_220, .110),
       '160_203': (pat_160, .1015), '180_203': (pat_180, .1015)}
SPX = (-HT, HT + .0005)  # alüminyum göbek: iç yüzü göbek flanşına oturur, dışa doğru biraz kalın


def rotor(name):
    """Dört düzey ayrı ayrı kurulur. Ölçek çok dar: sadeleştirici dokunursa kol arasını üçgenle kapatabiliyor."""
    fn, Ro = ROT[name]; p = M.Part('rotor_' + name); p.opt = {'scale': .08}
    for L in range(4): _rotor_level(p, fn(Ro, L), Ro, L)
    return p


def _rotor_level(p, r, Ro, L):
    k, near, sp = ONLY[L], L < 2, r.get('spider'); bore = circle(.0175, 24 if L == 0 else 12)
    steel = r['steel'].difference(bore) if near and sp is None else r['steel']; steel = steel.difference(U(r['holes'])) if r['holes'] else steel
    inner = (lambda C: np.hypot(*C[0]) < Ro - .014 and len(C) > 40) if sp is not None else None  # iki parçalıda iç kenar gölgede: pahsız
    wide = None if near else lambda C: np.ptp(C, axis=0).max() > (.016 if L == 2 else 2 * Ro - .01)  # 2'de delikler, 3'te bütün iç kenarlar duvarsız
    p.add(sheet(steel, -HT, HT, .00030 if L == 0 else 0, walls=wide, sharp=inner), 'rotor', k); top = HT if sp is None else SPX[1]
    if sp is not None:
        x0 = SPX[0] if near else SPX[0] - 1e-4  # uzakta halkayla aynı düzleme düşüp titremesin
        p.add(sheet(sp.difference(bore) if near else sp, x0, top, .00035 if L == 0 else 0, walls=wide), r['mat'], k)
    if not near: return
    for c in r.get('pins', []): _pin(p, np.array([0, *c]), top, L)
    if r['bolts']:
        for a in BA:
            q = (top, *pol(BC, a)); p.add(torx(q, (1, 0, 0), .0048, .0024, 9) if L == 0 else stud(q, (1, 0, 0), .0048, .0022, 5), r['bolts'], k)
    else: p.add(lockring(L, top), 'ano', k)


def _pin(p, q, top, L):
    """Makara perçin: dışta oyuk başlık, içte düz pul."""
    rim = [(.0054, 0), (.0051, .0008), (.0029, .0008), (0, .0002)] if L == 0 else [(.0054, 0), (.0048, .0008), (0, .0008)]
    p.add(M.lathe(rim, q + [top - .0001, 0, 0], (1, 0, 0), 9 if L == 0 else 5, crease=40), 'steel', ONLY[L])
    if L == 0: p.add(M.lathe([(.0054, 0), (.0050, .0007), (0, .0007)], q - [HT - .0001, 0, 0], (-1, 0, 0), 7), 'steel', ONLY[L])


def lockring(L, x):
    """Merkez kilit bileziği: dış çevresinde anahtar çentikleri, yüzünde basamak."""
    r = .0246
    if L: return M.lathe([(r, x), (r - .0004, x + .0036), (.0184, x + .0040), (.0176, x)], (0, 0, 0), (1, 0, 0), 14)
    a = np.arange(36); rim = shapely.Polygon(pol(np.where(a % 3 == 0, r - .0016, r), a / 36 * TAU)).difference(circle(r - .0042, 16))
    v, n, t = sheet(rim, x - .0002, x + .0026, .0003, crease=30, walls=lambda C: len(C) > 30); t = t[~(n[t][:, :, 0] < -.9).all(1)]  # yaslanan arka yüz çizilmez
    top = [(r - .0042, x + .0026), (r - .0046, x + .0040), (.0184, x + .0040), (.0176, x + .0034), (.0176, x + .0010)]
    return M.join((v, n, t), M.lathe(top, (0, 0, 0), (1, 0, 0), 16))


# ---------------------------------------------------------------- göbekler
# h: yarı genişlik, fl/fr: flanş orta düzlemi, rl/rr: tel deliği yarıçapı, end: uç kapağı yarıçapı, core: gövde beli, free: dişli gövdenin iki ucu
HUB = {
    'hubF_110': dict(h=.0550, fl=.0225, fr=-.0365, rl=.0290, rr=.0290, mat='anoC', cap='ano', end=.0144, core=.0158),
    'hubF_100': dict(h=.0500, fl=.0170, fr=-.0330, rl=.0225, rr=.0225, mat='ano', cap='alloy', end=.0140, core=.0142),
    'hubR_157': dict(h=.0785, fl=.0430, fr=-.0385, rl=.0290, rr=.0290, mat='anoC', cap='ano', end=.0110, core=.0160, free=(-.0440, -.0752)),
    'hubR_148': dict(h=.0740, fl=.0370, fr=-.0230, rl=.0290, rr=.0290, mat='anoC', cap='ano', end=.0110, core=.0160, free=(-.0285, -.0655)),
    'hubR_135': dict(h=.0675, fl=.0325, fr=-.0195, rl=.0225, rr=.0260, mat='ano', cap='alloy', end=.0105, core=.0148, free=(-.0250, -.0615))}
FT, FR = .0012, .0032  # flanşın yarı kalınlığı, delikten dış kenara pay
SPOKE_OFF = .0021  # tel ekseninin flanş orta düzlemine uzaklığı (src/models/wheel.js ile aynı)
HSEG = (26, 14, 9, 6)


def turned(p, prof, mat, levels=(0, 1, 2, 3), seg=HSEG, tol=(0, .0007, .0018, .0042), crease=28):
    """x ekseninde torna. prof: [(x, r)] sağdan sola dış yüzey boyunca; uzak düzeylerde profil de seyrelir."""
    for L in levels:
        q = np.array(prof if not tol[L] else shapely.LineString(prof).simplify(tol[L]).coords)
        p.add(M.lathe(q[:, ::-1], (0, 0, 0), (1, 0, 0), seg[L], crease), mat, ONLY[L])


def hub(name):
    """Göbek: torna gövde, boşaltmalı flanşlar, solda altı kulaklı disk ayağı, yatak keçesi ve uç kapakları; arkada sağda dişli gövde."""
    H = HUB[name]; p = M.Part(name); p.opt = {'scale': .45}; big = H['mat'] == 'anoC'; free = H.get('free')
    bl, br = (.0196, .0196) if big else (.0182, .0205 if free else .0182)  # gövdenin flanşa değdiği yarıçap
    _shell(p, H, bl, br); _disc_side(p, H, bl)
    if free: _drive_side(p, H, big)
    else:
        x = H['fr'] - FT; e = x - .0068  # yatak yuvası
        turned(p, [(e, .0150), (e, .0186), (e + .0006, .0192), (x - .0016, .0192), (x, br + .0008)], H['mat']); cap(p, H, e, -H['h'])
    _flange(p, H, 1, H['fl'], H['rl'], 0, big); _flange(p, H, -1, H['fr'], H['rr'], .5, big); return p


def _shell(p, H, bl, br):
    """Orta gövde: flanşlara içbükey açılan tüp, belinde ince halka oluk."""
    a, b, core = H['fr'] + FT, H['fl'] - FT, H['core']; w = min((b - a) * .42, .024); wr = w * (1.15 if 'free' in H else 1); m = (a + wr + b - w) / 2
    flare = lambda x, s, w, r1: [(x + s * w * k, core + (r1 - core) * (1 - k) ** 2.6) for k in (.16, .42, 1.0)]
    groove = [(m - .0007, core), (m, core - .0007), (m + .0007, core)]
    turned(p, [(a, br), *flare(a, 1, wr, br), *groove, *flare(b, -1, w, bl)[::-1], (b, bl)], H['mat'])


def _disc_side(p, H, bl):
    """Sol yan: boyun, altı kulaklı disk ayağı, vida delikleri, diski ortalayan bilezik, uç kapağı."""
    d1 = F.rotor_x(H['h']) - HT; d0 = d1 - .0062; x = H['fl'] + FT; body = H['mat']
    turned(p, [(x, bl), (x + .0009, .0184), (x + .0028, .0176), (d0, .0176)], body)
    for L in range(4):
        if L > 1: g = circle(.0262, (9, 6)[L - 2])
        else: g = fillet(U(circle(.0205, (30, 12)[L]), [disc(pol(BC, a), .0054, (8, 6)[L], a) for a in BA]), .004, 2 - L).simplify((3.2e-4, 6e-4)[L])
        p.add(sheet(g, d0, d1, 0, .0008 if L == 0 else 0, crease=40), body, ONLY[L])
    for a in BA: p.add(M.lathe([(0, 0), (.0021, 0)], (d0 - 4e-5, *pol(BC, a)), (1, 0, 0), 6), 'dark', SHOW)
    e = d1 + .0042; turned(p, [(d1, .01735), (e - .0006, .01735), (e, .0168), (e, .0150)], body, (0, 1)); cap(p, H, e, H['h'])


def _drive_side(p, H, big):
    """Arka göbeğin sağ yanı: mandal yuvası, keçe, dişli gövde, uç kapağı."""
    f0, f1 = H['free']; r = .0236 if big else .0218; x = H['fr'] - FT
    turned(p, [(f0 + .0012, .0150), (f0 + .0012, r - .0006), (f0 + .0018, r), (x, r)], H['mat'])
    turned(p, [(f0 + .0007, .0168), (f0 + .0007, .0206), (f0 + .0014, .0206)], 'dark', (0,)); freehub(p, f0 + .0014, f1, not big); cap(p, H, f1, -H['h'], False)


def _flange(p, H, e, x, rh, n0, big):
    """Flanş ve on altı tel başı. e: +1 sol, -1 sağ. n0: sağ flanş yarım delik adımı kaydırılmıştır."""
    for L in range(4):
        g = circle(rh + FR, (34, 18, 10, 7)[L])
        if big and L == 0:
            q = np.radians([-12.5, 0, 12.5]); win = shapely.Polygon([*pol(.0204, q[[0, 2]] * .74), *pol(np.array([.0232, .0253, .0232]), q[::-1])])
            g = g.difference(U(around(win, 8, (1 + n0) * TAU / 16)))
        b = .0006 if L == 0 else 0  # pah yalnız dış yüzde
        p.add(sheet(g, x - FT, x + FT, b * (e > 0), b * (e < 0), sharp=lambda C: len(C) < 8), H['mat'], ONLY[L])
    for i in range(16):  # tel başı, telin çıktığı yüzün karşısında durur (lead kuralı wheel.js ile aynı)
        u = 2 * i + (0 if e > 0 else 1); lead = 1 if u % 4 in (0, 1) else -1; c = (x - lead * (FT - .0001), *pol(rh, np.pi / 2 - u * TAU / 32))
        p.add(M.lathe([(.0021, 0), (0, .0014)], c, (-lead, 0, 0), 5, crease=75), 'spoke', SHOW)


def cap(p, H, x0, x1, seal=True):
    """Uç kapağı: x0 gövde yüzünden x1 göbek ucuna; keçe, basamak, tutma oluğu. Alnı kulağa yaslanır, görünmez: düz kapanır. x1 < x0 ise sağ uç."""
    s = 1 if x1 > x0 else -1; r = H['end']; n = abs(x1 - x0); short = n < .006; r0 = min(r + .0012, .0156); g = n * .55; seg = (20, 12, 8, 6)
    P = lambda q: [(x0 + s * u, v) for u, v in (q if s > 0 else q[::-1])]
    if seal and not short: turned(p, P([(-.0004, .0170), (-.0004, r0 - .0004)]), 'dark', (0,), seg)
    prof = [(-.0006, r)] if short else [(-.0006, r0), (.0018, r0), (.0024, r)]
    if s > 0 and not short: prof += [(g - .0004, r), (g, r - .0007), (g + .0004, r)]  # oluk yalnız disk yanında: sağ kapak kulağın arkasında kalır
    turned(p, P([*prof, (n, r), (n, 0)]), H['cap'], (0,), seg); turned(p, P([(-.0006, r), (n, r), (n, 0)]), H['cap'], (1, 2, 3), seg, (0, 0, 0, 0))


def freehub(p, x0, x1, splined):
    """Ruble gövdesi. Tek dişlilerde görünür: dokuz oluklu; vitesli göbekte ruble örter, düz silindir yeter."""
    r = .0171
    if splined:
        n = 9; a = (np.arange(n * 4) // 4 + np.tile([-.30, .30, .36, .64], n)) / n * TAU
        p.add(sheet(shapely.Polygon(pol(np.tile([r, r, r - .0013, r - .0013], n), a)), x1, x0, 0, .0004, crease=30), 'steel', SHOW)
        turned(p, [(x1, 0), (x1, r - .0004), (x0, r - .0004)], 'steel', (1, 2, 3)); return
    turned(p, [(x1, .0090), (x1, .0132), (x1 + .0090, .0132), (x1 + .0094, r), (x0, r)], 'steel', (0, 1))
    turned(p, [(x1, .0090), (x1, .0150), (x0, r)], 'steel', (2, 3), tol=(0, 0, 0, .004))


# ---------------------------------------------------------------- kaliperler: hacim araçları
AXLE, SEAT, EAR = -.0940, -.0125, .0370  # kaliper çerçevesinde dingilin y'si, kulağa oturma yüzü, kulak yarı aralığı (203 mm disk)
FOOT = -.0026  # ayağın üst yüzü: 10 mm kalınlık
SLOT = .0029  # disk yarığının yarı genişliği: makara perçinler (2.3 mm) değmeden geçer


def ext(poly, lo, hi, axis='x', r=0.0, step=.0003, pad=.006):
    """Çokgeni axis boyunca uzatır: 'x' (y, z), 'y' (x, z), 'z' (x, y). Uzaklık önce ızgaraya alınır: karmaşık kesit de ucuz kalır."""
    from scipy.ndimage import map_coordinates
    shapely.prepare(poly); a, b, c, d = poly.bounds; n = ((np.array([c - a, d - b]) + 2 * pad) / step).astype(int) + 2
    grid = np.meshgrid(a - pad + np.arange(n[0]) * step, b - pad + np.arange(n[1]) * step, indexing='ij')
    q = shapely.points(*[k.ravel() for k in grid]); e = shapely.distance(poly.boundary, q); G = np.where(shapely.contains(poly, q), -e, e).reshape(n)
    iu, iv, iw = {'x': (1, 2, 0), 'y': (0, 2, 1), 'z': (0, 1, 2)}[axis]; m, hw = (lo + hi) / 2, (hi - lo) / 2

    def fn(p):
        u, v = (p[:, iu] - a + pad) / step, (p[:, iv] - b + pad) / step; cu, cv = np.clip(u, 0, n[0] - 1), np.clip(v, 0, n[1] - 1)
        x = map_coordinates(G, [cu, cv], order=1, mode='nearest') + np.hypot(u - cu, v - cv) * step + r; y = np.abs(p[:, iw] - m) - hw + r
        return np.minimum(np.maximum(x, y), 0) + np.hypot(np.maximum(x, 0), np.maximum(y, 0)) - r
    L, H = np.zeros(3), np.zeros(3); L[[iu, iv, iw]] = a, b, lo; H[[iu, iv, iw]] = c, d, hi; return S.S(fn, L, H)


def hull(*c, n=24):
    """[(u, v, yarıçap)] dairelerinin dışbükey zarfı."""
    return U([shapely.Point(u, v).buffer(r, quad_segs=n) for u, v, r in c]).convex_hull


def mirz(*c):
    """Daire listesini v yönünde aynasıyla ikiler."""
    return [*c, *[(u, -v, r) for u, v, r in c]]


def symx(P):
    """(x, y) kesitini x=0'da aynasıyla birleştirir."""
    P = shapely.Polygon(P); return U(P.buffer(1e-6), affinity.scale(P, -1, 1, origin=(0, 0)).buffer(1e-6))


def window(x, z, lo=-.020, hi=.040):
    """Balata yuvası: üstten alta açık, köşeleri yuvarlatılmış dikdörtgen kesik (yarı en x, yarı boy z)."""
    return ext(shapely.box(-x, -z, x, z).buffer(-.0015).buffer(.0015), lo, hi, 'y')


def _thin(mesh, err, hold, off=0.0):
    """Paketleyiciden önce, parlamayı koruyarak seyreltir: ortak sadeleştirici normallere az bakıyor ve kara gövdede çizik bırakıyordu.
    err: yüzey payı (m), hold: normalin ağırlığı. off: kaydırma; iki düzeyin köşesi aynı noktaya düşerse sadeleştirici orayı kilitliyor."""
    v, n, t = mesh; return v + n * off, n, bake.simplify(v, n, t, err, err * hold)


def body(p, solid, *cuts, far=.0016, show=(2.6e-4, 64)):
    """Gövdeyi üç yoğunlukta ekler: yakın düzeylerde bütün kesikleriyle, telefonda yalnız disk yarığıyla.
    far: telefon ağının adımı; her kaliperde, sadeleşince ters dönen üçgen bırakmayan değer denenerek seçildi. show: vitrinde _thin payları."""
    slot = S.cyl((-SLOT, AXLE, 0), (SLOT, AXLE, 0), .1046)  # diskten 3 mm büyük
    near = M.solid(S.cut(solid, slot, *cuts, k=.0008), .0006)
    p.add(_thin(near, *show), 'brake', SHOW); p.add(_thin(near, 7e-4, 32, 2e-5), 'brake', HIGH)
    p.add(_thin(M.solid(S.cut(solid, slot, k=.0008), far), 1e-5, 1, 4e-5), 'brake', FAR)


def feet(top, r=.0058, reach=.0215, x=F.POST_X, w=.0040, knee=.0255):
    """İki bağlantı ayağı: altı kulağa oturan düz yüz, üstü pul yüzü. reach: gövdenin içine girdiği z, w: kolun yarı genişliği.
    Kol knee'ye kadar dar ve içeride kalır, üstü yüksek: önde üst ayak ile cıvatası çatal bacağının yanından geçer."""
    q = x - .0034; one = lambda e: U(hull((q, e * reach, w), (q, e * knee, w)), hull((q, e * knee, w), (x, e * EAR, r)))
    return ext(U(one(1), one(-1)), SEAT, top, 'y', .0010)


# ---------------------------------------------------------------- kaliperler: ortak küçük parçalar
def head(p, c, axis, r, h, far, kind='cap', seg=12):
    """Cıvata başı: vitrinde alyan yuvalı, yüksekte far kenarlı düz baş; telefonda hiç."""
    p.add(M.bolt(c, axis, r, h=h, kind=kind, seg=seg), 'steel', SHOW); p.add(stud(c, axis, r, h, far), 'steel', HIGH)


def foot_bolts(p, top, r=.0046):
    """Konik pul çifti ve M6 alyan başlı cıvata: kaliper pullar üzerinde diske paralel ayarlanır."""
    up = (0, 1, 0)
    for e in (1, -1):
        c = np.array([F.POST_X, top, e * EAR])
        p.add(M.lathe([(.0054, -.0002), (.0054, .0009), (.0044, .0020)], c, up, 12, crease=40), 'steel', SHOW)
        p.add(M.lathe([(.0044, .0017), (.0054, .0022), (.0054, .0030), (.0040, .0030)], c, up, 12, crease=40), 'ano', SHOW)
        p.add(M.bolt(c + [0, .0030, 0], up, r, h=.0048, kind='cap', seg=12), 'steel', SHOW)
        p.add(stud(c, up, r + .0004, .0078, 7), 'steel', HIGH); p.add(stud(c, up, r + .0006, .0076, 5), 'steel', MID)


def pads(p, z, y0, y1, fin=None, mat='alloy', yf=(.0190, .0262), teeth=6, gap=.0014):
    """Balata çifti: sürtünme malzemesi, çelik sırt, istenirse pencereden taşan soğutma tarağı. z: yarı boy, fin: tarağın yarı boyu."""
    half = [(y0, -z), (y0 + .0030, -z - .0012), (y1, -z - .0012), (y1, -z * .55), (.0175, -z * .42)]
    back = shapely.Polygon([*half, *[(u, -v) for u, v in half[::-1]]]); rub = shapely.box(y0 + .0010, -z + .0006, y1, z - .0006)
    if fin:
        w = (2 * fin - (teeth - 1) * gap) / teeth; root, tip = yf[0] + .0022, yf[1]
        edge = [q for i in range(teeth) for u in [-fin + i * (w + gap)] for q in ((root, u), (tip, u), (tip, u + w), (root, u + w))]
        comb = shapely.Polygon([(.0165, -fin * .55), (yf[0], -fin), *edge, (yf[0], fin), (.0165, fin * .55)])
        block = shapely.box(yf[0] - .004, -fin, yf[1], fin)  # tarakla aynı boyda: alçak olursa köşeleri dişlerin içinde kalıp kararıyor
        p.add(sheet(block, -.0062, .0062), mat, MID)
    for e in (1, -1):
        X = lambda u, v: sorted((e * u, e * v)); p.add(sheet(rub, *X(.0012, .0040)), 'pad', SHOW); p.add(sheet(back, *X(.0040, .0058)), 'steel', SHOW)
        if fin: p.add(sheet(comb, *X(.0036, .0062), crease=30), mat, SHOW); p.add(sheet(block, *X(.0036, .0062)), mat, HIGH)


def pad_pin(p, y, x0, x1):
    """Balata pimi: pencereyi boydan boya geçer, dış yanda yıldız başlı."""
    p.add(torx((x1, y, 0), (1, 0, 0), .0030, .0017, 8), 'steel', SHOW); p.add(M.rod((x0, y, 0), (x1, y, 0), .0014, seg=6), 'steel', SHOW)


def bore_cap(p, y, z, x, r=.0086, mat='brakeC', seg=20, core=None):
    """Piston yuvasının vidalı kapağı: pah, düz halka, oyuk göbek (core: ayrı renk), dışta anahtar delikleri. x işaretlidir (dış yüz)."""
    e = np.sign(x); q = np.array([x - e * .0006, y, z]); ax = (e, 0, 0)
    p.add(M.lathe([(r, 0), (r, .0010), (r - .0007, .0016), (r * .62, .0016), (r * .54, .0009)], q, ax, seg, crease=30), mat, SHOW)
    p.add(M.lathe([(r * .54, .0009), (0, .0009)], q, ax, seg, crease=30), core or mat, SHOW)
    for t in (D(35), D(215)) if seg > 12 else (): p.add(M.lathe([(.0009, .00165), (0, .00165)], q + [0, *pol(r * .79, t)], ax, 6), 'dark', SHOW)
    p.add(M.lathe([(r, 0), (r - .0003, .0015), (0, .0015)], q, ax, 9, crease=50), mat, HIGH)
    p.add(M.lathe([(r, 0), (r, .0012), (0, .0014)], q, ax, 6, crease=50), mat, FAR if e > 0 else MID)  # dış yandaki renkli nokta en uzakta da kalır


def banjo(p, name, mat='ano'):
    """Yüksük: x eksenli delikli göz, içinden geçen cıvata, iki pul, hortuma bağlanan boyun ve pres kovan."""
    q, d, n, ax = np.array(BANJO[name]), M.unit(HOSE_D), BANJO_L, (1, 0, 0); m = q + [.0028, 0, 0]
    eye = [(.0052, 0), (.0052, .0007), (.0060, .0007), (.0060, .0049), (.0052, .0049), (.0052, .0056), (.0030, .0056)]
    p.add(M.lathe(eye, q, ax, 13, crease=40), mat, SHOW); p.add(M.lathe([(.0060, 0), (.0060, .0052), (0, .0052)], q, ax, 8, crease=50), mat, HIGH)
    p.add(M.bolt(q + [.0056, 0, 0], ax, .0044, h=.0024, kind='cap', seg=12), 'steel', SHOW)
    neck = [(.0024, .0045), (.0024, .0080), (.0034, .0084), (.0034, .0100), (.0030, .0104), (.0030, n - .0010), (.0034, n - .0006), (.0034, n), (.0026, n + .0004)]
    p.add(M.lathe(neck, m, d, 10, crease=40), 'steel', SHOW)
    p.add(M.lathe([(.0027, n + .0003), (0, n - .0006)], m, d, 10), 'dark', SHOW)  # ağız kapalı: hortumsuz da boş görünmez
    p.add(M.lathe([(.0031, .003), (.0031, n), (0, n)], m, d, 7, crease=50), 'steel', HIGH)


def bleeder(p, c, d):
    """Hava alma memesi: altıgen taban, kauçuk kapak."""
    c, d = np.asarray(c, float), M.unit(d); p.add(M.hexa(c - d * .0003, d, .0038, .0030), 'steel', SHOW)
    p.add(M.lathe([(.0022, .0024), (.0030, .0032), (.0030, .0066), (.0024, .0080), (0, .0084)], c, d, 10, crease=30), 'rubber', SHOW)
    p.add(M.lathe([(.0034, 0), (.0030, .0070), (0, .0084)], c, d, 6), 'rubber', HIGH)


HOSE_D = (0, .82, .57)  # hortumun kaliperden çıkış yönü: önde bacağın arkasından yukarı, arkada zincir maşası boyunca ileri
BANJO, BANJO_L = {'cal_h4': (.0090, .0158, .0236), 'cal_h2': (.0082, .0142, .0160)}, .0165  # yüksük gözünün yeri, gözden hortuma uzaklık
ARM, CABLE_X, STOP_L = .0270, .0141, .0196  # telli kaliper: kol boyu, telin düzlemi, duraktan kılıfa uzaklık


def cable_line():
    """Telli kaliperde kol ucu, kılıf durağı ve telin yönü (y, z): kol tele dik durur."""
    d = M.unit(HOSE_D)[1:]; tip = np.array([d[1], -d[0]]) * ARM; return tip, tip + d * .0250, d


def hose_start(name):
    """Hortumun ya da kılıfın başladığı nokta (kaliper çerçevesi)."""
    if name in BANJO: return np.array(BANJO[name]) + [.0028, 0, 0] + M.unit(HOSE_D) * BANJO_L
    _, stop, d = cable_line(); return np.array([CABLE_X, *(stop + d * STOP_L)])


# ---------------------------------------------------------------- dört pistonlu kaliper
def cal_h4():
    """İniş freni: iki parçalı gövde, piston başına vidalı kapak, üstten çıkan kanatçıklı balata, köprü cıvataları, yüksük ve hava memesi."""
    p = M.Part('cal_h4'); p.opt = {'scale': 1.0}; pz, py, both = .0118, -.0004, (1, -1)  # iki pistonun z aralığı ve yüksekliği
    # gövde: yandan kesit ile önden kesitin kesişimi; piston silindirleri ve ayaklar yumuşak geçişle eklenir
    side = hull(*mirz((-.0020, .0128, .0098), (.0168, .0250, .0062))).difference(hull(*mirz((.0275, .0105, .0085))))
    front = symx([(0, -.0130), (.0122, -.0130), (.0136, -.0112), (.0136, .0080), (.0092, .0134), (.0092, .0212), (.0074, .0230), (0, .0230)])
    core = S.inter(ext(side, -.0145, .0145), ext(front, -.040, .040, 'z', .0010), k=.0026)
    boss = [S.cyl((e * .006, py, z * pz), (e * .0156, py, z * pz), .0104, round_=.0008) for z in both for e in both]
    solid = S.union(S.union(core, *boss, k=.0024), feet(FOOT), k=.0026)
    tri = shapely.Polygon([(.0118, .0052), (.0118, -.0052), (.0042, 0)]).buffer(-.0007).buffer(.0007)  # iki piston arasındaki boşaltma
    recess = [S.cyl((e * .0150, py, z * pz), (e * .020, py, z * pz), .0088) for e in both for z in both]
    body(p, solid, window(.0066, .0195), ext(tri, -.02, .02), *recess, far=.0012, show=(3e-4, 48)); pads(p, .0185, -.0085, .0080, .0152); foot_bolts(p, FOOT)
    for z in both:
        bore_cap(p, py, z * pz, .0156, seg=18); bore_cap(p, py, z * pz, -.0156, seg=11)
        head(p, (-.0092, .0165, z * .0252), (-1, 0, 0), .0042, .0026, 6, seg=10)  # köprü cıvataları içeriden sıkılır
    pad_pin(p, .0152, -.0108, .0092); banjo(p, 'cal_h4'); bleeder(p, (.0030, .0228, -.0250), (0, 1, -.12)); return p


# ---------------------------------------------------------------- iki pistonlu kaliper
def cal_h2():
    """Hafif hidrolik: tek parça gövde, tek büyük piston kapağı, kulaklara uzanan ince kanatlar."""
    p = M.Part('cal_h2'); p.opt = {'scale': .8}; py, both = -.0006, (1, -1)
    side = hull((-.0010, 0, .0120), *mirz((.0146, .0158, .0054))).difference(hull(*mirz((.0247, .0050, .0072))))
    front = symx([(0, -.0134), (.0108, -.0134), (.0122, -.0116), (.0122, .0074), (.0084, .0120), (.0084, .0184), (.0068, .0200), (0, .0200)])
    core = S.inter(ext(side, -.0130, .0130), ext(front, -.040, .040, 'z', .0010), k=.0026)
    boss = [S.cyl((e * .005, py, 0), (e * .0146, py, 0), .0122, round_=.0010) for e in both]
    wing = U([shapely.Polygon([(.0060, e * .0090), (-.0050, e * .0300), (-.0090, e * .0300), (-.0090, e * .0060)]) for e in both])
    wing = ext(wing.buffer(-.0010).buffer(.0010), .0052, .0088, r=.0008)
    solid = S.union(S.union(core, *boss, k=.0024), feet(FOOT, reach=.0090), wing, k=.0026)
    body(p, solid, window(.0062, .0155), S.cyl((.0140, py, 0), (.020, py, 0), .0104), far=.0014); pads(p, .0145, -.0085, .0080); foot_bolts(p, FOOT)
    bore_cap(p, py, 0, .0146, .0102, core='ano'); p.add(M.lathe([(.0072, 0), (.0066, .0006), (0, .0006)], (-.0145, py, 0), (-1, 0, 0), 14), 'ano', SHOW)
    pad_pin(p, .0142, -.0098, .0084); banjo(p, 'cal_h2'); bleeder(p, (.0010, .0198, -.0160), (0, 1, -.12)); return p


# ---------------------------------------------------------------- telli kaliper
XA, XB = .0128, .0154  # kolun iç ve dış yüzü


def cal_mech():
    """Telli disk freni: dış yanda dönen kol, geri çekme yayı, tel sıkma cıvatası, ayar somunlu kılıf durağı; iç yanda elle dönen balata ayarı."""
    p = M.Part('cal_mech'); p.opt = {'scale': .9}; tip, stop, d = cable_line(); at = lambda q, x: np.array([x, *q])
    side = hull((0, 0, .0128), *mirz((.0140, .0112, .0056)))
    front = shapely.Polygon([(-.0104, -.0128), (.0112, -.0128), (.0112, .0080), (.0086, .0116), (.0086, .0182), (.0072, .0196),
                             (-.0070, .0196), (-.0084, .0182), (-.0084, .0116), (-.0104, .0080)])
    core = S.inter(ext(side, -.0130, .0130), ext(front, -.040, .040, 'z', .0010), k=.0026)
    drum = [S.cyl((.004, 0, 0), (.0122, 0, 0), .0140, round_=.0010), S.cyl((-.004, 0, 0), (-.0114, 0, 0), .0124, round_=.0010)]
    # kule: kılıf durağını gövdeye bağlar; kolun döndüğü yer oyulur
    tower = ext(hull((.0130, -.0020, .0052), (*(stop + d * .003), .0040)), .0066, .0166, r=.0012)
    seat = S.cyl(at(stop - d * .0030, CABLE_X), at(stop + d * .0060, CABLE_X), .0046, round_=.0006)
    solid = S.union(S.union(core, *drum, k=.0022), feet(FOOT, reach=.0090), S.union(tower, seat, k=.0016), k=.0024)
    rest = ext(hull((0, 0, .0098), (*(tip * 1.1), .0072)), XA - .0006, .030)
    swing = ext(hull((*(tip + d * .002), .0070), (*(tip + d * .010), .0060)), XA - .0006, .030)
    body(p, solid, window(.0060, .0130), rest, swing); _arm(p, tip, at); _cable(p, tip, stop, d, at)
    # iç yanda tırtıklı balata ayarı ve köprü cıvataları
    a = np.arange(36); knob = shapely.Polygon(pol(np.where(a % 3 == 0, .0078, .0086), a / 36 * TAU))
    p.add(sheet(knob, -.0142, -.0112, 0, .0005, crease=30), 'brakeC', SHOW)
    p.add(M.lathe([(.0084, 0), (.0084, .0028), (0, .0028)], (-.0114, 0, 0), (-1, 0, 0), 8, crease=50), 'brakeC', HIGH)
    for z in (1, -1): head(p, (-.0084, .0140, z * .0112), (-1, 0, 0), .0038, .0024, 5, seg=10)
    pads(p, .0122, -.0080, .0080); foot_bolts(p, FOOT); return p


def _arm(p, tip, at):
    """Kol: ortası boşaltılmış levha, altında geri çekme yayı, mil cıvatası, ucunda tel sıkma cıvatası."""
    arm = hull((0, 0, .0086), (*(tip * .45), .0062)).union(hull((*(tip * .45), .0062), (*tip, .0056)))
    hole = hull((*(tip * .46), .0024), (*(tip * .66), .0021), n=3)
    p.add(sheet(arm.simplify(6e-5).difference(hole), XA, XB, .0005), 'alloy', SHOW); p.add(sheet(arm.simplify(5e-4), XA, XB), 'alloy', HIGH)
    p.add(sheet(arm.simplify(1.2e-3), XA, XB), 'alloy', FAR)
    out = (1, 0, 0); p.add(M.lathe([(.0098, .0119), (.0098, .0126), (.0090, .0126)], (0, 0, 0), out, 18), 'steel', SHOW)
    head(p, (XB, 0, 0), out, .0050, .0015, 6, 'dome'); c = at(tip, XB)
    p.add(M.lathe([(.0048, 0), (.0048, .0008), (.0040, .0010)], c, out, 12, crease=40), 'steel', SHOW)
    p.add(M.bolt(c + [.0009, 0, 0], out, .0034, h=.0012, kind='cap', seg=12), 'steel', SHOW); p.add(stud(c, out, .0042, .0020, 6), 'steel', HIGH)


def _cable(p, tip, stop, d, at):
    """Tel duraktan kol ucundaki sıkmaya iner, ucunda pres kılıf; durağın üstünde ayar somunu ve kılıf yüksüğü."""
    q = lambda t: at(tip * (1 + .0012 / ARM) + d * t, .0159)
    p.add(M.rod(q(-.0140), at(stop, CABLE_X), .0007, seg=5, caps=False), 'steel', NEAR); p.add(M.rod(q(-.0160), q(-.0100), .0012, seg=6), 'anoC', SHOW)
    s, D3 = at(stop + d * .0060, CABLE_X), np.array([0, *d])
    nut = [(.0030, -.001), (.0030, .0012), (.0044, .0016), (.0044, .0040), (.0038, .0046), (.0038, .0062), (.0044, .0068), (.0044, .0092), (.0036, .0098)]
    p.add(M.lathe([*nut, (.0031, .0098), (.0031, .0140), (.0024, .0144)], s, D3, 14, crease=35), 'ano', SHOW)
    p.add(M.lathe([(.0025, .0143), (0, .0134)], s, D3, 10), 'dark', SHOW)
    p.add(M.lathe([(.0043, .0010), (.0043, .0095), (.0030, .0100), (.0030, .0144), (0, .0144)], s, D3, 7, crease=40), 'ano', HIGH)


# ---------------------------------------------------------------- 220 mm takozu ve ön dingil
SWAP = np.array([[0, 1, 0], [1, 0, 0], [0, 0, 1]], float)  # sheet() kalınlığını x'ten y'ye çevirir


def adapter_220():
    """220 mm disk için kulakla kaliper arasına giren takoz: iki ayak, diskin dışından geçen köprü. Kaliper çerçevesinde."""
    p = M.Part('adapter_220'); y0 = SEAT - LIFT; x = F.POST_X
    for L in range(4):
        n = (12, 8, 6, 4)[L]; b = .0005 if L == 0 else 0
        g = U([disc((x, e * EAR), .0066, n) for e in (1, -1)], shapely.box(x - .0036, -EAR, x + .0030, EAR))
        g = fillet(g, .004, 2).simplify(1.5e-4) if L == 0 else g.simplify(3e-4)
        p.add(M.rot(sheet(g, y0 + .0001, SEAT - .0001, b, b), SWAP), 'ano', ONLY[L])
    return p


# Dingilin dış uçlarını, mandalını ve somununu çatallar kendileri taşır (forks.py). Bu mil yalnız uç kapağı ile kulak arasındaki
# 0.8 mm'lik aralıktan görünür (xc32'nin orada kendi mili yok); telefon düzeylerinde hiç çizilmez.
AXLE_F = {'axleF_110': (.0073, .0790), 'axleF_100': (.0054, .0750)}  # yarıçap, yarı boy


def axle(name):
    """Ön dingil mili: uçları çatalın kendi dingil başlarının içinde biter."""
    r, x = AXLE_F[name]; p = M.Part(name); b = .0008; ends = [(0, -x), (r - b, -x), (r, -x + b), (r, x - b), (r - b, x), (0, x)]
    p.add(M.lathe(ends, (0, 0, 0), (1, 0, 0), 14), 'ano', SHOW)
    p.add(M.lathe([(0, -x), (r, -x), (r, x), (0, x)], (0, 0, 0), (1, 0, 0), 8), 'ano', HIGH); return p


# ---------------------------------------------------------------- paket
CAL = {'cal_h4': cal_h4, 'cal_h2': cal_h2, 'cal_mech': cal_mech}
PARTS = {f'rotor_{k}': (lambda k=k: rotor(k)) for k in ROT} | {k: (lambda k=k: hub(k)) for k in HUB} | CAL
PARTS |= {'adapter_220': adapter_220} | {k: (lambda k=k: axle(k)) for k in AXLE_F}


def _meta():
    """JS'in okuduğu ölçüler.
    hub.<ad>: fl/fr sol ve sağ flanş orta düzlemi x, rl/rr tel deliği yarıçapı, off telin flanştan uzaklığı,
      end uç kapaklarının alnı, rotor disk düzlemi x.
    <kaliper>.hose: [hortumun başladığı nokta, çıkış yönü]. rotor.<ad>: r dış yarıçap, ri sürtünme halkasının içi.
    post: kulak eksenleri (x, ±z), oturma yüzü y, r oturma yüzünün dingile uzaklığı (203 mm). lift: 220'de kaliperin dışarı kayması.
    axle.<ad>: r yarıçap, x yarı boy."""
    m = {k: {'hose': [F.vec(hose_start(k)), F.vec(M.unit(HOSE_D))]} for k in CAL}
    of = lambda H: {**{q: H[q] for q in ('fl', 'fr', 'rl', 'rr')}, 'off': SPOKE_OFF, 'end': [H['h'], -H['h']], 'rotor': round(F.rotor_x(H['h']), 5)}
    m['hub'] = {k: of(H) for k, H in HUB.items()}
    m['rotor'] = {f'rotor_{k}': {'r': r, 'ri': round(r - RIM, 5)} for k, (_, r) in ROT.items()}
    m['post'] = {'x': F.POST_X, 'y': SEAT, 'z': EAR, 'r': round(-AXLE + SEAT, 5)}; m['lift'] = LIFT
    m['axle'] = {k: {'r': r, 'x': x} for k, (r, x) in AXLE_F.items()}; return m


META = _meta()

# ---------------------------------------------------------------- sunum ve köşe gölgesi
SETS = [('hubF_110', 'rotor_203', 'cal_h4', 0), ('hubR_157', 'rotor_220', 'cal_h4', LIFT), ('hubR_148', 'rotor_180_203', 'cal_h2', 0),
        ('hubF_100', 'rotor_160_203', 'cal_mech', 0), ('hubR_135', 'rotor_160', None, 0), (None, 'rotor_180', None, 0)]


def placed(o, t, a=0.0):
    """Parçayı x ekseninde a kadar çevirip t'ye taşır (önizleme ve gölge için)."""
    c, q = np.cos(a), np.sin(a); return M.Part(getattr(o, 'name', '')).merge(o, np.array([[1, 0, 0], [0, c, -q], [0, q, c]]), t)


def _shown(o):
    """--level verilmemişse yalnız vitrin ağı: bütün düzeyler üst üste çizilirse uzak düzeyin deliksiz levhası delikleri örter."""
    if '--level' in sys.argv: return o
    q = M.Part(o.name).merge(o); t = q.T[0]; q.T = [t[bake.kept(q.K[0], 0)[t[:, 0]]]]; return q


def SCENE(P):
    """Yan yana altı teker göbeği: göbek, disk ve kaliper birlikte, araçtaki yerlerinde."""
    P = {n: _shown(o) for n, o in P.items()}; out = []
    for i, (h, r, c, lift) in enumerate(SETS):
        o = np.array([0, .125 - .25 * (i // 3), .25 * (1 - i % 3)]); x = F.rotor_x(HUB[h]['h']) if h else 0; a = D(-20)
        if h in P: out.append(placed(P[h], o))
        if r in P: out.append(placed(P[r], o + [x, 0, 0]))
        out += [placed(P[n], o + [x, *pol(-AXLE + lift, a)], a) for n in (c, 'adapter_220' if lift else None) if n in P]
    return out or list(P.values())


class SheetShade:
    """Disk gölgesi: geniş düz yüz yalnız levhadan, kalanlar her şeyden gölge alır. Yüzde köşe seyrek olduğundan perçinin ya da
    cıvatanın dibindeki karanlık köşe uzun üçgenler boyunca lekeye dönüşüyordu."""
    def __init__(self, o):
        v, n, t, m, k = o.arrays(); flat = (np.abs(v[t][:, :, 0] - .5 * SPX[1] + .5 * HT) < .5 * (SPX[1] + HT) + 2e-4).all(1)
        self.all, self.sheet = bake.Occluder([o]), bake.Occluder([(v, n, t[flat], m, k)])

    def ao(self, p, n, *a):
        out = self.all.ao(p, n, *a); face = (np.abs(n[:, 0]) > .99) & (np.abs(p[:, 0]) < SPX[1] + 1e-4); out[face] = self.sheet.ao(p[face], n[face], *a)
        return out


def OCCLUDERS(P):
    """Köşe gölgesi: her parça yalnız araçta yanında duranlardan gölge alır (disk delikleri dönerken yer değiştirir, dolu halka sayılır)."""
    def ring(r, r0, x, mat='rotor', t=HT): return M.Part(mat).add(sheet(circle(r, 48).difference(circle(r0, 48)), x - t, x + t), mat)
    out = {}
    for n, o in P.items():
        if n.startswith('rotor'): out[n] = SheetShade(o); continue
        q = [o]
        if n in CAL: q.append(placed(ring(.1015, .1015 - RIM, 0), [0, AXLE, 0]))
        if n == 'adapter_220': q.append(placed(ring(.110, .110 - RIM, 0), [0, AXLE - LIFT, 0]))
        if n in HUB: x = F.rotor_x(HUB[n]['h']); q += [ring(.1015, .1015 - RIM, x), ring(.030, .0176, x)]
        if n in ('hubR_157', 'hubR_148'): q.append(ring(.045, .0176, HUB[n]['free'][0] - .0046, 'steel', .001))  # en büyük dişli
        out[n] = bake.Occluder(q)
    return out


BAKE = {'reach': .07}  # küçük parça: gölge 7 cm'den uzağa bakmaz
GROUND = None
VIEWS = {'sol': ((1.40, .28, -.42), (0, 0, -.01), 24), 'sag': ((-1.40, .28, .42), (0, 0, .01), 24)}
