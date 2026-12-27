// Tanımsız ad: derleyici sormaz, oyun ancak o satıra gelince durur (ayarda resim kalitesi değişince olduğu gibi). Kaynak, adları kısaltılarak çevrilir:
// dosyada tanımlı her ad bir iki harfe iner, uzun kalan ya tarayıcınındır ya da hiçbir yerde tanımlı değildir.
import test from 'node:test'; import assert from 'node:assert/strict'; import { readdirSync, readFileSync } from 'node:fs'; import { join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { transformSync } from 'esbuild';
const SRC = fileURLToPath(new URL('../src', import.meta.url)), WORDS = new Set('await break case catch class const continue default delete else export extends finally for function import instanceof let new return static super switch this throw try typeof var void while with yield async get set from null true false undefined arguments meta constructor prototype'.split(' '));
const WEB = new Set(`AbortController Array ArrayBuffer AudioContext Audio AudioData AudioDecoder AudioEncoder AudioWorkletNode Blob Boolean CSS CompressionStream CustomEvent DOMException DataView Date DecompressionStream EncodedAudioChunk Error Event File FileReader Float32Array Float64Array FontFace Image ImageData Infinity Int16Array Int32Array Int8Array Intl JSON Map Math MediaMetadata MediaRecorder MediaStream MessageChannel MutationObserver NaN Node NodeFilter Number Object OfflineAudioContext OffscreenCanvas Path2D PerformanceObserver Promise Proxy Reflect RegExp ResizeObserver Response Set String Symbol TextDecoder TextEncoder TypeError URL URLSearchParams Uint16Array Uint32Array Uint8Array Uint8ClampedArray WeakMap WeakRef WeakSet WebSocket Worker XMLSerializer addEventListener atob btoa cancelAnimationFrame clearInterval clearTimeout console createImageBitmap crypto currentTime devicePixelRatio document fetch getComputedStyle globalThis history indexedDB innerHeight innerWidth isFinite isNaN localStorage location matchMedia navigator parseFloat parseInt performance postMessage process queueMicrotask registerProcessor KeyboardEvent dispatchEvent VideoEncoder VideoFrame decodeURIComponent encodeURIComponent IntersectionObserver removeEventListener requestAnimationFrame sampleRate screen self sessionStorage setInterval setTimeout structuredClone visualViewport webkitAudioContext window AudioWorkletProcessor`.split(/\s+/));
/** Yazıları, desenleri ve yorumları boşaltır; şablonların ${…} içi kalır. */
const bare = s => {
  let out = '', i = 0; const code = end => {
    let deep = 0; while (i < s.length) {
      const c = s[i]; if (end && c === '}' && !deep) return; if (c === '{') deep++; if (c === '}') deep--;
      if (c === '"' || c === "'") { for (i++; s[i] !== c; i++) if (s[i] === '\\') i++; i++; out += '0'; } else if (c === '`') { for (i++; s[i] !== '`'; i++) { if (s[i] === '\\') i++; else if (s[i] === '$' && s[i + 1] === '{') { i += 2; out += '('; code(true); out += ')'; } } i++; out += ' '; } else if (s.startsWith('/*', i)) i = s.indexOf('*/', i) + 2; else if (s.startsWith('//', i)) i = s.indexOf('\n', i);
      else if (c === '/' && /(^|[(,=:[!&|?{};+\n]|=>|return)\s*$/.test(out.slice(-12))) { let set = false; for (i++; set || s[i] !== '/'; i++) { if (s[i] === '\\') i++; else if (s[i] === '[') set = true; else if (s[i] === ']') set = false; } i++; while (/[a-z]/.test(s[i])) i++; out += '0'; } else { out += c; i++; }
    }
  }; code(false); return out;
};
test('kaynakta tanımsız ad yok', () => {
  const bad = []; for (const f of readdirSync(SRC, { recursive: true }).filter(f => f.endsWith('.js'))) {
    const s = bare(transformSync(readFileSync(join(SRC, f), 'utf8').replace(/^export (?=const|let|function|class|async)/gm, ''), { format: 'esm', minifyIdentifiers: true, mangleProps: /./, charset: 'utf8', legalComments: 'none' }).code).replace(/\b(import|export)\b[^;(]*?(\{[^}]*\}|\*)[^;]*;/g, ''); // özellik adları da kısalır
    for (const m of s.matchAll(/(?<![\w$#])[A-Za-z_$][\w$]{2,}/g)) if (!WORDS.has(m[0]) && !WEB.has(m[0]) && !/^__[A-Z]+__$/.test(m[0])) bad.push(`${f}: ${m[0]}`);
  } assert.deepEqual([...new Set(bad)], []);
});
