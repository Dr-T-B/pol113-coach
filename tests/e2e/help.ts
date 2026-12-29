import { expect, type Page } from '@playwright/test';
export const PASSWORD = 'local-test-only';
export const at = (s: string) => new Date(s);
/** Starts from an empty database. Pass a time to move the browser's clock. */
export async function begin(page: Page, when?: string) {
  await fetch('http://localhost:4310/__reset?life=99999999');
  if (when) await page.clock.install({ time: at(when) });
  await page.goto('/'); await signIn(page);
}
export async function signIn(page: Page, email = 'her@example.com', password = PASSWORD) {
  await page.getByLabel('Email').fill(email); await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator(email.startsWith('parent') ? 'h1:text("Her progress")' : '.cover')).toBeVisible();
}
export const rows = async () => await (await fetch('http://localhost:4310/__rows')).json() as { kind: string; id: string; data: any; user_id: string }[];
export const go = (page: Page, hash: string) => page.evaluate(h => { location.hash = '#/' + h; }, hash);
export const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { level: 1, name });
export const noSideScroll = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
