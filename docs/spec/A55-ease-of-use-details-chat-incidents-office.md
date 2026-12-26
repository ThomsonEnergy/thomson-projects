# A55. Ease of use: own details, chat, incidents and office pages (backlog item 17, built 24 Dec 2026, migration 20270226000000)

The crew
- **Own address and emergency contact:** Settings > My Profile has the home address and emergency contact, filled with what is on file. Boxes that could not be read stay locked, so a blank can never save over a real one. A changed address needs all four parts, a changed contact a name and a phone. Admin and Finance get one bell notification each time (`staff_details`, trigger `trg_notify_staff_details` on `profiles`): who changed what, never the details; quiet during onboarding and when Admin makes the change.
- **One Save on My Profile** (`js/my-details.js`): a bar at the bottom, there only while something is not saved, covers the profile, the address and contact, and the licences. It writes only what changed and never refills a box with something typed and not saved. A photo still saves when it is picked. + Add licence is at the top of the list.
- **An incident's Details save themselves** (`js/incident-details.js`): a second after typing stops or as a box is left, only the boxes that changed, with "Saved 10:42" or "Not saved" and Try again. The signature saves as the finger lifts. An empty incident date, half a date or a job not picked from the list is held back and said so. Form 10 and the packs save Details first. Picking another injured staff member clears the last person's date of birth and address.
- **Incident Delete** is at the bottom of Details, red, hold to delete, with the 5 year WHS line beside it.

Chat and notifications
- **Chat** opens with Loading... straight away, and a late read never draws over another chat. Sparky's Yes, No and Undo say "Tagging..." until done.
- **Message search** (`js/chat-search.js`): 3 or more letters in the Chats search also lists the newest 30 messages and voice notes with all those words, from the person's own chats only (the table's own access rule). A tap opens the chat at that message.
- **Labels:** "# Job" in Chat, "@ Person" on job comments. Chat has no @ button: people type @.
- **Notifications:** a tap opens the page at once and marks it read behind the scenes; the panel shows loading lines, says when it could not load, and has Turn on phone notifications at the top while it is off.

Office
- **Quotes:** a search box (number, name, client) across every tab, `?q=` on the link. "0% invoiced" shows only on approved quotes.
- **Shared licence page:** a darker amber expiry warning (7.09 to 1 on white). A link that is dead, expired or could not load shows our phone (Settings) and sales@ (the address in every email signature, as Settings has no email box), or the website when nothing can be read.
- **Inbox:** a half typed reply is kept on that device per person and conversation for 30 days (`js/inbox-reply-draft.js`), until it is sent, saved as a draft or discarded. Attached files are not kept.
- **Set password** (`js/set-password.js`): a line under the person with the password, Save, then Copy. No pop-ups. Match all staff to Xero shows its result in the page.
- **Ask AI:** one question at a time, so Enter twice sends once.
- **Record a meeting:** the microphone first, then the meeting, so saying no leaves nothing in the list.
- **Job Defaults** is gone from Settings. An old link to it opens My Profile.
