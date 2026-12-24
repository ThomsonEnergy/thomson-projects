# Ready to build

Plans that have their yes, grouped into batches. One new chat builds one batch on one branch (type the line on the Build board's Copy button, or `Build batch <number>`). How it works: `docs/HOW_WE_BUILD.md`.

- **Batch:** named by its lowest item number. Plans are in one batch when they name the same page, script or function on their `Touches:` lines (`project.html`, `supabase-client.js`, `settings.html` and `style.css` do not count unless a plan names nothing else).
- **Hours:** the plans' `Size:` lines added up. "long" is over 6 hours: the build chat takes the lowest item and the ones that share a file with it, up to about 6 hours, and leaves the rest ready.
- **Model:** the strongest `Best model:` and effort any plan in the batch asks for.
- **Hold:** an item someone is building on one of the same files. The batch can start once that item is on the test site. This file is `main`'s view, where an item stays `building` until the release, so the Build board and `/new-feature` also look at `staging` and drop a Hold that is over.
- **Could join:** a plan still waiting on its yes that names one of the same files. Say yes to it first and it builds in the same chat.

<!-- batches:start (written by npm run docs, do not edit) -->
7 plans ready to build, in 4 batches.

| Batch | Items | Shared files | Hours | Model | Hold | Could join |
|---|---|---|---|---|---|---|
| 171 | 171, 172 | `quote.html` | 8 to 9.5 h, long | Fable xhigh | 157 (Jasper) on `quote.html` | 58, 74, 113, 114, 137, 153 |
| 174 | 174 |  | about 5 h | Fable xhigh |  | 1, 49, 74, 150, 212 |
| 182 | 182, 196, 218 | `home-attention.js`, `my-day.html`, `team.html` | 9.5 to 13 h, long | Fable xhigh | 15 (Jasper) on `login.html`; 17 (Cooper) on `feed.js`; 157 (Jasper) on `assets.html`; 165 (Jasper) on `my-day.html`; 197 (Cooper) on `job-tiles.js`; 204 (Cooper) on `staff.html`; 205 (Cooper) on `my-day.html`; 206 (Cooper) on `home.html`; 208 (Cooper) on `feed.js`; 217 (Cooper) on `my-day.html`; 219 (Cooper) on `home.html` | 7, 38, 74, 84, 87, 91 +3 more |
| 192 | 192 |  | 5.5 to 6 h | Fable xhigh | 197 (Cooper) on `job.css` |  |
<!-- batches:end -->
