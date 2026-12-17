// Done means for item 151 (Site report), as clicks. Runs on the desktop view of my-day.html as
// staff@staging.test, clocked into J9002 (a do and charge job) on site since an hour ago, with no
// site report on J9002 today.
module.exports = async (page, { base, shot }) => {
  const clipName = `Mystery clip ${Date.now() % 100000}`;   // a part that is in nobody's Stock yet
  const visible = (sel) => page.locator(sel).first().isVisible().catch(() => false);

  // 1. Clock out: the Site report opens by itself, no separate stock popup, no note box
  await page.waitForSelector('#clock-out-btn', { state: 'visible', timeout: 30000 });
  await page.click('#clock-out-btn');
  for (let i = 0; i < 40 && !(await visible('#cko-finish-btn')); i++) {
    for (const sel of ['#cko-next-btn', '#cko-break-no', '#cko-break-continue-btn', '#cko-laha-no', '#cko-job-not-complete', '#cko-job-no-book', '#cko-job-status-continue']) {
      if (await visible(sel)) { await page.click(sel).catch(() => {}); break; }
    }
    await page.waitForTimeout(700);
  }
  await page.waitForSelector('#cko-finish-btn', { timeout: 5000 });
  if (await page.locator('#cko-note-text').count()) throw new Error('the old note box should be gone from Before you go');
  await shot('before-you-go');
  await page.click('#cko-finish-btn');
  await page.waitForSelector('#sr-work', { timeout: 30000 });
  if (!/Site report: J9002/.test(await page.textContent('.te-modal h2'))) throw new Error('the Site report should open for J9002');
  await shot('report-opens-at-clock-out');

  // 2. Later: My Day shows the red bar until someone writes it; tapping it opens the report
  await page.click('#sr-later');
  await page.waitForSelector('.site-report-owing', { timeout: 30000 });
  await shot('red-bar');
  await page.click('.site-report-owing');
  await page.waitForSelector('#sr-work');

  // 3. Say or type it in one go, Sort it out fills the parts
  await page.fill('#sr-work', 'Replaced the faulty 20A breaker on the pool circuit with one 20A breaker from the van and picked up a weatherproof enclosure from Middys for the junction box. Tested, all working. Need to come back to fit the cover.');
  await page.click('#sr-sort');
  await page.waitForFunction(() => { const b = document.querySelector('#sr-sort'); return b && !b.disabled; }, null, { timeout: 90000 });
  const sorted = await page.locator('#sr-lines .sr-line').count();
  console.log(`sort: ${sorted} line(s) from the AI; message: ${(await page.textContent('#sr-msg')).trim() || 'none'}`);
  await shot('sorted');
  if (!sorted) {
    // no AI key on this site: the same report by hand
    await page.fill('#sr-search', '20A');
    await page.click('#sr-results .sr-pick');
    await page.click('#sr-places .sr-place:has-text("Bought for this job")');
    await page.fill('#sr-search', 'Weatherproof enclosure');
    await page.click('#sr-results .sr-new');
    await page.fill('#sr-left', 'Come back to fit the cover');
  }

  // 4. A part that is not in Stock, from the van: a name and a number, no "how many left"
  await page.click('#sr-places .sr-place:has-text("Van")');
  await page.fill('#sr-search', clipName);
  await page.click('#sr-results .sr-new');
  const clip = page.locator(`#sr-lines .sr-line:has-text("${clipName}")`);
  await clip.waitFor();
  if (await clip.locator('.sr-left-count').count()) throw new Error('a part the app has no count for should not ask how many are left');
  if (!/office will price it/.test(await clip.textContent())) throw new Error('a new part should say the office will price it');
  await shot('filled');

  // 5. Save: the report is in, the red bar goes
  await page.click('#sr-save');
  await page.waitForSelector('#sr-work', { state: 'detached', timeout: 30000 });
  await page.waitForFunction(() => !document.querySelector('.site-report-owing'), null, { timeout: 30000 });
  await shot('saved-bar-gone');

  // 6. The job Summary shows the report with what was used
  const href = await page.getAttribute('#active-job-card a[href^="/project.html"], a[href^="/project.html?id="]', 'href').catch(() => null);
  await page.goto(`${base}${href || '/project.html?id=00000000-0000-4000-c000-000000000002'}`, { waitUntil: 'load' });
  await page.waitForSelector('#site-reports-card', { timeout: 30000 });
  const card = await page.textContent('#site-reports-card');
  if (!card.includes(clipName) || !/breaker/i.test(card)) throw new Error('the Site reports card should show the work and the parts');
  await page.locator('#site-reports-card').scrollIntoViewIfNeeded();
  await shot('job-summary-card');
};
