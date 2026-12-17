import { build } from 'esbuild';
import fs from 'fs';
const r = await build({ entryPoints: ['src/game.js'], bundle: true, format: 'iife', minify: true, write: false, target: 'es2020' });
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = fs.readFileSync('src/template.html', 'utf8').replace('/*BUNDLE*/', () => js);
fs.writeFileSync('index.html', html);
console.log('Built index.html', (html.length/1024).toFixed(0)+'KB');
