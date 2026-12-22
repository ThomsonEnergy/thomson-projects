// "Reset two-step login" button on Settings > Users & Roles (backlog item 15, part 3). Shown on a
// person's row only when they have a two-step login code set up, for when they lose or change
// their phone. Loaded by settings.html, which draws the button in each row of loadUsers() and
// wires the buttons once the rows are on the page.
//   twoStepResetButtonHtml(u)                         the button, or '' when u.two_step is false
//   wireTwoStepResetButtons(listEl, fetcher, reload)  fetcher is settings' authedFetch
// Calls: reset-two-factor (Admin only on the server; signs them out everywhere and removes the code).

function twoStepResetButtonHtml(u) {
  if (!u.two_step) return '';
  return `<button class="secondary reset-two-step-btn" data-id="${escapeHtml(u.id)}" data-name="${escapeHtml(u.full_name || u.email || '')}" style="margin-top:4px;">Reset two-step login</button>`;
}

function wireTwoStepResetButtons(listEl, fetcher, reload) {
  listEl.querySelectorAll('.reset-two-step-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const name = btn.dataset.name;
      if (!confirm(`Reset two-step login for ${name}? They are signed out everywhere, and set up a new code on their phone the next time they log in. Use this when they have lost or changed their phone.`)) return;
      btn.disabled = true;
      let data = {};
      try {
        const res = await fetcher('/.netlify/functions/reset-two-factor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: btn.dataset.id }),
        });
        data = await res.json();
      } catch (_) { /* network or not JSON: the plain message below */ }
      if (data.ok) {
        showToast(`Two-step login reset for ${name}`);
        reload();
        return;
      }
      alert(data.error || 'Could not reset two-step login.');
      btn.disabled = false;
    });
  });
}
