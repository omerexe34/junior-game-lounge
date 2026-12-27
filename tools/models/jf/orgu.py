"""Şehirdeki insanların örgüsü: elle dizilmiş halkalar. Sadeleştirici yoktur; ucuz kademe aynı halkalardan bütün halka çıkarılarak kurulur.

Her köşe ŞABLON gövdede (yirmi beş yaş, orta kilo, 1,75 m) bir kez seçilir ve o yerdeki üçgene bağlanır (tutamak). MakeHuman'ın bütün gövdeleri aynı üçgenleri taşıdığı için aynı örgü çocuğa, yaşlıya,
kiloluya kendiliğinden oturur: göz halkası her yüzde gözün, diz halkası her bacakta dizin çevresindedir. Köşenin yeri = tutamak + n (yüzey dikmesi boyunca, m) + d (serbest kayma, m); ikisi de bölgenin ölçüsüyle büyür.

  Sablon()            ışın atıp köşe seçer: isin, disari, yakin -> tutamak sıra numarası
  Izgara(R, C)        satır x sütun köşe ağı; halka(satırlar, sütunlar) -> üçgenler (sağ yarının köşegenleri solun aynasıdır, aynı köşeye inen kenarlar kendiliğinden düşer)
  Oturt(sablon, Beden) -> köşelerin yeri, dikmesi, 13 kemik ağırlığı
Eksen: +x kişinin solu, +y yukarı, +z ön."""
import numpy as np
import trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
from trimesh.triangles import points_to_barycentric
from . import insan as I
from .mesh import unit

GOVDE, BAS, AYAK, EL = 0, 1, 2, 3
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Sablon:
    def __init__(s):
        s.B = B = I.Beden(boy=1.75, sex=.6, age=.5, muscle=.5, weight=.5, height=.5, bas=1., parmak=.45); k = I.K(); s.X = B.world(B.V, B.W); s.T = np.concatenate([k.F[:, [0, 1, 2]], k.F[:, [0, 2, 3]]]); s.N = I.normals(s.X, s.T)
        w = B.W; bas = lambda *o: sum(w[:, i] for i, n in enumerate(k.bone) if n.startswith(o)); t = lambda m: m[s.T].mean(1); s.parmak, s.el = t(bas('finger1')), t(bas('finger', 'metacarpal', 'wrist')); s.kol = t(bas('upperarm', 'lowerarm', 'wrist', 'metacarpal', 'finger')); s.bacak = t(bas('upperleg', 'lowerleg', 'foot', 'toe'))
        c = s.X[s.T].mean(1); s.L = c[:, 0] > 0; s.gor = None; s.ag = {}; s.bellek = {}; s.sifirla()
    def sifirla(s):
        """Yeni kişi: seçilmiş köşeler silinir, atılmış ışınlar bellekte kalır."""
        s.w = {}; s.at, s.bar, s.n, s.d, s.bolge = [], [], [], [], []
    def _ag(s, ad):
        """Işının gördüğü üçgenler: bütün gövde, kolsuz gövde, tek kol, tek bacak, başparmaksız el, başparmak."""
        if ad == 'bas' and ad not in s.ag:  # başın dıştan görünen yüzü, kulaksız: ağzın ve göz yuvasının içi ışına takılmasın
            g = np.random.default_rng(1); c = np.array([0, 1.62, .03]); d = unit(g.normal(size=(60000, 3))); R = s._ag('hep')[1]; o = c + d * .5; _, _, t = R.intersects_location(o, unit(c + g.uniform(-.07, .07, (60000, 3)) - o), multiple_hits=False); m = np.zeros(len(s.T), bool); m[t] = True; q = s.X[s.T].mean(1); m &= ~((np.abs(q[:, 0]) > .0735) & (q[:, 2] > .030) & (q[:, 2] < .066) & (q[:, 1] > 1.588) & (q[:, 1] < 1.650)) & (q[:, 1] > 1.40); i = np.where(m)[0]; s.ag[ad] = (i, RayMeshIntersector(trimesh.Trimesh(s.X, s.T[i], process=False)))
        if ad not in s.ag:
            m = {'hep': np.ones(len(s.T), bool), 'govde': s.kol < .5, 'kolL': (s.kol > .3) & s.L, 'kolR': (s.kol > .3) & ~s.L, 'bacakL': s.L & (s.kol < .3), 'bacakR': ~s.L & (s.kol < .3), 'elL': (s.el > .3) & (s.parmak < .4) & s.L, 'elR': (s.el > .3) & (s.parmak < .4) & ~s.L, 'bpL': (s.parmak > .5) & s.L, 'bpR': (s.parmak > .5) & ~s.L}[ad]; i = np.where(m)[0]; s.ag[ad] = (i, RayMeshIntersector(trimesh.Trimesh(s.X, s.T[i], process=False)))
        return s.ag[ad]
    def isin(s, o, d, ad='hep', son=False, bos=True):
        """o noktasından d yönüne: ilk (ya da son) değdiği yer -> (üçgen, ağırlıklar, nokta)."""
        key = (tuple(np.round(o, 6)), tuple(np.round(d, 6)), ad, son)
        if key in s.bellek: return s.bellek[key]
        i, R = s._ag(ad); o, d = np.array(o, float)[None], unit(np.array(d, float))[None]; P, _, t = R.intersects_location(o, d, multiple_hits=True)
        if not len(P) and ad != 'hep' and bos: return s.isin(o[0], d[0], 'hep', False)
        if not len(P): raise ValueError(f'ışın boşa gitti: {o[0]} {d[0]} {ad}')
        u = (P - o) @ d[0]; k = np.argmax(u) if son else np.argmin(u); s.bellek[key] = h = s._bag(i[t[k]], P[k]); return h
    def _bag(s, t, p): return t, points_to_barycentric(s.X[s.T[t]][None], p[None])[0], p
    def yakin(s, p, ad='hep'):
        """Yüzeyin p'ye en yakın yeri."""
        i, _ = s._ag(ad); p = np.array(p, float); A, B, C = s.X[s.T[i]].transpose(1, 0, 2); q = trimesh.triangles.closest_point(np.stack([A, B, C], 1), np.tile(p, (len(i), 1))); k = np.argmin(((q - p) ** 2).sum(1)); return s._bag(i[k], q[k])
    def ekle(s, h, n=0., d=(0, 0, 0), bolge=GOVDE):
        t, w, _ = h; s.at.append(t); s.bar.append(w); s.n.append(n); s.d.append(d); s.bolge.append(bolge); return len(s.at) - 1
    def yer(s, k): return (s.X[s.T[s.at[k]]] * s.bar[k][:, None]).sum(0) + np.array(s.d[k])
    def kopya(s, k, n=0., d=(0, 0, 0)): s.at.append(s.at[k]); s.bar.append(s.bar[k]); s.n.append(s.n[k] + n); s.d.append(tuple(np.array(s.d[k]) + d)); s.bolge.append(s.bolge[k]); k in s.w and s.w.__setitem__(len(s.at) - 1, s.w[k]); return len(s.at) - 1  # elle verilen ağırlık da kopyalanır: astar kumaştan ayrılmaz


class Izgara:
    """id: (R, C) köşe numaraları, uv: (R, C, 2). kapali: son sütun ilkinin üstüne kapanır (uv'si ayrıdır, bu yüzden sütun zaten iki kez yazılmıştır). ayna: bu sütundan sonra köşegen ters döner."""
    def __init__(s, id, uv, ayna=None): s.id, s.uv = np.array(id), np.array(uv, float); s.ayna = s.id.shape[1] // 2 if ayna is None else ayna
    def ucgen(s, R=None, C=None, at=None):
        """R, C: kademenin halkaları. -> (köşe numarası (n,3), uv (n,3,2)). at(r, r2, c, c2): bu göz çizilmesin mi (köşelerin asıl satırı ve sütunu)."""
        R = list(range(s.id.shape[0])) if R is None else R; C = list(range(s.id.shape[1])) if C is None else C; t, u = [], []
        for a, b in zip(R, R[1:]):
            for c, d in zip(C, C[1:]):
                if at and at(a, b, c, d): continue
                q = [(a, c), (a, d), (b, d), (b, c)]
                for tri in (((0, 1, 2), (0, 2, 3)) if c >= s.ayna else ((0, 1, 3), (1, 2, 3))):
                    v = [s.id[q[i]] for i in tri]
                    if len(set(v)) == 3: t.append(v); u.append([s.uv[q[i]] for i in tri])
        return np.array(t, int).reshape(-1, 3), np.array(u, float).reshape(-1, 3, 2)


class Oturt:
    """Şablonda seçilen köşelerin bu bedendeki yeri: V (tabanı y=0), N (yüzey dikmesi), W (13 kemik)."""
    def __init__(s, S, B):
        s.B = B; X = B.world(B.V, B.W); s.y0 = X[S.T, 1].min(); X = X - [0, s.y0, 0]; s.X = X; T = S.T[np.array(S.at)]; w = np.array(S.bar)[..., None]; s.Nh = I.normals(X, S.T); P, N = (X[T] * w).sum(1), unit((s.Nh[T] * w).sum(1)); W = B.kemik(B.W, X + [0, s.y0, 0]); s.W = (W[T] * w).sum(1)
        for k, q in S.w.items(): s.W[k] = q if not callable(q) else q(s.W[k])
        A = S.B; boy = lambda b, a, c: np.linalg.norm(b.joint(a) - b.joint(c)); tepe = lambda b, Y: Y[S.T, 1].max() - b.joint('neck03')[1]; s.olcu = np.array([B.k * 1. if False else (X[S.T, 1].max() / 1.75), tepe(B, X + [0, s.y0, 0]) / tepe(A, S.X), boy(B, 'foot.L', 'toe2-1.L') / boy(A, 'foot.L', 'toe2-1.L'), boy(B, 'wrist.L', 'finger3-1.L') / boy(A, 'wrist.L', 'finger3-1.L')])
        k = s.olcu[np.array(S.bolge)][:, None]; s.V = P + N * np.array(S.n)[:, None] * k + np.array(S.d) * k; s.N, s.piv = N, B.pivots() - [0, s.y0, 0]
    def sirala(s): return s.V, s.N, s.W


def dikme(V, T, n):
    """Yakın kademenin alan ağırlıklı köşe dikmeleri (n köşe); üçgeni olmayan köşe sıfır kalır."""
    g = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); N = np.zeros((n, 3)); [np.add.at(N, T[:, c], g) for c in range(3)]; return N
