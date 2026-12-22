// Knowledge entries: saving without losing anything (item 186, spec A32). No page parts in here.
//
// Called by js/knowledge-note.js (the open entry) and js/knowledge-list.js (sends what is waiting).
//   kbDrafts          what was typed but is not on the server yet, kept on this device per person
//   kbMerge(d, them)  my edit on top of someone else's, field by field, or conflict: true
//   kbPush(id, d)     sends a draft; saves only if nobody changed the entry since, merging if they did
//   kbSendLines(uid)  sends the lines typed in "Add a line", oldest first
// A draft is { base, now, at }: the fields as opened, as typed, and the entry's updated_at when opened.
//
// Writes: knowledge_entries (through kb_add_line() for a line). The old copies are made by the database.

const kbDrafts = {
  read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } },
  write(key, value) {
    try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key); return true; }
    catch (e) { return false; } // storage full or private mode: the caller says so
  },
  get(uid, id) { return this.read(`kb-draft:${uid}:${id}`); },
  put(uid, id, draft) { return this.write(`kb-draft:${uid}:${id}`, draft); },
  drop(uid, id) { this.write(`kb-draft:${uid}:${id}`, null); },
  ids(uid) {
    const start = `kb-draft:${uid}:`;
    try { return Object.keys(localStorage).filter(k => k.startsWith(start)).map(k => k.slice(start.length)); } catch (e) { return []; }
  },
  lines(uid) { return this.read(`kb-lines:${uid}`) || []; },
  putLines(uid, lines) { return this.write(`kb-lines:${uid}`, lines.length ? lines : null); },
};

function kbMerge(draft, theirs) {
  const values = {};
  let conflict = false;
  for (const f of Object.keys(draft.now)) {
    const base = draft.base[f] || '', mine = draft.now[f] || '', them = theirs[f] || '';
    if (mine === base) values[f] = them;
    else if (them === base || them === mine) values[f] = mine;
    else if (f === 'content' && base.trim() && them.startsWith(base.trimEnd())) {
      // they only added to the end (a line from site): keep both
      values[f] = mine.trimEnd() + them.slice(base.trimEnd().length);
    } else { values[f] = mine; conflict = true; }
  }
  return { values, conflict };
}

async function kbPush(id, draft) {
  let d = draft;
  const failed = (error) => (isNetworkError(error) ? { state: 'waiting' } : { state: 'error', error });
  for (let tries = 0; tries < 4; tries++) {
    const patch = {};
    for (const f of Object.keys(d.now)) if ((d.now[f] || '') !== (d.base[f] || '')) patch[f] = d.now[f];
    if (!Object.keys(patch).length) return { state: 'saved', values: d.now, at: d.at, wrote: tries > 0 };
    if (('title' in patch && !patch.title.trim()) || ('content' in patch && !patch.content.trim())) return { state: 'empty' };
    const { data, error } = await supabaseClient.from('knowledge_entries').update(patch).eq('id', id).eq('updated_at', d.at).select('updated_at');
    if (error) return failed(error);
    if (data.length) return { state: 'saved', values: d.now, at: data[0].updated_at, wrote: true };
    const { data: latest, error: readError } = await supabaseClient.from('knowledge_entries')
      .select('title, category, content, updated_at, updated_by').eq('id', id).maybeSingle();
    if (readError) return failed(readError);
    if (!latest) return { state: 'gone' };
    const merged = kbMerge(d, latest);
    if (merged.conflict) return { state: 'conflict', latest };
    const base = {};
    for (const f of Object.keys(d.now)) base[f] = latest[f] || '';
    d = { base, now: merged.values, at: latest.updated_at };
  }
  return { state: 'error', error: new Error('Someone else is changing this right now. Try again in a moment.') };
}

let kbSendingLines = null;
function kbSendLines(uid, onSent) {
  if (!kbSendingLines) kbSendingLines = sendAll().finally(() => { kbSendingLines = null; });
  return kbSendingLines;
  async function sendAll() {
    for (const line of kbDrafts.lines(uid)) {
      const { data, error } = await supabaseClient.rpc('kb_add_line', { p_entry_id: line.entry_id, p_line: line.text });
      if (error && isNetworkError(error)) return;
      const left = kbDrafts.lines(uid);
      const here = left.find(l => l.key === line.key);
      if (error && here) here.error = friendlyError(error);
      kbDrafts.putLines(uid, error ? left : left.filter(l => l.key !== line.key));
      if (!error) await onSent(line, data[0]);
    }
  }
}
