// Done means for item 217 on Home and My Day (the Before you leave tile), as clicks. Runs as any test login. The
// bookings (J5007, J5011 and J5012 today, J5007 tomorrow), their tasks and the AI answers are made up in the
// browser, so it writes nothing to the test site.
const fakePack = require('../job-pack-fake'), kit = require('../job-tasks-kit');
const id = (n) => `5eed0000-0000-4000-c000-0000000000${n}`;
const JOBS = [[id(13), 5007, 2, '07:00:00'], [id(15), 5011, 4, '10:00:00'], [id(11), 5012, 1, '13:00:00']];
const THINGS = ['silicone', 'fix wall, bring 2 powerpoints', 'long ladder', 'shed key'];

module.exports = async (page, { base, shot }) => {
  const { must, wait, db } = kit(page, base, JOBS[0][0]);
  const pack = await fakePack(page);
  const task = (project_id, description, i) => ({
    id: `${project_id.slice(0, 24)}${project_id.slice(-2)}${String(i).padStart(10, '0')}`, project_id, description, task_type: 'onsite', sort_order: i, completed: false,
    parent_task_id: null, for_next_visit: false, source_task_id: null, notes: null, created_at: '2026-12-01T00:00:00Z',
  });
  const tasks = JOBS.flatMap(([project_id, , n]) => THINGS.slice(0, n).map((t, i) => task(project_id, t, i)));
  await page.route('**/rest/v1/job_tasks*', (r) => {
    const url = decodeURIComponent(r.request().url()), of = url.match(/[?&]project_id=(?:eq\.|in\.\()([^)&]*)/);
    if (r.request().method() !== 'GET' || !of) { r.continue(); return; }
    r.fulfill({ json: tasks.filter((t) => of[1].includes(t.project_id)) });
  });
  await page.route('**/rest/v1/schedule_assignments*', (r) => {
    const url = decodeURIComponent(r.request().url()), days = url.match(/assignment_date=in\.\(([^)]*)\)/);
    if (r.request().method() !== 'GET' || !days) { r.continue(); return; }
    const [today, next] = days[1].replace(/"/g, '').split(',');
    const book = ([project_id, job_number, , start_time], assignment_date) => ({ project_id, assignment_date, start_time, note: job_number === 5011 ? 'Gate code is on the key tag, park round the back' : null, projects: { name: `Test job ${job_number}`, job_number } });
    r.fulfill({ json: [...JOBS.map((j) => book(j, today)), ...(next ? [book(JOBS[0], next)] : [])] });
  });
  await page.route('**/rest/v1/time_entries?select=clock_in%2Cclock_out&*', (r) => r.fulfill({ json: [] }));
  // the hour the tile thinks it is, and nothing else
  await page.addInitScript(() => {
    const real = Date.prototype.toLocaleTimeString;
    Date.prototype.toLocaleTimeString = function (l, o) { return o && o.hour === '2-digit' && !o.minute ? sessionStorage.getItem('step-hour') || '06' : real.call(this, l, o); };
  });
  const at = (hour) => db((h) => sessionStorage.setItem('step-hour', h), hour);
  const tile = '#job-today';
  const open = async (path) => {
    await page.goto(`${base}/${path}`, { waitUntil: 'load' });
    await page.waitForFunction(() => { const e = document.getElementById('job-today'); return e && !e.hidden && e.querySelector('.tk-list'); }, null, { timeout: 25000 });
    await wait(700);
  };
  const words = () => page.innerText(tile);
  const job = (no) => page.locator(`${tile} .jt-job`, { hasText: no });

  // 1. small, ringed, and everything is in it
  await open('home.html');
  must(/Before you leave[\s\S]*AI suggestion[\s\S]*3 jobs today[\s\S]*7 to pack/.test(await words()) && !(await page.$(`${tile} .jt-job`)), `one small tile: ${await words()}`);
  must((await page.$$('.ring')).length === 1, 'the only ring');
  if (page.viewportSize().width < 900) must(await db(() => document.getElementById('job-today').nextElementSibling.id === 'home-tags'), 'over the tags to answer');
  await shot('home-closed');
  await page.click(`${tile} [data-fold="today"]`);
  await wait(400);
  must((await page.$$eval(`${tile} .jt-head .tk-pill`, (e) => e.map((x) => x.textContent).join())) === '2,4,1', 'each job with its own count, in booked order');
  must(/Note: Gate code/.test(await words()), 'its booking note');
  await shot('home-open');

  // 2. a quick tap says to hold, holding opens the exact line, Back finds the tile open
  const thing = job('J5007').locator('[data-hold]', { hasText: '2 powerpoints' });
  await thing.click();
  await wait(500);
  must(/home\.html/.test(page.url()) && /Hold to see it on the job/.test(await page.innerText('body')), 'a quick tap opens nothing');
  const b = await thing.boundingBox();
  await page.mouse.move(b.x + 30, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForURL(/project\.html\?id=.*&task=/, { timeout: 5000 });
  await page.mouse.up();
  await page.waitForSelector('#job-tasks-list .tk-item', { state: 'attached', timeout: 30000 });
  await wait(2500);
  const line = page.locator('#job-tasks-list .tk-item[data-id]', { hasText: 'fix wall, bring 2 powerpoints' });
  must(await line.isVisible() && await line.evaluate((e) => { const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }), 'holding lands on the line it came from');
  await shot('landed');
  await page.goBack();
  await page.waitForSelector(`${tile} .jt-job`, { timeout: 25000 }); // still open
  await wait(800);

  // 3. a job's name opens it at its On site checklist
  await page.locator(`${tile} .jt-head a`).nth(1).click();
  await page.waitForSelector('#job-tasks-list [data-list="onsite"] .tk-scroll', { timeout: 30000 });
  must(page.url().includes(JOBS[1][0]), 'the job, its list opened out');
  await page.goBack();
  await page.waitForSelector(`${tile} .jt-job`, { timeout: 25000 });
  await wait(800);

  // 4. a tick that fails goes back, a packed job folds, all packed is one green line
  pack.fail = true;
  await job('J5012').locator('.tk-box').click();
  await wait(700);
  must(!(await job('J5012').locator('.tk-box').isChecked()), 'not saved: not ticked');
  pack.fail = false;
  await wait(1800);
  for (let i = 0; i < 2; i += 1) { await job('J5007').locator('.tk-box').nth(i).click(); await wait(300); }
  await wait(2300);
  must(await job('J5007').evaluate((e) => e.classList.contains('packed')) && /5 to pack/.test(await words()), `it folds to a green line: ${await words()}`);
  await shot('one-packed');
  for (let i = 0; i < 4; i += 1) { await job('J5011').locator('.tk-box').nth(i).click(); await wait(250); }
  await job('J5012').locator('.tk-box').click();
  await wait(2400);
  must(/All 3 jobs packed/.test(await words()) && !(await page.$('.ring')), `one green line, no ring: ${await words()}`);

  // 5. from noon tomorrow's is under it; an unread list is never called packed
  await at('13');
  pack.forget();
  await open('home.html');
  must(/7 to pack[\s\S]*Tomorrow[\s\S]*2 to pack/.test(await words()), `tomorrow, with today still to pack: ${await words()}`);
  await shot('tomorrow');
  pack.forget(); pack.unread = true;
  await open('home.html');
  must(/could not check the lists for gear/.test(await words()) && !/packed/.test(await words()), 'unread says so');
  pack.unread = false;

  // 6. seventeen things scroll inside the tile; the same tile on My Day, and from the reminder it is open
  await at('06');
  for (let i = 0; i < 10; i += 1) tasks.push(task(JOBS[2][0], `thing ${i + 1}`, 10 + i));
  await open('my-day.html?pack=1');
  must(/17 to pack/.test(await words()) && await page.$(`${tile} .jt-job`), 'My Day has it, opened from the reminder');
  must(await page.locator(`${tile} .tk-scroll`).evaluate((e) => e.scrollHeight > e.clientHeight + 100) && /Scroll for \d+ more/.test(await words()), 'and it scrolls inside');
  await shot('my-day-17');
};
