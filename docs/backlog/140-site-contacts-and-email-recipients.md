# 140. Who gets each email follows the client card (site contacts, CC on quotes and invoices)

**Status:** Building in `claude/beautiful-lovelace-6pxy42` (owner's yes 15 Dec 2026). Also covers Cooper's Bugs & Updates report "change booking email address" (13 Dec 2026).

**Why (owner, 14 Dec 2026):** one client, several sites, different people. Zask: Steve (general manager, pays the invoices) gets quotes and invoices on every site and bookings at Wollumbin St and Brisbane St. Matt Macaffe (their builder, runs the Red Shed project) is copied on Red Shed quotes and invoices and is the only one told about Red Shed bookings. Set it once on the client card, every job fills itself in.

**Plan**
1. **Client card.** Each saved contact gets two ticks: Quotes & invoices, Bookings. Each saved site can override: "Bookings go to" (replaces the client's bookings people for that site) and "Also copy on quotes & invoices" (adds a CC).
2. **Job Contacts tab fills itself in** (database function `fill_job_contacts`): client rows from the card with their two ticks; Thomson sales manager = who wrote the quote; Thomson site manager = the most senior person booked (site rank), else the most senior who clocked in. Filled rows carry an "auto" tag and follow the card and the bookings; a row a person edits or adds is never overwritten. Runs when a job is made from a quote, when its site changes, on every booking change and when the Contacts tab opens.
3. **Every client email starts with the right people.** Quotes, variations and invoices: To the Quotes & invoices people, CC the site's extra. Booking, move, cancel and pick-a-time: tickboxes for everyone on the job with an email, the Bookings people ticked; tick more, swap, or type any address (several, comma separated). A typed address is added to the job's Contacts tab by itself; "Save to client" puts a regular on the card.
4. Nothing ticked anywhere: works as today (the client email on the job).

**Done means**
1. Zask card: Steve ticked for both; Red Shed: Bookings go to Matt, Also copy Matt.
2. New job at Red Shed: Contacts shows Steve and Matt (auto); Email client booking ticks Matt only.
3. Same job's quote email: To Steve, CC Matt.
4. Job at Wollumbin St: booking and invoice to Steve only.
5. Type a new address in a booking email and send: it is on the job's Contacts tab after.

Touches: `project.html` (To line on the quote and extension emails only), `supabase-client.js` (variation email To line), `clients.html`, `public/js/job-contacts.js`, `public/js/job-schedule.js`, `public/js/invoice-actions.js`, `public/js/email-recipients.js` (new), `netlify/functions/_shared/schedule-emails.js`, `netlify/functions/schedule-client.js`, `netlify/functions/_shared/create-job-from-quote.js`, migration `20270111000000_email_recipients.sql`.
