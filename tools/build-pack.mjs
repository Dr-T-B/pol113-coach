// Turns the approved content/ into server/pack.json, the only study data the app ever receives.
// Everything she must not see is left out here, so it can never reach her device.
//   node tools/build-pack.mjs          write server/pack.json
//   node tools/build-pack.mjs --check  fail if server/pack.json is out of date
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = f => JSON.parse(readFileSync(path.join(root, 'content', f), 'utf8'));
const need = (ok, why) => { if (!ok) throw new Error(`build-pack: ${why}`); };

// Lines in a question map that speak to the marker and not to her.
export const MARKER_LINE = /^(Reward|Test the claim|Look for a real|The issue must|The question must|The doubt must)/;
const POSSIBLE = /^Possible line \d: /;

// Headings in capitals are cut after seven words, exactly as in the approved Word packs, so that she can still find the place.
const heading = t => {
  t = t.replace('Opening pages, before the first heading', 'opening pages').replace('P****', 'P…');
  if (t === t.toUpperCase()) { const w = t.split(/\s+/); t = w.slice(0, 7).join(' ') + (w.length > 7 ? ' …' : ''); }
  return /^(Early|Middle|Late)\b/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
};

export function buildPack() {
  const manifest = read('manifest.json');
  const programme = read('programme.json');
  const open = read('questions/open.json');
  const sealed = read('questions/sealed.json'); // Used only to learn which book a sealed essay is about.
  const breakdowns = read('breakdowns.json');
  const marking = read('marking.json');
  const lessonFile = id => read(`lessons/${id}.json`);

  const lessons = programme.lesson_order.map((l, i) => ({ id: l.id, n: i + 1, title: lessonFile(l.id).title, day: l.day }));
  const bookOf = id => (open.find(q => q.id === id) ?? sealed.find(q => q.id === id))?.book;
  const paperOf = id => (open.find(q => q.id === id) ?? sealed.find(q => q.id === id))?.paper;

  // Each chapter's cards arrive on the day that chapter is taught.
  const taught = new Map();
  for (const { id, day } of programme.lesson_order) {
    const l = lessonFile(id);
    if (l.chapter !== null) taught.set(`${l.book}:${l.chapter}`, day);
  }

  const questionFrom = {}, notesFrom = {}, notesAfter = {}, mapsAfter = {}, essays = [];
  const days = programme.days.map(d => ({
    date: d.date, name: d.name, goal: d.goal, need: d.need,
    content_note: d.content_note ?? null, self_check: d.self_check,
    after: d.after ?? null, exam_day: d.exam_day ?? null,
    steps: d.steps.map((s, i) => {
      const step = { type: s.type, minutes: s.minutes };
      if (s.title) step.title = s.title;
      if (s.detail) step.detail = s.detail;
      if (s.url) step.url = s.url;
      if (s.cards) step.cards = s.cards;
      if (s.lesson) step.lesson = s.lesson;
      if (s.type === 'plan') {
        const q = open.find(x => x.wording === s.question);
        need(q, `${d.date} plan step does not match an open question`);
        step.questions = [q.id];
      }
      if (s.type === 'planset' || s.type === 'quickplans') {
        step.questions = s.questions;
        for (const id of s.questions) questionFrom[id] = d.date;
      }
      if (s.type === 'timed') {
        const key = `${d.date}:${i}`;
        step.sealed = s.sealed;
        step.essay = key;
        if (!s.sealed) { step.questions = [s.question_id]; notesAfter[s.question_id] = key; }
        need(!mapsAfter[bookOf(s.question_id)], 'two timed essays on one book');
        mapsAfter[bookOf(s.question_id)] = key;
        essays.push({ key, title: s.title.replace(/ \(.*\)$/, ''), book: bookOf(s.question_id), paper: paperOf(s.question_id), question: s.sealed ? null : s.question_id, sat: d.date, mark_from: d.date });
      }
      if (s.type === 'rehearsal') {
        step.sealed = true;
        const markDay = programme.days.find(x => x.date > d.date && x.steps.some(y => y.double));
        need(markDay, 'no day to mark the rehearsal');
        step.essays = s.question_ids.map((id, n) => {
          const key = `${d.date}:${i}:${n + 1}`;
          essays.push({ key, title: `Rehearsal, ${paperOf(id)}`, book: bookOf(id), paper: paperOf(id), question: null, sat: d.date, mark_from: markDay.date });
          return key;
        });
      }
      if (s.type === 'selfmark') step.double = Boolean(s.double);
      return step;
    }),
  }));
  // Each self-mark step belongs to the timed essay before it, or to both rehearsal essays.
  for (const d of days) for (const [i, s] of d.steps.entries()) if (s.type === 'selfmark') {
    s.essays = s.double ? essays.filter(e => e.mark_from === d.date).map(e => e.key) : [d.steps.slice(0, i).findLast(x => x.type === 'timed').essay];
    need(s.essays.length === (s.double ? 2 : 1), `${d.date} self-mark step has no essay`);
  }
  for (const d of programme.days) for (const id of d.also_notes ?? []) notesFrom[id] = d.date;

  const cards = ['begum', 'tharoor'].flatMap(b => read(`cards/${b}.json`)).map(c => {
    const from = taught.get(`${c.book}:${c.chapter}`);
    need(from, `${c.id} belongs to a chapter that is never taught`);
    return { id: c.id, book: c.book, chapter: c.chapter, section: heading(c.section), speaker: c.speaker, speaker_type: c.speaker_type, prompt: c.recall_prompt, answer: c.paraphrase, so_what: c.so_what, quote: c.short_quote, caution: c.caution, from };
  });

  const questions = open.map(q => ({
    id: q.id, paper: q.paper, book: q.book, label: q.label, marks: q.marks, minutes: q.minutes, wording: q.wording,
    parts: q.parts, trap: q.trap, planning: q.planning_prompt, objection: q.counter_argument,
    map: q.map.filter(l => !MARKER_LINE.test(l) && !POSSIBLE.test(l)),
    ways: q.map.filter(l => POSSIBLE.test(l)).map(l => l.replace(POSSIBLE, '')),
    bands: q.bands,
    from: questionFrom[q.id] ?? null, notes_from: notesFrom[q.id] ?? null, notes_after: notesAfter[q.id] ?? null,
  }));

  const books = Object.fromEntries(breakdowns.map(b => [b.book, {
    paper: b.paper, intro: b.intro, parts: b.parts, maps_after: mapsAfter[b.book],
    maps: b.argument_maps.filter(m => !m.hold_back).map(m => ({ id: m.id, line: m.line, claim: m.claim, steps: m.steps, objection: m.objection, reply: m.reply })),
  }]));
  for (const b of Object.values(books)) need(b.maps_after, 'argument maps have no timed essay to wait for');

  const band = id => marking.bands.find(b => b.id === id).name;
  const pack = {
    version: manifest.version, approved: manifest.approved,
    days, lessons, cards, questions, books, essays,
    marking: {
      label: marking.label, source: marking.source,
      criteria: marking.criteria.map(c => ({
        id: c.id, name: c.name, marks: c.guide_marks, check: c.self_mark, lift_to_21: c.lift_to_21, lift_to_first: c.lift_to_first,
        standards: ['first', 'high_21', 'low_21', 'two_two'].map(id => ({ name: band(id), text: c.bands[id] })),
      })),
    },
  };
  pack.hash = createHash('sha256').update(JSON.stringify(pack)).digest('hex').slice(0, 16);
  return pack;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const file = path.join(root, 'server', 'pack.json');
  const text = JSON.stringify(buildPack()) + '\n';
  if (process.argv.includes('--check')) {
    let old = '';
    try { old = readFileSync(file, 'utf8'); } catch { /* missing: reported below */ }
    if (old !== text) { console.error('server/pack.json is out of date. Run: npm run content'); process.exit(1); }
    console.log('server/pack.json matches the approved content');
  } else {
    writeFileSync(file, text);
    const p = JSON.parse(text);
    console.log(`Wrote server/pack.json: ${p.cards.length} cards, ${p.questions.length} questions, ${p.days.length} days, ${Math.round(text.length / 1024)} KB`);
  }
}
