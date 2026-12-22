# 188. Follow up button in Mine: the chase is written for you

**Status:** Built 23 Dec 2026 as part of item 177, held back (Cooper) until its wording is tested. Needs an AI key on the staging site.

**Stage:** waiting on you
**By:** Cooper

**What it is:** point 9 of item 177 (`docs/archive/backlog/177-mine-shows-conversations-not-notices.md`). A Follow up button on each Follow up row in Inbox > Mine opens the conversation with a two or three line chase in the reply box, to check and Send. Nothing sends by itself.

**Where the finished code is:** commit `2fde1214` (reachable from `staging`), taken out again in the commit after it. Bring it back from there rather than writing it again:
- `agents/prompts/postie-drafts.js` (`chasePrompt`; the reply prompt is the live one, word for word), `draftTarget`, `draftTranscript` and `writeDraft` in `_shared/email-agent.js`, and `email-actions.js` refusing a draft only when there is nobody outside Thomson Energy to write to.
- Who it goes to: the To and Cc of our own newest email to somebody outside, never a workmate or supplier it was forwarded to; for a chase the AI only reads the emails that person was part of.
- `inbox.html`: the button, one wait at a time (`S.drafting`), the To and cc line on a draft, and the draft's Cc kept on Save and Send (today a reply sent from the box drops it).
- `agents/evals/postie/`: `check-chase.js`, 4 chase cases, 15 more code checks.

**Left to do:** an Anthropic key on the staging site (Settings > Dev Mode > API Keys), then run every case in `agents/evals/postie/` and press Follow up on the 5 test conversations there (Test Sales, Inbox > Mine), judged by `check-chase.js`.

**Done means:**
- Tap Follow up on a client who has never written back: a short chase to that client is in the reply box, and nothing has been sent.
- An open draft is opened, never a second one made.
- Words already typed in the reply box are asked about, never wiped.
- Every case in `agents/evals/postie/` passes.

Touches: `inbox.html`, `js/inbox-mine.js`, `agents/prompts/postie-drafts.js`, `netlify/functions/email-actions.js`, `netlify/functions/draft-reply-background.js`, `netlify/functions/_shared/email-agent.js`, `agents/evals/postie/cases.json`, `agents/evals/postie/run.js`.

Kind: feature into `staging`; no migration; no money, stock, RLS or payroll.

Size: small, under an hour, one PR (the code is written).

Test on staging: sales@staging.test, Inbox > Mine, Follow up.

Simpler: nobody writes the chase from scratch. Send stays a person's tap because it goes to a client.

Best model: Opus 5.5, effort high, because the code exists and the work is testing an AI prompt.
