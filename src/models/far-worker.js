import { finish } from '../core/slice.js';
import { serve } from '../core/worker.js';
import { boil } from './far-soup.js';
// Ayrı iş parçacığında: yeni gelen sürücünün ağını sadeleştirme (far-model.js hireFar). Derlenirken yazı olarak pakete girer.
serve({ ag: [work => finish(boil(work)), r => [r.pos.buffer, r.N.buffer, r.U.buffer, r.S.buffer, r.A.buffer, r.tint.buffer, ...r.levels.map(l => l.I.buffer)]] });
