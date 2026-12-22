// A website lead read the same way everywhere: its labels, the text it puts in Notes, and the client it
// already belongs to. Used by leads.html (Create job), new-project.html (a quote made from a lead picks
// its client by itself, item 170) and js/job-type.js (has anyone changed a job since the lead made it).
// Reads clients. Needs supabaseClient.

function sourceLabel(source) {
  return { package: 'Package click', brand: 'Brand click', calculator: 'Solar calculator', enquiry_modal: 'Enquiry form', portal_referral: 'Referral link', staff_link: 'Staff link' }[source] || source;
}

// Pretty labels for the flexible `details` JSON each source sends
// (see WEBSITE_LEAD_CAPTURE.md) - falls back to the raw key for
// anything not explicitly named here, rather than hiding it.
const DETAIL_FIELD_LABELS = {
  enquiry_type: "What they're after", message: 'Message', preferred_contact_time: 'Preferred contact time',
  roof_type: 'Roof type', system_size_kw: 'System size (kW)', estimated_annual_bill: 'Estimated annual bill',
  estimated_savings_yearly: 'Estimated yearly savings', battery_interest: 'Interested in a battery',
  package_name: 'Package', package_price: 'Price', brand_name: 'Brand', product_type: 'Product type',
  // the referral link (item 74b)
  referred_by: 'Referred by', job_type: 'Job type', what_they_need: 'What they need', with_battery: 'Battery as well', phases: 'Supply',
  existing_pv: 'Solar there now', backup_needs: 'Keep on in a blackout', board_age: 'Switchboard age', board_reason: 'Why now', fault: 'Fault', urgency: 'Urgency', reno_scope: 'Renovation', reno_when: 'When',
};

// Plain-text rendering of a lead's summary + full Q&A, for the
// persistent Notes field on whatever gets created from it (job or
// quote) - the AI summary alone is a paraphrase, this is the actual
// record of what was submitted.
function leadContextText(lead) {
  const rows = Object.entries(lead.details || {}).filter(([k]) => k !== 'attachments');
  const qanda = rows.length
    ? rows.map(([k, v]) => `${DETAIL_FIELD_LABELS[k] || k}: ${typeof v === 'boolean' ? (v ? 'Yes' : 'No') : v}`).join('\n')
    : '(no further details captured)';
  return `Website enquiry (${sourceLabel(lead.source)}), ${new Date(lead.created_at).toLocaleDateString('en-AU')}.\n\n${lead.ai_summary ? lead.ai_summary + '\n\n' : ''}${qanda}`;
}

// Text from the website lead form, kept plain before it names a job or quote (S11).
const plainText = (s) => String(s || '').replace(/[<>]/g, '').trim();
const leadWorkName = (lead) => `${plainText(lead.name) || 'New enquiry'} - ${plainText(lead.ai_title) || sourceLabel(lead.source)}`;

// What Create job copies from the lead onto the job, and what js/job-type.js checks is still as it was.
function leadJobFields(lead) {
  return {
    sow_text: lead.ai_summary || '', notes: leadContextText(lead),
    client_name: lead.name, client_email: lead.email, client_phone: lead.phone,
    client_address: lead.address_formatted || lead.address_line,
  };
}

// The client with the lead's email, or failing that its phone (a shared landline must not beat the
// right email). The oldest wins when two share it; null when there is none. Throws when the lookup
// itself fails: a failed lookup must not make a duplicate client. The client found is checked against
// the lead again: the API reads a * as "anything", and anyone can type one on the website form.
async function findClientForLead(lead) {
  const plain = (v) => String(v || '').trim().toLowerCase();
  const exactly = (v) => String(v).trim().replace(/[\\%_]/g, (m) => '\\' + m);   // ilike without wildcards: Jane@x.com is jane@x.com
  for (const col of ['email', 'phone']) {
    if (!lead[col]) continue;
    const { data, error } = await supabaseClient.from('clients').select('*').ilike(col, exactly(lead[col])).order('created_at').limit(1).maybeSingle();
    if (error) throw error;
    if (data && plain(data[col]) === plain(lead[col])) return data;
  }
  return null;
}
