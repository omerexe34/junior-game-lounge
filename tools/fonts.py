#!/usr/bin/env python3
"""Arayüz yazı tiplerini oyunun kullandığı harflere indirger: src/fonts/*.woff2

Yalnız harf listesi değişince çalıştırılır; çıktılar depoda durur, derleme bu betiğe gerek duymaz.
    pip install fonttools brotli && npm install && python3 tools/fonts.py

Kaynak: @expo-google-fonts paketlerindeki tam TTF'ler. @fontsource dosyaları Latin ve Latin-ext diye
ikiye bölünmüş gelir; ğ ş ı İ ile öbür harfler ayrı dosyaya düşünce aradaki harf boşlukları (kern) kaybolur.
"""
import sys
from io import BytesIO
from math import cos, pi, sin
from pathlib import Path

from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'node_modules' / '@expo-google-fonts'
OUT = ROOT / 'src' / 'fonts'

ASCII = ''.join(map(chr, range(0x20, 0x7F)))
TURKISH = 'ÇĞİÖŞÜçğıöşüÂÎÛâîû'
LOANS = 'ÀÁÄÈÉÊÑàáäèéêñóôß'  # yer ve kişi adları
SIGNS = '\u00a0\u00ad·×÷°±²³½«»‘’“”–—…•‹›€−←↑→↓≈≤≥∞©®™§'
COIN = 0xE000  # oyunun parası: src/i18n/index.js coins()
FACES = [  # çıktı, kaynak, süs özellikleri
    ('asap-condensed-500', 'asap-condensed/500Medium/AsapCondensed_500Medium.ttf', ['kern', 'liga', 'locl', 'tnum', 'ccmp']),
    ('asap-condensed-700', 'asap-condensed/700Bold/AsapCondensed_700Bold.ttf', ['kern', 'liga', 'locl', 'tnum', 'ccmp']),
    ('rowdies-700', 'rowdies/700Bold/Rowdies_700Bold.ttf', ['kern', 'liga', 'locl', 'ccmp']),
]


def add_coin(font):
    """Para işaretini yazı tipine ekler: çemberin içinde aynakol dişlisi (havada duran altın dişlinin aynısı). Rakam boyunda durur; harf gibi
    aktığı için tek düğümlü yazıda, tuvalde ve düğmede ayrı bir resim gerekmez."""
    glyphs, zero = font['glyf'], font.getBestCmap()[ord('0')]
    box = glyphs[zero]
    low, high = box.yMin, box.yMax
    r = (high - low) / 2 * 1.04
    gap = round(r * 0.30)
    cx, cy = gap + r, (high + low) / 2
    pen = TTGlyphPen(None)

    def ring(radius, hole, teeth=0, depth=0.0):
        """Çember ya da dişli. Dolu kenar saat yönünde, delik tersine döner."""
        n = teeth * 4 or 16
        pts = []
        for i in range(n):
            a = 2 * pi * i / n
            k = radius - (depth if teeth and i % 4 in (2, 3) else 0)
            pts.append((round(cx + sin(a + (pi / n if teeth else 0)) * k), round(cy + cos(a + (pi / n if teeth else 0)) * k)))
        if hole:
            pts.reverse()
        if teeth:
            pen.moveTo(pts[0])
            for q in pts[1:]:
                pen.lineTo(q)
        else:  # denetim noktaları çokgenin köşeleri: 16 parçalı eğri gözle çemberdir
            m = 1 / cos(pi / n)
            off = [(round(cx + (x - cx) * m), round(cy + (y - cy) * m)) for x, y in pts]
            pen.qCurveTo(*off, None)
        pen.closePath()

    thick = 1.4 if font['OS/2'].usWeightClass >= 700 else 1  # kalın yazının yanında çemberi de kalın
    ring(r, False)
    ring(r * (1 - 0.16 * thick), True)
    ring(r * (0.84 - 0.16 * thick) + r * 0.04, False, teeth=9, depth=r * 0.14)
    ring(r * 0.27, True)
    font.setGlyphOrder(font.getGlyphOrder() + ['coin'])
    glyphs['coin'] = pen.glyph()
    font['hmtx']['coin'] = (round(2 * r + gap + r * 0.08), gap)
    for table in font['cmap'].tables:
        if table.isUnicode():
            table.cmap[COIN] = 'coin'


def subset(source, features):
    options = Options()
    options.flavor = 'woff2'
    options.layout_features = features
    options.hinting = False          # telefonda ve yeni ekranlarda kullanılmaz, dosyanın üçte biridir
    options.desubroutinize = True
    options.name_IDs = [0, 1, 2, 13, 14]  # telif ve lisans satırları dosyada kalır
    options.notdef_outline = True
    font = TTFont(source)
    add_coin(font)
    wanted = set(map(ord, ASCII + TURKISH + LOANS + SIGNS)) | {COIN}
    missing = sorted(wanted - set(font.getBestCmap()))
    tool = Subsetter(options)
    tool.populate(unicodes=wanted)
    tool.subset(font)
    font.flavor = 'woff2'
    data = BytesIO()
    font.save(data)
    return data.getvalue(), sorted(font.getBestCmap()), ''.join(map(chr, missing))


def main():
    if not SOURCE.is_dir():
        sys.exit('Önce "npm install" çalıştır: ' + str(SOURCE) + ' yok.')
    OUT.mkdir(parents=True, exist_ok=True)
    common = None
    for name, source, features in FACES:
        data, chars, missing = subset(SOURCE / source, features)
        (OUT / (name + '.woff2')).write_bytes(data)
        common = set(chars) if common is None else common | set(chars)
        print(f'{name}: {len(data) / 1024:.1f} KB, {len(chars)} harf' + (f', yazı tipinde yok: {missing}' if missing else ''))
    # Derleme, metinlerde bu listenin dışında bir harf görürse uyarır (tools/build.mjs).
    (OUT / 'harfler.txt').write_text(''.join(map(chr, sorted(common))) + '\n', encoding='utf-8')
    licence = []
    for pack in ('asap-condensed', 'rowdies'):
        licence.append((SOURCE / pack / 'LICENSE_FONT').read_text(encoding='utf-8').strip())
    (OUT / 'OFL.txt').write_text(('\n\n' + '=' * 60 + '\n\n').join(licence) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
