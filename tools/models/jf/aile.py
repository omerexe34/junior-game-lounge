"""Marzano, Manitoba ve Sunrise tek taçlılarının ortak kuruluşu: jf/foto.py'nin torna bacağı, şerit köprüsü ve dövme tacı üstüne ağız dudağı, ayak, kısa fren kulakları, iç boru işaretleri.
Boylar bacağın ağzından (S0), z'ler bacak ekseninden, x'ler ortadan ölçülür. Bacağın biçimi (prof), köprüsü (bands), ayağı ve tacı her ailede başkadır."""

import numpy as np
import shapely
from .catal import *
from .catal import F, M, S
from . import serit
from .dokum import Cast, LEVEL
from .foto import *

TAKOZ = 0.0180  # alttaki kulakla kaliper arasındaki siyah ara parçanın boyu (203 mm disk için, gerçek çatallardaki gibi)


def yay(d, q, section, soft=0.0050, bevel=0.0009, **k):
    """Köprü şeridi. q satırı: dış x, dış y, iç x, iç y (ağızdan), ön z, arka z (bacak ekseninden), kesitin sütunları, 15. sütun geriye eğim."""
    q = np.array(q, float)
    q[:, [1, 3]] += d.S0
    q[:, 4:6] += d.Z
    return serit.bridge(q, section, soft=soft, bevel=bevel, **k)


def agiz(prof, S0, R, h=0.0100, k=0.0050):
    """Bacağın ağzındaki dönük dudak: R keçenin dışından 1 mm geniştir, boyanın kenarı her düzeyde keçeden açıkta ve düzgün kalır. h: boyu, k: omzunun boyu."""
    return prof + [(prof[-1][0] + 0.0002, S0 - h - k), (R - 0.0010, S0 - h - 0.0010), (R, S0 - h + 0.0004), (R, S0 - 0.0010)]


def iki(f):
    """x > 0 yanındaki ayağın eşi."""
    return S.S(lambda v: f(v * [-1, 1, 1]), [-f.hi[0], f.lo[1], f.lo[2]], [-f.lo[0], f.hi[1], f.hi[2]])


def ayak(d, x0, x1, r=0.0158, low=(-0.0040, 0.006, 0.0115), high=(0.0480, 0.0010, 0.0095), edge=0.0034, soft=0.018, kulak=None):
    """Bir bacağın ayağı: dingil yuvası ve bacağa çıkan perde. low, high: perdenin iki merkezi (y, bacak ekseninden z, yarıçap); kulak: alttaki sıkma çenesinin boyu."""
    f = boot((0, d.rake, r), (low[0], d.Z + low[1], low[2]), (high[0], d.Z + high[1], high[2]), x0, x1, edge, soft)
    if kulak:
        f = S.union(f, prism(F.hull2([((0, -0.0040, d.rake), r * 0.80), ((0, -kulak, d.rake + 0.0010), 0.0074)]), x0 + 0.0010, x1 - 0.0024, 'x', 0.0026), k=0.004)
    return f


def kulak(d, r=0.0078, leg=(0.0030, 0.0040, 0.0092), up=(-0.0040, 0.0040, 0.0108)):
    """Fren kulakları: bacağın arkasından yatay çıkan iki ayrı kısa ayak, aralarında bağ yok. leg, up: ayağın bacaktaki kökü (yüksekliğinin kayması, z, yarıçap). -> (katı, delikler)"""
    x = d.cx
    out = []
    for e, w, deep in ((1, leg, TAKOZ + 0.0040), (-1, up, 0.0105)):
        a = d.post(e, deep - 0.0040)
        kok = [((0, a[1] + w[0], w[1]), w[2])] + ([((0, a[1] + 0.0200, w[1]), 0.0060)] if e > 0 else [])  # alttaki kökü yukarı doğru dolgun: bacaktan tek parça çıkar
        out.append(prism(F.hull2([(a, r - 0.0004), *kok]), x - r + 0.0010, d.X - 0.004, 'x', 0.0026))
        out.append(S.cyl(d.post(e, deep + 0.0020), d.post(e, TAKOZ if e > 0 else 0), r, round_=0.0009))
    flat = S.box((x - 0.0070 + 0.05, 0.05, 0), (0.05, 0.2, 0.2))  # diske bakan yan düz: dönen perçinlere 1.3 mm kalır
    return S.inter(S.union(*out, k=0.004), flat, k=0.0008), [S.cyl(d.post(-1, 0.014), d.post(-1, -0.01), 0.0026)]


def takoz(p, d, r=0.0076):
    """Alt kulakla kaliper arasındaki siyah ara parça."""
    a, b = d.post(1, TAKOZ + 0.0008), d.post(1)
    n = M.unit(b - a)
    L = TAKOZ + 0.0008
    q = [(r, 0), (r, L - 0.0008), (r - 0.0008, L), (0.0030, L), (0.0030, L - 0.004), (0, L - 0.004)]
    swap(p, M.lathe(q, a, n, 26, crease=30), peg(a, b, r, 9), 'cap')


def isaret(p, d, marka, renk='steel', h=0.0030, ang=-48, halka_=0.052, halka_renk='knobB', cizgi=3):
    """İç borularda yuvanın altındaki marka ve yol çizgileri, sağda (süspansiyon ayarının yanında) yol halkası."""
    for e in (1, -1):
        boru_yazi(p, marka, h, d.X, d.low - 0.0135, e * ang, d.r + 0.00025, d.Z, renk, e)
        for i in range(cizgi):
            cizik(p, d, d.low - 0.0050 - 0.0022 * i, ang, 26 - 6 * i, 0.0005, renk, e)
    halka(p, d, -d.X, d.low - halka_, 0.0011, halka_renk, 0.0016)


def bacak(d, prof, dip, bands, feet, hole, cuts=(), extra=(), print_=0.022, **k):
    """Alt bacağın gövdesi. feet: (sağ, sol) ayak ya da ikisi için tek katı."""
    p = Cast(d.id + '.lowers')
    post, holes = kulak(d)
    a, b = feet if isinstance(feet, tuple) else (iki(feet), feet)
    govde(p, d, prof, dip, bands, [S.union(a, b, k=0.0001), post], [delik(d, hole), *holes, *cuts], extra, print_=print_, **{'root': 0.022, 'join': 0.0050, 'foot': 0.009, **k})
    wiper(p, d)
    takoz(p, d)
    return p
