# Ready to build

Plans that have their yes, grouped into batches. One new chat builds one batch on one branch (type the line on the Build board's Copy button, or `Build batch <number>`). How it works: `docs/HOW_WE_BUILD.md`.

- **Batch:** named by its lowest item number. Plans are in one batch when they name the same page, script or function on their `Touches:` lines (`project.html`, `supabase-client.js`, `settings.html` and `style.css` do not count unless a plan names nothing else).
- **Hours:** the plans' `Size:` lines added up. "long" is over 6 hours: the build chat takes the lowest item and the ones that share a file with it, up to about 6 hours, and leaves the rest ready.
- **Model:** the strongest `Best model:` and effort any plan in the batch asks for.
- **Hold:** an item someone is building on one of the same files. The batch can start once that item is on the test site. This file is `main`'s view, where an item stays `building` until the release, so the Build board and `/new-feature` also look at `staging` and drop a Hold that is over.
- **Could join:** a plan still waiting on its yes that names one of the same files. Say yes to it first and it builds in the same chat.

<!-- batches:start (written by npm run docs, do not edit) -->
8 plans ready to build, in 6 batches.

| Batch | Items | Shared files | Hours | Model | Hold | Could join |
|---|---|---|---|---|---|---|
| 165 | 165 |  | about 4 h | Fable xhigh | 157 (Jasper) on `booking-questions.html` | 105, 113, 114, 154 |
| 169 | 169 |  | 2 to 3 h | Fable xhigh |  |  |
| 171 | 171, 172 | `quote.html` | 8 to 9.5 h, long | Fable xhigh | 157 (Jasper) on `quote.html` | 58, 113, 114, 137, 153 |
| 174 | 174 |  | about 5 h | Fable xhigh |  | 1, 49, 150 |
| 179 | 179 |  | about 2 h | Opus high |  | 113, 114 |
| 181 | 181, 187 | `feed.js` | 4 to 6 h | Opus xhigh | 180 (Cooper) on `home.html` | 3, 7, 91, 148 |
<!-- batches:end -->
