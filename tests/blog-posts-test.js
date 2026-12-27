/* The home page's article list, checked without the network.
   Run: node tests/blog-posts-test.js

   The block is written from the blog's own Atom feed by scripts/blog-posts.mjs, and
   tests/blog-posts.json records what that run used. This checks the committed page
   against that snapshot: same rows, same order, and a date on every row - the date is
   what makes the block's "الأحدث فوق" claim checkable, so a row without one fails.

   BLOG_BAD=1..3 must FAIL
     (1 a row without its date, 2 two rows out of order, 3 a row that does not point at
      the blog). */
'use strict';
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), bad = process.env.BLOG_BAD, fails = 0, n = 0;
function chk(c, m) { n++; if (!c) { fails++; console.log('FAIL: ' + m); } }

var page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
var snap = JSON.parse(fs.readFileSync(path.join(root, 'tests', 'blog-posts.json'), 'utf8'));
var START = '<!-- blog:start -->', END = '<!-- blog:end -->';
chk(page.indexOf(START) >= 0 && page.indexOf(END) > page.indexOf(START), 'the block has its markers');
var block = page.slice(page.indexOf(START) + START.length, page.indexOf(END));

var rows = [];
var re = /<li><a href="([^"]+)">([\s\S]*?)<span class="d">([^<]*)<\/span><\/a><\/li>/g, m;
while ((m = re.exec(block))) rows.push({ url: m[1], title: m[2], date: m[3] });
var loose = (block.match(/<li>/g) || []).length;

chk(snap.posts.length > 0, 'the snapshot has posts (' + snap.posts.length + ')');
chk(rows.length === snap.posts.length, 'every row has a link, a title and a date (' + rows.length + ' of ' + snap.posts.length + ')');
chk(loose === snap.posts.length, 'no row is missing its date (' + loose + ' rows, ' + snap.posts.length + ' dated)');

if (bad === '1' && rows.length) rows[0].date = '';
if (bad === '2' && rows.length > 1) { var t = rows[0].date; rows[0].date = rows[1].date; rows[1].date = t; }
if (bad === '3' && rows.length) rows[0].url = 'https://example.com/not-the-blog';

var prev = null;
rows.forEach(function (r, i) {
  var s = snap.posts[i] || {};
  chk(r.url === s.url, 'row ' + i + ': points at the post the snapshot has (' + r.url + ')');
  chk(/^https:\/\/almohandes-eg\.blogspot\.com\//.test(r.url), 'row ' + i + ': stays on the blog (' + r.url + ')');
  chk(r.title.trim() === String(s.title || '').trim(), 'row ' + i + ': keeps the post title');
  chk(/^\d{4}-\d{2}-\d{2}$/.test(r.date), 'row ' + i + ': shows the day it was published (' + (r.date || 'none') + ')');
  chk(r.date === s.date, 'row ' + i + ': the date is the one the feed gave (' + r.date + ' vs ' + s.date + ')');
  if (prev !== null) chk(r.date <= prev, 'row ' + i + ': newest first (' + r.date + ' after ' + prev + ')');
  prev = r.date;
});

console.log('blog-posts-test ' + (fails ? 'FAIL ' + fails + ' of ' + n : 'PASS ' + n + ' checks'));
process.exit(fails ? 1 : 0);
