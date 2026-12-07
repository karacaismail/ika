/* Editör taslağı. Kaydedilmemiş değişiklik tarayıcıda saklanır.
   Sayfa kapanırsa ya da kural başka yerde değişirse taslak kaybolmaz.
   Her kural için bir taslak tutulur. Yeni kuralın taslağı "yeni" adıyla tutulur.
   En yeni 10 taslak saklanır. Bozuk kayıt okunmaz. */
export const DRAFT_KEY = 'ika-editor-taslak-v1', DRAFT_MAX = 10;

export const draftKey = d => (d.isNew ? 'yeni' : String(d.id));

// Taslak durum nesnesini (st) taşımaz. Durum her açılışta panelden gelir.
export function pack(d, base) {
  const { st, ...rest } = d;
  return { v: 1, base, d: JSON.parse(JSON.stringify(rest)), at: Date.now() };
}

function readAll(store) {
  try {
    const raw = store && store.getItem(DRAFT_KEY);
    const all = raw ? JSON.parse(raw) : {};
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch (e) { return {}; }
}
function writeAll(store, all) {
  try { store.setItem(DRAFT_KEY, JSON.stringify(all)); return true; } catch (e) { return false; }
}

const isGroup = n => n && n.k === 'group' && Array.isArray(n.kids);
// Kimlik yalnız harf, rakam ve tire taşır. Aynı kimlik iki kez geçmez.
function modelOk(n, depth = 0, ids = new Set()) {
  if (!n || typeof n !== 'object' || depth > 20 || typeof n.id !== 'string' || !/^[\w-]+$/.test(n.id) || ids.has(n.id)) return false;
  ids.add(n.id);
  if (n.k === 'group') return ['all', 'any'].includes(n.op) && Array.isArray(n.kids) && n.kids.every(k => modelOk(k, depth + 1, ids));
  if (n.k === 'ref') return typeof n.ref === 'string';
  return n.k === 'leaf' && typeof n.field === 'string';
}
export function validRecord(rec) {
  if (!rec || rec.v !== 1 || typeof rec.base !== 'string' || !rec.d || typeof rec.d !== 'object') return false;
  const d = rec.d, m = d.model;
  return typeof d.event === 'string' && !!m && Number.isInteger(m.seq) && isGroup(m.root) && modelOk(m.root);
}

export function readDraft(store, key) {
  const rec = readAll(store)[key];
  return validRecord(rec) ? rec : null;
}
export function writeDraft(store, key, rec) {
  const all = readAll(store); all[key] = rec;
  const keys = Object.keys(all).filter(k => validRecord(all[k])).sort((a, b) => all[b].at - all[a].at).slice(0, DRAFT_MAX);
  return writeAll(store, Object.fromEntries(keys.map(k => [k, all[k]])));
}
export function dropDraft(store, key) {
  const all = readAll(store); if (!(key in all)) return true;
  delete all[key]; return writeAll(store, all);
}
