import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = 'dist/dora-mayer-portal/browser';
const file = join(root, 'index.html');
let html = readFileSync(file, 'utf8');
if (!/<h1[\s>]/.test(html) || !html.includes('formulario-admision')) throw Error('Incomplete public prerender');
const files = new Set([...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"/][^"]*\.js)"/g)].map(m => m[1]));
const size = [...files].reduce((sum, f) => sum + gzipSync(readFileSync(join(root,f))).length, 0);
if (!size || size > 250_000) throw Error('Initial JS exceeds 250 kB gzip: '+size);
console.log('Initial JS referenced by prerender:',size,'bytes gzip');
const id = process.env.GA_MEASUREMENT_ID;
if (id && !/^G-[A-Z0-9]+$/.test(id)) throw Error('Invalid GA_MEASUREMENT_ID');
if (id) writeFileSync(file,html.replace('</head>', '<meta name="ga-measurement-id" content="'+id+'"></head>'));
// Generate independent CSR entry documents so deep links never hydrate the home page.
for (const route of ['familia','secretaria','editor']) {
  const directory = join(root,route);
  mkdirSync(directory,{recursive:true});
  const scripts = html.match(/<script\b[^>]*src="[^"]+\.js"[^>]*><\/script>/g) ?? [];
  const styles = html.match(/<link\b[^>]*href="[^"]+\.css"[^>]*>/g) ?? [];
  const css = styles.map(tag=>'<link rel="stylesheet" href="'+tag.match(/href="([^"]+)"/)[1]+'">');
  writeFileSync(join(directory,'index.html'), '<!doctype html><html lang="es"><head><base href="/"><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Portal escolar privado</title>'+css.join('')+'</head><body><school-shell></school-shell>'+scripts.join('')+'</body></html>');
}
