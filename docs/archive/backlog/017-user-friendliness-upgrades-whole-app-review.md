# 17. Ease of use: crew details, chat, incidents and office pages

**Status:** Built 24 Dec 2026, on `staging`, waiting for release night (PR 1322). Spec A55.

**Stage:** on staging

**By:** Cooper

**Title until 23 Dec 2026:** User-friendliness upgrades (whole-app review) (the title now names only what is left; the live parts are below and in `docs/spec/`)

**Summary:** User-friendliness upgrades (whole-app review)

## The plan (23 Dec 2026, Cooper)

Of the 47 fixes still to build from deliveries 5 and 6 (numbers and full wording in `docs/UX_REVIEW.md`, its line numbers are from October), checked against the code that day:

- **Fixed since by other work, 10:** 110, 111, 112, 113, 120, 124, 133, 144, 153, 168.
- **Money, item 195 for Jasper, 9:** 114, 115, 116, 117, 118, 119, 127, 138, 145.
- **Leads page, item 168 for Jasper, 2:** 130, 131.
- **Item 196, 10:** 132, 141, 147, 150, 151, 152, 154, 155, 162, 165. They sit on pages Jasper is changing now (items 15 and 157), so they build after his.
- **Here, 16:** 122 (incident half), 129, 142, 143, 148 (Inbox half), 149, 156, 157, 158, 159, 160, 161, 163, 164, 166, 167.

**Cooper's answers (23 Dec 2026):** the office gets a notification when a person changes their own emergency contact or address; the empty Job Defaults tab goes.

### The crew
1. **Own emergency contact and address (160).** My Profile in Settings gains emergency contact name, phone and relationship, and the home address, filled with what is on file (read from `profiles_sensitive_secure`, saved to `profiles`, the same columns onboarding writes). If the details could not be read, those boxes stay locked, so a blank box can never save over a real one. Admin and Finance get a bell notification saying who changed what, never the new details themselves; a tap opens the staff profile.
2. **One Save on My Profile (161).** Save covers the profile, the signature and the licences, and only writes what changed. Save licences goes. It never refills a box with something typed and not saved. Licence boxes stack on a phone. A file upload still saves the way it does now.
3. **Incident form saves itself (122).** A box saves about a second after typing stops and when it is left, only the boxes that changed (so two people on one incident do not undo each other), with "Saved 10:42" or "Not saved, Try again" beside the heading, and a warning before leaving with something unsaved. The Save details button goes. The signature saves when the finger lifts.
4. **Incident Delete moves (163)** out of the row of grey buttons to the bottom of Details, red, hold to delete (`js/hold-confirm.js`, MOTION move 2). The line about keeping WHS records 5 years sits beside it.

### Chat and notifications
5. **Chat answers a tap straight away (157).** A thread opens with Loading... before it is read. Sparky's Yes, No and Undo grey out and say "Tagging..." until done, and come back if it fails.
6. **Search finds messages (166).** With 3 or more letters the Chats search also lists the newest 30 messages and voice notes with those words (who, where, when); a tap opens the chat at that message. Only chats the person is in (the database rule already does this). `%` and `_` typed by a person are treated as plain letters.
7. **Plain labels (167).** The # button reads "# Job" and the @ button "@ Person", on Chat and on job comments. An empty chat reads "No messages yet. Type # to tag a job, @ to mention someone, or tap the mic."
8. **Notifications (158).** A tap opens the page at once and marks it read behind the scenes (sent so it survives the page change). The panel opens with a loading list. "Turn on phone notifications" moves to the top when it is off, and is not shown when it is on.

### Office
9. **Quotes (129).** A search box (quote number, name, client) across all tabs, with `?q=` like the other lists. "0% invoiced" no longer shows on a quote that is not approved. Nothing else about the figures changes.
10. **Shared licence page (142, 143).** The expiry warning is a darker amber that reads on white. A dead or expired link shows our phone and email as links, and so does the "could not load" message (`get-licence-share.js` sends the company phone from Settings and the sales@ address from the email signature, as Settings has no email box, with the error; the page keeps none written in it, and when even that cannot be read it links to the website).
11. **Inbox reply is kept (148).** What is typed in a reply is kept on that device per conversation as it is typed, the way Chat does, and is there on coming back. It clears when the reply is sent, saved as a draft or discarded.
12. **Set a password in the page (149).** Users in Settings: a small panel with a box and Save, then the new password with a Copy button. No pop-ups. Match all shows its result in the page too. (The Push rates result is pay, so it stays with item 195.)
13. **Ask AI (156).** Enter twice sends once. The round button sits clear of the bar at the bottom of an iPhone.
14. **Record a meeting (159).** The microphone is asked for first; a meeting is only made once it is recording. Saying no leaves nothing in the list. The one date in `js/meeting-recorder.js` (Approved on) reads "19 Oct 2026" while it is open, so item 196 does not touch that file.
15. **Job Defaults (164)** goes from Settings, tab and panel. An old link to it opens My Profile.

### Database (one small migration, `20270216000000_staff_details_notice.sql`, number re-checked at build time)
A trigger on `profiles`, no new table, no access rule changes, safe to run twice. It stays quiet during onboarding, and when Admin makes the change for someone.

```sql
create or replace function public.trg_notify_staff_details()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_contact boolean;
  v_address boolean;
  v_what text;
begin
  -- only a person changing their own details, and only once onboarding is done
  if auth.uid() is distinct from new.id or old.onboarding_completed_at is null or new.onboarding_completed_at is null then
    return new;
  end if;
  v_contact := (new.emergency_contact_name, new.emergency_contact_phone, new.emergency_contact_relationship)
    is distinct from (old.emergency_contact_name, old.emergency_contact_phone, old.emergency_contact_relationship);
  v_address := (new.residential_address, new.residential_suburb, new.residential_state, new.residential_postcode)
    is distinct from (old.residential_address, old.residential_suburb, old.residential_state, old.residential_postcode);
  if not (v_contact or v_address) then return new; end if;
  v_what := case when v_contact and v_address then 'emergency contact and address'
                 when v_contact then 'emergency contact' else 'address' end;
  for r in select id from profiles where active and role in ('admin', 'finance') loop
    perform create_notification(
      r.id, 'staff_details',
      coalesce(new.full_name, 'A staff member') || ' changed their ' || v_what,
      case when v_address then 'Tap to see it. Xero does not get a new address by itself.' else 'Tap to see it.' end,
      '/staff.html?id=' || new.id,
      new.id,
      'staff_details:' || new.id || ':' || v_what || ':' || sydney_today());
  end loop;
  return new;
end $$;
revoke execute on function public.trg_notify_staff_details() from public, anon, authenticated;

drop trigger if exists trg_notify_staff_details on public.profiles;
create trigger trg_notify_staff_details
  after update of emergency_contact_name, emergency_contact_phone, emergency_contact_relationship,
    residential_address, residential_suburb, residential_state, residential_postcode
  on public.profiles
  for each row execute function public.trg_notify_staff_details();
```

Run on staging on 23 Dec 2026 inside a test that was rolled back: quiet during onboarding and for a change made by Admin, one notification each to Admin and Finance for a change of their own.

### Code
`settings.html` takes no new inline code and may only get smaller: the My Profile and licences save, and the set password panel, move out of it into two new files, `public/js/my-details.js` and `public/js/set-password.js`. New `public/js/incident-details.js` holds the Details tab, moved out of `incident.html`. New `public/js/chat-search.js` holds the message search. `js/profile-tiles.js` (phone tiles, item 193) reads the same boxes by id, so the ids stay.

**Done means**
1. As `sales@staging.test` (the staff test login has not finished onboarding, and the notice is quiet until then), Settings, My Profile: change the emergency contact phone and a licence number, tap Save once. Both are there after a reload, and Admin's bell says who changed their emergency contact, without the number.
2. On an incident, type in Description, wait for "Saved", reload: the words are there and there is no Save details button. Delete is at the bottom of Details and needs a hold.
3. In Chat, search a word from an old message: it is listed under Messages, and a tap opens the chat at that message.
4. In Inbox, type half a reply, open another email, come back: the half reply is still there.
5. On Quotes, type a client's name in the search box: only their quotes show, whichever tab they are in.
6. On Meetings, tap Record and refuse the microphone: no new meeting in the list. In Settings, setting a password shows it in the page with a Copy button, and Job Defaults is gone.

Touches: `public/settings.html`, `public/js/supabase-client.js`, `public/css/style.css`, `public/incident.html`, `public/quotes.html`, `public/share-licences.html`, `public/meetings.html`, `public/inbox.html`, `public/chat.html`, `public/js/chat.js`, `public/js/feed.js`, `public/js/notifications.js`, `public/js/meeting-recorder.js`, `public/js/profile-tiles.js`, `netlify/functions/get-licence-share.js`, new `public/js/my-details.js`, new `public/js/set-password.js`, new `public/js/incident-details.js`, new `public/js/chat-search.js`, migration `20270216000000_staff_details_notice.sql`

Overlaps: nothing being built changes the same parts. PR 1158 (item 15, Jasper) bumps one `?v=` line on most pages and adds a button to the Users list in `settings.html`: merge `staging` in before the PR. Plans on the same pages, not started: 74 (quotes), 168 (quotes, Jasper), 7 and 188 (inbox), 90 (chat), 3 (notifications).

Kind: feature into `staging`; migration yes (one trigger, above); money, stock, RLS or payroll: no.

Size: medium, 2 to 3 hours of chat build time, one PR.

Test on staging: the staff login, then the admin login (`docs/STAGING.md`), and the six checks above. No outside keys needed.

Simpler: nobody asks the office to change a next of kin number, presses two Saves, remembers to save an incident, retypes a lost reply or scrolls back through a chat to find a photo. No new switch, except one line in the notification choices for Admin and Finance, on by default. Save on My Profile stays a button because it tells the office: saving half a phone number by itself would send a wrong notice.

Best model: Opus 5.5, effort high, because the causes are all known and the one database part is a single trigger, already written.

**Status in full (as written 3 Dec 2026):** Owner said build all 168 in six deliveries; deliveries 1 to 4 (items 1 to 109) LIVE 19 to 20 Oct 2026, next delivery 5 (`docs/UX_REVIEW.md`)

**High lead time:** N · **Depends on:** None

**Was headed:** User-friendliness upgrades (whole-app review, 19 Oct 2026)

**Status:** owner said yes to building all 168 (19 Oct 2026). Deliveries 1 to 4 (items 1 to 109) LIVE 19 to 20 Oct 2026; next is delivery 5 (items 110 to 146 less the PO items moved to `docs/PO_REVIEW.md`). Waiting with the next migration: `email_label_counts(p_mailbox)` grouped label counts for the Inbox (UX 107, SQL in the delivery 4 PR). Full list with file and line references in `docs/UX_REVIEW.md` (168 items in 10 themes, 125 of them small effort, re-checked after main's 19 Oct fixes). Quote item numbers to pick, for example "UX 1, 2 and 6".

**Do first (top ten, best first):**
62. Inputs are 14px so iPhones zoom on every tap
93. Every page blocks on an unpinned CDN copy of supabase-js
2. My Day shows Clock in before it knows you are clocked in
31. Site address and client phone never shown on the job page
33. Word, Excel and knowledge files do not open on iPhone (window.open after await)
19. CCEW and Installed equipment cards are hidden on the day the job is finished
49. Save buttons stay live while saving, double taps make duplicates
35. Site photo upload: no count, a failure loses the batch
123. Invoices list has no unpaid filter or search
5. Field staff cannot report an incident from site

**Delivery plan (agreed 19 Oct 2026):** build all 168, in about six deliveries by theme so each lands and gets tested on its own: (1) the top ten plus the shared pieces later items reuse; (2) items 1 to 30 (clock in, My Day, schedule, tasks, finishing a job); (3) 31 to 82 (job page, feedback and saving, phone layout); (4) 83 to 109 (navigation, speed); (5) 110 to 146 (invoicing and Xero, office and public pages); (6) 147 to 168 (login, chat, inbox, settings, HR). Delivery 1 LIVE 19 Oct 2026 (migration 20261104000000_report_incident.sql for item 5). Next: delivery 2, plan then owner's yes.

**Follow-up from delivery 2 (LIVE 20 Oct 2026, migration 20261106000000):** `book_back_after_clockout(p_project_id, p_date)` security definer function so Staff-role tradies can be booked back on a job they clocked out of today; checks the caller clocked out of that job today (Sydney), skips if already booked that day, inserts 07:00 to 15:00. Client calls it instead of the direct insert.

**PO items handed over (20 Oct 2026):** UX items 101, 121, 125, 126, 128, 134, 135, 136, 137, 139, 140, 146 (POs, supplier bills, stock, price lists) are built with the PO fix plan in `docs/PO_REVIEW.md` by the laptop chat, not in UX deliveries 4 to 6.

**Menu layout (agreed with the owner 20 Oct 2026, first part of delivery 4, UX 83, 84, 87, 91):** Pipeline becomes a top bar icon like Schedule, Settings, Chat and the bell. The menu has four groups, each opening its pages; every page shows its icon. **Sales:** Leads, Quotes, Jobs (renamed from Projects), Invoices, Clients, Reviews, Inbox, STCs, Customer equipment (renamed from Assets). **Purchases:** Purchase Orders, Stock, Vehicles (renamed from Fleet), Suppliers, Tech Support (name unchanged: suppliers' and manufacturers' tech support numbers), Emailed bills, Bill checks, Price lists, Prebuilds, Tools (when built). **Team:** My Day, Schedule, Tasks, Timesheets, Chat, Meetings, Knowledge, Documents, Incidents, Team. **Office:** Overheads, Ops manager, Updates and ideas (renamed from Bugs & Updates), DNSP, Logs, Settings. Roles still hide what they cannot use; stars and Home tiles stay. LIVE 20 Oct 2026 (delivery 4).

**Themes (item numbers in docs/UX_REVIEW.md):**
- Clock in, My Day, schedule, timesheets and tasks: items 1 to 18
- Finishing a job on site: CCEW and installed equipment: items 19 to 30
- Job page: items 31 to 48
- Feedback and saving: items 49 to 61
- Phone layout, tap targets, forms and keyboards: items 62 to 82
- Navigation and findability: items 83 to 92
- Speed: items 93 to 109
- Invoicing, Xero and payroll: items 110 to 119
- Office and public pages: quotes, leads, clients, POs, stock, price lists, STCs, assets and licences: items 120 to 146
- Login, policy update, Chat, Inbox, Settings and HR: items 147 to 168
