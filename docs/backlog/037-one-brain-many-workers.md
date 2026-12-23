# 37. One brain, many workers: My Plan, event routing, enquiry to draft quote

**Status:** 1 of 9 parts built, 2 partly there. The rest is left for Jasper to continue planning (Cooper, 23 Dec 2026).

**Stage:** planned

**Title until 23 Dec 2026:** One brain, many workers (the title now names only what is left; the live parts are below and in `docs/spec/`)

**By:** Jasper

**Summary:** One brain, many workers: see everywhere, event routing, Postie filing and learning, My Plan, enquiry to draft quote (`docs/AI_AGENTS_PLAN.md`)

**High lead time:** N · **Depends on:** Owner's yes to remove the 4 wrong labels on production; staff notice for per-person email

## What is left (checked against the code 23 Dec 2026, for Cooper)

Numbers are the parts under "What to build" in `docs/AI_AGENTS_PLAN.md`.

- **Built:** 5 (Postie files emails better, spec A18).
- **Partly there through other items:** 6 (a person can assign an email or say "I've got this", and Inbox > Mine and Home > Waiting on us show it; Postie does not pick the person). 7 (Mine, Waiting on us and Needs attention cover the list half of My Plan; there is no office calendar).
- **Not built:** 1 (the assistant still reads a hand-kept list of tables; Ask AI cannot see emails or chat, only @Sparky can), 2 (events and routing), 3 (job tasks that wait on an email), 4 (learning from edited drafts), 8 (automation spotter), 9 (enquiry to draft quote).
- **Money:** the pricing half of 9 is Jasper's on Fable (`CLAUDE.md`, "Two people build"): split it into its own item when 9 is planned.
- Overlaps: item 90 (Sparky knows the page you are on) with 1, item 188 (follow up button) with 6 and 7, item 115 (reads a plan) with 9.

**Suggested order from the walk-through with Cooper (not agreed, for Jasper to weigh):** parts 3 and 6 first (tasks that wait on an email, Postie picking the person), then 4 (learning from edits); leave 7 until Mine and Waiting on us have been used for a while.

**Was headed:** One brain, many workers (planned 27 Oct 2026, waiting on the owner's yes)

Owner's asks (27 Oct 2026): agents that see the whole app, report to one ops manager that routes work (no workflow per agent), job tasks ticked when the awaited email arrives, Postie learning from edited drafts and filing emails properly, emails tagged to jobs, bills and the person who must act, a personal planner page (My Plan) for sales and above, an automation spotter, and enquiries turned into draft quotes for sales to approve. Plan, answers and build order: `docs/AI_AGENTS_PLAN.md` "Proposed 27 Oct 2026".

Touches (whole item, built in phases): `netlify/functions/_shared/email-agent.js`, `_shared/sparky-tools.js`, `_shared/chat-ai.js`, `ai-chat-background.js`, `mailbox-work-background.js`, `learn-writing-style.js`, `ops-digest.js`, `_shared/ops-actions.js`, `public/settings.html`, `public/inbox.html`, new `public/my-plan.html`, new migrations (`agent_events`, routes, table registry, job task waiting-on, draft and sent pairs). Size: large, in phases. Best model: Fable 5.1, effort xhigh for phase 1 (new agents, production email data).
