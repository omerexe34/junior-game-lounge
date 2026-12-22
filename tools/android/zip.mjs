import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

/** Zip içinden tek dosya okur (APK bir zip'tir). */
export function unzip(file, name) {
  const b = readFileSync(file), end = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')); let p = b.readUInt32LE(end + 16);
  for (let n = b.readUInt16LE(end + 10); n--;) {
    const nameLen = b.readUInt16LE(p + 28), entry = b.toString('utf8', p + 46, p + 46 + nameLen);
    if (entry === name) {
      const at = b.readUInt32LE(p + 42), start = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), raw = b.subarray(start, start + b.readUInt32LE(p + 20));
      return b.readUInt16LE(p + 10) ? inflateRawSync(raw) : raw;
    }
    p += 46 + nameLen + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  throw new Error(file + ' içinde yok: ' + name);
}
