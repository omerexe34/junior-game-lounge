// İşçi paketinde (tools/build.mjs workers) 'three' adının yerine bu dosya geçer: yalnız matematik sınıfları. Kütüphanenin tamamı işçiye 250 KB, bunlar 45 KB ekler.
export { Color } from '../../node_modules/three/src/math/Color.js';
export { Euler } from '../../node_modules/three/src/math/Euler.js';
export { Matrix3 } from '../../node_modules/three/src/math/Matrix3.js';
export { Matrix4 } from '../../node_modules/three/src/math/Matrix4.js';
export { Quaternion } from '../../node_modules/three/src/math/Quaternion.js';
export { Vector2 } from '../../node_modules/three/src/math/Vector2.js';
export { Vector3 } from '../../node_modules/three/src/math/Vector3.js';
export { ShapeUtils } from '../../node_modules/three/src/extras/ShapeUtils.js';
