"""Sürücü parçaları: python3 tools/models/gear.py gear.forma [parça,parça] [--view] [--level 2] [--bake] [--pose atak] [--alt gogus]
Modül: tools/models/gear/<ad>.py içinde PARTS = {ad: işlev(H) -> SPart}. H: jf.body.Human (gövde, H.rig iskelet). İsteğe bağlı: META, VIEWS (ad -> (göz, bakılan, açı)), WITH (önizlemede gövdenin üstüne giydirilecek başka parçalar), SKIN = False (gövdeyi çizme),
MAPS(P): doku dosyaları yazar, KAYNAK: modülün okuduğu öteki dosyalar (tools/models içinden; değişince önbellek yenilenir). Değişmeyen parçalar önbellekten gelir. Çıktı: assets/models/<ad>.bin ve .preview/models/<ad>.png"""
import argparse, hashlib, importlib, inspect, os, pickle, sys, time
from multiprocessing import get_context
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); ROOT = os.path.abspath(HERE + '/../..'); OUT = ROOT + '/.preview/models'; CACHE = OUT + '/cache-gear'
os.environ.setdefault('OMP_NUM_THREADS', '1'); os.environ.setdefault('OPENBLAS_NUM_THREADS', '1'); os.environ.setdefault('NUMBA_NUM_THREADS', '1')
import numpy as np  # noqa: E402
from jf import body as B, mesh as M, soft, view  # noqa: E402


def _key(mod, fn, name):
    src = inspect.getsource(mod)
    for f in getattr(mod, 'PARTS', {}).values():
        if f is not fn and inspect.isfunction(f) and f.__name__ != '<lambda>': src = src.replace(inspect.getsource(f), '')
    lib = ''.join(open(f'{HERE}/jf/{f}', encoding='utf8').read() for f in ('sdf.py', 'mesh.py', 'body.py', 'cloth.py', 'pbd.py')); h = hashlib.sha1((src + name + lib + open(OUT + '/rig.json').read()).encode()); [h.update(open(f'{HERE}/{f}', 'rb').read()) for f in getattr(mod, 'KAYNAK', ())]; return h.hexdigest()[:16]
def _run(a):
    modname, name = a; mod = importlib.import_module(modname); fn = mod.PARTS[name]; path = f'{CACHE}/{modname}.{name}.{_key(mod, fn, name)}.pkl'
    if os.path.exists(path): return name, path, 0
    t = time.time(); p = fn(B.Human()); os.makedirs(CACHE, exist_ok=True)
    for f in os.listdir(CACHE):
        if f.startswith(f'{modname}.{name}.') and f.count('.') == path.split('/')[-1].count('.'): os.remove(f'{CACHE}/{f}')
    pickle.dump((p.name, p.arrays(), p.soft(), p.opt, getattr(p, 'extra', None)), open(path + '.tmp', 'wb')); os.replace(path + '.tmp', path); return name, path, time.time() - t
class Baked:
    def __init__(self, path): self.name, self.a, self.s, self.opt, self.extra = pickle.load(open(path, 'rb'))
    def arrays(self): return self.a
    def soft(self): return self.s
def build(modname, only=None, jobs=2):
    mod = importlib.import_module(modname); names = [n for n in mod.PARTS if not only or n in only]; t = time.time()
    with get_context('fork').Pool(min(jobs, len(names)) or 1) as pool: res = pool.map(_run, [(modname, n) for n in names], chunksize=1)
    P = {n: Baked(p) for n, p, _ in res}; print(f'{modname}: {time.time() - t:.1f} sn', ' '.join(f'{n}:{len(P[n].a[2])}' + (f'({d:.0f}s)' if d else '') for n, _, d in res)); return mod, P
def skin_part(H, pose, hide=(), trunk=True):
    """Gövde (önizleme). hide: gizlenecek kemik adları. trunk: giysinin örttüğü gövde de gizlenir (oyunda da çizilmez)."""
    F = H.F; W = H.W[F].mean(1); c = H.V[F].mean(1); k = np.ones(len(F), bool)
    if hide: k &= ~(sum(W[:, H.rig(h, s)] for h in hide for s in (0, 1)) > .5)
    if trunk: k &= ~((W[:, [H.rig(n) for n in ('pelvis', 'spine', 'chest')]].sum(1) + sum(W[:, H.rig(n, s)] for n in ('clav', 'shoulder', 'hip') for s in (0, 1)) > .5) & (np.hypot(c[:, 0], c[:, 2]) > .075 + .03 * B.smooth(1.44, 1.40, c[:, 1])))
    v = B.skin(H.V, H.W, H.rig.poses[pose]) if pose else H.V; t = B.tri(F[k]); return v, B.normals(v, B.tri(H.F)), t, np.full(len(v), soft.MID['skin'], np.uint8)
FRONT = {'on': ((1.1, .55, 2.5), None, 28), 'yan': ((2.7, .35, .2), None, 28), 'arka': ((-1.1, .75, -2.5), None, 28)}


def main():
    a = argparse.ArgumentParser(); a.add_argument('module'); a.add_argument('only', nargs='?'); a.add_argument('--view', action='store_true'); a.add_argument('--level', type=int, default=-1); a.add_argument('--bake', action='store_true'); a.add_argument('--jobs', type=int, default=2); a.add_argument('--size', default='760x720'); a.add_argument('--pose', default='atak'); a.add_argument('--alt'); a.add_argument('--views'); a.add_argument('--ao', type=int, default=8); a.add_argument('--out')
    g = a.parse_args(); mod, P = build(g.module, g.only.split(',') if g.only else None, g.jobs); short = g.module.split('.')[-1]; H = B.Human(); R = H.rig; pose = None if g.pose == 'bind' else g.pose
    if g.view:
        view.MATS = soft.MATS; view.LOOK = {**soft.LOOK, **getattr(mod, 'LOOK', {})}; t = time.time(); V = getattr(mod, 'VIEWS', FRONT); V = V(H) if callable(V) else V; keys = g.views.split(',') if g.views else list(V); lv = g.level if g.level >= 0 else None; S = [soft.posed(p, R, pose, lv, g.alt) for p in P.values()]; paths = []
        if getattr(mod, 'SKIN', True): S.append(skin_part(H, pose, getattr(mod, 'HIDE', ())))
        for m, names in getattr(mod, 'WITH', {}).items(): _, Q = build(m, names, g.jobs); S += [soft.posed(p, R, pose, lv, g.alt) for p in Q.values()]
        M4 = R.poses[pose] if pose else np.tile(np.eye(4), (R.n, 1, 1)); at0 = (M4[R('chest')] @ np.r_[R.pos('chest'), 1])[:3]
        for k in keys:
            e, at, fov = V[k][:3]; bone = V[k][3] if len(V[k]) > 3 else None  # göz: bakılana göre uzaklık; bone verilirse ikisi bağlama uzayında yazılır ve o kemikle taşınır
            if bone: m = M4[R(bone) if isinstance(bone, str) else R(*bone)]; f = lambda q: (m @ np.r_[np.array(q, float), 1])[:3]; e, at, up = f(np.add(at, e)), f(at), m[:3, 1] if m[1, 1] > .3 else (0, 1, 0)
            else: at = at0 if at is None else np.array(at, float); e = at + np.array(e, float); up = (0, 1, 0)
            path = f'{OUT}/{g.out or short}-{k}.png'; view.render(S, path, e, at, fov=fov, size=tuple(int(v) for v in g.size.split('x')), ao=g.ao, ss=1 if g.ao < 6 else 2, ground=None, up=up); paths.append(path)
        out = f'{OUT}/{g.out or short}.png'; view.sheet(paths, out, min(3, len(paths))); print(out, f'{time.time() - t:.1f} sn')
    if g.bake:
        t = time.time(); os.makedirs(ROOT + '/assets/models', exist_ok=True); v, _, tr, _ = skin_part(H, 'atak', trunk=False); meta = mod.META(P) if callable(getattr(mod, 'META', None)) else getattr(mod, 'META', {}); soft.write(f'{ROOT}/assets/models/{short}.bin', P, R, (v, tr), meta)
        if hasattr(mod, 'MAPS'): mod.MAPS(P)
        print(f'pişirme {time.time() - t:.1f} sn')


if __name__ == '__main__': main()
