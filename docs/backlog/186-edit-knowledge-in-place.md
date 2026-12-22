# 186. Edit Knowledge in place

**Status:** Planned 22 Dec 2026. Waiting on Cooper's yes.

**Stage:** waiting on you

**The idea (Cooper, 22 Dec 2026):** when editing something in Knowledge, tap where the writing is and edit it like a regular note.

**Found (read from the code):** Edit is broken for every entry. `startEdit()` in `knowledge.html` picks "Paste text", then fires `change` on all three type buttons; the handler goes by whichever fired last (Upload a file), so the file box shows and the writing is hidden. Also: a Knowledge result in Search everything links to `?q=` but the page never reads it, so it opens the whole list; the date is when the entry was added, not last changed, and in the browser's own format (10/31/2026); a failed Delete says nothing; the list redraws every 5 seconds while a PDF is being read, which would wipe a note being typed in place.

**Part A, bug fix (straight to `main`):** Edit shows the entry's text again, with the type buttons and file box hidden while editing. The Edit button shows for every login (Cooper, 22 Dec 2026: the crew add things on site); Delete stays with whoever added it and the pricing roles.

**Part B, edit in place (feature):**
1. **Tap the writing and type.** The open text is the editor: cursor where you tapped, box as tall as the text. The title edits the same way, the category is a small pick beside it. The Edit button and the side form's edit mode go; the side form only adds.
2. **Saves by itself** about a second after typing stops and when you leave the box: Saving, Saved, or Not saved with Try again. Undo puts back the text as it was when opened (while the page stays open). An empty note or title is never saved. Leaving with something unsaved warns first.
3. **Two people at once:** a save goes through only if nobody changed the entry since it was opened (`updated_at`); otherwise it says so and keeps what you typed.
4. **Who:** everyone can edit every entry (Cooper, 22 Dec 2026). Delete stays with whoever added it and the pricing roles, now held by the database too (today any login could delete through the API).
   - **Old copies kept:** the text as it was before each person's edit is kept (newest 20 per entry), with who and when. "Changed by Sam, 22 Dec" on the entry opens the list, one tap puts a copy back. Needed because anyone can now wipe a password by accident and Undo only lasts while the page is open.
   - **Recently deleted (Cooper, 22 Dec 2026):** deleting an entry keeps the whole note and its file. A "Recently deleted" link under the list shows what was deleted, by whom and when, searchable; anyone can bring one back. They are kept until a pricing role holds to remove one for good, which also removes the file. Sparky and the searches never see a deleted note.
   - **No signal on site:** what was typed stays on the phone, says "Waiting to send", and saves when signal is back or Knowledge is next opened. If someone else changed the entry meanwhile, point 3 applies.
5. **PDFs stay read only** (title and category can change): they are stored page by page and Read again would write over a hand edit.
6. **Finding things:** the entry opens by itself when a search leaves one, the searched word is highlighted, and `?q=` from Search everything works. The Search button goes (it already searches as you type), Clear becomes a small x.
7. **Copy on a tap:** in Credentials, a line shaped "Name: value" gets a small Copy button.
8. **Small things:** "Changed 9 Oct 2026" in Australian format, Delete is hold to confirm and says if it failed, tapping the title opens the entry, Add new takes the whole right column only when open.
9. The redraw during a PDF read leaves an entry being edited alone.

How: the list and editor move out of the page into new `public/js/knowledge-list.js`; `holdToConfirm` from `js/hold-confirm.js` is reused. One migration: table `knowledge_versions` (staff read, written only by a trigger on `knowledge_entries`; one copy per person per editing session, not one per autosave; a delete stores the whole row, with no foreign key so it outlives the entry), a function that puts a deleted entry back with its old id (its pages rebuild by the trigger already there), a function to remove one for good, and a delete policy on `knowledge_entries` for the person who added it and the pricing roles.

**Suggested, waiting on Cooper's pick (not in the size):** an "Add a line" button at the bottom of each note for quick adds on site; photos inside a note (an inverter label); favourites pinned to the top.

**Left out:** bold, headings and bullets (the text is also what Sparky searches; plain is safest). Locking Credentials to some roles: the crew need inverter passwords on site.

**Done means:**
- Open Passwords, tap in the middle of the text, type a line, tap away: it says Saved, and it is there after a refresh.
- Undo puts the old text back. Clearing the whole note does not save.
- Two windows on one note: the second save says it was changed and keeps what was typed.
- As staff, change a note someone else added: it saves, there is no Delete, and the old copy can be put back.
- Delete a PDF entry: it leaves the list and Sparky no longer finds it. Recently deleted > Bring back: it returns with its text and its file opens.
- On a phone in flight mode, type a line: it says Waiting to send, and saves when signal is back.
- Search everything, tap a Knowledge result: that entry is open.
- Ask Sparky about the new line: it finds it.

Touches: `public/knowledge.html`, `public/js/knowledge-list.js` (new), a new migration (number taken at build).

Overlaps: none (no branch, open PR or backlog plan changes `knowledge.html`).

Kind: Part A bug fix into `main`; Part B feature into `staging`. Part A no migration; Part B one migration with RLS (new table, delete policy), no money, stock or payroll.

Size: small to medium. Part A under half an hour, Part B 3 to 4 hours, one PR each.

Test on staging: admin@staging.test, Knowledge, add a note, tap its text, type, tap away, refresh. Then staff@staging.test: change the same note, and put the old copy back. The Sparky check needs the AI key on staging.

Simpler: no Edit, Update or Cancel buttons and no side form to change a note. No toggle added.

Best model: Opus 5.5, effort xhigh, because Part B adds a table and changes who can delete (Part A alone: effort high).
