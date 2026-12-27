/* Do the home page's thumbnails point at a size that exists for that video?
   Run: node tests/thumbs-test.js

   The cards are hand-written HTML, so nothing stops one pointing at a size YouTube does
   not have for that video - it answers 404 and the card shows an empty box. This check
   needs no network: it compares the page against tests/thumb-sizes.json, the snapshot
   scripts/thumbs.mjs wrote from the URLs themselves (status, bytes and the dimensions
   read out of each JPEG), so a size name that lies about its dimensions fails here too.

   THUMBS_BAD=1..4 must FAIL
     (1 a card back on hqdefault, 2 a card pointing at a URL the snapshot has never seen,
      3 a referenced URL recorded as 404, 4 the featured card dropped off maxres). */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), bad = process.env.THUMBS_BAD, fails = 0, n = 0;
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }

var SIZES = { hqdefault: [480, 360], sddefault: [640, 480], maxresdefault: [1280, 720] };
var html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var snap = JSON.parse(fs.readFileSync(path.join(root, 'tests/thumb-sizes.json'), 'utf8'));
var images = snap.images.map(function (i) { return Object.assign({}, i); });

if (bad === '1') html = html.replace(/(<div class="th" role="img"[^>]*?)\/sddefault\.jpg\)/, '$1/hqdefault.jpg)');
if (bad === '2') html = html.replace(/(<div class="th" role="img"[^>]*?vi\/)[A-Za-z0-9_-]+(\/sddefault\.jpg\))/, '$1AAAAAAAAAAA$2');
if (bad === '3' && images[0]) images[0].status = 404;
if (bad === '4') html = html.replace(/(<div class="t" role="img"[^>]*?)\/maxresdefault\.jpg\)/, '$1/sddefault.jpg)');

function refs(h) {
  var out = {}, re = /https:\/\/(?:img\.youtube\.com|i\.ytimg\.com)\/vi\/[A-Za-z0-9_-]+\/([a-z]+)\.jpg/g, m;
  while ((m = re.exec(h))) { out[m[0]] = m[1]; }
  return out;
}
var onPage = refs(html);
var byUrl = {};
images.forEach(function (i) { byUrl[i.url] = i; });

/* every image the page references is in the snapshot, and the snapshot says 200 */
Object.keys(onPage).forEach(function (u) {
  var e = byUrl[u];
  chk(!!e, 'referenced image is in the snapshot: ' + u);
  if (e) chk(e.status === 200, 'referenced image answers 200: ' + u + ' (' + e.status + ')');
});
/* and the snapshot only lists what the page still references */
images.forEach(function (i) { chk(!!onPage[i.url], 'snapshot entry is still referenced: ' + i.url); });
/* a size name must match the pixels: hq 480x360, sd 640x480, max 1280x720 */
images.forEach(function (i) {
  var m = i.url.match(/\/([a-z]+)\.jpg$/), want = m && SIZES[m[1]];
  chk(!!want, 'known size name: ' + i.url);
  if (want) chk(i.width === want[0] && i.height === want[1], m[1] + ' measures ' + want.join('x') + ': ' + i.url + ' (' + i.width + 'x' + i.height + ')');
});

/* the cards themselves: twelve at sddefault, the featured one at maxres, none on hq */
var cards = (html.match(/<div class="th" role="img"[^>]*?\/[a-z]+\.jpg\)/g) || []);
var feat = (html.match(/<div class="t" role="img"[^>]*?\/[a-z]+\.jpg\)/g) || []);
chk(cards.length === 12, 'twelve video cards on the home page (found ' + cards.length + ')');
chk(cards.every(function (c) { return /\/sddefault\.jpg\)$/.test(c); }), 'every video card uses sddefault');
chk(feat.length === 1, 'one featured card (found ' + feat.length + ')');
chk(feat.every(function (c) { return /\/maxresdefault\.jpg\)$/.test(c); }), 'the featured card uses maxresdefault');
chk(html.indexOf('hqdefault') < 0, 'nothing on the page still asks for hqdefault');

var bytes = images.filter(function (i) { return i.status === 200; }).reduce(function (a, i) { return a + i.bytes; }, 0);
console.log('thumbs-test ' + (fails ? 'FAIL ' + fails + ' of ' + n : 'PASS ' + n + ' checks') +
  ' - ' + images.length + ' images, ' + Math.round(bytes / 1024) + ' KB total');
process.exit(fails ? 1 : 0);
