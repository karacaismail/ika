/* Üst şeritteki arama. Sayfa, coin ve kural bulur. Sonuç bir bağlantıdır. */
import { OTHER_PAGES } from '../diger/pages.js';

const kucuk = t => String(t == null ? '' : t).toLocaleLowerCase('tr');

/* Sonuç listesi: önce sayfalar, sonra coinler, sonra kurallar. En çok sekiz sonuç döner. */
export function araSonuc(model, q) {
  const { s, Y, E } = model;
  const k = kucuk(q).trim(); if (!k) return [];
  const var_ = (...t) => t.some(x => kucuk(x).includes(k));
  const pages = [...Y.TABS, ...OTHER_PAGES].filter(([, t]) => var_(t)).map(([key, t]) => ({ href: '#' + key, title: t, kind: 'Sayfa' }));
  const coins = (s.coins || []).filter(c => var_(c.id, c.name)).map(c => ({ href: '#coin/' + encodeURIComponent(c.id), title: c.name + ' (' + c.id + ')', kind: 'Coin' }));
  const rules = E.allRules(s).filter(r => var_(r.id, r.name)).map(r => ({ href: '#kural/' + encodeURIComponent(r.id), title: r.id + ' ' + r.name, kind: 'Kural' }));
  return [...pages, ...coins, ...rules].slice(0, 8);
}
