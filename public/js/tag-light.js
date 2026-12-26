// The traffic light on a tag (item 206): green today, yellow after 1 working day, red from 2. The days
// are counted in the database (tag_days, migration 20270224000000), never here.
//   tagLight(days)   { colour: 'green' | 'yellow' | 'red', words: 'Today' | '1 day' | '4 days' }
// Classes tag-green, tag-yellow and tag-red paint a pill or a dot. Loaded by home.html (js/home-tags.js)
// and by js/feed.js for the names on a post.
function tagLight(days) {
  return { colour: days < 1 ? 'green' : days < 2 ? 'yellow' : 'red', words: days < 1 ? 'Today' : `${days} day${days === 1 ? '' : 's'}` };
}
document.head.insertAdjacentHTML('beforeend', `<style>
  .tag-green, .fd-pill.tag-green { background:#15803d; color:#fff; }
  .tag-yellow, .fd-pill.tag-yellow { background:#eab308; color:#1c1917; }
  .tag-red, .fd-pill.tag-red { background:#dc2626; color:#fff; }
</style>`);
