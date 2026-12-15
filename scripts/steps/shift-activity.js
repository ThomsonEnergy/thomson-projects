// Done means for item 141 (Packing, Travelling or On site), as clicks. Runs on the desktop view of
// home.html as admin@staging.test, clocked into J9002 (On site, since a few hours ago, on the first
// of the job's two stages: give J9002 a second stage for the run).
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

  // 2b. Stage: the job's stages in one list, the one the shift is on showing; pick the other
  await page.waitForSelector('#clock-activity-row .clock-stage-select');
  const stage = page.locator('#clock-activity-row .clock-stage-select');
  const stageWas = await stage.inputValue();
  if (!stageWas) throw new Error('the Stage list should show the stage the shift is on');
  const stageNext = await stage.locator('option').evaluateAll((os, was) => os.map(o => o.value).find(v => v && v !== was), stageWas);
  await stage.selectOption(stageNext);
  await page.waitForFunction((v) => { const el = document.querySelector('#clock-activity-row .clock-stage-select'); return el && el.value === v && !el.disabled; }, stageNext);
  if (await lit() !== 'On site') throw new Error('a stage change should leave On site lit');
  await shot('home-stage-changed');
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
  await page.waitForLoadState('networkidle').catch(() => {});
  if (!/Travelling/.test(await page.textContent('#job-time-body .jt-row .badge.draft'))) throw new Error('the open shift should be tagged Travelling on the Time tab');
  if (!/Packing.*Travelling.*On site/s.test(await page.textContent('#jt-activity-totals'))) throw new Error('the Time tab should total Packing, Travelling and On site');
  await shot('time-tab');

  // 5. Timesheets: the day shows the tag, and the day editor offers the three choices
  await page.goto(`${base}/timesheets.html`, { waitUntil: 'load' });
  await page.waitForSelector('#my-week-days .week-entry-row .badge.draft:has-text("Travelling")', { timeout: 30000 });
  await shot('timesheets-week');
  await page.click('#my-week-days .my-week-day:has(.week-entry-row)');
  // the blocks draw one after the other: wait for both shifts (three buttons each)
  await page.waitForFunction(() => document.querySelectorAll('#day-edit-overlay .day-block-activity').length === 6, null, { timeout: 30000 });
  if (await page.locator('#day-edit-overlay .day-block-activity:not(.secondary)').count() !== 2) throw new Error('each of the two job blocks should show one activity lit');
  await shot('timesheets-day-editor');

  // change the first block (the closed On site shift) to Packing and save: the week shows it
  await page.click('#day-edit-overlay .day-block-activity[data-activity="packing"] >> nth=0');
  await page.click('#day-save-btn');
  await page.waitForSelector('#day-edit-overlay', { state: 'detached', timeout: 30000 });
  await page.waitForSelector('#my-week-days .week-entry-row .badge.draft:has-text("Packing")', { timeout: 30000 });
  await shot('timesheets-tag-changed');
};
