# 144. Asked to update a licence: a red bar on every page until it is in

**Status:** Built 15 Dec 2026 (PR 850), live 16 Dec 2026 (release PR 858), spec part B.

Owner (15 Dec 2026): "When the company asks you to update your licence make it in your face so they remember to do it, leave a banner up somewhere so they always see it til they put it in."

## What is there now

- An Admin presses Ask to update on a licence (`staff.html`, `team.html`, RPC `request_licence_update`). The person gets one phone notification and a small note on that licence under Settings, My licences. Miss the notification and nothing else reminds them.
- The request already clears by itself when the person saves a new expiry date or a new file for that licence (trigger `trg_licence_stamp`, migration 20261103000000).

## Plan

1. **A red bar across the top of every page** for the person who was asked: "Please update your White Card. Update now". Solid red, white text, stays in view while scrolling, no close button and no "later". One line; with two or more licences asked for it says "Please update 2 licences".
2. **One tap:** Update now opens Settings, My licences, on that licence (the same `?licence=<id>` link the notification uses).
3. **Goes by itself** the moment the new expiry date or file is saved. Nothing for the Admin to tick off.
4. Built in `public/js/supabase-client.js` next to the onboarding and policy bars: `requireLogin()` reads the person's own `profile_licences` rows with `update_requested_at` set, in the same round trip as its other checks. A failed read never blocks the page. No migration.

Not in this build: a bar for a licence that has expired when nobody pressed Ask to update (the nightly licence agent already tells Admin, who then asks).

Done means:
- Admin presses Ask to update on a staff member's licence; that person sees the red bar on Home, My Day, a job and Settings, on phone and laptop.
- Nobody else sees it.
- Update now lands on that licence in Settings.
- Save a new expiry date or upload a new file: the bar is gone on the next page, with no one clearing it.

Touches: `supabase-client.js` (and its `?v=` number on every page that loads it).
