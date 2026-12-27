"""Dükkândaki aktarıcılar (src/models/drive-kit.js): gövde, kafes, üstündeki yazı, 9'lu ruble, telsiz kumanda. Çerçeve parts/drive.py ile aynıdır: başlangıç dingil, x = 0 zincir düzlemi, −x dışarı.
Malzemeler takılırken değişir: crank gövdenin rengi, lever vurgu rengi, label yazı, post kafesin dış levhası (karbon olabilir). Ötekiler hep aynıdır.
  saynt, deora, gxdh, eagle, trans: parts/aktarici_st.py (gerçeğinden ölçülmüş çevreler).
  boks: köşeli 9 vites. gergi: tek dişliye çeviren iki makaralı gergi."""
import json
import math
import os
import mapbox_earcut as ec
import numpy as np
import shapely
from jf import bake, frame as F, freze, mesh as M, sdf as S
from parts import aktarici_st as ST, drive as D

freze._HARF.update(json.load(open(os.path.join(os.path.dirname(os.path.abspath(freze.__file__)), 'harf_amor.json'), encoding='utf8')))
LIBS = ('parts/drive.py', 'parts/aktarici_st.py', 'jf/freze.py', 'jf/harf_amor.json')
X3, UX, P2 = D.X3, D.UX, D.P2
DH, UZUN = ((-.07258, .014), (-.13458, .042)), ((-.10972, .014), (-.19972, .042))  # makaraların yeri fabrika aktarıcılarıyla aynıdır: zincir yolu değişmez
SKIN = .0046  # baklanın mafsal dilini örten dış kabuğu bu yükseklikten başlar (bakla yerelinde)
ortak = dict(H=(-.027, .010), xh=-.0284, xs=-.0372, burc=.0074, gap=.0126, dx=.0112)
MECH = {
    'boks': dict(ortak, J0=UZUN[0], J1=UZUN[1], T=(12, 12), B=(-.0430, -.0225), P=(-.0940, -.0085), xb=-.0385, w=(.0124, .0114), drum=.0158, ev='k'),
}
GERGI = dict(J0=DH[0], J1=DH[1], T=(12, 12), H=(-.027, .010), drum=.0142)


def bakla(m, L):
    """Dış bakla: dilleri örten dolu kabuk; biçimi markanın imzasıdır. -> (yerel katı, yazının yeri: (z, en çok boy))"""
    wb, wp = m['w']
    q = [(-wb + .0040, -.0062), (wb - .0040, -.0062), (wb, -.0022), (wb, .0064), (wb - .0030, .0120), (wp - .0034, L - .0120), (wp, L - .0066), (wp, L + .0026), (wp - .0038, L + .0062), (-wp + .0038, L + .0062), (-wp, L + .0026), (-wp, L - .0066), (-wp + .0034, L - .0120), (-wb + .0030, .0120), (-wb, .0064), (-wb, -.0022)]
    g = shapely.Polygon(q); face = [(-.0060, .0070), (L * .5, .0086), (L + .0060, .0070)]; body = D.forged(g, -.0014, face, (.0034, 38), (.0006, 45), .0003); ek = [S.box((.0088, e * .0072, L * .5), (.0016, .0010, L * .24), None, .0003) for e in (1, -1)]
    yuva = [S.box((SKIN - .0200, 0, z), (.0200, w - D.LUG, .0062 + .0010), None, .0006) for z, w in ((-.0004, wb), (L + .0004, wp))]
    return S.cut(body, *yuva, *ek, k=.0004), (L * .54, L * .60)


def capa(m, k): return m['H'][0] + k[0], m['H'][1] + k[1]


def govde(name):
    m = MECH[name]; ev = m['ev']; p = D.Kit(name + '.body', 1.9, (1.0, 1.25)); xb, xs, gap = m['xb'], m['xs'], m['gap']; H, B, P, J = m['H'], m['B'], m['P'], m['J0']; wb, wp = m['w']; d = m['drum']
    b0, q0, R0, L = D.link_frame(m, xb); b1, q1, R1, _ = D.link_frame(m, xb + gap, 1); a = R0[:, 1]; hb, hp = wb - D.LUG - .0004, wp - D.LUG - .0004; s = 1 if a[2] > 0 else -1; u2 = lambda c, k: (c[0] + a[1] * k * s, c[1] + a[2] * k * s)
    # kulak cıvatası, B mafsalı ve kolu
    x0, x1 = xs - .0112, xs - .0002; xk = min(x1, xb + gap - .0010); f, g = u2(B, hb * .60), u2(B, -hb * .60); edge = .0009; br = .0126
    boss = S.cyl(X3(x0, H), X3(x1, H), br, round_=.0007); kol = shapely.unary_union([shapely.Polygon([capa(m, q) for q in ((.0105, .0045), (.0105, -.0060), (-.0085, -.0330), (-.0215, -.0315), (-.0215, -.0240), (-.0110, .0050), (-.0040, .0110), (.0040, .0110))])])
    arm = S.slab(kol, x0 + .0010, xk, edge); parts = [boss, arm, D.tongue(m, B, xb, hb, R0)]; stop, hd = D.stop_at(m); parts.append(S.cyl(stop - hd * .0060, stop + hd * .0050, .0044, round_=.0006))
    cuts = [S.cyl(X3(x0 - .01, H), X3(x0 + .0022, H), br - .0036, round_=.0003)]; e = M.unit(X3(0, f) - X3(0, H)); mid = X3(x0 + .0002, ((H[0] + f[0]) / 2, (H[1] + f[1]) / 2)); W = np.stack([UX, np.cross(UX, e), e])
    cuts += [S.box(mid + e * .0040 + W[1] * k, (.0026, .0011, .0085), W, .0002) for k in (-.0034, .0034)]
    p.put(M.solid(S.cut(S.union(*parts, k=.0010), *cuts, k=.0005), .0008), 'crank')
    r = br - .0040; p.put(M.lathe([(r, -.0004), (r, .0014), (r - .0010, .0022), (.0056, .0022)], X3(x0 + .0022, H), -UX, 24), 'ano', '01'); p.put(M.bolt(X3(x0 + .0024, H), -UX, .0058, h=.0018, hexr=.0030, kind='flat', seg=18), 'lever', '01')
    p.put(M.rod(X3(xs - .0012, H), X3(xs, H), br + .0008, seg=22, chamfer=.0002), 'steel', '0'); p.put(M.rod(X3(xs - .0010, H), X3(m['xh'], H), m['burc'], seg=16), 'steel', '012')
    p.put(M.lathe([(.0030, .0046), (.0040, .0050), (.0040, .0100), (.0028, .0106), (.0028, .0124), (0, .0124)], stop, hd, 12), 'lever', '01')
    for k in (-1, 1): c = u2(B, k * .0032); p.put(M.bolt(X3(x0 + .0016 - edge * .1, (c[0] + .0075, c[1] + .0030)), -UX, .0018, h=.0014, kind='cap', seg=8), 'steel', '0')  # sınır vidaları
    # baklalar
    dis, _ = bakla(m, L); p.put(M.solid(dis, .0007), 'crank', R=R0, at=b0)
    def ic(R_, o, w0, w1):
        H_ = [(-.0044, w0), (.0060, w0), (L * .5, (w0 + w1) / 2 - .0016), (L - .0060, w1), (L + .0044, w1)]; g_ = D.band(H_).buffer(-.0014, quad_segs=5).buffer(.0014, quad_segs=5); s_ = S.union(D.forged(g_, -.0010, [(-.0050, .0026), (.0040, .0038), (L - .0040, .0038), (L + .0050, .0026)], (.0012, 45), (.0006, 45), .0006), *[S.cyl((0, -w_ + .0002, z), (0, w_ - .0002, z), .0044, round_=.0004) for z, w_ in ((0, w0), (L, w1))], k=.0008)
        p.put(M.solid(S.cut(s_, *[S.box((0, 0, z), (.02, w_ - D.LUG, .0056), None, .0008) for z, w_ in ((-.0004, w0), (L + .0004, w1))], k=.0004), .0008), 'ano', R=R_, at=o)
    ic(R1, b1, wb - .0004, wp - .0004)
    for c, w_ in ((b0, wb), (b1, wb), (q0, wp), (q1, wp)):  # pim başları
        for k in (1, -1): p.put(M.lathe([(.0026, -.0006), (.0026, .0003), (.0014, .0008), (0, .0008)], c + a * k * w_, a * k, 9, 40), 'steel', '0')
    c0, c1 = (b0 + b1) / 2 * .80 + (q0 + q1) / 2 * .20, (b0 + b1) / 2 * .16 + (q0 + q1) / 2 * .84; p.put(M.helix(c0, c1, .0040, .0008, 7, 4, 9, False), 'steel', '0', k=1.); p.put(M.rod(c0, c1, .0040, seg=7), 'dark', '1')
    # P mafsalı ve kavrama kovanı
    x2, x3 = -.0268, -.0086; h = u2(P, hp * .45); drum = S.cyl(X3(x2, J), X3(x3, J), d, round_=.0006); xn = max(x2 - .0006, xb + m['dx'] - .0004)
    nk = S.slab(shapely.Polygon([(P[0] + .0100, P[1] - .0060), (P[0] + .0060, P[1] + .0130), (J[0] + .0060, J[1] + d * .90), (J[0] - .0110, J[1] + d * .50), (J[0] - .0080, J[1] - d * .92), (P[0] - .0060, P[1] - .0100)]), xn, x3 - .0020, .0010)
    pk = S.union(drum, nk, D.tongue(m, P, xb + m['dx'], hp, R0), k=.0010); cc = [S.cyl(X3(x2 - .01, J), X3(x2 + .0018, J), d - .0028, round_=.0003)]
    p.put(M.solid(S.cut(pk, *cc, k=.0004), .0008), 'crank')
    # altıgen kapak, tek kanat
    G = shapely.Polygon([P2(d - .0026, 60 * k + 12, J) for k in range(6)]); p.put(M.plate(G, x2 - .0024, x2 + .0010, .0008), 'lever', '012', M.rod(X3(x2 + .001, J), X3(x2 - .0024, J), d - .0030, seg=6)); p.put(M.lathe([(.0066, .0020), (.0066, .0034), (.0056, .0040), (0, .0040)], X3(x2, J), -UX, 6, 20), 'ano', '01')
    return p


def yaz(name, text, font, boy, en=.94):
    """Baklanın üstündeki yazı: boy boyunca, aşağı doğru okunur. Yüzeye iner; yalnız yakından çizilir."""
    m = MECH[name]; p = D.Kit(f'{name}.{text}'); b0, _, R0, L = D.link_frame(m, m['xb']); dis, (zc, most) = bakla(m, L); g = freze.word(font, text, 1.0, track=.09); a, b, c, d = g.bounds; h = min(boy, most * en / (c - a)); g = shapely.affinity.scale(g, h, h, origin=(0, 0)).simplify(.00003)
    V, N, T, n = [], [], [], 0
    for q in shapely.get_parts(g):
        q = shapely.geometry.polygon.orient(q.segmentize(.0022), 1.); R = [np.array(r.coords)[:-1] for r in (q.exterior, *q.interiors)]; W = np.vstack(R); t = ec.triangulate_float64(W, np.cumsum([len(r) for r in R]).astype(np.uint32)).reshape(-1, 3).astype(np.int64); V.append(W); T.append(t + n); n += len(W)
    W, T = np.vstack(V), np.vstack(T); Q = np.column_stack([np.full(len(W), .016), -W[:, 1], zc + W[:, 0]]); f = dis.fn
    for _ in range(60): Q[:, 0] -= np.clip(f(Q), -1e-3, 1e-3) * .8
    G = np.stack([(f(Q + e) - f(Q - e)) for e in np.eye(3) * 2e-4], 1); N = M.unit(G); p.fix(M.rot(M._outward(Q + N * .00032, N, T), R0, b0), 'label', 0, 1); return p


def kafes(name):
    """Kafes: dış levha markanın biçimindedir, iç levha dar; makaralar ayrı boyda olabilir."""
    m = MECH.get(name) or GERGI; ev = m.get('ev', 'g'); p = D.Kit(name + '.cage', 1.4); J, K = np.array(m['J0']), np.array(m['J1']); d = K - J; L = float(np.hypot(*d)); u = d / L; w = np.array([-u[1], u[0]]); w = w if w[1] < 0 else -w; r0 = m['drum'] - .0010; at = lambda s, t: X3(0, J + u * s * L + w * t); poly = lambda q: shapely.Polygon([at(*k)[1:] for k in q])
    slot = lambda *q: F.hull2([(at(s, t), r) for s, t, r in q])
    if name == 'boks': out = shapely.unary_union([F.hull2([(at(0, 0), r0)]), poly([(.05, -.0120), (.05, .0130), (.30, .0150), (.72, .0140), (.92, .0110), (1.07, .0090), (1.12, .0030), (1.12, -.0050), (1.05, -.0105), (.93, -.0110), (.70, -.0030), (.34, -.0040)])]); W = [poly([(.26, .0010), (.24, .0110), (.44, .0114), (.50, .0014)]), poly([(.55, .0014), (.49, .0114), (.72, .0106), (.76, .0020)])]
    else: out = F.soften(F.chain2([(at(0, 0), r0), (at(.5, 0), .0090), (at(1, 0), .0104)]), .005); W = [slot((.40, 0, .0044), (.60, 0, .0044))]
    inn = F.soften(F.chain2([(at(0, 0), .0114), (at(.34, .0040), .0076), (at(.68, .0044), .0068), (at(1, 0), .0098)]), .006) if ev != 'k' else poly([(-.10, -.0070), (-.10, .0070), (.10, .0110), (.60, .0100), (1.02, .0085), (1.10, .0030), (1.10, -.0050), (1.0, -.0090), (.60, -.0020), (.10, -.0090)]); iw = [slot((.36, .0044, .0036), (.62, .0046, .0032))]
    for e, g, W_, mat in ((-1, out, W, 'post'), (1, inn, iw, 'ano')):
        x = sorted((e * .0064, e * .0084)); b = (.0006, 0) if e < 0 else (0, .0004); cut = lambda t: shapely.unary_union([q.simplify(t) for q in W_])
        for q, (a, st, h) in enumerate(((.00006, .008, .00006), (.0003, .010, .0003), (.0010, .014, .0012))): z = D.dotted(shapely.geometry.Polygon(g.simplify(a).exterior), st).difference(cut(h)); p.fix(D.sheet(z, *x, *(b if not q else ())), mat, q)
        p.fix(D.sheet(g.simplify(.0025), *x), mat, 3)
    for c, T in ((J, m['T'][0]), (K, m['T'][1])): D.pulley(p, c, T, 6 if T < 14 else 7)
    p.put(M.bolt(X3(.0084, J), UX, .0044, h=.0014, hexr=.0021, kind='dome', seg=16), 'steel', '01'); p.put(M.bolt(X3(-.0084, K), -UX, .0050, h=.0018, hexr=.0023, kind='dome', seg=16), 'lever' if ev in 'kg' else 'steel', '01'); p.put(M.lathe([(.0040, -.0002), (.0040, .0008), (.0030, .0012), (0, .0012)], X3(.0084, K), UX, 14), 'steel', '01'); return p


def gergi():
    """Tek dişliye çeviren gerginin kolu: kulağa cıvatalanan göbek, düz kol, içinde yay olan kovan."""
    m = GERGI; p = D.Kit('gergi.body', 1.6, (1., 1.2)); H, J, d = m['H'], m['J0'], m['drum']; x0, x1 = -.0480, -.0374; c = lambda q, r: (X3(0, q), r)
    kol = F.soften(F.chain2([c(H, .0126), c(((H[0] + J[0]) / 2, -.0010), .0084), c(J, d * .92)]), .008); lean = lambda y, z: .0150 * np.clip((H[0] - .006 - y) / .030, 0, 1)
    arm = F.warp_x(S.slab(kol, x0 + .0020, x1 - .0002, .0016), lean, pad=.02); g = S.union(S.cyl(X3(x0, H), X3(x1, H), .0126, round_=.0010), arm, S.cyl(X3(-.0292, J), X3(-.0086, J), d, round_=.0010), k=.0024); n = [F.warp_x(S.slab(F.hull2([c((H[0] - .0170, H[1] - .0055), .0032), c((J[0] + .0165, -.0004), .0032)]), x0 - .004, x0 + .0036, .0006), lean, pad=.02), S.cyl(X3(-.05, J), X3(-.0276, J), d - .0030, round_=.0003)]
    p.put(M.solid(S.cut(g, *n, k=.0005), .0008), 'crank'); p.put(M.bolt(X3(x0, H), -UX, .0082, h=.0024, hexr=.0036, kind='flat', seg=22), 'steel', '012'); p.put(M.rod(X3(-.0376, H), X3(-.0284, H), .0076, seg=16), 'steel', '012')
    p.put(M.lathe([(d - .0032, -.0010), (d - .0032, .0014), (d - .0042, .0022), (.0056, .0022), (.0050, .0012), (0, .0012)], X3(-.0278, J), -UX, 30), 'lever', '0123', M.rod(X3(-.027, J), X3(-.0300, J), d - .0032, seg=8)); p.put(M.bolt(X3(-.0288, J), -UX, .0044, h=.0016, hexr=.0022, kind='dome', seg=14), 'steel', '01')
    for k in range(3): p.put(M.lathe([(.0012, .0020), (.0012, .0026), (0, .0026)], X3(-.0278, P2(d * .56, 120 * k, J)), -UX, 8), 'dark', '0')
    return p


def cass_9g():
    """Geniş aralıklı 9'lu ruble, 11-50: iki büyük dişlisi siyah, basamakları iri."""
    cogs = [50, 42, 36, 30, 26, 22, 18, 14, 11]; R = [D.toothR(T) for T in cogs]; w = {0: D.arms(7, .0370, R[0] - .0120, .0048, 14)}; p, X = D.cassette('cass_9g', cogs, 5, .0044, .0017, 'ano', w, end=.0142, tip=.0022, pins=(7, .0790, 19)); x = X[-1] - .0009
    for lv, m in (('0', 22), ('1', 11)): p.fix(D.turn([(R[2] - .0060, X[1] + .0006), (.0400, X[1] - .0024), (.0240, X[1] - .0050), (.0174, X[1] - .0050)], m), 'cassette', int(lv)); p.put(D.turn([(.0214, X[0] + .0008), (.0206, X[0] + .0026), (.0174, X[0] + .0026)], m), 'ano', lv, k=.5)
    return D.lock(p, x, .0168, .0128)


def pod():
    """Telsiz kumanda (sağ, gidonun solunda örülür gibi: +x dışa, +z ileri aşağı): kelepçe, kısa kol, üstünde iki düğme olan küçük kutu. Tel yoktur."""
    p = D.Kit('pod', 1.2, (1., 1.2)); bore = S.cyl((-.03, 0, 0), (.03, 0, 0), .01115); g = S.union(S.cyl((-.0046, 0, 0), (.0046, 0, 0), .0142, round_=.0010), S.box((-.0020, -.0130, .0060), (.0044, .0060, .0060), None, .0020), S.box((-.0080, -.0205, .0110), (.0150, .0052, .0105), None, .0038), k=.0040)
    p.put(M.solid(S.cut(g, bore, k=.0004), .0008), 'plastic')
    for x, y, z, r in ((-.0150, -.0262, .0095, .0056), (-.0020, -.0262, .0125, .0056)): p.put(M.solid(S.ellipsoid((x, y, z), (r, .0030, r * 1.05)), .0008), 'lever', '012')
    p.put(M.bolt((0, .0010, -.0142), (0, 0, -1.), .0030, h=.0020, hexr=.0014, kind='cap', seg=12), 'steel', '01'); p.put(M.rod((-.0190, -.0170, .0020), (-.0190, -.0170, -.0002), .0011, seg=8), 'label', '0'); return p


YAZI = [('boks', 'BOKS', 'rox', .0088)]
YAZI_ST = [('gxdh', 'GXE DH', 'dar'), ('gxdh', 'XO DH', 'dar'), ('eagle', 'GXE', 'dar'), ('eagle', 'XO', 'dar'), ('eagle', 'XXO', 'dar'), ('trans', 'GXE', 'dar'), ('trans', 'XXO', 'dar'), ('saynt', 'SAYNT', 'rox'), ('saynt', 'ZEEZ', 'rox'), ('saynt', 'TRQ', 'exo'), ('deora', 'DEORA', 'rox'), ('deora', 'SLK', 'rox'), ('deora', 'XD', 'rox'), ('deora', 'XDR', 'rox')]
LOOK = {**D.LOOK, 'crank': ('#33363b', .34, .75, 0), 'lever': ('#c9ccd0', .3, .9, 0), 'post': ('#1a1b1e', .38, .65, 0), 'label': ('#e9e6dc', .45, 0, 0)}
GROUND = None


def META():
    """hose: kablonun aktarıcıya girdiği yer ve dışarı yönü. jock: makaraların dingile göre yeri ve dişleri (src/models/drive-kit.js ile aynı olmalı)."""
    out = {'gergi': {'jock': [list(GERGI['J0']), list(GERGI['J1'])], 'teeth': list(GERGI['T'])}}
    for k, m in MECH.items(): q, d = D.stop_at(m); out[k] = {'hose': [F.vec(q + d * .0122), F.vec(d)], 'jock': [list(m['J0']), list(m['J1'])], 'teeth': list(m['T'])}
    for k, m in ST.ST.items(): out[k] = {'jock': [list(m['J0']), list(m['J1'])], 'teeth': list(m['T']), 'pivot': list(m['C'])}
    for k in ST.DURAK: q, d = ST.durak(k); out[k]['hose'] = [F.vec(q + d * .0122), F.vec(d)]
    return out


def OCCLUDERS(P):
    """Gövde ile kafes birbirini gölgeler; yazı gövdenin üstünde durduğu için kendi başına gölgelenmez."""
    out = {n: [p] for n, p in P.items()}
    for k in [*MECH, *ST.ST, 'gergi']:
        for a, b in (('.body', '.cage'), ('.cage', '.body')):
            if k + a in P and k + b in P: out[k + a].append(P[k + b])
    return {n: bake.Occluder(q) for n, q in out.items()}


PARTS = {**ST.PARTS, **{f'{n}.{t}': (lambda n=n, t=t, f=f: ST.yaz(n, t, f, freze)) for n, t, f in YAZI_ST}, **{f'{k}.{q}': (lambda k=k, q=q: govde(k) if q == 'body' else kafes(k)) for k in MECH for q in ('body', 'cage')}, 'gergi.body': gergi, 'gergi.cage': lambda: kafes('gergi'), **{f'{n}.{t}': (lambda a=(n, t, f, h): yaz(*a)) for n, t, f, h in YAZI}, 'cass_9g': cass_9g, 'pod': pod}
BAKE = {'reach': .07}  # küçük parça: gölge 7 cm'den uzağa bakmaz
