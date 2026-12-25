// Done means for item 180 (short Home page on a phone), as clicks. The smoke run opens the steps on
// its desktop view, so this one makes the window phone sized first. Runs as admin@staging.test,
// clocked in to a job. Leaves nothing changed: the order is put back.
module.exports = async (page, { base, shot }) => {
  const must = (ok, why) => { if (!ok) throw new Error(why); };
  const tile = (k) => `.te-tile[data-tile="${k}"]`;
  const isOpen = (k) => page.$eval(tile(k), (e) => e.classList.contains('open'));
  const filled = () => page.waitForFunction(() => ['schedule', 'attention', 'feed'].every((k) => !document.querySelector(`.te-tile[data-tile="${k}"] .ht-line .te-shimmer`)), null, { timeout: 20000 });
  const tap = async (k) => { await page.click(`${tile(k)} .ht-title`); await page.waitForTimeout(600); };

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/home.html`, { waitUntil: 'load' });
  await filled();

  // 1. every tile closed, the feed not fetched, the job in one card
  must(!(await page.$('.te-tile.open')), 'every tile should start closed');
  must(!(await page.evaluate(() => typeof renderFeedList === 'function')), 'the feed should not load until it is opened');
  must(/^\/project\.html\?id=/.test(await page.getAttribute('#clock-job', 'href')), 'the top of the job card should open the job');
  must(await page.locator('.home-clock.on button:visible').count() >= 5, 'Packing, Travelling, On site, Switch job and Clock out sit in the card');
  await page.waitForTimeout(800);
  await shot('phone-closed');

  // 2. Tags to answer: the oldest three, More, and Reply opens the box ready to type (nothing is sent)
  if (await page.$('#home-tags .tg-row')) {
    must(await page.locator('.tg-row:visible').count() <= 3, 'three tags at most until More is tapped');
    if (await page.$('.tg-more')) {
      await page.click('.tg-more');
      must(await page.$eval('.tg-list', (e) => e.clientHeight <= 340), 'the rest should scroll inside the box');
      await page.click('.tg-more');
    }
    await page.click('.tg-reply');
    must(await page.evaluate(() => document.activeElement.matches('.tg-text')), 'Reply should be ready to type');
    await shot('phone-tags');
  }

  // Needs attention: open it, open a group
  await tap('attention');
  await page.click('.ha-group[data-group="job"] .ha-toggle');
  await shot('phone-attention');

  // 3. through to a job and Back: the same tile and group are open
  await page.click('.ha-group[data-group="job"] .ha-view');
  await page.waitForURL((u) => !u.pathname.endsWith('/home.html'), { timeout: 20000 });
  await page.waitForLoadState('load');
  await page.goBack();
  await filled();
  must(await isOpen('attention'), 'Back should open the same tile');
  must(await page.$('.ha-group[data-group="job"].open'), 'Back should open the same group');

  // 4. the feed: + Post opens it with the box ready, and the other tile closes
  await page.click(`${tile('feed')} .ht-side button`);
  await page.waitForFunction(() => document.activeElement.classList.contains('feed-new-text'), null, { timeout: 15000 });
  must(!(await isOpen('attention')), 'one tile open at a time');
  await page.waitForSelector('#feed-list [data-post-id]');
  await shot('phone-feed');

  // 5. the pencil: Company feed to the top, then Back to standard
  await page.click('#edit-quick-nav-btn');
  await page.waitForSelector('#he-sections .he-row');
  const from = await page.locator('#he-sections .he-row[data-key="feed"] .drag-grip').boundingBox();
  const to = await page.locator('#he-sections .he-row').first().boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + 8, to.y + 4, { steps: 12 });
  await shot('phone-edit-home');
  await page.mouse.up();
  const saved = () => page.evaluate(async () => (await supabaseClient.from('profiles').select('ui_prefs').eq('id', myUserId).single()).data.ui_prefs.home_tiles || null);
  await page.waitForTimeout(1500);
  must((await saved() || [])[0] === 'feed', 'the new order should be saved on the profile');
  await page.click('#he-standard');
  await page.waitForTimeout(1500);
  must(await saved() === null, 'Back to standard should clear the saved order');
  await page.click('#he-done');
};
