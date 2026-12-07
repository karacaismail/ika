// Nöbetçiyi tek bir dosyada toplar. Dosya sunucuda Node ile çalışır.
// Kullanım: node build-nobetci.mjs <çıktı dosyası>
import { build } from 'esbuild';
const out = process.argv[2];
if (!out) { console.error('Çıktı dosyasının yolunu yazın.'); process.exit(1); }
await build({ entryPoints: ['../nobetci/ana.js'], bundle: true, minify: false, platform: 'node', format: 'esm', target: ['node22'], outfile: out, legalComments: 'none', logLevel: 'warning' });
console.log('nobetci', out);
