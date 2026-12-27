// tools/android/icon.svg -> uygulama simgesinin bütün boyları ve katmanları, açılış simgesi, mağaza simgesi, sekme simgesi.
// Kullanım: node tools/android/icons.mjs [yolda geçen söz]     (çıktılar depoya konur; yalnız çizim değişince çalıştırılır. Söz verilirse yalnız adında o geçenler: ios)
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ROOT } from '../build.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const RES = join(ROOT, 'android/app/src/main/res'), DENSITY = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const browser = await chromium.launch(), tab = await browser.newPage();

// --- Kaynak çizimin katmanları ---
await tab.setContent(readFileSync(join(ROOT, 'tools/android/icon.svg'), 'utf8'));
const [GROUND, ART, BLUE] = await tab.evaluate(() => {
  const html = q => document.querySelector(q).outerHTML;
  return [html('#zemin'), html('#merdiven') + html('#surucu'), document.querySelector('#zemin path').getAttribute('fill')];
});
const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">${body}</svg>`;

/** Android 13+ "temalı simge": açık renkler dolu, koyu kenar boşluk. */
function monochrome() {
  const tone = { '#fff': '#fff', '#ffffff': '#fff', '#ffc629': '#fff', '#ff5a36': '#000', '#1747a6': '#000', '#14202b': '#000' };
  const art = ART.replace(/#[0-9a-f]{6}\b|#[0-9a-f]{3}\b/gi, c => tone[c.toLowerCase()] ?? c);
  return svg(`<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="108" height="108">${art}</mask><rect width="108" height="108" fill="#fff" mask="url(#m)"/>`);
}

const rect = (inset, r, look) => `<rect x="${inset}" y="${inset}" width="${108 - 2 * inset}" height="${108 - 2 * inset}" rx="${r}" ${look}/>`;

/** Hazır kesilmiş simge. Ölçüler 108 birimlik tuvalde. r: köşe yarıçapı, pad: çevresindeki boşluk, zoom: resmin büyütmesi, full: köşeler kesilmez (mağaza keser), shadow: altına gölge. */
const plate = ({ r, pad = 0, zoom = 1.42, full, shadow }) => svg(`<defs><clipPath id="dis">${rect(pad, full ? 0 : r, '')}</clipPath></defs>${shadow ? rect(pad, r, 'fill="#0b1f4d" fill-opacity=".4" transform="translate(0 1.6)"') : ''}
    <g clip-path="url(#dis)">${GROUND}<g transform="translate(54 54) scale(${zoom}) translate(-54 -54)">${ART}</g></g>`);
/** Yuvarlak simge. */
const badge = ({ pad, ...o }) => plate({ r: 54 - pad, pad, ...o });

const jobs = [];
for (const [name, k] of Object.entries(DENSITY)) {
  const dir = join(RES, 'mipmap-' + name);
  jobs.push(
    // Android 8+: katmanlar (zemin aşağıda XML olarak yazılır)
    [join(dir, 'ic_launcher_foreground.png'), svg(ART), 108 * k],
    [join(dir, 'ic_launcher_monochrome.png'), monochrome(), 108 * k],
    // Android 7: hazır levha
    [join(dir, 'ic_launcher.png'), plate({ r: 20, pad: 5, zoom: 1.34, shadow: true }), 48 * k],
    [join(dir, 'ic_launcher_round.png'), badge({ pad: 4, zoom: 1.36, shadow: true }), 48 * k],
  );
}
// Açılış ekranı: Android 12+ 288 birimin ortasındaki 192'lik çemberi gösterir, yuvarlak tabela ona oturur
const splash = badge({ pad: 18.2, zoom: 1 });
for (const name of ['xhdpi', 'xxhdpi', 'xxxhdpi']) jobs.push([join(RES, 'drawable-' + name, 'splash_icon.png'), splash, 288 * DENSITY[name]]);
// Mağaza simgesi tam kare verilir, köşelerini Google Play yuvarlar
jobs.push([join(ROOT, 'magaza/icon-512.png'), plate({ r: 0, zoom: 1.45, full: true }), 512]);
jobs.push([join(ROOT, 'src/icon-64.png'), plate({ r: 20, zoom: 1.48 }), 64]);

// iPhone ve iPad: tek kare, köşelerini iOS keser, saydamlık istemez; açılış simgesi Android'dekinin aynısı
const IOS = join(ROOT, 'ios/JuniorFreeride/Assets.xcassets');
jobs.push([join(IOS, 'AppIcon.appiconset/icon.png'), plate({ r: 0, zoom: 1.4, full: true }), 1024]);
for (const k of [2, 3]) jobs.push([join(IOS, `Splash.imageset/splash@${k}x.png`), splash, 288 * k]);

try {
  for (const [file, art, size] of jobs.filter(([file]) => file.slice(ROOT.length).includes(process.argv[2] || ''))) {
    await tab.setViewportSize({ width: size, height: size });
    await tab.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${art}`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, await tab.screenshot({ omitBackground: !/store|AppIcon/.test(file) }));
  }
} finally { await browser.close(); }

writeFileSync(join(RES, 'drawable/ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>
<!-- tools/android/icons.mjs yazar; renk tools/android/icon.svg içindeki #zemin -->
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <solid android:color="${BLUE}" />
</shape>
`);
