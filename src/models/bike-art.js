/**
 * Kadro desenleri: her bisikletin kendi yazısı ve çizgisi. Noktalar orta göbeğe göre [y, z] metre; AX boru eksenlerini arkadan öne verir
 * (kadroların yan siluetinden ölçüldü). Her işlev bir yanı boyar (s: livery.js Side); yazılar borunun kıvrımına uyar.
 * Kanallar: varsayılan keskin ikinci renk, yazılar yazı rengi, fade yumuşak geçiş.
 */
import { Axis } from './livery.js';
import { CAP } from './logos.js';
import { MARK } from './marks.js';

/** dt alt boru, tt üst boru, ss üst maşa, cs alt maşa (isteğe bağlı). */
const AX = {
  firtina: { dt: [[0.076, 0.120], [0.131, 0.155], [0.204, 0.205], [0.292, 0.262], [0.380, 0.318], [0.450, 0.361], [0.507, 0.419]], tt: [[0.310, 0.050], [0.345, 0.100], [0.420, 0.200], [0.499, 0.300], [0.546, 0.361], [0.590, 0.423], [0.606, 0.446]], ss: [[0.026, -0.396], [0.048, -0.334], [0.073, -0.266], [0.0975, -0.200], [0.1195, -0.143], [0.139, -0.092], [0.1535, -0.038], [0.1605, 0.012]], cs: [[-0.009, -0.350], [-0.008, -0.206], [-0.006, -0.128], [0.011, -0.074]] },
  ida: { dt: [[0.062, 0.176], [0.102, 0.200], [0.158, 0.230], [0.232, 0.270], [0.300, 0.316], [0.382, 0.367], [0.480, 0.430], [0.540, 0.470]], tt: [[0.358, 0.083], [0.416, 0.167], [0.472, 0.250], [0.528, 0.333], [0.585, 0.410]], ss: [[0.030, -0.360], [0.100, -0.265], [0.180, -0.155], [0.250, -0.070]], cs: [[0.002, -0.350], [0.010, -0.250], [0.036, -0.130], [0.070, -0.050]] },
  kartal: { dt: [[0.0030, -0.0040], [0.0098, 0.0936], [0.0648, 0.1753], [0.1526, 0.2183], [0.2438, 0.2675], [0.3303, 0.3131], [0.4180, 0.3565], [0.5083, 0.4070], [0.5620, 0.4870]], tt: [[0.2850, -0.0060], [0.3260, 0.0530], [0.3687, 0.1160], [0.4091, 0.1754], [0.4526, 0.2378], [0.4929, 0.2973], [0.5340, 0.3562], [0.5774, 0.4187], [0.6182, 0.4779]], ss: [[0.0180, -0.4165], [0.0635, -0.3198], [0.1084, -0.2233], [0.1514, -0.1311], [0.1951, -0.0368], [0.2360, 0.0620]], cs: [[-0.0040, -0.3920], [-0.0036, -0.3063], [-0.0042, -0.2210], [-0.0031, -0.1391], [0.0141, -0.0574], [0.0511, 0.0179]] },
  sahin: { dt: [[0.0208, 0.0199], [0.0429, 0.1064], [0.1050, 0.1774], [0.1813, 0.2250], [0.2652, 0.2702], [0.3454, 0.3110], [0.4247, 0.3534], [0.5022, 0.4085], [0.5394, 0.4887]], tt: [[0.3259, 0.0328], [0.3619, 0.0893], [0.3989, 0.1498], [0.4388, 0.2037], [0.4792, 0.2621], [0.5140, 0.3194], [0.5479, 0.3772], [0.5766, 0.4421], [0.5926, 0.5072]], ss: [[0.0417, -0.4372], [0.0868, -0.3594], [0.1330, -0.2829], [0.1784, -0.2099], [0.2232, -0.1333], [0.2632, -0.0534]], cs: [[0.0149, -0.4351], [0.0235, -0.3450], [0.0403, -0.2561], [0.0560, -0.1706], [0.0778, -0.0845], [0.1218, -0.0061]] },
  poyraz: { dt: [[0.0300, 0.0970], [0.0660, 0.1360], [0.1130, 0.1700], [0.1720, 0.2050], [0.2450, 0.2480], [0.3175, 0.2920], [0.4240, 0.3590]], tt: [[0.3130, -0.0050], [0.3698, 0.0850], [0.4346, 0.1880], [0.4990, 0.2900], [0.5610, 0.3880]], ss: [[0.0300, -0.4080], [0.0580, -0.3500], [0.1110, -0.2345], [0.1630, -0.1230]], cs: [[-0.0115, -0.3600], [-0.0098, -0.2400], [-0.0080, -0.1280]] },
  boran: { dt: [[0.0592, 0.1190], [0.1168, 0.1608], [0.2048, 0.2152], [0.2816, 0.2632], [0.4096, 0.3432]], tt: [[0.3472, 0.0060], [0.4416, 0.1672], [0.5232, 0.2952], [0.5792, 0.3832]], ss: [[0.0530, -0.3760], [0.1330, -0.2160], [0.1980, -0.0560]] },
  kackar: { dt: [[0.0467, 0.0980], [0.0750, 0.1460], [0.1287, 0.2180], [0.1995, 0.2560], [0.2900, 0.3040], [0.4060, 0.3620], [0.4960, 0.4110]], tt: [[0.3410, 0.0400], [0.4210, 0.1680], [0.4990, 0.2930], [0.5770, 0.4180]], ss: [[0.0750, -0.3450], [0.1260, -0.2110], [0.1800, -0.0570]], cs: [[-0.0050, -0.3500], [-0.0120, -0.2110], [-0.0300, -0.1000]] },
  kasirga: { dt: [[0.0830, 0.0900], [0.1330, 0.1360], [0.1870, 0.1860], [0.2587, 0.2400], [0.3390, 0.3000], [0.4190, 0.3600], [0.4990, 0.4200], [0.5700, 0.4730]], tt: [[0.3730, 0.0300], [0.3750, 0.1000], [0.3810, 0.1720], [0.4070, 0.2170], [0.4800, 0.3000], [0.5550, 0.3870]], ss: [[0.0675, -0.350], [0.0845, -0.300], [0.1235, -0.200], [0.1430, -0.150], [0.1610, -0.100], [0.1755, -0.060], [0.1830, -0.030]] },
  devran: { dt: [[0.1080, 0.2130], [0.1760, 0.2465], [0.2650, 0.2830], [0.3600, 0.3230], [0.4450, 0.3590], [0.5100, 0.3830]], tt: [[0.3640, 0.0500], [0.3920, 0.0980], [0.4640, 0.2000], [0.5380, 0.3020], [0.5830, 0.3700]], ss: [[0.0955, -0.3470], [0.1420, -0.2560], [0.1860, -0.1700], [0.2220, -0.1000]], cs: [[0.0070, -0.3300], [-0.0020, -0.2200], [-0.0100, -0.1300], [-0.0120, -0.0800]] },
  lodos: { dt: [[0.0680, 0.1099], [0.1142, 0.1595], [0.1742, 0.1939], [0.2342, 0.2285], [0.2939, 0.2637], [0.3543, 0.2975], [0.4149, 0.3312], [0.4760, 0.3637], [0.5305, 0.4034]], tt: [[0.3256, 0.0314], [0.3397, 0.0817], [0.3689, 0.1249], [0.4034, 0.1644], [0.4368, 0.2050], [0.4700, 0.2456], [0.5035, 0.2860], [0.5358, 0.3275], [0.5661, 0.3703], [0.5858, 0.4188]], ss: [[0.0560, -0.4060], [0.1080, -0.3140], [0.1520, -0.2455], [0.2380, -0.0850]] },
  sis: { dt: [[0.0733, 0.1152], [0.1088, 0.1784], [0.1678, 0.2206], [0.2301, 0.2500], [0.2958, 0.2816], [0.3610, 0.3142], [0.4226, 0.3451], [0.4870, 0.3792], [0.5322, 0.4304]], tt: [[0.2866, 0.0226], [0.3230, 0.0732], [0.3593, 0.1237], [0.3957, 0.1743], [0.4292, 0.2210], [0.4655, 0.2716], [0.5018, 0.3222], [0.5375, 0.3732], [0.5697, 0.4208]], ss: [[0.0337, -0.3699], [0.0828, -0.2687], [0.1319, -0.1675], [0.1712, -0.0865]], cs: [[-0.0190, -0.3700], [0.0035, -0.2953], [0.0296, -0.1935], [0.0560, -0.0917]] },
  yaman: { dt: [[0.0640, 0.0960], [0.1060, 0.1365], [0.1555, 0.1765], [0.2210, 0.2240], [0.3320, 0.3030], [0.4020, 0.3535], [0.4770, 0.4085], [0.5180, 0.4540]], tt: [[0.3280, 0.0364], [0.4144, 0.1725], [0.5045, 0.3180], [0.5660, 0.4200], [0.6000, 0.4740]], ss: [[0.0475, -0.4410], [0.0940, -0.2660], [0.1290, -0.1350], [0.1636, -0.0040]] },
  taklaci: { dt: [[0.0450, 0.0500], [0.1250, 0.1130], [0.2290, 0.2010], [0.3200, 0.2770], [0.3930, 0.3350], [0.4320, 0.3690]], tt: [[0.3080, 0.0000], [0.3610, 0.0940], [0.4230, 0.2090], [0.4850, 0.3250], [0.5300, 0.4050]], ss: [[0.0750, -0.3550], [0.1290, -0.2470], [0.1640, -0.1780], [0.1840, -0.1350]] },
  marti: { dt: [[0.0100, 0.0094], [0.0791, 0.0681], [0.1470, 0.1210], [0.2184, 0.1770], [0.2862, 0.2300], [0.3577, 0.2859], [0.4286, 0.3426], [0.4919, 0.4007], [0.5419, 0.4760]], tt: [[0.3222, -0.0942], [0.3620, -0.0292], [0.3997, 0.0422], [0.4314, 0.1116], [0.4644, 0.1853], [0.4947, 0.2553], [0.5245, 0.3255], [0.5541, 0.4006], [0.5830, 0.4711]], ss: [[0.0907, -0.4204], [0.1419, -0.3550], [0.1926, -0.2899], [0.2403, -0.2254], [0.2872, -0.1584], [0.3324, -0.0931]] },
  yoruk: { dt: [[0.0061, 0.0168], [0.0852, 0.0709], [0.1583, 0.1249], [0.2349, 0.1824], [0.3075, 0.2370], [0.3847, 0.2938], [0.4615, 0.3513], [0.5287, 0.4117], [0.5669, 0.4991]], tt: [[0.3327, -0.0473], [0.3640, 0.0195], [0.3988, 0.0894], [0.4314, 0.1556], [0.4661, 0.2256], [0.4995, 0.2914], [0.5353, 0.3559], [0.5704, 0.4257], [0.5955, 0.4950]], ss: [[0.0818, -0.4073], [0.1345, -0.3319], [0.1847, -0.2553], [0.2341, -0.1808], [0.2841, -0.1062], [0.3352, -0.0321]] },
  kaya: { dt: [[0.0617, 0.0279], [0.1511, 0.0815], [0.2405, 0.1353], [0.3299, 0.189], [0.4193, 0.2427]], tt: [[0.3500, -0.0750], [0.4250, 0.0620], [0.5080, 0.2120], [0.5500, 0.2860]], ss: [[0.0540, -0.4360], [0.1390, -0.3650], [0.2120, -0.2740], [0.2680, -0.1900]] },
  ari: { dt: [[0.0284, 0.0792], [0.0666, 0.1424], [0.1345, 0.1766], [0.2023, 0.2108], [0.2702, 0.2450], [0.3380, 0.2792], [0.4059, 0.3134], [0.4737, 0.3476], [0.5362, 0.3895]], tt: [[0.2888, -0.0188], [0.3029, 0.0407], [0.3314, 0.0942], [0.3717, 0.1404], [0.4113, 0.1871], [0.4507, 0.2340], [0.4901, 0.2809], [0.5293, 0.3279], [0.5655, 0.3772]], ss: [[0.0410, -0.4130], [0.1060, -0.3130], [0.1770, -0.2050], [0.2490, -0.0870]] },
  keci: { dt: [[0.0060, 0.0100], [0.1255, 0.1219], [0.2451, 0.2339], [0.3646, 0.3458], [0.4762, 0.4503]], tt: [[0.2170, -0.0599], [0.2948, 0.0652], [0.3725, 0.1904], [0.4503, 0.3156], [0.5228, 0.4324]], ss: [[0.0690, -0.3003], [0.1180, -0.2131], [0.1670, -0.1260], [0.2060, -0.0566]] },
  cakal: { dt: [[0.0084, 0.0106], [0.0639, 0.0601], [0.1194, 0.1096], [0.175, 0.1591], [0.2305, 0.2086], [0.286, 0.2581], [0.3415, 0.3076], [0.3956, 0.3691]], tt: [[0.1567, -0.0321], [0.1955, 0.0303], [0.2358, 0.0929], [0.2806, 0.1523], [0.3261, 0.2101], [0.3709, 0.2684], [0.4157, 0.3268], [0.4605, 0.3851]], ss: [[0.0242, -0.3227], [0.0594, -0.2404], [0.0946, -0.158], [0.1298, -0.0756]] },
};
/** Borunun s0..s1 arasını saran çokgen: içine çizilen iri harf komşu borulara taşmaz. */
const band = (A, s0, s1, n) => { const P = []; for (let i = 0; i <= 16; i++) P.push(A.at(s0 + (s1 - s0) * i / 16, n)); for (let i = 16; i >= 0; i--) P.push(A.at(s0 + (s1 - s0) * i / 16, -n)); return P; };

/** Radion Loop'un yazısı fotoğrafta 225 mm uzundur. */
const RADION = 0.222 / 0.056 * CAP / MARK.radion[0];

const ART = {
  /** DR Monday: tertemiz kırık beyaz; kafanın yanında siyah amblem, zincir kolunda küçük, açık aralıklı ad. */
  firtina(s, dt, tt, ss, b, cs) {
    s.along('dr', tt, 0.446, 0.0270, { off: -0.0050, ch: '#f00' }); s.along('m o n d a y  c o r e', cs, 0.070, 0.0105, { off: -0.0078, stretch: 0.74, ch: '#f00' });
  },
  /** Kubik 220: baştan sona parlak koyu petrol; alt borunun alt yarısını dolduran gümüş ad, gerisi boyanın bir ton açığıyla fısıldar. */
  ida(s, dt, tt, ss) {
    s.along('kubik', dt, 0.142, 0.0350, { stretch: 1.42, off: 0.0010 }); s.along('220', tt, 0.330, 0.0110, { ch: '#003' }); s.along('220 mm race', ss, 0.130, 0.0070, { ch: '#003' });
  },
  /** Ravine Newton: parlak siyahta alt borunun dibine yakın küçük açık ad, üst boruda model adı. */
  kartal(s, dt, tt) {
    s.along('ravine', dt, 0.292, 0.0250, { stretch: 0.98 }); s.along('newton', tt, 0.330, 0.0110, { ch: '#f00' });
  },
  /** Trax Recess: parlak siyahta alt boruyu boydan boya kaplayan geniş, açık gümüş ad; üst boruda küçük model adı. */
  sahin(s, dt, tt) {
    s.along('trax', dt, 0.425, 0.0350, { stretch: 2.45, slant: 0.22, off: 0.0040 });
    s.along('recess', tt, 0.330, 0.0115, { ch: '#f00' });
  },
  /**
   * DR Ibex: mat siyahta tek açık şey, alt borunun ön yarısında üst üste duran iki dev harf: borunun içinde dik dururlar, yukarıdan aşağıya D ile R okunur.
   * Üst borunun önünde küçük amblem, zincir kolunda bir ton açık söz.
   */
  poyraz(s, dt, tt, ss, b, cs) {
    const e = s.left ? -1 : 1, put = (n, P, hole) => s[hole ? 'hole' : 'shape'](dt, 0, 0, P.map(([u, v]) => [n + v, -0.0075 - e * u]), ...(hole ? [] : ['#0f0'])), w = 0.0205, k = 0.0150, t = 0.0150, H = 0.094; // u: harfin sağı, v: yukarısı
    put(0.254, [[-w, 0], [-w, H], [w - 0.012, H], [w, H - 0.015], [w, 0.015], [w - 0.012, 0]]); put(0.254, [[-w + k, t], [-w + k, H - t], [w - k - 0.001, H - t], [w - k, H - t - 0.003], [w - k, t + 0.003], [w - k - 0.001, t]], 1);
    put(0.150, [[-w, 0], [-w, H], [w - 0.010, H], [w, H - 0.013], [w, 0.049], [w - 0.008, 0.039], [w, 0], [w - 0.0155, 0], [w - 0.0220, 0.034], [-w + k, 0.034], [-w + k, 0]]); put(0.150, [[-w + k, 0.050], [-w + k, H - t], [w - k, H - t], [w - k, 0.050]], 1);
    s.along('dr', tt, 0.440, 0.0230, { off: 0.0010 }); s.along('ibex', cs, 0.115, 0.0105, { ch: '#003' });
  },
  /** Radion Loop: koyu gümüş karbonda alt borunun alt yarısını kenardan kenara dolduran, öne yatık siyah marka; başka hiçbir yazısı yoktur. */
  boran(s, dt) {
    s.along('radion', dt, 0.182, 0.0560, { stretch: RADION });
  },
  /** Santa Luz Drifter: parlak koyu kırmızıda alt borunun düz boyunu dolduran krem ad; üst borunun önünde küçük model adı. */
  kackar(s, dt, tt) {
    s.along('santaluz', dt, 0.380, 0.0350, { stretch: 1.48 }); s.along('drifter', tt, 0.375, 0.0120, { off: 0.0070 });
  },
  /** Santa Luz V12: zeytin yeşilinde alt boruyu dolduran neon sarı, öne yatık köşeli ad; arka omuzda küçük model adı. */
  kasirga(s, dt, tt, ss) {
    s.along('santaluzv', dt, 0.350, 0.0330, { stretch: 1.16 }); s.along('v12', ss, 0.296, 0.0172, { off: -0.0015, stretch: 1.3 });
    s.ribbon(tt, 0.165, 0.50, 0.0062, 0.0080, { ch: '#000060' }); // üst borunun kırımındaki ince açık çizgi
  },
  /**
   * Gigant Rein: önü gümüş menekşe metal, arkası karbon siyahı; gümüş, üst borunun sırtında geriye incelerek biter, altında siyah kama öne sokulur. Alt maşanın önü yine gümüştür.
   * Metalin ışığı fotoğraftaki yerindedir: alt borunun arka yarısı parlar, ortanın önünden koyu bir oluk geçer, ön kenar yeniden açılır. Marka oluğun içinde bir ton açık durur, ancak yakından okunur.
   */
  devran(s, dt, tt, ss, b) {
    const boy = new Axis(s.o, [[0.0060, 0.0350], [0.0330, 0.0980], [0.0640, 0.1620], ...AX.devran.dt.slice(0, -1), [0.4950, 0.3810], [0.5300, 0.4060], [0.5480, 0.4380]]), alt = new Axis(s.o, [[0.4900, 0.4130], [0.5170, 0.4250], [0.5370, 0.4530], [0.5480, 0.4930]]), ic = new Axis(s.o, [[0.4600, 0.3280], [0.5050, 0.3490], [0.5270, 0.3480], [0.5460, 0.3340]]), kama = new Axis(s.o, [[0.5450, 0.2980], [0.5560, 0.3300], [0.5670, 0.3600], [0.5780, 0.3880]]), sacak = new Axis(s.o, [[0.5880, 0.3740], [0.5985, 0.4130], [0.6150, 0.4570]]), cs = new Axis(s.o, AX.devran.cs);
    s.poly([b(0.72, -0.60), b(0.72, 0.140), b(0.5230, 0.2480), b(0.5330, 0.2720), b(0.5410, 0.3000), b(0.5440, 0.3250), b(0.5400, 0.3380), b(0.5150, 0.3150), b(0.4700, 0.2900), b(0.3000, 0.0800), b(0.0900, 0.0620), b(0.0500, 0.0520), b(0.0200, 0.0420), b(-0.0450, 0.0300), b(-0.0450, -0.0450), b(0.0480, -0.0560), b(0.0120, -0.0960), b(0.0030, -0.1120), b(-0.0060, -0.1650), b(-0.0120, -0.1580), b(-0.0200, -0.2020), b(-0.0600, -0.2300), b(-0.10, -0.60)]);
    s.along('gigant', dt, 0.200, 0.0150, { off: -0.011 }); s.along('rein', tt, 0.105, 0.0100, { ch: '#003' });
    const L = boy.len;
    s.shade(boy, -0.02, L, -0.005, 0.0160, 0.89, 0.13); s.shade(boy, -0.04, L - 0.03, -0.026, 0.0170, 0.25, 0.12); s.shade(boy, 0.02, L - 0.10, -0.034, 0.0060, 0.70, 0.06); s.shade(boy, 0.10, L - 0.12, 0.032, 0.0110, 0.78, 0.06); s.shade(alt, 0, alt.len, 0.002, 0.0120, 0.85, 0.03); s.shade(ic, 0, ic.len, 0, 0.0060, 0.65, 0.03);
    s.shade(tt, -0.02, 0.330, -0.010, 0.0130, 0.65, 0.05); s.shade(kama, 0, kama.len, 0, 0.0060, 0.70, 0.05); s.shade(sacak, 0, sacak.len, 0, 0.0055, 0.92, 0.045); s.shade(ss, -0.06, 0.36, -0.012, 0.0140, 0.55); s.shade(cs, 0.05, 0.36, -0.004, 0.0340, 0.50, 0.02);
  },
  /** Skott Rambler: fotoğraftaki gibi düz sarı; adlar boyanın bir ton koyusudur, ancak yakından okunur. */
  lodos(s, dt, tt, ss) {
    s.along('skott', dt, 0.250, 0.0255, { off: 0.0060, stretch: 1.4 }); s.along('rambler', ss, 0.215, 0.0135, { stretch: 1.05 });
  },
  /** Zerone G4: çıplak parlak alüminyumda alt boruyu boydan boya kaplayan kara, geniş harfler; kolun önünde küçük model adı. */
  sis(s, dt, tt, ss) {
    s.along('zerone', dt, 0.258, 0.0280, { off: 0.0030, stretch: 1.25 }); s.along('g4', ss, 0.245, 0.0150, { stretch: 1.3 });
  },
  /** Commensal FRX: üst boruda aralıklı, köşeli siyah harfler, üst kolda yatık model adı ile iki ince devre çizgisi. */
  yaman(s, dt, tt, ss) {
    s.along('commensal', tt, 0.308, 0.0238, { off: 0.0030, stretch: 1.02 }); s.along('frx', ss, 0.330, 0.0180, { off: 0.0062, stretch: 1.2 });
    s.ribbon(ss, 0.070, 0.258, -0.0066, -0.0046, { ch: '#0f0' }); s.ribbon(ss, 0.070, 0.215, -0.0010, 0.0010, { ch: '#0f0' }); s.ribbon(ss, 0.268, 0.398, -0.0077, -0.0057, { ch: '#0f0' });
  },
  /** DR Dirt Crush: parlak siyahta alt boruyu boydan boya dolduran, öne yatık ad; üst yarısı sarı, alt yarısı turuncu, ikisinin arasından ince siyah bir çizgi geçer. */
  taklaci(s, dt, tt) {
    // ad borudan kısadır, iki uçta boya kalır; bölme çizgisi borunun kıvrımını sık noktayla izler, harf yarım kalmaz
    const yaz = o => s.along('dirtcrush', dt, 0.246, 0.0350, { stretch: 1.04, slant: 0.22, ...o }), L = dt.len, N = 20;
    const yari = k => [...Array(N + 1).keys()].map(i => dt.at(-0.02 + (L + 0.04) * i / N, 0.0012 * k)).concat([...Array(N + 1).keys()].map(i => dt.at(L + 0.02 - (L + 0.04) * i / N, 0.034 * k)));
    s.within(yari(1), () => yaz()); s.within(yari(-1), () => yaz({ ch: '#f00' }));
    s.along('dr', tt, 0.320, 0.0150, { off: 0.004, ch: '#f00' });
  },
  /** Kubik Scope: saten arduvazda alt borunun dibine yakın, boyanın açık tonunda küçük ad. */
  marti(s, dt, tt) {
    s.along('kubik', dt, 0.205, 0.0197, { stretch: 1.46, off: 0.0020 }); s.along('scope', tt, 0.440, 0.0105, { off: 0.0010 });
  },
  /** Ravine Zeno: saten zeytinde alt boruyu enine dolduran koyu ad, üst boruda küçük model adı. */
  yoruk(s, dt, tt) {
    s.along('ravine', dt, 0.190, 0.0300, { stretch: 0.92 }); s.along('zeno', tt, 0.440, 0.0110);
  },
  /** Rockraider Street: mat siyahın üstünde gri, dar harfli marka alt boruyu göbekten boynuna dek doldurur; boyunda küçük beyaz künye. */
  kaya(s, dt) {
    s.along('ROCKRAIDER', dt, 0.2060, 0.0280, { stretch: 1.21 }); s.along('STREET 26', dt, 0.428, 0.0090, { off: -0.010 });
  },
  /** Dartmoon Wasp: çıplak gri metalde yandan yazı görünmez (dev ad alt borunun karnındadır, kadro modelinde); sele borusunun dibinde küçük siyah künye. */
  ari(s) {
    const k = new Axis(s.o, [[0.1700, -0.0225], [0.2350, -0.0510]]); for (let i = 0; i < 8; i++) s.ribbon(k, 0.010 + i * 0.0052, 0.0126 + i * 0.0052, i % 3 ? 0.0060 : 0.0078, i % 3 ? 0.0060 : 0.0078);
  },
  /** Ferrum Billy Goat: ince krom boruda boyunca siyah marka (yazı borunun yanından taşmaz, yoksa kıvrımda uzar), üst boruda çatalın renginde küçük model adı. */
  keci(s, dt, tt) {
    s.along('ferrum', dt, 0.292, 0.0245, { stretch: 1.55 }); s.along('billygoat', tt, 0.215, 0.0145, { ch: '#f00' });
  },
  /** Aspire Jackal 24: alt borunun dibinde siyah marka, üst borunun kafa ucunda model adı. */
  cakal(s, dt, tt) {
    s.along('aspire', dt, 0.150, 0.0195, { stretch: 1.42 }); s.along('jackal24', tt, 0.335, 0.0130);
  },
};
/** Boruların gölgesi (yarı derinlikleri, metre): alt boru, üst boru. Yalnız ışığın dolaştığı düz yanakta: karna doğru koyulaşır, sırtın altında ince bir çizgi kalır, düğümlerde koyulaşır. */
const HALF = { lodos: [0.0325, 0.0185], sis: [0.0268, 0.0180], firtina: [0.030, 0.021], ida: [0.026, 0.017], kartal: [0.0258, 0.0171], sahin: [0.0247, 0.0164], poyraz: [0.032, 0.021], kackar: [0.031, 0.020], kasirga: [0.028, 0.019], yaman: [0.028, 0.021], taklaci: [0.023, 0.020], marti: [0.0277, 0.0137], yoruk: [0.0265, 0.0152], kaya: [0.022, 0.0165], ari: [0.0310, 0.0228], keci: [0.019, 0.016], cakal: [0.021, 0.018] };
function golge(s, id, dt, tt, ss) {
  const q = HALF[id]; if (!q) return; const [d, t] = q, L = dt.len, T = tt.len; // devran kendi ışığını kendi çizer
  s.shade(dt, 0.01, L + 0.02, -d * 0.86, d * 0.72, 0.46, 0.07); s.shade(dt, 0.05, L - 0.03, d * 0.60, d * 0.16, 0.20, 0.06); s.shade(dt, -0.05, 0.085, 0, d * 1.5, 0.34, 0.09); s.shade(dt, L - 0.045, L + 0.06, 0, d * 1.5, 0.26, 0.05);
  s.shade(tt, 0, T + 0.02, -t * 0.88, t * 0.72, 0.42, 0.06); s.shade(tt, 0.03, T - 0.03, t * 0.60, t * 0.16, 0.18, 0.06); s.shade(tt, -0.04, 0.055, 0, t * 1.4, 0.30, 0.06); s.shade(ss, 0.02, ss.len, -0.012, 0.011, 0.38, 0.06);
}
/** -> işlev(side, o) */
export const DESIGN = Object.fromEntries(Object.entries(ART).map(([id, fn]) => [id, (s, o) => { const A = AX[id], k = n => new Axis(o, A[n]); fn(s, k('dt'), k('tt'), k('ss'), (y, z) => [o.bb[0] + y, o.bb[1] + z], A.cs && k('cs')); golge(s, id, k('dt'), k('tt'), k('ss')); }]));
/** Bir boru ekseni (kadro çıkartmaları, ek-art.js). */
export const axisOf = (id, o, n) => AX[id]?.[n] && new Axis(o, AX[id][n]);
