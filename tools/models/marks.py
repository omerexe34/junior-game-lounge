"""Bisiklet ve parça markalarının yazıları ile amblemleri, yol (Path2D) verisi olarak: src/models/marks.js.
Kullanım: python3 -I tools/models/marks.py <fontsource klasörü>  (npm paketleri açılmış hâlde: <klasör>/fontsource_<ad>/package/files, değişken olanlar fontsource-variable_<ad>)
Yazı tipleri açık lisanslıdır (SIL OFL 1.1; Syncopate Apache 2.0). Yalnız harf çizimleri kullanılır. Amblemler bizimdir."""
import io, json, os, sys
import numpy as np, shapely
from shapely import affinity
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'; CAP = 200
var = lambda n, w, wd, it=False: (f'fontsource-variable_{n}', f'{n}-latin-standard-{"italic" if it else "normal"}', {'wght': w, 'wdth': wd})
fix = lambda n, w, s='normal': (f'fontsource_{n}', f'{n}-latin-{w}-{s}', None)
FONT = {'dr': var('archivo', 800, 125), 'kubik': fix('unbounded', 700), 'ravine': fix('syncopate', 700), 'trax': var('saira', 900, 125), 'luz': fix('teko', 700), 'fe': fix('saira-stencil-one', 400), 'aspire': fix('outfit', 800),
        'radion': var('saira', 900, 75), 'knott': var('saira', 900, 125, True), 'rox': var('archivo', 900, 125, True), 'rokko': fix('sora', 800), 'maxima': fix('kanit', 900, 'italic'), 'swift': fix('rubik', 900, 'italic'), 'exo': fix('exo-2', 900, 'italic'), 'mont': fix('montserrat', 900), 'cond': fix('barlow-condensed', 800, 'italic')}
# anahtar: (yazı tipi, yazı, harf arası)
WORDS = {
    'monday': ('dr', 'MONDAY', 2), 'ibex': ('dr', 'IBEX', 6), 'dirtcrush': ('dr', 'DIRT CRUSH', 2), 'kubik': ('kubik', 'KUBIK', 0), '220': ('kubik', '220', 0), 'scope': ('kubik', 'SCOPE', 0), 'ravine': ('ravine', 'RΛVINE', 10), 'newton': ('ravine', 'NEWTON', 10), 'zeno': ('ravine', 'ZENO', 10),
    'trax': ('trax', 'TRAX', 0), 'recess': ('trax', 'RECESS', 0), 'santaluz': ('luz', 'SANTA LUZ', 4), 'drifter': ('luz', 'DRIFTER', 4), 'ferrum': ('fe', 'FERRUM', 4), 'billygoat': ('fe', 'BILLY GOAT', 4), 'aspire': ('aspire', 'aspire', -4), 'jackal': ('aspire', 'JACKAL', 0), 'jackal24': ('aspire', 'JACKAL 24', 0),
    'gigant': ('aspire', 'GIGANT', 2), 'rein': ('aspire', 'REIN', 10),
    'knott': ('knott', 'KNOTT', -4), 'gambit': ('knott', 'GAMBIT', -4),
    'rox': ('rox', 'ROX', -6), '40': ('rox', '40', -4), '38': ('rox', '38', -4), '36': ('rox', '36', -4), '34': ('rox', '34', -4), 'rokko': ('rokko', 'ROKKO', 2), 'welter': ('rokko', 'WELTER', 2), 'okapi': ('rokko', 'OKAPI', 2), 'sonnet': ('rokko', 'SONNET', 2), 'lance': ('rokko', 'LANCE', 2),
    'marzano': ('exo', 'MARZANO', 0), 'bombard': ('exo', 'BOMBARD', 0), 'nordin': ('mont', 'NORDIN', 4), 'dh38': ('mont', 'DH38', 2), 'manitoba': ('exo', 'MANITOBA', 0), 'carnival': ('exo', 'CARNIVAL', 0), 'sunrise': ('mont', 'SUNRISE', 0),
    'typhoon': ('exo', 'TYPHOON', 0),
    'maxima': ('maxima', 'MAXIMA', -4), 'swift': ('swift', 'SWIFT', 0), 'intercont': ('mont', 'INTERCONT', 0), 'faith': ('mont', 'FAITH', 2), 'crankcousins': ('cond', 'CRANK COUSINS', 4),
}


def solid(rings):
    """Sıfırdan farklı sarım kuralı: üst üste binen çizgiler (T'nin kolu ile gövdesi) birleşir, ters yönlüler delik açar."""
    L = [shapely.LineString(np.vstack([r, r[:1]])) for r in rings if len(r) > 2]; keep = []
    for f in shapely.get_parts(shapely.polygonize(shapely.get_parts(shapely.unary_union(L)).tolist())):
        q = f.representative_point(); n = 0
        for r in rings:
            a, b = r - [q.x, q.y], np.roll(r, -1, 0) - [q.x, q.y]; up, dn = (a[:, 1] <= 0) & (b[:, 1] > 0), (a[:, 1] > 0) & (b[:, 1] <= 0); c = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; n += (up & (c > 0)).sum() - (dn & (c < 0)).sum()
        if n: keep.append(f)
    return shapely.unary_union(keep)


class Face:
    def __init__(self, spec):
        pkg, name, axes = spec; t = TTFont(f'{ROOT}/{pkg}/package/files/{name}.woff2'); t.flavor = None
        if axes: t = instancer.instantiateVariableFont(t, axes); b = io.BytesIO(); t.save(b); b.seek(0); t = TTFont(b)
        self.t, self.g, self.m = t, t.getGlyphSet(), t.getBestCmap(); b = BoundsPen(self.g); self.g[self.m[ord('H')]].draw(b); self.k = CAP / b.bounds[3]

    def poly(self, c, track):
        """Harfin çokgeni (eğriler ince bölünmüş) ve ilerlemesi."""
        crossless = c == 'Λ'; n = self.m[ord('A' if crossless else c)]; p = DecomposingRecordingPen(self.g); self.g[n].draw(p); rings, cur = [], []
        for k, a in p.value:
            a = [np.array(q, float) * self.k for q in a]
            if k == 'moveTo': cur = [a[0]]
            elif k == 'lineTo': cur.append(a[0])
            elif k == 'qCurveTo':
                pts = list(a); s = cur[-1]
                while len(pts) > 1:
                    q = pts.pop(0); e = pts[0] if len(pts) == 1 else (q + pts[0]) / 2; cur += [(1 - t) ** 2 * s + 2 * t * (1 - t) * q + t * t * e for t in np.linspace(0, 1, 9)[1:]]; s = e
            elif k == 'curveTo': s = cur[-1]; cur += [(1 - t) ** 3 * s + 3 * t * (1 - t) ** 2 * a[0] + 3 * t * t * (1 - t) * a[1] + t ** 3 * a[2] for t in np.linspace(0, 1, 13)[1:]]
            elif k in ('closePath', 'endPath'): rings.append(np.array(cur)); cur = []
        g = solid(rings)
        if crossless:  # üstteki üçgen göz ile alttaki açıklık birleşir: ayaklar arası boş
            eye = min(g.interiors, key=lambda r: shapely.Polygon(r).area) if len(getattr(g, 'interiors', ())) else None
            if eye is not None: x0, y0, x1, y1 = eye.bounds; top = (x0 + x1) / 2; s = (y1 - y0) / max((x1 - x0) / 2, 1e-6); g = g.difference(shapely.Polygon([(top, y1), (top - (y1 + 5) / s, -5), (top + (y1 + 5) / s, -5)]))
        return g, self.g[n].width * self.k + track


FACE = {}
def word(key, text, track):
    f = FACE.setdefault(key, Face(FONT[key])); x, out = 0, []
    for c in text:
        if c == ' ': x += CAP * 0.36; continue
        g, w = f.poly(c, track); out.append(affinity.translate(g, x)); x += w
    return shapely.unary_union(out)


def dr():
    """DR: birbirine yaslanan iki ağır, yatık harf; ikisini birden kesen ince eğik yarık."""
    f = FACE.setdefault('rox', Face(FONT['rox'])); d, w = f.poly('D', 0); r, _ = f.poly('R', 0); g = shapely.unary_union([d, affinity.translate(r, w - 16)]); x0, _, x1, _ = g.bounds
    return g.difference(shapely.Polygon([(x0 - 9, 66), (x1 + 9, 98), (x1 + 9, 118), (x0 - 9, 86)]))


def shard():
    """ROX: yukarı ve ileri bakan üç yüzlü kaya kıymığı; yüzler ince boşluklarla ayrılır."""
    out = shapely.Polygon([(0, 58), (62, 128), (150, 200), (176, 104), (128, 0), (44, 6)]); c = (104, 92); cuts = [shapely.LineString([c, p]).buffer(5.5, cap_style='flat') for p in ((-10, 53), (156, 214), (133, -14))]; return out.difference(shapely.unary_union(cuts + [shapely.Point(c).buffer(5.5)]))


def radion(text='RΛDION', lean=.36):
    """RADION: dar ve ağır harfler öne yatık; A'nın kolu yoktur, sivri bir dağ gibi durur."""
    return affinity.affine_transform(word('radion', text, 12), [1, lean, 0, 1, 0, 0])


def knot():
    """KNOTT: kare düğüm; iki kapalı ilmek birbirinin bir üstünden, bir altından geçer."""
    w, gap = 19, 8; ring = lambda u, v: shapely.LinearRing([(-u + 26, -v), (u - 26, -v), (u, -v + 26), (u, v - 26), (u - 26, v), (-u + 26, v), (-u, v - 26), (-u, -v + 26)]); A, B = ring(112, 46), ring(46, 112)
    quad = lambda *q: shapely.unary_union([shapely.box(min(0, x * 80), min(0, y * 80), max(0, x * 80), max(0, y * 80)) for x, y in q]); over, under = quad((1, 1), (-1, -1)), quad((1, -1), (-1, 1)); fat = lambda q, r: q.buffer(r, join_style='mitre')
    g = shapely.unary_union([fat(A, w).difference(fat(B, w + gap).intersection(under)), fat(B, w).difference(fat(A, w + gap).intersection(over))]); g = affinity.rotate(g, 45, origin=(0, 0)); x0, y0, x1, y1 = g.bounds; k = 200 / (y1 - y0)
    return affinity.scale(affinity.translate(g, -x0, -y0), k, k, origin=(0, 0))


def cube():
    """KUBIK: üç yüzü de görünen küp, kenarları boşluk."""
    r = 100; H = [(100 + r * np.sin(np.radians(a)) * 0.98, 100 + r * np.cos(np.radians(a))) for a in range(0, 360, 60)]; g = shapely.Polygon(H); return g.difference(shapely.unary_union([shapely.LineString([(100, 100), H[i]]).buffer(7) for i in (1, 3, 5)]))


def notch():
    """RAVINE: iki kaya duvarının arasındaki keskin yarık."""
    return shapely.unary_union([shapely.Polygon([(0, 200), (78, 200), (112, 20), (104, 0), (52, 0)]), shapely.Polygon([(100, 200), (224, 200), (150, 0), (136, 0)])])


def tracks():
    """TRAX: ileri yatık üç iz."""
    return shapely.unary_union([shapely.Polygon([(x, 0), (x + 40, 0), (x + 40 + 0.36 * h, h), (x + 0.36 * h, h)]) for x, h in ((0, 116), (58, 158), (116, 200))])


def sun():
    """SANTA LUZ: ufkun üstünde yarım güneş, beş ışın."""
    g = [shapely.Point(130, 0).buffer(62, quad_segs=24).intersection(shapely.box(0, 0, 260, 100))]
    for a in (0, 45, 90, 135, 180): c, s = np.cos(np.radians(a)), np.sin(np.radians(a)); q = lambda r, w: (130 + c * r - s * w, 0 + s * r + c * w); g.append(shapely.Polygon([q(84, -13), q(84, 13), q(130 if a % 90 else 128 if a != 90 else 160, 7), q(130 if a % 90 else 128 if a != 90 else 160, -7)]))
    g = shapely.unary_union(g).intersection(shapely.box(-20, 0, 300, 300)); k = 200 / g.bounds[3]; return affinity.scale(g, k, k, origin=(0, 0))


def iron():
    """FERRUM: köşesi kesik künye, içinde Fe."""
    f = FACE.setdefault('fe', Face(FONT['fe'])); a, w = f.poly('F', 0); b, _ = f.poly('E', 0); t = shapely.unary_union([a, affinity.translate(b, w + 6)]); x0, _, x1, _ = t.bounds; k = 0.52; t = affinity.translate(affinity.scale(t, k, k, origin=(0, 0)), 110 - (x0 + x1) / 2 * k, 48)
    return shapely.Polygon([(0, 0), (188, 0), (220, 32), (220, 200), (32, 200), (0, 168)]).difference(t)


def climb():
    """ASPIRE: üst üste iki yukarı ok."""
    v = lambda y: shapely.Polygon([(0, y), (84, y + 84), (168, y), (168, y + 44), (84, y + 128), (0, y + 44)]); return shapely.unary_union([v(0), v(72)])


_fat = lambda ps, r=26: shapely.LineString(ps).buffer(r, cap_style='flat', join_style='mitre')
BLOCK = {  # iniş yarışçısının kalın köşeli harfleri: dik çizilir, `race` öne yatırır
    'S': lambda: _fat([(192, 174), (26, 174), (26, 100), (158, 100), (158, 26), (-8, 26)]).difference(shapely.unary_union([shapely.Polygon([(0, 200), (0, 176), (24, 200)]), shapely.Polygon([(184, 0), (184, 24), (160, 0)])])),
    'A': lambda: shapely.Polygon([(0, 0), (92, 200), (172, 200), (204, 0), (140, 0), (135, 38), (80, 38), (64, 0)], [[(100, 82), (128, 82), (119, 146)]]),
    'N': lambda: shapely.Polygon([(0, 0), (0, 200), (62, 200), (126, 96), (126, 200), (184, 200), (184, 0), (122, 0), (58, 104), (58, 0)]),
    'T': lambda: shapely.Polygon([(0, 200), (186, 200), (186, 146), (123, 146), (123, 0), (63, 0), (63, 146), (0, 146)]),
    'L': lambda: shapely.Polygon([(0, 24), (0, 200), (60, 200), (60, 54), (164, 54), (164, 0), (24, 0)]),
    'U': lambda: shapely.Polygon([(0, 200), (60, 200), (60, 54), (124, 54), (124, 200), (184, 200), (184, 24), (160, 0), (24, 0), (0, 24)]),
    'Z': lambda: shapely.Polygon([(0, 200), (190, 200), (190, 150), (86, 54), (198, 54), (198, 0), (-6, 0), (-6, 50), (98, 146), (0, 146)]),
    'V': lambda: shapely.Polygon([(0, 200), (64, 200), (99, 74), (134, 200), (198, 200), (134, 0), (64, 0)]),
    '1': lambda: shapely.Polygon([(34, 0), (34, 146), (0, 146), (0, 178), (42, 200), (94, 200), (94, 0)]),
    '2': lambda: _fat([(0, 174), (152, 174), (152, 104), (26, 104), (26, 26), (182, 26)]),
}


def race(text, gap=17):
    x, out = 0, []
    for c in text:
        if c == ' ': x += 52; continue
        g = BLOCK[c](); out.append(affinity.translate(g, x - g.bounds[0])); x += g.bounds[2] - g.bounds[0] + gap - 14 * (c in 'AT' and text != 'V12')
    return affinity.affine_transform(shapely.unary_union(out), [1, .26, 0, 1, 0, 0])

_c = lambda *p, w=30: shapely.LineString(p).buffer(w / 2, cap_style='flat', join_style='mitre')
def kare(text, W=118, gap=204, slant=0.0, w=30):
    """Köşeleri kırık, kare kesimli dar harfler (geniş aralıkla dizilir); O sıfır gibi bölünür."""
    h, R, k = w / 2, W - w / 2, 26; ring = [(h + k, h), (R - k, h), (R, h + k), (R, 200 - h - k), (R - k, 200 - h), (h + k, 200 - h), (h, 200 - h - k), (h, h + k), (h + k, h)]; L = lambda *p: _c(*p, w=w)
    G = {'C': lambda: L((R, 62), (R, h + k), (R - k, h), (h + k, h), (h, h + k), (h, 200 - h - k), (h + k, 200 - h), (R - k, 200 - h), (R, 200 - h - k), (R, 138)),
         'O': lambda: shapely.unary_union([shapely.Polygon(ring).buffer(h, join_style='mitre').difference(shapely.Polygon(ring).buffer(-h, join_style='mitre')), _c((h, 74), (R, 126), w=24)]),
         'M': lambda: shapely.unary_union([L((h, 0), (h, 200)), L((R, 0), (R, 200)), shapely.Polygon([(0, 200), (w + 4, 200), (W / 2, 150), (W - w - 4, 200), (W, 200), (W, 168), (W / 2, 104), (0, 168)])]),
         'D': lambda: L((h, h), (h, 200 - h), (R - k, 200 - h), (R, 200 - h - k), (R, h + k), (R - k, h), (0, h)),
         'E': lambda: shapely.unary_union([L((W, h), (h, h), (h, 200 - h), (W, 200 - h)), L((h, 100), (W - 16, 100))]),
         'N': lambda: shapely.unary_union([L((h, 0), (h, 200)), L((R, 0), (R, 200)), shapely.Polygon([(0, 200), (30, 200), (W, 40), (W, 0), (W - 30, 0), (0, 160)])]),
         'S': lambda: L((h, 60), (h, h + k), (h + k, h), (R - k, h), (R, h + k), (R, 100 - k), (R - k, 100), (h + k, 100), (h, 100 + k), (h, 200 - h - k), (h + k, 200 - h), (R - k, 200 - h), (R, 200 - h - k), (R, 140)),
         'A': lambda: shapely.unary_union([L((h, 0), (h, 200 - h - k), (h + k, 200 - h), (R - k, 200 - h), (R, 200 - h - k), (R, 0)), L((h, 76), (R, 76))]), 'L': lambda: L((h, 200), (h, h), (W, h)),
         'F': lambda: shapely.unary_union([L((h, 0), (h, 200 - h), (W, 200 - h)), L((h, 98), (W - 14, 98))]), 'R': lambda: shapely.unary_union([L((h, 0), (h, 200 - h), (R - k, 200 - h), (R, 200 - h - k), (R, 96 + k), (R - k, 90), (h, 90)), L((W / 2 - 4, 90), (R, 40), (R, 0))]),
         'G': lambda: L((R, 138), (R, 200 - h - k), (R - k, 200 - h), (h + k, 200 - h), (h, 200 - h - k), (h, h + k), (h + k, h), (R - k, h), (R, h + k), (R, 96), (W / 2, 96)),
         'T': lambda: shapely.unary_union([L((0, 200 - h), (W, 200 - h)), L((W / 2, 0), (W / 2, 200 - h))]), 'I': lambda: L((h, 0), (h, 200)), 'H': lambda: shapely.unary_union([L((h, 0), (h, 200)), L((R, 0), (R, 200)), L((h, 100), (R, 100))]),
         'W': lambda: shapely.unary_union([L((h, 200), (h, h + k), (h + k, h), (R - k, h), (R, h + k), (R, 200)), L((W / 2, h), (W / 2, 200))]), 'Y': lambda: shapely.unary_union([L((h, 200), (h, 88 + k), (h + k, 88), (R - k, 88), (R, 88 + k), (R, 200)), L((W / 2, 0), (W / 2, 88))]),
         'K': lambda: shapely.unary_union([L((h, 0), (h, 200)), L((h, 100), (W * .55, 100)), _c((W * .45, 100), (R, 168), (R, 204), w=w), _c((W * .45, 100), (R, 32), (R, -4), w=w)]).intersection(shapely.box(0, 0, W, 200)),
         'X': lambda: shapely.unary_union([_c((h, -4), (h, 34), (R, 166), (R, 204), w=w), _c((h, 204), (h, 166), (R, 34), (R, -4), w=w)]).intersection(shapely.box(-9, 0, W + 9, 200))}
    return affinity.affine_transform(shapely.unary_union([affinity.translate(G[c](), x) for c, x in zip(text, np.cumsum([0] + [w + gap if c == 'I' else W + gap if c != ' ' else W * .45 for c in text])) if c != ' ']), [1, slant, 0, 1, 0, 0])


def genis(text, W=176, w=54, gap=16, k=20, slant=0.0):
    """Geniş, kalın, köşesi kırık harfler (SKOTT, ZERONE). Yan yana iki T tek çatının altındadır; küçük e büyük harf boyundadır."""
    h, R, T, m = w / 2, W - w / 2, 200 - w / 2, 100; L = lambda *p: _c(*p, w=w); ring = [(h + k, h), (R - k, h), (R, h + k), (R, T - k), (R - k, T), (h + k, T), (h, T - k), (h, h + k), (h + k, h)]
    halka = lambda: shapely.Polygon(ring).buffer(h, join_style='mitre').difference(shapely.Polygon(ring).buffer(-h, join_style='mitre'))
    G = {'S': lambda: L((W, T), (h + k, T), (h, T - k), (h, m + k), (h + k, m), (R - k, m), (R, m - k), (R, h + k), (R - k, h), (0, h)), 'K': lambda: shapely.unary_union([L((h, 0), (h, 200)), shapely.Polygon([(w + 8, 100), (W - w * .92, 200), (W + w * .30, 200), (w * 1.55 + 26, 100), (W + w * .30, 0), (W - w * .92, 0)])]),
         'e': lambda: L((h, m), (R, m), (R, T - k), (R - k, T), (h + k, T), (h, T - k), (h, h + k), (h + k, h), (R, h)),
         'O': lambda: halka(), 'T': lambda: shapely.unary_union([shapely.box(0, 200 - w, W, 200), shapely.box(W / 2 - h, 0, W / 2 + h, 200)]),
         'R': lambda: shapely.unary_union([L((h, 0), (h, 200)), L((h, T), (R - k, T), (R, T - k), (R, 88 + k), (R - k, 88), (h, 88)), shapely.Polygon([(W * .36, 88), (W * .36 + w * 1.1, 88), (W, 0), (W - w * 1.18, 0)])]), 'A': lambda: shapely.unary_union([L((h, 0), (h, T - k), (h + k, T), (R - k, T), (R, T - k), (R, 0)), L((h, 74), (R, 74))]),
         'M': lambda: shapely.unary_union([shapely.box(0, 0, w, 200), shapely.box(W * 1.16 - w, 0, W * 1.16, 200), shapely.Polygon([(0, 200), (w, 200), (W * .58, 112), (W * 1.16 - w, 200), (W * 1.16, 200), (W * .58 + 18, 34), (W * .58 - 18, 34)])]), 'B': lambda: shapely.unary_union([L((h, h), (h, T), (R - k - 6, T), (R - 6, T - k), (R - 6, m + k), (R - k - 6, m), (h, m)), L((h, m), (R - k, m), (R, m - k), (R, h + k), (R - k, h), (0, h))]),
         'L': lambda: L((h, 200), (h, h), (W * .92, h)), 'E': lambda: shapely.unary_union([shapely.box(0, y, W, y + w * .92) for y in (0, m - w * .46, 200 - w * .92)] + [shapely.box(0, 0, w, 200)]),
         'Z': lambda: shapely.Polygon([(0, 200), (W, 200), (W, 200 - w * .92), (w * 1.36, w * .92), (W, w * .92), (W, 0), (0, 0), (0, w * .92), (W - w * 1.36, 200 - w * .92), (0, 200 - w * .92)]), 'N': lambda: shapely.unary_union([shapely.box(0, 0, w, 200), shapely.box(W - w, 0, W, 200), shapely.Polygon([(0, 200), (w * 1.05, 200), (W, 0), (W - w * 1.05, 0)])]),
         'G': lambda: L((W, T), (h + k, T), (h, T - k), (h, h + k), (h + k, h), (R, h), (R, m), (W * .50, m)), '4': lambda: shapely.unary_union([shapely.box(W - w * 1.5, 0, W - w * .5, 200), L((W * .5, 200), (h, 78), (W, 78))]).intersection(shapely.box(-20, 0, W + 20, 200))}
    out, x = [], 0
    for i, c in enumerate(text):
        g = G[c](); out.append(affinity.translate(g, x - g.bounds[0])); x += g.bounds[2] - g.bounds[0] + (-2 if text[i:i + 2] == 'TT' else gap)
    return affinity.affine_transform(shapely.unary_union(out).buffer(-3, join_style='round').buffer(3), [1, slant, 0, 1, 0, 0])


MARKS = {'dr': dr, 'shard': shard, 'knot': knot, 'cube': cube, 'notch': notch, 'tracks': tracks, 'sun': sun, 'iron': iron, 'climb': climb, 'santaluzv': lambda: race('SANTA LUZ'), 'v12': lambda: race('V12'), 'commensal': lambda: kare('COMMENSAL', w=37), 'frx': lambda: kare('FRX', 130, 16, .22, 44), 'descender': lambda: kare('DESCENDER', 112, 14, .2, 38),
         'swiftg': lambda: kare('SWIFT', 292, 34, 0, 50), 'tackyshan': lambda: kare('TACKY SHAN', 204, 26, 0, 46),
         'radion': radion, 'loop': lambda: radion('LOOP'), 'magicmolly': lambda: kare('MAGIC MOLLY', 204, 26, 0, 46),
         'skott': lambda: genis('SKOTT'), 'rambler': lambda: genis('RAMBLER', 158, 46, 20), 'zerone': lambda: genis('ZeRONe', 196, 40, 22, 24), 'g4': lambda: genis('G4', 170, 44, 20, 22)}


def path(g):
    """Çokgen -> göreli, tam sayılı SVG yolu; y aşağı. -> (genişlik, yol)"""
    x0, _, x1, _ = g.bounds; out = []
    for P in getattr(g, 'geoms', [g]):
        P = shapely.geometry.polygon.orient(P.simplify(0.45), 1.0)
        for r in (P.exterior, *P.interiors):
            q = [(round(x - x0), round(-y)) for x, y in r.coords[:-1]]; q = [p for i, p in enumerate(q) if p != q[i - 1]]
            if len(q) < 3: continue
            s = 'M%d %d' % q[0]
            for (a, b), (c, d) in zip(q, q[1:]): dx, dy = c - a, d - b; s += 'h%d' % dx if dy == 0 else 'v%d' % dy if dx == 0 else 'l%d%s%d' % (dx, '' if dy < 0 else ' ', dy)
            out.append(s + 'z')
    return [round(x1 - x0), ''.join(out)]


def main():
    M = {k: path(word(*w)) for k, w in WORDS.items()}; M.update({k: path(f()) for k, f in MARKS.items()})
    js = f"/** Üretilmiş dosya: python3 -I tools/models/marks.py. Bisiklet ve parça markaları: [genişlik, yol], taban çizgisi y=0, boy {CAP} birim. */\nexport const MARK = {json.dumps(M, ensure_ascii=False, separators=(',', ':'))};\n"
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/models/marks.js'); open(out, 'w', encoding='utf8').write(js); print(len(M), 'yazı', len(js.encode()) // 1024, 'KB')


if __name__ == '__main__': main()
