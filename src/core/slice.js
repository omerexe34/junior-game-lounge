/**
 * Uzun işi karelere yayma. İş bir üreteçtir (function*): ara verebileceği her yerde yield eder. Aynı kod iki türlü çalışır:
 * finish() hepsini bir kerede bitirir (yükleme, araçlar, testler), advance() her karede birkaç milisaniye ilerletir (dükkân, oyun içi giyinme).
 * yield WAIT: ekran kartı ya da başka bir iş bekleniyor, bu karede yapacak şey yok.
 */
export const WAIT = 'bekle';
/** Üreteci sonuna dek sürer, dönüş değerini verir. */
export function finish(it) { let r; do r = it.next(); while (!r.done); return r.value; }
/** En çok ms kadar ilerletir (en az bir adım). Bittiyse true. */
export function advance(it, ms, now = () => performance.now()) { const end = now() + ms; let r; do { r = it.next(); if (r.done) return true; } while (r.value !== WAIT && now() < end); return false; }
