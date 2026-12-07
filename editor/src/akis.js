/* Editörün içindeki akış: kural bir örnek olayda denenir.
   Örnek, durumun kopyasında çalışır. Gerçek durum değişmez.
   Bu dosya yalnız hesap yapar. Ekranı main.jsx çizer. */
const En = () => globalThis.IkaEngine;

// Kuralın adı cümlenin öznesidir. Örnek: "Günlük kayıp sınırı (K04) seçildi."
export const STATUS = {
  win: 'seçildi.', blocker: 'engel olarak seçildi.', 'met-lower': 'sağlandı. Önceliği düşük olduğu için seçilmedi.',
  unknown: 'denetlendi. Sonucu bilinmiyor.', unmet: 'sağlanmadı.', conflict: 'başka bir kuralla çelişti.',
};

/* Düzenlenen kuralın kimliği. Yeni kurala motor sıradaki kimliği verir. */
export function draftId(s, d) { return d.custom && d.isNew ? 'K' + (s.ruleSeq + 1) : d.id; }

/* Kuralın dinlediği olayı üreten örnekler. Her örnek kopyada bir kez çalışır. */
export function examplesFor(s, events) {
  const E = En(), out = [];
  for (const sim of E.SIMS) {
    const c = structuredClone(s), before = c.lastEval;
    let msg = '';
    try { msg = sim.run(c); } catch (e) { continue; }
    const res = c.lastEval !== before ? c.lastEval : null;
    if (res && events.includes(res.ev)) out.push({ key: sim.key, label: sim.label(s), res, msg });
  }
  return out;
}

/* Kararı kim verir: kısa ve tek cümle. */
export function whoText(x) {
  if (x.conflict && x.conflict.length) return 'Kurallar çelişiyor. Kimse karar vermez.';
  if (x.who === 'none') return x.outcome === 'block' || x.level === 'E' ? 'Engel. Kimse karar veremez.' : 'Karar gerekmedi.';
  return { ika: 'IKA karar verir.', user: 'Siz karar verirsiniz.', 'ika-then-user': 'IKA yaptı. Sonraki adım sizde.' }[x.who] || 'Bilinmiyor.';
}

/* Taslak kural örnekte denenir. "Önce" bugünkü kurallarla, "Sonra" taslakla hesaplanır. */
export function tryDraft(s, res, draft) {
  const E = En();
  // Bozuk bir taslak motoru durdurabilir. O zaman editör kapanmaz, hata yazılır.
  let before, p;
  try { before = E.replayDecision(s, res).x; p = E.previewRuleChange(s, res, draft); }
  catch (e) { return { before: null, after: null, errors: ['Kural bu örnekte çalışmadı. Koşulları denetleyin.'], risk: null }; }
  if (!p.ok) return { before, after: null, errors: [...new Set(p.errors)], risk: null };
  return { before, after: p.x, errors: [], risk: p.risk };
}

/* Önce ve sonra karşılaştırması. Kuralın kimliği yeni kuralda motorun verdiği kimliktir. */
export function compare(before, after, id) {
  const mine = x => x.rules.find(r => r.id === id);
  const ra = mine(before), rb = mine(after);
  const res = r => r ? (r.result === true ? 'Sağlandı' : r.result === false ? 'Sağlanmadı' : 'Bilinmiyor') : 'Kural yok';
  const lv = x => x.level == null ? 'Yok' : x.level === 'E' ? 'Engel' : 'Düzey ' + x.level;
  const rows = [
    { label: 'Bu kuralın koşulu', before: res(ra), after: res(rb) },
    { label: 'Seçilen kural', before: before.win || 'Yok', after: after.win || 'Yok' },
    { label: 'Kararı kim verir', before: whoText(before), after: whoText(after) },
    { label: 'Karar düzeyi', before: lv(before), after: lv(after) },
  ].map(r => ({ ...r, changed: r.before !== r.after }));
  const changed = rows.slice(1).some(r => r.changed);
  const summary = changed ? 'Bu değişiklik bu örneğin sonucunu değiştirir.'
    : rows[0].changed ? 'Bu kuralın koşul sonucu değişir. Seçilen kural ve karar aynı kalır.' : 'Bu örneğin sonucu değişmez.';
  return { rows, changed, summary };
}

/* Akışın beş adımı. Her adım başlık ve düz cümlelerdir. */
export function steps(x, id) {
  const E = En(), p = x.params;
  const fieldsOf = (n, out) => { if (n.all || n.any) (n.all || n.any).forEach(k => fieldsOf(k, out)); else if (n.not) fieldsOf(n.not, out); else if (n.field) out.add(n.field); return out; };
  const fields = new Set(); x.rules.forEach(r => fieldsOf(r.tree, fields));
  const facts = [...fields].filter(k => E.FACTS[k]).map(k => E.FACTS[k][0] + ' şu an ' + E.factValue(k, x.facts[k]) + '.');
  const rules = x.rules.map(r => ({
    id: r.id, mine: r.id === id, text: r.name + ' (' + r.id + ') ' + STATUS[r.status],
    why: r.failing.map(f => E.leafText(f, p) + '.' + (f.field ? ' Şu anki değer ' + E.factValue(f.field, x.facts[f.field]) + '.' : '')),
  }));
  return [
    { title: 'Olay geldi', lines: [x.evName + '.'].concat(facts) },
    { title: 'Koşullar denetlendi', lines: ['Bu olayı ' + x.rules.length + ' açık kural dinliyor.']
      .concat(id && !rules.some(r => r.mine) ? ['Düzenlediğiniz kural ' + id + ' bu örnekte denetlenmedi. Kural kapalıysa denetlenmez.'] : []), rules },
    { title: 'Kural seçildi', lines: [x.selection.reason] },
    { title: 'Kararı kim verir', lines: [whoText(x)].concat(x.whyLevel) },
    { title: 'Sonuç', lines: [x.message].concat(x.action ? ['Kuralın işi şudur: ' + x.action] : []) },
  ];
}
