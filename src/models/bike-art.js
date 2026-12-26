/**
 * Kadro desenleri: her bisikletin kendi yazısı ve çizgisi. Noktalar orta göbeğe göre [y, z] metre; AX boru eksenlerini arkadan öne verir
 * (kadroların yan siluetinden ölçüldü). Her işlev bir yanı boyar (s: livery.js Side); yazılar borunun kıvrımına uyar.
 * Kanallar: varsayılan keskin ikinci renk, yazılar yazı rengi, fade yumuşak geçiş.
 */
import { Axis } from './livery.js';

/** dt alt boru, tt üst boru, ss üst maşa, cs alt maşa (isteğe bağlı). */
const AX = {
  firtina: { dt: [[0.0755, 0.1290], [0.1255, 0.1735], [0.1955, 0.2300], [0.2592, 0.2710], [0.3435, 0.3172], [0.4255, 0.3640], [0.5045, 0.4091], [0.5700, 0.4460]], tt: [[0.2790, 0.0530], [0.3133, 0.0978], [0.3746, 0.1784], [0.4360, 0.2590], [0.5010, 0.3417], [0.5660, 0.4240]], ss: [[0.026, -0.396], [0.048, -0.334], [0.073, -0.266], [0.0975, -0.200], [0.1195, -0.143], [0.141, -0.092], [0.1575, -0.038], [0.1585, 0.012]], cs: [[-0.003, -0.350], [-0.004, -0.206], [-0.001, -0.128], [0.014, -0.068]] },
  ida: { dt: [[0.079, 0.106], [0.136, 0.177], [0.195, 0.232], [0.270, 0.278], [0.345, 0.323], [0.421, 0.368], [0.497, 0.414]], tt: [[0.304, 0.000], [0.368, 0.100], [0.432, 0.200], [0.497, 0.300], [0.561, 0.400]], ss: [[0.047, -0.400], [0.111, -0.300], [0.175, -0.200], [0.239, -0.100]], cs: [[0.0030, -0.360], [0.0110, -0.225], [0.0310, -0.120], [0.0560, -0.050]] },
  kartal: { dt: [[0.0911, 0.0843], [0.3149, 0.2512], [0.5386, 0.4181]], tt: [[0.3646, -0.0500], [0.4600, 0.1500], [0.5888, 0.4200]], ss: [[0.0106, -0.4395], [0.0748, -0.3357], [0.1390, -0.2319], [0.2032, -0.1282]] },
  sahin: { dt: [[0.056, 0.092], [0.106, 0.157], [0.163, 0.212], [0.223, 0.267], [0.286, 0.317], [0.351, 0.363], [0.422, 0.403]], tt: [[0.391, -0.010], [0.411, 0.079], [0.440, 0.164], [0.475, 0.247], [0.514, 0.328], [0.560, 0.405]], ss: [[0.070, -0.405], [0.140, -0.335], [0.215, -0.260], [0.268, -0.180]] },
  poyraz: { dt: [[0.0985, 0.0914], [0.2743, 0.2397], [0.4806, 0.4139]], tt: [[0.3313, -0.0500], [0.4478, 0.2000], [0.5648, 0.4400]], ss: [[0.0207, -0.4228], [0.1427, -0.3023], [0.2646, -0.1817]] },
  kackar: { dt: [[0.0569, 0.0954], [0.1089, 0.1436], [0.1627, 0.1899], [0.2180, 0.2345], [0.2737, 0.2783], [0.3293, 0.3224], [0.3848, 0.3666], [0.4402, 0.4108], [0.4955, 0.4553]], tt: [[0.3550, -0.0500], [0.3999, 0.0500], [0.4433, 0.1500], [0.4867, 0.2500], [0.5301, 0.3500], [0.5692, 0.4400]], ss: [[0.0520, -0.3860], [0.1150, -0.3120], [0.1880, -0.2330], [0.2560, -0.1600]], cs: [[0.0040, -0.3500], [0.0050, -0.2400], [0.0120, -0.1500], [0.0250, -0.0800]] },
  kasirga: { dt: [[0.0830, 0.0900], [0.1330, 0.1360], [0.1870, 0.1860], [0.2587, 0.2400], [0.3390, 0.3000], [0.4190, 0.3600], [0.4990, 0.4200], [0.5700, 0.4730]], tt: [[0.3730, 0.0300], [0.3750, 0.1000], [0.3810, 0.1720], [0.4070, 0.2170], [0.4800, 0.3000], [0.5550, 0.3870]], ss: [[0.0675, -0.350], [0.0845, -0.300], [0.1235, -0.200], [0.1430, -0.150], [0.1610, -0.100], [0.1755, -0.060], [0.1830, -0.030]] },
  yaman: { dt: [[0.0640, 0.0960], [0.1060, 0.1365], [0.1555, 0.1765], [0.2210, 0.2240], [0.3320, 0.3030], [0.4020, 0.3535], [0.4770, 0.4085], [0.5180, 0.4540]], tt: [[0.3280, 0.0364], [0.4144, 0.1725], [0.5045, 0.3180], [0.5660, 0.4200], [0.6000, 0.4740]], ss: [[0.0475, -0.4410], [0.0940, -0.2660], [0.1290, -0.1350], [0.1636, -0.0040]] },
  taklaci: { dt: [[0.021, 0.020], [0.088, 0.078], [0.155, 0.135], [0.221, 0.193], [0.288, 0.251], [0.354, 0.308], [0.422, 0.364], [0.472, 0.435]], tt: [[0.269, -0.045], [0.328, 0.076], [0.387, 0.197], [0.445, 0.318], [0.504, 0.440]], ss: [[0.050, -0.354], [0.085, -0.286], [0.121, -0.219], [0.156, -0.152], [0.191, -0.086]] },
  marti: { dt: [[0.019, 0.019], [0.089, 0.082], [0.163, 0.141], [0.238, 0.199], [0.312, 0.258], [0.387, 0.316], [0.463, 0.373], [0.523, 0.444]], tt: [[0.289, -0.058], [0.357, 0.067], [0.425, 0.193], [0.493, 0.319], [0.561, 0.444]], ss: [[0.077, -0.374], [0.124, -0.304], [0.166, -0.233], [0.213, -0.162], [0.260, -0.095]], cs: [[0.036, -0.348], [0.029, -0.300], [0.020, -0.230], [0.010, -0.150], [0.002, -0.080]] },
  yoruk: { dt: [[0.0513, 0.0306], [0.1673, 0.1257], [0.2833, 0.2208], [0.3993, 0.3159], [0.5153, 0.4110]], tt: [[0.3151, -0.0740], [0.3807, 0.0497], [0.4463, 0.1734], [0.5118, 0.2971], [0.5774, 0.4208]], ss: [[0.0812, -0.3744], [0.1347, -0.2783], [0.1882, -0.1822], [0.2465, -0.0773]], cs: [[0.0401, -0.3477], [0.0298, -0.2785], [0.0194, -0.2093], [0.0075, -0.1302], [-0.0029, -0.0609]] },
  keci: { dt: [[0.0060, 0.0100], [0.1255, 0.1219], [0.2451, 0.2339], [0.3646, 0.3458], [0.4762, 0.4503]], tt: [[0.2170, -0.0599], [0.2948, 0.0652], [0.3725, 0.1904], [0.4503, 0.3156], [0.5228, 0.4324]], ss: [[0.0690, -0.3003], [0.1180, -0.2131], [0.1670, -0.1260], [0.2060, -0.0566]] },
  cakal: { dt: [[0.0084, 0.0106], [0.0639, 0.0601], [0.1194, 0.1096], [0.175, 0.1591], [0.2305, 0.2086], [0.286, 0.2581], [0.3415, 0.3076], [0.3956, 0.3691]], tt: [[0.1567, -0.0321], [0.1955, 0.0303], [0.2358, 0.0929], [0.2806, 0.1523], [0.3261, 0.2101], [0.3709, 0.2684], [0.4157, 0.3268], [0.4605, 0.3851]], ss: [[0.0242, -0.3227], [0.0594, -0.2404], [0.0946, -0.158], [0.1298, -0.0756]] },
};
/** Borunun s0..s1 arasını saran çokgen: içine çizilen iri harf komşu borulara taşmaz. */
const band = (A, s0, s1, n) => { const P = []; for (let i = 0; i <= 16; i++) P.push(A.at(s0 + (s1 - s0) * i / 16, n)); for (let i = 16; i >= 0; i--) P.push(A.at(s0 + (s1 - s0) * i / 16, -n)); return P; };

const ART = {
  /** DR Monday: gövdenin kendi tonunda, borunun kenarında kesilen dev yazı; küçük künyeler koyu. */
  firtina(s, dt, tt, ss, b, cs) {
    s.along('monday', dt, 0.318, 0.0430, { off: 0.0015 }); s.along('dr', tt, 0.142, 0.0170, { ch: '#f00' }); s.along('200 mm', tt, 0.232, 0.0068, { ch: '#f00' }); s.ribbon(tt, 0.265, 0.430, -0.0009, 0.0009, { ch: '#f00' });
    s.along('monday core', cs, 0.150, 0.0078, { ch: '#f00' }); s.along('dr', ss, 0.105, 0.0150);
  },
  /** Kubik 220: mavi vernik göbeğe ve arka dingile doğru çıplak karbona iner; alt boruyu boydan boya kaplayan beyaz ad. */
  ida(s, dt, tt, ss, b, cs) {
    s.fade(b(0.190, 0), b(0.0831, 0.0374)); s.within([b(-0.08, -0.22), b(0.24, -0.22), b(0.24, -0.52), b(-0.08, -0.52)], () => s.fade(b(0.150, -0.240), b(0.045, -0.405)));
    s.along('kubik', dt, 0.246, 0.060); s.along('220', tt, 0.078, 0.0170); s.along('carbon', tt, 0.150, 0.0068); s.ribbon(tt, 0.186, 0.330, -0.0008, 0.0008, { ch: '#0f0' }); s.along('cube', tt, 0.418, 0.0290, { off: -0.0040 });
    s.along('kubik', ss, 0.150, 0.0125); s.along('220 mm race', cs, 0.135, 0.0075);
  },
  /** Ravine Newton: alt boruyu dolduran marka; dip, kule ve zincir kolunun önü siyah, boyaya keskin kesikle geçer. */
  kartal(s, dt, tt, ss, b) {
    s.within([b(-0.09, -0.068), b(0.330, -0.068), b(0.262, 0.125), dt.at(0.122, 0.052), dt.at(0.086, -0.054), b(-0.09, 0.10)], () => s.poly([b(-0.09, -0.1), b(0.4, -0.1), b(0.4, 0.3), b(-0.09, 0.3)]));
    s.hole(dt, 0, 0, [[0.074, -0.054], [0.110, 0.052], [0.1135, 0.052], [0.0775, -0.054]]); s.within([b(-0.05, -0.03), b(0.085, -0.03), b(0.075, -0.10), b(0.052, -0.244), b(-0.05, -0.168)], () => s.poly([b(-0.06, -0.02), b(0.1, -0.02), b(0.1, -0.3), b(-0.06, -0.3)]));
    s.along('ravine', dt, 0.307, 0.0570, { off: 0.0015 }); s.along('newton', tt, 0.150, 0.0150); s.along('200', tt, 0.262, 0.0150);
  },
  /** Şahin: altından karaya dönen boğaz, akan yazı. */
  sahin(s, dt, tt, ss, b) {
    s.within([b(0.36, 0.42), b(0.47, 0.28), b(0.68, 0.40), b(0.68, 0.58), b(0.44, 0.58)], () => s.fade(b(0.470, 0.375), b(0.575, 0.480)));
    s.along('sahin', dt, 0.258, 0.030, { slant: 0.08, off: 0.0050 }); s.ribbon(dt, 0.060, 0.165, -0.0015, 0.0035, { taper: 0.15 }); s.ribbon(dt, 0.030, 0.150, -0.0125, -0.0065, { taper: 0.15 }); s.ribbon(dt, 0.085, 0.160, 0.0085, 0.0120, { taper: 0.15 });
    s.along('PARK 180', tt, 0.118, 0.0160); s.ribbon(tt, 0.19, 0.31, -0.0022, 0.0022, { taper: 0.1 }); s.along('JUNIOR', ss, 0.13, 0.0140);
  },
  /** DR Ibex: alt boruyu boydan boya dolduran ad; dip siyah, boyaya harflerle aynı eğimde bir kesikle ve ince gümüş çizgiyle geçer. */
  poyraz(s, dt, tt, ss, b) {
    s.poly([dt.at(-0.04, 0.0030), dt.at(0.60, 0.0081), dt.at(0.60, -0.06), dt.at(-0.04, -0.06)], '#005'); // alt borunun sırtın altında kalan yanağı bir ton koyu
    const cut = d => [b(0.050 + d, -0.10), b(0.158 + d, 0.200)]; s.poly([b(-0.10, -0.10), ...cut(0), b(-0.10, 0.20)]); s.poly([...cut(0.0025), ...cut(0.0050).reverse()], '#0f0');
    s.along('ibex', dt, 0.306, 0.0590, { slant: 0.10 }); s.along('dr', tt, 0.372, 0.0190); s.along('170', tt, 0.060, 0.0110);
  },
  /** Santa Luz Drifter: mercan vernikte alt boruyu boydan boya dolduran koyu erik marka, üst boruda küçük model adı. */
  kackar(s, dt, tt, ss) {
    s.along('santaluz', dt, 0.324, 0.0570); s.along('drifter', tt, 0.162, 0.0215);
  },
  /** Santa Luz V12: zeytin yeşilinde alt boruyu dolduran neon sarı, öne yatık köşeli ad; arka omuzda küçük model adı. */
  kasirga(s, dt, tt, ss) {
    s.along('santaluzv', dt, 0.352, 0.0305, { stretch: 1.20 }); s.along('v12', ss, 0.296, 0.0158, { off: -0.0015, stretch: 1.3 });
    s.ribbon(tt, 0.165, 0.50, 0.0062, 0.0080, { ch: '#000060' }); // üst borunun kırımındaki ince açık çizgi
  },
  /** Commensal FRX: üst boruda aralıklı, köşeli siyah harfler, üst kolda yatık model adı ile iki ince devre çizgisi. */
  yaman(s, dt, tt, ss) {
    s.along('commensal', tt, 0.312, 0.0225, { off: 0.0050, stretch: 1.02 }); s.along('frx', ss, 0.330, 0.0215, { off: 0.0070 });
    s.ribbon(ss, 0.075, 0.262, -0.0098, -0.0086); s.ribbon(ss, 0.075, 0.225, -0.0062, -0.0050); s.ribbon(ss, 0.268, 0.392, -0.0126, -0.0114); s.ribbon(ss, 0.366, 0.400, 0.0010, 0.0022); s.along('freeride department', ss, 0.130, 0.0036, { off: -0.0005 });
  },
  /** DR Dirt Crush: alt boruyu baştan sona kaplayan ad, üst boruda marka. */
  taklaci(s, dt, tt) {
    s.along('dirtcrush', dt, 0.300, 0.0425); s.along('dr', tt, 0.385, 0.0235, { off: 0.002 });
  },
  /** Kubik Scope: alt boruyu baştan sona kaplayan, kenarları borunun kırımında kesilen ad, üst boruda model. */
  marti(s, dt, tt) {
    s.within(band(dt, 0.02, 0.66, 0.044), () => s.along('kubik', dt, 0.338, 0.0760, { stretch: 1.06 })); s.along('scope', tt, 0.335, 0.0180, { off: 0.003 });
  },
  /** Ravine Zeno: alt borunun kırımı üstündeki düz yanağı baştan sona dolduran marka, üst boruda amblem ile model. */
  yoruk(s, dt, tt) {
    s.along('ravine', dt, 0.310, 0.0470); s.along('zeno', tt, 0.170, 0.0170);
  },
  /** Ferrum Billy Goat: ince krom boruda boyunca siyah marka (yazı borunun yanından taşmaz, yoksa kıvrımda uzar), üst boruda çatalın renginde küçük model adı. */
  keci(s, dt, tt) {
    s.along('ferrum', dt, 0.292, 0.0245, { stretch: 1.55 }); s.along('billygoat', tt, 0.215, 0.0145, { ch: '#f00' });
  },
  /** Aspire Jackal 24: alt boruyu boydan boya dolduran siyah marka, üst borunun başında model adı. */
  cakal(s, dt, tt) {
    s.within(band(dt, 0.02, 0.50, 0.0245), () => s.along('aspire', dt, 0.250, 0.0480, { stretch: 1.28, off: 0.0025 })); s.along('jackal24', tt, 0.190, 0.0135);
  },
};
/** -> işlev(side, o) */
export const DESIGN = Object.fromEntries(Object.entries(ART).map(([id, fn]) => [id, (s, o) => { const A = AX[id], k = n => new Axis(o, A[n]); fn(s, k('dt'), k('tt'), k('ss'), (y, z) => [o.bb[0] + y, o.bb[1] + z], A.cs && k('cs')); }]));
