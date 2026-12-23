import { readFileSync } from 'node:fs';
import { inflateRawSync } from 'node:zlib';

/** Zip'in içindekiler: ad → içeriği açan işlev. Klasör kayıtları "/" ile biter. (APK ve AAB birer zip'tir.) */
export function entries(file) {
  const b = readFileSync(file), end = b.lastIndexOf(Buffer.from('PK\x05\x06', 'latin1')), all = new Map(); let p = b.readUInt32LE(end + 16);
  for (let n = b.readUInt16LE(end + 10); n--;) {
    const nameLen = b.readUInt16LE(p + 28), packed = b.readUInt16LE(p + 10), size = b.readUInt32LE(p + 20), at = b.readUInt32LE(p + 42);
    all.set(b.toString('utf8', p + 46, p + 46 + nameLen), () => {
      const start = at + 30 + b.readUInt16LE(at + 26) + b.readUInt16LE(at + 28), raw = b.subarray(start, start + size);
      return packed ? inflateRawSync(raw) : raw;
    });
    p += 46 + nameLen + b.readUInt16LE(p + 30) + b.readUInt16LE(p + 32);
  }
  return all;
}

/** Zip içinden tek dosya okur. */
export function unzip(file, name) {
  const read = entries(file).get(name); if (!read) throw new Error(file + ' içinde yok: ' + name);
  return read();
}
