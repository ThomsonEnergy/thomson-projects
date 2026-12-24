// Finds messages from the "Search chats and messages" box on the Chat page (item 17): with 3 or more
// letters typed, the newest 30 messages and voice notes with those words, listed under the matching
// chats. Every word has to be in the message, in any order. Only chats the person is in: the database
// rule on chat_messages ("Members read chat messages") already leaves out the rest.
//
// Called by js/chat.js: const look = chatSearch(el, { who, where, when, open }), then look(text) on every
// letter. el is what the results are drawn into; who(row), where(channelId) and when(iso) give the words
// on a result; open(row) runs on a tap. Loaded by chat.html after supabase-client.js. Its look is in
// css/chat.css, the loading bars in css/motion.css. Reads chat_messages, writes nothing.

function chatSearch(el, { who, where, when, open }) {
  const MIN_LETTERS = 3, NEWEST = 30, WAIT_MS = 300;
  let seq = 0, timer = null;

  // A typed word as a filter value: %, _ and \ are plain letters. The database reads * as "anything" and has
  // no way to switch that off, so it goes as "any one letter" and hasAll() checks the real thing.
  // In double quotes a comma, bracket or full stop cannot end the filter early.
  const filterFor = (word) => `"%${word.replace(/[\\%_]/g, '\\$&').replace(/\*/g, '_').replace(/[\\"]/g, '\\$&')}%"`;
  const textOf = (row) => `${row.body || ''}\n${row.voice_transcript || ''}`.toLowerCase();
  const hasAll = (row, words) => words.every(w => textOf(row).includes(w.toLowerCase()));

  async function find(words) {
    let ask = supabaseClient.from('chat_messages').select('id, channel_id, parent_id, author_id, is_bot, body, voice_transcript, created_at').is('deleted_at', null);
    for (const w of words) ask = ask.or(`body.ilike.${filterFor(w)},voice_transcript.ilike.${filterFor(w)}`);
    const { data, error } = await ask.order('created_at', { ascending: false }).limit(NEWEST);
    if (error) throw error;
    return (data || []).filter(row => hasAll(row, words));
  }

  // The line around the first word found, with every word marked
  function snippet(text, words) {
    const flat = text.replace(/\s+/g, ' ').trim();
    const any = new RegExp(`(${[...words].sort((a, b) => b.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi');
    const from = Math.max(0, flat.search(any) - 30), part = flat.slice(from, from + 160);
    return (from ? '...' : '')
      + part.split(any).map((bit, i) => (i % 2 ? `<mark>${escapeHtml(bit)}</mark>` : escapeHtml(bit))).join('')
      + (from + 160 < flat.length ? '...' : '');
  }

  function rowHtml(row, words) {
    const inBody = words.some(w => (row.body || '').toLowerCase().includes(w.toLowerCase()));
    return `<button type="button" class="ch-hit" data-id="${row.id}">
      <span class="ch-hit-top"><b>${escapeHtml(who(row))}</b><span>${escapeHtml(where(row.channel_id))}</span><time>${escapeHtml(when(row.created_at))}</time></span>
      <span class="ch-hit-text">${inBody ? '' : '&#127908; '}${snippet(inBody ? row.body : row.voice_transcript, words)}</span>
    </button>`;
  }

  const draw = (html) => { el.innerHTML = `<div class="ch-sec">Messages</div>${html}`; };
  const say = (words) => `<p class="subtitle ch-hit-note">${escapeHtml(words)}</p>`;
  const loading = () => draw(say('Searching messages...') + '<div class="te-shimmer"></div>'.repeat(3));

  async function run(typed) {
    const mine = ++seq;
    loading();
    const words = typed.split(/\s+/);
    let rows;
    try {
      rows = await find(words);
    } catch (err) {
      if (mine !== seq) return;
      draw(`${say('Could not search messages. ' + friendlyError(err))}<button type="button" class="secondary btn-sm ch-hit-again">Try again</button>`);
      el.querySelector('.ch-hit-again').addEventListener('click', () => run(typed));
      return;
    }
    if (mine !== seq) return; // something else has been typed since
    if (!rows.length) { draw(say(`No messages with "${typed}".`)); return; }
    draw(`<div class="te-reveal">${rows.map(r => rowHtml(r, words)).join('')}</div>`);
    el.querySelectorAll('.ch-hit').forEach((b, i) => b.addEventListener('click', () => open(rows[i])));
  }

  return function look(text) {
    const typed = text.trim();
    clearTimeout(timer);
    seq++; // an answer still on its way is for the old words
    if (typed.length < MIN_LETTERS) { el.innerHTML = ''; return; }
    loading();
    timer = setTimeout(() => run(typed), WAIT_MS);
  };
}
