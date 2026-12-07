// Uygulamanın modüllerini tek bir betikte toplar. Taslak sayfası bu betiği gömer.
// Kullanım: node build.mjs <çıktı dosyası>
import { build } from 'esbuild';
const out = process.argv[2];
if (!out) { console.error('Çıktı dosyasının yolunu yazın.'); process.exit(1); }
await build({ entryPoints: ['src/main.js'], bundle: true, minify: false, format: 'iife', target: ['es2022', 'safari16'], outfile: out, legalComments: 'none', logLevel: 'warning' });
console.log('uygulama', out);
