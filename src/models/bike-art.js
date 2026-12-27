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
  firtina: { dt: [[0.0755, 0.1290], [0.1255, 0.1735], [0.1955, 0.2300], [0.2592, 0.2710], [0.3435, 0.3172], [0.4255, 0.3640], [0.5045, 0.4091], [0.5700, 0.4460]], tt: [[0.2790, 0.0530], [0.3133, 0.0978], [0.3746, 0.1784], [0.4360, 0.2590], [0.5010, 0.3417], [0.5660, 0.4240]], ss: [[0.026, -0.396], [0.048, -0.334], [0.073, -0.266], [0.0975, -0.200], [0.1195, -0.143], [0.141, -0.092], [0.1575, -0.038], [0.1585, 0.012]], cs: [[-0.003, -0.350], [-0.004, -0.206], [-0.001, -0.128], [0.014, -0.068]] },
  ida: { dt: [[0.062, 0.176], [0.102, 0.200], [0.158, 0.230], [0.232, 0.270], [0.300, 0.316], [0.382, 0.367], [0.480, 0.430], [0.540, 0.470]], tt: [[0.358, 0.083], [0.416, 0.167], [0.472, 0.250], [0.528, 0.333], [0.585, 0.410]], ss: [[0.030, -0.360], [0.100, -0.265], [0.180, -0.155], [0.250, -0.070]], cs: [[0.002, -0.350], [0.010, -0.250], [0.036, -0.130], [0.070, -0.050]] },
  kartal: { dt: [[0.0503, 0.0386], [0.1225, 0.0924], [0.2588, 0.1941], [0.4658, 0.3485], [0.5107, 0.3886]], tt: [[0.3706, -0.0500], [0.4635, 0.1500], [0.5878, 0.4200]], ss: [[0.0106, -0.4395], [0.0748, -0.3357], [0.1390, -0.2319], [0.2032, -0.1282]] },
  sahin: { dt: [[-0.0007, -0.0119], [0.0481, 0.0233], [0.0984, 0.0598], [0.1885, 0.1360], [0.3030, 0.2330], [0.4561, 0.3627], [0.4949, 0.4020]], tt: [[0.3844, -0.0515], [0.4531, 0.1149], [0.5294, 0.2998], [0.5975, 0.4646]], ss: [[0.0328, -0.4169], [0.1575, -0.2960], [0.2882, -0.1693]] },
  poyraz: { dt: [[0.0300, 0.0970], [0.0660, 0.1360], [0.1130, 0.1700], [0.1720, 0.2050], [0.2450, 0.2480], [0.3175, 0.2920], [0.4240, 0.3590]], tt: [[0.3130, -0.0050], [0.3698, 0.0850], [0.4346, 0.1880], [0.4990, 0.2900], [0.5610, 0.3880]], ss: [[0.0300, -0.4080], [0.0580, -0.3500], [0.1110, -0.2345], [0.1630, -0.1230]], cs: [[-0.0115, -0.3600], [-0.0098, -0.2400], [-0.0080, -0.1280]] },
  boran: { dt: [[0.0592, 0.1190], [0.1168, 0.1608], [0.2048, 0.2152], [0.2816, 0.2632], [0.4096, 0.3432]], tt: [[0.3472, 0.0060], [0.4416, 0.1672], [0.5232, 0.2952], [0.5792, 0.3832]], ss: [[0.0530, -0.3760], [0.1330, -0.2160], [0.1980, -0.0560]] },
  kackar: { dt: [[0.0467, 0.0980], [0.0750, 0.1460], [0.1287, 0.2180], [0.1995, 0.2560], [0.2900, 0.3040], [0.4060, 0.3620], [0.4960, 0.4110]], tt: [[0.3410, 0.0400], [0.4210, 0.1680], [0.4990, 0.2930], [0.5770, 0.4180]], ss: [[0.0750, -0.3450], [0.1260, -0.2110], [0.1800, -0.0570]], cs: [[-0.0050, -0.3500], [-0.0120, -0.2110], [-0.0300, -0.1000]] },
  kasirga: { dt: [[0.0830, 0.0900], [0.1330, 0.1360], [0.1870, 0.1860], [0.2587, 0.2400], [0.3390, 0.3000], [0.4190, 0.3600], [0.4990, 0.4200], [0.5700, 0.4730]], tt: [[0.3730, 0.0300], [0.3750, 0.1000], [0.3810, 0.1720], [0.4070, 0.2170], [0.4800, 0.3000], [0.5550, 0.3870]], ss: [[0.0675, -0.350], [0.0845, -0.300], [0.1235, -0.200], [0.1430, -0.150], [0.1610, -0.100], [0.1755, -0.060], [0.1830, -0.030]] },
  devran: { dt: [[0.1080, 0.2130], [0.1760, 0.2465], [0.2650, 0.2830], [0.3600, 0.3230], [0.4450, 0.3590], [0.5100, 0.3830]], tt: [[0.3640, 0.0500], [0.3920, 0.0980], [0.4640, 0.2000], [0.5380, 0.3020], [0.5830, 0.3700]], ss: [[0.0955, -0.3470], [0.1420, -0.2560], [0.1860, -0.1700], [0.2220, -0.1000]], cs: [[0.0070, -0.3300], [-0.0020, -0.2200], [-0.0100, -0.1300], [-0.0120, -0.0800]] },
  yaman: { dt: [[0.0640, 0.0960], [0.1060, 0.1365], [0.1555, 0.1765], [0.2210, 0.2240], [0.3320, 0.3030], [0.4020, 0.3535], [0.4770, 0.4085], [0.5180, 0.4540]], tt: [[0.3280, 0.0364], [0.4144, 0.1725], [0.5045, 0.3180], [0.5660, 0.4200], [0.6000, 0.4740]], ss: [[0.0475, -0.4410], [0.0940, -0.2660], [0.1290, -0.1350], [0.1636, -0.0040]] },
  taklaci: { dt: [[0.0450, 0.0500], [0.1250, 0.1130], [0.2290, 0.2010], [0.3200, 0.2770], [0.3930, 0.3350], [0.4320, 0.3690]], tt: [[0.3080, 0.0000], [0.3610, 0.0940], [0.4230, 0.2090], [0.4850, 0.3250], [0.5300, 0.4050]], ss: [[0.0750, -0.3550], [0.1290, -0.2470], [0.1640, -0.1780], [0.1840, -0.1350]] },
  marti: { dt: [[0.0142, 0.0131], [0.0663, 0.0496], [0.1195, 0.0845], [0.1700, 0.1234], [0.2196, 0.1634], [0.2691, 0.2035], [0.3187, 0.2435], [0.3678, 0.2842], [0.4162, 0.3256], [0.4609, 0.3711]], tt: [[0.2882, -0.0579], [0.3531, 0.0675], [0.4180, 0.1930], [0.4827, 0.3185], [0.5474, 0.4441]], ss: [[0.077, -0.374], [0.124, -0.304], [0.166, -0.233], [0.213, -0.162], [0.260, -0.095]], cs: [[0.036, -0.348], [0.029, -0.300], [0.020, -0.230], [0.010, -0.150], [0.002, -0.080]] },
  yoruk: { dt: [[0.0290, 0.0104], [0.0996, 0.0601], [0.1669, 0.1135], [0.2333, 0.1681], [0.2998, 0.2227], [0.3662, 0.2773], [0.4326, 0.3319], [0.4951, 0.3912]], tt: [[0.3216, -0.0662], [0.3897, 0.0604], [0.4578, 0.1870], [0.5259, 0.3136], [0.5940, 0.4401]], ss: [[0.0812, -0.3744], [0.1347, -0.2783], [0.1882, -0.1822], [0.2465, -0.0773]], cs: [[0.0401, -0.3477], [0.0298, -0.2785], [0.0194, -0.2093], [0.0075, -0.1302], [-0.0029, -0.0609]] },
  kaya: { dt: [[0.095, 0.066], [0.166, 0.1085], [0.237, 0.151], [0.308, 0.1935], [0.379, 0.236]], tt: [[0.3360, -0.1015], [0.4085, 0.0285], [0.4810, 0.1585], [0.5537, 0.2885]], ss: [[0.047, -0.445], [0.125, -0.360], [0.179, -0.287], [0.260, -0.170]] },
  ari: { dt: [[0.0850, 0.1465], [0.1240, 0.1675], [0.3300, 0.2710], [0.4920, 0.3530]], tt: [[0.3010, 0.0000], [0.3350, 0.0800], [0.4315, 0.1900], [0.5595, 0.3380]], ss: [[0.0410, -0.4130], [0.1060, -0.3130], [0.1770, -0.2050], [0.2490, -0.0870]] },
  keci: { dt: [[0.0060, 0.0100], [0.1255, 0.1219], [0.2451, 0.2339], [0.3646, 0.3458], [0.4762, 0.4503]], tt: [[0.2170, -0.0599], [0.2948, 0.0652], [0.3725, 0.1904], [0.4503, 0.3156], [0.5228, 0.4324]], ss: [[0.0690, -0.3003], [0.1180, -0.2131], [0.1670, -0.1260], [0.2060, -0.0566]] },
  cakal: { dt: [[0.0084, 0.0106], [0.0639, 0.0601], [0.1194, 0.1096], [0.175, 0.1591], [0.2305, 0.2086], [0.286, 0.2581], [0.3415, 0.3076], [0.3956, 0.3691]], tt: [[0.1567, -0.0321], [0.1955, 0.0303], [0.2358, 0.0929], [0.2806, 0.1523], [0.3261, 0.2101], [0.3709, 0.2684], [0.4157, 0.3268], [0.4605, 0.3851]], ss: [[0.0242, -0.3227], [0.0594, -0.2404], [0.0946, -0.158], [0.1298, -0.0756]] },
};
/** Borunun s0..s1 arasını saran çokgen: içine çizilen iri harf komşu borulara taşmaz. */
const band = (A, s0, s1, n) => { const P = []; for (let i = 0; i <= 16; i++) P.push(A.at(s0 + (s1 - s0) * i / 16, n)); for (let i = 16; i >= 0; i--) P.push(A.at(s0 + (s1 - s0) * i / 16, -n)); return P; };

/** Radion Loop'un yazısı fotoğrafta 225 mm uzundur. */
const RADION = 0.222 / 0.056 * CAP / MARK.radion[0];

const ART = {
  /** DR Monday: gövdenin kendi tonunda, borunun kenarında kesilen dev yazı; küçük künyeler koyu. */
  firtina(s, dt, tt, ss, b, cs) {
    s.along('monday', dt, 0.318, 0.0430, { off: 0.0015 }); s.along('dr', tt, 0.142, 0.0170, { ch: '#f00' }); s.along('200 mm', tt, 0.232, 0.0068, { ch: '#f00' }); s.ribbon(tt, 0.265, 0.430, -0.0009, 0.0009, { ch: '#f00' });
    s.along('monday core', cs, 0.150, 0.0078, { ch: '#f00' }); s.along('dr', ss, 0.105, 0.0150);
  },
  /** Kubik 220: baştan sona parlak koyu petrol; alt borunun alt yarısını dolduran gümüş ad, gerisi boyanın bir ton açığıyla fısıldar. */
  ida(s, dt, tt, ss) {
    s.along('kubik', dt, 0.142, 0.0350, { stretch: 1.42, off: 0.0010 }); s.along('220', tt, 0.330, 0.0110, { ch: '#003' }); s.along('220 mm race', ss, 0.130, 0.0070, { ch: '#003' });
  },
  /** Ravine Newton: alt boruyu dolduran marka; dip, kule ve zincir kolunun önü siyah, boyaya keskin kesikle geçer. */
  kartal(s, dt, tt, ss, b) {
    s.within([b(-0.09, -0.068), b(0.330, -0.068), b(0.262, 0.125), dt.at(0.092, 0.050), dt.at(0.052, -0.050), b(-0.09, 0.10)], () => s.poly([b(-0.09, -0.1), b(0.4, -0.1), b(0.4, 0.3), b(-0.09, 0.3)]));
    s.hole(dt, 0, 0, [[0.040, -0.050], [0.080, 0.050], [0.0835, 0.050], [0.0435, -0.050]]); s.within([b(-0.05, -0.03), b(0.085, -0.03), b(0.075, -0.10), b(0.052, -0.244), b(-0.05, -0.168)], () => s.poly([b(-0.06, -0.02), b(0.1, -0.02), b(0.1, -0.3), b(-0.06, -0.3)]));
    s.along('ravine', dt, 0.262, 0.0330, { off: 0.0020, stretch: 1.34 }); s.along('newton', tt, 0.150, 0.0130); s.along('200', tt, 0.262, 0.0130);
  },
  /** Trax Recess: baştan sona asit limon; alt boruyu dolduran simsiyah marka, üst boruda küçük model adı, dingilde kolların ucu keskin kesikle siyah. */
  sahin(s, dt, tt, ss, b) {
    s.along('trax', dt, 0.372, 0.0350, { off: 0.0020, stretch: 1.42 });
    s.along('recess', tt, 0.165, 0.0140, { off: 0.0015 });
    s.within([b(-0.05, -0.55), b(-0.05, -0.352), b(0.030, -0.372), b(0.115, -0.352), b(0.115, -0.55)], () => s.poly([b(-0.06, -0.56), b(-0.06, -0.3), b(0.13, -0.3), b(0.13, -0.56)]));
  },
  /**
   * DR Ibex: mat siyahta tek açık şey, alt borunun ön yarısında üst üste duran iki dev harf: borunun içinde dik dururlar, yukarıdan aşağıya D ile R okunur.
   * Üst borunun önünde küçük amblem, zincir kolunda bir ton açık söz.
   */
  poyraz(s, dt, tt, ss, b, cs) {
    const e = s.left ? -1 : 1, put = (n, P, hole) => s[hole ? 'hole' : 'shape'](dt, 0, 0, P.map(([u, v]) => [n + v, -0.0075 - e * u]), ...(hole ? [] : ['#0f0'])), w = 0.0205, k = 0.0150, t = 0.0150, H = 0.094; // u: harfin sağı, v: yukarısı
    put(0.254, [[-w, 0], [-w, H], [w - 0.012, H], [w, H - 0.015], [w, 0.015], [w - 0.012, 0]]); put(0.254, [[-w + k, t], [-w + k, H - t], [w - k - 0.001, H - t], [w - k, H - t - 0.003], [w - k, t + 0.003], [w - k - 0.001, t]], 1);
    put(0.150, [[-w, 0], [-w, H], [w - 0.010, H], [w, H - 0.013], [w, 0.049], [w - 0.008, 0.039], [w, 0], [w - 0.0155, 0], [w - 0.0220, 0.034], [-w + k, 0.034], [-w + k, 0]]); put(0.150, [[-w + k, 0.050], [-w + k, H - t], [w - k, H - t], [w - k, 0.050]], 1);
    s.along('dr', tt, 0.474, 0.0230, { off: 0.0010 }); s.along('ibex', cs, 0.115, 0.0105, { ch: '#003' });
  },
  /** Radion Loop: koyu gümüş karbonda alt borunun alt yarısını kenardan kenara dolduran, öne yatık siyah marka; başka hiçbir yazısı yoktur. */
  boran(s, dt) {
    s.along('radion', dt, 0.182, 0.0560, { stretch: RADION });
  },
  /** Santa Luz Drifter: parlak koyu kırmızıda alt borunun düz boyunu dolduran krem ad; üst borunun önünde küçük model adı. */
  kackar(s, dt, tt) {
    s.along('santaluz', dt, 0.380, 0.0400, { stretch: 1.36 }); s.along('drifter', tt, 0.380, 0.0085, { off: 0.010 });
  },
  /** Santa Luz V12: zeytin yeşilinde alt boruyu dolduran neon sarı, öne yatık köşeli ad; arka omuzda küçük model adı. */
  kasirga(s, dt, tt, ss) {
    s.along('santaluzv', dt, 0.352, 0.0305, { stretch: 1.20 }); s.along('v12', ss, 0.296, 0.0158, { off: -0.0015, stretch: 1.3 });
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
  /** Commensal FRX: üst boruda aralıklı, köşeli siyah harfler, üst kolda yatık model adı ile iki ince devre çizgisi. */
  yaman(s, dt, tt, ss) {
    s.along('commensal', tt, 0.330, 0.0238, { off: 0.0050, stretch: 1.02, ink: 0.35 }); s.along('frx', ss, 0.330, 0.0180, { off: 0.0062, stretch: 1.2, ink: 0.3 });
    s.ribbon(ss, 0.070, 0.258, -0.0072, -0.0038, { ch: '#0f0' }); s.ribbon(ss, 0.070, 0.215, -0.0018, 0.0016, { ch: '#0f0' }); s.ribbon(ss, 0.268, 0.398, -0.0084, -0.0050, { ch: '#0f0' });
  },
  /** DR Dirt Crush: parlak siyahta alt boruyu boydan boya dolduran, öne yatık ad; üst yarısı sarı, alt yarısı turuncu, ikisinin arasından ince siyah bir çizgi geçer. */
  taklaci(s, dt, tt) {
    const yaz = o => s.along('dirtcrush', dt, 0.232, 0.0370, { stretch: 1.22, slant: 0.22, ...o }), L = dt.len;
    s.within([dt.at(-0.02, 0.0012), dt.at(L * 0.33, 0.0012), dt.at(L * 0.66, 0.0012), dt.at(L + 0.02, 0.0012), dt.at(L + 0.02, 0.05), dt.at(L * 0.66, 0.05), dt.at(L * 0.33, 0.05), dt.at(-0.02, 0.05)], () => yaz()); s.within([dt.at(-0.02, -0.0012), dt.at(L * 0.33, -0.0012), dt.at(L * 0.66, -0.0012), dt.at(L + 0.02, -0.0012), dt.at(L + 0.02, -0.05), dt.at(L * 0.66, -0.05), dt.at(L * 0.33, -0.05), dt.at(-0.02, -0.05)], () => yaz({ ch: '#f00' }));
    s.along('dr', tt, 0.320, 0.0150, { off: 0.004, ch: '#f00' });
  },
  /** Kubik Scope: alt boruda boyanın koyu tonunda sakin marka, üst boruda küçük beyaz model adı. */
  marti(s, dt, tt) {
    s.along('kubik', dt, 0.300, 0.0350, { stretch: 1.48, off: 0.0010 }); s.along('scope', tt, 0.300, 0.0140, { off: 0.0015, ch: '#f00' });
  },
  /** Ravine Zeno: alt borunun kırımı üstündeki düz yanağı baştan sona dolduran marka, üst boruda amblem ile model. */
  yoruk(s, dt, tt) {
    s.along('ravine', dt, 0.330, 0.0310, { stretch: 1.36 }); s.along('zeno', tt, 0.170, 0.0140);
  },
  /** Rockraider Street: mat siyahın üstünde gri, dar harfli marka alt boruyu göbekten boynuna dek doldurur; boyunda küçük beyaz künye. */
  kaya(s, dt) {
    s.along('ROCKRAIDER', dt, 0.172, 0.0310, { stretch: 1.16 }); s.along('STREET 26', dt, 0.402, 0.0095, { off: -0.012 });
  },
  /** Dartmoon Wasp: çıplak gri metalde yandan yazı görünmez (dev ad alt borunun karnındadır, kadro modelinde); sele borusunun dibinde küçük siyah künye. */
  ari(s) {
    const k = new Axis(s.o, [[0.1700, -0.0225], [0.2350, -0.0510]]); for (let i = 0; i < 8; i++) s.ribbon(k, 0.010 + i * 0.0052, 0.0126 + i * 0.0052, i % 3 ? 0.0060 : 0.0078, i % 3 ? 0.0060 : 0.0078);
  },
  /** Ferrum Billy Goat: ince krom boruda boyunca siyah marka (yazı borunun yanından taşmaz, yoksa kıvrımda uzar), üst boruda çatalın renginde küçük model adı. */
  keci(s, dt, tt) {
    s.along('ferrum', dt, 0.292, 0.0245, { stretch: 1.55 }); s.along('billygoat', tt, 0.215, 0.0145, { ch: '#f00' });
  },
  /** Aspire Jackal 24: alt boruyu boydan boya dolduran siyah marka, üst borunun başında model adı. */
  cakal(s, dt, tt) {
    s.within(band(dt, 0.02, 0.50, 0.0245), () => s.along('aspire', dt, 0.262, 0.0340, { stretch: 1.50, off: 0.0015 })); s.along('jackal24', tt, 0.190, 0.0135);
  },
};
/** Boruların gölgesi (yarı derinlikleri, metre): alt boru, üst boru. Yalnız ışığın dolaştığı düz yanakta: karna doğru koyulaşır, sırtın altında ince bir çizgi kalır, düğümlerde koyulaşır. */
const HALF = { firtina: [0.030, 0.021], ida: [0.026, 0.017], kartal: [0.030, 0.019], sahin: [0.029, 0.018], poyraz: [0.032, 0.021], kackar: [0.031, 0.020], kasirga: [0.028, 0.019], yaman: [0.028, 0.021], taklaci: [0.023, 0.020], marti: [0.0285, 0.019], yoruk: [0.0285, 0.019], kaya: [0.024, 0.018], ari: [0.024, 0.017], keci: [0.019, 0.016], cakal: [0.024, 0.016] };
function golge(s, id, dt, tt, ss) {
  const q = HALF[id]; if (!q) return; const [d, t] = q, L = dt.len, T = tt.len; // devran kendi ışığını kendi çizer
  s.shade(dt, 0.01, L + 0.02, -d * 0.86, d * 0.72, 0.46, 0.07); s.shade(dt, 0.05, L - 0.03, d * 0.60, d * 0.16, 0.20, 0.06); s.shade(dt, -0.05, 0.085, 0, d * 1.5, 0.34, 0.09); s.shade(dt, L - 0.045, L + 0.06, 0, d * 1.5, 0.26, 0.05);
  s.shade(tt, 0, T + 0.02, -t * 0.88, t * 0.72, 0.42, 0.06); s.shade(tt, 0.03, T - 0.03, t * 0.60, t * 0.16, 0.18, 0.06); s.shade(tt, -0.04, 0.055, 0, t * 1.4, 0.30, 0.06); s.shade(ss, 0.02, ss.len, -0.012, 0.011, 0.38, 0.06);
}
/** -> işlev(side, o) */
export const DESIGN = Object.fromEntries(Object.entries(ART).map(([id, fn]) => [id, (s, o) => { const A = AX[id], k = n => new Axis(o, A[n]); fn(s, k('dt'), k('tt'), k('ss'), (y, z) => [o.bb[0] + y, o.bb[1] + z], A.cs && k('cs')); golge(s, id, k('dt'), k('tt'), k('ss')); }]));
