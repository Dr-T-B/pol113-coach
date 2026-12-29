import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { begin, go, noSideScroll, signIn } from './help';

for (const scheme of ['light', 'dark'] as const) test(`accessibility, ${scheme}: every screen passes WCAG 2.2 AA checks and fits the width`, async ({ page }) => {
  test.setTimeout(240_000);
  await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
  const check = async (name: string) => {
    await page.waitForTimeout(150);
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
    expect(r.violations.map(v => `${name}: ${v.id}: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join(' | ')}`)).toEqual([]);
    await noSideScroll(page);
  };
  await fetch('http://localhost:4310/__reset'); await page.goto('/'); await expect(page.getByLabel('Email')).toBeVisible(); await check('sign in');
  await begin(page, '2027-01-02T15:00:00Z');
  for (const [name, hash] of [['today', ''], ['recall', 'recall'], ['lab', 'lab'], ['clock', 'clock'], ['mark', 'mark'], ['about', 'about'], ['mark form', 'mark/2027-01-02:3'], ['lessons', 'lessons'], ['lesson 1 gate', 'lessons/LS01'], ['lesson', 'lessons/LS05'], ['worked example', 'lessons/LS08'], ['find it', 'find'], ['practice', 'practice'], ['debate', 'practice/DB-T-1'], ['writing task', 'practice/WS-T-1'], ['reference', 'reference'], ['question', 'lab/Q1-04']] as const) { await go(page, hash); await check(name); }
  await page.getByRole('button', { name: 'Start 10 minutes' }).click(); await check('planning');
  await page.getByRole('radio', { name: 'On paper' }).check({ force: true }); await page.getByRole('button', { name: /My plan is written/ }).click(); await page.locator('details').evaluateAll(d => d.forEach(x => (x as HTMLDetailsElement).open = true)); await check('notes');
  await page.locator('.notes .code').first().click(); await check('card window'); await page.keyboard.press('Escape');
  await go(page, 'recall'); await page.getByRole('button', { name: /^Start 16/ }).click(); await check('card front'); await page.getByRole('button', { name: /Show me/ }).click(); await check('card back');
  await go(page, 'mark/2027-01-02:3'); for (let i = 0; i < 7; i++) await page.locator('.criterion').nth(i).getByRole('radio', { name: '2:2' }).check({ force: true });
  await check('mark form, filled'); for (let i = 1; i <= 3; i++) await page.getByLabel(`Target ${i}`).fill('A target'); await page.getByRole('button', { name: 'Finish marking' }).click(); await check('marks');
  await go(page, 'lab/ways/begum'); await check('ways to argue');
  await go(page, 'lessons/LS05'); for (const n of [/^Recall/, /^Exit check/]) { const b = page.locator('.part').filter({ has: page.getByRole('heading', { level: 2, name: n }) }); await b.getByRole('radio', { name: 'On paper' }).check({ force: true }); await b.getByRole('button', { name: /Show the answers/ }).click(); } await check('lesson, answers');
  await go(page, 'find'); await page.getByRole('button', { name: /^Start 5/ }).click(); await page.getByRole('button', { name: 'Start 90 seconds' }).click(); await check('find it, running'); await page.getByRole('button', { name: 'Found it' }).click(); await check('find it, answer'); await go(page, 'day/2027-01-07'); await check('exam day');
  await go(page, 'clock'); await page.getByRole('button', { name: 'Start the clock' }).click(); await check('exam clock, plan'); await page.clock.fastForward('20:00'); await check('exam clock, write'); await page.clock.fastForward('57:00'); await check('exam clock, last minutes'); await page.clock.fastForward('05:00'); await check('exam clock, check');
  await page.getByRole('button', { name: 'Stop the clock' }).click(); await check('exam clock, stop');
});

test('a narrow window beside another app, and large text, still fit', async ({ page }) => {
  await page.setViewportSize({ width: 480, height: 700 }); await begin(page, '2027-01-02T15:00:00Z');
  for (const big of ['100%', '150%']) { await page.evaluate(b => { document.documentElement.style.fontSize = b; }, big); for (const h of ['', 'recall', 'lab', 'lab/Q1-04', 'clock', 'mark', 'mark/2027-01-02:3', 'about', 'lessons', 'lessons/LS05', 'lessons/LS08', 'find', 'practice', 'practice/DB-B-1', 'reference']) { await go(page, h); await page.waitForTimeout(80); await noSideScroll(page); } }
});

test('the whole app works from the keyboard', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Safari reaches links with Option and Tab unless a setting is changed');
  await begin(page, '2026-12-31T10:00:00Z');
  await page.keyboard.press('Tab'); // from the heading
  await page.locator('.tabs a', { hasText: 'Recall' }).focus(); await page.keyboard.press('Enter'); await expect(page.getByRole('heading', { level: 1, name: 'Recall' })).toBeFocused();
  await page.keyboard.press('Tab'); await page.keyboard.press('ArrowRight'); await expect(page.getByRole('radio', { name: 'Begum' })).toBeChecked();
  await page.getByRole('button', { name: /^Start 16/ }).focus(); await page.keyboard.press('Enter'); await page.getByLabel('Your answer').focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Enter');
  await expect(page.locator('.answer')).toBeVisible(); await page.getByRole('button', { name: 'Got it right' }).focus(); await page.keyboard.press('Enter'); await expect(page.locator('.bar')).toContainText('2 of 16');
});

test('accessibility: the parent’s progress page', async ({ page }) => {
  await fetch('http://localhost:4310/__reset'); await page.goto('/'); await signIn(page, 'parent@example.com'); await expect(page.getByRole('table')).toBeVisible();
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze(); expect(r.violations.map(v => v.id + ' ' + v.nodes[0]?.target)).toEqual([]); await noSideScroll(page);
});
