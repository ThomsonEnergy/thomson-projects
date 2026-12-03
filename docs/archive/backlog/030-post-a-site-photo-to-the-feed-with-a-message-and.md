# 30. Post a site photo to the feed with a message and tagged people (built 22 Oct 2026, migration 20261119000000)

**Today:** the job feed and the company feed (`feed.js`) already do posts, @ tags with a notification (`feed_mentions`), likes, comments and "also show on the Home page". A post cannot carry a photo, and a site photo cannot be posted anywhere. (Owner, 22 Oct 2026: a separate tag-on-the-photo table was planned first and dropped; the tag lives on the post.)

**Plan:**

1. **Table `feed_post_photos`** (migration): `post_id` (FK `feed_posts`, cascade), `photo_id` (FK `project_photos`, cascade), `sort_order`, unique on post and photo, index on each FK. Fast RLS `to authenticated`: everyone reads; only the post's author adds; the author or Admin removes. No new notification: tagged people already get one from `feed_mentions`.
2. **Post to feed from a photo (`project.html` Site Photos tab and the lightbox):** a "Post to feed" button in the lightbox, and a Select mode on the tab to pick several photos then "Post to feed". Both open a small form: message, @ Tag people (same list as the feed composer), "Also show on the Home page" tick, Post. Makes one `feed_posts` row on the job, the mentions, and the photo links.
3. **Photos from the feed composer (job feeds):** an "Add photos" button on the job's Feed tab composer (camera or files). The pictures go through `uploadPhotosBatch` into site photos as now (so they stay on the Site Photos tab) and are attached to the post. Home-only posts (no job) stay text, as now.
4. **Feed cards (`feed.js`, job feed and Home):** a photo strip under the message (thumbnails, tap opens the lightbox with the set), tagged names as now. Deleting a post leaves the site photos alone; deleting a site photo drops it from the post.

No money or stock change. One small migration, `?v=` bumps on feed.js, supabase-client.js and project.html scripts.

As built: the post, tags and photo links are made in one database call, `create_feed_post` (security invoker, so the table policies check the caller). A post can be photos only with no message. Possible follow-ups: photos on Home-only posts (no job), and showing a post's photos as "on the feed" on the Site Photos tab.
