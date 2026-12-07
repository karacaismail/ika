import os, re, subprocess, sys, tempfile
# Yeni düzen taslağını tek bir HTML dosyasında toplar.
# Kullanım: python3 taslak/derle.py <çıktı dosyası>
# Uygulama betiği "uygulama" klasöründeki modüllerden derlenir. Bakın: uygulama/build.mjs.
H = os.path.dirname(os.path.abspath(__file__)) + '/'
K = os.path.dirname(H.rstrip('/')) + '/'
r = lambda p: open(p, encoding='utf-8').read()
css = r(K + 'style.css').replace('/*FONT_FACE*/', r(K + 'font-face.css')) + '\n' + r(K + 'editor-base.css') + '\n' + r(K + 'editor.css') + '\n' + r(K + 'grafik.css') + '\n' + r(H + 'taslak.css') + '\n' + r(K + 'uygulama/uygulama.css')
# Coin simgeleri bugünkü panelle aynı dosyadan gelir. Renk listesi style.css dosyasındaki coin tokenlarıdır.
def build_app():
    with tempfile.TemporaryDirectory() as d:
        out = os.path.join(d, 'app.js')
        subprocess.run(['node', 'build.mjs', out], cwd=K + 'uygulama', check=True, stdout=subprocess.DEVNULL)
        return r(out)
app = build_app()
assert '</script' not in app.lower()
coins = sorted(set(re.findall(r'--coin-([a-z0-9]+):', r(K + 'style.css'))) - {'cash'})
icons = re.sub(r"/\*COIN_COLORS\*/\[[^\]]*\]", repr(coins).replace('"', "'"), r(K + 'icons-w3.js'))
assert 'COIN_COLORS = [' in icons
w3js = '(function () {\n  const esc = x => String(x).replace(/[&<>"\']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", \'"\': "&quot;", "\'": "&#39;" })[c]);\n' + icons + '\n  globalThis.IkaW3 = { w3, coinSymbol, eventGlyph };\n})();'
assert '</script' not in w3js.lower()
out = r(H + 'taslak.html').replace('<!--FONT_LICENSE-->', r(K + 'font-license.txt').strip()).replace('/*STYLE*/', css) \
  .replace('/*ENGINE*/', r(K + 'engine.js')).replace('/*YARDIM*/', r(H + 'yardim.js')).replace('/*KURAL*/', r(K + 'kural-penceresi.js')).replace('/*W3*/', w3js).replace('/*TASLAK*/', app)
for part in (K + 'engine.js', K + 'kural-penceresi.js', H + 'yardim.js'):
    assert '</script' not in r(part).lower(), part
open(sys.argv[1], 'w', encoding='utf-8').write(out); print('taslak', len(out))
