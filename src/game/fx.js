import * as THREE from 'three';
/** Toz, çakıl, su sıçraması ve lastik izi. Tek Points + tek iz ağı. */
const DUST = { asphalt: '#b8b3aa', cobble: '#c9bda6', stone: '#d6c8ac', concrete: '#c9c5ba', tile: '#c98a68', wood: '#c9a878', dirt: '#b98a5c', trail: '#a9764a', grass: '#a8a468', gravel: '#c4b8a4', sand: '#ecd9ac', rock: '#b8ac9c', metal: '#b0b4b8', water: '#e6f6f7' };
export function createFx({ scene, renderer }) {
  const N = 260, pos = new Float32Array(N * 3).fill(-999), col = new Float32Array(N * 4), size = new Float32Array(N), vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), grav = new Float32Array(N), s0 = new Float32Array(N); let head = 0, acc = 0; const c = new THREE.Color();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4)); g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 600 }, uLight: { value: 1 } },
    vertexShader: 'attribute vec4 aCol;attribute float aSize;varying vec4 vC;uniform float uH;void main(){vC=aCol;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(180.,aSize*uH*projectionMatrix[1][1]/max(.1,-p.z)*.5);}',
    fragmentShader: 'varying vec4 vC;uniform float uLight;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.15,d)*vC.a;if(a<.01)discard;gl_FragColor=vec4(vC.rgb*uLight,a);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
  const put = (x, y, z, vx, vy, vz, color, a, s, t, gr) => { const i = head; head = (head + 1) % N; pos.set([x, y, z], i * 3); vel.set([vx, vy, vz], i * 3); c.set(color); col.set([c.r, c.g, c.b, a], i * 4); s0[i] = s; size[i] = s; life[i] = max[i] = t; grav[i] = gr; };
  const R = () => Math.random() - 0.5;
  // lastik izi: dönen halka tamponu
  const M = 220, tp = new Float32Array(M * 12), ta = new Float32Array(M * 4), ti = []; for (let i = 0; i < M; i++) ti.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('aA', new THREE.BufferAttribute(ta, 1)); tg.setIndex(ti);
  const tm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'attribute float aA;varying float v;void main(){v=aA;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;void main(){gl_FragColor=vec4(.05,.045,.04,v);}' });
  const trail = new THREE.Mesh(tg, tm); trail.frustumCulled = false; trail.renderOrder = 2; scene.add(trail); let th = 0, last = null;
  return {
    burst(p, mat, k) { const col0 = DUST[mat] || DUST.stone, n = Math.round(6 + k * 22); for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = 0.6 + Math.random() * 2.6 * k; put(p.x + R() * 0.5, p.y + 0.08, p.z + R() * 0.5, Math.cos(a) * v, 0.5 + Math.random() * 1.6 * k, Math.sin(a) * v, col0, 0.42, 0.35 + Math.random() * 0.5, 0.7 + Math.random() * 0.6, 1.2); } if (/dirt|trail|gravel|grass|sand/.test(mat)) for (let i = 0; i < n * 0.6; i++) put(p.x, p.y + 0.1, p.z, R() * 5 * k, 1.5 + Math.random() * 3 * k, R() * 5 * k, '#5b4028', 0.95, 0.05 + Math.random() * 0.05, 0.7, 12); },
    splash(p) { for (let i = 0; i < 60; i++) { const a = Math.random() * 6.28, v = Math.random() * 3; put(p.x + R(), 0.1, p.z + R(), Math.cos(a) * v, 2 + Math.random() * 5, Math.sin(a) * v, '#dff4f5', 0.8, 0.12 + Math.random() * 0.25, 1, 12); } },
    update(dt, P, light = 1) {
      m.uniforms.uH.value = renderer.domElement.height; m.uniforms.uLight.value = light;
      if (P.mode === 'ride' && P.grounded) {
        const loose = { dirt: 1, trail: 0.7, gravel: 1, sand: 1.4, grass: 0.35 }[P.mat] || 0; acc += dt * (loose * Math.max(0, P.speed - 4) * 2.2 + P.skid * 45); const sx = P.pos.x - Math.sin(P.yaw) * 0.6, sz = P.pos.z - Math.cos(P.yaw) * 0.6, sy = P.pos.y;
        while (acc > 1) { acc--; put(sx + R() * 0.15, sy + 0.05, sz + R() * 0.15, P.vel.x * 0.15 + R(), 0.5 + Math.random() * 0.7, P.vel.z * 0.15 + R(), DUST[P.mat] || DUST.stone, 0.26 + P.skid * 0.15, 0.3 + Math.random() * 0.35, 0.8 + Math.random() * 0.5, 0.4); }
        const need = P.skid > 0.25 || loose >= 0.7; if (need) { const nx = Math.cos(P.yaw) * 0.028, nz = -Math.sin(P.yaw) * 0.028; if (last && Math.hypot(last[0] - sx, last[2] - sz) > 0.22) { const a = Math.min(0.5, P.skid * 0.55 + loose * 0.14), y = sy + 0.03, ly = last[1]; if (Math.hypot(last[0] - sx, last[2] - sz) < 1.5) { tp.set([last[0] - nx, ly, last[2] - nz, last[0] + nx, ly, last[2] + nz, sx - nx, y, sz - nz, sx + nx, y, sz + nz], th * 12); ta.set([last[3], last[3], a, a], th * 4); th = (th + 1) % M; tg.attributes.position.needsUpdate = tg.attributes.aA.needsUpdate = true; } last = [sx, y, sz, a]; } else if (!last) last = [sx, sy + 0.03, sz, 0]; } else last = null;
      } else last = null;
      for (let i = 0; i < N; i++) { if (life[i] <= 0) continue; life[i] -= dt; const j = i * 3, k = Math.max(0, life[i] / max[i]); if (life[i] <= 0) { pos[j + 1] = -999; continue; } vel[j + 1] -= grav[i] * dt; const d = Math.exp(-(grav[i] > 5 ? 0.4 : 2.2) * dt); vel[j] *= d; vel[j + 2] *= d; pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt; size[i] = grav[i] > 5 ? s0[i] : s0[i] * (1 + (1 - k) * 2.4); if (k < 0.6) col[i * 4 + 3] *= Math.exp(-3.2 * dt); }
      g.attributes.position.needsUpdate = g.attributes.aCol.needsUpdate = g.attributes.aSize.needsUpdate = true;
    },
  };
}
