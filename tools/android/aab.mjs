// Google Play'in istediği uygulama paketi (AAB): build-apk.mjs --aab kullanır.
// Google'ın anlattığı elle derleme yolu (developer.android.com/build/building-cmdline): aapt2'nin protobuf çıktısı "base" modülüne dizilir.
// Son adımdaki bundletool bu ortamda indirilemiyor; onun ekleyeceği iki küçük dosya (BundleConfig.pb, assets.pb) burada yazılır,
// denetledikleri de aşağıda denetlenir. Son sözü Play Console söyler: yüklerken paketi kendisi de denetler.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { entries } from './zip.mjs';

/** Paketin hangi bundletool kurallarına göre okunacağı. */
const BUNDLETOOL = '1.18.1';

/** Protobuf'un burada gereken tek biçimi: numaralı alan, içi metin ya da başka alanlar. */
const field = (number, body) => { const b = Buffer.from(body); if (b.length > 127) throw new Error('uzun alan'); return Buffer.concat([Buffer.from([number << 3 | 2, b.length]), b]); };
/** Zaten sıkışık veriler mağazanın ürettiği APK'da da açık durur: telefon onları bir kez daha açmakla uğraşmaz (build.gradle noCompress ile aynı). */
const CONFIG = Buffer.concat([field(1, field(2, BUNDLETOOL)), field(3, Buffer.concat(['**.bin', '**.webp'].map(glob => field(1, glob))))]); // BundleConfig { bundletool { version } compression { uncompressed_glob } }
const assetsTable = dirs => Buffer.concat(dirs.map(dir => field(1, Buffer.concat([field(1, dir), field(2, '')])))); // Assets { directory { path, targeting {} } }

/**
 * @param o.run komut çalıştırıcı  @param o.work ara dosya yolu  @param o.link aapt2 link'e APK'dakiyle aynı seçenekler (çıktı ve varlıklar hariç)
 * @param o.dex classes.dex  @param o.assets {yol: içerik}  @param o.key imza anahtarı  @param o.apk aynı derlemenin APK'sı (karşılaştırma için)
 */
export function makeBundle({ run, work, aapt2, link, dex, assets, key, apk, out }) {
  const proto = work('kaynak-proto.apk'), root = work('aab'), names = []; rmSync(root, { recursive: true, force: true });
  run(aapt2, ['link', '--proto-format', '--exclude-sources', '-o', proto, ...link]); // derleyen bilgisayarın dosya yolları pakete girmesin
  const put = (name, body) => { mkdirSync(dirname(join(root, name)), { recursive: true }); writeFileSync(join(root, name), body); names.push(name); };
  put('BundleConfig.pb', CONFIG);
  for (const [name, read] of entries(proto)) if (!name.endsWith('/')) put(name === 'AndroidManifest.xml' ? 'base/manifest/AndroidManifest.xml' : 'base/' + name, read());
  put('base/dex/classes.dex', dex);
  for (const [name, body] of Object.entries(assets)) put('base/assets/' + name, body);
  put('base/assets.pb', assetsTable([...new Set(Object.keys(assets).map(name => dirname('assets/' + name)))]));

  // Dosyalar tek tek verilir: klasör kaydı olan paketi bundletool geri çevirir
  const bare = work('imzasiz.aab'); rmSync(bare, { force: true }); run('jar', ['--create', '--no-manifest', '--file', bare, ...names.flatMap(name => ['-C', root, name])]);
  run('jarsigner', ['-keystore', key.file, '-storepass:env', 'JF_PASS', '-sigalg', 'SHA256withRSA', '-digestalg', 'SHA-256', '-signedjar', out, bare, key.alias], { env: { ...process.env, JF_PASS: key.pass } });
  check({ run, work, aapt2, apk, out, assets });
}

/** bundletool'un kuralları, bir de Play'in yapacağı dönüşüm: paketten çıkan uygulama APK ile aynı olmalı. */
function check({ run, work, aapt2, apk, out, assets }) {
  const all = entries(out), names = [...all.keys()], fail = text => { throw new Error('AAB: ' + text); };
  const odd = names.filter(name => !/^(BundleConfig\.pb|META-INF\/[\w.]+|base\/(manifest\/AndroidManifest\.xml|resources\.pb|assets\.pb|dex\/classes\d*\.dex|res\/[^/]+\/[^/]+|assets\/.+[^/]))$/.test(name));
  if (odd.length) fail('yerinde olmayan dosya: ' + odd.join(', '));
  for (const name of ['BundleConfig.pb', 'base/manifest/AndroidManifest.xml', 'base/resources.pb', 'base/dex/classes.dex', 'META-INF/MANIFEST.MF']) if (!all.has(name)) fail('eksik: ' + name);
  const listed = new Set(all.get('base/resources.pb')().toString('latin1').match(/res\/[\w-]+\/[\w.]+\.(xml|png|webp)/g)), held = names.filter(name => name.startsWith('base/res/')).map(name => name.slice(5));
  if (held.length !== listed.size || held.some(name => !listed.has(name))) fail(`kaynak tablosu ile dosyalar ayrı: ${listed.size} ≠ ${held.length}`);
  for (const [name, body] of Object.entries(assets)) if (!all.get('base/assets/' + name)?.().equals(body)) fail('varlık farklı: ' + name);

  const root = work('geri'), parts = []; rmSync(root, { recursive: true, force: true });
  for (const [name, read] of all) {
    const to = name === 'base/manifest/AndroidManifest.xml' ? 'AndroidManifest.xml' : /^base\/(res\/|resources\.pb)/.test(name) ? name.slice(5) : null; if (!to) continue;
    mkdirSync(dirname(join(root, to)), { recursive: true }); writeFileSync(join(root, to), read()); parts.push(to);
  }
  const back = work('geri-proto.apk'), made = work('geri.apk'); rmSync(back, { force: true }); run('jar', ['--create', '--no-manifest', '--file', back, ...parts.flatMap(name => ['-C', root, name])]);
  run(aapt2, ['convert', '--output-format', 'binary', '-o', made, back]);
  for (const what of [['badging'], ['resources'], ['xmltree', '--file', 'AndroidManifest.xml']]) {
    const [a, b] = [apk, made].map(file => run(aapt2, ['dump', what[0], file, ...what.slice(1)]).split('\n').map(line => line.trim()).filter(line => line && !/^(\(file\)|Binary APK|Package name)/.test(line)).sort().join('\n'));
    if (a !== b) { const B = new Set(b.split('\n')), A = new Set(a.split('\n')); fail(`${what[0]} APK'dan farklı: ` + [...a.split('\n').filter(l => !B.has(l)).slice(0, 3).map(l => '- ' + l), ...b.split('\n').filter(l => !A.has(l)).slice(0, 3).map(l => '+ ' + l)].join(' | ')); }
  }
  if (!/jar verified/.test(run('jarsigner', ['-verify', out]))) fail('imza doğrulanamadı');
}
