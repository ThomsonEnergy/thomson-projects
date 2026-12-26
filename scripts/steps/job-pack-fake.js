// Before you leave in a steps file: the test site has no AI key, so what the AI would answer is made up here
// (a line that names a thing and is not work), and what it found is kept here instead of in job_pack_reads.
//   const pack = await require('../job-pack-fake')(page)   pack.fail: ticks are refused, pack.unread: no answer,
//                                                          pack.forget(): nothing read yet
const GEAR = /ladder|brackets$|busbar|silicone|\bkey\b|plate|conduit|breaker|thing \d/i;
const WORK = /^(step check \w+ )?(fix|replace|hang|refit|label|connect|line)/i;
const answer = (line) => {
  const bring = line.match(/\bbring (.+)$/i);
  if (bring) return { things: [bring[1]], whole: false };
  return GEAR.test(line) && !WORK.test(line) ? { things: [line], whole: true } : { things: [], whole: false };
};
module.exports = async (page) => {
  const rows = new Map(), me = { fail: false, unread: false, asked: 0, forget: () => rows.clear() };
  const of = (ids) => [...rows.values()].filter((r) => ids.includes(r.project_id)).map((r) => ({ ...r, profiles: r.packed_at ? { full_name: 'Test Sparky' } : null }));
  await page.route('**/rest/v1/job_pack_reads*', (r) => r.fulfill({ json: of(decodeURIComponent(r.request().url()).match(/project_id=in\.\(([^)]*)\)/)[1].replace(/"/g, '').split(',')) }));
  await page.route('**/rest/v1/rpc/job_pack_tick', (r) => {
    if (me.fail) { r.fulfill({ status: 500, json: { message: 'made up' } }); return; }
    const { p_task: id, p_packed: on } = r.request().postDataJSON();
    rows.get(id).packed_at = on ? new Date().toISOString() : null;
    r.fulfill({ status: 204, body: '' });
  });
  await page.route('**/.netlify/functions/job-pack', async (r) => {
    const { projectIds } = r.request().postDataJSON();
    me.asked += 1;
    if (!me.unread) {
      const lines = await page.evaluate(async (ids) => {
        const { data } = await supabaseClient.from('job_tasks').select('*').in('project_id', ids).eq('completed', false);
        return teTasks.gearLines(data).map((t) => [t.id, t.project_id, t.description]);
      }, projectIds);
      lines.forEach(([task_id, project_id, words]) => { if (!rows.has(task_id) || rows.get(task_id).words !== words) rows.set(task_id, { task_id, project_id, words, ...answer(words), packed_at: null }); });
    }
    await r.fulfill({ json: { ok: true, rows: of(projectIds), unread: me.unread ? 1 : 0 } });
  });
  return me;
};
