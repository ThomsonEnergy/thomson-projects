const { getAdminClient } = require('./_shared/require-admin');

// GET /.netlify/functions/get-review-request?t=<token>   an emailed "Ask for a review" link
// GET /.netlify/functions/get-review-request?s=<token>   a staff member's own review link (Home > My link)
//
// Public (no login): what review.html calls. The unguessable token is the only key. Returns just
// enough to show the page: the client's first name (emailed links only), the company name and the
// Google review link. The review itself is written on Google, never here (item 74b point 7).
// Writes review_link_taps: one row per open of a staff link (a repeat open within 30 minutes is the same row), with the job that person is clocked in
// to right now, so a Google review can be matched to a person later. The row's id goes back to the
// page as `tap`, and submit-review.js stamps it when the customer presses the Google button.

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;
const notValid = () => json(404, { ok: false, error: 'This link is not valid.' });

exports.handler = async (event) => {
  if (event.httpMethod !== 'GET') return { statusCode: 405, body: 'Method not allowed' };
  const q = event.queryStringParameters || {};
  const staffToken = String(q.s || '');
  const token = String(q.t || '');
  if (!TOKEN.test(staffToken || token)) return notValid();
  try {
    const admin = getAdminClient();
    let firstName = '', tap = null;
    if (staffToken) {
      const { data: link, error } = await admin.from('staff_referral_links').select('profile_id').eq('token', staffToken).maybeSingle();
      if (error) throw error;
      if (!link) return notValid();
      // a refresh, or the same customer opening it again, is the same open: an open in the last
      // 30 minutes that has not gone to Google yet is used again instead of adding a row
      const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
      const { data: recent, error: recentError } = await admin.from('review_link_taps').select('id').eq('profile_id', link.profile_id)
        .is('google_clicked_at', null).gte('opened_at', since).order('opened_at', { ascending: false }).limit(1).maybeSingle();
      if (recentError) throw recentError;
      if (recent) tap = recent.id;
      else {
        const { data: onJob, error: jobError } = await admin.from('time_entries').select('project_id').eq('staff_id', link.profile_id)
          .is('clock_out', null).not('project_id', 'is', null).order('clock_in', { ascending: false }).limit(1).maybeSingle();
        if (jobError) throw jobError;
        const { data: row, error: tapError } = await admin.from('review_link_taps')
          .insert({ profile_id: link.profile_id, project_id: onJob ? onJob.project_id : null }).select('id').single();
        if (tapError) throw tapError;
        tap = row.id;
      }
    } else {
      const { data: row, error } = await admin.from('review_requests').select('client_name').eq('token', token).maybeSingle();
      if (error) throw error;
      if (!row) return notValid();
      firstName = String(row.client_name || '').trim().split(/\s+/)[0] || '';
    }
    const { data: company } = await admin.from('company_settings').select('company_name, google_review_url').eq('id', 1).maybeSingle();
    return json(200, {
      ok: true, first_name: firstName, tap,
      company_name: (company && company.company_name) || 'Thomson Energy',
      google_url: (company && /^https?:\/\//i.test(company.google_review_url || '')) ? company.google_review_url : null,
    });
  } catch (err) {
    console.error('get-review-request failed:', err.message);
    return json(500, { ok: false, error: 'Something went wrong. Please try again in a moment.' });
  }
};
