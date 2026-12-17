# 7. SMS and calls via Twilio

**Status:** Planned 25 Nov 2026 in five PRs, waiting on yes and the owner's answers.

**Stage:** waiting on you

**Summary:** SMS and calls via Twilio: texts first on the web (Inbox Texts tab, each text linked to a job), port 0455 with calls still ringing as today, then calls on laptops, then iPhone ringing

**Status in full (as written 3 Dec 2026):** Planned 25 Nov 2026 in five PRs, waiting on yes and the owner's answers (see "Build plan" in item 7)

**High lead time:** Y · **Depends on:** Owner's answers; Telstra port (Twilio bundle approved); the native app (3) only for the last PR

**Goal:** text and call customers from TEops and receive calls and texts in the app, instead of personal phones or the ServiceM8 setup.

**Today:** not built. 0455 415 464 is on Telstra; ServiceM8 only uses it as a Twilio verified caller ID.

**Decision (17 Oct 2026):** no interim phase. The forward-to-mobile and click-to-call bridge is dropped; SMS and calls are built in one go after the native app (item 3), with TEops itself as the phone. Keep using the current setup until then.

**Plan**
1. Own Twilio account and AU regulatory bundle: done 18 Oct 2026 (`docs/EXTERNAL_ACCOUNTS.md`).
2. After the native app ships: build and test on the test number 0468 085 277.
3. Port 0455 415 464 from Telstra to Twilio once tested.

### Outbound
- **SMS button** on clients, jobs, quotes, invoices (J/Q/SI numbers), optional templates ("On my way", quote follow-up).
- **Call button** in the same places. Customer always sees the business number.
- Every text and call logged in the Activity Log (migration 042) against client and job.

### Inbound
- **Texts:** SMS tab in the inbox (beside Sales / Mine), matched by phone number, auto-tagged by the tagger. Push to opted-in staff inside their hours.
- **Calls:** ring all opted-in staff inside their hours; first to answer wins. Caller ID shows customer and open J numbers if known.

### Texts link to jobs like team chat (owner's rule, 25 Nov 2026)
Owner: "1 text message part will show all texts with clients and each text will be linked to a job and only the linked ones will show in jobs eg just like the chat currently works."
- **One place:** the Inbox Texts tab holds every text with every client, one conversation per client (matched on phone number), three panes like team chat (conversations, the texts, the client's jobs, quotes and invoices).
- **Every text carries a job tag,** the same way a chat message does (`chat_set_tag`, Sparky's tagger): a client with one open job is tagged by itself; with more than one, Sparky tags when sure and asks Yes / No when guessing, with Undo; staff can tag or change it; the reply box shows which J number the reply is about.
- **A job shows only its own texts:** the job's Feed tab gets "From texts" beside "From team chat", listing only texts tagged to that J number, with a line saying how many other texts with the client are elsewhere. A reply sent from the job is tagged to it by itself.
- **No job:** a text from a new number or about nothing in particular stays in Texts until tagged (one tap to create a lead).
- Picture of the call screens and the texts screens (example data, nothing built): `docs/mockups/item-7-calls-and-texts.html`, also published as a private artifact for the owner.

### Incoming call screen (owner requirement, 17 Oct 2026)
Staff must see at a glance: (1) it is a work call, (2) which client is calling, (3) that client's jobs, so they have the info ready.
- **Ringing (iPhone lock screen, CallKit):** iOS only allows one line of caller text. Shows "Thomson Energy" as the calling app, plus the client name and their main open J number, e.g. "Jane Smith, J7006". Distinct TEops ringtone. Unknown number: "New caller" plus the number.
- **Ringing (desktop):** a TEops pop-up with the full card below, plus Answer and Decline.
- **Once answered (iPhone and desktop):** TEops opens a call screen with the client card: name, phone, address, and each job (J number, site address, stage, next booking, assigned crew, balance owing), plus open quotes (Q) and unpaid invoices (SI). One tap opens a job. Unknown caller: one tap to create a lead.
- **Matching:** the incoming number is normalised and matched to clients (and leads); the server looks it up before ringing so the details arrive with the push. Several clients sharing a number: show all.

### Ringtones (decided 17 Oct 2026)
- A branded Thomson Energy default plus 4 to 6 alternatives. Each user picks theirs in Settings (calls and texts section); the admin sets the company default.
- iPhone apps cannot use the iPhone's built-in ringtones, so every ringtone is a sound file bundled in the native app (CallKit). Adding one needs an app update.
- Each file under 30 seconds (longer falls back to the iOS default), loops while ringing, small file size. The silent switch and Focus modes still apply.
- Desktop plays the same files in the browser, so both match.
- Sources: branded default made in GarageBand or by a sound designer; alternatives from Pixabay (free for commercial use), Zapsplat or Freesound (CC0 only). Keep a note of each file's source and licence.
- **Nobody available:** voicemail, transcribed, logged, pushed. Optional auto-reply SMS.

### Opt-in and hours (Settings, per user)
- Separate switches: receive calls, receive texts. Both off by default.
- Hours per weekday, Sydney time. Never rung outside them. "Off for the rest of today" toggle on Home.
- Outbound unaffected.
- Admin view: who is opted in, hours, warning if a business-hours slot is uncovered.

### How calls reach the phone
- **In-app softphone** (Twilio Voice SDK): calls go straight out of and ring inside TEops, no personal mobiles. The iPhone app uses CallKit + PushKit so calls ring when locked or closed (item 3); desktop uses the same SDK in the browser.

### Under the hood
- Twilio Messaging + Voice webhooks to Netlify functions (signature-verified). Supabase tables: messages, calls, voicemails, per-user availability (fast RLS, indexed FKs).
- Credentials in Netlify/Supabase env vars only.
- New push notification types (new SMS, missed call) on the existing per-type prefs.
- AI tagging/summaries only for users with an AI start date.

**Dependencies:** native app (item 3); Twilio account + regulatory bundle + port (high lead time).

**Open questions**
- [ ] Record calls? Needs a "may be recorded" message and staff notice coverage.
- [ ] Voicemail and auto-reply wording
- [ ] Ring the assigned job's crew first, then everyone?
- [ ] One business number, or extra numbers?
- [ ] SMS replies: shared thread, or owned by whoever last texted?

### Build plan (planned 25 Nov 2026, waiting on yes; replaces "no interim phase" of 17 Oct if the owner agrees)
Owner, 25 Nov 2026: build the web side first (TEgo opens the live site, so a web page is the app page, no double handling); the number is on Telstra today, texts reach the owner's own phone and calls are forwarded to the ServiceM8 phone so everyone gets them; the cutover has to be smooth with as little down time as possible; a text shows in TEops who sent it, one shared stream per client as the customer sees it, and a signature ("- Jasper") can be switched on or off per message.

**Five PRs, each whole on its own:**
1. **Texts core** (large): tables for conversations and texts, Twilio in and out through signature-checked functions, Inbox Texts tab (three panes), new-text notification, sender's name on every sent text, the Sign tick, quick replies as Settings data, STOP honoured, received photos shown. Built and tested on the test number 0468 085 277, no customer sees anything.
2. **Texts on jobs** (large): job tag on every text (one open job tags itself, else Sparky's tagger with Yes / No and Undo, shared with team chat), "From texts" on the job Feed with a reply box, Text buttons on client, job, quote and invoice, every text in the Activity Log.
3. **Calls on the web** (large): browser phone in TEops on laptops and on a phone while TEops is open on screen, the ringing pop-up and call screen with the client card, Call buttons, voicemail with transcript, who rings and in what hours. Tested on 0468 085 277.
4. **Cutover, texts and calls together** (small build, about a week of waiting on the port): owner, 25 Nov 2026: "Cutover voice and text at the same time as when moving number to twillo it will probably break the sm8 connection", and he is happy for calls to run in the web app. Port 0455 415 464 from Telstra to Twilio; from that morning texts and calls are both in TEops and the ServiceM8 phone is no longer used (so item 111 can cancel ServiceM8 after this). Decided by the owner, 25 Nov 2026 ("happy with that for now while we wait"): a phone browser cannot ring while locked or with TEops in the background, so until PR 5 Twilio also rings each staff mobile as an ordinary phone call at the same moment as the laptops, with a TEops alert naming the client and J number; first to answer wins. Calling out from a mobile: tap Call in TEops, your mobile rings, then it connects to the customer showing 0455. No app to install (Twilio makes no phone app; third-party internet phone apps were looked at and passed over). Built inside PR 3, about half a day; needs each person's mobile number in TEops.
5. **iPhone ringing** (large, needs Apple): CallKit and PushKit in `tego-app/`, ringtones; replaces the ordinary-call ring to mobiles.

**Signature rule (proposed):** TEops always shows who sent a text. The Sign tick sets itself: on for your first text in a conversation or when the last text from us was someone else's, off otherwise; one tap changes it for that message. It adds a new line "- <first name>".

**Cutover checklist (owner steps, before port day):** test whether login codes reach a Twilio number (not confirmed either way, 25 Nov 2026: send one to 0468 085 277 and look in Twilio Console > Monitor > Logs > Messaging), and until that is proven keep every login that texts a code to 0455 (banks, Xero, myGov, Google, Apple, Airwallex, Twilio itself) on another mobile or an authenticator app; texts from a sender that is a name or a short number (codes, alerts) go to an admin-only list, never the shared stream; get the owner's own mobile a new number; have the Telstra account number and exact account name for Twilio's port form; on port morning switch iMessage and FaceTime off for 0455 on the iPhone so iPhone customers' texts arrive as SMS. Old texts stay on the owner's phone.

**Running cost, rough (Twilio list prices in US dollars, 25 Nov 2026, converted at about A$1.54 to US$1, before GST):** number about A$13 a month; with TEgo live a call minute in is about 8 Australian cents, a call minute out to a mobile about 12 cents, a text out about 8 cents per 160 characters, a text in about 1 cent. Owner, 25 Nov 2026: ServiceM8 Phone is $49 a month and "we never go over" its included calls (its Connect Plus plan lists 500 call minutes, 8 cents a minute after), so real use is under 500 call minutes a month. At the full 500 minutes (half in, half out) plus about 200 texts out and 150 in: about A$85 a month with TEgo live, about A$140 before TEgo if every call is taken on a mobile (two paid legs). At 300 minutes: about A$65 and A$100. An earlier guess in this chat of A$345 assumed 2,400 minutes and was far too high. Real counts of minutes and texts still to come from the owner.

**What it replaces (owner, 25 Nov 2026):** ServiceM8 Phone at $49 a month and the Telstra service on 0455 415 464 at $84 a month, $133 together. The owner's use: about 300 call minutes a month and 5 to 10 texts a day. At 300 minutes and 10 texts sent each working day TEops comes to about A$70 a month (number A$13, calls A$31, texts A$25), plus the Apple developer account at A$149 a year, so roughly A$50 to A$60 a month less than today. To check before the port: the Telstra contract end date and any handset repayments, and the cost of a plan for the owner's own mobile if the $84 service is also his personal phone.

**Not in this plan:** automatic texts (review request, booking reminder), sending photos, importing old texts, call recording (decided at PR 4).

**Done means (PRs 1 to 4):** (1) a text to the number shows in Inbox > Texts in seconds with a notification; (2) a reply with Sign ticked arrives ending "- Jasper", and TEops shows the sender either way; (3) a client with two jobs texts, the chip shows the pick or Yes / No, change it, and the text is on that job's Feed and not the other; (4) a reply from the job's Feed arrives and sits in the same conversation tagged to that J number; (5) STOP blocks Send for that number; (6) after the port a call to 0455 rings in TEops with the client card and a text to 0455 lands in TEops, and the ServiceM8 phone stays silent.

Touches: `public/inbox.html` (the Texts button and two tags only), `public/js/supabase-client.js` (badge count), `public/settings.html` (no new inline code: fields added by a new `public/js/settings-texts.js`), new `public/js/inbox-texts.js`, `public/js/job-texts.js`, `public/js/text-button.js`, `public/css/texts.css`, `public/js/feed.js`, new functions `twilio-sms-webhook.js`, `twilio-status-webhook.js`, `send-text.js`, `twilio-voice-webhook.js`, new `_shared/twilio.js` and `_shared/phone.js`, `_shared/chat-ai.js` and `chat-ai-sweep.js` (the tagger shared with texts), `_shared/push.js` kinds, two migrations (texts tables with RLS, notification kinds), later `tego-app/` (PR 5). `project.html` is not edited.

### Pear Telco alternative (looked at 25 Nov 2026, no decision)
Pear Telco (Sydney, hosted phone system "Hosted-X") quoted 3 users, month to month, with a setup fee and a 90 day refund guarantee, and offered to connect it to TEops (client file opens on a call, transcript lands on the file). Quote QP261125 is in the owner's Gmail (25 Nov 2026); prices are not copied here.
- For it: live in weeks, does not wait on the native app or Apple, unlimited calls, somebody else keeps the phones up.
- Against it: the quote has no SMS (half of this item); the TEops link is not scoped or priced; transcripts are a paid add-on ("Aria Scribe"); a fee per user, where this plan rings every opted-in staff member; a second system for staff to live in unless the link is good.
- Ask Pear before deciding: (1) can 0455 415 464, a mobile number, sit on Hosted-X, and can TEops send and receive texts on it; (2) does Hosted-X call a web address of ours when a call rings and ends (caller number, who answered, recording); (3) a fixed price in writing for the TEops link and for transcripts; (4) does their iPhone app ring when the phone is locked; (5) can the number be ported out again; (6) the refund guarantee in writing (the quote says "after 90 days", the email says "90-day").
- If Pear carries the calls, this item shrinks to SMS plus a small "call came in" link, and the 17 Oct "no interim phase" decision is reversed. Owner's call.
