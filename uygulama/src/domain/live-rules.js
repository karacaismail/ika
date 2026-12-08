/* Gerçek olayı kurala bağlar. Düzen üç parçadır: olay, koşul ve iş.
   Motor kuralı durumun bir kopyasında çalıştırır. Gerçek durum değişmez.
   Bu dosya kopya ile gerçek durum arasındaki farka bakar ve farkı Freqtrade komutuna çevirir.
   Bu dosya hiçbir istek göndermez. Yalnız planı kurar.
   IKA kendi başına yalnız riski azaltan işi yapar. Riski artıran iş yalnız sizin kararınızla gider. */
import { PANEL_LOCK, RULE_LOCK, grew } from './live.js';
import { shareOf, liveView, settingEvents } from './live-events.js';

const LOCK_DAYS = 365;
const r2 = n => Math.round(n * 100) / 100;
const nf = n => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(n);
const call = (label, method, path, body, more) => ({ label, method, path, ...(body ? { body } : {}), ...more });

/* Kuralın kopyada yaptığı değişiklikler. "a" gerçek durumdur, "b" kopyadır. */
export function diffEffects(a, b) {
  const fx = { locks: [], unlocks: [], pause: false, haltAll: false, sells: [], caps: [] };
  for (const cb of b.coins) {
    const ca = a.coins.find(x => x.id === cb.id); if (!ca) continue;
    const ka = Object.keys(ca.locks || {}), kb = Object.keys(cb.locks || {});
    kb.filter(k => !ka.includes(k)).forEach(k => fx.locks.push({ coin: cb.id, key: k }));
    ka.filter(k => !kb.includes(k)).forEach(k => fx.unlocks.push({ coin: cb.id, key: k }));
    if (cb.cap !== ca.cap) fx.caps.push({ coin: cb.id, cap: cb.cap });
  }
  const had = new Set(a.stops.map(x => x.key));
  fx.haltAll = !!b.halted && !a.halted;
  fx.pause = fx.haltAll || b.stops.some(x => !had.has(x.key));
  const old = new Set(a.orders.map(o => o.id));
  for (const o of b.orders) if (!old.has(o.id) && o.side === 'sell') fx.sells.push({ coin: o.coin, amount: o.amount, full: o.kind !== 'part' });
  return fx;
}

/* Değişiklikleri Freqtrade komutlarına çevirir. "risk" açıksa riski artıran işler de plana girer.
   "notes" plana giremeyen işleri düz cümleyle taşır. */
export function effectsPlan(s, fx, { risk = false, now = Date.now() } = {}) {
  const stake = (s.liveInfo && s.liveInfo.stake) || 'USDT', stopped = s.ftState === 'stopped';
  const calls = [], notes = [], sold = new Set();
  const exit = (c, amount, usdt) => call(amount ? c.id + ' kısmi satışı, yaklaşık ' + nf(usdt) + ' USDT' : c.id + ' satışı', 'POST', '/forceexit', { tradeid: String(c.trade.id), ...(amount ? { amount } : {}) }, { timeout: 30000, soft: true, usdt: amount ? usdt : c.value });
  if (fx.pause && s.ftState === 'running') calls.push(call('yeni alımı durdurma', 'POST', '/pause', null, { alt: '/stopentry' }));
  else if (fx.pause) notes.push('Yeni alım zaten kapalı.');
  const sells = [...fx.sells, ...(fx.haltAll ? s.coins.filter(c => c.trade).map(c => ({ coin: c.id, full: true })) : [])];
  for (const x of sells) {
    const c = s.coins.find(k => k.id === x.coin);
    if (!c || !c.trade || sold.has(c.id)) continue;
    // Sıfır ya da eksi tutar satış değildir. Örneğin pay sınırın altına indiyse satılacak fazla yoktur.
    if (!x.full && !(x.amount > 0)) continue;
    if (stopped) { notes.push(c.id + ' satılamadı. Freqtrade durmuş.'); continue; }
    if (c.pending) { notes.push(c.id + ' satılamadı. Bekleyen emir var.'); continue; }
    sold.add(c.id);
    if (x.full || x.amount >= c.value - 0.01) { calls.push(exit(c)); continue; }
    // Kısmi satış coin miktarıyla gider. Miktar güncel fiyattan hesaplanır.
    if (c.trade.stale || !(c.trade.now > 0)) { notes.push(c.id + ' kısmi satışı gönderilmedi. Güncel fiyat okunamadı.'); sold.delete(c.id); continue; }
    calls.push(exit(c, Math.min(c.trade.qty, x.amount / c.trade.now), x.amount));
  }
  for (const x of fx.locks) {
    const c = s.coins.find(k => k.id === x.coin);
    if (!c || (c.locks || {})[x.key]) continue;
    const until = new Date(now + (x.hours ? x.hours * 3600000 : LOCK_DAYS * 86400000)).toISOString();
    calls.push(call(c.id + ' alımını dondurma', 'POST', '/locks', [{ pair: c.id + '/' + stake, until, side: '*', reason: x.key === 'user' ? PANEL_LOCK : RULE_LOCK + x.key }]));
  }
  // Yeni coin kararı nöbetçiye gider. Nöbetçi coini Freqtrade'in okuduğu dosyaya yazar. "side" isteğin nöbetçiye gittiğini söyler.
  if (fx.coinKarar && (risk || fx.coinKarar.karar !== 'onayla')) {
    const k = fx.coinKarar;
    calls.push(call(k.karar === 'onayla' ? k.coin + ' coinini listeye ekleme' : k.coin + ' adayını reddetme', 'PUT', '/ika/coin', { coin: k.coin, karar: k.karar }, { side: true, ...(k.karar === 'onayla' ? {} : { soft: true }) }));
  }
  for (const id of fx.blacklist || []) {
    const pair = id + '/' + stake;
    if (!(s.blacklist || []).includes(pair)) calls.push(call(id + ' coinini kara listeye alma', 'POST', '/blacklist', { blacklist: [pair] }, { soft: true }));
  }
  for (const id of fx.reload || []) {
    const c = s.coins.find(k => k.trade && k.trade.id === id);
    if (c) calls.push(call(c.id + ' işlemini borsadan yeniden okuma', 'POST', '/trades/' + encodeURIComponent(id) + '/reload', null, { soft: true }));
  }
  if (fx.start) {
    if (!risk) notes.push('Yeni alımı açmak riski artırır. Bu işi yalnız siz yaparsınız.');
    else if (s.bot !== 'running') calls.push(call('yeni alımı açma', 'POST', '/start'));
  }
  for (const x of fx.unlocks) {
    // Freqtrade'in kendi kilidi hiçbir yoldan açılmaz.
    const c = s.coins.find(k => k.id === x.coin), ids = c && x.key !== 'ft' ? (c.lockMap || {})[x.key] || [] : [];
    if (!ids.length) continue;
    if (!risk) { notes.push(x.coin + ' kilidini açmak riski artırır. Bu işi yalnız siz yaparsınız.'); continue; }
    ids.forEach(i => calls.push(call(x.coin + ' kilidini açma', 'DELETE', '/locks/' + encodeURIComponent(i))));
  }
  for (const n of fx.notes || []) notes.push(n);
  return { calls, notes };
}

/* Panelin kendi kayıtları kopyadan gerçek duruma geçer: kararlar, sayaçlar ve coin sınırları.
   Borsanın söylediği veriler geçmez. O veriler yalnız sunucudan okunur. */
function adopt(s, c, fx) {
  for (const k of ['queue', 'done', 'seq', 'eventSeq', 'seenEvents', 'seenOrder', 'lastEval', 'pv', 'params', 'paramsVersion', 'customRules', 'ruleEdits', 'rulesVersion', 'ruleSeq']) if (c[k] !== undefined) s[k] = c[k];
  for (const x of fx.caps) { const coin = s.coins.find(k => k.id === x.coin); if (coin) coin.cap = x.cap; }
}

/* Motorun örnekte "başardım" diye canlandırdığı işler. Canlıda bu işlerin gerçek karşılığı burada yazar. */
const LIVE_RUN = {
  // K01: coin kilitlenir ve işlem borsadan yeniden okunur. Koruyucu emri Freqtrade kendisi yeniden kurar.
  K01: (s, facts) => { const c = s.coins.find(k => k.id === facts.coin); return c && c.trade ? { locks: [{ coin: c.id, key: 'K01' }], reload: [c.trade.id] } : {}; },
  // K09: coin kara listeye girer. Coin sınırı silinmez. Satışı ve kilidi motorun kopyası verir.
  K09: (s, facts) => ({ caps: [], blacklist: [facts.coin] }),
  // K10: kilit 24 saat sürer. Freqtrade kilidi süre dolunca kendisi açar.
  K10: (s, facts) => ({ locks: [{ coin: facts.coin, key: 'K10', hours: 24 }] }),
  // K11: fazla kısım güncel durumdan hesaplanır. Fazla yoksa satış da yoktur. Bu satış hiçbir zaman bütün coini satmaz.
  K11: (s, facts) => {
    const c = s.coins.find(k => k.id === facts.coin), share = c ? shareOf(s, c) : null;
    const extra = share == null ? 0 : r2(c.value * (1 - c.cap / share));
    return { sells: extra > 0.01 && extra < c.value ? [{ coin: c.id, amount: extra, full: false }] : [] };
  },
};

/* Olayın bilgisi güncel durumdan yeniden kurulur. Olay sırada beklemiş olabilir.
   Koşul artık sağlanmıyorsa sonuç boştur. */
function freshFacts(s, event) {
  const f = event.facts || {}, c = f.coin ? s.coins.find(k => k.id === f.coin) : null;
  if (event.ev === 'OVER_CAP') {
    const share = c && c.trade ? shareOf(s, c) : null;
    if (share == null || !(share > c.cap)) return null;
    return { coin: c.id, sharePct: share, overBy: r2(share - c.cap) };
  }
  if (event.ev === 'STOP_MISSING') {
    if (!c || !c.trade || c.trade.onExch !== false || !c.trade.missSince || !s.liveInfo) return null;
    return { coin: c.id, positionOpen: true, stopMissingSec: Math.max(0, Math.round((s.liveInfo.at - c.trade.missSince) / 1000)) };
  }
  if (event.ev === 'NEW_COIN') {
    // Aday listeye girdiyse ya da aynı aday için kararınız bekleniyorsa yeni kart açılmaz.
    if (!f.coin || s.coins.some(k => k.id === f.coin) || s.queue.some(q => q.ruleId === 'K14' && q.coin === f.coin)) return null;
  }
  return f;
}
const isSell = x => x.path === '/forceexit';
const isPause = x => x.path === '/pause';

/* Gerçek olay kurala verilir. Sonuç: seçilen kural, plan ve kayda yazılacak cümleler.
   IKA kendi başına yalnız alımı durdurur, coini dondurur ve işlemi yeniden okur.
   Seçenek verilmezse satış sorulur. "approved" bu kararın verildiğini söyler.
   "hold" açıksa IKA hiçbir işi kendi başına yapmaz. Panel bağlanırken ve uzun aradan sonra böyledir.
   "selfSell" açıksa satış da sorulmadan plana girer. Nöbetçi bu seçeneği hep açar. Panel nöbetçi yokken açar.
   "leaveSells" açıksa satış plana girmez ve sorulmaz. Panel bunu nöbetçi çalışırken açar. Böylece aynı satış iki kez gitmez. */
export function liveReact(E, s, event, now = Date.now(), { hold = false, approved = false, selfSell = false, leaveSells = false } = {}) {
  if (!event.ev) return { win: null, lines: [], asks: [], plan: null };
  const facts = freshFacts(s, event);
  if (!facts) return { win: null, lines: [], asks: [], plan: null, gone: true };
  const c = structuredClone(s), res = E.evaluate(c, event.ev, facts);
  const rule = res.win ? E.ruleById(res.win, s) : null, lines = [], fx = diffEffects(s, c);
  if (res.ran && LIVE_RUN[res.win]) Object.assign(fx, LIVE_RUN[res.win](s, res.facts || facts));
  adopt(s, c, fx);
  if (!rule) return { win: null, lines, asks: [], plan: null, message: res.message };
  lines.push('Kural ' + rule.id + ' seçildi: ' + rule.name + '.');
  for (const q of res.asks) lines.push('Kararınız istendi: ' + q.title);
  const plan = effectsPlan(s, fx, { risk: false, now });
  plan.notes.forEach(n => lines.push(n));
  // Karar sizden geldiyse ya da olay bekletiliyorsa satış nöbetçiye bırakılmaz.
  const left = leaveSells && !approved && !hold ? plan.calls.filter(isSell) : [];
  if (left.length) { plan.calls = plan.calls.filter(x => !left.includes(x)); plan.notes.push('Bu satışı sunucudaki nöbetçi gönderir: ' + left.map(x => x.label).join(', ') + '.'); lines.push(plan.notes[plan.notes.length - 1]); }
  if (res.ran && !plan.calls.length && !plan.notes.length && !res.asks.length) lines.push('Kural ' + rule.id + ' çalıştı ama panel bu kuralın işini canlı bağlantıda henüz yapamıyor.');
  // Sorulacak işler: bekletilen olayda bütün işler, öbür olayda yalnız satışlar.
  const asked = approved ? [] : hold ? plan.calls : selfSell ? [] : plan.calls.filter(isSell);
  const auto = plan.calls.filter(x => !asked.includes(x)), asks = [...res.asks], coin = facts.coin;
  if (asked.length) {
    const open = s.queue.find(q => q.liveEvent && q.liveEvent.ev === event.ev && (q.liveEvent.facts || {}).coin === coin);
    if (open) lines.push('Bu olay için kararınız zaten bekleniyor.');
    else {
      const what = asked.map(x => x.label).join(', ');
      const body = hold ? 'Panel bağlanırken ya da uzun bir aradan sonra şu olayı gördü: ' + event.text + ' IKA şunu yapacak: ' + what + '.'
        : 'Şu olay oldu: ' + event.text + ' IKA şunu yapacak: ' + what + '. Panel bu satışı size sormadan göndermez.';
      const item = E.ask(s, rule.id, rule.name + ': IKA bu işi yapsın mı?', body, [{ label: 'Evet, yap', act: 'live_event' }, { label: 'Hayır, yapma', act: 'noop' }], { coin });
      // Kart gösterdiği satış tutarını da saklar. Onayda tutar büyüdüyse satış gitmez.
      item.liveEvent = { ev: event.ev, facts, text: event.text, usdt: r2(asked.filter(isSell).reduce((a, x) => a + (x.usdt || 0), 0)) };
      asks.push({ id: item.id, title: item.title });
      lines.push('Kararınız istendi: ' + item.title);
    }
  }
  // Ekrandaki "son değerlendirme" yalnız gerçekte olanı söyler. Motorun örnek cümlesi canlıda doğru değildir.
  if (res.ran && s.lastEval) s.lastEval = { ...s.lastEval, message: auto.length ? 'IKA şu işi gönderiyor: ' + auto.map(x => x.label).join(', ') + '. Sonucu "Geçmiş" bölümünde görün.' : res.asks.length ? res.message : asked.length ? 'IKA bu iş için kararınızı bekliyor.' : plan.notes[0] || 'Panel bu kuralın işini canlı bağlantıda henüz yapamıyor.' };
  const what = auto.map(x => x.label).join(', ');
  return { win: rule.id, name: rule.name, asks, lines,
    plan: auto.length ? { calls: auto, done: 'Kural ' + rule.id + ' çalıştı. Gönderilen iş: ' + what + '.', log: 'Kural ' + rule.id + ' için iş gönderildi: ' + what + '.', who: 'IKA', ...(auto.some(isPause) ? { mark: 'stop' } : {}) } : null };
}

/* Ayar taslağı kaydedilir. Ayarlar panelin kendi kaydıdır ve Freqtrade'in ayarını değiştirmez.
   Motor taslağı durumun bir kopyasında işler. Gerçek duruma yalnız ayarlar, sınırlar ve kararlar geçer.
   Motorun kopyada yaptığı satış ve durdurma geçmez. O işler olay olarak yeniden doğar. */
export function liveDraft(E, s, draft) {
  const c = structuredClone(s), last = s.lastEval;
  const res = E.submitDraft(c, draft, { copy: true });
  if (!res.ok) return res;
  const asked = c.queue.filter(q => !s.queue.some(x => x.id === q.id));
  adopt(s, c, diffEffects(s, c));
  // Motorun kopyadaki cümlesi canlıda doğru değildir. Ekrandaki son değerlendirme değişmez.
  if (!res.queued) s.lastEval = last;
  if (res.queued) { asked.forEach(q => E.log(s, q.ruleId, 'Kararınız istendi: ' + q.title, 'IKA')); return res; }
  E.log(s, 'K15', 'Ayar sürümü ' + s.paramsVersion + ' geçerli oldu.', 'Siz');
  return { ...res, msg: 'Değişiklik uygulandı. Riski artırmıyor.' };
}

/* Kural taslağı canlıda kaydedilir. Kural panelin kendi kaydıdır. Sunucuya istek gitmez.
   Riski artıran değişiklik son onay ister. Yeni kural yalnız sonraki olaylarda çalışır. */
export function liveRule(E, s, draft) {
  const c = structuredClone(s), last = s.lastEval;
  const res = E.submitRule(c, draft, { copy: true });
  if (!res.ok) return res;
  const asked = c.queue.filter(q => !s.queue.some(x => x.id === q.id));
  adopt(s, c, diffEffects(s, c));
  if (res.queued) { asked.forEach(q => E.log(s, q.ruleId, 'Kararınız istendi: ' + q.title, 'IKA')); return res; }
  s.lastEval = last;
  // Motor değişikliği kopyanın kaydına yazdı. Aynı satır gerçek kayda geçer.
  const line = c.events[0] && /Kural sürümü/.test(c.events[0].text) ? c.events[0].text : 'Kural sürümü ' + s.rulesVersion + ' geçerli oldu.';
  E.log(s, 'K15', line, 'Siz');
  return res;
}

/* Karar seçeneğinin canlıdaki karşılığı. Motor bu işleri örnekte yalnız canlandırır. */
function optionEffects(s, item, opt) {
  switch (opt.act) {
    case 'resume_entry': case 'resume_halt': return { start: true };
    case 'unlock': return { unlocks: [{ coin: item.coin, key: item.ruleId }] };
    case 'restart_ft': return { notes: ['Panel Freqtrade\'i yeniden başlatamaz. Sunucuyu sunucu yöneticisi yeniden başlatır.'] };
    case 'add_coin': return {};
    case 'noop': case 'run_rule': case 'raise': case 'apply_params': case 'apply_rule': case 'live_event': return {};
    default: return { notes: ['Panel bu kararın işini canlı bağlantıda henüz yapamıyor.'] };
  }
}

/* Kararınız uygulanır. Kararı siz verdiğiniz için riski artıran iş de plana girer. */
export function liveResolve(E, s, id, index, now = Date.now()) {
  const c = structuredClone(s), item = c.queue.find(q => q.id === id), before = liveView(s), old = s.params, last = s.lastEval;
  if (!item) return { ok: false, msg: 'Bu karar daha önce işlendi.' };
  const opt = item.options[Number(index)];
  if (!opt) return { ok: false, msg: 'Bu seçenek tanınmıyor.' };
  // Kart açıldıktan sonra kurallar değiştiyse kartın işi artık yazdığı iş olmayabilir. Kart kapanır.
  if (item.rulesVersion !== s.rulesVersion && (opt.act === 'run_rule' || opt.act === 'live_event')) {
    s.queue = s.queue.filter(q => q.id !== id);
    return { ok: false, msg: 'Kurallar değişti. Bu karar artık geçerli değil. Sorun sürüyorsa IKA yeniden sorar.' };
  }
  const msg = E.resolve(c, item, opt), done = !c.queue.some(q => q.id === id);
  const fx = diffEffects(s, c), extra = done ? optionEffects(s, item, opt) : {};
  // Aynı kilit iki yoldan gelebilir. Kilit bir kez açılır.
  for (const u of extra.unlocks || []) if (!fx.unlocks.some(x => x.coin === u.coin && x.key === u.key)) fx.unlocks.push(u); fx.start = !!extra.start; fx.notes = extra.notes || [];
  // K14: onay coini nöbetçi üzerinden listeye ekler. Ret adayı nöbetçiye bildirir. Coinin sınırı panelin kaydına yazılır.
  if (done && item.ruleId === 'K14' && item.coin && (opt.act === 'add_coin' || opt.act === 'noop')) {
    fx.coinKarar = { coin: item.coin, karar: opt.act === 'add_coin' ? 'onayla' : 'reddet' };
    if (opt.act === 'add_coin') s.capMemo = { ...(s.capMemo || {}), [item.coin]: s.params.newCoinCap };
  }
  if (done && opt.act === 'run_rule' && LIVE_RUN[item.ruleId] && item.ctx) Object.assign(fx, LIVE_RUN[item.ruleId](s, item.ctx.facts || {}));
  adopt(s, c, fx);
  // Motor kararı reddettiyse nedenini söyler. O zaman hiçbir iş gönderilmez.
  if (!done) return { ok: false, msg: typeof msg === 'string' && msg ? msg : 'Karar uygulanmadı.' };
  const label = 'Kararınız: ' + opt.label + '.';
  // Bağlanırken sorulan iş şimdi yeniden değerlendirilir. Koşul artık sağlanmıyorsa iş yapılmaz.
  if (opt.act === 'live_event') {
    const again = liveReact(E, s, item.liveEvent, now, { approved: true });
    const sum = again.plan ? r2(again.plan.calls.filter(isSell).reduce((a, x) => a + (x.usdt || 0), 0)) : 0;
    // Kart bir tutar gösterdi. Tutar sonradan büyüdüyse satış gitmez ve IKA yeni tutarla yeniden sorar.
    if (again.plan && item.liveEvent.usdt != null && grew(sum, item.liveEvent.usdt)) {
      liveReact(E, s, item.liveEvent, now);
      return { ok: true, label, notes: ['Satılacak tutar büyüdü. İş yapılmadı. IKA yeni tutarla yeniden sordu.'], plan: null };
    }
    return { ok: true, label, notes: again.plan ? [] : ['Koşul artık sağlanmıyor. İş yapılmadı.'], plan: again.plan ? { ...again.plan, who: 'Siz' } : null };
  }
  // Onaylanan ayar satış ya da durdurma doğurabilir. Bu işler doğrudan gitmez, olay olarak yeniden doğar.
  if (opt.act === 'apply_params') {
    s.lastEval = last;
    const events = settingEvents(before, old, s);
    return { ok: true, label, notes: ['Ayar sürümü ' + s.paramsVersion + ' geçerli oldu.'], plan: null, events };
  }
  // Onaylanan kural değişikliği yalnız panelin kaydını değiştirir. Sunucuya istek gitmez.
  if (opt.act === 'apply_rule') { s.lastEval = last; return { ok: true, label, notes: ['Kural sürümü ' + s.rulesVersion + ' geçerli oldu.'], plan: null }; }
  const plan = effectsPlan(s, fx, { risk: true, now });
  return { ok: true, label, notes: plan.notes,
    plan: plan.calls.length ? { calls: plan.calls, done: label + ' Yapılan iş: ' + plan.calls.map(x => x.label).join(', ') + '.', log: label + ' Yapılan iş: ' + plan.calls.map(x => x.label).join(', ') + '.', mark: fx.start ? 'resume' : fx.pause ? 'stop' : undefined } : null };
}
