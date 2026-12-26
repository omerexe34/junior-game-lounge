#!/usr/bin/env python3
"""
assets/ses.bin: sürüşün gerçek örnekleri (merdiven, lastik, iniş, zincir, çatal). python3 tools/ses-paketi.py <ham klasörü>
Ham kayıtlar depoda yoktur: ElevenLabs /v1/sound-generation ile bir kez üretildi (sahibinin hesabı), adları ve istekleri KAYIT'tadır; yenisi aynı adla klasöre konup betik yeniden koşulur.
Bir kayıttaki tek vuruşlar ayıklanır, keskin tıkırtıyla katlanır, tayfı hedefe çekilir (hepsi aynı bisikletten çıkmış gibi durur), kuyruğu kesilir. Tepe ve RMS sentezinkiyle aynıdır: oyundaki düzeyler değişmez.
Biçim: u32 (büyük uçlu) JSON boyu, JSON { ad: [bayt yeri, örnek sayısı, tepe, ilk adım, ilk değer] }, ardından 4 bitlik IMA ADPCM (32 kHz tek kanal; iki örnek bir bayt, önce alt yarı). Okuyan: src/audio/ornek.js
"""
import json, os, subprocess, sys
import numpy as np
from scipy import signal
SR, HAM = 32000, sys.argv[1]
KAYIT = {
    'tas': 'fat bicycle tyre dropping onto the edge of stone steps, single hollow thuds with a stone tick', 'tik': 'small stone knocked against a stone step', 'tugla': 'tyre on brick step edge; brick set down on brick',
    'ahsap': 'tyre on hollow wooden plank steps', 'izgara': 'tyre on a steel grating step', 'inis': 'mountain bike landing hard, both tyres slam', 'zincir': 'chain slapping the chainstay', 'kadro': 'cheap loose bicycle shaken once', 'catal': 'suspension fork stroke, oil and air',
    'asfalt parke tuglayol cim toprak cakil ahsapyol islak': 'tyres rolling on asphalt, cobble, brick, grass, packed dirt, gravel, planks, wet road', 'ciyak': 'tyre skidding on dry stone', 'kazi': 'tyre skidding on dirt',
}
BANT = [(60, 150), (150, 450), (450, 900), (900, 1800), (1800, 3500), (3500, 7000), (7000, 14000)]
R = np.random.default_rng(7)
_o = {}
def oku(ad):
    if ad not in _o:
        r = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{HAM}/{ad}.mp3', '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        _o[ad] = signal.sosfilt(signal.butter(2, 45, 'hp', fs=SR, output='sos'), np.frombuffer(r, np.float32).astype(float))
    return _o[ad]
def zarf(x, ms): n = int(SR * ms / 1000); return np.sqrt(np.convolve(x * x, np.ones(n) / n, 'same'))
def vuruslar(ad, boy, esik=0.2):
    """Kaydın tek vuruşları, en temizi (arkasında ikinci vuruş olmayan, en güçlü) önde."""
    x = oku(ad); e = zarf(x, 3); m = e.max(); out = []; i = 0
    while i < len(e) - int(boy * SR):
        if e[i] > m * esik and e[i] > 2.5 * e[max(0, i - int(.02 * SR)):max(1, i - int(.008 * SR))].mean():
            pk = i + int(np.argmax(e[i:i + int(.025 * SR)])); a = i
            while a > 0 and abs(x[a]) > abs(x[pk]) * .02 and i - a < int(.006 * SR): a -= 1
            d = x[max(0, a):a + int(boy * SR)].copy(); kuyruk = e[pk + int(.09 * SR):a + int(boy * SR)]; out.append((e[pk] / m - 1.2 * (kuyruk.max() / e[pk] if len(kuyruk) else 0), d / np.abs(d).max())); i = pk + int(.14 * SR)
        else: i += 16
    return [d for _, d in sorted(out, key=lambda q: -q[0])]
def havuz(adlar, boy, n):
    """Kayıtlardan sırayla birer vuruş: art arda gelen varyantlar başka kayıttandır."""
    L = [vuruslar(a, boy) for a in adlar]; out = []; k = 0
    while len(out) < n and any(k < len(l) for l in L): out += [l[k] for l in L if k < len(l)]; k += 1
    t = len(out); return [out[i % t] if i < t else signal.resample(out[i % t], int(len(out[i % t]) * (0.93 + 0.05 * (i // t)))) for i in range(n)]
def bantlar(x):
    F = np.abs(np.fft.rfft(x, 16384)) ** 2 if len(x) < 16384 else signal.welch(x, SR, nperseg=4096)[1]; f = np.linspace(0, SR / 2, len(F)); return 10 * np.log10(np.array([F[(f >= a) & (f < b)].sum() for a, b in BANT]) / F.sum() + 1e-7)
def cek(x, hedef, en=13, k=0.85):
    """Tayfı hedefe çeker: bant başına en çok 'en' dB, geçişler yumuşak."""
    g = np.clip((np.array(hedef, float) - bantlar(x)) * k, -en - 8, en); f = np.fft.rfftfreq(2 * len(x), 1 / SR); orta = [np.log(np.sqrt(a * b)) for a, b in BANT]
    return np.fft.irfft(np.fft.rfft(x, 2 * len(x)) * 10 ** (np.interp(np.log(np.maximum(f, 1)), orta, g) / 20))[:len(x)]
def kes(x, dur, tau, hold=0.012):
    """dur sn'de biter; hold'dan sonra tau ile ek sönüm: bir basamağın kuyruğu ötekine binmez."""
    n = int(dur * SR); d = np.zeros(n); m = min(n, len(x)); d[:m] = x[:m]; t = np.arange(n) / SR; d *= np.exp(-np.maximum(0, t - hold) / tau); q = int(.012 * SR); d[-q:] *= np.linspace(1, 0, q); d[:10] *= np.linspace(0, 1, 10); return d
def bitir(x, even=None, hot=1.4):
    x = np.tanh(x / np.abs(x).max() * hot) / np.tanh(hot) * 0.9
    if even: x = x * min(1, even / np.sqrt((signal.sosfilt(signal.butter(2, 450, 'hp', fs=SR, output='sos'), x) ** 2).mean()))
    return x
def kat(ad, n, govde, tik, tikg, hedef, dur, tau, even, hot=1.4, tdur=0.02, tekrar=1):
    G = havuz(govde, max(dur, .12), n); T = havuz(tik, 0.06, n) if tik else None
    for i in range(n):
        x = kes(G[i], dur, tau)
        if T: t = kes(T[(i * 3 + 1) % n], tdur * 3, tdur / 3, .002); x[:len(t)] += tikg * t[:len(x)]
        for _ in range(tekrar): x = cek(x, hedef)
        yield f'{ad}{i}', bitir(kes(x, dur, tau * 2), even, hot)
def dongu(ad, dur, hedef=None, bas=0.6, gec=0.35, duz=0.0, hedef_rms=0.17, en=13):
    """Kayıttan dikişsiz döngü. duz: yavaş yükseliş alçalışın ne kadarı düzlenir."""
    x = oku(ad); a = int(bas * SR); n = int(dur * SR); g = int(gec * SR)
    if duz: x = x / (zarf(x, 180) + 0.1 * np.sqrt((x * x).mean())) ** duz
    x = x[a:a + n + g]; x = cek(x, hedef, en) if hedef else x; k = np.sqrt(np.linspace(0, 1, g)); d = x[:n].copy(); d[:g] = d[:g] * k + x[n:n + g] * k[::-1]
    d *= hedef_rms / np.sqrt((d * d).mean()); p = np.abs(d).max(); return np.tanh(d / .9) * .9 if p > .9 else d

P = {}
TON, TAR, TAY = [-15, -6, -4.5, -6, -11, -17, -25], [-11, -4, -4.5, -8.5, -15, -22, -30], [-26, -9, -5, -5, -10, -17, -24] # ön, arka, aradaki
TIK = ['tugla4', 'tik1', 'tugla2']; TAS = ['tas4', 'tas2', 'tas5', 'tas1']; AGIR = ['tas6', 'tas1', 'tas3', 'tas4']
P.update(kat('tac', 8, TAS, TIK, .55, TON, .15, .034, .132)); P.update(kat('toc', 8, AGIR, TIK, .22, TAR, .17, .042, .125)); P.update(kat('ta', 8, ['tik1', 'tas4', 'tas5'], TIK, .3, TAY, .07, .013, .13)); P.update(kat('tok', 6, ['tas6', 'tas4'], None, 0, [-14, -5, -4, -8, -16, -24, -32], .13, .03, .115))
P.update(kat('tugon', 6, ['tugla3', 'tugla2', 'tas5'], ['tugla4'], .8, [-18, -9, -7, -4, -7, -13, -21], .12, .02, .13, 2.4)); P.update(kat('tugar', 6, ['tugla3', 'tas6'], ['tugla2'], .5, [-13, -5, -4.5, -6.5, -12, -20, -28], .14, .03, .125, 2.4))
P.update(kat('ahson', 6, ['ahsap3', 'ahsap1', 'ahsap2'], ['tik1'], .25, [-17, -5, -3.5, -8, -16, -24, -32], .17, .038, .125, 2.4)); P.update(kat('ahsar', 6, ['ahsap2', 'ahsap3', 'ahsap1'], None, 0, [-11, -3, -5, -12, -21, -30, -38], .2, .045, .115, 2.4))
P.update(kat('izgon', 6, ['izgara3', 'izgara2'], ['izgara1'], .35, [-19, -9, -7, -5, -6.5, -11, -17], .2, .036, .11, 2.4)); P.update(kat('izgar', 6, ['izgara2', 'izgara3'], ['izgara1'], .2, [-14, -6, -5, -6.5, -9, -14, -20], .2, .036, .11, 2.4))
P.update(kat('land', 4, ['inis4', 'inis2', 'inis1', 'inis3'], ['tugla4', 'tik1'], .4, [-10, -7, -3.5, -5, -10, -17, -25], .42, .085, None, 2.8)); P.update(kat('gum', 4, ['inis2', 'inis4', 'tas3'], None, 0, [-8, -4.5, -4, -8.5, -16, -24, -32], .4, .08, None, 3)); P.update(kat('soft', 4, ['tas6', 'inis3', 'tas4'], TIK, .15, [-10, -4, -5, -8, -14, -22, -30], .16, .036, None))
P.update(kat('chain', 6, ['zincir1', 'zincir2'], None, 0, [-30, -20, -9, -5.5, -5, -9, -15], .2, .045, None, 1.2, tekrar=3)); P.update(kat('takir', 6, ['kadro1', 'zincir1'], None, 0, [-32, -20, -9, -5, -5, -10, -16], .1, .024, .112, 1.2, tekrar=3))
def oh(i): # çatal: yağın hışırtısı, yumuşak girer
    x = oku(['catal3', 'catal1', 'catal2'][i]); e = zarf(x, 40); a = int(np.argmax(e[:len(e) - SR // 3])) - int(.05 * SR); d = x[max(0, a):][:int(.26 * SR)]; d = cek(d, [-34, -20, -11, -5, -5, -9, -16], 12); n = len(d); t = np.arange(n) / n; return bitir(d * np.minimum(1, t / .14) * (1 - t) ** 1.5, None, 1.2)
P.update({f'psss{i}': oh(i) for i in range(3)})
P['smooth'] = dongu('asfalt1', 2.4, [-20, -7, -3, -7, -13, -19, -24], duz=.7)
P['cobble.a'] = dongu('parke1', 2.4, [-11, -4, -3.5, -9, -16, -22, -28]); P['cobble.b'] = dongu('parke2', 2.4, [-11, -4, -3.5, -9, -16, -22, -28], duz=.3); P['brick'] = dongu('tuglayol1', 2.4, [-24, -12, -8, -4.5, -5, -9, -15], duz=.4)
P['grass'] = dongu('cim1', 2.4, [-32, -21, -14, -8, -5, -5, -6], duz=.95); P['dirt'] = dongu('toprak1', 2.4, [-12, -4, -4, -8, -15, -21, -27], duz=.4); P['trail'] = dongu('toprak2', 2.4, [-18, -8, -6, -4.5, -8, -13, -18], duz=.85); P['gravel'] = dongu('cakil1', 2.4, [-24, -15, -11, -7, -4, -6, -9], duz=.3)
P['wood.b'] = dongu('ahsapyol1', 2.4, [-14, -3, -3, -10, -20, -27, -34], duz=.95); P['islak'] = dongu('islak1', 2, [-30, -20, -12, -7, -5, -6, -8], duz=.5)
def taneli(kit, dur, v, gap, yatak, yatakg, oyna=.25):
    """Derzden derze: v hızında 'gap' metrede bir, iki teker; kendi başına sarar."""
    n = round(dur * v / gap); N = int(dur * SR); d = np.zeros(N); r = np.random.default_rng(3)
    for faz, g in ((0, 1), (.37, .7)):
        for i in range(n): h = P[kit[r.integers(len(kit))]]; h = kes(h, .1, .014, .003); o = int(((i + faz + (r.random() - .5) * oyna) / n) * N); d[(o + np.arange(len(h))) % N] += h * g * (.45 + .75 * r.random())
    b = P[yatak][np.arange(N) % len(P[yatak])] * 1.0; m = int(.2 * SR); k = np.linspace(0, 1, m); b[-m:] = b[-m:] * (1 - k) + P[yatak][(np.arange(N, N + m) - N + len(P[yatak]) - m) % len(P[yatak])] * k # yatak da sarar
    d = d / np.sqrt((d * d).mean()) + yatakg * b / np.sqrt((b * b).mean()); d *= .17 / np.sqrt((d * d).mean()); return np.tanh(d / .9) * .9
def surekli(ad, dur, hedef): # uçları susan kayıt: en gür, en uzun parçası
    x = oku(ad); e = zarf(x, 200); n = int((dur + .35) * SR); s = np.cumsum(np.log(e + .02 * e.max())); a = int(np.argmax(s[n:] - s[:-n])); return dongu(ad, dur, hedef, a / SR, .3, .85)
TOK = [f'tok{i}' for i in range(6)] + [f'ta{i}' for i in range(8)]; P['stone.a'] = taneli(TOK, 2, 4, .4, 'smooth', .3); P['stone.b'] = taneli(TOK, 1.6, 11, .4, 'smooth', .4); P['wood.a'] = taneli([f'ahson{i}' for i in range(6)], 2, 4, .16, 'wood.b', .45, .12)
P['ciyak'] = surekli('ciyak1', 1.5, [-40, -20, -7, -3, -6, -14, -22]); P['kazi'] = surekli('kazi2', 2, [-20, -9, -6, -5, -7, -11, -17])

STEP = [7]
while len(STEP) < 89: STEP.append(min(32767, max(STEP[-1] + 1, int(STEP[-1] * 1.1 + .0001))))
def tur(y, p, i):
    """Bir kodlama turu: (baytlar, son değer, son adım)."""
    out, b = bytearray(), 0
    for k, v in enumerate(y):
        s = STEP[i]; d = v - p; c = 8 if d < 0 else 0; m = min(7, abs(d) * 4 // s); q = s * (2 * m + 1) >> 3; p = max(-32768, min(32767, p - q if c else p + q)); i = max(0, min(88, i + (-1 if m < 4 else 2 * (m - 3)))); c |= m
        if k & 1: out.append(b | c << 4)
        else: b = c
    if len(y) & 1: out.append(b)
    return bytes(out), p, i
def sik(x, donen):
    """IMA ADPCM; adım tablosu burada ve okuyanda aynı kuralla kurulur. donen: döngüye bir tur ısınıp girilir, yoksa kodlayıcı sıfırdan yetişirken her başa sarış çıtlar."""
    tepe = np.abs(x).max(); y = np.round(x / tepe * 32000).astype(int).tolist(); p, i = 0, int(np.argmin([abs(s - max(16, abs(y[1] - y[0]) * 2)) for s in STEP]))
    if donen: _, p, i = tur(y, p, i)
    return tur(y, p, i)[0], round(float(tepe), 4), i, p
bas, govde = {}, b''
for ad, x in P.items(): b, t, i, p = sik(x, not ad[-1].isdigit()); bas[ad] = [len(govde), len(x), t, i, p]; govde += b
J = json.dumps(bas, separators=(',', ':')).encode(); yol = os.path.join(os.path.dirname(__file__), '../assets/ses.bin'); open(yol, 'wb').write(len(J).to_bytes(4, 'big') + J + govde)
print(len(P), 'örnek,', round(sum(len(x) for x in P.values()) / SR, 1), 'sn,', round(os.path.getsize(yol) / 1024), 'KB')
if '--dok' in sys.argv:
    for ad in ['tac0', 'tac1', 'tac2', 'toc0', 'toc1', 'ta0', 'tugon0', 'tugar0', 'ahson0', 'ahsar0', 'izgon0', 'izgar0', 'land0', 'land1', 'land2', 'land3', 'gum0', 'soft0', 'chain0', 'takir0', 'psss0', 'psss1', 'psss2', *[a for a in P if P[a].size > 1.4 * SR]]: print(ad.ljust(9), ' '.join('%4.0f' % b for b in bantlar(P[ad])), ' rms %.3f tepe %.2f' % (np.sqrt((P[ad] ** 2).mean()), np.abs(P[ad]).max()))
