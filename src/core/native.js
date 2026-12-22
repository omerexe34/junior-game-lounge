/**
 * Android kabuğuyla köprü. Tarayıcıda her işlev sessizce boşa düşer.
 * Kabuk `window.JFNative` nesnesini (addJavascriptInterface) sağlar; geri tuşu gibi olayları `window.JFHost.back()` ile bildirir.
 */
export function createNative({ onBack = () => false, onPause = () => {}, onResume = () => {} } = {}) {
  const N = globalThis.JFNative || null;
  globalThis.JFHost = { back: () => !!onBack(), pause: () => onPause(), resume: () => onResume() };
  return {
    present: !!N,
    /** Titreşim (ms). */
    buzz(ms) { if (N?.buzz) N.buzz(ms | 0); else navigator.vibrate?.(ms); },
    exit() { N?.exit?.(); },
  };
}
