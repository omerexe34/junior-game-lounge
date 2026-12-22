#!/usr/bin/env python3
"""Arayüz yazı tiplerini oyunun kullandığı harflere indirger: src/fonts/*.woff2

Yalnız harf listesi değişince çalıştırılır; çıktılar depoda durur, derleme bu betiğe gerek duymaz.
    pip install fonttools brotli && npm install && python3 tools/fonts.py

Kaynak: @expo-google-fonts paketlerindeki tam TTF'ler. @fontsource dosyaları Latin ve Latin-ext diye
ikiye bölünmüş gelir; ğ ş ı İ ile öbür harfler ayrı dosyaya düşünce aradaki harf boşlukları (kern) kaybolur.
"""
import sys
from io import BytesIO
from pathlib import Path

from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'node_modules' / '@expo-google-fonts'
OUT = ROOT / 'src' / 'fonts'

ASCII = ''.join(map(chr, range(0x20, 0x7F)))
TURKISH = 'ÇĞİÖŞÜçğıöşüÂÎÛâîû'
LOANS = 'ÀÁÄÈÉÊÑàáäèéêñóôß'  # yer ve kişi adları
SIGNS = '\u00a0\u00ad·×÷°±²³½«»‘’“”–—…•‹›₺€−←↑→↓≈≤≥©®™§'
FACES = [  # çıktı, kaynak, süs özellikleri
    ('asap-condensed-500', 'asap-condensed/500Medium/AsapCondensed_500Medium.ttf', ['kern', 'liga', 'locl', 'tnum', 'ccmp']),
    ('asap-condensed-700', 'asap-condensed/700Bold/AsapCondensed_700Bold.ttf', ['kern', 'liga', 'locl', 'tnum', 'ccmp']),
    ('rowdies-700', 'rowdies/700Bold/Rowdies_700Bold.ttf', ['kern', 'liga', 'locl', 'ccmp']),
]


def subset(source, features):
    options = Options()
    options.flavor = 'woff2'
    options.layout_features = features
    options.hinting = False          # telefonda ve yeni ekranlarda kullanılmaz, dosyanın üçte biridir
    options.desubroutinize = True
    options.name_IDs = [0, 1, 2, 13, 14]  # telif ve lisans satırları dosyada kalır
    options.notdef_outline = True
    font = TTFont(source)
    wanted = set(map(ord, ASCII + TURKISH + LOANS + SIGNS))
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
