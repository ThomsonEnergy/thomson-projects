// Done means for item 193 (the job card and the quote as slim tiles on a phone), as clicks. The smoke run
// opens the steps on its desktop view, so this one makes the window phone sized first. Runs as
// admin@staging.test on J5007 and quote Q5017. Leaves nothing changed: the task it adds is deleted and
// the CCEW reason is taken off again.
const JOB = '5eed0000-0000-4000-c000-000000000013';
const QUOTE = '5eed0000-0000-4000-c000-000000000005';
module.exports = async (page, { base, shot }) => {
  const must = (ok, why) => { if (!ok) throw new Error(why); };
  const tile = (k) => `.te-tile[data-tile="${k}"]`;
  const isOpen = (k) => page.$eval(tile(k), (e) => e.classList.contains('open'));
  const tap = async (k) => { await page.click(`${tile(k)} > .ht-head .ht-title`); await page.waitForTimeout(500); };
  const line = (k) => page.$eval(`${tile(k)} .ht-line`, (e) => e.textContent);
  const count = (k) => page.$eval(`${tile(k)} .ht-count`, (e) => (e.hidden ? 0 : Number(e.textContent)));
  const topOf = (sel) => page.$eval(sel, (e) => Math.round(e.getBoundingClientRect().top));
  const filled = () => page.waitForFunction(() => document.querySelector('.te-tile') && !document.querySelector('.te-tile:not([hidden]) .ht-line .te-shimmer'), null, { timeout: 25000 });
  const tidy = () => page.evaluate(async (id) => {
    await supabaseClient.from('job_tasks').delete().eq('project_id', id).eq('description', 'Tile check, delete me');
    await supabaseClient.from('projects').update({ ccew_not_required_reason: null }).eq('id', id);
  }, JOB);

  // a laptop has no tiles; the same page made phone sized gets them, and back again (a tablet turned round)
  await page.goto(`${base}/project.html?id=${JOB}`, { waitUntil: 'load' });
  await page.waitForSelector('#job-activity-log .activity-entry');
  await page.waitForLoadState('networkidle');
  must(!(await page.$('.te-tile')), 'a laptop should have no tiles');
  const order = () => page.$$eval('#panel-summary h2', (e) => e.map((x) => x.textContent).join('|'));
  const laptop = await order();
  await page.setViewportSize({ width: 390, height: 844 });
  await filled();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.waitForFunction(() => !document.querySelector('.te-tile'));
  must(await order() === laptop, `turned back, every card should be where it was: ${laptop} / ${await order()}`);
  await page.setViewportSize({ width: 390, height: 844 });
  await tidy();

  try {
    // 1. closed, about one screen, the tabs on the first screen, Money the same seven figures
    await page.goto(`${base}/project.html?id=${JOB}`, { waitUntil: 'load' });
    await filled();
    must(!(await page.$('.te-tile.open')), 'every tile should start closed');
    must(await topOf('#job-tabs') < 844, 'the tabs should be on the first screen');
    must(await page.evaluate(() => document.documentElement.scrollHeight) < 1500, 'the job should be under two screens');
    await shot('phone-job');
    await tap('money');
    must(await page.locator(`${tile('money')} .stat:visible`).count() === 7, 'Money opens to the seven figures');
    await tap('money');

    // 2. Needs attention goes to what fixes it, and the count drops when it is fixed
    const was = await count('attention');
    await tap('attention');
    await page.click('.jt-fix[data-key="ccew"]');
    await page.waitForTimeout(800);
    must(await isOpen('ccew') && await page.isVisible('#ccew-upload-btn'), 'No CCEW uploaded opens the CCEW tile');
    await page.fill('#ccew-reason-input', 'Half typed');
    await tap('ccew');
    await tap('ccew');
    must(await page.inputValue('#ccew-reason-input') === 'Half typed', 'what was typed stays when a tile is closed');
    await page.click('#ccew-save-reason-btn');
    await page.waitForFunction((n) => { const t = document.querySelector('.te-tile[data-tile="attention"]'); return t.hidden || Number(t.querySelector('.ht-count').textContent) === n - 1; }, was, { timeout: 10000 });

    // 3. + Add from the closed Tasks tile
    const tasks = await count('tasks');
    await page.click(`${tile('tasks')} .ht-side button`);
    await page.fill('#at-desc', 'Tile check, delete me');
    await page.click('#at-save-btn');
    await page.waitForFunction((n) => Number(document.querySelector('.te-tile[data-tile="tasks"] .ht-count').textContent) === n + 1, tasks, { timeout: 10000 });
    must(await count('tasks') === tasks + 1, 'the count on Tasks goes up');

    // 4. the job search opens the tile and goes to the task
    await page.click('#jqb-search');
    await page.fill('#job-search-input', 'Tile check');
    await page.click('.js-result:has-text("Tile check")');
    await page.waitForTimeout(900);
    must(await isOpen('tasks'), 'the search opens the Tasks tile');
    const at = await topOf('.tk-item.js-flash');
    must(at > 60 && at < 800, 'and the task is on screen');

    // 5. two stay open; Back comes back to both at the same place; an open head stays under the buttons
    await tap('linked');
    must(await isOpen('tasks') && await isOpen('linked'), 'opening one never closes another');
    await tap('costs');
    await page.evaluate(() => { const t = document.querySelector('.te-tile[data-tile="costs"]'); scrollBy(0, t.getBoundingClientRect().top + 250); });
    await page.waitForTimeout(500);
    const bar = await page.$eval('#job-quick-bar', (e) => Math.round(e.getBoundingClientRect().bottom));
    must(Math.abs(await topOf(`${tile('costs')} .ht-head`) - bar) <= 2, 'the head of an open tile stays under the quick buttons');
    await shot('phone-open-tile');
    const place = await topOf(tile('costs'));
    await page.evaluate(() => { location.href = '/tasks.html'; });
    await page.waitForURL(/tasks\.html/);
    await page.waitForLoadState('load');
    await page.goBack();
    await filled();
    await page.waitForTimeout(2500);
    must(await isOpen('tasks') && await isOpen('linked') && await isOpen('costs'), 'Back should open the same tiles');
    must(Math.abs(await topOf(tile('costs')) - place) <= 6, `Back should be at the same place (${await topOf(tile('costs'))}, was ${place})`);
    await tap('costs');
    must(!(await isOpen('costs')), 'one tap closes it from there');
  } finally { await tidy(); }

  // 6. the quote: opens on the first step to do; the row at the top goes back to the same place in each
  await page.goto(`${base}/project.html?id=${QUOTE}`, { waitUntil: 'load' });
  await page.waitForSelector('#qt-steps');
  await page.waitForFunction(() => document.querySelector('#cc-rows .cc-row'));
  await page.waitForTimeout(2500);
  must((await page.$$('#panel-quote .te-tile.open')).length === 1 && !(await page.$('#panel-quote .te-tile.open .ht-done.yes')), 'it opens on the first step not finished');
  const go = async (k) => { await page.click(`#qt-steps [data-step="${k}"]`); await page.waitForTimeout(600); };
  const spot = async (k, by) => { await go(k); await page.mouse.move(195, 500); await page.mouse.wheel(0, by); await page.waitForTimeout(700); return topOf(tile(k)); };
  await go('1');
  const one = await spot('1', 220);
  const three = await spot('3', 700);
  await go('1');
  must(Math.abs(await topOf(tile('1')) - one) <= 3, 'step 1 is where it was left');
  await go('3');
  must(Math.abs(await topOf(tile('3')) - three) <= 3, 'step 3 is where it was left');
  must(await isOpen('1') && await isOpen('3'), 'both steps are still open');
  must(await page.evaluate(() => document.documentElement.scrollWidth) <= 390, 'nothing runs off the side');
  await shot('phone-quote-pricing');
  must((await line('5')).length > 0, 'Send says what is next');
  // Email with something missing: Back to the quote goes to the step that needs it (nothing is sent)
  await go('5');
  await page.click('#email-quote-btn');
  await page.click('#gate-cancel');
  await page.waitForTimeout(600);
  must(await page.$eval('#qt-steps [aria-current="step"]', (e) => e.dataset.step) === '1', 'the step with the missing answer comes up');
};
