// Searches the app and its data for any 15 words in a row from either book. Run it on the Mac that holds the books.
//   node tools/check-books.mjs ../POL113_CLAUDE/source/text
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const books = process.argv[2], N = 15;
if (!books || !existsSync(books)) { console.error('Give the folder that holds the text of the books.'); process.exit(1); }
const words = s => s.toLowerCase().replace(/[’‘']/g, '').match(/[a-z0-9]+/g) ?? [];
const src = words(readdirSync(books).filter(f => f.endsWith('.md')).map(f => readFileSync(path.join(books, f), 'utf8')).join(' '));
const grams = new Set(); for (let i = 0; i + N <= src.length; i++) grams.add(src.slice(i, i + N).join(' '));
const hits = [];
const look = (v, where, key) => {
  if (typeof v === 'string') { const w = words(v); for (let i = 0; i + N <= w.length; i++) if (grams.has(w.slice(i, i + N).join(' '))) { hits.push({ where, key }); break; } }
  else if (v && typeof v === 'object') for (const k in v) look(v[k], `${where}.${k}`, Array.isArray(v) ? key : k);
};
look(JSON.parse(readFileSync(path.join(root, 'server/pack.json'), 'utf8')), 'pack', '');
const walk = d => existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]) : [];
for (const f of walk(path.join(root, 'dist'))) if (/\.(js|css|html|json)$/.test(f)) look(readFileSync(f, 'utf8'), path.relative(root, f), 'file');
const bad = hits.filter(h => h.key !== 'section');
console.log(`${src.length} words of the books read. ${hits.length - bad.length} section headings match (allowed). ${bad.length} other matches.`);
bad.forEach(h => console.log('  ', h.where));
process.exit(bad.length ? 1 : 0);
