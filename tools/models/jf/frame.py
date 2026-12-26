"""Kadrolar için ortak parçalar: kafa borusu, orta göbek, mafsal yatakları, sele kelepçesi, kablo girişi, dropout."""
import json, os
import numpy as np
import shapely
from . import sdf as S, mesh as M

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
_spec = None


def load(id):
    global _spec
    if _spec is None: _spec = json.load(open(os.path.join(ROOT, '.preview/models/spec.json')))
    return O(_spec[id])


class O:
    """Bisiklet ölçüleri. b(y, z, x): orta göbeğe göre nokta; h(d, f, x): kafa borusu alt ucundan eksen boyunca d, öne f."""

    def __init__(self, d):
        self.d = d; self.bb = np.array([0, *d['bb']]); self.up = np.array([0, *d['up']]); self.fwd = np.array([0, *d['fwd']]); self.head = d['head']
        self.h0, self.h1 = np.array([0, *d['head0']]), np.array([0, *d['head1']]); self.axR = np.array([0, *d['axleR']]); self.axF = np.array([0, *d['axleF']]); self.hub = d['hub']; self.Rr = d['Rr']
        for k in ('P1', 'P2', 'P3', 'P4', 'P5', 'P6'):
            if k in d: setattr(self, k, np.array([0, *d[k]]))

    def b(self, y, z, x=0.0): return self.bb + np.array([x, y, z])
    def h(self, d, f=0.0, x=0.0): return self.h0 + self.up * d + self.fwd * f + np.array([x, 0, 0])
    def st(self, t):
        a, b = np.array(self.d['st'][-2]), np.array(self.d['st'][-1]); q = a + (b - a) * t; return np.array([0, *q])
    def __getattr__(self, k): return self.d[k]


def X(p, x): return np.array([x, p[1], p[2]])
def hull2(circles, n=28):
    """[(nokta3, yarıçap)] dairelerinin dışbükey zarfı (yz çokgeni)."""
    return shapely.unary_union([shapely.Point(p[1], p[2]).buffer(r, quad_segs=n) for p, r in circles]).convex_hull
def chain2(circles, n=28):
    """Ardışık dairelerin zarflarının birleşimi: içbükey bağlantı kolları."""
    return shapely.unary_union([hull2([a, b], n) for a, b in zip(circles, circles[1:])])
def disc2(p, r, n=28): return shapely.Point(p[1], p[2]).buffer(r, quad_segs=n)
def soften(poly, r): """İç köşeleri r yarıçapıyla yuvarlar."""; return poly.buffer(r, quad_segs=12).buffer(-2 * r, quad_segs=12).buffer(r, quad_segs=12)


def head_tube(o, r0=0.0285, r1=0.0245, waist=0.0015):
    """Konik kafa borusu; uçlarda yatak yuvası dudakları."""
    L = o.head; T = S.Tube([o.h(0), o.h(L * 0.5), o.h(L)], [(0, 2 * r0), (0.16, 2 * r0 - 0.001), (0.5, r0 + r1 - 2 * waist), (0.86, 2 * r1 - 0.001), (1, 2 * r1)], n=40)
    lips = S.union(S.cyl(o.h(-0.0005), o.h(0.011), r0 + 0.0016, round_=0.0012), S.cyl(o.h(L - 0.010), o.h(L + 0.0005), r1 + 0.0014, round_=0.0012)); return T, S.union(T, lips, k=0.004)


def headset(p, o, r0=0.0285, r1=0.0245, mat='ano'):
    """Kafa borusunun altında ve üstünde görünen ince yatak kapakları (taç ile kadro arasını kapatır)."""
    L = o.head; p.add(M.lathe([(0.0215, -0.0075), (r0 - 0.003, -0.0075), (r0 - 0.0006, -0.0045), (r0, -0.0006), (0.02, -0.0006)], o.h(0), o.up, 56), mat)
    p.add(M.lathe([(0.0165, L + 0.0006), (r1, L + 0.0006), (r1 - 0.0008, L + 0.004), (r1 - 0.0055, L + 0.0078), (0.0165, L + 0.0078)], o.h(0), o.up, 56), mat); return p


def bb_cups(p, o, half, mat='ano', r=0.0222):
    """Dış yataklı orta göbek kapları: anahtar dişli."""
    for e in (1, -1):
        a = np.arange(16 * 4) / 64 * 2 * np.pi; rr = np.where((np.arange(64) % 4) < 2, r, r - 0.0011); poly = np.stack([np.cos(a), np.sin(a)], 1) * rr[:, None]; w = 0.0088
        m = M.plate(poly, 0, w, bevel=0.0007, R=np.eye(3) if e > 0 else np.diag([-1, 1, 1]), o=X(o.bb, e * half), crease=50); p.add(m, mat); p.add(M.ring(X(o.bb, e * (half + w)), X(o.bb, e * (half + w + 0.0016)), r * 0.78, 0.0125, 40), 'dark')
    return p


def pivot_cap(p, c, x, r=0.0105, mat='anoC', t=0.0022, both=True, bolt='steel'):
    """Mafsal kapağı ve alyan başı. x: dış yüzeyin konumu."""
    for e in ((1, -1) if both else (np.sign(x),)):
        q = X(c, e * abs(x)); p.add(M.lathe([(r * 1.02, -0.001), (r, t * 0.55), (r * 0.9, t), (r * 0.62, t), (r * 0.58, t * 0.55), (0, t * 0.55)], q, (e, 0, 0), 32), mat); p.add(M.bolt(q + np.array([e * t * 0.5, 0, 0]), (e, 0, 0), r * 0.5, h=t * 0.55, kind='dome', seg=16), bolt, 2)
    return p


def bearing(p, c, x0, x1, ro, mat='steel'):
    """Yatak yüzü: iki yanda görünen ince çelik halka."""
    for e in (1, -1): p.add(M.ring(X(c, e * x0), X(c, e * x1), ro, ro * 0.55, 32, 0.0004), mat, 1)
    return p


def seat_clamp(p, a, b, r, mat='anoC', bolt_dir=-1):
    """Sele borusu kelepçesi. a->b eksen (alt, üst)."""
    w = M.unit(b - a); p.add(M.ring(a, b, r + 0.0042, r - 0.0005, 48, 0.0009), mat); c = (a + b) / 2; back = M.unit(np.cross([1, 0, 0], w)) * bolt_dir; back = back if back[2] * bolt_dir > 0 else -back
    q = c + np.array([0, 0, -1.0]) * (r + 0.006); f = S.box(q, (0.010, 0.0058, 0.0062), np.array([[1, 0, 0], w, np.cross([1, 0, 0], w)]), 0.0022); p.add(M.solid(S.cut(f, S.box(q, (0.0008, 0.02, 0.012), np.array([[1, 0, 0], w, np.cross([1, 0, 0], w)]))), 0.0008), mat, 1); p.add(M.bolt(q + np.array([0.0098, 0, 0]), (1, 0, 0), 0.0036, h=0.0022, kind='cap', seg=14), 'steel', 2); return p


def port(p, tube, t, ang, mat='rubber', L=0.013, r=0.0052):
    """Boru yüzeyinde kablo girişi: oval lastik conta. -> hortumun çıktığı nokta ve yön."""
    c = tube.surf(t, ang); _, T, _, _, _, _ = tube.at(t); n = M.unit(S.grad(tube, c[None])[0]); w = M.unit(np.cross(n, T)); R = np.stack([n, T, w], 1); th = np.arange(28) / 28 * 2 * np.pi
    out = np.stack([np.cos(th) * L, np.sin(th) * r * 1.35], 1); p.add(M.plate(out, -0.002, 0.0016, bevel=0.0009, R=R, o=c), mat, 1); p.add(M.plate(out * [0.55, 0.6], 0.0014, 0.0019, bevel=0.0002, R=R, o=c + T * -0.002), 'dark', 2); return c, n, T


def strip(tube, t0, t1, a0, a1, off=0.0022):
    """Borunun t0..t1 arasında, a0..a1 (derece; 90 = +Y yönü) kesitinde off kalınlığında koruma şeridi."""
    A0, A1 = np.radians(a0), np.radians(a1); mid, half = (A0 + A1) / 2, (A1 - A0) / 2; C = tube.C; n = tube.n
    def fn(p):
        d = np.abs(tube.fn(p) - off * 0.45) - off * 0.55; q = np.empty(len(p)); g = np.empty(len(p))
        for s in range(0, len(p), 100000):
            r = p[s:s + 100000]; j = ((r[:, None] - C[None]) ** 2).sum(2).argmin(1); v = r - C[j]; ang = np.arctan2((v * tube.Y[j]).sum(1), (v * tube.X[j]).sum(1)); da = np.abs((ang - mid + np.pi) % (2 * np.pi) - np.pi); q[s:s + 100000] = (da - half) * np.maximum(np.linalg.norm(v, axis=1), 1e-4)
            u = (j + ((v * tube.T[j]).sum(1) / np.maximum(np.linalg.norm(np.gradient(C, axis=0)[j], axis=1), 1e-9))) / (n - 1); L = np.linalg.norm(np.diff(C, axis=0), axis=1).sum(); g[s:s + 100000] = np.maximum(t0 - u, u - t1) * L
        r_ = off * 0.6; a, b = np.maximum(q, g) + r_, d + r_; return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - r_
    return S.S(fn, tube.lo - off, tube.hi + off)


def warp_x(f, off, lo=None, hi=None, pad=0.03):
    """Katıyı x yönünde kaydırır: x -> x + off(y, z). Açılan salıncak kolları için."""
    def fn(p): q = p.copy(); q[:, 0] -= off(p[:, 1], p[:, 2]); return f.fn(q)
    return S.S(fn, f.lo - [pad, 0, 0], f.hi + [pad, 0, 0])


def lerp_z(pts):
    """[(z, değer)...] -> yumuşak fonksiyon."""
    from scipy.interpolate import PchipInterpolator
    P = np.array(sorted(pts)); f = PchipInterpolator(P[:, 0], P[:, 1]); return lambda z: f(np.clip(z, P[0, 0], P[-1, 0]))


def rotor_x(hub): return hub - 0.0165  # disk düzlemi göbek ucundan 16.5 mm içeride
POST_X = 0.0105  # fren kulakları ve kaliper cıvataları disk düzleminden bu kadar dışarıda (+x): disk kulağı kesmesin
def caliper_room(o, a, x=0.0188, k=0.004):
    """Arka kaliperin (en büyüğü 220 diskte) kapladığı yer: kadro kolunun iç yüzünden çıkarılacak yuva. x: disk düzleminden dışarı derinlik."""
    u = np.array([0, np.sin(a), np.cos(a)]); t = np.array([0, -np.cos(a), np.sin(a)])
    return S.box(o.axR + np.array([rotor_x(o.hub) + x - .015, 0, 0]) + u * .110, (.015, .0315, .0355), np.stack([[1, 0, 0], u, t]), k)


def post_mount(o, a, anchors, hub=None, rotor=0.203, r=0.0078):
    """Arka fren ayağı: disk düzleminde a açısında (dingilden, +z'den +y'ye) iki kulak ve dropout'a bağlayan kollar.
    anchors: her kulak için gövde içindeki bağlanma noktası (x dahil). -> SDF"""
    x = rotor_x(hub or o.hub); u, t = np.array([0, np.sin(a), np.cos(a)]), np.array([0, np.cos(a), -np.sin(a)]); R = rotor / 2 - 0.0075 - 0.0125; out = []
    for e, q in zip((1, -1), anchors): c = o.axR + np.array([x + POST_X, 0, 0]) + u * R + t * 0.037 * e; out += [S.cyl(c - u * 0.018, c, r, round_=0.0008), S.cyl(c - u * 0.014, np.asarray(q, float), r * 0.92, r * 1.15, round_=0.002)]
    return S.union(*out, k=0.005)


def side_views(o, y=0.27):
    """Kadro önizlemesi için dört hazır bakış."""
    c = o.bb + np.array([0, y, .02]); return {'yan': ((2.1, c[1] + .12, c[2] + .15), c, 24), 'on': ((1.05, c[1] + .42, c[2] + 1.15), c + [0, .02, .05], 27), 'arka': ((.85, c[1] + .28, c[2] - .95), c + [0, -.08, -.12], 27), 'sag': ((-1.25, c[1] + .15, c[2] - .35), c + [0, -.12, -.1], 27)}
def vec(p): return [round(float(v), 5) for v in p]
