"""Hızlı önizleme: Embree ile ışın izleme, yumuşak normal, gölge, AO ve stüdyo yansıması. Oyunun gölgelendiricisi değildir; biçimi görmek içindir."""
import numpy as np
from PIL import Image
from trimesh.ray.ray_pyembree import RayMeshIntersector
import trimesh
from .mesh import MATS, unit


def rgb(h): h = h.lstrip('#'); c = np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)]) / 255; return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


# malzeme -> renk, pürüz, metal, vernik
LOOK = {'paint': ('#23262b', .4, 0, 1), 'paintB': ('#ff8a1f', .4, 0, 1), 'weld': ('#23262b', .5, 0, .6), 'lowers': ('#ff8a1f', .35, 0, 1), 'crown': ('#17181a', .42, .55, 0), 'stanchion': ('#b98a3a', .16, 1, 0), 'ano': ('#1a1b1e', .38, .6, 0), 'anoC': ('#ff8a1f', .32, .85, 0),
        'alloy': ('#b9bdc1', .34, 1, 0), 'steel': ('#8d9196', .3, 1, 0), 'rotor': ('#b4b8bb', .3, 1, 0), 'rubber': ('#17181a', .85, 0, 0), 'tread': ('#1b1b1c', .9, 0, 0), 'wall': ('#1f1f20', .8, 0, 0), 'rim': ('#1b1c1e', .42, .3, .2), 'spoke': ('#2a2c2f', .35, .9, 0), 'nipple': ('#ff8a1f', .35, .9, 0),
        'plastic': ('#1d1e21', .6, 0, 0), 'saddle': ('#1a1b1d', .7, 0, 0), 'spring': ('#ff8a1f', .38, 0, .7), 'shock': ('#1c1d20', .35, .6, 0), 'shockC': ('#c9352b', .3, .9, 0), 'chain': ('#b4b9be', .3, 1, 0), 'cassette': ('#9ea3a8', .3, 1, 0), 'ring': ('#25272b', .4, .7, 0), 'crank': ('#1c1d20', .4, .6, 0),
        'pedal': ('#ff8a1f', .4, .8, 0), 'lever': ('#c5c9cd', .3, 1, 0), 'brake': ('#1c1d20', .4, .6, 0), 'brakeC': ('#c9352b', .35, .9, 0), 'grip': ('#161718', .85, 0, 0), 'hose': ('#101112', .5, 0, 0), 'post': ('#1a1b1d', .25, .7, 0), 'carbon': ('#141518', .35, 0, 1), 'link': ('#202226', .38, .6, 0),
        'stem': ('#1c1d20', .4, .6, 0), 'bar': ('#1a1b1d', .45, .2, 0), 'dark': ('#0c0c0d', .8, 0, 0), 'label': ('#e9e6dc', .5, 0, 0), 'pad': ('#26282c', .8, 0, 0)}


def _env(d, rough):
    """Stüdyo: üstte uzun softbox, iki yan ışık, gri zemin/duvar. rough büyüdükçe yumuşar."""
    s = 0.02 + rough[:, None] * 0.55; soft = lambda x, e: 1 / (1 + np.exp(-(x - e) / s[:, 0])); up = d[:, 1]
    base = 0.05 + 0.16 * np.clip(up * 0.5 + 0.5, 0, 1); base = np.where(up < 0, 0.05 + 0.10 * soft(-up, 0.05), base)
    top = soft(up, 0.72) * soft(0.55 - np.abs(d[:, 0] - 0.1), 0.0) * 3.2; side = soft(0.30 - np.abs(up - 0.28), 0) * (soft(d[:, 0], 0.55) * 1.7 + soft(-d[:, 0], 0.6) * 1.2); back = soft(0.2 - np.abs(up - 0.45), 0) * soft(np.abs(d[:, 2]), 0.7) * 1.1
    e = (base + top + side + back) / (1 + 0.6 * rough); return e


def render(parts, path, eye, at, fov=28, size=(1200, 800), look=None, ss=2, ground=0.0, ao=10, bg=(0.62, 0.65, 0.68), sun=(0.45, 0.8, 0.4), up=(0, 1, 0)):
    """parts: [(v, n, t, mat)] ya da [Part]. look: malzeme adı -> (renk, pürüz, metal, vernik) değişiklikleri."""
    L = {**LOOK, **(look or {})}; V, N, T, M, k = [], [], [], [], 0
    for p in parts: v, n, t, m = p.arrays()[:4] if hasattr(p, 'arrays') else p; V.append(v); N.append(n); T.append(t + k); M.append(m); k += len(v)
    V, N, T, M = np.vstack(V), np.vstack(N), np.vstack(T), np.concatenate(M); gi = -1
    if ground is not None: b = len(V); g = 6; V = np.vstack([V, [[-g, ground, -g], [g, ground, -g], [g, ground, g], [-g, ground, g]]]); N = np.vstack([N, np.tile([0, 1, 0], (4, 1))]); gi = len(T); T = np.vstack([T, [[b, b + 2, b + 1], [b, b + 3, b + 2]]]); M = np.concatenate([M, np.full(4, 255, np.uint8)])
    I = RayMeshIntersector(trimesh.Trimesh(V, T, process=False), scale_to_box=False); W, H = size[0] * ss, size[1] * ss; eye, at = np.asarray(eye, float), np.asarray(at, float); f = unit(at - eye); r = unit(np.cross(f, up)); u = np.cross(r, f); k = np.tan(np.radians(fov) / 2)
    x = (np.arange(W) + .5) / W * 2 - 1; y = 1 - (np.arange(H) + .5) / H * 2; X, Y = np.meshgrid(x, y); D = unit(f + X.reshape(-1, 1) * k * W / H * r + Y.reshape(-1, 1) * k * u); img = np.tile(np.array(bg), (len(D), 1)) * (0.9 + 0.12 * Y.reshape(-1, 1))
    tri = I.intersects_first(np.tile(eye, (len(D), 1)), D); hit = np.where(tri >= 0)[0]; q = tri[hit]; A, B, C = V[T[q, 0]], V[T[q, 1]], V[T[q, 2]]; d = D[hit]; e1, e2 = B - A, C - A; ng = np.cross(e1, e2); t = ((A - eye) * ng).sum(1) / np.where(np.abs((d * ng).sum(1)) < 1e-14, 1e-14, (d * ng).sum(1)); P = eye + d * t[:, None]
    w = P - A; den = np.maximum((ng * ng).sum(1), 1e-20); b2 = (np.cross(w, e2) * ng).sum(1) / den; b3 = (np.cross(e1, w) * ng).sum(1) / den; n = unit(N[T[q, 0]] * (1 - b2 - b3)[:, None] + N[T[q, 1]] * b2[:, None] + N[T[q, 2]] * b3[:, None]); back = (n * d).sum(1) > 0; ng = unit(ng); ng[(ng * d).sum(1) > 0] *= -1
    n[back] = unit(n[back] - 2 * (n[back] * d[back]).sum(1)[:, None] * d[back] * 0.5); m = M[T[q, 0]]; tab = np.array([[*rgb(L[k_][0]), *L[k_][1:]] for k_ in MATS] + [[0, 0, 0, 0, 0, 0]] * (256 - len(MATS)), float); tab[255] = [0.42, 0.43, 0.44, .9, 0, 0]; c = tab[m]; col, ro, me, cc = c[:, :3], c[:, 3], c[:, 4], c[:, 5]
    O = P + ng * 3e-4; s = unit(np.array(sun, float)); sh = ~I.intersects_any(O, np.tile(s, (len(O), 1))) if len(O) else np.zeros(0, bool); rng = np.random.default_rng(1); occ = np.zeros(len(P))
    for i in range(ao): h = unit(rng.normal(size=P.shape)); h = unit(n + h * 0.98); occ += ~I.intersects_any(O, h)
    occ = occ / max(ao, 1) if ao else np.ones(len(P)); v = -d; refl = d - 2 * (d * n).sum(1)[:, None] * n; nv = np.clip((n * v).sum(1), 0.02, 1); fr = (1 - nv) ** 5
    hemi = (0.30 + 0.34 * (n[:, 1] * 0.5 + 0.5))[:, None] * np.array([0.95, 1.0, 1.08]); nl = np.clip((n * s).sum(1), 0, 1) * sh; diff = col * (1 - me[:, None]) * (hemi * occ[:, None] + nl[:, None] * np.array([1.9, 1.8, 1.62]))
    f0 = 0.04 * (1 - me[:, None]) + col * me[:, None]; ks = f0 + (1 - f0) * fr[:, None] * (1 - ro[:, None]) ; so = np.clip(occ * 1.25, 0, 1)[:, None]; hv = unit(v + s); a2 = np.maximum(ro, 0.06) ** 4; ndh = np.clip((n * hv).sum(1), 0, 1); dd = a2 / (np.pi * (ndh ** 2 * (a2 - 1) + 1) ** 2); spec = ks * (_env(refl, ro)[:, None] * so * 1.5 + np.minimum(dd * nl, 12)[:, None] * 0.35 * 1.8)
    coat = cc * (0.04 + 0.96 * fr * 0.7); clr = _env(refl, np.full(len(P), 0.05)) * so[:, 0] * 1.5; out = (diff + spec) * (1 - coat[:, None] * 0.7) + (coat * clr)[:, None]; img[hit] = out
    img = img * 0.95; img = np.clip((img * (2.51 * img + 0.03)) / (img * (2.43 * img + 0.59) + 0.14), 0, 1); img = np.where(img <= 0.0031308, img * 12.92, 1.055 * img ** (1 / 2.4) - 0.055).reshape(H, W, 3)
    if ss > 1: img = img.reshape(size[1], ss, size[0], ss, 3).mean((1, 3))
    Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)).save(path)


def sheet(paths, out, cols=2):
    ims = [Image.open(p) for p in paths]; w, h = ims[0].size; r = -(-len(ims) // cols); S = Image.new('RGB', (w * cols, h * r))
    for i, m in enumerate(ims): S.paste(m, (i % cols * w, i // cols * h))
    S.save(out)
