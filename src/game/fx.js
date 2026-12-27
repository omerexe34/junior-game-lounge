import * as THREE from 'three';
import { clamp, sat } from '../core/math.js';
import { accent, countBeats } from './stair-beat.js';
/**
 * Toz, çakıl, ot, su, kıvılcım ve lastik izi. Tek Points + tek iz ağı: iki çizim çağrısı.
 * Toz kendi zemininden açıktır: aynı renkte olan toz telefonda hiç görünmez.
 */
const DUST = { asphalt: '#c3beb3', cobble: '#e9dfc9', stone: '#eee4cf', concrete: '#e2ddd0', tile: '#dca98c', wood: '#d8bb90', dirt: '#e2c39d', trail: '#dcbb94', grass: '#c9c290', gravel: '#e0d8c8', sand: '#eedcb2', rock: '#cbc1b1', metal: '#bcc0c3', basamak: '#c4b699' }; // basamak: beyaz merdivende bir ton koyu, boyalı merdivende açık okunur; kahverengisi leke gibi duruyordu
/** Yüzeyin tozluluğu: taş ve asfalt az, toprak çok tozar. */
const LOOSE = { dirt: 1, trail: 0.7, gravel: 1, sand: 1.4, grass: 0.3, rock: 0.3, cobble: 0.16, stone: 0.12, wood: 0.05, tile: 0.1, asphalt: 0.05, concrete: 0.08 };
const PUFF = 0, GRIT = 1, SPARK = 2, DROP = 3, LEAF = 4, RING = 5, REAR = 0.4; // REAR: arka teker basamağa vuruştan bu kadar vuruş sonra basar (audio/stairs.js ve avatar.js ile aynı)
/** Çayırda tekerin savurduğu yaprak ve saman. */
const MEADOW = ['#8fb043', '#b4c25a', '#dccb7c', '#7d9a3a', '#cdb862'];

/** Çizim kaydı: x y z, renk ve saydamlık, boy (m), tür, dönüş. Hareket kaydı: hız, ömür, en uzun ömür, çekim, ilk boy, ilk saydamlık, zemin. */
const W = 10, Q = 9, X = 0, COL = 3, ALPHA = 6, SIZE = 7, KIND = 8, SPIN = 9, LIFE = 3, MAX = 4, GRAV = 5, SIZE0 = 6, ALPHA0 = 7, FLOOR = 8;
/** Yük kademesi (0..2): en çok tane ve üretim payı. */
const CROWD = [140, 260, 420], SHARE = [0.4, 0.7, 1];

export function createFx({ scene, renderer, ground = null }) {
  const N = CROWD[2], A = new Float32Array(N * W), V = new Float32Array(N * Q), c = new THREE.Color(), vp = new THREE.Vector4(), palette = {}; let n = 0, oldest = 0, cap = N, share = 1, acc = 0;
  const g = new THREE.BufferGeometry(), data = new THREE.InterleavedBuffer(A, W).setUsage(THREE.DynamicDrawUsage), sent = { start: 0, count: 0 }; for (const [k, size, at] of [['position', 3, X], ['aCol', 4, COL], ['aInf', 3, SIZE]]) g.setAttribute(k, new THREE.InterleavedBufferAttribute(data, size, at));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 600 }, uLight: { value: 1 } },
    vertexShader: `attribute vec4 aCol;attribute vec3 aInf;varying vec4 vC;varying vec3 vK;uniform float uH;
void main(){vC=aCol;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;float px=aInf.x*uH*projectionMatrix[1][1]/max(.1,-p.z)*.5;
gl_PointSize=clamp(px,aInf.y>.5?1.6:1.,uH*.18);if(aInf.y<.5){vC.a*=smoothstep(.5,1.9,-p.z);
vec4 q=projectionMatrix*vec4(p.xy,p.z+min(aInf.x*1.1,-p.z*.35),1.);gl_Position.z=q.z/q.w*gl_Position.w;} // toz kendi boyu kadar öne alınır: yere cetvelle kesilmiş gibi bitmez
vK=vec3(aInf.y,cos(aInf.z),sin(aInf.z));}`,
    // Toz öbeği: üç kaydırılmış yuvarlağın birleşimi; kenarı düzensiz, üstü aydınlık
    fragmentShader: `varying vec4 vC;varying vec3 vK;uniform float uLight;
float ball(vec2 q,vec2 o,float r){return 1.-smoothstep(r*.1,r,length(q-o));}
void main(){vec2 q=gl_PointCoord*2.-1.;vec2 r=vec2(q.x*vK.y-q.y*vK.z,q.x*vK.z+q.y*vK.y);float a;vec3 k=vC.rgb;
if(vK.x<.5){a=max(max(ball(r,vec2(-.28,.1),.62),ball(r,vec2(.3,.18),.56)),ball(r,vec2(.05,-.3),.6));a*=a*.6+.4;k*=1.18-.22*q.y;k*=uLight;}
else if(vK.x<1.5){float l=length(vec2(r.x*.86+.16*abs(r.y),r.y*1.15));a=1.-smoothstep(.62,.86,l);k*=uLight*(1.12-.5*smoothstep(-.5,.7,r.x*.5+q.y*.8));} // çakıl: köşeleri yenmiş, altı gölgede
else if(vK.x<2.5){a=1.-smoothstep(.1,1.,length(q));k=mix(k,vec3(1.,.95,.75),1.-smoothstep(.1,.6,length(q)))*1.8;}
else if(vK.x<3.5){float l=length(vec2(q.x*(1.75-.55*q.y),q.y));a=(1.-smoothstep(.3,.95,l))*(.55+.45*smoothstep(.6,.1,l));k*=uLight*1.12;} // su damlası: boyuna uzar, ortası parlar; yuvarlak ve gölgeli olunca sabun köpüğü gibi dururdu
else if(vK.x<4.5){a=step(abs(r.x)*3.2+abs(r.y),1.);k*=uLight;}
else{float l=length(vec2(q.x,q.y*2.6));a=smoothstep(.55,.8,l)*(1.-smoothstep(.85,1.,l));k*=uLight;} // damlanın yerdeki halkası: yana yatık
a*=vC.a;if(a<.012)discard;gl_FragColor=vec4(k,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const pts = new THREE.Points(g, m); pts.name = 'toz'; pts.frustumCulled = false; pts.renderOrder = 5; pts.visible = false; scene.add(pts);
  /** tür, konum, hız, renk, saydamlık, boy, ömür, yerçekimi; fy: sekeceği zemin kotu. Yaşayanlar dizinin başında sıkışık durur; yer yoksa eskisinin yerine geçer. */
  const put = (k, x, y, z, vx, vy, vz, color, a, s, t, gr, fy = -1e3) => {
    if (n >= cap) oldest = (oldest + 1) % cap; const i = n < cap ? n++ : oldest, j = i * W, q = i * Q, p = palette[color] || (palette[color] = c.set(color).toArray()), v = k === SPARK ? 1 : 0.86 + Math.random() * 0.26;
    A[j] = x; A[j + 1] = y; A[j + 2] = z; A[j + COL] = p[0] * v; A[j + COL + 1] = p[1] * v; A[j + COL + 2] = p[2] * v; A[j + ALPHA] = k ? a : 0; A[j + SIZE] = s; A[j + KIND] = k; A[j + SPIN] = Math.random() * 6.28;
    V[q] = vx; V[q + 1] = vy; V[q + 2] = vz; V[q + LIFE] = V[q + MAX] = t; V[q + GRAV] = gr; V[q + SIZE0] = s; V[q + ALPHA0] = a; V[q + FLOOR] = fy;
  };
  /** Öleni sondakiyle değiştirir. */
  const drop = i => { const l = --n; if (i === l) return; for (let q = 0; q < W; q++) A[i * W + q] = A[l * W + q]; for (let q = 0; q < Q; q++) V[i * Q + q] = V[l * Q + q]; };
  const R = () => Math.random() - 0.5, dust = mat => DUST[mat] || DUST.stone;
  /** k: koyuluk, size: boy payı, life: ömür payı. */
  const puff = (x, y, z, vx, vy, vz, mat, k = 1, size = 1, life = 1) => put(PUFF, x, y, z, vx, vy, vz, dust(mat), Math.min(0.66, (0.36 + Math.random() * 0.2) * k), (0.1 + Math.random() * 0.13) * (1 + (LOOSE[mat] || 0) * 0.8) * size, (0.55 + Math.random() * 0.6) * life, 0.15);
  const chips = (x, y, z, n, v, mat, ux = 0, uz = 0) => { n = Math.ceil(n * share); const soft = mat === 'grass', dirt = LOOSE[mat] >= 0.7; for (let i = 0; i < n; i++) soft ? put(LEAF, x + R() * 0.2, y + 0.05, z + R() * 0.2, R() * v + ux, 0.8 + Math.random() * v * 0.7, R() * v + uz, MEADOW[Math.random() * 5 | 0], 0.95, 0.06 + Math.random() * 0.05, 0.75, 6, y) : put(GRIT, x + R() * 0.2, y + 0.05, z + R() * 0.2, R() * v + ux, 0.7 + Math.random() * v * 0.6, R() * v + uz, dirt ? (Math.random() < 0.5 ? '#6b4a2e' : '#8a6642') : mat === 'basamak' ? '#8f7f66' : dust(mat), 0.95, 0.015 + Math.random() ** 2 * (dirt ? 0.036 : 0.02), 0.6 + Math.random() * 0.3, 12, y); };

  // Lastik izi: dönen halka tamponu; eskiyen iz solar
  const M = 260, tp = new Float32Array(M * 12), ta = new Float32Array(M * 4), ti = []; for (let i = 0; i < M; i++) ti.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3);
  const tg = new THREE.BufferGeometry(), tpos = new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage), tink = new THREE.BufferAttribute(ta, 1).setUsage(THREE.DynamicDrawUsage); tg.setAttribute('position', tpos); tg.setAttribute('aA', tink); tg.setIndex(ti);
  /** Yalnız değişen dörtgeni yollar; önceki henüz çizilmediyse aralık genişler. */
  const range = [{ start: 0, count: 0 }, { start: 0, count: 0 }], touch = (a, r, from, count) => { if (a.updateRanges.length) { const end = Math.max(r.start + r.count, from + count); r.start = Math.min(r.start, from); r.count = end - r.start; } else { r.start = from; r.count = count; a.updateRanges.push(r); } a.needsUpdate = true; };
  const tm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'attribute float aA;varying float v;varying float e;void main(){v=aA;e=mod(float(gl_VertexID),2.)*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying float v;varying float e;void main(){gl_FragColor=vec4(.05,.045,.04,v*(1.-smoothstep(.45,1.,abs(e))));}' });
  const trail = new THREE.Mesh(tg, tm); trail.name = 'iz'; trail.frustumCulled = false; trail.renderOrder = 2; scene.add(trail); let th = 0, fade = 0, has = false; const last = { on: false, x: 0, y: 0, z: 0, a: 0 };
  function mark(P, x, y, z, a) {
    if (!last.on) { last.on = true; last.x = x; last.y = y; last.z = z; last.a = 0; return; }
    const d = Math.sqrt((last.x - x) ** 2 + (last.z - z) ** 2); if (d < 0.2) return; if (d < 1.5 && Math.abs(last.y - y) < 0.8) {
      const nx = (z - last.z) / d * 0.03, nz = -(x - last.x) / d * 0.03, o = th * 12, q = th * 4; tp[o] = last.x - nx; tp[o + 1] = last.y; tp[o + 2] = last.z - nz; tp[o + 3] = last.x + nx; tp[o + 4] = last.y; tp[o + 5] = last.z + nz; tp[o + 6] = x - nx; tp[o + 7] = y; tp[o + 8] = z - nz; tp[o + 9] = x + nx; tp[o + 10] = y; tp[o + 11] = z + nz;
      ta[q] = ta[q + 1] = last.a; ta[q + 2] = ta[q + 3] = a; th = (th + 1) % M; touch(tpos, range[0], o, 12); touch(tink, range[1], q, 4); has = true;
    } last.x = x; last.y = y; last.z = z; last.a = a;
  }
  let beat = -2, bits = 0, wasAir = false, drops = 0, spray = 0; // beat: tozu kalkmış son ortak basamak vuruşu
  /** İz ve parça, yolun kaplamasının üstünde durur (Ground.cover). */
  const above = (x, y, z) => (ground ? y + ground.cover(x, z, y) : y);
  const api = {
    /**
     * İniş, düşme, sıçrama tozu. k 0..1 çarpma hızının payı; P verilirse iki tekerin altından, halka hâlinde yere yakın yayılır: halkanın hızı ve boyu darbenin enerjisiyle büyür (impact.js'in ölçeği), sert inişte ortadan ayrıca kabarır.
     * Bisikletin hızından pay alır, kamera yanından geçene dek göz önünde kalır. Temiz taş ve asfalt toprak kadar tozmaz.
     */
    burst(p, mat, k, P = null) {
      const loose = LOOSE[mat] ?? 0.1, clean = 0.72 + 0.28 * sat(loose / 0.6); k = Math.min(1.15, 2.1 * Math.pow(k, 1.6)); const n = Math.max(7, Math.round((8 + k * 13 + loose * 7 * k) * share)), fx = P ? Math.sin(P.yaw) * 0.55 : 0, fz = P ? Math.cos(P.yaw) * 0.55 : 0, vx = P ? P.vel.x * 0.32 : 0, vz = P ? P.vel.z * 0.32 : 0, y = above(p.x, p.y, p.z) + 0.05, o = Math.random() * 6.283;
      for (let i = 0; i < n; i++) { const a = o + (i + R() * 0.6) / n * 6.283, v = (1.3 + 3.4 * k) * (0.82 + Math.random() * 0.36), e = i & 1 ? 1 : -1, c = Math.cos(a), q = Math.sin(a); puff(p.x + fx * e + c * 0.16, y, p.z + fz * e + q * 0.16, c * v + vx, 0.1 + Math.random() * 0.3 * (0.5 + k), q * v + vz, mat, (1.05 + k * 0.55 - loose * 0.15) * clean, 0.75 + 0.62 * k, 0.5 + 0.38 * k); }
      if (k > 0.45) for (let i = Math.round((k - 0.3) * 8 * share); i > 0; i--) puff(p.x - fx * Math.random() + R() * 0.3, y, p.z - fz * Math.random() + R() * 0.3, R() * 1.2 + vx, 0.6 + Math.random() * 0.9 * k, R() * 1.2 + vz, mat, 0.9 + loose * 0.3, 1.1 + 0.3 * k, 0.8);
      chips(p.x - fx, y - 0.05, p.z - fz, Math.round(k * (6 + loose * 12)), 1.8 + k * 2.6, mat, vx, vz);
    },
    /** Suya giriş: dışa açılan taç, ortada yükselen sütun, yüzeyde yayılan köpük halkası. */
    splash(p, k = 1) {
      const y = Math.max(0.05, p.y), n = Math.round(64 * k * share), f = Math.round((7 + 6 * k) * (0.5 + share * 0.5));
      for (let i = 0; i < n; i++) { const a = i / n * 6.283 * 5, crown = i % 3 < 2, v = crown ? (1.5 + Math.random() * 0.9) * k : Math.random() * 0.8 * k, r = crown ? 0.5 * k : 0.2; put(DROP, p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r, Math.cos(a) * v, (crown ? 2.6 + Math.random() * 1.6 : 3.4 + Math.random() * 3) * Math.sqrt(k), Math.sin(a) * v, i & 1 ? '#f4fcfc' : '#cdeef0', 0.95, 0.03 + Math.random() ** 2 * 0.085 * k, 0.9 + Math.random() * 0.4, 10, 0); }
      for (let i = 0; i < f; i++) { const a = (i + R() * 0.5) / f * 6.283, v = 2.1 * k; put(PUFF, p.x + Math.cos(a) * 0.4 * k, y + 0.06, p.z + Math.sin(a) * 0.4 * k, Math.cos(a) * v, 0.25 + Math.random() * 0.5, Math.sin(a) * v, '#f2fbfb', 0.6, 0.24 + 0.14 * k, 0.85, 1); }
      for (let i = 0; i < 4 * k; i++) put(PUFF, p.x + R() * 0.6, y + 0.2, p.z + R() * 0.6, R(), 2 + Math.random() * 1.8 * k, R(), '#f2fbfb', 0.42, 0.3 * k, 0.7, 4);
    },
    /** Duvara/taşa sürten metal ve kask: teğet yönde saçılan kıvılcım + sıva tozu. */
    /** Kırılan bisikletin kıymıkları: boya ve karbon parçacıkları. */
    shards(x, y, z, vx, vz, n) { for (let i = 0; i < n; i++) put(GRIT, x + R() * 0.12, y + R() * 0.12, z + R() * 0.12, vx * (0.5 + Math.random() * 0.8) + R() * 2.4, 1.4 + Math.random() * 2.6, vz * (0.5 + Math.random() * 0.8) + R() * 2.4, i % 3 ? '#17181b' : '#c9ccd0', 1, 0.035 + Math.random() * 0.04, 0.9 + Math.random() * 0.4, 10, y - 1.2); },
    sparks(x, y, z, nx, nz, vx, vy, vz, n = 8, mat = 'stone') { for (let i = 0; i < n; i++) put(SPARK, x + R() * 0.08, y + R() * 0.1, z + R() * 0.08, vx * (0.3 + Math.random() * 0.5) + nx * (0.4 + Math.random()) + R(), vy * 0.3 + Math.random() * 1.6, vz * (0.3 + Math.random() * 0.5) + nz * (0.4 + Math.random()) + R(), Math.random() < 0.6 ? '#ffb04a' : '#ff7a22', 1, 0.036 + Math.random() * 0.03, 0.18 + Math.random() * 0.3, 10); for (let i = 0; i < n * 0.4; i++) puff(x, y, z, nx * 0.6 + vx * 0.1 + R() * 0.4, R() * 0.4, nz * 0.6 + vz * 0.1 + R() * 0.4, mat, 0.9); },
    /** Kaza sürüklenmesi: leğen noktası p, hız v; full: sert kask kıvılcım çıkarır. */
    scrape(p, v, mat, hard, dt) { const sp = Math.sqrt(v.x * v.x + v.z * v.z); if (sp < 1.2 || Math.random() > dt * sp * 9) return; puff(p.x + R() * 0.4, p.y, p.z + R() * 0.4, v.x * 0.2 + R(), 0.3, v.z * 0.2 + R(), mat, 1.1); if (hard && sp > 2.5 && /asphalt|cobble|stone|concrete|rock|metal/.test(mat)) api.sparks(p.x, p.y + 0.05, p.z, 0, 0, v.x, 0.5, v.z, 3, mat); },
    /** Yağmurun yere vuruşu: kameranın önündeki yerde küçük halka ve sıçrayan damla, sürücünün kaskında ve omzunda kırpıntı. k: yağış, eye ve ahead: kameranın yeri ve yatay bakışı. */
    rain(dt, k, eye, ahead, P) {
      drops += dt * k * 70 * share; if (drops > 6) drops = 6; while (drops > 1) {
        drops--; const d = 1.5 + 8 * Math.random(), w = R() * (2 + d), x = eye.x + ahead.x * d + ahead.z * w, z = eye.z + ahead.z * d - ahead.x * w, y = ground.height(x, z, eye.y + 0.5); if (y > eye.y - 0.4 || y < eye.y - 9) continue; const top = above(x, y, z) + 0.015;
        put(RING, x, top, z, 0, 0, 0, '#dfe8ec', 0.5, 0.05 + Math.random() * 0.05, 0.3, 0); if (Math.random() < 0.4) put(DROP, x, top, z, R() * 0.9, 0.9 + Math.random() * 0.8, R() * 0.9, '#dfe8ec', 0.6, 0.014 + Math.random() * 0.01, 0.24, 11, top - 0.02);
      }
      if (Math.random() < dt * k * 14 * share) put(DROP, P.pos.x + R() * 0.3, P.pos.y + 1.5 + R() * 0.2, P.pos.z + R() * 0.3, P.vel.x + R(), P.vel.y + 0.8, P.vel.z + R(), '#dfe8ec', 0.55, 0.014, 0.2, 9);
    },
    update(dt, P, light = 1) {
      m.uniforms.uH.value = renderer.getCurrentViewport ? renderer.getCurrentViewport(vp).w : renderer.domElement.height; m.uniforms.uLight.value = light;
      if (P.mode === 'ride' && P.grounded) {
        const soak = P.wet || 0, soil = LOOSE[P.mat] || 0.08, loose = soil * (1 - soak) /* ıslak toprak tozmaz, sıçrar */, av = Math.abs(P.speed), head = P.yaw + (P.slip || 0), arm = P.stoppie?.on ? -0.42 : 0.58 /* yere değen teker: ön tekerin üstünde öndeki */, sx = P.pos.x - Math.sin(head) * arm, sz = P.pos.z - Math.cos(head) * arm, sy = above(sx, ground ? ground.height(sx, sz, P.pos.y + 0.5) : P.pos.y, sz) /* süspansiyon çökünce bisikletin konumu zeminin altına iner */, wet = P.pos.y < 0.55 && P.mat === 'sand';
        // Tekerin kaldırdığı toz: gevşek zeminde hızla sıklaşır, büyür ve yana açılır
        const fast = sat((av - 3) / 9), side = (0.7 + fast) * 0.8; acc += dt * ((loose > 0.25 ? loose : 0) * Math.max(0, av - 3) * 6 + P.skid * (30 + loose * 50)) * share; if (acc > 14) acc = 14;
        while (acc > 1) { acc--; if (wet) put(DROP, sx, sy + 0.05, sz, P.vel.x * 0.2 + R() * 1.6, 1 + Math.random() * 1.4, P.vel.z * 0.2 + R() * 1.6, '#dff4f5', 0.7, 0.03 + Math.random() * 0.04, 0.6, 11); else if (soak < 0.4) puff(sx + R() * 0.1, sy + 0.04, sz + R() * 0.1, P.vel.x * 0.3 + R() * side, 0.25 + Math.random() * (0.4 + 0.5 * fast), P.vel.z * 0.3 + R() * side, P.mat, 0.6 + P.skid * 0.5 + loose * 0.25 + fast * 0.2, 0.85 + 0.45 * fast, 0.8 + 0.2 * fast); if (!wet && (loose >= 0.3 || P.skid > 0.5) && Math.random() < 0.3) chips(sx, sy, sz, 1, 1.2 + av * 0.18, P.mat); }
        // Islak yol: iki tekerden kalkan ince su, arkada yelpaze; toprakta çamur parçaları
        if (soak > 0.05 && av > 2.5 && (spray = Math.min(8, spray + dt * soak * (av - 2.5) * 5.5 * share)) > 1) while (spray > 1) {
          spray--; const mud = soil >= 0.7 || P.mat === 'grass', back = Math.random() < 0.75, bx = back ? sx : P.pos.x + Math.sin(P.yaw) * 0.6, bz = back ? sz : P.pos.z + Math.cos(P.yaw) * 0.6, up = (0.7 + Math.random() * 1.5) * (0.4 + fast), kx = P.vel.x * (0.45 + 0.3 * Math.random()) + R() * 0.9, kz = P.vel.z * (0.45 + 0.3 * Math.random()) + R() * 0.9;
          if (mud && Math.random() < 0.6) put(GRIT, bx, sy + 0.05, bz, kx, up * 1.2, kz, Math.random() < 0.5 ? '#3d2a1b' : '#5a4029', 0.95, 0.014 + Math.random() * 0.026, 0.5, 11, sy); else if (Math.random() < 0.3) put(PUFF, bx, sy + 0.06, bz, kx, up * 0.35, kz, mud ? '#a58f78' : '#dbe4e8', 0.2 + 0.12 * fast, 0.1 + 0.08 * fast, 0.4, 1); else put(DROP, bx, sy + 0.05, bz, kx, up, kz, '#e2ebef', 0.6, 0.013 + Math.random() * 0.02, 0.4, 11, sy);
        }
        // Hızın savurduğu parça: çayırda ot ve yaprak, taşta tek tük kum tanesi
        if (av > 4 && !P.onStairs && !wet && (bits += dt * (P.mat === 'grass' ? 4 + 1.6 * av : loose < 0.25 ? Math.max(0, av - 6) * 0.6 : 0) * (0.4 + 0.6 * share)) > 1) { bits = Math.min(bits - 1, 2); chips(sx, sy, sz, 1, 1 + av * 0.14, P.mat, P.vel.x * 0.35, P.vel.z * 0.35); }
        // Basamak: arka teker her ortak vuruşta bir toz öbeği ve iki üç taş kırıntısı sıçratır; ses, takırtı ve toz aynı anda
        const S = P.stair; if (S?.on && P.onStairs && av > 2.5) {
          countBeats(S, av); if (beat < -1) beat = S.last; if (S.last !== beat && S.step - S.last >= REAR * S.every) {
            beat = S.last; const k = sat((av - 2) / 8) * accent(beat + 7.3), ux = P.vel.x * 0.3, uz = P.vel.z * 0.3, c = Math.cos(P.yaw), q = -Math.sin(P.yaw); for (let e = -1; e < 2; e += 2) if (soak < 0.4) puff(sx + c * e * 0.06, sy + 0.05, sz + q * e * 0.06, c * e * (0.7 + 0.6 * k) + ux + R() * 0.4, 0.25 + Math.random() * 0.35, q * e * (0.7 + 0.6 * k) + uz + R() * 0.4, 'basamak', 1.3 + 0.3 * k, 1.05 + 0.3 * k, 0.62);
            chips(sx, sy, sz, 2 + Math.random() * 2 * k, 1.5 + k, 'basamak', ux, uz);
          }
        } else beat = -2;
        if (P.skid > 0.22 || (soil >= 0.7 && av > 2)) mark(P, sx, sy + 0.022, sz, Math.min(0.55, P.skid * 0.5 * (1 - 0.5 * soak) + (soil >= 0.7 ? soil * (0.13 + 0.2 * soak) : 0))); else last.on = false; wasAir = false;
      } else { last.on = false; beat = -2; if (P.mode === 'ride' && !wasAir && P.airborne) { wasAir = true; if (P.airTime < 0.2) for (let i = 0; i < 3; i++) puff(P.from.x + R() * 0.3, P.from.y + 0.04, P.from.z + R() * 0.3, R() * 0.8, 0.2, R() * 0.8, P.mat, 0.7); } }
      if (has && (fade += dt) > 0.5) { fade = 0; let any = false; for (let i = 0; i < ta.length; i++) if (ta[i] > 0.004) { ta[i] *= 0.975; any = true; } else ta[i] = 0; touch(tink, range[1], 0, ta.length); has = any; } trail.visible = has;
      const puffDrag = Math.exp(-3 * dt), leafDrag = Math.exp(-1.8 * dt), gritDrag = Math.exp(-0.4 * dt);
      for (let i = 0; i < n; i++) {
        const q = i * Q, j = i * W; if ((V[q + LIFE] -= dt) <= 0) { drop(i--); continue; }
        const k = V[q + LIFE] / V[q + MAX], K = A[j + KIND], drag = K === PUFF ? puffDrag : K === LEAF ? leafDrag : gritDrag; V[q] *= drag; V[q + 2] *= drag; V[q + 1] = (V[q + 1] - V[q + GRAV] * dt) * (K === PUFF ? drag : 1); A[j] += V[q] * dt; A[j + 1] += V[q + 1] * dt; A[j + 2] += V[q + 2] * dt;
        if (K && A[j + 1] < V[q + FLOOR] + 0.01) { A[j + 1] = V[q + FLOOR] + 0.01; V[q + 1] *= -0.35; V[q] *= 0.5; V[q + 2] *= 0.5; }
        if (K === RING) { A[j + SIZE] = V[q + SIZE0] * (1 + 2.2 * (1 - k)); A[j + ALPHA] = V[q + ALPHA0] * k; } else if (K === PUFF) { const e = 1 - k; A[j + SIZE] = V[q + SIZE0] * (1 + 2.6 * Math.sqrt(e)); A[j + ALPHA] = V[q + ALPHA0] * sat(e * 9) * k * (0.4 + 0.6 * k); A[j + SPIN] += dt * 0.5; } else { A[j + ALPHA] = V[q + ALPHA0] * clamp(k * 3, 0, 1); if (K === LEAF) A[j + SPIN] += dt * 9; }
      }
      pts.visible = n > 0; if (!n) return; g.setDrawRange(0, n); sent.count = n * W; data.updateRanges.length = 0; data.updateRanges.push(sent); data.needsUpdate = true;
    },
    /** Yük azaltma: 2 tam, 1 seyrek, 0 en az. */
    setDetail(k) { const i = clamp(Math.round(k), 0, 2); cap = CROWD[i]; share = SHARE[i]; n = Math.min(n, cap); },
  };
  return api;
}
