/* Does the in-page contents line actually go anywhere?
   Run: node tests/toc-test.js

   Both repair guides are ten sections long and had no in-page navigation: a reader
   on a phone scrolled the whole page to reach «الفحص الآمن» or the video. Each page
   now carries a short <nav class="toc"> and an id on every <h2>.

   This checks the links, not the styling: every href="#x" in the nav must have an
   element with id="x" on the same page, every <h2> must carry a unique id, and the
   nav must stay short (5-6 links) so it reads as one line, not a second menu.

   Every id in the page must be unique, not just the <h2> ones: an id on both the
   section and its heading is a duplicate too, and it broke #51 (id="video" on the
   <section> and the <h2>).

   TOC_BAD=1..4 must FAIL (1 a nav link with no target, 2 two sections sharing an id,
   3 a nav that grew past six links, 4 an id that appears twice in the page). */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), bad = process.env.TOC_BAD, fails = 0, n = 0;
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }

var PAGES = ['kettle-not-heating/index.html', 'washer-not-draining/index.html'];
var MIN = 4, MAX = 6;

PAGES.forEach(function (page) {
  var html = fs.readFileSync(path.join(root, page), 'utf8');

  var nav = (html.match(/<nav class="toc"[^>]*>([\s\S]*?)<\/nav>/) || [])[1];
  chk(!!nav, page + ': has a contents nav');

  var hrefs = [];
  if (nav) {
    nav.replace(/href="#([^"]+)"/g, function (_, id) { hrefs.push(id); return ''; });
  }
  if (bad === '1') hrefs.push('no-such-section');
  if (bad === '3') { hrefs.push('symptoms'); hrefs.push('causes'); }
  chk(hrefs.length >= MIN, page + ': the nav lists at least ' + MIN + ' sections (' + hrefs.length + ')');
  chk(hrefs.length <= MAX, page + ': the nav stays at ' + MAX + ' links or fewer (' + hrefs.length + ')');

  var ids = [];
  html.replace(/<h2 id="([^"]+)"/g, function (_, id) { ids.push(id); return ''; });
  /* A heading is anchorable when it carries its own id, or its <section> does. The video
     heading deliberately has no id of its own: the section owns «video» (#51). */
  var unanchored = html.split('<section').slice(1).filter(function (b) {
    var tag = b.slice(0, b.indexOf('>'));
    if (/ id="/.test(tag)) { return false; }
    return (b.match(/<h2[^>]*>/g) || []).some(function (h) { return !/ id="/.test(h); });
  });
  chk(unanchored.length === 0, page + ': every <h2> is anchorable (own id, or its section has one)');
  if (bad === '2' && ids.length) ids.push(ids[0]);
  var seen = {}, dup = ids.filter(function (id) { if (seen[id]) return true; seen[id] = 1; return false; });
  chk(dup.length === 0, page + ': no two sections share an id (' + dup.join(',') + ')');

  var allIds = [];
  html.replace(/ id="([^"]+)"/g, function (_, id) { allIds.push(id); return ''; });
  var missing = hrefs.filter(function (id) { return allIds.indexOf(id) < 0; });
  chk(missing.length === 0, page + ': every nav link has a target (' + (missing.length ? 'missing: ' + missing.join(', ') : 'all resolve') + ')');

  /* Every id, not just the <h2> ones: an id carried by both a section and its heading
     duplicates the anchor just the same (it shipped in #51 as id="video"). */
  if (bad === '4' && allIds.length) allIds.push(allIds[allIds.length - 1]);
  var seenAll = {}, dupAll = allIds.filter(function (id) { if (seenAll[id]) return true; seenAll[id] = 1; return false; });
  chk(dupAll.length === 0, page + ': no id appears twice in the page (' + dupAll.join(',') + ')');
});

if (fails) { console.log('toc-test FAIL ' + fails + ' of ' + n); process.exit(1); }
console.log('toc-test PASS ' + n + ' checks' + (bad ? ' (BAD=' + bad + ')' : ''));
