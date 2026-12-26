import * as THREE from 'three';
import { GRADE, glslGrade } from './lite-glsl.js';

/** Yumuşak omuzlu ton eğrisi: parlakları nazikçe büker; ardından karşıtlık ve renk dokunuşu gelir (lite-glsl.js GRADE). Telefonda dünya aynı eğriyi tek polinomla hesaplar (pkOut); bu parça orada yalnız oyuncuyu ve işaretleri boyar. */
export function installToneMapping(renderer) {
  const C = THREE.ShaderChunk, stub = 'vec3 CustomToneMapping( vec3 color ) { return color; }';
  if (C.tonemapping_pars_fragment.includes(stub)) C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(stub, `
    vec3 jfShoulder( vec3 c ) { return mix( c, .56 + .44 * ( 1. - exp( - ( c - .56 ) / .44 ) ), step( .56, c ) ); }${glslGrade('jfGrade')}
    vec3 CustomToneMapping( vec3 color ) {
      color *= toneMappingExposure; float m = max( color.r, max( color.g, color.b ) ), l = dot( color, vec3( .2126, .7152, .0722 ) );
      vec3 hue = color * ( jfShoulder( vec3( m ) ).r / max( m, 1e-4 ) ), ch = jfShoulder( color ); vec3 c = mix( hue, ch, .6 );
      c = clamp( c * ( .94 + .06 * smoothstep( 0., .2, l ) ), 0., 1. ); // hafif siyah
      c = pow( c, vec3( .4545 ) ); c += c * ( 1. - c ) * ( c - ${GRADE.mid.toFixed(3)} ) * ${GRADE.s.toFixed(3)}; return pow( min( jfGrade( c ), 1. ), vec3( 2.2 ) );
    }`);
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1;
}
