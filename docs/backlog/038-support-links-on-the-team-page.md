# 38. Support links on the Team page

**Status:** Idea 28 Oct 2026, waiting on yes.

**Stage:** waiting on you

**Was headed:** Support links on the Team page (idea 28 Oct 2026, waiting on the owner's yes)

Owner's ask: a Support section on `public/team.html` for anyone struggling, with links and phone numbers to TIACS (This Is A Conversation Starter, free mental health support for tradies, 0488 846 988) and other services (Lifeline 13 11 14, Beyond Blue 1300 22 4636, MATES in Construction 1300 642 111, 13YARN 13 92 76, and 000 in an emergency). Tap to call or open. Visible to every signed-in user, no admin gate. Admin can edit the list (a `company_settings` entry or a small `support_links` table), with a plain line that the links are confidential and outside the app, nothing is logged. Check each number before shipping.

Touches: `public/team.html`, `public/settings.html` (admin edit), one migration if a table is used. Overlaps: none. Kind: feature (into `staging`); migration maybe; money, stock, RLS or payroll: RLS yes if a table. Size: small. Test on staging: any staff login, Team, scroll to Support, tap a number. Best model: Sonnet 5.5, effort medium, because it is a small well-specified page addition.
