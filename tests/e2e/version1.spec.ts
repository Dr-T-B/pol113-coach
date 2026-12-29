import { expect, test } from '@playwright/test';
import { at, begin, go, heading, PASSWORD, rows, signIn } from './help';

test('only the two accounts get in, and the content is not in the public files', async ({ page, request }) => {
  await fetch('http://localhost:4310/__reset');
  await page.goto('/');
  await page.getByLabel('Email').fill('her@example.com'); await page.getByLabel('Password', { exact: true }).fill('wrong');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText(/don’t match/);
  await page.getByLabel('Email').fill('stranger@example.com'); await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText(/can’t use the app/);
  await expect(page.getByRole('link', { name: /sign up|create/i })).toHaveCount(0);
  expect((await request.get('/api/content')).status()).toBe(401);
  expect((await request.get('/api/content', { headers: { authorization: 'Bearer nonsense' } })).status()).toBe(401);
  await signIn(page);
});

test('the live security settings break nothing and nothing outside the app is contacted', async ({ page }) => {
  const problems: string[] = [], outside: string[] = [];
  page.on('console', m => { if (/Content Security Policy|Refused to/i.test(m.text())) problems.push(m.text()); }); page.on('request', r => { if (!r.url().startsWith('http://localhost:4310') && !r.url().startsWith('data:')) outside.push(r.url()); });
  await begin(page, '2026-12-31T10:00:00Z');
  for (const h of ['recall', 'lab', 'lab/Q1-04', 'clock', 'mark', 'about', '']) { await go(page, h); await page.waitForTimeout(100); }
  expect(problems).toEqual([]); expect(outside).toEqual([]);
  expect((await page.request.get('/')).headers()['x-robots-tag']).toContain('noindex');
});

test('Today: steps, minutes, the next action and ticks that last', async ({ page }) => {
  await begin(page, '2026-12-30T10:00:00Z');
  await expect(heading(page, 'Wednesday 30 December')).toBeVisible();
  await expect(page.locator('.cover')).toContainText('8 days to go');
  await expect(page.getByText('0 of 8 done')).toBeVisible();
  await expect(page.locator('.next')).toContainText('Practice plan 1');
  await page.getByRole('checkbox', { name: 'Practice plan 1' }).check();
  await expect(page.locator('.next')).toContainText('Practice plan 2');
  await expect(page.getByText('1 of 8 done')).toContainText('2 h 46 min left');
  await page.waitForTimeout(600); await page.reload();
  await expect(page.getByRole('checkbox', { name: 'Practice plan 1' })).toBeChecked();
  await expect(page.getByText('Only clean, unmarked copies')).toHaveCount(0);
});

test('Recall: cards for both books, marked right or missed, with a page number', async ({ page }) => {
  await begin(page, '2026-12-31T10:00:00Z');
  await go(page, 'recall');
  for (const book of ['Begum', 'Tharoor']) {
    await page.getByRole('radio', { name: book }).check({ force: true });
    await page.getByRole('button', { name: /^Start 16 cards/ }).click();
    await expect(page.locator('.facts')).toContainText(book);
    await expect(page.locator('.answer')).toHaveCount(0);
    await page.getByLabel('Your answer').fill('My try');
    await page.getByRole('button', { name: /Show me/ }).click();
    await expect(page.locator('.answer')).toContainText('Why it matters:'); await expect(page.locator('.yours')).toContainText('My try');
    await page.getByLabel('Page in your copy').fill('27');
    await page.getByRole('button', { name: 'Missed it' }).click();
    await page.getByRole('button', { name: /Show me/ }).click(); await page.getByRole('button', { name: 'Got it right' }).click();
    await expect(page.locator('.bar')).toContainText('3 of 16');
    await page.getByRole('button', { name: 'Stop' }).click();
  }
  // The next day the missed cards come first.
  await page.clock.setSystemTime(at('2027-01-01T09:00:00Z')); await page.waitForTimeout(500); await page.reload(); await go(page, 'recall');
  await expect(page.locator('.counts')).toContainText(/Missed last time\s*2|2\s*Missed last time/);
  await page.getByRole('button', { name: /^Start 16/ }).click(); await page.getByRole('button', { name: /Show me/ }).click();
  await expect(page.getByLabel('Page in your copy')).toHaveValue('27');
});

test('Recall: finishing the day’s set ticks it on Today', async ({ page }) => {
  await begin(page, '2026-12-31T10:00:00Z'); await go(page, 'recall');
  await page.getByRole('button', { name: 'Today’s set: sixteen quick questions' }).click();
  for (let i = 0; i < 16; i++) { await page.getByRole('button', { name: /Show me/ }).click(); await page.getByRole('button', { name: i === 4 ? 'Missed it' : 'Got it right' }).click(); }
  await expect(heading(page, '15 of 16 right')).toBeVisible();
  await page.getByRole('button', { name: 'Try these again now' }).click(); await expect(page.locator('.bar')).toContainText('1 of 1');
  await go(page, ''); await expect(page.getByRole('checkbox', { name: 'Sixteen quick questions' })).toBeChecked();
});

test('Question Lab: a plan for each book, and no notes before an attempt', async ({ page }) => {
  await begin(page, '2026-12-31T10:00:00Z');
  for (const id of ['Q2-01', 'Q1-04']) {
    await go(page, `lab/${id}`);
    await expect(page.locator('.wording')).toBeVisible(); await expect(page.locator('.question')).toContainText('Not a prediction');
    await expect(page.getByText('The trap')).toHaveCount(0);
    await page.getByRole('button', { name: 'Start 10 minutes' }).click();
    await expect(page.getByRole('timer')).toHaveText(/^(10:00|9:5\d)$/);
    await page.getByRole('button', { name: /Show the notes/ }).click();
    await expect(page.getByRole('alert')).toContainText('one-sentence answer'); await expect(page.getByText('The trap')).toHaveCount(0);
    await page.getByLabel('Your answer in one sentence').fill('Home had to be claimed.'); await page.getByLabel('Your points, in order').fill('1. The door\n2. The street');
    await page.getByRole('button', { name: /Show the notes/ }).click();
    for (const h of ['The jobs in this question', 'The trap', 'What could go in it', 'The best objection']) await expect(page.getByRole('heading', { name: h })).toBeVisible();
    await expect(page.locator('.yours')).toContainText('Home had to be claimed.');
    await page.locator('.notes .code').first().click(); await expect(page.getByRole('dialog')).toContainText('Why it matters:');
    await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('Question Lab: the example question’s notes wait for the essay, and a paper plan counts', async ({ page }) => {
  await begin(page, '2026-12-30T10:00:00Z');
  await page.getByRole('link', { name: 'Open the question' }).first().click();
  await page.getByRole('button', { name: 'Start 10 minutes' }).click();
  await page.getByRole('radio', { name: 'On paper' }).check({ force: true });
  await page.getByRole('button', { name: /My plan is written/ }).click();
  await expect(page.getByRole('heading', { name: 'Which jobs did your plan do?' })).toBeVisible();
  await expect(page.getByText('open on Saturday 2 January')).toBeVisible(); await expect(page.getByRole('heading', { name: 'The trap' })).toHaveCount(0);
  await go(page, ''); await expect(page.getByRole('checkbox', { name: 'Practice plan 1' })).toBeChecked();
});

test('reserved questions cannot be opened early, even by typing the address', async ({ page }) => {
  await begin(page, '2027-01-03T10:00:00Z');
  await go(page, 'lab/Q1-08'); await expect(heading(page, 'Not open yet')).toBeVisible(); await expect(page.locator('.wording')).toHaveCount(0);
  await go(page, 'lab'); await page.getByRole('radio', { name: 'Tharoor' }).check({ force: true });
  await expect(page.getByText('4 more questions arrive on Monday 4 January and Wednesday 6 January')).toBeVisible();
  await go(page, 'lab/set/2027-01-04:2'); await expect(page.getByText('How has your focus book changed')).toHaveCount(0);
  await go(page, 'lab/ways/tharoor'); await expect(page.locator('.way')).toHaveCount(0);
  await go(page, 'mark/2027-01-05:0:1'); await expect(page.getByText('You can mark this from Wednesday 6 January')).toBeVisible();
});

test('Exam clock: 1pm to 4pm by hand, past a screen lock, with the change at 2:30', async ({ page }) => {
  await begin(page, '2027-01-05T12:55:00Z');
  await expect(page.getByText('Only clean, unmarked copies')).toBeVisible();
  await page.getByRole('link', { name: 'Go to the exam clock' }).click();
  await expect(page.getByText('It isn’t in this app')).toBeVisible();
  await page.getByRole('button', { name: 'Set the clock for 1:00pm' }).click();
  await expect(heading(page, 'Starts at 1:00pm')).toBeVisible(); await expect(page.getByRole('timer')).toHaveText(/^(5:00|4:5\d)$/);
  await page.clock.fastForward('05:00');
  await expect(heading(page, 'Plan essay 1')).toBeVisible(); await expect(page.getByText('Ask for the sealed paper now.')).toBeVisible();
  // The phone locks for 47 minutes, and nothing runs in that time.
  await page.clock.fastForward('47:00');
  await expect(heading(page, 'Write essay 1')).toBeVisible(); await expect(page.getByRole('timer')).toHaveText(/^3[23]:\d\d$/);
  // The app is closed and opened again.
  await page.reload(); await go(page, 'clock');
  await expect(heading(page, 'Write essay 1')).toBeVisible(); await expect(page.getByRole('timer')).toHaveText(/^3[23]:\d\d$/);
  await page.clock.fastForward('34:00'); await expect(heading(page, 'Check essay 1')).toBeVisible();
  for (let i = 0; i < 3; i++) { await page.getByRole('button', { name: `Open the book (${3 - i} left)` }).click(); await expect(page.getByText(/Book open: 1:(30|2\d)/)).toBeVisible(); await page.clock.fastForward('01:31'); }
  await expect(page.getByText('used all three look-ups')).toBeVisible();
  await page.clock.fastForward('05:00');
  await expect(heading(page, 'Stop. Change question')).toBeVisible();
  await page.clock.fastForward('12:00'); await expect(heading(page, 'Write essay 2')).toBeVisible();
  await page.clock.fastForward('01:10:00'); await expect(heading(page, 'Check essay 2')).toBeVisible(); await expect(page.getByRole('button', { name: 'Open the book (3 left)' })).toBeVisible();
  await page.clock.fastForward('10:00');
  await expect(heading(page, 'Pens down')).toBeVisible(); await expect(page.getByText('Put both essays away until tomorrow')).toBeVisible(); await expect(page.getByText('The first essay ran past 2:30')).toBeVisible();
  await go(page, ''); await expect(page.getByRole('checkbox', { name: /Full rehearsal/ })).toBeChecked();
});

test('Exam clock: one essay, late start at 1:04, stopped by hand', async ({ page }) => {
  await begin(page, '2027-01-02T13:04:00Z');
  await go(page, 'clock/2027-01-02:3'); await page.getByRole('button', { name: 'Start the clock' }).click();
  await expect(page.getByRole('timer')).toHaveText(/^(6:00|5:5\d)$/); await expect(page.locator('.wording')).toContainText('Shabna Begum');
  await go(page, ''); await expect(page.getByRole('link', { name: /exam clock is running/ })).toBeVisible(); await page.getByRole('link', { name: /exam clock is running/ }).click();
  await page.getByRole('button', { name: 'Stop the clock' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Stop it' }).click();
  await expect(heading(page, 'Clock stopped')).toBeVisible();
  await go(page, ''); await expect(page.getByRole('checkbox', { name: /Timed essay 1/ })).not.toBeChecked();
});

test('Self-mark: seven criteria, three targets on Today, notes open, and no overall grade', async ({ page }) => {
  await begin(page, '2027-01-02T15:00:00Z');
  await go(page, 'mark'); await expect(page.locator('.label')).toContainText('Not the official POL113 scheme');
  await page.getByRole('link', { name: /Timed essay 1/ }).click();
  await page.getByRole('button', { name: 'Finish marking' }).click(); await expect(page.getByRole('alert')).toContainText('Still to mark: Addressing the task');
  const groups = page.locator('.criterion'); await expect(groups).toHaveCount(7);
  for (let i = 0; i < 7; i++) await groups.nth(i).getByRole('radio', { name: i === 2 ? '2:2' : i === 0 ? 'First' : '2:1' }).check({ force: true });
  await expect(groups.nth(2)).toContainText('To reach a 2:1:'); await expect(groups.nth(1)).toContainText('To reach a First:');
  await page.locator('.ideas button').first().click(); await page.getByLabel('Target 2').fill('Name the speaker each time.'); await page.getByLabel('Target 3').fill('Write the conclusion first.');
  await page.getByRole('button', { name: 'Finish marking' }).click();
  await expect(page.locator('.marks tbody tr')).toHaveCount(7);
  expect(await page.locator('main').innerText()).not.toMatch(/out of 50|\/50|overall|predicted grade|total/i);
  await page.getByRole('link', { name: 'Read the notes on this question' }).click();
  await go(page, 'lab/ways/begum'); await expect(page.locator('.way')).toHaveCount(3);
  await go(page, ''); await expect(page.locator('.targets')).toContainText('Name the speaker each time.'); await expect(page.locator('.targets')).toContainText('Begin each paragraph with a claim, not an event.');
  await expect(page.getByRole('checkbox', { name: 'Mark your own essay' })).toBeChecked();
});

test('two devices: work moves between them, and unsent writing is never lost', async ({ browser, page, contextOptions }) => {
  await begin(page);
  const other = await browser.newContext({ ...contextOptions, baseURL: 'http://localhost:4310' }), two = await other.newPage(); await two.goto('/'); await signIn(two);
  await go(page, 'lab/Q2-01'); await page.getByRole('button', { name: 'Start 10 minutes' }).click(); await page.getByLabel('Your answer in one sentence').fill('From the first device');
  await expect.poll(async () => (await rows()).find(r => r.kind === 'attempt')?.data.answer, { timeout: 10_000 }).toBe('From the first device');
  await go(two, 'about'); await two.getByRole('button', { name: 'Save online now' }).click(); await go(two, 'lab/Q2-01');
  await expect(two.getByLabel('Your answer in one sentence')).toHaveValue('From the first device');
  // The second device goes offline and writes. The first then writes something newer and sends it.
  await other.setOffline(true); await two.getByLabel('Your answer in one sentence').fill('Written offline on the second'); await two.waitForTimeout(500);
  await page.getByLabel('Your answer in one sentence').fill('Newer, from the first');
  await expect.poll(async () => (await rows()).find(r => r.kind === 'attempt')?.data.answer, { timeout: 10_000 }).toBe('Newer, from the first');
  await other.setOffline(false); await two.evaluate(() => dispatchEvent(new Event('online')));
  await expect.poll(async () => (await rows()).filter(r => r.kind === 'attempt').map(r => r.data.answer).sort(), { timeout: 15_000 }).toEqual(['Newer, from the first', 'Written offline on the second']);
  await expect(two.getByLabel('Your answer in one sentence')).toHaveValue('Newer, from the first'); await expect(two.getByText('Your other plans (1)')).toBeVisible();
  await other.close();
});

test('signing out removes everything from the device, and her work comes back when she signs in', async ({ page }) => {
  await begin(page); await page.getByRole('checkbox', { name: 'Practice plan 1' }).check();
  await go(page, 'about'); await page.getByRole('button', { name: 'Sign out' }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Email')).toBeVisible();
  expect(await page.evaluate(() => new Promise(r => { const o = indexedDB.open('pol113'); o.onsuccess = () => { const q = o.result.transaction('recs').objectStore('recs').count(); q.onsuccess = () => r(q.result); }; }))).toBe(0);
  await signIn(page); await expect(page.getByRole('checkbox', { name: 'Practice plan 1' })).toBeChecked();
});

test('an expired sign-in never locks her out, and nothing is lost', async ({ page }) => {
  await begin(page); await fetch('http://localhost:4310/__down?on=1');
  await page.getByRole('checkbox', { name: 'Practice plan 1' }).check(); await page.waitForTimeout(3500);
  await expect(page.locator('.sync')).toHaveText('Saved on this device');
  await page.reload(); await expect(page.getByRole('checkbox', { name: 'Practice plan 1' })).toBeChecked();
  await fetch('http://localhost:4310/__down?on=0'); await page.evaluate(() => dispatchEvent(new Event('online')));
  await expect.poll(async () => (await rows()).length, { timeout: 10_000 }).toBe(1); await expect(page.locator('.sync')).toHaveText('Saved');
});

test('Exam clock: testing the sound plays two notes and never counts as a sitting', async ({ page }) => {
  await page.addInitScript(() => { const w = window as unknown as { notes: number }; w.notes = 0; const start = OscillatorNode.prototype.start; OscillatorNode.prototype.start = function (t?: number) { w.notes++; return start.call(this, t); }; });
  await begin(page); await go(page, 'clock');
  await page.getByRole('button', { name: 'Test the sound' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'two notes' })).toBeVisible();
  // The notes play as soon as the browser has started the sound, which takes a moment. Then exactly two, and no more.
  await expect.poll(() => page.evaluate(() => (window as unknown as { notes: number }).notes)).toBe(2); await page.waitForTimeout(1000);
  expect(await page.evaluate(() => (window as unknown as { notes: number }).notes)).toBe(2);
  await expect(page.getByRole('button', { name: 'Start the clock' })).toBeVisible();
  expect((await rows()).filter(r => r.kind === 'sitting' || r.kind === 'clock')).toEqual([]);
});
