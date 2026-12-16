// Scheduled every 15 minutes (netlify.toml): reads the money that has landed in the Airwallex account,
// matches each deposit to the invoices it pays and posts matched ones to Xero (backlog item 1,
// _shared/read-deposits.js). Reads from Airwallex only: nothing here can move money. Suggests only
// until api_keys airwallex_deposits = 'on' (a person presses OK in Payments to check on the Invoices
// page). Reports to the ops manager (_shared/agent-log.js) as the worker 'read-deposits'.

const { runAgent } = require('./_shared/agent-log');
const { getAdminClient } = require('./_shared/require-admin');
const { runReadDeposits } = require('./_shared/read-deposits');

exports.handler = () => runAgent('read-deposits', async () => {
  const r = await runReadDeposits(getAdminClient());
  if (!r.on) return { quiet: true, summary: 'Off (no Airwallex key in Settings > API Keys)', details: r };
  const parts = [];
  if (r.added) parts.push(`${r.added} new deposit${r.added === 1 ? '' : 's'}`);
  if (r.matched) parts.push(`${r.matched} matched to invoices`);
  if (r.xero?.posted) parts.push(`${r.xero.posted} posted to Xero`);
  const failed = [...r.errors, ...(r.xero?.errors || [])];
  if (failed.length) parts.push(`${failed.length} could not go: ${failed.slice(0, 3).join('; ')}`);
  return { quiet: !parts.length, summary: parts.length ? `${parts.join(', ')}${r.waiting ? `, ${r.waiting} waiting in Payments to check` : ''}` : 'Nothing new', details: r, needsMe: failed.length };
});
