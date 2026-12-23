# A51. Show password eye in every password box (backlog item 194, built 23 Dec 2026, no migration)

Cooper, 23 Dec 2026: a show password button on the right of the password box, on the client portal and all over TEops.

- **Every password box** has an eye inside its right end: client portal log in and choose a password (both boxes), staff log in and set a new password, the new hire join link, Settings Dev Mode and every integration key.
- **Tap to show, tap again to hide.** A box starts hidden and goes back to dots when any other button is pressed or its form is sent. The typing place and the phone keyboard stay put.
- **One script, `public/js/show-password.js`,** finds the boxes itself, including ones drawn later. A new page with a password box loads it with one deferred script tag.
- The script wraps each box in `span.pw-box`: code must not reach a password box by its position next to a label.
- The join link's "Show password" tick box is gone. The portal keeps "Type it again" (Cooper). "Log in" and the other full width buttons on those forms have their words in the middle.
- In Settings the eye shows only what was just typed: saved keys are never sent back to the page.
