// Item 160: remembers that this person has looked at this job, so the new activity dot on the
// Pipeline board and the Jobs and Quotes lists (js/job-activity.js) clears for them and nobody else.
// Loaded by project.html right after supabase-client.js. No UI: when the page has ?id=, it writes
// one job_views row (profile_id, project_id, seen_at) for the logged-in person, fire and forget.
// Writes job_views (RLS: own rows only).
(async () => {
  const id = new URLSearchParams(location.search).get('id');
  if (!id) return;
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (!session) return;
    const { error } = await supabaseClient.from('job_views').upsert(
      { profile_id: session.user.id, project_id: id, seen_at: new Date().toISOString() },
      { onConflict: 'profile_id,project_id' },
    );
    if (error) console.warn('job-seen: could not record the view:', error.message);
  } catch (err) {
    console.warn('job-seen: could not record the view:', err && err.message);
  }
})();
