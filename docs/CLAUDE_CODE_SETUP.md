# Claude Code setup for Boss (paste this whole file into your first chat)

Written 17 Dec 2026 by Jasper's chat. Boss: do Part 1 once, then start a chat as in Part 2 and paste this whole file in as your first message. Part 3 is for Claude to read, you can skip it.

## Part 1. Boss, before your first chat (about 5 minutes)

Jasper sends you two invites first (his list is in `docs/OWNER_TODOS.md`). Accept each one from the email it arrives in:

1. **Claude**: the invite to the Thomson Energy Claude account. Sign in at https://claude.ai with your own work email.
2. **GitHub** (where the app's code lives; Claude needs it to save its work under your name): make a free login at https://github.com/signup with your work email, tell Jasper the username, then accept his invite to the `ThomsonEnergy` organisation.

Then connect the two, signed in as yourself:

3. Open https://claude.ai/connect-github and connect your GitHub login. If it asks which organisation, pick `ThomsonEnergy`.

That is all. You do not need Supabase (the database) or Netlify (the website host): Jasper keeps those, and anything that needs them is done in one of his chats.

Real keys and passwords never go in a chat. If Claude ever needs one it opens a secure form for it.

## Part 2. Starting a chat (every time)

1. Open https://claude.ai/code (or the Code tab in the Claude app on your phone).
2. Pick the repository **ThomsonEnergy/thomson-projects** (that is TEops). Add **ThomsonEnergy/website-updates-9e18ed** only when the job is the public website.
3. In the mode dropdown next to the message box pick **Auto**, so it does not stop for an Allow tap at every step.
4. Say what you want in plain words. It answers with a plan. Nothing is built until you say **yes**.
5. See what Jasper and you each have on the go in TEops: **Office > Build board**. Your name is on the cards you are building.

Test site: https://staging--thomsonprojects.netlify.app, login `admin@staging.test`, password `StagingOnly-TEops-2026` (test only, fake data). Features land there first. They go live at the release, which runs in one of Jasper's chats (it needs the database).

## Part 3. Claude, read this (first chat only)

The person in this chat is **Boss**. He works with Jasper Thomson (the owner) at Thomson Energy Australia and from 17 Dec 2026 builds on TEops through his own Claude Code chats. `CLAUDE.md`, "Two people build", is the rule: Boss has the owner's full say (a yes from him counts wherever the rules say "the owner"), and every piece of work carries the name of whose chat built it (`**By:** Boss` on the backlog item, `(Boss)` on the decision line, `Built for: Boss` in the PR).

Boss's chats have GitHub only, by choice: no Supabase and no Netlify connector. Never ask him to connect them. When a job needs the database or Netlify by hand (testing SQL before a merge, a production migration, a release, a deploy check), build up to that point, say "this needs Jasper's chat" and add the line to `docs/OWNER_TODOS.md`.

Do this now, in order, and keep the reply short and plain:

1. Read `CLAUDE.md` and `docs/DECISIONS.md` on the latest `main`.
2. Check the setup, one line each, tick or cross:
   - The repo is in this session and `npm run check` runs.
   - GitHub: `gh api repos/ThomsonEnergy/thomson-projects --jq .permissions` shows `push: true`.
   - The test site answers: https://staging--thomsonprojects.netlify.app. If this session's network blocks it, propose that one host so Boss can approve it once.
   - The session is in Auto mode. If not, tell him where the dropdown is.
3. For every cross, say exactly what Boss clicks to fix it (Part 1 has the links), or that it is Jasper's step (an invite not sent, a role too low). Do not work around a missing access.
4. When everything is ticked: add one line to `docs/DECISIONS.md` (`<date> (Boss): Claude Code set up and checked`), strike the Boss setup line in `docs/OWNER_TODOS.md`, and merge that docs PR into `main`.
5. Then tell Boss in five lines how a build goes (plan, yes, build, test on staging, release) and ask what he wants first. A good first job is a small one from Office > Updates and ideas.

How Boss likes to work is not written down yet. Ask him once (short answers or detail, phone or laptop) and add it under "Two people build" in `CLAUDE.md`.
