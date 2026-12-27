import { ROOT, root, skeleton, solve } from './life-bones.js';
/**
 * Seyircinin duruşu. Tavır, ellerin ve ayakların gideceği yeri söyler; kolu ve bacağı iki kemikli çözüm (ters kinematik) büker.
 * Böylece alkışta avuçlar değişik boydaki herkeste kavuşur, telefon yüzün önünde durur, tabanlar yerde kalır. Tavırdan tavıra uçlar kayarak geçilir.
 * Ölçüler 1,75 m'lik kişiye göredir; el hedefi iki omzun ortasından, ayak ve kalça yerden ölçülür. +x sol, +z ön.
 */
const REACH = 0.62, UP = [0, 0, 1, 1, 3, 1, 5, 0, 7, 0, 9, 8, 10], ARM = [3, 5], FORE = [4, 6], THIGH = [7, 9], SHIN = [8, 10], FOOT = [11, 12];
/** Durum dizisi: 0 kalça kayması (3), kalça yönü | 4 göğüs (öne, burulma, yana) | 7 baş | 10 sol kol: el (3), dirseğin yönü (3), avucun yönü (3) | 19 sağ kol | 28 sol ayak: x, z, kalkış, burun aşağı, yön | 33 sağ ayak */
export const N = 38;
const S0 = new Float64Array(N), S1 = new Float64Array(N);

/** Kişinin ölçüleri. piv: 13 eksen (39 sayı), boy: metre. */
export function figure(piv, boy, size = 1) {
  const P = k => [piv[k * 3], piv[k * 3 + 1], piv[k * 3 + 2]], limb = (a, b, c) => ({ a, u: unit(sub(b, a)), v: unit(sub(c, b)), l1: len(sub(b, a)), l2: len(sub(c, b)) });
  const arm = i => { const S = P(ARM[i]), E = P(FORE[i]), sg = i ? -1 : 1, kol = Math.atan2((E[0] - S[0]) * sg, S[1] - E[1]) * 0.55; return limb(S, E, [E[0] + sg * Math.sin(kol) * 0.145 * boy, E[1] - (Math.cos(kol) * 0.145 + 0.05) * boy, E[2] + 0.0145 * boy]); };
  const leg = i => ({ ...limb(P(THIGH[i]), P(SHIN[i]), P(FOOT[i])), ankle: P(FOOT[i]) }), A = [arm(0), arm(1)];
  return { bones: skeleton(UP.map((u, k) => (k ? [u, ...P(k)] : [0, 0, 0, 0]))), arms: A, legs: [leg(0), leg(1)], mid: [0, (A[0].a[1] + A[1].a[1]) / 2, (A[0].a[2] + A[1].a[2]) / 2], reach: (A[0].l1 + A[0].l2) / REACH, k: boy / 1.75, neck: P(2), size };
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = a => Math.hypot(a[0], a[1], a[2]), unit = a => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; };

// ---- tavırlar. f(s, t, q): s durum dizisi, t saniye (kişinin kendi evresiyle), q coşku 0..1 (yalnız genliğe girer: hız t'dedir, yoksa coşku değişirken evre sıçrar)
function arm(s, i, x, y, z, px, py, pz, ax, ay, az) { const o = 10 + i * 9, m = i ? -1 : 1; s[o] = x * m; s[o + 1] = y; s[o + 2] = z; s[o + 3] = px * m; s[o + 4] = py; s[o + 5] = pz; s[o + 6] = ax * m; s[o + 7] = ay; s[o + 8] = az; }
function foot(s, i, x, z, lift = 0, tip = 0, yaw = 0.16) { const o = 28 + i * 5, m = i ? -1 : 1; s[o] = x * m; s[o + 1] = z; s[o + 2] = lift; s[o + 3] = tip; s[o + 4] = yaw * m; }
/** Ayakta duruşun ortağı: ağırlık bir ayağa biner, sırası ağır ağır değişir. */
function stand(s, t, w = 1) {
  const b = Math.sin(t * 0.43) + 0.4 * Math.sin(t * 0.91 + 1), k = Math.max(-1, Math.min(1, b * 1.6)) * w; s[0] = 0.045 * k; s[1] = -0.004; s[2] = 0; s[3] = 0.05 * k; s[4] = 0.03 + 0.012 * Math.sin(t * 1.7); s[5] = -0.03 * k; s[6] = 0.055 * k; s[7] = 0; s[8] = 0; s[9] = -0.03 * k; foot(s, 0, 0.115, k > 0 ? -0.01 : 0.05); foot(s, 1, 0.115, k < 0 ? -0.01 : 0.05);
}
function hop(s, t, h, f) { const p = Math.max(0, Math.sin(t * f)), d = Math.max(0, -Math.sin(t * f)); s[1] = h * p - 0.045 * d; s[28 + 2] = s[33 + 2] = Math.max(0, h * p - 0.01); s[28 + 3] = s[33 + 3] = 0.75 * Math.min(1, p * 1.6); return p; }
export const ACTS = {
  rahat(s, t) { stand(s, t); arm(s, 0, 0.235, -0.585, 0.06, 0.5, 0, -1, -1, 0, 0.1); arm(s, 1, 0.23, -0.58, 0.075, 0.5, 0, -1, -1, 0, 0.1); },
  bel(s, t) { stand(s, t); arm(s, 0, 0.20, -0.36, 0.055, 1, 0.1, -0.35, -0.5, -0.8, 0.3); arm(s, 1, 0.20, -0.36, 0.055, 1, 0.1, -0.35, -0.5, -0.8, 0.3); },
  siper(s, t) { stand(s, t); arm(s, 0, 0.20, -0.36, 0.055, 1, 0.1, -0.35, -0.5, -0.8, 0.3); arm(s, 1, 0.085, 0.215, 0.20, 0.9, -0.5, 0.2, 0.05, -0.8, -0.3); s[7] = -0.02; },
  alkis(s, t, q) { stand(s, t, 0.6); const c = 0.5 + 0.5 * Math.sin(t * 15), d = 0.030 + c * c * (0.065 + 0.05 * q), y = -0.17 + 0.17 * q + 0.012 * c; arm(s, 0, d, y, 0.31, 0.6, -1, -0.1, -1, 0.15, 0.1); arm(s, 1, d, y + 0.012, 0.32, 0.6, -1, -0.1, -1, 0.15, 0.1); s[4] += 0.05 * q; s[7] -= 0.05 * q; if (q > 0.5) s[1] += 0.012 * Math.sin(t * 6); },
  kollar(s, t, q) { stand(s, t, 0.5); const p = hop(s, t, 0.03 + 0.10 * q, 7.2), w = Math.sin(t * 7.2 + 0.6) * 0.05; arm(s, 0, 0.31 + w, 0.40 + 0.06 * p, 0.12, 0.9, -0.35, -0.35, -0.25, 0.1, 1); arm(s, 1, 0.28 - w * 0.6, 0.43 + 0.05 * p, 0.09, 0.9, -0.35, -0.35, -0.25, 0.1, 1); s[4] = -0.07; s[7] = -0.08; },
  zipla(s, t, q) { ACTS.kollar(s, t, 0.5 + 0.5 * q); const w = Math.sin(t * 9) * 0.06; arm(s, 0, 0.22, 0.30 + w, 0.22, 0.9, -0.6, -0.1, -0.7, 0, 0.7); arm(s, 1, 0.20, 0.32 - w, 0.22, 0.9, -0.6, -0.1, -0.7, 0, 0.7); },
  film(s, t) { stand(s, t, 0.5); const w = Math.sin(t * 0.8) * 0.006; arm(s, 1, 0.045, 0.085 + w, 0.37, 0.8, -1, 0, 0.15, 0.1, -1); arm(s, 0, 0.05, 0.03 + w, 0.36, 0.8, -1, 0, -0.75, 0.2, -0.6); s[7] = 0.03; },
  can(s, t, q) { stand(s, t); const w = Math.sin(t * 15) * (0.03 + 0.05 * q); arm(s, 0, 0.20, -0.36, 0.055, 1, 0.1, -0.35, -0.5, -0.8, 0.3); arm(s, 1, 0.23 + w, 0.10 + 0.18 * q + Math.abs(w) * 0.4, 0.33, 0.9, -0.8, -0.2, -1, 0.05, 0.1); s[6] -= 0.05; },
  flama(s, t, q) { stand(s, t); const w = Math.sin(t * 5); arm(s, 0, 0.23, -0.57, 0.07, 0.5, 0, -1, -1, 0, 0.1); arm(s, 1, 0.31 + 0.07 * w, 0.24 + 0.10 * q - 0.03 * w * w, 0.26, 0.9, -0.7, -0.3, -1, 0.05, 0.15 + 0.3 * w); s[5] += 0.06 * w; s[6] -= 0.04; },
  yasla(s, t) { stand(s, t, 0.4); s[2] = -0.20; s[1] = -0.035; s[4] = 0.50; s[7] = -0.42; foot(s, 0, 0.12, -0.03); foot(s, 1, 0.10, -0.25, 0, 0.35); arm(s, 0, 0.10, -0.42, 0.29, 1, 0.05, -0.5, -0.3, -1, 0); arm(s, 1, 0.13, -0.41, 0.27, 1, 0.05, -0.5, -0.3, -1, 0); },
  tasi(s, t, q) { stand(s, t, 0.4); s[1] += 0.008 * q * Math.sin(t * 6); s[4] = 0.10; s[7] = 0.06; arm(s, 0, 0.115, -0.13, 0.17, 1, -0.7, 0.1, -0.6, 0, -0.8); arm(s, 1, 0.115, -0.13, 0.17, 1, -0.7, 0.1, -0.6, 0, -0.8); },
  /** Omuzdaki çocuk: bacaklar babanın göğsüne iner, kollar havadadır. */
  omuz(s, t, q) { s.fill(0); const w = Math.sin(t * 6.5) * 0.07; arm(s, 0, 0.25 + w * 0.5, 0.36 + w * q, 0.12, 0.9, -0.4, -0.3, -0.6, 0, 0.7); arm(s, 1, 0.25, 0.36 - w * q, 0.12, 0.9, -0.4, -0.3, -0.6, 0, 0.7); s[4] = 0.05; s[7] = 0.05; },
  otur(s, t, q) { seat(s, t); const c = 0.5 + 0.5 * Math.sin(t * 14), d = 0.030 + c * c * 0.075; arm(s, 0, d, -0.14 + 0.1 * q, 0.31, 0.6, -1, -0.1, -1, 0.15, 0.1); arm(s, 1, d, -0.13 + 0.1 * q, 0.32, 0.6, -1, -0.1, -1, 0.15, 0.1); },
  otur2(s, t, q) { seat(s, t); s[4] = -0.03; const w = Math.sin(t * 6) * 0.04; arm(s, 0, 0.30 + w, 0.40, 0.12, 0.9, -0.35, -0.35, -0.25, 0.1, 1); arm(s, 1, 0.28 - w, 0.43 + 0.03 * q, 0.10, 0.9, -0.35, -0.35, -0.25, 0.1, 1); },
  otur3(s, t) { seat(s, t); s[4] = 0.42; s[7] = -0.34; arm(s, 0, 0.045, -0.35, 0.40, 1, -0.2, -0.2, -0.8, 0, -0.5); arm(s, 1, 0.045, -0.36, 0.41, 1, -0.2, -0.2, -0.8, 0, -0.5); },
  // ---- parkta oturanlar ve sokak çalgıcıları (crowd-looks.js PARK). Oturağın üstü yerden 0,42 m; eşya kitte ayrı durur (kit-people.js), eller onun yerindedir
  oku(s, t) { seat(s, t); cross(s); s[4] = 0.04; s[7] = 0.34; s[8] = 0.05 * Math.sin(t * 0.5); arm(s, 0, 0.115, -0.32, 0.30, 0.9, -0.5, -0.4, -0.5, 0.5, -0.5); arm(s, 1, 0.115, -0.32, 0.30, 0.9, -0.5, -0.4, -0.5, 0.5, -0.5); },
  telefonla(s, t) { seat(s, t); s[4] = 0.16; s[6] = -0.05; s[7] = 0.30; s[8] = -0.10; arm(s, 1, 0.045, -0.235, 0.31, 0.7, -1, -0.1, 0.1, 0.55, -0.8); arm(s, 0, 0.115, -0.365, 0.25, 0.9, 0.1, -0.7, 0, -1, 0.1); foot(s, 0, 0.12, 0.34, 0, 0, 0.2); foot(s, 1, 0.14, 0.16, 0.01, 0.12, 0.1); },
  /** Yanındakine (solunda, +x) dönmüş konuşur; sağ eli anlatır. */
  sohbet(s, t) { seat(s, t); const a = Math.sin(t * 2.1) * (0.6 + 0.4 * Math.sin(t * 0.47)), b = Math.sin(t * 3.3 + 1); s[3] = 0.10; s[5] = 0.26; s[4] = 0.06; s[8] = 0.42 + 0.04 * Math.sin(t * 0.8); s[9] = 0.04 * Math.sin(t * 1.1); arm(s, 1, 0.10 + 0.05 * a, -0.18 + 0.04 * b, 0.33 + 0.02 * a, 0.9, -0.8, -0.1, -0.5, 0.75, 0.2); arm(s, 0, 0.13, -0.365, 0.25, 0.9, 0.1, -0.7, 0, -1, 0.1); foot(s, 0, 0.17, 0.30, 0, 0, 0.35); foot(s, 1, 0.10, 0.24, 0, 0, 0.02); },
  sohbetS(s, t) { ACTS.sohbet(s, t + 1.6); flip(s); },
  /** Sarılan, kolu solundakinin omzunda. */
  saril(s, t) { seat(s, t); cross(s); s[4] = -0.02; s[6] = -0.05; s[8] = 0.34; s[9] = -0.10; arm(s, 0, 0.555, -0.035, -0.02, 0.4, -0.5, -1, 0.2, -1, 0.3); arm(s, 1, 0.12, -0.375, 0.21, 0.9, 0.1, -0.6, 0, -1, 0.1); },
  /** Başı sağındakinin omzunda. */
  yaslan(s, t) { seat(s, t); s[4] = 0.0; s[6] = 0.13; s[8] = -0.10; s[9] = 0.22; s[7] = 0.04; arm(s, 1, 0.02, -0.39, 0.23, 0.9, 0, -0.5, -0.3, -1, 0); arm(s, 0, 0.03, -0.375, 0.24, 0.9, 0, -0.5, -0.3, -1, 0); foot(s, 0, 0.045, 0.27, 0, 0, -0.12); foot(s, 1, 0.10, 0.30, 0, 0, 0.22); },
  /** Arkasına yaslanmış, bir kolu sırtlıkta, bacakları uzatmış. */
  arkalan(s, t) { seat(s, t); s[4] = -0.13; s[7] = 0.06; s[8] = 0.12 * Math.sin(t * 0.3); arm(s, 0, 0.47, -0.10, -0.12, 0.3, -0.7, -0.8, 0.1, -1, 0.2); arm(s, 1, 0.13, -0.38, 0.15, 0.9, 0.1, -0.7, 0, -1, 0.1); foot(s, 0, 0.10, 0.52, 0.02, -0.25, 0.25); foot(s, 1, 0.06, 0.56, 0.07, -0.25, 0.2); },
  trompet(s, t) { still(s, t); const w = Math.sin(t * 2.6) * 0.004; s[4] = -0.05; s[7] = 0.05; arm(s, 0, 0.018, 0.115 + w, 0.335, 1, -0.75, 0, -1, 0.1, 0); arm(s, 1, 0.010, 0.155 + w, 0.365, 1, -0.75, 0, -0.6, -0.5, -0.3); },
  saks(s, t) { still(s, t); s[4] = 0.03; s[7] = 0.10; arm(s, 0, 0.012, -0.045, 0.265, 0.9, -0.7, -0.1, -0.6, 0, -0.7); arm(s, 1, 0.075, -0.27, 0.245, 0.9, -0.3, -0.6, -0.6, 0.1, -0.7); },
  gitar(s, t) { still(s, t); const w = Math.sin(t * 9) * 0.045; s[7] = 0.16; s[8] = 0.28; arm(s, 0, 0.44 + 0.03 * Math.sin(t * 0.9), -0.180, 0.240, 0.6, -1, -0.2, -0.3, 0.6, -0.8); arm(s, 1, 0.07, -0.285 + w, 0.285, 1, 0.1, -0.5, 0.1, -0.1, -1); },
  /** Çocuk arabasının kolunda. */
  puset(s, t) { still(s, t); s[4] = 0.07; s[7] = 0.12; arm(s, 0, 0.17, -0.375, 0.36, 0.8, -0.4, -0.8, -0.1, -1, 0.3); arm(s, 1, 0.17, -0.375, 0.36, 0.8, -0.4, -0.8, -0.1, -1, 0.3); },
  /** Tek dizinin üstünde fotoğrafçı: mercek başa bağlıdır, sol el alttan tutar. */
  diz(s, t) { s.fill(0); s[1] = -0.43; s[2] = -0.05; s[4] = 0.10; s[5] = 0.12; s[7] = 0.0; foot(s, 0, 0.13, 0.27, 0, 0, 0.1); foot(s, 1, 0.10, -0.42, 0.055, 1.15, 0.05); arm(s, 0, 0.0, 0.155, 0.40, 0.5, -1, 0, -0.2, 1, 0); arm(s, 1, 0.095, 0.215, 0.20, 0.9, -0.8, 0, -1, 0.1, 0.1); },
  // ---- yürüyenlerin el duruşları (life-people.js hands ile yalnız kollarını okur)
  /** Kollar göğüste kavuşuk. */
  kavus(s, t) { stand(s, t); arm(s, 0, -0.105, -0.235, 0.215, 0.8, -0.8, 0.1, -0.2, 0.1, -1); arm(s, 1, -0.115, -0.275, 0.185, 0.8, -0.8, 0.1, -0.2, 0.1, -1); },
  /** Eller cepte. */
  cep(s, t) { stand(s, t); arm(s, 0, 0.175, -0.505, 0.075, 0.9, 0, -0.6, -1, 0, 0.05); arm(s, 1, 0.170, -0.500, 0.080, 0.9, 0, -0.6, -1, 0, 0.05); },
  /** Eller arkada kenetli. */
  arka(s, t) { stand(s, t); arm(s, 0, 0.035, -0.475, -0.150, 0.9, 0, -0.45, -0.4, 0, -1); arm(s, 1, 0.020, -0.455, -0.175, 0.9, 0, -0.45, -0.4, 0, -1); },
  /** Ürkünce: bir el göğse gider, öteki öne açılır. */
  gogus(s, t) { stand(s, t); const w = Math.sin(t * 7) * 0.008; arm(s, 1, 0.005, -0.115 + w, 0.175, 0.8, -0.9, -0.1, -0.35, 0.1, -1); arm(s, 0, 0.175, -0.215, 0.335, 0.9, -0.7, -0.3, -0.2, -0.35, 1); },
  /** Eli dolu olanın sevinci: boş eli yumruk gibi iki kez kalkar. */
  yumruk(s, t) { stand(s, t); const p = Math.abs(Math.sin(t * 6.2)) * 0.10; for (const i of [0, 1]) arm(s, i, 0.235, 0.10 + p, 0.20, 0.8, -1, -0.2, -0.9, 0.05, 0.35); },
  /** El sallar: önkol dik, avuç karşıdakine bakar. */
  salla(s, t) { stand(s, t); const w = Math.sin(t * 8.5) * 0.055; for (const i of [0, 1]) arm(s, i, 0.245 + w, 0.175 - w * w * 6, 0.215, 0.9, -0.9, -0.15, 0, 0.05, 1); },
  /** Eliyle "yavaş" der: açık avuç aşağı iner kalkar. */
  isaret(s, t) { stand(s, t); const w = Math.sin(t * 9) * 0.045; for (const i of [0, 1]) arm(s, i, 0.13, -0.075 + w, 0.475, 0.7, -0.9, -0.1, -0.1, -0.75, 0.55); },
  /** Kaza: gövde irkilir, eller başa gider. */
  irkil(s, t) { stand(s, t, 0.3); s[1] = -0.05; s[2] = -0.04; s[4] = 0.20; s[7] = -0.06; const w = Math.sin(t * 3) * 0.01; arm(s, 0, 0.10, 0.29 + w, 0.06, 1, -0.1, 0.3, -0.95, -0.2, -0.2); arm(s, 1, 0.10, 0.29 + w, 0.06, 1, -0.1, 0.3, -0.95, -0.2, -0.2); },
};
function seat(s, t) { s.fill(0); s[1] = -0.44; s[2] = -0.16; s[4] = 0.10 + 0.012 * Math.sin(t * 1.7); s[7] = -0.02; foot(s, 0, 0.13, 0.24, 0, 0, 0.12); foot(s, 1, 0.12, 0.27, 0, 0, 0.12); }

/** Eşyanın başında duruş: ağırlık hep aynı ayakta, eller eşyadan ayrılmaz. */
function still(s, t) { stand(s, 1.2, 1); s[4] = 0.03 + 0.010 * Math.sin(t * 1.7); }
/** Sağ bacak solun üstüne atılır. */
function cross(s) { foot(s, 0, 0.09, 0.26, 0, 0, 0.05); foot(s, 1, -0.13, 0.44, 0.235, 0.35, -0.15); }
/** Sağını soluna çevirir. */
function flip(s) { for (const k of [0, 3, 5, 6, 8, 9]) s[k] = -s[k]; for (let k = 0; k < 9; k++) { const a = s[10 + k], b = s[19 + k], m = k % 3 ? 1 : -1; s[10 + k] = b * m; s[19 + k] = a * m; } for (let k = 0; k < 5; k++) { const a = s[28 + k], b = s[33 + k], m = k % 4 ? 1 : -1; s[28 + k] = b * m; s[33 + k] = a * m; } }

// ---- çözüm: 3x3 dönüşler satır satır dokuz sayı
const U = new Float64Array(9), V = new Float64Array(9), W = new Float64Array(9), ANG = new Float64Array(39), u1 = [0, 0, 0], u2 = [0, 0, 0], n = [0, 0, 0], T = [0, 0, 0];
/** R = [d, h, d x h]·[d0, h0, d0 x h0]ᵀ: dinlenmedeki doğrultu ve menteşe istenene gider. Menteşe, doğrultuya dik kılınır. */
const F0 = new Float64Array(9), F1 = new Float64Array(9);
function frame(F, dx, dy, dz, hx, hy, hz) { const q = hx * dx + hy * dy + hz * dz; hx -= q * dx; hy -= q * dy; hz -= q * dz; const l = 1 / (Math.hypot(hx, hy, hz) || 1); hx *= l; hy *= l; hz *= l; F[0] = dx; F[1] = dy; F[2] = dz; F[3] = hx; F[4] = hy; F[5] = hz; F[6] = dy * hz - dz * hy; F[7] = dz * hx - dx * hz; F[8] = dx * hy - dy * hx; }
function turnTo(R, d0, d1, h1, hx) { frame(F0, d0[0], d0[1], d0[2], hx, 0, 0); frame(F1, d1[0], d1[1], d1[2], h1[0], h1[1], h1[2]); for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) R[r * 3 + c] = F1[r] * F0[c] + F1[3 + r] * F0[3 + c] + F1[6 + r] * F0[6 + c]; }
/** out = Aᵀ·B */
function back(out, A, B) { for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) out[r * 3 + c] = A[r] * B[c] + A[3 + r] * B[3 + c] + A[6 + r] * B[6 + c]; }
/** Dönüşü kemiğin açılarına çevirir (R = Ry·Rx·Rz). */
function angles(k, R) { const j = k * 3; ANG[j] = Math.asin(Math.max(-1, Math.min(1, -R[5]))); ANG[j + 1] = Math.atan2(R[2], R[8]); ANG[j + 2] = Math.atan2(R[3], R[4]); }
/** Uzuv: T noktasına uzanır, eklem p yönüne bükülür. bend: menteşenin dinlenmedeki yönü (kolda -x, bacakta +x). U, V: üst ve alt kemiğin dönüşü. */
function limb(L, px, py, pz, bend) {
  let x = T[0] - L.a[0], y = T[1] - L.a[1], z = T[2] - L.a[2], d = Math.hypot(x, y, z) || 1e-6; const lo = Math.abs(L.l1 - L.l2) * 1.02 + 1e-4, hi = (L.l1 + L.l2) * 0.998, e = Math.min(hi, Math.max(lo, d)); x /= d; y /= d; z /= d; d = e;
  const q = px * x + py * y + pz * z; px -= q * x; py -= q * y; pz -= q * z; const l = 1 / (Math.hypot(px, py, pz) || 1); px *= l; py *= l; pz *= l; const m = (L.l1 * L.l1 - L.l2 * L.l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, L.l1 * L.l1 - m * m));
  u1[0] = (x * m + px * h) / L.l1; u1[1] = (y * m + py * h) / L.l1; u1[2] = (z * m + pz * h) / L.l1; u2[0] = (x * d - u1[0] * L.l1) / L.l2; u2[1] = (y * d - u1[1] * L.l1) / L.l2; u2[2] = (z * d - u1[2] * L.l1) / L.l2;
  n[0] = py * z - pz * y; n[1] = pz * x - px * z; n[2] = px * y - py * x; turnTo(U, L.u, u1, n, bend); turnTo(V, L.v, u2, n, bend);
}
/** Ön kolu kendi ekseninde döndürür: avuç (dinlenmede gövdeye bakar) istenen yöne en yakın yere gelir. */
function twist(sg, ax, ay, az) {
  const hx = -sg * V[0], hy = -sg * V[3], hz = -sg * V[6], [x, y, z] = u2; let c = ax * x + ay * y + az * z; ax -= c * x; ay -= c * y; az -= c * z; let s = (y * hz - z * hy) * ax + (z * hx - x * hz) * ay + (x * hy - y * hx) * az; c = hx * ax + hy * ay + hz * az; let a = Math.atan2(s, c); a = Math.max(-1.9, Math.min(1.9, a)); s = Math.sin(a); c = Math.cos(a);
  for (let k = 0; k < 3; k++) { const p = V[k], q = V[3 + k], r = V[6 + k], w = (x * p + y * q + z * r) * (1 - c); V[k] = p * c + (y * r - z * q) * s + x * w; V[3 + k] = q * c + (z * p - x * r) * s + y * w; V[6 + k] = r * c + (x * q - y * p) * s + z * w; }
}
const smooth = x => x * x * (3 - 2 * x), LIFT = [0, 0];
/**
 * P: { x, y, z, yaw, t, q (coşku), a, b (tavır adları), mix (0: a, 1: b), look, nod (başın bakışı) }. D: figure(). Kemikler out'a base'ten başlayarak yazılır.
 * seat: omuzda taşıyanın { data, base, D }'si; verilirse kişi onun boynuna oturur.
 */
export function poseFan(out, base, D, P, seat = null) {
  const s = S0; if (!P.mix || P.a === P.b) ACTS[P.mix ? P.b : P.a](s, P.t, P.q); else { const w = smooth(P.mix); if (w < 1) { ACTS[P.a](s, P.t, P.q); ACTS[P.b](S1, P.t, P.q); for (let k = 0; k < N; k++) s[k] += (S1[k] - s[k]) * w; } else ACTS[P.b](s, P.t, P.q); }
  const K = D.k, sn = Math.sin(P.yaw), cs = Math.cos(P.yaw), z = D.size; ROOT[4] = ROOT[5] = 0; ROOT[6] = ROOT[7] = ROOT[8] = z;
  if (seat) { // kalça babanın ensesine oturur: göğüs kemiğinin çerçevesinde boyun kökü
    const o = (seat.base + 1) * 16, m = seat.data, c = seat.D.neck, hip = D.legs[0].a[1] * z, x = 0, y = c[1] + 0.035 * seat.D.k, w = c[2] - 0.055 * seat.D.k; ROOT[0] = m[o] * x + m[o + 4] * y + m[o + 8] * w + m[o + 12]; ROOT[1] = m[o + 1] * x + m[o + 5] * y + m[o + 9] * w + m[o + 13] - hip; ROOT[2] = m[o + 2] * x + m[o + 6] * y + m[o + 10] * w + m[o + 14]; ROOT[3] = P.yaw;
  } else { ROOT[0] = P.x + (s[0] * cs + s[2] * sn) * K * z; ROOT[1] = P.y + s[1] * K * z; ROOT[2] = P.z + (s[2] * cs - s[0] * sn) * K * z; ROOT[3] = P.yaw + s[3]; }
  root(out, base * 16); ANG[3] = s[4]; ANG[4] = s[5]; ANG[5] = s[6]; const look = P.look || 0; ANG[4] += look * 0.25; ANG[6] = s[7] + (P.nod || 0) - s[4] * 0.35; ANG[7] = s[8] + look * 0.75 - s[5]; ANG[8] = s[9] - s[6] * 0.5;
  for (let i = 0; i < 2; i++) {
    const o = 10 + i * 9, L = D.arms[i], r = D.reach; T[0] = s[o] * r; T[1] = D.mid[1] + s[o + 1] * r; T[2] = D.mid[2] + s[o + 2] * r; limb(L, s[o + 3], s[o + 4], s[o + 5], -1); LIFT[i] = 0.045 * smooth(Math.max(0, Math.min(1, (u1[1] + 0.25) / 1.1))); twist(i ? -1 : 1, s[o + 6], s[o + 7], s[o + 8]); angles(ARM[i], U); back(W, U, V); angles(FORE[i], W);
    const G = D.legs[i], f = 28 + i * 5; if (seat) { ANG[THIGH[i] * 3] = -1.32; ANG[THIGH[i] * 3 + 1] = i ? -0.32 : 0.32; ANG[THIGH[i] * 3 + 2] = 0; ANG[SHIN[i] * 3] = 1.42 + Math.sin(P.t * 5 + i * 2) * 0.06; ANG[SHIN[i] * 3 + 1] = ANG[SHIN[i] * 3 + 2] = 0; ANG[FOOT[i] * 3] = 0.25; ANG[FOOT[i] * 3 + 1] = ANG[FOOT[i] * 3 + 2] = 0; continue; }
    const c = Math.cos(s[3]), e = Math.sin(s[3]), tip = s[f + 3], fx = s[f] * K - s[0] * K, fz = s[f + 1] * K - s[2] * K - Math.sin(tip) * 0.02 * K, st = Math.sin(tip), ct = Math.cos(tip); // bilek: burun aşağı dönünce parmak kökü yerde kalır
    const up = Math.max(0, 0.13 * K * st + G.ankle[1] * (ct - 1)); T[0] = fx * c - fz * e; T[1] = G.ankle[1] + (s[f + 2] - s[1]) * K + up; T[2] = fx * e + fz * c + 0.13 * K * (1 - ct) + G.ankle[2]; const w = s[f + 4]; limb(G, Math.sin(w) * 0.6, 0, 1, 1); angles(THIGH[i], U); back(W, U, V); angles(SHIN[i], W);
    const y = w - s[3], a = Math.cos(y), b = Math.sin(y); U[0] = a; U[1] = b * st; U[2] = b * ct; U[3] = 0; U[4] = ct; U[5] = -st; U[6] = -b; U[7] = a * st; U[8] = a * ct; back(W, V, U); angles(FOOT[i], W);
  }
  solve(out, base, D.bones, ANG);
  for (let i = 0; i < 2; i++) { // kol omuzdan yukarı kalkınca köprücük de kalkar, omuz başı boyna yanaşır: yoksa deltoit çöker, kol gövdeye sonradan takılmış gibi durur
    const h = LIFT[i] * K; if (h <= 0) continue; const c = (base + 1) * 16, x = (i ? 0.45 : -0.45) * h, y = h; for (let k = 0; k < 3; k++) { const v = out[c + k] * x + out[c + 4 + k] * y; out[(base + ARM[i]) * 16 + 12 + k] += v; out[(base + FORE[i]) * 16 + 12 + k] += v; }
  }
}
/** Yürüyen kişinin bacağı (life-people.js): bileği (x, y, z)'ye götürür. tip: burnun aşağı dönüşü, yaw: ayağın yönü, turn: kalçanınki. k: eski açının payı (sıçrama). Kalça çerçevesinde, modelin ölçüsüyle. */
export function plant(ang, D, i, x, y, z, tip, yaw, turn, k = 0) {
  const G = D.legs[i], c = Math.cos(turn), e = Math.sin(turn), st = Math.sin(tip), ct = Math.cos(tip); T[0] = x * c - z * e; T[1] = y; T[2] = x * e + z * c; limb(G, Math.sin(yaw) * 0.6, 0, 1, 1); angles(THIGH[i], U); back(W, U, V); angles(SHIN[i], W);
  const w = yaw - turn, a = Math.cos(w), b = Math.sin(w); U[0] = a; U[1] = b * st; U[2] = b * ct; U[3] = 0; U[4] = ct; U[5] = -st; U[6] = -b; U[7] = a * st; U[8] = a * ct; back(W, V, U); angles(FOOT[i], W);
  for (let n = 0; n < 9; n++) { const j = (n < 3 ? THIGH : n < 6 ? SHIN : FOOT)[i] * 3 + n % 3; ang[j] = ang[j] * k + ANG[j] * (1 - k); }
}
/** Yürüyen kişinin kollarını bir tavra (ACTS) götürür: k payı kadar karışır. L, R: sol, sağ kol bu tavırda mı. */
const S2 = new Float64Array(N);
export function hands(ang, D, act, t, q, k, L, R) {
  ACTS[act](S2, t, q); for (let i = 0; i < 2; i++) {
    if (!(i ? R : L)) continue; const o = 10 + i * 9, r = D.reach; T[0] = S2[o] * r; T[1] = D.mid[1] + S2[o + 1] * r; T[2] = D.mid[2] + S2[o + 2] * r; limb(D.arms[i], S2[o + 3], S2[o + 4], S2[o + 5], -1); twist(i ? -1 : 1, S2[o + 6], S2[o + 7], S2[o + 8]); angles(ARM[i], U); back(W, U, V); angles(FORE[i], W);
    for (let n = 0; n < 6; n++) { const j = (n < 3 ? ARM : FORE)[i] * 3 + n % 3; let d = ANG[j] - ang[j]; d -= Math.round(d / 6.283185) * 6.283185; ang[j] += d * k; }
  }
}
