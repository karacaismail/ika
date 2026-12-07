// Editör paketi: React, React Flow, ELK ve Radix tek dosyada. Panel bu dosyayı yalnız "Editör" açılınca yükler.
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const out = process.argv[2];
await build({ entryPoints: ['src/main.jsx'], bundle: true, minify: true, format: 'iife', target: ['es2022', 'safari16'], outfile: out,
  define: { 'process.env.NODE_ENV': '"production"' }, jsx: 'automatic', legalComments: 'eof', logLevel: 'warning' });
// React Flow temel CSS'i: sabit renkler ve odak çizgileri çıkarılır. Renkler panel token'larından gelir.
let css = readFileSync('node_modules/@xyflow/react/dist/base.css', 'utf8');
css = css.replace(/\/\*[\s\S]*?\*\//g, '')
  .split('\n').filter(l => !/#[0-9a-f]{3,8}\b|rgba?\(|light-dark\(|outline\s*:/i.test(l)).join('\n');
writeFileSync('../editor-base.css', '/* @xyflow/react 13.0.3 base.css, MIT lisansı. Sabit renkler ve odak çizgileri çıkarıldı. */\n' + css);
console.log('ok');
