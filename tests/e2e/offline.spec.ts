import { expect, test } from '@playwright/test';
import { begin, go, heading, rows, signIn } from './help';

test('aeroplane mode: everything in version 1 works after a cold start, then saves online later', async ({ page, context }) => {
  await begin(page, '2027-01-02T12:58:00Z');
  await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true));
  await page.waitForTimeout(1500);
  // Two locks: the browser says it is offline, and the server drops every connection that still gets through.
  await context.setOffline(true); await fetch('http://localhost:4310/__cut?on=1');
  await page.reload();
  await expect(heading(page, 'Saturday 2 January')).toBeVisible();
  // Fonts come from the device too.
  expect(await page.evaluate(() => document.fonts.ready.then(() => [...document.fonts].filter(f => f.status === 'loaded').length))).toBeGreaterThanOrEqual(2);
  await page.getByRole('checkbox', { name: /Lesson 13/ }).check();
  for (const book of ['Begum', 'Tharoor']) {
    await go(page, 'recall'); await page.getByRole('radio', { name: book }).check({ force: true }); await page.getByRole('button', { name: /^Start 16/ }).click();
    await page.getByRole('button', { name: /Show me/ }).click(); await page.getByRole('button', { name: 'Got it right' }).click(); await page.getByRole('button', { name: 'Stop' }).click();
    await go(page, `lab/${book === 'Begum' ? 'Q2-05' : 'Q1-05'}`); await page.getByRole('button', { name: 'Start 10 minutes' }).click();
    await page.getByLabel('Your answer in one sentence').fill(`${book} offline`); await page.getByLabel('Your points, in order').fill('One'); await page.getByRole('button', { name: /Show the notes/ }).click(); await expect(page.getByRole('heading', { name: 'The trap' })).toBeVisible();
  }
  for (const [h, t] of [['lessons/LS14', 'Priority reading'], ['practice/DB-B-1', 'You decide'], ['reference', 'People'], ['find', 'Find It']]) { await go(page, h!); await expect(page.getByRole('heading', { name: new RegExp(t!) }).first()).toBeVisible(); }
  await go(page, 'clock/2027-01-02:3'); await page.getByRole('button', { name: 'Set the clock for 1:00pm' }).click();
  await page.clock.fastForward('45:00'); await expect(heading(page, 'Write')).toBeVisible();
  await page.clock.fastForward('50:00'); await expect(heading(page, 'Pens down')).toBeVisible();
  await page.getByRole('link', { name: 'Mark my essay' }).click();
  for (let i = 0; i < 7; i++) await page.locator('.criterion').nth(i).getByRole('radio', { name: '2:1' }).check({ force: true });
  for (let i = 1; i <= 3; i++) await page.getByLabel(`Target ${i}`).fill(`Offline target ${i}`);
  await page.getByRole('button', { name: 'Finish marking' }).click();
  await page.waitForTimeout(800); await page.reload();
  await expect(page.locator('.sync')).toHaveText('Saved on this device'); await expect(page.locator('.marks')).toBeVisible();
  expect(await rows()).toHaveLength(0);
  await context.setOffline(false); await fetch('http://localhost:4310/__cut?on=0'); await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect.poll(async () => (await rows()).map(r => r.kind).filter((k, i, a) => a.indexOf(k) === i).sort(), { timeout: 15_000 }).toEqual(['attempt', 'card', 'clock', 'mark', 'sitting', 'step']);
  await expect(page.locator('.sync')).toHaveText('Saved');
});

test('a first visit never claims that a new version is ready', async ({ browser, contextOptions }) => {
  for (let i = 0; i < 12; i++) {
    await fetch('http://localhost:4310/__reset'); const c = await browser.newContext({ ...contextOptions, baseURL: 'http://localhost:4310' }), p = await c.newPage();
    await p.goto('/'); await signIn(p); await p.waitForFunction(() => navigator.serviceWorker.ready.then(() => true)); await p.waitForTimeout(400);
    await expect(p.getByText('A new version is ready')).toHaveCount(0); await c.close();
  }
});
test('a real new version is offered, waits for her, and then takes over', async ({ page }) => {
  await begin(page); await page.waitForFunction(() => navigator.serviceWorker.ready.then(() => true)); await page.reload(); await expect(page.locator('.cover')).toBeVisible();
  await fetch('http://localhost:4310/__release'); await page.evaluate(() => navigator.serviceWorker.ready.then(r => r.update()).then(() => {}));
  await page.getByRole('link', { name: 'A new version is ready' }).click(); await page.getByRole('button', { name: 'Update now' }).click();
  await page.waitForTimeout(1500); await expect(page.getByRole('heading', { level: 1, name: 'About this app' })).toBeVisible(); await expect(page.getByRole('button', { name: 'Update now' })).toHaveCount(0);
});
