// The kind of time picked before anyone has chosen (backlog item 205; Cooper, 24 Dec 2026: "I don't want
// the apprentices getting clocked to admin"). An apprentice or trade assistant starts on Maintenance,
// everyone else on Admin; it can be changed as before. Loaded when needed (loadJsOnce) by timesheets.html
// and schedule.html. My Day's clock-in box is item 197's. Who is an apprentice is decided in the database (staff_group, from the
// job title), the same as the Schedule's group buttons.
//   startingTimeKind(staffId)           'maintenance' or 'admin'; 'admin' when it cannot be read
// Needs from supabase-client.js: supabaseClient.

let staffGroupsRead = null;
async function startingTimeKind(staffId) {
  staffGroupsRead ||= supabaseClient.rpc('staff_groups').then(({ data, error }) => { if (error) throw error; return data; });
  try {
    const mine = (await staffGroupsRead).find((g) => g.staff_id === staffId);
    return mine && mine.staff_group === 'apprentices' ? 'maintenance' : 'admin';
  } catch (err) { staffGroupsRead = null; return 'admin'; }
}
