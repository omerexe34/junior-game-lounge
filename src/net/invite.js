import { httpOf, typedServer } from './config.js';

/**
 * Odaya davet: https://SUNUCU/k/KOD. Sayfa (server/src/pages.js) Android'de oyunu juniorfreeride://k/KOD?s=SUNUCU ile açar. Bağlantı sunucuyu da taşır: oyunu yeni kuran arkadaş doğru yere düşer.
 * Kodsuz juniorfreeride://k/?s=SUNUCU sunucunun ön sayfasındaki düğmedir: oda yok, yalnız adres.
 */
export const inviteLink = (address, code) => `${httpOf(address)}/k/${code}`;
/** Bağlantı ya da içinde bağlantı geçen söz -> { code, server } ya da null. */
export function readInvite(text) {
  const s = String(text ?? '').slice(0, 2000), own = /juniorfreeride:\/\/k\/([a-z]{5})?\/?\?s=([^&#\s]+)/i.exec(s), web = own ? null : /(https?:\/\/[^\s/]+)\/k\/([a-z]{5})(?![a-z])/i.exec(s); if (!own && !web) return null;
  let host; try { host = own ? decodeURIComponent(own[2]) : web[1]; } catch { return null; } const server = typedServer(host); return server ? { code: ((own ? own[1] : web[2]) || '').toUpperCase(), server } : null;
}
