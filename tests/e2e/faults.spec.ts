import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { begin, go, heading, noSideScroll, rows, signIn } from './help';

/** Counts the notes that play. */
const listen = (page: Page) => page.addInitScript(() => {
  const w = window as unknown as { notes: number }; w.notes = 0;
  const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (t?: number) { w.notes++; return start.call(this, t); };
});
const notes = (page: Page) => page.evaluate(() => (window as unknown as { notes: number }).notes);
const accessible = async (page: Page) => { for (const colorScheme of ['light', 'dark'] as const) { await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' }); await page.waitForTimeout(100); expect((await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze()).violations.map(v => v.id)).toEqual([]); } await noSideScroll(page); };

test('Recall: a round shares its new cards between the two books', async ({ page }) => {
  await begin(page); await go(page, 'recall'); await page.getByRole('button', { name: 'Start 16 cards' }).click();
  const seen: string[] = [];
  for (let i = 0; i < 16; i++) { seen.push((await page.locator('.facts').innerText()).includes('Tharoor') ? 'tharoor' : 'begum'); await page.getByRole('button', { name: /Show me/ }).click(); await page.getByRole('button', { name: 'Missed it' }).click(); }
  expect(seen.filter(b => b === 'tharoor')).toHaveLength(8);
  // Next round still reserves half for new cards while putting missed cards first.
  await page.getByRole('button', { name: 'Back to Recall' }).click();
  await page.getByRole('button', { name: 'Start 16 cards' }).click();
  for (let i = 0; i < 16; i++) { await page.getByRole('button', { name: /Show me/ }).click(); await page.getByRole('button', { name: 'Got it right' }).click(); }
  await expect.poll(async () => (await rows()).filter(r => r.kind === 'card').length, { timeout: 10_000 }).toBe(24);
});

test('Plan: steps left in earlier units are listed, with a way back to them', async ({ page }) => {
  await begin(page); await expect(page.getByText('Not finished from earlier units')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Practice plan 1' }).check();
  await go(page, 'unit/2');
  await expect(page.getByText('Not finished from earlier units')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Unit 1: 7 steps' })).toBeVisible();
  await accessible(page);
  await page.getByRole('link', { name: 'Unit 1: 7 steps' }).click();
  await expect(heading(page, 'Unit 1')).toBeVisible();
  for (const b of await page.locator('.steps').getByRole('checkbox').all()) await b.check();
  await go(page, 'unit/2'); await expect(page.getByText('Not finished from earlier units')).toHaveCount(0);
});

test('Plan: the parent account is not told about unfinished steps of its own', async ({ page }) => {
  await fetch('http://localhost:4310/__reset?life=99999999'); await page.goto('/'); await signIn(page, 'parent@example.com');
  await page.getByRole('link', { name: 'Plan' }).click(); await expect(page.locator('.cover')).toBeVisible(); await expect(page.getByText('Not finished from earlier units')).toHaveCount(0);
});

test('Exam: advancing stages plays chimes and records sitting on completion', async ({ page }) => {
  await listen(page); await begin(page); await go(page, 'exam/u4:3');
  await page.getByRole('button', { name: 'Start sitting' }).click();
  await expect.poll(() => notes(page)).toBe(1);
  await page.getByRole('button', { name: 'Next stage' }).click();
  await expect(heading(page, 'Write')).toBeVisible(); await expect.poll(() => notes(page)).toBe(3);
  await page.getByRole('button', { name: 'Next stage' }).click();
  await expect(heading(page, 'Check')).toBeVisible(); await expect.poll(() => notes(page)).toBe(5);
  await page.getByRole('button', { name: 'Finish sitting' }).click();
  await expect(heading(page, 'Sitting complete')).toBeVisible(); await expect.poll(() => notes(page)).toBe(9);
  await expect.poll(async () => (await rows()).filter(r => r.kind === 'sitting').length, { timeout: 10_000 }).toBe(1);
  await go(page, 'unit/4'); await expect(page.getByRole('checkbox', { name: /Practice essay 1/ })).toBeChecked();
});

test('Self-mark: changing marks keeps her targets on Plan and her notes open', async ({ page }) => {
  await begin(page); await go(page, 'mark/u4:3');
  for (let i = 0; i < 7; i++) await page.locator('.criterion').nth(i).getByRole('radio', { name: '2:1' }).check({ force: true });
  for (let i = 1; i <= 3; i++) await page.getByLabel(`Target ${i}`).fill(`Target text ${i}`);
  await page.getByRole('button', { name: 'Finish marking' }).click(); await page.getByRole('button', { name: 'Change my marks' }).click(); await expect(page.getByRole('button', { name: 'Finish marking' })).toBeVisible();
  await go(page, ''); await expect(page.locator('.targets')).toContainText('Target text 1'); await go(page, 'lab/ways/begum'); await expect(page.locator('.way')).toHaveCount(3);
  await go(page, 'mark'); await expect(page.getByRole('link', { name: /Practice essay 1/ })).toContainText('Changes not finished'); await page.getByRole('link', { name: /Practice essay 1/ }).click();
  await page.locator('.criterion').first().getByRole('radio', { name: 'First' }).check({ force: true }); await page.getByLabel('Target 1').fill('A new target'); await page.getByRole('button', { name: 'Finish marking' }).click();
  await expect(page.locator('.marks tbody tr').first()).toContainText('First'); await go(page, ''); await expect(page.locator('.targets')).toContainText('A new target');
});

test('Question Lab: the held-back notes cannot be opened before the essay is written, and then only on purpose', async ({ page }) => {
  await begin(page); await go(page, 'lab/ways/begum');
  await expect(page.getByText('when you’ve written practice essay 1 and marked it yourself')).toBeVisible();
  await expect(page.getByRole('button', { name: 'I’ve marked it on paper' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Go to Exam' })).toBeVisible();
  await accessible(page);
  await go(page, 'unit/4'); await page.getByRole('checkbox', { name: /Practice essay 1/ }).check();
  await go(page, 'lab/ways/begum');
  await page.getByRole('button', { name: 'I’ve marked it on paper' }).click(); await accessible(page);
  await page.getByRole('dialog').getByRole('button', { name: 'Not yet' }).click(); await expect(page.locator('.way')).toHaveCount(0);
  await page.getByRole('button', { name: 'I’ve marked it on paper' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Yes, open the notes' }).click(); await expect(page.locator('.way')).toHaveCount(3); await expect(page.getByRole('dialog')).toHaveCount(0);
});
