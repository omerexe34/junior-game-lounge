/**
 * Gerçek kayıtların paketi (assets/ses.bin; yazan: tools/ses-paketi.py): merdiven vuruşları, lastiğin yuvarlanışı, iniş, zincir, çatal. 32 kHz tek kanal, 4 bitlik IMA ADPCM; açılmışı bankanınkiyle aynı Float32Array'dir.
 * Pakette olan ad bankada (bank.js) yeniden üretilmez; paket yoksa ya da bozuksa her sesin sentezi durur, oyun sessiz kalmaz. makeOrnek kendine yeter: işçiye metin olarak gider (bank-load.js).
 */
export function makeOrnek() {
  const STEP = [7]; while (STEP.length < 89) { const s = STEP[STEP.length - 1]; STEP.push(Math.min(32767, Math.max(s + 1, Math.floor(s * 1.1 + 0.0001)))); } // yazanla aynı kural
  /** Paketin baytlarından { has(ad), get(ad) }. */
  return b => {
    const n = (b[0] << 24 | b[1] << 16 | b[2] << 8 | b[3]) >>> 0; let s = ''; for (let i = 0; i < n; i++) s += String.fromCharCode(b[4 + i]); const H = JSON.parse(s), o0 = 4 + n;
    return {
      has: k => k in H, names: () => Object.keys(H),
      get(k) {
        const [at, len, top, i0, p0 = 0] = H[k], d = new Float32Array(len), g = top / 32000; let p = p0, x = i0;
        for (let i = 0; i < len; i++) { const y = b[o0 + at + (i >> 1)], c = i & 1 ? y >> 4 : y & 15, m = c & 7, q = STEP[x] * (2 * m + 1) >> 3; p = Math.max(-32768, Math.min(32767, c & 8 ? p - q : p + q)); x = Math.max(0, Math.min(88, x + (m < 4 ? -1 : 2 * (m - 3)))); d[i] = p * g; }
        for (let i = 0, m = Math.min(8, len); i < m; i++) if (!/[.a-z]$/.test(k)) d[len - 1 - i] *= i / m; return d; // tek vuruşun ucu sıfırda biter
      },
    };
  };
}
export const openPack = makeOrnek();
