// Item 160 Done means as clicks (scripts/smoke.js --steps). Runs as admin on dashboard.html against
// the staging test jobs after test activity was added on staging: J9002 has a client email and a
// task by the staff login, J9003 a feed post tagging admin and a document by staff, Q9001 has been quiet for weeks.
const J9002 = '00000000-0000-4000-c000-000000000002';
const Q9001 = '00000000-0000-4000-c000-000000000001';
const J9003 = '00000000-0000-4000-c000-000000000003';

module.exports = async (page, { base, shot }) => {
  const card = (id) => page.locator(`.pipeline-card[data-id="${id}"]`);
  await page.waitForSelector('.ja-dot', { timeout: 15000 });

  // an orange dot with 2 on J9002, a red Quiet badge on Q9001
  const dot = card(J9002).locator('.ja-dot');
  if (!(await dot.evaluate((el) => el.classList.contains('ja-client')))) throw new Error('J9002 dot is not orange');
  if ((await dot.innerText()).trim() !== '2') throw new Error('J9002 dot does not say 2');
  const quiet = card(Q9001).locator('.ja-quiet.ja-late');
  if (!/Quiet \d+d/.test(await quiet.innerText())) throw new Error('Q9001 has no red Quiet badge');
  await shot('board-dots');

  // hover: the newest lines, the client email first
  await dot.hover();
  await page.waitForSelector('.ja-pop.ja-in .ja-line', { timeout: 3000 });
  const lines = await page.locator('.ja-pop .ja-line span').allInnerTexts();
  if (!/^Client emailed: /.test(lines[0] || '')) throw new Error(`first line is "${lines[0]}"`);
  if (!lines.some((t) => t.startsWith('Task added'))) throw new Error('task line missing');
  await shot('popover');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(400);

  // the Client filter leaves only J9002; the Quiet filter shows Q9001 and not J9002
  await page.click('.ja-chip[data-f="client"]');
  const shown = await page.locator('.pipeline-card:not([hidden])').evaluateAll((els) => els.map((e) => e.dataset.id));
  if (shown.length !== 1 || shown[0] !== J9002) throw new Error(`Client filter shows ${shown.length} cards`);
  await shot('filter-client');
  await page.click('.ja-chip[data-f="quiet"]');
  if (!(await card(Q9001).isVisible()) || (await card(J9002).isVisible())) throw new Error('Quiet filter wrong');
  await shot('filter-quiet');
  await page.click('.ja-chip[data-f="quiet"]');
  if (!(await card(J9002).isVisible())) throw new Error('second tap did not show everything');

  // tapping the client line opens J9002 on its Emails tab, which records the view
  await dot.click();
  await page.click('.ja-pop .ja-line >> nth=0');
  await page.waitForURL(/project\.html\?id=.*&tab=emails/, { timeout: 15000 });
  await page.waitForSelector('#job-tabs .settings-tab.active[data-panel="emails"]', { timeout: 15000 });
  await page.waitForTimeout(1500); // job-seen.js upsert
  await shot('job-emails-tab');

  // back on the board, J9002's dot has gone for admin
  await page.goto(`${base}/dashboard.html`);
  await page.waitForSelector('.ja-quiet', { timeout: 15000 });
  await page.waitForTimeout(1000);
  if (await card(J9002).locator('.ja-dot').count()) throw new Error('J9002 dot still there after opening the job');
  await shot('board-after-open');

  // J9003 (a feed post tagging admin, a document by staff) still has its blue dot
  if (!(await card(J9003).locator('.ja-dot:not(.ja-client)').count())) throw new Error('J9003 has no blue dot');

  // the same badges on the Jobs and Quotes lists
  await page.goto(`${base}/quotes.html`);
  await page.waitForSelector(`[data-ja-id="${Q9001}"] .ja-quiet`, { timeout: 15000 });
  await shot('quotes-list');
  await page.goto(`${base}/projects.html`);
  await page.waitForSelector(`[data-ja-id="${J9003}"] .ja-dot`, { timeout: 15000 });
  await shot('jobs-list');
};
