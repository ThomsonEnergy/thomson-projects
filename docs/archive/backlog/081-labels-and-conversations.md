# 81. Labels and conversations: right-click and hold menus, swipe on the phone, merge, delete, Postie learns from every correction (feature, owner's yes 12 Nov 2026, built and LIVE the same day, release PR 417, spec A18)

**Summary:** Labels and conversations: right-click or hold menus, swipe on the phone (Done, Read), merge and delete labels, Postie learns sender rules from every correction, quiet labels finish themselves

**Status when moved to the archive:** LIVE 12 Nov 2026 (release PR 417, spec A18), migration 20261202040000

**High lead time:** N · **Depends on:** None

Built in: `feat/label-menus`.

**Owner, 12 Nov 2026:** Postie's labels (Labels made by Postie, on for jasper@ since 9 Nov: 54 labels on the first sweep, 46 holding one conversation, then 1 or 2 a day) pick up one-email matters worth keeping and others that are not, and some are complete. He wants: right-click a label to merge it into another, delete it, and a dropdown of options; right-click an email in a label to move it to another label; the AI learns from that. Also right-click or hold for Done and Unread in the main inbox, swipe on the phone.

**Plan:**
1. Right-click a label (hold on the phone): Open, Rename, What belongs here, Merge into..., Finished or Reopen, Delete. Merge moves the conversations, joins the two notes, removes the old label here and in Gmail (`merge_label` in `email-actions.js`).
2. Right-click a conversation in any list (hold on the phone): Move to label..., Remove from this label, I've got this, Done, Read or Unread, Tag to a job. Hover buttons stay on the laptop.
2a. Phone swipes like Gmail and Outlook: swipe left on a row for Done (slides out), swipe right for Read or Unread; a short tug shows the colour and the word before it commits; the edge back swipe untouched.
3. Postie learns a rule per sender from each correction (new table `email_label_rules`: mailbox, sender, label or "no label", who, when, the conversation that taught it), shown in Settings > Email Agent (`public/js/settings-email-rules.js`): move or add label B for a sender, mail from them goes under B with no AI; remove Postie's label or delete a Postie label, that sender gets no label again (a person's own label replaces the rule); merge A into B moves the rules. Each rule keeps the conversation that taught it, for eval cases.
4. A label whose conversations have had no email for 30 days moves to Finished by itself (folded in the sidebar, with a count) and reopens when mail lands.
5. Sidebar: open labels by latest mail, Finished folded.

Done means: (1) right-click "Hakka Hire: invoice", Merge into another label: its conversations move, it leaves the sidebar and Gmail. (2) Right-click a conversation in a label, Move to label...: it moves, and Settings > Email Agent shows "sender -> label". (3) The next email from that sender lands under that label. (4) Delete a Postie-made label: Settings shows "sender: no label", Postie makes none for that sender again. (5) A label quiet for 30 days sits under Finished and comes back when mail lands. (6) Phone: hold opens the same menus. (7) Phone: swipe left marks Done and the row leaves, swipe right flips Read or Unread.

Touches: `public/inbox.html`, `public/settings.html` (one line to load) and `public/js/settings-email-rules.js` (new), `netlify/functions/email-actions.js`, `netlify/functions/_shared/email-agent.js`, `netlify/functions/mailbox-work-background.js`, migration `20261202020000_email_label_rules.sql`, `docs/PROJECT_SPEC.md` A18, `docs/IDEAS_BACKLOG.md`, `docs/DECISIONS.md`. Overlaps: item 80 on `inbox.html` (built first, same chat). Kind: feature into `staging`, migration yes (one new table, same row rules as the section rules), no money, stock or payroll. Size: large. Test on staging: sales@staging.test, Inbox, the seven Done means (the "next email lands under the label" check needs the AI key on staging). Simpler: no edit screen for rename, finish or delete; no repeated correction of the same sender; finished matters leave the sidebar by themselves. Best model: Fable 5.1, effort xhigh.
