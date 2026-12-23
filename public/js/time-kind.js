// The kind of time picked before anyone has chosen (backlog item 205; Cooper, 24 Dec 2026: "I don't want
// the apprentices getting clocked to admin"). An apprentice or trade assistant starts on Maintenance,
// everyone else on Admin; it can be changed as before. Loaded when needed (loadJsOnce) by my-day.html,
// timesheets.html and schedule.html. Who is an apprentice is decided in the database (staff_group, from the
// job title), the same as the Schedule's group buttons.
//   startingTimeKind(staffId)           'maintenance' or 'admin'; 'admin' when it cannot be read
//   clockedTimeKind(blockType, start)   what a booking with no job is clocked as: a meeting and anything
//                                       with no kind of its own is the person's starting kind
// Needs from supabase-client.js: supabaseClient, NONJOB_TIME_CATEGORIES.

let staffGroupsRead = null;
async function startingTimeKind(staffId) {
  staffGroupsRead ||= supabaseClient.rpc('staff_groups').then(({ data, error }) => { if (error) throw error; return data; });
  try {
    const mine = (await staffGroupsRead).find((g) => g.staff_id === staffId);
    return mine && mine.staff_group === 'apprentices' ? 'maintenance' : 'admin';
  } catch (err) { staffGroupsRead = null; return 'admin'; }
}

function clockedTimeKind(blockType, start) {
  if (blockType === 'office') return 'admin';
  return NONJOB_TIME_CATEGORIES.some((c) => c.value === blockType) ? blockType : start;
}
