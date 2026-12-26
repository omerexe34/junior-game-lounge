import { createHash, generateKeyPairSync, sign } from 'node:crypto';

/** Sahte App Store: gerçeğindeki gibi üç sertifikalı zincir (P-384 kök ve ara makam, P-256 imza) ve onunla imzalanan alışverişler. Sertifikalar burada elle yazılır, openssl gerekmez. */
const tlv = (tag, ...parts) => { const b = Buffer.concat(parts.map(p => Buffer.from(p))), n = b.length; return Buffer.concat([Buffer.from(n < 128 ? [tag, n] : n < 256 ? [tag, 0x81, n] : [tag, 0x82, n >> 8, n & 255]), b]); }, seq = (...p) => tlv(0x30, ...p);
const oid = s => { const [a, b, ...r] = s.split('.').map(Number), out = [a * 40 + b]; for (const n of r) { const g = [n & 127]; for (let v = Math.floor(n / 128); v; v = Math.floor(v / 128)) g.unshift(128 | v & 127); out.push(...g); } return tlv(6, out); };
const day = t => tlv(0x17, Buffer.from(new Date(t).toISOString().replace(/\D/g, '').slice(2, 14) + 'Z')), name = s => seq(tlv(0x31, seq(oid('2.5.4.3'), tlv(12, Buffer.from(s))))), DAY = 864e5, ECDSA = seq(oid('1.2.840.10045.4.3.3')); let serial = 1;
export const LEAF = '1.2.840.113635.100.6.11.1', MIDDLE = '1.2.840.113635.100.6.2.1';
export function cert({ subject, by = null, curve = 'P-384', ca = true, mark = '', from = Date.now() - 30 * DAY, to = Date.now() + 30 * DAY }) {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: curve }), ext = (id, value, critical) => seq(oid(id), ...(critical ? [tlv(1, [255])] : []), tlv(4, value)), exts = [ext('2.5.29.19', seq(...(ca ? [tlv(1, [255])] : [])), true), ...(mark ? [ext(mark, tlv(5))] : [])];
  const tbs = seq(tlv(0xa0, tlv(2, [2])), tlv(2, [serial++]), ECDSA, name(by?.subject || subject), seq(day(from), day(to)), name(subject), publicKey.export({ type: 'spki', format: 'der' }), tlv(0xa3, seq(...exts)));
  return { subject, privateKey, der: seq(tbs, ECDSA, tlv(3, [0], sign('sha384', tbs, by?.privateKey || privateKey))) };
}
/** over: { root, middle, leaf } sertifikaların değiştirilen yerleri. */
export function store(over = {}) {
  const root = cert({ subject: 'Sahte Kök', ...over.root }), middle = cert({ subject: 'Sahte Ara', by: root, mark: MIDDLE, ...over.middle }), leaf = cert({ subject: 'Sahte Mağaza', by: middle, curve: 'P-256', ca: false, mark: LEAF, ...over.leaf }), b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'); let n = 2e15;
  const it = {
    chain: [leaf, middle, root], pin: createHash('sha256').update(root.der).digest('hex'), /** Apple her soruşta yeniden imzalar: aynı alışverişin yazısı değişir. */
    sign(deal, { chain = it.chain, alg = 'ES256', by = leaf } = {}) { const text = b64({ alg, x5c: chain.map(c => c.der.toString('base64')) }) + '.' + b64(deal); return text + '.' + sign('sha256', Buffer.from(text), { key: by.privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url'); },
    deal: (productId, more = {}) => ({ transactionId: String(n++), bundleId: 'com.juniorfreeride.game', productId, purchaseDate: Date.now(), quantity: 1, type: 'Consumable', inAppOwnershipType: 'PURCHASED', signedDate: Date.now(), environment: 'Production', ...more }),
  }; return it;
}
