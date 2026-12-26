"""Açık başlıklar: mahalle (yuvarlak kaykay kaskı, kısa kenarlı), onsoz (yuvarlak, petekli, geniş delikli), hiz (köşeli, arkası raflı) ve üstlerinden geçen gözlük kayışları. Hepsi 'head' kemiğine bağlı (docs/MODELLER.md "Kask"; ortak araç: gear/kabuk.py).
Oturuş: ön kenar kaşın iki parmak üstünde (y 1.690; kaş 1.657), kenar şakağı ve enseyi örter, kulağın 1 cm üstünden geçer; kayışlar kulağın altında V olur, çenenin altından geçer; ensede sıkma kadranı.
bere (katlı örgü) ve kep (altı parçalı şapka): Bas haritasından (θ: 0 ön, + sürücünün solu; φ: yükseliş) okunan saçlı deri + pay.
Kare (0..1), JS: src/models/gear/kaskyarim.js. Kasklar: yan resim dairesi, yazı kareleri, siperlik (kabuk.py). kep: üstte tepe (θ boyuna, ön ortada), sol altta siperlik. bere: örgü, yalnız etiket kareden. Kayış hepsinde K.KAYIS."""
import numpy as np
import shapely
from scipy.ndimage import gaussian_filter, map_coordinates
from jf import body as B, fast, mesh as M, sdf as S
from gear import kabuk as K, yuz
from gear.gozluk import KH, KULAK
from gear.kask import PETEK, SIPER as SPR, VIEWS, YAZI, vida, yazilar
from jf.soft import SPart

OV = K.oval
YOL = [(-.10, 1.6790), (-.055, 1.6850), (-.005, 1.6870), (.035, 1.6780), (.072, 1.6600), (.105, 1.6435)]  # gözlük kayışı şakakta kenarı aşar, arkada kabuğun ortasından geçer
pet = lambda L, dep=.012, r=.0032, **o: [dict(p=[(g, q)], r=r, dep=dep, taban='petek', kare=PETEK, lv=1, duvar='shellC', pah=.0018, **o) for g, q in L]
kara = lambda L, dep=.012, r=.0030, **o: [dict(p=[(g, q)], r=r, dep=dep, pah=.0018, lv=1, **o) for g, q in L]
ONSOZ = dict(kayis=YOL,
    govde=dict(profil=[(.1430, 1.6000), (.1560, 1.6300), (.1650, 1.6600), (.1680, 1.6860), (.1645, 1.7080), (.1520, 1.7300), (.1300, 1.7500), (.0980, 1.7660), (.0600, 1.7745), (.0200, 1.7755), (-.0170, 1.7680), (-.0500, 1.7510), (-.0760, 1.7240), (-.0910, 1.6900), (-.0960, 1.6550), (-.0930, 1.6240), (-.0840, 1.5960), (-.0700, 1.5700)],
               yan=[(.0880, 1.5800), (.0980, 1.6080), (.1050, 1.6350), (.1080, 1.6620), (.1065, 1.6900), (.1000, 1.7170), (.0870, 1.7400), (.0660, 1.7590), (.0380, 1.7715), (0, 1.7760)], on=[(-20, 2.2), (15, 2.35), (40, 2.2)], arka=2.18, yum=2.0),
    etek=[(.185, 1.6920), (.150, 1.6895), (.115, 1.6800), (.075, 1.6680), (.040, 1.6580), (.018, 1.6460), (-.004, 1.6260), (-.030, 1.6090), (-.060, 1.6005), (-.110, 1.5970)],
    bolge=[dict(p=[('arka', [(0, 1.5700), (.0500, 1.5750)]), ('yan', [(-.0300, 1.5800), (.0250, 1.6350), (.0640, 1.6600), (.0350, 1.6700), (.0050, 1.6580), (-.0250, 1.6410), (-.0600, 1.6310)]), ('arka', [(.0650, 1.6290), (.0300, 1.6270), (0, 1.6270)])], r=.002, h=-.0024, w=.0040, mat='shellC'),
           dict(p=[('on', [(0, 1.7010), (.0400, 1.6980)]), ('yan', [(.1330, 1.6960), (.0950, 1.6900), (.0600, 1.6860), (.0200, 1.6830), (-.0300, 1.6760), (-.0700, 1.6720)]), ('arka', [(.0450, 1.6690), (0, 1.6680)])], r=.002, h=.0030, w=.0044, mat='shell'),
           dict(p=[('ust', [(.0290, .1280), (.0370, .1240), (.0400, .0500), (.0330, -.0100), (.0290, -.0700), (.0235, -.0700), (.0270, -.0100), (.0330, .0500)])], r=.001, mat='shellB', son=2)],
    delik=pet([('ust', [(.0065, .1240), (.0215, .1220), (.0225, .0560), (.0090, .0490)]), ('ust', [(.0095, .0360), (.0225, .0420), (.0190, -.0310), (.0090, -.0400)]), ('ust', [(.0470, .1060), (.0630, .0930), (.0640, .0420), (.0490, .0330)]), ('ust', [(.0480, .0190), (.0620, .0270), (.0520, -.0290), (.0400, -.0400)]), ('arka', [(.0090, 1.7230), (.0250, 1.7200), (.0290, 1.6870), (.0120, 1.6850)])])
        + pet([('on', [(.0070, 1.7060), (.0270, 1.7055), (.0290, 1.7200), (.0090, 1.7215)]), ('on', [(.0390, 1.7045), (.0620, 1.6990), (.0660, 1.7110), (.0430, 1.7185)]), ('yan', [(.0900, 1.7180), (.0420, 1.7120), (.0310, 1.7230), (.0800, 1.7310)]), ('yan', [(.0200, 1.7110), (-.0260, 1.7060), (-.0370, 1.7190), (.0100, 1.7220)]), ('yan', [(-.0380, 1.7000), (-.0690, 1.6930), (-.0640, 1.6810), (-.0350, 1.6870)])], .010)
        + kara([('arka', [(.0140, 1.6200), (.0420, 1.6230), (.0390, 1.6090), (.0160, 1.6060)])], .010),
    yazi=[dict(c=(-.600, .022), aci=0, en=.080, boy=.0200, kare=YAZI[0], mat='shell')],
    siper=dict(z0=.106, dis=[(0, .2080), (14, .2065), (28, .1990), (39, .1840), (46, .1650), (53, .1440), (63, .1230), (72, .1060), (76, .0930), (71, .0880), (62, .1000), (50, .1170), (32, .1300), (14, .1360), (0, .1375)],
        sirt=.0014, kiris=[([(.05, 16), (.27, 13)], .0020), ([(.05, 34), (.27, 27)], .0002)], kenar=-.0004, hz=.128, yuk=[(.06, 0), (.106, 0), (.122, -.0040), (.137, -.0098), (.155, -.0150), (.18, -.0205), (.21, -.0275)], yas=[(.09, 1), (.13, .96), (.17, .86), (.21, .78)], gen=[(.09, 1), (.12, .985), (.15, .945), (.18, .90), (.21, .85)], mat='shell',
        bolge=[dict(p=[(0, .230), (14.6, .230), (16, .130), (0, .130)], mat='shellB')], vida=[(71, .0975, .0056, False)]))
HIZ = dict(kayis=YOL,
    govde=dict(profil=[(.1420, 1.6000), (.1555, 1.6300), (.1650, 1.6600), (.1690, 1.6870), (.1660, 1.7090), (.1540, 1.7320), (.1310, 1.7535), (.0980, 1.7700), (.0600, 1.7785), (.0200, 1.7790), (-.0180, 1.7715), (-.0540, 1.7540), (-.0830, 1.7270), (-.0990, 1.6950), (-.1010, 1.6600), (-.0940, 1.6280), (-.0850, 1.6000), (-.0700, 1.5700)],
               yan=[(.0880, 1.5800), (.0985, 1.6080), (.1055, 1.6350), (.1085, 1.6620), (.1070, 1.6900), (.0995, 1.7180), (.0860, 1.7425), (.0650, 1.7620), (.0370, 1.7745), (0, 1.7795)], on=[(-20, 2.2), (15, 2.4), (40, 2.3)], arka=[(-40, 2.2), (0, 2.35), (40, 2.3)], yum=1.6),
    etek=[(.185, 1.6920), (.150, 1.6895), (.115, 1.6790), (.080, 1.6660), (.045, 1.6575), (.022, 1.6480), (.000, 1.6270), (-.028, 1.6080), (-.060, 1.5990), (-.110, 1.5950)],
    bolge=[dict(p=[('arka', [(0, 1.5700), (.0500, 1.5750)]), ('yan', [(-.0300, 1.5800), (.0300, 1.6350), (.0720, 1.6580), (.0360, 1.6760), (.0050, 1.6610), (-.0300, 1.6390), (-.0600, 1.6310)]), ('arka', [(.0680, 1.6290), (.0350, 1.6240), (0, 1.6240)])], r=.001, h=-.0030, w=.0034, mat='shellC'),
           dict(p=[('on', [(0, 1.7300), (.0230, 1.7290)]), ('ust', [(.0250, .1200), (.0330, .0600), (.0360, 0), (.0300, -.0500)]), ('arka', [(.0330, 1.7250), (.0440, 1.7000), (.0300, 1.6870), (0, 1.6840)])], r=.002, h=.0036, w=.0044, mat='shell'),
           dict(p=[('yan', [(.1230, 1.7060), (.0860, 1.7300), (.0300, 1.7420), (-.0230, 1.7390), (-.0640, 1.7210), (-.0830, 1.6980), (-.0520, 1.6880), (.0100, 1.6930), (.0700, 1.6935)])], r=.002, h=.0032, w=.0036, mat='shell'),
           dict(p=[('yan', [(.1150, 1.6930), (.0700, 1.6890), (.0250, 1.6890), (-.0250, 1.6830), (-.0780, 1.6830), (-.0560, 1.6720), (-.0150, 1.6660), (.0230, 1.6790), (.0650, 1.6760)])], r=.001, h=.0028, w=.0040, mat='shellB')],
    delik=kara([('ust', [(.0070, .1200), (.0190, .1190), (.0225, .0620), (.0090, .0560)]), ('ust', [(.0090, .0420), (.0230, .0490), (.0240, -.0120), (.0100, -.0230)]), ('arka', [(.0090, 1.7310), (.0240, 1.7280), (.0300, 1.7010), (.0120, 1.6970)])], .014, lvv=1)
        + kara([('ust', [(.0440, .1080), (.0590, .0960), (.0640, .0380), (.0500, .0300)]), ('ust', [(.0520, .0140), (.0650, .0220), (.0580, -.0330), (.0470, -.0440)]), ('on', [(.0060, 1.7050), (.0270, 1.7045), (.0310, 1.7195), (.0090, 1.7210)]), ('on', [(.0400, 1.7040), (.0660, 1.6975), (.0650, 1.7090), (.0430, 1.7180)]), ('yan', [(.0900, 1.7060), (.0420, 1.6980), (.0300, 1.7090), (.0800, 1.7190)]), ('yan', [(.0180, 1.6990), (-.0330, 1.6950), (-.0440, 1.7070), (.0070, 1.7110)]), ('arka', [(.0130, 1.6480), (.0450, 1.6560), (.0400, 1.6350), (.0160, 1.6310)])], .012),
    yazi=[dict(c=(-.150, .388), aci=2, en=.066, boy=.0165, kare=YAZI[0], mat='shell'), dict(c=(-.475, .040), aci=-5, en=.050, boy=.0180, kare=YAZI[1], mat='shell')],
    siper=dict(z0=.104, dis=[(0, .2230), (12, .2225), (25, .2170), (35, .2030), (40, .1820), (46, .1580), (56, .1310), (67, .1110), (75, .0960), (79, .0830), (74, .0770), (64, .0900), (50, .1120), (32, .1270), (14, .1330), (0, .1345)],
        sirt=.0042, kiris=[([(.05, 8), (.27, 6.5)], .0030), ([(.05, 13.5), (.27, 11)], -.0014), ([(.05, 31), (.27, 26)], -.0014), ([(.05, 38), (.27, 31)], .0030)], kenar=0, hz=.124, yuk=[(.06, 0), (.104, 0), (.120, -.0040), (.134, -.0090), (.155, -.0125), (.18, -.0145), (.225, -.0170)], yas=[(.09, 1), (.13, .95), (.17, .82), (.225, .72)], gen=[(.09, 1), (.12, .985), (.15, .95), (.18, .92), (.225, .88)], mat='shell',
        bolge=[dict(p=[(11.5, .240), (26, .240), (28.5, .180), (30, .130), (13.5, .130)], mat='shellC')], delik=[[(14.5, .1720), (25.0, .1680), (25.8, .1480), (15.0, .1500)]], vida=[(73, .0880, .0066, False), (0, .1500, .0052, True)]))
MAHALLE = dict(kayis=YOL, pay=[.4, .8, (.4, .5), (.9, .6)],
    govde=dict(profil=[(.1400, 1.6000), (.1540, 1.6300), (.1640, 1.6600), (.1680, 1.6860), (.1650, 1.7090), (.1530, 1.7310), (.1310, 1.7520), (.0990, 1.7680), (.0610, 1.7765), (.0210, 1.7770), (-.0170, 1.7695), (-.0510, 1.7520), (-.0780, 1.7250), (-.0940, 1.6910), (-.0990, 1.6550), (-.0960, 1.6240), (-.0880, 1.5960), (-.0740, 1.5700)],
               yan=[(.0930, 1.5800), (.1020, 1.6080), (.1080, 1.6350), (.1100, 1.6620), (.1085, 1.6900), (.1020, 1.7170), (.0890, 1.7410), (.0675, 1.7605), (.0385, 1.7730), (0, 1.7775)], on=2.2, arka=2.12, yum=2.5),
    etek=[(.185, 1.6880), (.150, 1.6860), (.110, 1.6790), (.075, 1.6705), (.040, 1.6600), (.015, 1.6480), (-.010, 1.6310), (-.040, 1.6170), (-.070, 1.6100), (-.110, 1.6070)],
    bolge=[dict(p=[('on', [(0, 1.7290), (.0450, 1.7240)]), ('yan', [(.1200, 1.7060), (.0700, 1.6980), (.0200, 1.6900), (-.0300, 1.6780), (-.0700, 1.6680)]), ('arka', [(.0550, 1.6630), (0, 1.6600)])], r=.001, mat='shell'),
           dict(p=[('ust', [(.0085, .1500), (.0145, .1500), (.0145, .0500), (.0145, -.0900), (.0085, -.0900), (.0085, .0500)])], r=0, mat='shellB', son=2)],
    delik=kara([('on', OV(.0330, 1.7200, .0280, .0110, -6)), ('ust', OV(.0330, .0800, .0330, .0135, 82)), ('ust', OV(.0350, .0220, .0330, .0135, 92)), ('ust', OV(.0310, -.0300, .0300, .0125, 104)), ('arka', OV(.0320, 1.6950, .0290, .0115, 80))], .013, 0),
    yazi=[dict(c=(-.200, .190), aci=-1, en=.100, boy=.025, kare=YAZI[0], mat='shell')],
    siper=dict(z0=.108, ac=.0012, dis=[(0, .1945), (14, .1935), (28, .1875), (40, .1755), (49, .1590), (57, .1410), (65, .1240), (71.5, .1100), (74, .1000), (69, .0945), (60, .1050), (48, .1230), (32, .1350), (14, .1405), (0, .1420)],
        sirt=.0008, kiris=[([(.05, 30), (.27, 25)], 0)], kenar=0, hz=.130, yuk=[(.06, 0), (.108, 0), (.122, -.0042), (.140, -.0122), (.155, -.0175), (.18, -.0245), (.20, -.0300)], yas=[(.09, 1), (.13, .97), (.17, .88), (.20, .82)], gen=[(.09, 1), (.12, .985), (.15, .94), (.18, .89), (.20, .85)], mat='shellB', kal=.0036, vida=[(68.5, .1025, .0050, False)]))
MODEL = {'mahalle': MAHALLE, 'onsoz': ONSOZ, 'hiz': HIZ}
YAKIN = dict(duzey=1, adim=.0105, ic=.024, bend=5, ag=.0080, dudak=(0, 90)); ORTA = dict(duzey=2, adim=.022, ic=.040, bend=11, ag=.011, dudak=(0,)); UZAK = dict(duzey=3, adim=.034, ic=.060, bend=0, ag=.016, dudak=(0,), basamak=False)


def kalip(o): return K.Kalip(K.Govde(**o['govde']), o['bolge'], o['delik'], o.get('yazi', ()), None, o['etek'])
def kask(H, ad):
    o = MODEL[ad]; s = kalip(o); p = SPart(ad, H.rig); p.opt = {'ilk': 1, 'scale': o.get('pay', [1, (1.5, 1), (.45, .4), (1.2, .6)]), 'floor': .06, 'floors': K.TABAN, 'calm': 2, 'dikissiz': True, 'alone': True, 'own': True}; Kf = yuz.Kafa(yuz.biciml(H)); f = None
    for i, (keep, lv) in enumerate(((1, YAKIN), (7, ORTA), (5, UZAK))):
        _, (E, En) = s.kur(p, keep, lv); K.dudak(p, E, En, Kf, keep, i)
        if o.get('siper'): f = K.siperlik(p, s, o['siper'], keep, (.014, .028, .060)[i], (.022, .045, .1)[i], kat=(2, 1, 1)[i])
    if f: vida(p, f, s, o['siper'])
    K.cene_kayisi(p, Kf); K.kadran(p, Kf); return p


# ---------------------------------------------------------------- bere ve kep
O, sm = np.array([0, 1.655, .043]), K.sm
TEPE, SIPER, ETIKET = (.004, .470, .992, .526), (.004, .004, .455, .390), (.55, .10, .20, .10)  # kepin açılmış tepesi, siperliği; berenin etiketi
SPX, SPZ = .100, (.075, .245)  # siperlik karesinin kapsadığı alan (±x, z)
SIP = [(-.0700, .095), (-.0720, .126), (-.0675, .160), (-.0500, .1930), (-.0260, .2095), (0, .2140), (.0260, .2095), (.0500, .1930), (.0675, .160), (.0720, .126), (.0700, .095)]


class Bas:
    """Saçlı derinin yarıçap haritası (ense çukuru yumuşatılmış; kulak dışarıda)."""
    def __init__(self, Kf):
        self.th = np.linspace(-np.pi, np.pi, 97)[:-1]; self.ph = np.radians(np.linspace(-56, 90, 60)); from gear.koruma import rays, far_hit, fill; I = rays(*Kf.ten); G = np.array([fill(far_hit(I, np.tile(O, (96, 1)), self.d(self.th, np.full(96, p)), .15)) for p in self.ph])
        md = ['nearest', 'wrap']; G = np.maximum(G, gaussian_filter(G, [2, 2.5], mode=md)); self.G = gaussian_filter(G, [1.6, 1.8], mode=md); self.G[-1] = self.G[-1].mean()
    @staticmethod
    def d(t, p): return np.stack([np.cos(p) * np.sin(t), np.sin(p), np.cos(p) * np.cos(t)], 1)
    def r(self, t, p): return map_coordinates(self.G, [np.clip((np.asarray(p) - self.ph[0]) / (self.ph[1] - self.ph[0]), 0, 59), ((np.asarray(t) + np.pi) / (2 * np.pi) * 96) % 96], order=1, mode='grid-wrap')
    def P(self, t, p, off): t, p = np.asarray(t, float), np.asarray(p, float); return O + self.d(t, p) * (self.r(t, p) + off)[:, None]
    def edge(self, t, y, off):
        """Verilen yükseklikteki kenarın yükseliş açısı."""
        p = np.zeros(len(t))
        for _ in range(12): p = np.arcsin(np.clip((y - O[1]) / (self.r(t, p) + off), -.9, .9))
        return p


def izgara(G, closed=True, uv=None):
    """(m sıra × n sütun) nokta ızgarası -> ağ (kapalıysa sütunlar başa döner, dikişte uv için köşe çiftlenir), uv."""
    if closed: G = np.concatenate([G, G[:, :1]], 1)
    m, n = G.shape[:2]; I = np.arange(m * n).reshape(m, n); T = np.concatenate([np.stack([I[:-1, :-1], I[:-1, 1:], I[1:, 1:]], -1).reshape(-1, 3), np.stack([I[:-1, :-1], I[1:, 1:], I[1:, :-1]], -1).reshape(-1, 3)]); V = G.reshape(-1, 3); a = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); T = T[a > 1e-11]
    Q = np.round(V * 1e6).astype(np.int64); _, i, inv = np.unique(Q, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); N = B.normals(V[i], inv[T])[inv]; return (V, N, T), None if uv is None else np.asarray(uv).reshape(-1, 2)
def disa(m, c=O): v, n, t = m; return m if np.sign(((v - c) * n).sum(1).mean()) > 0 else (v, -n, t[:, ::-1])
def cevre(t, on, yan, arka): a = np.abs(t); return gaussian_filter(np.interp(a, [0, .75, 1.45, 2.1, np.pi], [on, on - (on - yan) * .42, yan, yan - (yan - arka) * .72, arka]), 5, mode='wrap')


def bere(H):
    """Katlı örgü bere: alında saç sınırının altında, kulakların üst yarısını örter, ensede iner; tepede hafif bol."""
    S0 = Bas(yuz.Kafa(yuz.biciml(H))); p = SPart('bere', H.rig); p.opt = {'ilk': 1, 'scale': [.6, 1.0, .8, .8], 'floor': .34, 'calm': 2, 'alone': True}; R0 = .095; cuff = .054
    for keep, n, prof, ss in ((1, 72, [(.018, .0014), (.002, .0020), (-.0014, .0048), (-.0006, .0086), (.0040, .0108), (.018, .0116), (.036, .0118), (.0505, .0112), (.0545, .0094), (.0550, .0062)], [.0480, .0590, .0650, .0650, .0720, .0720, .0780, .0780, .0850, .0850, .0950, .1060, .1170, .1270, .1350, .1400]),
                              (7, 30, [(.004, .0020), (-.0010, .0070), (.0060, .0112), (.0480, .0116), (.0550, .0066)], [.0500, .0650, .0650, .0720, .0720, .0780, .0780, .0850, .0850, .1050, .1250, .1400]), (5, 16, [(0, .0060), (.012, .0120), (.0500, .0120)], [.0480, .0900, .1150, .1400])):
        t = np.linspace(-np.pi, np.pi, n + 1)[:-1]; pe = S0.edge(t, np.interp(t, *(lambda u: (u, cevre(u, 1.6880, 1.6420, 1.6080)))(np.linspace(-np.pi, np.pi, 97)[:-1]), period=2 * np.pi), .008); L = .5 * np.pi * R0 * .92
        def off(q):  # gövde: arkaya doğru bollaşır, tepede büzgü
            k = sm((q - np.radians(24)) / np.radians(60)); b = .5 - .5 * np.cos(t); fold = sm((q - np.radians(52)) / np.radians(26)); return .0064 + .0125 * k + .0130 * b * np.exp(-((q - np.radians(58)) / .42) ** 2) + (.0018 * fold * np.cos(9 * t) * (1 - sm((q - np.radians(82)) / np.radians(8))) if keep == 1 else 0)
        def row(s, o): k = np.clip((s - cuff) / (L - cuff), 0, 1); q = pe + s / R0 if s < cuff else (pe + cuff / R0) * (1 - k) + np.pi / 2 * k; return S0.P(t, q, off(q) if callable(o) else o)
        uv = lambda ss: np.stack([np.tile(np.r_[t, np.pi] * R0 + .4, (len(ss), 1)), np.tile(np.asarray(ss)[:, None], (1, n + 1))], -1); add = lambda m, mat, u: p.add(disa(m), mat, keep, w='head', uv=u, flex=0)
        m, u = izgara(np.array([row(max(s, -.002), o) for s, o in prof]), uv=uv([s for s, _ in prof])); add(m, 'knit', u); ss = np.array(ss); G = np.array([row(min(s, L), off) for s in ss]); G[-1] = G[-1].mean(0); U = uv(ss)
        for a, b, mat in (((0, 3, 'knit'), (3, 5, 'knitB'), (5, 7, 'knit'), (7, 9, 'knitB'), (9, len(ss), 'knit')) if keep == 1 else ((0, 2, 'knit'), (2, 4, 'knitB'), (4, 6, 'knit'), (6, 8, 'knitB'), (8, len(ss), 'knit')) if keep == 7 else ((0, len(ss), 'knit'),)): m, u = izgara(G[a:b], uv=U[a:b]); add(m, mat, u)
        if keep == 5: continue
        T0 = np.radians(38); pt = np.interp(T0, t, pe); lift = lambda q: S0.P(T0 + q[:, 0] / R0, pt + q[:, 1] / R0, .0130); a, b, rim, q = fast.sheet(shapely.box(-.018, .016, .018, .036).buffer(-.001).buffer(.001), lift, .0012, .009 if keep == 1 else .018, 2); x, y, w, h = ETIKET  # örgü etiket
        p.add(disa(a if ((a[1] * (a[0] - O)).sum(1).mean() > 0) else b), 'label', keep, w='head', uv=np.stack([x + (q[:, 0] + .018) / .036 * w, y + (q[:, 1] - .016) / .020 * h], 1)); keep == 1 and p.add(rim, 'label', 1, w='head', uv=np.tile([x + .004, y + .004], (len(rim[0]), 1)))
    return p


def kep(H):
    """Altı parçalı şapka. alt 'ters': gözlükle giyilen ters kep; aynı ağ başın çevresinde yarım tur döner, siperlik enseye iner, alın kenarı gözlük çerçevesinin üstünde kalır.
    2. ve 3. düzey ayrı, seyrek ızgaradır: sadeleştirici alında açıkta kalan kenarı basamaklıyordu."""
    S0 = Bas(yuz.Kafa(yuz.biciml(H))); n = 96; t = np.linspace(-np.pi, np.pi, n + 1); p = SPart('kep', H.rig); p.opt = {'ilk': 1, 'scale': [1.0, 1.2, .05, .05], 'floor': .30, 'calm': 1, 'alone': True}; Poly = shapely.Polygon
    seam = lambda a: np.min([np.abs(np.arctan2(np.sin(a - s), np.cos(a - s))) for s in np.radians([0, 60, 120, 180, -120, -60])], 0)
    def off(k, a, dikis): f = np.exp(-(a / .85) ** 4); g = k * k * (3 - 2 * k); return .0060 + .0120 * g + .0135 * f * np.exp(-((k - .42) / .26) ** 2) + .0045 * (1 - f) * np.exp(-((k - .45) / .3) ** 2) - dikis * np.exp(-(seam(a) * .095 * np.cos(k * 1.45) / .0022) ** 2) * (k < .93)
    # siperlik: tepenin ön kenarından ileri uzanan, yanlara kıvrılan ince levha (kepin kendi uzayında; P düz kepin kenarından çizilir)
    a = np.radians(np.linspace(-66, 66, 45)); out = S.curve([(x, z, 0) for x, z in SIP], 60)[:, :2]; hold = {}; line = lambda c, m: np.stack([np.interp(np.linspace(0, 1, m + 1), np.linspace(0, 1, len(c)), q) for q in np.asarray(c).T], 1)
    def form(tur, on, yan, arka, egim):
        """tur: kepin başın üstünde döndüğü açı; on, yan, arka: kenarın başın önünde, yanında, arkasındaki yüksekliği; egim: siperliğin inişi. -> [(ağ, malzeme, keep, uv)]"""
        h = t + tur; c = np.array([-1, 1, -1]) if tur else np.ones(3); turn = lambda q: (q - [0, 0, O[2]]) * c + [0, 0, O[2]]; L = []
        pe = S0.edge(h[:-1], cevre(np.arctan2(np.sin(h[:-1]), np.cos(h[:-1])), on, yan, arka), .006); pe = np.r_[pe, pe[0]]; x, y, w, hh = TEPE
        for keep, ad, ks, dikis, ast in ((1, 1, np.r_[0, .012, np.linspace(.05, .93, 16), .97, 1], .0011, ((0, .0060), (-.0010, .0040), (.0006, .0020), (.024, .0012))), (7, 3, np.array([0, .15, .3, .45, .6, .75, .89, 1]), 0, ((.0015, .0050), (.024, .0012))), (5, 4, np.array([0, .24, .46, .66, .84, 1]), 0, ())):
            H_, P_, T_ = h[::ad], pe[::ad], t[::ad]; j = len(T_); G = np.array([S0.P(H_, P_ + (np.pi / 2 - P_) * k, off(k, T_, dikis)) for k in ks]); G[-1] = G[-1].mean(0); m, u = izgara(G, False, np.stack([np.tile(x + (T_ / (2 * np.pi) + .5) * w, (len(ks), 1)), np.tile((y + ks * hh)[:, None], (1, j))], -1)); N = m[1]; e = np.arange(len(ks)) * j; N[e] = N[e + j - 1] = M.unit(N[e] + N[e + j - 1])
            L += [(disa(m), 'canvas', keep, u)] + ([(disa(izgara(np.array([S0.P(H_, P_ + s / .098, o) for s, o in ast]), False)[0]), 'liner', keep, None)] if ast else []); hold.setdefault('g', G[-1][0]); top = G[-1][0]
        m = M.solid(S.ellipsoid(hold['g'] + [0, .0006, 0], (.0078, .0042, .0078)), .0020); L.append(((m[0] + top - hold['g'], *m[1:]), 'canvas', 1, np.tile([x + .02, y + hh * .5], (len(m[0]), 1))))
        ex, ey, ez = turn(S0.P(a + tur, np.interp(a, t, pe) + .004, .0044)).T; hold.setdefault('e', np.c_[ex, ez]); z0 = lambda q: np.interp(q, *hold['e'].T); x, y, w, hh = SIPER; uv = lambda q: np.stack([x + (q[:, 0] / SPX + 1) / 2 * w, y + (q[:, 1] - SPZ[0]) / (SPZ[1] - SPZ[0]) * hh], 1); kenar = lambda m: np.tile([x + w / 2, y + hh * .55], (len(m[0]), 1))
        def lift(q): X = np.clip(q[:, 0], ex[0], ex[-1]); d = np.maximum(q[:, 1] - z0(X), 0); return turn(np.stack([q[:, 0], np.interp(X, ex, ey) + .0010 - egim * d - .8 * d * d - 1.9 * q[:, 0] ** 2 * sm(d / .045), q[:, 1] + np.interp(X, ex, ez) - z0(X)], 1))
        a_, b_, rim, q = fast.sheet(Poly(np.vstack([out, hold['e'][::-1]])).buffer(0), lift, .0032, .0070, 3); up, dn = (a_, b_) if a_[1][:, 1].mean() > 0 else (b_, a_); L += [(up, 'canvas', 1, uv(q)), (dn, 'padB', 1, None), (rim, 'canvas', 1, kenar(rim))]
        for keep, m_, ds in ((7, 14, [0, .5, 1]), (5, 10, [0, 1])):
            i, o = line(hold['e'], m_), line(out, m_); Q = np.array([i + (o - i) * d for d in ds]); (V, N, T), _ = izgara(lift(Q.reshape(-1, 2)).reshape(len(ds), -1, 3), False); N, T = (N, T) if N[:, 1].mean() > 0 else (-N, T[:, ::-1]); W = [(V + s * N).reshape(len(ds), -1, 3) for s in (.0016, -.0016)]; tur_ = lambda A: np.vstack([A[:-1, 0], A[-1], A[-2::-1, -1]])
            rim = disa(izgara(np.array([tur_(A) for A in W]), False)[0]); L += [((V + .0016 * N, N, T), 'canvas', keep, uv(Q.reshape(-1, 2))), ((V - .0016 * N, -N, T[:, ::-1]), 'padB', keep, None), (rim, 'canvas', keep, kenar(rim))]
        return L
    for (m, mat, keep, uv), (q, *_) in zip(form(0, 1.6900, 1.6560, 1.6200, .10), form(np.pi, 1.6960, 1.6560, 1.6250, .10)): p.add(m, mat, keep, w='head', uv=uv, alt={'ters': q[:2]})
    return p


def kayis(H, ad):
    p = SPart(ad + '.kayis', H.rig); p.opt = {'ilk': 1, 'scale': [.3, .3, .2, .2], 'floor': .3, 'alone': True, 'own': True}
    if ad in MODEL: return K.kayis(p, kalip(MODEL[ad]).f, MODEL[ad]['kayis'], KULAK, KH, .0020)
    from gear.koruma import rays, far_hit; q = (bere if ad == 'bere' else kep)(H); v, n, t, m, k = q.arrays()[:5]; v = q.soft()[-1]['ters'][0] if ad == 'kep' else v; from jf.soft import MID; T = t[(k[t[:, 0]] == 1) & (m[t[:, 0]] != MID['label'])]; hv, ht = yuz.Kafa(yuz.biciml(H)).ten; I = rays(np.vstack([v, hv]), np.vstack([T, ht + len(v)])); a, y, e = np.radians(np.linspace(-180, 180, 181)), np.linspace(1.585, 1.735, 61), .02
    A, Y = np.meshgrid(a, y, indexing='ij'); d = np.stack([np.sin(A), 0 * A, np.cos(A)], -1).reshape(-1, 3); G = far_hit(I, np.stack([0 * A, Y, 0 * A + e], -1).reshape(-1, 3), d, .17).reshape(A.shape); G = gaussian_filter(np.maximum(G, gaussian_filter(np.nan_to_num(G, nan=.08), [1.5, 2], mode=['wrap', 'nearest'])), [1, 1.5], mode=['wrap', 'nearest'])  # siperlik yüksekte kalır: kayış altından geçer
    f = lambda P: np.hypot(P[:, 0], P[:, 2] - e) - map_coordinates(G, [(np.arctan2(P[:, 0], P[:, 2] - e) + np.pi) / (2 * np.pi) * 180, np.clip((P[:, 1] - y[0]) / (y[1] - y[0]), 0, 60)], order=1, mode='nearest')
    return K.kayis(p, f, [(-.08, 1.6620), (-.04, 1.6650), (.02, 1.6640), (.07, 1.6540), (.105, 1.6435)], KULAK, KH, .0020)
AD = [*MODEL, 'bere', 'kep']
PARTS = {**{k: (lambda H, k=k: kask(H, k)) for k in MODEL}, 'bere': bere, 'kep': kep, **{k + '.kayis': (lambda H, k=k: kayis(H, k)) for k in AD}}
KAYNAK = ('gear/kabuk.py', 'gear/kask.py', 'gear/gozluk.py', 'gear/yuz.py', 'human/yuz.npz')
def META(P): return {'ilk': 1, 'daire': K.DISK, 'r': K.RAD, 'petek': PETEK, 'siper': SPR, 'su': K.SU, 'sz': (.03, .27), 'kayis': K.KAYIS, 'yazi': yazilar(MODEL), 'uc': {k: o['siper']['dis'][0][1] for k, o in MODEL.items() if o.get('siper')}, 'sip': [[round(float(a), 4), round(float(b), 4)] for a, b in S.curve([(x, z, 0) for x, z in SIP], 40)[:, :2]], 'tepe': TEPE, 'kepsiper': SIPER, 'spx': SPX, 'spz': SPZ, 'etiket': ETIKET}
SKIN = True
