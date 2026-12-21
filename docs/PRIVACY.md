# Privacy: what we hold, how long, and what to do when something goes wrong

Written 21 Dec 2026 (backlog item 157). The public policy clients read is the website page `thomsonenergy.com.au/privacy/` (source: `src/pages/privacy.html` in the website repo). This file is the inside view: it must agree with that page. Change one, change the other.

**Privacy contact:** Jasper Thomson, sales@thomsonenergy.com.au, 0455 415 464.

## Where we stand in law (20 Dec 2026)

- Turnover is about $2.8 million, under the $3 million line, so the Privacy Act 1988 does not bind us yet. We follow its 13 principles by choice. It binds us from the year turnover passes $3 million, or when the small business exemption is removed (agreed in principle by the government, not in the Aug 2026 draft bill).
- These bind us now: the Spam Act 2003 (marketing email and texts), the NSW Workplace Surveillance Act 2005 (staff notice), the tax file number rule, the right to sue for a serious invasion of privacy, and the New Energy Tech Consumer Code.
- Check once a year (each July, with the tax return): is turnover over $3 million? If yes, tell a chat: the breach steps below become a legal duty and the policy needs the "decisions made by a computer program" section checked.

## What we hold and where

| Whose | What | Where |
|---|---|---|
| Clients and leads | name, phone, email, site address, power bills, photos of the property, quotes, invoices, signatures, emails | TEops (Supabase, Sydney), Xero, Gmail |
| Referred friends | name, phone, email, who referred them | TEops |
| Staff | contact and emergency details, date of birth, licences, contracts, timesheets, leave, warnings, chat, voice notes, meeting recordings | TEops; pay, tax file number, bank and super in Xero only |
| Anyone hurt on a job | incident reports (injury and treatment details) | TEops |
| Suppliers | contacts, bank details on bills | TEops, Xero |

Not held: card numbers (Airwallex takes payment on its own page), call recordings, location history.

**Who else handles it:** Supabase (database, Sydney), Netlify (the website and app hosting, United States), Anthropic (AI, United States), AssemblyAI (speech to text, United States), Google (Gmail, Maps), Xero (accounts and payroll), Airwallex (payments), Formbay (STC forms), Pylon (solar design), Apple (phone notifications). The public policy names the overseas ones.

## How long we keep things

Proposed 21 Dec 2026, waiting on the owner's yes. Nothing deletes itself yet: this is the rule a clean-up follows.

| Record | Keep for | Why |
|---|---|---|
| Jobs, quotes that became jobs, invoices, payments, supplier bills | 7 years after the job closes | tax and company records |
| Electrical compliance certificates, STC paperwork, photos of the finished install | the life of the system (at least 10 years) | warranty and compliance questions |
| Leads and quotes that never became a job, with their uploads (bills, photos) | 2 years after last contact | no need beyond that |
| Callback requests | 1 year | no need beyond that |
| Staff records (contract, timesheets, leave, pay, warnings, licences) | 7 years after the person leaves | Fair Work record rules |
| Job applicants and new hire links never taken up | 6 months | no need beyond that |
| Incident reports | 7 years (30 years where a hazardous exposure is recorded) | work health and safety, workers compensation |
| Team chat and voice notes | 7 years (tagged to a job: with the job) | business record |
| Meeting audio | 1 year (the written notes stay) | the audio is only needed to check the notes |
| A staff member's own connected Gmail, mail not tagged to a job | removed when they disconnect (already automatic) | it is theirs |
| Backup copies made before a migration (`backups` schema) | 30 days, then dropped | only there to undo a release |
| Website and portal login logs | 90 days (already automatic) | fault finding |

## When someone asks "what do you hold on me?" or "delete me"

Answer within 30 days. No charge.

1. Check it is them: reply to the email or phone number on their record, never to a new address.
2. **A copy:** open the client in TEops (Clients, search the name), and send the client record, their jobs, quotes, invoices and photos. A chat can pull the lot in one go: say "export everything for client <name>".
3. **A fix:** change it on the client card (a job's address or phone: "Change address, phone or email" on the job header).
4. **Delete:** we can remove a lead or a quote that never became a job, their uploads, and marketing contact. We cannot remove invoices, payment records or compliance certificates inside the keep-for times above: say so, and say why. Tell a chat "delete lead <name>" and it will list what goes before anything is removed.
5. **No more offers:** the Unsubscribe link in any offer email does it by itself. By phone: open the client card and tick "No marketing".
6. Staff ask the same way; their pay records stay in Xero for 7 years.
7. Write one line in `docs/DECISIONS.md` (no names: "privacy request answered, client record corrected").

## If details get out (data breach plan)

A breach is any time personal details are lost, sent to the wrong person, or seen by someone who should not: a lost phone or laptop that is logged in, an email with the wrong attachment, a hacked login, a link shared too widely.

**First hour (whoever finds it):**
1. Tell Jasper straight away: 0455 415 464.
2. Stop it: change the password, log the device out (TEops > Team > the person > deactivate; Google account > Security > Your devices > Sign out), recall the email, ask the wrong recipient to delete it and confirm in writing.
3. Do not delete anything that shows what happened.

**First day (Jasper, with a chat):**
4. Write down what got out, whose, how many people, when, and how it was found. A chat can read the TEops logs: say "check for a data breach on <date>".
5. Decide: could this cause serious harm to anyone (money loss, identity theft, safety, embarrassment)? Bank details, tax file numbers, ID documents, injury details and home addresses with "nobody home" information count as serious.

**Within 72 hours if serious harm is likely:**
6. Tell the people affected: what happened, what details, what we have done, what they should do (change a password, watch their bank account). Plain email or a phone call.
7. Tell the Office of the Australian Information Commissioner: oaic.gov.au > Privacy > Notifiable data breaches > Report a data breach. Under $3 million turnover this is a legal duty only where a tax file number is involved; we report anyway.
8. If a login or payment detail is involved, also: the bank (Airwallex and the business bank), Xero (Settings > log out all users, change passwords), and the insurer.

**After:**
9. Fix the cause, write one line in `docs/DECISIONS.md` (no names), and add the lesson here.

## Standing rules

- Real client and staff details never go in the repo: not in docs, bug reports, test data or screenshots. Use J and Q numbers.
- New client page or email: it carries the Privacy link (the shared footer does it).
- New offer email: it goes through the marketing send, which adds Unsubscribe and skips anyone marked "No marketing".
- New outside service that sees personal details: add it to the table above and to the public policy before it goes live.
- New thing AI reads about staff: add it to the surveillance notice and give 14 days' notice first.
