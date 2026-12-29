// Lists every piece of approved content that must never reach her device, so that tests can search for it.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MARKER_LINE } from './build-pack.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => JSON.parse(readFileSync(path.join(root, 'content', f), 'utf8'));
const strings = v => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];
export const norm = s => s.toLowerCase().normalize('NFKD').replace(/[‘’“”'"*]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function hiddenStrings() {
  const out = [];
  const add = (why, v) => { for (const s of strings(v)) if (norm(s).split(' ').length >= 5) out.push({ why, text: s }); };
  const open = read('questions/open.json');
  for (const q of read('questions/sealed.json')) add(`sealed question ${q.id}`, [q.wording, q.parts, q.trap, q.planning_prompt, q.counter_argument, q.map, q.bands]);
  for (const f of readdirSync(path.join(root, 'content/calibration'))) {
    const c = read(`calibration/${f}`);
    // Test essays are long, so search for each sentence.
    for (const s of strings(c)) add(`test essay ${f}`, s.split(/(?<=[.?!])\s+/));
  }
  for (const b of read('breakdowns.json')) for (const m of b.argument_maps) if (m.hold_back) add(`held-back map ${m.id}`, m);
  for (const b of ['begum', 'tharoor']) for (const c of read(`cards/${b}.json`)) add(`anchor of ${c.id}`, c.anchor);
  for (const f of readdirSync(path.join(root, 'content/lessons'))) {
    const { recall_answers, exit_answers, ...tutor } = read(`lessons/${f}`).tutor;
    add(`tutor notes in ${f}`, tutor);
  }
  for (const q of open) add(`marker note on ${q.id}`, q.map.filter(l => MARKER_LINE.test(l)));
  // A few hidden lines repeat words that are allowed elsewhere (a test essay reuses its open question, for example).
  const allowed = new Set([
    ...open.flatMap(q => [q.wording, q.trap, q.counter_argument, ...q.parts, ...q.planning_prompt, ...Object.values(q.bands), ...q.map.filter(l => !MARKER_LINE.test(l))]),
    ...['begum', 'tharoor'].flatMap(b => read(`cards/${b}.json`)).flatMap(c => [c.recall_prompt, c.paraphrase, c.so_what, c.short_quote ?? '']),
    ...read('marking.json').criteria.flatMap(c => strings(c)),
  ].map(norm));
  // Some anchors sit inside a short quotation that the card is meant to show.
  const all = [...allowed].map(t => ` ${t} `).join('|');
  return out.filter(h => h.why.startsWith('anchor') ? !all.includes(` ${norm(h.text)} `) : !allowed.has(norm(h.text)));
}
