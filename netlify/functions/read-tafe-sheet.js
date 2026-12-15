// POST /.netlify/functions/read-tafe-sheet   (backlog item 122, TAFE days from TAFE's own sheet)
// Admin, Finance and Sales only. Body: { file: the .xlsx or .xls as base64 }.
// Reads the yearly timetable TAFE sends for one apprentice and hands back the days to check:
//   { ok, student, days: [{ date, start, end, unit }], left: [{ date, text }], unread: [{ date, text }] }
// It saves nothing: the team member's page (js/tafe-days.js) shows the list, and Save there calls the
// database's tafe_days_save. The reading is _shared/tafe-sheet.js.

const { requirePricingRole } = require('./_shared/require-pricing-role');
const { readTafeSheet } = require('./_shared/tafe-sheet');

const json = (statusCode, body) => ({ statusCode, body: JSON.stringify(body) });
const MAX_BASE64 = 4 * 1024 * 1024; // a timetable is tens of kilobytes

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requirePricingRole(event);
  if (!auth) return json(403, { ok: false, error: 'Not authorized' });
  let file;
  try { file = String(JSON.parse(event.body || '{}').file || ''); } catch (e) { return json(400, { ok: false, error: 'Bad request' }); }
  if (!file) return json(400, { ok: false, error: 'Choose the spreadsheet TAFE sent.' });
  if (file.length > MAX_BASE64) return json(400, { ok: false, error: 'That file is too big to be a TAFE timetable.' });
  try {
    return json(200, { ok: true, ...readTafeSheet(Buffer.from(file, 'base64')) });
  } catch (err) {
    // the reader's own messages are written for the person uploading
    return json(400, { ok: false, error: err.message });
  }
};
