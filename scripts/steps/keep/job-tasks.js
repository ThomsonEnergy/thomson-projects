// Done means for item 201 (two crew lists, one Add task screen, one panel, the Tasks page), as clicks.
// Runs as sales@staging.test (or staff) on J5014, and J5013 to J5009 (the same address) for the next
// visit. The two AI answers are made up here, since the test site has no key. Every task it makes
// starts with "Step check" and is deleted again. On a phone it opens the Tasks tile first.
const JOB = '5eed0000-0000-4000-c000-000000000023';
const FINISHED = '5eed0000-0000-4000-c000-000000000024', NEXT = '5eed0000-0000-4000-c000-000000000012';
const P = `Step check ${Math.random().toString(36).slice(2, 5)} `; // its own, so two can run at once
module.exports = async (page, { base, shot }) => {
  const must = (ok, why) => { if (!ok) throw new Error(why); };
  const wait = (ms) => page.waitForTimeout(ms);
  const list = (k) => `.tk-list[data-list="${k}"]`;
  const row = (words, k) => page.locator(`${k ? list(k) : ''} .tk-item:has(> .tk-row .tk-title:text-is("${P}${words}"))`).first();
  const has = (words, k) => row(words, k).count();
  const tick = async (words, k) => { await row(words, k).locator('> .tk-row .tk-box').click(); await wait(1200); };
  const isDone = (words, k) => row(words, k).locator('> .tk-row .tk-box').isChecked();
  const meta = (words, k) => row(words, k).locator('> .tk-row .tk-meta').textContent();
  const openRow = async (words, k) => { await row(words, k).locator('> .tk-row .tk-main').click(); await page.waitForSelector('.tk-name'); await wait(300); };
  const db = (fn, arg) => page.evaluate(fn, arg);
  const find = (project, words) => db(async ([id, d]) => (await supabaseClient.from('job_tasks').select('*').eq('project_id', id).ilike('description', `%${d}`)).data, [project, P + words]);
  const openJob = async (id) => { await page.goto(`${base}/project.html?id=${id}`, { waitUntil: 'load' }); await page.waitForSelector('.tk-list[data-list="other"]', { state: 'attached', timeout: 30000 }); await wait(800);
    if (await page.$('.te-tile[data-tile="tasks"]:not(.open)')) { await page.click('.te-tile[data-tile="tasks"] .ht-title'); await wait(500); } };
  const add = async (k) => { await page.click(`[data-add="${k}"]`); await page.waitForSelector('.tk-sheet [data-save]'); await wait(700); };
  const save = async () => { await page.click('[data-save]'); await page.waitForSelector('.tk-sheet', { state: 'detached', timeout: 15000 }); await wait(1500); };
  const shut = async () => { await page.click('.tk-sheet [data-close]'); await page.waitForSelector('.tk-sheet', { state: 'detached' }); await wait(700); };
  const tidy = () => db(async (d) => { await supabaseClient.from('job_tasks').delete().is('parent_task_id', null).ilike('description', `%${d}%`); }, P);
  const bringWords = /busbar/i;
  await page.route('**/.netlify/functions/sort-job-task', (r) => {
    const b = JSON.parse(r.request().postData());
    const said = { task: `${P}fix the gutter bracket`, subtasks: [{ text: `${P}long ladder`, list: 'leaving' }, { text: `${P}2 brackets`, list: 'leaving' }], bring: [] };
    r.fulfill({ json: b.action === 'gear' ? { ok: true, bring: bringWords.test(b.text) } : { ok: true, sorted: said } });
  });
  await page.addInitScript(() => { window.sayIt = (btn, { onText }) => btn.addEventListener('click', () => onText('Fix the gutter bracket, need the long ladder and 2 brackets')); });

  await openJob(JOB);
  await tidy();
  await openJob(JOB);
  try {
    // 1. two things to bring, no heading over them
    await add('leaving');
    await page.fill('[data-f="task"]', `${P}shed key, ${P}silicone`);
    await save();
    must(await has('shed key', 'leaving') && await has('silicone', 'leaving'), 'two lines on Before you leave');
    must(!(await page.locator(`${list('leaving')} .tk-for:has-text("${P}")`).count()), 'gear for no task has no heading');

    // 2. said: the task on On site, its gear in Before you leave under its name
    await add('onsite');
    await page.click('[data-mic="task"]');
    await page.waitForFunction(() => document.querySelectorAll('.tk-sub').length === 2);
    await shot('add-task');
    await save();
    must(await has('fix the gutter bracket', 'onsite') && !(await has('fix the gutter bracket', 'leaving')), 'the work is on On site only');
    must(await has('long ladder', 'leaving') && !(await has('long ladder', 'onsite')), 'its gear is on Before you leave only');
    must(await page.locator(`${list('leaving')} .tk-for`, { hasText: `${P}fix the gutter bracket` }).count(), 'under "For: the task"');
    must(/Gear: 0 of 2 packed/.test(await meta('fix the gutter bracket', 'onsite')), 'the task counts its gear');

    // 3. the task cannot be ticked before its gear; it says which, there to tick
    await tick('fix the gutter bracket', 'onsite');
    must(await page.locator(`${list('onsite')} .tk-blocked p`).textContent() === 'Tick off its 2 open subtasks first.', 'it says what is open');
    must(!(await isDone('fix the gutter bracket', 'onsite')), 'and is not ticked');
    await shot('subtasks-first');
    await tick('long ladder', 'leaving');
    await tick('2 brackets', 'leaving');
    must(await has('long ladder', 'leaving') && await isDone('long ladder', 'leaving'), 'ticked gear stays in its place');
    must(/Gear: packed/.test(await meta('fix the gutter bracket', 'onsite')) && !(await isDone('fix the gutter bracket', 'onsite')), 'the task has not moved and is still open');
    await tick('fix the gutter bracket', 'onsite');
    must((await find(JOB, 'fix the gutter bracket'))[0].completed, 'the task is done');
    must(!(await page.$('.tk-blocked')), 'nothing left to say');
    // the tick off a piece of gear takes it off the task too
    await tick('long ladder', 'leaving');
    must(!(await isDone('fix the gutter bracket', 'onsite')), 'opening a subtask opens its task');

    // 4. the same panel, the same boxes in the same order, for a ladder and for the work
    const labels = () => page.$$eval('.tk-sheet > label, .tk-sheet > .tk-two > div > label', (e) => e.map((x) => x.textContent).filter((x) => !/^Subtask/.test(x)));
    await openRow('long ladder', 'leaving');
    const one = await labels();
    must(await page.inputValue('.tk-sheet > select[data-f="parent"]') !== '', 'a ladder says what it is for');
    await shot('gear-open');
    await shut();
    await openRow('fix the gutter bracket', 'onsite');
    must((await labels()).join() === one.join(), `the same boxes in the same order: ${one}`);

    // 5. every box saves by itself
    await page.fill('[data-f="notes"]', 'The one on the blue van');
    await page.fill('[data-f="title"]', `${P}fix both gutter brackets`);
    await page.click('[data-star]');
    await wait(1200);
    const today = await db(() => sydneyDateKey(new Date()));
    await page.fill('[data-f="due"]', today);
    await wait(900);
    const someone = await page.$eval('.tk-sheet [data-f="for"]', (e) => [...e.options].find((o) => /Test Sparky/.test(o.textContent)).value);
    await page.selectOption('.tk-sheet [data-f="for"]', someone);
    await wait(900);
    await page.click('.tk-more summary');
    await page.selectOption('[data-f="recurrence"]', 'weekly');
    await wait(900);
    const mayUrge = await page.$('[data-f="urgent"]');
    if (mayUrge) { await mayUrge.check(); await wait(900); }
    await page.fill('[data-f="sub"]', `${P}take the old one off`);
    await page.press('[data-f="sub"]', 'Enter');
    await wait(1800);
    await page.locator('.tk-sheet .tk-item', { hasText: 'take the old one off' }).locator('[data-flip]').click(); // a step, not gear
    await wait(900);
    await shot('task-open');
    await shut();
    let [t] = await find(JOB, 'fix both gutter brackets');
    must(t && t.notes === 'The one on the blue van' && t.starred && t.due_date === today && t.assigned_to_user_id && t.recurrence === 'weekly' && (!mayUrge || t.urgent), `every box saved: ${JSON.stringify(t)}`);
    must(await has('take the old one off', 'onsite'), 'a step shows under its task');
    must(/Test Sparky.*Due.*Has notes|Has notes/.test(await meta('fix both gutter brackets', 'onsite')), 'and the row says so');

    // 6. another list from inside it: its step goes along, its gear stays
    await openRow('fix both gutter brackets', 'onsite');
    await page.click('.tk-sheet [data-list="other"]');
    await page.waitForSelector('.tk-sheet [data-kind="handover"]');
    await page.click('.tk-sheet [data-kind="handover"]');
    await wait(1500);
    must((await find(JOB, 'take the old one off'))[0].task_type === 'handover' && (await find(JOB, 'long ladder'))[0].task_type === 'leaving', 'the step follows and the gear stays gear');
    await page.click('.tk-sheet [data-list="onsite"]');
    await wait(1500);
    must((await find(JOB, 'take the old one off'))[0].task_type === 'onsite', 'and back again');
    await shut();

    // 7. moved out of its task, back under it, and deleted by holding
    await openRow('2 brackets', 'leaving');
    await page.selectOption('.tk-sheet > select[data-f="parent"]', '');
    await wait(1800);
    must((await find(JOB, '2 brackets'))[0].parent_task_id === null, 'its own task');
    await page.click('.tk-more summary');
    await page.selectOption('.tk-more [data-f="parent"]', t.id);
    await wait(1800);
    must((await find(JOB, '2 brackets'))[0].parent_task_id === t.id, 'and under it again');
    if (!(await page.$('.tk-more[open]'))) await page.click('.tk-more summary');
    await page.locator('[data-delete]').scrollIntoViewIfNeeded();
    const at = await (await page.$('[data-delete]')).boundingBox();
    await page.mouse.move(at.x + 40, at.y + 20);
    await page.mouse.down(); await wait(200); await page.mouse.up(); await wait(700);
    must((await find(JOB, '2 brackets')).length === 1, 'a tap does not delete');
    await page.mouse.down(); await wait(1000); await page.mouse.up(); await wait(1500);
    must((await find(JOB, '2 brackets')).length === 0, 'holding it does');
    if (await page.$('.tk-sheet')) await shut();

    // 8. "3 pole busbar" typed as work: asked, and Yes puts it with the gear
    await add('onsite');
    await page.fill('[data-f="task"]', `${P}3 pole busbar`);
    await save();
    await page.waitForSelector('.tk-ask');
    await shot('something-to-bring');
    await page.click('.tk-ask [data-yes]');
    await wait(1800);
    must(await has('3 pole busbar', 'leaving') && !(await has('3 pole busbar', 'onsite')), 'Yes puts it on Before you leave');

    // 9. twenty on a list: + Add still beside its heading, the first 8, then Show all
    await add('onsite');
    for (let i = 1; i <= 3; i += 1) { // Enter adds and stays for the next one
      await page.fill('[data-f="task"]', `${P}line ${i}`);
      await page.press('[data-f="task"]', 'Enter');
      await page.waitForFunction((d) => document.querySelector('.tk-msg').textContent.includes(d), `${P}line ${i}`, { timeout: 15000 });
    }
    await shut();
    await db(async ([id, d]) => {
      const { data: { user } } = await supabaseClient.auth.getUser();
      await supabaseClient.from('job_tasks').insert(Array.from({ length: 17 }, (_, i) => ({ project_id: id, description: `${d}line ${i + 4}`, task_type: 'onsite', created_by: user.id })));
      await loadJobTasks(id);
    }, [JOB, P]);
    const lines = () => page.locator(`${list('onsite')} .tk-item`).count();
    const few = await lines();
    must(few < 20, `the first 8 open ones: ${few}`);
    const head = await (await page.$(`${list('onsite')} .tk-head h2`)).boundingBox(), plus = await (await page.$(`${list('onsite')} [data-add]`)).boundingBox();
    must(Math.abs(head.y + head.height / 2 - plus.y - plus.height / 2) < 12, '+ Add is beside the heading');
    await shot('long-list');
    await page.click('[data-all="onsite"]');
    must(await lines() >= 20, 'Show all shows all');
    await tidy();

    // 10. for next visit on a finished job: on the next job there, the work on On site, gear on Before you leave
    await openJob(FINISHED);
    await add('onsite');
    await page.fill('[data-f="task"]', `${P}refit the cover`);
    await page.fill('[data-f="sub"]', `${P}cover plate, ${P}short ladder`);
    await page.press('[data-f="sub"]', 'Enter');
    await page.click('.tk-more summary');
    await page.check('[data-f="next"]');
    await save();
    must((await find(FINISHED, 'refit the cover'))[0].for_next_visit, 'saved for the next visit');
    await openJob(NEXT);
    must(/From last visit, J5013.*Gear: 0 of 2 packed/.test(await meta('refit the cover', 'onsite')), 'the work is on On site there');
    must(await has('cover plate', 'leaving') && await has('short ladder', 'leaving'), 'and its gear on Before you leave');
    await shot('next-visit');
    await tick('cover plate', 'leaving');
    await tick('short ladder', 'leaving');
    must(!(await find(FINISHED, 'cover plate'))[0].completed, 'gear ticked there changes nothing on the first job');
    await tick('refit the cover', 'onsite');
    await wait(500);
    must((await find(FINISHED, 'refit the cover'))[0].completed && (await find(NEXT, 'refit the cover'))[0].completed, 'the work ticked there finishes it on both');
    await tidy();

    // 11. the Tasks page: the same Add task and the same panel
    await page.goto(`${base}/tasks.html`, { waitUntil: 'load' });
    await page.waitForSelector('.tk-group-head');
    await page.click('#add-task-btn');
    await page.waitForSelector('.tk-sheet [data-f="job"]');
    await wait(700);
    must(await page.$eval('.tk-sheet [data-list="other"]', (e) => e.getAttribute('aria-pressed')) === 'true', 'no job: Other');
    await page.fill('[data-f="job"]', '5014');
    await page.click('.pjs-pick');
    must(await page.$eval('.tk-sheet [data-list="onsite"]', (e) => e.getAttribute('aria-pressed')) === 'true', 'a job: On site');
    await page.fill('[data-f="task"]', `${P}hang the sign`);
    await page.fill('[data-f="sub"]', `${P}sign`); // left in the box: it still goes in
    await shot('tasks-add');
    await save();
    const group = (k) => page.locator(`[data-group="${k}"] .tk-item`, { hasText: `${P}hang the sign` }).first();
    must(/J5014.*1 subtask open/.test(await group('open').locator('> .tk-row .tk-meta').textContent()), 'one line, with its job and its open subtask');
    await group('open').locator('> .tk-row .tk-box').click();
    must(/Tick off its 1 open subtask first/.test(await page.textContent('[data-group="open"] .tk-blocked')), 'the same rule');
    await group('open').locator('> .tk-row [data-pick]').click();
    await wait(1500);
    must(await group('mine').count(), 'Pick up puts it under Assigned to you');
    await shot('tasks-page');
    await group('mine').locator('> .tk-row .tk-main').click();
    await page.waitForSelector('.tk-name');
    must((await page.$$eval('.tk-sheet > label, .tk-sheet > .tk-two > div > label', (e) => e.map((x) => x.textContent).filter((x) => !/^Subtask/.test(x)))).join() === one.join(), 'the same panel as on the job');
    await page.click('.tk-sheet .tk-item .tk-box');
    await wait(1500);
    await shut();
    await group('mine').locator('> .tk-row .tk-box').click();
    await wait(2000);
    must(await group('mine').count() && await group('mine').locator('> .tk-row .tk-box').isChecked(), 'ticked, it stays in place, crossed out');
    must((await find(JOB, 'hang the sign'))[0].completed, 'and is saved');

    // 12. an office task with no job
    await page.click('#add-task-btn');
    await page.waitForSelector('.tk-sheet [data-f="task"]');
    await wait(500);
    await page.fill('[data-f="task"]', `${P}take the bins out`);
    await save();
    must(/Office \/ General/.test(await page.locator('[data-group="open"] .tk-item', { hasText: `${P}take the bins out` }).textContent()), 'Office / General');
  } finally { await tidy(); }
};
