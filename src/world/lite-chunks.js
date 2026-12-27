import * as THREE from 'three';
import { AT, GLSL_OUT, GLSL_PACK, GLSL_VERTEX_LIGHT, PK, SUN_TEX, glslSun } from './lite-glsl.js';
/**
 * Telefon yolu (low, mid): three'nin hazır ışıklı malzemelerine güneş haritasını ve ucuz aydınlatmayı bağlar. Malzemelerin kendisi değişmez:
 *  - Hazır kalan ışıklı malzeme (hayalet, oturum bayrağı): 0. yönlü ışık güneş haritasıyla çarpılır, gökyüzü ışığı pakettekidir.
 *  - JF_WORLD tanımlı malzemeler (kit, bitki, canlılar, tabela): GGX ve yansıma dokusu yok; güneş + gökyüzü, parlak yüzeyde hesaplanmış gök yansıması,
 *    sis köşede, ton eğrisi tek polinom. #include satırları yerinde kalır; kendi kodunu bunlara takan malzemeler çalışmayı sürdürür.
 */
const WORLD = 'defined( JF_WORLD )', once = { done: false };

/** Yaprak: iki yüzlü ve alfa sınamalı her dünya malzemesi. Işık içinden geçer, kararmaz. */
const LIGHT = /* glsl */`
{
  #if defined( USE_ALPHATEST ) && defined( DOUBLE_SIDED )
    float pkNL = max( dot( normal, uPk[ ${AT.sunV} ].xyz ) * .78 + .22, 0. );
  #else
    float pkNL = max( dot( normal, uPk[ ${AT.sunV} ].xyz ), 0. );
  #endif
  float pkS = pkSun( vPkN, vPkF ), pkG = 1. - roughnessFactor; vec3 pkD = diffuseColor.rgb * ( 1. - .75 * metalnessFactor );
  reflectedLight.directDiffuse += pkD * uPk[ ${AT.light} ].rgb * ( pkNL * pkS );
  reflectedLight.indirectDiffuse += pkD * max( uPk[ ${AT.amb} ].rgb + uPk[ ${AT.amb + 1} ].rgb * dot( normal, uPk[ ${AT.upV} ].xyz ) + uPk[ ${AT.amb + 2} ].rgb * dot( normal, uPk[ ${AT.flatV} ].xyz ), 0. ) + uPk[ ${AT.amb} ].w;
  if ( pkG > .3 ) { // boya, metal, cam: gökyüzü ve güneş yansıması
    vec3 pkV = normalize( vViewPosition ), pkR = reflect( - pkV, normal ); float pkY = dot( pkR, uPk[ ${AT.upV} ].xyz ), pkF = 1. - max( dot( normal, pkV ), 0. ); pkF *= pkF; pkF *= pkF;
    vec3 pkK = mix( mix( uPk[ ${AT.horizon} ].rgb, uPk[ ${AT.zenith} ].rgb, smoothstep( .02, .7, pkY ) ), uPk[ ${AT.amb} ].rgb * .7, smoothstep( .04, - .12, pkY ) ); pkK *= pkK;
    vec3 pkA = mix( vec3( .045 ), diffuseColor.rgb, metalnessFactor ) + ( pkF * .75 * smoothstep( .3, .85, pkG ) );
    #ifdef JF_GLASS
      pkK *= 1.5;
    #endif
    reflectedLight.indirectSpecular += pkA * pkK * pkG;
    reflectedLight.directSpecular += pkA * uPk[ ${AT.light} ].rgb * ( pow( max( dot( pkR, uPk[ ${AT.sunV} ].xyz ), 0. ), 8. + 220. * pkG * pkG ) * pkG * pkG * 5. * pkS );
  }
}`;

/** own: oyuncunun kendi gölge haritası da okunur. Yeniden çağrılırsa bir şey yapmaz. */
export function patchLite(own) {
  if (once.done) return; once.done = true; const C = THREE.ShaderChunk, L = THREE.ShaderLib;
  for (const k of ['physical', 'standard', 'lambert', 'phong', 'toon', 'shadow']) if (L[k]) Object.assign(L[k].uniforms, { uPk: { value: PK }, uSunT: { value: SUN_TEX } });
  const skip = (...names) => { for (const n of names) C[n] = `#if ! ( ${WORLD} )\n${C[n]}\n#endif`; };

  C.common = `${GLSL_PACK}\n${C.common}`;
  // ---- köşe: gölge okuma noktası (kamera uzayında) ve sis
  C.shadowmap_pars_vertex += `\nvarying highp vec3 vPkN, vPkF;\n${GLSL_VERTEX_LIGHT}`;
  C.shadowmap_vertex += /* glsl */`
  {
    #if defined( JF_WORLD ) && defined( DOUBLE_SIDED ) // ince yaprak kendi gölgesinden güneşe doğru çıkar; uzak ağaç afişi (JF_FAR) tacın yarıçapı kadar
      #ifdef JF_FAR
        vec3 pkO = uPk[ ${AT.sunV} ].xyz; float pkL = 2.6;
      #else
        vec3 pkO = uPk[ ${AT.sunV} ].xyz; float pkL = .3;
      #endif
    #else
      vec3 pkO = normalize( transformedNormal + vec3( 0., 0., 1e-5 ) ); float pkL = 0.;
    #endif
    pkSunAt( mvPosition.xyz + pkO * pkL, pkO, vPkN, vPkF, true );
  }`;
  C.fog_pars_vertex = `#if ${WORLD}\n varying vec4 vPkFog;\n#else\n${C.fog_pars_vertex}\n#endif`;
  C.fog_vertex = `#if ${WORLD}\n vPkFog = pkFog( mvPosition.xyz * mat3( viewMatrix ) );\n#else\n${C.fog_vertex}\n#endif`;
  C.fog_pars_fragment = `#if ${WORLD}\n varying vec4 vPkFog;\n#else\n${C.fog_pars_fragment}\n#endif`;
  C.fog_fragment = `#if ${WORLD}\n gl_FragColor.rgb = gl_FragColor.rgb * vPkFog.a + vPkFog.rgb;\n#else\n${C.fog_fragment}\n#endif`;

  // ---- piksel
  skip('lights_pars_begin', 'lights_physical_pars_fragment', 'lights_physical_fragment', 'lights_fragment_maps', 'lights_fragment_end', 'envmap_physical_pars_fragment', 'cube_uv_reflection_fragment', 'envmap_common_pars_fragment');
  C.shadowmap_pars_fragment += `\nvarying highp vec3 vPkN, vPkF;\n${glslSun(own)}\n#if ${WORLD}\n${GLSL_OUT}\n#endif`;
  const color = 'getDirectionalLightInfo( directionalLight, directLight );', hemi = 'getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal )', amb = `max( uPk[ ${AT.amb} ].rgb + uPk[ ${AT.amb + 1} ].rgb * dot( geometryNormal, uPk[ ${AT.upV} ].xyz ) + uPk[ ${AT.amb + 2} ].rgb * dot( geometryNormal, uPk[ ${AT.flatV} ].xyz ), 0. ) * PI`;
  if (!C.lights_fragment_begin.includes(color) || !C.lights_fragment_begin.includes(hemi)) console.warn('Güneş haritası bu three sürümüne uymuyor: modeller gölgesiz ışık alacak.');
  const full = C.lights_fragment_begin.replace(color, `${color}\n#if UNROLLED_LOOP_INDEX == 0\n directLight.color *= pkSun( vPkN, vPkF );\n#endif`).replace(hemi, amb); // gölgenin ışığı da dünyanınki: yansıma dokusu olmadan hazır malzeme kararırdı
  C.lights_fragment_begin = `#if ${WORLD}\n${LIGHT}\n#else\n${full}\n#endif`;
  C.tonemapping_fragment = `#if ${WORLD} && defined( TONE_MAPPING )\n gl_FragColor.rgb = pkOut( gl_FragColor.rgb );\n#else\n${C.tonemapping_fragment}\n#endif`;
  C.colorspace_fragment = `#if ! ( ${WORLD} && defined( TONE_MAPPING ) )\n${C.colorspace_fragment}\n#endif`;
}
