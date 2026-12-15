// Done means for backlog item 149 (Build board), run by scripts/smoke.js on build-board.html
// as the admin login: the four columns fill, search narrows them, a row opens its plan.
module.exports = async (page, { shot }) => {
  await page.waitForSelector('#board-cols [data-col="live"] .board-row');
  for (const col of ['you', 'progress', 'planned', 'live']) {
    if (!(await page.locator(`#board-cols [data-col="${col}"] .board-row`).count())) throw new Error(`the ${col} column is empty`);
  }
  await shot('board');
  await page.fill('#board-search', 'build board');
  if ((await page.locator('#board-cols .board-row').count()) > 3) throw new Error('search did not narrow the board');
  await page.locator('#board-cols .board-row', { hasText: 'Build board' }).first().click();
  await page.waitForFunction(() => /Done means/.test(document.querySelector('.te-modal .board-plan')?.textContent || ''));
  await shot('plan');
};
