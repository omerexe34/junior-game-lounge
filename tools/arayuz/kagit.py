"""Menü sayfalarının kâğıdı: haritanınkiyle aynı renkte, eş yükselti eğrileri çok soluk basılı. style.css'teki --egri satırını yazar.   python3 tools/arayuz/kagit.py"""
import re
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
from skimage.measure import approximate_polygon, find_contours

W, H, INK, STEP = 1000, 460, '#efe5ce', .3
rng = np.random.default_rng(12); z = gaussian_filter(rng.normal(size=(H // 5 + 1, W // 5 + 1)), 17, mode='reflect'); z /= z.std()
z += np.linspace(1.6, -1.2, z.shape[1])[None, :]  # yamaç soldan sağa iner: eğriler sayfanın bir ucundan öbürüne akar, adacık az kalır
path = ''
for level in np.arange(z.min() + STEP, z.max(), STEP):
    for c in find_contours(z, level):
        if len(c) < 60: continue
        p = approximate_polygon(c, .22) * 5; mid = (p[1:] + p[:-1]) / 2; q = lambda v: f'{v[1]:.0f} {v[0]:.0f}'  # orta noktalardan geçen yumuşak eğri
        path += f'M{q(p[0])}L{q(mid[0])}' + ''.join(f'Q{q(p[i])} {q(mid[i])}' for i in range(1, len(mid))) + f'L{q(p[-1])}'
svg = f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {W} {H}' preserveAspectRatio='xMidYMid slice'><path fill='none' stroke='{INK}' stroke-width='1.6' d='{path}'/></svg>".replace('#', '%23')
css = Path(__file__).resolve().parents[2] / 'src/ui/style.css'; s = css.read_text(); line = f'  --egri: url("data:image/svg+xml,{svg}"); /* tools/arayuz/kagit.py yazar */'
s = re.sub(r'  --egri: .*', lambda m: line, s) if '  --egri: ' in s else s.replace('\n}\nhtml {', '\n' + line + '\n}\nhtml {', 1); css.write_text(s); print(len(svg), 'bayt')
