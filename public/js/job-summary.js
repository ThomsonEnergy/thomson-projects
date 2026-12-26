// The Installer summary on the job page (item 197): what is and is not included, in plain words for
// whoever is on site, in #installer-summary-card. Included is green, Not included red and Watch for amber,
// with plain dots under them, so a green tick only ever means done on a checklist.
//   drawInstallerSummary(project)    draws it; writes itself when the job has a scope of works and none yet
// The text is written by AI (netlify/functions/generate-installer-summary.js) under the labels INCLUDED,
// NOT INCLUDED / EXCLUDED and WATCH FOR. One without them shows as plain text, never blank. A long one shows
// the first lines of Included, with Not included and Watch for whole, and Read it all.
// Beside Regenerate, View client quote (item 232) opens the exact PDF the client has, prices included, for the
// crew as well as the office. A job with no quote shows it crossed out.
// Who calls it: js/job-quick-bar.js, for project.html. Writes projects.installer_summary through that
// function. Needs supabase-client.js (requestInstallerSummary, logActivity, generateClientPdf, openPdfViewer).
(function () {
  const FIRST = 5; // lines of Included shown before Read it all
  const PARTS = [
    { key: 'yes', title: 'Included', of: /^(?:what'?s )?included?$/i },
    { key: 'no', title: 'Not included', of: /^(?:(?:what'?s )?not included|excluded|exclusions?)(?: ?(?:\/|or|and) ?(?:excluded|exclusions?|not included))?$/i },
    { key: 'watch', title: 'Watch for', of: /^watch(?: out)?(?: for)?$/i },
  ];
  const bare = (line) => line.replace(/^[\s#*_]+|[\s*_:]+$/g, '');
  const BULLET = /^\s*(?:[-*\u2022\u2013]|\d+[.)])\s+/;

  // null when it has no Included or Not included heading of its own
  function partsOf(text) {
    const parts = [];
    let at = null;
    for (const raw of String(text || '').split('\n')) {
      if (!raw.trim()) continue;
      // "NOT INCLUDED: patching" is a heading with its first line on it
      const [, label, rest] = raw.match(/^([^:]*):?(.*)$/);
      const head = !BULLET.test(raw) && PARTS.find((p) => p.of.test(bare(label)));
      if (head) {
        at = { ...head, lines: [] };
        parts.push(at);
        const more = bare(rest);
        if (more) at.lines.push({ text: more });
        continue;
      }
      if (!at) return null;
      const bullet = BULLET.test(raw);
      at.lines.push({ text: raw.replace(BULLET, '').replace(/\*\*/g, '').trim(), sub: !bullet, deep: bullet && /^\s{2,}/.test(raw) });
    }
    const full = parts.filter((p) => p.lines.length);
    return full.some((p) => p.key !== 'watch') ? full : null;
  }
  function textHtml(text, all) {
    const parts = partsOf(text);
    if (!parts) return `<div class="is-plain" data-fold>${escapeHtml(text)}</div>`;
    let more = 0;
    const html = parts.map((p) => {
      const cut = !all && p.key === 'yes' && p.lines.length > FIRST + 2;
      if (cut) more += p.lines.length - FIRST;
      const lines = cut ? p.lines.slice(0, FIRST) : p.lines;
      return `<h3 class="is-${p.key}">${p.title}</h3><ul>${lines.map((l) => `<li class="${l.sub ? 'sub' : l.deep ? 'deep' : ''}">${escapeHtml(l.text)}</li>`).join('')}</ul>${cut ? '<button type="button" class="tk-link" data-is="all">Read it all</button>' : ''}`;
    }).join('');
    return html + (all ? '<button type="button" class="tk-link" data-is="less">Show less</button>' : '');
  }

  // The PDF of the quote the job came from, as the client has it. Once a fixed price variation is signed the
  // job's own PDF takes over, because it has the variations in it. Before that the job's own is left alone:
  // Edit stages makes one too, with figures the client never saw. Read on the tap, so it is never an old one;
  // one that is missing or failed is made now.
  async function clientQuotePdf(project, making) {
    const signed = await supabaseClient.from('job_variation_entries').select('id', { count: 'exact', head: true })
      .eq('project_id', project.id).eq('variation_type', 'fixed').eq('approval_status', 'approved');
    if (signed.error) throw signed.error;
    const from = signed.count ? project.id : project.source_quote_id;
    const read = async () => {
      const { data, error } = await supabaseClient.from('projects').select('quote_pdf_path, quote_pdf_error').eq('id', from).single();
      if (error) throw error;
      return data.quote_pdf_error ? null : data.quote_pdf_path;
    };
    const there = await read();
    if (there) return there;
    await making();
    await generateClientPdf('quote', from);
    const made = await read();
    if (!made) throw new Error('The quote PDF could not be made. Try again in a moment.');
    return made;
  }

  function drawInstallerSummary(project) {
    const el = document.getElementById('installer-summary-card');
    if (!el) return;
    const scope = !!(project.sow_text && project.sow_text.trim());
    let all = false;
    el.innerHTML = `
      <div class="jn-head"><h2>Installer summary</h2><div class="is-btns">
        <button type="button" class="secondary" id="client-quote-btn" aria-label="View client quote">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h8l5 5v15H6z"/><path d="M14 2v5h5M9 13h7M9 17h5"/></svg><span class="is-long">View client quote</span><span class="is-short">Quote</span></button>
        <button type="button" class="secondary" id="installer-summary-btn"></button></div></div>
      <div id="installer-summary-text"></div>
      <p class="is-when" id="installer-summary-stamp"></p>
      <div id="installer-summary-msg"></div>`;
    const btn = el.querySelector('#installer-summary-btn'), text = el.querySelector('#installer-summary-text');
    const msg = el.querySelector('#installer-summary-msg'), stamp = el.querySelector('#installer-summary-stamp');
    const quoteBtn = el.querySelector('#client-quote-btn');
    if (!project.source_quote_id) {
      quoteBtn.disabled = true;
      quoteBtn.title = 'No quote on this job';
      quoteBtn.setAttribute('aria-label', 'No quote on this job');
    }
    quoteBtn.addEventListener('click', async () => {
      msg.innerHTML = '';
      quoteBtn.disabled = true;
      let bar = null;
      try {
        const path = await clientQuotePdf(project, async () => {
          await loadJsOnce('/js/motion.js?v=5', () => typeof btnProgress === 'function').catch(() => {});
          if (typeof btnProgress === 'function') { bar = btnProgress(quoteBtn); bar.step('Making', 0.6); }
          msg.innerHTML = '<p class="subtitle">Making the quote PDF, about 15 seconds.</p>';
        });
        msg.innerHTML = '';
        await openPdfViewer(path, `${project.name} - Quote`, { projectId: project.id, folder: 'Marked up' });
      } catch (err) { msg.innerHTML = `<div class="error-box">${escapeHtml(friendlyError(err))}</div>`; }
      if (bar) bar.fail(); // puts the button back as it was
      quoteBtn.disabled = false;
    });
    const show = () => {
      const has = project.installer_summary;
      btn.textContent = has ? 'Regenerate' : 'Generate summary';
      btn.hidden = !scope && !has;
      text.innerHTML = has ? textHtml(has, all) : `<p class="subtitle">${scope ? 'No summary written yet.' : 'No scope of works on this job yet, so there is nothing to summarise.'}</p>`;
      stamp.textContent = has && project.installer_summary_generated_at ? `Written ${new Date(project.installer_summary_generated_at).toLocaleString('en-AU', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : '';
    };
    text.addEventListener('click', (e) => { const b = e.target.closest('[data-is]'); if (b) { all = b.dataset.is === 'all'; show(); } });

    async function write(quiet) { // quiet: by itself, when there is none yet
      btn.disabled = true;
      btn.textContent = 'Writing...';
      msg.innerHTML = '';
      if (!project.installer_summary) text.innerHTML = '<div class="te-shimmer"></div><div class="te-shimmer"></div>';
      let failed = '';
      try {
        const data = await requestInstallerSummary(project.id, quiet ? { onlyIfStale: true } : { force: true });
        if (!data.skipped) {
          project.installer_summary = data.summary;
          if (data.generated_at) project.installer_summary_generated_at = data.generated_at;
          await logActivity('project', project.id, 'installer_summary_generated', 'Generated the installer job summary');
        }
      } catch (err) { failed = quiet ? 'Could not write the summary by itself. Press Generate summary to try again.' : friendlyError(err); }
      btn.disabled = false;
      show();
      if (failed) msg.innerHTML = quiet ? `<p class="subtitle">${escapeHtml(failed)}</p>` : `<div class="error-box">${escapeHtml(failed)}</div>`;
    }
    btn.addEventListener('click', () => {
      if (!scope) { msg.innerHTML = '<div class="error-box">This job has no scope of works to summarise yet (it comes from step 4 of the quote).</div>'; return; }
      write(false);
    });
    show();
    if (!project.installer_summary && scope) write(true);
  }
  window.drawInstallerSummary = drawInstallerSummary;
})();
