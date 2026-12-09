/* Arayüz simgeleri. Simge yalnız süstür. Ekran okuyucu simgeyi okumaz. */
import { raw } from '../core/html.js';

const PATHS = {
  ara: '<circle cx="9" cy="9" r="5.5"/><path d="m13 13 4 4"/>',
  liste: '<path d="M7 5h10M7 10h10M7 15h10"/><circle cx="3.5" cy="5" r=".8"/><circle cx="3.5" cy="10" r=".8"/><circle cx="3.5" cy="15" r=".8"/>',
  kutu: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>',
  grafik: '<path d="M3 17h14"/><path d="M5.5 14V9M10 14V4M14.5 14v-7"/>',
  ozet: '<path d="M3 10.5 10 4l7 6.5"/><path d="M5 9v7h10V9"/>',
  durum: '<path d="M2.5 10h3.5l2-5 3.5 10 2-5h4"/>',
  vakalar: '<path d="M5 3h7l3 3v11H5z"/><path d="M10 8v4M10 14.5h.01"/>',
  kararlar: '<circle cx="10" cy="10" r="7"/><path d="m7 10 2 2 4-4"/>',
  coinler: '<circle cx="10" cy="10" r="7"/><path d="M8 6.5h3a1.75 1.75 0 010 3.5H8h3.5a1.75 1.75 0 010 3.5H8zM9.5 5v1.5M9.5 13.5V15"/>',
  kurallar: '<path d="M4 5h12M4 10h12M4 15h7"/>',
  diger: '<circle cx="5" cy="10" r="1.2"/><circle cx="10" cy="10" r="1.2"/><circle cx="15" cy="10" r="1.2"/>',
  baglanti: '<path d="M8 12a3 3 0 0 0 4.2.3l2.5-2.5a3 3 0 0 0-4.2-4.2l-1 1"/><path d="M12 8a3 3 0 0 0-4.2-.3l-2.5 2.5a3 3 0 0 0 4.2 4.2l1-1"/>',
  fiyat: '<path d="M6 3v3M6 13v4M14 3v5M14 15v2"/><rect x="4" y="6" width="4" height="7" rx="1"/><rect x="12" y="8" width="4" height="7" rx="1"/>',
  gecmis: '<circle cx="10" cy="10" r="7"/><path d="M10 6v4l3 2"/>',
  ayarlar: '<path d="M4 6h8M15 6h1M4 14h1M8 14h8"/><circle cx="13.5" cy="6" r="1.5"/><circle cx="6.5" cy="14" r="1.5"/>',
  deneme: '<path d="M7 3h6M8 3v5l-4 8h12l-4-8V3"/>',
  rehber: '<path d="M4 4h5a2 2 0 012 2v10a2 2 0 00-2-2H4zM16 4h-5a2 2 0 00-2 2v10a2 2 0 012-2h5z"/>',
  ileri: '<path d="m8 5 5 5-5 5"/>',
  geri: '<path d="m12 5-5 5 5 5"/>',
  asagi: '<path d="m5 8 5 5 5-5"/>',
};

export const icon = k => raw('<svg class="icon" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + PATHS[k] + '</svg>');
