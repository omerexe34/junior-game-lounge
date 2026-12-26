"""Marka yazıları ve amblemler (src/models/marks.js) çokgen olarak: parçanın üstüne sarılan baskılar aynı harfleri kullanır."""
import json, os, re
import shapely
from shapely import affinity

_T = None


def mark(name, h):
    """h: büyük harf boyu. -> ortalanmış çokgen (u okuma yönü, v yukarı)."""
    global _T
    if _T is None:
        _T = {}
        for f in ('part-marks', 'marks'):
            s = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), f'../../../src/models/{f}.js'), encoding='utf8').read()
            _T.update(json.loads(s[s.index(' = {') + 3 : s.rindex('}') + 1]))
    w, d = _T[name]
    g = shapely.Polygon()
    for ring in re.findall(r'M[^z]*z', d):
        m = re.match(r'M(-?\d+) (-?\d+)', ring)
        x, y = int(m[1]), int(m[2])
        P = [(x, y)]
        for c, a in re.findall(r'([hvl])([^hvlz]*)', ring[m.end():]):
            v = [int(q) for q in re.findall(r'-?\d+', a)]
            x, y = (x + v[0], y) if c == 'h' else (x, y + v[0]) if c == 'v' else (x + v[0], y + v[1])
            P.append((x, y))
        g = g.symmetric_difference(shapely.Polygon(P).buffer(0))  # iç halka delik açar
    k = h / 200
    return affinity.scale(affinity.translate(affinity.scale(g, 1, -1, origin=(0, 0)), -w / 2, -100), k, k, origin=(0, 0))


def text(names, h, gap=0.45):
    """Birden çok yazıyı yan yana dizer; gap: araları (harf boyuna oran)."""
    out, x = [], 0
    for n in names:
        g = mark(n, h)
        a, _, b, _ = g.bounds
        out.append(affinity.translate(g, x - a))
        x += b - a + gap * h
    g = shapely.unary_union(out)
    a, _, b, _ = g.bounds
    return affinity.translate(g, -(a + b) / 2, 0)
