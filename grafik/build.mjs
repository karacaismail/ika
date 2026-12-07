// Grafik paketi: Lightweight Charts ve veri katmanı tek dosyada. Panel bu dosyayı yalnız "Fiyat" bölümü açılınca yükler.
import { build } from 'esbuild';
const out = process.argv[2];
await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: ['es2022', 'safari16'], outfile: out, legalComments: 'eof', logLevel: 'warning' });
console.log('grafik ok');
