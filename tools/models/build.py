"""Model üretimi: python3 tools/models/build.py <modül> [parça,parça] [--view] [--level 2] [--bake] [--jobs 2] [--size 900x620]
modül: bikes.firtina, parts.forks ... Her modülde PARTS = {ad: işlev} bulunur; işlev Part döner. Değişmeyen parçalar önbellekten gelir.
--view: modülün VIEWS bakışlarını .preview/models/<modül>.png olarak çizer. --bake: assets/models/<modül>.bin yazar."""
import argparse, hashlib, importlib, inspect, os, pickle, sys, time
from multiprocessing import get_context
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE); ROOT = os.path.abspath(HERE + '/../..'); OUT = ROOT + '/.preview/models'; CACHE = OUT + '/cache'
os.environ.setdefault('OMP_NUM_THREADS', '1'); os.environ.setdefault('OPENBLAS_NUM_THREADS', '1')
from jf import bake, view, mesh as M  # noqa: E402


KEEP = repr(bake.KEEP)  # modüller tabloya kod ekleyebilir: ilk hâli
def _lib(): return ''.join(open(f'{HERE}/jf/{f}', encoding='utf8').read() for f in ('sdf.py', 'mesh.py', 'frame.py')) + KEEP  # ağlar düzey koduyla saklanır: tablo değişince önbellek de eskir


def _key(mod, fn, name):
    """İşlevin kendi kaynağı + modülün üst düzey (işlev dışı) kodu + kütüphane + ölçüler."""
    src = inspect.getsource(mod); body = src
    for k, f in inspect.getmembers(mod, inspect.isfunction):
        if f.__module__ == mod.__name__ and k.startswith('_') is False and f is not fn and f in getattr(mod, 'PARTS', {}).values(): body = body.replace(inspect.getsource(f), '')
    spec = open(OUT + '/spec.json').read() if os.path.exists(OUT + '/spec.json') else ''
    for q in ('kadro', 'karbon', 'kalip', 'hidro', 'hidroform', 'kabartma'):
        if q in src and os.path.exists(f'{HERE}/jf/{q}.py'): body += open(f'{HERE}/jf/{q}.py', encoding='utf8').read()  # yalnız onu kullananlar eskisin
    for d in getattr(mod, 'LIBS', ()): body += open(f'{HERE}/{d}', encoding='utf8').read()  # modülün kendi yardımcı dosyaları
    for f in ('catal', 'amor'): body += open(f'{HERE}/jf/{f}.py', encoding='utf8').read() if f'jf.{f} import' in src else ''
    if 'jf.marka' in src: body += open(f'{HERE}/jf/marka.py', encoding='utf8').read() + open(f'{HERE}/../../src/models/marks.js', encoding='utf8').read()
    if hasattr(mod, 'ID'): import json; spec = json.dumps(json.loads(spec).get(mod.ID))
    elif not getattr(mod, 'SPEC', False): spec = ''
    return hashlib.sha1((body + inspect.getsource(fn) + name + _lib() + spec).encode()).hexdigest()[:16]


def _run(a):
    modname, name = a; mod = importlib.import_module(modname); fn = mod.PARTS[name]; path = f'{CACHE}/{modname}.{name}.{_key(mod, fn, name)}.pkl'
    if os.path.exists(path): return name, path, 0
    t = time.time(); p = fn(); os.makedirs(CACHE, exist_ok=True)
    for f in os.listdir(CACHE):
        if f.startswith(f'{modname}.{name}.') and f.count('.') == path.split('/')[-1].count('.'): os.remove(f'{CACHE}/{f}')
    pickle.dump((p.name, p.arrays(), getattr(p, 'opt', {})), open(path + '.tmp', 'wb')); os.replace(path + '.tmp', path); return name, path, time.time() - t


class Baked:
    """Önbellekten okunan parça (Part ile aynı arayüz)."""
    def __init__(self, path): self.name, self.a, self.opt = pickle.load(open(path, 'rb'))
    def arrays(self): return self.a
    @property
    def tris(self): return len(self.a[2])


def build(modname, only=None, jobs=2):
    mod = importlib.import_module(modname); names = [n for n in mod.PARTS if not only or n in only or any(n.startswith(q + '.') for q in only)]; t = time.time()
    with get_context('fork').Pool(min(jobs, len(names)) or 1) as pool: res = pool.map(_run, [(modname, n) for n in names], chunksize=1)
    P = {n: Baked(p) for n, p, _ in res}; print(f'{modname}: {time.time() - t:.1f} sn', ' '.join(f'{n}:{P[n].tris}' + (f'({d:.0f}s)' if d else '') for n, _, d in res)); return mod, P


def main():
    a = argparse.ArgumentParser(); a.add_argument('module'); a.add_argument('only', nargs='?'); a.add_argument('--view', action='store_true'); a.add_argument('--level', type=int, default=-1); a.add_argument('--bake', action='store_true'); a.add_argument('--jobs', type=int, default=2); a.add_argument('--size', default='900x620'); a.add_argument('--views'); a.add_argument('--ao', type=int, default=6); g = a.parse_args(); os.makedirs(OUT, exist_ok=True)
    only = g.only.split(',') if g.only else None; mod, P = build(g.module, only, g.jobs); short = g.module.split('.')[-1]; size = tuple(int(v) for v in g.size.split('x'))
    if g.view:
        t = time.time(); V = mod.VIEWS() if callable(getattr(mod, 'VIEWS', None)) else getattr(mod, 'VIEWS', {'on': ((0.6, 0.4, 0.8), (0, 0, 0), 30)}); keys = g.views.split(',') if g.views else list(V); scene = mod.SCENE(P) if hasattr(mod, 'SCENE') else list(P.values()); paths = []
        S = [bake.level(p, g.level) if g.level >= 0 else p for p in scene]
        for k in keys: e, at, fov = V[k][:3]; path = f'{OUT}/{short}-{k}.png'; view.render(S, path, e, at, fov=fov, size=size, ao=g.ao, look=getattr(mod, 'LOOK', None), ground=getattr(mod, 'GROUND', 0.0)); paths.append(path)
        out = f'{OUT}/{short}.png' if g.level < 0 else f'{OUT}/{short}-L{g.level}.png'; view.sheet(paths, out, 2 if len(paths) > 1 else 1); print(out, f'{time.time() - t:.1f} sn')
    if g.bake:
        t = time.time(); groups = {}
        for n in P: groups.setdefault(n.split('.')[0] if '.' in n else '', []).append(n)
        own = hasattr(mod, 'OCCLUDERS'); occ = mod.OCCLUDERS(P) if own else {n: o for k, ns in groups.items() for o in [bake.Occluder([P[n] for n in ns])] for n in ns}
        far = mod.FAR(P) if callable(getattr(mod, 'FAR', None)) else None if own else {n: o for k, ns in groups.items() for o in [bake.far_occluders([P[n] for n in ns])] for n in ns}
        os.makedirs(ROOT + '/assets/models', exist_ok=True); meta = mod.META() if callable(getattr(mod, 'META', None)) else getattr(mod, 'META', {}); bake.write(f'{ROOT}/assets/models/{short}.bin', P, occ, meta, far, **getattr(mod, 'BAKE', {})); print(f'pişirme {time.time() - t:.1f} sn')


if __name__ == '__main__': main()
