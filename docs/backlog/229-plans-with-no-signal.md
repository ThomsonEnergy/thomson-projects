# 229. Today's plans open with no signal

**Status:** Idea, 26 Dec 2026 (Cooper said yes to writing it up). Needs a plan.

**Stage:** idea

**Summary:** The plans on the jobs a person is booked on today are saved to their phone by themselves, so they open in a basement or a new estate

**The idea:** a PDF needs the internet each time it is opened. On the first open of the day with signal, the app would fetch the PDFs in Documents for today's booked jobs, keep them on the phone, and drop them when the day is over. The viewer opens the saved copy when there is no signal and says so.

**To work out in the plan:** how much room a phone gives, who may keep which documents (only what that login can already open, and gone at log out), a plan changed in the office during the day, and pdf.js itself, which comes from the internet too.

Touches: `public/js/pdf-viewer.js` (from item 228), the service worker, `public/js/supabase-client.js`.
