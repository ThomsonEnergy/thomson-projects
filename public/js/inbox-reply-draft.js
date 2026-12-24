// The Inbox reply box: what is typed is kept, and Draft reply asks Postie for one. Loaded by inbox.html
// when the first conversation opens.
//   askForReplyDraft({ S, act, threadId, kept, reload, onDraft })  the Draft reply button (item 55)
// Kept (item 17, UX 148): on this device, one per conversation and per person, the way Chat keeps its
// drafts (js/chat.js). Storage blocked or full: nothing is kept and nothing breaks.
//   keepInboxReply({ me, threadId, card, draft, files })  call it once the reply card is drawn: puts back
//     what was typed, then keeps it as it changes. card holds #reply-body and #reply-msg, draft is the saved
//     draft the box started with (or null), files() is how many files are attached. Returns
//     saved(text)              that text is now the saved draft (nothing to keep until more is typed)
//     drop()                   forget it (discarded, or replaced by a draft)
//     sending() sent() failed(message)  around a send; a failed one is kept with its message
// What the box starts with never counts as typed. Files are not kept, only how many there were.
// localStorage te-inbox-reply:<person>:<conversation> = { t: text, b: the saved draft it was typed over,
//   at, f: files, s: 1 while it sends, e: why the last send failed }. Dropped 30 days after the last change.
const INBOX_REPLY_KEY = 'te-inbox-reply:';
const INBOX_REPLY_MS = 30 * 24 * 60 * 60 * 1000;
const inboxRepliesSending = new Set(); // conversations with a send still out in this tab
let inboxReplyOpen = null; // the box on screen

function readInboxReply(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; }
}

(function dropOldInboxReplies() {
  try {
    Object.keys(localStorage).filter((k) => k.startsWith(INBOX_REPLY_KEY)).forEach((k) => {
      const r = readInboxReply(k);
      if (!r || !(Date.now() - r.at < INBOX_REPLY_MS)) localStorage.removeItem(k);
    });
  } catch (e) { /* storage blocked */ }
})();
window.addEventListener('pagehide', () => { if (inboxReplyOpen) inboxReplyOpen.leave(); });

function keepInboxReply({ me, threadId, card, draft, files }) {
  if (inboxReplyOpen) inboxReplyOpen.leave();
  const key = `${INBOX_REPLY_KEY}${me}:${threadId}`;
  const box = card.querySelector('#reply-body'), msg = card.querySelector('#reply-msg');
  let start = box.value; // the saved draft as it is now, or nothing
  let from = start;      // the one the words were typed over, which may be an older one
  let done = false;

  const write = (more) => {
    try { localStorage.setItem(key, JSON.stringify({ t: box.value, b: from, at: Date.now(), f: files(), ...more })); } catch (e) { /* storage blocked or full */ }
  };
  const drop = () => { try { localStorage.removeItem(key); } catch (e) { /* storage blocked */ } };
  const keep = () => {
    if (done) return;
    if (inboxRepliesSending.has(threadId)) write({ s: 1 });
    else if (!box.value.trim() || box.value === start) drop();
    else write();
  };

  const r = readInboxReply(key);
  const busy = inboxRepliesSending.has(threadId);
  if (r && !busy && !r.s && !r.e && r.t === start) drop(); // the same words were saved as the draft since
  else if (r) {
    box.value = r.t;
    from = r.b;
    card.classList.add('open');
    const notes = [];
    if (r.e) notes.push(`<div class="error-box">${escapeHtml(r.e)}</div>`);
    else if (r.s && !busy) notes.push('<div class="error-box">The page closed while this was sending, so it may have gone. Look for it below before you send it again.</div>');
    if (!busy && draft && from !== start) notes.push('<p class="subtitle" style="font-size:12px;">There is a saved draft too. <a href="#" class="ir-use">Use it</a> (replaces what you have typed), or Save draft to keep yours in its place.</p>');
    if (!busy && r.f) notes.push(`<p class="subtitle" style="font-size:12px;">${r.f === 1 ? 'The file you attached is not kept: attach it' : `The ${r.f} files you attached are not kept: attach them`} again.</p>`);
    msg.innerHTML = notes.join('');
    const use = msg.querySelector('.ir-use');
    if (use) use.addEventListener('click', (e) => { e.preventDefault(); box.value = from = start; drop(); msg.innerHTML = ''; });
  }
  if (busy) { // come back to while it is still on its way: nothing to press, so it cannot go twice
    card.classList.add('open');
    card.querySelectorAll('button, textarea').forEach((el) => { el.disabled = true; });
    msg.innerHTML = '<p class="subtitle" style="font-size:12px;">Sending your reply...</p>';
  }
  box.addEventListener('input', keep);

  return (inboxReplyOpen = {
    drop,
    saved(text) {
      start = from = text;
      const now = readInboxReply(key);
      if (now && now.t === text) drop();
      else if (now && box.isConnected) keep(); // typed more while it saved
    },
    sending() { inboxRepliesSending.add(threadId); write({ s: 1 }); },
    sent() { inboxRepliesSending.delete(threadId); done = true; drop(); },
    failed(message) { inboxRepliesSending.delete(threadId); write({ e: message }); },
    // files attached after the last key press still count
    leave() {
      const now = readInboxReply(key), n = files();
      if (n && now && now.t === box.value && now.f !== n) try { localStorage.setItem(key, JSON.stringify({ ...now, f: n })); } catch (e) { /* storage blocked or full */ }
    },
  });
}

// Draft reply (item 55): Postie only drafts by itself when an email asks for an answer; for anything
// else it drafts on request, in the background, and the box fills when ready. S, act and reload are the
// Inbox page's own; onDraft(draft) is told about one that lands while the person types.
async function askForReplyDraft({ S, act, threadId, kept, reload, onDraft }) {
  const btn = () => document.getElementById('reply-ai-btn');
  const msg = () => document.getElementById('reply-msg');
  // what is in the reply box now (looked up each time: the card may be drawn again meanwhile)
  const typed = () => {
    const box = document.getElementById('reply-body'), p = S.replyPicker;
    return (box ? box.value : '') + '|' + (p ? p.files().length + p.refs().length : 0);
  };
  const atClick = typed();
  if (atClick !== '|0' && !confirm('Replace what you have typed or attached with a draft from ' + S.assistant + '?')) return;
  S.draftingThread = threadId;
  btn().disabled = true;
  btn().textContent = 'Drafting...';
  msg().innerHTML = `<p class="subtitle" style="font-size:12px;">${escapeHtml(S.assistant)} is writing a draft. It takes about a minute and fills in here.</p>`;
  try {
    await act('draft_reply', { thread_id: threadId });
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      if (S.activeThreadId !== threadId) return; // moved on: the draft waits in Drafts
      const { data } = await supabaseClient.from('email_drafts').select('*').eq('thread_id', threadId).eq('status', 'draft').order('updated_at', { ascending: false }).limit(1);
      if (!data || !data.length) continue;
      S.draftingThread = null;
      const useIt = () => { kept.drop(); reload(true); };
      if (typed() === atClick) { useIt(); return; }
      // typed or attached something meanwhile: never wipe it. Save and Send now update and
      // close this draft, so it is never left open beside the reply.
      onDraft(data[0]);
      msg().innerHTML = `<p class="subtitle" style="font-size:12px;">The draft is ready. <a href="#" id="reply-ai-use">Use it</a> (replaces what you have typed), or Save draft to keep yours in its place.</p>`;
      document.getElementById('reply-ai-use').addEventListener('click', (e) => { e.preventDefault(); useIt(); });
      btn()?.remove();
      return;
    }
    throw new Error(`${S.assistant} did not finish a draft. Try again, or write it yourself.`);
  } catch (err) {
    S.draftingThread = null;
    if (S.activeThreadId !== threadId || !msg()) return;
    msg().innerHTML = `<div class="error-box">${escapeHtml(err.message)}</div>`;
    if (btn()) { btn().disabled = false; btn().textContent = 'Draft reply'; }
  }
}
