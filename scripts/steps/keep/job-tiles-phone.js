// The job page (items 193 and 197) and a quote on a phone, as clicks: the four columns on a laptop, the closed
// lines, the crew's lists, the bottom bar, job notes and Gear used. The smoke run opens the steps on its
// desktop view, so this one makes the window phone sized itself. Runs as admin@staging.test on J5007 and quote
// Q5017. Leaves nothing changed: the tasks it adds are deleted, the CCEW reason is taken off and the job note
// is put back (its old copies stay, as they do for anyone).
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
  const isShown = (sel) => page.locator(sel).first().isVisible();
  let note; // as it was
  const tidy = () => page.evaluate(async ([id, notes]) => {
    await supabaseClient.from('job_tasks').delete().eq('project_id', id).in('description', ['Tile check, delete me', 'Tile check on site, delete me']);
    await supabaseClient.from('projects').update({ ccew_not_required_reason: null, ...(notes === undefined ? {} : { notes }) }).eq('id', id);
    localStorage.removeItem(`teops-job-note:${id}`);
  }, [JOB, note]);

  // the job is shown at a stage where its CCEW is due, whatever stage the test site has it at (nothing is saved)
  await page.route(/\/rest\/v1\/projects\?/, async (r) => {
    if (r.request().method() !== 'GET') { await r.continue(); return; }
    const res = await r.fetch();
    const body = (await res.text()).replace(/("pipeline_stage":\s*)"[^"]*"/g, '$1"client_handover"');
    await r.fulfill({ response: res, body });
  });
  // a laptop has four columns on one screen, the rest one line each; made phone sized and back (a tablet turned round)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`${base}/project.html?id=${JOB}`, { waitUntil: 'load' });
  await page.waitForSelector('#job-latest .jl-row');
  await page.waitForLoadState('networkidle');
  await tidy();
  const columns = () => page.$$eval('.job-col', (e) => e.map((c) => [...c.querySelectorAll('.ht-title, .card:not(.te-tile) h2')].filter((x) => x.offsetParent).map((x) => x.firstChild.textContent || x.textContent).join('|')).join(' / '));
  const laptop = await columns();
  must((await page.$$('.job-col')).length === 4 && !(await isShown('#jqb-dock')), 'a laptop has four columns and no bottom bar');
  for (const id of ['#job-tasks-list', '#installer-summary-card', '#clock-here-card', '#job-photos-today', '#job-gear-today', tile('attention')]) {
    must(await topOf(id) < 860, `${id} should be on screen without scrolling`);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await filled();
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForSelector('#job-latest .jl-row');
  let back = await columns(); // the cards take a moment to move
  for (let i = 0; i < 25 && back !== laptop; i++) { await page.waitForTimeout(200); back = await columns(); }
  must(back === laptop, `turned back, every card should be where it was: ${laptop} // ${back}`);
  await page.setViewportSize({ width: 390, height: 844 });

  try {
    // 1. the task lists are open at the top, with Handover paperwork as its own card
    note = await page.evaluate(async (id) => {
      const { data: { user } } = await supabaseClient.auth.getUser();
      const one = (description, task_type) => ({ project_id: id, description, task_type, created_by: user.id });
      await supabaseClient.from('job_tasks').insert([one('Tile check, delete me', 'handover'), one('Tile check on site, delete me', 'onsite')]);
      return (await supabaseClient.from('projects').select('notes').eq('id', id).single()).data.notes;
    }, JOB);
    await page.goto(`${base}/project.html?id=${JOB}`, { waitUntil: 'load' });
    await filled();
    const line1 = (text) => page.getByText(text, { exact: true }).first();
    await page.waitForSelector('#job-tasks-list .tk-item');
    must(!(await page.$('.te-tile.open')), 'every line should start closed');
    must(await topOf('#job-tabs') < 844, 'the tabs should be on the first screen');
    must(await line1('Tile check, delete me').isVisible() && await line1('Tile check on site, delete me').isVisible(), 'On site checklist and Handover paperwork are both open');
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

    // 3. the bar is there on every tab, and the job search goes to the task
    await page.click('#job-tabs [data-panel="documents"]');
    must(await isShown('#jqb-photo') && await isShown('#jqb-gear') && await isShown('#jqb-post') && await isShown('#jqb-clock'), 'Photo, Gear used, Post and the clock are on every tab');
    await page.click('#jqb-more');
    await page.click('#jqb-search');
    await page.fill('#job-search-input', 'Tile check on site');
    await page.click('.js-result:has-text("Tile check on site")');
    await page.waitForTimeout(900);
    const at = await topOf('.tk-item.js-flash');
    must(at > 0 && at < 760, 'the search puts the task on screen');

    // 4. Job notes save by themselves, and the old one can be put back; Gear used never saves on a quick tap
    await tap('note');
    await page.click('#job-note-card [data-jn="edit"]');
    await page.waitForTimeout(600);
    await page.keyboard.type('Tile check wifi');
    await page.waitForFunction(() => document.querySelector('[data-jn="said"]').textContent === 'Saved', null, { timeout: 10000 });
    await page.click('#job-note-card [data-jn="edit"]');
    must((await line('note')) === 'Tile check wifi' || (await page.textContent('.jn-text')).startsWith('Tile check wifi'), 'the new line is on top');
    must(await isShown('[data-jn="old"]') || !note, 'Old copies has the one before');
    await tap('note');
    // a long note shows its first lines while closed and scrolls inside its own box, so the rows below stay close
    await page.evaluate(async ([id, notes]) => { await supabaseClient.from('projects').update({ notes }).eq('id', id); localStorage.removeItem(`teops-job-note:${id}`); }, [JOB, Array.from({ length: 40 }, (_, i) => `Tile check line ${i + 1}`).join('\n')]);
    await page.reload({ waitUntil: 'load' });
    await filled();
    must((await line('note')).includes('Tile check line 1') && (await line('note')).includes('Tile check line 2'), 'a closed note shows its first two lines');
    await shot('phone-long-note-closed');
    await tap('note');
    const box = await page.$eval('.jn-text', (e) => { const h = e.clientHeight; e.scrollTop = 9999; return [h, e.scrollTop]; });
    must(box[0] < 400 && box[1] > 100, `a long note scrolls in its own box (${box})`);
    const gap = await page.evaluate(() => { const t = [...document.querySelectorAll('.jt-rows > .te-tile')].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect()); return t.slice(1).map((r, i) => Math.round(r.top - t[i].bottom)); });
    must(gap.length > 3 && gap.every((g) => g === 6), `every row is its own box, one gap apart (${gap})`);
    await shot('phone-long-note-open');
    await tap('note');
    await page.click('#jqb-gear');
    await page.waitForSelector('#sr-search');
    must(!(await isShown('#sr-work')), 'Gear used opens at what did you use, the rest folded');
    await page.click('#sr-save');
    must(await page.getByText('Hold for one second').last().isVisible(), 'a quick tap says to hold');
    await page.click('#sr-later');

    // 5. two stay open; Back comes back to both at the same place; an open head stays at the top
    await tap('people');
    await tap('linked');
    must(await isOpen('people') && await isOpen('linked'), 'opening one never closes another');
    await tap('costs');
    await page.evaluate(() => { const t = document.querySelector('.te-tile[data-tile="costs"]'); scrollBy(0, t.getBoundingClientRect().top + 250); });
    await page.waitForTimeout(500);
    const bar = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--alert-h')) || 0);
    must(Math.abs(await topOf(`${tile('costs')} .ht-head`) - bar) <= 2, 'the head of an open line stays at the top');
    await shot('phone-open-tile');
    const place = await topOf(tile('costs'));
    await page.evaluate(() => { location.href = '/tasks.html'; });
    await page.waitForURL(/tasks\.html/);
    await page.waitForLoadState('load');
    await page.goBack();
    await filled();
    await page.waitForTimeout(2500);
    must(await isOpen('people') && await isOpen('linked') && await isOpen('costs'), 'Back should open the same tiles');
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
