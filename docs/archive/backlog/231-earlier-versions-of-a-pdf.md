# 231. Earlier versions of a PDF

**Status:** Built 26 Dec 2026 and sent straight to live on Cooper's word. What it does is in spec A17.

**By:** Cooper

**Where it came from:** Cooper, 26 Dec 2026, after the simpler Mark up (item 228): "make a history of edits so we can go back if needed".

**What was built:** the database keeps the version of a document before each save over it. The PDF viewer lists them with who and when, and any one can be looked at or put back.

Touches: `public/js/pdf-versions.js` (new), `public/js/supabase-client.js` (`openPdfViewer`), migration `20270223200000_document_versions.sql`, every page's `?v=`.
