"""Fren diskleri: kendi yuvası olan parça (data/parts.js rotor). Her disk mm ile çizilmiş kesin bir 2B desendir, düzeyi düzeyine levha olur.

Parçalar: <model>_203 ve <model>_220. Kadro ve çatal kulakları 203 mm'ye göredir, 180'lik sınıf da 203'lük ağı takar (models/disc-kit.js).
Çerçeve: eksen x, düzlem x=0, +x sol (dış yan), dingil (0, 0). Açılar +y'den +z'ye; teker ileri dönerken büyür: kollar geriye yatar.
Malzeme: 'rotor' sürtünme halkası ve çelik kol, 'discC' alüminyum göbek (rengi parçanın kendisinden), 'ano' kanat ve kilit, 'steel' perçin, 'dark' uzakta deliğin karanlığı.

Fırçalanmış çelik: gerçek diskte çizikler çembere teğettir, parıltı bu yüzden yarıçap boyunca uzar ve disk dönerken yerinde durur, delikler içinden geçer.
Onu köşe gölgelendiricisi çizer (src/models/model-material.js GLSL_BRUSH, malzemenin türü 5): sürtünme yüzünün normali yarıçap yönünü taşısın diye dışa yatırılır (TILT),
yön köşeden köşeye biraz sapar (JIT): dönerken parıltının içinden ince ışınlar geçer. Kollar düz kalır.
Delikler 0. ve 1. düzeyde gerçektir; 2. ve 3. düzeyde yüzün üstüne konan koyu dörtgenlerdir: duvarı ve bölünmüş yüzü olmadan aynı deseni verirler."""
import json, os, sys
import numpy as np
import shapely
from shapely import affinity
from jf import bake, freze, mesh as M
from parts.brakes import ONLY, TAU, D, U, _no_sliver, arc_path, around, circle, disc, fillet, placed, pol, sheet, stroke, stud, torx, wave

LIBS = ('parts/brakes.py', 'jf/harf.json', 'jf/harf_amor.json')
HARF = {**freze._HARF, **json.load(open(os.path.join(os.path.dirname(os.path.abspath(freze.__file__)), 'harf_amor.json'), encoding='utf8'))}
if 'discC' not in M.MID: M.MID['discC'] = len(M.MATS); M.MATS.append('discC')
bake.FIXED.update(ONLY.values())  # her düzeyin ağı elle kurulur: sadeleştirici kol arasını üçgenle kapatıyor, normal dokusunu düzleştiriyor
MM = 1e-3
HT = .95  # halkanın yarı kalınlığı
BORE, BC = 17.5, 22.0  # göbek deliği, altı cıvatanın çemberi
TILT, JIT = .5, .10
SEG = (108, 72, 32, 16)  # dış çevrenin kenar sayısı. 3. düzeyde kenar duvarı da yoktur: 5 m'den 1.9 mm bir pikselin altındadır
ARC = (3, 1, 1, 1)


# ---------------------------------------------------------------- yüzler
def face(poly, x, sd, lean, cuts=()):
    """Düz yüz; cuts: iç içe sınırlar, her halkanın köşe normali ayrı seçilir. lean(P, r, halka) -> normalin yarıçap payı."""
    import mapbox_earcut as ec
    out = []
    for i in range(len(cuts) + 1):
        g = poly.intersection(cuts[i]) if i < len(cuts) else poly
        if i: g = g.difference(cuts[i - 1])
        for q in (g.geoms if hasattr(g, 'geoms') else [g]):
            if q.geom_type != 'Polygon' or q.area < .02: continue
            R = [np.array(c.coords)[:-1] for c in [q.exterior, *q.interiors]]; P = np.vstack(R)
            t = _no_sliver(P, ec.triangulate_float64(P, np.cumsum([len(c) for c in R]).astype(np.uint32)).reshape(-1, 3).astype(np.int64), 2e-3)
            r = np.hypot(*P.T); k = lean(P, r, i); q = np.arctan2(P[:, 1], P[:, 0]) + JIT * np.sin(P[:, 0] * 12.9 + P[:, 1] * 78.2); n = np.column_stack([np.full(len(P), sd), pol(k, q)])
            out.append(M._outward(np.column_stack([np.full(len(P), x), P]) * MM, M.unit(n), t))
    return M.join(*out)


def ring(p, poly, core, holes, Ro, w, L, marks, deep=4.4):
    """Sürtünme halkası: fırçalı iki yüz ve kenar duvarları. w: halkanın eni; core: iç kenarı, içindeki kollar düz kalır. holes: gerçek delikler, marks: uzak desenin dörtgenleri. deep: 1. düzeyde bundan küçük deliğin duvarı çizilmez."""
    k = ONLY[L]; bv = .28 if L == 0 else 0; cut = U(holes) if L < 2 else None; solid = poly.simplify((.03, .05, .3, .6)[L]); full = solid.difference(cut) if cut else solid
    lean = lambda P, r, i: np.where(i == 0, 0, TILT)
    small = lambda C: np.ptp(C, axis=0).max() < 9 * MM; wall = (lambda C: np.ptp(C, axis=0).max() > deep * MM) if L == 1 else None if L == 0 else lambda C: np.ptp(C, axis=0).max() > (.016 if L == 2 else 1)
    v, n, t = sheet(affinity.scale(full, MM, MM, origin=(0, 0)), -HT * MM, HT * MM, bv * MM, 0, walls=wall, sharp=small)
    p.add((v, n, t[~(np.abs(n[t][:, :, 0]) > .999).all(1)]), 'rotor', k)
    top = solid.buffer(-bv, join_style=2).difference(cut) if bv else full; 
    p.add(face(top, HT, 1, lean, [core]), 'rotor', k); p.add(face(solid if L == 1 else full, -HT, -1, lean, [core]), 'rotor', k)
    # Uzak desen: 1. düzeyde yalnız jant tellerinin arkasında kalan iç yüzde, 3. düzeyde yalnız dış yüzde
    g = U(marks).buffer(0)
    for sd in ((), (-1,), (1, -1), (1,))[L]: p.add(face(g, sd * (HT + (.12 if L == 1 else .22)), sd, lambda P, r, i: r * 0), 'dark', k)


def plate(p, poly, x0, x1, mat, L, bv=.35):
    """Alüminyum göbek, kanatlar: pahlı düz levha. Göbek tornadan çıkar: ön yüzünün normali halkadaki gibi yarıçapı taşır, eloksal kol kol parlar."""
    wide = None if L < 2 else lambda C: np.ptp(C, axis=0).max() > (.016 if L == 2 else 1); b = bv if L == 0 else 0
    v, n, t = sheet(affinity.scale(poly, MM, MM, origin=(0, 0)), x0 * MM, x1 * MM, b * MM, 0, walls=wide, sharp=lambda C: np.ptp(C, axis=0).max() < 17 * MM)
    if mat == 'discC': t = t[~(n[t][:, :, 0] > .999).all(1)]; p.add(face(poly.buffer(-b, join_style=2) if b else poly, x1, 1, lambda P, r, i: TILT + r * 0), mat, ONLY[L])
    p.add((v, n, t), mat, ONLY[L])


def etch(p, word, font, h, way, x, mat, L):
    """Lazerle kazınmış yazı: harfler way yolunun (mm, dizi) ortasına, birer birer yola dik dizilir. Soldan bakana düz okunur. Uzakta çizilmez."""
    if L > 1: return
    way = np.asarray(way); s = np.r_[0, np.cumsum(np.hypot(*np.diff(way, axis=0).T))]; G = [HARF[font][c] for c in word]; at = s[-1] / 2 - sum(g[0] for g in G) * h / 2; out = []
    for w, polys in G:
        q = at + w * h / 2; at += w * h; c = np.array([np.interp(q, s, way[:, i]) for i in (0, 1)]); e = np.array([np.interp([q - 1, q + 1], s, way[:, i]) for i in (0, 1)]); u = M.unit(e[:, 1] - e[:, 0]); up = np.array([-u[1], u[0]])
        for rings in polys: R = [c + (np.array(a)[:, :1] - w / 2) * h * u + (np.array(a)[:, 1:] - .5) * h * up for a in rings]; out.append(shapely.Polygon(R[0], R[1:]).simplify((.02, .22)[L]))
    p.add(face(U(out), x + (.05, .10)[L], 1, lambda P, r, i: r * 0), mat, ONLY[L])


def rivet(p, c, x, L, r=5.4, mat='steel', cap=None):
    """Yüzer diskin makarası: tornalanmış başlık, ortası çukur; arkada düz pul. Kaliperin yarığı 2.9 mm: başlık disk düzleminden 2.4 mm'yi geçmez."""
    if L > 1: return
    prof = [(r, 0), (r - .25, .6), (r - .9, .85), (r * .56, .85), (r * .46, .35), (0, .25)] if L == 0 else [(r, 0), (r - .5, .85), (r * .5, .75), (0, .2)]
    q = np.array([x - .05, *c]) * MM; p.add(M.lathe(np.array(prof) * MM, q, (1, 0, 0), 12 if L == 0 else 7, crease=35), mat, ONLY[L])
    if L == 0:
        p.add(M.lathe(np.array([(r, 0), (r - .4, .7), (0, .7)]) * MM, np.array([-HT + .1, *c]) * MM, (-1, 0, 0), 8), 'steel', ONLY[L])


def lock(p, x, L):
    """Merkez kilit bileziği: çevresi anahtar dişli, yüzü iki basamak."""
    r = 24.6
    if L > 1: g = disc((0, 0), r, 8 if L == 2 else 6); return p.add(face(g, x + 1.2, 1, lambda P, q, i: q * 0), 'ano', ONLY[L])
    if L: p.add(M.lathe(np.array([(r, x), (r - .5, x + 3.4), (18.6, x + 4.0), (17.6, x)]) * MM, (0, 0, 0), (1, 0, 0), 16), 'ano', ONLY[L]); return
    a = np.arange(64); rim = shapely.Polygon(pol(np.where(a % 4 < 2, r, r - 1.7), a / 64 * TAU)).difference(circle(r - 4.4, 24))
    plate(p, rim, x - .2, x + 2.6, 'ano', 0, .3)
    top = [(r - 4.4, x + 2.6), (r - 4.8, x + 3.9), (18.4, x + 3.9), (17.6, x + 3.2), (17.6, x + 1)]; p.add(M.lathe(np.array(top) * MM, (0, 0, 0), (1, 0, 0), 28), 'ano', ONLY[0])


def bolts(p, x, L, mat='steel'):
    if L > 1: return
    for a in (np.arange(6) + .5) / 6 * TAU:
        q = np.array([x, *pol(BC, a)]) * MM; p.add(torx(q, (1, 0, 0), .0050, .0025, 10) if L == 0 else stud(q, (1, 0, 0), .0050, .0023, 6), mat, ONLY[L])


# ---------------------------------------------------------------- çizim yardımcıları
def P2(Ro, r, a): return pol(Ro + r, D(a))  # r: dış kenardan içeri (eksi), a derece


def quad(Ro, *ra): return shapely.Polygon([P2(Ro, r, a) for r, a in ra])


def slim(g, L): return g.simplify((.06, .12, .3, .6)[L])


def soft(g, r, L): return g.buffer(-r, quad_segs=1).buffer(r, quad_segs=1) if L < 2 else g  # dış köşe


def tabs(Ro, w, ph, rb, L, wd=13.2):
    """Halkanın iç kulakları: her perçine bir tane, göbeğin ucuyla yarım ay buluşur."""
    return [stroke([pol(rb, a), pol(Ro - w + 2.5, a)], wd, wd + 4.5, 3) for a in ph]


# ---------------------------------------------------------------- desenler: f(p, Ro, L) düzeyin bütün ağını p'ye koyar
def factory(p, Ro, L):
    """Fabrika diski: tek parça çelik. Halkada birbirine ters uzanan yarık çiftleri, aralarında orta çizgide yuvarlak delikler; altı çift, geriye yatık ince kol."""
    w = 15.5; e = (84, 56, 32, 14)[L]; core = circle(Ro - w, e); n = 18; k = 93.5 / (Ro - 8)
    arms = [stroke(arc_path(25.5, a - D(8 if s else 0), Ro - w + 3, a + D(-46 if s else -22) * .9, (9, 5, 3, 2)[L]), 7.4, 5.2, 1 if L > 1 else 3) for a in np.arange(6) * TAU / 6 for s in (0, 1)]
    band = circle(Ro, e).difference(core); web = U([circle(33.4, (48, 24, 14, 6)[L])], arms, [band])
    if L < 2: web = fillet(web, 2.6, (4, 1)[L]).difference(circle(BORE, (32, 10)[L])).simplify((0, .16)[L])
    cut = lambda r0, a0, r1, a1, wd: stroke([P2(Ro, r0, a0 * k), P2(Ro, r1, a1 * k)], wd, None, m)
    m = 1; a, b, dot = cut(-13.8, -5.9, -6.2, -.7, 3.2), cut(-9.5, .5, -2.1, 5.5, 3.2), [disc(P2(Ro, r, q * k), 1.55, (6, 4)[min(L, 1)]) for r, q in ((-3.6, -4.2), (-12.0, 4.2))]
    if L == 0: etch(p, 'CENTROLINE', 'dar', 3.9, arc_path(30.3, D(70), 30.3, D(-70), 40), HT, 'alloy', L)
    ring(p, web, core, around([a, b, *dot], n), Ro, w, L, around(cut(-12.6, -5, -3.2, 5, 5.0), 10) if L == 3 else around([cut(-13, -5, -6.4, -1, 3.9), cut(-9.2, 1, -2.8, 5, 3.9)], n), 14)  # her bisiklette takılı gelir: 1. düzeyde bütçesi öteki disklerden dardır
    bolts(p, HT, L)


def freezer(p, Ro, L):
    """Soğutmalı disk: halkanın içinden alüminyum çekirdek taşar, siyah kanatları eğik panjur gibi sıralanır; beş A kollu göbek, beş perçin."""
    w = 14.5; ri = Ro - w; core = circle(ri, SEG[L]); rb = ri - 6.0; N = 5; ph = np.arange(N) * TAU / N; n = 20; k = 93.5 / (Ro - 8); m = (7, 5)[min(L, 1)]
    band = circle(Ro, SEG[L]).difference(core)
    st = U([band], tabs(Ro, w, ph, rb, L)); st = fillet(st, 2.5, ARC[L]) if L < 2 else band
    if L < 2:
        st = st.difference(U([disc(pol(rb, a), 5.0, 14) for a in ph]))
    h = [disc(P2(Ro, r, a * k), d, m) for r, a, d in ((-11.9, -5.2, 1.75), (-7.8, -3.0, 1.75), (-3.7, -.8, 1.75), (-10.6, 2.0, 1.75), (-6.3, 4.2, 1.75))]
    far = around([stroke([P2(Ro, -12.3, -5.4 * k), P2(Ro, -3.0, -.4 * k)], 3.3, None, 1), stroke([P2(Ro, -11, 1.6 * k), P2(Ro, -5, 4.8 * k)], 3.0, None, 1)], n) if L < 3 else around(stroke([P2(Ro, -12.3, -5 * k), P2(Ro, -3.0, 1)], 4.6, None, 1), 12)
    ring(p, st, core, around(h, n), Ro, w, L, far)
    # Kanatlı çekirdek: her kolun arasında bir dilim, ortası derin. Panjurların arası boş, iç kenarı bağlı
    half = D(30.5); depth = lambda t: 8.5 + 9.5 * np.cos(t / half * np.pi / 2) ** .7
    for a in ph + TAU / N / 2:
        t = np.linspace(-half, half, (31, 15, 7, 5)[L]); outer = pol(ri + 2.0, a + t); inner = pol(ri - depth(t), a + t - D(5) * (depth(t) - 8.5) / 9.5)
        g = shapely.Polygon(np.vstack([outer, inner[::-1]]))
        if L < 2:
            g = soft(g, 1.6, L); nf = (13, 7)[L]; win = []
            for q in (np.arange(nf) + .5) / nf * 2 - 1:
                u = q * half * .93; d = min(depth(u) - 3.0, 8.6 if abs(q) < .56 else 99); wd = (2.1, 2.9)[L]
                win.append(stroke([pol(ri - 1.6, a + u), pol(ri - d, a + u - D(6.2) * d / 15)], wd, wd * .82, 1))
            g = g.difference(U(win))
        plate(p, slim(g, L), -1.35 if L < 2 else -.7, 1.35 if L < 2 else .7, 'ano', L, .4)
        if L == 0:  # panjur sırtları: her kanat kenarından yükselir, kesiti düz levha gibi durmaz
            for q in np.arange(1, 13) / 13 * 2 - 1:
                u = q * half * .93; d = min(depth(u) - 3.4, 8.4 if abs(q) < .56 else 99); s0, s1 = pol(ri - 2.4, a + u), pol(ri - d, a + u - D(6.2) * d / 15); p.add(M.rod(np.array([1.3, *s0]) * MM, np.array([1.3, *s1]) * MM, .75 * MM, seg=4), 'ano', ONLY[0])
    for i, a in enumerate(ph + TAU / N / 2): etch(p, ('FREEZER', 'ICETEK')[i % 2], 'rox', 4.6, arc_path(ri - 13.4, a + D(24), ri - 13.4, a - D(30), 24), 1.35, 'alloy', L)
    legs = [stroke([pol(25.5, a + D(s * 27 + 16)), pol(rb, a + D(s * 1.9))], 7.2, 5.0, 1 if L > 1 else 3) for a in ph for s in (1, -1)]
    hub = U([circle(30.5, (48, 24, 14, 10)[L])], legs, [disc(pol(rb, a), 6.6, (16, 8, 5, 4)[L]) for a in ph])
    if L < 2: hub = fillet(hub, 2.4, ARC[L]).difference(circle(BORE, (32, 16)[L]))
    plate(p, slim(hub, L), -HT - (0 if L < 2 else .15), HT + .6, 'discC', L, .55)
    for a in ph: rivet(p, pol(rb, a), HT + .6, L, 4.7)
    lock(p, HT + .6, L)


def storma(p, Ro, L):
    """Tek parça, keskin köşeli yarış diski: halkada sırt sırta üçgen ve yamuk pencereler, kenarında köşeli çentikler; altı çatal kol."""
    w = 16.0; core = circle(Ro - w, SEG[L]); n = 15; N = 6; q = 24 / 2; s = 93.5 / (Ro - 8); dent = D(360 / n)
    edge = []
    for i in range(n):
        o = i * dent; edge += [pol(Ro, o + D(t)) for t in np.linspace(-9.4, 6.0, (7, 4, 2, 1)[L])] + ([pol(Ro - 2.0, o + D(8.4)), pol(Ro - 2.0, o + D(12.0))] if L < 3 else [])
    band = (shapely.Polygon(edge)).difference(core)
    arms = []
    for a in np.arange(N) * TAU / N:
        knee = pol(47 * Ro / 101.5, a - D(17)); arms += [stroke([pol(24, a), knee], 11.0, 9.2, 1)] + [stroke([knee, pol(Ro - w + 3, a - D(e))], 7.2, 5.6, 1) for e in (18, 42)]
    web = U([circle(30.5, (12, 12, 12, 6)[L])], arms, [band])
    if L < 2: web = fillet(web, 1.1, 1).difference(circle(BORE, (32, 16)[L]))
    A = quad(Ro, (-13.6, -10.2), (-13.6, -3.6), (-3.2, 2.4), (-3.2, -1.8)); B = quad(Ro, (-13.4, -.4), (-13.4, 7.4), (-7.6, 3.0)); C = quad(Ro, (-3.8, 4.6), (-10.4, 8.4), (-11.6, 11.0), (-4.6, 7.6)); E = quad(Ro, (-3.2, -9.6), (-3.2, -4.8), (-8.6, -8.4))
    for a in np.arange(N) * TAU / N: etch(p, 'STORMA', 'genis', 3.3, [pol(26.5, a - D(1)), pol(48 * Ro / 101.5, a - D(17))], HT, 'alloy', L)
    ring(p, web, core, [soft(h, .45, 0) if L == 0 else h for h in around([A, B, C, E], n)] if L < 2 else (), Ro, w, L, around([A, B, C], n) if L < 3 else around(A, n))
    bolts(p, HT, L, 'ano')


def wavy(p, Ro, L):
    """Dalga: dış ve iç kenar birlikte dalgalanır, sürtünme şeridi yılan gibi döner; altı kollu renkli göbek dalganın iç tepelerine perçinli."""
    n = 12; N = 6; amp = 3.6; w = 15.0; rb = Ro - w - amp - 4.0; m = (10, 8, 5, 3)[L]; ph = np.arange(N) * TAU / N; c = (7, 5)[min(L, 1)]
    out = wave(Ro, amp, n, 0, m); inn = wave(Ro - w, amp, n, 0, m if L < 2 else 3) if L < 3 else circle(Ro - w - amp / 2, 20)
    st = out.difference(inn); up = [a + D(15) for a in ph]  # perçin, dalganın çukurunda: halka orada içeri sarkar
    if L < 2: st = fillet(U([st], [stroke([pol(rb, a), pol(Ro - w - amp + 3, a)], 13.4, 19, 3) for a in up]), 3.0, ARC[L]).difference(U([disc(pol(rb, a), 5.0, 14) for a in up]))
    R = lambda r, a: pol(Ro + r - amp * (.5 - .5 * np.cos(D(a) * n)), D(a))  # dalgayı izleyen nokta
    sl = lambda r0, a0, r1, a1, wd, e=3: stroke([R(r0, a0), R((r0 + r1) / 2, (a0 + a1) / 2), R(r1, a1)], wd, None, e)
    h = [sl(-12.0, -5.2, -3.8, 2.2, 3.5, (4, 2)[min(L, 1)])] + [disc(R(r, a), 1.7, c) for r, a in ((-12.0, 4.0), (-8.0, 7.6), (-4.0, 11.2), (-3.9, 6.0), (-11.9, 9.6))]
    ring(p, st, inn, around(h, n), Ro, w + amp * .5, L, around([sl(-12.4, -5.4, -3.4, 2.4, 4.0, 1), stroke([R(-12, 4.2), R(-4, 11)], 3.0, None, 1)], n) if L < 3 else around(stroke([R(-12, -5), R(-3.4, 3)], 5.0, None, 1), n))
    arms = [stroke(arc_path(24, a + D(40), rb, a, (10, 6, 4, 2)[L]), 13.0, 9.0, 1 if L > 1 else 3) for a in up]
    hub = U([circle(33.5, (48, 24, 16, 10)[L])], arms, [disc(pol(rb, a), 7.0, (18, 8, 5, 4)[L]) for a in up])
    if L < 2:
        hub = fillet(hub, 5.0, (5, 2)[L]).difference(circle(BORE, (32, 16)[L]))
        hub = hub.difference(U([stroke(arc_path(39, a + D(40 * (rb - 39) / (rb - 24)), rb - 12, a + D(40 * 12 / (rb - 24)), (8, 4)[L]), 6.0, 4.0, 3 if L == 0 else 1) for a in up]))  # kolun içi boş
    plate(p, slim(hub, L), -HT - (0 if L < 2 else .15), HT + .6, 'discC', L, .6)
    for q in (0, 180): etch(p, 'GALFOR', 'rox', 4.0, arc_path(29.6, D(q + 60), 29.6, D(q - 60), 40), HT + .6, 'alloy', L)
    for a in up: rivet(p, pol(rb, a), HT + .6, L, 5.2)
    lock(p, HT + .6, L)


def floating(p, Ro, L):
    """Yüzer: dokuz ince, geriye yatık renkli kol, uçlarında iri yuvarlak çelik perçin; halkada yalnız yuvarlak delikler, eğri sıralar halinde."""
    w = 15.5; core = circle(Ro - w, SEG[L]); N = 9; rb = Ro - w - 6.2; ph = np.arange(N) * TAU / N; n = 18; k = 93.5 / (Ro - 8); c = (7, 5)[min(L, 1)]
    st = circle(Ro, SEG[L]).difference(core)
    if L < 2: st = fillet(U([st], tabs(Ro, w, ph, rb, L, 12.6)), 2.6, ARC[L]).difference(U([disc(pol(rb, a), 5.0, 14) for a in ph]))
    rows = [(-12.6, -6.2, 1.5), (-9.3, -4.6, 1.8), (-5.8, -2.4, 1.8), (-2.9, .8, 1.35), (-12.0, 2.6, 1.8), (-8.3, 4.4, 1.8), (-4.6, 6.8, 1.5)]
    ring(p, st, core, around([disc(P2(Ro, r, a * k), d, c) for r, a, d in rows], n), Ro, w, L, around([stroke([P2(Ro, -13, -6 * k), P2(Ro, -4.4, -1.6 * k)], 3.2, None, 1), stroke([P2(Ro, -12.6, 2.4 * k), P2(Ro, -4.4, 6.6 * k)], 3.0, None, 1)], n) if L < 3 else around(stroke([P2(Ro, -12.4, -5 * k), P2(Ro, -3.6, 2 * k)], 4.4, None, 1), 14))
    way = [arc_path(25, a + D(33), rb, a, (9, 5, 4, 2)[L]) for a in ph]; arms = [stroke(w, 13.0, 6.6, 1 if L > 1 else 3) for w in way]
    hub = U([circle(30.5, (54, 27, 18, 9)[L])], arms, [disc(pol(rb, a), 6.6, (18, 8, 5, 4)[L]) for a in ph])
    if L < 2: hub = fillet(hub, 2.8, ARC[L]).difference(circle(BORE, (32, 16)[L]))
    plate(p, slim(hub, L), -HT - (0 if L < 2 else .15), HT + .6, 'discC', L, .8)
    for a in ph[::3]: etch(p, 'FAITH', 'kalin', 4.2, arc_path(32, a + D(33 - 33 * 7 / (rb - 25)), rb - 10, a + D(330 / (rb - 25)), 16), HT + .6, 'alloy', L)
    for a in ph: rivet(p, pol(rb, a), HT + .6, L, 5.6)
    lock(p, HT + .6, L)


MODEL = {'factory': factory, 'freezer': freezer, 'storma': storma, 'wave': wavy, 'floating': floating}
SIZE = {'203': 101.5, '220': 110.0}


def rotor(fn, Ro, name):
    p = M.Part(name)
    for L in range(4): fn(p, Ro, L)
    return p


PARTS = {f'{k}_{s}': (lambda f=f, r=r, n=f'{k}_{s}': rotor(f, r, n)) for k, f in MODEL.items() for s, r in SIZE.items()}
META = {'r': {s: r * MM for s, r in SIZE.items()}}


# ---------------------------------------------------------------- köşe gölgesi ve sunum
class Shade:
    """Düz yüz yalnız düz yüzlerden, kalanlar her şeyden gölge alır: yüzde köşe seyrektir, perçinin dibindeki karanlık uzun üçgenler boyunca lekeye dönüşür."""
    def __init__(self, o): self.all = bake.Occluder([o]); self.solid = o.name.startswith(('factory', 'storma'))

    def ao(self, p, n, *a):
        out = self.all.ao(p, n, *a); out = np.where(np.abs(n[:, 0]) > .8, np.maximum(out, .9), out)
        return np.where((np.abs(n[:, 0]) > .999) & (np.abs(p[:, 0]) < (HT + .02) * MM), .66, out) if self.solid else out  # tek parça diskin kolları taşlanmaz: lazer kesimin koyu yüzü kalır, balata yolu ondan ayrılır


def OCCLUDERS(P): return {n: Shade(o) for n, o in P.items()}


def SCENE(P):
    lv = '--level' in sys.argv; out = []
    for i, (n, o) in enumerate(P.items()):
        if not lv: q = M.Part(o.name).merge(o); t = q.T[0]; q.T = [t[bake.kept(q.K[0], 0)[t[:, 0]]]]; o = q
        out.append(placed(o, [0, .12 - .24 * (i // 3), .24 * (1 - i % 3)]))
    return out


BAKE = {'reach': .03}
GROUND = None
LOOK = {'discC': ('#b9202a', .32, .9, 0), 'dark': ('#0c0c0d', .8, 0, 0)}
VIEWS = {'sol': ((1.75, .25, -.30), (0, 0, 0), 26)}
