import * as THREE from 'three';
import { SHARED } from './materials.js';
/**
 * Yağan yağmur: kameranın çevresinde dönüp duran bir kutu dolusu çizgi, tek çizim. Damlanın yeri köşede saatten hesaplanır, işlemci yalnız birkaç sayı yollar. Çizgi, damlanın kameraya
 * göre gidişine uzanır: hızlanınca yağmur üstüne gelir. Kask kamerasında aynı çizimin ilk birkaç dörtgeni vizöre konan iri damladır.
 */
const COUNT = { low: 260, mid: 800, high: 1300 }, LENS = 9, BOX = [15, 9, 15], FALL = 9.5;
const VERT = /* glsl */`precision highp float; in vec3 position; in vec4 aSeed; uniform mat4 projectionMatrix, viewMatrix; uniform vec3 cameraPosition, uDrop, uFly; uniform vec4 uInk, uLamp; uniform vec3 uShow; out vec2 vQ; out mediump vec4 vC; flat out mediump float vLens;
void main() {
  vLens = 0.; vQ = position.xy; float id = position.z;
  if ( id < ${LENS}. ) { // vizördeki damla: konar, asılı kalır, ağır ağır akar
    float t = fract( uShow.z * ( .07 + .05 * aSeed.w ) + aSeed.x ), r = ( .025 + .035 * aSeed.z ) * smoothstep( 0., .04, t ); vLens = 1.; vec2 c = vec2( aSeed.x * 2. - 1., aSeed.y * 1.5 - .55 - .5 * max( t - .6, 0. ) ) * .94; vQ.y = vQ.y * 2. - 1.;
    vC = vec4( mix( uInk.rgb, vec3( 1. ), .2 ), uShow.y * smoothstep( 1., .8, t ) * .55 ); gl_Position = uShow.y > 0. ? vec4( c + vQ * r * vec2( projectionMatrix[ 0 ][ 0 ] / projectionMatrix[ 1 ][ 1 ], 1.15 ), - 1. + 1e-4, 1. ) : vec4( 2., 2., 2., 1. ); return;
  }
  vec3 B = vec3( ${BOX.map(v => v.toFixed(1)).join(', ')} ), p = mod( aSeed.xyz * B + uDrop * ( .85 + .3 * aSeed.w ) - cameraPosition, B ) - B * .5; p.y += 1.; float d = length( p );
  vec3 dir = normalize( uFly * vec3( 1., .85 + .3 * aSeed.w, 1. ) ), side = normalize( cross( dir, p ) ), P = cameraPosition + p + dir * ( ( position.y - .5 ) * ( .3 + .3 * aSeed.w ) ) + side * ( position.x * max( .0035, d * uInk.w ) );
  gl_Position = projectionMatrix * ( viewMatrix * vec4( P, 1. ) );
  float near = smoothstep( .8, 2.2, d ) * smoothstep( ${(BOX[0] / 2).toFixed(1)}, ${(BOX[0] / 2 - 2.5).toFixed(1)}, max( abs( p.x ), abs( p.z ) ) ), warm = uLamp.w * smoothstep( 9., 1., length( P.xz - uLamp.xz ) );
  vC = vec4( uInk.rgb + vec3( 1., .62, .3 ) * warm, uShow.x * near * step( aSeed.w * .999, uShow.x * 1.4 ) ); // hafif yağmurda çizgi de azalır
}`;
const FRAG = /* glsl */`precision mediump float; in highp vec2 vQ; in vec4 vC; flat in float vLens; out vec4 o;
void main() {
  if ( vLens > .5 ) { float r = dot( vQ, vQ ), e = smoothstep( 1., .82, r ); o = vec4( vC.rgb * ( .45 + .75 * smoothstep( .15, .95, r ) * ( .6 - .4 * vQ.y ) + 1.2 * smoothstep( .09, .02, dot( vQ - vec2( -.35, .4 ), vQ - vec2( -.35, .4 ) ) ) ), e * vC.a * ( .35 + .65 * r ) ); return; }
  float x = 1. - abs( vQ.x ), y = vQ.y * ( 1. - vQ.y ) * 4.; o = vec4( vC.rgb, vC.a * x * y * .56 );
}`;

export function createRain({ scene, level, ground }) {
  const n = COUNT[level] || COUNT.mid, P = [], A = [], I = []; let s = 91; const R = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  for (let i = 0; i < n; i++) { const q = [R(), R(), R(), R()]; for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x, y, i); A.push(...q); } I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(A, 4)); g.setIndex(I);
  const U = { uDrop: { value: new THREE.Vector3() }, uFly: { value: new THREE.Vector3(0, -FALL, 0) }, uInk: { value: new THREE.Vector4(1, 1, 1, 0.001) }, uLamp: { value: new THREE.Vector4() }, uShow: { value: new THREE.Vector3() } };
  const mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, name: 'yagmur', vertexShader: VERT, fragmentShader: FRAG, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  mesh.name = 'yagmur'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 80; scene.add(mesh);
  const last = new THREE.Vector3(), c = new THREE.Color(), wind = new THREE.Vector3(1.6, 0, 0.7), vp = new THREE.Vector4(), lamp = new THREE.Vector4(); let roof = 0, open = 1, roofT = 0, share = 1, fresh = true;
  mesh.onBeforeRender = (r, _, cam) => { U.uInk.value.w = 1.3 / (r.getCurrentViewport(vp).w * cam.projectionMatrix.elements[5]); };
  return {
    mesh, /** Kameranın üstü açık mı, 1 açık, 0 saçak ya da köprü altı (ses de bunu okur). */ get open() { return open; },
    setDetail(k) { share = 0.5 + 0.25 * k; g.setDrawRange(0, Math.round(n * share) * 6); },
    /** inside: kask kamerası. env: lambanın ışığı için. */
    update(dt, rain, camera, inside, env) {
      const on = rain > 0.01, p = camera.position; mesh.visible = on;
      if ((roofT -= dt) <= 0) { roofT = 0.2; roof = ground.height(p.x, p.z, p.y + 30) > p.y + 0.6 ? 1 : 0; } open += ((roof ? 0 : 1) - open) * Math.min(1, dt * 6); // kuru havada da: köprü altında ses geri döner
      if (!on) { fresh = true; return; } if (fresh) { fresh = false; last.copy(p); }
      const D = U.uDrop.value, F = U.uFly.value, k = dt > 1e-4 ? 0.55 / dt : 0; D.x = (D.x + wind.x * dt) % 1500; D.z = (D.z + wind.z * dt) % 1500; D.y = (D.y - FALL * dt) % 900; // kutunun tam katında başa döner: damlalar atlamaz
      let vx = (p.x - last.x) * k, vy = (p.y - last.y) * k, vz = (p.z - last.z) * k; if (vx * vx + vy * vy + vz * vz > 400) vx = vy = vz = 0; last.copy(p); const e = Math.min(1, dt * 8); F.x += (wind.x - vx - F.x) * e; F.y += (-FALL - vy - F.y) * e; F.z += (wind.z - vz - F.z) * e;
      const night = SHARED.uNight.value; c.copy(SHARED.uHorizon.value).convertLinearToSRGB(); U.uInk.value.set(c.r * 0.6 + 0.34 - 0.2 * night, c.g * 0.6 + 0.36 - 0.18 * night, c.b * 0.6 + 0.38 - 0.13 * night, U.uInk.value.w);
      const l = U.uLamp.value; l.w = 0; if (night > 0.02) { env.lampAt(p.x, p.y - 1, p.z, lamp); if (lamp.w > 0) l.set(p.x + lamp.x * 6, 0, p.z + lamp.z * 6, lamp.w * 1.6); }
      U.uShow.value.set(rain * open, inside ? rain * open : 0, (U.uShow.value.z + dt) % 3600);
    },
  };
}
