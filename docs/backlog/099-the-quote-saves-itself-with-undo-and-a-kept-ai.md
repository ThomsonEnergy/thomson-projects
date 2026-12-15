# 99. The quote saves itself, with Undo and a kept AI prompt

**Status:** Live 2 Dec 2026 (PR 1 and PR 2).

**Stage:** planned

**Summary:** The quote saves itself: every box on the quote steps saves as you type, Undo back to the last save point, the AI scope prompt is kept and can be re-run

**Status in full (as written 3 Dec 2026):** **Live 2 Dec 2026** (PR 1 and PR 2: every box, stages and prices included, saves itself). Was: PR 1 built 18 Nov 2026, on `staging` (`docs/PROJECT_SPEC.md`, "The quote steps save themselves"); PR 2 (the stage table) waiting on yes to its SQL

**High lead time:** N · **Depends on:** None

**Was headed:** The quote saves itself, with Undo and a kept AI prompt (owner's "Yes build", 18 Nov 2026)

Building in: `claude/awesome-ptolemy-rel6dl` (2 Dec 2026; PRs 526 and 536 on the old branch are replaced). **PR 1 is live. PR 2 built 2 Dec 2026 and on `staging`:** the stage table saves itself through `save_quote_stages` (migration 20261216120000, on staging and production). **Live 2 Dec 2026:** the function is on production (copy of the stage tables in `backup_20261202`) and the page is on `main`. A sent quote saves as typed (owner, 20 Nov 2026). Touches: `public/project.html`, `public/js/quote-autosave.js`, `public/js/stage-order.js`, `supabase/migrations/20261216120000_save_quote_stages.sql`.

What PR 1 does differently from the plan below: `template-questions.js` did not need a change; Undo opens a short list of save points to pick from (it says where each one goes) rather than one fixed target; Clear on the client does not save until another client is picked or typed; a new proposal type takes effect the moment it is picked (after Save pricing when stage rows are unsaved); Save pricing stops with the reason when another box cannot save. An independent review of the build found 8 problems (the worst: a proposal type change froze the page), all fixed and retested before the merge. Tested in a local browser against a made-up database only (the cloud session cannot reach the staging site): the owner's clicks on staging are the real test.

Owner's ask (18 Nov 2026): "a few times I've gone and wrote something in and not ticked save and lost it. When putting text in it should save straight away for everything. Also there should be an undo button that can revert back to the last save point. Also when writing in the prompt for the AI to generate the SOW can we save what I prompted so if I want to change something I can change or add a sentence to my prompt and the AI can regenerate?"

As it stands (from the code): each quote step has its own Save button (`qs0-save` to `qs4-save` in `public/project.html`); nothing typed is kept until it is pressed, and leaving the page gives no warning. Only the bill and savings card saves itself. The AI prompt (`projects.sow_brief`) is only kept when Save scope of works is pressed; pressing Generate does not save it, and the AI's new scope replaces the old one with no way back.

**PR 1 (everything except the pricing stage table):**

1. **Saves itself.** Every box on Quote and client, the pre-quote answers, Site visit, the pricing card's own boxes (deposit, STC and battery credit boxes, Pylon link, payment milestones), the AI prompt, supporting documents, Scope of works and Terms saves about a second after typing stops and when the box is left. Each step shows Saving, then Saved with the time, or Not saved with Try again. The Save buttons on those steps go. Closing or leaving the page with something not yet saved warns first.
2. **A new client** is made when the client name box is left, never from a half-typed name. A quote with no name or no client name says so beside the step and keeps the rest.
3. **Undo.** Each step has Undo, which puts that step back to its last save point and says which one ("Back to 2:14 pm, before the AI wrote the scope"). Save points are made by themselves: when the quote is opened (if anything changed since the last one), just before the AI writes, and just before an Undo (so Undo can itself be undone). The last 10 per quote are kept in the database, so Undo still works after a reload or from the phone.
4. **The AI prompt is kept.** It saves as it is typed and again the moment Generate is pressed. Once a scope exists the button reads Regenerate with AI: change or add a sentence and press it. The scope it replaces becomes a save point, so Undo brings it back.

**PR 2 (the pricing stage table: stage names, descriptions, line items, prices):** the same save-as-you-type and Undo, through one database function that saves all the stages or none (money, so not from the browser in pieces). Until then Save pricing stays on that card, with the leave warning.

New table `quote_save_points` (id, project_id with index, taken_at, taken_by, reason, snapshot jsonb), one policy per action, pricing roles only, migration 20261215000000. New code in `public/js/quote-autosave.js`; the step save code moves out of `project.html` into it (the page gets smaller).

**Done means:** (1) Type in Internal notes, wait two seconds, reload: the text is there, no button pressed. (2) Type in Scope of works and close the tab straight away: the browser warns. (3) Type a prompt, press Generate, change a sentence, press Regenerate with AI: a new scope, and the prompt is still in the box after a reload. (4) Press Undo on Scope of works: the scope from before the AI wrote it is back. (5) Turn the connection off and type: the step says Not saved with Try again, and saves when pressed with the connection back.

Touches: `public/project.html` (the quote steps' save handlers move out, Save buttons removed), `public/js/quote-autosave.js` (new), `public/js/template-questions.js` (a change event from the answers), `supabase/migrations/20261215000000_quote_save_points.sql`; PR 2: `public/project.html` (stage editor save), a second migration (the all-or-nothing stages function).
