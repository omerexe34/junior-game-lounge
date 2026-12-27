/**
 * Bisiklet geometrisi: katalogdaki `geo` + buradaki stil tablosundan bütün eklem noktaları türetilir.
 * Hepsi araç çerçevesinde, süspansiyon boştayken; bisikletin düzlemi yz olduğu için eklemler [y, z] çiftidir.
 *
 * Arka süspansiyon genel bir dört çubuk mekanizmasıdır:
 *   P1 kadro - alt kol, P2 alt kol - üst parça, P3 üst parça - salıncak, P4 salıncak - kadro, P5 amortisörün hareketli ucu, P6 kadro ucu.
 *   axleOn 'stay': dingil üst parçada (Horst mafsalı ya da çift kısa kollu VPP), 'arm': dingil alt kolda (tek mil).
 *   shockOn 'rock': amortisörü salıncak iter, 'arm': alt kol, 'stay': üst maşa iter.
 * Python tarafı (tools/models) aynı noktaları tools/models/spec.mjs üzerinden okur; modeller bu yüzden eklemlere tam oturur.
 */
import { clamp } from '../core/math.js';
import { DRIVES, STOCK_DRIVE } from './drive-kit.js';
import { FORKS, MOUNT, forkBody } from './fork-kit.js';
const D2R = Math.PI / 180;
export const PITCH = 0.0127; // zincir baklası
export const toothR = t => PITCH / (2 * Math.sin(Math.PI / t));

const STRETCH = [0.14, 0.26]; // bacağın uzayıp kısaldığı düz bölüm: kaliper kulağının üstü, kemerin altı
/** Amortisörler: tür, yay var mı. */
const S = {
  // Eklemler orta göbeğe (BB) göre [y, z]; P2d arka dingile göredir. up: vitrinde sele borusunun açık durduğu fazlalık (inişte sele aşağıdadır); iç borusu siyahtır. jock: makaraların dingile göre yeri (aktarıcısı farklı bisiklette). loop: ön fren hortumu öne açılan uzun bir kavisle iner (sayıysa o kadar daha öne). ring1: sol iç borunun tacın dibindeki kırmızı halkası (hava yanı). fend: ön çamurluğun dingil çevresindeki açıları. tall: çatalın taçla dingil arasında fazladan boyu. seat: inişte kalçaya yer açan alçak sele, borunun kadroya girdiği yere dek iner.
  firtina: { cs: 0.445, bb: 0.349, head: 0.110, fork: 'dh40', shock: 'dhz2', carbon: true, st: [[0.05, -0.003], [0.277, 0.010], [0.392, -0.010]], seat: [0.565, -0.12], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 34, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2,
    P1: [0.0447, 0.0161], P2d: [-0.0066, 0.0802], P3: [0.1495, 0.0581], P4: [0.1510, 0.1766], P5: [0.0780, 0.0616], P6: [0.2851, 0.2023] },
  ida: { cs: 0.438, bb: 0.350, head: 0.105, fork: 'dh40', shock: 'dhz2', carbon: true, axleOn: 'arm', idler: 15, st: [[0.05, -0.030], [0.235, -0.024], [0.374, -0.044]], seat: [0.552, -0.120], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 34, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2,
    P1: [0.1780, -0.0340], P2: [0.0561, -0.0451], P3: [0.0621, 0.0713], P4: [0.1077, 0.0560], P5: [0.1274, -0.0027], P6: [0.2667, 0.2007] },
  kartal: { cs: 0.438, bb: 0.348, head: 0.108, fork: 'dh38', shock: 'vvc', st: [[0.05, -0.012], [0.27, -0.037], [0.395, -0.082]], seat: [0.540, -0.134], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 34, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2,
    P1: [0.050, 0.016], P2d: [-0.012, 0.048], P3: [0.222, -0.092], P4: [0.225, 0.084], P5: [0.262, -0.003], P6: [0.371, 0.211] },
  sahin: { cs: 0.440, bb: 0.347, head: 0.110, fork: 'en38', shock: 'sdc', axleOn: 'arm', idler: 16, st: [[0.10, -0.020], [0.39, -0.076]], seat: [0.540, -0.130], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 34, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2,
    P1: [0.103, -0.012], P2d: [0, 0], P3: [0.306, -0.152], P4: [0.305, -0.042], P5: [0.345, 0.018], P6: [0.122, 0.036] },
  poyraz: { cs: 0.4436, bb: 0.3439, head: 0.116, tall: 0.013, fork: 'en38', shock: 'hx2', dropper: true, up: 0.096, ring1: true, st: [[0.053, 0.0060], [0.127, 0.0055], [0.200, -0.0010], [0.310, -0.0364], [0.4190, -0.0716]], seat: [0.505, -0.1000], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6, shockOn: 'stay',
    P1: [0.0600, 0.0100], P2: [-0.0085, -0.3850], P3: [0.1728, -0.0333], P4: [0.1575, 0.0400], P5: [0.2117, -0.0282], P6: [0.3332, 0.2493] },
  // Ölçüler oyuncunun fotoğrafından (yandan, 1.6 mm bir piksel): amortisör göz göze 230, strok 65 mm çıkar
  boran: { cs: 0.4432, bb: 0.3468, head: 0.122, tall: 0.013, fork: 'en38', shock: 'sda', carbon: true, dropper: true, up: 0.196, st: [[0.060, 0.0060], [0.136, 0.0256], [0.200, 0.0190], [0.272, -0.0120], [0.352, -0.0410], [0.4540, -0.0785]], seat: [0.5250, -0.0920], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6,
    P1: [0.0540, 0.0100], P2d: [-0.0304, 0.0504], P3: [0.2320, 0.0560], P4: [0.2056, 0.1536], P5: [0.2445, 0.0760], P6: [0.3504, 0.2800] },
  kackar: { cs: 0.440, bb: 0.346, head: 0.112, fork: 'en38', shock: 'hx2', carbon: true, dropper: true, st: [[0.176, -0.0140], [0.30, -0.0460], [0.402, -0.0723]], seat: [0.515, -0.133], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6, shockOn: 'arm',
    P1: [0.0707, 0.0118], P2: [0.0240, -0.0580], P3: [0.2700, -0.1380], P4: [0.2815, -0.0390], P5: [0.0733, -0.0591], P6: [0.1875, 0.1405] },
  devran: { cs: 0.438, bb: 0.3246, head: 0.104, tall: 0.010, loop: true, fork: 'en38', shock: 'hx2', carbon: true, dropper: true, up: 0.180, st: [[0.09, 0.016], [0.30, -0.020], [0.415, -0.058]], seat: [0.545, -0.098], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6,
    P1: [0.0520, 0.0735], P2: [0.0340, -0.0680], P3: [0.2455, -0.0495], P4: [0.2205, 0.0370], P5: [0.2685, 0.0925], P6: [0.0520, 0.0735] },
  // Ölçüleri oyuncunun fotoğrafından okundu: dingiller, mafsallar, amortisörün gözleri ve sele borusu 3 mm içinde.
  kasirga: { cs: 0.4503, bb: 0.3506, head: 0.120, fork: 'dh40', shock: 'vvc', carbon: true, st: [[0.340, -0.0030], [0.400, -0.0305], [0.455, -0.0557]], seat: [0.586, -0.108], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 34, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2, shockOn: 'arm',
    P1: [0.0470, 0.0260], P2: [0.0220, -0.0580], P3: [0.2100, 0.0450], P4: [0.3310, 0.0320], P5: [0.1290, -0.0300], P6: [0.2400, 0.1660] },
  yaman: { cs: 0.4605, bb: 0.3697, head: 0.130, fend: [97, 157], fork: 'dh40', shock: 'hx2', axleOn: 'arm', st: [[0.200, -0.0050], [0.300, 0.0040], [0.4445, -0.0565]], seat: [0.598, -0.122], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 34, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2,
    P1: [0.0826, -0.0135], P2d: [0.0432, 0.0195], P3: [0.1636, -0.0040], P4: [0.1650, 0.1460], P5: [0.1960, 0.0360], P6: [0.3190, 0.2548] },
  // Rambler: sele borusunu saran salıncak dik duran yayı tepeden bastırır. Ölçüler oyuncunun fotoğrafından.
  lodos: { cs: 0.4408, bb: 0.347, head: 0.100, fork: 'dh40', shock: 'dhz2', st: [[0.060, 0.012], [0.150, 0.023], [0.230, 0.023], [0.330, -0.004], [0.4002, -0.0337]], seat: [0.5620, -0.0985], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 30, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 2,
    P1: [0.0726, -0.0193], P2d: [-0.0150, 0.0675], P3: [0.2491, -0.0698], P4: [0.2348, 0.0279], P5: [0.2771, 0.0882], P6: [0.0611, 0.0440] },
  // G4: göbekte dişli kutusu. Zincir yüksek ana mildeki makaradan geçer, boş kolu maşaların arasından ikinci makaraya çıkar (tense). Arkada tek dişli vardır; vites kablosu kutuya girer.
  sis: { cs: 0.4306, bb: 0.3517, head: 0.115, fork: 'dh40', shock: 'dhz2', axleOn: 'arm', idler: 18, bare: false, no2: true, st: [[0.250, 0.010], [0.414, -0.0506]], seat: [0.500, -0.075], hub: 0.0785, chainX: 0.0565, crank: 0.165, ring: 28, cogs: [25], gear: 0, tense: [0.1200, -0.0500, 0.0243],
    P1: [0.2007, -0.0258], P2d: [-0.0384, 0.0374], P3: [0.0335, -0.0175], P4: [0.1205, 0.0123], P5: [0.1777, -0.0277], P6: [0.2418, 0.2043] },
  taklaci: { cs: 0.395, bb: 0.326, head: 0.112, fork: 'dj34', shock: 'hsl', axleOn: 'arm', st: [[0, 0.005], [0.316, -0.074]], seat: [0.425, -0.11], hub: 0.0675, chainX: 0.052, crank: 0.17, ring: 30, cogs: [14], gear: 0,
    P1: [0.044, 0.032], P2d: [0.034, 0.030], P3: [0.228, -0.015], P4: [0.2808, -0.0206], P5: [0.228, -0.015], P6: [0.3094, 0.1534] },
  // gap: 29'luk çatal 26'lık tekerin üstünde durur, köprüyle lastiğin arası açıktır (oyuncunun fotoğrafı). Tek dişli, zinciri kısa bir aktarıcı gerer.
  kaya: { bare: true, cs: 0.431, bb: 0.333, head: 0.116, gap: 0.079, fork: 'tr36', st: [[0, 0.004], [0.362, -0.1425]], seat: [0.441, -0.176], hub: 0.074, chainX: 0.052, crank: 0.17, ring: 32, cogs: [25, 22, 19, 17, 14, 13, 11], gear: 4 },
  // Kadrosu alçak, çatalı uzundur: 29'luk bacaklar 27.5'lik tekerin üstünde durur. Sele borusu göbeğin üstünde dik çıkıp geriye kırılır.
  ari: { cs: 0.423, bb: 0.3348, head: 0.117, gap: 0.052, low: -0.018, tall: 0.014, loop: 0.045, fork: 'en38', st: [[0, 0.004], [0.105, 0.003], [0.391, -0.116]], seat: [0.516, -0.129], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [25, 22, 19, 17, 15, 13, 11], gear: 1 },
  marti: { cs: 0.425, bb: 0.312, head: 0.115, fork: 'tr36', dropper: true, st: [[0, 0], [0.324, -0.0808]], seat: [0.485, -0.128], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6 },
  yoruk: { cs: 0.430, bb: 0.318, head: 0.115, fork: 'tr36', dropper: true, st: [[0, 0], [0.357, -0.0895]], seat: [0.508, -0.142], hub: 0.074, chainX: 0.055, crank: 0.17, ring: 32, cogs: [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10], gear: 6 },
  keci: { cs: 0.388, bb: 0.318, head: 0.110, fork: 'dj34', st: [[0, 0.0064], [0.25, -0.07]], seat: [0.375, -0.108], hub: 0.0675, chainX: 0.050, crank: 0.17, ring: 28, cogs: [13], gear: 0 },
  cakal: { cs: 0.370, bb: 0.306, head: 0.112, fork: 'dj34', st: [[0, 0], [0.188, -0.0480]], seat: [0.262, -0.075], hub: 0.0675, chainX: 0.050, crank: 0.17, ring: 25, cogs: [11], gear: 0 },
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1]], dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const ang = (a, b) => Math.atan2(b[0] - a[0], b[1] - a[1]), wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI)); // +z'den +y'ye doğru
/** Kemikler: her hareketli parça bir kemik. */
export const BONE = { frame: 0, steer: 1, lowers: 2, wheelF: 3, wheelR: 4, arm: 5, stay: 6, rock: 7, shockA: 8, shockB: 9, spring: 10, crank: 11, pedalL: 12, pedalR: 13, leverL: 14, leverR: 15, cage: 16, seat: 17 };

/**
 * Katalog bisikletinden ölçü seti. fork, shock, bar: takılan parçalar (data/parts.js; yoksa bisikletin kendininki). Çatal değişince furş yerinden oynamaz, teker yerde kalır:
 * dingil, dirsek ofseti farkı kadar ileri geri kayar, taç ile teker arasındaki boy ona göre bulunur. Yol hep bisikletindir.
 */
export function makeSpec(item, { fork, shock, bar, mech, show = false } = {}) {
  const g = item.geo, s0 = S[item.id] || S[g.shock ? 'kartal' : 'marti'], drive = DRIVES[mech?.model], own = DRIVES[STOCK_DRIVE[item.id]], s = drive ? { ...s0, pivot: null, ...drive, bare: !!drive.bare, tense: null } : own ? { ...s0, jock: own.jock, teeth: own.teeth, pivot: own.pivot } : s0, // drive: dükkândan takılan aktarıcı kendi rublesi ve makaralarıyla gelir
    [rake0, gapF] = MOUNT[s.fork], gap0 = s.gap ?? gapF, forkId = forkBody(item.id, s.fork, fork), F = FORKS[forkId], R = g.wheelR, Rr = g.wheelRr || R, a = g.hta * D2R;
  const bb = [s.bb, -g.wheelbase / 2 + Math.sqrt(s.cs ** 2 - (Rr - s.bb) ** 2)], axleR = [Rr, -g.wheelbase / 2];
  const up = [Math.sin(a), -Math.cos(a)], fwd = [Math.cos(a), Math.sin(a)], more = F.rake - rake0, grow = more * fwd[0] / up[0], a2c = R + g.travelF + gap0 + grow + (s.tall || 0), axleF = [R, g.wheelbase / 2 + more * fwd[1] - grow * up[1]], S0 = [axleF[0] - fwd[0] * F.rake, axleF[1] - fwd[1] * F.rake]; // S0: direksiyon ekseninin dingil hizası
  const along = (d, f = 0) => [S0[0] + up[0] * d + fwd[0] * f, S0[1] + up[1] * d + fwd[1] * f];
  const o = { ...s, id: item.id, name: item.name, geo: g, forkId, fork: F, shockId: g.shock ? shock?.model || s.shock : null, rise: g.rise + (bar?.rise || 0), R, Rr, hta: a, bb, axleR, axleF, up, fwd, rake: F.rake, S0, a2c, along, legX: F.legX, legZ: F.legZ, stanchion: F.r, dual: !!F.dual, fs: !!g.shock, single: s.cogs.length === 1 && !(drive && drive.jock), bare: s.bare ?? s.cogs.length === 1,
    loop: s.loop, head0: along(a2c), head1: along(a2c + s.head), st: s.st.map(p => add(bb, p)), seat: add(bb, show && s.up ? [s.seat[0] + s.up, s.seat[1]] : s.seat), ringR: toothR(s.ring), cogR: toothR(s.cogs[s.gear]), axleOn: s.axleOn || 'stay', shockOn: s.shockOn || 'rock' };
  // Alt bacak: dipte tacın altına değmeyecek kadar kısalır, tekere değmeyecek kadar uzar; ikisi çatışırsa taç kazanır
  const most = a2c - g.travelF - F.seal - F.gap; o.legs = Math.min(most, s.low ?? Math.max(0, R + gap0 - gapF - F.arch - 0.002)); o.leg = y => y + o.legs * clamp((y - STRETCH[0]) / (STRETCH[1] - STRETCH[0]), 0, 1);
  if (o.fs) { for (const k of ['P1', 'P3', 'P4', 'P5', 'P6']) o[k] = add(bb, s[k]); o.P2 = s.P2d ? add(axleR, s.P2d) : add(bb, s.P2); o.link = linkOf(o); }
  // Dişlilerin yanal dizilimi: seçili dişli zincir hattına gelecek şekilde
  o.cogGap = s.cogs.length > 9 ? 0.0037 : 0.0044; o.cogX = i => o.chainX + (i - s.gear) * o.cogGap;
  // Avara dişli: yüksek milli kadroda zincir aynakoldan ana mile çıkar, oradan rubleye iner. idler: diş sayısı (mil P1'de) ya da [diş, y, z]
  if (s.idler) { const [t, y, z] = [s.idler].flat(); o.idler = { p: z === undefined ? o.P1 : add(bb, [y, z]), r: toothR(t) }; }
  if (s.tense) o.tense = { p: add(bb, s.tense), r: s.tense[2] }; // zincirin boş kolunu yukarı kaldıran kılavuz makara: [y, z, r], zincir üstünden geçer
  // Arka aktarıcı makaraları (arka dingile göre)
  if (!o.single) { const big = toothR(s.cogs[0]), long = s.cogs.length > 9; o.jockR = toothR(s.teeth?.[0] || (long ? 13 : 12)); o.jockR1 = toothR(s.teeth?.[1] || (long ? 13 : 12)); o.jock0 = [axleR[0] - Math.max(big * 0.72, o.cogR) - 0.034, axleR[1] + 0.014]; o.jock1 = [o.jock0[0] - (long ? 0.09 : 0.062), o.jock0[1] + 0.028]; if (s.jock) { o.jock0 = add(axleR, s.jock[0]); o.jock1 = add(axleR, s.jock[1]); } if (s.pivot) o.pivot = add(axleR, s.pivot); }
  return o;
}

const STEPS = 32, LINKS = new Map();
/** Kol tablosu bisiklet başına bir kez hesaplanır (1500 çözüm, bir giydirmenin en uzun adımıydı): takılan parçalar arka üçgeni değiştirmez. */
function linkOf(o) { const k = [o.id, o.geo.travelR, o.shockOn, o.axleOn, ...o.axleR, ...o.P1, ...o.P2, ...o.P3, ...o.P4, ...o.P5, ...o.P6].join(); let c = LINKS.get(k); if (!c) LINKS.set(k, c = linkConst(o)); return c; }
function linkConst(o) {
  const { P1, P2, P3, P4, P5, P6 } = o, c = { L12: dist(P1, P2), a12: ang(P1, P2), L23: dist(P2, P3), a23: ang(P2, P3), r3: dist(P4, P3), a43: ang(P4, P3), S: dist(P5, P6), a65: ang(P6, P5), side: 1, arm: new Float64Array(STEPS + 1) };
  c.side = Math.sign((P4[1] - P2[1]) * (P3[0] - P2[0]) - (P4[0] - P2[0]) * (P3[1] - P2[1]));
  const body = o.axleOn === 'arm' ? [P1, c.a12] : [P2, c.a23], sh = o.shockOn === 'arm' ? P1 : o.shockOn === 'stay' ? P2 : P4; c.rA = dist(body[0], o.axleR); c.aA = ang(body[0], o.axleR); c.r5 = dist(sh, P5); c.a5 = ang(sh, P5);
  // Teker yolu -> kol açısı tablosu: dingil yükselişi her adımda tam oturur
  const r = makeLinkState(); solveArm(o, c, 0.01, r); const dir = r.axle[0] > o.axleR[0] ? 1 : -1; let d = 0;
  for (let i = 1; i <= STEPS; i++) {
    const y = o.axleR[0] + o.geo.travelR * i / STEPS; let lo = d, hi = d; do { hi += dir * 0.02; solveArm(o, c, hi, r); } while (r.ok && r.axle[0] < y && Math.abs(hi) < 3);
    for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; solveArm(o, c, m, r); if (r.ok && r.axle[0] < y) lo = m; else hi = m; } c.arm[i] = d = (lo + hi) / 2;
  }
  return c;
}
export const makeLinkState = () => ({ arm: 0, stay: 0, rock: 0, shock: 0, len: 0, ok: true, axle: [0, 0], P2: [0, 0], P3: [0, 0], P5: [0, 0] });
const at = (out, p, r, a) => { out[0] = p[0] + r * Math.sin(a); out[1] = p[1] + r * Math.cos(a); return out; };
/** Alt kol d kadar dönünce (+: +z'den +y'ye) bütün mafsallar. */
function solveArm(o, c, d, r) {
  at(r.P2, o.P1, c.L12, c.a12 + d); const dy = o.P4[0] - r.P2[0], dz = o.P4[1] - r.P2[1], D = Math.hypot(dy, dz), q = (c.L23 ** 2 - c.r3 ** 2 + D * D) / (2 * D), h2 = c.L23 ** 2 - q * q, h = Math.sqrt(Math.max(0, h2)) * c.side;
  r.ok = h2 > 0; r.P3[0] = r.P2[0] + (dy * q + dz * h) / D; r.P3[1] = r.P2[1] + (dz * q - dy * h) / D; const stay = wrap(ang(r.P2, r.P3) - c.a23), rock = wrap(ang(o.P4, r.P3) - c.a43);
  if (o.axleOn === 'arm') at(r.axle, o.P1, c.rA, c.aA + d); else at(r.axle, r.P2, c.rA, c.aA + stay);
  if (o.shockOn === 'arm') at(r.P5, o.P1, c.r5, c.a5 + d); else if (o.shockOn === 'stay') at(r.P5, r.P2, c.r5, c.a5 + stay); else at(r.P5, o.P4, c.r5, c.a5 + rock);
  r.arm = -d; r.stay = -stay; r.rock = -rock; r.shock = -wrap(ang(o.P6, r.P5) - c.a65); r.len = dist(r.P5, o.P6); return r;
}
/**
 * comp 0..1 için arka kinematik. Dönüş açıları x ekseni etrafında, boştaki konuma göredir (Rx: +y -> +z).
 * arm: alt kol, stay: üst parça, rock: salıncak, shock: amortisör; len: amortisör boyu.
 */
export function solveLink(o, comp, r) { const f = clamp(comp, 0, 1) * STEPS, i = Math.min(STEPS - 1, f | 0), T = o.link.arm; return solveArm(o, o.link, T[i] + (T[i + 1] - T[i]) * (f - i), r); }
