// Done means for item 217 on the job page (Before you leave, the lists, subtasks, dragging), as clicks. Runs as
// sales@staging.test (or staff) on J5006, which has no tasks of its own. The AI answers are made up here, since the
// test site has no key. Every task it makes is deleted again. On a phone it opens the Tasks tile first.
const fakePack = require('../job-pack-fake'), kit = require('../job-tasks-kit');
const JOB = process.env.STEP_JOB || '5eed0000-0000-4000-c000-000000000014';
module.exports = async (page, { base, shot }) => {
  const { P, must, wait, list, row, has, tick, isDone, text, db, find, put, openJob, add, save, shut, tidy, lines } = kit(page, base, JOB);
  const pack = await fakePack(page);
  await openJob(JOB);
  try {
    // 1. Before you leave: what the lists name, nobody can edit it, and a tick there is not a tick on the line
    await put([['silicone', {}], ['fix wall, bring 2 powerpoints', {}], ['connect aircon', {}], ['fix the gutter', {}, ['shed key']]]);
    const card = await page.locator(list('pack')).innerText();
    must(/silicone/i.test(card) && /2 powerpoints/.test(card) && !/aircon/.test(card), `only what is named: ${card}`);
    must(/AI suggestion/.test(card) && /It can miss some/.test(card) && /3 to pack/.test(card), `it says it is an AI suggestion: ${card}`);
    must(card.includes(`From: ${P}fix wall, bring 2 powerpoints`) && card.includes(`From: ${P}fix the gutter`) && !card.includes(`From: ${P}silicone`), 'and where each came from');
    must(!(await page.$(`${list('pack')} [data-add], ${list('pack')} .drag-grip, ${list('pack')} [data-id]`)), 'no adding, dragging or opening');
    await page.locator(`${list('pack')} .tk-item`, { hasText: /silicone/i }).locator('.tk-box').click();
    await wait(600);
    must(/Packed by Test S\w+, \d+:\d\d [ap]m/.test(await text('silicone')) && !(await isDone('silicone')), 'the line says packed, by whom and when, and stays open');
    await shot('before-you-leave');
    pack.fail = true;
    await page.locator(`${list('pack')} .tk-item`, { hasText: '2 powerpoints' }).locator('.tk-box').click();
    await wait(800);
    must(!(await page.locator(`${list('pack')} .tk-item`, { hasText: '2 powerpoints' }).locator('.tk-box').isChecked()), 'a tick that did not save goes back');
    pack.fail = false;
    for (const t of ['2 powerpoints', 'shed key']) { await page.locator(`${list('pack')} .tk-item`, { hasText: new RegExp(t, 'i') }).locator('.tk-box').first().click(); await wait(500); }
    must(/Before you leave: packed/.test(await page.innerText(`${list('pack')}.packed`)), 'all packed is one green line');
    await page.click('[data-card="pack"]');
    must(await page.locator(`${list('pack')} .tk-item`).count() === 3, 'a tap shows them again');
    pack.forget(); pack.unread = true;
    await openJob(JOB);
    must(/Could not check the lists for gear/.test(await page.innerText(list('pack'))), 'a list that was not read is never called empty');
    pack.unread = false;
    await tidy();

    // 2. seven tasks: three show, then "more to do", and the bubble counts all of them
    await put(Array.from({ length: 7 }, (_, i) => [`line ${i + 1}`, {}]));
    must(await lines() - (await page.locator(`${list('onsite')} > .tk-item.done`).count()) === 3, 'three open ones');
    const count = Number((await page.innerText(`${list('onsite')} .tk-pill`)).match(/(\d+) to do/)[1]);
    must((await page.innerText('[data-all="onsite"]')).startsWith(`${count - 3} more to do`), `the button says the rest of ${count}`);
    must(!(await page.$('.tk-list.amber, .tk-list.ring, #job-tasks-list [data-star]')), 'no ring, no star');

    // 3. done ones drop to the bottom and fold from three; one unticked goes back
    const doneBefore = await page.locator(`${list('onsite')} .tk-item.done:not(.sub)`).count();
    await tick('line 1');
    await wait(1600);
    must(/Done by .+ \d+ \w+, \d+:\d\d [ap]m/.test(await text('line 1')), 'who and when');
    must(await page.evaluate((s) => { const all = [...document.querySelectorAll(`${s} .tk-item:not(.sub)`)]; return all[0].textContent.includes('line 2') && all.slice(3).some((x) => x.textContent.includes('line 1')); }, list('onsite')), 'it went to the bottom');
    await tick('line 2');
    await tick('line 3');
    await wait(1800);
    must((await page.innerText('[data-done="onsite"]')).includes(`Completed (${doneBefore + 3})`), 'three fold together');
    await shot('completed');
    await page.click('[data-done="onsite"]');
    await tick('line 1');
    must(await page.evaluate((s) => document.querySelector(`${s} .tk-item`).textContent.includes('line 1'), list('onsite')), 'and it is back in its place');
    await tidy();

    // 4. twenty-four: it scrolls in its own area with + Add in sight; the last one dragged up scrolls the list
    await put(Array.from({ length: 24 }, (_, i) => [`line ${i + 1}`, {}]));
    await page.click('[data-all="onsite"]');
    await wait(400);
    const box = page.locator(`${list('onsite')} .tk-scroll`);
    must(await box.evaluate((e) => e.scrollHeight > e.clientHeight + 200), 'it scrolls inside');
    must(/Scroll for \d+ more/.test(await page.innerText(`${list('onsite')} .tk-down`)), 'and says how many are under');
    await shot('long-list');
    await box.evaluate((e) => { e.scrollTop = e.scrollHeight; });
    await page.locator(list('onsite')).evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await page.mouse.wheel(0, 0);
    await row('line 24').scrollIntoViewIfNeeded();
    const from = await row('line 24').locator('.drag-grip').first().boundingBox(), area = await box.boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + from.width / 2, area.y + 60, { steps: 8 });
    await page.mouse.move(from.x + from.width / 2, area.y + 6, { steps: 4 });
    await page.waitForFunction((s) => document.querySelector(`${s} .tk-scroll`).scrollTop < 2, list('onsite'), { timeout: 9000 });
    await wait(300);
    await page.mouse.up();
    await wait(1800);
    const [last, first] = [(await find(JOB, 'line 24'))[0], (await find(JOB, 'line 1'))[0]];
    must(last.sort_order < first.sort_order, `dropped first and saved: ${last.sort_order}, ${first.sort_order}`);
    await openJob(JOB);
    must(await page.evaluate((s) => document.querySelector(`${s} .tk-item`).textContent.includes('line 24'), list('onsite')), 'the same order after a reload');
    await tidy();

    // 5. subtasks and a long description
    const long = 'The old one is on the wall behind the meter box. '.repeat(8);
    await put([['fix the board', { notes: long }, Array.from({ length: 15 }, (_, i) => `step ${i + 1}`)], ['fix the shed', {}, ['shed 1', 'shed 2']]]);
    must(await row('fix the board').locator('.tk-item.sub').count() === 3, 'three subtasks show on the first task');
    must(/0 of 15 subtasks done/.test(await text('fix the board')) && /12 more subtasks/.test(await text('fix the board')), 'and how many there are');
    must(!(await row('fix the shed').locator('.tk-item.sub').count()) && /2 to do/.test(await text('fix the shed')), 'the next task starts as its count line');
    const tall = () => row('fix the board').locator('.tk-notes p').evaluate((e) => e.clientHeight);
    const short = await tall();
    await shot('subtasks');
    await row('fix the board').locator('[data-more]').click();
    must(await tall() > short, '"more" opens the description there');
    await row('fix the board').locator('[data-subs][data-to="all"]').click();
    await wait(400);
    must(await row('fix the board').locator('.tk-scroll.subs').evaluate((e) => e.scrollHeight > e.clientHeight + 100), 'fifteen scroll in their own area');
    await shot('subtasks-open');
    await tick('step 1');
    must(/1 of 15 subtasks done/.test(await text('fix the board')), 'a tick moves the count');
    await tick('fix the board');
    must(/14 open subtasks/.test(await text('fix the board')) && !(await isDone('fix the board')), 'a task waits for its subtasks');
    await row('fix the board').locator('[data-subs][data-to="shut"]').click();
    must(/14 to do/.test(await text('fix the board')) && !(await row('fix the board').locator('.tk-item.sub').count()), 'a tap folds them to one line');
    await tidy();

    // 6. whose it is
    const who = await db(async () => { const { data: { user } } = await supabaseClient.auth.getUser(); const { data } = await supabaseClient.from('profiles').select('id, full_name').neq('id', user.id).eq('active', true).limit(1); return [user.id, data[0]]; });
    await put([['fix a', { assigned_to_user_id: who[0] }], ['fix b', { assigned_to_user_id: who[1].id }], ['fix c', { assigned_to_role: 'sales' }], ['photo of the label', { task_type: 'handover' }]]);
    must(await row('fix a').locator('.tk-who.me').innerText().then((t) => /You/.test(t)), 'a blue You');
    must((await row('fix b').locator('.tk-who:not(.me)').innerText()).includes(who[1].full_name), 'their name');
    must(/Anyone in Sales/.test(await row('fix c').locator('.tk-who').innerText()), 'a role');
    must(await has('photo of the label', 'handover'), 'handover is its own open card');
    await shot('who');
    await tidy();

    // 7. a link to one task, and to the list
    await put([...Array.from({ length: 12 }, (_, i) => [`line ${i + 1}`, {}]), ['fix it', {}, ['bit 1', 'bit 2', 'bit 3', 'bit 4', 'bit 5']]]);
    const [bit] = await find(JOB, 'bit 5');
    await openJob(JOB, `&task=${bit.id}`);
    await wait(1200);
    must(await row('bit 5').isVisible() && await row('bit 5').evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'it lands on the exact line');
    await openJob(JOB, '&list=onsite');
    must(await page.$(`${list('onsite')} .tk-scroll`), 'the list is opened out');
    await tidy();
  } finally { await tidy(); }
};
