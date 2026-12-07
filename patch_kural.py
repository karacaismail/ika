# Pencereli kural düzenleyiciyi ortak dosyaya taşır.
# Önceki yamalar düzenleyiciyi ui.js içine yazar. Bu yama o bölümü siler.
# Yerine ortak dosyayı (kural-penceresi.js) ve küçük bir bağlantı kodunu koyar.
# Yeni düzen taslağı da aynı ortak dosyayı kullanır.
import os, re
H = os.path.dirname(os.path.abspath(__file__)) + '/'
p = H + 'ui.js'; s = open(p).read()

START = '/* ---------- Kural düzenleyici ----------'
END = '/* ---------- Karar akışı ----------'
assert s.count(START) == 1 and s.count(END) == 1, 'bölüm sınırı bulunamadı'
a, b = s.index(START), s.index(END)
old = s[a:b]
assert 'const RULE_ACTIONS = {' in old and "dlg.addEventListener('cancel'" in old

# Bölümün dışındaki eski bildirimler kalkar. Taslak ve listeler artık ortak dosyadadır.
head, tail = s[:a], s[b:]
for line in ("let rd = null;          // kural düzenleyicinin taslağı\n", "const csReg = {};       // açılır listeler\n"):
    assert head.count(line) == 1, 'MISSING: ' + line
    head = head.replace(line, '')

# Bölüm dışındaki kod taslağı "RE.rd" adıyla okur ve yazar.
def fix(t):
    t = re.sub(r'(?<![\w.$])rd(?![\w$])', 'RE.rd', t)
    t = re.sub(r'(?<![\w.$])focusAfter(?=\s*=[^=])', 'RE.focusAfter', t)
    t = re.sub(r'(?<![\w.$])ruleInput\(', 'RE.ruleInput(', t)
    return t
head, tail = fix(head), fix(tail)

module = open(H + 'kural-penceresi.js').read()
adapter = '''
/* ---------- Kural düzenleyicinin bağlantısı ----------
   Düzenleyici kural-penceresi.js dosyasındadır. Bu panel ona kendi araçlarını verir. */
const RE = globalThis.IkaKuralPenceresi.create({
  state: () => s, esc, toast, head, timeText, treeText, resChip, parse,
  openDialog, closeDialog, render: () => render(),
  afterQueued: () => showView('kararlar', true),
  onLinkedRule: id => ACTIONS['rule-visual'](id),
  get dlg() { return dlg; },
  flow: { editorHtml: () => flowEditorHtml(), fillPreview: fresh => fillFlowPreview(fresh), save: () => saveFlowRule() },
});
const { LEVEL_WHO, buildRd, conflictHtml, coreHtml, groupHtml, hasRefs, levelsFor, nodeAt, parsePath, radio, rdTimeout, ruleDraft, toEngine } = RE;
const RULE_ACTIONS = {
  ...RE.actions,
  'rule-new': () => RE.openRuleEditor(null),
  'rule-copy': a => RE.openRuleCopy(a),
  'rule-edit': a => RE.openRuleEditor(a),
'''
# Bugünkü panele özgü eylemler eski bölümden aynen alınır.
own = [l for l in old.split('\n') if re.match(r"\s+'(rule-visual|editor-retry|grafik-retry)':", l)]
assert len(own) == 3, own
adapter += '\n'.join(own) + '\n};\n'
adapter += '''document.addEventListener('keydown', e => RE.keydown(e));
document.addEventListener('pointerdown', e => RE.pointerdown(e));
dlg.addEventListener('cancel', e => RE.cancel(e));

'''
s = head + module + adapter + tail
assert '</script' not in module
open(p, 'w').write(s); print('ok')
