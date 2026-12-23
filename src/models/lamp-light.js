/**
 * Sokak lambasının sıcak ışığı, oyuncunun bisikletine ve sürücüsüne. Dünya ve kasabalılar lamba haritasını kendileri okur (environment.js lampMap);
 * oyuncu tek noktada durduğu için harita işlemcide bir kez okunur (env.lampAt) ve yön ile güç buradan verilir.
 * Güç yalnız dünya çizilirken açıktır: dükkân odası ve küçük resimler aynı malzemeyi lambasız çizer.
 */
import { Vector4 } from 'three';

/** xyz: lambaya doğru birim yön (görüş uzayı), w: güç 0..1. */
export const LAMP = { value: new Vector4(0, 1, 0, 0) };
export const LAMP_PARS = 'uniform vec4 uLampHere;';
/** #include <aomap_fragment> yerine geçen parçanın başına konur: AO bu ışığı da kısar. */
export const LAMP_LIGHT = `
if (uLampHere.w > .004) {
  vec3 lc = vec3(2., 1.08, .42) * uLampHere.w; float ld = dot(geometryNormal, uLampHere.xyz), lh = max(dot(geometryNormal, normalize(uLampHere.xyz + geometryViewDir)), 0.), lr = material.roughness;
  reflectedLight.directDiffuse += diffuseColor.rgb * lc * (1. - .55 * metalnessFactor) * (.2 + .8 * max(ld * .72 + .28, 0.));
  reflectedLight.directSpecular += mix(vec3(1.), diffuseColor.rgb * 1.6, metalnessFactor) * lc * (pow(lh, mix(140., 5., sqrt(lr))) * mix(1.1, .03, lr));
}`;
const at = new Vector4();
/** Dünya çizilmeden hemen önce. env: world.env, p: oyuncunun yeri. */
export function lampOn(env, p, camera) {
  env.lampAt(p.x, p.y + 0.9, p.z, at); const v = LAMP.value; if (!(at.w > 0.002)) { v.w = 0; return; }
  const e = camera.matrixWorldInverse.elements, { x, y, z } = at; v.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z, at.w);
}
export const lampOff = () => { LAMP.value.w = 0; };
