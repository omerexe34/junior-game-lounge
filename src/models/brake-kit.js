import { pack } from './packs.js';

/**
 * Frenler: katalogdaki parçanın (data/parts.js) model alanı -> paket, parça adları ve yüzeyler.
 * Pakette her fren <ad>.body ve .blade (sol kol; sağdaki aynasıdır), .yaziL ve .yaziR (iki kolun baskısı) ve .cal (kaliper) parçalarıdır; ölçüleri meta[ad]'dadır (tools/models/parts/fren_ortak.py meta).
 * look: malzeme -> [renk, pürüz, metal, vernik] ya da bisikletin ortak malzemesinin adı (rengi değişmeyecek siyah eloksal, cıvata, lastik ortak olur: palette yer 44'tür). lever kolun ağzı, brake gövdeler, brakeB kelepçe ve kapak, brakeC renkli küçük parçalar, bolt vidalar, brakeL baskı. tint: parçanın kendi renginin (color) boyadıkları.
 */
export const BRAKE = {
  m7: { pack: 'fren_magma', tint: ['brakeC'], look: { lever: ['#1c1d20', 0.32, 0.9], brake: ['#18191b', 0.5, 0.1], brakeB: 'ano', brakeC: [null, 0.45, 0, 0.3], bolt: 'steel', brakeL: ['#e9e9e6', 0.5, 0] } },
};
/** Tablodaki ortak malzemeler: { paketteki ad: ortak ad } (builder.js part swap). */
export const shared = look => Object.fromEntries(Object.entries(look || {}).filter(([, v]) => typeof v === 'string'));
/** Eski kalıplar: kolu kokpit paketinde, kaliperi fren paketinde. */
const OLD = { mech: ['lever_mech', 'cal_mech', 0.017, 0.03], hyd2: ['lever_h2', 'cal_h2', 0.012, 0.0165], hyd4: ['lever_h4', 'cal_h4', 0.012, 0.0165] };

/** -> { L, K: kolun ve kaliperin paketi, body, blade, print: [sol, sağ] | null, cal: parça adları, meta, cable: telli mi, swap: ortak malzemeler }. */
export function brakeParts({ model }) {
  const B = BRAKE[model]; if (B) { const P = pack(B.pack), n = B.name || model; return { L: P, K: P, body: n + '.body', blade: n + '.blade', print: P.has(n + '.yaziL') ? [n + '.yaziL', n + '.yaziR'] : null, cal: n + '.cal', meta: P.meta[n] || {}, cable: !!B.cable, swap: shared(B.look) }; }
  const [lever, cal, l, k] = OLD[model] || OLD.mech, L = pack('cockpit'), K = pack('brakes'); return { L, K, body: lever + '.body', blade: lever + '.blade', print: null, cal, meta: { ...L.meta[lever], cal: K.meta[cal]?.hose, back: [l, k] }, cable: lever === 'lever_mech' };
}
/** Frenin malzemeleri: { ad: { color, rough, metal, coat } }. */
export function brakeLook(item) {
  const { look, tint } = BRAKE[item.model] || {}, r = {}; for (const k in look) if (typeof look[k] !== 'string') { const [c, rough, metal, coat = 0] = look[k]; r[k] = { color: (tint.includes(k) && item.color) || c || item.color, rough, metal, coat }; } return r;
}
