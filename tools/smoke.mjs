/**
 * Browser smoke test: `npm run dev` in another shell, then `npm run smoke [url] [screenshotDir]`.
 * Fails on console errors or warnings, or if the player does not move.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const url = process.argv[2] ?? 'http://localhost:5173/';
const shots = process.argv[3];
// CHROMIUM_PATH reuses an already installed browser instead of `npx playwright install chromium`.
// On Windows a fresh Chromium profile tries a blank password on the user's account once, and enough of those
// lock it. A profile that already holds the answer skips the try.
const profile = mkdtempSync(join(tmpdir(), 'karafener-smoke-'));
const known = { os_password_blank: false, os_password_last_changed: '99999999999999999' };
writeFileSync(join(profile, 'Local State'), JSON.stringify({ password_manager: known }));
const browser = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.CHROMIUM_PATH || undefined,
  viewport: { width: 1280, height: 720 },
});
const page = browser.pages()[0] ?? (await browser.newPage());
const problems = [];
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') problems.push(`${m.type()}: ${m.text()}`);
});
page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
page.on('response', (r) => r.status() >= 400 && problems.push(`HTTP ${r.status()} ${r.url()}`));

await page.goto(url, { waitUntil: 'networkidle' });
if (shots) await page.screenshot({ path: `${shots}/title.png` });
await page.getByRole('button', { name: 'Başla' }).click();
// The title painting drains into the lantern, then the opening plays; any key ends it.
await page.waitForTimeout(1900);
await page.keyboard.press('KeyK');
await page.waitForTimeout(300);
await page.keyboard.down('KeyD');
await page.waitForTimeout(700);
await page.keyboard.up('KeyD');
await page.waitForTimeout(100);
if (shots) await page.screenshot({ path: `${shots}/playing.png` });
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
const paused = await page.getByRole('button', { name: 'Devam et' }).isVisible();
if (!paused) problems.push('pause screen did not appear');

// Only the dev server exposes the game handle.
const moved = await page.evaluate(() => {
  const game = window.karafener;
  if (!game) return null;
  const { player, level } = game.view;
  return Math.hypot(player.pos.x - level.playerStart.pos.x, player.pos.z - level.playerStart.pos.z);
});
if (moved !== null && moved < 1) problems.push(`player barely moved: ${moved}`);

console.log(`smoke: moved=${moved === null ? 'n/a' : moved.toFixed(2)} m, ${problems.length} problem(s)`);
for (const p of problems) console.log(p);
await browser.close();
rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
process.exit(problems.length > 0 ? 1 : 0);
