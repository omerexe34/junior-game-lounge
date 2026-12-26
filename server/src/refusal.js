/** Geri çevrilen istek. Oyuncuya söz değil kod gider (docs/ONLINE.md, "Nedenler"); oyun onu kendi dilinde söyler. more yanıta eklenir. */
export class Refusal extends Error { constructor(code, status = 400, more = null) { super(code); this.status = status; this.more = more; } }
export const refuse = (code, status, more) => { throw new Refusal(code, status, more); };
