// Scheduled function (see netlify.toml): just after midnight Sydney time.
// A weekly repeat on the Schedule (TAFE every Tuesday, the Monday meeting, an admin day: backlog item
// 125, migration 20261228000000) is one row; this keeps each one booked for the next 8 weeks so
// nobody re-books it. The database does the work (schedule_repeat_fill): a public holiday or a full
// day of approved leave is left out, and a booking made earlier comes off if one has since landed on it.

const { getAdminClient } = require('./_shared/require-admin');
const { runAgent } = require('./_shared/agent-log');

// Reports to the ops manager (_shared/agent-log.js).
exports.handler = () => runAgent('sweep-schedule-repeats', async () => {
  const supabaseAdmin = getAdminClient();
  const { data, error } = await supabaseAdmin.rpc('schedule_repeat_fill', { p_repeat_id: null, p_weeks: 8 });
  if (error) throw error;
  const added = Number(data) || 0;
  console.log(`sweep-schedule-repeats: ${added} booking(s) added`);
  return {
    quiet: !added,
    summary: `${added} repeating booking${added === 1 ? '' : 's'} added to the Schedule`,
    response: { statusCode: 200, body: JSON.stringify({ ok: true, added }) },
  };
});
