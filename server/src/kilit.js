import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

/** Yedeğin parolası: dosya sohbetten, buluttan geçebilir; içinde adlar ve parola özetleri vardır. Biçim: "JFY1", tuz (16), iv (12), damga (16), gerisi AES-256-GCM. */
const MARK = Buffer.from('JFY1'), key = (password, salt) => scryptSync(password.normalize('NFKC').trim(), salt, 32, { N: 65536, r: 8, p: 1, maxmem: 128 * 2 ** 20 });
export function lock(data, password) { const salt = randomBytes(16), iv = randomBytes(12), c = createCipheriv('aes-256-gcm', key(password, salt), iv), body = Buffer.concat([c.update(data), c.final()]); return Buffer.concat([MARK, salt, iv, c.getAuthTag(), body]); }
export const locked = file => file.subarray(0, 4).equals(MARK);
export function unlock(file, password) { try { const d = createDecipheriv('aes-256-gcm', key(password, file.subarray(4, 20)), file.subarray(20, 32)); d.setAuthTag(file.subarray(32, 48)); return Buffer.concat([d.update(file.subarray(48)), d.final()]); } catch { throw new Error('Yedek açılmadı: parola yanlış ya da dosya bozuk.'); } }
