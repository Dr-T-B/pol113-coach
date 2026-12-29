// One test for each fault found in the review of 29 December.
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { begin, go, heading, noSideScroll, rows, signIn } from './help';

/** Counts the notes that play. With `blocked`, sound stays off until she clicks, as it does in a real browser after a reload. */
const listen = (page: Page, blocked = false) => page.addInitScript(blocked => {
  const w = window as unknown as { notes: number }; w.notes = 0;
  const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (t?: number) { w.notes++; return start.call(this, t); };
  if (!blocked) return;
  let clicked = false; addEventListener('click', () => { clicked = true; }, true);
  Object.defineProperty(AudioContext.prototype, 'state', { get: () => clicked ? 'running' : 'suspended' });
  AudioContext.prototype.resume = function () { return clicked ? Promise.resolve().then(() => { this.dispatchEvent(new Event('statechange')); }) : new Promise(() => {}); };
}, blocked);
const notes = (page: Page) => page.evaluate(() => (window as unknown as { notes: number }).notes);
const accessible = async (page: Page) => { for (const colorScheme of ['light', 'dark'] as const) { await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' }); await page.waitForTimeout(100); expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()).violations.map(v => v.id)).toEqual([]); } await noSideScroll(page); };

test('Recall: a round shares its new cards between the two books', async ({ page }) => {
  await begin(page, '2026-12-31T10:00:00Z'); await go(page, 'recall'); await page.getByRole('button', { name: 'Start 16 cards' }).click();
  const seen: string[] = [];
  for (let i = 0; i < 16; i++) { seen.push((await page.locator('.facts').innerText()).includes('Tharoor') ? 'tharoor' : 'begum'); await page.getByRole('button', { name: /Show me/ }).click(); await page.getByRole('button', { name: 'Missed it' }).click(); }
  expect(seen.filter(b => b === 'tharoor')).toHaveLength(8);
  // The next day sixteen are waiting to come back, and new cards still get half the round.
  await page.waitForTimeout(500); await page.clock.setSystemTime(new Date('2027-01-01T10:00:00Z')); await page.reload(); await go(page, 'recall');
  await page.getByRole('button', { name: 'Start 16 cards' }).click(); for (let i = 0; i < 16; i++) { await page.getByRole('button', { name: /Show me/ }).click(); await page.getByRole('button', { name: 'Got it right' }).click(); }
  await expect.poll(async () => (await rows()).filter(r => r.kind === 'card').length, { timeout: 10_000 }).toBe(24);
});

test('Today: steps left on earlier days are listed, with a way back to them', async ({ page }) => {
  await begin(page, '2026-12-30T10:00:00Z'); await expect(page.getByText('Not finished from earlier days')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Practice plan 1' }).check(); await page.waitForTimeout(500);
  await page.clock.setSystemTime(new Date('2027-01-01T09:00:00Z')); await page.reload();
  await expect(page.getByText('Not finished from earlier days')).toBeVisible(); await expect(page.getByRole('link', { name: 'Thu 31: 8 steps, 4 h 5 min' })).toBeVisible(); await accessible(page);
  await page.getByRole('link', { name: 'Wed 30: 7 steps, 2 h 46 min' }).click(); await expect(heading(page, 'Wednesday 30 December')).toBeVisible(); await expect(page.getByText('Not finished from earlier days')).toHaveCount(0);
  for (const b of await page.locator('.steps').getByRole('checkbox').all()) await b.check();
  await go(page, ''); await expect(page.getByRole('link', { name: /^Wed 30:/ })).toHaveCount(0); await expect(page.getByRole('link', { name: /^Thu 31:/ })).toBeVisible();
  await page.waitForTimeout(500); await page.clock.setSystemTime(new Date('2027-01-07T09:00:00Z')); await page.reload(); await expect(heading(page, 'Thursday 7 January')).toBeVisible(); await expect(page.getByText('Not finished from earlier days')).toHaveCount(0);
});
test('Today: the parent account is not told about unfinished steps of its own', async ({ page }) => {
  await fetch('http://localhost:4310/__reset?life=99999999'); await page.clock.install({ time: new Date('2027-01-02T09:00:00Z') }); await page.goto('/'); await signIn(page, 'parent@example.com');
  await page.getByRole('link', { name: 'Today' }).click(); await expect(page.locator('.cover')).toBeVisible(); await expect(page.getByText('Not finished from earlier days')).toHaveCount(0);
});

test('Exam clock: after a reload it says that the sound is off, and one click turns it on', async ({ page }) => {
  await listen(page, true); await begin(page, '2027-01-02T12:58:00Z'); await go(page, 'clock/2027-01-02:3'); await page.getByRole('button', { name: 'Set the clock for 1:00pm' }).click();
  await page.clock.fastForward('00:03'); await expect(page.getByText('The sound is off.')).toHaveCount(0);
  await page.clock.fastForward('02:00'); await expect(heading(page, 'Plan')).toBeVisible(); await expect.poll(() => notes(page)).toBe(2);
  await page.waitForTimeout(500); await page.reload(); await page.clock.fastForward('00:03'); await expect(page.getByText('The sound is off.')).toBeVisible(); await accessible(page);
  // A stage that changes while the sound is off stays silent, and is not played late.
  await page.clock.fastForward('10:00'); await expect(heading(page, 'Write')).toBeVisible(); expect(await notes(page)).toBe(0);
  await page.getByRole('button', { name: 'Turn the sound on' }).click(); await expect(page.getByText('The sound is off.')).toHaveCount(0); await expect.poll(() => notes(page)).toBe(1);
  await page.clock.fastForward('01:10:00'); await expect(heading(page, 'Check')).toBeVisible(); await expect.poll(() => notes(page)).toBe(3);
});
test('Exam clock: it is heard from every screen, and Pens down opens by itself', async ({ page }) => {
  await listen(page); await begin(page, '2027-01-02T13:00:00Z'); await go(page, 'clock/2027-01-02:3'); await page.getByRole('radio', { name: 'Start now' }).check({ force: true }); await page.getByRole('button', { name: 'Start the clock' }).click();
  await expect.poll(() => notes(page)).toBe(1); await go(page, 'recall'); await expect(heading(page, 'Recall')).toBeVisible();
  await page.clock.fastForward('12:00'); await expect.poll(() => notes(page)).toBe(3);
  await go(page, 'clock'); await expect(heading(page, 'Write')).toBeVisible(); await page.clock.fastForward('01:09:00'); await expect.poll(() => notes(page)).toBe(5);
  await page.getByRole('button', { name: 'Open the book (3 left)' }).click(); await go(page, 'reference'); await page.clock.fastForward('01:31'); await expect.poll(() => notes(page)).toBe(6);
  await page.clock.fastForward('07:40'); await expect(heading(page, 'Pens down')).toBeVisible(); await expect.poll(() => notes(page)).toBe(10);
  await expect.poll(async () => (await rows()).filter(r => r.kind === 'sitting').length, { timeout: 10_000 }).toBe(1);
  await go(page, ''); await expect(page.getByRole('checkbox', { name: /Timed essay 1/ })).toBeChecked();
});
test('Exam clock: one left running yesterday closes quietly and does not take over the screen', async ({ page }) => {
  await listen(page); await begin(page, '2027-01-02T13:00:00Z'); await go(page, 'clock'); await page.getByRole('button', { name: 'Start the clock' }).click(); await page.waitForTimeout(500);
  await go(page, ''); await page.clock.setSystemTime(new Date('2027-01-03T09:00:00Z')); await page.reload(); await page.waitForTimeout(500);
  await expect(heading(page, 'Sunday 3 January')).toBeVisible(); expect(await notes(page)).toBe(0); await expect(page.getByText('The exam clock is running')).toHaveCount(0);
});

test('Self-mark: changing marks keeps her targets on Today and her notes open', async ({ page }) => {
  await begin(page, '2027-01-02T15:00:00Z'); await go(page, 'mark/2027-01-02:3');
  for (let i = 0; i < 7; i++) await page.locator('.criterion').nth(i).getByRole('radio', { name: '2:1' }).check({ force: true });
  for (let i = 1; i <= 3; i++) await page.getByLabel(`Target ${i}`).fill(`Target text ${i}`);
  await page.getByRole('button', { name: 'Finish marking' }).click(); await page.getByRole('button', { name: 'Change my marks' }).click(); await expect(page.getByRole('button', { name: 'Finish marking' })).toBeVisible();
  await go(page, ''); await expect(page.locator('.targets')).toContainText('Target text 1'); await go(page, 'lab/ways/begum'); await expect(page.locator('.way')).toHaveCount(3);
  await go(page, 'mark'); await expect(page.getByRole('link', { name: /Timed essay 1/ })).toContainText('Changes not finished'); await page.getByRole('link', { name: /Timed essay 1/ }).click();
  await page.locator('.criterion').first().getByRole('radio', { name: 'First' }).check({ force: true }); await page.getByLabel('Target 1').fill('A new target'); await page.getByRole('button', { name: 'Finish marking' }).click();
  await expect(page.locator('.marks tbody tr').first()).toContainText('First'); await go(page, ''); await expect(page.locator('.targets')).toContainText('A new target');
});

test('Question Lab: the held-back notes cannot be opened before the essay is written, and then only on purpose', async ({ page }) => {
  await begin(page, '2027-01-02T09:00:00Z'); await go(page, 'lab/ways/begum');
  await expect(page.getByText('when you’ve written timed essay 1 and marked it yourself')).toBeVisible(); await expect(page.getByRole('button', { name: 'I’ve marked it on paper' })).toHaveCount(0); await expect(page.getByRole('link', { name: 'Go to the exam clock' })).toBeVisible(); await accessible(page);
  await page.clock.setSystemTime(new Date('2027-01-02T15:00:00Z')); await page.clock.fastForward('00:30');
  await page.getByRole('button', { name: 'I’ve marked it on paper' }).click(); await accessible(page); await page.getByRole('dialog').getByRole('button', { name: 'Not yet' }).click(); await expect(page.locator('.way')).toHaveCount(0);
  await page.getByRole('button', { name: 'I’ve marked it on paper' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Yes, open the notes' }).click(); await expect(page.locator('.way')).toHaveCount(3); await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('Question Lab: an essay written early on paper counts once it is ticked', async ({ page }) => {
  await begin(page, '2027-01-02T09:00:00Z'); await page.getByRole('checkbox', { name: /Timed essay 1/ }).check(); await go(page, 'lab/ways/begum'); await expect(page.getByRole('button', { name: 'I’ve marked it on paper' })).toBeVisible();
});
