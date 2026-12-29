/* Does the in-page contents line actually go anywhere?
   Run: node tests/toc-test.js

   Both repair guides are ten sections long and had no in-page navigation: a reader
   on a phone scrolled the whole page to reach «الفحص الآمن» or the video. Each page
   now carries a short <nav class="toc"> and an id on every <h2>.

   This checks the links, not the styling: every href="#x" in the nav must have an
   element with id="x" on the same page, every <h2> must carry a unique id, and the
   nav must stay short (5-6 links) so it reads as one line, not a second menu.

   TOC_BAD=1..3 must FAIL (1 a nav link with no target, 2 two sections sharing an id,
   3 a nav that grew past six links). */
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
  var h2Count = (html.match(/<h2[ >]/g) || []).length;
  chk(ids.length === h2Count, page + ': every <h2> carries an id (' + ids.length + '/' + h2Count + ')');
  if (bad === '2' && ids.length) ids.push(ids[0]);
  var seen = {}, dup = ids.filter(function (id) { if (seen[id]) return true; seen[id] = 1; return false; });
  chk(dup.length === 0, page + ': no two sections share an id (' + dup.join(',') + ')');

  var allIds = [];
  html.replace(/ id="([^"]+)"/g, function (_, id) { allIds.push(id); return ''; });
  var missing = hrefs.filter(function (id) { return allIds.indexOf(id) < 0; });
  chk(missing.length === 0, page + ': every nav link has a target (' + (missing.length ? 'missing: ' + missing.join(', ') : 'all resolve') + ')');
});

if (fails) { console.log('toc-test FAIL ' + fails + ' of ' + n); process.exit(1); }
console.log('toc-test PASS ' + n + ' checks' + (bad ? ' (BAD=' + bad + ')' : ''));
