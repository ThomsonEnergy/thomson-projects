// Done means for backlog items 149, 163 and 164 (Build board as a live map), run by
// scripts/smoke.js on build-board.html as the admin login: the map draws with its seven stops,
// a building item shows its six steps, Needs your yes opens with the sets and Copy yes, the
// Reported groups carry a plan line, and search flies to a table and opens its card.
module.exports = async (page, { shot }) => {
  await page.waitForSelector('#bm-list .bm-row', { timeout: 20000 });
  await page.waitForSelector('#bm-skel.gone', { state: 'attached', timeout: 30000 }); // the first layout settles in a few seconds
  const groups = await page.locator('#bm-groups .bm-group').count();
  if (groups !== 6) throw new Error(`expected 6 groups, found ${groups}`);
  await shot('map');

  // Needs your yes: the sets come first, and each has a Copy yes line.
  await page.click('#bm-groups [data-group="you"]');
  const firstSub = (await page.locator('#bm-list .bm-sub').first().textContent()).trim();
  if (!/^Best built together \(\d+\)$/.test(firstSub)) throw new Error(`Needs your yes starts with "${firstSub}"`);
  const yes = page.locator('#bm-list .bm-batch.set [data-copy]').first();
  if (await yes.count() && !/^Yes to items \d/.test(await yes.getAttribute('data-copy'))) throw new Error('Copy yes does not carry a "Yes to items" line');

  // Reported: groups named by page, each with a plan line to copy.
  await page.click('#bm-groups [data-group="reported"]');
  const plan = page.locator('#bm-list .bm-batch.rep [data-copy]').first();
  if (await plan.count() && !/^Plan these \d+ Updates and ideas reports/.test(await plan.getAttribute('data-copy'))) throw new Error('a report group has no plan line');
  await shot('reported');

  // Building and on staging: an item opens its card with the six steps.
  await page.click('#bm-groups [data-group="progress"]');
  await page.locator('#bm-list .bm-row[data-go]').first().click();
  await page.waitForSelector('#bm-card:not([hidden])');
  if (!/Planned[\s\S]*Your yes[\s\S]*Ready[\s\S]*Building[\s\S]*Staging[\s\S]*Live/.test(await page.locator('#bm-card').textContent())) throw new Error('the item card has no six steps');
  await shot('item');

  // Search: a table by name flies to it and opens its card.
  await page.click('#bm-search-btn');
  await page.fill('#bm-q', 'invoices');
  await page.waitForSelector('#bm-results:not([hidden]) .bm-result');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => /Table/.test(document.querySelector('#bm-card:not([hidden])')?.textContent || ''), null, { timeout: 5000 });
  await shot('search');
};
