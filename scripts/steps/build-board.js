// Done means for backlog items 149 and 163 (Build board), run by scripts/smoke.js on
// build-board.html as the admin login: the five columns show, search narrows them, a row
// opens its plan, and a batch in Ready to build copies its build line.
module.exports = async (page, { shot }) => {
  await page.waitForSelector('#board-cols [data-col="live"] .board-row');
  for (const col of ['you', 'progress', 'planned', 'live']) {
    if (!(await page.locator(`#board-cols [data-col="${col}"] .board-row`).count())) throw new Error(`the ${col} column is empty`);
  }
  // Ready to build is empty whenever every plan with a yes has been picked up, so only its card must show.
  const ready = page.locator('#board-cols [data-col="ready"]');
  if (!/^Ready to build \(\d+\)$/.test((await ready.locator('h2').first().textContent()).trim())) throw new Error('the Ready to build column is missing');
  await shot('board');
  const copy = ready.locator('.board-copy').first();
  if (await copy.count()) {
    await copy.click();
    await page.waitForFunction(() => /Copied|Copy this line/.test(document.body.textContent));
    if (!/^Build (item|batch) \d/.test(await copy.getAttribute('data-copy'))) throw new Error('the Copy button does not carry a build line');
  }
  await page.fill('#board-search', 'build board');
  if ((await page.locator('#board-cols .board-row').count()) > 3) throw new Error('search did not narrow the board');
  await page.locator('#board-cols .board-row', { hasText: 'Build board' }).first().click();
  await page.waitForFunction(() => /Done means/.test(document.querySelector('.te-modal .board-plan')?.textContent || ''));
  await shot('plan');
};
