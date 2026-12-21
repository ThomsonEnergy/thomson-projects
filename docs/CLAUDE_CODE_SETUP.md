# Claude Code setup for Cooper (paste this whole file into your first chat)

Written 17 Dec 2026 by Jasper's chat. Cooper: do Part 1 once, then start a chat as in Part 2 and paste this whole file in as your first message. Part 3 is for Claude to read, you can skip it.

## Part 1. Cooper, before your first chat (about 10 minutes)

Jasper sends you three invites first (his list is in `docs/OWNER_TODOS.md`). Accept each one from the email it arrives in:

1. **Claude**: the invite to the Thomson Energy Claude account. Sign in at https://claude.ai with your own work email.
2. **GitHub** (where the app's code lives; Claude needs it to save its work under your name): make a free login at https://github.com/signup with your work email, tell Jasper the username, then accept his emailed invite to the `thomson-projects` repository.
3. **Supabase** (the database): accept the invite and make a login at https://supabase.com/dashboard. You will not need to open it again; Claude uses it in the background.

Then connect them to Claude, signed in as yourself:

4. Open https://claude.ai/connect-github and connect your GitHub login. If it asks which repositories, pick `ThomsonEnergy/thomson-projects`.
5. Open https://claude.ai/customize/connectors, find **Supabase**, press Connect, sign in and press Allow.

That is all. You do not need Netlify (the website host): Jasper keeps that.

Your Claude login is the `sales@` address and your GitHub and Supabase logins are `cooper@`. That is fine: when a Connect button opens GitHub or Supabase, sign in there as `cooper@` (if it opens already signed in as someone else, sign out of that site first).

Real keys and passwords never go in a chat. If Claude ever needs one it opens a secure form for it.

## Part 2. Starting a chat (every time)

1. Open https://claude.ai/code (or the Code tab in the Claude app on your phone).
2. Pick the repository **ThomsonEnergy/thomson-projects** (that is TEops) and the environment **thomson-projects** (made 20 Dec 2026, it can reach the test site and the staging database; Default cannot). Add **ThomsonEnergy/website-updates-9e18ed** only when the job is the public website.
3. In the mode dropdown next to the message box pick **Auto**, so it does not stop for an Allow tap at every database call.
4. Say what you want in plain words. It answers with a plan. Nothing is built until you say **yes**. A yes on a feature moves the plan to **Ready to build** on the Build board; a new chat builds it (tap Copy on its card and paste the line). A bug fix is built right there.
5. See what Jasper and you each have on the go in TEops: **Office > Build board**. Your name is on the cards you are building.
6. The day to day steps from idea to live (plan, yes, build, test, release, bugs, which model): `docs/HOW_WE_BUILD.md`.

Test site: https://staging--thomsonprojects.netlify.app, login `admin@staging.test`, password `StagingOnly-TEops-2026` (test only, fake data). Features land there first and go live when one of you says "release".

## Part 3. Claude, read this (first chat only)

The person in this chat is **Cooper** (Jasper and the crew call him Boss; write Cooper on the work). He works with Jasper Thomson (the owner) at Thomson Energy Australia and from 17 Dec 2026 builds on TEops through his own Claude Code chats. `CLAUDE.md`, "Two people build", is the rule: Cooper has the owner's full say (a yes from him counts wherever the rules say "the owner"), and every piece of work carries the name of whose chat built it (`**By:** Cooper` on the backlog item, `(Cooper)` on the decision line, `Built for: Cooper` in the PR).

Cooper's chats have GitHub and Supabase, and no Netlify connector by choice (never ask him to connect it). They do everything Jasper's chats do on Cooper's yes, production migrations and releases included, with every check in `CLAUDE.md` (plan and yes first, staging first, a backup before money or stock). Confirm a deploy from the ticks GitHub shows on the `main` commit. Only a job that needs the Netlify dashboard itself goes to Jasper: say so and add the line to `docs/OWNER_TODOS.md`.

Do this now, in order, and keep the reply short and plain:

1. Read `CLAUDE.md` and `docs/DECISIONS.md` on the latest `main`.
2. Check the setup, one line each, tick or cross:
   - The repo is in this session and `npm run check` runs.
   - GitHub: `gh api repos/ThomsonEnergy/thomson-projects --jq .permissions` shows `push: true`.
   - Supabase connector: list the projects and confirm the staging branch `jpmaudhhsahjhnrufzez` and the live project `ziakpklnzkbbjjnqgkmz` are both visible, then run `select 1` on staging. Read only, change nothing.
   - The test site answers: https://staging--thomsonprojects.netlify.app. If this session's network blocks it, propose the hosts this environment needs (the staging site and `jpmaudhhsahjhnrufzez.supabase.co`) so Cooper can approve them once.
   - The session is in Auto mode. If not, tell him where the dropdown is.
3. For every cross, say exactly what Cooper clicks to fix it (Part 1 has the links), or that it is Jasper's step (an invite not sent, a role too low). Do not work around a missing access.
4. When everything is ticked: add one line to `docs/DECISIONS.md` (`<date> (Cooper): Claude Code set up and checked`), strike the Cooper setup line in `docs/OWNER_TODOS.md`, and merge that docs PR into `main`.
5. Then tell Cooper in five lines how a build goes (plan, yes, build, test on staging, release) and ask what he wants first. A good first job is a small one from Office > Updates and ideas.

How Cooper likes to work is not written down yet. Ask him once (short answers or detail, phone or laptop) and add it under "Two people build" in `CLAUDE.md`.
