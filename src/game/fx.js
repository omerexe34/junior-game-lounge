import * as THREE from 'three';
import { clamp, sat } from '../core/math.js';
/** Toz, çakıl, ot, su, kıvılcım ve lastik izi. Tek Points + tek iz ağı: iki çizim çağrısı. */
const DUST = { asphalt: '#b3aea4', cobble: '#c9bda6', stone: '#d3c6ab', concrete: '#c6c2b7', tile: '#c08a6c', wood: '#c4a478', dirt: '#dcbc96', trail: '#d6b38c', grass: '#bdb584', gravel: '#d2c9b8', sand: '#e6d3a6', rock: '#b3a898', metal: '#a9adb0' };
/** Yüzeyin tozluluğu: taş ve asfalt az, toprak çok tozar. */
const LOOSE = { dirt: 1, trail: 0.7, gravel: 1, sand: 1.4, grass: 0.3, rock: 0.3, cobble: 0.16, stone: 0.12, wood: 0.05, tile: 0.1, asphalt: 0.05, concrete: 0.08 };
const PUFF = 0, GRIT = 1, SPARK = 2, DROP = 3, LEAF = 4;

export function createFx({ scene, renderer }) {
  const N = 420, pos = new Float32Array(N * 3).fill(-999), col = new Float32Array(N * 4), inf = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N), grav = new Float32Array(N), s0 = new Float32Array(N), a0 = new Float32Array(N), kind = new Uint8Array(N), floor = new Float32Array(N); let head = 0, acc = 0, live = 0; const c = new THREE.Color(), palette = {};
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4)); g.setAttribute('aInf', new THREE.BufferAttribute(inf, 3)); // aInf: boy (m), tür, dönüş
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 600 }, uLight: { value: 1 } },
    vertexShader: `attribute vec4 aCol;attribute vec3 aInf;varying vec4 vC;varying vec3 vK;uniform float uH;
void main(){vC=aCol;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;float px=aInf.x*uH*projectionMatrix[1][1]/max(.1,-p.z)*.5;
gl_PointSize=clamp(px,aInf.y>.5?1.6:1.,uH*.22);if(aInf.y<.5)vC.a*=smoothstep(.5,1.9,-p.z);vK=vec3(aInf.y,cos(aInf.z),sin(aInf.z));}`,
    // Toz öbeği: üç kaydırılmış yuvarlağın birleşimi; kenarı düzensiz, üstü aydınlık
    fragmentShader: `varying vec4 vC;varying vec3 vK;uniform float uLight;
float ball(vec2 q,vec2 o,float r){return 1.-smoothstep(r*.1,r,length(q-o));}
void main(){vec2 q=gl_PointCoord*2.-1.;vec2 r=vec2(q.x*vK.y-q.y*vK.z,q.x*vK.z+q.y*vK.y);float a;vec3 k=vC.rgb;
if(vK.x<.5){a=max(max(ball(r,vec2(-.28,.1),.62),ball(r,vec2(.3,.18),.56)),ball(r,vec2(.05,-.3),.6));a*=a*.6+.4;k*=1.18-.22*q.y;k*=uLight;}
else if(vK.x<1.5){a=step(max(abs(r.x),abs(r.y)*1.4),.72);k*=uLight*(1.-.35*step(0.,r.x+r.y));}
else if(vK.x<2.5){a=1.-smoothstep(.1,1.,length(q));k=mix(k,vec3(1.,.95,.75),1.-smoothstep(.1,.6,length(q)))*1.8;}
else if(vK.x<3.5){a=1.-smoothstep(.55,1.,length(q));k*=uLight*(1.35-.5*smoothstep(0.,.5,length(q+vec2(.25,.3))));}
else{a=step(abs(r.x)*3.2+abs(r.y),1.);k*=uLight;}
a*=vC.a;if(a<.012)discard;gl_FragColor=vec4(k,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const pts = new THREE.Points(g, m); pts.name = 'toz'; pts.frustumCulled = false; pts.renderOrder = 5; pts.visible = false; scene.add(pts);
  /** tür, konum, hız, renk, saydamlık, boy, ömür, yerçekimi; fy: sekeceği zemin kotu */
  const put = (k, x, y, z, vx, vy, vz, color, a, s, t, gr, fy = -1e3) => {
    const i = head, j = i * 3, q = i * 4; head = (head + 1) % N; pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; vel[j] = vx; vel[j + 1] = vy; vel[j + 2] = vz;
    const p = palette[color] || (palette[color] = c.set(color).toArray()), v = k === SPARK ? 1 : 0.86 + Math.random() * 0.26; col[q] = p[0] * v; col[q + 1] = p[1] * v; col[q + 2] = p[2] * v; col[q + 3] = k ? a : 0; a0[i] = a; s0[i] = s; inf[j] = s; inf[j + 1] = k; inf[j + 2] = Math.random() * 6.28; life[i] = max[i] = t; grav[i] = gr; kind[i] = k; floor[i] = fy; live = Math.max(live, 1);
  };
  const R = () => Math.random() - 0.5, dust = mat => DUST[mat] || DUST.stone;
  const puff = (x, y, z, vx, vy, vz, mat, k = 1) => put(PUFF, x, y, z, vx, vy, vz, dust(mat), Math.min(0.62, (0.36 + Math.random() * 0.2) * k), (0.1 + Math.random() * 0.13) * (1 + (LOOSE[mat] || 0) * 0.8), 0.55 + Math.random() * 0.6, 0.15);
  const chips = (x, y, z, n, v, mat) => { const soft = mat === 'grass', dirt = LOOSE[mat] >= 0.7; for (let i = 0; i < n; i++) soft ? put(LEAF, x + R() * 0.2, y + 0.05, z + R() * 0.2, R() * v, 0.8 + Math.random() * v * 0.7, R() * v, Math.random() < 0.5 ? '#7f8a3a' : '#a89c4e', 0.95, 0.035 + Math.random() * 0.03, 0.7, 7, y) : put(GRIT, x + R() * 0.2, y + 0.05, z + R() * 0.2, R() * v, 0.7 + Math.random() * v * 0.6, R() * v, dirt ? (Math.random() < 0.5 ? '#6b4a2e' : '#8a6642') : dust(mat), 0.95, 0.018 + Math.random() * (dirt ? 0.035 : 0.018), 0.6 + Math.random() * 0.3, 12, y); };

  // Lastik izi: dönen halka tamponu; eskiyen iz solar
  const M = 260, tp = new Float32Array(M * 12), ta = new Float32Array(M * 4), ti = []; for (let i = 0; i < M; i++) ti.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setAttribute('aA', new THREE.BufferAttribute(ta, 1)); tg.setIndex(ti);
  const tm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'attribute float aA;varying float v;varying float e;void main(){v=aA;e=mod(float(gl_VertexID),2.)*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;varying float e;void main(){gl_FragColor=vec4(.05,.045,.04,v*(1.-smoothstep(.45,1.,abs(e))));}' });
  const trail = new THREE.Mesh(tg, tm); trail.name = 'iz'; trail.frustumCulled = false; trail.renderOrder = 2; scene.add(trail); let th = 0, fade = 0, has = false; const last = { on: false, x: 0, y: 0, z: 0, a: 0 };
  function mark(P, x, y, z, a) {
    if (!last.on) { last.on = true; last.x = x; last.y = y; last.z = z; last.a = 0; return; }
    const d = Math.hypot(last.x - x, last.z - z); if (d < 0.2) return; if (d < 1.5 && Math.abs(last.y - y) < 0.8) {
      const nx = (z - last.z) / d * 0.03, nz = -(x - last.x) / d * 0.03, o = th * 12, q = th * 4; tp[o] = last.x - nx; tp[o + 1] = last.y; tp[o + 2] = last.z - nz; tp[o + 3] = last.x + nx; tp[o + 4] = last.y; tp[o + 5] = last.z + nz; tp[o + 6] = x - nx; tp[o + 7] = y; tp[o + 8] = z - nz; tp[o + 9] = x + nx; tp[o + 10] = y; tp[o + 11] = z + nz;
      ta[q] = ta[q + 1] = last.a; ta[q + 2] = ta[q + 3] = a; th = (th + 1) % M; tg.attributes.position.needsUpdate = tg.attributes.aA.needsUpdate = true; has = true;
    } last.x = x; last.y = y; last.z = z; last.a = a;
  }
  let stairT = 0, wasAir = false;
  const api = {
    /** İniş ya da düşme tozu: yerden yana süzülen küçük öbekler. k 0..1 sertlik, yaw verilirse iki tekerin altından çıkar. */
    burst(p, mat, k, P = null) {
      const loose = LOOSE[mat] ?? 0.1, n = Math.round(7 + k * 14 + loose * 16 * k), fx = P ? Math.sin(P.yaw) * 0.55 : 0, fz = P ? Math.cos(P.yaw) * 0.55 : 0, vx = P ? P.vel.x * 0.12 : 0, vz = P ? P.vel.z * 0.12 : 0;
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = 0.5 + Math.random() * (0.9 + k * 1.3), e = i & 1 ? 1 : -1; puff(p.x + fx * e + Math.cos(a) * 0.1, p.y + 0.05, p.z + fz * e + Math.sin(a) * 0.1, Math.cos(a) * v + vx, 0.12 + Math.random() * 0.45 * (0.5 + k), Math.sin(a) * v + vz, mat, 0.75 + loose * 0.5); }
      chips(p.x - fx, p.y, p.z - fz, Math.round(k * (4 + loose * 14)), 1.6 + k * 2.4, mat);
    },
    splash(p, k = 1) { for (let i = 0; i < 70 * k; i++) { const a = Math.random() * 6.28, v = Math.random() * 3 * k; put(DROP, p.x + R() * k, Math.max(0.05, p.y), p.z + R() * k, Math.cos(a) * v, (1.6 + Math.random() * 5) * k, Math.sin(a) * v, '#dff4f5', 0.75, 0.03 + Math.random() * 0.08 * k, 1, 11); } for (let i = 0; i < 14 * k; i++) put(PUFF, p.x + R(), 0.15, p.z + R(), R() * 2, 1 + Math.random() * 1.5, R() * 2, '#eefafa', 0.3, 0.3, 0.9, 2); },
    /** Duvara/taşa sürten metal ve kask: teğet yönde saçılan kıvılcım + sıva tozu. */
    sparks(x, y, z, nx, nz, vx, vy, vz, n = 8, mat = 'stone') { for (let i = 0; i < n; i++) put(SPARK, x + R() * 0.08, y + R() * 0.1, z + R() * 0.08, vx * (0.3 + Math.random() * 0.5) + nx * (0.4 + Math.random()) + R(), vy * 0.3 + Math.random() * 1.6, vz * (0.3 + Math.random() * 0.5) + nz * (0.4 + Math.random()) + R(), Math.random() < 0.6 ? '#ffb04a' : '#ff7a22', 1, 0.036 + Math.random() * 0.03, 0.18 + Math.random() * 0.3, 10); for (let i = 0; i < n * 0.4; i++) puff(x, y, z, nx * 0.6 + vx * 0.1 + R() * 0.4, R() * 0.4, nz * 0.6 + vz * 0.1 + R() * 0.4, mat, 0.9); },
    /** Kaza sürüklenmesi: leğen noktası p, hız v; full: sert kask kıvılcım çıkarır. */
    scrape(p, v, mat, hard, dt) { const sp = Math.hypot(v.x, v.z); if (sp < 1.2 || Math.random() > dt * sp * 9) return; puff(p.x + R() * 0.4, p.y, p.z + R() * 0.4, v.x * 0.2 + R(), 0.3, v.z * 0.2 + R(), mat, 1.1); if (hard && sp > 2.5 && /asphalt|cobble|stone|concrete|rock|metal/.test(mat)) api.sparks(p.x, p.y + 0.05, p.z, 0, 0, v.x, 0.5, v.z, 3, mat); },
    update(dt, P, light = 1) {
      m.uniforms.uH.value = renderer.domElement.height; m.uniforms.uLight.value = light;
      if (P.mode === 'ride' && P.grounded) {
        const loose = LOOSE[P.mat] || 0.08, av = Math.abs(P.speed), sx = P.pos.x - Math.sin(P.yaw) * 0.58, sz = P.pos.z - Math.cos(P.yaw) * 0.58, sy = P.pos.y - Math.sin(P.pitch) * 0.58, wet = P.pos.y < 0.55 && P.mat === 'sand';
        acc += dt * ((loose > 0.25 ? loose : 0) * Math.max(0, av - 3) * 7 + P.skid * (30 + loose * 50)); if (acc > 14) acc = 14;
        while (acc > 1) { acc--; if (wet) put(DROP, sx, sy + 0.05, sz, P.vel.x * 0.2 + R() * 1.6, 1 + Math.random() * 1.4, P.vel.z * 0.2 + R() * 1.6, '#dff4f5', 0.7, 0.03 + Math.random() * 0.04, 0.6, 11); else puff(sx + R() * 0.1, sy + 0.04, sz + R() * 0.1, P.vel.x * 0.3 + R() * 0.8, 0.25 + Math.random() * 0.55, P.vel.z * 0.3 + R() * 0.8, P.mat, 0.7 + P.skid * 0.5 + loose * 0.3); if (!wet && (loose >= 0.3 || P.skid > 0.5) && Math.random() < 0.3) chips(sx, sy, sz, 1, 1.2 + av * 0.18, P.mat); }
        if (P.onStairs && av > 4.5) { stairT += dt * av; if (stairT > 1.5) { stairT = 0; puff(sx, sy + 0.05, sz, P.vel.x * 0.12 + R() * 0.5, 0.2, P.vel.z * 0.12 + R() * 0.5, P.mat, 0.7); if (Math.random() < 0.5) chips(sx, sy, sz, 1, 1.6, P.mat); } }
        if (P.skid > 0.22 || (loose >= 0.7 && av > 2)) mark(P, sx, sy + 0.022, sz, Math.min(0.55, P.skid * 0.5 + (loose >= 0.7 ? loose * 0.13 : 0))); else last.on = false; wasAir = false;
      } else { last.on = false; if (P.mode === 'ride' && !wasAir && P.airborne) { wasAir = true; if (P.airTime < 0.2) for (let i = 0; i < 3; i++) puff(P.from.x + R() * 0.3, P.from.y + 0.04, P.from.z + R() * 0.3, R() * 0.8, 0.2, R() * 0.8, P.mat, 0.7); } }
      if (has && (fade += dt) > 0.5) { fade = 0; let any = false; for (let i = 0; i < ta.length; i++) if (ta[i] > 0.004) { ta[i] *= 0.975; any = true; } else ta[i] = 0; tg.attributes.aA.needsUpdate = true; has = any; } trail.visible = has;
      if (!live) { pts.visible = false; return; } live = 0;
      for (let i = 0; i < N; i++) {
        if (life[i] <= 0) continue; life[i] -= dt; const j = i * 3; if (life[i] <= 0) { pos[j + 1] = -999; continue; } live++;
        const k = life[i] / max[i], K = kind[i], drag = Math.exp(-(K === PUFF ? 3 : K === LEAF ? 1.8 : 0.4) * dt); vel[j] *= drag; vel[j + 2] *= drag; vel[j + 1] = (vel[j + 1] - grav[i] * dt) * (K === PUFF ? drag : 1); pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        if (K && pos[j + 1] < floor[i] + 0.01) { pos[j + 1] = floor[i] + 0.01; vel[j + 1] *= -0.35; vel[j] *= 0.5; vel[j + 2] *= 0.5; }
        if (K === PUFF) { const e = 1 - k; inf[j] = s0[i] * (1 + 2.6 * Math.sqrt(e)); col[i * 4 + 3] = a0[i] * sat(e * 9) * k * (0.4 + 0.6 * k); inf[j + 2] += dt * 0.5; } else { col[i * 4 + 3] = a0[i] * clamp(k * 3, 0, 1); if (K === LEAF) inf[j + 2] += dt * 9; }
      }
      pts.visible = live > 0; g.attributes.position.needsUpdate = g.attributes.aCol.needsUpdate = g.attributes.aInf.needsUpdate = true;
    },
  };
  return api;
}
