# 80. Bill photos too small to read, stock photos on the scope page, cut-off project paragraph (bug, found and fixed 12 Nov 2026, LIVE straight to `main`)

**Summary:** Bill reader turns away photos too small to read; proposal scope page shows only the quote's own pictures; no cut-off paragraph on The Project page

**Status when moved to the archive:** Fixed and LIVE 12 Nov 2026

**High lead time:** N · **Depends on:** None

- **Bill reader.** Q1017's three bill pages were 564 by 423 pixels (sent on as "Attachment.jpeg", sideways), so Read bill with AI found no usage. `read-electricity-bill.js` now measures each photo (`_shared/image-size.js`, JPEG, PNG and GIF from their bytes) and turns away any page under 1000 pixels on its long side before the AI call: "Pages 1, 2 and 3 are too small to read (564 by 423 pixels). Delete them and add the retailer's PDF, or new photos taken with the phone camera, one page each." It also keeps the AI's thinking on (effort low, 8000 tokens), undoing item 79's thinking-off for this one function, since reading a photo is where thinking helps.
- **Scope of works page photos.** The two photos came from Settings > portfolio photos copied onto the quote by type ("solar" for a Battery proposal too) and topped up with showcase photos from the code, so a client saw other people's systems with no caption. Owner, 12 Nov 2026: only the client's photos or similar systems. The page now shows the first two Pictures of your system (step 4: their site, this job's pictures, recent installs with this gear) with captions, and Your system shows the rest. No pictures, no photos on that page.
- **The Project page** repeated the scope's opening paragraph, cut off at four lines. Removed.
- Left for the weekly cleanup: `projects.cover_photos` is still written by new quotes (`new-project.html`), duplicates and `create-job-from-quote.js`, and nothing reads it now.
