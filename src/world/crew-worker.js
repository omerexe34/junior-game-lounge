import { serve } from '../core/worker.js';
import { buildTerrainSet, terrainBuffers } from './terrain-set.js';
import { buildTextures, textureBuffers } from './tex-set.js';
import { weave, weaveBuffers } from './weave.js';
import { gatherKit, kitBuffers } from './kit-gather.js';
import { bakeContact, contactBuffers } from './contact-bake.js';
// Ayrı iş parçacığında çalışan dünya işleri (crew.js). Derlenirken yazı olarak pakete girer. Buradan ulaşılan dosyalar three'den yalnız core/three-math.js'tekileri kullanır; model arşivleri (.bin) işle birlikte gelir.
serve({ doku: [buildTextures, textureBuffers], arazi: [buildTerrainSet, terrainBuffers], yapi: [weave, weaveBuffers], esya: [gatherKit, kitBuffers], temas: [bakeContact, contactBuffers] });
