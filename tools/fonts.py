#!/usr/bin/env python3
"""Arayüz yazı tiplerini oyunun kullandığı harflere indirger: src/fonts/*.woff2

Yalnız harf listesi değişince çalıştırılır; çıktılar depoda durur, derleme bu betiğe gerek duymaz.
    pip install fonttools brotli && python3 tools/fonts.py [indirilen paketlerin klasörü]

Sofia Sans Extra Condensed Black Italic (iri yazı) ve Sofia Sans Condensed (metin); Kiril ve Yunan harfleri de vardır, yeni dil gelince buraya eklenir.
Kaynak: @expo-google-fonts paketlerindeki tam TTF'ler (npm pack ile indirilir, node_modules'a girmez). @fontsource dosyaları Latin ve
Latin-ext diye ikiye bölünmüş gelir; ğ ş ı İ ile öbür harfler ayrı dosyaya düşünce aradaki harf boşlukları (kern) kaybolur.
"""
import subprocess
import sys
import tarfile
import tempfile
from io import BytesIO
from pathlib import Path

from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
PACKS = ('sofia-sans-extra-condensed', 'sofia-sans-condensed')
OUT = ROOT / 'src' / 'fonts'

ASCII = ''.join(map(chr, range(0x20, 0x7F)))
TURKISH = 'ÇĞİÖŞÜçğıöşüÂÎÛâîû'
LOANS = 'ÀÁÄÈÉÊÑàáäèéêñóôß'  # yer ve kişi adları
SIGNS = '\u00a0\u00ad·×÷°±²³½«»‘’“”–—…•‹›€−←↑→↓≈≤≥∞©®™§£¥'
COIN = 0xE000  # oyunun parası: src/i18n/index.js coins()
TEXT = ['kern', 'liga', 'locl', 'tnum', 'lnum', 'ccmp', 'mark', 'case']
FACES = [  # çıktı, kaynak, süs özellikleri. Rakamlar "tabular-nums" ile eşit endedir: süre koşarken yazı oynamaz
    ('sofia-dar-900i', 'sofia-sans-extra-condensed/900Black_Italic/SofiaSansExtraCondensed_900Black_Italic.ttf', TEXT),
    ('sofia-600', 'sofia-sans-condensed/600SemiBold/SofiaSansCondensed_600SemiBold.ttf', TEXT),
    ('sofia-700', 'sofia-sans-condensed/700Bold/SofiaSansCondensed_700Bold.ttf', TEXT),
    ('sofia-800', 'sofia-sans-condensed/800ExtraBold/SofiaSansCondensed_800ExtraBold.ttf', TEXT),
]


GEAR = [(10, 1), (14, 1), (14.6, 4), (16.6, 4.9), (19.2, 3), (22, 5.8), (20.2, 8.4), (21, 10.4), (24, 11), (24, 15), (21, 15.6), (20.2, 17.6), (22, 20.2), (19.2, 23),
        (16.6, 21.2), (14.6, 22), (14, 25), (10, 25), (9.4, 22), (7.4, 21.2), (4.8, 23), (2, 20.2), (3.8, 17.6), (3, 15.6), (0, 15), (0, 11), (3, 10.4), (3.8, 8.4),
        (2, 5.8), (4.8, 3), (7.4, 4.9), (9.4, 4)]  # aynakol dişlisi, 24 birimlik karede, y aşağı


BOX = lambda a, b, c, d: [(a, b), (c, b), (c, d), (a, d)]
SHAPES = {  # oyun kolunun düğmeleri (src/ui/kol.js): yazı tipinde yok, telefonun yedeğine kalmasın. Aynı kare; ters dönen halka deliktir
    '▲': [[(12, 3), (22, 21), (2, 21)]], '▼': [[(2, 5), (22, 5), (12, 23)]], '◀': [[(3, 13), (21, 3), (21, 23)]], '▶': [[(3, 3), (21, 13), (3, 23)]],
    '≡': [BOX(2, 4, 22, 8), BOX(2, 11, 22, 15), BOX(2, 18, 22, 22)], '▣': [BOX(2, 3, 22, 23), BOX(5, 6, 19, 20)[::-1], BOX(8, 9, 16, 17)],
}


def add_glyph(font, name, code, pen, width, left):
    font.setGlyphOrder(font.getGlyphOrder() + [name])
    font['glyf'][name] = pen.glyph()
    font['hmtx'][name] = (width, left)
    for table in font['cmap'].tables:
        if table.isUnicode():
            table.cmap[code] = name


def add_shapes(font):
    box = font['glyf'][font.getBestCmap()[ord('0')]]
    k = (box.yMax - box.yMin) * 0.8 / 24
    cy = (box.yMax + box.yMin) / 2
    for char, rings in SHAPES.items():
        pen = TTGlyphPen(None)
        for ring in rings:
            points = [(round((x + 2) * k), round(cy + (13 - y) * k)) for x, y in ring]
            pen.moveTo(points[0])
            for q in points[1:]:
                pen.lineTo(q)
            pen.closePath()
        add_glyph(font, 'kol%04x' % ord(char), ord(char), pen, round(28 * k), round((min(x for r in rings for x, _ in r) + 2) * k))


def add_coin(font):
    """Para işaretini yazı tipine ekler: sekiz dişli, ortası delik aynakol. Rakam boyunda durur; harf gibi aktığı için tek düğümlü yazıda,
    tuvalde ve düğmede ayrı bir resim gerekmez."""
    box = font['glyf'][font.getBestCmap()[ord('0')]]
    low, high = box.yMin, box.yMax
    k = (high - low) * 0.94 / 24
    gap, cy = round(k * 3), (high + low) / 2
    at = lambda x, y: (round(gap + x * k), round(cy + (13 - y) * k))
    pen = TTGlyphPen(None)
    pen.moveTo(at(*GEAR[0]))
    for q in GEAR[1:]:
        pen.lineTo(at(*q))
    pen.closePath()
    r = 4.7
    c = r * 0.414
    hole = [(12 - c, 13 - r), (12 - r, 13 - c), (12 - r, 13 + c), (12 - c, 13 + r), (12 + c, 13 + r), (12 + r, 13 + c), (12 + r, 13 - c), (12 + c, 13 - r)]  # delik ters yönde
    pen.qCurveTo(*[at(*q) for q in hole], None)
    pen.closePath()
    add_glyph(font, 'coin', COIN, pen, round(24 * k + gap * 1.5), gap)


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
    add_shapes(font)
    wanted = set(map(ord, ASCII + TURKISH + LOANS + SIGNS)) | {COIN} | set(map(ord, SHAPES))
    missing = sorted(wanted - set(font.getBestCmap()))
    tool = Subsetter(options)
    tool.populate(unicodes=wanted)
    tool.subset(font)
    font.flavor = 'woff2'
    data = BytesIO()
    font.save(data)
    return data.getvalue(), sorted(font.getBestCmap()), ''.join(map(chr, missing))


def fetch(folder):
    """Paketleri klasöre indirip açar: <klasör>/<paket>/..."""
    for pack in PACKS:
        if (folder / pack).is_dir():
            continue
        name = subprocess.run(['npm', 'pack', '--silent', '@expo-google-fonts/' + pack], cwd=folder, check=True, capture_output=True, text=True).stdout.split()[-1]
        with tarfile.open(folder / name) as tar:
            for m in tar.getmembers():
                m.name = m.name.replace('package/', pack + '/', 1)
                tar.extract(m, folder, filter='data')


def main():
    source = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
    fetch(source)
    OUT.mkdir(parents=True, exist_ok=True)
    common = None
    for name, file, features in FACES:
        data, chars, missing = subset(source / file, features)
        (OUT / (name + '.woff2')).write_bytes(data)
        common = set(chars) if common is None else common | set(chars)
        print(f'{name}: {len(data) / 1024:.1f} KB, {len(chars)} harf' + (f', yazı tipinde yok: {missing}' if missing else ''))
    # Derleme, metinlerde bu listenin dışında bir harf görürse uyarır (tools/build.mjs).
    (OUT / 'harfler.txt').write_text(''.join(map(chr, sorted(common))) + '\n', encoding='utf-8')
    # İki paketin lisansı aynıdır (tek proje)
    (OUT / 'OFL.txt').write_text((source / PACKS[0] / 'LICENSE_FONT').read_text(encoding='utf-8').strip() + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
