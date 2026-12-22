// Settings > Email Agent > Follow up on clients (item 161): how many working days a client can be quiet
// before their row in Inbox > Mine turns orange (js/inbox-mine.js). Saves by itself when it changes.
// Loaded by settings.html with loadJsOnce for pricing roles; needs supabase-client.js.
// Reads and writes company_settings.email_follow_up_days.

async function loadInboxSettingsCard() {
  const box = document.getElementById('email-follow-up-days');
  const msg = document.getElementById('email-follow-up-msg');
  if (!box) return;
  const { data, error } = await supabaseClient.from('company_settings').select('email_follow_up_days').eq('id', 1).maybeSingle();
  if (error) { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(error))}</div>`; return; }
  let saved = (data && data.email_follow_up_days) || 3;
  box.value = saved;
  box.disabled = false;
  box.addEventListener('change', async () => {
    const days = Math.round(Number(box.value));
    if (!(days >= 1 && days <= 30)) { box.value = saved; msg.textContent = 'Between 1 and 30 days.'; return; }
    box.disabled = true;
    const { data: rows, error: err } = await supabaseClient.from('company_settings').update({ email_follow_up_days: days }).eq('id', 1).select('id');
    box.disabled = false;
    if (err || !rows.length) { box.value = saved; msg.innerHTML = `<div class="error-box">${escapeHtml(err ? friendlyError(err) : 'Only the office can change this.')}</div>`; return; }
    saved = days;
    box.value = days;
    msg.textContent = 'Saved.';
  });
}
