// Settings, My Profile on a phone as slim tiles (item 193): what each closed tile says, read off the
// cards once settings.html has filled them. A licence that is missing, expired or asked for again is a red
// count and named on the line. Links to a licence (the red "Add now" bar, "update your licence"
// notifications, the staff profile) open that tile first; the page then goes to the row itself.
// loadMyProfile in js/my-details.js marks what it could not read in data-unread on #my-licence-rows.
// Who calls it: settings.html. Needs js/page-tiles.js, and escapeHtml (js/supabase-client.js) by the
// time a card has loaded. Fetches and writes nothing.
(function () {
  const byId = (id) => document.getElementById(id);
  const all = (sel) => [...document.querySelectorAll(sel)];
  const textOf = (el) => (el ? el.textContent.trim().replace(/\s+/g, ' ') : '');
  const day = (ymd) => new Date(`${ymd}T12:00:00`).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' });
  const ORDER = [
    ['profile', 'My profile'],
    ['contact', 'My address and emergency contact'],
    ['signature', 'My email signature'],
    ['rates', 'My pay rates'],
    ['leave', 'Your leave'],
    ['licences', 'My licences'],
    ['consent', 'AI and location'],
    ['documents', "Documents I've signed"],
    ['letters', 'Letters from management'],
  ];
  // Waits for the page's own read of `what`, and says so when it failed
  const read = (what, line) => () => {
    const unread = byId('my-licence-rows').dataset.unread;
    if (unread === undefined) return undefined;
    return unread.split(' ').includes(what) ? READ_FAILED : line();
  };

  function licences() {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' });
    const saved = (row, sel) => row.querySelector(sel).getAttribute('value') || ''; // not what is half typed
    const rows = all('.my-licence-row').map((row) => ({
      name: saved(row, '.my-licence-name').replace(/\s*\(.*\)$/, ''),
      expiry: saved(row, '.my-licence-expiry'),
      missing: !!row.dataset.required,
      asked: !!row.querySelector(':scope > .error-box'),
      id: row.dataset.id,
    }));
    const wrong = rows.map((r) => (r.missing ? `${r.name} missing`
      : r.expiry && r.expiry < today ? `${r.name} expired ${day(r.expiry)}`
      : r.asked ? `${r.name}: please update it` : '')).filter(Boolean);
    if (wrong.length) return { count: wrong.length, late: true, line: escapeHtml(wrong.join(', ')) };
    const held = rows.filter((r) => r.id);
    if (!held.length) return { line: 'No licences added yet' };
    const next = held.map((r) => r.expiry).filter(Boolean).sort()[0];
    return { line: `${held.length} ${held.length === 1 ? 'licence' : 'licences'}${next ? `, next one expires ${day(next)}` : ''}` };
  }

  const LINES = {
    profile: read('profile', () => {
      const said = [byId('my-profile-mobile').value.trim() || 'No mobile number yet', byId('my-profile-signature').value.trim()];
      return { line: escapeHtml(said.filter(Boolean).join(', ')) };
    }),
    contact: read('contact', () => {
      const who = byId('my-em-name').value.trim();
      const where = [byId('my-address').value.trim(), byId('my-suburb').value.trim()].filter(Boolean).join(', ');
      return { line: `${who ? `Emergency contact ${escapeHtml(who)}` : '<span style="color:var(--red)">No emergency contact yet</span>'}${where ? `, ${escapeHtml(where)}` : ''}` };
    }),
    signature() {
      const preview = byId('my-signature-preview').getAttribute('srcdoc');
      if (!preview) return undefined;
      return { line: preview.includes("Couldn't load the preview") ? 'The preview could not load' : 'On every email you send from the shared Inbox' };
    },
    rates: read('rates', () => {
      const rate = textOf(byId('my-rate-ordinary'));
      return { line: rate === 'Not set' ? 'Not set yet' : `${escapeHtml(rate)} an hour, ordinary hours` };
    }),
    leave: read('leave', () => {
      const said = all('#my-leave-block .stat').map((s) => `${textOf(s.children[0]).replace(' leave', '')} ${textOf(s.children[1])}`);
      return { line: escapeHtml(said.join(', ')) || 'Not synced from Xero yet' };
    }),
    licences: read('licences', licences),
    consent: () => ({ line: all('#my-consent-list .project-list-item').map((c) => `${textOf(c.querySelector('.name')).split(' ')[0]} ${/^On/.test(textOf(c.querySelector('.meta'))) ? 'on' : 'off'}`).join(', ') }),
    documents() {
      const list = byId('my-signed-docs-list');
      if (list.querySelector('.error-box')) return READ_FAILED;
      const names = [...list.querySelectorAll('.name')].map(textOf);
      if (names.length) return { count: names.length, line: escapeHtml(names.join(', ')) };
      return /^Loading/.test(textOf(list)) ? undefined : { line: 'Nothing signed yet' };
    },
    letters() {
      const letters = all('#my-letters-list .project-list-item');
      const toSign = letters.filter((l) => l.querySelector('.meta strong')).length;
      return { count: toSign, late: true, line: `${toSign ? 'Needs your signature: ' : ''}${escapeHtml(letters.map((l) => textOf(l.querySelector('.name'))).join(', '))}` };
    },
  };

  const tiles = pageTiles({ name: 'my-profile', order: ORDER, lines: LINES, started: (back) => { if (!back) goToLicence(); } });

  // ---------- links to a licence ----------
  function goToLicence() {
    const asked = new URLSearchParams(location.search).get('licence');
    if (!asked && location.hash !== '#my-licences') return;
    const card = byId('my-licences');
    tiles.reveal(card);
    const row = asked ? card.querySelector(`.my-licence-row[data-id="${CSS.escape(asked)}"]`) : card.querySelector('[data-required]');
    if (row) row.scrollIntoView({ block: 'center' }); // not loaded yet: the page goes to it when it is
  }
  // The red bar tapped while already on Settings: the browser goes to the card, which has to be open first.
  document.addEventListener('click', (e) => {
    if (!matchMedia('(max-width: 900px)').matches || !e.target.closest('a[href="/settings.html#my-licences"]')) return;
    document.querySelector('.settings-tab[data-panel="my-profile"]').click();
    tiles.reveal(byId('my-licences'));
  });
})();
