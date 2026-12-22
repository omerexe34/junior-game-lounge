# Ekran görüntülerini tek sayfada birleştirir: python3 -I tools/sheet.py cikti.png sutun a.png b.png ...
import sys
from PIL import Image, ImageDraw
out, n, fs = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
im = [Image.open(f).convert('RGB') for f in fs]; w, h = im[0].size
s = Image.new('RGB', (w * n, h * -(-len(im) // n)))
for i, m in enumerate(im):
    s.paste(m, (i % n * w, i // n * h)); ImageDraw.Draw(s).text((i % n * w + 8, i // n * h + 40), fs[i].split('/')[-1], fill='red')
s.save(out)
