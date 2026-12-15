# 90. Sparky changes things from the app

**Status:** Planned 14 Nov 2026, waiting on yes.

**Stage:** waiting on you

**Summary:** Sparky changes things from the app: knows the page you are on, one edit tool over a field registry (jobs, quotes, clients, contacts, suppliers, tasks, leads, materials, assets, fleet; never money, stock, status or settings), every change proposed then confirmed, Undo for 24 hours, the same powers for @Sparky in team chat

**High lead time:** N · **Depends on:** None

**Was headed:** Sparky changes things from the app (planned 14 Nov 2026, waiting on yes)

**Owner's ask (14 Nov 2026):** "the plan for Sparky to be able to edit and change stuff from the app".

**Today (from the code).** The Ask Sparky widget (`ai-chat-background.js`, `_shared/ai-actions.js`) can already propose ten changes: create or change a task, book, move or remove someone on the Schedule, add a timesheet, prefill a new quote, task or timesheet form, and the three ops actions (save an emailed bill, put one aside, close a Needs me task). Each one is a card with Confirm; nothing happens until the person presses it, and the change then runs as that person (`ai-run-action.js`, their own token, so RLS decides). Everything else ("change the site address", "give this quote to Casey", "update the client's phone") Sparky can only read. The widget does not know which page the person is on, so every ask needs a job number. @Sparky in team chat is read only.

**Plan, three parts, one branch.**

1. **Sparky knows where you are.** The widget sends the page and the record on it (job, quote, client, PO, invoice, task, lead, supplier) with every question, read from the URL and the page's loaded record in `supabase-client.js`. "Change the site address to 12 Smith St" on J7040's page needs no number. Sparky's reply names the record it means on the card, so a mistake is seen before Confirm.
2. **One edit tool over a field registry, not a tool per thing.** A new `update_record` tool (table, record, fields) over a registry in `netlify/functions/_shared/sparky-fields.js`: one list, data not code, of each table and column Sparky may change, with its plain label, type, allowed values and the roles that may edit it. First set: jobs (name, site address, description, notes, client contact, scheduled dates), quotes (the same words, never lines or prices), clients and contacts, suppliers, job tasks, leads, materials (name, part number, min stock), assets, fleet, DNSP records. The card shows before and after ("J7040 site address: 7319 Tweed Valley Way, Fernvale to 12 Smith St, Murwillumbah"); Confirm runs it as the person, RLS applies, the server checks the field is in the registry and the value fits before writing, and the Activity log gets "by Sparky, confirmed by Jasper". A field not in the registry: Sparky says it cannot and names the page to do it on. The three existing propose rules stay: never say it is done, at most five cards a reply, a clash or an unclear name stops the card.
   **Never in the registry (on purpose, and `npm run check` fails if a column of these tables is listed):** money and stock (invoices, claims, credit notes, PO lines and prices, receiving, stock moves, rates, payroll, Xero), pipeline status (the database moves it, item 62), roles and permissions, keys and settings, deleting anything. Those keep their own pages and database functions; the ones worth a Sparky shortcut become their own hand-written actions later (part 4).
3. **Undo, and the same powers in team chat.** Every confirmed change is written to a new `ai_changes` table (who, what, before, after, when; RLS: a person reads their own rows, admins all) and the card gets Undo for 24 hours, which puts the before values back through the same checks. `@Sparky` in team chat gets the same tools: the card appears in the conversation, only the person who asked can Confirm or Undo (`_shared/chat-ai.js`, `public/js/chat.js`).
4. **Later, own items:** hand-written actions for things that are functions, not fields (add a quote line from a prebuild, raise a PO, receive stock, mark an invoice sent, send a booking email), worst manual work first; item 89 (plan markup); Siri (item 2) carrying a question and a Confirm.

**Done means.**
1. On J7040's page, Ask Sparky "change the site address to 12 Smith St Murwillumbah": the card shows J7040, the old and the new address, Confirm, the page shows the new address, the Activity log has the line.
2. Undo on that card: the old address is back, a second Activity log line says so.
3. On Tasks, "mark Casey's handover task on 7040 done": one card, Confirm, the task is ticked.
4. In team chat, "@Sparky move my booking tomorrow to start at 9": the card is in the chat, Confirm, the Schedule shows 09:00.
5. "Change the total on INV1050 to $4,000": Sparky says it cannot change money and points to the Invoices page; nothing is written.
6. As the staff login, "change the client's phone number": Sparky says only sales and above can edit clients (the registry's roles, and RLS behind it).

**Not in scope.** Sparky writing without a Confirm; money, stock, status, settings, deletes; a second chat; anything on the client portal.

- Touches: `public/js/supabase-client.js` (page context on every question, the before and after card, Undo), `netlify/functions/_shared/ai-actions.js`, new `netlify/functions/_shared/sparky-fields.js`, `netlify/functions/ai-chat-background.js`, `netlify/functions/ai-run-action.js`, `netlify/functions/_shared/chat-ai.js`, `netlify/functions/chat-ai-background.js`, `public/js/chat.js`, `scripts/check.js` (the registry rule), one migration (`ai_changes`), `?v=` bumps on every page that loads `supabase-client.js` and `chat.js`.
- Overlaps: item 88 (PR 461, `supabase-client.js` and the same `?v=` bumps): merge 461 first or build in that chat; item 37 (one brain, waiting on yes, no branch) and item 89 (idea) touch `sparky-tools.js` and `ai-chat-background.js` later.
- Kind: feature (into `staging`); migration yes (`ai_changes`, additions only); money, stock or payroll no (excluded by the registry and the check); RLS yes (the new table).
- Size: large (a day: parts 1 and 2 a day, part 3 half a day).
- Test on staging: admin@staging.test, then the six Done means clicks above on a staging job; the Anthropic key is on the staging site already (Ask Sparky works there).
- Simpler: nobody types a job number for the record they are looking at; one Confirm, one Undo, no second way to do the same edit; a field Sparky cannot touch is answered with where to do it instead of a silent nothing. No toggle: the registry is the only switch, and it is code reviewed in a PR.
- Best model: Fable 5.1, effort high, because the field registry decides what Sparky may write on live records (the migration itself is one log table).
