"""Sürücü iskeleti (rider-rig.js'in Python karşılığı) ve gövdenin iskelete oturtulması.

Rig: kemik adları, bağlama matrisleri ve örnek duruşlar (.preview/models/rig.json; üreten: tools/models/rig.mjs).
skin(v, W, M): doğrusal deri. unskin: duruştaki noktayı bağlama uzayına geri taşır (kumaş sürüş duruşunda biçimlenir, bağlama uzayında saklanır).
"""
import json, os
import numpy as np
from .mesh import unit

ROOT = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../../..')


def quat(q):
    x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def mat(p, q): m = np.eye(4); m[:3, :3] = quat(q); m[:3, 3] = p; return m
def frame(y, z):
    """Sütunları x, y, z olan dik çatkı: y uzunluk ekseni, z ön ipucu."""
    y = unit(np.asarray(y, float)); z = np.asarray(z, float); z = unit(z - y * (z @ y)); return np.stack([np.cross(y, z), y, z], 1)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


class Rig:
    def __init__(self, path=None):
        J = json.load(open(path or ROOT + '/.preview/models/rig.json')); self.id = J['bones']; self.side = J['sideN']; self.n = J['count']; self.L = J['L']; self.joint = {k: np.array(v) for k, v in J['joints'].items()}
        self.bind = np.stack([mat(p, q) for p, q in zip(J['bind']['p'], J['bind']['q'])]); self.inv = np.linalg.inv(self.bind); self.raw = J['poses']
        self.fl = [f['len'][2] for f in J['finger']] + [J['thumb']['len'][2]]; self.points = {k: {a: np.array(b) for a, b in v.get('points', {}).items()} for k, v in J['poses'].items()}
        self.poses = {k: np.stack([mat(p, q) for p, q in zip(v['p'], v['q'])]) @ self.inv for k, v in J['poses'].items()}
        self.names = [''] * self.n
        for k, i in self.id.items():
            self.names[i] = k + ('.L' if i >= 6 else '')
            if i >= 6: self.names[i + self.side] = k + '.R'
    def __call__(self, name, s=0): i = self.id[name]; return i + (self.side if s and i >= 6 else 0)
    def pos(self, name, s=0): return self.bind[self(name, s), :3, 3]


def blend(W, M): return np.einsum('vb,bij->vij', W, M)
def skin(v, W, M, n=None):
    A = blend(W, M); p = np.einsum('vij,vj->vi', A[:, :3, :3], v) + A[:, :3, 3]
    if n is None: return p
    return p, unit(np.einsum('vij,vj->vi', A[:, :3, :3], n))
def unskin(p, W, M, n=None):
    A = np.linalg.inv(blend(W, M)); v = np.einsum('vij,vj->vi', A[:, :3, :3], p) + A[:, :3, 3]
    if n is None: return v
    return v, unit(np.einsum('vij,vj->vi', A[:, :3, :3], n))


def helpers(W, rig):
    """Eklem kemikleri (dirsek, diz, omuz, kalça) iki komşunun yarı açısıyla döner: geçiş bölgesini onlara verir, eklem çökmez."""
    W = W.copy(); c = lambda n, s: rig(n, s)
    for s in (0, 1):
        for a, b, h in (('arm', 'fore', 'elbow'), ('thigh', 'shin', 'knee')):
            A, B = W[:, c(a, s)].copy(), W[:, c(b, s)].copy(); m = np.minimum(A, B); W[:, c(h, s)] += 2 * m; W[:, c(a, s)] -= m; W[:, c(b, s)] -= m
        A = W[:, c('arm', s)].copy(); R = W[:, c('clav', s)] + W[:, rig('chest')]; m = np.minimum(A, R); W[:, c('shoulder', s)] += 2 * m; W[:, c('arm', s)] -= m; k = 1 - m / np.maximum(R, 1e-9); W[:, c('clav', s)] *= k; W[:, rig('chest')] *= k
        A = W[:, c('thigh', s)].copy(); R = W[:, rig('pelvis')].copy(); m = np.minimum(A, R); W[:, c('hip', s)] += 2 * m; W[:, c('thigh', s)] -= m; W[:, rig('pelvis')] -= m
    return np.maximum(W, 0) / np.maximum(W.sum(1), 1e-9)[:, None]


def top4(W):
    """En ağır dört kemik: (nv,4) numara, (nv,4) ağırlık (0..255, toplamı 255)."""
    i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w = w / w.sum(1, keepdims=True) * 255; q = np.floor(w).astype(int); r = 255 - q.sum(1); o = np.argsort(-(w - q), 1)
    for k in range(4): q[np.arange(len(q)), o[:, k]] += (r > k)
    return np.where(q > 0, i, 0).astype(np.uint8), q.astype(np.uint8)


# MakeHuman kemiği -> iskeletteki kemik (yan kemikler .L/.R ile)
MAP = {'root': 'pelvis', 'pelvis': 'pelvis', 'spine05': 'pelvis', 'spine04': 'spine', 'spine03': 'spine', 'spine02': 'chest', 'spine01': 'chest', 'breast': 'chest', 'clavicle': 'clav', 'shoulder01': 'clav', 'neck01': 'neck', 'neck02': 'neck', 'neck03': 'neck', 'upperarm01': 'arm', 'upperarm02': 'arm', 'lowerarm01': 'fore', 'lowerarm02': 'twist', 'wrist': 'hand',
       'upperleg01': 'thigh', 'upperleg02': 'thigh', 'lowerleg01': 'shin', 'lowerleg02': 'shin', 'foot': 'foot', **{f'metacarpal{i}': 'hand' for i in range(1, 5)}, **{f'finger{i + 2}-{j + 1}': f'f{i}' + 'abc'[j] for i in range(4) for j in range(3)}, **{f'finger1-{j + 1}': 't' + 'abc'[j] for j in range(3)}}


class Human:
    """Ham gövde (desimetre) -> iskeletin bağlama duruşu (metre)."""
    S, HAND = 0.106, 0.88  # gövde ve el ölçeği

    def __init__(self, rig=None, path=None):
        D = np.load(path or ROOT + '/tools/models/human/govde.npz'); self.rig = R = rig or Rig(); self.F, self.FT, self.UV = D['F'].astype(int), D['FT'].astype(int), D['UV']; self.region = D['region']; self.names = [str(b) for b in D['bones']]; self.head, self.tail = D['head'], D['tail']; V = D['V'].astype(float); nv = len(V)
        W = np.zeros((nv, R.n)); vi = np.repeat(np.arange(nv), np.diff(D['wOff'])); bi = D['wBone']; to = np.array([self._to(b) for b in self.names]); np.add.at(W, (vi, to[bi]), D['wVal']); bad = W.sum(1) < 1e-6; W[bad, R('head')] = 1; W /= W.sum(1, keepdims=True); self.W0 = W
        self.V0 = V; self.fit()

    def _to(self, b):
        s = 1 if b.endswith('.R') else 0; k = b[:-2] if b[-2:] in ('.L', '.R') else b; R = self.rig
        if k in MAP: return R(MAP[k], s)
        return R('toe', s) if k.startswith('toe') else R('head')

    def j(self, name, end=0): i = self.names.index(name); return (self.tail if end else self.head)[i]

    def fit(self):
        R, S = self.rig, self.S; A = np.tile(np.eye(4), (R.n, 1, 1)); hip = (self.j('upperleg01.L') + self.j('upperleg01.R')) / 2
        def put(name, s, p, q, Rm=np.eye(3), d=None, k=1.0, S=S):
            """p (dm) -> q (m); Rm dönme, d doğrultusunda k kat uzama."""
            M = np.eye(3) * S if d is None else S * (np.eye(3) + (k - 1) * np.outer(unit(d), unit(d))); m = np.eye(4); m[:3, :3] = Rm @ M; m[:3, 3] = q - m[:3, :3] @ p; A[R(name, s)] = m; return m
        base = put('pelvis', 0, hip, np.array([0, R.joint['hip'][1], 0.0])); front = np.array([0, 0, 1.0]); at = lambda m, p: m[:3, :3] @ p + m[:3, 3]
        for n in ('spine', 'chest', 'neck'): A[R(n)] = base
        A[R('neck')] = base.copy(); A[R('neck')][:3, 3] += [0, 0, -0.008]; A[R('head')] = base.copy(); A[R('head')][:3, 3] += [0, 0.004, -0.018]; A[R('lids')] = A[R('head')]
        for s, e in ((0, '.L'), (1, '.R')):
            sh, el, wr = self.j('upperarm01' + e), self.j('lowerarm01' + e), self.j('wrist' + e); jS, jE, jW = R.pos('arm', s), R.pos('fore', s), R.pos('hand', s); m = base.copy(); m[:3, 3] += (jS - at(base, sh)) * 0.6; A[R('clav', s)] = m
            f0, f1 = frame(el - sh, wr - el), frame(jE - jS, front); put('arm', s, sh, jS, f1 @ f0.T, el - sh, np.linalg.norm(jE - jS) / np.linalg.norm(el - sh) / S); put('shoulder', s, sh, jS, _half(f1 @ f0.T))
            g0, g1 = frame(wr - el, sh - el), frame(jW - jE, front); k = np.linalg.norm(jW - jE) / np.linalg.norm(wr - el) / S; put('fore', s, el, jE, g1 @ g0.T, wr - el, k); put('elbow', s, el, jE, _mid(f1 @ f0.T, g1 @ g0.T))
            sg = 1 if s == 0 else -1; hY = self.j('finger3-1' + e) - wr; hX = (self.j('finger2-1' + e) - self.j('finger5-1' + e)) * sg; h0 = frame(hY, np.cross(hX, hY)); h1 = R.bind[R('hand', s), :3, :3]; Rh = h1 @ h0.T; HS = S * self.HAND; put('hand', s, wr, jW, Rh, S=HS)
            put('twist', s, el, jE, _twist(g1 @ g0.T, Rh, jW - jE), wr - el, k)
            for fi in range(5):
                nm = [f'finger{(fi + 2) if fi < 4 else 1}-{j + 1}{e}' for j in range(3)]; bn = [(f'f{fi}' if fi < 4 else 't') + 'abc'[j] for j in range(3)]
                for j in range(3):
                    p0, p1 = self.j(nm[j]), self.j(nm[j], 1); q0 = R.pos(bn[j], s); b1 = R.bind[R(bn[j], s), :3, :3]; q1 = R.pos(bn[j + 1], s) if j < 2 else q0 + b1[:, 1] * R.fl[fi]; up0 = h0[:, 2] if fi < 4 else np.cross(p1 - p0, h0[:, 2]) * -sg
                    if fi < 4: Rf = b1 @ frame(p1 - p0, up0).T
                    else: Rf = _minrot(Rh @ unit(p1 - p0), unit(q1 - q0)) @ Rh
                    put(bn[j], s, p0, q0, Rf, p1 - p0, np.linalg.norm(q1 - q0) / np.linalg.norm(p1 - p0) / HS, S=HS)
            hp, kn, an = self.j('upperleg01' + e), self.j('lowerleg01' + e), self.j('foot' + e); jH, jK, jA = R.pos('thigh', s), R.pos('shin', s), R.pos('foot', s); p = np.linalg.inv(base)[:3, :3] @ (jH - base[:3, 3])
            f0, f1 = frame(kn - p, front), frame(jK - jH, front); put('thigh', s, p, jH, f1 @ f0.T, kn - p, np.linalg.norm(jK - jH) / np.linalg.norm(kn - p) / S); put('hip', s, p, jH, _half(f1 @ f0.T)); g0, g1 = frame(an - kn, front), frame(jA - jK, front); put('shin', s, kn, jK, g1 @ g0.T, an - kn, np.linalg.norm(jA - jK) / np.linalg.norm(an - kn) / S); put('knee', s, kn, jK, _mid(f1 @ f0.T, g1 @ g0.T))
            put('foot', s, an, jA); A[R('toe', s)] = A[R('foot', s)]
        self.A = A; self.W = helpers(self.W0, R); self.V = np.einsum('vij,vj->vi', np.einsum('vb,bij->vij', self.W, A)[:, :3], np.c_[self.V0, np.ones(len(self.V0))]); self.N = normals(self.V, tri(self.F))


def _rotvec(R): from scipy.spatial.transform import Rotation as Q; return Q.from_matrix(R).as_rotvec()
def _fromvec(r): from scipy.spatial.transform import Rotation as Q; return Q.from_rotvec(r).as_matrix()
def _half(R): return _fromvec(_rotvec(R) * 0.5)
def _mid(A, B): return _fromvec(_rotvec(B @ A.T) * 0.5) @ A
def _twist(A, B, axis): r = _rotvec(B @ A.T); a = unit(axis); return _fromvec(a * (r @ a) * 0.5) @ A
def _minrot(a, b): c = np.cross(a, b); s = np.linalg.norm(c); return np.eye(3) if s < 1e-9 else _fromvec(c / s * np.arctan2(s, a @ b))
def tri(F): F = np.asarray(F); return np.vstack([F[:, [0, 1, 2]], F[:, [0, 2, 3]]])[:, :] if F.shape[1] == 4 else F
def normals(v, t):
    n = np.zeros_like(v); g = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    for k in range(3): np.add.at(n, t[:, k], g)
    return unit(n + 1e-20)
