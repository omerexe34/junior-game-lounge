"""Parçaların üstündeki küçük yazıların harfleri: açık lisanslı (SIL OFL) yazı tiplerinden sade çokgenler -> tools/models/jf/harf.json.
Kullanım: python3 -I tools/models/harf.py <fontsource klasörü> (klasör düzeni marks.py'deki gibi). Yalnız harf çizimleri kullanılır; boy 1 birimdir (büyük harf)."""
import io, json, os, sys
import numpy as np, shapely
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = sys.argv[1]
# tür: (paket, dosya, kullanılan harfler)
FACES = {'genis': ('krona-one', 'krona-one-latin-400-normal', 'MAGUSTFPRO0123456789-XCH'), 'yatik': ('kanit', 'kanit-latin-900-italic', 'SHIMADAYNTEORKXLCGZ0123456789'), 'koseli': ('chakra-petch', 'chakra-petch-latin-700-normal', 'STRAMDBCIPHEVKUL0123456789NOGZ'),
         'kalin': ('montserrat', 'montserrat-latin-900-normal', 'FAITHECOLNGR0123456789VSUW'), 'exo': ('exo-2', 'exo-2-latin-900-normal', 'TRQDHVO0123456789-EAC'), 'rus': ('russo-one', 'russo-one-latin-400-normal', 'HAZEDOMINTR0123456789')}
# Amortisör baskıları ayrı dosyadadır (harf_amor.json), iki atölye birbirinin harflerini ezmesin; dördüncü alan değişken yazı tipinin eksenleridir
AZ = 'ABCDEFGHIJKLMNOPRSTUVWXYZ0123456789'
AMOR = {'ince': ('variable_archivo', 'archivo-latin-standard-normal', AZ + '%', {'wght': 620, 'wdth': 125}), 'rox': ('variable_archivo', 'archivo-latin-standard-italic', AZ, {'wght': 900, 'wdth': 125}), 'dar': ('barlow-condensed', 'barlow-condensed-latin-800-italic', AZ + 'x.-'),
        'tilki': ('krona-one', 'krona-one-latin-400-normal', 'KITSUNE'), 'kare': ('russo-one', 'russo-one-latin-400-normal', 'DVXJAENTOPS'), 'xte': ('variable_saira', 'saira-latin-standard-italic', 'XTESORICA', {'wght': 850, 'wdth': 125})}
TOL = 0.016


def solid(rings):
    """Sıfırdan farklı sarım kuralı (marks.py'dekiyle aynı)."""
    L = [shapely.LineString(np.vstack([r, r[:1]])) for r in rings if len(r) > 2]; keep = []
    for f in shapely.get_parts(shapely.polygonize(shapely.get_parts(shapely.unary_union(L)).tolist())):
        q = f.representative_point(); n = 0
        for r in rings: a, b = r - [q.x, q.y], np.roll(r, -1, 0) - [q.x, q.y]; up, dn = (a[:, 1] <= 0) & (b[:, 1] > 0), (a[:, 1] > 0) & (b[:, 1] <= 0); c = a[:, 0] * b[:, 1] - a[:, 1] * b[:, 0]; n += (up & (c > 0)).sum() - (dn & (c < 0)).sum()
        if n: keep.append(f)
    return shapely.unary_union(keep)


def glyph(g, name, k):
    p = DecomposingRecordingPen(g); g[name].draw(p); rings, cur = [], []
    for op, a in p.value:
        a = [np.array(q, float) * k for q in a]
        if op == 'moveTo': cur = [a[0]]
        elif op == 'lineTo': cur.append(a[0])
        elif op == 'qCurveTo':
            pts = list(a); s = cur[-1]
            while len(pts) > 1: q = pts.pop(0); e = pts[0] if len(pts) == 1 else (q + pts[0]) / 2; cur += [(1 - t) ** 2 * s + 2 * t * (1 - t) * q + t * t * e for t in np.linspace(0, 1, 9)[1:]]; s = e
        elif op == 'curveTo': s = cur[-1]; cur += [(1 - t) ** 3 * s + 3 * t * (1 - t) ** 2 * a[0] + 3 * t * t * (1 - t) * a[1] + t ** 3 * a[2] for t in np.linspace(0, 1, 13)[1:]]
        elif op in ('closePath', 'endPath'): rings.append(np.array(cur)); cur = []
    out = []
    for P in shapely.get_parts(solid(rings).simplify(TOL)): out += [[[round(float(c), 3) for c in q] for q in r.coords[:-1]] for r in (P.exterior, *P.interiors)] and [[[[round(float(c), 3) for c in q] for q in r.coords[:-1]] for r in (P.exterior, *P.interiors)]]
    return [round(g[name].width * k, 3), out]


def write(name, faces):
    J = {}
    for key, (pkg, file, chars, *axes) in faces.items():
        t = TTFont(f'{ROOT}/fontsource{"-" if axes else "_"}{pkg}/package/files/{file}.woff2')
        if axes: t.flavor = None; t = instancer.instantiateVariableFont(t, axes[0]); b = io.BytesIO(); t.save(b); b.seek(0); t = TTFont(b)
        g, m = t.getGlyphSet(), t.getBestCmap(); b = BoundsPen(g); g[m[ord('H')]].draw(b); J[key] = {c: glyph(g, m[ord(c)], 1 / b.bounds[3]) for c in sorted(set(chars))}
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), f'jf/{name}.json'); open(path, 'w', encoding='utf8').write(json.dumps(J, separators=(',', ':'))); print(path, os.path.getsize(path) // 1024, 'KB', {k: len(v) for k, v in J.items()})


for name, faces in (('harf', FACES), ('harf_amor', AMOR)): write(name, faces)
