import { BufferAttribute, BufferGeometry, FramebufferTexture, GLSL3, LinearFilter, Mesh, OrthographicCamera, RawShaderMaterial, RGBFormat, Scene, Vector2, Vector4 } from 'three';

/**
 * Aksiyon kamerasının gözü: çenedeki (360 kamerasında tepedeki) kameradan bakılırken resim o cihazın çektiği gibi görünür. Mercek geniştir ve kenarı hafifçe fıçılaşır, renk canlıdır, keskinlik makineninkidir.
 * Sahne her zamanki gibi tuvale çizilir; biten resim bir kez kopyalanır ve tek bir tam ekran çizimle geri basılır (beş okuma). Başka hiçbir görünümde, düşük ayarda ve kamera takılı değilken çalışmaz.
 *
 * GOZ, kalıba göre: aci yatay görüş açısı (derece, 20:9 ekranda), fici kenardaki toplanma payı, ufuk yatışın görüntüye geçen payı (sabitleyici ufku ne kadar tutuyor), sars darbenin payı,
 * ton [karşıtlık, doygunluk, sıcaklık (+ sarı, - mavi), keskinlik, köşe karartısı], yer başın ortasına göre [yukarı, geri] m, dal tepedekinin aşağı bakış payı (radyan).
 */
const CENE = [-0.085, -0.17], G = (aci, fici, ufuk, sars, ton, yer = CENE, dal = 0) => ({ aci, fici, ufuk, sars, ton, yer, dal });
export const GOZ = {
  hero: G(130, 0.34, 0.26, 0.62, [0.22, 1.16, 0.020, 0.55, 0.12]), vizyon: G(132, 0.30, 0.24, 0.55, [0.16, 1.10, 0.012, 0.50, 0.10]),
  osmo: G(128, 0.32, 0.10, 0.55, [0.14, 1.12, -0.012, 0.38, 0.08]), osmo6: G(128, 0.30, 0.10, 0.52, [0.13, 1.10, -0.008, 0.40, 0.07]), nano: G(126, 0.32, 0.16, 0.64, [0.14, 1.10, -0.010, 0.36, 0.12]),
  ace: G(129, 0.30, 0.20, 0.55, [0.20, 1.08, 0.008, 0.50, 0.12]), mini: G(124, 0.34, 0.20, 0.70, [0.16, 1.12, 0.010, 0.40, 0.16]), ultra: G(128, 0.32, 0.18, 0.62, [0.16, 1.12, 0.006, 0.42, 0.12]),
  yuvar: G(132, 0.42, 0.04, 0.45, [0.15, 1.12, -0.004, 0.45, 0.06], [0.27, -0.03], 0.26),
};
export const gozOf = item => (item && GOZ[item.model]) || null;

const VS = 'in vec3 position; out highp vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0., 1.); }';
/** Kaynak yarıçap r (1 + k r²) / (1 + k R²): köşe yerinde kalır, siyah kenar olmaz; orta biraz büyür, kenar toplanır. */
const FS = `precision mediump float; uniform sampler2D uT; uniform highp vec4 uF; uniform vec4 uC; uniform vec4 uD; uniform highp vec2 uS; in highp vec2 vP; out vec4 o;
void main() {
  highp vec2 p = vec2(vP.x * uF.x, vP.y); highp float r2 = dot(p, p), s = (1. + uF.y * r2) * uF.z; highp vec2 t = clamp(vP * s * .5 + .5, uD.xy * 1.5, 1. - uD.xy * 1.5);
  highp vec2 q = t * uS, e = uD.xy * uS; vec3 c = texture(uT, q).rgb, b = texture(uT, q + e).rgb + texture(uT, q - e).rgb + texture(uT, q + vec2(e.x, -e.y)).rgb + texture(uT, q + vec2(-e.x, e.y)).rgb;
  c = clamp(c + clamp((c - b * .25) * uF.w, -.09, .09), 0., 1.);
  c = mix(vec3(dot(c, vec3(.3, .59, .11))), c, uC.y); c *= vec3(1. + uC.z, 1., 1. - uC.z); c = mix(c, c * c * (3. - 2. * c), uC.x); c *= 1. - uC.w * r2 * r2 * uD.z;
  o = vec4(c, 1.);
}`;

/** renderer, level: 'low' ise hiç kurulmaz. { on, draw(göz, en, boy, tam) }: en x boy, tuvalin sol altında çizilen dikdörtgen; tam: ayrılmış tuval. Kopya tam boyda bir kez ayrılır: sürerken netlik değişince bellek yeniden ayrılmaz. */
export function createGoz(renderer, level) {
  if (level === 'low') return { on: false, draw() { }, dispose() { } }; let tex = null, mesh = null, scene = null, cam = null, u = null, w0 = 0, h0 = 0;
  const build = () => {
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); u = { uT: { value: null }, uF: { value: new Vector4() }, uC: { value: new Vector4() }, uD: { value: new Vector4() }, uS: { value: new Vector2(1, 1) } };
    mesh = new Mesh(g, new RawShaderMaterial({ name: 'aksiyon-goz', glslVersion: GLSL3, vertexShader: VS, fragmentShader: FS, uniforms: u, depthTest: false, depthWrite: false })); mesh.frustumCulled = false; scene = new Scene(); scene.add(mesh); scene.matrixAutoUpdate = false; cam = new OrthographicCamera();
  };
  const at = new Vector2(), S = {
    on: true,
    draw(goz, w, h, [W, H] = [w, h]) {
      if (!goz || w < 8 || h < 8) return; if (!mesh) build(); if (W !== w0 || H !== h0) { tex?.dispose(); tex = new FramebufferTexture(W, H); tex.format = RGBFormat; tex.internalFormat = 'RGB8'; tex.minFilter = tex.magFilter = LinearFilter; tex.generateMipmaps = false; w0 = W; h0 = H; u.uT.value = tex; renderer.initTexture(tex); }
      const gl = renderer.getContext(); gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH]); /* derinlik artık gerekmez: karolu ekran kartı belleğe yazmasın */ tex.image.width = w; tex.image.height = h; renderer.copyFramebufferToTexture(tex, at.set(0, 0)); u.uS.value.set(w / W, h / H); const a = w / h, R2 = a * a + 1, k = goz.fici / R2, [kar, doy, sic, kes, kose] = goz.ton; u.uF.value.set(a, k, 1 / (1 + k * R2), kes); u.uC.value.set(kar, doy, sic, kose); u.uD.value.set(1 / w, 1 / h, 1 / (R2 * R2), 0); renderer.render(scene, cam);
    },
    dispose() { tex?.dispose(); mesh?.geometry.dispose(); mesh?.material.dispose(); mesh = tex = null; w0 = 0; },
  }; return S;
}
