// POST /.netlify/functions/variation-sign
// Body: { entryId, mode: 'on_site' | 'email' }
// Item 147: puts a variation up for the client to sign.
//   on_site  any active staff member, on the job: the variation moves to Sent with this person as
//            on_site_by, and the reply carries its token so their phone or tablet opens the client's
//            own variation page (quote.html?variation=...&onsite=1) for the client to sign there.
//   email    pricing roles, before the Email to client composer: a schedule of rates (do and charge)
//            one that has never been put up for signing becomes a Draft, so its page and PDF exist
//            (get_variation_by_token serves it from Draft on). The composer marks it Sent.
// A fixed-price one needs its priced lines (the office prices it); a schedule of rates one is signed
// with or without an estimate. Never once approved or declined, never once billed.

const { requireActiveUser } = require('./_shared/require-active-user');

const bad = (msg, code = 400) => ({ statusCode: code, body: JSON.stringify({ ok: false, error: msg }) });

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed' };
  const auth = await requireActiveUser(event);
  if (!auth) return bad('Not authorized', 403);
  const { supabaseAdmin, user, role } = auth;

  try {
    const { entryId, mode } = JSON.parse(event.body || '{}');
    if (!entryId || !['on_site', 'email'].includes(mode)) return bad('entryId and mode are required');
    const isPricing = ['admin', 'finance', 'sales'].includes(role);
    if (mode === 'email' && !isPricing) return bad('Only admin, finance and sales email a variation.', 403);

    const { data: entry } = await supabaseAdmin.from('job_variation_entries')
      .select('id, project_id, variation_type, variation_number, description, reason, approval_status, status, fixed_lines, variation_token')
      .eq('id', entryId).maybeSingle();
    if (!entry) return bad('Variation not found', 404);
    const fixed = entry.variation_type === 'fixed';
    if (['approved', 'declined'].includes(entry.approval_status)) return bad('This variation is already signed or declined.');
    if (fixed && !(entry.fixed_lines || []).length) return bad('This variation has no price yet. The office prices it first.');
    // a draft saves as it is typed (item 192), so one with no reason or a $0 total is not finished yet
    const fixedTotal = Math.round((entry.fixed_lines || []).reduce((s, l) => s + (Number(l.amount) || 0), 0) * 100) / 100;
    if (fixed && (!String(entry.reason || '').trim() || fixedTotal === 0)) return bad('This variation is not finished yet. The office adds the reason and the price first.');
    if (!fixed && entry.status !== 'to_bill') return bad('This variation has been billed or marked no charge, so there is nothing to sign.');

    const label = `Variation ${entry.variation_number || ''}`.trim();
    if (mode === 'email') {
      if (!fixed && !entry.approval_status) {
        await supabaseAdmin.from('job_variation_entries').update({ approval_status: 'draft' }).eq('id', entry.id).is('approval_status', null);
      }
      return { statusCode: 200, body: JSON.stringify({ ok: true, token: entry.variation_token }) };
    }

    const { error } = await supabaseAdmin.from('job_variation_entries')
      .update({ approval_status: 'sent', sent_at: new Date().toISOString(), on_site_by: user.id })
      .eq('id', entry.id).or('approval_status.is.null,approval_status.in.(draft,sent)');
    if (error) throw error;
    await supabaseAdmin.from('activity_log').insert({
      entity_type: 'project', entity_id: entry.project_id, action: 'variation_sent',
      description: `${label} opened for the client to sign on site: ${entry.description}`, changed_by: user.id,
    });
    return { statusCode: 200, body: JSON.stringify({ ok: true, token: entry.variation_token }) };
  } catch (err) {
    console.error('variation-sign error:', err.message);
    return bad(err.message, 500);
  }
};
