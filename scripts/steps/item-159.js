// Done means for item 159 (five bugs from Bugs & Updates), as clicks. Runs on the desktop view of
// project.html?id=<J9002>&tab=tasks as admin@staging.test. Adds a long onsite task, checks the whole
// title shows while editing, ticks and unticks "Required before this job can be scheduled", then
// deletes the test task. The booking answers layout and the AI location line are checked apart.
const LONG = 'Item 159 test: come back to fit the isolator cover on the east wall once the sparky has the new bracket from the wholesaler, check the battery vents';

module.exports = async (page, { shot }) => {
  page.on('dialog', (d) => d.accept());
  const item = () => page.locator('.jt-item', { has: page.locator('.jt-title', { hasText: 'Item 159 test' }) }).first();

  // 1. add a long onsite task
  const quick = page.locator('.jt-quick[data-type="onsite"]');
  await quick.waitFor({ timeout: 30000 });
  await quick.fill(LONG);
  await quick.press('Enter');
  await item().waitFor({ timeout: 30000 });

  // 2. open it: the title box shows every word (no scrolling inside a one-line box)
  await item().locator('.jt-main').click();
  const box = item().locator('.jt-title-edit');
  await box.waitFor({ timeout: 15000 });
  const fits = await box.evaluate((el) => el.scrollHeight <= el.clientHeight + 2 && el.clientHeight > 30);
  if (!fits) throw new Error('the task title box should grow to show the whole title');
  await shot('task-title-whole');

  // 3. tick "Required before this job can be scheduled": the row says so
  await item().locator('.jt-required').check();
  await page.waitForFunction(() => [...document.querySelectorAll('.jt-meta')].some((m) => /Required before scheduling/.test(m.textContent)), null, { timeout: 30000 });
  await shot('task-required');

  // 4. untick it: the row no longer says so
  await item().locator('.jt-required').uncheck();
  await page.waitForFunction(() => ![...document.querySelectorAll('.jt-item')].some((i) => /Item 159 test/.test(i.textContent) && /Required before scheduling/.test(i.querySelector('.jt-meta')?.textContent || '')), null, { timeout: 30000 });

  // 5. clean up: delete the test task
  await item().locator('[data-act="delete"]').click();
  await page.waitForFunction(() => ![...document.querySelectorAll('.jt-title')].some((t) => /Item 159 test/.test(t.textContent)), null, { timeout: 30000 });
  await shot('task-deleted');
};
