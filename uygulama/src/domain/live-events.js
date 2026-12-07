/* Gerçek olaylar. Panel iki okuma arasındaki farka bakar ve olay üretir.
   Olay, kural düzeninin ilk parçasıdır: önce olay olur, sonra kural koşula bakar, sonra iş seçilir.
   Bu dosya yalnız olayı üretir. Kuralı çalıştırmaz ve hiçbir istek göndermez.
   "ev" alanı motorun olay adıdır. Motorda karşılığı olmayan olayda "ev" boştur. */
const STOP_WAIT_SEC = 60;
// K11 kuralı pay sınırı 2 puandan fazla aşılınca çalışır. Olay da o eşikte doğar.
export const OVER_MARGIN = 2;

/* Coinin payı. Nakit bilinmiyorsa pay da bilinmez ve sonuç boştur. */
export function shareOf(s, c) {
  if (s.cashKnown === false) return null;
  const total = s.cash + s.coins.reduce((a, x) => a + x.value, 0);
  return total > 0 ? (c.value / total) * 100 : null;
}
const nf = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(n);

/* Durumun olay için gereken özeti. Özet iki okuma arasında karşılaştırılır. */
export function liveView(s) {
  const orders = new Map(s.orders.map(o => [o.id, o]));
  return {
    ft: s.health.ft, ftLast: s.health.ftLast, state: s.ftState || 'running', dayLoss: s.dayLossPct, dd: s.ddPct,
    coins: s.coins.map(c => {
      const o = c.pending ? orders.get(c.pending) : null;
      return {
        id: c.id, value: c.value, cap: c.cap, share: shareOf(s, c),
        trade: c.trade ? c.trade.id : null, onExch: c.trade ? c.trade.onExch : null,
        missSec: c.trade && c.trade.missSince && s.liveInfo ? Math.max(0, Math.round((s.liveInfo.at - c.trade.missSince) / 1000)) : 0,
        ftLock: !!(c.locks || {}).ft, lockWhy: (c.locks || {}).ft ? c.why : '',
        order: o ? o.id : null, orderSide: o ? o.side : '', partial: !!o && o.status === 'partial',
      };
    }),
  };
}

/* Sınır ya da ayar değişince doğan olaylar. Değer aynı kalır ama sınır değişir.
   "before" değişiklikten önceki özettir. "old" eski ayarlardır. */
export function settingEvents(before, old, s) {
  const after = liveView(s), p = s.params;
  const out = detectEvents(before, after, p).filter(e => e.kind === 'over-cap');
  const add = (kind, text, ev) => out.push({ kind, tone: 'bad', text, ev });
  if (after.dayLoss >= p.dayLoss && !(after.dayLoss >= old.dayLoss)) add('day-loss', 'Bugünkü kayıp yüzde ' + nf(after.dayLoss) + '. Yeni sınır yüzde ' + nf(p.dayLoss) + '.', 'DAY_LOSS');
  if (after.dd >= p.drawdown && !(after.dd >= old.drawdown)) add('drawdown', 'Tepeden düşüş yüzde ' + nf(after.dd) + '. Yeni sınır yüzde ' + nf(p.drawdown) + '.', 'DRAWDOWN');
  return out;
}

/* İki özet arasındaki olaylar. "before" boşsa bu ilk okumadır. İlk okumada yalnız süren sorunlar olay olur. */
export function detectEvents(before, after, params) {
  const out = [], first = !before;
  const add = (kind, tone, text, more = {}) => out.push({ kind, tone, text, ev: null, ...(first ? { first: true } : {}), ...more });
  const old = new Map(first ? [] : before.coins.map(c => [c.id, c]));
  const was = first ? { ft: 'ok', state: 'running', dayLoss: 0, dd: 0 } : before;

  for (const c of after.coins) {
    const p = old.get(c.id) || { trade: null, onExch: null, missSec: 0, ftLock: false, order: null, partial: false, share: null, cap: c.cap };
    if (!first) {
      if (c.trade != null && p.trade == null) add('trade-open', 'info', c.id + ' alındı. Değer ' + nf(c.value) + ' USDT.', { coin: c.id });
      else if (c.trade != null && p.trade != null && c.trade !== p.trade) add('trade-open', 'info', c.id + ' işlemi kapandı ve yeni işlem açıldı. Değer ' + nf(c.value) + ' USDT.', { coin: c.id });
      if (c.trade == null && p.trade != null) add('trade-close', 'info', c.id + ' işlemi kapandı.', { coin: c.id });
      if (c.order && c.order !== p.order) add('order-open', 'info', c.id + ' için ' + (c.orderSide === 'buy' ? 'alım' : 'satış') + ' emri borsada bekliyor.', { coin: c.id });
      if (c.order && c.order === p.order && c.partial && !p.partial) add('order-partial', 'info', c.id + ' emri kısmen gerçekleşti. Kalan kısım bekliyor.', { coin: c.id, ev: 'PARTIAL_FILL', facts: { coin: c.id } });
      if (!c.ftLock && p.ftLock) add('ft-unlock', 'ok', 'Freqtrade ' + c.id + ' için alımı yeniden açtı.', { coin: c.id });
      if (c.trade != null && c.onExch === true && p.trade === c.trade && p.onExch === false) add('stop-back', 'ok', c.id + ' koruyucu satış emri yeniden borsada.', { coin: c.id });
    }
    if (c.trade != null && c.onExch === false && !(p.trade === c.trade && p.onExch === false)) {
      add('stop-missing', 'bad', c.id + ' koruyucu satış emri borsada görünmüyor.', { coin: c.id });
    }
    // Emir kısa süre görünmeyebilir. Kural, emir bir süredir yoksa çalışır. Olay o süre dolunca doğar.
    if (c.trade != null && c.onExch === false && c.missSec >= STOP_WAIT_SEC && !(p.trade === c.trade && p.missSec >= STOP_WAIT_SEC)) {
      add('stop-missing-long', 'bad', c.id + ' koruyucu satış emri ' + nf(c.missSec) + ' saniyedir borsada yok.', { coin: c.id, ev: 'STOP_MISSING', facts: { coin: c.id, positionOpen: true, stopMissingSec: c.missSec } });
    }
    if (c.ftLock && !p.ftLock && !first) {
      const why = /Neden: (.*)\.$/.exec(c.lockWhy || '');
      add('ft-lock', 'warn', 'Freqtrade ' + c.id + ' için alımı dondurdu.' + (why ? ' Neden: ' + why[1] + '.' : ''), { coin: c.id, ev: 'PROTECTION', facts: { coin: c.id } });
    }
    const over = x => x.share != null && x.share > x.cap + OVER_MARGIN;
    if (c.value > 0 && over(c) && !over(p)) {
      add('over-cap', 'warn', c.id + ' payı yüzde ' + nf(c.share) + ' oldu. Üst sınır yüzde ' + nf(c.cap) + '.', { coin: c.id, ev: 'OVER_CAP', facts: { coin: c.id, sharePct: c.share, overBy: Math.round((c.share - c.cap) * 100) / 100 } });
    }
  }
  // Listeden çıkan coinin işlemi de kapanmıştır.
  if (!first) for (const p of before.coins) if (p.trade != null && !after.coins.some(c => c.id === p.id)) add('trade-close', 'info', p.id + ' işlemi kapandı.', { coin: p.id });

  if (after.ft === 'bad' && was.ft !== 'bad') add('ft-silent', 'bad', 'Freqtrade ' + nf(Math.round((after.ftLast || 0) / 60)) + ' dakikadır yanıt vermiyor.', { ev: 'FT_SILENT' });
  if (after.ft === 'ok' && was.ft === 'bad') add('ft-back', 'ok', 'Freqtrade yeniden yanıt veriyor.', { ev: 'RECOVERED' });

  if (after.state !== was.state) {
    if (after.state === 'stopped') add('ft-stopped', 'warn', 'Freqtrade durdu. Alım ve satım yapılmıyor.');
    else if (after.state === 'running') add('ft-running', 'info', 'Freqtrade çalışıyor. Yeni alım açık.');
    else add('ft-paused', 'warn', 'Freqtrade yeni alımı durdurdu. Açık işlemler sürüyor.');
  }

  if (after.dayLoss >= params.dayLoss && !(was.dayLoss >= params.dayLoss)) add('day-loss', 'bad', 'Bugünkü kayıp yüzde ' + nf(after.dayLoss) + ' oldu. Sınır yüzde ' + nf(params.dayLoss) + '.', { ev: 'DAY_LOSS' });
  if (after.dd >= params.drawdown && !(was.dd >= params.drawdown)) add('drawdown', 'bad', 'Tepeden düşüş yüzde ' + nf(after.dd) + ' oldu. Sınır yüzde ' + nf(params.drawdown) + '.', { ev: 'DRAWDOWN' });
  return out;
}
