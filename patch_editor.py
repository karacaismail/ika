import os; H=os.path.dirname(os.path.abspath(__file__))+'/'
# Görsel editör bölümü: React Flow ve ELK ayrı dosyadadır (ika-editor.js). Panel o dosyayı yalnız bu bölüm açılınca yükler.
p=H+'ui.js'; t=open(p).read()
def rep(a,b):
    global t
    assert t.count(a)==1, a[:80]; t=t.replace(a,b,1)
rep("""['kurallar', 'Kurallar'], ['akis', 'Akış'],""", """['kurallar', 'Kurallar'], ['editor', 'Editör'], ['akis', 'Akış'],""")
rep("""  akis: '<rect""", """  editor: '<rect x="7" y="2.5" width="6" height="4" rx="1"/><rect x="2.5" y="13.5" width="6" height="4" rx="1"/><rect x="11.5" y="13.5" width="6" height="4" rx="1"/><path d="M10 6.5v3.5M5.5 13.5V12a2 2 0 012-2h5a2 2 0 012 2v1.5"/>',
  akis: '<rect""")
rep("""kurallar: viewKurallar, akis: viewAkis,""", """kurallar: viewKurallar, editor: viewEditor, akis: viewAkis,""")
rep("""/* ---------- Çizim ---------- */""", """/* ---------- Görsel editör ----------
   Editör ayrı bir dosyadır: ika-editor.js. Bu dosya ika-panel.html ile aynı klasörde durur.
   Panel dosyayı yalnız bu bölüm ilk kez açılınca yükler. Editör kuralları motora "submitRule" ile gönderir. */
let editorLoad = 'idle';      // idle, loading, ready, missing, broken
let editorOpen = null;        // editör yüklenince açılacak kural
function viewEditor() {
  const why = editorLoad === 'missing'
    ? '<p>"ika-editor.js" dosyası bulunamadı. Dosya "ika-panel.html" ile aynı klasörde olmalı. Dosyayı aynı klasöre koyun.</p>'
    : '<p>"ika-editor.js" dosyası yüklendi ama çalışmadı. Dosya bozuk ya da eski olabilir. Dosyayı yeniden kopyalayın.</p>';
  const msg = editorLoad === 'missing' || editorLoad === 'broken'
    ? '<div class="note-box" role="alert"><p><strong>Editör açılamadı.</strong></p>' + why + '<div class="btn-row"><button type="button" class="btn" data-act="editor-retry">Yeniden dene</button></div></div>'
    : '<p class="ed-loading" role="status">Editör yükleniyor.</p>';
  return pagehead('editor', 'Görsel editör', 'Kuralın koşullarını akış olarak görün ve değiştirin. Olay yukarıdadır. Koşullar aşağıda dallanır. Sonra karar sahibinde birleşir.') +
    '<div class="ed-mount" data-ed-mount>' + msg + '</div>';
}
function ensureEditor() {
  const el = $('[data-ed-mount]');
  if (!el || el.dataset.mounted) return;
  if (globalThis.IkaEditor) {
    try { el.innerHTML = ''; el.dataset.mounted = '1'; globalThis.IkaEditor.mount(el); }
    catch (e) { delete el.dataset.mounted; editorLoad = 'broken'; el.innerHTML = viewEditor().split('data-ed-mount>')[1].replace(/<\/div>$/, ''); return; }
    if (editorOpen) { const id = editorOpen; editorOpen = null; globalThis.IkaEditor.open(id); }
    return;
  }
  if (editorLoad !== 'idle') return;
  editorLoad = 'loading';
  const sc = document.createElement('script');
  sc.src = 'ika-editor.js';
  sc.onload = () => { editorLoad = globalThis.IkaEditor ? 'ready' : 'broken'; if (view === 'editor') render(); };
  sc.onerror = () => { editorLoad = 'missing'; sc.remove(); if (view === 'editor') render(); };
  document.head.appendChild(sc);
}
globalThis.IkaPanel = { get state() { return s; }, render: () => render(), toast: m => toast(m), showView: k => showView(k, true) };

/* ---------- Çizim ---------- */""")
# Editör bölümü bir kez kurulur. Sonra panel yeniden çizmez, yalnız yeniler.
rep("""    if (k === 'ayarlar') formVersion = s.paramsVersion;
    sec.innerHTML = VIEW_FN[k]();""", """    if (k === 'ayarlar') formVersion = s.paramsVersion;
    if (k === 'editor' && sec.querySelector('[data-ed-mount][data-mounted]')) { globalThis.IkaEditor.refresh(); continue; }
    sec.innerHTML = VIEW_FN[k]();
    if (k === 'editor') ensureEditor();""")
rep("""  'rule-edit': a => openRuleEditor(a),""", """  'rule-edit': a => openRuleEditor(a),
  'rule-visual': a => { editorOpen = a; showView('editor', true); if (globalThis.IkaEditor && $('[data-ed-mount][data-mounted]')) { editorOpen = null; globalThis.IkaEditor.open(a); } },
  'editor-retry': () => { editorLoad = 'idle'; render(); },""")
# Kurallar listesinde "Editörde aç" düğmesi
rep("""  const editBtn = r => r.locked ? '' : '<span class="btn-row"><button type="button" class="btn" data-act="rule-edit" data-arg="' + r.id + '">Düzenle<span class="sr-only"> ' + r.id + '</span></button>' + copyBtn(r) + '</span>';""",
"""  const editBtn = r => r.locked ? '' : '<span class="btn-row"><button type="button" class="btn" data-act="rule-edit" data-arg="' + r.id + '">Düzenle<span class="sr-only"> ' + r.id + '</span></button><button type="button" class="btn" data-act="rule-visual" data-arg="' + r.id + '">Editörde aç<span class="sr-only"> ' + r.id + '</span></button>' + copyBtn(r) + '</span>';""")
open(p,'w').write(t); print('editor ok')
s=H+'shell.html'; h=open(s).read()
a='<section class="view" data-view="akis"'
if 'data-view="editor"' not in h:
    assert h.count(a)==1; h=h.replace(a,'<section class="view" data-view="editor" aria-labelledby="h-editor" hidden></section>\n      '+a,1); open(s,'w').write(h)
# Bağlantılı kural eski düzenleyicide gösterilemez. Bu kural görsel editörde açılır.
t=open(p).read()
def rep2(a,b):
    global t
    assert t.count(a)==1, a[:80]; t=t.replace(a,b,1)
rep2("""function openRuleEditor(id) {
  const next = buildRd(id); if (!next) return;""", """function hasRefs(id) { const r = E.ruleById(id, s); return !!r && E.treeRefs(E.ruleUserTree(s, r, r.events[0]) || E.ALL()).length > 0; }
function openRuleEditor(id) {
  if (hasRefs(id)) { toast('Bu kural başka bir kurala bağlı. Bağlantılı kural görsel editörde açılır.'); ACTIONS['rule-visual'](id); return; }
  const next = buildRd(id); if (!next) return;""")
rep2("""  'flow-edit': a => openFlowEdit(a),""", """  'flow-edit': a => { if (hasRefs(a)) { toast('Bu kural başka bir kurala bağlı. Bağlantılı kural görsel editörde açılır.'); ACTIONS['rule-visual'](a); return; } openFlowEdit(a); },""")
open(p,'w').write(t); print('refs redirect ok')
