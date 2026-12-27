import { BufferAttribute, BufferGeometry, FramebufferTexture, GLSL3, LinearFilter, Mesh, OrthographicCamera, RawShaderMaterial, RGBFormat, Scene, Vector2, Vector4 } from 'three';

/**
 * Aksiyon kamerasının gözü: çenedeki kameradan bakılırken resim o cihazın çektiği gibi görünür. Mercek geniştir ve kenarı fıçılaşır, renk, keskinlik ve sarsıntı makineninkidir. 360 kamerası sürücüyü arkadan ve yukarıdan çeker: çubuk görünmez.
 * Sahne her zamanki gibi tuvale çizilir; biten resim bir kez kopyalanır ve tek bir tam ekran çizimle geri basılır (beş okuma). Başka hiçbir görünümde ve kamera takılı değilken çalışmaz. Düşük ayarda yalnız bu çizim yoktur: yer, açı, ufuk ve sarsıntı orada da cihazınkidir (sade).
 *
 * GOZ, kalıba göre. Her ailenin adını okumadan tanınan bir huyu vardır, kartında yazan da budur:
 *   nano serin ve sade · osmo ufku hep düz, donuk renk (kurguya hazır) · osmo6 aynısı, gece aydınlık · mini dar ve sarsıntılı, solmuş film gibi · hero sıcak, sert, yuvarlak · ace düz çizgiler, doğal renk · ultra sarsıntıyı yutar, renkleri boyar · vizyon en geniş, en temiz · yuvar 360.
 * aci yatay görüş açısı (derece, 20:9 ekranda), fici kenardaki toplanma payı, ufuk yatışın görüntüye geçen payı (0: ufuk hep düz), sars darbenin payı, ton [karşıtlık, doygunluk, sıcaklık (+ sarı, - mavi), keskinlik, köşe karartısı, gölgeyi açma],
 * golge karanlığa katılan renk, gece karanlıkta merceğin ne kadar açıldığı, yer başın ortasına göre [yukarı, geri] m, egik ellere en çok aşağı bakışı (rad; dar mercekte gök de kalsın), cubuk [uzunluk m, yükseliş, aşağı bakış (rad)].
 */
const CENE = [-0.085, -0.17], G = (aci, fici, ufuk, sars, ton, golge = [0, 0, 0], o = {}) => ({ aci, fici, ufuk, sars, ton, golge, gece: 0, yer: CENE, cubuk: null, ...o });
export const GOZ = {
  nano: G(110, 0.14, 0.34, 0.85, [0.04, 0.84, -0.095, 0.22, 0.16, 0.04], [0, 0.010, 0.036], { egik: 0.42 }),
  osmo: G(118, 0.24, 0, 0.35, [-0.38, 0.72, -0.012, 0.34, 0.04, 0.34], [0.036, 0.050, 0.056]),
  osmo6: G(120, 0.24, 0, 0.32, [-0.04, 0.98, -0.018, 0.42, 0.05, 0.16], [0.004, 0.012, 0.024], { gece: 1 }),
  mini: G(104, 0.30, 0.80, 1.6, [0.02, 0.76, 0.075, 0.12, 0.46, 0.16], [0.052, 0.030, 0.006], { yer: [-0.07, 0], egik: 0.375 }),
  hero: G(132, 0.52, 0.30, 0.62, [0.56, 1.22, 0.044, 0.62, 0.16, 0]),
  ace: G(114, 0.02, 0.14, 0.5, [0.20, 1.02, 0.004, 0.55, 0.02, 0.14], [0, 0, 0], { gece: 0.5 }),
  ultra: G(124, 0.34, 0.06, 0.10, [0.26, 1.32, -0.026, 0.42, 0.10, 0.08], [0.050, 0, 0.085]),
  vizyon: G(143, 0.44, 0.12, 0.45, [0.26, 1.12, 0.006, 0.80, 0.02, 0.10], [0, 0, 0], { gece: 0.35, yer: [-0.08, -0.20] }),
  yuvar: G(138, 0.66, 0.05, 0.12, [0.20, 1.14, 0, 0.55, 0.06, 0.06], [0, 0, 0], { cubuk: [1.9, 0.50, 0.34] }),
};
/** Fıçısız çizilen (düşük ayar) geniş mercekte kenar uzar: açı, fıçının ortayı büyüttüğü payın yarısı kadar daralır. */
const SADE = Object.fromEntries(Object.entries(GOZ).map(([k, g]) => [k, { ...g, aci: 114.592 * Math.atan(Math.tan(g.aci / 114.592) / (1 + g.fici / 2)) }]));
/** item: takılı kamera ya da null; sade: tam ekran çizimi olmayan ayar. */
export const gozOf = (item, sade = false) => (item && (sade ? SADE : GOZ)[item.model]) || null;

const NIGHT = 1.9; // gece merceğinin gölgeyi açması: karanlık sokak görünür, lamba patlamaz
/** Cihazın rengi: ekrandaki geçiş de, filmi sonradan en iyi kalitede çizen de (film-cizim.js) aynı satırı kullanır. d: köşeye doğru 0..1 (r² / R²)². uC, uG: tonOf. */
export const TON = `vec3 ton(vec3 c, float d) {
  c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, uC.y); c *= vec3(1. + uC.z, 1., 1. - uC.z); c = max(mix(c, c * c * (3. - 2. * c), uC.x), 0.); c = c * (1. + uG.w) / (1. + uG.w * max(c.r, max(c.g, c.b))); float k = 1. - dot(c, vec3(.3, .59, .11)); c += uG.rgb * k * k; return c * (1. - uC.w * d);
}`;
/** gece: havanın kararması (0..1). Karanlıkta herkesin gölgesi koyu kalır, yalnız gece merceği açar. → [uC, uG] */
export function tonOf({ ton: [kar, doy, sic, , kose, ac = 0], golge = [0, 0, 0], gece: acik = 0 }, gece = 0) { const g = 1 - 0.65 * gece; return [[kar, doy, sic, kose], [golge[0] * g, golge[1] * g, golge[2] * g, acik ? ac + acik * gece * NIGHT : ac * g]]; }
const VS = 'in vec3 position; out highp vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }';
/** Kaynak yarıçap r (1 + k r²) / (1 + k R²): köşe yerinde kalır, siyah kenar olmaz; orta biraz büyür, kenar toplanır. */
const FS = `precision mediump float; uniform sampler2D uT; uniform highp vec4 uF; uniform vec4 uC; uniform vec4 uD; uniform vec4 uG; uniform highp vec2 uS; in highp vec2 vP; out vec4 o;
${TON}
void main() {
  highp vec2 p = vec2(vP.x * uF.x, vP.y); highp float r2 = dot(p, p), s = (1. + uF.y * r2) * uF.z; highp vec2 t = clamp(vP * s * .5 + .5, uD.xy * 1.5, 1. - uD.xy * 1.5);
  highp vec2 q = t * uS, e = uD.xy * uS; vec3 c = texture(uT, q).rgb, b = texture(uT, q + e).rgb + texture(uT, q - e).rgb + texture(uT, q + vec2(e.x, -e.y)).rgb + texture(uT, q + vec2(-e.x, e.y)).rgb;
  c = clamp(c + clamp((c - b * .25) * uF.w, -.09, .09), 0., 1.);
  o = vec4(ton(c, r2 * r2 * uD.z), 1.);
}`;

/** renderer, level: 'low' ise hiç kurulmaz. { on, draw(göz, en, boy, tam, gece) }: en x boy, tuvalin sol altında çizilen dikdörtgen; tam: ayrılmış tuval; gece: havanın kararması (0..1). Kopya tam boyda bir kez ayrılır: sürerken netlik değişince bellek yeniden ayrılmaz. */
export function createGoz(renderer, level) {
  if (level === 'low') return { on: false, draw() { }, dispose() { } }; let tex = null, mesh = null, scene = null, cam = null, u = null, w0 = 0, h0 = 0;
  const build = () => {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); u = { uT: { value: null }, uF: { value: new Vector4() }, uC: { value: new Vector4() }, uD: { value: new Vector4() }, uG: { value: new Vector4() }, uS: { value: new Vector2(1, 1) } };
    mesh = new Mesh(g, new RawShaderMaterial({ name: 'aksiyon-goz', glslVersion: GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: u, depthTest: false, depthWrite: false })); mesh.frustumCulled = false; scene = new Scene(); scene.add(mesh); scene.matrixAutoUpdate = false; cam = new OrthographicCamera();
  };
  const at = new Vector2(), S = {
    on: true,
    draw(goz, w, h, [W, H] = [w, h], gece = 0) {
      if (!goz || w < 8 || h < 8) return; if (!mesh) build(); if (W !== w0 || H !== h0) { tex?.dispose(); tex = new FramebufferTexture(W, H); tex.format = RGBFormat; tex.internalFormat = 'RGB8'; tex.minFilter = tex.magFilter = LinearFilter; tex.generateMipmaps = false; w0 = W; h0 = H; u.uT.value = tex; renderer.initTexture(tex); }
      const gl = renderer.getContext(); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH]); /* derinlik artık gerekmez: karolu ekran kartı belleğe yazmasın */ tex.image.width = w; tex.image.height = h; renderer.copyFramebufferToTexture(tex, at.set(0, 0)); u.uS.value.set(w / W, h / H); const a = w / h, R2 = a * a + 1, k = goz.fici / R2, [c, g] = tonOf(goz, gece); u.uF.value.set(a, k, 1 / (1 + k * R2), goz.ton[3]); u.uC.value.fromArray(c); u.uG.value.fromArray(g); u.uD.value.set(1 / w, 1 / h, 1 / (R2 * R2), 0); renderer.render(scene, cam);
    },
    dispose() { tex?.dispose(); mesh?.geometry.dispose(); mesh?.material.dispose(); mesh = tex = null; w0 = 0; },
  }; return S;
}
