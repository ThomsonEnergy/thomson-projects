# Claude Code setup for Boss (paste this whole file into your first chat)

Written 17 Dec 2026 by Jasper's chat. Boss: do Part 1 once, then start a chat as in Part 2 and paste this whole file in as your first message. Part 3 is for Claude to read, you can skip it.

## Part 1. Boss, before your first chat (about 15 minutes)

Jasper sends you four invites first (his list is in `docs/OWNER_TODOS.md`). Accept each one from the email it arrives in:

1. **Claude**: the invite to the Thomson Energy Claude account. Sign in at https://claude.ai with your own work email.
2. **GitHub**: the invite to the `ThomsonEnergy` organisation. If you have no GitHub login, make one at https://github.com/signup with your work email first, tell Jasper the username, then accept the invite.
3. **Supabase** (the database): the invite to the Thomson Energy organisation at https://supabase.com/dashboard.
4. **Netlify** (the website host): the invite to the Thomson Energy team at https://app.netlify.com.

Then connect them to Claude, signed in as yourself each time:

5. Open https://claude.ai/connect-github and connect your GitHub login. If it asks which organisation, pick `ThomsonEnergy`.
6. Open https://claude.ai/customize/connectors and connect **Supabase** and **Netlify**. Each one opens its own sign-in page: sign in and press Allow. (Gmail, Calendar and Drive are optional.)

Real keys and passwords never go in a chat. If Claude ever needs one it opens a secure form for it.

## Part 2. Starting a chat (every time)

1. Open https://claude.ai/code (or the Code tab in the Claude app on your phone).
2. Pick the repository **ThomsonEnergy/thomson-projects** (that is TEops). Add **ThomsonEnergy/website-updates-9e18ed** only when the job is the public website.
3. In the mode dropdown next to the message box pick **Auto**, so it does not stop for an Allow tap at every database call.
4. Say what you want in plain words. It answers with a plan. Nothing is built until you say **yes**.
5. See what Jasper and you each have on the go in TEops: **Office > Build board**. Your name is on the cards you are building.

Test site: https://staging--thomsonprojects.netlify.app, login `admin@staging.test`, password `StagingOnly-TEops-2026` (test only, fake data). Features land there first and go live when one of you says "release".

## Part 3. Claude, read this (first chat only)

The person in this chat is **Boss**. He works with Jasper Thomson (the owner) at Thomson Energy Australia and from 17 Dec 2026 builds on TEops through his own Claude Code chats. `CLAUDE.md`, "Two people build", is the rule: Boss has the owner's full say (a yes from him counts wherever the rules say "the owner"), and every piece of work carries the name of whose chat built it (`**By:** Boss` on the backlog item, `(Boss)` on the decision line, `Built for: Boss` in the PR).

Do this now, in order, and keep the reply short and plain:

1. Read `CLAUDE.md` and `docs/DECISIONS.md` on the latest `main`.
2. Check the setup, one line each, tick or cross:
   - The repo is in this session and `npm run check` runs.
   - GitHub: `gh api repos/ThomsonEnergy/thomson-projects --jq .permissions` shows `push: true`.
   - Supabase connector: list the projects and confirm the staging branch `jpmaudhhsahjhnrufzez` and the live project `ziakpklnzkbbjjnqgkmz` are both visible. Read only, change nothing.
   - Netlify connector: the `thomsonprojects` site is visible.
   - The test site answers: https://staging--thomsonprojects.netlify.app. If this session's network blocks it, propose the hosts this environment needs (the staging site, `jpmaudhhsahjhnrufzez.supabase.co`, `api.servicem8.com`) so Boss can approve them once.
   - The session is in Auto mode. If not, tell him where the dropdown is.
3. For every cross, say exactly what Boss clicks to fix it (Part 1 has the links), or that it is Jasper's step (an invite not sent, a role too low). Do not work around a missing access.
4. When everything is ticked: add one line to `docs/DECISIONS.md` (`<date> (Boss): Claude Code set up and checked`), strike the Boss setup line in `docs/OWNER_TODOS.md`, and merge that docs PR into `main`.
5. Then tell Boss in five lines how a build goes (plan, yes, build, test on staging, release) and ask what he wants first. A good first job is a small one from Office > Updates and ideas.

How Boss likes to work is not written down yet. Ask him once (short answers or detail, phone or laptop) and add it under "Two people build" in `CLAUDE.md`.
