// Done means for item 141 (Packing, Travelling or On site), as clicks. Runs on the desktop view of
// home.html as admin@staging.test, clocked into J9002 (On site, since a few hours ago).
module.exports = async (page, { base, shot }) => {
  const lit = async () => (await page.locator('#clock-activity-row .clock-activity-btn[aria-pressed="true"]').textContent()).trim();

  // 1. Home: the job is a link that opens the job
  await page.waitForSelector('#clocked-into-line a');
  const href = await page.getAttribute('#clocked-into-line a', 'href');
  if (!/^\/project\.html\?id=/.test(href)) throw new Error(`the job should link to its page, got ${href}`);
  if (!/J9002/.test(await page.textContent('#clocked-into-line'))) throw new Error('Home should say Clocked into J9002');

  // 2. three buttons, On site lit; tap Travelling and it lights
  await page.waitForSelector('#clock-activity-row .clock-activity-btn');
  if (await page.locator('#clock-activity-row .clock-activity-btn').count() !== 3) throw new Error('three buttons expected');
  if (await lit() !== 'On site') throw new Error(`On site should be lit first, got ${await lit()}`);
  await shot('home-on-site');
  await page.click('#clock-activity-row .clock-activity-btn[data-activity="travel"]');
  await page.waitForSelector('#clock-activity-row .clock-activity-btn[data-activity="travel"][aria-pressed="true"]');
  await shot('home-travelling');

  // 3. My Day shows the same row with the same one lit
  await page.goto(`${base}/my-day.html`, { waitUntil: 'load' });
  await page.waitForSelector('#clock-activity-row .clock-activity-btn[data-activity="travel"][aria-pressed="true"]');
  if (!/Travelling to J9002/.test(await page.textContent('#active-project-name'))) throw new Error('My Day should say Travelling to J9002');
  await shot('my-day-travelling');

  // 4. the job's Time tab: the shifts are tagged, with the three totals
  await page.goto(`${base}${href}&tab=time`, { waitUntil: 'load' });
  await page.waitForSelector('#jt-activity-totals', { timeout: 30000 });
  if (!/Travelling/.test(await page.textContent('#job-time-body .jt-row .badge.draft'))) throw new Error('the open shift should be tagged Travelling on the Time tab');
  await page.locator('#jt-activity-totals').scrollIntoViewIfNeeded();
  await shot('time-tab');

  // 5. Timesheets: the day shows the tag, and the day editor offers the three choices
  await page.goto(`${base}/timesheets.html`, { waitUntil: 'load' });
  await page.waitForSelector('#my-week-days .week-entry-row .badge.draft:has-text("Travelling")', { timeout: 30000 });
  await shot('timesheets-week');
  await page.click('#my-week-days .my-week-day:has(.badge.draft)');
  await page.waitForSelector('#day-edit-overlay .day-block-activity');
  if (await page.locator('#day-edit-overlay .day-block-activity:not(.secondary)').count() < 1) throw new Error('each job block should show its activity lit');
  await shot('timesheets-day-editor');
  await page.click('#day-cancel-btn');
};
