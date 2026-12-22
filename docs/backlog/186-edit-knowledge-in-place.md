# 186. Edit Knowledge in place

**Status:** Planned 22 Dec 2026. Waiting on Cooper's yes.

**Stage:** waiting on you

**The idea (Cooper, 22 Dec 2026):** when editing something in Knowledge, tap where the writing is and edit it like a regular note.

**Found (read from the code):** Edit is broken for every entry. `startEdit()` in `knowledge.html` picks "Paste text", then fires `change` on all three type buttons; the handler goes by whichever fired last (Upload a file), so the file box shows and the writing is hidden. Also: a Knowledge result in Search everything links to `?q=` but the page never reads it, so it opens the whole list; the date is when the entry was added, not last changed, and in the browser's own format (10/31/2026); a failed Delete says nothing; the list redraws every 5 seconds while a PDF is being read, which would wipe a note being typed in place.

**Part A, bug fix (straight to `main`):** Edit shows the entry's text again, with the type buttons and file box hidden while editing.

**Part B, edit in place (feature):**
1. **Tap the writing and type.** The open text is the editor: cursor where you tapped, box as tall as the text. The title edits the same way, the category is a small pick beside it. The Edit button and the side form's edit mode go; the side form only adds.
2. **Saves by itself** about a second after typing stops and when you leave the box: Saving, Saved, or Not saved with Try again. Undo puts back the text as it was when opened (while the page stays open). An empty note or title is never saved. Leaving with something unsaved warns first.
3. **Two people at once:** a save goes through only if nobody changed the entry since it was opened (`updated_at`); otherwise it says so and keeps what you typed.
4. **Who:** as now, whoever added it and the pricing roles. Everyone else reads.
5. **PDFs stay read only** (title and category can change): they are stored page by page and Read again would write over a hand edit.
6. **Finding things:** the entry opens by itself when a search leaves one, the searched word is highlighted, and `?q=` from Search everything works. The Search button goes (it already searches as you type), Clear becomes a small x.
7. **Copy on a tap:** in Credentials, a line shaped "Name: value" gets a small Copy button.
8. **Small things:** "Changed 9 Oct 2026" in Australian format, Delete is hold to confirm and says if it failed, tapping the title opens the entry, Add new takes the whole right column only when open.
9. The redraw during a PDF read leaves an entry being edited alone.

How: the list and editor move out of the page into new `public/js/knowledge-list.js`; `holdToConfirm` from `js/hold-confirm.js` is reused. No database change.

**Left out:** bold, headings and bullets (the text is also what Sparky searches; plain is safest). Locking Credentials to some roles: the crew need inverter passwords on site.

**Done means:**
- Open Passwords, tap in the middle of the text, type a line, tap away: it says Saved, and it is there after a refresh.
- Undo puts the old text back. Clearing the whole note does not save.
- Two windows on one note: the second save says it was changed and keeps what was typed.
- As staff, a note someone else added opens but cannot be typed in.
- Search everything, tap a Knowledge result: that entry is open.
- Ask Sparky about the new line: it finds it.

Touches: `public/knowledge.html`, `public/js/knowledge-list.js` (new).

Overlaps: none (no branch, open PR or backlog plan changes `knowledge.html`).

Kind: Part A bug fix into `main`; Part B feature into `staging`. No migration; no money, stock, RLS or payroll.

Size: small to medium. Part A under half an hour, Part B 1 to 1.5 hours, one PR each.

Test on staging: admin@staging.test, Knowledge, add a note, tap its text, type, tap away, refresh. Then staff@staging.test: the same note is read only. The Sparky check needs the AI key on staging.

Simpler: no Edit, Update or Cancel buttons and no side form to change a note. No toggle added.

Best model: Opus 5.5, effort high, because the cause is known and it is one page with no database change.
