"""Çatal ve amortisör baskılarının yazıları: src/models/part-marks.js. Harfleri tools/models/marks.py keser, kullanım aynıdır:
python3 tools/models/part-marks.py <fontsource klasörü>"""
import json, os
import shapely
import marks as K
from marks import fix, var

K.FONT.update({'rv': var('archivo', 900, 92, True), 'rk': var('saira', 900, 125, True), 'sm': fix('sora', 800), 'mb': fix('russo-one', 400), 'dv': fix('rubik', 900, 'italic'), 'xt': fix('michroma', 400), 'cc': fix('big-shoulders-display', 900), 'line': var('archivo', 800, 110, True)})
WORDS = {
    'roxv': ('rv', 'ROX', -2), '40v': ('rv', '40', 0), '38v': ('rv', '38', 0), '36v': ('rv', '36', 0), '34v': ('rv', '34', 0),
    'factory': ('line', 'FACTORY', 6), 'elite': ('line', 'ELITE', 6), 'rhythm': ('line', 'RHYTHM', 6), 'kashiwa': ('line', 'KASHIWA', 6), 'dhz2': ('rox', 'DHZ2', -4), 'hover': ('rox', 'HOVER', -4), 'x2': ('rox', 'X2', -4), 'x': ('rox', 'X', -4), 'sl': ('rox', 'SL', -4), 'dj': ('rox', 'DJ', -4),
    'baxxer': ('rk', 'BAXXER', 0), 'zek': ('rk', 'ZEK', 0), 'lyrix': ('rk', 'LYRIX', 0), 'spike': ('rk', 'SPIKE', 0), '35': ('rk', '35', 0), 'rokkos': ('sm', 'ROKKO', 6), 'ultimate': ('sm', 'ULTIMATE', 10), 'select': ('sm', 'SELECT', 10), 'gold': ('sm', 'GOLD', 10), 'duplex': ('rk', 'SUPER DUPLEX', 0), 'vivant': ('rk', 'VIVANT', 0),
    'rx38': ('mont', 'RX38', 2), 'ttz22': ('mont', 'TTZ22', 2), 'ttz': ('mont', 'TTZ AIR', 2), '58': ('exo', '58', 0), 'z1': ('exo', 'Z1', 0), 'cr': ('exo', 'CR', 0),
    'manitobas': ('mb', 'MANITOBA', 4), 'mezzo': ('mb', 'MEZZO', 4), 'eldorado': ('mb', 'ELDORADO', 4), 'carnivals': ('mb', 'CARNIVAL', 4), 'pro': ('mb', 'PRO', 4), 'expert': ('mb', 'EXPERT', 4),
    'dvx': ('dv', 'DVX', 0), 'onyks': ('dv', 'ONYKS 38', 0), 'jaden': ('dv', 'JADEN X', 0), 'topas': ('dv', 'TOPAS', 0), 'xte': ('xt', 'XTE', 8), 'aera': ('xt', 'AERA', 8), 'storica': ('xt', 'STORICA', 8), 'durolite': ('mont', 'DUROLITE', 0), 'cinder': ('cc', 'CINDER CREEK', 6), 'kitsune': ('cc', 'KITSUNE', 6),
}
def acik(k, g):
    """Küçük basılan yazıda C'nin ağzı kapanıp O okunuyordu: ağzı açılır."""
    if k != 'factory': return g
    c = sorted(shapely.get_parts(g), key=lambda p: p.bounds[0])[2]; x0, _, x1, _ = c.bounds; m = (x0 + x1) / 2
    return g.difference(shapely.Polygon([(m + 30, 62), (x1 + 9, 50), (x1 + 9, 148), (m + 46, 138)]).intersection(c.buffer(2)))


M = {k: K.path(acik(k, K.word(*w))) for k, w in WORDS.items()}
js = f"/** Üretilmiş dosya: python3 tools/models/part-marks.py. Çatal ve amortisör yazıları: [genişlik, yol], taban çizgisi y=0, boy {K.CAP} birim (marks.js ile aynı düzen). */\nexport const WORD = {json.dumps(M, ensure_ascii=False, separators=(',', ':'))};\n"
open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/models/part-marks.js'), 'w', encoding='utf8').write(js)
print(len(M), 'yazı', len(js.encode()) // 1024, 'KB')
