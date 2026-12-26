# TEops (Thomson Projects): Build Spec

What is built and what is still missing. The code is the source of truth: if a spec file and the code disagree, fix the spec file.

This page is the index; each section is its own file in `docs/spec/`, so a chat reads this page and then only the section it needs. A reference such as "spec A25" or "`docs/PROJECT_SPEC.md` A25" means the file below whose name starts `A25`.

- **The list below is written by `npm run docs`** from the first line of each file in `docs/spec/`. Never edit it by hand.
- **A newly built feature** gets the next free A number as its own file, `docs/spec/A<number>-<short-name>.md`, starting `# A<number>. <title>`; a change to something already built goes in that section's file.
- Ideas and plans are in `docs/IDEAS_BACKLOG.md`, AI agents in `docs/AI_AGENTS_PLAN.md`, the code's wiring in `docs/MAP.md`.

<!-- index:start (written by npm run docs, do not edit) -->
### Start here

- [Overview, stack and roadmap](spec/overview.md)

### Part A: built and live

- [A1. Time tracking and payroll](spec/A01-time-tracking-and-payroll.md)
- [A2. Numbering](spec/A02-numbering.md)
- [A3. Quotes and job types](spec/A03-quotes-and-job-types.md)
- [A4. Photo library](spec/A04-photo-library.md)
- [A5. Look and feel](spec/A05-look-and-feel.md)
- [A6. Job pipeline (14 stages, migration 112)](spec/A06-job-pipeline.md)
- [A7. Navigation](spec/A07-navigation.md)
- [A8. Icons](spec/A08-icons.md)
- [A9. Prebuilds](spec/A09-prebuilds.md)
- [A9a. Materials Database](spec/A09a-materials-database.md)
- [A10. Purchase orders](spec/A10-purchase-orders.md)
- [A11. Supplier invoice upload (AI extraction)](spec/A11-supplier-invoice-upload.md)
- [A11a. Emailed supplier bills (invoice@, AI agent)](spec/A11a-emailed-supplier-bills.md)
- [A11b. Emailed price lists (keeps material costs accurate)](spec/A11b-emailed-price-lists.md)
- [A11c. Bill checks and statement reconciliation](spec/A11c-bill-checks-and-statement-reconciliation.md)
- [A12. Stock locations](spec/A12-stock-locations.md)
- [A12a. Tools and equipment register (migration 20261111000000, 20 Oct 2026)](spec/A12a-tools-and-equipment-register.md)
- [A13. Job tasks](spec/A13-job-tasks.md)
- [A13a. Activity log](spec/A13a-activity-log.md)
- [A13b. Number-first references](spec/A13b-number-first-references.md)
- [A13c. Logs page](spec/A13c-logs-page.md)
- [A13d. Time tab on the job (built 3 Nov 2026, backlog item 42, no migration)](spec/A13d-time-tab-on-the-job.md)
- [A13e. Merge a client's jobs into one (built 4 Nov 2026, backlog item 47, migration 20261128080000)](spec/A13e-merge-a-client-s-jobs-into-one.md)
- [A14. Roles, permissions and sessions](spec/A14-roles-permissions-and-sessions.md)
- [A16. Pylon](spec/A16-pylon.md)
- [A17. Job page](spec/A17-job-page.md)
- [A18. Sales inbox and My inbox (Gmail)](spec/A18-sales-inbox-and-my-inbox.md)
- [A19. Feeds, meetings, job extras](spec/A19-feeds-meetings-job-extras.md)
- [A19a. Team chat (migration 20261020000000, live 18 Oct 2026)](spec/A19a-team-chat.md)
- [A20. Notifications (three places from 23 Oct 2026, migration 20261120000000)](spec/A20-notifications.md)
- [A21. Reviews](spec/A21-reviews.md)
- [A22. Quote and invoice documents](spec/A22-quote-and-invoice-documents.md)
- [A23. AI assistant (Sparky, name set in Settings)](spec/A23-ai-assistant.md)
- [A24. Overheads and net profit](spec/A24-overheads-and-net-profit.md)
- [A25. STCs and Formbay](spec/A25-stcs-and-formbay.md)
- [A26. HR, incidents and letters](spec/A26-hr-incidents-and-letters.md)
- [A27. ServiceM8 import (one-time cutover)](spec/A27-servicem8-import.md)
- [A28. Other built features](spec/A28-other-built-features.md)
- [A29. Scheduled functions (netlify.toml)](spec/A29-scheduled-functions.md)
- [A30. Ops manager (AI agents, version 1)](spec/A30-ops-manager.md)
- [A31. Documents page (company documents, migration 20261022000000)](spec/A31-documents-page.md)
- [A32. Knowledge Base and its background reader (migration 20261104010000, 19 Oct 2026)](spec/A32-knowledge-base-and-its-background-reader.md)
- [A33. Spell check and Polish (every multi-line text box, migration 20261103030000)](spec/A33-spell-check-and-polish.md)
- [A34. Job Schedule tab, client booking emails, client time picks (migration 20261104020000, 19 Oct 2026)](spec/A34-job-schedule-tab-client-booking-emails.md)
- [A35. Client portal (backlog item 74, PR 1 live 12 Nov 2026, migration 20261201000000)](spec/A35-client-portal.md)
- [A36. Job plan: Gantt view, wait times, client dates (backlog item 92, LIVE 18 Nov 2026, migration 20261207000000)](spec/A36-job-plan.md)
- [A37. Schedule: Week view, the booking menu, drag to another day (4 Dec 2026, PR 705)](spec/A37-schedule-week-view-and-booking-menu.md)
- [A38. New hire join link](spec/A38-new-hire-join-link.md)
- [A39. Battery options on a proposal](spec/A39-battery-options-on-a-proposal.md)
- [A40. Packing, travelling or on site](spec/A40-packing-travelling-on-site.md)
- [A41. Schedule: Not available (grey time)](spec/A41-schedule-not-available.md)
- [A42. Build board](spec/A42-build-board.md)
- [A43. Site report: what I did, what I used, left to do (backlog item 151, built 17 Dec 2026, migration 20270121000000)](spec/A43-site-report.md)
- [A44. Activity dots and days quiet on the Pipeline, Jobs and Quotes (backlog item 160, built 21 Dec 2026, migration 20270128000000)](spec/A44-activity-dots-and-days-quiet.md)
- [A45. Short Home page on a phone (backlog item 180, built 22 Dec 2026, no migration)](spec/A45-short-home-page-on-a-phone.md)
- [A47. Every job on the client card (backlog item 179, built 23 Dec 2026, no migration)](spec/A47-jobs-on-the-client-card.md)
- [A48. Quick buttons on a job on a phone, and photos that never get lost (backlog item 181, built 23 Dec 2026, no migration)](spec/A48-quick-buttons-on-a-job-on-a-phone.md)
- [A49. Last 5 jobs in search (backlog item 189, built 23 Dec 2026, no migration)](spec/A49-last-5-jobs-in-search.md)
- [A50. Slim tiles on a phone: job card, quote, My Profile, Timesheets (backlog item 193, built 23 Dec 2026, no migration)](spec/A50-slim-tiles-on-a-phone.md)
- [A51. Show password eye in every password box (backlog item 194, built 23 Dec 2026, no migration)](spec/A51-show-password-eye.md)
- [A52. Timesheets: your own week made plain, and a check on days over 12 hours (backlog items 199 and 200, built 24 Dec 2026, no migration)](spec/A52-own-week-and-over-12-hours.md)
- [A53. Job page around the crew's day, Before you leave on Home, My Day and Stock on a phone (backlog item 197, built 24 Dec 2026, migration 20270221000000)](spec/A53-job-page-around-the-crews-day.md)
- [A54. Gear entry: say it, type it or tap it (backlog item 202, built 24 Dec 2026, no migration)](spec/A54-gear-entry-say-it-type-it-or-tap-it.md)
- [A55. Ease of use: own details, chat, incidents and office pages (backlog item 17, built 24 Dec 2026, migration 20270226000000)](spec/A55-ease-of-use-details-chat-incidents-office.md)
- [A56. Swap between jobs at one site (backlog item 219, built 25 Dec 2026, migration 20270228000000)](spec/A56-swap-between-jobs-at-one-site.md)
- [A57. Complete is the checkpoint (backlog item 218, built 25 Dec 2026, migration 20270301000000)](spec/A57-complete-is-the-checkpoint.md)
- [A58. Job sign-off record on the employee card (backlog item 182, built 25 Dec 2026, migration 20270305100000)](spec/A58-job-signoff-record.md)
- [A59. Assigned to, and a calmer Home (backlog item 225, migration 20270305000000)](spec/A59-assigned-to-and-a-calmer-home.md)

### Parts 0 and B to M: priorities and what is still missing

- [PART 0: Go-live priorities](spec/part-0-go-live-priorities.md)
- [PART B: Settings and user management](spec/part-B-settings-and-user-management.md)
- [PART C: Payments](spec/part-C-payments.md)
- [PART D: Costing and prebuild AI](spec/part-D-costing-and-prebuild-ai.md)
- [PART E: Client and job cards](spec/part-E-client-and-job-cards.md)
- [PART F: Reactive jobs workflow (not built)](spec/part-F-reactive-jobs-workflow.md)
- [PART G: Field forms, offline, communications](spec/part-G-field-forms-offline-communications.md)
- [PART H: Xero (live, real company)](spec/part-H-xero.md)
- [PART I: Quote acceptance automation (Phase 1 built)](spec/part-I-quote-acceptance-automation.md)
- [PART J: Job page extras (not built)](spec/part-J-job-page-extras.md)
- [PART K: Solar pricing tool (not built)](spec/part-K-solar-pricing-tool.md)
- [PART L: Formbay automation](spec/part-L-formbay-automation.md)
- [PART M: Bugs & Updates board (open)](spec/part-M-bugs-and-updates-board.md)

### Other

- [Explicitly dropped](spec/explicitly-dropped.md)
- [Price list jobs: disconnect and reconnect (item 109, live 24 Nov 2026)](spec/item-109-price-list-jobs.md)
- [Client clean-up: merge clients, Find duplicates, Find ABNs (item 110, live 24 Nov 2026)](spec/item-110-client-clean-up.md)
- [Key principles](spec/key-principles.md)
- [Open decisions](spec/open-decisions.md)
<!-- index:end -->
