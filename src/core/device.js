/**
 * Telefonun gücünü dünya kurulmadan önce kestirir: önce ekran kartının adı (tablo), ad tanınmazsa çok kısa bir ölçü.
 * Kademe yanlış çıkarsa oyun sırasında kare temposu düzeltir (quality.js judge) ve sonraki açılış ona göre başlar.
 */

/** Yazılımla çizenler: hiçbir ayar yetmez, en sade kademe. */
const SOFT = /swiftshader|llvmpipe|softpipe|software|basic render|virgl|svga3d/i;

/** Ekran kartı adından kademe: 'low' | 'mid' | 'high' | null (tanınmadı ya da adı tek başına yetmiyor). */
export function gpuLevel(name = '') {
  if (!name) return null; if (SOFT.test(name)) return 'low'; let m;
  if ((m = /adreno[^\dx]*(x?\d+)/i.exec(name))) {
    if (/^x/i.test(m[1])) return 'high'; const n = +m[1];
    if (n >= 800) return 'mid'; if (n >= 700) return n < 710 ? 'low' : 'mid'; // 702 giriş sınıfı
    if (n >= 600) return n < 610 ? 'low' : 'mid'; return n === 530 || n === 540 ? 'mid' : 'low';
  }
  if (/immortalis/i.test(name)) return 'mid';
  if ((m = /mali[- ]?([gt])?(\d+)/i.exec(name))) {
    const n = +m[2]; if ((m[1] || '').toUpperCase() !== 'G') return 'low'; // 400 ve T serisi
    if (n === 71 || n === 72) return null; // aynı ad hem amiral gemisinde hem giriş telefonunda: ölçü karar verir
    if (n >= 100) return n < 400 ? 'low' : 'mid'; return n < 57 ? 'low' : 'mid'; // G31 G51 G52 | G57 G68 G76 G77 G78
  }
  if (/powervr|imagination|\bDXT\b/i.test(name)) return /\bDXT\b|BXM|BXT|GM9/i.test(name) ? 'mid' : 'low'; // GE8320 ve eskiler
  if (/xclipse/i.test(name)) return 'mid'; if (/apple/i.test(name)) return 'high';
  if (/vivante|videocore|v3d|tegra [234]\b/i.test(name)) return 'low'; if (/tegra/i.test(name)) return 'mid';
  if (/intel/i.test(name)) return /arc|iris|xe\b/i.test(name) ? 'high' : 'mid';
  if (/nvidia|geforce|quadro|rtx|gtx|radeon|\bamd\b/i.test(name)) return 'high'; return null;
}

/**
 * 60 Hz ekranda, sıcakken ve gece bile her tazelemeye bir kare yetiştireceği kesin olanlar (dev/tempo-yarisi.mjs). Adı güçlüsüyle zayıfını ayırmayan (yalnız "Mali-G57") listede yoktur.
 * Listede olmayan telefonda resimler iki tazelemede bir çizilebilir: orada devir yolu gerekir (stage.js).
 */
export function steady60(name = '') {
  let m; if ((m = /adreno[^\d]*(\d+)/i.exec(name))) { const n = +m[1]; return n >= 710 || n >= 618 && n < 700; }
  if ((m = /mali[- ]?g(\d+)(?:[^\d]*m[cp](\d+))?/i.exec(name))) { const n = +m[1]; return n >= 610 || n >= 76 && n < 100 || n === 68 || n === 57 && +m[2] >= 2; }
  return /immortalis|xclipse|apple/i.test(name);
}

/** Ekran kartının açık adı; gizleniyorsa boş döner. */
export function gpuName(gl) {
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); return plain((e && gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER)); } catch { return ''; }
}
const plain = n => (/^(webkit webgl|generic renderer|mozilla)?$/i.test(String(n || '').trim()) ? '' : String(n));
/** Sayfanın ön denetiminde (src/index.html) okunan ad; okunamadıysa null. */
export const seenCard = () => (globalThis.__kart ? plain(globalThis.__kart) : null);

const VERT = '#version 300 es\nvoid main() { vec2 p = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1.; gl_Position = vec4(p, 0., 1.); }';
// Oyunun zemin gölgelendiricisi ayarında yük: dört doku okuması ve yüz kadar çarp-topla
const FRAG = `#version 300 es
precision highp float; uniform sampler2D t; uniform float k; out vec4 o;
void main() {
  vec2 u = gl_FragCoord.xy * .0137; vec3 c = vec3(0.); float w = k;
  for (int i = 0; i < 4; i++) { vec4 s = texture(t, u + c.xy * .1); c += s.rgb * w; for (int j = 0; j < 6; j++) c = c * vec3(.93, .91, .95) + c.zxy * .07 + s.w * .01; u = u.yx * 1.7 + w; w *= .6; }
  o = vec4(c, 1.);
}`;
/**
 * Piksel gücü (milyon piksel/sn). Süre bütçelidir: tek bir ağır komut gönderilmez, yavaş kart ilk küçük çizimde anlaşılır.
 * readPixels ekran kartının gerçekten bitirmesini bekletir. Ölçülemezse null.
 */
export function benchmark(gl, { now = () => performance.now(), limit = 180 } = {}) {
  const t0 = now(), S = 384, px = new Uint8Array(4), made = [];
  try {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }, prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null; made.push(prog);
    const tex = d => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, d ? 128 : S, d ? 128 : S, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); return t; };
    const noise = new Uint8Array(128 * 128 * 4); for (let i = 0, s = 7; i < noise.length; i++) noise[i] = (s = (s * 16807) % 2147483647) & 255;
    const target = tex(null), fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0); tex(noise);
    gl.viewport(0, 0, S, S); gl.useProgram(prog); const uk = gl.getUniformLocation(prog, 'k');
    const run = n => { const a = now(); for (let i = 0; i < n; i++) { gl.uniform1f(uk, 0.5 + i * 0.01); gl.drawArrays(gl.TRIANGLES, 0, 3); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return Math.max(0.05, now() - a); };
    run(1); let n = 1, ms = run(1), best = S * S / ms / 1000; if (ms > 30) return best;
    // telefon ekran kartı uykudan ağır ağır uyanır: süre dolana dek yinelenir, en iyisi sayılır
    while (now() - t0 < limit) { n = Math.min(400, Math.max(1, Math.round(n * Math.min(6, 12 / ms)))); ms = run(n); best = Math.max(best, S * S * n / ms / 1000); }
    return best;
  } catch { return null; } finally { try { for (const p of made) gl.deleteProgram(p); } catch { /* bağlam düştü */ } }
}
/** Bu ölçünün altı 'low' sayılır (milyon piksel/sn; yaklaşık 100 GFLOPS sınıfı). */
export const MID_SCORE = 260;

/** Kartın adı ve, ad yetmezse, ölçüsü: { name, score }. Ön denetimin okuduğu ad yetiyorsa bağlam açılmaz; yoksa geçici bir bağlam açar, bakar ve kapatır. */
export function probeGpu({ needScore = n => gpuLevel(n) === null, doc = globalThis.document } = {}) {
  const seen = seenCard(); if (seen !== null && !needScore(seen)) return { name: seen, score: null };
  let gl = null; try {
    const c = doc.createElement('canvas'); c.width = c.height = 16; gl = c.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' }); if (!gl) return { name: '', score: null };
    const name = gpuName(gl); return { name, score: needScore(name) ? benchmark(gl) : null };
  } catch { return { name: '', score: null }; } finally { try { gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* zaten kapalı */ } }
}
