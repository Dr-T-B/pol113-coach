// Searches the built app and the data it receives for anything she must not see. Fails the build on any find.
//   node tools/check-leaks.mjs [folder]      default: dist
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hiddenStrings, norm } from './hidden.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.resolve(root, process.argv[2] ?? 'dist');
const walk = d => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
if (!existsSync(dist)) { console.error(`No built app at ${dist}`); process.exit(1); }

const files = [...walk(dist).filter(f => /\.(js|mjs|css|html|json|webmanifest|map|txt|svg)$/.test(f)), path.join(root, 'server/pack.json')];
const texts = files.map(f => {
  const raw = readFileSync(f, 'utf8');
  // Unescape \u2019 and similar, which a bundler may write in place of the character.
  return { f, raw, text: ` ${norm(raw.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\[nrt"]/g, ' '))} ` };
});
const bad = [];
const hidden = hiddenStrings();
for (const h of hidden) { const n = ` ${norm(h.text)} `; for (const t of texts) if (t.text.includes(n)) bad.push(`${path.relative(root, t.f)}: ${h.why}: ${h.text.slice(0, 70)}`); }
for (const t of texts) {
  for (const id of ['SQ1-', 'SQ2-', 'hold_back', 'AM-T-C', 'CAL-', '"anchor"', '"tutor"']) if (t.raw.includes(id)) bad.push(`${path.relative(root, t.f)}: contains ${id}`);
  for (const [name, re] of [['secret key', /sb_secret_[\w-]+/], ['service role', /service_role/], ['private key', /-----BEGIN [A-Z ]*PRIVATE KEY/], ['Anthropic key', /sk-ant-[\w-]+/], ['service token', /eyJ[\w-]+\.eyJ[\w-]+\.[\w-]+/]]) if (re.test(t.raw)) bad.push(`${path.relative(root, t.f)}: ${name}`);
  if (t.f.startsWith(dist)) for (const s of ['staked a claim to spitalfields what influenced', 'how did begum gather her evidence']) if (t.text.includes(s)) bad.push(`${path.relative(root, t.f)}: study content is in the public files. It must come only from /api/content`);
}
if (files.some(f => f.endsWith('.map'))) bad.push('source maps are in the build');
console.log(bad.length ? `LEAK. ${bad.length} finds:\n  ${bad.slice(0, 40).join('\n  ')}` : `Nothing hidden found: ${hidden.length} hidden lines searched for in ${files.length} files`);
process.exit(bad.length ? 1 : 0);
