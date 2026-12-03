# 78. AI draft replies sign off twice (bug, found 12 Nov 2026, built the same day, spec A18)

**Summary:** AI draft replies sign off with "Kind regards," and the signature adds it again

**Status when moved to the archive:** Built 12 Nov 2026, bug fix into `main` (spec A18)

**High lead time:** N · **Depends on:** None

**Owner, 12 Nov 2026:** the email draft still signs off with Kind regards, which the signature already says; the Writing style setting was changed to drop it and the drafts still do it.

**Cause:** the draft rule in `netlify/functions/_shared/email-agent.js` says to end every draft with "Kind regards,", and the signature added on sending (`_shared/build-email-signature.js`) starts with "Kind regards," too, so a sent AI draft reads it twice. The Writing style guide is appended after that rule and told it only wins "on wording", so the hard rule stands.

**Fix:** (1) the draft rule becomes: stop after the last answer line, no sign-off, the sender's "Kind regards," name and signature are added on sending (as `_shared/schedule-emails.js` already says). (2) On sending (`_shared/send-recorded-email.js`), a trailing sign-off line ("Kind regards,", "Regards,", "Cheers,", "Thanks,"), on its own or followed by the sender's name, is dropped before the signature goes on: covers drafts already saved, replies typed with a sign-off out of habit, and the Draft reply button. Nothing changes in Settings.

**Done means:** (1) Draft reply on a Priority email ends on the last answer line. (2) Sent, the email in Sent shows one "Kind regards," then the signature. (3) A reply typed by hand ending "Kind regards, Jasper" sends with one "Kind regards".

Touches: `netlify/functions/_shared/email-agent.js`, `netlify/functions/_shared/send-recorded-email.js`, `docs/PROJECT_SPEC.md` A18, `docs/DECISIONS.md`. Overlaps: none. Kind: bug fix into `main`, no migration, no money. Size: small. Test on staging: sales@staging.test, Inbox, Draft reply, Send reply, Sent (the draft step needs the AI key on staging). Simpler: nobody deletes a doubled sign-off before sending. Best model: Sonnet 5.5, effort medium.
