// Turns the approved content/ into server/pack.json, the only study data the app ever receives.
// Everything she must not see is left out here, so it can never reach her device.
//   node tools/build-pack.mjs          write server/pack.json
//   node tools/build-pack.mjs --check  fail if server/pack.json is out of date
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Lines corrected with the client's approval since version 1.0. content/ itself never changes.
const corrections = JSON.parse(readFileSync(path.join(root, 'tools/corrections.json'), 'utf8'));
const read = f => JSON.parse(corrections.filter(c => c.file === f).reduce((text, c) => {
  const parts = text.split(JSON.stringify(c.was));
  need(parts.length === 2, `the line to correct in ${f} is there ${parts.length - 1} times, not once`);
  return parts.join(JSON.stringify(c.now));
}, readFileSync(path.join(root, 'content', f), 'utf8')));
const need = (ok, why) => { if (!ok) throw new Error(`build-pack: ${why}`); };

// Lines in a question map that speak to the marker and not to her.
export const MARKER_LINE = /^(Reward|Test the claim|Look for a real|The issue must|The question must|The doubt must)/;
export const BRIEF_NOTE = 'The brief’s seed E5 could be read as a loss to Indian owners. ';
const POSSIBLE = /^Possible line \d: /;

// Headings in capitals are cut after seven words, exactly as in the approved Word packs, so that she can still find the place.
const heading = t => {
  t = t.replace('Opening pages, before the first heading', 'opening pages').replace('P****', 'P…');
  if (t === t.toUpperCase()) { const w = t.split(/\s+/); t = w.slice(0, 7).join(' ') + (w.length > 7 ? ' …' : ''); }
  return /^(Early|Middle|Late)\b/.test(t) ? t[0].toLowerCase() + t.slice(1) : t;
};

// The start of a passage. It stops at the end of a sentence if there is one, as in the approved Word packs.
const firstWords = t => { const m = /^(.{20,}?[.?!])(?: |$)/.exec(t); return m ? m[1] : `${t} …`; };
const AUTHOR = { begum: 'Begum', tharoor: 'Tharoor' };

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
      if (s.items) step.items = s.items;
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

  // --- Version 1.1: lessons, Find It, practice and reference
  const standards = read('standards.json');
  const lessonText = Object.fromEntries(programme.lesson_order.map(({ id, day }) => {
    const l = lessonFile(id), t = l.student, note = programme.days.find(d => d.date === day).content_note;
    need(t.recall.prompts.length === l.tutor.recall_answers.length && t.exit_check.questions.length === l.tutor.exit_answers.length, `${id} has a question without an answer`);
    const sample = t.task.paragraphs_from && standards.find(s => s.id === t.task.paragraphs_from);
    return [id, {
      minutes: l.minutes, book: l.book, chapter: l.chapter, question: t.lesson_question,
      content_note: note && l.chapter !== null && note.includes(`${AUTHOR[l.book]}’s Chapter ${l.chapter} `) ? note : null,
      recall: { minutes: t.recall.minutes, intro: t.recall.intro, prompts: t.recall.prompts, answers: l.tutor.recall_answers.map(a => a.answer) },
      reading: t.priority_reading ? { minutes: t.priority_reading.minutes, passages: t.priority_reading.passages.map(p => ({ ...p, section: heading(p.section) })), optional: t.priority_reading.optional ? { ...t.priority_reading.optional, section: heading(t.priority_reading.optional.section) } : null } : null,
      example: t.worked_example ? { minutes: t.worked_example.minutes, title: t.worked_example.title, intro: t.worked_example.intro, header: t.worked_example.header, rows: t.worked_example.rows, after: t.worked_example.after } : null,
      notes: t.notes, terms: t.key_terms,
      task: { minutes: t.task.minutes, title: t.task.title, instructions: t.task.instructions, check: t.task_check,
        // The three paragraphs carry no band here. Working out the bands is the task.
        sample: sample ? { question: sample.question, paragraphs: t.task.paragraph_order.map(o => sample.paragraphs.find(p => p.standard === o).text) } : null },
      exit: { minutes: t.exit_check.minutes, questions: t.exit_check.questions, answers: l.tutor.exit_answers },
    }];
  }));
  const cardOf = id => { const c = cards.find(x => x.id === id); need(c, `no card ${id}`); return c; };
  const lastDay = ids => ids.map(id => cardOf(id).from).sort().at(-1);
  const more = {
    lessons: lessonText,
    find: read('find-it.json').map(f => ({ id: f.id, book: f.book, card: f.card, find: f.find, write_down: f.write_down, answer: f.answer, seconds: f.seconds, chapter: f.chapter, section: heading(f.section), words: firstWords(f.first_words), from: cardOf(f.card).from })),
    debates: read('debates.json').map(d => ({ id: d.id, book: d.book, title: d.title, question: d.question, positions: d.positions, judge: d.judge, note: d.note || null, sources: d.outside_sources, from: lastDay(d.positions.flatMap(p => p.cards)) })),
    tasks: read('workshop.json').map(t => ({ id: t.id, book: t.book, title: t.title, helps: marking.criteria.find(c => c.id === t.criterion).name, minutes: t.minutes, question: t.question, start_with: t.start_with, steps: t.steps, check: t.self_check, cards: t.cards, from: lastDay(t.cards) })),
    people: read('people.json').map(p => ({ name: p.name, book: p.book, who: p.who, use_for: p.use_for, cards: p.cards })),
    dates: read('timeline.json').map(t => ({ date: t.date, book: t.book, event: t.event, card: t.card })),
    terms: read('glossary.json').map(t => ({ term: t.term, book: t.book, meaning: t.meaning, card: t.card })),
    // One entry has a sentence about how the pack was written. HANDOVER.md says to leave it out.
    wording: read('conflicts.json').map(c => ({ book: c.book, topic: c.topic, problem: c.problem.replace(BRIEF_NOTE, ''), write: c.safe_wording })),
  };
  need(!JSON.stringify(more).includes('The brief'), 'a note about the brief is still in the data');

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
    more,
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
    console.log(`Wrote server/pack.json: ${p.cards.length} cards, ${p.questions.length} questions, ${p.days.length} days, ${Object.keys(p.more.lessons).length} lessons, ${p.more.find.length} Find It, ${p.more.debates.length} debates, ${p.more.tasks.length} writing tasks, ${Math.round(text.length / 1024)} KB`);
  }
}
