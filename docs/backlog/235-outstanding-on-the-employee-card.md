# 235. Outstanding on the employee card

**Status:** Planned, waiting on his yes.

**Stage:** waiting on you

**By:** Cooper

**Summary:** The Reasons list on the KPIs tab becomes two cards, Outstanding and Completed, with a days bubble on each outstanding line and a count on the tab

**Where it came from:** Cooper, 26 Dec 2026: on an employee's card he could not tell what still needs doing from what was already sorted. He asked for the two to be separate, with a days bubble in the Pipeline's colours.

**Mock-up:** `docs/mockups/235/laptop.webp` and `docs/mockups/235/phone.webp` (the staging page's own code and styles, figures made up).

**How it is today (code on `staging`):** `public/js/signoff-record.js` (spec A58) shows one Reasons list, newest first, eight then Show older. Not looked at, Followed up, Added later and Happy with that are mixed together, told apart by grey words on the right.

**What changes:**

1. **Outstanding**, the first card, with a red edge along the top and the total beside the heading. A count for each thing sits on the right (Photos 2, Site report 1). Every line shows, oldest first, with no Show older. A line is outstanding when its state is Not looked at or Followed up. Nothing outstanding: the card says "Nothing outstanding" with no red.
2. **The days bubble** on each outstanding line: business days since the sign-off day (Monday to Friday, public holidays skipped), counted the way the Pipeline counts days quiet (spec A44). Grey "New" for none yet, amber "1d", red from "2d". The Pipeline's rule is amber a day before the limit and red at it; the limit here is 2, because the amber line on the person's My Day goes after 2 working days (spec A57). Hover says "Outstanding for 3 business days".
3. **Completed**, its own card beside it: Added later and Happy with that, green tick, newest first, eight then Show older. On a phone it is one closed line.
4. **The KPIs tab shows the count** ("KPIs 5"), like Letters and Incidents, so it is seen as soon as the card opens. Red when any line is red, amber when the worst is amber, none at zero.
5. Job sign-offs and Well done stack in the third column. "Photos missed 3 times this month", the percentages, Happy with that, Undo and who can see what stay as they are.

A line moves to Completed by itself when the thing is added, or when the office taps Happy with that. A CCEW or a sheet has no Happy with that, as now: only doing it clears it. "No materials" the office asked about stays outstanding until ticked. The person sees the same two cards on their own card.

**Watch for:** the days are worked out on the page from `public_holidays`, which staff can read already. The surveillance notice, section 4, lists counts and percentages but not how long something has been outstanding. Adding "and how long anything has been outstanding" before it is sent keeps it exact (Cooper to say).

Touches: `public/js/signoff-record.js`, `public/staff.html`, `public/js/site-reports-list.js` (version number)

**Overlaps:** none being built. Item 182 (on `staging`) made the card, so build off `staging`.

**Kind:** feature, into `staging`. Migration no. Money, stock, RLS or payroll no.

**Size:** 0.5 to 1 hour, one PR.

**Done means:**

- As admin, open Team, a person with something missed: the KPIs tab has a number on it that matches the Outstanding heading.
- On KPIs, Outstanding holds only Not looked at and Followed up, oldest first, each with a days bubble. Completed holds only Added later and Happy with that.
- A line from the last business day is amber 1d, from two business days ago red 2d, and a weekend or public holiday between adds nothing.
- Tap Happy with that: the line moves to Completed and both counts change without a reload.
- As that person, My card shows the same lines with no Happy with that.
- On a phone Outstanding is first, Completed is one closed line, nothing runs off the side.

**Test on staging:** staff@staging.test clocks out of a job with photos missing and a reason. admin@staging.test opens Team, that person, KPIs: the line is in Outstanding. Tap Happy with that and it moves to Completed. No keys needed.

**Simpler:** nobody reads down a mixed list to work out what is left, or counts the days. No toggle and no manual step.

**Best model:** Sonnet 5.5, effort medium, because it is one script with the mock-up drawn and the data already loaded.
