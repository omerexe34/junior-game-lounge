"""Telsiz arka aktarıcı (mech_tel): kulağı dingilin üstünde, iri dövme baklası çapraz iner, arkasında takma pili durur; kablosu yoktur.
Kafesi ve makaraları parts/drive.py kurar. Çerçeve oradakiyle aynıdır: başlangıç dingil, x = 0 zincir düzlemi, −x dışarı."""
import numpy as np
import shapely
from jf import bake, frame as F, mesh as M, sdf as S
from parts import drive as D

J0, J1 = (-.117, .044), (-.212, .003); X3 = D.X3
D.MECH['mech_tel'] = dict(J0=J0, J1=J1, T=13, drum=.0190, cover='ano')
c = lambda y, z, r: (X3(0, (y, z)), r)


def body():
    """Dingil kulağı, dış bakla (geniş düz yanak, iki kırımlı), iç bakla, kafesin döndüğü iri kavrama, pil."""
    p = D.Kit('mech_tel.body', 1.6, (1.0, 1.25))
    lug = S.slab(F.soften(F.hull2([c(0, 0, .0165), c(-.030, -.012, .0125)]).union(F.hull2([c(-.030, -.012, .0125), c(-.050, -.010, .0140)])), .004), -.0395, -.0325, .0022)
    band = F.soften(F.chain2([c(-.040, -.020, .0150), c(-.062, -.004, .0175), c(-.090, .022, .0170), c(*J0, .0205)]), .010)
    top = shapely.Polygon([(-.046, -.030), (-.030, -.010), (-.100, .058), (-.128, .040)])
    face = S.union(S.slab(band, -.0440, -.0240, .0040), S.slab(band.buffer(-.0065), -.0478, -.0300, .0030), k=.0020)
    cep = [F.hull2([c(-.060, -.004, .0048), c(-.084, .017, .0052)])]
    face = S.cut(face, *[S.slab(q, -.0600, -.0462, .0010) for q in cep], S.cyl(X3(-.06, (-.044, -.018)), X3(-.0452, (-.044, -.018)), .0066, round_=.0004), k=.0008)
    slope = lambda y, z: .0125 * np.clip((-.050 - (y)) / .055, 0, 1)  # bakla kafese doğru içeri iner
    p.put(M.solid(F.warp_x(face, slope, pad=.016), .0008), 'ano'); p.put(M.solid(lug, .0008), 'ano')
    inn = S.slab(F.soften(F.chain2([c(-.036, -.006, .0100), c(-.066, .016, .0085), c(J0[0] + .010, J0[1] - .002, .0110)]), .006), -.0290, -.0215, .0018); p.put(M.solid(F.warp_x(inn, slope, pad=.016), .0009), 'plastic', '012')
    p.put(M.solid(S.cyl(X3(-.0330, J0), X3(-.0086, J0), .0188, round_=.0018), .0010), 'plastic')
    for q, r in (((-.044, -.018), .0058), (J0, .0086)): x = -.0452 + (.0125 if q is J0 else 0); p.put(M.lathe([(r, -.001), (r, .0006), (r - .0010, .0014), (r * .45, .0014), (r * .45, .0004), (0, .0004)], X3(x - (.0022 if q is J0 else 0), q), -D.UX, 22), 'alloy' if q is J0 else 'steel', '012')
    e, f = M.unit(np.array([0, -.62, .78])), M.unit(np.array([0, .78, .62])); q = X3(-.0350, (-.0600, -.0360)); R = np.stack([D.UX, e, f])  # pil: baklanın arkasına takılır
    p.put(M.solid(S.box(q, (.0118, .0215, .0125), R, .0030), .0010), 'plastic'); p.put(M.solid(S.box(q + f * .0135, (.0104, .0175, .0022), R, .0010), .0010), 'ano', '01'); p.put(M.rod(q + [-.0116, 0, 0] + e * .012, q + [-.0123, 0, 0] + e * .012, .0024, seg=12), 'alloy', '01')
    p.put(M.bolt(X3(-.0392, (0, 0)), -D.UX, .0096, h=.0022, hexr=.0040, kind='flat', seg=22), 'steel', '012'); return p


PARTS = {'mech_tel.body': body, 'mech_tel.cage': lambda: D.mech_cage('mech_tel')}
def OCCLUDERS(P): return {n: bake.Occluder(list(P.values())) for n in P}
VIEWS = {'sag': ((-.75, .1, .12), (0, -.09, 0), 24), 'ic': ((.75, .15, -.3), (0, -.09, 0), 24)}
