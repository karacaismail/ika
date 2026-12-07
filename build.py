import os; H=os.path.dirname(os.path.abspath(__file__))+'/'
import sys
d=H
shell=open(d+'shell.html').read()
css=open(d+'style.css').read().replace('/*FONT_FACE*/',open(d+'font-face.css').read())+'\n'+open(d+'editor-base.css').read()+'\n'+open(d+'editor.css').read()+'\n'+open(d+'grafik.css').read()
out=shell.replace('<!--FONT_LICENSE-->',open(d+'font-license.txt').read().strip()+'\n<!-- Web3 Icons (https://github.com/0xa3k5/web3icons), @web3icons/core 4.0.62, mono türü.\n'+open(d+'web3icons-license.txt').read().strip().replace('--','- -')+'\n-->').replace('/*STYLE*/',css).replace('/*ENGINE*/',open(d+'engine.js').read()).replace('/*UI*/',open(d+'ui.js').read())
assert '/*UI*/' not in out and '</script' not in open(d+'ui.js').read()
open(sys.argv[1],'w').write(out); print(len(out))
