"""Bisiklet yazılarını yol (Path2D) verisine çevirir: src/models/logos.js. Böylece oyun yazı tipi yüklemeden, eşzamanlı çizer.
Kullanım: python3 -I tools/models/logos.py <fontsource klasörü>  (npm @fontsource/<ad> paketleri açılmış hâlde: <klasör>/<ad>/package/files)
Yazı tipleri açık lisanslıdır (SIL OFL 1.1; Permanent Marker ve Syncopate Apache 2.0). Yalnız harf çizimleri kullanılır, yazı tipi dosyası dağıtılmaz."""
import json, os, sys
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
FONTS = {'exo': ('exo-2', '900-italic'), 'russo': ('russo-one', '400-normal'), 'racing': ('racing-sans-one', '400-normal'), 'unb': ('unbounded', '800-normal'), 'saira': ('saira', '900-normal'), 'marker': ('permanent-marker', '400-normal'), 'bungee': ('bungee', '400-normal'),
         'sync': ('syncopate', '700-normal'), 'bang': ('bangers', '400-normal'), 'sedg': ('sedgwick-ave-display', '400-normal'), 'chakra': ('chakra-petch', '700-italic'), 'gold': ('goldman', '700-normal')}
LOGOS = {'firtina': ('exo', 'MONDAY', 6), 'ida': ('sync', 'KUBIK', 24), 'kartal': ('russo', 'NEWTON', 4), 'sahin': ('racing', 'RECESS', 8), 'poyraz': ('gold', 'IBEX', 14), 'kackar': ('unb', 'DRIFTER', 0), 'marti': ('saira', 'SCOPE', 12), 'yoruk': ('bungee', 'ZENO', 6), 'keci': ('marker', 'BILLY GOAT', 0), 'cakal': ('sedg', 'JACKAL', 0), 'taklaci': ('bang', 'DIRT CRUSH', 8), 'junior': ('russo', 'JUNIOR', 14)}
HEAVY = 'russo'  # giysi baskıları ve numaralar (kalın)
TEXT = 'ABCÇDEFGĞHIİJKLMNOÖPQRSŞTUÜVWXYZ0123456789.,/-+·x\''  # ikincil yazılar bu harflerle dizilir (chakra)
CAP = 200  # büyük harf yüksekliği bu kadar birim


class Face:
    def __init__(self, key):
        d, s = FONTS[key]; self.f = [TTFont(p) for sub in ('latin', 'latin-ext') if os.path.exists(p := f'{ROOT}/{d}/package/files/{d}-{sub}-{s}.woff2')]
        g, n = self.glyph('H'); b = BoundsPen(g); g[n].draw(b); self.k = CAP / b.bounds[3]

    def glyph(self, c):
        for f in self.f:
            n = f.getBestCmap().get(ord(c))
            if n: return f.getGlyphSet(), n
        return None

    def ops(self, c):
        """-> (komutlar, ilerleme). İ yoksa I + nokta ile kurulur."""
        g = self.glyph(c)
        if g is None and c == 'İ':
            o, w = self.ops('I'); d, dw = self.ops('.'); lift = CAP * 1.13; return o + [(k, [(x + (w - dw) / 2 + CAP * .10, y + lift) for x, y in p]) for k, p in d], w
        if g is None: raise SystemExit('harf yok: ' + c)
        p = DecomposingRecordingPen(g[0]); g[0][g[1]].draw(p); return [(k, [(x * self.k, y * self.k) for x, y in a]) for k, a in p.value], g[0][g[1]].width * self.k


def emit(ops, dx=0):
    """Göreli, tam sayılı SVG yolu; y aşağı."""
    out, cx, cy = [], 0, 0; q = lambda p: (round(p[0] + dx), round(-p[1])); num = lambda v: ''.join((' ' if i and x >= 0 else '') + str(x) for i, x in enumerate(v))
    for k, a in ops:
        if k == 'moveTo': x, y = q(a[0]); out.append('M' + num([x, y])); cx, cy = x, y
        elif k == 'lineTo':
            x, y = q(a[0]); d = (x - cx, y - cy)
            if d != (0, 0): out.append('h%d' % d[0] if d[1] == 0 else 'v%d' % d[1] if d[0] == 0 else 'l' + num(d))
            cx, cy = x, y
        elif k == 'qCurveTo':
            pts = list(a)
            while len(pts) > 1:
                c = pts.pop(0); e = pts[0] if len(pts) == 1 else ((c[0] + pts[0][0]) / 2, (c[1] + pts[0][1]) / 2); (px, py), (x, y) = q(c), q(e); out.append('q' + num([px - cx, py - cy, x - cx, y - cy])); cx, cy = x, y
        elif k == 'curveTo': (ax, ay), (bx, by), (x, y) = map(q, a); out.append('c' + num([ax - cx, ay - cy, bx - cx, by - cy, x - cx, y - cy])); cx, cy = x, y
        elif k == 'closePath': out.append('z')
    return ''.join(out)


def main():
    L, G = {}, {}
    for id, (key, text, track) in LOGOS.items():
        f, x, d = Face(key), 0, ''
        for c in text: o, w = f.ops(c); d += emit(o, x); x += w + track
        L[id] = [round(x - track), d]
    f = Face('chakra')
    for c in TEXT: o, w = f.ops(c); G[c] = [round(w), emit(o)]
    f = Face(HEAVY); K = {}
    for c in TEXT[:TEXT.index('.')]: o, w = f.ops(c); K[c] = [round(w), emit(o)]
    js = f"""/** Üretilmiş dosya: python3 -I tools/models/logos.py. Yazılar yol verisi olarak: [genişlik, yol], taban çizgisi y=0, büyük harf boyu {CAP} birim. */
export const CAP = {CAP};
export const LOGO = {json.dumps(L, ensure_ascii=False, separators=(',', ':'))};
export const GLYPH = {json.dumps(G, ensure_ascii=False, separators=(',', ':'))};
/** Kalın harfler: giysi baskısı, sırt numarası. */
export const HEAVY = {json.dumps(K, ensure_ascii=False, separators=(',', ':'))};
"""
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/models/logos.js'); open(out, 'w').write(js); print(len(js.encode()) // 1024, 'KB')


main()
