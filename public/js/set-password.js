// Settings, Users & Roles: Set password (item 17). Opens a line under the person in the list with the new
// password in a box and Save; once saved it shows the password with a Copy button, to be given to them.
// Nothing pops up. The password is only ever on this screen: it is not emailed and not kept anywhere.
//   openSetPassword(btn, authedFetch)   btn is the person's Set password button in the users list
// Who calls it: loadUsers in settings.html, which loads this file on the first tap. Calls: set-user-password (Admin only, checked there).

function newPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  return [...crypto.getRandomValues(new Uint32Array(12))].map((n) => chars[n % chars.length]).join('');
}

function openSetPassword(btn, authedFetch) {
  const person = btn.closest('tr');
  const open = person.nextElementSibling;
  if (open && open.classList.contains('set-password-row')) { if (!open.dataset.saving) open.remove(); return; } // a second tap closes it
  const row = document.createElement('tr');
  row.className = 'set-password-row';
  row.innerHTML = `
    <td colspan="${person.children.length}">
      <form style="display:flex; flex-wrap:wrap; align-items:center; gap:8px;">
        <strong>New password for ${escapeHtml(btn.dataset.name)}</strong>
        <input class="sp-box" autocomplete="off" autocapitalize="off" spellcheck="false" minlength="8" required style="width:200px; margin:0; font-family:monospace;" />
        <button type="submit">Save</button>
        <button type="button" class="secondary sp-close">Cancel</button>
        <span class="sp-msg subtitle" style="margin:0;">At least 8 characters. It is not emailed, so give it to them yourself.</span>
      </form>
    </td>`;
  person.after(row);
  const box = row.querySelector('.sp-box'), save = row.querySelector('[type=submit]'), close = row.querySelector('.sp-close'), msg = row.querySelector('.sp-msg');
  box.value = newPassword();
  box.focus();
  box.select();
  close.addEventListener('click', () => row.remove());
  row.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (save.disabled) return;
    const password = box.value;
    save.disabled = close.disabled = box.readOnly = true;
    row.dataset.saving = '1'; // it stays until the answer is in: closed early, nobody would know the password changed
    save.textContent = 'Saving...';
    try {
      const res = await authedFetch('/.netlify/functions/set-user-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: btn.dataset.id, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
    } catch (err) {
      save.disabled = close.disabled = box.readOnly = false;
      delete row.dataset.saving;
      save.textContent = 'Save';
      msg.innerHTML = `<span style="color:var(--red);">Not saved: ${escapeHtml(err.message)}</span>`;
      return;
    }
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copy';
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(password); } catch (err) { box.select(); document.execCommand('copy'); }
      copy.textContent = 'Copied';
    });
    save.replaceWith(copy);
    delete row.dataset.saving;
    close.disabled = false;
    close.textContent = 'Done';
    msg.innerHTML = '<span style="color:var(--green);">Saved. Give it to them now, it is not shown again.</span>';
  });
}
