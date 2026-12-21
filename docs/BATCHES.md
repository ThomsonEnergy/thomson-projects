# Ready to build

Plans that have their yes, grouped into batches. One new chat builds one batch on one branch (type the line on the Build board's Copy button, or `Build batch <number>`). How it works: `docs/HOW_WE_BUILD.md`.

- **Batch:** named by its lowest item number. Plans are in one batch when they name the same page, script or function on their `Touches:` lines (`project.html`, `supabase-client.js`, `settings.html` and `style.css` do not count unless a plan names nothing else).
- **Hours:** the plans' `Size:` lines added up. "long" is over 6 hours: the build chat takes the first items and leaves the rest ready.
- **Model:** the strongest `Best model:` and effort any plan in the batch asks for.
- **Hold:** an item someone is building right now on one of the same files. Wait for it, or build the batch in that chat.
- **Could join:** a plan still waiting on its yes that names one of the same files. Say yes to it first and it builds in the same chat.

<!-- batches:start (written by npm run docs, do not edit) -->
Nothing is ready to build.

| Batch | Items | Shared files | Hours | Model | Hold | Could join |
|---|---|---|---|---|---|---|
<!-- batches:end -->
