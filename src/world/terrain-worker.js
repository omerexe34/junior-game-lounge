import { serve } from '../core/worker.js';
import { buildTerrainSet, terrainBuffers } from './terrain-set.js';
// Ayrı iş parçacığı: telefon arazisini örer (lite-terrain.js). Derlenirken yazı olarak pakete girer.
serve(buildTerrainSet, terrainBuffers);
