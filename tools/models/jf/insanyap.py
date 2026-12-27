"""Bir insanı parçalarından kurar: örgü (kisi.py, sac.py), bedene oturtma (orgu.py), dört elle seçilmiş kademe, karo boyaları (yuzboya.py, kumasboya.py) -> pakete hazır köşeler.

  I = Insan(kim)   kim: {beden: insan.Beden sürgüleri, yuz: yuzboya KIM, sac, sacrenk, ust: {...}, alt: {...}, ayak: {...}, renk: {1: üst, 2: alt, 3: ek, 4: saç, 5: ten}}
  I.kademe(k)      -> {V, N, W, uv (karoda), karo, slot, koyu, parlak, T}
Kademe 0 yakın (1800-2000 üçgen), 1 orta (650-770), 2 uzak (250-290), 3 en uzak (~150). Hepsi aynı halkalardandır, aynı dokuyu okur; sadeleştirici çalışmaz."""
import numpy as np
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
from . import insan as B_, kisi as K, sac as SC, yuzboya as YB
from .kisi import BS, GS as GS_, tum
from .mesh import unit
from .orgu import Izgara, Oturt, Sablon, dikme

_S = None
def sablon():
    global _S
    if _S is None: _S = Sablon()
    return _S
UST, ALT, EK, SAC, TEN = 1, 2, 3, 4, 5
K8 = [list(range(8)), [0, 1, 3, 4, 5, 7], [0, 2, 4, 6], [0, 2, 4, 6]]  # sekizlik halkanın kademeleri


def orta(V, T): return V[np.unique(T)].mean(0)
def kalcaya(c):
    """Bacağın payını c katına indirir, kalanı kalçanındır."""
    def f(w): w = w.copy(); b = w[7:].sum() * (1 - c); w[7:] *= c; w[0] += b; return w
    return f
def _kolla(a, f):
    """Göğüsle a kolu arasında bölünen ağırlık: kolun payı f. Koltuk altının halkaları kol kalkınca sırayla açılır, kıvrılıp içeri girmez."""
    return lambda w: np.eye(13)[1] * (1 - f) + np.eye(13)[a] * f
def eksen(V, T): P = V[T].mean(1).copy(); P[:, 0] = 0; P[:, 2] = np.median(P[:, 2]) * .5; return P

DIZDEN = [0, .20, .30, .45, .80, .95, 0]  # uzun eteğin ucu dizden aşağısını izler: arkadaki bacak topuğunu kaldırınca etek de geriye açılır, baldır kumaştan çıkmaz
ACIK = -.38  # boş elin parmak büküklüğü: kalkan kolda pençe değil el görünür
class Parca:
    """g: Izgara, kad: kademe başına (satırlar, sütunlar) ya da None; sis: ucuz kademede kaybolan hacim halka halka geri verilir; oku: karodaki yer dönüşümü uv -> uv."""
    def __init__(s, grup, g, kad, karo, yuva=0, parlak=.08, at=None, sis=True, oku=None, yon=None): s.ters = False; s.yon = yon; s.grup, s.g, s.kad, s.karo, s.yuva, s.parlak, s.at, s.sis, s.oku = grup, g, kad, karo, yuva, parlak, at or (lambda k: None), sis, oku


class Insan:
    def __init__(s, kim, aa=2):
        s.kim = kim; S = s.S = sablon(); S.sifirla(); s.karart = {}; s.P = []; s.karo = {}; s.bas(); s.ust(); s.alt(); s.ayak()
        for f in kim.get('ek', []): f(s)
        tut = {getattr(f, 'el', None) for f in kim.get('ek', [])}; s.O = Oturt(S, B_.Beden(**{**kim['beden'], 'parmak': tuple(.45 if q in tut else ACIK for q in (0, 1))}))  # eşya tutan el kapalı, boş el açıktır
        s.boy = float(s.O.X[S.T, 1].max()); s.kur()
    def ekle(s, *a, **k): s.P.append(Parca(*a, **k))
    def karoda(s, ad, x0, y0, x1, y1): return lambda uv: np.array([x0, y0]) + uv * [x1 - x0, y1 - y0]

    # ------------------------------------------------------------ baş
    def bas(s):
        S, k = s.S, s.kim; s.bas_ = g = K.bas(S, bool(s.kim.get('acik'))); s.isr = YB.isaretler(S); s.kulak = [K.kulak(S, a) for a in (1, -1)]; h = k.get('sac'); s.sacb = None; bas = 0 if k.get('acik') else 1
        if h: s.sac_, s.sacb = SC.sac(S, h, k.get('sackat', 1.))
        bl = k.get('baslik'); b2 = None
        if bl: s.bas2, b2 = SC.sac(S, bl)
        
        def kir(q):
            f = [SC.ortu(b, pay=(.012, .020, .034, .05)[q]) for b in (s.sacb, b2) if b]; return (lambda *a: any(g(*a) for g in f)) if f else None
        at = k.get('basat') or kir; R = lambda *o: [BS[x] for x in o]
        s.ekle('bas', g, [(list(range(bas, 19)), None), (([0] if not bas else []) + R('boyunalt', 'ceneici', 'cene', 'agiz', 'burun', 'goz', 'kas', 'sac', 'tepe', 'tac'), tum([0, 2, 4, 6, 8, 9], 9)), (R('boyunalt', 'ceneici', 'cene', 'kas', 'tepe', 'tac'), tum([0, 3, 6, 9], 9)), (R('boyunalt', 'ceneici', 'cene', 'kas', 'tac'), tum([0, 5, 9], 9))], 'yuz', parlak=.16, at=at)
        if not k.get('kulaksiz'):
            for q in s.kulak: s.ekle('kulak', q, [([0, 1, 2], None), ([1, 2], [0, 1, 3, 5, 6]) if False else ([0, 2], [0, 2, 4, 6]), None, None], 'yuz', parlak=.12, sis=False)
        if h: st = SC.ortu(b2, pay=.02) if bl else None; s.ekle('sac', s.sac_, [SC.kademe(q, s.sacb) for q in range(4)] if not bl else [(['ic', 'uc', 'yan', 'orta'], None), (['ic', 'uc', 'orta'], [0, 2, 4, 6, 8, 9]), (['uc', 'orta'], [0, 3, 5, 6, 9]) if h in ('uzun', 'bob') else None, None], 'sac', SAC, .22, yon=eksen)
        if h and bl:
            f = lambda x: [SC.SATIR.index(a) for a in x]; s.P[-1].kad = [(f(q[0]), sorted({9 - i for i in q[1]} | {9 + i for i in q[1]}) if q[1] else None) if q else None for q in s.P[-1].kad]
        if h and bl:  # şapkanın altındaki saç başa yapışıktır
            for r in ('yan', 'orta', 'ust', 'tepe', 'tac'):
                for i in set(s.sac_.id[SC.SATIR.index(r)].tolist()): S.n[i] = min(S.n[i], .004 if r == 'yan' else -.002)
        if h == 'topuz': s.ekle('topuz', SC.topuz(S), [(None, None), ([0, 1, 3, 4], [0, 2, 4, 6, 8]), ([0, 2, 4], [0, 2, 4, 6, 8]), None], 'sac', SAC, .22, sis=False, yon=orta)
        ky = k.get('kuyruk')
        for yol, yar in ([SC.ATKUYRUK] if ky == 'at' else [SC.CIFTKUYRUK(1), SC.CIFTKUYRUK(-1)] if ky == 'cift' else []): s.ekle('topuz', SC.kuyruk(S, yol, yar), [(None, None), ([0, 2, 3, 4], [0, 2, 4, 6]), ([0, 2, 4], [0, 2, 4, 6]), None], 'sac', SAC, .22, sis=False, yon=orta)
        if k.get('kupe'):
            for a in (1, -1): s.ekle('kupe', SC.kupe(S, a), [(None, None), None, None, None], 'altin', 0, .6, sis=False, yon=orta)
        if bl:
            s.ekle('baslik', s.bas2, [SC.kademe(q, b2) for q in range(4)], 'baslik', k.get('baslikyuva', EK), .08)
            if 'siper' in b2: s.ekle('siper', SC.siper(S, s.bas2, b2), [SC.siper_kad(b2, q) for q in range(4)], 'baslik', k.get('baslikyuva', EK), .08, sis=False, yon=orta)
        if k.get('gozluk'):
            cer, cam = SC.gozluk(S, k['gozluk'])
            for g_ in cer: s.ekle('gozluk', g_, [(None, None), (None, [0, 2, 4, 6, 8, 10]) if g_.id.shape[1] == 11 else (None, None), None, None], 'cerceve', 0, .35, sis=False, yon=eksen)
            if k['gozluk'] == 'gunes':
                for g_ in cam: s.ekle('cam', g_, [(None, None), (None, [0, 2, 4, 6, 8, 10]), (None, [0, 2, 5, 7, 10]), None], 'cam', 0, .75, sis=False, yon=eksen)
        if k.get('sakalkalin'):  # sakal yüzde boyadır; kalınlığı çene halkalarının dışa itilmesidir
            for ad, c0 in (('cene', 6), ('cukur', 6), ('altdudak', 2), ('burunalti', 2), ('ceneici', 5)):
                for c, i in enumerate(g.id[BS[ad]]):
                    c = abs(c - 9); kal = k['sakalkalin'] * (1 if c < c0 else 0); kal *= {'burunalti': .35 if c < 2 else (0 if c < 4 else 0), 'altdudak': .5 if c < 2 else 0}.get(ad, 1.)
                    if kal and S.n[i] == 0: S.n[i] = kal

    # ------------------------------------------------------------ üst giysi, kol, el
    def ust(s):
        S, u = s.S, {**dict(etek=.935, kol='kisa', yaka=0., genis=0., bol=0., band=.0), **s.kim.get('ust', {})}; b = u['bol']; n = [.021 + b, .018 + b * 1.2, .012 + b, .010 + b * .7, .008 + b * .4, .006 + b * .3, .006, .007]; g, ag = K.ust(S, u['etek'], n, u['yaka'], u['genis']); C = list(range(13))
        s.ekle('ust', g, [(None, None), ([1, 3, 5, 6, 8, 9], C), ([1, 3, 7, 9], C), ([1, 7, 9], C)], 'ust', u.get('yuva', UST), .06, at=lambda q: K.ust_at)
        for g_, a in ((0, 3), (1, 5)):  # koltuk altı kolla biraz kalkar
            i = g.id[GS_['r0']][9 if g_ == 0 else 3]; S.w[i] = _kolla(a, .30)
            for q, c in (('r0', 2), ('r0', 4), ('r1', 2), ('r1', 4)): i = g.id[GS_[q]][6 + c * (1 if g_ == 0 else -1)]; S.w[i] = _kolla(a, .16 if q == 'r1' else .08)
        if s.kim['beden'].get('sex', 1) < .5:  # kumaş göğsün ucunda sivrilmez, altına gerilir
            for c in (5, 7): S.n[g.id[GS_['r0']][c]] -= .012; S.n[g.id[GS_['kaburga']][c]] += .010
        for r, c in ((0, .30), (1, .30), (2, .60)):  # etek ucu kalçayla durur, oturunca bacakla kalkıp diş diş olmaz
            for i in set(g.id[r].tolist()): S.w[i] = kalcaya(c)
        # yaka: boyun çevresinde kalınlığı olan ince bant; her köşesi boynun eksenine doğru içeri ve biraz yukarıdadır
        G = g.id; yol = [G[8][0], G[8][1], G[9][1], G[8][5], G[8][6], G[8][7], G[9][11], G[8][11]]; m = np.array([0, 0, .012]); y1, y2 = [], []
        for j, i in enumerate(yol):
            P = S.yer(i); d = (m - P) * [1, 0, 1]; d = d / np.linalg.norm(d); yan = j in (2, 6); y1.append(S.kopya(i, d=tuple(d * (.0055 if yan else .0035) + [0, (.0030 if yan else .0065) + u['band'], 0]))); y2.append(S.kopya(i, d=tuple(d * (.0200 if yan else .0120) + [0, (-.0030 if yan else -.0030) + u['band'] * .8, 0])))
        kap = lambda L: L + [L[0]]; U = np.linspace(0, 1, 9); s.ekle('yaka', Izgara([kap(yol), kap(y1), kap(y2)], [[(a, v) for a in U] for v in (.345, .335, .325)]), [([0, 1, 2], None), ([0, 2], None), None, None], 'ust', u.get('yuva', UST), .06, sis=False, yon=lambda V, T: V[T].mean(1) * [0, 1, 0] + [0, -.02, .012])
        kol = u['kol']; s.kolboy = kol
        for a in (1, -1):
            uv = lambda p, v: (p, .30 * (1 - min(v / {'kisa': .32, 'yarim': .5, 'uzun': 1.}.get(kol, .32), 1.)))
            if kol == 'yok': ten = ['omuz', .30, .62, .86, 1., 1.13, 1.45, 1.95]; tn = [.0] * 8; bas = ag[a]
            else:
                bas = None
                sat, pay = {'kisa': (['omuz', .33, .60], [.008, .011, .015]), 'yarim': (['omuz', .33, .62, .84], [.008, .011, .014, .016]), 'uzun': (['omuz', .33, .60, .86, 1., 1.13, 1.45, 1.88], [.008, .010, .010, .011, .012, .012, .012, .011])}[kol]; pay = [p + b * .5 for p in pay]; ids, V = K.kol(S, a, sat, ag[a], pay, ic=.007); m = len(ids); [S.w.__setitem__(ids[1][c], _kolla(3 if a > 0 else 5, f)) for c, f in ((0, .52), (1, .60), (7, .60))]; R = {'kisa': ([0, 1, 3], [0, 3], [0, 3]), 'yarim': ([0, 1, 3, 4], [0, 4], [0, 4]), 'uzun': ([0, 1, 3, 5, 8], [0, 5, 8], [0, 8])}[kol]
                s.ekle('ust', K.kapa(ids, V, a, uv), [(None, None)] + [(r, K.kesit(a, K8[q + 1])) for q, r in enumerate(R)], 'ust', u.get('yuva', UST), .06); ten, tn = {'kisa': ([.50, .86, 1., 1.13, 1.45, 1.95], [-.002] + [0.] * 5), 'yarim': ([.76, 1., 1.13, 1.45, 1.95], [-.002] + [0.] * 4), 'uzun': ([1.78, 1.95], [-.003, 0.])}[kol]
            ids, V = K.kol(S, a, ten, bas, tn); (e, ev), (bp, bv) = K.el(S, a, ids[-1]); n0 = len(ids); ids += e[1:]; V = [v * .60 for v in V] + [.60 + v * .40 for v in ev[1:]]; son = len(ids) - 1; dir_ = ten.index(1.) + (bas is not None) if 1. in ten else 0; R = [sorted({0, dir_, n0 - 1, n0 + 1, son - 1, son}), sorted({0, dir_, n0 + 1, son}), [0, n0 + 1, son]]; q = K.kapa(ids, V, a, lambda p, v: (p * .8, 1 - v)); s.ekle('kol', q, [(None, None)] + [(r, K.kesit(a, K8[i + 1])) for i, r in enumerate(R)], 'ten', TEN, .14)
            w = [0, 1, 2, 3, 0]; w = w if a > 0 else w[::-1]; s.ekle('bp', Izgara([[r[i] for i in w] for r in bp], [[(.82 + .16 * i / 4, .40 * (1 - v)) for i in range(5)] for v in bv], ayna=2), [(None, None), ([0, 3], None), None, None], 'ten', TEN, .14, sis=False)

    # ------------------------------------------------------------ alt giysi, bacak
    def alt(s):
        S, u = s.S, {**dict(tur='pantolon', bol=0., boy=None), **s.kim.get('alt', {})}; t, b = u['tur'], u['bol']; s.altur = t
        if t == 'etek': return s.etek(u)
        pz, ag = K.pelvis(S, n=(.003, .007 + b * .5, .010 + b * .7)); C12 = list(range(13)); s.ekle('alt', pz, [(None, None), ([1, 2], tum([0, 2, 3, 4, 6], 6)), ([1, 2], tum([1, 3, 5], 6) + ([])), ([1, 2], tum([1, 3, 5], 6))], 'alt', ALT, .06, sis=False); kapa = tum([1, 3, 5], 6); s.P[-1].kad[2] = s.P[-1].kad[3] = ([1, 2], [1, 3, 5, 7, 9, 11]); x = ag[1][0]; G = pz.id
        s.ekle('alt', Izgara([[G[1][11], G[1][1]], [G[2][11], G[2][1]], [x, x], [G[2][7], G[2][5]]], [[pz.uv[1][11], pz.uv[1][1]], [pz.uv[2][11], pz.uv[2][1]], [(.5, .8)] * 2, [pz.uv[2][7], pz.uv[2][5]]], ayna=0), [None, None, (None, None), (None, None)], 'alt', ALT, .06, sis=False, yon=orta)
        for a in (1, -1):
            if t == 'pantolon': sat = [.26, .55, .85, 1., 1.15, 1.35, 1.70, u['boy'] or 1.96]; p = [.010, .010, .010, .011, .012, .012, .016, .020]; p = [q + b * k for q, k in zip(p, (.7, .9, 1, 1, 1.1, 1.2, 1.6, 1.8))]; R = ([0, 2, 4, 6, 8], [0, 4, 8], [0, 8])
            else: sat = [.26, (u['boy'] or .72) * .72, u['boy'] or .72]; p = [.012 + b * .8, .016 + b, .021 + b * 1.2]; R = ([0, 2, 3], [0, 3], [0, 3])
            ids, V = K.bacak(S, a, sat, ag[a], p, ic=.009); V = [.10 + (v - .10) / (V[-1] - .10) * .9 for v in V]; s.ekle('alt', K.kapa(ids, V, a, lambda q, v: (q, .84 * (1 - v) + .0)), [(None, None)] + [(r, K.kesit(a, K8[i + 1])) for i, r in enumerate(R)], 'alt', ALT, .06)
            if t != 'pantolon': s.bacak(a, (u['boy'] or .72) - .16)
            elif s.kim.get('ayak', {}).get('bilek', 0) < .18: s.corap(a, 1.70)
    def bacak(s, a, ust):
        kis = lambda ids: [(s.S.d.__setitem__(i, (0, -.034, 0)), s.S.n.__setitem__(i, -.018)) for i in ids[-1]]  # son halka ayakkabının içine iner: ayak nasıl dönerse dönsün arada boşluk açılmaz
        sat = [q for q in (ust, .86, 1., 1.15, 1.35, 1.76, 1.97) if q == ust or q > ust + .06]; ids, V = K.bacak(s.S, a, sat, None, [-.003] + [0.] * (len(sat) - 1)); kis(ids); d = sat.index(1.) if 1. in sat else 0; n = len(ids) - 1; R = [sorted({0, d, sat.index(1.35), n}), sorted({0, d, n}), [0, n]]; s.ekle('bacak', K.kapa(ids, V, a, lambda q, v: (q * .8, .43 + .55 * (1 - v))), [(None, None)] + [(r, K.kesit(a, K8[i + 1])) for i, r in enumerate(R)], 'ten', TEN, .12)  # karoda v < 0,40 elindir (parmak araları)
        if s.kim.get('ayak', {}).get('corap', 1): s.corap(a)
    def corap(s, a, ust=1.76):
        """Çorap: üst halkası bacağınkiyle aynı yerdedir (iç içe girmez), altı ayakkabının içindedir. Pantolonun altında da vardır: bacak bacak üstüne atılınca paçadan görünür."""
        i, v = K.bacak(s.S, a, [ust, 1.98], None, [.0045, .0045]); [(s.S.d.__setitem__(q, (0, -.034, 0)), s.S.n.__setitem__(q, -.016)) for q in i[-1]]; s.ekle('corap', K.kapa(i, v, a, lambda q, v: (.62 + .3 * q, .06 if v > .95 else .20)), [(None, None), None, None, None], 'ayak', 0, .04)
    def etek(s, u):
        """Etek ya da elbisenin altı: tek çevre; ön ve arka ortası iki bacağın arasında kalır."""
        S = s.S; boy, ac = u['boy'] or .56, u.get('ac', 1.); r = np.radians([0, 34, 62, 90, 118, 146, 180]); ids, V = [], []; yy = [1.02, .93, .80, .5 * (.80 + boy) if boy < .7 else .72, boy]
        for j, y in enumerate(yy):
            h = []; t = np.clip((.93 - y) / .55, 0, 1); rx, rz, zc = .188 + .060 * ac * t, .132 + .085 * ac * t, .016
            for c, a in enumerate(r):
                q = []
                for g in (1, -1):
                    if y >= .9: q.append(S.ekle(K._govde_yer(S, y, c, g, 'govde'), n=.008 if j else .003)); continue
                    dal = 1 + .035 * t * np.cos(c * np.pi) * (0 < c < 6); p = np.array([g * rx * np.sin(a) * dal, y, zc + rz * np.cos(a) * dal]); b = S.yakin(p * [1, 1, 1] if abs(p[0]) > .02 else p + [.03 * g, 0, 0]); i = S.ekle(b, d=tuple(p - b[2])); k = 1. if t > .2 else .0; sol = .5 + .5 * np.clip(1.7 * np.sin(a), -1, 1) * g; w = np.zeros(13); w[0] = 1 - k; bal = DIZDEN[c] * np.clip((.56 - y) / .16, 0, 1) * (0 < c < 6); w[7:11] = k * sol * (1 - bal), k * sol * bal, k * (1 - sol) * (1 - bal), k * (1 - sol) * bal; S.w[i] = w; q.append(i); c == 6 and S.d.__setitem__(i, tuple(np.array(S.d[i]) + [0, .10 * np.clip(.56 - y, 0, .3) + .012 * (j == len(yy) - 1), -.012 * t]))  # arkanın ortası iki bacağın ortalamasıdır, yürürken kalkmaz: ucu biraz kısadır ki sivri sarkmasın
                h.append(tuple(q) if c not in (0, 6) else (q[0],) * 2)
            ids.append(h); V.append(1 - .96 * j / 4)
        ids.append([tuple(S.kopya(i, n=-.0, d=(0, .012, 0)) for i in q) for q in ids[-1]]); V.append(.0); o = S.ekle(S.yakin([0, boy + .06, .016]), d=tuple(np.array([0, boy + .06, .016]) - S.yakin([0, boy + .06, .016])[2])); w = np.zeros(13); w[7] = w[9] = .5; S.w[o] = w; s.karart = {i: .22 for q in ids[-1] + [(o,)] for i in q}; ids.append([(o, o)] * 7); V.append(.02)  # astar: eteğin ağzı kapalıdır, oturunca içi görünmez
        for h in ids: h[0], h[6] = (h[0][0],) * 2, (h[6][0],) * 2
        U = [0, .095, .175, .25, .325, .405, .5]; g = Izgara([K.cift(h) for h in ids], [[(.5 - U[c], v) for c in range(6, 0, -1)] + [(.5 + U[c], v) for c in range(7)] for v in V]); s.ekle('alt', g, [(None, None), ([0, 2, 4, 6], tum([0, 1, 3, 5, 6], 6)), ([0, 2, 4, 6], tum([0, 2, 4, 6], 6)), ([0, 4], tum([0, 3, 6], 6))], 'alt', u.get('yuva', ALT), .06)
        for a in (1, -1): s.bacak(a, np.clip((.90 - boy) / .40 - .22, .3, 1.2))
    def ayak(s):
        u = s.kim.get('ayak', {})
        for a in (1, -1): g, ag = K.ayakkabi(s.S, a, u.get('taban', .024), bilek=u.get('bilek', .146 if s.altur == 'pantolon' else .105)); s.ekle('ayak', g, [(None, None), ([1, 3, 4], [0, 2, 4, 6, 8, 10]), ([1, 4], [0, 4, 6, 10]), ([1, 4], [0, 4, 6, 10])], 'ayak', u.get('yuva', 0), .20, sis=False, yon=orta, oku=lambda uv: uv * [.60, 1]); s.ekle('agiz', ag, [(None, None), None, None, None], 'ayak', 0, .04, sis=False, yon=lambda V, T: V[T].mean(1) - [0, .1, 0])

    # ------------------------------------------------------------ hepsi bir arada
    def kur(s):
        O, n = s.O, len(s.O.V); s.par = [[] for _ in range(4)]; gr = {}
        for p in s.P:
            for k in range(4):
                if not p.kad[k]: s.par[k].append((np.zeros((0, 3), int), np.zeros((0, 3, 2)))); continue
                T, U = p.g.ucgen(*p.kad[k], at=p.at(k)); s.par[k].append((T, p.oku(U) if p.oku else U))
            # sarım yönü: parça hangi düzende dizilmiş olursa olsun üçgenleri bedenden dışa bakar
            T = next((s.par[k][-1][0] for k in range(4) if len(s.par[k][-1][0])), None)
            if T is not None:
                V = O.V[T]; g = np.cross(V[:, 1] - V[:, 0], V[:, 2] - V[:, 0]); dis = O.N[T].sum(1) if p.yon is None else V.mean(1) - p.yon(O.V, T)
                if (g * dis).sum() < 0:
                    p.ters = True
                    for k in range(4): s.par[k][-1] = tuple(q[:, ::-1] for q in s.par[k][-1])
        s.N = {}
        for g in {p.grup for p in s.P}:
            T = np.concatenate([q[0] for p, q in zip(s.P, s.par[0]) if p.grup == g] or [np.zeros((0, 3), int)]); T2 = np.concatenate([q[0] for p, q in zip(s.P, s.par[2]) if p.grup == g]); N = dikme(O.V, T, n); bos = np.linalg.norm(N, axis=1) < 1e-12; N[bos] = dikme(O.V, T2, n)[bos] if len(T2) else O.N[bos]; bos = np.linalg.norm(N, axis=1) < 1e-12; N[bos] = O.N[bos]; s.N[g] = unit(N)
        T = np.concatenate([q[0] for q in s.par[0]]); I = RayMeshIntersector(trimesh.Trimesh(O.V, T, process=False)); s.ao = {}; d = unit(np.random.default_rng(2).normal(size=(40, 3))); d[:, 1] = np.abs(d[:, 1]) * 1.1 - .25; d = unit(d)
        for g, N in s.N.items():
            i = np.unique(np.concatenate([q[0].ravel() for k in range(4) for p, q in zip(s.P, s.par[k]) if p.grup == g])).astype(int); a = np.zeros(len(i)); w = np.zeros(len(i))
            for v in d: c = N[i] @ v; m = c > .05; w += m * c; a[m] += c[m] * ~I.intersects_any((O.V[i] + N[i] * .006)[m], np.tile(v, (m.sum(), 1)))
            q = np.ones(n); q[i] = a / np.maximum(w, 1e-9); s.ao[g] = q; [q.__setitem__(i, min(q[i], b)) for i, b in s.karart.items()]
        s.kay = [np.zeros((n, 3))] + [s.sisir(k) for k in (1, 2, 3)]
    def sisir(s, k):
        """Halkadan sütun çıkınca çokgen küçülür: kalan köşeler halkanın ortasından dışa itilir, alan aynı kalır; kol incelmez, baş daralmaz."""
        O = s.O; D, w = np.zeros((len(O.V), 3)), np.zeros(len(O.V)); al = lambda P: np.linalg.norm(np.cross(P - P.mean(0), np.roll(P, -1, 0) - P.mean(0)).sum(0))
        for p in s.P:
            if not p.kad[k] or not p.sis: continue
            R, C = p.kad[k]; R = R or range(p.g.id.shape[0])
            if C is None: continue
            for r in R:
                H = p.g.id[r]; tek = lambda L: list(dict.fromkeys(L)); a, b = tek(H.tolist()), tek(H[C].tolist())
                if len(b) < 3 or len(a) == len(b): continue
                P, Q = O.V[a], O.V[b]; f = np.clip(np.sqrt(al(P) / max(al(Q), 1e-9)), 1, 1.22) - 1; D[b] += (Q - P.mean(0)) * f; w[b] += 1
        return D / np.maximum(w, 1)[:, None]
    def kademe(s, k):
        """-> köşeler ve üçgenler; uv karonun içindedir (0..1, y yukarı), karo köşe başına karo adı."""
        O = s.O; X = {a: [] for a in ('V', 'N', 'W', 'uv', 'karo', 'slot', 'koyu', 'parlak', 'T')}; n = 0
        for p, (T, U) in zip(s.P, s.par[k]):
            if not len(T): continue
            q = np.round(np.concatenate([T.reshape(-1, 1), U.reshape(-1, 2)], 1), 5); L, t = np.unique(q, axis=0, return_inverse=True); i = L[:, 0].astype(int); a = s.ao[p.grup][i]; X['V'].append(O.V[i] + s.kay[k][i]); X['N'].append(s.N[p.grup][i]); X['W'].append(O.W[i]); X['uv'].append(np.clip(L[:, 1:], 0, 1)); X['karo'].append(np.full(len(i), p.karo, dtype=object)); X['slot'].append(np.full(len(i), p.yuva)); X['koyu'].append(np.sqrt(np.clip(.42 + .72 * a, 0, 1)) if p.grup != 'bas' else np.sqrt(np.clip(.62 + .48 * a, 0, 1))); X['parlak'].append(np.full(len(i), p.parlak)); X['T'].append(t.reshape(-1, 3) + n); n += len(i)
        X = {a: np.concatenate(b) for a, b in X.items()}; X['V'][:, 1] = np.maximum(X['V'][:, 1], 0); return X
    def yuzkaro(s, w=288, h=288, aa=2):
        from PIL import Image
        T, U = [], []; q = s.bas_.ucgen(); T.append(q[0]); U.append(q[1])
        for g in s.kulak: a, b = g.ucgen(); T.append(a); U.append(b)
        n = len(T[0]); T, U = np.concatenate(T), np.concatenate(U); Y = YB.Yuzey(s.O, s.S, T, U, w * aa, h * aa); kim = {**s.kim['yuz'], 'ten': s.kim['renk'][5]}
        if s.sacb is not None: kim |= dict(sac=s.kim['renk'][4], sacdip=SC.dip(s.S, s.O, s.sacb))
        C = YB.yuz(Y, s.O, s.isr, kim, Y.no[Y.m] >= n); im = Y.resim(C, YB.hexs(kim['ten'])); return np.asarray(Image.fromarray((im * 255 + .5).astype(np.uint8)).resize((w, h), Image.LANCZOS))
