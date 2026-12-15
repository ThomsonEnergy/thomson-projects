// Booking notes on the job Summary (bug fix 15 Dec 2026, Bugs & Updates "make booking notes obvious"):
// a note typed when someone is booked to a job used to sit on the Schedule tab only and got missed.
// Today's and later bookings with a note show as one bold banner at the top of the Summary, every
// note under it, the same note on several days or people as one line. No notes, no banner.
// Loaded by project.html when a job's Summary is drawn: initBookingNotesBanner(project).
// Needs supabase-client.js: supabaseClient, escapeHtml.

async function initBookingNotesBanner(project) {
  const el = document.getElementById('booking-notes-banner');
  if (!el || !project || !project.id) return;
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
  const [{ data: rows, error }, { data: { user } }] = await Promise.all([
    supabaseClient.from('schedule_assignments')
      .select('staff_id, assignment_date, note, profiles(full_name)')
      .eq('project_id', project.id).gte('assignment_date', today).not('note', 'is', null)
      .order('assignment_date'),
    supabaseClient.auth.getUser(),
  ]);
  if (error) return; // the Schedule tab still shows the notes
  const fmtDay = (d) => new Date(d + 'T00:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
  const groups = [];
  (rows || []).filter(r => String(r.note || '').trim()).forEach((r) => {
    const note = String(r.note).trim();
    let g = groups.find(x => x.note === note);
    if (!g) { g = { note, days: [], people: [] }; groups.push(g); }
    if (!g.days.includes(r.assignment_date)) g.days.push(r.assignment_date);
    const name = ((r.profiles && r.profiles.full_name) || 'Someone') + (user && r.staff_id === user.id ? ' (you)' : '');
    if (!g.people.includes(name)) g.people.push(name);
  });
  if (!groups.length) { el.innerHTML = ''; return; }
  const daysText = (ds) => ds.length === 1 ? fmtDay(ds[0]) : `${fmtDay(ds[0])} to ${fmtDay(ds[ds.length - 1])}${ds.length > 2 ? ` (${ds.length} days)` : ''}`;
  el.innerHTML = `
    <div style="border:2px solid var(--amber); background:rgba(245,158,11,0.14); border-radius:10px; padding:10px 14px;">
      <strong style="font-size:15px;">Booking notes: read before starting</strong>
      ${groups.map(g => `
        <div style="margin-top:6px; font-size:14px;">
          <span class="subtitle" style="font-size:12px;">${escapeHtml(daysText(g.days))}, ${escapeHtml(g.people.join(', '))}</span><br>
          <span style="white-space:pre-wrap;">${escapeHtml(g.note)}</span>
        </div>`).join('')}
    </div>`;
}
