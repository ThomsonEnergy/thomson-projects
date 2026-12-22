// Knowledge entries: saving without losing anything (item 186, spec A32). No page parts in here.
//
// Called by js/knowledge-note.js (the open entry) and js/knowledge-list.js (sends what is waiting).
//   kbDrafts          what was typed but is not on the server yet, kept on this device per person
//   kbHold(name)      makes this tab the only one working on something: a release function, or null
//   kbFilled(d)       what is typed, with a cleared title or text put back (an entry is never saved empty)
//   kbMerge(d, them)  my edit on top of someone else's, field by field, or conflict: true
//   kbPush(uid, key, d)  sends a draft; saves only if nobody changed the entry since, merging if they did
//   kbSendLines(uid)  sends the lines typed in "Add a line", oldest first
// A draft is { base, now, at, sent }: the fields as opened, as typed, the entry's updated_at when opened,
// and marks of what was sent without hearing back (it may have arrived). Its key is the entry's id, or
// "<id>~2" for a second tab with the same entry open.
//
// Writes: knowledge_entries (through kb_add_line() for a line). The old copies are made by the database.

const kbDrafts = {
  read(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } },
  write(key, value) {
    try { if (value) localStorage.setItem(key, JSON.stringify(value)); else localStorage.removeItem(key); return true; }
    catch (e) { return false; } // storage full or private mode: the caller says so
  },
  get(uid, key) { return this.read(`kb-draft:${uid}:${key}`); },
  put(uid, key, draft) { return this.write(`kb-draft:${uid}:${key}`, draft); },
  drop(uid, key) { this.write(`kb-draft:${uid}:${key}`, null); },
  has(uid, id) { return this.keys(uid).some(k => k.split('~')[0] === id); },
  keys(uid) {
    const start = `kb-draft:${uid}:`;
    try { return Object.keys(localStorage).filter(k => k.startsWith(start)).map(k => k.slice(start.length)); } catch (e) { return []; }
  },
  lines(uid) { return this.read(`kb-lines:${uid}`) || []; },
  putLines(uid, lines) { return this.write(`kb-lines:${uid}`, lines.length ? lines : null); },
};

async function kbHold(name) {
  if (!navigator.locks) return () => {};
  return new Promise(resolve => {
    navigator.locks.request(name, { ifAvailable: true }, lock => (lock ? new Promise(release => resolve(release)) : resolve(null)))
      .catch(() => resolve(() => {}));
  });
}

function kbFilled(draft) {
  const now = { ...draft.now };
  for (const f of ['title', 'content']) if (f in now && !(now[f] || '').trim()) now[f] = draft.base[f];
  return now;
}

// A short mark of a field's text, so what was sent can be recognised without keeping whole copies.
function kbMark(field, text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) % 9007199254740;
  return `${field}:${text.length}:${h}`;
}
// When their text is one of my own earlier saves whose answer got lost: what follows it there ('' or
// lines added since). Null when it is not mine.
function kbAfterMine(sent, field, them) {
  if (sent.includes(kbMark(field, them))) return '';
  if (field !== 'content') return null;
  const lengths = sent.filter(m => m.startsWith('content:')).map(m => Number(m.split(':')[1])).sort((a, b) => b - a);
  for (const n of lengths) {
    const rest = them.slice(n);
    if (n && /^[^\S\n]*\n/.test(rest) && sent.includes(kbMark(field, them.slice(0, n)))) return rest;
  }
  return null;
}

function kbMerge(draft, theirs) {
  const values = {};
  let conflict = false;
  for (const f of Object.keys(draft.now)) {
    const base = draft.base[f] || '', mine = draft.now[f] || '', them = theirs[f] || '';
    const whole = base.trimEnd();
    const after = kbAfterMine(draft.sent || [], f, them);
    if (after !== null) values[f] = after ? mine.trimEnd() + after : mine;
    else if (mine === base) values[f] = them;
    else if (them === base || them === mine) values[f] = mine;
    else if (f === 'content' && whole && them.startsWith(whole) && /^[^\S\n]*\n/.test(them.slice(whole.length))) {
      // they only added new lines to the end (a line from site): keep both
      values[f] = mine.trimEnd() + them.slice(whole.length);
    } else { values[f] = mine; conflict = true; }
  }
  return { values, conflict };
}

async function kbPush(uid, key, draft) {
  const id = key.split('~')[0];
  const sent = draft.sent || (draft.sent = []);
  let d = { ...draft, now: kbFilled(draft) };
  const failed = (error) => (isNetworkError(error) ? { state: 'waiting' } : { state: 'error', error });
  for (let tries = 0; tries < 4; tries++) {
    const patch = {};
    for (const f of Object.keys(d.now)) if ((d.now[f] || '') !== (d.base[f] || '')) patch[f] = d.now[f];
    // nothing to send, unless something sent earlier may have arrived and since been undone here
    const nothing = !Object.keys(patch).length;
    if (nothing && (tries || !sent.length)) return { state: 'saved', values: d.now, at: d.at, wrote: tries > 0 };
    if (!nothing) {
      for (const f of Object.keys(patch)) { 
        // both ways: adding a line trims the end of the text before it
        for (const m of [kbMark(f, patch[f] || ''), kbMark(f, (patch[f] || '').trimEnd())]) if (!sent.includes(m)) sent.push(m);
      }
      const kept = kbDrafts.get(uid, key); // on the device before it goes, in case the page closes meanwhile
      if (kept) kbDrafts.put(uid, key, { ...kept, sent });
      const { data, error } = await supabaseClient.from('knowledge_entries').update(patch).eq('id', id).eq('updated_at', d.at).select('updated_at');
      if (error) return failed(error);
      if (data.length) return { state: 'saved', values: d.now, at: data[0].updated_at, wrote: true };
    }
    const { data: latest, error: readError } = await supabaseClient.from('knowledge_entries')
      .select('title, category, content, updated_at, updated_by').eq('id', id).maybeSingle();
    if (readError) return failed(readError);
    if (!latest) return { state: 'gone' };
    const merged = kbMerge({ ...d, sent }, latest);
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
    const release = await kbHold(`kb-lines:${uid}`);
    if (!release) return; // another tab is sending them
    try { await sendEach(); } finally { release(); }
  }
  async function sendEach() {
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
