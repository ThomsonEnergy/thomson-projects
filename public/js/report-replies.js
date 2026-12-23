// The reply box under each report on Updates and ideas (item 187): who the reply is for, and the Urgent
// tick (js/urgent.js). The person who made the report is ticked to start with, unless it is your own;
// the @ button adds or removes people. Everyone ticked gets a notification (trg_notify_report_reply,
// migration 20270214000000), and with nobody ticked there is no Urgent tick.
//   reportReplyForm(report, people, myId)           the box's HTML. people: active staff ({ id, full_name })
//   wireReportReplies(root, people, myId, onSent)   makes the boxes in root work; onSent runs after a reply is saved
//   showLinkedReport()                              a notification's link (?id=<report>): goes to that report
// Loaded by bugs.html. Needs supabase-client.js and js/urgent.js; the tick boxes come from js/feed.js
// (feedTagGrid), fetched the first time @ is pressed. Writes bug_report_comments.
function reportReplyForm(report, people, myId) {
  const maker = report.created_by !== myId && people.some((p) => p.id === report.created_by) ? report.created_by : '';
  return `<div class="report-reply" data-id="${report.id}" data-maker="${maker}" style="margin-top:8px;">
      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <input type="text" class="comment-input" placeholder="Reply..." aria-label="Reply" style="flex:1; min-width:120px; margin:0;" />
        <button type="button" class="secondary rr-people-btn" title="Who is told about this reply" style="font-size:12px; padding:6px 10px; margin:0;">@</button>
        <button type="button" class="secondary comment-btn" style="font-size:12px; padding:6px 10px; margin:0; white-space:nowrap;">Reply</button>
        ${teUrgent.tick()}
      </div>
      <p class="subtitle rr-tells" style="margin:4px 0 0; font-size:12px;"></p>
      <div class="rr-people" hidden style="margin-top:6px; padding:10px; border:1px solid var(--border); border-radius:8px; max-height:160px; overflow-y:auto;"></div>
    </div>`;
}

function wireReportReplies(root, people, myId, onSent) {
  const others = people.filter((p) => p.id !== myId);
  root.querySelectorAll('.report-reply').forEach((box) => {
    const tells = new Set(box.dataset.maker ? [box.dataset.maker] : []);
    const show = () => {
      const names = others.filter((p) => tells.has(p.id)).map((p) => p.full_name || 'Unnamed');
      box.querySelector('.rr-tells').textContent = names.length ? `Tells ${names.join(', ')}` : '';
      teUrgent.aim(box, names.length > 0);
    };
    show();
    box.addEventListener('change', (e) => {
      if (!e.target.matches('.rr-check')) return;
      if (e.target.checked) tells.add(e.target.value); else tells.delete(e.target.value);
      show();
    });
    const panel = box.querySelector('.rr-people');
    box.querySelector('.rr-people-btn').addEventListener('click', async () => {
      try { await loadFeed(); } catch (err) { showToast(friendlyError(err), { error: true }); return; }
      if (!panel.innerHTML) panel.innerHTML = feedTagGrid(others, 'rr-check', (p) => (tells.has(p.id) ? ' checked' : ''));
      panel.hidden = !panel.hidden;
    });
    const btn = box.querySelector('.comment-btn');
    btn.addEventListener('click', async () => {
      const body = box.querySelector('.comment-input').value.trim();
      if (!body) return;
      btn.disabled = true;
      const { error } = await supabaseClient.from('bug_report_comments').insert({
        report_id: box.dataset.id, author_type: 'staff', author_id: myId, body,
        mention_ids: [...tells], urgent: teUrgent.ticked(box),
      });
      if (error) { showToast(friendlyError(error), { error: true }); btn.disabled = false; return; }
      await onSent();
    });
  });
}

function showLinkedReport() {
  const id = new URLSearchParams(location.search).get('id');
  const card = id && document.querySelector(`.report-card[data-id="${CSS.escape(id)}"]`);
  if (!card) return;
  // the last reply, which is what the notification was about
  const box = card.querySelector('.report-reply'); // the box for a new reply, right under the last one
  const last = box && box.previousElementSibling;
  loadJsOnce('/js/land-on.js?v=1', () => typeof landOn === 'function').then(() => landOn(last && last.matches('div') ? last : card), () => {});
}
