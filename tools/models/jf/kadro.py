"""Kadro takımı: düz yüzlü karbon ve hidroform borular, teker çevresinden dolaşan yassı kollar, alt boru zırhı, salıncak plakaları."""
import numpy as np
import shapely
from . import sdf as S, mesh as M, frame as F
from .frame import X


class Facet(S.Tube):
    """Düz yüzlü boru: kesiti, yol boyunca kayan yarım düzlemlerin kesişimidir; yüzler düz, köşeler keskin kalır.

    faces: [(açı, uzaklık)]. Açı derecedir: 0 sol yan (+x), 90 yolun Y ekseni (önden arkaya inen borularda alt yüz); uzaklık eksenden, sayı ya da [(t, değer)].
    sym: ±90 dışındaki yüzler sağa da yansır (kolların iç ve dış yüzü ayrıysa False). k: köşenin yumuşaklığı (m), kabaca yarıçapının iki katı.
    """

    def __init__(self, points, faces, n=72, k=0.007, sym=True, flat=True):
        fs = []
        for a, c in faces:
            fs.append((a, c))
            if sym and abs(abs(a) - 90) > 1: fs.append((180 - a, c))
        big = max(np.max(S.spread(c, n)) for _, c in fs); super().__init__(points, big * 2.3, big * 2.3, 2, n=n, flat=flat)
        C, Xa, Ya, T = self.C, self.X, self.Y, self.T; self.fa = np.radians([a for a, _ in fs]); self.fc = np.stack([S.spread(c, n) for _, c in fs]); ca, sa, fc = np.cos(self.fa)[:, None], np.sin(self.fa)[:, None], self.fc
        self.W, self.H = fc[np.abs(self.fa) < 0.01][0], np.maximum(*(fc[np.abs(self.fa - s * np.pi / 2) < 0.01][0] if (np.abs(self.fa - s * np.pi / 2) < 0.01).any() else fc.max(0) for s in (1, -1)))
        A, D = C[:-1], np.diff(C, axis=0); L2 = (D * D).sum(1)
        def fn(p):
            out = np.empty(len(p))
            for s in range(0, len(p), 150000):
                q = p[s:s + 150000]; j = ((q[:, None, :] - C[None, ::4, :]) ** 2).sum(2).argmin(1) * 4; best = np.full(len(q), 1e9); bi = np.zeros(len(q), int); bt = np.zeros(len(q))
                for o in range(-4, 4):
                    i = np.clip(j + o, 0, n - 2); r = q - A[i]; t = np.clip((r * D[i]).sum(1) / L2[i], 0, 1); e2 = ((r - t[:, None] * D[i]) ** 2).sum(1); m = e2 < best; best[m] = e2[m]; bi[m] = i[m]; bt[m] = t[m]
                w = bt[:, None]; r = q - A[bi] - w * D[bi]; x = Xa[bi] * (1 - w) + Xa[bi + 1] * w; y = Ya[bi] * (1 - w) + Ya[bi + 1] * w; e = (r * x).sum(1) * ca + (r * y).sum(1) * sa - (fc[:, bi] * (1 - bt) + fc[:, bi + 1] * bt)
                z = np.partition(e, -2, axis=0); a, b = z[-1], z[-2]; h = np.maximum(k - (a - b), 0) / k; d = a + h * h * h * k / 6
                if flat: d = np.maximum(d, np.maximum(-((q - C[0]) @ T[0]), (q - C[-1]) @ T[-1]))
                else: ax = (r * (T[bi] * (1 - w) + T[bi + 1] * w)).sum(1); d = np.where(np.abs(ax) > 1e-5, np.hypot(np.maximum(d, 0), ax) + np.minimum(d, 0) * (np.abs(ax) < 1e-3), d)
                out[s:s + 150000] = d
            return out
        self.fn = fn

    def surf(self, t, ang, off=0.0):
        """Yüzey noktası: ang 0 = sol yan (+x), 90° = +Y yönü (köşe yumuşaklığı sayılmaz)."""
        c, _, x, y, _, _ = self.at(t); i = min(int(t * (self.n - 1)), self.n - 1); cs = np.cos(ang - self.fa); g = np.min(np.where(cs > 1e-3, self.fc[:, i] / np.maximum(cs, 1e-3), 1e9)); return c + (x * np.cos(ang) + y * np.sin(ang)) * (g + off)


def bevel(a, side, face, depth, n=96):
    """Yan yüz (açı 0) ile alt/üst yüzün (±90) köşesini depth kadar kıran pah yüzü: Facet'e (açı, uzaklık) olarak verilir."""
    c, s = np.cos(np.radians(a)), abs(np.sin(np.radians(a))); return a, list(S.spread(side, n) * c + S.spread(face, n) * s - S.spread(depth, n))


def poly(*pts, r=0.0):
    """[(y, z)] noktalarından çokgen; r: köşe yuvarlaması."""
    P = shapely.Polygon([q[-2:] for q in pts]); return F.soften(P, r) if r else P


def guard(shape, half, body, gap=0.0003, r=0.0035):
    """Alt borunun altına geçen zırh: gövdenin çevresini saran köşeli kabuk. shape: yandan görünüşü (yz çokgeni), body: sardığı gövde."""
    return S.cut(S.slab(shape, -half, half, r), body.grow(gap), k=0.0006)


def side_plate(shape, x0, x1, holes=(), pocket=None, r=0.0014):
    """Yan plaka (sol). holes: boydan boya açılan çokgenler, pocket: (çokgen, derinlik) dış yüzden alınan cep."""
    p = S.slab(shape, x0, x1, r)
    if pocket: p = S.cut(p, S.slab(pocket[0], x1 - pocket[1], x1 + 0.02, 0.0012), k=0.0008)
    return S.cut(p, *[S.slab(h, x0 - 0.02, x1 + 0.02) for h in holes], k=0.0008) if holes else p


def cap(p, c, x, r=0.0125, mat='ano', t=0.0026, bolt='steel', sides=(1, -1)):
    """Büyük mafsal cıvatası: pahlı geniş baş, ortasında alyan yuvası. x: oturduğu yüzün konumu."""
    for e in sides:
        q = X(c, e * abs(x)); p.add(M.lathe([(r + 0.0008, -0.0012), (r, 0.0002), (r, t * 0.6), (r - 0.0012, t), (r * 0.56, t), (r * 0.50, t * 0.35), (0, t * 0.35)], q, (e, 0, 0), 36), mat, 4 if r < 0.009 else 0)
        p.add(M.bolt(q + np.array([e * t * 0.3, 0, 0]), (e, 0, 0), r * 0.47, h=t * 0.55, kind='dome', seg=16), bolt, 2)
    return p


def tube_port(p, tube, t, ang, mat='rubber'):
    """Kadroya giren hortumun lastik ağzı. -> (nokta, dış yön, borunun yönü)"""
    return F.port(p, tube, t, ang, mat)
