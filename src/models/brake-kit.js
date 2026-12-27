import { pack } from './packs.js';

/**
 * Frenler: katalogdaki parçanın (data/parts.js) model alanı -> paket, parça adları ve yüzeyler.
 * Pakette her fren <ad>.body ve .blade (sol kol; sağdaki aynasıdır), .yaziL ve .yaziR (iki kolun baskısı) ve .cal (kaliper) parçalarıdır; ölçüleri meta[ad]'dadır (tools/models/parts/fren_ortak.py meta).
 * use: gövdesi başka kalıptan gelen parçalar ({ body, blade, cal }: kalıbın adı; kolun ölçüleri body'den, kaliperinkiler cal'dan; kendi baskısı yoksa baskı da body'den).
 * kal: kaliper başka paketteyse [paket, parça].
 * look: malzeme -> [renk, pürüz, metal, vernik] ya da bisikletin ortak malzemesinin adı (rengi değişmeyecek parça için: palette yer 44'tür). lever kolun ağzı, brake gövdeler, brakeC renkli küçük parçalar, brakeL baskı. tint: parçanın kendi renginin (color) boyadıkları.
 */
const siyah = ['#18191b', 0.5, 0.1], kol = ['#3a3d43', 0.3, 0.85], neon = [null, 0.45, 0, 0.3], beyaz = ['#e9e9e6', 0.5, 0], ayna = ['#d6dadd', 0.13, 1], ipek = ['#c3c7ca', 0.27, 0.96], koyu = ['#17181b', 0.5, 0]; // ayna: elle parlatılmış alüminyum, ipek: aynı alüminyumun fırçalı yüzü
export const BRAKE = {
  m7: { pack: 'fren_magma', tint: ['brakeC'], look: { lever: kol, brake: siyah, brakeC: neon, brakeL: beyaz } },
  m7r: { pack: 'fren_magma', use: { body: 'm7', blade: 'm7', cal: 'm7' }, tint: ['brake'], look: { lever: kol, brake: [null, 0.5, 0, 0.25], brakeC: ['#1b1c1f', 0.4, 0.5], brakeL: ['#141517', 0.5, 0] } },
  m5: { pack: 'fren_magma', use: { body: 'm7', blade: 'm5', cal: 'm5' }, tint: [], look: { lever: ['#4a4d54', 0.36, 0.8], brake: siyah, brakeC: ['#3a3d42', 0.4, 0.8], brakeL: ['#c9cbcd', 0.5, 0] } },
  gustaf: { pack: 'fren_magma', tint: ['brakeC'], look: { lever: kol, brake: ['#1d1e21', 0.46, 0.35], brakeC: neon, brakeL: beyaz } },
  saynt: { pack: 'fren_shimada', tint: ['brakeC'], look: { lever: ['#3c3f45', 0.32, 0.85], brake: ['#1e1f23', 0.42, 0.6], brakeC: [null, 0.36, 0.55, 0.4], brakeL: beyaz } },
  guild: { pack: 'fren_stram', kal: ['brakes', 'cal_h4'], tint: [], look: { lever: ['#17181b', 0.2, 0.85, 0.6], brake: ['#17181b', 0.2, 0.8, 0.6], brakeC: ['#c3c7cc', 0.3, 0.95], brakeL: ['#f1f1ee', 0.5, 0] } },
  // Parlatılmış gümüş sürümler: gövde ve kol çıplak alüminyum, baskı koyu, küçük parçalar kontrast renkte; hortum örgülü çelik (parts.js hose)
  m7_g: { pack: 'fren_magma', use: { body: 'm7' }, tint: ['brakeC'], look: { lever: ayna, brake: ipek, brakeC: [null, 0.42, 0.4], brakeL: koyu } },
  saynt_g: { pack: 'fren_shimada', use: { body: 'saynt' }, tint: ['brakeC'], look: { lever: ayna, brake: ipek, brakeC: [null, 0.3, 0.8, 0.3], brakeL: koyu } },
  guild_g: { pack: 'fren_stram', use: { body: 'guild' }, kal: ['brakes', 'cal_h4'], tint: [], look: { lever: ayna, brake: ipek, brakeC: ['#2a2c30', 0.36, 0.8], brakeL: koyu } },
  // Faith V4: siyah, parlatılmış ve baştan sona eloksal renkli (v4_t) sürümler. Cora: gövde bir renk, hazne kapağı ve kaliperin dış yarısı öteki renk
  v4: { pack: 'fren_ek', tint: ['brakeC'], look: { lever: ['#24262a', 0.26, 0.85], brake: ['#1a1b1e', 0.36, 0.6], brakeC: [null, 0.24, 0.72], brakeL: beyaz } },
  v4_g: { pack: 'fren_ek', use: { body: 'v4' }, tint: ['brakeC'], look: { lever: ayna, brake: ipek, brakeC: [null, 0.24, 0.72], brakeL: koyu } },
  v4_t: { pack: 'fren_ek', use: { body: 'v4' }, tint: ['brake', 'lever'], look: { lever: [null, 0.21, 0.76], brake: [null, 0.25, 0.72], brakeC: ['#cfd3d6', 0.2, 0.96], brakeL: ['#f1f1ee', 0.5, 0] } },
  cora: { pack: 'fren_ek', tint: ['brakeC'], look: { lever: ['#1a1b1e', 0.3, 0.7], brake: ['#17181b', 0.32, 0.5, 0.3], brakeC: [null, 0.3, 0.35, 0.6], brakeL: ['#f1f1ee', 0.5, 0] } },
  cora_g: { pack: 'fren_ek', use: { body: 'cora' }, tint: ['brakeC'], look: { lever: ayna, brake: ipek, brakeC: [null, 0.28, 0.5, 0.5], brakeL: ['#f1f1ee', 0.5, 0] } },
};
/** Tablodaki ortak malzemeler: { paketteki ad: ortak ad } (builder.js part swap). */
export const shared = look => Object.fromEntries(Object.entries(look || {}).filter(([, v]) => typeof v === 'string'));
/** Eski kalıplar: kolu kokpit paketinde, kaliperi fren paketinde. */
const OLD = { mech: ['lever_mech', 'cal_mech', 0.017, 0.03], hyd2: ['lever_h2', 'cal_h2', 0.012, 0.0165], hyd4: ['lever_h4', 'cal_h4', 0.012, 0.0165] };

/** -> { L, K: kolun ve kaliperin paketi, body, blade, print: [sol, sağ] | null, cal: parça adları, meta, cable: telli mi, swap: ortak malzemeler, calSwap: kaliperinkiler (calC: gövdesi boyalı kaliper) }. */
export function brakeParts({ model, calC, levC }) {
  const B = BRAKE[model]; if (B) { const P = pack(B.pack), K = B.kal ? pack(B.kal[0]) : P, c = B.kal?.[1], { body: n = model, blade = n, cal = n } = B.use || {}, w = P.has(model + '.yaziL') ? model : n; return { L: P, K, body: n + '.body', blade: blade + '.blade', print: P.has(w + '.yaziL') ? [w + '.yaziL', w + '.yaziR'] : null, cal: c || cal + '.cal', meta: { ...P.meta[n], cal: c ? K.meta[c].hose : P.meta[cal]?.cal }, cable: !!B.cable, swap: shared(B.look) }; }
  const [lever, cal, l, k] = OLD[model] || OLD.mech, tint = calC && { brake: 'calC' }, L = pack('cockpit'), K = pack('brakes'); return { L, K, body: lever + '.body', blade: lever + '.blade', print: null, cal, meta: { ...L.meta[lever], cal: K.meta[cal]?.hose, back: [l, k] }, cable: lever === 'lever_mech', calSwap: tint, ...(levC && { swap: tint }) };
}
/** Frenin malzemeleri: { ad: { color, rough, metal, coat } }. */
export function brakeLook(item) {
  const { look, tint } = BRAKE[item.model] || {}, r = {}; for (const k in look) if (typeof look[k] !== 'string') { const [c, rough, metal, coat = 0] = look[k]; r[k] = { color: (tint.includes(k) && item.color) || c || item.color, rough, metal, coat }; } return r;
}
