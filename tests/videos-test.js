/* Do the video cards on the two pages say what the channel feed says?
   Run: node tests/videos-test.js

   The cards are written by scripts/channel-videos.mjs from the channel's Atom feed and
   recorded in tests/channel-videos.json, so this check needs no network: it reads the
   snapshot and proves the rendered cards carry the same ids, links, titles and dates,
   in the same order, and that the home page's ItemList still mirrors its cards.

   VIDEOS_BAD=1..6 must FAIL
     (1 a title changed, 2 a link changed, 3 a date changed, 4 a card dropped,
      5 the ItemList count changed, 6 a card repeated,
      7 the follow page's share description disagrees with its og:description,
      8 the featured card pointing at a video the grid already shows,
      9 the follow page's Facebook link back on a share URL,
      10 the follow page's font preload gone). */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), bad = process.env.VIDEOS_BAD, fails = 0, n = 0;
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }

var snap = JSON.parse(fs.readFileSync(path.join(root, 'tests/channel-videos.json'), 'utf8'));
var START = '<!-- videos:start -->', END = '<!-- videos:end -->';

function read(rel) { return fs.readFileSync(path.join(root, rel), 'utf8'); }

/* Every card in a marker block, as the four things a card shows. */
function cards(html) {
  var a = html.indexOf(START), b = html.indexOf(END), out = [];
  if (a < 0 || b < 0 || b < a) return null;
  var block = html.slice(a + START.length, b), re = /<a class="v" href="([^"]+)"([^>]*)>([\s\S]*?)<\/a>/g, m;
  while ((m = re.exec(block))) {
    var inner = m[3];
    var title = (inner.match(/<h3>([^<]*)<\/h3>/) || [])[1];
    var meta = (inner.match(/<p>([^<]*)<\/p>/) || [])[1];
    var thumb = (inner.match(/--hq:url\((https:\/\/[^)]+)\)/) || inner.match(/background-image:url\((https:\/\/[^)]+)\)/) || [])[1];
    var alt = (inner.match(/aria-label="([^"]*)"/) || [])[1];
    out.push({ href: m[1], attrs: m[2], title: title, meta: meta, thumb: thumb, alt: alt });
  }
  return out;
}

/* The feed entries each page shows, then the home page's own explainer card. */
var followWant = snap.entries.slice(0, snap.followCount);
var extra = snap.homeExtra || [];
var homeWant = snap.entries.slice(0, Math.max(0, snap.homeCount - extra.length)).concat(extra);

/* the snapshot itself */
chk(/^UC[A-Za-z0-9_-]{22}$/.test(snap.channelId) && snap.feed.indexOf('channel_id=' + snap.channelId) > 0, 'snapshot names the channel feed it came from');
chk(snap.entries.length > 0, 'snapshot holds feed entries (' + snap.entries.length + ')');
chk(snap.entries.every(function (e) { return /^[A-Za-z0-9_-]{11}$/.test(e.id); }), 'every snapshot entry has a video id');
chk(snap.entries.every(function (e) { return /^\d{4}-\d{2}-\d{2}T/.test(e.published) && e.date === e.published.slice(0, 10); }), 'every snapshot entry has a publish time and the date it gives');
chk(new Set(snap.entries.map(function (e) { return e.id; })).size === snap.entries.length, 'the snapshot repeats no video');
chk(snap.entries.every(function (e, i, a) { return i === 0 || a[i - 1].published >= e.published; }), 'the snapshot is newest first, as the feed is');
chk(snap.homeCount === 12 && extra.length === 0, 'the home page still shows twelve cards, all of them from the feed');
chk(snap.followCount === 6, 'the follow page still shows the six cards its own script renders');

/* the follow page: the whole feed, in the feed's order */
var follow = read('follow/index.html'), followCards = cards(follow);
if (bad === '7') { follow = follow.replace('<meta name="twitter:description" content="', '<meta name="twitter:description" content="X'); }
if (bad === '9') { follow = follow.replace(/https:\/\/www\.facebook\.com\/BishoyNabilEng/g, 'https://www.facebook.com/share/1G97dGe5D9/'); }
if (bad === '10') { follow = follow.replace('<link rel="preload" as="font" type="font/woff" href="/almohandes/fonts/kufi-regular.woff" crossorigin>', ''); }
/* The follow page's share tags must be declared and equal its own og values. */
chk(follow.indexOf('https://www.facebook.com/BishoyNabilEng') >= 0 && follow.indexOf('facebook.com/share/') < 0, 'follow: the Facebook link is the page address');
chk(follow.indexOf('<link rel="preload" as="font" type="font/woff" href="/almohandes/fonts/kufi-regular.woff" crossorigin>') >= 0, 'follow: the body font is preloaded');
chk(follow.indexOf('<meta name="twitter:card" content="summary_large_image">') >= 0, 'follow: share card type declared');
['title', 'description', 'image'].forEach(function (k) {
  var tw = (follow.match(new RegExp('<meta name="twitter:' + k + '" content="([^"]*)">')) || [])[1];
  var ogv = (follow.match(new RegExp('<meta property="og:' + k + '" content="([^"]*)">')) || [])[1];
  chk(!!tw && !!ogv && tw === ogv, 'follow: twitter:' + k + ' equals og:' + k);
});
chk(followCards && followCards.length === followWant.length, 'follow page shows the newest feed entries (' + (followCards ? followCards.length : 'no marker pair') + ' of ' + followWant.length + ')');
if (bad === '4' && followCards) { followCards = followCards.slice(0, -1); }
if (bad === '6' && followCards) { followCards = followCards.concat([followCards[0]]); }
if (bad === '1' && followCards && followCards[0]) { followCards[0].title = 'عنوان تاني'; }
if (bad === '3' && followCards && followCards[1]) { followCards[1].meta = '2026-12-01'; }
chk(followCards && followCards.length === followWant.length, 'follow page card count is the count the page renders');
followWant.forEach(function (e, i) {
  var c = (followCards || [])[i];
  chk(!!c, 'follow card ' + (i + 1) + ' exists');
  if (!c) return;
  chk(c.href === 'https://www.youtube.com/shorts/' + e.id, 'follow card ' + (i + 1) + ' links the feed video ' + e.id);
  chk(c.title === e.title, 'follow card ' + (i + 1) + ' carries the feed title (' + e.title.slice(0, 28) + ')');
  chk(c.meta === e.date, 'follow card ' + (i + 1) + ' carries the feed date ' + e.date);
  chk(c.thumb === 'https://i.ytimg.com/vi/' + e.id + '/hqdefault.jpg', 'follow card ' + (i + 1) + ' thumbnails the feed video');
  chk(c.attrs.indexOf('rel="noopener"') >= 0, 'follow card ' + (i + 1) + ' opens without handing over the window');
});

/* the home page: the newest feed entries, then the explainer the page has always shown */
var home = read('index.html'), homeCards = cards(home);
if (bad === '8') home = home.replace(/(<a class="feat" href="https:\/\/www\.youtube\.com\/watch\?v=)[A-Za-z0-9_-]{11}/, '$1P3jmYvTTVdw');
/* The featured card at the top is a video of its own, so it must not be one of the grid
   cards: the page would be showing the same video twice, and the grid would be spending
   a slot on a repeat. */
var heroId = (home.match(/<a class="feat" href="https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})"/) || [])[1];
chk(!!heroId, 'the featured card links to one video');
if (homeCards) {
  var ids = homeCards.map(function (c) { return (c.href.match(/[A-Za-z0-9_-]{11}$/) || [''])[0]; });
  chk(ids.every(function (id) { return /^[A-Za-z0-9_-]{11}$/.test(id); }), 'every home card names a video id');
  chk(new Set(ids).size === ids.length, 'the home grid repeats no video');
  chk(ids.indexOf(heroId) < 0, 'the featured video is not also a grid card (' + heroId + ')');
}
if (bad === '2' && homeCards && homeCards[0]) { homeCards[0].href = 'https://www.youtube.com/shorts/AAAAAAAAAAA'; }
chk(homeCards && homeCards.length === homeWant.length, 'home page shows ' + homeWant.length + ' cards (' + (homeCards ? homeCards.length : 'no marker pair') + ')');
homeWant.forEach(function (e, i) {
  var c = (homeCards || [])[i], want = e.meta || e.date;
  chk(!!c, 'home card ' + (i + 1) + ' exists');
  if (!c) return;
  chk(c.href === 'https://www.youtube.com/shorts/' + e.id, 'home card ' + (i + 1) + ' links ' + e.id);
  chk(c.title === e.title, 'home card ' + (i + 1) + ' carries the title of ' + e.id);
  chk(c.meta === want, 'home card ' + (i + 1) + ' carries ' + want);
  chk(c.thumb === 'https://img.youtube.com/vi/' + e.id + '/hqdefault.jpg', 'home card ' + (i + 1) + ' thumbnails ' + e.id + ' at hqdefault');
  chk(c.alt === 'صورة مصغّرة: ' + e.title, 'home card ' + (i + 1) + ' names its thumbnail for a screen reader');
});

/* the page's ItemList must still be exactly its cards */
var ld = (home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/) || [])[1], graph = null;
try { graph = JSON.parse(ld)['@graph']; } catch (e) { }
var list = (graph || []).filter(function (x) { return x['@type'] === 'ItemList'; })[0];
var items = (list && list.itemListElement) || [];
if (bad === '5' && list) { list.numberOfItems = 13; }
chk(!!list, 'home page still declares an ItemList');
chk(list && list.numberOfItems === homeWant.length, 'ItemList numberOfItems is the card count (' + (list ? list.numberOfItems : 'none') + ')');
chk(items.length === homeWant.length, 'ItemList has one entry per card');
chk(items.every(function (e, i) {
  return e['@type'] === 'ListItem' && e.position === i + 1 &&
    e.name === homeWant[i].title && e.url === 'https://www.youtube.com/shorts/' + homeWant[i].id;
}), 'every ItemList entry is the card at the same position, same title and url');

/* nothing stale left outside the markers, and no card shown twice */
[['index.html', home, homeWant.length], ['follow/index.html', follow, followWant.length]].forEach(function (p) {
  var all = (p[1].match(/<a class="v" href="https:\/\/www\.youtube\.com\/shorts\//g) || []).length;
  chk(all === p[2], p[0] + ': every video card is inside the generated block (' + all + ' links, ' + p[2] + ' cards)');
  chk((p[1].match(/<!-- videos:start -->/g) || []).length === 1 && (p[1].match(/<!-- videos:end -->/g) || []).length === 1, p[0] + ': exactly one marker pair');
});
var ids = (homeCards || []).map(function (c) { return c.href; });
chk(new Set(ids).size === ids.length, 'the home page shows no video twice');

console.log('videos-test ' + (fails ? 'FAIL ' + fails + ' of ' + n : 'PASS ' + n + ' checks'));
process.exit(fails ? 1 : 0);
