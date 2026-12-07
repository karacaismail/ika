import os; H=os.path.dirname(os.path.abspath(__file__))+'/'
p=H+'ui.js'; t=open(p).read()
def rep(a,b):
    global t
    assert a in t, a[:60]; t=t.replace(a,b,1)
rep("""['olaylar', 'Olaylar'], ['kurallar', 'Kurallar'], ['ayarlar', 'Ayarlar'],""", """['olaylar', 'Olaylar'], ['kurallar', 'Kurallar'], ['akis', 'Akış'], ['ayarlar', 'Ayarlar'],""")
rep("""  ayarlar: '<path d="M4 6h7""", """  akis: '<rect x="2.5" y="3" width="5" height="4" rx="1"/><rect x="12.5" y="3" width="5" height="4" rx="1"/><rect x="7.5" y="13" width="5" height="4" rx="1"/><path d="M7.5 5h5M5 7v2.5a1.5 1.5 0 001.5 1.5h7a1.5 1.5 0 001.5-1.5V7M10 11v2"/>',
  ayarlar: '<path d="M4 6h7""")
rep("""kurallar: viewKurallar, ayarlar: viewAyarlar };""", """kurallar: viewKurallar, akis: viewAkis, ayarlar: viewAyarlar };""")
rep("/* ---------- Tıklamalar ---------- */", open(H+'flow-view.js').read() + "\n/* ---------- Tıklamalar ---------- */")
rep("""  ...RULE_ACTIONS,""", """  ...RULE_ACTIONS,
  ...FLOW_ACTIONS,""")
rep("""'<div class="card"><div class="card-head"><h2>Son değerlendirme</h2><span class="small soft">Olay: ' + esc(E.EVENTS[r.ev]) + '</span></div>' +""",
"""'<div class="card"><div class="card-head"><h2>Son değerlendirme</h2><span class="small soft">Olay: ' + esc(E.EVENTS[r.ev]) + '</span><button type="button" class="btn" data-act="flow-last">Akışta göster</button></div>' +""")
rep("""  'reset-demo': () => { s = E.initialState();""", """  'reset-demo': () => { flow = null; s = E.initialState();""")
rep("returnFocus = null; returnKey = null; rd = null;", "returnFocus = null; returnKey = null; if (rd && !rd.inFlow) rd = null;")
rep("'reset-demo': () => { flow = null; s = E.initialState();", "'reset-demo': () => { flow = null; rd = null; s = E.initialState();")
open(p,'w').write(t); print('flow ok')
