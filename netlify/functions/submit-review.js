const { getAdminClient } = require('./_shared/require-admin');

// POST /.netlify/functions/submit-review   { t: token }            an emailed "Ask for a review" link
//                                      or  { s: token, tap: id }   a staff member's own review link
//
// Public (no login): review.html calls it when the customer presses "Write a Google review". The
// review is written on Google, so all this records is that they went there, and only the first
// time: review_requests.google_clicked_at for an emailed link (and a bell for whoever sent it),
// review_link_taps.google_clicked_at for a staff link (the tap must belong to that link).

const json = (statusCode, body) => ({ statusCode, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, body: JSON.stringify(body) });
const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const notValid = () => json(404, { ok: false, error: 'This link is not valid.' });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  try {
    const body = JSON.parse(event.body || '{}');
    const staffToken = String(body.s || '');
    const token = String(body.t || '');
    if (!TOKEN.test(staffToken || token)) return notValid();
    const admin = getAdminClient();
    const now = new Date().toISOString();

    if (staffToken) {
      const tap = String(body.tap || '');
      if (!UUID.test(tap)) return notValid();
      const { data: link, error: linkError } = await admin.from('staff_referral_links').select('profile_id').eq('token', staffToken).maybeSingle();
      if (linkError) throw linkError;
      if (!link) return notValid();
      const { error } = await admin.from('review_link_taps').update({ google_clicked_at: now })
        .eq('id', tap).eq('profile_id', link.profile_id).is('google_clicked_at', null);
      if (error) throw error;
      return json(200, { ok: true });
    }

    const { data: rows, error } = await admin.from('review_requests').update({ google_clicked_at: now })
      .eq('token', token).is('google_clicked_at', null).select('id, project_id, client_name, created_by');
    if (error) throw error;
    const row = rows && rows[0];
    if (row && row.created_by) {
      await admin.rpc('create_notification', {
        p_user: row.created_by, p_kind: 'review',
        p_title: `${row.client_name || 'A client'} went to our Google review page`, p_body: 'From the Ask for a review link you sent.',
        p_link: row.project_id ? `/project.html?id=${row.project_id}&tab=emails` : '/reviews.html', p_actor: null,
        p_dedupe: `review:${row.id}:google`,
      });
    }
    return json(200, { ok: true });
  } catch (err) {
    console.error('submit-review failed:', err.message);
    return json(500, { ok: false, error: 'Something went wrong. Please try again in a moment.' });
  }
};
