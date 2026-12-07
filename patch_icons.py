import os; H=os.path.dirname(os.path.abspath(__file__))+'/'
d=H
p=d+'ui.js'; t=open(p).read()
import re
coins=sorted(set(re.findall(r'--coin-([a-z0-9]+):', open(d+'style.css').read()))-{'cash'})
icons=open(d+'icons-w3.js').read()
icons=re.sub(r"/\*COIN_COLORS\*/\[[^\]]*\]", repr(coins).replace('"',"'"), icons)
assert 'COIN_COLORS = [' in icons
def rep(a,b):
    global t
    assert t.count(a)==1, a[:80]; t=t.replace(a,b,1)
# 1. modül ve coin simgesi
rep("""function coinSymbol(id) {
  return '<span class="coin-symbol" style="background:var(--coin-' + id.toLowerCase() + ')" aria-hidden="true">' + esc(id.slice(0, 3)) + '</span>';
}""", icons)
# 2. özet: dağılım tablosu
rep("""'<tr><td><span class="swatch" style="background:var(--coin-' + c.id.toLowerCase() + ')"></span>' + esc(c.name) + '</td>""",
    """'<tr><td><span class="coin-cell coin-cell-sm">' + coinSymbol(c.id, true) + '<span>' + esc(c.name) + '</span></span></td>""")
rep("""'<tr><td><span class="swatch" style="background:var(--coin-cash)"></span>Nakit (USDT)</td>""",
    """'<tr><td><span class="coin-cell coin-cell-sm">' + coinSymbol('USDT', true) + '<span>Nakit (USDT)</span></span></td>""")
# 3. sistem sağlığı: simge sütunu
rep("""return '<li><span class="led led-' + l + '" role="img" aria-label="' + ledWord[l] + '"></span><span>' + label + '</span><strong>' + esc(val) + '</strong></li>'; }""",
    """const g = { exch: 'binance', key: 'binance', usdt: 'USDT' }[k]; return '<li><span class="led led-' + l + '" role="img" aria-label="' + ledWord[l] + '"></span><span class="health-label"><span class="glyph-slot">' + (g ? w3(g) : '') + '</span><span>' + label + '</span></span><strong>' + esc(val) + '</strong></li>'; }""")
# 4. karar kartı: coinli soruda coin simgesi
rep("""  return '<article class="ask" aria-labelledby="t-' + q.id + '"><div class="ask-top"><span class="meta">' + levelTag(E.effLevel(s, r)) +""",
    """  return '<article class="ask" aria-labelledby="t-' + q.id + '"><div class="ask-top"><span class="meta">' + (q.coin ? '<span class="coin-cell coin-cell-sm">' + coinSymbol(q.coin, true) + '<span>' + esc(q.coin) + '</span></span>' : '') + levelTag(E.effLevel(s, r)) +""")
# 5. emirler
rep("""'</td><td>' + o.coin + '</td><td>' + side(o)""", """'</td><td><span class="coin-cell coin-cell-sm">' + coinSymbol(o.coin, true) + '<span>' + esc(o.coin) + '</span></span></td><td>' + side(o)""")
rep("""'<li><div class="row-top"><strong>' + o.id + ' · ' + o.coin + ' ' + side(o).toLowerCase() + '</strong>' + st(o) + '</div>'""",
    """'<li><div class="row-top"><span class="coin-cell coin-cell-sm">' + coinSymbol(o.coin, true) + '<strong>' + o.id + ': ' + esc(o.coin) + ' ' + side(o).toLowerCase() + '</strong></span>' + st(o) + '</div>'""")
# 6. akış: olay simgesi ve coin
rep("""    ['Olay geldi', '<p><strong>' + esc(x.evName) + '</strong></p>' +""",
    """    ['Olay geldi', '<p class="flow-event">' + evIcon + '<strong>' + esc(x.evName) + '</strong></p>' + coinLine +""")
rep("""    ['Olay', x.evName], ['Denetlenen',""", """    ['Olay', x.evName, evIcon], ['Denetlenen',""")
rep("""].map(([k, v], i) => '<li><span class="small soft">' + (i + 1) + '. ' + k + '</span><strong>' + esc(v) + '</strong></li>').join('');""",
    """].map(([k, v, ic], i) => '<li><span class="small soft">' + (i + 1) + '. ' + k + '</span><strong class="flow-strip-val">' + (ic || '') + '<span>' + esc(v) + '</span></strong></li>').join('');""")
rep("""  const who = WHO[x.who], whoTitle = whoTitleOf(x);""", """  const who = WHO[x.who], whoTitle = whoTitleOf(x);
  const glyph = eventGlyph(x.ev, x.facts), coin = x.facts.coin ? E.findCoin(f.st, x.facts.coin) || E.findCoin(s, x.facts.coin) : null;
  const evIcon = glyph ? (W3[x.facts.coin] ? coinSymbol(glyph, true) : '<span class="glyph-disc" aria-hidden="true">' + w3(glyph) + '</span>') : '';
  const coinLine = coin ? '<p class="small soft">Coin: ' + esc(coin.name) + ' (' + esc(coin.id) + ').</p>' : '';""")
open(p,'w').write(t); print('icons ok')
