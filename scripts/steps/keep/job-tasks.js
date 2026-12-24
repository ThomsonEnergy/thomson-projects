// Done means for items 201 and 217: Add task, an opened task, for the next visit, and the Tasks page, as clicks (the
// lists themselves are job-lists.js). Runs as sales@staging.test (or staff) on J5014, and J5013 to J5009 (the same
// address) for the next visit. The AI answers are made up here, since the test site has no key. Every task it
// makes is deleted again. On a phone it opens the Tasks tile first.
const fakePack = require('../job-pack-fake'), kit = require('../job-tasks-kit');
const JOB = '5eed0000-0000-4000-c000-000000000023';
const FINISHED = '5eed0000-0000-4000-c000-000000000024', NEXT = '5eed0000-0000-4000-c000-000000000012';
module.exports = async (page, { base, shot }) => {
  const { P, must, wait, list, row, has, tick, text, openRow, db, find, openJob, add, save, shut, tidy, pressed } = kit(page, base, JOB);
  await fakePack(page);
  await page.route('**/.netlify/functions/sort-job-task', (r) => r.fulfill({ json: { ok: true, sorted: { task: `${P}fix the gutter bracket`, subtasks: [`${P}long ladder`, `${P}2 brackets`], bring: [] } } }));
  await page.addInitScript(() => { window.sayIt = (btn, { onText }) => btn.addEventListener('click', () => onText('Fix the gutter bracket, need the long ladder and 2 brackets')); });
  await openJob(JOB);
  const me = await db(async () => (await supabaseClient.auth.getUser()).data.user.id);
  try {
    // 1. Add task: four lists, said out loud, and its gear is on Before you leave
    await openJob(JOB);
    await add('onsite');
    must((await page.$$eval('.tk-sheet [data-list]', (e) => e.map((x) => x.textContent).join())) === 'On site,Handover,Office,Next visit', 'four lists');
    await page.click('[data-mic="task"]');
    await page.waitForFunction(() => document.querySelectorAll('.tk-sub').length === 2);
    const due = await page.locator('[data-f="due"]').boundingBox(), sheet = await page.locator('.tk-sheet').boundingBox();
    must(due.x + due.width <= sheet.x + sheet.width, 'the Due box stays inside');
    await shot('add-task');
    await save();
    must(await has('fix the gutter bracket') && /long ladder/.test(await page.innerText(list('pack'))), 'the work is on On site, its ladder on Before you leave');

    // 2. an opened task: every box saves by itself, and its subtasks follow it to another list
    await openRow('fix the gutter bracket');
    must(!(await page.$('.tk-sheet [data-star], .tk-sheet [data-move], .tk-sheet [data-flip]')), 'no star, no Move up');
    await page.fill('[data-f="notes"]', 'The one on the blue van');
    await page.fill('[data-f="title"]', `${P}fix both gutter brackets`);
    await wait(1200);
    const today = await db(() => sydneyDateKey(new Date()));
    await page.fill('[data-f="due"]', today);
    await wait(900);
    await page.selectOption('.tk-sheet [data-f="for"]', `u:${me}`);
    await wait(900);
    await page.fill('[data-f="sub"]', `${P}take the old one off`);
    await page.press('[data-f="sub"]', 'Enter');
    await wait(1500);
    await shot('task-open');
    await page.click('.tk-sheet [data-list="handover"]');
    await wait(1500);
    must((await find(JOB, 'take the old one off'))[0].task_type === 'handover', 'its subtasks go with it');
    await page.click('.tk-sheet [data-list="onsite"]');
    await wait(1500);
    await shut();
    const [t] = await find(JOB, 'fix both gutter brackets');
    must(t && t.notes === 'The one on the blue van' && t.due_date === today && t.assigned_to_user_id === me && t.task_type === 'onsite', `every box saved: ${JSON.stringify(t)}`);
    must(/The one on the blue van[\s\S]*You[\s\S]*Due today|You[\s\S]*Due today[\s\S]*The one on the blue van/.test(await text('fix both gutter brackets')), 'and the row shows it');
    await tidy();

    // 3. for the next visit, on a finished job: it is on the next job there
    await openJob(FINISHED);
    await add('onsite');
    await page.fill('[data-f="task"]', `${P}refit the cover`);
    await page.fill('[data-f="sub"]', `${P}cover plate, ${P}short ladder`);
    await page.press('[data-f="sub"]', 'Enter');
    await page.click('.tk-sheet [data-list="next"]');
    await save();
    must((await find(FINISHED, 'refit the cover'))[0].for_next_visit, 'saved for the next visit');
    must(/Saved for next visit/.test(await page.innerText(list('next'))), 'its own line on the finished job');
    await openJob(NEXT);
    if (!(await has('refit the cover'))) await page.click('[data-all="onsite"]');
    must(/From last visit, J5013/.test(await text('refit the cover')), 'on On site there');
    if (!(await row('refit the cover').locator('.tk-item.sub').count())) await row('refit the cover').locator('[data-subs]').first().click();
    await tick('cover plate');
    await tick('short ladder');
    await tick('refit the cover');
    await wait(800);
    must((await find(FINISHED, 'refit the cover'))[0].completed && (await find(NEXT, 'refit the cover'))[0].completed, 'ticked there finishes it on both');
    await tidy();

    // 4. the Tasks page: the same Add task and the same panel
    await page.goto(`${base}/tasks.html`, { waitUntil: 'load' });
    await page.waitForSelector('.tk-group-head');
    await page.click('#add-task-btn');
    await page.waitForSelector('.tk-sheet [data-f="job"]');
    await wait(700);
    must(!(await pressed()), 'no job, no list to choose');
    await page.fill('[data-f="job"]', '5014');
    await page.click('.pjs-pick');
    must(await pressed() === 'onsite', 'a job: On site');
    await page.fill('[data-f="task"]', `${P}hang the sign`);
    await page.fill('[data-f="sub"]', `${P}sign`); // left in the box: it still goes in
    await save();
    const group = (k) => page.locator(`[data-group="${k}"] .tk-item`, { hasText: `${P}hang the sign` }).first();
    must(/J5014[\s\S]*1 subtask open/.test(await group('open').innerText()), 'one line, with its job and its open subtask');
    await group('open').locator('> .tk-row .tk-box').click();
    must(/1 open subtask/.test(await page.textContent('[data-group="open"] .tk-blocked')), 'the same rule');
    await group('open').locator('> .tk-row [data-pick]').click();
    await wait(1500);
    must(await group('mine').count(), 'Pick up puts it under Assigned to you');
    await shot('tasks-page');
    await page.click('#add-task-btn');
    await page.waitForSelector('.tk-sheet [data-f="task"]');
    await wait(500);
    await page.fill('[data-f="task"]', `${P}take the bins out`);
    await save();
    must(/Office \/ General/.test(await page.locator('[data-group="open"] .tk-item', { hasText: `${P}take the bins out` }).textContent()), 'an office task with no job');
  } finally { await tidy(); }
};
