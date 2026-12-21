# 159. Five bugs from Bugs & Updates (14 to 16 Dec 2026)

**Status:** Built and live 21 Dec 2026 (Cooper), PR 983, bug fix into `main`, no migration. Detail in spec A13, A18, A33 and item 109.

**Stage:** built

**By:** Cooper

Causes checked in the code on 21 Dec 2026. "Choose site on job card" (15 Dec) is closed instead: the job card's "Change address, phone or email" (PR 880, 17 Dec) already picks from the client's saved sites or adds one (Cooper, 21 Dec: nothing more).

Reports this covers: record 6ac4da1d (bug 2), record 5f17d69b (bug 3), record de935551 (choose site, closed).

1. **Needs attention: booking questions run together** (Cooper, 16 Dec). `js/job-service.js` joins every answer on one line with dots, on purpose. Fix: each question on its own line, the question in grey and the answer bold under it, line breaks in an answer kept.
2. **Task title cut off while editing** (Cooper, 14 Dec). The job card's task title edit is a one-line box (`project.html`, `.jt-title-edit`). Fix: a box that grows to show the whole title as you type; Enter still saves. The Tasks page's Edit box (`tasks.html`) gets the same.
3. **"Required before scheduling" cannot be removed** (Cooper, 14 Dec). The job card's task panel has no tick for it (only the Tasks page Edit panel has one). Fix: a "Required before booking" tick in the job card's task panel, for Admin, Finance and Sales only (the people who can book, Cooper 21 Dec); unticking re-checks the job's pipeline stage straight away. Item 62 later moves that check into the database; this tick keeps working.
4. **`<text>` tags appear in text boxes** (Cooper, 16 Dec). Fix spelling and Polish (`polish-text.js`) send the text to the AI wrapped in `<text>` tags and the reply sometimes keeps them (the spelling guard lets two extra words through on anything over about 30 words). Fix: the server strips the tags from every reply, and both prompts say to return only what is inside them.
5. **Sparky says we are in Sydney** (Cooper, 15 Dec). The draft reply prompt (`_shared/email-agent.js`) says "electrical and solar contractor, Sydney" and gives no service area, so it tells Northern Rivers clients we are not local. Eight other prompts carry the same words. Fix: one shared company line in `agents/prompts/company.js` (based in the Northern Rivers NSW; homes and everyday work across the Tweed, Northern Rivers and Gold Coast; bigger jobs anywhere in NSW and QLD, WA commercial and remote; never tell a client we do not cover their area, put "[check area]" in the draft if unsure), used by every prompt that said Sydney. Facts from `docs/BUSINESS_FACTS.md`.

**Done means:**
- A disconnect and reconnect job's Needs attention card shows each booking question on its own line.
- Editing a long task title on the job card shows all of it, and Enter saves.
- As an admin, a task's "Required before booking" tick can be unticked on the job card, and the job can then be booked; an installer login does not see the tick.
- Fix spelling or Polish on a 40 word note never leaves `<text>` in the box.
- Draft reply on a test email from a Lismore client does not say we are not local.

Touches: `project.html` (task panel only), `tasks.html`, `js/job-service.js`, `js/job-type.js` (`?v=` only), `netlify/functions/polish-text.js`, `_shared/email-agent.js`, `_shared/chat-ai.js`, `_shared/mailbox-cleanup.js`, `agents/prompts/postie-labels.js`, `agents/prompts/invoice-notes.js`, new `agents/prompts/company.js`.

Overlaps: item 162 (urgent tick in the same task panel; build this first, it is small); item 37 (`email-agent.js`, `chat-ai.js`, waiting on yes, no branch); item 123 PR 3 / item 62 (`project.html` tasks, `tasks.html`, waiting on yes).

Kind: bug fix into `main`, no migration, no money, stock, RLS or payroll.

Size: medium, about 1.5 hours, one PR.
