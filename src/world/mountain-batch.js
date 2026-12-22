import { Batch } from './batch.js';
/** Dağ geometrisi seyrektir: 64 m yerine geniş parçalar çizim çağrısını azaltır. range: bkz. Batch. */
export class WideBatch extends Batch { constructor(cell = 96, range = Infinity) { super(cell, range); } }
