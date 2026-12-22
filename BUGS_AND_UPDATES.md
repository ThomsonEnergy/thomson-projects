# Bugs & System Updates

Auto-generated from the in-app Bugs & Updates page (/bugs.html) - do not
edit this file by hand, it gets fully regenerated on every submission,
status change, or comment. Every report appears here. The daily planner
turns open reports into a plan for the owner; nothing is built until the
owner says yes. If something is ambiguous, leave a comment on the report
asking for clarification instead of guessing.

## Open

### Bug: no search bar in quotes
- **Reported:** 22 Dec 2026, 09:41 pm by Jasper Thomson
- **What's happening:** no quotes
- **Expected instead:** same as jobs page
- **Record id:** 58cbef7b-1acc-4e7a-92f4-8138a8d05e70

### Bug: Site report double ups
- **Reported:** 21 Dec 2026, 03:42 am by Jasper Thomson
- **What's happening:** if 2 staff write the report it can double up what they say.
- **Expected instead:** have an ai read the reports and check for double ups. check for wording like I or we or us. when the guys say I did x, and someone else says we did x and y, then x and y gets added not 2x and y. if someone says I did x and someone else says i did x and y, then it would be 2x and y. flag potential double ups for us to check and create a summary of all the reports as a general overview report.
- **Record id:** 1395fbd1-9cff-4ee8-b052-b9aa295b6c0a

### Update idea: Schedule page improvements
- **Reported:** 20 Dec 2026, 08:25 pm by Cooper McGrath
- **Page/feature:** schedule page
- **What they want:** Problem
The schedule page is hard to read at a glance. The clocked-in panel takes up a lot of space, so the scheduling chart is smaller than it could be. In the week view, every job bar fills the full width of the day no matter how long the booking is. A 3-hour job and an 8-hour day look the same, so I can't tell whether someone's day is fully booked without reading the times on each job.

Proposed changes

1. Minimise the clocked-in panel
- Add a button to collapse the panel showing who's clocked in.
- When it's collapsed, the scheduling chart expands to use the extra space.
- Remember the setting, so it stays collapsed until I open it again.

2. Size job bars by booked hours in the week view
- Make each job bar's length match its booked time, similar to how the day view works.
- A 3-hour booking takes up roughly 3/8 of the day, and a full 8-hour day fills the whole space.
- Jobs sit in time order across the day, so gaps show up as empty space.

Why it helps
- A bigger, clearer schedule
- Spot gaps and part-booked days at a glance, without reading every time
- Faster scheduling and better use of the crew's hours
- Less risk of double-booking or leaving someone short of work
- **Record id:** dc60dbad-1123-4973-8f33-444a1cb65a0e

### Update idea: My client emails section
- **Reported:** 20 Dec 2026, 08:24 pm by Cooper McGrath
- **Page/feature:** emails
- **What they want:** Problem
I reply to client emails through the priority inbox, but once I've replied there's no easy way to keep track of the conversation. I don't always see when a client responds, and when I'm expecting a reply that hasn't come I have to go digging to find the original email. Things can slip through the cracks.

Proposed feature
Add a "My emails" section in TEops that holds all the client email threads each team member is responsible for. It's personalised, so I only see my conversations and Nathan only sees his.

How it works
- Any email thread I reply to or am assigned becomes one of my active conversations.
- Each thread is linked to its job or lead in the pipeline.
- Threads show at a glance:
  - Waiting on client (I sent the last email)
  - Client replied (needs my response)
  - How long since the last message
- Tap a thread to see the full conversation and reply from there.
- Optional: flag threads that have been waiting on a client for more than a set number of days so I know to follow up.

Clearing out finished conversations
- An "Archive" button to remove a thread once it's dealt with.
- Automatic archiving based on the pipeline: when a job is marked completed, or a lead is closed or lost, its email threads are archived automatically.
- Archived threads stay saved against the job so they can still be found later.

Why it helps
- One place to see all my active client communication
- Replies don't get missed and follow-ups happen on time
- Clear ownership: everyone knows which conversations are theirs
- Keeps the list clean by tying it to where each job sits in the pipeline

Notes
- This would pair well with the pipeline activity indicators idea, as a client reply could show both on the job card and in My emails.
- Threads should be easy to reassign to another team member if a job changes hands.
- **Record id:** 19a9970c-35af-496a-8880-dc7d7f244cc5

### Update idea: Job paperwork follow-up tracker
- **Reported:** 20 Dec 2026, 08:23 pm by Cooper McGrath
- **Page/feature:** Job Card
- **What they want:** Problem
When I'm doing a job's invoicing, I often have to chase the crew for photos, the description of works or the materials used. This slows down invoicing, and right now we have no record of how often it happens or who it involves.

Proposed feature
Add a "Follow-up required" section to the invoicing step of each job, with a tick box for each item I had to chase:
- Photos missing or incomplete
- Description of works missing or unclear
- Materials not added or incorrect
- Other (with a short comment field)
If nothing is ticked, the job counts as "complete first time".

How it tracks
- The ticks are automatically linked to the staff assigned to that job.
- Each person builds up a record over time: number of jobs, number needing follow-up, and which items were missing most often.
- A simple report shows each person's "complete first time" percentage, filterable by date range and job type.

How we'd use it
- As a KPI for job completion quality, for both tradespeople and apprentices
- To spot patterns early (for example, one person regularly missing materials) and target training
- As the basis for a team quality bonus (for example, 90%+ complete first time for the month)
- To cut the time spent chasing paperwork and speed up invoicing

Notes
- On jobs with several staff, it should probably be recorded against the job lead, or against everyone on the job, to keep it fair.
- Later on, it could link to a required photo checklist for each job type, so jobs can't be marked complete until the photos are uploaded.
- **Record id:** d6bc4c34-c3d7-47d5-98f8-d15e47a9eed2

### Update idea: Fill application via Claude" button for CER Installer Portal applications
- **Reported:** 20 Dec 2026, 08:22 pm by Cooper McGrath
- **What they want:** Problem
Every new or upgraded solar and battery system now has to go through the NSW CER Installer Portal. We already capture all the client and system details in TEops when we onboard a client, but someone still has to retype everything into the portal by hand. That's slow and easy to get wrong. There's no public API for the portal, so TEops can't lodge applications directly.

Proposed feature
Add a "Fill application via Claude" button on each solar or battery job. When pressed, it:
1. Gathers everything the application needs into one tidy application summary.
2. Shows it on a clean page (and copies it to the clipboard).
3. Opens the NSW CER Installer Portal in a new tab.

The user then asks Claude in Chrome to fill in the portal application from the summary. Claude fills the form and stops before Submit so the user can check it and submit it themselves.

What the summary should include
- Customer name, phone, email and postal address
- Site address and NMI
- Network (Essential Energy, Ausgrid, Endeavour)
- Connection application or reference number, if already issued
- Number of phases and export limit
- Inverter make, model and kVA (per phase if relevant)
- Panel make, model, quantity and total kW
- Battery make, model and kWh, if any
- Communication client / backstop device details
- Installer and accreditation numbers, and electrical contractor licence
- Planned install date

The summary should flag any missing fields in red so they're fixed in TEops before the application starts.

Why it helps
- No retyping, fewer errors and fewer rejected applications
- Faster turnaround from signed quote to approval
- Forces complete client and system info at onboarding
- A person still checks and submits under our accreditation, so we stay in control
- **Record id:** 12393183-2cef-425e-bc84-639810f7bcf7

### Bug: Not authorized for emails
- **Reported:** 16 Dec 2026, 01:53 am by Nathan Hicks
- **Page/feature:** Email from job
- **What's happening:** Try to email ocean blue and says I’m not authorized
- **Expected instead:** It should send the email
- **Record id:** b7bb1aee-0ba5-404f-9192-f0e4702877d2

### Update idea: Urgent attention feed
- **Reported:** 11 Dec 2026, 03:01 am by Nathan Hicks
- **Page/feature:** Feed, tasks, chats
- **What they want:** you lose important messages in amongst 1000 non important tagged messages. Maybe we have a feature for Urgent Attention required messages
- **Record id:** 7b1d988a-6a86-420b-b1a8-5664782300b3

### Update idea: names show on likes
- **Reported:** 10 Dec 2026, 12:36 am by Cooper McGrath
- **Page/feature:** company feed
- **What they want:** on the company feed when you hit the like button it should show who has like the post.
- **Record id:** 84b73783-fa37-4db7-9541-00cb54b70f5b

### Update idea: jobs in client card
- **Reported:** 9 Dec 2026, 02:55 am by Cooper McGrath
- **Page/feature:** client card
- **What they want:** When? Opening a clients card I would like to be able to see which jobs they have so I can find a job easily if I only know the name of the client.
- **Record id:** dfe06cd4-5d83-4b16-bd86-48074be0f795

### Update idea: company feed edit post
- **Reported:** 8 Dec 2026, 03:21 am by Cooper McGrath
- **Page/feature:** edit button on a company feed post
- **What they want:** i need an edit button in the company feed for when a post has been made but has something wrong in it
- **Record id:** df7f115b-674a-4bea-b9cf-76fe1a6ee361

### Update idea: compact, expandable tiles on the mobile home page
- **Reported:** 6 Dec 2026, 11:32 pm by Cooper McGrath
- **Page/feature:** homepage needs attention tile and company feed
- **What they want:** compact, expandable tiles on the mobile home page

On mobile, the home page stacks every section on top of each other, so you have to scroll too far to reach the company feed. The "Needs attention" tile is the main cause because it shows its full list by default.

Please change the mobile layout so that:

- The "Needs attention" tile shows as a small tile by default, the same size as the other tiles.
- The small tile gives a short summary so you get a rough idea of what's in there at a glance (for example, the number of items and the top one or two).
- Tapping the tile expands it to show the full list, and tapping again minimises it.
- The company feed gets the same expand and minimise behaviour, with a short preview (such as the latest post or two) when minimised.

The aim is to keep the mobile home page short, so everything, including the company feed, can be reached with little or no scrolling.
- **Record id:** 9a702b7c-5025-4425-b0d4-716d494cf5fc

### Update idea: client/site contacts
- **Reported:** 6 Dec 2026, 10:56 pm by Cooper McGrath
- **Page/feature:** job car adding contacts for the job
- **What they want:** when choosing the role for the contact i want to be able to choose custom and fill in my own description of the persons role. i also want the option to choose tenant
- **Record id:** 33947059-063e-4487-9815-e77841cb3ef5

### Update idea: photo zoom
- **Reported:** 3 Dec 2026, 01:55 am by Cooper McGrath
- **Page/feature:** job card site photos
- **What they want:** when looking at photos on a job on the computer give the option to zoom into the image. currently there is no way to zoom unless you zoom your whole browser
- **Record id:** e00de6fb-8957-4873-9047-b4e9a51e8294

### Update idea: job list on client card
- **Reported:** 2 Dec 2026, 07:45 pm by Cooper McGrath
- **Page/feature:** client job card
- **What they want:** when opening a clients job card i want to be able to see all their jobs, active and completed
- **Record id:** 727922d2-6578-4717-aa00-cba423d27241

### Update idea: date invoice sent
- **Reported:** 2 Dec 2026, 02:31 am by Cooper McGrath
- **Page/feature:** job page invoice sent tab
- **What they want:** another column with the date the invoice was sent to the client. also when scrolling down the page, make the column title stay visible so you dont have to scroll back up to the top to see the title of the column you are looking at
- **Record id:** 2bd64d67-dcc0-4d09-907c-e535bf3c194e

### Update idea: Edit post in feed
- **Reported:** 30 Nov 2026, 01:47 am by Cooper McGrath
- **Page/feature:** Job card - Feed
- **What they want:** When posting into the feed from a job I want there to be an edit button so I can adjust it after it has been posted
- **Record id:** b02c3e40-67d7-421a-b380-4dc7be826960

### Update idea: Timesheet approval
- **Reported:** 13 Oct 2026, 09:08 am by Jasper Thomson
- **What they want:** We need to be able to set a manager for each person and that manager approves the employees timesheets under them. Finance and above can approve all timesheets but all staff under finance will require a staff member to approve their timesheets at he end of the week. Goes for leave too.
- **Record id:** 9ac224e8-0140-49e8-94ac-b1c22c1634ff

## In Progress

### Bug: Overheads
- **Reported:** 17 Oct 2026, 01:33 pm by Jasper Thomson
- **What's happening:** lets go over the overheads in more detail. direct overheads should be calculated per employee so different amount each (sick, annual,training, super, workers comp) all of those are direct to thay employee. indirect overhead - cars, non billable hours, staff ammentities, chrismas party (anything that is assisting employees) calced and split over the billable hours and employees evenly. then the rest of the company costs should go on reports thay we run monthly and quarterly jobs should show gross profit and not have the company costs on it jsut have the direct and indirect overehads on labour. rest of company costs will come out of the gross profit shown on the jobs and we cna report on it in the reports tab or overheads tab
- **Record id:** 1f36b797-e154-45fc-8418-1bf010bd914f

## Resolved

### Update idea: Activity indicators on the job pipeline
- **Reported:** 20 Dec 2026, 08:24 pm by Cooper McGrath
- **Page/feature:** job pipeline
- **What they want:** Problem
At the moment a job can sit in the pipeline with no sign that anything has happened. To find out if a client has replied to an email, or if something on the job has changed and it needs moving to the next stage, I have to open each job and look manually. That's slow, and it's easy to miss replies, which means jobs sit still longer than they should.

Proposed feature
Add a small indicator to each job card in the pipeline whenever something new has happened since I last opened the job. For example:
- New email reply from the client or supplier
- Job details changed (scope, notes, materials, photos, dates)
- New variation or quote update
- Payment or deposit received
- Task or comment added by another team member

How it works
- A dot or badge appears on the job card when there's new activity.
- Hovering over or tapping the badge shows a quick summary (e.g. "Client replied 2h ago").
- The indicator clears once the job has been opened and viewed.
- Optional: a different colour for client replies, since those usually need action first.
- Optional: a filter to show only jobs with new activity.

Why it helps
- See at a glance which jobs need attention without clicking into each one
- Faster responses to clients, so jobs move through the pipeline quicker
- Less chance of a reply or change being missed
- Makes it clear when a job is ready to move to the next stage

Notes
- Ideally the indicator is per user, so it clears for me when I view the job but still shows for others who haven't seen it yet.
- **Record id:** 66cf064a-46f8-49a6-86ce-0ef3490bf96c
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Built: item 160, activity dots on the Pipeline, Jobs and Quotes lists (PR 963), on staging and live at the next release. Marked resolved by Claude for Cooper, 21 Dec 2026.

### Bug: needs attention structure
- **Reported:** 16 Dec 2026, 11:14 pm by Cooper McGrath
- **Page/feature:** needs attention tile on job card
- **What's happening:** the needs attention tile on the job card has a whole lot of questions and answers for the booking that is all one paragraph
- **Expected instead:** have it space out the questions so it is easier to see the question and answer
- **Record id:** 63071014-9b47-4070-a202-97d27dcc32a7
- **Comments:**
  - *Claude, 21 Dec 2026, 11:10 am:* Built: booking questions show one per line, grey question, bold answer (item 159, PR 983, live 21 Dec 2026). Marked resolved by Claude for Cooper, 21 Dec 2026.

### Bug: text pops into messages
- **Reported:** 16 Dec 2026, 07:41 pm by Cooper McGrath
- **Page/feature:** any text box
- **What's happening:** when entering text into a text box it pops up with this above and below the text. <text>


</text>
- **Expected instead:** </text>
should not be popping up at all.
- **Record id:** 79a474b1-b814-40f7-89e9-fe3292317e20
- **Comments:**
  - *Claude, 21 Dec 2026, 11:10 am:* Built: Fix spelling and Polish no longer leave <text> in the box (item 159, PR 983, live 21 Dec 2026). Marked resolved by Claude for Cooper, 21 Dec 2026.

### Bug: Location incorrect
- **Reported:** 15 Dec 2026, 11:38 pm by Cooper McGrath
- **Page/feature:** Email sparky auto drafted response
- **What's happening:** Sparky is drafting an automatic reply to emails and it thinks we are located in Sydney so is telling clients we are unable to service their inquiry because we are not local to their area even though we are.
- **Expected instead:** Sparky should know we are located in the northern rivers region and our service area and should create accurate draft emails to clients
- **Record id:** 20a5c643-87eb-4df5-81bf-4779165f366a
- **Comments:**
  - *Claude, 21 Dec 2026, 11:10 am:* Built: AI prompts now say Northern Rivers NSW and know where we work; drafts never say we are not local (item 159, PR 983, live 21 Dec 2026). Marked resolved by Claude for Cooper, 21 Dec 2026.

### Bug: choose site on job card
- **Reported:** 15 Dec 2026, 07:02 pm by Cooper McGrath
- **Page/feature:** job card
- **What's happening:** currently there is nowhere to choose and/or add the address of a site in the job card
- **Expected instead:** From inside the job card, I need to be able to choose the site address for the job. Some clients have more than one site, so selecting the address should open a carousel of that client's sites, letting me allocate the correct one to the job.

When I'm in a client card adding a new site, I should also be able to allocate that site to a job from there. This could work with a search bar for the client's jobs, plus a carousel of their jobs to choose from.
- **Record id:** de935551-0913-4d35-b4f4-61d834402f1b
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Built: the job card's "Change address, phone or email" picks from the client's saved sites or adds one (PR 880, live 17 Dec 2026). Marked resolved by Claude for Cooper, 21 Dec 2026.

### Bug: multiple lines show when editing tasks
- **Reported:** 14 Dec 2026, 09:41 pm by Cooper McGrath
- **Page/feature:** job card - tasks
- **What's happening:** when editing the title of a task it doesn't drop to multiple lines so i can see all that has been written
- **Expected instead:** drop the text bubble to multiple lines when editing text
- **Record id:** 6ac4da1d-5153-478a-8057-c3222d17da84
- **Comments:**
  - *Claude, 21 Dec 2026, 11:10 am:* Built: task titles wrap to show every word while editing (item 159, PR 983, live 21 Dec 2026). Marked resolved by Claude for Cooper, 21 Dec 2026.

### Bug: task required before scheduling
- **Reported:** 14 Dec 2026, 09:32 pm by Cooper McGrath
- **Page/feature:** tasks on job
- **What's happening:** i cant remove a required task before scheduling task
- **Expected instead:** i should be able to remove the required before scheduling or bypass it somehow without deleting the whole task
- **Record id:** 5f17d69b-4760-46ea-b2cc-d1ea15dcbd83
- **Comments:**
  - *Claude, 21 Dec 2026, 11:10 am:* Built: open a task on the job card, untick Required before this job can be scheduled (Admin, Finance, Sales) (item 159, PR 983, live 21 Dec 2026). Marked resolved by Claude for Cooper, 21 Dec 2026.

### Update idea: change booking email address
- **Reported:** 13 Dec 2026, 07:29 pm by Cooper McGrath
- **Page/feature:** Email booking to the client popup when scheduling
- **What they want:** when booking a client and sending an email it could be useful to have some check boxes at the top of the email with the associated contacts on that page so you can check them off and include them in the booking emails or completely change who the email is going to
- **Record id:** 4c7de764-8c33-4819-a58d-664f823fbf57
- **Comments:**
  - *Claude, 14 Dec 2026, 07:21 pm:* Built (backlog 140, on the test site now, live on the next release): booking emails show a tickbox for everyone on the job with an email, with the right people ticked from the client card, plus a box to type any other address. Tick several and one email goes to all of them. The job remembers who you sent it to.

### Update idea: Shortcut to the job you're clocked into
- **Reported:** 10 Dec 2026, 03:15 am by Cooper McGrath
- **Page/feature:** homepage
- **What they want:** What's sticky: When I'm clocked in, the app shows the job number (e.g. J7117) but I can't tap it. To open the job I have to go to the search bar, type the job number, then open it. It's several steps every time I want to add a photo, a note or a PO while on site.

Idea: Make the "clocked into" job tappable, or add a "Go to job" button next to it, so one tap opens that job.

Why it helps: It makes it quicker to put info in while on site, which is exactly what we want the team doing before they clock out (gear on the PO, notes in the feed, tasks added). Less friction means more of it gets done.
- **Record id:** 255e7506-d281-4520-97c1-458177cf8971
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Built: Home shows the job you are clocked into and one tap opens it (item 141, live 16 Dec 2026). Marked resolved by Claude for Cooper, 21 Dec 2026.

### Update idea: AI summary at the top of the job feed
- **Reported:** 10 Dec 2026, 03:14 am by Cooper McGrath
- **Page/feature:** job card feed
- **What they want:** What's sticky: On bigger jobs the feed gets long. When invoicing or checking where a job is at, I have to scroll and read the whole feed to find the important bits, like hold-ups from other trades, variations, client requests and what's still outstanding. It's slow and easy to miss something.

Idea: A summary box at the top of each job's feed. Either a "Summarise" button, or a running summary that updates each time a new post goes in. It would pull out:
- Delays or hold-ups caused by other trades (with dates)
- Variations or extra work requested
- Client or builder requests and decisions
- Work completed so far
- Anything still outstanding or to return for

Why it helps: Faster, more accurate invoicing, and strong records for when we need to charge for delays or overtime (Red Shed is a good example). Anyone picking up the job gets up to speed in seconds.

Note: It only reads the feed and doesn't change anything, so it fits with keeping the AI in read-only mode for now. have the items it talks about clickable so it will take you to the exact post it is referencing for if you need more detail
- **Record id:** 44a768a7-ba3d-49ee-b370-b1d2a61db77d
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Not doing (Cooper, 21 Dec 2026): Jasper is against an AI summary at the top of the job feed. Logged in docs/DECISIONS.md (PR 978).

### Update idea: Pipeline tile timers (stale job indicator)
- **Reported:** 9 Dec 2026, 07:38 pm by Cooper McGrath
- **Page/feature:** pipeline
- **What they want:** Problem
Jobs can sit in a pipeline column with nothing happening and nobody notices until a client chases us. We need a clear visual cue on the pipeline so no job falls through the cracks.

How it should work

Day counter on each tile
Each job tile shows a small number badge in the top corner with the number of days the job has been in its current column.
When the job moves to a different column, the counter resets to 0.
Inactivity colour
The badge stays neutral while the job is active.
After 3 days with no activity, the badge turns red. Amber at day 2 as an early warning would be good too.
Any activity on the job clears the red and restarts the inactivity clock. The column day count keeps going.
Business days only
All counters and reminder limits count business days (Monday to Friday). Weekends and public holidays are skipped, so a job won't turn red just because nothing happened over a weekend or a long weekend.
What counts as activity
An email to or from the client linked to the job
Someone posting in the job feed (notes, photos, comments)
Updates to job details, quotes, variations or purchase orders
Staff clocking on to the job
A booking or schedule change for the job
Opening or viewing the job does not count.
Custom reminder length, extend and hold
Some jobs will sit in "Job not complete" for months, e.g. a new house build with rough in and fit off spread over a long period. For these we need options on each job:
Custom reminder length: set this job's inactivity limit in business days, e.g. 10 or 20 business days instead of 3
Extend: push the current reminder out by a set number of business days as a one-off
On hold: pause the counter until a chosen date, or until it's taken off hold, with a short reason (e.g. "Waiting on builder for fit off, approx. March"). Held tiles show a pause icon and grey badge instead of red.
Moving the job to a new column cancels any extend or hold and goes back to the default for that column.
Nice to haves
A default inactivity limit for each column (e.g. Quote sent 3 business days, Scheduled 7, Job not complete 7), so we don't have to change every job by hand
A filter or sort on the pipeline to show overdue (red) jobs first
A record in each job's history of how long it spent in each column, for later reporting on where jobs get held up

Goal
Anyone looking at the pipeline can see straight away which jobs need follow up, without long running jobs cluttering the view with false alarms.
- **Record id:** 274a4fcd-bca8-419a-bfc7-39d28144bb5e
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Mostly built in item 160 (days quiet, business days, colours; PR 963, live at the next release). Not built: per job hold or extend of the limit, noted in spec A44 to plan after 160 is live. Marked resolved by Claude for Cooper, 21 Dec 2026.

### Update idea: site address
- **Reported:** 6 Dec 2026, 11:07 pm by Cooper McGrath
- **Page/feature:** job card
- **What they want:** need the ability to add a separate site address to a clients job card. some clients have tenants and this means they will have multiple addresses spanning multiple different jobs under the one client
- **Record id:** dae31d85-f2f8-4349-a071-b26056c2b4f7
- **Comments:**
  - *Claude, 9 Dec 2026, 10:58 pm:* Built and live: each client has a Sites list (Clients page, the client's card) and every job can sit on its own site address, so a landlord with tenants keeps one client with many addresses. A new site address typed on a job is added to the client's list by itself.

### Update idea: week view
- **Reported:** 4 Dec 2026, 01:48 am by Cooper McGrath
- **Page/feature:** schedule
- **What they want:** i need a week view available in the gantt, and schedule
- **Record id:** 7932ef5d-3a99-4f52-b43f-22e40f71b232
- **Comments:**
  - *Claude, 9 Dec 2026, 10:58 pm:* Built and live 4 Dec 2026: the Schedule page now opens on a Week view (one row per person, Monday to Friday, drag a booking to another day). The job plan (Gantt) already lays jobs out week by week. Spec A37.

### Update idea: text box drop into multiple lines
- **Reported:** 4 Dec 2026, 12:50 am by Cooper McGrath
- **Page/feature:** job card tasks tab
- **What they want:** when editing a task allow the task box above notes to drop to multiple lines when entering text. or just allow the title of the task to be clickable and editable and remove the separate task editor box
- **Record id:** 79c81e01-175f-4295-a1d3-4e7a3a4b2163
- **Comments:**
  - *Claude, 21 Dec 2026, 11:10 am:* Built: task title boxes wrap onto more lines to show the whole title (item 159, PR 983, live 21 Dec 2026). Marked resolved by Claude for Cooper, 21 Dec 2026.

### Update idea: google review request
- **Reported:** 3 Dec 2026, 01:46 am by Cooper McGrath
- **Page/feature:** on completion of job
- **What they want:** when sending final invoice to client, have a button to give the option to send a request for google review
- **Record id:** 55cb3ad8-54e3-4a85-acec-a0ea9041e8c9
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Built: emails sent from a job (the final invoice included) have an "Ask for a review" tick, and Home > My link has the review link and QR. Marked resolved by Claude for Cooper, 21 Dec 2026.

### Update idea: pipeline day sitting counter
- **Reported:** 3 Dec 2026, 12:10 am by Cooper McGrath
- **Page/feature:** job pipeline
- **What they want:** on the job pipeline have a counter on each tile to show how many days it has been sitting in the column. it will restart the count each time it moves to a different column. you could also have the tile change coulour if it has been there for over X period of time
- **Record id:** 57fb08f3-ffda-4336-9c40-5be0e7c83d27
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Built: item 160 shows days quiet (business days since anything happened) on each Pipeline tile, amber then red (PR 963), live at the next release. Marked resolved by Claude for Cooper, 21 Dec 2026.

### Update idea: quotes timed in gantt
- **Reported:** 3 Dec 2026, 12:08 am by Cooper McGrath
- **Page/feature:** gantt chart
- **What they want:** A Gantt chart similar to the job Gantt chart, so we can see when leads come into the system. Let’s say we only want a one-week lead time to get them a quote. Once they’re quoted, they leave the Gantt chart, so our job is done and we’re just waiting for them to get back to us.

If they approve the quote, then it goes into the job Gantt chart. But I think the guys who are quoting should have full visibility of how long somebody has been sitting and waiting for a quote.
- **Record id:** b31d18fe-d032-40c3-a390-9a9bab447791
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Not doing (Cooper, 21 Dec 2026): quotes on a Gantt. Logged in docs/DECISIONS.md (PR 978).

### Update idea: scrolling
- **Reported:** 2 Dec 2026, 02:32 am by Cooper McGrath
- **Page/feature:** all pages
- **What they want:** allow scrolling to happen anywhere in the page not just when hovering over the scroll slider
- **Record id:** 78368d6e-e737-4e17-9ef1-bcf18e8e9b35
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Built: the mouse wheel scrolls anywhere on the page again (fix live 4 Dec 2026). Marked resolved by Claude for Cooper, 21 Dec 2026.

### Update idea: Currently clocked into
- **Reported:** 29 Nov 2026, 11:14 pm by Cooper McGrath
- **Page/feature:** Main homepage
- **What they want:** When I’m on the main homepage and I’m copped into a job, there’s a little one-line description there that says I’m clocked into job X. It would be convenient to have that as a little tile showing which job I am currently clocked into that I can tap into it and it takes me directly to that job without having to go back to the search bar and find the job again
- **Record id:** e66dd28c-7a92-4444-a09e-323cff7016f8
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Built: Home shows the job you are clocked into and one tap opens it (item 141, live 16 Dec 2026). Marked resolved by Claude for Cooper, 21 Dec 2026.

### Update idea: tabs in job card
- **Reported:** 29 Nov 2026, 10:33 pm by Cooper McGrath
- **Page/feature:** job card
- **What they want:** under the options for Summary, Contacts, Cost Centres, Purchase Orders, Supplier quotes etc. give me the option to have tabs. for example i want to be able to have the summary open and then be able to see the cost centres tab open next to it by splitting the page in half.
- **Record id:** 5e3299c8-d88b-4853-9bf1-17003cfef1c9
- **Comments:**
  - *Claude, 21 Dec 2026, 10:18 am:* Not doing (Cooper, 21 Dec 2026): side by side tabs on the job card. Logged in docs/DECISIONS.md (PR 978).

### Update idea: Gant chart
- **Reported:** 13 Oct 2026, 05:57 pm by Jasper Thomson
- **What they want:** Based on the hours and stages and timeline, each 
Job should get a window it appears on the gant chart. Based from that we know when to schedule the job and when to order specific materials. 
Eg. Solar install might have 2 days for 3 staff and we’ve given the client a 4-6week timeline for install so we would need to make sure 2 days are scheduled in that 4-6week window and that all the gear is ordered at the optimal time(we don’t want expensive products waiting on the shelf too long but don’t want job to be held up waiting for gear) 
Eg. New build electrical might be 200hrs but split up stage 1 will be 1-2 days getting site power on then 4-6weeks later we rough in (3-4days) then 2-6weeks later we fit off 2-3days. Those timelines would need to be flexible and we would want to be able to send out the schedule to the client/ builder so they can tell us if they are running behind or in front. 
Might be a nice thing for all our jobs to show the window it’s scheduled and how w plan to do the install over many days
- **Record id:** 5f849438-0b32-45f0-9227-51c4dec14342
- **Comments:**
  - *Claude, 9 Dec 2026, 10:58 pm:* Built and live: the job plan (Gantt) on the Schedule page shows each job's window, wait times between stages and client dates (spec A36, live 18 Nov 2026). The next step, every job on the plan with materials ordered at the right time, is backlog item 122, planned and waiting on a yes.

### Update idea: Clock in function
- **Reported:** 13 Oct 2026, 09:06 am by Jasper Thomson
- **What they want:** Need to be able to use the slider when clocking out to choose the correct amount of hours between cost centers. So we don’t have to fix it up in timesheets each time
- **Record id:** db12cfbe-28cc-4157-8aec-4f2529ad6a0e
- **Comments:**
  - *Claude, 9 Dec 2026, 10:58 pm:* Built and live: clocking out now has the slider to split the hours between cost centres, so timesheets no longer need fixing by hand (spec A1).

### Update idea: Overheads calculator
- **Reported:** 13 Oct 2026, 07:30 am by Jasper Thomson
- **Page/feature:** Settings
- **What they want:** Build an overheads calculator only finance and above can see that adds the overhead cost onto our employees hourly rate. We will have 1 for employee direct costs and 1 for company direct costs. Then based on materials and labour we can figure out our net profit per job rather than gross. I’d like to be able to sync it to Xero against our p/l report so it stays live and changes as the company changes.
- **Record id:** d0b4d623-a4a6-458e-bdf2-d8739d9cc4c2
- **Comments:**
  - *Claude, 9 Dec 2026, 10:58 pm:* Built and live: the overheads calculator (Finance and above) adds overheads onto each person's hourly rate and jobs show net profit (spec A24). The more detailed overheads rework is its own open report, planned as backlog item 100.

### Update idea: Link in email have it as a button
- **Reported:** 9 Oct 2026, 10:21 pm by remove
- **What they want:** Rather than showing the link have a button rendered in the email that says click to view your quote online
- **Record id:** 573512b1-2c71-4c62-9c80-da63cf4e03a3

### Update idea: Email signature
- **Reported:** 9 Oct 2026, 10:20 pm by remove
- **What they want:** Always have email signature show sales@thomsonenergy.com.au and 0455415464 for the number not their personal ones
- **Record id:** 7e05811c-859d-4ba1-9aed-52f513bfd29b

### Update idea: email clients for a google reveiw
- **Reported:** 8 Oct 2026, 08:28 pm by Jasper Thomson
- **What they want:** haev a checkbox if we want to send this customer a request for a google rebiew and mkae a link they can put hte review to if they dont ahve a google account
- **Record id:** 1bb31da7-f516-47b8-9eed-090c666dd0f3

### Update idea: notifcations
- **Reported:** 8 Oct 2026, 08:06 pm by Jasper Thomson
- **Page/feature:** notifcation icon next to calendar
- **What they want:** anything that is a notification eg someone tagged in a job, post, task, email ect. shows up there. also have it show up as a notification on our phone lock screen.
- **Record id:** 52fd9c8e-8a2f-4502-8600-51a311018caf

### Update idea: Have a schedule button in each quote and job
- **Reported:** 8 Oct 2026, 11:00 am by Jasper Thomson
- **What they want:** A schedule button so when inside the quote or job we can schedule staff to attend site pick the time and date too
- **Record id:** 1e0606d6-f85c-4579-b538-eaf3aac9e91f

### Update idea: Company Feed per job
- **Reported:** 8 Oct 2026, 10:36 am by Jasper Thomson
- **What they want:** The company feed we have where we can say something and others can like and comment. Let’s make that in each job, so someone can write in a note about the job and others can like and comment and when they write it they can also tick post to home page and it shows in the job and on the home page with the job number that guys can click on. Also allow guys to tag others in the post to keep them in the loop and have it show up as a notification on their home page
- **Record id:** ac6a27f2-fceb-43e1-b4d6-fd865e8ab860

### Update idea: Customer asset list
- **Reported:** 3 Oct 2026, 12:22 am by Jasper Thomson
- **What they want:** When we sell a solar system or generator or anything needing maintenance have it added to our asset list and setup reminders that email customers suggesting to book us in for a panel clean or service ect. Also have it note what we installed and it’s warranty so we can inform them of warranty running out and any product updates eg if they purchased a hybrid inverter then email them when batteries have a price drop or just before storm season
- **Record id:** 9ffe95b8-0169-435f-b592-3a5226c09729

### Bug: cant view staff licenses
- **Reported:** 27 Sept 2026, 08:52 pm by Nathan Hicks
- **Page/feature:** licenses
- **What's happening:** For company licneses we can view the photo or file that was uploaded, staff we cant.
- **Expected instead:** we should be able to click on the licnese and see the uploaded photo or file.
- **Record id:** 3263d061-b811-46b3-8c31-959e295228c2
- **Comments:**
  - *Nathan Hicks, 27 Sept 2026, 08:56 pm:* also we should be abel to download licenses per employee and all to share with builders when requested. I think it hsould work like download > select company and employees you want included > then select hte licneses in that group (have them all selected and we de-select the ones we dont want to share) > then download as a zip file or a link (link could be one that stays active and gets updated everytime we update a licnese)

### Bug: No search button on knowledge
- **Reported:** 23 Sept 2026, 11:46 pm by Cooper McGrath
- **Page/feature:** Knowledge page
- **What's happening:** When using the search or filter in the knowledge page I type in what I want to search for but then there isn’t a button to actually search for the item
- **Expected instead:** There should be a search or enter button to hit once I have typed in what I want to find
- **Record id:** 4d0cad9b-13fa-42c3-b271-0c088d664dba

### Update idea: Recent jobs tab
- **Reported:** 20 Sept 2026, 07:23 pm by Cooper McGrath
- **Page/feature:** Job card
- **What they want:** When clocked into a particular job and looking at that job card, it would be convenient to have a tab or some place in that job where you could access recent jobs from that client, so that if there is multiple jobs on a site, it’s easy to jump between the different jobs and look at them if you need information or even clock into the other job without having to go back and search for the job or look in your schedule
- **Record id:** 4cdd7ba7-1270-4427-a41a-f2a9b50257d6

### Update idea: Meeting notes and follow up
- **Reported:** 20 Sept 2026, 05:55 am by Cooper McGrath
- **What they want:** I section where meeting notes can be reversed and added to checklists or something similar and a way that you can confirm it has been followed up. Maybe you could allocate the checklists to a team member for them to follow up and tick off when completed. Also the ability to put a reminder or timer on there so it doesn’t get forgotten about. It should have the ability to be added to the calendar
- **Record id:** 200d2e9c-d6f0-48e4-a886-ac2c77d9fc2c

### Bug: timesheet hours aren't feeding into non billable cost of training and office hours
- **Reported:** 14 Sept 2026, 01:02 am by Jade Thomson
- **Page/feature:** timesheets
- **What's happening:** timesheet office admin hours are not getting calculated into the Real cost of training and office time in Non-billable time
- **Expected instead:** admin time logged in timesheets need to be calculated into the Non-billable time
- **Record id:** 44aff898-21be-4481-8f3c-6c0f349a5b38

### Update idea: Variations tab
- **Reported:** 14 Sept 2026, 12:47 am by Cooper McGrath
- **Page/feature:** Job card
- **What they want:** When in a job if you do some work that is outside of scope / a variation, it would be good to have a spot / tab in the job where you could record how much time and or materials have been used. So when the job goes to billing then it is clear if there was an variation and it doesn’t get missed
- **Record id:** c378fed6-6f5b-4de0-b2f2-bd3d78a0b5d9

### Update idea: Edit existing submitted bug or update ideas
- **Reported:** 10 Sept 2026, 10:35 pm by Cooper McGrath
- **Page/feature:** Bug and updates
- **What they want:** When I have submitted a bug or update ticket and I may get something wrong or add something I have to delete and resubmit a new one. I want an edit button on there so I can can quickly adjust it without going through the whole delete and resubmit process. You could add the button next to the other buttons that are there, mark in progress, mark resolved and delete
- **Record id:** 1dea7158-d4c7-470f-800c-619fe75a270e

### Update idea: Google tasks
- **Reported:** 10 Sept 2026, 10:31 pm by Cooper McGrath
- **Page/feature:** Job card
- **What they want:** Look at google tasks and incorporate its checklist/tasks features into the job card
- **Record id:** 8481c6d1-df94-4dad-8288-a454eb510fea

### Bug: Ai search failed
- **Reported:** 10 Sept 2026, 10:18 pm by Cooper McGrath
- **Page/feature:** Ai search
- **What's happening:** I asked it to find a job with a switchboard and I received this message Sorry, couldn't get an answer - Node.js detected but native WebSocket not found.

Suggested solution: Ensure you are running Node.js 22+ or provide a WebSocket implementation via the transport option.
- **Expected instead:** It should have searched the job database and found a job that had a switchboard in it
- **Record id:** 45eea2da-b078-41bd-b327-c3242fcc276f

### Update idea: Search bar within jobs
- **Reported:** 10 Sept 2026, 09:48 pm by Cooper McGrath
- **Page/feature:** Job card
- **What they want:** When looking at a job I want to be able to search for things inside that job. Eg if I want to find a document that I have uploaded for ceiling fans I can jump into the search bar, type ceiling fan and it will show me the document I uploaded
- **Record id:** 70c652ba-6dbb-4d47-8a6d-e8572ad13be0

### Update idea: Tech support numbers
- **Reported:** 10 Sept 2026, 05:23 am by Cooper McGrath
- **What they want:** Have a section like the knowledge where we have a list of tech support phone numbers
- **Record id:** a5baed9f-b1d0-4d28-8640-5cfd747dfdc4

### Bug: Timesheets
- **Reported:** 9 Sept 2026, 10:10 pm by Jasper Thomson
- **Page/feature:** Timesheets
- **What's happening:** If you manually add a timesheet you can overlap the same time and have 2 timesheets for the same period of time
- **Expected instead:** Need to have a warning flag up on the home page and timesheets page saying timesheets overlap and make the user fix it
- **Record id:** dc259330-36f9-4776-b77f-cc6ce6dd55c3

### Update idea: Installer job card quote summary
- **Reported:** 9 Sept 2026, 01:58 am by Cooper McGrath
- **Page/feature:** Job card
- **What they want:** Once a proposal/quote is created it would be convenient for the ai to read over the scope of works and create a summary that goes into the job card for the installer on the day to look over and understand the inclusions and exclusions without have to read all the other jargon from the scope of works
- **Record id:** 9cbfe34b-09d6-459d-a8ac-a376711f39da

### Bug: Calender isnt putting jobs on
- **Reported:** 4 Sept 2026, 05:12 am by Nathan Hicks
- **What's happening:** Jobs cant be dragged onto the schedule
- **Record id:** 70b1f34a-ffcd-4684-98f7-19ada1d6aa69
- **Comments:**
  - *Claude, 14 Sept 2026, 05:33 am:* Pushed a likely fix: native HTML5 drag-and-drop never works on touch input at all (no error, it just silently does nothing), and the schedule page was only switching to its tap-based mobile view below 700px screen width - so a touch device with a wider screen (a tablet in landscape, or a touchscreen laptop) would land on the drag-only desktop layout with no way to actually drag. It now switches to the tap-based view for any touch/coarse-pointer device regardless of width. Also tightened up the drag data format for better cross-browser support on genuine desktop/mouse use. Can you confirm what device/browser this was on, and try again? If it still doesn't work, let us know the device and we'll keep digging.

### Update idea: Credit notes
- **Reported:** 4 Sept 2026, 04:40 am by Nathan Hicks
- **Page/feature:** jobs
- **What they want:** Have an option to create a credit note for an invcoice, and push to xero
- **Record id:** 5e2b56ca-2cbc-477f-8eeb-3daeaec28535
- **Comments:**
  - *Claude, 14 Sept 2026, 09:14 pm:* Built and deployed (commit 1d2c730). Finance/Admin only. On an invoice already pushed to Xero (where the old Edit button no longer appears, since Xero blocks editing an Approved invoice), theres now an "Issue credit note" button - pick which stage(s)/amounts to credit (defaults to a full credit, editable down for partial), add a reason, and mark it as an account credit or a refund if the client already paid. Creates the record locally first, then a separate "Push to Xero" button creates the actual Xero credit note and allocates it against the invoice. This hasnt been tested against a real invoice/Xero push yet - recommend trying it on a real (or low-stakes test) invoice before relying on it for something that matters, given its live accounting data. Leaving this open until confirmed working end-to-end.

### Update idea: job search
- **Reported:** 3 Sept 2026, 08:54 pm by Nathan Hicks
- **Page/feature:** my day
- **What they want:** when im clocked into a job have a search bar for any other jobs so we cna clock into anothe rjob without clocking out.
- **Record id:** 0207bcdc-1208-46e5-ade6-7468d1a5aeb9
- **Comments:**
  - *Claude, 14 Sept 2026, 05:32 am:* Checking before marking this resolved: My Day already has a "Switch job" button + search bar while clocked in (never returns you to the idle "Clock in" screen in between - you go straight from job A to job B). It does still show a "Confirm clock-out" step first (clock-out time, and which stage(s) the time counts against) before starting the new job, since that's needed for accurate payroll/Xero reporting on the job you're leaving. Is that what you had in mind, or were you after something with no confirmation step at all in between? Leaving this open until you confirm.

### Update idea: Invoice structure
- **Reported:** 28 Aug 2026, 11:28 pm by Jasper Thomson
- **What they want:** Invoice should say Deposit on it when it’s a deposit invoice. Also in phone view the words run off the page
- **Record id:** 0562c371-eecf-440b-8fdc-ad9e4b1de2cd
- **Comments:**
  - *Claude, 27 Sept 2026, 11:49 pm:* Checked this before deleting it as "fixed" along with the other resolved items - couldn't find evidence either part is actually done. The client invoice page (public/invoice.html) still hardcodes the heading "Tax Invoice" with no distinction for a deposit invoice, and there's no is_deposit/invoice_type field anywhere in the schema to drive that. Didn't see a mobile-overflow fix on that page either. Left this one in place (not deleted) since it doesn't look actually resolved - worth a look, or reopen it if so.
