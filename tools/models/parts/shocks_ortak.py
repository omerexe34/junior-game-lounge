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
REST = {'coil': 248, 'air': 218}  # önizleme ve gölge için gözden göze boy
# Amortisörlerin kendi malzemeleri (adlar çatallarla ortaktır): shaft kaplamalı mil, dialB sıkışma ayarının düğmesi
material('shaft', ('#e3ad55', .26, .75, 0)); material('dialB', ('#1f62c9', .3, .9, 0))


# ---------------------------------------------------------------- göz ve burç
def eye(w=HALF, r=EYE, y=0): return cyl((-w, y, 0), (w, y, 0), r, c=.9)
def eye_hole(): return cyl((-40, 0, 0), (40, 0, 0), 8.0)


def bushing(p, w=HALF, washer='rubber'):
    """Gözün içindeki yatak ve iki yanındaki kademeli burç: çelik bilezik, flanşlı keçe, kulağa dayanan parlak ara halkası. Cıvata kadronundur."""
    for e in (1, -1):
        v = (e, 0, 0); p.add(lathe([(8.1, w - 1.0), (8.1, w), (7.0, w)], O, v, 18, 30), 'steel', L0); p.add(lathe([(9.9, w - .1), (9.9, w + 1.0), (9.5, w + 1.3), (8.0, w + 1.3)], O, v, 22, 30), washer, L0)
        p.add(lathe([(8.2, w + 1.0), (8.2, w + 2.1), (6.9, w + 3.2), (6.9, HW), (4.6, HW)], O, v, 20, 30), 'alloy', L0)
        p.add(lathe([(9.6, w - .1), (9.6, w + 1.1), (8.0, w + 1.2), (6.9, HW), (4, HW)], O, v, 10, 40), 'alloy', L1)
        p.add(lathe([(8.8, w - .1), (7.0, HW), (0, HW)], O, v, 7, 50), 'alloy', L2); p.add(lathe([(8.6, w - .1), (6.8, HW), (0, HW)], O, v, 4, 60), 'alloy', L3)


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
def coil(p, L, R, r, turns, phase=0.0, sect=1.0):
    """Yay: uç sarımlar kapalı ve taşlanmış (tel tablaya incelerek düz oturur). sect: telin eksen boyunca basıklığı. Her düzeyin kendi örneklemesi vardır; üç köşeli tel ince görünmesin diye kalındır."""
    for keep, per, seg, cut in ((L0, 24, 10, 0), (L1, 15, 7, 0), (L2, 11, 4, 0), (L3, 8, 3, .4)):
        c, _ = coil_line(L, R, r, turns, phase, per, cut); v, n, t = M.sweep(c * MM, r * MM * (1.2 if seg == 3 else 1), seg); n = n.copy(); lo, hi = v[:, 1] < 0, v[:, 1] > L * MM
        n[lo], n[hi] = (0, -1, 0), (0, 1, 0); v[:, 1] = np.clip(v[:, 1], 0, L * MM); p.add((v, n, t), 'spring', keep)


def coil_line(L, R, r, turns, phase, per, cut=0.0):
    t = np.linspace(cut, turns - cut, int((turns - 2 * cut) * per) + 1); w = max(3, per // 2) | 1
    y = np.interp(t, [0, .95, turns - .95, turns], [-r * .6, r * 1.9, L - r * 1.9, L + r * .6]); y = np.convolve(np.pad(y, w // 2, mode='reflect', reflect_type='odd'), np.ones(w) / w, 'valid')
    a = t * 2 * np.pi + phase; return np.stack([np.cos(a) * R, y, np.sin(a) * R], 1), t


def coil_print(p, words, h, L, R, r, turns, phase, at, mat='label'):
    """Yayın telindeki baskı (oran, ölçü): harfler telin dış yüzünü izler. at: yazının ortası (sarım)."""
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


def wrap(p, poly, R, y, ang, mat='label', z=0.0, far=False, lift=.12):
    """Yazıyı y eksenli silindire sarar, okuma yönü eksen boyunca. ang: ortasının açısı (0 ön +z, 90 sol +x); iki yanda da yazının üstü öne (+z) bakar.
    far: 2. düzeyde de sadeleşmiş harfleri kalır (iri yazı)."""
    e = -1 if np.sin(np.radians(ang)) < -.01 else 1; g0 = shapely.affinity.scale(poly, e, e, origin=(0, 0))
    for keep, tol, dv, up in ((L0, .02, 1.9, 0), (L1, .16, 3.4, .06), (L2, .32, 5.0, .4))[:3 if far else 2]:
        V, T = dice(g0.simplify(tol) if tol else g0, 0, dv); w = np.radians(ang) - V[:, 1] / R; n = np.stack([np.sin(w), 0 * w, np.cos(w)], 1); q = n * (R + lift + up); q[:, 1] = y + V[:, 0]; q[:, 2] += z; p.add(M._outward(q * MM, n, T), mat, keep)


def fit(poly, w):
    """Yazıyı en çok w boyuna küçültür."""
    a, _, b, _ = poly.bounds; k = min(1, w / (b - a)); return shapely.affinity.scale(poly, k, k, origin=(0, 0))


def beside(*parts, gap=2.0):
    """Çizimleri yan yana dizer, ortalar."""
    out, x = [], 0
    for g in parts: a, _, b, _ = g.bounds; out.append(shapely.affinity.translate(g, x - a)); x += b - a + gap
    return shapely.affinity.translate(unary_union(out), -(x - gap) / 2)


# ---------------------------------------------------------------- toplama
def stage(P, id, kind, frame=None, L=None, spring=None):
    """Amortisörü L boyunda toplar: mil karşıdan bakar, yay iki tabla arasına ölçeklenir. frame: sonucun hangi parçanın çerçevesinde isteneceği."""
    L = (L or REST[kind]) * MM; I = np.eye(3); Q = {'body': (I, O), 'yazih': (I, O), 'yazik': (I, O), 'shaft': (np.diag([1., -1, -1]), np.array([0, L, 0]))}
    if spring: s0, s1, n = (v * MM for v in spring); k = (L - s0 - s1) / n; Q['spring'] = Q['yazi'] = (np.diag([1., k, 1.]), np.array([0, s0, 0]))
    R0, t0 = Q[frame or 'body']; J = np.linalg.inv(R0); out = []
    for k, (R, t) in Q.items():
        if f'{id}.{k}' in P: q = M.Part(); q.merge(P[f'{id}.{k}'], J @ R, J @ (t - t0)); out.append(q)
    return out


def shop(KIND, SPRING, PIG={}, CAN={}):
    """Modülün sahnesi, gölgesi ve META'sı. KIND: {kimlik: 'coil' | 'air'}, SPRING: {kimlik: (seat0, seat1, len)}, PIG ve CAN: baskıların ortası, haznede (y, z), hava kutusunda y; mm.
    META[kimlik]: seat0, seat1, len (yaylıda), yazih, yazik ([y, z]: JS baskıyı bu noktada ters çevirir, hazne altta duran kadroda yazı baş aşağı kalmasın)."""
    def SCENE(P):
        ids = [k for k in KIND if k + '.body' in P]; out = []
        for i, k in enumerate(ids):
            for q in stage(P, k, KIND[k], None, None, SPRING.get(k)): s = M.Part(); s.merge(q, None, (((len(ids) - 1) / 2 - i) * .11, 0, 0)); out.append(s)
        return out
    def around(P, n): return {k: v for k, v in P.items() if k == n} if n.endswith('.shaft') else P  # mil gövdeye girip çıkar: duruştaki gölgesi yola çıkan altını kararttığı için yalnız kendi gölgesi pişer
    def OCCLUDERS(P): return {n: bake.Occluder(stage(around(P, n), n.split('.')[0], KIND[n.split('.')[0]], n.split('.')[1], None, SPRING.get(n.split('.')[0]))) for n in P}
    return SCENE, OCCLUDERS, {k: {**dict(zip(('seat0', 'seat1', 'len'), (round(v * MM, 5) for v in SPRING.get(k, ())))), **({'yazih': [round(v * MM, 5) for v in PIG[k]]} if k in PIG else {}), **({'yazik': [round(CAN[k] * MM, 5), 0]} if k in CAN else {})} for k in KIND}


BAKE = {'reach': .05, 'ao_floor': .3}
GROUND = None
LIBS = ('jf/freze.py', 'jf/harf_amor.json', 'parts/shocks_ortak.py')
