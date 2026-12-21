// Item 160: remembers that this person has looked at this job, so the new activity dot on the
// Pipeline board and the Jobs and Quotes lists (js/job-activity.js) clears for them and nobody else.
// Loaded by project.html right after supabase-client.js. No UI: when the page has ?id=, it writes
// one job_views row (profile_id defaults to the person logged in, project_id, seen_at), fire and forget.
// Writes job_views (RLS: own rows only).
(async () => {
  const id = new URLSearchParams(location.search).get('id');
  if (!id) return;
  try {
    const { error } = await supabaseClient.from('job_views')
      .upsert({ project_id: id, seen_at: new Date().toISOString() }, { onConflict: 'profile_id,project_id' });
    if (error) throw error;
  } catch (err) {
    console.warn('job-seen: could not record the view:', err.message);
  }
})();
