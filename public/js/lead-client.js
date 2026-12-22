// The client a website lead already belongs to: the one with the lead's email or phone. Used by
// leads.html (Create job, and its own lookups through pgQuote) and new-project.html (a quote made from
// a lead picks its client by itself, item 170), so neither makes a second client for the same person.
// Reads clients. Needs supabaseClient.

// A value inside a PostgREST filter (.or('email.eq.…')): quoted, so a comma, bracket or
// dot in a website-typed email or phone cannot add a clause or break the lookup (F21).
function pgQuote(value) {
  return '"' + String(value).replace(/[\\"]/g, (m) => '\\' + m) + '"';
}

// The client row, or null when there is none. Throws when the lookup itself fails: a failed lookup
// must not make a duplicate client. The oldest wins when two clients share the email or phone.
async function findClientForLead(lead) {
  const clauses = [lead.email ? `email.eq.${pgQuote(lead.email)}` : null, lead.phone ? `phone.eq.${pgQuote(lead.phone)}` : null].filter(Boolean);
  if (!clauses.length) return null;
  const { data, error } = await supabaseClient.from('clients').select('*').or(clauses.join(',')).order('created_at').limit(1).maybeSingle();
  if (error) throw error;
  return data;
}
