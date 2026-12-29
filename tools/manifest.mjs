// Records and checks the approved version of content/.
// Check:  node tools/manifest.mjs
// Record: node tools/manifest.mjs record <version> "<approval words>" "<date and time>"   (only after the client approves in writing)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(root, 'content'), file = path.join(dir, 'manifest.json');
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const p = path.join(d, e.name);
  return e.isDirectory() ? walk(p) : [p];
});
const list = () => walk(dir).filter(p => p !== file && !path.basename(p).startsWith('.'))
  .map(p => path.relative(dir, p).split(path.sep).join('/')).sort();
const entry = f => {
  const b = readFileSync(path.join(dir, f));
  return { path: f, bytes: b.length, sha256: createHash('sha256').update(b).digest('hex') };
};

if (process.argv[2] === 'record') {
  const [, , , version, words, when] = process.argv;
  if (!version || !words || !when) { console.error('Needs a version, the exact approval words, and the date and time.'); process.exit(1); }
  const files = list().map(entry);
  writeFileSync(file, JSON.stringify({ version, approved: when, approval_words: words, hash: 'SHA-256 of the raw bytes of each file', files }, null, 2) + '\n');
  console.log(`Recorded version ${version}: ${files.length} files`);
} else {
  if (!existsSync(file)) { console.error('No manifest: this content is not approved.'); process.exit(1); }
  const m = JSON.parse(readFileSync(file, 'utf8')), now = list(), known = new Map(m.files.map(f => [f.path, f.sha256])), bad = [];
  for (const f of now) if (!known.has(f)) bad.push(`${f}: not in the approved version`); else if (entry(f).sha256 !== known.get(f)) bad.push(`${f}: changed since approval`);
  for (const f of known.keys()) if (!now.includes(f)) bad.push(`${f}: missing`);
  console.log(bad.length ? `NOT APPROVED. ${bad.length} problems:\n  ${bad.join('\n  ')}` : `Version ${m.version} matches: ${now.length} files, approved ${m.approved}`);
  process.exit(bad.length ? 1 : 0);
}
