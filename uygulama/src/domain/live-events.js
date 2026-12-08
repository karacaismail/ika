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
const nf2 = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(n);
const nf3 = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 3 }).format(n);
// K03 kuralı kesinti 2 dakikayı geçince çalışır.
const EXCH_WAIT_MIN = 2;

/* Durumun olay için gereken özeti. Özet iki okuma arasında karşılaştırılır. */
export function liveView(s) {
  const orders = new Map(s.orders.map(o => [o.id, o]));
  return {
    ft: s.health.ft, ftLast: s.health.ftLast, state: s.ftState || 'running', dayLoss: s.dayLossPct, dd: s.ddPct,
    // Dış gözün bilgisi. Bilgi yoksa alanlar boştur.
    exchDown: s.ext && s.ext.exchUp === false ? s.ext.exchDownMin : s.ext && s.ext.exchUp === true ? 0 : null, usdt: s.ext ? s.ext.usdt : null,
    delist: s.ext && s.ext.delist ? s.ext.delist : null, black: (s.blacklist || []).map(x => x.split('/')[0]),
    stopExits: s.stopExits || null, aday: s.ext && s.ext.aday ? s.ext.aday : null,
    // Anahtarlı bilgiler: anahtarın durumu, bakiye farkı ve borsada IKA'nın yapmadığı satışlar.
    keyOk: s.health.key === 'na' ? null : s.health.key === 'ok', balDiff: s.health.balance === 'na' ? null : s.balanceDiff, external: s.external || null,
    coins: s.coins.map(c => {
      const o = c.pending ? orders.get(c.pending) : null;
      return {
        id: c.id, value: c.value, cap: c.cap, share: shareOf(s, c), cancels: ((s.cancelLog || {})[c.id] || []).length,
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
  const ids = new Set(after.coins.map(c => c.id));

  for (const c of after.coins) {
    const p = old.get(c.id) || { trade: null, onExch: null, missSec: 0, ftLock: false, order: null, partial: false, share: null, cap: c.cap, cancels: 0 };
    // K10: alım emri art arda gerçekleşmedi. Olay sayı sınıra ulaşınca bir kez doğar.
    if (c.cancels >= params.cancelCount && !(p.cancels >= params.cancelCount)) {
      add('entry-cancel', 'warn', c.id + ' alım emri son 24 saatte ' + c.cancels + ' kez gerçekleşmedi.', { coin: c.id, ev: 'ENTRY_CANCEL', facts: { coin: c.id, cancelCount: c.cancels, entryFailStreak: c.cancels } });
    }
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

  // K03: Binance yanıt vermiyor. Kural kesinti 2 dakikayı geçince çalışır. Olay da o eşikte doğar.
  if (after.exchDown != null && after.exchDown >= EXCH_WAIT_MIN && !(was.exchDown >= EXCH_WAIT_MIN)) {
    add('exch-down', 'bad', 'Binance ' + nf(after.exchDown) + ' dakikadır yanıt vermiyor.', { ev: 'EXCH_DOWN', facts: { exchangeUp: false, exchDownMin: after.exchDown } });
  }
  if (!first && after.exchDown === 0 && was.exchDown > 0) add('exch-back', 'ok', 'Binance yeniden yanıt veriyor.');
  // K13: USDT'nin dolar fiyatı sınırın altına indi.
  if (after.usdt != null && after.usdt < params.usdtFloor && !(was.usdt != null && was.usdt < params.usdtFloor)) {
    add('usdt-low', 'bad', 'USDT ' + nf3(after.usdt) + ' dolara indi. Sınır ' + nf3(params.usdtFloor) + ' dolar.', { ev: 'USDT_DEPEG', facts: { usdtPrice: after.usdt } });
  }
  // K09: Binance bir coini listeden çıkaracak. Kural yalnız eldeki coinde çalışır.
  for (const id of after.delist || []) {
    if ((was.delist || []).includes(id) || !ids.has(id)) continue;
    const c = after.coins.find(x => x.id === id), held = c.trade != null;
    if (held) add('delist', 'bad', 'Binance ' + id + ' coinini listeden çıkaracak. Coin elinizde.', { coin: id, ev: 'DELIST', facts: { coin: id, coinHeld: true, delistAnnounced: true } });
    else if (!(after.black || []).includes(id)) add('delist', 'warn', 'Binance ' + id + ' coinini listeden çıkaracak. Coin elinizde değil.', { coin: id });
  }
  // K08: borsa anahtarı çalışmıyor ya da işlem yetkisi kapalı.
  if (after.keyOk === false && was.keyOk !== false) add('key-bad', 'bad', 'Borsa anahtarı çalışmıyor. Binance anahtarı kabul etmedi ya da işlem yetkisi kapalı.', { ev: 'KEY_ERROR', facts: { keyOk: false } });
  if (!first && after.keyOk === true && was.keyOk === false) add('key-back', 'ok', 'Borsa anahtarı yeniden çalışıyor.');
  // K06: borsa cüzdanındaki coin kayıttaki miktardan az.
  if (after.balDiff != null && after.balDiff > params.balanceDiff && !(was.balDiff > params.balanceDiff)) {
    add('balance-diff', 'bad', 'Borsadaki coin kayıttan yüzde ' + nf(after.balDiff) + ' az. Sınır yüzde ' + nf(params.balanceDiff) + '.', { ev: 'BALANCE_DIFF', facts: { balanceDiffPct: after.balDiff } });
  }
  // K07: borsada Freqtrade'in vermediği bir satış var. Her okumada en çok bir olay doğar.
  if (!first && after.external) {
    const seen = new Set((before.external || []).map(x => x.orderId)), x = after.external.find(e => !seen.has(e.orderId));
    if (x) add('external', 'bad', 'Borsada IKA\'nın yapmadığı bir ' + x.coin + ' satışı var. Tutar yaklaşık ' + nf(x.usdt) + ' USDT.', { coin: x.coin, ev: 'EXTERNAL_TRADE', facts: { byIka: false, coin: x.coin } });
  }
  // K14: nöbetçi yeni bir coin adayı buldu. Kural yalnız sorar. Coini listeye kararınız ekler.
  if (after.aday && !ids.has(after.aday.coin) && !(was.aday && was.aday.coin === after.aday.coin)) {
    const a = after.aday;
    add('new-coin', 'info', 'Yeni coin adayı: ' + a.coin + '. Coin ' + nf(a.ageDays) + ' gündür Binance\'te. Alış ve satış farkı yüzde ' + nf2(a.spreadPct) + '.', { coin: a.coin, ev: 'NEW_COIN', facts: { coin: a.coin, ageDays: a.ageDays, spreadPct: a.spreadPct } });
  }
  // K12: koruyucu satış planlanandan kötü fiyattan oldu. Yalnız yeni kapanan işlem olaydır.
  if (!first && after.stopExits && before.stopExits) {
    const seen = new Set(before.stopExits.map(x => x.id));
    for (const x of after.stopExits) {
      if (seen.has(x.id) || x.ratio == null) continue;
      add('stop-exit', x.ratio > 1.5 ? 'bad' : 'info', x.coin + ' koruyucu satışla kapandı. Kayıp planın ' + nf(x.ratio) + ' katı oldu.', { coin: x.coin, ...(ids.has(x.coin) ? { ev: 'BAD_FILL', facts: { coin: x.coin, lossRatio: x.ratio, realizedSlipPct: x.slip } } : {}) });
    }
  }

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
