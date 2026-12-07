import os; H=os.path.dirname(os.path.abspath(__file__))+'/'
p=H+'ui.js'; t=open(p).read()
def rep(a,b):
    global t
    assert t.count(a)==1, a[:80]; t=t.replace(a,b,1)
# Kurallar tarayıcıda saklanır
rep("""showView((location.hash || '#ozet').slice(1));""", """/* ---------- Kuralları tarayıcıda saklama ----------
   Kurallar her değişiklikte bu tarayıcıya yazılır. Açılışta geri yüklenir ve yeniden denetlenir.
   Bekleyen onaylar, portföy ve kayıt saklanmaz. Tarayıcı kayda izin vermezse panel yine çalışır. */
const RULE_STORE = 'ika-panel-kurallar-v1';
let savedRules = null;
// Kayıt tam yüklenemediyse eski kayıt korunur. Siz bir kuralı değiştirene kadar üzerine yazılmaz.
let holdExport = null;
// Başka sekme kuralları değiştirirse bu sekme artık yazmaz. Böylece iki sekme birbirinin kaydını silmez.
let otherTab = false;
function saveRules() {
  if (otherTab) return;
  try {
    const j = JSON.stringify(E.exportRules(s));
    if (holdExport !== null) { if (j === holdExport) return; holdExport = null; }
    if (j !== savedRules) { localStorage.setItem(RULE_STORE, j); savedRules = j; }
  } catch (e) { /* kayıt yapılamadı */ }
}
function loadRules() {
  let raw = null; try { raw = localStorage.getItem(RULE_STORE); } catch (e) { return; }
  if (!raw) return;
  let data = null; try { data = JSON.parse(raw); } catch (e) { data = null; }
  let r = null;
  try { r = E.importRules(s, data); } catch (e) { r = null; s = E.initialState(); }
  if (!r || !r.ok) {
    holdExport = JSON.stringify(E.exportRules(s));
    toast('Kayıtlı kurallar okunamadı. Hazır kurallar kullanılıyor. Bir kuralı değiştirince eski kayıt silinir.');
    return;
  }
  savedRules = raw;
  if (r.dropped) {
    holdExport = JSON.stringify(E.exportRules(s));
    toast('Kayıtlı ' + r.dropped + ' kural denetimden geçmedi. Bu kurallar yüklenmedi. Bir kuralı değiştirince bu kayıtlar silinir.');
  }
}
window.addEventListener('storage', e => {
  if (e.key !== RULE_STORE || otherTab) return;
  otherTab = true;
  toast('Kurallar başka bir sekmede değişti. Bu sekme artık kural kaydetmez. Sayfayı yenileyin.');
});
const renderBase = render;
render = function () { renderBase(); saveRules(); };
loadRules();
showView((location.hash || '#ozet').slice(1));""")
rep("""  'reset-demo': () => { flow = null; rd = null; s = E.initialState();""",
    """  'reset-demo': () => { flow = null; rd = null; try { localStorage.removeItem(RULE_STORE); localStorage.removeItem('ika-editor-taslak-v1'); } catch (e) { /* yok */ } savedRules = null; holdExport = null; s = E.initialState();""")
rep("""<p class="small soft">Kilitli kurallar güvenlik içindir. Bu kurallar değiştirilemez.</p>""",
    """<p class="small soft">Kilitli kurallar güvenlik içindir. Bu kurallar değiştirilemez.</p><p class="small soft">Kurallarınız bu tarayıcıda saklanır. Sayfayı yenileseniz de kalır. Bekleyen onaylar saklanmaz. "Örneği baştan başlat" düğmesi kayıtlı kuralları da siler.</p>""")
rep("render, showView, E, get draft()", "render: () => render(), showView, E, get draft()")
open(p,'w').write(t); print('guard ok')
