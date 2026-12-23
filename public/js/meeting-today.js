// Today's meetings from the Schedule, ready at the top of the Meetings page (backlog item 205): the name,
// time, place and people are already there, so notes or a recording start with one tap. Loaded by
// meetings.html.
//   showMeetingsToday(el, { me, open(meetingId) })  draws them into el; nothing when there are none
// Reads schedule_assignments and schedule_meetings; the first tap makes the day's meetings row, and
// anyone after that opens the same one. Writes meetings.
// Needs from supabase-client.js: supabaseClient, escapeHtml, friendlyError, showToast, sydneyDateKey,
// loadJsOnce; js/time-list.js.

async function showMeetingsToday(el, { me, open }) {
  const today = sydneyDateKey(new Date());
  const words = loadJsOnce('/js/time-list.js?v=2', () => typeof timeSpan === 'function');
  const { data } = await supabaseClient.from('schedule_assignments').select('staff_id, start_time, end_time, schedule_meetings(id, title, place, start_time, end_time)')
    .eq('assignment_date', today).eq('block_type', 'meeting').not('meeting_id', 'is', null).order('start_time');
  const byId = new Map();
  (data || []).forEach((a) => {
    const m = a.schedule_meetings;
    if (!byId.has(m.id)) byId.set(m.id, { ...m, start: a.start_time, end: a.end_time, people: [] });
    byId.get(m.id).people.push(a.staff_id);
  });
  if (!byId.size) { el.innerHTML = ''; return; }
  await words;
  el.innerHTML = [...byId.values()].map((m) => `<div class="card" style="display:flex; align-items:center; gap:6px 14px; flex-wrap:wrap; padding:10px 14px; margin-bottom:10px;">
      <div style="flex:1; min-width:180px;"><strong>${escapeHtml(m.title)}</strong> <span class="subtitle">today, ${escapeHtml(timeSpan(m.start, m.end))}${m.place ? `, ${escapeHtml(m.place)}` : ''}, ${m.people.length} ${m.people.length === 1 ? 'person' : 'people'}</span></div>
      <button type="button" data-meeting="${escapeHtml(m.id)}">Open</button></div>`).join('');
  el.querySelectorAll('[data-meeting]').forEach((btn) => btn.addEventListener('click', async () => {
    const m = byId.get(btn.dataset.meeting);
    btn.disabled = true;
    try {
      const find = async () => {
        const { data: there, error } = await supabaseClient.from('meetings').select('id').eq('schedule_meeting_id', m.id).eq('meeting_date', today).maybeSingle();
        if (error) throw error;
        return there && there.id;
      };
      let id = await find();
      if (!id) {
        const { data: made, error } = await supabaseClient.from('meetings')
          .insert({ title: m.title, meeting_date: today, meeting_time: m.start, location: m.place, attendee_ids: m.people, created_by: me, schedule_meeting_id: m.id }).select('id').single();
        if (error && error.code !== '23505') throw error; // somebody else just opened it: theirs
        id = made ? made.id : await find();
      }
      await open(id);
    } catch (err) { showToast(friendlyError(err), { error: true }); }
    btn.disabled = false;
  }));
}
