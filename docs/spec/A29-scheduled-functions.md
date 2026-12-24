# A29. Scheduled functions (netlify.toml)

| Function | Schedule |
|---|---|
| send-notifications | every minute |
| warm-pdf | every 4 minutes |
| ops-digest | 18:00 and 19:00 UTC, sends only at 5am Sydney (A30) |
| chat-ai-sweep | every 2 minutes (team chat job tagging and voice transcripts, A19a) |
| read-knowledge-sweep | every 2 minutes (Knowledge Base reader, A32) |
| sync-gmail | every 5 minutes (also starts process-supplier-bills-background, A11a) |
| archive-completed-jobs | daily |
| sweep-job-booked | 13:05 and 14:05 UTC (00:05 Sydney with and without daylight saving, A6) |
| sync-overheads-nightly | daily |
| remind-client-bookings | 20:05 and 21:05 UTC, works only at 7am Sydney (bookings within 3 days with the client not told, A34) |
| remind-leads | 20:20 and 21:20 UTC, works only at 7am Sydney (leads still new after 48 hours, call requests past their time, Priority emails waiting a working day on working days, A28) |
| remind-before-leaving | every 15 minutes, 4am to 7pm Sydney (once a day each, half an hour before the first booked start, when something on Before you leave is not packed, A53) |
