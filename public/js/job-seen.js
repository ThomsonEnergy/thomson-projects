// Item 160: remembers that this person has looked at this job, so the new activity dot on the
// Pipeline board and the Jobs and Quotes lists (js/job-activity.js) clears for them and nobody else.
// Loaded by project.html right after supabase-client.js. No UI: when the page has ?id=, it calls
// job_seen, which stamps this person's job_views row with the server's time. Fire and forget.
(async () => {
  const id = new URLSearchParams(location.search).get('id');
  if (!id) return;
  try {
    const { error } = await supabaseClient.rpc('job_seen', { p_project_id: id });
    if (error) throw error;
  } catch (err) {
    console.warn('job-seen: could not record the view:', err.message);
  }
})();
