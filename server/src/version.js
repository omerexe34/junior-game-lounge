/* global __VERSION__ */
/** Paketlenirken yazılır (server/derle.mjs): tarih ve kaynağın özeti. */
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : 'dev';
