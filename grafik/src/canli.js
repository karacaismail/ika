/* Canlı bağlantı denetimi. Bu dosya ekrana dokunmaz. Ekran, verilen işlevlerle haber alır.
   Kurallar:
   - Aynı anda en çok bir canlı bağlantı açık kalır.
   - "Canlı" durumu yalnız canlı fiyat gelince bildirilir.
   - Kullanıcının istemediği her yeniden yükleme bekleme süresiyle yapılır. Bekleme her denemede uzar.
   - Bölümden çıkınca bütün istekler, sayaçlar ve bağlantılar kapanır.
   Durum adları: loading, live, closed, stale, sync, retry, offline, nopair, nocoin, error. */
import * as V from './veri.js';

export const INFO_TTL = 10 * 60 * 1000, CHECK_MS = 3000, LIVE_RESET_MS = 60000, CLOSED_RECHECK_MS = 60000;
export class HttpError extends Error { constructor(status, body) { super('HTTP ' + status); this.status = status; this.body = body; } }

export function createLive(d) {
  const st = { coin: '', interval: '1m', bars: [], pair: null, info: new Map(), gen: 0, ws: null, ctrl: null,
    retryT: 0, check: 0, attempt: 0, lastAt: 0, openAt: 0, liveSince: 0, priceAt: 0, paused: true };

  function abortFetch() { if (st.ctrl) st.ctrl.abort(); st.ctrl = null; }
  function stopSocket() {
    d.clearInterval(st.check); st.check = 0;
    if (st.ws) { const w = st.ws; st.ws = null; w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch (e) { /* zaten kapalı */ } }
  }
  function stopAll() { abortFetch(); d.clearTimeout(st.retryT); st.retryT = 0; stopSocket(); }

  async function pairInfo(sym, signal, fresh) {
    const c = st.info.get(sym);
    if (c && !fresh && d.now() - c.at < INFO_TTL) return c.p;
    const p = V.pairInfo(await d.fetchJson(V.infoUrl(sym), signal), sym);
    if (p) st.info.set(sym, { p, at: d.now() });
    return p;
  }
  async function history(sym, signal) {
    const rows = await d.fetchJson(V.klinesUrl(sym, st.interval), signal);
    if (!Array.isArray(rows)) throw new Error('Beklenmeyen yanıt');
    // Bozuk satır atlanır. Aynı zamanlı iki mum gelirse sonuncusu kalır.
    const m = new Map(); rows.map(V.barFromRest).filter(Boolean).forEach(b => m.set(b.time, b));
    return [...m.values()].sort((a, b) => a.time - b.time).slice(-V.MAX_BARS);
  }
  function take(p, bars) { st.pair = p; st.bars = bars; st.priceAt = d.now(); d.onBars(bars, p); }

  // Coin ya da mum süresi değişince her şey baştan yüklenir.
  async function load() {
    stopAll(); const gen = ++st.gen;
    st.bars = []; st.pair = null; st.lastAt = 0; st.priceAt = 0; st.attempt = 0; d.onReset();
    if (st.paused) return;
    if (!st.coin) { d.onStatus('nocoin'); return; }
    const sym = V.symbolFor(st.coin);
    if (!sym) { d.onStatus('nopair'); return; }
    d.onStatus('loading');
    const ctrl = st.ctrl = new AbortController();
    try {
      const [p, bars] = await Promise.all([pairInfo(sym, ctrl.signal, false), history(sym, ctrl.signal)]);
      if (gen !== st.gen || ctrl !== st.ctrl) return;
      st.ctrl = null;
      if (!p) { d.onStatus('nopair'); return; }
      if (!bars.length) { d.onStatus('error'); return; }
      take(p, bars);
      // Geçmiş mumlar geldi. Canlı fiyat henüz gelmedi. Yazı bunu söyler, "yükleniyor" demez.
      if (st.pair && st.pair.trading) d.onStatus('ready');
      connect(gen);
    } catch (e) {
      if (gen !== st.gen || ctrl !== st.ctrl) return;
      st.ctrl = null; await failed(e, gen, sym);
    }
  }
  async function failed(e, gen, sym) {
    if (e instanceof HttpError && e.status === 400 && e.body && e.body.code === -1121) { d.onStatus('nopair'); return; }
    if (!d.isOnline()) { d.onStatus('offline'); return; }
    // Binance "parite yok" yanıtına tarayıcı izni koymaz. Yanıt ağ hatası gibi görünür.
    // Parite daha önce görüldüyse sorun bağlantıdadır. Görülmediyse Binance'e ulaşılıp ulaşılmadığına bakılır.
    if (e.name !== 'AbortError' && !(e instanceof HttpError) && !st.info.has(sym)) {
      const ctrl = st.ctrl = new AbortController();
      const up = await d.fetchJson(V.pingUrl(), ctrl.signal).then(() => true, () => false);
      if (gen !== st.gen || ctrl !== st.ctrl) return;
      st.ctrl = null;
      if (up) { d.onStatus('nopair'); return; }
    }
    d.onStatus('error');
  }

  // Arada kalan mumlar yeniden yüklenir. Parite bilgisi de yenilenir. Sonra akış yeniden bağlanır.
  async function reopen(gen) {
    if (gen !== st.gen || st.paused) return;
    stopAll();
    const sym = V.symbolFor(st.coin), ctrl = st.ctrl = new AbortController();
    try {
      const [p, bars] = await Promise.all([pairInfo(sym, ctrl.signal, true), history(sym, ctrl.signal)]);
      if (gen !== st.gen || ctrl !== st.ctrl) return;
      st.ctrl = null;
      if (!p || !bars.length) { retryLater(gen); return; }
      take(p, bars); connect(gen);
    } catch (e) {
      if (gen !== st.gen || ctrl !== st.ctrl) return;
      st.ctrl = null; retryLater(gen);
    }
  }
  function retryLater(gen, why = 'retry') {
    if (gen !== st.gen || st.paused) return;
    stopAll();
    if (!d.isOnline()) { d.onStatus('offline'); return; }     // "online" olayı bağlantıyı yeniden açar
    const ms = V.backoff(st.attempt++);
    d.onStatus(why, Math.round(ms / 1000));
    st.retryT = d.setTimeout(() => { st.retryT = 0; reopen(gen); }, ms);
  }
  function connect(gen) {
    stopSocket();
    const sym = V.symbolFor(st.coin), iv = st.interval, step = V.INTERVALS[iv].sec;
    const ws = new d.WebSocket(V.streamUrl(sym, iv));
    st.ws = ws; st.openAt = d.now(); st.lastAt = 0; st.liveSince = 0;
    if (!st.pair.trading) d.onStatus('closed');
    ws.onmessage = e => {
      if (gen !== st.gen || st.ws !== ws) return;
      let m; try { m = JSON.parse(e.data); } catch (err) { return; }
      const r = V.barFromStream(m, sym, iv); if (!r) return;
      const now = d.now(); st.lastAt = now;
      // Bağlantı 60 saniye sorunsuz çalışınca bekleme süresi sıfırlanır.
      if (!st.liveSince) st.liveSince = now; else if (now - st.liveSince > LIVE_RESET_MS) st.attempt = 0;
      const out = V.mergeBar(st.bars, r.bar, step);
      if (out.op === 'gap') { retryLater(gen, 'sync'); return; }
      if (out.op === 'ignore') return;
      const full = out.op === 'append' && st.bars.length >= V.MAX_BARS;
      st.bars = out.bars; st.priceAt = now;
      d.onBar(r.bar, out.op, full ? st.bars : null);
      d.onStatus(st.pair.trading ? 'live' : 'closed');
    };
    ws.onclose = () => { if (st.ws !== ws) return; st.ws = null; retryLater(gen); };
    ws.onerror = () => { /* ardından "close" gelir */ };
    st.check = d.setInterval(() => {
      if (gen !== st.gen || st.ws !== ws) return;
      if (!st.pair.trading) { if (d.now() - st.openAt > CLOSED_RECHECK_MS) reopen(gen); return; }
      if (V.isStale(Math.max(st.lastAt, st.openAt), d.now())) retryLater(gen, 'stale');
    }, CHECK_MS);
  }

  return {
    setTarget(coin, interval) { st.coin = coin; st.interval = interval; load(); },
    reload() { st.attempt = 0; load(); },
    pause() { if (st.paused) return; st.paused = true; st.gen++; stopAll(); },
    resume() {
      if (!st.paused) return;
      st.paused = false;
      if (!st.bars.length) load(); else { d.onStatus('loading'); reopen(st.gen); }
    },
    online() { if (st.paused) return; st.attempt = 0; if (st.bars.length) { d.onStatus('loading'); reopen(st.gen); } else load(); },
    offline() { if (st.paused) return; stopAll(); d.onStatus('offline'); },
    visible() { if (!st.paused && st.ws && st.pair && st.pair.trading && V.isStale(Math.max(st.lastAt, st.openAt), d.now())) retryLater(st.gen, 'stale'); },
    get state() { return { coin: st.coin, interval: st.interval, bars: st.bars.length, pair: st.pair, priceAt: st.priceAt, paused: st.paused, ws: !!st.ws }; },
  };
}
