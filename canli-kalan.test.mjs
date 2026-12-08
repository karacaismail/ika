// Kalan Freqtrade işleri: kara liste, ayarı yeniden okutma ve Freqtrade kilitlerini okuma. Tarayıcı gerekmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { applyLive, liveCommand, LIVE_COMMANDS, LIVE_ALLOWED } from './uygulama/src/domain/live.js';
import { effectsPlan } from './uygulama/src/domain/live-rules.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine;

const NOW = new Date(2026, 11, 7, 9, 0, 0).getTime();
const snap = (over = {}) => ({
  at: NOW, config: { state: 'running', dry_run: false, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', stoploss_on_exchange: true },
  health: { last_process_ts: Math.floor(NOW / 1000) - 4 },
  balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100, bot_owned: 940 }] },
  status: [], whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] }, locks: { locks: [] }, profit: {}, daily: { data: [] },
  blacklist: { blacklist: ['DOGE/USDT'] }, ...over,
});
const state = over => applyLive(E, E.initialState(), snap(over));
const paths = p => p.calls.map(c => c.method + ' ' + c.path);

test('kara liste: panel listeyi sunucudan okur', () => {
  assert.deepEqual(state().blacklist, ['DOGE/USDT']);
  assert.equal(state({ blacklist: null }).blacklist, null, 'okunamayan liste boş liste sayılmaz');
  assert.deepEqual(state({ blacklist: { blacklist: ['A/USDT', 5, null] } }).blacklist, ['A/USDT']);
});

test('kara liste: coini listeye almak onay istemez ve tek istek gönderir', () => {
  const p = liveCommand(state(), 'kara-al', 'ETH', NOW);
  assert.deepEqual(paths(p), ['POST /blacklist']); assert.deepEqual(p.calls[0].body, { blacklist: ['ETH/USDT'] });
  assert.equal(p.confirm, undefined); assert.match(p.done, /ETH kara listeye alındı/);
});

test('kara liste: listedeki coin ikinci kez eklenmez', () => {
  const s = state({ whitelist: { whitelist: ['BTC/USDT', 'DOGE/USDT'] } });
  assert.match(liveCommand(s, 'kara-al', 'DOGE', NOW).error, /zaten kara listede/);
});

test('kara liste: coini listeden çıkarmak riski artırır ve onay ister', () => {
  const p = liveCommand(state(), 'kara-cikar', 'DOGE/USDT', NOW);
  assert.deepEqual(paths(p), ['DELETE /blacklist?pairs_to_delete=DOGE%2FUSDT']);
  assert.ok(p.confirm); assert.match(p.confirm.text, /riski artırır/);
  assert.match(liveCommand(state(), 'kara-cikar', 'XRP/USDT', NOW).error, /kara listede değil/);
});

test('ayar okutma: tek istek gider ve önce onay istenir', () => {
  const p = liveCommand(state(), 'ayar-okut', '', NOW);
  assert.deepEqual(paths(p), ['POST /reload_config']); assert.ok(p.confirm);
  assert.match(p.confirm.text, /Yeni alım yeniden açılabilir/);
});

test('kalan işler: üç iş de gerçek komuttur ve örnek işe düşmez', () => {
  for (const a of ['kara-al', 'kara-cikar', 'ayar-okut']) { assert.ok(LIVE_COMMANDS.has(a), a); assert.ok(!LIVE_ALLOWED.has(a), a); }
});

test('kalan işler: IKA kendi başına kara listeden coin çıkarmaz ve ayarı değiştirmez', () => {
  // IKA kara listeye yalnız K09 kuralıyla coin ekler. Ekleme riski azaltır. Çıkarma ve ayar okutma yalnız sizin işinizdir.
  const src = effectsPlan.toString();
  for (const p of ['pairs_to_delete', '/reload_config']) assert.equal(src.includes(p), false, p);
  assert.equal(src.split('/blacklist').length, 2, 'kara liste isteği tek yerde kurulur');
});

test('Freqtrade kilitleri: panel Freqtrade\'in koyduğu kilidi nedeniyle ve bitişiyle okur', () => {
  const end = new Date(2026, 11, 8, 10, 30, 0).getTime();
  const s = state({ locks: { locks: [
    { id: 1, active: true, pair: 'ETH/USDT', reason: 'Cooldown period', lock_end_timestamp: end },
    { id: 2, active: true, pair: '*', reason: 'MaxDrawdown', lock_end_timestamp: end },
    { id: 3, active: true, pair: 'BTC/USDT', reason: 'IKA paneli', lock_end_timestamp: end },
    { id: 4, active: false, pair: 'BTC/USDT', reason: 'Eski', lock_end_timestamp: end }] } });
  assert.deepEqual(s.ftLocks, [
    { pair: 'ETH/USDT', reason: 'Cooldown period', until: '8 Aralık 10:30' },
    { pair: '*', reason: 'MaxDrawdown', until: '8 Aralık 10:30' }]);
});

test('kara liste: istekler sunucunun hata cevabını denetletir', () => {
  assert.equal(liveCommand(state(), 'kara-al', 'ETH', NOW).calls[0].errors, true);
  assert.equal(liveCommand(state(), 'kara-cikar', 'DOGE/USDT', NOW).calls[0].errors, true);
});

test('ayar okutma: bekleyen emir varken ayar okutulmaz', () => {
  const s = state(); s.coins[0].pending = { id: 'x' };
  assert.match(liveCommand(s, 'ayar-okut', '', NOW).error, /Bekleyen emir var/);
});
