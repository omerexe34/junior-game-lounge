"""Şehirdeki insanın parçaları: baş, gövde giysisi, kol, el, bacak, ayakkabı. Her parça elle dizilmiş halkalardır (orgu.py); üç kademe ve en uzaktaki dördüncüsü aynı halkaların seçilmişleridir.

Parça(ad, izgara, kademe, karo, yuva, parlak): kademe[k] = (satırlar, sütunlar) ya da None (o kademede yok). karo: dokudaki yeri; bütün kademeler aynı doku yerini okur.
Sütunlar hep sırtın ortasından başlar, kişinin sağından öne, solundan yine sırta döner: yüzün ve göğsün önü dikişsizdir."""
import numpy as np
from .orgu import AYAK, BAS, EL, GOVDE, Izgara
from .mesh import unit

rad = np.radians
class Parca:
    def __init__(s, ad, izgara, kademe, karo, yuva=0, parlak=.08, at=None, sert=False): s.ad, s.g, s.kad, s.karo, s.yuva, s.parlak, s.at, s.sert = ad, izgara, kademe, karo, yuva, parlak, at, sert
    def ucgen(s, k):
        q = s.kad[k]; return s.g.ucgen(*q, at=s.at) if q else (np.zeros((0, 3), int), np.zeros((0, 3, 2)))
def cift(h):
    """Yarım sütun listesi (0 önün ortası) -> bütün çevre: sağın aynası + sol. h elemanları (sol, sağ) çiftidir."""
    return [q[1] for q in h[:0:-1]] + [q[0] for q in h]
def tum(yari, n):
    """Yarımda seçilen sütunlar -> bütün çevrede (n: yarımın son sütunu)."""
    return sorted({n - c for c in yari} | {n + c for c in yari})

# ---------------------------------------------------------------- baş ve boyun
# f: önden (x, y) · r: eksenden dışarı (açı°, y) · u: aşağıdan (x, z) · y: şu noktaya en yakın yer · '=': alttaki satırla aynı köşe
_A = [52, 74, 110, 142, 180]  # yan ve arka sütunların açısı
_B = [0, 12, 25, 40, 55, 72, 92, 116, 146, 180]  # boynun sütunları
def _yan(*y): return [v if v == '=' else ('r', a, v) for a, v in zip(_A, y)]
BAS_SATIR = [
    ('gogus', [('f', 0, 1.375), ('f', .022, 1.380), ('f', .044, 1.392), ('f', .064, 1.415), ('f', .078, 1.440)] + ['+'] * 5),
    ('boyunalt', [('b', a, y) for a, y in zip(_B, [1.440, 1.441, 1.444, 1.452, 1.460, 1.468, 1.474, 1.480, 1.484, 1.486])]),
    ('boyun', [('b', a, y) for a, y in zip(_B, [1.500, 1.500, 1.503, 1.509, 1.518, 1.527, 1.533, 1.536, 1.537, 1.538])]),
    ('ceneici', [('u', 0, .108), ('u', .012, .108), ('u', .023, .104), ('y', .034, 1.527, .087), ('y', .047, 1.540, .066), ('y', .054, 1.550, .046), ('y', .058, 1.553, .026)] + _yan(0, 0, 1.554, 1.554, 1.554)[2:]),
    ('cene', [('f', 0, 1.5305), ('f', .013, 1.531), ('f', .025, 1.534), ('f', .037, 1.541), ('f', .049, 1.555)] + _yan(1.570, 1.584, 1.580, 1.578, 1.578)),
    ('cukur', [('f', 0, 1.550), ('f', .012, 1.550), ('f', .024, 1.553), ('f', .037, 1.560), ('f', .050, 1.574)] + _yan(1.590, 1.604, '=', '=', '=')),
    ('altdudak', [('f', 0, 1.5625), ('f', .011, 1.5628), ('f', .0245, 1.5683), ('f', .037, 1.576), ('f', .051, 1.589)] + ['='] * 5),
    ('agiz', [('f', 0, 1.5672), ('f', .011, 1.5676), '=', '=', '='] + ['='] * 5),
    ('ustdudak', [('f', 0, 1.5755), ('f', .009, 1.5762), '=', '=', '='] + ['='] * 5),
    ('burunalti', [('f', 0, 1.5885), ('f', .008, 1.5885), ('f', .019, 1.5880), ('f', .036, 1.592), ('f', .052, 1.603)] + _yan(1.612, 1.614, 1.612, 1.612, 1.612)),
    ('burun', [('f', 0, 1.6020), ('f', .0095, 1.6010), ('f', .0178, 1.6005), ('f', .036, 1.606), ('f', .053, 1.616)] + ['='] * 5),
    ('kemer', [('f', 0, 1.6200), ('f', .0066, 1.6200), ('f', .0135, 1.6195), ('f', .033, 1.6225), ('f', .053, 1.628)] + _yan(1.634, 1.640, 1.640, 1.640, 1.640)),
    ('goz', [('f', 0, 1.6370), ('f', .0066, 1.6370), ('f', .0150, 1.6350), ('g', .0305, 1.6435), ('f', .0475, 1.6370)] + ['='] * 5),
    ('kapak', [('f', 0, 1.6480), ('f', .0085, 1.6490), ('f', .0190, 1.6500), ('f', .034, 1.6515), ('f', .052, 1.6480)] + _yan(1.655, 1.660, 1.664, 1.664, 1.664)),
    ('kas', [('f', 0, 1.6620), ('f', .0100, 1.6625), ('f', .0225, 1.6635), ('f', .038, 1.6640), ('f', .054, 1.6620)] + ['='] * 5),
    ('alin', [('f', 0, 1.6880), ('f', .0125, 1.6880), ('f', .0260, 1.6880), ('f', .041, 1.6880), ('f', .055, 1.6870)] + _yan(1.690, 1.692, 1.694, 1.694, 1.694)),
    ('sac', [('r', a, 1.717) for a in (0, 9, 19, 30, 41)] + _yan(1.717, 1.718, 1.718, 1.718, 1.716)),
    ('tepe', [('r', a, 1.7375) for a in (0, 9, 19, 30, 41)] + _yan(1.7375, 1.738, 1.738, 1.738, 1.736)),
    ('tac', [('t',)] * 10)]
BS = {n: i for i, (n, _) in enumerate(BAS_SATIR)}
# dokuda satırın yeri (0 alt, 1 üst): çene ile alın arasına dokunun onda yedisi düşer
_V = {'gogus': 0, 'boyunalt': .055, 'boyun': .095, 'ceneici': .125, 'cene': .155}
KULAK_PAY = .90  # dokunun sağ şeridi kulağındır
def yuzuv(ad, h, c, x, y):
    v = _V.get(ad); v = .155 + (y - 1.5305) / (1.690 - 1.5305) * .705 if v is None else v + (max(0, y - 1.5305) * 2.2 if ad == 'cene' else 0)
    if ad in ('alin',): v = .86
    if ad == 'sac': v = .925
    if ad == 'tepe': v = .972
    if ad == 'tac': v = 1.
    u = .33 * np.arcsin(min(abs(x), .0735) / .075) / np.arcsin(.066 / .075) if h == 'f' else [0, .045, .10, .17, .255, .335, .385, .425, .462, .5][c]
    return u, v
def bas(S, acik=False):
    """Baş ızgarası: 19 satır, 19 sütun (yarımı 10). acik: göğsü açık giysi (tenin kendisi görünür); değilse boyun yakanın içine düz iner, omza yayılmaz."""
    ids, uvs = [], []; yer = {}
    for r, (ad, H) in enumerate(BAS_SATIR):
        sat, uv = [], []
        for c, q in enumerate(H):
            if q in ('=', '+'):
                if q == '=': sat.append(ids[r - 1][c]); uv.append(uvs[r - 1][c]); continue
                sat.append(None); uv.append(None); continue
            t = q[0]; cif = []
            for g in ((1, -1) if c not in (0, 9) else (1,)):
                if t == 'f': h = S.isin([g * q[1], q[2], .6], [0, 0, -1])
                elif t == 'g': h = S.isin([g * q[1], q[2], .6], [0, 0, -1])
                elif t == 'u': h = S.isin([g * q[1], 1.40, q[2]], [0, 1, 0])
                elif t == 'y': h = S.yakin([g * q[1], q[2], q[3]], 'govde')
                elif t == 'r': a = rad(q[1]); h = S.isin([0, q[2], .045], [g * np.sin(a), 0, np.cos(a)], 'bas')
                elif t == 'b': a = rad(q[1]); h = S.isin([0, q[2] if acik or ad != 'boyunalt' else BAS_SATIR[2][1][c][2], .030], [g * np.sin(a), 0, np.cos(a)], 'govde')
                elif t == 't': h = S.isin([0, 1.6, .035], [0, 1, 0]) if 'tac' not in yer else yer['tac']
                if t == 't': yer.setdefault('tac', h)
                in_ = ad == 'boyunalt' and not acik; cif.append(S.ekle(h, n=-.004 if in_ else 0., d=(0, -.0065, .0005) if t == 'g' else (0, -.058, -.012) if in_ else (0, 0, 0), bolge=BAS)); in_ and S.w.__setitem__(cif[-1], np.eye(13)[1])
            sat.append((cif[0], cif[-1])); x, y = (q[1], q[2]) if t in 'fg' else (0, q[2] if t in 'rb' else 0); u, v = yuzuv(ad, 'f' if t in 'fg' else t, c, x, y if t != 'g' else 1.637); uv.append(((.5 + u) * KULAK_PAY, (.5 - u) * KULAK_PAY, v))
        ids.append(sat); uvs.append(uv)
    t0 = ids[-1][0]
    for r in range(len(ids)):
        for c in range(10):
            if ids[r][c] is None: ids[r][c] = ids[1][c]; uvs[r][c] = uvs[1][c]
    ids[-1] = [(t0[0], t0[0])] * 10; id = [cift(s) for s in ids]; uv = [[(q[1], q[2]) for q in s[:0:-1]] + [(q[0], q[2]) for q in s] for s in uvs]
    return Izgara(id, uv)
def kulak(S, g):
    """Kulak: başa oturan altı köşe, dışa taşan kenar, ortası. Üçü de aynı yelpazededir."""
    R = [(1.6430, .050), (1.6370, .0385), (1.6160, .0405), (1.5965, .0530), (1.6040, .0605), (1.6320, .0600)]; id, uv = [], []; cy, cz = 1.619, .051
    al = lambda y, z, dis: S.isin([g * .3, y, z], [-g, 0, 0]) if dis else S.isin([0, y, z], [g, 0, 0]); w = lambda y, z: (KULAK_PAY + .05 + (.049 - (z - .038)) * 0 + (.0495 - z) / .0135 * .040, .5 + (y - 1.62) / .026 * .10)
    a = [S.ekle(al(y - .001, z + (.002 if z < .05 else 0), 0), n=-.002, bolge=BAS) for y, z in R]; b = [S.ekle(al(y, z, 1), n=.0005, bolge=BAS) for y, z in R]; o = S.ekle(al(cy, cz, 1), n=-.001, bolge=BAS)
    t = [0, 1, 2, 3, 4, 5, 0]; t = t[::-1] if g > 0 else t; id = [[a[i] for i in t], [b[i] for i in t], [o] * 7]; uv = [[w(cy + (R[i][0] - cy) * 1.0, cz + (R[i][1] - cz) * 1.0) for i in t], [w(cy + (R[i][0] - cy) * .93, cz + (R[i][1] - cz) * .93) for i in t], [w(cy, cz)] * 7]; return Izgara(id, uv)

# ---------------------------------------------------------------- gövde giysisi
# yarım sütunlar: 0 önün ortası, 1 göğüs, 2 koltuk önü, 3 yan (koltuk altı), 4 koltuk arkası, 5 kürek, 6 sırtın ortası
GOVDE_SATIR = ['ic', 'etek', 'kalca', 'bel', 'kaburga', 'r0', 'r1', 'r2', 'r3', 'r4']; GS = {n: i for i, n in enumerate(GOVDE_SATIR)}
_GA = [0, 34, 62, 90, 118, 146, 180]
def _govde_yer(S, y, c, g, ad='govde'):
    a = rad(_GA[c]); return S.isin([0, y, .01], [g * np.sin(a) * 1.35, 0, np.cos(a)], ad)
def ust(S, etek=.935, n=(.021, .018, .012, .010, .008, .006, .006, .006), yaka=0., genis=0., kapsa=0.):
    """Gövdenin üst giysisi. etek: ucunun yüksekliği (m); n: etekten omuza kumaşın bedenden payı; yaka: V yakanın inişi; genis: yakanın yana açılışı. -> (ızgara, kol ağızları {1: sekiz köşe, -1: ...})"""
    k0 = [etek, etek + (1.12 - etek) * .5, 1.12, 1.215]; ids = [[None] * 7 for _ in GOVDE_SATIR]; pos = {}
    def iki(f, off): return tuple(S.ekle(f(g), n=off) for g in (1, -1))
    for i, y in enumerate(k0):
        for c in range(7): ids[i + 1][c] = iki(lambda g: _govde_yer(S, y, c, g, 'hep' if y < .9 else 'govde'), n[i])
    ids[0] = [tuple(S.kopya(k, n=-.008, d=(0, .010, 0)) for k in q) for q in ids[1]]
    on = lambda x, y: (lambda g: S.isin([g * x, y, .6], [0, 0, -1])); ark = lambda x, y: (lambda g: S.isin([g * x, y, -.6], [0, 0, 1])); up = lambda x, z: (lambda g: S.isin([g * x, 1.56, z], [0, -1, 0]))
    P = {('r0', 0): on(0, 1.285), ('r0', 1): on(.086, 1.283), ('r0', 2): on(.140, 1.312), ('r0', 3): (lambda g: S.isin([0, 1.308, .012], [g, 0, 0])), ('r0', 4): ark(.138, 1.315), ('r0', 5): ark(.080, 1.300), ('r0', 6): ark(0, 1.300),
         ('r1', 0): on(0, 1.340), ('r1', 1): on(.082, 1.342), ('r1', 2): on(.153, 1.352), ('r1', 4): ark(.155, 1.355), ('r1', 5): ark(.080, 1.350), ('r1', 6): ark(0, 1.350),
         ('r2', 0): on(0, 1.392 - yaka * .5), ('r2', 1): on(.074 + genis * .3, 1.396), ('r2', 2): on(.165, 1.398), ('r2', 4): ark(.168, 1.402), ('r2', 5): ark(.075, 1.410), ('r2', 6): ark(0, 1.415),
         ('r3', 0): on(0, 1.448 - yaka), ('r3', 1): on(.049 + genis, 1.458 - yaka * .35), ('r3', 2): on(.171, 1.434), ('r3', 4): ark(.172, 1.438), ('r3', 5): ark(.052 + genis, 1.488), ('r3', 6): ark(0, 1.492),
         ('r4', 1): up(.0645 + genis, .010), ('r4', 2): up(.174, .016)}
    nn = {'r0': n[4], 'r1': n[5], 'r2': n[6], 'r3': n[7], 'r4': n[7]}
    for (r, c), f in P.items(): ids[GS[r]][c] = iki(f, nn[r])
    for c in (0, 6): ids[GS['r4']][c] = ids[GS['r3']][c]
    ids[GS['r4']][5], ids[GS['r4']][4] = ids[GS['r4']][1], ids[GS['r4']][2]
    for r in ('r1', 'r2', 'r3', 'r4'): ids[GS[r]][3] = ids[GS['r0']][3]
    for r in range(10):
        for c in (0, 6): ids[r][c] = (ids[r][c][0],) * 2
    # doku: gövde karonun üst üçte ikisindedir, kol altta
    U = [0, .105, .19, .25, .31, .395, .5]; V = [.36, .36, .46, .56, .66, .765, .83, .89, .955, 1.]; w = lambda c, g, r: (.5 + g * U[c], V[r] if not (r == GS['r4'] and c in (0, 6)) else V[r - 1]); id = [cift(s) for s in ids]; uv = [[w(c, -1, r) for c in range(6, 0, -1)] + [w(c, 1, r) for c in range(7)] for r in range(10)]
    agiz = {g: [ids[GS[r]][c][0 if g > 0 else 1] for r, c in (('r0', 3), ('r1', 2), ('r2', 2), ('r3', 2), ('r4', 2), ('r3', 4), ('r2', 4), ('r1', 4))] for g in (1, -1)}
    return Izgara(id, uv), agiz
def ust_at(r, r2, c, c2):
    """Kol ağzı boştur: r1'in üstünde yan sütunlar çizilmez."""
    return r >= GS['r1'] and 3 in (abs(c - 6), abs(c2 - 6))

# ---------------------------------------------------------------- kol ve el
# sekiz sütun: 0 içte (gövdeye bakan), 2 önde, 4 dışta, 6 arkada
OMUZ, DIRSEK, BILEK = np.array([.182, 1.372, .020]), np.array([.208, 1.117, .016]), np.array([.223, .867, .041])
def _halka(S, o, eks, on, ad, g, nn, son=False, acilar=range(8), kay=0.):
    """o çevresinde, eks doğrultusuna dik sekiz ışın. on: 2. sütunun yönü."""
    e = unit(np.array(eks, float)); f = unit(np.array(on, float) - e * (np.array(on, float) @ e)); q = np.cross(e, f); m = np.array([g, 1, 1.]); q = q if q[0] < 0 else -q  # q içe bakar
    def at(i):
        d = unit((q * np.cos(rad(45 * i + kay)) + f * np.sin(rad(45 * i + kay))) * m); p = np.array(o) * m
        if not son: return S.isin(p, d, ad)
        try: return S.isin(p + d * .09, -d, ad, bos=False)  # el: dıştan içe (parmak araları boştur)
        except ValueError: return S.yakin(p + d * .03, ad)
    return [at(i) for i in acilar]
def kol(S, g, satir, agiz=None, n=None, ic=0, bolge=GOVDE):
    """satir: 0..1 omuz-dirsek, 1..2 dirsek-bilek; 'omuz' omuz başı halkası. agiz: ilk halka gövdenin kol ağzı. n: satır başına pay. ic: kol ucundaki içe kıvrım (m). -> ızgara"""
    ad = 'kolL' if g > 0 else 'kolR'; ids, V = [], []; n = n or [0.] * len(satir)
    if agiz: ids.append(list(agiz)); V.append(0.)
    for t, p in zip(satir, n):
        if t == 'omuz':
            m = np.array([g, 1, 1.]); o = np.array([.178, 1.362, .018]); D = [(-.35, -1, 0), (-.25, -.62, .80), (.18, -.22, 1), (.75, .12, .72), (1, .16, 0), (.75, .12, -.72), (.18, -.22, -1), (-.25, -.62, -.80)]; q = [S.isin(o * m, unit(np.array(d, float)) * m, 'hep') for d in D]; q[0] = S.isin(np.array([.176, 1.352, .014]) * m, np.array([-.1, -1, 0]) * m, 'hep') if False else q[0]; ids.append([S.ekle(h, n=p, bolge=bolge) for h in q]); V.append(.14); continue
        a, b = (OMUZ, DIRSEK) if t < 1 else (DIRSEK, BILEK); f = t if t < 1 else t - 1; o = a + (b - a) * f; e1, e2 = unit(DIRSEK - OMUZ), unit(BILEK - DIRSEK); k = np.clip((t - .85) / .3, 0, 1); ids.append([S.ekle(h, n=p, bolge=bolge) for h in _halka(S, o, e1 * (1 - k) + e2 * k, (0, 0, 1), ad, g, p)]); V.append(t / 2)
    if ic: ids.append([S.kopya(k, n=-ic, d=(0, .008, 0)) for k in ids[-1]]); V.append(V[-1])
    return ids, V
def kapa(ids, V, g, uv):
    """Sekiz köşeli halkaları ızgaraya çevirir; dikiş içtedir (0). uv(sütun payı 0..1, V) -> doku yeri. Sağ kol solun aynası olsun diye sırası terstir."""
    s = list(range(8)) + [0]; w = [i / 8 for i in range(9)]; s, w = (s, w) if g > 0 else (s[::-1], w[::-1]); return Izgara([[r[i] for i in s] for r in ids], [[uv(a, v) for a in w] for v in V], ayna=4)
def kesit(g, sut):
    """Sekiz sütunlu halkada seçilenler -> ızgaranın sütunları."""
    q = sorted(sut) + [8]; return q if g > 0 else sorted(8 - i for i in q)
def el(S, g, bilek):
    """Hafif kapalı sade el: avuç, parmak kökü, orta boğum, uç boğum; her halka parmakların ortasından geçen yayıkça (genişliği işaretten serçeye, kalınlığı avuçtan sırta). Parmak araları boyadır. Başparmak avucun içinden çıkan ayrı borudur. bilek: kolun son halkası. -> (el halkaları, V), (başparmak halkaları, V)"""
    m, e = np.array([g, 1, 1.]), ('elL', 'elR')[g < 0]; J = lambda n, u='head': S.B.joint(n, u); w = J('wrist.L'); P = np.array([[J(f'finger{f}-{i}.L') for f in (2, 3, 4, 5)] for i in (1, 2, 3)] + [[J(f'finger{f}-3.L', 'tail') for f in (2, 3, 4, 5)]]); o = P.mean(1); o[:, 2] = P[:, [0, 3], 2].mean(1); en = (P[:, 0] - P[:, 3])[:, 2] / 2
    def halka(c, eks, a, b, n=8, ad=e, on=(0, 0, 1), bolge=EL):
        k = unit(np.array(eks, float)); f = unit(np.array(on, float) - k * (np.array(on, float) @ k)); q = np.cross(k, f); q = q if q[0] < 0 else -q; r = []
        for i in range(n):
            t = rad(360 / n * i); p = (np.array(c) + q * np.cos(t) * b + f * np.sin(t) * a) * m; h = S.yakin(p, ad); r.append(S.ekle(h, d=tuple(p - h[2]), bolge=bolge))
        return r
    ids, V = [list(bilek)], [0.]; yon = [o[0] - w, o[1] - w, o[2] - o[0], o[3] - o[1]]; av = w * .52 + o[0] * .48
    for c, d, a_, b_, v in ((av, o[0] - w, en[0] + .004, .0150, .26), (o[0], yon[1], en[0] + .0105, .0130, .52), (o[1], yon[2], en[1] + .0090, .0112, .72), (o[2] * .6 + o[3] * .4, yon[3], en[2] + .0050, .0090, .91)): ids.append(halka(c, d, a_, b_)); V.append(v)
    q = o[3] * m; h = S.yakin(q, e); uc = S.ekle(h, d=tuple(q - h[2]), bolge=EL); ids.append([uc] * 8); V.append(1.)
    b1, b2, b3, b4 = J('finger1-1.L'), J('finger1-2.L'), J('finger1-3.L'), J('finger1-3.L', 'tail'); ice = np.array([.004, 0, -.008]); b1, b2, b3, b4 = b1 + ice * [1, 1, 1.6], b2 + ice * .9, b3 + ice * .6, b4 + ice * .3; ad = ('bpL', 'bpR')[g < 0]; bp, bv = [], []
    for c, d, r, v in ((b1 * .7 + w * .3, b2 - b1, .0125, 0.), (b2, b3 - b1, .0128, .45), (b3 * .6 + b4 * .4, b4 - b2, .0100, .85)): bp.append(halka(c, d, r, r * .9, 4, ad)); bv.append(v)
    q = b4 * m; h = S.yakin(q, ad); uc = S.ekle(h, d=tuple(q - h[2]), bolge=EL); bp.append([uc] * 4); bv.append(1.); return (ids, V), (bp, bv)

# ---------------------------------------------------------------- bacak giysisi, bacak, ayakkabı
KALCA, DIZ, AYAKB = np.array([.098, .90, .012]), np.array([.0945, .500, .028]), np.array([.083, .090, .012])
def pelvis(S, bel=1.03, n=(.004, .008, .010), paca=0.):
    """Kalça: belden bacak ayrımına üç halka. -> (ızgara, bacak ağızları)"""
    ids = []; sat = [[(bel, c) for c in range(7)], [(.955, c) for c in range(7)], [(.905, 0), (.900, 1), (.895, 2), (.890, 3), (.885, 4), (.875, 5), (.880, 6)]]
    for q, p in zip(sat, n):
        h = []
        for y, c in q: i = tuple(S.ekle(_govde_yer(S, y, c, g, 'govde'), n=p) for g in (1, -1)); h.append(i if c not in (0, 6) else (i[0],) * 2)
        ids.append(h)
    alt = S.ekle(S.isin([0, .70, .018], [0, 1, 0]), n=paca, d=(0, -.004, 0)); on = tuple([S.ekle(S.isin([0, .868, .3], [0, 0, -1]), n=n[2])] * 2); ark = tuple([S.ekle(S.isin([0, .858, -.3], [0, 0, 1]), n=n[2] * .5)] * 2)
    U = [0, .105, .19, .25, .31, .395, .5]; V = [1., .93, .84]; uv = [[(.5 - U[c], v) for c in range(6, 0, -1)] + [(.5 + U[c], v) for c in range(7)] for v in V]
    ids[2][0], ids[2][6] = on, ark; ag = {g: [alt] + [ids[2][c][g < 0] for c in (0, 1, 2, 3, 4, 5, 6)] for g in (1, -1)}; return Izgara([cift(h) for h in ids], uv), ag
def bacak(S, g, satir, agiz=None, n=None, ic=0):
    """satir: 0..1 kalça-diz, 1..2 diz-bilek. Sütun: 0 içte, 2 önde, 4 dışta, 6 arkada."""
    ad = 'bacakL' if g > 0 else 'bacakR'; ids, V = [], []; n = n or [0.] * len(satir)
    if agiz: ids.append(list(agiz)); V.append(.10)
    for t, p in zip(satir, n):
        a, b = (KALCA, DIZ) if t < 1 else (DIZ, AYAKB); o = a + (b - a) * (t if t < 1 else t - 1); q = _halka(S, o, (0, -1, 0), (0, 0, 1), ad, g, p); ids.append([S.ekle(h, n=p) for h in q]); V.append(t / 2)
    if ic: ids.append([S.kopya(k, n=-ic, d=(0, .010, 0)) for k in ids[-1]]); V.append(V[-1])
    return ids, V
AYAK_SUT = 10
def ayakkabi(S, g, taban=.024, boy=1., bilek=.105):
    """Ayakkabı: taban dış çizgisi iki kez (yer ve tabanın üstü), sayanın omzu, bilek ağzı. Sütun 0 topukta (dikiş), 5 burunda. -> (ayakkabı, ağzını kapatan çorap rengi yelpaze)"""
    m = np.array([g, 1, 1.]); T = np.array  # şablonun sol ayağında (x, z): topuktan burna dış, burundan topuğa iç
    dis = [(.0835, -.040), (.0560, -.018), (.0545, .045), (.0560, .110), (.0660, .172), (.0960, .206), (.1320, .176), (.1420, .118), (.1240, .045), (.1130, -.018)]  # ayak dışa 0,1 rad dönük
    omuz = [(.0835, -.034, .062), (.0610, -.012, .066), (.0630, .048, .072), (.0680, .106, .056), (.0780, .152, .042), (.0980, .176, .036), (.1200, .153, .038), (.1290, .108, .047), (.1130, .046, .064), (.1080, -.012, .064)]
    agz = [(.0835, -.036, bilek), (.0600, -.018, bilek - .006), (.0560, .012, bilek - .008), (.0600, .040, bilek - .006), (.0700, .060, bilek - .010), (.0850, .068, bilek - .012), (.0990, .058, bilek - .010), (.1080, .036, bilek - .006), (.1120, .010, bilek - .008), (.1060, -.020, bilek - .006)]
    bag = S.yakin(np.array([.095, .03, .10]) * m, 'bacakL' if g > 0 else 'bacakR'); p0 = bag[2]; koy = lambda x, y, z: S.ekle(bag, d=tuple(T([x, y, z]) * m - p0), bolge=AYAK); r = [[koy(.0935 + (x - .0935) * .93, .0, z * .97) for x, z in dis], [koy(x, taban, z) for x, z in dis], [koy(x, y, z) for x, z, y in omuz], [koy(x, y, z) for x, z, y in agz]]
    orta = koy(.0935, 0., .085); ids = [[orta] * 10] + r; V = [0., .10, .30, .62, .97]; ic = koy(.083, float(np.mean([q[2] for q in agz])) - .010, .012)
    s = list(range(10)) + [0]; w = [i / 10 for i in range(11)]; s, w = (s[::-1], w[::-1]) if g > 0 else (s, w); return Izgara([[q[i] for i in s] for q in ids], [[(a, v) for a in w] for v in V], ayna=5), Izgara([[r[3][i] for i in s], [ic] * 11], [[(.75, .5)] * 11] * 2, ayna=5)
