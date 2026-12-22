# 186. Edit Knowledge in place

**Status:** Waiting on Cooper's yes.

**Stage:** waiting on you

Points 1 to 13 were approved 23 Dec 2026; the yes is for points 14 and 15.

**The idea (Cooper, 22 Dec 2026):** when editing something in Knowledge, tap where the writing is and edit it like a regular note.

**Found (read from the code):** Edit is broken for every entry. `startEdit()` in `knowledge.html` picks "Paste text", then fires `change` on all three type buttons; the handler goes by whichever fired last (Upload a file), so the file box shows and the writing is hidden. Also: a Knowledge result in Search everything links to `?q=` but the page never reads it, so it opens the whole list; the date is when the entry was added, not last changed, and in the browser's own format (10/31/2026); a failed Delete says nothing; the list redraws every 5 seconds while a PDF is being read, which would wipe a note being typed in place.

**Part A, built 23 Dec 2026, straight to `main` (bug fix, not part of this build; spec A32):** Edit shows the entry's text again, with the type buttons and file box hidden while editing. The Edit button shows for every login (Cooper, 22 Dec 2026: the crew add things on site); Delete stays with whoever added it and the pricing roles.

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
10. **Add a line (Cooper, 22 Dec 2026):** a box at the bottom of every open note except PDFs: type, Enter, it goes on the end. It is added to the latest text on the server, so two people adding at once both keep their line, with no "changed" warning. Works with no signal like any other typing.
11. **Photos in a note (Cooper, 22 Dec 2026):** a camera button on every open entry, PDFs too: take one or pick many, shown as small pictures under the text, tap to see full size, with an optional caption that search and Sparky find. Whoever added it and the pricing roles can remove one. Deleting a note keeps its photos for Bring back. A photo needs signal to upload; a failed one stays with Retry.
12. **Favourites (Cooper, 22 Dec 2026):** a star on each entry, each person's own; starred ones sit at the top of the list on every device they use.
13. **Long entries never take over the page (Cooper, 23 Dec 2026, on the 46 page Selectronic PDF):** an open entry's title line, with its buttons and a **Close** button, stays at the top of the list while its text scrolls under it (under the top bar on a phone). Close folds it and lands back on that entry in the list, not somewhere else. Only one entry is open at a time: opening another closes the last (anything typed is saved first; if it could not save, it stays open). Tapping the title of a PDF opens the PDF itself, which reads properly; its raw text stays behind a small "Show the text".
14. **New entry (asked by Cooper, 23 Dec 2026; waiting on yes).** Today "+ Add new" is in the right column, turns into "Hide" while editing, and on a phone sits under the whole list. Instead:
   - One **+ New** button beside the search box, always in view on laptop and phone. It opens a blank note with the cursor in it, the same editor as every other note, saving by itself. Every login can add.
   - No Type to pick: type or paste text and it is a note; paste a web address on its own and the page is read in; Add file (or drop files on it) takes a PDF, picture or spreadsheet, several at once make one entry each.
   - Title fills itself when left blank: the first line, the file's name, or the web page's own title. Category is the one the list is filtered to, otherwise one tap on a chip; not picked, it goes in Other.
   - As the title is typed, entries with a similar title show under it ("Already here: Sungrow passwords"), one tap opens that one instead.
   - A new note left empty is thrown away.
15. **List on the left, the open note on the right (suggested, waiting on yes).** With the add form gone the right column is empty, so the open entry goes there, as in the Inbox: the list never moves, the note scrolls on its own under its fixed title line, and + New opens there too. On a phone the note fills the screen with Back. This replaces the fold in the list: point 13's Close becomes Back on a phone and is not needed on a laptop.

How: the list and editor move out of the page into new `public/js/knowledge-list.js`; `holdToConfirm` from `js/hold-confirm.js` is reused. One migration: tables `knowledge_photos` (files in the `knowledge-files` bucket, through `compressImage()`) and `knowledge_favourites` (own rows only), a function that adds one line to an entry, captions included in Sparky's search, table `knowledge_versions` (staff read, written only by a trigger on `knowledge_entries`; one copy per person per editing session, not one per autosave; a delete stores the whole row and its photo rows, with no foreign key so it outlives the entry), a function that puts a deleted entry back with its old id (its pages rebuild by the trigger already there), a function to remove one for good, and a delete policy on `knowledge_entries` for the person who added it and the pricing roles.

**Left out:** bold, headings and bullets (the text is also what Sparky searches; plain is safest). Locking Credentials to some roles: the crew need inverter passwords on site.

**Done means:**
- Open Passwords, tap in the middle of the text, type a line, tap away: it says Saved, and it is there after a refresh.
- Undo puts the old text back. Clearing the whole note does not save.
- Two windows on one note: the second save says it was changed and keeps what was typed.
- As staff, change a note someone else added: it saves, there is no Delete, and the old copy can be put back.
- Delete a PDF entry: it leaves the list and Sparky no longer finds it. Recently deleted > Bring back: it returns with its text and its file opens.
- On a phone in flight mode, type a line: it says Waiting to send, and saves when signal is back.
- Two phones each add a line to the same note at once: both lines are there.
- Add two photos to a note, one with a caption: both open full size, searching the caption finds the note, and they come back with it after Delete and Bring back.
- Star a note: it is at the top for you, on the phone and the laptop, and not for anyone else.
- Open the text of a 46 page PDF and scroll to page 20: its title and Close are still at the top. Tap Close: it folds and you are back on that entry. Same on a phone.
- Open a second note: the first one closes.
- Tap + New on a phone without scrolling, type two lines, leave: the note is in the list under its first line. Tap + New and leave it empty: nothing is added.
- + New, paste a web address: the page's text and title come in. + New, add two PDFs: two entries, both being read.
- On a laptop, open a long PDF's text: the list on the left has not moved.
- Search everything, tap a Knowledge result: that entry is open.
- Ask Sparky about the new line: it finds it.

Touches: `public/knowledge.html`, `public/js/knowledge-list.js` (new), `netlify/functions/_shared/sparky-tools.js` (captions), `netlify/functions/extract-knowledge-content-background.js` (web page title), a new migration (number taken at build).

Overlaps: nothing being built. Plans 37, 89 and 90 also name `sparky-tools.js`; none is ready to build. No branch or open PR changes these files.

Kind: feature into `staging` (Part B only). One migration with RLS (three new tables, delete policy), no money, stock or payroll.

Size: large, 6 to 7.5 hours of chat build time, one PR.

Test on staging: admin@staging.test, Knowledge, add a note, tap its text, type, tap away, refresh. Then staff@staging.test: change the same note, and put the old copy back. The Sparky check needs the AI key on staging.

Simpler: no Edit, Update or Cancel buttons and no side form to change or add a note, no type to choose, no title or category that has to be filled in. No toggle added.

Best model: Opus 5.5, effort xhigh, because Part B adds three tables and changes who can delete.
