"""Downhill gözlükleri: armeha (geniş silindir cam, ince çerçeve) ve yariskan (iki parçalı, kesik çizgili kalın çerçeve). Çerçeve vizör açıklığına parmak payıyla oturur, sünger yüze değer, dışa taşan kollar (kol) kayışı kabuğun kenarından aşırır.
Çerçeve kuşaklardan kurulur: önden çizilen dış kenar boyunca istasyonlar, camdan yüze sıralar. Cam silindirdir (R 100 mm); kayışlar kask modüllerindedir (kolun ucu: KULAK)."""
import numpy as np
import shapely
from gear import kabuk as K, yuz
from jf import fast, mesh as M, sdf as S
from jf.soft import SPart

R, ZC, YC = .100, .0735, 1.640
UU, UY = .118, .050  # resim karesi (0..1): enine ±UU (cam yayı boyunca), boyuna YC ± UY
KULAK = np.array([.1115, 1.6435, .1050]); KH = .0232  # kayışın kola girdiği yer ve yarı eni (46 mm)
toU = lambda x: R * np.arcsin(np.clip(np.asarray(x, float) / R, -1, 1))
MODEL = {
    'armeha': dict(dis=[(0, 1.6830), (.025, 1.6842), (.052, 1.6840), (.071, 1.6805), (.0835, 1.6700), (.0880, 1.6520), (.0875, 1.6320), (.0835, 1.6130), (.0740, 1.6010), (.0580, 1.5955), (.0420, 1.5950), (.0300, 1.6000), (.0205, 1.6095), (.0120, 1.6190), (0, 1.6225)], RV=9., en=.0042, on=.0016, derin=.0110),
    'yariskan': dict(dis=[(0, 1.6845), (.022, 1.6855), (.046, 1.6838), (.066, 1.6815), (.0815, 1.6715), (.0875, 1.6540), (.0868, 1.6330), (.0815, 1.6120), (.0720, 1.5985), (.0560, 1.5930), (.0410, 1.5938), (.0295, 1.6000), (.0205, 1.6095), (.0120, 1.6185), (0, 1.6215)], RV=.34, en=.0078, on=.0026, derin=.0125)}
# süngerin yüze değdiği çizgi: önden görünen açı (90 üst, 0 yan, -90 burun) -> başın çevresinde açı, yükseklik
TEMAS = [(90, 0, 1.6805), (70, 10, 1.6815), (50, 24, 1.6810), (35, 38, 1.6765), (18, 50, 1.6650), (0, 56, 1.6450), (-15, 55, 1.6240), (-28, 48, 1.6085), (-40, 38, 1.6010), (-52, 27, 1.6015), (-62, 19, 1.6065), (-72, 13, 1.6130), (-82, 7, 1.6230), (-90, 0, 1.6275)]


def yuzey(o, x, y, w=0.0): a = toU(x) / R; r = R - (y - YC) ** 2 / (2 * o['RV']) - w; return np.stack([r * np.sin(a), y, ZC + r * np.cos(a)], -1)
def uv(v): u = np.arctan2(v[:, 0], v[:, 2] - ZC) * R; return np.stack([.5 + u / UU / 2, np.clip(.5 + (v[:, 1] - YC) / UY / 2, 0, 1)], 1)
def kenar(o, n):
    """Dış kenar (x, y) ve içe bakan yönü: yarım, üst ortadan burna. Dönemeçte sıklaşır."""
    C = K.egri(o['dis'], 400); d = np.diff(C, axis=0); t = np.abs(np.angle(np.exp(1j * np.diff(np.arctan2(d[:, 1], d[:, 0]))))); u = np.r_[0, np.cumsum(np.linalg.norm(d, axis=1) / .010 + np.r_[0, t] / .42)]; q = np.linspace(0, u[-1], n); P = np.stack([np.interp(q, u, C[:, i]) for i in (0, 1)], 1); e = np.gradient(P, axis=0); m = np.stack([e[:, 1], -e[:, 0]], 1); m[[0, -1]] = [[0, -1], [0, 1]]; return P, M.unit(m)
def kusak(G, eye):
    """(istasyon, sıra, 3): yarım kuşak; orta çizgide yön aynalanır."""
    v, n, t = K.loft(G, eye); n[np.abs(v[:, 0]) < 1e-7, 0] = 0; return v, M.unit(n), t
def cerceve(H, ad):
    o = MODEL[ad]; Kf = yuz.Kafa(yuz.biciml(H)); p = SPart(ad, H.rig); p.opt = {'ilk': 1, 'scale': [(.2, 1), (.2, 1), .3, .3], 'floor': .15, 'alone': True, 'own': True}; dis = np.array([0, 1.64, 1.2])
    for keep, n in ((1, 27), (7, 17), (5, 9)):
        P, m = kenar(o, n); th = np.degrees(np.arctan2(P[:, 1] - 1.642, P[:, 0])); th[0], th[-1] = 90, -90; T = K.tabla(TEMAS, th); a = np.radians(T[:, 0]); D = Kf.P(a, T[:, 1], .0008); D[[0, -1], 0] = 0; at = lambda d, w: yuzey(o, *(P + m * d).T, w); en = o['en'] * np.interp(th, [-90, -75, -55, 0, 60, 90], [.75, .75, 1, 1.15, 1, .9]); on = o['on']
        ic, sirt, om, dk = at(en[:, None], .0014), at(en[:, None], -on * .6), at(en[:, None] * .30, -on), at(0, .0012); arka = dk * .52 + D * .48 + np.c_[0 * a, 0 * a, 0 * a]; ar = at(-.0008, o['derin']); arka = np.where((np.linalg.norm(ar - dk, axis=1) < np.linalg.norm(arka - dk, axis=1))[:, None], ar, arka); k = arka + M.unit(np.r_[[[0, 0, 0]], [[0, 0, 0]] * (n - 1)] + np.c_[np.stack([m[:, 0], m[:, 1]], 1), 0 * a]) * .0030; k[[0, -1], 0] = 0; orta = k * .45 + D * .55 + (k - np.array([0, 1.64, .09])) * .035; orta[[0, -1], 0] = 0; b = D + np.c_[m, 0 * a] * .0070; b = Kf.P(np.arctan2(b[:, 0], b[:, 2] - Kf.ZO), b[:, 1], -.003); b[[0, -1], 0] = 0
        for G, mt in ((([ic, sirt] if keep != 5 else None), 'frame'), ([sirt if keep != 5 else ic, om, dk] if keep == 1 else [sirt, dk], 'frame'), ([dk, arka], 'frameB'), ([arka, k], 'frame') if keep == 1 else (None, ''), ([k if keep == 1 else arka, orta, D] if keep != 5 else [arka, D], 'foam'), (([D, b] if keep == 1 else None), 'foam')):
            if G is not None: q = kusak(np.stack(G, 1), dis); p.both(q, mt, keep, w='head', uv=uv(q[0]))
        # burunluk: köprünün iki yanından burnun ucuna inen sırtlı siper
        k = (5, 4, 3)[(1, 7, 5).index(keep)]; t = np.linspace(0, 1, 4 if keep == 1 else 3)[:, None]; ust = np.array([(0, 1.6235), (.0105, 1.6205), (.0195, 1.6115), (.0265, 1.6045), (.0310, 1.6010)]) if o['en'] < .006 else np.array([(0, 1.6225), (.0105, 1.6200), (.0195, 1.6120), (.0270, 1.6040), (.0325, 1.5995)]); alt = np.array([(0, 1.5895), (.0080, 1.5900), (.0150, 1.5925), (.0215, 1.5965), (.0275, 1.5985)]); s = np.linspace(0, 1, k); ust, alt = (np.stack([np.interp(s, np.linspace(0, 1, 5), q[:, i]) for i in (0, 1)], 1) for q in (ust, alt)); G = ust[None] * (1 - t[..., None]) + alt[None] * t[..., None]; x, y = G[..., 0], G[..., 1]; z = np.interp(y, [1.588, 1.596, 1.603, 1.612, 1.624], [.1740, .1772, .1778, .1768, .1752]) - .55 * x - 8. * x ** 2; z = np.maximum(z, 0) * 1.0; z = np.where(t == 0, np.minimum(z, yuzey(o, x, y)[..., 2] + .0012), z); G = np.stack([x, y, z], -1); v, nn, tt = K.loft(G.transpose(1, 0, 2), dis); p.both((v, nn, tt), 'frameB', keep, w='head', uv=uv(v)); g = G[:, -1]; p.both(K.strip([np.stack([G[-1], G[-1] - [0, 0, .003]])[0], G[-1] - [0, 0, .003]], np.tile([0, -1., 0], (2, k, 1))), 'frameB', 1, w='head') if keep == 1 else None
        kol(p, o, keep)
    c = yuzey(o, np.array([.0800]), np.array([YC + .0035]), -.0030)[0]; g = M.unit(np.array([np.sin(np.radians(53)), 0, np.cos(np.radians(53))])); K.vida(p, c + g * .0022, g, .0056 if o['en'] < .006 else .0066, keep=(1,))
    if o['en'] < .006:
        for x, y in ((.0665, 1.6640), (.0665, 1.6180)): c = yuzey(o, np.array([x]), np.array([y]))[0]; p.both(M.lathe([(.0021, 0), (.0021, .0016), (.0012, .0024), (0, .0026)], c, M.unit(c - [0, y, ZC]), 8, crease=40), 'metal', 1, w='head')  # yırtma film dikmeleri
    return p
YOL = np.array([(.0745, .1395), (.0835, .1375), (.0925, .1335), (.1010, .1255), (.1075, .1150), (.1112, .1050)])  # kolun üstten görünen yolu (x, z)
def kol(p, o, keep):
    """Dışa taşan kol: çerçevenin yanından kabuğun kenarının önünden dolanıp kayışa uzanan, ortası boş çatal."""
    C = S.curve(np.c_[YOL[:, 0], 0 * YOL[:, 0], YOL[:, 1]], 80); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; L = s[-1]; T = np.gradient(C, axis=0); N = M.unit(np.cross([0, 1, 0], T)); N *= np.sign(N[:, :1]); lift = lambda q: np.stack([np.interp(q[:, 0], s, C[:, i]) for i in range(3)], 1) + np.c_[0 * q[:, 0], q[:, 1] + KULAK[1], 0 * q[:, 0]]
    h = KH + .0022; dis = [(.000, .0115), (.012, .0130), (.024, .0195), (L - .004, h), (L, h - .003)]; P = shapely.Polygon([(a, b) for a, b in dis] + [(a, -b) for a, b in dis[::-1]]); ic = [(.0165, .0050), (.0235, .0110), (L - .0085, .0165), (L - .0085, -.0165), (.0235, -.0110), (.0165, -.0050)] if o['en'] < .006 else [(.0165, .0035), (.0240, .0070), (L - .0085, .0120), (L - .0085, -.0120), (.0240, -.0070), (.0165, -.0035)]
    if keep != 5: P = P.difference(shapely.Polygon(ic).buffer(-.001).buffer(.001))
    res = {1: .0085, 7: .016, 5: .03}[keep]; a, b, r, _ = fast.sheet(P, lift, .0032, res, 1 if keep != 1 else 2)
    for m in ((a, b, r) if keep == 1 else (a, r)): m = m if m is not a or True else m; t = K.bake.simplify(np.asarray(m[0]), np.asarray(m[1]), m[2], .0003 if keep == 1 else .0008, .003); q = K.pick((m[0], m[1], t), np.ones(len(t), bool)); p.both(q, 'frameB', keep, w='head')
    if keep != 1: p.both((b[0], b[1], b[2]), 'frameB', keep, w='head') if a[1][:, 0].mean() < 0 else None
def cam(H, ad):
    o = MODEL[ad]; p = SPart(ad + '.cam', H.rig); p.opt = {'ilk': 1, 'scale': [(.2, 1), (.2, 1), .4, .4], 'floor': .55, 'alone': True}
    for keep, n, ic in ((1, 27, .015), (7, 17, .026), (5, 9, .05)):
        P, m = kenar(o, n); q = P + m * (o['en'] - .0004); q[[0, -1], 0] = 0; q[:, 0] = toU(q[:, 0]); L = K.Plan(); L.add('dis', q); y = np.linspace(q[-1, 1], q[0, 1], (5, 3, 2)[(1, 7, 5).index(keep)]); L.add('orta', np.stack([0 * y, y], 1)); L.weld(); D = shapely.Polygon(q).buffer(0); Q, T = L.mesh(D, ic, rim=0); v = yuzey(o, R * np.sin(Q[:, 0] / R), Q[:, 1], .0006); v[Q[:, 0] < 1e-9, 0] = 0; nn = M.unit(np.stack([v[:, 0], (v[:, 1] - YC) * R / o['RV'], v[:, 2] - ZC], 1)); g = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); T = T[:, ::-1] if g[:, 2].sum() < 0 else T; f = (v, nn, T); g = M.mirror(f); p.add(f, 'lens', keep, w='head', uv=uv(f[0])); p.add(g, 'lens', keep, w='head', uv=uv(g[0]))
    return p


PARTS = {'armeha': lambda H: cerceve(H, 'armeha'), 'armeha.cam': lambda H: cam(H, 'armeha'), 'yariskan': lambda H: cerceve(H, 'yariskan'), 'yariskan.cam': lambda H: cam(H, 'yariskan')}
META = {'ilk': 1}
KAYNAK = ('gear/kabuk.py', 'gear/yuz.py', 'human/yuz.npz')
SKIN = True
VIEWS = {'on': ((.50, .06, .80), (0, 1.640, .08), 16, 'head'), 'cephe': ((0, .02, .95), (0, 1.636, .08), 16, 'head'), 'yan': ((.95, .10, .30), (0, 1.640, .08), 18, 'head')}
