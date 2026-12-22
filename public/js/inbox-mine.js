// Inbox > Mine (items 161 and 177): which conversations are the signed-in person's, and how many of
// their clients have replied. The list itself is js/inbox-mine-list.js; this half is small because
// Home loads it too.
//   countMyClientReplies(myId) how many clients have replied: the side list, and Home > Waiting on us
// Loaded by inbox.html and home.html after supabase-client.js. Reads email_threads (RLS decides which)
// and email_job_links. Writes nothing.

const myEmailsQuery = (myId, select) => supabaseClient.from('email_threads').select(select)
  .eq('assigned_to', myId).eq('is_done', false).eq('is_supplier_bill', false).order('last_message_at', { nullsFirst: false }).limit(1000);
const withClient = (t) => !t.email_job_links.length || t.email_job_links.some((l) => !['supplier', 'materials_quote'].includes(l.kind));

// The same rule as Priority: they wrote last, and nobody has emailed them another way (item 80).
async function countMyClientReplies(myId) {
  const { data, error } = await myEmailsQuery(myId, 'id, email_job_links(kind)').eq('last_direction', 'inbound').is('answered_at', null);
  if (error) throw error;
  return data.filter(withClient).length;
}
