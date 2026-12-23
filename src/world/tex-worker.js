import { serve } from '../core/worker.js';
import { buildTextures, textureBuffers } from './tex-set.js';
// Ayrı iş parçacığı: istenen dokuları üretip gönderir (materials.js prepareTextures). Derlenirken yazı olarak pakete girer.
serve(buildTextures, textureBuffers);
