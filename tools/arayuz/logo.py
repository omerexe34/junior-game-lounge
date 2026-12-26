"""Oyunun adı: FREERIDE'ın harfleri merdiven basamağıdır, binici üstlerinden iner. Rowdies harflerinin yolları kullanılır: yazı tipi yüklenmeden de,
yükleme ekranında, başlıkta, mağaza resminde hep aynı görünür. Yazdığı dosya: src/ui/logo.js.   python3 tools/arayuz/logo.py"""
import math, re
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

W = Path(__file__).resolve().parents[2]
font = TTFont(W / 'src/fonts/rowdies-700.woff2'); GLYPHS, CMAP, UPM = font.getGlyphSet(), font.getBestCmap(), font['head'].unitsPerEm
SIZE, STEP, SLANT = 104, 14, .14          # iri harfin boyu, basamağın yüksekliği, yatıklık
TOP, BOTTOM = 11, 13                      # levhanın harfin üstünde ve altında kalan payı
CAP = font['OS/2'].sCapHeight / UPM * SIZE
INK, BLUE, YELLOW, WHITE = '#14202b', '#1747a6', '#ffc629', '#fff'
num = lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')


def word(text, x, y, size, step, gap):
    """Yatık sözün yolu ve her harfin başladığı yer (sonuncusu bitiş)."""
    k, out, at = size / UPM, [], []
    for c in text:
        g, pen = GLYPHS[CMAP[ord(c)]], SVGPathPen(GLYPHS, ntos=num); g.draw(TransformPen(pen, (k, 0, SLANT * k, -k, x, y)))
        out.append(pen.getCommands()); at.append((x, y)); x += g.width * k + gap; y += step
    return ''.join(out), at + [(x, y)]


def stairs(at, m):
    """Harflerin altındaki basamaklı levha; m: kenardan içeri pay."""
    up, down = [], []
    for i in range(len(at) - 1):
        (a, y), b = at[i], at[i + 1][0]; a -= 1 + (TOP + 2 - m if i == 0 else 0); b += TOP + 1 - m if i == len(at) - 2 else -1; t, u = y - CAP - TOP + m, y + BOTTOM - m
        up += [(a + SLANT * (y - t), t), (b + SLANT * (y - t), t)]; down += [(a + SLANT * (y - u), u), (b + SLANT * (y - u), u)]
    return 'M' + 'L'.join(f'{num(x)} {num(y)}' for x, y in up + down[::-1]) + 'z'


icons = (W / 'src/ui/icons.js').read_text(); head = re.search(r"const HEAD = '(.*?)';", icons).group(1)
rider = re.sub(r'\s*\n\s*', '', re.search(r'RIDER = `(.*?)`;', icons, re.S).group(1).replace('${HEAD}', head))
edge = re.sub(r'stroke-width="([\d.]+)"', lambda m: f'stroke-width="{float(m.group(1)) + 5:g}"', rider).replace('<path fill="currentColor"', '<path fill="currentColor" stroke="currentColor" stroke-width="5"')
big, at = word('FREERIDE', 24, 143, SIZE, STEP, 1.5); small, end = word('JUNIOR', 41, 52, 46, 0, 2.5); x0, x1 = 25, end[-1][0] + 12
seat = (at[4][0] + 14, at[4][1] - CAP - TOP + 3); slope = math.degrees(math.atan2(at[6][1] - at[4][1], at[6][0] - at[4][0]))
svg = (f'<svg viewBox="0 0 {at[-1][0] + 26:.0f} {at[-2][1] + BOTTOM + 5:.0f}" aria-hidden="true">'
       f'<path d="M{x0 + 8} 9H{num(x1 + 8)}L{num(x1)} 66H{x0}z" fill="{YELLOW}" stroke="{INK}" stroke-width="5" stroke-linejoin="round"/><path d="{small}" fill="{INK}"/>'
       f'<path d="{stairs(at, 0)}" fill="{BLUE}" stroke="{INK}" stroke-width="6" stroke-linejoin="round"/><path d="{stairs(at, 5)}" fill="none" stroke="{WHITE}" stroke-width="2.6"/><path d="{big}" fill="{WHITE}"/>'
       f'<g transform="translate({seat[0]:.0f} {seat[1]:.0f}) rotate({slope:.1f}) scale(1.42) translate(0 -72)"><g color="{INK}">{edge}</g><g color="{WHITE}">{rider}</g></g></svg>')
(W / 'src/ui/logo.js').write_text("/** Oyunun adı (tools/arayuz/logo.py üretir): harfler merdiven, binici üstlerinden iner. Yükleme ekranına tools/build.mjs koyar. */\n" f"export const LOGO = '{svg}';\n")
print(len(svg), 'harf')
