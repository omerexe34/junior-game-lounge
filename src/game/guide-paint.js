import * as THREE from 'three';

/**
 * Yol oklarının boyası: tek çizimlik örnekli ağ. Biçim gölgelendiricide hesaplanır, doku yoktur.
 * Oyuncuya yakın ve çok uzak oklar silikleşir; doğan ok belirir, sönen ok kaybolur; ileri doğru hafif bir ışık yürür.
 */
const LONG = 2.3, WIDE = 1.7; // boyu uzundur: alçak kameradan bakınca kısalır
const vertexShader = `
attribute vec3 aLife; uniform float uT; uniform vec3 uP; varying vec2 vUv; varying float vA;
void main() {
  vec3 at = instanceMatrix[3].xyz; float d = distance(at, uP);
  float a = smoothstep(1.8, 5., d) * (1. - smoothstep(46., 74., d));
  a *= clamp((uT - aLife.x) * 3.5, 0., 1.) * (1. - clamp((uT - aLife.y) * 4., 0., 1.));
  vA = a * (.72 + .28 * smoothstep(.2, 1., sin(aLife.z * .3 - uT * 4.2))); vUv = uv * 2. - 1.;
  gl_Position = a < .01 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.);
}`;
const fragmentShader = `
uniform vec3 uFill, uEdge; uniform float uA, uLight; varying vec2 vUv; varying float vA;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  // Ucu yukarıda kalın bir ok başı; kolların ucu düz kesik
  float x = abs(vUv.x), d = abs(vUv.y + x * .72 - .2) - .34, w = fwidth(vUv.y) * .8 + .02; d = max(d, (x - .8) * .8);
  float fill = 1. - smoothstep(-w, w, d), edge = 1. - smoothstep(.03, .13 + w, d);
  float worn = .9 + .1 * hash(floor(vUv * vec2(13., 17.)));
  vec3 col = mix(uEdge, uFill * worn, fill); float a = max(fill * .95 * worn, edge * .5) * vA * uA; if (a < .012) discard;
  gl_FragColor = vec4(col * uLight, a);
  #include <colorspace_fragment>
}`;

export function createPaint(scene, max) {
  const g = new THREE.PlaneGeometry(WIDE, LONG); g.rotateX(-Math.PI / 2); g.rotateY(Math.PI); // ucu +z'ye bakar
  const life = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(-9), 3).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aLife', life);
  const U = { uT: { value: 0 }, uP: { value: new THREE.Vector3() }, uA: { value: 1 }, uLight: { value: 1 }, uFill: { value: new THREE.Color('#ffc42b') }, uEdge: { value: new THREE.Color('#5a3308') } };
  const m = new THREE.ShaderMaterial({ name: 'yol-oku', uniforms: U, vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false,  polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mesh = new THREE.InstancedMesh(g, m, max); mesh.name = 'yol-oklari'; mesh.frustumCulled = false; mesh.renderOrder = 1; mesh.matrixAutoUpdate = false; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh); // ilk karelerde görünür kalır: gölgelendiricisi oyun başlamadan derlenir
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  return {
    mesh, uniforms: U,
    /** i. ok: konum, birim ileri yön (eğimli), yüzey normali, doğum zamanı, yol üstündeki yeri. */
    put(i, x, y, z, fx, fy, fz, nx, ny, nz, born, s) {
      Z.set(fx, fy, fz).normalize(); Y.set(nx, ny, nz); X.crossVectors(Y, Z).normalize(); Y.crossVectors(Z, X); M.makeBasis(X, Y, Z).setPosition(x, y, z); mesh.setMatrixAt(i, M);
      mesh.instanceMatrix.needsUpdate = true; life.setXYZ(i, born, 1e9, s); life.needsUpdate = true;
    },
    kill(i, t) { if (life.getY(i) > t) { life.setY(i, t); life.needsUpdate = true; } },
    wipe() { life.array.fill(-9); life.needsUpdate = true; },
  };
}
