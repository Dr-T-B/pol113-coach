import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';

const root = path.resolve(import.meta.dirname, '../..');
const run = (cwd: string, ...args: string[]) => spawnSync('node', args, { cwd, encoding: 'utf8' });
const copy = () => { const d = mkdtempSync(path.join(tmpdir(), 'pol113-')); for (const f of ['content', 'tools', 'server']) cpSync(path.join(root, f), path.join(d, f), { recursive: true }); return d; };

test('the content is the approved version', () => { const r = run(root, 'tools/manifest.mjs'); expect(r.stdout).toContain('Version 1.0 matches: 41 files'); expect(r.status).toBe(0); });
test('changing one byte of the content stops the build', () => {
  const d = copy(), f = path.join(d, 'content/people.json'), b = readFileSync(f); b[b.length - 5]! ^= 1; writeFileSync(f, b);
  const r = run(d, 'tools/manifest.mjs'); expect(r.status).toBe(1); expect(r.stdout).toContain('people.json: changed since approval');
});
test('editing the app’s copy of the content stops the build', () => {
  const d = copy(), f = path.join(d, 'server/pack.json'); writeFileSync(f, readFileSync(f, 'utf8').replace('Will Durant', 'Will Durrant'));
  expect(run(d, 'tools/build-pack.mjs', '--check').status).toBe(1); expect(run(root, 'tools/build-pack.mjs', '--check').status).toBe(0);
});
test('the build command runs both checks first and the leak search last', () => {
  const { build } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8')).scripts;
  expect(build).toMatch(/^node tools\/manifest\.mjs && node tools\/build-pack\.mjs --check && /); expect(build).toMatch(/&& node tools\/check-leaks\.mjs$/);
});
test('the leak search catches a planted sealed question, tutor note, test essay and secret', () => {
  const d = mkdtempSync(path.join(tmpdir(), 'dist-')), out = (text: string) => { writeFileSync(path.join(d, 'a.js'), text); return run(root, 'tools/check-leaks.mjs', d).status; };
  const read = (f: string) => JSON.parse(readFileSync(path.join(root, 'content', f), 'utf8'));
  expect(out('const a=1')).toBe(0);
  expect(out(JSON.stringify(read('questions/sealed.json')[0].wording))).toBe(1);
  expect(out(JSON.stringify(read('lessons/LS05.json').tutor.aim))).toBe(1);
  expect(out(JSON.stringify(read('calibration/CAL-1.json')))).toBe(1);
  expect(out('sb_secret_abcdefgh')).toBe(1);
});
test('every question keeps its label, and nothing is lost on the way into the app', () => {
  const pack = JSON.parse(readFileSync(path.join(root, 'server/pack.json'), 'utf8'));
  expect([pack.cards.length, pack.questions.length, pack.units.length, pack.lessons.length, pack.marking.criteria.length]).toEqual([128, 27, 8, 18, 7]);
  expect(pack.questions.every((q: { label: string }) => q.label)).toBe(true); expect(pack.marking.label).toContain('Not the official POL113 scheme');
  expect(pack.books.tharoor.maps).toHaveLength(2); expect(pack.books.begum.maps).toHaveLength(3);
  for (const id of ['L13', 'I3', 'C10', 'O3']) expect(pack.cards.find((c: { id: string }) => c.id === id)?.check_copy).toBe(true);
});
test('version 1.1 data: every lesson and practice item is there, with an answer for every question', () => {
  const { more, lessons } = JSON.parse(readFileSync(path.join(root, 'server/pack.json'), 'utf8'));
  expect([Object.keys(more.lessons).length, more.find.length, more.debates.length, more.tasks.length, more.people.length, more.dates.length, more.terms.length, more.wording.length]).toEqual([18, 40, 10, 12, 46, 54, 39, 35]);
  for (const l of lessons) { const t = more.lessons[l.id]; expect(t.recall.answers).toHaveLength(t.recall.prompts.length); expect(t.exit.answers).toHaveLength(t.exit.questions.length); expect(t.task.check.length).toBeGreaterThan(0); expect(Boolean(t.reading) !== Boolean(t.example)).toBe(true); }
  // Lesson 1 asks her to work out the bands, so the data must not name them beside the paragraphs.
  expect(more.lessons.LS01.task.sample.paragraphs).toHaveLength(3); expect(JSON.stringify(more.lessons.LS01.task.sample)).not.toMatch(/2:1|2:2|standard/);
  expect(['LS05', 'LS09', 'LS12', 'LS14'].every(i => more.lessons[i].content_note)).toBe(true);
  expect(more.debates.find((d: { id: string }) => d.id === 'DB-T-2').positions[1].cards).toEqual(['E4']);
});
test('an approved correction reaches the app, and stops the build if its line is not there', () => {
  const corrections = JSON.parse(readFileSync(path.join(root, 'tools/corrections.json'), 'utf8')) as { was?: string; now?: string; debate?: string; approved: string }[];
  const pack = readFileSync(path.join(root, 'server/pack.json'), 'utf8');
  for (const c of corrections) {
    expect(c.approved).toBeTruthy();
    if (c.now) expect(pack).toContain(JSON.stringify(c.now));
  }
  const d = copy(), f = path.join(d, 'tools/corrections.json');
  const first = corrections.find(c => c.was)!;
  writeFileSync(f, readFileSync(f, 'utf8').replace(first.was!, 'A line that is not there.'));
  const r = run(d, 'tools/build-pack.mjs'); expect(r.status).toBe(1); expect(r.stderr).toContain('is there 0 times');
});
test('every sentence in the app’s data is approved text, word for word', () => {
  const strings = (v: unknown): string[] => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];
  const files = ['find-it', 'debates', 'workshop', 'people', 'timeline', 'glossary', 'conflicts', 'standards', 'programme', 'marking', 'breakdowns', 'questions/open', 'cards/begum', 'cards/tharoor', 'manifest', ...Array.from({ length: 18 }, (_, i) => `lessons/LS${String(i + 1).padStart(2, '0')}`)];
  const approved = files.flatMap(f => strings(JSON.parse(readFileSync(path.join(root, 'content', f + '.json'), 'utf8'))))
    .concat(JSON.parse(readFileSync(path.join(root, 'tools/corrections.json'), 'utf8')).flatMap((c: { now?: string; cards_now?: string[] }) => c.now ? [c.now] : c.cards_now ?? []))
    .join('\n').toLowerCase();
  const pack = JSON.parse(readFileSync(path.join(root, 'server/pack.json'), 'utf8'));
  const leftOut = pack.more.wording.map((w: { problem: string }) => w.problem).filter((p: string) => p.startsWith('Not an error in the book') && p.split(/(?<=\.) /).every(x => approved.includes(x.toLowerCase())));
  expect(leftOut).toHaveLength(1);
  const odd = strings(pack).filter(s => s !== pack.hash && !approved.includes(s.toLowerCase().replace(/ …$/, '')) && !leftOut.includes(s) && !/^(Unit [1-8]|Rehearsal, Question [12]|u[1-8]:\d+(:\d)?)$/.test(s) && !s.includes('P…'));
  expect(odd).toEqual([]);
});
test('no schedule dates, weekdays, clock times, or timer durations remain in pack scaffolding or UI source', () => {
  const pack = JSON.parse(readFileSync(path.join(root, 'server/pack.json'), 'utf8'));
  const re = /\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|2026-12-|2027-01-|december 2026|january|1pm|1:00|2:30|4pm|6pm|90 minutes|10 minutes|35 minutes|90 seconds)\b/i;
  const strings = (v: unknown): string[] => typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(strings) : [];
  // Check schedule/lesson scaffolding in pack.json (excluding historical timeline and historical book evidence).
  const packToCheck = [
    pack.units,
    pack.lessons,
    pack.essays,
    pack.questions.map((q: { planning: string[]; trap: string; map: string[]; ways: string[]; objection: string; label: string }) => ({ planning: q.planning, trap: q.trap, map: q.map, ways: q.ways, objection: q.objection, label: q.label })),
    Object.values(pack.more.lessons).map((l: any) => ({ question: l.question, recall_intro: l.recall.intro, recall_prompts: l.recall.prompts, reading: l.reading, example: l.example, task: l.task, exit_questions: l.exit.questions })),
    pack.more.tasks,
  ];
  expect(strings(packToCheck).filter(s => re.test(s))).toEqual([]);

  const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  const srcFiles = walk(path.join(root, 'src')).filter(f => /\.(ts|tsx)$/.test(f));
  const uiHits: string[] = [];
  for (const f of srcFiles) {
    const text = readFileSync(f, 'utf8');
    if (re.test(text)) uiHits.push(`${path.relative(root, f)}: ${text.match(re)?.[0]}`);
  }
  expect(uiHits).toEqual([]);
});
