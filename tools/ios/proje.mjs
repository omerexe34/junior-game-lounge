// ios/JuniorFreeride klasöründeki dosyalardan Xcode projesini yazar: ios/Stepdown.xcodeproj. Mac istemez. Dosya eklenince ya da silinince bir daha çalıştırılır (tests/ios-kabuk.test.mjs söyler).
// Kullanım: node tools/ios/proje.mjs
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const IOS = join(dirname(fileURLToPath(import.meta.url)), '../../ios'), FOLDER = 'JuniorFreeride', NAME = 'Stepdown';
const TYPES = { swift: 'sourcecode.swift', js: 'sourcecode.javascript', plist: 'text.plist.xml', xcprivacy: 'text.xml', xcassets: 'folder.assetcatalog', strings: 'text.plist.strings', xcconfig: 'text.xcconfig' };
/** Kimlik addan gelir: yeniden yazılan proje aynı kalır. */
const id = what => createHash('sha1').update(NAME + what).digest('hex').slice(0, 24).toUpperCase();
const q = v => (Array.isArray(v) ? `(${v.map(q).join(', ')})` : typeof v === 'object' ? `{ ${Object.entries(v).map(([k, x]) => `${q(k)} = ${q(x)};`).join(' ')} }` : /^[\w./]+$/.test(v) ? String(v) : `"${String(v).replace(/"/g, '\\"')}"`);

/** Ortak ayarlar; sürüm numarası ve takım Ayar.xcconfig'ten gelir. */
const COMMON = {
  ALWAYS_SEARCH_USER_PATHS: 'NO', CLANG_ENABLE_MODULES: 'YES', ENABLE_USER_SCRIPT_SANDBOXING: 'YES', GCC_NO_COMMON_BLOCKS: 'YES', IPHONEOS_DEPLOYMENT_TARGET: '15.0', LOCALIZATION_PREFERS_STRING_CATALOGS: 'NO', SDKROOT: 'iphoneos',
  SWIFT_VERSION: '5.0', TARGETED_DEVICE_FAMILY: '1,2',
};
const TARGET = {
  ASSETCATALOG_COMPILER_APPICON_NAME: 'AppIcon', CODE_SIGN_STYLE: 'Automatic', GENERATE_INFOPLIST_FILE: 'NO', INFOPLIST_FILE: `${FOLDER}/Info.plist`, LD_RUNPATH_SEARCH_PATHS: ['$(inherited)', '@executable_path/Frameworks'],
  PRODUCT_BUNDLE_IDENTIFIER: 'com.juniorfreeride.game', PRODUCT_NAME: NAME, SUPPORTED_PLATFORMS: 'iphoneos iphonesimulator', SUPPORTS_MACCATALYST: 'NO', SUPPORTS_MAC_DESIGNED_FOR_IPHONE_IPAD: 'NO', SUPPORTS_XR_DESIGNED_FOR_IPHONE_IPAD: 'NO',
};
const KINDS = {
  Debug: { DEBUG_INFORMATION_FORMAT: 'dwarf', ENABLE_TESTABILITY: 'YES', GCC_OPTIMIZATION_LEVEL: '0', ONLY_ACTIVE_ARCH: 'YES', SWIFT_ACTIVE_COMPILATION_CONDITIONS: 'DEBUG', SWIFT_OPTIMIZATION_LEVEL: '-Onone' },
  Release: { DEBUG_INFORMATION_FORMAT: 'dwarf-with-dsym', ENABLE_NS_ASSERTIONS: 'NO', SWIFT_COMPILATION_MODE: 'wholemodule', SWIFT_OPTIMIZATION_LEVEL: '-O', VALIDATE_PRODUCT: 'YES' },
};

/** Projenin yazısı ve şeması. names: ios/JuniorFreeride içindekiler; langs: *.lproj klasörlerinin dilleri, tables: içlerindeki .strings adları. */
export function project(root = IOS) {
  const names = readdirSync(join(root, FOLDER)).filter(n => !n.startsWith('.')).sort(), langs = names.filter(n => n.endsWith('.lproj')).map(n => n.slice(0, -6)), tables = readdirSync(join(root, FOLDER, 'en.lproj')).filter(n => n.endsWith('.strings')).sort(), files = names.filter(n => !n.endsWith('.lproj'));
  const objects = {}, add = (key, isa, fields) => { (objects[isa] ||= []).push([id(key), key.replace(/^\w+:/, ''), fields]); return id(key); }, ext = n => n.split('.').pop();
  for (const n of files) if (!TYPES[ext(n)]) throw new Error('türü bilinmeyen dosya: ' + n);
  const ref = (n, fields = {}) => add('dosya:' + n, 'PBXFileReference', { lastKnownFileType: TYPES[ext(n)], path: n, sourceTree: '<group>', ...fields }), built = n => add('derle:' + n, 'PBXBuildFile', { fileRef: id('dosya:' + n) });
  for (const n of files) ref(n);
  for (const t of tables) { for (const l of langs) ref(`${l}.lproj/${t}`, { name: l }); add('dosya:' + t, 'PBXVariantGroup', { children: langs.map(l => id(`dosya:${l}.lproj/${t}`)), name: t, sourceTree: '<group>' }); }
  ref('Ayar.xcconfig'); add('dosya:www', 'PBXFileReference', { lastKnownFileType: 'folder', name: 'www', path: '../www', sourceTree: '<group>' }); // oyunun kendisi (npm run ios): klasör olduğu gibi girer
  add('dosya:app', 'PBXFileReference', { explicitFileType: 'wrapper.application', includeInIndex: 0, path: NAME + '.app', sourceTree: 'BUILT_PRODUCTS_DIR' });
  const phase = (isa, list) => add('adım:' + isa, isa, { buildActionMask: 2147483647, files: list.map(built), runOnlyForDeploymentPostprocessing: 0 });
  const phases = [phase('PBXSourcesBuildPhase', files.filter(n => ext(n) === 'swift')), phase('PBXFrameworksBuildPhase', []), phase('PBXResourcesBuildPhase', [...files.filter(n => !['swift', 'plist'].includes(ext(n))), ...tables, 'www'])];
  add('grup:kaynak', 'PBXGroup', { children: [...files, ...tables].map(n => id('dosya:' + n)), path: FOLDER, sourceTree: '<group>' });
  add('grup:urun', 'PBXGroup', { children: [id('dosya:app')], name: 'Products', sourceTree: '<group>' });
  add('grup:kök', 'PBXGroup', { children: [id('grup:kaynak'), id('dosya:www'), id('dosya:Ayar.xcconfig'), id('grup:urun')], sourceTree: '<group>' });
  const list = (key, settings, base) => add('liste:' + key, 'XCConfigurationList', { buildConfigurations: Object.keys(KINDS).map(k => add(`ayar:${key}${k}`, 'XCBuildConfiguration', { ...(base && { baseConfigurationReference: id('dosya:Ayar.xcconfig') }), buildSettings: settings(k), name: k })), defaultConfigurationIsVisible: 0, defaultConfigurationName: 'Release' });
  add('hedef:' + NAME, 'PBXNativeTarget', { buildConfigurationList: list('hedef', () => TARGET), buildPhases: phases, buildRules: [], dependencies: [], name: NAME, productName: NAME, productReference: id('dosya:app'), productType: 'com.apple.product-type.application' });
  const main = add('proje', 'PBXProject', {
    attributes: { BuildIndependentTargetsInParallel: 1, LastSwiftUpdateCheck: 2600, LastUpgradeCheck: 2600, TargetAttributes: { [id('hedef:' + NAME)]: { CreatedOnToolsVersion: '26.0' } } }, buildConfigurationList: list('proje', k => ({ ...COMMON, ...KINDS[k] }), true),
    compatibilityVersion: 'Xcode 14.0', developmentRegion: 'en', hasScannedForEncodings: 0, knownRegions: [...langs, 'Base'], mainGroup: id('grup:kök'), productRefGroup: id('grup:urun'), projectDirPath: '', projectRoot: '', targets: [id('hedef:' + NAME)],
  });
  const body = Object.keys(objects).sort().map(isa => `\n/* Begin ${isa} section */\n${objects[isa].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([key, , fields]) => `\t\t${key} = ${q({ isa, ...fields })};\n`).join('')}/* End ${isa} section */\n`).join('');
  const target = `<BuildableReference BuildableIdentifier="primary" BlueprintIdentifier="${id('hedef:' + NAME)}" BuildableName="${NAME}.app" BlueprintName="${NAME}" ReferencedContainer="container:${NAME}.xcodeproj"/>`;
  return {
    'project.pbxproj': `// !$*UTF8*$!\n{\n\tarchiveVersion = 1;\n\tclasses = {};\n\tobjectVersion = 56;\n\tobjects = {\n${body}\t};\n\trootObject = ${main};\n}\n`,
    [`xcshareddata/xcschemes/${NAME}.xcscheme`]: `<?xml version="1.0" encoding="UTF-8"?>
<Scheme LastUpgradeVersion="2600" version="1.7">
   <BuildAction parallelizeBuildables="YES" buildImplicitDependencies="YES">
      <BuildActionEntries><BuildActionEntry buildForTesting="YES" buildForRunning="YES" buildForProfiling="YES" buildForArchiving="YES" buildForAnalyzing="YES">${target}</BuildActionEntry></BuildActionEntries>
   </BuildAction>
   <LaunchAction buildConfiguration="Debug" selectedDebuggerIdentifier="Xcode.DebuggerFoundation.Debugger.LLDB" selectedLauncherIdentifier="Xcode.DebuggerFoundation.Launcher.LLDB" launchStyle="0" useCustomWorkingDirectory="NO" ignoresPersistentStateOnLaunch="NO" debugDocumentVersioning="YES" debugServiceExtension="internal" allowLocationSimulation="NO">
      <BuildableProductRunnable runnableDebuggingMode="0">${target}</BuildableProductRunnable>
   </LaunchAction>
   <ProfileAction buildConfiguration="Release" shouldUseLaunchSchemeArgsEnv="YES" savedToolIdentifier="" useCustomWorkingDirectory="NO" debugDocumentVersioning="YES"><BuildableProductRunnable runnableDebuggingMode="0">${target}</BuildableProductRunnable></ProfileAction>
   <AnalyzeAction buildConfiguration="Debug"/>
   <ArchiveAction buildConfiguration="Release" revealArchiveInOrganizer="YES"/>
</Scheme>
`,
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) for (const [name, text] of Object.entries(project())) { const at = join(IOS, NAME + '.xcodeproj', name); mkdirSync(dirname(at), { recursive: true }); writeFileSync(at, text); console.log(at); }
