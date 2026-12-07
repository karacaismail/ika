/* Nöbetçi ile panelin ortak parçası. Nöbetçi sunucuda 7/24 çalışır ve panelin kurallarını kullanır.
   Paket, panelin nöbetçiye gönderdiği kayıttır: kurallar, ayarlar ve coin sınırları. */
import { exportLive } from './live-store.js';

export function nobetPaketi(E, s, base) {
  const l = exportLive(s, base);
  return { rules: E.exportRules(s), live: { params: l.params, paramsVersion: l.paramsVersion, caps: l.caps } };
}
/* Paketin imzası. Panel ile nöbetçi aynı paketi tutuyor mu diye bu sayıya bakılır. */
export function imza(paket) {
  const t = JSON.stringify(paket); let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return h.toString(36) + '-' + t.length;
}
