/* Canlı kayıt. Panelin kendi kayıtları tarayıcıda saklanır: coin sınırları, ayarlar, verilmiş kararlar ve olay kaydı.
   Borsanın verisi saklanmaz. O veri her zaman sunucudan okunur. Parola ve oturum anahtarı bu kayda girmez.
   Bekleyen kararlar saklanmaz. Bekleyen karar gerçek komut taşır ve okunan kayda bu kadar güvenilmez.
   Süren sorunu panel yeniden bağlanınca yeniden sorar.
   Kayıt bir sunucuya aittir. Her sunucunun kaydı ayrı anahtarda durur.
   Okunan her alan denetlenir. Bozuk alan atılır. Sınırın dışındaki ayar ve en büyük payı geçen coin sınırı yüklenmez. */
export const LIVE_STORE = 'ika-canli-kayit-v1';
export const liveKey = base => LIVE_STORE + ':' + base;
const MAX = { done: 100, events: 300, file: 1000000, count: 1e9 };
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const str = x => typeof x === 'string', num = x => typeof x === 'number' && Number.isFinite(x);
const count = x => Number.isInteger(x) && x >= 0 && x <= MAX.count;
const COIN = /^[A-Z0-9]{1,12}$/;

/* Durumun saklanan kısmı. Aynı durum hep aynı metni verir. Böylece değişmeyen kayıt yeniden yazılmaz. */
export function exportLive(s, base) {
  const caps = { ...(s.capMemo || {}) };
  if (s.live) for (const c of s.coins) caps[c.id] = c.cap;
  return { v: 1, base, params: { ...s.params }, paramsVersion: s.paramsVersion, pv: s.pv, seq: s.seq, caps,
    done: s.done.slice(0, MAX.done), events: s.events.slice(0, MAX.events) };
}

/* Ayarlar tek tek denetlenir. Sınırın dışındaki ya da birbiriyle çelişen ayar yüklenmez. */
function paramsOk(E, p) {
  for (const d of E.PARAMS) {
    const v = p[d.key], f = 10 ** d.dec;
    if (!num(v) || v < d.min || v > d.max || Math.round(v * f) / f !== v) return false;
  }
  return p.tradeRisk <= p.openRisk && p.dayLoss < p.drawdown && p.newCoinCap <= p.maxCoin;
}
const event = e => isObj(e) && count(e.n) && str(e.time) && str(e.ruleId) && str(e.text) && str(e.who);
// Verilmiş karar yalnız gösterilir. Düğme taşımaz. Bu yüzden yalnız gösterilen alanları alınır.
const past = q => (isObj(q) && str(q.id) && /^q\d+$/.test(q.id) && str(q.title) && str(q.ruleId)
  ? { id: q.id, ruleId: q.ruleId, title: q.title, body: str(q.body) ? q.body : '', options: [], coin: str(q.coin) ? q.coin : null, created: str(q.created) ? q.created : '', result: str(q.result) ? q.result : '', by: str(q.by) ? q.by : '' } : null);

/* Kayıt duruma yüklenir. Sonuç kaydın yüklenip yüklenmediğini söyler.
   "newer" açıksa ayarlar yalnız kayıttaki sürüm daha yeniyse alınır. Başka sekmeden gelen kayıt böyle okunur. */
export function importLive(E, s, data, base, { newer = false } = {}) {
  if (!isObj(data) || data.v !== 1 || !str(base) || !base || data.base !== base) return { ok: false };
  if (!isObj(data.params)) return { ok: false };
  let paramsDropped = false;
  const p = {}; for (const d of E.PARAMS) p[d.key] = data.params[d.key];
  if (!paramsOk(E, p) || !count(data.paramsVersion)) paramsDropped = true;
  else if (!newer || data.paramsVersion > s.paramsVersion) { s.params = p; if (data.paramsVersion > s.paramsVersion) s.paramsVersion = data.paramsVersion; }
  // Saklanan sınır en büyük payı geçemez.
  const caps = {};
  if (isObj(data.caps)) for (const [k, v] of Object.entries(data.caps)) if (COIN.test(k) && num(v) && v >= 0 && v <= 100) caps[k] = Math.min(v, s.params.maxCoin);
  s.capMemo = caps;
  for (const c of s.coins) if (s.live && caps[c.id] != null) c.cap = caps[c.id];
  s.done = Array.isArray(data.done) ? data.done.map(past).filter(Boolean).slice(0, MAX.done) : [];
  s.events = Array.isArray(data.events) ? data.events.filter(event).slice(0, MAX.events) : [];
  // Yeni karar ve yeni olay eski numarayı almaz.
  const top = Math.max(0, ...s.events.map(e => e.n), ...[...s.queue, ...s.done].map(q => Number(String(q.id).slice(1)) || 0));
  s.seq = Math.min(MAX.count, Math.max(s.seq, count(data.seq) ? data.seq : 0, top));
  if (count(data.pv) && data.pv > s.pv) s.pv = data.pv;
  return { ok: true, paramsDropped };
}

/* Yedek dosyası. Dosya kuralları ve canlı kaydı taşır. Dosyada sunucu adresi ve olay kaydı vardır. */
export function makeBackup(E, s, base, now = Date.now()) {
  return JSON.stringify({ kind: 'ika-yedek', v: 1, savedAt: new Date(now).toISOString(), live: exportLive(s, base), rules: E.exportRules(s) }, null, 1);
}
/* Yedek dosyası okunur ve denetlenir. Sonuç hiçbir şeyi değiştirmez.
   "s" şimdiki durumdur. Sonuç, yedeğin şimdiki duruma göre riski nerede artırdığını tek tek söyler. */
export function readBackup(E, text, base, s) {
  const bad = msg => ({ ok: false, msg });
  if (!str(text) || text.length > MAX.file) return bad('Dosya çok büyük ya da okunamadı.');
  let d = null; try { d = JSON.parse(text); } catch (e) { d = null; }
  if (!isObj(d) || d.kind !== 'ika-yedek' || d.v !== 1 || !isObj(d.live)) return bad('Bu dosya bir IKA yedeği değil.');
  if (d.live.base !== base) return bad('Bu yedek başka bir sunucuya ait. Panel bu yedeği yüklemez.');
  const probe = E.initialState(); probe.coins = [];
  const res = importLive(E, probe, d.live, base);
  if (!res.ok) return bad('Yedekteki kayıt okunamadı.');
  if (res.paramsDropped) return bad('Yedekteki ayarlar geçerli değil. Panel bu yedeği yüklemez.');
  let rules = null; try { const r = E.importRules(E.initialState(), d.rules); rules = r && r.ok && !r.dropped ? d.rules : null; } catch (e) { rules = null; }
  if (!rules) return bad('Yedekteki kurallar okunamadı ya da denetimden geçmedi.');
  // Riski artıran değişiklikler: gevşeyen ayarlar, artan coin sınırları ve değişen kurallar.
  const risks = [], unit = (v, k) => (E.PARAM_BY_KEY[k].unit === '%' ? 'yüzde ' : '') + v;
  for (const def of E.PARAMS) {
    const now = s.params[def.key], v = probe.params[def.key];
    if (v !== now && def.risk !== 'none' && (v > now) === (def.risk === 'up')) risks.push(def.label + ': ' + unit(now, def.key) + ' yerine ' + unit(v, def.key) + '.');
  }
  const capNow = id => { const c = s.coins.find(x => x.id === id); return c ? c.cap : (s.capMemo || {})[id] != null ? s.capMemo[id] : s.params.maxCoin; };
  const known = new Set([...s.coins.map(c => c.id), ...Object.keys(s.capMemo || {}), ...Object.keys(probe.capMemo)]);
  for (const id of known) {
    const now = capNow(id), v = probe.capMemo[id] != null ? probe.capMemo[id] : probe.params.maxCoin;
    if (v > now) risks.push(id + ' üst sınırı: yüzde ' + now + ' yerine yüzde ' + v + '.');
  }
  const rulesChange = JSON.stringify(E.exportRules(s)) !== JSON.stringify(rules);
  if (rulesChange) risks.push('Kurallar yedekteki kurallarla değişir. Panel kural farkını tek tek gösteremez.');
  const caps = Object.entries(probe.capMemo).filter(([, v]) => v !== probe.params.maxCoin).map(([k, v]) => k + ' yüzde ' + v);
  const summary = 'Yedek tarihi: ' + (str(d.savedAt) ? d.savedAt.slice(0, 10) : 'bilinmiyor') + '. ' + (caps.length ? 'Yedekteki coin sınırları: ' + caps.join(', ') + '.' : 'Yedekte değiştirilmiş coin sınırı yok.');
  // Tarayıcıya dosyanın kendisi değil, denetimden geçen kayıt yazılır.
  const live = { v: 1, base, params: probe.params, paramsVersion: probe.paramsVersion, pv: probe.pv, seq: probe.seq, caps: probe.capMemo, done: probe.done, events: probe.events };
  return { ok: true, live, rules, summary, risks };
}
