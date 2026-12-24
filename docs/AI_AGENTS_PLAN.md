# AI Agents Plan

Last updated 17 Oct 2026

## Goal

AI agents run as much admin as possible. Jasper directs them from his phone and only gets pulled in when needed.

## Infrastructure (fully cloud, no office hardware)

- **GitHub:** all code. **Netlify:** app and website hosting. **Supabase:** TEops data and the agents. **Google Workspace:** email, Drive, Calendar.
- **Claude API** (pay-as-you-go via Claude Console, separate from the Pro plan) powers the agents. Monthly spend caps and alerts from day one.
- Build and ship with Claude Code cloud sessions from phone or laptop. Claude Projects (TE Projects) is for planning and reads `docs/` via GitHub.

**Already live and reused:** Xero (accounting + payroll), Web Push notifications (`sw.js`, `notifications.js`, `send-notifications.js`, per-type prefs, badge), shared sales@ Gmail inbox (`sync-gmail` every 5 min), company and per-job feeds, Sparky AI chat (`ai-chat.js`), meeting transcription (`transcribe-meeting.js`, AssemblyAI), Knowledge Base reader (`read-knowledge-background.js`, `read-knowledge-sweep.js` every 2 minutes, spec A32).

## How agents run

- Agents run as **Netlify functions** (decided 18 Oct 2026, instead of Supabase Edge Functions, so there is one place to look when something breaks). Long work runs as background functions (up to 15 minutes). Every worker reports through `_shared/agent-log.js`.
- Prompts live as files in `agents/prompts/`, separate from logic.
- Triggered by pg_cron schedules or database webhooks (event-driven preferred). Secrets in Supabase secrets, never in code.
- Edge Functions have per-run time limits. Long jobs are split into steps, or moved to a small cloud server later if needed.
- Least privilege: each agent gets only the access its job needs.

## Ops manager agent

**Version 1 built 18 Oct 2026** (`docs/PROJECT_SPEC.md` A30): worker log, Needs me list, 5am Sydney digest to Jasper only (more people later via `company_settings.ops_manager_user_ids`), Ops manager page, and the assistant acts as the manager in chat with Confirm-only actions. Not yet: Phase 2 (requesting new workers via GitHub issues), per-agent token budgets.


- Workers report to it, not to Jasper. It handles what it can within set rules and escalates the rest.
- Jasper talks to it inside TEops: a chat screen, a questions/approvals inbox, and a daily digest (done, stuck, needs me), delivered via existing Web Push.
- It **cannot** deploy, change permissions or raise spend limits. Sending email or anything with a dollar value starts as approval-required, loosened over time.
- **Phase 2:** it can request new workers by writing a GitHub issue. The Claude Code GitHub Action builds it as a PR; Jasper approves from TEops before it goes live.

## First workers (in order)

1. Email and enquiries
2. Quotes, invoices and follow-ups
3. Scheduling and job allocation (suggestions only, a human confirms)
4. Compliance docs and certificates (AI prepares, the licensed signatory reviews and signs every one)

Already built: **price list reader** (emailed price lists keep material costs current, `docs/PROJECT_SPEC.md` A11b), **supplier bill intake** (invoice@ emails read, matched to POs, suggest-only until proven; `docs/PROJECT_SPEC.md` A11a).

Also built: **licence and insurance expiry** (nightly, `sweep-licence-expiry.js`, reminders only; `docs/PROJECT_SPEC.md` B3).

Drafts, not sends, for the first few weeks. Later workers: payment reconciliation, weather (see docs/IDEAS_BACKLOG.md items 1 and 4).

## Email (per-user opt-in)

- Shared sales@ inbox is live. Each user **connects their own work Gmail** via one-tap Google sign-in (opt-in). Inbox screen gets a **Mine** tab beside Sales. No admin-granted access to all mailboxes; only revisit if people don't connect, and only after the staff notice.
- Agents tag emails to jobs (auto when sure, suggest when guessing, "tagged by Claude" with one-tap undo), summarise, and draft replies (in TEops and Gmail). Nothing sends without the user's click.
- **Tagged threads show on the job for everyone. Untagged emails stay private** to that user.
- Team questions about a job are answered from tagged emails, drafts and messages.
- Built 18 Oct 2026 (spec A18): email agent sorts Priority / Other / Subscriptions and updates, applies labels, tags jobs, drafts Priority replies, suggests per-sender clean up. Haiku 5.5 sorts, Opus 5.5 drafts. Runs in `mailbox-work-background.js`, reports to the ops manager as "Postie: email agent". 19 Oct 2026: Postie also spots supplier invoices sent to sales@, passes them to the bill reader (**Tally**) and drafts a "please use invoice@" reply; Tally drafts "invoice@ is for invoices only" replies (spec A11a). 19 Oct 2026: Postie drafts in the mailbox owner's own voice (style guide learned from their sent replies, Settings > Email Agent) and answers instead of recapping the sender (spec A18). Company voice (jasper@) is the default for every mailbox, each can switch to its own. Spell check (Haiku 5.5) and Polish (Sonnet 5.5) on every multi-line text box (spec A33). 20 Oct 2026: label sweeps (a new label or changed description makes Postie file the inbox's last 60 days under it), labels made by Postie itself when a mailbox's auto_labels switch is on (duplicate guard, AI tag), and who-has-it on every conversation (replied by, claimed, assigned; the assignee alone gets the new-mail notification) with a Tagged to jobs view (spec A18). 5 Nov 2026 (item 55): Postie drafts by itself only when the email asks for an answer, and Draft reply in the Inbox drafts any conversation on request (`draft-reply-background.js`). 5 Nov 2026 (item 56): every conversation with no job gets a label ("Who: what", one per matter), older ones read once by `_shared/email-matters.js`, eval cases in `agents/evals/postie/` (spec A18). A 7am leads reminder (`remind-leads.js`, no AI, 30 Oct 2026): Admin, Finance and Sales hear once a day about each lead still new after 48 hours and each website call request past its time (spec A28). A 7am booking reminder (`remind-client-bookings.js`, no AI): whoever booked a job starting within 3 days with the client not told gets a phone notification (spec A34).
- A personal mailbox is processed only once its owner connected it, after the Gmail notice (agree and waive the 14 days, or 14 days after the notice). Full detail: docs/IDEAS_BACKLOG.md item 5.

## Team chat (replaces WhatsApp entirely, including social chat)

**Live 18 Oct 2026:** channels, DMs, threads, photos, files, voice messages, # job tags, Realtime, instant push, offline queue, plus the tagger, voice transcripts and @Sparky in chat. Detail: `docs/PROJECT_SPEC.md` A19a. **Not built:** Siri Shortcut (backlog item 2), Sparky answering questions without being @mentioned (left out on purpose to keep it quiet), editable vocabulary list.

Build on the existing feeds:
- Channels (General, Social, others) and DMs, threaded replies, photos and files to Supabase Storage (compressed), Supabase Realtime for instant delivery.
- Job tagging: type # to pick a job; tagged messages and replies show on the job page (alongside the existing job feed).
- Push is essential (already live; add chat notification types). Messages queue offline and send when signal returns.
- @Claude answers questions from the job's emails, drafts and messages (extend Sparky).
- Voice messages and Siri: docs/IDEAS_BACKLOG.md item 2.
- Rollout: test with 2 people, set a cutover date, then everything moves to the app.

## Chat agents (separate workers, both report to the ops manager)

- **Tagger:** runs on every message with a small, cheap model and matches messages to jobs. Sure (explicit J number): tags immediately. Guessing: suggests a tag to confirm. All tags show "tagged by Claude" with one-tap undo. Can retro-tag earlier messages (e.g. "what job for the downlights at m-ARTS?" then "J7006" tags both). Access: chat and jobs list only. Shared with email and SMS tagging.
- **Chat assistant:** wakes only on @Claude or a question it can answer. Smarter model, read access to job emails, drafts and notes. Answers instantly from TEops (e.g. which J number to clock into).
- **Social channel:** Claude reads it only to spot and tag work talk. It never summarises, reports on or stores personal chat. This goes in the staff notice.

## Consent

- **NSW Workplace Surveillance Act 2005:** written notice (generally 14 days) plus a computer surveillance policy before AI reading of email, chat or voice starts. Adviser review first. One notice covers email, chat, voice, SMS and location.
- Staff sign in TEops with a versioned re-sign and two tick boxes (AI features, location). AI start date per user = sign date if ticked, else none. Users with no AI start date are excluded from all agent processing; manual tagging still works.
- Built: versioned re-sign and AI / location consent with dates per user (migration 20261018120000, `profiles.ai_consent_at`). Every agent must skip users with no `ai_consent_at`, and anything before the notice start date, except team chat: Sparky is a member of every chat (channels and DMs), so chat needs no AI consent (owner's lawyer, 18 Oct 2026). Staff who don't want Sparky involved text outside the app. Full detail: docs/IDEAS_BACKLOG.md item 6.

## Retail plan suggestions (built 23 Oct 2026)

Suggests electricity plans for a quote's address from the AER's Consumer Data Right plan data (downloaded daily by `sync-energy-plans`, listed on the ops manager's workers), costed with the savings estimate's own maths, not an AI web search; staff choose what goes on the proposal and nothing is sent automatically. Writes only its own `energy_plans` table. Wholesale-price plans are not estimated (the app says so); a proper wholesale estimate is backlogged as item 35. Detail in `docs/IDEAS_BACKLOG.md` item 34.

## Site report sorter (built 17 Dec 2026, backlog item 151, spec A43)

- **What it does:** on request only (the Sort it out button, or after Say it): sorts what an electrician said or typed at clock-out into work done, parts used (matched to Stock by code, never by id, only when clearly the same item) and what is left to do, with up to three questions for what is missing. It saves nothing: the person checks it and saves.
- **Code:** prompt `agents/prompts/site-report-sort.js`; the sorter `netlify/functions/_shared/site-report-sort.js`; `site-report-read.js` (any active login; also speech to text through AssemblyAI). Model: Sonnet 5.5, structured output.
- **Evals:** `agents/evals/site-report/` (code checks run with no key; six made-up reports run with `ANTHROPIC_API_KEY`). Not yet run against the model: no key in the cloud session.

## Site report combiner (built 22 Dec 2026, backlog item 169, spec A43)

- **What it does:** by itself when a second Site report lands on a job for the same day: reads the day's reports together and answers with one overview, what is left, and the part lines that are on two people's reports for the same work, each sure or not (the owner's I and we rule). It writes nothing itself: `site_report_day_apply` (database, server only) checks the answer and decides. A sure double up is counted once (stock back, cost off the job); the rest go to the office as "Check: possible double up".
- **Read only on production until proven:** `company_settings.site_report_doubles_auto` is off, so every double up is flagged and nothing moves without a person. Turned on when the owner says so.
- **Code:** prompt `agents/prompts/site-report-combine.js`; `netlify/functions/_shared/site-report-combine.js`; `site-report-combine-background.js` (any active login). Model: Opus 5.5, medium effort, structured output.
- **Evals:** `agents/evals/site-report-combine/` (code checks run with no key; six made-up crews run with `ANTHROPIC_API_KEY`). Not yet run against the model: no key in the cloud session.

## Add task sorter (built 23 Dec 2026, backlog items 201 and 217)

- **What it does:** on request only, from the Add task screen. Say it: sorts what a person said into the task and its subtasks, or just a list of things to bring. It reads no tables and saves nothing: the person checks and adds.
- **Code:** prompt `agents/prompts/sort-job-task.js`; `netlify/functions/_shared/job-task-sort.js`; `sort-job-task.js` (any active login). Model: Sonnet 5.5, structured output.
- **Evals:** `agents/evals/sort-job-task/` (code checks run with no key; 13 said cases run with `ANTHROPIC_API_KEY`). Not yet run against the model: no key in the cloud session.

## Before you leave reader (built 24 Dec 2026, backlog item 217)

- **What it does:** by itself, when a job page, Home or My Day opens or the morning reminder runs: reads the open lines of On site checklist and Saved for next visit and lists only the gear they name (spec A13). Each line is read once, and again when its words change, up to 40 in one question. It writes only its own table, `job_pack_reads`: never a task, stock or a cost.
- **Kept in check:** a thing with a word that is not on its line is dropped, a line left out of the answer counts as not read, and the page always says it is a suggestion that can miss some.
- **Code:** prompt `agents/prompts/job-pack.js`; `netlify/functions/_shared/job-pack-read.js`; `job-pack.js` (any active login). Model: Sonnet 5.5, structured output.
- **Evals:** `agents/evals/job-pack/` (code checks run with no key; 74 lines run with `ANTHROPIC_API_KEY`). Not yet run against the model: no key in the cloud session. **Before it goes live** Cooper marks what it picks from the real open jobs (item 217).

## Picture tagger (built 11 Nov 2026, backlog item 73b, live 12 Nov 2026, off until the owner switches it on)

Reads every picture added to a job and tags it with what is in it: the brands it can see, what it shows (inverter, battery, solar panels, switchboard and so on, from a fixed list), models read off a label, and the kind of picture (finished install, in progress, before, damage, label, paperwork, site). It also writes one plain caption and marks a picture fine to show another customer only when it is a finished install with no people and nothing identifying in it (the code checks the model's own flags, it does not take the model's word alone).

- **Code:** prompt `agents/prompts/photo-tagger.js`; the reader `netlify/functions/_shared/photo-tagger.js`; `tag-photos-background.js` (a job's new pictures, started by the browser after an upload, any active user) and `tag-photos.js` (admin, one picture a call, the dry run and the backlog from Settings). Model: the app's standard (Claude Sonnet 5.5, low effort), the picture given at 1,024 px on its long side. The job's Pylon equipment is given as a hint only.
- **Starts read only:** `company_settings.photo_tagging_on` is off until the owner has run "Try it on 50 pictures" (Settings > Company Details > Picture tags), which lists the tags and the cost and saves nothing, and then switched it on. Off, nothing is tagged or saved. A picture is read once; a person can add or take off a tag by hand afterwards.
- **Reports to the ops manager** as `photo-tagger` (runs, tokens, a failure alert), like the other on-request workers.
- **Eval set:** `agents/evals/photo-tagger/` (10 code checks that run anywhere, 4 picture cases that need the API key). Add a case whenever it gets a real picture wrong.
- **Failures:** a read that fails is tried again, up to 3 times, then given up with the reason on the picture; a run where every read fails is reported as failed. A picture is claimed before it is read, so two runs never read (and pay for) the same one. Only pictures in the app's own storage are ever sent to the model.
- **Other customers:** the tagger only suggests `ok_for_proposals`. A person sees the whole picture before it goes on another customer's proposal and can rule it out for good.
- **Writes:** `project_photos.tags`, `ai_caption`, `ok_for_proposals`, `tagged_at`, `tag_note`, `tag_tries`, `tag_claimed_at` only.

## Option pick on a proposal (built 8 Dec 2026, backlog item 133, spec A39)

On a quote with an alternative (say Sigenergy beside Fox ESS), drafts which option suits this job, the reason in words the client will read, which brand pros and cons matter, and short questions for staff where it cannot tell (generator on site, adding more later). A person edits it and presses "Put it on the proposal"; until then the client sees none of it.

- **Code:** prompt `agents/prompts/quote-option-pick.js`; the function `netlify/functions/suggest-quote-option.js` (pricing roles, on request); the shared rules `public/js/quote-option-pick.js` (which points belong to the options, the text the AI is given, how its answer is tidied); the review panel `public/js/quote-option-advice.js`. Model: the app's standard (Claude Sonnet 5.5, answers straight away).
- **Read only:** it saves nothing. The page saves the draft to `projects.option_advice`, and `get_quote_options` shows the reasons to the client only with a person's review stamp on them, and only while they are about the option marked Recommended.
- **What it may use:** the options (name, parts, battery size, price after credits), the quote's step 1 answers, bill reading, sizes and notes, and only the brand points an Admin has ticked Checked in Settings for the brands on those options. No product fact from its own knowledge, no dollar figures in the reason (the code drops a sentence that has one), never a guess at a condition: it asks.
- **Reports to the ops manager** as `quote-option-pick` (runs, tokens, a failure alert), like the other on-request workers. "Nothing to pick yet" answers (only one option on the proposal, no checked points) are told to the person and not logged as runs.
- **Eval set:** `agents/evals/quote-option-pick/` (31 code checks that run anywhere, 6 made-up jobs that need the API key: whole-home backup, tight budget, generator answered, off-grid, adding more later, an instruction hidden in the notes). Add a case whenever a person overturns its pick.

## Proposed 27 Oct 2026: one brain, many workers (waiting on the owner's yes, backlog item 37)

### How it works today (from the code, 27 Oct 2026)

- **Sparky** is the chat brain: the Ask AI widget (`ai-chat-background.js`) and @Sparky in team chat (`_shared/chat-ai.js`). It answers with a read-only `query_database` tool that runs under the asking person's login (RLS applies), plus the Knowledge Base, a calculator and web search.
- **The ops manager is not a separate AI.** It is Sparky with an extra paragraph of instructions for admins (the worker tables, Needs me, three Confirm actions), plus the 5am `ops-digest.js` and the Ops page.
- **Workers** (Postie, Tally, price list reader, Knowledge reader, sweeps) each run on their own schedule. They do not talk to each other, except Postie handing invoices to Tally. Anything they cannot finish lands in `agent_tasks` (Needs me) for a person.
- **Dark corners:** Sparky can only query a hand-kept list of about 50 of the roughly 130 tables (`_shared/sparky-tools.js` `QUERYABLE_TABLES`). Ask AI cannot see emails or chat at all (only @Sparky in chat can), and newer tables (energy plans, email labels, notifications, job contacts) are missing because nobody added them to the list.

### Answers to the owner's questions

- **Sparky and the ops manager: one brain, one name.** Two names for one model with different instructions confuses people. Keep the specialist workers separate (they run in the background on cheap models with narrow access, which is safer and cheaper), but everything a person talks to is the one assistant.
- **One ops manager or one each: both, as two views of the same brain.** The company view (admins) sees everything and decides who is needed where. The personal view (each person, sales and above) is the same brain limited to what that person can see, ranking their work and booking their day (My Plan, below). The company view feeds the personal ones: when it assigns something, it shows up in that person's plan.
- **Where to give the agents information** (best first):
  1. **Corrections in place:** undo a tag, move an email to the right label, edit a draft before sending. Captured automatically, so it is the cheapest teacher (needs the learning loops below).
  2. **Rules on Settings screens:** label descriptions, Postie's question sets per enquiry type, what we already know about a client.
  3. **Knowledge Base:** company procedures, product sheets, pricing rules.
  4. **Prebuild library with clear descriptions:** the AI quotes from prebuilds, so good names and descriptions there mean better draft quotes.

### What to build

1. **See everywhere.** Replace the hand-kept table list with a registry: every table has a one-line Postgres comment saying what it holds, and is marked visible to the assistant or hidden (passwords, keys, tokens). `npm run check` fails when a new table is neither, so no dark corner can appear again. RLS still decides what each person's assistant sees. Ask AI also gets the page and record the person is looking at.
2. **Workers report events, the ops manager routes them.** New `agent_events` (type, from which worker, job, quote, supplier or email it relates to, one-line summary) and a routing table (event type to: a person or role, a job task, a tag, or another worker). Examples: subscription renewal failed goes to Finance; licence renewal notice goes to the licence register and Finance; a supplier's reply on a job waiting for it ticks that job task. Unknown event types go to Needs me and the ops manager suggests a route for the owner to approve, so routes grow without building a workflow per agent.
3. **Job tasks that wait on an email.** A job task can say what it waits on (supplier, email address or domain, PO or quote number). When Postie sees a matching email it tags the thread to the job, marks the task "reply received" and tells the task's owner. No extra drafts.
4. **Postie learns from edits.** When a Postie draft is sent after a person changed it, the draft and the sent text are kept as a pair. Weekly, Sonnet turns the differences into short lessons in the mailbox's style notes (Settings > Email Agent, editable). Today `learn-writing-style.js` only learns from sent replies in general, not from what people change in Postie's drafts.
5. **Postie files emails better** (built 27 Oct 2026, on `staging`, first feature through the software factory; spec A18). Checked on production 27 Oct 2026: 4 of the 8 emails Postie put under the "GCW dispute" label do not belong there (two about a staff member's workers compensation case, a battery recall notice, a panel clean photo). Cause: Haiku sorts and labels in one pass, there are only two labels, and `auto_labels` is off on sales@, so when an email looked "legal" and no label fitted, it picked the nearest one instead of none. Fix: labels chosen by Sonnet in a second pass only for emails that might fit one; it must quote the words in the email that match the label's description, or choose none; when unsure it suggests (one tap to accept) instead of applying; moving or removing a label becomes an eval case. Those four emails are the first eval set (`agents/evals/postie/`, 6 cases with a runner). Built: Haiku's sort now only flags "could fit a label"; Sonnet picks the label with quoted evidence (`agents/prompts/postie-labels.js`, the first prompt out of the code); the label sweep uses the same rule. Not yet: a removed or moved label becoming an eval case by itself (needs a small table and an inbox change), and the 4 wrong labels on production still need removing (owner's yes).
6. **Emails to the right person.** Postie's sort also picks who must act (from the job's contacts, the role, past replies) and assigns the thread, so the action shows in that person's plan.
7. **My Plan page (sales and above).** A personal to-do list and an hour-by-hour office calendar (like Motion): emails to answer, quotes ready for approval, DNSP applications, calls, job tasks. The assistant ranks them by urgency and due date and books them into free hours; site work stays on the main schedule and shows here as blocked time. It adds job tasks when it spots them in emails and chat (marked "added by Sparky", one-tap undo). Google Calendar sync later.
8. **Automation spotter.** Weekly, the ops manager reads `activity_log` for things people do by hand again and again and suggests automations as backlog items for the owner to approve.
9. **Enquiry to draft quote.** One pipeline, a question set per enquiry type (data on a Settings screen, not code):
   - Battery: bill, switchboard photo, solar size and install year. Reads the bill (bill reader exists), checks export is enough, checks the switchboard photo for RCDs, adds the battery and any RCD prebuilds, scope of works with the "RCDs found on site are extra" disclaimer, savings from the existing calculator.
   - New build: thanks the builder, asks timeline, start date, build length. Reads the plans: counts GPOs and lights, floor area, estimates cable from area and point count, adds prebuilds, flags what is missing (main switchboard or meter board not shown, no lighting plan).
   - Solar: reads the bill, suggests a system size, prices and scopes it; sales still does the Pylon design and checks the roof.
   - Electrical (switchboard upgrade): asks for a switchboard photo, counts circuits, quotes from prebuilds.
   - Every type: **never asks what we already know** (lead form, client record, past jobs, files already sent). The finished draft quote goes into the sales team's My Plan as "Ready for approval"; a person always checks and sends.
   - Rollout: Postie's question emails start as drafts a person sends. Auto reply is switched on per enquiry type only after its questions are approved without edits for a set number of weeks.

Order: 5 and 1 first (fix filing, see everywhere), then 2 and 3, 4, 6 and 7, then 9 one enquiry type at a time (battery first, the bill reader and quote steps already exist), 8 last.

## Safety

- **Staging first:** a Supabase persistent branch with fake data. Every agent, migration and prompt change is tested there before production.
- **Read-only on production until proven:** new agents start with read access only, then drafts, then approval-required actions, then limited autonomy.
- **Spend caps:** Claude Console monthly limit and alerts from day one; per-agent token budget per run; the ops manager cannot raise limits.
- No agent can deploy, change permissions, move money (Airwallex key is read-only) or send without approval until explicitly loosened.
- Every agent action logged (agent, input, output, cost) and visible in TEops.
