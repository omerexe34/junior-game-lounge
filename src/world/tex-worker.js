import { buildTextures, textureBuffers } from './tex-set.js';
// Ayrı iş parçacığı: istenen dokuları üretip gönderir (materials.js prepareTextures). Derlenirken yazı olarak pakete girer.
self.onmessage = e => { const r = buildTextures(e.data); self.postMessage(r, textureBuffers(r)); };
