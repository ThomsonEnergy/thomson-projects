// Done means for item 122 part 1 (every job on the plan), as clicks. Runs on the desktop view of
// schedule.html?view=plan as admin@staging.test. Needs the staging test jobs as seeded: J9003 with no
// dates (in No dates yet) and Q9001 as a quote that is still open. The TAFE sheet upload is not here:
// it needs the read-tafe-sheet function, so it is clicked on a Netlify preview.
const J9003 = '00000000-0000-4000-c000-000000000003';
const J9002 = '00000000-0000-4000-c000-000000000002';
const Q9001 = '00000000-0000-4000-c000-000000000001';

module.exports = async (page, { base, shot }) => {
  const bar = (id) => page.locator(`.plan-bar[data-project="${id}"]`).first();
  const left = async (id) => Math.round((await bar(id).boundingBox()).x);
  const settle = () => page.waitForLoadState('networkidle').catch(() => {});
  // every change ends with a toast that says what was done: wait for it, so the next click finds the change saved
  const toast = (re) => page.waitForFunction((src) => new RegExp(src).test((document.querySelector('.te-toast') || {}).textContent || ''), re.source, { timeout: 30000 });

  // 1. a job with no dates is in No dates yet; First gap puts it on the chart
  await page.waitForSelector(`[data-list="undated"] [data-gap="${J9003}"]`, { timeout: 30000 });
  await shot('plan-no-dates-yet');
  await page.click(`[data-gap="${J9003}"]`);
  await bar(J9003).waitFor({ timeout: 30000 });
  await toast(/J9003 planned for/);
  const placed = await left(J9003);

  // 2. drag the bar a couple of weeks on, then Undo puts it back
  // grab it left of the middle: the right edge of a bar stretches it
  const box = await bar(J9003).boundingBox();
  const grabX = box.x + Math.max(2, box.width * 0.3);
  await page.mouse.move(grabX, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(grabX + 80, box.y + box.height / 2, { steps: 8 });
  await page.mouse.move(grabX + 170, box.y + box.height / 2, { steps: 8 });
  await page.mouse.up();
  await toast(/J9003 moved from/);
  if (Math.abs(await left(J9003) - placed) < 40) throw new Error('the bar should have moved');
  await shot('plan-bar-moved');
  await page.click('#plan-undo');
  await toast(/Undone: J9003 moved from/);
  if (Math.abs(await left(J9003) - placed) > 2) throw new Error('Undo should put the bar back where it was');
  await shot('plan-undo-back');

  // 3. the find box jumps the chart to a job that is off screen (J9002 was in November)
  if (await bar(J9002).count()) throw new Error('J9002 should start off screen for the find box check');
  await page.fill('#plan-search', 'J9002');
  await bar(J9002).waitFor({ timeout: 30000 });
  await shot('plan-found-j9002');
  await page.fill('#plan-search', '');
  await page.waitForTimeout(600);

  // 4. the crew load row opens the week's sum
  await page.locator('.plan-load[data-week]').first().click();
  await page.waitForSelector('text=Crew load, week of');
  const has = (await page.locator('.plan-crew tfoot strong').textContent()).trim();
  if (!/^\d+(\.\d+)?$/.test(has)) throw new Error(`the crew sum should end in the days the crew has, got "${has}"`);
  await shot('plan-crew-load');
  await page.locator('[data-close]').first().click();

  // 5. put the job on hold, Waiting on client: it leaves the chart and sits under On hold
  await page.fill('#plan-search', 'J9003');
  await bar(J9003).waitFor({ timeout: 30000 });
  await page.click(`[data-open="${J9003}"]`);
  await page.click('#plan-hold-open');
  await page.check('input[name="plan-hold-reason"][value="client"]');
  await page.click('#plan-hold-save');
  await toast(/J9003/);
  await page.waitForSelector(`[data-list="held"] [data-item="${J9003}"]`, { timeout: 30000 });
  if (await bar(J9003).count()) throw new Error('a job on hold should be off the chart');
  await page.fill('#plan-search', '');
  await page.waitForTimeout(600);
  await shot('plan-on-hold');

  // 6. Pipeline: drag a quote tile down onto a week, it holds a place (the tile stays in its column)
  await page.goto(`${base}/dashboard.html`, { waitUntil: 'load' });
  const tile = page.locator(`.pipeline-card[data-id="${Q9001}"]`);
  await tile.waitFor({ timeout: 30000 });
  await page.waitForSelector('#pipeline-plan-body .plan-load[data-week]', { timeout: 30000 });
  await settle();
  const stageBefore = await tile.getAttribute('data-stage');
  await page.locator('#pipeline-plan').scrollIntoViewIfNeeded();
  const from = await tile.boundingBox();
  const week = await page.locator('#pipeline-plan-body .plan-load[data-week]').nth(3).boundingBox();
  const lane = await page.locator('#pipeline-plan-body .plan-scroll').boundingBox();
  await page.mouse.move(from.x + 40, from.y + 14);
  await page.mouse.down();
  await page.mouse.move(from.x + 60, from.y + 60, { steps: 6 });
  await page.mouse.move(week.x + week.width / 2, Math.min(lane.y + lane.height - 10, week.y + 70), { steps: 12 });
  await page.mouse.up();
  await page.waitForSelector(`#pipeline-plan-body .plan-bar[data-project="${Q9001}"]`, { timeout: 30000 });
  await settle();
  if (await page.locator(`.pipeline-card[data-id="${Q9001}"]`).getAttribute('data-stage') !== stageBefore) throw new Error('the tile should stay in its column');
  await shot('pipeline-quote-on-plan');
};
