// What the steps files for a job's tasks share (scripts/steps/keep/job-lists.js and job-tasks.js): finding a line,
// ticking it, putting lines on a job, and taking them off again. Every line starts with P, so runs side by side
// leave each other's alone. STEP_JOB=<id> runs one on another job of the test site.
module.exports = (page, base, JOB) => {
  const P = `Step check ${Math.random().toString(36).slice(2, 5)} `;
  const must = (ok, why) => { if (!ok) throw new Error(why); };
  const wait = (ms) => page.waitForTimeout(ms);
  const list = (k) => `.tk-list[data-list="${k}"]`;
  const row = (words, k = 'onsite') => page.locator(`${list(k)} .tk-item:has(> .tk-row .tk-title:text-is("${P}${words}"))`).first();
  const has = (words, k) => row(words, k).count();
  const tick = async (words, k) => { await row(words, k).locator('> .tk-row .tk-box').click(); await wait(900); };
  const isDone = (words, k) => row(words, k).locator('> .tk-row .tk-box').isChecked();
  const text = (words, k) => row(words, k).innerText();
  const openRow = async (words, k) => { await row(words, k).locator('> .tk-row .tk-title').click(); await page.waitForSelector('.tk-name'); await wait(300); };
  const db = (fn, arg) => page.evaluate(fn, arg);
  const find = (project, words) => db(async ([id, d]) => (await supabaseClient.from('job_tasks').select('*').eq('project_id', id).ilike('description', `%${d}`)).data, [project, P + words]);
  // [words, { more columns }, [subtasks]], on the job, in this order, after what is there
  const put = async (lines) => {
    await db(async ([id, d, all]) => {
      const { data: { user } } = await supabaseClient.auth.getUser();
      const plain = { project_id: id, task_type: 'onsite', created_by: user.id, notes: null, assigned_to_user_id: null, assigned_to_role: null, for_next_visit: false }, rows = [];
      let n = Date.now();
      all.forEach(([words, more, kids]) => {
        const top = { ...plain, id: crypto.randomUUID(), parent_task_id: null, description: d + words, sort_order: -500 + rows.length, ...more, created_at: new Date(n++).toISOString() };
        rows.push(top, ...(kids || []).map((k, i) => ({ ...plain, task_type: top.task_type, id: crypto.randomUUID(), parent_task_id: top.id, description: d + k, sort_order: i + 1, created_at: new Date(n++).toISOString() })));
      });
      const { error } = await supabaseClient.from('job_tasks').insert(rows);
      if (error) throw new Error(error.message);
    }, [JOB, P, lines]);
    await openJob(JOB);
  };
  const openJob = async (id, more = '') => {
    await page.goto(`${base}/project.html?id=${id}${more}`, { waitUntil: 'load' });
    await page.waitForSelector(`${list('pack')}`, { state: 'attached', timeout: 30000 });
    await wait(1500);
    if (await page.$('.te-tile[data-tile="tasks"]:not(.open)')) { await page.click('.te-tile[data-tile="tasks"] .ht-title'); await wait(500); }
  };
  const add = async (k) => { await page.click(`[data-add="${k}"]`); await page.waitForSelector('.tk-sheet [data-save]'); await wait(600); };
  const save = async () => { await page.click('[data-save]'); await page.waitForSelector('.tk-sheet', { state: 'detached', timeout: 15000 }); await wait(1500); };
  const shut = async () => { await page.click('.tk-sheet [data-close]'); await page.waitForSelector('.tk-sheet', { state: 'detached' }); await wait(600); };
  const tidy = () => db(async (d) => { await supabaseClient.from('job_tasks').delete().is('parent_task_id', null).ilike('description', `%${d}%`); }, P);
  const pressed = () => page.$eval('.tk-sheet [data-list][aria-pressed="true"]', (e) => e.dataset.list).catch(() => null);
  const lines = (k = 'onsite') => page.locator(`${list(k)} .tk-item:not(.sub)`).count();

  return { P, must, wait, list, row, has, tick, isDone, text, openRow, db, find, put, openJob, add, save, shut, tidy, pressed, lines };
};
