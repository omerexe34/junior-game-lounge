// node altında (testler, komut satırı araçları) ikili dosya içe aktarma; tarayıcı paketindeki türlerle aynı davranır (tools/build.mjs LOADERS).
//   node --import ./tools/node-assets.mjs --test "tests/*.test.mjs"
// Böylece src/ içindeki `import veri from '../../assets/x.webp'` testlerde de aynı türü verir (.bin base64 yazısı, resim Uint8Array).
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOADERS } from './build.mjs';

registerHooks({
  load(url, context, next) {
    if (url.endsWith('?isci')) return { format: 'module', shortCircuit: true, source: "export default '';" }; // işçi kodu: node'da iş ana parçacıkta yapılır
    const kind = url.startsWith('file:') && LOADERS[extname(new URL(url).pathname)];
    if (!kind) return next(url, context);
    const data = readFileSync(fileURLToPath(url));
    const source = kind === 'text' ? JSON.stringify(data.toString('utf8')) : kind === 'base64' ? `'${data.toString('base64')}'` : `new Uint8Array(Buffer.from('${data.toString('base64')}', 'base64'))`;
    return { format: 'module', shortCircuit: true, source: `export default ${source};` };
  },
});
