"""Rokko Baxxer'in dar bacaklısı (Santa Luz V12): alt bacak iç borudan yalnız 3 mm kalın, yanağı düz; ayak ince, dingil kelepçesi bacağın önünde ayrı bir yuvarlak olarak görünür. Taçlar forks_rokko'nun."""
from jf.catal import *
from jf.catal import F, S
from jf import serit
from parts import forks_rokko as R

LIBS = ('jf/serit.py', 'parts/forks_rokko.py')
LOD.update(baxxer_dar=LOD['baxxer'])
D = Dim('baxxer_dar')
HOSE = (0.215, 212, 0.0236)


def lowers_():
    p = R.Cast('baxxer_dar.lowers')
    d = D
    S0, X, Z = d.S0, d.X, d.Z
    w = [(-0.0290, 0.0335), (0.0, 0.0365), (0.05, 0.0400), (0.13, 0.0425), (0.24, 0.0440), (0.34, 0.0448), (S0, 0.0450)]
    body = column(X, (-0.0290, S0), w, [(y, v + 0.0008) for y, v in w], Z, 2.7, 0.0030)
    ring = turn([(0, S0 - 0.013), (0.0232, S0 - 0.013), (0.0246, S0 - 0.0096), (0.0246, S0 - 0.0014), (0.0234, S0), (0, S0)], (X, 0, Z))
    foot = boot((0, d.rake, 0.0170), (-0.006, Z + 0.004, 0.0140), (0.040, Z + 0.003, 0.0120), 0.0560, 0.0935, 0.0050, 0.007)
    jaw = prism(F.hull2([((0, -0.0040, d.rake + 0.0165), 0.0080), ((0, 0, d.rake), 0.0180)]), 0.0580, 0.0930, 'x', 0.0030)
    mount, holes = brake_mount(d, leg=(0.006, 0.006, 0.0110), up=(0.062, 0.010, 0.0130))
    legs = S.union(S.union(body, ring, k=0.002), S.union(foot, jaw, k=0.004), k=0.007).mirror()
    cast = S.union(legs, mount, k=0.006)
    slit = S.box((X, -0.0010, d.rake + 0.022), (0.03, 0.0011, 0.022)).mirror()
    lowers(p, d, 0.0246, cast, S.union(legs, mount, k=0.008), *bore(d, 0.01008, -0.0276, 0.0112), slit, *holes, leg=0.0228)
    p.strip(
        serit.bridge(
            [
                (0, 0.41, 0, 0.388, 0.08, 0.0505, 0.006, 0.006, 0.0026, 0.0036, 0.0095, 0.0052, 0, 0.02),
                (0.012, 0.4108, 0.008, 0.388, 0.0798, 0.0505, 0.006, 0.006, 0.0026, 0.0036, 0.0095, 0.0052, 0, 0.02),
                (0.028, 0.413, 0.02, 0.3874, 0.079, 0.0505, 0.0062, 0.0062, 0.0028, 0.0036, 0.0095, 0.0052, 0, 0.02),
                (0.046, 0.41, 0.032, 0.38, 0.0775, 0.0505, 0.0066, 0.007, 0.003, 0.004, 0.01, 0.0056, 0.006, 0.016),
                (0.068, 0.393, 0.04, 0.366, 0.0735, 0.0500, 0.0074, 0.0084, 0.0034, 0.0044, 0.0108, 0.006, 0.009, 0.01),
                (0.084, 0.367, 0.045, 0.348, 0.066, 0.046, 0.008, 0.0095, 0.0038, 0.0050, 0.0114, 0.0064, 0.0075, 0.004),
                (0.0895, 0.340, 0.0490, 0.330, 0.056, 0.030, 0.0082, 0.0115, 0.004, 0.006, 0.0116, 0.0068, 0.0040, 0),
                (0.0900, 0.315, 0.0530, 0.312, 0.046, 0.020, 0.0084, 0.013, 0.0042, 0.008, 0.0118, 0.0072, 0, 0),
                (0.0885, 0.285, 0.058, 0.285, 0.034, 0.012, 0.0084, 0.014, 0.0044, 0.009, 0.0118, 0.0074, 0, 0),
            ],
            R.plate(),
            mat=R.WINDOW,
        ),
        R.FACE,
    )
    wiper(p, d)
    axle_ends(p, d, 0.0500, 0.0962, flange=0.0126, xr=0.0978, mat='ano')
    p.lathe([(0.0098, 0.0), (0.0098, -0.0050), (0.0086, -0.0064), (0, -0.0064)], (X, -0.0280, Z), (0, 1, 0), 'ano', (28, 16, 10, 6))
    bleeder(p, d, S0 - 0.0220, 180, r=0.0042, out=0.0240)
    hose_guide(p, d, *HOSE)
    return p.done()


def crown_():
    """Baxxer'in alt tacı, iç borudaki lastik takozu olmadan."""
    keep, R.bumper = R.bumper, lambda *a, **k: None
    try: return R.baxxer_crown()
    finally: R.bumper = keep


PARTS = {'baxxer_dar.lowers': lowers_, 'baxxer_dar.crown': crown_, 'baxxer_dar.top': R.baxxer_top}
META, OCCLUDERS, SCENE = wire(PARTS, {'baxxer_dar': dict(d=D, bike='firtina', hose=HOSE, top=0.0330, leg=0.0372, print=0.0228)})
GROUND = None
