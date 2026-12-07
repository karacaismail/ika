/* Sayı ve süre yazımı. Bütün modüller aynı biçimi kullanır. */
export const nf = (n, d = 0) => new Intl.NumberFormat('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
export const nf1 = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(n);
export const pct = (a, b) => (b ? (a / b) * 100 : 0);
export const timeText = m => m == null ? 'Süre yok. Karar sizde bekler.' : m >= 1440 ? nf(m / 1440) + ' gün' : nf(m) + ' dakika';
