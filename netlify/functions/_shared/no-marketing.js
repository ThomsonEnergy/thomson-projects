// Has this email address asked for no offers (backlog item 157, Spam Act 2003)?
// The mark lives on a client (clients.no_marketing_at), but one person can sit on two client
// records, so every marketing send asks by address as well as by client.
//
//   saidNoMarketing(admin, email) -> true when any client with that email (any case) is marked
// Reads clients; writes nothing.

const likeSafe = (s) => String(s).replace(/[\\%_]/g, '\\$&');

async function saidNoMarketing(admin, email) {
  const address = String(email || '').trim();
  if (!address) return false;
  const { count, error } = await admin.from('clients').select('id', { count: 'exact', head: true })
    .ilike('email', likeSafe(address)).not('no_marketing_at', 'is', null);
  if (error) throw error;
  return !!count;
}

module.exports = { saidNoMarketing, likeSafe };
