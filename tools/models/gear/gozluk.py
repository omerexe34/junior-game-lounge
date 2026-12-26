"""Downhill gözlükleri: armeda (camı çerçevenin üstüne oturan geniş silindir cam), yaris (klasik çerçeve, burun siperi, yırtma film dikmeleri), ufuk (iki yöne bombeli büyük cam, iki yanda cam kilidi).
Çerçeve kuşaklardan kurulur: önden çizilen dış kenar boyunca istasyonlar, her istasyonda camdan yüze giden kesit (kesit); üç katlı sünger yüze değer (TEMAS). Kollar kabuğun kenarının önünden dolanıp kayışı tutar; kayışın kendisi kask modüllerindedir (uç: KULAK, yarı eni KH).
Resim karesi (0..1) META'dadır: cam, camın üstündeki küçük yazı, çerçevenin yan yüzü (sol ve sağ ayrı sıra) ve kol levhası."""
import numpy as np
import shapely
from gear import kabuk as K, yuz
from jf import mesh as M, sdf as S
from jf.soft import SPart

R, ZC, YC = .100, .0735, 1.640  # cam yayının yarıçapı ve merkezi
KULAK = np.array([.1115, 1.6435, .1050]); KH = .0232  # kayışın kola girdiği yer ve yarı eni (46 mm)
CAM, YAN, KOL = (0, .56, .72, .24), ((0, .41, 1, .10), (0, .30, 1, .10)), (.26, .01, .30, .27)  # resim kareleri (x, y, en, boy)
CU, CY = .100, .050  # cam karesi: enine ±CU (yay boyunca), boyuna YC ± CY
BOS = (.60, .02)  # resimde hiç boyanmayan nokta
mm = 1e-3
MODEL = {
    'armeda': dict(RV=9., derin=.0135, dis=[(0, 1.6812), (.030, 1.6830), (.058, 1.6842), (.0755, 1.6828), (.0862, 1.6765), (.0918, 1.6650), (.0922, 1.6500), (.0898, 1.6310), (.0852, 1.6130), (.0775, 1.6000), (.0665, 1.5938), (.0520, 1.5922), (.0385, 1.5945), (.0290, 1.6020), (.0205, 1.6130), (.0110, 1.6198), (0, 1.6212)]),
    'yaris': dict(RV=.36, derin=.0150, dis=[(0, 1.6820), (.028, 1.6832), (.054, 1.6838), (.0725, 1.6800), (.0845, 1.6705), (.0896, 1.6560), (.0885, 1.6350), (.0838, 1.6135), (.0755, 1.5995), (.0620, 1.5925), (.0455, 1.5915), (.0325, 1.5970), (.0225, 1.6075), (.0125, 1.6180), (0, 1.6212)]),
    'ufuk': dict(RV=.170, derin=.0140, dis=[(0, 1.6836), (0.025, 1.6846), (0.05, 1.6832), (0.0715, 1.6776), (0.0862, 1.6672), (0.092, 1.652), (0.091, 1.63), (0.085, 1.61), (0.074, 1.5965), (0.058, 1.5898), (0.043, 1.5902), (0.031, 1.5965), (0.0215, 1.6075), (0.0125, 1.6172), (0, 1.6205)])}
# süngerin yüze değdiği çizgi: önden görünen açı (90 üst, 0 yan, -90 burun) -> başın çevresinde açı, yükseklik
TEMAS = [(90, 0, 1.6785), (70, 10, 1.6793), (50, 24, 1.6785), (35, 38, 1.6740), (18, 50, 1.6640), (0, 56, 1.6450), (-15, 55, 1.6240), (-28, 48, 1.6085), (-40, 38, 1.6010), (-52, 27, 1.6015), (-62, 19, 1.6065), (-72, 13, 1.6130), (-82, 7, 1.6195), (-90, 0, 1.6215)]
YOL = [(.0872, .1262), (.0935, .1232), (.1005, .1185), (.1070, .1122), (.1115, .1050)]  # kolun üstten görünen yolu (x, z)
YOL_DAR = [(.0872, .1262), (.0918, .1212), (.0943, .1145), (.0952, .1065), (.0950, .0970)]; KULAK_DAR = np.array([.0950, 1.6435, .0970])  # berede ve kepte: kol başa yaslanır

birim = M.unit
def yuzey(o, x, y, w=0.0): a = np.arcsin(np.clip(np.asarray(x, float) / R, -1, 1)); r = R - (y - YC) ** 2 / (2 * o['RV']) - w; return np.stack([r * np.sin(a), y, ZC + r * np.cos(a)], -1)
def cam_uv(v): x, y, w, h = CAM; u = np.arctan2(v[:, 0], v[:, 2] - ZC) * R; return np.stack([x + w * np.clip(.5 + u / CU / 2, 0, 1), y + h * np.clip(.5 + (v[:, 1] - YC) / CY / 2, 0, 1)], 1)
def bos_uv(v): return np.tile(BOS, (len(v), 1))
def kenar(o, n):
    """Dış kenar (x, y) ve içe bakan yönü: yarım, üst ortadan burna. Dönemeçte sıklaşır."""
    C = K.egri(o['dis'], 400); d = np.diff(C, axis=0); t = np.abs(np.angle(np.exp(1j * np.diff(np.arctan2(d[:, 1], d[:, 0]))))); u = np.r_[0, np.cumsum(np.linalg.norm(d, axis=1) / .011 + np.r_[0, t] / .36)]; q = np.linspace(0, u[-1], n); P = np.stack([np.interp(q, u, C[:, i]) for i in (0, 1)], 1); e = np.gradient(P, axis=0); m = np.stack([e[:, 1], -e[:, 0]], 1); m[[0, -1]] = [[0, -1], [0, 1]]; return P, birim(m)


class Kesit:
    """Bir düzeyin istasyonları: at(d, w) kenardan d içeride, cam yüzünden w derinde (mm)."""
    def __init__(s, o, n, Kf):
        s.o = o; s.P, s.m = kenar(o, n); s.n = n; th = np.degrees(np.arctan2(s.P[:, 1] - 1.642, s.P[:, 0])); th[0], th[-1] = 90, -90; s.th = th; T = K.tabla(TEMAS, th)
        s.D = s.orta(Kf.P(np.radians(T[:, 0]), T[:, 1], .0024)); s.dis = birim(np.c_[-s.m, 0 * th]); b = s.D + np.c_[s.m, 0 * th] * (.0040 * np.interp(th, [-74, -56], [0, 1]))[:, None]; s.ic = s.orta(Kf.P(np.arctan2(b[:, 0], b[:, 2] - Kf.ZO), b[:, 1], .0028)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(s.at(0, 0), axis=0), axis=1))]; s.s = L / L[-1]; s.boy = L[-1]
    def orta(s, G): G[[0, -1], 0] = 0; return G
    def at(s, d, w): return s.orta(yuzey(s.o, *(s.P + s.m * (np.broadcast_to(d, (s.n,)) * mm)[:, None]).T, np.asarray(w) * mm))
    def bant(s, rows, yon, egim=(0, 0)):
        """Sıralar -> ağ (yarım). yon: 'on' öne, 'yan' dışa bakar; egim: ilk ve son sıranın normali birbirine doğru ne kadar yatık (yuvarlak kat görünür)."""
        G = np.stack(rows, 1); N = np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1)); ref = s.dis if yon == 'yan' else np.tile([0, 0, 1.], (s.n, 1)); N = birim(N * np.sign((N.mean(1) * ref).sum(1).mean())); T = birim(G[:, -1] - G[:, 0]); N = N + (T[:, None] * np.interp(np.linspace(0, 1, G.shape[1]), [0, .5, 1], [-egim[0], 0, egim[1]])[None, :, None]); N[[0, -1], :, 0] = 0; v, n, t = K.strip(G.transpose(1, 0, 2), N.transpose(1, 0, 2)); return v, n, t
    def yan_uv(s, k):
        """Yan yüzün iki uv'si (sol, sağ): u kenar boyu (sağda ters yönde), v camdan süngere."""
        t = np.linspace(0, 1, k); f = lambda i, u: np.stack([YAN[i][0] + YAN[i][2] * np.tile(u, k), YAN[i][1] + YAN[i][3] * np.repeat(t, s.n)], 1); return f(0, s.s), f(1, 1 - s.s)


KEEP = ((1, 27), (7, 17), (5, 10))
def cerceve(H, ad):
    o = MODEL[ad]; Kf = yuz.Kafa(yuz.biciml(H)); p = SPart(ad, H.rig); p.opt = {'ilk': 1, 'scale': [(.1, .3), (.1, .3), .3, .3], 'floor': .30, 'floors': {'foam': .5, 'pad': .5, 'padB': .5, 'dark': .2}, 'alone': True, 'own': True}
    for keep, n in KEEP:
        s = Kesit(o, n, Kf); at, L1 = s.at, keep == 1; koy = lambda rows, mt, yon='yan', egim=(0, 0), uv=(None, None): p.both(s.bant(rows, yon, egim), mt, keep, w='head', uv=uv[0], uvr=uv[1])
        on, a0 = ON[ad](s, koy, keep)  # ön halka; dönen: yan yüzün ön kenarı
        dk = at(0, 1.2); arka = dk * .50 + s.D * .50; ar = at(-.6, o['derin'] / mm); k = np.linalg.norm(ar - dk, axis=1) < np.linalg.norm(arka - dk, axis=1); arka = s.orta(np.where(k[:, None], ar, arka)); f1 = s.orta(arka + s.dis * .0016); dz = birim(s.D - arka) * .0022
        if keep == 5: koy([a0, arka], 'frame'); koy([arka, s.D], 'foam'); burun(p, o, ad, keep); kol(p, ad, keep); continue
        koy([a0, arka], 'label', uv=s.yan_uv(2)); koy([arka, f1], 'frame', 'on'); f2 = s.orta(f1 + dz); koy([f1, f2], 'frame') if L1 else None
        g = lambda t, d=0.: s.orta(f2 * (1 - t) + s.D * t + s.dis * (np.sin(np.pi * t) * .0012 + d))
        # katlar aynı çizgide buluşur (saydam camın ardından bakınca arası açık kalmasın); kat kat görünüm yuvarlatılan yönlerden gelir
        if L1: koy([f2, g(.36)], 'padB', egim=(.5, .6)); koy([g(.36), g(.70)], 'pad', egim=(.6, .6)); koy([g(.70), g(1)], 'foam', egim=(.6, .5)); koy([s.D, s.ic], 'foam', 'on')
        else: koy([f1, g(.55)], 'padB'); koy([g(.55), g(1)], 'foam', egim=(.4, .4))
        burun(p, o, ad, keep); kol(p, ad, keep)
    EK[ad](p, o); return p
# ---------------------------------------------------------------- ön halkalar
PAY = lambda th: np.interp(th, [-90, -72, -55, -30, 0, 25, 50, 90], [2.0, 2.4, 3.8, 5.2, 5.0, 3.6, 2.2, 1.8])  # camın kenarı çerçevenin dışından kaç mm içeride
def on_armeda(s, koy, keep):
    """Cam çerçevenin üstüne oturur: camın kalın kenarı, çevresinde yanakta ve altta genişleyen mat çerçeve (PAY)."""
    at = s.at; e = PAY(s.th); a = at(0, 1.3)
    if keep == 5: koy([at(e - .1, -.6), a], 'frame', 'on'); return 0, a
    koy([at(e, -1.3), at(e - .1, .3)], 'plastic', 'yan')
    if keep == 1: koy([at(e - .1, .3), at(np.minimum(.9, e * .4), -.1)], 'frame', 'on'); koy([at(np.minimum(.9, e * .4), -.1), a], 'frame', 'on')
    else: koy([at(e - .1, .3), a], 'frame', 'on')
    return 0, a
def halka(s, koy, keep, en, on, ic, mat_ic='plastic'):
    """Camı çevreleyen çerçeve: içe eğik pah (cam yuvasında), düz yüz, dışa eğik pah."""
    at = s.at; a = at(0, .8)
    if keep == 5: koy([at(en, -on), at(0, -.3)], 'frame', 'on'); return 0, at(0, -.3)
    koy([at(en + ic, 1.6), at(en, -on)], mat_ic, 'on') if keep == 1 else None
    if keep == 1: koy([at(en, -on), at(en * .42, -on - .7)], 'frame', 'on'); koy([at(en * .42, -on - .7), at(.6, -.6), a], 'frame', 'on')
    else: koy([at(en, -on), at(en * .4, -on - .7), a], 'frame', 'on')
    return 0, a
def on_yaris(s, koy, keep): return halka(s, koy, keep, np.interp(s.th, [-90, -70, -50, -10, 25, 60, 90], [5.0, 5.6, 7.2, 8.6, 8.0, 6.6, 7.4]), 1.7, 1.2)
def on_ufuk(s, koy, keep): return halka(s, koy, keep, np.interp(s.th, [-90, -60, -20, 20, 60, 90], [3.6, 4.0, 4.6, 4.6, 3.6, 3.4]), .9, .9)
ON = {'armeda': on_armeda, 'yaris': on_yaris, 'ufuk': on_ufuk}; CAM_IC = {'armeda': (PAY, -1.3, lambda th: PAY(th) + 1.0, -1.9), 'yaris': None, 'ufuk': None}
CAM_EN = {'yaris': lambda th: np.interp(th, [-90, -70, -50, -10, 25, 60, 90], [5.0, 5.6, 7.2, 8.6, 8.0, 6.6, 7.4]) + .9, 'ufuk': lambda th: np.interp(th, [-90, -60, -20, 20, 60, 90], [3.6, 4.0, 4.6, 4.6, 3.6, 3.4]) + .6}


# ---------------------------------------------------------------- burun siperi
BURUN = {  # üst kenar ve alt kenar (x, y), ortadan yana; sırt: ortadaki kırığın öne çıkışı
    'armeda': dict(ust=[(0, 1.6225), (.0085, 1.6212), (.0170, 1.6150), (.0262, 1.6035), (.0350, 1.5958)], alt=[(0, 1.5985), (.0075, 1.5968), (.0150, 1.5945), (.0235, 1.5935), (.0320, 1.5942)], z=.1775, mat='plastic'),
    'yaris': dict(ust=[(0, 1.6240), (.0110, 1.6212), (.0205, 1.6115), (.0300, 1.6010), (.0400, 1.5940)], alt=[(0, 1.5905), (.0070, 1.5890), (.0150, 1.5880), (.0250, 1.5885), (.0360, 1.5908)], z=.1800, mat='frameB'),
    'ufuk': dict(ust=[(0, 1.6225), (.0110, 1.6200), (.0215, 1.6095), (.0310, 1.5985), (.0420, 1.5915)], alt=[(0, 1.6090), (.0090, 1.6060), (.0185, 1.5985), (.0290, 1.5915), (.0400, 1.5885)], z=.1750, mat='frame')}
def burun(p, o, ad, keep):
    b = BURUN[ad]; k = {1: 6, 7: 4, 5: 3}[keep]; r = {1: 4, 7: 3, 5: 2}[keep]; s = np.linspace(0, 1, k); ust, alt = (K.egri(b[q], 60)[np.round(s * 59).astype(int)] for q in ('ust', 'alt')); t = np.linspace(0, 1, r)[:, None, None]; G = ust[None] * (1 - t) + alt[None] * t; x, y = G[..., 0], G[..., 1]
    z = b['z'] - .0040 * t[..., 0] ** 2 - .62 * x - 4.5 * x ** 2; c = yuzey(o, x, y, -.0014)[..., 2]; z = np.where(t[..., 0] == 0, np.minimum(z, c), z); q = np.stack([x, y, z], -1); N = np.cross(np.gradient(q, axis=1), np.gradient(q, axis=0)); N *= np.sign(N[..., 2:]); f = K.strip(q, N); p.both(f, b['mat'], keep, w='head')  # ortada sırt: iki yanın normali ayrı kalır
    if keep != 1: return
    a = q[-1]; p.both(K.strip([a, a - [0, -.0004, .0035]], np.tile([0, -1., 0], (2, k, 1))), b['mat'], 1, w='head')
    if ad != 'ufuk':  # havalandırma yarıkları
        n = birim(np.cross(q[1, 2] - q[1, 0], q[2, 1] - q[0, 1])); n *= np.sign(n[2])
        def yer(X, Y): j = int(np.argmin(np.abs(q[:, 1, 1] - Y))); return np.array([X, Y, np.interp(X, q[j, :, 0], q[j, :, 2]) + .0008])
        for i in range(3 if ad == 'yaris' else 2):
            yy, x0, x1 = b['ust'][1][1] - .0095 - i * .0062, .0052 + i * .0016, .0150 + i * .0045; A = np.array([yer(x0, yy), yer(x1, yy - .0022), yer(x1 - .0006, yy - .0046), yer(x0 + .0004, yy - .0020)]); p.both((A, np.tile(n, (4, 1)), np.array([(0, 2, 1), (0, 3, 2)])), 'dark', 1, w='head')


# ---------------------------------------------------------------- kollar
def kol_yolu(Y, boy=None):
    c = S.curve(np.array([(a, 0, b) for a, b in Y], float), 80); b = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; n = birim(np.cross([0, 1, 0], np.gradient(c, axis=0))); return c, b * ((boy or b[-1]) / b[-1]), n * np.sign(n[:, :1])
GENIS = kol_yolu(YOL); LK = GENIS[1][-1]; DAR = kol_yolu(YOL_DAR, LK); C, BOY, NK = GENIS
def tasi(q, w): q = np.asarray(q, float); return np.stack([np.interp(q[:, 0], BOY, C[:, i]) + np.interp(q[:, 0], BOY, NK[:, i]) * w for i in range(3)], 1) + np.c_[0 * q[:, 0], q[:, 1] + KULAK[1], 0 * q[:, 0]], birim(np.stack([np.interp(q[:, 0], BOY, NK[:, i]) for i in range(3)], 1))
def levha(P, w0, w1, pah, res, uv=False, alt=True):
    """Kolun yolu üstünde pahlı levha: P (a boyuna, b yükseklik) çokgeni, w0 iç yüz, w1 dış yüz. -> [(ağ, uv)] dış yüz ve pah, kenar, iç yüz."""
    def halkalar(Q): return [np.array(shapely.segmentize(r, res).coords)[:-1] for r in (Q.exterior, *Q.interiors)]
    dis = halkalar(shapely.set_precision(P, 1e-6)); f = []; out = []
    def ust(Rg, w, yon):
        Q = np.vstack(Rg); D = shapely.Polygon(Rg[0], Rg[1:]); L = K.Plan()
        for i, r in enumerate(Rg): L.add(i, r, closed=True)
        q, T = L.mesh(D, res * 1.4, rim=0); v, n = tasi(q, w); g = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); T = np.where(((g * n[T[:, 0]]).sum(1) * yon < 0)[:, None], T[:, ::-1], T); return (v, n * yon, T), q
    def yon(r, i): d = np.roll(r, -1, 0) - np.roll(r, 1, 0); m = birim(np.stack([d[:, 1], -d[:, 0]], 1)); return m if shapely.contains(P, shapely.points(r + m * 2e-4)).mean() < .5 else -m
    def serit(A, wa, B, wb, m, egik):
        a, n = tasi(A, wa); b, _ = tasi(B, wb); d, _ = tasi(A + m * 1e-3, wa); e = birim(d - a); N = birim(e + n * egik); return K.strip([a, b], [N, N], closed=True)
    ms = [yon(r, i) for i, r in enumerate(dis)]; icr = [r - m * pah for r, m in zip(dis, ms)] if pah else dis; u, q = ust(icr, w1, 1); out.append((u, q))
    for r, i, m in zip(dis, icr, ms):
        if pah: out.append((serit(r, w1 - pah, i, w1, m, 1.), None))
        out.append((serit(r, w0, r, w1 - pah, m, 0.), None))
    if alt: out.append((ust(dis, w0, -1)[0], None))
    return out
Cok = shapely.Polygon
def sim(ust, delik=()): return Cok([(a * mm, b * mm) for a, b in ust] + [(a * mm, -b * mm) for a, b in ust[::-1]], [np.array(d) * mm for d in delik])
_L = LK / mm; _h = KH / mm + 1.6
YARIK = [(_L - 7.6, _h - 1.9), (_L - 4.0, _h - 1.9), (_L - 4.0, 1.9 - _h), (_L - 7.6, 1.9 - _h)]  # kayışın girdiği yarık
KOL_BICIM = {  # gövde (a, yarı yükseklik), delikler, üstteki kabartma levha
    'armeda': (sim([(0, 15), (6, 17), (_L - 12, _h - 1), (_L - 9, _h), (_L - 1, _h), (_L, _h - 1.2)], [YARIK]), sim([(1.6, 11.5), (6.6, 13.5), (_L - 11.6, 18.5), (_L - 10.2, 17.0)]), 'plate'),
    'yaris': (sim([(0, 17), (5, 19.5), (9, 19.5), (_L - 10.5, _h), (_L - 1, _h), (_L, _h - 1.2)], [YARIK, [(6, 14), (_L - 11, 18.8), (_L - 11, 10.2), (9, 8.4)], [(6, -14), (9, -8.4), (_L - 11, -10.2), (_L - 11, -18.8)]]), sim([(1.5, 5.6), (_L - 9.6, 7.0)]), 'plate'),
    'ufuk': (sim([(0, 11.5), (4, 11.5), (9, 16), (_L - 11, _h), (_L - 1, _h), (_L, _h - 1.2)], [YARIK, [(9.5, 11.5), (_L - 11.2, 17.5), (_L - 11.2, 13.2), (9.5, 7.6)], [(9.5, -11.5), (9.5, -7.6), (_L - 11.2, -13.2), (_L - 11.2, -17.5)]]), sim([(3, 5.4), (9.5, 5.0), (_L - 10.0, 9.0)]), 'plate')}
def kol(p, ad, keep):
    """Kollar iki yolda kurulur: kaskın genişliğinde ve başa yakın ('dar': berede, kepte kol şakaktan kanat gibi ayrılmasın)."""
    for (m, mat, uv, uvr), (d, *_) in zip(*(kol_parca(ad, keep, y) for y in (GENIS, DAR))): p.both(m, mat, keep, w='head', uv=uv, uvr=uvr, alt={'dar': d[:2]})
def kol_parca(ad, keep, yol):
    global C, BOY, NK; C, BOY, NK = yol; L = []
    G, U, mat = KOL_BICIM[ad]; x, y, w, h = KOL
    if keep == 5: G = Cok(G.exterior).simplify(.0015)
    for m, _ in levha(G, -.0016, .0016, .0007 if keep == 1 else 0, {1: .012, 7: .016, 5: .04}[keep], alt=keep == 1): L.append((m, 'frameB', None, None))
    for m, q in levha(U, .0014, .0028, .0006 if keep == 1 else 0, .012 if keep != 5 else .04, alt=False)[:1 if keep == 5 else None]:  # uzakta levhanın yalnız yazılı yüzü
        ao = (U.bounds[0] + U.bounds[2]) / 2; uv = np.tile([x + w * .5, y + .002], (len(m[0]), 1)) if q is None else np.stack([x + w * np.clip(.5 + (q[:, 0] - ao) / LK, 0, 1), y + h * np.clip(.5 + q[:, 1] / .052, 0, 1)], 1); L.append((m, mat, uv, None if q is None else np.c_[2 * x + w - uv[:, 0], uv[:, 1]]))
    if keep == 5: return L
    # yarıktan çıkıp dikmenin üstünden dönen kayış
    a = np.array([LK - .0062, LK - .0050, LK - .0036, LK - .0008, LK + .0002]); wv = np.array([-.0012, .0022, .0036, .0036, .0016]); a, wv = (a, wv) if keep == 1 else (a[[0, 2, 3, 4]], wv[[0, 2, 3, 4]]); R_, N_ = zip(*[tasi(np.c_[a, np.full(len(a), b)], 0) for b in (-KH, KH)]); Q = [r + n * wv[:, None] for r, n in zip(R_, N_)]; tn = birim(np.gradient(Q[0], axis=0)); nn = birim(np.cross([0, 1, 0], tn)); nn *= np.sign((nn * N_[0]).sum(1).mean()); L.append((K.strip(Q, [nn, nn]), 'strap', None, None))
    if keep == 1: L += [(K.strip([q, q - nn * .0018], np.tile([0, e, 0.], (2, len(a), 1))), 'strap', None, None) for q, e in ((Q[0], -1.), (Q[1], 1.))]
    return L


# ---------------------------------------------------------------- modele özgü parçalar
def dik(o, x, y): c = yuzey(o, np.array([x]), np.array([y]))[0]; a = np.arcsin(x / R); return c, birim(np.array([np.sin(a), (y - YC) / o['RV'], np.cos(a)]))
def ek_yaris(p, o):  # yırtma film dikmeleri
    for x, y in ((.0735, 1.6560), (.0725, 1.6270)): c, n = dik(o, x, y); p.both(M.lathe([(.0019, .0004), (.0028, .0016), (.0028, .0026), (0, .0034)], c, n, 8, crease=30), 'metal', 1, w='head'); p.both(M.lathe([(.0030, 0), (.0030, .0024), (0, .0030)], c, n, 6, crease=30), 'metal', 7, w='head')
def ek_ufuk(p, o):
    """Cam kilidi: iki yanda döner mandal (göbeği vidalı), köşelerde dört küçük pim."""
    c, n = dik(o, .0800, 1.6520); u = birim(np.cross([0, 1, 0], n)); y = np.cross(n, u)
    for keep, seg in ((1, 6), (7, 3)):
        a = np.linspace(-np.pi / 2, np.pi / 2, seg); q = np.vstack([np.stack([np.cos(a) * .0052, np.sin(a) * .0052], 1), [[-.0060, .0046], [-.0225, .0026], [-.0245, 0], [-.0225, -.0026], [-.0060, -.0046]]]); q = np.c_[q[:, 1], q[:, 0]]; P = lambda s, h: c + (q[:, :1] * s) * u + (q[:, 1:] * s) * y + n * h; r = birim(np.c_[q[:, 1] * 0 + q[:, 0], q[:, 1] * .3]); rr = r[:, :1] * u + r[:, 1:] * y
        a0, a1, a2 = P(1, -.0010), P(1, .0024), P(.84, .0034); p.both(K.strip([a0, a1], [rr, rr], closed=True), 'vida', keep, w='head'); p.both(K.strip([a1, a2], [rr + n * .8, rr * .3 + n], closed=True), 'vida', keep, w='head'); T = np.array([(0, i, i + 1) for i in range(1, len(q) - 1)]); g = np.cross(a2[T[0, 1]] - a2[0], a2[T[0, 2]] - a2[0]); p.both((a2, np.tile(n, (len(q), 1)), T if g @ n > 0 else T[:, ::-1]), 'vida', keep, w='head')
    p.both(M.lathe([(.0028, 0), (.0024, .0008), (.0011, .0009), (0, -.0004)], c + n * .0034, n, 8, crease=30), 'metal', 1, w='head')
    for x, yy in ((.0560, 1.6805), (.0610, 1.5990)): c, n = dik(o, x, yy); p.both(M.lathe([(.0025, 0), (.0022, .0013), (0, .0017)], c, n, 7, crease=30), 'metal', 1, w='head')
EK = {'armeda': lambda p, o: None, 'yaris': ek_yaris, 'ufuk': ek_ufuk}


def cam(H, ad):
    o = MODEL[ad]; p = SPart(ad + '.cam', H.rig); p.opt = {'ilk': 1, 'scale': [(.1, .5), (.1, .5), .3, .3], 'floor': .75, 'alone': True}; dz, icp = (.0011, None) if CAM_IC[ad] is None else (-CAM_IC[ad][3] * -mm, CAM_IC[ad])
    for keep, n in KEEP:
        P, m = kenar(o, n); th = np.degrees(np.arctan2(P[:, 1] - 1.642, P[:, 0])); th[0], th[-1] = 90, -90; kat = (1, 7, 5).index(keep); en = (icp[2] if keep == 1 else icp[0])(th) if icp else CAM_EN[ad](th) - {1: 0, 7: 2.0, 5: 2.2}[keep]; w = (icp[3] if keep == 1 else icp[1] - .3) * mm if icp else .0010 if keep != 5 else -.0002
        q = P + m * en[:, None] * mm; q[[0, -1], 0] = 0; yay = lambda q: np.c_[R * np.arcsin(np.clip(q[:, 0] / R, -1, 1)), q[:, 1]]; Q0 = yay(q); L = K.Plan(); L.add('dis', Q0); y = np.linspace(Q0[-1, 1], Q0[0, 1], (5, 3, 2)[kat]); L.add('orta', np.c_[0 * y, y]); L.weld(); Q, T = L.mesh(Cok(Q0).buffer(0), (.017, .028, .05)[kat], rim=0)
        def yap(Q, w): v = yuzey(o, R * np.sin(Q[:, 0] / R), Q[:, 1], w); v[np.abs(Q[:, 0]) < 1e-9, 0] = 0; return v, birim(np.stack([v[:, 0], (v[:, 1] - YC) * R / o['RV'], v[:, 2] - ZC], 1))
        v, nn = yap(Q, w); g = np.cross(v[T[:, 1]] - v[T[:, 0]], v[T[:, 2]] - v[T[:, 0]]); T = T[:, ::-1] if g[:, 2].sum() < 0 else T; f = [(v, nn, T)]
        if icp and keep == 1: a, na = yap(Q0, w); e = P + m * icp[0](th)[:, None] * mm; e[[0, -1], 0] = 0; b, _ = yap(yay(e), icp[1] * mm); d = birim(na + .9 * np.c_[-m, 0 * th]); d[[0, -1], 0] = 0; f.append(K.strip([a, b], [d, d]))  # cilalı kenar pahı: ışığı ayrı tutar
        for a in f: b = M.mirror(a); p.add(a, 'lens', keep, w='head', uv=cam_uv(a[0])); p.add(b, 'lens', keep, w='head', uv=cam_uv(b[0]))
    return p


PARTS = {**{k: (lambda H, k=k: cerceve(H, k)) for k in MODEL}, **{k + '.cam': (lambda H, k=k: cam(H, k)) for k in MODEL}}
META = {'ilk': 1, 'cam': CAM, 'yan': YAN, 'kol': KOL}
KAYNAK = ('gear/kabuk.py', 'gear/yuz.py', 'human/yuz.npz')
SKIN = True
VIEWS = {'on': ((.50, .06, .80), (0, 1.640, .08), 16, 'head'), 'cephe': ((0, .02, .95), (0, 1.636, .08), 16, 'head'), 'yan': ((.95, .10, .30), (0, 1.640, .08), 18, 'head')}
