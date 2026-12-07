// Canlı bağlantıda kural düzenleme: kural panelin kendi kaydıdır. Riski artıran değişiklik son onay ister. Tarayıcı gerekmez.
import test from 'node:test'; import assert from 'node:assert';
import { createRequire } from 'node:module';
import { applyLive, LIVE_ALLOWED, LIVE_COMMANDS } from './uygulama/src/domain/live.js';
import { liveRule, liveResolve, liveReact } from './uygulama/src/domain/live-rules.js';
const require = createRequire(import.meta.url);
require('./engine.js'); require('./taslak/yardim.js');
const E = globalThis.IkaEngine;

const NOW = Date.UTC(2026, 11, 7, 9, 0, 0);
const TRADE = { trade_id: 7, pair: 'BTC/USDT', base_currency: 'BTC', is_open: true, amount: 0.003, open_rate: 95000, current_rate: 100000, stop_loss_abs: 91000,
  orders: [{ order_id: 's1', amount: 0.003, filled: 0, cost: 273, ft_order_side: 'stoploss', is_open: true, order_timestamp: NOW }] };
const snap = (over = {}) => ({
  at: NOW, config: { state: 'running', dry_run: false, stake_currency: 'USDT', exchange: 'binance', trading_mode: 'spot', stoploss_on_exchange: true },
  health: { last_process_ts: Math.floor(NOW / 1000) - 4 },
  balance: { stake: 'USDT', currencies: [{ currency: 'USDT', free: 1100, bot_owned: 940 }] },
  status: [TRADE], whitelist: { whitelist: ['BTC/USDT', 'ETH/USDT'] }, locks: { locks: [] }, profit: { current_drawdown: 0.01 }, daily: { data: [{ rel_profit: -0.012 }] }, ...over,
});
const state = over => applyLive(E, E.initialState(), snap(over));
const newRule = (s, act, level = 1) => ({ custom: true, isNew: true, id: 'x', name: 'Deneme kuralı', events: ['DAY_LOSS'], enabled: true, tree: E.F('dayLossPct', 'gte', 0.5), level, act, coin: null });
const builtin = (s, id, over) => { const b = E.RULES.find(r => r.id === id); return { id, tree: E.ruleUserTree(s, b, b.events[0]) || E.ALL(), level: E.effLevel(s, b), enabled: E.ruleEnabled(s, b), ...over }; };

test('kural: motor canlı durumda kuralı doğrudan kaydetmez', () => {
  const s = state(), r = E.submitRule(s, newRule(s, 'stop_entry'));
  assert.equal(r.ok, false); assert.equal(s.customRules.length, 0);
});

test('kural: koruyan yeni kural hemen geçerli olur ve hiçbir istek doğurmaz', () => {
  const s = state(), v = s.rulesVersion, last = s.lastEval;
  const r = liveRule(E, s, newRule(s, 'stop_entry'));
  assert.equal(r.ok, true); assert.equal(r.queued, false);
  assert.equal(s.customRules.length, 1); assert.equal(s.rulesVersion, v + 1); assert.equal(s.live, true);
  assert.equal(s.lastEval, last, 'son değerlendirme değişmez');
  assert.equal(s.orders.length, 0); assert.equal(s.stops.length, 0); assert.equal(s.queue.length, 0);
  assert.ok(s.events.some(e => /Kural sürümü/.test(e.text)));
});

test('kural: riski artıran değişiklik son onay ister, onaydan önce kural değişmez', () => {
  const s = state(), v = s.rulesVersion;
  const r = liveRule(E, s, builtin(s, 'K04', { enabled: false }));
  assert.equal(r.ok, true); assert.equal(r.queued, true);
  assert.equal(s.rulesVersion, v); assert.equal(E.ruleEnabled(s, E.RULES.find(x => x.id === 'K04')), true);
  assert.equal(s.queue.length, 1);
  const q = s.queue[0], i = q.options.findIndex(o => o.act === 'apply_rule');
  const out = liveResolve(E, s, q.id, i, NOW);
  assert.equal(out.ok, true); assert.equal(out.plan, null, 'kural onayı sunucuya istek göndermez');
  assert.equal(s.rulesVersion, v + 1); assert.equal(E.ruleEnabled(s, E.RULES.find(x => x.id === 'K04')), false);
  assert.match(out.notes[0], /Kural sürümü/);
});

test('kural: son onayda "Vazgeç" kuralı değiştirmez', () => {
  const s = state(), v = s.rulesVersion;
  liveRule(E, s, builtin(s, 'K04', { enabled: false }));
  const q = s.queue[0], out = liveResolve(E, s, q.id, q.options.findIndex(o => o.act === 'noop'), NOW);
  assert.equal(out.ok, true); assert.equal(s.rulesVersion, v); assert.equal(s.queue.length, 0);
});

test('kural: hatalı taslak reddedilir ve durum değişmez', () => {
  const s = state(), before = JSON.stringify([s.customRules, s.ruleEdits, s.rulesVersion, s.ruleSeq, s.queue]);
  const r = liveRule(E, s, { ...newRule(s, 'stop_entry'), name: '' });
  assert.equal(r.ok, false); assert.equal(JSON.stringify([s.customRules, s.ruleEdits, s.rulesVersion, s.ruleSeq, s.queue]), before);
});

test('kural: yeni kuralın kimliğini motor verir ve sayaç ilerler', () => {
  const s = state(), seq = s.ruleSeq, r = liveRule(E, s, newRule(s, 'stop_entry'));
  assert.equal(r.id, 'K' + (seq + 1)); assert.equal(s.ruleSeq, seq + 1);
  assert.equal(liveRule(E, s, newRule(s, 'lock_coin')).ok !== undefined, true);
});

test('kural: kural silme de aynı yoldan geçer', () => {
  const s = state(), r = liveRule(E, s, newRule(s, 'notify', 0));
  assert.equal(r.ok, true);
  const del = liveRule(E, s, { custom: true, id: r.id, remove: true });
  assert.equal(del.ok, true);
  if (!del.queued) assert.equal(s.customRules.length, 0);
});

test('kural: canlıda eklenen "sat" kuralı satışı kendi başına göndermez', () => {
  const s = state(), r = liveRule(E, s, newRule(s, 'sell_all', 0));
  assert.equal(r.ok, true);
  if (r.queued) { const q = s.queue[0]; liveResolve(E, s, q.id, q.options.findIndex(o => o.act === 'apply_rule'), NOW); }
  assert.equal(s.customRules.length, 1);
  const out = liveReact(E, s, { ev: 'DAY_LOSS', facts: { dayLossPct: 1.2 }, text: 'Deneme.' }, NOW);
  const calls = out.plan ? out.plan.calls : [];
  assert.equal(calls.some(c => c.path === '/forceexit'), false, 'otomatik satış gitmez');
});

test('kural: düzenleme düğmeleri canlıda açıktır ama komut değildir', () => {
  for (const a of ['rule-dialog', 'edit-visual', 'rule-copy', 'r-save', 'r-remove', 'r-level', 'r-enabled', 'cs-open', 'cs-pick']) { assert.ok(LIVE_ALLOWED.has(a), a); assert.ok(!LIVE_COMMANDS.has(a), a); }
});

test('kural: kart açıkken kurallar değişirse eski kart iş göndermez ve kapanır', () => {
  const s = state();
  const made = liveRule(E, s, newRule(s, 'sell_all', 2));
  if (made.queued) { const q = s.queue[0]; liveResolve(E, s, q.id, q.options.findIndex(o => o.act === 'apply_rule'), NOW); }
  liveReact(E, s, { ev: 'DAY_LOSS', facts: { dayLossPct: 1.2 }, text: 'Deneme.' }, NOW);
  const card = s.queue.find(q => q.options.some(o => o.act === 'run_rule' || o.act === 'live_event'));
  assert.ok(card, 'soran kural kart açar');
  // Kart açıkken başka bir kural değişir.
  const v = s.rulesVersion, second = liveRule(E, s, newRule(s, 'stop_entry'));
  assert.equal(second.ok, true);
  if (second.queued) { const k = s.queue.find(q => q.options.some(o => o.act === 'apply_rule')); liveResolve(E, s, k.id, k.options.findIndex(o => o.act === 'apply_rule'), NOW); }
  assert.equal(s.rulesVersion, v + 1);
  const out = liveResolve(E, s, card.id, card.options.findIndex(o => o.act === 'run_rule' || o.act === 'live_event'), NOW);
  assert.equal(out.ok, false); assert.match(out.msg, /Kurallar değişti/); assert.equal(out.plan, undefined);
  assert.equal(s.queue.some(q => q.id === card.id), false);
});

test('kural: canlıda eklenen "aç" kuralları alımı ya da kilidi kendi başına açmaz', () => {
  for (const act of ['resume_entry', 'unlock_coin']) {
    const s = state({ config: { ...snap().config, state: 'paused' } }), d = { ...newRule(s, act, 0), coin: act === 'unlock_coin' ? 'BTC' : null };
    const r = liveRule(E, s, d); assert.equal(r.ok, true, act + ': ' + r.msg); assert.equal(r.queued, true, act + ' son onay ister');
    const q = s.queue[0]; liveResolve(E, s, q.id, q.options.findIndex(o => o.act === 'apply_rule'), NOW);
    const out = liveReact(E, s, { ev: 'DAY_LOSS', facts: { dayLossPct: 1.2 }, text: 'Deneme.' }, NOW);
    const calls = out.plan ? out.plan.calls : [];
    assert.equal(calls.some(c => c.path === '/start' || c.method === 'DELETE'), false, act);
  }
});

test('kural: koruyan özel kuralın önüne geçen engel kuralı son onay ister', () => {
  for (const mk of [() => E.initialState(), () => state()]) {
    const s = mk(), save = d => (s.live ? liveRule(E, s, d) : E.submitRule(s, d));
    const sell = save({ ...newRule(s, 'sell_all', 1), events: ['DRAWDOWN'], tree: E.F('ddPct', 'gte', 1) });
    assert.equal(sell.ok, true, sell.msg); assert.equal(sell.queued, false);
    const block = save({ ...newRule(s, 'block', 'E'), name: 'Engel', events: ['DRAWDOWN'], tree: E.F('ddPct', 'gte', 1) });
    assert.equal(block.ok, true, block.msg); assert.equal(block.queued, true, 'engel kuralı koruyan kuralı susturur');
    assert.equal(s.customRules.length, 1);
  }
});

test('kural: kimseyi susturmayan engel kuralı onay istemez', () => {
  const s = E.initialState();
  const r = E.submitRule(s, { ...newRule(s, 'block', 'E'), events: ['ENTRY_SIGNAL'], tree: E.F('volRatio', 'gte', 0) });
  assert.equal(r.ok, true); assert.equal(r.queued, false);
});

test('süre: canlıda karar kartı ve kural sayfası "süre dolarsa" demez', async () => {
  const { IkaModel } = await import('./uygulama/src/domain/ika-model.js');
  const { KurallarViewModel, KuralViewModel } = await import('./uygulama/src/features/kurallar/index.js');
  const Y = globalThis.IkaTaslakYardim, m = new IkaModel({ engine: E, helpers: Y, storage: null });
  const timed = E.RULES.find(r => E.ruleTimeout(m.s, r) != null);
  assert.ok(timed, 'süreli bir kural vardır');
  const texts = () => { const row = new KurallarViewModel(m, 'hepsi').rows.find(x => x.id === timed.id), one = new KuralViewModel(m, timed.id); return [row.noAnswer, one.timeout, m.decisionTimeNote({ timeout: 15, options: [{ label: 'Bekle', act: 'noop' }] })].join(' | '); };
  assert.match(texts(), /sonra|Süre dolarsa/);
  m.goLive(snap());
  const live = texts();
  assert.doesNotMatch(live, /Süre dolarsa|sonra güvenli seçenek/);
  assert.match(live, /Canlı bağlantıda karar süresi işlemez/);
  m.goSample();
});
