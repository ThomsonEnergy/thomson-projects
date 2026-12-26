// Settings > Quoting Defaults > Bookings (item 225): who books jobs, and who covers when they are on leave.
// A job that reaches Ready to Book or Not Complete goes to the first; the second sees that list while the
// first is on approved leave. Each saves by itself when it is changed, and the two are never the same person.
// Who calls it: settings.html, for pricing roles, as loadBookingsCard(). Reads profiles; reads and writes
// company_settings.bookings_owner_id and bookings_cover_id. Needs supabase-client.js.

async function loadBookingsCard() {
  const card = document.getElementById('bookings-card');
  if (!card) return;
  card.innerHTML = '<h2>Bookings</h2><p class="subtitle">Loading...</p>';
  const [{ data: saved, error }, { data: staff, error: staffError }] = await Promise.all([
    supabaseClient.from('company_settings').select('bookings_owner_id, bookings_cover_id').eq('id', 1).single(),
    supabaseClient.from('profiles').select('id, full_name, role, active').order('full_name'),
  ]);
  if (error || staffError) { card.innerHTML = `<h2>Bookings</h2><div class="error-box">${escapeHtml(friendlyError(error || staffError))}</div>`; return; }

  const PICKS = [
    { col: 'bookings_owner_id', other: 'bookings_cover_id', id: 'bk-owner', label: 'Who books jobs', none: 'Pick someone', taken: 'covers', says: 'Every job that is ready to book, or was not finished, goes on this person\'s list by itself.' },
    { col: 'bookings_cover_id', other: 'bookings_owner_id', id: 'bk-cover', label: 'Who covers when they are on leave', none: 'Nobody', taken: 'books jobs', says: 'While the first person is on approved leave, that list goes to this person, and comes back after.' },
  ];
  const optionsFor = ({ col, other, none, taken }) => {
    // someone who has left stays in the list only while they are the one saved
    const people = staff.filter((p) => (p.active && isPricingRole(p.role)) || p.id === saved[col]);
    // who books jobs can be changed but not emptied: a job always has someone
    return `<option value=""${col === 'bookings_owner_id' ? ' disabled' : ''}${saved[col] ? '' : ' selected'}>${none}</option>${people.map((p) => {
      const clash = p.id === saved[other];
      return `<option value="${escapeHtml(p.id)}"${p.id === saved[col] ? ' selected' : ''}${clash ? ' disabled' : ''}>${escapeHtml(p.full_name || 'Unnamed')}${clash ? ` (${taken})` : p.active ? '' : ' (left)'}</option>`;
    }).join('')}`;
  };
  card.innerHTML = `
    <h2>Bookings</h2>
    <div class="grid cols-2">${PICKS.map((p) => `
      <div><label for="${p.id}">${p.label}</label><select id="${p.id}"></select>
        <p class="subtitle" style="margin:4px 0 0; font-size:12px;">${p.says}</p></div>`).join('')}
    </div>
    <div id="bk-msg"></div>`;
  const msg = card.querySelector('#bk-msg');
  const draw = () => PICKS.forEach((p) => { const s = card.querySelector(`#${p.id}`); s.innerHTML = optionsFor(p); s.disabled = false; });
  draw();
  PICKS.forEach((p) => card.querySelector(`#${p.id}`).addEventListener('change', async (e) => {
    const value = e.target.value || null;
    msg.innerHTML = '';
    card.querySelectorAll('select').forEach((s) => { s.disabled = true; }); // one save at a time
    const { data: rows, error: err } = await supabaseClient.from('company_settings').update({ [p.col]: value }).eq('id', 1).select('id');
    if (err || !rows.length) msg.innerHTML = `<div class="error-box">Not saved. ${escapeHtml(err ? friendlyError(err) : 'Only the office can change this.')}</div>`;
    else { saved[p.col] = value; showToast('Saved'); }
    draw();
  }));
}
