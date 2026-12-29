import { expect, test, type Page } from '@playwright/test';
import { begin, go, heading, PASSWORD, rows, signIn } from './help';
const part = (page: Page, name: string | RegExp) => page.locator('.part').filter({ has: page.getByRole('heading', { level: 2, name }) });

test('a lesson: answers only after an attempt, then finishing it ticks Today', async ({ page }) => {
  await begin(page, '2026-12-31T10:00:00Z');
  await page.locator('.next').getByRole('link', { name: 'Open the lesson' }).click();
  await expect(heading(page, /^Lesson 3\. Begum, Introduction/)).toBeVisible();
  const recall = part(page, /^Recall/), task = part(page, /^Task:/), exit = part(page, /^Exit check/);
  await expect(page.getByText('Claim, method, voice and evidence.')).toHaveCount(0); await expect(page.getByText('A strength you could use:')).toHaveCount(0); await expect(page.getByText('leaving these people out of history does harm')).toHaveCount(0);
  await recall.getByRole('button', { name: 'Show the answers' }).click(); await expect(recall.getByRole('alert')).toContainText('Answer every question first');
  for (let i = 0; i < 3; i++) await recall.locator('textarea').nth(i).fill(i ? '?' : 'Four layers');
  await recall.getByRole('button', { name: 'Show the answers' }).click(); await expect(recall).toContainText('Claim, method, voice and evidence.'); await expect(recall).toContainText('You wrote: Four layers');
  await expect(part(page, 'Priority reading')).toContainText('In your printed copy of From Sylhet to Spitalfields, the Introduction.');
  await part(page, 'Teaching notes').getByRole('button', { name: 'Card R4' }).first().click(); await expect(page.getByRole('dialog')).toContainText('Why it matters:'); await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Finish this lesson' }).click(); await expect(page.locator('main > .problem')).toHaveText('Still to do: the task, the exit check.');
  await task.getByRole('button', { name: /I’ve done it/ }).click(); await expect(task).toContainText('A strength you could use:');
  await exit.getByRole('radio', { name: 'On paper' }).check({ force: true }); await exit.getByRole('button', { name: /Show the answers/ }).click(); await expect(exit).toContainText('leaving these people out of history does harm');
  await page.waitForTimeout(500); await page.reload(); await expect(recall).toContainText('You wrote: Four layers');
  await page.getByRole('button', { name: 'Finish this lesson' }).click(); await expect(page.getByRole('link', { name: 'Next: Lesson 4' })).toBeVisible();
  await go(page, ''); await expect(page.getByRole('checkbox', { name: /^Lesson 3\./ })).toBeChecked();
});

test('Lesson 1 waits for the two practice plans, and never names the bands before she tries', async ({ page }) => {
  await begin(page, '2026-12-30T10:00:00Z'); await go(page, 'lessons/LS01');
  await expect(page.getByText('Do both practice plans first.')).toBeVisible(); await expect(page.locator('.part')).toHaveCount(0);
  await page.getByRole('button', { name: 'I’ve done both on paper' }).click();
  await expect(page.locator('.example')).toContainText('how does Shabna Begum examine'); await expect(page.locator('.sample h3')).toHaveText(['Paragraph A', 'Paragraph B', 'Paragraph C']);
  await expect(page.getByText('A is the 2:1.')).toHaveCount(0); await part(page, /^Task:/).getByRole('button', { name: /I’ve done it/ }).click(); await expect(page.getByText('A is the 2:1.')).toBeVisible();
});

test('lessons stay shut until their day, and the difficult chapters carry their content note', async ({ page }) => {
  await begin(page, '2026-12-31T10:00:00Z'); await go(page, 'lessons/LS09'); await expect(heading(page, 'Not open yet')).toBeVisible(); await expect(page.getByText('Lesson 9 opens on Friday 1 January')).toBeVisible();
  await go(page, 'lessons'); await expect(page.locator('.rowbtn.shut')).toHaveCount(11);
  await go(page, 'lessons/LS05'); await expect(page.locator('.note').first()).toContainText('Begum’s Chapter 2 prints racist slurs'); await go(page, 'lessons/LS06'); await expect(page.locator('main')).not.toContainText('Content note');
});

test('Find It: ninety seconds, then where it is', async ({ page }) => {
  await begin(page, '2026-12-31T10:00:00Z'); await go(page, 'find'); await expect(page.getByText('print racist slurs or describe attacks')).toBeVisible();
  await page.getByRole('button', { name: 'Start 5 passages' }).click(); await expect(page.getByText('Words to look for')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start 90 seconds' }).click(); await expect(page.getByRole('timer')).toHaveText(/^1:(30|2\d)$/); await page.clock.fastForward('00:20');
  await page.getByRole('button', { name: 'Found it' }).click(); await expect(page.getByRole('status')).toHaveText(/^2\d seconds\. Is this the place\?$/); await expect(page.getByText('Words to look for')).toBeVisible();
  await page.getByLabel('Page in your copy').fill('12'); await page.getByRole('button', { name: 'Yes, that’s it' }).click(); await expect(page.locator('.bar')).toContainText('2 of 5');
  await page.getByRole('button', { name: 'Start 90 seconds' }).click(); await page.clock.fastForward('01:31'); await expect(page.getByRole('status')).toContainText('Time’s up'); await page.getByRole('button', { name: 'Next' }).click(); await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.getByText(/^1 of \d+ found so far/)).toBeVisible();
});

test('Find It: the set for 6 January ticks Today', async ({ page }) => {
  await begin(page, '2027-01-06T10:00:00Z'); await page.locator('li', { has: page.getByRole('checkbox', { name: 'Find It' }) }).getByRole('link', { name: 'Start' }).click();
  for (let i = 0; i < 10; i++) { await expect(page.locator('.bar')).toContainText(`${i + 1} of 10`); await page.getByRole('button', { name: 'Start 90 seconds' }).click(); await page.getByRole('button', { name: 'Found it' }).click(); await page.getByRole('button', { name: 'Yes, that’s it' }).click(); }
  await expect(heading(page, '10 of 10 found')).toBeVisible(); await go(page, ''); await expect(page.getByRole('checkbox', { name: 'Find It' })).toBeChecked();
});

test('Practice: a debate and a writing task', async ({ page }) => {
  await begin(page, '2026-12-31T10:00:00Z'); await go(page, 'practice'); await expect(page.locator('.list a')).toHaveCount(4 + 6);
  await page.getByRole('link', { name: /Need or politics/ }).click(); await expect(page.locator('.sides section')).toHaveCount(2);
  await page.getByRole('button', { name: 'Save my judgement' }).click(); await expect(page.getByRole('alert')).toContainText('Write your judgement first');
  await page.getByLabel('Your judgement').fill('Need was political.'); await page.getByRole('button', { name: 'Save my judgement' }).click(); await expect(page.locator('.yours')).toHaveText('Need was political.');
  await go(page, 'practice/WS-B-1'); await expect(page.getByText('Could someone disagree with my first sentence?')).toHaveCount(0);
  await page.getByRole('button', { name: 'Start 10 minutes' }).click(); await page.clock.fastForward('09:00'); await page.getByRole('button', { name: /I’ve written it/ }).click();
  await page.getByRole('checkbox').first().check(); await page.getByRole('button', { name: 'Finish' }).click(); await go(page, 'practice'); await expect(page.locator('.rowbtn', { hasText: 'Done' })).toHaveCount(2);
});

test('Reference: tabs, one search across all of it, and nothing about how the pack was made', async ({ page }) => {
  await begin(page, '2026-12-31T10:00:00Z'); await go(page, 'reference'); await expect(page.locator('.ref > div')).toHaveCount(46);
  for (const [tab, n] of [['Dates', 54], ['Terms', 39], ['Safe wording', 35]] as const) { await page.getByRole('radio', { name: tab }).check({ force: true }); await expect(page.locator('.ref > div')).toHaveCount(n); }
  await expect(page.locator('main')).not.toContainText(/the brief|seed E5|independent review/i);
  await page.getByLabel('Search all of it').fill('kadir'); await expect(page.locator('.ref')).toContainText(['Abdul Kadir']); await page.getByLabel('Search all of it').fill('howe'); await expect(page.locator('.ref dt')).toHaveText([/^Darcus Howe/]); await page.getByLabel('Search all of it').fill('GLC amnesty'); await expect(page.locator('main')).toContainText('The GLC’s amnesty of 1977–78');
  await page.getByLabel('Search all of it').fill('zzzz'); await expect(page.getByText('Nothing matches.')).toBeVisible();
});

test('Parent view: what she has finished, never what she wrote. She is told, and cannot open it herself', async ({ browser, page, contextOptions }) => {
  await begin(page); await expect(page.getByText('Who can see your work?')).toBeVisible(); await expect(page.getByRole('link', { name: 'Progress' })).toHaveCount(0); await page.getByRole('button', { name: 'OK' }).click(); await expect(page.getByText('Who can see your work?')).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Practice plan 1' }).check(); await go(page, 'lab/Q2-01'); await page.getByRole('button', { name: 'Start 10 minutes' }).click(); await page.getByLabel('Your answer in one sentence').fill('PRIVATE WORDS'); await page.getByLabel('Your points, in order').fill('PRIVATE WORDS'); await page.getByRole('button', { name: /Show the notes/ }).click();
  await go(page, 'progress'); await expect(page.locator('.cover')).toBeVisible();
  await expect.poll(async () => (await rows()).filter(r => r.kind === 'attempt' && r.data.shown).length, { timeout: 10_000 }).toBe(1);
  const other = await browser.newContext({ ...contextOptions, baseURL: 'http://localhost:4310' }), dad = await other.newPage(), seen: string[] = []; dad.on('response', async r => { if (r.url().includes('/sb/')) seen.push(await r.text().catch(() => '')); });
  await dad.goto('/'); await signIn(dad, 'parent@example.com', PASSWORD);
  await expect(dad.getByRole('row', { name: /Wednesday 30 December/ })).toContainText('1 of 8'); await expect(dad.locator('main')).toContainText('How does Begum show that home was something'); await expect(dad.locator('main')).not.toContainText('PRIVATE WORDS'); expect(seen.join('')).not.toContain('PRIVATE WORDS');
  await expect(dad.getByRole('link', { name: 'Progress' })).toHaveAttribute('aria-current', 'page'); await other.close();
});

test('a device that still holds the version 1 data keeps working, and catches up when it connects', async ({ page }) => {
  await begin(page, '2026-12-31T10:00:00Z');
  await page.evaluate(() => new Promise<void>(done => { const o = indexedDB.open('pol113'); o.onsuccess = () => { const s = o.result.transaction('kv', 'readwrite').objectStore('kv'), g = s.get('pack'); g.onsuccess = () => { const { more, ...old } = g.result; s.put({ ...old, hash: 'old' }, 'pack').onsuccess = () => { o.result.close(); done(); }; }; }; }));
  await page.route('**/api/content*', r => r.abort()); await page.reload(); await go(page, 'lessons'); await expect(page.getByText('needs a connection the first time')).toBeVisible(); await go(page, 'recall'); await expect(page.getByRole('button', { name: /^Start 16/ })).toBeVisible();
  await page.unroute('**/api/content*'); await page.evaluate(() => dispatchEvent(new Event('online'))); await go(page, 'lessons'); await expect(page.getByRole('link', { name: /^3\. Begum/ })).toBeVisible({ timeout: 10_000 });
});
