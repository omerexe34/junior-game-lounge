"""Downhill gözlüğü: cerceve (çerçeve + sünger + kayış kulakları) ve cam (aynalı, bombeli). Cam silindirik (R 110 mm) ve hafif dikey bombeli.
(u, y) düzlemi: u = camın yayı boyunca enine uzunluk; w = camdan yüze doğru derinlik. Kayışlar kask modüllerindedir (kulak: kask.EAR)."""
import numpy as np
import shapely
from jf import fast, mesh as M, sdf as S
from jf.soft import SPart

R, ZC, YC, RV = .110, .0625, 1.634, .24
UU = .118  # resim karesi (0..1): enine ±UU, boyuna YC ± .050
DIS = [(0, 1.6775), (.030, 1.6795), (.062, 1.6765), (.083, 1.6640), (.0915, 1.640), (.0900, 1.617), (.0780, 1.598), (.0580, 1.5895), (.0400, 1.5890), (.0275, 1.5965), (.0185, 1.6095), (.0090, 1.6170), (0, 1.6185)]
toU = lambda x: R * np.arcsin(np.clip(x / R, -1, 1))


def polys():
    C = S.curve([(toU(x), y, 0) for x, y in DIS], 140)[:, :2]; q = [(-u, y) for u, y in C[::-1] if u > 1e-6]; out = shapely.Polygon(list(C) + q).buffer(0); return out, out.buffer(-.0072).buffer(-.004).buffer(.004)
def cyl(p):
    """nokta -> (u, y, w)"""
    a = np.arctan2(p[:, 0], p[:, 2] - ZC); r = np.hypot(p[:, 0], p[:, 2] - ZC); return a * R, p[:, 1], R - (p[:, 1] - YC) ** 2 / (2 * RV) - r
def lift(q, w=0.0):
    a = q[:, 0] / R; r = R - (q[:, 1] - YC) ** 2 / (2 * RV) - w; return np.stack([r * np.sin(a), q[:, 1], ZC + r * np.cos(a)], 1)
def ringed(Do, Di, w0, w1, r):
    """Çerçeve halkası: iki çokgen arasında, w0..w1 derinliğinde, kenarları r yuvarlak."""
    def fn(p): u, y, w = cyl(p); a = np.maximum(Do(u, y), -Di(u, y)) + r; b = np.abs(w - (w0 + w1) / 2) - (w1 - w0) / 2 + r; return np.minimum(np.maximum(a, b), 0) + np.hypot(np.maximum(a, 0), np.maximum(b, 0)) - r
    return S.S(fn, [-.112, 1.575, .085], [.112, 1.695, .182])
def uv(v): u, y, _ = cyl(v); return np.stack([.5 + u / UU / 2, .5 + (y - YC) / .1], 1)


def cerceve(H):
    A, B = polys(); Do, Di = fast.flat(A, .001, .03), fast.flat(B, .001, .03); p = SPart('cerceve', H.rig); p.opt = {'scale': [2.0, 1.7, 1.2, 1.0], 'floor': .15, 'alone': True}
    f = ringed(Do, Di, -.0026, .0135, .0022); C = []
    for x in (.014, .036, .057): c = lift(np.array([[toU(x), 1.6785 - .9 * max(x - .03, 0) ** 2 * 20]]), .0062)[0]; a = np.arcsin(x / R); C.append(S.box(c, (.0082, .0050, .0021), np.array([[np.cos(a), 0, -np.sin(a)], [0, 1, 0], [np.sin(a), 0, np.cos(a)]]), .0012).mirror())
    c = lift(np.array([[toU(.060), 1.5875]]), .0062)[0]; C.append(S.box(c, (.0090, .0050, .0020), np.array([[.84, 0, -.54], [0, 1, 0], [.54, 0, .84]]), .0012).mirror())
    f = S.cut(f, *C, k=.0010); a = np.radians(59); kol = S.box((.0945, 1.637, .1165), (.0040, .0215, .0085), np.array([[np.sin(a) * .9, 0, .5], [0, 1, 0], [-.5, 0, np.sin(a) * .9]]) / 1.0, .0026).mirror(); f = S.union(f, kol, k=.006)
    m = M.solid(f, .0013, half=True); p.add(m, 'frame', w='head', uv=uv(m[0]))
    s = ringed(fast.flat(A.buffer(-.0022), .001, .03), fast.flat(B.buffer(-.0050).buffer(.0010), .001, .03), .0130, .0270, .0030); p.add(fast.thin(M.solid(s, .0021, half=True), .0008), 'foam', w='head')
    for x, y in ((.0640, 1.6640), (.0660, 1.6040)): c = lift(np.array([[toU(x), y]]), -.0006)[0]; p.both(M.bolt(c, M.unit(np.array([x, 0, c[2] - ZC])), .0019, h=.0020, kind='dome', seg=12), 'metal', 2, w='head')
    return p
def cam(H):
    B = polys()[1].buffer(.0012); p = SPart('cam', H.rig); p.opt = {'scale': .6, 'floor': .55, 'alone': True}; a, b, _, Q = fast.sheet(B, lambda q: lift(q, .0004), .001, .0052); m = a if (a[1][:, 2].mean() > 0) else b; p.add(m, 'lens', w='head', uv=uv(m[0])); return p


PARTS = {'cerceve': cerceve, 'cam': cam}
WITH = {'gear.kask': ['zirve', 'zirve.kayis']}
VIEWS = {'on': ((.50, .06, .80), (0, 1.640, .08), 20, 'head'), 'cephe': ((0, .02, .95), (0, 1.636, .08), 20, 'head'), 'yan': ((.95, .10, .30), (0, 1.640, .08), 22, 'head')}
SKIN = True
LOOK = {'frame': ('#1b1c1f', .45, 0, .2), 'foam': ('#2a2b2e', .95, 0, 0), 'lens': ('#2f6fc0', .08, .9, 1), 'shell': ('#1f6f8f', .25, 0, .8), 'shellB': ('#d9532c', .28, 0, .8), 'liner': ('#33363c', .95, 0, 0), 'rubber': ('#0c0c0e', .7, 0, 0), 'mesh': ('#24262a', .6, 0, 0), 'plastic': ('#141518', .55, 0, 0), 'pad': ('#1c1e22', .9, 0, 0), 'strap': ('#d8d4c8', .8, 0, 0)}
