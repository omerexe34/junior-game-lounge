// tools/android/icon.svg -> uygulama simgesinin bütün boyları ve katmanları, açılış simgesi, mağaza simgesi, sekme simgesi.
// Kullanım: node tools/android/icons.mjs        (çıktılar depoya konur; yalnız çizim değişince çalıştırılır)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ROOT } from '../build.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const RES = join(ROOT, 'android/app/src/main/res'), DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const browser = await chromium.launch(), tab = await browser.newPage();

// --- Kaynak çizimin katmanları ---
await tab.setContent(readFileSync(join(ROOT, 'tools/android/icon.svg'), 'utf8'));
const [DEFS, GROUND, ART, STOPS] = await tab.evaluate(() => {
  const html = q => document.querySelector(q).outerHTML;
  return [html('defs'), html('#zemin'), html('#merdiven') + html('#surucu'), [...document.querySelectorAll('stop')].map(s => s.getAttribute('stop-color'))];
});
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">${DEFS}${body}</svg>`;

/** Android 13+ "temalı simge": açık renkler dolu, tabela mavisi ve cam boşluk; uzak kol ve bacak yarı saydam. */
function monochrome() {
  const tone = { '#fbf7ee': '#fff', '#ffc629': '#fff', '#c8502b': '#fff', '#d9960f': '#777', '#1747a6': '#000', '#14202b': '#000' };
  const art = ART.replace(/#[0-9a-f]{6}/gi, c => tone[c.toLowerCase()] ?? c);
  return svg(`<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="108" height="108">${art}</mask><rect width="108" height="108" fill="#fff" mask="url(#m)"/>`);
}

const rect = (inset, r, look) => `<rect x="${inset}" y="${inset}" width="${108 - 2 * inset}" height="${108 - 2 * inset}" rx="${r}" ${look}/>`;
const screw = (x, y, r = 1.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#dfe3e6"/>`
  + `<path d="M${x - r * 0.62} ${y + r * 0.5} ${x + r * 0.62} ${y - r * 0.5}" stroke="#5f6d78" stroke-width="${r * 0.42}"/>`;

/**
 * Emaye levha: ince beyaz kontur, köşe vidaları, hafif parlaklık. Ölçüler 108 birimlik tuvalde.
 * r: köşe yarıçapı, pad: levhanın çevresindeki boşluk, line: konturun kenara uzaklığı, zoom: resmin büyütmesi.
 * full: köşeler kesilmez (mağaza keser), flat: düz mavi zemin, shadow: altına gölge.
 */
function plate({ r, pad = 0, line = 4.6, width = 2.2, zoom = 1.3, screws = true, full, flat, shadow }) {
  const inner = pad + line, innerR = Math.max(0, r - line), s = inner + innerR * 0.3 + 4.2, far = 108 - s;
  return svg(`<defs><clipPath id="dis">${rect(pad, full ? 0 : r, '')}</clipPath><clipPath id="ic">${rect(inner, innerR, '')}</clipPath>
    <linearGradient id="parlak" x1="0" y1="0" x2=".45" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/>
    <stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    ${shadow ? rect(pad, r, 'fill="#0b1f4d" fill-opacity=".4" transform="translate(0 1.6)"') : ''}
    <g clip-path="url(#dis)">${flat ? rect(0, 0, 'fill="#1747a6"') : GROUND}
      <g clip-path="url(#ic)"><g transform="translate(54 54) scale(${zoom}) translate(-54.4 -54.6)">${ART}</g></g>
      ${flat ? '' : rect(0, 0, 'fill="url(#parlak)"')}</g>
    ${rect(inner, innerR, `fill="none" stroke="#fbf7ee" stroke-width="${width}"`)}
    ${screws ? screw(s, s) + screw(far, s) + screw(s, far) + screw(far, far) : ''}`);
}
/** Yuvarlak tabela. */
const badge = ({ pad, ...o }) => plate({ r: 54 - pad, pad, screws: false, ...o });

const jobs = [];
for (const [name, k] of Object.entries(DENSITY)) {
  const dir = join(RES, 'mipmap-' + name), small = k < 2;
  jobs.push(
    // Android 8+: katmanlar (zemin aşağıda XML olarak yazılır)
    [join(dir, 'ic_launcher_foreground.png'), svg(ART), 108 * k],
    [join(dir, 'ic_launcher_monochrome.png'), monochrome(), 108 * k],
    // Android 7: hazır levha
    [join(dir, 'ic_launcher.png'), plate({ r: 20, pad: 5, line: 5, width: small ? 2.8 : 2.2, zoom: 1.24, screws: !small, shadow: true }), 48 * k],
    [join(dir, 'ic_launcher_round.png'), badge({ pad: 4, width: small ? 2.8 : 2.4, zoom: 1.16, shadow: true }), 48 * k],
  );
}
// Açılış ekranı: Android 12+ 288 birimin ortasındaki 192'lik çemberi gösterir, yuvarlak tabela ona oturur
const splash = badge({ pad: 18.2, line: 1.2, width: 1.7, zoom: 0.94, flat: true });
for (const name of ['xhdpi', 'xxhdpi']) jobs.push([join(RES, 'drawable-' + name, 'splash_icon.png'), splash, 288 * DENSITY[name]]);
// Mağaza simgesi tam kare verilir, köşelerini Google Play yuvarlar (boyun %30'u): kontur o yuvarlağa eş merkezli
jobs.push([join(ROOT, 'android/store/icon-512.png'), plate({ r: 108 * 0.3, line: 5.4, width: 2.1, zoom: 1.34, full: true }), 512]);
jobs.push([join(ROOT, 'src/icon-64.png'), plate({ r: 20, line: 5, width: 3.2, zoom: 1.34, screws: false, flat: true }), 64]);

try {
  for (const [file, art, size] of jobs) {
    await tab.setViewportSize({ width: size, height: size });
    await tab.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${art}`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, await tab.screenshot({ omitBackground: !file.includes('store') }));
  }
} finally { await browser.close(); }

writeFileSync(join(RES, 'drawable/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>
<!-- tools/android/icons.mjs yazar; renkler tools/android/icon.svg içindeki #emaye geçişinden -->
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <gradient
        android:type="radial"
        android:centerX="0.36"
        android:centerY="0.24"
        android:gradientRadius="88%p"
        android:startColor="${STOPS[0]}"
        android:centerColor="${STOPS[1]}"
        android:endColor="${STOPS[2]}" />
</shape>
`);
console.log(jobs.length + 1, 'dosya yazıldı');
