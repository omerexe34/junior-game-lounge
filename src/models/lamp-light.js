/**
 * Oyuncunun kendi ışığı: bisiklet ve sürücü dünyadan ayrı, aynı uniformlarla aydınlanır. Üçü de yalnız dünya çizilirken açıktır (lampOn .. lampOff);
 * dükkân odası ve küçük resimler aynı malzemeyi bunlarsız çizer. Değer 0 iken de program aynıdır: açılıştaki derleme hepsini kapsar.
 *  - Dolgu ve kenar ışığı: güneş çoğu kez önden gelir, kamera arkadadır; bunlar olmadan sırt gölgede tek düz lekedir. Gece söner.
 *  - Sokak lambası: dünya ve kasabalılar lamba haritasını kendileri okur (environment.js lampMap); oyuncu tek noktada durduğu için harita
 *    işlemcide bir kez okunur (env.lampAt), yön ile güç buradan verilir.
 */
import { Vector2, Vector4 } from 'three';

/** xyz: lambaya doğru birim yön (görüş uzayı), w: güç 0..1. */
export const LAMP = { value: new Vector4(0, 1, 0, 0) };
/** Aynı lamba dünya uzayında: telefonun gölgelendiricileri orada hesaplar (lite-light.js). */
export const LAMP_AT = new Vector4(0, 1, 0, 0);
/** x dolgu, y kenar ışığı. */
export const HERO = { value: new Vector2(0, 0) };
const FILL = 0.45, RIM = 0.24;
export const LAMP_PARS = 'uniform vec4 uLampHere; uniform vec2 uHero;';
/** #include <aomap_fragment> yerine geçen parçanın başına konur: AO bu ışıkları da kısar. */
export const LAMP_LIGHT = `
if (uHero.x > 0.) { // dolgu yukarıdan ılık, kenar göğün renginde: gövde zeminden ince bir çizgiyle ayrılır
  float hu = dot(geometryNormal, viewMatrix[1].xyz) * .5 + .5, hn = 1. - saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .98, .94) * (uHero.x * (.35 + .65 * hu)) + mix(vec3(.72, .86, 1.), diffuseColor.rgb, .35) * (uHero.y * smoothstep(.45, 1., hn) * (.2 + .8 * hu));
}
if (uLampHere.w > .004) {
  vec3 lc = vec3(2., 1.08, .42) * uLampHere.w; float ld = dot(geometryNormal, uLampHere.xyz), lh = max(dot(geometryNormal, normalize(uLampHere.xyz + geometryViewDir)), 0.), lr = material.roughness;
  reflectedLight.directDiffuse += diffuseColor.rgb * lc * (1. - .55 * metalnessFactor) * (.2 + .8 * max(ld * .72 + .28, 0.));
  reflectedLight.directSpecular += mix(vec3(1.), diffuseColor.rgb * 1.6, metalnessFactor) * lc * (pow(lh, mix(140., 5., sqrt(lr))) * mix(1.1, .03, lr));
}`;
/** Vernik katmanı olmayan malzemede (düşük ayar) verniğin parıltısı: çevrenin ve güneşin keskin yansıması. mCoat: vernik payı. */
export const COAT_LIGHT = `
#if !defined(USE_CLEARCOAT) && defined(USE_ENVMAP)
if (mCoat > .01) {
  float cf = 1. - saturate(dot(geometryNormal, geometryViewDir)); cf *= cf; cf = (.05 + .75 * cf * cf) * mCoat;
  reflectedLight.indirectSpecular += getIBLRadiance(geometryViewDir, geometryNormal, .1) * cf;
  #if NUM_DIR_LIGHTS > 0
    reflectedLight.directSpecular += directLight.color * (pow(saturate(dot(reflect(-geometryViewDir, geometryNormal), directLight.direction)), 300.) * mCoat);
  #endif
}
#endif`;
/** Dünya çizilmeden hemen önce. env: world.env, p: oyuncunun yeri. */
export function lampOn(env, p, camera) {
  const day = 1 - env.nightFactor, at = LAMP_AT; HERO.value.set(FILL * day, RIM * day);
  env.lampAt(p.x, p.y + 0.9, p.z, at); const v = LAMP.value; if (!(at.w > 0.002)) { v.w = at.w = 0; return; }
  const e = camera.matrixWorldInverse.elements, { x, y, z } = at; v.set(e[0] * x + e[4] * y + e[8] * z, e[1] * x + e[5] * y + e[9] * z, e[2] * x + e[6] * y + e[10] * z, at.w);
}
export const lampOff = () => { LAMP.value.w = LAMP_AT.w = 0; HERO.value.set(0, 0); };
